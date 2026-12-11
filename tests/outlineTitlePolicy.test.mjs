import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
const bundle = await build({
  stdin: {
    contents: `
      export * from './src/utils/OutlinePrompts/Framework/shared';
      export * from './src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase5_Prompt';
      export * from './src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase5_Prompt';
      export * from './src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase5_Edit_Prompt';
      export { parseOutlinePhase4Mapping, parseOutlinePhase5Segmentation, resolveTopicPlannedSegments } from './src/utils/engineRequestHandler';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});
const api = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

test('title refinement preserves curriculum nouns that can also be action words', () => {
  for (const title of ['Design and Technology', 'State Symbols', 'State of Matter']) {
    assert.equal(api.needsObjectiveSegmentTitleRefinement(title), false, title);
    assert.equal(api.refineObjectiveStatementToSegmentTitle(title), title);
    assert.equal(api.refineObjectiveStatementToSegmentTitle(`Identify ${title}`), title);
  }
  assert.equal(api.refineObjectiveStatementToSegmentTitle('Design a Simple Circuit'), 'Simple Circuit');
  assert.equal(api.refineObjectiveStatementToSegmentTitle('State the Properties of Matter'), 'Properties of Matter');
});

test('learner wrappers do not leave dangling prepositions', () => {
  for (const input of ['Understanding of Fractions', 'Understanding Fractions', 'Learning About Fractions']) {
    assert.equal(api.refineObjectiveStatementToSegmentTitle(input), 'Fractions');
  }
});

test('coordinated instructional verbs are removed for words and ampersands', () => {
  for (const conjunction of ['and', 'or', '&']) {
    const title = `Parts of God’s Creation ${conjunction} Analyze Their Importance`;
    assert.equal(api.needsObjectiveSegmentTitleRefinement(title), true);
    const expected = `Parts of God’s Creation ${conjunction} Their Importance`;
    assert.equal(api.refineObjectiveStatementToSegmentTitle(title), expected);
    assert.equal(
      api.sanitizeSegmentTitleWithOptionalPrefix(`Segment 1.2.1: ${title}`),
      `Segment 1.2.1: ${expected}`,
    );
    assert.equal(api.sanitizeSegmentTitleWithOptionalPrefix(expected), expected);
  }
});

test('Phase 4 and 5 bubbles use the same title policy and retain segment numbering', () => {
  for (const phase of [4, 5]) {
    const key = phase === 4 ? 'plannedSegments' : 'segments';
    const payload = {
      phase, mode: 'input_empty', status: 'awaiting_review', heading: 'Creation',
      overview: 'The parts of creation.', nextActionPrompt: 'Review.',
      chaptersTree: [{
        chapterTitle: 'Chapter 1: Creation',
        topics: [{ topicTitle: 'Topic 1.2: God’s Creation', [key]: [
          'Segment 1.2.1: Parts of God’s Creation & Analyze Their Importance',
        ] }],
      }],
    };
    const parsed = api[`parsePhase${phase}MessageBubble`](
      `<aura_message_bubble>${JSON.stringify(payload)}</aura_message_bubble>`,
    );
    assert.match(parsed.markdown, /Segment 1\.2\.1: Parts of God’s Creation & Their Importance/);
    assert.doesNotMatch(parsed.markdown, /\bAnalyze\b/);
  }
});

test('Phase 5 letters match the six UI options, with explicit mode IDs taking precedence', () => {
  for (const [index, mode] of ['planned', 'objectives', 'sections', 'headers', 'custom', 'other'].entries()) {
    assert.equal(api.detectPhase5OptionMode(`Use option ${String.fromCharCode(65 + index)}`), mode);
    assert.equal(api.detectPhase5OptionMode(`selectPhase5Mode:${mode}:Creation`), mode);
  }
  assert.equal(api.detectPhase5OptionMode('selectPhase5Mode:headers:Creation, not option B'), 'headers');
});

test('Phase 5 prompts consistently refine invalid titles while preserving identity and meaning', () => {
  const context = { targetSnapshot: { subjectName: 'Science', className: 'Basic 4' } };
  for (const buildPrompt of [api.buildPhase5EmptyPrompt, api.buildPhase5ExistingPrompt, api.buildPhase5EditPrompt]) {
    const prompt = buildPrompt(context);
    assert.doesNotMatch(prompt, /Responsible Actions to Protect and Sustain the Environment/);
    assert.doesNotMatch(prompt, /Preserve the exact \*\*Segment Title|custom Segment titles.*verbatim/);
    assert.match(prompt, /Preserve.*IDs/);
    assert.match(prompt, /Environmental Protection and Sustainability/);
    assert.match(prompt, /Basic 4/);
  }
});

test('report parsers refine titles without rewriting objective analysis, source links, or content', () => {
  const title = 'Parts of God’s Creation & Analyze Their Importance';
  const analysis = 'Identify parts of God’s creation and analyze their importance.';
  const content = 'The sun gives light. Plants provide food and shelter.';
  const expected = 'Parts of God’s Creation & Their Importance';
  const segment = { id: 'segment-stable', title, analysis, sourceHeaderIds: ['source:12'] };
  const topic = {
    id: 'topic-stable', title: 'God’s Creation',
    headers: [{ id: 'source:12', title: 'Creation', content, comment: 'Generate questions about creation.', sourceType: 'textbook' }],
    plannedSegments: [segment],
    segments: [{ ...segment, content, comment: 'Generate questions about creation.' }],
  };
  for (const phase of [4, 5]) {
    const tag = phase === 4 ? 'aura_phase4_mapping' : 'aura_phase5_segmentation';
    const report = api[phase === 4 ? 'parseOutlinePhase4Mapping' : 'parseOutlinePhase5Segmentation'](
      `<${tag}>${JSON.stringify({
        unitId: 'unit-stable', unitTitle: 'Creation',
        chapters: [{ id: 'chapter-stable', chapter: 'Creation', topics: [topic] }],
      })}</${tag}>`,
    );
    assert.ok(report);
    const parsedTopic = report.chapters[0].topics[0];
    const parsed = phase === 4 ? parsedTopic.plannedSegments[0] : parsedTopic.segments[0];
    assert.equal(parsed.title, expected);
    assert.equal(parsed.id, segment.id);
    assert.equal(parsed.analysis, analysis);
    assert.deepEqual(parsed.sourceHeaderIds, segment.sourceHeaderIds);
    assert.equal(phase === 4 ? parsedTopic.headers[0].content : parsed.content, content);
  }
  const resolved = api.resolveTopicPlannedSegments({
    ...topic, plannedSegments: [{ ...segment, userSpecified: true }],
  });
  assert.equal(resolved[0].title, expected);
  assert.equal(resolved[0].analysis, analysis);
});

test('shared section policy requests evidence rather than both requiring and omitting sections', () => {
  assert.doesNotMatch(api.PHASE1_CARD_SECTIONS_RULE, /omit `sections`/);
  assert.match(api.PHASE1_CARD_SECTIONS_RULE, /missing evidence/);
  assert.match(api.PHASE1_CARD_SECTIONS_RULE, /2 <= sections.length <= 5/);
});
