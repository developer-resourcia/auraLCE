import { createClient } from 'npm:@supabase/supabase-js@2';

const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const stages = new Set(['Resource', 'Practice', 'Quiz', 'Present', 'Lesson', 'Outline']);
const respond = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { headers });
  if (request.method !== 'POST') return respond(405, { error: 'Use POST.' });
  const authorization = request.headers.get('Authorization');
  if (!authorization?.match(/^Bearer\s+\S+$/i)) return respond(401, { error: 'Sign in to prepare a proposal.' });
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !key) return respond(503, { error: 'Proposal preparation is unavailable.' });
  const client = createClient(url, key, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  try {
    const { data: user, error: authError } = await client.auth.getUser();
    if (authError || !user.user) return respond(401, { error: 'Sign in to prepare a proposal.' });
  } catch {
    return respond(503, { error: 'Sign-in verification is temporarily unavailable.' });
  }
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).length > 8192) return respond(413, { error: 'Request is too large.' });
    const input = JSON.parse(text);
    if (!input || Array.isArray(input) || typeof input !== 'object'
      || Object.keys(input).some(key => !['stage', 'targetId'].includes(key))
      || !stages.has(input.stage) || typeof input.targetId !== 'string'
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.targetId)) {
      return respond(400, { error: 'Provide a valid stage and targetId.' });
    }
    const { data, error } = await client.rpc('aura_review_read', { p_stage: input.stage, p_target_id: input.targetId });
    if (error) return respond(403, { error: 'This content is unavailable or you do not have permission.' });
    return respond(200, { mode: 'PREPARATION_ONLY', generationEnabled: false, baseline: data });
  } catch {
    return respond(400, { error: 'Invalid proposal preparation request.' });
  }
});
