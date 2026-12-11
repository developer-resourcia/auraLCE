import { z } from 'zod';
import { QUESTION_BLOOM_TYPES, normalizeQuestionBloomType, toStrictQuestions } from './questionSchema';
import { toStrictLesson } from './lessonSchema';
import { toStrictPresentation } from './presentSchema';
import { toStrictResource, resourceFormat } from './resourceSchema';
import { normalizeStepwiseKeys } from './stepwiseSchema';
import { normalizeResourceCheckpoints } from './resourceCheckpointSchema';
import { withIndexIds } from './outlineIndex';
import { normalizeResourceMcqs } from './resourceMcqSchema';

export type EngineStage = 'Outline' | 'Practice' | 'Quiz' | 'Present' | 'Lesson' | 'Resource';
export type EngineValidationPhase = 'input' | 'ai' | 'draft' | 'stored';

const text = z.string();
const strings = z.array(text);
const object = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);
const identity = z.string().min(1).refine(value => value === value.trim(), 'Identity must not contain surrounding whitespace');
const positive = z.number().int().positive();

function fields(shape: Record<string, z.ZodType>, phase: EngineValidationPhase) {
  return z.looseObject(Object.fromEntries(Object.entries(shape).map(([key, schema]) => [key, phase === 'stored' || phase === 'ai' ? schema : schema.optional()])));
}

function item(shape: Record<string, z.ZodType>, phase: EngineValidationPhase) {
  return fields(shape, phase).extend({ id: phase === 'stored' ? identity : identity.optional(), index_id: phase === 'stored' ? positive : positive.optional() });
}

function list(schema: z.ZodType, phase: EngineValidationPhase, numbered = true) {
  return z.array(schema).superRefine((entries, context) => {
    const seen = new Set<string>();
    entries.forEach((entry: any, index) => {
      if (entry?.id) {
        if (seen.has(entry.id)) context.addIssue({ code: 'custom', path: [index, 'id'], message: 'Duplicate identity in this list' });
        seen.add(entry.id);
      }
      if (phase === 'stored' && numbered && entry?.index_id !== index + 1) context.addIssue({ code: 'custom', path: [index, 'index_id'], message: `Expected list position ${index + 1}` });
    });
  });
}

function question(phase: EngineValidationPhase, requireBloomType = false) {
  const bloomTypeSchema = z.enum(QUESTION_BLOOM_TYPES);
  return item({ question: text, options: z.array(text), correctAnswer: z.number().int().nonnegative(), explanation: text }, phase)
    .extend({
      imageUrl: text.optional(),
      ...(requireBloomType
        ? { type: phase === 'ai' ? bloomTypeSchema : bloomTypeSchema.optional() }
        : {}),
    }).superRefine((value: any, context) => {
      if (!requireBloomType && phase === 'stored' && value.type !== undefined) context.addIssue({ code: 'custom', path: ['type'], message: 'Bloom’s Taxonomy type is only allowed on Practice and Quiz questions' });
      if (value.options && value.correctAnswer !== undefined && value.correctAnswer >= Math.max(1, value.options.length)) context.addIssue({ code: 'custom', path: ['correctAnswer'], message: 'Answer must point to an existing option (zero-based)' });
      if (phase === 'ai' && (!value.question?.trim() || value.options.length < 2 || value.options.length > 4 || value.options.some((option: string) => !option.trim()))) context.addIssue({ code: 'custom', message: 'Generated questions need text and 2–4 non-empty options' });
    });
}

function annotations(phase: EngineValidationPhase) {
  return list(item({ title: text, position: text, comment: text }, phase), phase);
}

function media(phase: EngineValidationPhase) {
  return item({ title: text, reference: text, fileUrl: text, url: text }, phase).extend({ r2Url: text.optional() });
}

function image(phase: EngineValidationPhase, lesson = false) {
  return media(phase).extend({
    gridLayout: phase === 'stored' || phase === 'ai' ? z.enum(['landscape', 'portrait']) : z.enum(['landscape', 'portrait']).optional(),
    gridReference: text.optional(), annotations: phase === 'stored' || phase === 'ai' ? annotations(phase) : annotations(phase).optional(),
    ...(lesson ? { questions: phase === 'stored' || phase === 'ai' ? list(question(phase), phase) : list(question(phase), phase).optional() } : {}),
  }).superRefine((value: any, context) => {
    const portrait = value.gridLayout === 'portrait';
    const cols = portrait ? 28 : 40, rows = portrait ? 40 : 28;
    if (phase === 'stored' && value.gridReference !== `Col ${cols} × Row ${rows}`) context.addIssue({ code: 'custom', path: ['gridReference'], message: 'Grid reference must match the selected layout' });
    value.annotations?.forEach((annotation: any, index: number) => {
      if (!annotation.position) return;
      const match = /^Col\s+(\d+)\s*[×x]\s*Row\s+(\d+)$/i.exec(annotation.position);
      if (!match || +match[1] < 1 || +match[1] > cols || +match[2] < 1 || +match[2] > rows) context.addIssue({ code: 'custom', path: ['annotations', index, 'position'], message: `Use Col 1–${cols} × Row 1–${rows}` });
    });
  });
}

function material(stage: 'Present' | 'Lesson', phase: EngineValidationPhase) {
  const questions = list(question(phase), phase);
  return fields(stage === 'Present' ? {
    notes: list(item({ title: text, points: strings }, phase), phase),
    images: list(image(phase), phase), videos: list(media(phase), phase), embeds: list(media(phase), phase), practiceQuestions: questions,
  } : {
    videos: list(media(phase).extend({ transcript: phase === 'stored' || phase === 'ai' ? text : text.optional(), questions: phase === 'stored' || phase === 'ai' ? questions : questions.optional() }), phase),
    read: list(image(phase, true), phase), embed: list(media(phase), phase), practiceQuestions: questions,
  }, phase).superRefine((value: any, context) => {
    for (const key of ['questions', 'mcqs', 'objectives', 'segments']) if (key in value) context.addIssue({ code: 'custom', path: [key], message: key === 'objectives' || key === 'segments' ? 'Source segments belong to Outline, not presentation/lesson material' : 'Use practiceQuestions or a Lesson video/read questions list' });
    if (stage === 'Present') for (const key of ['images', 'videos', 'embeds']) value[key]?.forEach((entry: any, index: number) => {
      if ('questions' in entry || 'mcqs' in entry) context.addIssue({ code: 'custom', path: [key, index], message: 'Present checkpoints belong in practiceQuestions' });
    });
  });
}

const PHYSICAL_OBJECTIVE_RE = /\b(dissect|observe\s+with\s+a?\s*microscope|use\s+a\s+microscope|conduct\s+an?\s+experiment|perform\s+an?\s+experiment|physically\s+measure|measure\s+with\s+a|in\s+the\s+lab(?:oratory)?|using\s+lab\s+equipment|collect\s+physical\s+samples|build\s+a\s+physical\s+model|hands-on\s+experiment)\b/i;

function outline(phase: EngineValidationPhase) {
  const images = z.union([strings, z.looseObject({ content: strings.optional(), question: strings.optional() })]);
  const header = z.looseObject({
    id: text.optional(), index_id: positive.optional(), title: text.optional(), content: text.optional(), comment: text.nullable().optional(), images: images.optional(),
    coordinates: z.looseObject({ text: text.optional(), level: z.number().nullable().optional(), fileId: text, position: z.number().int().nonnegative() }).optional(),
  }).superRefine((value, context) => {
    if (phase === 'ai' && !value.id?.trim() && !value.coordinates?.fileId.trim()) context.addIssue({ code: 'custom', path: ['id'], message: 'Generated source headers need an existing source reference' });
  });
  const segment = item({ title: text, content: text, comment: text, images }, phase);
  const topic = item({}, phase).extend({ title: text.optional(), topic: text.optional(), segments: list(segment, phase).optional(), data: list(header, phase).optional(), headings: list(header, phase).optional(), headers: list(header, phase).optional() });
  const chapter = item({ description: text, objectives: strings, prerequisites: strings, topics: list(topic, phase) }, phase)
    .extend({ chapter: text.optional(), title: text.optional() })
    .superRefine((value: any, context) => {
      if (phase !== 'ai') return;
      if (!value.description?.trim()) {
        context.addIssue({ code: 'custom', path: ['description'], message: 'Generated chapters need a 2–3 sentence conceptual description' });
      }
      if (!Array.isArray(value.objectives) || value.objectives.length !== 4 || value.objectives.some((o: string) => !o?.trim())) {
        context.addIssue({ code: 'custom', path: ['objectives'], message: 'Generated chapters need exactly 4 non-empty conceptual learning objectives (progressive Bloom’s taxonomy)' });
      } else {
        value.objectives.forEach((o: string, idx: number) => {
          if (PHYSICAL_OBJECTIVE_RE.test(o)) {
            context.addIssue({ code: 'custom', path: ['objectives', idx], message: 'Objectives must be purely conceptual/theoretical (no physical or laboratory tasks)' });
          }
        });
      }
      if (!Array.isArray(value.prerequisites) || value.prerequisites.length < 3 || value.prerequisites.length > 5 || value.prerequisites.some((p: string) => !p?.trim())) {
        context.addIssue({ code: 'custom', path: ['prerequisites'], message: 'Generated chapters need 3–5 non-empty prerequisites' });
      } else {
        value.prerequisites.forEach((p: string, idx: number) => {
          if (!/^I know\b/i.test(p.trim())) {
            context.addIssue({ code: 'custom', path: ['prerequisites', idx], message: 'Each prerequisite must begin with "I know..."' });
          }
        });
      }
    });
  const unit = item({ chapters: list(chapter, phase) }, phase).extend({ unit: text.optional(), title: text.optional() });
  return list(unit, phase).superRefine((units: any[], context) => {
    const identities = new Set<string>();
    const identify = (entry: any, path: (string | number)[]) => {
      if (!entry.id) return;
      if (identities.has(entry.id)) context.addIssue({ code: 'custom', path: [...path, 'id'], message: 'Duplicate permanent Outline identity' });
      identities.add(entry.id);
    };
    const name = (entry: any, keys: string[], path: (string | number)[]) => {
      identify(entry, path);
      if (phase !== 'ai' && phase !== 'stored') return;
      if (!keys.some(key => typeof entry[key] === 'string' && (phase !== 'ai' || entry[key].trim()))) context.addIssue({ code: 'custom', path, message: 'A name is required for this Outline node' });
    };
    units.forEach((entry, unitIndex) => {
      name(entry, ['unit', 'title'], [unitIndex]);
      entry.chapters?.forEach((child: any, chapterIndex: number) => {
        name(child, ['chapter', 'title'], [unitIndex, 'chapters', chapterIndex]);
        child.topics?.forEach((topic: any, topicIndex: number) => {
          const path = [unitIndex, 'chapters', chapterIndex, 'topics', topicIndex];
          name(topic, ['title', 'topic'], path);
          topic.segments?.forEach((segment: any, segmentIndex: number) => identify(segment, [...path, 'segments', segmentIndex]));
        });
      });
    });
  });
}

function resource(phase: EngineValidationPhase) {
  const options = z.record(text, text);
  const resourceQuestion = z.looseObject({ id: identity.optional(), index_id: positive.optional(), question: text, answer: text, options: options.optional(), explanation: text.optional(), imageUrl: text.optional() }).superRefine((value, context) => {
    if (phase === 'ai' && (!value.question.trim() || !value.answer.trim())) context.addIssue({ code: 'custom', message: 'Generated Resource questions need question text and an answer' });
    if (value.options && value.answer && !Object.keys(value.options).some(key => key === value.answer || (phase !== 'stored' && /^[a-z]$/i.test(key) && key.toLowerCase() === value.answer.toLowerCase()))) context.addIssue({ code: 'custom', path: ['answer'], message: 'Answer must name an option key' });
    if ('correctAnswer' in value) context.addIssue({ code: 'custom', path: ['correctAnswer'], message: 'Non-MCQ questions use a string answer, not correctAnswer' });
  });
  const numericQuestion = z.looseObject({ id: identity.optional(), index_id: positive.optional(), question: text, options: strings.max(4), correctAnswer: z.number().int().nonnegative(), explanation: text.optional(), imageUrl: text.optional() }).superRefine((value, context) => {
    if (value.correctAnswer >= Math.max(1, value.options.length)) context.addIssue({ code: 'custom', path: ['correctAnswer'], message: 'Answer must point to an existing option (zero-based)' });
    if ('answer' in value) context.addIssue({ code: 'custom', path: ['answer'], message: 'Array MCQs use correctAnswer, not answer' });
    if (phase === 'ai' && (!value.question.trim() || value.options.length < 2 || value.options.some(option => !option.trim()))) context.addIssue({ code: 'custom', message: 'Generated MCQs need question text and filled options' });
  });
  const checkpoints = list(phase === 'stored' ? numericQuestion : z.union([numericQuestion, resourceQuestion]), phase);
  const plainQuestions = list(resourceQuestion, phase);
  const section = z.union([strings, text, z.looseObject({ text: strings.optional(), mcqs: checkpoints.optional() })]);
  const expression = z.union([text, z.looseObject({ text, exp_index: positive.optional(), id: identity.optional(), index_id: positive.optional() })]);
  const exercise = z.looseObject({ true_or_false: plainQuestions.optional(), multiple_choice: checkpoints.optional(), open_ended: plainQuestions.optional(), fill_in_the_blank: z.looseObject({ word_bank: strings.optional(), questions: plainQuestions.optional() }).optional() });
  const root = z.looseObject({ title: text.optional(), overview: section.optional(), objectives: section.optional(), introduction: section.optional(),
    key_words: z.union([list(z.looseObject({ word: text, definition: text }), phase, false), z.looseObject({ terms: list(z.looseObject({ word: text, definition: text }), phase).optional(), mcqs: checkpoints.optional() })]).optional(),
    step_by_step_understanding: z.array(z.looseObject({ topic_heading: text.optional(), bullet_points: z.array(z.union([text, z.looseObject({})])).optional(), explanation_points: strings.optional(), mcqs: checkpoints.optional() })),
    exercise: exercise.optional(), assignment: exercise.optional(), assessment: strings.optional(),
  });
  return root.superRefine((value: any, context) => {
    const format = resourceFormat(value);
    if (!format) { context.addIssue({ code: 'custom', message: 'Unrecognized Resource cartridge structure' }); return; }
    type ResourcePath = (string | number)[];
    const boxes = new Map<string, ResourcePath>();
    const references: { id: string; exp_index: number; path: ResourcePath }[] = [];
    const at = (path: ResourcePath): any => path.reduce((entry, key) => entry?.[key], value);
    const stepAt = (path: ResourcePath) => {
      const index = path.lastIndexOf('steps');
      return index < 0 ? null : { value: at(path.slice(0, index + 2)), scope: JSON.stringify(path.slice(0, index)), index: Number(path[index + 1]) };
    };
    const explanationIndices = (step: any) => {
      const explanations = step?.follow_this ?? step?.explanation;
      return new Set((Array.isArray(explanations) ? explanations : typeof explanations === 'string' ? [explanations] : []).map((entry: any, index: number) => object(entry) ? entry.exp_index ?? index + 1 : index + 1));
    };
    const issue = (path: ResourcePath, message: string) => context.addIssue({ code: 'custom', path, message });
    const check = (schema: z.ZodType, entry: unknown, path: (string | number)[]) => {
      const result = schema.safeParse(entry);
      if (!result.success) result.error.issues.forEach(issue => context.addIssue({ code: 'custom', path: [...path, ...issue.path], message: issue.message }));
    };
    const walk = (entry: any, path: (string | number)[]) => {
      if (Array.isArray(entry)) {
        const name = path.at(-1);
        if (name !== 'parent_id') {
          const seen = new Set<string>();
          entry.forEach((child, index) => {
            if (!object(child)) return;
            if (child.id !== undefined && !identity.safeParse(child.id).success) context.addIssue({ code: 'custom', path: [...path, index, 'id'], message: 'Identity must be a non-empty string without surrounding whitespace' });
            if (child.id && seen.has(child.id)) context.addIssue({ code: 'custom', path: [...path, index, 'id'], message: 'Duplicate identity in this list' });
            if (child.id) seen.add(child.id);
            if (phase === 'stored' && (!child.id || child.index_id !== index + 1)) context.addIssue({ code: 'custom', path: [...path, index], message: 'Stored entries need an identity and a sequential index_id' });
          });
        }
        entry.forEach((child, index) => walk(child, [...path, index])); return;
      }
      if (!object(entry)) return;
      if (path.at(-2) === 'parent_id') {
        check(z.looseObject({ id: text, exp_index: positive }), entry, path);
        if (entry.id) references.push({ id: entry.id, exp_index: entry.exp_index, path });
        return;
      }
      if (path.at(-2) === 'row' && entry.id) {
        if (boxes.has(entry.id)) context.addIssue({ code: 'custom', path: [...path, 'id'], message: 'Box identities must be unique for reference links' });
        boxes.set(entry.id, path);
      }
      for (const [key, child] of Object.entries(entry)) {
        const childPath = [...path, key];
        if (['title', 'topic_heading', 'word', 'definition', 'question', 'answer', 'final_answer', 'sentence', 'syntax', 'intro'].includes(key)) check(text, child, childPath);
        if (key === 'explanation' && !Array.isArray(child)) check(text, child, childPath);
        if (['mcqs', 'multiple_choice', 'check_your_understanding'].includes(key)) check(checkpoints, child, childPath);
        if (['true_or_false', 'open_ended'].includes(key)) check(plainQuestions, child, childPath);
        if (key === 'user_interaction') check(numericQuestion, child, childPath);
        if (key === 'follow_this') check(z.array(expression), child, childPath);
        if (['know_this', 'remember_this', 'summary_points', 'word_bank'].includes(key)) check(strings, child, childPath);
        if (key === 'understand_this') check(text, child, childPath);
        if (key === 'row' && path.at(-2) === 'content' && path.includes('value')) check(z.array(z.looseObject({ id: identity.optional(), data: text, parent_id: z.array(z.looseObject({ id: text, exp_index: positive })).nullable().optional() })), child, childPath);
        if (key === 'value' && object(child) && 'type' in child) {
          check(z.discriminatedUnion('type', [
            z.looseObject({ type: z.literal('image'), content: z.union([text, strings]) }),
            z.looseObject({ type: z.enum(['text', 'equation']), content: z.array(z.looseObject({ row_index: positive, row: z.array(z.looseObject({})) })) }),
          ]), child, childPath);
        }
        if (key === 'example') check(z.union([z.looseObject({}), z.array(z.looseObject({}))]), child, childPath);
        if (['examples', 'mapped_examples'].includes(key)) check(z.array(z.looseObject({})), child, childPath);
        if (key === 'guided_practice') check(z.union([z.looseObject({}), z.array(z.looseObject({}))]), child, childPath);
        if (key === 'annotations') {
          check(z.array(z.looseObject({ exp_index: positive.optional(), col: positive.optional(), row: positive.optional(), position: z.union([text, z.looseObject({ col: positive, row: positive })]).optional(), reference: z.looseObject({ cols: positive, rows: positive }).optional() })), child, childPath);
          if (Array.isArray(child)) child.forEach((annotation: any, index) => {
            if (!object(annotation)) return;
            const annotationPath = [...childPath, index];
            const match = typeof annotation.position === 'string' ? annotation.position.match(/^Col\s*(\d+)\s*[×x]\s*Row\s*(\d+)$/i) : null;
            const col = object(annotation.position) ? annotation.position.col : match ? Number(match[1]) : annotation.col;
            const row = object(annotation.position) ? annotation.position.row : match ? Number(match[2]) : annotation.row;
            const cols = annotation.reference?.cols ?? 40;
            const rows = annotation.reference?.rows ?? 28;
            const supplied = annotation.position !== undefined || annotation.col !== undefined || annotation.row !== undefined;
            if (supplied && !(Number.isInteger(col) && Number.isInteger(row) && col > 0 && row > 0 && col <= cols && row <= rows)) issue([...annotationPath, 'position'], 'Annotation position must be inside its reference grid');
            const step = stepAt(path);
            if (step && annotation.exp_index !== undefined && !explanationIndices(step.value).has(annotation.exp_index)) issue([...annotationPath, 'exp_index'], 'Annotation must reference an existing explanation in this step');
          });
        }
        if (key === 'bullet_points') check(z.array(z.union([text, z.looseObject({})])), child, childPath);
        if (key === 'explanation_points' && format === 'legacy' && phase === 'stored') context.addIssue({ code: 'custom', path: childPath, message: 'Legacy never stores explanation points' });
        if (key === 'steps') check(z.array(z.looseObject({})), child, childPath);
        walk(child, childPath);
      }
    };
    walk(value, []);
    references.forEach(reference => {
      const parentPath = boxes.get(reference.id);
      if (!parentPath) { issue([...reference.path, 'id'], 'Referenced expression box does not exist in this Resource'); return; }
      const childPath = reference.path.slice(0, -2);
      const parentStep = stepAt(parentPath);
      const childStep = stepAt(childPath);
      const parentRow = Number(parentPath[parentPath.lastIndexOf('content') + 1]);
      const childRow = Number(childPath[childPath.lastIndexOf('content') + 1]);
      if (!parentStep || !childStep || parentStep.scope !== childStep.scope) issue([...reference.path, 'id'], 'Referenced box must belong to the same example or practice');
      else {
        if (!(parentStep.index < childStep.index || parentStep.index === childStep.index && parentRow < childRow)) issue([...reference.path, 'id'], 'Referenced box must precede this row; self and forward references are not allowed');
        if (!explanationIndices(childStep.value).has(reference.exp_index)) issue([...reference.path, 'exp_index'], 'Connection must reference an existing explanation in this step');
      }
    });
  });
}

export function engineSchema(stage: EngineStage, phase: EngineValidationPhase = 'draft'): z.ZodType {
  if (stage === 'Practice' || stage === 'Quiz') return list(question(phase, true), phase);
  if (stage === 'Present' || stage === 'Lesson') return material(stage, phase);
  if (stage === 'Outline') return outline(phase);
  return resource(phase);
}

export class EngineValidationError extends Error {
  constructor(public stage: EngineStage, public issues: { path: PropertyKey[]; message: string }[]) {
    super(`${stage} JSON: ${issues.slice(0, 5).map(issue => `${issue.path.map(part => typeof part === 'number' ? `Item ${part + 1}` : String(part)).join(' → ') || 'Document'}: ${issue.message}`).join('; ')}`);
    this.name = 'EngineValidationError';
  }
}

export function validateEngineJson<T>(stage: EngineStage, raw: T, phase: EngineValidationPhase = 'draft'): T {
  let value: any = raw;
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch {
      if (stage === 'Resource' && phase !== 'ai' && !/^[\[{]/.test(value.trim())) return raw;
      throw new EngineValidationError(stage, [{ path: [], message: 'Invalid JSON text' }]);
    }
  }
  if (stage === 'Lesson' && (value == null || Array.isArray(value) && value.length === 0) && phase !== 'stored' && phase !== 'ai') return raw;
  if (stage === 'Resource' && phase !== 'ai' && (typeof value === 'string' || value == null)) return raw;
  if ((stage === 'Outline' || stage === 'Practice' || stage === 'Quiz' || stage === 'Present') && value == null && phase !== 'stored' && phase !== 'ai') return raw;
  if (stage === 'Resource' && object(value) && !('step_by_step_understanding' in value) && ['url', 'fileUrl', 'r2Url'].some(key => key in value)) {
    const result = z.looseObject({ url: text.optional(), fileUrl: text.optional(), r2Url: text.optional() }).safeParse(value);
    if (!result.success) throw new EngineValidationError(stage, result.error.issues);
    return raw;
  }
  if (stage === 'Lesson' && object(value)) {
    const legacy = Object.keys(value).find(key => /^video\d+(Questions|Url|FileUrl)$/.test(key));
    if (legacy) throw new EngineValidationError(stage, [{ path: [legacy], message: 'Use saved videos[].questions; numbered fields need an explicit media-aware import adapter' }]);
    for (const [current, legacy] of [['read', 'readSections'], ['embed', 'embeds']]) {
      if (value[legacy] === undefined) continue;
      const schema = material('Lesson', 'input');
      const result = schema.safeParse({ [current]: value[legacy] });
      if (!result.success) throw new EngineValidationError(stage, result.error.issues);
      if (value[current]?.length && value[legacy]?.length && JSON.stringify(value[current]) !== JSON.stringify(value[legacy])) throw new EngineValidationError(stage, [{ path: [legacy], message: `Conflicting ${current} and ${legacy} lists` }]);
    }
    value = { ...value, read: value.read?.length ? value.read : value.readSections ?? value.read ?? (value.readImage !== undefined ? [{ url: value.readImage, annotations: value.readAnnotations ?? [] }] : undefined), embed: value.embed?.length ? value.embed : value.embeds ?? value.embed };
  }
  if (stage === 'Resource') {
    value = normalizeResourceCheckpoints(normalizeStepwiseKeys(value, true), true);
    if (phase !== 'stored') value = normalizeResourceMcqs(value, false, phase !== 'ai');
  }
  if ((stage === 'Practice' || stage === 'Quiz') && phase !== 'stored' && Array.isArray(value)) {
    value = value.map((q: any) => {
      if (!object(q) || q.type === undefined) return q;
      if (typeof q.type === 'string' && !q.type.trim()) {
        if (phase === 'ai') return q;
        const copy = { ...q };
        delete copy.type;
        return copy;
      }
      const canonical = normalizeQuestionBloomType(q.type);
      return canonical ? { ...q, type: canonical } : q;
    });
  }
  const result = engineSchema(stage, phase).safeParse(value);
  if (!result.success) throw new EngineValidationError(stage, result.error.issues);
  return raw;
}

export function normalizeEngineJson(stage: Exclude<EngineStage, 'Outline'>, value: unknown, phase: 'input' | 'ai' | 'draft' = 'draft') {
  validateEngineJson(stage, value, phase);
  const decoded = typeof value === 'string' && stage !== 'Resource' ? JSON.parse(value) : value;
  const lessonInput = stage === 'Lesson' && object(decoded) ? { ...decoded, embed: decoded.embed?.length ? decoded.embed : decoded.embeds ?? decoded.embed } : decoded;
  if (stage === 'Lesson' && object(lessonInput)) delete lessonInput.embeds;
  const normalized = stage === 'Practice' || stage === 'Quiz' ? toStrictQuestions(decoded)
    : stage === 'Lesson' ? toStrictLesson(lessonInput) : stage === 'Present' ? toStrictPresentation(decoded) : toStrictResource(value);
  validateEngineJson(stage, normalized, 'stored');
  return normalized;
}

export function normalizeEngineOutline(value: unknown, phase: 'input' | 'ai' | 'draft' = 'draft') {
  const resolved = phase !== 'ai' && value == null ? [] : value;
  validateEngineJson('Outline', resolved, phase);
  const input: any = structuredClone(typeof resolved === 'string' ? JSON.parse(resolved) : resolved);
  input.forEach((unit: any) => {
    unit.unit ??= unit.title ?? '';
    unit.chapters?.forEach((chapter: any) => {
      chapter.chapter ??= chapter.title ?? '';
      if (typeof chapter.description !== 'string') chapter.description = '';
      chapter.objectives = Array.isArray(chapter.objectives) ? chapter.objectives.map((o: any) => String(o ?? '')) : [];
      chapter.prerequisites = Array.isArray(chapter.prerequisites) ? chapter.prerequisites.map((p: any) => String(p ?? '')) : [];
      chapter.topics?.forEach((topic: any) => {
        topic.title ??= topic.topic ?? '';
        const aliases = ['data', 'headings', 'headers'].filter(key => Array.isArray(topic[key]));
        const populated = aliases.filter(key => topic[key].length);
        if (populated.length > 1 && populated.some(key => JSON.stringify(topic[key]) !== JSON.stringify(topic[populated[0]]))) throw new EngineValidationError('Outline', [{ path: ['headers'], message: 'Conflicting source header lists' }]);
        if (topic.headers !== undefined) {
          if (!topic.data?.length && !topic.headings?.length) {
            if (topic.data !== undefined) topic.data = topic.headers;
            else topic.headings = topic.headers;
          }
          delete topic.headers;
        }
      });
    });
  });
  const normalized = withIndexIds(input);
  validateEngineJson('Outline', normalized, 'stored');
  return normalized;
}

export function validateEngineCollection(mode: Exclude<EngineStage, 'Outline'> | 'Objective', snapshot: any[], previous: any[]) {
  const metadata = z.looseObject({ title: text.optional(), description: text.optional() });
  snapshot.forEach((unit, unitIndex) => unit.chapters.forEach((chapter: any, chapterIndex: number) => {
    const before = previous[unitIndex]?.chapters?.[chapterIndex];
    if (JSON.stringify(chapter) === JSON.stringify(before) || mode === 'Objective') return;
    if (mode === 'Practice' || mode === 'Quiz') {
      if (mode === 'Practice' && (!Number.isFinite(Number(chapter.timelimit)) || Number(chapter.timelimit) < 0)) throw new EngineValidationError(mode, [{ path: [unitIndex, 'chapters', chapterIndex, 'timelimit'], message: 'Time limit must be a non-negative number' }]);
      normalizeEngineJson(mode, chapter.questions);
    } else if (mode === 'Resource') chapter.resources.forEach((entry: any, index: number) => {
      if (JSON.stringify(entry) === JSON.stringify(before?.resources?.[index])) return;
      const result = metadata.safeParse(entry);
      if (!result.success) throw new EngineValidationError(mode, result.error.issues);
      normalizeEngineJson(mode, entry.content);
    });
    else chapter.parts.forEach((part: any, index: number) => {
      if (JSON.stringify(part) === JSON.stringify(before?.parts?.[index])) return;
      const result = metadata.safeParse(part);
      if (!result.success) throw new EngineValidationError(mode, result.error.issues);
      if (mode === 'Lesson') {
        if (!Number.isFinite(Number(part.max_duration_minutes)) || Number(part.max_duration_minutes) < 0) throw new EngineValidationError(mode, [{ path: ['parts', index, 'max_duration_minutes'], message: 'Duration must be a non-negative number' }]);
        normalizeEngineJson(mode, part.contents);
      } else part.objectives.forEach((segment: any) => normalizeEngineJson('Present', segment.contents));
    });
  }));
}
