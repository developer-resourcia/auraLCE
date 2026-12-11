import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Hash, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { supabase, logSbError } from '../../../utils/supabase/client';
import { hasStrictQuestions, toStrictQuestions } from '../../../utils/questionSchema';
import { capture } from '../../../utils/versions';

// One-time bulk pass for Practice + Quiz: every stored question list the teacher picks gets the
// standard shape (questionSchema) — unique ids and index_id. Only subjects with questions are
// listed; each write is kept in that chapter's History so it can be undone.
type Table = 'Aura_Practice' | 'Aura_QuizBank';
interface QRow { table: Table; id: string; chapterId: string; questions: number; ok: boolean }
interface Row { subjectId: string; subject: string; className: string; practice: number; quiz: number; rows: QRow[]; numbered: boolean }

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

export function IndexQuestionsButton(_: { subjectIds?: string[] }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);

  const load = async () => {
    setRows(null);
    try {
      // Every Practice / Quiz row, followed up its chapter → unit → subject (rows are linked by chapter_id).
      const link = 'id, chapter_id, questions, Chapters:Aura_Chapters!inner(id, Units:Aura_Units!inner(subject_id, Subjects:Aura_Subjects(id, name, class_id)))';
      const all = async (table: Table) => {
        const out: any[] = [];
        for (let from = 0; ; from += 500) {
          const { data, error } = await supabase.from(table).select(link).range(from, from + 499);
          if (logSbError(`IndexQuestions:${table}`, error)) throw error;
          out.push(...(data ?? []));
          if ((data ?? []).length < 500) return out;
        }
      };
      const [practice, quiz] = await Promise.all([all('Aura_Practice'), all('Aura_QuizBank')]);
      const subjectOf = (r: any) => { const ch = Array.isArray(r.Chapters) ? r.Chapters[0] : r.Chapters; const u = Array.isArray(ch?.Units) ? ch.Units[0] : ch?.Units; return Array.isArray(u?.Subjects) ? u.Subjects[0] : u?.Subjects; };
      const subs = [...new Map([...practice, ...quiz].map(subjectOf).filter(Boolean).map((x: any) => [x.id, x])).values()];
      const classIds = [...new Set(subs.map((x: any) => x.class_id).filter(Boolean))] as string[];
      const classes = classIds.length ? await selectIn('Aura_Classes', 'id, name', 'id', classIds) : [];
      const chapterSubject = new Map([...practice, ...quiz].map((r) => [r.chapter_id, subjectOf(r)?.id]));
      const bySubject = new Map<string, Row>();
      const add = (table: Table, r: any) => {
        const list = Array.isArray(r.questions) ? r.questions : [];
        const sid = chapterSubject.get(r.chapter_id);
        if (!sid || !list.length) return;
        let row = bySubject.get(sid);
        if (!row) {
          const sub: any = subs.find((x: any) => x.id === sid);
          row = { subjectId: sid, subject: sub?.name ?? 'Untitled subject', className: classes.find((c) => c.id === sub?.class_id)?.name ?? '', practice: 0, quiz: 0, rows: [], numbered: true };
          bySubject.set(sid, row);
        }
        const ok = hasStrictQuestions(list);
        row.rows.push({ table, id: r.id, chapterId: r.chapter_id, questions: list.length, ok });
        if (table === 'Aura_Practice') row.practice += list.length; else row.quiz += list.length;
        row.numbered &&= ok;
      };
      practice.forEach((r) => add('Aura_Practice', r));
      quiz.forEach((r) => add('Aura_QuizBank', r));
      const list = [...bySubject.values()].sort((a, b) => a.className.localeCompare(b.className) || a.subject.localeCompare(b.subject));
      setRows(list);
      setPicked(new Set(list.filter((r) => !r.numbered).map((r) => r.subjectId)));
    } catch (e: any) { setRows([]); toast.error(`Couldn't load questions: ${e?.message ?? e}`); }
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
      const { data, error } = await supabase.from(q.table).select('questions').eq('id', q.id).maybeSingle();
      const list = (data as any)?.questions;
      if (error || !Array.isArray(list)) failed.add(q.subject);
      else if (hasStrictQuestions(list)) ok++;
      else {
        // Same History scope the Engine's Practice / Quiz editor uses for this chapter.
        const cap = capture(`${q.table === 'Aura_Practice' ? 'Practice' : 'Quiz'}:${q.chapterId}`, q.subjectId, 'Question ids + index_id');
        const prev = await cap.read(q.table, q.id, ['questions']);
        const { error: wErr } = await supabase.from(q.table).update({ questions: toStrictQuestions(list) }).eq('id', q.id);
        if (logSbError('IndexQuestions:write', wErr)) failed.add(q.subject);
        else { cap.keep(prev); await cap.commit(); ok++; }
      }
      setBusy((b) => b && { ...b, done: b.done + 1 });
    }
    setBusy(null);
    if (failed.size) toast.error(`Couldn't update: ${[...failed].join(', ')}`);
    if (ok || !todo.length) toast.success(`${ok} question list${ok === 1 ? '' : 's'} updated to the standard shape`);
    await load();
  };

  const allOn = !!rows?.length && rows.every((r) => picked.has(r.subjectId));

  return (
    <>
      <button
        onClick={() => { setOpen(true); void load(); }}
        className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-md text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white"
        aria-label="Update Practice and Quiz questions to the standard shape"
        title="Update Practice and Quiz questions to the standard shape"
      >
        <Hash size={15} />
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[200] grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => !busy && setOpen(false)}>
          <div className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-[#1c1c1f] ring-1 ring-white/[0.08]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start gap-3 border-b border-white/[0.06] px-5 py-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-100">Update Practice &amp; Quiz questions</p>
                <p className="mt-0.5 text-xs text-slate-400">Gives every Practice and Quiz question a unique id and numbers it with index_id (1, 2, 3 in its chapter). Existing questions are kept. Each change can be undone from History.</p>
              </div>
              <button onClick={() => !busy && setOpen(false)} className="grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-white/[0.06] hover:text-white" aria-label="Close">
                <X size={15} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
              {!rows ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400"><Loader2 size={14} className="animate-spin" /> Finding questions…</div>
              ) : !rows.length ? (
                <p className="py-10 text-center text-xs text-slate-400">No subjects with Practice or Quiz questions.</p>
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
                          <span className="block truncate text-[11px] text-slate-500">{[r.className, r.practice && `${r.practice} practice`, r.quiz && `${r.quiz} quiz`].filter(Boolean).join(' · ')}</span>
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
