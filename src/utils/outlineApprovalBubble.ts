export interface OutlineApprovalScopeNode {
  /** Primary row label, e.g. "Chapter 1: Nature of God as Creator" or "Unit 1: The Circulatory System" */
  label: string;
  /** Optional count subtitle under a parent node, e.g. "2 Chapters" or "3 Topics" */
  sublabel?: string;
  /** Optional single-line detail under the row without a redundant sub-bullet */
  detail?: string;
  /** Optional nested child items, e.g. ["Chapter 1.1: The Heart", "Chapter 1.2: The Blood"] */
  children?: string[];
}

export interface OutlineApprovalOptionInfo {
  /** Option keycap letter matching Aura's options card ("A", "B", "C", "D", "E") */
  letter: string;
  /** Compact option label ("Option B") */
  badge: string;
  /** Strategy name ("1-to-1 Direct Mapping") */
  title: string;
  /** Concise mapping rule caption ("Maps the Domain to a Unit and each Subdomain to a Chapter") */
  detail: string;
}

export interface OutlinePhaseApprovalSummary {
  approvedPhase: '1' | '2A' | '2' | '3' | '4' | '5';
  phaseBadge: string;
  nextPhaseBadge?: string;
  targetKind: 'Domain' | 'Unit' | 'Structure';
  targetTitle: string;
  heading: string;
  subtitle?: string;
  overview: string;
  scopeItems: string[];
  scopeSectionLabel?: string;
  scopeCountLabel?: string;
  scopeTree: OutlineApprovalScopeNode[];
  optionBadge?: string;
  optionInfo?: OutlineApprovalOptionInfo;
  markdownTree?: string;
  nextActionLine?: string;
  formattedMarkdown: string;
}

export interface ApprovalScopeHints {
  subdomainsByDomainTitle?: ReadonlyMap<string, readonly string[]>;
  chaptersByUnitTitle?: ReadonlyMap<string, readonly string[]>;
  assessmentDomainsByTitle?: ReadonlyMap<
    string,
    {
      stage?: string;
      questionCount: number;
      bloomSummary?: string;
      sections: ReadonlyArray<{ title: string; items?: readonly string[] }>;
    }
  >;
  presentSegmentsByTitle?: ReadonlyMap<
    string,
    {
      checkpointCount: number;
      slideBeats: ReadonlyArray<{ title: string; subitems?: readonly string[] }>;
    }
  >;
}

function normalizeLookupKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function stripMarkdownEmphasis(raw: string): string {
  return raw
    .trim()
    .replace(/^\*\*([\s\S]+)\*\*$/, '$1')
    .replace(/^__([\s\S]+)__$/, '$1')
    .trim();
}

function splitParentheticalList(
  raw: string | undefined,
  knownItems?: readonly string[],
): string[] {
  if (knownItems && knownItems.length > 0) {
    const filtered = knownItems.map(item => item.trim()).filter(Boolean);
    if (filtered.length > 0) return filtered;
  }
  if (!raw) return [];
  return raw
    .replace(/^(?:Subdomains|Chapters|Topics)\s*:\s*/i, '')
    .split(/\s*,\s*/)
    .map(item => item.trim())
    .filter(Boolean);
}

function extractLeadingActionTargetAndParens(
  sentence: string,
  leadingKeywordPattern: RegExp,
): { title: string; parensContent?: string; rest: string } | null {
  const leadMatch = sentence.match(leadingKeywordPattern);
  if (!leadMatch) return null;

  let cursor = leadMatch[0].length;
  const openQuote = sentence[cursor];
  if (openQuote !== '"' && openQuote !== '“') return null;
  cursor++;

  // Find the closing quote that immediately precedes ` (`, `. Proceed`, `:` or end-of-sentence,
  // so inner quotes inside Domain or Unit titles never truncate parsing early.
  let closeQuoteIndex = -1;
  for (let idx = cursor; idx < sentence.length; idx++) {
    const ch = sentence[idx];
    if (ch !== '"' && ch !== '”') continue;
    const after = sentence.slice(idx + 1);
    if (/^\s*(?:\(|\.\s*Proceed\b|\.\s*$|\s*$)/i.test(after)) {
      closeQuoteIndex = idx;
      break;
    }
  }
  if (closeQuoteIndex < 0) return null;

  const title = sentence.slice(cursor, closeQuoteIndex).trim();
  if (!title) return null;
  cursor = closeQuoteIndex + 1;

  let parensContent: string | undefined;
  while (cursor < sentence.length && /\s/.test(sentence[cursor])) cursor++;
  if (sentence[cursor] === '(') {
    let depth = 0;
    const start = cursor + 1;
    for (; cursor < sentence.length; cursor++) {
      if (sentence[cursor] === '(') depth++;
      else if (sentence[cursor] === ')') {
        depth--;
        if (depth === 0) {
          parensContent = sentence.slice(start, cursor).trim();
          cursor++;
          break;
        }
      }
    }
  }

  while (cursor < sentence.length && /[\s.]/.test(sentence[cursor])) cursor++;
  const rest = sentence.slice(cursor).trim();
  return { title, parensContent, rest };
}

function splitFirstParagraphAndTree(raw: string): { firstParagraph: string; markdownTree?: string } {
  const normalized = String(raw ?? '').replace(/\r\n/g, '\n').trim();
  const treeIndex = normalized.search(/\n\n(?=\s*[-*•]\s+)/);
  if (treeIndex < 0) {
    return { firstParagraph: normalized };
  }
  const firstParagraph = normalized.slice(0, treeIndex).trim();
  const markdownTree = normalized.slice(treeIndex + 2).trim();
  return {
    firstParagraph,
    ...(markdownTree ? { markdownTree } : {}),
  };
}

function buildIndentedScopeTree(
  rootLabel: string,
  childPrefix: string | null,
  items: readonly string[],
): string | undefined {
  if (items.length === 0) return undefined;
  const lines = [`- **${rootLabel}**`];
  items.forEach((item, idx) => {
    const clean = item.trim();
    if (!clean) return;
    if (childPrefix) {
      const alreadyPrefixed = new RegExp(`^${childPrefix}\\s+\\d`, 'i').test(clean);
      lines.push(`  - ${alreadyPrefixed ? clean : `${childPrefix} ${idx + 1}: ${clean}`}`);
    } else {
      lines.push(`  - ${clean}`);
    }
  });
  return lines.join('\n');
}

function assembleBubbleMarkdown(params: {
  heading: string;
  subtitle?: string;
  overview: string;
  markdownTree?: string;
  nextActionLine?: string;
}): string {
  return [
    params.subtitle
      ? `### ${params.heading}\n#### ${params.subtitle}`
      : `### ${params.heading}`,
    params.overview,
    params.markdownTree ?? '',
    params.nextActionLine ?? '',
  ]
    .map(part => part.trim())
    .filter(Boolean)
    .join('\n\n');
}

function buildFlatScopeNodes(
  childPrefix: string | null,
  items: readonly string[],
): OutlineApprovalScopeNode[] {
  const nodes: OutlineApprovalScopeNode[] = [];
  items.forEach((item, idx) => {
    const clean = stripMarkdownEmphasis(item);
    if (!clean) return;
    if (childPrefix) {
      const alreadyPrefixed = new RegExp(`^${childPrefix}\\s+\\d`, 'i').test(clean);
      nodes.push({ label: alreadyPrefixed ? clean : `${childPrefix} ${idx + 1}: ${clean}` });
    } else {
      nodes.push({ label: clean });
    }
  });
  return nodes;
}

function inferChildUnitNoun(children: readonly string[]): { singular: string; plural: string } {
  const sample = children[0] ?? '';
  if (/^chapter\b/i.test(sample)) return { singular: 'Chapter', plural: 'Chapters' };
  if (/^topic\b/i.test(sample)) return { singular: 'Topic', plural: 'Topics' };
  if (/^segment\b/i.test(sample)) return { singular: 'Segment', plural: 'Segments' };
  if (/^subdomain\b/i.test(sample)) return { singular: 'Subdomain', plural: 'Subdomains' };
  return { singular: 'Section', plural: 'Sections' };
}

function parseMarkdownScopeTree(markdownTree: string | undefined): {
  nodes: OutlineApprovalScopeNode[];
  countLabel?: string;
} {
  if (!markdownTree) return { nodes: [] };
  const lines = markdownTree.replace(/\r\n/g, '\n').split('\n');
  const nodes: OutlineApprovalScopeNode[] = [];

  for (const rawLine of lines) {
    if (!rawLine.trim()) continue;
    const bulletMatch = rawLine.match(/^(\s*)[-*•+]\s+(.+)$/);
    if (!bulletMatch) continue;
    const indentLen = bulletMatch[1]?.length ?? 0;
    const content = stripMarkdownEmphasis(bulletMatch[2]);
    if (!content) continue;

    if (indentLen >= 2 && nodes.length > 0) {
      const parent = nodes[nodes.length - 1];
      if (!parent.children) parent.children = [];
      parent.children.push(content);
    } else {
      nodes.push({ label: content });
    }
  }

  // If the tree has a single synthetic wrapper root (e.g. "Domain: X" or "Unit: X") whose children are flat items,
  // promote its children directly to top-level numbered rows so there isn't a redundant wrapper around the title.
  if (
    nodes.length === 1 &&
    /^(?:Domain|Unit)\s*:/i.test(nodes[0].label) &&
    nodes[0].children &&
    nodes[0].children.length > 0
  ) {
    const promoted = nodes[0].children.map(child => ({ label: child }));
    const childNoun = inferChildUnitNoun(nodes[0].children);
    return {
      nodes: promoted,
      countLabel: pluralize(promoted.length, childNoun.singular, childNoun.plural),
    };
  }

  let totalChildren = 0;
  let childNoun: { singular: string; plural: string } | null = null;
  for (const node of nodes) {
    if (node.children && node.children.length > 0) {
      const noun = inferChildUnitNoun(node.children);
      childNoun = childNoun ?? noun;
      node.sublabel = pluralize(node.children.length, noun.singular, noun.plural);
      totalChildren += node.children.length;
    }
  }

  if (nodes.length === 0) return { nodes: [] };
  const parentSample = nodes[0].label;
  const parentNoun = /^unit\b/i.test(parentSample)
    ? { singular: 'Unit', plural: 'Units' }
    : /^chapter\b/i.test(parentSample)
      ? { singular: 'Chapter', plural: 'Chapters' }
      : /^subdomain\b/i.test(parentSample)
        ? { singular: 'Subdomain', plural: 'Subdomains' }
        : { singular: 'Item', plural: 'Items' };

  const countLabel =
    totalChildren > 0 && childNoun
      ? `${pluralize(nodes.length, parentNoun.singular, parentNoun.plural)}, ${pluralize(totalChildren, childNoun.singular, childNoun.plural)}`
      : pluralize(nodes.length, parentNoun.singular, parentNoun.plural);

  return { nodes, countLabel };
}

/**
 * Parses system-generated Outline phase approval and phase-transition user messages
 * into structured card sections matching Aura's AI proposal and result message cards,
 * while keeping `m.text` completely untouched for engine routing and DB persistence.
 */
export function parseOutlinePhaseApprovalMessage(
  rawText: string | null | undefined,
  hints?: ApprovalScopeHints,
): OutlinePhaseApprovalSummary | null {
  const trimmed = String(rawText ?? '').trim();
  if (!trimmed) return null;

  // Custom structure selection prompts
  if (/^Let me define my own custom Unit title and Chapter list\.?$/i.test(trimmed)) {
    const heading = 'Phase 2: Custom Unit & Chapter Structure';
    const overview =
      'Defining a custom **Unit title** and ordered **Chapter list** manually for Phase 2.';
    const optionInfo: OutlineApprovalOptionInfo = {
      letter: 'D',
      badge: 'Option D',
      title: 'Custom Unit & Chapter List',
      detail: 'Author-defined Unit title and Chapter sequence',
    };
    return {
      approvedPhase: '1',
      phaseBadge: 'Phase 2 · Custom Setup',
      targetKind: 'Structure',
      targetTitle: 'Custom Unit Title & Chapter List',
      heading,
      overview,
      scopeItems: [],
      scopeTree: [],
      optionBadge: 'Option D',
      optionInfo,
      formattedMarkdown: assembleBubbleMarkdown({ heading, overview }),
    };
  }
  if (/^Let me define my own custom Topic titles for each Chapter\.?$/i.test(trimmed)) {
    const heading = 'Phase 3: Custom Topic Titles';
    const overview =
      'Defining custom **Topic titles** (2–5 per Chapter) manually for Phase 3.';
    const optionInfo: OutlineApprovalOptionInfo = {
      letter: 'C',
      badge: 'Option C',
      title: 'Custom Topic Titles per Chapter',
      detail: 'Author-defined 2–5 Topic titles aligned to each Chapter',
    };
    return {
      approvedPhase: '2',
      phaseBadge: 'Phase 3 · Custom Setup',
      targetKind: 'Structure',
      targetTitle: 'Custom Topic Titles per Chapter',
      heading,
      overview,
      scopeItems: [],
      scopeTree: [],
      optionBadge: 'Option C',
      optionInfo,
      formattedMarkdown: assembleBubbleMarkdown({ heading, overview }),
    };
  }
  if (/^Let me define my own custom Segment titles for each Topic\.?$/i.test(trimmed)) {
    const heading = 'Phase 5: Custom Segment Titles';
    const overview =
      'Defining custom **Segment titles** (1–3 per Topic) manually for Phase 5.';
    const optionInfo: OutlineApprovalOptionInfo = {
      letter: 'E',
      badge: 'Option E',
      title: 'Custom Segment Titles per Topic',
      detail: 'Author-defined 1–3 conceptual noun-phrase Segments per Topic',
    };
    return {
      approvedPhase: '4',
      phaseBadge: 'Phase 5 · Custom Setup',
      targetKind: 'Structure',
      targetTitle: 'Custom Segment Titles per Topic',
      heading,
      overview,
      scopeItems: [],
      scopeTree: [],
      optionBadge: 'Option E',
      optionInfo,
      formattedMarkdown: assembleBubbleMarkdown({ heading, overview }),
    };
  }

  const { firstParagraph, markdownTree } = splitFirstParagraphAndTree(trimmed);

  // 1. Phase 1 Domain Approved (+ optional Phase 2 transition)
  const p1Parsed = extractLeadingActionTargetAndParens(
    firstParagraph,
    /^Approved Domain\s+/i,
  );
  if (p1Parsed && (!p1Parsed.rest || /^Proceed to Phase 2\b/i.test(p1Parsed.rest))) {
    const targetTitle = p1Parsed.title;
    const knownSubdomains = hints?.subdomainsByDomainTitle?.get(normalizeLookupKey(targetTitle));
    const scopeItems = splitParentheticalList(p1Parsed.parensContent, knownSubdomains);
    const tail = p1Parsed.rest;

    if (!tail) {
      const heading = 'Phase 1: Domain Approved';
      const overview =
        scopeItems.length > 0
          ? `Locked in the Syllabus alignment scope across **${pluralize(scopeItems.length, 'Subdomain')}** for **${targetTitle}**.`
          : `Locked in the Phase 1 Syllabus alignment scope for **${targetTitle}**.`;
      const tree = buildIndentedScopeTree(`Domain: ${targetTitle}`, 'Subdomain', scopeItems);
      const scopeTree = buildFlatScopeNodes('Subdomain', scopeItems);
      return {
        approvedPhase: '1',
        phaseBadge: 'Phase 1 Approved',
        targetKind: 'Domain',
        targetTitle,
        heading,
        subtitle: targetTitle,
        overview,
        scopeItems,
        ...(scopeTree.length > 0
          ? {
              scopeSectionLabel: 'Approved Subdomains',
              scopeCountLabel: pluralize(scopeTree.length, 'Subdomain'),
            }
          : {}),
        scopeTree,
        ...(tree ? { markdownTree: tree } : {}),
        formattedMarkdown: assembleBubbleMarkdown({
          heading,
          subtitle: targetTitle,
          overview,
          markdownTree: tree,
        }),
      };
    }

    if (/use the Subdomains as Units and their Sections as Chapters/i.test(tail)) {
      const heading = 'Phase 2: Course Structure';
      const overview = `Promoting each Subdomain of **${targetTitle}** into its own **Unit** and mapping its Sections into **Chapters**.`;
      const tree =
        markdownTree || buildIndentedScopeTree(`Domain: ${targetTitle}`, 'Unit', scopeItems);
      const parsedTree = parseMarkdownScopeTree(markdownTree);
      const scopeTree =
        parsedTree.nodes.length > 0
          ? parsedTree.nodes
          : buildFlatScopeNodes('Unit', scopeItems);
      const nextActionLine = 'Proceeding to **Phase 2: Course Structure (Units & Chapters)**.';
      const optionInfo: OutlineApprovalOptionInfo = {
        letter: 'C',
        badge: 'Option C',
        title: 'Multi-Unit Structuring',
        detail: 'Promotes each Subdomain to a Unit and its Sections to Chapters',
      };
      return {
        approvedPhase: '1',
        phaseBadge: 'Phase 1 Approved',
        nextPhaseBadge: 'Phase 2 · Course Structure',
        targetKind: 'Domain',
        targetTitle,
        heading,
        subtitle: targetTitle,
        overview,
        scopeItems,
        ...(scopeTree.length > 0
          ? {
              scopeSectionLabel:
                parsedTree.nodes.length > 0 ? 'Planned Units & Chapters' : 'Planned Units',
              scopeCountLabel:
                parsedTree.countLabel ?? pluralize(scopeTree.length, 'Unit'),
            }
          : {}),
        scopeTree,
        optionBadge: 'Option C',
        optionInfo,
        ...(tree ? { markdownTree: tree } : {}),
        nextActionLine,
        formattedMarkdown: assembleBubbleMarkdown({
          heading,
          subtitle: targetTitle,
          overview,
          markdownTree: tree,
          nextActionLine,
        }),
      };
    }

    if (/adopt the Domain as the Unit[\s\S]*1-to-1 as a Chapter/i.test(tail)) {
      const heading = 'Phase 2: Course Structure';
      const overview =
        scopeItems.length > 0
          ? `Adopting **${targetTitle}** as the Unit and mapping its **${pluralize(scopeItems.length, 'Subdomain')}** directly 1-to-1 into Chapters.`
          : `Adopting **${targetTitle}** as the Unit and mapping each Subdomain directly 1-to-1 into a Chapter.`;
      const tree = buildIndentedScopeTree(`Unit: ${targetTitle}`, 'Chapter', scopeItems);
      const scopeTree = buildFlatScopeNodes('Chapter', scopeItems);
      const nextActionLine = 'Proceeding to **Phase 2: Course Structure (Units & Chapters)**.';
      const optionInfo: OutlineApprovalOptionInfo = {
        letter: 'B',
        badge: 'Option B',
        title: '1-to-1 Direct Mapping',
        detail: 'Maps the Domain to a Unit and each Subdomain directly to a Chapter',
      };
      return {
        approvedPhase: '1',
        phaseBadge: 'Phase 1 Approved',
        nextPhaseBadge: 'Phase 2 · Course Structure',
        targetKind: 'Domain',
        targetTitle,
        heading,
        subtitle: targetTitle,
        overview,
        scopeItems,
        ...(scopeTree.length > 0
          ? {
              scopeSectionLabel: 'Unit Chapters (1-to-1)',
              scopeCountLabel: pluralize(scopeTree.length, 'Chapter'),
            }
          : {}),
        scopeTree,
        optionBadge: 'Option B',
        optionInfo,
        ...(tree ? { markdownTree: tree } : {}),
        nextActionLine,
        formattedMarkdown: assembleBubbleMarkdown({
          heading,
          subtitle: targetTitle,
          overview,
          markdownTree: tree,
          nextActionLine,
        }),
      };
    }

    const isExplicitOptionA = /suggested Unit\s*(?:&|and)\s*Chapter/i.test(tail);
    const heading = 'Phase 2: Course Structure';
    const overview = isExplicitOptionA
      ? `Drafting a pedagogically sequenced **Unit & Chapter structure** from the approved scope of **${targetTitle}**.`
      : `Approved **${targetTitle}** and advancing its Syllabus-aligned scope into **Course Structure**.`;
    const tree = buildIndentedScopeTree(`Domain: ${targetTitle}`, 'Subdomain', scopeItems);
    const scopeTree = buildFlatScopeNodes('Subdomain', scopeItems);
    const nextActionLine = 'Proceeding to **Phase 2: Course Structure (Units & Chapters)**.';
    const optionInfo: OutlineApprovalOptionInfo | undefined = isExplicitOptionA
      ? {
          letter: 'A',
          badge: 'Option A',
          title: 'Suggested Unit & Chapter Sequence',
          detail: 'AI-sequenced Units & Chapters from approved Subdomains',
        }
      : undefined;
    return {
      approvedPhase: '1',
      phaseBadge: 'Phase 1 Approved',
      nextPhaseBadge: 'Phase 2 · Course Structure',
      targetKind: 'Domain',
      targetTitle,
      heading,
      subtitle: targetTitle,
      overview,
      scopeItems,
      ...(scopeTree.length > 0
        ? {
            scopeSectionLabel: 'Approved Subdomains',
            scopeCountLabel: pluralize(scopeTree.length, 'Subdomain'),
          }
        : {}),
      scopeTree,
      ...(optionInfo ? { optionBadge: 'Option A', optionInfo } : {}),
      ...(tree ? { markdownTree: tree } : {}),
      nextActionLine,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: targetTitle,
        overview,
        markdownTree: tree,
        nextActionLine,
      }),
    };
  }

  // 2. Phase 2A Confirmed Subdomains
  const p2aParsed = extractLeadingActionTargetAndParens(
    firstParagraph,
    /^Confirmed Subdomains for\s+/i,
  );
  if (p2aParsed && (!p2aParsed.rest || /^Proceed to Phase 2\b/i.test(p2aParsed.rest))) {
    const targetTitle = p2aParsed.title;
    const knownSubdomains = hints?.subdomainsByDomainTitle?.get(normalizeLookupKey(targetTitle));
    const scopeItems = splitParentheticalList(p2aParsed.parensContent, knownSubdomains);
    const heading = 'Phase 2A: Subdomains Confirmed';
    const overview =
      scopeItems.length > 0
        ? `Confirmed **${pluralize(scopeItems.length, 'Subdomain')}** for **${targetTitle}** ahead of Unit & Chapter structuring.`
        : `Confirmed the Subdomain breakdown for **${targetTitle}**.`;
    const tree = buildIndentedScopeTree(`Domain: ${targetTitle}`, 'Subdomain', scopeItems);
    const scopeTree = buildFlatScopeNodes('Subdomain', scopeItems);
    return {
      approvedPhase: '2A',
      phaseBadge: 'Phase 2A Confirmed',
      targetKind: 'Domain',
      targetTitle,
      heading,
      subtitle: targetTitle,
      overview,
      scopeItems,
      ...(scopeTree.length > 0
        ? {
            scopeSectionLabel: 'Confirmed Subdomains',
            scopeCountLabel: pluralize(scopeTree.length, 'Subdomain'),
          }
        : {}),
      scopeTree,
      ...(tree ? { markdownTree: tree } : {}),
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: targetTitle,
        overview,
        markdownTree: tree,
      }),
    };
  }

  // 3. Phase 2 Course Structure Confirmed (+ optional Phase 3 transition)
  const p2Parsed = extractLeadingActionTargetAndParens(
    firstParagraph,
    /^Confirmed Course Structure for Unit\s+/i,
  );
  if (p2Parsed && (!p2Parsed.rest || /^Proceed to Phase 3\b/i.test(p2Parsed.rest))) {
    const targetTitle = p2Parsed.title;
    const knownChapters = hints?.chaptersByUnitTitle?.get(normalizeLookupKey(targetTitle));
    const scopeItems = splitParentheticalList(p2Parsed.parensContent, knownChapters);

    if (!p2Parsed.rest) {
      const heading = 'Phase 2: Structure Approved';
      const overview =
        scopeItems.length > 0
          ? `Locked in the Course Structure for **${targetTitle}** across **${pluralize(scopeItems.length, 'Chapter')}**.`
          : `Confirmed the Course Structure for **${targetTitle}**.`;
      const tree = buildIndentedScopeTree(`Unit: ${targetTitle}`, 'Chapter', scopeItems);
      const scopeTree = buildFlatScopeNodes('Chapter', scopeItems);
      return {
        approvedPhase: '2',
        phaseBadge: 'Phase 2 Approved',
        targetKind: 'Unit',
        targetTitle,
        heading,
        subtitle: targetTitle,
        overview,
        scopeItems,
        ...(scopeTree.length > 0
          ? {
              scopeSectionLabel: 'Confirmed Chapters',
              scopeCountLabel: pluralize(scopeTree.length, 'Chapter'),
            }
          : {}),
        scopeTree,
        ...(tree ? { markdownTree: tree } : {}),
        formattedMarkdown: assembleBubbleMarkdown({
          heading,
          subtitle: targetTitle,
          overview,
          markdownTree: tree,
        }),
      };
    }

    const usesSections = /use the Chapter Sections directly as the Topic titles/i.test(p2Parsed.rest);
    const isExplicitOptionA = !usesSections && /2 to 5 topics per chapter|suggested topic/i.test(p2Parsed.rest);
    const heading = 'Phase 3: Chapter Pedagogical Contents';
    const nextActionLine = 'Proceeding to **Phase 3: Chapter Pedagogical Contents**.';

    if (usesSections) {
      const overview = `Mapping each Chapter’s Sections 1-to-1 into **Topic titles**, paired with conceptual descriptions, prerequisites, and **4 progressive Bloom objectives** for **${targetTitle}**.`;
      const tree =
        markdownTree || buildIndentedScopeTree(`Unit: ${targetTitle}`, 'Chapter', scopeItems);
      const parsedTree = parseMarkdownScopeTree(markdownTree);
      const scopeTree =
        parsedTree.nodes.length > 0
          ? parsedTree.nodes
          : buildFlatScopeNodes('Chapter', scopeItems);
      const optionInfo: OutlineApprovalOptionInfo = {
        letter: 'B',
        badge: 'Option B',
        title: 'Chapter Sections to Topic Titles (1-to-1)',
        detail: 'Direct Section-to-Topic mapping + 4 Bloom objectives per Chapter',
      };
      return {
        approvedPhase: '2',
        phaseBadge: 'Phase 2 Approved',
        nextPhaseBadge: 'Phase 3 · Chapter Contents',
        targetKind: 'Unit',
        targetTitle,
        heading,
        subtitle: targetTitle,
        overview,
        scopeItems,
        ...(scopeTree.length > 0
          ? {
              scopeSectionLabel:
                parsedTree.nodes.length > 0 ? 'Chapters & Planned Topics' : 'Confirmed Chapters',
              scopeCountLabel:
                parsedTree.countLabel ?? pluralize(scopeTree.length, 'Chapter'),
            }
          : {}),
        scopeTree,
        optionBadge: 'Option B',
        optionInfo,
        ...(tree ? { markdownTree: tree } : {}),
        nextActionLine,
        formattedMarkdown: assembleBubbleMarkdown({
          heading,
          subtitle: targetTitle,
          overview,
          markdownTree: tree,
          nextActionLine,
        }),
      };
    }

    const overview = isExplicitOptionA
      ? `Drafting conceptual descriptions, prerequisites, **4 progressive Bloom objectives**, and **2–5 constructively aligned Topics** per Chapter for **${targetTitle}**.`
      : `Confirmed Course Structure for **${targetTitle}** and advancing into **Chapter Pedagogical Contents**.`;
    const tree = buildIndentedScopeTree(`Unit: ${targetTitle}`, 'Chapter', scopeItems);
    const scopeTree = buildFlatScopeNodes('Chapter', scopeItems);
    const optionInfo: OutlineApprovalOptionInfo | undefined = isExplicitOptionA
      ? {
          letter: 'A',
          badge: 'Option A',
          title: 'Suggested Topic Breakdown (2–5 per Chapter)',
          detail: 'Constructively aligned Topics + descriptions, prerequisites & 4 Bloom objectives',
        }
      : undefined;
    return {
      approvedPhase: '2',
      phaseBadge: 'Phase 2 Approved',
      nextPhaseBadge: 'Phase 3 · Chapter Contents',
      targetKind: 'Unit',
      targetTitle,
      heading,
      subtitle: targetTitle,
      overview,
      scopeItems,
      ...(scopeTree.length > 0
        ? {
            scopeSectionLabel: 'Confirmed Chapters',
            scopeCountLabel: pluralize(scopeTree.length, 'Chapter'),
          }
        : {}),
      scopeTree,
      ...(optionInfo ? { optionBadge: 'Option A', optionInfo } : {}),
      ...(tree ? { markdownTree: tree } : {}),
      nextActionLine,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: targetTitle,
        overview,
        markdownTree: tree,
        nextActionLine,
      }),
    };
  }

  // 4. Phase 3 Chapter Pedagogical Contents Confirmed -> Phase 4 Mapping Contents
  const p3Parsed = extractLeadingActionTargetAndParens(
    firstParagraph,
    /^Confirmed Chapter Pedagogical Contents for Unit\s+/i,
  );
  if (p3Parsed && (!p3Parsed.rest || /^Proceed to Phase 4\b/i.test(p3Parsed.rest))) {
    const targetTitle = p3Parsed.title;
    const knownChapters = hints?.chaptersByUnitTitle?.get(normalizeLookupKey(targetTitle));
    const scopeItems = splitParentheticalList(p3Parsed.parensContent, knownChapters);
    const heading = 'Phase 4: Mapping Contents';
    const overview = `Locked in Chapter descriptions, prerequisites, **4 Bloom objectives**, and aligned Topics for **${targetTitle}**, ready to extract source-language prose and English AI directives.`;
    const tree = buildIndentedScopeTree(`Unit: ${targetTitle}`, 'Chapter', scopeItems);
    const scopeTree = buildFlatScopeNodes('Chapter', scopeItems);
    const nextActionLine =
      'Proceeding to **Phase 4: Mapping Contents** to extract source-language prose, English AI directives, and planned segments.';
    return {
      approvedPhase: '3',
      phaseBadge: 'Phase 3 Approved',
      nextPhaseBadge: 'Phase 4 · Mapping Contents',
      targetKind: 'Unit',
      targetTitle,
      heading,
      subtitle: targetTitle,
      overview,
      scopeItems,
      ...(scopeTree.length > 0
        ? {
            scopeSectionLabel: 'Chapters Queued for Mapping',
            scopeCountLabel: pluralize(scopeTree.length, 'Chapter'),
          }
        : {}),
      scopeTree,
      ...(tree ? { markdownTree: tree } : {}),
      nextActionLine,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: targetTitle,
        overview,
        markdownTree: tree,
        nextActionLine,
      }),
    };
  }

  // 5. Phase 4 Content Mapping Confirmed (+ optional Phase 5 transition)
  const p4Parsed = extractLeadingActionTargetAndParens(
    firstParagraph,
    /^Confirmed Content Mapping for Unit\s+/i,
  );
  if (p4Parsed && (!p4Parsed.rest || /^Proceed to Phase 5\b/i.test(p4Parsed.rest))) {
    const targetTitle = p4Parsed.title;
    const knownChapters = hints?.chaptersByUnitTitle?.get(normalizeLookupKey(targetTitle));
    const scopeItems = splitParentheticalList(p4Parsed.parensContent, knownChapters);
    const tail = p4Parsed.rest;
    const scopeTree = buildFlatScopeNodes('Chapter', scopeItems);

    if (!tail) {
      const heading = 'Phase 4: Content Mapping Approved';
      const overview =
        scopeItems.length > 0
          ? `Confirmed mapped source-language content and English generation directives across **${pluralize(scopeItems.length, 'Chapter')}** for **${targetTitle}**.`
          : `Confirmed mapped source-language content and English generation directives for **${targetTitle}**.`;
      const tree = buildIndentedScopeTree(`Unit: ${targetTitle}`, 'Chapter', scopeItems);
      return {
        approvedPhase: '4',
        phaseBadge: 'Phase 4 Approved',
        targetKind: 'Unit',
        targetTitle,
        heading,
        subtitle: targetTitle,
        overview,
        scopeItems,
        ...(scopeTree.length > 0
          ? {
              scopeSectionLabel: 'Mapped Chapters',
              scopeCountLabel: pluralize(scopeTree.length, 'Chapter'),
            }
          : {}),
        scopeTree,
        ...(tree ? { markdownTree: tree } : {}),
        formattedMarkdown: assembleBubbleMarkdown({
          heading,
          subtitle: targetTitle,
          overview,
          markdownTree: tree,
        }),
      };
    }

    const heading = 'Phase 5: Segmentation';
    const tree = buildIndentedScopeTree(`Unit: ${targetTitle}`, 'Chapter', scopeItems);
    const nextActionLine = 'Proceeding to **Phase 5: Segmentation**.';

    let optionInfo: OutlineApprovalOptionInfo = {
      letter: 'A',
      badge: 'Option A',
      title: 'Planned Micro-Objective Segments',
      detail: '1–3 teachable segments per Topic planned in Phase 4',
    };
    let overview = `Splitting mapped Topic content in **${targetTitle}** into **1–3 planned micro-objective Segments** per Topic with English AI directives.`;
    if (/aligned Objectives of each Topic as the Segment titles/i.test(tail)) {
      optionInfo = {
        letter: 'B',
        badge: 'Option B',
        title: 'Aligned Objectives to Segment Titles',
        detail: 'Conceptual noun-phrase Segment titles derived from each Topic’s aligned objectives',
      };
      overview = `Deriving conceptual **Segment titles** for **${targetTitle}** from each Topic’s aligned Chapter Objectives.`;
    } else if (/Sections under the Topics as the Segment titles/i.test(tail)) {
      optionInfo = {
        letter: 'C',
        badge: 'Option C',
        title: 'Topic Sections to Segment Titles',
        detail: '1-to-1 Topic Section titles adopted as Segments',
      };
      overview = `Adopting the **Sections** under each Topic in **${targetTitle}** directly as the Phase 5 Segment titles.`;
    } else if (/mapped Source Headings under each Topic as the Segment titles/i.test(tail)) {
      optionInfo = {
        letter: 'D',
        badge: 'Option D',
        title: 'Mapped Source Headings to Segment Titles',
        detail: 'Textbook source headings adopted as Segment titles',
      };
      overview = `Adopting the **mapped Textbook Headings** under each Topic in **${targetTitle}** as the Phase 5 Segment titles.`;
    }
    return {
      approvedPhase: '4',
      phaseBadge: 'Phase 4 Approved',
      nextPhaseBadge: 'Phase 5 · Segmentation',
      targetKind: 'Unit',
      targetTitle,
      heading,
      subtitle: targetTitle,
      overview,
      scopeItems,
      ...(scopeTree.length > 0
        ? {
            scopeSectionLabel: 'Chapters Queued for Segmentation',
            scopeCountLabel: pluralize(scopeTree.length, 'Chapter'),
          }
        : {}),
      scopeTree,
      optionBadge: optionInfo.badge,
      optionInfo,
      ...(tree ? { markdownTree: tree } : {}),
      nextActionLine,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: targetTitle,
        overview,
        markdownTree: tree,
        nextActionLine,
      }),
    };
  }

  // 6. Phase 5 Segmentation Confirmed -> Phase 6 Schema Compilation
  const p5Parsed = extractLeadingActionTargetAndParens(
    firstParagraph,
    /^Confirmed Segmentation for Unit\s+/i,
  );
  if (p5Parsed && (!p5Parsed.rest || /^Proceed to Phase 6\b/i.test(p5Parsed.rest))) {
    const targetTitle = p5Parsed.title;
    const knownChapters = hints?.chaptersByUnitTitle?.get(normalizeLookupKey(targetTitle));
    const scopeItems = splitParentheticalList(p5Parsed.parensContent, knownChapters);
    const heading = 'Phase 6: Schema Compilation';
    const overview = `Confirmed micro-objective segmentation and English downstream-AI directives for **${targetTitle}**, ready to compile into the Outline schema.`;
    const tree = buildIndentedScopeTree(`Unit: ${targetTitle}`, 'Chapter', scopeItems);
    const scopeTree = buildFlatScopeNodes('Chapter', scopeItems);
    const nextActionLine = 'Proceeding to **Phase 6: Schema Compilation**.';
    return {
      approvedPhase: '5',
      phaseBadge: 'Phase 5 Approved',
      nextPhaseBadge: 'Phase 6 · Schema Compilation',
      targetKind: 'Unit',
      targetTitle,
      heading,
      subtitle: targetTitle,
      overview,
      scopeItems,
      ...(scopeTree.length > 0
        ? {
            scopeSectionLabel: 'Confirmed Chapters',
            scopeCountLabel: pluralize(scopeTree.length, 'Chapter'),
          }
        : {}),
      scopeTree,
      ...(tree ? { markdownTree: tree } : {}),
      nextActionLine,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: targetTitle,
        overview,
        markdownTree: tree,
        nextActionLine,
      }),
    };
  }

  // 7. Practice / Quiz Phase 1 Examinable Domain Approved -> Phase 2 Question Generation
  const assessmentP1Parsed = extractLeadingActionTargetAndParens(
    firstParagraph,
    /^Approved Examinable Domain\s+/i,
  );
  if (
    assessmentP1Parsed &&
    (!assessmentP1Parsed.rest || /^Proceed to Phase 2\b/i.test(assessmentP1Parsed.rest))
  ) {
    const targetTitle = assessmentP1Parsed.title;
    const stageMatch = assessmentP1Parsed.rest.match(/Phase\s*2\s*:\s*(Practice|Quiz)\b/i);
    const hintedDomain =
      hints?.assessmentDomainsByTitle?.get(normalizeLookupKey(`${stageMatch?.[1] ?? ''}::${targetTitle}`)) ??
      hints?.assessmentDomainsByTitle?.get(normalizeLookupKey(targetTitle));
    const stageLabel = stageMatch?.[1] ?? hintedDomain?.stage ?? 'Practice';
    const scopeItems = splitParentheticalList(
      assessmentP1Parsed.parensContent,
      hintedDomain?.sections.map(s => s.title),
    );
    const heading = `Phase 2: ${stageLabel} Question Generation`;
    const countNote = hintedDomain?.questionCount
      ? ` (**${pluralize(hintedDomain.questionCount, `${stageLabel} question`)}**)`
      : '';
    const overview = `Approved Examinable Domain **${targetTitle}**${countNote} to generate domain-scoped ${stageLabel} questions from the chapter’s Topic contents and directives.`;
    const tree = buildIndentedScopeTree(`Examinable Domain: ${targetTitle}`, 'Section', scopeItems);
    const scopeTree: OutlineApprovalScopeNode[] =
      hintedDomain && hintedDomain.sections.length > 0
        ? hintedDomain.sections.map((sec, idx) => ({
            label: /^section\s+\d/i.test(sec.title) ? sec.title : `Section ${idx + 1}: ${sec.title}`,
            ...(sec.items && sec.items.length >= 2
              ? { children: [...sec.items] }
              : sec.items && sec.items.length === 1
                ? { detail: sec.items[0] }
                : {}),
          }))
        : buildFlatScopeNodes('Section', scopeItems);
    const countBadgeParts = [
      ...(scopeTree.length > 0 ? [pluralize(scopeTree.length, 'Section')] : []),
      ...(hintedDomain?.questionCount ? [pluralize(hintedDomain.questionCount, 'Question')] : []),
    ];
    const nextActionLine = `Proceeding to **Phase 2: ${stageLabel} Question Generation**.`;
    return {
      approvedPhase: '1',
      phaseBadge: 'Phase 1 Approved',
      nextPhaseBadge: `Phase 2 · ${stageLabel} Generation`,
      targetKind: 'Domain',
      targetTitle,
      heading,
      subtitle: targetTitle,
      overview,
      scopeItems,
      ...(scopeTree.length > 0
        ? {
            scopeSectionLabel: 'Approved Domain Sections',
            scopeCountLabel: countBadgeParts.join(', '),
          }
        : {}),
      scopeTree,
      ...(tree ? { markdownTree: tree } : {}),
      nextActionLine,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: targetTitle,
        overview,
        markdownTree: tree,
        nextActionLine,
      }),
    };
  }

  // 8. Practice / Quiz Chapter Total Question Count Strict Submission
  const qCountMatch = firstParagraph.match(
    /^Set\s+(\d+)\s+(Practice|Quiz)\s+questions\s+in\s+total(?:\s+for\s+this\s+chapter)?(?:\s*\(Question\s+language:\s*([^)·]+?)(?:\s*·\s*Question\s+samples:\s*([^)]+))?\))?\.?$/i,
  );
  if (qCountMatch) {
    const count = Number(qCountMatch[1]);
    const stageLabel = qCountMatch[2];
    const langLabel = qCountMatch[3]?.trim() || 'Same as Content';
    const samplesLabel = qCountMatch[4]?.trim() || '';
    const scopeLabel = 'Total Across Chapter';
    const heading = `${stageLabel} Question Count`;
    const overview = `Confirmed **${pluralize(count, `${stageLabel} question`)}** in total across the Chapter (**Language: ${langLabel}**${samplesLabel ? `, **Samples: ${samplesLabel}**` : ''}). Aura will suggest each Examinable Domain’s share in Phase 1.`;
    return {
      approvedPhase: '1',
      phaseBadge: `${stageLabel} · Count Confirmed`,
      nextPhaseBadge: `Phase 1 · ${stageLabel} Blueprint`,
      targetKind: 'Structure',
      targetTitle: `${count} ${stageLabel} Questions`,
      heading,
      overview,
      scopeItems: [
        `${pluralize(count, 'Question')} (${scopeLabel})`,
        `Language: ${langLabel}`,
        ...(samplesLabel ? [`Samples: ${samplesLabel}`] : []),
      ],
      scopeSectionLabel: 'Question Allocation & Language',
      scopeCountLabel: langLabel,
      scopeTree: [
        {
          label: `${pluralize(count, `${stageLabel} Question`)}`,
          sublabel: scopeLabel,
        },
        {
          label: `Question Language: ${langLabel}`,
          sublabel: 'Question stems & distractors only (Explanations & reports in English)',
        },
        ...(samplesLabel
          ? [
              {
                label: `Question Samples: ${samplesLabel}`,
                sublabel: 'Strict style & format reference',
              },
            ]
          : []),
      ],
      nextActionLine: `Proceeding to **Phase 1: ${stageLabel} Examinable Domains**.`,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        overview,
        nextActionLine: `Proceeding to **Phase 1: ${stageLabel} Examinable Domains**.`,
      }),
    };
  }

  // 8b. Practice / Quiz Phase 2 Approved Domain Question Count Submission
  const domainGenMatch = firstParagraph.match(
    /^Generate\s+(\d+)\s+(Practice|Quiz)\s+questions\s+for\s+Examinable\s+Domain\s+"([^"]+)"(?:\s*\(Question\s+language:\s*([^)·]+?)(?:\s*·\s*Question\s+samples:\s*([^)]+))?\))?\.?$/i,
  );
  if (domainGenMatch) {
    const count = Number(domainGenMatch[1]);
    const stageLabel = domainGenMatch[2];
    const domTitle = domainGenMatch[3].trim();
    const langLabel = domainGenMatch[4]?.trim() || 'Same as Content';
    const samplesLabel = domainGenMatch[5]?.trim() || '';
    const heading = `Phase 2: ${stageLabel} Questions`;
    const overview = `Confirmed **${pluralize(count, `${stageLabel} question`)}** (**Language: ${langLabel}**${samplesLabel ? `, **Samples: ${samplesLabel}**` : ''}) for Examinable Domain **${domTitle}**, generating domain-scoped questions now.`;
    return {
      approvedPhase: '2',
      phaseBadge: `${stageLabel} · Count Confirmed`,
      nextPhaseBadge: `Phase 2 · Generating ${pluralize(count, 'Question')}`,
      targetKind: 'Domain',
      targetTitle: domTitle,
      heading,
      subtitle: domTitle,
      overview,
      scopeItems: [`${pluralize(count, `${stageLabel} Question`)} for ${domTitle}`, `Language: ${langLabel}`],
      scopeSectionLabel: 'Confirmed Domain Generation',
      scopeCountLabel: `${pluralize(count, 'Question')} (${langLabel})`,
      scopeTree: [
        {
          label: `Examinable Domain: ${domTitle}`,
          sublabel: pluralize(count, `${stageLabel} Question`),
        },
        {
          label: `Question Language: ${langLabel}`,
          sublabel: 'Stems & distractors only (Explanations in English)',
        },
        ...(samplesLabel
          ? [
              {
                label: `Question Samples: ${samplesLabel}`,
                sublabel: 'Strict style & format reference',
              },
            ]
          : []),
      ],
      nextActionLine: `Generating **${pluralize(count, `${stageLabel} question`)}** for **${domTitle}**.`,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: domTitle,
        overview,
        nextActionLine: `Generating **${pluralize(count, `${stageLabel} question`)}** for **${domTitle}**.`,
      }),
    };
  }

  // 9. Outline Phase 1 Source Document Permission Approval
  if (/^Yes,\s+you\s+have\s+permission\s+to\s+use\s+the\s+Source\s+Document\(s\)\s+for\s+Phase\s*1\.?$/i.test(firstParagraph)) {
    const heading = 'Phase 1: Source Document Permission Granted';
    const overview =
      'Approved reading the Subject Library Source Document(s) directly to execute Phase 1 curriculum alignment.';
    return {
      approvedPhase: '1',
      phaseBadge: 'Outline · Permission Granted',
      nextPhaseBadge: 'Phase 1 · Domain Alignment',
      targetKind: 'Structure',
      targetTitle: 'Source Document(s)',
      heading,
      overview,
      scopeItems: ['Source Document(s) Approved'],
      scopeTree: [],
      nextActionLine: 'Proceeding to **Phase 1: Domain Alignment**.',
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        overview,
        nextActionLine: 'Proceeding to **Phase 1: Domain Alignment**.',
      }),
    };
  }

  // 10. Present Phase 1 Segment Storyboard Approved -> Phase 2 Presentation Generation
  const presentP1Parsed = extractLeadingActionTargetAndParens(
    firstParagraph,
    /^Approved Segment Storyboard\s+/i,
  );
  if (presentP1Parsed) {
    const targetTitle = presentP1Parsed.title;
    const knownSeg = hints?.presentSegmentsByTitle?.get(normalizeLookupKey(targetTitle));
    const scopeItems = splitParentheticalList(
      presentP1Parsed.parensContent,
      knownSeg?.slideBeats.map(b => b.title),
    );
    const heading = 'Phase 2: Present Generation';
    const overview = `Approved Segment Storyboard **${targetTitle}**. Confirming checkpoint and multimedia setup to generate its teaching slides, visual pins, and checkpoints.`;
    const scopeTree: OutlineApprovalScopeNode[] =
      knownSeg && knownSeg.slideBeats.length > 0
        ? knownSeg.slideBeats.map((b, idx) => ({
            label: /^Slide\s+\d+/i.test(b.title) ? b.title : `Slide ${idx + 1}: ${b.title}`,
            ...(b.subitems && b.subitems.length >= 2
              ? { children: [...b.subitems] }
              : b.subitems && b.subitems.length === 1
                ? { detail: b.subitems[0] }
                : {}),
          }))
        : buildFlatScopeNodes('Slide', scopeItems);
    const countParts = [
      ...(scopeTree.length > 0 ? [pluralize(scopeTree.length, 'Slide')] : []),
      ...(knownSeg ? [pluralize(knownSeg.checkpointCount, 'Checkpoint')] : []),
    ];
    return {
      approvedPhase: '1',
      phaseBadge: 'Phase 1 Approved',
      nextPhaseBadge: 'Phase 2 · Present Generation',
      targetKind: 'Domain',
      targetTitle,
      heading,
      subtitle: targetTitle,
      overview,
      scopeItems,
      ...(scopeTree.length > 0
        ? {
            scopeSectionLabel: 'Approved Slide Sequence',
            scopeCountLabel: countParts.join(', '),
          }
        : {}),
      scopeTree,
      nextActionLine: 'Proceeding to **Phase 2: Present Generation**.',
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: targetTitle,
        overview,
        nextActionLine: 'Proceeding to **Phase 2: Present Generation**.',
      }),
    };
  }

  // 11. Present Phase 1 Setup Submission & Phase 2 Segment Checkpoint Submission
  const presSetupMatch = firstParagraph.match(
    /^Set\s+(\d+)\s+checkpoint\s+questions?\s+per\s+segment(?:\s*\(Language:\s*([^)·]+?)(?:\s*·\s*Samples:\s*([^)]+))?\))?\.?$/i,
  );
  if (presSetupMatch) {
    const count = Number(presSetupMatch[1]);
    const lang = presSetupMatch[2]?.trim() || 'Same as Content';
    const samples = presSetupMatch[3]?.trim() || '';
    const heading = 'Phase 1: Presentation Setup';
    const targetSummary = count === 0 ? 'Slides Only' : `${pluralize(count, 'Checkpoint Question')} per Segment`;
    const overview = `Confirmed **${count === 0 ? '0 checkpoint questions (slides only)' : `${pluralize(count, 'checkpoint question')} per segment`}** (**Language: ${lang}**${samples ? `, **Samples: ${samples}**` : ''}).`;
    return {
      approvedPhase: '1',
      phaseBadge: 'Present · Setup Confirmed',
      nextPhaseBadge: 'Phase 1 · Segment Storyboards',
      targetKind: 'Structure',
      targetTitle: targetSummary,
      heading,
      overview,
      scopeItems: [`${pluralize(count, 'Checkpoint')} per segment`, `Language: ${lang}`],
      scopeSectionLabel: 'Presentation Setup',
      scopeCountLabel: lang,
      scopeTree: [
        { label: count === 0 ? 'Slides Only (0 Checkpoints)' : `${pluralize(count, 'Checkpoint Question')} per Segment` },
        { label: `Slide & Annotation Language: ${lang}`, sublabel: 'Explanations & reports in English' },
        ...(samples ? [{ label: `Presentation Samples: ${samples}` }] : []),
      ],
      nextActionLine: 'Proceeding to **Phase 1: Segment Storyboards**.',
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        overview,
        nextActionLine: 'Proceeding to **Phase 1: Segment Storyboards**.',
      }),
    };
  }

  const presDomGenMatch = firstParagraph.match(
    /^Generate\s+Present\s+slides\s+with\s+(\d+)\s+checkpoint\s+questions?\s+for\s+Segment\s+"([^"]+)"(?:\s*\(Language:\s*([^)·;]+?)(?:\s*(?:·|;)\s*(?:Media|Samples):\s*([\s\S]+))?\))?\.?$/i,
  );
  if (presDomGenMatch) {
    const count = Number(presDomGenMatch[1]);
    const segTitle = presDomGenMatch[2].trim();
    const lang = presDomGenMatch[3]?.trim() || 'Same as Content';
    const mediaRaw = presDomGenMatch[4]?.trim() || '';
    const mediaEntries = mediaRaw
      ? mediaRaw
          .split(/\s*;\s*/)
          .map(s => s.trim())
          .filter(Boolean)
      : [];
    const heading = 'Phase 2: Present Slides';
    const overview = `Confirmed **${pluralize(count, 'checkpoint question')}** (**Language: ${lang}**) for Segment **${segTitle}**, generating the presentation deck now.`;
    return {
      approvedPhase: '2',
      phaseBadge: 'Present · Setup Confirmed',
      nextPhaseBadge: 'Phase 2 · Generating Slides',
      targetKind: 'Domain',
      targetTitle: segTitle,
      heading,
      subtitle: segTitle,
      overview,
      scopeItems: [`${pluralize(count, 'Checkpoint')}`, `Language: ${lang}`],
      scopeSectionLabel: 'Confirmed Segment Generation',
      scopeCountLabel: `${pluralize(count, 'Checkpoint')} (${lang})`,
      scopeTree: [
        { label: `Segment: ${segTitle}`, sublabel: pluralize(count, 'Checkpoint Question') },
        { label: `Slide & Annotation Language: ${lang}`, sublabel: 'Explanations & media references in English' },
        ...mediaEntries.map(entry => ({
          label: `Uploaded Media: ${entry}`,
        })),
      ],
      nextActionLine: `Generating Present slides for **${segTitle}**.`,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: segTitle,
        overview,
        nextActionLine: `Generating Present slides for **${segTitle}**.`,
      }),
    };
  }

  // 12. Lesson Phase 1 Setup, Blueprint Approval, & Phase 2 Multimedia Submission
  const lessonSetupMatch = firstParagraph.match(
    /^Analyze\s+(\d+)\s+transcribed\s+lesson\s+videos?\s+for\s+Topic\s+"([^"]+)"(?:\s*\(Language:\s*([^)·]+?)(?:\s*·\s*Videos:\s*([\s\S]+))?\))?\.?$/i,
  );
  if (lessonSetupMatch) {
    const count = Number(lessonSetupMatch[1]);
    const partTitle = lessonSetupMatch[2].trim();
    const lang = lessonSetupMatch[3]?.trim() || 'Same as Content';
    const vidsRaw = lessonSetupMatch[4]?.trim() || '';
    const vidEntries = vidsRaw
      ? vidsRaw.split(/\s*;\s*/).map(s => s.trim()).filter(Boolean)
      : [];
    const heading = 'Phase 1: Lesson Video Setup';
    const overview = `Transcribed **${pluralize(count, 'lesson video')}** (**Language: ${lang}**) for Topic **${partTitle}**, analyzing transcripts and topic content now.`;
    return {
      approvedPhase: '1',
      phaseBadge: 'Lesson · Setup Confirmed',
      nextPhaseBadge: 'Phase 1 · Lesson Blueprint',
      targetKind: 'Structure',
      targetTitle: partTitle,
      heading,
      subtitle: partTitle,
      overview,
      scopeItems: [pluralize(count, 'Transcribed Video'), `Language: ${lang}`],
      scopeSectionLabel: 'Transcribed Lesson Videos',
      scopeCountLabel: `${pluralize(count, 'Video')} (${lang})`,
      scopeTree: [
        { label: `Topic: ${partTitle}`, sublabel: pluralize(count, 'Transcribed Video') },
        { label: `Lesson & Question Language: ${lang}`, sublabel: 'Reports, references & explanations in English' },
        ...vidEntries.map(v => ({ label: `Transcribed Video: ${v}` })),
      ],
      nextActionLine: 'Proceeding to **Phase 1: Lesson Blueprint**.',
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: partTitle,
        overview,
        nextActionLine: 'Proceeding to **Phase 1: Lesson Blueprint**.',
      }),
    };
  }

  const lessonApproveMatch = firstParagraph.match(
    /^Approved\s+Lesson\s+Blueprint\s+"([^"]+)"\.\s*Proceed\s+to\s+Phase\s*2:\s*Lesson\s+Generation\.?$/i,
  );
  if (lessonApproveMatch) {
    const partTitle = lessonApproveMatch[1].trim();
    const heading = 'Phase 2: Lesson Generation';
    const overview = `Approved Phase 1 Lesson Blueprint for **${partTitle}**. Auto-capturing your transcribed lesson video(s) for Phase 2 multimedia & question setup.`;
    return {
      approvedPhase: '1',
      phaseBadge: 'Lesson · Phase 1 Approved',
      nextPhaseBadge: 'Phase 2 · Lesson Generation',
      targetKind: 'Structure',
      targetTitle: partTitle,
      heading,
      subtitle: partTitle,
      overview,
      scopeItems: [partTitle],
      scopeSectionLabel: 'Approved Lesson Blueprint',
      scopeCountLabel: 'Phase 2 Ready',
      scopeTree: [{ label: `Topic: ${partTitle}`, sublabel: 'Pre-Phase-1 video(s) & transcripts auto-captured' }],
      nextActionLine: `Configure Read Image(s), HTML Simulator Embed(s), and question counts for **${partTitle}**.`,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: partTitle,
        overview,
        nextActionLine: `Configure Phase 2 multimedia and question counts for **${partTitle}**.`,
      }),
    };
  }

  const resourceApproveMatch = firstParagraph.match(
    /^Approved\s+Resource\s+Blueprint\s+"([^"]+)"\.\s*(?:Configure\s+Base\s+Knowledge\s+Generation|Proceed\s+to\s+Phase\s*2:\s*Base\s+Knowledge\s+Blueprint|Configure\s+Resource\s+Cartridge\s+and\s+Content\s+Language)\.?$/i,
  );
  if (resourceApproveMatch) {
    const chTitle = resourceApproveMatch[1].trim();
    const isLegacyP2 = /Proceed\s+to\s+Phase\s*2/i.test(firstParagraph);
    const heading = isLegacyP2 ? 'Phase 2: Base Knowledge Blueprint' : 'Base Knowledge Generation Setup';
    const overview = isLegacyP2
      ? `Approved Phase 1 Chapter Resource Blueprint for **${chTitle}**. Analyzing how chapter content maps into Overview, Objectives, Introduction, Key Words, and Assessment.`
      : `Approved Phase 1 Chapter Resource Blueprint for **${chTitle}**. Confirm the checkpoint count and content language below to generate Overview, Objectives, Introduction, Key Words, and Assessment step by step.`;
    return {
      approvedPhase: '1',
      phaseBadge: 'Resource · Phase 1 Approved',
      nextPhaseBadge: isLegacyP2 ? 'Phase 2 · Base Knowledge Blueprint' : 'Generate · Base Knowledge',
      targetKind: 'Structure',
      targetTitle: chTitle,
      heading,
      subtitle: chTitle,
      overview,
      scopeItems: [chTitle],
      scopeSectionLabel: 'Approved Resource Blueprint',
      scopeCountLabel: isLegacyP2 ? 'Phase 2 Ready' : '5 Base Sections',
      scopeTree: [{ label: `Chapter: ${chTitle}`, sublabel: 'Phase 1 chapter analysis & cartridge recommendation approved' }],
      nextActionLine: isLegacyP2
        ? `Proceeding to **Phase 2: Base Knowledge Blueprint** for **${chTitle}**.`
        : `Confirm section checkpoints and content language for **${chTitle}** below.`,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: chTitle,
        overview,
        nextActionLine: isLegacyP2
          ? `Proceeding to **Phase 2: Base Knowledge Blueprint** for **${chTitle}**.`
          : `Confirm section checkpoints and content language for **${chTitle}** below.`,
      }),
    };
  }

  const resourceP2ApproveMatch = firstParagraph.match(
    /^Approved\s+Base\s+Knowledge\s+Blueprint\s+"([^"]+)"\.\s*Configure\s+Base\s+Knowledge\s+Generation\.?$/i,
  );
  if (resourceP2ApproveMatch) {
    const chTitle = resourceP2ApproveMatch[1].trim();
    const heading = 'Base Knowledge Generation Setup';
    const overview = `Approved Phase 2 Base Knowledge Blueprint for **${chTitle}**. Confirm the checkpoint count and content language below to generate the 5 Base Knowledge sections.`;
    return {
      approvedPhase: '2',
      phaseBadge: 'Resource · Phase 2 Approved',
      nextPhaseBadge: 'Generate · Base Knowledge',
      targetKind: 'Structure',
      targetTitle: chTitle,
      heading,
      subtitle: chTitle,
      overview,
      scopeItems: [chTitle],
      scopeSectionLabel: 'Approved Base Knowledge Sections',
      scopeCountLabel: '5 Sections',
      scopeTree: [
        {
          label: `Chapter: ${chTitle}`,
          sublabel: 'Overview, Objectives, Introduction, Key Words & Assessment',
        },
      ],
      nextActionLine: `Confirm section checkpoints and content language for **${chTitle}** below.`,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: chTitle,
        overview,
        nextActionLine: `Confirm section checkpoints and content language for **${chTitle}** below.`,
      }),
    };
  }

  const resourceBaseGenMatch = firstParagraph.match(
    /^Generate\s+Base\s+Knowledge\s+for\s+"([^"]+)"\s+with\s+(\d+)\s+checkpoints?\s+per\s+section\s*\(Language:\s*([^)]+)\)\.?$/i,
  );
  if (resourceBaseGenMatch) {
    const chTitle = resourceBaseGenMatch[1].trim();
    const qCount = Number(resourceBaseGenMatch[2]);
    const langName = resourceBaseGenMatch[3].trim();
    const heading = 'Generating Base Knowledge';
    const overview = `Generating **Overview**, **Objectives**, **Introduction**, **Key Words**, and **Assessment** for **${chTitle}** with **${pluralize(qCount, 'checkpoint')} per section** (**Language: ${langName}**).`;
    return {
      approvedPhase: '2',
      phaseBadge: 'Resource · Base Knowledge',
      nextPhaseBadge: 'Review · Approve or Decline',
      targetKind: 'Structure',
      targetTitle: chTitle,
      heading,
      subtitle: chTitle,
      overview,
      scopeItems: [`${pluralize(qCount, 'MCQ')} / section`, `Language: ${langName}`],
      scopeSectionLabel: 'Base Knowledge Configuration',
      scopeCountLabel: langName,
      scopeTree: [
        { label: `Chapter: ${chTitle}`, sublabel: '5 Base Knowledge sections (other sections stay empty)' },
        { label: `Content Language: ${langName}`, sublabel: `${pluralize(qCount, 'checkpoint MCQ')} per Read section` },
      ],
      nextActionLine: `Generating Base Knowledge JSON for Review Mode.`,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: chTitle,
        overview,
        nextActionLine: `Generating Base Knowledge JSON for Review Mode.`,
      }),
    };
  }

  const resourceSetupConfirmMatch = firstParagraph.match(
    /^Build\s+this\s+chapter\s+resource\s+using\s+the\s+(.+?)\s*\(Language:\s*([^)]+)\)\.?$/i,
  );
  if (resourceSetupConfirmMatch) {
    const cartridgeName = resourceSetupConfirmMatch[1].trim();
    const langName = resourceSetupConfirmMatch[2].trim();
    const isImageSw = /image\s+stepwise/i.test(cartridgeName);
    const heading = 'Resource Setup Confirmed';
    const overview = isImageSw
      ? `Selected **${cartridgeName}** with **Content Language: ${langName}**. Provide each topic’s starting problem and ordered step images below.`
      : `Selected **${cartridgeName}** with **Content Language: ${langName}**. Analyzing chapter topics for **Phase 3: Step-by-Step Blueprint**.`;
    return {
      approvedPhase: '1',
      phaseBadge: 'Resource · Setup Confirmed',
      nextPhaseBadge: isImageSw ? 'Phase 3 · Upload Step Images' : 'Phase 3 · Step-by-Step Blueprint',
      targetKind: 'Structure',
      targetTitle: cartridgeName,
      heading,
      subtitle: cartridgeName,
      overview,
      scopeItems: [cartridgeName, `Language: ${langName}`],
      scopeSectionLabel: 'Locked Resource Configuration',
      scopeCountLabel: langName,
      scopeTree: [
        { label: `Cartridge: ${cartridgeName}` },
        { label: `Content Language: ${langName}`, sublabel: 'Reports & explanations remain in English' },
      ],
      nextActionLine: `Configuration locked for **${cartridgeName}** (${langName}).`,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: cartridgeName,
        overview,
        nextActionLine: `Configuration locked for **${cartridgeName}** (${langName}).`,
      }),
    };
  }

  const imgSwSubmitMatch = firstParagraph.match(
    /^Submitted\s+Image\s+Stepwise\s+problems\s+and\s+(\d+)\s+step\s+images?\s+across\s+(\d+)\s+topics?\s+for\s+"([^"]+)"\.?$/i,
  );
  if (imgSwSubmitMatch) {
    const imgCount = Number(imgSwSubmitMatch[1]);
    const tpCount = Number(imgSwSubmitMatch[2]);
    const chTitle = imgSwSubmitMatch[3].trim();
    const heading = 'Image Stepwise Inputs Captured';
    const overview = `Captured starting problems and **${pluralize(imgCount, 'ordered step image')}** across **${pluralize(tpCount, 'topic')}** for **${chTitle}**. Analyzing your visuals and pins for Phase 3.`;
    return {
      approvedPhase: '3',
      phaseBadge: 'Resource · Step Images Ready',
      nextPhaseBadge: 'Phase 3 · Visual Step Analysis',
      targetKind: 'Structure',
      targetTitle: chTitle,
      heading,
      subtitle: chTitle,
      overview,
      scopeItems: [`${pluralize(tpCount, 'Topic')}`, `${pluralize(imgCount, 'Step Image')}`],
      scopeSectionLabel: 'Captured Image Stepwise Scope',
      scopeCountLabel: pluralize(imgCount, 'Image'),
      scopeTree: [
        { label: `Chapter: ${chTitle}`, sublabel: `${pluralize(tpCount, 'topic')} with starting problems & ordered step visuals` },
      ],
      nextActionLine: `Analyzing uploaded step images and pins for **${chTitle}**.`,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: chTitle,
        overview,
        nextActionLine: `Analyzing uploaded step images and pins for **${chTitle}**.`,
      }),
    };
  }

  const p3ApproveMatch = firstParagraph.match(
    /^Approved\s+Phase\s*3\s+Step-by-Step\s+Blueprint\s+"([^"]+)"\.\s*Configure\s+Topic\s+Generation\.?$/i,
  );
  if (p3ApproveMatch) {
    const chTitle = p3ApproveMatch[1].trim();
    const heading = 'Step-by-Step Topic Setup';
    const overview = `Approved Phase 3 Step-by-Step Blueprint for **${chTitle}**. Confirm questions per topic below to generate each topic step by step.`;
    return {
      approvedPhase: '3',
      phaseBadge: 'Resource · Phase 3 Approved',
      nextPhaseBadge: 'Generate · Topics To-Do',
      targetKind: 'Structure',
      targetTitle: chTitle,
      heading,
      subtitle: chTitle,
      overview,
      scopeItems: [chTitle],
      scopeSectionLabel: 'Approved Phase 3 Blueprint',
      scopeCountLabel: 'Topic-by-Topic Ready',
      scopeTree: [{ label: `Chapter: ${chTitle}`, sublabel: 'Step-by-Step Understanding only (Exercise & Assignment in Phase 4)' }],
      nextActionLine: `Confirm topic question count below to start Topic-by-Topic generation.`,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: chTitle,
        overview,
        nextActionLine: `Confirm topic question count below to start Topic-by-Topic generation.`,
      }),
    };
  }

  const p3TopicGenMatch = firstParagraph.match(
    /^Generate\s+Step-by-Step\s+Understanding\s+for\s+"([^"]+)"\s+with\s+(\d+)\s+questions?\s+per\s+topic(?:\s*\((\d+)\s+topic\s+images?\s+uploaded\))?\.?$/i,
  );
  if (p3TopicGenMatch) {
    const chTitle = p3TopicGenMatch[1].trim();
    const qCount = Number(p3TopicGenMatch[2]);
    const imgCount = p3TopicGenMatch[3] ? Number(p3TopicGenMatch[3]) : 0;
    const heading = 'Generating Step-by-Step Topics';
    const overview = `Generating **Step-by-Step Understanding** topic by topic for **${chTitle}** with **${pluralize(qCount, 'question')} per topic**${imgCount > 0 ? ` and **${pluralize(imgCount, 'uploaded topic illustration')}**` : ''}.`;
    return {
      approvedPhase: '3',
      phaseBadge: 'Resource · Phase 3 Generation',
      nextPhaseBadge: 'Review · Approve or Decline',
      targetKind: 'Structure',
      targetTitle: chTitle,
      heading,
      subtitle: chTitle,
      overview,
      scopeItems: [`${pluralize(qCount, 'Question')} / topic`],
      scopeSectionLabel: 'Topic Generation Scope',
      scopeCountLabel: `${pluralize(qCount, 'MCQ')} / Topic`,
      scopeTree: [
        {
          label: `Chapter: ${chTitle}`,
          sublabel:
            imgCount > 0
              ? `${pluralize(qCount, 'MCQ')} per topic · ${pluralize(imgCount, 'topic image')}`
              : `${pluralize(qCount, 'MCQ')} per topic`,
        },
      ],
      nextActionLine: `Running Topic-by-Topic To-do list for **${chTitle}**.`,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: chTitle,
        overview,
        nextActionLine: `Running Topic-by-Topic To-do list for **${chTitle}**.`,
      }),
    };
  }

  const lessonGenMatch = firstParagraph.match(
    /^Generate\s+Lesson\s+for\s+Topic\s+"([^"]+)"\s+with\s+(\d+)\s+video\s+questions?\s+and\s+(\d+)\s+practice\s+questions?(?:\s*\(Language:\s*([^)·;]+?)(?:\s*(?:·|;)\s*Media:\s*([\s\S]+))?\))?\.?$/i,
  );
  if (lessonGenMatch) {
    const partTitle = lessonGenMatch[1].trim();
    const vidQCount = Number(lessonGenMatch[2]);
    const pracQCount = Number(lessonGenMatch[3]);
    const lang = lessonGenMatch[4]?.trim() || 'Same as Content';
    const mediaRaw = lessonGenMatch[5]?.trim() || '';
    const mediaEntries = mediaRaw
      ? mediaRaw.split(/\s*;\s*/).map(s => s.trim()).filter(Boolean)
      : [];
    const heading = 'Phase 2: Lesson Generation';
    const overview = `Confirmed **${pluralize(vidQCount, 'video question')}** and **${pluralize(pracQCount, 'practice question')}** (**Language: ${lang}**) for Topic **${partTitle}**, generating the interactive Lesson now.`;
    return {
      approvedPhase: '2',
      phaseBadge: 'Lesson · Setup Confirmed',
      nextPhaseBadge: 'Phase 2 · Generating Lesson',
      targetKind: 'Domain',
      targetTitle: partTitle,
      heading,
      subtitle: partTitle,
      overview,
      scopeItems: [pluralize(vidQCount, 'Video Question'), pluralize(pracQCount, 'Practice Question'), `Language: ${lang}`],
      scopeSectionLabel: 'Confirmed Lesson Generation',
      scopeCountLabel: `${vidQCount + pracQCount} Questions (${lang})`,
      scopeTree: [
        { label: `Topic: ${partTitle}`, sublabel: `${pluralize(vidQCount, 'Video Question')}, ${pluralize(pracQCount, 'Practice Question')}` },
        { label: `Lesson & Question Language: ${lang}`, sublabel: 'Explanations & media references in English' },
        ...mediaEntries.map(entry => ({ label: `Lesson Media: ${entry}` })),
      ],
      nextActionLine: `Generating interactive Lesson for **${partTitle}**.`,
      formattedMarkdown: assembleBubbleMarkdown({
        heading,
        subtitle: partTitle,
        overview,
        nextActionLine: `Generating interactive Lesson for **${partTitle}**.`,
      }),
    };
  }

  return null;
}
