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

export function buildAssessmentPhase1ExistingPrompt(context: AssessmentPhase1PromptContext): string {
  const stage = context.stage || 'Practice';
  const snap = context.targetSnapshot;
  const status = snap?.assessmentSourceStatus;
  const chapterTitle = snap?.chapterTitle || 'Selected Chapter';
  const existingCount = status?.existingQuestionCount ?? 0;
  const reqCount = context.requestedQuestionCount ?? status?.requestedQuestionCount ?? null;
  const questionLanguage = context.questionLanguage ?? status?.questionLanguage;
  const samplesBlock = formatQuestionSamplesDirective(
    context.questionSamples ?? status?.questionSamples,
  );
  const subjectAndGrade =
    [snap?.subjectName?.trim(), snap?.className?.trim()].filter(Boolean).join(' — ') ||
    'Active Curriculum Subject';

  return [
    '[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]',
    `You are the Aura Assessment Engine executing ${stage} Phase 1 (Existing-Bank Audit & Examinable Domains Blueprint).`,
    `Your single responsibility in this turn is to cross-reference the Chapter’s Topic \`content\` + \`comment\` directives against the ${existingCount} existing ${stage} question(s) in \`context.target.currentSummary\`, identify all **2 to 5 Examinable Domains** (highlighting existing coverage vs. missing Bloom/topic gaps), and emit \`<aura_message_bubble>\` followed by \`<aura_assessment_phase1_domains>\` and \`<aura_action>{"intent":"conversation"}</aura_action>\`.`,
    '',
    '[BLOCK 2: TRI-SOURCE ASSESSMENT AUDIT GUARDRAILS]',
    '- Partition the Chapter into `2 to 5` distinct Examinable Domains (`2 <= sections.length <= 5` per Domain).',
    '- Audit `context.target.currentSummary` to note in `warnings` and `summary` which Examinable Domains or Bloom levels are already covered vs. under-tested so approving a Domain in Phase 2 generates fresh, non-duplicative items.',
    '- Populate full `bloomBreakdown` (`bloomLevel`, `questionCount`, `formats`, `whatIsAssessed`, `understandingProbed`, `sampleQuestions`) for each Domain.',
    `- ${formatQuestionLanguageDirective(questionLanguage)}`,
    ...(samplesBlock ? [samplesBlock] : []),
    ...(reqCount
      ? [
          `- TEACHER-SPECIFIED CHAPTER TOTAL MANDATE: Allocate **EXACTLY ${reqCount.count} total ${stage} question(s) across all Examinable Domains** as suggested domain shares so the sum of \`recommendedQuestionCount\` across all Domains equals **${reqCount.count}**.`,
        ]
      : []),
    ASSESSMENT_ENGLISH_TITLES_AND_REPORTS_RULE,
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    '',
    '[BLOCK 3: DYNAMIC CHAPTER CONTENT & EXISTING BANK CONTEXT]',
    `- Subject & Grade: ${subjectAndGrade}`,
    `- Active Chapter: "${chapterTitle}" (${existingCount} existing ${stage} question(s) in \`context.target.currentSummary\`)`,
    formatChapterOutlineContentAndCommentsForAssessment(status, { chapterTitle }),
    ...(context.userPrompt?.trim() ? [`\n- Teacher Instruction: "${context.userPrompt.trim()}"`] : []),
    '',
    '[BLOCK 4: OUTPUT ENVELOPE]',
    `Emit \`<aura_message_bubble>\` (\`"phase": 1, "mode": "input_existing", "status": "awaiting_review", "heading": "Phase 1: ${stage} Bank Audit & Examinable Domains", "subtitle": ${JSON.stringify(chapterTitle)}, "overview": "...", "domainsTree": [{"domainTitle":"Domain 1: ...","questionCount":6,"sections":["...","..."],"bloomSummary":"..."}], "highlights": [...], "nextActionPrompt": "..."\`) followed immediately by \`<aura_assessment_phase1_domains>{"stage":"${stage}","chapterTitle":${JSON.stringify(chapterTitle)},"domains":[...]}</aura_assessment_phase1_domains>\` and \`<aura_action>{"intent":"conversation"}</aura_action>\`.`,
  ].join('\n');
}
