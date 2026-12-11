import {
  cleanInstructionalCommentParagraph,
  cleanMappedContentProse,
  isOutlinePhase4ReportComplete,
  isOutlinePhase4TopicComplete,
  getOutlinePhase4TopicIncompleteReason,
  isOutlinePhase5ReportComplete,
  isOutlinePhase5SegmentComplete,
  resolveTopicPlannedSegments,
  type EngineOutlineCardSection,
  type EngineOutlinePhase1DomainReport,
  type EngineOutlinePhase1ScopeEntry,
  type EngineOutlinePhase2AReport,
  type EngineOutlinePhase2ASubdomain,
  type EngineOutlinePhase2BChapter,
  type EngineOutlinePhase2BReport,
  type EngineOutlinePhase3Chapter,
  type EngineOutlinePhase3Report,
  type EngineOutlinePhase3Topic,
  type EngineOutlinePhase4Report,
  type EngineOutlinePhase4Topic,
  type EngineOutlinePhase5Report,
  type EngineOutlinePhase5Segment,
  type EngineOutlinePhase5Topic,
} from '../../../utils/engineRequestHandler';
import type { DemoReview, ReviewAnalysis } from './EngineReviewView';
import {
  chapterVolume,
  findSavedChapter,
  findSavedUnit,
  headerCoordinate,
  roughWordCount,
  savedChapters,
  savedHeadersByCoordinate,
  textbookHeadingIndex,
  topicVolume,
  type OutlineProbeSources,
  type SavedChapter,
  type SavedChapterMatch,
  type SavedHeader,
  type StoredVolume,
  type TextbookHeading,
  type TextbookHeadingIndex,
} from './outlineContentProbe';

// Outline phase reports 1–3 presented in the review report view as report-only reviews: nothing is
// proposed for saving, and approving only hands off to the next phase.

type Labels = { className?: string; subjectName?: string };
type Change = DemoReview['report']['changes'][number];
type Section = NonNullable<Change['sections']>[number];
export type OutlinePhaseReview = { review: DemoReview; analysis: ReviewAnalysis };

const SCOPE_ACTIONS: Record<EngineOutlinePhase1ScopeEntry['action'], string> = {
  aligned: 'aligned',
  upgrade: 'needs upgrade',
  add_from_textbook: 'in textbook · add',
  synthesize: 'missing · synthesize',
  drift: 'outline drift',
  skip: 'out of scope',
};

const AUDIT_LABELS = [
  ['descriptionStatus', 'Description'],
  ['objectivesStatus', 'Objectives (Rule of 4)'],
  ['prerequisitesStatus', 'Prerequisites'],
  ['headersStatus', 'Headers'],
  ['segmentsStatus', 'Segments'],
] as const;

const formatObjectiveStatement = (raw: string): string => {
  let text = String(raw ?? '').trim();
  if (!text) return '';
  text = text
    .replace(/^(?:\d+\s*[·.)\-:]\s*)?(?:(?:Remember|Understand|Apply|Analyze|Analyse|Evaluate|Create|Identify|Explain|Predict|Synthesize)(?:\s*\/\s*(?:Remember|Understand|Apply|Analyze|Analyse|Evaluate|Create|Identify|Explain|Predict|Synthesize))*)\s*:\s*/i, '')
    .replace(/^(?:Level\s*\d+|Objective\s*\d+)\s*[:·\-]\s*/i, '')
    .replace(/\s*\((?:Remember|Understand|Apply|Analyze|Analyse|Evaluate|Create|Identify|Explain|Predict|Synthesize)(?:\s*\/\s*(?:Remember|Understand|Apply|Analyze|Analyse|Evaluate|Create|Identify|Explain|Predict|Synthesize))*\)\s*\.?$/i, m => (m.trim().endsWith('.') ? '.' : ''))
    .trim();
  if (/^You\s+will\s+be\s+able\s+to\b/i.test(text)) {
    return text.replace(/^you\s+will\s+be\s+able\s+to\b/i, 'You will be able to');
  }
  if (/^(?:Students?|Learners?|Pupils?)\s+will\s+be\s+able\s+to\b/i.test(text)) {
    return text.replace(/^(?:Students?|Learners?|Pupils?)\s+will\s+be\s+able\s+to\b/i, 'You will be able to');
  }
  if (/^To\s+be\s+able\s+to\b/i.test(text)) {
    return text.replace(/^To\s+be\s+able\s+to\b/i, 'You will be able to');
  }
  if (/^To\s+[a-z]/i.test(text)) {
    return `You will be able to ${text.slice(3).trim()}`;
  }
  return `You will be able to ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
};

const TOPIC_SOURCES: Record<EngineOutlinePhase3Topic['sourceType'], string> = {
  textbook: 'textbook',
  synthesized: 'synthesized gap',
  upgrade: 'upgrade',
};

const scopeAction = (entry: EngineOutlinePhase1ScopeEntry) => SCOPE_ACTIONS[entry.action] ?? SCOPE_ACTIONS.skip;
const sentences = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' ');
/** A labelled list on a report entry, omitted when empty. */
const section = (label: string, items: string[] = []): Section[] => (items.length ? [{ label, items }] : []);
/**
 * The AI's `sections` for a card, listed under its Summary as Sections and omitted when there are none.
 * Saved reports are restored as-is, so entries without a string title and non-string items are skipped.
 */
const cardSections = (sections: EngineOutlineCardSection[] | undefined): Pick<Change, 'summarySections'> => {
  const items = (Array.isArray(sections) ? sections : []).flatMap((entry): Section['items'] => {
    const title = typeof entry?.title === 'string' ? entry.title.trim() : '';
    if (!title) return [];
    const covered = Array.isArray(entry.items)
      ? entry.items.filter((item): item is string => typeof item === 'string').map(item => item.trim()).filter(Boolean)
      : [];
    return [covered.length ? { text: title, items: covered } : title];
  });
  return items.length ? { summarySections: items } : {};
};

const reportReview = (title: string, report: DemoReview['report']): DemoReview => ({
  stage: 'Outline',
  chapter: title,
  target: title,
  // Nothing is proposed, so there is no document to compare.
  before: [],
  after: [],
  report,
});

const details = (labels: Labels, phase: string, unitId?: string): ReviewAnalysis['details'] => [
  { label: 'Class', value: labels.className || 'Not provided' },
  { label: 'Subject', value: labels.subjectName || 'Not provided' },
  { label: 'Phase', value: phase },
  ...(unitId ? [{ label: 'Unit ID', value: unitId }] : []),
];

const decisions = (phase: string, title: string, next: string, nextName: string) => ({
  approveDescription: `Proceed with "${title}" into ${next} (${nextName}). Nothing is written to the outline.`,
  declineDescription: 'Close this report. The outline is unchanged.',
  note: `${phase} report. Approving proceeds to ${next}; nothing is saved to the outline.`,
});

const scopeChange = (entry: EngineOutlinePhase1ScopeEntry): Change => {
  const audit: NonNullable<EngineOutlinePhase1ScopeEntry['auditDetails']> = entry.auditDetails ?? {};
  return {
    title: entry.title,
    description: entry.description || 'No description provided.',
    reason: entry.reason,
    summary: entry.summary,
    ...cardSections(entry.sections),
    action: scopeAction(entry),
    path: entry.path,
    sections: [
      ...section('Audit', AUDIT_LABELS.filter(([key]) => audit[key]).map(([key, label]) => `${label}: ${audit[key]}`)),
      ...section('Sources', entry.coordinates),
    ],
  };
};

export function phase1DomainReview(domain: EngineOutlinePhase1DomainReport, labels: Labels): OutlinePhaseReview {
  return {
    review: reportReview(domain.title, {
      summary: domain.summary,
      // Gaps first, then out-of-scope material, then what already aligns.
      changes: [...domain.missingScope, ...domain.outOfScope, ...domain.alignedScope].map(scopeChange),
      warnings: domain.warnings,
    }),
    analysis: {
      details: [
        ...details(labels, domain.isExistingUnit ? 'Phase 1 · Existing unit audit' : 'Phase 1 · Domain alignment'),
        ...(domain.subtitle ? [{ label: 'Scope', value: domain.subtitle }] : []),
      ],
      stats: [
        { label: 'Aligned', count: domain.stats.aligned },
        { label: 'Missing / upgrade', count: domain.stats.missing },
        { label: 'Out of scope', count: domain.stats.outOfScope },
        { label: 'Chapters', count: domain.stats.chaptersCount },
        { label: 'Topics', count: domain.stats.topicsCount },
        { label: 'Warnings', count: domain.warnings.length },
      ],
      ...decisions('Phase 1', domain.title, 'Phase 2A', 'Finding Domain Scope'),
    },
  };
}

const plural = (count: number, noun: string) => `${count.toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`;
const named = (value: unknown, fallback: string) => (typeof value === 'string' && value.trim() ? value.trim() : fallback);
/** A cited reference in quotes, unless it already carries its own (e.g. `Ch 2.3 "Sound"`). */
const quoted = (value: string) => (/["“”]/.test(value) ? value : `"${value}"`);
const wordCount = (count: number) => (count ? `≈${plural(count, 'word')}` : 'no saved text');
const volumeText = (volume: StoredVolume) => [plural(volume.headers, 'header'), plural(volume.segments, 'segment'), wordCount(volume.words)].join(' · ');
/** Long sub-lists are cut short; the counts beside them stay complete. */
const capped = (items: string[], limit = 12) => (items.length > limit ? [...items.slice(0, limit), `…and ${items.length - limit} more`] : items);

const chapterLabel = (saved: SavedChapter) => `Ch ${saved.unitNumber}.${saved.chapterNumber} "${named(saved.chapter.title, 'Untitled chapter')}"`;
const chapterKey = (saved: SavedChapter) => `${saved.unitNumber}.${saved.chapterNumber}`;

const matchNote = (saved: SavedChapterMatch, reference: string) =>
  saved.matchedBy === 'id'
    ? `stored id ${saved.id}`
    : [saved.matchedBy === 'title' ? 'matched by exact title' : `matched by position; the report cited ${quoted(reference)}`, saved.id && `stored id ${saved.id}`].filter(Boolean).join(' · ');

/** Which subdomains map the textbook heading a saved header was picked from. */
const mappingNote = (mappedBy: number[], subdomainIndex: number) => {
  const others = mappedBy.filter(other => other !== subdomainIndex).map(other => `Subdomain ${other + 1}`).join(', ');
  if (mappedBy.includes(subdomainIndex)) return others ? `mapped here and by ${others}` : 'mapped here';
  return others ? `mapped by ${others}` : '';
};

/**
 * What the existing chapter a subdomain draws on holds in the saved outline. With the heading index
 * loaded (`mappedBy`), each saved header notes the subdomains mapping its textbook heading, showing
 * how the chapter's material divides between them.
 */
const savedChapterSections = (
  saved: SavedChapterMatch,
  reference: string,
  sharedWith: string[],
  subdomainIndex: number,
  mappedBy: Map<string, number[]> | null,
): Section[] => {
  const { chapter } = saved;
  const volume = chapterVolume(chapter);
  const listed = (label: string, items: string[]) => (items.length ? { text: `${label} (${items.length})`, items } : `${label}: none saved`);
  const mappedTo = (heading: { id?: unknown }) => mappedBy?.get(headerCoordinate(heading)) ?? [];
  const mappedHere = chapter.topics.flatMap(topic => topic.headings).filter(heading => mappedTo(heading).includes(subdomainIndex)).length;
  return [
    {
      label: 'Saved chapter content',
      summary: `Unit ${saved.unitNumber} · ${saved.unitTitle || 'Untitled unit'} → Ch ${saved.unitNumber}.${saved.chapterNumber} · ${named(chapter.title, 'Untitled chapter')} · ${matchNote(saved, reference)}`,
      items: [
        `Description: ${named(chapter.description, 'none saved')}`,
        listed('Objectives', chapter.objectives),
        listed('Prerequisites', chapter.prerequisites),
        ...sharedWith.map(other => `Also drawn on by ${other}`),
      ],
    },
    {
      label: 'Saved topics',
      summary: chapter.topics.length
        ? [plural(volume.topics, 'topic'), volumeText(volume), mappedBy && volume.headers ? `${mappedHere} of ${plural(volume.headers, 'header')} mapped here` : '']
          .filter(Boolean).join(' · ')
        : 'No topics saved in this chapter.',
      items: chapter.topics.map((topic, topicIndex) => ({
        text: `${topicIndex + 1}. ${named(topic.title, 'Untitled topic')} · ${volumeText(topicVolume(topic))}`,
        // Listed in full: this is the inventory the chapter is judged by.
        items: [
          ...topic.headings.map(heading => [
            `Header: ${named(heading.title, 'Untitled header')}${heading.level ? ` (H${heading.level})` : ''}`,
            wordCount(roughWordCount(heading.content)),
            mappingNote(mappedTo(heading), subdomainIndex),
          ].filter(Boolean).join(' · ')),
          ...topic.segments.map(segment => `Segment: ${named(segment.title, 'Untitled segment')} · ${wordCount(roughWordCount(segment.content))}`),
        ],
      })),
    },
  ];
};

/** The textbook headings a subdomain cites, as found in the marked heading index. */
const probeTextbook = (entries: EngineOutlinePhase1ScopeEntry[], index: TextbookHeadingIndex) => {
  const cited = [...new Set(entries.flatMap(entry => entry.coordinates ?? []).map(coordinate => coordinate.trim()).filter(Boolean))];
  const found = new Map<string, TextbookHeading>();
  const missing: string[] = [];
  for (const coordinate of cited) {
    const heading = index.find(coordinate);
    if (heading) found.set(heading.coordinate, heading);
    else missing.push(coordinate);
  }
  const headings = [...found.values()];
  const nested = new Set(headings.flatMap(heading => heading.subsections));
  /** Mapped headings plus every heading nested beneath them. */
  const covered = new Set([...found.keys(), ...nested]);
  // A mapped heading inside another mapped heading is counted once, through the outer one.
  const outer = headings.filter(heading => !nested.has(heading.coordinate));
  const measured = outer.filter(heading => heading.lines !== undefined);
  return {
    cited: cited.length,
    headings,
    missing,
    subsections: [...nested].filter(coordinate => !found.has(coordinate)).length,
    covered,
    total: covered.size,
    lines: measured.length ? { count: measured.reduce((sum, heading) => sum + (heading.lines ?? 0), 0), partial: measured.length < outer.length } : undefined,
  };
};
type TextbookProbe = ReturnType<typeof probeTextbook>;

const headingSize = (heading: TextbookHeading) =>
  [heading.subsections.length ? plural(heading.subsections.length, 'subsection') : 'no subsections', heading.lines !== undefined && plural(heading.lines, 'source line')].filter(Boolean).join(' · ');

const textbookLine = (probe: TextbookProbe, index: TextbookHeadingIndex, share?: number) => {
  if (!probe.cited) return 'Textbook: no headings cited';
  if (!index.headingCount) return `Textbook: ${plural(probe.cited, 'cited coordinate')} · heading index not loaded`;
  if (!probe.headings.length) return `Textbook: ${plural(probe.cited, 'cited coordinate')}, none in the marked heading index`;
  return [
    `Textbook: ${plural(probe.headings.length, 'mapped heading')}`,
    plural(probe.subsections, 'subsection'),
    probe.lines && `${probe.lines.count.toLocaleString('en-US')}${probe.lines.partial ? '+' : ''} source lines`,
    share !== undefined && `${share}% of the textbook headings mapped in this domain`,
  ].filter(Boolean).join(' · ');
};

/** Mapped headings with their subsection structure, from the marked heading index. */
const textbookSections = (entries: EngineOutlinePhase1ScopeEntry[], index: TextbookHeadingIndex): Section[] => {
  if (!entries.length) return [];
  if (!index.headingCount) {
    return [{
      label: 'Mapped textbook headings',
      summary: 'Marked heading index not loaded, so subsections cannot be shown.',
      items: entries.map(entry => (entry.coordinates?.length ? `${entry.title} (${entry.coordinates.join(', ')})` : entry.title)),
    }];
  }
  const shown = new Set<string>();
  const items = entries.flatMap((entry): Section['items'] => {
    const coordinates = (entry.coordinates ?? []).map(coordinate => coordinate.trim()).filter(Boolean);
    if (!coordinates.length) return [`${entry.title} · no textbook coordinate cited`];
    return coordinates.flatMap((coordinate): Section['items'] => {
      const heading = index.find(coordinate);
      if (!heading) return [`${entry.title} · ${coordinate} is not in the marked heading index`];
      if (shown.has(heading.coordinate)) return [];
      shown.add(heading.coordinate);
      const title = entry.title.trim().toLowerCase() === heading.text.toLowerCase() ? heading.text : `${entry.title} → ${heading.text}`;
      return [{
        text: `${title} (H${heading.level}, ${heading.fileTitle}) · ${headingSize(heading)}`,
        items: capped(heading.children.map(child => (child.nested ? `${child.text} · ${plural(child.nested, 'nested heading')}` : child.text))),
      }];
    });
  });
  return [{ label: 'Mapped textbook headings', items }];
};

/** Where the textbook material a subdomain maps is already saved: the saved headers picked from those headings. */
const alreadySavedSection = (textbook: TextbookProbe, savedHeaders: Map<string, SavedHeader[]>): Section[] => {
  const headers = [...textbook.covered]
    .flatMap(coordinate => savedHeaders.get(coordinate) ?? [])
    .sort((a, b) => a.saved.unitNumber - b.saved.unitNumber || a.saved.chapterNumber - b.saved.chapterNumber || a.topicIndex - b.topicIndex || a.headingIndex - b.headingIndex);
  const byChapter: { saved: SavedChapter; headers: SavedHeader[] }[] = [];
  for (const header of headers) {
    const last = byChapter[byChapter.length - 1];
    if (last && chapterKey(last.saved) === chapterKey(header.saved)) last.headers.push(header);
    else byChapter.push({ saved: header.saved, headers: [header] });
  }
  return [{
    label: 'Already in the saved outline',
    summary: headers.length
      ? `From its mapped textbook headings: ${plural(headers.length, 'header')} already saved in ${plural(byChapter.length, 'chapter')}.`
      : 'None of its mapped textbook headings are saved as outline headers yet.',
    items: byChapter.map(({ saved, headers: held }) => ({
      text: `${chapterLabel(saved)} · ${plural(held.length, 'header')}`,
      items: [...new Set(held.map(header => header.topicIndex))].map(topicIndex =>
        `${topicIndex + 1}. ${named(saved.chapter.topics[topicIndex]?.title, 'Untitled topic')}: ${held.filter(header => header.topicIndex === topicIndex).map(header => header.title).join(', ')}`),
    })),
  }];
};

/**
 * Phase 2A subdomains are provisional groupings, so each entry probes what it would hold — the saved
 * chapter it draws on (in full), the textbook headings it maps, and where those headings are already
 * saved — for the reviewer to judge whether it is overloaded and should be split. `sources` is the
 * saved outline and marked textbooks; without them only the AI's report is shown.
 */
export function phase2AReview(report: EngineOutlinePhase2AReport, labels: Labels, sources: OutlineProbeSources = {}): OutlinePhaseReview {
  const total = (pick: (subdomain: EngineOutlinePhase2ASubdomain) => unknown[]) =>
    report.subdomains.reduce((sum, subdomain) => sum + pick(subdomain).length, 0);
  const outlineLoaded = !!sources.outline;
  const chapters = savedChapters(sources.outline);
  const unitNumber = findSavedUnit(sources.outline, { id: report.unitId, title: report.domainTitle });
  const index = textbookHeadingIndex(sources.libraryFiles);
  const probes = report.subdomains.map(subdomain => {
    const reference = subdomain.existingChapterTitle || subdomain.existingChapterId || '';
    return {
      subdomain,
      reference,
      saved: reference ? findSavedChapter(chapters, { id: subdomain.existingChapterId, title: subdomain.existingChapterTitle, unitNumber }) : null,
      textbook: probeTextbook([...subdomain.alignedItems, ...subdomain.missingItems], index),
    };
  });
  const domainTextbook = probes.reduce((sum, probe) => sum + probe.textbook.total, 0);
  // Saved chapters that several subdomains draw on.
  const drawnOnBy = new Map<string, number[]>();
  probes.forEach(({ saved }, subdomainIndex) => {
    if (!saved) return;
    const key = chapterKey(saved);
    drawnOnBy.set(key, [...(drawnOnBy.get(key) ?? []), subdomainIndex]);
  });
  // Saved headers are matched to subdomains by the exact textbook coordinate they were picked from,
  // which needs the heading index for the headings nested beneath each mapped one.
  const mappingKnown = outlineLoaded && index.headingCount > 0;
  const savedHeaders = savedHeadersByCoordinate(chapters);
  const mappedBy = new Map<string, number[]>();
  probes.forEach(({ textbook }, subdomainIndex) =>
    textbook.covered.forEach(coordinate => mappedBy.set(coordinate, [...(mappedBy.get(coordinate) ?? []), subdomainIndex])));
  const drawnOn = new Set([...drawnOnBy.keys(), ...[...mappedBy.keys()].flatMap(coordinate => (savedHeaders.get(coordinate) ?? []).map(header => chapterKey(header.saved)))]);
  // Saved chapters of the domain's unit that no subdomain references or maps a saved header of.
  const untouched = mappingKnown && unitNumber !== undefined ? chapters.filter(saved => saved.unitNumber === unitNumber && !drawnOn.has(chapterKey(saved))) : [];
  const subdomainName = (subdomainIndex: number) => `Subdomain ${subdomainIndex + 1} "${report.subdomains[subdomainIndex].title}"`;
  return {
    review: reportReview(report.domainTitle, {
      summary: report.summary,
      changes: probes.map(({ subdomain, reference, saved, textbook }, subdomainIndex) => {
        const volume = saved && chapterVolume(saved.chapter);
        const sharedWith = saved ? (drawnOnBy.get(chapterKey(saved)) ?? []).filter(other => other !== subdomainIndex).map(subdomainName) : [];
        return {
          title: subdomain.title,
          description: subdomain.rationale || 'No rationale provided.',
          reason: '',
          summary: subdomain.summary,
          ...cardSections(subdomain.sections),
          action: saved ? 'existing saved chapter' : reference ? 'existing chapter · unverified' : 'new subdomain',
          path: [report.domainTitle, `Subdomain ${subdomainIndex + 1}`],
          sections: [
            {
              label: 'Size at a glance',
              items: [
                volume ? `Saved chapter: ${plural(volume.topics, 'topic')} · ${volumeText(volume)}`
                  : !reference ? 'Saved chapter: none referenced (new grouping)'
                  : outlineLoaded ? `Saved chapter: ${quoted(reference)} not found in the saved outline`
                  : 'Saved chapter: saved outline not loaded yet',
                textbookLine(textbook, index, report.subdomains.length > 1 && domainTextbook ? Math.round((100 * textbook.total) / domainTextbook) : undefined),
                `Proposed: ${plural(subdomain.estimatedTopics.length, 'planned topic')} · ${plural(subdomain.missingItems.length, 'integrated gap')}`,
              ],
            },
            ...(saved
              ? savedChapterSections(saved, reference, sharedWith, subdomainIndex, mappingKnown ? mappedBy : null)
              : reference
                ? [{
                  label: 'Saved chapter content',
                  summary: outlineLoaded
                    ? `${quoted(reference)} does not match exactly one chapter of the saved outline by stored id, exact title or Ch U.C label, so its saved content cannot be shown.`
                    : `Saved outline not loaded yet, so the saved content of ${quoted(reference)} cannot be shown.`,
                  items: [],
                }]
                : []),
            ...textbookSections(subdomain.alignedItems, index),
            ...(mappingKnown && textbook.headings.length ? alreadySavedSection(textbook, savedHeaders) : []),
            ...section('Integrated gaps', subdomain.missingItems.map(entry => [
              `${entry.title} (${scopeAction(entry)})`,
              ...(entry.coordinates ?? []).flatMap(coordinate => {
                const heading = index.find(coordinate);
                return heading ? [`textbook ${heading.text} · ${headingSize(heading)}`] : [];
              }),
            ].join(' · '))),
            ...section('Planned topics (provisional)', subdomain.estimatedTopics),
          ],
        };
      }),
      warnings: [
        ...(!outlineLoaded && probes.some(probe => probe.reference) ? ['Saved outline not loaded yet, so the existing chapters these subdomains draw on cannot be shown.'] : []),
        ...probes.flatMap(({ subdomain, reference, saved, textbook }) => [
          ...(outlineLoaded && reference && !saved ? [`"${subdomain.title}": existing chapter ${quoted(reference)} does not match exactly one chapter of the saved outline.`] : []),
          ...(index.headingCount && textbook.missing.length
            ? [`"${subdomain.title}": ${plural(textbook.missing.length, 'textbook coordinate')} not in the marked heading index (${textbook.missing.slice(0, 3).join(', ')}${textbook.missing.length > 3 ? ', …' : ''}).`]
            : []),
        ]),
        ...[...drawnOnBy.values()].filter(group => group.length > 1).map(group =>
          `Saved chapter ${chapterLabel(probes[group[0]].saved!)} is drawn on by ${group.map(subdomainName).join(', ')}; check how its saved topics divide between them.`),
        ...(untouched.length
          ? [`No subdomain references or maps a saved header of ${untouched.map(chapterLabel).join(', ')} in Unit ${unitNumber} "${named(untouched[0].unitTitle, 'Untitled unit')}".`]
          : []),
      ],
    }),
    analysis: {
      details: [
        ...details(labels, 'Phase 2A · Finding domain scope', report.unitId),
        { label: 'Saved outline', value: sources.outline ? `${plural(sources.outline.units.length, 'unit')} · ${plural(chapters.length, 'chapter')}` : 'Not loaded yet' },
        { label: 'Textbook headings', value: index.headingCount ? plural(index.headingCount, 'heading') : 'Not loaded' },
      ],
      stats: [
        { label: 'Subdomains', count: report.subdomains.length },
        { label: 'Existing chapters', count: probes.filter(probe => probe.reference).length },
        { label: 'Aligned headings', count: total(subdomain => subdomain.alignedItems) },
        { label: 'Integrated gaps', count: total(subdomain => subdomain.missingItems) },
        { label: 'Planned topics', count: total(subdomain => subdomain.estimatedTopics) },
      ],
      ...decisions('Phase 2A', report.domainTitle, 'Phase 2B', 'Course Structure'),
      note: 'Phase 2A report. Subdomains (and the Sections under them) are provisional content groupings, not final Units or Chapters; Phase 2B lets you decide how to structure Units & Chapters. Approving proceeds to Phase 2B; nothing is saved to the outline.',
    },
  };
}

export function phase2BReview(
  report: EngineOutlinePhase2BReport,
  labels: Labels,
  sources: OutlineProbeSources = {},
): OutlinePhaseReview {
  const total = (pick: (chapter: EngineOutlinePhase2BChapter) => unknown[] | undefined) =>
    report.chapters.reduce((sum, chapter) => sum + (pick(chapter)?.length ?? 0), 0);
  const outlineLoaded = !!sources.outline;
  const chapters = savedChapters(sources.outline);
  const unitNumber = findSavedUnit(sources.outline, {
    id: report.unitId,
    title: report.unitTitle || report.domainTitle || '',
  });
  const index = textbookHeadingIndex(sources.libraryFiles);
  const probes = report.chapters.map(chapter => {
    const reference = chapter.existingChapterTitle || chapter.existingChapterId || '';
    const syntheticEntries: EngineOutlinePhase1ScopeEntry[] = (chapter.coordinates ?? []).map((coord, cIdx) => ({
      title: chapter.alignedItems?.[cIdx] || chapter.chapter,
      action: 'aligned',
      description: '',
      reason: '',
      path: [report.unitTitle, `Chapter ${cIdx + 1}`],
      coordinates: [coord],
    }));
    return {
      chapter,
      reference,
      syntheticEntries,
      saved: reference
        ? findSavedChapter(chapters, {
            id: chapter.existingChapterId,
            title: chapter.existingChapterTitle,
            unitNumber,
          })
        : null,
      textbook: probeTextbook(syntheticEntries, index),
    };
  });
  const unitTextbook = probes.reduce((sum, probe) => sum + probe.textbook.total, 0);
  const drawnOnBy = new Map<string, number[]>();
  probes.forEach(({ saved }, chapterIndex) => {
    if (!saved) return;
    const key = chapterKey(saved);
    drawnOnBy.set(key, [...(drawnOnBy.get(key) ?? []), chapterIndex]);
  });
  const mappingKnown = outlineLoaded && index.headingCount > 0;
  const savedHeaders = savedHeadersByCoordinate(chapters);
  const mappedBy = new Map<string, number[]>();
  probes.forEach(({ textbook }, chapterIndex) =>
    textbook.covered.forEach(coordinate =>
      mappedBy.set(coordinate, [...(mappedBy.get(coordinate) ?? []), chapterIndex]),
    ),
  );
  const chapterName = (chapterIndex: number) =>
    `Chapter ${chapterIndex + 1} "${report.chapters[chapterIndex].chapter}"`;

  return {
    review: reportReview(report.unitTitle, {
      summary: report.summary,
      changes: probes.map(({ chapter, reference, syntheticEntries, saved, textbook }, chapterIndex) => {
        const volume = saved && chapterVolume(saved.chapter);
        const sharedWith = saved
          ? (drawnOnBy.get(chapterKey(saved)) ?? [])
              .filter(other => other !== chapterIndex)
              .map(chapterName)
          : [];
        return {
          title: chapter.chapter,
          description:
            sentences(
              chapter.rationale,
              chapter.sourceSubdomainId && `From subdomain: ${chapter.sourceSubdomainId}.`,
              chapter.existingChapterId && `Existing chapter: ${chapter.existingChapterId}.`,
            ) || 'No rationale provided.',
          reason: '',
          summary: chapter.summary,
          ...cardSections(chapter.sections),
          action: saved ? 'existing saved chapter' : reference ? 'existing chapter' : 'new chapter',
          path: [report.unitTitle, `Chapter ${chapterIndex + 1}`],
          sections: [
            {
              label: 'Size at a glance',
              items: [
                volume
                  ? `Saved chapter: ${plural(volume.topics, 'topic')} · ${volumeText(volume)}`
                  : !reference
                    ? 'Saved chapter: none referenced (new chapter)'
                    : outlineLoaded
                      ? `Saved chapter: ${quoted(reference)} not found in the saved outline`
                      : 'Saved chapter: saved outline not loaded yet',
                textbookLine(
                  textbook,
                  index,
                  report.chapters.length > 1 && unitTextbook
                    ? Math.round((100 * textbook.total) / unitTextbook)
                    : undefined,
                ),
                `Integrated gaps: ${plural((chapter.integratedGaps ?? []).length, 'item')}`,
              ],
            },
            ...(saved
              ? savedChapterSections(
                  saved,
                  reference,
                  sharedWith,
                  chapterIndex,
                  mappingKnown ? mappedBy : null,
                )
              : reference
                ? [
                    {
                      label: 'Saved chapter content',
                      summary: outlineLoaded
                        ? `${quoted(reference)} does not match exactly one chapter of the saved outline by stored id, exact title or Ch U.C label, so its saved content cannot be shown.`
                        : `Saved outline not loaded yet, so the saved content of ${quoted(reference)} cannot be shown.`,
                      items: [],
                    },
                  ]
                : []),
            ...(syntheticEntries.length > 0
              ? textbookSections(syntheticEntries, index)
              : section('Aligned textbook headings', chapter.alignedItems)),
            ...(mappingKnown && textbook.headings.length
              ? alreadySavedSection(textbook, savedHeaders)
              : []),
            ...section('Integrated gaps', chapter.integratedGaps),
            ...section('Sources', chapter.coordinates),
          ],
        };
      }),
      warnings: [
        ...probes.flatMap(({ chapter, reference, saved, textbook }) => [
          ...(outlineLoaded && reference && !saved
            ? [
                `"${chapter.chapter}": existing chapter ${quoted(reference)} does not match exactly one chapter of the saved outline.`,
              ]
            : []),
          ...(index.headingCount && textbook.missing.length
            ? [
                `"${chapter.chapter}": ${plural(textbook.missing.length, 'textbook coordinate')} not in the marked heading index (${textbook.missing.slice(0, 3).join(', ')}${textbook.missing.length > 3 ? ', …' : ''}).`,
              ]
            : []),
        ]),
      ],
    }),
    analysis: {
      details: [
        ...details(labels, 'Phase 2 · Course structure', report.unitId),
        {
          label: 'Saved outline',
          value: sources.outline
            ? `${plural(sources.outline.units.length, 'unit')} · ${plural(chapters.length, 'chapter')}`
            : 'Not loaded yet',
        },
        {
          label: 'Textbook headings',
          value: index.headingCount ? plural(index.headingCount, 'heading') : 'Not loaded',
        },
      ],
      stats: [
        { label: 'Chapters', count: report.chapters.length },
        { label: 'Textbook coordinates', count: total(chapter => chapter.coordinates) },
        { label: 'Integrated gaps', count: total(chapter => chapter.integratedGaps) },
      ],
      ...decisions('Phase 2', report.unitTitle, 'Phase 3', 'Chapter Pedagogical Contents'),
      approveDescription: `Confirm Unit "${report.unitTitle}" and its ${plural(report.chapters.length, 'chapter')} to proceed into Phase 3 (Chapter Pedagogical Contents). Nothing is written to the outline yet.`,
      note: 'Phase 2 report. Approve to lock in this Unit and its Chapters and advance to Phase 3 (Chapter Pedagogical Contents), or tell the AI in chat to rename the Unit/Chapters or merge, split, or reorder Chapters. Approving proceeds to Phase 3; nothing is saved to the outline yet.',
    },
  };
}

const topicItem = (topic: EngineOutlinePhase3Topic, number: string) => [
  `${number} ${topic.title} (${TOPIC_SOURCES[topic.sourceType] ?? topic.sourceType})`,
  topic.alignedObjectives?.length ? `objectives ${topic.alignedObjectives.join(', ')}` : '',
  topic.coordinates?.length ? `sources ${topic.coordinates.join(', ')}` : '',
  topic.scopeNote ?? '',
].filter(Boolean).join(' · ');

export function phase3Review(report: EngineOutlinePhase3Report, labels: Labels): OutlinePhaseReview {
  const total = (pick: (chapter: EngineOutlinePhase3Chapter) => unknown[]) =>
    report.chapters.reduce((sum, chapter) => sum + pick(chapter).length, 0);
  return {
    review: reportReview(report.unitTitle, {
      summary: report.summary,
      changes: report.chapters.map((chapter, index) => ({
        title: chapter.chapter,
        description: sentences(chapter.description, chapter.existingChapterId && `Existing chapter: ${chapter.existingChapterId}.`) || 'No description provided.',
        reason: '',
        summary: chapter.summary,
        ...cardSections(chapter.sections),
        action: chapter.existingChapterId ? 'existing chapter' : 'new chapter',
        path: [report.unitTitle, `Chapter ${index + 1}`],
        sections: [
          ...section('Objectives', chapter.objectives.map(objective => formatObjectiveStatement(objective))),
          ...section('Prerequisites', chapter.prerequisites),
          ...section('Topics', chapter.topics.map((topic, topicIndex) => topicItem(topic, `${index + 1}.${topicIndex + 1}`))),
        ],
      })),
      // Objectives that no topic covers break constructive alignment; every chapter must also have 2 to 5 topics strictly.
      warnings: report.chapters.flatMap(chapter => [
        ...(chapter.topics.length < 2 || chapter.topics.length > 5
          ? [`"${chapter.chapter}": has ${chapter.topics.length} topic${chapter.topics.length === 1 ? '' : 's'} (Phase 3 requires strictly 2 to 5 topics per chapter).`]
          : []),
        ...(chapter.uncoveredObjectives?.length
          ? [`"${chapter.chapter}": objective${chapter.uncoveredObjectives.length === 1 ? '' : 's'} ${chapter.uncoveredObjectives.join(', ')} not covered by any topic.`]
          : []),
      ]),
    }),
    analysis: {
      details: details(labels, 'Phase 3 · Chapter pedagogical contents', report.unitId),
      stats: [
        { label: 'Chapters', count: report.chapters.length },
        { label: 'Topics', count: total(chapter => chapter.topics) },
        { label: 'Objectives', count: total(chapter => chapter.objectives) },
        { label: 'Prerequisites', count: total(chapter => chapter.prerequisites) },
      ],
      ...decisions('Phase 3', report.unitTitle, 'Phase 4', 'Mapping Contents'),
    },
  };
}

const phase4TopicFallbackSummary = (topic: EngineOutlinePhase4Topic): string => {
  if (topic.summary) return cleanMappedContentProse(topic.summary);
  if (!topic.headers.length) return 'Pending content mapping for this topic.';
  const titles = topic.headers.map(h => h.title).join(', ');
  const firstConcept = topic.headers.find(h => h.commentParts?.concept)?.commentParts?.concept ?? '';
  return cleanMappedContentProse(
    sentences(
      `Maps ${plural(topic.headers.length, 'source section')} (${titles}).`,
      firstConcept,
    ),
  );
};

const phase4TopicContent = (topic: EngineOutlinePhase4Topic): string => {
  if (!topic.headers.length) return 'Pending content mapping for this topic.';
  const blocks = topic.headers
    .map(h => cleanMappedContentProse(h.content))
    .filter(Boolean);
  return blocks.join('\n\n') || 'Pending content mapping for this topic.';
};

const phase4TopicComment = (topic: EngineOutlinePhase4Topic): string => {
  if (!topic.headers.length) return 'Pending downstream-AI generation directive for this topic.';
  const paragraphs = topic.headers
    .map(h => cleanInstructionalCommentParagraph(h.comment, h.commentParts))
    .filter(Boolean);
  return paragraphs.join(' ') || 'Pending downstream-AI generation directive for this topic.';
};

export function phase4Review(
  report: EngineOutlinePhase4Report,
  labels: Labels,
  focusedTopicKey?: string | null,
): OutlinePhaseReview {
  const allTopics = report.chapters.flatMap((chapter, chapterIndex) =>
    chapter.topics.map((topic, topicIndex) => ({
      chapter,
      chapterIndex,
      topic,
      topicIndex,
      key: `${chapterIndex}:${topicIndex}`,
    })),
  );
  const visibleTopics =
    focusedTopicKey && allTopics.some(t => t.key === focusedTopicKey)
      ? allTopics.filter(t => t.key === focusedTopicKey)
      : allTopics;
  const focusedTopicEntry =
    focusedTopicKey ? allTopics.find(t => t.key === focusedTopicKey) ?? null : null;
  const mappedTopics = allTopics.filter(({ topic }) => isOutlinePhase4TopicComplete(topic));
  const allHeaders = allTopics.flatMap(({ topic }) => topic.headers);
  const completeComments = allHeaders.filter(
    h => Boolean(cleanInstructionalCommentParagraph(h.comment, h.commentParts)),
  );
  const unmappedTopics = allTopics.filter(({ topic }) => !isOutlinePhase4TopicComplete(topic));
  const incompleteGuideHeaders = allHeaders.filter(
    h => !cleanInstructionalCommentParagraph(h.comment, h.commentParts),
  );

  return {
    review: reportReview(
      focusedTopicEntry
        ? `${report.unitTitle} — Topic ${focusedTopicEntry.chapterIndex + 1}.${focusedTopicEntry.topicIndex + 1}: ${focusedTopicEntry.topic.title}`
        : report.unitTitle,
      {
        summary: focusedTopicEntry
          ? [
              `Chapter ${focusedTopicEntry.chapterIndex + 1}: ${focusedTopicEntry.chapter.chapter} → Topic ${focusedTopicEntry.chapterIndex + 1}.${focusedTopicEntry.topicIndex + 1}: "${focusedTopicEntry.topic.title}".`,
              phase4TopicFallbackSummary(focusedTopicEntry.topic),
            ]
          : report.summary,
        changes: visibleTopics.map(({ chapter, chapterIndex, topic, topicIndex }) => {
          const number = `${chapterIndex + 1}.${topicIndex + 1}`;
          const hasHeaders = topic.headers.length > 0;
          const contentText = phase4TopicContent(topic);
          const commentText = phase4TopicComment(topic);
          const plannedSegments = resolveTopicPlannedSegments(topic, chapterIndex, topicIndex).slice(0, 3);
          const coordinates = Array.from(
            new Set(topic.headers.flatMap(h => h.coordinates ?? (h.id?.includes(':') ? [h.id] : []))),
          );
          const chapterLabelText = /^chapter\s+\d/i.test(chapter.chapter)
            ? chapter.chapter
            : `Chapter ${chapterIndex + 1}: ${chapter.chapter}`;
          return {
            title: `Topic ${number}: ${topic.title}`,
            description: chapterLabelText,
            reason: '',
            stats: [
              { label: 'Headers mapped', value: topic.headers.length },
              { label: 'Planned segments', value: plannedSegments.length },
              { label: 'Content words', value: hasHeaders ? roughWordCount(contentText) : 0 },
              { label: 'Comment words', value: hasHeaders ? roughWordCount(commentText) : 0 },
              ...(topic.alignedObjectives?.length
                ? [{ label: 'Aligned objectives', value: topic.alignedObjectives.map(o => `Objective ${o}`).join(', ') }]
                : []),
              ...(coordinates.length
                ? [{ label: 'Source coordinates', value: coordinates.join(', ') }]
                : []),
            ],
            summary: phase4TopicFallbackSummary(topic),
            ...cardSections(topic.sections ?? chapter.sections),
            content: contentText,
            comment: commentText,
            ...(plannedSegments.length > 0
              ? {
                  plannedSegments: plannedSegments.map((ps, psIdx) => ({
                    title: `Segment ${number}.${psIdx + 1}: ${ps.title}`,
                    analysis: ps.analysis,
                  })),
                }
              : {}),
            action: isOutlinePhase4TopicComplete(topic)
              ? `${plural(topic.headers.length, 'header')} mapped · ${plural(plannedSegments.length, 'segment')}`
              : 'pending mapping',
            path: [report.unitTitle, `Chapter ${chapterIndex + 1}`, `Topic ${number}`],
          };
        }),
        warnings: [
          ...(unmappedTopics.length
            ? [`${plural(unmappedTopics.length, 'topic')} still waiting to be mapped (${unmappedTopics.map(({ chapterIndex, topicIndex, topic }) => `${chapterIndex + 1}.${topicIndex + 1} "${topic.title}"`).join(', ')}).`]
            : []),
          ...(incompleteGuideHeaders.length
            ? [`${plural(incompleteGuideHeaders.length, 'mapped header')} missing an English downstream-AI generation directive.`]
            : []),
          ...unmappedTopics
            .filter(({ topic }) => topic.headers.length > 0)
            .map(({ topic }) => `${topic.title}: ${getOutlinePhase4TopicIncompleteReason(topic)}`),
        ],
      },
    ),
    analysis: {
      details: [
        ...details(labels, 'Phase 4 · Mapping contents', report.unitId),
        ...(focusedTopicEntry
          ? [
              {
                label: 'Focused topic',
                value: `Topic ${focusedTopicEntry.chapterIndex + 1}.${focusedTopicEntry.topicIndex + 1} · ${focusedTopicEntry.topic.title}`,
              },
            ]
          : []),
        ...(report.progress
          ? [{ label: 'Topic progress', value: `${report.progress.completedTopics}/${report.progress.totalTopics} mapped (${report.progress.status})` }]
          : []),
      ],
      stats: [
        { label: 'Chapters', count: report.chapters.length },
        { label: 'Topics mapped', count: mappedTopics.length },
        { label: 'Total topics', count: allTopics.length },
        { label: 'Headers mapped', count: allHeaders.length },
        { label: 'Generation directives', count: completeComments.length },
      ],
      ...decisions('Phase 4', report.unitTitle, 'Phase 5', 'Segmentation'),
      canApprove: isOutlinePhase4ReportComplete(report),
      note: 'Phase 4 report. Each topic maps and refines clean textbook/source content without changing its meaning or source language, authors a single-paragraph English downstream-AI generation directive centered on the core learning aim, and segments the topic into at most 3 micro-objectives with split analysis for Phase 5. Click any topic in the To-do list to inspect its individual work, or click the Phase 4 report card to view the full unit. Approving proceeds to Phase 5; nothing is saved to the outline.',
    },
  };
}

const phase5TopicFallbackSummary = (topic: EngineOutlinePhase5Topic): string => {
  if (topic.summary) return cleanMappedContentProse(topic.summary);
  if (!topic.segments.length) return 'Pending micro-objective segmentation for this topic.';
  const titles = topic.segments.map(s => s.title).join(', ');
  return `Segments this topic's content into ${plural(topic.segments.length, 'micro-objective segment')} (${titles}).`;
};

const phase5SegmentFallbackSummary = (
  segment: EngineOutlinePhase5Segment,
  topic: EngineOutlinePhase5Topic,
  segIndex: number,
  totalSegments: number,
): string => {
  if (segment.summary) return cleanMappedContentProse(segment.summary);
  if (segment.analysis) return cleanMappedContentProse(segment.analysis);
  return `Micro-objective ${segIndex + 1} of ${totalSegments} extracted from Topic "${topic.title}": ${segment.title}.`;
};

export function phase5Review(
  report: EngineOutlinePhase5Report,
  labels: Labels,
  focusedTopicKey?: string | null,
): OutlinePhaseReview {
  const allTopics = report.chapters.flatMap((chapter, chapterIndex) =>
    chapter.topics.map((topic, topicIndex) => ({
      chapter,
      chapterIndex,
      topic,
      topicIndex,
      key: `${chapterIndex}:${topicIndex}`,
    })),
  );
  const keyParts = focusedTopicKey ? focusedTopicKey.split(':') : [];
  const topicLevelKey = keyParts.length >= 2 ? `${keyParts[0]}:${keyParts[1]}` : null;
  const focusedSegIndex =
    keyParts.length >= 3 && Number.isInteger(Number(keyParts[2])) ? Number(keyParts[2]) : null;
  const visibleTopics =
    topicLevelKey && allTopics.some(t => t.key === topicLevelKey)
      ? allTopics.filter(t => t.key === topicLevelKey)
      : allTopics;
  const focusedTopicEntry =
    topicLevelKey ? allTopics.find(t => t.key === topicLevelKey) ?? null : null;
  const focusedSegmentEntry =
    focusedTopicEntry && focusedSegIndex !== null
      ? focusedTopicEntry.topic.segments[focusedSegIndex] ?? null
      : null;
  const segmentedTopics = allTopics.filter(
    ({ topic }) => topic.segments.length > 0 && topic.segments.every(isOutlinePhase5SegmentComplete),
  );
  const allSegments = allTopics.flatMap(({ topic }) => topic.segments);
  const readySegments = allSegments.filter(isOutlinePhase5SegmentComplete);
  const unsegmentedTopics = allTopics.filter(
    ({ topic }) => topic.segments.length === 0 || !topic.segments.every(isOutlinePhase5SegmentComplete),
  );
  const incompleteSegments = allSegments.filter(s => !isOutlinePhase5SegmentComplete(s));

  return {
    review: reportReview(
      focusedSegmentEntry && focusedTopicEntry && focusedSegIndex !== null
        ? `${report.unitTitle} — Segment ${focusedTopicEntry.chapterIndex + 1}.${focusedTopicEntry.topicIndex + 1}.${focusedSegIndex + 1}: ${focusedSegmentEntry.title}`
        : focusedTopicEntry
          ? `${report.unitTitle} — Topic ${focusedTopicEntry.chapterIndex + 1}.${focusedTopicEntry.topicIndex + 1}: ${focusedTopicEntry.topic.title}`
          : report.unitTitle,
      {
        summary: focusedSegmentEntry && focusedTopicEntry && focusedSegIndex !== null
          ? [
              `Chapter ${focusedTopicEntry.chapterIndex + 1}: ${focusedTopicEntry.chapter.chapter} → Topic ${focusedTopicEntry.chapterIndex + 1}.${focusedTopicEntry.topicIndex + 1}: "${focusedTopicEntry.topic.title}" → Segment ${focusedTopicEntry.chapterIndex + 1}.${focusedTopicEntry.topicIndex + 1}.${focusedSegIndex + 1}: "${focusedSegmentEntry.title}".`,
              phase5SegmentFallbackSummary(
                focusedSegmentEntry,
                focusedTopicEntry.topic,
                focusedSegIndex,
                focusedTopicEntry.topic.segments.length,
              ),
            ]
          : focusedTopicEntry
            ? [
                `Chapter ${focusedTopicEntry.chapterIndex + 1}: ${focusedTopicEntry.chapter.chapter} → Topic ${focusedTopicEntry.chapterIndex + 1}.${focusedTopicEntry.topicIndex + 1}: "${focusedTopicEntry.topic.title}".`,
                phase5TopicFallbackSummary(focusedTopicEntry.topic),
              ]
            : report.summary,
        changes: visibleTopics.flatMap(({ chapter, chapterIndex, topic, topicIndex }) => {
          const topicNumber = `${chapterIndex + 1}.${topicIndex + 1}`;
          const topicLabelText = /^topic\s+\d/i.test(topic.title)
            ? topic.title
            : `Topic ${topicNumber}: ${topic.title}`;
          const chapterLabelText = /^chapter\s+\d/i.test(chapter.chapter)
            ? chapter.chapter
            : `Chapter ${chapterIndex + 1}: ${chapter.chapter}`;
          if (!topic.segments.length) {
            return [
              {
                title: `Segment ${topicNumber}: Pending segmentation`,
                description: topicLabelText,
                reason: '',
                stats: [
                  { label: 'Chapter', value: chapterLabelText },
                  { label: 'Status', value: 'Pending segmentation' },
                ],
                summary: 'Waiting to split the parent topic content using the Phase 4 micro-objective segment analysis.',
                content: 'Pending segment content extraction from parent topic.',
                comment: 'Pending English downstream-AI generation directive for this segment.',
                action: 'pending segmentation',
                path: [report.unitTitle, `Chapter ${chapterIndex + 1}`, `Topic ${topicNumber}`],
              },
            ];
          }
          const indexedSegments = topic.segments
            .map((seg, segIndex) => ({ seg, segIndex }))
            .filter(({ segIndex }) => focusedSegIndex === null || segIndex === focusedSegIndex);
          return indexedSegments.map(({ seg, segIndex }) => {
            const segNumber = `${topicNumber}.${segIndex + 1}`;
            const segDone = isOutlinePhase5SegmentComplete(seg);
            const contentText =
              cleanMappedContentProse(seg.content) ||
              (segDone ? 'No content provided.' : 'Pending segment content split from parent topic.');
            const commentText =
              cleanInstructionalCommentParagraph(seg.comment) ||
              (segDone ? 'No comment provided.' : 'Pending English downstream-AI generation directive for this segment.');
            return {
              title: `Segment ${segNumber}: ${seg.title}`,
              description: topicLabelText,
              reason: '',
              stats: [
                { label: 'Segment', value: `${segIndex + 1} of ${topic.segments.length}` },
                { label: 'Chapter', value: chapterLabelText },
                { label: 'Content words', value: segDone ? roughWordCount(contentText) : 0 },
                { label: 'Comment words', value: segDone ? roughWordCount(commentText) : 0 },
                ...(seg.sourceHeaderIds?.length
                  ? [{ label: 'Source coordinates', value: seg.sourceHeaderIds.join(', ') }]
                  : []),
              ],
              summary: phase5SegmentFallbackSummary(seg, topic, segIndex, topic.segments.length),
              content: contentText,
              comment: commentText,
              action: segDone ? 'segment ready' : 'pending segmentation',
              path: [
                report.unitTitle,
                `Chapter ${chapterIndex + 1}`,
                `Topic ${topicNumber}`,
                `Segment ${segNumber}`,
              ],
            };
          });
        }),
        warnings: [
          ...(unsegmentedTopics.length
            ? [`${plural(unsegmentedTopics.length, 'topic')} still waiting to complete segmentation (${unsegmentedTopics.map(({ chapterIndex, topicIndex, topic }) => `${chapterIndex + 1}.${topicIndex + 1} "${topic.title}"`).join(', ')}).`]
            : []),
          ...(incompleteSegments.length
            ? [`${plural(incompleteSegments.length, 'segment')} waiting for source-language content and an English downstream-AI generation directive.`]
            : []),
        ],
      },
    ),
    analysis: {
      details: [
        ...details(labels, 'Phase 5 · Segmentation', report.unitId),
        ...(focusedSegmentEntry && focusedTopicEntry && focusedSegIndex !== null
          ? [
              {
                label: 'Focused segment',
                value: `Segment ${focusedTopicEntry.chapterIndex + 1}.${focusedTopicEntry.topicIndex + 1}.${focusedSegIndex + 1} · ${focusedSegmentEntry.title}`,
              },
            ]
          : focusedTopicEntry
            ? [
                {
                  label: 'Focused topic',
                  value: `Topic ${focusedTopicEntry.chapterIndex + 1}.${focusedTopicEntry.topicIndex + 1} · ${focusedTopicEntry.topic.title}`,
                },
              ]
            : []),
        ...(report.progress
          ? [{ label: 'Topic progress', value: `${report.progress.completedTopics}/${report.progress.totalTopics} segmented (${report.progress.status})` }]
          : []),
      ],
      stats: [
        { label: 'Chapters', count: report.chapters.length },
        { label: 'Topics segmented', count: segmentedTopics.length },
        { label: 'Total topics', count: allTopics.length },
        { label: 'Segments planned', count: allSegments.length },
        { label: 'Content + Directive', count: readySegments.length },
      ],
      ...decisions('Phase 5', report.unitTitle, 'Phase 6', 'Schema Compilation'),
      canApprove: isOutlinePhase5ReportComplete(report),
      note: 'Phase 5 report. Each topic’s source-language content is split across the micro-objective segment titles and analysis from Phase 4 (max 3 per topic), paired with a single-paragraph English downstream-AI generation directive for each segment. Click any segment in the To-do list to inspect its individual work, or click the Phase 5 report card to view the full unit. Approving proceeds to Phase 6; nothing is saved to the outline yet.',
    },
  };
}
