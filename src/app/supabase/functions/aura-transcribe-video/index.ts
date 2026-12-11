// Supabase Edge Function: aura-transcribe-video
//
// Transcribes a video hosted at a public URL (e.g. a Cloudflare R2 public
// object) using Deepgram pre-recorded transcription. Deepgram fetches the
// remote file itself — we never proxy the video bytes through this function.
// Returns plain-text English transcript only (no timestamps).
//
// Deploy: supabase functions deploy aura-transcribe-video --no-verify-jwt
// Required secrets:
//   DEEPGRAM_API_KEY — Deepgram API key

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const jsonResp = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const apiKey = Deno.env.get('DEEPGRAM_API_KEY');
    if (!apiKey) return jsonResp(500, { error: 'DEEPGRAM_API_KEY is not configured' });

    let body: { url?: string };
    try {
      body = await req.json();
    } catch {
      return jsonResp(400, { error: 'Invalid JSON body' });
    }

    const url = typeof body.url === 'string' ? body.url.trim() : '';
    if (!url) return jsonResp(400, { error: 'A "url" to the video is required' });

    const params = new URLSearchParams({
      model: 'nova-3',
      smart_format: 'true',
      punctuate: 'true',
      paragraphs: 'true',
      language: 'en',
    });

    const dgRes = await fetch(`https://api.deepgram.com/v1/listen?${params}`, {
      method: 'POST',
      headers: {
        Authorization: `Token ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ url }),
    });

    if (!dgRes.ok) {
      const detail = await dgRes.text().catch(() => '');
      return jsonResp(502, { error: `Deepgram request failed (${dgRes.status})`, detail });
    }

    const data = await dgRes.json();
    const alt = data?.results?.channels?.[0]?.alternatives?.[0];

    // Prefer the paragraph-formatted transcript (nicer line breaks); fall back
    // to the flat transcript string.
    const paragraphTranscript: string | undefined = alt?.paragraphs?.transcript;
    const flatTranscript: string | undefined = alt?.transcript;
    const transcript = (paragraphTranscript || flatTranscript || '').trim();

    if (!transcript) return jsonResp(502, { error: 'Deepgram returned no transcript' });

    return jsonResp(200, { transcript });
  } catch (err) {
    return jsonResp(500, { error: String(err instanceof Error ? err.message : err) });
  }
});
