import {
  buildStructuredAssessmentChatView,
  normalizeStructuredChatItem,
  type EngineAssessmentPhase1DomainReport,
  type StructuredAssessmentChatItem,
  type StructuredAssessmentChatView,
} from './AssessmentPrompts/Framework/shared';
import {
  buildStructuredPresentChatView,
  type EnginePresentPhase1SegmentReport,
} from './PresentPrompts/Framework/shared';
import {
  buildStructuredLessonChatView,
  type EngineLessonPhase1Report,
} from './LessonPrompts/Framework/shared';
import {
  buildStructuredResourceChatView,
  type EngineResourcePhase1Report,
  type EngineResourcePhase2Report,
} from './ResourcePrompts/Framework/shared';
import type { EngineResourcePhase3Report } from './ResourcePrompts/Phase3Mode';
import {
  extractStrictSingleSubtitle,
  normalizeLooseAuraMessageBubbleText,
  splitBubbleHeadingAndSubtitle,
  stripCountsFromBubbleHeading,
  stripEmDashesFromBubbleProse,
} from './OutlinePrompts/Framework/shared';
import type {
  EngineOutlinePhase1DomainReport,
  EngineOutlinePhase2AReport,
  EngineOutlinePhase2BReport,
  EngineOutlinePhase3Report,
  EngineOutlinePhase4Report,
  EngineOutlinePhase5Report,
  EngineRequestTargetSnapshot,
} from './engineRequestHandler';

export { extractStrictSingleSubtitle, stripCountsFromBubbleHeading };

export function splitScopeHeader(
  rawTitle: string,
  explicitSubtitle?: string | null,
  stageHint?: string | null,
): { title: string; subtitle?: string } {
  const { heading, subtitle } = splitBubbleHeadingAndSubtitle(
    rawTitle,
    explicitSubtitle,
    stageHint,
  );
  return {
    title: stripEmDashesFromBubbleProse(heading),
    ...(subtitle ? { subtitle: stripEmDashesFromBubbleProse(subtitle) } : {}),
  };
}

export function sanitizeBubbleTextNoEmDash(raw: string): string {
  return stripEmDashesFromBubbleProse(String(raw ?? ''))
    .replace(/\s*→\s*/g, ' to ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function normalizeStructuredChatView(
  view: StructuredAssessmentChatView,
): StructuredAssessmentChatView {
  const badgeStageHint = view.badge?.split(/\s*·\s*/)[0]?.trim() || undefined;
  const splitHdr = splitScopeHeader(view.heading, view.subtitle, badgeStageHint);
  const normalizedItems = (view.items ?? []).map(normalizeStructuredChatItem);
  const cleanCountLabel = view.sectionCountLabel
    ? sanitizeBubbleTextNoEmDash(view.sectionCountLabel).replace(/\s*·\s*/g, ', ')
    : undefined;
  const cleanStats = view.stats
    ?.map(s => ({
      label: sanitizeBubbleTextNoEmDash(s.label),
      value: sanitizeBubbleTextNoEmDash(s.value).replace(/\s*·\s*/g, ', '),
    }))
    .filter(s => Boolean(s.label) && Boolean(s.value));
  const cleanIntroPoints = view.introductionPoints
    ?.map(p => sanitizeBubbleTextNoEmDash(p))
    .filter(Boolean);
  const cleanSummary = Array.isArray(view.summary)
    ? view.summary.map(s => sanitizeBubbleTextNoEmDash(s)).filter(Boolean)
    : view.summary
      ? sanitizeBubbleTextNoEmDash(view.summary)
      : undefined;
  return {
    ...view,
    heading: splitHdr.title || 'Aura Response',
    ...(splitHdr.subtitle ? { subtitle: splitHdr.subtitle } : { subtitle: undefined }),
    overview: sanitizeBubbleTextNoEmDash(view.overview),
    ...(cleanIntroPoints && cleanIntroPoints.length > 0
      ? { introductionPoints: cleanIntroPoints }
      : { introductionPoints: undefined }),
    ...(cleanSummary && (typeof cleanSummary === 'string' || cleanSummary.length > 0)
      ? { summary: cleanSummary }
      : { summary: undefined }),
    ...(cleanStats && cleanStats.length > 0 ? { stats: cleanStats } : { stats: undefined }),
    ...(view.sectionLabel ? { sectionLabel: sanitizeBubbleTextNoEmDash(view.sectionLabel) } : {}),
    ...(cleanCountLabel ? { sectionCountLabel: cleanCountLabel } : { sectionCountLabel: undefined }),
    items: normalizedItems,
    ...(view.nextActionPrompt
      ? { nextActionPrompt: sanitizeBubbleTextNoEmDash(view.nextActionPrompt) }
      : {}),
    ...(view.actionTaken
      ? {
          actionTaken: {
            status: view.actionTaken.status,
            label: sanitizeBubbleTextNoEmDash(view.actionTaken.label).replace(/\s*·\s*/g, ', '),
            ...(view.actionTaken.nextStep
              ? { nextStep: sanitizeBubbleTextNoEmDash(view.actionTaken.nextStep) }
              : {}),
          },
        }
      : { actionTaken: undefined }),
  };
}

export interface UniversalStructuredBubbleContext {
  currentStage?: string | null;
  subjectLabel?: string | null;
  chapterTitle?: string | null;
}

export interface UniversalStructuredBubbleMessage {
  id?: string;
  text: string;
  isBot?: boolean;
  stage?: string | null;
  choices?: ReadonlyArray<{ id: string; label: string; hint?: string }>;
  choiceAction?: string;
  inlineInputPrompt?: {
    kind: string;
    status?: string;
    submittedSummary?: string;
    topicCount?: number;
  } | null;
  actionTaken?: {
    status: 'approved' | 'declined' | 'cancelled' | 'superseded';
    label: string;
    nextStep?: string;
  } | null;
  phase1Domains?: ReadonlyArray<EngineOutlinePhase1DomainReport>;
  phase2aReport?: EngineOutlinePhase2AReport | null;
  phase2bReport?: EngineOutlinePhase2BReport | null;
  phase2Units?: ReadonlyArray<EngineOutlinePhase2BReport>;
  phase3Report?: EngineOutlinePhase3Report | null;
  phase4Report?: EngineOutlinePhase4Report | null;
  phase5Report?: EngineOutlinePhase5Report | null;
  assessmentPhase1Domains?: ReadonlyArray<EngineAssessmentPhase1DomainReport>;
  presentPhase1Segments?: ReadonlyArray<EnginePresentPhase1SegmentReport>;
  lessonPhase1Report?: EngineLessonPhase1Report | null;
  resourcePhase1Report?: EngineResourcePhase1Report | null;
  resourcePhase2Report?: EngineResourcePhase2Report | null;
  resourcePhase3Report?: EngineResourcePhase3Report | null;
}

const pluralize = (count: number, noun: string, plural = `${noun}s`) =>
  `${count} ${count === 1 ? noun : plural}`;

const CALL_TO_ACTION_SENTENCE_RE =
  /^(?:please\b|click\b|select\b|choose\b|open\b|upload\b|attach\b|reply\b|enter\b|tell\s+me\b|let\s+me\s+know\b|ask\b|type\b|run\b|switch\b|use\b|review\b)/i;

function stripEmojisAndLeadIcons(text: string): string {
  return String(text ?? '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function splitParagraphsAndExtractMeta(rawText: string): {
  heading: string | null;
  subtitle: string | null;
  paragraphs: string[];
  items: StructuredAssessmentChatItem[];
  quotes: string[];
  extraMarkdownBlocks: string[];
} {
  const cleaned = stripEmojisAndLeadIcons(normalizeLooseAuraMessageBubbleText(rawText))
    .replace(/\r\n/g, '\n')
    .trim();
  const lines = cleaned ? cleaned.split('\n') : [];
  let heading: string | null = null;
  let subtitle: string | null = null;
  const paragraphs: string[] = [];
  const items: StructuredAssessmentChatItem[] = [];
  const quotes: string[] = [];
  const extraMarkdownBlocks: string[] = [];

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    if (!trimmed || /^---+$|^\*\*\*+$|^___+$/.test(trimmed)) {
      i++;
      continue;
    }

    // Preserve fenced code blocks in extraMarkdown
    if (trimmed.startsWith('```')) {
      const codeBuf: string[] = [rawLine];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeBuf.push(lines[i]);
        i++;
      }
      if (i < lines.length) {
        codeBuf.push(lines[i]);
        i++;
      }
      extraMarkdownBlocks.push(codeBuf.join('\n'));
      continue;
    }

    // Preserve markdown tables in extraMarkdown
    if (/^\|.*\|$/.test(trimmed)) {
      const tblBuf: string[] = [];
      while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) {
        tblBuf.push(lines[i]);
        i++;
      }
      extraMarkdownBlocks.push(tblBuf.join('\n'));
      continue;
    }

    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const hLevel = hMatch[1].length;
      const hTitle = hMatch[2].replace(/\s+#+\s*$/, '').trim();
      if (!heading) {
        heading = hTitle;
      } else if (
        hLevel === 4 &&
        !subtitle &&
        paragraphs.length === 0 &&
        items.length === 0
      ) {
        subtitle = hTitle;
      } else {
        items.push({ label: hTitle });
      }
      i++;
      continue;
    }
    if (/^#{5,6}\s+/.test(trimmed)) {
      i++;
      continue;
    }

    const quoteMatch = trimmed.match(/^>\s*(.+)$/);
    if (quoteMatch) {
      quotes.push(quoteMatch[1].trim());
      i++;
      continue;
    }

    const indentedSub = rawLine.match(/^\s{2,}(?:[-*•+]|\d+[.)])\s+(.+)$/);
    if (indentedSub && items.length > 0) {
      const last = items[items.length - 1];
      if (last.detail && (!last.bullets || last.bullets.length === 0)) {
        last.bullets = [last.detail];
        delete last.detail;
      }
      last.bullets = [...(last.bullets ?? []), indentedSub[1].trim()];
      i++;
      continue;
    }

    const topBullet = trimmed.match(/^(?:\d+[.)]|[-*•+])\s+(.+)$/);
    if (topBullet) {
      const body = topBullet[1].trim();
      const boldPair = body.match(/^\*\*([^*]+)\*\*\s*(?:—|–|-|:)\s*(.+)$/);
      const plainColon = !boldPair ? body.match(/^([^:]{2,48}):\s+(.+)$/) : null;
      if (boldPair) {
        items.push({
          label: boldPair[1].trim(),
          detail: boldPair[2].trim(),
        });
      } else if (plainColon && !/^https?$/i.test(plainColon[1])) {
        items.push({
          label: plainColon[1].replace(/^\*\*|\*\*$/g, '').trim(),
          detail: plainColon[2].trim(),
        });
      } else {
        items.push({ label: body });
      }
      i++;
      continue;
    }

    // Leading standalone bold title line `**Title**` at top of message
    const standaloneBold = trimmed.match(/^\*\*([^*\n]{3,90})\*\*[.!?]?$/);
    if (standaloneBold && !heading && paragraphs.length === 0 && items.length === 0) {
      heading = standaloneBold[1].trim();
      i++;
      continue;
    }

    // Leading `**Title** — Body` on first line (e.g., `**Cancelled** — Active AI request was stopped.`)
    const inlineBoldLead = trimmed.match(/^\*\*([^*\n]{2,64})\*\*\s*(?:—|–|-|:)\s*(.+)$/);
    if (inlineBoldLead && !heading && paragraphs.length === 0 && items.length === 0) {
      heading = inlineBoldLead[1].trim();
      paragraphs.push(inlineBoldLead[2].trim());
      i++;
      continue;
    }

    paragraphs.push(trimmed);
    i++;
  }

  return { heading, subtitle, paragraphs, items, quotes, extraMarkdownBlocks };
}

function splitIntoSentences(paragraph: string): string[] {
  return String(paragraph ?? '')
    .split(/(?<=[.!?])\s+(?=[A-Z"“*`])/)
    .map(s => s.trim())
    .filter(Boolean);
}

/**
 * Formats a deterministic, structured `needs_target` Markdown message so missing-target turns
 * (such as opening Practice/Quiz/Resource before selecting a Chapter) always have a crisp
 * heading, overview, numbered setup steps, and footer.
 */
export function formatDeterministicNeedsTargetBubble(
  snapshot: EngineRequestTargetSnapshot,
  choices: ReadonlyArray<{ id: string; label: string; hint?: string }>,
  rawCleanedText?: string,
): string {
  const stage = snapshot.stage || 'Engine';
  const subjectScope = [snapshot.className, snapshot.subjectName].filter(Boolean).join(', ');
  const picksPart = choices.some(c => c.id === 'pickPart');
  const picksChapter = choices.some(c => c.id === 'pickChapter');
  const buttonLabel = choices[0]?.label || (picksPart ? 'Select Part' : 'Select Chapter');

  const heading = picksPart
    ? 'Topic Selection Required'
    : picksChapter
      ? 'Chapter Selection Required'
      : 'Target Selection Required';
  const subtitle = picksPart ? snapshot.chapterTitle?.trim() || '' : subjectScope;

  const overview = picksPart
    ? `**${stage}** content${snapshot.chapterTitle ? ` in **"${snapshot.chapterTitle}"**` : ''} is built per Topic / Part. Select a Topic first so Aura can load its segments and objectives.`
    : picksChapter
      ? `**${stage}** content${subjectScope ? ` for **${subjectScope}**` : ''} is organized per Chapter. Select a Chapter first so Aura can load its Topics, Objectives, and curriculum directives.`
      : sanitizeBubbleTextNoEmDash(snapshot.missingTargetHint || rawCleanedText || '') ||
        `Select an active ${stage} target in the Workspace Pane before generating content.`;

  const step2Detail =
    stage === 'Practice' || stage === 'Quiz'
      ? `Once a Chapter is active, Aura will ask for your target question count (if not yet given) and build the Phase 1 Examinable Domains blueprint.`
      : `Once your target is active, Aura will immediately analyze its curriculum context and proceed with your ${stage} request.`;

  return [
    `### ${heading}`,
    ...(subtitle ? [`#### ${subtitle}`] : []),
    '',
    overview,
    '',
    `- **Select Target ${picksPart ? 'Topic' : 'Chapter'}**: Click **${buttonLabel}** below (or open the Workspace Pane) to choose the target ${picksPart ? 'Topic' : 'Chapter'}.`,
    `- **Continue ${stage} Workflow**: ${step2Detail}`,
    '',
    `Click **${buttonLabel}** below to choose your target and continue.`,
  ].join('\n');
}

/**
 * Universal builder guaranteeing EVERY assistant & Forge Bot message bubble across all stages
 * renders with a structured badge, full-width heading, overview, divided breakdown items, and footer.
 */
export function buildUniversalStructuredMessageView(
  msg: UniversalStructuredBubbleMessage,
  ctx?: UniversalStructuredBubbleContext,
): StructuredAssessmentChatView {
  const rawStage = String(msg.stage || ctx?.currentStage || 'Engine').trim();
  const stageLabel =
    rawStage === 'Chat' || !rawStage ? 'Engine' : rawStage;
  const subjectLabel = sanitizeBubbleTextNoEmDash(ctx?.subjectLabel?.trim() || '').replace(
    /\s*:\s*(?=[A-Z])/g,
    ', ',
  );
  const chapterTitle = sanitizeBubbleTextNoEmDash(ctx?.chapterTitle?.trim() || '');
  const inlinePromptStatus = msg.inlineInputPrompt?.status;
  const submittedInlineAction =
    inlinePromptStatus === 'submitted' || inlinePromptStatus === 'cancelled'
      ? {
          status: inlinePromptStatus === 'cancelled' ? ('cancelled' as const) : ('approved' as const),
          label:
            msg.inlineInputPrompt?.submittedSummary?.trim() ||
            (inlinePromptStatus === 'cancelled' ? 'Response cancelled' : 'Response submitted'),
        }
      : undefined;
  const resolvedActionTaken = msg.actionTaken ?? submittedInlineAction;
  const finalizeView = (v: StructuredAssessmentChatView): StructuredAssessmentChatView =>
    normalizeStructuredChatView({
      ...v,
      ...(resolvedActionTaken ? { actionTaken: resolvedActionTaken } : {}),
    });

  // 1. Practice / Quiz Phase 1 Examinable Domains
  if (msg.assessmentPhase1Domains && msg.assessmentPhase1Domains.length > 0) {
    const built = buildStructuredAssessmentChatView(msg.text, msg.assessmentPhase1Domains);
    if (built) return finalizeView(built);
  }

  // 1b. Present Phase 1 Segment Storyboards
  if (msg.presentPhase1Segments && msg.presentPhase1Segments.length > 0) {
    const built = buildStructuredPresentChatView(msg.text, msg.presentPhase1Segments);
    if (built) return finalizeView(built);
  }

  // 1c. Lesson Phase 1 Blueprint Report
  if (msg.lessonPhase1Report) {
    const built = buildStructuredLessonChatView(msg.text, msg.lessonPhase1Report);
    if (built) return finalizeView(built);
  }

  // 1d-3. Resource Phase 3 Step-by-Step Blueprint Report
  if (msg.resourcePhase3Report) {
    const built = buildStructuredResourceChatView(
      msg.text,
      null,
      null,
      null,
      msg.resourcePhase3Report,
    );
    if (built) return finalizeView(built);
  }

  // 1d-2. Resource Phase 2 Base Knowledge Blueprint Report
  if (msg.resourcePhase2Report) {
    const built = buildStructuredResourceChatView(
      msg.text,
      null,
      null,
      msg.resourcePhase2Report,
    );
    if (built) return finalizeView(built);
  }

  // 1d. Resource Phase 1 Chapter Blueprint Report
  if (msg.resourcePhase1Report) {
    const built = buildStructuredResourceChatView(msg.text, null, msg.resourcePhase1Report);
    if (built) return finalizeView(built);
  }

  // 2. Outline Phase 1 Domains
  if (msg.phase1Domains && msg.phase1Domains.length > 0) {
    const parsed = splitParagraphsAndExtractMeta(msg.text);
    const isUpdated = /\bupdated\b/i.test(parsed.heading || '');
    const totalAligned = msg.phase1Domains.reduce((a, d) => a + (d.stats?.aligned ?? d.alignedScope?.length ?? 0), 0);
    const totalMissing = msg.phase1Domains.reduce((a, d) => a + (d.stats?.missing ?? d.missingScope?.length ?? 0), 0);
    const splitHdr = splitScopeHeader(
      parsed.heading || 'Phase 1: Domain Alignment & Gap Summary',
      parsed.subtitle || subjectLabel || undefined,
      'Outline',
    );
    return finalizeView({
      badge: isUpdated ? 'Outline · Updated' : 'Outline · Phase 1',
      heading: splitHdr.title,
      ...(splitHdr.subtitle ? { subtitle: splitHdr.subtitle } : {}),
      overview:
        parsed.paragraphs[0] ||
        `Identified **${pluralize(msg.phase1Domains.length, 'Domain')}** (${totalAligned} aligned items, ${totalMissing} syllabus gaps).`,
      summary: [
        'Maps official syllabus strands 1-to-1 into Curriculum Domains.',
        'Reconciles aligned textbook sections against syllabus sub-strands.',
        'Flags missing syllabus gaps and out-of-scope sections before Phase 2.',
      ],
      stats: [
        { label: 'Domains', value: String(msg.phase1Domains.length) },
        { label: 'Aligned Items', value: String(totalAligned) },
        { label: 'Syllabus Gaps', value: String(totalMissing) },
      ],
      sectionLabel: 'Curriculum Domains Alignment',
      sectionCountLabel: pluralize(msg.phase1Domains.length, 'Domain'),
      items: msg.phase1Domains.map((d, idx) => {
        const cleanTitle = /^(?:domain|unit)\s+\d/i.test(d.title)
          ? d.title
          : `Domain ${idx + 1}: ${d.title}`;
        const subs = [...(d.alignedScope ?? []), ...(d.missingScope ?? [])]
          .map(s => s.title)
          .filter(Boolean);
        const bullets = subs.map((s, sIdx) =>
          /^subdomain\s+\d/i.test(s) ? s : `Subdomain ${idx + 1}.${sIdx + 1}: ${s}`,
        );
        return {
          label: cleanTitle,
          sublabel: `${d.stats.aligned} Aligned, ${d.stats.missing} Gaps${d.stats.outOfScope > 0 ? `, ${d.stats.outOfScope} Out of Scope` : ''}`,
          ...(d.summary?.[0] ? { detail: d.summary[0] } : {}),
          bullets,
        };
      }),
      nextActionPrompt:
        parsed.paragraphs.length > 1
          ? parsed.paragraphs[parsed.paragraphs.length - 1]
          : 'Click any Domain Card below to inspect its full Alignment & Gap Report in Review Mode, or click Approve to proceed to Phase 2.',
    });
  }

  // 3. Outline Phase 2A Subdomains
  if (msg.phase2aReport && msg.phase2aReport.subdomains.length > 0) {
    const rep = msg.phase2aReport;
    const parsed = splitParagraphsAndExtractMeta(msg.text);
    const totalSecs = rep.subdomains.reduce((sum, sd) => sum + (sd.sections?.length ?? 0), 0);
    const splitHdr = splitScopeHeader(
      parsed.heading || 'Phase 2A: Domain Subdomains',
      parsed.subtitle || rep.domainTitle,
      'Outline',
    );
    return finalizeView({
      badge: 'Outline · Phase 2A',
      heading: splitHdr.title,
      subtitle: splitHdr.subtitle || rep.domainTitle,
      overview:
        parsed.paragraphs[0] ||
        `Unpacked **${rep.domainTitle}** into **${pluralize(rep.subdomains.length, 'Subdomain')}**.`,
      summary: [
        'Unpacks the approved Domain into thematic Subdomains and Sections.',
        'Prepares structural options for Unit and Chapter mapping in Phase 2B.',
      ],
      stats: [
        { label: 'Subdomains', value: String(rep.subdomains.length) },
        ...(totalSecs > 0 ? [{ label: 'Sections', value: String(totalSecs) }] : []),
      ],
      sectionLabel: 'Domain Subdomains',
      sectionCountLabel: pluralize(rep.subdomains.length, 'Subdomain'),
      items: rep.subdomains.map((sd, idx) => ({
        label: `Subdomain ${idx + 1}: ${sd.title}`,
        ...(sd.sections?.length ? { sublabel: pluralize(sd.sections.length, 'Section') } : {}),
        ...(sd.sections && sd.sections.length >= 2
          ? { bullets: sd.sections.map(sec => sec.title) }
          : sd.sections && sd.sections.length === 1
            ? { detail: sd.sections[0].title }
            : sd.rationale
              ? { detail: sd.rationale }
              : {}),
      })),
      nextActionPrompt:
        parsed.paragraphs.length > 1
          ? parsed.paragraphs[parsed.paragraphs.length - 1]
          : 'Inspect the Phase 2A report card below or select how to structure Units & Chapters.',
    });
  }

  // 4. Outline Phase 2B / Course Structure Units
  const unitsList =
    msg.phase2Units && msg.phase2Units.length > 0
      ? msg.phase2Units
      : msg.phase2bReport && msg.phase2bReport.chapters.length > 0
        ? [msg.phase2bReport]
        : [];
  if (unitsList.length > 0) {
    const parsed = splitParagraphsAndExtractMeta(msg.text);
    const isUpdated = /\bupdated\b/i.test(parsed.heading || '');
    const totalChapters = unitsList.reduce((sum, u) => sum + u.chapters.length, 0);
    const defaultSub =
      unitsList[0].domainTitle ||
      unitsList[0].unitTitle;
    const splitHdr = splitScopeHeader(
      parsed.heading || (isUpdated ? 'Phase 2: Updated Course Structure' : 'Phase 2: Course Structure'),
      parsed.subtitle || defaultSub,
      'Outline',
    );
    return finalizeView({
      badge: isUpdated ? 'Outline · Updated' : 'Outline · Phase 2',
      heading: splitHdr.title,
      subtitle: splitHdr.subtitle || defaultSub,
      overview:
        parsed.paragraphs[0] ||
        `Structured **${pluralize(unitsList.length, 'Unit')}** and **${pluralize(totalChapters, 'Chapter')}**.`,
      summary: [
        'Organizes the approved Domain scope into sequential Units and Chapters.',
        'Locks chapter order before authoring objectives and topics in Phase 3.',
      ],
      stats: [
        { label: 'Units', value: String(unitsList.length) },
        { label: 'Chapters', value: String(totalChapters) },
      ],
      sectionLabel: 'Course Structure Blueprint',
      sectionCountLabel: `${pluralize(unitsList.length, 'Unit')}, ${pluralize(totalChapters, 'Chapter')}`,
      items: unitsList.map((u, uIdx) => ({
        label: /^unit\s+\d/i.test(u.unitTitle) ? u.unitTitle : `Unit ${uIdx + 1}: ${u.unitTitle}`,
        sublabel: pluralize(u.chapters.length, 'Chapter'),
        bullets: u.chapters.map((ch, cIdx) =>
          /^chapter\s+\d/i.test(ch.chapter)
            ? ch.chapter
            : `Chapter ${uIdx + 1}.${cIdx + 1}: ${ch.chapter}`,
        ),
      })),
      nextActionPrompt:
        parsed.paragraphs.length > 1
          ? parsed.paragraphs[parsed.paragraphs.length - 1]
          : 'Click the Phase 2 report card below to review and approve the Unit & Chapter structure.',
    });
  }

  // 5. Outline Phase 3 Chapter Pedagogical Contents
  if (msg.phase3Report && msg.phase3Report.chapters.length > 0) {
    const rep = msg.phase3Report;
    const parsed = splitParagraphsAndExtractMeta(msg.text);
    const isUpdated = /\bupdated\b/i.test(parsed.heading || '');
    const totalTopics = rep.chapters.reduce((sum, c) => sum + c.topics.length, 0);
    const totalObjectives = rep.chapters.reduce((sum, c) => sum + c.objectives.length, 0);
    const splitHdr = splitScopeHeader(
      parsed.heading || (isUpdated ? 'Phase 3: Updated Chapter Contents' : 'Phase 3: Chapter Contents'),
      parsed.subtitle || rep.unitTitle,
      'Outline',
    );
    return finalizeView({
      badge: isUpdated ? 'Outline · Updated' : 'Outline · Phase 3',
      heading: splitHdr.title,
      subtitle: splitHdr.subtitle || rep.unitTitle,
      overview:
        parsed.paragraphs[0] ||
        `Drafted descriptions, prerequisites, 4 Bloom objectives, and **${pluralize(totalTopics, 'Topic')}** across **${pluralize(rep.chapters.length, 'Chapter')}**.`,
      summary: [
        'Authors chapter descriptions, learner prerequisites, and 4 progressive Bloom objectives.',
        'Defines constructively aligned Topics per Chapter ready for Phase 4 mapping.',
      ],
      stats: [
        { label: 'Chapters', value: String(rep.chapters.length) },
        { label: 'Topics', value: String(totalTopics) },
        { label: 'Bloom Objectives', value: String(totalObjectives) },
      ],
      sectionLabel: 'Chapters & Pedagogical Topics',
      sectionCountLabel: `${pluralize(rep.chapters.length, 'Chapter')}, ${pluralize(totalTopics, 'Topic')}`,
      items: rep.chapters.map((ch, cIdx) => ({
        label: /^chapter\s+\d/i.test(ch.chapter) ? ch.chapter : `Chapter ${cIdx + 1}: ${ch.chapter}`,
        sublabel: `${pluralize(ch.topics.length, 'Topic')}, ${pluralize(ch.objectives.length, 'Bloom Objective')}`,
        bullets: ch.topics.map((tp, tIdx) =>
          /^topic\s+\d/i.test(tp.title) ? tp.title : `Topic ${cIdx + 1}.${tIdx + 1}: ${tp.title}`,
        ),
      })),
      nextActionPrompt:
        parsed.paragraphs.length > 1
          ? parsed.paragraphs[parsed.paragraphs.length - 1]
          : 'Click the Phase 3 report card below to review objectives, prerequisites, and topics before proceeding to Phase 4.',
    });
  }

  // 5b. Outline Phase 4 Mapped Contents Summary
  if (msg.phase4Report && msg.phase4Report.chapters.length > 0) {
    const rep = msg.phase4Report;
    const parsed = splitParagraphsAndExtractMeta(msg.text);
    const totalTopics = rep.chapters.reduce((sum, c) => sum + c.topics.length, 0);
    const totalHeaders = rep.chapters.reduce(
      (sum, c) => sum + c.topics.reduce((ts, t) => ts + t.headers.length, 0),
      0,
    );
    const splitHdr = splitScopeHeader(
      parsed.heading || 'Phase 4: Mapping Contents',
      parsed.subtitle || rep.unitTitle,
      'Outline',
    );
    return finalizeView({
      badge: 'Outline · Phase 4',
      heading: splitHdr.title,
      subtitle: splitHdr.subtitle || rep.unitTitle,
      overview:
        parsed.paragraphs[0] ||
        `Mapped **${pluralize(totalHeaders, 'section')}** across **${pluralize(rep.chapters.length, 'Chapter')}** and **${pluralize(totalTopics, 'Topic')}**.`,
      summary: [
        'Maps refined source-language instructional prose and textbook coordinates per Topic.',
        'Attaches 5-part English Teacher Guides and downstream AI directives.',
      ],
      stats: [
        { label: 'Chapters', value: String(rep.chapters.length) },
        { label: 'Topics', value: String(totalTopics) },
        { label: 'Mapped Headers', value: String(totalHeaders) },
      ],
      sectionLabel: 'Mapped Chapters & Topics',
      sectionCountLabel: `${pluralize(rep.chapters.length, 'Chapter')}, ${pluralize(totalHeaders, 'Header')}`,
      items: rep.chapters.map((ch, cIdx) => {
        const chHeaders = ch.topics.reduce((s, t) => s + t.headers.length, 0);
        return {
          label: /^chapter\s+\d/i.test(ch.chapter) ? ch.chapter : `Chapter ${cIdx + 1}: ${ch.chapter}`,
          sublabel: `${pluralize(ch.topics.length, 'Topic')}, ${pluralize(chHeaders, 'Mapped Header')}`,
          bullets: ch.topics.map(
            (tp, tIdx) => `Topic ${cIdx + 1}.${tIdx + 1}: ${tp.title} (${pluralize(tp.headers.length, 'header')})`,
          ),
        };
      }),
      nextActionPrompt:
        parsed.paragraphs.length > 1
          ? parsed.paragraphs[parsed.paragraphs.length - 1]
          : 'Click the Phase 4 report card below to inspect mapped contents and directives in Review Mode.',
    });
  }

  // 5c. Outline Phase 5 Segmentation Summary
  if (msg.phase5Report && msg.phase5Report.chapters.length > 0) {
    const rep = msg.phase5Report;
    const parsed = splitParagraphsAndExtractMeta(msg.text);
    const totalTopics = rep.chapters.reduce((sum, c) => sum + c.topics.length, 0);
    const totalSegs = rep.chapters.reduce(
      (sum, c) => sum + c.topics.reduce((ts, t) => ts + t.segments.length, 0),
      0,
    );
    const splitHdr = splitScopeHeader(
      parsed.heading || 'Phase 5: Segmentation',
      parsed.subtitle || rep.unitTitle,
      'Outline',
    );
    return finalizeView({
      badge: 'Outline · Phase 5',
      heading: splitHdr.title,
      subtitle: splitHdr.subtitle || rep.unitTitle,
      overview:
        parsed.paragraphs[0] ||
        `Segmented **${pluralize(totalTopics, 'Topic')}** into **${pluralize(totalSegs, 'chronological segment')}**.`,
      summary: [
        'Partitions each mapped Topic into chronological micro-lesson Segments.',
        'Locks segment content and English delivery directives ready for Phase 6 compilation.',
      ],
      stats: [
        { label: 'Chapters', value: String(rep.chapters.length) },
        { label: 'Topics', value: String(totalTopics) },
        { label: 'Segments', value: String(totalSegs) },
      ],
      sectionLabel: 'Segmented Chapters & Topics',
      sectionCountLabel: `${pluralize(rep.chapters.length, 'Chapter')}, ${pluralize(totalSegs, 'Segment')}`,
      items: rep.chapters.map((ch, cIdx) => {
        const chSegs = ch.topics.reduce((s, t) => s + t.segments.length, 0);
        return {
          label: /^chapter\s+\d/i.test(ch.chapter) ? ch.chapter : `Chapter ${cIdx + 1}: ${ch.chapter}`,
          sublabel: `${pluralize(ch.topics.length, 'Topic')}, ${pluralize(chSegs, 'Segment')}`,
          bullets: ch.topics.map(
            (tp, tIdx) => `Topic ${cIdx + 1}.${tIdx + 1}: ${tp.title} (${pluralize(tp.segments.length, 'segment')})`,
          ),
        };
      }),
      nextActionPrompt:
        parsed.paragraphs.length > 1
          ? parsed.paragraphs[parsed.paragraphs.length - 1]
          : 'Click the Phase 5 report card below to review segments and proceed to Phase 6.',
    });
  }

  // 6. Specific Practice / Quiz Structured View (Question Count Clarification, Diagnostic, Surgical)
  const assessmentFallbackStage =
    stageLabel === 'Quiz' ? 'Quiz' : stageLabel === 'Practice' ? 'Practice' : undefined;
  const assessmentBuilt = buildStructuredAssessmentChatView(
    msg.text,
    null,
    assessmentFallbackStage,
  );
  if (assessmentBuilt) {
    return finalizeView(assessmentBuilt);
  }
  const presentBuilt = buildStructuredPresentChatView(msg.text, null);
  if (presentBuilt) {
    return finalizeView(presentBuilt);
  }
  const resourceBuilt = buildStructuredResourceChatView(
    msg.text,
    msg.inlineInputPrompt?.kind === 'resource_setup'
      ? msg.inlineInputPrompt.topicCount ?? null
      : null,
  );
  if (resourceBuilt) {
    return finalizeView(resourceBuilt);
  }

  // 6b. Report-Scoped Feedback Prompt (`Please describe the edit to be made in **...**.`)
  const feedbackPromptMatch = String(msg.text ?? '')
    .trim()
    .match(/^Please describe the edit to be made in \*\*(.+?)\*\*\.?$/i);
  if (feedbackPromptMatch) {
    const splitHdr = splitScopeHeader(feedbackPromptMatch[1], undefined, stageLabel);
    return finalizeView({
      badge: `${stageLabel} · Feedback`,
      heading: splitHdr.title,
      ...(splitHdr.subtitle ? { subtitle: splitHdr.subtitle } : {}),
      overview: 'Describe the specific edit you would like Aura to apply to this report.',
      items: [],
      nextActionPrompt: 'Submit your requested edit in the feedback input card.',
    });
  }

  // 7. Missing Target (`needs_target`: `pickChapter` / `pickPart`)
  const picksChapter = Boolean(msg.choices?.some(c => c.id === 'pickChapter'));
  const picksPart = Boolean(msg.choices?.some(c => c.id === 'pickPart'));
  if ((picksChapter || picksPart) && !msg.isBot) {
    const parsed = splitParagraphsAndExtractMeta(msg.text);
    const btnLabel = msg.choices?.[0]?.label || (picksPart ? 'Select Part' : 'Select Chapter');
    const targetWord = picksPart ? 'Topic' : 'Chapter';
    const defaultSub = picksPart ? chapterTitle : subjectLabel;
    const splitHdr = splitScopeHeader(
      parsed.heading ||
        (picksPart ? 'Topic Selection Required' : 'Chapter Selection Required'),
      parsed.subtitle || defaultSub || undefined,
      stageLabel,
    );
    return finalizeView({
      badge: `${stageLabel} · Target Required`,
      heading: splitHdr.title,
      ...(splitHdr.subtitle ? { subtitle: splitHdr.subtitle } : {}),
      overview:
        parsed.paragraphs[0] ||
        `**${stageLabel}** content${subjectLabel ? ` for **${subjectLabel}**` : ''} requires an active ${targetWord}. Select a ${targetWord} first so Aura can load its curriculum scope.`,
      sectionLabel: 'Required Target Setup',
      sectionCountLabel:
        parsed.items.length > 0 ? pluralize(parsed.items.length, 'Step') : '2 Steps',
      items:
        parsed.items.length > 0
          ? parsed.items
          : [
              {
                label: `Choose Target ${targetWord}`,
                detail: `Click **${btnLabel}** below or open the Workspace Pane to select your target ${targetWord}.`,
              },
              {
                label: `Continue ${stageLabel} Workflow`,
                detail: `Once selected, Aura will load the ${targetWord.toLowerCase()} context and proceed immediately.`,
              },
            ],
      nextActionPrompt:
        parsed.quotes[0] ||
        (parsed.paragraphs.length > 1
          ? parsed.paragraphs[parsed.paragraphs.length - 1]
          : `Click **${btnLabel}** below to choose your target and continue.`),
    });
  }

  // 8. Forge Bot Welcome & Workspace Briefings (`msg.isBot === true`)
  if (msg.isBot) {
    if (msg.id === 'welcome' || /^welcome-/i.test(String(msg.id ?? ''))) {
      return finalizeView({
        badge: 'Forge Bot · Welcome',
        heading: 'Welcome to Aura Content Engine',
        overview:
          'Select a Class and Subject in the Workspace Pane, then describe the curriculum content you want to build or audit.',
        summary: [
          'Supports end-to-end authoring across Source, Outline, Resource, Practice, Quiz, Lesson, and Present.',
          'Routes every generated artifact through Review Mode before saving to your workspace.',
        ],
        stats: [
          { label: 'Curriculum Stages', value: '7 Stages' },
          { label: 'Review Gate', value: 'Report, Preview & JSON' },
        ],
        sectionLabel: 'Curriculum Stages',
        sectionCountLabel: '3 Stage Groups',
        items: [
          {
            label: 'Source & Outline',
            detail: 'Upload syllabi and textbooks, then compile Units, Chapters, Topics, and Segments.',
          },
          {
            label: 'Resource, Practice & Quiz',
            detail: 'Build study resources and 2-phase Examinable Domain question banks per Chapter.',
          },
          {
            label: 'Lesson & Present',
            detail: 'Generate structured teaching plans and segment-by-segment classroom presentations.',
          },
        ],
        nextActionPrompt: 'Open the Workspace Pane at the top-left to pick a Class and Subject.',
      });
    }

    const parsed = splitParagraphsAndExtractMeta(msg.text);
    const botBadge =
      msg.choiceAction === 'delete' || /permanently delete/i.test(msg.text)
        ? 'Source · Confirm Delete'
        : msg.choiceAction === 'file'
          ? 'Source · Documents'
          : msg.choiceAction === 'task'
            ? 'Source · Library Tasks'
            : `${stageLabel} · Workspace`;
    const rawBotHeading =
      parsed.heading ||
      (msg.choiceAction === 'file'
        ? 'Select a Document to Open'
        : msg.choiceAction === 'delete'
          ? 'Select a Source Document to Delete'
          : `${stageLabel} Workspace`);
    const splitBotHdr = splitScopeHeader(
      rawBotHeading,
      parsed.subtitle || (subjectLabel && !parsed.heading ? subjectLabel : undefined),
      stageLabel,
    );
    const overview =
      parsed.paragraphs.join(' ') ||
      (parsed.items.length > 0
        ? `Review the current ${stageLabel} workspace details below.`
        : splitBotHdr.title);
    return finalizeView({
      badge: botBadge,
      heading: splitBotHdr.title,
      ...(splitBotHdr.subtitle ? { subtitle: splitBotHdr.subtitle } : {}),
      overview: overview === splitBotHdr.title ? `Select an option below to continue in ${stageLabel}.` : overview,
      ...(msg.choices && msg.choices.length > 0
        ? {
            stats: [
              { label: 'Stage', value: stageLabel },
              { label: 'Available Actions', value: pluralize(msg.choices.length, 'Option') },
            ],
          }
        : {}),
      ...(parsed.items.length > 0
        ? {
            sectionLabel:
              /permanently delete/i.test(splitBotHdr.title)
                ? 'What Will Be Removed'
                : 'Workspace Summary',
            sectionCountLabel: pluralize(parsed.items.length, 'Item'),
          }
        : {}),
      items: parsed.items,
      ...(parsed.quotes[0] ? { nextActionPrompt: parsed.quotes[0] } : {}),
    });
  }

  // 9. Universal Assistant Structured Fallback (Covers Outline Prerequisite Gates, Phase 4/5/6, Surgical, Consultations, Slash Commands, and ALL General `conversation` Replies)
  const parsed = splitParagraphsAndExtractMeta(msg.text);
  const fullLower = (parsed.heading || '') + ' ' + (parsed.paragraphs[0] || '');

  const badge = msg.inlineInputPrompt
    ? `${stageLabel} · Input Needed`
    : /prerequisite|required|permission/i.test(parsed.heading || '')
      ? `${stageLabel} · Input Needed`
      : /surgical/i.test(parsed.heading || '')
        ? `${stageLabel} · Surgical`
        : /diagnostic|consultation/i.test(parsed.heading || '')
          ? `${stageLabel} · Consultation`
          : /phase\s*(\d[ab]?)/i.test(parsed.heading || '')
            ? `${stageLabel} · Phase ${(parsed.heading || '').match(/phase\s*(\d[ab]?)/i)?.[1]?.toUpperCase()}`
            : /generation usage/i.test(fullLower)
              ? 'Engine · Usage'
              : /slash commands|engine commands|help/i.test(fullLower) && parsed.items.length > 0
                ? 'Engine · Commands'
                : /^cancelled\b/i.test(parsed.heading || '')
                  ? 'Engine · Cancelled'
                  : `${stageLabel} · Guidance`;

  let items = [...parsed.items];
  let overview = '';
  let nextActionPrompt = parsed.quotes[0] || '';

  const remainingParas = [...parsed.paragraphs];
  if (!nextActionPrompt && remainingParas.length >= 2) {
    const lastPara = remainingParas[remainingParas.length - 1];
    if (CALL_TO_ACTION_SENTENCE_RE.test(lastPara) || lastPara.endsWith('?')) {
      nextActionPrompt = remainingParas.pop()!;
    }
  }

  if (remainingParas.length > 0) {
    overview = remainingParas[0];
    // Additional paragraphs become structured key points when no explicit bullet list was provided
    if (items.length === 0 && remainingParas.length > 1) {
      items = remainingParas.slice(1).map((p, idx) => ({
        label: `Key Point ${idx + 1}`,
        detail: p,
      }));
    } else if (items.length === 0) {
      // If a single long paragraph has 3+ sentences, split lead overview + structured points + trailing CTA
      const sentences = splitIntoSentences(overview);
      if (sentences.length >= 3) {
        overview = sentences[0];
        const tailSentences = sentences.slice(1);
        if (
          !nextActionPrompt &&
          tailSentences.length >= 2 &&
          (CALL_TO_ACTION_SENTENCE_RE.test(tailSentences[tailSentences.length - 1]) ||
            tailSentences[tailSentences.length - 1].endsWith('?'))
        ) {
          nextActionPrompt = tailSentences.pop()!;
        }
        if (tailSentences.length > 0) {
          items = tailSentences.map((s, idx) => ({
            label: `Point ${idx + 1}`,
            detail: s,
          }));
        }
      } else if (
        sentences.length === 2 &&
        !nextActionPrompt &&
        (CALL_TO_ACTION_SENTENCE_RE.test(sentences[1]) || sentences[1].endsWith('?'))
      ) {
        overview = sentences[0];
        nextActionPrompt = sentences[1];
      }
    }
  }

  const fallbackScope = chapterTitle || subjectLabel || '';
  const splitHdr = splitScopeHeader(
    parsed.heading || `${stageLabel} Guidance`,
    parsed.subtitle || (!parsed.heading && fallbackScope ? fallbackScope : undefined),
    stageLabel,
  );

  if (!overview && items.length > 0) {
    overview = `Review the ${items.length} structured item${items.length === 1 ? '' : 's'} below.`;
  } else if (!overview) {
    overview = stripEmojisAndLeadIcons(msg.text) || 'Ready for your next instruction.';
  }

  // Promote concise key-value metric rows into `stats` on `/usage` and `/status` cards
  let universalStats: Array<{ label: string; value: string }> | undefined;
  if ((/usage/i.test(badge) || /^workspace status$/i.test(splitHdr.title)) && items.length >= 2) {
    const extractedStats: Array<{ label: string; value: string }> = [];
    const remainingItems: StructuredAssessmentChatItem[] = [];
    for (const item of items) {
      if (
        item.detail &&
        (!item.bullets || item.bullets.length === 0) &&
        item.label.length <= 36 &&
        item.detail.length <= 44
      ) {
        extractedStats.push({ label: item.label, value: item.detail });
      } else {
        remainingItems.push(item);
      }
    }
    if (extractedStats.length >= 2) {
      universalStats = extractedStats;
      items = remainingItems;
    }
  }

  return finalizeView({
    badge,
    heading: splitHdr.title,
    ...(splitHdr.subtitle ? { subtitle: splitHdr.subtitle } : {}),
    overview,
    ...(universalStats ? { stats: universalStats } : {}),
    ...(items.length > 0
      ? {
          sectionLabel: /usage/i.test(badge)
            ? 'Usage Metrics'
            : /surgical/i.test(badge)
              ? 'Surgical Scope'
              : /input needed/i.test(badge)
                ? 'Required Setup'
                : 'Key Highlights',
          sectionCountLabel: pluralize(items.length, 'Item'),
        }
      : {}),
    items,
    ...(parsed.extraMarkdownBlocks.length > 0
      ? { extraMarkdown: parsed.extraMarkdownBlocks.join('\n\n') }
      : {}),
    ...(nextActionPrompt ? { nextActionPrompt } : {}),
  });
}
