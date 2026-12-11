import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useNavigate } from 'react-router';
import {
  Mail,
  BookOpen,
  CalendarDays,
  Shield,
  LogOut,
  X,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  AlertCircle,
  Loader2,
  Phone,
  MapPin,
  PhoneCall,
  BadgeCheck,
  Pencil,
  Save,
} from 'lucide-react';
import { supabase } from '../../utils/supabase/client';
import { useAuth } from '../context/AuthContext';
import { Skeleton } from './Skeleton';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { WALKTHROUGHS } from '../data/walkthroughs';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import { AVATAR_PALETTES as PALETTES, hashAvatarPalette } from '../data/palette';

interface TeacherProfile {
  id: string;
  first_name: string;
  last_name: string;
  login_email: string;
  contact: string | null;
  address: string | null;
  emergency_contact: string | null;
  status: string;
  subjects: string[];
  created_at: string;
}

interface SubjectName {
  id: string;
  name: string;
}

const initials = (first: string, last: string | null) =>
  `${first?.[0] || ''}${last?.[0] || ''}`.toUpperCase() || '?';


export const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { signOut } = useAuth();

  const [profile, setProfile] = useState<TeacherProfile | null>(null);
  const [subjectNames, setSubjectNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  // Contact info edit state
  const [contactOpen, setContactOpen] = useState(false);
  const [contactDraft, setContactDraft] = useState({ contact: '', address: '', emergency_contact: '' });
  const [contactSaving, setContactSaving] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  // Password change state
  const [pwOpen, setPwOpen] = useState(false);
  const [pwDraft, setPwDraft] = useState({ current: '', next: '', confirm: '' });
  const [pwShow, setPwShow] = useState({ current: false, next: false, confirm: false });
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwSaved, setPwSaved] = useState(false);
  // Cancel the close-dialog timer on unmount to avoid setState-after-unmount.
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);

  useWalkthrough(WALKTHROUGHS.profile);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) {
      setFailed(true);
      setLoading(false);
      return;
    }

    const { data: teacher, error: teacherErr } = await supabase
      .from('Aura_Teachers')
      .select('id, first_name, last_name, login_email, contact, address, emergency_contact, status, subjects, created_at')
      .eq('id', user.id)
      .maybeSingle();

    if (teacherErr || !teacher) {
      setFailed(true);
      setLoading(false);
      return;
    }

    const rawSubjects: string[] = Array.isArray(teacher.subjects)
      ? teacher.subjects.filter((v: any): v is string => typeof v === 'string')
      : [];

    setProfile({
      id: user.id,
      first_name: teacher.first_name ?? '',
      last_name: teacher.last_name ?? '',
      login_email: teacher.login_email ?? '',
      contact: teacher.contact ?? null,
      address: teacher.address ?? null,
      emergency_contact: teacher.emergency_contact ?? null,
      status: teacher.status ?? 'Active',
      subjects: rawSubjects,
      created_at: teacher.created_at ?? user.created_at ?? '',
    });

    // Resolve subject UUIDs → names
    if (rawSubjects.length > 0) {
      const { data: subjectRows } = await supabase
        .from('Aura_Subjects')
        .select('id, name')
        .in('id', rawSubjects);
      if (subjectRows) {
        setSubjectNames((subjectRows as SubjectName[]).map(s => s.name));
      }
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (!pwOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPwOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pwOpen]);

  const openPw = () => {
    setPwDraft({ current: '', next: '', confirm: '' });
    setPwShow({ current: false, next: false, confirm: false });
    setPwError(null);
    setPwSaved(false);
    setPwOpen(true);
  };

  const savePw = async () => {
    if (!profile) return;
    if (!pwDraft.current) return setPwError('Enter your current password.');
    if (pwDraft.next.length < 8) return setPwError('New password must be at least 8 characters.');
    if (pwDraft.next !== pwDraft.confirm) return setPwError('Passwords do not match.');
    if (pwDraft.next === pwDraft.current) return setPwError('New password must be different from your current one.');

    setPwSaving(true);
    setPwError(null);

    // 1. Re-authenticate: verify the current password by signing in with it.
    //    This also proves the person at the keyboard knows the existing secret
    //    before we allow a change.
    const { error: reauthErr } = await supabase.auth.signInWithPassword({
      email: profile.login_email,
      password: pwDraft.current,
    });
    if (reauthErr) {
      setPwSaving(false);
      setPwError('Your current password is incorrect.');
      return;
    }

    // 2. Apply the new password on the now-fresh session.
    const { error } = await supabase.auth.updateUser({ password: pwDraft.next });
    if (error) {
      setPwSaving(false);
      setPwError("We couldn't update your password. Please try again.");
      return;
    }

    // 3. Clear the forced-change flag so the user isn't prompted again at login.
    await supabase
      .from('Aura_Teachers')
      .update({ must_change_password: false })
      .eq('id', profile.id);

    setPwSaving(false);
    setPwSaved(true);
    closeTimer.current = setTimeout(() => setPwOpen(false), 1200);
  };

  const openContact = () => {
    if (!profile) return;
    setContactDraft({
      contact: profile.contact ?? '',
      address: profile.address ?? '',
      emergency_contact: profile.emergency_contact ?? '',
    });
    setContactError(null);
    setContactOpen(true);
  };

  const saveContact = async () => {
    if (!profile || contactSaving) return;
    setContactSaving(true);
    setContactError(null);
    const { error } = await supabase
      .from('Aura_Teachers')
      .update({
        contact: contactDraft.contact.trim() || null,
        address: contactDraft.address.trim() || null,
        emergency_contact: contactDraft.emergency_contact.trim() || null,
      })
      .eq('id', profile.id);
    setContactSaving(false);
    if (error) { setContactError("We couldn't save your contact details. Please try again."); return; }
    setProfile(p => p ? {
      ...p,
      contact: contactDraft.contact.trim() || null,
      address: contactDraft.address.trim() || null,
      emergency_contact: contactDraft.emergency_contact.trim() || null,
    } : p);
    setContactOpen(false);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/signin');
  };

  const joined = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : '—';

  const displayName = profile
    ? `${profile.first_name} ${profile.last_name}`.trim()
    : '';

  const palette = profile ? hashAvatarPalette(profile.id) : PALETTES[0];

  const slow = useSlowLoad(loading);
  if (failed || (loading && slow) || (!loading && !profile)) {
    return <SlowLoadFallback onRetry={loadProfile} />;
  }

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-6 md:py-8 pb-32">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="space-y-5"
      >
        {/* Hero card */}
        <div data-tour="profile-hero" className="relative bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
          <div className={`h-24 bg-gradient-to-br ${palette} opacity-10`} />
          <div className={`absolute top-0 left-0 right-0 h-24 bg-gradient-to-br ${palette} opacity-10 pointer-events-none`} />

          <div className="px-6 md:px-8 pb-6 -mt-12 flex flex-col md:flex-row md:items-end gap-5">
            {/* Avatar */}
            <div className={`w-24 h-24 md:w-28 md:h-28 rounded-full ring-4 ring-white shadow-md flex-shrink-0 bg-gradient-to-br ${palette} flex items-center justify-center`}>
              {loading || !profile ? (
                <Skeleton className="w-10 h-10" rounded="rounded-lg" />
              ) : (
                <span className="text-3xl md:text-4xl font-black text-white select-none">
                  {initials(profile.first_name, profile.last_name)}
                </span>
              )}
            </div>

            <div className="flex-1 min-w-0 md:pb-1">
              {loading || !profile ? (
                <Skeleton className="h-8 md:h-9 w-56 mb-2" rounded="rounded-full" />
              ) : (
                <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
                  {displayName || '—'}
                </h1>
              )}
              <p className="mt-1 text-sm text-slate-500 font-medium flex items-center gap-1.5">
                <CalendarDays size={13} />
                <span>Teacher · Joined </span>
                {loading || !profile ? (
                  <span className="relative inline-block overflow-hidden bg-slate-200/70 rounded-full h-3 w-24 align-middle">
                    <span className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/60 to-transparent" />
                  </span>
                ) : (
                  joined
                )}
              </p>
            </div>

            <div className="md:pb-1 flex-shrink-0">
              {loading || !profile ? (
                <Skeleton className="h-10 w-20" rounded="rounded-xl" />
              ) : contactOpen ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setContactOpen(false)}
                    className="h-10 px-4 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold hover:bg-slate-200 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={saveContact}
                    disabled={contactSaving}
                    className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 transition-colors disabled:opacity-60"
                  >
                    {contactSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} strokeWidth={2.5} />}
                    {contactSaving ? 'Saving…' : 'Save'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={openContact}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 transition-colors"
                >
                  <Pencil size={14} strokeWidth={2.5} /> Edit
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Info cards */}
        <div data-tour="profile-info" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InfoField icon={<Mail size={12} />} label="Login Email" value={profile?.login_email} loading={loading} />

          <EditableField
            icon={<Phone size={12} />}
            label="Contact Number"
            value={profile?.contact}
            editing={contactOpen}
            draftValue={contactDraft.contact}
            onChange={v => setContactDraft(d => ({ ...d, contact: v }))}
            placeholder="+233 24 000 0000"
            loading={loading}
          />
          <EditableField
            icon={<MapPin size={12} />}
            label="Address"
            value={profile?.address}
            editing={contactOpen}
            draftValue={contactDraft.address}
            onChange={v => setContactDraft(d => ({ ...d, address: v }))}
            placeholder="123 Main St, Accra"
            loading={loading}
          />
          <EditableField
            icon={<PhoneCall size={12} />}
            label="Emergency Contact"
            value={profile?.emergency_contact}
            editing={contactOpen}
            draftValue={contactDraft.emergency_contact}
            onChange={v => setContactDraft(d => ({ ...d, emergency_contact: v }))}
            placeholder="Name · +233 24 000 0000"
            loading={loading}
          />

          {contactError && (
            <div className="md:col-span-2 flex items-start gap-2 px-4 py-3 rounded-2xl bg-rose-50 ring-1 ring-rose-100 text-rose-700 text-xs font-medium">
              <AlertCircle size={14} className="flex-shrink-0 mt-0.5" strokeWidth={2.5} />
              {contactError}
            </div>
          )}

          {/* Status */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-2 flex items-center gap-2">
              <span className="text-indigo-600"><BadgeCheck size={12} /></span> Account Status
            </p>
            {loading || !profile ? (
              <Skeleton className="h-7 w-24" rounded="rounded-xl" />
            ) : (
              <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold ring-1 ${
                profile.status === 'Active'
                  ? 'bg-emerald-50 text-emerald-700 ring-emerald-100'
                  : profile.status === 'Pending'
                  ? 'bg-amber-50 text-amber-700 ring-amber-100'
                  : 'bg-slate-100 text-slate-600 ring-slate-200'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${
                  profile.status === 'Active' ? 'bg-emerald-500' : profile.status === 'Pending' ? 'bg-amber-500 animate-pulse' : 'bg-slate-400'
                }`} />
                {profile.status}
              </span>
            )}
          </div>

          {/* Subjects */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-2 flex items-center gap-2">
              <span className="text-indigo-600"><BookOpen size={12} /></span> Subjects Taught
            </p>
            {loading ? (
              <div className="flex flex-wrap gap-2">
                <Skeleton className="h-7 w-20" rounded="rounded-xl" />
                <Skeleton className="h-7 w-24" rounded="rounded-xl" />
                <Skeleton className="h-7 w-16" rounded="rounded-xl" />
              </div>
            ) : subjectNames.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {subjectNames.map(s => (
                  <span key={s} className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100 text-xs font-bold">
                    {s}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-400 italic">No subjects assigned yet.</p>
            )}
          </div>
        </div>

        {/* Account actions */}
        <div data-tour="profile-account" className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
          <p className="px-5 md:px-6 pt-5 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">
            Account
          </p>
          <ul className="divide-y divide-slate-100 mt-2">
            <ActionRow
              icon={<Shield size={16} className="text-indigo-600" />}
              label="Change Password"
              hint="Update your account password"
              onClick={openPw}
            />
            <ActionRow
              icon={<LogOut size={16} className="text-rose-600" />}
              label="Sign Out"
              hint="End this session"
              danger
              onClick={handleSignOut}
            />
          </ul>
        </div>
      </motion.div>

      {/* Change Password Modal */}
      <AnimatePresence>
        {pwOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setPwOpen(false)}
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
                    <KeyRound size={20} strokeWidth={2.5} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h2 className="text-lg font-extrabold text-slate-900">Change Password</h2>
                    <p className="text-xs text-slate-500 mt-0.5">Use at least 8 characters.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPwOpen(false)}
                    className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors"
                    aria-label="Close"
                  >
                    <X size={16} strokeWidth={2.5} />
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-4">
                {(['current', 'next', 'confirm'] as const).map(k => {
                  const labels = { current: 'Current Password', next: 'New Password', confirm: 'Confirm New Password' };
                  return (
                    <div key={k}>
                      <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-1.5 block">
                        {labels[k]}
                      </label>
                      <div className="relative">
                        <input
                          type={pwShow[k] ? 'text' : 'password'}
                          value={pwDraft[k]}
                          onChange={e => { setPwDraft(d => ({ ...d, [k]: e.target.value })); setPwError(null); }}
                          autoComplete={k === 'current' ? 'current-password' : 'new-password'}
                          className="w-full px-3.5 py-2.5 pr-10 rounded-xl border-2 border-slate-100 focus:border-indigo-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                          placeholder="••••••••"
                        />
                        <button
                          type="button"
                          onClick={() => setPwShow(s => ({ ...s, [k]: !s[k] }))}
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center"
                          aria-label={pwShow[k] ? 'Hide' : 'Show'}
                        >
                          {pwShow[k] ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    </div>
                  );
                })}

                {pwError && (
                  <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 ring-1 ring-rose-100 text-rose-700 text-xs font-medium">
                    <AlertCircle size={14} className="flex-shrink-0 mt-0.5" strokeWidth={2.5} />
                    <span>{pwError}</span>
                  </div>
                )}
                {pwSaved && (
                  <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 ring-1 ring-emerald-100 text-emerald-700 text-xs font-bold">
                    <Check size={14} strokeWidth={3} /> Password updated successfully.
                  </div>
                )}
              </div>

              <div className="px-6 pb-6 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPwOpen(false)}
                  className="h-10 px-4 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={savePw}
                  disabled={pwSaving || pwSaved}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white text-sm font-bold shadow-md shadow-indigo-200 hover:opacity-95 transition-opacity disabled:opacity-60"
                >
                  {pwSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} strokeWidth={3} />}
                  {pwSaving ? 'Updating…' : 'Update Password'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
};

const InfoField: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string | null | undefined;
  loading?: boolean;
}> = ({ icon, label, value, loading }) => (
  <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-2 flex items-center gap-2">
      <span className="text-indigo-600">{icon}</span> {label}
    </p>
    {loading ? (
      <Skeleton className="h-4 w-40" rounded="rounded-full" />
    ) : (
      <p className="text-sm font-bold text-slate-800 break-all">
        {value?.trim() ? value : <span className="text-slate-400 font-medium italic">Not provided</span>}
      </p>
    )}
  </div>
);

const EditableField: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string | null | undefined;
  editing: boolean;
  draftValue: string;
  onChange: (v: string) => void;
  placeholder?: string;
  loading?: boolean;
}> = ({ icon, label, value, editing, draftValue, onChange, placeholder, loading }) => (
  <div className={`bg-white rounded-3xl border shadow-sm p-5 transition-colors ${editing ? 'border-indigo-200 ring-2 ring-indigo-50' : 'border-slate-100'}`}>
    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-2 flex items-center gap-2">
      <span className="text-indigo-600">{icon}</span> {label}
    </p>
    {loading ? (
      <Skeleton className="h-4 w-40" rounded="rounded-full" />
    ) : editing ? (
      <input
        value={draftValue}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
      />
    ) : (
      <p className="text-sm font-bold text-slate-800 break-all">
        {value?.trim() ? value : <span className="text-slate-400 font-medium italic">Not provided</span>}
      </p>
    )}
  </div>
);

const ActionRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  hint: string;
  danger?: boolean;
  onClick?: () => void;
}> = ({ icon, label, hint, danger, onClick }) => (
  <li
    onClick={onClick}
    className={`px-5 md:px-6 py-3.5 flex items-center gap-4 hover:bg-slate-50 transition-colors cursor-pointer ${danger ? 'hover:bg-rose-50' : ''}`}
  >
    <div className="w-9 h-9 rounded-xl bg-slate-50 flex items-center justify-center flex-shrink-0">{icon}</div>
    <div className="flex-1 min-w-0">
      <p className={`text-sm font-bold ${danger ? 'text-rose-600' : 'text-slate-800'}`}>{label}</p>
      <p className="text-[11px] text-slate-500 font-medium">{hint}</p>
    </div>
  </li>
);
