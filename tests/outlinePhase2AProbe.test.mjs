import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');

const bundle = await build({
  stdin: {
    contents: `
      export * from './src/app/components/engine/outlineContentProbe';
      export { phase2AReview } from './src/app/components/engine/outlinePhaseReview';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});

const { savedChapters, findSavedChapter, findSavedUnit, textbookHeadingIndex, chapterVolume, roughWordCount, headerCoordinate, savedHeadersByCoordinate, phase2AReview } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

// Normalized outline units (as normalizeOutline returns them) and the raw stored structure with ids. A
// saved header's id is the `fileId:position` of the textbook heading it was picked from.
const topic = (title, headers = [], segments = []) => ({
  id: title,
  title,
  headings: headers.map(([headerTitle, content, id = '', level = null]) => ({ id, title: headerTitle, level, content, comment: '', images: { content: [], question: [] } })),
  segments: segments.map(([segmentTitle, content]) => ({ id: '', title: segmentTitle, content, comment: '', images: { content: [], question: [] } })),
});
const chapter = (title, extra = {}) => ({ title, description: '', objectives: [], prerequisites: [], topics: [], ...extra });
const outline = {
  raw: [
    { id: 'u_mech', unit: 'Mechanics', chapters: [{ id: 'ch_kin', chapter: 'Kinematics' }, { chapter: 'Forces' }, { chapter: 'Momentum' }] },
    { unit: 'Waves', chapters: [{ chapter: 'Introduction' }, { chapter: 'Sound' }] },
    { unit: 'Optics', chapters: [{ chapter: 'Introduction' }] },
  ],
  units: [
    {
      title: 'Mechanics',
      chapters: [
        chapter('Kinematics', {
          description: 'Motion in one and two dimensions.',
          objectives: ['Define displacement', 'Use the equations of motion'],
          prerequisites: ['I know algebra'],
          topics: [
            topic('Displacement', [['Vectors', 'A vector has **magnitude** and direction. ![fig](https://x.test/y.png)', 'f1:14', 4]], [['Worked example', '<p>Walk 3 m east</p>']]),
            topic('Velocity', [['Velocity', 'Speed in a given direction.', 'f1:20', 3]]),
            topic('Acceleration'),
          ],
        }),
        chapter('Forces', { topics: [topic("Newton's laws", [["Newton's first law", 'An object at rest stays at rest.', 'f1:45', 3]])] }),
        chapter('Momentum'),
      ],
    },
    { title: 'Waves', chapters: [chapter('Introduction'), chapter('Sound')] },
    { title: 'Optics', chapters: [chapter('Introduction')] },
  ],
};

// Heading positions are Markdown line indexes; the index is deliberately out of order.
const libraryFiles = [{
  id: 'f1',
  title: 'Physics Coursebook',
  file_storage_path: null,
  markdown_storage_path: null,
  heading_index: [
    { level: 2, text: 'Forces', position: 40 },
    { level: 1, text: 'Mechanics', position: 0 },
    { level: 2, text: 'Kinematics', position: 4 },
    { level: 3, text: 'Displacement', position: 10 },
    { level: 4, text: 'Vectors', position: 14 },
    { level: 3, text: 'Velocity', position: 20 },
    { level: 3, text: 'Exercises', position: 30 },
    { level: 3, text: "Newton's laws", position: 45 },
  ],
  miscellaneous: ['f1:30'],
}];

const entry = (title, coordinates, action = 'aligned') => ({ title, action, description: '', reason: '', path: [], ...(coordinates ? { coordinates } : {}) });
const report = {
  domainId: 'domain-1',
  domainTitle: 'Mechanics',
  unitId: 'u_mech',
  summary: ['Partitioned Mechanics into provisional groupings.'],
  subdomains: [
    { id: 'subdomain-1', title: 'Describing motion', rationale: 'The kinematics strand.', existingChapterId: 'ch_kin', existingChapterTitle: 'Ch 1.1 "Kinematics"', alignedItems: [entry('Kinematics', ['f1:4'])], missingItems: [], estimatedTopics: ['Displacement', 'Velocity'] },
    { id: 'subdomain-2', title: 'Vectors in motion', rationale: 'Also draws on kinematics.', existingChapterTitle: 'Kinematics', alignedItems: [entry('Vectors', ['f1:14', 'f1:30'])], missingItems: [entry('Relative motion', undefined, 'synthesize')], estimatedTopics: ['Relative velocity'] },
    { id: 'subdomain-3', title: 'Forces', rationale: 'A new grouping.', alignedItems: [entry('Forces', ['f1:40'])], missingItems: [], estimatedTopics: [] },
    { id: 'subdomain-4', title: 'Energy', rationale: 'Cites a chapter that is not saved.', existingChapterTitle: 'Ch 9.9 "Energy"', alignedItems: [], missingItems: [], estimatedTopics: [] },
  ],
};
const labels = { className: 'Grade 10', subjectName: 'Physics' };

test('saved chapters resolve by stored id, exact title or explicit position label, never by guessing', () => {
  const chapters = savedChapters(outline);
  assert.equal(chapters.length, 6);
  assert.deepEqual(chapters.map(saved => saved.id ?? null), ['ch_kin', null, null, null, null, null]);
  const find = ref => {
    const match = findSavedChapter(chapters, ref);
    return match && `${match.unitNumber}.${match.chapterNumber} ${match.matchedBy}`;
  };

  assert.equal(find({ id: 'ch_kin' }), '1.1 id');
  assert.equal(find({ title: 'Ch 1.1 [id:ch_kin] "Kinematics"' }), '1.1 id');
  assert.equal(find({ title: '  forces ' }), '1.2 title');
  assert.equal(find({ title: 'Ch 2.2 "Sound"' }), '2.2 title');
  // A shared title resolves only when a label or the domain's unit tells the chapters apart.
  assert.equal(find({ title: 'Introduction' }), null);
  assert.equal(find({ title: 'Introduction', unitNumber: 3 }), '3.1 title');
  assert.equal(find({ title: 'Ch 2.1 "Introduction"' }), '2.1 title');
  assert.equal(find({ id: 'Ch 2.2' }), '2.2 label');
  assert.equal(find({ id: '2.2' }), '2.2 label');
  assert.equal(find({ title: 'Ch 2.2 "Sound waves"' }), '2.2 label');
  // Unknown ids, partial titles, version-like numbers and out-of-range labels stay unresolved.
  assert.equal(find({ id: 'ch_unknown' }), null);
  assert.equal(find({ title: 'Kinemat' }), null);
  assert.equal(find({ id: '1.1.3' }), null);
  assert.equal(find({ id: 'Ch 9.9' }), null);
  assert.equal(findSavedChapter(savedChapters(null), { id: 'ch_kin' }), null);

  assert.equal(findSavedUnit(outline, { id: 'u_mech' }), 1);
  assert.equal(findSavedUnit(outline, { id: 'Unit 2' }), 2);
  assert.equal(findSavedUnit(outline, { title: 'optics' }), 3);
  assert.equal(findSavedUnit(outline, { title: 'Mech' }), undefined);
});

test('textbook coordinates resolve against the marked heading index with subsections and line spans', () => {
  const index = textbookHeadingIndex(libraryFiles);
  assert.equal(index.headingCount, 7);
  assert.deepEqual(index.find('f1:4'), {
    coordinate: 'f1:4',
    fileTitle: 'Physics Coursebook',
    level: 2,
    text: 'Kinematics',
    subsections: ['f1:10', 'f1:14', 'f1:20'],
    children: [{ text: 'Displacement', nested: 1 }, { text: 'Velocity', nested: 0 }],
    lines: 36,
  });
  // A miscellaneous heading never resolves, but it still ends the section before it.
  assert.equal(index.find('f1:30'), null);
  assert.equal(index.find('f1:20').lines, 10);
  assert.equal(index.find('[id: f1:40]').text, 'Forces');
  assert.equal('lines' in index.find('f1:40'), false);
  assert.equal(index.find('f1:99'), null);
  assert.equal(index.find('f2:4'), null);
  assert.equal(textbookHeadingIndex(null).headingCount, 0);
});

test('saved headers are found by the exact textbook coordinate they were picked from', () => {
  assert.equal(headerCoordinate({ id: ' f1:14 ' }), 'f1:14');
  // Headers without a coordinate (older or hand-made data) are never matched to a textbook heading.
  assert.equal(headerCoordinate({ id: '' }), '');
  assert.equal(headerCoordinate({ id: 'hdr_vectors' }), '');
  assert.equal(headerCoordinate({ id: 14 }), '');
  const byCoordinate = savedHeadersByCoordinate(savedChapters(outline));
  assert.deepEqual([...byCoordinate.keys()], ['f1:14', 'f1:20', 'f1:45']);
  const [vectors] = byCoordinate.get('f1:14');
  assert.deepEqual([vectors.saved.unitNumber, vectors.saved.chapterNumber, vectors.topicIndex, vectors.headingIndex, vectors.title], [1, 1, 0, 0, 'Vectors']);
});

test('saved volume counts topics, headers, segments and rough words of stored text', () => {
  assert.equal(roughWordCount('A vector has **magnitude** and direction. ![fig](https://x.test/y.png)'), 6);
  assert.equal(roughWordCount('<p>Walk 3 m east</p> — see [the guide](https://x.test/guide)'), 7);
  assert.deepEqual(chapterVolume(outline.units[0].chapters[0]), { topics: 3, headers: 2, segments: 1, words: 15 });
});

test('Phase 2A report probes the saved chapter and textbook headings behind each provisional subdomain', () => {
  const { review, analysis } = phase2AReview(report, labels, { outline, libraryFiles });
  const [describing, vectors, forces, energy] = review.report.changes;
  const sectionOf = (change, label) => change.sections.find(section => section.label === label);
  const labelsOf = change => change.sections.map(section => section.label);

  assert.deepEqual(review.report.changes.map(change => change.path), [1, 2, 3, 4].map(n => ['Mechanics', `Subdomain ${n}`]));
  assert.deepEqual(review.report.changes.map(change => change.action), ['existing saved chapter', 'existing saved chapter', 'new subdomain', 'existing chapter · unverified']);
  assert.ok(review.report.changes.every(change => !/new chapter/.test(change.action)));

  assert.deepEqual(labelsOf(describing), ['Size at a glance', 'Saved chapter content', 'Saved topics', 'Mapped textbook headings', 'Already in the saved outline', 'Planned topics (provisional)']);
  assert.deepEqual(sectionOf(describing, 'Size at a glance').items, [
    'Saved chapter: 3 topics · 2 headers · 1 segment · ≈15 words',
    'Textbook: 1 mapped heading · 3 subsections · 36 source lines · 57% of the textbook headings mapped in this domain',
    'Proposed: 2 planned topics · 0 integrated gaps',
  ]);
  const saved = sectionOf(describing, 'Saved chapter content');
  assert.equal(saved.summary, 'Unit 1 · Mechanics → Ch 1.1 · Kinematics · stored id ch_kin');
  assert.deepEqual(saved.items, [
    'Description: Motion in one and two dimensions.',
    { text: 'Objectives (2)', items: ['Define displacement', 'Use the equations of motion'] },
    { text: 'Prerequisites (1)', items: ['I know algebra'] },
    'Also drawn on by Subdomain 2 "Vectors in motion"',
  ]);
  // Every saved header and segment is listed, each header noting which subdomains map its textbook heading.
  assert.deepEqual(sectionOf(describing, 'Saved topics'), {
    label: 'Saved topics',
    summary: '3 topics · 2 headers · 1 segment · ≈15 words · 2 of 2 headers mapped here',
    items: [
      { text: '1. Displacement · 1 header · 1 segment · ≈10 words', items: ['Header: Vectors (H4) · ≈6 words · mapped here and by Subdomain 2', 'Segment: Worked example · ≈4 words'] },
      { text: '2. Velocity · 1 header · 0 segments · ≈5 words', items: ['Header: Velocity (H3) · ≈5 words · mapped here'] },
      { text: '3. Acceleration · 0 headers · 0 segments · no saved text', items: [] },
    ],
  });
  assert.deepEqual(sectionOf(describing, 'Mapped textbook headings').items, [
    { text: 'Kinematics (H2, Physics Coursebook) · 3 subsections · 36 source lines', items: ['Displacement · 1 nested heading', 'Velocity'] },
  ]);
  assert.deepEqual(sectionOf(describing, 'Already in the saved outline'), {
    label: 'Already in the saved outline',
    summary: 'From its mapped textbook headings: 2 headers already saved in 1 chapter.',
    items: [{ text: 'Ch 1.1 "Kinematics" · 2 headers', items: ['1. Displacement: Vectors', '2. Velocity: Velocity'] }],
  });
  assert.deepEqual(sectionOf(describing, 'Planned topics (provisional)').items, ['Displacement', 'Velocity']);

  assert.match(sectionOf(vectors, 'Saved chapter content').summary, /Ch 1\.1 · Kinematics · matched by exact title · stored id ch_kin$/);
  const vectorsTopics = sectionOf(vectors, 'Saved topics');
  assert.equal(vectorsTopics.summary, '3 topics · 2 headers · 1 segment · ≈15 words · 1 of 2 headers mapped here');
  assert.deepEqual(vectorsTopics.items.slice(0, 2).map(item => item.items[0]), [
    'Header: Vectors (H4) · ≈6 words · mapped here and by Subdomain 1',
    'Header: Velocity (H3) · ≈5 words · mapped by Subdomain 1',
  ]);
  assert.deepEqual(sectionOf(vectors, 'Mapped textbook headings').items, [
    { text: 'Vectors (H4, Physics Coursebook) · no subsections · 6 source lines', items: [] },
    'Vectors · f1:30 is not in the marked heading index',
  ]);
  assert.deepEqual(sectionOf(vectors, 'Already in the saved outline').items, [{ text: 'Ch 1.1 "Kinematics" · 1 header', items: ['1. Displacement: Vectors'] }]);
  assert.deepEqual(sectionOf(vectors, 'Integrated gaps').items, ['Relative motion (missing · synthesize)']);

  // A new grouping still shows where the textbook material it maps is already saved.
  assert.deepEqual(labelsOf(forces), ['Size at a glance', 'Mapped textbook headings', 'Already in the saved outline']);
  assert.equal(sectionOf(forces, 'Saved chapter content'), undefined);
  assert.equal(sectionOf(forces, 'Size at a glance').items[0], 'Saved chapter: none referenced (new grouping)');
  // Forces is the document's last section, so its line span is unknown.
  assert.equal(sectionOf(forces, 'Size at a glance').items[1], 'Textbook: 1 mapped heading · 1 subsection · 29% of the textbook headings mapped in this domain');
  assert.deepEqual(sectionOf(forces, 'Already in the saved outline'), {
    label: 'Already in the saved outline',
    summary: 'From its mapped textbook headings: 1 header already saved in 1 chapter.',
    items: [{ text: 'Ch 1.2 "Forces" · 1 header', items: ["1. Newton's laws: Newton's first law"] }],
  });

  assert.equal(sectionOf(energy, 'Size at a glance').items[0], 'Saved chapter: Ch 9.9 "Energy" not found in the saved outline');
  assert.match(sectionOf(energy, 'Saved chapter content').summary, /^Ch 9\.9 "Energy" does not match exactly one chapter of the saved outline/);
  assert.equal(sectionOf(energy, 'Already in the saved outline'), undefined);

  assert.deepEqual(review.report.warnings, [
    '"Vectors in motion": 1 textbook coordinate not in the marked heading index (f1:30).',
    '"Energy": existing chapter Ch 9.9 "Energy" does not match exactly one chapter of the saved outline.',
    'Saved chapter Ch 1.1 "Kinematics" is drawn on by Subdomain 1 "Describing motion", Subdomain 2 "Vectors in motion"; check how its saved topics divide between them.',
    'No subdomain references or maps a saved header of Ch 1.3 "Momentum" in Unit 1 "Mechanics".',
  ]);
  assert.deepEqual(analysis.stats.map(stat => [stat.label, stat.count]), [
    ['Subdomains', 4],
    ['Existing chapters', 3],
    ['Aligned headings', 3],
    ['Integrated gaps', 1],
    ['Planned topics', 3],
  ]);
  assert.deepEqual(analysis.details.slice(-2), [
    { label: 'Saved outline', value: '3 units · 6 chapters' },
    { label: 'Textbook headings', value: '7 headings' },
  ]);
  assert.match(analysis.note, /provisional content groupings, not final Units or Chapters/);
});

test('Phase 2A report lists saved content without claiming header mappings when the heading index is not loaded', () => {
  const { review } = phase2AReview(report, labels, { outline });
  const [describing, , forces] = review.report.changes;
  const topics = describing.sections.find(section => section.label === 'Saved topics');

  assert.equal(topics.summary, '3 topics · 2 headers · 1 segment · ≈15 words');
  assert.deepEqual(topics.items[0].items, ['Header: Vectors (H4) · ≈6 words', 'Segment: Worked example · ≈4 words']);
  assert.ok(review.report.changes.every(change => !change.sections.some(section => section.label === 'Already in the saved outline')));
  assert.equal(forces.sections[0].items[0], 'Saved chapter: none referenced (new grouping)');
  assert.ok(review.report.warnings.every(warning => !/^No subdomain references/.test(warning)));
});

test('Phase 2A report says when the saved outline and heading index are not loaded instead of guessing', () => {
  const { review, analysis } = phase2AReview(report, labels);
  const [describing] = review.report.changes;
  const sectionOf = label => describing.sections.find(section => section.label === label);

  assert.equal(describing.action, 'existing chapter · unverified');
  assert.equal(sectionOf('Size at a glance').items[0], 'Saved chapter: saved outline not loaded yet');
  assert.equal(sectionOf('Size at a glance').items[1], 'Textbook: 1 cited coordinate · heading index not loaded');
  assert.equal(sectionOf('Saved chapter content').summary, 'Saved outline not loaded yet, so the saved content of Ch 1.1 "Kinematics" cannot be shown.');
  assert.equal(sectionOf('Already in the saved outline'), undefined);
  assert.deepEqual(sectionOf('Mapped textbook headings'), {
    label: 'Mapped textbook headings',
    summary: 'Marked heading index not loaded, so subsections cannot be shown.',
    items: ['Kinematics (f1:4)'],
  });
  assert.deepEqual(review.report.warnings, ['Saved outline not loaded yet, so the existing chapters these subdomains draw on cannot be shown.']);
  assert.deepEqual(analysis.details.slice(-2), [
    { label: 'Saved outline', value: 'Not loaded yet' },
    { label: 'Textbook headings', value: 'Not loaded' },
  ]);
});
