import { formatChapterSourceForResource } from '../Framework/shared';
import {
  BASE_STEP_SOURCE_FIDELITY_RULE,
  buildBaseStepLanguageDirective,
  type ResourceBaseStepPromptInput,
} from './Overview_Prompt';

export function buildResourceObjectivesStepPrompt(input: ResourceBaseStepPromptInput): string {
  const qCount = Math.max(1, Math.min(5, Math.round(input.mcqsPerSection || 3)));
  const outlineObjectives = (
    input.chapterObjectives ??
    input.status.chapterObjectives ??
    []
  )
    .map(o => String(o ?? '').trim())
    .filter(Boolean);
  const topicCount = input.orderedTopics.length;
  const langRaw = String(input.contentLanguage ?? '').trim().toLowerCase();
  const isExplicitNonEnglish =
    Boolean(langRaw) && langRaw !== 'same as content' && !langRaw.startsWith('english');

  return [
    `[RESOURCE BASE KNOWLEDGE — STEP 2 OF 5: LEARNING OBJECTIVES ONLY]`,
    `Target: Chapter "${input.chapterTitle}" (${input.className || 'Grade Level'} · ${input.subjectName || 'Subject'}).`,
    'Generate ONLY the `objectives` section JSON inside `<aura_bk_objectives>...</aura_bk_objectives>`. Do NOT generate Overview, Introduction, Key Words, Assessment, or prose outside the XML tag.',
    buildBaseStepLanguageDirective(
      input.contentLanguage,
      '`objectives.text` and all MCQ `question` stems & `options`',
    ),
    BASE_STEP_SOURCE_FIDELITY_RULE,
    ...(outlineObjectives.length > 0
      ? [
          '',
          `[AUTHORITATIVE CHAPTER OBJECTIVES FROM OUTLINE (${outlineObjectives.length} — FETCHED DIRECTLY FROM CHAPTER)]`,
          ...outlineObjectives.map((obj, idx) => `  ${idx + 1}. ${JSON.stringify(obj)}`),
        ]
      : topicCount > 0
        ? [
            '',
            `[DECLARED CHAPTER TOPICS IN EXACT ORDER (${topicCount})]`,
            ...input.orderedTopics.map((t, idx) => `  ${idx + 1}. ${t}`),
          ]
        : []),
    '',
    '[STRICT `objectives` BEHAVIORAL RULES]',
    ...(outlineObjectives.length > 0
      ? [
          isExplicitNonEnglish
            ? `- **FETCH FROM CHAPTER OUTLINE RULE**: \`text\` MUST translate the **exact ${outlineObjectives.length} Authoritative Chapter Objectives from the Outline above 1-to-1 in exact order** into **${input.contentLanguage}** (\`text.length === ${outlineObjectives.length}\`). Do NOT invent new objectives, merge objectives, or drop any objective.`
            : `- **FETCH VERBATIM FROM CHAPTER OUTLINE RULE**: \`text\` MUST copy the **exact ${outlineObjectives.length} Authoritative Chapter Objectives from the Outline above 100% verbatim in exact order** (\`text.length === ${outlineObjectives.length}\`) — do NOT paraphrase, reword, add, or drop any objective!`,
        ]
      : [
          topicCount > 0
            ? `- Generate **exactly ${topicCount} objective${topicCount === 1 ? '' : 's'}** in \`text\` (\`text.length === ${topicCount}\`), matching the **exact order of \`Topics\`** (Objective N measures ONLY Topic N’s primary observable learner outcome).`
            : '- Generate 2 to 4 clear measurable chapter learning objectives in `text`, each expressing one primary observable learner outcome.',
          '- Every objective string MUST begin strictly with **`"You will be able to "`** (or its direct target-language equivalent when a non-English Content Language is active) followed by a grade-appropriate observable action verb (`identify`, `describe`, `explain`, `distinguish`, `recognize`, `classify`, `correct`, `construct`, `use`, `apply`).',
        ]),
    `- \`mcqs\` MUST contain **exactly ${qCount} multiple-choice questions** assessing the learner abilities in \`objectives.text\`: each question MUST require the learner to **perform or demonstrate the objective’s action** on a concrete instance rather than merely recalling the wording of the objective! Collectively assess every objective in \`text\`.`,
    '- Every MCQ MUST use `{"question": "...", "options": ["...", "...", "...", "..."], "correctAnswer": 0, "explanation": "..."}` (`options` = 3 or 4 plausible strings; `correctAnswer` = 0-based integer; NO `"answer"` key; NEVER "All/None of the above").',
    ...(input.sectionPlanHint ? [`- Blueprint guidance: ${input.sectionPlanHint}`] : []),
    '',
    '[OUTPUT FORMAT — RAW XML TAG WRAPPING VALID JSON ONLY]',
    '<aura_bk_objectives>',
    '{',
    '  "text": [',
    ...(outlineObjectives.length > 0 && !isExplicitNonEnglish
      ? outlineObjectives.map(
          (obj, idx) => `    ${JSON.stringify(obj)}${idx < outlineObjectives.length - 1 ? ',' : ''}`,
        )
      : ['    "You will be able to ..."']),
    '  ],',
    '  "mcqs": [',
    '    {',
    '      "question": "Concrete task stem demonstrating the objective action",',
    '      "options": ["Option A", "Option B", "Option C", "Option D"],',
    '      "correctAnswer": 0,',
    '      "explanation": "Concise English explanation."',
    '    }',
    '  ]',
    '}',
    '</aura_bk_objectives>',
    '',
    formatChapterSourceForResource(input.status, { maxChars: 6000 }),
  ].join('\n');
}
