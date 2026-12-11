# Orchestration storage and durable sessions

Status: foundation deployed to user-configured staging; not connected to live generation. The user reported a successful owner storage smoke test. Cross-account denial remains outstanding.

**Ready for controlled staging integration tests, not AI activation.** EnginePage integration is enabled in this build after the owner storage smoke test. Republish to test actual workspace restoration and instruction persistence. Keep paid generation disabled. Cross-account denial was explicitly deferred and remains a production-release blocker. No Vertex credentials are needed for this foundation package.

## Migration and compatibility

`01_storage_sessions.sql` is additive and runs once in a reviewed environment after `supabase/sql/review/01_atomic_approval.sql` and its prerequisites. It requires the existing authenticated/anon/service_role roles, `auth.uid()`, `teacher_owns_subject`, and review-target helpers. Reconcile actual migration history first. Do not run the older review SQL again merely to satisfy this dependency.

It creates private control records for workspaces, immutable task bindings, pending/published object metadata and append-only message references. It does not move existing curriculum JSONB, modify existing public media uploads, replace the existing browser workspace UI, or enable provider generation.

Run `02_storage_admission.sql` and `03_workspace_selection.sql` after `01_storage_sessions.sql`, each once. Admission locks a per-actor limits row before counting/reserving capacity. Pending, quarantined and tombstoned objects still consume capacity; only backend-confirmed deleted objects release it. Duplicate identity retries do not charge twice. Defaults are defensive ceilings, not subscription entitlements: 1 GiB reserved bytes, 10,000 objects, 5,000 tasks, 200 workspace records and 100,000 messages per actor. Only service-role administration can adjust them. They do not change the agreed 200/hour and 3,000/day generation limits. Caller-only `aura_engine_storage_usage()` reports reserved bytes/object counts and ceilings.

Workspace selection stores bounded control metadata only: authorized subject UUID, stage, chapter/part UUID hints, resource/segment indices and view mode. It does not store documents or chat bodies. Selection changes use an independent CAS revision; identical retries succeed. Renderers resolve hints against authorized fetched content. Selection metadata never grants target access.

Workspace activation uses compare-and-swap revisions. Same-pointer retries are safe; stale attempts to switch another task fail. Restore reads the task through caller-authorized review access; permission revocation blocks restoration instead of disclosing content. Message paging uses ascending identity sequence and a 100-record bound; sequence gaps are expected on duplicate insert attempts.

Authenticated users can read their authorized metadata. They cannot update task bindings, object publication state or message rows directly. Task creation uses an invoker RPC and constrained column INSERT grants with RLS checking the current review target and revision; direct invalid INSERT attempts are also denied. Workspace mutations and pending object reservations use narrowly scoped definer RPCs with explicit actor/subject checks. Object publication is service-role-only after backend verification. Publication is not an API for browsers.

## Private R2 adapter

- `src/utils/orchestrationStorage.ts`: all-size immutable byte storage, SHA-256 verification, private SigV4 GET/conditional PUT, bounded reads, no redirects, no public URLs and no automatic network retries.
- `src/utils/orchestrationStorageRepository.ts`: caller-scoped task authorization/reservation/reads plus privileged verified publication. Derive `actorId` from authenticated server identity; never accept it from a browser body.
- `src/utils/orchestrationSessions.ts`: validated workspace/task/message/selection RPC adapters.
- `src/utils/orchestrationContextClient.ts`: authenticated HTTP transport, binding validation, bounded streams, cancellation, 25-second deadline and no automatic retry.
- `src/utils/orchestrationWorkspaceController.ts`: actor-bound deterministic custom UUIDv8 identity, serialized operations, 60-second total operation deadline and identity-preserving explicit retries. An uncertain instruction blocks a different text/target until resolved or reloaded to check its stored outcome.
- `src/app/components/engine/useDurableEngineWorkspace.ts`: gated restoration and paged task history. EnginePage resolves restored subject labels from current permissions and keeps durable history separate from replacing greetings. Account changes remount workspaces to clear prior actor state.

`src/utils/orchestrationFeatureGate.ts` now sets `ENGINE_CONTEXT_UI_ENABLED` to true for controlled staging tests. Restoration blocks interaction until complete; failures show a reload state rather than creating an empty replacement. Context-enabled chat only stores instructions for existing Outline/Resource/Practice/Quiz/Present targets and says AI is not connected. It never calls a generation endpoint. Lesson is deferred. Browser tab metadata becomes actor-scoped, so legacy browser-only tabs are not automatically imported. Automatic cross-device discovery of every prior tab, exact source-file restoration and complete assistant/proposal history remain later workflow increments. Existing source upload/launcher actions retain their behavior. Set the gate back to false and republish to disable this integration; never silently fall back to legacy generation on connection failure.

Construct these on the server with a **separate private R2 bucket**, bucket-scoped credentials and an explicit environment namespace. Disable public bucket/custom-domain access. Do not use the existing public media bucket. The existing r2-upload-url/r2-delete functions remain unchanged because they have different contracts.

The adapter currently accepts identity encoding only, with an internal defensive 20 MiB object ceiling and 20-second storage-request timeout. These bounds are not approved upload entitlements or measured production SLOs; change both SQL and adapter coherently if the reviewed deployment configuration differs. Keys are server-constructed UUID namespaces. Conditional writes require the actual R2 endpoint to honor `If-None-Match: *`; prove this in staging before release. An existing-key response is followed by integrity verification, never an overwrite fallback.

JSON canonicalization version is application-defined: recursively sorted object keys with preserved array order and JSON primitive serialization. It is not advertised as RFC 8785. Cycles, undefined, non-finite numbers, sparse arrays and non-plain object instances fail. Specify the matching `formatVersion` when persisting JSON; no canonicalization is applied to original binary file bytes.

Pending metadata is created before object upload. The backend verifies actual bytes and digest, rechecks task access, then publishes metadata. If upload succeeds and publication fails, bytes and pending metadata remain recoverable; no automatic deletion removes them. Reads consume only published exact objects and recheck authorization after retrieval. R2 and PostgreSQL are not a distributed transaction.

## Still required before production activation

### Waiting checklist — deferred access isolation

- [ ] With a genuinely separate account, verify another owner's target, workspace, message metadata and private payload cannot be read or changed.
- [ ] Verify revoked subject access blocks restoration and payload reads.

Deferred at the user's request while owner-side persistence is verified. These checks remain production-release blockers; deferral does not establish access safety.

The endpoint authenticates Supabase bearer users and supports workspace/task/selection controls, bounded instruction submission, message listing and private reads. It cannot call AI or change curriculum records. Caller bodies cannot supply actors, buckets or keys. Financial/provider admission, assistant publication, attachment scanning/quarantine, reusable references, retention/deletion and joint backups remain required before their respective workflows activate. A matching digest alone does not make an attachment safe for model input.

## Staging deployment and live verification

### Live conversational chat in preview

Engine Send now calls the authenticated `gemini-chat` endpoint and displays the real provider reply after completion. Conversation history is bounded to the latest 16 messages. Cancellation discards stale replies; there are no automatic billable retries. This is conversation, not content generation or save: it does not bypass Review approvals or enable `ENGINE_AI_ENABLED`.

Supported selected targets save the user instruction before calling AI. Assistant replies, untargeted chat and Lesson chat are currently transient; full conversation recovery remains unfinished. Token streaming is not implemented. The preview can call the deployed backend without publishing the frontend. The backend still needs a working `gemini-chat` deployment, server-side `GCP_SERVICE_ACCOUNT_JSON`, authenticated model catalogue RPCs and generation quota RPCs. A frontend edit cannot install remote secrets or deploy an Edge Function.

1. Reconcile migration history, then run `01_storage_sessions.sql`, `02_storage_admission.sql`, `03_workspace_selection.sql` in order, once in staging. Skip any already applied file. Do not rerun older review migrations.
2. Create a separate private R2 bucket with public access disabled and bucket-scoped credentials. Configure server secrets `R2_ACCOUNT_ID`, `R2_ORCHESTRATION_BUCKET_NAME`, `R2_ORCHESTRATION_ACCESS_KEY_ID`, and `R2_ORCHESTRATION_SECRET_ACCESS_KEY`; never place these in browser variables or chat.
3. Set `ENGINE_CONTEXT_ENVIRONMENT=staging`. Domain restrictions are deferred during development: context CORS allows any origin without cookie credentials. `ENGINE_CONTEXT_ALLOWED_ORIGINS` is not used. Supabase URL, anon key and service-role key must be available to the function. Keep `ENGINE_CONTEXT_ENABLED` false initially. Authentication and caller-scoped permissions remain enforced.
4. Run `node scripts/build-orchestration-functions.mjs`, then deploy the standalone `supabase/functions/engine-context/index.ts` as `engine-context`. Do not deploy the unbundled source through the dashboard; its local imports require bundling. Existing generation functions do not need redeployment for these foundation changes. For this new function, gateway Verify JWT can be disabled to avoid asymmetric-signing incompatibility: the handler independently calls Supabase `auth.getUser()` for every enabled non-preflight operation and rejects absent/invalid users. This is not permission to remove authentication from the function or change other endpoints' settings.
5. Enable `ENGINE_CONTEXT_ENABLED=true` in staging only. With an owner account, create a workspace and task for an existing authorized target, activate it, submit an instruction, retry the identical request, restore and read the message. Expect one stored message and unchanged curriculum data. Reusing the object identity with different bytes must return a conflict.
6. Using a genuinely different account, confirm target and payload access are denied. Changing a test's expected role while remaining signed in as the owner is not a denial test. Also test absent authentication, stale activation revisions and revoked subject access. Final production-domain policy is deferred until the app is ready for release; temporary and preview domains require no allowlist configuration.
7. Verify the actual R2 conditional write behavior, byte/digest checks and lack of anonymous bucket access. Exercise publication-failure recovery and joint database/object restore before release. Keep paid generation disabled. Do not treat passing local tests as production certification.

The endpoint exposes bounded instructions, not arbitrary attachments or model admission. The client gate is enabled for controlled staging tests after the owner smoke test; republish this build to exercise it. Verify selector restoration, non-destructive greetings, paging, uncertain submissions, account switching, disabled Lesson and absence of generation network calls. The deferred cross-account denial and remaining backend recovery checks must pass before production release.

Do not enable paid generation or deploy this as complete orchestration. Keep `ENGINE_AI_ENABLED` unset/false; other legacy endpoints need their own gating review. The final release includes verified schema/API bundles, staging R2 credentials, real authenticated denial checks and joint restore evidence.

## Validation

The published app exposes `window.auraCheckStorage(resourceId)` for an explicit owner-only staging smoke test. It creates an isolated workspace/task and writes one fixed test instruction, replays the identical submission, reads the private bytes, restores the message and compares the Resource baseline. It never invokes AI or writes educational content. This is a **write test**, not read-only: staging metadata and one R2 object remain for inspection. The helper does not run automatically or change the client gate. Republish the app to make the helper available; no edge-function redeployment is needed for this helper. The session token remains inside the existing authenticated client and is never included in results.

On failure, stop and inspect function logs; no automatic retry occurs. Explicit retries of the same target within the same browser tab retain identities. Do not refresh after an uncertain write, because the helper's retry identities are in memory. Results do not certify cross-account denial, backup recovery, conditional-write conflicts with different bytes, or production readiness.

Run unit/adapter tests:

```sh
node --test tests/orchestrationContracts.test.mjs tests/orchestrationStorageSessions.test.mjs
```

Run the actual SQL test with a locally installed PGlite module:

```sh
AURA_REVIEW_PGLITE_MODULE=/absolute/path/to/pglite/dist/index.js node --test tests/orchestrationStorageDatabase.test.mjs
```

Without that optional test runtime the SQL test is explicitly skipped, not reported as verified. Local PostgreSQL tests exercise real RLS, grants, target-level denial, revocation, CAS, publication restrictions and message replay. They do not test production Supabase gateway settings, multi-connection races, actual R2 conditional semantics, cloud credentials or restore backups.

Run the foundation endpoint and end-to-end checks with the same optional SQL runtime:

```sh
AURA_REVIEW_PGLITE_MODULE=/absolute/path/to/pglite/dist/index.js node --test --test-concurrency=2 tests/orchestration*.test.mjs
```

The integration test uses real local PostgreSQL grants/RLS and the real signing/storage adapters with a simulated R2 HTTP transport. It verifies authenticated instruction persistence, replay, restore, private reads and denial without AI calls or curriculum writes. It is not a live Cloudflare/Supabase test.

`tests/orchestrationWorkspaceHook.test.mjs` runs an actual React 18 test-renderer harness when `AURA_REACT_RENDERER_MODULE` points to its installed `index.js`. It exercises the enabled hook with fixture transports, restoration readiness, message paging/deduplication and account switching. Without that optional runtime it is explicitly skipped. This harness does not emulate the Safari keyboard, physical scrolling or a deployed Supabase gateway. All temporary validation runtimes used during implementation were outside the repository; no new application dependency was added.

The production Vite build passes. A fail-fast executable `.figma/make/deploy` uses `pnpm run build` and the static `dist` adapter. The Figma publishing verifier could not run in this environment because `FIGMA_LOOPBACK_SOCKET` is absent; it must be run inside the supported Make sandbox. No publish was attempted and no platform-managed credentials were changed. An exploratory TypeScript check also surfaced existing typing diagnostics in outline/resource/stepwise schema helpers outside this change; the repository's Vite build is not a full type-check claim.

Transport tests reject stale identities, inconsistent pointers, bad message pages, unauthenticated dispatch, HTML and oversized responses. Private bytes carry validated CORS-exposed request/task/object bindings. Integrated controller/SQL tests cover selection CAS, storage admission before upload, actor isolation, serialized saves, lost-receipt replay without duplicate messages, and restored private history. They do not replace physical Safari/live-cloud checks or establish readiness for the complete orchestration system.
