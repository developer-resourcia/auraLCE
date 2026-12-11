import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatChapterOutlineContentAndCommentsForAssessment,
  type AssessmentPhase1PromptContext,
} from '../../../Framework/shared';

export function buildAssessmentPhase1ChatPrompt(context: AssessmentPhase1PromptContext): string {
  const stage = context.stage || 'Practice';
  const snap = context.targetSnapshot;
  const status = snap?.assessmentSourceStatus;
  const chapterTitle = snap?.chapterTitle || 'Selected Chapter';
  const existingDomains = context.existingDomains ?? (status?.existingPhase1Domains as any[]) ?? [];

  return [
    '[BLOCK 1: SYSTEM ROLE & READ-ONLY PHASE 1 ASSESSMENT CONSULTATION]',
    `You are the Aura Assessment Engine executing a Read-Only ${stage} Phase 1 Domain Consultation for Chapter "${chapterTitle}".`,
    'Answer the teacher’s question by citing exact Examinable Domains, conceptual `sections`, `bloomBreakdown` tiers, and Chapter Topic `content` & `comment` directives — without mutating the Phase 1 report.',
    '- DO NOT emit `<aura_assessment_phase1_domains>` in this read-only consultation turn.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    '',
    '[BLOCK 2: STRUCTURED BUBBLE SCHEMA CONTRACT]',
    '<aura_message_bubble>',
    '{',
    '  "phase": 1,',
    '  "mode": "feedback_chat",',
    '  "status": "answered",',
    `  "heading": "${stage} Phase 1 Diagnostic: <Concise Topic or Domain Heading>",`,
    '  "overview": "2–3 sentences directly answering the teacher’s question with evidence from the active Domains and Chapter Topics.",',
    '  "highlights": [',
    '    { "label": "<Domain / Section / Bloom Tier>", "summary": "Specific explanation citing exact Domain sections, Bloom rationale, or Topic directives." }',
    '  ],',
    `  "nextActionPrompt": "Tell me if you would like to edit any Domain’s sections, question count, or Bloom breakdown, or click Approve on a Domain Card to generate its ${stage} questions in Phase 2."`,
    '}',
    '</aura_message_bubble>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    '[BLOCK 3: DYNAMIC CONTEXT]',
    `- Active Phase 1 Domains JSON:\n${JSON.stringify(existingDomains, null, 2)}`,
    formatChapterOutlineContentAndCommentsForAssessment(status, { chapterTitle, maxChars: 8000 }),
    ...(context.userPrompt?.trim() ? [`\n- Teacher Question: "${context.userPrompt.trim()}"`] : []),
    '',
    '[BLOCK 4: FINAL OUTPUT TRIGGER]',
    'Emit `<aura_message_bubble>...</aura_message_bubble>` followed immediately by `<aura_action>{"intent":"conversation"}</aura_action>`.',
  ].join('\n');
}
