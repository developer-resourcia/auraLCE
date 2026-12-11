import type { LibraryFile, OutlineChapter, OutlineTopic, OutlineUnit } from './MarkedDocView';

// Deterministic look-ups into what is already saved, so an Outline phase report can show stored
// content beside the AI's proposal: chapters of the saved outline (Aura_Source.final_structure) and
// headings of the marked textbook heading index. Nothing is fetched or guessed; a reference that
// does not resolve exactly stays unresolved.

/** The saved outline (raw for stored ids, normalized for content) and the subject's marked textbooks. */
export type OutlineProbeSources = {
  outline?: { raw: unknown; units: OutlineUnit[] } | null;
  libraryFiles?: LibraryFile[] | null;
};

export type SavedChapter = {
  /** 1-based positions, as in the outline summary's `Ch U.C` labels. */
  unitNumber: number;
  chapterNumber: number;
  unitTitle: string;
  /** Permanent id stored on the chapter, if it has one. */
  id?: string;
  chapter: OutlineChapter;
};

export type SavedChapterMatch = SavedChapter & { matchedBy: 'id' | 'title' | 'label' };

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const fold = (value: unknown) => text(value).replace(/\s+/g, ' ').toLowerCase();
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const storedId = (item: unknown) => text((item as { id?: unknown } | null | undefined)?.id);
/** A textbook coordinate: `fileId:position`, the position being a Markdown line index. */
const COORDINATE = /^(.+):(\d+)$/;

/** Every chapter of the saved outline, with its position and stored id. */
export const savedChapters = (outline: OutlineProbeSources['outline']): SavedChapter[] => {
  const raw = list(outline?.raw);
  return (outline?.units ?? []).flatMap((unit, ui) => {
    const rawChapters = list((raw[ui] as { chapters?: unknown } | null | undefined)?.chapters);
    return unit.chapters.map((chapter, ci) => {
      const id = storedId(rawChapters[ci]);
      return { unitNumber: ui + 1, chapterNumber: ci + 1, unitTitle: text(unit.title), ...(id ? { id } : {}), chapter };
    });
  });
};

/** The 1-based saved unit named by a stored id, a `Unit N` label or a unique exact title. */
export const findSavedUnit = (outline: OutlineProbeSources['outline'], ref: { id?: string; title?: string }) => {
  const units = outline?.units ?? [];
  const id = text(ref.id);
  const byId = id ? list(outline?.raw).findIndex(unit => storedId(unit) === id) : -1;
  if (byId >= 0 && byId < units.length) return byId + 1;
  const label = Number(/^unit\s*(\d+)$/i.exec(id)?.[1]);
  if (label >= 1 && label <= units.length) return label;
  const title = fold(ref.title);
  const hits = title ? units.flatMap((unit, ui) => (fold(unit.title) === title ? [ui + 1] : [])) : [];
  return hits.length === 1 ? hits[0] : undefined;
};

// The outline summary lists chapters as `Ch 2.3 [id:…] "Title"`, and a reference may copy any part.
const ID_TAG = /\[\s*id:\s*([^\]\s]+)\s*\]/i;
const LABEL = /^(?:ch(?:apter)?\.?\s*)?(\d+)\.(\d+)(?![\d.])(.*)$/i;

const parseReference = (value: string) => {
  const label = LABEL.exec(value);
  const rest = (label ? label[3] : value).replace(ID_TAG, '').replace(/^[\s:–—-]+/, '').trim();
  return {
    value,
    id: ID_TAG.exec(value)?.[1],
    label: label ? { unit: Number(label[1]), chapter: Number(label[2]) } : undefined,
    title: rest.replace(/^["“](.*)["”]$/, '$1').trim(),
  };
};

/**
 * The saved chapter a report references: by stored id, then by exact title (narrowed by a `Ch U.C`
 * label or `unitNumber` when several chapters share it), then by an explicit `Ch U.C` / `U.C` label.
 * Returns null rather than guessing when no rule picks exactly one chapter.
 */
export const findSavedChapter = (
  chapters: SavedChapter[],
  ref: { id?: string; title?: string; unitNumber?: number },
): SavedChapterMatch | null => {
  const refs = [text(ref.title), text(ref.id)].filter(Boolean).map(parseReference);
  const ids = new Set([text(ref.id), ...refs.map(parsed => parsed.id)].filter(Boolean));
  const byId = chapters.find(saved => saved.id && ids.has(saved.id));
  if (byId) return { ...byId, matchedBy: 'id' };

  const label = refs.find(parsed => parsed.label)?.label;
  const atLabel = (saved: SavedChapter) => !!label && saved.unitNumber === label.unit && saved.chapterNumber === label.chapter;
  for (const want of new Set(refs.flatMap(parsed => [fold(parsed.value), fold(parsed.title)]).filter(Boolean))) {
    const hits = chapters.filter(saved => fold(saved.chapter.title) === want);
    if (!hits.length) continue;
    const byLabel = hits.filter(atLabel);
    const narrowed = hits.length === 1 ? hits : byLabel.length === 1 ? byLabel : hits.filter(saved => saved.unitNumber === ref.unitNumber);
    // Several saved chapters share this title and nothing tells them apart.
    return narrowed.length === 1 ? { ...narrowed[0], matchedBy: 'title' } : null;
  }
  const byPosition = label && chapters.find(atLabel);
  return byPosition ? { ...byPosition, matchedBy: 'label' } : null;
};

const HAS_WORD = /[\p{L}\p{N}]/u;

/** Rough word count of stored text; images, link targets, URLs and HTML tags are dropped first. */
export const roughWordCount = (value: unknown) =>
  text(value)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .split(/\s+/)
    .filter(token => HAS_WORD.test(token)).length;

/** Saved topics, headers and segments, and the rough word count of the header and segment text. */
export type StoredVolume = { topics: number; headers: number; segments: number; words: number };

export const topicVolume = (topic: OutlineTopic): StoredVolume => ({
  topics: 1,
  headers: topic.headings.length,
  segments: topic.segments.length,
  words: [...topic.headings, ...topic.segments].reduce((sum, item) => sum + roughWordCount(item.content), 0),
});

export const chapterVolume = (chapter: OutlineChapter): StoredVolume =>
  chapter.topics.map(topicVolume).reduce(
    (total, topic) => ({
      topics: total.topics + 1,
      headers: total.headers + topic.headers,
      segments: total.segments + topic.segments,
      words: total.words + topic.words,
    }),
    { topics: 0, headers: 0, segments: 0, words: 0 },
  );

/** A saved header's id is the `fileId:position` of the textbook heading it was picked from; '' if it has none. */
export const headerCoordinate = (heading: { id?: unknown }) => {
  const id = text(heading.id);
  return COORDINATE.test(id) ? id : '';
};

/** A saved header, by the chapter and topic that hold it. */
export type SavedHeader = { saved: SavedChapter; topicIndex: number; headingIndex: number; title: string };

/** Saved headers by the textbook coordinate each was picked from, to show where textbook material is already saved. */
export const savedHeadersByCoordinate = (chapters: SavedChapter[]) => {
  const byCoordinate = new Map<string, SavedHeader[]>();
  for (const saved of chapters) {
    saved.chapter.topics.forEach((topic, topicIndex) => topic.headings.forEach((heading, headingIndex) => {
      const coordinate = headerCoordinate(heading);
      if (!coordinate) return;
      byCoordinate.set(coordinate, [...(byCoordinate.get(coordinate) ?? []), { saved, topicIndex, headingIndex, title: text(heading.title) || 'Untitled header' }]);
    }));
  }
  return byCoordinate;
};

export type TextbookHeading = {
  coordinate: string;
  fileTitle: string;
  level: number;
  text: string;
  /** Coordinates of every heading nested beneath it. */
  subsections: string[];
  /** Its direct subsections, each with the number of headings nested beneath that one. */
  children: { text: string; nested: number }[];
  /**
   * Markdown lines from the heading to the next heading of the same or a higher level. Unknown for a
   * document's last section, whose end needs the Markdown itself.
   */
  lines?: number;
};

type IndexedHeading = { level: number; text: string; position: number; miscellaneous: boolean };

/**
 * Resolves `fileId:position` coordinates (positions are Markdown line indexes) against the marked
 * heading index. Headings marked miscellaneous are hidden from the AI, so they never resolve and are
 * left out of subsections, but they still end the section before them.
 */
export const textbookHeadingIndex = (files: LibraryFile[] | null | undefined) => {
  const documents = new Map<string, { title: string; headings: IndexedHeading[]; byPosition: Map<number, number> }>();
  for (const file of files ?? []) {
    const miscellaneous = new Set(file.miscellaneous ?? []);
    const headings = (file.heading_index ?? [])
      .filter(heading => Number.isInteger(heading?.position) && typeof heading.level === 'number')
      .map(heading => ({ level: heading.level, text: text(heading.text) || 'Untitled heading', position: heading.position, miscellaneous: miscellaneous.has(`${file.id}:${heading.position}`) }))
      .sort((a, b) => a.position - b.position);
    documents.set(file.id, { title: text(file.title) || 'Untitled file', headings, byPosition: new Map(headings.map((heading, index) => [heading.position, index])) });
  }
  return {
    /** Headings the AI can cite. */
    headingCount: [...documents.values()].reduce((sum, document) => sum + document.headings.filter(heading => !heading.miscellaneous).length, 0),
    find(coordinate: string): TextbookHeading | null {
      const match = COORDINATE.exec(coordinate.replace(/^\[?\s*id:\s*/i, '').replace(/\s*\]$/, '').trim());
      const document = match ? documents.get(match[1]) : undefined;
      const index = match && document ? document.byPosition.get(Number(match[2])) : undefined;
      if (!match || !document || index === undefined || document.headings[index].miscellaneous) return null;
      const head = document.headings[index];
      const subsections: string[] = [];
      const children: TextbookHeading['children'] = [];
      let childLevel = Infinity;
      let end: number | undefined;
      for (const heading of document.headings.slice(index + 1)) {
        if (heading.level <= head.level) {
          end = heading.position;
          break;
        }
        if (heading.miscellaneous) continue;
        subsections.push(`${match[1]}:${heading.position}`);
        if (heading.level <= childLevel) {
          childLevel = heading.level;
          children.push({ text: heading.text, nested: 0 });
        } else {
          children[children.length - 1].nested += 1;
        }
      }
      return {
        coordinate: `${match[1]}:${head.position}`,
        fileTitle: document.title,
        level: head.level,
        text: head.text,
        subsections,
        children,
        ...(end === undefined ? {} : { lines: end - head.position }),
      };
    },
  };
};

export type TextbookHeadingIndex = ReturnType<typeof textbookHeadingIndex>;
