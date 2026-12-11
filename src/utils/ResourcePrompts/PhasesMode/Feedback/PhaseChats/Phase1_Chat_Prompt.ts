import type { EngineTargetSnapshot } from '../../../../engineContextSnapshot';
import { STRICT_MESSAGE_BUBBLE_SYNTAX_RULE } from '../../../Framework/shared';

export function buildResourcePhase1ChatPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  const status = targetSnapshot?.resourceSourceStatus;
  const chapterTitle =
    status?.chapterTitle || targetSnapshot?.chapterTitle || 'Selected Chapter';
  const existingReportJson = status?.existingPhase1Report
    ? JSON.stringify(status.existingPhase1Report)
    : '{}';

  return [
    '[BLOCK 1: SYSTEM ROLE — READ-ONLY CONSULTATION ON RESOURCE PHASE 1 BLUEPRINT]',
    `Answer the teacher’s question about the **Phase 1 Chapter Resource Blueprint** for **"${chapterTitle}"** (such as comparing Tree Stepwise vs Image Stepwise vs Concept Mapping vs Legacy, or discussing topic coverage) without mutating the report.`,
    '- Emit `<aura_message_bubble>` with `"mode": "consultation"` and end strictly with `<aura_action>{"intent":"conversation"}</aura_action>`. Do NOT emit `<aura_resource_phase1_report>` in a read-only chat turn.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    '',
    '[CURRENT PHASE 1 RESOURCE BLUEPRINT JSON]',
    existingReportJson,
  ].join('\n');
}
