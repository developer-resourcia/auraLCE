import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
const bundle = await build({
  stdin: {
    contents: `
      export * from './src/utils/engineRequestHandler';
      export { buildDeterministicPhase4FromPhase3Report, formatDeterministicPhase4Bubble, mergeEditedPhase4Report } from './src/utils/OutlinePrompts/Framework/shared';
      export { phase4Review } from './src/app/components/engine/outlinePhaseReview';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, platform: 'node', format: 'esm', write: false,
});
const api = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

const source = {
  id: 'book:12', fileId: 'book', fileTitle: 'Science', position: 12, level: 2,
  title: 'Plant Roots', matchKind: 'coordinate',
  rawContent: 'Roots take up water from the soil and anchor the plant.',
  cleanedContent: 'Roots take up water from the soil and anchor the plant.',
};
const phase3 = {
  unitId: 'unit-stable', unitTitle: 'Plants', summary: [],
  chapters: [{
    id: 'chapter-stable', chapter: 'Plant Parts', description: 'Generic chapter description.',
    objectives: [], prerequisites: [],
    topics: [
      { id: 'roots', title: 'Plant Roots', sourceType: 'textbook', coordinates: ['book:12'], scopeNote: 'Covers the basic concepts of roots.' },
      { id: 'leaves', title: 'Plant Leaves', sourceType: 'textbook', coordinates: ['book:20'] },
    ],
  }],
};
const header = (overrides = {}) => ({
  id: source.id, title: source.title, sourceType: 'textbook', coordinates: [source.id],
  content: source.cleanedContent, comment: 'Generate questions on water uptake and anchorage.',
  ...overrides,
});
const reportFor = (headers) => ({
  unitId: phase3.unitId, unitTitle: phase3.unitTitle, summary: [],
  chapters: [{
    id: 'chapter-stable', chapter: 'Plant Parts',
    topics: [{ id: 'roots', title: 'Plant Roots', headers }],
  }],
});
const parse = (report) => api.parseOutlinePhase4Mapping(
  `<aura_phase4_mapping>${JSON.stringify(report)}</aura_phase4_mapping>`
);

test('Phase 3 recovery retains structure but invents no content, directives, or source claims', () => {
  const recovered = api.buildDeterministicPhase4FromPhase3Report(phase3);
  assert.equal(recovered.unitId, phase3.unitId);
  assert.deepEqual(recovered.chapters[0].topics.map(t => t.id), ['roots', 'leaves']);
  assert.ok(recovered.chapters[0].topics.every(t => !t.headers.length && !t.plannedSegments?.length));
  assert.equal(recovered.progress.status, 'paused');
  assert.equal(recovered.progress.completedTopics, 0);
  assert.deepEqual(recovered.progress.targetTopicKeys, ['0:0', '0:1']);
  assert.ok(recovered.progress.tasks.every(t => t.status === 'paused' && /source passage/i.test(t.error)));
  assert.equal(api.isOutlinePhase4ReportComplete(recovered), false);
  assert.equal(api.hasCompletedOutlinePhase4([
    { role: 'assistant', text: '', phase4Report: recovered },
  ], true, { focusedDomainTitle: 'Plants', latestUserPrompt: 'Proceed to Phase 5' }), false);
  assert.doesNotMatch(JSON.stringify(recovered), /Generic chapter description|Covers the basic concepts/);
  const roundTrip = parse(recovered);
  assert.equal(roundTrip.chapters[0].topics.length, 2);
  assert.equal(api.isOutlinePhase4ReportComplete(roundTrip), false);
  assert.ok(roundTrip.chapters[0].topics.every(t => !t.sections?.length));
});

test('recovery for a single topic retains its original retry coordinates', () => {
  const target = api.buildOutlinePhase4TopicTargets(phase3)[1];
  const recovered = api.buildDeterministicPhase4FromPhase3Report(phase3, target);
  assert.equal(recovered.chapters[0].topics[0].id, 'leaves');
  assert.equal(recovered.progress.tasks[0].key, '0:1');
  assert.equal(recovered.progress.tasks[0].topicIndex, 1);
});

test('empty content, meta-summaries, and missing directives cannot complete a mapping', () => {
  for (const invalidHeader of [
    header({ content: '' }),
    header({ content: 'This section covers plant roots.' }),
    header({ content: 'Covers scalar speed and vector velocity.' }),
    header({ comment: '' }),
  ]) {
    const parsed = parse(reportFor([invalidHeader]));
    assert.ok(parsed);
    assert.equal(parsed.progress.completedTopics, 0);
    assert.equal(api.isOutlinePhase4ReportComplete(parsed), false);
    assert.equal(api.buildOutlinePhase4Tasks(parsed.chapters)[0].status, 'paused');
    assert.ok(api.buildOutlinePhase4Tasks(parsed.chapters)[0].error);
  }
  assert.equal(api.isOutlinePhase4ReportComplete(parse(reportFor([header()]))), true);
});

test('a prose directive does not falsely certify five structured comment parts', () => {
  const parsed = parse(reportFor([header({ sourceMatchId: 'forged:1', hasAllFiveParts: true })]));
  const parsedHeader = parsed.chapters[0].topics[0].headers[0];
  assert.equal(parsedHeader.hasAllFiveParts, false);
  assert.equal(parsedHeader.sourceMatchId, undefined, 'model cannot self-certify source matching');
});

test('strict live merges reject missing source evidence without mutating the previous report', () => {
  const base = api.createOutlinePhase4SkeletonReport(phase3);
  const original = structuredClone(base);
  const target = api.buildOutlinePhase4TopicTargets(phase3)[0];
  assert.throws(() => api.mergeOutlinePhase4TopicIntoReport(
    base, target, reportFor([header()]), 'completed',
    { requireSourceEvidence: true, matchedSourceSections: [] },
  ), /source passage/);
  assert.deepEqual(base, original);
  assert.equal(base.progress.tasks[0].key, '0:0');
  assert.throws(() => api.mergeOutlinePhase4TopicIntoReport(
    base, target, reportFor([header({ sourceMatchId: source.id })]), 'completed',
    { requireSourceEvidence: true, matchedSourceSections: [] },
  ), /source passage/, 'a stale source match cannot substitute for a passage supplied on this retry');
});

test('strict retry rejects generic summaries instead of silently dumping raw source text', () => {
  const base = api.createOutlinePhase4SkeletonReport(phase3);
  const target = api.buildOutlinePhase4TopicTargets(phase3)[0];
  assert.throws(() => api.mergeOutlinePhase4TopicIntoReport(
    base, target, parse(reportFor([header({ content: 'This section covers plant roots.' })])),
    'running', { requireSourceEvidence: true, matchedSourceSections: [source], targetTopicKeys: ['0:1'] },
  ), /not sufficiently refined/i);
  assert.equal(base.progress.completedTopics, 0);
});

test('strict retry accepts polished topic-specific source-grounded prose', () => {
  const base = api.createOutlinePhase4SkeletonReport(phase3);
  const target = api.buildOutlinePhase4TopicTargets(phase3)[0];
  const refined =
    'Plant roots anchor the plant firmly in soil and absorb water and dissolved mineral salts. Root hairs increase the surface area available for absorption, helping water move from the soil into the plant. These structures support healthy growth by supplying the stem and leaves with essential materials.';
  const merged = api.mergeOutlinePhase4TopicIntoReport(
    base, target, parse(reportFor([header({ content: refined })])),
    'running', { requireSourceEvidence: true, matchedSourceSections: [source], targetTopicKeys: ['0:1'] },
  );
  const mappedHeader = merged.chapters[0].topics[0].headers[0];
  assert.equal(mappedHeader.content, refined);
  assert.equal(mappedHeader.sourceMatchId, source.id);
  assert.equal(mappedHeader.sourceType, 'textbook');
  assert.equal(merged.progress.completedTopics, 1);
  assert.equal(merged.progress.tasks[0].status, 'completed');
  assert.deepEqual(merged.chapters[0].topics[1], base.chapters[0].topics[1]);
  assert.equal(api.isOutlinePhase4ReportComplete(merged), false);
});

test('Phase 4 rejects incomplete trailing prose before a topic can complete', () => {
  const incomplete = parse(reportFor([header({
    content: 'Plant roots anchor the plant and absorb water from the soil. Root hairs increase the surface area for',
  })]));
  const topic = incomplete.chapters[0].topics[0];
  assert.equal(api.isOutlinePhase4TopicComplete(topic), false);
  assert.match(api.getOutlinePhase4TopicIncompleteReason(topic), /incomplete or truncated sentence/i);
});

test('multiple unrelated headers cannot acquire source evidence by array position', () => {
  const unrelated = { id: 'elsewhere:99', title: 'Animal Teeth' };
  const anchored = api.anchorPhase4TopicHeadersToMarkedSource(
    { id: 'roots', title: 'Plant Roots', headers: [
      header(), header({ ...unrelated, coordinates: [unrelated.id], sourceMatchId: unrelated.id }),
    ] },
    [source, { ...source, id: 'book:20', title: 'Plant Leaves', cleanedContent: 'Leaves absorb sunlight.' }],
  );
  assert.equal(anchored.headers[0].sourceMatchId, source.id);
  assert.equal(anchored.headers[1].sourceMatchId, undefined);
  const base = api.createOutlinePhase4SkeletonReport(phase3);
  assert.throws(() => api.mergeOutlinePhase4TopicIntoReport(
    base, api.buildOutlinePhase4TopicTargets(phase3)[0], reportFor(anchored.headers),
    'completed', { requireSourceEvidence: true, matchedSourceSections: [source] },
  ), /source passage/);
});

test('explicitly synthesized instructional content is allowed without a false textbook claim', () => {
  const target = { ...api.buildOutlinePhase4TopicTargets(phase3)[0], sourceType: 'synthesized' };
  const merged = api.mergeOutlinePhase4TopicIntoReport(
    api.createOutlinePhase4SkeletonReport(phase3), target,
    reportFor([header({ id: 'synth:roots', sourceType: 'synthesized', coordinates: [] })]),
    'running', { requireSourceEvidence: true, targetTopicKeys: ['0:1'] },
  );
  assert.equal(merged.progress.completedTopics, 1);
  assert.equal(merged.chapters[0].topics[0].headers[0].sourceType, 'synthesized');
  assert.equal(merged.chapters[0].topics[0].headers[0].sourceMatchId, undefined);
});

test('source-backed retries can complete a recovered report and unlock approval', () => {
  let report = api.createOutlinePhase4SkeletonReport(
    phase3, api.buildDeterministicPhase4FromPhase3Report(phase3),
  );
  const targets = api.buildOutlinePhase4TopicTargets(phase3);
  for (const [index, target] of targets.entries()) {
    const passage = index === 0 ? source : {
      ...source, id: 'book:20', title: 'Plant Leaves', cleanedContent: 'Leaves absorb sunlight.',
    };
    const incoming = reportFor([header({
      id: passage.id, title: passage.title, coordinates: [passage.id],
      content: passage.cleanedContent,
    })]);
    incoming.chapters[0].topics[0].id = target.topicId;
    incoming.chapters[0].topics[0].title = target.topicTitle;
    report = api.mergeOutlinePhase4TopicIntoReport(report, target, incoming, 'completed', {
      requireSourceEvidence: true, matchedSourceSections: [passage],
      targetTopicKeys: index === 0 ? ['0:1'] : [],
    });
  }
  assert.equal(report.progress.completedTopics, 2);
  assert.equal(api.isOutlinePhase4ReportComplete(report), true);
  assert.ok(report.progress.tasks.every(task => task.status === 'completed'));
  assert.equal(api.phase4Review(report, {}).analysis.canApprove, true);
});

test('unanchored edits clear stale source-match certification and recalculate completion', () => {
  const existing = reportFor([header({ sourceMatchId: source.id })]);
  existing.progress = { status: 'completed', completedTopics: 1, totalTopics: 1, tasks: [] };
  const incoming = parse(reportFor([header({ content: 'This section covers roots.' })]));
  const merged = api.mergeEditedPhase4Report(existing, incoming);
  assert.equal(merged.chapters[0].topics[0].headers[0].sourceMatchId, undefined);
  assert.equal(merged.progress.completedTopics, 0);
  assert.equal(merged.progress.status, 'paused');
  assert.equal(api.isOutlinePhase4ReportComplete(merged), false);
});

test('recovery summaries do not invite approval or claim source-language content was authored', () => {
  const text = api.formatDeterministicPhase4Bubble(api.buildDeterministicPhase4FromPhase3Report(phase3));
  assert.match(text, /pending|incomplete|retry/i);
  assert.doesNotMatch(text, /click \*\*Approve\*\*|with source-language content/i);
});

test('review approval and mapped-topic counts reject incomplete content even with stale progress', () => {
  const report = {
    ...reportFor([header({ content: '' })]),
    progress: { status: 'completed', completedTopics: 1, totalTopics: 1, tasks: [] },
  };
  const result = api.phase4Review(report, {});
  assert.equal(result.analysis.canApprove, false);
  assert.equal(result.analysis.stats.find(s => s.label === 'Topics mapped').count, 0);
  assert.ok(result.review.report.warnings.some(w => /missing instructional content/i.test(w)));
});

test('reconstructed Phase 4 headers do not invent textbook provenance or five-part analysis', () => {
  const reconstructed = api.synthesizePhase4ReportFromPhase5Report({
    unitId: 'u', unitTitle: 'Plants', summary: [],
    chapters: [{ id: 'c', chapter: 'Plant Parts', topics: [{
      id: 't', title: 'Roots', segments: [{
        id: 's', title: 'Roots', content: source.cleanedContent,
        comment: 'Generate questions on roots.',
      }],
    }] }],
  });
  const reconstructedHeader = reconstructed.chapters[0].topics[0].headers[0];
  assert.equal(reconstructedHeader.sourceType, 'synthesized');
  assert.equal(reconstructedHeader.hasAllFiveParts, false);
  assert.equal(reconstructedHeader.sourceMatchId, undefined);
});

test('topic-focused refinement from a large multi-topic chapter section (and sentences ending in quotes) succeeds without false-positive errors', () => {
  const fillerActivities = Array.from(
    { length: 18 },
    (_, idx) =>
      `Classroom story paragraph ${idx + 1}: Learners sing songs about rivers, forests, sanitation, sweeping compounds, planting seedlings, recycling plastic bottles, protecting wildlife habitats, and conserving neighbourhood water bodies during community cleanup week.`,
  ).join('\n\n');
  const rmeMarkdown = [
    '# Strand 1: God, His Creation and Attributes',
    '## Sub-strand 1: God the Creator',
    'Christians, Muslims, and Traditional believers recognize God as the Supreme Creator who made heaven, earth, humankind, plants, animals, rivers, and stars.',
    'Creation shows order, wisdom, and purpose, and sacred scriptures describe everything God made as "very good."',
    fillerActivities,
  ].join('\n\n');
  const mdLines = rmeMarkdown.split('\n');
  const subStrandLine = mdLines.findIndex(line => line.startsWith('## Sub-strand 1: God the Creator'));
  const markedDocs = [
    {
      id: 'rme-b4',
      title: 'RME Basic 4 Textbook',
      heading_index: [
        { level: 1, text: 'Strand 1: God, His Creation and Attributes', position: 0 },
        { level: 2, text: 'Sub-strand 1: God the Creator', position: subStrandLine },
      ],
      markdown: rmeMarkdown,
    },
  ];

  const rmePhase3 = {
    unitId: 'unit-1',
    unitTitle: 'God, His Creation and Attributes',
    summary: [],
    chapters: [
      {
        id: 'ch-1',
        chapter: 'God and His Creation',
        description: 'Understanding God as Creator and caring for creation.',
        objectives: [],
        prerequisites: [],
        topics: [
          {
            id: 'tp-1-1',
            title: 'God as Creator of All Things',
            sourceType: 'textbook',
            coordinates: [],
          },
          {
            id: 'tp-1-2',
            title: "Care for God's Creation",
            sourceType: 'textbook',
            coordinates: [],
          },
        ],
      },
    ],
  };

  const targets = api.buildOutlinePhase4TopicTargets(rmePhase3);
  const matchedTopic1 = api.extractMatchedMarkedDocumentSectionsForTopic(targets[0], markedDocs);
  assert.equal(matchedTopic1.length, 1, 'matches richer Phase 3 Topic title to concise textbook Sub-strand heading');
  assert.equal(matchedTopic1[0].id, `rme-b4:${subStrandLine}`);

  const matchedTopic2 = api.extractMatchedMarkedDocumentSectionsForTopic(targets[1], markedDocs);
  assert.equal(matchedTopic2.length, 1, 'falls back to chapter/section body match when coordinates are absent');

  const refinedTopic1Prose =
    'Across Christian, Islamic, and Indigenous African traditions, God is worshipped as the Supreme Creator who brought the universe and every living and non-living thing into existence. Natural realms such as the sky, land, seas, plants, animals, and human beings reflect purposeful order and divine wisdom rather than chance. Sacred teachings affirm that everything God created is purposeful and called "very good."';

  const incoming = parse({
    unitId: 'unit-1',
    unitTitle: 'God, His Creation and Attributes',
    summary: [],
    chapters: [
      {
        id: 'ch-1',
        chapter: 'God and His Creation',
        topics: [
          {
            id: 'tp-1-1',
            title: 'God as Creator of All Things',
            headers: [
              {
                id: 'header-1-1-1',
                title: 'God as Creator of All Things',
                sourceType: 'textbook',
                content: refinedTopic1Prose,
                comment:
                  'Generate notes and questions establishing how the three major religions understand God as the purposeful Creator of the universe and all living things.',
              },
            ],
          },
        ],
      },
    ],
  });

  const merged = api.mergeOutlinePhase4TopicIntoReport(
    api.createOutlinePhase4SkeletonReport(rmePhase3),
    targets[0],
    incoming,
    'running',
    {
      requireSourceEvidence: true,
      matchedSourceSections: matchedTopic1,
      targetTopicKeys: ['0:1'],
    },
  );
  assert.equal(merged.progress.completedTopics, 1);
  assert.equal(merged.chapters[0].topics[0].headers[0].content, refinedTopic1Prose);
  assert.equal(merged.chapters[0].topics[0].headers[0].sourceMatchId, `rme-b4:${subStrandLine}`);
});

test('Phase 4 skeleton and topic merge strictly preserve teacher-crafted Phase 3 topic titles per chapter', () => {
  const stalePhase4 = {
    unitId: 'unit-stable',
    unitTitle: 'Plants',
    summary: [],
    chapters: [
      {
        id: 'chapter-stable',
        chapter: 'Plant Parts',
        topics: [
          {
            id: 'topic-1-1',
            title: 'Old AI Topic Title',
            headers: [header()],
          },
        ],
      },
    ],
  };
  const craftedPhase3 = {
    unitId: 'unit-stable',
    unitTitle: 'Plants',
    summary: [],
    chapters: [
      {
        id: 'chapter-stable',
        chapter: 'Plant Parts',
        description: 'Plant structures.',
        objectives: [],
        prerequisites: [],
        topics: [
          { id: 'topic-1-1', title: 'My Custom Root Absorption Topic', sourceType: 'textbook', coordinates: ['book:12'] },
          { id: 'topic-1-2', title: 'My Custom Leaf Photosynthesis Topic', sourceType: 'textbook', coordinates: ['book:20'] },
        ],
      },
    ],
  };

  const skeleton = api.createOutlinePhase4SkeletonReport(craftedPhase3, stalePhase4);
  assert.deepEqual(
    skeleton.chapters[0].topics.map(t => t.title),
    ['My Custom Root Absorption Topic', 'My Custom Leaf Photosynthesis Topic'],
  );
  assert.equal(
    skeleton.chapters[0].topics[0].headers.length,
    0,
    'positional topic-1-1 must not inherit headers from a differently titled stale Phase 4 topic',
  );

  const targets = api.buildOutlinePhase4TopicTargets(craftedPhase3);
  const aiAttemptedRename = parse({
    unitId: 'unit-stable',
    unitTitle: 'Plants',
    summary: [],
    chapters: [
      {
        id: 'chapter-stable',
        chapter: 'AI Renamed Chapter',
        topics: [
          {
            id: 'topic-1-1',
            title: 'AI Invented Topic Name',
            headers: [
              header({
                content:
                  'Roots take up water and dissolved minerals from the soil and anchor the plant firmly in the ground.',
              }),
            ],
          },
        ],
      },
    ],
  });
  const merged = api.mergeOutlinePhase4TopicIntoReport(
    skeleton,
    targets[0],
    aiAttemptedRename,
    'running',
    {
      requireSourceEvidence: true,
      matchedSourceSections: [source],
      targetTopicKeys: ['0:1'],
    },
  );
  assert.equal(merged.chapters[0].chapter, 'Plant Parts');
  assert.equal(merged.chapters[0].topics[0].title, 'My Custom Root Absorption Topic');
  assert.equal(merged.chapters[0].topics[1].title, 'My Custom Leaf Photosynthesis Topic');
});
