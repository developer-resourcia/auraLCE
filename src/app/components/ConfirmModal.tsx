import React, { useCallback, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, X } from 'lucide-react';

export type ConfirmOptions = {
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'violet' | 'indigo' | 'emerald' | 'rose';
};

const toneStyles: Record<NonNullable<ConfirmOptions['tone']>, { grad: string; ring: string; icon: string }> = {
  violet:  { grad: 'from-violet-600 to-indigo-600', ring: 'shadow-violet-200',  icon: 'from-violet-500 to-indigo-500' },
  indigo:  { grad: 'from-indigo-600 to-blue-600',   ring: 'shadow-indigo-200',  icon: 'from-indigo-500 to-blue-500' },
  emerald: { grad: 'from-emerald-500 to-teal-600',  ring: 'shadow-emerald-200', icon: 'from-emerald-500 to-teal-500' },
  rose:    { grad: 'from-rose-500 to-rose-600',     ring: 'shadow-rose-200',    icon: 'from-rose-500 to-rose-600' },
};

/**
 * Returns [confirm, host].
 *  - `confirm(opts)` opens a contextual modal and resolves to true/false.
 *  - render `{host}` once inside the component tree.
 */
export function useConfirm(): [(opts: ConfirmOptions) => Promise<boolean>, React.ReactNode] {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);

  const confirm = useCallback((o: ConfirmOptions) => {
    setOpts(o);
    return new Promise<boolean>(resolve => { resolver.current = resolve; });
  }, []);

  const close = (result: boolean) => {
    resolver.current?.(result);
    resolver.current = null;
    setOpts(null);
  };

  const tone = toneStyles[opts?.tone ?? 'violet'];

  const host = (
    <AnimatePresence>
      {opts && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => close(false)}
            className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', stiffness: 340, damping: 28 }}
            className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm h-fit z-[60] bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden"
          >
            <div className="flex items-start gap-3 px-5 py-4 border-b border-slate-100">
              <div className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${tone.icon} text-white flex items-center justify-center flex-shrink-0 shadow-md ${tone.ring}`}>
                <Sparkles size={18} strokeWidth={2.5} />
              </div>
              <div className="flex-1 min-w-0 pt-0.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-violet-500">AI Action</p>
                <h2 className="text-base font-extrabold text-slate-900 leading-tight">{opts.title}</h2>
              </div>
              <button onClick={() => close(false)}
                className="w-8 h-8 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 transition-colors flex-shrink-0">
                <X size={16} strokeWidth={2.5} />
              </button>
            </div>

            <div className="px-5 py-4">
              <div className="text-sm text-slate-600 leading-relaxed">{opts.message}</div>
            </div>

            <div className="flex gap-2 px-5 pb-5">
              <button onClick={() => close(false)}
                className="flex-1 h-11 rounded-2xl border-2 border-slate-200 text-slate-700 text-sm font-bold hover:bg-slate-50 transition-all">
                {opts.cancelLabel ?? 'Cancel'}
              </button>
              <button onClick={() => close(true)}
                className={`flex-1 h-11 rounded-2xl bg-gradient-to-br ${tone.grad} text-white text-sm font-bold shadow-md ${tone.ring} hover:shadow-lg transition-all flex items-center justify-center gap-2`}>
                <Sparkles size={15} strokeWidth={2.5} />
                {opts.confirmLabel ?? 'Continue'}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );

  return [confirm, host];
}
