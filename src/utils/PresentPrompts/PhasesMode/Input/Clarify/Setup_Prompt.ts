import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatTopicSegmentsForPresent,
  type PresentPhase1PromptContext,
} from '../../../Framework/shared';

export function buildPresentSetupClarifyPrompt(context: PresentPhase1PromptContext): string {
  const status = context.targetSnapshot?.presentSourceStatus;
  const partTitle = status?.partTitle || context.targetSnapshot?.partTitle || 'Selected Topic';
  const segTitles = (status?.segments ?? []).map(s => s.title).filter(Boolean);

  return [
    '[BLOCK 1: SYSTEM ROLE & PRESENTATION SETUP CLARIFICATION GATE]',
    `You are the Aura Presentation Engine for **Present** on Topic **"${partTitle}"**.`,
    'The teacher asked to prepare segment presentations without specifying the **number of checkpoint questions per segment**.',
    'HARD GATE: Before generating Phase 1 Segment Storyboards, ask the teacher to confirm their presentation setup in the active card below.',
    '- DO NOT emit `<aura_present_phase1_segments>` in this turn.',
    '- DO NOT emit `"intent": "confirm_generation"` — end with `<aura_action>{"intent":"conversation"}</aura_action>`.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    '',
    '[BLOCK 2: FIXED STRUCTURED BUBBLE SCHEMA CONTRACT]',
    '<aura_message_bubble>',
    '{',
    '  "phase": 1,',
    '  "mode": "clarify_setup",',
    '  "status": "awaiting_input",',
    '  "heading": "Phase 1: Required Presentation Setup",',
    `  "subtitle": ${JSON.stringify(partTitle)},`,
    `  "overview": "Before building the Phase 1 Segment Presentation Storyboards for \\"${partTitle}\\", please confirm how many checkpoint questions per segment you would like to include and the slide & question language.",`,
    '  "highlights": [',
    ...(segTitles.length > 0
      ? [
          `    { "label": "Segments in Scope (${segTitles.length})", "summary": ${JSON.stringify(segTitles.join(', '))} },`,
        ]
      : []),
    '    { "label": "Checkpoint Questions per Segment", "summary": "Choose 0 (slides only) or 2–4 in-segment micro-check questions per segment." },',
    '    { "label": "Slide & Annotation Language", "summary": "Defaults to Same as Content, or select English, French, Spanish, etc. (explanations and reports remain in English)." }',
    '  ],',
    '  "nextActionPrompt": "Configure your presentation setup in the active card below to generate the Phase 1 Segment Storyboards."',
    '}',
    '</aura_message_bubble>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    formatTopicSegmentsForPresent(status, { maxChars: 3500 }),
  ].join('\n');
}
