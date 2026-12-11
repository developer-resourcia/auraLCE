import { buildLessonPhase2EmptyPrompt } from '../../Input/Empty/Phase2_Prompt';
import type { LessonPhase2PromptContext } from '../../../Framework/shared';

export function buildLessonPhase2EditPrompt(context: LessonPhase2PromptContext): string {
  return [
    buildLessonPhase2EmptyPrompt(context),
    `PHASE 2 LESSON REFINEMENT INSTRUCTION: Apply the teacher's refinement ("${context.userPrompt?.trim() || ''}") while maintaining strict per-video transcript isolation and emit an updated \`confirm_generation\` \`<aura_action>\`.`,
  ].join('\n');
}
