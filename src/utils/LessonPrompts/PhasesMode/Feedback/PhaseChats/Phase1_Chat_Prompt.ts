import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatTopicSourceForLesson,
  type LessonPhase1PromptContext,
} from '../../../Framework/shared';

export function buildLessonPhase1ChatPrompt(context: LessonPhase1PromptContext): string {
  const status = context.targetSnapshot?.lessonSourceStatus;
  const partTitle = status?.partTitle || 'Selected Topic';
  const existing = context.existingReport ?? (status?.existingPhase1Report as any) ?? null;
  const compactExisting =
    existing && typeof existing === 'object'
      ? (() => {
          const {
            uploadedVideos: _uv,
            uploadedImages: _ui,
            uploadedEmbeds: _ue,
            ...rest
          } = existing as Record<string, any>;
          return {
            ...rest,
            ...(Array.isArray(rest.videoPlans)
              ? {
                  videoPlans: rest.videoPlans.map(({ transcript: _tr, ...vp }: any) => vp),
                }
              : {}),
          };
        })()
      : null;

  return [
    '[BLOCK 1: READ-ONLY LESSON PHASE 1 BLUEPRINT CONSULTATION]',
    `Answer the teacher’s question about the active Phase 1 Lesson Blueprint for "${partTitle}" in English without mutating the report.`,
    '- DO NOT emit `<aura_lesson_phase1_report>` in this read-only consultation turn.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    ...(compactExisting ? [`- Active Phase 1 Lesson Blueprint JSON:\n${JSON.stringify(compactExisting, null, 2)}`] : []),
    formatTopicSourceForLesson(status, { maxChars: 28000 }),
    ...(context.userPrompt?.trim() ? [`\n- Teacher Question: "${context.userPrompt.trim()}"`] : []),
    '',
    `Emit \`<aura_message_bubble>{"phase":1,"mode":"feedback_chat","status":"answered","heading":"Lesson Phase 1 Diagnostic: <Concise Heading>","overview":"...","highlights":[{"label":"...","summary":"..."}],"nextActionPrompt":"..."}</aura_message_bubble>\` followed immediately by \`<aura_action>{"intent":"conversation"}</aura_action>\`.`,
  ].join('\n');
}
