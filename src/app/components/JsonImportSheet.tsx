import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Copy, Check, ClipboardPaste, AlertCircle } from 'lucide-react';

export type ImportMode = 'append' | 'replace';

interface JsonImportSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  iconClassName?: string;
  hint?: React.ReactNode;
  sampleJson: string;
  placeholder?: string;
  importLabel: string;
  showMode?: boolean;
  mode?: ImportMode;
  onModeChange?: (m: ImportMode) => void;
  onImport: (text: string) => void;
  importError?: string | null;
  setImportError?: (e: string | null) => void;
}

export const JsonImportSheet: React.FC<JsonImportSheetProps> = ({
  open,
  onClose,
  title,
  subtitle = 'IMPORT',
  icon,
  iconClassName = 'bg-gradient-to-br from-slate-700 to-slate-900',
  hint,
  sampleJson,
  placeholder,
  importLabel,
  showMode = true,
  mode = 'append',
  onModeChange,
  onImport,
  importError,
  setImportError,
}) => {
  const [text, setText] = useState('');
  const [internalError, setInternalError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const error = importError !== undefined ? importError : internalError;
  const setError = setImportError ?? setInternalError;

  useEffect(() => {
    if (!open) {
      setText('');
      setError(null);
      setCopied(false);
    }
  }, [open]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sampleJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* noop */
    }
  };

  const handleSubmit = () => {
    if (!text.trim()) return;
    try {
      onImport(text);
    } catch (err: any) {
      setError(err?.message ?? String(err));
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-end justify-center"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            onClick={e => e.stopPropagation()}
            className="bg-white w-full md:max-w-3xl rounded-t-[2rem] shadow-2xl flex flex-col max-h-[92vh]"
          >
            <div className="flex justify-center pt-3 pb-1 flex-shrink-0">
              <div className="w-12 h-1.5 rounded-full bg-slate-200" />
            </div>

            <div className="flex items-center justify-between gap-3 px-6 md:px-8 pt-2 pb-5 border-b border-slate-100 flex-shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-11 h-11 rounded-2xl text-white flex items-center justify-center shadow-lg flex-shrink-0 ${iconClassName}`}>
                  {icon}
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">{subtitle}</p>
                  <h2 className="text-xl font-bold text-slate-800 truncate">{title}</h2>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  onClick={handleSubmit}
                  disabled={!text.trim()}
                  className="h-10 px-4 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white text-sm font-bold shadow-lg shadow-indigo-200 disabled:opacity-40 disabled:shadow-none transition-opacity inline-flex items-center gap-1.5"
                >
                  <Check size={15} strokeWidth={3} />
                  {importLabel}
                </button>
                <button
                  onClick={onClose}
                  aria-label="Close"
                  className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 md:px-8 py-5 space-y-5">
              {showMode && (
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Import Mode</p>
                  <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/70">
                    {(['append', 'replace'] as const).map(m => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onModeChange?.(m)}
                        className={`px-3 h-8 rounded-lg text-xs font-bold transition-all ${
                          mode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {m === 'append' ? 'Append' : 'Replace all'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

<div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm shadow-slate-200/40 p-4 md:p-5">
                <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Expected Format</p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-bold transition-all ${
                        copied ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {copied ? <Check size={13} strokeWidth={3} /> : <Copy size={13} strokeWidth={2.5} />}
                      {copied ? 'Copied!' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setText(sampleJson); setError(null); }}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition-all"
                    >
                      <ClipboardPaste size={13} strokeWidth={2.5} />
                      Use sample
                    </button>
                  </div>
                </div>
                <pre className="text-[11px] md:text-xs leading-relaxed text-slate-100 font-mono bg-slate-900 rounded-xl p-4 overflow-x-auto max-h-56 overflow-y-auto shadow-inner">
                  <code>{sampleJson}</code>
                </pre>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-2">Your JSON</label>
                <textarea
                  autoFocus
                  value={text}
                  onChange={e => { setText(e.target.value); setError(null); }}
                  rows={10}
                  spellCheck={false}
                  placeholder={placeholder}
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-100 focus:border-indigo-500 outline-none font-mono text-xs text-slate-800 resize-y min-h-[200px]"
                />
                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-2 flex items-start gap-2 text-rose-600 text-xs font-medium"
                  >
                    <AlertCircle size={14} className="flex-shrink-0 mt-0.5" strokeWidth={2.5} />
                    <span>{error}</span>
                  </motion.div>
                )}
              </div>
            </div>

          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
