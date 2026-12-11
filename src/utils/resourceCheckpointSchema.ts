const object = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);
const equal = (left: any, right: any): boolean => {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right)) return left.length === right.length && left.every((entry, index) => equal(entry, right[index]));
  if (object(left) && object(right)) {
    const keys = Object.keys(left);
    return keys.length === Object.keys(right).length && keys.every(key => Object.hasOwn(right, key) && equal(left[key], right[key]));
  }
  return false;
};

export const RESOURCE_CHECKPOINT_GENERATION_RULE = 'RESOURCE SECTION CHECKPOINTS: Use mcqs, never questions, as the list key directly inside overview, objectives, introduction, key_words and step_by_step_understanding topics. Do not add empty checkpoint lists where no checkpoint is needed. This rule does not rename any fields in exercise, assignment, worked examples or guided_practice. Preserve question item fields, including the singular question text field.';

export function normalizeCheckpointOwner(value: any, path = 'section', rejectConflicts = false): any {
  if (!object(value)) return value;
  const unexpected = Object.keys(value).find(key => /^(mcqs|questions|question)$/i.test(key) && !['mcqs', 'questions'].includes(key));
  if (unexpected && rejectConflicts) throw new Error(`Resource ${path}.${unexpected}: unsupported checkpoint key. Review it before saving; the canonical list key is mcqs.`);
  for (const key of ['mcqs', 'questions']) {
    if (!Object.hasOwn(value, key)) continue;
    if (!Array.isArray(value[key]) || value[key].some((entry: any) => !object(entry))) {
      if (rejectConflicts) throw new Error(`Resource ${path}.${key} must be a list of question objects.`);
      return value;
    }
  }
  if (!Object.hasOwn(value, 'questions')) return value;
  let questions = value.questions;
  if (Object.hasOwn(value, 'mcqs')) {
    if (value.mcqs.length && questions.length && !equal(value.mcqs, questions)) {
      if (rejectConflicts) throw new Error(`Resource ${path}: mcqs and questions contain different populated checkpoint lists. Review both before saving.`);
      return value;
    }
    questions = value.mcqs.length ? value.mcqs : questions;
  }
  const next: Record<string, any> = { ...value, mcqs: questions };
  delete next.questions;
  return next;
}

export function normalizeResourceCheckpoints<T>(value: T, rejectConflicts = false): T {
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      const next = normalizeResourceCheckpoints(parsed, rejectConflicts);
      return (equal(parsed, next) ? value : JSON.stringify(next)) as T;
    } catch (error) { if (error instanceof SyntaxError) return value; throw error; }
  }
  if (!object(value)) return value;
  const next = { ...value };
  for (const key of ['overview', 'objectives', 'introduction', 'key_words']) {
    if (Object.hasOwn(next, key)) next[key] = normalizeCheckpointOwner(next[key], key, rejectConflicts);
  }
  if (Array.isArray(next.step_by_step_understanding)) next.step_by_step_understanding = next.step_by_step_understanding.map((topic: any, index: number) => {
    if (rejectConflicts && !object(topic)) throw new Error(`Resource step_by_step_understanding.${index} must be a topic object.`);
    return normalizeCheckpointOwner(topic, `step_by_step_understanding.${index}`, rejectConflicts);
  });
  return next as T;
}

export function checkpointQuestions(value: unknown): any[] {
  const normalized = normalizeCheckpointOwner(value);
  if (!object(normalized)) return [];
  return [...(Array.isArray(normalized.mcqs) ? normalized.mcqs : []), ...(Array.isArray(normalized.questions) ? normalized.questions : [])];
}
