import type { EngineTargetSnapshot } from '../../../../engineContextSnapshot';
import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatResourceCartridgeLabel,
} from '../../../Framework/shared';
import { formatBoundedAllTopicsForBlueprint } from '../../../CartridgePrompts/Legacy_Prompt';

export function buildResourcePhase3EditPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  const status = targetSnapshot?.resourceSourceStatus;
  const existing = status?.existingPhase3Report;
  const chapterTitle =
    existing?.chapterTitle || status?.chapterTitle || targetSnapshot?.chapterTitle || 'Selected Chapter';
  const cartridgeLabel = formatResourceCartridgeLabel(
    existing?.selectedCartridge ?? status?.selectedCartridge,
  );
  return [
    `[BLOCK 1: SYSTEM ROLE — RESOURCE PHASE 3 (${cartridgeLabel.toUpperCase()}) BLUEPRINT REVISION]`,
    `Revise the **Phase 3 Step-by-Step Blueprint** for **"${chapterTitle}"** based on the teacher’s feedback while preserving all unedited topics.`,
    `- Emit \`<aura_message_bubble>\` (with \`"heading": "Phase 3: Updated ${cartridgeLabel.replace(/\s+Cartridge$/i, '')} Blueprint"\`), followed by the complete updated \`<aura_resource_phase3_report>{...}</aura_resource_phase3_report>\`, and end strictly with \`<aura_action>{"intent":"conversation"}</aura_action>\`.`,
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    '',
    '[CURRENT PHASE 3 BLUEPRINT JSON]',
    existing ? JSON.stringify(existing) : '{}',
    '',
    formatBoundedAllTopicsForBlueprint(status?.chapterTopicsSource ?? [], 3500),
  ].join('\n');
}
