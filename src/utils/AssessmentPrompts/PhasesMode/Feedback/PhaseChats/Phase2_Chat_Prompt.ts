import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatChapterOutlineContentAndCommentsForAssessment,
  type AssessmentPhase2PromptContext,
} from '../../../Framework/shared';

export function buildAssessmentPhase2ChatPrompt(context: AssessmentPhase2PromptContext): string {
  const stage = context.stage || 'Practice';
  const snap = context.targetSnapshot;
  const status = snap?.assessmentSourceStatus;
  const chapterTitle = snap?.chapterTitle || 'Selected Chapter';

  return [
    `[BLOCK 1: READ-ONLY ${stage.toUpperCase()} PHASE 2 CONSULTATION]`,
    `Answer the teacher’s question about the generated ${stage} questions or approved Domain blueprint for "${chapterTitle}" without modifying stored content.`,
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    '',
    '[BLOCK 2: STRUCTURED BUBBLE SCHEMA CONTRACT]',
    `<aura_message_bubble>{"phase":2,"mode":"feedback_chat","status":"answered","heading":"${stage} Phase 2 Diagnostic: <Concise Heading>","overview":"2–3 sentences directly answering the teacher’s question.","highlights":[{"label":"<Question / Bloom Point>","summary":"Specific explanation grounded in the chapter content and psychometric rules."}],"nextActionPrompt":"Ask if you would like to refine any specific question, distractor, or explanation, or review the generated items in Review Mode."}</aura_message_bubble>`,
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    formatChapterOutlineContentAndCommentsForAssessment(status, { chapterTitle, maxChars: 7000 }),
    ...(context.userPrompt?.trim() ? [`\n- Teacher Question: "${context.userPrompt.trim()}"`] : []),
    '',
    'Emit `<aura_message_bubble>...</aura_message_bubble>` followed immediately by `<aura_action>{"intent":"conversation"}</aura_action>`.',
  ].join('\n');
}
