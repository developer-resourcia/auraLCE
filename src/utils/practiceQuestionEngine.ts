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
import { normalizeQuestionBloomType } from './questionSchema';

export interface PracticeBankBlueprint {
  topicCount: number;
  topicSummaries: string[];
  domainMode: 'english_grammar' | 'general';
  recommendedTotal: number;
  perTopicMin: number;
  varietyMix: QuestionVarietyMix;
}

/**
 * Computes a fast, timeout-safe default question quota and 70/20/10 baseline mix
 * for the `Practice` stage (Tier 1A High-Level Chapter Formative Bank).
 * Caps single-pass default generation at 8–12 questions (>= 2 per topic/subheading) so Vertex AI
 * completes within ~15–25s without hitting output token truncation or 120s timeouts.
 */
export function computePracticeBankBlueprint(
  targetSnapshot?: EngineTargetSnapshot,
): PracticeBankBlueprint {
  const topicSummaries = extractTargetTopicsSummary(targetSnapshot);
  const topicCount = countEffectiveTargetSubtopics(targetSnapshot);
  const domainMode = detectSubjectDomain(targetSnapshot);
  const perTopicMin = 2;
  const recommendedTotal = Math.min(12, Math.max(8, topicCount * perTopicMin));
  const varietyMix = computeBaselineQuestionMix(recommendedTotal);

  return {
    topicCount,
    topicSummaries,
    domainMode,
    recommendedTotal,
    perTopicMin,
    varietyMix,
  };
}

/**
 * Step 1 (Analysis & Confirm Card Planning) for `Practice` — references the 3 central
 * engines (`sourceContentEngine`, `mcqQualityEngine`, `questionFormatEngine`) while
 * enforcing Practice-specific formative scaffolding and per-topic quotas.
 */
export function buildPracticeStep1EngineDirections(
  targetSnapshot?: EngineTargetSnapshot,
): string {
  const blueprint = computePracticeBankBlueprint(targetSnapshot);
  const { varietyMix, topicSummaries, domainMode, recommendedTotal } = blueprint;

  const topicLine =
    topicSummaries.length > 0
      ? `- Detected Chapter Topics & Subheadings (${blueprint.topicCount} effective subtopics): ${topicSummaries.map((t, i) => `[Topic ${i + 1}] ${t}`).join('; ')}.`
      : '- Inspect `context.target.chapterTopics`, `context.target.currentSummary`, `crossStageDigests`, and attached files to map every chapter topic and subheading.';

  const personaLine =
    domainMode === 'english_grammar'
      ? '- Active Persona (`Jake — English Grammar` + Bitew Paradigmatic Distractors): Isolate tested words/phrases/clauses in the stem with single `{...}` curly brackets; build 100% paradigmatic distractors from the exact same linguistic/syntactic category.'
      : '- Active Persona (`Jake — General` + Bitew Ontological Peer & Calculation Error Distractors): Build distractors from the exact same taxonomic class, physical unit, or procedural step-error output (e.g. forgotten regrouping/carry, place-value shift, sign error); apply Concept-Flipping where sibling concepts exist.';

  return [
    'PRACTICE QUESTION ENGINE (REFERENCES CENTRAL SOURCE, MCQ QUALITY & FORMAT ENGINES):',
    '1. SOURCE TIER 1A — CHAPTER-WIDE FORMATIVE COVERAGE (`sourceContentEngine`):',
    topicLine,
    '   - `Practice` consumes the Chapter contents directly across ALL topics and subheadings (`Resource` `key_words`, `step_by_step_understanding[]` `understand_this`/`follow_this`/`know_this`/`remember_this`, StepWise worked examples, `guided_practice`, and `Outline` `chapterTopics`).',
    `   - Per-Topic Quota & Fast Batch Sizing: Allocate **at least 2 questions per topic/subheading** across the chapter. When the user does not specify an exact total count, plan **${recommendedTotal} questions** (keep single-pass generation between 8 and 12 questions unless the user explicitly asks for a different number).`,
    '2. SOURCE-DRIVEN QUESTION MIX, USER-SPECIFIED SPLITS & COGNITIVE SCAFFOLD (`mcqQualityEngine`):',
    '   - **User-Requested Split Override**: If the user requests or suggests a specific cognitive split (e.g. `"80% calculations and 20% probing the skill"`), question count, or format ratio, honour their exact split as highest priority, affirm their pedagogical insight, and lock the exact item counts into `proposal.breakdown` and `refinedPrompt`.',
    `   - Baseline 70/20/10 Reference Mix for ${recommendedTotal} items (when unspecified): **${varietyMix.standardMcqCount} Standard 4-Option MCQs (${varietyMix.standardMcqPct}%) / ${varietyMix.trueFalseCount} True-or-False \`["True", "False"]\` (${varietyMix.trueFalsePct}%) / ${varietyMix.oddOneOutCount} Odd-One-Out 4-Option (${varietyMix.oddOneOutPct}%)**.`,
    '   - Adapt the exact percentages to the chapter’s structure in Step 1: use Standard 4-Option MCQs for direct calculations & procedures (`follow_this` / StepWise) and transformations (`{ }`), True/False for boundary rules and `remember_this` misconceptions, and Odd-One-Out (3 share a property, 1 is a sibling-category outlier) for taxonomies/paradigms.',
    '   - Formative Cognitive Progression & Canonical Bloom `"type"` Tagging (default when unspecified): ~35% Remember/Understand (`1.1 Recognizing`, `2.1 Interpreting`, `2.2 Exemplifying`, `2.3 Classifying`), ~45% Apply (`3.1 Executing`, `3.2 Implementing` — Direct Calculation & Skill Performance on fresh stimuli), ~20% Analyze/Evaluate (`4.1 Differentiating`, `5.1 Checking` — Skill-Probing & Error Diagnosis).',
    '   - **Mandatory Bloom’s Taxonomy `"type"` Field**: Every Practice question MUST be assigned one of the 6 canonical Bloom’s Taxonomy levels in its `"type"` field: `"Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create"`. Lock the exact Bloom `"type"` breakdown into `proposal.breakdown` and `refinedPrompt`.',
    personaLine,
    '   - Surgical Single-Question Edits: If the user asks to edit a specific existing question (e.g. `Q3` or its `explanation`/`options`/`type`), locate its exact `[id]` in `context.target.currentSummary` and scope `proposal.breakdown` + `refinedPrompt` to update ONLY that question/field while preserving all other questions untouched.',
    buildStep1QuestionFormatDirections('practice', targetSnapshot),
  ].join('\n');
}

/**
 * Step 2 (Generation Authoring) for `Practice` — references the 3 central engines while
 * enforcing a top-level JSON array `[...]`, in-place ID reuse, and concise high-density
 * explanations so generation completes quickly and passes server validation on Attempt 1.
 */
export function buildPracticeStep2EngineDirections(): string {
  return [
    'PRACTICE QUESTION ENGINE — STEP 2 AUTHORING CONTRACT:',
    '1. TOP-LEVEL ARRAY SCHEMA (`"after"` MUST BE `[...]`):',
    '   - For `Practice`, `"after"` MUST be a **top-level JSON array `[...]`** of question objects. NEVER wrap `"after"` in `{"questions": [...]}` or `{"practiceQuestions": [...]}`.',
    '   - Every question object in `"after"` MUST contain ONLY these keys:',
    '     * `"id"`: non-empty string. **CRITICAL**: If `Stored document` (`before`) already contains question objects, REUSE their exact `"id"` strings in order for the first items in `"after"` (updating their content in-place), and mint fresh unique IDs (`"q_item_1"`, `"q_item_2"`, … — never `"q1"` or `"q2"`) only for additional items beyond the count in `Stored document`.',
    '     * `"index_id"`: sequential 1-based integer (`1, 2, 3, ...`) matching array position.',
    '     * `"type"`: REQUIRED non-empty string set to one of the 6 canonical Bloom’s Taxonomy levels: `"Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create"` (matching the question’s cognitive demand and approved Step 1 plan).',
    '     * `"question"`: non-empty string stem (self-contained; zero `"According to the text/chapter..."` phrases; fresh novel stimuli).',
    '     * `"options"`: array of `4` distinct non-empty strings (for Standard MCQ & Odd-One-Out) or exact `["True", "False"]` (for 2-option True/False). No `"A) "` prefixes, no trailing `?`, no `{ }` inside options, no `"All/None of the above"`.',
    '     * `"correctAnswer"`: zero-based integer index (`0` to `options.length - 1`). Distribute `"correctAnswer"` evenly across `0, 1, 2, 3` (never cluster answers on `0`).',
    '     * `"explanation"`: non-empty string **ALWAYS written strictly in English** (even when `"question"` and `"options"` are set in French, Spanish, or another target language!), citing the actual option value/text rather than `"Option A/B/C/D"`.',
    '     * Omit `"imageUrl"` unless preserving an existing non-empty URL string (NEVER output `"imageUrl": null` or `"answer"`).',
    '   - **Strict Question Language & Teacher Sample Rules**: Apply any selected Question Language **ONLY** to `"question"` (the stem) and `"options"` (correct answer + distractors); keep `"explanation"` strictly in **English**. Whenever `STRICT TEACHER QUESTION SAMPLE MANDATE` is present in the prompt, strictly follow the uploaded Question Samples’ stem phrasing, structure, formatting conventions, and distractor style.',
    buildStep2SourceScopingDirections('Practice'),
    '2. PSYCHOMETRIC QUALITY, ARITHMETIC CERTAINTY & CONCISE 6-POINT EXPLANATIONS (`mcqQualityEngine`):',
    '   - Execute the exact question count, cognitive split (e.g. Direct Calculation vs. Skill-Probing items), Bloom `"type"` distribution (`"Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create"`), and variety mix (Standard 4-Option MCQ, True/False `["True", "False"]`, Odd-One-Out) specified in the approved plan.',
    '   - **100% Arithmetic & Key Verification**: Double-check every calculation and rule application step-by-step so `options[correctAnswer]` matches the exact value derived in `"explanation"` and no distractor equals the correct answer.',
    '   - **English Grammar (`Jake — English Grammar`)**: Use `{ }` around the target word/phrase/clause in the stem and strictly Paradigmatic Class 2 distractors (same syntactic/morphological paradigm).',
    '   - **General Subject (`Jake — General`)**: Use Ontological Peer & procedural step-error Class 2 distractors (e.g. forgotten carry/regrouping, place-value shift, sign error, same taxonomic level and unit).',
    '   - **Concise, High-Density 6-Point Explanation (2–4 Sentences per Question)**:',
    '     * Keep each `"explanation"` tight (2–4 clear sentences in a single cohesive paragraph) so the entire bank generates rapidly without token truncation: (1) state the exact correct option value and why it is right, (2) show the step-by-step calculation or governing rule applied to the stem, and (3) briefly state why the distractor values fail.',
    '   - **Surgical Edit Rule**: If updating a specific question or field, keep all other questions and untouched fields (`id`, `index_id`, `type`, `question`, `options`, `correctAnswer`) 100% identical to `Stored document`.',
    buildStep2QuestionFormatDirections('Practice'),
  ].join('\n');
}

function isPlainObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Unwraps common object wrappers (`{ questions: [...] }`, `{ practiceQuestions: [...] }`,
 * `{ mcqs: [...] }`, `{ items: [...] }`) when an LLM accidentally wraps a `Practice` or `Quiz`
 * array inside an object, and strips null/invalid fields on each question entry.
 */
export function normalizePracticeOrQuizAfterPayload(after: unknown): {
  normalized: unknown;
  repairedCount: number;
} {
  let repairedCount = 0;
  let target = after;

  if (isPlainObject(target)) {
    const candidateKey = ['questions', 'practiceQuestions', 'quizQuestions', 'mcqs', 'items', 'data'].find(
      (k) => Array.isArray((target as Record<string, unknown>)[k]),
    );
    if (candidateKey) {
      target = structuredClone((target as Record<string, unknown>)[candidateKey]);
      repairedCount++;
    }
  }

  if (!Array.isArray(target)) {
    return { normalized: target, repairedCount };
  }

  const list = structuredClone(target) as unknown[];
  const seenIds = new Set<string>();
  let fallbackCounter = 1;

  for (let i = 0; i < list.length; i++) {
    const entry = list[i];
    if (!isPlainObject(entry)) continue;

    // Strip null or empty optional fields (`imageUrl: null`, ` imageUrl: "" `) and forbidden `answer` on MCQs
    if (entry.imageUrl === null || (typeof entry.imageUrl === 'string' && !entry.imageUrl.trim())) {
      delete entry.imageUrl;
      repairedCount++;
    }
    for (const [k, v] of Object.entries(entry)) {
      if (v === null && k !== 'question' && k !== 'options' && k !== 'correctAnswer') {
        delete entry[k];
        repairedCount++;
      }
    }

    // Normalize canonical Bloom's Taxonomy `type` (`Remember | Understand | Apply | Analyze | Evaluate | Create`)
    const rawBloom =
      entry.type ??
      entry.bloom ??
      entry.bloomType ??
      entry.bloom_level ??
      entry.bloomLevel ??
      entry.cognitiveLevel ??
      entry.cognitive_level;
    const normalizedBloom = normalizeQuestionBloomType(rawBloom);
    if (normalizedBloom) {
      if (entry.type !== normalizedBloom) {
        entry.type = normalizedBloom;
        repairedCount++;
      }
    } else if ('type' in entry) {
      delete entry.type;
      repairedCount++;
    }
    for (const aliasKey of [
      'bloom',
      'bloomType',
      'bloom_level',
      'bloomLevel',
      'cognitiveLevel',
      'cognitive_level',
    ]) {
      if (aliasKey in entry) {
        delete entry[aliasKey];
        repairedCount++;
      }
    }

    // Ensure valid non-empty `id` (never `q1`, `q2`, or duplicate)
    const rawId = typeof entry.id === 'string' ? entry.id.trim() : '';
    if (!rawId || /^q\d+$/i.test(rawId) || seenIds.has(rawId)) {
      let nextId = `q_item_${fallbackCounter++}`;
      while (seenIds.has(nextId)) {
        nextId = `q_item_${fallbackCounter++}`;
      }
      entry.id = nextId;
      seenIds.add(nextId);
      repairedCount++;
    } else {
      if (entry.id !== rawId) {
        entry.id = rawId;
        repairedCount++;
      }
      seenIds.add(rawId);
    }

    // Ensure sequential 1-based `index_id`
    if (entry.index_id !== i + 1) {
      entry.index_id = i + 1;
      repairedCount++;
    }

    // Ensure `explanation` is a non-null string
    if (typeof entry.explanation !== 'string') {
      entry.explanation = entry.explanation ? String(entry.explanation) : 'Correct based on the chapter concept.';
      repairedCount++;
    }
  }

  return { normalized: list, repairedCount };
}
