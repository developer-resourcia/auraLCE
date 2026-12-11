import assert from "node:assert/strict"
import { createRequire } from "node:module"
import test from "node:test"

const require = createRequire(import.meta.url)
const { build } = createRequire(require.resolve("vite"))("esbuild")
const bundle = await build({
  entryPoints: ["src/utils/engineOpenAIProvider.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
})
const { createEngineOpenAIProvider } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
)
const modelsBundle = await build({
  entryPoints: ["src/utils/engineGenerationModels.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
})
const { ENGINE_MODELS, resolveEngineModel } = await import(
  `data:text/javascript;base64,${Buffer.from(modelsBundle.outputFiles[0].text).toString("base64")}`
)

const settings = {
  model_id: "gpt-5-mini",
  label: "GPT-5 Mini",
  provider: "openai",
  location: "global",
  max_output_tokens: 32768,
  timeout_ms: 120000,
  enabled: true,
}

test("OpenAI provider sends authorized multimodal Responses requests and normalizes usage", async () => {
  const provider = createEngineOpenAIProvider({
    apiKey: () => "server-secret",
    jsonOutput: true,
    fetch: async (url, options) => {
      assert.equal(url, "https://api.openai.com/v1/responses")
      assert.equal(options.headers.Authorization, "Bearer server-secret")
      const body = JSON.parse(options.body)
      assert.equal(body.model, "gpt-5-mini")
      assert.equal(body.max_output_tokens, 32768)
      assert.deepEqual(body.text, { format: { type: "json_object" } })
      assert.equal(body.input[0].content[0].type, "input_text")
      assert.equal(body.input[0].content[0].text, "Build a lesson.")
      assert.equal(body.input[0].content[1].type, "input_image")
      assert.equal(
        body.input[0].content[1].image_url,
        "data:image/png;base64,aW1hZ2U=",
      )
      return new Response(
        JSON.stringify({
          output_text: '{"after":{},"report":{}}',
          usage: { input_tokens: 10, output_tokens: 20, total_tokens: 30 },
        }),
        { status: 200 },
      )
    },
  })

  const result = await provider(
    "Build a lesson.",
    new AbortController().signal,
    "gpt-5-mini",
    settings,
    [{ mimeType: "image/png", data: "aW1hZ2U=" }],
  )
  assert.equal(result.text, '{"after":{},"report":{}}')
  assert.deepEqual(result.usage, {
    promptTokenCount: 10,
    candidatesTokenCount: 20,
    totalTokenCount: 30,
  })
})

test("OpenAI provider rejects missing credentials and provider/model mismatches before fetch", async () => {
  let calls = 0
  const provider = createEngineOpenAIProvider({
    apiKey: () => undefined,
    fetch: async () => {
      calls += 1
      throw new Error("unreachable")
    },
  })
  await assert.rejects(
    provider("Prompt", new AbortController().signal, "gpt-5-mini", settings),
    /OPENAI_API_KEY/,
  )
  await assert.rejects(
    provider("Prompt", new AbortController().signal, "gpt-5", settings),
    /does not match/,
  )
  assert.equal(calls, 0)
})

test("OpenAI provider preserves retryable HTTP status without exposing credentials", async () => {
  const provider = createEngineOpenAIProvider({
    apiKey: () => "server-secret",
    fetch: async () =>
      new Response(
        JSON.stringify({ error: { message: "Rate limit reached." } }),
        { status: 429 },
      ),
  })
  await assert.rejects(
    provider("Prompt", new AbortController().signal, "gpt-5-mini", settings),
    (error) => {
      assert.equal(error.status, 429)
      assert.match(error.message, /Rate limit/)
      assert.ok(!error.message.includes("server-secret"))
      return true
    },
  )
})

test("Model catalogue includes gpt-4.1-mini as an enabled OpenAI model", () => {
  const resolved = resolveEngineModel(ENGINE_MODELS, "gpt-4.1-mini")
  assert.ok(resolved)
  assert.equal(resolved.model_id, "gpt-4.1-mini")
  assert.equal(resolved.label, "GPT-4.1 Mini")
  assert.equal(resolved.provider, "openai")
  assert.equal(resolved.enabled, true)
})
