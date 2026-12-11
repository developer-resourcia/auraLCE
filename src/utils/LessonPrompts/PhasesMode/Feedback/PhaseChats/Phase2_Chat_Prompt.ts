import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatTopicSourceForLesson,
  type LessonPhase2PromptContext,
} from '../../../Framework/shared';

export function buildLessonPhase2ChatPrompt(context: LessonPhase2PromptContext): string {
  const status = context.targetSnapshot?.lessonSourceStatus;
  return [
    '[BLOCK 1: READ-ONLY LESSON PHASE 2 CONSULTATION]',
    'Answer the teacher’s question in English about the generated Lesson videos, read slides, embeds, or practice questions without mutating stored content.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    formatTopicSourceForLesson(status, { maxChars: 7500 }),
    ...(context.userPrompt?.trim() ? [`\n- Teacher Question: "${context.userPrompt.trim()}"`] : []),
    'Emit `<aura_message_bubble>{"phase":2,"mode":"feedback_chat","status":"answered","heading":"Lesson Phase 2 Diagnostic: ...","overview":"...","highlights":[{"label":"...","summary":"..."}],"nextActionPrompt":"..."}</aura_message_bubble>` followed by `<aura_action>{"intent":"conversation"}</aura_action>`.',
  ].join('\n');
}
