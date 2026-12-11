# Pro generation profile

This is a configurable single-operator profile, not a paid subscription or a claim of enterprise certification.

## Deploy

1. Run `03_generation_limits.sql` first if not already deployed, then run `supabase/sql/review/04_pro_generation_usage.sql`, `05_generation_model_usage.sql`, `06_generation_model_catalogue.sql`, and `07_generation_provider_defaults.sql` once, in order. Skip already applied migrations.
2. Redeploy the standalone `supabase/functions/engine-generate/index.ts` with JWT verification enabled. It uses the existing server-only Supabase service-role key **only** to record usage through a restricted RPC. Curriculum reads and approval retain caller permissions.
3. Republish the frontend. Type `/usage` in Engine chat, in either Plan or Generate mode, to see your own usage. It makes no AI call and consumes no allowance.
4. Keep `ENGINE_AI_ENABLED=false` until the outstanding live authorization and generation checks are complete.

## Allowances

- 200 attempts per rolling hour, 3,000 per rolling 24 hours, shared across Engine and legacy generators.
- Two concurrent Engine jobs per user; a three-minute reservation lease prevents permanently stuck slots after worker failure. Expired jobs become `unknown`, not presumed successful or free.
- Engine prompt: 24,000 characters. Stored document and authorized source: 1,000,000 characters each. Combined context must still fit the provider's token window.
- Engine output: 32,768 tokens, with a 2,000,000-character response guard.
- Engine provider timeout: 120 seconds. Browser deadline: 150 seconds. Infrastructure may impose a lower runtime limit. Larger jobs should eventually move to a durable queue rather than increasing timeouts indefinitely.
- No automatic provider retries. Attempts, including failed or cancelled ones, consume rate allowances. Cancellation may still incur provider charges.

Change quotas server-side in SQL, not client code:

```sql
update public."Aura_GenerationPolicy"
set hourly_limit = 200, daily_limit = 3000, concurrent_limit = 2
where singleton;
```

## Measurements and limitations

`aura_generation_usage()` returns caller-only rolling-hour/day counts, UTC calendar-month counts, validated proposals, measured total tokens, unmetered attempts, and the latest 50 request records. Records contain request IDs, timestamps, outcomes, elapsed time, and provider-reported prompt/output/total tokens—no prompt, source or generated content.

Token total may include thinking tokens, so prompt plus output need not equal total. Missing provider measurements remain null, not zero. Provider errors, cancellation, timeout, lost acknowledgements or metering failures can leave usage unknown. Reserved rows remain for reconciliation; recording failure is logged without discarding a valid proposal. Legacy generators count attempts but do not report tokens, durations or completion; they are explicitly `legacy_untracked`. The concurrency limit applies to Engine jobs, not legacy batch jobs.

Usage is not a billing ledger or spending cap. Configure Google Cloud Billing budgets/alerts and consult provider billing for actual charges; alerts alone do not stop spend. Larger allowances can produce substantial costs. No monthly token budget, monetary cutoff, queue, or automatic retention deletion is implemented. Retain request IDs to prevent duplicate attempts; any future archival strategy must preserve that guarantee.

Only the trusted server can finalize measurements. Signed-in clients cannot read or mutate ledger tables directly or finalize their own records. The usage RPC reveals only the caller's records. Proposal validation and explicit approval remain mandatory and unchanged.

## Model selection

The Engine dropdown loads enabled entries from `Aura_GenerationModels` through the authenticated `aura_generation_models()` RPC. Each option's value is the actual API model ID, not its label. Selection is captured when Generate is clicked; changing it later affects the next request, not the running one. The server independently checks enabled status and obtains region/output/timeout settings before reserving quota or calling AI. Missing or invalid catalogue data fails closed. Labels stored by the old selector migrate to matching IDs; unavailable selections are not silently replaced.

The catalogue starts with `gemini-2.5-flash` in `us-central1` and `gemini-3.1-pro-preview` in `global`. Providers are currently restricted to `google-vertex`, IDs to Gemini model IDs, output to at most 65,536 tokens, and timeouts to at most 120 seconds. These safety bounds require code changes if a future model needs settings outside them; an entirely new provider requires an adapter. No secrets belong in catalogue rows. Credentials stay server-side and allowances are shared. Pro may cost more or be unavailable for your project; no fallback occurs. Preview availability is not a production SLA. Confirm project access before using it.

### Add or disable models

Use Supabase SQL as an administrator; clients cannot edit the catalogue. Replace the placeholder with a real published Vertex model ID and verify that its region and token limit are supported:

```sql
insert into public."Aura_GenerationModels"
  (model_id, label, provider, location, max_output_tokens, timeout_ms, enabled)
values
  ('gemini-replace-with-official-id', 'New Gemini model', 'google-vertex', 'global', 32768, 120000, true);
```

This example is a template, not a real model to deploy. After adding a supported model, reload the app; no frontend or Edge Function redeployment is needed. Rename its label without changing its API ID. To remove it from selection, set `enabled=false` rather than deleting the row, preserving in-flight usage recording. Existing older workers must first be redeployed to the catalogue-aware implementation.

Migration 07 makes all eight functions catalogue-aware. Engine requires the selected Gemini model. Each legacy endpoint accepts optional `model` (the exact API ID); if omitted, it resolves its provider/capability default from the database. Explicit disabled/missing/incompatible selections are rejected, never replaced with a default. Gemini text endpoints use Google Vertex text entries; bibliography uses Anthropic text entries; audio uses OpenAI speech entries. The Engine chat dropdown is not a global switch for unrelated legacy pages: those pages use their configured defaults unless their caller sends `model` explicitly.

The catalogue seeds the previously used Claude and TTS models as defaults to preserve behavior, but these IDs are now configuration, not embedded in the functions. The Engine dropdown continues to show only enabled Gemini text models; a Gemini text selection is never sent to the speech endpoint. Existing provider adapters and credentials remain required. Legacy endpoints retain attempt-only usage tracking, not token-level billing.

To change a provider's default, clear its existing default and set the chosen enabled row within one transaction. A unique index allows one default per provider/capability:

```sql
begin;
update public."Aura_GenerationModels" set is_default=false
where provider='google-vertex' and capability='text';
update public."Aura_GenerationModels" set is_default=true
where model_id='gemini-3.1-pro-preview' and enabled;
commit;
```

Disabling the default fails closed for callers omitting a model; it does not silently pick another. Audio voice remains a separate speech setting, not a text-model selector setting. Confirm any added speech model supports the existing voice/instructions/MP3 request before enabling it.

Migration 05 records model and provider alongside completed Engine measurements, including failed/invalid attempts when completion recording succeeds. Older rows and interrupted requests may have no model recorded; do not infer their model. `gemini-chat` also accepts these model IDs, with Flash as the backwards-compatible default for callers omitting a model. That legacy endpoint retains its attempt-only metering and 60-second timeout; it is not the Engine Generate endpoint.

Google model documentation: https://docs.cloud.google.com/vertex-ai/generative-ai/docs/models/gemini/3-1-pro
