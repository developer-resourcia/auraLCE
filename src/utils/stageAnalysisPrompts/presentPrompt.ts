import type { EngineTargetSnapshot } from '../engineContextSnapshot';
import { buildStep1SourceAnalysisDirections } from '../sourceContentEngine';
import { buildStep1McqPlanningDirections } from '../mcqQualityEngine';
import { buildStep1QuestionFormatDirections } from '../questionFormatEngine';
import { buildPresentPromptForTarget } from '../PresentPrompts/Framework/PresentHandler_Prompt';

export function buildPresentAnalysisPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  if (targetSnapshot?.presentSourceStatus) {
    return [
      'STAGE: PRESENT (2-Phase Segment Presentation Workflow — Phase 1 Segment Storyboards & Phase 2 Slide/Checkpoint Generation)',
      buildPresentPromptForTarget(targetSnapshot),
    ].join('\n\n');
  }
  return [
    'STAGE: PRESENT (Segment Slide Deck & Classroom Presentation — Segment-Level Family)',
    buildStep1SourceAnalysisDirections('present', targetSnapshot),
    buildStep1McqPlanningDirections('present', targetSnapshot),
    buildStep1QuestionFormatDirections('present', targetSnapshot),
    'STEP-BY-STEP PROPOSAL BREAKDOWN & APPROACH REQUIREMENTS FOR PRESENT:',
    '- Inspect the active segment (`segmentTitle`), chapter context, and existing presentation items (`notes`, `images`, `annotations`, `videos`, `embeds`, `practiceQuestions`) in the snapshot.',
    '- Propose the presentation flow, teaching notes, visual/annotation beats, interactive embeds, and segment-scoped `practiceQuestions[]`.',
    '- For `practiceQuestions[]`: state the exact question count and source-determined mix of **Standard 4-Option MCQs**, **True/False (`["True", "False"]`)**, and **Odd-One-Out (4-Option)** anchored strictly to this segment’s slides and annotations.',
    '- Lock the slide beat plan and exact `practiceQuestions` quota into `refinedPrompt`.',
  ].join('\n');
}
