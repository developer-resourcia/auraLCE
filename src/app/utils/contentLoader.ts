import { supabase } from '../../utils/supabase/client';
import type {
  Subject,
  Unit,
  Chapter,
  Section,
  SectionStep,
  Question,
  Annotation,
} from '../types';

// ---------------------------------------------------------------------------
// Annotation coordinate helpers — mirror ChapterEditor so stored position
// labels ("Col 2 × Row 1") round-trip back to the runtime x/y percentages the
// reader renders pins at.
// ---------------------------------------------------------------------------

const GRID_PAD = 1; // % inset so edge dots aren't clipped

type GridLayout = 'landscape' | 'portrait';
const gridDims = (layout: GridLayout) =>
  layout === 'portrait' ? { cols: 28, rows: 40 } : { cols: 40, rows: 28 };

const parsePosition = (
  pos: string,
  cols: number,
  rows: number,
): { x: number; y: number } => {
  const match = pos.match(/Col\s*(\d+)\s*[×x]\s*Row\s*(\d+)/i);
  const col = match ? Math.max(1, Math.min(cols, parseInt(match[1], 10))) : 1;
  const row = match ? Math.max(1, Math.min(rows, parseInt(match[2], 10))) : 1;
  return {
    x: GRID_PAD + ((col - 1) / (cols - 1)) * (100 - 2 * GRID_PAD),
    y: GRID_PAD + ((row - 1) / (rows - 1)) * (100 - 2 * GRID_PAD),
  };
};

const loadAnnotation = (a: any, ai: number, layout: GridLayout): Annotation => {
  // Standard: annotations are ALWAYS stored as a "Col N × Row N" position
  // string. No x/y fallback.
  const { cols, rows } = gridDims(layout);
  const { x, y } = parsePosition(typeof a?.position === 'string' ? a.position : '', cols, rows);
  return {
    x,
    y,
    label: String(a?.index_id ?? a?.index ?? ai + 1),
    title: a?.title ?? '',
    comment: a?.comment ?? '',
  };
};

// ---------------------------------------------------------------------------
// Question coercion — DB stores raw draft questions (no id). The player keys
// checkpoint state by question id, so we mint stable ids per slot.
// ---------------------------------------------------------------------------

const coerceQuestions = (raw: any, sectionId: string, slot: string): Question[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((q: any) => q && typeof q.question === 'string')
    .map((q: any, qi: number): Question => {
      const options = Array.isArray(q.options) ? q.options.map((o: any) => String(o)) : [];
      while (options.length < 4) options.push('');
      const ca = typeof q.correctAnswer === 'number' ? q.correctAnswer : 0;
      return {
        id: q.id ?? `${sectionId}-${slot}-q${qi}`,
        question: q.question,
        imageUrl: typeof q.imageUrl === 'string' && q.imageUrl.trim() ? q.imageUrl.trim() : undefined,
        options: options.slice(0, 4),
        correctAnswer: Math.max(0, Math.min(3, ca)),
        explanation: typeof q.explanation === 'string' && q.explanation ? q.explanation : undefined,
      };
    });
};

// ---------------------------------------------------------------------------
// Lesson row → Section. Mirrors ChapterEditor.draftToSection but reads the
// stored `contents` jsonb directly, and stamps a stable `stepKey` on every
// step so the progress layer can address per-step completion.
// ---------------------------------------------------------------------------

// Pick the first non-empty URL. NOTE: `??` is wrong here — stored records set
// unused slots to '' (empty string), which `??` treats as a present value, so
// an R2-uploaded video (url: '', r2Url: 'https://…') would resolve to '' and be
// dropped. This picks the first actually-populated candidate instead.
const firstUrl = (...candidates: any[]): string => {
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) return c.trim();
  }
  return '';
};

const lessonToSection = (lesson: any, idx: number): Section => {
  const sId: string = lesson.id ?? `${lesson.chapter_id}-s${idx + 1}`;
  const c = lesson.contents || {};
  const steps: SectionStep[] = [];

  // Videos
  const videos: any[] = Array.isArray(c.videos) ? c.videos : [];
  videos.forEach((v, vi) => {
    const url: string = firstUrl(v?.url, v?.r2Url, v?.fileUrl);
    if (url) {
      steps.push({
        type: 'VIDEO',
        stepKey: `${sId}-v${vi + 1}`,
        title: v.title?.trim() || `Watch Video ${vi + 1}`,
        videoUrl: url,
        questions: coerceQuestions(v.questions, sId, `v${vi + 1}`),
      });
    }
  });

  // Read / annotated slides
  const readSource: any[] =
    Array.isArray(c.read) && c.read.length > 0
      ? c.read
      : Array.isArray(c.readSections) && c.readSections.length > 0
        ? c.readSections
        : c.readImage
          ? [{ url: c.readImage, annotations: c.readAnnotations ?? [], gridLayout: 'landscape' }]
          : [];
  readSource.forEach((r, ri) => {
    const url: string = firstUrl(r?.url, r?.fileUrl);
    if (url) {
      const layout: GridLayout = r.gridLayout === 'portrait' ? 'portrait' : 'landscape';
      steps.push({
        type: 'READ',
        stepKey: `${sId}-r${ri}`,
        title: r.title?.trim() || (ri === 0 ? 'Read' : `Read ${ri + 1}`),
        imageUrl: url,
        annotations: Array.isArray(r.annotations)
          ? r.annotations.map((a: any, ai: number) => loadAnnotation(a, ai, layout))
          : [],
        questions: coerceQuestions(r.questions, sId, `r${ri}`),
      });
    }
  });

  // Embeds — strictly HTML surfaces, rendered in an iframe. We reuse the READ
  // step's `pdfUrl` slot because ReadContent already renders that through an
  // <iframe> (not an <img>).
  const embeds: any[] = Array.isArray(c.embed) ? c.embed : [];
  embeds.forEach((e, ei) => {
    const url: string = firstUrl(e?.url, e?.fileUrl);
    if (url) {
      steps.push({
        type: 'READ',
        stepKey: `${sId}-e${ei}`,
        title: e.title?.trim() || `Explore ${ei + 1}`,
        pdfUrl: url,
        questions: [],
      });
    }
  });

  // Practice
  const practice = coerceQuestions(c.practiceQuestions, sId, 'pr');
  if (practice.length > 0) {
    steps.push({
      type: 'PRACTICE',
      stepKey: `${sId}-pr`,
      title: 'Practice',
      questions: practice,
    });
  }

  const allPractice: Question[] = [
    ...steps.flatMap((s) => ('questions' in s ? s.questions ?? [] : [])),
  ];

  return {
    id: sId,
    title: (lesson.part_title || '').trim() || `Part ${idx + 1}`,
    description: lesson.description || undefined,
    maxDurationMins:
      typeof lesson.max_duration_minutes === 'number' && lesson.max_duration_minutes > 0
        ? lesson.max_duration_minutes
        : undefined,
    practiceQuestions: allPractice,
    steps,
  };
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Loads the full subject → units → chapters tree so the player can render the
 * active chapter and resolve NEXT / PREV navigation. Returns null on any
 * network/RLS/server error so the caller keeps its loading state alive.
 */
export async function loadChapterContext(
  subjectId: string,
  unitId: string,
  chapterId: string,
): Promise<{ subject: Subject; unit: Unit; chapter: Chapter } | null> {
  try {
    const [{ data: subjectRow, error: subjErr }, { data: unitsData, error: unitsErr }] =
      await Promise.all([
        supabase
          .from('Aura_Subjects')
          .select('id, name, grade')
          .eq('id', subjectId)
          .maybeSingle(),
        supabase
          .from('Aura_Units')
          .select(
            `id, title, display_order,
             Chapters:Aura_Chapters ( id, title, description, objectives, prerequisites, display_order )`,
          )
          .eq('subject_id', subjectId)
          .is('archived_at', null)
          .is('Chapters.archived_at', null)
          .order('display_order', { ascending: true }),
      ]);

    if (subjErr || unitsErr || !subjectRow) return null;

    const units: Unit[] = (unitsData || []).map((u: any) => ({
      id: u.id,
      title: u.title || '',
      isLocked: false,
      chapters: ((u.Chapters as any[]) || [])
        .slice()
        .sort((a, b) => (a.display_order || 0) - (b.display_order || 0))
        .map((c: any): Chapter => ({
          id: c.id,
          title: c.title || '',
          description: c.description || undefined,
          objectives: Array.isArray(c.objectives) ? c.objectives : [],
          prerequisites: Array.isArray(c.prerequisites) ? c.prerequisites : [],
          videoUrl: '',
          slideContent: [],
          practiceQuestions: [],
          exerciseQuestions: [],
          isLocked: false,
          sections: [],
        })),
    }));

    const subject: Subject = {
      id: subjectRow.id,
      name: subjectRow.name || '',
      image: '',
      color: '',
      icon: '',
      isLocked: false,
      units,
    };

    const unit = units.find((u) => u.id === unitId);
    const chapter = unit?.chapters.find((c) => c.id === chapterId);
    if (!unit || !chapter) return null;

    return { subject, unit, chapter };
  } catch {
    return null;
  }
}

/**
 * Loads every part (Aura_Lessons row) for a chapter, ordered, and transforms
 * each stored `contents` payload into a runtime Section with derived steps.
 */
export async function loadLessonsAsSections(chapterId: string): Promise<Section[]> {
  const { data, error } = await supabase
    .from('Aura_Lessons')
    .select('id, chapter_id, part_title, description, max_duration_minutes, contents, order_index')
    .eq('chapter_id', chapterId)
    .is('archived_at', null)
    .order('order_index', { ascending: true });

  if (error || !data) return [];

  return data
    .map((lesson, idx) => lessonToSection(lesson, idx))
    // Drop empty placeholder parts (e.g. the auto-synced "Introduction" with
    // contents: []) so the learner never lands on a blank section.
    .filter((s) => (s.steps?.length ?? 0) > 0);
}
