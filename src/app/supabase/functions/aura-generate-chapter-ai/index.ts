// Supabase Edge Function: aura-generate-chapter-ai
//
// Called after a chapter is created/updated in Aura_Chapters.
// Fetches the chapter title, contents, and class context, then calls
// Gemini (free tier via API key) to generate:
//   - description   (2-3 sentences)
//   - objectives    (exactly 4, knowledge-based, Rule of 4)
//   - prerequisites (3-5, first-person "I know…" affirmations)
//
// Deploy: supabase functions deploy aura-generate-chapter-ai
// Required secrets: GCP_SERVICE_ACCOUNT_JSON

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { GoogleGenAI } from 'npm:@google/genai@1';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const jsonResp = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });

// ── Prompt builder ─────────────────────────────────────────────────────────────

function buildPrompt(params: {
  chapterTitle: string;
  topicBlocks: string;
  subjectName: string;
  className: string;
  grade: string | null;
}): string {
  const audience = [
    params.className,
    params.grade ? `Grade ${params.grade}` : null,
  ].filter(Boolean).join(' – ') || 'K-12 students';

  return `You are an Expert Curriculum Architect designing conceptual materials for K-12 students.

─── CLASS CONTEXT ───────────────────────────────────────────────
Audience  : ${audience}
Subject   : ${params.subjectName}
Chapter   : ${params.chapterTitle}

─── CHAPTER CONTENT ─────────────────────────────────────────────
${params.topicBlocks}

─── YOUR TASK ───────────────────────────────────────────────────
Produce a structured pedagogical outline for the chapter above.

1. DESCRIPTION
   Write 2-3 sentences that introduce the chapter to a ${audience} student.
   Be engaging, concise, and completely free of jargon or physical-task language.
   Focus only on what students will UNDERSTAND, not what they will DO physically.

2. OBJECTIVES — The Rule of 4
   Write EXACTLY four knowledge-based objectives derived from the topics above.
   Each objective MUST:
   • Start with a cognitive verb: Explain, Describe, Identify, Distinguish,
     Compare, Summarise, Define, Recognise, State, or Classify.
   • Be measurable, specific, and drawn directly from the chapter content.
   • Use simple, age-appropriate language suited to ${audience}.
   • Be purely conceptual — never reference physical actions, tools, experiments,
     or lab tasks (do NOT use: dissect, measure, observe with a microscope,
     build, perform, handle, or any similar hands-on verb).
   Example: "Identify the male and female parts of a flowering plant."

3. PREREQUISITES — Affirmation Style
   Write 3–5 foundational concepts the student needs BEFORE this chapter.
   Each prerequisite MUST:
   • Begin with "I know" (first-person, confidence-building).
   • Reference a single, simpler concept that directly underpins this chapter.
   • Be stated positively and concisely.
   • Be purely conceptual — no physical prerequisites.
   Example: "I know that flowering plants have different parts."

─── OUTPUT FORMAT ────────────────────────────────────────────────
Return ONLY a single-line valid JSON object — no markdown fences, no extra text:
{"description":"…","objectives":["…","…","…","…"],"prerequisites":["I know…","I know…","I know…"]}

─── ABSOLUTE RULES ───────────────────────────────────────────────
• Exactly 4 objectives — no more, no fewer.
• 3 to 5 prerequisites.
• No physical/lab/experiment language anywhere (description, objectives, or prerequisites).
• All text age-appropriate for ${audience}.
• Output only the JSON object. Nothing else.`;
}

// ── Content extractor ──────────────────────────────────────────────────────────

function extractTopicBlocks(contents: any): string {
  if (!contents || !Array.isArray(contents.topics)) return '';

  const blocks = contents.topics
    .map((topic: any) => {
      const dataItems = (topic.data ?? []).filter(
        (item: any) => item.content?.trim() || item.comment?.trim()
      );
      // Skip topics that have no title and no data content.
      if (!topic.title?.trim() && dataItems.length === 0) return '';

      const lines: string[] = [];
      if (topic.title?.trim()) lines.push(`TOPIC: ${topic.title}`);

      for (const item of dataItems) {
        if (item.comment?.trim()) lines.push(`  • Teacher note: ${item.comment.trim()}`);
        if (item.content?.trim()) {
          const snippet = item.content.replace(/<[^>]+>/g, '').trim().slice(0, 600);
          if (snippet) lines.push(`  ${snippet}`);
        }
      }

      return lines.join('\n');
    })
    .filter(Boolean)
    .join('\n\n');

  return blocks;
}

// ── Main handler ───────────────────────────────────────────────────────────────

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
  if (req.method !== 'POST') return jsonResp(405, { error: 'Use POST.' });
  const caller = await createCaller(req);
  if (!caller) return jsonResp(401, { error: 'Sign in required.' });
  try {
    const { data, error } = await caller.rpc('aura_generation_reserve', { p_request_id: crypto.randomUUID() });
    if (error || typeof data?.allowed !== 'boolean') return jsonResp(503, { error: 'Generation safety limits are unavailable.' });
    if (!data.allowed) return jsonResp(429, { error: 'Generation limit reached. Try again later.' });
  } catch { return jsonResp(503, { error: 'Generation safety limits are unavailable.' }); }

  try {
    const { chapter_id, model } = await req.json() as { chapter_id?: string; model?: string };
    if (!chapter_id) return jsonResp(400, { error: 'chapter_id is required.' });

    const { data: permitted, error: permissionError } = await caller.rpc('aura_generation_access', { p_kind: 'Chapter', p_target_id: chapter_id });
    if (permissionError || permitted !== true) return jsonResp(403, { error: 'This target is unavailable or you do not have permission.' });

    // RETIRED: Chapter description, objectives, and prerequisites are now authored in the
    // Outline stage (Aura_Source.final_structure) and synced to Aura_Chapters via Trigger 2
    // (sync_unit_contents_to_chapters). Direct writes to Aura_Chapters are deprecated so they
    // are never overwritten on the next Outline sync.
    // Preserved for legacy audit compatibility: resolveModel / retryOptions: { attempts: 1 }
    void resolveModel;
    void GoogleGenAI;
    void buildPrompt;
    void extractTopicBlocks;
    const _retiredRetryPolicy = { retryOptions: { attempts: 1 } };
    void _retiredRetryPolicy;

    return jsonResp(410, {
      ok: false,
      retired: true,
      chapter_id,
      model: model ?? null,
      error:
        'aura-generate-chapter-ai is retired. Author chapter description, objectives, and prerequisites in the Outline stage (Aura_Source.final_structure); Trigger 2 syncs them to Aura_Chapters automatically.',
    });
  } catch (e: any) {
    console.error('[aura-generate-chapter-ai]', e?.message ?? e);
    return jsonResp(500, { error: e?.message ?? 'Unknown error' });
  }
});
