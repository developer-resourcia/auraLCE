import type { EngineTargetSnapshot } from '../../../../engineContextSnapshot';
import { STRICT_MESSAGE_BUBBLE_SYNTAX_RULE } from '../../../Framework/shared';

export function buildResourcePhase3ChatPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  const status = targetSnapshot?.resourceSourceStatus;
  const existing = status?.existingPhase3Report;
  const chapterTitle =
    existing?.chapterTitle || status?.chapterTitle || targetSnapshot?.chapterTitle || 'Selected Chapter';
  return [
    '[BLOCK 1: SYSTEM ROLE — READ-ONLY CONSULTATION ON RESOURCE PHASE 3 BLUEPRINT]',
    `Answer the teacher’s question about the **Phase 3 Step-by-Step Blueprint** for **"${chapterTitle}"** without mutating the report.`,
    '- Emit `<aura_message_bubble>` with `"mode": "consultation"` and end strictly with `<aura_action>{"intent":"conversation"}</aura_action>`. Do NOT emit `<aura_resource_phase3_report>` in a read-only chat turn.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    '',
    '[CURRENT PHASE 3 BLUEPRINT JSON]',
    existing ? JSON.stringify(existing) : '{}',
  ].join('\n');
}
