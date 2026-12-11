// The Outline's standard shape (Aura_Source.final_structure) — the one source of truth for its
// structure. OUTLINE_FIELDS lists every field per level and who sets it; OUTLINE_SCHEMA holds the
// blank defaults toStrictOutline fills in on every save; the newDraft* builders make the blank
// items the JSON viewer's [+] adds. Change a field here and all of them follow.

// Who sets a field:
//   system  — the web app only (never typed, never sent by the AI)
//   pick    — chosen from a list (header dropdown, or the AI copying an `id:` line from the source document)
//   content — written by the teacher or the AI
export type OutlineFieldRole = 'system' | 'pick' | 'content';
export const OUTLINE_FIELDS: Record<'unit' | 'chapter' | 'topic' | 'header' | 'segment', Record<string, OutlineFieldRole>> = {
  // id: permanent key, made once when the item is created (pairs with its DB row). index_id: 1, 2, 3 in its list, renumbered on every save.
  unit: { id: 'system', index_id: 'system', unit: 'content', chapters: 'content' },
  chapter: { id: 'system', index_id: 'system', chapter: 'content', description: 'content', objectives: 'content', prerequisites: 'content', topics: 'content' },
  topic: { id: 'system', index_id: 'system', title: 'content', data: 'content', segments: 'content' },
  // A header has no stored id: its id is `${coordinates.fileId}:${coordinates.position}` (the `id:` line
  // under a heading in the marked source document). coordinates.text / level come with the pick.
  header: { index_id: 'system', coordinates: 'pick', content: 'content', comment: 'content', images: 'content' },
  segment: { id: 'system', index_id: 'system', title: 'content', content: 'content', comment: 'content', images: 'content' },
};

// Blank defaults for the non-system fields. Ids are never invented here (sync triggers key on them).
export const OUTLINE_SCHEMA = {
  unit: { unit: '', chapters: [] },
  chapter: { chapter: '', description: '', objectives: [] as string[], prerequisites: [] as string[], topics: [] },
  topic: { title: '', data: [], segments: [] },
  header: { coordinates: { text: '', level: 1, fileId: '', position: 0 }, content: '', comment: null, images: { content: [], question: [] } },
  segment: { title: '', content: '', comment: '', images: { content: [], question: [] } },
} as const;

const isObj = (v: any) => !!v && typeof v === 'object' && !Array.isArray(v);
// Missing keys (or wrong-typed lists / strings / image buckets) take the schema default; the rest is kept.
const fill = (item: any, shape: Record<string, any>) => {
  for (const [k, def] of Object.entries(shape)) {
    if (!(k in item) || (Array.isArray(def) && !Array.isArray(item[k])) || (typeof def === 'string' && typeof item[k] !== 'string')) {
      item[k] = structuredClone(def);
    }
  }
  if ('images' in shape) {
    const im = item.images;
    item.images = Array.isArray(im)
      ? { content: im.filter(Boolean), question: [] }
      : { ...(isObj(im) ? im : {}), content: Array.isArray(im?.content) ? im.content : [], question: Array.isArray(im?.question) ? im.question : [] };
  }
  return item;
};
const each = (list: any[], fn: (x: any) => void) => list.forEach((x) => isObj(x) && fn(x));

// Mutates and returns the outline. Non-arrays pass through.
export function toStrictOutline<T>(outline: T): T {
  if (!Array.isArray(outline)) return outline;
  const seen = new Set<string>();
  const identity = (item: any) => {
    let id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!id || seen.has(id)) {
      do { id = outlineId(); } while (seen.has(id));
    }
    item.id = id;
    seen.add(id);
  };
  each(outline, (u) => {
    identity(u);
    fill(u, OUTLINE_SCHEMA.unit);
    each(u.chapters, (c) => {
      identity(c);
      fill(c, OUTLINE_SCHEMA.chapter);
      c.objectives = c.objectives.map((o: any) => (typeof o === 'string' ? o : String(o ?? '')));
      c.prerequisites = c.prerequisites.map((p: any) => (typeof p === 'string' ? p : String(p ?? '')));
      each(c.topics, (t) => {
        identity(t);
        // Legacy topics keep `headings` instead of `data`.
        fill(t, Array.isArray(t.headings) && !('data' in t) ? { title: '', segments: [] } : OUTLINE_SCHEMA.topic);
        // Old flat headings ({fileId, position, …} without coordinates) only get their values filled.
        each(Array.isArray(t.data) ? t.data : t.headings, (h) => {
          const { coordinates, ...rest } = OUTLINE_SCHEMA.header;
          fill(h, h.coordinates || typeof h.fileId !== 'string' ? OUTLINE_SCHEMA.header : rest);
          if (isObj(h.coordinates)) fill(h.coordinates, coordinates);
        });
        each(t.segments, (g) => { identity(g); fill(g, OUTLINE_SCHEMA.segment); });
      });
    });
  });
  return outline;
}

// Permanent node id for a new unit / chapter / topic / segment (same shape BibliographyAuthorPage makes).
export const outlineId = () => Math.random().toString(36).slice(2, 9);
const blankImages = () => structuredClone(OUTLINE_SCHEMA.segment.images) as { content: string[]; question: string[] };

// JSON viewer draft items. A new unit comes with one blank chapter, which comes with one blank topic,
// which comes with one blank header and one blank segment — so every level is there to fill in.
// Draft headers carry the picked heading's id (`fileId:position`, '' until picked) and its title.
export const newDraftHeader = () => ({ id: '', title: '', content: '', comment: '', images: blankImages() });
export const newDraftSegment = () => ({ id: outlineId(), title: '', content: '', comment: '', images: blankImages() });
export const newDraftTopic = () => ({ topic: '', id: outlineId(), headers: [newDraftHeader()], segments: [newDraftSegment()] });
export const newDraftChapter = () => ({ chapter: '', id: outlineId(), description: '', objectives: [''], prerequisites: [''], topics: [newDraftTopic()] });
export const newDraftUnit = () => ({ unit: '', id: outlineId(), chapters: [newDraftChapter()] });
