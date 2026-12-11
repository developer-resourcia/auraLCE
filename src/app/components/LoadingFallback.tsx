import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { RefreshCw, ChevronLeft, WifiOff } from 'lucide-react';
import { useNavigate } from 'react-router';

export function useSlowLoad(isLoading: boolean, delayMs: number = 12000): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!isLoading) { setSlow(false); return; }
    const t = setTimeout(() => setSlow(true), delayMs);
    return () => clearTimeout(t);
  }, [isLoading, delayMs]);
  return slow;
}

const PaperPlaneIllustration: React.FC = () => (
  <svg viewBox="0 0 240 160" className="w-full max-w-[260px] mx-auto" aria-hidden="true">
    <defs>
      <linearGradient id="planeGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="var(--brand-500)" />
        <stop offset="100%" stopColor="var(--brand-accent-600)" />
      </linearGradient>
      <linearGradient id="planeShadow" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="var(--brand-700)" />
        <stop offset="100%" stopColor="var(--brand-accent-600)" />
      </linearGradient>
    </defs>

    <motion.path
      d="M 14 130 Q 70 90, 110 110 T 200 60"
      fill="none"
      stroke="var(--brand-100)"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeDasharray="2 8"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
      className="motion-reduce:hidden"
    />

    <g className="motion-reduce:hidden">
      <circle cx="50" cy="38" r="6" fill="var(--brand-100)" />
      <circle cx="60" cy="34" r="8" fill="var(--brand-100)" />
      <circle cx="70" cy="38" r="6" fill="var(--brand-100)" />
      <circle cx="180" cy="110" r="5" fill="var(--brand-100)" />
      <circle cx="188" cy="106" r="7" fill="var(--brand-100)" />
      <circle cx="196" cy="110" r="5" fill="var(--brand-100)" />
    </g>

    <motion.g
      initial={{ x: 0, y: 0 }}
      animate={{ x: [0, 6, 0], y: [0, -4, 0] }}
      transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
    >
      <g transform="translate(196 48) rotate(-22)">
        <polygon points="0,0 44,12 18,16 14,30" fill="url(#planeGrad)" />
        <polygon points="44,12 18,16 22,28" fill="url(#planeShadow)" />
      </g>
    </motion.g>
  </svg>
);

export interface SlowLoadFallbackProps {
  onRetry?: () => void;
  onBack?: () => void;
  message?: string;
}

export const SlowLoadFallback: React.FC<SlowLoadFallbackProps> = ({ onRetry, onBack, message }) => {
  const navigate = useNavigate();
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const handleRetry = () => (onRetry ? onRetry() : window.location.reload());
  const handleBack = () => (onBack ? onBack() : navigate(-1));

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="w-full px-5 py-[29px] md:py-[37px] text-center"
      >
        <div className="-mt-6 md:-mt-8"><PaperPlaneIllustration /></div>

        <h2
          ref={headingRef}
          tabIndex={-1}
          className="mt-1 text-2xl md:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-600 via-indigo-600 to-violet-600 bg-clip-text text-transparent outline-none"
        >
          Hmm, this is taking longer than usual…
        </h2>

        <p className="mt-2 text-base md:text-lg text-slate-600 leading-relaxed max-w-lg mx-auto">
          {message ??
            'Your page is still loading, but the server is responding slowly. Try again, or come back in a moment.'}
        </p>

        {isOffline && (
          <div className="mt-3 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-sm font-bold">
            <WifiOff size={14} /> You appear to be offline
          </div>
        )}

        <div className="mt-5 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            onClick={handleRetry}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-gradient-to-br from-indigo-600 to-indigo-600 hover:from-indigo-600 hover:to-indigo-600 text-white px-6 py-3 rounded-2xl font-extrabold text-base shadow-lg shadow-indigo-200/60 transition-all hover:-translate-y-0.5 active:translate-y-0"
          >
            <RefreshCw size={18} strokeWidth={2.5} /> Try again
          </button>
          <button
            onClick={handleBack}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-700 px-6 py-3 rounded-2xl font-extrabold text-base border-2 border-slate-200 transition-colors"
          >
            <ChevronLeft size={18} strokeWidth={2.5} /> Go back
          </button>
        </div>

        <p className="mt-4 text-sm text-slate-500 font-medium max-w-md mx-auto">
          If this keeps happening, check your connection or contact your school administrator.
        </p>
      </motion.div>
    </div>
  );
};

export const ErrorFallback = SlowLoadFallback;
