import { buildPresentPhase2EmptyPrompt } from '../Empty/Phase2_Prompt';
import type { PresentPhase2PromptContext } from '../../../Framework/shared';

export function buildPresentPhase2ExistingPrompt(context: PresentPhase2PromptContext): string {
  return [
    buildPresentPhase2EmptyPrompt(context),
    'EXISTING SEGMENT PRESENTATION RULE: Preserve permanent `id` values on existing items in `Aura_Segments.presentation` when updating in place.',
  ].join('\n');
}
