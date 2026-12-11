// Supabase Edge Function: aura-generate-bibliography
//
// Reads the parsed Markdown from R2, feeds it to Claude along with the Master
// Prompt (and optional Teacher Proposal), and saves the resulting JSON to
// Aura_Bibliography.final_structure.
//
// Deploy: supabase functions deploy aura-generate-bibliography
// Required secrets: ANTHROPIC_API_KEY

import { createClient } from 'jsr:@supabase/supabase-js@2';
import Anthropic from 'npm:@anthropic-ai/sdk@0.39.0';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });

// ─── Master Prompt ────────────────────────────────────────────────────────────

const MASTER_PROMPT = `⚙️ Master Prompt: K-12 Conceptual Curriculum Architecture & Outlining Engine

Role: You are an Expert Curriculum Architect designing conceptual materials for K-12 students.
Your task: process the provided Markdown textbook content into a structured JSON outline.

Audience & Tone Constraint: K-12 students. Use accessible, age-appropriate language.

The "Purely Conceptual" Rule: No experiment-related or physical action verbs in titles,
descriptions, objectives, or prerequisites. Experiments are ONLY summarized conceptually
in Topic Comments.

The "No Verbatim / No Sequence" Rule: Never copy titles verbatim. Modify them to be short,
perfect, self-explanatory. No sequential words (Step 1, Part A, Section 2).

Output Rules (CRITICAL):
- Return ONLY a raw JSON array. No markdown fences, no explanation, no trailing text.
- Each element: { "title": string, "chapters": [{ "title": string, "description": string,
  "objectives": string[], "prerequisites": string[] }] }
- objectives: exactly 4, each starting with an action verb, 100% knowledge-based.
- prerequisites: formatted as "I know that..." affirmations.
- description: one moderately short sentence summarising the chapter.`;

// ─── Helper: extract JSON from model response ─────────────────────────────────

function extractJson(text: string): unknown {
  const stripped = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  return JSON.parse(stripped);
}

// ─── Helper: fetch markdown from R2 only ─────────────────────────────────────

async function fetchMarkdown(r2Url: string): Promise<string> {
  if (!/^https?:\/\//i.test(r2Url)) {
    throw new Error(
      `markdown_storage_path is not an R2 URL: "${r2Url}". ` +
      `Re-parse this entry so its markdown is stored in R2 before generating.`
    );
  }
  const res = await fetch(r2Url);
  if (!res.ok) throw new Error(`R2 fetch failed: ${res.status} ${res.statusText} — URL: ${r2Url}`);
  return res.text();
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function createCaller(request: Request) {
  const authorization = request.headers.get('Authorization');
  if (!authorization?.match(/^Bearer\s+\S+$/i)) return null;
  try {
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authorization } }, auth: { persistSession: false },
    });
    const { data, error } = await client.auth.getUser();
    return error || !data.user ? null : client;
  } catch { return null; }
}


async function resolveModel(caller: any, requested: unknown, provider: string, capability: string) {
  if (requested !== undefined && (typeof requested !== 'string' || !/^[a-z0-9][a-z0-9.-]{0,119}$/.test(requested))) throw new Error('Invalid model ID.');
  const { data, error } = await caller.rpc('aura_generation_model', { p_provider: provider, p_capability: capability, p_model: requested ?? null });
  if (error || !data || data.enabled !== true || data.provider !== provider || data.capability !== capability || typeof data.model_id !== 'string' || (requested !== undefined && data.model_id !== requested)) throw new Error('Selected model or configured default is unavailable. No fallback model was used.');
  return data;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'Use POST.' });
  const caller = await createCaller(req);
  if (!caller) return json(401, { error: 'Sign in required.' });
  try {
    const { data, error } = await caller.rpc('aura_generation_reserve', { p_request_id: crypto.randomUUID() });
    if (error || typeof data?.allowed !== 'boolean') return json(503, { error: 'Generation safety limits are unavailable.' });
    if (!data.allowed) return json(429, { error: 'Generation limit reached. Try again later.' });
  } catch { return json(503, { error: 'Generation safety limits are unavailable.' }); }

  const admin = caller;

  let entryId: string | undefined;

  try {
    const body = await req.json() as { entry_id: string; proposal?: unknown; model?: string };
    entryId = body.entry_id;
    const proposal = body.proposal ?? null;

    if (!entryId) return json(400, { error: 'entry_id is required.' });
    const { data: permitted, error: permissionError } = await caller.rpc('aura_generation_access', { p_kind: 'Bibliography', p_target_id: entryId });
    if (permissionError || permitted !== true) return json(403, { error: 'This target is unavailable or you do not have permission.' });

    const settings = await resolveModel(caller, body.model, 'anthropic', 'text');

    // 1. Fetch the bibliography entry
    const { data: entry, error: fetchErr } = await admin
      .from('Aura_Bibliography')
      .select('id, title, markdown_storage_path, parse_status')
      .eq('id', entryId)
      .single();

    if (fetchErr || !entry?.markdown_storage_path) {
      return json(400, { error: 'Entry not found or markdown not yet available. Run the parse step first.' });
    }

    // 2. Fetch markdown from R2
    const markdown = await fetchMarkdown(entry.markdown_storage_path);
    if (!markdown.trim()) throw new Error('Markdown file is empty.');

    // 3. Build the prompt
    const proposalSection = proposal
      ? `\n\n---\nTEACHER PROPOSAL (highest priority — use as structural skeleton):\n${JSON.stringify(proposal, null, 2)}\n---`
      : '';

    const userMessage = `${MASTER_PROMPT}${proposalSection}

---
TEXTBOOK CONTENT (Markdown):

${markdown}

---
Generate the JSON array now.`;

    // 4. Call Claude
    const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY secret not set.');

    const anthropic = new Anthropic({ apiKey, timeout: settings.timeout_ms, maxRetries: 0 });

    const message = await anthropic.messages.create({
      model: settings.model_id,
      max_tokens: settings.max_output_tokens,
      messages: [{ role: 'user', content: userMessage }],
    });

    const responseText = message.content
      .filter(b => b.type === 'text')
      .map(b => (b as { text: string }).text)
      .join('');

    // 5. Parse and validate response
    let finalStructure: unknown;
    try {
      finalStructure = extractJson(responseText);
    } catch {
      throw new Error(`Claude returned invalid JSON. Raw response: ${responseText.slice(0, 300)}`);
    }

    if (!Array.isArray(finalStructure)) {
      throw new Error('Claude returned a non-array. Expected a JSON array of units.');
    }

    // 6. Save to DB
    const { error: updateErr } = await admin
      .from('Aura_Bibliography')
      .update({
        final_structure: finalStructure,
        parse_status: 'done',
        parse_error: null,
      })
      .eq('id', entryId);

    if (updateErr) throw new Error(`DB update failed: ${updateErr.message}`);

    return json(200, { ok: true, unit_count: (finalStructure as any[]).length });

  } catch (e: any) {
    const msg = e?.message ?? String(e);
    console.error('[aura-generate-bibliography]', msg);

    if (entryId) {
      try {
        await admin.from('Aura_Bibliography')
          .update({ parse_status: 'error', parse_error: msg })
          .eq('id', entryId);
      } catch {}
    }

    return json(500, { error: msg });
  }
});
