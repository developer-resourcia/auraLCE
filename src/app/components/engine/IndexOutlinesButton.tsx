import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Hash, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { supabase, logSbError } from '../../../utils/supabase/client';
import { hasIndexIds, withIndexIds } from '../../../utils/outlineIndex';
import { capture } from '../../../utils/versions';

// One-time bulk pass: adds index_id to every stored outline the teacher picks. Only subjects
// with a non-empty outline are listed; each write is kept in History so it can be undone.
interface Row { sourceId: string; subjectId: string; subject: string; className: string; items: number; numbered: boolean }

const countItems = (o: any[]) => o.reduce((n, u) => n + 1 + (u?.chapters ?? []).reduce((m: number, c: any) =>
  m + 1 + (c?.topics ?? []).reduce((k: number, t: any) =>
    k + 1 + (t?.data ?? t?.headings ?? []).length + (t?.segments ?? []).length, 0), 0), 0);

export function IndexOutlinesButton({ subjectIds, onDone }: { subjectIds: string[]; onDone?: (sourceIds: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);

  const load = async () => {
    setRows(null);
    if (!subjectIds.length) { setRows([]); return; }
    const [{ data: src, error }, { data: subs }] = await Promise.all([
      supabase.from('Aura_Source').select('id, subject_id, final_structure, created_at').in('subject_id', subjectIds).order('created_at', { ascending: true }),
      supabase.from('Aura_Subjects').select('id, name, class_id').in('id', subjectIds),
    ]);
    if (logSbError('IndexOutlines:load', error)) { setRows([]); toast.error("Couldn't load outlines"); return; }
    const classIds = [...new Set((subs ?? []).map((s: any) => s.class_id).filter(Boolean))];
    const { data: classes } = classIds.length ? await supabase.from('Aura_Classes').select('id, name').in('id', classIds) : { data: [] as any[] };
    const seen = new Set<string>();
    const list: Row[] = [];
    // The engine uses each subject's first source row as its outline.
    for (const s of (src ?? []) as any[]) {
      if (seen.has(s.subject_id)) continue;
      seen.add(s.subject_id);
      const o = s.final_structure;
      if (!Array.isArray(o) || !o.length) continue;
      const sub = (subs ?? []).find((x: any) => x.id === s.subject_id);
      list.push({
        sourceId: s.id, subjectId: s.subject_id, subject: sub?.name ?? 'Untitled subject',
        className: (classes ?? []).find((c: any) => c.id === sub?.class_id)?.name ?? '',
        items: countItems(o), numbered: hasIndexIds(o),
      });
    }
    list.sort((a, b) => a.className.localeCompare(b.className) || a.subject.localeCompare(b.subject));
    setRows(list);
    setPicked(new Set(list.filter((r) => !r.numbered).map((r) => r.sourceId)));
  };

  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const submit = async () => {
    const chosen = (rows ?? []).filter((r) => picked.has(r.sourceId));
    if (!chosen.length) return;
    setBusy({ done: 0, total: chosen.length });
    const ok: string[] = [];
    const failed: string[] = [];
    for (const r of chosen) {
      // Re-read right before writing so nobody's newer save is lost.
      const { data, error } = await supabase.from('Aura_Source').select('final_structure').eq('id', r.sourceId).maybeSingle();
      const o = (data as any)?.final_structure;
      if (error || !Array.isArray(o)) { failed.push(r.subject); }
      else if (hasIndexIds(o)) { ok.push(r.sourceId); }
      else {
        const cap = capture(`outline:${r.sourceId}`, r.subjectId, 'Standard shape + index_id');
        const prev = await cap.read('Aura_Source', r.sourceId, ['final_structure']);
        const { error: wErr } = await supabase.from('Aura_Source')
          .update({ final_structure: withIndexIds(o), updated_at: new Date().toISOString() }).eq('id', r.sourceId);
        if (logSbError('IndexOutlines:write', wErr)) failed.push(r.subject);
        else { cap.keep(prev); await cap.commit(); ok.push(r.sourceId); }
      }
      setBusy((b) => b && { ...b, done: b.done + 1 });
    }
    setBusy(null);
    if (failed.length) toast.error(`Couldn't number: ${failed.join(', ')}`);
    if (ok.length) toast.success(`${ok.length} outline${ok.length === 1 ? '' : 's'} updated to the standard shape`);
    onDone?.(ok);
    await load();
  };

  const allOn = !!rows?.length && rows.every((r) => picked.has(r.sourceId));

  return (
    <>
      <button
        onClick={() => { setOpen(true); void load(); }}
        className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-md text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white"
        aria-label="Update outlines to the standard shape"
        title="Update outlines to the standard shape"
      >
        <Hash size={15} />
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[200] grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => !busy && setOpen(false)}>
          <div className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-[#1c1c1f] ring-1 ring-white/[0.08]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start gap-3 border-b border-white/[0.06] px-5 py-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-100">Update outlines to the standard shape</p>
                <p className="mt-0.5 text-xs text-slate-400">Fills every missing field (e.g. empty segments) and numbers every item with index_id. Existing values are kept. Each change can be undone from History.</p>
              </div>
              <button onClick={() => !busy && setOpen(false)} className="grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-white/[0.06] hover:text-white" aria-label="Close">
                <X size={15} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
              {!rows ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400"><Loader2 size={14} className="animate-spin" /> Finding outlines…</div>
              ) : !rows.length ? (
                <p className="py-10 text-center text-xs text-slate-400">No subjects with an outline.</p>
              ) : (
                <>
                  <button
                    onClick={() => setPicked(allOn ? new Set() : new Set(rows.map((r) => r.sourceId)))}
                    className="mb-1 px-2 py-1 text-[11px] font-semibold text-cyan-300 hover:text-cyan-200"
                  >
                    {allOn ? 'Clear all' : 'Select all'}
                  </button>
                  {rows.map((r) => {
                    const on = picked.has(r.sourceId);
                    return (
                      <button
                        key={r.sourceId}
                        onClick={() => toggle(r.sourceId)}
                        className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors ${on ? 'bg-cyan-500/10' : 'hover:bg-white/[0.04]'}`}
                      >
                        <span className={`grid h-4 w-4 flex-shrink-0 place-items-center rounded ring-1 ${on ? 'bg-cyan-500 ring-cyan-400 text-black' : 'ring-white/20'}`}>
                          {on && <Check size={11} strokeWidth={3} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-slate-200">{r.subject}</span>
                          <span className="block truncate text-[11px] text-slate-500">{[r.className, `${r.items} items`].filter(Boolean).join(' · ')}</span>
                        </span>
                        {r.numbered && <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">Up to date</span>}
                      </button>
                    );
                  })}
                </>
              )}
            </div>
            <div className="flex items-center gap-2 border-t border-white/[0.06] px-5 py-3">
              <p className="flex-1 text-xs text-slate-400">
                {busy ? `Updating ${busy.done} of ${busy.total}…` : `${picked.size} selected`}
              </p>
              <button
                onClick={submit}
                disabled={!!busy || !picked.size}
                className="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-cyan-400 disabled:opacity-40"
              >
                {busy && <Loader2 size={12} className="animate-spin" />} Submit
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
