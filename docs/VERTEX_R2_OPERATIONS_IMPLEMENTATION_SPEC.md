# Vertex AI & R2 Operational Implementation Specification

Version: 0.1  
Date and research review: 2026-10-11  
Status: researched design and implementation contract; not deployed configuration

## 1. Scope, evidence, and decision authority

This document turns the operational decisions in `docs/ORCHESTRATION_IMPLEMENTATION_RELEASE_PLAN.md` into implementation contracts for Forge Furnace. It preserves plan-first requests, separate execution/save approvals, exact context identity, and existing authorized curriculum rows.

**AGREED:** Gemini calls use Vertex AI with server-side service-account identity. R2 is the authoritative object store for new orchestration content payloads of every size, not merely large files. Free R2 egress is an architectural goal.

**RECOMMENDED:** Least-privilege identities, private immutable objects, transactional metadata and operation ledgers, conservative admission, measured cache economics, and evidence-driven rollout. Numerical starting values below are proposed configuration, not accepted user entitlements or already active settings.

**OPEN:** Financial amounts, supported deployed model/location capabilities, hosting identity integration, production runtime measurements, retention acceptance, and any migration of existing curriculum content to object references.

The research is official provider guidance, not an observation of every company's internal implementation. There is no universal enterprise limit for file sizes, concurrency, retention, or spending. A service account alone does not confer enterprise security or guaranteed capacity. Enterprise practice combines identity, authorization, change control, monitoring, recovery, and tested operating procedures.

This is documentation, not a deployment or a promise of zero defects. References redirected by Google to newer documentation branding during research; do not rename APIs, adopt sample models, or migrate endpoints based solely on those redirects. Verify the actual deployed Vertex API and project.

## 2. Architecture and the meaning of “everything in R2”

```text
Browser → authenticated application API → authorized PostgreSQL control records
                                          → private R2 payload adapter
                                          → durable operation admission/outbox
Bounded worker → exact R2 snapshots → Vertex AI → validated R2 result
                                              → published result metadata
Explicit save approval → existing atomic curriculum save/history/receipt
```

R2 holds all NEW orchestration content bytes: uploaded originals, marked Markdown, source and baseline snapshots, instruction/message bodies, plan prose and complete proposal documents, generated JSON, reports, extracted text, and derived exports. There is no small-payload inline exception for this new storage plane. An existing-source snapshot is a distinct immutable R2 copy, not a pointer to mutable current data.

Supabase PostgreSQL still stores relational control data: actors, workspaces, selections, task bindings, manifest entries, object locators/digests/sizes, plan revision/effect/scope contracts, approvals, state transitions, leases, idempotency keys, token/cost reservations, usage, history references, and receipts. These small structured fields support transactions, indexes, RLS, and recovery; they are not full content documents. Never put credentials in either payload store.

**Compatibility boundary:** Existing curriculum tables, existing history content, and atomic save RPCs currently depend on JSONB. This document does not silently move or delete them. New orchestration payloads go to R2 immediately when implemented; making approved live curriculum and existing history R2-only requires a separately reviewed pointer-based schema, read/write adapters, optimistic concurrency and undo migration. Until that migration is approved, a saved artifact may also be materialized into the existing JSONB target. Do not claim literal R2-only persistence while that compatibility copy exists.

Browser renders authorized content, not bucket keys as permission. Reading old result cards must resolve their exact actor/task/artifact revision, independent of the current selectors.

## 3. Identity: service accounts without unnecessary long-lived keys

### 3.1 Preferred identity hierarchy

1. If execution runs on a supported Google Cloud runtime, use an attached dedicated service account and short-lived credentials through Application Default Credentials.
2. For an external runtime, use Workload Identity Federation only when that runtime supplies a verifiable workload identity and the Google trust configuration is supported and tested.
3. If the current Supabase runtime cannot supply such an identity, treat a server-held JSON service-account key as an explicit temporary exception with compensating controls. Do not invent federation from an unverified browser token or an arbitrary JWT.

Google explicitly recommends avoiding user-managed keys where possible. Putting a long-lived key in a secret store is not equivalent to keyless identity. Its key-management guidance also warns against using a cloud secret store merely to retrieve a service-account key when an existing cloud identity could authenticate directly. An external runtime secret is a pragmatic exception, not the preferred enterprise architecture.

### 3.2 Least privilege and separation

- Separate development, staging, and production projects or equivalent independently restricted environments; use distinct service accounts and R2 credentials.
- Grant the runtime only tested permissions for the selected generation, token-counting, and cache operations. A predefined Vertex role may be a starting point, but review its actual scope; use a maintainable custom role if justified. Never grant Owner/Editor to generation workers.
- Deployment identity and execution identity are separate. The generation service account must not administer IAM, create keys, change billing, or deploy arbitrary code.
- Browser credentials identify the app user to the app. Google service-account identity identifies the backend workload to Google. Neither replaces actor/target authorization or Supabase RLS.
- The worker loads a trusted operation and rechecks current actor permission before dispatch; access revocation blocks subsequent disclosure/save.
- Do not serialize keys, access tokens, R2 signing credentials, or signed URLs into prompts, chat history, exports, error telemetry, or source maps.

### 3.3 Key-exception operating procedure

Record exception owner, hosting constraint, service-account permissions, created key ID, rotation/revocation procedure, and intended migration to keyless identity. Keep any fallback secret server-only. Scan repository/bundles/logs for leakage.

Rotate by installing a new key, verifying staging authentication, moving production traffic, confirming the new key is used, then revoking the previous key. Do not revoke a still-active key before proving replacement. If compromised, revoke immediately, stop affected dispatch, inspect audit events and charges, rotate associated secrets, and document recovery.

Credential expiry is separate from provider dispatch uncertainty. Refresh tokens before a call where safe; a timeout after a submitted generation is not permission to replay it.

## 4. Private R2 object model

### 4.1 Objects and metadata

Use opaque immutable keys with environment and namespace separation, for example `prod/orchestration/<opaque-owner>/<opaque-object-id>`. Keys must not contain a student's name, subject title, user prompt, or private curriculum content. Do not globally deduplicate across actors.

For each object record at minimum:

| Field | Contract |
| --- | --- |
| Object ID / owner | Server-generated opaque ID and authorized actor association |
| Kind | Upload, source, baseline, instruction, plan, result, report, export |
| Locator | Bucket and immutable key; never a persistent signed URL |
| Integrity | SHA-256 digest over defined uncompressed canonical bytes |
| Size | Stored bytes and bounded decoded bytes; original size where relevant |
| Format | Verified MIME type, encoding, schema/parser/assembly version |
| State | Pending, verified, published, tombstoned, deleted, quarantined |
| Associations | Task/manifest/artifact revisions and retention class |
| Lifecycle | Created, published, expiry eligibility, deletion outcome |

Canonicalization must be defined before hashing JSON. Preserve array order, supported fields, numeric meaning, and identity. Do not substitute R2 ETag for the application digest; multipart ETags are not a universal content-hash contract. Existing target revision hashes remain unchanged until an explicit protocol migration.

### 4.2 Upload and publication protocol

1. Authenticate, authorize intended ownership/scope, reserve storage, and create a bounded pending-upload record.
2. Mint a short-lived single-object upload authorization or stream through a bounded server endpoint. The client cannot choose another actor's key.
3. Upload bytes; validate actual content, bytes, type, and digest server-side. A filename, client MIME declaration, or claimed length is insufficient.
4. For direct client uploads, use a staging object and server promotion to a new immutable final key. A still-valid PUT URL must not be able to mutate a published snapshot after verification.
5. Publish the immutable reference and its task association in a database transaction only after object verification succeeds.
6. Failed publication leaves a tracked orphan for safe cleanup. Failed object upload leaves no readable published reference.

Signed URLs are bearer credentials, not generally single-use tokens. Proposed default lifetime: five minutes, shortened if practical. Never rely on their expiry alone for one-time semantics. Browser CORS is not authorization. Configure only required app origins/methods/headers; verify size controls rather than assuming every S3 signing feature is supported by R2.

### 4.3 Read and delete protocol

Authorize the actor and the exact association before each read grant. Use a server stream or short-lived GET authorization; redact signed queries from logs. Verify digest and decoded bounds on worker consumption. Missing/corrupt input blocks generation—never silently substitute a newer chapter.

Tombstone references first and reject new use; reconcile active references and in-flight operations; delete bytes with retryable cleanup; record outcome. Lifecycle rules are a final safety net for isolated temporary prefixes, not the primary association-aware deletion engine. A payload still referenced by approved history/recovery is not an orphan.

R2 supports strong object consistency, but R2 and PostgreSQL are not a distributed transaction. CDN/custom-domain cache state is also a distinct concern. Private orchestration payloads should not acquire public cached URLs to simplify reads.

## 5. Cost and free-egress contract

R2 documentation states no egress bandwidth charges for its storage classes. That does **not** make the complete architecture free:

- Storage and Class A/Class B operations remain chargeable after applicable allowances.
- Infrequent Access can add retrieval charges and minimum-duration considerations. Use Standard initially for frequently reused task context; evaluate lifecycle transitions against measured reads and retention.
- Supabase proxying, Cloudflare Workers, Google transport/staging, and other intermediary services can incur their own charges. Fetching from R2 does not waive those charges.
- Vertex input/output tokens, explicit cache creation/use/storage, and any reserved capacity are separate costs.
- Downloading a full payload repeatedly wastes request, processing, and latency budgets even with free R2 egress.

Track daily stored bytes, objects, operations, orphan bytes, provider costs, and intermediary charges. Do not embed today's price as a permanent business rule; version the pricing configuration and reconcile estimates with billing exports. R2 placement is a cost choice, not proof of residency/compliance.

## 6. R2-to-Vertex transport

R2 is the durable application store, not a Vertex context-cache resource or automatically supported `fileUri` endpoint.

For Markdown/JSON, the authorized worker retrieves and verifies exact bytes, then sends bounded text through the supported Vertex request API. For PDFs/images, prefer supported direct multimodal input without unnecessary OCR. Direct PDF still requires validation and transport; it does not mean Google can read any private URL.

For suitably small inputs, use a verified inline-byte path and account for base64/request expansion and worker memory. For larger inputs, validate the actual model/API's supported URI mechanism. If it requires Google Cloud Storage and no tested private R2 streaming alternative exists, block that capability or obtain explicit approval for an ephemeral GCS transport copy with narrow IAM and cleanup. Never expose R2 publicly or silently create another durable storage system. R2 remains authoritative; even a temporary transport exception must be disclosed.

No attachment feature is released until actual selected model/location transport, page/image limits, worker memory, token counting, and runtime are tested. SDK example model names are not the app's catalogue or a promise of availability.

## 7. Model catalogue and capacity

Store server-approved model identifiers, provider, project/location, enabled state, supported modalities, structured-output subset, context/output bounds, timeout ceiling, token-count support, cache support, and pricing version. Browser selection sends a catalogue ID; backend resolves permitted configuration. Do not trust arbitrary browser model strings or endpoint URLs.

Begin with pay-as-you-go capacity. Evaluate Provisioned Throughput only after measuring sustained throughput, latency needs, supported models/locations, contractual availability, and cost. Single-user usage of 200 attempts/hour does not justify reserved capacity by itself. Provider capacity rules differ by model and offering; do not assume every model has the same adjustable requests-per-minute quota.

Rate limits, provider capacity, context size, and financial budgets are independent. A model may throttle even when application allowances remain. Queue responsibly and explain throttling without changing model/scope or repeatedly billing retries.

## 8. Admission limits and proposed starting configuration

The owner-approved content allowance is 200 attempts/hour and 3,000/rolling 24h. Count admitted content attempts per actor across workspaces, not per tab. Failed dispatched attempts remain visible and accounted for; only a provably undispatched reservation may be released under the defined policy.

Proposed conservative pilot defaults, requiring configuration acceptance:

| Control | Initial proposal | Rationale / qualification |
| --- | --- | --- |
| Content concurrency | 2 per actor | Protect runtime and spend; not provider capacity guarantee |
| Overhead concurrency | 2 per actor | Isolate interpretation/planning/explanation from content admission |
| Overhead allowance | 60 calls/hour; 600/rolling 24h | Separate allowance, configurable after observed planning loops |
| Queued content | 10 per actor | Reject further admission with clear retry guidance; avoids unlimited backlog |
| Upload | 20 MiB/original; 5/submission; 50 PDF pages/request | Clamp lower to tested transport/model/resource capabilities |
| Private access grant | 5 minutes | Narrow exposure; not inherently one-use |
| Explicit cache | Off initially | Measure reuse before renting provider storage |
| Later cache TTL | 30 minutes; max 60 minutes between renewals | Renewal only on actual useful use; overall lifetime separately bounded |
| Unassociated pending uploads | Eligible cleanup after 24 hours | Only after grace/active-operation/reference checks |
| Inactive tasks | Archive after 30 days | Archive is reversible, not deletion |
| Abandoned/declined payloads | Eligible deletion after 90 days | Requires owner acceptance and no recovery/history/reference hold |

These are not all universal hard limits, and they are not deployed by this document. The 60/hour overhead proposal could be too restrictive for interactive work: report actual usage, then tune rather than hiding unexpected lockouts.

Per-model maximum input tokens are computed from verified context capacity minus reserved output and prompt/tool/system margin. Independently enforce bytes, file count, image/page limits, decoded size, and memory. Use supported token counting; an estimate must be labelled and conservatively bounded. A character limit is not a token limit.

## 9. Financial admission and reconciliation

**Launch-blocking:** Owner chooses currency, daily/monthly soft alert amounts, hard application budget, per-operation maximum estimated cost, storage cap, and price-update policy. There is no defensible company-standard dollar amount without expected workload and willingness to spend. Do not fabricate one.

Recommended mechanism:

1. Resolve approved model and immutable context; estimate input/cache/output maximum cost using a versioned price table.
2. In one transaction, check quotas and remaining budget, reserve worst-case bounded cost, and create operation/outbox intent.
3. Atomically claim dispatch; a client reload or duplicate submit does not create a second reservation/call.
4. Reconcile with actual reported tokens/cache usage. Keep estimated, reported, and billing-reconciled amounts distinct.
5. If a dispatched request has an unknown outcome/usage, retain its reservation conservatively until reconciliation or an audited administrative decision; unknown is not zero.
6. Stop new provider dispatch when the app hard cutoff is reached. Preserve access to existing work and save/recovery where safe.

Use proposed alerts at 50%, 80%, and 100% of an accepted budget. Google Cloud billing budgets are monitoring tools, not a generally guaranteed real-time hard cap; current documentation describes conditional spend-cap capabilities, whose applicability must be verified. Reporting can lag. A local reservation gate reduces overshoot but cannot control unrelated project workloads or perfectly bound unreported provider charges. Use a dedicated project and reconciliation.

Count cache creation and any other billable overhead too. Every provider call needs a purpose, actor/task/operation association, and usage record. Do not charge content quota for plan refinement, but do meter its finite independent allowance and financial cost.

## 10. Queue, deadlines, retries, and uncertainty

Use durable transactional dispatch intent, bounded worker claims, leases, and fencing tokens. A lease expiry does not prove a provider call did not execute. The browser's disconnect must not automatically trigger another generation.

Configure deadlines from measured hosting constraints: provider deadline shorter than worker deadline; worker deadline shorter than supported runtime; lease and heartbeat allow safe finalization. Record actual values in the environment release manifest. Existing Edge Function timeout values are not proof that every multimodal/cache request fits. Move long work to a supported durable runtime if needed rather than inventing background execution beyond Edge limits.

Many provider guides recommend exponential backoff for transient 429 errors. This app's V1 safety contract is intentionally stricter: no automatic potentially billable generation replay. Disable or account for SDK retry defaults. A documented provider rejection may permit a new explicit retry with new admission; ambiguous network timeouts go to uncertain status, not silent retry. Bounded jittered retries are appropriate for proven-safe metadata reads and idempotent cleanup, with total deadlines.

Model fallback is never silent. A different model changes output expectations, pricing, cache compatibility, and possibly governance; it requires authorized configuration and an explicit UX policy.

## 11. Context caching policy

Durable application memory is the exact R2 snapshot plus PostgreSQL associations. Vertex caching is a separate optimization with model-specific support and limits. A task can resume with no provider cache.

First establish an uncached/implicit-compatible baseline. Later admit explicit caching only when the chosen model supports it, minimum input is satisfied, all permissions are current, reuse is expected, and estimated savings exceed creation/storage costs with a safety margin. Never pad documents or force unnecessary turns to meet thresholds.

Fingerprint actor, project/location, exact model, ordered input digests, source/attachment priorities, prompt/template/schema versions, and adapter configuration. Changing chapter, model, source, or policy yields a different compatible set. Subject switching changes active binding, not all historical task memory.

Renew only on real eligible use and within accepted cache budget/lifetime. Revoke or stop reuse after access removal. Reconcile orphan provider caches, expiration, and deletion failures. Provider retention/control capabilities must be verified for the actual offering; deleting an R2 object alone is not provider-cache erasure.

## 12. Retention, backup, and disaster recovery

Retention is a product policy, not an industry universal. Approvals, save receipts, history, and reusable references have separate purposes from abandoned drafts. Archive does not authorize deletion. Legal/owner holds override ordinary cleanup eligibility.

Use reference-aware batch cleanup with grace periods, dry-run reporting, idempotent deletion, bounded work, and alerts. Separate temporary prefixes from published task/history/reference objects. Fail closed when association state is uncertain.

R2 durability is not protection against authorized accidental deletion. Keep independently recoverable copies or exports according to an accepted backup design, with separate deletion credentials/control. Do not assume object versioning or point-in-time restore without verifying the actual R2 capability.

Restore PostgreSQL control records and referenced R2 bytes together. A metadata rollback can resurrect references to deleted objects; delay destructive cleanup until the agreed recovery window is satisfied. Test joint restore by resolving task, plan, artifact and receipt references and verifying digests, not merely opening a database backup.

Recovery-point and recovery-time objectives remain owner-approved, measured launch configuration. Proposed initial target for recoverable operational metadata is a tested daily restore point; tighter targets require the actual backup/PITR configuration. Do not describe this proposal as guaranteeing a 24-hour maximum loss until a full joint restore proves it.

## 13. Observability, audit, and SLOs

Record request/task/plan/operation/artifact IDs, actor, stage, model/location/version, state transition, queue delay, provider latency, validation outcome, R2 bytes/reads, cache hits/tokens, cost reservation/reconciliation, and save receipt. Redact payload text by default. Content already retained in private R2 can be fetched by explicitly authorized inspection rather than duplicated into telemetry.

Enable appropriate Google audit logging; verify required Data Access logging, permissions, retention, and associated cost. It is not safe to assume all prompt-level access is audited automatically. Keep application approval/authorization evidence because cloud workload logs do not identify every app user's intent.

Measure successful authorized completion, durable artifact recovery, queue wait, content validation rejection, uncertain dispatch, orphan accumulation, stale save rejection, and provider throttling. Separate provider time from app responsiveness. Set numerical SLOs after a representative pilot, not by borrowing another company's percentile claims.

Safety gates are release blockers, not statistical error budgets: no unauthorized disclosure, no cross-task artifact binding, no unapproved save, no automatic uncertain replay, and no partial content approval. Any demonstrated violation disables affected dispatch until corrected and retested.

## 14. Implementation packages and dependency order

1. **Configuration and identity:** versioned model/capability/pricing catalogue; accepted budgets; environment separation; verified service-account authentication; key-exception register if necessary.
2. **R2 adapter:** private immutable put/read/delete, staging promotion, digest/size verification, signed-access authorization, typed errors, reconciliation fixtures. No public-bucket shortcut.
3. **Control migrations:** object records and actor associations, manifest revisions, cost/storage reservations, durable intent/outbox, leases, uniqueness and RLS. No full new payload JSONB blobs.
4. **First Practice slice:** exact chapter/baseline/instruction/plan payloads in R2, complete proposal rendering, approved worker, validated result/report publication, separate compatible save RPC and receipt recovery.
5. **Usage and operations:** independent overhead/content counters, financial gates, storage quotas, dashboards, uncertain-call management, key rotation and stop-dispatch controls.
6. **Attachments:** actual private R2-to-Vertex transport tests, parser/security limits and scoped role metadata; reject unsupported cases clearly.
7. **Caching/retention:** measured cache admission and costs, lifecycle reconciler, reference-aware deletion and joint restore drill.
8. **Optional live-curriculum migration:** separate design and owner approval before changing existing target/history storage to R2 references.

Logical packages are not claims that new endpoints or tables already exist. Final migration/function names and deployment manifest are derived from the implementation review. Do not redeploy existing functions merely because this document was added.

## 15. Required tests and acceptance evidence

| Test | Required observable result |
| --- | --- |
| Different actor guesses object/task ID | Denied before bytes or signed access are disclosed |
| Revoked actor reopens old card | Fresh denial, no cached permission bypass |
| Upload URL reused after verification | Cannot mutate final immutable published object |
| Upload succeeds; DB publish fails | Tracked orphan; no published reader reference |
| Metadata exists; object missing/corrupt | Clear blocked operation; no substituted source |
| Content above decoded/memory/token bound | Rejected before provider admission |
| Concurrent tabs reserve final quota/budget slot | Only allowable reservations accepted atomically |
| Browser reload/double approval | Same logical operation; no duplicate generation |
| Worker dies after provider dispatch | Uncertain/recoverable state; no automatic replay |
| Provider usage missing | Estimated/unknown status preserved, not zero billing |
| Key rotation | New identity verified before planned old-key revocation |
| Unsupported private PDF transport | Blocked or explicitly approved temporary adapter; no public object |
| Switching chapters/model | Correct task binding/cache separation |
| Draft retention job meets history reference | Retained until recovery/reference policy allows deletion |
| Joint metadata/object restore | Digests and plan/artifact/receipt bindings recover correctly |
| Hard application spend cutoff | New paid dispatch blocked; existing authorized work remains readable |

Record release versions, actual model/location, authenticated test actors, fixture IDs, expected/actual results, and redacted logs. An owner-account “denied” label is not another actor test. Synthetic fixtures first; provider live tests are explicitly scheduled and metered.

## 16. Decisions that still cannot be supplied by research

- Exact financial budget and storage cap the owner is willing to fund.
- Whether current hosting supports acceptable keyless federation or needs a documented key exception.
- Actual supported model/location/capacity and modality choices in the deployed project.
- Acceptance of proposed concurrency, queue, overhead allowance, file and retention starting values.
- Measured deadlines, lease settings, SLOs, and joint backup recovery objectives.
- Whether “everything in R2” should ultimately include migrating existing approved curriculum/history JSONB, with its compatibility and atomic-save redesign.

These are operational approvals or deployment evidence, not reasons to leave implementation contracts vague. Start offline adapter/schema fixtures now; do not enable paid production dispatch before relevant blocking configuration is accepted.

## 17. Official research sources

Retrieved successfully on 2026-10-11. Documentation can change; recheck capabilities and commercial terms before rollout. These references support the principles above, not the app-specific numeric proposals.

1. Google IAM, service-account key best practices: https://cloud.google.com/iam/docs/best-practices-for-managing-service-account-keys — avoid keys where possible, permissions and key lifecycle.
2. Google IAM, Workload Identity Federation: https://cloud.google.com/iam/docs/workload-identity-federation — external identity to short-lived workload credentials, subject to supported trust configuration.
3. Vertex access control: https://cloud.google.com/vertex-ai/docs/general/access-control — API permissions and IAM roles; review exact deployed service.
4. Vertex generative AI quotas: https://cloud.google.com/vertex-ai/generative-ai/docs/quotas — model/offering-specific capacity and quota behavior.
5. Vertex 429 guidance: https://cloud.google.com/vertex-ai/generative-ai/docs/provisioned-throughput/error-code-429 — throttling/capacity and retry advice; app's uncertain-replay policy remains stricter.
6. Google Cloud billing budgets: https://cloud.google.com/billing/docs/how-to/budgets — alert thresholds, reporting delay, and conditional spend-cap availability.
7. Vertex context caching: https://cloud.google.com/vertex-ai/generative-ai/docs/context-cache/context-cache-overview — model-specific minimums, supported caches, TTL and controls.
8. Vertex document understanding: https://cloud.google.com/vertex-ai/generative-ai/docs/multimodal/document-understanding — actual multimodal input formats, model-dependent bounds and transport.
9. Vertex audit logging: https://cloud.google.com/vertex-ai/docs/general/audit-logging — audit types and permissions; verify enabled Data Access configuration.
10. Cloudflare R2 pricing: https://developers.cloudflare.com/r2/pricing/ — free egress versus storage/request/retrieval charges.
11. Cloudflare R2 consistency: https://developers.cloudflare.com/r2/reference/consistency/ — strong object consistency and separate cache behavior.
12. Cloudflare R2 presigned URLs: https://developers.cloudflare.com/r2/api/s3/presigned-urls/ — operation-scoped bearer access and browser/CORS considerations.
13. Cloudflare R2 object lifecycle: https://developers.cloudflare.com/r2/buckets/object-lifecycles/ — lifecycle capabilities; application reference safety remains separate.

## 18. Change record

- 0.1: Researched Vertex service-account operations and R2-first payload contracts. Supersedes small-new-payload PostgreSQL exceptions in companion specifications. Documents existing JSONB save compatibility instead of silently migrating it. No infrastructure deployed.
