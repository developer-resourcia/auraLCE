import { createClient } from 'npm:@supabase/supabase-js@2';
import { GoogleGenAI } from 'npm:@google/genai@1';
import { createEngineGenerationHandler } from '../../../../utils/engineGenerationHandler';
import { createEngineReviewPersistence } from '../../../../utils/engineReviewPersistence';
import { ENGINE_MODELS, resolveEngineModel } from '../../../../utils/engineGenerationModels';
import { createEngineOpenAIProvider } from '../../../../utils/engineOpenAIProvider';
import { createEngineVertexProvider } from '../../../../utils/engineVertexProvider';

const vertexProvider = createEngineVertexProvider({
  credentials: () => Deno.env.get('GCP_SERVICE_ACCOUNT_JSON'),
  client: configuration => new GoogleGenAI(configuration),
});
const openAIProvider = createEngineOpenAIProvider({
  apiKey: () => Deno.env.get('OPENAI_API_KEY'),
  jsonOutput: true,
});

Deno.serve(createEngineGenerationHandler({
  enabled: () => Deno.env.get('ENGINE_AI_ENABLED') !== 'false',
  authenticate: async request => {
    const authorization = request.headers.get('Authorization');
    if (!authorization?.match(/^Bearer\s+\S+$/i)) return null;
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authorization } }, auth: { persistSession: false },
    });
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) return null;
    return {
      model: async modelId => resolveEngineModel(ENGINE_MODELS, modelId),
      finish: async (requestId, status, durationMs, usage, model) => {
        const meter = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
        const result = await meter.rpc('aura_generation_finish_model', { p_actor: data.user.id, p_request_id: requestId, p_status: status, p_duration_ms: durationMs, p_usage: usage, p_model: model });
        if (result.error) {
          const fallback = await meter.rpc('aura_generation_finish', { p_actor: data.user.id, p_request_id: requestId, p_status: status, p_duration_ms: durationMs, p_usage: usage });
          if (fallback.error) throw new Error('Usage recording unavailable.');
        }
      },
      read: input => createEngineReviewPersistence(client).read(input.targetId, input.stage),
      source: async input => {
        const { data, error } = await client.rpc('aura_generation_source', { p_stage: input.stage, p_target_id: input.targetId });
        if (error) throw new Error('Source unavailable.');
        return data;
      },
      reserve: async requestId => {
        const { data, error } = await client.rpc('aura_generation_reserve_pro', { p_request_id: requestId, p_engine: true });
        if (error || !data || typeof data.allowed !== 'boolean') throw new Error('Quota unavailable.');
        return data;
      },
    };
  },
  generate: (prompt, signal, model, settings, images) =>
    settings.provider === 'openai'
      ? openAIProvider(prompt, signal, model, settings, images)
      : vertexProvider(prompt, signal, model, settings, images),
}));
