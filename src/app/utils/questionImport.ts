import { jsonrepair } from 'jsonrepair';
import {
  QUESTION_BLOOM_TYPES,
  type QuestionBloomType,
  normalizeQuestionBloomType,
  toStrictQuestions,
  toDraftQuestion,
} from '../../utils/questionSchema';

export interface ParsedQuestion {
  id: string;
  type?: QuestionBloomType;
  question: string;
  imageUrl: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
}

export interface QuestionImportOptions {
  allowBloomType?: boolean;
  chapterId?: string;
  chapterTitle?: string;
  unitId?: string;
  unitTitle?: string;
}

export interface NavigationQuestionImport<T> {
  importedQuestions: T[];
  importMode: 'append' | 'replace';
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const questionListKeys = ['questions', 'practiceQuestions', 'quizQuestions', 'mcqs', 'items', 'data', 'after', 'practice', 'quiz', 'contents', 'content'];
const stringValue = (...values: unknown[]): string | undefined =>
  values.find((value): value is string => typeof value === 'string' && !!value.trim())?.trim();
const normalizedTitle = (value: string | undefined) => value?.trim().toLocaleLowerCase();

interface ChapterQuestionBank {
  questions: unknown[];
  chapterId?: string;
  chapterTitle?: string;
  unitId?: string;
  unitTitle?: string;
}

function selectChapterQuestions(value: unknown, options?: QuestionImportOptions): unknown[] {
  const banks: ChapterQuestionBank[] = [];
  const collect = (entry: unknown, unit?: Record<string, unknown>): void => {
    if (Array.isArray(entry)) {
      entry.forEach(item => collect(item, unit));
      return;
    }
    if (!isRecord(entry)) throw new Error('Each imported chapter bank must be an object.');
    if (Array.isArray(entry.units)) {
      entry.units.forEach(item => collect(item));
    } else if (Array.isArray(entry.chapters)) {
      entry.chapters.forEach(item => collect(item, entry));
    } else {
      if (!Array.isArray(entry.questions)) throw new Error('Each imported chapter bank must have a questions array.');
      banks.push({
        questions: entry.questions,
        chapterId: stringValue(entry.chapterId, entry.chapter_id, entry.id),
        chapterTitle: stringValue(entry.chapter, entry.title),
        unitId: unit ? stringValue(unit.unitId, unit.unit_id, unit.id) : undefined,
        unitTitle: unit ? stringValue(unit.unit, unit.title) : undefined,
      });
    }
  };
  collect(value);
  if (banks.length === 1) return banks[0].questions;
  if (!banks.length) return [];
  // A subject export must never be flattened into the currently open chapter.
  // Prefer exact identities; use titles only where the export omits identities.
  const matches = banks.filter(bank => {
    if (options?.unitId && bank.unitId && options.unitId !== bank.unitId) return false;
    if (!bank.unitId && options?.unitTitle && bank.unitTitle &&
      normalizedTitle(options.unitTitle) !== normalizedTitle(bank.unitTitle)) return false;
    if (options?.chapterId && bank.chapterId) return options.chapterId === bank.chapterId;
    return !!options?.chapterTitle &&
      normalizedTitle(options.chapterTitle) === normalizedTitle(bank.chapterTitle);
  });
  if (matches.length !== 1) {
    throw new Error('JSON contains multiple chapters. Select the matching chapter or import only that chapter’s questions array.');
  }
  return matches[0].questions;
}

function questionArray(value: unknown, options?: QuestionImportOptions): unknown[] {
  if (isRecord(value) && typeof value.question === 'string') return [value];
  if (isRecord(value)) {
    const directArrayKeys = ['questions', 'practiceQuestions', 'quizQuestions', 'mcqs', 'items', 'data', 'after'].filter(
      key => Array.isArray(value[key]),
    );
    const hierarchyKeys = ['units', 'chapters'].filter(key => Array.isArray(value[key]));
    if (directArrayKeys.length + hierarchyKeys.length > 1) {
      throw new Error('Ambiguous JSON: multiple question lists or bank structures were supplied. Import one list at a time.');
    }
    if (directArrayKeys.length) return questionArray(value[directArrayKeys[0]], options);
    if (hierarchyKeys.length) return selectChapterQuestions(value, options);
    const nestedContainerKey = ['practice', 'quiz', 'contents', 'content', 'after', 'data'].find(
      key => isRecord(value[key]),
    );
    if (nestedContainerKey) return questionArray(value[nestedContainerKey], options);
    const invalidKey = ['questions', 'practiceQuestions', 'quizQuestions', 'mcqs', 'items', 'data', 'after'].find(
      key => key in value,
    );
    if (invalidKey) throw new Error(`${invalidKey} must be an array.`);
    return [];
  }
  if (!Array.isArray(value)) return [];
  const isBankList = value.length > 0 && value.every(entry =>
    isRecord(entry) && !('question' in entry) && ('questions' in entry || 'chapters' in entry),
  );
  return isBankList ? selectChapterQuestions(value, options) : value;
}

export function questionBankPath(
  params: { classId?: string; subjectId?: string; unitId?: string; chapterId?: string },
  mode: 'practice' | 'quiz',
): string {
  const { classId, subjectId, unitId, chapterId } = params;
  if (!subjectId || !unitId || !chapterId) throw new Error('A subject, unit, and chapter are required to import questions.');
  const prefix = classId ? `/classes/${encodeURIComponent(classId)}` : '';
  return `${prefix}/subjects/${encodeURIComponent(subjectId)}/${mode}/${encodeURIComponent(unitId)}/${encodeURIComponent(chapterId)}`;
}

export function readNavigationQuestionImport<T>(value: unknown): NavigationQuestionImport<T> | null {
  if (!isRecord(value) || !Array.isArray(value.importedQuestions) || value.importedQuestions.length === 0) {
    return null;
  }
  return {
    importedQuestions: value.importedQuestions as T[],
    importMode: value.importMode === 'replace' ? 'replace' : 'append',
  };
}

export function applyNavigationQuestionImport<T extends { id?: string }>(
  savedQuestions: T[],
  pending: NavigationQuestionImport<T> | null,
): T[] {
  if (!pending) return savedQuestions;
  return pending.importMode === 'replace'
    ? pending.importedQuestions
    : [...savedQuestions, ...pending.importedQuestions];
}

export function validateQuestionImport(value: unknown, path = 'Questions', options?: { allowBloomType?: boolean }): asserts value is any[] {
  if (!Array.isArray(value)) throw new Error(`${path} must be an array.`);
  const seen = new Set<string>();
  const allowBloomType = options?.allowBloomType ?? true;
  value.forEach((question, position) => {
    const label = `${path}[${position + 1}]`;
    if (!question || typeof question !== 'object' || Array.isArray(question) || typeof question.question !== 'string') throw new Error(`${label} must be a question object with question text.`);
    if (!Array.isArray(question.options) || question.options.length < 2 || question.options.length > 4 || question.options.some((option: unknown) => typeof option !== 'string')) throw new Error(`${label}.options must contain 2–4 strings.`);
    if (!Number.isInteger(question.correctAnswer) || question.correctAnswer < 0 || question.correctAnswer >= question.options.length) throw new Error(`${label}.correctAnswer must be a valid zero-based option index.`);
    for (const key of ['imageUrl', 'explanation']) if (question[key] !== undefined && typeof question[key] !== 'string') throw new Error(`${label}.${key} must be a string.`);
    if (allowBloomType && question.type !== undefined) {
      if (typeof question.type !== 'string') throw new Error(`${label}.type must be a string.`);
      if (question.type.trim() && !normalizeQuestionBloomType(question.type)) {
        throw new Error(`${label}.type must be one of ${QUESTION_BLOOM_TYPES.join(', ')}.`);
      }
    }
    if (question.id !== undefined) {
      if (typeof question.id !== 'string' || !question.id.trim() || seen.has(question.id)) throw new Error(`${label}.id must be a unique non-empty string.`);
      seen.add(question.id);
    }
  });
}

export function parseQuestionsJson(text: string, options?: QuestionImportOptions): ParsedQuestion[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.trim());
  } catch {
    try {
      parsed = JSON.parse(jsonrepair(text.trim()));
    } catch {
      throw new Error('Invalid JSON — check for missing brackets, quotes, or commas.');
    }
  }
  const seenImportIds = new Set<string>();
  const arr = questionArray(parsed, options).map(question => {
    if (!isRecord(question)) return question;
    // Optional blank values can be null in editor exports and AI responses.
    // Required fields, especially answer keys, must still pass strict validation.
    const copy = { ...question };
    for (const key of ['imageUrl', 'explanation', 'type']) {
      if (copy[key] === null) delete copy[key];
    }
    if (copy.type === undefined) {
      const bloomAlias =
        copy.bloom ??
        copy.bloomType ??
        copy.bloom_level ??
        copy.bloomLevel ??
        copy.cognitiveLevel ??
        copy.cognitive_level;
      if (typeof bloomAlias === 'string' && bloomAlias.trim()) {
        copy.type = bloomAlias.trim();
      }
    }
    if (Array.isArray(copy.options) && copy.options.every(opt => typeof opt === 'string')) {
      const trimmedOpts = [...copy.options];
      while (trimmedOpts.length > 2 && !String(trimmedOpts[trimmedOpts.length - 1] ?? '').trim()) {
        trimmedOpts.pop();
      }
      if (
        trimmedOpts.length >= 2 &&
        typeof copy.correctAnswer === 'number' &&
        copy.correctAnswer < trimmedOpts.length
      ) {
        copy.options = trimmedOpts;
      }
    }
    if (copy.id !== undefined) {
      const trimmedId = typeof copy.id === 'string' ? copy.id.trim() : '';
      if (!trimmedId || /^q\d+$/i.test(trimmedId) || seenImportIds.has(trimmedId)) {
        delete copy.id;
      } else {
        copy.id = trimmedId;
        seenImportIds.add(trimmedId);
      }
    }
    return copy;
  });
  if (arr.length === 0) throw new Error('No questions found in JSON.');
  validateQuestionImport(arr, 'Questions', options);
  return toStrictQuestions(arr, options).map(toDraftQuestion);
}

export function triggerJsonDownload(questions: ParsedQuestion[], filename: string) {
  const blob = new Blob([JSON.stringify(questions, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
