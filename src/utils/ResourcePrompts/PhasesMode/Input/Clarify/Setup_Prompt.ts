import type { EngineTargetSnapshot } from '../../../../engineContextSnapshot';
import { STRICT_MESSAGE_BUBBLE_SYNTAX_RULE } from '../../../Framework/shared';

export function buildResourceSetupClarifyPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  const status = targetSnapshot?.resourceSourceStatus;
  const chapterTitle =
    status?.chapterTitle || targetSnapshot?.chapterTitle || 'Selected Chapter';
  const topicTitles = (status?.chapterTopicTitles ?? []).filter(Boolean);

  return [
    '[BLOCK 1: SYSTEM ROLE & RESOURCE SETUP CLARIFICATION GATE]',
    `You are the Aura Resource Engine for **Resource** on Chapter **"${chapterTitle}"**.`,
    'The teacher asked to build or plan a chapter resource without first confirming **which Cartridge** the resource should be based on and its **Content Language**.',
    'HARD GATE: Before proposing or generating chapter resource sections, ask the teacher to confirm their cartridge and content language in the active setup card below.',
    '- DO NOT emit `"intent": "confirm_generation"` in this turn; end strictly with `<aura_action>{"intent":"conversation"}</aura_action>`.',
    '- Put `"Topics in Scope"` strictly inside `"stats"` (NEVER list `"Topics in Scope"` or individual topic names inside `"highlights"` / Breakdown).',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    '',
    '[BLOCK 2: FIXED STRUCTURED BUBBLE SCHEMA CONTRACT]',
    '<aura_message_bubble>',
    '{',
    '  "phase": 1,',
    '  "mode": "clarify_setup",',
    '  "status": "awaiting_input",',
    '  "heading": "Phase 1: Required Resource Setup",',
    `  "subtitle": ${JSON.stringify(chapterTitle)},`,
    `  "overview": "Before planning and generating the chapter resource for \\"${chapterTitle}\\", please select which cartridge the resource should be based on and confirm the content language.",`,
    '  "stats": [',
    `    { "label": "Topics in Scope", "value": ${JSON.stringify(String(topicTitles.length))} },`,
    '    { "label": "Cartridge Options", "value": "3" }',
    '  ],',
    '  "highlights": [',
    '    { "label": "Step Wise Cartridge", "summary": "Worked examples with step-by-step text, image, or equation row boxes, guided practice, and section checkpoints." },',
    '    { "label": "Concept Mapping Cartridge", "summary": "Pattern slots, concept maps, mapped examples, and interactive rule-based guided practice." },',
    '    { "label": "Legacy Cartridge", "summary": "Classic chapter study guide with overview, objectives, key words, bullet-point topics, exercises, and assignments." },',
    '    { "label": "Content Language", "summary": "Defaults to Same as Content, or select English, French, Spanish, etc. (explanations and proposals remain in English)." }',
    '  ],',
    '  "nextActionPrompt": "Select a resource cartridge and content language in the active card below to continue."',
    '}',
    '</aura_message_bubble>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
  ].join('\n');
}
