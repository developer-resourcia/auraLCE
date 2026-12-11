import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatChapterOutlineContentAndCommentsForAssessment,
  type AssessmentPhase1PromptContext,
} from '../../../Framework/shared';

export function buildAssessmentQuestionCountClarifyPrompt(
  context: AssessmentPhase1PromptContext,
): string {
  const stage = context.stage || 'Practice';
  const snap = context.targetSnapshot;
  const status = snap?.assessmentSourceStatus;
  const chapterTitle = snap?.chapterTitle || 'Selected Chapter';
  const topicTitles = (status?.chapterTopicContents ?? [])
    .map(tp => tp.title)
    .filter(Boolean);

  return [
    '[BLOCK 1: SYSTEM ROLE & QUESTION-COUNT CLARIFICATION GATE]',
    `You are the Aura Assessment Engine for **${stage}** on Chapter **"${chapterTitle}"**.`,
    `The teacher asked to set or prepare ${stage} questions without specifying the **total number of questions for the chapter**.`,
    `HARD GATE: Before generating Phase 1 Examinable Domains, you MUST first ask the teacher for the **total number of ${stage} questions for "${chapterTitle}"** (strictly the chapter total — NEVER ask for a per-domain count here; Aura will analyze the chapter total to suggest each domain's share in Phase 1).`,
    '',
    '[BLOCK 2: STRICT OUTPUT RULES FOR THIS CLARIFICATION TURN]',
    '- DO NOT emit `<aura_assessment_phase1_domains>` in this turn.',
    '- DO NOT emit `"intent": "confirm_generation"` — you MUST end with `<aura_action>{"intent":"conversation"}</aura_action>`.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    `- Emit a structured \`<aura_message_bubble>\` (\`"phase": 1, "mode": "clarify_count", "status": "awaiting_input"\`) whose \`overview\` asks **how many ${stage} questions** the teacher wants to set in total for **"${chapterTitle}"**, with structured \`highlights\` showing the chapter’s topic scope and explaining how Aura will divide that chapter total into suggested domain shares.`,
    '',
    '[BLOCK 3: FIXED STRUCTURED BUBBLE SCHEMA CONTRACT]',
    '<aura_message_bubble>',
    '{',
    '  "phase": 1,',
    '  "mode": "clarify_count",',
    '  "status": "awaiting_input",',
    '  "heading": "Phase 1: Required Question Count",',
    `  "subtitle": ${JSON.stringify(chapterTitle)},`,
    `  "overview": "Before building the Phase 1 Examinable Domains blueprint for ${stage} in \\"${chapterTitle}\\", please confirm how many ${stage} questions you would like to set in total for this chapter.",`,
    '  "highlights": [',
    ...(topicTitles.length > 0
      ? [
          `    { "label": "Chapter Scope (${topicTitles.length} Topics)", "summary": ${JSON.stringify(topicTitles.slice(0, 5).join(', '))} },`,
        ]
      : []),
    `    { "label": "Total Chapter Question Count", "summary": "Enter the total number of ${stage} questions for the entire chapter (for example, 10, 15, or 20 questions)." },`,
    '    { "label": "Question Language (Stems & Options Only)", "summary": "Defaults to Same as Content, or choose English, French, Spanish, etc. (applies strictly to question stems and distractors; domain titles, reports, and explanations remain in English)." },',
    '    { "label": "Question Samples (Optional)", "summary": "Optionally upload or paste sample questions so Aura strictly mirrors your preferred question style and format." }',
    '  ],',
    `  "nextActionPrompt": "Enter the total number of ${stage} questions for this chapter in the active field below to generate the Phase 1 Examinable Domains blueprint."`,
    '}',
    '</aura_message_bubble>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    '[BLOCK 4: CHAPTER SNAPSHOT]',
    formatChapterOutlineContentAndCommentsForAssessment(status, {
      chapterTitle,
      maxChars: 3500,
    }),
    ...(context.userPrompt?.trim() ? [`\n- Teacher Message: "${context.userPrompt.trim()}"`] : []),
    '',
    '[BLOCK 5: FINAL OUTPUT TRIGGER]',
    `Emit \`<aura_message_bubble>...</aura_message_bubble>\` asking how many ${stage} questions to set, followed immediately by \`<aura_action>{"intent":"conversation"}</aura_action>\`.`,
  ].join('\n');
}
