import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');

// One bundle, so the review card and react-dom/server share a single React instance.
const bundle = await build({
  stdin: {
    contents: `
      export { createElement } from 'react';
      export { renderToStaticMarkup } from 'react-dom/server';
      export { EngineReviewView } from './src/app/components/engine/EngineReviewView';
      export { phase1DomainReview, phase2AReview, phase2BReview, phase3Review, phase4Review, phase5Review } from './src/app/components/engine/outlinePhaseReview';
      export { parseOutlinePhase1Domains, parseOutlinePhase2ASubdomains, parseOutlinePhase2BStructure, parseOutlinePhase2Units, parseOutlinePhase3ChapterContents, parseOutlinePhase4Mapping, parseOutlinePhase5Segmentation, buildOutlinePhase4Tasks, buildOutlinePhase4TopicTargets, resolveOutlinePhase4RetryTarget, createOutlinePhase4SkeletonReport, mergeOutlinePhase4TopicIntoReport, applyPhase5SegmentModeToPhase4Report, buildOutlinePhase5TopicTargets, resolveOutlinePhase5RetryTarget, createOutlinePhase5SkeletonReport, mergeOutlinePhase5TopicIntoReport, acquireOutlineTaskRetryLock, releaseOutlineTaskRetryLock, buildFocusedOutlinePhaseContext, extractFocusedDomainPhaseReports, compileOutlinePhase6FromBundle, buildOutlinePhaseOverview, hasCompletedOutlinePhase1, hasCompletedOutlinePhase2B, hasCompletedOutlinePhase3, hasCompletedOutlinePhase4, hasCompletedOutlinePhase5, applyIsolatedOutlineReportFeedbackUpdate, formatOutlineReportFeedbackChatPrompt, synthesizePhase3ReportFromPhase4Report, synthesizePhase4ReportFromPhase5Report } from './src/utils/engineRequestHandler';
      export { buildOutlineAnalysisPrompt } from './src/utils/stageAnalysisPrompts/outlinePrompt';
      export { createDemoReview } from './src/utils/engineReview';
      export { createEngineReviewPersistence } from './src/utils/engineReviewPersistence';
      export { createEngineProposalRequests } from './src/utils/engineProposalRequests';
      export { overlayBibliographyContentOverrides, buildBibliographyHeaderContentUpdates } from './src/utils/extractFinalStructure';
    `,
    resolveDir: process.cwd(),
    loader: 'tsx',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
  jsx: 'automatic',
  loader: { '.css': 'empty' },
  define: { 'process.env.NODE_ENV': '"production"' },
  // react-dom/server requires Node built-ins, which an ESM bundle can only do through a require shim.
  banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(process.cwd() + '/package.json');" },
  logLevel: 'error',
});

const {
  createElement,
  renderToStaticMarkup,
  EngineReviewView,
  phase1DomainReview,
  phase2AReview,
  phase2BReview,
  phase3Review,
  phase4Review,
  phase5Review,
  parseOutlinePhase1Domains,
  parseOutlinePhase2ASubdomains,
  parseOutlinePhase2BStructure,
  parseOutlinePhase2Units,
  parseOutlinePhase3ChapterContents,
  parseOutlinePhase4Mapping,
  parseOutlinePhase5Segmentation,
  buildOutlinePhase4Tasks,
  buildOutlinePhase4TopicTargets,
  resolveOutlinePhase4RetryTarget,
  createOutlinePhase4SkeletonReport,
  mergeOutlinePhase4TopicIntoReport,
  applyPhase5SegmentModeToPhase4Report,
  buildOutlinePhase5TopicTargets,
  resolveOutlinePhase5RetryTarget,
  createOutlinePhase5SkeletonReport,
  mergeOutlinePhase5TopicIntoReport,
  acquireOutlineTaskRetryLock,
  releaseOutlineTaskRetryLock,
  buildFocusedOutlinePhaseContext,
  extractFocusedDomainPhaseReports,
  compileOutlinePhase6FromBundle,
  buildOutlinePhaseOverview,
  hasCompletedOutlinePhase1,
  hasCompletedOutlinePhase2B,
  hasCompletedOutlinePhase3,
  hasCompletedOutlinePhase4,
  hasCompletedOutlinePhase5,
  applyIsolatedOutlineReportFeedbackUpdate,
  formatOutlineReportFeedbackChatPrompt,
  synthesizePhase3ReportFromPhase4Report,
  synthesizePhase4ReportFromPhase5Report,
  buildOutlineAnalysisPrompt,
  createDemoReview,
  createEngineReviewPersistence,
  createEngineProposalRequests,
  overlayBibliographyContentOverrides,
  buildBibliographyHeaderContentUpdates,
} = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

const STRAND = 'Strand 1: God, His Creation and Attributes';
const labels = { className: 'Class 4', subjectName: 'Religious and Moral Education' };
const tagged = (tag, value) => `Report below.\n<${tag}>${JSON.stringify(value)}</${tag}>`;

// Per-card summaries describe the content under a card, unlike its status description.
const S1 = 'Covers caring for the natural world as a responsibility given by God: looking after plants, animals, water and land, and using resources wisely. Topics include stewardship, conservation habits at home and school, and simple ways learners can protect creation.';
const S2A = 'Introduces creation as the work of God and what it shows about Him. Learners meet the creation story, the order and variety of living things and their own place in creation.';
const S2B = 'Follows the creation account day by day and closes with what creation teaches about God. Expect topics on the order of creation, living and non-living things, and people as caretakers.';
const S3 = 'Builds from the creation story to what it reveals about God, ending with how learners can respond. Topics run from the days of creation to the attributes of God seen in nature.';

const phase1Reply = tagged('aura_phase1_domains', {
  domains: [{
    id: 'dom-1',
    title: STRAND,
    isExistingUnit: false,
    stats: { aligned: 1, missing: 1, outOfScope: 1, chaptersCount: 0, topicsCount: 3, headersCount: 2, segmentsCount: 0, warningsCount: 0 },
    summary: ['One textbook section falls outside the syllabus.'],
    alignedScope: [{ title: 'The Attributes of God', action: 'aligned', description: 'Required by the Syllabus and covered in the Textbook.', reason: 'Matched in Syllabus and Textbook [id: f1:12].', path: [STRAND, 'Aligned Scope'], coordinates: ['f1:12'] }],
    missingScope: [{ title: 'Prayer as Communication', action: 'synthesize', summary: ['Explains prayer as talking with God.', 'Topics include forms of prayer and when to pray.'], reason: 'Required by Syllabus; absent from Textbook.', path: [STRAND, 'Missing Scope'] }],
    outOfScope: [{ title: "Taking Care of God's Creation", action: 'skip', description: 'Present in the Textbook but not explicitly required by the Uploaded Official Syllabus indicators.', summary: S1, reason: 'Excluded from the Syllabus.', path: [STRAND], coordinates: ['f1:30'] }],
    warnings: [],
  }],
});
const phase2AReply = tagged('aura_phase2a_subdomains', {
  domainId: 'dom-1',
  domainTitle: STRAND,
  summary: ['The strand forms one subdomain.'],
  subdomains: [{
    id: 'subdomain-1',
    title: 'God the Creator',
    rationale: 'Creation and the attributes it reveals belong together.',
    summary: S2A,
    alignedItems: [{ title: 'The Creation Story', action: 'aligned', description: 'Core scope.', reason: 'Matched [id: f1:12].', path: ['Subdomain 1', 'Aligned'], coordinates: ['f1:12'] }],
    missingItems: [],
    estimatedTopics: ['The Creation Story', 'God Reveals Himself'],
  }],
});
const phase2BReply = tagged('aura_phase2b_structure', {
  unitId: 'unit-1',
  unitTitle: STRAND,
  isExistingUnit: false,
  summary: ['One chapter.'],
  chapters: [{ id: 'chapter-1', chapter: 'God the Creator', sourceSubdomainId: 'subdomain-1', rationale: 'Opens the unit.', summary: S2B, coordinates: ['f1:12'], integratedGaps: [] }],
});
const PHASE3_CHAPTER = {
  id: 'chapter-1',
  chapter: 'God the Creator',
  description: 'Learners understand creation as the work of God.',
  summary: S3,
  objectives: ['Students will be able to identify.', 'Students will be able to explain.', 'Students will be able to compare.', 'Students will be able to evaluate.'],
  prerequisites: ['I know that plants and animals are living things.'],
  topics: [{ id: 'topic-1-1', title: 'The Days of Creation', sourceType: 'textbook', coordinates: ['f1:12'], alignedObjectives: [1, 2, 3, 4] }],
};
const phase3Reply = tagged('aura_phase3_chapter_contents', {
  unitId: 'unit-1',
  unitTitle: STRAND,
  isExistingUnit: false,
  summary: ['One chapter authored.'],
  chapters: [PHASE3_CHAPTER],
});

// A card's AI `sections`: well-formed `{ title, items? }` entries keep their trimmed title and string items;
// everything else is dropped rather than stringified.
const RAW_SECTIONS = [
  { title: '  The days of creation  ', items: ['  Light and darkness ', '', 42, { text: 'Sky and sea' }, null, 'Land and plants'] },
  { title: 'What creation shows about God' },
  { title: 'Caring for creation', items: 'Stewardship at home' },
  'A bare string is not a section',
  { title: '   ' },
  { title: ['An array title'] },
  { title: { text: 'An object title' } },
  { name: 'Not a title key' },
  { heading: 'Nor a heading key' },
  null,
  ['A nested array'],
];
const PARSED_SECTIONS = [
  { title: 'The days of creation', items: ['Light and darkness', 'Land and plants'] },
  { title: 'What creation shows about God' },
  { title: 'Caring for creation' },
];
// How a card lists them under its Summary: a section's items nest under it.
const CARD_SECTIONS = [
  { text: 'The days of creation', items: ['Light and darkness', 'Land and plants'] },
  'What creation shows about God',
  'Caring for creation',
];
// A `sections` value that is not a list holding a well-formed entry is omitted entirely.
const MALFORMED_SECTIONS = [
  'The days of creation; Caring for creation',
  { title: 'The days of creation', items: ['Light and darkness'] },
  [],
  ['A bare string is not a section', { name: 'Not a title key' }, { title: '  ' }, { title: ['An array title'] }, 7],
  42,
  true,
  null,
];
const DROPPED = /\[object Object\]|A bare string|An array title|An object title|Not a title key|Nor a heading key|A nested array|Sky and sea|Stewardship at home/;

const SA = 'Explains the attributes of God that creation shows, such as His power, wisdom and care.';
const phase1SectionsReply = tagged('aura_phase1_domains', {
  domains: [{
    id: 'dom-1',
    title: STRAND,
    isExistingUnit: false,
    stats: { aligned: 1, missing: MALFORMED_SECTIONS.length, outOfScope: 1, chaptersCount: 0, topicsCount: 3, headersCount: 2, segmentsCount: 0, warningsCount: 0 },
    summary: ['One textbook section falls outside the syllabus.'],
    alignedScope: [{ title: 'The Attributes of God', action: 'aligned', description: 'Required by the Syllabus and covered in the Textbook.', summary: SA, sections: RAW_SECTIONS, reason: 'Matched in Syllabus and Textbook [id: f1:12].', path: [STRAND, 'Aligned Scope'], coordinates: ['f1:12'] }],
    missingScope: MALFORMED_SECTIONS.map((sections, index) => ({ title: `Syllabus gap ${index + 1}`, action: 'synthesize', summary: 'Covers a syllabus requirement the textbook lacks.', sections, reason: 'Required by Syllabus; absent from Textbook.', path: [STRAND, 'Missing Scope'] })),
    outOfScope: [{ title: "Taking Care of God's Creation", action: 'skip', description: 'Present in the Textbook but not required by the Syllabus.', summary: S1, reason: 'Excluded from the Syllabus.', path: [STRAND], coordinates: ['f1:30'] }],
    warnings: [],
  }],
});
const phase2ASectionsReply = tagged('aura_phase2a_subdomains', {
  domainId: 'dom-1',
  domainTitle: STRAND,
  summary: ['The strand forms two sections.'],
  subdomains: [
    {
      id: 'subdomain-1',
      title: 'God the Creator',
      rationale: 'Creation and the attributes it reveals belong together.',
      summary: S2A,
      sections: RAW_SECTIONS,
      alignedItems: [{ title: 'The Creation Story', action: 'aligned', description: 'Core scope.', reason: 'Matched [id: f1:12].', path: ['Section 1', 'Aligned'], coordinates: ['f1:12'] }],
      missingItems: [],
      estimatedTopics: ['The Creation Story', 'God Reveals Himself'],
    },
    {
      id: 'subdomain-2',
      title: 'Caring for Creation',
      rationale: 'Stewardship follows from creation.',
      summary: S1,
      sections: { title: 'Caring for creation', items: ['Stewardship'] },
      alignedItems: [{ title: 'Stewardship', action: 'aligned', description: 'Core scope.', reason: 'Matched [id: f1:30].', path: ['Section 2', 'Aligned'], coordinates: ['f1:30'] }],
      missingItems: [],
      estimatedTopics: ['Looking After Creation'],
    },
  ],
});
const phase2BSectionsReply = tagged('aura_phase2b_structure', {
  unitId: 'unit-1',
  unitTitle: STRAND,
  isExistingUnit: false,
  summary: ['Two chapters.'],
  chapters: [
    { id: 'chapter-1', chapter: 'God the Creator', sourceSubdomainId: 'subdomain-1', rationale: 'Opens the unit.', summary: S2B, sections: RAW_SECTIONS, coordinates: ['f1:12'], integratedGaps: ['Prayer as Communication [synthesize]'] },
    { id: 'chapter-2', chapter: 'Caring for Creation', sourceSubdomainId: 'subdomain-2', rationale: 'Closes the unit.', summary: S1, sections: 'Caring for creation', coordinates: ['f1:30'], integratedGaps: [] },
  ],
});
const phase3SectionsReply = tagged('aura_phase3_chapter_contents', {
  unitId: 'unit-1',
  unitTitle: STRAND,
  isExistingUnit: false,
  summary: ['Two chapters authored.'],
  chapters: [
    { ...PHASE3_CHAPTER, sections: RAW_SECTIONS },
    { ...PHASE3_CHAPTER, id: 'chapter-2', chapter: 'Caring for Creation', sections: [] },
  ],
});
const parsedSectionReports = () => ({
  phase1: parseOutlinePhase1Domains(phase1SectionsReply)[0],
  phase2A: parseOutlinePhase2ASubdomains(phase2ASectionsReply),
  phase2B: parseOutlinePhase2BStructure(phase2BSectionsReply),
  phase3: parseOutlinePhase3ChapterContents(phase3SectionsReply),
});

const render = props => renderToStaticMarkup(createElement(EngineReviewView, { view: 'report', ...props }));
// The report-level Summary is an <h3>; each card's Summary is an <h4>.
const cardSummaryCount = html => html.split('>Summary</h4>').length - 1;
const cardSectionsCount = html => html.split('>Sections</h4>').length - 1;

test('outline parsers keep each card summary separate from its description', () => {
  const [domain] = parseOutlinePhase1Domains(phase1Reply);
  const [outOfScope] = domain.outOfScope;
  assert.equal(outOfScope.summary, S1);
  assert.equal(outOfScope.description, 'Present in the Textbook but not explicitly required by the Uploaded Official Syllabus indicators.');
  const [missing] = domain.missingScope;
  assert.equal(missing.summary, 'Explains prayer as talking with God. Topics include forms of prayer and when to pray.');
  assert.equal(missing.description, 'Prayer as Communication', 'a summary never stands in for a missing description');
  assert.equal(domain.alignedScope[0].summary, undefined);

  assert.equal(parseOutlinePhase2ASubdomains(phase2AReply).subdomains[0].summary, S2A);
  assert.equal(parseOutlinePhase2BStructure(phase2BReply).chapters[0].summary, S2B);
  assert.equal(parseOutlinePhase3ChapterContents(phase3Reply).chapters[0].summary, S3);
});

test('outline phase report cards show the AI summary in place of the affected location', () => {
  const [domain] = parseOutlinePhase1Domains(phase1Reply);
  const phase1 = phase1DomainReview(domain, labels);
  const card = phase1.review.report.changes.find(change => change.title === "Taking Care of God's Creation");
  assert.equal(card.summary, S1);
  assert.deepEqual(card.path, [STRAND], 'the path is kept for the report data');

  const html = render(phase1);
  assert.doesNotMatch(html, /Affected location/);
  assert.ok(html.includes(S1));
  assert.match(html, /Present in the Textbook but not explicitly required by the Uploaded Official Syllabus indicators\./);
  assert.match(html, /One textbook section falls outside the syllabus\./, 'the report-level summary is unchanged');
  // The aligned card came back without a summary, so it gets no Summary block rather than an invented one.
  assert.equal(phase1.review.report.changes.length, 3);
  assert.equal(phase1.review.report.changes.filter(change => change.summary).length, 2);
  assert.equal(cardSummaryCount(html), 2);
  assert.doesNotMatch(html, /No summary provided/);
  // No card came back with sections, so none lists them.
  assert.equal(cardSectionsCount(html), 0);
  assert.ok(phase1.review.report.changes.every(change => !('summarySections' in change)));

  const later = [
    [phase2AReview(parseOutlinePhase2ASubdomains(phase2AReply), labels), S2A],
    [phase2BReview(parseOutlinePhase2BStructure(phase2BReply), labels), S2B],
    [phase3Review(parseOutlinePhase3ChapterContents(phase3Reply), labels), S3],
  ];
  for (const [phaseReview, summary] of later) {
    assert.equal(phaseReview.review.report.changes[0].summary, summary);
    const phaseHtml = render(phaseReview);
    assert.doesNotMatch(phaseHtml, /Affected location/);
    assert.equal(cardSummaryCount(phaseHtml), phaseReview.review.report.changes.length);
    assert.ok(phaseHtml.includes(summary));
    assert.equal(cardSectionsCount(phaseHtml), 0);
  }
});

test('outline parsers keep only well-formed card sections, trimmed and never stringified', () => {
  const { phase1, phase2A, phase2B, phase3 } = parsedSectionReports();
  assert.deepEqual(phase1.alignedScope[0].sections, PARSED_SECTIONS);
  assert.deepEqual(phase2A.subdomains[0].sections, PARSED_SECTIONS);
  assert.deepEqual(phase2B.chapters[0].sections, PARSED_SECTIONS);
  assert.deepEqual(phase3.chapters[0].sections, PARSED_SECTIONS);

  // Not a list, empty, or holding no well-formed entry: the field is omitted rather than coerced.
  assert.equal(phase1.missingScope.length, MALFORMED_SECTIONS.length);
  for (const entry of [...phase1.missingScope, ...phase1.outOfScope, phase2A.subdomains[1], phase2B.chapters[1], phase3.chapters[1]]) {
    assert.equal('sections' in entry, false, `${entry.title ?? entry.chapter} has no sections`);
  }
  for (const parsed of [phase1, phase2A, phase2B, phase3]) assert.doesNotMatch(JSON.stringify(parsed), DROPPED);

  // Summaries, deterministic lists and structural ids are unchanged.
  assert.equal(phase1.alignedScope[0].summary, SA);
  assert.deepEqual(phase2A.subdomains.map(subdomain => subdomain.id), ['subdomain-1', 'subdomain-2']);
  assert.deepEqual(phase2A.subdomains[0].estimatedTopics, ['The Creation Story', 'God Reveals Himself']);
  assert.equal(phase2B.chapters[0].sourceSubdomainId, 'subdomain-1');
  assert.deepEqual(phase3.chapters[0].topics.map(topic => topic.title), ['The Days of Creation']);
});

test('outline phase report cards list the AI sections under the Summary as Sections', () => {
  const { phase1, phase2A, phase2B, phase3 } = parsedSectionReports();
  const reviews = [
    ['Phase 1', phase1DomainReview(phase1, labels), 'The Attributes of God', ['Reason', 'Sources']],
    ['Phase 2A', phase2AReview(phase2A, labels), 'God the Creator', ['Size at a glance', 'Planned topics (provisional)']],
    ['Phase 2B', phase2BReview(phase2B, labels), 'God the Creator', ['Integrated gaps', 'Sources']],
    ['Phase 3', phase3Review(phase3, labels), 'God the Creator', ['Objectives', 'Prerequisites', 'Topics']],
  ];
  for (const [phase, phaseReview, title, lists] of reviews) {
    const { changes } = phaseReview.review.report;
    const card = changes.find(change => change.title === title);
    assert.deepEqual(card.summarySections, CARD_SECTIONS, `${phase} card sections`);
    assert.equal(changes.filter(change => 'summarySections' in change).length, 1, `${phase}: only the card with valid sections lists them`);
    // The report's own labelled lists are kept, and the AI sections stay out of them.
    for (const label of lists.filter(label => label !== 'Reason')) {
      assert.ok(card.sections.some(section => section.label === label), `${phase} keeps its ${label} list`);
    }
    assert.ok(card.sections.every(section => section.label !== 'Sections'), `${phase} deterministic lists`);

    const html = render(phaseReview);
    assert.doesNotMatch(html, /Affected location/);
    assert.doesNotMatch(html, DROPPED);
    assert.equal(cardSectionsCount(html), 1, `${phase} shows one Sections block`);
    const article = html.split('<article').find(part => part.includes(`>${title}</h4>`));
    // Reason and the report's own lists, then the card's Summary, then its Sections.
    const order = [...lists, 'Summary', 'Sections'].map(label => article.indexOf(`>${label}</h4>`));
    assert.ok(order.every((position, index) => position > -1 && (index === 0 || position > order[index - 1])), `${phase} order: ${order}`);
    assert.ok(article.includes('<li>The days of creation<ul'), `${phase} nests items under their section`);
    assert.ok(article.includes('<li>Light and darkness</li><li>Land and plants</li>'));
    assert.ok(article.includes('<li>What creation shows about God</li><li>Caring for creation</li>'));
  }
});

test('cards drop malformed sections from restored reports and never show an empty Sections block', () => {
  // Saved reports are restored as-is, without passing through the parser.
  const restored = phase2BReview({
    unitId: 'unit-1',
    unitTitle: STRAND,
    isExistingUnit: false,
    summary: ['Restored structure.'],
    chapters: [
      { id: 'chapter-1', chapter: 'Sections only', rationale: 'No summary came back.', sections: [{ title: ' The days of creation ' }] },
      { id: 'chapter-2', chapter: 'Mixed', rationale: 'Some entries are malformed.', summary: S2B, sections: [{ title: { text: 'An object title' } }, 'A bare string is not a section', { title: '  ' }, { title: ' Valid ', items: [{ text: 'Sky and sea' }, ' Light and darkness ', 3, ''] }] },
      { id: 'chapter-3', chapter: 'Not a list', rationale: 'Malformed.', summary: S2B, sections: { title: 'Caring for creation' } },
      { id: 'chapter-4', chapter: 'Nothing valid', rationale: 'Malformed.', summary: S2B, sections: [null, 5, ['A nested array']] },
    ],
  }, labels);
  const [sectionsOnly, mixed, notAList, nothingValid] = restored.review.report.changes;
  assert.deepEqual(sectionsOnly.summarySections, ['The days of creation']);
  assert.deepEqual(mixed.summarySections, [{ text: 'Valid', items: ['Light and darkness'] }]);
  assert.equal('summarySections' in notAList, false);
  assert.equal('summarySections' in nothingValid, false);

  const html = render(restored);
  assert.doesNotMatch(html, DROPPED);
  assert.equal(cardSectionsCount(html), 2);
  // Without a Summary, the Sections still show on their own.
  const first = html.split('<article')[1];
  assert.equal(first.includes('>Summary</h4>'), false);
  assert.ok(first.includes('>Sections</h4>'));
});

test('other reviews, including outline edit proposals, keep the affected location', () => {
  const resource = createDemoReview();
  const html = render({ review: resource });
  assert.match(html, /Affected location/);
  assert.equal(cardSummaryCount(html), 0);
  assert.equal(cardSectionsCount(html), 0);

  // An outline edit proposal changes the outline at a real location, so it is not a phase report.
  const outlineProposal = render({ review: { ...resource, stage: 'Outline' } });
  assert.match(outlineProposal, /Affected location/);
  assert.equal(cardSummaryCount(outlineProposal), 0);
  assert.equal(cardSectionsCount(outlineProposal), 0);
});

test('every outline phase schema asks the AI for a per-card summary and sections', () => {
  const status = (flags = {}) => ({
    hasUploadedSyllabus: true,
    uploadedSyllabusNames: ['Syllabus.pdf'],
    markedDocCount: 1,
    markedDocNames: ['Textbook.pdf'],
    sourceDocCount: 0,
    sourceDocNames: [],
    sourceDocApproved: false,
    hasExistingOutline: false,
    ...flags,
  });
  const schema = (flags, tag) => {
    const prompt = buildOutlineAnalysisPrompt({ outlineSourceStatus: status(flags) });
    const block = prompt.match(new RegExp(`^\\s*<${tag}>\\n([\\s\\S]*?)^\\s*</${tag}>`, 'm'));
    assert.ok(block, `${tag} schema is present`);
    assert.match(prompt, /Card `summary`: the report shows it as the card's Summary/);
    assert.match(prompt, /Card `sections`: list 2 to 5 source-supported thematic sections/);
    assert.match(prompt, /with optional items and plain-string values/);
    assert.match(prompt, /identify the missing evidence and request it instead of inventing filler/);
    assert.doesNotMatch(prompt, /omit `sections` when there is nothing to break down/);
    assert.doesNotMatch(prompt, /includedTopics/);
    return block[1];
  };
  const cardSummaries = block => block.match(/"summary": "/g)?.length ?? 0;
  const cardSections = block => block.match(/"sections": \[\{ "title": "/g)?.length ?? 0;

  const phase1 = {};
  const phase2 = { phase1Completed: true };
  const phase3 = { ...phase2, phase2Completed: true, phase2BCompleted: true };
  for (const [flags, tag, cards] of [
    [phase1, 'aura_phase1_domains', 3],
    [{ hasExistingOutline: true }, 'aura_phase1_domains', 3],
    [phase2, 'aura_phase2b_structure', 1],
    [phase3, 'aura_phase3_chapter_contents', 1],
  ]) {
    const block = schema(flags, tag);
    assert.equal(cardSummaries(block), cards, `${tag} summaries`);
    assert.equal(cardSections(block), cards, `${tag} asks for sections on every card`);
  }

  assert.match(schema(phase2, 'aura_phase2b_structure'), /"chapters": \[/);
  assert.match(schema(phase3, 'aura_phase3_chapter_contents'), /"topics": \[/);
});

test('Phase 2 presents its course structure as a suggestion the user decides on', () => {
  const prompt = buildOutlineAnalysisPrompt({
    outlineSourceStatus: {
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Textbook.pdf'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      hasExistingOutline: false,
      phase1Completed: true,
    },
  });
  const start = prompt.indexOf('ACTIVE PHASE 2 EXECUTION');
  const end = prompt.indexOf('while the user reviews and approves a Unit structure.', start);
  assert.ok(start > -1 && end > start, 'the Phase 2 directive is present');
  const phase2 = prompt.slice(start, end);
  assert.match(phase2, /Organize the approved Phase 1 Domain material/);
  assert.match(phase2, /<aura_phase2b_structure>/);
  assert.doesNotMatch(phase2, /locked as a Unit|from confirmed Section|Official Title/);

  const report = parsedSectionReports().phase2B;
  const review = phase2BReview(report, labels);
  assert.equal(review.analysis.approveDescription, `Confirm Unit "${report.unitTitle}" and its 2 chapters to proceed into Phase 3 (Chapter Pedagogical Contents). Nothing is written to the outline yet.`);
  assert.match(review.analysis.note, /^Phase 2 report\. Approve to lock in this Unit and its Chapters/);
  assert.ok(render(review).includes(review.analysis.note), 'the report shows the decision note');

  // Without the AI's own wording, the parser still frames the structure as a suggestion.
  const bare = parseOutlinePhase2BStructure(tagged('aura_phase2b_structure', { unitTitle: STRAND, chapters: [{ chapter: 'The days of creation', sourceSubdomainId: 'subdomain-1' }] }));
  assert.deepEqual(bare.summary, [`Course structure for Unit "${STRAND}": 1 Chapter(s) with mapped textbook headings and syllabus gap coverage.`]);
  assert.equal(bare.chapters[0].rationale, `Chapter 1 scope and textbook/syllabus alignment for Unit "${STRAND}".`);
  assert.equal(bare.chapters[0].sourceSubdomainId, 'subdomain-1');
});

test('Phase 4 report renders mapped topic headers and 5-part Teacher Guides in EngineReviewView report mode', () => {
  const phase4Reply = tagged('aura_phase4_mapping', {
    unitId: 'unit-1',
    unitTitle: STRAND,
    isExistingUnit: false,
    summary: ['Mapped 1 header across 1 topic with complete 5-part Teacher Guide.'],
    chapters: [
      {
        id: 'chapter-1',
        chapter: 'God the Creator',
        summary: 'Covers the creation story and God as Creator.',
        topics: [
          {
            id: 'topic-1-1',
            title: 'The Days of Creation',
            alignedObjectives: [1, 2],
            summary: 'Walks through the seven days of creation and what each reveals.',
            sections: [{ title: '1.1 Light, Sky and Land', items: ['Order of the first three days'] }],
            headers: [
              {
                id: 'f1:12',
                title: '1.1 Light, Sky and Land',
                sourceType: 'textbook',
                coordinates: ['f1:12'],
                content: 'In the beginning God created light, sky, sea and dry land in an orderly sequence.',
                commentParts: {
                  concept: 'Creation follows a purposeful order preparing habitats before inhabitants.',
                  analogy: 'Like building and furnishing a house before inviting the family to move in.',
                  examples: 'Day 1 light corresponds to Day 4 sun, moon and stars.',
                  trick: 'Pair Days 1-3 (realms) with Days 4-6 (rulers/inhabitants).',
                  walkthrough: '1. List each day. 2. Identify the realm formed. 3. Match with what fills it.'
                }
              }
            ]
          }
        ]
      }
    ]
  });

  const report = parseOutlinePhase4Mapping(phase4Reply);
  assert.ok(report);
  assert.equal(report.chapters[0].topics[0].summary, 'Walks through the seven days of creation and what each reveals.');
  const review = phase4Review(report, labels);
  const html = render(review);
  assert.match(html, /Topic 1\.1: The Days of Creation/);
  assert.match(html, /Walks through the seven days of creation and what each reveals\./);
  assert.match(html, /1\.1 Light, Sky and Land/);
  assert.match(html, /Creation follows a purposeful order preparing habitats before inhabitants\./);
  assert.match(html, /Planned Segments \(1 of 3 max\)/);
  assert.match(review.analysis.approveDescription, /Phase 5 \(Segmentation\)/);
  assert.equal(review.analysis.canApprove, true);

  const incompleteReview = phase4Review(
    {
      ...report,
      progress: { status: 'paused', completedTopics: 0, totalTopics: 1 },
    },
    labels,
  );
  assert.equal(incompleteReview.analysis.canApprove, false);

  // Verify Phase 4 sequential task checklist transitions (pending -> running -> completed -> paused)
  const p3Report = parsedSectionReports().phase3;
  const skeleton = createOutlinePhase4SkeletonReport(p3Report, null);
  assert.ok(Array.isArray(skeleton.progress?.tasks));
  assert.equal(skeleton.progress.tasks.length, 2);
  assert.equal(skeleton.progress.tasks[0].status, 'running');
  assert.equal(skeleton.progress.tasks[1].status, 'pending');
  assert.equal(skeleton.progress.activeTopicKey, '0:0');

  const targets = buildOutlinePhase4TopicTargets(p3Report);
  const afterStep1 = mergeOutlinePhase4TopicIntoReport(skeleton, targets[0], report, 'running', {
    targetTopicKeys: ['1:0'],
    activeTopicKey: '1:0',
  });
  assert.equal(afterStep1.progress?.status, 'running');
  assert.equal(afterStep1.progress?.tasks?.[0].status, 'completed');
  assert.equal(afterStep1.progress?.tasks?.[0].headersCount, 1);
  assert.equal(afterStep1.progress?.tasks?.[1].status, 'running');

  const merged = mergeOutlinePhase4TopicIntoReport(afterStep1, targets[1], report, 'completed');
  assert.equal(merged.progress?.status, 'completed');
  assert.equal(merged.progress?.tasks?.[0].status, 'completed');
  assert.equal(merged.progress?.tasks?.[1].status, 'completed');

  const pausedTasks = buildOutlinePhase4Tasks(skeleton.chapters, {
    pausedTopicKey: '0:0',
    pausedError: 'Timeout on Topic 1.1',
  });
  assert.equal(pausedTasks[0].status, 'paused');
  assert.equal(pausedTasks[0].error, 'Timeout on Topic 1.1');

  // Verify Phase 4 keeps 2 micro-objectives as 1 segment when mapped content is short enough to be taught together as one part
  const phase4ShortWithTwoMicroObjectives = parseOutlinePhase4Mapping(
    tagged('aura_phase4_mapping', {
      unitId: 'unit-1',
      unitTitle: STRAND,
      chapters: [
        {
          id: 'chapter-1',
          chapter: 'God the Creator',
          topics: [
            {
              id: 'topic-1-1',
              title: 'Meaning and Importance of Creation',
              plannedSegments: [
                { id: 'seg-1', title: 'Meaning of Creation', analysis: 'Defines what creation means.' },
                { id: 'seg-2', title: 'Importance of Creation', analysis: 'Explains why creation matters to humanity.' },
              ],
              headers: [
                {
                  id: 'f1:10',
                  title: '1.1 Meaning and Importance',
                  sourceType: 'textbook',
                  content:
                    'Creation refers to how God brought the universe and all living and non-living things into existence out of love and wisdom, giving human beings a purposeful home to steward.',
                  comment:
                    'Briefly explain what creation means and why it matters using everyday examples so students can understand.',
                },
              ],
            },
          ],
        },
      ],
    }),
  );
  assert.ok(phase4ShortWithTwoMicroObjectives);
  assert.equal(
    phase4ShortWithTwoMicroObjectives.chapters[0].topics[0].plannedSegments.length,
    1,
    '2 micro-objectives with short content are kept as 1 teachable segment instead of 2',
  );
  assert.equal(
    phase4ShortWithTwoMicroObjectives.chapters[0].topics[0].plannedSegments[0].title,
    'Meaning of Creation & Importance of Creation',
  );
  assert.match(
    phase4ShortWithTwoMicroObjectives.chapters[0].topics[0].plannedSegments[0].analysis,
    /Defines what creation means\. Explains why creation matters to humanity\./,
  );

  const phase4Prompt = buildOutlineAnalysisPrompt({
    outlineSourceStatus: {
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Textbook.pdf'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      hasExistingOutline: false,
      phase1Completed: true,
      phase2ACompleted: true,
      phase2BCompleted: true,
      phase3Completed: true,
    },
  });
  assert.match(phase4Prompt, /each segment is a standalone teachable part/i);
  assert.match(phase4Prompt, /keep it as 1 segment instead of 2/i);

  // Verify Phase 4 plannedSegments cap at max 3 when content length is substantial enough for 3 teachable parts, and feed directly into Phase 5 To-do list tasks
  const substantialThreePartContent = [
    'In the first stage of creation, God established the foundational realms of time, sky, and dry land. On the first day light was separated from darkness, establishing the rhythm of day and night across the cosmos. On the second day the expanse of the sky was formed to divide the upper waters from the waters below, creating an atmosphere capable of sustaining weather and life.',
    'In the second stage of creation, God gathered the waters under the sky into seas so that dry land appeared on the third day. The fertile earth brought forth seed-bearing plants, grasses, and fruit trees of every kind, preparing nourishment and shelter before any creature was formed to inhabit the land or breathe the air.',
    'In the third stage of creation, God filled each prepared realm with its corresponding rulers and living inhabitants across days four through six. The sun, moon, and stars governed the day and night, sea creatures and birds filled the waters and sky, and land animals and human beings were created to steward the earth in harmony.',
  ].join('\n\n');
  const phase4WithFourSegments = parseOutlinePhase4Mapping(
    tagged('aura_phase4_mapping', {
      unitId: 'unit-1',
      unitTitle: STRAND,
      chapters: [
        {
          id: 'chapter-1',
          chapter: 'God the Creator',
          topics: [
            {
              id: 'topic-1-1',
              title: 'The Days of Creation',
              plannedSegments: [
                { id: 'seg-1', title: 'Forming Light and Sky', analysis: 'Covers Days 1 and 2.' },
                { id: 'seg-2', title: 'Gathering Seas and Dry Land', analysis: 'Covers Day 3.' },
                { id: 'seg-3', title: 'Filling the Realms with Life', analysis: 'Covers Days 4 to 6.' },
                { id: 'seg-4', title: 'Should Be Dropped Beyond Max 3', analysis: 'Extra segment.' },
              ],
              headers: [
                {
                  id: 'f1:12',
                  title: '1.1 Light, Sky and Land',
                  sourceType: 'textbook',
                  content: substantialThreePartContent,
                  comment: 'Briefly explain how the realms were formed first and then filled.',
                },
              ],
            },
          ],
        },
      ],
    }),
  );
  assert.ok(phase4WithFourSegments);
  assert.equal(phase4WithFourSegments.chapters[0].topics[0].plannedSegments.length, 3);

  const p5Targets = buildOutlinePhase5TopicTargets(phase4WithFourSegments);
  assert.equal(p5Targets.length, 3);
  assert.equal(p5Targets[0].segmentTitle, 'Forming Light and Sky');
  assert.equal(p5Targets[1].segmentTitle, 'Gathering Seas and Dry Land');
  assert.equal(p5Targets[2].segmentTitle, 'Filling the Realms with Life');

  const p5Skeleton = createOutlinePhase5SkeletonReport(phase4WithFourSegments, null);
  assert.equal(p5Skeleton.progress.tasks.length, 3);
  assert.equal(p5Skeleton.progress.tasks[0].segmentTitle, 'Forming Light and Sky');
  assert.equal(p5Skeleton.progress.tasks[0].status, 'running');
  assert.equal(p5Skeleton.progress.tasks[1].segmentTitle, 'Gathering Seas and Dry Land');
  assert.equal(p5Skeleton.progress.tasks[1].status, 'pending');

  const seg1Incoming = parseOutlinePhase5Segmentation(
    tagged('aura_phase5_segmentation', {
      unitId: 'unit-1',
      unitTitle: STRAND,
      chapters: [
        {
          id: 'chapter-1',
          chapter: 'God the Creator',
          topics: [
            {
              id: 'topic-1-1',
              title: 'The Days of Creation',
              segments: [
                {
                  id: 'seg-1',
                  title: 'Forming Light and Sky',
                  content: 'God created light on the first day and separated the sky on the second day.',
                  comment: 'Briefly explain how light and sky form the first two realms.',
                },
              ],
            },
          ],
        },
      ],
    }),
  );
  assert.ok(seg1Incoming);
  const p5AfterSeg1 = mergeOutlinePhase5TopicIntoReport(p5Skeleton, p5Targets[0], seg1Incoming, 'running', {
    targetTopicKeys: ['0:0:1', '0:0:2'],
    activeTopicKey: '0:0:1',
  });
  assert.equal(p5AfterSeg1.progress.completedTopics, 1);
  assert.equal(p5AfterSeg1.progress.tasks[0].status, 'completed');
  assert.equal(p5AfterSeg1.progress.tasks[1].status, 'running');
  assert.equal(p5AfterSeg1.progress.tasks[2].status, 'pending');

  const focusedSegReview = phase5Review(p5AfterSeg1, labels, '0:0:0');
  const focusedSegHtml = render(focusedSegReview);
  assert.match(focusedSegHtml, /Segment 1\.1\.1: Forming Light and Sky/);
  assert.match(focusedSegHtml, /Topic 1\.1: The Days of Creation/);
  assert.match(focusedSegHtml, /God created light on the first day/);
});

test('Outline task retries resolve exact identities, stay locked, and only complete finished phases', () => {
  const phase4Targets = [
    {
      chapterIndex: 0,
      topicIndex: 0,
      chapterId: 'chapter-a',
      chapterTitle: 'Chapter A',
      topicId: 'topic-a',
      topicTitle: 'Topic A',
      sourceType: 'textbook',
    },
    {
      chapterIndex: 0,
      topicIndex: 1,
      chapterId: 'chapter-a',
      chapterTitle: 'Chapter A',
      topicId: 'topic-b',
      topicTitle: 'Topic B',
      sourceType: 'textbook',
    },
  ];
  assert.equal(
    resolveOutlinePhase4RetryTarget(phase4Targets, {
      chapterId: 'chapter-a',
      topicId: 'topic-b',
      taskKey: '99:99',
    }),
    phase4Targets[1],
    'stable identity wins even when a persisted positional key is stale',
  );
  assert.equal(
    resolveOutlinePhase4RetryTarget(phase4Targets, { taskKey: '99:99' }),
    null,
    'a stale legacy key fails closed',
  );
  assert.equal(
    resolveOutlinePhase4RetryTarget([...phase4Targets, { ...phase4Targets[1] }], {
      chapterId: 'chapter-a',
      topicId: 'topic-b',
    }),
    null,
    'an ambiguous stable identity fails closed',
  );

  const phase5Targets = [
    {
      chapterIndex: 0,
      topicIndex: 0,
      segmentIndex: 0,
      chapterId: 'chapter-a',
      chapterTitle: 'Chapter A',
      topicId: 'topic-a',
      topicTitle: 'Topic A',
      segmentId: 'segment-a',
      segmentTitle: 'Segment A',
      headers: [],
    },
    {
      chapterIndex: 0,
      topicIndex: 0,
      segmentIndex: 1,
      chapterId: 'chapter-a',
      chapterTitle: 'Chapter A',
      topicId: 'topic-a',
      topicTitle: 'Topic A',
      segmentId: 'segment-b',
      segmentTitle: 'Segment B',
      headers: [],
    },
  ];
  assert.equal(
    resolveOutlinePhase5RetryTarget(phase5Targets, {
      chapterId: 'chapter-a',
      topicId: 'topic-a',
      segmentId: 'segment-b',
      taskKey: '99:99:99',
    }),
    phase5Targets[1],
  );
  assert.equal(resolveOutlinePhase5RetryTarget(phase5Targets, { taskKey: '99:99:99' }), null);
  assert.equal(
    resolveOutlinePhase5RetryTarget([...phase5Targets, { ...phase5Targets[1] }], {
      chapterId: 'chapter-a',
      topicId: 'topic-a',
      segmentId: 'segment-b',
    }),
    null,
  );

  const lock = { current: null };
  assert.equal(acquireOutlineTaskRetryLock(lock, 'phase4:topic-b'), true);
  assert.equal(acquireOutlineTaskRetryLock(lock, 'phase4:topic-b'), false, 'duplicate click is rejected synchronously');
  assert.equal(acquireOutlineTaskRetryLock(lock, 'phase5:segment-b'), false, 'other task retries are also blocked');
  releaseOutlineTaskRetryLock(lock, 'not-the-owner');
  assert.equal(lock.current, 'phase4:topic-b');
  releaseOutlineTaskRetryLock(lock, 'phase4:topic-b');
  assert.equal(lock.current, null);

  const completeHeader = {
    id: 'header-a',
    title: 'Header A',
    sourceType: 'textbook',
    content: 'Mapped content.',
    comment: 'Instructional comment.',
  };
  const phase4Base = {
    unitId: 'unit-a',
    unitTitle: 'Unit A',
    summary: [],
    chapters: [{
      id: 'chapter-a',
      chapter: 'Chapter A',
      topics: [
        { id: 'topic-a', title: 'Topic A', headers: [completeHeader] },
        { id: 'topic-b', title: 'Topic B', headers: [] },
      ],
    }],
  };
  const phase4Incoming = {
    unitId: 'unit-a',
    unitTitle: 'Unit A',
    summary: [],
    chapters: [{
      id: 'chapter-a',
      chapter: 'Chapter A',
      topics: [{ id: 'topic-b', title: 'Topic B', headers: [completeHeader] }],
    }],
  };
  const phase4Partial = mergeOutlinePhase4TopicIntoReport(
    { ...phase4Base, chapters: [{ ...phase4Base.chapters[0], topics: phase4Base.chapters[0].topics.map((topic, index) => index === 0 ? { ...topic, headers: [] } : topic) }] },
    phase4Targets[1],
    phase4Incoming,
    'completed',
  );
  assert.equal(phase4Partial.progress.status, 'paused', 'unfinished Phase 4 work remains explicitly resumable');
  const phase4Paused = mergeOutlinePhase4TopicIntoReport(phase4Base, phase4Targets[1], phase4Incoming, 'paused');
  assert.equal(phase4Paused.progress.status, 'paused');
  const phase4Complete = mergeOutlinePhase4TopicIntoReport(phase4Base, phase4Targets[1], phase4Incoming, 'completed');
  assert.equal(phase4Complete.progress.status, 'completed', 'the successful final Phase 4 task completes the phase');

  const completeSegment = {
    id: 'segment-a',
    title: 'Segment A',
    content: 'Extracted content.',
    comment: 'Instructional comment.',
    hasScreenAndScript: true,
  };
  const phase5Base = {
    unitId: 'unit-a',
    unitTitle: 'Unit A',
    summary: [],
    chapters: [{
      id: 'chapter-a',
      chapter: 'Chapter A',
      topics: [{
        id: 'topic-a',
        title: 'Topic A',
        segments: [
          completeSegment,
          { id: 'segment-b', title: 'Segment B', content: '', comment: '', hasScreenAndScript: false },
        ],
      }],
    }],
  };
  const phase5Incoming = {
    unitId: 'unit-a',
    unitTitle: 'Unit A',
    summary: [],
    chapters: [{
      id: 'chapter-a',
      chapter: 'Chapter A',
      topics: [{
        id: 'topic-a',
        title: 'Topic A',
        segments: [{ ...completeSegment, id: 'segment-b', title: 'Segment B' }],
      }],
    }],
  };
  const phase5PartialBase = {
    ...phase5Base,
    chapters: [{
      ...phase5Base.chapters[0],
      topics: [{
        ...phase5Base.chapters[0].topics[0],
        segments: phase5Base.chapters[0].topics[0].segments.map(segment => ({ ...segment, content: '', comment: '', hasScreenAndScript: false })),
      }],
    }],
  };
  const phase5Partial = mergeOutlinePhase5TopicIntoReport(phase5PartialBase, phase5Targets[1], phase5Incoming, 'completed');
  assert.equal(phase5Partial.progress.status, 'paused', 'unfinished Phase 5 work remains explicitly resumable');
  const phase5Paused = mergeOutlinePhase5TopicIntoReport(phase5Base, phase5Targets[1], phase5Incoming, 'paused');
  assert.equal(phase5Paused.progress.status, 'paused');
  const phase5Complete = mergeOutlinePhase5TopicIntoReport(phase5Base, phase5Targets[1], phase5Incoming, 'completed');
  assert.equal(phase5Complete.progress.status, 'completed', 'the successful final Phase 5 task completes the phase');
});

test('Phase 6 compiles Outline JSON when Aura_Source.final_structure is null and Phase 2-5 unitTitle differs from Phase 1 domainTitle', async () => {
  const targetId = '00000000-0000-4000-8000-000000000001';
  const revision = '0123456789abcdef0123456789abcdef';

  // Simulate aura_review_read returning value: null for a subject whose final_structure has not been saved yet
  const persistence = createEngineReviewPersistence({
    rpc: async (name) => {
      assert.equal(name, 'aura_review_read');
      return { data: { targetId, revision, value: null }, error: null };
    },
  });

  const baseline = await persistence.read(targetId, 'Outline');
  assert.deepEqual(baseline.value, []);

  // Simulate Phase 1 using an information-organization domain title while Phase 2-5 use a Unit title with no shared tokens
  const history = [
    {
      role: 'assistant',
      text: 'Phase 1 ready',
      phase1Domains: parseOutlinePhase1Domains(
        tagged('aura_phase1_domains', {
          domains: [
            {
              id: 'dom-1',
              title: 'Domain 1: Foundational Scope Audit',
              alignedScope: [{ title: 'Creation Account', description: 'Aligned' }],
              missingScope: [],
              outOfScope: [],
            },
          ],
        }),
      ),
    },
    {
      role: 'assistant',
      text: 'Phase 2 ready',
      phase2bReport: parseOutlinePhase2BStructure(
        tagged('aura_phase2b_structure', {
          unitId: 'unit-1',
          unitTitle: 'Unit 1: Origins of the Cosmos',
          chapters: [{ id: 'ch-1', chapter: 'Light and Sky', rationale: 'First chapter' }],
        }),
      ),
    },
    {
      role: 'assistant',
      text: 'Phase 3 ready',
      phase3Report: parseOutlinePhase3ChapterContents(
        tagged('aura_phase3_chapter_contents', {
          unitId: 'unit-1',
          unitTitle: 'Unit 1: Origins of the Cosmos',
          chapters: [
            {
              id: 'ch-1',
              chapter: 'Light and Sky',
              description: 'Students explore the formation of light and sky and their conceptual significance.',
              objectives: [
                'Identify the core realms formed in the opening stages.',
                'Explain how light and sky establish order.',
                'Analyze the relationship between each realm and its inhabitants in the lab.',
                'Evaluate the overarching conceptual structure of the account.',
              ],
              prerequisites: [
                'I know basic terms for day, night, and sky.',
                'I know how sequential accounts are organized.',
                'I know the difference between living and non-living things.',
              ],
              topics: [{ id: 'tp-1', title: 'The First Two Days', sourceType: 'textbook' }],
            },
          ],
        }),
      ),
    },
    {
      role: 'assistant',
      text: 'Phase 4 ready',
      phase4Report: parseOutlinePhase4Mapping(
        tagged('aura_phase4_mapping', {
          unitId: 'unit-1',
          unitTitle: 'Unit 1: Origins of the Cosmos',
          chapters: [
            {
              id: 'ch-1',
              chapter: 'Light and Sky',
              topics: [
                {
                  id: 'tp-1',
                  title: 'The First Two Days',
                  headers: [
                    {
                      id: 'h-1',
                      title: '1.1 Light and Sky',
                      sourceType: 'textbook',
                      coordinates: ['file-1:1'],
                      content: 'Light was separated from darkness on day one, and the sky was formed on day two.',
                      comment: 'Introduce the separation of light and sky as the foundation for the later days.',
                    },
                  ],
                },
              ],
            },
          ],
        }),
      ),
    },
    {
      role: 'assistant',
      text: 'Phase 5 ready',
      phase5Report: parseOutlinePhase5Segmentation(
        tagged('aura_phase5_segmentation', {
          unitId: 'unit-1',
          unitTitle: 'Unit 1: Origins of the Cosmos',
          chapters: [
            {
              id: 'ch-1',
              chapter: 'Light and Sky',
              topics: [
                {
                  id: 'tp-1',
                  title: 'The First Two Days',
                  segments: [
                    {
                      id: 'seg-1',
                      title: 'Day One: Light and Darkness',
                      content: 'Light was separated from darkness on day one.',
                      comment: 'Guide learners through the first day of creation.',
                    },
                  ],
                },
              ],
            },
          ],
        }),
      ),
    },
  ];

  const extracted = extractFocusedDomainPhaseReports(history, 'Domain 1: Foundational Scope Audit');
  assert.ok(extracted.phase3Report, 'extracts Phase 3 report despite mismatched Phase 1 domainTitle');
  assert.ok(extracted.phase4Report, 'extracts Phase 4 report despite mismatched Phase 1 domainTitle');
  assert.ok(extracted.phase5Report, 'extracts Phase 5 report despite mismatched Phase 1 domainTitle');

  let receivedProposal = null;
  const requests = createEngineProposalRequests(persistence.read, (p) => {
    receivedProposal = p;
  });

  const proposal = await requests.run(
    {
      proposalId: 'prop-phase6-1',
      targetId,
      stage: 'Outline',
      chapter: 'Course Outline',
      context: {
        className: 'Class 4',
        subject: 'Religious and Moral Education',
        chapter: 'Course Outline',
        parts: [],
        segments: [],
      },
    },
    async (reqInput) => {
      const compiled = compileOutlinePhase6FromBundle(extracted, reqInput.baseline.value);
      assert.ok(compiled, 'compileOutlinePhase6FromBundle returns compiled output');
      return compiled;
    },
  );

  assert.ok(proposal);
  assert.ok(receivedProposal);
  assert.deepEqual(proposal.before, []);
  assert.equal(Array.isArray(proposal.after), true);
  assert.equal(proposal.after.length, 1);
  assert.equal(proposal.after[0].unit, 'Unit 1: Origins of the Cosmos');
  assert.equal(proposal.after[0].chapters[0].topics[0].segments[0].title, 'Day One: Light and Darkness');
});

test('Phase 3 enforces strict 2 to 5 topics per chapter rule in prompt, parser consolidation, and review warnings', () => {
  const phase3Prompt = buildOutlineAnalysisPrompt({
    outlineSourceStatus: {
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Textbook.pdf'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      hasExistingOutline: false,
      phase1Completed: true,
      phase2ACompleted: true,
      phase2BCompleted: true,
      phase3Completed: false,
    },
  });
  assert.match(phase3Prompt, /Strict Topic Count Rule \(Minimum 2, Maximum 5 Topics per Chapter ONLY\)/);
  assert.match(phase3Prompt, /at least 2 Topics and at most 5 Topics strictly/);

  const parsedSixTopics = parseOutlinePhase3ChapterContents(
    tagged('aura_phase3_chapter_contents', {
      unitId: 'unit-1',
      unitTitle: STRAND,
      chapters: [
        {
          id: 'chapter-1',
          chapter: 'God the Creator',
          description: 'Learners understand creation as the work of God.',
          objectives: [
            'Students will be able to identify.',
            'Students will be able to explain.',
            'Students will be able to compare.',
            'Students will be able to evaluate.',
          ],
          prerequisites: ['I know that plants and animals are living things.'],
          topics: [
            { id: 't-1', title: 'Light and Sky', sourceType: 'textbook', coordinates: ['f1:1'], alignedObjectives: [1] },
            { id: 't-2', title: 'Seas and Land', sourceType: 'textbook', coordinates: ['f1:2'], alignedObjectives: [1, 2] },
            { id: 't-3', title: 'Plants and Trees', sourceType: 'textbook', coordinates: ['f1:3'], alignedObjectives: [2] },
            { id: 't-4', title: 'Sun, Moon and Stars', sourceType: 'textbook', coordinates: ['f1:4'], alignedObjectives: [3] },
            { id: 't-5', title: 'Sea Creatures and Birds', sourceType: 'textbook', coordinates: ['f1:5'], alignedObjectives: [3] },
            { id: 't-6', title: 'Land Animals and Humanity', sourceType: 'textbook', coordinates: ['f1:6'], alignedObjectives: [4] },
          ],
        },
      ],
    }),
  );
  assert.ok(parsedSixTopics);
  assert.equal(parsedSixTopics.chapters[0].topics.length, 5, 'consolidates 6 topics down to max 5');
  assert.equal(parsedSixTopics.chapters[0].topics[4].title, 'Sea Creatures and Birds & Land Animals and Humanity');
  assert.deepEqual(parsedSixTopics.chapters[0].topics[4].coordinates, ['f1:5', 'f1:6']);
  assert.deepEqual(parsedSixTopics.chapters[0].topics[4].alignedObjectives, [3, 4]);
  assert.equal(parsedSixTopics.chapters[0].uncoveredObjectives, undefined);

  const validReview = phase3Review(parsedSixTopics, labels);
  assert.deepEqual(validReview.review.report.warnings, []);
  const renderedObjectives = validReview.review.report.changes[0].sections.find(s => s.label === 'Objectives')?.items ?? [];
  assert.deepEqual(renderedObjectives, [
    'You will be able to identify.',
    'You will be able to explain.',
    'You will be able to compare.',
    'You will be able to evaluate.',
  ]);

  // Also verify Bloom-prefixed / "Students will be able to..." / trailing "(Remember)" strings normalize cleanly
  const bloomPrefixedPhase3 = parseOutlinePhase3ChapterContents(
    tagged('aura_phase3_chapter_contents', {
      unitId: 'unit-1',
      unitTitle: STRAND,
      chapters: [
        {
          id: 'chapter-1',
          chapter: 'God the Creator',
          description: 'Learners understand creation as the work of God.',
          objectives: [
            '1 · Remember / Identify: Students will be able to identify God as the Creator of all things (Remember).',
            '2 · Understand / Explain: Students will be able to explain how God is the originator of human beings, animals, plants, and natural elements (Understand).',
            '3 · Apply / Analyze: Students will be able to categorize various elements of the world as God\'s creations (Apply).',
            '4 · Evaluate / Predict: Students will be able to reflect on the importance of God\'s role as the Creator and sustainer of life (Analyze/Evaluate).',
          ],
          prerequisites: ['I know that plants and animals are living things.'],
          topics: [
            { id: 't-1', title: 'Light and Sky', sourceType: 'textbook', coordinates: ['f1:1'], alignedObjectives: [1, 2] },
            { id: 't-2', title: 'Land Animals and Humanity', sourceType: 'textbook', coordinates: ['f1:2'], alignedObjectives: [3, 4] },
          ],
        },
      ],
    }),
  );
  const bloomCleanedReview = phase3Review(bloomPrefixedPhase3, labels);
  assert.deepEqual(
    bloomCleanedReview.review.report.changes[0].sections.find(s => s.label === 'Objectives')?.items,
    [
      'You will be able to identify God as the Creator of all things.',
      'You will be able to explain how God is the originator of human beings, animals, plants, and natural elements.',
      'You will be able to categorize various elements of the world as God\'s creations.',
      'You will be able to reflect on the importance of God\'s role as the Creator and sustainer of life.',
    ],
  );

  const oneTopicReview = phase3Review(parseOutlinePhase3ChapterContents(phase3Reply), labels);
  assert.ok(
    oneTopicReview.review.report.warnings.some(w => /strictly 2 to 5 topics per chapter/i.test(w)),
    'warns when a chapter has fewer than 2 topics',
  );
});

test('Phase 3 and Phase 5 support custom topic titles and custom/header segment title modes', () => {
  const phase3Prompt = buildOutlineAnalysisPrompt({
    outlineSourceStatus: {
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Textbook.pdf'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      hasExistingOutline: false,
      phase1Completed: true,
      phase2ACompleted: true,
      phase2BCompleted: true,
      phase3Completed: false,
      phase3OptionMode: 'custom',
    },
  });
  assert.match(phase3Prompt, /SELECTED PHASE 3 OPTION: custom/);
  assert.match(phase3Prompt, /Use the teacher’s supplied Topic titles/);

  const basePhase4 = parseOutlinePhase4Mapping(
    tagged('aura_phase4_mapping', {
      unitId: 'unit-1',
      unitTitle: STRAND,
      chapters: [
        {
          id: 'chapter-1',
          chapter: 'God the Creator',
          topics: [
            {
              id: 'topic-1-1',
              title: 'The Days of Creation',
              sections: [
                { title: 'Cosmic Realms of Days 1–3', items: ['Light, sky, and dry land'] },
                { title: 'Inhabitants of Days 4–6', items: ['Luminaries, creatures, and humanity'] },
              ],
              plannedSegments: [
                { id: 'seg-1', title: 'AI Planned Seg 1', analysis: 'AI analysis 1' },
                { id: 'seg-2', title: 'AI Planned Seg 2', analysis: 'AI analysis 2' },
              ],
              headers: [
                {
                  id: 'file1:10',
                  title: 'Light and Firmament',
                  content: 'Word '.repeat(120),
                  comment: 'Teach light and firmament.',
                },
                {
                  id: 'file1:11',
                  title: 'Dry Land and Seas',
                  content: 'Word '.repeat(120),
                  comment: 'Teach dry land and seas.',
                },
              ],
            },
          ],
        },
      ],
    }),
  );

  // Mode B: Use the Sections under the Topics as the Segment titles
  const sectionsModePhase4 = applyPhase5SegmentModeToPhase4Report(
    basePhase4,
    'Confirmed Content Mapping for Unit "Creation". Proceed to Phase 5: Segmentation and use the Sections under the Topics as the Segment titles.',
  );
  assert.deepEqual(
    sectionsModePhase4.chapters[0].topics[0].plannedSegments.map(s => s.title),
    ['Cosmic Realms of Days 1–3', 'Inhabitants of Days 4–6'],
  );

  // Mode C: Use mapped Source Headings as Segment titles
  const headersModePhase4 = applyPhase5SegmentModeToPhase4Report(
    basePhase4,
    'Confirmed Content Mapping for Unit "Creation". Proceed to Phase 5: Segmentation and use the mapped Source Headings under each Topic as the Segment titles.',
  );
  assert.deepEqual(
    headersModePhase4.chapters[0].topics[0].plannedSegments.map(s => s.title),
    ['Light and Firmament', 'Dry Land and Seas'],
  );

  // Mode C: User enters custom Segment titles (even with short mapped content < 95 words, userSpecified prevents auto-consolidation)
  const customModePhase4 = applyPhase5SegmentModeToPhase4Report(
    basePhase4,
    'Topic 1.1: Cosmic Light & Atmosphere; Continents, Oceans & Vegetation',
  );
  assert.deepEqual(
    customModePhase4.chapters[0].topics[0].plannedSegments.map(s => s.title),
    ['Cosmic Light & Atmosphere', 'Continents, Oceans & Vegetation'],
  );
  const phase5Targets = buildOutlinePhase5TopicTargets(customModePhase4);
  assert.equal(phase5Targets.length, 2);
  assert.deepEqual(
    phase5Targets.map(t => t.segmentTitle),
    ['Cosmic Light & Atmosphere', 'Continents, Oceans & Vegetation'],
  );

  // Confirming Phase 2B or Phase 4 keeps phase2BCompleted / phase4Completed true when user types custom Topic / Segment titles
  const phase2History = [
    {
      role: 'assistant',
      text: 'Phase 2 Course Structure',
      phase2bReport: parsedSectionReports().phase2B,
    },
    {
      role: 'assistant',
      text: 'Choose how to set Topic titles',
      phase3TopicsPromptForReport: parsedSectionReports().phase2B,
    },
  ];
  assert.equal(
    hasCompletedOutlinePhase2B(phase2History, true, {
      focusedDomainTitle: STRAND,
      latestUserPrompt: 'Chapter 1: Creation Story; Stewardship of Nature',
    }),
    true,
  );

  const phase4History = [
    {
      role: 'assistant',
      text: 'Phase 4 Mapping',
      phase4Report: basePhase4,
    },
    {
      role: 'assistant',
      text: 'Choose how to set Segment titles',
      phase5SegmentsPromptForReport: basePhase4,
    },
  ];
  assert.equal(
    hasCompletedOutlinePhase4(phase4History, true, {
      focusedDomainTitle: STRAND,
      latestUserPrompt: 'Topic 1.1: Cosmic Light & Atmosphere; Continents, Oceans & Vegetation',
    }),
    true,
  );
});

test('Multi-Unit and Multi-Domain progression: approving Unit 2 after Unit 1 completed Phase 6 enters Phase 3 for Unit 2 and compiles cleanly without JSON report mismatch', async () => {
  const domain1 = parseOutlinePhase1Domains(phase1Reply)[0];
  const multiUnitsReply = tagged('aura_phase2b_structure', {
    domainId: 'dom-1',
    domainTitle: STRAND,
    units: [
      {
        unitId: 'unit-1',
        unitTitle: 'Unit 1: The Attributes of God',
        chapters: [{ id: 'ch-1-1', chapter: 'Omnipotence and Omniscience', rationale: 'Core attributes.' }],
      },
      {
        unitId: 'unit-2',
        unitTitle: 'Unit 2: Stewardship of Creation',
        chapters: [{ id: 'ch-2-1', chapter: 'Caring for the Environment', rationale: 'Stewardship duties.' }],
      },
    ],
  });
  const phase2Units = parseOutlinePhase2Units(multiUnitsReply);
  assert.equal(phase2Units.length, 2);

  const unit1Phase3 = parseOutlinePhase3ChapterContents(
    tagged('aura_phase3_chapter_contents', {
      unitId: 'unit-1',
      unitTitle: 'Unit 1: The Attributes of God',
      chapters: [
        {
          id: 'ch-1-1',
          chapter: 'Omnipotence and Omniscience',
          description: 'Students explore the attributes of God.',
          objectives: [
            'You will be able to identify key attributes of God.',
            'You will be able to explain how creation reflects God.',
            'You will be able to analyze scriptural examples of divine wisdom.',
            'You will be able to evaluate moral responses to divine attributes.',
          ],
          prerequisites: [
            'I know that God is the creator of the world.',
            'I know basic terms used in religious studies.',
            'I know how stories convey moral lessons.',
          ],
          topics: [
            { id: 'tp-1-1-1', title: 'Divine Power', sourceType: 'textbook' },
            { id: 'tp-1-1-2', title: 'Divine Wisdom', sourceType: 'textbook' },
          ],
        },
      ],
    }),
  );

  const unit1Phase4 = parseOutlinePhase4Mapping(
    tagged('aura_phase4_mapping', {
      unitId: 'unit-1',
      unitTitle: 'Unit 1: The Attributes of God',
      chapters: [
        {
          id: 'ch-1-1',
          chapter: 'Omnipotence and Omniscience',
          topics: [
            {
              id: 'tp-1-1-1',
              title: 'Divine Power',
              headers: [{ id: 'f1:1', title: 'Omnipotence', content: 'God has all power.', comment: 'Explain omnipotence.' }],
            },
            {
              id: 'tp-1-1-2',
              title: 'Divine Wisdom',
              headers: [{ id: 'f1:2', title: 'Omniscience', content: 'God knows all things.', comment: 'Explain omniscience.' }],
            },
          ],
        },
      ],
    }),
  );

  const unit1Phase5 = parseOutlinePhase5Segmentation(
    tagged('aura_phase5_segmentation', {
      unitId: 'unit-1',
      unitTitle: 'Unit 1: The Attributes of God',
      chapters: [
        {
          id: 'ch-1-1',
          chapter: 'Omnipotence and Omniscience',
          topics: [
            {
              id: 'tp-1-1-1',
              title: 'Divine Power',
              segments: [{ id: 'seg-1-1-1', title: 'Understanding Divine Power', content: 'God has all power.', comment: 'Guide students.' }],
            },
            {
              id: 'tp-1-1-2',
              title: 'Divine Wisdom',
              segments: [{ id: 'seg-1-2-1', title: 'Understanding Divine Wisdom', content: 'God knows all things.', comment: 'Guide students.' }],
            },
          ],
        },
      ],
    }),
  );

  // History after Unit 1 finishes Phases 2 -> 5 and user now approves Unit 2 in Phase 2 to enter Phase 3
  const historyWhenStartingUnit2 = [
    { role: 'assistant', text: 'Phase 1', phase1Domains: [domain1] },
    { role: 'user', text: `Approved Domain "${STRAND}".` },
    { role: 'assistant', text: 'Phase 2 Units', phase2bReport: phase2Units[0], phase2Units },
    { role: 'user', text: 'Confirmed Course Structure for Unit "Unit 1: The Attributes of God" (Omnipotence and Omniscience). Proceed to Phase 3.' },
    { role: 'assistant', text: 'Phase 3 Unit 1', phase3Report: unit1Phase3 },
    { role: 'user', text: 'Confirmed Chapter Pedagogical Contents for Unit "Unit 1: The Attributes of God". Proceed to Phase 4.' },
    { role: 'assistant', text: 'Phase 4 Unit 1', phase4Report: unit1Phase4 },
    { role: 'user', text: 'Confirmed Content Mapping for Unit "Unit 1: The Attributes of God". Proceed to Phase 5.' },
    { role: 'assistant', text: 'Phase 5 Unit 1', phase5Report: unit1Phase5 },
    // Now user approves Unit 2 from the Phase 2 report card!
    {
      role: 'user',
      text: 'Confirmed Course Structure for Unit "Unit 2: Stewardship of Creation" (Caring for the Environment). Proceed to Phase 3: Chapter Pedagogical Contents.',
    },
  ];

  // Even though lockedPhase2Domain is still `domain1` (STRAND), buildFocusedOutlinePhaseContext must focus on Unit 2!
  const ctxUnit2 = buildFocusedOutlinePhaseContext(historyWhenStartingUnit2, domain1, [domain1]);
  assert.equal(ctxUnit2.focusedDomainTitle, 'Unit 2: Stewardship of Creation');

  // And Phase 2B is completed for Unit 2, while Phases 3, 4, and 5 are NOT completed for Unit 2!
  const p2bDone = hasCompletedOutlinePhase2B(historyWhenStartingUnit2, true, {
    focusedDomainTitle: ctxUnit2.focusedDomainTitle,
    latestUserPrompt: historyWhenStartingUnit2.at(-1).text,
  });
  const p3Done = hasCompletedOutlinePhase3(historyWhenStartingUnit2, p2bDone, {
    focusedDomainTitle: ctxUnit2.focusedDomainTitle,
    latestUserPrompt: historyWhenStartingUnit2.at(-1).text,
  });
  const p4Done = hasCompletedOutlinePhase4(historyWhenStartingUnit2, p3Done, {
    focusedDomainTitle: ctxUnit2.focusedDomainTitle,
    latestUserPrompt: historyWhenStartingUnit2.at(-1).text,
  });
  const p5Done = hasCompletedOutlinePhase5(historyWhenStartingUnit2, p4Done, {
    focusedDomainTitle: ctxUnit2.focusedDomainTitle,
    latestUserPrompt: historyWhenStartingUnit2.at(-1).text,
  });
  assert.equal(p2bDone, true, 'Phase 2B is completed for Unit 2');
  assert.equal(p3Done, false, 'Phase 3 must NOT be marked completed for Unit 2 when only Unit 1 finished Phase 3');
  assert.equal(p4Done, false, 'Phase 4 must NOT be marked completed for Unit 2');
  assert.equal(p5Done, false, 'Phase 5 must NOT be marked completed for Unit 2');

  // Compile Unit 1 first into an empty Aura_Source.final_structure
  const bundleUnit1 = {
    domainTitle: 'Unit 1: The Attributes of God',
    phase1Domain: domain1,
    allPhase1Domains: [domain1],
    phase2aReport: null,
    phase2bReport: phase2Units[0],
    phase3Report: unit1Phase3,
    phase4Report: unit1Phase4,
    phase5Report: unit1Phase5,
  };
  const compiled1 = compileOutlinePhase6FromBundle(bundleUnit1, []);
  assert.ok(compiled1);
  assert.equal(compiled1.after.length, 1);
  assert.equal(compiled1.after[0].unit, 'Unit 1: The Attributes of God');

  // Verify compiled1 passes createEngineProposalRequests (review lifecycle verification)
  const targetId = '00000000-0000-4000-8000-000000000002';
  const revision = '0123456789abcdef0123456789abcdef';
  let currentDbOutline = null;
  const persistence = createEngineReviewPersistence({
    rpc: async (name) => {
      assert.equal(name, 'aura_review_read');
      return { data: { targetId, revision, value: currentDbOutline }, error: null };
    },
  });
  const proposalRequests = createEngineProposalRequests(persistence.read, () => {});
  const proposal1 = await proposalRequests.run(
    {
      proposalId: 'prop-unit-1',
      targetId,
      stage: 'Outline',
      chapter: 'Course Outline',
      context: { className: 'Class 4', subject: 'RME', chapter: 'Course Outline', parts: [], segments: [] },
    },
    async () => compiled1,
  );
  assert.equal(proposal1.after.length, 1);
  currentDbOutline = proposal1.after;

  // Now complete Phases 3-5 for Unit 2 and compile Unit 2 on top of Unit 1 (`currentDbOutline`)
  const unit2Phase3 = parseOutlinePhase3ChapterContents(
    tagged('aura_phase3_chapter_contents', {
      unitId: 'unit-2',
      unitTitle: 'Unit 2: Stewardship of Creation',
      chapters: [
        {
          id: 'ch-2-1',
          chapter: 'Caring for the Environment',
          description: 'Students explore stewardship of nature.',
          objectives: [
            'You will be able to identify ways to care for creation.',
            'You will be able to explain why stewardship matters.',
            'You will be able to analyze environmental challenges.',
            'You will be able to evaluate conservation practices.',
          ],
          prerequisites: [
            'I know that nature provides essential resources.',
            'I know basic habits of cleanliness and care.',
            'I know how human actions affect living things.',
          ],
          topics: [
            { id: 'tp-2-1-1', title: 'Protecting Plants and Animals', sourceType: 'textbook' },
            { id: 'tp-2-1-2', title: 'Conserving Water and Land', sourceType: 'textbook' },
          ],
        },
      ],
    }),
  );
  const unit2Phase4 = parseOutlinePhase4Mapping(
    tagged('aura_phase4_mapping', {
      unitId: 'unit-2',
      unitTitle: 'Unit 2: Stewardship of Creation',
      chapters: [
        {
          id: 'ch-2-1',
          chapter: 'Caring for the Environment',
          topics: [
            {
              id: 'tp-2-1-1',
              title: 'Protecting Plants and Animals',
              headers: [{ id: 'f1:10', title: 'Flora and Fauna', content: 'Care for plants and animals.', comment: 'Discuss flora and fauna.' }],
            },
            {
              id: 'tp-2-1-2',
              title: 'Conserving Water and Land',
              headers: [{ id: 'f1:11', title: 'Water Conservation', content: 'Keep water bodies clean.', comment: 'Discuss clean water.' }],
            },
          ],
        },
      ],
    }),
  );
  const unit2Phase5 = parseOutlinePhase5Segmentation(
    tagged('aura_phase5_segmentation', {
      unitId: 'unit-2',
      unitTitle: 'Unit 2: Stewardship of Creation',
      chapters: [
        {
          id: 'ch-2-1',
          chapter: 'Caring for the Environment',
          topics: [
            {
              id: 'tp-2-1-1',
              title: 'Protecting Plants and Animals',
              segments: [{ id: 'seg-2-1-1', title: 'Caring for Living Things', content: 'Care for plants and animals.', comment: 'Guide students.' }],
            },
            {
              id: 'tp-2-1-2',
              title: 'Conserving Water and Land',
              segments: [{ id: 'seg-2-2-1', title: 'Keeping Water Clean', content: 'Keep water bodies clean.', comment: 'Guide students.' }],
            },
          ],
        },
      ],
    }),
  );

  const historyAfterUnit2Phase5 = [
    ...historyWhenStartingUnit2,
    { role: 'assistant', text: 'Phase 3 Unit 2', phase3Report: unit2Phase3 },
    { role: 'user', text: 'Confirmed Chapter Pedagogical Contents for Unit "Unit 2: Stewardship of Creation". Proceed to Phase 4.' },
    { role: 'assistant', text: 'Phase 4 Unit 2', phase4Report: unit2Phase4 },
    { role: 'user', text: 'Confirmed Content Mapping for Unit "Unit 2: Stewardship of Creation". Proceed to Phase 5.' },
    { role: 'assistant', text: 'Phase 5 Unit 2', phase5Report: unit2Phase5 },
    { role: 'user', text: 'Confirmed Segmentation for Unit "Unit 2: Stewardship of Creation". Proceed to Phase 6: Schema Compilation.' },
  ];

  // Extracting bundle even when lockedPhase2Domain.title is `STRAND` must extract Unit 2's reports!
  const bundleUnit2 = extractFocusedDomainPhaseReports(historyAfterUnit2Phase5, STRAND);
  assert.equal(bundleUnit2.phase2bReport?.unitTitle, 'Unit 2: Stewardship of Creation');
  assert.equal(bundleUnit2.phase3Report?.unitTitle, 'Unit 2: Stewardship of Creation');
  assert.equal(bundleUnit2.phase4Report?.unitTitle, 'Unit 2: Stewardship of Creation');
  assert.equal(bundleUnit2.phase5Report?.unitTitle, 'Unit 2: Stewardship of Creation');

  const compiled2 = compileOutlinePhase6FromBundle(bundleUnit2, currentDbOutline);
  assert.ok(compiled2);
  // Must append Unit 2 alongside Unit 1 (total 2 units), NOT overwrite Unit 1!
  assert.equal(compiled2.after.length, 2);
  assert.equal(compiled2.after[0].unit, 'Unit 1: The Attributes of God');
  assert.equal(compiled2.after[1].unit, 'Unit 2: Stewardship of Creation');

  const proposal2 = await proposalRequests.run(
    {
      proposalId: 'prop-unit-2',
      targetId,
      stage: 'Outline',
      chapter: 'Course Outline',
      context: { className: 'Class 4', subject: 'RME', chapter: 'Course Outline', parts: [], segments: [] },
    },
    async () => compiled2,
  );
  assert.equal(proposal2.after.length, 2);
  currentDbOutline = proposal2.after;

  // Re-running Phase 6 when `currentDbOutline` already equals `compiled2.after` must NOT throw "The report does not match the actual change at JSON."
  const compiled2Idempotent = compileOutlinePhase6FromBundle(bundleUnit2, currentDbOutline);
  assert.ok(compiled2Idempotent);
  assert.equal(compiled2Idempotent.report.changes.length, 0);
  const proposal2Repeat = await proposalRequests.run(
    {
      proposalId: 'prop-unit-2-repeat',
      targetId,
      stage: 'Outline',
      chapter: 'Course Outline',
      context: { className: 'Class 4', subject: 'RME', chapter: 'Course Outline', parts: [], segments: [] },
    },
    async () => compiled2Idempotent,
  );
  assert.equal(proposal2Repeat.after.length, 2);

  // Verify buildOutlinePhaseOverview tracks unfinished vs completed cards across phases
  const overviewAfterUnit1 = buildOutlinePhaseOverview(historyWhenStartingUnit2, [proposal1.after[0]]);
  const p1GroupAfterUnit1 = overviewAfterUnit1.phases.find(p => p.phase === 1);
  const p2GroupAfterUnit1 = overviewAfterUnit1.phases.find(p => p.phase === 2);
  assert.equal(p1GroupAfterUnit1.totalCount, 1);
  // Domain 1 has 1 unfinished sibling unit (Unit 2)
  assert.equal(p1GroupAfterUnit1.cards[0].status, 'in_progress');
  // Phase 2 has 2 unit cards: Unit 1 is completed, Unit 2 is unfinished
  assert.equal(p2GroupAfterUnit1.totalCount, 2);
  assert.equal(p2GroupAfterUnit1.cards[0].title, 'Unit 1: The Attributes of God');
  assert.equal(p2GroupAfterUnit1.cards[0].status, 'completed');
  assert.equal(p2GroupAfterUnit1.cards[1].title, 'Unit 2: Stewardship of Creation');
  assert.equal(p2GroupAfterUnit1.cards[1].status, 'unfinished');
  assert.ok(overviewAfterUnit1.totalUnfinishedCards >= 1);

  // Verify hasCompletedOutlinePhase1 remains true after reload when downstream phase reports exist even if syllabus/textbook flags are false
  const phase1DoneAfterReload = hasCompletedOutlinePhase1(historyWhenStartingUnit2, false, false);
  assert.equal(phase1DoneAfterReload, true);
  const phase2BDoneAfterReload = hasCompletedOutlinePhase2B(historyWhenStartingUnit2, phase1DoneAfterReload, {
    focusedDomainTitle: 'Unit 2: Stewardship of Creation',
    latestUserPrompt: 'Confirmed Chapter Pedagogical Contents for Unit "Unit 2: Stewardship of Creation". Proceed to Phase 4: Mapping Contents.',
  });
  assert.equal(phase2BDoneAfterReload, true);

  // Verify custom Topic title entry (Option C) for Unit 2 after Unit 1 completed Phase 6:
  const customTopicPromptUnit2 = 'Chapter 1: Caring for the Environment: Protecting Plants and Animals, Conserving Water and Land';
  const historyWithUnit2CustomTopicFlow = [
    ...historyWhenStartingUnit2.slice(0, -1),
    {
      role: 'user',
      text: 'Confirmed Course Structure for Unit "Unit 2: Stewardship of Creation" (Caring for the Environment).',
    },
    {
      role: 'assistant',
      text: '',
      phase3TopicsPromptForReport: phase2Units[1],
    },
    {
      role: 'user',
      text: 'Let me define my own custom Topic titles for each Chapter',
    },
    {
      role: 'assistant',
      text: 'Please enter your custom **Topic titles** (2–5 per Chapter) for **Unit 2: Stewardship of Creation**\n\n- **Chapter 1: Caring for the Environment**',
    },
    {
      role: 'user',
      text: customTopicPromptUnit2,
    },
  ];
  const ctxUnit2CustomTopics = buildFocusedOutlinePhaseContext(historyWithUnit2CustomTopicFlow, domain1, [domain1]);
  assert.equal(ctxUnit2CustomTopics.focusedDomainTitle, 'Unit 2: Stewardship of Creation');
  assert.ok(
    ctxUnit2CustomTopics.focusedDomainSummary?.includes('Unit "Unit 2: Stewardship of Creation"'),
    'Phase 3 context summary must include Unit 2 Phase 2 structure when entering custom Topic titles',
  );
  assert.ok(
    !ctxUnit2CustomTopics.focusedDomainSummary?.includes('PHASE 3 CONFIRMED'),
    'Phase 3 context summary for Unit 2 must not leak Unit 1 Phase 3 report',
  );
  const p2bDoneCustomTopics = hasCompletedOutlinePhase2B(historyWithUnit2CustomTopicFlow, true, {
    focusedDomainTitle: ctxUnit2CustomTopics.focusedDomainTitle,
    latestUserPrompt: customTopicPromptUnit2,
  });
  const p3DoneCustomTopics = hasCompletedOutlinePhase3(historyWithUnit2CustomTopicFlow, p2bDoneCustomTopics, {
    focusedDomainTitle: ctxUnit2CustomTopics.focusedDomainTitle,
    latestUserPrompt: customTopicPromptUnit2,
  });
  assert.equal(p2bDoneCustomTopics, true, 'Custom Topic entry on Unit 2 must keep Phase 2B completed');
  assert.equal(p3DoneCustomTopics, false, 'Custom Topic entry on Unit 2 must trigger Phase 3 generation');

  // Verify custom Segment title entry (Option D) for Unit 2 after Unit 2 completes Phase 4:
  const customSegmentPromptUnit2 = [
    '- **Topic 1.1: Protecting Plants and Animals**',
    '  - Caring for Living Things',
    '  - Preserving Habitats',
    '- **Topic 1.2: Conserving Water and Land**',
    '  - Keeping Water Clean',
  ].join('\n');
  const historyWithUnit2CustomSegmentFlow = [
    ...historyWhenStartingUnit2,
    { role: 'assistant', text: 'Phase 3 Unit 2', phase3Report: unit2Phase3 },
    { role: 'user', text: 'Confirmed Chapter Pedagogical Contents for Unit "Unit 2: Stewardship of Creation". Proceed to Phase 4.' },
    { role: 'assistant', text: 'Phase 4 Unit 2', phase4Report: unit2Phase4 },
    {
      role: 'user',
      text: 'Confirmed Content Mapping for Unit "Unit 2: Stewardship of Creation" (Caring for the Environment).',
    },
    {
      role: 'assistant',
      text: '',
      phase5SegmentsPromptForReport: unit2Phase4,
    },
    {
      role: 'user',
      text: 'Let me define my own custom Segment titles for each Topic',
    },
    {
      role: 'assistant',
      text: 'Please enter your custom **Segment titles** (1–3 per Topic) for **Unit 2: Stewardship of Creation**',
    },
    {
      role: 'user',
      text: customSegmentPromptUnit2,
    },
  ];
  const ctxUnit2CustomSegments = buildFocusedOutlinePhaseContext(historyWithUnit2CustomSegmentFlow, domain1, [domain1]);
  assert.equal(ctxUnit2CustomSegments.focusedDomainTitle, 'Unit 2: Stewardship of Creation');
  const p4DoneCustomSegments = hasCompletedOutlinePhase4(historyWithUnit2CustomSegmentFlow, true, {
    focusedDomainTitle: ctxUnit2CustomSegments.focusedDomainTitle,
    latestUserPrompt: customSegmentPromptUnit2,
  });
  const p5DoneCustomSegments = hasCompletedOutlinePhase5(historyWithUnit2CustomSegmentFlow, p4DoneCustomSegments, {
    focusedDomainTitle: ctxUnit2CustomSegments.focusedDomainTitle,
    latestUserPrompt: customSegmentPromptUnit2,
  });
  assert.equal(p4DoneCustomSegments, true, 'Custom Segment entry on Unit 2 must keep Phase 4 completed');
  assert.equal(p5DoneCustomSegments, false, 'Custom Segment entry on Unit 2 must trigger Phase 5 generation');

  const bundleUnit2ForPhase5 = extractFocusedDomainPhaseReports(
    historyWithUnit2CustomSegmentFlow,
    ctxUnit2CustomSegments.focusedDomainTitle,
  );
  assert.equal(bundleUnit2ForPhase5.phase4Report?.unitTitle, 'Unit 2: Stewardship of Creation');
  assert.equal(bundleUnit2ForPhase5.phase5Report, null);
  const updatedUnit2Phase4 = applyPhase5SegmentModeToPhase4Report(
    bundleUnit2ForPhase5.phase4Report,
    customSegmentPromptUnit2,
  );
  assert.deepEqual(
    updatedUnit2Phase4.chapters[0].topics[0].plannedSegments.map(s => s.title),
    ['Caring for Living Things', 'Preserving Habitats'],
  );
  assert.deepEqual(
    updatedUnit2Phase4.chapters[0].topics[1].plannedSegments.map(s => s.title),
    ['Keeping Water Clean'],
  );

  // Verify subsequent Domain 2 approval (with phase2StructurePromptForDomain in history) does not throw or leak Domain 1:
  const domain2 = {
    id: 'domain-2',
    title: 'Domain 2: Religious Practices and Moral Life',
    summary: 'Covers worship, prayer, and moral teachings.',
    sections: [{ title: 'Worship and Prayer', items: ['Types of prayer'] }],
    alignedScope: [{ id: 'a2', title: 'Worship and Prayer', rationale: 'Core topic' }],
    missingScope: [],
  };
  const historyWithDomain2Approval = [
    ...historyAfterUnit2Phase5,
    {
      role: 'user',
      text: `Approved Domain "${domain2.title}" (Worship and Prayer).`,
    },
    {
      role: 'assistant',
      text: '',
      phase2StructurePromptForDomain: domain2,
    },
  ];
  const bundleDomain2BeforePhase2 = extractFocusedDomainPhaseReports(historyWithDomain2Approval, null);
  assert.equal(bundleDomain2BeforePhase2.domainTitle, domain2.title);
  assert.equal(bundleDomain2BeforePhase2.phase1Domain?.title, domain2.title);
  assert.equal(bundleDomain2BeforePhase2.phase2bReport, null);
  assert.equal(bundleDomain2BeforePhase2.phase3Report, null);
  assert.equal(bundleDomain2BeforePhase2.phase4Report, null);
  assert.equal(bundleDomain2BeforePhase2.phase5Report, null);

  // Requesting Phase 6 only starts compilation. Unit 2 remains in progress until the
  // generated proposal is actually approved or the saved outline contains Unit 2.
  const overviewFromHistoryAndUnit1 = buildOutlinePhaseOverview(historyAfterUnit2Phase5, [proposal1.after[0]]);
  const p6GroupFromHistory = overviewFromHistoryAndUnit1.phases.find(p => p.phase === 6);
  assert.equal(p6GroupFromHistory.totalCount, 2);
  assert.equal(p6GroupFromHistory.completedCount, 1);
  assert.equal(p6GroupFromHistory.cards.find(card => card.title === 'Unit 2: Stewardship of Creation').status, 'in_progress');
  assert.match(
    p6GroupFromHistory.cards.find(card => card.title === 'Unit 2: Stewardship of Creation').subtitle,
    /awaiting approval/i,
  );

  const overviewAfterApprovedProposal = buildOutlinePhaseOverview(
    [
      ...historyAfterUnit2Phase5,
      {
        role: 'assistant',
        text: 'Validated proposal',
        proposalStatus: 'approved',
        generatedResult: {
          status: 'approved',
          snapshot: { after: compiled2.after },
        },
      },
    ],
    [proposal1.after[0]],
  );
  assert.equal(
    overviewAfterApprovedProposal.phases.find(p => p.phase === 6).completedCount,
    2,
    'an approved Phase 6 proposal marks its compiled units complete before the outline reload finishes',
  );

  // A child Unit created by splitting an existing parent Domain must not overwrite
  // that parent just because the Phase 1 report carries the parent's stored ID.
  const parentOutline = [{
    ...structuredClone(compiled1.after[0]),
    id: 'stored-parent-unit',
    unit: STRAND,
  }];
  const compiledChildWithParentId = compileOutlinePhase6FromBundle(
    {
      ...bundleUnit2,
      phase1Domain: { ...domain1, unitId: 'stored-parent-unit' },
    },
    parentOutline,
  );
  assert.ok(compiledChildWithParentId);
  assert.equal(compiledChildWithParentId.after.length, 2);
  assert.equal(compiledChildWithParentId.after[0].id, 'stored-parent-unit');
  assert.equal(compiledChildWithParentId.after[0].unit, STRAND);
  assert.equal(compiledChildWithParentId.after[1].unit, 'Unit 2: Stewardship of Creation');
});

test('Strict Phase Lock: system cannot automatically jump to another phase or Phase 6 unless the user explicitly approves the previous phase report', () => {
  const domain1 = parseOutlinePhase1Domains(phase1Reply)[0];
  const { phase2B, phase3 } = parsedSectionReports();
  const phase4 = parseOutlinePhase4Mapping(
    tagged('aura_phase4_mapping', {
      unitId: 'unit-1',
      unitTitle: STRAND,
      chapters: [
        {
          id: 'ch-1',
          chapter: 'Creation and Stewardship',
          topics: [
            {
              id: 'tp-1',
              title: 'The Creation Account',
              headers: [
                {
                  id: 'h-1',
                  title: '1.1 Creation Order',
                  sourceType: 'textbook',
                  coordinates: ['file-1:1'],
                  content: 'Light, sky, and land were formed in the opening days.',
                  comment: 'Explain how the first three days establish cosmic order.',
                },
              ],
            },
          ],
        },
      ],
    }),
  );
  const phase5 = parseOutlinePhase5Segmentation(
    tagged('aura_phase5_segmentation', {
      unitId: 'unit-1',
      unitTitle: STRAND,
      chapters: [
        {
          id: 'ch-1',
          chapter: 'Creation and Stewardship',
          topics: [
            {
              id: 'tp-1',
              title: 'The Creation Account',
              segments: [
                {
                  id: 'seg-1',
                  title: 'Days One to Three',
                  content: 'Light, sky, and land were formed in the opening days.',
                  comment: 'Explain how the first three days establish cosmic order.',
                },
              ],
            },
          ],
        },
      ],
    }),
  );

  // 1. After Phase 2 report is generated, sending a general question or remark without approving Phase 2 stays in Phase 2 (phase2BCompleted === false)
  const historyWithUnapprovedPhase2 = [
    { role: 'assistant', text: phase1Reply, phase1Domains: [domain1] },
    { role: 'user', text: `Approved Domain "${domain1.title}". Proceed to Phase 2: Course Structure.` },
    { role: 'assistant', text: 'Phase 2 Course Structure', phase2bReport: phase2B },
  ];
  assert.equal(
    hasCompletedOutlinePhase2B(historyWithUnapprovedPhase2, true, {
      focusedDomainTitle: STRAND,
      latestUserPrompt: 'Can you explain why these two chapters were grouped this way?',
    }),
    false,
    'Unapproved Phase 2 report must not advance to Phase 3 on a general user message',
  );
  assert.equal(
    hasCompletedOutlinePhase2B(historyWithUnapprovedPhase2, true, {
      focusedDomainTitle: STRAND,
      latestUserPrompt: `Confirmed Course Structure for Unit "${STRAND}". Proceed to Phase 3: Chapter Pedagogical Contents.`,
    }),
    true,
    'Explicit Phase 2 approval unlocks Phase 3',
  );

  // 2. After Phase 3 report is generated, sending a general message without approving Phase 3 stays in Phase 3 (phase3Completed === false)
  const historyWithUnapprovedPhase3 = [
    ...historyWithUnapprovedPhase2,
    {
      role: 'user',
      text: `Confirmed Course Structure for Unit "${STRAND}". Proceed to Phase 3: Chapter Pedagogical Contents.`,
    },
    { role: 'assistant', text: 'Phase 3 Chapter Contents', phase3Report: phase3 },
  ];
  assert.equal(
    hasCompletedOutlinePhase3(historyWithUnapprovedPhase3, true, {
      focusedDomainTitle: STRAND,
      latestUserPrompt: 'What do you think of the third objective in Chapter 1?',
    }),
    false,
    'Unapproved Phase 3 report must not advance to Phase 4 on a general user message',
  );
  assert.equal(
    hasCompletedOutlinePhase3(historyWithUnapprovedPhase3, true, {
      focusedDomainTitle: STRAND,
      latestUserPrompt: `Confirmed Chapter Pedagogical Contents for Unit "${STRAND}". Proceed to Phase 4: Mapping Contents.`,
    }),
    true,
    'Explicit Phase 3 approval unlocks Phase 4',
  );

  // 3. After Phase 4 report is generated, sending a general message without approving Phase 4 stays in Phase 4 (phase4Completed === false)
  const historyWithUnapprovedPhase4 = [
    ...historyWithUnapprovedPhase3,
    {
      role: 'user',
      text: `Confirmed Chapter Pedagogical Contents for Unit "${STRAND}". Proceed to Phase 4: Mapping Contents.`,
    },
    { role: 'assistant', text: 'Phase 4 Mapping Contents', phase4Report: phase4 },
  ];
  assert.equal(
    hasCompletedOutlinePhase4(historyWithUnapprovedPhase4, true, {
      focusedDomainTitle: STRAND,
      latestUserPrompt: 'Tell me more about the planned segments for Topic 1.1',
    }),
    false,
    'Unapproved Phase 4 report must not advance to Phase 5 on a general user message',
  );
  assert.equal(
    hasCompletedOutlinePhase4(historyWithUnapprovedPhase4, true, {
      focusedDomainTitle: STRAND,
      latestUserPrompt: `Confirmed Content Mapping for Unit "${STRAND}". Proceed to Phase 5: Segmentation.`,
    }),
    true,
    'Explicit Phase 4 approval unlocks Phase 5',
  );

  // 4. After Phase 5 report is generated, sending a general message without approving Phase 5 stays in Phase 5 (phase5Completed === false)
  const historyWithUnapprovedPhase5 = [
    ...historyWithUnapprovedPhase4,
    {
      role: 'user',
      text: `Confirmed Content Mapping for Unit "${STRAND}". Proceed to Phase 5: Segmentation.`,
    },
    { role: 'assistant', text: 'Phase 5 Segmentation', phase5Report: phase5 },
  ];
  assert.equal(
    hasCompletedOutlinePhase5(historyWithUnapprovedPhase5, true, {
      focusedDomainTitle: STRAND,
      latestUserPrompt: 'How long is the first segment script?',
    }),
    false,
    'Unapproved Phase 5 report must not advance to Phase 6 on a general user message',
  );
  assert.equal(
    hasCompletedOutlinePhase5(historyWithUnapprovedPhase5, true, {
      focusedDomainTitle: STRAND,
      latestUserPrompt: `Confirmed Segmentation for Unit "${STRAND}". Proceed to Phase 6: Schema Compilation.`,
    }),
    true,
    'Explicit Phase 5 approval unlocks Phase 6',
  );
});

test('a prior Phase 6 snapshot for another Unit does not complete the current Unit', () => {
  const { phase2B, phase3 } = parsedSectionReports();
  const stalePhase4 = {
    unitId: phase2B.unitId,
    unitTitle: phase2B.unitTitle,
    chapters: [],
  };
  const stalePhase5 = {
    unitId: phase2B.unitId,
    unitTitle: phase2B.unitTitle,
    chapters: [],
  };
  const history = [
    { role: 'assistant', text: 'Phase 2 report', phase2bReport: phase2B },
    {
      role: 'user',
      text: `Confirmed Course Structure for Unit "${STRAND}". Proceed to Phase 3: Chapter Pedagogical Contents.`,
    },
    { role: 'assistant', text: 'Phase 3 report', phase3Report: phase3 },
    { role: 'assistant', text: 'Old Phase 4 report', phase4Report: stalePhase4 },
    { role: 'assistant', text: 'Old Phase 5 report', phase5Report: stalePhase5 },
    {
      role: 'user',
      text: 'Confirmed Segmentation for Unit "A Different Unit". Proceed to Phase 6: Schema Compilation.',
    },
    {
      role: 'assistant',
      text: 'Approved proposal for a different Unit',
      proposalStatus: 'approved',
      generatedResult: {
        proposalId: 'proposal-for-different-unit',
        status: 'approved',
        // Phase 6 snapshots contain the entire canonical outline, including STRAND.
        snapshot: { after: [{ unit: 'A Different Unit' }, { unit: STRAND }] },
      },
    },
    {
      role: 'user',
      text: `Confirmed Chapter Pedagogical Contents for Unit "${STRAND}". Proceed to Phase 4: Mapping Contents.`,
    },
  ];

  const overview = buildOutlinePhaseOverview(history, null);
  const phase6Card = overview.phases
    .find(group => group.phase === 6)
    .cards.find(card => card.title === STRAND);
  assert.notEqual(
    phase6Card?.status,
    'completed',
    'an approved whole-outline snapshot must complete only its targeted Unit',
  );
});

test('approved Phase 6 remains countable when its persisted Phase 5 payload predates current completeness rules', () => {
  const legacyPhase5 = {
    unitId: 'unit-legacy',
    unitTitle: 'Legacy Unit',
    chapters: [
      {
        id: 'chapter-legacy',
        chapter: 'Legacy Chapter',
        topics: [
          {
            id: 'topic-legacy',
            title: 'Legacy Topic',
            segments: [
              {
                id: 'segment-legacy',
                title: 'Legacy Segment',
                content: 'Saved content',
                comment: '',
              },
            ],
          },
        ],
      },
    ],
  };
  const overview = buildOutlinePhaseOverview([
    {
      role: 'assistant',
      text: 'Stored Phase 5 workflow.',
      phase5Report: legacyPhase5,
    },
    {
      role: 'user',
      text: 'Confirmed Segmentation for Unit "Legacy Unit". Proceed to Phase 6: Schema Compilation.',
    },
    {
      role: 'assistant',
      text: 'Stored approved Phase 6 workflow.',
      proposalStatus: 'approved',
      generatedResult: {
        status: 'approved',
        outlineWorkflow: {
          unitId: 'unit-legacy',
          unitTitle: 'Legacy Unit',
        },
      },
    },
  ]);

  const phase6 = overview.phases.find(group => group.phase === 6);
  assert.equal(phase6.totalCount, 1);
  assert.equal(phase6.completedCount, 1);
  assert.equal(phase6.unfinishedCount, 0);
  assert.equal(phase6.cards[0].status, 'completed');
});

test('Phase 6 preserves Bibliography custom content and appends repeated provisional Unit IDs by Domain', () => {
  const structure = [{
    id: 'stored-unit',
    unit: 'Unit A',
    chapters: [{
      id: 'stored-chapter',
      chapter: 'Chapter A',
      topics: [{
        id: 'topic-a',
        title: 'Topic A',
        data: [{
          coordinates: { fileId: 'file-a', position: 7, level: 2, text: 'Header A' },
          content: 'Accepted Phase 4 content.',
          comment: 'Accepted comment.',
        }],
      }],
    }],
  }];
  const withoutOverride = overlayBibliographyContentOverrides(structure, [
    { id: 'file-a', content: {} },
  ]);
  assert.equal(
    withoutOverride[0].chapters[0].topics[0].data[0].content,
    'Accepted Phase 4 content.',
    'raw source content must not replace accepted Phase 4 content when no custom override exists',
  );
  const withOverride = overlayBibliographyContentOverrides(structure, [{
    id: 'file-a',
    content: {
      'file-a:7': {
        'topic-a': {
          topicTitle: 'Topic A',
          content: 'Teacher-authored custom Bibliography content.',
        },
      },
    },
  }]);
  assert.equal(
    withOverride[0].chapters[0].topics[0].data[0].content,
    'Teacher-authored custom Bibliography content.',
  );

  const bundle = (domainId, domainTitle, unitTitle, content) => ({
    domainTitle,
    phase1Domain: {
      id: domainId,
      title: domainTitle,
      alignedScope: [],
      missingScope: [],
      outOfScope: [],
      warnings: [],
    },
    phase2bReport: {
      domainId,
      domainTitle,
      unitId: 'unit-1',
      unitTitle,
      isExistingUnit: false,
      summary: [],
      chapters: [{ id: 'chapter-1', chapter: `${unitTitle} Chapter`, rationale: 'Required.' }],
    },
    phase3Report: {
      unitId: 'unit-1',
      unitTitle,
      isExistingUnit: false,
      summary: [],
      chapters: [{
        id: 'chapter-1',
        chapter: `${unitTitle} Chapter`,
        description: `Description for ${unitTitle}.`,
        objectives: ['Identify concepts.', 'Explain concepts.', 'Analyze concepts.', 'Evaluate concepts.'],
        prerequisites: ['I know one.', 'I know two.', 'I know three.'],
        topics: [{ id: 'topic-1', title: `${unitTitle} Topic`, sourceType: 'textbook' }],
      }],
    },
    phase4Report: {
      unitId: 'unit-1',
      unitTitle,
      isExistingUnit: false,
      chapters: [{
        id: 'chapter-1',
        chapter: `${unitTitle} Chapter`,
        topics: [{
          id: 'topic-1',
          title: `${unitTitle} Topic`,
          headers: [{
            id: `${domainId}:7`,
            title: `${unitTitle} Header`,
            sourceType: 'textbook',
            coordinates: [`${domainId}:7`],
            content,
            comment: 'Teach this content.',
          }],
        }],
      }],
    },
    phase5Report: {
      unitId: 'unit-1',
      unitTitle,
      isExistingUnit: false,
      chapters: [{
        id: 'chapter-1',
        chapter: `${unitTitle} Chapter`,
        topics: [{
          id: 'topic-1',
          title: `${unitTitle} Topic`,
          segments: [{
            id: 'segment-1',
            title: `${unitTitle} Segment`,
            content,
            comment: 'Teach this segment.',
          }],
        }],
      }],
    },
  });

  const domain1 = compileOutlinePhase6FromBundle(
    bundle('domain-1', 'Domain One', 'Unit One', 'Domain one content.'),
    [],
  );
  assert.ok(domain1);
  assert.equal(domain1.after[0].workflow_key, 'domain-1::unit-1');

  const domain2 = compileOutlinePhase6FromBundle(
    bundle('domain-2', 'Domain Two', 'Unit Two', 'Domain two content.'),
    domain1.after,
  );
  assert.ok(domain2);
  assert.equal(domain2.after.length, 2);
  assert.equal(domain2.after[0].unit, 'Unit One');
  assert.equal(domain2.after[0].workflow_key, 'domain-1::unit-1');
  assert.equal(domain2.after[1].unit, 'Unit Two');
  assert.equal(domain2.after[1].workflow_key, 'domain-2::unit-1');
  assert.notEqual(
    domain2.after[0].id,
    domain2.after[1].id,
    'repeated provisional Unit IDs must be reminted rather than replacing another Domain',
  );
  assert.equal(domain2.report.changes[0].action, 'added');
});

test('Phase 6 approval writes refined header content (and never segment content) to Aura_Bibliography.content', () => {
  const approvedStructure = [
    {
      id: 'unit-1',
      unit: 'Unit 1',
      chapters: [
        {
          id: 'ch-1',
          chapter: 'Chapter 1',
          topics: [
            {
              id: 'topic-1',
              title: 'Creation and Attributes of God',
              data: [
                {
                  coordinates: {
                    fileId: 'file-uuid-1',
                    position: 12,
                    level: 2,
                    text: 'Attributes of God',
                  },
                  content: 'Refined header content for Attributes of God.',
                  comment: 'Header comment.',
                },
              ],
              segments: [
                {
                  id: 'seg-1',
                  title: 'Segment 1',
                  content: 'Segment content that must not be written to Aura_Bibliography.content.',
                  comment: 'Segment comment.',
                },
              ],
            },
          ],
        },
      ],
    },
  ];

  const updates = buildBibliographyHeaderContentUpdates(approvedStructure, [
    { id: 'file-uuid-1', content: {} },
  ]);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].id, 'file-uuid-1');
  assert.deepEqual(updates[0].content, {
    'file-uuid-1:12': {
      'topic-1': {
        topicTitle: 'Creation and Attributes of God',
        content: 'Refined header content for Attributes of God.',
      },
    },
  });
});

test('Domain 2 compilation appends to Domain 1 even when AI reuses domainId "domain-1", unitId "unit-1", and isExistingUnit true, and clicking Domain 3 never leaks Domain 2 reports', () => {
  const domain1 = {
    id: 'domain-1',
    title: "L'Identité",
    isExistingUnit: false,
    alignedScope: [{ title: 'Se présenter', description: 'Aligned' }],
    missingScope: [],
    outOfScope: [],
    warnings: [],
  };
  const domain2 = {
    id: 'domain-2',
    title: 'Parler de sa maison',
    isExistingUnit: false,
    alignedScope: [{ title: 'Les pièces', description: 'Aligned' }],
    missingScope: [],
    outOfScope: [],
    warnings: [],
  };
  const domain3 = {
    id: 'domain-3',
    title: "L'École",
    isExistingUnit: false,
    alignedScope: [{ title: 'La salle de classe', description: 'Aligned' }],
    missingScope: [],
    outOfScope: [],
    warnings: [],
  };
  const allDomains = [domain1, domain2, domain3];

  const makeUnitReports = (dom, unitTitle, chapterTitle, topicTitle, headerTitle, segTitle, overrides = {}) => ({
    domainTitle: unitTitle,
    phase1Domain: dom,
    allPhase1Domains: allDomains,
    phase2bReport: {
      domainId: overrides.domainId ?? dom.id,
      domainTitle: dom.title,
      unitId: 'unit-1',
      unitTitle,
      isExistingUnit: overrides.isExistingUnit ?? false,
      summary: [],
      chapters: [{ id: 'chapter-1', chapter: chapterTitle, rationale: 'Required.' }],
    },
    phase3Report: {
      unitId: 'unit-1',
      unitTitle,
      isExistingUnit: overrides.isExistingUnit ?? false,
      summary: [],
      chapters: [{
        id: 'chapter-1',
        chapter: chapterTitle,
        description: `Description for ${chapterTitle}.`,
        objectives: [
          'You will be able to identify vocabulary.',
          'You will be able to explain sentences.',
          'You will be able to compare expressions.',
          'You will be able to evaluate dialogues.',
        ],
        prerequisites: ['I know basic greetings.', 'I know simple nouns.', 'I know subject pronouns.'],
        topics: [{ id: 'topic-1-1', title: topicTitle, sourceType: 'textbook' }],
      }],
    },
    phase4Report: {
      unitId: 'unit-1',
      unitTitle,
      isExistingUnit: overrides.isExistingUnit ?? false,
      chapters: [{
        id: 'chapter-1',
        chapter: chapterTitle,
        topics: [{
          id: 'topic-1-1',
          title: topicTitle,
          headers: [{
            id: 'french-file:10',
            title: headerTitle,
            sourceType: 'textbook',
            coordinates: ['french-file:10'],
            content: `Content for ${topicTitle}.`,
            comment: `Teach ${topicTitle}.`,
          }],
        }],
      }],
    },
    phase5Report: {
      unitId: 'unit-1',
      unitTitle,
      isExistingUnit: overrides.isExistingUnit ?? false,
      chapters: [{
        id: 'chapter-1',
        chapter: chapterTitle,
        topics: [{
          id: 'topic-1-1',
          title: topicTitle,
          segments: [{
            id: 'seg-1-1-1',
            title: segTitle,
            content: `Visual for ${segTitle}.`,
            comment: `Script for ${segTitle}.`,
          }],
        }],
      }],
    },
  });

  // 1. Compile Domain 1 ("L'Identité") when outline is empty
  const bundle1 = makeUnitReports(domain1, "L'Identité", 'Se présenter', 'Dire son nom', 'Bonjour', 'Saluer');
  const compiled1 = compileOutlinePhase6FromBundle(bundle1, []);
  assert.ok(compiled1);
  assert.equal(compiled1.after.length, 1);
  assert.equal(compiled1.after[0].id, 'unit-1');
  assert.equal(compiled1.after[0].unit, "L'Identité");

  // 2. Compile Domain 2 ("Parler de sa maison") where the AI copied domainId: "domain-1", unitId: "unit-1", and set isExistingUnit: true
  const bundle2 = makeUnitReports(
    domain2,
    'Parler de sa maison',
    'Les pièces de la maison',
    'Le salon et la cuisine',
    'Dans la maison',
    'Décrire sa maison',
    { domainId: 'domain-1', isExistingUnit: true },
  );
  const compiled2 = compileOutlinePhase6FromBundle(bundle2, compiled1.after);
  assert.ok(compiled2);
  assert.equal(compiled2.after.length, 2, 'Domain 2 must append to Domain 1 instead of replacing it');
  assert.equal(compiled2.after[0].unit, "L'Identité");
  assert.equal(compiled2.after[1].unit, 'Parler de sa maison');
  assert.equal(compiled2.report.changes[0].action, 'added');

  // 3. EngineReviewView ChangeJson focuses on the newly added Unit ("Parler de sa maison") rather than showing Unit 1 ("L'Identité") at the top
  const reviewHtml = render({
    review: {
      stage: 'Outline',
      chapter: 'Parler de sa maison',
      target: 'Parler de sa maison',
      before: compiled1.after,
      after: compiled2.after,
      report: compiled2.report,
    },
  });
  assert.match(reviewHtml, /Les pièces de la maison/, 'After JSON in Change 1 shows the newly added Domain 2 unit');
  assert.match(reviewHtml, /Not present/, 'Before JSON in Change 1 shows Not present for the newly added unit');

  // 4. Clicking Domain 3 ("L'École") before it has Phase 2-5 reports never leaks Domain 2 ("Parler de sa maison") reports
  const historyWithDomain1And2Done = [
    { role: 'assistant', text: 'Phase 1', phase1Domains: allDomains },
    { role: 'user', text: 'Approved Domain "Parler de sa maison". Proceed to Phase 2: Course Structure.' },
    { role: 'assistant', text: 'Phase 2B', phase2bReport: bundle2.phase2bReport, phase2Units: [bundle2.phase2bReport] },
    { role: 'assistant', text: 'Phase 3', phase3Report: bundle2.phase3Report },
    { role: 'assistant', text: 'Phase 4', phase4Report: bundle2.phase4Report },
    { role: 'assistant', text: 'Phase 5', phase5Report: bundle2.phase5Report },
    { role: 'user', text: 'Confirmed Segmentation for Unit "Parler de sa maison". Proceed to Phase 6: Schema Compilation.' },
  ];
  const bundleForDomain3 = extractFocusedDomainPhaseReports(historyWithDomain1And2Done, domain3.title);
  assert.equal(bundleForDomain3.phase1Domain?.title, "L'École");
  assert.equal(bundleForDomain3.phase2bReport, null);
  assert.equal(bundleForDomain3.phase3Report, null);
  assert.equal(bundleForDomain3.phase4Report, null);
  assert.equal(bundleForDomain3.phase5Report, null);
});

test('EngineReviewView renders Feedback button and applyIsolatedOutlineReportFeedbackUpdate edits only the targeted report and nothing else', () => {
  const p1Domains = parseOutlinePhase1Domains(phase1Reply);
  const p1Review = phase1DomainReview(p1Domains[0], labels);

  // 1. EngineReviewView renders Feedback button in header, floating bar, and mobile bar when onFeedback is provided
  const htmlWithFeedback = renderToStaticMarkup(
    createElement(EngineReviewView, {
      view: 'report',
      review: p1Review.review,
      analysis: p1Review.analysis,
      onDecision: () => {},
      onFeedback: () => {},
    }),
  );
  assert.match(htmlWithFeedback, /data-engine-report-feedback/);
  assert.match(htmlWithFeedback, /data-engine-report-header-feedback/);
  assert.match(htmlWithFeedback, /data-engine-report-feedback-compact/);
  assert.doesNotMatch(htmlWithFeedback, /data-engine-report-feedback-input/);

  // Clicking Feedback places the exact report-scoped prompt message bubble in the chat space
  assert.equal(
    formatOutlineReportFeedbackChatPrompt({
      phase: 1,
      domainId: 'dom-2',
      domainTitle: 'Domain 2: Electricity',
      domain: p1Domains[0],
      allDomains: p1Domains,
    }),
    'Please describe the edit to be made in **Phase 1: Domain Alignment — Domain 2: Electricity**.',
  );
  assert.equal(
    formatOutlineReportFeedbackChatPrompt({
      phase: 2,
      unitId: 'unit-2',
      unitTitle: 'Unit 2: Direct Current Circuits',
      report: { unitId: 'unit-2', unitTitle: 'Unit 2: Direct Current Circuits', isExistingUnit: false, summary: [], chapters: [] },
    }),
    'Please describe the edit to be made in **Phase 2: Course Structure — Unit 2: Direct Current Circuits**.',
  );

  // 2. Phase 1 Feedback Isolation: editing Domain 2 leaves Domain 1 and Domain 3 100% untouched even if AI emits altered sibling domains
  const dom1 = {
    id: 'dom-1',
    title: 'Domain 1: Mechanics',
    isExistingUnit: false,
    stats: { aligned: 1, missing: 0, outOfScope: 0, chaptersCount: 0, topicsCount: 1, headersCount: 1, segmentsCount: 0, warningsCount: 0 },
    summary: ['Original Mechanics summary'],
    alignedScope: [{ title: 'Kinematics', action: 'aligned', description: 'Desc', reason: 'Matched', path: ['Mechanics'] }],
    missingScope: [],
    outOfScope: [],
    warnings: [],
  };
  const dom2 = {
    id: 'dom-2',
    title: 'Domain 2: Electricity',
    isExistingUnit: false,
    stats: { aligned: 1, missing: 1, outOfScope: 0, chaptersCount: 0, topicsCount: 2, headersCount: 1, segmentsCount: 0, warningsCount: 0 },
    summary: ['Original Electricity summary'],
    alignedScope: [{ title: 'Current & Voltage', action: 'aligned', description: 'Desc', reason: 'Matched', path: ['Electricity'] }],
    missingScope: [{ title: 'Ohm Law', action: 'synthesize', description: 'Missing', reason: 'Gap', path: ['Electricity'] }],
    outOfScope: [],
    warnings: [],
  };
  const dom1Snapshot = JSON.stringify(dom1);
  const p1Isolated = applyIsolatedOutlineReportFeedbackUpdate(
    {
      phase: 1,
      domainId: 'dom-2',
      domainTitle: 'Domain 2: Electricity',
      domain: dom2,
      allDomains: [dom1, dom2],
    },
    {
      phase1Domains: [
        {
          ...dom1,
          title: 'CORRUPTED DOMAIN 1',
          summary: ['Should be ignored'],
        },
        {
          ...dom2,
          summary: ['Updated Electricity summary with Circuit Analysis'],
          alignedScope: [
            ...dom2.alignedScope,
            { title: 'Series and Parallel Circuits', action: 'aligned', description: 'Added', reason: 'User feedback', path: ['Electricity'] },
          ],
        },
      ],
    },
  );
  assert.equal(JSON.stringify(p1Isolated.phase1AllDomains[0]), dom1Snapshot, 'Domain 1 is 100% untouched byte-for-byte');
  assert.equal(p1Isolated.phase1AllDomains[1].id, 'dom-2');
  assert.equal(p1Isolated.phase1AllDomains[1].alignedScope.length, 2);
  assert.equal(p1Isolated.phase1AllDomains[1].alignedScope[1].title, 'Series and Parallel Circuits');

  // 3. Phase 2 Feedback Isolation: editing Unit 2 leaves Unit 1 100% untouched
  const unit1 = {
    domainId: 'dom-2',
    domainTitle: 'Domain 2: Electricity',
    unitId: 'unit-1',
    unitTitle: 'Unit 1: Electrostatics',
    isExistingUnit: false,
    summary: ['Original Unit 1'],
    chapters: [{ id: 'ch-1', chapter: 'Electric Charge', rationale: 'R1', alignedItems: [], integratedGaps: [] }],
  };
  const unit2 = {
    domainId: 'dom-2',
    domainTitle: 'Domain 2: Electricity',
    unitId: 'unit-2',
    unitTitle: 'Unit 2: Direct Current Circuits',
    isExistingUnit: false,
    summary: ['Original Unit 2'],
    chapters: [{ id: 'ch-2', chapter: 'Ohm Law', rationale: 'R2', alignedItems: [], integratedGaps: [] }],
  };
  const unit1Snapshot = JSON.stringify(unit1);
  const p2Isolated = applyIsolatedOutlineReportFeedbackUpdate(
    {
      phase: 2,
      unitId: 'unit-2',
      unitTitle: 'Unit 2: Direct Current Circuits',
      domainId: 'dom-2',
      domainTitle: 'Domain 2: Electricity',
      report: unit2,
      allUnits: [unit1, unit2],
    },
    {
      phase2Units: [
        { ...unit1, unitTitle: 'CORRUPTED UNIT 1' },
        {
          ...unit2,
          chapters: [
            ...unit2.chapters,
            { id: 'ch-3', chapter: 'Kirchhoff Laws', rationale: 'Added via feedback', alignedItems: [], integratedGaps: [] },
          ],
        },
      ],
    },
  );
  assert.equal(JSON.stringify(p2Isolated.phase2AllUnits[0]), unit1Snapshot, 'Unit 1 is 100% untouched byte-for-byte');
  assert.equal(p2Isolated.phase2bReport.unitId, 'unit-2');
  assert.equal(p2Isolated.phase2bReport.chapters.length, 2);
  assert.equal(p2Isolated.phase2bReport.chapters[1].chapter, 'Kirchhoff Laws');

  // 4. Phase 4 Focused-Topic Feedback Isolation: editing Topic 1.2 ("0:1") leaves Topic 1.1 ("0:0") 100% untouched
  const p4Report = {
    unitId: 'unit-2',
    unitTitle: 'Unit 2: Direct Current Circuits',
    summary: ['2 topics mapped'],
    chapters: [
      {
        id: 'ch-1',
        chapter: 'Ohm Law',
        topics: [
          {
            id: 'tp-1-1',
            title: 'Current and Potential Difference',
            headers: [{ id: 'f1:10', title: '1.1 Current', sourceType: 'textbook', content: 'Original Topic 1.1 content.', comment: 'Original Topic 1.1 directive.', hasAllFiveParts: true }],
          },
          {
            id: 'tp-1-2',
            title: 'Resistance and Resistors',
            headers: [{ id: 'f1:20', title: '1.2 Resistance', sourceType: 'textbook', content: 'Original Topic 1.2 content.', comment: 'Original Topic 1.2 directive.', hasAllFiveParts: true }],
          },
        ],
      },
    ],
  };
  const topic11Snapshot = JSON.stringify(p4Report.chapters[0].topics[0]);
  const p4Isolated = applyIsolatedOutlineReportFeedbackUpdate(
    {
      phase: 4,
      unitId: 'unit-2',
      unitTitle: 'Unit 2: Direct Current Circuits',
      focusedTopicKey: '0:1',
      report: p4Report,
    },
    {
      phase4Report: {
        ...p4Report,
        chapters: [
          {
            id: 'ch-1',
            chapter: 'Ohm Law',
            topics: [
              {
                id: 'tp-1-1',
                title: 'CORRUPTED TOPIC 1.1',
                headers: [{ id: 'f1:10', title: 'Corrupted', sourceType: 'textbook', content: 'Corrupted', comment: 'Corrupted', hasAllFiveParts: true }],
              },
              {
                id: 'tp-1-2',
                title: 'Resistance and Resistors',
                headers: [{ id: 'f1:20', title: '1.2 Resistance', sourceType: 'textbook', content: 'Updated Topic 1.2 content.', comment: 'Updated Topic 1.2 directive.', hasAllFiveParts: true }],
              },
            ],
          },
        ],
      },
    },
  );
  assert.equal(
    JSON.stringify(p4Isolated.phase4Report.chapters[0].topics[0]),
    topic11Snapshot,
    'Topic 1.1 is 100% untouched byte-for-byte when focusedTopicKey is "0:1"',
  );
  assert.equal(
    p4Isolated.phase4Report.chapters[0].topics[1].headers[0].content,
    'Updated Topic 1.2 content.',
  );
  assert.equal(
    formatOutlineReportFeedbackChatPrompt({
      phase: 4,
      unitId: 'unit-2',
      unitTitle: 'Unit 2: Direct Current Circuits',
      focusedTopicKey: '0:1',
      report: p4Report,
    }),
    'Please describe the edit to be made in **Phase 4: Mapping Contents — Unit 2: Direct Current Circuits (Topic 1.2: Resistance and Resistors)**.',
  );
});
