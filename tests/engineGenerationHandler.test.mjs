import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
const bundle = await build({ stdin: { contents: "export * from './src/utils/engineGenerationHandler'; export { createDemoReview, createReviewSample } from './src/utils/engineReview';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', write: false });
const { createEngineGenerationHandler, createDemoReview, createReviewSample } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
const revision = 'a'.repeat(32);
const targetId = '66666666-6666-4666-8666-666666666666';
const input = stage => ({ requestId: '77777777-7777-4777-8777-777777777777', stage, targetId, expectedRevision: revision, prompt: 'Clarify the explanation.', model: 'gemini-3.8-flash', context: createDemoReview().context });
const request = body => new Request('https://example.test', { method: 'POST', body: JSON.stringify(body) });
const output = stage => {
  const sample = createReviewSample(stage);
  return JSON.stringify({ after: sample.after, report: { summary: ['Clarified the explanation.'], changes: [{ title: 'Clarification', description: 'Updated the explanation.', reason: 'Improve understanding.', action: 'updated', path: [] }], warnings: [] } });
};
function setup(options = {}) {
  const calls = { read: 0, reserve: 0, generate: 0 };
  const handler = createEngineGenerationHandler({
    enabled: () => options.enabled ?? true,
    authenticate: async () => options.signedOut ? null : {
      model: async modelId => {
        if (options.catalogueError) throw new Error('Unavailable');
        if (options.modelMissing || !['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.1-pro-preview', 'gemini-4-argon', 'gpt-6-sol', 'gpt-5', 'gpt-5-mini'].includes(modelId)) return null;
        return { model_id: modelId, label: 'Test model', provider: modelId.startsWith('gpt-') ? 'openai' : 'google-vertex', location: 'global', max_output_tokens: 32768, timeout_ms: 120000, enabled: true };
      },
      read: async body => { calls.read++; if (options.denied) throw new Error('Denied'); return { targetId, revision: options.revision ?? revision, value: createReviewSample(body.stage).before }; },
      source: async () => { if (options.sourceError) throw new Error('Source denied'); return options.source ?? {}; },
      reserve: async () => { calls.reserve++; if (options.quotaError) throw new Error('Missing function'); return options.quota ?? { allowed: true }; },
      finish: options.finish,
    },
    generate: async (prompt, signal, model, settings) => { calls.generate++; return options.generate ? options.generate(prompt, signal, model, settings) : output(options.stage ?? 'Resource'); },
    timeoutMs: options.timeoutMs,
  });
  return { handler, calls };
}

test('authentication, ownership, stale baseline and disabled switch precede AI calls', async () => {
  for (const [options, status] of [[{ signedOut: true }, 401], [{ denied: true }, 403], [{ revision: 'b'.repeat(32) }, 409], [{ enabled: false }, 503]]) {
    const { handler, calls } = setup(options);
    assert.equal((await handler(request(input('Resource')))).status, status);
    assert.equal(calls.generate, 0);
    assert.equal(calls.reserve, 0);
  }
});

test('quotas and duplicate requests fail closed before billable generation', async () => {
  for (const [options, status] of [[{ quota: { allowed: false, reason: 'limit' } }, 429], [{ quota: { allowed: false, reason: 'duplicate' } }, 409], [{ quotaError: true }, 503]]) {
    const { handler, calls } = setup(options);
    assert.equal((await handler(request(input('Resource')))).status, status);
    assert.equal(calls.generate, 0);
  }
});

test('requests already cancelled never reserve quota or call AI', async () => {
  const { handler, calls } = setup();
  const controller = new AbortController();
  controller.abort();
  const response = await handler(new Request('https://example.test', { method: 'POST', body: JSON.stringify(input('Resource')), signal: controller.signal }));
  assert.equal(response.status, 408);
  assert.equal(calls.reserve, 0);
  assert.equal(calls.generate, 0);
});

test('source permission errors fail before quota and authorized source grounds the prompt', async () => {
  const denied = setup({ sourceError: true });
  assert.equal((await denied.handler(request(input('Resource')))).status, 403);
  assert.equal(denied.calls.reserve, 0);
  assert.equal(denied.calls.generate, 0);
  const grounded = setup({ source: { partSource: 'Authorized lesson explanation' }, generate: prompt => {
    assert.ok(prompt.includes('Authorized lesson explanation'));
    return output('Resource');
  } });
  assert.equal((await grounded.handler(request(input('Resource')))).status, 200);
});

test('all six stages return validated proposals with captured target and revision', async () => {
  for (const stage of ['Resource', 'Practice', 'Quiz', 'Present', 'Lesson', 'Outline']) {
    const { handler, calls } = setup({ stage });
    const response = await handler(request(input(stage)));
    assert.equal(response.status, 200, stage);
    const body = await response.json();
    assert.equal(body.targetId, targetId);
    assert.equal(body.revision, revision);
    assert.equal(body.stage, stage);
    assert.deepEqual(body.after, createReviewSample(stage).after);
    assert.equal(calls.generate, 1);
    assert.equal(calls.reserve, 1);
  }
});

test('malformed JSON, bad stage data, title edits and incomplete reports are blocked server-side', async () => {
  for (const raw of ['```json\n{}\n```', JSON.stringify({ after: null, report: {} }),
    JSON.stringify({ ...JSON.parse(output('Resource')), after: { ...createReviewSample('Resource').after, title: 'Unauthorized title edit' } }),
    JSON.stringify({ after: createReviewSample('Resource').after, report: { summary: ['Changed'], changes: [], warnings: [] } }),
    JSON.stringify({ ...JSON.parse(output('Resource')), targetId: 'attacker' })]) {
    const { handler } = setup({ generate: () => raw });
    assert.equal((await handler(request(input('Resource')))).status, 422);
  }
});

test('request validation rejects injected metadata, unsupported models and excessive bodies', async () => {
  const { handler, calls } = setup();
  for (const body of [{ ...input('Resource'), before: {} }, { ...input('Resource'), model: 'unapproved-model' }, { ...input('Resource'), prompt: '' }]) {
    assert.equal((await handler(request(body))).status, 400);
  }
  assert.equal((await handler(request({ ...input('Resource'), prompt: 'x'.repeat(200000) }))).status, 413);
  assert.equal(calls.read, 0);
  assert.equal(calls.generate, 0);
});

test('model errors and timeouts never retry or return secret error details', async () => {
  const failed = setup({ generate: () => { throw new Error('secret credentials'); } });
  const response = await failed.handler(request(input('Resource')));
  assert.equal(response.status, 502);
  assert.ok(!(await response.text()).includes('secret credentials'));
  assert.equal(failed.calls.generate, 1);
  let receivedSignal;
  const timed = setup({ timeoutMs: 5, generate: (_, signal) => { receivedSignal = signal; return new Promise(() => {}); } });
  assert.equal((await timed.handler(request(input('Resource')))).status, 504);
  assert.equal(receivedSignal.aborted, true);
  assert.equal(timed.calls.generate, 1);
});

test('legacy generation files authenticate, use caller-scoped DB access and enforce quotas', () => {
  for (const name of ['gemini-chat', 'aura-generate-chapter-ai', 'aura-generate-lesson-content', 'aura-generate-practice-questions', 'aura-generate-lesson-script', 'aura-generate-audio', 'aura-generate-bibliography']) {
    const source = readFileSync(`src/app/supabase/functions/${name}/index.ts`, 'utf8');
    assert.match(source, /client\.auth\.getUser\(\)/);
    assert.match(source, /caller\.rpc\('aura_generation_reserve'/);
    assert.ok(!source.includes('SUPABASE_SERVICE_ROLE_KEY'));
    if (['aura-generate-audio', 'aura-generate-bibliography'].includes(name)) assert.match(source, /maxRetries: 0/);
    else assert.match(source, /retryOptions: \{ attempts: 1 \}/);
  }
  const entry = readFileSync('src/app/supabase/functions/engine-generate/index.ts', 'utf8');
  assert.ok(!entry.includes('.update('));
  assert.match(entry, /ENGINE_AI_ENABLED/);
  const deployed = readFileSync('supabase/functions/engine-generate/index.ts', 'utf8');
  assert.ok(!deployed.includes('_shared/'));
  assert.ok(!deployed.includes('../../../../utils/'));
});

test('records provider measurements and validation outcomes, including failed outputs', async () => {
  for (const valid of [true, false]) {
    const records = [];
    const { handler } = setup({ generate: async () => ({ text: valid ? output('Resource') : 'invalid', usage: { totalTokenCount: 120 } }),
      finish: async (...args) => records.push(args) });
    assert.equal((await handler(request(input('Resource')))).status, valid ? 200 : 422);
    assert.equal(records.length, 1);
    assert.equal(records[0][1], valid ? 'validated' : 'invalid_output');
    assert.deepEqual(records[0][3], { totalTokenCount: 120 });
  }
});

test('catalogue-approved Google and OpenAI models route exactly as requested', async () => {
  for (const model of ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.1-pro-preview', 'gemini-4-argon', 'gpt-6-sol', 'gpt-5', 'gpt-5-mini']) {
    const finishes = [];
    const { handler } = setup({ generate: async (_prompt, _signal, selected, settings) => {
      assert.equal(selected, model);
      assert.equal(settings.model_id, model);
      assert.equal(settings.provider, model.startsWith('gpt-') ? 'openai' : 'google-vertex');
      assert.equal(settings.location, 'global');
      assert.equal(settings.max_output_tokens, 32768);
      return output('Resource');
    }, finish: async (...args) => finishes.push(args) });
    assert.equal((await handler(request({ ...input('Resource'), model }))).status, 200);
    assert.equal(finishes[0][4], model);
  }
  const { handler, calls } = setup();
  assert.equal((await handler(request({ ...input('Resource'), model: 'arbitrary-model' }))).status, 400);
  assert.equal(calls.generate, 0);
  assert.equal(calls.reserve, 0);
});

test('disabled or missing catalogue models fail before quota and provider', async () => {
  for (const options of [{ modelMissing: true }, { catalogueError: true }]) {
    const { handler, calls } = setup(options);
    assert.equal((await handler(request(input('Resource')))).status, options.modelMissing ? 400 : 503);
    assert.equal(calls.reserve, 0);
    assert.equal(calls.generate, 0);
  }
});

test('auto-heals string report.summary/warnings and preserves existing before IDs when AI mints new IDs in-place', async () => {
  const practiceSample = createReviewSample('Practice');
  const existingId = practiceSample.before[0].id;
  assert.equal(existingId, 'review-question-1');

  const rawWithStringSummaryAndReplacedId = JSON.stringify({
    after: {
      questions: [
        {
          id: 'q_item_1',
          index_id: 99,
          type: 'Understand',
          question: 'What is the place value of {3} in $4358$?',
          options: ['A) 3', 'B) 30', 'C) 300', 'D) 3000'],
          correctAnswer: 2,
          explanation: 'The digit 3 is in the hundreds column, representing 300.',
          imageUrl: null,
        },
        {
          id: 'q_item_2',
          index_id: 100,
          type: 'Remember',
          question: 'True or False: In $4358$, the digit {4} is in the thousands place.',
          options: ['True', 'False'],
          correctAnswer: 0,
          explanation: 'The digit 4 is in the thousands column, so it represents 4000.',
          imageUrl: null,
        },
      ],
    },
    report: {
      summary: 'Generated 2 new practice questions covering place value.',
      changes: [
        {
          title: 'Generated Practice Questions',
          description: 'Added place value questions.',
          reason: 'Fulfill user request.',
          action: 'updated',
          path: [],
        },
      ],
      warnings: 'None',
    },
  });

  const { handler } = setup({
    stage: 'Practice',
    generate: () => rawWithStringSummaryAndReplacedId,
  });

  const response = await handler(request(input('Practice')));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.after.length, 2);
  assert.equal(body.after[0].id, existingId);
  assert.equal(body.after[1].id, 'q_item_2');
  assert.deepEqual(body.after[0].options, ['3', '30', '300', '3000']);
  assert.deepEqual(body.report.summary, ['Generated 2 new practice questions covering place value.']);
  assert.deepEqual(body.report.warnings, []);
});

test('normalizes Bloom type aliases/casing in phase === ai and preserves untouched legacy questions without type during surgical edits', async () => {
  const legacyBefore = [
    {
      id: 'legacy-q-1',
      index_id: 1,
      question: 'What is $2 + 2$?',
      options: ['3', '4', '5', '6'],
      correctAnswer: 1,
      explanation: '2 plus 2 equals 4.',
    },
    {
      id: 'legacy-q-2',
      index_id: 2,
      question: 'What is $3 \\times 3$?',
      options: ['6', '8', '9', '12'],
      correctAnswer: 2,
      explanation: '3 times 3 equals 9.',
    },
  ];

  // Surgical edit: legacy-q-1 is untouched (no `type`), legacy-q-2 is updated and given a Bloom alias ("3. Applying")
  const surgicalRaw = JSON.stringify({
    after: [
      {
        id: 'legacy-q-1',
        index_id: 1,
        question: 'What is $2 + 2$?',
        options: ['3', '4', '5', '6'],
        correctAnswer: 1,
        explanation: '2 plus 2 equals 4.',
      },
      {
        id: 'legacy-q-2',
        index_id: 2,
        type: '3. Applying',
        question: 'What is $3 \\times 3$?',
        options: ['6', '8', '9', '12'],
        correctAnswer: 2,
        explanation: 'Three groups of three equal nine ($3 \\times 3 = 9$).',
      },
    ],
    report: {
      summary: ['Updated question 2 explanation and set Bloom level.'],
      changes: [
        {
          title: 'Updated Question 2',
          description: 'Clarified explanation.',
          reason: 'Surgical edit.',
          action: 'updated',
          path: [1],
        },
      ],
      warnings: [],
    },
  });

  const handler = createEngineGenerationHandler({
    enabled: () => true,
    authenticate: async () => ({
      model: async modelId => ({
        model_id: modelId,
        label: 'Test model',
        provider: 'google-vertex',
        location: 'global',
        max_output_tokens: 32768,
        timeout_ms: 120000,
        enabled: true,
      }),
      read: async () => ({ targetId, revision, value: structuredClone(legacyBefore) }),
      source: async () => ({}),
      reserve: async () => ({ allowed: true }),
    }),
    generate: async () => surgicalRaw,
  });

  const response = await handler(request(input('Practice')));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.after[0].type, undefined);
  assert.equal(body.after[1].type, 'Apply');
});
