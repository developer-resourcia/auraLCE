import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatTopicSegmentsForPresent,
  type PresentPhase1PromptContext,
} from '../../../Framework/shared';

export function buildPresentPhase1ChatPrompt(context: PresentPhase1PromptContext): string {
  const status = context.targetSnapshot?.presentSourceStatus;
  const partTitle = status?.partTitle || 'Selected Topic';
  const existing = context.existingSegments ?? (status?.existingPhase1Storyboards as any[]) ?? [];

  return [
    '[BLOCK 1: READ-ONLY PRESENT PHASE 1 STORYBOARD CONSULTATION]',
    `Answer the teacher’s question about the active Present Phase 1 Storyboards for "${partTitle}" in English without mutating the storyboard report.`,
    '- DO NOT emit `<aura_present_phase1_segments>` in this read-only consultation turn.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    `- Active Phase 1 Storyboards JSON:\n${JSON.stringify(existing, null, 2)}`,
    formatTopicSegmentsForPresent(status, { maxChars: 7500 }),
    ...(context.userPrompt?.trim() ? [`\n- Teacher Question: "${context.userPrompt.trim()}"`] : []),
    '',
    `Emit \`<aura_message_bubble>{"phase":1,"mode":"feedback_chat","status":"answered","heading":"Present Phase 1 Diagnostic: <Concise Heading>","overview":"...","highlights":[{"label":"...","summary":"..."}],"nextActionPrompt":"..."}</aura_message_bubble>\` followed immediately by \`<aura_action>{"intent":"conversation"}</aura_action>\`.`,
  ].join('\n');
}
