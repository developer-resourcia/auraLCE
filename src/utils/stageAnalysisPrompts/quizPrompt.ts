import type { EngineTargetSnapshot } from '../engineContextSnapshot';
import { buildQuizStep1EngineDirections, computeQuizBankBlueprint } from '../quizQuestionEngine';
import { buildAssessmentPromptForTarget } from '../AssessmentPrompts/Framework/AssessmentHandler_Prompt';

export function buildQuizAnalysisPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  if (targetSnapshot?.assessmentSourceStatus) {
    return [
      'STAGE: QUIZ (2-Phase Assessment Workflow — Phase 1 Examinable Domains & Phase 2 Summative Question Generation)',
      buildAssessmentPromptForTarget('Quiz', targetSnapshot),
    ].join('\n\n');
  }
  const blueprint = computeQuizBankBlueprint(targetSnapshot);
  return [
    'STAGE: QUIZ (Chapter Summative Assessment Bank — High-Level Chapter Family)',
    buildQuizStep1EngineDirections(targetSnapshot),
    'STEP-BY-STEP PROPOSAL BREAKDOWN & APPROACH REQUIREMENTS FOR QUIZ:',
    '- In `proposal.breakdown` (4–5 concrete analytical steps):',
    '  1. **Audit Chapter Objectives & Assessment Scope**: Name the exact chapter learning objectives and high-weight topics in `chapterTopics` / `Resource` and state whether this creates, appends to, or refines the Quiz bank.',
    `  2. **Allocate Summative Weighting & Source-Driven Question-Type Mix**: State the total question count (default **${blueprint.recommendedTotal} questions** when unspecified; keep single-pass batches between 8 and 10 items), objective-weighted topic distribution, and the exact content-determined counts & percentages of **Standard 4-Option MCQs**, **True/False (\`["True", "False"]\`)**, and **Odd-One-Out (4-Option)** (adapted from the 70/20/10 baseline based on the chapter’s conceptual/procedural structure).`,
    '  3. **Calibrate Summative Rigor, Transfer, & Bloom’s Taxonomy `"type"` (Bloom 2D + Haladyna Skill Performance)**: Detail how items span the 6 canonical Bloom `"type"` levels (`"Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create"`), emphasizing **Apply (`3.1 Executing`, `3.2 Implementing`)** and **Analyze/Evaluate (`4.1 Differentiating`, `5.1 Checking`)** using novel, unpracticed scenarios and cross-topic discrimination.',
    '  4. **Engineer High-Discrimination Stems, Distractors, & Notation**: Detail how Bitew Class 2 distractors (Paradigmatic + `{ }` stem brackets for English Grammar; Ontological Peers + Concept-Flipping for General subjects; `$...$` LaTeX for math/science; `_____` for blanks) will separate mastery from partial misconceptions.',
    '  5. **Verify Psychometric Integrity, Social Order, & Concise 6-Point Explanations**: Detail how 100% key verification, zero cross-item cuing (*Antagonists*) or duplicates (*Enemies*), and concise 2–4 sentence high-density 6-point explanations will be enforced.',
    '- In `refinedPrompt`, lock the exact total question count, objective/topic weights, exact Bloom `"type"` distribution (`"Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create"`), and exact question-type quota (`Standard 4-Option MCQ` count, `True/False` count, `Odd-One-Out` count) so Step 2 executes the blueprint deterministically.',
  ].join('\n');
}
