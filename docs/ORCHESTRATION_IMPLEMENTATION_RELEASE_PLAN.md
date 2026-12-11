# Orchestration Implementation & Release Plan

Version: 0.2 — researched execution checklist
Date: 2026-10-11  
Product: Forge Furnace / Content Engine  
Status: consolidated plan; configuration sign-off and implementation pending

## 1. Purpose and decision authority

This is the dependency-ordered implementation checklist for the agreed AI orchestration. It links existing specifications rather than replacing their behavioral/security contracts. It identifies what to build, what to decide, what evidence to collect, and how to release or disable it safely.

**AGREED:** Plan-first substantive requests, clarification/UI exemptions, separate plan/content approvals, exact task/context identity, private file storage, direct PDF default, bounded server execution, and deferred personas/Lesson orchestration.

**RECOMMENDED:** The first end-to-end slice is one existing Practice target. Operational values below are explicit proposals, not silently approved product settings. **OPEN:** values and mechanisms requiring owner sign-off. No migrations/functions/storage/feature flags are deployed by writing this document.

This plan is not a readiness certificate. A catalogue check or passing isolated fixture cannot substitute for real actor-denial, transaction, runtime, provider or recovery tests. “Industry-grade” means repeatable evidence, owned safeguards and rollback—not zero bugs or formal certification.

## 2. Source-of-truth map

| Specification | Responsibility |
| --- | --- |
| `docs/REQUEST_HANDLING_SPEC.md` | Intent/target/session routing, plan-first requests, allowable operations |
| `docs/CONTEXT_SESSION_MANAGEMENT_SPEC.md` | Actor/workspace/task identity, immutable snapshots, manifests, private R2 and cache economics |
| `docs/EXTERNAL_FILE_HANDLING_SPEC.md` | Upload safety, interpretation, scoped priority, future reuse, supported file transport |
| `docs/RESPONSE_HANDLING_SPEC.md` | Chat cards, Review Proposal/Report, approvals, persistent context launcher |
| `docs/APPROVED_PLAN_EXECUTION_SPEC.md` | Durable approval/admission/dispatch, validation, uncertainty and recovery |
| `docs/PROMPT_ARCHITECTURE_SPEC.md` | Typed prompt contracts, stage invariants, customization and evaluation |
| `docs/VERTEX_R2_OPERATIONS_IMPLEMENTATION_SPEC.md` | Service-account identity, all-size R2 payloads, quotas/budgets, transport, retention and operational evidence |
| `docs/ORCHESTRATION_CONTRACTS_ACCEPTANCE_CATALOGUE.md` | Exact cross-layer contract semantics, transitions, logical APIs, current-code blockers and acceptance fixtures |

Resolve contradictions before coding. Later agreed plan-first placement supersedes earlier direct-answer/navigation and full-plan-in-chat policies. Preserve dual approval and server enforcement when adding UX shortcuts. Changes to this checklist do not silently alter source contracts.

## 3. Current inventory and honest baseline

Existing reusable components include Review lifecycle/persistence, complete-output validation, model catalogue, generation handler/transport, workspace UI, and isolated tests. They do not prove the new durable task/plan/attachment/operation workflow exists.

Current files to inspect before integration:

- `src/app/components/EnginePage.tsx`: composer, selection handlers, current chat dispatch and Review entry.
- `src/app/components/engine/EngineWorkspaceTabs.tsx`: browser-like workspaces and lightweight local state.
- `src/utils/engineGenerationHandler.ts`: authenticated generation and bounded output checks.
- `src/utils/engineGenerationTransport.ts`: existing bound request/response transport.
- `src/utils/engineGenerationModels.ts`: strict catalogue validation.
- `src/utils/engineReviewSession.ts`: normal-edit/pending-proposal protections.
- `src/utils/engineReviewPersistence.ts`: save adapter and receipt recovery.
- `scripts/build-generation-functions.mjs`: generates eight standalone deployable bundles.

Historical deployment instructions may describe earlier Generate/Plan modes or preconnection states. Treat them as implementation history requiring reconciliation with the actual code/release manifest, not as proof that the new plan-first workflow is ready. The Generate/Plan UI removal must remain; no hidden persisted Plan setting should block Send.

Existing live checks reported in discussion are partial evidence only. A successful owner read does not establish a denied-account check; changing an expected-role argument while using the same owner account is not tenant isolation testing. Re-run required live tests for the implemented release.

## 4. Acceptance scope and first vertical slice

### 4.1 Included first slice

One authenticated intended actor, one existing Practice target, one chapter reference, and one workspace/task cycle:

```text
Submit request → interpret/clarify → capture context → draft plan
  → chat card → Review Proposal → explicit Approve and proceed
  → server admission → one bounded content generation
  → schema/scope/identity validation → durable artifact
  → chat card → Review Report/Preview/JSON
  → separate content approval → atomic save/history/receipt
  → recover after reload/lost acknowledgment
```

Include a concise explanation request and a navigation request so plan-first routing is real, not just a generation-only façade. Include a follow-up modifying one identified question, pending-plan refinement, permission denial and concurrent normal-edit conflict.

Use synthetic fixtures until live checks are explicitly scheduled. Do not use the user's only real content as destructive test data. Prefer a private disposable staging target with representative shape and known cleanup.

### 4.2 Deferred from first slice

Explicit provider caching, standing-reference registration, PDF/image transport, multi-call pipelines, broad stage rollout, personas, new curriculum rows, autonomous tools, Lesson dependency generation, automatic summaries and background cross-device execution.

Deferral does not remove agreed design or existing tools. It proves a narrow complete path first. Attachments and caching follow as separately tested increments before claiming full orchestration readiness.

## 5. Decision register and proposed defaults

Each decision has a named owner (the product owner until delegated), status, rationale, accepted value/version and evidence. Do not implement proposed limits as approved entitlements. Capability/resource limits may be stricter than user-facing limits.

| Decision | Proposed initial direction | Sign-off/evidence required |
| --- | --- | --- |
| Existing targets | Existing authorized rows only; UI creates blank curriculum containers | Accepted policy and missing-target tests |
| Approval | Explicit controls, server-bound exact revisions | Schema and confirmation-copy review |
| Workspaces | Actor-bound server records; distinct IDs; deliberate duplicated-tab fork behavior | Recovery/selection CAS UX acceptance |
| Snapshot storage | PostgreSQL control metadata; all new orchestration payloads in private R2 regardless of size | Joint restore, publication protocol and existing JSONB compatibility boundary |
| Execution | Durable PostgreSQL ledger + transactional dispatch intent; bounded worker | Runtime/scheduling/claim tests |
| Provider retries | No automatic potentially billable generation retry in V1 | SDK/transport retry audit |
| Content allowance | 200/hour, 3,000/rolling 24h; initial two concurrent content jobs | Migration and exact actor-level counting tests |
| Overhead | Separate finite interpretation/planning/explanation/cache limits | Numerical threshold and cost sign-off |
| Cache | Disabled for first slice; cost-based explicit admission later | Measured implicit baseline, capabilities and storage budget |
| Source freshness | Conservative recheck at approval/dispatch/publication/save | Revision model and source-save boundary design |
| Artifact opening | Exact revision; do not silently rewrite active selectors | Historical card/navigation UX acceptance |
| Summaries/personas/Lesson | Deferred until separate contracts | No hidden dependencies in first-slice code |

### 5.1 Proposed operational starting values

These are starting points for a single-actor pilot, not universal standards or currently active limits:

- Payload placement is now agreed: every new orchestration content payload goes to private R2 regardless of size; PostgreSQL retains transactional control metadata. Existing curriculum/history JSONB remains until a separate pointer-based migration is approved. See the operations specification for the precise boundary.
- Attachment pilot: consider 20 MiB per original, five files per submission, and 50 PDF pages per request; clamp to verified model/transport/runtime limits. No automatic downsampling/page omission without disclosure.
- Overhead provider calls: consider 60/hour and 600/rolling 24h per actor with two concurrent overhead calls; adjust after measured use. Meter individual dispatched calls, not only messages.
- Unsubmitted/unassociated uploads: consider cleanup after 24 hours; use grace periods and active-reference checks.
- Inactive task archive: consider 30 days; archive does not delete. Consider 90-day retention for abandoned/declined task payloads, subject to explicit owner policy. Registered reusable references have a separate lifecycle until removal; do not delete them because one task expires.
- Audit/receipt retention: align with existing history and recovery requirements before setting a deletion duration; no automatic purge that destroys save receipts or curriculum history.
- Explicit provider cache: begin disabled; later consider 30–60-minute TTL, renewal only on real use, cost benefit with safety margin and maximum lifetime policy.
- Queue depth, worker deadlines, lease interval, financial/token budget and cost alert amounts: remain launch-blocking measurements/configuration. Do not infer them from hourly allowances.

File/page/count limits do not guarantee context fits. Token admission and output margin remain mandatory. Budget alerts and hard cutoffs require actual currency/accounting definitions; a high attempt allowance does not cap spend.

### 5.2 Ratification gate

Before enabling each increment, replace relevant proposed values with accepted configuration and record date/owner. Decisions irrelevant to a disabled/deferred feature may remain open; they must not block a narrower slice that never uses it. Financial/provider/runtime/access decisions affecting enabled calls cannot remain unresolved.

## 6. Shared schema and data-model freeze

Define one versioned contract catalogue, not duplicate schemas in each component. Use strict control envelopes and stage-specific content validators preserving supported extensions.

Minimum relationships:

```text
Actor → Workspaces → Task bindings
Task → Source/Baseline snapshots + Instruction revisions
Task → Plan revisions → Approval events
Plan + Manifest → Operation/Dispatch intent → Provider attempt
Operation → Validated artifact → Response/Card
Artifact + Save approval → History/Receipt
Asset + Interpretation → Task reference / Confirmed reusable registration
Reference fingerprint → Optional provider cache associations
```

For explanation/navigation requests, use an authorized request context and plan without inventing a curriculum-edit baseline or new content-session type. Task focus, operation state, plan revision and save state remain separate.

Freeze IDs, revision/hash representation, ownership, enums, target bindings, allowed scopes, schema version, unknown-field policy, nullable state and limits. Plan prose must agree with the machine-readable effect contract. Stable item IDs accompany revision-bound array paths.

Store minimal structured metadata and immutable payload references; keep frequently updated pointers separate from large content. Index actor/scope/task lookups and unique idempotency keys. Avoid premature cross-actor deduplication and global source-sharing.

RLS and relation integrity must cover child associations, not just parent task rows. Test attaching another actor's snapshot/cache/artifact to a valid owned task. Never make an ID's existence equivalent to authorization.

## 7. Dependency graph and work packages

```text
WP0 decisions/evidence baseline
 → WP1 shared contracts and fixtures
 → WP2 durable storage/RLS/context
 → WP3 routing/planning and Review Proposal/cards
 → WP4 approved admission/operations and handlers
 → WP5 validation/Review/save/recovery
 → WP6 first-slice live checks and pilot
 → WP7 attachments and scoped reference overlays
 → WP8 optional cache and retention operations
 → WP9 remaining stage rollout
```

Cross-cutting testing, observability and authentication begin in WP1, not after UI completion. Prompt authoring follows real schemas/capabilities; it must not invent endpoints or fields that the data model does not provide.

### WP0 — Inventory and decisions

- [ ] Record actual database schema, triggers, policies, grants, deployment versions and model catalogue.
- [ ] Reconcile manually applied SQL with a migration inventory; do not rerun blindly.
- [ ] Record existing content hashes/target fixtures before regression testing.
- [ ] Agree enabled-slice defaults, feature flags, budget and release owner.
- [ ] Establish baseline tests/build and record unrelated existing failures separately.

Gate: deployment state and enabled-slice blockers are known; no assumed “already deployed” components.

### WP1 — Schemas, prompt contracts and fixtures

- [ ] Define shared plan/response/manifest/effect/operation schemas and stage adapters.
- [ ] Establish server-derived actor/target bindings and error codes.
- [ ] Build positive, ambiguity, stale, duplicate and injection fixtures.
- [ ] Author interpreter/clarifier/planner and Practice/explanation prompt contracts.
- [ ] Define response card and Proposal renderer interfaces with real schema fixtures.
- [ ] Record prompt/template/model versions and evaluation rubric.

Gate: readable plans, machine effects and rendered controls agree. No provider credentials required for fixture tests.

### WP2 — Durable context and migrations

- [ ] Add workspace/task/instruction/plan/manifest/operation/artifact records through reviewed additive migrations.
- [ ] Add RLS/grants/association checks and unique operation keys.
- [ ] Capture exact chapter source/baseline/working content with revisions.
- [ ] Restore authorized task/selection state after reload; handle duplicate tabs explicitly.
- [ ] Stop destructive stage greeting message-list replacement from deleting durable conversation.
- [ ] Implement bounded retention states without purging existing history/receipts.

Gate: real cross-account denial and concurrent revision tests pass in staging; old normal-mode content remains usable.

### WP3 — Plan-first UX and response delivery

- [ ] Route all substantive requests to proportional plans; clarify/refine without recursion.
- [ ] Keep Send as the single composer entry and Generate/Plan removed.
- [ ] Add full Review Proposal with exact plan card bindings and correct view availability.
- [ ] Implement distinct “Approve and proceed” and “Approve and save” confirmations.
- [ ] Add historical/superseded card states and persistent Context & Actions launcher.
- [ ] Preserve mobile fixed composer, header behavior, scroll containment and accessible controls.

Gate: explanation/navigation/content paths are visibly distinct; opening cards does not approve or execute.

### WP4 — Server execution and operation recovery

- [ ] Reverify immutable approval/context/access/freshness before admission and dispatch.
- [ ] Atomically persist approval/operation/dispatch intent; recover duplicate submissions.
- [ ] Implement bounded claimed-worker/lease/fencing semantics and status recovery.
- [ ] Audit SDK/HTTP/queue retry behavior; disable hidden billable replay.
- [ ] Separate deterministic navigation, approved answers and content generation handlers.
- [ ] Record uncertainty/cancellation correctly; no guaranteed provider stop after browser abort.
- [ ] Apply per-actor/project quotas, concurrency and budget before dispatch.

Gate: crash windows and duplicate approval do not produce silent repeated calls or unauthorized effects.

### WP5 — Output, publication and save

- [ ] Validate complete response, finish status, stage schema, IDs/titles, scope and report/diff agreement.
- [ ] Persist valid artifact before card delivery; preserve prior valid proposal on failure.
- [ ] Keep Existing baseline stable during refinements and use explicit replacement transitions.
- [ ] Publish responses to their original task without late navigation hijack.
- [ ] Recheck save bindings and preserve atomic CAS/history/receipt behavior.
- [ ] Recover lost acknowledgments through status/receipt, never regeneration or duplicate save.

Gate: generation cannot save curriculum; declined/invalid/stale results leave stored content unchanged.

### WP6 — First-slice pilot

- [ ] Run fixture/browser/database suites and real staging identity/transaction/provider checks.
- [ ] Exercise Practice create/revise/explain/navigate/refine flows and restart recovery.
- [ ] Establish actual token/latency/cost baseline and verify overload/budget denials.
- [ ] Validate app and worker runtime independently of local test success.
- [ ] Enable only intended actor and scoped targets; monitor before expansion.

Gate: narrow end-to-end readiness backed by recorded evidence; no claim that all stages/files are ready.

### WP7 — Attachments

- [ ] Establish private R2 upload/publication metadata and orphan cleanup.
- [ ] Verify file type/size/pages/pixels/encryption and safe processing.
- [ ] Implement direct supported PDF and image input contracts, not URL-only claims.
- [ ] Add stage-aware interpretation/clarification and exact scope/priority manifest bindings.
- [ ] Add explicitly confirmed reusable registrations and revocation/matching behavior.
- [ ] Test image-led mathematical work and curriculum coverage/conflict clarification.
- [ ] Keep private reference use separate from public asset promotion.

Gate: actual provider file/vision capabilities verified; deletion/authorization and scoped overrides tested.

### WP8 — Caching and cleanup

- [ ] Measure implicit/uncached baseline and accept benefit/TTL/budget policy.
- [ ] Verify supported model/location/configuration and minimum context sizes.
- [ ] Implement fingerprint registry, single-flight creation and orphan reconciliation.
- [ ] Test expiry/rebuild/uncertainty without duplicate execution or lost task memory.
- [ ] Verify usage normalization, storage cost estimates and association-aware deletion.
- [ ] Test joint PostgreSQL/R2 restore and retention races.

Gate: demonstrable cache correctness and workload benefit; cache can be disabled independently.

### WP9 — Stage expansion

Resource → Quiz → Outline → Present is a recommended sequence, adjustable to measured priorities. Each stage needs its own scope/source/ID/title validators and live transaction tests. Outline requires exact marked sources and trigger propagation checks; Present requires strict selected-segment isolation.

Do not infer readiness from Practice success. Keep personas, Lesson dependencies, new target creation and autonomous batches deferred until their separate contracts/tests exist.

## 8. Migration and compatibility strategy

Use a source-controlled migration process for new work. Existing manually applied SQL may not match CLI migration history; inspect and baseline it deliberately before using automated push. Do not repair history by marking unapplied migrations as applied without checking the actual schema.

Prefer expand/transition/contract:

1. Add compatible tables/columns/functions/policies without removing old required interfaces.
2. Deploy code that tolerates old/new rollout states while failing closed for missing approval/admission infrastructure.
3. Backfill bounded batches with ownership/integrity checks if needed.
4. Enable the new flow behind flags and observe.
5. Remove obsolete fields/routes only after rollback compatibility and retention windows are accepted.

Test schema creation on clean fixtures and upgrades from the actual prior release. Check grants, RLS, triggers, indexes, lock impact and migration transaction behavior. Separate safe additive DDL from operations that need special transaction/concurrency handling. Avoid long production locks and full-table updates merely to create context infrastructure.

No production `db reset`, destructive seed or broad curriculum rewrite is authorized by this plan. Database rollback is not automatically a reversible down migration; often disable the feature and deploy a forward fix while retaining compatible additive schema.

## 9. Environment, authentication and secret controls

Use separate local/fixture, staging and production environments with distinct provider/storage credentials and synthetic staging content. A browser build must never contain service-account, R2 or service-role secrets.

Evaluate actual Supabase gateway JWT behavior against the project's current signing configuration. Preserve established verification until a reviewed replacement exists; never toggle verification off merely to make a failed call succeed. If platform verification cannot handle the deployed token mode, prove equivalent mandatory handler verification before allowing traffic. Test anonymous, expired, malformed and valid tokens separately from authorization denial.

Actor ownership is enforced at application/database boundaries even when workers/provider credentials have elevated scope. Validate deployment service identities, RLS/grants and service-role use; do not trust frontend actor IDs.

Use least-privilege R2/Google access, environment separation, secret rotation and access auditing. Keep R2 buckets and development URLs private/disabled where needed. Provider endpoint location does not automatically establish residency; verify governance for the chosen service/model.

## 10. Existing deployment inventory and future release manifest

Existing review SQL inventory—not a direction to rerun already applied files:

1. `supabase/sql/review/01_atomic_approval.sql`
2. `supabase/sql/review/02_verify_read_only.sql` — read-only catalogue verification, not a migration.
3. `supabase/sql/review/03_generation_limits.sql`
4. `supabase/sql/review/04_pro_generation_usage.sql`
5. `supabase/sql/review/05_generation_model_usage.sql`
6. `supabase/sql/review/06_generation_model_catalogue.sql`
7. `supabase/sql/review/07_generation_provider_defaults.sql`

Existing eight generated deployment bundles:

- `supabase/functions/engine-generate/index.ts`
- `supabase/functions/gemini-chat/index.ts`
- `supabase/functions/aura-generate-chapter-ai/index.ts`
- `supabase/functions/aura-generate-lesson-content/index.ts`
- `supabase/functions/aura-generate-practice-questions/index.ts`
- `supabase/functions/aura-generate-lesson-script/index.ts`
- `supabase/functions/aura-generate-audio/index.ts`
- `supabase/functions/aura-generate-bibliography/index.ts`

The separate `supabase/functions/engine-proposal/index.ts` provides existing read-only proposal access checks; do not assume it is the new plan approval/execution endpoint. Generic legacy generation/save behavior differs from Engine Review and must be audited separately, not accidentally rewired by the first slice.

After implementation, build a release manifest containing exact app version, source/template/schema revisions, generated bundle digests, migrations to apply, actual auth/secret settings, worker scheduling/configuration, flags, limits and rollback-compatible versions. New endpoint/worker names are not established by this documentation.

`node scripts/build-generation-functions.mjs` rebuilds all eight standalone bundles from their source entry points. Never paste unbundled source whose relative imports are absent in the Supabase dashboard. Review generated diffs and deploy only release-required functions; do not redeploy all legacy functions by habit for a UI-only change.

## 11. Deployment sequence after gates pass

- [ ] Verify backups/recovery and record the previous working release/configuration.
- [ ] Keep new orchestration/provider dispatch flags disabled.
- [ ] Apply only reviewed unapplied additive migrations in staging; inspect results and test.
- [ ] Deploy matching server handlers/workers with verified auth/secret/quotas and no enabled provider dispatch.
- [ ] Deploy matching frontend and verify disabled/loading/recovery states.
- [ ] Run no-provider smoke checks: identity, schema, allowed target, stale rejection, approval binding and missing infrastructure fail-closed behavior.
- [ ] Enable small staging provider workload; run actual model, usage, failure/recovery and save tests.
- [ ] Approve production migration/deployment manifest and apply equivalent compatible rollout.
- [ ] Enable intended actor/target subset; monitor measured results before widening.

The existing `ENGINE_AI_ENABLED` guard remains relevant to current generation, but it is not proof of the entire new workflow being gated. Proposed routing/planning/content/attachment/explicit-cache flags need defined behavior; a disabled component must not silently fall back to the old unapproved path. If planning disabled, preserve ordinary authorized UI navigation and existing content viewing without pretending the new AI workflow is available.

## 12. Test strategy and evidence ledger

Existing test foundation includes:

- `tests/engineGenerationWorkflow.test.mjs`
- `tests/engineGenerationHandler.test.mjs`
- `tests/engineReviewDatabase.test.mjs`
- `tests/engineReviewPersistence.test.mjs`
- `tests/engineModelRoutingAudit.test.mjs`
- `tests/engineChatBrowser.test.mjs`
- `tests/engineComposerLayout.test.mjs`

Use `node --test tests/*.test.mjs` for the current Node suite. Optional database/browser harness dependencies may cause skips; record them. A skipped real-browser/database test is not passed evidence. Run the configured production build and schema/type checks actually available in the project; do not assume a command exists.

Add layered coverage:

1. Pure fixtures/property checks for shared schemas, target resolution, ordered manifests and scope preservation.
2. Database tests for RLS/relationship attacks, idempotency/CAS, save rollback/receipt/history and migration upgrades.
3. Operation fault injection at before/after dispatch, lease expiry, outbox publication and acknowledgment loss.
4. Provider contract tests for actual selected models, structured output, SDK retries, PDF/image transport, refusal/truncation and usage.
5. Desktop/mobile browser flows, exact artifact cards, long chat launcher, selector switching, reload, duplicate tabs and fixed composer regressions.
6. Real staging tests with different accounts/connections and actual trigger configuration.
7. Human educational evaluation on representative repeated refinements.

For each gate store release/test version, date, environment, actor-role scenario, fixture/target IDs, expected/actual outcome, side effects, usage/cost if applicable, pass/fail/skip and reviewer. Sanitize evidence; no credentials or unnecessary private content in shared reports.

## 13. Release criteria and service objectives

### 13.1 Non-negotiable safety gates

- No successful unauthorized artifact/source/target access in the accepted test corpus.
- No execution from prose approval, card opening, clarification or stale/superseded plan.
- No curriculum save before separate content approval.
- No unrelated field/ID/title edits accepted in scope-negative tests.
- No duplicate save/history from repeated approval or acknowledgment loss.
- No automatic uncertain provider replay in tested crash/retry paths.
- No cross-workspace late-response contamination or private asset publication.

Any observed safety violation stops promotion; investigate and retest the relevant layer. Passing the corpus is necessary, not a proof of universal safety.

### 13.2 Measured operational objectives

Define service indicators for admission/status latency, provider completion, artifact delivery, save success, recovery time, queue age, overhead usage and budget. Separate user cancellation, denied/stale input and provider outages from successful authorized operations without hiding them in aggregate metrics.

Set numerical targets after representative baseline measurement. For low-volume single-user pilots, percentiles/error-budget percentages can be misleading; inspect individual runs and require a scenario-based soak as well as metrics. Do not advertise enterprise uptime based on ten successful calls.

Recommended pilot observation: at least one full daily allowance window plus a completed restart/recovery drill, with synthetic scope/identity negatives and representative successful/refined tasks. Exact workload/period is OPEN and must be recorded before release.

Use a service reliability error budget and cost guard independently. Critical safety events are not tolerable because aggregate availability is high. Excessive failure/cost regressions pause rollout or disable affected dispatches.

## 14. Canary rollout for a single-user product

Use actor allowlisting, stage/target restrictions, flags and selected operation cohorts—not fictitious traffic percentages when there is only one user. Compare synthetic fixtures and repeated representative tasks between compatible prompt/model releases.

Rollout sequence: disabled smoke → staging provider trials → intended actor Practice pilot → repeated revisions/recovery → accepted attachments → optional cache → remaining stages. Each promotion requires an evidence checkpoint.

Do not use shared cache hits as proof the new prompt is cheaper/faster; canaries sharing caches or inputs can distort measurements. Record cold/warm/cache conditions. Avoid duplicate real content generation merely to shadow-test; shadow evaluation uses fixtures/non-executing validation and separately budgeted calls if actually needed.

## 15. Rollback, incident response and restore

Rollback starts by stopping new affected dispatches, not by deleting session tables or rerunning old provider requests. Preserve active operation records, valid artifacts, approvals and receipts for reconciliation. Allow authorized history/status recovery where safe.

Restore a prior compatible app/handler/prompt version only when it understands current schema/state or new features are gated off. Additive migrations usually remain; destructive down migrations require explicit dependency/data analysis. A forward fix may be safer than reversing persisted state.

Runbooks: provider outage/429, cost spike, queue blockage, orphan cache/upload, invalid output surge, source conflict, permission leak, missing R2 object, receipt recovery and live trigger anomalies. Define who can disable flags, rotate secrets, inspect protected evidence and authorize reopening.

Database backups do not contain external object bytes. Maintain and test coordinated PostgreSQL/R2 restoration, metadata/object digest verification, secret/auth/policy restoration and orphan/missing-object reporting. Agree RPO/RTO with measured capabilities; do not promise zero loss from unspecified backups.

Historical curriculum undo is distinct from deployment rollback. Test actual history/undo where affected; do not undo all user saves simply to roll back a prompt release.

## 16. Final release checklist

- [ ] Enabled-slice decisions accepted and configuration version recorded.
- [ ] Shared schemas/model/prompt contracts frozen and test fixtures approved.
- [ ] Additive migrations/release manifests verified on clean and upgrade paths.
- [ ] Anonymous/expired-token/different-account denial proven in the actual environment.
- [ ] Revision/approval/concurrency/dispatch uncertainty/receipt recovery tests pass.
- [ ] Validated complete output and scope/ID preservation demonstrated.
- [ ] Actual selected-model and enabled file/cache contracts pass live tests.
- [ ] Limits, budgets, logs, alerts and responsible owner configured.
- [ ] Mobile/desktop long-chat/workspace regression tests recorded.
- [ ] Joint backup/restore and feature-disable drill completed.
- [ ] UI makes Proposal execution and Result saving unmistakably distinct.
- [ ] Deferred capabilities are not advertised as ready.
- [ ] Production enablement explicitly approved; no automatic enable from documentation or build success.

## 17. Research sources

Official guidance fetched successfully on 2026-10-11. Use current environment documentation when deploying; limits/auth behavior can change. These principles are applied to this project, not claims of formal certification.

### R1 — Supabase database migrations

https://supabase.com/docs/guides/deployment/database-migrations

Basis: versioned migrations, reproducible local states and remote-history consistency. Manually applied historical SQL must be reconciled; production reset is not a rollout step.

### R2 — Supabase environments

https://supabase.com/docs/guides/deployment/managing-environments

Basis: separate staging/production and repeatable schema deployment. Environment separation must include actual credentials, provider/storage resources and test content.

### R3 — Supabase backup guidance

https://supabase.com/docs/guides/platform/backups

Basis: database restore/PITR capabilities and the limitation that database backups do not restore object bytes. Private R2 needs its own coordinated recovery plan.

### R4 — Supabase database testing

https://supabase.com/docs/guides/database/testing

Basis: automated database tests and reproducible assertions. Real account/connection/trigger checks supplement fixture testing.

### R5 — Google SRE: canarying releases

https://sre.google/workbook/canarying-releases/

Basis: incremental exposure, meaningful comparison, monitoring and rollback. Single-user actor/target cohorts replace traffic-percentage theatre; shared caches can bias results.

### R6 — Google SRE: implementing SLOs

https://sre.google/workbook/implementing-slos/

Basis: defined user-facing indicators, measurable objectives and error-budget decisions. Safety gates and cost cutoffs remain distinct from availability percentages.

### R7 — Cloudflare R2 public exposure controls

https://developers.cloudflare.com/r2/buckets/public-buckets/

Basis: public buckets/custom domains/development URLs expose data. Uploaded private references must not be made public for convenience.

### R8 — Supabase function runtime and authentication

https://supabase.com/docs/guides/functions/limits

https://supabase.com/docs/guides/functions/auth

Basis: bounded execution and current verification patterns. Validate actual project JWT/gateway/handler integration rather than mechanically copying an old flag setting.

Provider reliability, prompt evaluation, caching, OWASP and NIST references are in the companion specifications. Review these together; no new production state is established by research alone.

## 18. Change record

| Version | Date | Change |
| --- | --- | --- |
| 0.2 | 2026-10-11 | Added researched Vertex/R2 operational specification; all-size private R2 placement supersedes inline new-payload thresholds. Existing JSONB save/history compatibility and operational sign-off remain explicit. |
| 0.1 | 2026-10-11 | Consolidated six specifications into dependency-ordered work packages, explicit proposed defaults, first Practice vertical slice, migration/deployment inventory, test evidence, release gates, single-user canary, rollback and coordinated recovery. Documentation only. |
