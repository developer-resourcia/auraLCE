import { z } from 'zod';
import { supabase } from './supabase/client';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase/info';
import type { ProposalTransport } from './engineProposalRequests';
import { DEFAULT_ENGINE_MODEL_ID, engineModelIdSchema, resolveEngineModel, toBackendModelId, type EngineGenerationModel } from './engineGenerationModels';
import { EngineChatDiagnosticError, inferDiagnosticProbableCauses } from './engineChatTransport';
import type { EngineGenerationImageInput } from './engineResponseHandler';

const responseSchema = z.object({ requestId: z.string(), targetId: z.string(), stage: z.string(), revision: z.string(), after: z.unknown(), report: z.unknown() }).strict();

export function createEngineGenerationTransport(
  prompt: string,
  model: EngineGenerationModel = DEFAULT_ENGINE_MODEL_ID,
  images?: ReadonlyArray<EngineGenerationImageInput>,
): ProposalTransport {
  if (!engineModelIdSchema.safeParse(model).success) throw new Error('Unsupported generation model.');
  const backendModel = toBackendModelId(model);
  const modelSettings = resolveEngineModel(undefined, backendModel);
  const validImages = Array.isArray(images)
    ? images.filter(img => img && typeof img.mimeType === 'string' && typeof img.data === 'string' && img.data.trim().length > 0)
    : [];
  return async input => {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) throw new Error('Sign in before generating content.');
    const signal = AbortSignal.any([input.signal, AbortSignal.timeout(150000)]);
    const basePayload = {
      requestId: input.proposalId,
      targetId: input.targetId,
      stage: input.stage,
      expectedRevision: input.baseline.revision,
      prompt,
      context: input.context,
      model: backendModel,
    };
    const sendRequest = (includeImages: boolean) =>
      fetch(`${SUPABASE_URL}/functions/v1/engine-generate`, {
        method: 'POST',
        signal,
        headers: {
          Authorization: `Bearer ${data.session.access_token}`,
          apikey: SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(
          includeImages && validImages.length > 0
            ? { ...basePayload, images: validImages }
            : basePayload,
        ),
      });

    const startedMs = Date.now();
    let response = await sendRequest(validImages.length > 0);
    if (validImages.length > 0 && (response.status === 400 || response.status === 413)) {
      response = await sendRequest(false);
    }
    const durationMs = Date.now() - startedMs;
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const serverError = typeof body?.error === 'string' ? body.error : `Proposal request failed (${response.status}). No content was saved.`;
      const serverDetails = typeof body?.details === 'string' ? body.details : typeof body?.reason === 'string' ? body.reason : undefined;
      throw new EngineChatDiagnosticError(serverError, {
        endpoint: 'engine-generate',
        httpStatus: response.status,
        requestedModel: model,
        backendModel,
        location: modelSettings?.location,
        promptChars: prompt.length,
        imageCount: validImages.length,
        durationMs,
        serverError,
        ...(serverDetails ? { serverDetails } : {}),
        probableCauses: inferDiagnosticProbableCauses({
          endpoint: 'engine-generate',
          httpStatus: response.status,
          requestedModel: model,
          backendModel,
          location: modelSettings?.location,
          promptChars: prompt.length,
          serverError,
          serverDetails,
        }),
        timestamp: new Date().toISOString(),
      });
    }
    const output = responseSchema.parse(body);
    if (output.requestId !== input.proposalId || output.targetId !== input.targetId || output.stage !== input.stage || output.revision !== input.baseline.revision) {
      throw new Error('Proposal response does not match this workspace request.');
    }
    return { after: output.after, report: output.report };
  };
}
