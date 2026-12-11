import type { EngineTargetSnapshot } from '../../../../engineContextSnapshot';
import { buildResourcePhase3EmptyPrompt } from '../Empty/Phase3_Prompt';

export function buildResourcePhase3ExistingPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  return [
    buildResourcePhase3EmptyPrompt(targetSnapshot),
    '',
    '[EXISTING RESOURCE NOTE]: Plan ONLY `step_by_step_understanding[]` across all chapter topics while keeping the saved Base Knowledge sections, `exercise`, and `assignment` untouched.',
  ].join('\n');
}
