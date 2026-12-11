import type { EngineStageKey, EngineTargetSnapshot } from './engineContextSnapshot';
import type { EngineStage } from './engineValidation';
import {
  countEffectiveTargetSubtopics,
  detectSubjectDomain,
  type SubjectDomainMode,
} from './sourceContentEngine';

export interface QuestionVarietyMix {
  total: number;
  standardMcqCount: number;
  trueFalseCount: number;
  oddOneOutCount: number;
  standardMcqPct: number;
  trueFalsePct: number;
  oddOneOutPct: number;
}

export interface ExtractedMcqEntry {
  path: string;
  questionIndex: number;
  id?: string;
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
  rawItem: Record<string, any>;
}

export interface McqQualityCheckResult {
  valid: boolean;
  issues: string[];
  checkedCount: number;
}

/**
 * Computes the baseline 70% Standard 4-Option MCQ / 20% True-False / 10% Odd-One-Out
 * question mix for a given total question count `total`.
 * Step 1 uses this as its reference anchor and dynamically adjusts the exact split
 * based on the source content structure (taxonomies -> Odd-One-Out, boundary rules -> True/False,
 * procedures/transformations -> Standard 4-Option MCQs).
 */
export function computeBaselineQuestionMix(total: number): QuestionVarietyMix {
  const safeTotal = Math.max(1, Math.round(Number(total) || 10));
  if (safeTotal < 3) {
    return {
      total: safeTotal,
      standardMcqCount: safeTotal,
      trueFalseCount: 0,
      oddOneOutCount: 0,
      standardMcqPct: 100,
      trueFalsePct: 0,
      oddOneOutPct: 0,
    };
  }

  let trueFalseCount = Math.round(safeTotal * 0.2);
  let oddOneOutCount = Math.round(safeTotal * 0.1);
  if (safeTotal >= 5 && oddOneOutCount === 0) {
    oddOneOutCount = 1;
  }
  if (safeTotal >= 4 && trueFalseCount === 0) {
    trueFalseCount = 1;
  }
  const standardMcqCount = Math.max(1, safeTotal - trueFalseCount - oddOneOutCount);

  return {
    total: safeTotal,
    standardMcqCount,
    trueFalseCount,
    oddOneOutCount,
    standardMcqPct: Math.round((standardMcqCount / safeTotal) * 100),
    trueFalsePct: Math.round((trueFalseCount / safeTotal) * 100),
    oddOneOutPct: Math.round((oddOneOutCount / safeTotal) * 100),
  };
}

/**
 * Phase 1 (Step 1 Analysis & Planning):
 * Provides the shared MCQ Planning Rules that teach the AI how to determine the exact
 * question-type percentage from the source content, calibrate cognitive levels, and plan
 * distractors and explanations before generation.
 */
export function buildStep1McqPlanningDirections(
  stage: EngineStageKey | EngineStage | string,
  targetSnapshot?: EngineTargetSnapshot,
): string {
  const raw = String(stage || '').trim().toLowerCase();
  const domainMode: SubjectDomainMode = detectSubjectDomain(targetSnapshot);
  const topicCount = countEffectiveTargetSubtopics(targetSnapshot);
  const defaultTotal =
    raw === 'practice'
      ? Math.min(12, Math.max(8, topicCount * 2))
      : raw === 'quiz'
        ? Math.min(10, Math.max(8, topicCount * 2))
        : 6;
  const baseline = computeBaselineQuestionMix(defaultTotal);

  const personaPlanningRule =
    domainMode === 'english_grammar'
      ? [
          '- Subject Persona & Distractor Strategy (`Jake — English Grammar` + Bitew et al. Paradigmatic Rule):',
          '  * Plan target-visibility stems using single `{ }` brackets around the tested word/phrase/clause in the stem only.',
          '  * Plan **Paradigmatic Distractors** (Bitew Class 2): every distractor must be a grammatically real form from the exact same linguistic paradigm or syntactic category as the key (e.g., competing pronoun cases/reflexives, sibling verb tenses, or parallel clause types). Never plan cross-category or nonsense distractors.',
        ].join('\n')
      : [
          '- Subject Persona & Distractor Strategy (`Jake — General` + Bitew et al. Ontological Peer & Procedural Error Rule):',
          '  * Plan **Ontological Peer & Procedural Step-Error Distractors** (Bitew Class 2): every distractor must belong to the exact same semantic/taxonomic class, measurement unit, or represent the exact numerical result of a realistic student calculation/regrouping/place-value/sign error.',
          '  * For procedural/quantitative chapters (e.g. Mathematics, Physics, Chemistry), explicitly balance **Direct Calculation / Procedural Execution items (`Bloom 3.1 Executing`)** with **Skill-Probing / Conceptual Diagnostic items (`Bloom 2.1–2.5, 4.1, 5.1` — missing digits, place-value/regrouping diagnostics, error analysis, or rule verification)**. If the user requests a specific split (such as `"80% calculations and 20% probing the skill"`), lock that exact item count and ratio into `proposal.breakdown` and `refinedPrompt`.',
          '  * Use **Concept-Flipping** (UCD/Trinity): where sibling concepts exist in the source, plan stems that could share the same option set by flipping the target condition.',
        ].join('\n');

  const stageCognitiveProfile =
    raw === 'quiz'
      ? '- Stage Cognitive Profile (`Quiz` — Focused Summative Blueprint): Weight heavily toward **Apply (`3.1 Executing`, `3.2 Implementing` — Haladyna Skill Performance & Direct Calculation)** and **Analyze/Evaluate (`4.1 Differentiating`, `5.1 Checking` — Skill-Probing & Error Diagnosis)** on fresh, unpracticed stimuli (~30% Understand, ~45% Apply, ~25% Analyze/Evaluate, unless overridden by a user-specified ratio).'
      : raw === 'practice'
        ? '- Stage Cognitive Profile (`Practice` — Distributed Formative Blueprint): Scaffold across **Remember/Understand (`1.1 Recognizing`, `2.1 Interpreting`, `2.2 Exemplifying`, `2.3 Classifying`)**, **Apply (`3.1 Executing`, `3.2 Implementing` — Direct Calculation & Procedural Execution)**, and **Analyze/Evaluate (`4.1 Differentiating`, `5.1 Checking` — Skill-Probing & Conceptual Diagnosis)** (~35% Remember/Understand, ~45% Apply, ~20% Analyze/Evaluate, unless overridden by a user-specified ratio).'
        : raw === 'resource' || raw === 'resources'
          ? [
              '- Stage Cognitive Profile (`Resource` — Low-Level Section Checkpoints & Mid-Level Exercise/Assignment):',
              '  * **Low-Level Section Checkpoints (`overview.mcqs`, `objectives.mcqs`, `introduction.mcqs`, `key_words.mcqs`, `step_by_step_understanding[i].mcqs`)**: Plan 2–3 MCQs per section strictly testing immediate **Understand (`2.1 Interpreting`, `2.2 Exemplifying`, `2.3 Classifying`)** and **Apply (`3.1 Executing`)** of the content written inside that single section.',
              '  * **Mid-Level `exercise` & `assignment` Sections**: Plan a source-driven mix across all 4 assessment formats:',
              '    1. `multiple_choice` (Standard 4-Option MCQs & Odd-One-Out items with `options` + zero-based `correctAnswer`)',
              '    2. `true_or_false` (Boundary/misconception verification items with string `answer: "True" | "False"` + `explanation`)',
              '    3. `fill_in_the_blank` (`word_bank` of correct terms + Bitew Class 2 distractor terms, and `questions[]` using `_____` blanks + string `answer` + `explanation`)',
              '    4. `open_ended` (Higher-order constructed-response items testing `3.2 Implementing`, `4.1 Differentiating`, or `5.2 Critiquing` with complete model `answer` + `explanation`).',
            ].join('\n')
          : '- Stage Cognitive Profile (`Present` / `Lesson` Checkpoints): Anchor checkpoints to immediate **Understand (`2.1 Interpreting`, `2.2 Exemplifying`)** and **Apply (`3.1 Executing`)** of the active slide/video/read artifact, with end-of-lesson `practiceQuestions` extending into **Apply & Analyze**.';

  return [
    'MCQ QUALITY ENGINE — PHASE 1: SOURCE-DRIVEN QUESTION PLANNING:',
    '- Highest-Priority Rule — User-Requested Split & Custom Instructions Override:',
    '  * Whenever the user specifies or suggests a custom question count, cognitive split (e.g., `"80% calculations and 20% probing the skill"`), or format distribution (e.g., `"all Standard MCQs"` or `"no Odd-One-Out"`), treat the user’s ratio/count as a hard requirement that overrides the default baseline.',
    '  * If the user asks for your pedagogical opinion while proposing a split or refinement (e.g., `"I think it should be 80% calculations and 20% probing the skill, what do you think?"`), affirm/evaluate their pedagogical rationale in `proposal.summary` / `proposal.objective` AND emit an updated `<aura_action>{"intent":"confirm_generation", ...}</aura_action>` proposal card with the exact updated item counts locked into `proposal.breakdown` and `refinedPrompt`.',
    '- Dynamic Question-Type Mix (Determined in Step 1 from Source Content):',
    `  * Baseline Heuristic: **70% Standard 4-Option MCQs / 20% True-or-False (\`["True", "False"]\`) / 10% Odd-One-Out (4-Option positive classification)** (e.g. for ${baseline.total} questions: ${baseline.standardMcqCount} Standard MCQs, ${baseline.trueFalseCount} True/False, ${baseline.oddOneOutCount} Odd-One-Out).`,
    '  * **Content-Driven Adjustment Rule**: Do NOT apply 70/20/10 blindly — inspect the source material structure in Step 1 and adjust the exact percentages and item counts to fit what the content naturally supports (unless the user explicitly specifies a custom mix):',
    '    1. **Standard 4-Option MCQs (~60–85%)**: Use for direct calculations & procedures (`follow_this` / StepWise execution), sentence transformations (`{ }` grammar targets), scenario application, and multi-step reasoning.',
    '    2. **True / False (`["True", "False"]`, ~10–25%)**: Use when the source contains explicit boundary rules, `remember_this` warnings, cause-and-effect laws, or common student misconceptions (`Bloom 5.1 Checking` / `1.1 Recognizing`).',
    '    3. **Odd-One-Out (4-Option positive classification, ~0–20%)**: Use when the source contains natural taxonomic groups, paradigms, or rule-governed sets where 3 options share a defining property and 1 belongs to a sibling category (`Bloom 2.3 Classifying` / `2.5 Inferring` / `4.1 Differentiating`). If a narrow source passage or short video transcript has no natural 3-vs-1 category peers, set Odd-One-Out to `0` and reallocate to Standard MCQs or True/False.',
    '  * State the exact decided counts and percentages for each question type AND cognitive focus (e.g., exact count of Direct Calculation items vs. Skill-Probing items) in `proposal.breakdown` (Step 2) and lock those exact counts into `refinedPrompt` so Step 2 executes them deterministically.',
    stageCognitiveProfile,
    personaPlanningRule,
    '- Mandatory Novelty & Transfer Planning (Anderson & Krathwohl): Plan fresh example sentences, numbers, and scenarios in `refinedPrompt` — never copy textbook worked-example sentences verbatim as question stems.',
    '- Surgical Single-Question / Single-Field Edit Support (e.g., "Change Q3’s explanation" or "Fix distractors on Q5"):',
    '  * When the user asks to modify a specific existing question (by number like `Q3`, by `[id]`, by topic/section, or by stem keywords) or a specific field (such as only its `explanation` or `options`):',
    '    1. Locate the exact question in `context.target.currentSummary` (including its `Q#` position and `[id]`).',
    '    2. Scope `proposal.breakdown` to that targeted surgical update rather than proposing a full-bank regeneration.',
    '    3. In `refinedPrompt`, explicitly specify the target question’s `index_id` / `id` and instruct Step 2 to update ONLY the requested field(s) (e.g., rewriting `explanation` using Jake’s 6-Part Explanation Architecture) while keeping all other questions and all untouched fields (`id`, `index_id`, `question`, `options`, `correctAnswer`) 100% unchanged.',
  ].join('\n');
}

/**
 * Phase 2 (Step 2 Generation Authoring):
 * Provides the static, cache-friendly psychometric, cognitive, distractor, and 6-part
 * explanation authoring rules for Step 2 generation across all 5 question-bearing stages.
 */
export function buildStep2McqAuthoringDirections(
  stage?: EngineStage | EngineStageKey | string,
): string {
  const raw = String(stage || '').trim().toLowerCase();

  return [
    'MCQ QUALITY ENGINE — PHASE 2: PSYCHOMETRIC & PEDAGOGICAL AUTHORING CONTRACT:',
    '1. QUESTION VARIETY & COGNITIVE SPLIT EXECUTION (HONOUR APPROVED STEP 1 QUOTAS):',
    '   - Execute the exact question count, cognitive split (e.g. Direct Calculation vs. Skill-Probing items), and variety breakdown specified in the user/approved prompt (or when no custom split is specified, apply the source-driven ~70% Standard 4-Option MCQ / ~20% True-or-False `["True", "False"]` / ~10% Odd-One-Out 4-Option mix across `Practice`, `Quiz`, `Present.practiceQuestions`, `Lesson` `videos[].questions`/`read[].questions`/`practiceQuestions`, and `Resource` `*.mcqs`):',
    '     * **Standard 4-Option MCQ**: `"options"` has 4 distinct, parallel choices; `"correctAnswer"` is `0..3`.',
    '     * **True / False (2-Option MCQ)**: `"options"` MUST be `["True", "False"]` (or for Resource `exercise`/`assignment` `true_or_false` lists, use string `"answer": "True" | "False"`); `"correctAnswer"` is `0` (True) or `1` (False). The stem must state a concrete declarative claim or worked verification scenario.',
    '     * **Odd-One-Out (4-Option MCQ)**: `"options"` has 4 parallel items where 3 share a specific rule/category/property taught in the source and 1 belongs to a contrasting sibling category; `"correctAnswer"` (`0..3`) identifies the outlier. Frame the stem positively (e.g., "Three of the following share X. Which option belongs to a different category?").',
    '2. SUBJECT-AWARE PERSONA & DISTRACTOR ENGINEERING (BITEW ET AL. CLASS 2 ONLY):',
    '   - **English Grammar Mode (`Jake — English Grammar`)**:',
    '     * Use **Paradigmatic Distractors**: every distractor must be a grammatically real word/form from the exact same linguistic paradigm or syntactic category as the correct answer (e.g., competing pronoun cases, sibling verb tenses, or parallel clause types).',
    '     * Highlight the tested word/phrase/clause in the stem with a single `{...}` pair when isolating a target inside a sentence.',
    '   - **General Subject & Quantitative Mode (`Jake — General`)**:',
    '     * Use **Ontological Peer & Procedural Step-Error Distractors**: every distractor must share the exact taxonomic class, physical unit, or represent the exact numerical result of a specific student calculation error (e.g., forgetting to carry/regroup a `1` into the next place-value column, shifting a digit’s place value, adding instead of subtracting, or dropping an intermediate step).',
    '   - **Option Length, Grammar & Structure Parity (Haladyna Rule)**:',
    '     * All options in `"options"` must have parallel grammatical structure, similar word/character length, and identical precision/units so the correct answer is NEVER noticeably longer, more qualified, or formatted differently than the distractors.',
    '   - **Zero Invalid Distractors**:',
    '     * ZERO Class 1 Distractors (no second option that could also be defended as correct; 100% key verification).',
    '     * ZERO Class 3/4 Distractors (no absurd, joke, or grammatically/dimensionally mismatched fillers).',
    '     * NEVER use `"All of the above"`, `"None of the above"`, `"Both A and B"`, `"Not sure"`, or `"I don\'t know"`.',
    '3. ARITHMETIC / KEY CERTAINTY, BALANCED `correctAnswer` INDICES, & SOCIAL ORDER:',
    '   - **100% Step-by-Step Key Verification**: Before setting `"correctAnswer"`, compute the exact mathematical/factual result step-by-step and verify that `options[correctAnswer]` is 100% identical to the correct value derived in `"explanation"`, and that none of the other 3 options equals that value.',
    '   - **Balanced `correctAnswer` Distribution (`0, 1, 2, 3`)**: Distribute `"correctAnswer"` indices evenly across `0`, `1`, `2`, and `3` (for 4-option MCQs) and across `0` and `1` (for True/False). Never place the correct answer at index `0` on more than half of the questions or repeat the same `"correctAnswer"` index 3+ times in a row.',
    '   - **Value-Based Explanations (No Letter Mismatch)**: In `"explanation"`, always cite the actual option value/text (e.g. `"$6,223$ is correct because..."` or `"True is correct because..."`) rather than referring to `"Option A"`, `"Option B"`, `"Choice C"`, or `"Option D"` by letter.',
    '   - **Mandatory Novelty/Transfer**: Construct fresh, original sentences, numbers, and scenarios — never copy worked-example sentences verbatim from the source.',
    '   - **Single-Focus & Zero CIV (Haladyna & Abedi)**: Each item tests one clear cognitive objective using grade-appropriate vocabulary, active voice, and zero trick phrasing.',
    '   - **Social Order of Items (Vale)**: Ensure zero *Antagonist* items (no stem may give away the answer to another item in the set) and zero *Enemy* items (no two items may test the exact same stem or duplicate fact).',
    '   - **Zero Source Attribution**: Never write `"According to the text/passage/chapter/video/slide"`, `"Based on the notes"`, or `"As mentioned above"`. Every question must be 100% self-contained.',
    raw === 'resource' || raw === 'resources'
      ? [
          '4. RESOURCE SECTION CHECKPOINTS (`*.mcqs`) & MID-LEVEL `exercise` / `assignment` AUTHORING:',
          '   - **Low-Level Section Checkpoints (`overview.mcqs`, `objectives.mcqs`, `introduction.mcqs`, `key_words.mcqs`, `step_by_step_understanding[i].mcqs`)**:',
          '     * Author 2–3 MCQs per section derived strictly from that section’s own text/terms/steps. Use `"options"` (2 or 4 strings), zero-based integer `"correctAnswer"`, and a thorough `"explanation"` covering why the correct option value works and why each distractor value fails.',
          '   - **Mid-Level `exercise` & `assignment` Question Formats**:',
          '     * `multiple_choice`: 4-option Standard MCQs and Odd-One-Out items (`"question"`, `"options"`, zero-based integer `"correctAnswer"`, `"explanation"`).',
          '     * `true_or_false`: Declarative verification items (`"question"`, string `"answer"` set to `"True"` or `"False"`, and `"explanation"`).',
          '     * `fill_in_the_blank`: Populate `"word_bank"` (array of strings containing all correct answers plus plausible Bitew Class 2 distractor terms from the same category) and `"questions"` (each with `"question"` containing `_____`, string `"answer"` matching `"word_bank"`, and `"explanation"`).',
          '     * `open_ended`: Higher-order application/analysis prompts (`"question"`, comprehensive model `"answer"`, and step-by-step `"explanation"`).',
        ].join('\n')
      : [
          '4. JAKE’S 6-PART INSTRUCTIONAL EXPLANATION ARCHITECTURE (`"explanation"` field):',
          '   - Every question’s `"explanation"` MUST be a clear, student-friendly teaching walkthrough containing:',
          '     (1) **Correct Answer Value & Direct Reason**: State the exact correct option value/text (`options[correctAnswer]`) and why it is right.',
          '     (2) **Underlying Rule / Concept**: State the governing grammar rule, mathematical algorithm/place-value principle, or domain concept.',
          '     (3) **Step-by-Step Application**: Walk through how that rule applies specifically to the words, numbers, or scenario in this stem.',
          '     (4) **Distractor Breakdown**: Explicitly explain why the incorrect option values fail (naming the specific calculation error, forgotten regrouping/carry, or category mismatch).',
          '     (5) **Key Takeaway / Tip**: Provide a memorable rule-of-thumb so the student solves similar problems confidently.',
        ].join('\n'),
    '5. SURGICAL SINGLE-QUESTION / SINGLE-FIELD EDIT PRESERVATION RULE:',
    '   - When the prompt asks to update a specific question (e.g., "Update Question 3’s explanation" or `id: "q_item_3"`) or a specific field of an existing question:',
    '     * Return the complete `"after"` document with ALL other questions 100% untouched (identical `"id"`, `"index_id"`, `"question"`, `"options"`, `"correctAnswer"`, and `"explanation"`).',
    '     * On the targeted question(s), keep `"id"` and `"index_id"` (and `"question"`, `"options"`, `"correctAnswer"` if only `"explanation"` was requested) unchanged, and update ONLY the requested field(s).',
  ].join('\n');
}

const BANNED_META_OPTION_REGEX =
  /^(?:all\s+of\s+the\s+above|none\s+of\s+the\s+above|both\s+[a-d]\s+and\s+[a-d]|neither\s+[a-d]\s+nor\s+[a-d]|not\s+sure|i\s+don['’]?t\s+know|all\s+options\s+are\s+correct|none\s+are\s+correct)\s*[.!]*$/i;

const FORBIDDEN_SOURCE_LEAK_REGEX =
  /\b(?:according\s+to\s+the\s+(?:passage|text|chapter|resource|notes|video|transcript|slide|presentation|author|lesson)|based\s+on\s+the\s+(?:passage|text|chapter|resource|notes|video|transcript|slide|presentation|lesson)\s+(?:above|provided|you\s+just\s+read)|as\s+mentioned\s+in\s+the\s+(?:passage|text|chapter|video|slide|notes|lesson)|in\s+the\s+(?:passage|video|slide|transcript)\s+above)\b/i;

function isPlainObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function collectMcqArrayEntries(
  arr: unknown,
  basePath: string,
  out: ExtractedMcqEntry[],
): void {
  if (!Array.isArray(arr)) return;
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    if (!isPlainObject(item)) continue;
    if (!Array.isArray(item.options)) continue;
    out.push({
      path: `${basePath}[${i}]`,
      questionIndex: i,
      id: typeof item.id === 'string' ? item.id : undefined,
      question: typeof item.question === 'string' ? item.question : '',
      options: item.options.map((opt: unknown) => (typeof opt === 'string' ? opt : String(opt ?? ''))),
      correctAnswer: typeof item.correctAnswer === 'number' ? item.correctAnswer : -1,
      explanation: typeof item.explanation === 'string' ? item.explanation : '',
      rawItem: item,
    });
  }
}

/**
 * Extracts all MCQ items (with their exact JSON path) from any of the 5 question-bearing
 * stage documents (`Practice`, `Quiz`, `Present`, `Lesson`, `Resource`).
 */
export function extractStageMcqEntries(
  stage: EngineStage | EngineStageKey | string,
  doc: unknown,
): ExtractedMcqEntry[] {
  const rawStage = String(stage || '').trim().toLowerCase();
  const entries: ExtractedMcqEntry[] = [];

  if (rawStage === 'practice' || rawStage === 'quiz') {
    if (Array.isArray(doc)) {
      collectMcqArrayEntries(doc, 'questions', entries);
    } else if (isPlainObject(doc) && Array.isArray(doc.questions)) {
      collectMcqArrayEntries(doc.questions, 'questions', entries);
    }
    return entries;
  }

  if (!isPlainObject(doc)) return entries;

  if (rawStage === 'present') {
    collectMcqArrayEntries(doc.practiceQuestions, 'practiceQuestions', entries);
    return entries;
  }

  if (rawStage === 'lesson') {
    if (Array.isArray(doc.videos)) {
      doc.videos.forEach((vid: unknown, vIdx: number) => {
        if (isPlainObject(vid)) {
          collectMcqArrayEntries(vid.questions, `videos[${vIdx}].questions`, entries);
        }
      });
    }
    if (Array.isArray(doc.read)) {
      doc.read.forEach((readItem: unknown, rIdx: number) => {
        if (isPlainObject(readItem)) {
          collectMcqArrayEntries(readItem.questions, `read[${rIdx}].questions`, entries);
        }
      });
    }
    collectMcqArrayEntries(doc.practiceQuestions, 'practiceQuestions', entries);
    return entries;
  }

  if (rawStage === 'resource' || rawStage === 'resources') {
    for (const secKey of ['overview', 'objectives', 'introduction', 'key_words']) {
      const sec = doc[secKey];
      if (isPlainObject(sec)) {
        collectMcqArrayEntries(sec.mcqs, `${secKey}.mcqs`, entries);
      }
    }
    if (Array.isArray(doc.step_by_step_understanding)) {
      doc.step_by_step_understanding.forEach((topic: unknown, tIdx: number) => {
        if (isPlainObject(topic)) {
          collectMcqArrayEntries(
            topic.mcqs,
            `step_by_step_understanding[${tIdx}].mcqs`,
            entries,
          );
          const exList = Array.isArray(topic.example)
            ? topic.example
            : isPlainObject(topic.example)
              ? [topic.example]
              : [];
          exList.forEach((ex: unknown, exIdx: number) => {
            if (isPlainObject(ex) && Array.isArray(ex.steps)) {
              ex.steps.forEach((step: unknown, sIdx: number) => {
                if (isPlainObject(step) && Array.isArray(step.check_your_understanding)) {
                  collectMcqArrayEntries(
                    step.check_your_understanding,
                    `step_by_step_understanding[${tIdx}].example[${exIdx}].steps[${sIdx}].check_your_understanding`,
                    entries,
                  );
                }
              });
            }
          });
          const gpList = Array.isArray(topic.guided_practice)
            ? topic.guided_practice
            : isPlainObject(topic.guided_practice)
              ? [topic.guided_practice]
              : [];
          gpList.forEach((gp: unknown, gpIdx: number) => {
            if (isPlainObject(gp) && Array.isArray(gp.steps)) {
              gp.steps.forEach((step: unknown, sIdx: number) => {
                if (!isPlainObject(step)) return;
                if (isPlainObject(step.user_interaction)) {
                  collectMcqArrayEntries(
                    [step.user_interaction],
                    `step_by_step_understanding[${tIdx}].guided_practice[${gpIdx}].steps[${sIdx}].user_interaction`,
                    entries,
                  );
                }
                if (Array.isArray(step.check_your_understanding)) {
                  collectMcqArrayEntries(
                    step.check_your_understanding,
                    `step_by_step_understanding[${tIdx}].guided_practice[${gpIdx}].steps[${sIdx}].check_your_understanding`,
                    entries,
                  );
                }
              });
            }
          });
        }
      });
    }
    for (const assessKey of ['exercise', 'assignment']) {
      const block = doc[assessKey];
      if (isPlainObject(block)) {
        collectMcqArrayEntries(block.multiple_choice, `${assessKey}.multiple_choice`, entries);
        collectMcqArrayEntries(block.mcqs, `${assessKey}.mcqs`, entries);
        collectMcqArrayEntries(block.questions, `${assessKey}.questions`, entries);
      }
    }
    return entries;
  }

  return entries;
}

function normalizeStemSignature(text: string): string {
  return text
    .toLowerCase()
    .replace(/\{|\}/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizeOptionSignature(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.!]+$/, '')
    .trim();
}

/**
 * Phase 3 (Post-Generation Psychometric QA):
 * Deterministically validates newly generated or modified MCQ items across all 5 stages.
 * Returns actionable `issues` so `engineOutputValidator` / `engineExecutionLoop` can
 * trigger a targeted Self-Repair pass if any question violates psychometric quality rules.
 */
export function validateStageMcqQuality(
  stage: EngineStage | EngineStageKey | string,
  before: unknown,
  after: unknown,
): McqQualityCheckResult {
  const beforeEntries = extractStageMcqEntries(stage, before);
  const afterEntries = extractStageMcqEntries(stage, after);

  if (afterEntries.length === 0) {
    return { valid: true, issues: [], checkedCount: 0 };
  }

  // Build lookup of untouched legacy items from `before` so we only enforce strict QA on newly added or edited items
  const beforeSnapshots = new Set<string>(
    beforeEntries.map((e) =>
      JSON.stringify({
        q: e.question.trim(),
        o: e.options.map((x) => x.trim()),
        c: e.correctAnswer,
        ex: e.explanation.trim(),
      }),
    ),
  );

  const issues: string[] = [];
  const seenStems = new Map<string, string>();
  let checkedCount = 0;

  for (const entry of afterEntries) {
    const stemSig = normalizeStemSignature(entry.question);
    const snapKey = JSON.stringify({
      q: entry.question.trim(),
      o: entry.options.map((x) => x.trim()),
      c: entry.correctAnswer,
      ex: entry.explanation.trim(),
    });
    const isModifiedOrNew = !beforeSnapshots.has(snapKey);

    if (stemSig.length >= 12) {
      const priorPath = seenStems.get(stemSig);
      if (priorPath && isModifiedOrNew) {
        issues.push(
          `${entry.path}: Duplicate ("Enemy") question stem matches ${priorPath}. Every question must test a distinct scenario or stimulus.`,
        );
      } else {
        seenStems.set(stemSig, entry.path);
      }
    }

    if (!isModifiedOrNew) continue;
    checkedCount++;

    // 1. Banned Meta-Options check (Haladyna & UCD/Trinity)
    for (let oIdx = 0; oIdx < entry.options.length; oIdx++) {
      const optText = entry.options[oIdx].trim();
      if (BANNED_META_OPTION_REGEX.test(optText)) {
        issues.push(
          `${entry.path}.options[${oIdx}]: Banned meta-option "${optText}". Replace with a concrete content-specific distractor.`,
        );
      }
    }

    // 2. Duplicate Options check (Bitew Class 1 Overlap)
    const optMap = new Map<string, number>();
    for (let oIdx = 0; oIdx < entry.options.length; oIdx++) {
      const sig = normalizeOptionSignature(entry.options[oIdx]);
      if (!sig) continue;
      if (optMap.has(sig)) {
        issues.push(
          `${entry.path}.options[${oIdx}]: Duplicate option "${entry.options[oIdx].trim()}" matches options[${optMap.get(sig)}]. All options in an MCQ must be distinct.`,
        );
      } else {
        optMap.set(sig, oIdx);
      }
    }

    // 3. Forbidden Source Attribution Leak check
    if (FORBIDDEN_SOURCE_LEAK_REGEX.test(entry.question)) {
      issues.push(
        `${entry.path}.question: Contains forbidden external source reference ("According to the text/passage/video/slide..."). Make the question stem 100% self-contained.`,
      );
    }
    if (FORBIDDEN_SOURCE_LEAK_REGEX.test(entry.explanation)) {
      issues.push(
        `${entry.path}.explanation: Contains forbidden external source reference ("According to the text/passage/video/slide..."). Explain the rule directly without citing the source document.`,
      );
    }

    // 4. Stem completeness & `correctAnswer` bounds check
    if (entry.question.trim().length < 8) {
      issues.push(
        `${entry.path}.question: Question stem "${entry.question.trim()}" is too short or incomplete. Write a clear, self-contained question stem.`,
      );
    }
    if (
      !Number.isInteger(entry.correctAnswer) ||
      entry.correctAnswer < 0 ||
      entry.correctAnswer >= entry.options.length
    ) {
      issues.push(
        `${entry.path}.correctAnswer: Invalid 0-based index (${entry.correctAnswer}) for ${entry.options.length} options.`,
      );
    }

    // 5. Explanation substance check
    if (entry.explanation.trim().length < 18) {
      issues.push(
        `${entry.path}.explanation: Explanation is too brief ("${entry.explanation.trim()}"). Provide a clear instructional rationale explaining why the correct option works and why distractors fail.`,
      );
    }
  }

  return {
    valid: issues.length === 0,
    issues,
    checkedCount,
  };
}
