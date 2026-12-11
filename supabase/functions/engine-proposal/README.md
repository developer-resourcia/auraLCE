# Engine proposal preparation

Deploy `engine-proposal` as a separate Edge Function with JWT verification enabled. Include only `index.ts`; it has no shared-file imports. The existing review SQL must already be deployed.

POST `{ "stage": "Resource", "targetId": "<uuid>" }` with the signed-in user's Bearer token. The handler verifies the user through `auth.getUser()` and invokes `aura_review_read` using the user's token and the anon key, never a service-role key. Existing RLS and explicit subject ownership checks control access. Responses contain a captured baseline and `generationEnabled: false`.

This endpoint performs no AI calls and no content writes. It is not yet called by Engine chat. It deliberately rejects prompts, generated output and client-supplied baselines.

The per-workspace `requestProposal` handoff accepts an injected transport returning only `{ after, report }`. The application owns target identity, revision, context and baseline. Complete content, title/identity preservation and report/diff checks run before Review receives anything. Cancelling or starting a newer request discards old results, even when a transport ignores abort. Retries are explicit, not automatic billable calls. Closing a workspace cancels its requests. Approval remains the only persistence path.

Engine generation is now implemented separately in `engine-generate`, with shared server/browser validation and a chat-to-Review transport. It stays disabled until `ENGINE_AI_ENABLED` is explicitly enabled on the server. The legacy functions have authenticated, caller-scoped access and shared quotas prepared in their updated source, but require redeployment. Never use their direct-save endpoints as an Engine proposal transport. Follow `supabase/functions/engine-generate/README.md` for the required SQL, deployment order and outstanding live tests. This preparation endpoint remains read-only and independent of generation.

## Live read-only browser checks

In the running app (development preview or published app), sign in as the owner and use its browser console after loading the latest app version:

```js
console.log(await window.auraCheckProposal('Resource', '113c6752-994f-4a2e-a33c-26df12b437e9', 'owner'));
```

Then sign in as a separate account that does not own that same target and run the same call with `'denied'` instead of `'owner'`. This uses the app's existing session without printing tokens or content. No approval, update, insert or AI endpoint is invoked. Owner checks compare the stored target and revision before and after; this does not audit other tables or prove that live triggers have no side effects. A concurrent legitimate edit can cause the unchanged check to fail. Network failures are errors, not passing authorization checks. The console helper is read-only and does not bypass authorization. Published apps do not expose raw `/src/` modules; do not dynamically import TypeScript source paths there.
