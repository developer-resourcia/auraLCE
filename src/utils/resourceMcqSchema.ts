type Path = (string | number)[];
const object = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);
export const isResourceMcqPath = (path: Path) => path.at(-1) === 'user_interaction'
  || ['mcqs', 'multiple_choice', 'check_your_understanding'].includes(String(path.at(-2)))
  || (path.at(-2) === 'questions' && !path.includes('fill_in_the_blank'));

export function normalizeResourceMcqs(value: unknown, legacyDisplay = false, allowBlankAnswer = true): any {
  const walk = (entry: any, path: Path): any => {
    const listName = String(path.at(-1));
    const mcqList = ['mcqs', 'multiple_choice', 'check_your_understanding'].includes(listName)
      || (listName === 'questions' && !path.includes('fill_in_the_blank'));
    if (mcqList && (!Array.isArray(entry) || entry.some(child => !object(child)))) throw new Error(`Resource MCQ ${path.join('.')}: Expected a list of question objects.`);
    if (Array.isArray(entry)) return entry.map((child, index) => walk(child, [...path, index]));
    if (!object(entry)) return entry;
    const next = Object.fromEntries(Object.entries(entry).map(([key, child]) => [key, walk(child, [...path, key])]));
    if (!isResourceMcqPath(path)) return next;
    const fail = (message: string): never => { throw new Error(`Resource MCQ ${path.join('.')}: ${message}`); };
    let options: string[];
    let correctAnswer: number;
    if (object(next.options)) {
      const keys = Object.keys(next.options).sort((left, right) => left.toLowerCase().localeCompare(right.toLowerCase()));
      if (keys.some((key, index) => key.toLowerCase() !== String.fromCharCode(97 + index)) || keys.length > 4) fail('Option keys must be contiguous A–D without duplicate casing.');
      if (keys.some(key => typeof next.options[key] !== 'string')) fail('Options must be strings.');
      options = keys.map(key => next.options[key]);
      if (typeof next.answer !== 'string') fail('A keyed question needs a letter answer.');
      if (next.answer === '' && !allowBlankAnswer) fail('Generated MCQs need an explicit answer.');
      correctAnswer = next.answer === '' ? 0 : keys.findIndex(key => key.toLowerCase() === next.answer.toLowerCase());
      if (correctAnswer < 0) fail('Answer does not match an option key.');
      if ('correctAnswer' in next && next.correctAnswer !== correctAnswer) fail('Conflicting answer fields.');
    } else if (Array.isArray(next.options)) {
      options = next.options;
      if (options.some(option => typeof option !== 'string') || options.length > 4) fail('Options must be a string array with at most four entries.');
      correctAnswer = next.correctAnswer;
      if ('answer' in next) fail('Array questions use correctAnswer, not answer.');
    } else return fail('Options must be a letter-keyed object or string array.');
    if (!Number.isInteger(correctAnswer) || correctAnswer < 0 || correctAnswer >= Math.max(1, options.length)) fail('correctAnswer must be a zero-based option position.');
    delete next.answer;
    delete next.correctAnswer;
    next.options = options;
    next.correctAnswer = correctAnswer;
    if (legacyDisplay) {
      delete next.correctAnswer;
      next.options = Object.fromEntries(options.map((option, index) => [String.fromCharCode(97 + index), option]));
      next.answer = options.length ? String.fromCharCode(97 + correctAnswer) : '';
    }
    return next;
  };
  return walk(value, []);
}
export const resourceForCartridge = (value: unknown) => normalizeResourceMcqs(value, true);

export function resourceCorrectOptionIndex(question: Record<string, any>, options: readonly [string, string][]) {
  if ('correctAnswer' in question) {
    const index = question.correctAnswer;
    return Array.isArray(question.options) && Number.isInteger(index) && index >= 0 && index < options.length ? index : -1;
  }
  const raw = question.answer ?? question.correct_answer ?? question.answer_key;
  if (typeof raw === 'number' && Array.isArray(question.options)) return Number.isInteger(raw) && raw >= 0 && raw < options.length ? raw : -1;
  const answer = String(raw ?? '').trim().toLowerCase();
  if (!answer) return -1;
  const keyed = options.findIndex(([key]) => key.toLowerCase() === answer);
  return keyed >= 0 ? keyed : options.findIndex(([, value]) => value.trim().toLowerCase() === answer);
}
