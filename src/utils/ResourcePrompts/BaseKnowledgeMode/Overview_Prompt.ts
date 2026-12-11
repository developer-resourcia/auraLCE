import type { EngineResourceSourceStatus } from '../../engineContextSnapshot';
import {
  SAME_AS_CONTENT_LANGUAGE,
  normalizeQuestionLanguage,
  resolveWebappLanguage,
} from '../../questionLanguages';
import { formatChapterSourceForResource } from '../Framework/shared';

export interface ResourceBaseStepPromptInput {
  className?: string | null;
  subjectName?: string | null;
  chapterId: string;
  chapterTitle: string;
  mcqsPerSection: number;
  contentLanguage?: string | null;
  status: EngineResourceSourceStatus;
  orderedTopics: string[];
  chapterObjectives?: string[];
  targetKeyWordCount?: number;
  generatedKeyWords?: string[];
  phase1Overview?: string;
  sectionPlanHint?: string;
}

export function buildBaseStepLanguageDirective(
  rawContentLanguage: string | null | undefined,
  targetFieldsLabel: string,
): string {
  const contentLanguage = normalizeQuestionLanguage(rawContentLanguage);
  if (contentLanguage === SAME_AS_CONTENT_LANGUAGE) {
    return `LANGUAGE RULE: Author ${targetFieldsLabel} in the same language as the chapter curriculum source, while keeping every MCQ \`"explanation"\` strictly in English.`;
  }
  return `LANGUAGE RULE (${contentLanguage}): Author ${targetFieldsLabel} strictly in **${contentLanguage}**, while keeping every MCQ \`"explanation"\` strictly in **${resolveWebappLanguage()}**.`;
}

export const BASE_STEP_SOURCE_FIDELITY_RULE = [
  'SOURCE FIDELITY & GRADE CLARITY (GES & Cambridge Aligned):',
  '- Topic `Content` is the sole authority for factual scope and taught concepts (if a source claim has a factual inaccuracy, make only the minimum accurate correction without expanding scope).',
  '- Topic `Directive` (`comment`) guides pedagogical emphasis and learner support only; never use it to invent unsupported facts or outcomes.',
  '- Write short, clear, concrete sentences understandable without a dictionary while keeping essential scientific/academic keywords unchanged and explained simply when introduced.',
].join('\n');

export function buildResourceOverviewStepPrompt(input: ResourceBaseStepPromptInput): string {
  const qCount = Math.max(1, Math.min(5, Math.round(input.mcqsPerSection || 3)));
  const topicCount = input.orderedTopics.length || input.status.chapterTopicsSource?.length || 2;
  const actualTerms = (input.generatedKeyWords ?? []).map(w => String(w ?? '').trim()).filter(Boolean);
  const keyWordCount =
    actualTerms.length > 0
      ? actualTerms.length
      : Math.max(4, Math.min(6, Math.round(input.targetKeyWordCount || 5)));
  const selfCheckCount = topicCount;
  return [
    `[RESOURCE BASE KNOWLEDGE — STEP 1 OF 5: OVERVIEW ONLY]`,
    `Target: Chapter "${input.chapterTitle}" (${input.className || 'Grade Level'} · ${input.subjectName || 'Subject'}).`,
    'Generate ONLY the `overview` section JSON inside `<aura_bk_overview>...</aura_bk_overview>`. Do NOT generate Objectives, Introduction, Key Words, Assessment, or prose outside the XML tag.',
    buildBaseStepLanguageDirective(
      input.contentLanguage,
      '`overview.text` and all MCQ `question` stems & `options`',
    ),
    BASE_STEP_SOURCE_FIDELITY_RULE,
    '',
    '[CHAPTER STRUCTURE & UPCOMING ACTIVITY FACTS FOR THE OVERVIEW HEADS-UP]',
    `- Topics covered in this chapter (${topicCount}): ${
      input.orderedTopics.length > 0
        ? input.orderedTopics.map((t, i) => `Topic ${i + 1}: "${t}"`).join('; ')
        : 'Derived from the chapter curriculum content below'
    }.`,
    `- Key Words to learn & match: **${keyWordCount} essential key words**${
      actualTerms.length > 0 ? ` (${actualTerms.join(', ')})` : ''
    } — introduced in the Read glossary and practiced in the interactive **Key Words matching activity**.`,
    `- Section reading check-ins: **${qCount} quick Multiple-Choice check question${qCount === 1 ? '' : 's'}** after each reading section.`,
    '- Post-lesson **Exercise** & **Assignment** stages: Each stage features **True or False**, **Multiple Choice**, and **Fill-in-the-Blank (with a word bank)** questions (`5` of each format) — first checking chapter understanding in the Exercise and then reinforcing mastery with fresh scenarios in the Assignment.',
    `- Final **Assessment** stage: **${selfCheckCount} "I can..." self-check reflection statement${selfCheckCount === 1 ? '' : 's'}** to confirm mastery at the end of the chapter.`,
    '',
    '[STRICT `overview` BEHAVIORAL RULES — WARM WELCOME + FULL CHAPTER HEADS-UP]',
    '- `text` MUST be an array of **`1` or `2` warm, welcoming learner-facing paragraphs** (`3` to `5` clear sentences per paragraph, addressing the learner directly as `"you"`):',
    '  1. **Warm Welcome & What the Entire Chapter Is About**: Warmly welcome the learner to the chapter, explain what the entire chapter is about as a whole, and highlight the core ideas and skills they will learn across its topics (using the topics and their contents below to paint an inviting big picture without teaching detailed rules yet).',
    `  2. **Clear Heads-Up of What to Expect**: Give the learner an encouraging roadmap of everything ahead in this chapter resource — exploring the **${topicCount} step-by-step topic lessons** with quick Multiple-Choice section check-ins, learning and matching **${keyWordCount} key words** in the Key Words activity, tackling both an **Exercise** and an **Assignment** spanning **True or False, Multiple Choice, and Fill-in-the-Blank** questions, and finishing with a short **"I can..." self-check assessment**.`,
    `- \`mcqs\` MUST contain **exactly ${qCount} multiple-choice comprehension questions** grounded directly in \`overview.text\`, checking that the learner understood what the chapter is about, what they will learn, and what to expect.`,
    '- Every MCQ MUST use `{"question": "...", "options": ["...", "...", "...", "..."], "correctAnswer": 0, "explanation": "..."}` (`options` = 3 or 4 plausible, mutually exclusive strings; `correctAnswer` = 0-based integer index; NO `"answer"` key; NEVER "All of the above" or "None of the above").',
    ...(input.sectionPlanHint ? [`- Blueprint guidance: ${input.sectionPlanHint}`] : []),
    '',
    '[OUTPUT FORMAT — RAW XML TAG WRAPPING VALID JSON ONLY]',
    '<aura_bk_overview>',
    '{',
    '  "text": [',
    '    "Warm welcome paragraph explaining what the entire chapter is about and what you will learn across its topics.",',
    `    "Friendly heads-up paragraph previewing the ${keyWordCount} key words and matching game, the ${topicCount} step-by-step topic lessons, the Exercise and Assignment spanning True or False, Multiple Choice, and Fill-in-the-Blank questions, and the final self-check."`,
    '  ],',
    '  "mcqs": [',
    '    {',
    '      "question": "Clear comprehension question stem",',
    '      "options": ["Option A", "Option B", "Option C", "Option D"],',
    '      "correctAnswer": 0,',
    '      "explanation": "Concise English explanation grounded in overview.text."',
    '    }',
    '  ]',
    '}',
    '</aura_bk_overview>',
    '',
    formatChapterSourceForResource(input.status, { maxChars: 6000 }),
  ].join('\n');
}
