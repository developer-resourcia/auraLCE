import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Hash, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { supabase, logSbError } from '../../../utils/supabase/client';
import { hasStrictPresentation, toStrictPresentation } from '../../../utils/presentSchema';
import { capture } from '../../../utils/versions';

// One-time bulk pass for Present: every stored segment presentation the teacher picks gets the standard
// shape (presentSchema) — unique ids and index_id on notes, images, annotations, videos, embeds and
// questions. Each write is kept in that chapter's Present History so it can be undone.
interface SRow { id: string; chapterId: string; items: number; ok: boolean }
interface Row { subjectId: string; subject: string; className: string; segments: number; items: number; rows: SRow[]; numbered: boolean }

const chunks = <T,>(xs: T[], n = 150) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const selectIn = async (table: string, cols: string, key: string, ids: string[]) => {
  const out: any[] = [];
  for (const part of chunks(ids)) {
    const { data, error } = await supabase.from(table).select(cols).in(key, part);
    if (logSbError(`IndexQuestions:${table}`, error)) throw error;
    out.push(...(data ?? []));
  }
  return out;
};

export function IndexPresentationsButton(_: { subjectIds?: string[] }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);

  const load = async () => {
    setRows(null);
    try {
      // Every live segment, followed up its part → chapter → unit → subject.
      const link = 'id, presentation, Lessons:Aura_Lessons!inner(chapter_id, Chapters:Aura_Chapters!inner(Units:Aura_Units!inner(Subjects:Aura_Subjects(id, name, class_id))))';
      const segs: any[] = [];
      for (let from = 0; ; from += 500) {
        const { data, error } = await supabase.from('Aura_Segments').select(link).is('archived_at', null).range(from, from + 499);
        if (logSbError('IndexPresentations:segments', error)) throw error;
        segs.push(...(data ?? []));
        if ((data ?? []).length < 500) break;
      }
      const one = (x: any) => (Array.isArray(x) ? x[0] : x);
      const subjectOf = (r: any) => one(one(one(one(r.Lessons)?.Chapters)?.Units)?.Subjects);
      const subs = [...new Map(segs.map(subjectOf).filter(Boolean).map((x: any) => [x.id, x])).values()];
      const classIds = [...new Set(subs.map((x: any) => x.class_id).filter(Boolean))] as string[];
      const classes = classIds.length ? await selectIn('Aura_Classes', 'id, name', 'id', classIds) : [];
      const bySubject = new Map<string, Row>();
      for (const r of segs) {
        const sub: any = subjectOf(r);
        if (!sub) continue;
        const p = r.presentation && typeof r.presentation === 'object' ? r.presentation : {};
        const items = ['notes', 'images', 'videos', 'embeds', 'practiceQuestions'].reduce((n, k) => n + (Array.isArray(p[k]) ? p[k].length : 0), 0);
        let row = bySubject.get(sub.id);
        if (!row) {
          row = { subjectId: sub.id, subject: sub.name ?? 'Untitled subject', className: classes.find((c) => c.id === sub.class_id)?.name ?? '', segments: 0, items: 0, rows: [], numbered: true };
          bySubject.set(sub.id, row);
        }
        const ok = hasStrictPresentation(r.presentation);
        row.rows.push({ id: r.id, chapterId: one(r.Lessons)?.chapter_id ?? '', items, ok });
        row.segments += 1; row.items += items;
        row.numbered &&= ok;
      }
      const list = [...bySubject.values()].sort((a, b) => a.className.localeCompare(b.className) || a.subject.localeCompare(b.subject));
      setRows(list);
      setPicked(new Set(list.filter((r) => !r.numbered).map((r) => r.subjectId)));
    } catch (e: any) { setRows([]); toast.error(`Couldn't load presentations: ${e?.message ?? e}`); }
  };

  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const submit = async () => {
    const chosen = (rows ?? []).filter((r) => picked.has(r.subjectId));
    const todo = chosen.flatMap((r) => r.rows.filter((q) => !q.ok).map((q) => ({ ...q, subjectId: r.subjectId, subject: r.subject })));
    if (!chosen.length) return;
    setBusy({ done: 0, total: todo.length });
    let ok = 0;
    const failed = new Set<string>();
    for (const q of todo) {
      // Re-read right before writing so nobody's newer save is lost.
      const { data, error } = await supabase.from('Aura_Segments').select('presentation').eq('id', q.id).maybeSingle();
      if (error || !data) failed.add(q.subject);
      else if (hasStrictPresentation((data as any).presentation)) ok++;
      else {
        // Same History scope the Engine's Present editor uses for this chapter.
        const cap = capture(`Present:${q.chapterId}`, q.subjectId, 'Present ids + index_id');
        const prev = await cap.read('Aura_Segments', q.id, ['presentation']);
        const { error: wErr } = await supabase.from('Aura_Segments')
          .update({ presentation: toStrictPresentation((data as any).presentation), updated_at: new Date().toISOString() }).eq('id', q.id);
        if (logSbError('IndexPresentations:write', wErr)) failed.add(q.subject);
        else { cap.keep(prev); await cap.commit(); ok++; }
      }
      setBusy((b) => b && { ...b, done: b.done + 1 });
    }
    setBusy(null);
    if (failed.size) toast.error(`Couldn't update: ${[...failed].join(', ')}`);
    if (ok || !todo.length) toast.success(`${ok} presentation${ok === 1 ? '' : 's'} updated to the standard shape`);
    await load();
  };

  const allOn = !!rows?.length && rows.every((r) => picked.has(r.subjectId));

  return (
    <>
      <button
        onClick={() => { setOpen(true); void load(); }}
        className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-md text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white"
        aria-label="Update presentations to the standard shape"
        title="Update presentations to the standard shape"
      >
        <Hash size={15} />
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[200] grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => !busy && setOpen(false)}>
          <div className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-[#1c1c1f] ring-1 ring-white/[0.08]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start gap-3 border-b border-white/[0.06] px-5 py-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-100">Update presentations</p>
                <p className="mt-0.5 text-xs text-slate-400">Gives every note, image, annotation, video, embed and question in each segment's presentation a unique id and numbers it with index_id (1, 2, 3 in its list). Existing content is kept. Each change can be undone from History.</p>
              </div>
              <button onClick={() => !busy && setOpen(false)} className="grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-white/[0.06] hover:text-white" aria-label="Close">
                <X size={15} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
              {!rows ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400"><Loader2 size={14} className="animate-spin" /> Finding presentations…</div>
              ) : !rows.length ? (
                <p className="py-10 text-center text-xs text-slate-400">No subjects with presentations.</p>
              ) : (
                <>
                  <button
                    onClick={() => setPicked(allOn ? new Set() : new Set(rows.map((r) => r.subjectId)))}
                    className="mb-1 px-2 py-1 text-[11px] font-semibold text-cyan-300 hover:text-cyan-200"
                  >
                    {allOn ? 'Clear all' : 'Select all'}
                  </button>
                  {rows.map((r) => {
                    const on = picked.has(r.subjectId);
                    return (
                      <button
                        key={r.subjectId}
                        onClick={() => toggle(r.subjectId)}
                        className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors ${on ? 'bg-cyan-500/10' : 'hover:bg-white/[0.04]'}`}
                      >
                        <span className={`grid h-4 w-4 flex-shrink-0 place-items-center rounded ring-1 ${on ? 'bg-cyan-500 ring-cyan-400 text-black' : 'ring-white/20'}`}>
                          {on && <Check size={11} strokeWidth={3} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-slate-200">{r.subject}</span>
                          <span className="block truncate text-[11px] text-slate-500">{[r.className, `${r.segments} segments`, `${r.items} items`].filter(Boolean).join(' · ')}</span>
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
