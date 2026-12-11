import {
  engineModelSchema,
  type EngineModelSettings,
} from "./engineGenerationModels"
import type { VertexInlineImageInput } from "./engineVertexProvider"

type OpenAIResponse = {
  output_text?: string
  output?: Array<{
    content?: Array<{
      type?: string
      text?: string
    }>
  }>
  usage?: {
    input_tokens?: number
    output_tokens?: number
    total_tokens?: number
  }
}

class OpenAIProviderError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = "OpenAIProviderError"
    this.status = status
  }
}

function extractResponseText(response: OpenAIResponse): string {
  if (typeof response.output_text === "string" && response.output_text.trim()) {
    return response.output_text.trim()
  }
  return (response.output ?? [])
    .flatMap((item) => item.content ?? [])
    .filter(
      (item) => item.type === "output_text" && typeof item.text === "string",
    )
    .map((item) => item.text!.trim())
    .filter(Boolean)
    .join("\n")
}

function normalizeUsage(usage: OpenAIResponse["usage"]) {
  if (!usage) return null
  return {
    promptTokenCount: usage.input_tokens ?? null,
    candidatesTokenCount: usage.output_tokens ?? null,
    totalTokenCount: usage.total_tokens ?? null,
  }
}

export function createEngineOpenAIProvider(dependencies: {
  apiKey: () => string | undefined
  fetch?: typeof fetch
  jsonOutput?: boolean
}) {
  const request = dependencies.fetch ?? fetch

  return async (
    prompt: string,
    signal: AbortSignal,
    model: string,
    configuration: EngineModelSettings,
    images?: ReadonlyArray<VertexInlineImageInput>,
  ) => {
    signal.throwIfAborted()
    const settings = engineModelSchema.parse(configuration)
    if (settings.provider !== "openai" || settings.model_id !== model) {
      throw new Error(
        "OpenAI model does not match the authorized catalogue selection.",
      )
    }
    const apiKey = dependencies.apiKey()?.trim()
    if (!apiKey) {
      throw new Error(
        "OpenAI credentials unavailable. Configure OPENAI_API_KEY on the server only.",
      )
    }
    const validImages = Array.isArray(images)
      ? images.filter(
          (image) =>
            image &&
            typeof image.mimeType === "string" &&
            typeof image.data === "string" &&
            image.data.trim(),
        )
      : []
    const content = [
      { type: "input_text", text: prompt },
      ...validImages.map((image) => ({
        type: "input_image",
        image_url: `data:${image.mimeType};base64,${image.data.trim()}`,
        detail: "auto",
      })),
    ]
    const response = await request("https://api.openai.com/v1/responses", {
      method: "POST",
      signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        input: [{ role: "user", content }],
        max_output_tokens: settings.max_output_tokens,
        ...(dependencies.jsonOutput
          ? { text: { format: { type: "json_object" } } }
          : {}),
      }),
    })
    if (!response.ok) {
      let providerMessage = ""
      try {
        const body = (await response.json()) as {
          error?: { message?: unknown }
        }
        providerMessage =
          typeof body?.error?.message === "string" ? body.error.message : ""
      } catch {
        // Provider bodies are intentionally optional and never returned to the browser.
      }
      throw new OpenAIProviderError(
        response.status,
        providerMessage ||
          `OpenAI request failed with status ${response.status}.`,
      )
    }
    const result = (await response.json()) as OpenAIResponse
    signal.throwIfAborted()
    const text = extractResponseText(result)
    if (!text)
      throw new Error("OpenAI returned no text. No automatic retry was made.")
    return { text, usage: normalizeUsage(result.usage) }
  }
}
