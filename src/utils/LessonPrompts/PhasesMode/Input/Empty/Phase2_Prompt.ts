import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  buildLessonPhase2GenerationSpec,
  type LessonPhase2PromptContext,
} from '../../../Framework/shared';

export function buildLessonPhase2EmptyPrompt(context: LessonPhase2PromptContext): string {
  const status = context.targetSnapshot?.lessonSourceStatus;
  const report =
    context.approvedReport ??
    (status?.approvedPhase1Report as any) ??
    null;
  const spec = report ? buildLessonPhase2GenerationSpec(report, status) : null;
  const partTitle = report?.partTitle || status?.partTitle || 'Selected Topic';

  return [
    '[BLOCK 1: LESSON PHASE 2 GENERATION PROPOSAL (APPROVED LESSON BLUEPRINT)]',
    `Prepare the Phase 2 Lesson generation proposal for Topic "${partTitle}".`,
    ...(spec ? ['APPROVED PHASE 1 LESSON BLUEPRINT & MULTIMEDIA TO LOCK INTO `refinedPrompt`:', spec.refinedPrompt] : []),
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    `Emit \`<aura_message_bubble>{"phase":2,"mode":"input_empty","status":"ready_to_generate","heading":"Phase 2: Lesson Generation","subtitle":${JSON.stringify(partTitle)},"overview":"...","highlights":[],"nextActionPrompt":"..."}</aura_message_bubble>\` followed by \`<aura_action>{"intent":"confirm_generation","stage":"Lesson","summary":"This proposal will ...","proposal":{"title":"Phase 2: Lesson Generation","subtitle":${JSON.stringify(partTitle)},"summary":"This proposal will ...","objective":"...","breakdown":[...],"approach":[...]},"refinedPrompt":"..."}</aura_action>\`.`,
  ].join('\n');
}
