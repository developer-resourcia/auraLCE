// Key order for resource / question JSON, taken from how the Legacy and StepWise
// cartridges render each object (not the order keys happen to be stored in).
// Shared by the preview, the JSON view and the navigator so all three agree.
// Unknown keys keep their stored order, after the known ones.

type Obj = Record<string, any>;
const has = (o: Obj, ...keys: string[]) => keys.some((k) => k in o);

// Checked top to bottom; the first matching shape wins.
const SHAPES: { when: (o: Obj) => boolean; order: string[] }[] = [
  // Lesson video: Title, URL, File URL first.
  { when: (o) => 'transcript' in o || ('fileUrl' in o && 'url' in o && !('gridLayout' in o)), order: ['title', 'url', 'fileUrl', 'reference', 'transcript', 'questions'] },
  // Lesson read annotation: Title, Comment, Position.
  { when: (o) => 'position' in o && ('comment' in o || 'title' in o) && !('gridLayout' in o), order: ['title', 'comment', 'position'] },
  // Lesson read item: annotations sit right after the grid reference.
  { when: (o) => 'gridLayout' in o || 'gridReference' in o, order: ['title', 'url', 'fileUrl', 'imageUrl', 'gridLayout', 'gridReference', 'annotations'] },
  // Part segment (Aura_Segments.source via toLegacySource): Title, Content, Comment, Images.
  { when: (o) => 'comment' in o && 'content' in o && 'title' in o && !('position' in o), order: ['title', 'content', 'comment', 'images'] },
  // Segment note: Title, Points.
  { when: (o) => 'points' in o && 'title' in o, order: ['title', 'points'] },
  // Lesson part (Aura_Lessons row in the Engine draft), then its contents in player order:
  // Videos → Read → Embed → Practice questions.
  { when: (o) => 'max_duration_minutes' in o && 'contents' in o, order: ['title', 'description', 'max_duration_minutes', 'contents'] },
  {
    when: (o) => has(o, 'videos', 'read', 'readSections', 'readImage', 'embed', 'practiceQuestions'),
    order: ['videos', 'read', 'readSections', 'readImage', 'readAnnotations', 'embed', 'practiceQuestions'],
  },
  // Cartridge root — Read stage (Overview → What you'll learn → Key words → Introduction →
  // Step by step), then Exercise → Assignment → Assessment stages.
  {
    when: (o) => has(o, 'step_by_step_understanding', 'overview', 'objectives', 'key_words', 'assessment'),
    order: ['title', 'header', 'icon', 'overview', 'objectives', 'key_words', 'introduction', 'step_by_step_understanding', 'exercise', 'assignment', 'assessment'],
  },
  // Guided practice item: problem → comment → steps → final answer.
  { when: (o) => 'practice_id' in o, order: ['practice_id', 'problem', 'question', 'comment', 'steps', 'final_answer'] },
  // Worked example (MathExampleView): problem → summary → final answer → steps.
  { when: (o) => has(o, 'problem') && has(o, 'steps', 'final_answer', 'summary'), order: ['problem', 'summary', 'final_answer', 'steps'] },
  // Step of a step-by-step section: heading → bullets → "To summarize" → image → example → guided practice → gate MCQs.
  {
    when: (o) => has(o, 'topic_heading', 'bullet_points', 'explanation_points', 'example', 'guided_practice'),
    order: ['topic_heading', 'bullet_points', 'explanation_points', 'imageUrl', 'example', 'guided_practice', 'mcqs', 'questions'],
  },
  // Guided-practice step: explanation → interaction → result → check your understanding.
  {
    when: (o) => has(o, 'user_interaction', 'check_your_understanding'),
    order: ['step_number', 'title', 'explanation', 'user_interaction', 'result', 'check_your_understanding'],
  },
  // Worked-example step (MathStepCard).
  { when: (o) => 'value' in o && has(o, 'step_number', 'title'), order: ['step_number', 'title', 'value', 'understand_this', 'follow_this', 'know_this', 'remember_this', 'description', 'explanation', 'emphasis', 'warning'] },
  { when: (o) => has(o, 'highlighted_target'), order: ['highlighted_target', 'comment'] },
  { when: (o) => has(o, 'summary_points'), order: ['intro', 'summary_points'] },
  // Exercise / Assignment: True or false → Multiple choice → Fill in the blank → Open ended.
  { when: (o) => has(o, 'true_or_false', 'multiple_choice', 'fill_in_the_blank', 'open_ended'), order: ['true_or_false', 'multiple_choice', 'fill_in_the_blank', 'open_ended'] },
  { when: (o) => 'word_bank' in o, order: ['word_bank', 'questions'] },
  // Engine Practice / Quiz question.
  { when: (o) => has(o, 'correctAnswer'), order: ['type', 'question', 'imageUrl', 'options', 'correctAnswer', 'explanation'] },
  // Cartridge MCQ / true-false / open-ended.
  { when: (o) => 'question' in o, order: ['question', 'options', 'answer'] },
  { when: (o) => has(o, 'word', 'term'), order: ['word', 'term', 'definition'] },
  // Section text / key-word blocks with gate MCQs: content first, then its check.
  { when: (o) => has(o, 'text', 'terms') && has(o, 'mcqs', 'questions'), order: ['text', 'terms', 'mcqs', 'questions'] },
  { when: (o) => 'exp_index' in o, order: ['exp_index', 'text'] },
  { when: (o) => 'row_index' in o, order: ['row_index', 'row'] },
  { when: (o) => 'parent_id' in o && 'data' in o, order: ['id', 'data', 'parent_id'] },
  { when: (o) => 'format' in o && 'content' in o, order: ['format', 'content'] },
  { when: (o) => 'type' in o && 'content' in o, order: ['type', 'content'] },
];

const orderFor = (o: Obj): string[] | null => SHAPES.find((s) => s.when(o))?.order ?? null;

// Option maps ({a,b,c,d} / {A,B,C,D}) read alphabetically, as the cartridges list them.
const isOptionMap = (keys: string[]) => keys.length > 1 && keys.every((k) => /^[a-z]$/i.test(k));

/** Comparator for `Object.entries(obj)` in cartridge order. */
export const cartridgeKeySort = (obj: Obj) => {
  const keys = Object.keys(obj ?? {});
  const order = orderFor(obj ?? {});
  const stored = new Map(keys.map((k, i) => [k, i]));
  const rank = (k: string) => {
    if (isOptionMap(keys)) return k.toLowerCase().charCodeAt(0);
    const i = order ? order.indexOf(k) : -1;
    return i < 0 ? 1000 + (stored.get(k) ?? 0) : i;
  };
  return ([a]: [string | number, any], [b]: [string | number, any]) => rank(String(a)) - rank(String(b));
};

/** Deep copy with the given keys removed everywhere in the tree. */
export const stripKeysDeep = <T,>(value: T, keys: string[]): T => {
  if (Array.isArray(value)) return value.map((v) => stripKeysDeep(v, keys)) as unknown as T;
  if (!value || typeof value !== 'object') return value;
  const out: Obj = {};
  for (const [k, v] of Object.entries(value as Obj)) {
    if (!keys.includes(k)) out[k] = stripKeysDeep(v, keys);
  }
  return out as T;
};

/** Deep copy with every object's keys rewritten in cartridge order. */
export const cartridgeOrderDeep = <T,>(value: T): T => {
  if (Array.isArray(value)) return value.map(cartridgeOrderDeep) as unknown as T;
  if (!value || typeof value !== 'object') return value;
  const out: Obj = {};
  for (const [k, v] of Object.entries(value as Obj).sort(cartridgeKeySort(value as Obj))) out[k] = cartridgeOrderDeep(v);
  return out as T;
};
