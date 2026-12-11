import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { X, ZoomIn } from 'lucide-react';

/**
 * A question's illustration image with an overlaid "I can't see" button that
 * opens an enlarged modal showing the question text + a larger image.
 *
 * Shared across every student-facing question surface (LearnDetail, the
 * QuestionPreview player used by practice + quizzes, and the quiz review page)
 * so the box, button, and zoom modal stay consistent in one place.
 */
export const QuestionImage: React.FC<{
  imageUrl: string;
  /** Rendered in the modal header. Accepts a string or already-rendered node. */
  question: React.ReactNode;
  /** Optional label shown above the question in the modal header. */
  eyebrow?: string;
  /** Extra classes for the outer box (e.g. fixed sizing). */
  boxClassName?: string;
  /** Classes applied to the inline (non-zoomed) image. */
  imgClassName?: string;
  /** Reset key — when it changes, any open zoom is closed (e.g. question id). */
  resetKey?: React.Key;
}> = ({
  imageUrl,
  question,
  eyebrow,
  boxClassName = 'rounded-2xl border border-slate-200 bg-slate-50 p-3 flex justify-center',
  imgClassName = 'max-h-64 object-contain rounded-xl',
  resetKey,
}) => {
  const [open, setOpen] = useState(false);

  // Close the modal whenever the host swaps to a different question.
  useEffect(() => { setOpen(false); }, [resetKey]);

  // Escape closes the enlarged view.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <div className={`relative ${boxClassName}`}>
        <img
          src={imageUrl}
          alt="Question illustration"
          className={imgClassName}
          onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
        />
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur border border-slate-200 text-slate-700 text-xs font-bold shadow-md hover:border-indigo-300 hover:text-indigo-600 transition-all"
        >
          <ZoomIn size={14} strokeWidth={2.5} />
          I can't see
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            onClick={e => e.stopPropagation()}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 md:px-6 pt-5 pb-3 border-b border-slate-100 flex items-start gap-3">
              <div className="flex-1 min-w-0">
                {eyebrow && (
                  <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 mb-1">
                    {eyebrow}
                  </p>
                )}
                <p className="text-base md:text-lg font-extrabold text-slate-900 leading-snug">
                  {question}
                </p>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="w-9 h-9 rounded-lg text-slate-400 hover:bg-slate-100 flex items-center justify-center flex-shrink-0"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-slate-50 p-4 md:p-6 flex items-center justify-center">
              <img
                src={imageUrl}
                alt="Question illustration"
                className="max-w-full max-h-[70vh] object-contain rounded-2xl shadow-md bg-white"
              />
            </div>
          </motion.div>
        </div>
      )}
    </>
  );
};
