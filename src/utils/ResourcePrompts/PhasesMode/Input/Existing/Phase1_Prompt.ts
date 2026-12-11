import type { EngineTargetSnapshot } from '../../../../engineContextSnapshot';
import { formatResourceCartridgeLabel } from '../../../Framework/shared';
import { buildResourcePhase1EmptyPrompt } from '../Empty/Phase1_Prompt';

export function buildResourcePhase1ExistingPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  const status = targetSnapshot?.resourceSourceStatus;
  const existingLabel = status?.existingCartridge
    ? formatResourceCartridgeLabel(status.existingCartridge)
    : null;
  return [
    buildResourcePhase1EmptyPrompt(targetSnapshot),
    '',
    '[EXISTING CHAPTER RESOURCE CONTEXT]',
    existingLabel
      ? `This chapter currently has a saved resource using **${existingLabel}**. Note what already exists and still evaluate objectively whether keeping **${existingLabel}** or switching to another cartridge best serves the full chapter topics.`
      : 'This chapter already has an existing resource entry; align topic titles 1-to-1 with the Outline.',
  ].join('\n');
}
