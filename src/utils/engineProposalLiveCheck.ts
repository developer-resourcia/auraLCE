import { supabase } from './supabase/client';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase/info';
import type { EngineStage } from './engineValidation';

export async function checkEngineProposalAccess(stage: EngineStage, targetId: string, expectedAccess: 'owner' | 'denied' = 'owner') {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new Error('Run this check while signed in to the app.');
  const token = data.session.access_token;
  const endpoint = `${SUPABASE_URL}/functions/v1/engine-proposal`;
  const results: { check: string; passed: boolean; status?: number }[] = [];
  const invoke = async (authorization?: string) => {
    const response = await fetch(endpoint, {
      method: 'POST', signal: AbortSignal.timeout(25000),
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, ...(authorization ? { Authorization: authorization } : {}) },
      body: JSON.stringify({ stage, targetId }),
    });
    const body = await response.json().catch(() => null);
    return { status: response.status, body };
  };
  const read = () => supabase.rpc('aura_review_read', { p_stage: stage, p_target_id: targetId });
  const before = expectedAccess === 'owner' ? await read() : null;
  if (before?.error) throw new Error('Baseline could not be read. Confirm this account owns the selected target.');
  for (const [check, authorization] of [
    ['Signed-out requests rejected', undefined],
    ['Invalid token rejected', 'Bearer invalid-token'],
    ['Anon key is not a signed-in user', `Bearer ${SUPABASE_ANON_KEY}`],
  ] as const) {
    const result = await invoke(authorization);
    results.push({ check, passed: result.status === 401, status: result.status });
  }
  const authenticated = await invoke(`Bearer ${token}`);
  results.push({ check: expectedAccess === 'owner' ? 'Owner can prepare the target' : 'Non-owner cannot prepare the target',
    passed: authenticated.status === (expectedAccess === 'owner' ? 200 : 403), status: authenticated.status });
  if (expectedAccess === 'owner') {
    results.push({ check: 'AI generation disabled', passed: authenticated.body?.generationEnabled === false && authenticated.body?.mode === 'PREPARATION_ONLY' });
    results.push({ check: 'Prepared baseline matches stored target', passed: JSON.stringify(authenticated.body?.baseline) === JSON.stringify(before?.data) });
    const after = await read();
    results.push({ check: 'Target row unchanged during checks', passed: !after.error && JSON.stringify(before?.data) === JSON.stringify(after.data) });
  }
  return { mode: 'READ_ONLY_LIVE_CHECK', status: results.every(result => result.passed) ? 'VERIFIED' : 'FAILED', results };
}
