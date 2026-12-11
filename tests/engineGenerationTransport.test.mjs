import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
let session = { access_token: 'test-session-token' };
globalThis.__generationTransportClient = { auth: { getSession: async () => ({ data: { session }, error: null }) } };
const bundle = await build({ entryPoints: ['src/utils/engineGenerationTransport.ts'], bundle: true, platform: 'node', format: 'esm', write: false, plugins: [{ name: 'mock-client', setup(builder) {
  builder.onResolve({ filter: /supabase\/client$/ }, () => ({ path: 'client', namespace: 'mock' }));
  builder.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: 'export const supabase = globalThis.__generationTransportClient;' }));
} }] });
const { createEngineGenerationTransport } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
const input = { proposalId: 'request-id', targetId: 'target-id', stage: 'Resource', chapter: 'Chapter', context: { className: 'Class 4', subject: 'Maths', chapter: 'Chapter', segments: [] }, baseline: { targetId: 'target-id', revision: 'revision', value: { private: 'baseline-not-sent' } }, signal: new AbortController().signal };
const output = { requestId: input.proposalId, targetId: input.targetId, stage: input.stage, revision: input.baseline.revision, after: {}, report: {} };

test('transport sends authenticated target metadata without sending baseline or saving content', async () => {
  globalThis.fetch = async (url, options) => {
    assert.ok(url.endsWith('/functions/v1/engine-generate'));
    assert.equal(options.headers.Authorization, 'Bearer test-session-token');
    const body = JSON.parse(options.body);
    assert.equal(body.expectedRevision, 'revision');
    assert.equal(body.prompt, 'Clarify');
    assert.ok(!options.body.includes('baseline-not-sent'));
    assert.ok(!Object.hasOwn(body, 'before'));
    return new Response(JSON.stringify(output), { status: 200 });
  };
  assert.deepEqual(await createEngineGenerationTransport('Clarify')(input), { after: {}, report: {} });
});

test('disabled, quota, stale and invalid output responses fail without retries and attach diagnostic info', async () => {
  let calls = 0;
  for (const status of [503, 429, 409, 422, 502]) {
    globalThis.fetch = async () => {
      calls++;
      return new Response(
        JSON.stringify({
          error: status === 502 ? 'The selected model could not complete this request. No fallback model was used.' : `Blocked ${status}`,
          details: status === 502 ? 'Vertex AI 404 publisher model not found' : undefined,
        }),
        { status },
      );
    };
    let caughtError = null;
    try {
      await createEngineGenerationTransport('Clarify', 'gemini-3.1-pro-preview')(input);
    } catch (err) {
      caughtError = err;
    }
    assert.ok(caughtError instanceof Error);
    if (status === 502) {
      assert.match(caughtError.message, /No fallback model was used/);
      assert.equal(caughtError.diagnostics.httpStatus, 502);
      assert.equal(caughtError.diagnostics.endpoint, 'engine-generate');
      assert.equal(caughtError.diagnostics.requestedModel, 'gemini-3.1-pro-preview');
      assert.equal(caughtError.diagnostics.serverDetails, 'Vertex AI 404 publisher model not found');
      assert.ok(caughtError.diagnostics.probableCauses.length > 0);
    } else {
      assert.match(caughtError.message, new RegExp(`Blocked ${status}`));
      assert.equal(caughtError.diagnostics.httpStatus, status);
    }
  }
  assert.equal(calls, 5);
});

test('transport captures selected Google and OpenAI models without rewriting model_id and rejects unsupported model identifiers', async () => {
  for (const modelId of ['gemini-3.8-flash', 'gemini-3.1-pro-preview', 'gemini-4-argon', 'gpt-6-sol', 'gpt-5', 'gpt-5-mini']) {
    globalThis.fetch = async (_url, options) => {
      assert.equal(JSON.parse(options.body).model, modelId);
      return new Response(JSON.stringify(output), { status: 200 });
    };
    await createEngineGenerationTransport('Clarify', modelId)(input);
  }
  assert.throws(() => createEngineGenerationTransport('Clarify', 'arbitrary-model'), /Unsupported/);
});

test('cross-target, cross-request and stale correlation responses are rejected', async () => {
  for (const field of ['requestId', 'targetId', 'stage', 'revision']) {
    globalThis.fetch = async () => new Response(JSON.stringify({ ...output, [field]: 'different' }), { status: 200 });
    await assert.rejects(createEngineGenerationTransport('Clarify')(input), /does not match/);
  }
});

test('unsigned users never invoke generation', async () => {
  session = null;
  globalThis.fetch = async () => { throw new Error('Should not call fetch'); };
  await assert.rejects(createEngineGenerationTransport('Clarify')(input), /Sign in/);
  session = { access_token: 'test-session-token' };
});

test('chat connects only proposal transport and review approval, with cancellation and no normal draft writes', () => {
  const source = readFileSync('src/app/components/EnginePage.tsx', 'utf8');
  const send = source.slice(source.indexOf('  const confirmAndGenerate = async'), source.lastIndexOf('  const onKeyDown'));
  assert.match(send, /reviewSession\.requestProposal/);
  assert.match(send, /setReviewMode\(true\)/);
  assert.ok(!send.includes('.update('));
  assert.ok(!send.includes('setOutlineDraft('));
  assert.ok(!send.includes('setCollView('));
  assert.match(source, /thinking \? cancelGeneration\(\) : send\(\)/);
  assert.match(source, /run === generationRun\.current/);
  assert.match(send, /createEngineGenerationTransport\(text, selectedModel\)/);
});
