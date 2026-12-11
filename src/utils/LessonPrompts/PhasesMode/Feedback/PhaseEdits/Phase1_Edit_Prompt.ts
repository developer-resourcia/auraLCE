import {
  LESSON_ENGLISH_TITLES_AND_REPORTS_RULE,
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatLessonLanguageDirective,
  formatTopicSourceForLesson,
  type LessonPhase1PromptContext,
} from '../../../Framework/shared';

export function buildLessonPhase1EditPrompt(context: LessonPhase1PromptContext): string {
  const status = context.targetSnapshot?.lessonSourceStatus;
  const partTitle = status?.partTitle || 'Selected Topic';
  const existing =
    context.existingReport ?? (status?.existingPhase1Report as any) ?? null;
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
    '[BLOCK 1: IN-PLACE PHASE 1 LESSON BLUEPRINT EDIT]',
    `Apply the teacher’s requested modification to the Phase 1 Lesson Blueprint for "${partTitle}" while preserving the ordered structure and the ZERO-DROP Related-Merge vs. Unrelated-Split rule: untouched \`videoPlans\` (strictly isolated to each single video’s transcript), \`"kind": "image"\` \`imagePrompt\` + \`potentialAnnotations\` (merged when video transcripts and Topic Content/Comment align; >= 2 separate Topic + Video-Transcript image items when they diverge; no questions inside image items), annotation-assessing \`readQuestionsSummary\` + \`sampleReadQuestions\` (strictly checking whether students read each image's annotations), \`"kind": "embed"\` fluid single-file \`.html\` simulator \`embedPrompt\` specs (merged when aligned; >= 2 separate Topic + Video-Transcript simulators when divergent), and \`practiceQuestionsSummary\` + \`samplePracticeQuestions\` actively covering BOTH all video transcripts AND Topic Content/Comment.`,
    LESSON_ENGLISH_TITLES_AND_REPORTS_RULE,
    formatLessonLanguageDirective(context.contentLanguage ?? status?.contentLanguage),
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    ...(compactExisting ? [`- Existing Phase 1 Lesson Blueprint JSON:\n${JSON.stringify(compactExisting, null, 2)}`] : []),
    formatTopicSourceForLesson(status, { maxChars: 36000 }),
    ...(context.userPrompt?.trim() ? [`\n- Teacher Edit Request: "${context.userPrompt.trim()}"`] : []),
    '',
    `Emit \`<aura_message_bubble>\` (\`"phase": 1, "mode": "feedback_edit", "status": "updated_in_place", "heading": "Phase 1: Updated Lesson Blueprint", "subtitle": ${JSON.stringify(partTitle)}, ...\`) followed immediately by the complete updated \`<aura_lesson_phase1_report>{...}</aura_lesson_phase1_report>\` and \`<aura_action>{"intent":"conversation"}</aura_action>\`.`,
  ].join('\n');
}
