import { z } from 'zod';

export const BubbleHighlightItemSchema = z.object({
  label: z.string().trim().min(1),
  summary: z.string().trim().default(''),
});

export const BubbleStatItemSchema = z.object({
  label: z.string().trim().min(1),
  value: z.string().trim().min(1),
});

export const BubbleSummarySchema = z.union([
  z.array(z.string().trim().min(1)),
  z.string().trim(),
]);

const STAGE_NAME_ONLY_RE =
  /^(?:Outline|Resource|Resources|Practice|Quiz|Present|Presentation|Lesson|Source|Engine|Chat)$/i;

const CLASS_LEVEL_PREFIX_RE =
  /^(?:Grade|Class|Basic|Primary|Year|Level|Form|JHS|SHS|KG)\s+\w+$/i;

const COUNT_UNIT_WORD_SOURCE =
  '(?:slides?|checkpoints?|questions?|qs|domains?|subdomains?|units?|chapters?|topics?|sections?|segments?|headers?|items?|media|images?|videos?|points?|files?)';

const PARENTHETICAL_COUNT_GROUP_RE = new RegExp(
  `\\s*\\(\\s*\\d+\\s+(?:(?:teaching\\s+note|practice|quiz|present|checkpoint|in-segment|planned|total|suggested|uploaded|visual\\/media|visual|media)\\s+)*${COUNT_UNIT_WORD_SOURCE}\\b[^)]*\\)`,
  'gi',
);

const PURE_COUNT_FRAGMENT_RE = new RegExp(
  `^\\(?\\s*\\d+\\s+(?:(?:teaching\\s+note|practice|quiz|present|checkpoint|in-segment|planned|total|suggested|uploaded|visual\\/media|visual|media)\\s+)*${COUNT_UNIT_WORD_SOURCE}(?:\\s+per\\s+[a-z]+)?\\s*\\)?$`,
  'i',
);

export function isPureCountPhrase(raw?: string | null): boolean {
  const cleaned = String(raw ?? '')
    .replace(/^#+\s*/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/^\((.+)\)$/, '$1')
    .trim();
  if (!cleaned) return false;
  if (/^slides\s+only(?:\s*\(0\s+checkpoints?\))?$/i.test(cleaned)) return true;
  const fragments = cleaned
    .split(/(?:\s*[.,·•;+/]\s*|\s+and\s+)/i)
    .map(f => f.trim())
    .filter(Boolean);
  return fragments.length > 0 && fragments.every(f => PURE_COUNT_FRAGMENT_RE.test(f));
}

function defaultPhaseHeadingForStage(phaseToken: string, stageHint?: string | null): string {
  const normalizedPhase = phaseToken
    .trim()
    .replace(/^phase\s*/i, 'Phase ')
    .replace(/\s+/g, ' ');
  const pNum = normalizedPhase.replace(/^Phase\s+/i, '').toUpperCase();
  const stage = String(stageHint ?? '').trim().toLowerCase();
  if (pNum === '1') {
    if (stage.startsWith('present')) return 'Phase 1: Segment Storyboards';
    if (stage.startsWith('practice')) return 'Phase 1: Practice Examinable Domains';
    if (stage.startsWith('quiz')) return 'Phase 1: Quiz Examinable Domains';
    if (stage.startsWith('outline')) return 'Phase 1: Domain Alignment';
    return 'Phase 1: Curriculum Blueprint';
  }
  if (pNum === '2' || pNum === '2A' || pNum === '2B') {
    if (stage.startsWith('present')) return `${normalizedPhase}: Present Generation`;
    if (stage.startsWith('practice')) return `${normalizedPhase}: Practice Questions`;
    if (stage.startsWith('quiz')) return `${normalizedPhase}: Quiz Questions`;
    if (stage.startsWith('outline')) return `${normalizedPhase}: Course Structure`;
    return `${normalizedPhase}: Content Generation`;
  }
  if (pNum === '3') return 'Phase 3: Chapter Pedagogical Contents';
  if (pNum === '4') return 'Phase 4: Content Mapping';
  if (pNum === '5') return 'Phase 5: Micro-Lesson Segmentation';
  if (pNum === '6') return 'Phase 6: Schema Compilation';
  return `${normalizedPhase}: Generation Proposal`;
}

/**
 * Enforces the universal rule that item/slide/question/checkpoint counts NEVER belong in a
 * message bubble or proposal title.
 */
export function stripCountsFromBubbleHeading(
  rawHeading: string,
  stageHint?: string | null,
): string {
  const cleaned = String(rawHeading ?? '')
    .replace(/^#+\s*/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .replace(PARENTHETICAL_COUNT_GROUP_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!cleaned) return '';

  const phasePrefixMatch = cleaned.match(/^(Phase\s*\d[AB]?)\s*(?::\s*(.*))?$/i);
  if (phasePrefixMatch) {
    const phaseToken = phasePrefixMatch[1];
    const afterColon = (phasePrefixMatch[2] ?? '').trim();
    if (!afterColon || isPureCountPhrase(afterColon)) {
      return defaultPhaseHeadingForStage(phaseToken, stageHint);
    }
    // Strip a leading numeric count before a stage/action noun, e.g. "Phase 2: 8 Practice Questions" -> "Phase 2: Practice Questions"
    const leadingCountAction = afterColon.match(
      /^\d+\s+((?:Practice|Quiz|Present|Presentation|Course|Chapter|Topic|Segment)\s+[A-Za-z][A-Za-z\s&/-]*)$/i,
    );
    if (leadingCountAction) {
      const nounPhrase = leadingCountAction[1]
        .trim()
        .replace(/\bQuestion$/i, 'Questions')
        .replace(/\bSlide$/i, 'Slides')
        .replace(/\bCheckpoint$/i, 'Checkpoints');
      return `${phaseToken.replace(/^phase\s*/i, 'Phase ')}: ${nounPhrase}`;
    }
    return `${phaseToken.replace(/^phase\s*/i, 'Phase ')}: ${afterColon}`;
  }

  if (isPureCountPhrase(cleaned)) {
    const stageClean = String(stageHint ?? '').trim();
    return stageClean && STAGE_NAME_ONLY_RE.test(stageClean)
      ? `${stageClean} Generation Proposal`
      : 'Generation Proposal';
  }

  const bareLeadingCount = cleaned.match(
    /^\d+\s+((?:Practice|Quiz|Present|Presentation)\s+[A-Za-z][A-Za-z\s&/-]*)$/i,
  );
  if (bareLeadingCount) {
    return bareLeadingCount[1].trim().replace(/\bQuestion$/i, 'Questions');
  }

  return cleaned;
}

/**
 * Extracts strictly a SINGLE non-cramped target subtitle (never a multi-level
 * `Stage · Chapter · Topic · Segment` breadcrumb chain and never a bare count).
 */
export function extractStrictSingleSubtitle(
  rawSubtitle?: string | null,
  heading?: string | null,
): string {
  const raw = String(rawSubtitle ?? '')
    .replace(/^#+\s*/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .replace(PARENTHETICAL_COUNT_GROUP_RE, '')
    .trim();
  if (!raw || isPureCountPhrase(raw)) return '';

  const parts = raw
    .split(/\s*(?:·|•|—|–|→|>)\s*/)
    .map(p => p.replace(/^#+\s*/, '').replace(/^\*\*|\*\*$/g, '').trim())
    .filter(p => Boolean(p) && !STAGE_NAME_ONLY_RE.test(p) && !isPureCountPhrase(p));

  if (parts.length === 0) return '';

  let resolved = '';
  if (parts.length === 1) {
    resolved = parts[0];
  } else if (parts.length === 2 && CLASS_LEVEL_PREFIX_RE.test(parts[0])) {
    resolved = `${parts[0]}, ${parts[1]}`;
  } else {
    // Multi-level hierarchy (e.g. Chapter · Topic · Segment): keep strictly the single leaf target
    resolved = parts[parts.length - 1];
  }

  const cleanHeading = String(heading ?? '').trim().toLowerCase();
  if (!resolved || isPureCountPhrase(resolved) || resolved.toLowerCase() === cleanHeading) {
    return '';
  }
  return resolved;
}

export function splitBubbleHeadingAndSubtitle(
  rawHeading: string,
  explicitSubtitle?: string | null,
  stageHint?: string | null,
): { heading: string; subtitle: string } {
  const cleanExplicit = extractStrictSingleSubtitle(explicitSubtitle);
  const cleanedHeading = String(rawHeading ?? '')
    .replace(/^#+\s*/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .trim();
  if (!cleanedHeading) {
    return { heading: '', subtitle: cleanExplicit };
  }
  const dashParts = cleanedHeading
    .split(/\s*(?:—|–)\s*/)
    .map(p => p.trim())
    .filter(Boolean);
  if (dashParts.length >= 2) {
    const first = dashParts[0];
    const restJoined = dashParts.slice(1).join(', ');
    // Handle `<Stage>: <Scope> — <Phase/Action>` -> heading: `<Phase/Action>`, subtitle: `<Scope>`
    const stageScopeMatch = first.match(
      /^(Outline|Resource|Resources|Practice|Quiz|Present|Lesson)\s*:\s*(.+)$/i,
    );
    if (stageScopeMatch && /^Phase\s*\d/i.test(restJoined)) {
      const effectiveStage = stageHint || stageScopeMatch[1];
      const normalizedPhaseHeading = restJoined.replace(
        /^(Phase\s*\d[AB]?)\s+(?!:)/i,
        '$1: ',
      );
      const finalHeading = stripCountsFromBubbleHeading(normalizedPhaseHeading, effectiveStage);
      const extractedScope = extractStrictSingleSubtitle(stageScopeMatch[2], finalHeading);
      const scopeSub = cleanExplicit || extractedScope;
      return {
        heading: finalHeading,
        subtitle:
          scopeSub.toLowerCase() === finalHeading.toLowerCase() ? '' : scopeSub,
      };
    }
    // Handle `<Class - Subject> — <Workspace Title>` from workspace greetings
    if (
      /^(?:Subject Library|Library Unavailable|Empty Library|Outline Stage|Outline Overview|No Chapters Yet|(?:Outline|Resource|Practice|Quiz|Present|Lesson)\s+(?:Stage|Unavailable))$/i.test(
        restJoined,
      )
    ) {
      const finalHeading = stripCountsFromBubbleHeading(restJoined, stageHint);
      const scopeSub =
        cleanExplicit ||
        extractStrictSingleSubtitle(first.replace(/\s*-\s*/g, ' — '), finalHeading);
      return {
        heading: finalHeading,
        subtitle: scopeSub.toLowerCase() === finalHeading.toLowerCase() ? '' : scopeSub,
      };
    }
    const finalHeading = stripCountsFromBubbleHeading(first, stageHint);
    const extractedDashSub = extractStrictSingleSubtitle(
      dashParts.slice(1).join(' · '),
      finalHeading,
    );
    const singleSub = cleanExplicit || extractedDashSub;
    return {
      heading: finalHeading,
      subtitle: singleSub.toLowerCase() === finalHeading.toLowerCase() ? '' : singleSub,
    };
  }
  const finalHeading = stripCountsFromBubbleHeading(cleanedHeading, stageHint);
  return {
    heading: finalHeading,
    subtitle:
      cleanExplicit && cleanExplicit.toLowerCase() !== finalHeading.toLowerCase()
        ? cleanExplicit
        : '',
  };
}

export function stripEmDashesFromBubbleProse(raw: string): string {
  const text = String(raw ?? '');
  if (!text) return '';
  return text
    .replace(/\(1\s*→\s*2\s*→\s*3\s*→\s*4\s*→\s*5\)/g, '(Phases 1 to 5)')
    .replace(/\s*—\s*([^—\n]{2,100}?)\s*—\s*/g, ', $1, ')
    .replace(/\s*—\s*/g, ': ')
    .replace(/([.!?:])\s*:\s*/g, '$1 ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export const Phase1MessageBubbleSchema = z.object({
  phase: z.literal(1).default(1),
  mode: z
    .enum(['input_empty', 'input_existing', 'feedback_edit', 'feedback_chat', 'input_gate'])
    .default('input_empty'),
  status: z
    .enum(['awaiting_review', 'updated_in_place', 'answered', 'awaiting_input'])
    .default('awaiting_review'),
  heading: z.string().trim().min(1),
  subtitle: z.string().trim().default(''),
  overview: z.string().trim().default(''),
  summary: BubbleSummarySchema.optional(),
  stats: z.array(BubbleStatItemSchema).optional(),
  highlights: z.array(BubbleHighlightItemSchema).default([]),
  nextActionPrompt: z.string().trim().default(''),
});

export const Phase2UnitTreeNodeSchema = z.object({
  unitTitle: z.string().trim().min(1),
  chapters: z.array(z.string().trim().min(1)).default([]),
});

export const Phase2MessageBubbleSchema = z.object({
  phase: z.literal(2).default(2),
  mode: z
    .enum(['input_empty', 'input_existing', 'feedback_edit', 'feedback_chat'])
    .default('input_empty'),
  status: z
    .enum(['awaiting_review', 'updated_in_place', 'answered'])
    .default('awaiting_review'),
  heading: z.string().trim().min(1),
  subtitle: z.string().trim().default(''),
  overview: z.string().trim().default(''),
  summary: BubbleSummarySchema.optional(),
  stats: z.array(BubbleStatItemSchema).optional(),
  unitsTree: z.array(Phase2UnitTreeNodeSchema).optional(),
  highlights: z.array(BubbleHighlightItemSchema).optional(),
  nextActionPrompt: z.string().trim().default(''),
});

export const Phase3ChapterTreeNodeSchema = z.object({
  chapterTitle: z.string().trim().min(1),
  topics: z.array(z.string().trim().min(1)).default([]),
});

export const Phase3MessageBubbleSchema = z.object({
  phase: z.literal(3).default(3),
  mode: z
    .enum(['input_empty', 'input_existing', 'feedback_edit', 'feedback_chat'])
    .default('input_empty'),
  status: z
    .enum(['awaiting_review', 'updated_in_place', 'answered'])
    .default('awaiting_review'),
  heading: z.string().trim().min(1),
  subtitle: z.string().trim().default(''),
  overview: z.string().trim().default(''),
  summary: BubbleSummarySchema.optional(),
  stats: z.array(BubbleStatItemSchema).optional(),
  chaptersTree: z.array(Phase3ChapterTreeNodeSchema).optional(),
  highlights: z.array(BubbleHighlightItemSchema).optional(),
  nextActionPrompt: z.string().trim().default(''),
});

export const Phase4TopicTreeNodeSchema = z.object({
  topicTitle: z.string().trim().min(1),
  headersCount: z.number().int().nonnegative().optional(),
  plannedSegments: z.array(z.string().trim().min(1)).optional(),
});

export const Phase4ChapterTreeNodeSchema = z.object({
  chapterTitle: z.string().trim().min(1),
  topics: z.array(Phase4TopicTreeNodeSchema).default([]),
});

export const Phase4MessageBubbleSchema = z.object({
  phase: z.literal(4).default(4),
  mode: z
    .enum(['input_empty', 'input_existing', 'feedback_edit', 'feedback_chat'])
    .default('input_empty'),
  status: z
    .enum(['awaiting_review', 'updated_in_place', 'answered'])
    .default('awaiting_review'),
  heading: z.string().trim().min(1),
  subtitle: z.string().trim().default(''),
  overview: z.string().trim().default(''),
  summary: BubbleSummarySchema.optional(),
  stats: z.array(BubbleStatItemSchema).optional(),
  chaptersTree: z.array(Phase4ChapterTreeNodeSchema).optional(),
  highlights: z.array(BubbleHighlightItemSchema).optional(),
  nextActionPrompt: z.string().trim().default(''),
});

export const Phase5TopicTreeNodeSchema = z.object({
  topicTitle: z.string().trim().min(1),
  segments: z.array(z.string().trim().min(1)).default([]),
});

export const Phase5ChapterTreeNodeSchema = z.object({
  chapterTitle: z.string().trim().min(1),
  topics: z.array(Phase5TopicTreeNodeSchema).default([]),
});

export const Phase5MessageBubbleSchema = z.object({
  phase: z.literal(5).default(5),
  mode: z
    .enum(['input_empty', 'input_existing', 'feedback_edit', 'feedback_chat'])
    .default('input_empty'),
  status: z
    .enum(['awaiting_review', 'updated_in_place', 'answered'])
    .default('awaiting_review'),
  heading: z.string().trim().min(1),
  subtitle: z.string().trim().default(''),
  overview: z.string().trim().default(''),
  summary: BubbleSummarySchema.optional(),
  stats: z.array(BubbleStatItemSchema).optional(),
  chaptersTree: z.array(Phase5ChapterTreeNodeSchema).optional(),
  highlights: z.array(BubbleHighlightItemSchema).optional(),
  nextActionPrompt: z.string().trim().default(''),
});

export const Phase6MessageBubbleSchema = z.object({
  phase: z.literal(6).default(6),
  mode: z
    .enum(['input_empty', 'input_existing', 'feedback_edit', 'feedback_chat'])
    .default('input_empty'),
  status: z
    .enum(['awaiting_review', 'updated_in_place', 'answered'])
    .default('awaiting_review'),
  heading: z.string().trim().min(1),
  subtitle: z.string().trim().default(''),
  overview: z.string().trim().default(''),
  summary: BubbleSummarySchema.optional(),
  stats: z.array(BubbleStatItemSchema).optional(),
  compilationHighlights: z.array(BubbleHighlightItemSchema).optional(),
  highlights: z.array(BubbleHighlightItemSchema).optional(),
  nextActionPrompt: z.string().trim().default(''),
});

export const SurgicalMessageBubbleSchema = z.object({
  phase: z.literal('surgical').default('surgical'),
  targetLevel: z.enum(['Unit', 'Chapter', 'Topic', 'Segment']).default('Unit'),
  mode: z
    .enum(['surgical_unit', 'surgical_chapter', 'surgical_topic', 'surgical_segment'])
    .default('surgical_unit'),
  status: z.enum(['awaiting_review', 'updated_in_place']).default('awaiting_review'),
  heading: z.string().trim().min(1),
  subtitle: z.string().trim().default(''),
  overview: z.string().trim().default(''),
  summary: BubbleSummarySchema.optional(),
  stats: z.array(BubbleStatItemSchema).optional(),
  surgicalHighlights: z.array(BubbleHighlightItemSchema).optional(),
  highlights: z.array(BubbleHighlightItemSchema).optional(),
  nextActionPrompt: z.string().trim().default(''),
});

export const AuraMessageBubbleSchema = z.discriminatedUnion('phase', [
  Phase1MessageBubbleSchema,
  Phase2MessageBubbleSchema,
  Phase3MessageBubbleSchema,
  Phase4MessageBubbleSchema,
  Phase5MessageBubbleSchema,
  Phase6MessageBubbleSchema,
  SurgicalMessageBubbleSchema,
]);

export type ValidatedAuraMessageBubble = z.infer<typeof AuraMessageBubbleSchema>;

/**
 * Strict prompt guardrail injected into all Outline prompts (Phases 1–6 and SurgicalMode)
 * to enforce exact `<aura_message_bubble>{...}</aura_message_bubble>` syntax.
 */
export const STRICT_MESSAGE_BUBBLE_SYNTAX_RULE = [
  '- STRICT MESSAGE BUBBLE CODE SYNTAX RULES (`<aura_message_bubble>` — ZOD-VALIDATED):',
  '  • **ALWAYS** wrap the message bubble JSON in exact `<aura_message_bubble>{...}</aura_message_bubble>` opening and closing tags.',
  '  • **CANONICAL SECTION RULES**: (1) `"heading"`/`"proposal.title"`: phase/action name ONLY (NEVER put counts or target titles in titles). (2) `"subtitle"`/`"proposal.subtitle"`: ONE single leaf target title ONLY (NEVER a breadcrumb chain). (3) `"overview"`/`"proposal.summary"` (Introduction): ONE concise paragraph sentence in a complete thought (ZERO bullets, ZERO parenthetical count dumps, ZERO `—` em-dashes). (4) optional `"summary"`: array of 2–4 short scannable bullet sentences (`["Short point 1.", "Short point 2."]`) stating key pedagogical decisions/actions without repeating `"overview"`. (5) optional `"stats"`: 2–5 `{"label":"...","value":"..."}` metric pairs. (6) Tree/`"highlights"`/`"proposal.breakdown"`: clean per-row items with ZERO `·`/`→` chains and ZERO 1-item sub-bullets. (7) `"nextActionPrompt"`: 1 concise footer instruction sentence. Use single quotes (`\'...\'`) for inner titles.',
  '  • **STRICT WEBAPP LANGUAGE LOCK**: Write ALL `<aura_message_bubble>` fields strictly in the webapp’s UI language (**English** unless `<html lang>` specifies otherwise); quote foreign titles inline without translating bubble prose.',
  '  • **NEVER** emit raw or untagged bubble JSON outside `<aura_message_bubble>...</aura_message_bubble>`, NEVER place XML/HTML attributes on `<aura_message_bubble>`, and NEVER wrap `<aura_message_bubble>` in markdown code fences.',
].join('\n');

const RAW_BUBBLE_JSON_SIGNATURE_RE =
  /^\s*\{\s*"(?:phase|mode|status|heading|subtitle|overview|targetLevel)"\s*:|"\s*mode\s*"\s*:\s*"(?:clarify_count|clarify_setup|consultation|needs_target|input_empty|input_existing|feedback_edit|feedback_chat|input_gate|surgical_(?:unit|chapter|topic|segment|question|distractor|explanation|note|image_annotation|video|embed|practice_question))"\s*,\s*"\s*status\s*"\s*:\s*"(?:awaiting_review|updated_in_place|answered|awaiting_input|ready_to_generate)"/i;

const RAW_AURA_TAG_SIGNATURE_RE =
  /<\/?aura_?(?:message_?bubble|action|lookup|outline_route|assessment_?phase1_?domains|phase\d[a-z0-9_]*)\b/i;

/**
 * Determines whether a candidate text string is eligible to be rendered inside a user-facing
 * chat message bubble. Rejects raw JSON objects, leaked `"phase":2,"mode":"input_empty"` payloads,
 * and unstripped `<aura_*>` tags.
 */
export function isEligibleMessageBubbleText(text: string): boolean {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return false;
  if (RAW_AURA_TAG_SIGNATURE_RE.test(trimmed)) return false;
  if (RAW_BUBBLE_JSON_SIGNATURE_RE.test(trimmed)) return false;
  if (/^\s*[\[{]/.test(trimmed) && /"(?:phase|domains|units|chapters|topics|headers|segments|proposal)"\s*:/.test(trimmed)) {
    return false;
  }
  return true;
}

function unescapeRecoveredJsonString(val: string): string {
  return val
    .replace(/\\"/g, '"')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, ' ')
    .replace(/\\\\/g, '\\')
    .trim();
}

/**
 * Recovers structured message bubble fields from a malformed, truncated, or unescaped-quote
 * JSON string (such as `{"phase":2,"mode":"input_empty","status":"awaiting_review","heading":"...","overview":"Organized ... \"L'Identité\" ...`)
 * and validates the recovered payload against `AuraMessageBubbleSchema`.
 */
export function recoverBubblePayloadFromMalformedJson(
  rawCandidate: string,
): Record<string, unknown> | null {
  const text = String(rawCandidate ?? '').trim();
  if (!text || !RAW_BUBBLE_JSON_SIGNATURE_RE.test(text)) return null;

  const phaseMatch = text.match(/"phase"\s*:\s*(?:"(surgical)"|([1-6]))/i);
  const phase: 1 | 2 | 3 | 4 | 5 | 6 | 'surgical' = phaseMatch
    ? phaseMatch[1]
      ? 'surgical'
      : (Number(phaseMatch[2]) as 1 | 2 | 3 | 4 | 5 | 6)
    : 1;

  const modeMatch = text.match(
    /"mode"\s*:\s*"(input_empty|input_existing|feedback_edit|feedback_chat|input_gate|surgical_(?:unit|chapter|topic|segment))"/i,
  );
  const statusMatch = text.match(
    /"status"\s*:\s*"(awaiting_review|updated_in_place|answered|awaiting_input)"/i,
  );
  const targetLevelMatch = text.match(/"targetLevel"\s*:\s*"(Unit|Chapter|Topic|Segment)"/i);

  // Extract "heading" up to the next known key (", "overview" / "unitsTree" / "chaptersTree" / "highlights" / "nextActionPrompt")
  const headingMatch = text.match(
    /"heading"\s*:\s*"([\s\S]*?)"\s*(?:,\s*"(?:subtitle|overview|unitsTree|chaptersTree|highlights|compilationHighlights|surgicalHighlights|nextActionPrompt)"|\s*\}|$)/i,
  );
  const subtitleMatch = text.match(
    /"subtitle"\s*:\s*"([\s\S]*?)"\s*(?:,\s*"(?:overview|unitsTree|chaptersTree|highlights|compilationHighlights|surgicalHighlights|nextActionPrompt)"|\s*\}|$)/i,
  );
  // Extract "overview" up to the next known top-level key or end of string (handles truncated overview strings!)
  const overviewMatch = text.match(
    /"overview"\s*:\s*"([\s\S]*?)(?:"\s*,\s*"(?:unitsTree|chaptersTree|highlights|compilationHighlights|surgicalHighlights|nextActionPrompt)"|"\s*\}|$)/i,
  );
  const nextActionMatch = text.match(
    /"nextActionPrompt"\s*:\s*"([\s\S]*?)(?:"\s*[,}]|$)/i,
  );

  const heading = headingMatch ? unescapeRecoveredJsonString(headingMatch[1]) : '';
  const rawSubtitle = subtitleMatch ? unescapeRecoveredJsonString(subtitleMatch[1]) : '';
  const overview = overviewMatch
    ? unescapeRecoveredJsonString(overviewMatch[1].replace(/"+$/, ''))
    : '';
  const nextActionPrompt = nextActionMatch
    ? unescapeRecoveredJsonString(nextActionMatch[1].replace(/"+$/, ''))
    : '';

  if (!heading && !overview) return null;
  const splitHeader = splitBubbleHeadingAndSubtitle(
    heading ||
      (phase === 'surgical'
        ? 'Outline Surgical Edit'
        : `Phase ${phase}: Curriculum Report`),
    rawSubtitle,
  );

  const candidate: Record<string, unknown> = {
    phase,
    ...(targetLevelMatch ? { targetLevel: targetLevelMatch[1] } : {}),
    mode:
      modeMatch?.[1] ??
      (phase === 'surgical' ? 'surgical_unit' : 'input_empty'),
    status: statusMatch?.[1] ?? 'awaiting_review',
    heading: splitHeader.heading,
    ...(splitHeader.subtitle ? { subtitle: splitHeader.subtitle } : {}),
    overview: stripEmDashesFromBubbleProse(overview),
    ...(nextActionPrompt ? { nextActionPrompt: stripEmDashesFromBubbleProse(nextActionPrompt) } : {}),
  };

  const parsed = AuraMessageBubbleSchema.safeParse(candidate);
  return parsed.success ? (parsed.data as unknown as Record<string, unknown>) : candidate;
}
