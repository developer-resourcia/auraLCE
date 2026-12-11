import { buildAssessmentPhase2EmptyPrompt } from '../Empty/Phase2_Prompt';
import type { AssessmentPhase2PromptContext } from '../../../Framework/shared';

export function buildAssessmentPhase2ExistingPrompt(context: AssessmentPhase2PromptContext): string {
  return [
    buildAssessmentPhase2EmptyPrompt(context),
    '',
    'NON-DESTRUCTIVE EXISTING BANK RULE: Scope generation strictly to the approved Examinable Domain using domain-prefixed IDs (`q_<domain_id>_1`...) so existing questions from other Domains in the Chapter bank remain 100% preserved and un-duplicated.',
  ].join('\n');
}
