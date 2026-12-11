import { ViewerPane, useViewerCallback } from './ViewerPane';
import { NavCard, NavBranch, NavItem, NavLeaf } from './NavKit';
import { normalizeEngineJson, validateEngineJson, validateEngineCollection } from '../../../utils/engineValidation';
import { isEngineTitlePath } from '../../../utils/engineUiPolicy';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock, Code2,
  Image as ImageIcon, Lightbulb, Loader2, History as HistoryIcon, Pencil, Save, Trash2, Undo2, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase, logSbError } from '../../../utils/supabase/client';
import { canUndo, capture, confirmOverwrite, describeConflicts, undoLatest } from '../../../utils/versions';
import { nameOf, savedByOthersSince, seenMark, type SubjectRoom } from '../../../utils/collab';
import { LockChip, MobileEditingFab, PresenceBar, RequestEditButton, useLockNotices } from './Presence';
import { HistoryPanel } from './HistoryPanel';
import { MobileContextHeader } from './MobileContextHeader';
import { EngineDownloadButton } from './EngineDownloadButton';
import { fetchSegmentsByPart, saveSegmentPresentation, toLegacyContents, toLegacySource, type Segment } from '../../../utils/segments';
import { QuestionImage } from '../QuestionImage';
import { renderQuestionText } from '../../utils/questionText';
import { detectCartridge } from '../cartridges/cartridgeRegistry';
import { extractUrl } from '../../../utils/supabase/resourcesService';
import { ResourceDocView } from './ResourceDocView';
import { LessonPartView } from './LessonPartView';
import { ObjectivesPartView } from './ObjectivesPartView';
import { ObjectiveSourceView } from './ObjectiveSourceView';
import { newLessonAnnotation, newLessonEmbed, newLessonRead, newLessonVideo, toStrictLesson } from '../../../utils/lessonSchema';
import { newBaseKnowledgeResourceShell, resourceEntryForInsert, spliceResourceOptions, toDraftResource, toStrictResource } from '../../../utils/resourceSchema';
import { newAnnotation, newEmbed, newImage, newNote, newVideo, toStrictPresentation } from '../../../utils/presentSchema';
import { newQuestion, questionId, toDraftQuestion, shiftCorrectAnswer, toDraftQuestionChapter, toQuestionRowPatch, type QuestionBloomType } from '../../../utils/questionSchema';
import { cartridgeKeySort, cartridgeOrderDeep, stripKeysDeep } from './cartridgeOrder';
import { readSet, usePersisted, writeSet, useWorkspaceStorageKey } from './persist';
import { CaptureJsonButton, ContentJson, STEP_KEY, contentCollapsiblePaths, stepwiseFocus, contentOutline, isStepwiseContent, type OutlineNode } from './contentJson';
import { FoldMenu, JsonViewCtx, scrollToEl, unfoldTo, setAtPath, spliceAtPath, stepwiseChoices, type JsonPath } from './jsonView';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../ui/alert-dialog';

// Resource / Practice / Quiz content for one subject, laid out Units → Chapters → items,
// with a readable preview and an editable JSON view that follows the Outline JSON rules.

export type CollectionMode = 'Resource' | 'Practice' | 'Quiz';
export const COLLECTION_MODES: CollectionMode[] = ['Resource', 'Practice', 'Quiz'];

export interface CollQuestion {
  id: string;
  type?: QuestionBloomType;
  question: string;
  imageUrl: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
}
interface CollResource { rowId: string; title: string; description: string; type: string; content: any; contentWasString: boolean }
// A Lesson part (Aura_Lessons row): chapters are split into ordered parts.
// `objectives` is the part's segments (Aura_Segments) in the legacy shapes: Present → toLegacyContents
// ({ index, title, contents = presentation }), Objective → toLegacySource ({ index, title, content, comment, images }).
// `segmentIds` holds each segment's id by position (kept out of the JSON the viewer shows).
export interface CollLesson {
  id: string;
  title: string;
  description: string;
  minutes: number | null;
  contents: any;
  contentsWasString?: boolean;
  objectives: any[];
  segmentIds?: string[];
  segmentTitles?: string[];
  segmentSources?: Array<{
    content: string;
    comment: string;
    images: { content: string[]; question: string[] };
  }>;
}
interface CollChapter { id: string; title: string; rowId: string | null; timelimit: number | null; resources: CollResource[]; questions: CollQuestion[]; lessons: CollLesson[] }
interface CollUnit { id: string; title: string; chapters: CollChapter[] }
export interface CollectionData { mode: ChapterMode; units: CollUnit[] }

// Lesson and Present work per chapter too: pick a chapter, then a part (an Aura_Lessons row).
// Lesson edits the part's `contents`; Present edits each segment's `presentation` (Aura_Segments).
// Objective (shown as "Segments") is read-only: segment title/source are owned by the Outline (Engine → Outline).
export type ChapterMode = CollectionMode | 'Objective' | 'Present' | 'Lesson';
export const CHAPTER_MODES: ChapterMode[] = [...COLLECTION_MODES, 'Objective', 'Present', 'Lesson'];
export const isPartMode = (m: string): m is 'Objective' | 'Lesson' | 'Present' => m === 'Lesson' || m === 'Present' || m === 'Objective';
// Modes whose part draft is { title, objectives }.
const isObjMode = (m: string) => m === 'Present' || m === 'Objective';
export const COLLECTION_COPY: Record<ChapterMode, { noun: string; plural: string; show: string; table: string }> = {
  Resource: { noun: 'Resource', plural: 'Resources', show: 'Show Resources', table: 'Aura_Resources' },
  Practice: { noun: 'Practice question', plural: 'Practice questions', show: 'Show Practice', table: 'Aura_Practice' },
  Quiz: { noun: 'Quiz Bank question', plural: 'Quiz Bank questions', show: 'Show Quiz Bank', table: 'Aura_QuizBank' },
  Lesson: { noun: 'Part', plural: 'Parts', show: 'Show Lesson', table: 'Aura_Lessons' },
  Objective: { noun: 'Part', plural: 'Parts', show: 'Show Segments', table: 'Aura_Lessons' },
  Present: { noun: 'Part', plural: 'Parts', show: 'Show Segments', table: 'Aura_Lessons' },
};

const normQuestion = (q: any, _i?: number): CollQuestion => toDraftQuestion(q);

const parseContent = (raw: any): { content: any; wasString: boolean } => {
  if (typeof raw === 'string') {
    try { return { content: toDraftResource(JSON.parse(raw)), wasString: true }; } catch { return { content: raw, wasString: true }; }
  }
  return { content: toDraftResource(raw ?? {}), wasString: false };
};

const byOrder = (a: any, b: any) => (a.display_order ?? 0) - (b.display_order ?? 0);

export const fetchCollection = async (mode: ChapterMode, subjectId: string): Promise<CollectionData | null> => {
  try {
  const { data: unitRows, error } = await supabase
    .from('Aura_Units')
    .select('id, title, display_order, Chapters:Aura_Chapters(id, title, display_order)')
    .eq('subject_id', subjectId)
    .is('archived_at', null)
    .is('Chapters.archived_at', null)
    .order('display_order', { ascending: true });
  if (logSbError(`EnginePage:${mode}-units`, error)) return null;
  const units: CollUnit[] = (unitRows ?? []).map((u: any) => ({
    id: u.id,
    title: u.title ?? '',
    chapters: [...(u.Chapters ?? [])].sort(byOrder).map((c: any) => ({
      id: c.id, title: c.title ?? '', rowId: null, timelimit: null, resources: [], questions: [], lessons: [],
    })),
  }));
  const chapterIds = units.flatMap((u) => u.chapters.map((c) => c.id));
  if (!chapterIds.length) return { mode, units };
  const byId = new Map(units.flatMap((u) => u.chapters.map((c) => [c.id, c] as const)));

  if (isPartMode(mode)) {
    const { data, error: e } = await supabase
      .from('Aura_Lessons').select(`id, chapter_id, part_title, description, max_duration_minutes, ${mode === 'Lesson' ? 'contents, ' : ''}order_index`)
      .in('chapter_id', chapterIds).is('archived_at', null).order('order_index', { ascending: true });
    if (logSbError('EnginePage:lessons', e)) return null;
    const rows = (data ?? []) as any[];
    const segs = await fetchSegmentsByPart(rows.map((l) => l.id));
    for (const l of rows) {
      const list = segs?.get(l.id) ?? [];
      const legacy: any[] = mode === 'Present' ? toLegacyContents(list).objectives : mode === 'Objective' ? toLegacySource(list) : [];
      let lessonContents: any = null;
      if (mode === 'Lesson') {
        try {
          lessonContents = normalizeEngineJson('Lesson', l.contents, 'input');
        } catch (err) {
          console.warn('[Engine] Fallback to strict lesson normalization for row', l.id, err);
          lessonContents = toStrictLesson(l.contents);
        }
      }
      byId.get(l.chapter_id)?.lessons.push({
        id: l.id, title: l.part_title ?? '', description: l.description ?? '', minutes: l.max_duration_minutes ?? null,
        contents: lessonContents,
        contentsWasString: mode === 'Lesson' && typeof l.contents === 'string',
        objectives: legacy.map(({ segmentId, ...o }) => {
          if (mode !== 'Present') return o;
          try {
            return { ...o, id: segmentId, contents: normalizeEngineJson('Present', o.contents, 'input') };
          } catch (err) {
            console.warn('[Engine] Fallback to strict presentation normalization for segment', segmentId, err);
            return { ...o, id: segmentId, contents: toStrictPresentation(o.contents) };
          }
        }),
        segmentIds: mode === 'Lesson' ? list.map((s) => s.id) : legacy.map((o) => o.segmentId),
        ...(mode === 'Present' || mode === 'Lesson'
          ? {
              segmentTitles: list.map((s) => s.title),
              segmentSources: list.map((s) => s.source),
            }
          : {}),
      });
    }
  } else if (mode === 'Resource') {
    const { data, error: e } = await supabase
      .from('Aura_Resources').select('id, chapter_id, title, description, type, content, order_index')
      .in('chapter_id', chapterIds).order('order_index', { ascending: true });
    if (logSbError('EnginePage:resources', e)) return null;
    for (const r of data ?? []) {
      try {
        validateEngineJson('Resource', r.content, 'input');
      } catch (err) {
        console.warn('[Engine] Resource row failed strict input validation; loading with draft normalization:', r.id, err);
      }
      let content: any;
      let wasString = false;
      try {
        ({ content, wasString } = parseContent(r.content));
      } catch (err) {
        console.warn('[Engine] Resource parseContent fallback for row:', r.id, err);
        wasString = typeof r.content === 'string';
        if (wasString) {
          try { content = JSON.parse(r.content); } catch { content = r.content; }
        } else {
          content = r.content ?? {};
        }
      }
      byId.get(r.chapter_id)?.resources.push({
        rowId: r.id, title: r.title ?? '', description: r.description ?? '', type: r.type ?? '', content, contentWasString: wasString,
      });
    }
  } else {
    const table = mode === 'Practice' ? 'Aura_Practice' : 'Aura_QuizBank';
    const cols = mode === 'Practice' ? 'id, chapter_id, questions, timelimit' : 'id, chapter_id, questions';
    const { data, error: e } = await supabase.from(table).select(cols).in('chapter_id', chapterIds);
    if (logSbError(`EnginePage:${mode}`, e)) return null;
    for (const row of (data ?? []) as any[]) {
      try {
        validateEngineJson(mode, row.questions ?? [], 'input');
      } catch (err) {
        console.warn(`[Engine] ${mode} row failed strict input validation; loading with draft normalization:`, row.id, err);
      }
      const ch = byId.get(row.chapter_id);
      if (!ch || ch.rowId) continue;
      ch.rowId = row.id;
      ch.timelimit = mode === 'Practice' ? Number(row.timelimit ?? 0) : null;
      const seen = new Set<string>();
      ch.questions = (Array.isArray(row.questions) ? row.questions : []).map(normQuestion).map((q: CollQuestion) => {
        // Duplicate ids get a fresh one (ids must be unique within the chapter).
        const id = seen.has(q.id) ? questionId() : q.id;
        seen.add(id);
        return { ...q, id };
      });
    }
  }
  return { mode, units };
  } catch (error: any) {
    toast.error(`Cannot open Engine content: ${error?.message ?? error}`);
    return null;
  }
};

// "Type - File type" for a resource, e.g. "Coursebook - PDF" or "Textbook - Stepwise Json".
// Type is Aura_Resources.type; format comes from the content: cartridge JSON → "<cartridge> Json"
// (Legacy / Stepwise / Concept Mapping), otherwise the linked file's extension (PDF, DOCX…).
export const resourceTypeLabel = (type: string, content: any) => {
  const t = type ? type.toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : 'No type';
  const cart = content && typeof content === 'object' && !Array.isArray(content) ? detectCartridge(content) : null;
  let format = cart ? `${cart.label.replace(/\s*Cartridge$/i, '').replace(/^Step Wise$/i, 'Stepwise')} Json` : '';
  if (!format) {
    const url = extractUrl(content);
    const ext = url.split(/[?#]/)[0].match(/\.([a-z0-9]{2,5})$/i)?.[1];
    format = ext ? ext.toUpperCase() : '';
  }
  return format ? `${t} - ${format}` : t;
};

export const chapterItemCount = (mode: ChapterMode, c: CollChapter) => (mode === 'Resource' ? c.resources.length : isPartMode(mode) ? c.lessons.length : c.questions.length);

export const hasLessonPartData = (
  rawContents: unknown,
  description?: unknown,
  minutes?: unknown,
): boolean => {
  if (typeof description === 'string' && description.trim().length > 0) return true;
  if (Number(minutes) > 0) return true;
  if (!rawContents || typeof rawContents !== 'object' || Array.isArray(rawContents)) return false;
  const c = rawContents as Record<string, any>;
  const videos = Array.isArray(c.videos) ? c.videos : [];
  const read = Array.isArray(c.read)
    ? c.read
    : Array.isArray(c.readSections)
      ? c.readSections
      : c.readImage
        ? [c.readImage]
        : [];
  const embed = Array.isArray(c.embed)
    ? c.embed
    : Array.isArray(c.embeds)
      ? c.embeds
      : [];
  const practice = Array.isArray(c.practiceQuestions) ? c.practiceQuestions : [];
  return videos.length + read.length + embed.length + practice.length > 0;
};

export const hasPresentSegmentData = (rawPresentation: unknown): boolean => {
  if (!rawPresentation || typeof rawPresentation !== 'object' || Array.isArray(rawPresentation)) {
    return false;
  }
  const c = rawPresentation as Record<string, any>;
  const notes = Array.isArray(c.notes) ? c.notes : [];
  const images = Array.isArray(c.images) ? c.images : [];
  const videos = Array.isArray(c.videos) ? c.videos : [];
  const embeds = Array.isArray(c.embeds) ? c.embeds : [];
  const practice = Array.isArray(c.practiceQuestions) ? c.practiceQuestions : [];
  return notes.length + images.length + videos.length + embeds.length + practice.length > 0;
};

export const hasPresentPartData = (objectives: unknown): boolean =>
  Array.isArray(objectives) &&
  objectives.some((obj: any) => hasPresentSegmentData(obj?.contents));

const hasNonEmptyResourceTree = (val: unknown, skipTitleAtRoot = false): boolean => {
  if (val == null) return false;
  if (typeof val === 'string') return val.trim().length > 0;
  if (typeof val === 'number' || typeof val === 'boolean') return true;
  if (Array.isArray(val)) return val.some((item) => hasNonEmptyResourceTree(item, false));
  if (typeof val === 'object') {
    return Object.entries(val as Record<string, unknown>).some(([k, child]) => {
      if (skipTitleAtRoot && k === 'title') return false;
      return hasNonEmptyResourceTree(child, false);
    });
  }
  return false;
};

export const hasResourceData = (rawContent: unknown, description?: unknown): boolean => {
  if (typeof description === 'string' && description.trim().length > 0) return true;
  return hasNonEmptyResourceTree(rawContent, true);
};

export const hasQuestionChapterData = (
  questions: unknown,
  timelimit?: unknown,
  mode?: ChapterMode,
): boolean => {
  if (mode === 'Practice' && Number(timelimit) > 0) return true;
  if (!Array.isArray(questions) || questions.length === 0) return false;
  return questions.some((q: any) => {
    if (!q || typeof q !== 'object') return false;
    if (String(q.question ?? '').trim().length > 0) return true;
    if (String(q.explanation ?? '').trim().length > 0) return true;
    if (String(q.imageUrl ?? '').trim().length > 0) return true;
    if (Array.isArray(q.options) && q.options.some((o: any) => String(o ?? '').trim().length > 0)) {
      return true;
    }
    return false;
  });
};

const getPresentSegmentSections = (
  rawContents: any,
  includeEmpty: boolean,
): { key: string; label: string; value: any[]; count: number }[] => {
  const c =
    rawContents && typeof rawContents === 'object' && !Array.isArray(rawContents)
      ? rawContents
      : {};
  const candidates: { key: string; label: string; value: any[] }[] = [
    { key: 'notes', label: 'Notes', value: Array.isArray(c.notes) ? c.notes : [] },
    { key: 'images', label: 'Images', value: Array.isArray(c.images) ? c.images : [] },
    { key: 'videos', label: 'Videos', value: Array.isArray(c.videos) ? c.videos : [] },
    { key: 'embeds', label: 'Embeds', value: Array.isArray(c.embeds) ? c.embeds : [] },
    {
      key: 'practiceQuestions',
      label: 'Practice Questions',
      value: Array.isArray(c.practiceQuestions) ? c.practiceQuestions : [],
    },
  ];
  return candidates
    .map((s) => ({ ...s, count: s.value.length }))
    .filter((s) => includeEmpty || s.count > 0);
};

const getLessonTopicSections = (
  rawContents: any,
  includeEmpty: boolean,
): { key: string; label: string; value: any[]; count: number }[] => {
  const c =
    rawContents && typeof rawContents === 'object' && !Array.isArray(rawContents)
      ? rawContents
      : {};
  const readKey = Array.isArray(c.read)
    ? 'read'
    : Array.isArray(c.readSections)
      ? 'readSections'
      : typeof c.readImage === 'string' && c.readImage.trim()
        ? 'readImage'
        : 'read';
  const embedKey = Array.isArray(c.embed)
    ? 'embed'
    : Array.isArray(c.embeds)
      ? 'embeds'
      : 'embed';
  const candidates: { key: string; label: string; value: any[] }[] = [
    { key: 'videos', label: 'Videos', value: Array.isArray(c.videos) ? c.videos : [] },
    {
      key: readKey,
      label: 'Read',
      value:
        readKey === 'readImage'
          ? [{ title: 'Read', url: c.readImage, annotations: c.readAnnotations ?? [] }]
          : Array.isArray(c[readKey])
            ? c[readKey]
            : [],
    },
    { key: embedKey, label: 'Embed', value: Array.isArray(c[embedKey]) ? c[embedKey] : [] },
    {
      key: 'practiceQuestions',
      label: 'Practice Questions',
      value: Array.isArray(c.practiceQuestions) ? c.practiceQuestions : [],
    },
  ];
  return candidates
    .map((s) => ({ ...s, count: s.value.length }))
    .filter((s) => includeEmpty || s.count > 0);
};

export const collectionCounts = (d: CollectionData) => {
  const chapters = d.units.flatMap((u) => u.chapters);
  const items = chapters.reduce((n, c) => n + chapterItemCount(d.mode, c), 0);
  const filled = chapters.filter((c) => chapterItemCount(d.mode, c) > 0).length;
  return { units: d.units.length, chapters: chapters.length, items, filled };
};

// ── Editable JSON draft ──────────────────────────────────────────────────────
const toDraft = (d: CollectionData) =>
  d.units.map((u) => ({
    unit: u.title,
    chapters: u.chapters.map((c) =>
      isObjMode(d.mode)
        ? { chapter: c.title, parts: c.lessons.map((l) => ({ title: l.title, objectives: cartridgeOrderDeep(l.objectives ?? []) })) }
        : d.mode === 'Lesson'
        ? { chapter: c.title, parts: c.lessons.map((l) => ({ title: l.title, description: l.description, max_duration_minutes: l.minutes ?? 0, contents: cartridgeOrderDeep(l.contents ?? {}) })) }
        : d.mode === 'Resource'
        ? { chapter: c.title, resources: c.resources.map((r) => ({ title: r.title, description: r.description, content: cartridgeOrderDeep(r.content) })) }
        : toDraftQuestionChapter(d.mode, c.title, c.timelimit, c.questions),
    ),
  }));
type Draft = ReturnType<typeof toDraft>;

// Unit / chapter names belong to the curriculum, so they stay read-only here.
const editableFor = (mode: ChapterMode) => (p: JsonPath) => {
  if (isEngineTitlePath(p)) return false;
  // Segments: source/title/order are outline-owned → Objective is read-only; Present edits only each segment's `contents` (= presentation).
  if (mode === 'Objective') return false;
  if (mode === 'Present') return p[3] === 'parts' && p.length >= 8 && p[5] === 'objectives' && p[7] === 'contents' && p[p.length - 1] !== 'gridReference';
  if (mode === 'Lesson') return p[3] === 'parts' && p.length >= 6 && ['title', 'description', 'max_duration_minutes', 'contents'].includes(String(p[5])) && p[p.length - 1] !== 'gridReference';
  if (mode === 'Resource') return p[3] === 'resources' && p.length >= 6 && ['title', 'description', 'content'].includes(String(p[5]));
  if (mode === 'Practice' && p.length === 4 && p[3] === 'timelimit') return true;
  // A question entry itself: [+] / [×] on its number.
  if (p[3] === 'questions' && p.length === 5) return true;
  if (p[3] !== 'questions' || p.length < 6) return false;
  if (p[5] === 'options') return p.length === 7;
  return p.length === 6 && ['type', 'question', 'imageUrl', 'correctAnswer', 'explanation'].includes(String(p[5]));
};

// ── Resource navigator: the Engine Outline pane's look ───────────────────────
// resource (rose n) → section (amber n.n) → item (emerald n.n.n) → sub-item (cyan).
const navHuman = (k: string) => k.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^\w/, (c) => c.toUpperCase());
// Image links are plain strings but still worth jumping to, so they're kept (as a field row).
const NAV_IMAGE_KEY = /^(image_?url|img_?url|image)$/i;
// Rows with children get a fold arrow; `closed` holds folded path keys. Drawn with the shared NavKit look.
const ResNavTree: React.FC<{
  value: any;
  path: JsonPath;
  prefix: string;
  depth: number;
  onPick: (p: JsonPath) => void;
  closed: Set<string>;
  onToggle: (k: string) => void;
  inTopics?: boolean;
  hideEmptyContainers?: boolean;
  renderRootItemActions?: (item: any, itemIndex: number) => React.ReactNode;
}> = ({ value, path, prefix, depth, onPick, closed, onToggle, inTopics, hideEmptyContainers = false, renderRootItemActions }) => {
  const isArr = Array.isArray(value);
  // Step by Step Understanding → a "Topics" row → the topics.
  if (isArr && !inTopics && path[path.length - 1] === 'step_by_step_understanding' && value.length) {
    const tk = `${path.join('.')}#topics`;
    const open = !closed.has(tk);
    return (
      <NavBranch level={depth + 1}>
        <NavItem level={depth + 1} label="Topics" onPick={() => onToggle(tk)} open={open} onToggle={() => onToggle(tk)} count={value.length}>
          {open && <ResNavTree value={value} path={path} prefix={prefix} depth={depth} onPick={onPick} closed={closed} onToggle={onToggle} inTopics />}
        </NavItem>
      </NavBranch>
    );
  }
  const tk = !isArr && depth > 0 ? NAV_LABEL_KEYS.find((k) => typeof value?.[k] === 'string') : undefined;
  const entries: [string | number, any][] = isArr ? value.map((v: any, i: number) => [i, v]) : Object.entries(value ?? {}).sort(cartridgeKeySort(value));
  // Three levels: sections, their items, then those items' groups / entries. Plain values are left out, except image links.
  const focus = depth === 0 && stepwiseFocus(value);
  const kids = entries.filter(([k, v]) => k !== tk && !(depth === 0 && k === 'title') && !(focus && !STEP_KEY.test(String(k))) && v != null && v !== '' && (!Array.isArray(v) || v.length) && (!hideEmptyContainers || !isNode(v) || hasNonEmptyResourceTree(v, false)) && (depth === 0 || isNode(v) || NAV_IMAGE_KEY.test(String(k))));
  if (!kids.length || depth > 2) return null;
  // Exercise / assignment / key words: stop at the groups — a third level would just list every question or word.
  const inPractice = path.some((x) => typeof x === 'string' && /^(exercises?|assignments?|key_?words)$/i.test(x));
  const level = depth + 1;
  let n = 0;
  return (
    <NavBranch level={level} inCard={depth === 0}>
      {kids.map(([k, v]) => {
        const p = [...path, k];
        const container = isNode(v);
        const leafField = !container && (!isArr || depth >= 2);
        if (leafField && NAV_IMAGE_KEY.test(String(k))) return <NavLeaf key={String(k)} level={level} label="Image url" icon={<ImageIcon size={11} />} onPick={() => onPick(p)} />;
        if (leafField && depth > 0) return <NavLeaf key={String(k)} level={level} label={navHuman(String(k))} onPick={() => onPick(p)} />;
        n += 1;
        const num = String(n);
        const label = isArr ? itemLabel(v, Number(k)) : navHuman(String(k));
        const pk = p.join('.');
        const canOpen = container && (depth === 0 || (depth === 1 && !inPractice)) && (Array.isArray(v) ? v.length > 0 : Object.keys(v).length > 0);
        const isOpen = canOpen && !closed.has(pk);
        return (
          <NavItem key={String(k)} level={level} label={label} chip={depth >= 2 ? `H${depth - 1}` : num} onPick={() => onPick(p)}
            open={isOpen} onToggle={canOpen ? () => onToggle(pk) : undefined}
            actions={depth === 0 && isArr && renderRootItemActions ? renderRootItemActions(v, Number(k)) : undefined}>
            {isOpen && <ResNavTree value={v} path={p} prefix={num} depth={depth + 1} onPick={onPick} closed={closed} onToggle={onToggle} hideEmptyContainers={hideEmptyContainers} />}
          </NavItem>
        );
      })}
    </NavBranch>
  );
};

// StepWise outline: built from the JSON viewer's own arrangement (contentOutline), not the raw JSON —
// same headers, order and labels (Topics, Practice N, Step N, Hint …). Sections plus two levels below.
const OUTLINE_DEPTH = 3;
const OutlineTree: React.FC<{ nodes: OutlineNode[]; depth: number; onPick: (p: JsonPath) => void; closed: Set<string>; onToggle: (k: string) => void }> = ({ nodes, depth, onPick, closed, onToggle }) => {
  if (!nodes.length || depth >= OUTLINE_DEPTH) return null;
  return (
    <NavBranch level={depth + 1} inCard={depth === 0}>
      {nodes.map((n) => {
        const canOpen = n.children.length > 0 && depth + 1 < OUTLINE_DEPTH;
        const ck = `outline:${n.key}`;
        const isOpen = canOpen && !closed.has(ck);
        if (!n.children.length && depth > 0) return <NavLeaf key={n.key} level={depth + 1} label={n.label} onPick={() => onPick(n.path)} />;
        return (
          <NavItem key={n.key} level={depth + 1} label={n.label} onPick={() => onPick(n.path)} count={canOpen ? n.children.length : undefined}
            open={isOpen} onToggle={canOpen ? () => onToggle(ck) : undefined}>
            {isOpen && <OutlineTree nodes={n.children} depth={depth + 1} onPick={onPick} closed={closed} onToggle={onToggle} />}
          </NavItem>
        );
      })}
    </NavBranch>
  );
};

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ── Navigator tree of nested object headers ──────────────────────────────────
const NAV_LABEL_KEYS = ['topic_heading', 'title', 'heading', 'question', 'word', 'term', 'practice_id', 'step_number'];
const isNode = (v: any) => v != null && typeof v === 'object';
const nodeCount = (v: any) => (Array.isArray(v) ? v.length : null);
const itemLabel = (v: any, i: number) => {
  if (isNode(v) && !Array.isArray(v)) {
    for (const k of NAV_LABEL_KEYS) if (typeof v[k] === 'string' || typeof v[k] === 'number') return String(v[k]);
  }
  return typeof v === 'string' ? v : `Item ${i + 1}`;
};

const leafText = (v: any) => (typeof v === 'string' ? v : String(v));

const NavTree: React.FC<{
  value: any;
  path: JsonPath;
  depth: number;
  onPick: (p: JsonPath) => void;
}> = ({ value, path, depth, onPick }) => {
  const isArr = Array.isArray(value);
  const entries: [string | number, any][] = isArr
    ? value.map((v: any, i: number) => [i, v])
    : Object.entries(value ?? {})
        .sort(cartridgeKeySort(value));
  // Every level, leaves included; skip only empty values.
  const kids = entries.filter(([, v]) => v != null && v !== '' && (!Array.isArray(v) || v.length));
  if (!kids.length || depth > 14) return null;
  return (
    <ul className="ml-2.5 pl-1">
      {kids.map(([k, v]) => <NavNode key={String(k)} name={k} value={v} path={[...path, k]} depth={depth} onPick={onPick} parentIsArray={isArr} />)}
    </ul>
  );
};

const NAV_TONES = ['text-amber-300/90', 'text-violet-300/90', 'text-sky-300/90', 'text-emerald-300/90', 'text-rose-300/90'];

const NavNode: React.FC<{
  name: string | number;
  value: any;
  path: JsonPath;
  depth: number;
  parentIsArray: boolean;
  onPick: (p: JsonPath) => void;
}> = ({ name, value, path, depth, parentIsArray, onPick }) => {
  const [open, setOpen] = useState(depth < 2);
  const leaf = !isNode(value);
  const hasKids = !leaf && (Array.isArray(value) ? value.length > 0 : Object.keys(value).length > 0);
  const count = nodeCount(value);
  return (
    <li>
      <div className="flex items-center">
        <button
          onClick={() => setOpen((o) => !o)}
          aria-label={open ? 'Collapse' : 'Expand'}
          className={`grid h-4 w-4 flex-shrink-0 place-items-center rounded text-slate-600 hover:text-slate-300 ${hasKids ? '' : 'invisible'}`}
        >
          <ChevronRight size={10} className={`transition-transform ${open ? 'rotate-90' : ''}`} />
        </button>
        <button onClick={() => onPick(path)} className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1 py-0.5 text-left hover:bg-white/[0.05]" title={leaf ? leafText(value) : undefined}>
          {parentIsArray ? (
            <>
              <span className="flex-shrink-0 text-[10.5px] tabular-nums text-slate-500">{Number(name) + 1}</span>
              <span className={`min-w-0 flex-1 truncate text-[11px] ${leaf ? 'text-slate-500' : 'text-slate-300'}`}>{leaf ? leafText(value) : itemLabel(value, Number(name))}</span>
            </>
          ) : (
            <span className={`min-w-0 flex-1 truncate font-mono text-[11px] ${leaf ? 'font-medium text-slate-500' : `font-semibold ${NAV_TONES[depth % NAV_TONES.length]}`}`}>"{name}"</span>
          )}
          {count != null && (
            <span className="grid h-4 min-w-[16px] flex-shrink-0 place-items-center rounded-full bg-white/[0.06] px-1 text-[9.5px] font-bold tabular-nums text-slate-400">{count}</span>
          )}
        </button>
      </div>
      {open && hasKids && <NavTree value={value} path={path} depth={depth + 1} onPick={onPick} />}
    </li>
  );
};

// Practice / Quiz navigator: Question N, each with its Type / Question / Options / Explanation.
const QUESTION_PARTS: [string, string][] = [['type', 'Type'], ['question', 'Question'], ['options', 'Options'], ['explanation', 'Explanation']];
// Questions are top-level headers, like a resource's sections; their parts hang below.
const QuestionNav: React.FC<{ questions: any[]; path: JsonPath; onPick: (p: JsonPath) => void; closed: Set<string>; onToggle: (key: string) => void; inCard?: boolean }> = ({ questions, path, onPick, closed, onToggle, inCard = false }) => (
  <NavBranch level={1} inCard={inCard}>
    {questions.map((_, qi) => <QuestionNavItem key={qi} index={qi} path={[...path, qi]} onPick={onPick} closed={closed} onToggle={onToggle} />)}
  </NavBranch>
);
const QuestionNavItem: React.FC<{ index: number; path: JsonPath; onPick: (p: JsonPath) => void; closed: Set<string>; onToggle: (key: string) => void }> = ({ index, path, onPick, closed, onToggle }) => {
  const open = !closed.has(path.join('.'));
  return (
    <NavItem level={1} chip={index + 1} label={`Question ${index + 1}`} onPick={() => onPick(path)} open={open} onToggle={() => onToggle(path.join('.'))}>
      {open && (
        <NavBranch level={2}>
          {QUESTION_PARTS.map(([k, label]) => <NavLeaf key={k} level={2} label={label} onPick={() => onPick([...path, k])} />)}
        </NavBranch>
      )}
    </NavItem>
  );
};

export const CollectionPanel: React.FC<{
  data: CollectionData;
  mobileContextVisible?: boolean;
  mobileContextLocked?: boolean;
  onToggleMobileContextLock?: () => void;
  onMobileContextAutoHide?: () => void;
  subjectLabel: string;
  subjectName?: string;
  tab: 'preview' | 'code';
  onTab: (t: 'preview' | 'code' | 'files') => void;
  onClose: () => void;
  onSaved: (d: CollectionData) => void;
  // Resource to open on first show (picked from the chat list).
  initialRes?: number;
  initialSeg?: number;
  onActiveRes?: (i: number) => void;
  // Active Topic (`Aura_Lessons.id`) selected in the Context Pane for Present / Lesson.
  selectedPartId?: string | null;
  navigationRequest?: { path: JsonPath; resourceIndex: number; token: number } | null;
  selectedLessonSegment?: Segment;
  lessonSegmentAnchor?: string;
  // Version history (Aura_Versions): owner subject, and a refetch after Undo / Restore wrote rows directly.
  subjectId?: string;
  onReload?: () => Promise<void>;
  room?: SubjectRoom;
  describeScope?: (scope: string) => string;
  onDirtyChange?: (dirty: boolean) => void;
  onLessonPartCleared?: (partId: string) => void;
  onPresentPartCleared?: (partId: string) => void;
  onResourceCleared?: (rowId: string, chapterId: string) => void;
  onQuestionChapterCleared?: (stage: 'Practice' | 'Quiz', chapterId: string) => void;
}> = ({ data, mobileContextVisible = true, mobileContextLocked, onToggleMobileContextLock, onMobileContextAutoHide, subjectLabel, subjectName, tab, onTab, onClose, onSaved, initialRes = 0, initialSeg = 0, onActiveRes, selectedPartId, navigationRequest, selectedLessonSegment, lessonSegmentAnchor, subjectId, onReload, room, describeScope, onDirtyChange, onLessonPartCleared, onPresentPartCleared, onResourceCleared, onQuestionChapterCleared }) => {
  const { mode } = data;
  const copy = COLLECTION_COPY[mode];
  const [draft, setDraft] = useState<Draft>(() => toDraft(data));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [pendingClearTarget, setPendingClearTarget] = useState<
    | {
        kind: 'lesson-part';
        partIndex: number;
        partId: string;
        partTitle: string;
      }
    | {
        kind: 'present-part';
        partIndex: number;
        partId: string;
        partTitle: string;
      }
    | {
        kind: 'present-segment';
        partIndex: number;
        partId: string;
        partTitle: string;
        segmentIndex: number;
        segmentId: string;
        segmentTitle: string;
      }
    | {
        kind: 'resource-item';
        resourceIndex: number;
        rowId: string;
        resourceTitle: string;
        chapterId: string;
      }
    | {
        kind: 'question-chapter';
        stage: 'Practice' | 'Quiz';
        rowId: string | null;
        chapterId: string;
        chapterTitle: string;
      }
    | null
  >(null);
  const [clearingTargetKey, setClearingTargetKey] = useState<string | null>(null);
  // Folds persist per chapter so a reload keeps them.
  const foldKey = useWorkspaceStorageKey(`engine.coll.${mode}.${data.units[0]?.chapters[0]?.id ?? ''}`);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => readSet(`${foldKey}.json`));
  useEffect(() => writeSet(`${foldKey}.json`, collapsed), [foldKey, collapsed]);
  const [activeRes, setActiveRes] = useState(initialRes);
  const [activeSeg, setActiveSeg] = useState(initialSeg);
  useEffect(() => { onActiveRes?.(activeRes); }, [activeRes]); // eslint-disable-line react-hooks/exhaustive-deps
  const rev = useRef(0);
  const saved = useRef<Draft>(draft);
  // Undo / History live in Aura_Versions, one list per mode + chapter.
  const scope = `${mode}:${data.units[0]?.chapters[0]?.id ?? ''}`;
  const [hasUndo, setHasUndo] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyRev, setHistoryRev] = useState(0);
  const refreshUndo = () => { canUndo(scope).then(setHasUndo).catch(() => setHasUndo(false)); setHistoryRev((n) => n + 1); };
  useEffect(refreshUndo, [scope]); // eslint-disable-line react-hooks/exhaustive-deps
  // Collaboration: "seen up to" mark for the save conflict check; presence shows whether we're editing.
  const mark = useRef<string | null>(null);
  const refreshMark = () => { seenMark(scope).then((m) => { mark.current = m; }); };
  // Edit lock: someone else editing this mode + chapter → view only; when they're done, load their latest.
  const locked = !!room && (!room.lockReady || !!room.lockedBy);
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  useLockNotices(scope, room?.lockedBy ?? null, room?.myEmail ?? '', () => { onReload?.(); }, room?.requestEdit);
  useEffect(() => { onDirtyChange?.(dirty || saving || undoing || restoring); }, [dirty, saving, undoing, restoring]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onDirtyChange?.(false), []); // eslint-disable-line react-hooks/exhaustive-deps

  // A fresh fetch (new subject / Show again) replaces the draft.
  const lastSaved = useRef<CollectionData | null>(null);
  const collectionRef = useRef(data);
  const saveInFlight = useRef(false);
  useEffect(() => {
    // Our own save handed back as data: the draft already has it (and may have newer edits).
    if (data === lastSaved.current) return;
    collectionRef.current = data;
    const d = toDraft(data);
    setDraft(d); saved.current = d; setActiveRes(initialRes); setDirty(false); setSaveError(false); setSavedAt(null);
    refreshMark();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  useEffect(() => { setActiveRes(initialRes); }, [initialRes]);
  useEffect(() => { setActiveSeg(initialSeg); }, [initialSeg]);

  const toggle = useCallback((k: string) => setCollapsed((prev) => {
    const next = new Set(prev);
    if (next.has(k)) next.delete(k); else next.add(k);
    return next;
  }), []);

  // Add / remove list entries from the resource JSON view (bullet points' [+] / [×]); saved like an edit.
  // Practice / Quiz: a new question is a blank one from questionSchema (fresh id, 4 empty options).
  // Present: a new note / image / annotation / video / embed / question is a blank one from presentSchema (fresh id).
  // Lesson: a new video / read slide / annotation / embed / question is a blank one from lessonSchema.
  const presentNew = (key: unknown) => mode === 'Lesson'
    ? (key === 'videos' ? newLessonVideo() : key === 'read' ? newLessonRead() : key === 'annotations' ? newLessonAnnotation()
      : key === 'embed' ? newLessonEmbed() : key === 'practiceQuestions' || key === 'questions' ? newQuestion() : null)
    : mode !== 'Present' ? null : key === 'notes' ? newNote() : key === 'images' ? newImage()
    : key === 'annotations' ? newAnnotation() : key === 'videos' ? newVideo() : key === 'embeds' ? newEmbed() : key === 'practiceQuestions' ? newQuestion() : null;
  // The schema blank always wins on shape and id; anything already typed (the blank entry of an empty list) is kept on top.
  const withTyped = (blank: Record<string, any>, value: any) => cartridgeOrderDeep({
    // Only real values count: [+] sends a blanked copy of its neighbour ('' / [] / 0), which must not wipe schema defaults (gridLayout, 4 options …).
    ...blank, ...(value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter(([k, x]) => !['id', 'index_id', 'index'].includes(k) && (typeof x === 'string' ? x !== '' : Array.isArray(x) ? x.some((y) => y !== '' && y != null) : x != null && typeof x !== 'number' && typeof x !== 'boolean'))) : {}),
  });
  const onSplice = (listPath: JsonPath, index: number, value?: any) => onEdit(listPath, '', (d) => (mode === 'Resource' ? spliceResourceOptions(d, listPath, index, value) : undefined) ?? fixAnswer(listPath, index, value !== undefined, spliceAtPath(d, listPath, index,
    value === undefined ? value
      : !resDraft && !partDraft && listPath[listPath.length - 1] === 'questions' ? withTyped(newQuestion(), value)
      : resDraft ? resourceEntryForInsert(resDraft.content, listPath.slice(listPath.indexOf('resources') + 3), value)
      : presentNew(listPath[listPath.length - 1]) ? withTyped(presentNew(listPath[listPath.length - 1])!, value) : value)));
  // An option added / removed in a question keeps the right answer on the same option.
  const fixAnswer = (listPath: JsonPath, index: number, added: boolean, d: Draft): Draft => {
    if (listPath[listPath.length - 1] !== 'options') return d;
    const qPath = listPath.slice(0, -1);
    const q = qPath.reduce((n: any, k) => n?.[k], d);
    if (!q || !Number.isInteger(q.correctAnswer)) return d;
    return setAtPath(d, [...qPath, 'correctAnswer'], String(shiftCorrectAnswer(q.correctAnswer, index, added)));
  };
  const onEdit = (p: JsonPath, v: string, apply?: (d: Draft) => Draft) => {
    if (lockedRef.current || isEngineTitlePath(p)) return;
    setDraft((d) => {
      let next = apply ? apply(d) : setAtPath(d, p, v);
      if (mode === 'Resource') {
        next.forEach((unit: any, ui: number) => unit.chapters.forEach((chapter: any, ci: number) => chapter.resources.forEach((resource: any, ri: number) => {
          next = setAtPath(next, [ui, 'chapters', ci, 'resources', ri, 'content'], toDraftResource(resource.content));
        })));
      }
      // gridReference follows gridLayout (landscape 40×28, portrait 28×40), as in the webapp.
      if (!apply && isPartMode(mode) && p[p.length - 1] === 'gridLayout') return setAtPath(next, [...p.slice(0, -1), 'gridReference'], v === 'portrait' ? 'Col 28 × Row 40' : 'Col 40 × Row 28');
      return next;
    });
    rev.current += 1;
    setDirty(true);
  };

  // Only rows whose slice of the draft changed are written.
  const save = async (): Promise<boolean> => {
    const at = rev.current;
    const snapshot = draft;
    if (lockedRef.current || saveInFlight.current) return false;
    saveInFlight.current = true;
    setSaving(true);
    let recover: (() => Promise<void>) | null = null;
    try {
    validateEngineCollection(mode, snapshot, saved.current);
    // Someone else saved this chapter since we loaded it: ask before overwriting their work.
    const others = await savedByOthersSince(scope, mark.current);
    if (others.length && !(await confirmOverwrite('Someone else saved this', describeConflicts(others)))) {
      setSaving(false); setSaveError(true);
      toast.message('Your edits are kept here, not saved.', { id: 'coll-conflict', duration: 15000, action: { label: 'Load theirs', onClick: () => { onReload?.(); } } });
      return false;
    }
    let failed = false;
    if (lockedRef.current) return false;
    const next: CollectionData = structuredClone(collectionRef.current);
    const cap = capture(scope, subjectId ?? '', 'Edit');
    // Baseline per row: rows that saved count as saved even if another row failed, so they aren't rewritten.
    const base: any = structuredClone(saved.current);
    recover = async () => {
      await cap.commit();
      saved.current = base;
      collectionRef.current = next;
      lastSaved.current = next;
      onSaved(next);
      refreshUndo();
    };
    const markSaved = (ui: number, ci: number, key: string | null, i: number, v: any) => {
      const c = base[ui]?.chapters?.[ci];
      if (!c) return;
      if (key === null) base[ui].chapters[ci] = structuredClone(v);
      else if (Array.isArray(c[key])) c[key][i] = structuredClone(v);
    };
    for (let ui = 0; ui < snapshot.length; ui++) {
      for (let ci = 0; ci < snapshot[ui].chapters.length; ci++) {
        const dc: any = snapshot[ui].chapters[ci];
        const sc: any = saved.current[ui]?.chapters[ci];
        const ch = next.units[ui].chapters[ci];
        if (mode === 'Objective') {
          // Read-only: segment title/source are owned by the Outline (the DB trigger copies them down).
        } else if (mode === 'Present') {
          for (let pi = 0; pi < dc.parts.length; pi++) {
            const part = dc.parts[pi];
            if (JSON.stringify(part) === JSON.stringify(sc?.parts?.[pi])) continue;
            const row = ch.lessons[pi];
            const objectives = Array.isArray(part.objectives) ? part.objectives : [];
            const before = Array.isArray(sc?.parts?.[pi]?.objectives) ? sc.parts[pi].objectives : [];
            const beforeById = new Map(before.map((o: any) => [o.id, o]));
            const segmentIds = new Set(row.segmentIds ?? []);
            const changed = objectives
              .map((o: any) => ({ id: o?.id, presentation: o?.contents && typeof o.contents === 'object' ? o.contents : {}, changed: JSON.stringify(o) !== JSON.stringify(beforeById.get(o?.id)) }))
              .filter((x: any) => x.changed);
            // An edit with no segment behind it can't be saved: fail loudly instead of dropping it.
            if (changed.some((x: any) => !x.id || !segmentIds.has(x.id)) || new Set(objectives.map((o: any) => o?.id)).size !== objectives.length) {
              toast.error('Some segments have missing or duplicate identities. Reload Present after running Extract in the Outline.', { id: 'present-no-seg' });
              failed = true; continue;
            }
            const items = changed.map(({ id, presentation }: any) => ({ id, presentation: normalizeEngineJson('Present', presentation) }));
            const prevRows = await Promise.all(items.map((x: any) => cap.read('Aura_Segments', x.id, ['presentation'])));
            const errors = await Promise.all(items.map((x: any) => saveSegmentPresentation(x.id, x.presentation).catch((error) => error)));
            // Keep History for every segment that did save, even when another one failed.
            prevRows.forEach((prev, k) => {
              if (errors[k]) return;
              cap.keep(prev);
              const updated = objectives.find((o: any) => o.id === items[k].id);
              const basePart = base[ui]?.chapters?.[ci]?.parts?.[pi];
              const baseIndex = basePart?.objectives?.findIndex((o: any) => o.id === items[k].id) ?? -1;
              if (baseIndex >= 0) basePart.objectives[baseIndex] = structuredClone(updated);
            });
            if (logSbError('EnginePage:segments-presentation-save', errors.find(Boolean) ?? null)) { failed = true; continue; }
            Object.assign(row, { objectives });
            markSaved(ui, ci, 'parts', pi, part);
          }
        } else if (mode === 'Lesson') {
          for (let pi = 0; pi < dc.parts.length; pi++) {
            const part = dc.parts[pi];
            if (JSON.stringify(part) === JSON.stringify(sc?.parts?.[pi])) continue;
            const row = ch.lessons[pi];
            const minutes = Number(part.max_duration_minutes) || null;
            // Standard shape (lessonSchema): current field names, ids + index_id, always stored as JSON (never text).
            const contents = normalizeEngineJson('Lesson', part.contents);
            const prev = await cap.read('Aura_Lessons', row.id, ['part_title', 'description', 'max_duration_minutes', 'contents']);
            const { error } = await supabase.from('Aura_Lessons').update({
              part_title: part.title, description: part.description, max_duration_minutes: minutes,
              contents,
            }).eq('id', row.id).select('id').single();
            if (logSbError('EnginePage:lesson-save', error)) { failed = true; continue; }
            cap.keep(prev);
            Object.assign(row, { title: part.title, description: part.description, minutes, contents });
            markSaved(ui, ci, 'parts', pi, part);
          }
        } else if (mode === 'Resource') {
          for (let ri = 0; ri < dc.resources.length; ri++) {
            const r = dc.resources[ri];
            if (JSON.stringify(r) === JSON.stringify(sc?.resources?.[ri])) continue;
            const row = ch.resources[ri];
            const normalized = normalizeEngineJson('Resource', r.content);
            const cleanContent = stripKeysDeep(normalized, ['alt']);
            const prev = await cap.read('Aura_Resources', row.rowId, ['title', 'description', 'content']);
            const { error } = await supabase.from('Aura_Resources').update({
              title: r.title, description: r.description,
              content: row.contentWasString && typeof cleanContent !== 'string' ? JSON.stringify(cleanContent) : cleanContent,
            }).eq('id', row.rowId).select('id').single();
            if (logSbError('EnginePage:resource-save', error)) { failed = true; continue; }
            cap.keep(prev);
            r.content = normalized;
            Object.assign(row, { title: r.title, description: r.description, content: normalized });
            markSaved(ui, ci, 'resources', ri, r);
          }
        } else if (JSON.stringify(dc) !== JSON.stringify(sc)) {
          // Standard shape (questionSchema): unique ids, index_id by position; untouched blank questions aren't written.
          const { patch, empty } = toQuestionRowPatch(mode, dc);
          validateEngineJson(mode, patch.questions, 'stored');
          const table = mode === 'Practice' ? 'Aura_Practice' : 'Aura_QuizBank';
          if (!ch.rowId) {
            // First save of a chapter with nothing yet creates its row (only once something is filled in).
            if (empty) { markSaved(ui, ci, null, 0, dc); continue; }
            const { data: row, error } = await supabase.from(table).insert({ chapter_id: ch.id, ...patch }).select('id').single();
            if (logSbError(`EnginePage:${mode}-create`, error) || !row) { failed = true; continue; }
            ch.rowId = (row as any).id;
            cap.keep(null);
          } else {
            const prev = await cap.read(table, ch.rowId, mode === 'Practice' ? ['questions', 'timelimit'] : ['questions']);
            const { error } = await supabase.from(table).update(patch).eq('id', ch.rowId).select('id').single();
            if (logSbError(`EnginePage:${mode}-save`, error)) { failed = true; continue; }
            cap.keep(prev);
          }
          ch.questions = dc.questions.map((q: any, i: number) => normQuestion(q, i));
          if (mode === 'Practice') ch.timelimit = Number(dc.timelimit) || 0;
          markSaved(ui, ci, null, 0, dc);
        }
      }
    }
    // Rows that did save are history even if another row failed.
    // Awaited so Undo right after this save sees this step.
    if (subjectId) { await cap.commit(); refreshUndo(); }
    recover = null;
    refreshMark();
    room?.announce(scope);
    collectionRef.current = next;
    lastSaved.current = next;
    onSaved(next);
    if (failed) { saved.current = base; setSaveError(true); return false; }
    saved.current = snapshot;
    setSaveError(false);
    setSavedAt(Date.now());
    if (rev.current === at) setDirty(false);
    return true;
    } catch (error: any) {
      if (recover) await recover().catch(() => undefined);
      setSaveError(true);
      toast.error(`Couldn't save: ${error?.message ?? error}`);
      return false;
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  };

  // Handover (someone asked for edit access): finish any save in flight, then save what's left.
  const saveRef = useRef(save);
  saveRef.current = save;
  const busyRef = useRef({ dirty, saving });
  busyRef.current = { dirty, saving };
  useEffect(() => {
    if (!room) return;
    room.setFlush(scope, async () => {
      for (let i = 0; busyRef.current.saving && i < 100; i++) await new Promise((r) => setTimeout(r, 150));
      if (saveInFlight.current || busyRef.current.saving) return false;
      if (busyRef.current.dirty && !(await saveRef.current())) return false;
      await new Promise((resolve) => setTimeout(resolve, 0));
      return !busyRef.current.dirty && !saveInFlight.current;
    });
    return () => room.setFlush(scope, null);
  }, [room?.setFlush, scope]); // eslint-disable-line react-hooks/exhaustive-deps

  // Undo: write back the rows as they were before the newest saved step, then refetch.
  const undo = async () => {
    if (!hasUndo || dirty || saving || undoing || locked) return;
    setUndoing(true);
    try {
      const step = await undoLatest(scope);
      if (step) { await onReload?.(); toast.success('Undone'); room?.announce(scope); }
    } catch (e: any) {
      toast.error(`Couldn't undo: ${e?.message ?? e}`);
    } finally {
      setUndoing(false);
      refreshUndo();
    }
  };

  const confirmClearTarget = async () => {
    const target = pendingClearTarget;
    if (!target || lockedRef.current || saveInFlight.current) return;
    if (target.kind === 'lesson-part' && mode !== 'Lesson') return;
    if ((target.kind === 'present-part' || target.kind === 'present-segment') && mode !== 'Present') return;
    if (target.kind === 'resource-item' && mode !== 'Resource') return;
    if (target.kind === 'question-chapter' && mode !== target.stage) return;
    const ch = collectionRef.current.units[0]?.chapters[0];
    if (!ch) {
      setPendingClearTarget(null);
      return;
    }
    const row =
      target.kind === 'lesson-part' || target.kind === 'present-part' || target.kind === 'present-segment'
        ? ch.lessons[target.partIndex]
        : null;
    if (
      (target.kind === 'lesson-part' || target.kind === 'present-part' || target.kind === 'present-segment') &&
      !row
    ) {
      setPendingClearTarget(null);
      return;
    }
    const resRow = target.kind === 'resource-item' ? ch.resources[target.resourceIndex] : null;
    if (target.kind === 'resource-item' && (!resRow || !resRow.rowId)) {
      setPendingClearTarget(null);
      return;
    }
    saveInFlight.current = true;
    const busyKey =
      target.kind === 'present-segment'
        ? `seg:${target.segmentId}`
        : target.kind === 'resource-item'
          ? `res:${target.rowId}`
          : target.kind === 'question-chapter'
            ? `qch:${target.chapterId}`
            : `part:${target.partId}`;
    setClearingTargetKey(busyKey);
    setSaving(true);
    try {
      const others = await savedByOthersSince(scope, mark.current);
      if (others.length && !(await confirmOverwrite('Someone else saved this', describeConflicts(others)))) {
        setSaveError(true);
        toast.message('Clear cancelled so external changes were not overwritten.', {
          id: 'coll-clear-conflict',
          duration: 12000,
          action: { label: 'Load theirs', onClick: () => { onReload?.(); } },
        });
        return;
      }
      if (lockedRef.current) return;

      if (target.kind === 'resource-item' && resRow) {
        const emptyResource = normalizeEngineJson(
          'Resource',
          newBaseKnowledgeResourceShell(resRow.title || target.resourceTitle),
        );
        const cleanContent = stripKeysDeep(emptyResource, ['alt']);
        const cap = capture(scope, subjectId ?? '', 'Clear resource content');
        const prev = await cap.read('Aura_Resources', resRow.rowId, ['title', 'description', 'content']);
        const { error } = await supabase
          .from('Aura_Resources')
          .update({
            title: resRow.title,
            description: '',
            content:
              resRow.contentWasString && typeof cleanContent !== 'string'
                ? JSON.stringify(cleanContent)
                : cleanContent,
          })
          .eq('id', resRow.rowId)
          .select('id')
          .single();
        if (logSbError('EnginePage:resource-clear', error)) {
          setSaveError(true);
          toast.error(`Couldn't clear resource content: ${error?.message ?? 'Save failed'}`);
          return;
        }
        cap.keep(prev);
        if (subjectId) {
          await cap.commit();
          refreshUndo();
        }

        const next: CollectionData = structuredClone(collectionRef.current);
        const nextRes = next.units[0]?.chapters[0]?.resources[target.resourceIndex];
        if (nextRes) {
          Object.assign(nextRes, { description: '', content: structuredClone(emptyResource) });
        }
        const clearedDraftRes = {
          title: resRow.title,
          description: '',
          content: cartridgeOrderDeep(emptyResource),
        };
        const nextSaved: any = structuredClone(saved.current);
        if (Array.isArray(nextSaved[0]?.chapters?.[0]?.resources)) {
          nextSaved[0].chapters[0].resources[target.resourceIndex] = structuredClone(clearedDraftRes);
        }
        saved.current = nextSaved;
        setDraft((currDraft) => {
          const nextDraft: any = structuredClone(currDraft);
          if (Array.isArray(nextDraft[0]?.chapters?.[0]?.resources)) {
            nextDraft[0].chapters[0].resources[target.resourceIndex] = structuredClone(clearedDraftRes);
          }
          setDirty(JSON.stringify(nextDraft) !== JSON.stringify(nextSaved));
          return nextDraft;
        });
        rev.current += 1;
        refreshMark();
        room?.announce(scope);
        collectionRef.current = next;
        lastSaved.current = next;
        onSaved(next);
        onResourceCleared?.(resRow.rowId, ch.id);
        setSaveError(false);
        setSavedAt(Date.now());
        setPendingClearTarget(null);
        toast.success(`Cleared resource content for "${target.resourceTitle}"`);
        return;
      }

      if (target.kind === 'question-chapter') {
        const table = target.stage === 'Practice' ? 'Aura_Practice' : 'Aura_QuizBank';
        const patch =
          target.stage === 'Practice' ? { questions: [] as any[], timelimit: 0 } : { questions: [] as any[] };
        validateEngineJson(target.stage, patch.questions, 'stored');
        if (ch.rowId) {
          const cap = capture(
            scope,
            subjectId ?? '',
            target.stage === 'Practice' ? 'Clear practice questions' : 'Clear quiz questions',
          );
          const prev = await cap.read(
            table,
            ch.rowId,
            target.stage === 'Practice' ? ['questions', 'timelimit'] : ['questions'],
          );
          const { error } = await supabase
            .from(table)
            .update(patch)
            .eq('id', ch.rowId)
            .select('id')
            .single();
          if (logSbError(`EnginePage:${target.stage}-clear`, error)) {
            setSaveError(true);
            toast.error(
              `Couldn't clear ${target.stage === 'Practice' ? 'practice' : 'quiz bank'} questions: ${error?.message ?? 'Save failed'}`,
            );
            return;
          }
          cap.keep(prev);
          if (subjectId) {
            await cap.commit();
            refreshUndo();
          }
        }

        const next: CollectionData = structuredClone(collectionRef.current);
        const nextCh = next.units[0]?.chapters[0];
        if (nextCh) {
          nextCh.questions = [];
          if (target.stage === 'Practice') nextCh.timelimit = 0;
        }
        const clearedDraftCh = toDraftQuestionChapter(
          target.stage,
          ch.title,
          target.stage === 'Practice' ? 0 : null,
          [],
        );
        const nextSaved: any = structuredClone(saved.current);
        if (Array.isArray(nextSaved[0]?.chapters)) {
          nextSaved[0].chapters[0] = structuredClone(clearedDraftCh);
        }
        saved.current = nextSaved;
        setDraft((currDraft) => {
          const nextDraft: any = structuredClone(currDraft);
          if (Array.isArray(nextDraft[0]?.chapters)) {
            nextDraft[0].chapters[0] = structuredClone(clearedDraftCh);
          }
          setDirty(JSON.stringify(nextDraft) !== JSON.stringify(nextSaved));
          return nextDraft;
        });
        rev.current += 1;
        refreshMark();
        room?.announce(scope);
        collectionRef.current = next;
        lastSaved.current = next;
        onSaved(next);
        onQuestionChapterCleared?.(target.stage, ch.id);
        setSaveError(false);
        setSavedAt(Date.now());
        setPendingClearTarget(null);
        toast.success(
          `Cleared ${target.stage === 'Practice' ? 'practice' : 'quiz bank'} questions for "${target.chapterTitle}"`,
        );
        return;
      }

      if (target.kind === 'present-segment') {
        if (!target.segmentId) {
          toast.error('Segment identity is missing. Reload Present after running Extract in Outline.');
          return;
        }
        const emptyPresentation = toStrictPresentation({});
        const cap = capture(scope, subjectId ?? '', 'Clear segment presentation');
        const prevRow = await cap.read('Aura_Segments', target.segmentId, ['presentation']);
        const err = await saveSegmentPresentation(target.segmentId, emptyPresentation).catch(
          (error) => error,
        );
        if (logSbError('EnginePage:present-segment-clear', err ?? null)) {
          setSaveError(true);
          toast.error(`Couldn't clear segment data: ${err?.message ?? 'Save failed'}`);
          return;
        }
        cap.keep(prevRow);
        if (subjectId) {
          await cap.commit();
          refreshUndo();
        }

        const next: CollectionData = structuredClone(collectionRef.current);
        const nextRow = next.units[0]?.chapters[0]?.lessons[target.partIndex];
        if (nextRow && Array.isArray(nextRow.objectives)) {
          nextRow.objectives = nextRow.objectives.map((obj: any, idx: number) =>
            idx === target.segmentIndex || obj?.id === target.segmentId
              ? { ...obj, contents: structuredClone(emptyPresentation) }
              : obj,
          );
        }
        const nextSaved: any = structuredClone(saved.current);
        const savedObjs = nextSaved[0]?.chapters?.[0]?.parts?.[target.partIndex]?.objectives;
        if (Array.isArray(savedObjs)) {
          nextSaved[0].chapters[0].parts[target.partIndex].objectives = savedObjs.map(
            (obj: any, idx: number) =>
              idx === target.segmentIndex || obj?.id === target.segmentId
                ? { ...obj, contents: cartridgeOrderDeep(emptyPresentation) }
                : obj,
          );
        }
        saved.current = nextSaved;
        setDraft((currDraft) => {
          const nextDraft: any = structuredClone(currDraft);
          const draftObjs = nextDraft[0]?.chapters?.[0]?.parts?.[target.partIndex]?.objectives;
          if (Array.isArray(draftObjs)) {
            nextDraft[0].chapters[0].parts[target.partIndex].objectives = draftObjs.map(
              (obj: any, idx: number) =>
                idx === target.segmentIndex || obj?.id === target.segmentId
                  ? { ...obj, contents: cartridgeOrderDeep(emptyPresentation) }
                  : obj,
            );
          }
          setDirty(JSON.stringify(nextDraft) !== JSON.stringify(nextSaved));
          return nextDraft;
        });
        rev.current += 1;
        refreshMark();
        room?.announce(scope);
        collectionRef.current = next;
        lastSaved.current = next;
        onSaved(next);
        setSaveError(false);
        setSavedAt(Date.now());
        setPendingClearTarget(null);
        toast.success(`Cleared presentation data for "${target.segmentTitle}"`);
        return;
      }

      if (target.kind === 'present-part') {
        const segEntries = (row!.objectives ?? [])
          .map((obj: any, idx: number) => ({
            id: String(obj?.id || row!.segmentIds?.[idx] || '').trim(),
            idx,
          }))
          .filter((entry) => Boolean(entry.id));
        if (segEntries.length === 0) {
          toast.error('No segment rows found for this part.');
          setPendingClearTarget(null);
          return;
        }
        const emptyPresentation = toStrictPresentation({});
        const cap = capture(scope, subjectId ?? '', 'Clear part presentations');
        const prevRows = await Promise.all(
          segEntries.map((s) => cap.read('Aura_Segments', s.id, ['presentation'])),
        );
        const errors = await Promise.all(
          segEntries.map((s) =>
            saveSegmentPresentation(s.id, emptyPresentation).catch((error) => error),
          ),
        );
        prevRows.forEach((prevRow, k) => {
          if (!errors[k]) cap.keep(prevRow);
        });
        if (logSbError('EnginePage:present-part-clear', errors.find(Boolean) ?? null)) {
          setSaveError(true);
          toast.error('Could not clear all segment presentations for this part.');
          return;
        }
        if (subjectId) {
          await cap.commit();
          refreshUndo();
        }

        const next: CollectionData = structuredClone(collectionRef.current);
        const nextRow = next.units[0]?.chapters[0]?.lessons[target.partIndex];
        if (nextRow && Array.isArray(nextRow.objectives)) {
          nextRow.objectives = nextRow.objectives.map((obj: any) => ({
            ...obj,
            contents: structuredClone(emptyPresentation),
          }));
        }
        const nextSaved: any = structuredClone(saved.current);
        const savedObjs = nextSaved[0]?.chapters?.[0]?.parts?.[target.partIndex]?.objectives;
        if (Array.isArray(savedObjs)) {
          nextSaved[0].chapters[0].parts[target.partIndex].objectives = savedObjs.map(
            (obj: any) => ({
              ...obj,
              contents: cartridgeOrderDeep(emptyPresentation),
            }),
          );
        }
        saved.current = nextSaved;
        setDraft((currDraft) => {
          const nextDraft: any = structuredClone(currDraft);
          const draftObjs = nextDraft[0]?.chapters?.[0]?.parts?.[target.partIndex]?.objectives;
          if (Array.isArray(draftObjs)) {
            nextDraft[0].chapters[0].parts[target.partIndex].objectives = draftObjs.map(
              (obj: any) => ({
                ...obj,
                contents: cartridgeOrderDeep(emptyPresentation),
              }),
            );
          }
          setDirty(JSON.stringify(nextDraft) !== JSON.stringify(nextSaved));
          return nextDraft;
        });
        rev.current += 1;
        refreshMark();
        room?.announce(scope);
        collectionRef.current = next;
        lastSaved.current = next;
        onSaved(next);
        onPresentPartCleared?.(target.partId);
        setSaveError(false);
        setSavedAt(Date.now());
        setPendingClearTarget(null);
        toast.success(`Cleared all presentation data for "${target.partTitle}"`);
        return;
      }

      const emptyContents = toStrictLesson({});
      const cap = capture(scope, subjectId ?? '', 'Clear lesson part');
      const prev = await cap.read('Aura_Lessons', row!.id, [
        'part_title',
        'description',
        'max_duration_minutes',
        'contents',
      ]);
      const { error } = await supabase
        .from('Aura_Lessons')
        .update({
          part_title: row!.title,
          description: '',
          max_duration_minutes: null,
          contents: emptyContents,
        })
        .eq('id', row!.id)
        .select('id')
        .single();
      if (logSbError('EnginePage:lesson-clear', error)) {
        setSaveError(true);
        toast.error(`Couldn't clear lesson data: ${error?.message ?? 'Save failed'}`);
        return;
      }
      cap.keep(prev);
      if (subjectId) {
        await cap.commit();
        refreshUndo();
      }

      const next: CollectionData = structuredClone(collectionRef.current);
      const nextRow = next.units[0]?.chapters[0]?.lessons[target.partIndex];
      if (nextRow) {
        Object.assign(nextRow, {
          description: '',
          minutes: null,
          contents: emptyContents,
        });
      }
      const clearedDraftPart = {
        title: row!.title,
        description: '',
        max_duration_minutes: 0,
        contents: cartridgeOrderDeep(emptyContents),
      };
      const nextSaved: any = structuredClone(saved.current);
      if (Array.isArray(nextSaved[0]?.chapters?.[0]?.parts)) {
        nextSaved[0].chapters[0].parts[target.partIndex] = structuredClone(clearedDraftPart);
      }
      saved.current = nextSaved;
      setDraft((currDraft) => {
        const nextDraft: any = structuredClone(currDraft);
        if (Array.isArray(nextDraft[0]?.chapters?.[0]?.parts)) {
          nextDraft[0].chapters[0].parts[target.partIndex] = structuredClone(clearedDraftPart);
        }
        setDirty(JSON.stringify(nextDraft) !== JSON.stringify(nextSaved));
        return nextDraft;
      });
      rev.current += 1;
      refreshMark();
      room?.announce(scope);
      collectionRef.current = next;
      lastSaved.current = next;
      onSaved(next);
      onLessonPartCleared?.(target.partId);
      setSaveError(false);
      setSavedAt(Date.now());
      setPendingClearTarget(null);
      toast.success(`Cleared lesson data for "${target.partTitle}"`);
    } catch (err: any) {
      setSaveError(true);
      toast.error(`Couldn't clear lesson data: ${err?.message ?? err}`);
    } finally {
      saveInFlight.current = false;
      setClearingTargetKey(null);
      setSaving(false);
    }
  };

  // Someone saved this chapter: reload if nothing is unsaved here, otherwise offer to.
  useEffect(() => room?.onSaved((e) => {
    if (e.scope !== scope) return;
    const who = nameOf(e.by || '');
    if (!dirty && !saving) { onReload?.(); toast.message(`Updated with ${who}'s changes`, { id: 'coll-remote' }); }
    else toast.warning(`${who} saved this chapter`, { id: 'coll-remote', duration: 20000, description: 'You have unsaved edits. Saving will ask before overwriting.', action: { label: 'Load theirs', onClick: () => { onReload?.(); } } });
  }), [room, scope, dirty, saving]); // eslint-disable-line react-hooks/exhaustive-deps

  // Autosave, same cadence as the Outline JSON view.
  useEffect(() => {
    if (!dirty || saving || saveError) return;
    const t = setTimeout(save, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, dirty, saving, saveError]);

  const jumpJson = (path: JsonPath, focus = false) => {
    if (isObjMode(mode) && typeof path[6] === 'number') setActiveSeg(path[6]);
    onTab('code');
    const target = path.join('.');
    setCollapsed((prev) => unfoldTo(prev, target));
    setTimeout(() => {
      let el = document.getElementById(focus ? `json-${target}` : `jsonobj-${target}`) ?? document.getElementById(`json-${target}`);
      // Read-only leaves have no anchor of their own — fall back to the nearest ancestor.
      for (let n = path.length - 1; !el && n > 0; n--) el = document.getElementById(`jsonobj-${path.slice(0, n).join('.')}`);
      scrollToEl(el, focus ? 'center' : 'start');
      if (focus) (el as HTMLElement | null)?.focus({ preventScroll: true });
    }, 60);
  };

  const viewerJumpJson = useViewerCallback(jumpJson);
  const viewerOnEdit = useViewerCallback(onEdit);
  const viewerOnSplice = useViewerCallback(onSplice);
  const viewerPickNav = useViewerCallback(pickNav);
  const viewerGoTo = useViewerCallback(goTo);

  const itemsOf = (c: CollChapter) => chapterItemCount(mode, c);

  // Single chapter, so the navigator lists the JSON's object headers instead of a unit tree.
  const chapter = data.units[0]?.chapters[0];
  const scopedPartIndex = useMemo(() => {
    if ((mode !== 'Present' && mode !== 'Lesson') || !chapter || chapter.lessons.length === 0) {
      return null;
    }
    if (selectedPartId) {
      const idx = chapter.lessons.findIndex((l) => l.id === selectedPartId);
      if (idx >= 0) return idx;
    }
    return Math.max(0, Math.min(activeRes, chapter.lessons.length - 1));
  }, [mode, selectedPartId, chapter, activeRes]);
  useEffect(() => {
    if (selectedPartId && scopedPartIndex !== null && activeRes !== scopedPartIndex) {
      setActiveRes(scopedPartIndex);
    }
  }, [selectedPartId, scopedPartIndex, activeRes]);
  const base: JsonPath = [0, 'chapters', 0];
  function goTo(path: JsonPath, anchor: string, ri?: number, si?: number) {
    setMobileNavOpen(false);
    const switched = (ri != null && ri !== activeRes) || (si != null && si !== activeSeg);
    if (ri != null) setActiveRes(ri);
    if (si != null) setActiveSeg(si);
    if (tab === 'code') {
      if (switched) setTimeout(() => jumpJson(path), 40);
      else jumpJson(path);
      return;
    }
    setTimeout(() => scrollToEl(document.getElementById(anchor)), switched ? 60 : 0);
  }
  function pickNav(p: JsonPath, ri?: number) {
    let anchor = 'cv-top';
    let si: number | undefined;
    if (isObjMode(mode)) {
      const [oi, key, idx] = [p[6], p[8], p[9]];
      if (typeof oi === 'number') {
        si = oi;
        anchor = key != null ? (typeof idx === 'number' ? `ob-${oi}-${key}-${idx}` : `ob-${oi}-${key}`) : `ob-${oi}`;
      }
    } else if (mode === 'Lesson') {
      const [key, idx] = [p[6], p[7]];
      if (key != null) anchor = typeof idx === 'number' ? `lp-${key}-${idx}` : `lp-${key}`;
    } else if (mode === 'Resource') {
      const [key, step] = [p[6], p[7]];
      if (key === 'step_by_step_understanding' && typeof step === 'number') anchor = `rd-step-${step}`;
      else if (key != null) anchor = `rd-${key}`;
    } else if (typeof p[4] === 'number') anchor = `cq-${p[4]}`;
    goTo(p, anchor, ri, si);
  }
  useEffect(() => {
    if (navigationRequest) pickNav(navigationRequest.path, navigationRequest.resourceIndex);
  }, [navigationRequest]);

  const navKey = (name: string, count: number | null, onClick: () => void, active = false, tone = 'text-amber-300/90') => (
    <button onClick={onClick} className={`flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left font-mono text-[11.5px] ${active ? 'bg-cyan-500/10' : 'hover:bg-white/[0.05]'}`}>
      <span className={`min-w-0 flex-1 truncate font-semibold ${tone}`}>"{name}"</span>
      {count != null && <span className="grid h-4 min-w-[16px] flex-shrink-0 place-items-center rounded-full bg-white/[0.06] px-1 font-sans text-[9.5px] font-bold tabular-nums text-slate-400">{count}</span>}
    </button>
  );

  // Resource JSON shows only the active resource's content; Practice / Quiz show the chapter object
  // (questions + timelimit) — both rendered by ContentJson so they share the same rich visual language.
  const resIdx = chapter ? Math.max(0, Math.min(activeRes, chapter.resources.length - 1)) : 0;
  // Options are a fixed set: only existing ones edit (so no [+] / [×] per option, only per question).
  const optionGrows = (p: JsonPath) => (mode === 'Practice' || mode === 'Quiz') && p[3] === 'questions' && p[5] === 'options' && p.length === 7
    && Number(p[6]) >= ((draft as any)[p[0]]?.chapters?.[p[2] as number]?.questions?.[p[4] as number]?.options?.length ?? 0);
  const resDraft = mode === 'Resource' ? (draft as any)[0]?.chapters?.[0]?.resources?.[resIdx] : null;
  // Lesson JSON shows the active part (title, description, duration, contents).
  const partIdx = chapter
    ? scopedPartIndex !== null
      ? scopedPartIndex
      : Math.max(0, Math.min(activeRes, chapter.lessons.length - 1))
    : 0;
  useEffect(() => {
    setActiveSeg(initialSeg);
  }, [partIdx, chapter?.id, initialSeg]);
  const partDraft = isPartMode(mode) ? (draft as any)[0]?.chapters?.[0]?.parts?.[partIdx] ?? null : null;
  const presentObjectives =
    mode === 'Present' && Array.isArray(partDraft?.objectives) ? partDraft.objectives : [];
  const segIdx =
    presentObjectives.length > 0
      ? Math.max(0, Math.min(activeSeg, presentObjectives.length - 1))
      : 0;
  const segDraft = mode === 'Present' ? presentObjectives[segIdx] ?? null : null;
  const pqChapter = !resDraft && !isPartMode(mode) ? (draft as any)?.[0]?.chapters?.[0] : null;
  const jsonPath: JsonPath = resDraft
    ? [...base, 'resources', resIdx, 'content']
    : segDraft
      ? [...base, 'parts', partIdx, 'objectives', segIdx, 'contents']
      : partDraft
        ? [...base, 'parts', partIdx]
        : pqChapter
          ? [...base]
          : [];
  const jsonValue = resDraft
    ? resDraft.content
    : segDraft
      ? segDraft.contents
      : partDraft ?? pqChapter ?? draft;
  const activeDisplayTitle =
    (mode === 'Present' && segDraft?.title
      ? partDraft?.title
        ? `${partDraft.title} · ${segDraft.title}`
        : segDraft.title
      : '') ||
    partDraft?.title ||
    resDraft?.title ||
    chapter?.title ||
    subjectName ||
    subjectLabel;
  const downloadData = { title: activeDisplayTitle || mode, value: jsonValue };
  const listed = true;

  const [navOpen, setNavOpen] = usePersisted('engine.coll.navOpen', true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // Outline pane folds (path keys of collapsed rows), with Expand all / Collapse all in its header.
  const [navClosed, setNavClosed] = useState<Set<string>>(() => readSet(`${foldKey}.nav`));
  useEffect(() => writeSet(`${foldKey}.nav`, navClosed), [foldKey, navClosed]);
  const toggleNav = useCallback((k: string) => setNavClosed((prev) => { const n = new Set(prev); if (n.has(k)) n.delete(k); else n.add(k); return n; }), []);
  const toolBtn = 'flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-400 hover:bg-white/[0.06] hover:text-slate-200';
  const navLevels = useMemo(() => {
    const grouped = new Map<number, string[]>();
    const add = (key: string, depth: number) => grouped.set(depth, [...(grouped.get(depth) ?? []), key]);
    if (mode === 'Practice' || mode === 'Quiz') (chapter?.questions ?? []).forEach((_, index) => add([...base, 'questions', index].join('.'), 1));
    const outlineNodes = (nodes: OutlineNode[], depth = 0) => nodes.forEach(node => {
      if (node.children.length && depth + 1 < OUTLINE_DEPTH) {
        add(`outline:${node.key}`, depth + 1);
        outlineNodes(node.children, depth + 1);
      }
    });
    const rawNodes = (content: any, path: JsonPath, depth = 0, inTopics = false, levelOffset = 0) => {
      if (!content || typeof content !== 'object' || depth > 2) return;
      if (Array.isArray(content) && !inTopics && path.at(-1) === 'step_by_step_understanding' && content.length) {
        add(`${path.join('.')}#topics`, depth + 1 + levelOffset);
        rawNodes(content, path, depth, true, levelOffset);
        return;
      }
      const titleKey = !Array.isArray(content) && depth > 0 ? NAV_LABEL_KEYS.find(key => typeof content[key] === 'string') : undefined;
      const focused = depth === 0 && stepwiseFocus(content);
      const inPractice = path.some(key => typeof key === 'string' && /^(exercise|assignment|key_words)$/.test(key));
      Object.entries(content).forEach(([key, child]) => {
        if (key === titleKey || depth === 0 && key === 'title' || focused && !STEP_KEY.test(key) || !isNode(child)) return;
        if (!(depth === 0 || depth === 1 && !inPractice) || !(Array.isArray(child) ? child.length : Object.keys(child).length)) return;
        const childPath = [...path, Array.isArray(content) ? Number(key) : key];
        add(childPath.join('.'), depth + 1 + levelOffset);
        rawNodes(child, childPath, depth + 1, false, levelOffset);
      });
    };
    if (scopedPartIndex !== null && chapter?.lessons[scopedPartIndex]) {
      const pi = scopedPartIndex;
      const l = chapter.lessons[pi];
      const part = (draft as any)[0]?.chapters?.[0]?.parts?.[pi];
      const pp: JsonPath = [...base, 'parts', pi];
      if (mode === 'Present') {
        const segs = Array.isArray(part?.objectives) ? part.objectives : (l.objectives ?? []);
        segs.forEach((seg: any, sIdx: number) => {
          const segContents = seg?.contents ?? l.objectives?.[sIdx]?.contents;
          const segHasData =
            hasPresentSegmentData(seg?.contents) ||
            hasPresentSegmentData(l.objectives?.[sIdx]?.contents);
          const segSections = getPresentSegmentSections(
            segContents,
            !segHasData || tab === 'code',
          );
          if (!segSections.length) return;
          add([...pp, 'objectives', sIdx].join('.'), 1);
          segSections.forEach((sec) => {
            if (!sec.count) return;
            add([...pp, 'objectives', sIdx, 'contents', sec.key].join('.'), 2);
            rawNodes(sec.value, [...pp, 'objectives', sIdx, 'contents', sec.key], 0, false, 2);
          });
        });
      } else if (mode === 'Lesson') {
        const sections = getLessonTopicSections(part?.contents ?? l.contents, tab === 'code');
        sections.forEach((sec) => {
          if (!sec.count) return;
          add([...pp, 'contents', sec.key].join('.'), 1);
          rawNodes(sec.value, [...pp, 'contents', sec.key], 0, false, 1);
        });
      }
    } else {
      const items = isObjMode(mode) ? (chapter?.lessons ?? []).map((l) => l.objectives) : mode === 'Lesson' ? (chapter?.lessons ?? []).map((l) => l.contents) : (chapter?.resources ?? []).map((r) => r.content);
      items.forEach((c, ri) => {
        if (!c || typeof c !== 'object') return;
        const cp = isObjMode(mode) ? [...base, 'parts', ri, 'objectives'] : mode === 'Lesson' ? [...base, 'parts', ri, 'contents'] : [...base, 'resources', ri, 'content'];
        if (mode === 'Resource' && isStepwiseContent(c)) outlineNodes(contentOutline(cartridgeOrderDeep(c), cp));
        else rawNodes(c, cp);
      });
    }
    const levels = [...grouped].sort(([left], [right]) => left - right).map(([depth, keys]) => ({ id: `level-${depth}`, label: `Level ${depth}`, keys }));
    return [{ id: 'all', label: 'All', keys: levels.flatMap(level => level.keys) }, ...levels];
  }, [mode, chapter, scopedPartIndex, draft, tab]);
  const applyNavigationFolds = useViewerCallback((next: Set<string>) => {
    setNavClosed(next);
    setCollapsed(previous => {
      let updated = new Set(previous);
      const paths = navLevels[0].keys.map(key => ({ key, path: key.replace(/^outline:/, '').replace(/#topics$/, '') }));
      paths.filter(item => !next.has(item.key)).forEach(item => { updated = unfoldTo(updated, item.path); });
      paths.filter(item => next.has(item.key)).forEach(item => updated.add(item.path));
      return updated;
    });
  });
  const resourceNavNodes = useMemo(() => mode === 'Resource' && chapter
    ? chapter.resources.map((r, ri) => isStepwiseContent(r.content)
      ? contentOutline(cartridgeOrderDeep(r.content), [0, 'chapters', 0, 'resources', ri, 'content']) : null)
    : [], [mode, chapter]);
  const nav = useMemo(() => (navOpen || mobileNavOpen) && chapter && (
    <nav aria-label="Outline" className={`${mobileNavOpen ? 'absolute inset-y-0 left-0 z-40 block max-w-[85%] bg-[#161618] shadow-2xl md:hidden lg:block' : 'hidden'} min-w-0 flex-shrink-0 py-4 w-[320px] overflow-x-hidden overflow-y-auto border-r border-white/[0.06] px-2 lg:static lg:max-w-none lg:shadow-none lg:block`}>
      <div className="w-full min-w-0">
      <div className="sticky left-0 mb-4 flex w-full min-w-0 items-center gap-2 border-b border-white/[0.1] px-2 pb-3">
        <p className="flex-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">Outline</p>
        <FoldMenu paths={navLevels[0].keys} levels={navLevels} collapsed={navClosed} setCollapsed={applyNavigationFolds} className={toolBtn} />
        <button onClick={() => { setMobileNavOpen(false); if (window.matchMedia('(min-width: 768px)').matches) setNavOpen(false); }} aria-label="Collapse outline" className="grid h-7 w-7 place-items-center rounded-md bg-white/[0.06] text-slate-300 transition-colors hover:bg-white/[0.12] hover:text-white">
          <ChevronLeft size={15} />
        </button>
      </div>
      {!listed && <p className="mb-3 truncate px-2 text-[12px] font-semibold text-slate-200">{chapter.title || 'Untitled chapter'}</p>}
      {isPartMode(mode) && scopedPartIndex !== null && chapter.lessons[scopedPartIndex] ? (() => {
        const pi = scopedPartIndex;
        const l = chapter.lessons[pi];
        const pp: JsonPath = [...base, 'parts', pi];
        const part = (draft as any)[0]?.chapters?.[0]?.parts?.[pi];
        const partTitleLabel = part?.title || l.title || 'Untitled topic';
        const segList = Array.isArray(part?.objectives) ? part.objectives : (l.objectives ?? []);
        const lessonSections = mode === 'Lesson' ? getLessonTopicSections(part?.contents ?? l.contents, tab === 'code') : [];
        return (
          <div className="font-sans">
            {mode === 'Present' ? (
              segList.length > 0 ? (
                <ul className="space-y-2 px-1">
                  {segList.map((segItem: any, sIdx: number) => {
                    const segPath: JsonPath = [...pp, 'objectives', sIdx];
                    const segKey = segPath.join('.');
                    const segId = String(
                      segItem?.id || l.objectives?.[sIdx]?.id || l.segmentIds?.[sIdx] || '',
                    ).trim();
                    const segTitle = String(
                      segItem?.title || l.objectives?.[sIdx]?.title || `Segment ${sIdx + 1}`,
                    );
                    const segContents = segItem?.contents ?? l.objectives?.[sIdx]?.contents;
                    const segHasData =
                      hasPresentSegmentData(segItem?.contents) ||
                      hasPresentSegmentData(l.objectives?.[sIdx]?.contents);
                    const segSections = getPresentSegmentSections(
                      segContents,
                      !segHasData || tab === 'code',
                    );
                    const isActiveSeg = sIdx === segIdx;
                    const segCanOpen = segSections.length > 0;
                    const segOpen = segCanOpen && !navClosed.has(segKey);
                    const isClearingSeg = Boolean(segId && clearingTargetKey === `seg:${segId}`);
                    return (
                      <NavCard
                        key={segId || sIdx}
                        badge={sIdx + 1}
                        eyebrow={`Segment ${sIdx + 1}`}
                        title={segTitle}
                        active={isActiveSeg}
                        open={segOpen}
                        onToggle={segCanOpen ? () => toggleNav(segKey) : undefined}
                        onPick={() => viewerGoTo([...segPath, 'contents'], `ob-${sIdx}`, pi, sIdx)}
                        actions={
                          <button
                            type="button"
                            data-engine-clear-present-segment={segId || String(sIdx)}
                            aria-label={`Clear presentation data for ${segTitle}`}
                            title={
                              segHasData
                                ? `Clear presentation data for "${segTitle}"`
                                : 'This segment has no presentation data to clear'
                            }
                            disabled={
                              !segId ||
                              !segHasData ||
                              locked ||
                              saving ||
                              clearingTargetKey !== null ||
                              undoing ||
                              restoring
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              setPendingClearTarget({
                                kind: 'present-segment',
                                partIndex: pi,
                                partId: l.id,
                                partTitle: partTitleLabel,
                                segmentIndex: sIdx,
                                segmentId: segId,
                                segmentTitle: segTitle,
                              });
                            }}
                            className="mr-0.5 grid h-6 w-6 flex-shrink-0 place-items-center rounded-md border border-rose-400/25 bg-rose-500/10 text-rose-200 transition-colors hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:pointer-events-none disabled:opacity-30"
                          >
                            {isClearingSeg ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <Trash2 size={12} />
                            )}
                          </button>
                        }
                      >
                        {segOpen && (
                          <NavBranch level={1} inCard>
                            {segSections.map((sec, secIdx) => {
                              const secPath: JsonPath = [...segPath, 'contents', sec.key];
                              const secKey = secPath.join('.');
                              const secCanOpen = sec.count > 0;
                              const secOpen = secCanOpen && !navClosed.has(secKey);
                              return (
                                <NavItem
                                  key={sec.key}
                                  level={1}
                                  chip={secIdx + 1}
                                  label={sec.label}
                                  count={sec.count}
                                  open={secOpen}
                                  onToggle={secCanOpen ? () => toggleNav(secKey) : undefined}
                                  onPick={() => viewerPickNav(secPath, pi)}
                                >
                                  {secOpen && (
                                    <ResNavTree
                                      value={sec.value}
                                      path={secPath}
                                      prefix={String(secIdx + 1)}
                                      depth={1}
                                      onPick={(p) => viewerPickNav(p, pi)}
                                      closed={navClosed}
                                      onToggle={toggleNav}
                                    />
                                  )}
                                </NavItem>
                              );
                            })}
                          </NavBranch>
                        )}
                      </NavCard>
                    );
                  })}
                </ul>
              ) : (
                <p className="px-2 py-2 text-xs italic text-slate-500">No segments for this topic yet.</p>
              )
            ) : lessonSections.length > 0 ? (
              <ul className="space-y-2 px-1">
                {lessonSections.map((sec, secIdx) => {
                  const secPath: JsonPath = [...pp, 'contents', sec.key];
                  const secKey = secPath.join('.');
                  const secCanOpen = sec.count > 0;
                  const secOpen = secCanOpen && !navClosed.has(secKey);
                  return (
                    <NavCard
                      key={sec.key}
                      badge={secIdx + 1}
                      eyebrow={plural(sec.count, 'item')}
                      title={sec.label}
                      active
                      open={secOpen}
                      onToggle={secCanOpen ? () => toggleNav(secKey) : undefined}
                      onPick={() => viewerPickNav(secPath, pi)}
                    >
                      {secOpen && (
                        <ResNavTree
                          value={sec.value}
                          path={secPath}
                          prefix={String(secIdx + 1)}
                          depth={0}
                          onPick={(p) => viewerPickNav(p, pi)}
                          closed={navClosed}
                          onToggle={toggleNav}
                        />
                      )}
                    </NavCard>
                  );
                })}
              </ul>
            ) : (
              <p className="px-2 py-2 text-xs italic text-slate-500">No lesson items for this topic yet.</p>
            )}
          </div>
        );
      })() : isPartMode(mode) ? (
        <ul className="space-y-2 px-1 font-sans">
          {chapter.lessons.map((l, pi) => {
            const pp: JsonPath = [...base, 'parts', pi];
            const part = (draft as any)[0]?.chapters?.[0]?.parts?.[pi];
            const partTitleLabel = part?.title || l.title || 'Untitled part';
            const lessonPartHasData =
              mode === 'Lesson' &&
              (hasLessonPartData(part?.contents, part?.description, part?.max_duration_minutes) ||
                hasLessonPartData(l.contents, l.description, l.minutes));
            const presentPartHasData =
              mode === 'Present' &&
              (hasPresentPartData(part?.objectives) || hasPresentPartData(l.objectives));
            const partHasData = mode === 'Lesson' ? lessonPartHasData : presentPartHasData;
            const isClearingThisPart = clearingTargetKey === `part:${l.id}`;
            return (
              <NavCard
                key={l.id}
                badge={pi + 1}
                eyebrow={`Part ${pi + 1}`}
                title={partTitleLabel}
                active={pi === partIdx}
                onPick={() => viewerGoTo(pp, 'cv-top', pi)}
                actions={
                  mode === 'Lesson' || mode === 'Present' ? (
                    <button
                      type="button"
                      {...(mode === 'Lesson'
                        ? { 'data-engine-clear-lesson-part': l.id }
                        : { 'data-engine-clear-present-part': l.id })}
                      aria-label={
                        mode === 'Lesson'
                          ? `Clear lesson data for ${partTitleLabel}`
                          : `Clear presentation data for ${partTitleLabel}`
                      }
                      title={
                        partHasData
                          ? mode === 'Lesson'
                            ? `Clear all lesson data for "${partTitleLabel}"`
                            : `Clear all presentation data across every segment in "${partTitleLabel}"`
                          : mode === 'Lesson'
                            ? 'This part has no lesson data to clear'
                            : 'This part has no presentation data to clear'
                      }
                      disabled={
                        !partHasData ||
                        locked ||
                        saving ||
                        clearingTargetKey !== null ||
                        undoing ||
                        restoring
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        setPendingClearTarget({
                          kind: mode === 'Lesson' ? 'lesson-part' : 'present-part',
                          partIndex: pi,
                          partId: l.id,
                          partTitle: partTitleLabel,
                        });
                      }}
                      className="mr-0.5 grid h-6 w-6 flex-shrink-0 place-items-center rounded-md border border-rose-400/25 bg-rose-500/10 text-rose-200 transition-colors hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:pointer-events-none disabled:opacity-30"
                    >
                      {isClearingThisPart ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Trash2 size={12} />
                      )}
                    </button>
                  ) : undefined
                }
              >
                {pi === partIdx && (
                  <ResNavTree
                    value={isObjMode(mode) ? part?.objectives ?? l.objectives : part?.contents ?? l.contents}
                    path={[...pp, isObjMode(mode) ? 'objectives' : 'contents']}
                    prefix={String(pi + 1)}
                    depth={0}
                    onPick={(p) => viewerPickNav(p, pi)}
                    closed={navClosed}
                    onToggle={toggleNav}
                    renderRootItemActions={
                      mode === 'Present'
                        ? (segItem: any, segIdx: number) => {
                            const segId = String(
                              segItem?.id || l.objectives?.[segIdx]?.id || l.segmentIds?.[segIdx] || '',
                            ).trim();
                            const segTitle = String(
                              segItem?.title || l.objectives?.[segIdx]?.title || `Segment ${segIdx + 1}`,
                            );
                            const segHasData =
                              hasPresentSegmentData(segItem?.contents) ||
                              hasPresentSegmentData(l.objectives?.[segIdx]?.contents);
                            const isClearingSeg = Boolean(segId && clearingTargetKey === `seg:${segId}`);
                            return (
                              <button
                                type="button"
                                data-engine-clear-present-segment={segId || String(segIdx)}
                                aria-label={`Clear presentation data for ${segTitle}`}
                                title={
                                  segHasData
                                    ? `Clear presentation data for "${segTitle}"`
                                    : 'This segment has no presentation data to clear'
                                }
                                disabled={
                                  !segId ||
                                  !segHasData ||
                                  locked ||
                                  saving ||
                                  clearingTargetKey !== null ||
                                  undoing ||
                                  restoring
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPendingClearTarget({
                                    kind: 'present-segment',
                                    partIndex: pi,
                                    partId: l.id,
                                    partTitle: partTitleLabel,
                                    segmentIndex: segIdx,
                                    segmentId: segId,
                                    segmentTitle: segTitle,
                                  });
                                }}
                                className="mr-0.5 grid h-5 w-5 flex-shrink-0 place-items-center rounded border border-rose-400/25 bg-rose-500/10 text-rose-200 transition-colors hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:pointer-events-none disabled:opacity-30"
                              >
                                {isClearingSeg ? (
                                  <Loader2 size={10} className="animate-spin" />
                                ) : (
                                  <Trash2 size={10} />
                                )}
                              </button>
                            );
                          }
                        : undefined
                    }
                  />
                )}
              </NavCard>
            );
          })}
        </ul>
      ) : mode === 'Resource' ? (
        <ul className="space-y-2 px-1 font-sans">
          {chapter.resources.length > 0 ? (
            chapter.resources.map((r, ri) => {
              const rp: JsonPath = [...base, 'resources', ri];
              const resCardKey = rp.join('.');
              const isActive = ri === Math.min(activeRes, chapter.resources.length - 1);
              const draftRes = (draft as any)[0]?.chapters?.[0]?.resources?.[ri];
              const resTitleLabel = draftRes?.title || r.title || chapter.title || 'Untitled resource';
              const resHasData =
                hasResourceData(draftRes?.content, draftRes?.description) ||
                hasResourceData(r.content, r.description);
              const resCanOpen = isActive && (tab === 'code' || resHasData);
              const resOpen = resCanOpen && !navClosed.has(resCardKey);
              const isClearingThisRes = Boolean(r.rowId && clearingTargetKey === `res:${r.rowId}`);
              return (
                <NavCard
                  key={r.rowId}
                  badge={ri + 1}
                  eyebrow={`Resource ${ri + 1}`}
                  title={resTitleLabel}
                  active={isActive}
                  open={resOpen}
                  onToggle={resCanOpen ? () => toggleNav(resCardKey) : undefined}
                  onPick={() => viewerGoTo(rp, 'cv-top', ri)}
                  actions={
                    <button
                      type="button"
                      data-engine-clear-resource={r.rowId || String(ri)}
                      aria-label={`Clear resource content for ${resTitleLabel}`}
                      title={
                        resHasData
                          ? `Clear all resource content for "${resTitleLabel}"`
                          : 'This resource has no content to clear'
                      }
                      disabled={
                        !r.rowId ||
                        !resHasData ||
                        locked ||
                        saving ||
                        clearingTargetKey !== null ||
                        undoing ||
                        restoring
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        setPendingClearTarget({
                          kind: 'resource-item',
                          resourceIndex: ri,
                          rowId: r.rowId,
                          resourceTitle: resTitleLabel,
                          chapterId: chapter.id,
                        });
                      }}
                      className="mr-0.5 grid h-6 w-6 flex-shrink-0 place-items-center rounded-md border border-rose-400/25 bg-rose-500/10 text-rose-200 transition-colors hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:pointer-events-none disabled:opacity-30"
                    >
                      {isClearingThisRes ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Trash2 size={12} />
                      )}
                    </button>
                  }
                >
                  {resOpen && (
                    isStepwiseContent(r.content)
                      ? <OutlineTree nodes={resourceNavNodes[ri] ?? []} depth={0} onPick={(p) => viewerPickNav(p, ri)} closed={navClosed} onToggle={toggleNav} />
                      : <ResNavTree value={r.content} path={[...rp, 'content']} prefix={String(ri + 1)} depth={0} onPick={(p) => viewerPickNav(p, ri)} closed={navClosed} onToggle={toggleNav} hideEmptyContainers={tab !== 'code'} />
                  )}
                </NavCard>
              );
            })
          ) : (
            <NavCard
              badge={1}
              eyebrow="Resource 1"
              title={chapter.title || 'Untitled chapter'}
              active
              onPick={() => viewerGoTo(base, 'cv-top', 0)}
              actions={
                <button
                  type="button"
                  data-engine-clear-resource={chapter.id}
                  aria-label={`Clear resource content for ${chapter.title || 'Untitled chapter'}`}
                  title="This resource has no content to clear"
                  disabled
                  className="mr-0.5 grid h-6 w-6 flex-shrink-0 place-items-center rounded-md border border-rose-400/25 bg-rose-500/10 text-rose-200 transition-colors hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:pointer-events-none disabled:opacity-30"
                >
                  <Trash2 size={12} />
                </button>
              }
            />
          )}
        </ul>
      ) : (
        (() => {
          const draftCh = (draft as any)?.[0]?.chapters?.[0];
          const pqTitleLabel = chapter.title || 'Untitled chapter';
          const pqStage: 'Practice' | 'Quiz' = mode === 'Quiz' ? 'Quiz' : 'Practice';
          const pqHasData =
            hasQuestionChapterData(draftCh?.questions, draftCh?.timelimit, pqStage) ||
            hasQuestionChapterData(chapter.questions, chapter.timelimit, pqStage);
          const pqCardKey = base.join('.');
          const pqCanOpen = chapter.questions.length > 0;
          const pqOpen = pqCanOpen && !navClosed.has(pqCardKey);
          const isClearingPq = clearingTargetKey === `qch:${chapter.id}`;
          return (
            <ul className="space-y-2 px-1 font-sans">
              <NavCard
                badge={1}
                eyebrow={pqStage === 'Practice' ? 'Practice' : 'Quiz Bank'}
                title={pqTitleLabel}
                active
                open={pqOpen}
                onToggle={pqCanOpen ? () => toggleNav(pqCardKey) : undefined}
                onPick={() => viewerGoTo(base, 'cv-top')}
                actions={
                  <button
                    type="button"
                    {...(pqStage === 'Practice'
                      ? { 'data-engine-clear-practice': chapter.id }
                      : { 'data-engine-clear-quiz': chapter.id })}
                    aria-label={`Clear ${pqStage === 'Practice' ? 'practice' : 'quiz bank'} questions for ${pqTitleLabel}`}
                    title={
                      pqHasData
                        ? `Clear all ${pqStage === 'Practice' ? 'practice' : 'quiz bank'} questions for "${pqTitleLabel}"`
                        : `This chapter has no ${pqStage === 'Practice' ? 'practice' : 'quiz bank'} questions to clear`
                    }
                    disabled={
                      !pqHasData ||
                      locked ||
                      saving ||
                      clearingTargetKey !== null ||
                      undoing ||
                      restoring
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      setPendingClearTarget({
                        kind: 'question-chapter',
                        stage: pqStage,
                        rowId: chapter.rowId,
                        chapterId: chapter.id,
                        chapterTitle: pqTitleLabel,
                      });
                    }}
                    className="mr-0.5 grid h-6 w-6 flex-shrink-0 place-items-center rounded-md border border-rose-400/25 bg-rose-500/10 text-rose-200 transition-colors hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:pointer-events-none disabled:opacity-30"
                  >
                    {isClearingPq ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <Trash2 size={12} />
                    )}
                  </button>
                }
              >
                {pqOpen && (
                  <QuestionNav
                    inCard
                    questions={chapter.questions}
                    path={[...base, 'questions']}
                    onPick={(p) => viewerPickNav(p)}
                    closed={navClosed}
                    onToggle={toggleNav}
                  />
                )}
              </NavCard>
            </ul>
          );
        })()
      )}
      </div>
    </nav>
  ), [navOpen, mobileNavOpen, chapter, navLevels, navClosed, applyNavigationFolds, listed, mode, draft, partIdx, scopedPartIndex, segIdx, tab, activeRes, resourceNavNodes, toggleNav, viewerGoTo, viewerPickNav, locked, saving, clearingTargetKey, undoing, restoring]);

  const [justSaved, setJustSaved] = useState(false);
  const justSavedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (savedAt) {
      setJustSaved(true);
      if (justSavedTimer.current) clearTimeout(justSavedTimer.current);
      justSavedTimer.current = setTimeout(() => setJustSaved(false), 2200);
    }
  }, [savedAt]);

  const saveBtnEl = (() => {
    if (saving) return (
      <span title="Saving…" className="grid h-7 w-7 place-items-center rounded-md text-slate-400">
        <Loader2 size={14} className="animate-spin" />
      </span>
    );
    if (saveError) return (
      <button title="Save failed — click to retry" onClick={() => { setSaveError(false); save(); }}
        className="grid h-7 w-7 place-items-center rounded-md text-red-400 transition-colors hover:bg-red-500/10 hover:text-red-300">
        <AlertCircle size={14} />
      </button>
    );
    if (justSaved && !dirty) return (
      <span title="Saved" className="grid h-7 w-7 place-items-center rounded-md text-emerald-400 transition-colors duration-300">
        <Check size={14} strokeWidth={2.5} />
      </span>
    );
    if (dirty) return (
      <button title="Save now" onClick={save}
        className="grid h-7 w-7 place-items-center rounded-md text-cyan-400 transition-colors hover:bg-cyan-500/10 hover:text-cyan-300">
        <Save size={14} />
      </button>
    );
    return (
      <span title="All changes saved" className="grid h-7 w-7 place-items-center rounded-md text-slate-600">
        <Save size={14} />
      </span>
    );
  })();

  const scopedTopicClearBtnEl = (() => {
    if (mode === 'Resource') {
      const r = chapter?.resources[resIdx];
      if (!chapter || !r) return null;
      const draftRes = (draft as any)[0]?.chapters?.[0]?.resources?.[resIdx];
      const resTitleLabel = draftRes?.title || r.title || chapter.title || 'Untitled resource';
      const resHasData =
        hasResourceData(draftRes?.content, draftRes?.description) ||
        hasResourceData(r.content, r.description);
      const isClearingRes = Boolean(r.rowId && clearingTargetKey === `res:${r.rowId}`);
      return (
        <button
          type="button"
          data-engine-toolbar-clear-resource={r.rowId || chapter.id}
          aria-label={`Clear resource content for ${resTitleLabel}`}
          title={
            resHasData
              ? `Clear all resource content for "${resTitleLabel}"`
              : 'This resource has no content to clear'
          }
          disabled={
            !r.rowId ||
            !resHasData ||
            locked ||
            saving ||
            clearingTargetKey !== null ||
            undoing ||
            restoring
          }
          onClick={() => {
            setPendingClearTarget({
              kind: 'resource-item',
              resourceIndex: resIdx,
              rowId: r.rowId,
              resourceTitle: resTitleLabel,
              chapterId: chapter.id,
            });
          }}
          className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-md border border-rose-400/25 bg-rose-500/10 text-rose-200 transition-colors hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:pointer-events-none disabled:opacity-30"
        >
          {isClearingRes ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
        </button>
      );
    }
    if (mode === 'Practice' || mode === 'Quiz') {
      if (!chapter) return null;
      const pqStage: 'Practice' | 'Quiz' = mode === 'Quiz' ? 'Quiz' : 'Practice';
      const draftCh = (draft as any)?.[0]?.chapters?.[0];
      const pqTitleLabel = chapter.title || 'Untitled chapter';
      const pqHasData =
        hasQuestionChapterData(draftCh?.questions, draftCh?.timelimit, pqStage) ||
        hasQuestionChapterData(chapter.questions, chapter.timelimit, pqStage);
      const isClearingPq = clearingTargetKey === `qch:${chapter.id}`;
      return (
        <button
          type="button"
          {...(pqStage === 'Practice'
            ? { 'data-engine-toolbar-clear-practice': chapter.id }
            : { 'data-engine-toolbar-clear-quiz': chapter.id })}
          aria-label={`Clear ${pqStage === 'Practice' ? 'practice' : 'quiz bank'} questions for ${pqTitleLabel}`}
          title={
            pqHasData
              ? `Clear all ${pqStage === 'Practice' ? 'practice' : 'quiz bank'} questions for "${pqTitleLabel}"`
              : `This chapter has no ${pqStage === 'Practice' ? 'practice' : 'quiz bank'} questions to clear`
          }
          disabled={
            !pqHasData ||
            locked ||
            saving ||
            clearingTargetKey !== null ||
            undoing ||
            restoring
          }
          onClick={() => {
            setPendingClearTarget({
              kind: 'question-chapter',
              stage: pqStage,
              rowId: chapter.rowId,
              chapterId: chapter.id,
              chapterTitle: pqTitleLabel,
            });
          }}
          className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-md border border-rose-400/25 bg-rose-500/10 text-rose-200 transition-colors hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:pointer-events-none disabled:opacity-30"
        >
          {isClearingPq ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
        </button>
      );
    }
    if (scopedPartIndex === null || !chapter?.lessons[scopedPartIndex]) return null;
    const pi = scopedPartIndex;
    const l = chapter.lessons[pi];
    const part = (draft as any)[0]?.chapters?.[0]?.parts?.[pi];
    const partTitleLabel = part?.title || l.title || 'Untitled topic';
    const partHasData =
      mode === 'Lesson'
        ? hasLessonPartData(part?.contents, part?.description, part?.max_duration_minutes) ||
          hasLessonPartData(l.contents, l.description, l.minutes)
        : hasPresentPartData(part?.objectives) || hasPresentPartData(l.objectives);
    const isClearingThisPart = clearingTargetKey === `part:${l.id}`;
    return (
      <button
        type="button"
        {...(mode === 'Lesson'
          ? { 'data-engine-clear-lesson-part': l.id }
          : { 'data-engine-clear-present-part': l.id })}
        aria-label={
          mode === 'Lesson'
            ? `Clear lesson data for ${partTitleLabel}`
            : `Clear presentation data for ${partTitleLabel}`
        }
        title={
          partHasData
            ? mode === 'Lesson'
                ? `Clear all lesson data for "${partTitleLabel}"`
                : `Clear all presentation data across every segment in "${partTitleLabel}"`
            : mode === 'Lesson'
              ? 'This topic has no lesson data to clear'
              : 'This topic has no presentation data to clear'
        }
        disabled={
          !partHasData ||
          locked ||
          saving ||
          clearingTargetKey !== null ||
          undoing ||
          restoring
        }
        onClick={() => {
          setPendingClearTarget({
            kind: mode === 'Lesson' ? 'lesson-part' : 'present-part',
            partIndex: pi,
            partId: l.id,
            partTitle: partTitleLabel,
          });
        }}
        className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-md border border-rose-400/25 bg-rose-500/10 text-rose-200 transition-colors hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:pointer-events-none disabled:opacity-30"
      >
        {isClearingThisPart ? (
          <Loader2 size={13} className="animate-spin" />
        ) : (
          <Trash2 size={13} />
        )}
      </button>
    );
  })();

  const renderQuestion = (q: CollQuestion, qi: number, path: JsonPath) => (
    <li key={`${q.id}-${qi}`} id={`cq-${qi}`} className="group/q scroll-mt-4 py-4 first:pt-1">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-6 w-6 flex-shrink-0 place-items-center rounded-full bg-white/[0.06] text-[11px] font-bold tabular-nums text-slate-300">{qi + 1}</span>
        <div className="min-w-0 flex-1">
          {q.type && (
            <div className="mb-1.5">
              <span className="inline-flex items-center rounded-md border border-violet-400/35 bg-transparent px-2 py-0.5 text-[10.5px] font-semibold tracking-wide text-violet-200">
                {q.type}
              </span>
            </div>
          )}
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 whitespace-pre-line text-[13.5px] font-medium leading-relaxed text-slate-100">{q.question ? renderQuestionText(q.question) : <span className="italic text-slate-600">No question text</span>}</p>
          </div>
          {q.imageUrl && (
            <div className="mt-2.5 max-w-md">
              <QuestionImage
                imageUrl={q.imageUrl}
                question={q.question}
                eyebrow={`Question ${qi + 1}`}
                resetKey={q.id}
                boxClassName="rounded-xl border border-white/[0.08] bg-black/20 p-2 flex justify-center"
                imgClassName="max-h-48 object-contain rounded-lg"
              />
            </div>
          )}
          <ul className="mt-2.5 grid gap-1">
            {q.options.map((o, oi) => {
              const correct = oi === q.correctAnswer;
              return (
                <li key={oi} className={`flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] ${correct ? 'bg-emerald-500/10 text-emerald-100' : 'text-slate-300'}`}>
                  <span className={`mt-[1px] grid h-[18px] w-[18px] flex-shrink-0 place-items-center rounded-full text-[10px] font-bold ${correct ? 'bg-emerald-400 text-slate-950' : 'bg-white/[0.06] text-slate-400'}`}>
                    {correct ? <Check size={11} strokeWidth={3} /> : LETTERS[oi] ?? oi + 1}
                  </span>
                  <span className="min-w-0 flex-1 break-words">{o ? renderQuestionText(o) : <span className="italic text-slate-600">Empty option</span>}</span>
                </li>
              );
            })}
          </ul>
          {q.explanation.trim() && (
            <p className="mt-2 flex gap-1.5 text-[12.5px] leading-relaxed text-slate-400">
              <Lightbulb size={13} className="mt-[3px] flex-shrink-0 text-amber-300/80" />
              <span className="whitespace-pre-line">{renderQuestionText(q.explanation)}</span>
            </p>
          )}
        </div>
      </div>
    </li>
  );

  // Cache element creation too: question previews format LaTeX while building
  // their elements, before React's memoized subtree can bail out.
  const previewContent = useMemo(() => (
mode === 'Objective' ? (
          <div data-engine-scroll-region className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6 pb-24 pt-8 [overflow-wrap:anywhere] md:overflow-x-auto md:pb-8 md:[overflow-wrap:normal]">
            <span id="cv-top" className="block" />
            <p className="mb-4 text-center text-[11px] italic text-slate-500">Segments are edited in Engine → Outline</p>
            {partDraft && chapter ? (
              <ObjectiveSourceView key={chapter.lessons[partIdx]?.id} part={partDraft} index={partIdx} total={chapter.lessons.length} chapterTitle={chapter.title} path={[...base, 'parts', partIdx]} onEdit={viewerJumpJson} />
            ) : <p className="text-center text-sm italic text-slate-500">No parts for this chapter yet.</p>}
          </div>
        ) : mode === 'Present' ? (
          <div data-engine-scroll-region className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6 pb-24 pt-8 [overflow-wrap:anywhere] md:overflow-x-auto md:pb-8 md:[overflow-wrap:normal]">
            <span id="cv-top" className="block" />
            {partDraft && chapter ? (
              <div className="mx-auto max-w-3xl">
                {presentObjectives.length > 1 && (
                  <div className="mb-6 flex gap-1 overflow-x-auto border-b border-white/[0.06] lg:hidden">
                    {presentObjectives.map((obj: any, oi: number) => (
                      <button
                        key={obj?.id ?? oi}
                        type="button"
                        onClick={() => setActiveSeg(oi)}
                        className={`-mb-px flex-shrink-0 border-b-2 px-3 py-2 text-xs font-semibold ${
                          oi === segIdx
                            ? 'border-cyan-400 text-white'
                            : 'border-transparent text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        {oi + 1}. {obj?.title || `Segment ${oi + 1}`}
                      </button>
                    ))}
                  </div>
                )}
                <ObjectivesPartView
                  key={`${chapter.lessons[partIdx]?.id ?? partIdx}-${segIdx}`}
                  part={partDraft}
                  index={partIdx}
                  total={chapter.lessons.length}
                  chapterTitle={chapter.title}
                  path={[...base, 'parts', partIdx]}
                  activeSegmentIndex={segIdx}
                  onEdit={viewerJumpJson}
                  renderQuestions={(qs, p) => (
                    <ol className="divide-y divide-white/[0.05] rounded-xl bg-white/[0.02] px-4 ring-1 ring-white/[0.05]">
                      {qs.map((q, qi) => renderQuestion(normQuestion(q, qi), qi, [...p, qi]))}
                    </ol>
                  )}
                />
              </div>
            ) : <p className="text-center text-sm italic text-slate-500">No parts for this chapter yet.</p>}
          </div>
        ) : mode === 'Lesson' ? (
          <div data-engine-scroll-region className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6 pb-24 pt-8 [overflow-wrap:anywhere] md:overflow-x-auto md:pb-8 md:[overflow-wrap:normal]">
            <span id="cv-top" className="block" />
            {selectedLessonSegment && selectedLessonSegment.partId === chapter?.lessons[partIdx]?.id && <section id={lessonSegmentAnchor} aria-label="Selected lesson segment source" className="mx-auto mb-8 max-w-3xl scroll-mt-4 border-b border-white/10 pb-6">
              <p className="text-xs font-medium text-cyan-300">Segment source · read-only</p>
              <h2 className="mt-2 text-lg font-semibold text-slate-100">{selectedLessonSegment.title}</h2>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-300">{selectedLessonSegment.source.content}</p>
              {selectedLessonSegment.source.comment && <p className="mt-3 whitespace-pre-wrap border-l-2 border-amber-400/40 pl-3 text-sm leading-relaxed text-slate-400">{selectedLessonSegment.source.comment}</p>}
            </section>}
            {partDraft && chapter ? (
              <LessonPartView
                key={chapter.lessons[partIdx]?.id}
                part={partDraft}
                index={partIdx}
                total={chapter.lessons.length}
                chapterTitle={chapter.title}
                path={[...base, 'parts', partIdx]}
                onEdit={viewerJumpJson}
                renderQuestions={(qs, p) => (
                  <ol className="divide-y divide-white/[0.05] rounded-xl bg-white/[0.02] px-4 ring-1 ring-white/[0.05]">
                    {qs.map((q, qi) => renderQuestion(normQuestion(q, qi), qi, [...p, qi]))}
                  </ol>
                )}
              />
            ) : <p className="text-center text-sm italic text-slate-500">No parts for this chapter yet.</p>}
          </div>
        ) : mode === 'Resource' ? (
          <div data-engine-scroll-region className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6 pb-24 pt-6 [overflow-wrap:anywhere] md:overflow-x-auto md:pb-6 md:[overflow-wrap:normal]">
            <span id="cv-top" className="block" />
            {(() => {
              const ch = data.units[0]?.chapters[0];
              const list = ch?.resources ?? [];
              const r = list[Math.min(activeRes, list.length - 1)];
              if (!r) return <p className="text-sm italic text-slate-500">No resources for this chapter yet.</p>;
              const ri = list.indexOf(r);
              const path: JsonPath = [0, 'chapters', 0, 'resources', ri];
              return (
                <div className="mx-auto max-w-3xl">
                  {list.length > 1 && (
                    <div className="mb-6 flex gap-1 overflow-x-auto border-b border-white/[0.06] lg:hidden">
                      {list.map((x, i) => (
                        <button key={x.rowId} onClick={() => setActiveRes(i)} className={`-mb-px flex-shrink-0 border-b-2 px-3 py-2 text-xs font-semibold ${i === ri ? 'border-cyan-400 text-white' : 'border-transparent text-slate-500 hover:text-slate-300'}`}>
                          {i + 1}. {x.title || 'Untitled'}
                        </button>
                      ))}
                    </div>
                  )}
                  <ResourceDocView
                    key={r.rowId}
                    content={r.content}
                    title={r.title}
                    description={r.description}
                    kindLabel={r.content && typeof r.content === 'object' ? detectCartridge(r.content)?.label ?? null : null}
                    onEdit={(f) => viewerJumpJson(f === 'title' ? [...path, 'title'] : [...path, 'content'], f === 'title')}
                  />
                </div>
              );
            })()}
          </div>
        ) : (
          <div data-engine-scroll-region className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-5 pb-24 pt-5 [overflow-wrap:anywhere] md:overflow-x-auto md:pb-5 md:[overflow-wrap:normal]">
            <span id="cv-top" className="block" />
            <div className="mx-auto max-w-3xl space-y-8">
              {data.units.map((u, ui) => (
                <section key={u.id} id={`cv-${ui}`} className="scroll-mt-4 space-y-8">
                  {/* The chapter heads the preview (the unit isn't shown). */}
                  {u.chapters.map((c, ci) => (
                    <div key={c.id} id={`cv-${ui}-${ci}`} className="scroll-mt-4">
                      <div className="mb-3 flex items-center gap-2.5">
                        <span className="grid h-6 min-w-6 flex-shrink-0 place-items-center rounded-full bg-cyan-500/15 px-1 text-[11px] font-bold tabular-nums text-cyan-300 ring-1 ring-cyan-400/30">{ci + 1}</span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Chapter</p>
                            <span className="text-[11px] text-slate-500">
                              {plural(itemsOf(c), mode === 'Resource' ? 'resource' : 'question')}
                            </span>
                            {mode === 'Practice' && c.rowId && (
                              <span className="flex items-center gap-1 text-[11px] text-slate-500"><Clock size={11} /> {c.timelimit ? `${c.timelimit} min` : 'No time limit'}</span>
                            )}
                          </div>
                          <h2 className="truncate text-base font-semibold text-slate-100">{c.title || 'Untitled chapter'}</h2>
                        </div>
                      </div>
                      <div className="ml-3 border-l border-white/[0.08] pl-5">
                        {itemsOf(c) === 0 ? (
                          <p className="py-1 text-xs italic text-slate-600">No {copy.plural.toLowerCase()} for this chapter yet.</p>
                        ) : (
                          <ol className="divide-y divide-white/[0.05]">
                            {mode === 'Resource'
                              ? null
                              : c.questions.map((q, qi) => renderQuestion(q, qi, [ui, 'chapters', ci, 'questions', qi]))}
                          </ol>
                        )}
                      </div>
                    </div>
                  ))}
                </section>
              ))}
            </div>
          </div>
        )
  ), [data, draft, activeRes, segIdx, presentObjectives, selectedLessonSegment, lessonSegmentAnchor, mode, viewerJumpJson]);

  const jsonEditable = useViewerCallback((p: JsonPath) => !(undoing || restoring || locked) && editableFor(mode)(p) && !optionGrows(p));
  const jsonChoices = useViewerCallback((p: JsonPath) => (isPartMode(mode) && p[p.length - 1] === 'gridLayout' ? [{ value: 'landscape', label: 'landscape' }, { value: 'portrait', label: 'portrait' }] : stepwiseChoices(draft, p)));
  const jsonCtxValue = useMemo(
    () => ({ collapsed, toggle, editable: jsonEditable, choices: jsonChoices, rootLabel: subjectName }),
    [collapsed, toggle, jsonEditable, jsonChoices, subjectName, undoing, restoring, locked, mode, draft],
  );
  const codeContent = useMemo(() => (
    <div data-engine-scroll-region className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto py-4 pr-4 font-mono text-[12px] leading-[1.6] text-slate-300 [overflow-wrap:anywhere] md:overflow-x-auto md:[overflow-wrap:normal]">
      <JsonViewCtx.Provider value={jsonCtxValue}>
        <ContentJson value={jsonValue} path={jsonPath} onEdit={viewerOnEdit} onSplice={(resDraft || partDraft || mode === 'Practice' || mode === 'Quiz') && !locked ? viewerOnSplice : undefined} />
      </JsonViewCtx.Provider>
    </div>
  ), [jsonCtxValue, jsonValue, jsonPath, viewerOnEdit, viewerOnSplice, resDraft, partDraft, mode, locked]);

  return (
    <div data-engine-flow className="relative flex h-full w-full min-w-0 max-w-full flex-col overflow-x-hidden bg-[#161618] md:overflow-x-visible">
      <AlertDialog
        open={Boolean(pendingClearTarget)}
        onOpenChange={(open) => {
          if (!open && !clearingTargetKey) setPendingClearTarget(null);
        }}
      >
        <AlertDialogContent className="border-white/10 bg-[#1b1b1d] text-slate-100">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingClearTarget?.kind === 'present-segment'
                ? `Clear presentation data for Segment ${pendingClearTarget.segmentIndex + 1}?`
                : pendingClearTarget?.kind === 'present-part'
                  ? `Clear presentation data for Part ${pendingClearTarget.partIndex + 1}?`
                  : pendingClearTarget?.kind === 'resource-item'
                    ? `Clear resource content for Resource ${pendingClearTarget.resourceIndex + 1}?`
                    : pendingClearTarget?.kind === 'question-chapter'
                      ? `Clear ${pendingClearTarget.stage === 'Practice' ? 'practice' : 'quiz bank'} questions for “${pendingClearTarget.chapterTitle}”?`
                  : `Clear lesson data for Part ${pendingClearTarget ? pendingClearTarget.partIndex + 1 : ''}?`}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              {pendingClearTarget?.kind === 'present-segment'
                ? `All presentation data in “${pendingClearTarget.segmentTitle}” (notes, images, annotations, videos, embeds, and practice questions) will be cleared and saved immediately. The segment title and Outline source remain untouched, and you can restore previous content using Undo or Version History.`
                : pendingClearTarget?.kind === 'present-part'
                  ? `All presentation data across every segment in “${pendingClearTarget.partTitle}” (notes, images, annotations, videos, embeds, and practice questions) will be cleared and saved immediately. The part title, segment titles, and Outline sources remain untouched, and you can restore previous content using Undo or Version History.`
                  : pendingClearTarget?.kind === 'resource-item'
                    ? `All resource content in “${pendingClearTarget.resourceTitle}” (overview, objectives, key words, introduction, step-by-step topics, exercise, assignment, and assessment) will be cleared and saved immediately. The chapter and Outline sources remain untouched, and you can restore previous content using Undo or Version History.`
                    : pendingClearTarget?.kind === 'question-chapter'
                      ? `All ${pendingClearTarget.stage === 'Practice' ? 'practice questions and timer settings' : 'quiz bank questions'} in “${pendingClearTarget.chapterTitle}” will be cleared and saved immediately. The chapter and Outline sources remain untouched, and you can restore previous content using Undo or Version History.`
                  : `All lesson data in “${pendingClearTarget?.partTitle}” (videos, transcripts, video questions, read slides, annotations, embeds, and practice questions) will be cleared and saved immediately. The part title and Outline segments remain untouched, and you can restore previous content using Undo or Version History.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={Boolean(clearingTargetKey)}
              className="border-white/15 bg-transparent text-slate-200 hover:bg-white/10 hover:text-white"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              data-engine-confirm-clear-lesson-part
              data-engine-confirm-clear-target={pendingClearTarget?.kind}
              disabled={Boolean(clearingTargetKey)}
              onClick={(event) => {
                event.preventDefault();
                void confirmClearTarget();
              }}
              className="bg-red-600 text-white hover:bg-red-500"
            >
              {clearingTargetKey ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
              {pendingClearTarget?.kind === 'present-segment'
                ? 'Clear segment data'
                : pendingClearTarget?.kind === 'present-part'
                  ? 'Clear part presentations'
                  : pendingClearTarget?.kind === 'resource-item'
                    ? 'Clear resource content'
                    : pendingClearTarget?.kind === 'question-chapter'
                      ? `Clear ${pendingClearTarget.stage === 'Practice' ? 'practice' : 'quiz'} questions`
                  : 'Clear lesson data'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <MobileContextHeader downloadData={downloadData} hidden={!mobileContextVisible} autoHideLocked={mobileContextLocked} onToggleAutoHideLock={onToggleMobileContextLock} onAutoHide={onMobileContextAutoHide} onNavigation={chapter ? () => setMobileNavOpen(value => !value) : undefined} navigationOpen={mobileNavOpen} copyText={() => JSON.stringify(jsonValue, null, 2)} title={activeDisplayTitle} icon={tab === 'code' ? <Code2 size={14} /> : <CheckCircle2 size={14} />} onUndo={subjectId ? undo : undefined} undoDisabled={!hasUndo || dirty || saving || undoing || restoring || locked} onVersions={subjectId ? () => setHistoryOpen(value => !value) : undefined} onSave={() => { setSaveError(false); save(); }} saveDisabled={undoing || restoring || locked} saving={saving} onClose={onClose} />
      {historyOpen && subjectId && <HistoryPanel scope={scope} subjectId={subjectId} disabled={dirty || saving || undoing || locked} refreshKey={historyRev} onBusy={setRestoring} onRestored={async () => { await onReload?.(); refreshUndo(); room?.announce(scope); }} onClose={() => setHistoryOpen(false)} />}
      <div className="hidden flex-shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-white/[0.06] px-4 py-2.5 md:flex">
        {!navOpen && (
          <button onClick={() => setNavOpen(true)} aria-label="Expand outline" className="hidden h-7 w-7 place-items-center rounded-md bg-white/[0.06] text-slate-300 transition-colors hover:bg-white/[0.12] hover:text-white lg:grid">
            <ChevronRight size={15} />
          </button>
        )}
        <EngineDownloadButton data={downloadData} />
        {tab === 'code' ? <Code2 size={14} className="text-cyan-400" /> : <CheckCircle2 size={14} className="text-cyan-400" />}
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-200">
          {activeDisplayTitle}
        </p>
        {scopedTopicClearBtnEl}
        {tab === 'code' ? (
          <>
            <CaptureJsonButton value={jsonValue} path={jsonPath} meta={{ mode, subject: subjectName ?? subjectLabel, view: resDraft ? resDraft.title || 'Resource' : segDraft ? segDraft.title || 'Segment' : partDraft ? partDraft.title || 'Part' : `${mode}` }} className={toolBtn} />
            <button onClick={() => { navigator.clipboard?.writeText(JSON.stringify(jsonValue, null, 2)); toast.success(resDraft ? 'Content JSON copied' : segDraft ? 'Segment JSON copied' : partDraft ? 'Part JSON copied' : `${mode} JSON copied`); }} className={toolBtn}>Copy</button>
            {subjectId && (
              <>
                <button onClick={undo} disabled={!hasUndo || dirty || saving || undoing || locked} aria-label="Undo"
                  title={hasUndo ? 'Undo last change' : 'Nothing to undo'}
                  className="grid h-7 w-7 place-items-center rounded-md text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200 disabled:pointer-events-none disabled:opacity-35">
                  {undoing ? <Loader2 size={14} className="animate-spin" /> : <Undo2 size={14} />}
                </button>
                <button onClick={() => setHistoryOpen((o) => !o)} aria-label="Version history" title="Version history"
                  className={`grid h-7 w-7 place-items-center rounded-md transition-colors hover:bg-white/[0.06] hover:text-slate-200 ${historyOpen ? 'bg-white/[0.08] text-slate-200' : 'text-slate-400'}`}>
                  <HistoryIcon size={14} />
                </button>
              </>
            )}
            {room && <LockChip lockedBy={room.lockedBy} ready={room.lockReady} myEmail={room.myEmail} />}
            {room && <RequestEditButton room={room} />}
            {room && <PresenceBar peers={room.peers} scope={scope} describe={describeScope ?? ((x) => x)} />}
            {saveBtnEl}
          </>
        ) : <button type="button" aria-label="Edit content in JSON" title="Edit content" onClick={() => onTab('code')} className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/[0.06] hover:text-white"><Pencil size={12} />Edit</button>}
        <button onClick={onClose} aria-label={`Close ${copy.plural}`} className="rounded-md p-1 text-slate-500 hover:bg-white/[0.06] hover:text-slate-200">
          <X size={14} />
        </button>
      </div>
      {room && <MobileEditingFab room={room} scope={scope} className="bottom-[8.75rem]" />}
      {mobileNavOpen && <button type="button" aria-label="Close outline pane" onClick={() => setMobileNavOpen(false)} className="absolute inset-0 z-30 bg-black/50 md:hidden" />}
      <div data-engine-flow className="flex min-h-0 min-w-0 flex-1">
        {nav}
        <ViewerPane active={tab === 'code'} revision={[draft, collapsed, undoing, restoring, locked, mode, activeRes, segIdx, subjectName]}>
          {codeContent}
        </ViewerPane>
        <ViewerPane active={tab === 'preview'} revision={[data, draft, activeRes, segIdx, selectedLessonSegment, lessonSegmentAnchor, mode]}>
          {previewContent}
        </ViewerPane>
      </div>

    </div>
  );
};
