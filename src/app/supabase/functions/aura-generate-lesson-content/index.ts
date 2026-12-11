// Supabase Edge Function: aura-generate-lesson-content
//
// For every Aura_Lessons row belonging to a chapter:
//   1. Generates a learner-facing description from the lesson's source content
//   2. Generates per-video checkpoint MCQs from existing video transcripts
//
// Deploy: supabase functions deploy aura-generate-lesson-content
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

function generatedVideoQuestions(raw: unknown, previous: any[]): any[] {
  if (!Array.isArray(raw) || raw.length !== 5) throw new Error('Expected exactly five generated video questions.');
  const seen = new Set<string>();
  return raw.map((question: any, position: number) => {
    if (!question || typeof question.question !== 'string' || !question.question.trim()
      || !Array.isArray(question.options) || question.options.length !== 4
      || question.options.some((option: any) => typeof option !== 'string' || !option.trim())
      || !Number.isInteger(question.correctAnswer) || question.correctAnswer < 0 || question.correctAnswer > 3
      || typeof question.explanation !== 'string' || !question.explanation.trim()
      || (question.imageUrl !== undefined && typeof question.imageUrl !== 'string')) {
      throw new Error(`Generated question ${position + 1} is malformed.`);
    }
    const oldId = previous[position]?.id;
    const id = typeof oldId === 'string' && oldId.trim() === oldId && oldId && !/^q\d+$/.test(oldId) && !seen.has(oldId)
      ? oldId : `q_${crypto.randomUUID()}`;
    seen.add(id);
    return {
      id, index_id: position + 1, question: question.question, options: question.options,
      correctAnswer: question.correctAnswer, explanation: question.explanation,
      ...(question.imageUrl?.trim() ? { imageUrl: question.imageUrl } : {}),
    };
  });
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const jsonResp = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// ── Content extraction ────────────────────────────────────────────────────────

function extractSourceText(source: any): string {
  if (!Array.isArray(source)) return '';
  return source
    .flatMap((item: any) => {
      const parts: string[] = [];
      if (item.comment?.trim()) parts.push(`[Teacher context: ${item.comment.trim()}]`);
      if (item.content?.trim()) parts.push(item.content.replace(/<[^>]+>/g, '').trim().slice(0, 1200));
      return parts;
    })
    .filter(Boolean)
    .join('\n\n');
}

// ── Description prompt ────────────────────────────────────────────────────────

function buildDescriptionPrompt(params: {
  lessonTitle: string;
  contentText: string;
  audience: string;
  subjectName: string;
}): string {
  return `You are writing a brief lesson introduction for ${params.audience} students studying ${params.subjectName}.

Lesson topic: ${params.lessonTitle}

Content:
${params.contentText}

Write exactly ONE sentence that tells the learner what this lesson is about.
- Must be a single sentence — no more
- Simple, friendly language appropriate for ${params.audience}
- Prefer everyday words over technical ones
- Never mentions "the text", "the passage", "this content", or "according to"
- Reads like a teacher talking directly to the student

Return ONLY that one sentence. No labels, no quotes, no line breaks, no extra formatting.`;
}

// ── Checkpoint questions prompt ───────────────────────────────────────────────

function buildCheckpointPrompt(params: {
  lessonTitle: string;
  contentText: string;
  audience: string;
  subjectName: string;
}): string {
  return `You are a seasoned ${params.subjectName} examiner with decades of experience setting checkpoint questions for Cambridge International and the Ghana Education Service (GES). You know this subject deeply and you understand exactly how students at the ${params.audience} level think — where they get confused, what misconceptions they carry, and what genuine understanding looks like.

─── LESSON ──────────────────────────────────────────────────────────────
Title   : ${params.lessonTitle}
Audience: ${params.audience}
Subject : ${params.subjectName}

─── LESSON CONTENT ──────────────────────────────────────────────────────
${params.contentText}

─── YOUR TASK ───────────────────────────────────────────────────────────
Read the lesson content above thoroughly. Absorb it the way a subject expert would. Then generate exactly 5 multiple-choice checkpoint questions that reveal whether a student truly understood the lesson.

Do NOT lift sentences from the content word-for-word. Instead think about what a student must truly understand to have mastered this lesson, and craft questions that reveal whether they do.

─── QUESTION CRAFT ──────────────────────────────────────────────────────
1. DEPTH OVER RECALL — Avoid questions answered by reading a single sentence.
   Prefer questions that require the student to connect ideas, distinguish concepts, or apply knowledge.

2. THEORY ONLY — Never ask students to perform, draw, measure, observe physically, or do any hands-on task.

3. DISTRACTOR QUALITY — Wrong options must represent real misconceptions, not obviously silly fillers.
   Never use "all of the above" or "none of the above".

4. DIFFICULTY MIX:
   • ~40% foundational (understanding a key concept)
   • ~40% analytical (connecting or explaining relationships)
   • ~20% evaluative (comparing or distinguishing nuanced differences)

5. GRADE-CALIBRATED VOCABULARY — Every word must be one a ${params.audience} student already knows.
   Prefer "shows" over "demonstrates", "uses" over "utilises", "part" over "component".

─── EXPLANATION CRAFT ───────────────────────────────────────────────────
Write each explanation as a knowledgeable teacher talking directly to the student.
NEVER say "according to the text", "as stated", "the content says", or any phrase referencing the material.
Write as if the knowledge is simply true.

─── OUTPUT FORMAT ───────────────────────────────────────────────────────
Return ONLY a valid JSON array — no markdown fences, no commentary:
[{"question":"...","imageUrl":"https://... (optional — omit for text-only questions)","options":["A","B","C","D"],"correctAnswer":0,"explanation":"..."},...]

correctAnswer is the 0-based index of the correct option. Only include "imageUrl" when the question references a specific image. Output exactly 5 questions. Nothing else.`;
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
    const body = await req.json() as { chapter_id?: string; lesson_id?: string; video_id?: string; model?: string };
    if (!body.chapter_id && !body.lesson_id) {
      return jsonResp(400, { error: 'chapter_id or lesson_id is required.' });
    }
    if (body.video_id !== undefined && (!body.lesson_id || typeof body.video_id !== 'string' || !body.video_id.trim())) {
      return jsonResp(400, { error: 'A video_id requires a single lesson_id and a non-empty video id.' });
    }

    const { data: permitted, error: permissionError } = await caller.rpc('aura_generation_access', { p_kind: body.lesson_id ? 'Lesson' : 'Chapter', p_target_id: body.lesson_id ?? body.chapter_id });
    if (permissionError || permitted !== true) return jsonResp(403, { error: 'This target is unavailable or you do not have permission.' });

    const settings = await resolveModel(caller, body.model, 'google-vertex', 'text');

    const saRaw = Deno.env.get('GCP_SERVICE_ACCOUNT_JSON');
    if (!saRaw) return jsonResp(500, { error: 'GCP_SERVICE_ACCOUNT_JSON secret not set.' });
    const sa = JSON.parse(saRaw) as { project_id: string; client_email: string; private_key: string };

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const sb = caller;

    // Fetch lesson(s) — single by lesson_id or all for a chapter
    let lessonsQuery = sb
      .from('Aura_Lessons')
      .select('id, part_title, source, contents, chapter_id');

    if (body.lesson_id) {
      lessonsQuery = lessonsQuery.eq('id', body.lesson_id);
    } else {
      lessonsQuery = lessonsQuery
        .eq('chapter_id', body.chapter_id!)
        .order('order_index', { ascending: true });
    }

    const { data: lessons, error: lessonsErr } = await lessonsQuery;
    if (lessonsErr || !lessons?.length) {
      return jsonResp(404, { error: 'No lessons found.' });
    }

    // Resolve chapter_id for context lookup
    const chapter_id = body.chapter_id ?? (lessons[0] as any).chapter_id;

    // Fetch chapter → unit → subject → class context
    const { data: chapter } = await sb
      .from('Aura_Chapters')
      .select('id, title, unit_id')
      .eq('id', chapter_id)
      .maybeSingle();

    let subjectName = '', className = '', grade: string | null = null;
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
    }

    const audience = [className, grade ? `Grade ${grade}` : null].filter(Boolean).join(' – ') || 'K-12 students';

    const ai = new GoogleGenAI({
      httpOptions: { timeout: settings.timeout_ms, retryOptions: { attempts: 1 } },
      vertexai: true,
      project: sa.project_id,
      location: settings.location,
      googleAuthOptions: {
        credentials: { client_email: sa.client_email, private_key: sa.private_key },
      },
    });

    const results: { id: string; ok: boolean; error?: string; generated_video_ids?: string[]; skipped_video_count?: number }[] = [];

    for (const lesson of lessons) {
      const contentText = extractSourceText(lesson.source);
      if (!contentText.trim()) {
        results.push({ id: lesson.id, ok: false, error: 'Empty source — skipped.' });
        continue;
      }

      const context = { lessonTitle: lesson.part_title, contentText, audience, subjectName };

      try {
        const existingContents = lessonContents(lesson.contents);
        const videos = lessonVideos(existingContents);
        const targets = body.video_id !== undefined ? [selectedVideo(videos, body.video_id)] : videos.filter((video) => typeof video.transcript === 'string' && video.transcript.trim());
        for (const video of targets) {
          selectedVideo(videos, video.id);
          videoQuestions(video);
          if (typeof video.transcript !== 'string' || !video.transcript.trim()) throw new Error('Selected video needs a transcript before generating its questions.');
        }
        const descResult = await ai.models.generateContent({ model: settings.model_id, contents: buildDescriptionPrompt(context), config: { maxOutputTokens: settings.max_output_tokens } });

        const description = (descResult.text ?? '').trim();

        const generated = new Map<string, any[]>();
        for (const video of targets) {
          const qResult = await ai.models.generateContent({ model: settings.model_id, config: { maxOutputTokens: settings.max_output_tokens }, contents: buildCheckpointPrompt({
            ...context, lessonTitle: `${lesson.part_title} — ${video.title || 'Selected video'}`,
            contentText: video.transcript,
          }) });
          const rawQ = (qResult.text ?? '').trim()
            .replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
          const start = rawQ.indexOf('['), end = rawQ.lastIndexOf(']');
          if (start === -1 || end === -1) throw new Error('No JSON array in questions response.');
          generated.set(video.id, generatedVideoQuestions(JSON.parse(rawQ.slice(start, end + 1)), videoQuestions(video)));
        }
        const updatedContents = generated.size ? {
          ...existingContents,
          videos: videos.map((video) => generated.has(video.id) ? { ...video, questions: generated.get(video.id) } : video),
        } : lesson.contents;

        let updateQuery = sb
          .from('Aura_Lessons')
          .update({ description, ...(generated.size ? { contents: updatedContents } : {}), updated_at: new Date().toISOString() })
          .eq('id', lesson.id);
        updateQuery = lesson.contents === null ? updateQuery.is('contents', null)
          : updateQuery.filter('contents', 'eq', JSON.stringify(lesson.contents));
        const { data: updatedRows, error: updateErr } = await updateQuery.select('id');

        if (updateErr) throw new Error(`DB update failed: ${updateErr.message}`);
        if (updatedRows?.length !== 1) throw new Error('Lesson contents changed during generation. Reload and try again.');
        results.push({ id: lesson.id, ok: true, generated_video_ids: [...generated.keys()], skipped_video_count: videos.length - targets.length });

      } catch (err: any) {
        console.error(`[aura-generate-lesson-content] lesson ${lesson.id}:`, err?.message ?? err);
        results.push({ id: lesson.id, ok: false, error: err?.message ?? 'Unknown error' });
      }
    }

    const succeeded = results.filter(r => r.ok).length;
    return jsonResp(200, { ok: true, total: lessons.length, succeeded, results });

  } catch (e: any) {
    console.error('[aura-generate-lesson-content]', e?.message ?? e);
    return jsonResp(500, { error: e?.message ?? 'Unknown error' });
  }
});
