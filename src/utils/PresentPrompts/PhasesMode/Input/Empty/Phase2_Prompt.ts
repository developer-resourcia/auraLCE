import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  buildPresentPhase2GenerationSpec,
  type PresentPhase2PromptContext,
} from '../../../Framework/shared';

export function buildPresentPhase2EmptyPrompt(context: PresentPhase2PromptContext): string {
  const status = context.targetSnapshot?.presentSourceStatus;
  const seg =
    context.approvedSegment ??
    (status?.approvedStoryboardReport as any) ??
    null;
  const spec = seg ? buildPresentPhase2GenerationSpec(seg, status) : null;

  return [
    '[BLOCK 1: PRESENT PHASE 2 GENERATION PROPOSAL (APPROVED SEGMENT STORYBOARD)]',
    `Prepare the Phase 2 Present generation proposal for Segment${seg ? ` "${seg.title}"` : ''}.`,
    ...(spec ? ['APPROVED PHASE 1 STORYBOARD & SEGMENT SOURCE TO LOCK INTO `refinedPrompt`:', spec.refinedPrompt] : []),
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    `Emit \`<aura_message_bubble>{"phase":2,"mode":"input_empty","status":"ready_to_generate","heading":"Phase 2: Present Generation","subtitle":${JSON.stringify(seg?.title || 'Selected Segment')},"overview":"...","highlights":[],"nextActionPrompt":"..."}</aura_message_bubble>\` followed by \`<aura_action>{"intent":"confirm_generation","stage":"Present","summary":"This proposal will ...","proposal":{"title":"Phase 2: Present Generation","subtitle":${JSON.stringify(seg?.title || 'Selected Segment')},"summary":"This proposal will ...","objective":"...","breakdown":[...],"approach":[...]},"refinedPrompt":"..."}</aura_action>\`.`,
  ].join('\n');
}
