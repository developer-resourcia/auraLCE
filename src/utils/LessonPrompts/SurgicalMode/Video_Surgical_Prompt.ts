import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatTopicSourceForLesson,
  type LessonSurgicalPromptContext,
} from '../Framework/shared';

export function buildLessonVideoSurgicalPrompt(context: LessonSurgicalPromptContext): string {
  const status = context.targetSnapshot?.lessonSourceStatus;
  const partTitle = status?.partTitle || 'Selected Topic';
  return [
    `[LESSON SURGICAL EDIT — VIDEO & TRANSCRIPT CHECKPOINTS ("${partTitle}")]`,
    `Modify ONLY the targeted \`videos[]\` entry or its \`questions[]\` in \`Aura_Lessons.contents\` for "${partTitle}". Preserve \`read\`, \`embed\`, \`practiceQuestions\`, and all untouched item \`id\`s verbatim.`,
    'STRICT VIDEO TRANSCRIPT RULE: Every question in `videos[i].questions` MUST be derived exclusively from `videos[i].transcript` with zero `"type"` field and an English `"explanation"`. Never invent fake video URLs.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    formatTopicSourceForLesson(status, { maxChars: 7000 }),
    ...(context.userPrompt?.trim() ? [`- Teacher Surgical Request: "${context.userPrompt.trim()}"`] : []),
    `Emit \`<aura_message_bubble>{"phase":"surgical","mode":"surgical_edit","status":"ready_to_generate","heading":"Lesson Surgical Edit","subtitle":${JSON.stringify(partTitle)},"overview":"...","surgicalHighlights":[{"label":"...","summary":"..."}],"nextActionPrompt":"..."}</aura_message_bubble>\` followed by \`<aura_action>{"intent":"confirm_generation","stage":"Lesson",...}</aura_action>\`.`,
  ].join('\n');
}
