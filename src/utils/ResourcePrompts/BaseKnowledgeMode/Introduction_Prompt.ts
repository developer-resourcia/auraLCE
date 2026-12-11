import { formatChapterSourceForResource } from '../Framework/shared';
import {
  BASE_STEP_SOURCE_FIDELITY_RULE,
  buildBaseStepLanguageDirective,
  type ResourceBaseStepPromptInput,
} from './Overview_Prompt';

export function buildResourceIntroductionStepPrompt(input: ResourceBaseStepPromptInput): string {
  const qCount = Math.max(1, Math.min(5, Math.round(input.mcqsPerSection || 3)));
  return [
    `[RESOURCE BASE KNOWLEDGE — STEP 3 OF 5: INTRODUCTION ONLY]`,
    `Target: Chapter "${input.chapterTitle}" (${input.className || 'Grade Level'} · ${input.subjectName || 'Subject'}).`,
    'Generate ONLY the `introduction` section JSON inside `<aura_bk_introduction>...</aura_bk_introduction>`. Do NOT generate Overview, Objectives, Key Words, Assessment, or prose outside the XML tag.',
    buildBaseStepLanguageDirective(
      input.contentLanguage,
      '`introduction.text` and all MCQ `question` stems & `options`',
    ),
    BASE_STEP_SOURCE_FIDELITY_RULE,
    '',
    '[STRICT `introduction` BEHAVIORAL RULES — WARM INTRODUCTORY SUMMARY WITH EXAMPLES & ANALOGIES]',
    '- Generate **`2` or `3` warm, inviting paragraph strings** in `text` (`3` to `5` natural, flowing sentences per paragraph, addressing the learner directly as `"you"`).',
    '- **Summarized Introductory Preview Across All Topics (Do NOT State Everything!)**:',
    '  * Read across ALL the chapter’s topics and their `Content` / `Directive` below, and write a **high-level, warm introductory summary** that gently connects the big ideas together so the learner feels curious, comfortable, and prepared before diving into the individual topics.',
    '  * **Do NOT dump every fact, rule, formula, classification, or step-by-step detail** into the Introduction — keep it genuinely introductory rather than exhaustive instruction!',
    '- **Warm Tone, Relatable Examples & Everyday Analogies**:',
    '  * Open with a friendly, relatable real-life hook or everyday observation.',
    '  * Weave concrete **examples and relatable analogies** naturally into the paragraphs (preferring helpful analogies modeled in `Directive` first, or familiar school/home/everyday comparisons) so abstract concepts feel immediately intuitive and welcoming.',
    `- \`mcqs\` MUST contain **exactly ${qCount} multiple-choice comprehension questions** assessing meaningful concepts, relationships, and explanations across \`introduction.text\`. Every paragraph in \`text\` MUST contribute information assessed by at least one MCQ (never test trivial wording).`,
    '- Every MCQ MUST use `{"question": "...", "options": ["...", "...", "...", "..."], "correctAnswer": 0, "explanation": "..."}` (`options` = 3 or 4 plausible strings; `correctAnswer` = 0-based integer; NO `"answer"` key; NEVER "All/None of the above").',
    ...(input.sectionPlanHint ? [`- Blueprint guidance: ${input.sectionPlanHint}`] : []),
    '',
    '[OUTPUT FORMAT — RAW XML TAG WRAPPING VALID JSON ONLY]',
    '<aura_bk_introduction>',
    '{',
    '  "text": [',
    '    "Warm opening paragraph introducing the big idea across the chapter topics with a relatable everyday example or analogy.",',
    '    "Second warm paragraph gently summarizing how the upcoming topics connect in real life so the learner feels ready to begin."',
    '  ],',
    '  "mcqs": [',
    '    {',
    '      "question": "Comprehension question stem",',
    '      "options": ["Option A", "Option B", "Option C", "Option D"],',
    '      "correctAnswer": 0,',
    '      "explanation": "Concise English explanation."',
    '    }',
    '  ]',
    '}',
    '</aura_bk_introduction>',
    '',
    formatChapterSourceForResource(input.status, { maxChars: 6000 }),
  ].join('\n');
}
