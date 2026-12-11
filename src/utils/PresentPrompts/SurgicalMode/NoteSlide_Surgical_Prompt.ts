import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  formatTopicSegmentsForPresent,
  type PresentSurgicalPromptContext,
} from '../Framework/shared';

export function buildNoteSlideSurgicalPrompt(context: PresentSurgicalPromptContext): string {
  const kind = context.targetKind || 'note';
  const labelMap: Record<string, string> = {
    note: 'Note Slide',
    image_annotation: 'Image & Annotation',
    video: 'Video',
    embed: 'Interactive Embed',
    practice_question: 'Practice Question',
  };
  const targetLabel = labelMap[kind] || 'Note Slide';
  const segTitle =
    context.targetSnapshot?.segmentTitle ||
    context.targetSnapshot?.presentSourceStatus?.selectedSegmentTitle ||
    'Selected Segment';

  return [
    `[BLOCK 1: SURGICAL PRESENT ${targetLabel.toUpperCase()} MODIFICATION]`,
    `Modify ONLY the targeted ${targetLabel} item(s) in \`Aura_Segments.presentation\` for Segment "${segTitle}". Preserve every untouched list (\`notes\`, \`images\`, \`videos\`, \`embeds\`, \`practiceQuestions\`) and untouched item \`id\`s verbatim.`,
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    formatTopicSegmentsForPresent(context.targetSnapshot?.presentSourceStatus, { maxChars: 6500 }),
    ...(context.userPrompt?.trim() ? [`Teacher Surgical Instruction: "${context.userPrompt.trim()}"`] : []),
    `Emit \`<aura_message_bubble>{"phase":"surgical","targetLevel":"${targetLabel}","mode":"surgical_${kind}","status":"awaiting_review","heading":"Present Surgical ${targetLabel} Edit","subtitle":${JSON.stringify(segTitle)},"overview":"...","surgicalHighlights":[{"label":"Targeted ${targetLabel}","summary":"..."},{"label":"Untouched Presentation Items Locked","summary":"All other slides, media, and checkpoints remain unchanged."}],"nextActionPrompt":"Review the surgical proposal below and click Approve & Generate."}</aura_message_bubble>\` followed immediately by \`<aura_action>{"intent":"confirm_generation","stage":"Present","summary":"This proposal will surgically update ...","proposal":{"title":"Present Surgical ${targetLabel} Edit","subtitle":${JSON.stringify(segTitle)},"summary":"This proposal will surgically update ...","objective":"...","breakdown":[{"label":"Step 1: ...","count":"...","details":"Point 1\\nPoint 2"}],"approach":[{"label":"Strict Blast-Radius Lock","count":"${targetLabel}","details":"Update only targeted item(s)\\nKeep all other lists verbatim"}]},"refinedPrompt":"..."}</aura_action>\`.`,
  ].join('\n');
}
