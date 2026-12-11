import React, { useEffect, useState } from 'react';
import { BookOpenCheck, Lock, ArrowRight } from 'lucide-react';

// Minimum reading time before the button opens: 30 s for Overview / Objectives / Key words,
// 1 min for Introduction, 2 min per Step by Step Understanding topic.
export const SHORT_GATE_MS = 30 * 1000;
export const SECTION_GATE_MS = 60 * 1000;
export const gateMsFor = (key: string) => (['overview', 'objectives', 'key_words'].includes(key) ? SHORT_GATE_MS : SECTION_GATE_MS);
export const STEP_GATE_MS = 2 * 60 * 1000;

// The section check button ("I am done with <section>", full width under the section). It counts
// down from when it first shows (ms = 0: no wait), or stays shut while `blocked` holds a reason.
export const ReadGateButton: React.FC<{ onClick: () => void; label: string; ms: number; next?: string; blocked?: string; className?: string }> = ({ onClick, label, ms, next, blocked, className = '' }) => {
  const [left, setLeft] = useState(ms);
  useEffect(() => {
    if (ms <= 0) return;
    const end = Date.now() + ms;
    const t = setInterval(() => {
      const r = Math.max(0, end - Date.now());
      setLeft(r);
      if (r === 0) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, [ms]);
  const ready = left === 0 && !blocked;
  const secs = Math.ceil(left / 1000);
  const hint = blocked
    ? blocked
    : left > 0
      ? `Take your time reading — this unlocks in ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
      : next ? `Answer a quick check to continue to ${next}` : 'Answer a quick check to finish this part';
  return (
    <button type="button" onClick={onClick} disabled={!ready}
      className={`group flex w-full items-center gap-4 rounded-2xl px-5 py-4 md:px-6 md:py-5 text-left transition-all ${ready
        ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30 ring-4 ring-blue-200 hover:bg-blue-700 hover:-translate-y-0.5 active:translate-y-0'
        : 'cursor-not-allowed bg-slate-100 text-slate-500 ring-1 ring-slate-200'} ${className}`}>
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${ready ? 'bg-white/15' : 'bg-white'}`}>
        {ready ? <BookOpenCheck size={24} /> : <Lock size={20} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg md:text-xl font-black leading-tight">{label}</span>
        <span className={`mt-1 block text-sm font-semibold tabular-nums ${ready ? 'text-blue-100' : 'text-slate-400'}`}>{hint}</span>
      </span>
      {ready && <ArrowRight size={24} className="shrink-0 transition-transform group-hover:translate-x-1" />}
    </button>
  );
};
