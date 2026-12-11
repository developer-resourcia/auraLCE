import type {
  EngineResourceCartridge,
  EngineResourceChapterTopicSource,
} from '../../engineContextSnapshot';
import type { ReviewReport } from '../../engineReview';
import {
  reconcileReplacedStageIdentities,
  reconcileReportWithDiff,
} from '../../engineOutputValidator';
import { validateEngineJson } from '../../engineValidation';
import {
  sanitizeJsonStringWithInnerQuoteRepair,
  stripEmDashesFromBubbleProse,
} from '../../OutlinePrompts/Framework/shared';
import { sanitizeAndValidateStageQuestionFormats } from '../../questionFormatEngine';
import { toDraftResource } from '../../resourceSchema';
import {
  toStoredStepAnnotations,
  type EngineResourceImageStepwiseTopicInput,
  type EngineResourceLegacyTopicImage,
} from '../../resourceStepImageComposite';
import { normalizeStepwiseKeys } from '../../stepwiseSchema';
import {
  formatResourceCartridgeLabel,
  normalizeResourceCartridge,
  type EngineResourcePhase1Report,
} from '../Framework/shared';
import {
  buildLegacyPhase3BlueprintPrompt,
  buildLegacyTopicStepPrompt,
  type CartridgePhase3BlueprintInput,
} from '../CartridgePrompts/Legacy_Prompt';
import {
  buildTreeStepwisePhase3BlueprintPrompt,
  buildTreeStepwiseTopicStepPrompt,
} from '../CartridgePrompts/TreeStepwise_Prompt';
import {
  buildImageStepwisePhase3BlueprintPrompt,
  buildImageStepwiseTopicStepPrompt,
} from '../CartridgePrompts/ImageStepwise_Prompt';
import {
  buildConceptMappingPhase3BlueprintPrompt,
  buildConceptMappingTopicStepPrompt,
} from '../CartridgePrompts/ConceptMapping_Prompt';

export interface EngineResourcePhase3TopicImageRecommendation {
  title: string;
  orientation: 'landscape' | 'portrait';
  imagePrompt: string;
  description: string;
}

export interface EngineResourcePhase3TopicPlan {
  topicNumber: number;
  topicTitle: string;
  skillOrFocus: string;
  approachSummary: string;
  plannedStepsOrBullets: string[];
  guidedPracticePlan?: string;
  imageRecommendation?: EngineResourcePhase3TopicImageRecommendation;
}

export interface EngineResourcePhase3Report {
  id: string;
  chapterId: string;
  chapterTitle: string;
  selectedCartridge: EngineResourceCartridge;
  contentLanguage: string;
  overview: string;
  recommendedQuestionsPerTopic: number;
  topicPlans: EngineResourcePhase3TopicPlan[];
  summary: string[];
  warnings: string[];
  imageStepwiseTopics?: EngineResourceImageStepwiseTopicInput[];
}

export interface EngineResourcePhase3TaskEntry {
  topicNumber: number;
  topicTitle: string;
  status: 'pending' | 'running' | 'completed' | 'paused';
  detail?: string;
  error?: string;
}

export interface EngineResourcePhase3TodoState {
  chapterId: string;
  chapterTitle: string;
  selectedCartridge: EngineResourceCartridge;
  contentLanguage: string;
  questionsPerTopic: number;
  status: 'running' | 'paused' | 'completed';
  tasks: EngineResourcePhase3TaskEntry[];
  generatedTopics: Record<number, Record<string, any>>;
  phase1Report?: EngineResourcePhase1Report;
  phase3Report: EngineResourcePhase3Report;
  imageStepwiseTopics?: EngineResourceImageStepwiseTopicInput[];
  legacyTopicImages?: EngineResourceLegacyTopicImage[];
  compiledProposalId?: string;
}

export function buildCartridgePhase3BlueprintPrompt(
  cartridge: EngineResourceCartridge,
  input: CartridgePhase3BlueprintInput & {
    imageTopics?: ReadonlyArray<EngineResourceImageStepwiseTopicInput>;
  },
): string {
  switch (cartridge) {
    case 'image-stepwise':
      return buildImageStepwisePhase3BlueprintPrompt({
        ...input,
        imageTopics: input.imageTopics ?? [],
      });
    case 'concept-mapping':
      return buildConceptMappingPhase3BlueprintPrompt(input);
    case 'legacy':
      return buildLegacyPhase3BlueprintPrompt(input);
    case 'tree-stepwise':
    default:
      return buildTreeStepwisePhase3BlueprintPrompt(input);
  }
}

export function parseResourcePhase3Report(
  rawReply: string,
  fallback?: {
    chapterId?: string | null;
    chapterTitle?: string | null;
    selectedCartridge?: EngineResourceCartridge | null;
    contentLanguage?: string | null;
    knownTopics?: string[];
    imageStepwiseTopics?: EngineResourceImageStepwiseTopicInput[];
  },
): EngineResourcePhase3Report | null {
  const match = String(rawReply || '').match(
    /<aura_resource_phase3_report>([\s\S]*?)<\/aura_resource_phase3_report>/i,
  );
  if (!match) return null;
  const inner = match[1]
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  let obj: any = null;
  try {
    obj = JSON.parse(inner);
  } catch {
    try {
      obj = JSON.parse(sanitizeJsonStringWithInnerQuoteRepair(inner));
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;

  const chapterId =
    (typeof obj.chapterId === 'string' && obj.chapterId.trim()) ||
    fallback?.chapterId ||
    'chapter-1';
  const chapterTitle =
    (typeof obj.chapterTitle === 'string' && obj.chapterTitle.trim()) ||
    fallback?.chapterTitle ||
    'Selected Chapter';
  const selectedCartridge =
    normalizeResourceCartridge(obj.selectedCartridge) ??
    normalizeResourceCartridge(fallback?.selectedCartridge) ??
    'tree-stepwise';
  const contentLanguage =
    (typeof fallback?.contentLanguage === 'string' && fallback.contentLanguage.trim()) ||
    (typeof obj.contentLanguage === 'string' && obj.contentLanguage.trim()) ||
    'Same as Content';
  const recommendedQuestionsPerTopic = Math.max(
    1,
    Math.min(5, Math.round(Number(obj.recommendedQuestionsPerTopic ?? 3) || 3)),
  );

  const rawPlans: any[] = Array.isArray(obj.topicPlans) ? obj.topicPlans : [];
  const knownTopics = fallback?.knownTopics ?? [];
  const topicPlans: EngineResourcePhase3TopicPlan[] =
    rawPlans.length > 0
      ? rawPlans.map((tp, idx) => {
          const tTitle =
            (typeof tp?.topicTitle === 'string' && tp.topicTitle.trim()) ||
            knownTopics[idx] ||
            `Topic ${idx + 1}`;
          const recRaw = tp?.imageRecommendation;
          const imageRecommendation: EngineResourcePhase3TopicImageRecommendation | undefined =
            recRaw && typeof recRaw === 'object' && String(recRaw.imagePrompt || '').trim()
              ? {
                  title: String(recRaw.title || `${tTitle} Illustration`).trim(),
                  orientation: recRaw.orientation === 'portrait' ? 'portrait' : 'landscape',
                  imagePrompt: String(recRaw.imagePrompt).trim(),
                  description: String(
                    recRaw.description || `Visualizes ${tTitle} clearly for learners.`,
                  ).trim(),
                }
              : selectedCartridge === 'legacy'
                ? {
                    title: `${tTitle} Illustration`,
                    orientation: 'landscape',
                    imagePrompt: `Clean educational textbook illustration depicting ${tTitle} with clear visual elements and zero embedded text.`,
                    description: `Supports learner comprehension of ${tTitle}.`,
                  }
                : undefined;
          return {
            topicNumber: idx + 1,
            topicTitle: tTitle,
            skillOrFocus:
              (typeof tp?.skillOrFocus === 'string' && tp.skillOrFocus.trim()) ||
              `Core concepts and skills in ${tTitle}.`,
            approachSummary:
              (typeof tp?.approachSummary === 'string' && tp.approachSummary.trim()) ||
              `Structured ${formatResourceCartridgeLabel(selectedCartridge)} progression for ${tTitle}.`,
            plannedStepsOrBullets: Array.isArray(tp?.plannedStepsOrBullets)
              ? tp.plannedStepsOrBullets.map((s: any) => String(s ?? '').trim()).filter(Boolean)
              : [],
            ...(typeof tp?.guidedPracticePlan === 'string' && tp.guidedPracticePlan.trim()
              ? { guidedPracticePlan: tp.guidedPracticePlan.trim() }
              : {}),
            ...(imageRecommendation ? { imageRecommendation } : {}),
          };
        })
      : knownTopics.map((title, idx) => ({
          topicNumber: idx + 1,
          topicTitle: title,
          skillOrFocus: `Core concepts and skills in ${title}.`,
          approachSummary: `Structured ${formatResourceCartridgeLabel(selectedCartridge)} progression for ${title}.`,
          plannedStepsOrBullets: [],
          ...(selectedCartridge === 'legacy'
            ? {
                imageRecommendation: {
                  title: `${title} Illustration`,
                  orientation: 'landscape' as const,
                  imagePrompt: `Clean educational textbook illustration depicting ${title} with clear visual elements and zero embedded text.`,
                  description: `Supports learner comprehension of ${title}.`,
                },
              }
            : {}),
        }));

  if (topicPlans.length === 0) return null;

  const overview =
    (typeof obj.overview === 'string' && obj.overview.trim()) ||
    `Plans Step-by-Step Understanding across ${topicPlans.length} topic${topicPlans.length === 1 ? '' : 's'} using the ${formatResourceCartridgeLabel(selectedCartridge)}.`;
  const summary = Array.isArray(obj.summary)
    ? obj.summary.map((s: any) => String(s ?? '').trim()).filter(Boolean)
    : [
        `Plans ${topicPlans.length} topic${topicPlans.length === 1 ? '' : 's'} for ${formatResourceCartridgeLabel(selectedCartridge)}.`,
        `Recommends ${recommendedQuestionsPerTopic} checkpoint question${recommendedQuestionsPerTopic === 1 ? '' : 's'} per topic.`,
      ];
  const warnings = Array.isArray(obj.warnings)
    ? obj.warnings.map((w: any) => String(w ?? '').trim()).filter(Boolean)
    : [];

  return {
    id: `${chapterId}::phase3`,
    chapterId,
    chapterTitle,
    selectedCartridge,
    contentLanguage,
    overview,
    recommendedQuestionsPerTopic,
    topicPlans,
    summary,
    warnings,
    ...(fallback?.imageStepwiseTopics && fallback.imageStepwiseTopics.length > 0
      ? { imageStepwiseTopics: fallback.imageStepwiseTopics }
      : Array.isArray(obj.imageStepwiseTopics) && obj.imageStepwiseTopics.length > 0
        ? { imageStepwiseTopics: obj.imageStepwiseTopics }
        : {}),
  };
}

export function formatDeterministicResourcePhase3Bubble(
  report: EngineResourcePhase3Report,
  mode: 'input' | 'feedback_edit' = 'input',
): string {
  const cartridgeLabel = formatResourceCartridgeLabel(report.selectedCartridge);
  const heading =
    mode === 'feedback_edit'
      ? `Phase 3: Updated ${cartridgeLabel.replace(/\s+Cartridge$/i, '')} Blueprint`
      : `Phase 3: ${cartridgeLabel.replace(/\s+Cartridge$/i, '')} Blueprint`;
  return [
    `### ${heading}`,
    `#### ${stripEmDashesFromBubbleProse(report.chapterTitle)}`,
    '',
    stripEmDashesFromBubbleProse(report.overview),
    '',
    ...report.topicPlans.map(
      tp =>
        `- **Topic ${tp.topicNumber}: ${stripEmDashesFromBubbleProse(tp.topicTitle)}**: ${stripEmDashesFromBubbleProse(tp.approachSummary)}`,
    ),
    '',
    'Click the Phase 3 Blueprint card below to inspect all topic plans in Review Mode, give Feedback to refine it, or click Approve to configure topic checkpoints and generate each topic step by step.',
  ].join('\n');
}

export function buildResourcePhase3TopicStepPrompt(input: {
  cartridge: EngineResourceCartridge;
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
  topicPlan?: EngineResourcePhase3TopicPlan | null;
  imageTopic?: EngineResourceImageStepwiseTopicInput | null;
}): string {
  const planSummary = input.topicPlan
    ? [
        input.topicPlan.skillOrFocus,
        input.topicPlan.approachSummary,
        ...(input.topicPlan.plannedStepsOrBullets.length > 0
          ? [`Steps/Points: ${input.topicPlan.plannedStepsOrBullets.join('; ')}`]
          : []),
        ...(input.topicPlan.guidedPracticePlan
          ? [`Guided Practice: ${input.topicPlan.guidedPracticePlan}`]
          : []),
      ].join(' | ')
    : undefined;

  const baseInput = {
    className: input.className,
    subjectName: input.subjectName,
    chapterId: input.chapterId,
    chapterTitle: input.chapterTitle,
    chapterObjectives: input.chapterObjectives,
    contentLanguage: input.contentLanguage,
    topicNumber: input.topicNumber,
    topicTitle: input.topicTitle,
    topicSource: input.topicSource,
    questionsPerTopic: input.questionsPerTopic,
    approvedTopicPlanSummary: planSummary,
  };

  switch (input.cartridge) {
    case 'image-stepwise':
      return buildImageStepwiseTopicStepPrompt({
        ...baseInput,
        imageTopic: input.imageTopic ?? {
          topicNumber: input.topicNumber,
          topicTitle: input.topicTitle,
          problemFormat: 'text',
          problemContent: input.topicTitle,
          stepImages: [],
        },
      });
    case 'concept-mapping':
      return buildConceptMappingTopicStepPrompt(baseInput);
    case 'legacy':
      return buildLegacyTopicStepPrompt(baseInput);
    case 'tree-stepwise':
    default:
      return buildTreeStepwiseTopicStepPrompt(baseInput);
  }
}

function extractSbsTopicPayload(rawReply: string): Record<string, any> {
  const tagMatch = String(rawReply || '').match(/<aura_sbs_topic>([\s\S]*?)<\/aura_sbs_topic>/i);
  let candidate = tagMatch ? tagMatch[1].trim() : String(rawReply || '').trim();
  candidate = candidate
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!tagMatch) {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      candidate = candidate.slice(firstBrace, lastBrace + 1);
    }
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    parsed = JSON.parse(sanitizeJsonStringWithInnerQuoteRepair(candidate));
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Expected a JSON object inside <aura_sbs_topic>.');
  }
  return parsed as Record<string, any>;
}

function normalizeMcqItem(raw: any, id: string, indexId: number): Record<string, any> | null {
  if (!raw || typeof raw !== 'object') return null;
  const question = String(raw.question ?? '').trim();
  const rawOpts = raw.options;
  const options: string[] = Array.isArray(rawOpts)
    ? rawOpts.map(o => String(o ?? '').trim()).filter(Boolean)
    : rawOpts && typeof rawOpts === 'object'
      ? Object.values(rawOpts)
          .map(o => String(o ?? '').trim())
          .filter(Boolean)
      : [];
  if (!question || options.length < 2) return null;
  let correctAnswer = 0;
  if (typeof raw.correctAnswer === 'number' && Number.isInteger(raw.correctAnswer)) {
    correctAnswer = raw.correctAnswer;
  } else if (typeof raw.answer === 'string' && rawOpts && typeof rawOpts === 'object' && !Array.isArray(rawOpts)) {
    const idx = Object.keys(rawOpts).findIndex(
      k => k.toLowerCase() === raw.answer.trim().toLowerCase(),
    );
    correctAnswer = idx >= 0 ? idx : 0;
  }
  const slicedOpts = options.slice(0, 4);
  return {
    id,
    index_id: indexId,
    question,
    options: slicedOpts,
    correctAnswer: Math.max(0, Math.min(slicedOpts.length - 1, correctAnswer)),
    explanation:
      String(raw.explanation ?? '').trim() ||
      'This option accurately applies the skill taught in this topic.',
  };
}

export function parseAndValidateResourcePhase3TopicStep(
  rawReply: string,
  input: {
    cartridge: EngineResourceCartridge;
    topicNumber: number;
    topicTitle: string;
    questionsPerTopic: number;
    contentLanguage?: string | null;
    imageTopic?: EngineResourceImageStepwiseTopicInput | null;
    legacyImageUrl?: string | null;
    legacyTopicImage?: EngineResourceLegacyTopicImage | null;
  },
):
  | { valid: true; detail: string; topicObject: Record<string, any> }
  | { valid: false; issues: string[] } {
  let rawTopic: Record<string, any>;
  try {
    rawTopic = extractSbsTopicPayload(rawReply);
  } catch (err: any) {
    return {
      valid: false,
      issues: [
        `Could not parse JSON inside <aura_sbs_topic>: ${err?.message || 'Invalid JSON'}. Return ONLY <aura_sbs_topic>{...}</aura_sbs_topic>.`,
      ],
    };
  }

  const tNum = input.topicNumber;
  const rawMcqs = Array.isArray(rawTopic.mcqs ?? rawTopic.questions)
    ? (rawTopic.mcqs ?? rawTopic.questions)
    : [];
  const mcqs = rawMcqs
    .map((q: any, idx: number) => normalizeMcqItem(q, `res_t${tNum}_mcq_${idx + 1}`, idx + 1))
    .filter((x: any): x is Record<string, any> => Boolean(x));
  if (mcqs.length === 0) {
    return {
      valid: false,
      issues: [
        `Topic ${tNum} ("${input.topicTitle}") is missing valid \`mcqs\` (expected ${input.questionsPerTopic} MCQs with non-empty question, 2-4 options, and 0-based correctAnswer).`,
      ],
    };
  }

  // 1. Legacy Cartridge
  if (input.cartridge === 'legacy') {
    const bullets = Array.isArray(rawTopic.bullet_points)
      ? rawTopic.bullet_points.map((b: any) => String(b ?? '').trim()).filter(Boolean)
      : [];
    if (bullets.length === 0) {
      return {
        valid: false,
        issues: [`Topic ${tNum} ("${input.topicTitle}") has empty \`bullet_points\`.`],
      };
    }
    const resolvedLegacyUrl =
      input.legacyImageUrl?.trim() || input.legacyTopicImage?.fileUrl?.trim() || '';
    const topicObj: Record<string, any> = {
      id: `res_topic_${tNum}`,
      index_id: tNum,
      topic_heading: input.topicTitle,
      bullet_points: bullets,
      mcqs,
      ...(resolvedLegacyUrl ? { imageUrl: resolvedLegacyUrl } : {}),
    };
    try {
      const probe = {
        title: 'Probe',
        overview: { text: ['Probe'], mcqs: [] },
        step_by_step_understanding: [topicObj],
        exercise: { multiple_choice: [] },
      };
      const fmtCheck = sanitizeAndValidateStageQuestionFormats('Resource', probe);
      if (!fmtCheck.valid) return { valid: false, issues: fmtCheck.issues };
      validateEngineJson('Resource', fmtCheck.repairedAfter, 'ai');
      const cleanTopic = (fmtCheck.repairedAfter as any).step_by_step_understanding[0];
      return {
        valid: true,
        detail: `${bullets.length} note${bullets.length === 1 ? '' : 's'}${resolvedLegacyUrl ? ' · 1 image' : ''} · ${mcqs.length} MCQ${mcqs.length === 1 ? '' : 's'} ready`,
        topicObject: cleanTopic,
      };
    } catch (err: any) {
      return { valid: false, issues: [err?.message || 'Legacy topic failed schema validation.'] };
    }
  }

  // 2. Concept Mapping Cartridge
  if (input.cartridge === 'concept-mapping') {
    const cm = rawTopic.concept_map;
    if (!cm || typeof cm !== 'object' || !Array.isArray(cm.pills) || cm.pills.length === 0) {
      return {
        valid: false,
        issues: [
          `Topic ${tNum} ("${input.topicTitle}") must include \`concept_map.pills\` (2-4 named concept slots) and \`concept_map.examples\`.`,
        ],
      };
    }
    const pills = cm.pills
      .map((p: any, idx: number) => {
        const name = String(typeof p === 'string' ? p : p?.name ?? '').trim();
        const explanation = String(
          typeof p === 'object' ? p?.explanation ?? '' : `Represents ${name}.`,
        ).trim();
        return name
          ? {
              id: `res_t${tNum}_pill_${idx + 1}`,
              index_id: idx + 1,
              name,
              explanation: explanation || `Represents ${name}.`,
            }
          : null;
      })
      .filter(Boolean);
    if (pills.length === 0) {
      return { valid: false, issues: ['`concept_map.pills` must contain non-empty slot names.'] };
    }
    const rawExamples = Array.isArray(cm.examples) ? cm.examples : [];
    if (rawExamples.length === 0) {
      return {
        valid: false,
        issues: ['`concept_map.examples` must contain at least 1 mapped example.'],
      };
    }
    const examples = rawExamples.map((ex: any, exIdx: number) => {
      const rawMap = ex?.mapping && typeof ex.mapping === 'object' ? ex.mapping : {};
      const mapping: Record<string, any> = {};
      for (const pill of pills as Array<{ name: string }>) {
        const m = rawMap[pill.name] && typeof rawMap[pill.name] === 'object' ? rawMap[pill.name] : {};
        mapping[pill.name] = {
          value: String(m.value || pill.name).trim(),
          description: String(m.description || pill.name).trim(),
          explanation: String(m.explanation || `Maps to ${pill.name}.`).trim(),
          emphasis: String(m.emphasis || pill.name).trim(),
        };
      }
      return {
        id: `res_t${tNum}_cmex_${exIdx + 1}`,
        index_id: exIdx + 1,
        sentence: String(ex?.sentence || input.topicTitle).trim(),
        syntax: String(ex?.syntax || pills.map((p: any) => p.name).join(' + ')).trim(),
        explanation: String(ex?.explanation || 'Mapped concept example.').trim(),
        mapping,
      };
    });
    const expPts = Array.isArray(rawTopic.explanation_points)
      ? rawTopic.explanation_points.map((s: any) => String(s ?? '').trim()).filter(Boolean)
      : [];
    const rawGp =
      rawTopic.guided_practice && typeof rawTopic.guided_practice === 'object' && !Array.isArray(rawTopic.guided_practice)
        ? rawTopic.guided_practice
        : Array.isArray(rawTopic.guided_practice) && rawTopic.guided_practice[0]
          ? rawTopic.guided_practice[0]
          : null;
    const gpSteps = Array.isArray(rawGp?.steps)
      ? rawGp.steps
          .map((st: any, sIdx: number) => {
            const ui = normalizeMcqItem(
              st?.user_interaction,
              `res_t${tNum}_gp_ui_${sIdx + 1}`,
              1,
            );
            if (!ui) return null;
            const cyu = Array.isArray(st?.check_your_understanding)
              ? st.check_your_understanding
                  .map((c: any, cIdx: number) =>
                    normalizeMcqItem(c, `res_t${tNum}_gp_cyu_${sIdx + 1}_${cIdx + 1}`, cIdx + 1),
                  )
                  .filter(Boolean)
              : [];
            return {
              id: `res_t${tNum}_gp_step_${sIdx + 1}`,
              index_id: sIdx + 1,
              step_number: sIdx + 1,
              title: String(st?.title || `Step ${sIdx + 1}`).trim(),
              explanation: String(
                typeof st?.explanation === 'string'
                  ? st.explanation
                  : Array.isArray(st?.explanation)
                    ? st.explanation.map((e: any) => e?.text ?? e).join(' ')
                    : 'Apply the concept slot rule.',
              ).trim(),
              user_interaction: ui,
              result: {
                highlighted_sentence: String(
                  st?.result?.highlighted_sentence ||
                    st?.result?.highlighted_target ||
                    rawGp?.sentence ||
                    '',
                ).trim(),
                comment: String(st?.result?.comment || 'Correct!').trim(),
              },
              check_your_understanding: cyu,
            };
          })
          .filter(Boolean)
      : [];

    const topicObj: Record<string, any> = {
      id: `res_topic_${tNum}`,
      index_id: tNum,
      topic_heading: input.topicTitle,
      explanation_points: expPts.length > 0 ? expPts : [`Key concept breakdown for ${input.topicTitle}.`],
      concept_map: {
        pills,
        summary: String(cm.summary || pills.map((p: any) => `{${p.name}}`).join(' + ')).trim(),
        examples,
      },
      ...(rawGp && gpSteps.length > 0
        ? {
            guided_practice: {
              question: String(rawGp.question || `Apply the pattern in ${input.topicTitle}`).trim(),
              sentence: String(rawGp.sentence || examples[0]?.sentence || input.topicTitle).trim(),
              comment: String(rawGp.comment || 'Identify each concept slot step by step.').trim(),
              steps: gpSteps,
              final_answer: String(rawGp.final_answer || rawGp.sentence || '').trim(),
            },
          }
        : {}),
      mcqs,
    };

    try {
      const probe = {
        title: 'Probe',
        overview: { text: ['Probe'], mcqs: [] },
        step_by_step_understanding: [topicObj],
        exercise: { multiple_choice: [] },
      };
      const fmtCheck = sanitizeAndValidateStageQuestionFormats('Resource', probe);
      if (!fmtCheck.valid) return { valid: false, issues: fmtCheck.issues };
      validateEngineJson('Resource', fmtCheck.repairedAfter, 'ai');
      const cleanTopic = (fmtCheck.repairedAfter as any).step_by_step_understanding[0];
      return {
        valid: true,
        detail: `${pills.length} pills · ${examples.length} examples · ${mcqs.length} MCQ${mcqs.length === 1 ? '' : 's'} ready`,
        topicObject: cleanTopic,
      };
    } catch (err: any) {
      return {
        valid: false,
        issues: [err?.message || 'Concept Mapping topic failed schema validation.'],
      };
    }
  }

  // 3. Tree Stepwise & Image Stepwise Cartridges
  const normalizedWrapper = normalizeStepwiseKeys({
    step_by_step_understanding: [structuredClone(rawTopic)],
  }) as { step_by_step_understanding: Record<string, any>[] };
  const candidateTopic = normalizedWrapper.step_by_step_understanding[0] ?? {};
  candidateTopic.id = `res_topic_${tNum}`;
  candidateTopic.index_id = tNum;
  candidateTopic.topic_heading = input.topicTitle;
  candidateTopic.mcqs = mcqs;
  delete candidateTopic.questions;

  candidateTopic.bullet_points = Array.isArray(candidateTopic.bullet_points)
    ? candidateTopic.bullet_points.map((b: any) => String(b ?? '').trim()).filter(Boolean)
    : [];
  candidateTopic.explanation_points = Array.isArray(candidateTopic.explanation_points)
    ? candidateTopic.explanation_points.map((s: any) => String(s ?? '').trim()).filter(Boolean)
    : [];

  const rawExamples = Array.isArray(candidateTopic.example)
    ? candidateTopic.example
    : candidateTopic.example && typeof candidateTopic.example === 'object'
      ? [candidateTopic.example]
      : [];
  if (rawExamples.length === 0) {
    return {
      valid: false,
      issues: [`Topic ${tNum} ("${input.topicTitle}") must contain \`example\` with \`steps\`.`],
    };
  }

  const ex0 = structuredClone(rawExamples[0]);
  ex0.id = `res_t${tNum}_ex_1`;
  ex0.index_id = 1;
  if (!Array.isArray(ex0.steps) || ex0.steps.length === 0) {
    return {
      valid: false,
      issues: [`Topic ${tNum} ("${input.topicTitle}") \`example[0].steps\` is empty.`],
    };
  }

  if (input.cartridge === 'image-stepwise' && input.imageTopic) {
    const imgTp = input.imageTopic;
    ex0.problem = {
      format: imgTp.problemFormat,
      content: imgTp.problemContent,
    };
    if (ex0.steps.length !== imgTp.stepImages.length) {
      return {
        valid: false,
        issues: [
          `Topic ${tNum} ("${input.topicTitle}") has ${imgTp.stepImages.length} uploaded Step Image(s), so \`example[0].steps\` MUST contain exactly ${imgTp.stepImages.length} step(s) (received ${ex0.steps.length}).`,
        ],
      };
    }
    for (let sIdx = 0; sIdx < imgTp.stepImages.length; sIdx++) {
      const stepImg = imgTp.stepImages[sIdx];
      const stepObj = ex0.steps[sIdx] ?? {};
      stepObj.id = `res_t${tNum}_step_${sIdx + 1}`;
      stepObj.index_id = sIdx + 1;
      stepObj.step_number = sIdx + 1;
      stepObj.title = String(stepObj.title || `Step ${sIdx + 1}`).trim();
      stepObj.understand_this = String(stepObj.understand_this || `Follow Step ${sIdx + 1}.`).trim();
      const rawFollow = Array.isArray(stepObj.follow_this)
        ? stepObj.follow_this
        : typeof stepObj.follow_this === 'string' && stepObj.follow_this.trim()
          ? [{ exp_index: 1, text: stepObj.follow_this.trim() }]
          : [];
      if (stepImg.pins.length > 0 && rawFollow.length !== stepImg.pins.length) {
        return {
          valid: false,
          issues: [
            `Step ${sIdx + 1} ("${stepImg.name}") has ${stepImg.pins.length} numbered pin(s) (1..${stepImg.pins.length}), so \`follow_this\` MUST have exactly ${stepImg.pins.length} item(s) matching Pins 1..${stepImg.pins.length} (received ${rawFollow.length}).`,
          ],
        };
      }
      if (rawFollow.length === 0) {
        return {
          valid: false,
          issues: [`Step ${sIdx + 1} \`follow_this\` is empty.`],
        };
      }
      stepObj.follow_this = rawFollow.map((f: any, fIdx: number) => ({
        id: `res_t${tNum}_s${sIdx + 1}_exp_${fIdx + 1}`,
        index_id: fIdx + 1,
        exp_index: stepImg.pins[fIdx]?.exp_index ?? fIdx + 1,
        text: String(typeof f === 'string' ? f : f?.text ?? '').trim(),
      }));
      stepObj.know_this = Array.isArray(stepObj.know_this)
        ? stepObj.know_this.map((s: any) => String(s ?? '').trim()).filter(Boolean)
        : [];
      stepObj.remember_this = Array.isArray(stepObj.remember_this)
        ? stepObj.remember_this.map((s: any) => String(s ?? '').trim()).filter(Boolean)
        : [];
      stepObj.value = {
        type: 'image',
        content: [stepImg.fileUrl],
        ...(stepImg.pins.length > 0
          ? { annotations: toStoredStepAnnotations(stepImg.pins) }
          : {}),
      };
      ex0.steps[sIdx] = stepObj;
    }
  } else {
    // Tree Stepwise normalization
    ex0.steps = ex0.steps.map((st: any, sIdx: number) => {
      const rawFollow = Array.isArray(st?.follow_this)
        ? st.follow_this
        : typeof st?.follow_this === 'string' && st.follow_this.trim()
          ? [{ exp_index: 1, text: st.follow_this.trim() }]
          : [];
      return {
        ...st,
        id: `res_t${tNum}_step_${sIdx + 1}`,
        index_id: sIdx + 1,
        step_number: sIdx + 1,
        title: String(st?.title || `Step ${sIdx + 1}`).trim(),
        understand_this: String(st?.understand_this || '').trim(),
        follow_this: rawFollow.map((f: any, fIdx: number) => ({
          id: `res_t${tNum}_s${sIdx + 1}_exp_${fIdx + 1}`,
          index_id: fIdx + 1,
          exp_index:
            typeof f === 'object' && typeof f?.exp_index === 'number' ? f.exp_index : fIdx + 1,
          text: String(typeof f === 'string' ? f : f?.text ?? '').trim(),
        })),
        know_this: Array.isArray(st?.know_this)
          ? st.know_this.map((s: any) => String(s ?? '').trim()).filter(Boolean)
          : [],
        remember_this: Array.isArray(st?.remember_this)
          ? st.remember_this.map((s: any) => String(s ?? '').trim()).filter(Boolean)
          : [],
      };
    });
  }
  ex0.summary = {
    intro: String(ex0.summary?.intro || 'Follow these steps:').trim(),
    summary_points: Array.isArray(ex0.summary?.summary_points)
      ? ex0.summary.summary_points.map((s: any) => String(s ?? '').trim()).filter(Boolean)
      : ex0.steps.map((st: any) => st.title),
  };
  ex0.final_answer = String(ex0.final_answer || '').trim();
  candidateTopic.example = [ex0];

  // Normalize guided_practice array
  const rawGps = Array.isArray(candidateTopic.guided_practice)
    ? candidateTopic.guided_practice
    : candidateTopic.guided_practice && typeof candidateTopic.guided_practice === 'object'
      ? [candidateTopic.guided_practice]
      : [];
  candidateTopic.guided_practice = rawGps
    .map((gp: any, gIdx: number) => {
      const steps = Array.isArray(gp?.steps)
        ? gp.steps
            .map((gs: any, sIdx: number) => {
              const ui = normalizeMcqItem(
                gs?.user_interaction,
                `res_t${tNum}_gp${gIdx + 1}_ui_${sIdx + 1}`,
                1,
              );
              if (!ui) return null;
              const cyu = Array.isArray(gs?.check_your_understanding)
                ? gs.check_your_understanding
                    .map((c: any, cIdx: number) =>
                      normalizeMcqItem(
                        c,
                        `res_t${tNum}_gp${gIdx + 1}_cyu_${sIdx + 1}_${cIdx + 1}`,
                        cIdx + 1,
                      ),
                    )
                    .filter(Boolean)
                : [];
              const expArr = Array.isArray(gs?.explanation)
                ? gs.explanation.map((e: any, eIdx: number) => ({
                    id: `res_t${tNum}_gp${gIdx + 1}_s${sIdx + 1}_exp_${eIdx + 1}`,
                    index_id: eIdx + 1,
                    exp_index:
                      typeof e === 'object' && typeof e?.exp_index === 'number'
                        ? e.exp_index
                        : eIdx + 1,
                    text: String(typeof e === 'string' ? e : e?.text ?? '').trim(),
                  }))
                : typeof gs?.explanation === 'string' && gs.explanation.trim()
                  ? [
                      {
                        id: `res_t${tNum}_gp${gIdx + 1}_s${sIdx + 1}_exp_1`,
                        index_id: 1,
                        exp_index: 1,
                        text: gs.explanation.trim(),
                      },
                    ]
                  : [];
              return {
                id: `res_t${tNum}_gp${gIdx + 1}_step_${sIdx + 1}`,
                index_id: sIdx + 1,
                step_number: sIdx + 1,
                title: String(gs?.title || `Step ${sIdx + 1}`).trim(),
                explanation: expArr,
                user_interaction: ui,
                result: {
                  highlighted_target: String(
                    gs?.result?.highlighted_target ||
                      gs?.result?.highlighted_sentence ||
                      gp?.final_answer ||
                      '',
                  ).trim(),
                  comment: String(gs?.result?.comment || 'Well done!').trim(),
                },
                check_your_understanding: cyu,
              };
            })
            .filter(Boolean)
        : [];
      if (steps.length === 0) return null;
      return {
        id: `res_t${tNum}_gp_${gIdx + 1}`,
        index_id: gIdx + 1,
        practice_id: String(gp?.practice_id || `res_t${tNum}_gp_${gIdx + 1}`).trim(),
        problem:
          gp?.problem && typeof gp.problem === 'object'
            ? {
                format: gp.problem.format === 'equation' ? 'equation' : 'text',
                content: String(gp.problem.content || '').trim(),
              }
            : { format: 'text', content: String(gp?.problem || input.topicTitle).trim() },
        comment: String(gp?.comment || 'Apply the same method step by step.').trim(),
        steps,
        final_answer: String(gp?.final_answer || '').trim(),
      };
    })
    .filter(Boolean);

  try {
    const probe = toDraftResource({
      title: 'Probe',
      overview: { text: ['Probe'], mcqs: [] },
      step_by_step_understanding: [candidateTopic],
      exercise: { multiple_choice: [] },
    });
    const fmtCheck = sanitizeAndValidateStageQuestionFormats('Resource', probe);
    if (!fmtCheck.valid) return { valid: false, issues: fmtCheck.issues };
    validateEngineJson('Resource', fmtCheck.repairedAfter, 'ai');
    const cleanTopic = (fmtCheck.repairedAfter as any).step_by_step_understanding[0];
    const stepLen = ex0.steps.length;
    return {
      valid: true,
      detail: `${stepLen} worked step${stepLen === 1 ? '' : 's'} · ${candidateTopic.guided_practice.length} practice · ${mcqs.length} MCQ${mcqs.length === 1 ? '' : 's'} ready`,
      topicObject: cleanTopic,
    };
  } catch (err: any) {
    return {
      valid: false,
      issues: [
        err?.message ||
          'StepWise topic failed schema/parent_id validation. Ensure every parent_id references an earlier row box ID and a valid exp_index in that step’s follow_this.',
      ],
    };
  }
}

export function createInitialResourcePhase3TodoState(input: {
  chapterId: string;
  chapterTitle: string;
  selectedCartridge: EngineResourceCartridge;
  contentLanguage: string;
  questionsPerTopic: number;
  phase1Report?: EngineResourcePhase1Report;
  phase3Report: EngineResourcePhase3Report;
  imageStepwiseTopics?: EngineResourceImageStepwiseTopicInput[];
  legacyTopicImages?: EngineResourceLegacyTopicImage[];
}): EngineResourcePhase3TodoState {
  return {
    chapterId: input.chapterId,
    chapterTitle: input.chapterTitle,
    selectedCartridge: input.selectedCartridge,
    contentLanguage: input.contentLanguage || 'Same as Content',
    questionsPerTopic: Math.max(1, Math.min(5, Math.round(input.questionsPerTopic || 3))),
    status: 'running',
    tasks: input.phase3Report.topicPlans.map(tp => ({
      topicNumber: tp.topicNumber,
      topicTitle: tp.topicTitle,
      status: 'pending',
    })),
    generatedTopics: {},
    ...(input.phase1Report ? { phase1Report: input.phase1Report } : {}),
    phase3Report: input.phase3Report,
    ...(input.imageStepwiseTopics ? { imageStepwiseTopics: input.imageStepwiseTopics } : {}),
    ...(input.legacyTopicImages ? { legacyTopicImages: input.legacyTopicImages } : {}),
  };
}

export function isResourcePhase3TodoComplete(
  todo?: EngineResourcePhase3TodoState | null,
): boolean {
  if (!todo || todo.tasks.length === 0) return false;
  return todo.tasks.every(
    t => t.status === 'completed' && Boolean(todo.generatedTopics[t.topicNumber]),
  );
}

/**
 * Deterministically compiles the completed Phase 3 `step_by_step_understanding[]` topics onto
 * `baseline` (preserving all 5 saved Base Knowledge sections AND leaving `exercise` & `assignment`
 * untouched for Phase 4!) in 0ms with zero extra LLM calls.
 */
export function compileResourcePhase3FromTodoState(
  todo: EngineResourcePhase3TodoState,
  baseline: unknown,
): { after: Record<string, any>; report: ReviewReport } {
  const baseObj =
    baseline && typeof baseline === 'object' && !Array.isArray(baseline)
      ? (structuredClone(baseline) as Record<string, any>)
      : {};
  const emptyEx = () => ({
    true_or_false: [],
    multiple_choice: [],
    fill_in_the_blank: { word_bank: [], questions: [] },
    open_ended: [],
  });

  const orderedTopics = todo.tasks.map((t, idx) => {
    const topic = structuredClone(todo.generatedTopics[t.topicNumber] ?? {});
    topic.index_id = idx + 1;
    return topic;
  });

  const rawCandidate: Record<string, any> = {
    ...baseObj,
    title:
      typeof baseObj.title === 'string' && baseObj.title.trim()
        ? baseObj.title
        : todo.chapterTitle,
    overview: baseObj.overview ?? { text: [], mcqs: [] },
    objectives: baseObj.objectives ?? { text: [], mcqs: [] },
    introduction: baseObj.introduction ?? { text: [], mcqs: [] },
    key_words: baseObj.key_words ?? { terms: [], mcqs: [] },
    step_by_step_understanding: orderedTopics,
    exercise: baseObj.exercise ?? emptyEx(),
    assignment: baseObj.assignment ?? emptyEx(),
    assessment: baseObj.assessment ?? [],
  };

  const after = reconcileReplacedStageIdentities(baseline, rawCandidate) as Record<string, any>;
  const cartridgeLabel = formatResourceCartridgeLabel(todo.selectedCartridge);
  const totalTopicMcqs = orderedTopics.reduce(
    (sum, t) => sum + (Array.isArray(t?.mcqs) ? t.mcqs.length : 0),
    0,
  );
  const seedReport: ReviewReport = {
    summary: [
      `Compiled ${orderedTopics.length} Step-by-Step Understanding topic${orderedTopics.length === 1 ? '' : 's'} for "${todo.chapterTitle}" using ${cartridgeLabel} (${totalTopicMcqs} topic checkpoint MCQs).`,
      'Preserved all 5 Base Knowledge sections and kept Exercise and Assignment untouched for Phase 4.',
    ],
    changes: [
      {
        title: `Compiled ${cartridgeLabel} Step-by-Step Understanding`,
        description: `Populated ${orderedTopics.length} topic${orderedTopics.length === 1 ? '' : 's'} in step_by_step_understanding.`,
        reason: 'Generated topic-by-topic with isolated Cartridge prompts.',
        action: 'updated',
        path: ['step_by_step_understanding'],
      },
    ],
    warnings: [],
  };
  const report = reconcileReportWithDiff(
    baseline,
    after,
    seedReport,
    'Resource',
    seedReport.summary[0],
  );
  return { after, report };
}
