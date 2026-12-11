// Archived units / chapters / parts of a subject, with Restore. Removing something from the Outline
// archives its row (archived_at) instead of deleting it. Restore puts the node back into the Outline
// (Aura_Source.final_structure) with its original id = the row's source_key; the sync triggers then
// find the row by that key and un-archive it, with everything attached. App-only: no SQL.
import React, { useEffect, useState } from 'react';
import { Archive, Loader2, RotateCcw, X } from 'lucide-react';
import { supabase } from '../../../utils/supabase/client';

type Kind = 'unit' | 'chapter' | 'part';
interface ArchivedItem {
  kind: Kind;
  rowId: string;
  key: string | null;
  title: string;
  archivedAt: string;
  order: number;
  parentKey: string | null; // unit key for chapters, chapter key for parts
  parentTitle: string;
  node: any;                // outline node to put back
}

const KIND_TONE: Record<Kind, string> = {
  unit: 'bg-sky-500/15 text-sky-200 ring-sky-400/30',
  chapter: 'bg-emerald-500/15 text-emerald-200 ring-emerald-400/30',
  part: 'bg-amber-500/15 text-amber-200 ring-amber-400/30',
};

async function loadArchived(subjectId: string): Promise<ArchivedItem[]> {
  const { data: units, error: unitsErr } = await supabase.from('Aura_Units')
    .select('id, title, source_key, display_order, contents, archived_at').eq('subject_id', subjectId);
  const unitById = new Map((units ?? []).map((u: any) => [u.id, u]));
  const { data: chapters, error: chaptersErr } = unitById.size
    ? await supabase.from('Aura_Chapters').select('id, unit_id, title, description, objectives, prerequisites, source_key, display_order, contents, archived_at').in('unit_id', [...unitById.keys()])
    : { data: [] as any[], error: null };
  const chapterById = new Map((chapters ?? []).map((c: any) => [c.id, c]));
  const { data: parts, error: partsErr } = chapterById.size
    ? await supabase.from('Aura_Lessons').select('id, chapter_id, part_title, source_key, order_index, source, archived_at')
      .in('chapter_id', [...chapterById.keys()]).not('archived_at', 'is', null)
    : { data: [] as any[], error: null };
  const partIds = (parts ?? []).map((p: any) => p.id);
  const { data: segs, error: segsErr } = partIds.length
    ? await supabase.from('Aura_Segments').select('part_id, segment_key, order_index, title, source, archived_at').in('part_id', partIds).order('order_index')
    : { data: [] as any[], error: null };

  const err = unitsErr || chaptersErr || partsErr || segsErr;
  if (err) throw new Error(err.message);
  const out: ArchivedItem[] = [];
  for (const u of units ?? []) if (u.archived_at) out.push({
    kind: 'unit', rowId: u.id, key: u.source_key, title: u.title, archivedAt: u.archived_at, order: u.display_order ?? 0,
    parentKey: null, parentTitle: '',
    node: { id: u.source_key, unit: u.title, chapters: Array.isArray(u.contents?.chapters) ? u.contents.chapters : [] },
  });
  for (const c of chapters ?? []) if (c.archived_at) {
    const u = unitById.get(c.unit_id);
    out.push({
      kind: 'chapter', rowId: c.id, key: c.source_key, title: c.title, archivedAt: c.archived_at, order: c.display_order ?? 0,
      parentKey: u?.source_key ?? null, parentTitle: u?.title ?? '',
      node: {
        id: c.source_key,
        chapter: c.title,
        description: typeof c.description === 'string' ? c.description : '',
        objectives: Array.isArray(c.objectives) ? c.objectives : [],
        prerequisites: Array.isArray(c.prerequisites) ? c.prerequisites : [],
        topics: Array.isArray(c.contents?.topics) ? c.contents.topics : [],
      },
    });
  }
  for (const p of parts ?? []) {
    const c = chapterById.get(p.chapter_id);
    // A part's segments stay as they were when it was archived; prefer the live ones.
    const mine = (segs ?? []).filter((s: any) => s.part_id === p.id);
    const live = mine.filter((s: any) => !s.archived_at);
    const segments = (live.length ? live : mine).map((s: any) => ({
      id: s.segment_key, title: s.title ?? '',
      content: s.source?.content ?? '', comment: s.source?.comment ?? '',
      images: s.source?.images ?? { content: [], question: [] },
    }));
    out.push({
      kind: 'part', rowId: p.id, key: p.source_key, title: p.part_title, archivedAt: p.archived_at, order: p.order_index ?? 0,
      parentKey: c?.source_key ?? null, parentTitle: c?.title ?? '',
      node: { id: p.source_key, title: p.part_title, data: Array.isArray(p.source) ? p.source : [], ...(segments.length ? { segments } : {}) },
    });
  }
  return out.sort((a, b) => b.archivedAt.localeCompare(a.archivedAt));
}

// Outline with `item` put back at its old position, or an error message.
function withRestored(outline: any[], item: ArchivedItem): any[] | string {
  if (!item.key) return 'This item has no permanent id, so it can’t be restored automatically.';
  const next = structuredClone(outline);
  const insertAt = (list: any[], node: any, sameTitle: (n: any) => boolean) => {
    if (list.some((n) => n?.id === item.key)) return 'It’s already in the Outline.';
    if (list.some(sameTitle)) return `Something named “${item.title}” already exists there. Rename it first, then restore.`;
    list.splice(Math.min(Math.max(item.order, 0), list.length), 0, node);
    return null;
  };
  if (item.kind === 'unit') {
    const err = insertAt(next, item.node, (n) => n?.unit === item.title);
    return err ?? next;
  }
  if (item.kind === 'chapter') {
    const unit = next.find((u) => u?.id && u.id === item.parentKey);
    if (!unit) return `Its unit “${item.parentTitle}” isn’t in the Outline. Restore the unit first.`;
    unit.chapters = Array.isArray(unit.chapters) ? unit.chapters : [];
    const err = insertAt(unit.chapters, item.node, (n) => n?.chapter === item.title);
    return err ?? next;
  }
  const chapter = next.flatMap((u) => u?.chapters ?? []).find((c: any) => c?.id && c.id === item.parentKey);
  if (!chapter) return `Its chapter “${item.parentTitle}” isn’t in the Outline. Restore the chapter first.`;
  chapter.topics = Array.isArray(chapter.topics) ? chapter.topics : [];
  const err = insertAt(chapter.topics, item.node, (n) => String(n?.title ?? '').trim() === item.title.trim());
  return err ?? next;
}

export function ArchivePanel({ subjectId, outline, disabled, onRestore, onClose }: {
  subjectId: string;
  outline: any[];
  disabled?: boolean;
  onRestore: (next: any[], label: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [items, setItems] = useState<ArchivedItem[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ id: string; text: string } | null>(null);
  const [loadError, setLoadError] = useState(false);

  const reload = () => { setItems(null); setLoadError(false); loadArchived(subjectId).then(setItems).catch(() => { setLoadError(true); setItems([]); }); };
  useEffect(reload, [subjectId]);

  const restore = async (item: ArchivedItem) => {
    const next = withRestored(outline, item);
    if (typeof next === 'string') { setMsg({ id: item.rowId, text: next }); return; }
    setBusy(item.rowId); setMsg(null);
    const ok = await onRestore(next, item.title);
    setBusy(null);
    if (ok) reload();
  };

  return (
    <div className="fixed right-6 top-24 z-50 flex max-h-[70vh] w-[380px] flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-slate-900/95 shadow-2xl shadow-black/50 backdrop-blur">
      <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-2.5">
        <Archive size={14} className="text-slate-400" />
        <p className="flex-1 text-[12.5px] font-semibold text-slate-100">Archived</p>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-slate-500 hover:bg-white/[0.06] hover:text-slate-200"><X size={13} /></button>
      </div>
      <p className="border-b border-white/[0.04] px-3 py-2 text-[11px] leading-snug text-slate-500">
        Removed from the Outline but kept with all their content. Restore puts one back in its old place.
      </p>
      <div className="min-h-0 flex-1 overflow-auto">
        {items === null ? (
          <div className="grid place-items-center py-8 text-slate-500"><Loader2 size={16} className="animate-spin" /></div>
        ) : loadError ? (
          <p className="py-8 text-center text-[12px] text-rose-300">Couldn't load the archive. <button type="button" onClick={reload} className="underline">Try again</button></p>
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-[12px] text-slate-500">Nothing archived.</p>
        ) : (
          <ul className="divide-y divide-white/[0.04]">
            {items.map((it) => (
              <li key={it.rowId} className="px-3 py-2.5">
                <div className="flex items-start gap-2">
                  <span className={`mt-[1px] rounded px-1.5 py-[1px] text-[10px] font-bold uppercase tracking-wider ring-1 ${KIND_TONE[it.kind]}`}>{it.kind}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-medium text-slate-100">{it.title}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {it.parentTitle ? `in ${it.parentTitle} · ` : ''}{new Date(it.archivedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                    </p>
                  </div>
                  <button type="button" onClick={() => restore(it)} disabled={disabled || !!busy}
                    title={disabled ? 'Wait for autosave to finish' : 'Restore'}
                    className="flex flex-shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30 hover:bg-emerald-500/10 disabled:opacity-40">
                    {busy === it.rowId ? <Loader2 size={11} className="animate-spin" /> : <RotateCcw size={11} />} Restore
                  </button>
                </div>
                {msg?.id === it.rowId && <p className="mt-1.5 text-[11px] text-rose-300">{msg.text}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
