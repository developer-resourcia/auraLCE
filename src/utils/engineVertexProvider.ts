import { engineModelSchema, type EngineModelSettings } from './engineGenerationModels';

type VertexConfiguration = {
  vertexai: true;
  project: string;
  location: string;
  googleAuthOptions: { credentials: { client_email: string; private_key: string } };
};
export type VertexInlineImageInput = {
  name?: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  data: string;
};

type VertexRequest = {
  model: string;
  contents:
    | string
    | Array<{
        role: 'user';
        parts: Array<
          | { inlineData: { mimeType: string; data: string } }
          | { text: string }
        >;
      }>;
  config: {
    responseMimeType: string;
    temperature: number;
    maxOutputTokens: number;
    abortSignal: AbortSignal;
    httpOptions: { timeout: number; retryOptions: { attempts: number } };
  };
};
type VertexClient = { models: { generateContent: (request: VertexRequest) => Promise<{ text?: string; usageMetadata?: unknown }> } };

export function createEngineVertexProvider(dependencies: {
  credentials: () => string | undefined;
  client: (configuration: VertexConfiguration) => VertexClient;
}) {
  return async (
    prompt: string,
    signal: AbortSignal,
    model: string,
    configuration: EngineModelSettings,
    images?: ReadonlyArray<VertexInlineImageInput>,
  ) => {
    signal.throwIfAborted();
    const settings = engineModelSchema.parse(configuration);
    if (settings.model_id !== model) throw new Error('Vertex model does not match the authorized catalogue selection.');
    let credentials: { project_id: string; client_email: string; private_key: string };
    try {
      const parsed = JSON.parse(dependencies.credentials() ?? '{}');
      if (parsed.type !== 'service_account' || typeof parsed.project_id !== 'string' || !parsed.project_id.trim()
        || typeof parsed.client_email !== 'string' || !parsed.client_email.endsWith('.iam.gserviceaccount.com')
        || typeof parsed.private_key !== 'string' || !parsed.private_key.includes('-----BEGIN PRIVATE KEY-----')) throw new Error();
      credentials = parsed;
    } catch {
      throw new Error('Vertex credentials unavailable. Configure GCP_SERVICE_ACCOUNT_JSON on the server only.');
    }
    const client = dependencies.client({ vertexai: true, project: credentials.project_id, location: settings.location,
      googleAuthOptions: { credentials: { client_email: credentials.client_email, private_key: credentials.private_key } } });
    signal.throwIfAborted();
    const validImages = Array.isArray(images)
      ? images.filter(img => img && typeof img.mimeType === 'string' && typeof img.data === 'string' && img.data.trim().length > 0)
      : [];
    const contents: VertexRequest['contents'] =
      validImages.length > 0
        ? [
            {
              role: 'user',
              parts: [
                { text: prompt },
                ...validImages.map(img => ({
                  inlineData: {
                    mimeType: img.mimeType,
                    data: img.data.trim(),
                  },
                })),
              ],
            },
          ]
        : prompt;
    const result = await client.models.generateContent({ model, contents,
      config: { responseMimeType: 'application/json', temperature: 0.2, maxOutputTokens: settings.max_output_tokens,
        abortSignal: signal, httpOptions: { timeout: settings.timeout_ms, retryOptions: { attempts: 1 } } } });
    signal.throwIfAborted();
    if (!result.text?.trim()) throw new Error('Vertex returned no text. No automatic retry was made.');
    return { text: result.text, usage: result.usageMetadata ?? null };
  };
}
