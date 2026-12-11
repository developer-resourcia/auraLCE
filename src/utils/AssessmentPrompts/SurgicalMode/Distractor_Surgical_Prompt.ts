import { buildQuestionSurgicalPrompt } from './Question_Surgical_Prompt';
import type { AssessmentSurgicalPromptContext } from '../Framework/shared';

export function buildDistractorSurgicalPrompt(context: AssessmentSurgicalPromptContext): string {
  return [
    buildQuestionSurgicalPrompt(context),
    'SURGICAL DISTRACTOR FOCUS: Upgrade ONLY the distractor `options` (and `correctAnswer` index / `explanation` references if option order changes) on the targeted question(s) using Bitew Class 2 ontological peers / procedural step-errors, keeping all other questions 100% untouched.',
  ].join('\n');
}
