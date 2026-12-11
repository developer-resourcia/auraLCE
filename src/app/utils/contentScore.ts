// ---------------------------------------------------------------------------
// Chapter "Contents = X / 4" scoring.
//
// A chapter can carry up to FOUR kinds of content, each backed by its own table:
//   1. Coursework  → Aura_Lessons.contents   (jsonb object per part)
//   2. Practice    → Aura_Practice.questions  (jsonb array, one row per chapter)
//   3. Resources   → Aura_Resources.content   (cartridge, MANY rows per chapter)
//   4. Quizzes     → Aura_QuizBank.questions  (jsonb array, one row per chapter)
//
// A type scores 1 ONLY when a real row/records exist AND every stored item in it
// is fully populated (no required header left empty). A single malformed item
// anywhere zeroes that whole type. Rows that exist for the chapter_id but hold no
// real data score 0 (they are not "content").
//
// Required-vs-optional headers were agreed with the product owner:
//   - Question (practice/quiz/checkpoint): question + ALL 4 options + explanation
//     + valid correctAnswer required; imageUrl optional.
//   - Video: URL slot + title + transcript required; reference optional.
//   - Read / Embed: URL slot + title required; reference optional.
//   - Resource cartridge: every shared top-level field holds data — title,
//     overview, objectives, introduction, key_words, step_by_step_understanding,
//     exercise, assignment, assessment.
// ---------------------------------------------------------------------------

const nonEmpty = (v: any): boolean => typeof v === 'string' && v.trim().length > 0;

// A content item "exists" (has media) when any of its URL slots is populated.
const hasUrlSlot = (o: any): boolean =>
  ['url', 'r2Url', 'fileUrl'].some((k) => nonEmpty(o?.[k]));

// A question is complete when it has text, four non-empty options, an
// explanation, and a valid answer index. imageUrl is optional.
export const isQuestionComplete = (q: any): boolean => {
  if (!q || !nonEmpty(q.question)) return false;
  const opts = Array.isArray(q.options) ? q.options : [];
  if (opts.length < 4) return false;
  if (!opts.every((o: any) => nonEmpty(o))) return false;
  if (!nonEmpty(q.explanation)) return false;
  const ca = q.correctAnswer;
  if (typeof ca !== 'number' || ca < 0 || ca > 3) return false;
  return true;
};

// Practice / Quiz: a non-empty array where EVERY question is complete.
export const questionsComplete = (arr: any): boolean =>
  Array.isArray(arr) && arr.length > 0 && arr.every(isQuestionComplete);

// A single part (one Aura_Lessons row) is complete when it holds at least one
// real item AND every stored video / read / embed / practice question in it is
// fully populated.
export const partComplete = (contents: any): boolean => {
  const c = contents || {};
  let sawItem = false;

  const videos: any[] = Array.isArray(c.videos) ? c.videos : [];
  for (const v of videos) {
    sawItem = true;
    if (!hasUrlSlot(v) || !nonEmpty(v.title) || !nonEmpty(v.transcript)) return false;
    // Checkpoint questions attached to the video, if any, must be complete.
    if (Array.isArray(v.questions) && v.questions.length > 0 && !v.questions.every(isQuestionComplete))
      return false;
  }

  // Structured reads carry titles; the deprecated single readImage fallback
  // has no title field, so it is only URL-checked.
  let reads: any[] = [];
  let readsNeedTitle = true;
  if (Array.isArray(c.read) && c.read.length > 0) reads = c.read;
  else if (Array.isArray(c.readSections) && c.readSections.length > 0) reads = c.readSections;
  else if (c.readImage) {
    reads = [{ url: c.readImage }];
    readsNeedTitle = false;
  }
  for (const r of reads) {
    sawItem = true;
    if (!hasUrlSlot(r) || (readsNeedTitle && !nonEmpty(r.title))) return false;
    if (Array.isArray(r.questions) && r.questions.length > 0 && !r.questions.every(isQuestionComplete))
      return false;
  }

  const embeds: any[] = Array.isArray(c.embed) ? c.embed : [];
  for (const e of embeds) {
    sawItem = true;
    if (!hasUrlSlot(e) || !nonEmpty(e.title)) return false;
  }

  const practice: any[] = Array.isArray(c.practiceQuestions) ? c.practiceQuestions : [];
  for (const q of practice) {
    sawItem = true;
    if (!isQuestionComplete(q)) return false;
  }

  return sawItem;
};

// Coursework: scores 1 only when there is at least one part AND EVERY part under
// the chapter is complete. A single incomplete part zeroes the type.
export const courseworkComplete = (
  lessons: Array<{ contents: any }> | null | undefined,
): boolean =>
  Array.isArray(lessons) && lessons.length > 0 && lessons.every((l) => partComplete(l?.contents));

// Mirror of the cartridges' private exerciseHasQuestions helper.
const exerciseHasQuestions = (ex: any): boolean => {
  if (!ex) return false;
  if (Array.isArray(ex.true_or_false) && ex.true_or_false.length > 0) return true;
  if (Array.isArray(ex.multiple_choice) && ex.multiple_choice.length > 0) return true;
  if (Array.isArray(ex.fill_in_the_blank?.questions) && ex.fill_in_the_blank.questions.length > 0)
    return true;
  return false;
};

// Text stages (overview / objectives / introduction) may be stored as a
// string[], a plain string, or a { text: string[] } wrapper. "Has data" means at
// least one non-empty line.
const hasText = (v: any): boolean => {
  if (!v) return false;
  if (typeof v === 'string') return v.trim().length > 0;
  if (Array.isArray(v)) return v.some((s) => nonEmpty(s));
  if (Array.isArray(v.text)) return v.text.some((s: any) => nonEmpty(s));
  return false;
};

// key_words may be a KW[] or a { terms: KW[] } wrapper.
const hasKeyWords = (v: any): boolean => {
  const terms = Array.isArray(v) ? v : Array.isArray(v?.terms) ? v.terms : [];
  return terms.length > 0;
};

// A single resource cartridge is complete when every agreed top-level field
// holds data. These fields are shared by all cartridge formats (legacy /
// stepwise / concept-mapping). `content` may be stored as a JSON string.
export const cartridgeComplete = (content: any): boolean => {
  let c = content;
  if (typeof c === 'string') {
    try {
      c = JSON.parse(c);
    } catch {
      return false;
    }
  }
  if (!c || typeof c !== 'object' || Array.isArray(c)) return false;
  return (
    nonEmpty(c.title) &&
    hasText(c.overview) &&
    hasText(c.objectives) &&
    hasText(c.introduction) &&
    hasKeyWords(c.key_words) &&
    Array.isArray(c.step_by_step_understanding) &&
    c.step_by_step_understanding.length > 0 &&
    exerciseHasQuestions(c.exercise) &&
    exerciseHasQuestions(c.assignment) &&
    Array.isArray(c.assessment) &&
    c.assessment.length > 0
  );
};

// Resources: scores 1 when AT LEAST ONE resource row is a complete cartridge.
export const resourcesComplete = (
  resources: Array<{ content: any }> | null | undefined,
): boolean =>
  Array.isArray(resources) && resources.some((r) => cartridgeComplete(r?.content));

export interface ContentScore {
  coursework: boolean;
  practice: boolean;
  resources: boolean;
  quizzes: boolean;
  /** 0–4 */
  score: number;
}

export const scoreChapterContents = (input: {
  lessons: Array<{ contents: any }> | null | undefined;
  practiceQuestions: any;
  resources: Array<{ content: any }> | null | undefined;
  quizQuestions: any;
}): ContentScore => {
  const coursework = courseworkComplete(input.lessons);
  const practice = questionsComplete(input.practiceQuestions);
  const resources = resourcesComplete(input.resources);
  const quizzes = questionsComplete(input.quizQuestions);
  return {
    coursework,
    practice,
    resources,
    quizzes,
    score: [coursework, practice, resources, quizzes].filter(Boolean).length,
  };
};
