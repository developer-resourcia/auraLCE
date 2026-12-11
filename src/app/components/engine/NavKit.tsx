import React from 'react';
import { ChevronRight } from 'lucide-react';

// One navigation-pane look for every Engine stage (Outline, Resource, Practice, Quiz):
// top items are cards with a rose number badge; their children hang off coloured guide lines
// (amber → emerald → cyan by depth) with a tick per row; plain fields are violet leaves.

export const NAV_LEVELS = [
  { line: 'border-amber-300/25', tick: 'bg-amber-300/25', chip: 'bg-amber-400/15 text-amber-200 ring-amber-400/30', text: 'text-[11.5px] font-semibold text-slate-200' },
  { line: 'border-emerald-300/20', tick: 'bg-emerald-300/20', chip: 'bg-emerald-400/10 text-emerald-200 ring-emerald-400/25', text: 'text-[11px] text-slate-300' },
  { line: 'border-cyan-300/20', tick: 'bg-cyan-300/20', chip: 'bg-cyan-400/10 text-cyan-200 ring-cyan-400/25', text: 'text-[11px] text-slate-400' },
  { line: 'border-violet-300/20', tick: 'bg-violet-300/20', chip: 'bg-violet-400/10 text-violet-200 ring-violet-400/25', text: 'text-[10.5px] text-slate-400' },
];
const lvl = (level: number) => NAV_LEVELS[Math.max(0, Math.min(level - 1, NAV_LEVELS.length - 1))];

// Fold arrow, or an equal-width spacer so labels stay aligned.
export const NavFold: React.FC<{ open?: boolean; onToggle?: () => void; size?: string }> = ({ open, onToggle, size = 'h-4 w-4' }) => onToggle ? (
  <button type="button" onClick={onToggle} aria-label={open ? 'Collapse' : 'Expand'} aria-expanded={!!open}
    className={`grid ${size} flex-shrink-0 place-items-center rounded text-slate-500 hover:bg-white/[0.08] hover:text-white`}>
    <ChevronRight size={11} className={`transition-transform ${open ? 'rotate-90' : ''}`} />
  </button>
) : <span className={`${size} flex-shrink-0`} />;

// Top item: card with a number badge, a small eyebrow label and the title.
export const NavCard: React.FC<{
  badge: React.ReactNode; eyebrow?: string; title: string; onPick: () => void;
  open?: boolean; onToggle?: () => void; active?: boolean; actions?: React.ReactNode; children?: React.ReactNode;
}> = ({ badge, eyebrow, title, onPick, open, onToggle, active = true, actions, children }) => (
  <li className={`rounded-xl ring-1 transition-colors ${active ? 'bg-white/[0.035] ring-white/[0.08]' : 'bg-white/[0.015] ring-white/[0.04]'}`}>
    <div className="flex items-center gap-1 px-1 py-1.5">
      <NavFold open={open} onToggle={onToggle} size="h-5 w-5" />
      <button type="button" onClick={onPick} title={title} className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-0.5 text-left hover:bg-white/[0.05]">
        <span className="grid h-6 min-w-6 flex-shrink-0 place-items-center rounded-md bg-rose-500/25 px-1 text-[11px] font-black tabular-nums text-rose-100 ring-1 ring-rose-400/50">{badge}</span>
        <span className="min-w-0 flex-1">
          {eyebrow && <span className="block text-[9.5px] font-bold uppercase tracking-widest text-rose-300/70">{eyebrow}</span>}
          <span className={`block truncate text-[12.5px] font-bold ${active ? 'text-slate-100' : 'text-slate-400'}`}>{title}</span>
        </span>
      </button>
      {actions}
    </div>
    {children}
  </li>
);

// The children of a card / item, on a guide line in their level's colour.
export const NavBranch: React.FC<{ level: number; inCard?: boolean; children: React.ReactNode }> = ({ level, inCard, children }) => (
  <ul className={`border-l ${lvl(level).line} ${inCard ? 'mb-2 ml-[22px] mr-1' : 'ml-2'}`}>{children}</ul>
);

const Tick: React.FC<{ level: number }> = ({ level }) => <span aria-hidden className={`absolute left-0 top-[12px] h-px w-2.5 ${lvl(level).tick}`} />;

// A child row: tick, fold, optional number / tag chip, label, optional count.
export const NavItem: React.FC<{
  level: number; label: string; onPick: () => void; chip?: React.ReactNode; count?: number;
  open?: boolean; onToggle?: () => void; title?: string; actions?: React.ReactNode; children?: React.ReactNode;
}> = ({ level, label, onPick, chip, count, open, onToggle, title, actions, children }) => {
  const l = lvl(level);
  return (
    <li className="relative pl-3">
      <Tick level={level} />
      <div className="flex items-center gap-0.5">
        <NavFold open={open} onToggle={onToggle} />
        <button type="button" onClick={onPick} title={title ?? label} className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1 py-[3px] text-left hover:bg-white/[0.05]">
          {chip != null && <span className={`flex-shrink-0 rounded px-1 text-[10px] font-bold tabular-nums ring-1 ${l.chip}`}>{chip}</span>}
          <span className={`min-w-0 flex-1 truncate hover:text-white ${l.text}`}>{label}</span>
          {count != null && <span className="grid h-4 min-w-[16px] flex-shrink-0 place-items-center rounded-full bg-white/[0.06] px-1 text-[9.5px] font-bold tabular-nums text-slate-400">{count}</span>}
        </button>
        {actions}
      </div>
      {children}
    </li>
  );
};

// A plain field (Content, Options, Image url …): violet text on its branch.
export const NavLeaf: React.FC<{ level: number; label: string; onPick: () => void; icon?: React.ReactNode }> = ({ level, label, onPick, icon }) => (
  <li className="relative pl-3">
    <Tick level={level} />
    <button type="button" onClick={onPick} className="ml-4 flex w-[calc(100%-1rem)] items-center gap-1.5 truncate rounded-md px-1.5 py-[3px] text-left text-[10.5px] text-violet-300/80 hover:bg-white/[0.05] hover:text-violet-100">
      {icon}<span className="truncate">{label}</span>
    </button>
  </li>
);
