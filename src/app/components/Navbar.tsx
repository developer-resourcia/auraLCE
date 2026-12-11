import React, { useEffect, useRef, useState } from 'react';
import { Brain, ChevronLeft, User, LogOut } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { ReplayButton } from '../walkthrough/ReplayButton';
import { AVATAR_PALETTES, hashAvatarPalette } from '../data/palette';

interface NavbarProps {
  showBackButton?: boolean;
  onBack?: () => void;
  centerSlot?: React.ReactNode;
}

export const Navbar: React.FC<NavbarProps> = ({ showBackButton = false, onBack, centerSlot }) => {
  const navigate = useNavigate();
  const { user, teacherProfile, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const teacherName = teacherProfile
    ? `${teacherProfile.first_name ?? ''} ${teacherProfile.last_name ?? ''}`.trim()
    : '';
  const teacherEmail = teacherProfile?.login_email ?? '';
  const teacherId = user?.id ?? '';

  const initials = teacherName
    ? teacherName.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
    : '?';
  const palette = teacherId ? hashAvatarPalette(teacherId) : AVATAR_PALETTES[0];

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const handleSignOut = async () => {
    setMenuOpen(false);
    await signOut();
    navigate('/signin');
  };

  return (
    <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-slate-200/60 transition-all duration-300 pt-safe">
      <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
        {/* Brand or Back Button */}
        <div className="flex items-center">
          {showBackButton ? (
            <button
              onClick={onBack}
              className="flex items-center gap-2 text-slate-600 hover:text-indigo-600 transition-colors font-bold group"
            >
              <div className="p-2 rounded-xl bg-slate-100 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors">
                <ChevronLeft size={24} />
              </div>
              <span className="text-lg">Back</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex items-center gap-2.5 group"
            >
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 shadow-lg shadow-indigo-100 flex items-center justify-center group-hover:scale-105 transition-transform">
                <Brain size={22} strokeWidth={2.5} className="text-white" />
              </div>
              <span className="text-lg font-extrabold tracking-tight text-slate-900">AuraForgeLCE</span>
            </button>
          )}
        </div>

        {centerSlot && (
          <div className="flex-1 min-w-0 max-w-full ml-1 mr-4 flex items-center justify-end">{centerSlot}</div>
        )}

        {/* Right Actions */}
        <div className="flex items-center gap-2 sm:gap-6">
          <ReplayButton />
          <div className="flex items-center gap-3 pl-3 sm:pl-6 sm:border-l border-slate-200">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-bold text-slate-800">{teacherName || '—'}</p>
              <p className="text-xs font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full inline-block mt-0.5">Teacher</p>
            </div>
            <div ref={menuRef} className="relative" data-tour="nav-avatar">
              <motion.button
                type="button"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setMenuOpen(o => !o)}
                aria-label="Open account menu"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                className="w-11 h-11 rounded-full p-0.5 border-2 border-indigo-100 cursor-pointer relative focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <div className={`w-full h-full rounded-full bg-gradient-to-br ${palette} flex items-center justify-center`}>
                  <span className="text-sm font-black text-white select-none">{initials}</span>
                </div>
                <div className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-white rounded-full"></div>
              </motion.button>

              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 top-[calc(100%+0.5rem)] w-52 bg-white rounded-2xl border border-slate-100 shadow-xl overflow-hidden z-50"
                  >
                    <div className="px-4 py-3 border-b border-slate-100">
                      <p className="text-sm font-bold text-slate-800 truncate">{teacherName || '—'}</p>
                      <p className="text-[11px] text-slate-500 font-medium truncate">{teacherEmail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); navigate('/profile'); }}
                      className="w-full px-4 py-2.5 flex items-center gap-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      <User size={15} strokeWidth={2.5} className="text-indigo-600" />
                      Profile
                    </button>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full px-4 py-2.5 flex items-center gap-2.5 text-sm font-bold text-rose-600 hover:bg-rose-50 transition-colors border-t border-slate-100"
                    >
                      <LogOut size={15} strokeWidth={2.5} />
                      Sign Out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
};
