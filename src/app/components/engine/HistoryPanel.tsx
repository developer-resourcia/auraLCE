// Version history of one scope (Outline of a source, or a chapter of Resource / Practice / Quiz /
// Present / Lesson), from Aura_Versions. Each entry is the state before a save; Restore puts it back
// (and can itself be undone).
import React, { useEffect, useState } from 'react';
import { History, Loader2, RotateCcw, X } from 'lucide-react';
import { toast } from 'sonner';
import { listHistory, restoreStep, type VersionStep } from '../../../utils/versions';

const when = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

export function HistoryPanel({ scope, subjectId, disabled, refreshKey, onRestored, onClose, onBusy }: {
  scope: string;
  subjectId: string;
  disabled?: boolean;
  refreshKey?: unknown;
  onRestored: (rows: VersionStep['rows']) => void | Promise<void>;
  onClose: () => void;
  /** True while a restore runs, so the editor can go read-only. */
  onBusy?: (busy: boolean) => void;
}) {
  const [steps, setSteps] = useState<VersionStep[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const reload = () => { listHistory(scope).then(setSteps).catch(() => setSteps([])); };
  useEffect(() => { setSteps(null); reload(); }, [scope, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const restore = async (s: VersionStep) => {
    setBusy(s.batchId);
    onBusy?.(true);
    try {
      const rows = await restoreStep(scope, s);
      if (!rows) return;
      await onRestored(rows);
      toast.success(`Restored version from ${when(s.createdAt)}`);
      reload();
    } catch (e: any) {
      toast.error(`Couldn't restore: ${e?.message ?? e}`);
    } finally {
      setBusy(null);
      onBusy?.(false);
    }
  };

  return (
    <div className="fixed right-3 top-36 z-50 flex max-h-[70vh] w-[380px] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-slate-900/95 shadow-2xl shadow-black/50 backdrop-blur md:right-6 md:top-24">
      <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-2.5">
        <History size={14} className="text-slate-400" />
        <p className="flex-1 text-[12.5px] font-semibold text-slate-100">Version history</p>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-slate-500 hover:bg-white/[0.06] hover:text-slate-200"><X size={13} /></button>
      </div>
      <p className="border-b border-white/[0.04] px-3 py-2 text-[11px] leading-snug text-slate-500">
        How it looked before each save, newest first. Last 100 changes, up to 7 days. Restoring can be undone.
      </p>
      <div className="min-h-0 flex-1 overflow-auto">
        {steps === null ? (
          <div className="grid place-items-center py-8 text-slate-500"><Loader2 size={16} className="animate-spin" /></div>
        ) : steps.length === 0 ? (
          <p className="py-8 text-center text-[12px] text-slate-500">No history yet. It starts with the next save.</p>
        ) : (
          <ul className="divide-y divide-white/[0.04]">
            {steps.map((s) => (
              <li key={s.batchId} className={`flex items-start gap-2 px-3 py-2.5 ${s.undoneAt ? 'opacity-50' : ''}`}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-medium text-slate-100">{when(s.createdAt)}</p>
                  <p className="truncate text-[11px] text-slate-500">
                    {s.label}{s.by ? ` · ${s.by}` : ''}{s.undoneAt ? ' · undone' : ''}
                  </p>
                </div>
                <button type="button" onClick={() => restore(s)} disabled={disabled || !!busy}
                  title={disabled ? 'Wait for autosave to finish' : 'Restore this version'}
                  className="flex flex-shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30 hover:bg-emerald-500/10 disabled:opacity-40">
                  {busy === s.batchId ? <Loader2 size={11} className="animate-spin" /> : <RotateCcw size={11} />} Restore
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
