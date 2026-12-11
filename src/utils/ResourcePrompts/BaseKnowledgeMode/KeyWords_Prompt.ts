import { formatChapterSourceForResource } from '../Framework/shared';
import {
  BASE_STEP_SOURCE_FIDELITY_RULE,
  buildBaseStepLanguageDirective,
  type ResourceBaseStepPromptInput,
} from './Overview_Prompt';

export function buildResourceKeyWordsStepPrompt(input: ResourceBaseStepPromptInput): string {
  const qCount = Math.max(1, Math.min(5, Math.round(input.mcqsPerSection || 3)));
  const exactTermCount =
    typeof input.targetKeyWordCount === 'number' && input.targetKeyWordCount >= 4
      ? Math.max(4, Math.min(6, Math.round(input.targetKeyWordCount)))
      : null;
  return [
    `[RESOURCE BASE KNOWLEDGE — STEP 4 OF 5: KEY WORDS ONLY]`,
    `Target: Chapter "${input.chapterTitle}" (${input.className || 'Grade Level'} · ${input.subjectName || 'Subject'}).`,
    'Generate ONLY the `key_words` section JSON inside `<aura_bk_key_words>...</aura_bk_key_words>`. Do NOT generate Overview, Objectives, Introduction, Assessment, or prose outside the XML tag.',
    buildBaseStepLanguageDirective(
      input.contentLanguage,
      '`key_words.terms` (`word` + `definition`) and all MCQ `question` stems & `options`',
    ),
    BASE_STEP_SOURCE_FIDELITY_RULE,
    '',
    '[STRICT `key_words` BEHAVIORAL RULES]',
    exactTermCount
      ? `- Review \`Content\` across all chapter topics (plus necessary learner-facing terms introduced by \`Directive\` for concepts supported by \`Content\`) and extract **strictly ${exactTermCount} critical academic/scientific vocabulary terms** (\`terms.length === ${exactTermCount}\`, matching the exact key-word count promised in the chapter Overview and powering both the Read glossary and the interactive Key Words matching stage).`
      : '- Review `Content` across all chapter topics (plus necessary learner-facing terms introduced by `Directive` for concepts supported by `Content`) and extract **`4` to `6` critical academic/scientific vocabulary terms** representing the chapter’s core concepts (this powers both the Read glossary and the interactive Key Words matching stage).',
    '- **MANDATORY 1-SENTENCE NON-SELF-REFERENTIAL DEFINITION RULE**:',
    '  * Every `definition` MUST be **strictly 1 clear factual sentence** in simple, age-appropriate standard language.',
    '  * Every `definition` MUST **NEVER include or repeat the target `word` inside its own definition** (e.g., if `word` is `"Money"`, NEVER write `"Money is..."` — define it directly without self-referencing the term!).',
    '  * Use **ZERO analogies, dialect, slang, or culturally obscure expressions** in definitions.',
    `- \`mcqs\` MUST contain **exactly ${qCount} vocabulary multiple-choice questions** testing the meaning, recognition, distinction, or appropriate contextual use of the extracted \`terms\`.`,
    '- Every MCQ MUST use `{"question": "...", "options": ["...", "...", "...", "..."], "correctAnswer": 0, "explanation": "..."}` (`options` = 3 or 4 plausible strings; `correctAnswer` = 0-based integer; NO `"answer"` key; NEVER "All/None of the above").',
    ...(input.sectionPlanHint ? [`- Blueprint guidance: ${input.sectionPlanHint}`] : []),
    '',
    '[OUTPUT FORMAT — RAW XML TAG WRAPPING VALID JSON ONLY]',
    '<aura_bk_key_words>',
    '{',
    '  "terms": [',
    '    { "word": "Term 1", "definition": "Single factual sentence defining Term 1 without repeating Term 1." },',
    '    { "word": "Term 2", "definition": "Single factual sentence defining Term 2 without repeating Term 2." },',
    '    { "word": "Term 3", "definition": "Single factual sentence defining Term 3 without repeating Term 3." },',
    '    { "word": "Term 4", "definition": "Single factual sentence defining Term 4 without repeating Term 4." }',
    '  ],',
    '  "mcqs": [',
    '    {',
    '      "question": "Vocabulary question stem",',
    '      "options": ["Option A", "Option B", "Option C", "Option D"],',
    '      "correctAnswer": 0,',
    '      "explanation": "Concise English explanation."',
    '    }',
    '  ]',
    '}',
    '</aura_bk_key_words>',
    '',
    formatChapterSourceForResource(input.status, { maxChars: 6000 }),
  ].join('\n');
}
