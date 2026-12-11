import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  type LessonPhase1PromptContext,
} from '../../../Framework/shared';

export function buildLessonSetupClarifyPrompt(context: LessonPhase1PromptContext): string {
  const partTitle = context.targetSnapshot?.lessonSourceStatus?.partTitle || 'Selected Topic';
  return [
    '[BLOCK 1: LESSON PHASE 1 PRE-SETUP GATE (VIDEO UPLOAD & TRANSCRIPTION REQUIRED)]',
    `Before executing Lesson Phase 1 for Topic "${partTitle}", ask the teacher to upload one or more Lesson Video(s) in the Mediator setup card so Aura can transcribe their audio, and confirm the Lesson & Question Language.`,
    '- DO NOT emit `<aura_lesson_phase1_report>` and DO NOT emit `confirm_generation`.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    `Emit \`<aura_message_bubble>{"phase":1,"mode":"clarify_setup","status":"awaiting_input","heading":"Phase 1: Required Lesson Setup","subtitle":${JSON.stringify(partTitle)},"overview":"Upload your lesson video(s) below so Aura can transcribe their audio and build the Phase 1 Lesson Blueprint.","highlights":[],"nextActionPrompt":"Upload your video(s) and confirm language in the active card below."}</aura_message_bubble>\` followed immediately by \`<aura_action>{"intent":"conversation"}</aura_action>\`.`,
  ].join('\n');
}
