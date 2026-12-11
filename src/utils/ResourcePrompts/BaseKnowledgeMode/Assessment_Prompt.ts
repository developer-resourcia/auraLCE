import { formatChapterSourceForResource } from '../Framework/shared';
import {
  BASE_STEP_SOURCE_FIDELITY_RULE,
  buildBaseStepLanguageDirective,
  type ResourceBaseStepPromptInput,
} from './Overview_Prompt';

export function buildResourceAssessmentStepPrompt(input: ResourceBaseStepPromptInput): string {
  const topicCount = input.orderedTopics.length;
  return [
    `[RESOURCE BASE KNOWLEDGE — STEP 5 OF 5: SELF-CHECK ASSESSMENT ONLY]`,
    `Target: Chapter "${input.chapterTitle}" (${input.className || 'Grade Level'} · ${input.subjectName || 'Subject'}).`,
    'Generate ONLY the `assessment` self-evaluation checklist JSON inside `<aura_bk_assessment>...</aura_bk_assessment>`. Do NOT generate Overview, Objectives, Introduction, Key Words, MCQs, or prose outside the XML tag.',
    buildBaseStepLanguageDirective(input.contentLanguage, '`assessment` statements'),
    BASE_STEP_SOURCE_FIDELITY_RULE,
    ...(topicCount > 0
      ? [
          '',
          `[DECLARED CHAPTER TOPICS IN EXACT ORDER (${topicCount})]`,
          ...input.orderedTopics.map((t, idx) => `  ${idx + 1}. ${t}`),
        ]
      : []),
    '',
    '[STRICT `assessment` BEHAVIORAL RULES]',
    topicCount > 0
      ? `- Generate **exactly ${topicCount} statement${topicCount === 1 ? '' : 's'}** (\`assessment.length === ${topicCount}\`), matching the **exact order of \`Topics\`** (Statement N converts Topic N’s primary learner competence into one concise self-evaluation item).`
      : '- Generate 2 to 4 concise learner self-evaluation statements covering the chapter’s primary competencies.',
    '- Every statement MUST begin strictly with **`"I can "`** (or its direct target-language first-person `"I can ..."` equivalent when a non-English Content Language is active).',
    '- Each statement MUST describe **one clear, measurable, factual learner ability**.',
    '- Use **ZERO analogies, ZERO local/cultural references, ZERO slang, ZERO unnecessary explanation**, and do NOT combine multiple unrelated abilities into one statement.',
    ...(input.sectionPlanHint ? [`- Blueprint guidance: ${input.sectionPlanHint}`] : []),
    '',
    '[OUTPUT FORMAT — RAW XML TAG WRAPPING VALID JSON ONLY]',
    '<aura_bk_assessment>',
    '{',
    '  "assessment": [',
    '    "I can ..."',
    '  ]',
    '}',
    '</aura_bk_assessment>',
    '',
    formatChapterSourceForResource(input.status, { maxChars: 5500 }),
  ].join('\n');
}
