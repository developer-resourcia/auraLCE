import { buildAssessmentPhase2EmptyPrompt } from '../../Input/Empty/Phase2_Prompt';
import type { AssessmentPhase2PromptContext } from '../../../Framework/shared';

export function buildAssessmentPhase2EditPrompt(context: AssessmentPhase2PromptContext): string {
  return [
    buildAssessmentPhase2EmptyPrompt(context),
    '',
    `PHASE 2 REFINEMENT INSTRUCTION: Apply the teacher's refinement ("${context.userPrompt?.trim() || ''}") to the active Domain's question generation plan and emit an updated \`confirm_generation\` \`<aura_action>\`.`,
  ].join('\n');
}
