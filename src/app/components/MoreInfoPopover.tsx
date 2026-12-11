import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Info, X } from 'lucide-react';

interface MoreInfoPopoverProps {
  title?: string;
  className?: string;
  children: React.ReactNode;
}

export const MoreInfoPopover: React.FC<MoreInfoPopoverProps> = ({ title = 'Details', className, children }) => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        className={`inline-flex items-center gap-1 cursor-pointer text-[10px] font-bold text-indigo-600 hover:text-indigo-600 select-none ${className ?? ''}`}
      >
        <Info size={11} strokeWidth={2.5} />
        More info
      </button>

      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              key="backdrop"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
              onClick={(e) => { e.stopPropagation(); setOpen(false); }}
            >
              <motion.div
                key="card"
                initial={{ opacity: 0, y: 30, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 30, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden"
              >
                <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-100">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0">
                      <Info size={14} strokeWidth={2.5} />
                    </span>
                    <p className="text-sm font-extrabold text-slate-800 truncate">{title}</p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setOpen(false); }}
                    className="w-8 h-8 rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center flex-shrink-0"
                    aria-label="Close"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="p-5 text-xs text-slate-600 font-medium space-y-2">
                  {children}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
};
