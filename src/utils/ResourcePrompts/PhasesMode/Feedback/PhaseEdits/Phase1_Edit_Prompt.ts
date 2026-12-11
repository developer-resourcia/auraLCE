import type { EngineTargetSnapshot } from '../../../../engineContextSnapshot';
import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatChapterSourceForResource,
} from '../../../Framework/shared';

export function buildResourcePhase1EditPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  const status = targetSnapshot?.resourceSourceStatus;
  const chapterTitle =
    status?.chapterTitle || targetSnapshot?.chapterTitle || 'Selected Chapter';
  const existingReportJson = status?.existingPhase1Report
    ? JSON.stringify(status.existingPhase1Report)
    : '{}';

  return [
    '[BLOCK 1: SYSTEM ROLE — RESOURCE PHASE 1 BLUEPRINT REVISION]',
    `You are revising the **Phase 1 Chapter Resource Blueprint** for **"${chapterTitle}"** based on the teacher’s feedback.`,
    '- Apply the teacher’s requested changes accurately while preserving all unedited topics, vocabulary, objectives, and cartridge evaluations.',
    '- Emit `<aura_message_bubble>` (with `"heading": "Phase 1: Updated Chapter Resource Blueprint"`), followed by the complete updated `<aura_resource_phase1_report>{...}</aura_resource_phase1_report>`, and end strictly with `<aura_action>{"intent":"conversation"}</aura_action>`.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    '',
    '[CURRENT PHASE 1 RESOURCE BLUEPRINT JSON]',
    existingReportJson,
    '',
    formatChapterSourceForResource(status, { maxChars: 4200 }),
  ].join('\n');
}
