import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');

const bundle = await build({
  stdin: {
    contents: `export * from './src/utils/presenterJson';`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});

const { buildPresenterDeck, unwrapPresenterContent } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

test('Presenter turns a slides array into a titled deck', () => {
  const deck = buildPresenterDeck({
    presentationTitle: 'Water Cycle',
    subtitle: 'Science',
    slides: [
      { title: 'Evaporation', summary: 'Water becomes vapour.' },
      { heading: 'Condensation', summary: 'Clouds form.' },
    ],
  });

  assert.equal(deck.title, 'Water Cycle');
  assert.equal(deck.eyebrow, 'Science');
  assert.deepEqual(deck.slides.map(slide => slide.title), ['Evaporation', 'Condensation']);
});

test('Presenter accepts top-level arrays, objects, and primitive JSON', () => {
  assert.deepEqual(
    buildPresenterDeck([{ name: 'First' }, 2]).slides.map(slide => slide.title),
    ['First', 'Slide 2'],
  );
  assert.deepEqual(
    buildPresenterDeck({ introduction: 'Hello', key_facts: [1, 2] }).slides.map(slide => slide.title),
    ['Introduction', 'Key facts'],
  );
  assert.equal(buildPresenterDeck(true).slides[0].value, true);
});

test('Presenter unwraps known presentation content containers', () => {
  const content = { notes: [{ title: 'Key idea', points: ['One'] }] };
  assert.equal(unwrapPresenterContent({ contents: content }), content);
  assert.equal(unwrapPresenterContent({ presentation: content }), content);
  assert.equal(unwrapPresenterContent({ content }), content);
});

test('Presenter turns the Import Presentation objectives format into segment slides', () => {
  const deck = buildPresenterDeck({
    title: 'Fractions',
    objectives: [
      { index: 2, notes: [{ title: 'Equal parts', points: ['A whole is divided equally.'] }] },
      { index: 5, contents: { videos: [{ title: 'Worked example' }] } },
    ],
  });

  assert.equal(deck.title, 'Fractions');
  assert.deepEqual(deck.slides.map(slide => slide.title), ['Segment 2', 'Segment 5']);
  assert.equal(unwrapPresenterContent(deck.slides[1].value).videos[0].title, 'Worked example');
});
