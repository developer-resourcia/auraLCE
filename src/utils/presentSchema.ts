// Present standard shape (Aura_Segments.presentation, one per segment) — the one source of truth for a
// segment's presentation. PRESENT_FIELDS lists every list, its item fields and who sets them;
// toStrictPresentation fills missing fields, gives every item a unique id and numbers it (index_id).
// Practice questions use the shared question schema (questionSchema.ts).
import { hasStrictQuestions, toStrictQuestions } from './questionSchema';

// Who sets a field: system — the web app only (never typed, never sent by the AI); content — teacher or AI.
type Role = 'system' | 'content';
export const PRESENT_FIELDS: Record<string, Record<string, Role>> = {
  notes: { id: 'system', index_id: 'system', title: 'content', points: 'content' },
  images: {
    id: 'system', index_id: 'system', title: 'content', fileUrl: 'content', url: 'content',
    gridLayout: 'content', // 'landscape' | 'portrait'
    gridReference: 'system', // grid size, from gridLayout
    reference: 'content', annotations: 'content',
  },
  annotations: { id: 'system', index_id: 'system', title: 'content', position: 'content', comment: 'content' }, // inside an image
  videos: { id: 'system', index_id: 'system', title: 'content', fileUrl: 'content', url: 'content', reference: 'content' },
  embeds: { id: 'system', index_id: 'system', title: 'content', reference: 'content', fileUrl: 'content', url: 'content' },
  practiceQuestions: {}, // questionSchema.QUESTION_FIELDS
};
export const PRESENT_LISTS = ['notes', 'images', 'videos', 'embeds', 'practiceQuestions'] as const;

const ID_PREFIX: Record<string, string> = { notes: 'n', images: 'img', annotations: 'an', videos: 'v', embeds: 'e' };
export const presentId = (list: string) => `${ID_PREFIX[list] ?? 'x'}_${Math.random().toString(36).slice(2, 10)}`;

export const gridDims = (layout: unknown) => (layout === 'portrait' ? { cols: 28, rows: 40 } : { cols: 40, rows: 28 });
export const gridReferenceFor = (layout: unknown) => { const { cols, rows } = gridDims(layout); return `Col ${cols} × Row ${rows}`; };

// Blank items (what [+] adds and an empty list starts with).
export const newNote = () => ({ id: presentId('notes'), title: '', points: [''] });
export const newAnnotation = () => ({ id: presentId('annotations'), title: '', position: '', comment: '' });
export const newImage = () => ({ id: presentId('images'), title: '', fileUrl: '', url: '', gridLayout: 'landscape', gridReference: gridReferenceFor('landscape'), reference: '', annotations: [] as any[] });
export const newVideo = () => ({ id: presentId('videos'), title: '', fileUrl: '', url: '', reference: '' });
export const newEmbed = () => ({ id: presentId('embeds'), title: '', reference: '', fileUrl: '', url: '' });

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const isItem = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);

// Unique id (kept when present), index_id by position, old `index` dropped. Extra fields are kept.
const numbered = (list: unknown, kind: string, fill: (x: any) => Record<string, any>) => {
  const seen = new Set<string>();
  return (Array.isArray(list) ? list : []).filter(isItem).map((x, i) => {
    let id = str(x.id).trim();
    if (!id || seen.has(id)) id = presentId(kind);
    seen.add(id);
    const { index: _old, ...rest } = x;
    return { ...rest, ...fill(x), id, index_id: i + 1 };
  });
};

// Stored copy of one presentation: every list present, every item in the standard shape.
export function toStrictPresentation(raw: unknown): Record<string, any> {
  const p = isItem(raw) ? raw : {};
  return {
    ...p,
    notes: numbered(p.notes, 'notes', (n) => ({ title: str(n.title), points: (Array.isArray(n.points) ? n.points : []).map((x: any) => String(x ?? '')) })),
    images: numbered(p.images, 'images', (r) => {
      const gridLayout = r.gridLayout === 'portrait' ? 'portrait' : 'landscape';
      return {
        title: str(r.title), fileUrl: str(r.fileUrl), url: str(r.url), gridLayout, gridReference: gridReferenceFor(gridLayout), reference: str(r.reference),
        annotations: numbered(r.annotations, 'annotations', (a) => ({ title: str(a.title), position: str(a.position), comment: str(a.comment) })),
      };
    }),
    videos: numbered(p.videos, 'videos', (v) => ({ title: str(v.title), fileUrl: str(v.fileUrl) || str(v.r2Url), url: str(v.url), reference: str(v.reference) })),
    embeds: numbered(p.embeds, 'embeds', (e) => ({ title: str(e.title), reference: str(e.reference), fileUrl: str(e.fileUrl), url: str(e.url) })),
    practiceQuestions: toStrictQuestions(p.practiceQuestions, { allowBloomType: false }),
  };
}

// True when the stored presentation is already in the standard shape.
export const hasStrictPresentation = (raw: unknown) => {
  if (!isItem(raw)) return false;
  const ok = (list: unknown, inner?: (x: any) => boolean) => {
    if (!Array.isArray(list)) return false;
    const ids = new Set<string>();
    return list.every((x: any, i) => {
      const good = isItem(x) && typeof x.id === 'string' && x.id && x.id === x.id.trim() && !ids.has(x.id) && x.index_id === i + 1 && !('index' in x) && (!inner || inner(x));
      if (good) ids.add(x.id);
      return good;
    });
  };
  const strings = (item: any, keys: string[]) => keys.every((key) => typeof item[key] === 'string');
  return ok(raw.notes, (n) => strings(n, ['title']) && Array.isArray(n.points) && n.points.every((point: unknown) => typeof point === 'string'))
    && ok(raw.videos, (v) => strings(v, ['title', 'fileUrl', 'url', 'reference']))
    && ok(raw.embeds, (e) => strings(e, ['title', 'fileUrl', 'url', 'reference']))
    && ok(raw.images, (r) => strings(r, ['title', 'fileUrl', 'url', 'reference'])
      && (r.gridLayout === 'landscape' || r.gridLayout === 'portrait') && r.gridReference === gridReferenceFor(r.gridLayout)
      && ok(r.annotations, (a) => strings(a, ['title', 'position', 'comment'])))
    && hasStrictQuestions(raw.practiceQuestions, { allowBloomType: false });
};
