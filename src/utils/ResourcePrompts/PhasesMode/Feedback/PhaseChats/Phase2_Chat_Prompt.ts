import type { EngineTargetSnapshot } from '../../../../engineContextSnapshot';
import {
  RESOURCE_BASE_KNOWLEDGE_BEHAVIOR_SPEC,
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
} from '../../../Framework/shared';

export function buildResourcePhase2ChatPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  const status = targetSnapshot?.resourceSourceStatus;
  const chapterTitle =
    status?.chapterTitle || targetSnapshot?.chapterTitle || 'Selected Chapter';
  const existingP2Json = status?.existingPhase2Report
    ? JSON.stringify(status.existingPhase2Report)
    : '{}';

  return [
    '[BLOCK 1: SYSTEM ROLE — READ-ONLY CONSULTATION ON RESOURCE PHASE 2 BASE KNOWLEDGE BLUEPRINT]',
    `Answer the teacher’s question about the **Phase 2 Base Knowledge Blueprint** for **"${chapterTitle}"** without mutating the report.`,
    '- Emit `<aura_message_bubble>` with `"mode": "consultation"` and end strictly with `<aura_action>{"intent":"conversation"}</aura_action>`. Do NOT emit `<aura_resource_phase2_report>` in a read-only chat turn.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    '',
    RESOURCE_BASE_KNOWLEDGE_BEHAVIOR_SPEC,
    '',
    '[CURRENT PHASE 2 BASE KNOWLEDGE BLUEPRINT JSON]',
    existingP2Json,
  ].join('\n');
}
