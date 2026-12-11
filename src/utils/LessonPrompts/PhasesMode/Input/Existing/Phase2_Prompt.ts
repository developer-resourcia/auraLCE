import { buildLessonPhase2EmptyPrompt } from '../Empty/Phase2_Prompt';
import type { LessonPhase2PromptContext } from '../../../Framework/shared';

export function buildLessonPhase2ExistingPrompt(context: LessonPhase2PromptContext): string {
  return [
    buildLessonPhase2EmptyPrompt(context),
    'EXISTING LESSON RULE: Preserve permanent `id` values on existing items in `Aura_Lessons.contents` when updating in place.',
  ].join('\n');
}
