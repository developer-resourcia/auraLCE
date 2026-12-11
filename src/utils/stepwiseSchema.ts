export const STEPWISE_STEP_KEYS = {
  description: 'understand_this',
  explanation: 'follow_this',
  emphasis: 'know_this',
  warning: 'remember_this',
} as const;

const isObject = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);
const equal = (left: any, right: any): boolean => {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right)) return left.length === right.length && left.every((entry, index) => equal(entry, right[index]));
  if (isObject(left) && isObject(right)) {
    const keys = Object.keys(left);
    return keys.length === Object.keys(right).length && keys.every(key => Object.hasOwn(right, key) && equal(left[key], right[key]));
  }
  return false;
};

export function normalizeStepwiseKeys<T>(value: T, rejectConflicts = false): T {
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      const normalized = normalizeStepwiseKeys(parsed, rejectConflicts);
      return (equal(parsed, normalized) ? value : JSON.stringify(normalized)) as T;
    } catch (error) {
      if (error instanceof SyntaxError) return value;
      throw error;
    }
  }
  if (!isObject(value) || !Array.isArray(value.step_by_step_understanding)) return value;
  const topics = value.step_by_step_understanding.map((topic: any, topicIndex: number) => {
    if (!isObject(topic)) return topic;
    const convertExample = (example: any, exampleIndex: number) => {
      if (!isObject(example) || !Array.isArray(example.steps)) return example;
      return { ...example, steps: example.steps.map((step: any, stepIndex: number) => {
        if (!isObject(step)) return step;
        const next = { ...step };
        for (const [oldKey, newKey] of Object.entries(STEPWISE_STEP_KEYS)) {
          if (!Object.hasOwn(next, oldKey)) continue;
          if (Object.hasOwn(next, newKey) && !equal(next[oldKey], next[newKey])) {
            if (rejectConflicts) throw new Error(`Conflicting StepWise fields at topic ${topicIndex + 1}, example ${exampleIndex + 1}, step ${stepIndex + 1}: ${oldKey} and ${newKey}. Resolve both values before saving.`);
            continue;
          }
          next[newKey] = next[oldKey];
          delete next[oldKey];
        }
        return next;
      }) };
    };
    if (!Object.hasOwn(topic, 'example')) return topic;
    return { ...topic, example: Array.isArray(topic.example) ? topic.example.map(convertExample) : convertExample(topic.example, 0) };
  });
  return { ...value, step_by_step_understanding: topics };
}
