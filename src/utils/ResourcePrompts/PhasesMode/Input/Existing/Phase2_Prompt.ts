import type { EngineTargetSnapshot } from '../../../../engineContextSnapshot';
import { buildResourcePhase2EmptyPrompt } from '../Empty/Phase2_Prompt';

export function buildResourcePhase2ExistingPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  const status = targetSnapshot?.resourceSourceStatus;
  return [
    buildResourcePhase2EmptyPrompt(targetSnapshot),
    '',
    '[EXISTING RESOURCE BASE KNOWLEDGE NOTE]',
    status?.existingResourceSummary
      ? `Existing resource summary: ${status.existingResourceSummary}. Ensure the Phase 2 Base Knowledge Blueprint cleanly covers all 5 base sections while keeping other sections untouched.`
      : 'Ensure the Phase 2 Base Knowledge Blueprint cleanly covers all 5 base sections.',
  ].join('\n');
}
