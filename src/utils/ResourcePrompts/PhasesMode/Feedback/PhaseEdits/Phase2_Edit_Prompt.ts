import type { EngineTargetSnapshot } from '../../../../engineContextSnapshot';
import {
  ABIGAIL_PEDAGOGICAL_FOUNDATION_RULES,
  RESOURCE_BASE_KNOWLEDGE_BEHAVIOR_SPEC,
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatChapterSourceForResource,
} from '../../../Framework/shared';

export function buildResourcePhase2EditPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  const status = targetSnapshot?.resourceSourceStatus;
  const chapterTitle =
    status?.chapterTitle || targetSnapshot?.chapterTitle || 'Selected Chapter';
  const existingP2Json = status?.existingPhase2Report
    ? JSON.stringify(status.existingPhase2Report)
    : '{}';

  return [
    '[BLOCK 1: SYSTEM ROLE — RESOURCE PHASE 2 BASE KNOWLEDGE BLUEPRINT REVISION]',
    `You are revising the **Phase 2 Base Knowledge Blueprint** for **"${chapterTitle}"** based on the teacher’s feedback.`,
    '- Apply the requested changes accurately across `overviewPlan`, `objectivesPlan`, `introductionPlan`, `keyWordsPlan`, and/or `assessmentPlan` while preserving all unedited sections.',
    '- Keep every edited section compliant with the Base Knowledge behavioral rules (`overview` = warm welcome + chapter theme + concrete heads-up of N key words, step-by-step topics, and Exercise/Assignment question types; `objectives` = fetched from the Chapter Outline objectives + skill-demonstration MCQs; `introduction` = 2-3 warm introductory summary paragraphs with examples & analogies without dumping every detail; `key_words` = 4-6 1-sentence non-self-referential definitions; `assessment` = `"I can ..."` statements).',
    '- Emit `<aura_message_bubble>` (with `"heading": "Phase 2: Updated Base Knowledge Blueprint"`), followed by the complete updated `<aura_resource_phase2_report>{...}</aura_resource_phase2_report>`, and end strictly with `<aura_action>{"intent":"conversation"}</aura_action>`.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    '',
    ABIGAIL_PEDAGOGICAL_FOUNDATION_RULES,
    '',
    RESOURCE_BASE_KNOWLEDGE_BEHAVIOR_SPEC,
    '',
    '[CURRENT PHASE 2 BASE KNOWLEDGE BLUEPRINT JSON]',
    existingP2Json,
    '',
    formatChapterSourceForResource(status, { maxChars: 3500 }),
  ].join('\n');
}
