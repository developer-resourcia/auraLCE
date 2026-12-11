import { createClient } from 'npm:@supabase/supabase-js@2';
// Supabase Edge Function: gemini-chat
//
// Secure backend bridge to Google Vertex AI (Gemini).
// The GCP Service Account key never leaves the server.
//
// Deploy: supabase functions deploy gemini-chat
// Required secrets: GCP_SERVICE_ACCOUNT_JSON, OPENAI_API_KEY

import { GoogleGenAI } from 'npm:@google/genai@1';
import { DEFAULT_ENGINE_MODEL_ID, ENGINE_MODELS, resolveEngineModel } from '../../../../utils/engineGenerationModels';
import { createEngineOpenAIProvider } from '../../../../utils/engineOpenAIProvider';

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


function resolveModel(requested: unknown) {
  if (requested !== undefined && (typeof requested !== 'string' || !/^[a-z0-9][a-z0-9.-]{0,119}$/.test(requested))) throw new Error('Invalid model ID.');
  const modelId = requested?.trim() || DEFAULT_ENGINE_MODEL_ID;
  const data = resolveEngineModel(ENGINE_MODELS, modelId);
  if (!data) throw new Error('Selected model or configured default is unavailable. No fallback model was used.');
  return data;
}

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_INLINE_IMAGES = 5;
const MAX_PROVIDER_ATTEMPTS = 2;
const PROVIDER_RETRY_DELAY_MS = 800;
const openAIProvider = createEngineOpenAIProvider({
  apiKey: () => Deno.env.get('OPENAI_API_KEY'),
});

const providerErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error ?? 'Unknown AI provider error');

const isRetryableProviderError = (error: unknown) => {
  const message = providerErrorMessage(error).toLowerCase();
  const status =
    error && typeof error === 'object' && typeof (error as { status?: unknown }).status === 'number'
      ? (error as { status: number }).status
      : null;
  return (
    status === 429 ||
    (status !== null && status >= 500 && status <= 504) ||
    /retryable|gateway timeout|timed out|timeout|temporarily unavailable|resource exhausted|rate limit|connection reset|econnreset/i.test(
      message,
    )
  );
};

const isProviderTimeout = (error: unknown) =>
  /gateway timeout|timed out|timeout/i.test(providerErrorMessage(error));

const waitForRetry = (signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, PROVIDER_RETRY_DELAY_MS);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason ?? new DOMException('Request cancelled.', 'AbortError'));
      },
      { once: true },
    );
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'Use POST.' });
  const caller = await createCaller(req);
  if (!caller) return json(401, { error: 'Sign in required.' });
  let providerName = 'AI provider';
  let providerCode = 'AI_PROVIDER';
  try {
    const { data, error } = await caller.rpc('aura_generation_reserve', { p_request_id: crypto.randomUUID() });
    if (error || typeof data?.allowed !== 'boolean') return json(503, { error: 'Generation safety limits are unavailable.' });
    if (!data.allowed) return json(429, { error: 'Generation limit reached. Try again later.' });
  } catch { return json(503, { error: 'Generation safety limits are unavailable.' }); }

  try {
    // 1. Parse request
    const { prompt, model, images } = await req.json() as {
      prompt?: string;
      model?: string;
      images?: Array<{ mimeType?: string; data?: string; name?: string }>;
    };
    if (typeof prompt !== 'string' || !prompt.trim()) return json(400, { error: 'prompt is required.' });
    const settings = resolveModel(model);
    providerName = settings.provider === 'openai' ? 'OpenAI' : 'Vertex AI';
    providerCode = settings.provider === 'openai' ? 'OPENAI' : 'VERTEX';

    const validImages = Array.isArray(images)
      ? images
          .slice(0, MAX_INLINE_IMAGES)
          .filter(
            (img): img is { mimeType: string; data: string; name?: string } =>
              Boolean(img) &&
              typeof img.mimeType === 'string' &&
              ALLOWED_IMAGE_MIME_TYPES.has(img.mimeType.toLowerCase()) &&
              typeof img.data === 'string' &&
              img.data.trim().length > 0,
          )
          .map(img => ({
            name: img.name,
            mimeType: img.mimeType.toLowerCase() as 'image/png' | 'image/jpeg' | 'image/webp',
            data: img.data.trim(),
          }))
      : [];

    let generateOnce: () => Promise<{ text: string }>;
    if (settings.provider === 'openai') {
      generateOnce = () => openAIProvider(prompt, req.signal, settings.model_id, settings, validImages);
    } else {
      const saRaw = Deno.env.get('GCP_SERVICE_ACCOUNT_JSON');
      if (!saRaw) throw new Error('GCP_SERVICE_ACCOUNT_JSON secret not set.');
      const sa = JSON.parse(saRaw) as {
        project_id: string;
        client_email: string;
        private_key: string;
      };
      const ai = new GoogleGenAI({
        // Keep SDK retries disabled here: the explicit loop below permits exactly
        // one observable retry and never retries validation/authentication errors.
        httpOptions: { timeout: Math.min(settings.timeout_ms, 55000), retryOptions: { attempts: 1 } },
        vertexai: true,
        project: sa.project_id,
        location: settings.location,
        googleAuthOptions: {
          credentials: {
            client_email: sa.client_email,
            private_key: sa.private_key,
          },
        },
      });
      const inlineImageParts = validImages.map(img => ({
        inlineData: { mimeType: img.mimeType, data: img.data },
      }));
      const contents =
        inlineImageParts.length > 0
          ? [{ role: 'user', parts: [{ text: prompt }, ...inlineImageParts] }]
          : prompt;
      generateOnce = async () => {
        const result = await ai.models.generateContent({
          model: settings.model_id,
          contents,
          config: { maxOutputTokens: settings.max_output_tokens },
        });
        return { text: result.text ?? '' };
      };
    }

    let result: { text: string } | null = null;
    let lastProviderError: unknown = null;
    let attempts = 0;
    for (attempts = 1; attempts <= MAX_PROVIDER_ATTEMPTS; attempts += 1) {
      try {
        result = await generateOnce();
        break;
      } catch (error) {
        lastProviderError = error;
        const retryable = isRetryableProviderError(error);
        console.error(
          `[gemini-chat] ${providerName} attempt ${attempts}/${MAX_PROVIDER_ATTEMPTS}:`,
          providerErrorMessage(error),
        );
        if (!retryable || attempts >= MAX_PROVIDER_ATTEMPTS || req.signal.aborted) throw error;
        await waitForRetry(req.signal);
      }
    }
    if (!result) throw lastProviderError ?? new Error(`${providerName} returned no result.`);

    const text = result.text;

    return json(200, { ok: true, text, attempts });

  } catch (e: any) {
    const msg = e?.message ?? String(e);
    console.error('[gemini-chat]', msg);
    if (isProviderTimeout(e)) {
      return json(504, {
        error: `${providerName} did not respond before the gateway deadline.`,
        code: `${providerCode}_GATEWAY_TIMEOUT`,
        details: `The selected model timed out after ${MAX_PROVIDER_ATTEMPTS} controlled attempts. No fallback model was used and no curriculum content was changed.`,
      });
    }
    if (isRetryableProviderError(e)) {
      return json(503, {
        error: `${providerName} is temporarily unavailable.`,
        code: `${providerCode}_TEMPORARILY_UNAVAILABLE`,
        details: `The provider remained unavailable after ${MAX_PROVIDER_ATTEMPTS} controlled attempts. No fallback model was used and no curriculum content was changed.`,
      });
    }
    return json(502, {
      error: 'The selected model could not complete this request. No fallback model was used.',
      code: `${providerCode}_PROVIDER_ERROR`,
      details: 'The provider rejected the request with a non-retryable error. Check the Edge Function logs for the original server-side message.',
    });
  }
});
