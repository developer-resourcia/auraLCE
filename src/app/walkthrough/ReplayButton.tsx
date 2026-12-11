import React, { useRef } from 'react';
import { motion } from 'motion/react';
import { Sparkles } from 'lucide-react';
import { useWalkthroughContext } from './WalkthroughProvider';

interface Props {
  /** When true, render even if no walkthrough is registered (for auth pages where the page itself registers). */
  alwaysShow?: boolean;
}

export const ReplayButton: React.FC<Props> = ({ alwaysShow = false }) => {
  const { replay, available, _setTrigger } = useWalkthroughContext();
  const btnRef = useRef<HTMLButtonElement | null>(null);

  if (!alwaysShow && !available) return null;

  return (
    <div className="relative flex items-center">
      <motion.button
        ref={(el) => { btnRef.current = el; _setTrigger(el); }}
        type="button"
        onClick={replay}
        aria-label="Show page walkthrough"
        animate={{ scale: [1, 1.06, 1] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        whileHover={{ y: -1 }}
        className="sm:hidden inline-flex items-center justify-center w-10 h-10 rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-200 ring-2 ring-white hover:shadow-xl transition-shadow"
      >
        <Sparkles size={18} strokeWidth={2.5} fill="currentColor" aria-hidden="true" />
      </motion.button>
      <motion.button
        type="button"
        onClick={replay}
        aria-label="Show page walkthrough"
        animate={{ scale: [1, 1.06, 1] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        whileHover={{ y: -1 }}
        className="ml-auto hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-200 ring-2 ring-white hover:shadow-xl transition-shadow"
      >
        <Sparkles size={18} strokeWidth={2.5} fill="currentColor" aria-hidden="true" />
      </motion.button>
    </div>
  );
};
