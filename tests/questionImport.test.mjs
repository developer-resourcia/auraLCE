import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
const bundle = await build({
  stdin: {
    contents: `
      export * from './src/app/utils/questionImport';
      export { QUESTION_IMPORT_SAMPLE } from './src/utils/importFormats';
      export { toQuestionRowPatch, toDraftQuestion } from './src/utils/questionSchema';
      export { validateEngineJson } from './src/utils/engineValidation';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, platform: 'node', format: 'esm', write: false,
});
const api = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);
const question = {
  type: 'Understand',
  question: 'Roots absorb water from the soil.',
  options: ['True', 'False'],
  correctAnswer: 0,
  explanation: 'Roots absorb water.',
};
const parse = (value, options) => api.parseQuestionsJson(JSON.stringify(value), options);

test('current question JSON works for both main Practice and Quiz storage without adding blank options', () => {
  for (const mode of ['Practice', 'Quiz']) {
    const imported = parse([question]);
    assert.deepEqual(imported[0].options, ['True', 'False']);
    assert.equal(imported[0].type, 'Understand');
    const { patch } = api.toQuestionRowPatch(mode, { questions: imported, timelimit: 20 });
    api.validateEngineJson(mode, patch.questions, 'stored');
    assert.equal(patch.questions[0].correctAnswer, 0);
    assert.deepEqual(patch.questions[0].options, question.options);
    assert.equal(patch.questions[0].index_id, 1);
  }
  assert.equal(api.parseQuestionsJson(api.QUESTION_IMPORT_SAMPLE).length, 1);
});

test('manual imports accept the question wrappers returned by the current AI and Engine flows', () => {
  for (const key of ['questions', 'practiceQuestions', 'quizQuestions', 'mcqs', 'items', 'data', 'after']) {
    const value = key === 'after'
      ? { before: [], after: [question], summary: 'New questions' }
      : { [key]: [question] };
    assert.equal(parse(value)[0].question, question.question, key);
  }
  assert.equal(parse(question)[0].question, question.question);
});

test('nullable optional fields in main-editor exports do not prevent re-import', () => {
  const [imported] = parse([{ ...question, imageUrl: null, explanation: null }]);
  assert.equal(imported.imageUrl, '');
  assert.equal(imported.explanation, '');
  assert.deepEqual(imported.options, question.options);
  assert.equal(imported.correctAnswer, 0);
});

test('one-chapter bank exports can be imported without flattening unrelated fields', () => {
  const chapters = [{ id: 'chapter-1', chapter: 'Plant Roots', timelimit: 15, questions: [question] }];
  for (const payload of [
    chapters[0], chapters, { chapters }, [{ unit: 'Plants', chapters }],
    { units: [{ id: 'unit-1', unit: 'Plants', chapters }] },
  ]) {
    assert.equal(parse(payload)[0].question, question.question);
  }
});

test('multi-chapter exports select only the requested chapter and reject ambiguity', () => {
  const payload = {
    units: [{
      id: 'unit-1', unit: 'Plants', chapters: [
        { id: 'chapter-1', chapter: 'Roots', questions: [question] },
        { id: 'chapter-2', chapter: 'Leaves', questions: [{ ...question, question: 'Leaves absorb sunlight.' }] },
      ],
    }],
  };
  const imported = parse(payload, { unitId: 'unit-1', chapterId: 'chapter-2', chapterTitle: 'Leaves' });
  assert.equal(imported.length, 1);
  assert.equal(imported[0].question, 'Leaves absorb sunlight.');
  assert.throws(() => parse(payload), /multiple chapters|select.*chapter/i);
  assert.throws(() => parse(payload, { chapterId: 'missing' }), /chapter/i);
  assert.equal(parse({
    chapters: payload.units[0].chapters.map(({ id, ...chapter }) => chapter),
  }, { chapterTitle: 'Leaves' })[0].question, 'Leaves absorb sunlight.');
});

test('conflicting wrappers and invalid answer keys fail rather than choosing or correcting silently', () => {
  assert.throws(() => parse({ questions: [question], after: [{ ...question, correctAnswer: 1 }] }), /conflict|ambiguous|multiple.*lists/i);
  for (const correctAnswer of [-1, 2, 'A', '1', null]) {
    assert.throws(() => parse([{ ...question, correctAnswer }]), /correctAnswer/);
  }
  assert.throws(() => parse([{ ...question, options: { A: 'True', B: 'False' } }]), /options/);
  assert.throws(() => parse([{ ...question, type: 'Not a Bloom level' }]), /type/);
  assert.throws(() => parse({ before: [question] }), /No questions/);
});

test('JSON repair, Bloom normalization, and non-Bloom imports remain compatible', () => {
  const value = JSON.stringify([{ ...question, type: '2.1 Interpreting' }]);
  const [imported] = api.parseQuestionsJson(`\`\`\`json\n${value}\n\`\`\``);
  assert.equal(imported.type, 'Understand');
  assert.equal(api.parseQuestionsJson(value, { allowBloomType: false })[0].type, undefined);
  assert.equal(api.parseQuestionsJson(JSON.stringify({ questions: [question] }))[0].correctAnswer, 0);
});

test('main question routes retain class scope for imports and returns', () => {
  for (const mode of ['practice', 'quiz']) {
    const params = { classId: 'class-1', subjectId: 'subject-1', unitId: 'unit-1', chapterId: 'chapter-1' };
    assert.equal(api.questionBankPath(params, mode), `/classes/class-1/subjects/subject-1/${mode}/unit-1/chapter-1`);
    assert.equal(api.questionBankPath({ ...params, classId: undefined }, mode), `/subjects/subject-1/${mode}/unit-1/chapter-1`);
  }
});

test('navigation imports are applied exactly once to the final database load', () => {
  const existing = [{ id: 'existing', question: 'Existing' }];
  const imported = [{ id: 'imported', question: 'Imported' }];
  const append = api.readNavigationQuestionImport({ importedQuestions: imported, importMode: 'append' });
  const replace = api.readNavigationQuestionImport({ importedQuestions: imported, importMode: 'replace' });
  assert.deepEqual(api.applyNavigationQuestionImport(existing, append).map(q => q.question), ['Existing', 'Imported']);
  assert.deepEqual(api.applyNavigationQuestionImport(existing, replace).map(q => q.question), ['Imported']);
  assert.deepEqual(api.applyNavigationQuestionImport(existing, null), existing);
  assert.equal(api.readNavigationQuestionImport({ importedQuestions: [] }), null);
});
