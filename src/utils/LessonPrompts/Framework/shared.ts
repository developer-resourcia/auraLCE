import { z } from 'zod';
import type {
  EngineLessonSourceStatus,
  EngineTargetSnapshot,
} from '../../engineContextSnapshot';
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
  presentGridDimensions,
  type EngineLessonUploadedVideo,
  type EnginePresentUploadedEmbed,
  type EnginePresentUploadedImage,
} from '../../presentImageGridComposite';
import {
  formatPresentEmbedSuggestionsForCopy,
  formatPresentImageSuggestionsForCopy,
  presentEmbedSuggestions,
  presentImageSuggestions,
  type EnginePresentMediaPlanItem,
} from '../../PresentPrompts/Framework/shared';
import {
  normalizeStructuredChatItem,
  type StructuredAssessmentChatItem,
  type StructuredAssessmentChatView,
} from '../../AssessmentPrompts/Framework/shared';

export { STRICT_MESSAGE_BUBBLE_SYNTAX_RULE };

export type LessonSurgicalTargetKind =
  | 'video'
  | 'read_slide'
  | 'embed'
  | 'practice_question';

export interface EngineLessonVideoQuestionPlan {
  videoIndex: number;
  id: string;
  name: string;
  title: string;
  sourceKind: 'upload' | 'url';
  fileUrl: string;
  url: string;
  durationSeconds?: number;
  transcript: string;
  transcriptSummary: string;
  keyConcepts: string[];
  recommendedQuestionCount: number;
  sampleQuestions: string[];
}

export interface EngineLessonMediaPlanItem extends EnginePresentMediaPlanItem {
  recommendedQuestionCount?: number;
  /**
   * Image suggestions only: planned annotation callouts (feature title + instructional explanation,
   * without Col × Row coordinates in Phase 1) synthesized from all video transcripts + topic content/comment.
   */
  potentialAnnotations?: Array<{
    title: string;
    comment: string;
  }>;
}

export interface EngineLessonPhase1Report {
  id: string;
  partId: string;
  partTitle: string;
  chapterId?: string;
  chapterTitle: string;
  title: string;
  subtitle?: string;
  description: string;
  summary: string[];
  videoPlans: EngineLessonVideoQuestionPlan[];
  mediaPlan: EngineLessonMediaPlanItem[];
  recommendedReadQuestionCount: number;
  readQuestionsSummary?: string;
  sampleReadQuestions: string[];
  recommendedPracticeQuestionCount: number;
  practiceQuestionsSummary?: string;
  samplePracticeQuestions: string[];
  contentLanguage?: string;
  uploadedVideos?: EngineLessonUploadedVideo[];
  uploadedImages?: EnginePresentUploadedImage[];
  uploadedEmbeds?: EnginePresentUploadedEmbed[];
  warnings: string[];
}

export interface LessonPhase1PromptContext {
  targetSnapshot?: EngineTargetSnapshot;
  userPrompt?: string;
  contentLanguage?: string;
  existingReport?: EngineLessonPhase1Report | null;
}

export interface LessonPhase2PromptContext {
  targetSnapshot?: EngineTargetSnapshot;
  userPrompt?: string;
  approvedReport?: EngineLessonPhase1Report | null;
  hasPendingPhase2Proposal?: boolean;
}

export interface LessonSurgicalPromptContext {
  targetSnapshot?: EngineTargetSnapshot;
  userPrompt?: string;
  targetKind?: LessonSurgicalTargetKind;
}

export const lessonImageSuggestions = (
  report?: Pick<EngineLessonPhase1Report, 'mediaPlan'> | null,
): EngineLessonMediaPlanItem[] =>
  presentImageSuggestions(report as any) as EngineLessonMediaPlanItem[];

export const lessonEmbedSuggestions = (
  report?: Pick<EngineLessonPhase1Report, 'mediaPlan'> | null,
): EngineLessonMediaPlanItem[] =>
  presentEmbedSuggestions(report as any) as EngineLessonMediaPlanItem[];

export const formatLessonImageSuggestionsForCopy = (
  report?: Pick<EngineLessonPhase1Report, 'mediaPlan' | 'title'> | null,
): string => {
  const images = lessonImageSuggestions(report);
  if (images.length === 0) return '';
  const lines = [`Image suggestions for "${report?.title || 'this lesson'}"`];
  images.forEach((image, index) => {
    const orientation =
      image.gridLayout === 'portrait'
        ? 'Portrait, 7:10 aspect ratio'
        : 'Landscape, 10:7 aspect ratio';
    const prompt = (image.imagePrompt || image.referenceSpec || '').trim();
    lines.push('', `${index + 1}. ${image.title} (${orientation})`, `Prompt: ${prompt}`);
    if (image.imagePrompt && image.referenceSpec?.trim()) {
      lines.push(`Purpose: ${image.referenceSpec.trim()}`);
    }
    if (image.potentialAnnotations && image.potentialAnnotations.length > 0) {
      lines.push(
        `Planned annotations: ${image.potentialAnnotations
          .map(a => `${a.title} (${a.comment})`)
          .join('; ')}`,
      );
    }
    if (image.sourceUrl) lines.push(`Source image: ${image.sourceUrl}`);
  });
  return lines.join('\n');
};

export const formatLessonEmbedSuggestionsForCopy = (
  report?: Pick<EngineLessonPhase1Report, 'mediaPlan' | 'title'> | null,
): string => formatPresentEmbedSuggestionsForCopy(report as any);

export const LESSON_ENGLISH_TITLES_AND_REPORTS_RULE = [
  'STRICT ENGLISH / WEBAPP-LANGUAGE LOCK FOR LESSON REPORTS, BUBBLES, REFERENCES & EXPLANATIONS:',
  '- Write EVERY Phase 1 Lesson Blueprint `description`, `summary`, `warnings`, `videoPlans[].title`, `videoPlans[].transcriptSummary`, `videoPlans[].keyConcepts`, `mediaPlan[].title`, `mediaPlan[].imagePrompt`, `mediaPlan[].embedPrompt`, `mediaPlan[].referenceSpec`, `mediaPlan[].potentialAnnotations`, `readQuestionsSummary`, `practiceQuestionsSummary`, and `<aura_message_bubble>` field **strictly in English**.',
  '- The selected Lesson / Question Language applies **EXCLUSIVELY** to learner-facing media titles (`videos[].title`, `read[].title`, `embed[].title`), Read Slide pin annotations (`read[].annotations[].title` + `read[].annotations[].comment`), and question stems + `options` across `videos[].questions`, `read[].questions`, and `practiceQuestions` (plus Phase 1 `sampleQuestions` / `sampleReadQuestions` / `samplePracticeQuestions`); EVERY `explanation` and EVERY `videos[].reference` / `read[].reference` / `embed[].reference` MUST ALWAYS be written strictly in **English**!',
].join('\n');

export function formatLessonLanguageDirective(language?: string | null): string {
  const normalized = normalizeQuestionLanguage(language);
  const webappLanguage = resolveWebappLanguage();
  if (normalized === SAME_AS_CONTENT_LANGUAGE) {
    return [
      `STRICT LESSON LANGUAGE RULE (\`Same as Content\`):`,
      `  • Write Phase 2 AI-authored media titles (\`videos[].title\`, \`read[].title\`, \`embed[].title\`), \`read[].annotations[].title\` + \`read[].annotations[].comment\`, and all question stems + \`options\` (\`videos[].questions\`, \`read[].questions\`, \`practiceQuestions\`, and Phase 1 sample stems) in the exact instructional language of the Topic source content / video transcripts.`,
      `  • Write ALL \`explanation\` fields, ALL \`reference\` descriptions (\`videos[].reference\`, \`read[].reference\`, \`embed[].reference\`), ALL Phase 1 Blueprint report fields, ALL \`proposal\` fields, and ALL \`<aura_message_bubble>\` fields **strictly in ${webappLanguage}**.`,
    ].join('\n');
  }
  return [
    `STRICT LESSON LANGUAGE MANDATE (\`${normalized}\` — MEDIA TITLES, READ ANNOTATIONS & QUESTION STEMS/OPTIONS):`,
    `  • Write Phase 2 AI-authored media titles (\`videos[].title\`, \`read[].title\`, \`embed[].title\`), \`read[].annotations[].title\` + \`read[].annotations[].comment\`, and all question stems + \`options\` (\`videos[].questions\`, \`read[].questions\`, \`practiceQuestions\`, and Phase 1 sample stems) strictly in **${normalized}** (preserving quoted target-language vocabulary where tested).`,
    `  • Write ALL \`explanation\` fields, ALL \`videos[].reference\` / \`read[].reference\` / \`embed[].reference\` fields, ALL Phase 1 Blueprint report fields, ALL \`proposal\` fields, and ALL \`<aura_message_bubble>\` fields **strictly in ${webappLanguage}** — NEVER let \`${normalized}\` affect reports, bubbles, references, or \`"explanation"\`!`,
  ].join('\n');
}

export function buildDeterministicMissingLessonSetupMessage(
  partTitle?: string | null,
  segmentTitles?: ReadonlyArray<string>,
): string {
  const cleanPart = partTitle?.trim() || 'Selected Topic';
  const cleanSegs = (segmentTitles ?? []).map(s => s.trim()).filter(Boolean);
  const segLines =
    cleanSegs.length >= 2
      ? [
          `- **Topic Scope (${cleanSegs.length} Segments)**`,
          ...cleanSegs.map((t, i) => `  - Segment ${i + 1}: ${t}`),
        ]
      : cleanSegs.length === 1
        ? [`- **Topic Scope**: ${cleanSegs[0]}`]
        : [];
  return [
    `### Phase 1: Required Lesson Setup`,
    `#### ${cleanPart}`,
    '',
    `Before building the Phase 1 Lesson Blueprint for **"${cleanPart}"**, please upload **one or more Lesson Video(s)** so Aura can transcribe each video's audio and design per-video checkpoint questions, composite Read-Slide image suggestions, interactive HTML simulator embed suggestions, and overall practice questions.`,
    '',
    ...segLines,
    `- **Lesson Video(s) & Audio Transcription**: Upload 1–4 video files (auto-transcribed via Deepgram) or link video URLs with transcripts.`,
    `- **Lesson & Question Language**: Defaults to **Same as Content**, or select **English**, **French**, **Spanish**, etc. (applies to media titles, read annotations, and question stems/options; reports, references, and explanations remain in ${resolveWebappLanguage()}).`,
    '',
    `Upload your lesson video(s) in the active card below to analyze transcripts and generate the Phase 1 Lesson Blueprint.`,
  ].join('\n');
}

const AURA_LESSON_PHASE1_TAG_RE =
  /<aura_?lesson_?phase1_?report\b[^>]*>\s*([\s\S]*?)\s*(?:<\/aura_?lesson_?phase1_?report\s*>|(?=<aura_?(?:action|message_?bubble|lookup)\b)|$)/i;

export function stripLessonPhaseTags(rawText: string): string {
  return String(rawText ?? '')
    .replace(
      /```(?:json)?\s*<aura_?lesson_?phase1_?report\b[^>]*>[\s\S]*?(?:<\/aura_?lesson_?phase1_?report\s*>\s*```|```|$)/gi,
      '',
    )
    .replace(
      /<aura_?lesson_?phase1_?report\b[^>]*>[\s\S]*?(?:<\/aura_?lesson_?phase1_?report\s*>|$)/gi,
      '',
    )
    .trim();
}

export const LessonMessageBubbleSchema = z.object({
  phase: z.union([z.literal(1), z.literal(2), z.literal('surgical')]),
  mode: z.string().min(1),
  targetLevel: z.string().optional(),
  status: z.enum([
    'awaiting_input',
    'awaiting_review',
    'updated_in_place',
    'answered',
    'ready_to_generate',
  ]),
  heading: z.string().min(1),
  subtitle: z.string().optional().default(''),
  overview: z.string().min(1),
  summary: BubbleSummarySchema.optional(),
  stats: z.array(BubbleStatItemSchema).optional(),
  highlights: z.array(BubbleHighlightItemSchema).optional().default([]),
  surgicalHighlights: z.array(BubbleHighlightItemSchema).optional().default([]),
  nextActionPrompt: z.string().optional().default(''),
});

export function formatLessonBubbleToMarkdown(
  bubble: z.infer<typeof LessonMessageBubbleSchema>,
  report?: EngineLessonPhase1Report | null,
): string {
  const splitHdr = splitBubbleHeadingAndSubtitle(
    bubble.heading,
    bubble.subtitle || report?.partTitle,
  );
  const lines: string[] = [
    ...(splitHdr.subtitle
      ? [`### ${splitHdr.heading}`, `#### ${splitHdr.subtitle}`]
      : [`### ${splitHdr.heading}`]),
    '',
    stripEmDashesFromBubbleProse(bubble.overview),
  ];
  if (report && bubble.mode !== 'feedback_chat' && bubble.mode !== 'clarify_setup') {
    lines.push('');
    const images = lessonImageSuggestions(report);
    const embeds = lessonEmbedSuggestions(report);
    report.videoPlans.forEach(vp => {
      lines.push(
        `- **Video ${vp.videoIndex} Questions (${stripEmDashesFromBubbleProse(vp.title)})**: ${vp.recommendedQuestionCount} question${vp.recommendedQuestionCount === 1 ? '' : 's'} strictly from Video ${vp.videoIndex} transcript`,
      );
    });
    if (images.length > 0) {
      const pinTotal = images.reduce((a, im) => a + (im.potentialAnnotations?.length ?? 0), 0);
      lines.push(
        `- **Image Suggestion${images.length === 1 ? '' : 's'}**: ${images.map(im => stripEmDashesFromBubbleProse(im.title)).join(', ')}${pinTotal > 0 ? ` (${pinTotal} potential annotation${pinTotal === 1 ? '' : 's'})` : ''}`,
      );
    }
    lines.push(
      `- **Image Annotation Questions**: ${report.recommendedReadQuestionCount} question${report.recommendedReadQuestionCount === 1 ? '' : 's'} per image assessing whether learners went through the annotations`,
    );
    if (embeds.length > 0) {
      lines.push(
        `- **Embed Suggestion${embeds.length === 1 ? '' : 's'}**: ${embeds.map(em => stripEmDashesFromBubbleProse(em.title)).join(', ')}`,
      );
    }
    lines.push(
      `- **Practice Question Suggestion**: ${report.recommendedPracticeQuestionCount} composite practice question${report.recommendedPracticeQuestionCount === 1 ? '' : 's'}`,
    );
  } else {
    const hl =
      bubble.surgicalHighlights && bubble.surgicalHighlights.length > 0
        ? bubble.surgicalHighlights
        : bubble.highlights ?? [];
    if (hl.length > 0) {
      lines.push('');
      for (const h of hl) {
        if (!h.label?.trim() && !h.summary?.trim()) continue;
        const cleanLbl = stripEmDashesFromBubbleProse(h.label.trim());
        const cleanSum = stripEmDashesFromBubbleProse(h.summary?.trim() || '').replace(/\s*·\s*/g, ', ');
        lines.push(cleanSum ? `- **${cleanLbl}**: ${cleanSum}` : `- **${cleanLbl}**`);
      }
    }
  }
  if (bubble.nextActionPrompt?.trim()) {
    lines.push('', stripEmDashesFromBubbleProse(bubble.nextActionPrompt));
  }
  return lines.join('\n');
}

export function formatDeterministicLessonPhase1Bubble(
  report: EngineLessonPhase1Report,
  mode: 'input_empty' | 'input_existing' | 'feedback_edit' = 'input_empty',
): string {
  const totalVideoQs = report.videoPlans.reduce((a, v) => a + v.recommendedQuestionCount, 0);
  const imgCount = lessonImageSuggestions(report).length;
  const embCount = lessonEmbedSuggestions(report).length;
  const heading =
    mode === 'feedback_edit'
      ? 'Phase 1: Updated Lesson Blueprint'
      : mode === 'input_existing'
        ? 'Phase 1: Lesson Audit & Blueprint'
        : 'Phase 1: Lesson Blueprint';
  const overview =
    mode === 'feedback_edit'
      ? `Updated the Phase 1 **Lesson** blueprint for **"${report.partTitle}"** across **${report.videoPlans.length} video(s)** (**${totalVideoQs} transcript checkpoint questions**), **${imgCount} suggested read image(s)**, **${embCount} suggested simulator embed(s)**, and **${report.recommendedPracticeQuestionCount} practice questions**.`
      : `Analyzed **${report.videoPlans.length} video transcript(s)** alongside Topic **"${report.partTitle}"** to design **${totalVideoQs} per-video checkpoint questions**, **${imgCount} composite read image suggestion(s)**, **${embCount} interactive HTML simulator suggestion(s)**, and **${report.recommendedPracticeQuestionCount} overall practice questions**.`;
  return formatLessonBubbleToMarkdown(
    {
      phase: 1,
      mode,
      status: mode === 'feedback_edit' ? 'updated_in_place' : 'awaiting_review',
      heading,
      subtitle: report.partTitle,
      overview,
      highlights: [],
      surgicalHighlights: [],
      nextActionPrompt:
        'Click the **Lesson Blueprint Card** below to inspect each video’s transcript-only question plan, composite image and simulator prompts, and practice blueprint in Review Mode, or click **Approve** to upload images/embeds and generate the Lesson in Phase 2.',
    },
    report,
  );
}

export function parseLessonMessageBubble(
  rawText: string,
  report?: EngineLessonPhase1Report | null,
): { bubble: z.infer<typeof LessonMessageBubbleSchema> | null; markdown: string | null } {
  const extracted = extractAuraMessageBubbleEnvelope(String(rawText ?? ''));
  if (extracted.inner || extracted.parsedJson) {
    try {
      const parsed =
        extracted.parsedJson ??
        JSON.parse(sanitizeJsonStringWithInnerQuoteRepair(extracted.inner));
      const validated = LessonMessageBubbleSchema.safeParse(parsed);
      if (validated.success) {
        return {
          bubble: validated.data,
          markdown: formatLessonBubbleToMarkdown(validated.data, report),
        };
      }
      const recovered = recoverBubblePayloadFromMalformedJson(extracted.inner);
      if (recovered) {
        const fb: z.infer<typeof LessonMessageBubbleSchema> = {
          phase: 1 as const,
          mode: 'input_empty',
          status: 'awaiting_review' as const,
          heading: String(recovered.heading || 'Phase 1: Lesson Blueprint'),
          subtitle: typeof recovered.subtitle === 'string' ? recovered.subtitle : '',
          overview: String(recovered.overview || 'Inspect the Lesson Blueprint below.'),
          highlights: Array.isArray(recovered.highlights) ? recovered.highlights : [],
          surgicalHighlights: [],
          nextActionPrompt: typeof recovered.nextActionPrompt === 'string' ? recovered.nextActionPrompt : '',
        };
        return {
          bubble: fb,
          markdown: formatLessonBubbleToMarkdown(fb, report),
        };
      }
    } catch {
      // Fall through
    }
  }
  if (report) {
    return {
      bubble: null,
      markdown: formatDeterministicLessonPhase1Bubble(report),
    };
  }
  return { bubble: null, markdown: null };
}

export function buildStructuredLessonChatView(
  rawText: string,
  report?: EngineLessonPhase1Report | null,
): StructuredAssessmentChatView | null {
  const text = String(rawText ?? '').trim();
  if (report) {
    const totalVideoQs = report.videoPlans.reduce((a, v) => a + v.recommendedQuestionCount, 0);
    const langLabel = normalizeQuestionLanguage(report.contentLanguage);
    const lines = text.split('\n');
    const headingLine = lines.find(l => /^#{1,3}\s+/.test(l.trim()));
    const subtitleLine = lines.find(l => /^####\s+/.test(l.trim()));
    const isUpdated = /\bupdated\b/i.test(headingLine || '');
    const rawHeading = headingLine
      ? headingLine.trim().replace(/^#+\s*/, '')
      : 'Phase 1: Lesson Blueprint';
    const splitHdr = splitBubbleHeadingAndSubtitle(
      rawHeading,
      subtitleLine ? subtitleLine.trim().replace(/^#+\s*/, '') : report.partTitle,
    );
    const paragraphs = lines
      .map(l => l.trim())
      .filter(
        t =>
          t.length > 0 &&
          !/^#{1,6}\s+/.test(t) &&
          !/^(?:\d+[.)]|[-*•])\s+/.test(t) &&
          !/^---+$/.test(t),
      );
    const items: StructuredAssessmentChatItem[] = [
      ...report.videoPlans.map(vp =>
        normalizeStructuredChatItem({
          label: `Video ${vp.videoIndex} Questions: ${vp.title}`,
          detail: `${vp.recommendedQuestionCount} question${vp.recommendedQuestionCount === 1 ? '' : 's'} strictly from Video ${vp.videoIndex} transcript`,
        }),
      ),
      ...(lessonImageSuggestions(report).length > 0
        ? [
            normalizeStructuredChatItem({
              label: `Image Suggestion: ${lessonImageSuggestions(report).map(i => i.title).join(', ')}`,
              detail: 'Composite visual prompt and potential annotations',
            }),
          ]
        : []),
      normalizeStructuredChatItem({
        label: 'Image Annotation Questions',
        detail: `${report.recommendedReadQuestionCount} question${report.recommendedReadQuestionCount === 1 ? '' : 's'} per image strictly assessing annotation inspection`,
      }),
      ...(lessonEmbedSuggestions(report).length > 0
        ? [
            normalizeStructuredChatItem({
              label: `Embed Suggestion: ${lessonEmbedSuggestions(report).map(e => e.title).join(', ')}`,
              detail: 'Composite interactive .html simulator specification',
            }),
          ]
        : []),
      normalizeStructuredChatItem({
        label: 'Practice Question Suggestion',
        detail: `${report.recommendedPracticeQuestionCount} question${report.recommendedPracticeQuestionCount === 1 ? '' : 's'} across all transcripts and topic content`,
      }),
    ];
    return {
      heading: splitHdr.heading,
      ...(splitHdr.subtitle ? { subtitle: splitHdr.subtitle } : {}),
      badge: isUpdated ? 'Lesson · Updated' : 'Lesson · Phase 1',
      overview:
        stripEmDashesFromBubbleProse(paragraphs[0] || '') ||
        `Analyzed **${report.videoPlans.length} video transcript(s)** and Topic **"${report.partTitle}"** to plan **${totalVideoQs} video questions**, **${report.mediaPlan.length} visual/simulator suggestions**, and **${report.recommendedPracticeQuestionCount} practice questions**.`,
      summary: [
        'Isolates each video’s checkpoint questions strictly to that single video’s audio transcript.',
        'Synthesizes Read-Slide image prompts and interactive HTML simulator prompts across all videos and topic content.',
        `Applies ${langLabel} to learner-facing titles, pins, and question stems while keeping explanations in English.`,
      ],
      stats: [
        { label: 'Videos', value: String(report.videoPlans.length) },
        { label: 'Video Qs', value: String(totalVideoQs) },
        { label: 'Media Specs', value: String(report.mediaPlan.length) },
        { label: 'Practice Qs', value: String(report.recommendedPracticeQuestionCount) },
      ],
      sectionLabel: 'Lesson Blueprint Scope',
      sectionCountLabel: `${items.length} Item${items.length === 1 ? '' : 's'}`,
      items,
      nextActionPrompt:
        paragraphs.length > 1
          ? stripEmDashesFromBubbleProse(paragraphs[paragraphs.length - 1])
          : 'Click the Lesson Blueprint Card below to inspect or approve it for Phase 2 generation.',
    };
  }
  return null;
}

export function parseLessonPhase1Report(
  rawText: string,
  defaults?: {
    partId?: string | null;
    partTitle?: string | null;
    chapterId?: string | null;
    chapterTitle?: string | null;
    knownVideos?: ReadonlyArray<EngineLessonUploadedVideo>;
    contentLanguage?: string | null;
  },
): EngineLessonPhase1Report | null {
  const text = String(rawText ?? '');
  const match = text.match(AURA_LESSON_PHASE1_TAG_RE);
  if (!match?.[1]) return null;
  const rawBlock = match[1].replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  if (!rawBlock) return null;

  try {
    const repaired = sanitizeJsonStringWithInnerQuoteRepair(rawBlock);
    const parsed = JSON.parse(repaired) as Record<string, any>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

    const partId = String(parsed.partId ?? parsed.id ?? defaults?.partId ?? 'lesson-part-1').trim();
    const partTitle =
      String(parsed.partTitle ?? parsed.title ?? defaults?.partTitle ?? 'Selected Topic').trim() ||
      'Selected Topic';
    const chapterTitle =
      String(parsed.chapterTitle ?? defaults?.chapterTitle ?? 'Selected Chapter').trim() ||
      'Selected Chapter';
    const resolvedLang = normalizeQuestionLanguage(
      parsed.contentLanguage ?? defaults?.contentLanguage,
    );
    const knownVideos = defaults?.knownVideos ?? [];
    const rawVideoPlans = Array.isArray(parsed.videoPlans ?? parsed.videos)
      ? (parsed.videoPlans ?? parsed.videos)
      : [];

    const sourceCount = Math.max(knownVideos.length, rawVideoPlans.length);
    const videoPlans: EngineLessonVideoQuestionPlan[] = [];
    for (let idx = 0; idx < sourceCount; idx++) {
      const kv = knownVideos[idx];
      const rv =
        rawVideoPlans.find(
          (cand: any) =>
            cand &&
            ((kv && cand.id === kv.id) ||
              Number(cand.videoIndex ?? cand.index) === idx + 1),
        ) ?? rawVideoPlans[idx];
      if (!kv && (!rv || typeof rv !== 'object')) continue;
      const rawQCount = Number(rv?.recommendedQuestionCount ?? kv?.questionCount ?? 3);
      const qCount = Number.isFinite(rawQCount)
        ? Math.max(1, Math.min(20, Math.round(rawQCount)))
        : 3;
      const cleanTitle = stripEmDashesFromBubbleProse(
        String(rv?.title ?? `Video ${idx + 1}: ${partTitle}`).trim(),
      );
      const keyConcepts = Array.isArray(rv?.keyConcepts)
        ? rv.keyConcepts.map((c: unknown) => String(c ?? '').trim()).filter(Boolean)
        : [];
      const sampleQuestions = Array.isArray(rv?.sampleQuestions ?? rv?.sampleCheckpoints)
        ? (rv.sampleQuestions ?? rv.sampleCheckpoints)
            .map((s: unknown) => String(s ?? '').trim())
            .filter(Boolean)
        : [`Checkpoint question grounded exclusively in Video ${idx + 1}’s transcript.`];

      videoPlans.push({
        videoIndex: idx + 1,
        id: kv?.id || String(rv?.id ?? `lvid-${idx + 1}`),
        name: kv?.name || String(rv?.name ?? `Video ${idx + 1}`),
        title: cleanTitle || `Video ${idx + 1}`,
        sourceKind: kv?.sourceKind ?? (rv?.sourceKind === 'url' ? 'url' : 'upload'),
        fileUrl: kv?.fileUrl ?? String(rv?.fileUrl ?? '').trim(),
        url: kv?.url ?? String(rv?.url ?? '').trim(),
        ...(kv?.durationSeconds !== undefined
          ? { durationSeconds: kv.durationSeconds }
          : typeof rv?.durationSeconds === 'number'
            ? { durationSeconds: rv.durationSeconds }
            : {}),
        transcript: kv?.transcript ?? String(rv?.transcript ?? '').trim(),
        transcriptSummary: stripEmDashesFromBubbleProse(
          String(
            rv?.transcriptSummary ??
              rv?.summary ??
              `Core concepts taught exclusively in Video ${idx + 1}.`,
          ).trim(),
        ),
        keyConcepts,
        recommendedQuestionCount: qCount,
        sampleQuestions,
      });
    }

    const rawMedia = Array.isArray(parsed.mediaPlan ?? parsed.visuals)
      ? (parsed.mediaPlan ?? parsed.visuals)
      : [];
    const mediaPlan: EngineLessonMediaPlanItem[] = rawMedia
      .map((m: any) => {
        if (!m || typeof m !== 'object') return null;
        const kind: 'image' | 'video' | 'embed' =
          m.kind === 'embed' ? 'embed' : m.kind === 'video' ? 'video' : 'image';
        if (kind === 'video') return null;
        const mTitle = String(m.title ?? (kind === 'embed' ? 'Interactive Simulator' : 'Read Visual')).trim();
        const sourceUrl =
          typeof m.sourceUrl === 'string' && /^https?:\/\//i.test(m.sourceUrl.trim())
            ? m.sourceUrl.trim()
            : undefined;
        const gridLayout: 'landscape' | 'portrait' =
          m.gridLayout === 'portrait' ? 'portrait' : 'landscape';
        const rawImagePrompt = m.imagePrompt ?? m.prompt ?? m.imageDescription;
        const imagePrompt =
          kind === 'image' && typeof rawImagePrompt === 'string'
            ? stripEmDashesFromBubbleProse(rawImagePrompt.trim())
            : '';
        const rawEmbedPrompt =
          m.embedPrompt ?? m.simulatorPrompt ?? m.htmlPrompt ?? m.prompt ?? m.embedDescription;
        const embedPrompt =
          kind === 'embed' && typeof rawEmbedPrompt === 'string'
            ? stripEmDashesFromBubbleProse(rawEmbedPrompt.trim())
            : '';
        const recQ = Number(m.recommendedQuestionCount);
        const rawPotentialAnns = Array.isArray(m.potentialAnnotations ?? m.annotations)
          ? (m.potentialAnnotations ?? m.annotations)
          : [];
        const potentialAnnotations =
          kind === 'image'
            ? rawPotentialAnns
                .map((a: any) => {
                  if (!a || typeof a !== 'object') return null;
                  const aTitle = stripEmDashesFromBubbleProse(String(a.title ?? a.label ?? '').trim());
                  const aComment = stripEmDashesFromBubbleProse(
                    String(a.comment ?? a.description ?? a.explanation ?? '').trim(),
                  );
                  if (!aTitle && !aComment) return null;
                  return {
                    title: aTitle || 'Key Feature',
                    comment: aComment || `Highlights ${aTitle} within ${partTitle}.`,
                  };
                })
                .filter((x: { title: string; comment: string } | null): x is { title: string; comment: string } => Boolean(x))
            : [];
        return {
          kind,
          title: mTitle,
          ...(sourceUrl ? { sourceUrl } : {}),
          ...(kind === 'image' ? { gridLayout } : {}),
          ...(imagePrompt ? { imagePrompt } : {}),
          ...(embedPrompt ? { embedPrompt } : {}),
          ...(kind === 'image' && Number.isFinite(recQ)
            ? { recommendedQuestionCount: Math.max(0, Math.min(10, Math.round(recQ))) }
            : {}),
          ...(kind === 'image' && potentialAnnotations.length > 0
            ? { potentialAnnotations }
            : {}),
          referenceSpec: String(
            m.referenceSpec ??
              m.reference ??
              (kind === 'embed'
                ? `Interactive HTML simulator reinforcing ${mTitle}.`
                : `Composite visual diagram supporting ${mTitle}.`),
          ).trim(),
        };
      })
      .filter((x: EngineLessonMediaPlanItem | null): x is EngineLessonMediaPlanItem => Boolean(x));

    if (!mediaPlan.some(m => m.kind === 'image')) {
      mediaPlan.unshift({
        kind: 'image',
        title: `${partTitle} Composite Diagram`,
        gridLayout: 'landscape',
        imagePrompt: `Clean educational illustration synthesizing the core structures and processes of ${partTitle}, crisp colour-coded elements, neutral white background, no embedded text or labels, 10:7 landscape.`,
        referenceSpec: `Synthesizes all video transcripts and topic content for ${partTitle}.`,
        potentialAnnotations: [
          {
            title: `Primary Structure in ${partTitle}`,
            comment: `Explains the main structure introduced across the videos and topic notes.`,
          },
          {
            title: `Core Mechanism in ${partTitle}`,
            comment: `Highlights how the parts interact during the process taught in ${partTitle}.`,
          },
        ],
      });
    } else {
      for (const item of mediaPlan) {
        if (item.kind === 'image' && (!item.potentialAnnotations || item.potentialAnnotations.length === 0)) {
          item.potentialAnnotations = [
            {
              title: `Key Feature of ${item.title}`,
              comment: item.referenceSpec || `Core visual callout for ${item.title}.`,
            },
          ];
        }
      }
    }

    if (!mediaPlan.some(m => m.kind === 'embed')) {
      mediaPlan.push({
        kind: 'embed',
        title: `${partTitle} Interactive Simulator`,
        embedPrompt: `Build a single-file .html interactive simulator in a fluid non-scrolling 100vw x 100vh layout modeling ${partTitle} with left/bottom interactive controls, real-time visual state feedback, a Reset button, and no multi-topic tabs, note walls, or quizzes.`,
        referenceSpec: `Interactive hands-on simulation reinforcing ${partTitle}.`,
      });
    }

    const rawReadQ = Number(parsed.recommendedReadQuestionCount ?? 2);
    const recommendedReadQuestionCount = Number.isFinite(rawReadQ)
      ? Math.max(1, Math.min(10, Math.round(rawReadQ)))
      : 2;
    const rawPracticeQ = Number(parsed.recommendedPracticeQuestionCount ?? 5);
    const recommendedPracticeQuestionCount = Number.isFinite(rawPracticeQ)
      ? Math.max(1, Math.min(30, Math.round(rawPracticeQ)))
      : 5;
    const readQuestionsSummary = stripEmDashesFromBubbleProse(
      String(
        parsed.readQuestionsSummary ??
          `Assesses strictly whether learners clicked through and read each annotation callout on the Read image(s) for "${partTitle}".`,
      ).trim(),
    );
    const practiceQuestionsSummary = stripEmDashesFromBubbleProse(
      String(
        parsed.practiceQuestionsSummary ??
          `Synthesizes comprehensive mastery across all ${videoPlans.length} video transcript(s) combined with Topic "${partTitle}" content and comment.`,
      ).trim(),
    );

    const totalVideoQs = videoPlans.reduce((a, v) => a + v.recommendedQuestionCount, 0);
    const description = stripEmDashesFromBubbleProse(
      String(
        parsed.description ??
          `Comprehensive Lesson Blueprint for "${partTitle}" spanning ${videoPlans.length} transcribed video(s) (${totalVideoQs} isolated video questions), ${mediaPlan.length} composite image/simulator suggestion(s), and ${recommendedPracticeQuestionCount} end-of-lesson practice questions.`,
      ).trim(),
    );

    const syncedVideos: EngineLessonUploadedVideo[] = videoPlans.map(vp => ({
      id: vp.id,
      name: vp.name,
      sourceKind: vp.sourceKind,
      fileUrl: vp.fileUrl,
      url: vp.url,
      ...(vp.durationSeconds !== undefined ? { durationSeconds: vp.durationSeconds } : {}),
      transcript: vp.transcript,
      questionCount: vp.recommendedQuestionCount,
    }));

    return {
      id: partId,
      partId,
      partTitle,
      ...(defaults?.chapterId ? { chapterId: defaults.chapterId } : {}),
      chapterTitle,
      title: partTitle,
      subtitle: `Lesson Blueprint • ${videoPlans.length} Video${videoPlans.length === 1 ? '' : 's'} • ${totalVideoQs + recommendedPracticeQuestionCount} Suggested Questions`,
      description,
      summary: Array.isArray(parsed.summary)
        ? parsed.summary.map((s: unknown) => String(s ?? '').trim()).filter(Boolean)
        : [description],
      videoPlans,
      mediaPlan,
      recommendedReadQuestionCount,
      readQuestionsSummary,
      sampleReadQuestions: Array.isArray(parsed.sampleReadQuestions)
        ? parsed.sampleReadQuestions.map((s: unknown) => String(s ?? '').trim()).filter(Boolean)
        : [`Question verifying learner inspection of the Read image’s pinned annotations for ${partTitle}.`],
      recommendedPracticeQuestionCount,
      practiceQuestionsSummary,
      samplePracticeQuestions: Array.isArray(parsed.samplePracticeQuestions)
        ? parsed.samplePracticeQuestions.map((s: unknown) => String(s ?? '').trim()).filter(Boolean)
        : [`Comprehensive practice question synthesizing all video transcripts and topic content for ${partTitle}.`],
      contentLanguage: resolvedLang,
      ...(syncedVideos.length > 0 ? { uploadedVideos: syncedVideos } : {}),
      warnings: Array.isArray(parsed.warnings)
        ? parsed.warnings.map((w: unknown) => String(w ?? '').trim()).filter(Boolean)
        : [],
    };
  } catch {
    return null;
  }
}

export function sampleTranscriptAcrossFullDuration(
  rawTranscript: string,
  maxChars: number,
): string {
  const clean = String(rawTranscript ?? '').trim();
  if (clean.length <= maxChars) return clean;
  const windowCount = 3;
  const sepLen = 42;
  const perWindow = Math.max(400, Math.floor((maxChars - sepLen * (windowCount - 1)) / windowCount));
  const midStart = Math.max(
    perWindow,
    Math.floor(clean.length / 2 - perWindow / 2),
  );
  const endStart = Math.max(midStart + perWindow, clean.length - perWindow);
  const opening = clean.slice(0, perWindow).trim();
  const middle = clean.slice(midStart, midStart + perWindow).trim();
  const closing = clean.slice(endStart).trim();
  return [
    `[Opening segment]: ${opening}`,
    `[Middle segment]: ${middle}`,
    `[Closing segment]: ${closing}`,
  ].join('\n    ... [transcript continues] ...\n    ');
}

export function formatTopicSourceForLesson(
  status?: EngineLessonSourceStatus | null,
  options?: { maxChars?: number; compactPhase2?: boolean },
): string {
  if (!status) return 'No structured Lesson Topic source snapshot provided.';
  const maxChars = options?.maxChars ?? 48000;
  const compactPhase2 = Boolean(options?.compactPhase2);
  const videos = status.uploadedVideos ?? [];
  const headers = status.topicHeaders ?? [];
  const segments = status.segments ?? [];

  // Proportional per-pillar character budgets guarantee that long Topic Headers/Segments
  // can NEVER truncate or wipe out Video 1..N transcripts (or Topic Comments) at the bottom.
  const videoTotalBudget = Math.max(1200, Math.floor(maxChars * 0.55));
  const perVideoCharLimit = Math.max(
    600,
    Math.floor(videoTotalBudget / Math.max(1, videos.length)),
  );
  const contentTotalBudget = Math.max(600, Math.floor(maxChars * 0.28));
  const contentEntryCount = Math.max(
    1,
    headers.filter(h => Boolean(h.content?.trim())).length +
      segments.filter(s => Boolean(s.sourceContent?.trim())).length,
  );
  const perContentItemLimit = Math.max(300, Math.floor(contentTotalBudget / contentEntryCount));
  const commentTotalBudget = Math.max(400, Math.floor(maxChars * 0.17));
  const commentEntryCount = Math.max(
    1,
    headers.filter(h => Boolean(h.comment?.trim())).length +
      segments.filter(s => Boolean(s.sourceComment?.trim())).length,
  );
  const perCommentItemLimit = Math.max(250, Math.floor(commentTotalBudget / commentEntryCount));

  const lines: string[] = [];
  lines.push(`TOPIC / PART LESSON SOURCE ("${status.partTitle}"):`);

  // PILLAR 1 — Transcribed Lesson Videos (placed FIRST so transcripts can never be clipped)
  if (videos.length > 0) {
    const firstCompositeIdx = videos.length + 1;
    const lastCompositeIdx = videos.length + 4;
    if (compactPhase2) {
      lines.push(`\n[SOURCE PILLAR 1 — TRANSCRIBED LESSON VIDEO(S) (${videos.length})]:`);
    } else {
      lines.push(
        `\n[SOURCE PILLAR 1 — PRE-PHASE-1 TRANSCRIBED LESSON VIDEO(S) (${videos.length} VIDEO(S))]`,
        `  • DUAL-SCOPE TRANSCRIPT RULE:`,
        `    - For Changes 1..${videos.length} (\`Video i Questions\`): Use \`TRANSCRIPT OF VIDEO i ONLY\` in strict isolation (zero cross-video or topic-only leakage).`,
        `    - For Changes ${firstCompositeIdx}..${lastCompositeIdx} (\`Image Suggestion & Potential Annotations\`, \`Image Annotation Questions\`, \`Embed Suggestion\`, and \`Practice Question Suggestion\`): Combine ALL ${videos.length} video transcript(s) below (\`Video 1 Transcript\`..${videos.length > 1 ? `\`Video ${videos.length} Transcript\`` : '`Video 1 Transcript`'}) WITH \`[SOURCE PILLAR 2 — TOPIC CONTENT]\` AND \`[SOURCE PILLAR 3 — TOPIC COMMENT]\`!`,
      );
    }
    videos.forEach((vid, idx) => {
      const urlInfo =
        vid.sourceKind === 'url'
          ? `url: "${vid.url}", fileUrl: ""`
          : `fileUrl: "${vid.fileUrl}", url: ""`;
      lines.push(
        `\n  [Video ${idx + 1} (id: "${vid.id}", file/link identifier: "${vid.name}", ${urlInfo}${vid.durationSeconds ? `, duration: ${vid.durationSeconds}s` : ''})]:`,
        compactPhase2
          ? `    TRANSCRIPT OF VIDEO ${idx + 1} ONLY:\n    """\n    ${sampleTranscriptAcrossFullDuration(String(vid.transcript || ''), perVideoCharLimit)}\n    """`
          : `    Video ${idx + 1} Transcript — TRANSCRIPT OF VIDEO ${idx + 1} ONLY (isolated for Change ${idx + 1}; ALSO included in Composite for Changes ${firstCompositeIdx}..${lastCompositeIdx}):\n    """\n    ${sampleTranscriptAcrossFullDuration(String(vid.transcript || ''), perVideoCharLimit)}\n    """`,
      );
    });
  }

  // PILLAR 2 — Topic Content (consolidated across Topic Description, Topic Headers, and Topic Segments)
  const contentLines: string[] = [];
  if (status.partDescription?.trim()) {
    contentLines.push(`  • Topic Description: ${status.partDescription.trim().slice(0, 1200)}`);
  }
  for (const h of headers) {
    const body = String(h.content || '').trim();
    if (body) {
      contentLines.push(`  • Topic Header "${h.title}" Content: ${body.slice(0, perContentItemLimit)}`);
    } else if (h.title?.trim()) {
      contentLines.push(`  • Topic Header "${h.title.trim()}"`);
    }
  }
  for (const seg of segments) {
    const body = String(seg.sourceContent || '').trim();
    if (body) {
      contentLines.push(
        `  • Topic Segment ${seg.index} ("${seg.title}") Content: ${body.slice(0, perContentItemLimit)}`,
      );
    } else if (seg.title?.trim()) {
      contentLines.push(`  • Topic Segment ${seg.index}: "${seg.title.trim()}"`);
    }
    if (seg.sourceContentImages.length > 0) {
      contentLines.push(
        `    Available Source Content Image URLs: ${seg.sourceContentImages.join(', ')}`,
      );
    }
  }
  lines.push(`\n[SOURCE PILLAR 2 — TOPIC CONTENT ("${status.partTitle}")]`);
  if (contentLines.length > 0) {
    lines.push(...contentLines);
  } else {
    lines.push(`  • Topic Title: "${status.partTitle}" (no additional prose content stored on Topic headers/segments).`);
  }

  // PILLAR 3 — Topic Comment & Pedagogical Directives (consolidated across Topic Headers, Segments & Chapter Objectives)
  const commentLines: string[] = [];
  for (const h of headers) {
    if (h.comment?.trim()) {
      commentLines.push(
        `  • Topic Header "${h.title}" Comment / AI Directive: ${h.comment.trim().slice(0, perCommentItemLimit)}`,
      );
    }
  }
  for (const seg of segments) {
    if (seg.sourceComment?.trim()) {
      commentLines.push(
        `  • Topic Segment ${seg.index} ("${seg.title}") Comment / AI Directive: ${seg.sourceComment.trim().slice(0, perCommentItemLimit)}`,
      );
    }
  }
  if (status.chapterDescription?.trim()) {
    commentLines.push(`  • Parent Chapter Description: ${status.chapterDescription.trim().slice(0, 900)}`);
  }
  if (status.chapterObjectives?.length) {
    commentLines.push(`  • Parent Chapter Objectives: ${status.chapterObjectives.join(' | ').slice(0, 1200)}`);
  }
  lines.push(`\n[SOURCE PILLAR 3 — TOPIC COMMENT & PEDAGOGICAL DIRECTIVES ("${status.partTitle}")]`);
  if (commentLines.length > 0) {
    lines.push(...commentLines);
  } else {
    lines.push(`  • No explicit teacher comment stored on Topic "${status.partTitle}"; align pedagogy to the Topic Content and Video Transcripts above.`);
  }

  if (!compactPhase2) {
    // Explicit Composite Checklist for Changes (N+1)..(N+4)
    const nVids = Math.max(1, videos.length);
    const vidListLabel =
      videos.length > 0
        ? videos.map((v, i) => `Video ${i + 1} Transcript ("${v.name}")`).join(' + ')
        : 'Uploaded Video Transcript(s)';
    lines.push(
      `\n[COMPOSITE SOURCE BUNDLE FOR CHANGES ${nVids + 1}..${nVids + 4}]`,
      `  • Composite Inputs Required Together: ${vidListLabel} + Topic Content ("[SOURCE PILLAR 2]") + Topic Comment ("[SOURCE PILLAR 3]").`,
      `  • ZERO-DROP RELATED-MERGE vs. UNRELATED-SPLIT LAW (MANDATORY ACROSS ALL CHANGES ${nVids + 1}..${nVids + 4}):`,
      `    - NEVER discard, ignore, or drop EITHER the Video Transcript(s) (${vidListLabel}) OR the Topic Content/Comment — even if an uploaded video covers an unrelated subject/theme! The teacher intentionally included both (you may note thematic divergence in \`warnings\`, AND you MUST still represent BOTH tracks in Changes ${nVids + 1}..${nVids + 4}).`,
      `    - IF RELATED / THEMATICALLY ALIGNED: Merge ${vidListLabel} + Topic Content + Topic Comment seamlessly into unified composite items across Changes ${nVids + 1}..${nVids + 4}.`,
      `    - IF UNRELATED / THEMATICALLY DIVERGENT (Video Transcript(s) cover a different topic/domain from Topic Content, or individual videos cover unrelated themes): Emit SEPARATE, DEDICATED items for BOTH tracks across Changes ${nVids + 1}..${nVids + 4}:`,
      `      * Change ${nVids + 1} (Image Suggestions & Potential Annotations ONLY): Emit >= 2 \`"kind": "image"\` items — dedicated image suggestion(s) + \`potentialAnnotations\` for Topic Content/Comment, PLUS dedicated image suggestion(s) + \`potentialAnnotations\` for the unrelated Video Transcript composite (or per divergent video if videos also differ from each other).`,
      `      * Change ${nVids + 2} (Image Annotation Questions): Assess \`potentialAnnotations\` across ALL suggested images (both Topic image pins and Video-Transcript image pins), strictly checking whether learners went through and read each image's annotations.`,
      `      * Change ${nVids + 3} (Embed Suggestions): Emit >= 2 \`"kind": "embed"\` items — dedicated .html simulator suggestion(s) for Topic Content/Comment, PLUS dedicated .html simulator suggestion(s) for the unrelated Video Transcript composite (or per divergent video).`,
      `      * Change ${nVids + 4} (Practice Question Suggestion): Partition \`recommendedPracticeQuestionCount\` and \`samplePracticeQuestions\` across BOTH Topic Content/Comment AND ${vidListLabel} so every uploaded video transcript and the Topic are actively tested!`,
    );
  }

  return lines.join('\n');
}

export function buildLessonPhase2GenerationSpec(
  report: EngineLessonPhase1Report,
  status?: EngineLessonSourceStatus | null,
): {
  title: string;
  subtitle?: string;
  summary: string;
  summaryBullets: string[];
  stats: Array<{ label: string; value: string }>;
  breakdown: Array<{ label: string; count?: string; details: string }>;
  approach: Array<{ label: string; count?: string; details: string }>;
  refinedPrompt: string;
} {
  const contentLanguage = normalizeQuestionLanguage(
    report.contentLanguage ?? status?.contentLanguage,
  );
  const uploadedVideos: EngineLessonUploadedVideo[] =
    status?.uploadedVideos && status.uploadedVideos.length > 0
      ? status.uploadedVideos
      : report.uploadedVideos && report.uploadedVideos.length > 0
        ? report.uploadedVideos
        : report.videoPlans.map(vp => ({
            id: vp.id,
            name: vp.name,
            sourceKind: vp.sourceKind,
            fileUrl: vp.fileUrl,
            url: vp.url,
            durationSeconds: vp.durationSeconds,
            transcript: vp.transcript,
            questionCount: vp.recommendedQuestionCount,
          }));
  const uploadedImages = (
    status?.uploadedImages && status.uploadedImages.length > 0
      ? status.uploadedImages
      : report.uploadedImages ?? []
  ).filter(img => img && typeof img.fileUrl === 'string' && img.fileUrl.trim().length > 0);
  const uploadedEmbeds = (
    status?.uploadedEmbeds && status.uploadedEmbeds.length > 0
      ? status.uploadedEmbeds
      : report.uploadedEmbeds ?? []
  ).filter(emb => emb && typeof emb.fileUrl === 'string' && emb.fileUrl.trim().length > 0);

  const readQuestionsPerImage =
    typeof status?.readQuestionsPerImage === 'number'
      ? Math.max(0, Math.min(10, Math.round(status.readQuestionsPerImage)))
      : report.recommendedReadQuestionCount;
  const practiceQuestionCount =
    typeof status?.practiceQuestionCount === 'number'
      ? Math.max(0, Math.min(30, Math.round(status.practiceQuestionCount)))
      : report.recommendedPracticeQuestionCount;

  const videoDirectiveLines: string[] = [];
  let totalVideoQuestions = 0;
  uploadedVideos.forEach((vid, idx) => {
    const matchedPlan = report.videoPlans[idx];
    const qCount =
      typeof vid.questionCount === 'number'
        ? Math.max(0, Math.min(20, Math.round(vid.questionCount)))
        : matchedPlan?.recommendedQuestionCount ?? 3;
    totalVideoQuestions += qCount;
    videoDirectiveLines.push(
      `  • VIDEO ${idx + 1} (\`after.videos[${idx}]\` — AUTO-CAPTURED FROM PRE-PHASE-1):`,
      `    - Exact Media Link: \`fileUrl\`: "${vid.sourceKind === 'upload' ? vid.fileUrl : ''}" | \`url\`: "${vid.sourceKind === 'url' ? vid.url : ''}" (Identifier only: "${vid.name}" — NEVER use the raw file name or link label as \`title\`)`,
      `    - Author \`after.videos[${idx}].title\` in ${contentLanguage} (concise learner-facing title for Video ${idx + 1}) and \`after.videos[${idx}].reference\` strictly in English.`,
      `    - Set \`after.videos[${idx}].transcript\` to \`""\` in your JSON output (Aura's client reconciler deterministically locks the full verbatim transcript onto \`after.videos[${idx}].transcript\` — DO NOT waste output tokens echoing raw transcript text!).`,
      `    - MANDATORY NON-EMPTY \`after.videos[${idx}].questions\` — STRICT VIDEO ${idx + 1} TRANSCRIPT-ONLY QUESTION ISOLATION: You MUST populate \`after.videos[${idx}].questions\` with **EXACTLY ${qCount} checkpoint MCQ object(s)** (\`[{"id": "les_vq_${idx + 1}_1", "index_id": 1, "question": "...", "options": ["...", "...", "...", "..."], "correctAnswer": 0, "explanation": "..."}]\`) — NEVER leave \`after.videos[${idx}].questions\` empty (\`[]\`), and derive all ${qCount} question(s) **100% EXCLUSIVELY from Video ${idx + 1}’s transcript ONLY** (zero cross-video or topic-only leakage)!`,
      ...(matchedPlan?.sampleQuestions?.[0]
        ? [`    - Approved Video ${idx + 1} Sample Stem Direction: "${matchedPlan.sampleQuestions[0]}"`]
        : []),
      ...(matchedPlan?.transcriptSummary
        ? [`    - Video ${idx + 1} Transcript Summary: ${matchedPlan.transcriptSummary}`]
        : []),
      ...(matchedPlan?.keyConcepts?.length
        ? [`    - Video ${idx + 1} Key Concepts: ${matchedPlan.keyConcepts.join(' | ')}`]
        : []),
    );
  });

  const readAndEmbedLines: string[] = [];
  const plannedImageItems = lessonImageSuggestions(report);
  const plannedImageAnnotations = lessonImageSuggestions(report).flatMap(
    im => im.potentialAnnotations ?? [],
  );
  if (uploadedImages.length > 0) {
    readAndEmbedLines.push(
      `  • UPLOADED READ SLIDE IMAGE(S) WITH COMPOSITE \`Col N × Row N\` REFERENCE POINT MAPS (${uploadedImages.length} image(s) — MUST BE EMITTED IN \`after.read[]\`):`,
      `    - Visually inspect each attached Composite Reference-Point Map (\`Col 1–40 × Row 1–28\` for landscape, \`Col 1–28 × Row 1–40\` for portrait), match each image to its depicted subject from the Video Transcript(s) and/or Topic Content + Topic Comment below, identify 2–6 pedagogically significant features, and emit \`after.read[i].annotations\` with \`{"id", "index_id", "title", "position": "Col N × Row N", "comment"}\` in ${contentLanguage}.`,
      ...(plannedImageItems.length > 1
        ? [
            `    - Approved Phase 1 Potential Annotation Callouts by Planned Image: ${plannedImageItems
              .map(
                (im, idx) =>
                  `[Planned Image ${idx + 1}: "${im.title}"] -> ${(im.potentialAnnotations ?? [])
                    .map(a => `"${a.title}" (${a.comment})`)
                    .join(' | ')}`,
              )
              .join(' ;; ')}`,
          ]
        : plannedImageAnnotations.length > 0
        ? [
            `    - Approved Phase 1 Potential Annotation Callouts to Pin Where Visible: ${plannedImageAnnotations
              .map(a => `"${a.title}" (${a.comment})`)
              .join(' | ')}`,
          ]
        : []),
      `    - STRICT IMAGE ANNOTATION ASSESSMENT RULE FOR \`after.read[i].questions[]\`: Author \`after.read[i].title\` in ${contentLanguage} (NEVER copy the image file name!), write \`after.read[i].reference\` in English, lock \`after.read[i].fileUrl\` to the exact clean R2 URL below (\`"url": ""\`), and generate **EXACTLY ${readQuestionsPerImage} question(s)** in \`after.read[i].questions\` that **STRICTLY assess whether the student clicked through and read \`after.read[i].annotations[]\`** (every question in \`read[i].questions\` MUST test the specific features and explanations written in \`after.read[i].annotations[].title\` and \`after.read[i].annotations[].comment\`!):`,
      ...uploadedImages.map((img, idx) => {
        const dims = presentGridDimensions(img.gridLayout);
        return `      [Read Slide Image ${idx + 1} (file name identifier only): "${img.name}" | Multimodal Vision Attachment: "Composite Map #${idx + 1} (${dims.gridReference}) — ${img.name}" | Clean fileUrl: "${img.fileUrl}" | gridLayout: "${dims.layout}" | gridReference: "${dims.gridReference}" | Valid positions: Col 1–${dims.cols} × Row 1–${dims.rows} | Questions: ${readQuestionsPerImage}]`;
      }),
    );
  } else {
    readAndEmbedLines.push(
      `  • READ SLIDES (\`after.read[]\`): No Read Slide image was uploaded in Phase 2, so emit \`"read": []\` unless preserving an existing valid Read Slide URL (NEVER invent fake URLs or blank-URL placeholders).`,
    );
  }

  if (uploadedEmbeds.length > 0) {
    readAndEmbedLines.push(
      `  • UPLOADED INTERACTIVE \`.html\` SIMULATOR EMBED(S) (${uploadedEmbeds.length} embed(s) — MUST BE EMITTED IN \`after.embed[]\`):`,
      `    - Include every uploaded \`.html\` simulator below in \`after.embed[]\` with a concise learner-facing \`"title"\` in ${contentLanguage} (NEVER copy the \`.html\` file name!), an English pedagogical \`"reference"\` sentence, the exact clean R2 \`"fileUrl"\` below, and \`"url": ""\`:`,
      ...uploadedEmbeds.map(
        (emb, idx) =>
          `      [Lesson Embed ${idx + 1} (Uploaded HTML Simulator, file name identifier only): "${emb.name}" | Clean fileUrl: "${emb.fileUrl}" | url: ""${emb.htmlExcerpt ? ` | Simulator Content Excerpt: "${emb.htmlExcerpt}"` : ''}]`,
      ),
    );
  } else {
    readAndEmbedLines.push(
      `  • INTERACTIVE EMBEDS (\`after.embed[]\`): No \`.html\` simulator file was uploaded in Phase 2, so emit \`"embed": []\` unless preserving an existing valid embed URL (NEVER invent fake URLs or blank-URL placeholders).`,
    );
  }

  const topicSourceBlock = formatTopicSourceForLesson(
    {
      ...(status ?? {
        partId: report.partId,
        partTitle: report.partTitle,
        segments: [],
        hasExistingLesson: false,
        hasPhase1Report: true,
        phase1Completed: true,
      }),
      uploadedVideos,
    },
    // Sized strictly to fit inside `engine-generate`'s 24k total prompt limit (`~15.1k` dynamic body budget)
    // so multi-video transcripts, Topic Content, Topic Comment, and Breakdown NEVER get sliced off!
    { maxChars: 10500, compactPhase2: true },
  );

  const refinedPrompt = [
    `APPROVED PHASE 1 LESSON BLUEPRINT FOR PHASE 2 GENERATION:`,
    `- Topic (Part): "${report.partTitle}" [Aura_Lessons.id: ${report.partId}]`,
    `- Canonical Root Keys Required in \`after\`: \`"videos"\`, \`"read"\`, \`"embed"\`, \`"practiceQuestions"\` (NEVER output \`"embeds"\`, \`"readSections"\`, or \`"type"\` on MCQs!).`,
    `- Pre-Phase-1 Auto-Captured Videos (\`after.videos[]\`): **${uploadedVideos.length} video(s)** totaling **${totalVideoQuestions} isolated per-video question(s)**`,
    ...videoDirectiveLines,
    ...readAndEmbedLines,
    `- Overall End-of-Lesson Practice Questions (\`after.practiceQuestions[]\`): **EXACTLY ${practiceQuestionCount} question(s)** covering BOTH ALL ${uploadedVideos.length} video transcript(s) AND the Topic’s content & comment (merge seamlessly when aligned; when video transcripts and Topic content cover divergent/unrelated themes, partition \`after.practiceQuestions[]\` proportionally across BOTH the Topic content/comment AND every video transcript — NEVER omit either track!).`,
    `  • CRITICAL LESSON MCQ SCHEMA RULE: Do NOT include a \`"type"\` field on any MCQ in \`videos[].questions\`, \`read[].questions\`, or \`practiceQuestions\` (each question has ONLY \`"id"\`, \`"index_id"\`, \`"question"\`, \`"options"\`, \`"correctAnswer"\`, and English \`"explanation"\`).`,
    formatLessonLanguageDirective(contentLanguage),
    '',
    topicSourceBlock,
  ].join('\n');

  const totalReadQuestions = uploadedImages.length * readQuestionsPerImage;
  const totalAllQuestions = totalVideoQuestions + totalReadQuestions + practiceQuestionCount;

  return {
    title: 'Phase 2: Lesson Generation',
    subtitle: report.partTitle,
    summary: `This proposal will generate the complete interactive Lesson for "${report.partTitle}" from your approved Phase 1 blueprint and uploaded multimedia.`,
    summaryBullets: [
      `Generates ${totalVideoQuestions} per-video checkpoint question(s) isolated strictly to each video's own transcript.`,
      uploadedImages.length > 0 || uploadedEmbeds.length > 0
        ? `Integrates ${uploadedImages.length} Col × Row annotated Read image(s) and ${uploadedEmbeds.length} interactive HTML simulator embed(s).`
        : 'Preserves clean Lesson media arrays with your auto-captured pre-Phase-1 video(s).',
      `Synthesizes ${practiceQuestionCount} overall practice question(s) across all video transcripts and topic content.`,
      `Applies ${contentLanguage} to learner-facing titles, pins, and question stems with English explanations.`,
    ],
    stats: [
      { label: 'Videos', value: String(uploadedVideos.length) },
      { label: 'Read / Embed', value: `${uploadedImages.length} / ${uploadedEmbeds.length}` },
      { label: 'Total Qs', value: String(totalAllQuestions) },
      { label: 'Language', value: contentLanguage },
    ],
    breakdown: [
      ...uploadedVideos.map((vid, idx) => {
        const qCount =
          typeof vid.questionCount === 'number'
            ? vid.questionCount
            : report.videoPlans[idx]?.recommendedQuestionCount ?? 3;
        return {
          label: `Video ${idx + 1}: ${report.videoPlans[idx]?.title || vid.name}`,
          count: `${qCount} Question${qCount === 1 ? '' : 's'}`,
          details: `Auto-captured link & transcript; generates ${qCount} checkpoint question(s) exclusively from Video ${idx + 1}'s audio transcript.`,
        };
      }),
      ...(uploadedImages.length > 0
        ? [
            {
              label: 'Annotated Read Slide Image(s)',
              count: `${uploadedImages.length} Image${uploadedImages.length === 1 ? '' : 's'}`,
              details: uploadedImages
                .map(img => {
                  const dims = presentGridDimensions(img.gridLayout);
                  return `${img.name} (${dims.layout}, ${dims.gridReference}): Col N × Row N annotations + ${readQuestionsPerImage} read question(s)`;
                })
                .join('\n'),
            },
          ]
        : []),
      ...(uploadedEmbeds.length > 0
        ? [
            {
              label: 'Interactive Lesson Embed(s)',
              count: `${uploadedEmbeds.length} Embed${uploadedEmbeds.length === 1 ? '' : 's'}`,
              details: uploadedEmbeds
                .map(emb => `${emb.name} (Uploaded self-contained .html simulator)`)
                .join('\n'),
            },
          ]
        : []),
      ...(practiceQuestionCount > 0
        ? [
            {
              label: 'End-of-Lesson Practice Questions',
              count: `${practiceQuestionCount} Question${practiceQuestionCount === 1 ? '' : 's'}`,
              details: `Synthesized across all ${uploadedVideos.length} video transcript(s) and Topic "${report.partTitle}" content & comment.`,
            },
          ]
        : []),
    ],
    approach: [
      {
        label: 'Strict Transcript Isolation & Composite Synthesis',
        count: `${uploadedVideos.length} Video Transcripts`,
        details: [
          'Derive each videos[i].questions[] strictly and exclusively from videos[i].transcript',
          'Synthesize Read Slide annotations/questions and practiceQuestions[] across video transcripts and topic source',
        ].join('\n'),
      },
      {
        label: 'Canonical Lesson Schema & Clean R2 Media',
        count: '4 Canonical Lists',
        details: [
          'Emit exact root keys: videos, read, embed, practiceQuestions',
          'Lock auto-captured video URLs/transcripts, Col × Row pin bounds, and clean R2 fileUrls',
        ].join('\n'),
      },
    ],
    refinedPrompt,
  };
}
