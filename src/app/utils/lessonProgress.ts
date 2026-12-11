// Learner progress for the guided player.
//
// This intentionally touches NO database table — content comes from
// Aura_Lessons, but per-learner progress is kept locally in the browser so the
// player is fully self-contained. Section completion is already persisted via
// LearnDetail's own localStorage helpers; here we store per-part / per-step
// detail and the resume cursor the same way.

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface StepProgress {
  completed: boolean;
  score?: number;
}

export interface PartAttempt {
  started_at: string;
  completed_at: string;
  time_taken_seconds: number;
  date: string;
  time: string;
}

export interface PartProgress {
  completed: boolean;
  completed_at?: string;
  steps: Record<string, StepProgress>;
  attempts?: PartAttempt[];
}

type Instances = Record<string, PartProgress>;

// ---------------------------------------------------------------------------
// localStorage helpers
// ---------------------------------------------------------------------------

const instancesKey = (chapterId: string) => `learn:progress:${chapterId}`;
const activityKey = (chapterId: string) => `learn:last-activity:${chapterId}`;

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const writeJson = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota / privacy-mode errors */
  }
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function recordPartCompletion(args: {
  chapterId: string;
  lessonId: string;
  partEntry: PartProgress;
  allLessonIdsInChapter: string[];
}): Promise<void> {
  const { chapterId, lessonId, partEntry } = args;
  const instances = readJson<Instances>(instancesKey(chapterId), {});
  const prev = instances[lessonId];
  instances[lessonId] = {
    ...prev,
    ...partEntry,
    steps: { ...(prev?.steps ?? {}), ...(partEntry.steps ?? {}) },
    attempts: [...(prev?.attempts ?? []), ...(partEntry.attempts ?? [])],
  };
  writeJson(instancesKey(chapterId), instances);
}

export async function upsertStepProgress(args: {
  chapterId: string;
  lessonId: string;
  stepKey: string;
  stepState: StepProgress;
}): Promise<void> {
  const { chapterId, lessonId, stepKey, stepState } = args;
  const instances = readJson<Instances>(instancesKey(chapterId), {});
  const part: PartProgress = instances[lessonId] ?? { completed: false, steps: {} };
  instances[lessonId] = {
    ...part,
    steps: { ...(part.steps ?? {}), [stepKey]: stepState },
  };
  writeJson(instancesKey(chapterId), instances);
}

export async function loadChapterProgress(
  chapterId: string,
): Promise<{ completedLessonIds: Set<string> } | null> {
  const instances = readJson<Instances>(instancesKey(chapterId), {});
  const completedLessonIds = new Set<string>();
  for (const [lessonId, part] of Object.entries(instances)) {
    if (part?.completed) completedLessonIds.add(lessonId);
  }
  return { completedLessonIds };
}

export async function loadLessonLastActivity(chapterId: string): Promise<unknown | null> {
  return readJson<unknown | null>(activityKey(chapterId), null);
}

export async function saveLessonLastActivity(args: {
  chapterId: string;
  payload: unknown;
}): Promise<void> {
  writeJson(activityKey(args.chapterId), args.payload);
}

export async function clearLessonLastActivity(chapterId: string): Promise<void> {
  try {
    localStorage.removeItem(activityKey(chapterId));
  } catch {
    /* ignore */
  }
}
