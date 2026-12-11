import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatTopicSegmentsForPresent,
  type PresentPhase2PromptContext,
} from '../../../Framework/shared';

export function buildPresentPhase2ChatPrompt(context: PresentPhase2PromptContext): string {
  const status = context.targetSnapshot?.presentSourceStatus;
  return [
    '[BLOCK 1: READ-ONLY PRESENT PHASE 2 CONSULTATION]',
    'Answer the teacher’s question in English about the generated presentation slides, annotations, or checkpoints without mutating stored content.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    formatTopicSegmentsForPresent(status, { maxChars: 6500 }),
    ...(context.userPrompt?.trim() ? [`\n- Teacher Question: "${context.userPrompt.trim()}"`] : []),
    'Emit `<aura_message_bubble>{"phase":2,"mode":"feedback_chat","status":"answered","heading":"Present Phase 2 Diagnostic: ...","overview":"...","highlights":[{"label":"...","summary":"..."}],"nextActionPrompt":"..."}</aura_message_bubble>` followed by `<aura_action>{"intent":"conversation"}</aura_action>`.',
  ].join('\n');
}
