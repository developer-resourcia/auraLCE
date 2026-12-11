import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, RouterProvider, Outlet } from 'react-router';
import { PracticeDetail } from '../../src/app/components/PracticeDetail';
import { QuizBankPage } from '../../src/app/components/QuizBankPage';
import { ImportPracticeQuestionsPage } from '../../src/app/components/ImportPracticeQuestionsPage';
import { ImportQuizBankPage } from '../../src/app/components/ImportQuizBankPage';

// Supabase and the unrelated AI-persona picker are mocked by the test bundler.
// The authoring screens, import screens, parser, routing, and save handlers are real.
const scope = window as any;
const check = (condition: unknown, message: string) => {
  if (!condition) throw new Error(message);
};
const waitFor = async (condition: () => unknown, message: string) => {
  for (let attempt = 0; attempt < 150; attempt++) {
    if (condition()) return;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  throw new Error(message);
};
const button = (label: string) => Array.from(document.querySelectorAll<HTMLButtonElement>('button'))
  .find(element => element.textContent?.trim() === label);
const click = (element: HTMLElement | undefined | null, message: string) => {
  check(element, message);
  element!.click();
};
const currentQuestionTexts = () => Array.from(document.querySelectorAll<HTMLTextAreaElement>(
  '[data-practice-questions] textarea, [data-quizbank-questions] textarea',
)).map(element => element.value);
const hasQuestion = (text: string) => currentQuestionTexts().includes(text);

const question = (text: string, id = 'q_imported') => ({
  id, type: 'Understand', question: text, imageUrl: null,
  options: ['True', 'False'], correctAnswer: 1, explanation: null,
});
const rows: Record<string, any> = {};
const writes: { table: string; value: any }[] = [];
const readCounts: Record<string, number> = {};
scope.__questionImportDb = {
  from(table: string) {
    let operation = 'select';
    let value: any;
    const readNumber = operation === 'select' &&
      (table === 'Aura_Practice' || table === 'Aura_QuizBank')
      ? (readCounts[table] = (readCounts[table] ?? 0) + 1)
      : 0;
    const run = () => {
      if (table === 'Aura_Chapters') return {
        data: {
          title: 'Plant Roots', description: '', objectives: [], prerequisites: [], contents: null,
          Units: { title: 'Plants', Subjects: { name: 'Science', grade: 'Basic 4' } },
        }, error: null,
      };
      if (table === 'Published_Practice') return { data: { id: 'published' }, error: null };
      if (operation !== 'select') {
        rows[table] = { id: rows[table]?.id ?? `row-${table}`, ...rows[table], ...structuredClone(value) };
        writes.push({ table, value: structuredClone(value) });
      }
      return { data: rows[table] ?? null, error: null };
    };
    const finish = async () => {
      // Strict Mode starts each load effect twice. Make the earlier database
      // response arrive last to reproduce the real rollback race.
      if (operation === 'select' && readNumber) {
        await new Promise(resolve => setTimeout(resolve, readNumber % 2 === 1 ? 140 : 5));
      }
      return run();
    };
    const query: any = {
      select: () => query,
      eq: () => query,
      update: (next: any) => { operation = 'update'; value = next; return query; },
      insert: (next: any) => { operation = 'insert'; value = next; return query; },
      upsert: (next: any) => { operation = 'upsert'; value = next; return query; },
      single: finish,
      maybeSingle: finish,
      then: (resolve: any, reject: any) => finish().then(resolve, reject),
    };
    return query;
  },
  functions: {
    invoke: async () => ({ data: { text: scope.__nextQuestionAiResponse }, error: null }),
  },
};

let root: Root | undefined;
const context = { setTitlebarSlot: () => {} };
const mount = (mode: 'practice' | 'quiz') => {
  root?.unmount();
  const container = document.getElementById('root')!;
  root = createRoot(container);
  const mainPath = `/classes/class-1/subjects/subject-1/${mode}/unit-1/chapter-main`;
  const router = createMemoryRouter([{
    path: '/', element: <Outlet context={context} />, children: [{
      path: 'classes/:classId/subjects/:subjectId/practice/:unitId/:chapterId', element: <PracticeDetail />,
    }, {
      path: 'classes/:classId/subjects/:subjectId/practice/:unitId/:chapterId/import', element: <ImportPracticeQuestionsPage />,
    }, {
      path: 'classes/:classId/subjects/:subjectId/quiz/:unitId/:chapterId', element: <QuizBankPage />,
    }, {
      path: 'classes/:classId/subjects/:subjectId/quiz/:unitId/:chapterId/import', element: <ImportQuizBankPage />,
    }],
  }], { initialEntries: [mainPath] });
  root.render(<React.StrictMode><RouterProvider router={router} /></React.StrictMode>);
  return { router, mainPath };
};
const openPaste = async () => {
  click(document.querySelector('[aria-label="Download or upload questions JSON"]'), 'Main JSON menu missing');
  await waitFor(() => button('Paste JSON'), 'Paste action missing');
  click(button('Paste JSON'), 'Paste action missing');
  await waitFor(() => document.querySelector('[title="Import Questions"]'), 'Import page did not open');
};
const submitJson = async (json: unknown, replace = false) => {
  if (replace) click(button('Replace all'), 'Replace mode missing');
  const input = document.querySelector<HTMLTextAreaElement>('[data-tour="import-input"] textarea')!;
  check(input, 'JSON editor missing');
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, JSON.stringify(json));
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await waitFor(() => !document.querySelector<HTMLButtonElement>('[title="Import Questions"]')!.disabled, 'Import remained disabled');
  click(document.querySelector('[title="Import Questions"]'), 'Submit action missing');
};
const save = async (table: string, texts: string[]) => {
  const previousWrites = writes.length;
  click(document.querySelector('button[aria-label^="Save"]'), 'Main Save button missing');
  await waitFor(() => writes.length > previousWrites && texts.every(text =>
    rows[table]?.questions?.some((entry: any) => entry.question === text),
  ), `${table}: imported questions were not saved by the main editor`);
  check(rows[table].questions.length === texts.length, `${table}: wrong saved question count`);
  check(rows[table].questions.every((entry: any) => entry.options.length === 2 && entry.correctAnswer === 1),
    `${table}: option counts or answer keys changed`);
};

const run = async () => {
  const results: string[] = [];
  for (const mode of ['practice', 'quiz'] as const) {
    const table = mode === 'practice' ? 'Aura_Practice' : 'Aura_QuizBank';
    rows[table] = { id: `row-${mode}`, timelimit: 20, questions: [question('Existing question', 'q_existing')] };
    let { router, mainPath } = mount(mode);
    await waitFor(() => hasQuestion('Existing question'), `${mode}: main editor did not load`);

    await openPaste();
    check(router.state.location.pathname === `${mainPath}/import`, `${mode}: class route lost on import`);
    await submitJson({ after: [question('Pasted question')], before: [], summary: 'New bank questions' });
    await waitFor(() => hasQuestion('Pasted question'), `${mode}: paste was not applied`);
    check(router.state.location.pathname === mainPath, `${mode}: class route lost on return`);
    check(hasQuestion('Existing question'), `${mode}: append removed existing questions`);
    await save(table, ['Existing question', 'Pasted question']);

    ({ router, mainPath } = mount(mode));
    await waitFor(() => hasQuestion('Pasted question'), `${mode}: saved paste was lost on reload`);
    await openPaste();
    await submitJson({ questions: [{ ...question('Invalid question'), correctAnswer: 5 }] });
    await waitFor(() => document.body.textContent?.includes('correctAnswer'), `${mode}: invalid answer was not explained`);
    check(router.state.location.pathname === `${mainPath}/import`, `${mode}: invalid JSON navigated away`);
    check(rows[table].questions.length === 2, `${mode}: rejected JSON changed saved content`);
    await submitJson({ quizQuestions: [question('Replacement question')] }, true);
    await waitFor(() => hasQuestion('Replacement question'), `${mode}: replacement was not applied`);
    check(!hasQuestion('Pasted question') && !hasQuestion('Existing question'), `${mode}: replace retained old questions`);
    await save(table, ['Replacement question']);

    // Exercise the main editor's direct file upload path, not just the import page.
    const upload = document.querySelector<HTMLInputElement>('input[accept="application/json,.json"]')!;
    const transfer = new DataTransfer();
    transfer.items.add(new File([JSON.stringify({ practiceQuestions: [question('Uploaded question', 'q_uploaded')] })],
      'main-bank.json', { type: 'application/json' }));
    upload.files = transfer.files;
    upload.dispatchEvent(new Event('change', { bubbles: true }));
    await waitFor(() => button('Append'), `${mode}: file import confirmation missing`);
    click(button('Append'), 'File append action missing');
    await waitFor(() => hasQuestion('Uploaded question'), `${mode}: uploaded JSON was not applied`);
    await save(table, ['Replacement question', 'Uploaded question']);

    // The persona picker is stubbed; the main editor's AI response handler is real.
    scope.__nextQuestionAiResponse = JSON.stringify({ practiceQuestions: [question('AI question', 'q_uploaded')] });
    click(document.querySelector('[aria-label="Add Question"]'), 'Add Question missing');
    await waitFor(() => Array.from(document.querySelectorAll('button')).some(el => el.textContent?.includes('Generate with AI')),
      `${mode}: AI action missing`);
    click(Array.from(document.querySelectorAll('button')).find(el => el.textContent?.includes('Generate with AI')),
      'AI action missing');
    await waitFor(() => document.querySelector('[data-audit-persona-generate]'), `${mode}: persona action missing`);
    click(document.querySelector('[data-audit-persona-generate]'), 'Persona action missing');
    await waitFor(() => hasQuestion('AI question'), `${mode}: main AI handler rejected wrapped JSON`);
    await save(table, ['Replacement question', 'Uploaded question', 'AI question']);
    check(new Set(rows[table].questions.map((entry: any) => entry.id)).size === 3, `${mode}: appended IDs collide`);
    results.push(`${mode}: paste, append, replace, invalid-input safety, file upload, AI response, save and reload passed`);
  }
  root?.unmount();
  return results;
};

run().then(
  results => { document.getElementById('result')!.setAttribute('data-result', encodeURIComponent(JSON.stringify({ ok: true, results }))); },
  error => { document.getElementById('result')!.setAttribute('data-result', encodeURIComponent(JSON.stringify({ ok: false, error: String(error?.message ?? error) }))); },
);
