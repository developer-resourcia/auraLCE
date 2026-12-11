import type { EngineTargetSnapshot } from '../engineContextSnapshot';
import { buildStep1SourceAnalysisDirections } from '../sourceContentEngine';
import { buildStep1McqPlanningDirections } from '../mcqQualityEngine';
import { buildStep1QuestionFormatDirections } from '../questionFormatEngine';
import { buildLessonPromptForTarget } from '../LessonPrompts/Framework/LessonHandler_Prompt';

export function buildLessonAnalysisPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  if (targetSnapshot?.lessonSourceStatus) {
    return [
      'STAGE: LESSON (2-Phase Interactive Student Lesson Workflow — Phase 1 Transcript & Composite Blueprint, Phase 2 Multimedia & Question Generation)',
      buildLessonPromptForTarget(targetSnapshot),
    ].join('\n\n');
  }
  return [
    'STAGE: LESSON (Student-Facing Interactive Final Product — Final-Product Artifact Family)',
    buildStep1SourceAnalysisDirections('lesson', targetSnapshot),
    buildStep1McqPlanningDirections('lesson', targetSnapshot),
    buildStep1QuestionFormatDirections('lesson', targetSnapshot),
    'STEP-BY-STEP PROPOSAL BREAKDOWN & APPROACH REQUIREMENTS FOR LESSON:',
    '- Inspect the active Lesson’s final-product artifacts in the snapshot: `videos[]` (and each video’s `transcript`), `read[]` slides (and their `annotations[]`), `embed[]` activities, and `practiceQuestions[]`.',
    '- Clearly separate the three Lesson question scopes in `proposal.breakdown` and `refinedPrompt`:',
    '  1. **Per-Video Checkpoints (`videos[i].questions[]`)**: Derived strictly from `videos[i].transcript` (never invent a video if none exists).',
    '  2. **Read-Slide Checkpoints (`read[i].questions[]`)**: Derived strictly from `read[i]` text/visuals and `read[i].annotations[]`.',
    '  3. **End-of-Lesson Practice (`practiceQuestions[]`)**: Synthesized across all `videos[]` transcripts, `read[]` slides, and `embed[]` blocks in this Lesson.',
    '- For each targeted question list, state the exact question count and content-driven mix of **Standard 4-Option MCQs**, **True/False (`["True", "False"]`)**, and **Odd-One-Out (4-Option)**, and lock those exact quotas into `refinedPrompt`.',
  ].join('\n');
}
