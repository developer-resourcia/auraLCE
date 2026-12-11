// Segments of a part (Aura_Segments) — the one place the app reads and writes them.
//
// Ownership:
//   • title, source, order_index → the Outline (Aura_Source.final_structure). The DB trigger copies
//     them down on every outline save and overwrites anything written here, so the app never writes
//     them. Edit segments in Engine → Outline.
//   • presentation → the app (Present / Segments page). The trigger never touches it.
// Archived segments (removed from the outline) are skipped everywhere.
import { supabase } from './supabase/client';
import { toStrictPresentation } from './presentSchema';

export interface SegmentImages { content: string[]; question: string[] }
export interface SegmentSource { content: string; comment: string; images: SegmentImages }
export interface SegmentPresentation {
  notes?: any[];
  images?: any[];
  videos?: any[];
  embeds?: any[];
  practiceQuestions?: any[];
  [k: string]: any;
}
export interface Segment {
  id: string;
  partId: string;
  key: string;
  order: number;
  title: string;
  source: SegmentSource;
  presentation: SegmentPresentation;
}

const strs = (v: any): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x) : []);
const toSource = (raw: any): SegmentSource => ({
  content: typeof raw?.content === 'string' ? raw.content : '',
  comment: typeof raw?.comment === 'string' ? raw.comment : '',
  images: Array.isArray(raw?.images)
    ? { content: strs(raw.images), question: [] }
    : { content: strs(raw?.images?.content), question: strs(raw?.images?.question) },
});
const toPresentation = (raw: any): SegmentPresentation => {
  const p = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return {}; } })() : raw;
  return p && typeof p === 'object' && !Array.isArray(p) ? p : {};
};
const toSegment = (r: any): Segment => ({
  id: r.id,
  partId: r.part_id,
  key: r.segment_key,
  order: r.order_index ?? 0,
  title: r.title ?? '',
  source: toSource(r.source),
  presentation: toPresentation(r.presentation),
});

const COLS = 'id, part_id, segment_key, order_index, title, source, presentation';

/** Live segments of one part, in running order. */
export async function fetchSegments(partId: string, options: { throwOnError?: boolean } = {}): Promise<Segment[]> {
  const { data, error } = await supabase.from('Aura_Segments').select(COLS)
    .eq('part_id', partId).is('archived_at', null).order('order_index');
  if (error) {
    if (options.throwOnError) throw new Error(error.message);
    console.warn('[segments] fetch failed', error.message);
    return [];
  }
  return (data ?? []).map(toSegment);
}

/** Live segments of many parts, keyed by part id (every requested part gets an entry). */
export async function fetchSegmentsByPart(partIds: string[]): Promise<Map<string, Segment[]>> {
  const out = new Map<string, Segment[]>(partIds.map((id) => [id, []]));
  if (!partIds.length) return out;
  const { data, error } = await supabase.from('Aura_Segments').select(COLS)
    .in('part_id', partIds).is('archived_at', null).order('order_index');
  if (error) { console.warn('[segments] fetch failed', error.message); return out; }
  for (const r of data ?? []) out.get(r.part_id)?.push(toSegment(r));
  return out;
}

/** Saves one segment's presentation (the only app-owned field), always in the standard shape (presentSchema). */
export async function saveSegmentPresentation(segmentId: string, presentation: SegmentPresentation) {
  const { error } = await supabase.from('Aura_Segments')
    .update({ presentation: toStrictPresentation(presentation), updated_at: new Date().toISOString() }).eq('id', segmentId).select('id').single();
  return error;
}

/** Saves the presentation of several segments; returns the first error, if any. */
export async function saveSegmentPresentations(items: { id: string; presentation: SegmentPresentation }[]) {
  const results = await Promise.all(items.map((x) => saveSegmentPresentation(x.id, x.presentation)));
  return results.find(Boolean) ?? null;
}

// ── Legacy shapes ────────────────────────────────────────────────────────────
// Screens built on the old Aura_Lessons columns keep their internal shapes; these adapters
// build them from segments. `index` is 1-based running order.

/** Old `Objectives_SourceData` shape: [{ index, title, content, comment, images }]. */
export const toLegacySource = (segs: Segment[]) =>
  segs.map((s, i) => ({ index: i + 1, title: s.title, ...s.source, segmentId: s.id }));

// A new segment's presentation is {} — give every list so editors have fields to show.
const EMPTY_PRESENTATION = (): SegmentPresentation => ({ notes: [], practiceQuestions: [], images: [], videos: [], embeds: [] });

/** Old `Objective_Contents` shape: { objectives: [{ index, title, contents }] }. */
export const toLegacyContents = (segs: Segment[]) => ({
  objectives: segs.map((s, i) => ({ index: i + 1, title: s.title, contents: { ...EMPTY_PRESENTATION(), ...s.presentation }, segmentId: s.id })),
});
