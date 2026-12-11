import { createClient } from 'npm:@supabase/supabase-js@2';
// Supabase Edge Function: aura-generate-audio
//
// Converts a lesson script section to MP3 via the configured OpenAI TTS model.
// then uploads the result to a Google Drive folder using OAuth 2.0.
// Returns the Drive /preview URL (playable in an <iframe>) to the frontend.
//
// Deploy: supabase functions deploy aura-generate-audio
// Required secrets:
//   OPENAI_TTS_API              — OpenAI API key
//   TTS_GOOGLE_CLIENT_ID        — OAuth2 client ID
//   TTS_GOOGLE_CLIENT_SECRET    — OAuth2 client secret
//   TTS_GOOGLE_REFRESH_TOKEN    — OAuth2 refresh token (long-lived)
//   TTS_GOOGLE_DRIVE_FOLDER_ID  — destination folder ID

import OpenAI from 'npm:openai@4';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const jsonResp = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// ── Google OAuth2 / Drive helpers ──────────────────────────────────────────────

async function getAccessToken(clientId: string, clientSecret: string, refreshToken: string): Promise<string> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id:     clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type:    'refresh_token',
    }),
  });
  const data = await res.json() as { access_token?: string; error?: string; error_description?: string };
  if (!data.access_token) {
    throw new Error(`Google OAuth2 failed: ${data.error_description ?? data.error ?? JSON.stringify(data)}`);
  }
  return data.access_token;
}

async function uploadToDrive(
  token: string,
  filename: string,
  audioBuffer: ArrayBuffer,
  folderId: string,
): Promise<string> {
  const boundary = 'aura_audio_boundary';
  const meta = JSON.stringify({ name: filename, parents: [folderId], mimeType: 'audio/mpeg' });
  const enc = new TextEncoder();

  const p1 = enc.encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n`);
  const p2 = enc.encode(`--${boundary}\r\nContent-Type: audio/mpeg\r\n\r\n`);
  const p3 = enc.encode(`\r\n--${boundary}--`);

  const body = new Uint8Array(p1.length + p2.length + audioBuffer.byteLength + p3.length);
  body.set(p1, 0);
  body.set(p2, p1.length);
  body.set(new Uint8Array(audioBuffer), p1.length + p2.length);
  body.set(p3, p1.length + p2.length + audioBuffer.byteLength);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    },
  );

  const file = await uploadRes.json() as { id?: string; error?: unknown };
  if (!file.id) throw new Error(`Drive upload failed: ${JSON.stringify(file.error ?? file)}`);

  // Make the file publicly readable so the preview URL works without auth
  await fetch(`https://www.googleapis.com/drive/v3/files/${file.id}/permissions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ role: 'reader', type: 'anyone' }),
  });

  return file.id;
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
    if (error || !data.user) return null;
    const { data: teacher, error: teacherError } = await client.from('Aura_Teachers').select('id').eq('id', data.user.id).maybeSingle();
    return teacherError || !teacher ? null : client;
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
    const { script_text, title, model } = await req.json() as {
      model?: string;
      script_text?: string;
      title?: string;
    };

    if (!script_text?.trim()) return jsonResp(400, { error: 'script_text is required.' });
    if (!title?.trim())       return jsonResp(400, { error: 'title is required.' });

    const settings = await resolveModel(caller, model, 'openai', 'speech');
    const openAiKey     = Deno.env.get('OPENAI_TTS_API');
    const clientId      = Deno.env.get('TTS_GOOGLE_CLIENT_ID');
    const clientSecret  = Deno.env.get('TTS_GOOGLE_CLIENT_SECRET');
    const refreshToken  = Deno.env.get('TTS_GOOGLE_REFRESH_TOKEN');
    const folderId      = Deno.env.get('TTS_GOOGLE_DRIVE_FOLDER_ID');

    if (!openAiKey)    return jsonResp(500, { error: 'OPENAI_TTS_API secret not set.' });
    if (!clientId)     return jsonResp(500, { error: 'TTS_GOOGLE_CLIENT_ID secret not set.' });
    if (!clientSecret) return jsonResp(500, { error: 'TTS_GOOGLE_CLIENT_SECRET secret not set.' });
    if (!refreshToken) return jsonResp(500, { error: 'TTS_GOOGLE_REFRESH_TOKEN secret not set.' });
    if (!folderId)     return jsonResp(500, { error: 'TTS_GOOGLE_DRIVE_FOLDER_ID secret not set.' });

    // ── 1. OpenAI TTS ──────────────────────────────────────────────────────────
    const openai = new OpenAI({ apiKey: openAiKey, timeout: settings.timeout_ms, maxRetries: 0 });

    const ttsInstructions = [
      'Accent/Affect: Warm, refined, and gently instructive — like a brilliant and approachable teacher who loves their subject.',
      'Tone: Calm, encouraging, and clear. Every concept is explained with patience and genuine care for the student.',
      'Pacing: Deliberate and well-paced. Pause naturally between ideas to let the listener absorb each point.',
      'Emotion: Supportive and pleasantly enthusiastic. Convey genuine enjoyment of the material without being overly energetic.',
      'Pronunciation: Articulate subject-specific terminology with gentle emphasis so students can hear and learn the correct form.',
      'Personality: Friendly and approachable with a touch of authority. Guide the student confidently and warmly through each concept.',
    ].join('\n');

    const speech = await openai.audio.speech.create({
      model: settings.model_id,
      voice: 'marin',
      input: script_text,
      instructions: ttsInstructions,
    } as any);

    const audioBuffer = await speech.arrayBuffer();

    // ── 2. Google Drive upload ─────────────────────────────────────────────────
    const accessToken = await getAccessToken(clientId, clientSecret, refreshToken);
    const filename = `${title.replace(/[/\\?%*:|"<>]/g, '_')}.mp3`;
    const fileId   = await uploadToDrive(accessToken, filename, audioBuffer, folderId);

    // /preview URL renders Google's own media player inside an <iframe> — plays MP3s.
    const audioUrl    = `https://drive.google.com/file/d/${fileId}/preview`;
    // Direct download URL for the download button.
    const downloadUrl = `https://drive.google.com/uc?export=download&id=${fileId}`;

    return jsonResp(200, { ok: true, audioUrl, downloadUrl, fileId, title });

  } catch (e: any) {
    console.error('[aura-generate-audio]', e?.message ?? e);
    return jsonResp(500, { error: e?.message ?? 'Unknown error' });
  }
});
