import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { transform } = createRequire(require.resolve('vite'))('esbuild');
const source = readFileSync('src/app/context/AuthContext.tsx', 'utf8');
const start = source.indexOf('  useEffect(() => {', source.indexOf('export function AuthProvider'));
const end = source.indexOf('\n  useEffect(() => {', start + 1);
const compiled = await transform(`function install() { ${source.slice(start, end)} } return install;`, { loader: 'tsx', format: 'cjs' });

function fixture(online = true) {
  const browser = new EventTarget();
  const document = new EventTarget();
  document.visibilityState = 'visible';
  const navigator = { onLine: online };
  const profiles = [];
  const requests = [];
  let cleanup;
  let dependencies;
  const supabase = { from: () => {
    const query = { select: () => query, eq: () => query, abortSignal: signal => { query.signal = signal; return query; }, maybeSingle: () => new Promise(resolve => requests.push({ resolve, signal: query.signal })) };
    return query;
  } };
  const install = new Function('useEffect', 'setTeacherProfile', 'user', 'navigator', 'window', 'document', 'supabase', compiled.code)((effect, deps) => { dependencies = deps; cleanup = effect(); }, profile => profiles.push(profile), { id: 'owner' }, navigator, browser, document, supabase);
  install();
  return { browser, navigator, profiles, requests, dependencies, cleanup: () => cleanup() };
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('profile load skips offline, retries online, and deduplicates in-flight/completed reads', async () => {
  const fixtureState = fixture(false);
  assert.equal(fixtureState.requests.length, 0);
  fixtureState.navigator.onLine = true;
  fixtureState.browser.dispatchEvent(new Event('online'));
  fixtureState.browser.dispatchEvent(new Event('online'));
  assert.equal(fixtureState.requests.length, 1);
  fixtureState.requests[0].resolve({ data: { id: 'owner' }, error: null });
  await settle();
  fixtureState.browser.dispatchEvent(new Event('online'));
  assert.equal(fixtureState.requests.length, 1);
  assert.deepEqual(fixtureState.profiles.at(-1), { id: 'owner' });
  assert.deepEqual(fixtureState.dependencies, ['owner']);
  fixtureState.cleanup();
});

test('failed read can recover without invalidating authentication', async () => {
  const state = fixture();
  state.requests[0].resolve({ data: null, error: { message: 'timeout' } });
  await settle();
  state.browser.dispatchEvent(new Event('online'));
  assert.equal(state.requests.length, 2);
  state.requests[1].resolve({ data: { id: 'owner' }, error: null });
  await settle();
  assert.deepEqual(state.profiles.at(-1), { id: 'owner' });
  state.cleanup();
});

test('unmount cancels profile request and prevents stale actor updates', async () => {
  const state = fixture();
  state.cleanup();
  assert.equal(state.requests[0].signal.aborted, true);
  state.requests[0].resolve({ data: { id: 'previous-actor' }, error: null });
  await settle();
  assert.deepEqual(state.profiles, [null]);
  state.browser.dispatchEvent(new Event('online'));
  assert.equal(state.requests.length, 1);
});
