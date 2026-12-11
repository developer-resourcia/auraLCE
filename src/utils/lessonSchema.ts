// Lesson standard shape (Aura_Lessons.contents, one per part) — the one source of truth for a lesson
// part's content. LESSON_FIELDS lists every list, its item fields and who sets them; toStrictLesson
// converts old fields to the current ones, gives every item a unique id and numbers it (index_id).
// Questions (inside videos / read slides, and practiceQuestions) use questionSchema.ts.
import { hasStrictQuestions, toStrictQuestions } from './questionSchema';
import { gridReferenceFor } from './presentSchema';

// Who sets a field: system — the web app only (never typed, never sent by the AI); content — teacher or AI.
type Role = 'system' | 'content';
export const LESSON_FIELDS: Record<string, Record<string, Role>> = {
  videos: { id: 'system', index_id: 'system', title: 'content', reference: 'content', fileUrl: 'content', url: 'content', transcript: 'content', questions: 'content' },
  read: {
    id: 'system', index_id: 'system', title: 'content', reference: 'content', fileUrl: 'content', url: 'content',
    gridLayout: 'content', // 'landscape' | 'portrait'
    gridReference: 'system', // grid size, from gridLayout
    annotations: 'content', questions: 'content',
  },
  annotations: { id: 'system', index_id: 'system', title: 'content', position: 'content', comment: 'content' }, // inside a read slide
  embed: { id: 'system', index_id: 'system', title: 'content', reference: 'content', fileUrl: 'content', url: 'content' },
  practiceQuestions: {}, // questionSchema.QUESTION_FIELDS
};
export const LESSON_LISTS = ['videos', 'read', 'embed', 'practiceQuestions'] as const;
// Old fields folded into the current ones on every write (readSections / readImage + readAnnotations → read;
// videos[].r2Url → fileUrl; videos[].provider dropped).
const OLD_KEYS = ['readSections', 'readImage', 'readAnnotations'];

const ID_PREFIX: Record<string, string> = { videos: 'v', read: 'r', annotations: 'an', embed: 'e' };
export const lessonId = (list: string) => `${ID_PREFIX[list] ?? 'x'}_${Math.random().toString(36).slice(2, 10)}`;

// Blank items (what [+] adds and an empty list starts with).
export const newLessonVideo = () => ({ id: lessonId('videos'), title: '', reference: '', fileUrl: '', url: '', transcript: '', questions: [] as any[] });
export const newLessonRead = () => ({ id: lessonId('read'), title: '', reference: '', fileUrl: '', url: '', gridLayout: 'landscape', gridReference: gridReferenceFor('landscape'), annotations: [] as any[], questions: [] as any[] });
export const newLessonAnnotation = () => ({ id: lessonId('annotations'), title: '', position: '', comment: '' });
export const newLessonEmbed = () => ({ id: lessonId('embed'), title: '', reference: '', fileUrl: '', url: '' });

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const isItem = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);

// Stored contents may be JSON text (older rows): always hand back an object.
export const parseLessonContents = (raw: unknown): Record<string, any> => {
  const v = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return {}; } })() : raw;
  return isItem(v) ? v : {};
};

// Unique id (kept when present), index_id by position, old `index` dropped. Extra fields are kept.
const numbered = (list: unknown, kind: string, fill: (x: any) => Record<string, any>) => {
  const seen = new Set<string>();
  return (Array.isArray(list) ? list : []).filter(isItem).map((x, i) => {
    let id = str(x.id).trim();
    if (!id || seen.has(id)) id = lessonId(kind);
    seen.add(id);
    const { index: _old, ...rest } = x;
    return { ...rest, ...fill(x), id, index_id: i + 1 };
  });
};

// The read slides of any stored lesson, old fields included.
const readSource = (c: Record<string, any>): any[] => {
  if (Array.isArray(c.read) && c.read.length) return c.read;
  if (Array.isArray(c.readSections) && c.readSections.length) return c.readSections;
  if (typeof c.readImage === 'string' && c.readImage) return [{ url: c.readImage, annotations: Array.isArray(c.readAnnotations) ? c.readAnnotations : [] }];
  return Array.isArray(c.read) ? c.read : [];
};

// Stored copy of one lesson part's contents: an object (never text), current field names, every item
// in the standard shape.
export function toStrictLesson(raw: unknown): Record<string, any> {
  const c = parseLessonContents(raw);
  const rest = Object.fromEntries(Object.entries(c).filter(([k]) => !OLD_KEYS.includes(k)));
  return {
    ...rest,
    videos: numbered(c.videos, 'videos', (v) => ({
      title: str(v.title), reference: str(v.reference), fileUrl: str(v.fileUrl) || str(v.r2Url), url: str(v.url), transcript: str(v.transcript), questions: toStrictQuestions(v.questions, { allowBloomType: false }),
    })).map(({ r2Url: _r2, provider: _p, ...v }: any) => v),
    read: numbered(readSource(c), 'read', (r) => {
      const gridLayout = r.gridLayout === 'portrait' ? 'portrait' : 'landscape';
      return {
        title: str(r.title), reference: str(r.reference), fileUrl: str(r.fileUrl), url: str(r.url), gridLayout, gridReference: gridReferenceFor(gridLayout),
        annotations: numbered(r.annotations, 'annotations', (a) => ({ title: str(a.title), position: str(a.position), comment: str(a.comment) })),
        questions: toStrictQuestions(r.questions, { allowBloomType: false }),
      };
    }),
    embed: numbered(c.embed, 'embed', (e) => ({ title: str(e.title), reference: str(e.reference), fileUrl: str(e.fileUrl), url: str(e.url) })),
    practiceQuestions: toStrictQuestions(c.practiceQuestions, { allowBloomType: false }),
  };
}

// True when the stored contents are already in the standard shape (an object, no old fields, ids everywhere).
export const hasStrictLesson = (raw: unknown) => {
  if (!isItem(raw) || OLD_KEYS.some((k) => k in raw)) return false;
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
  return ok(raw.videos, (v) => strings(v, ['title', 'reference', 'fileUrl', 'url', 'transcript']) && !('r2Url' in v) && !('provider' in v) && hasStrictQuestions(v.questions, { allowBloomType: false }))
    && ok(raw.read, (r) => strings(r, ['title', 'reference', 'fileUrl', 'url'])
      && (r.gridLayout === 'landscape' || r.gridLayout === 'portrait') && r.gridReference === gridReferenceFor(r.gridLayout)
      && ok(r.annotations, (a) => strings(a, ['title', 'position', 'comment'])) && hasStrictQuestions(r.questions, { allowBloomType: false }))
    && ok(raw.embed, (e) => strings(e, ['title', 'reference', 'fileUrl', 'url'])) && hasStrictQuestions(raw.practiceQuestions, { allowBloomType: false });
};
