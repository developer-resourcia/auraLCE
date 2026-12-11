import { normalizeStepwiseKeys } from './stepwiseSchema';
import { normalizeResourceCheckpoints } from './resourceCheckpointSchema';
import { normalizeResourceMcqs } from './resourceMcqSchema';

type ResourceObject = Record<string, any>;
export type ResourceFormat = 'legacy' | 'stepwise' | 'concept-mapping';

const object = (value: unknown): value is ResourceObject => !!value && typeof value === 'object' && !Array.isArray(value);
const resourceId = () => `res_${crypto.randomUUID()}`;

export const RESOURCE_SYSTEM_FIELDS = ['id', 'index_id'] as const;
export const newLegacyQuestion = (multipleChoice = false) => ({
  id: resourceId(), question: '', ...(multipleChoice ? { options: { a: '', b: '', c: '', d: '' } } : {}), answer: '',
});
const newNumericQuestion = () => ({ id: resourceId(), question: '', options: ['', '', '', ''], correctAnswer: 0 });
export const newLegacyTerm = () => ({ id: resourceId(), word: '', definition: '' });
export const newLegacyStep = () => ({ id: resourceId(), topic_heading: '', bullet_points: [] });

export function legacyBlankEntry(name: string, path: readonly (string | number)[]): ResourceObject | null {
  if (name === 'step_by_step_understanding') return newLegacyStep();
  if (name === 'terms' || name === 'key_words') return newLegacyTerm();
  if (name === 'mcqs' || name === 'multiple_choice') return newNumericQuestion();
  if (name === 'true_or_false' || name === 'open_ended') return newLegacyQuestion();
  if (name === 'questions') return path.includes('fill_in_the_blank') ? newLegacyQuestion() : newNumericQuestion();
  return null;
}

const exercise = () => ({ true_or_false: [], multiple_choice: [], fill_in_the_blank: { word_bank: [], questions: [] }, open_ended: [] });

export function resourceFormat(value: unknown): ResourceFormat | null {
  if (!object(value) || !Array.isArray(value.step_by_step_understanding)) return null;
  const topics = value.step_by_step_understanding;
  if (topics.some(topic => object(topic) && (Array.isArray(topic.example)
    || (object(topic.example) && Array.isArray(topic.example.steps))))) return 'stepwise';
  const concept = (entry: any) => object(entry) && (object(entry.concept_map) || (object(entry.rule) && Array.isArray(entry.rule.pattern_slots?.slots) && Array.isArray(entry.rule.mapped_examples))
    || (object(entry.guided_practice) && !Array.isArray(entry.guided_practice)));
  if (topics.some(topic => concept(topic) || (Array.isArray(topic?.bullet_points) && topic.bullet_points.some(concept)))) return 'concept-mapping';
  return 'overview' in value && 'exercise' in value ? 'legacy' : null;
}

export function omitLegacyExplanationPoints(value: unknown): any {
  if (resourceFormat(value) !== 'legacy') return value;
  const omit = (entry: any): any => Array.isArray(entry) ? entry.map(omit)
    : object(entry) ? Object.fromEntries(Object.entries(entry).filter(([key]) => !/^explanation_?points$/i.test(key)).map(([key, nested]) => [key, omit(nested)])) : entry;
  return omit(value);
}

export const newResourceBox = () => ({ id: resourceId(), data: '', parent_id: null });
export const newResourceRow = () => ({ id: resourceId(), row_index: 1, row: [newResourceBox()] });
export const newWorkedStep = () => ({ id: resourceId(), step_number: 1, title: '', value: { type: 'text', content: [] }, understand_this: '', follow_this: [], know_this: [], remember_this: [] });
export const newResourceExample = () => ({ id: resourceId(), problem: { format: 'text', content: '' }, summary: { intro: '', summary_points: [] }, final_answer: '', steps: [] });

export function resourceBlankEntry(format: ResourceFormat, name: string, path: readonly (string | number)[]): ResourceObject | null {
  if (name === 'step_by_step_understanding') return format === 'stepwise'
    ? { ...newLegacyStep(), explanation_points: [], example: [], guided_practice: [] }
    : format === 'concept-mapping' ? { ...newLegacyStep(), explanation_points: [], concept_map: { pills: [], summary: '', examples: [] }, guided_practice: { question: '', sentence: '', comment: '', steps: [], final_answer: '' } } : newLegacyStep();
  if (name === 'terms' || name === 'key_words') return newLegacyTerm();
  if (/^(mcqs|multiple_choice|check_your_understanding)$/.test(name)) return newNumericQuestion();
  if (/^(true_or_false|open_ended)$/.test(name)) return newLegacyQuestion();
  if (name === 'questions') return path.includes('fill_in_the_blank') ? newLegacyQuestion() : newNumericQuestion();
  if (format === 'stepwise') {
    if (name === 'example') return newResourceExample();
    if (name === 'steps') return path.includes('guided_practice')
      ? { id: resourceId(), step_number: 1, title: '', explanation: '', user_interaction: { question: '', options: ['', '', '', ''], correctAnswer: 0 }, result: { highlighted_target: '', comment: '' }, check_your_understanding: [] } : newWorkedStep();
    if (name === 'guided_practice') return { id: resourceId(), practice_id: resourceId(), problem: { format: 'text', content: '' }, comment: '', steps: [], final_answer: '' };
    if (name === 'content' && path[path.length - 2] === 'value') return newResourceRow();
    if (name === 'row') return newResourceBox();
    if (name === 'follow_this') return { id: resourceId(), exp_index: 1, text: '' };
    if (name === 'parent_id') return { id: '', exp_index: 1 };
  }
  if (format === 'concept-mapping') {
    if (name === 'examples' || name === 'mapped_examples') return { id: resourceId(), sentence: '', syntax: '', explanation: '', mapping: {} };
    if (name === 'pillItems' || name === 'pills') return { id: resourceId(), name: '', explanation: '' };
    if (name === 'steps') return { id: resourceId(), step_number: 1, title: '', explanation: '', user_interaction: { question: '', options: ['', '', '', ''], correctAnswer: 0 }, result: { highlighted_sentence: '', comment: '' }, check_your_understanding: [] };
  }
  return null;
}

const conceptMapping = (root: any, path: (string | number)[]) => {
  for (let length = path.length; length > 0; length--) {
    const owner = path.slice(0, length).reduce((node: any, key) => node?.[key], root);
    const names = owner?.pattern_slots?.slots ?? owner?.pills;
    if (Array.isArray(names)) return Object.fromEntries(names.map(name => typeof name === 'string' ? name : name?.name).filter(name => typeof name === 'string' && name.trim()).map(name => [name, { value: '', description: '', explanation: '', emphasis: '' }]));
  }
  return {};
};

export function resourceEntryForInsert(content: unknown, path: (string | number)[], supplied: any): any {
  const format = resourceFormat(content);
  if (!format || supplied === undefined) return supplied;
  const name = String(path[path.length - 1]);
  const blank = resourceBlankEntry(format, name, path);
  if (!blank) return supplied;
  const list = path.reduce((node: any, key) => node?.[key], content);
  if (name === 'follow_this' && Array.isArray(list) && list.length && list.every(entry => typeof entry === 'string')) return typeof supplied === 'string' ? supplied : '';
  const typed = object(supplied) ? Object.fromEntries(Object.entries(supplied).filter(([key, entry]) =>
    !['id', 'index_id', 'step_number', 'row_index', 'practice_id', 'exp_index'].includes(key)
    && (typeof entry === 'string' ? entry !== '' : Array.isArray(entry) ? entry.length > 0 : entry != null))) : {};
  const next = { ...blank, ...typed };
  if (format === 'concept-mapping' && (name === 'examples' || name === 'mapped_examples')) next.mapping = { ...conceptMapping(content, path), ...(object(next.mapping) ? next.mapping : {}) };
  if (name === 'parent_id' && object(supplied)) return supplied;
  if (name === 'follow_this') next.exp_index = Math.max(0, ...(Array.isArray(list) ? list.map(entry => Number(entry?.exp_index) || 0) : [])) + 1;
  return next;
}

export const newResourceContent = (format: ResourceFormat) => toDraftResource({
  title: '', overview: { text: [] }, objectives: { text: [] },
  introduction: { text: [] }, key_words: { terms: [] },
  step_by_step_understanding: [resourceBlankEntry(format, 'step_by_step_understanding', [])],
  exercise: exercise(), assignment: exercise(), assessment: [],
});

/**
 * Clean starter shell for Base Knowledge generation: keeps `step_by_step_understanding`,
 * `exercise`, and `assignment` empty (`[]`) with zero pre-minted topic IDs so Base Knowledge
 * saves cleanly before a Cartridge is chosen.
 */
export const newBaseKnowledgeResourceShell = (title = '') => ({
  title,
  overview: { text: [] as string[], mcqs: [] as any[] },
  objectives: { text: [] as string[], mcqs: [] as any[] },
  introduction: { text: [] as string[], mcqs: [] as any[] },
  key_words: { terms: [] as any[], mcqs: [] as any[] },
  step_by_step_understanding: [] as any[],
  exercise: exercise(),
  assignment: exercise(),
  assessment: [] as string[],
});

export function spliceResourceOptions<T>(root: T, path: (string | number)[], index: number, value?: any): T | undefined {
  if (path[path.length - 1] !== 'options') return undefined;
  const next: any = structuredClone(root);
  const question = path.slice(0, -1).reduce((node: any, key) => node?.[key], next);
  if (!object(question) || (!object(question.options) && !Array.isArray(question.options))) return undefined;
  const arrayOptions = Array.isArray(question.options);
  const entries = Object.entries(question.options);
  const answerKey = Object.keys(question).find(key => /^(correct_?)?answer(_key)?$/i.test(key));
  const answer = answerKey ? question[answerKey] : undefined;
  const answerText = String(answer ?? '');
  const answerIndex = entries.findIndex(([key, entry], position) => arrayOptions
    ? (typeof answer === 'number' ? answer === position : answerText.toUpperCase() === String.fromCharCode(65 + position) || answerText === entry)
    : answerText.toLowerCase() === key.toLowerCase() || (answerText.trim() !== '' && answerText === entry));
  const lower = entries.length === 0 || entries.every(([key]) => key === key.toLowerCase());
  const oldAnswerKey = answerIndex >= 0 ? entries[answerIndex][0] : '';
  if (value === undefined) entries.splice(index, 1);
  else entries.splice(index, 0, ['', typeof value === 'string' ? value : '']);
  const selectedIndex = answerIndex < 0 ? -1 : value === undefined
    ? answerIndex === index ? -1 : answerIndex > index ? answerIndex - 1 : answerIndex
    : answerIndex >= index ? answerIndex + 1 : answerIndex;
  question.options = arrayOptions ? entries.map(([, entry]) => entry)
    : Object.fromEntries(entries.map(([, entry], position) => [String.fromCharCode((lower ? 97 : 65) + position), entry]));
  if (answerKey && answerIndex >= 0) {
    const keyed = arrayOptions ? /^[a-z]$/i.test(answerText) || typeof answer === 'number' : answerText.toLowerCase() === oldAnswerKey.toLowerCase();
    question[answerKey] = selectedIndex < 0 ? (answerKey === 'correctAnswer' ? 0 : '') : keyed
      ? typeof answer === 'number' ? selectedIndex : String.fromCharCode((answerText === answerText.toLowerCase() ? 97 : 65) + selectedIndex)
      : entries[selectedIndex][1];
  }
  return next;
}

export function toDraftResource(value: unknown): any {
  if (typeof value === 'string') {
    try { return toDraftResource(JSON.parse(value)); } catch { return value; }
  }
  const canonical = normalizeResourceMcqs(normalizeResourceCheckpoints(omitLegacyExplanationPoints(normalizeStepwiseKeys(value))));
  const format = resourceFormat(canonical);
  if (!format) return canonical;
  const next = { ...canonical };
  for (const key of ['overview', 'objectives', 'introduction']) {
    const section = next[key];
    if (section != null && !object(section) && !Array.isArray(section) && typeof section !== 'string') continue;
    next[key] = object(section) ? { text: [], ...section }
      : { text: Array.isArray(section) ? section : typeof section === 'string' ? [section] : [] };
  }
  if (next.key_words == null || object(next.key_words) || Array.isArray(next.key_words)) {
    next.key_words = object(next.key_words) ? { terms: [], ...next.key_words }
      : { terms: Array.isArray(next.key_words) ? next.key_words : [] };
  }
  for (const key of ['exercise', 'assignment']) {
    if (next[key] != null && !object(next[key])) continue;
    const section = object(next[key]) ? next[key] : {};
    next[key] = { ...exercise(), ...section, fill_in_the_blank: section.fill_in_the_blank != null && !object(section.fill_in_the_blank)
      ? section.fill_in_the_blank : { word_bank: [], questions: [], ...(object(section.fill_in_the_blank) ? section.fill_in_the_blank : {}) } };
  }
  next.assessment ??= [];
  const walk = (current: any, path: (string | number)[]): any => {
    if (Array.isArray(current)) {
      if (path[path.length - 1] === 'parent_id') return structuredClone(current);
      const seen = new Set<string>();
      return current.map((entry, index) => {
        if (!object(entry)) return entry;
        let id = typeof entry.id === 'string' ? entry.id : '';
        if (!id || seen.has(id)) id = resourceId();
        seen.add(id);
        const name = String(path[path.length - 1]);
        const blank = name === 'content' && !('row' in entry) ? null : resourceBlankEntry(format, name, path);
        const defaults = blank ? { ...blank } : {};
        if (format === 'concept-mapping' && name === 'step_by_step_understanding' && ('rule' in entry || 'bullet_points' in entry)) delete defaults.concept_map;
        if (format === 'concept-mapping' && name === 'step_by_step_understanding' && !('guided_practice' in entry)) delete defaults.guided_practice;
        return { ...walk({ ...defaults, ...entry }, [...path, index]), id, index_id: index + 1 };
      });
    }
    if (!object(current)) return current;
    if (format === 'concept-mapping' && path[path.length - 1] === 'mapping') current = { ...conceptMapping(next, path), ...current };
    return Object.fromEntries(Object.entries(current).map(([key, entry]) => [key, walk(entry, [...path, key])]));
  };
  return walk(next, []);
}

export function toStrictResource(value: unknown): any {
  let parsed = value;
  const stringStorage = typeof value === 'string';
  if (stringStorage) {
    const trimmed = value.trim();
    if (!/^[\[{]/.test(trimmed)) return value;
    try { parsed = JSON.parse(trimmed); } catch { throw new Error('Resource content is invalid JSON. Fix it before saving.'); }
  }
  const canonical = normalizeResourceMcqs(normalizeResourceCheckpoints(omitLegacyExplanationPoints(normalizeStepwiseKeys(parsed, true)), true));
  if (object(canonical) && 'step_by_step_understanding' in canonical && !Array.isArray(canonical.step_by_step_understanding)) throw new Error('Resource step_by_step_understanding must be a list.');
  const format = resourceFormat(canonical);
  if (!format) return stringStorage ? JSON.stringify(canonical) : canonical;
  for (const key of ['overview', 'objectives', 'introduction']) {
    const section = canonical[key];
    if (section != null && !object(section) && !Array.isArray(section) && typeof section !== 'string') throw new Error(`Resource ${key} must be text, a list or an object.`);
  }
  if (canonical.key_words != null && !object(canonical.key_words) && !Array.isArray(canonical.key_words)) throw new Error('Resource key_words must be a list or an object.');
  for (const key of ['exercise', 'assignment']) {
    if (canonical[key] != null && !object(canonical[key])) throw new Error(`Resource ${key} must be an object.`);
    if (canonical[key]?.fill_in_the_blank != null && !object(canonical[key].fill_in_the_blank)) throw new Error(`Resource ${key}.fill_in_the_blank must be an object.`);
  }
  const check = (current: any, path: string[]) => {
    if (!current || typeof current !== 'object') return;
    if (Array.isArray(current)) { current.forEach((entry, index) => check(entry, [...path, String(index)])); return; }
    for (const [key, entry] of Object.entries(current)) {
      if ((/^(true_or_false|multiple_choice|open_ended|terms|mcqs|questions|step_by_step_understanding|steps|word_bank)$/.test(key) || (key === 'row' && 'row_index' in current))
        && entry != null && !Array.isArray(entry)) throw new Error(`Resource ${[...path, key].join('.')} must be a list.`);
      check(entry, [...path, key]);
    }
  };
  check(canonical, []);
  const draft = toDraftResource(canonical);
  const refresh = (current: any, path: string[] = []): any => {
    if (Array.isArray(current)) {
      if (path[path.length - 1] === 'parent_id') return current;
      return current.map((entry, index) => {
        if (!object(entry)) return entry;
        const next = refresh(entry, path);
        if ('row_index' in next && Array.isArray(next.row)) next.row_index = index + 1;
        if ('step_number' in next) next.step_number = index + 1;
        return { ...next, index_id: index + 1 };
      });
    }
    return object(current) ? Object.fromEntries(Object.entries(current).map(([key, entry]) => [key, refresh(entry, [...path, key])])) : current;
  };
  const result = refresh(draft);
  return stringStorage ? JSON.stringify(result) : result;
}

export function toStrictLegacyResource(value: ResourceObject): ResourceObject {
  return toStrictResource(value);
}
