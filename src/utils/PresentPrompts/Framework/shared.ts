import { z } from 'zod';
import type {
  EnginePresentSegmentSourceItem,
  EnginePresentSourceStatus,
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
  type EngineAssessmentQuestionSample,
} from '../../questionLanguages';
import {
  presentGridDimensions,
  type EnginePresentUploadedEmbed,
  type EnginePresentUploadedImage,
  type EnginePresentUploadedVideo,
} from '../../presentImageGridComposite';
import {
  normalizeStructuredChatItem,
  type StructuredAssessmentChatItem,
  type StructuredAssessmentChatView,
} from '../../AssessmentPrompts/Framework/shared';

export { STRICT_MESSAGE_BUBBLE_SYNTAX_RULE };

export type PresentSurgicalTargetKind =
  | 'note'
  | 'image_annotation'
  | 'video'
  | 'embed'
  | 'practice_question';

export interface EnginePresentSlideBeat {
  slideNumber: number;
  title: string;
  bulletSummary: string[];
  visualCue?: string;
}

export interface EnginePresentMediaPlanItem {
  kind: 'image' | 'video' | 'embed';
  title: string;
  sourceUrl?: string;
  gridLayout?: 'landscape' | 'portrait';
  /**
   * Image suggestions only: a self-contained description of how the image should look, written
   * as a prompt the teacher can paste into an image tool. Pins are added in Phase 2 from the
   * uploaded image's reference map, so Phase 1 never plans coordinates.
   */
  imagePrompt?: string;
  /**
   * Embed suggestions only: a self-contained specification for a single-file `.html` interactive
   * simulator tailored strictly to this segment's content, written as a build prompt the teacher
   * can paste into an AI coding tool before uploading the resulting `.html` file in Phase 2.
   */
  embedPrompt?: string;
  /** Teaching purpose of the visual or simulator (what learners should notice or discover). */
  referenceSpec: string;
}

/** The Phase 1 report's image suggestions for one segment (videos and embeds excluded). */
export function presentImageSuggestions(
  segment?: Pick<EnginePresentPhase1SegmentReport, 'mediaPlan'> | null,
): EnginePresentMediaPlanItem[] {
  return (segment?.mediaPlan ?? []).filter(item => item?.kind === 'image');
}

/** The Phase 1 report's interactive HTML embed suggestions for one segment (images and videos excluded). */
export function presentEmbedSuggestions(
  segment?: Pick<EnginePresentPhase1SegmentReport, 'mediaPlan'> | null,
): EnginePresentMediaPlanItem[] {
  return (segment?.mediaPlan ?? []).filter(item => item?.kind === 'embed');
}

/**
 * Plain-text copy of a segment's image suggestions: title, orientation (matching the 40 × 28 or
 * 28 × 40 reference grid), the image prompt, and its teaching purpose.
 */
export function formatPresentImageSuggestionsForCopy(
  segment?: Pick<EnginePresentPhase1SegmentReport, 'mediaPlan' | 'title'> | null,
): string {
  const images = presentImageSuggestions(segment);
  if (images.length === 0) return '';
  const lines = [`Image suggestions for "${segment?.title || 'this segment'}"`];
  images.forEach((image, index) => {
    const orientation =
      image.gridLayout === 'portrait' ? 'Portrait, 7:10 aspect ratio' : 'Landscape, 10:7 aspect ratio';
    const prompt = (image.imagePrompt || image.referenceSpec || '').trim();
    lines.push('', `${index + 1}. ${image.title} (${orientation})`, `Prompt: ${prompt}`);
    if (image.imagePrompt && image.referenceSpec?.trim()) {
      lines.push(`Purpose: ${image.referenceSpec.trim()}`);
    }
    if (image.sourceUrl) lines.push(`Source image: ${image.sourceUrl}`);
  });
  return lines.join('\n');
}

/**
 * Plain-text copy of a segment's interactive HTML simulator embed suggestions: title, format,
 * the self-contained `.html` simulator build prompt, and its teaching purpose.
 */
export function formatPresentEmbedSuggestionsForCopy(
  segment?: Pick<EnginePresentPhase1SegmentReport, 'mediaPlan' | 'title'> | null,
): string {
  const embeds = presentEmbedSuggestions(segment);
  if (embeds.length === 0) return '';
  const lines = [`Embed simulator suggestions for "${segment?.title || 'this segment'}"`];
  embeds.forEach((embed, index) => {
    const prompt = (embed.embedPrompt || embed.referenceSpec || '').trim();
    lines.push(
      '',
      `${index + 1}. ${embed.title} (Self-contained .html interactive simulator)`,
      `Prompt: ${prompt}`,
    );
    if (embed.embedPrompt && embed.referenceSpec?.trim()) {
      lines.push(`Purpose: ${embed.referenceSpec.trim()}`);
    }
    if (embed.sourceUrl) lines.push(`Source embed: ${embed.sourceUrl}`);
  });
  return lines.join('\n');
}

export interface EnginePresentPhase1SegmentReport {
  id: string;
  segmentOrder: number;
  partId?: string;
  partTitle: string;
  chapterId?: string;
  chapterTitle: string;
  title: string;
  subtitle?: string;
  description: string;
  summary: string[];
  sections: Array<{ title: string; items?: string[] }>;
  slideBeats: EnginePresentSlideBeat[];
  mediaPlan: EnginePresentMediaPlanItem[];
  recommendedCheckpointCount: number;
  sampleCheckpoints: string[];
  contentLanguage?: string;
  presentationSamples?: EngineAssessmentQuestionSample[];
  uploadedImages?: EnginePresentUploadedImage[];
  uploadedVideos?: EnginePresentUploadedVideo[];
  uploadedEmbeds?: EnginePresentUploadedEmbed[];
  warnings: string[];
}

export interface PresentPhase1PromptContext {
  targetSnapshot?: EngineTargetSnapshot;
  userPrompt?: string;
  checkpointQuestionCount?: number | null;
  contentLanguage?: string;
  presentationSamples?: EngineAssessmentQuestionSample[];
  focusedSegmentId?: string | null;
  focusedSegmentTitle?: string | null;
  existingSegments?: EnginePresentPhase1SegmentReport[];
}

export interface PresentPhase2PromptContext {
  targetSnapshot?: EngineTargetSnapshot;
  userPrompt?: string;
  approvedSegment?: EnginePresentPhase1SegmentReport | null;
  hasPendingPhase2Proposal?: boolean;
}

export interface PresentSurgicalPromptContext {
  targetSnapshot?: EngineTargetSnapshot;
  userPrompt?: string;
  targetKind?: PresentSurgicalTargetKind;
}

export const PRESENT_ENGLISH_TITLES_AND_REPORTS_RULE = [
  'STRICT ENGLISH / WEBAPP-LANGUAGE LOCK FOR STORYBOARD REPORTS, BUBBLES & EXPLANATIONS:',
  '- Write EVERY Storyboard `description`, `summary`, `warnings`, `slideBeats[].title` / `notes[].title` (unless `Same as Content` matches non-English Outline source headings), `mediaPlan[].title`, `mediaPlan[].imagePrompt`, `mediaPlan[].embedPrompt`, `mediaPlan[].referenceSpec`, and `<aura_message_bubble>` field **strictly in English** (the webapp interface language).',
  '- Keep `segment.title` faithful to the Outline segment title (Outline owns segment titles).',
  '- The selected Presentation / Slide Language applies **EXCLUSIVELY** to `slideBeats[].bulletSummary` / `notes[].points` (slide teaching bullet points), AI-authored media titles (`images[].title`, `videos[].title`, `embeds[].title`), `images[].annotations[].title` + `images[].annotations[].comment` (learner-facing image pin titles and comments), and `practiceQuestions` stems + `options` (and Phase 1 `sampleCheckpoints`); EVERY `practiceQuestions[].explanation` and `images[].reference` / `videos[].reference` / `embeds[].reference` MUST ALWAYS be written strictly in **English**!',
].join('\n');

const WORD_TO_INT: Record<string, number> = {
  zero: 0,
  none: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

function parseCheckpointToken(raw?: string | null): number | null {
  const cleaned = String(raw ?? '').trim().toLowerCase();
  if (!cleaned) return null;
  if (/^\d+$/.test(cleaned)) {
    const n = Number(cleaned);
    return Number.isInteger(n) && n >= 0 && n <= 20 ? n : null;
  }
  return typeof WORD_TO_INT[cleaned] === 'number' ? WORD_TO_INT[cleaned] : null;
}

/**
 * Extracts an explicit checkpoint question count per segment (`0..20`) from user text,
 * ignoring structural numbers like "Segment 1", "Part 2", "Chapter 1", "Phase 1", or "Col 20 × Row 14".
 */
export function extractPresentCheckpointCountFromText(rawText: string): number | null {
  const original = String(rawText ?? '').trim();
  if (!original) return null;

  if (/\b(?:no\s+(?:checkpoint|practice)\s+questions?|slides?\s+only|without\s+(?:checkpoint\s+)?questions?)\b/i.test(original)) {
    return 0;
  }

  const scrubbed = original
    .replace(/\bcol\s*\d+\s*[×x]\s*row\s*\d+\b/gi, ' ')
    .replace(
      /\b(?:chapters?|ch\.?|units?|topics?|parts?|segments?|slides?|notes?|images?|videos?|embeds?|phases?|pages?|grades?|class(?:es)?|steps?)\s*#?\d+(?:\.\d+)*/gi,
      ' ',
    )
    .replace(/\b(?:\d+|two|three|four)[-\s]+options?\b/gi, ' ')
    .replace(/\bq\d+\b/gi, ' ');

  const tok = '(?:\\d{1,2}|zero|none|one|two|three|four|five|six|seven|eight|nine|ten)';
  const explicitRe = new RegExp(
    `\\b(${tok})\\s+(?:(?:checkpoint|in-segment|practice|micro-check|check)\\s+)*(?:questions?|checkpoints?|items?|mcqs?)\\b`,
    'i',
  );
  const m1 = scrubbed.match(explicitRe);
  if (m1) {
    const n = parseCheckpointToken(m1[1]);
    if (n !== null) return n;
  }

  const verbRe = new RegExp(
    `\\b(?:with|set|include|use|add|generate)\\s+(${tok})\\b`,
    'i',
  );
  const m2 = scrubbed.match(verbRe);
  if (m2) {
    const n = parseCheckpointToken(m2[1]);
    if (n !== null) return n;
  }

  const bareRe = new RegExp(`^\\s*(${tok})\\s*[.!]?\\s*$`, 'i');
  const m3 = scrubbed.match(bareRe);
  if (m3) {
    const n = parseCheckpointToken(m3[1]);
    if (n !== null) return n;
  }

  return null;
}

export function resolveRequestedPresentCheckpointCount(
  currentUserPrompt: string,
  priorPendingUserTexts?: ReadonlyArray<string>,
): number | null {
  const direct = extractPresentCheckpointCountFromText(currentUserPrompt);
  if (direct !== null) return direct;
  if (Array.isArray(priorPendingUserTexts)) {
    for (let i = priorPendingUserTexts.length - 1; i >= 0; i--) {
      const found = extractPresentCheckpointCountFromText(priorPendingUserTexts[i]);
      if (found !== null) return found;
    }
  }
  return null;
}

export function formatPresentLanguageDirective(language?: string | null): string {
  const normalized = normalizeQuestionLanguage(language);
  const webappLanguage = resolveWebappLanguage();
  if (normalized === SAME_AS_CONTENT_LANGUAGE) {
    return [
      `STRICT PRESENT LANGUAGE RULE (\`Same as Content\`):`,
      `  • Write Phase 1 \`slideBeats[].bulletSummary\`, Phase 2 slide \`notes[].points\`, Phase 2 AI-authored media titles (\`images[].title\`, \`videos[].title\`, \`embeds[].title\`), Phase 2 \`images[].annotations[].title\` + \`images[].annotations[].comment\`, and \`practiceQuestions\` stems + \`options\` (and Phase 1 \`sampleCheckpoints\`) in the exact instructional language of \`segment.source.content\`.`,
      `  • Write ALL \`practiceQuestions[].explanation\` fields, ALL \`mediaPlan\` / \`reference\` descriptions (\`images[].reference\`, \`videos[].reference\`, \`embeds[].reference\`), ALL Storyboard report fields, ALL \`proposal\` fields, and ALL \`<aura_message_bubble>\` fields **strictly in ${webappLanguage}**.`,
    ].join('\n');
  }
  return [
    `STRICT PRESENT LANGUAGE MANDATE (\`${normalized}\` — SLIDE POINTS, IMAGE ANNOTATIONS & QUESTION STEMS/OPTIONS):`,
    `  • Write Phase 1 \`slideBeats[].bulletSummary\`, Phase 2 slide \`notes[].points\`, Phase 2 AI-authored media titles (\`images[].title\`, \`videos[].title\`, \`embeds[].title\`), Phase 2 \`images[].annotations[].title\` + \`images[].annotations[].comment\`, and \`practiceQuestions\` stems + \`options\` (and Phase 1 \`sampleCheckpoints\`) strictly in **${normalized}** (preserving quoted target-language vocabulary where tested).`,
    `  • Write ALL \`practiceQuestions[].explanation\` fields, ALL \`images[].reference\` / \`videos[].reference\` / \`embeds[].reference\` fields, ALL Storyboard report titles & descriptions, ALL \`proposal\` fields, and ALL \`<aura_message_bubble>\` fields **strictly in ${webappLanguage}** — NEVER let \`${normalized}\` affect reports, bubbles, or \`"explanation"\`!`,
  ].join('\n');
}

export function formatPresentSamplesDirective(
  samples?: ReadonlyArray<EngineAssessmentQuestionSample> | null,
): string {
  const valid = (samples ?? []).filter(s => s && String(s.excerpt ?? '').trim().length > 0);
  if (valid.length === 0) return '';
  return [
    'STRICT TEACHER PRESENTATION / SLIDE SAMPLE MANDATE (HIGHEST STYLE & FORMAT PRIORITY):',
    '- Mirror the teacher’s uploaded sample slide bullet density, visual pacing, tone, and checkpoint question framing strictly across all Phase 1 slideBeats/sampleCheckpoints and all Phase 2 generated `notes` and `practiceQuestions`:',
    ...valid.map(
      (s, idx) =>
        `  [Teacher Presentation Sample ${idx + 1}: "${s.name}"]\n${String(s.excerpt).trim().slice(0, 6000)}`,
    ),
  ].join('\n');
}

export function buildDeterministicMissingPresentSetupMessage(
  partTitle?: string | null,
  segmentTitles?: ReadonlyArray<string>,
): string {
  const cleanPart = partTitle?.trim() || 'Selected Topic';
  const cleanSegs = (segmentTitles ?? []).map(s => s.trim()).filter(Boolean);
  const segLines =
    cleanSegs.length >= 2
      ? [
          `- **Segments in Scope (${cleanSegs.length})**`,
          ...cleanSegs.map((t, i) => `  - Segment ${i + 1}: ${t}`),
        ]
      : cleanSegs.length === 1
        ? [`- **Segments in Scope (1)**: Segment 1: ${cleanSegs[0]}`]
        : [];
  return [
    `### Phase 1: Required Presentation Setup`,
    `#### ${cleanPart}`,
    '',
    `Before building the Phase 1 Segment Presentation Storyboards for **"${cleanPart}"**, please confirm **how many checkpoint questions per segment** you would like to include and the **slide & annotation language**.`,
    '',
    ...segLines,
    `- **Checkpoint Questions per Segment**: Choose \`0\` (slides only) or \`2–4\` in-segment micro-check questions per segment.`,
    `- **Slide & Annotation Language**: Defaults to **Same as Content**, or select **English**, **French**, **Spanish**, etc. (applies to slide bullet points, image annotation pins, and question stems/options; reports and explanations remain in ${resolveWebappLanguage()}).`,
    '',
    `Configure your presentation setup in the active card below to generate the Phase 1 Segment Storyboards.`,
  ].join('\n');
}

const AURA_PRESENT_PHASE1_TAG_RE =
  /<aura_?present_?phase1_?segments\b[^>]*>\s*([\s\S]*?)\s*(?:<\/aura_?present_?phase1_?segments\s*>|(?=<aura_?(?:action|message_?bubble|lookup)\b)|$)/i;

export function stripPresentPhaseTags(rawText: string): string {
  return String(rawText ?? '')
    .replace(
      /```(?:json)?\s*<aura_?present_?phase1_?segments\b[^>]*>[\s\S]*?(?:<\/aura_?present_?phase1_?segments\s*>\s*```|```|$)/gi,
      '',
    )
    .replace(
      /<aura_?present_?phase1_?segments\b[^>]*>[\s\S]*?(?:<\/aura_?present_?phase1_?segments\s*>|$)/gi,
      '',
    )
    .trim();
}

export const PresentMessageBubbleSchema = z.object({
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

export function formatPresentBubbleToMarkdown(
  bubble: z.infer<typeof PresentMessageBubbleSchema>,
  segments?: ReadonlyArray<EnginePresentPhase1SegmentReport> | null,
): string {
  const fallbackPart = segments && segments.length > 0 ? segments[0].partTitle : undefined;
  const splitHdr = splitBubbleHeadingAndSubtitle(bubble.heading, bubble.subtitle || fallbackPart);
  const lines: string[] = [
    ...(splitHdr.subtitle
      ? [`### ${splitHdr.heading}`, `#### ${splitHdr.subtitle}`]
      : [`### ${splitHdr.heading}`]),
    '',
    stripEmDashesFromBubbleProse(bubble.overview),
  ];
  if (segments && segments.length > 0 && bubble.mode !== 'feedback_chat' && bubble.mode !== 'clarify_setup') {
    lines.push('');
    segments.forEach((seg, idx) => {
      lines.push(
        `${idx + 1}. **Segment ${seg.segmentOrder || idx + 1}: ${seg.title}** (*${seg.slideBeats.length} slide${seg.slideBeats.length === 1 ? '' : 's'}, ${seg.recommendedCheckpointCount} checkpoint question${seg.recommendedCheckpointCount === 1 ? '' : 's'}*)`,
      );
      seg.slideBeats.forEach(b => {
        lines.push(`   - Slide ${b.slideNumber}: ${stripEmDashesFromBubbleProse(b.title)}`);
      });
      seg.mediaPlan.forEach(m => {
        lines.push(
          `   - ${
            m.kind === 'image'
              ? 'Suggested image'
              : m.kind === 'embed'
                ? 'Suggested embed'
                : `Visual (${m.kind})`
          }: ${stripEmDashesFromBubbleProse(m.title)}`,
        );
      });
    });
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
        lines.push(
          cleanSum ? `- **${cleanLbl}**: ${cleanSum}` : `- **${cleanLbl}**`,
        );
      }
    }
  }
  if (bubble.nextActionPrompt?.trim()) {
    lines.push('', stripEmDashesFromBubbleProse(bubble.nextActionPrompt));
  }
  return lines.join('\n');
}

export function formatDeterministicPresentPhase1Bubble(
  segments: ReadonlyArray<EnginePresentPhase1SegmentReport>,
  mode: 'input_empty' | 'input_existing' | 'feedback_edit' = 'input_empty',
): string {
  if (!segments?.length) {
    return '### Phase 1: Segment Presentation Storyboards\n\nInspect the segment storyboards below.';
  }
  const partLabel = segments[0].partTitle || 'Selected Topic';
  const totalSlides = segments.reduce((a, s) => a + s.slideBeats.length, 0);
  const totalCheckpoints = segments.reduce((a, s) => a + s.recommendedCheckpointCount, 0);
  const heading =
    mode === 'feedback_edit'
      ? 'Phase 1: Updated Present Storyboards'
      : mode === 'input_existing'
        ? 'Phase 1: Present Deck Audit & Storyboards'
        : 'Phase 1: Present Storyboards';
  const overview =
    mode === 'feedback_edit'
      ? `Updated the Phase 1 **Present** storyboards across **${segments.length} Segment${segments.length === 1 ? '' : 's'}** (**${totalSlides} planned slides** and **${totalCheckpoints} checkpoint questions**).`
      : `Designed **${segments.length} Segment Presentation Storyboard${segments.length === 1 ? '' : 's'}** for **"${partLabel}"** totaling **${totalSlides} teaching slides** and **${totalCheckpoints} suggested checkpoint question${totalCheckpoints === 1 ? '' : 's'}**.`;
  return formatPresentBubbleToMarkdown(
    {
      phase: 1,
      mode,
      status: mode === 'feedback_edit' ? 'updated_in_place' : 'awaiting_review',
      heading,
      subtitle: partLabel,
      overview,
      highlights: [],
      surgicalHighlights: [],
      nextActionPrompt:
        'Click any **Segment Storyboard Card** below to inspect its slide sequence, visual/annotation pins, and sample checkpoints in Review Mode, or click **Approve** to generate its presentation in Phase 2.',
    },
    segments,
  );
}

export function parsePresentMessageBubble(
  rawText: string,
  segments?: ReadonlyArray<EnginePresentPhase1SegmentReport> | null,
): { bubble: z.infer<typeof PresentMessageBubbleSchema> | null; markdown: string | null } {
  const extracted = extractAuraMessageBubbleEnvelope(String(rawText ?? ''));
  if (extracted.inner || extracted.parsedJson) {
    try {
      const parsed =
        extracted.parsedJson ??
        JSON.parse(sanitizeJsonStringWithInnerQuoteRepair(extracted.inner));
      const validated = PresentMessageBubbleSchema.safeParse(parsed);
      if (validated.success) {
        return {
          bubble: validated.data,
          markdown: formatPresentBubbleToMarkdown(validated.data, segments),
        };
      }
      const recovered = recoverBubblePayloadFromMalformedJson(extracted.inner);
      if (recovered) {
        const fb: z.infer<typeof PresentMessageBubbleSchema> = {
          phase: 1 as const,
          mode: 'input_empty',
          status: 'awaiting_review' as const,
          heading: String(recovered.heading || 'Phase 1: Segment Presentation Storyboards'),
          subtitle: typeof recovered.subtitle === 'string' ? recovered.subtitle : '',
          overview: String(recovered.overview || 'Inspect the segment storyboards below.'),
          highlights: Array.isArray(recovered.highlights) ? recovered.highlights : [],
          surgicalHighlights: [],
          nextActionPrompt: typeof recovered.nextActionPrompt === 'string' ? recovered.nextActionPrompt : '',
        };
        return {
          bubble: fb,
          markdown: formatPresentBubbleToMarkdown(fb, segments),
        };
      }
    } catch {
      // Fall through
    }
  }
  if (segments && segments.length > 0) {
    return {
      bubble: null,
      markdown: formatDeterministicPresentPhase1Bubble(segments),
    };
  }
  return { bubble: null, markdown: null };
}

export function buildStructuredPresentChatView(
  rawText: string,
  segments?: ReadonlyArray<EnginePresentPhase1SegmentReport> | null,
): StructuredAssessmentChatView | null {
  const text = String(rawText ?? '').trim();
  if (segments && segments.length > 0) {
    const totalSlides = segments.reduce((a, s) => a + s.slideBeats.length, 0);
    const totalQs = segments.reduce((a, s) => a + s.recommendedCheckpointCount, 0);
    const totalMedia = segments.reduce((a, s) => a + s.mediaPlan.length, 0);
    const langLabel = normalizeQuestionLanguage(segments[0].contentLanguage);
    const lines = text.split('\n');
    const headingLine = lines.find(l => /^#{1,3}\s+/.test(l.trim()));
    const subtitleLine = lines.find(l => /^####\s+/.test(l.trim()));
    const isUpdated = /\bupdated\b/i.test(headingLine || '');
    const rawHeading = headingLine
      ? headingLine.trim().replace(/^#+\s*/, '')
      : 'Phase 1: Present Storyboards';
    const splitHdr = splitBubbleHeadingAndSubtitle(
      rawHeading,
      subtitleLine ? subtitleLine.trim().replace(/^#+\s*/, '') : segments[0].partTitle,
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
    return {
      heading: splitHdr.heading,
      ...(splitHdr.subtitle ? { subtitle: splitHdr.subtitle } : {}),
      badge: isUpdated ? 'Present · Updated' : 'Present · Phase 1',
      overview:
        stripEmDashesFromBubbleProse(paragraphs[0] || '') ||
        `Designed **${segments.length} Segment Storyboard(s)** totaling **${totalSlides} teaching slides** and **${totalQs} checkpoint questions**.`,
      summary: [
        'Sequences classroom teaching slides across each micro-objective segment.',
        'Suggests segment images and interactive HTML simulator embeds with ready-to-use prompts, plus checkpoint questions.',
        `Applies ${langLabel} to slide points and image pins while keeping explanations in English.`,
      ],
      stats: [
        { label: 'Segments', value: String(segments.length) },
        { label: 'Total Slides', value: String(totalSlides) },
        { label: 'Checkpoints', value: String(totalQs) },
        { label: 'Language', value: langLabel },
        ...(totalMedia > 0 ? [{ label: 'Suggested Visuals', value: String(totalMedia) }] : []),
      ],
      sectionLabel: 'Segment Presentation Storyboards',
      sectionCountLabel: `${segments.length} Segment${segments.length === 1 ? '' : 's'}, ${totalSlides} Slides (${langLabel})`,
      items: segments.map((seg, idx) => {
        const bullets: string[] = [];
        seg.slideBeats.forEach(b => {
          bullets.push(`Slide ${b.slideNumber}: ${stripEmDashesFromBubbleProse(b.title)}`);
        });
        seg.mediaPlan.forEach(m => {
          bullets.push(
            `${m.kind === 'image' ? 'Suggested image' : `Visual (${m.kind})`}: ${stripEmDashesFromBubbleProse(m.title)}`,
          );
        });
        return normalizeStructuredChatItem({
          label: `Segment ${seg.segmentOrder || idx + 1}: ${seg.title}`,
          sublabel: `${seg.slideBeats.length} Slides, ${seg.recommendedCheckpointCount} Suggested Checkpoints`,
          bullets,
        });
      }),
      nextActionPrompt:
        paragraphs.length > 1
          ? stripEmDashesFromBubbleProse(paragraphs[paragraphs.length - 1])
          : 'Click any Segment Storyboard Card below to inspect its slides, image suggestions, and checkpoints in Review Mode, or click Approve to generate it in Phase 2.',
    };
  }

  if (
    !/^###\s+(?:Phase\s*[12]\s*:\s*(?:Required Presentation Setup|Checkpoint Count|Segment Multimedia|(?:Updated\s+)?Present\b)|Present\s+(?:Phase\s*[12]|Diagnostic|Surgical)\b)/im.test(
      text,
    )
  ) {
    return null;
  }

  const lines = text.split(/\r?\n/);
  let heading = '';
  let explicitSubtitle = '';
  const paragraphs: string[] = [];
  const items: StructuredAssessmentChatItem[] = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || /^---+$/.test(trimmed)) continue;
    const h4Sub = trimmed.match(/^####\s+(.+)$/);
    if (h4Sub && heading && !explicitSubtitle && paragraphs.length === 0 && items.length === 0) {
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
    if (subBullet && items.length > 0) {
      const prev = items[items.length - 1];
      prev.bullets = [...(prev.bullets ?? []), subBullet[1].trim()];
      continue;
    }
    const topItem = trimmed.match(/^(?:\d+[.)]|[-*•])\s+(.+)$/);
    if (topItem) {
      const body = topItem[1].trim();
      const splitBold = body.match(/^\*\*([^*]+)\*\*\s*(?:—|–|-|:)\s*(.+)$/);
      if (splitBold) {
        items.push({ label: splitBold[1].trim(), detail: splitBold[2].trim() });
      } else {
        items.push({ label: body.replace(/^\*\*|\*\*$/g, '').trim() });
      }
      continue;
    }
    paragraphs.push(trimmed);
  }
  if (!heading || !paragraphs[0]) return null;
  const splitHdr = splitBubbleHeadingAndSubtitle(heading, explicitSubtitle);
  const isSetup = /Required Presentation Setup/i.test(heading);
  const isSegCount = /^Phase\s*2\s*:\s*(?:Checkpoint Count|Segment Multimedia)/i.test(heading);
  const isSurgical = /Surgical/i.test(heading);
  const normalizedItems = items.map(normalizeStructuredChatItem);
  return {
    heading: splitHdr.heading,
    ...(splitHdr.subtitle ? { subtitle: splitHdr.subtitle } : {}),
    badge: isSetup
      ? 'Present · Input Needed'
      : isSegCount
        ? 'Present · Phase 2 Setup'
        : isSurgical
          ? 'Present · Surgical'
          : 'Present · Consultation',
    overview: stripEmDashesFromBubbleProse(paragraphs[0]),
    ...(normalizedItems.length > 0
      ? {
          sectionLabel: isSetup
            ? 'Topic Segments & Setup'
            : isSegCount
              ? 'Approved Segment Storyboard'
              : isSurgical
                ? 'Surgical Scope'
                : 'Presentation Highlights',
          sectionCountLabel: `${normalizedItems.length} Item${normalizedItems.length === 1 ? '' : 's'}`,
        }
      : {}),
    items: normalizedItems,
    ...(paragraphs.length > 1
      ? { nextActionPrompt: stripEmDashesFromBubbleProse(paragraphs[paragraphs.length - 1]) }
      : {}),
  };
}

export function adjustSegmentCheckpointCount(
  segment: EnginePresentPhase1SegmentReport,
  checkpointCount: number,
): EnginePresentPhase1SegmentReport {
  const safe = Math.max(0, Math.min(20, Math.round(checkpointCount)));
  return {
    ...segment,
    recommendedCheckpointCount: safe,
    subtitle: `Present Storyboard • ${segment.slideBeats.length} Slides • ${safe} Suggested Checkpoint${safe === 1 ? '' : 's'}`,
    sampleCheckpoints: safe === 0 ? [] : segment.sampleCheckpoints,
  };
}

export function parsePresentPhase1Segments(
  rawText: string,
  defaults?: {
    partId?: string | null;
    partTitle?: string | null;
    chapterId?: string | null;
    chapterTitle?: string | null;
    knownSegments?: ReadonlyArray<EnginePresentSegmentSourceItem>;
    checkpointQuestionCount?: number | null;
    contentLanguage?: string | null;
    presentationSamples?: ReadonlyArray<EngineAssessmentQuestionSample> | null;
    focusedSegmentId?: string | null;
    focusedSegmentTitle?: string | null;
    isFeedbackEdit?: boolean;
  },
): EnginePresentPhase1SegmentReport[] {
  const text = String(rawText ?? '');
  const match = text.match(AURA_PRESENT_PHASE1_TAG_RE);
  if (!match?.[1]) return [];
  const rawBlock = match[1].replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  if (!rawBlock) return [];

  try {
    const repaired = sanitizeJsonStringWithInnerQuoteRepair(rawBlock);
    const parsed = JSON.parse(repaired) as Record<string, any> | any[];
    const rawSegments = Array.isArray(parsed)
      ? parsed
      : Array.isArray((parsed as any)?.segments)
        ? (parsed as any).segments
        : [];
    if (rawSegments.length === 0) return [];

    const known = defaults?.knownSegments ?? [];
    const partTitle =
      String((parsed as any)?.partTitle ?? defaults?.partTitle ?? 'Selected Topic').trim() ||
      'Selected Topic';
    const chapterTitle =
      String((parsed as any)?.chapterTitle ?? defaults?.chapterTitle ?? 'Selected Chapter').trim() ||
      'Selected Chapter';
    const resolvedLang = normalizeQuestionLanguage(
      (parsed as any)?.contentLanguage ?? defaults?.contentLanguage,
    );
    const resolvedSamples = defaults?.presentationSamples
      ? defaults.presentationSamples.filter(s => s && s.excerpt.trim())
      : [];

    const out: EnginePresentPhase1SegmentReport[] = [];
    rawSegments.forEach((raw: any, idx: number) => {
      if (!raw || typeof raw !== 'object') return;
      const rawOrder = Number(raw.segmentOrder ?? raw.index ?? idx + 1);
      const order = Number.isInteger(rawOrder) && rawOrder >= 1 ? rawOrder : idx + 1;
      const rawTitle = String(raw.title ?? raw.segmentTitle ?? '').trim();
      const hasExplicitOrder =
        raw.segmentOrder !== undefined && raw.segmentOrder !== null ||
        raw.index !== undefined && raw.index !== null;
      const matchedKnown =
        known.find(k => k.id === raw.id || k.id === raw.segmentId) ??
        known.find(
          k => rawTitle && k.title.trim().toLowerCase() === rawTitle.toLowerCase(),
        ) ??
        (rawSegments.length === 1 && defaults?.focusedSegmentId
          ? known.find(k => k.id === defaults.focusedSegmentId)
          : undefined) ??
        (rawSegments.length === 1 && defaults?.focusedSegmentTitle
          ? known.find(
              k =>
                k.title.trim().toLowerCase() ===
                defaults.focusedSegmentTitle!.trim().toLowerCase(),
            )
          : undefined) ??
        (hasExplicitOrder || rawSegments.length >= known.length ? known[order - 1] : undefined) ??
        (rawSegments.length >= known.length ? known[idx] : undefined) ??
        null;

      const id = matchedKnown?.id || String(raw.id ?? raw.segmentId ?? `segment-${idx + 1}`).trim();
      const title = matchedKnown?.title || rawTitle || `Segment ${order}`;
      const rawSlides = Array.isArray(raw.slideBeats ?? raw.slides ?? raw.notes)
        ? (raw.slideBeats ?? raw.slides ?? raw.notes)
        : [];
      let slideBeats: EnginePresentSlideBeat[] = rawSlides
        .map((sl: any, sIdx: number) => {
          if (!sl || typeof sl !== 'object') return null;
          const slTitle = String(sl.title ?? `Slide ${sIdx + 1}`).trim();
          if (!slTitle) return null;
          const pts = Array.isArray(sl.bulletSummary ?? sl.points ?? sl.items)
            ? (sl.bulletSummary ?? sl.points ?? sl.items)
                .map((p: unknown) => String(p ?? '').trim())
                .filter(Boolean)
            : [];
          return {
            slideNumber: sIdx + 1,
            title: slTitle,
            bulletSummary: pts.length > 0 ? pts : [`Core concept breakdown for ${slTitle}.`],
            ...(typeof sl.visualCue === 'string' && sl.visualCue.trim()
              ? { visualCue: sl.visualCue.trim() }
              : {}),
          };
        })
        .filter((x: EnginePresentSlideBeat | null): x is EnginePresentSlideBeat => Boolean(x));

      if (slideBeats.length < 2) {
        slideBeats = [
          slideBeats[0] ?? {
            slideNumber: 1,
            title: `Core Concepts: ${title}`,
            bulletSummary: [`Key principles, definitions, and examples from "${title}".`],
          },
          {
            slideNumber: 2,
            title: `Worked Application & Synthesis: ${title}`,
            bulletSummary: [`Step-by-step application and real-world synthesis for "${title}".`],
          },
        ];
      }

      const rawMedia = Array.isArray(raw.mediaPlan ?? raw.visuals ?? raw.images)
        ? (raw.mediaPlan ?? raw.visuals ?? raw.images)
        : [];
      const mediaPlan: EnginePresentMediaPlanItem[] = rawMedia
        .map((m: any) => {
          if (!m || typeof m !== 'object') return null;
          const kind: 'image' | 'video' | 'embed' =
            m.kind === 'video' ? 'video' : m.kind === 'embed' ? 'embed' : 'image';
          const mTitle = String(m.title ?? 'Visual Slide').trim();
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
          return {
            kind,
            title: mTitle,
            ...(sourceUrl ? { sourceUrl } : {}),
            ...(kind === 'image' ? { gridLayout } : {}),
            ...(imagePrompt ? { imagePrompt } : {}),
            ...(embedPrompt ? { embedPrompt } : {}),
            referenceSpec:
              String(
                m.referenceSpec ??
                  m.reference ??
                  (kind === 'embed'
                    ? `Interactive HTML simulator reinforcing ${mTitle}.`
                    : `Visual diagram supporting ${mTitle}.`),
              ).trim(),
          };
        })
        .filter((x: EnginePresentMediaPlanItem | null): x is EnginePresentMediaPlanItem => Boolean(x));

      const hasRawChk =
        raw.recommendedCheckpointCount !== undefined &&
        raw.recommendedCheckpointCount !== null &&
        String(raw.recommendedCheckpointCount).trim() !== '' &&
        Number.isFinite(Number(raw.recommendedCheckpointCount));
      const parsedRawChk = hasRawChk
        ? Math.max(0, Math.min(20, Math.round(Number(raw.recommendedCheckpointCount))))
        : null;
      const defaultChk =
        defaults?.isFeedbackEdit && parsedRawChk !== null
          ? parsedRawChk
          : typeof defaults?.checkpointQuestionCount === 'number'
          ? defaults.checkpointQuestionCount
          : parsedRawChk !== null
            ? parsedRawChk
            : 3;
      const segSamples: EngineAssessmentQuestionSample[] = Array.isArray(raw.presentationSamples)
        ? raw.presentationSamples
            .filter((s: any) => s && typeof s.excerpt === 'string' && s.excerpt.trim())
            .map((s: any) => ({ name: String(s.name || 'Sample').trim(), excerpt: s.excerpt.trim() }))
        : resolvedSamples;
      const rawSamples = Array.isArray(raw.sampleCheckpoints ?? raw.sampleQuestions)
        ? (raw.sampleCheckpoints ?? raw.sampleQuestions)
            .map((s: unknown) => String(s ?? '').trim())
            .filter(Boolean)
        : [];

      const sections = slideBeats.map(b => ({
        title: `Slide ${b.slideNumber}: ${b.title}`,
        items: b.bulletSummary,
      }));
      const description =
        String(
          raw.description ??
            `Classroom presentation storyboard for "${title}" spanning ${slideBeats.length} slide cards and ${defaultChk} micro-check question(s).`,
        ).trim();

      out.push({
        id,
        segmentOrder: matchedKnown?.index ?? order,
        ...(defaults?.partId ? { partId: defaults.partId } : {}),
        partTitle,
        ...(defaults?.chapterId ? { chapterId: defaults.chapterId } : {}),
        chapterTitle,
        title,
        subtitle: `Present Storyboard • ${slideBeats.length} Slides • ${defaultChk} Suggested Checkpoint${defaultChk === 1 ? '' : 's'}`,
        description,
        summary: Array.isArray(raw.summary)
          ? raw.summary.map((s: unknown) => String(s ?? '').trim()).filter(Boolean)
          : [description],
        sections,
        slideBeats,
        mediaPlan,
        recommendedCheckpointCount: defaultChk,
        sampleCheckpoints:
          defaultChk === 0
            ? []
            : rawSamples.length > 0
              ? rawSamples
              : [`Checkpoint question verifying learner mastery of ${title}.`],
        contentLanguage: resolvedLang,
        ...(segSamples.length > 0 ? { presentationSamples: segSamples } : {}),
        warnings: Array.isArray(raw.warnings)
          ? raw.warnings.map((w: unknown) => String(w ?? '').trim()).filter(Boolean)
          : [],
      });
    });

    return out;
  } catch {
    return [];
  }
}

export function mergeEditedPresentPhase1Segments(
  existing: ReadonlyArray<EnginePresentPhase1SegmentReport>,
  incoming: ReadonlyArray<EnginePresentPhase1SegmentReport>,
  activeSegmentId?: string | null,
  activeSegmentTitle?: string | null,
): EnginePresentPhase1SegmentReport[] {
  if (existing.length === 0) return [...incoming];
  if (incoming.length === 0) return [...existing];
  const norm = (s?: string | null) => String(s ?? '').trim().toLowerCase();
  const updated = existing.map(s => ({ ...s }));
  for (const inc of incoming) {
    let idx = updated.findIndex(
      s => s.id === inc.id || norm(s.title) === norm(inc.title),
    );
    if (idx < 0 && incoming.length === 1 && (activeSegmentId || activeSegmentTitle)) {
      idx = updated.findIndex(
        s =>
          (activeSegmentId && s.id === activeSegmentId) ||
          (activeSegmentTitle && norm(s.title) === norm(activeSegmentTitle)),
      );
    }
    if (idx >= 0) {
      updated[idx] = { ...inc, id: updated[idx].id, title: updated[idx].title };
    } else {
      updated.push(inc);
    }
  }
  return updated;
}

export function formatTopicSegmentsForPresent(
  status?: EnginePresentSourceStatus | null,
  options?: { filterSegmentId?: string | null; maxChars?: number },
): string {
  if (!status) return 'No structured Topic Segment source snapshot provided.';
  const maxChars = options?.maxChars ?? 14000;
  const lines: string[] = [];
  lines.push(`TOPIC / PART PRESENTATION SOURCE ("${status.partTitle}"):`);
  if (status.chapterDescription?.trim()) {
    lines.push(`- Parent Chapter Description: ${status.chapterDescription.trim()}`);
  }
  if (status.chapterObjectives?.length) {
    lines.push(`- Parent Chapter Objectives: ${status.chapterObjectives.join(' | ')}`);
  }
  const segs = status.segments.filter(
    s => !options?.filterSegmentId || s.id === options.filterSegmentId,
  );
  lines.push(`- Segments (${segs.length}):`);
  for (const seg of segs) {
    lines.push(
      `\n  [Segment ${seg.index} (id: "${seg.id}"): "${seg.title}" — Existing deck: ${seg.existingNotesCount} notes, ${seg.existingImagesCount} images, ${seg.existingVideosCount} videos, ${seg.existingEmbedsCount} embeds, ${seg.existingQuestionsCount} practiceQuestions]`,
    );
    if (seg.sourceContent?.trim()) {
      lines.push(`    Source Content: ${seg.sourceContent.trim().slice(0, 3200)}`);
    }
    if (seg.sourceComment?.trim()) {
      lines.push(`    Downstream AI Directive (Comment): ${seg.sourceComment.trim().slice(0, 1200)}`);
    }
    if (seg.sourceContentImages.length > 0) {
      lines.push(`    Available Source Content Image URLs: ${seg.sourceContentImages.join(', ')}`);
    }
    if (seg.sourceQuestionImages.length > 0) {
      lines.push(`    Available Source Question Image URLs: ${seg.sourceQuestionImages.join(', ')}`);
    }
    if (lines.join('\n').length >= maxChars) break;
  }
  return lines.join('\n').slice(0, maxChars);
}

export function buildPresentPhase2GenerationSpec(
  segment: EnginePresentPhase1SegmentReport,
  status?: EnginePresentSourceStatus | null,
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
    segment.contentLanguage ?? status?.contentLanguage,
  );
  const samples =
    segment.presentationSamples && segment.presentationSamples.length > 0
      ? segment.presentationSamples
      : status?.presentationSamples ?? [];
  const samplesDirective = formatPresentSamplesDirective(samples);
  const uploadedImages = (
    segment.uploadedImages && segment.uploadedImages.length > 0
      ? segment.uploadedImages
      : status?.uploadedImages ?? []
  ).filter(img => img && typeof img.fileUrl === 'string' && img.fileUrl.trim().length > 0);
  const uploadedVideos = (
    segment.uploadedVideos && segment.uploadedVideos.length > 0
      ? segment.uploadedVideos
      : status?.uploadedVideos ?? []
  ).filter(
    vid =>
      vid &&
      ((typeof vid.fileUrl === 'string' && vid.fileUrl.trim().length > 0) ||
        (typeof vid.url === 'string' && vid.url.trim().length > 0)),
  );
  const uploadedEmbeds = (
    segment.uploadedEmbeds && segment.uploadedEmbeds.length > 0
      ? segment.uploadedEmbeds
      : status?.uploadedEmbeds ?? []
  ).filter(emb => emb && typeof emb.fileUrl === 'string' && emb.fileUrl.trim().length > 0);
  const segmentSourceBlock = formatTopicSegmentsForPresent(status, {
    filterSegmentId: segment.id,
    maxChars: 10000,
  });

  const slideLines = segment.slideBeats.map(
    b =>
      `  - Slide ${b.slideNumber} ("${b.title}"): ${b.bulletSummary.join(' ; ')}${b.visualCue ? ` | Visual cue: ${b.visualCue}` : ''}`,
  );
  const mediaLines = segment.mediaPlan.map(m => {
    if (m.kind === 'embed' && !m.sourceUrl) {
      return uploadedEmbeds.length > 0
        ? `  - [EMBED SUGGESTION CONTEXT] "${m.title}" — Purpose: ${m.referenceSpec} (Use ONLY as pedagogical context when titling/referencing the uploaded .html simulator(s) below; do NOT emit un-uploaded placeholder embeds)`
        : `  - [EMBED SUGGESTION — NOT UPLOADED] "${m.title}" — Purpose: ${m.referenceSpec} (No .html simulator file was uploaded in Phase 2, so keep after.embeds as [] unless preserving an existing valid embed URL)`;
    }
    return `  - [${m.kind.toUpperCase()}] "${m.title}"${m.sourceUrl ? ` (URL: ${m.sourceUrl})` : ' (URL: "" — use reference field only, NEVER invent a fake URL)'}${m.gridLayout ? ` [${m.gridLayout}]` : ''} — Reference: ${m.referenceSpec}`;
  });
  const uploadedMultimediaDirectiveLines: string[] = [];
  if (uploadedImages.length > 0 || uploadedVideos.length > 0 || uploadedEmbeds.length > 0) {
    uploadedMultimediaDirectiveLines.push(
      `TEACHER-UPLOADED PHASE 2 MULTIMEDIA SAMPLES FOR SEGMENT "${segment.title}" (MANDATORY TO INCLUDE IN \`after\`):`,
    );
    if (uploadedImages.length > 0) {
      uploadedMultimediaDirectiveLines.push(
        `  • UPLOADED IMAGE(S) WITH COMPOSITE \`Col N × Row N\` REFERENCE POINT MAPS (${uploadedImages.length} image(s)):`,
        `    - For each uploaded image below, the multimodal vision input includes its **Composite Reference-Point Map** overlaid with every \`Col N × Row N\` point and an outer column/row ruler (1–40 × 1–28 for \`landscape\`, 1–28 × 1–40 for \`portrait\`).`,
        `    - Visually inspect each attached Composite Reference-Point Map, identify ALL pedagogically significant parts/features for Segment "${segment.title}" (choose 2–6 distinct high-value points when multiple features warrant explanation, or 1–2 when minimal), and for each significant part emit an entry in \`after.images[i].annotations\` with:`,
        `      1. \`"id"\`: unique string (e.g. \`"pres_ann_1_1"\`), \`"index_id"\`: sequential 1-based integer`,
        `      2. \`"title"\`: concise feature/part label written in the selected Slide Language (${contentLanguage})`,
        `      3. \`"position"\`: exact \`"Col N × Row N"\` coordinate read from the overlaid reference points & outer ruler within that image's \`gridLayout\` bounds`,
        `      4. \`"comment"\`: clear learner-facing instructional explanation of that part written in the selected Slide Language (${contentLanguage})`,
        `    - IMAGE TITLE RULE: Write \`after.images[i].title\` yourself as a concise learner-facing title in the selected Slide Language (${contentLanguage}) describing what the image shows for Segment "${segment.title}". The uploaded file name below is only an identifier: NEVER use the file name, its extension, or its words copied verbatim as the image title.`,
        `    - CRITICAL CLEAN-URL RULE: Set \`after.images[i].fileUrl\` to the **EXACT clean \`fileUrl\`** listed below (and \`"url": ""\`), set \`"gridLayout"\` to the exact selected orientation, and set \`"gridReference"\` to the exact matching \`"Col 40 × Row 28"\` or \`"Col 28 × Row 40"\`. NEVER invent or alter media URLs.`,
        ...uploadedImages.map((img, idx) => {
          const dims = presentGridDimensions(img.gridLayout);
          return `      [Uploaded Image ${idx + 1} (file name, identifier only): "${img.name}" | Multimodal Vision Attachment: "Composite Map #${idx + 1} (${dims.gridReference}) — ${img.name}" | Clean fileUrl: "${img.fileUrl}" | gridLayout: "${dims.layout}" | gridReference: "${dims.gridReference}" | Valid positions: Col 1–${dims.cols} × Row 1–${dims.rows}]`;
        }),
      );
    }
    if (uploadedVideos.length > 0) {
      uploadedMultimediaDirectiveLines.push(
        `  • UPLOADED / LINKED SEGMENT VIDEO(S) (${uploadedVideos.length} video(s) — MUST BE INCLUDED IN \`after.videos[]\`):`,
        `    - Include every video listed below in \`after.videos[]\` with a unique \`"id"\` (e.g. \`"pres_vid_1"\`), sequential 1-based \`"index_id"\`, a clear segment-aligned \`"title"\` you write yourself (the file name or link label below is only an identifier: NEVER use it, its extension, or its words copied verbatim as the title), an English pedagogical \`"reference"\` description explaining what learners should observe, and the **EXACT** \`"fileUrl"\` and \`"url"\` strings below (NEVER invent or swap URLs):`,
        ...uploadedVideos.map((vid, idx) =>
          vid.sourceKind === 'url'
            ? `      [Segment Video ${idx + 1} (External URL, link label identifier only): "${vid.name}" | fileUrl: "" | url: "${vid.url}"]`
            : `      [Segment Video ${idx + 1} (Uploaded File, file name identifier only): "${vid.name}"${vid.durationSeconds ? ` (${vid.durationSeconds}s)` : ''} | fileUrl: "${vid.fileUrl}" | url: ""]`,
        ),
      );
    }
    if (uploadedEmbeds.length > 0) {
      uploadedMultimediaDirectiveLines.push(
        `  • UPLOADED SEGMENT INTERACTIVE \`.html\` SIMULATOR EMBED(S) (${uploadedEmbeds.length} embed(s) — MUST BE INCLUDED IN \`after.embeds[]\`):`,
        `    - Include every uploaded \`.html\` simulator listed below in \`after.embeds[]\` with a unique \`"id"\` (e.g. \`"pres_emb_1"\`), sequential 1-based \`"index_id"\`, a concise learner-facing \`"title"\` written in the selected Slide Language (${contentLanguage}) that you author yourself for Segment "${segment.title}" (EMBED TITLE RULE: the \`.html\` file name below is only an identifier — NEVER use the file name, its \`.html\` extension, or its raw words copied verbatim as the title), an English pedagogical \`"reference"\` sentence explaining what learners manipulate and observe in the simulation, the **EXACT** clean R2 \`"fileUrl"\` string below, and \`"url": ""\` (NEVER invent or alter URLs, and do NOT emit extra empty-URL placeholder embeds):`,
        ...uploadedEmbeds.map(
          (emb, idx) =>
            `      [Segment Embed ${idx + 1} (Uploaded HTML Simulator, file name identifier only): "${emb.name}" | Clean fileUrl: "${emb.fileUrl}" | url: ""${emb.htmlExcerpt ? ` | Simulator Content Excerpt: "${emb.htmlExcerpt}"` : ''}]`,
        ),
      );
    }
  }

  const totalVisualMediaCount =
    segment.mediaPlan.filter(m => m.kind !== 'embed' || Boolean(m.sourceUrl)).length +
    uploadedImages.length +
    uploadedVideos.length +
    uploadedEmbeds.length;

  const refinedPrompt = [
    `APPROVED PHASE 1 SEGMENT PRESENTATION STORYBOARD FOR PHASE 2 GENERATION:`,
    `- Topic (Part): "${segment.partTitle}"`,
    `- Target Segment: "${segment.title}" [Aura_Segments.id: ${segment.id}]`,
    `- Total Teaching Note Slides (\`notes[]\`): **${segment.slideBeats.length} slide card(s)**`,
    ...slideLines,
    ...(mediaLines.length > 0
      ? [`- Visual & Media Plan (\`images[]\` / \`videos[]\` / \`embeds[]\`):`, ...mediaLines]
      : uploadedImages.length === 0 && uploadedVideos.length === 0 && uploadedEmbeds.length === 0
        ? ['- Visual & Media Plan: Preserve any existing valid media URLs or keep `images`, `videos`, and `embeds` as `[]` unless genuine URLs are available in source/attachments (NEVER invent fake URLs).']
        : []),
    ...(uploadedMultimediaDirectiveLines.length > 0 ? uploadedMultimediaDirectiveLines : []),
    `- Total In-Segment Checkpoint Questions (\`practiceQuestions[]\`): **EXACTLY ${segment.recommendedCheckpointCount} question(s)**`,
    `  • CRITICAL SCHEMA RULE FOR PRESENT: Do NOT include a \`"type"\` field on \`practiceQuestions\` items in \`Present\` (each item has ONLY \`"id"\`, \`"index_id"\`, \`"question"\`, \`"options"\`, \`"correctAnswer"\`, and \`"explanation"\`).`,
    formatPresentLanguageDirective(contentLanguage),
    ...(samplesDirective ? ['', samplesDirective] : []),
    '',
    segmentSourceBlock,
  ].join('\n');

  const summaryBullets = [
    'Sequences teaching note slides directly from your approved segment storyboard.',
    uploadedImages.length > 0
      ? 'Maps Col × Row reference pins onto your uploaded segment diagram(s).'
      : uploadedEmbeds.length > 0
        ? 'Integrates your uploaded interactive HTML simulator embed(s) with clean R2 URLs.'
        : totalVisualMediaCount > 0
          ? 'Integrates planned visual and video references without inventing external URLs.'
          : 'Keeps media arrays clean without inventing unverified external URLs.',
    segment.recommendedCheckpointCount === 0
      ? 'Configures slides-only classroom pacing with zero checkpoint questions.'
      : 'Authors in-segment checkpoint questions with worked English explanations.',
    `Applies ${contentLanguage} to slide bullet points, image pins, and question stems.`,
  ];
  const stats = [
    { label: 'Slides', value: String(segment.slideBeats.length) },
    ...(totalVisualMediaCount > 0
      ? [{ label: 'Media', value: String(totalVisualMediaCount) }]
      : []),
    { label: 'Checkpoints', value: String(segment.recommendedCheckpointCount) },
    { label: 'Language', value: contentLanguage },
  ];

  return {
    title: 'Phase 2: Present Generation',
    subtitle: segment.title,
    summary: `This proposal will generate the classroom presentation for "${segment.title}" from your approved Phase 1 storyboard.`,
    summaryBullets,
    stats,
    breakdown: [
      ...segment.slideBeats.map(b => ({
        label: `Slide ${b.slideNumber}: ${b.title}`,
        count: `${b.bulletSummary.length} Point${b.bulletSummary.length === 1 ? '' : 's'}`,
        details: [
          ...b.bulletSummary,
          ...(b.visualCue ? [`Visual cue: ${b.visualCue}`] : []),
        ].join('\n'),
      })),
      ...(uploadedImages.length > 0
        ? [
            {
              label: `Annotated Segment Image(s)`,
              count: `${uploadedImages.length} Image${uploadedImages.length === 1 ? '' : 's'}`,
              details: uploadedImages
                .map(img => {
                  const dims = presentGridDimensions(img.gridLayout);
                  return `${img.name} (${dims.layout}, ${dims.gridReference}): AI inspects composite reference points and generates Col N × Row N annotations`;
                })
                .join('\n'),
            },
          ]
        : []),
      ...(uploadedVideos.length > 0
        ? [
            {
              label: `Segment Video(s)`,
              count: `${uploadedVideos.length} Video${uploadedVideos.length === 1 ? '' : 's'}`,
              details: uploadedVideos
                .map(vid =>
                  vid.sourceKind === 'url'
                    ? `${vid.name} (URL: ${vid.url})`
                    : `${vid.name} (Uploaded file)`,
                )
                .join('\n'),
            },
          ]
        : []),
      ...(uploadedEmbeds.length > 0
        ? [
            {
              label: `Interactive Segment Embed(s)`,
              count: `${uploadedEmbeds.length} Embed${uploadedEmbeds.length === 1 ? '' : 's'}`,
              details: uploadedEmbeds
                .map(emb => `${emb.name} (Uploaded self-contained .html simulator)`)
                .join('\n'),
            },
          ]
        : []),
      ...(segment.recommendedCheckpointCount > 0
        ? [
            {
              label: `In-Segment Checkpoint Questions`,
              count: `${segment.recommendedCheckpointCount} Question${segment.recommendedCheckpointCount === 1 ? '' : 's'}`,
              details: [
                `Generate ${segment.recommendedCheckpointCount} self-contained comprehension check question(s) in practiceQuestions[]`,
                ...(segment.sampleCheckpoints[0]
                  ? [`Sample stem style: "${segment.sampleCheckpoints[0]}"`]
                  : []),
                `Write every explanation strictly in English`,
              ].join('\n'),
            },
          ]
        : []),
    ],
    approach: [
      {
        label: 'Segment Source & Directive Fidelity',
        count: `${segment.slideBeats.length} Note Slides (${contentLanguage})`,
        details: [
          `Ground every slide card directly in Aura_Segments.source content & comment for "${segment.title}"`,
          `Apply language (${contentLanguage}) strictly to slide bullet points, image annotation pin titles/comments, & checkpoint stems/options while keeping explanations and media references in English`,
        ].join('\n'),
      },
      {
        label: 'Strict Present Schema & Media Verification',
        count: '5 Canonical Lists',
        details: [
          `Emit exact root lists: notes, images, videos, embeds, practiceQuestions`,
          `Enforce Col 1–40 × Row 1–28 (landscape) / Col 1–28 × Row 1–40 (portrait) pin bounds and zero invented URLs`,
        ].join('\n'),
      },
    ],
    refinedPrompt,
  };
}
