import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { Brain, Lock, Eye, EyeOff, ArrowRight, AlertCircle, ShieldAlert } from 'lucide-react';
import { supabase } from '../../utils/supabase/client';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { ReplayButton } from '../walkthrough/ReplayButton';
import { WALKTHROUGHS } from '../data/walkthroughs';

export const ForceChangePasswordPage: React.FC = () => {
  useWalkthrough(WALKTHROUGHS.changePassword);
  const navigate = useNavigate();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Ensure user is authenticated
  useEffect(() => {
    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate('/signin', { replace: true });
      } else {
        setCheckingAuth(false);
      }
    };
    checkSession();
  }, [navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!newPassword) return setError('Enter a new password.');
    if (newPassword.length < 6) return setError('Password must be at least 6 characters.');
    if (newPassword !== confirmPassword) return setError('Passwords do not match.');

    setLoading(true);

    try {
      // Get current session
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        setError('Session expired. Please sign in again.');
        navigate('/signin');
        return;
      }

      // Update password
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) {
        setError("We couldn't update your password. Please try again.");
        setLoading(false);
        return;
      }

      // Update must_change_password flag
      const { error: dbError } = await supabase
        .from('Aura_Teachers')
        .update({ must_change_password: false })
        .eq('id', sessionData.session.user.id);

      if (dbError) {
        setError("Your password was updated, but we couldn't finish setting up your account. Please contact your administrator.");
        setLoading(false);
        return;
      }

      // Success - redirect to dashboard
      navigate('/');
    } catch (err) {
      setError("Something went wrong. Please try again in a moment.");
      setLoading(false);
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
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-50 via-violet-50 to-indigo-50 px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-md"
      >
        {/* Brand */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-200 mb-4">
            <Brain size={26} strokeWidth={2.5} />
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
            AuraForge<sup className="text-indigo-600 font-extrabold text-sm ml-0.5">LCE</sup>
          </h1>
        </div>

        <div className="relative" data-tour="change-password-card">
          <div className="absolute top-3 right-3 z-10">
            <ReplayButton alwaysShow />
          </div>
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/40 p-6 md:p-7 space-y-5"
        >
          {/* Header */}
          <div className="flex items-start gap-3 pb-4 border-b border-slate-100">
            <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center flex-shrink-0">
              <ShieldAlert size={20} strokeWidth={2.5} />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-lg font-extrabold text-slate-900">Change Your Password</h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                For security reasons, you must set a new password before accessing your account.
              </p>
            </div>
          </div>

          {/* New Password */}
          <div>
            <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-1.5 block">
              New Password
            </label>
            <div className="relative">
              <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" strokeWidth={2.5} />
              <input
                autoFocus
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={e => { setNewPassword(e.target.value); setError(null); }}
                autoComplete="new-password"
                placeholder="••••••••"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword(s => !s)}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>

          {/* Confirm Password */}
          <div>
            <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-1.5 block">
              Confirm Password
            </label>
            <div className="relative">
              <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" strokeWidth={2.5} />
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={e => { setConfirmPassword(e.target.value); setError(null); }}
                autoComplete="new-password"
                placeholder="••••••••"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
              />
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400 font-medium">
              Must be at least 6 characters long.
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 ring-1 ring-rose-100 text-rose-700 text-xs font-medium">
              <AlertCircle size={14} className="flex-shrink-0 mt-0.5" strokeWidth={2.5} />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 h-11 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white text-sm font-bold shadow-md shadow-indigo-200 hover:opacity-95 transition-opacity disabled:opacity-60"
          >
            {loading ? 'Updating…' : (<>Update Password <ArrowRight size={15} strokeWidth={2.5} /></>)}
          </button>
        </form>
        </div>

        <p className="mt-6 text-center text-[11px] text-slate-500 font-medium">
          You will be redirected to your dashboard after changing your password.
        </p>
      </motion.div>
    </div>
  );
};
