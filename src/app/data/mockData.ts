// Re-export the shared domain types under the path LearnDetail expects.
// The learner player was authored against a `../data/mockData` module; the
// canonical definitions now live in `../types`, so this file simply forwards
// them (plus the runtime constants the player and its siblings rely on).
export type {
  Annotation,
  Question,
  SectionStep,
  Section,
  ResourceDoc,
  Chapter,
  Unit,
  Quiz,
  Subject,
} from '../types';

export { STUDENT, SUBJECTS } from '../types';
