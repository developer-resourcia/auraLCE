import { z } from 'zod';

export const engineModelIdSchema = z.string().regex(/^(?:gemini|gpt)-[a-z0-9][a-z0-9.-]{0,99}$/);
export const engineModelSchema = z.object({
  model_id: engineModelIdSchema,
  label: z.string().min(1).max(100),
  provider: z.enum(['google-vertex', 'openai']),
  location: z.string().regex(/^(global|[a-z]+-[a-z]+[0-9])$/),
  max_output_tokens: z.number().int().min(1024).max(65536),
  timeout_ms: z.number().int().min(10000).max(120000),
  enabled: z.literal(true),
}).strict().superRefine((model, context) => {
  const validPrefix =
    (model.provider === 'google-vertex' && model.model_id.startsWith('gemini-')) ||
    (model.provider === 'openai' && model.model_id.startsWith('gpt-'));
  if (!validPrefix) {
    context.addIssue({ code: 'custom', path: ['model_id'], message: 'Model ID does not match its provider.' });
  }
});
export const engineModelCatalogueSchema = z.array(engineModelSchema).max(100);
export type EngineGenerationModel = string;
export type EngineModelSettings = z.infer<typeof engineModelSchema>;

/**
 * Frontend-managed model catalogue for AuraForgeLCE.
 * Add or update models here instead of maintaining a database table.
 */
export const DEFAULT_ENGINE_MODEL_ID = 'gemini-3.8-flash';
export const ENGINE_MODELS: EngineModelSettings[] = [
  {
    model_id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    provider: 'google-vertex',
    location: 'global',
    max_output_tokens: 32768,
    timeout_ms: 120000,
    enabled: true,
  },
  {
    model_id: 'gemini-3.6-flash',
    label: 'Gemini 3.6 Flash',
    provider: 'google-vertex',
    location: 'global',
    max_output_tokens: 32768,
    timeout_ms: 120000,
    enabled: true,
  },
  {
    model_id: 'gemini-3.1-pro-preview',
    label: 'Gemini 3.1 Pro',
    provider: 'google-vertex',
    location: 'global',
    max_output_tokens: 32768,
    timeout_ms: 120000,
    enabled: true,
  },
  {
    model_id: 'gemini-4-argon',
    label: 'Gemini 4 Argon',
    provider: 'google-vertex',
    location: 'global',
    max_output_tokens: 32768,
    timeout_ms: 120000,
    enabled: true,
  },
  {
    model_id: 'gpt-6-sol',
    label: 'GPT-6 Sol',
    provider: 'openai',
    location: 'global',
    max_output_tokens: 32768,
    timeout_ms: 120000,
    enabled: true,
  },
  {
    model_id: 'gpt-5',
    label: 'GPT-5',
    provider: 'openai',
    location: 'global',
    max_output_tokens: 32768,
    timeout_ms: 120000,
    enabled: true,
  },
  {
    model_id: 'gpt-5-mini',
    label: 'GPT-5 Mini',
    provider: 'openai',
    location: 'global',
    max_output_tokens: 32768,
    timeout_ms: 120000,
    enabled: true,
  },
  {
    model_id: 'gpt-4.1-mini',
    label: 'GPT-4.1 Mini',
    provider: 'openai',
    location: 'global',
    max_output_tokens: 32768,
    timeout_ms: 120000,
    enabled: true,
  },
];
export const DEFAULT_ENGINE_MODELS = ENGINE_MODELS;

export function resolveEngineModel(catalogue: unknown = ENGINE_MODELS, modelId: string = DEFAULT_ENGINE_MODEL_ID): EngineModelSettings | null {
  return engineModelCatalogueSchema.parse(catalogue).find(model => model.model_id === modelId && model.enabled) ?? null;
}

/**
 * Returns the exact selected model_id from ENGINE_MODELS without hardcoded rewrites.
 */
export function toBackendModelId(modelId: string = DEFAULT_ENGINE_MODEL_ID): string {
  return modelId.trim() || DEFAULT_ENGINE_MODEL_ID;
}
