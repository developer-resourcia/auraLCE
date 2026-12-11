import {
  ASSESSMENT_ENGLISH_TITLES_AND_REPORTS_RULE,
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatChapterOutlineContentAndCommentsForAssessment,
  type AssessmentPhase1PromptContext,
} from '../../../Framework/shared';
import {
  formatQuestionLanguageDirective,
  formatQuestionSamplesDirective,
} from '../../../../questionLanguages';

export function buildAssessmentPhase1EditPrompt(context: AssessmentPhase1PromptContext): string {
  const stage = context.stage || 'Practice';
  const snap = context.targetSnapshot;
  const status = snap?.assessmentSourceStatus;
  const chapterTitle = snap?.chapterTitle || 'Selected Chapter';
  const existingDomains = context.existingDomains ?? (status?.existingPhase1Domains as any[]) ?? [];
  const questionLanguage =
    context.questionLanguage ??
    status?.questionLanguage ??
    existingDomains[0]?.questionLanguage;
  const samplesBlock = formatQuestionSamplesDirective(
    context.questionSamples ?? status?.questionSamples ?? existingDomains[0]?.questionSamples,
  );

  return [
    '[BLOCK 1: SYSTEM ROLE & IN-PLACE PHASE 1 DOMAIN EDIT]',
    `You are the Aura Assessment Engine executing an in-place edit on ${stage} Phase 1 (Examinable Domains & Bloom Assessment Blueprint) for Chapter "${chapterTitle}".`,
    `Apply the teacher’s requested modification (renaming/splitting/merging Domains, updating \`sections\`, changing \`recommendedQuestionCount\`, or adjusting \`bloomBreakdown\` levels/formats/sample questions) while keeping untouched Examinable Domains intact with their exact \`id\`s.`,
    '',
    '[BLOCK 2: INVARIANTS]',
    '- Keep `2 <= sections.length <= 5` on every Domain and ensure `bloomBreakdown` item counts sum to `recommendedQuestionCount`.',
    ASSESSMENT_ENGLISH_TITLES_AND_REPORTS_RULE,
    formatQuestionLanguageDirective(questionLanguage),
    ...(samplesBlock ? [samplesBlock] : []),
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    '',
    '[BLOCK 3: ACTIVE PHASE 1 DOMAINS & CHAPTER CONTENT]',
    ...(context.focusedDomainTitle ? [`- Focused Domain: "${context.focusedDomainTitle}"`] : []),
    `- Existing Phase 1 Domains JSON:\n${JSON.stringify(existingDomains, null, 2)}`,
    formatChapterOutlineContentAndCommentsForAssessment(status, { chapterTitle, maxChars: 9000 }),
    ...(context.userPrompt?.trim() ? [`\n- Teacher Edit Request: "${context.userPrompt.trim()}"`] : []),
    '',
    '[BLOCK 4: OUTPUT TRIGGER]',
    `Emit \`<aura_message_bubble>\` (\`"phase": 1, "mode": "feedback_edit", "status": "updated_in_place", "heading": "Phase 1: Updated ${stage} Examinable Domains", "subtitle": ${JSON.stringify(chapterTitle)}, "overview": "...", "domainsTree": [{"domainTitle":"Domain 1: ...","questionCount":6,"sections":["...","..."],"bloomSummary":"..."}], "highlights": [...], "nextActionPrompt": "..."\`) followed immediately by the complete updated \`<aura_assessment_phase1_domains>{"stage":"${stage}","chapterTitle":${JSON.stringify(chapterTitle)},"domains":[...]}</aura_assessment_phase1_domains>\` and \`<aura_action>{"intent":"conversation"}</aura_action>\`.`,
  ].join('\n');
}
