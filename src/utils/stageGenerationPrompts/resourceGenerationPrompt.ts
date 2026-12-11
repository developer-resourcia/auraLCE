import type { EngineResourceCartridge } from '../engineContextSnapshot';
import { ABIGAIL_PEDAGOGICAL_FOUNDATION_RULES } from '../ResourcePrompts/Framework/shared';
import { buildStep2SourceScopingDirections } from '../sourceContentEngine';
import { buildStep2McqAuthoringDirections } from '../mcqQualityEngine';
import { buildStep2QuestionFormatDirections } from '../questionFormatEngine';

export interface ResourceGenerationPromptOptions {
  baseKnowledgeOnly?: boolean;
  selectedCartridge?: EngineResourceCartridge | null;
}

const CARTRIDGE_GENERATION_RULES: Record<EngineResourceCartridge, string> = {
  'tree-stepwise':
    '  * **Tree Stepwise Cartridge (`tree-stepwise`)**: `step_by_step_understanding[]` items use `topic_heading`, `bullet_points` (2 4-sentence passages), `explanation_points` (3 generalized rules), `example` array (`problem`, `steps[]` with `"understand_this"`, `"follow_this"`, `"know_this"`, `"remember_this"`, and multi-row `"type": "text" | "equation"` `value` node boxes connected via `parent_id` and `exp_index`, `summary`, `final_answer`), `guided_practice` array, and `mcqs`. Never mix legacy `description`/`explanation`/`emphasis`/`warning` keys inside `example.steps[]`.',
  'image-stepwise':
    '  * **Image Stepwise Cartridge (`image-stepwise`)**: Same StepWise `example` structure, except `steps[].value` uses `"type": "image"` (`{"type": "image", "content": ["<verified_image_url>"]}`) with ZERO `parent_id` line connections.',
  'concept-mapping':
    '  * **Concept Mapping Cartridge (`concept-mapping`)**: `step_by_step_understanding[]` items use `topic_heading`, `bullet_points`, `explanation_points`, `concept_map` (`pills`, `summary`, `examples` with slot `mapping`) and/or `rule` (`pattern_slots.slots`, `mapped_examples`), object `guided_practice` (`question`, `sentence`, `comment`, `steps[]` with `highlighted_sentence`, `final_answer`), and `mcqs`. Do NOT include `example.steps`.',
  legacy:
    '  * **Legacy Cartridge (`legacy`)**: `step_by_step_understanding[]` items use ONLY `id`, `index_id`, `topic_heading`, `bullet_points` (1 continuous 4-sentence `A->B->C->D` paragraph per teachable fact), and `mcqs` (1 MCQ per `bullet_point`; omit `explanation_points`, `example`, `concept_map`, `guided_practice`).',
};

export function buildResourceGenerationPrompt(
  options?: ResourceGenerationPromptOptions,
): string {
  if (options?.baseKnowledgeOnly) {
    return [
      'STAGE GENERATION CONTRACT: RESOURCE (Base Knowledge Foundation Only)',
      '- `"after"` MUST be the complete Resource JSON object. Keep existing `"title"` and `"id"` values unchanged; assign unique string `"id"` (`"res_kw_1"`, `"res_mcq_1"`) and sequential 1-based `"index_id"` for new items. Never output `null` for optional strings.',
      '- Populate ONLY the targeted Base Knowledge sections (`"overview"`, `"objectives"`, `"introduction"`, `"key_words"`, `"assessment"`). Copy `"step_by_step_understanding"`, `"exercise"`, and `"assignment"` unchanged from `Stored document` (leaving them `[]` when empty in `Stored document`).',
      ABIGAIL_PEDAGOGICAL_FOUNDATION_RULES,
      '- SECTION CHECKPOINT MCQ QUALITY & FORMAT: Derive each section’s `mcqs` strictly from that individual section’s own content (`overview.mcqs` <- `overview.text`, `objectives.mcqs` <- `objectives.text`, `introduction.mcqs` <- `introduction.text`, `key_words.mcqs` <- `key_words.terms`). Each MCQ uses `{"id": "...", "index_id": 1, "question": "...", "options": ["...", "...", "...", "..."], "correctAnswer": 0, "explanation": "..."}` with 3-4 plausible, parallel, mutually exclusive options, zero-based integer `correctAnswer`, balanced `$...$` / `{...}` delimiters, and English `explanation` (NO `"answer"` key and NEVER "All/None of the above").',
    ].join('\n');
  }

  const cartridgeLines = options?.selectedCartridge
    ? [CARTRIDGE_GENERATION_RULES[options.selectedCartridge]]
    : [
        CARTRIDGE_GENERATION_RULES['tree-stepwise'],
        CARTRIDGE_GENERATION_RULES['image-stepwise'],
        CARTRIDGE_GENERATION_RULES['concept-mapping'],
        CARTRIDGE_GENERATION_RULES.legacy,
      ];

  return [
    'STAGE GENERATION CONTRACT: RESOURCE (Chapter Study Material — Tree Stepwise, Image Stepwise, Concept Mapping & Legacy Cartridges)',
    '- "after" MUST be the complete Resource JSON object. Keep the existing top-level "title" and all existing "topic_heading" strings unchanged (titles belong to Outline).',
    '- Keep all existing "id" values unchanged. For new list items, assign unique string "id" values (e.g. "res_item_1", "res_mcq_1") and sequential 1-based "index_id" values. Never output null for optional string fields.',
    '- Section structure: "overview", "objectives", and "introduction" use `{"text": ["..."], "mcqs": [...]}` (or string arrays). "key_words" uses `{"terms": [{"id": "...", "index_id": 1, "word": "...", "definition": "..."}], "mcqs": [...]}`.',
    '- SOURCE HIERARCHY & BASE KNOWLEDGE PEDAGOGY (GES & Cambridge aligned):',
    '  * Topic `Content` (`Material.content`) is authoritative for factual scope and learning outcomes (apply minimum accuracy corrections if a source claim is inaccurate without expanding scope); Topic `Directive` (`Material.comment`) guides pedagogical emphasis, strategies, and modeled analogies only.',
    '  * `overview`: `text` has 1-2 warm, welcoming learner-facing paragraphs explaining what the entire chapter is about, what learners will learn across its topics, and a concrete heads-up of what to expect (the exact count of Key Words & matching game, step-by-step topic lessons, Exercise & Assignment spanning True or False, Multiple Choice, and Fill-in-the-Blank questions, and final self-check) + 2-5 comprehension `mcqs`.',
    '  * `objectives`: `text` uses the Chapter’s approved Outline `objectives` verbatim (unless explicitly editing or translating into a foreign Content Language) + 2-5 `mcqs` requiring learners to demonstrate/perform the objective actions on concrete instances.',
    '  * `introduction`: `text` has 2-3 warm, inviting introductory summary paragraphs across all chapter topics using relatable everyday examples and analogies to prepare learners for the topics ahead without dumping every rule or detail + 2-5 `mcqs`.',
    '  * `key_words`: `terms` has 4-6 critical academic terms, each with a 1-sentence factual `definition` that NEVER repeats/includes the target `word` in its own definition (never `"Money is..."`) and uses ZERO analogies + 2-5 vocabulary `mcqs`.',
    '  * `assessment`: 1 concise `"I can "` (or target-language equivalent) self-evaluation statement per Topic in exact Topic order, factual and measurable with ZERO analogies or slang.',
    '  * `exercise` & `assignment`: When populated, prioritize observable skill demonstration over bare definition recall, scramble `fill_in_the_blank.word_bank`, never use "All/None of the above", and ensure `assignment` tests fresh skill instances/targets without duplicating `exercise` items.',
    '- CARTRIDGE FIDELITY RULE (match the Cartridge specified in User instruction / Stored document):',
    ...cartridgeLines,
    ...(options?.selectedCartridge === 'concept-mapping' || options?.selectedCartridge === 'legacy'
      ? []
      : [
          '- StepWise `value` object: either `{"type": "image", "content": ["..."]}` or `{"type": "text" | "equation", "content": [{"row_index": 1, "row": [{"id": "s1_r1_b1", "data": "...", "parent_id": [{"id": "...", "exp_index": 1}]}]}]}` where `parent_id` only references box IDs from earlier rows/steps in the same example and valid `exp_index` values in that step.',
        ]),
    '- CONTENT LANGUAGE RULE: Honor any language specified in User instruction for learner-facing sections (`overview`, `objectives`, `introduction`, `key_words`, `step_by_step_understanding`, `exercise`, `assignment`) and question stems/options, while keeping `"report"` and every question `"explanation"` strictly in English.',
    '- Section checkpoints (`mcqs`, `multiple_choice`, `check_your_understanding`, `user_interaction`): every MCQ MUST use `"options"` as a string array of 2 to 4 non-empty strings and `"correctAnswer"` as a zero-based integer (`0` to `options.length - 1`), plus `"question"` and `"explanation"`. Do NOT use `"answer"` on MCQs.',
    '- Non-MCQ exercise/assignment items (`true_or_false`, `open_ended`, `fill_in_the_blank.questions`): use non-empty `"question"` and string `"answer"` (do NOT use `"correctAnswer"`).',
    buildStep2SourceScopingDirections('Resource'),
    buildStep2McqAuthoringDirections('Resource'),
    buildStep2QuestionFormatDirections('Resource'),
  ].join('\n');
}
