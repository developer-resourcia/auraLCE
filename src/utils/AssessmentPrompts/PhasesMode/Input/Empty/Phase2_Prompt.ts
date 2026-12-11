import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  buildAssessmentPhase2GenerationSpec,
  type AssessmentPhase2PromptContext,
} from '../../../Framework/shared';
import { buildPracticeStep1EngineDirections } from '../../../../practiceQuestionEngine';
import { buildQuizStep1EngineDirections } from '../../../../quizQuestionEngine';

export function buildAssessmentPhase2EmptyPrompt(context: AssessmentPhase2PromptContext): string {
  const stage = context.stage || 'Practice';
  const snap = context.targetSnapshot;
  const status = snap?.assessmentSourceStatus;
  const domain =
    context.approvedDomain ??
    (status?.approvedDomainReport as any) ??
    null;
  const step1Directions =
    stage === 'Quiz'
      ? buildQuizStep1EngineDirections(snap)
      : buildPracticeStep1EngineDirections(snap);
  const spec = domain ? buildAssessmentPhase2GenerationSpec(domain, status) : null;

  return [
    '[BLOCK 1: PHASE 2 QUESTION GENERATION PROPOSAL (APPROVED EXAMINABLE DOMAIN)]',
    `You are executing ${stage} Phase 2 (Question Generation for Approved Examinable Domain${domain ? ` "${domain.title}"` : ''}).`,
    step1Directions,
    ...(spec
      ? [
          '',
          'APPROVED PHASE 1 DOMAIN BLUEPRINT & CHAPTER CONTENT TO LOCK INTO `refinedPrompt`:',
          spec.refinedPrompt,
        ]
      : []),
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    '',
    'Emit `<aura_message_bubble>{"phase":2,"mode":"input_empty","status":"ready_to_generate","heading":"Phase 2: ' +
      stage +
      ' Questions","subtitle":' +
      JSON.stringify(domain?.title || 'Selected Domain') +
      ',"overview":"...","highlights":[],"nextActionPrompt":"..."}</aura_message_bubble>` followed by `<aura_action>{"intent":"confirm_generation","stage":"' +
      stage +
      '","summary":"...","proposal":{"title":"Phase 2: ' +
      stage +
      ' Questions","subtitle":' +
      JSON.stringify(domain?.title || 'Selected Domain') +
      ',"summary":"...","breakdown":[...],"approach":[...]},"refinedPrompt":"..."}</aura_action>`.',
  ].join('\n');
}
