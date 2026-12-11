// Supabase Edge Function: aura-generate-practice-questions
//
// Generates multiple-choice practice questions from a chapter's contents.
// Supports image-based questions when data items have images.question[] paths.
//
// Deploy: supabase functions deploy aura-generate-practice-questions
// Required secrets: GCP_SERVICE_ACCOUNT_JSON

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { GoogleGenAI } from 'npm:@google/genai@1';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const jsonResp = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// ── Types ─────────────────────────────────────────────────────────────────────

interface DataItem {
  comment?: string;
  content?: string;
  images?: {
    content?: string[];
    question?: string[];
  };
}

interface Topic {
  id?: string;
  title?: string;
  data?: DataItem[];
}

interface ContentBlock {
  topicTitle: string;
  text: string;
  imageQuestions: string[]; // resolved full Supabase storage URLs
}

// ── Helpers ───────────────────────────────────────────────────────────────────

// Converts a relative storage path like "Images/Content/{uuid}/{uuid}/{file}"
// to a full public Supabase Storage URL.
// The first path segment is treated as the bucket name.
function toStorageUrl(supabaseUrl: string, relativePath: string): string {
  return `${supabaseUrl}/storage/v1/object/public/${relativePath}`;
}

function extractBlocks(contents: any, supabaseUrl: string): ContentBlock[] {
  if (!contents || !Array.isArray(contents.topics)) return [];

  return (contents.topics as Topic[]).flatMap((topic) => {
    const items = (topic.data ?? []) as DataItem[];
    const blocks: ContentBlock[] = [];

    for (const item of items) {
      const hasText = item.content?.trim() || item.comment?.trim();
      const qImages = (item.images?.question ?? []).filter(Boolean);
      if (!hasText && qImages.length === 0) continue;

      const textParts: string[] = [];
      if (item.comment?.trim()) textParts.push(`[Teacher context: ${item.comment.trim()}]`);
      if (item.content?.trim()) {
        textParts.push(item.content.replace(/<[^>]+>/g, '').trim().slice(0, 1200));
      }

      blocks.push({
        topicTitle: topic.title?.trim() ?? '(untitled)',
        text: textParts.join('\n'),
        imageQuestions: qImages.map((p) => toStorageUrl(supabaseUrl, p)),
      });
    }

    return blocks;
  });
}

// ── Prompt ────────────────────────────────────────────────────────────────────

function buildPrompt(params: {
  chapterTitle: string;
  blocks: ContentBlock[];
  count: number;
  subjectName: string;
  className: string;
  grade: string | null;
  imageQuestionUrls: string[];
}): string {
  const audience = [params.className, params.grade ? `Grade ${params.grade}` : null]
    .filter(Boolean).join(' – ') || 'K-12 students';

  const contentSection = params.blocks
    .map((b) => `### ${b.topicTitle}\n${b.text}`)
    .join('\n\n');

  const imageSection = params.imageQuestionUrls.length > 0
    ? `\n─── RESERVED IMAGE QUESTIONS ────────────────────────────────────────────
The following image URLs have been reserved for question generation.
For EACH image, you MUST generate exactly 1 question that asks the student to interpret or describe what the image shows.
Base the question on the surrounding topic content — do not invent concepts outside the chapter.
The question phrasing must make it clear the student is looking at an image (e.g. "Based on the image shown, which of the following…", "What does the image above illustrate?").
Include the exact "imageUrl" field for these questions in your output.

${params.imageQuestionUrls.map((url, i) => `Image ${i + 1}: ${url}`).join('\n')}`
    : '';

  const countNote = params.imageQuestionUrls.length > 0
    ? `Generate exactly ${params.count} questions TOTAL. ${params.imageQuestionUrls.length} of these must be the image-based questions above (one per reserved image). The remaining ${Math.max(0, params.count - params.imageQuestionUrls.length)} should be text-only questions drawn from the chapter content. If the number of reserved images equals or exceeds ${params.count}, generate one question per image (count may exceed the requested number in that case).`
    : `Generate exactly ${params.count} questions.`;

  return `You are a seasoned ${params.subjectName} examiner with decades of experience setting papers for Cambridge International and the Ghana Education Service (GES). You know this subject deeply and you understand exactly how students at the ${audience} level think — where they get confused, what misconceptions they carry, and what genuine understanding looks like.

─── CHAPTER ─────────────────────────────────────────────────────────────
Title   : ${params.chapterTitle}
Level   : ${audience}
Subject : ${params.subjectName}

─── CHAPTER CONTENT ─────────────────────────────────────────────────────
${contentSection}
${imageSection}

─── YOUR TASK ───────────────────────────────────────────────────────────
Read the chapter content above thoroughly. Absorb it the way a subject expert would. Then ${countNote.toLowerCase()}

Do NOT lift sentences from the content word-for-word. Instead, think about what a student must truly understand to have mastered this chapter, and craft questions that reveal whether they do.

─── QUESTION CRAFT ──────────────────────────────────────────────────────
1. DEPTH OVER RECALL — Avoid questions that are answered by simply reading a single sentence.
   Prefer questions that require the student to:
   • Connect two ideas from the chapter ("Why does X lead to Y?")
   • Distinguish between similar concepts ("Which of the following best describes X, not Y?")
   • Apply a concept to a new but familiar scenario
   • Identify what would happen if a condition changed

2. CAMBRIDGE / GES STANDARD — Write with the precision and fairness of a professional exam.
   Every question must have one unambiguously correct answer. Avoid trick questions.
   Stem must be clear and complete on its own — the student should understand what is being asked
   without reading the options first.

3. THEORY ONLY — Questions must test conceptual understanding.
   NEVER ask students to perform, draw, measure, observe physically, or do any hands-on task.

4. DISTRACTOR QUALITY — Wrong options must be believable to a student who partially understands
   the material. They should represent real misconceptions, not obviously silly fillers.
   Never use "all of the above" or "none of the above".

5. DIFFICULTY MIX — Distribute across:
   • ~30% foundational (clear understanding of a key concept)
   • ~50% analytical (connecting ideas, explaining relationships, applying within the subject)
   • ~20% evaluative (judging, comparing, distinguishing nuanced differences)

6. GRADE-CALIBRATED VOCABULARY — Every word you choose — in questions, options, and explanations —
   must be a word a ${audience} student already knows or can immediately grasp from context.
   This is about word difficulty, not sentence length.

   Vocabulary guide by grade:
   • Grade 1–3  : Use only words a young child uses in everyday speech. Avoid any word that
                  would not appear in a children's picture book. If a subject term is necessary
                  (e.g. "botanist"), use it only if it was introduced in the chapter, and pair
                  it with a simple phrase that shows its meaning (e.g. "a botanist — a plant
                  scientist").
   • Grade 4–6  : Common everyday vocabulary plus subject-specific terms explicitly taught in
                  the chapter. Avoid sophisticated synonyms — use "shows" not "demonstrates",
                  "uses" not "utilises", "helps" not "facilitates", "part" not "component".
   • Grade 7–9  : General academic vocabulary is acceptable (e.g. "identify", "describe",
                  "classify") but avoid university-level or specialist words unless they appear
                  in the chapter content. Prefer the plainer word when two words mean the same
                  thing.
   • Grade 10–12: Subject terminology and academic vocabulary are appropriate. Still avoid
                  unnecessarily complex synonyms when a plain word serves equally well.

   The test: before finalising each question, ask yourself — "Would a typical ${audience}
   student stumble on any word here?" If yes, replace that word with a simpler one.

─── EXPLANATION CRAFT ───────────────────────────────────────────────────
Write each explanation as a knowledgeable teacher talking directly to the student.
Your explanation should feel like the teacher already knows this topic cold and is
guiding the student to see why the answer is what it is.

NEVER say: "according to the text", "as stated in the passage", "the content says",
"based on the reading", "from the source", or any phrase that references the material.
Write as if the knowledge is simply true — because it is.

Good explanation style:
• "A botanist is a scientist who specialises in studying plants — everything from how they grow
  and reproduce to how they interact with their environment. This is different from a biologist,
  who studies all living things more broadly."
• "Classification keys work by asking a series of yes/no questions about observable features.
  Each answer narrows down the possibilities until you arrive at a name — this is why scientists
  can identify thousands of species without memorising them all."

Bad explanation style (DO NOT use):
• "According to the text, a botanist studies plants."
• "The passage states that classification keys use questions."

─── IMAGE QUESTIONS ─────────────────────────────────────────────────────
For image-based questions: include "imageUrl" only on those questions.
Omit "imageUrl" entirely from text-only questions.

─── OUTPUT FORMAT ───────────────────────────────────────────────────────
Return ONLY a valid JSON array — no markdown fences, no commentary before or after:

Text question:
{"question":"...","options":["A","B","C","D"],"correctAnswer":0,"explanation":"..."}

Image question:
{"question":"...","imageUrl":"https://...","options":["A","B","C","D"],"correctAnswer":0,"explanation":"..."}

correctAnswer is the 0-based index of the correct option. Double-check every answer.
CRITICAL: Output ONLY the JSON array. Nothing else.`;
}

// ── Main handler ──────────────────────────────────────────────────────────────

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
    const { chapter_id, count = 5, model } = await req.json() as { chapter_id?: string; count?: number; model?: string };
    if (!chapter_id) return jsonResp(400, { error: 'chapter_id is required.' });

    const { data: permitted, error: permissionError } = await caller.rpc('aura_generation_access', { p_kind: 'Chapter', p_target_id: chapter_id });
    if (permissionError || permitted !== true) return jsonResp(403, { error: 'This target is unavailable or you do not have permission.' });

    const settings = await resolveModel(caller, model, 'google-vertex', 'text');

    const saRaw = Deno.env.get('GCP_SERVICE_ACCOUNT_JSON');
    if (!saRaw) return jsonResp(500, { error: 'GCP_SERVICE_ACCOUNT_JSON secret not set.' });
    const sa = JSON.parse(saRaw) as { project_id: string; client_email: string; private_key: string };

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const sb = caller;

    // Fetch chapter
    const { data: chapter, error: chapErr } = await sb
      .from('Aura_Chapters')
      .select('id, title, contents, unit_id')
      .eq('id', chapter_id)
      .single();
    if (chapErr || !chapter) return jsonResp(404, { error: 'Chapter not found.' });

    // Fetch context chain: unit → subject → class
    const { data: unit } = await sb
      .from('Aura_Units')
      .select('subject_id')
      .eq('id', (chapter as any).unit_id)
      .maybeSingle();

    let subjectName = '', className = '', grade: string | null = null;
    if (unit?.subject_id) {
      const { data: subject } = await sb
        .from('Aura_Subjects')
        .select('name, grade, class_id')
        .eq('id', unit.subject_id)
        .maybeSingle();
      subjectName = subject?.name ?? '';
      grade = subject?.grade ?? null;
      if (subject?.class_id) {
        const { data: klass } = await sb
          .from('Aura_Classes')
          .select('name')
          .eq('id', subject.class_id)
          .maybeSingle();
        className = klass?.name ?? '';
      }
    }

    const blocks = extractBlocks((chapter as any).contents, supabaseUrl);
    if (blocks.length === 0) {
      return jsonResp(400, { error: 'Chapter has no content to generate questions from.' });
    }

    // Collect all reserved image question URLs across all blocks (deduplicated)
    const imageQuestionUrls = [...new Set(blocks.flatMap((b) => b.imageQuestions))];

    const requestedCount = Math.max(1, Math.min(50, count));

    const prompt = buildPrompt({
      chapterTitle: (chapter as any).title,
      blocks,
      count: requestedCount,
      subjectName,
      className,
      grade,
      imageQuestionUrls,
    });

    const ai = new GoogleGenAI({
      httpOptions: { timeout: settings.timeout_ms, retryOptions: { attempts: 1 } },
      vertexai: true,
      project: sa.project_id,
      location: settings.location,
      googleAuthOptions: {
        credentials: { client_email: sa.client_email, private_key: sa.private_key },
      },
    });

    const result = await ai.models.generateContent({
      model: settings.model_id,
      contents: prompt,
      config: { maxOutputTokens: settings.max_output_tokens },
    });

    const raw = (result.text ?? '').trim()
      .replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();

    const s = raw.indexOf('['), e = raw.lastIndexOf(']');
    if (s === -1 || e === -1) throw new Error('No JSON array in Gemini response.');

    const questions = JSON.parse(raw.slice(s, e + 1)) as {
      question: string;
      imageUrl?: string;
      options: string[];
      correctAnswer: number;
      explanation: string;
    }[];

    if (!Array.isArray(questions) || questions.length === 0) {
      throw new Error('Gemini returned an empty question array.');
    }

    return jsonResp(200, { ok: true, questions });

  } catch (e: any) {
    console.error('[aura-generate-practice-questions]', e?.message ?? e);
    return jsonResp(500, { error: e?.message ?? 'Unknown error' });
  }
});
