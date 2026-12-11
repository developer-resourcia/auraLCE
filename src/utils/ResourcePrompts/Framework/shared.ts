import { z } from 'zod';
import type {
  EngineResourceCartridge,
  EngineResourceSourceStatus,
} from '../../engineContextSnapshot';
import type { ResourceFormat } from '../../resourceSchema';
import {
  BubbleHighlightItemSchema,
  BubbleStatItemSchema,
  BubbleSummarySchema,
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  extractAuraMessageBubbleEnvelope,
  recoverBubblePayloadFromMalformedJson,
  sanitizeJsonStringWithInnerQuoteRepair,
  splitBubbleHeadingAndSubtitle,
  stripEmDashesFromBubbleProse,
} from '../../OutlinePrompts/Framework/shared';
import {
  SAME_AS_CONTENT_LANGUAGE,
  normalizeQuestionLanguage,
  resolveWebappLanguage,
} from '../../questionLanguages';
import {
  normalizeStructuredChatItem,
  type StructuredAssessmentChatItem,
  type StructuredAssessmentChatView,
} from '../../AssessmentPrompts/Framework/shared';
import type { EngineResourcePhase3Report } from '../Phase3Mode';

export { STRICT_MESSAGE_BUBBLE_SYNTAX_RULE };

export const ABIGAIL_PEDAGOGICAL_FOUNDATION_RULES = [
  '[ABIGAIL PEDAGOGICAL & SOURCE FIDELITY RULES — GES & CAMBRIDGE ALIGNED]',
  '- **Grade & Language Clarity**: Align to GES & Cambridge standards for the target grade. Use short, concrete sentences understandable without a dictionary; keep essential scientific/academic keywords unchanged and explain them simply when introduced.',
  '- **Source Hierarchy (`Content` vs `Directive`)**: `Content` (`Material.content`) is the sole factual & outcome authority; `Directive` (`Material.comment`) guides emphasis, difficulties, and modeled analogies only (never expands scope). If `Content` has a factual inaccuracy, apply only the minimum accurate correction without expanding the topic.',
  '- **Priority**: `1. Valid JSON Schema -> 2. Academic Accuracy -> 3. Source Fidelity -> 4. Scope Boundaries -> 5. Grade Fit -> 6. Curriculum Alignment -> 7. Style`.',
  '- **Analogy Boundary**: ZERO analogies/cultural references in `key_words` definitions, `assessment`, `exercise`, or `assignment`. Use warm everyday examples and relatable analogies (preferring `Directive` analogies first) in `introduction` and instructional `bullet_points`.',
].join('\n');

export const RESOURCE_BASE_KNOWLEDGE_BEHAVIOR_SPEC = [
  '[EXACT BASE KNOWLEDGE SECTION BEHAVIORAL SPECIFICATION (ALL 5 SHARED SECTIONS)]',
  '1. **`overview` (`{ "text": string[], "mcqs": MCQ[] }`)**: `1` to `2` warm, welcoming learner-facing paragraphs explaining **what the entire chapter is about**, **what the learner will learn** across its topics, and a **concrete heads-up of what to expect** (the exact number `N` of Key Words to learn & match, the step-by-step topic lessons with quick section checks, the **Exercise** and **Assignment** spanning **True or False, Multiple Choice, and Fill-in-the-Blank** questions, and the final `"I can..."` Self-Check Assessment) + `2-5` comprehension `mcqs`.',
  '2. **`objectives` (`{ "text": string[], "mcqs": MCQ[] }`)**: Fetched **directly from the Chapter’s approved Outline `objectives`** verbatim (or translated 1-to-1 when a foreign Content Language is chosen; derived `"You will be able to "` outcomes per Topic only if the Chapter has no Outline objectives) + `2-5` `mcqs` requiring learners to demonstrate/perform those objective actions on concrete instances.',
  '3. **`introduction` (`{ "text": string[], "mcqs": MCQ[] }`)**: `2` to `3` **warm, inviting introductory summary paragraphs** across all the chapter’s topic contents — gently introducing the big picture with relatable **everyday examples and analogies** so the learner feels prepared for the topics ahead **without stating every rule or detail** + `2-5` comprehension `mcqs`.',
  '4. **`key_words` (`{ "terms": [{ "id", "index_id", "word", "definition" }], "mcqs": MCQ[] }`)**: `4` to `6` critical academic terms across topics (powering Read + the Key Words matching stage); each `definition` MUST be **1 factual sentence** with ZERO analogies/slang and MUST **NEVER include or repeat the target `word` inside its own definition** (never `"Money is..."`!) + `2-5` vocabulary `mcqs`.',
  '5. **`assessment` (`string[]`)**: 1 self-evaluation statement per Topic in exact `Topics` order (`assessment.length === Topics.length`), each starting with `"I can "` (or target-language equivalent) and stating 1 measurable, factual learner ability with ZERO analogies, slang, or combined skills.',
].join('\n');

export function isSelfReferentialKeyWordDefinition(word: string, definition: string): boolean {
  const cleanWord = String(word ?? '').trim();
  const cleanDef = String(definition ?? '').trim();
  if (cleanWord.length < 2 || !cleanDef) return false;
  const escaped = cleanWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const selfRefPrefix = new RegExp(
    `^(?:(?:a|an|the|le|la|les|un|une)\\s+|l['’])?${escaped}\\s+(?:is|are|was|were|means?|refers?\\s+to|describes?|names?|denotes?|est|sont|signifie|désigne)\\b`,
    'i',
  );
  return selfRefPrefix.test(cleanDef);
}

export type ResourceSurgicalTargetKind = NonNullable<
  EngineResourceSourceStatus['surgicalTargetKind']
>;

export interface ResourceCartridgeSpec {
  id: EngineResourceCartridge;
  marker: 'A' | 'B' | 'C' | 'D';
  label: string;
  shortSummary: string;
  dataAttr: string;
}

export const RESOURCE_CARTRIDGE_SPECS: ReadonlyArray<ResourceCartridgeSpec> = [
  {
    id: 'tree-stepwise',
    marker: 'A',
    label: 'Tree Stepwise Cartridge',
    shortSummary:
      'Stepwise Textual and Equation Illustrations with hierarchical linkages, Explanations, and Guided Practice.',
    dataAttr: 'data-engine-resource-cartridge-tree-stepwise',
  },
  {
    id: 'image-stepwise',
    marker: 'B',
    label: 'Image Stepwise Cartridge',
    shortSummary:
      'Stepwise Image Illustrations without hierarchical linkages, Explanations, and Guided Practice.',
    dataAttr: 'data-engine-resource-cartridge-image-stepwise',
  },
  {
    id: 'concept-mapping',
    marker: 'C',
    label: 'Concept Mapping Cartridge',
    shortSummary:
      'Stepwise Concept Map Illustrations, Explanations and Guided Practice.',
    dataAttr: 'data-engine-resource-cartridge-concept-mapping',
  },
  {
    id: 'legacy',
    marker: 'D',
    label: 'Legacy Cartridge',
    shortSummary:
      'Classic Study Notes without Stepwise Approach.',
    dataAttr: 'data-engine-resource-cartridge-legacy',
  },
];

export function normalizeResourceCartridge(value: unknown): EngineResourceCartridge | null {
  const raw = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, '-');
  if (!raw) return null;
  if (raw === 'tree-stepwise' || raw === 'stepwise' || raw === 'step-wise' || raw === 'equation-stepwise' || raw === 'text-stepwise') {
    return 'tree-stepwise';
  }
  if (raw === 'image-stepwise' || raw === 'image-step-wise') {
    return 'image-stepwise';
  }
  if (raw === 'concept-mapping' || raw === 'concept-map') {
    return 'concept-mapping';
  }
  if (raw === 'legacy') {
    return 'legacy';
  }
  return null;
}

export function isValidResourceCartridge(value: unknown): value is EngineResourceCartridge {
  return (
    value === 'tree-stepwise' ||
    value === 'image-stepwise' ||
    value === 'concept-mapping' ||
    value === 'legacy'
  );
}

export function toUnderlyingResourceFormat(
  cartridge?: EngineResourceCartridge | string | null,
): ResourceFormat {
  const norm = normalizeResourceCartridge(cartridge);
  if (norm === 'concept-mapping') return 'concept-mapping';
  if (norm === 'legacy') return 'legacy';
  return 'stepwise';
}

export function inferExistingResourceCartridge(content: unknown): EngineResourceCartridge | null {
  if (!content || typeof content !== 'object' || Array.isArray(content)) return null;
  const obj = content as Record<string, any>;
  if (!Array.isArray(obj.step_by_step_understanding)) return null;
  const topics = obj.step_by_step_understanding;
  const hasStepwiseExample = topics.some(
    (t: any) =>
      t &&
      typeof t === 'object' &&
      (Array.isArray(t.example) || (t.example && typeof t.example === 'object' && Array.isArray(t.example.steps))),
  );
  if (hasStepwiseExample) {
    const allSteps = topics.flatMap((t: any) => {
      const exs = Array.isArray(t?.example) ? t.example : t?.example ? [t.example] : [];
      return exs.flatMap((ex: any) => (Array.isArray(ex?.steps) ? ex.steps : []));
    });
    const hasImageStep = allSteps.some(
      (s: any) =>
        typeof s?.value === 'string' ||
        (s?.value && typeof s.value === 'object' && String(s.value.type ?? '').toLowerCase() === 'image'),
    );
    const hasTreeStep = allSteps.some(
      (s: any) =>
        s?.value &&
        typeof s.value === 'object' &&
        ['text', 'equation'].includes(String(s.value.type ?? '').toLowerCase()),
    );
    if (hasImageStep && !hasTreeStep) return 'image-stepwise';
    return 'tree-stepwise';
  }
  const hasConcept = topics.some(
    (t: any) =>
      t &&
      typeof t === 'object' &&
      (t.concept_map ||
        (t.rule && Array.isArray(t.rule.pattern_slots?.slots)) ||
        (t.guided_practice && !Array.isArray(t.guided_practice))),
  );
  if (hasConcept) return 'concept-mapping';
  return 'overview' in obj && 'exercise' in obj ? 'legacy' : null;
}

export function formatResourceCartridgeLabel(
  cartridge?: EngineResourceCartridge | string | null,
): string {
  const norm = normalizeResourceCartridge(cartridge);
  if (norm === 'tree-stepwise') return 'Tree Stepwise Cartridge';
  if (norm === 'image-stepwise') return 'Image Stepwise Cartridge';
  if (norm === 'concept-mapping') return 'Concept Mapping Cartridge';
  if (norm === 'legacy') return 'Legacy Cartridge';
  return 'Selected Cartridge';
}

/**
 * Extracts an explicit cartridge choice from user text (e.g. from a submitted `resource_setup`
 * card or an explicit typed prompt naming the cartridge).
 */
export function extractResourceCartridgeFromText(
  text?: string | null,
): EngineResourceCartridge | null {
  const raw = String(text ?? '').trim();
  if (!raw) return null;
  if (/\bimage\s+step\s*-?\s*wise(?:\s+cartridge)?\b/i.test(raw)) return 'image-stepwise';
  if (/\btree\s+step\s*-?\s*wise(?:\s+cartridge)?\b/i.test(raw)) return 'tree-stepwise';
  if (/\bstep\s*-?\s*wise(?:\s+cartridge)?\b/i.test(raw)) return 'tree-stepwise';
  if (/\bconcept\s*-?\s*mapping(?:\s+cartridge)?\b/i.test(raw)) return 'concept-mapping';
  if (/\blegacy\s+cartridge\b|\b(?:use|using|based\s+on)\s+(?:the\s+)?legacy\b/i.test(raw)) {
    return 'legacy';
  }
  return null;
}

const BROAD_RESOURCE_BUILD_INTENT_RE =
  /\b(?:create|generate|build|draft|write|author|prepare|plan|make|start|regenerate|rebuild)\b[\s\S]{0,40}\b(?:chapter\s+)?(?:resource|resources|study\s+(?:guide|material)|coursebook|textbook)\b|\b(?:full|complete|entire)\s+resource\b/i;

const CHANGE_RESOURCE_SETUP_RE =
  /\b(?:change|switch|choose|pick|select|reconfigure|configure)\s+(?:the\s+)?(?:resource\s+)?(?:cartridge|setup|language)\b/i;

/**
 * Detects surgical single-section edit requests when a chapter already has a populated resource,
 * so minor edits (e.g. fixing a typo in `overview` or editing question 2 in `exercise`) bypass
 * the Phase 1 setup gate.
 */
export function detectResourceSurgicalTargetKind(
  userText: string,
  hasExistingResource?: boolean,
): ResourceSurgicalTargetKind | null {
  if (!hasExistingResource) return null;
  const raw = String(userText ?? '').trim();
  if (!raw || BROAD_RESOURCE_BUILD_INTENT_RE.test(raw) || CHANGE_RESOURCE_SETUP_RE.test(raw)) {
    return null;
  }
  const hasEditVerb =
    /\b(?:update|edit|fix|revise|rewrite|replace|add|remove|delete|improve|shorten|expand|refine|change|correct)\b/i.test(
      raw,
    );
  if (!hasEditVerb) return null;
  if (/\boverview\b/i.test(raw)) return 'overview';
  if (/\bobjectives?\b/i.test(raw)) return 'objectives';
  if (/\bintroduction\b/i.test(raw)) return 'introduction';
  if (/\bkey\s*[-_ ]?words?\b|\bglossary\b|\bterms?\b/i.test(raw)) return 'key_words';
  if (/\bassignment\b/i.test(raw)) return 'assignment';
  if (/\bexercise\b|\bfill\s+in\s+the\s+blank\b|\btrue\s+or\s+false\b|\bopen[- ]ended\b/i.test(raw)) {
    return 'exercise';
  }
  if (
    /\bworked\s+example\b|\bguided\s+practice\b|\bconcept\s+map\b|\bstep[- ]by[- ]step\b|\btopic\s*#?\s*\d+\b|\bcheckpoint\b/i.test(
      raw,
    )
  ) {
    return 'step_by_step_understanding';
  }
  return null;
}

export function resolveResourceSetupRoute(
  userText: string,
  options: {
    selectedCartridge?: EngineResourceCartridge | null;
    hasExistingResource?: boolean;
  },
): {
  routeType: 'clarify_setup' | 'proceed';
  cartridge: EngineResourceCartridge | null;
} {
  const raw = String(userText ?? '').trim();
  if (CHANGE_RESOURCE_SETUP_RE.test(raw) && !extractResourceCartridgeFromText(raw)) {
    return { routeType: 'clarify_setup', cartridge: null };
  }
  const explicitCartridge = extractResourceCartridgeFromText(raw);
  const resolvedCartridge = explicitCartridge ?? options.selectedCartridge ?? null;
  if (!resolvedCartridge) {
    return { routeType: 'clarify_setup', cartridge: null };
  }
  return { routeType: 'proceed', cartridge: resolvedCartridge };
}

export function buildDeterministicMissingResourceSetupMessage(
  chapterTitle?: string | null,
  topicTitles?: ReadonlyArray<string>,
): string {
  const cleanChapter = chapterTitle?.trim() || 'Selected Chapter';
  const cleanTopics = (topicTitles ?? []).map(t => t.trim()).filter(Boolean);
  return [
    `### Phase 1: Required Resource Setup`,
    `#### ${cleanChapter}`,
    '',
    `Before planning and generating the chapter resource for **"${cleanChapter}"**, confirm **which cartridge** the resource should be based on and select the **content language**.`,
    '',
    `- **Topics in Scope**: ${cleanTopics.length}`,
    `- **Step Wise Cartridge**: Worked examples with step-by-step text, image, or equation row boxes, interactive guided practice, and section checkpoints.`,
    `- **Concept Mapping Cartridge**: Pattern slots, concept maps, mapped examples, and interactive rule-based guided practice.`,
    `- **Legacy Cartridge**: Classic chapter study guide with overview, objectives, key words, bullet-point topics, exercises, and assignments.`,
    `- **Content Language**: Defaults to **Same as Content**, or select **English**, **French**, **Spanish**, etc. (applies to learner sections and question stems/options; proposals and explanations remain in ${resolveWebappLanguage()}).`,
    '',
    `Select a resource cartridge and content language in the active card below to continue.`,
  ].join('\n');
}

export const ResourceMessageBubbleSchema = z.object({
  phase: z.number().int().min(1).max(3).optional(),
  mode: z.string().min(1),
  status: z.string().min(1).optional(),
  heading: z.string().min(1),
  subtitle: z.string().optional(),
  overview: z.string().min(1),
  summary: BubbleSummarySchema.optional(),
  stats: z.array(BubbleStatItemSchema).optional(),
  highlights: z.array(BubbleHighlightItemSchema).optional(),
  nextActionPrompt: z.string().optional(),
});

export type ResourceMessageBubblePayload = z.infer<typeof ResourceMessageBubbleSchema>;

export function formatResourceBubbleAsMarkdown(bubble: ResourceMessageBubblePayload): string {
  const split = splitBubbleHeadingAndSubtitle(bubble.heading, bubble.subtitle);
  const lines: string[] = [`### ${stripEmDashesFromBubbleProse(split.heading)}`];
  if (split.subtitle) {
    lines.push(`#### ${stripEmDashesFromBubbleProse(split.subtitle)}`);
  }
  lines.push('', stripEmDashesFromBubbleProse(bubble.overview));
  const statTopicEntry = (bubble.stats ?? []).find(s => /topics?\s+in\s+scope/i.test(s.label));
  let extractedTopicCount: number | null =
    statTopicEntry && /^\d+$/.test(statTopicEntry.value.trim())
      ? Number(statTopicEntry.value.trim())
      : null;
  const filteredHighlights = (bubble.highlights ?? []).filter(h => {
    const m = h.label.match(/^topics?\s+in\s+scope(?:\s*\((\d+)\))?$/i);
    if (m) {
      if (extractedTopicCount === null) {
        if (m[1]) extractedTopicCount = Number(m[1]);
        else if (/^\d+$/.test(h.summary.trim())) extractedTopicCount = Number(h.summary.trim());
        else {
          const parts = h.summary
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
          if (parts.length > 0) extractedTopicCount = parts.length;
        }
      }
      return false;
    }
    if (/^topic\s*#?\s*\d+\b/i.test(h.label.trim())) return false;
    return true;
  });
  if (extractedTopicCount !== null || filteredHighlights.length > 0) {
    lines.push('');
    if (extractedTopicCount !== null) {
      lines.push(`- **Topics in Scope**: ${extractedTopicCount}`);
    }
    for (const h of filteredHighlights) {
      lines.push(
        `- **${stripEmDashesFromBubbleProse(h.label)}**: ${stripEmDashesFromBubbleProse(h.summary)}`,
      );
    }
  }
  if (bubble.nextActionPrompt?.trim()) {
    lines.push('', stripEmDashesFromBubbleProse(bubble.nextActionPrompt.trim()));
  }
  return lines.join('\n');
}

/**
 * Builds a structured `<AuraMessageCard>` view for Resource Phase 1 Blueprint and setup turns.
 */
export function buildStructuredResourceChatView(
  rawText: string,
  fallbackTopicCount?: number | null,
  report?: EngineResourcePhase1Report | null,
  phase2Report?: EngineResourcePhase2Report | null,
  phase3Report?: EngineResourcePhase3Report | null,
): StructuredAssessmentChatView | null {
  const text = String(rawText ?? '').trim();
  if (phase3Report) {
    const cartridgeLabel = formatResourceCartridgeLabel(phase3Report.selectedCartridge);
    const lines = text.split(/\r?\n/);
    const headingLine = lines.find(l => /^#{1,3}\s+/.test(l.trim()));
    const isUpdated = /\bupdated\b/i.test(headingLine || '');
    const rawHeading = headingLine
      ? headingLine.trim().replace(/^#+\s*/, '')
      : `Phase 3: ${cartridgeLabel.replace(/\s+Cartridge$/i, '')} Blueprint`;
    const splitHdr = splitBubbleHeadingAndSubtitle(
      rawHeading,
      phase3Report.chapterTitle,
      'Resource',
    );
    const totalStepImages = (phase3Report.imageStepwiseTopics ?? []).reduce(
      (sum, tp) => sum + tp.stepImages.length,
      0,
    );
    return {
      heading: splitHdr.heading,
      subtitle: splitHdr.subtitle || phase3Report.chapterTitle,
      badge: isUpdated ? 'Resource · Phase 3 Updated' : 'Resource · Phase 3',
      overview: stripEmDashesFromBubbleProse(phase3Report.overview),
      summary:
        phase3Report.summary.length >= 2
          ? phase3Report.summary.slice(0, 4).map(stripEmDashesFromBubbleProse)
          : [
              `Plans Step-by-Step Understanding across ${phase3Report.topicPlans.length} topic${phase3Report.topicPlans.length === 1 ? '' : 's'} using ${cartridgeLabel}.`,
              `Recommends ${phase3Report.recommendedQuestionsPerTopic} checkpoint question${phase3Report.recommendedQuestionsPerTopic === 1 ? '' : 's'} per topic.`,
            ],
      stats: [
        { label: 'Cartridge', value: cartridgeLabel.replace(/\s+Cartridge$/i, '') },
        { label: 'Topics Planned', value: String(phase3Report.topicPlans.length) },
        ...(phase3Report.selectedCartridge === 'image-stepwise' && totalStepImages > 0
          ? [{ label: 'Step Images', value: String(totalStepImages) }]
          : []),
        {
          label: 'Questions / Topic',
          value: String(phase3Report.recommendedQuestionsPerTopic),
        },
      ],
      sectionLabel: `${cartridgeLabel.replace(/\s+Cartridge$/i, '')} Topic Plans`,
      sectionCountLabel: `${phase3Report.topicPlans.length} Topic${phase3Report.topicPlans.length === 1 ? '' : 's'}`,
      items: phase3Report.topicPlans.map(tp =>
        normalizeStructuredChatItem({
          label: `Topic ${tp.topicNumber}: ${tp.topicTitle}`,
          sublabel: tp.imageRecommendation
            ? 'Includes Image Recommendation'
            : `${phase3Report.recommendedQuestionsPerTopic} Suggested MCQs`,
          detail: stripEmDashesFromBubbleProse(tp.approachSummary),
          ...(tp.plannedStepsOrBullets.length >= 2
            ? { bullets: tp.plannedStepsOrBullets.slice(0, 4) }
            : {}),
        }),
      ),
      nextActionPrompt:
        'Click the Phase 3 Blueprint card below to inspect all topic plans in Review Mode, give Feedback to revise it, or click Approve to configure topic checkpoints and generate each topic step by step.',
    };
  }
  if (phase2Report) {
    const lines = text.split(/\r?\n/);
    const headingLine = lines.find(l => /^#{1,3}\s+/.test(l.trim()));
    const isUpdated = /\bupdated\b/i.test(headingLine || '');
    const rawHeading = headingLine
      ? headingLine.trim().replace(/^#+\s*/, '')
      : 'Phase 2: Base Knowledge Blueprint';
    const splitHdr = splitBubbleHeadingAndSubtitle(
      rawHeading,
      phase2Report.chapterTitle,
      'Resource',
    );
    return {
      heading: splitHdr.heading,
      subtitle: splitHdr.subtitle || phase2Report.chapterTitle,
      badge: isUpdated ? 'Resource · Updated' : 'Resource · Phase 2',
      overview: stripEmDashesFromBubbleProse(phase2Report.description),
      summary: [
        'Plans how chapter curriculum content maps into Overview, Objectives, Introduction, Key Words, and Assessment.',
        `Defines ${phase2Report.keyWordsPlan.plannedTerms.length} vocabulary terms powering both the Read glossary and the Key Words matching exercise.`,
        `Translates chapter objectives into ${phase2Report.assessmentPlan.plannedStatements.length} first-person "I can..." self-check statements.`,
      ],
      stats: [
        { label: 'Base Sections', value: '5' },
        { label: 'Key Words', value: String(phase2Report.keyWordsPlan.plannedTerms.length) },
        { label: 'Self-Checks', value: String(phase2Report.assessmentPlan.plannedStatements.length) },
        { label: 'MCQs / Section', value: String(phase2Report.recommendedMcqsPerSection) },
      ],
      sectionLabel: 'Base Knowledge Blueprint',
      sectionCountLabel: '5 Base Sections',
      items: [
        normalizeStructuredChatItem({
          label: 'Overview + MCQs',
          sublabel: `${phase2Report.recommendedMcqsPerSection} Checkpoints`,
          detail: stripEmDashesFromBubbleProse(phase2Report.overviewPlan.summary),
        }),
        normalizeStructuredChatItem({
          label: 'Objectives + MCQs',
          sublabel: `${phase2Report.objectivesPlan.plannedPoints.length || 'Chapter'} Objectives`,
          detail: stripEmDashesFromBubbleProse(phase2Report.objectivesPlan.summary),
        }),
        normalizeStructuredChatItem({
          label: 'Introduction + MCQs',
          sublabel: `${phase2Report.recommendedMcqsPerSection} Checkpoints`,
          detail: stripEmDashesFromBubbleProse(phase2Report.introductionPlan.summary),
        }),
        normalizeStructuredChatItem({
          label: 'Key Words + Matching & MCQs',
          sublabel: `${phase2Report.keyWordsPlan.plannedTerms.length} Terms`,
          detail: stripEmDashesFromBubbleProse(phase2Report.keyWordsPlan.summary),
        }),
        normalizeStructuredChatItem({
          label: 'Assessment Self-Checks',
          sublabel: `${phase2Report.assessmentPlan.plannedStatements.length} "I can..." Statements`,
          detail: stripEmDashesFromBubbleProse(phase2Report.assessmentPlan.summary),
        }),
      ],
      nextActionPrompt:
        'Click the Phase 2 Base Knowledge Blueprint card below to inspect all 5 planned sections in Review Mode, give Feedback to revise it, or click Approve to generate Base Knowledge.',
    };
  }
  if (report) {
    const recLabel = formatResourceCartridgeLabel(
      report.cartridgeRecommendation.recommendedCartridge,
    );
    const totalCheckpoints = report.topics.reduce(
      (sum, t) => sum + (t.suggestedCheckpointCount || 2),
      0,
    );
    const lines = text.split(/\r?\n/);
    const headingLine = lines.find(l => /^#{1,3}\s+/.test(l.trim()));
    const isUpdated = /\bupdated\b/i.test(headingLine || '');
    const rawHeading = headingLine
      ? headingLine.trim().replace(/^#+\s*/, '')
      : 'Phase 1: Chapter Resource Blueprint';
    const splitHdr = splitBubbleHeadingAndSubtitle(rawHeading, report.chapterTitle, 'Resource');
    return {
      heading: splitHdr.heading,
      subtitle: splitHdr.subtitle || report.chapterTitle,
      badge: isUpdated ? 'Resource · Updated' : 'Resource · Phase 1',
      overview: stripEmDashesFromBubbleProse(report.chapterOverview),
      summary: [
        `Analyzes "${report.chapterTitle}" across ${report.topics.length} curriculum topic${report.topics.length === 1 ? '' : 's'} and ${report.keyVocabulary.length} key vocabulary term${report.keyVocabulary.length === 1 ? '' : 's'}.`,
        `Recommends ${recLabel} based on the chapter's conceptual structure and worked-example demands.`,
        'Plans low-level section checkpoints alongside chapter Exercise and Assignment assessments.',
      ],
      stats: [
        { label: 'Topics in Scope', value: String(report.topics.length) },
        { label: 'Key Terms', value: String(report.keyVocabulary.length) },
        { label: 'Suggested Cartridge', value: recLabel.replace(/\s+Cartridge$/i, '') },
        { label: 'Section Checkpoints', value: String(totalCheckpoints) },
      ],
      sectionLabel: 'Chapter Topics & Cartridge Recommendation',
      sectionCountLabel: `${report.topics.length} Topic${report.topics.length === 1 ? '' : 's'}`,
      items: [
        normalizeStructuredChatItem({
          label: `Recommended: ${recLabel}`,
          detail: stripEmDashesFromBubbleProse(report.cartridgeRecommendation.rationale),
        }),
        ...report.topics.map(tp =>
          normalizeStructuredChatItem({
            label: `Topic ${tp.topicNumber}: ${tp.title}`,
            sublabel: `${tp.suggestedCheckpointCount} Suggested Checkpoints`,
            detail: stripEmDashesFromBubbleProse(tp.summary),
            ...(tp.keyConcepts.length >= 2 ? { bullets: tp.keyConcepts.slice(0, 4) } : {}),
          }),
        ),
      ],
      nextActionPrompt:
        'Click the Phase 1 Resource Blueprint card below to inspect the full analysis in Review Mode, give Feedback to revise it, or click Approve to proceed to Phase 2: Base Knowledge Blueprint.',
    };
  }

  if (!/^###\s+Phase\s*1\s*:\s*Required Resource Setup\b/im.test(text)) {
    return null;
  }

  const lines = text.split(/\r?\n/);
  let heading = '';
  let explicitSubtitle = '';
  const paragraphs: string[] = [];
  const rawItems: StructuredAssessmentChatItem[] = [];
  let parsedTopicCount: number | null =
    typeof fallbackTopicCount === 'number' && Number.isFinite(fallbackTopicCount)
      ? Math.max(0, Math.round(fallbackTopicCount))
      : null;
  let countedIndividualTopicBullets = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || /^---+$/.test(trimmed)) continue;
    const h4Sub = trimmed.match(/^####\s+(.+)$/);
    if (
      h4Sub &&
      heading &&
      !explicitSubtitle &&
      paragraphs.length === 0 &&
      rawItems.length === 0
    ) {
      explicitSubtitle = h4Sub[1].trim();
      continue;
    }
    const hMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (hMatch && !heading) {
      heading = hMatch[1].trim();
      continue;
    }
    if (/^#{5,6}\s+/.test(trimmed)) continue;
    const subBullet = rawLine.match(/^\s{2,}[-*•]\s+(.+)$/);
    if (subBullet) {
      if (/^topic\s*#?\s*\d+\b/i.test(subBullet[1].trim())) {
        countedIndividualTopicBullets += 1;
        continue;
      }
      if (rawItems.length > 0) {
        const prev = rawItems[rawItems.length - 1];
        prev.bullets = [...(prev.bullets ?? []), subBullet[1].trim()];
      }
      continue;
    }
    const topItem = trimmed.match(/^(?:\d+[.)]|[-*•])\s+(.+)$/);
    if (topItem) {
      const body = topItem[1].trim();
      const splitBold = body.match(/^\*\*([^*]+)\*\*\s*(?:—|–|-|:)\s*(.+)$/);
      const label = splitBold
        ? splitBold[1].trim()
        : body.replace(/^\*\*|\*\*$/g, '').trim();
      const detail = splitBold ? splitBold[2].trim() : undefined;
      const scopeMatch = label.match(/^topics?\s+in\s+scope(?:\s*\((\d+)\))?$/i);
      if (scopeMatch) {
        if (parsedTopicCount === null) {
          if (scopeMatch[1]) parsedTopicCount = Number(scopeMatch[1]);
          else if (detail && /^\d+$/.test(detail)) parsedTopicCount = Number(detail);
          else if (detail) {
            const commaCount = detail
              .split(',')
              .map(s => s.trim())
              .filter(Boolean).length;
            if (commaCount > 0) parsedTopicCount = commaCount;
          }
        }
        continue;
      }
      if (/^topic\s*#?\s*\d+\b/i.test(label)) {
        countedIndividualTopicBullets += 1;
        continue;
      }
      rawItems.push(detail ? { label, detail } : { label });
      continue;
    }
    paragraphs.push(trimmed);
  }

  if (!heading || !paragraphs[0]) return null;
  if (parsedTopicCount === null && countedIndividualTopicBullets > 0) {
    parsedTopicCount = countedIndividualTopicBullets;
  }
  const splitHdr = splitBubbleHeadingAndSubtitle(heading, explicitSubtitle);
  const normalizedItems = rawItems.map(normalizeStructuredChatItem);
  const stats: Array<{ label: string; value: string }> = [
    ...(parsedTopicCount !== null
      ? [{ label: 'Topics in Scope', value: String(parsedTopicCount) }]
      : []),
    { label: 'Cartridge Options', value: String(RESOURCE_CARTRIDGE_SPECS.length) },
  ];

  return {
    heading: splitHdr.heading,
    ...(splitHdr.subtitle ? { subtitle: splitHdr.subtitle } : {}),
    badge: 'Resource · Input Needed',
    overview: stripEmDashesFromBubbleProse(paragraphs[0]),
    stats,
    ...(normalizedItems.length > 0
      ? {
          sectionLabel: 'Required Setup',
          sectionCountLabel: `${normalizedItems.length} Setup Item${normalizedItems.length === 1 ? '' : 's'}`,
          items: normalizedItems,
        }
      : { items: [] }),
    ...(paragraphs.length > 1
      ? { nextActionPrompt: stripEmDashesFromBubbleProse(paragraphs[paragraphs.length - 1]) }
      : {}),
  };
}

export function parseResourceMessageBubble(rawReply: string): {
  bubble: ResourceMessageBubblePayload | null;
  markdown: string | null;
} {
  const envelope = extractAuraMessageBubbleEnvelope(rawReply);
  if (!envelope) return { bubble: null, markdown: null };
  let parsedJson: unknown = null;
  try {
    parsedJson = JSON.parse(sanitizeJsonStringWithInnerQuoteRepair(envelope));
  } catch {
    parsedJson = recoverBubblePayloadFromMalformedJson(envelope);
  }
  const checked = ResourceMessageBubbleSchema.safeParse(parsedJson);
  if (!checked.success) return { bubble: null, markdown: null };
  return {
    bubble: checked.data,
    markdown: formatResourceBubbleAsMarkdown(checked.data),
  };
}

export function buildCartridgeSpecificResourceDirections(
  cartridge?: EngineResourceCartridge | null,
  rawContentLanguage?: string | null,
): string {
  const norm = normalizeResourceCartridge(cartridge) ?? 'tree-stepwise';
  const normalizedLang = normalizeQuestionLanguage(rawContentLanguage);
  const langDirective =
    normalizedLang === SAME_AS_CONTENT_LANGUAGE
      ? 'CONTENT LANGUAGE RULE: Author learner-facing sections (`overview`, `objectives`, `introduction`, `key_words`, `step_by_step_understanding`, `exercise`, `assignment`) and question stems/options in the same language as the chapter curriculum source, while keeping all proposal bubbles, review reports, and question `explanation` fields strictly in English.'
      : `CONTENT LANGUAGE RULE (${normalizedLang}): Author ALL learner-facing resource text (\`overview.text\`, \`objectives.text\`, \`introduction.text\`, \`key_words.terms\`, \`step_by_step_understanding\` explanations/examples/guided practice, and all \`mcqs\`/\`exercise\`/\`assignment\` question stems & distractors) strictly in **${normalizedLang}**, while keeping all proposal bubbles, review reports, and question \`explanation\` fields strictly in **${resolveWebappLanguage()}**!`;

  if (norm === 'image-stepwise') {
    return [
      'SELECTED CARTRIDGE CONTRACT: IMAGE STEPWISE CARTRIDGE (`image-stepwise`)',
      '- Structure every item in `step_by_step_understanding[]` using StepWise worked `example` steps where `value` uses `"type": "image"` (`{ "type": "image", "content": ["<verified_image_url>"] }`, plus optional `annotations` pins linked via `exp_index` to `follow_this`) with ZERO `parent_id` line connections, alongside `understand_this`, `follow_this`, `know_this`, `remember_this`, `guided_practice`, and `mcqs`.',
      '- Preserve exact `Topics` order; present `example.problem` and `guided_practice[].problem` as raw unresolved tasks with NO instructional prefix; write `explanation_points` as 3 generalized rules and `bullet_points` as 2 extended 4-sentence passages with no UI tags; make `guided_practice` use a meaningfully different problem from `example`.',
      '- In `exercise` and `assignment`, prioritize skill demonstration over bare definition recall, scramble `fill_in_the_blank.word_bank`, never use "All/None of the above", and ensure `assignment` tests fresh skill instances without duplicating `exercise` targets.',
      '- Lock `"Cartridge: Image Stepwise Cartridge"` and the selected language explicitly into `refinedPrompt` and `proposal.stats`.',
      langDirective,
    ].join('\n');
  }

  if (norm === 'concept-mapping') {
    return [
      'SELECTED CARTRIDGE CONTRACT: CONCEPT MAPPING CARTRIDGE (`concept-mapping`)',
      '- Structure every item in `step_by_step_understanding[]` for the Concept Mapping Cartridge: include `topic_heading`, `bullet_points`, `explanation_points`, `concept_map` (`{ "pills": [{ "id": "...", "name": "...", "explanation": "..." }], "summary": "...", "examples": [{ "id": "...", "sentence": "...", "syntax": "...", "explanation": "...", "mapping": { "<PillName>": { "value": "...", "description": "...", "explanation": "...", "emphasis": "..." } } }] }`), and object `guided_practice` (`{ "question": "...", "sentence": "...", "comment": "...", "steps": [{ "id": "...", "step_number": 1, "title": "...", "explanation": "...", "user_interaction": { "question": "...", "options": ["...", "...", "...", "..."], "correctAnswer": 0 }, "result": { "highlighted_sentence": "...", "comment": "..." }, "check_your_understanding": [] }], "final_answer": "..." }`), plus `mcqs`.',
      '- Do NOT emit StepWise `example.steps[].value` row boxes when building a Concept Mapping Cartridge.',
      '- Preserve exact `Topics` order, keep `explanation_points` generalized (3 concise rules) and `bullet_points` as 2 extended 4-sentence passages, and ensure `assignment` tests fresh skill instances distinct from `exercise`.',
      '- Lock `"Cartridge: Concept Mapping Cartridge"` and the selected language explicitly into `refinedPrompt` and `proposal.stats`.',
      langDirective,
    ].join('\n');
  }

  if (norm === 'legacy') {
    return [
      'SELECTED CARTRIDGE CONTRACT: LEGACY CARTRIDGE (`legacy`)',
      '- Structure the resource strictly for the Legacy Cartridge: include `overview`, `objectives`, `introduction`, `key_words`, `step_by_step_understanding[]` containing ONLY `{ "id": "...", "index_id": 1, "topic_heading": "...", "bullet_points": ["..."], "mcqs": [...] }` (do NOT include `explanation_points`, `example`, `concept_map`, or `guided_practice` on Legacy Cartridge topics!), `exercise`, and `assignment`.',
      '- Preserve exact `Topics` order (1 object per Topic). Each `bullet_point` MUST represent 1 distinct, independently assessable teachable fact written as ONE continuous 4-sentence paragraph (`A. Core Concept -> B. Supporting Evidence 1 -> C. Supporting Evidence 2 -> D. Relatable Analogy or Direct Real-World Application`), with 1 MCQ per `bullet_point` (`mcqs.length === bullet_points.length`). Ensure `assignment` tests knowledge targets distinct from `exercise`.',
      '- Lock `"Cartridge: Legacy Cartridge"` and the selected language explicitly into `refinedPrompt` and `proposal.stats`.',
      langDirective,
    ].join('\n');
  }

  return [
    'SELECTED CARTRIDGE CONTRACT: TREE STEPWISE CARTRIDGE (`tree-stepwise`)',
    '- Structure every item in `step_by_step_understanding[]` for the Tree Stepwise Cartridge: include `topic_heading`, `bullet_points`, `explanation_points`, StepWise worked `example` array using `"type": "text"` or `"type": "equation"` multi-row `content` node trees (`[{ "row_index": 1, "row": [{ "id": "s1_r1_b1", "data": "...", "parent_id": null }] }, { "row_index": 2, "row": [{ "id": "s1_r2_b1", "data": "...", "parent_id": [{ "id": "s1_r1_b1", "exp_index": 1 }] }] }]`) with `parent_id` line connections and numbered `exp_index` explanations in `follow_this`, plus `understand_this`, `know_this`, `remember_this`, `guided_practice`, and `mcqs`.',
    '- Preserve exact `Topics` order; present `example.problem` and `guided_practice[].problem` as raw unresolved tasks with NO instructional prefix; use UI tags (`%Pill,#HEX%...%Pill%`, `%Highlight,#HEX%...%Highlight%`, `%Bold,#HEX%...%Bold%`, `%Underline,#HEX%...%Underline%`) ONLY on intermediate `"text"` rows while keeping initial/final representations plain text; write `explanation_points` (3 generalized rules), `bullet_points` (2 extended 4-sentence passages), and `example.summary.summary_points` (3-4 chronological reasoning actions with zero UI IDs/hex codes); make `guided_practice` use a meaningfully different problem from `example`, and ensure `assignment` tests fresh skill instances distinct from `exercise`.',
    '- Lock `"Cartridge: Tree Stepwise Cartridge"` and the selected language explicitly into `refinedPrompt` and `proposal.stats`.',
    langDirective,
  ].join('\n');
}
export interface EngineResourceTopicBlueprint {
  topicNumber: number;
  title: string;
  summary: string;
  keyConcepts: string[];
  workedExampleOrActivityIdea?: string;
  suggestedCheckpointCount: number;
}

export interface EngineResourceCartridgeEvaluation {
  cartridge: EngineResourceCartridge;
  suitability: 'Recommended' | 'Alternative' | 'Less Suited';
  reason: string;
}

export interface EngineResourceStepImageSuggestion {
  title: string;
  topicTitle?: string;
  gridLayout?: 'landscape' | 'portrait';
  imagePrompt: string;
  referenceSpec: string;
}

export interface EngineResourcePhase1Report {
  id: string;
  chapterId: string;
  chapterTitle: string;
  title: string;
  description: string;
  chapterOverview: string;
  learningObjectives: string[];
  keyVocabulary: Array<{ term: string; definition: string }>;
  topics: EngineResourceTopicBlueprint[];
  cartridgeRecommendation: {
    recommendedCartridge: EngineResourceCartridge;
    rationale: string;
    stepwiseNotes?: string;
    evaluations: EngineResourceCartridgeEvaluation[];
  };
  stepImageSuggestions: EngineResourceStepImageSuggestion[];
  assessmentPlan: {
    sectionCheckpointsSummary: string;
    exercisePlan: string;
    assignmentPlan: string;
  };
  summary: string[];
  warnings: string[];
}

export interface EngineResourceBaseSectionPlan {
  summary: string;
  sourceMapping: string;
  plannedPoints: string[];
  mcqFocus: string;
  sampleMcqStem?: string;
  suggestedImagePrompt?: string;
}

export interface EngineResourcePhase2Report {
  id: string;
  chapterId: string;
  chapterTitle: string;
  title: string;
  description: string;
  recommendedMcqsPerSection: number;
  overviewPlan: EngineResourceBaseSectionPlan;
  objectivesPlan: EngineResourceBaseSectionPlan;
  introductionPlan: EngineResourceBaseSectionPlan;
  keyWordsPlan: {
    summary: string;
    sourceMapping: string;
    plannedTerms: Array<{ word: string; definition: string }>;
    mcqFocus: string;
    sampleMcqStem?: string;
  };
  assessmentPlan: {
    summary: string;
    toneNote: string;
    plannedStatements: string[];
  };
  summary: string[];
  warnings: string[];
}

const AURA_RESOURCE_PHASE1_TAG_RE =
  /<aura_?resource_?phase1_?report\b[^>]*>\s*([\s\S]*?)\s*(?:<\/aura_?resource_?phase1_?report\s*>|(?=<aura_?(?:action|message_?bubble|lookup)\b)|$)/i;
const AURA_RESOURCE_PHASE2_TAG_RE =
  /<aura_?resource_?phase2_?report\b[^>]*>\s*([\s\S]*?)\s*(?:<\/aura_?resource_?phase2_?report\s*>|(?=<aura_?(?:action|message_?bubble|lookup)\b)|$)/i;

export function stripResourcePhaseTags(rawText: string): string {
  return String(rawText ?? '')
    .replace(
      /```(?:json)?\s*<aura_?resource_?phase[123]_?report\b[^>]*>[\s\S]*?(?:<\/aura_?resource_?phase[123]_?report\s*>\s*```|```|$)/gi,
      '',
    )
    .replace(
      /<aura_?resource_?phase[123]_?report\b[^>]*>[\s\S]*?(?:<\/aura_?resource_?phase[123]_?report\s*>|$)/gi,
      '',
    )
    .trim();
}

export function parseResourcePhase1Report(
  rawReply: string,
  options?: {
    chapterId?: string | null;
    chapterTitle?: string | null;
    knownTopics?: ReadonlyArray<{ title: string }>;
    knownObjectives?: ReadonlyArray<string>;
  },
): EngineResourcePhase1Report | null {
  const match = String(rawReply ?? '').match(AURA_RESOURCE_PHASE1_TAG_RE);
  if (!match || !match[1]) return null;
  let obj: any = null;
  const rawPayload = match[1]
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    obj = JSON.parse(sanitizeJsonStringWithInnerQuoteRepair(rawPayload));
  } catch {
    try {
      const start = rawPayload.indexOf('{');
      const end = rawPayload.lastIndexOf('}');
      if (start >= 0 && end > start) {
        obj = JSON.parse(sanitizeJsonStringWithInnerQuoteRepair(rawPayload.slice(start, end + 1)));
      }
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;

  const chapterId = String(options?.chapterId || obj.chapterId || obj.id || 'chapter-1').trim();
  const chapterTitle = String(
    options?.chapterTitle || obj.chapterTitle || obj.title || 'Selected Chapter',
  ).trim();
  const chapterOverview = String(
    obj.chapterOverview || obj.overview || obj.description || '',
  ).trim();
  if (!chapterOverview && !Array.isArray(obj.topics) && !obj.cartridgeRecommendation) {
    return null;
  }

  const rawTopics = Array.isArray(obj.topics) ? obj.topics : [];
  const knownTopics = options?.knownTopics ?? [];
  const topics: EngineResourceTopicBlueprint[] =
    rawTopics.length > 0
      ? rawTopics
          .map((t: any, idx: number) => {
            if (!t || typeof t !== 'object') return null;
            const title = String(t.title || t.topicTitle || knownTopics[idx]?.title || `Topic ${idx + 1}`).trim();
            const summary = String(t.summary || t.description || '').trim();
            const keyConcepts = Array.isArray(t.keyConcepts)
              ? t.keyConcepts.map((c: any) => String(c ?? '').trim()).filter(Boolean)
              : [];
            const idea = typeof t.workedExampleOrActivityIdea === 'string'
              ? t.workedExampleOrActivityIdea.trim()
              : typeof t.activityIdea === 'string'
                ? t.activityIdea.trim()
                : undefined;
            const suggestedCheckpointCount = Math.max(
              1,
              Math.min(5, Math.round(Number(t.suggestedCheckpointCount ?? 2) || 2)),
            );
            return {
              topicNumber: idx + 1,
              title,
              summary: summary || `Covers core concepts for "${title}".`,
              keyConcepts,
              ...(idea ? { workedExampleOrActivityIdea: idea } : {}),
              suggestedCheckpointCount,
            };
          })
          .filter((x): x is EngineResourceTopicBlueprint => Boolean(x))
      : knownTopics.map((kt, idx) => ({
          topicNumber: idx + 1,
          title: kt.title,
          summary: `Covers curriculum content for "${kt.title}".`,
          keyConcepts: [],
          suggestedCheckpointCount: 2,
        }));

  const recObj =
    obj.cartridgeRecommendation && typeof obj.cartridgeRecommendation === 'object'
      ? obj.cartridgeRecommendation
      : {};
  const recommendedCartridge =
    normalizeResourceCartridge(
      recObj.recommendedCartridge ?? obj.recommendedCartridge ?? 'tree-stepwise',
    ) ?? 'tree-stepwise';
  const rationale = String(
    recObj.rationale ??
      obj.cartridgeRationale ??
      `${formatResourceCartridgeLabel(recommendedCartridge)} best aligns with the conceptual structure and learning progression of "${chapterTitle}".`,
  ).trim();
  const stepwiseNotes =
    typeof recObj.stepwiseNotes === 'string' && recObj.stepwiseNotes.trim()
      ? recObj.stepwiseNotes.trim()
      : undefined;

  const rawEvals = Array.isArray(recObj.evaluations) ? recObj.evaluations : [];
  const evalMap = new Map<EngineResourceCartridge, EngineResourceCartridgeEvaluation>();
  for (const ev of rawEvals) {
    if (!ev || typeof ev !== 'object') continue;
    const c = normalizeResourceCartridge(ev.cartridge);
    if (!c) continue;
    const rawSuit = String(ev.suitability ?? '').trim();
    const suitability: EngineResourceCartridgeEvaluation['suitability'] =
      c === recommendedCartridge
        ? 'Recommended'
        : /alternative|viable|good/i.test(rawSuit)
          ? 'Alternative'
          : 'Less Suited';
    const reason = String(ev.reason ?? '').trim();
    if (reason) evalMap.set(c, { cartridge: c, suitability, reason });
  }
  const evaluations: EngineResourceCartridgeEvaluation[] = RESOURCE_CARTRIDGE_SPECS.map(spec => {
    const existing = evalMap.get(spec.id);
    if (existing) return existing;
    if (spec.id === recommendedCartridge) {
      return { cartridge: spec.id, suitability: 'Recommended', reason: rationale };
    }
    return {
      cartridge: spec.id,
      suitability: 'Alternative',
      reason: spec.shortSummary,
    };
  });

  const cleanKnownObjectives = (options?.knownObjectives ?? [])
    .map(o => String(o ?? '').trim())
    .filter(Boolean);
  const learningObjectives =
    cleanKnownObjectives.length > 0
      ? cleanKnownObjectives
      : Array.isArray(obj.learningObjectives)
        ? obj.learningObjectives.map((o: any) => String(o ?? '').trim()).filter(Boolean)
        : [];
  const keyVocabulary = Array.isArray(obj.keyVocabulary)
    ? obj.keyVocabulary
        .map((kv: any) => {
          if (!kv || typeof kv !== 'object') return null;
          const term = String(kv.term || kv.word || '').trim();
          const definition = String(kv.definition || kv.meaning || '').trim();
          return term && definition ? { term, definition } : null;
        })
        .filter((x): x is { term: string; definition: string } => Boolean(x))
    : [];
  const stepImageSuggestions: EngineResourceStepImageSuggestion[] = Array.isArray(
    obj.stepImageSuggestions,
  )
    ? obj.stepImageSuggestions
        .map((im: any) => {
          if (!im || typeof im !== 'object') return null;
          const title = String(im.title || '').trim();
          const imagePrompt = String(im.imagePrompt || im.prompt || '').trim();
          const referenceSpec = String(im.referenceSpec || im.purpose || '').trim();
          if (!title || (!imagePrompt && !referenceSpec)) return null;
          return {
            title,
            ...(typeof im.topicTitle === 'string' && im.topicTitle.trim()
              ? { topicTitle: im.topicTitle.trim() }
              : {}),
            gridLayout: im.gridLayout === 'portrait' ? ('portrait' as const) : ('landscape' as const),
            imagePrompt: imagePrompt || referenceSpec,
            referenceSpec: referenceSpec || imagePrompt,
          };
        })
        .filter((x): x is EngineResourceStepImageSuggestion => Boolean(x))
    : [];

  const assessRaw =
    obj.assessmentPlan && typeof obj.assessmentPlan === 'object' ? obj.assessmentPlan : {};
  const assessmentPlan = {
    sectionCheckpointsSummary:
      String(assessRaw.sectionCheckpointsSummary || '').trim() ||
      '2 to 3 low-level multiple-choice checkpoints per section grounded directly in that section’s text.',
    exercisePlan:
      String(assessRaw.exercisePlan || '').trim() ||
      'Balanced mix of multiple-choice, true/false, fill-in-the-blank, and open-ended practice items across chapter topics.',
    assignmentPlan:
      String(assessRaw.assignmentPlan || '').trim() ||
      'Application and synthesis questions consolidating understanding across the full chapter.',
  };

  const summary = Array.isArray(obj.summary)
    ? obj.summary.map((s: any) => String(s ?? '').trim()).filter(Boolean)
    : [
        chapterOverview || `Analyzed chapter "${chapterTitle}" across ${topics.length} topic(s).`,
        `Recommended ${formatResourceCartridgeLabel(recommendedCartridge)}: ${rationale}`,
      ];
  const warnings = Array.isArray(obj.warnings)
    ? obj.warnings.map((w: any) => String(w ?? '').trim()).filter(Boolean)
    : [];

  return {
    id: chapterId,
    chapterId,
    chapterTitle,
    title: chapterTitle,
    description: chapterOverview || summary[0] || `Resource blueprint for "${chapterTitle}".`,
    chapterOverview:
      chapterOverview || summary[0] || `Comprehensive chapter resource blueprint for "${chapterTitle}".`,
    learningObjectives,
    keyVocabulary,
    topics,
    cartridgeRecommendation: {
      recommendedCartridge,
      rationale,
      ...(stepwiseNotes ? { stepwiseNotes } : {}),
      evaluations,
    },
    stepImageSuggestions,
    assessmentPlan,
    summary,
    warnings,
  };
}

const PHASE1_FEEDBACK_CHAT_RE =
  /^(?:why|what|how|which|can\s+you\s+explain|explain|tell\s+me|compare|difference\s+between)\b/i;
const PHASE1_FEEDBACK_EDIT_RE =
  /\b(?:update|edit|change|revise|modify|add|remove|replace|adjust|switch\s+recommend|recommend\s+instead|include|refine)\b/i;

export function resolveResourcePhase1Route(
  userText: string,
  options: {
    hasExistingResource?: boolean;
    hasPhase1Report?: boolean;
    explicitFeedbackMode?: 'edit' | 'chat' | null;
  },
): {
  routeType: 'input_empty' | 'input_existing' | 'feedback_edit' | 'feedback_chat';
} {
  if (options.explicitFeedbackMode === 'edit') return { routeType: 'feedback_edit' };
  if (options.explicitFeedbackMode === 'chat') return { routeType: 'feedback_chat' };
  const trimmed = String(userText ?? '').trim();
  if (options.hasPhase1Report && !BROAD_RESOURCE_BUILD_INTENT_RE.test(trimmed)) {
    if (PHASE1_FEEDBACK_CHAT_RE.test(trimmed) && !PHASE1_FEEDBACK_EDIT_RE.test(trimmed)) {
      return { routeType: 'feedback_chat' };
    }
    return { routeType: 'feedback_edit' };
  }
  return {
    routeType: options.hasExistingResource ? 'input_existing' : 'input_empty',
  };
}

export function parseResourcePhase2Report(
  rawReply: string,
  options?: {
    chapterId?: string | null;
    chapterTitle?: string | null;
    phase1Report?: EngineResourcePhase1Report | null;
  },
): EngineResourcePhase2Report | null {
  const match = String(rawReply ?? '').match(AURA_RESOURCE_PHASE2_TAG_RE);
  if (!match || !match[1]) return null;
  let obj: any = null;
  const rawPayload = match[1]
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    obj = JSON.parse(sanitizeJsonStringWithInnerQuoteRepair(rawPayload));
  } catch {
    try {
      const start = rawPayload.indexOf('{');
      const end = rawPayload.lastIndexOf('}');
      if (start >= 0 && end > start) {
        obj = JSON.parse(sanitizeJsonStringWithInnerQuoteRepair(rawPayload.slice(start, end + 1)));
      }
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;

  const p1 = options?.phase1Report;
  const chapterId = String(
    options?.chapterId || obj.chapterId || p1?.chapterId || obj.id || 'chapter-1',
  ).trim();
  const chapterTitle = String(
    options?.chapterTitle || obj.chapterTitle || p1?.chapterTitle || obj.title || 'Selected Chapter',
  ).trim();

  const parseSectionPlan = (
    rawSec: any,
    fallbackSummary: string,
    fallbackPoints: string[] = [],
  ): EngineResourceBaseSectionPlan => {
    const s = rawSec && typeof rawSec === 'object' ? rawSec : {};
    const summary = String(s.summary || s.description || fallbackSummary).trim();
    const sourceMapping = String(
      s.sourceMapping || s.contentUsage || 'Grounded directly in the chapter Outline topics and directives.',
    ).trim();
    const plannedPoints = Array.isArray(s.plannedPoints)
      ? s.plannedPoints.map((x: any) => String(x ?? '').trim()).filter(Boolean)
      : fallbackPoints;
    const mcqFocus = String(
      s.mcqFocus || '2 to 3 comprehension MCQs verifying key ideas in this section.',
    ).trim();
    const sampleMcqStem =
      typeof s.sampleMcqStem === 'string' && s.sampleMcqStem.trim()
        ? s.sampleMcqStem.trim()
        : undefined;
    const suggestedImagePrompt =
      typeof s.suggestedImagePrompt === 'string' && s.suggestedImagePrompt.trim()
        ? s.suggestedImagePrompt.trim()
        : undefined;
    return {
      summary,
      sourceMapping,
      plannedPoints,
      mcqFocus,
      ...(sampleMcqStem ? { sampleMcqStem } : {}),
      ...(suggestedImagePrompt ? { suggestedImagePrompt } : {}),
    };
  };

  if (
    !obj.overviewPlan &&
    !obj.objectivesPlan &&
    !obj.introductionPlan &&
    !obj.keyWordsPlan &&
    !obj.assessmentPlan
  ) {
    return null;
  }

  const recommendedMcqsPerSection = Math.max(
    1,
    Math.min(5, Math.round(Number(obj.recommendedMcqsPerSection ?? 3) || 3)),
  );
  const overviewPlan = parseSectionPlan(
    obj.overviewPlan,
    p1?.chapterOverview || `Synthesizes the big picture of "${chapterTitle}".`,
  );
  const objectivesPlan = parseSectionPlan(
    obj.objectivesPlan,
    `States the measurable learning objectives for "${chapterTitle}" aligned 1-to-1 with the chapter Outline.`,
    p1?.learningObjectives ?? [],
  );
  const introductionPlan = parseSectionPlan(
    obj.introductionPlan,
    `Connects learners' everyday experience to "${chapterTitle}" before topic instruction begins.`,
  );

  const kwRaw = obj.keyWordsPlan && typeof obj.keyWordsPlan === 'object' ? obj.keyWordsPlan : {};
  const rawTerms = Array.isArray(kwRaw.plannedTerms) ? kwRaw.plannedTerms : [];
  const plannedTerms: Array<{ word: string; definition: string }> =
    rawTerms.length > 0
      ? rawTerms
          .map((t: any) => {
            if (!t || typeof t !== 'object') return null;
            const word = String(t.word || t.term || '').trim();
            const definition = String(t.definition || t.meaning || '').trim();
            return word && definition ? { word, definition } : null;
          })
          .filter((x): x is { word: string; definition: string } => Boolean(x))
      : (p1?.keyVocabulary ?? []).map(kv => ({ word: kv.term, definition: kv.definition }));

  const keyWordsPlan = {
    summary:
      String(kwRaw.summary || '').trim() ||
      `Defines ${plannedTerms.length || 4} core vocabulary terms powering both the Read glossary and the interactive Key Words matching exercise.`,
    sourceMapping:
      String(kwRaw.sourceMapping || '').trim() ||
      'Extracted directly from core terminology across the chapter topics.',
    plannedTerms,
    mcqFocus:
      String(kwRaw.mcqFocus || '').trim() ||
      'Tests accurate meaning and contextual usage of the chapter key words.',
    ...(typeof kwRaw.sampleMcqStem === 'string' && kwRaw.sampleMcqStem.trim()
      ? { sampleMcqStem: kwRaw.sampleMcqStem.trim() }
      : {}),
  };

  const assRaw =
    obj.assessmentPlan && typeof obj.assessmentPlan === 'object' ? obj.assessmentPlan : {};
  const plannedStatements = Array.isArray(assRaw.plannedStatements)
    ? assRaw.plannedStatements.map((s: any) => String(s ?? '').trim()).filter(Boolean)
    : (p1?.learningObjectives ?? []).map(o =>
        /^i\s+can\b/i.test(o) ? o : `I can ${o.charAt(0).toLowerCase()}${o.slice(1)}`,
      );
  const assessmentPlan = {
    summary:
      String(assRaw.summary || '').trim() ||
      'Translates the chapter learning objectives into student-friendly first-person self-check statements.',
    toneNote:
      String(assRaw.toneNote || '').trim() ||
      'Written in encouraging first-person "I can..." reflection tone that learners tick off at the end of the chapter.',
    plannedStatements,
  };

  const description =
    String(obj.description || '').trim() ||
    `Base Knowledge blueprint for "${chapterTitle}" covering Overview, Objectives, Introduction, Key Words (${plannedTerms.length} terms), and Assessment (${plannedStatements.length} self-checks).`;
  const summary = Array.isArray(obj.summary)
    ? obj.summary.map((s: any) => String(s ?? '').trim()).filter(Boolean)
    : [
        `Maps "${chapterTitle}" content into Overview, Objectives, Introduction, Key Words, and Assessment.`,
        `Includes ${plannedTerms.length} key vocabulary terms (powering the Key Words matching stage) and ${recommendedMcqsPerSection} checkpoint MCQs per section.`,
        `Translates chapter objectives into ${plannedStatements.length} first-person "I can..." self-check reflection statements.`,
      ];
  const warnings = Array.isArray(obj.warnings)
    ? obj.warnings.map((w: any) => String(w ?? '').trim()).filter(Boolean)
    : [];

  return {
    id: `${chapterId}::phase2`,
    chapterId,
    chapterTitle,
    title: chapterTitle,
    description,
    recommendedMcqsPerSection,
    overviewPlan,
    objectivesPlan,
    introductionPlan,
    keyWordsPlan,
    assessmentPlan,
    summary,
    warnings,
  };
}

export function resolveResourcePhase2Route(
  userText: string,
  options: {
    hasExistingResource?: boolean;
    hasPhase2Report?: boolean;
    explicitFeedbackMode?: 'edit' | 'chat' | null;
  },
): {
  routeType: 'input_empty' | 'input_existing' | 'feedback_edit' | 'feedback_chat';
} {
  if (options.explicitFeedbackMode === 'edit') return { routeType: 'feedback_edit' };
  if (options.explicitFeedbackMode === 'chat') return { routeType: 'feedback_chat' };
  const trimmed = String(userText ?? '').trim();
  if (
    options.hasPhase2Report &&
    !/^Approved\s+Resource\s+Blueprint\b/i.test(trimmed) &&
    !BROAD_RESOURCE_BUILD_INTENT_RE.test(trimmed)
  ) {
    if (PHASE1_FEEDBACK_CHAT_RE.test(trimmed) && !PHASE1_FEEDBACK_EDIT_RE.test(trimmed)) {
      return { routeType: 'feedback_chat' };
    }
    return { routeType: 'feedback_edit' };
  }
  return {
    routeType: options.hasExistingResource ? 'input_existing' : 'input_empty',
  };
}
export function formatCompactPhase1DigestForPhase2(
  report?: EngineResourcePhase1Report | null,
): string {
  if (!report) return '[APPROVED PHASE 1 DIGEST]: None.';
  const lines: string[] = [
    `[APPROVED PHASE 1 DIGEST — "${report.chapterTitle}"]`,
    `Overview: ${report.chapterOverview.slice(0, 360)}`,
  ];
  if (report.learningObjectives.length > 0) {
    lines.push(`Objectives (${report.learningObjectives.length}): ${report.learningObjectives.join(' | ').slice(0, 500)}`);
  }
  if (report.keyVocabulary.length > 0) {
    lines.push(
      `Candidate Vocabulary (${report.keyVocabulary.length}): ${report.keyVocabulary
        .map(v => `${v.term}: ${v.definition}`)
        .join(' | ')
        .slice(0, 650)}`,
    );
  }
  if (report.topics.length > 0) {
    lines.push(
      `Ordered Topics (${report.topics.length}):\n${report.topics
        .map(t => `  ${t.topicNumber}. ${t.title} — ${t.summary.slice(0, 160)}`)
        .join('\n')}`,
    );
  }
  return lines.join('\n');
}

export function formatChapterSourceForResource(
  status?: EngineResourceSourceStatus | null,
  options?: { maxChars?: number },
): string {
  if (!status) return '[CHAPTER CURRICULUM SOURCE]: Unavailable.';
  const maxChars = options?.maxChars ?? 7000;
  const headerLines: string[] = [
    `[CHAPTER CURRICULUM SOURCE — "${status.chapterTitle}"]`,
    ...(status.chapterDescription?.trim()
      ? [`Chapter Description: ${status.chapterDescription.trim()}`]
      : []),
    ...(status.chapterObjectives && status.chapterObjectives.length > 0
      ? [`Chapter Objectives:\n${status.chapterObjectives.map((o, i) => `  ${i + 1}. ${o}`).join('\n')}`]
      : []),
    ...(status.hasExistingResource && status.existingResourceSummary
      ? [
          `Existing Saved Resource (${formatResourceCartridgeLabel(status.existingCartridge)}): ${status.existingResourceSummary}`,
        ]
      : []),
  ];
  const headerBlock = headerLines.join('\n');
  const topics = status.chapterTopicsSource ?? [];
  if (topics.length === 0) {
    const titles = (status.chapterTopicTitles ?? []).filter(Boolean);
    return [
      headerBlock,
      titles.length > 0
        ? `Topics in Chapter (${titles.length}): ${titles.map((t, i) => `${i + 1}. ${t}`).join('; ')}`
        : 'No Outline topics extracted yet for this chapter; infer core topics from chapter title and subject.',
    ]
      .join('\n\n')
      .slice(0, maxChars);
  }

  const remainingChars = Math.max(800, maxChars - headerBlock.length - 80);
  const perTopicBudget = Math.max(220, Math.floor(remainingChars / topics.length));
  const topicBlocks = topics.map((tp, idx) => {
    const parts: string[] = [`### Topic ${tp.topicNumber || idx + 1}: ${tp.title}`];
    const seenHeadingContent = new Set<string>();
    for (const h of tp.headings ?? []) {
      if (!h.title && !h.content && !h.comment) continue;
      parts.push(`- Heading: ${h.title || 'Section'}`);
      if (h.content?.trim()) {
        const clean = h.content.trim();
        seenHeadingContent.add(clean);
        parts.push(`  Content: ${clean}`);
      }
      if (h.comment?.trim()) parts.push(`  Directive: ${h.comment.trim()}`);
    }
    for (const s of tp.segments ?? []) {
      if (!s.title && !s.content && !s.comment) continue;
      const segContent = s.content?.trim() ?? '';
      if (segContent && seenHeadingContent.has(segContent) && !s.comment?.trim()) continue;
      parts.push(`- Segment: ${s.title || 'Segment'}`);
      if (segContent && !seenHeadingContent.has(segContent)) parts.push(`  Content: ${segContent}`);
      if (s.comment?.trim()) parts.push(`  Directive: ${s.comment.trim()}`);
    }
    const raw = parts.join('\n');
    return raw.length > perTopicBudget ? `${raw.slice(0, perTopicBudget)}…` : raw;
  });

  const joined = [headerBlock, ...topicBlocks].join('\n\n');
  return joined.length > maxChars ? `${joined.slice(0, maxChars - 16)}\n...[truncated]` : joined;
}

export function formatDeterministicResourcePhase1Bubble(
  report: EngineResourcePhase1Report,
  mode: 'input_empty' | 'input_existing' | 'feedback_edit' = 'input_empty',
): string {
  const recLabel = formatResourceCartridgeLabel(
    report.cartridgeRecommendation.recommendedCartridge,
  );
  const heading =
    mode === 'feedback_edit'
      ? 'Phase 1: Updated Chapter Resource Blueprint'
      : 'Phase 1: Chapter Resource Blueprint';
  return [
    `### ${heading}`,
    `#### ${stripEmDashesFromBubbleProse(report.chapterTitle)}`,
    '',
    stripEmDashesFromBubbleProse(report.chapterOverview),
    '',
    `- **Recommended Cartridge (${recLabel})**: ${stripEmDashesFromBubbleProse(report.cartridgeRecommendation.rationale)}`,
    ...report.topics.map(
      tp =>
        `- **Topic ${tp.topicNumber}: ${stripEmDashesFromBubbleProse(tp.title)}**: ${stripEmDashesFromBubbleProse(tp.summary)}`,
    ),
    '',
    'Click the Phase 1 Resource Blueprint card below to inspect the full chapter analysis and cartridge suitability breakdown in Review Mode, give Feedback to refine it, or click Approve to proceed to Phase 2: Base Knowledge Blueprint.',
  ].join('\n');
}

export function formatDeterministicResourcePhase2Bubble(
  report: EngineResourcePhase2Report,
  mode: 'input_empty' | 'input_existing' | 'feedback_edit' = 'input_empty',
): string {
  const heading =
    mode === 'feedback_edit'
      ? 'Phase 2: Updated Base Knowledge Blueprint'
      : 'Phase 2: Base Knowledge Blueprint';
  return [
    `### ${heading}`,
    `#### ${stripEmDashesFromBubbleProse(report.chapterTitle)}`,
    '',
    stripEmDashesFromBubbleProse(report.description),
    '',
    `- **Overview + MCQs**: ${stripEmDashesFromBubbleProse(report.overviewPlan.summary)}`,
    `- **Objectives + MCQs**: ${stripEmDashesFromBubbleProse(report.objectivesPlan.summary)}`,
    `- **Introduction + MCQs**: ${stripEmDashesFromBubbleProse(report.introductionPlan.summary)}`,
    `- **Key Words + Matching & MCQs (${report.keyWordsPlan.plannedTerms.length} terms)**: ${stripEmDashesFromBubbleProse(report.keyWordsPlan.summary)}`,
    `- **Assessment Self-Checks (${report.assessmentPlan.plannedStatements.length} statements)**: ${stripEmDashesFromBubbleProse(report.assessmentPlan.summary)}`,
    '',
    'Click the Phase 2 Base Knowledge Blueprint card below to inspect all 5 sections in Review Mode, give Feedback to refine it, or click Approve to generate the Base Knowledge sections.',
  ].join('\n');
}

export function buildResourceBaseKnowledgeGenerationSpec(
  phase1Report: EngineResourcePhase1Report | null | undefined,
  phase2Report: EngineResourcePhase2Report | null | undefined,
  status: EngineResourceSourceStatus,
  mcqsPerSection: number,
  rawContentLanguage?: string | null,
): {
  title: string;
  subtitle: string;
  summary: string;
  summaryBullets: string[];
  stats: Array<{ label: string; value: string }>;
  breakdown: Array<{ label: string; count?: string; details: string }>;
  approach: Array<{ label: string; count?: string; details: string }>;
  refinedPrompt: string;
} {
  const contentLanguage = normalizeQuestionLanguage(rawContentLanguage);
  const qCount = Math.max(1, Math.min(5, Math.round(mcqsPerSection || 3)));
  const totalBaseMcqs = qCount * 4;
  const resolvedChapterTitle =
    phase2Report?.chapterTitle || phase1Report?.chapterTitle || status.chapterTitle || 'Selected Chapter';
  const orderedTopics =
    status.chapterTopicsSource && status.chapterTopicsSource.length > 0
      ? status.chapterTopicsSource.map(t => t.title.trim()).filter(Boolean)
      : (status.chapterTopicTitles ?? []).map(t => t.trim()).filter(Boolean);
  const effectiveTopics =
    orderedTopics.length > 0
      ? orderedTopics
      : (phase1Report?.topics ?? []).map(t => t.title.trim()).filter(Boolean);
  const topicCount = effectiveTopics.length;
  const termCount = Math.max(
    4,
    Math.min(
      8,
      phase2Report?.keyWordsPlan.plannedTerms.length ||
        phase1Report?.keyVocabulary.length ||
        4,
    ),
  );
  const checkCount =
    topicCount > 0
      ? topicCount
      : Math.max(2, phase2Report?.assessmentPlan.plannedStatements.length || 2);

  const langMandate =
    contentLanguage === SAME_AS_CONTENT_LANGUAGE
      ? 'Write learner-facing text (`overview.text`, `objectives.text`, `introduction.text`, `key_words.terms`, `assessment`, and MCQ `question` + `options`) in the same language as the chapter curriculum source, while keeping `"report"` and every MCQ `"explanation"` strictly in English.'
      : `Write ALL learner-facing text (\`overview.text\`, \`objectives.text\`, \`introduction.text\`, \`key_words.terms\`, \`assessment\` self-check statements, and all MCQ \`question\` stems + \`options\`) strictly in **${contentLanguage}**, while keeping \`"report"\` and every MCQ \`"explanation"\` strictly in **${resolveWebappLanguage()}**!`;

  const refinedPrompt = [
    `[RESOURCE BASE KNOWLEDGE GENERATION — CHAPTER: "${resolvedChapterTitle}"]`,
    'Generate the shared **Base Knowledge** sections (`overview`, `objectives`, `introduction`, `key_words`, and `assessment`) grounded in `Authorized source material`, copying `step_by_step_understanding`, `exercise`, and `assignment` unchanged from `Stored document` (`"step_by_step_understanding": []` when empty in `Stored document`).',
    langMandate,
    ...(effectiveTopics.length > 0
      ? [
          '',
          `[DECLARED CHAPTER TOPICS IN EXACT ORDER (${effectiveTopics.length})]`,
          ...effectiveTopics.map((title, idx) => `  ${idx + 1}. ${title}`),
        ]
      : []),
    '',
    RESOURCE_BASE_KNOWLEDGE_BEHAVIOR_SPEC,
    '',
    '[CHAPTER TARGET QUOTAS & EMPTY-SECTIONS MANDATE]',
    `- \`title\`: ${JSON.stringify(resolvedChapterTitle)} (preserve Stored document \`title\` if non-empty).`,
    `- Checkpoints per Base Section (\`overview.mcqs\`, \`objectives.mcqs\`, \`introduction.mcqs\`, \`key_words.mcqs\`): **${qCount}** MCQs each (zero-based \`correctAnswer\`, string[] \`options\`, English \`explanation\`, NEVER \`"answer"\` or "All/None of the above").`,
    `- \`objectives.text\` & \`assessment\`: ${topicCount > 0 ? `exactly ${topicCount} items each in exact Topics order` : `at least ${checkCount} items`}. \`key_words.terms\`: ${termCount} terms (4-6 essential academic terms).`,
    '- Copy `step_by_step_understanding`, `exercise`, and `assignment` unchanged from `Stored document` (preserving any existing `id`s; keep `"step_by_step_understanding": []` and empty `exercise`/`assignment` arrays when `Stored document` has them empty).',
    ...(phase2Report
      ? [
          '',
          '[APPROVED PHASE 2 BASE KNOWLEDGE BLUEPRINT]',
          `- Overview Plan: ${phase2Report.overviewPlan.summary}`,
          `- Objectives Plan: ${phase2Report.objectivesPlan.summary}`,
          `- Introduction Plan: ${phase2Report.introductionPlan.summary}`,
          `- Key Words Plan (${phase2Report.keyWordsPlan.plannedTerms.length} planned terms): ${phase2Report.keyWordsPlan.plannedTerms.map(t => `${t.word}: ${t.definition}`).join(' | ')}`,
          `- Assessment Self-Check Plan: ${phase2Report.assessmentPlan.plannedStatements.join(' | ')}`,
        ]
      : []),
    ...(status.chapterDescription?.trim()
      ? [`\nChapter Description: ${status.chapterDescription.trim().slice(0, 600)}`]
      : []),
  ].join('\n');

  return {
    title: 'Base Knowledge Compilation',
    subtitle: resolvedChapterTitle,
    summary: `This proposal compiles the 5 Base Knowledge sections for "${resolvedChapterTitle}" while leaving Step-by-Step Understanding, Exercise, and Assignment empty for Cartridge selection.`,
    summaryBullets: [
      `Authors Overview, Objectives, Introduction, Key Words (${termCount} terms), and Assessment (${checkCount} self-checks).`,
      `Includes ${qCount} checkpoint MCQ${qCount === 1 ? '' : 's'} per Read foundation section (${totalBaseMcqs} total MCQs).`,
      `Applies ${contentLanguage} to learner content while keeping explanations in English.`,
    ],
    stats: [
      { label: 'Base Sections', value: '5' },
      { label: 'Key Words', value: String(termCount) },
      { label: 'Section MCQs', value: String(totalBaseMcqs) },
      { label: 'Language', value: contentLanguage },
    ],
    breakdown: [
      {
        label: 'Overview, Objectives & Introduction',
        count: `3 Sections · ${qCount} MCQs each`,
        details: [
          `Overview: ${phase2Report?.overviewPlan.summary || phase1Report?.chapterOverview || 'Warm chapter welcome and full roadmap heads-up'}`,
          `Objectives: ${phase2Report?.objectivesPlan.summary || 'Fetched directly from the Chapter Outline learning objectives'}`,
          `Introduction: ${phase2Report?.introductionPlan.summary || '2-3 warm introductory summary paragraphs with relatable examples and analogies'}`,
        ].join('\n'),
      },
      {
        label: 'Key Words & Matching Stage',
        count: `${termCount} Terms · ${qCount} MCQs`,
        details: [
          phase2Report?.keyWordsPlan.summary || '4-6 essential academic terms with 1-sentence non-self-referential definitions',
          `Powers both the Read Key Words section and the interactive Key Words matching exercise`,
        ].join('\n'),
      },
      {
        label: 'Assessment Self-Check Checklist',
        count: `${checkCount} "I can..." Statements`,
        details: [
          phase2Report?.assessmentPlan.summary || '1 concise "I can..." self-evaluation statement per Topic',
          phase2Report?.assessmentPlan.toneNote || 'Factual, measurable learner competencies in exact Topic order',
        ].join('\n'),
      },
    ],
    approach: [
      {
        label: 'Base-Only Scoped Schema',
        count: contentLanguage,
        details: [
          'Populates overview, objectives, introduction, key_words, and assessment cleanly',
          'Keeps step_by_step_understanding, exercise, and assignment empty until Cartridge selection',
        ].join('\n'),
      },
    ],
    refinedPrompt,
  };
}

/**
 * Ensures Base Knowledge generation output keeps `step_by_step_understanding`, `exercise`,
 * and `assignment` cleanly empty when `baseline` had none (or preserves pre-existing items
 * untouched if `baseline` already had them).
 */
export function reconcileResourceBaseKnowledgeOutput(
  rawAfter: any,
  baseline?: any,
): Record<string, any> {
  const afterObj =
    rawAfter && typeof rawAfter === 'object' && !Array.isArray(rawAfter)
      ? structuredClone(rawAfter)
      : {};
  const baseObj =
    baseline && typeof baseline === 'object' && !Array.isArray(baseline) ? baseline : {};
  const emptyEx = () => ({
    true_or_false: [],
    multiple_choice: [],
    fill_in_the_blank: { word_bank: [], questions: [] },
    open_ended: [],
  });
  const hasExerciseItems = (ex: any) =>
    Boolean(
      ex &&
        typeof ex === 'object' &&
        ((Array.isArray(ex.true_or_false) && ex.true_or_false.length > 0) ||
          (Array.isArray(ex.multiple_choice) && ex.multiple_choice.length > 0) ||
          (Array.isArray(ex.open_ended) && ex.open_ended.length > 0) ||
          (Array.isArray(ex.fill_in_the_blank?.questions) &&
            ex.fill_in_the_blank.questions.length > 0)),
    );

  const baseSteps = Array.isArray(baseObj.step_by_step_understanding)
    ? baseObj.step_by_step_understanding.filter((s: any) => s && typeof s === 'object')
    : [];
  afterObj.step_by_step_understanding = baseSteps.length > 0 ? structuredClone(baseSteps) : [];
  afterObj.exercise = hasExerciseItems(baseObj.exercise)
    ? structuredClone(baseObj.exercise)
    : emptyEx();
  afterObj.assignment = hasExerciseItems(baseObj.assignment)
    ? structuredClone(baseObj.assignment)
    : emptyEx();
  if (typeof baseObj.title === 'string' && baseObj.title.trim()) {
    afterObj.title = baseObj.title;
  }
  return afterObj;
}
export function resolveResourcePhase3Route(
  userText: string,
  options: {
    hasExistingResource?: boolean;
    hasPhase3Report?: boolean;
    explicitFeedbackMode?: 'edit' | 'chat' | null;
  },
): {
  routeType: 'input_empty' | 'input_existing' | 'feedback_edit' | 'feedback_chat';
} {
  if (options.explicitFeedbackMode === 'edit') return { routeType: 'feedback_edit' };
  if (options.explicitFeedbackMode === 'chat') return { routeType: 'feedback_chat' };
  const trimmed = String(userText ?? '').trim();
  if (
    options.hasPhase3Report &&
    !/^Build\s+this\s+chapter\s+resource\b/i.test(trimmed) &&
    !/^Submitted\s+Image\s+Stepwise\b/i.test(trimmed) &&
    !BROAD_RESOURCE_BUILD_INTENT_RE.test(trimmed)
  ) {
    if (PHASE1_FEEDBACK_CHAT_RE.test(trimmed) && !PHASE1_FEEDBACK_EDIT_RE.test(trimmed)) {
      return { routeType: 'feedback_chat' };
    }
    return { routeType: 'feedback_edit' };
  }
  return {
    routeType: options.hasExistingResource ? 'input_existing' : 'input_empty',
  };
}
