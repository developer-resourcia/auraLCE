import {
  PRESENT_ENGLISH_TITLES_AND_REPORTS_RULE,
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatPresentLanguageDirective,
  formatPresentSamplesDirective,
  formatTopicSegmentsForPresent,
  type PresentPhase1PromptContext,
} from '../../../Framework/shared';

export function buildPresentPhase1EditPrompt(context: PresentPhase1PromptContext): string {
  const status = context.targetSnapshot?.presentSourceStatus;
  const partTitle = status?.partTitle || 'Selected Topic';
  const chapterTitle = context.targetSnapshot?.chapterTitle || 'Selected Chapter';
  const existing = context.existingSegments ?? (status?.existingPhase1Storyboards as any[]) ?? [];

  return [
    '[BLOCK 1: IN-PLACE PHASE 1 PRESENT STORYBOARD EDIT]',
    `Apply the teacher’s requested modification to the Phase 1 Segment Presentation Storyboard(s) for "${partTitle}" while keeping untouched Segments intact with their exact \`id\` and \`title\`.`,
    '- Preserve and author complete `imagePrompt` specs on `"kind": "image"` items and self-contained single-segment `.html` interactive simulator `embedPrompt` specs on `"kind": "embed"` items (80–160 words in English: segment-only visual model, left/bottom controls in a fluid non-scrolling `100vw × 100vh` flex/grid layout with `min-height: 0` + `clamp()` sizing and right-drawer clearance, real-time visual feedback + reset, and NO multi-segment tabs, curriculum note walls, or quizzes).',
    PRESENT_ENGLISH_TITLES_AND_REPORTS_RULE,
    formatPresentLanguageDirective(context.contentLanguage ?? status?.contentLanguage),
    formatPresentSamplesDirective(context.presentationSamples ?? status?.presentationSamples),
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    ...(context.focusedSegmentTitle ? [`- Focused Segment: "${context.focusedSegmentTitle}"`] : []),
    `- Existing Phase 1 Segment Storyboards JSON:\n${JSON.stringify(existing, null, 2)}`,
    formatTopicSegmentsForPresent(status, { maxChars: 9000 }),
    ...(context.userPrompt?.trim() ? [`\n- Teacher Edit Request: "${context.userPrompt.trim()}"`] : []),
    '',
    `Emit \`<aura_message_bubble>\` (\`"phase": 1, "mode": "feedback_edit", "status": "updated_in_place", "heading": "Phase 1: Updated Present Storyboards", "subtitle": ${JSON.stringify(partTitle)}, ..."\`) followed immediately by \`<aura_present_phase1_segments>{"partTitle":${JSON.stringify(partTitle)},"chapterTitle":${JSON.stringify(chapterTitle)},"segments":[...]}</aura_present_phase1_segments>\` and \`<aura_action>{"intent":"conversation"}</aura_action>\`.`,
  ].join('\n');
}
