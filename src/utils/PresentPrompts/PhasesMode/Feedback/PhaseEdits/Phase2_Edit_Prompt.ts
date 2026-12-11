import { buildPresentPhase2EmptyPrompt } from '../../Input/Empty/Phase2_Prompt';
import type { PresentPhase2PromptContext } from '../../../Framework/shared';

export function buildPresentPhase2EditPrompt(context: PresentPhase2PromptContext): string {
  return [
    buildPresentPhase2EmptyPrompt(context),
    `PHASE 2 REFINEMENT INSTRUCTION: Apply the teacher's refinement ("${context.userPrompt?.trim() || ''}") and emit an updated \`confirm_generation\` \`<aura_action>\`.`,
  ].join('\n');
}
