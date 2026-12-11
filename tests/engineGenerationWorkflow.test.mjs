import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
const bundle = await build({ stdin: { contents: "export * from './src/utils/engineGenerationHandler'; export * from './src/utils/engineProposalRequests'; export * from './src/utils/engineReviewSession'; export {createDemoReview} from './src/utils/engineReview';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', write: false });
const { createEngineGenerationHandler, createEngineProposalRequests, createEngineReviewSession, createDemoReview } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

function workflow() {
  const sample = createDemoReview();
  const targetId = '66666666-6666-4666-8666-666666666666';
  const input = { proposalId: '77777777-7777-4777-8777-777777777777', targetId, stage: sample.stage, chapter: sample.chapter, context: sample.context };
  let value = structuredClone(sample.before);
  let revision = 'a'.repeat(32);
  let saves = 0;
  const persistence = {
    read: async () => ({ targetId, revision, value: structuredClone(value) }),
    commit: async update => { assert.equal(update.expectedRevision, revision); saves++; value = structuredClone(update.value); revision = 'b'.repeat(32); },
  };
  const session = createEngineReviewSession(persistence, () => false);
  const requests = createEngineProposalRequests(persistence.read, proposal => session.receive(proposal));
  const handler = createEngineGenerationHandler({ enabled: () => true,
    authenticate: async () => ({ model: async modelId => ({ model_id: modelId, label: 'Test', provider: 'google-vertex', location: 'global', max_output_tokens: 32768, timeout_ms: 120000, enabled: true }), read: persistence.read, reserve: async () => ({ allowed: true }) }),
    generate: async () => JSON.stringify({ after: sample.after, report: sample.report }),
  });
  const generate = () => requests.run(input, async captured => {
    const response = await handler(new Request('https://example.test', { method: 'POST', signal: captured.signal, body: JSON.stringify({ requestId: captured.proposalId, targetId, stage: sample.stage, expectedRevision: captured.baseline.revision, prompt: 'Clarify overview', model: 'gemini-2.5-flash', context: sample.context }) }));
    assert.equal(response.status, 200);
    const body = await response.json();
    return { after: body.after, report: body.report };
  });
  return { sample, session, generate, snapshot: () => ({ value, revision, saves }), normalEdit: () => { revision = 'c'.repeat(32); } };
}

test('generation enters real Review, approval alone persists once', async () => {
  const flow = workflow();
  await flow.generate();
  assert.equal(flow.session.snapshot().demo, false);
  assert.equal(flow.session.snapshot().decision, 'pending');
  assert.equal(flow.snapshot().saves, 0);
  assert.deepEqual(flow.snapshot().value, flow.sample.before);
  await flow.session.approve();
  assert.equal(flow.snapshot().saves, 1);
  assert.equal(flow.session.snapshot().decision, 'approved');
});

test('declining generated JSON leaves existing content unchanged', async () => {
  const flow = workflow();
  await flow.generate();
  flow.session.decline();
  assert.equal(flow.snapshot().saves, 0);
  assert.deepEqual(flow.snapshot().value, flow.sample.before);
  assert.equal(flow.session.snapshot().decision, 'declined');
});

test('a normal save after generation prevents approval of the stale proposal', async () => {
  const flow = workflow();
  await flow.generate();
  flow.normalEdit();
  await assert.rejects(flow.session.approve(), /changed/i);
  assert.equal(flow.snapshot().saves, 0);
  assert.equal(flow.session.snapshot().decision, 'pending');
});

test('new generations and revisiting declined/older versions succeed without requiring prior pending review resolution', async () => {
  const flow = workflow();
  const firstProposal = await flow.generate();
  assert.equal(flow.session.snapshot().decision, 'pending');

  // Generate a second proposal while the first is still pending (no approve/decline required)
  const secondProposal = await flow.generate();
  assert.equal(flow.session.snapshot().decision, 'pending');
  assert.equal(flow.snapshot().saves, 0);

  // Decline the second proposal, then revisit the first proposal and approve it
  flow.session.decline();
  assert.equal(flow.session.snapshot().decision, 'declined');

  flow.session.receive(firstProposal);
  assert.equal(flow.session.snapshot().decision, 'pending');
  await flow.session.approve();
  assert.equal(flow.snapshot().saves, 1);
  assert.equal(flow.session.snapshot().decision, 'approved');
  assert.ok(secondProposal);
});

