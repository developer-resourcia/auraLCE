import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X, ChevronLeft, ChevronRight, Check } from 'lucide-react';
import type { WalkthroughConfig } from './types';
import { placeTooltip, type Rect } from './placement';

interface Props {
  config: WalkthroughConfig;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLElement | null>;
}

export const WalkthroughOverlay: React.FC<Props> = ({ config, onClose, triggerRef }) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [vp, setVp] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [tipSize, setTipSize] = useState({ w: 340, h: 240 });
  const [missing, setMissing] = useState(false);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);

  const tipWidth = Math.min(340, vp.width - 24);

  const step = config.steps[stepIdx];
  const total = config.steps.length;
  const isCenter = step?.center || missing || !rect;

  // measurement loop
  useEffect(() => {
    if (!step) return;
    if (step.center) {
      setRect(null);
      setMissing(false);
      return;
    }
    setMissing(false);
    let cancelled = false;
    let tries = 0;
    let intervalId: number | undefined;

    const measure = () => {
      const el = document.querySelector(step.selector) as HTMLElement | null;
      if (el) {
        const r = el.getBoundingClientRect();
        setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
        return true;
      }
      return false;
    };

    const tryFind = () => {
      if (cancelled) return;
      const el = document.querySelector(step.selector) as HTMLElement | null;
      if (el) {
        try { el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' }); } catch {}
        setTimeout(measure, 250);
        intervalId = window.setInterval(measure, 400);
        return;
      }
      tries++;
      if (tries >= 30) {
        if (import.meta.env?.DEV) console.warn('[walkthrough] target missing:', step.selector);
        setMissing(true);
        return;
      }
      setTimeout(tryFind, 100);
    };
    tryFind();

    const onResize = () => { setVp({ width: window.innerWidth, height: window.innerHeight }); measure(); };
    const onScroll = () => measure();
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);

    return () => {
      cancelled = true;
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [step]);

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); back(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // focus management
  useEffect(() => {
    titleRef.current?.focus();
  }, [stepIdx]);

  const close = () => {
    onClose();
    setTimeout(() => triggerRef.current?.focus(), 0);
  };
  const next = () => {
    if (stepIdx < total - 1) setStepIdx(i => i + 1);
    else close();
  };
  const back = () => {
    if (stepIdx > 0) setStepIdx(i => i - 1);
  };

  if (!step) return null;

  const { top, left, placement } = placeTooltip(isCenter ? null : rect, vp, tipSize.w, tipSize.h);
  const Icon = step.icon;

  const overlay = (
    <motion.div
      key={config.id}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[100]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="walkthrough-title"
    >
      {/* aria-live announcer */}
      <div className="sr-only" aria-live="polite">
        Step {stepIdx + 1} of {total}: {step.title}. {step.body}
      </div>

      {isCenter ? (
        <div
          className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm"
          onClick={close}
        />
      ) : rect ? (
        <motion.div
          className="absolute pointer-events-none rounded-[18px] ring-2 ring-indigo-600 ring-offset-2 ring-offset-transparent"
          initial={false}
          animate={{
            top: rect.top - 8,
            left: rect.left - 8,
            width: rect.width + 16,
            height: rect.height + 16,
          }}
          transition={{ type: 'spring', stiffness: 260, damping: 28 }}
          style={{ boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.65)' }}
        />
      ) : null}

      <motion.div
        key={stepIdx}
        ref={(el) => {
          tipRef.current = el;
          if (el) {
            const r = el.getBoundingClientRect();
            if (Math.abs(r.width - tipSize.w) > 1 || Math.abs(r.height - tipSize.h) > 1) {
              setTipSize({ w: r.width, h: r.height });
            }
          }
        }}
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2 }}
        className="absolute bg-white rounded-2xl shadow-2xl border border-slate-100 p-5"
        style={{ top, left, width: tipWidth }}
      >
        <button
          type="button"
          onClick={close}
          aria-label="Close walkthrough"
          className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
        >
          <X size={16} strokeWidth={2.5} />
        </button>

        <div className="flex items-start gap-3 mb-3 pr-6">
          <div
            aria-hidden="true"
            className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-lg flex-shrink-0"
          >
            <Icon size={20} strokeWidth={2.5} />
          </div>
          <div className="min-w-0">
            <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 rounded-full px-2 py-0.5 mb-1">
              Step {stepIdx + 1} of {total}
            </span>
            <h2
              id="walkthrough-title"
              ref={titleRef}
              tabIndex={-1}
              className="text-base font-bold tracking-tight text-slate-900 outline-none"
            >
              {step.title}
            </h2>
          </div>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed mb-4">{step.body}</p>

        <div className="flex items-center justify-center gap-1.5 mb-4">
          {config.steps.map((_, i) => (
            <span
              key={i}
              className={
                i === stepIdx
                  ? 'h-1.5 w-6 rounded-full bg-indigo-600'
                  : 'h-1.5 w-1.5 rounded-full bg-slate-200'
              }
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={close}
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
          >
            Skip
          </button>
          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={back}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors flex items-center gap-1"
              >
                <ChevronLeft size={14} strokeWidth={2.5} /> Back
              </button>
            )}
            {stepIdx < total - 1 ? (
              <button
                type="button"
                onClick={next}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-gradient-to-br from-indigo-600 to-violet-600 hover:shadow-lg transition-shadow flex items-center gap-1"
              >
                Next <ChevronRight size={14} strokeWidth={2.5} />
              </button>
            ) : (
              <button
                type="button"
                onClick={close}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-gradient-to-br from-emerald-500 to-teal-500 hover:shadow-lg transition-shadow flex items-center gap-1"
              >
                <Check size={14} strokeWidth={2.5} /> Got it
              </button>
            )}
          </div>
        </div>
        {placement === 'center' && <span className="sr-only">{placement}</span>}
      </motion.div>
    </motion.div>
  );

  return createPortal(<AnimatePresence>{overlay}</AnimatePresence>, document.body);
};
