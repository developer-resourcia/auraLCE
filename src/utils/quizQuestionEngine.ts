import type { EngineTargetSnapshot } from './engineContextSnapshot';
import {
  countEffectiveTargetSubtopics,
  detectSubjectDomain,
  extractTargetTopicsSummary,
  buildStep2SourceScopingDirections,
} from './sourceContentEngine';
import {
  computeBaselineQuestionMix,
  type QuestionVarietyMix,
} from './mcqQualityEngine';
import {
  buildStep1QuestionFormatDirections,
  buildStep2QuestionFormatDirections,
} from './questionFormatEngine';
import { normalizePracticeOrQuizAfterPayload } from './practiceQuestionEngine';

export { normalizePracticeOrQuizAfterPayload };

export interface QuizBankBlueprint {
  topicCount: number;
  topicSummaries: string[];
  domainMode: 'english_grammar' | 'general';
  recommendedTotal: number;
  varietyMix: QuestionVarietyMix;
}

/**
 * Computes a fast, timeout-safe default question quota and 70/20/10 baseline mix
 * for the `Quiz` stage (Tier 1A High-Level Chapter Summative Bank).
 * Caps single-pass default generation at 8–10 questions so Vertex AI completes
 * within ~15–20s without hitting output token truncation or 120s timeouts.
 */
export function computeQuizBankBlueprint(
  targetSnapshot?: EngineTargetSnapshot,
): QuizBankBlueprint {
  const topicSummaries = extractTargetTopicsSummary(targetSnapshot);
  const topicCount = countEffectiveTargetSubtopics(targetSnapshot);
  const domainMode = detectSubjectDomain(targetSnapshot);
  const recommendedTotal = Math.min(10, Math.max(8, topicCount * 2));
  const varietyMix = computeBaselineQuestionMix(recommendedTotal);

  return {
    topicCount,
    topicSummaries,
    domainMode,
    recommendedTotal,
    varietyMix,
  };
}

/**
 * Step 1 (Analysis & Confirm Card Planning) for `Quiz` — references the 3 central
 * engines (`sourceContentEngine`, `mcqQualityEngine`, `questionFormatEngine`) while
 * enforcing Quiz-specific summative weighting, novel transfer, and discrimination.
 */
export function buildQuizStep1EngineDirections(
  targetSnapshot?: EngineTargetSnapshot,
): string {
  const blueprint = computeQuizBankBlueprint(targetSnapshot);
  const { varietyMix, topicSummaries, domainMode, recommendedTotal } = blueprint;

  const topicLine =
    topicSummaries.length > 0
      ? `- Detected Chapter Topics & Subheadings (${blueprint.topicCount} effective subtopics): ${topicSummaries.map((t, i) => `[Topic ${i + 1}] ${t}`).join('; ')}.`
      : '- Inspect `context.target.chapterTopics`, `context.target.currentSummary`, `crossStageDigests`, and attached files to audit the chapter’s core learning objectives and topics.';

  const personaLine =
    domainMode === 'english_grammar'
      ? '- Active Persona (`Jake — English Grammar` + Bitew Paradigmatic Distractors): Isolate tested words/phrases/clauses in the stem with single `{...}` curly brackets; build high-discrimination paradigmatic distractors from the exact same linguistic/syntactic category.'
      : '- Active Persona (`Jake — General` + Bitew Ontological Peer & Calculation Error Distractors): Build high-discrimination distractors from the exact same taxonomic class, physical unit, or procedural step-error output (e.g. forgotten regrouping/carry, place-value shift, sign error); apply Concept-Flipping to test sibling concepts.';

  return [
    'QUIZ QUESTION ENGINE (REFERENCES CENTRAL SOURCE, MCQ QUALITY & FORMAT ENGINES):',
    '1. SOURCE TIER 1A — CHAPTER-WIDE SUMMATIVE ASSESSMENT (`sourceContentEngine`):',
    topicLine,
    '   - `Quiz` consumes the Chapter contents directly (`Resource` `objectives`, `step_by_step_understanding[]`, `summary`, and `Outline` `chapterTopics`) to build a high-rigor summative MCQ assessment.',
    `   - Objective Weighting & Fast Batch Sizing: Weight items across the chapter’s core learning objectives and high-leverage topics/subheadings. When the user does not specify an exact total count, plan **${recommendedTotal} questions** (keep single-pass generation between 8 and 10 questions unless the user explicitly asks for a different number).`,
    '2. SOURCE-DRIVEN QUESTION MIX, USER-SPECIFIED SPLITS & SUMMATIVE COGNITIVE PROFILE (`mcqQualityEngine`):',
    '   - **User-Requested Split Override**: If the user requests or suggests a specific cognitive split (e.g. `"80% calculations and 20% probing the skill"`), question count, or format ratio, honour their exact split as highest priority, affirm their pedagogical insight, and lock the exact item counts into `proposal.breakdown` and `refinedPrompt`.',
    `   - Baseline 70/20/10 Reference Mix for ${recommendedTotal} items (when unspecified): **${varietyMix.standardMcqCount} Standard 4-Option MCQs (${varietyMix.standardMcqPct}%) / ${varietyMix.trueFalseCount} True-or-False \`["True", "False"]\` (${varietyMix.trueFalsePct}%) / ${varietyMix.oddOneOutCount} Odd-One-Out 4-Option (${varietyMix.oddOneOutPct}%)**.`,
    '   - Adapt the exact percentages to the chapter’s conceptual/procedural structure in Step 1: prioritize Standard 4-Option MCQs for multi-step application/transfer, True/False for subtle boundary/exception verification (`5.1 Checking`), and Odd-One-Out for structural classification (`2.3 Classifying` / `4.1 Differentiating`).',
    '   - Summative Cognitive Blueprint & Canonical Bloom `"type"` Tagging (default when unspecified): ~25% Understand (`2.1 Interpreting`, `2.3 Classifying`), ~45% Apply (`3.1 Executing`, `3.2 Implementing` — Direct Calculation & Skill Performance on novel, unpracticed stimuli), ~30% Analyze/Evaluate (`4.1 Differentiating`, `5.1 Checking` — Skill-Probing & Error Diagnosis).',
    '   - **Mandatory Bloom’s Taxonomy `"type"` Field**: Every Quiz question MUST be assigned one of the 6 canonical Bloom’s Taxonomy levels in its `"type"` field: `"Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create"`. Lock the exact Bloom `"type"` breakdown into `proposal.breakdown` and `refinedPrompt`.',
    personaLine,
    '   - Surgical Single-Question Edits: If the user asks to edit a specific existing Quiz item (e.g. `Q2` or its `explanation`/`options`/`type`), locate its exact `[id]` in `context.target.currentSummary` and scope `proposal.breakdown` + `refinedPrompt` to update ONLY that question/field while preserving all other questions untouched.',
    buildStep1QuestionFormatDirections('quiz', targetSnapshot),
  ].join('\n');
}

/**
 * Step 2 (Generation Authoring) for `Quiz` — references the 3 central engines while
 * enforcing a top-level JSON array `[...]`, in-place ID reuse, and concise high-density
 * explanations so generation completes quickly and passes server validation on Attempt 1.
 */
export function buildQuizStep2EngineDirections(): string {
  return [
    'QUIZ QUESTION ENGINE — STEP 2 AUTHORING CONTRACT:',
    '1. TOP-LEVEL ARRAY SCHEMA (`"after"` MUST BE `[...]`):',
    '   - For `Quiz`, `"after"` MUST be a **top-level JSON array `[...]`** of question objects. NEVER wrap `"after"` in `{"questions": [...]}` or `{"quizQuestions": [...]}`.',
    '   - Every question object in `"after"` MUST contain ONLY these keys:',
    '     * `"id"`: non-empty string. **CRITICAL**: If `Stored document` (`before`) already contains question objects, REUSE their exact `"id"` strings in order for the first items in `"after"` (updating their content in-place), and mint fresh unique IDs (`"q_item_1"`, `"q_item_2"`, … — never `"q1"` or `"q2"`) only for additional items beyond the count in `Stored document`.',
    '     * `"index_id"`: sequential 1-based integer (`1, 2, 3, ...`) matching array position.',
    '     * `"type"`: REQUIRED non-empty string set to one of the 6 canonical Bloom’s Taxonomy levels: `"Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create"` (matching the question’s summative cognitive demand and approved Step 1 plan).',
    '     * `"question"`: non-empty string stem (self-contained; zero `"According to the text/chapter..."` phrases; fresh unpracticed stimuli).',
    '     * `"options"`: array of `4` distinct non-empty strings (for Standard MCQ & Odd-One-Out) or exact `["True", "False"]` (for 2-option True/False). No `"A) "` prefixes, no trailing `?`, no `{ }` inside options, no `"All/None of the above"`.',
    '     * `"correctAnswer"`: zero-based integer index (`0` to `options.length - 1`). Distribute `"correctAnswer"` evenly across `0, 1, 2, 3` (never cluster answers on `0`).',
    '     * `"explanation"`: non-empty string **ALWAYS written strictly in English** (even when `"question"` and `"options"` are set in French, Spanish, or another target language!), citing the actual option value/text rather than `"Option A/B/C/D"`.',
    '     * Omit `"imageUrl"` unless preserving an existing non-empty URL string (NEVER output `"imageUrl": null` or `"answer"`).',
    '   - **Strict Question Language & Teacher Sample Rules**: Apply any selected Question Language **ONLY** to `"question"` (the stem) and `"options"` (correct answer + distractors); keep `"explanation"` strictly in **English**. Whenever `STRICT TEACHER QUESTION SAMPLE MANDATE` is present in the prompt, strictly follow the uploaded Question Samples’ stem phrasing, structure, formatting conventions, and distractor style.',
    buildStep2SourceScopingDirections('Quiz'),
    '2. SUMMATIVE PSYCHOMETRIC QUALITY, ARITHMETIC CERTAINTY & CONCISE 6-POINT EXPLANATIONS (`mcqQualityEngine`):',
    '   - Execute the exact question count, cognitive split (e.g. Direct Calculation vs. Skill-Probing items), Bloom `"type"` distribution (`"Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create"`), and variety mix (Standard 4-Option MCQ, True/False `["True", "False"]`, Odd-One-Out) specified in the approved plan.',
    '   - **100% Arithmetic & Key Verification**: Double-check every calculation and rule application step-by-step so `options[correctAnswer]` matches the exact value derived in `"explanation"` and no distractor equals the correct answer.',
    '   - **English Grammar (`Jake — English Grammar`)**: Use `{ }` around the target word/phrase/clause in the stem and strictly Paradigmatic Class 2 distractors (same syntactic/morphological paradigm).',
    '   - **General Subject (`Jake — General`)**: Use Ontological Peer & procedural step-error Class 2 distractors (e.g. forgotten carry/regrouping, place-value shift, sign error, same taxonomic level and unit) with Concept-Flipping.',
    '   - **Concise, High-Density 6-Point Explanation (2–4 Sentences per Question)**:',
    '     * Keep each `"explanation"` tight (2–4 clear sentences in a single cohesive paragraph) so the entire bank generates rapidly without token truncation: (1) state the exact correct option value and why it is right, (2) show the step-by-step calculation or governing rule applied to the stem, and (3) briefly state why the distractor values fail.',
    '   - **Surgical Edit Rule**: If updating a specific question or field, keep all other questions and untouched fields (`id`, `index_id`, `type`, `question`, `options`, `correctAnswer`) 100% identical to `Stored document`.',
    buildStep2QuestionFormatDirections('Quiz'),
  ].join('\n');
}
