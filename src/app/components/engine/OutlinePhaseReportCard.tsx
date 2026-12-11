import React from 'react';
import { ChevronRight, FileText } from 'lucide-react';

type OutlinePhaseReportCardProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'title' | 'className'> & {
  title: string;
  subtitle: string;
  /** The report is open in the workspace. */
  selected?: boolean;
};

/** Chat card that opens an Outline phase report, styled like the Show Outline card. */
export const OutlinePhaseReportCard: React.FC<OutlinePhaseReportCardProps> = ({ title, subtitle, selected = false, ...props }) => (
  <button
    {...props}
    type="button"
    aria-current={selected || undefined}
    className={`group flex w-full items-center gap-3 rounded-2xl rounded-tl-md border bg-transparent px-3.5 py-2.5 text-left transition-colors hover:border-white/80 active:scale-[0.99] ${selected ? 'border-white/80' : 'border-white/40'}`}
  >
    <FileText size={16} className="flex-shrink-0 text-cyan-400" />
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-medium text-slate-100">{title}</span>
      <span className="block text-[11px] text-slate-500">{subtitle}</span>
    </span>
    <ChevronRight size={15} className={`flex-shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-cyan-300 ${selected ? 'text-cyan-300' : 'text-slate-500'}`} />
  </button>
);
