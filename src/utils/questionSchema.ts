// Practice / Quiz question standard shape (Aura_Practice.questions, Aura_QuizBank.questions) — the one
// source of truth for a multiple-choice question. QUESTION_FIELDS lists every field and who sets it;
// toStrictQuestions fills missing fields, gives every question a unique id and numbers it (index_id).

export const QUESTION_BLOOM_TYPES = [
  'Remember',
  'Understand',
  'Apply',
  'Analyze',
  'Evaluate',
  'Create',
] as const;

export type QuestionBloomType = (typeof QUESTION_BLOOM_TYPES)[number];

export const isQuestionBloomType = (value: unknown): value is QuestionBloomType =>
  typeof value === 'string' && (QUESTION_BLOOM_TYPES as readonly string[]).includes(value);

export function normalizeQuestionBloomType(value: unknown): QuestionBloomType | undefined {
  if (typeof value !== 'string') return undefined;
  const cleaned = value.trim();
  if (!cleaned) return undefined;
  const exact = QUESTION_BLOOM_TYPES.find((level) => level.toLowerCase() === cleaned.toLowerCase());
  if (exact) return exact;
  const lower = cleaned.toLowerCase();
  if (/^(1(\.\d+)?\b|remember|remembering|recall|recogni[sz](e|ing|tion)|identif(y|ying))/.test(lower)) return 'Remember';
  if (/^(2(\.\d+)?\b|understand|understanding|comprehen(d|sion)|interpret(ing)?|exemplif(y|ying)|classif(y|ying)|summari[sz](e|ing)|infer(ring)?|compar(e|ing)|explain(ing)?)/.test(lower)) return 'Understand';
  if (/^(3(\.\d+)?\b|apply|applying|application|execut(e|ing)|implement(ing)?)/.test(lower)) return 'Apply';
  if (/^(4(\.\d+)?\b|analy[sz](e|ing)|analysis|differentiat(e|ing)|organi[sz](e|ing)|attribut(e|ing))/.test(lower)) return 'Analyze';
  if (/^(5(\.\d+)?\b|evaluat(e|ing|ion)|check(ing)?|critiqu(e|ing))/.test(lower)) return 'Evaluate';
  if (/^(6(\.\d+)?\b|creat(e|ing|ion)|synthesi[sz](e|is|ing)|generat(e|ing)|plan(ning)?|produc(e|ing))/.test(lower)) return 'Create';
  return undefined;
}

// Who sets a field: system — the web app only (never typed, never sent by the AI); content — teacher or AI.
export const QUESTION_FIELDS: Record<string, 'system' | 'content'> = {
  id: 'system', // permanent key, made once when the question is created
  index_id: 'system', // 1, 2, 3 in the chapter's list, renumbered on every save
  type: 'content', // Bloom's Taxonomy level (Practice / Quiz; left out while blank or in Present/Lesson)
  question: 'content',
  imageUrl: 'content', // left out of the stored question while blank
  options: 'content', // 4 by default
  correctAnswer: 'content', // 0-based position of the right option
  explanation: 'content',
};

export const questionId = () => `q_${Math.random().toString(36).slice(2, 10)}`;
// A blank question with 4 empty options (what [+] adds and an empty chapter starts with).
export const newQuestion = () => ({ id: questionId(), question: '', imageUrl: '', options: ['', '', '', ''], correctAnswer: 0, explanation: '' });
// Nothing typed yet: not written to the backend.
export const isBlankQuestion = (q: any) => !String(q?.question ?? '').trim() && !String(q?.explanation ?? '').trim()
  && !String(q?.imageUrl ?? '').trim() && !(Array.isArray(q?.options) ? q.options : []).some((o: any) => String(o ?? '').trim());

import { repairLatexControlEscapesInText } from './questionFormatEngine';

const cleanQuestionLatexString = (value: unknown): string =>
  typeof value === 'string' ? repairLatexControlEscapesInText(value).text : '';

// Stored copy: standard fields, a unique id (placeholder q1 / q2 … ids and duplicates replaced), index_id
// by position. Unknown extra fields are kept. Returns a new array; non-arrays become [].
export function toStrictQuestions(questions: unknown, options?: { allowBloomType?: boolean }): any[] {
  const allowBloomType = options?.allowBloomType ?? true;
  const list = Array.isArray(questions) ? questions : [];
  const seen = new Set<string>();
  return list.filter((q) => q && typeof q === 'object' && !Array.isArray(q)).map((q: any, i) => {
    let id = typeof q.id === 'string' ? q.id.trim() : '';
    if (!id || /^q\d+$/.test(id) || seen.has(id)) id = questionId();
    seen.add(id);
    const bloomType = allowBloomType ? normalizeQuestionBloomType(q.type) : undefined;
    const out: any = {
      ...q,
      id,
      ...(bloomType ? { type: bloomType } : {}),
      question: cleanQuestionLatexString(q.question),
      options: Array.isArray(q.options) ? q.options.map((o: any) => cleanQuestionLatexString(String(o ?? ''))) : ['', '', '', ''],
      correctAnswer: Number.isInteger(q.correctAnswer) ? q.correctAnswer : 0,
      explanation: cleanQuestionLatexString(q.explanation),
      index_id: i + 1,
    };
    if (!bloomType) delete out.type;
    // The right answer must point at an existing option.
    if (out.correctAnswer < 0 || out.correctAnswer >= out.options.length) out.correctAnswer = 0;
    if (typeof out.imageUrl !== 'string' || !out.imageUrl.trim()) delete out.imageUrl;
    return out;
  });
}

// True when the stored list is already in the standard shape (ids + index_id everywhere).
export const hasStrictQuestions = (questions: unknown, options?: { allowBloomType?: boolean }) => {
  const allowBloomType = options?.allowBloomType ?? true;
  if (!Array.isArray(questions)) return false;
  const list = questions;
  const ids = new Set<string>();
  return list.every((q: any, i) => {
    const ok = q && typeof q.id === 'string' && q.id && !/^q\d+$/.test(q.id) && !ids.has(q.id) && q.index_id === i + 1
      && q.id === q.id.trim() && typeof q.question === 'string' && Array.isArray(q.options) && q.options.every((option: unknown) => typeof option === 'string')
      && Number.isInteger(q.correctAnswer) && q.correctAnswer >= 0 && (q.options.length ? q.correctAnswer < q.options.length : q.correctAnswer === 0)
      && typeof q.explanation === 'string' && (q.imageUrl === undefined || (typeof q.imageUrl === 'string' && !!q.imageUrl.trim()))
      && (allowBloomType ? (q.type === undefined || isQuestionBloomType(q.type)) : q.type === undefined);
    if (ok) ids.add(q.id);
    return ok;
  });
};

// Editor copy of one stored question: every field present (blank image as ''), a real id. Missing options
// become 4 blanks, like a new question.
export const toDraftQuestion = (q: any) => {
  const bloomType = normalizeQuestionBloomType(q?.type);
  return {
    id: typeof q?.id === 'string' && q.id && !/^q\d+$/.test(q.id) ? q.id : questionId(),
    ...(bloomType ? { type: bloomType } : {}),
    question: cleanQuestionLatexString(q?.question),
    imageUrl: typeof q?.imageUrl === 'string' ? q.imageUrl : '',
    options: Array.isArray(q?.options) ? q.options.map((o: any) => cleanQuestionLatexString(String(o ?? ''))) : ['', '', '', ''],
    correctAnswer: Number.isInteger(q?.correctAnswer) ? q.correctAnswer : 0,
    explanation: cleanQuestionLatexString(q?.explanation),
  };
};

// One chapter's question set (one Aura_Practice / Aura_QuizBank row per chapter). Practice also has a
// time limit in minutes (0 = none); Quiz has none.
export type QuestionMode = 'Practice' | 'Quiz';
export const QUESTION_CHAPTER_FIELDS: Record<QuestionMode, string[]> = {
  Practice: ['chapter', 'timelimit', 'questions'],
  Quiz: ['chapter', 'questions'],
};

// What the editor shows for a chapter: always the time limit (Practice) and at least one question —
// a chapter with nothing yet starts with one blank question.
export const toDraftQuestionChapter = (mode: QuestionMode, chapter: string, timelimit: number | null, questions: any[]) => ({
  chapter,
  ...(mode === 'Practice' ? { timelimit: Number(timelimit) || 0 } : {}),
  questions: questions.length ? questions.map(toDraftQuestion) : [newQuestion()],
});

// The row update for a saved chapter: strict questions (untouched blank ones dropped) plus timelimit (Practice)
// or updated_at (Quiz). `empty` = nothing filled in, so a chapter without a row needn't create one.
export const toQuestionRowPatch = (mode: QuestionMode, draft: { timelimit?: unknown; questions?: unknown }) => {
  const questions = toStrictQuestions((Array.isArray(draft.questions) ? draft.questions : []).filter((q) => !isBlankQuestion(q)));
  const timelimit = Number(draft.timelimit) || 0;
  const patch: Record<string, unknown> = mode === 'Practice' ? { questions, timelimit } : { questions, updated_at: new Date().toISOString() };
  return { patch, empty: !questions.length && !timelimit };
};

// Keep correctAnswer on the same option when an option is added (value given) or removed at `index`.
// Removing the right option itself leaves the first option marked.
export const shiftCorrectAnswer = (correct: number, index: number, added: boolean) =>
  added ? (index <= correct ? correct + 1 : correct) : index < correct ? correct - 1 : index === correct ? 0 : correct;
