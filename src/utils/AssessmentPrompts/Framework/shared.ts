import { z } from 'zod';
import type {
  EngineAssessmentChapterTopicContent,
  EngineAssessmentSourceStatus,
  EngineTargetSnapshot,
} from '../../engineContextSnapshot';
import { normalizeQuestionBloomType, type QuestionBloomType } from '../../questionSchema';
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
  formatQuestionLanguageDirective,
  formatQuestionSamplesDirective,
  normalizeQuestionLanguage,
  resolveWebappLanguage,
  type EngineAssessmentQuestionSample,
} from '../../questionLanguages';

export { STRICT_MESSAGE_BUBBLE_SYNTAX_RULE };
export type { EngineAssessmentQuestionSample };

export const ASSESSMENT_ENGLISH_TITLES_AND_REPORTS_RULE = [
  'STRICT ENGLISH / WEBAPP-LANGUAGE LOCK FOR DOMAIN TITLES, SECTION TITLES & REPORTS:',
  '- Write EVERY Examinable Domain `title`, EVERY Section `title` & `items`, and EVERY report metadata field (`description`, `summary`, `questionMixSummary`, `formats`, `whatIsAssessed`, `understandingProbed`, `warnings`) **strictly in English** (the webapp interface language), using clear grade-appropriate wording.',
  '- NEVER translate Domain titles, Section titles, or Report fields into a foreign chapter or question language (even on French, Spanish, or Arabic subjects; e.g., use English Domain titles like `"Formal and Informal Greetings"` rather than French titles, quoting specific foreign-language vocabulary inline only where helpful).',
  '- The selected Question Language applies **EXCLUSIVELY** to `sampleQuestions` stems (in Phase 1) and `"question"` + `"options"` (question stems and distractors in Phase 2); even `"explanation"` in Phase 2 is strictly in English!',
].join('\n');

export type AssessmentStage = 'Practice' | 'Quiz';

export interface RequestedAssessmentQuestionCount {
  count: number;
  scope: 'total';
}

const NUMBER_WORD_MAP: Record<string, number> = {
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
  eleven: 11,
  twelve: 12,
  dozen: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  'twenty-five': 25,
  thirty: 30,
  forty: 40,
  fifty: 50,
};

const NUM_TOKEN_SOURCE =
  '(?:\\d{1,3}|twenty-five|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|dozen|one|two|three|four|five|six|seven|eight|nine|ten)';

function parseQuestionNumberToken(rawToken?: string | null): number | null {
  const cleaned = String(rawToken ?? '').trim().toLowerCase();
  if (!cleaned) return null;
  if (/^\d+$/.test(cleaned)) {
    const n = Number(cleaned);
    return Number.isFinite(n) && n >= 1 && n <= 200 ? n : null;
  }
  const mapped = NUMBER_WORD_MAP[cleaned];
  return typeof mapped === 'number' ? mapped : null;
}

/**
 * Extracts an explicit teacher-requested total chapter question count from a single user message,
 * ignoring structural numbers like "Chapter 1", "Unit 2", "Phase 1", "Grade 5", "4-option MCQ", or "Q3".
 */
export function extractAssessmentQuestionCountFromText(
  rawText: string,
): RequestedAssessmentQuestionCount | null {
  const original = String(rawText ?? '').trim();
  if (!original) return null;

  if (/\bhalf\s+a\s+dozen\b/i.test(original)) {
    return { count: 6, scope: 'total' };
  }

  // Strip structural curriculum indices, option counts ("4-option"), and item ID references ("Q3", "Question #3")
  const scrubbed = original
    .replace(
      /\b(?:chapters?|ch\.?|units?|topics?|sections?|strands?|sub-?strands?|lessons?|parts?|phases?|pages?|pp\.?|grades?|basic|class(?:es)?|years?|levels?|forms?|terms?|semesters?|weeks?|domains?|steps?|objectives?|indicators?|standards?)\s*#?\d+(?:\.\d+)*(?:\s*(?:-|–|—|to|and|&)\s*#?\d+(?:\.\d+)*)*/gi,
      ' ',
    )
    .replace(/\b(?:b|jhs|shs|kg)\s*\d+\b/gi, ' ')
    .replace(/\b(?:\d+|two|three|four|five)[-\s]+options?\b/gi, ' ')
    .replace(/\b(?:q|question|item)\s*#\d+\b/gi, ' ')
    .replace(/\bq\d+\b/gi, ' ')
    .replace(/\b(?:question|item)\s+\d+\b/gi, ' ');

  // 1. Multi-format additive breakdown (e.g., "5 True/False and 10 MCQs")
  const formatCountRe = new RegExp(
    `\\b(${NUM_TOKEN_SOURCE})\\s+(?:standard\\s+)?(?:mcqs?|multiple[-\\s]choice(?:\\s+questions?)?|true\\s*(?:\\/|or)\\s*false(?:\\s+questions?)?|t\\/f|odd[-\\s]one[-\\s]out(?:\\s+questions?)?)\\b`,
    'gi',
  );
  const formatMatches = [...scrubbed.matchAll(formatCountRe)];
  if (formatMatches.length >= 2) {
    const sum = formatMatches.reduce((acc, m) => acc + (parseQuestionNumberToken(m[1]) ?? 0), 0);
    if (sum >= 1 && sum <= 200) {
      return { count: sum, scope: 'total' };
    }
  }

  // 3. Range before question noun (e.g., "10 to 12 questions", "8-10 quiz questions", "between 10 and 14 items")
  const rangeNounRe = new RegExp(
    `(?:\\bbetween\\s+)?\\b(${NUM_TOKEN_SOURCE})\\s*(?:-|–|—|to|and)\\s*(${NUM_TOKEN_SOURCE})\\s+(?:(?:practice|quiz|assessment|summative|formative|multiple[-\\s]choice|standard|new|more|additional|extra)\\s+)*(?:questions?|items?|mcqs?|problems?|quiz(?:zes)?)\\b`,
    'i',
  );
  const rangeNounMatch = scrubbed.match(rangeNounRe);
  if (rangeNounMatch) {
    const a = parseQuestionNumberToken(rangeNounMatch[1]);
    const b = parseQuestionNumberToken(rangeNounMatch[2]);
    if (a && b) {
      return { count: Math.max(1, Math.round((a + b) / 2)), scope: 'total' };
    }
  }

  // 4. Hyphenated adjectival count (e.g., "a 10-question quiz", "15-item practice")
  const hyphenatedRe = new RegExp(`\\b(${NUM_TOKEN_SOURCE})-(?:question|item|quiz)s?\\b`, 'i');
  const hyphenatedMatch = scrubbed.match(hyphenatedRe);
  if (hyphenatedMatch) {
    const n = parseQuestionNumberToken(hyphenatedMatch[1]);
    if (n) return { count: n, scope: 'total' };
  }

  // 5. Explicit number + question/item noun (e.g., "set 15 questions", "ten quiz questions", "8 MCQs")
  const nounCountRe = new RegExp(
    `\\b(?:a\\s+)?(${NUM_TOKEN_SOURCE})\\s+(?:(?:practice|quiz|assessment|summative|formative|multiple[-\\s]choice|standard|new|more|additional|extra|total)\\s+)*(?:questions?|items?|mcqs?|problems?|quiz(?:zes)?|true\\s*\\/\\s*false|odd[-\\s]one[-\\s]out)\\b`,
    'i',
  );
  const nounCountMatch = scrubbed.match(nounCountRe);
  if (nounCountMatch) {
    const n = parseQuestionNumberToken(nounCountMatch[1]);
    if (n) return { count: n, scope: 'total' };
  }

  // 6. Action verb / phrasing + number (e.g., "set 12", "generate 15", "let's do 10", "make it 8", "i want 15")
  const verbCountRe = new RegExp(
    `\\b(?:set|generate|create|make(?:\\s+it)?|draft|prepare|build|write|give(?:\\s+me)?|let'?s\\s+(?:do|set|make|use)|do|use|want|need|total(?:\\s+of)?|count(?:\\s+is|\\s*:)?|about|around)\\s+(${NUM_TOKEN_SOURCE})(?!\\s*(?:%|percent|min(?:ute)?s?|hours?|marks?|points?))\\b`,
    'i',
  );
  const verbCountMatch = scrubbed.match(verbCountRe);
  if (verbCountMatch) {
    const n = parseQuestionNumberToken(verbCountMatch[1]);
    if (n) return { count: n, scope: 'total' };
  }

  // 7. Standalone numeric reply (e.g., user answers "15" or "10-12" or "twelve" after being asked how many questions)
  const bareReplyRe = new RegExp(
    `^\\s*(?:about\\s+|around\\s+|maybe\\s+|please\\s+|just\\s+)?(${NUM_TOKEN_SOURCE})(?:\\s*(?:-|–|—|to)\\s*(${NUM_TOKEN_SOURCE}))?\\s*[.!]?\\s*$`,
    'i',
  );
  const bareReplyMatch = scrubbed.match(bareReplyRe);
  if (bareReplyMatch) {
    const a = parseQuestionNumberToken(bareReplyMatch[1]);
    const b = bareReplyMatch[2] ? parseQuestionNumberToken(bareReplyMatch[2]) : null;
    if (a && b) return { count: Math.max(1, Math.round((a + b) / 2)), scope: 'total' };
    if (a) return { count: a, scope: 'total' };
  }

  return null;
}

/**
 * Resolves the requested question count from the current user prompt first, then any
 * pending user messages since the last Phase 1 report in the active stage chat.
 */
export function resolveRequestedAssessmentQuestionCount(
  currentUserPrompt: string,
  priorPendingUserTexts?: ReadonlyArray<string>,
): RequestedAssessmentQuestionCount | null {
  const direct = extractAssessmentQuestionCountFromText(currentUserPrompt);
  if (direct) return direct;
  if (Array.isArray(priorPendingUserTexts)) {
    for (let i = priorPendingUserTexts.length - 1; i >= 0; i--) {
      const found = extractAssessmentQuestionCountFromText(priorPendingUserTexts[i]);
      if (found) return found;
    }
  }
  return null;
}

export function buildDeterministicMissingQuestionCountMessage(
  stage: AssessmentStage,
  chapterTitle?: string | null,
  topicTitles?: ReadonlyArray<string>,
): string {
  const chapterLabel = chapterTitle?.trim() ? `"${chapterTitle.trim()}"` : 'this chapter';
  const headingChapter = chapterTitle?.trim() || 'Selected Chapter';
  const cleanTopics = (topicTitles ?? []).map(t => t.trim()).filter(Boolean);
  const topicLines =
    cleanTopics.length >= 2
      ? [
          `- **Chapter Scope (${cleanTopics.length} Topics)**`,
          ...cleanTopics.slice(0, 6).map((tp, idx) => `  - Topic ${idx + 1}: ${tp}`),
        ]
      : cleanTopics.length === 1
        ? [`- **Chapter Scope (1 Topic)**: ${cleanTopics[0]}`]
        : [];
  return [
    `### Phase 1: Required Question Count`,
    `#### ${headingChapter}`,
    '',
    `Before building the Phase 1 Examinable Domains blueprint for **${stage}** in ${chapterLabel}, please confirm **how many ${stage} questions** you would like to set in total for this chapter, the **question language**, and any optional **question samples**.`,
    '',
    ...topicLines,
    `- **Total Chapter Question Count**: Enter the total number of ${stage} questions for the entire chapter (for example, \`10\`, \`15\`, or \`20\` questions).`,
    `- **Question Language (Stems & Options Only)**: Defaults to **Same as Content**, or choose **English**, **French**, **Spanish**, etc. (applies strictly to question stems and distractors; reports, domain titles, and explanations remain in ${resolveWebappLanguage()}).`,
    `- **Question Samples (Optional)**: Upload or paste sample questions if you want Aura to strictly follow your preferred question style and format.`,
    '',
    `Configure the total ${stage} question count, language, and optional question samples in the active card below to generate the Phase 1 Examinable Domains blueprint.`,
  ].join('\n');
}

export interface EngineAssessmentCardSection {
  title: string;
  items?: string[];
}

export interface EngineAssessmentBloomTierPlan {
  bloomLevel: QuestionBloomType;
  questionCount: number;
  formats: string;
  whatIsAssessed: string;
  understandingProbed: string;
  sampleQuestions: string[];
}

export interface EngineAssessmentPhase1DomainReport {
  id: string;
  stage: AssessmentStage;
  chapterId?: string;
  chapterTitle: string;
  title: string;
  subtitle?: string;
  description: string;
  summary: string[];
  sourceTopics: string[];
  alignedObjectives: string[];
  recommendedQuestionCount: number;
  questionLanguage?: string;
  questionSamples?: EngineAssessmentQuestionSample[];
  questionMixSummary?: string;
  sections: EngineAssessmentCardSection[];
  bloomBreakdown: EngineAssessmentBloomTierPlan[];
  warnings: string[];
}

export interface AssessmentPhase1PromptContext {
  stage: AssessmentStage;
  targetSnapshot?: EngineTargetSnapshot;
  userPrompt?: string;
  questionLanguage?: string;
  questionSamples?: EngineAssessmentQuestionSample[];
  requestedQuestionCount?: RequestedAssessmentQuestionCount | null;
  focusedDomainId?: string | null;
  focusedDomainTitle?: string | null;
  existingDomains?: EngineAssessmentPhase1DomainReport[];
}

export interface AssessmentPhase2PromptContext {
  stage: AssessmentStage;
  targetSnapshot?: EngineTargetSnapshot;
  userPrompt?: string;
  approvedDomain?: EngineAssessmentPhase1DomainReport | null;
  hasPendingPhase2Proposal?: boolean;
}

export type AssessmentSurgicalTargetKind = 'question' | 'distractor' | 'explanation';

export interface AssessmentSurgicalPromptContext {
  stage: AssessmentStage;
  targetSnapshot?: EngineTargetSnapshot;
  userPrompt?: string;
  targetKind?: AssessmentSurgicalTargetKind;
}

export const AssessmentBubbleDomainTreeNodeSchema = z.object({
  domainTitle: z.string().min(1),
  questionCount: z.number().int().min(1).optional(),
  sections: z.array(z.string()).optional().default([]),
  bloomSummary: z.string().optional(),
});

export const AssessmentMessageBubbleSchema = z.object({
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
  domainsTree: z.array(AssessmentBubbleDomainTreeNodeSchema).optional().default([]),
  highlights: z.array(BubbleHighlightItemSchema).optional().default([]),
  surgicalHighlights: z.array(BubbleHighlightItemSchema).optional().default([]),
  nextActionPrompt: z.string().optional().default(''),
});

export type ValidatedAssessmentMessageBubble = z.infer<typeof AssessmentMessageBubbleSchema>;

export interface StructuredAssessmentChatItem {
  label: string;
  sublabel?: string;
  detail?: string;
  bullets?: string[];
}

export interface StructuredAssessmentChatView {
  heading: string;
  subtitle?: string;
  badge?: string;
  overview: string;
  introductionPoints?: string[];
  summary?: string | string[];
  stats?: Array<{ label: string; value: string }>;
  sectionLabel?: string;
  sectionCountLabel?: string;
  items: StructuredAssessmentChatItem[];
  extraMarkdown?: string;
  nextActionPrompt?: string;
  actionTaken?: {
    status: 'approved' | 'declined' | 'cancelled' | 'superseded';
    label: string;
    nextStep?: string;
  };
}

const AURA_ASSESSMENT_PHASE1_TAG_RE =
  /<aura_?assessment_?phase1_?domains\b[^>]*>\s*([\s\S]*?)\s*(?:<\/aura_?assessment_?phase1_?domains\s*>|(?=<aura_?(?:action|message_?bubble|lookup)\b)|$)/i;

export function stripAssessmentPhaseTags(rawText: string): string {
  return String(rawText ?? '')
    .replace(
      /```(?:json)?\s*<aura_?assessment_?phase1_?domains\b[^>]*>[\s\S]*?(?:<\/aura_?assessment_?phase1_?domains\s*>\s*```|```|$)/gi,
      '',
    )
    .replace(
      /<aura_?assessment_?phase1_?domains\b[^>]*>[\s\S]*?(?:<\/aura_?assessment_?phase1_?domains\s*>|$)/gi,
      '',
    )
    .replace(
      /```(?:json)?\s*<aura_?message_?bubble\b[^>]*>[\s\S]*?(?:<\/aura_?message_?bubble\s*>\s*```|```|$)/gi,
      '',
    )
    .replace(/<aura_?message_?bubble\b[^>]*>[\s\S]*?(?:<\/aura_?message_?bubble\s*>|$)/gi, '')
    .trim();
}

function formatDomainBloomInline(domain: EngineAssessmentPhase1DomainReport): string {
  return domain.bloomBreakdown
    .map(b => `${b.bloomLevel} (${b.questionCount})`)
    .join(', ');
}

export function normalizeStructuredChatItem(
  rawItem: StructuredAssessmentChatItem,
): StructuredAssessmentChatItem {
  let rawLabel = stripEmDashesFromBubbleProse(String(rawItem.label ?? ''));
  let sublabel = rawItem.sublabel
    ? stripEmDashesFromBubbleProse(rawItem.sublabel)
        .replace(/\s*·\s*/g, ', ')
        .replace(/\s*→\s*/g, ' to ')
        .trim()
    : '';
  let detail = rawItem.detail
    ? stripEmDashesFromBubbleProse(rawItem.detail)
        .replace(/\s*·\s*/g, ', ')
        .replace(/\s*→\s*/g, ' to ')
        .trim()
    : '';

  // If label itself contains a bold pair `**Key**: Value` with no detail/bullets, split cleanly
  const inlineLabelBold = rawLabel.match(/^\*\*([^*]+)\*\*\s*(?::|-)\s*(.+)$/);
  if (inlineLabelBold && !detail && (!rawItem.bullets || rawItem.bullets.length === 0)) {
    rawLabel = inlineLabelBold[1].trim();
    detail = inlineLabelBold[2].trim();
  } else {
    rawLabel = rawLabel.replace(/^\*\*|\*\*$/g, '').trim();
  }

  const expandedBullets: string[] = [];
  for (const rawB of rawItem.bullets ?? []) {
    const cleanedB = stripEmDashesFromBubbleProse(String(rawB ?? '')).trim();
    if (!cleanedB) continue;
    const prefixedChain = cleanedB.match(/^\*\*([^*]+)\*\*\s*:\s*(.+)$/);
    if (prefixedChain) {
      const prefixTitle = prefixedChain[1].trim();
      const bodyText = prefixedChain[2].trim();
      const chainParts = bodyText
        .split(/\s*(?:·|→)\s*/)
        .map(p => p.trim())
        .filter(Boolean);
      if (chainParts.length >= 2) {
        if (/^bloom\b/i.test(prefixTitle)) {
          const commaJoined = `${prefixTitle}: ${chainParts.join(', ')}`;
          if (!detail) {
            detail = commaJoined;
          } else {
            expandedBullets.push(commaJoined);
          }
        } else {
          if (!sublabel && /\(\d+\)/.test(prefixTitle)) {
            sublabel = prefixTitle.replace(/[()]/g, '').trim();
          }
          expandedBullets.push(...chainParts);
        }
        continue;
      }
      expandedBullets.push(`${prefixTitle}: ${bodyText}`);
      continue;
    }

    const directChain = cleanedB
      .split(/\s*(?:·|→)\s*/)
      .map(p => p.trim())
      .filter(Boolean);
    if (directChain.length >= 2) {
      expandedBullets.push(...directChain);
    } else {
      expandedBullets.push(cleanedB);
    }
  }

  // Also check if `detail` itself was a cramped `·` / `→` chain of 2+ distinct entries
  if (detail && expandedBullets.length === 0 && /\s(?:·|→)\s/.test(detail)) {
    const detailParts = detail
      .split(/\s*(?:·|→)\s*/)
      .map(p => p.trim())
      .filter(Boolean);
    if (detailParts.length >= 2) {
      detail = '';
      expandedBullets.push(...detailParts);
    }
  }

  // Eliminate redundant single-value sub-bullets: promote a single bullet directly to `detail`
  if (expandedBullets.length === 1) {
    if (!detail) {
      detail = expandedBullets[0];
      expandedBullets.length = 0;
    } else {
      detail = `${detail} ${expandedBullets[0]}`.trim();
      expandedBullets.length = 0;
    }
  }

  return {
    label: rawLabel,
    ...(sublabel ? { sublabel } : {}),
    ...(detail ? { detail } : {}),
    ...(expandedBullets.length >= 2 ? { bullets: expandedBullets } : {}),
  };
}

export function formatAssessmentBubbleToMarkdown(
  bubble: ValidatedAssessmentMessageBubble,
  domains?: ReadonlyArray<EngineAssessmentPhase1DomainReport> | null,
): string {
  const fallbackChapter = domains && domains.length > 0 ? domains[0].chapterTitle : undefined;
  const splitHdr = splitBubbleHeadingAndSubtitle(bubble.heading, bubble.subtitle || fallbackChapter);
  const lines: string[] = [
    ...(splitHdr.subtitle
      ? [`### ${splitHdr.heading}`, `#### ${splitHdr.subtitle}`]
      : [`### ${splitHdr.heading}`]),
    '',
    stripEmDashesFromBubbleProse(bubble.overview),
  ];

  if (domains && domains.length > 0 && bubble.mode !== 'feedback_chat' && bubble.mode !== 'clarify_count') {
    const chapterTotal = domains.reduce((acc, item) => acc + item.recommendedQuestionCount, 0);
    lines.push('');
    domains.forEach((d, idx) => {
      const stageLabel = d.stage || 'Practice';
      const formattedTitle = /^domain\s+\d/i.test(d.title)
        ? d.title
        : `Domain ${idx + 1}: ${d.title}`;
      const secTitles = d.sections.map(s => s.title).filter(Boolean);
      const bloomMix = formatDomainBloomInline(d);
      lines.push(
        `${idx + 1}. **${formattedTitle}** (*Suggested: ${d.recommendedQuestionCount} of ${chapterTotal} ${stageLabel} question${chapterTotal === 1 ? '' : 's'}, ${d.bloomBreakdown.length} Bloom level${d.bloomBreakdown.length === 1 ? '' : 's'}*)`,
      );
      secTitles.forEach((secTitle, sIdx) => {
        lines.push(`   - Section ${idx + 1}.${sIdx + 1}: ${secTitle}`);
      });
      if (bloomMix) {
        lines.push(`   - **Bloom Blueprint**: ${bloomMix}`);
      }
      if (d.warnings && d.warnings.length > 0) {
        lines.push(`   - **Coverage Note**: ${stripEmDashesFromBubbleProse(d.warnings[0])}`);
      }
    });
  } else if (bubble.domainsTree && bubble.domainsTree.length > 0) {
    lines.push('');
    bubble.domainsTree.forEach((node, idx) => {
      const formattedTitle = /^domain\s+\d/i.test(node.domainTitle)
        ? node.domainTitle
        : `Domain ${idx + 1}: ${node.domainTitle}`;
      const qSuffix = node.questionCount
        ? ` (*${node.questionCount} planned question${node.questionCount === 1 ? '' : 's'}*)`
        : '';
      lines.push(`${idx + 1}. **${formattedTitle}**${qSuffix}`);
      if (node.sections && node.sections.length > 0) {
        node.sections.forEach((secTitle, sIdx) => {
          lines.push(`   - Section ${idx + 1}.${sIdx + 1}: ${stripEmDashesFromBubbleProse(secTitle)}`);
        });
      }
      if (node.bloomSummary?.trim()) {
        lines.push(
          `   - **Bloom Blueprint**: ${stripEmDashesFromBubbleProse(node.bloomSummary).replace(/\s*·\s*/g, ', ')}`,
        );
      }
    });
  } else {
    const bulletItems =
      bubble.surgicalHighlights && bubble.surgicalHighlights.length > 0
        ? bubble.surgicalHighlights
        : bubble.highlights ?? [];
    if (bulletItems.length > 0) {
      lines.push('');
      for (const h of bulletItems) {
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

export function formatDeterministicAssessmentPhase1Bubble(
  domains: ReadonlyArray<EngineAssessmentPhase1DomainReport>,
  mode: 'input_empty' | 'input_existing' | 'feedback_edit' = 'input_empty',
): string {
  if (!domains?.length) {
    return '### Phase 1: Examinable Domains Blueprint\n\nInspect the Examinable Domains below.';
  }
  const stageLabel = domains[0].stage || 'Practice';
  const chapterLabel = domains[0].chapterTitle || 'Selected Chapter';
  const totalQuestions = domains.reduce((acc, d) => acc + d.recommendedQuestionCount, 0);
  const distinctBlooms = Array.from(
    new Set(domains.flatMap(d => d.bloomBreakdown.map(b => b.bloomLevel))),
  );
  const heading =
    mode === 'feedback_edit'
      ? `Phase 1: Updated ${stageLabel} Examinable Domains`
      : mode === 'input_existing'
        ? `Phase 1: ${stageLabel} Bank Audit & Examinable Domains`
        : `Phase 1: ${stageLabel} Examinable Domains`;
  const overview =
    mode === 'feedback_edit'
      ? `Updated the Phase 1 **${stageLabel}** blueprint in place across **${domains.length} Examinable Domain${domains.length === 1 ? '' : 's'}** (**${totalQuestions} planned question${totalQuestions === 1 ? '' : 's'}** spanning **${distinctBlooms.join(', ')}**).`
      : `Partitioned **"${chapterLabel}"** into **${domains.length} Examinable Domain${domains.length === 1 ? '' : 's'}** totaling **${totalQuestions} planned ${stageLabel} question${totalQuestions === 1 ? '' : 's'}** across **${distinctBlooms.join(', ')}**.`;
  return formatAssessmentBubbleToMarkdown(
    {
      phase: 1,
      mode,
      status: mode === 'feedback_edit' ? 'updated_in_place' : 'awaiting_review',
      heading,
      subtitle: chapterLabel,
      overview,
      domainsTree: [],
      highlights: [],
      surgicalHighlights: [],
      nextActionPrompt: `Click any **Examinable Domain Card** below to inspect its sections, Bloom breakdown, and sample questions in Review Mode, or click **Approve** to generate its ${stageLabel} questions in Phase 2.`,
    },
    domains,
  );
}

export function formatAssessmentPhase1IndentedChatText(
  rawText: string,
  domains: ReadonlyArray<EngineAssessmentPhase1DomainReport> | null | undefined,
): string {
  const text = String(rawText ?? '').trim();
  if (!domains || domains.length === 0) return text;
  if (!text) return formatDeterministicAssessmentPhase1Bubble(domains);
  // If indented Sections / Bloom Blueprint sub-bullets are already present, preserve as-is
  if (/Section\s+\d+\.\d+:/i.test(text) && /\*\*Bloom Blueprint\*\*/i.test(text) && !text.includes('—')) {
    return text;
  }
  const lines = text.split('\n');
  const headingLine = lines.find(l => /^#{1,3}\s+/.test(l.trim()));
  const subtitleLine = lines.find(l => /^####\s+/.test(l.trim()));
  const stageLabel = domains[0].stage || 'Practice';
  const chapterLabel = domains[0].chapterTitle || 'Selected Chapter';
  const rawHeading = headingLine
    ? headingLine.trim().replace(/^#+\s*/, '')
    : `Phase 1: ${stageLabel} Examinable Domains`;
  const splitHdr = splitBubbleHeadingAndSubtitle(
    rawHeading,
    subtitleLine ? subtitleLine.trim().replace(/^#+\s*/, '') : chapterLabel,
  );
  const nonHeadingParagraphs = lines
    .filter(l => {
      const t = l.trim();
      return (
        t.length > 0 &&
        !/^#{1,6}\s+/.test(t) &&
        !/^(?:\d+[.)]|[-*•])\s+/.test(t)
      );
    });
  const overview =
    nonHeadingParagraphs[0] ||
    `Partitioned **"${chapterLabel}"** into **${domains.length} Examinable Domain(s)** totaling **${domains.reduce((a, d) => a + d.recommendedQuestionCount, 0)} planned ${stageLabel} questions**.`;
  const lastPara =
    nonHeadingParagraphs.length > 1
      ? nonHeadingParagraphs[nonHeadingParagraphs.length - 1]
      : `Click any **Examinable Domain Card** below to inspect its sections, Bloom breakdown, and sample questions in Review Mode, or click **Approve** to generate its ${stageLabel} questions in Phase 2.`;
  return formatAssessmentBubbleToMarkdown(
    {
      phase: 1,
      mode: 'input_empty',
      status: 'awaiting_review',
      heading: splitHdr.heading,
      subtitle: splitHdr.subtitle || chapterLabel,
      overview,
      domainsTree: [],
      highlights: [],
      surgicalHighlights: [],
      nextActionPrompt: lastPara,
    },
    domains,
  );
}

/**
 * Builds a structured view model for Practice & Quiz assistant chat bubbles so the UI can render
 * the same crisp divided card layout as Outline Phase bubbles & Proposal cards.
 */
export function buildStructuredAssessmentChatView(
  rawText: string,
  domains?: ReadonlyArray<EngineAssessmentPhase1DomainReport> | null,
  fallbackStage?: AssessmentStage,
): StructuredAssessmentChatView | null {
  const text = String(rawText ?? '').trim();
  if (domains && domains.length > 0) {
    const stageLabel = domains[0].stage || fallbackStage || 'Practice';
    const chapterLabel = domains[0].chapterTitle || 'Selected Chapter';
    const totalQuestions = domains.reduce((acc, d) => acc + d.recommendedQuestionCount, 0);
    const langLabel = normalizeQuestionLanguage(domains[0].questionLanguage);
    const distinctBlooms = Array.from(
      new Set(domains.flatMap(d => d.bloomBreakdown.map(b => b.bloomLevel))),
    );
    const sampleCount = domains[0].questionSamples?.length ?? 0;
    const lines = text.split('\n');
    const headingLine = lines.find(l => /^#{1,3}\s+/.test(l.trim()));
    const subtitleLine = lines.find(l => /^####\s+/.test(l.trim()));
    const isUpdated = /\bupdated\b/i.test(headingLine || '');
    const rawHeading = headingLine
      ? headingLine.trim().replace(/^#+\s*/, '')
      : `Phase 1: ${stageLabel} Examinable Domains`;
    const splitHdr = splitBubbleHeadingAndSubtitle(
      rawHeading,
      subtitleLine ? subtitleLine.trim().replace(/^#+\s*/, '') : chapterLabel,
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
    const overview =
      stripEmDashesFromBubbleProse(paragraphs[0] || '') ||
      `Partitioned **"${chapterLabel}"** into **${domains.length} Examinable Domains** totaling **${totalQuestions} planned ${stageLabel} questions**.`;
    const nextActionPrompt =
      paragraphs.length > 1
        ? stripEmDashesFromBubbleProse(paragraphs[paragraphs.length - 1])
        : `Click any **Examinable Domain Card** below to inspect its sections, Bloom breakdown, and sample questions in Review Mode, or click **Approve** to generate its ${stageLabel} questions in Phase 2.`;
    return {
      heading: splitHdr.heading,
      ...(splitHdr.subtitle ? { subtitle: splitHdr.subtitle } : {}),
      badge: isUpdated ? `${stageLabel} · Updated` : `${stageLabel} · Phase 1`,
      overview,
      summary: [
        `Partitions chapter topics into ${domains.length} thematic Examinable Domain${domains.length === 1 ? '' : 's'}.`,
        `Balances ${distinctBlooms.join(', ')} cognitive tiers across chapter sections.`,
        `Applies ${langLabel} to question stems and options while keeping explanations in English.`,
      ],
      stats: [
        { label: 'Domains', value: String(domains.length) },
        { label: 'Total Questions', value: String(totalQuestions) },
        { label: 'Bloom Levels', value: String(distinctBlooms.length) },
        { label: 'Language', value: langLabel },
        ...(sampleCount > 0
          ? [{ label: 'Style Samples', value: `${sampleCount} ${sampleCount === 1 ? 'File' : 'Files'}` }]
          : []),
      ],
      sectionLabel: 'Examinable Domains Blueprint',
      sectionCountLabel: `${domains.length} Domain${domains.length === 1 ? '' : 's'}, ${totalQuestions} Total Q${totalQuestions === 1 ? '' : 's'} (${langLabel})`,
      items: domains.map((d, idx) => {
        const cleanTitle = /^domain\s+\d/i.test(d.title)
          ? d.title
          : `Domain ${idx + 1}: ${d.title}`;
        const secTitles = d.sections.map(s => s.title).filter(Boolean);
        const bloomMix = formatDomainBloomInline(d);
        const detailParts: string[] = [];
        if (bloomMix) detailParts.push(`Bloom Mix: ${bloomMix}`);
        if (d.warnings && d.warnings.length > 0) {
          detailParts.push(`Audit Note: ${stripEmDashesFromBubbleProse(d.warnings[0])}`);
        }
        const bullets = secTitles.map((secTitle, sIdx) =>
          /^section\s+\d/i.test(secTitle)
            ? stripEmDashesFromBubbleProse(secTitle)
            : `Section ${idx + 1}.${sIdx + 1}: ${stripEmDashesFromBubbleProse(secTitle)}`,
        );
        return normalizeStructuredChatItem({
          label: cleanTitle,
          sublabel: `Suggested Share: ${d.recommendedQuestionCount} of ${totalQuestions} ${stageLabel} Questions (${d.bloomBreakdown.length} Bloom Level${d.bloomBreakdown.length === 1 ? '' : 's'})`,
          ...(detailParts.length > 0 ? { detail: detailParts.join('. ') } : {}),
          bullets,
        });
      }),
      nextActionPrompt,
    };
  }

  // Match structured Practice / Quiz clarification, consultation, or surgical headings
  if (
    !/^###\s+(?:Phase\s*[12]\s*:\s*(?:Required Question Count|Question Count|(?:Updated\s+)?(?:Practice|Quiz)\b|Diagnostic\b)|(?:Practice|Quiz)\s+(?:Phase\s*[12]|Diagnostic|Surgical)\b|Phase\s*[12]\s+Diagnostic\b)/im.test(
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
        items.push({
          label: splitBold[1].trim(),
          detail: splitBold[2].trim(),
        });
      } else {
        items.push({ label: body.replace(/^\*\*|\*\*$/g, '').trim() });
      }
      continue;
    }
    paragraphs.push(trimmed);
  }

  if (!heading || !paragraphs[0]) return null;
  const splitHdr = splitBubbleHeadingAndSubtitle(heading, explicitSubtitle);
  const isQuestionCountGate = /Required Question Count/i.test(heading);
  const isDomainCountPrompt = /^Phase\s*2\s*:\s*Question Count/i.test(heading);
  const isSurgical = /Surgical/i.test(heading);
  const isDiagnostic = /Diagnostic/i.test(heading);
  const stageInText: AssessmentStage =
    /\bQuiz\b/i.test(heading) || /\bQuiz\s+questions?\b/i.test(paragraphs[0])
      ? 'Quiz'
      : /\bPractice\b/i.test(heading) || /\bPractice\s+questions?\b/i.test(paragraphs[0])
        ? 'Practice'
        : fallbackStage || 'Practice';
  const normalizedItems = items.map(normalizeStructuredChatItem);

  return {
    heading: splitHdr.heading,
    ...(splitHdr.subtitle ? { subtitle: splitHdr.subtitle } : {}),
    badge: isQuestionCountGate
      ? `${stageInText} · Input Needed`
      : isDomainCountPrompt
        ? `${stageInText} · Phase 2 Setup`
      : isSurgical
        ? `${stageInText} · Surgical`
        : isDiagnostic
          ? `${stageInText} · Consultation`
          : stageInText,
    overview: stripEmDashesFromBubbleProse(paragraphs[0]),
    ...(normalizedItems.length > 0
      ? {
          sectionLabel: isQuestionCountGate
            ? 'Chapter Scope & Total Allocation'
            : isDomainCountPrompt
              ? 'Suggested Domain Allocation'
            : isSurgical
              ? 'Surgical Scope'
              : 'Key Assessment Highlights',
          sectionCountLabel: `${normalizedItems.length} Item${normalizedItems.length === 1 ? '' : 's'}`,
        }
      : {}),
    items: normalizedItems,
    ...(paragraphs.length > 1
      ? { nextActionPrompt: stripEmDashesFromBubbleProse(paragraphs[paragraphs.length - 1]) }
      : {}),
  };
}

export function parseAssessmentMessageBubble(
  rawText: string,
  domains?: ReadonlyArray<EngineAssessmentPhase1DomainReport> | null,
): { bubble: ValidatedAssessmentMessageBubble | null; markdown: string | null } {
  const extracted = extractAuraMessageBubbleEnvelope(String(rawText ?? ''));
  if (extracted.inner || extracted.parsedJson) {
    try {
      const parsed =
        extracted.parsedJson ??
        JSON.parse(sanitizeJsonStringWithInnerQuoteRepair(extracted.inner));
      const validated = AssessmentMessageBubbleSchema.safeParse(parsed);
      if (validated.success) {
        return {
          bubble: validated.data,
          markdown: formatAssessmentBubbleToMarkdown(validated.data, domains),
        };
      }
      const recovered = recoverBubblePayloadFromMalformedJson(extracted.inner);
      if (recovered) {
        const fallbackBubble: ValidatedAssessmentMessageBubble = {
          phase: 1,
          mode: 'input_empty',
          status: 'awaiting_review',
          heading: String(recovered.heading || 'Phase 1: Examinable Domains'),
          subtitle: typeof recovered.subtitle === 'string' ? recovered.subtitle : '',
          overview: String(recovered.overview || 'Inspect the Examinable Domains below.'),
          domainsTree: [],
          highlights: Array.isArray(recovered.highlights) ? recovered.highlights : [],
          surgicalHighlights: [],
          nextActionPrompt: typeof recovered.nextActionPrompt === 'string' ? recovered.nextActionPrompt : '',
        };
        return {
          bubble: fallbackBubble,
          markdown: formatAssessmentBubbleToMarkdown(fallbackBubble, domains),
        };
      }
    } catch {
      // Fall through to deterministic summary if domains exist
    }
  }
  if (domains && domains.length > 0) {
    const stageLabel = domains[0].stage || 'Practice';
    const chapterLabel = domains[0].chapterTitle || 'Selected Chapter';
    const totalQuestions = domains.reduce((acc, d) => acc + d.recommendedQuestionCount, 0);
    const distinctBlooms = Array.from(
      new Set(domains.flatMap(d => d.bloomBreakdown.map(b => b.bloomLevel))),
    );
    const fallback: ValidatedAssessmentMessageBubble = {
      phase: 1,
      mode: 'input_empty',
      status: 'awaiting_review',
      heading: `Phase 1: ${stageLabel} Examinable Domains`,
      subtitle: chapterLabel,
      overview: `Partitioned **"${chapterLabel}"** into **${domains.length} Examinable Domain${domains.length === 1 ? '' : 's'}** totaling **${totalQuestions} planned ${stageLabel} question${totalQuestions === 1 ? '' : 's'}** across **${distinctBlooms.join(', ')}**.`,
      domainsTree: [],
      highlights: domains.map((d, idx) => ({
        label: `Domain ${idx + 1}: ${d.title}`,
        summary: `${d.sections.length} section(s), ${d.recommendedQuestionCount} planned question(s) across ${d.bloomBreakdown.length} Bloom level(s).`,
      })),
      surgicalHighlights: [],
      nextActionPrompt: `Click any **Examinable Domain Card** below to inspect its sections, Bloom breakdown, and sample questions in Review Mode, or click **Approve** to generate its ${stageLabel} questions in Phase 2.`,
    };
    return {
      bubble: fallback,
      markdown: formatAssessmentBubbleToMarkdown(fallback, domains),
    };
  }
  return { bubble: null, markdown: null };
}

function ensureMinimumTwoDomainSections(
  domainTitle: string,
  rawSections: unknown,
  sourceTopics: string[],
): EngineAssessmentCardSection[] {
  const parsed: EngineAssessmentCardSection[] = Array.isArray(rawSections)
    ? rawSections
        .map((s: any) => {
          if (!s || typeof s !== 'object') return null;
          const title = String(s.title ?? '').trim();
          if (!title) return null;
          const items = Array.isArray(s.items)
            ? s.items.map((it: unknown) => String(it ?? '').trim()).filter(Boolean)
            : undefined;
          return { title, ...(items && items.length > 0 ? { items } : {}) };
        })
        .filter((x): x is EngineAssessmentCardSection => Boolean(x))
    : [];
  if (parsed.length >= 2) return parsed.slice(0, 5);
  if (parsed.length === 1) {
    return [
      parsed[0],
      {
        title:
          sourceTopics[1] && sourceTopics[1].toLowerCase() !== parsed[0].title.toLowerCase()
            ? sourceTopics[1]
            : `Applied Mechanisms and Problem Solving in ${domainTitle}`,
        items: [`Applying ${domainTitle} principles and distinguishing common misconceptions`],
      },
    ];
  }
  return [
    {
      title: `Core Structure and Principles of ${domainTitle}`,
      items: [`Key definitions, components, and relationships in ${domainTitle}`],
    },
    {
      title: `Functional Applications and Analysis in ${domainTitle}`,
      items: [`Applying ${domainTitle} rules and diagnosing common errors`],
    },
  ];
}

function parseBloomBreakdownList(
  rawList: unknown,
  domainTitle: string,
  stage: AssessmentStage,
): EngineAssessmentBloomTierPlan[] {
  const parsed: EngineAssessmentBloomTierPlan[] = Array.isArray(rawList)
    ? rawList
        .map((item: any) => {
          if (!item || typeof item !== 'object') return null;
          const bloomLevel =
            normalizeQuestionBloomType(
              item.bloomLevel ?? item.bloom ?? item.level ?? item.type ?? 'Understand',
            ) ?? 'Understand';
          const rawCount = Number(item.questionCount ?? item.count ?? 1);
          const questionCount = Number.isFinite(rawCount) && rawCount >= 1 ? Math.min(50, Math.round(rawCount)) : 1;
          const formats =
            String(item.formats ?? item.questionFormat ?? item.format ?? 'Standard 4-Option MCQ').trim() ||
            'Standard 4-Option MCQ';
          const whatIsAssessed =
            String(
              item.whatIsAssessed ??
                item.assessed ??
                item.focus ??
                item.conceptsAssessed ??
                `Assesses ${bloomLevel.toLowerCase()}-level mastery of ${domainTitle}.`,
            ).trim();
          const understandingProbed =
            String(
              item.understandingProbed ??
                item.understanding ??
                item.misconception ??
                item.cognitiveTarget ??
                `Probes conceptual precision and guards against common misconceptions in ${domainTitle}.`,
            ).trim();
          const rawSamples = Array.isArray(item.sampleQuestions)
            ? item.sampleQuestions
            : Array.isArray(item.examples)
              ? item.examples
              : typeof item.sampleQuestion === 'string'
                ? [item.sampleQuestion]
                : [];
          const sampleQuestions = rawSamples
            .map((s: unknown) => String(s ?? '').trim())
            .filter(Boolean)
            .slice(0, 3);
          return {
            bloomLevel,
            questionCount,
            formats,
            whatIsAssessed,
            understandingProbed,
            sampleQuestions:
              sampleQuestions.length > 0
                ? sampleQuestions
                : [`Sample ${bloomLevel} question stem targeting ${domainTitle}.`],
          };
        })
        .filter((x): x is EngineAssessmentBloomTierPlan => Boolean(x))
    : [];

  if (parsed.length > 0) return parsed;
  return stage === 'Quiz'
    ? [
        {
          bloomLevel: 'Understand',
          questionCount: 1,
          formats: '1 True/False or Odd-One-Out',
          whatIsAssessed: `Core conceptual distinctions and boundary conditions in ${domainTitle}.`,
          understandingProbed: `Tests whether learners distinguish valid ${domainTitle} principles from sibling-concept confusions.`,
          sampleQuestions: [`Which statement accurately distinguishes the primary role of ${domainTitle}?`],
        },
        {
          bloomLevel: 'Apply',
          questionCount: 2,
          formats: '2 Standard 4-Option MCQs',
          whatIsAssessed: `Applying ${domainTitle} rules, relationships, or calculations to novel scenarios.`,
          understandingProbed: `Assesses independent transfer without step-by-step scaffolding.`,
          sampleQuestions: [`In a novel scenario involving ${domainTitle}, what outcome occurs when key conditions change?`],
        },
        {
          bloomLevel: 'Analyze',
          questionCount: 1,
          formats: '1 Standard 4-Option MCQ',
          whatIsAssessed: `Multi-step reasoning and error diagnosis within ${domainTitle}.`,
          understandingProbed: `Separates deep structural understanding from surface memorization.`,
          sampleQuestions: [`Which factor best explains the observed change in ${domainTitle}?`],
        },
      ]
    : [
        {
          bloomLevel: 'Remember',
          questionCount: 1,
          formats: '1 Standard 4-Option MCQ',
          whatIsAssessed: `Essential terminology and structural components of ${domainTitle}.`,
          understandingProbed: `Confirms foundational recall of core facts in ${domainTitle}.`,
          sampleQuestions: [`Which component is a primary part of ${domainTitle}?`],
        },
        {
          bloomLevel: 'Understand',
          questionCount: 2,
          formats: '1 Standard 4-Option MCQ, 1 True/False',
          whatIsAssessed: `Functional relationships, classifications, and cause-effect links in ${domainTitle}.`,
          understandingProbed: `Checks whether learners grasp how and why ${domainTitle} works.`,
          sampleQuestions: [`Why is ${domainTitle} essential to the overall chapter process?`],
        },
        {
          bloomLevel: 'Apply',
          questionCount: 2,
          formats: '2 Standard 4-Option MCQs',
          whatIsAssessed: `Direct skill execution and scenario application in ${domainTitle}.`,
          understandingProbed: `Targets common procedural or conceptual slip-ups during practice.`,
          sampleQuestions: [`How should the principle of ${domainTitle} be applied in this situation?`],
        },
        {
          bloomLevel: 'Analyze',
          questionCount: 1,
          formats: '1 Odd-One-Out or Standard 4-Option MCQ',
          whatIsAssessed: `Comparing mechanisms and diagnosing misconceptions in ${domainTitle}.`,
          understandingProbed: `Verifies learners can spot subtle errors and structural differences.`,
          sampleQuestions: [`Which option does NOT share the same functional relationship within ${domainTitle}?`],
        },
      ];
}

export function adjustDomainQuestionCountAndBloom(
  domain: EngineAssessmentPhase1DomainReport,
  targetCount: number,
  options?: { allowZero?: boolean },
): EngineAssessmentPhase1DomainReport {
  const roundedTarget = Math.round(targetCount);
  if (options?.allowZero && roundedTarget <= 0) {
    return {
      ...domain,
      recommendedQuestionCount: 0,
      subtitle: `${domain.stage} Examinable Domain • ${domain.sections.length} Sections • 0 Suggested Questions`,
      bloomBreakdown: [],
    };
  }
  const safeTarget = Math.max(1, roundedTarget);
  if (
    domain.recommendedQuestionCount === safeTarget &&
    domain.bloomBreakdown.reduce((acc, b) => acc + b.questionCount, 0) === safeTarget
  ) {
    return domain;
  }

  let tiers = domain.bloomBreakdown.map(t => ({ ...t }));
  if (tiers.length > safeTarget) {
    tiers = tiers.slice(0, safeTarget).map(t => ({ ...t, questionCount: 1 }));
  } else if (tiers.length > 0) {
    const currentSum = tiers.reduce((acc, b) => acc + Math.max(1, b.questionCount), 0);
    const scaled = tiers.map(t =>
      Math.max(1, Math.round((Math.max(1, t.questionCount) / Math.max(1, currentSum)) * safeTarget)),
    );
    let sum = scaled.reduce((a, b) => a + b, 0);
    let guard = 0;
    while (sum > safeTarget && guard < 100) {
      guard += 1;
      let maxIdx = 0;
      for (let i = 1; i < scaled.length; i++) {
        if (scaled[i] > scaled[maxIdx]) maxIdx = i;
      }
      if (scaled[maxIdx] <= 1) break;
      scaled[maxIdx] -= 1;
      sum -= 1;
    }
    let idx = 0;
    while (sum < safeTarget && guard < 200) {
      guard += 1;
      scaled[idx % scaled.length] += 1;
      sum += 1;
      idx += 1;
    }
    tiers = tiers.map((t, i) => ({ ...t, questionCount: scaled[i] }));
  }

  return {
    ...domain,
    recommendedQuestionCount: safeTarget,
    subtitle: `${domain.stage} Examinable Domain • ${domain.sections.length} Sections • ${safeTarget} Suggested Question${safeTarget === 1 ? '' : 's'}`,
    bloomBreakdown: tiers,
  };
}

export function reconcileAssessmentDomainsQuestionCount(
  domains: ReadonlyArray<EngineAssessmentPhase1DomainReport>,
  requested?: RequestedAssessmentQuestionCount | null,
): EngineAssessmentPhase1DomainReport[] {
  if (!requested || domains.length === 0) return [...domains];
  const reqCount = Math.max(1, Math.round(requested.count));

  // Allocate chapter total `reqCount` across all domains as suggested shares
  const working =
    reqCount >= 2 && reqCount < domains.length
      ? domains.slice(0, reqCount).map(d => ({ ...d }))
      : domains.map(d => ({ ...d }));
  if (reqCount < working.length) {
    return working.map(d => adjustDomainQuestionCountAndBloom(d, 1));
  }

  const rawSum = working.reduce((acc, d) => acc + Math.max(1, d.recommendedQuestionCount), 0);
  if (rawSum === reqCount) {
    return working.map(d => adjustDomainQuestionCountAndBloom(d, d.recommendedQuestionCount));
  }

  const counts = working.map(d =>
    Math.max(
      1,
      Math.round((Math.max(1, d.recommendedQuestionCount) / Math.max(1, rawSum)) * reqCount),
    ),
  );
  let sum = counts.reduce((a, b) => a + b, 0);
  let guard = 0;
  while (sum > reqCount && guard < 200) {
    guard += 1;
    let maxIdx = 0;
    for (let i = 1; i < counts.length; i++) {
      if (counts[i] > counts[maxIdx]) maxIdx = i;
    }
    if (counts[maxIdx] <= 1) break;
    counts[maxIdx] -= 1;
    sum -= 1;
  }
  let idx = 0;
  while (sum < reqCount && guard < 200) {
    guard += 1;
    counts[idx % counts.length] += 1;
    sum += 1;
    idx += 1;
  }
  return working.map((d, i) => adjustDomainQuestionCountAndBloom(d, counts[i]));
}

/**
 * Subtracts `chosenCount` (plus any already-locked sibling domain counts) from the chapter total T
 * and reallocates the remaining questions proportionally across the unassigned domains.
 */
export function reallocateAssessmentDomainsAfterSelection(
  domains: ReadonlyArray<EngineAssessmentPhase1DomainReport>,
  chosenTarget: { id?: string; title?: string },
  chosenCount: number,
  lockedDomainIds?: ReadonlyArray<string>,
): EngineAssessmentPhase1DomainReport[] {
  if (domains.length === 0) return [];
  const normChosenTitle = String(chosenTarget.title ?? '').trim().toLowerCase();
  let chosenIndex = domains.findIndex(d => chosenTarget.id && d.id === chosenTarget.id);
  if (chosenIndex < 0 && normChosenTitle) {
    chosenIndex = domains.findIndex(d => d.title.trim().toLowerCase() === normChosenTitle);
  }
  if (chosenIndex < 0) return [...domains];

  const chosenRaw = domains[chosenIndex];
  const safeChosenCount = Math.max(1, Math.round(chosenCount));
  const updatedChosen = adjustDomainQuestionCountAndBloom(chosenRaw, safeChosenCount);
  const lockedSet = new Set(
    (lockedDomainIds ?? []).filter(id => Boolean(id) && id !== chosenRaw.id),
  );
  const chapterTotal = domains.reduce(
    (sum, d) => sum + Math.max(0, Math.round(Number(d.recommendedQuestionCount) || 0)),
    0,
  );

  const unlockedIndices: number[] = [];
  let lockedSum = 0;
  domains.forEach((d, idx) => {
    if (idx === chosenIndex) return;
    if (lockedSet.has(d.id)) {
      lockedSum += Math.max(0, Math.round(Number(d.recommendedQuestionCount) || 0));
    } else {
      unlockedIndices.push(idx);
    }
  });

  if (unlockedIndices.length === 0) {
    return domains.map((d, idx) => (idx === chosenIndex ? updatedChosen : d));
  }

  const remainingPool = Math.max(0, chapterTotal - lockedSum - safeChosenCount);
  const allocatedByIndex = new Map<number, EngineAssessmentPhase1DomainReport>();

  if (remainingPool === 0) {
    for (const idx of unlockedIndices) {
      allocatedByIndex.set(idx, adjustDomainQuestionCountAndBloom(domains[idx], 0, { allowZero: true }));
    }
  } else if (remainingPool < unlockedIndices.length) {
    const ranked = [...unlockedIndices].sort((a, b) => {
      const diff =
        (Number(domains[b].recommendedQuestionCount) || 0) -
        (Number(domains[a].recommendedQuestionCount) || 0);
      return diff !== 0 ? diff : a - b;
    });
    ranked.forEach((idx, rank) => {
      allocatedByIndex.set(
        idx,
        rank < remainingPool
          ? adjustDomainQuestionCountAndBloom(domains[idx], 1)
          : adjustDomainQuestionCountAndBloom(domains[idx], 0, { allowZero: true }),
      );
    });
  } else {
    const unlockedDomains = unlockedIndices.map(idx => domains[idx]);
    const rawSum = unlockedDomains.reduce(
      (acc, d) => acc + Math.max(1, Number(d.recommendedQuestionCount) || 1),
      0,
    );
    const counts = unlockedDomains.map(d =>
      Math.max(
        1,
        Math.round(
          (Math.max(1, Number(d.recommendedQuestionCount) || 1) / Math.max(1, rawSum)) *
            remainingPool,
        ),
      ),
    );
    let sum = counts.reduce((a, b) => a + b, 0);
    let guard = 0;
    while (sum > remainingPool && guard < 200) {
      guard += 1;
      let maxIdx = 0;
      for (let i = 1; i < counts.length; i++) {
        if (counts[i] > counts[maxIdx]) maxIdx = i;
      }
      if (counts[maxIdx] <= 1) break;
      counts[maxIdx] -= 1;
      sum -= 1;
    }
    let cursor = 0;
    while (sum < remainingPool && guard < 200) {
      guard += 1;
      counts[cursor % counts.length] += 1;
      sum += 1;
      cursor += 1;
    }
    unlockedIndices.forEach((idx, k) => {
      allocatedByIndex.set(idx, adjustDomainQuestionCountAndBloom(domains[idx], counts[k]));
    });
  }

  return domains.map((d, idx) =>
    idx === chosenIndex ? updatedChosen : allocatedByIndex.get(idx) ?? d,
  );
}

export function parseAssessmentPhase1Domains(
  rawText: string,
  defaults?: {
    stage?: AssessmentStage;
    chapterId?: string | null;
    chapterTitle?: string | null;
    questionLanguage?: string | null;
    questionSamples?: ReadonlyArray<EngineAssessmentQuestionSample> | null;
    requestedQuestionCount?: RequestedAssessmentQuestionCount | null;
    allowSingleDomain?: boolean;
  },
): EngineAssessmentPhase1DomainReport[] {
  const match = String(rawText ?? '').match(AURA_ASSESSMENT_PHASE1_TAG_RE);
  if (!match?.[1]) return [];
  const rawBlock = match[1].replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  if (!rawBlock) return [];

  try {
    const repaired = sanitizeJsonStringWithInnerQuoteRepair(rawBlock);
    const parsed = JSON.parse(repaired) as Record<string, any> | any[];
    const parsedRecord = !Array.isArray(parsed) && parsed && typeof parsed === 'object' ? parsed : null;
    const rawDomains = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsedRecord?.domains)
        ? parsedRecord.domains
        : [];
    if (rawDomains.length === 0) return [];

    const stage: AssessmentStage =
      defaults?.stage ??
      (String((parsed as any)?.stage ?? '').trim().toLowerCase() === 'quiz' ? 'Quiz' : 'Practice');
    const fallbackChapterTitle =
      String((parsed as any)?.chapterTitle ?? defaults?.chapterTitle ?? 'Selected Chapter').trim() ||
      'Selected Chapter';
    const fallbackChapterId =
      typeof ((parsed as any)?.chapterId ?? defaults?.chapterId) === 'string' &&
      String((parsed as any)?.chapterId ?? defaults?.chapterId).trim()
        ? String((parsed as any)?.chapterId ?? defaults?.chapterId).trim()
        : undefined;

    const domains: EngineAssessmentPhase1DomainReport[] = [];
    rawDomains.forEach((raw: any, idx: number) => {
      if (!raw || typeof raw !== 'object') return;
      const title = String(raw.title ?? raw.domain ?? raw.name ?? `Domain ${idx + 1}`).trim();
      if (!title) return;
      const id =
        String(raw.id ?? raw.domainId ?? `domain-${idx + 1}`)
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, '-') || `domain-${idx + 1}`;
      const sourceTopics = Array.isArray(raw.sourceTopics)
        ? raw.sourceTopics.map((t: unknown) => String(t ?? '').trim()).filter(Boolean)
        : [];
      const alignedObjectives = Array.isArray(raw.alignedObjectives)
        ? raw.alignedObjectives.map((o: unknown) => String(o ?? '').trim()).filter(Boolean)
        : [];
      const sections = ensureMinimumTwoDomainSections(title, raw.sections, sourceTopics);
      const bloomBreakdown = parseBloomBreakdownList(
        raw.bloomBreakdown ?? raw.breakdown ?? raw.bloomTaxonomy,
        title,
        stage,
      );
      const sumFromBloom = bloomBreakdown.reduce((acc, b) => acc + b.questionCount, 0);
      const rawRecommended = Number(raw.recommendedQuestionCount ?? raw.questionCount ?? sumFromBloom);
      const recommendedQuestionCount =
        Number.isFinite(rawRecommended) && rawRecommended >= 1
          ? Math.min(100, Math.round(rawRecommended))
          : Math.max(3, sumFromBloom);
      const description =
        String(
          raw.description ??
            (Array.isArray(raw.summary) && raw.summary[0] ? raw.summary[0] : '') ??
            `Examinable domain covering ${sections.map(s => s.title).join(', ')} within "${fallbackChapterTitle}".`,
        ).trim();
      const summary = Array.isArray(raw.summary)
        ? raw.summary.map((s: unknown) => String(s ?? '').trim()).filter(Boolean)
        : [description];
      const warnings = Array.isArray(raw.warnings)
        ? raw.warnings.map((w: unknown) => String(w ?? '').trim()).filter(Boolean)
        : [];
      const questionMixSummary =
        typeof raw.questionMixSummary === 'string' && raw.questionMixSummary.trim()
          ? raw.questionMixSummary.trim()
          : undefined;

      const resolvedLanguage = normalizeQuestionLanguage(
        raw.questionLanguage ?? parsedRecord?.questionLanguage ?? defaults?.questionLanguage,
      );
      const resolvedSamples: EngineAssessmentQuestionSample[] = Array.isArray(raw.questionSamples)
        ? raw.questionSamples
            .filter((s: any) => s && typeof s.excerpt === 'string' && s.excerpt.trim())
            .map((s: any) => ({ name: String(s.name || 'Sample').trim(), excerpt: s.excerpt.trim() }))
        : defaults?.questionSamples
          ? defaults.questionSamples
              .filter(s => s && s.excerpt.trim())
              .map(s => ({ name: s.name, excerpt: s.excerpt }))
          : [];

       domains.push({
         id,
         stage,
         ...(fallbackChapterId ? { chapterId: fallbackChapterId } : {}),
         chapterTitle: String(raw.chapterTitle ?? fallbackChapterTitle).trim() || fallbackChapterTitle,
         title,
         subtitle:
           typeof raw.subtitle === 'string' && raw.subtitle.trim()
             ? raw.subtitle.trim()
             : `${stage} Examinable Domain • ${sections.length} Sections • ${recommendedQuestionCount} Suggested Questions`,
         description,
         summary: summary.length > 0 ? summary : [description],
         sourceTopics,
         alignedObjectives,
         recommendedQuestionCount,
        questionLanguage: resolvedLanguage,
        ...(resolvedSamples.length > 0 ? { questionSamples: resolvedSamples } : {}),
        ...(questionMixSummary ? { questionMixSummary } : {}),
        sections,
        bloomBreakdown,
        warnings,
      });
    });

    // Enforce >= 2 Examinable Domains when chapter content exists and model collapsed into 1 large Domain
    if (
      domains.length === 1 &&
      domains[0].sections.length >= 2 &&
      !defaults?.allowSingleDomain &&
      defaults?.requestedQuestionCount?.count !== 1
    ) {
      const single = domains[0];
      const mid = Math.ceil(single.sections.length / 2);
      const firstSecs = ensureMinimumTwoDomainSections(single.sections[0].title, single.sections.slice(0, mid), single.sourceTopics);
      const secondSecs = ensureMinimumTwoDomainSections(
        single.sections[mid]?.title || `Applied ${single.title}`,
        single.sections.slice(mid),
        single.sourceTopics,
      );
      return reconcileAssessmentDomainsQuestionCount([
        {
          ...single,
          id: 'domain-1',
          title: single.sections[0].title,
          sections: firstSecs,
        },
        {
          ...single,
          id: 'domain-2',
          title: single.sections[mid]?.title || `Applied ${single.title}`,
          sections: secondSecs,
        },
      ], defaults?.requestedQuestionCount);
    }

    return reconcileAssessmentDomainsQuestionCount(domains, defaults?.requestedQuestionCount);
  } catch {
    return [];
  }
}

export function mergeEditedAssessmentPhase1Domains(
  existingDomains: ReadonlyArray<EngineAssessmentPhase1DomainReport>,
  incomingDomains: ReadonlyArray<EngineAssessmentPhase1DomainReport>,
  activeDomainId?: string | null,
  activeDomainTitle?: string | null,
): EngineAssessmentPhase1DomainReport[] {
  if (existingDomains.length === 0) return [...incomingDomains];
  if (incomingDomains.length === 0) return [...existingDomains];
  if (incomingDomains.length >= existingDomains.length && !activeDomainId && !activeDomainTitle) {
    return [...incomingDomains];
  }
  const norm = (s?: string | null) => String(s ?? '').trim().toLowerCase();
  const updated = existingDomains.map(d => ({ ...d }));
  for (const inc of incomingDomains) {
    let idx = updated.findIndex(
      d => d.id === inc.id || norm(d.title) === norm(inc.title),
    );
    if (idx < 0 && incomingDomains.length === 1 && (activeDomainId || activeDomainTitle)) {
      idx = updated.findIndex(
        d =>
          (activeDomainId && d.id === activeDomainId) ||
          (activeDomainTitle && norm(d.title) === norm(activeDomainTitle)),
      );
    }
    if (idx >= 0) {
      updated[idx] = {
        ...inc,
        id: updated[idx].id,
      };
    } else {
      updated.push(inc);
    }
  }
  return updated;
}

/**
 * Formats the active Chapter's `description`, `objectives`, `prerequisites`, and every Topic's
 * Outline `content` + `comment` (from headers and segments) for Phase 1 & Phase 2 prompts.
 */
export function formatChapterOutlineContentAndCommentsForAssessment(
  status?: EngineAssessmentSourceStatus | null,
  options?: {
    chapterTitle?: string | null;
    filterTopicTitles?: ReadonlyArray<string>;
    maxChars?: number;
  },
): string {
  if (!status) return 'No structured Chapter Outline content/comment snapshot provided.';
  const maxChars = options?.maxChars ?? 14000;
  const lines: string[] = [];
  const chTitle = options?.chapterTitle || 'Selected Chapter';
  lines.push(`CHAPTER CURRICULUM CONTENT & DOWNSTREAM DIRECTIVES ("${chTitle}"):`);
  if (status.chapterDescription?.trim()) {
    lines.push(`- Chapter Description: ${status.chapterDescription.trim()}`);
  }
  if (status.chapterObjectives && status.chapterObjectives.length > 0) {
    lines.push('- Chapter Learning Objectives:');
    status.chapterObjectives.forEach((obj, idx) => {
      lines.push(`  ${idx + 1}. ${obj}`);
    });
  }
  if (status.chapterPrerequisites && status.chapterPrerequisites.length > 0) {
    lines.push(`- Chapter Prerequisites: ${status.chapterPrerequisites.join(' | ')}`);
  }

  const allTopics: EngineAssessmentChapterTopicContent[] = Array.isArray(status.chapterTopicContents)
    ? status.chapterTopicContents
    : [];
  const filterSet =
    options?.filterTopicTitles && options.filterTopicTitles.length > 0
      ? new Set(options.filterTopicTitles.map(t => t.trim().toLowerCase()).filter(Boolean))
      : null;
  const prioritizedTopics = filterSet
    ? [
        ...allTopics.filter(tp =>
          Array.from(filterSet).some(
            ft => tp.title.trim().toLowerCase().includes(ft) || ft.includes(tp.title.trim().toLowerCase()),
          ),
        ),
        ...allTopics.filter(
          tp =>
            !Array.from(filterSet).some(
              ft => tp.title.trim().toLowerCase().includes(ft) || ft.includes(tp.title.trim().toLowerCase()),
            ),
        ),
      ]
    : allTopics;

  if (prioritizedTopics.length === 0) {
    lines.push('- Topics: Inspect `context.target.chapterTopics`, `crossStageDigests`, and attached files.');
    return lines.join('\n').slice(0, maxChars);
  }

  lines.push(`- Chapter Topics (${allTopics.length} total — full content & assessment directives):`);
  for (let i = 0; i < prioritizedTopics.length; i++) {
    const tp = prioritizedTopics[i];
    const isPrimary =
      !filterSet ||
      Array.from(filterSet).some(
        ft => tp.title.trim().toLowerCase().includes(ft) || ft.includes(tp.title.trim().toLowerCase()),
      );
    lines.push(`\n  [Topic ${i + 1}: "${tp.title}"${filterSet ? (isPrimary ? ' — PRIMARY TARGET DOMAIN SOURCE' : ' — Sibling Chapter Context') : ''}]`);
    const headers = Array.isArray(tp.headers) ? tp.headers : [];
    const segments = Array.isArray(tp.segments) ? tp.segments : [];
    if (headers.length > 0) {
      for (const h of headers) {
        const snippetCap = isPrimary ? 2200 : 450;
        const cText = String(h.content ?? '').trim().slice(0, snippetCap);
        const cmText = String(h.comment ?? '').trim().slice(0, isPrimary ? 900 : 300);
        lines.push(`    • Header "${h.title}":`);
        if (cText) lines.push(`      Content: ${cText}`);
        if (cmText) lines.push(`      Directive (Comment): ${cmText}`);
      }
    } else if (segments.length > 0) {
      for (const s of segments) {
        const snippetCap = isPrimary ? 1800 : 400;
        const cText = String(s.content ?? '').trim().slice(0, snippetCap);
        const cmText = String(s.comment ?? '').trim().slice(0, isPrimary ? 800 : 250);
        lines.push(`    • Segment "${s.title}":`);
        if (cText) lines.push(`      Content: ${cText}`);
        if (cmText) lines.push(`      Directive (Comment): ${cmText}`);
      }
    }
    if (lines.join('\n').length >= maxChars) break;
  }

  return lines.join('\n').slice(0, maxChars);
}

/**
 * Builds the deterministic Phase 2 generation refinedPrompt + proposal breakdown from an
 * approved Phase 1 Examinable Domain report + the Chapter's Topic `content` & `comment`.
 */
export function buildAssessmentPhase2GenerationSpec(
  domain: EngineAssessmentPhase1DomainReport,
  status?: EngineAssessmentSourceStatus | null,
  existingQuestions?: ReadonlyArray<Record<string, any>>,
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
  const stage = domain.stage || 'Practice';
  const questionLanguage = normalizeQuestionLanguage(
    domain.questionLanguage ?? status?.questionLanguage,
  );
  const effectiveSamples =
    domain.questionSamples && domain.questionSamples.length > 0
      ? domain.questionSamples
      : status?.questionSamples ?? [];
  const samplesDirective = formatQuestionSamplesDirective(effectiveSamples);
  const domainSlug = domain.id.replace(/[^a-z0-9_]+/gi, '_').toLowerCase();
  const chapterBlock = formatChapterOutlineContentAndCommentsForAssessment(status, {
    chapterTitle: domain.chapterTitle,
    filterTopicTitles: domain.sourceTopics,
    maxChars: 11000,
  });
  const existingOtherQuestions = (existingQuestions ?? []).filter(
    q => !String(q?.id ?? '').toLowerCase().startsWith(`q_${domainSlug}_`),
  );
  const existingStemsSummary =
    existingOtherQuestions.length > 0
      ? [
          `EXISTING CHAPTER ${stage.toUpperCase()} QUESTIONS FROM OTHER DOMAINS (DO NOT DUPLICATE OR CUE THESE ${existingOtherQuestions.length} STEMS):`,
          ...existingOtherQuestions
            .slice(0, 20)
            .map((q, idx) => `  - [${q.id || idx + 1}] (${q.type || 'MCQ'}): ${String(q.question ?? '').slice(0, 140)}`),
        ].join('\n')
      : '';

  const bloomLines = domain.bloomBreakdown.map(
    b =>
      `  - ${b.bloomLevel} (${b.questionCount} question${b.questionCount === 1 ? '' : 's'} — ${b.formats}): Assess: ${b.whatIsAssessed} | Understanding probed: ${b.understandingProbed} | Example stem style: "${b.sampleQuestions[0] ?? ''}"`,
  );

  const refinedPrompt = [
    `APPROVED PHASE 1 EXAMINABLE DOMAIN FOR ${stage.toUpperCase()} QUESTION GENERATION (PHASE 2):`,
    `- Chapter: "${domain.chapterTitle}"`,
    `- Approved Examinable Domain: "${domain.title}" [id: ${domain.id}]`,
    `- Domain Description: ${domain.description}`,
    `- Domain Thematic Sections (${domain.sections.length}): ${domain.sections
      .map(s => `${s.title}${s.items?.length ? ` (${s.items.join('; ')})` : ''}`)
      .join(' | ')}`,
    `- Total Questions to Generate for THIS Domain ("${domain.title}"): **EXACTLY ${domain.recommendedQuestionCount} question(s)**`,
    `- Question Language (Stems & Options/Distractors ONLY; Explanations MUST be in English): **${questionLanguage}**`,
    formatQuestionLanguageDirective(questionLanguage),
    ...(samplesDirective ? ['', samplesDirective] : []),
    ...(domain.questionMixSummary ? [`- Planned Format Mix: ${domain.questionMixSummary}`] : []),
    `- Mandatory Question ID Prefix for THIS Domain: Name generated question IDs \`"q_${domainSlug}_1"\`, \`"q_${domainSlug}_2"\`, ... up to \`"q_${domainSlug}_${domain.recommendedQuestionCount}"\`. Generate ONLY the ${domain.recommendedQuestionCount} questions for Domain "${domain.title}" (the Engine merges them non-destructively with any other Domains already in the Chapter's ${stage} bank).`,
    '- Locked Per-Bloom-Taxonomy Assessment Blueprint for This Domain:',
    ...bloomLines,
    '',
    chapterBlock,
    ...(existingStemsSummary ? ['', existingStemsSummary] : []),
  ].join('\n');

  const summaryBullets = [
    `Balances items across ${domain.bloomBreakdown.length} locked Bloom taxonomy ${
      domain.bloomBreakdown.length === 1 ? 'tier' : 'tiers'
    } and ${domain.sections.length} domain ${domain.sections.length === 1 ? 'section' : 'sections'}.`,
    questionLanguage === SAME_AS_CONTENT_LANGUAGE
      ? 'Matches source content language on stems and options while keeping explanations in English.'
      : `Writes question stems and options in ${questionLanguage} while keeping explanations in English.`,
    ...(effectiveSamples.length > 0
      ? [
          `Enforces the style and stem structure of ${effectiveSamples.length} uploaded question ${
            effectiveSamples.length === 1 ? 'sample' : 'samples'
          }.`,
        ]
      : []),
    `Merges generated items non-destructively into the "${domain.chapterTitle}" ${stage} bank.`,
  ];
  const stats = [
    { label: 'Questions', value: String(domain.recommendedQuestionCount) },
    { label: 'Bloom Levels', value: String(domain.bloomBreakdown.length) },
    { label: 'Sections', value: String(domain.sections.length) },
    { label: 'Language', value: questionLanguage },
  ];

  return {
    title: `Phase 2: ${stage} Questions`,
    subtitle: domain.title,
    summary: `This proposal will generate the Phase 2 ${stage} question set for Examinable Domain "${domain.title}" in "${domain.chapterTitle}".`,
    summaryBullets,
    stats,
    breakdown: domain.bloomBreakdown.map((b, idx) => ({
      label: `Step ${idx + 1}: ${b.bloomLevel} Tier (${b.formats})`,
      count: `${b.questionCount} Question${b.questionCount === 1 ? '' : 's'}`,
      details: [
        `Assess: ${b.whatIsAssessed}`,
        `Understanding probed: ${b.understandingProbed}`,
        ...(b.sampleQuestions[0] ? [`Sample stem style: "${b.sampleQuestions[0]}"`] : []),
      ].join('\n'),
    })),
    approach: [
      {
        label: 'Source-Grounded Stem & Distractor Engineering',
        count: `${domain.sections.length} Sections (${questionLanguage})`,
        details: [
          `Ground every stem, correct answer, distractor, and explanation in Chapter Topic content & directives for "${domain.title}"`,
          `Apply question language (${questionLanguage}) strictly to question stems & options/distractors while keeping all explanations in English`,
          ...(effectiveSamples.length > 0
            ? [`Strictly follow uploaded Question Sample(s): ${effectiveSamples.map(s => s.name).join(', ')}`]
            : []),
          `Cover domain sections: ${domain.sections.map(s => s.title).join(', ')}`,
        ].join('\n'),
      },
      {
        label: 'Locked Bloom Quota & Psychometric Verification',
        count: `${domain.recommendedQuestionCount} Planned Items`,
        details: [
          `Enforce the locked Bloom distribution (${domain.bloomBreakdown.map(b => `${b.questionCount} ${b.bloomLevel}`).join(', ')})`,
          `Verify 100% single-key certainty, zero cross-item cuing, and concise 6-point explanations`,
        ].join('\n'),
      },
      {
        label: `Non-Destructive Chapter ${stage} Bank Merge`,
        count: `q_${domainSlug}_1..${domain.recommendedQuestionCount}`,
        details: [
          `Assign domain-scoped IDs ("q_${domainSlug}_1" through "q_${domainSlug}_${domain.recommendedQuestionCount}")`,
          `Preserve all questions belonging to sibling Examinable Domains in the Chapter’s ${stage} bank`,
        ].join('\n'),
      },
    ],
    refinedPrompt,
  };
}

/**
 * Non-destructively merges newly generated questions for a specific Examinable Domain
 * into the Chapter's existing Practice/Quiz question array:
 * - Preserves all questions belonging to OTHER Domains in `existingBank` verbatim.
 * - Replaces any previous questions generated for THIS `domainId` (`q_<domainSlug>_*`) so re-running a Domain updates it cleanly without duplicating items.
 * - Normalizes domain-scoped IDs (`q_<domainSlug>_1`, ...) and sequential 1-based `index_id` across the merged array.
 */
export function mergeDomainQuestionsIntoAssessmentBank(
  existingBank: unknown,
  incomingDomainQuestions: unknown,
  domainId: string,
): Record<string, any>[] {
  const domainSlug = String(domainId || 'domain_1')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_');
  const domainPrefix = `q_${domainSlug}_`;
  const beforeList: Record<string, any>[] = Array.isArray(existingBank)
    ? existingBank.filter((q): q is Record<string, any> => Boolean(q && typeof q === 'object'))
    : [];
  const incomingList: Record<string, any>[] = Array.isArray(incomingDomainQuestions)
    ? incomingDomainQuestions.filter((q): q is Record<string, any> => Boolean(q && typeof q === 'object'))
    : [];
  if (incomingList.length === 0) return beforeList;

  // If the model already returned the full merged bank (containing all untouched other-domain IDs + new items),
  // extract only the new/updated domain items so we never double-append preserved items.
  const preservedOtherItems = beforeList.filter(
    q => !String(q.id ?? '').toLowerCase().startsWith(domainPrefix),
  );
  const preservedOtherIds = new Set(
    preservedOtherItems.map(q => String(q.id ?? '').trim()).filter(Boolean),
  );
  const preservedOtherStems = new Set(
    preservedOtherItems.map(q => String(q.question ?? '').trim().toLowerCase()).filter(Boolean),
  );

  const domainOnlyIncoming = incomingList.filter(q => {
    const id = String(q.id ?? '').trim();
    const stem = String(q.question ?? '').trim().toLowerCase();
    if (id && preservedOtherIds.has(id)) return false;
    if (stem && preservedOtherStems.has(stem) && incomingList.length > preservedOtherItems.length) {
      return false;
    }
    return true;
  });
  const effectiveDomainItems = domainOnlyIncoming.length > 0 ? domainOnlyIncoming : incomingList;

  const taggedDomainItems = effectiveDomainItems.map((q, idx) => ({
    ...structuredClone(q),
    id: `${domainPrefix}${idx + 1}`,
  }));

  // If this Domain previously existed in `beforeList`, splice at its original position; otherwise append.
  const firstOldDomainIdx = beforeList.findIndex(q =>
    String(q.id ?? '').toLowerCase().startsWith(domainPrefix),
  );
  const combined =
    firstOldDomainIdx >= 0
      ? [
          ...beforeList
            .slice(0, firstOldDomainIdx)
            .filter(q => !String(q.id ?? '').toLowerCase().startsWith(domainPrefix)),
          ...taggedDomainItems,
          ...beforeList
            .slice(firstOldDomainIdx + 1)
            .filter(q => !String(q.id ?? '').toLowerCase().startsWith(domainPrefix)),
        ]
      : [...preservedOtherItems, ...taggedDomainItems];

  return combined.map((q, idx) => ({
    ...q,
    index_id: idx + 1,
  }));
}
