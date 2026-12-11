import type { EngineResourceChapterTopicSource } from '../../engineContextSnapshot';
import { STRICT_MESSAGE_BUBBLE_SYNTAX_RULE } from '../Framework/shared';
import {
  BASE_STEP_SOURCE_FIDELITY_RULE,
  buildBaseStepLanguageDirective,
} from '../BaseKnowledgeMode/Overview_Prompt';

export interface CartridgePhase3BlueprintInput {
  className?: string | null;
  subjectName?: string | null;
  chapterId: string;
  chapterTitle: string;
  chapterDescription?: string;
  chapterObjectives?: string[];
  contentLanguage?: string | null;
  topicsSource: EngineResourceChapterTopicSource[];
}

export interface CartridgeTopicStepPromptInput {
  className?: string | null;
  subjectName?: string | null;
  chapterId: string;
  chapterTitle: string;
  chapterObjectives?: string[];
  contentLanguage?: string | null;
  topicNumber: number;
  topicTitle: string;
  topicSource?: EngineResourceChapterTopicSource | null;
  questionsPerTopic: number;
  approvedTopicPlanSummary?: string;
}

export function formatSingleTopicSourceForResource(
  topicNumber: number,
  topicTitle: string,
  topicSource?: EngineResourceChapterTopicSource | null,
  maxChars = 5500,
): string {
  const lines: string[] = [`[AUTHORITATIVE SOURCE FOR TOPIC ${topicNumber}: "${topicTitle}"]`];
  if (!topicSource) {
    lines.push('Use the Topic title and chapter objectives strictly without inventing unrelated concepts.');
    return lines.join('\n');
  }
  const seenContent = new Set<string>();
  for (const h of topicSource.headings ?? []) {
    if (!h.title && !h.content && !h.comment) continue;
    lines.push(`- Section: ${h.title || 'Heading'}`);
    if (h.content?.trim()) {
      const c = h.content.trim();
      seenContent.add(c);
      lines.push(`  Content (Factual Scope): ${c}`);
    }
    if (h.comment?.trim()) {
      lines.push(`  Directive (Pedagogical Emphasis Only): ${h.comment.trim()}`);
    }
  }
  for (const s of topicSource.segments ?? []) {
    if (!s.title && !s.content && !s.comment) continue;
    const sc = s.content?.trim() ?? '';
    if (sc && seenContent.has(sc) && !s.comment?.trim()) continue;
    lines.push(`- Segment: ${s.title || 'Segment'}`);
    if (sc && !seenContent.has(sc)) lines.push(`  Content (Factual Scope): ${sc}`);
    if (s.comment?.trim()) {
      lines.push(`  Directive (Pedagogical Emphasis Only): ${s.comment.trim()}`);
    }
  }
  const joined = lines.join('\n');
  return joined.length > maxChars ? `${joined.slice(0, maxChars - 16)}\n...[truncated]` : joined;
}

export function formatBoundedAllTopicsForBlueprint(
  topicsSource: ReadonlyArray<EngineResourceChapterTopicSource>,
  maxChars = 6500,
): string {
  if (topicsSource.length === 0) return '[CHAPTER TOPICS]: None extracted; infer from chapter title.';
  const perTopic = Math.max(350, Math.floor(maxChars / topicsSource.length));
  return topicsSource
    .map((tp, idx) =>
      formatSingleTopicSourceForResource(tp.topicNumber || idx + 1, tp.title, tp, perTopic),
    )
    .join('\n\n');
}

export function buildLegacyPhase3BlueprintPrompt(input: CartridgePhase3BlueprintInput): string {
  return [
    '[BLOCK 1: PHASE 3 STEP-BY-STEP BLUEPRINT — LEGACY CARTRIDGE (`legacy`)]',
    `Target: Chapter "${input.chapterTitle}" (${input.className || 'Grade Level'} · ${input.subjectName || 'Subject'}).`,
    `Confirmed Learner Content Language (for downstream Topic generation): **${input.contentLanguage || 'Same as Content'}** (keep this Phase 3 Blueprint report strictly in **English**).`,
    'Selected Cartridge: **Legacy Cartridge** (Classic Non-Interactive Study Notes: distinct teachable-fact 4-sentence paragraphs + per-Topic illustration + Topic MCQs).',
    '- Analyze EVERY Topic in `Topics` in exact order (`1..N`) to plan ONLY `step_by_step_understanding[]` (Phase 3 does NOT generate `exercise` or `assignment`).',
    '- For each Topic:',
    '  1. Identify the distinct, independently assessable teachable facts in that Topic’s `Content` (guided by `Directive`). Each fact will become 1 continuous 4-sentence `bullet_point` (`A. Core Concept -> B. Supporting Evidence 1 -> C. Supporting Evidence 2 -> D. Analogy / Real-World Application`).',
    '  2. Provide 1 concrete **`imageRecommendation`** (`title`, `orientation`: `"landscape" | "portrait"`, self-contained `imagePrompt` with ZERO embedded text/labels, and `description` explaining what learners observe in the visual) so the teacher can upload or generate an optional Topic illustration.',
    '- Keep all Phase 3 blueprint prose strictly in **English** with ZERO em-dashes (`—`). End strictly with `<aura_action>{"intent":"conversation"}</aura_action>`.',
    STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
    '',
    '[BLOCK 2: OUTPUT FORMAT — `<aura_message_bubble>` + `<aura_resource_phase3_report>` + `<aura_action>`]',
    '<aura_message_bubble>',
    '{',
    '  "phase": 3,',
    '  "mode": "phase3_report",',
    '  "status": "awaiting_approval",',
    '  "heading": "Phase 3: Legacy Step-by-Step Blueprint",',
    `  "subtitle": ${JSON.stringify(input.chapterTitle)},`,
    '  "overview": "Concise 1-sentence summary of the planned Legacy topic notes and topic illustration recommendations.",',
    '  "nextActionPrompt": "Click the Phase 3 Blueprint card below to inspect each topic plan and image recommendation in Review Mode, give Feedback, or click Approve to configure topic questions and optional images."',
    '}',
    '</aura_message_bubble>',
    '<aura_resource_phase3_report>',
    '{',
    `  "chapterId": ${JSON.stringify(input.chapterId)},`,
    `  "chapterTitle": ${JSON.stringify(input.chapterTitle)},`,
    '  "selectedCartridge": "legacy",',
    '  "overview": "1-2 sentences explaining how the chapter topics map into structured 4-sentence Legacy study notes and visuals.",',
    '  "recommendedQuestionsPerTopic": 3,',
    '  "topicPlans": [',
    '    {',
    '      "topicNumber": 1,',
    '      "topicTitle": "Exact Topic 1 Title",',
    '      "skillOrFocus": "Primary factual concepts taught in Topic 1",',
    '      "approachSummary": "How Topic 1 Content is broken into distinct 4-sentence teachable-fact paragraphs.",',
    '      "plannedStepsOrBullets": ["Fact 1: ...", "Fact 2: ...", "Fact 3: ..."],',
    '      "imageRecommendation": {',
    '        "title": "Descriptive visual title",',
    '        "orientation": "landscape",',
    '        "imagePrompt": "Clean educational illustration showing ... with zero text or labels.",',
    '        "description": "Illustrates ... so learners visualize the core concept of Topic 1."',
    '      }',
    '    }',
    '  ],',
    '  "summary": [',
    '    "Breaks each Topic into 1:1 teachable-fact 4-sentence paragraphs (A->B->C->D).",',
    '    "Includes 1 tailored illustration prompt and description per Topic."',
    '  ],',
    '  "warnings": []',
    '}',
    '</aura_resource_phase3_report>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    formatBoundedAllTopicsForBlueprint(input.topicsSource),
  ].join('\n');
}

export function buildLegacyTopicStepPrompt(input: CartridgeTopicStepPromptInput): string {
  const qCount = Math.max(1, Math.min(5, Math.round(input.questionsPerTopic || 3)));
  return [
    `[RESOURCE PHASE 3 — LEGACY CARTRIDGE TOPIC ${input.topicNumber}: "${input.topicTitle}"]`,
    `Chapter: "${input.chapterTitle}" (${input.className || 'Grade Level'} · ${input.subjectName || 'Subject'}).`,
    'Generate ONLY this single Topic’s `step_by_step_understanding` JSON object inside `<aura_sbs_topic>...</aura_sbs_topic>`. Do NOT include any other Topic and do NOT include prose outside the XML tag.',
    buildBaseStepLanguageDirective(
      input.contentLanguage,
      '`bullet_points` and all MCQ `question` stems & `options`',
    ),
    BASE_STEP_SOURCE_FIDELITY_RULE,
    '',
    '[STRICT LEGACY CARTRIDGE (`Abigail · Non-Interactive`) RULES FOR THIS TOPIC]',
    `- \`"topic_heading"\` MUST equal ${JSON.stringify(input.topicTitle)} verbatim.`,
    '- Use ONLY this Topic’s `Content` as the factual source and `Directive` as pedagogical guidance. Do NOT borrow facts belonging exclusively to other Topics.',
    '- Identify the distinct, independently assessable teachable facts in this Topic (`2` to `5` facts). Use a strict 1:1 mapping between distinct teachable facts and `bullet_points` (never split one fact across multiple bullets or combine unrelated facts into one bullet).',
    '- **MANDATORY 4-SENTENCE PARAGRAPH (`A -> B -> C -> D`) PER `bullet_point`**:',
    '  * Every item in `bullet_points` MUST be **1 continuous paragraph string containing strictly 4 sentences**:',
    '    - **Sentence A (Core Concept Sentence)**: Clear, age-appropriate statement of the teachable fact.',
    '    - **Sentence B (Supporting Evidence 1 Sentence)**: Standard examples or supporting facts clarifying Sentence A.',
    '    - **Sentence C (Supporting Evidence 2 Sentence)**: Additional supporting evidence deepening Sentences A & B.',
    '    - **Sentence D (Relatable Analogy or Direct Real-World Application)**: Concrete everyday analogy (preferring `Directive` analogies first) or direct observable real-world application if the concept is already a concrete physical object.',
    `- \`"mcqs"\`: Generate **exactly ${qCount} multiple-choice questions** assessing the teachable facts in \`bullet_points\` (\`{"question": "...", "options": ["...", "...", "...", "..."], "correctAnswer": 0, "explanation": "..."}\` — zero-based \`correctAnswer\`, NO \`"answer"\` key, NEVER "All/None of the above").`,
    '- OMIT `explanation_points`, `example`, `concept_map`, and `guided_practice` (strictly forbidden on Legacy Cartridge topics).',
    ...(input.approvedTopicPlanSummary
      ? [`- Approved Phase 3 Plan for this Topic: ${input.approvedTopicPlanSummary}`]
      : []),
    '',
    '[OUTPUT FORMAT — RAW XML TAG WRAPPING VALID JSON ONLY]',
    '<aura_sbs_topic>',
    '{',
    `  "topic_heading": ${JSON.stringify(input.topicTitle)},`,
    '  "bullet_points": [',
    '    "Sentence A core concept. Sentence B supporting fact 1. Sentence C supporting fact 2. Sentence D concrete analogy or real-world application."',
    '  ],',
    '  "mcqs": [',
    '    {',
    '      "question": "Clear comprehension or application question stem",',
    '      "options": ["Option A", "Option B", "Option C", "Option D"],',
    '      "correctAnswer": 0,',
    '      "explanation": "Concise English explanation."',
    '    }',
    '  ]',
    '}',
    '</aura_sbs_topic>',
    '',
    formatSingleTopicSourceForResource(input.topicNumber, input.topicTitle, input.topicSource),
  ].join('\n');
}
