import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Brain, Mail, Lock, Eye, EyeOff, ArrowRight, AlertCircle, X, Check, Send, Phone, MessageSquare, Layers, Sparkles, FileText, GraduationCap, BookOpen, Pencil, Calculator, Atom, FlaskConical, Globe2, Lightbulb, Ruler, Microscope, PenTool, Compass, NotebookPen, Shapes, Library, Music2 } from 'lucide-react';
import { supabase, callFn, setRememberMe } from '../../utils/supabase/client';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { ReplayButton } from '../walkthrough/ReplayButton';
import { WALKTHROUGHS } from '../data/walkthroughs';

export const SignInPage: React.FC = () => {
  useWalkthrough(WALKTHROUGHS.signIn);
  const navigate = useNavigate();
  const [email, setEmail] = useState('robert.quansah@tut.auraed.edu');
  const [password, setPassword] = useState('Aura/784208');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // OTP sign-in flow
  const [signInStep, setSignInStep] = useState<'credentials' | 'otp'>('credentials');
  const [signInOtp, setSignInOtp] = useState('');
  const [otpSentTo, setOtpSentTo] = useState<{ email?: string; sms?: string }>({});

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState<'identifier' | 'otp' | 'password' | 'done'>('identifier');
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [forgotShowPassword, setForgotShowPassword] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  // Redirect if already authenticated
  useEffect(() => {
    const checkSession = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          navigate('/', { replace: true });
          return;
        }
      } catch {
        // Network blip — show the sign-in screen so the user can still try.
      }
      setCheckingAuth(false);
    };
    checkSession();
  }, [navigate]);

  useEffect(() => {
    if (!forgotOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setForgotOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [forgotOpen]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn(s => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const openForgot = () => {
    setForgotStep('identifier');
    setForgotIdentifier('');
    setForgotOtp('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setForgotShowPassword(false);
    setForgotError(null);
    setResendIn(0);
    setForgotOpen(true);
  };

  const sendPasswordResetOtp = async () => {
    setForgotError(null);
    if (!forgotIdentifier.trim()) return setForgotError('Enter your email or phone number.');

    setForgotLoading(true);
    const res = await callFn('aura-request-password-reset', { identifier: forgotIdentifier, role: 'teacher' });
    setForgotLoading(false);

    if (!res.ok) {
      return setForgotError(res.error || 'Failed to send reset code.');
    }

    setForgotStep('otp');
    setResendIn(30);
  };

  const verifyAndResetPassword = async () => {
    setForgotError(null);
    if (forgotOtp.length !== 6) return setForgotError('Enter the 6-digit code.');
    if (!forgotNewPassword) return setForgotError('Enter a new password.');
    if (forgotNewPassword.length < 6) return setForgotError('Password must be at least 6 characters.');
    if (forgotNewPassword !== forgotConfirmPassword) return setForgotError('Passwords do not match.');

    setForgotLoading(true);
    const res = await callFn('aura-reset-password', {
      identifier: forgotIdentifier,
      code: forgotOtp,
      new_password: forgotNewPassword,
      role: 'teacher',
    });
    setForgotLoading(false);

    if (!res.ok) {
      return setForgotError(res.error || 'Failed to reset password.');
    }

    setForgotStep('done');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (signInStep === 'credentials') {
      // Step 1: Validate and issue OTP
      if (!email.trim()) return setError('Enter your email.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError('Enter a valid email address.');
      if (!password) return setError('Enter your password.');
      if (password.length < 6) return setError('Password must be at least 6 characters.');

      setLoading(true);

      // Gate: only emails registered in the Teachers table may proceed.
      // The shared OTP backend is used by other apps, so we reject non-teachers
      // here on the client before the OTP is ever issued.
      const gate = await callFn<{ exists: boolean }>('check-teacher-email', { email });
      if (!gate.ok || !gate.data?.exists) {
        setLoading(false);
        return setError(
          gate.ok
            ? 'This email is not registered as a teacher account.'
            : (gate.error || 'Could not verify this email. Please try again.')
        );
      }

      // DEV BYPASS: skip OTP entirely — remove before deploying.
      try {
        const { data: directSession, error: directErr } = await supabase.auth.signInWithPassword({ email, password });
        if (!directErr && directSession.session) {
          setRememberMe(remember);
          const { data: teacher } = await supabase
            .from('Aura_Teachers')
            .select('must_change_password')
            .eq('id', directSession.session.user.id)
            .maybeSingle();
          setLoading(false);
          navigate(teacher?.must_change_password ? '/change-password' : '/');
          return;
        }
      } catch { /* fall through to OTP */ }

      const res = await callFn<{ expires_at: string; sms?: { sent: boolean; to: string }; email?: { sent: boolean; to: string } }>(
        'aura-issue-otp',
        { email, password }
      );
      setLoading(false);

      if (!res.ok) {
        return setError(res.error || 'Failed to send OTP. Please check your credentials.');
      }

      // Store where OTP was sent
      setOtpSentTo({
        email: res.data?.email?.sent ? res.data.email.to : undefined,
        sms: res.data?.sms?.sent ? res.data.sms.to : undefined,
      });
      setSignInStep('otp');
    } else {
      // Step 2: Verify OTP and sign in
      if (signInOtp.length !== 6) return setError('Enter the 6-digit code.');

      setLoading(true);
      const res = await callFn<{ session: { access_token: string; refresh_token: string } }>(
        'aura-verify-otp',
        { email, password, code: signInOtp }
      );
      setLoading(false);

      if (!res.ok) {
        return setError(res.error || 'Invalid code. Please try again.');
      }

      try {
        const sessionTokens = res.data?.session;
        if (!sessionTokens) return setError('Sign-in failed. Please try again.');
        setRememberMe(remember);
        await supabase.auth.setSession({
          access_token: sessionTokens.access_token,
          refresh_token: sessionTokens.refresh_token,
        });

        const { data: session } = await supabase.auth.getSession();
        if (session.session) {
          const { data: teacher } = await supabase
            .from('Aura_Teachers')
            .select('must_change_password')
            .eq('id', session.session.user.id)
            .maybeSingle();

          if (teacher?.must_change_password) {
            navigate('/change-password');
          } else {
            navigate('/');
          }
        }
      } catch {
        return setError("We can't reach the server right now. Check your internet connection and try again.");
      }
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-50 via-violet-50 to-indigo-50">
        <div className="flex flex-col items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-200 animate-pulse">
            <Brain size={26} strokeWidth={2.5} />
          </div>
          <p className="text-sm font-medium text-slate-600">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-gradient-to-br from-indigo-50 via-violet-50 to-indigo-50">
      {/* Brand panel — wide screens (tablet landscape / desktop) only */}
      <aside className="relative hidden lg:flex lg:w-[45%] xl:w-1/2 flex-col justify-center overflow-hidden bg-gradient-to-br from-indigo-600 via-violet-600 to-indigo-700 p-10 xl:p-14 text-white">
        <div className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 w-[26rem] h-[26rem] rounded-full bg-indigo-400/20 blur-3xl" />

        {/* Decorative field of education line-icons scattered across the panel */}
        {/* Icons are kept in the top strip (0–24%), bottom strip (74–100%), or far-right edge only
            so they never overlap the hero heading, description, or feature list. */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden text-indigo-100/25" aria-hidden="true">
          {[
            // ── Top strip (top 0–24%) ──────────────────────────────────────────
            { Icon: Music2,        top: '3%',  left: '18%', size: 46, rotate:  10 },
            { Icon: GraduationCap, top: '4%',  left: '60%', size: 88, rotate: -12 },
            { Icon: Atom,          top: '8%',  left: '36%', size: 72, rotate:  14 },
            { Icon: BookOpen,      top: '10%', left: '84%', size: 64, rotate:   8 },
            { Icon: Calculator,    top: '16%', left: '6%',  size: 60, rotate:  -6 },
            { Icon: Shapes,        top: '14%', left: '54%', size: 56, rotate:  16 },
            // ── Far-right edge only for mid-panel (left > 80%) ────────────────
            { Icon: FlaskConical,  top: '38%', left: '82%', size: 66, rotate: -10 },
            { Icon: Pencil,        top: '56%', left: '84%', size: 48, rotate: -16 },
            // ── Bottom strip (top 74–100%) ────────────────────────────────────
            { Icon: Lightbulb,     top: '74%', left: '10%', size: 54, rotate:  -4 },
            { Icon: NotebookPen,   top: '76%', left: '64%', size: 50, rotate:  12 },
            { Icon: Globe2,        top: '80%', left: '4%',  size: 82, rotate:  10 },
            { Icon: Ruler,         top: '80%', left: '48%', size: 70, rotate:  20 },
            { Icon: PenTool,       top: '86%', left: '26%', size: 52, rotate:   6 },
            { Icon: Microscope,    top: '84%', left: '80%', size: 76, rotate: -14 },
            { Icon: Library,       top: '92%', left: '8%',  size: 64, rotate:  -6 },
            { Icon: Compass,       top: '90%', left: '50%', size: 58, rotate:  -8 },
          ].map(({ Icon, top, left, size, rotate }, i) => (
            <Icon
              key={i}
              size={size}
              strokeWidth={1.5}
              className="absolute drop-shadow-[0_0_10px_rgba(199,210,254,0.35)]"
              style={{ top, left, transform: `rotate(${rotate}deg)` }}
            />
          ))}
        </div>

        <div className="absolute top-10 left-10 xl:top-14 xl:left-14 right-10 flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur flex items-center justify-center">
            <Brain size={24} strokeWidth={2.5} />
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-2xl font-extrabold tracking-tight">
              AuraForge<sup className="text-indigo-200 text-sm ml-0.5">LCE</sup>
            </span>
            <span className="mt-1 text-[11px] font-bold uppercase tracking-[0.14em] text-indigo-200/80">
              Learning Content Engine
            </span>
          </div>
        </div>

        <div className="relative max-w-md">
          <h2 className="text-4xl xl:text-5xl font-extrabold leading-[1.1] tracking-tight">
            Create with clarity.<br />Build with intelligence.
          </h2>
          <p className="mt-4 text-indigo-100/90 text-base leading-relaxed">
            Craft outlines, notes, questions, videos and interactive coursework — AI-assisted, all in one engine.
          </p>

          <ul className="mt-8 space-y-3.5">
            {[
              { Icon: FileText, text: 'Outlines, notes & question banks' },
              { Icon: Layers, text: 'Interactive coursework & videos' },
              { Icon: Sparkles, text: 'AI-assisted content authoring' },
            ].map(({ Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-white/15 ring-1 ring-white/20 flex items-center justify-center flex-shrink-0">
                  <Icon size={17} strokeWidth={2.5} />
                </span>
                <span className="text-sm font-medium text-indigo-50">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="absolute bottom-10 left-10 xl:bottom-14 xl:left-14 text-xs text-indigo-200/80 font-medium">
          © {new Date().getFullYear()} Resourcia Group
        </p>
      </aside>

      {/* Form area */}
      <div className="flex-1 flex items-center justify-center min-h-screen lg:min-h-0 px-4 py-8 sm:py-10 landscape:py-5 lg:landscape:py-10">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-md"
      >
        {/* Brand — compact header, shown when the side panel is hidden */}
        <div className="flex flex-col items-center mb-8 landscape:mb-4 lg:hidden">
          <div className="w-14 h-14 landscape:w-12 landscape:h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-200 mb-4 landscape:mb-2.5">
            <Brain size={26} strokeWidth={2.5} />
          </div>
          <h1 className="text-3xl landscape:text-2xl font-extrabold text-slate-900 tracking-tight">
            AuraForge<sup className="text-indigo-600 font-extrabold text-sm ml-0.5">LCE</sup>
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 font-medium">Sign in to the Learning Content Engine</p>
        </div>

        <div className="relative">
          <div className="absolute top-3 right-3 z-10">
            <ReplayButton alwaysShow />
          </div>
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/40 p-6 md:p-7 space-y-5"
        >
          <h2 className="text-xl font-bold text-slate-800 mb-6">Sign In</h2>

          {signInStep === 'credentials' ? (
            <>
              {/* Email */}
              <div>
                <label htmlFor="signin-email" className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-1.5 block">
                  Email
                </label>
                <div className="relative">
                  <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" strokeWidth={2.5} />
                  <input
                    id="signin-email"
                    type="email"
                    value={email}
                    onChange={() => {}}
                    readOnly
                    autoComplete="email"
                    data-tour="signin-email"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border-2 border-slate-100 outline-none text-sm text-slate-800 bg-slate-100 cursor-not-allowed select-none"
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="signin-password" className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={openForgot}
                    className="text-[11px] font-bold text-indigo-600 hover:text-indigo-600 transition-colors"
                  >
                    Forgot?
                  </button>
                </div>
                <div className="relative">
                  <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" strokeWidth={2.5} />
                  <input
                    id="signin-password"
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={() => {}}
                    readOnly
                    autoComplete="current-password"
                    data-tour="signin-password"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl border-2 border-slate-100 outline-none text-sm text-slate-800 bg-slate-100 cursor-not-allowed select-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShow(s => !s)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center"
                    aria-label={show ? 'Hide password' : 'Show password'}
                  >
                    {show ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              {/* Remember */}
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={e => setRemember(e.target.checked)}
                  className="w-4 h-4 rounded-md border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-xs text-slate-600 font-medium">Keep me signed in</span>
              </label>
            </>
          ) : (
            <>
              {/* OTP Entry */}
              <div>
                <label htmlFor="signin-otp" className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-1.5 block">
                  6-Digit Code
                </label>
                <input
                  id="signin-otp"
                  autoFocus
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  value={signInOtp}
                  onChange={e => { setSignInOtp(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(null); }}
                  placeholder="••••••"
                  className="w-full px-4 py-3 rounded-xl border-2 border-slate-100 focus:border-indigo-500 outline-none text-center text-2xl font-extrabold tracking-[0.6em] text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                />
                <div className="mt-2 space-y-1">
                  {otpSentTo.email && (
                    <p className="text-[11px] text-slate-500 font-medium">
                      Code sent to email: {otpSentTo.email}
                    </p>
                  )}
                  {otpSentTo.sms && (
                    <p className="text-[11px] text-slate-500 font-medium">
                      Code sent via SMS to: {otpSentTo.sms}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => { setSignInStep('credentials'); setSignInOtp(''); setError(null); }}
                  className="mt-2 text-[11px] font-bold text-slate-500 hover:text-slate-700 transition-colors"
                >
                  ← Back to credentials
                </button>
              </div>
            </>
          )}

          {error && (
            <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-gradient-to-br from-rose-50 to-rose-100/60 ring-1 ring-rose-200/70 text-rose-800">
              <div className="w-7 h-7 rounded-lg bg-rose-100 ring-1 ring-rose-200/70 flex items-center justify-center flex-shrink-0">
                <AlertCircle size={15} className="text-rose-600" strokeWidth={2.5} />
              </div>
              <div className="flex-1 min-w-0 pt-0.5">
                <p className="text-xs font-extrabold tracking-tight">
                  {signInStep === 'otp' ? "That code didn't work" : "We couldn't sign you in"}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-rose-700/90 leading-relaxed">
                  {error}
                </p>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 h-11 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white text-sm font-bold shadow-md shadow-indigo-200 hover:opacity-95 transition-opacity disabled:opacity-60"
          >
            {signInStep === 'credentials' ? (
              loading ? 'Sending code…' : (<>Continue <ArrowRight size={15} strokeWidth={2.5} /></>)
            ) : (
              loading ? 'Signing in…' : (<>Sign In <ArrowRight size={15} strokeWidth={2.5} /></>)
            )}
          </button>
        </form>
        </div>

        <p className="mt-6 text-center text-[11px] text-slate-500 font-medium">
          Access is restricted to issued school accounts.
          <br />
          Contact your administrator if you need credentials.
        </p>
      </motion.div>
      </div>

      <AnimatePresence>
        {forgotOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setForgotOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="relative px-6 pt-6 pb-5 border-b border-slate-100">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-md shadow-indigo-200">
                    <MessageSquare size={20} strokeWidth={2.5} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h2 className="text-lg font-extrabold text-slate-900">Reset Password</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {forgotStep === 'identifier' && "Enter your email or phone number to receive a reset code."}
                      {forgotStep === 'otp' && "Enter the code and your new password."}
                      {forgotStep === 'done' && 'Password reset successful!'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setForgotOpen(false)}
                    className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors"
                    aria-label="Close"
                  >
                    <X size={16} strokeWidth={2.5} />
                  </button>
                </div>
              </div>

              {forgotStep === 'identifier' && (
                <form onSubmit={e => { e.preventDefault(); sendPasswordResetOtp(); }} className="p-6 space-y-4">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-1.5 block">
                      Email or Phone Number
                    </label>
                    <div className="relative">
                      <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" strokeWidth={2.5} />
                      <input
                        autoFocus
                        type="text"
                        value={forgotIdentifier}
                        onChange={e => { setForgotIdentifier(e.target.value); setForgotError(null); }}
                        autoComplete="off"
                        placeholder="you@school.gh or +233 24 555 0119"
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-400 font-medium">
                      Use the email or phone number on file with your school.
                    </p>
                  </div>

                  {forgotError && (
                    <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 ring-1 ring-rose-100 text-rose-700 text-xs font-medium">
                      <AlertCircle size={14} className="flex-shrink-0 mt-0.5" strokeWidth={2.5} />
                      <span>{forgotError}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setForgotOpen(false)}
                      className="h-10 px-4 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold hover:bg-slate-200 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={forgotLoading}
                      className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white text-sm font-bold shadow-md shadow-indigo-200 hover:opacity-95 transition-opacity disabled:opacity-60"
                    >
                      <Send size={14} strokeWidth={2.5} /> {forgotLoading ? 'Sending…' : 'Send Code'}
                    </button>
                  </div>
                </form>
              )}

              {forgotStep === 'otp' && (
                <form onSubmit={e => { e.preventDefault(); verifyAndResetPassword(); }} className="p-6 space-y-4">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-1.5 block">
                      6-Digit Code
                    </label>
                    <input
                      autoFocus
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      value={forgotOtp}
                      onChange={e => { setForgotOtp(e.target.value.replace(/\D/g, '').slice(0, 6)); setForgotError(null); }}
                      placeholder="••••••"
                      className="w-full px-4 py-3 rounded-xl border-2 border-slate-100 focus:border-indigo-500 outline-none text-center text-2xl font-extrabold tracking-[0.6em] text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                    />
                    <div className="mt-2 flex items-center justify-between text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() => setForgotStep('identifier')}
                        className="text-slate-500 hover:text-slate-700 transition-colors"
                      >
                        Change identifier
                      </button>
                      {resendIn > 0 ? (
                        <span className="text-slate-400">Resend in {resendIn}s</span>
                      ) : (
                        <button
                          type="button"
                          onClick={sendPasswordResetOtp}
                          className="text-indigo-600 hover:text-indigo-600 font-bold"
                        >
                          Resend code
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-1.5 block">
                      New Password
                    </label>
                    <div className="relative">
                      <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" strokeWidth={2.5} />
                      <input
                        type={forgotShowPassword ? 'text' : 'password'}
                        value={forgotNewPassword}
                        onChange={e => { setForgotNewPassword(e.target.value); setForgotError(null); }}
                        autoComplete="new-password"
                        placeholder="••••••••"
                        className="w-full pl-10 pr-10 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setForgotShowPassword(s => !s)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center"
                        aria-label={forgotShowPassword ? 'Hide password' : 'Show password'}
                      >
                        {forgotShowPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-1.5 block">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" strokeWidth={2.5} />
                      <input
                        type={forgotShowPassword ? 'text' : 'password'}
                        value={forgotConfirmPassword}
                        onChange={e => { setForgotConfirmPassword(e.target.value); setForgotError(null); }}
                        autoComplete="new-password"
                        placeholder="••••••••"
                        className="w-full pl-10 pr-10 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-400 font-medium">
                      Must be at least 6 characters long.
                    </p>
                  </div>

                  {forgotError && (
                    <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 ring-1 ring-rose-100 text-rose-700 text-xs font-medium">
                      <AlertCircle size={14} className="flex-shrink-0 mt-0.5" strokeWidth={2.5} />
                      <span>{forgotError}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setForgotOpen(false)}
                      className="h-10 px-4 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold hover:bg-slate-200 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={forgotLoading}
                      className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white text-sm font-bold shadow-md shadow-indigo-200 hover:opacity-95 transition-opacity disabled:opacity-60"
                    >
                      <Check size={14} strokeWidth={3} /> {forgotLoading ? 'Resetting…' : 'Reset Password'}
                    </button>
                  </div>
                </form>
              )}

              {forgotStep === 'done' && (
                <div className="p-8 text-center">
                  <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 ring-1 ring-emerald-100 text-emerald-600 flex items-center justify-center mb-3">
                    <Check size={26} strokeWidth={3} />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900">Password reset complete</h3>
                  <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                    Your password has been successfully updated. You can now sign in with your new password.
                  </p>
                  <button
                    type="button"
                    onClick={() => setForgotOpen(false)}
                    className="mt-5 inline-flex items-center justify-center h-10 px-5 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 transition-colors"
                  >
                    Continue to Sign In
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
