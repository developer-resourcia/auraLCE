// Supabase Edge Function: aura-generate-lesson-script
//
// Generates a teaching script for one header (source item) within an Aura_Lessons row.
// The script is stored in Aura_Lessons.script as a JSONB array indexed by source position.
//
// Deploy: supabase functions deploy aura-generate-lesson-script
// Required secrets: GCP_SERVICE_ACCOUNT_JSON

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { GoogleGenAI } from 'npm:@google/genai@1';
const lessonContents = (raw: unknown): Record<string, any> => {
  const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (value == null || (Array.isArray(value) && value.length === 0)) return {};
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Lesson contents must be an object or an empty placeholder.');
  return value;
};

const lessonVideos = (contents: Record<string, any>): Record<string, any>[] => {
  if (contents.videos === undefined) return [];
  if (!Array.isArray(contents.videos) || contents.videos.some((video: any) => !video || typeof video !== 'object' || Array.isArray(video))) {
    throw new Error('Lesson videos must be a list of video objects.');
  }
  return contents.videos;
};

const selectedVideo = (videos: Record<string, any>[], videoId: unknown) => {
  if (typeof videoId !== 'string' || !videoId.trim()) throw new Error('A valid video_id is required.');
  const matches = videos.filter((video) => video.id === videoId);
  if (matches.length !== 1) throw new Error('Selected video is missing or has a duplicate id. Save and reload the Lesson first.');
  return matches[0];
};

const videoQuestions = (video: Record<string, any>): any[] => {
  if (video.questions === undefined) return [];
  if (!Array.isArray(video.questions) || video.questions.some((question: any) => !question || typeof question !== 'object' || Array.isArray(question))) {
    throw new Error('Selected video questions must be a list of question objects.');
  }
  return video.questions;
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const jsonResp = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// ── Prompt ────────────────────────────────────────────────────────────────────

function buildScriptPrompt(params: {
  headerTitle: string;
  comment: string;
  content: string;
  checkpointQuestions: { question: string; options: string[]; correctAnswer: number; explanation: string }[];
  audience: string;
  subjectName: string;
}): string {
  const stripMarkdown = (s: string) =>
    s.replace(/```[\s\S]*?```/g, '[diagram]')
      .replace(/#{1,6}\s/g, '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

  const cleanContent = stripMarkdown(params.content);

  const questionsSection = params.checkpointQuestions.length > 0
    ? `\n─── CHECKPOINT QUESTIONS (use these to shape what you emphasise) ────────────
${params.checkpointQuestions.map((q, i) => `Q${i + 1}: ${q.question}\nAnswer: ${q.options[q.correctAnswer]}`).join('\n\n')}`
    : '';

  return `You are an experienced Cambridge/GES teacher who deeply understands ${params.subjectName}.
You are writing a teaching script for an AI voice narrator (like ChatGPT Voice or Gemini Live) that will be turned into a lesson video.
Your audience is ${params.audience} students.

─── SECTION TO TEACH ────────────────────────────────────────────────────────
Topic : ${params.headerTitle}
${params.comment ? `Teacher's note: ${params.comment}\n` : ''}
Content:
${cleanContent}
${questionsSection}

─── YOUR TASK ───────────────────────────────────────────────────────────────
Write a teaching script for the section above. The script will be read aloud by an AI voice, so write it as natural, spoken English — no bullet points, no headers, no markdown.

─── HOW TO WRITE IT ─────────────────────────────────────────────────────────
1. VOICE & TONE — Warm, clear, encouraging. You are a brilliant teacher who genuinely loves this subject. Not boring. Not flat. Let your enthusiasm show.

2. EXPLAIN WITH EXAMPLES — Use simple analogies, real-world scenarios, and relatable comparisons to make abstract concepts stick. "Imagine you are a scientist who needs to identify a new plant species — you cannot possibly memorise thousands of names, so what do you do? You use a key."

3. VISUAL REFERENCES — Reference diagrams, images, and illustrations naturally where they exist.
   Use phrases like: "Look at the diagram on your screen", "Notice how the arrows show…", "In the image here, you can see…", "Pay close attention to this illustration…"
   These visual cues will be matched to actual images when the video is produced.

4. CHECKPOINT ALIGNMENT — Where relevant, tailor your explanation to help students answer the checkpoint questions. Do not read the questions aloud — just ensure your teaching covers the concepts they test. Skip any question that does not relate to this section's content.

5. ENGAGEMENT — Ask the occasional rhetorical question: "Now, why do you think that is?" or "Can you guess what happens next?" This keeps students mentally active even while listening.

6. LENGTH — Write enough to fully cover the section. Do not pad or repeat. Aim for a script a confident teacher could read in 2–4 minutes.

7. LANGUAGE — Use grade-appropriate vocabulary for ${params.audience}. Keep sentences clear. Vary rhythm. Short sentences for emphasis. Longer sentences to explain complex ideas.

─── OUTPUT FORMAT ───────────────────────────────────────────────────────────
Return ONLY the script text — plain prose, no labels, no headers, no formatting marks.
Write as if you are speaking directly to the students right now.`;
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
    const { lesson_id, item_index, video_id, model } = await req.json() as {
      model?: string;
      lesson_id?: string;
      item_index?: number;
      video_id?: string;
    };

    if (!lesson_id || typeof item_index !== 'number' || !Number.isInteger(item_index) || item_index < 0) {
      return jsonResp(400, { error: 'lesson_id and a non-negative integer item_index are required.' });
    }

    const { data: permitted, error: permissionError } = await caller.rpc('aura_generation_access', { p_kind: 'Lesson', p_target_id: lesson_id });
    if (permissionError || permitted !== true) return jsonResp(403, { error: 'This target is unavailable or you do not have permission.' });

    const settings = await resolveModel(caller, model, 'google-vertex', 'text');

    const saRaw = Deno.env.get('GCP_SERVICE_ACCOUNT_JSON');
    if (!saRaw) return jsonResp(500, { error: 'GCP_SERVICE_ACCOUNT_JSON secret not set.' });
    const sa = JSON.parse(saRaw) as { project_id: string; client_email: string; private_key: string };

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const sb = caller;

    // Fetch the lesson (source, contents, script, chapter_id)
    const { data: lesson, error: lessonErr } = await sb
      .from('Aura_Lessons')
      .select('id, part_title, source, contents, script, chapter_id')
      .eq('id', lesson_id)
      .single();

    if (lessonErr || !lesson) return jsonResp(404, { error: 'Lesson not found.' });

    const source = Array.isArray(lesson.source) ? lesson.source : [];
    const item = source[item_index];
    if (!item) return jsonResp(400, { error: `No source item at index ${item_index}.` });

    const content: string = item.content ?? '';
    const comment: string = item.comment ?? '';
    const headerTitle: string = item.coordinates?.text ?? lesson.part_title ?? '';

    if (!content.trim() && !comment.trim()) {
      return jsonResp(400, { error: 'Source item has no content to generate a script from.' });
    }

    let checkpointQuestions: any[] = [];
    if (video_id !== undefined) {
      try {
        const contents = lessonContents(lesson.contents);
        checkpointQuestions = videoQuestions(selectedVideo(lessonVideos(contents), video_id));
      } catch (error: any) {
        return jsonResp(400, { error: error.message });
      }
    }

    // Fetch chapter context
    let audience = 'K-12 students', subjectName = '';
    if (lesson.chapter_id) {
      const { data: chapter } = await sb
        .from('Aura_Chapters')
        .select('unit_id')
        .eq('id', lesson.chapter_id)
        .maybeSingle();
      if (chapter?.unit_id) {
        const { data: unit } = await sb
          .from('Aura_Units')
          .select('subject_id')
          .eq('id', chapter.unit_id)
          .maybeSingle();
        if (unit?.subject_id) {
          const { data: subject } = await sb
            .from('Aura_Subjects')
            .select('name, grade, class_id')
            .eq('id', unit.subject_id)
            .maybeSingle();
          subjectName = subject?.name ?? '';
          const grade = subject?.grade ?? null;
          let className = '';
          if (subject?.class_id) {
            const { data: klass } = await sb
              .from('Aura_Classes')
              .select('name')
              .eq('id', subject.class_id)
              .maybeSingle();
            className = klass?.name ?? '';
          }
          audience = [className, grade ? `Grade ${grade}` : null].filter(Boolean).join(' – ') || 'K-12 students';
        }
      }
    }

    const prompt = buildScriptPrompt({ headerTitle, comment, content, checkpointQuestions, audience, subjectName });

    const ai = new GoogleGenAI({
      httpOptions: { timeout: settings.timeout_ms, retryOptions: { attempts: 1 } },
      vertexai: true,
      project: sa.project_id,
      location: settings.location,
      googleAuthOptions: {
        credentials: { client_email: sa.client_email, private_key: sa.private_key },
      },
    });

    const result = await ai.models.generateContent({ model: settings.model_id, contents: prompt, config: { maxOutputTokens: settings.max_output_tokens } });
    const scriptText = (result.text ?? '').trim();
    if (!scriptText) throw new Error('Gemini returned empty script.');

    // Merge into existing script array at item_index
    const existingScript: any[] = Array.isArray(lesson.script) ? lesson.script : [];
    const updatedScript = [...existingScript];
    while (updatedScript.length <= item_index) updatedScript.push(null);
    updatedScript[item_index] = { title: headerTitle, script: scriptText };

    let updateQuery = sb
      .from('Aura_Lessons')
      .update({ script: updatedScript, updated_at: new Date().toISOString() })
      .eq('id', lesson_id);
    updateQuery = lesson.script === null ? updateQuery.is('script', null)
      : updateQuery.filter('script', 'eq', JSON.stringify(lesson.script));
    updateQuery = lesson.contents === null ? updateQuery.is('contents', null)
      : updateQuery.filter('contents', 'eq', JSON.stringify(lesson.contents));
    const { data: updatedRows, error: updateErr } = await updateQuery.select('id');

    if (updateErr) throw new Error(`DB update failed: ${updateErr.message}`);
    if (updatedRows?.length !== 1) return jsonResp(409, { error: 'Lesson script or video content changed during generation. Reload and try again.' });

    return jsonResp(200, { ok: true, title: headerTitle, script: scriptText, item_index });

  } catch (e: any) {
    console.error('[aura-generate-lesson-script]', e?.message ?? e);
    return jsonResp(500, { error: e?.message ?? 'Unknown error' });
  }
});
