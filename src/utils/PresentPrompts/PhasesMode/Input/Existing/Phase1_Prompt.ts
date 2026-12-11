import { buildPresentPhase1EmptyPrompt } from '../Empty/Phase1_Prompt';
import type { PresentPhase1PromptContext } from '../../../Framework/shared';

export function buildPresentPhase1ExistingPrompt(context: PresentPhase1PromptContext): string {
  return [
    buildPresentPhase1EmptyPrompt(context),
    '',
    'EXISTING PRESENTATION AUDIT RULE: Cross-reference `context.target.currentSummary` against each Segment’s `Source Content` and `Downstream AI Directive`, noting in `warnings` and `summary` which segments already have complete slides/checkpoints vs. missing coverage.',
  ].join('\n');
}
