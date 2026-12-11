import { buildLessonPhase1EmptyPrompt } from '../Empty/Phase1_Prompt';
import type { LessonPhase1PromptContext } from '../../../Framework/shared';

export function buildLessonPhase1ExistingPrompt(context: LessonPhase1PromptContext): string {
  return [
    buildLessonPhase1EmptyPrompt(context),
    '',
    'EXISTING LESSON AUDIT RULE: Cross-reference `context.target.currentSummary` against the uploaded video transcripts and Topic content/comment, noting in `warnings` and `summary` which videos, read slides, embeds, or practice questions already exist vs. need generation or actualización.',
  ].join('\n');
}
