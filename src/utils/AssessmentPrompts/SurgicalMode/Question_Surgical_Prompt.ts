import { buildPracticeStep1EngineDirections } from '../../practiceQuestionEngine';
import { buildQuizStep1EngineDirections } from '../../quizQuestionEngine';
import {
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  type AssessmentSurgicalPromptContext,
} from '../Framework/shared';

export function buildQuestionSurgicalPrompt(context: AssessmentSurgicalPromptContext): string {
  const stage = context.stage || 'Practice';
  const kind = context.targetKind || 'question';
  const targetLevelLabel =
    kind === 'distractor' ? 'Distractor' : kind === 'explanation' ? 'Explanation' : 'Question';
  const chapterTitle = context.targetSnapshot?.chapterTitle || 'Selected Chapter';
  const directions =
    stage === 'Quiz'
      ? buildQuizStep1EngineDirections(context.targetSnapshot)
      : buildPracticeStep1EngineDirections(context.targetSnapshot);
  return [
    `[BLOCK 1: SURGICAL ${stage.toUpperCase()} ${targetLevelLabel.toUpperCase()} MODIFICATION]`,
    'Modify ONLY the specific question(s) referenced by the teacher in `context.target.currentSummary`. Preserve every untouched question’s `id`, `index_id`, `type`, `question`, `options`, `correctAnswer`, and `explanation` verbatim.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    directions,
    '',
    '[BLOCK 2: DUAL-OUTPUT STRUCTURED BUBBLE + PROPOSAL CONTRACT]',
    `Emit \`<aura_message_bubble>{"phase":"surgical","targetLevel":"${targetLevelLabel}","mode":"surgical_${kind}","status":"awaiting_review","heading":"${stage} Surgical ${targetLevelLabel} Edit","subtitle":${JSON.stringify(chapterTitle)},"overview":"1–2 sentences summarizing the exact surgical ${kind} modification and confirming all untouched questions remain locked.","surgicalHighlights":[{"label":"Targeted ${targetLevelLabel} Update","summary":"Exact question ID(s) and updated ${kind} details."},{"label":"Untouched Bank Items Locked","summary":"All other ${stage} questions retain their exact IDs, stems, options, keys, and explanations."}],"nextActionPrompt":"Review the surgical proposal card below and click Approve & Generate to inspect the diff in Review Mode."}</aura_message_bubble>\` followed immediately by \`<aura_action>{"intent":"confirm_generation","stage":"${stage}","summary":"This proposal will surgically update ...","proposal":{"title":"${stage} Surgical ${targetLevelLabel} Edit","subtitle":${JSON.stringify(chapterTitle)},"summary":"This proposal will surgically update ...","objective":"...","breakdown":[{"label":"Step 1: ...","count":"...","details":"Point 1\\nPoint 2"}],"approach":[{"label":"Strict Blast-Radius Lock","count":"${targetLevelLabel} Level","details":"Update only targeted item(s)\\nKeep all other items verbatim"}]},"refinedPrompt":"..."}</aura_action>\`.`,
    ...(context.userPrompt?.trim() ? [`Teacher Surgical Instruction: "${context.userPrompt.trim()}"`] : []),
  ].join('\n');
}
