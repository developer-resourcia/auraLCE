import type { EngineTargetSnapshot } from '../engineContextSnapshot';
import { buildPracticeStep1EngineDirections, computePracticeBankBlueprint } from '../practiceQuestionEngine';
import { buildAssessmentPromptForTarget } from '../AssessmentPrompts/Framework/AssessmentHandler_Prompt';

export function buildPracticeAnalysisPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  if (targetSnapshot?.assessmentSourceStatus) {
    return [
      'STAGE: PRACTICE (2-Phase Assessment Workflow — Phase 1 Examinable Domains & Phase 2 Formative Question Generation)',
      buildAssessmentPromptForTarget('Practice', targetSnapshot),
    ].join('\n\n');
  }
  const blueprint = computePracticeBankBlueprint(targetSnapshot);
  return [
    'STAGE: PRACTICE (Chapter Formative Question Bank — High-Level Chapter Family)',
    buildPracticeStep1EngineDirections(targetSnapshot),
    'STEP-BY-STEP PROPOSAL BREAKDOWN & APPROACH REQUIREMENTS FOR PRACTICE:',
    '- In `proposal.breakdown` (4–5 concrete analytical steps):',
    '  1. **Inspect Chapter Topics & Existing Bank**: Name the exact chapter topics/subheadings from `chapterTopics` (and `Resource` digest or attachments) and state whether this adds to, updates, or replaces existing Practice questions.',
    `  2. **Allocate Total Count, Per-Topic Quota (>= 2/Topic), & Source-Driven Question-Type Mix**: State the total question count (default **${blueprint.recommendedTotal} questions** when unspecified; keep single-pass batches between 8 and 12 items), the per-topic allocation (>= 2 per topic), and the exact content-determined counts & percentages of **Standard 4-Option MCQs**, **True/False (\`["True", "False"]\`)**, and **Odd-One-Out (4-Option)** (adapted from the 70/20/10 baseline based on the chapter’s concepts, boundary rules, and taxonomies).`,
    '  3. **Calibrate Cognitive Demand & Bloom’s Taxonomy `"type"` (Bloom 2D + Haladyna Knowledge vs. Skill)**: Detail how items span the 6 canonical Bloom `"type"` levels (`"Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create"`): Remember/Understand (`1.1 Recognizing`, `2.1 Interpreting`, `2.2 Exemplifying`, `2.3 Classifying`), Apply (`3.1 Executing`, `3.2 Implementing` — isolated skill performance), and Analyze/Evaluate (`4.1 Differentiating`, `5.1 Checking`) on fresh stimuli.',
    '  4. **Engineer Subject-Specific Stems, Distractors, & Notation**: Detail how stems and Bitew Class 2 distractors (Paradigmatic + `{ }` stem brackets for English Grammar; Ontological Peers + procedural step-errors for General subjects; `$...$` LaTeX for math/science; `_____` for blanks) will be constructed.',
    '  5. **Verify Key Certainty, Social Order, & Concise 6-Point Explanation Plan**: Detail how 100% key verification, zero cross-item cuing (*Antagonists*) or duplicates (*Enemies*), and concise 2–4 sentence high-density 6-point explanations will be enforced.',
    '- In `refinedPrompt`, lock the exact total question count, exact per-topic counts, exact Bloom `"type"` distribution (`"Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create"`), and exact question-type quota (`Standard 4-Option MCQ` count, `True/False` count, `Odd-One-Out` count) so Step 2 executes the blueprint deterministically.',
  ].join('\n');
}
