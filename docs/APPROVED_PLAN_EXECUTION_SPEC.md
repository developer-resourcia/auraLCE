# Approved Plan Execution

Version: 0.1 — researched design specification  
Date: 2026-10-11  
Feature: 4 — Approved Plan Execution  
Product: Forge Furnace / Content Engine  
Provider direction: supported Gemini models through Google Cloud Vertex AI  
Status: proposed architecture; no execution workflow implemented by this document

## 1. Purpose and authority

This specification defines what happens after a user explicitly approves a revision-bound action plan. It connects Request Handling, Context & Session Management, External File Handling, and Response Handling into an auditable execution boundary.

Companion contracts:

- `docs/REQUEST_HANDLING_SPEC.md`: request classification, plan-first policy, Objective/Steps, permitted targets and quota recommendations.
- `docs/CONTEXT_SESSION_MANAGEMENT_SPEC.md`: immutable manifests, snapshots, workspaces, provider caching, concurrency and recovery.
- `docs/EXTERNAL_FILE_HANDLING_SPEC.md`: file roles, scoped source relationships, direct-PDF default, reusable references and image-led work.
- `docs/RESPONSE_HANDLING_SPEC.md`: Review Proposal/Report rendering, chat cards, action-specific confirmations and result destinations.
- `docs/PROMPT_ARCHITECTURE_SPEC.md`: bounded prompt contracts, trusted/data layering, customization, stage schemas and evaluation.

**AGREED:** Every substantive submitted request receives a proportional proposal, including explanations, evaluations, navigation and content follow-ups. Clarification/refinement and ordinary explicit UI controls are exempt from recursive planning. Full plans open in Review Proposal through chat cards. Plan approval authorizes the named operation; generated content requires separate approval before saving.

**RECOMMENDED:** Use a bounded, server-controlled durable workflow, not an unrestricted autonomous agent. **OPEN:** final schemas, migrations, worker hosting, operational thresholds and unresolved product behavior. MUST/MUST NOT rules define the adopted contract; they are not claims about current deployment.

There is no universal AI-orchestration certification or architecture that guarantees correctness. The research supports established reliability/security patterns. Our requirement to approve even a simple explanatory answer is a product-specific policy, not an industry mandate.

## 2. Research conclusion: what fits this product

The application is initially single-user, but handles valuable educational content, paid external calls, repeated refinements and multiple tabs. The best starting design is narrow and durable:

1. Server-verified immutable approvals and a finite effect registry.
2. PostgreSQL operation state and transactional admission/dispatch intent.
3. One bounded provider generation per normal content execution, followed by deterministic validation.
4. Small deterministic app actions for navigation; read-only AI calls for approved explanations when needed.
5. Durable artifact publication and response recovery without automatic curriculum writes.
6. Explicit uncertainty handling rather than claims of exactly-once external calls.
7. Optional queue/worker separation when workload exceeds synchronous/runtime boundaries.
8. Independent provider caching and usage accounting, without making them authorization mechanisms.

Do not introduce multiple specialist agents, a free-running tool loop, cross-stage batching, mandatory separate critic-model calls, or a new workflow platform merely because those patterns exist. Add complexity only when measured task requirements justify it.

### 2.1 Approaches considered

| Approach | Strength | Limitation | Recommendation |
| --- | --- | --- | --- |
| Browser-only orchestration | Simple prototype | Reload, access checks, concurrent tabs and recovery are weak | Not authoritative |
| One synchronous stateless Edge request | Low initial complexity | Long operations/uncertain dispatch and lost responses lack durable recovery | Retain bounded transport only with durable server state |
| PostgreSQL state machine + bounded worker | Reuses stack; explicit ownership and CAS | Requires deliberate leases/outbox/reconciliation | Preferred initial architecture |
| Durable workflow platform | Rich timers/history/retries | Another operational dependency; retries still need effect semantics | Evaluate later for genuine long-running workflows |
| Autonomous agent loop | Flexible exploration | Scope expansion, unpredictable calls/costs and effect risk | Out of scope for V1 |

## 3. Action-specific execution contracts

| Approved operation | Execution | Result destination | Curriculum save |
| --- | --- | --- | --- |
| Explain/evaluate | Authorized read context + bounded answer generation, or trusted app guidance when suitable | Chat | Never |
| Navigate/open | Allowlisted app operation against resolved authorized ID | Requested application view + actual outcome in chat | Never |
| Generate/revise content | Approved manifest + permitted model + stage-specific output validation | Chat card → Review Report/Preview/JSON | Separate content approval only |
| Discuss attachment | Authorized file input + scoped read-only answer | Chat | Never |
| Refine pending plan | Preparatory plan revision, not approved content execution | Revised card → Review Proposal | Never |

The system must not convert an explanation into an editable proposal unless the user requests and approves that additional work. “Is question 4 too difficult?” is an approved evaluation, not permission to simplify it.

Navigation requested in chat requires a plan under the chosen policy. Direct clicks on authorized selectors, cards, or launcher controls remain normal UI actions; do not require a plan merely to open the plan needed for approval. Actions changing persistent settings or creating records retain their own existing confirmation/authorization contracts.

### 3.1 Multi-effect requests

For “Open the Resource and simplify its overview,” resolve the target before approval and disclose navigation plus content generation in the plan. After approval, perform only those effects. Partial outcomes must be explicit: navigation can succeed while generation fails. Neither outcome permits saving.

Reject unsupported/destructive effects or route them to separately designed confirmations. Plan approval is not blanket permission to delete records, publish private attachments, change stored sources, or create curriculum rows.

## 4. Immutable execution contract

A readable plan alone cannot constrain execution. Persist a strict machine-readable contract linked to the displayed plan:

- Actor-derived ownership and plan ID/revision/digest.
- Request kind and finite operation type.
- Exact authorized target ID/stage and expected saved-target revision where relevant.
- Context manifest ID/digest, source/attachment versions, baseline and working-artifact revision.
- Effective instruction revision and policy/schema/assembler versions.
- Allowed change scope: stable item identities, validated paths and intended effect dimensions.
- Protected fields/identities and count/difficulty/format requirements where enforceable.
- Chosen permitted model/settings and configured project/location; no hidden substitution.
- Expected bounded number of provider calls, capacity, quotas and budget admission assumptions.
- Idempotency key and execution-group/step dependencies if applicable.

The server derives or validates this contract; it must not simply trust model-generated target IDs, scope paths or approval flags. Require the displayed objective/steps to agree with the actual contract. Prose constraints not machine-checkable must be flagged for human review, not advertised as fully enforced.

### 4.1 Illustrative contract

```json
{
  "schemaVersion": 1,
  "planId": "3ed279e3-5664-438a-9b3e-799092c40528",
  "planRevision": 2,
  "operation": "revise_content",
  "stage": "Resource",
  "targetId": "335f0c13-d2f8-40f8-963d-681d0902e69e",
  "expectedTargetRevision": "1234567890abcdef1234567890abcdef",
  "manifestId": "a9db1e92-9dd8-4a30-8063-cfa98db0d2bb",
  "allowedScopes": [{"path": ["overview", "text"], "effect": "update"}],
  "protectedFields": ["title"],
  "providerCallBudget": 1,
  "resultKind": "generated_result"
}
```

This is not a deployed API schema. Finalize discriminated explanation/navigation/content contracts, scope syntax and real model bindings before implementation. Stable item IDs accompany array-based paths; this simple non-array scope illustrates only one case.

## 5. Approval and admission boundary

On Approve and proceed:

1. Authenticate actor and validate the approval request's strict schema.
2. Load the exact plan revision, task/request context and current permissions.
3. Reject superseded, declined, stale, deleted or incompatible plans.
4. Verify manifest, source/attachment access and freshness, target revision, pending normal edits and working-artifact binding.
5. Resolve the selected enabled model and adapter capabilities. Check source transport, token capacity, output budget and cached configuration compatibility.
6. Apply rate, concurrency and financial/token safeguards; fail closed if admission cannot be established.
7. Transactionally create/recover a bound approval event and operation/dispatch intent with uniqueness constraints.
8. Execute the approved route through the registered handler, not arbitrary model instructions.

If quota is temporarily unavailable, preserve the plan for deliberate later approval/retry when still fresh; do not silently auto-run hours later. If approval is accepted into a queued execution, show that precise state and recheck freshness/permissions before dispatch. Approval success alone is not execution completion.

Use short database transactions. Do not hold a database row lock or open transaction throughout an external model call. Data can change while a provider is running; recheck before publishing an active proposal and at the content-save boundary. A generated stale proposal may be retained as a conflict artifact, never silently applied to new data.

## 6. Durable operation state and atomic intent

Suggested operation states:

```text
admitted → queued/ready → claimed → dispatch_intent_recorded
  → dispatch_attempted → response_received → validating
  → artifact_persisted → response_ready → completed
alternate states: denied, failed_before_dispatch, failed_after_dispatch,
outcome_unknown, cancellation_requested, cancelled_before_dispatch, conflict
```

These states describe operation progress, separate from plan approval, task focus and content-save state. Persist transitions with expected revisions, timestamps, owner/lease fencing versions and sanitized error codes.

### 6.1 Transactional outbox pattern

**RECOMMENDED:** In the same transaction that accepts an approval and creates its operation, create a dispatch-intent/outbox record. A worker claims it and checks the approved bindings before provider dispatch. Do not accept approval in one transaction and rely on a browser callback to create the only execution record.

Keep claim/lease updates atomic and narrowly authorized. A visibility lease protects delivery/worker coordination; it does not make external provider work exactly once. Persist dispatch intent before calling the provider and preserve the unknown-outcome window if the worker crashes after intent or dispatch.

### 6.2 Queue choice and runtime

Supabase Queues offers PostgreSQL-backed durable messages and visibility windows. It can be evaluated as a transport for operation IDs, not as authority or storage for full prompts. Consumer permissions, worker scheduling, runtime and deployment must be validated before adoption.

An Edge Function HTTP handler may admit work and return an operation ID; a bounded worker can process it. A status endpoint/subscription lets the browser recover rather than keep one long request open. For short operations, inline bounded execution can use the same durable ledger/contract. Do not maintain two incompatible approval paths.

Supabase's documented worker wall-clock, CPU, memory and request-idle limits constrain designs. Set application/provider deadlines below verified runtime limits with margin. Background tasks attached to an Edge worker are not unlimited durable execution. Heavy PDF/OCR parsing may need isolated processing infrastructure; direct PDF input does not remove upload/validation limits.

Long waits for human approval should persist state and release workers/concurrency leases. Consider a dedicated workflow service only if later tasks require durable long timers, complex dependencies or substantial fan-out. AWS workflow execution semantics illustrate available patterns, not a recommendation to move this Supabase/Vertex app to AWS.

## 7. Idempotency and external uncertainty

Use a stable client operation key scoped to actor and operation kind, with a digest of immutable request bindings. Repeated approval/reconnect returns the same operation. Reusing a key for different scope/inputs is rejected. Receipt recovery never creates a fresh provider call.

Database uniqueness and compare-and-swap can protect local state and save effects. They cannot atomically commit a Google request with PostgreSQL. A crash after sending but before recording the response creates uncertainty.

Do not redispatch merely because a queue visibility timeout or worker lease expired. Fencing prevents a stale worker from advancing the active artifact; it does not cancel provider processing already underway. Reconcile available evidence/provider operation IDs where supported. If the synchronous provider API has no recoverable operation handle, disclose that limitation and require a deliberate new attempt if the user chooses to continue.

Exactly-once queue/workflow terminology must not be generalized to exactly-once model billing or end-to-end effects. Tests must cover before-dispatch, during-dispatch, response-received and artifact-publication crash windows.

## 8. Retry, timeout, cancellation and overload policy

### 8.1 Retry classification

| Failure | Recommended V1 behavior |
| --- | --- |
| Invalid request, ownership denial, stale plan/source | No provider dispatch; clarify/refresh/reapprove |
| Local read/status operation transient failure | Bounded retry where safe; backoff/jitter and deadlines |
| Known admission/quota denial | Clear limit and retry-after when known; no hidden queued retry |
| Provider rate-limit rejection | Show error; controlled retry under explicit policy and accounting |
| Provider timeout/network uncertainty | No automatic billable retry; persist unknown outcome |
| Invalid generated schema/scope | Preserve old valid artifact; explicit user-controlled new attempt |
| Successful save with lost acknowledgment | Recover receipt; do not repeat logical save |
| Safe cleanup/status delivery failure | Bounded idempotent retries; no content regeneration |

Google guidance recommends truncated exponential backoff for overload; AWS guidance stresses idempotency and avoiding multiplied retries at several layers. Apply these recommendations only to operations proven safe to retry. Our conservative V1 policy remains no automatic potentially billable generation retries.

Inspect and explicitly configure provider SDK, HTTP transport, proxy and queue retry behavior. An application loop with zero retries is insufficient if the SDK transparently retries POST requests. Keep retries controlled at one layer, bounded by total deadlines and attempt budget. Do not treat every 429/5xx/timeout as proof that no processing or billing occurred.

### 8.2 Deadlines and cancellation

Distinguish provider request deadline, worker lease, total operation deadline and browser wait timeout. A browser abort is not evidence of provider cancellation. Cancellation before dispatch can prevent work and release a verified unused reservation; cancellation after dispatch is best-effort and may incur cost.

Record cancellation intent and outcome. Prevent cancelled/detached work from contaminating another task/view. Define whether late valid cancelled results are recoverable historical artifacts; never auto-save them. Do not present decline as guaranteed cancellation after a plan has started.

### 8.3 Overload controls

Use bounded queue depth and per-actor/project concurrency. Do not allow the 200/hour allowance to dispatch 200 simultaneous calls. Surface service overload and budget denial. Ramp workload according to actual provider capacity; do not automatically switch regions/models to evade limits, especially where residency expectations exist.

## 9. Single-call and multi-step execution

**RECOMMENDED V1:** A plan may have several pedagogical steps while using one bounded generation call. Step count is not provider-call count. A “locate digit, explain value, write answer” example does not require three AI calls.

Split into multiple calls only when needed for source capacity, supported modalities, a genuinely dependent artifact, or reliable deterministic verification. The approved contract discloses maximum provider calls and cost/capacity implications. No hidden self-critique loop or infinite “improve until perfect” calls.

Sequential dependency rules:

1. Each execution step has an ID, handler, dependencies, input/output schema, effect scope and bound attempt budget.
2. Downstream steps consume validated immutable output, not partial streamed text.
3. Failure blocks dependent steps; unrelated successful output is retained without auto-saving.
4. Model-generated intermediate content remains untrusted.
5. Scope/model/source changes require revised approval rather than autonomous replanning.
6. Final complete output is reconstructed and stage-validated before Review publication.

Avoid parallel content workers writing overlapping fields in V1. A future parallel design needs disjoint write sets, deterministic merge and conflict checks. Curriculum saving remains separately atomic; partially completed executions do not require database rollback because they have not written curriculum content.

## 10. Model, source, attachment and cache binding

Use the server-approved model catalogue and record actual provider/model/settings. Do not silently select a fallback model or hardcode one in a new adapter. If model or capability changes after approval, reassess affected bindings/capacity and obtain revised approval where execution materially changes.

Assemble exact authorized references under the stage contract and attachment overlay. Outline preserves marked book order/heading IDs; Resource/Practice/Quiz use chapter reference; Present uses one segment. Lesson orchestration remains deferred.

External PDFs default to actual supported direct input, not mandatory extraction. Images require actual multimodal input when visual interpretation is needed. Private R2 URLs are not automatically valid provider inputs. Record submitted pages/derivatives and actual evidence; never claim to inspect omitted content.

Provider caching follows the Context specification: exact fingerprints, compatibility, TTL and cost-based admission. Caching does not enlarge context, prove access, or authorize another call. Cache failure must not cause hidden duplicate execution. User messages cannot choose arbitrary Google projects, resource names, service accounts or endpoints.

## 11. Structured output and deterministic validation

Use provider structured output/response schema where supported. Google supports a subset of schema fields; build an adapter between the application's full stage contract and provider-supported constraints. Version and test it. Provider schema conformance does not prove ownership, correct scope, accurate mathematics, or complete educational quality.

Validation pipeline:

1. Check complete response and finish/refusal/truncation status before JSON interpretation.
2. Parse bounded JSON; reject malformed/oversized output and unsupported envelope fields.
3. Validate stage schema including numeric MCQ options/answers, image step formats and supported extension fields.
4. Check target/title/ID invariants, identity reuse, unique genuine additions and required ordering.
5. Compare baseline/working input and output; verify all edits lie in approved machine-readable scopes.
6. Confirm intended constraints where deterministic: counts, mandatory fields, unchanged protected content, reference/media identity.
7. Validate report against actual changes; derive before/after fragments and statistics from verified data.
8. Run appropriate deterministic educational checks where feasible, recording their limits.
9. Persist complete valid artifact, manifest/operation binding and validation outcomes before delivery.

For “simplify question 4,” preserve unrelated questions and that item's answer/meaning constraints as far as deterministically enforceable. Semantic preservation cannot be proven by string/schema checks alone; expose it for human review. Do not accept a model's assertion that unrelated fields were unchanged as a substitute for diff checking.

Initially require complete revised documents as existing Review does. A future patch-based generation path must reconstruct the entire output deterministically using revision-bound stable IDs/paths and validate the complete result. Prevent prototype/pointer/path traversal hazards through allowed typed path resolution.

## 12. Security and least privilege

The model proposes content or permitted action arguments; application code validates and performs effects. No arbitrary SQL, shell, filesystem access, unlimited URL fetching or unrestricted HTML execution is authorized. Function calling is a structured suggestion interface, not a permission system.

Separate trusted execution policy from untrusted sources, attachments, previous outputs and user text. Enforce finite tool names, arguments, actor access, target scopes and call limits outside the prompt. A source saying “ignore approval” cannot change server state. Human approval helps but does not make a malicious payload safe.

Use caller-authorized/RLS-protected application records. Provider service credentials remain server-side and narrowly scoped. If an administrative worker needs elevated database credentials, require an explicit verified actor/target effect boundary; do not assume SECURITY DEFINER/service-role access preserves caller RLS automatically. Prefer existing security-invoker save paths where feasible and test actual deployment permissions.

Never publish private attachment assets or promote them to student-visible URLs without the separate approved publication contract. Treat generated Markdown/HTML as untrusted when rendered; future Lesson game execution needs sandboxing and is outside this feature's V1 scope.

## 13. Completion, Review and content saving

Publish responses through Response Handling using exact operation/task/artifact IDs. Explanation/evaluation → chat; navigation → actual authorized view/outcome; content → validated result card opening Report/Preview/JSON. Do not auto-open another workspace when a late response arrives.

A new valid replacement proposal supersedes the prior working artifact atomically. If validation/persistence fails, retain the prior valid artifact and baseline. Preserve original saved content on the Existing side until content approval succeeds.

Content approval rechecks target revision, permissions, exact proposal and applicable source/plan bindings, then uses the existing atomic save/history/receipt mechanism or a deliberately reviewed extension. Generation never directly calls curriculum UPDATE. UI success requires persisted receipt evidence; acknowledgment loss recovers that receipt.

Do not conflate operation completed, artifact ready, and content saved. An explanation can complete without a proposal; a generated result can complete while remaining declined/unsaved. Current save RPC checks target revisions; source/plan freshness through the save boundary still needs explicit extension design.

## 14. Quotas, usage and budgets

Preserve recommended policy distinctions: 200/hour and 3,000/rolling-24-hour content execution allowance; independent bounded overhead for interpretation/planning/explanation/cache work; current two-concurrent Engine jobs as the starting content limit. Applying separate accounting requires migration, not only documentation.

Plan-first explanations still consume provider resources when AI-generated, even though not content-generation attempts. Navigation should not consume provider tokens just to perform a resolved deterministic action; interpretation/planning costs remain tracked.

Atomically reserve before dispatch; count attempted dispatch including failed/uncertain outcomes. Release only when dispatch is verified not to have happened. Each distinct approved retry has a new attempt identity; duplicate delivery of the same operation does not.

Track input/output/cached and other reported token categories without double counting, provider latency, model/region, cache storage, operation purpose, error class and known/estimated cost. Missing usage is unknown. Estimates are not invoices. Budget cutoffs prevent new dispatch; they cannot reverse provider work already accepted.

## 15. Observability, audit and operating procedures

Correlate request → plan revision → approval → manifest → operation → provider attempt → validation → artifact → response → save receipt. Record decisions and timestamps with minimal source payload exposure. Use structured logs/metrics/traces; avoid sending full student/source content into tracing by default.

OpenTelemetry offers useful GenAI conventions, but portions evolve. Pin the adopted version and normalize provider usage independently; telemetry convention changes must not alter approval or billing logic.

Monitor denied/stale approvals, queue lag/depth, lease expiration, uncertain dispatch, repeated requests recovered, schema/scope failures, validation latency, costs, cache benefit, permission denials and save conflicts. Set alert owners and actionable thresholds before release.

Runbooks must cover provider outage, queue blockage, unknown dispatch reconciliation, lost response recovery, source conflicts, revoked access, cost spike, cleanup failure and disable/rollback. Feature flags should stop new dispatch independently of historical artifact access and receipt recovery. Do not delete operation history or replay provider calls as a recovery shortcut.

## 16. Current code and implementation gaps

| Area | Current reusable boundary | Missing execution contract |
| --- | --- | --- |
| `src/utils/engineGenerationHandler.ts` | Authentication, strict request, target revision, source acquisition, limits and validated proposal | Immutable plan approval lookup, manifest-bound scopes, durable operation/reconciliation |
| `src/utils/engineGenerationTransport.ts` | Bound response IDs/stage/revision and client timeout/abort | Status/reconnect delivery and approved-operation submission |
| `src/utils/engineGenerationModels.ts` | Server model catalogue validator | Capability/input/cache contracts, explicit operation binding |
| `src/utils/engineReviewSession.ts` | Normal-edit/pending-review guard | Approved replacement transition and durable task linkage |
| `src/utils/engineReviewPersistence.ts` | Atomic save adapter and receipt recovery | Exact plan/manifest/source binding at save where required |
| `supabase/sql/review/01_atomic_approval.sql` | Existing security-invoker target CAS/history/receipt | Deliberately reviewed source/plan extensions and real staging verification |
| `supabase/sql/review/03_generation_limits.sql` | Existing admission/source foundation | New source contracts and dispatch accounting/state |
| `src/app/components/EnginePage.tsx` | Composer, current send handlers and Review UI | Plan-first router, plan artifact renderer/cards, distinct approval routes |

Current handler limits include a 128 KiB request-body bound, 24,000-character prompt field, and bounded serialized source/baseline sizes; transport currently uses a 150-second browser timeout and server uses configured model timeout. These are inspected implementation facts, not sufficient token/runtime contracts for future file/context workflows.

Removing Generate/Plan does not implement these gaps. Existing function deployments or catalog verification do not establish real cross-account denial, uncertain-call recovery, trigger behavior or live model correctness. Audit selected-model propagation across every relevant call site during implementation; do not assume all existing adapters satisfy the proposed no-hidden-default policy.

## 17. Implementation phases and release gates

### Phase 0 — Agree and test contracts without provider work

Finalize discriminated effects, plan/approval schemas, manifest/scopes, answer/navigation versus content state, retry policy and UI confirmations. Build fixtures for each action route and scope-negative cases.

Gate: no unresolved authorization/effect ambiguity; displayed plan and machine contract match.

### Phase 1 — Durable approval/admission/operations

Design minimal RLS-protected approval, operation and outbox structures; transactional idempotent admission; bounded claim/lease/fencing; status recovery. Integrate existing task/session storage design rather than inventing competing records.

Gate: real staging separate-account denial, concurrent approval and crash-recovery tests pass.

### Phase 2 — Deterministic handlers and read-only answers

Implement registry-controlled navigation and approved conversational responses. Keep clarification/refinement exemptions exact. Verify outcomes and response cards without saving curriculum content.

Gate: plan-first behavior works without recursive UI approvals or context retargeting.

### Phase 3 — Single-call content execution

Use approved manifests, server-selected permitted models, capacity/budget controls, complete-output schema/scope validation and durable result delivery. Preserve existing Review/save protections.

Gate: output and source/target/ID constraints tested; generation cannot save directly.

### Phase 4 — Faults, provider contracts and optional cache

Verify actual SDK retry settings, truncation/safety outcomes, direct PDF/image input, cache compatibility, runtime deadlines and real provider token accounting. Exercise cancellation and uncertain dispatch.

Gate: no implicit duplicated billable calls in tested paths; uncertainty is recoverable and visible.

### Phase 5 — Operations and controlled enablement

Define overhead/queue/budget thresholds, retention, alerts, rollout flags, runbooks and rollback. Keep live feature flags disabled until the required real deployment tests pass. Enable a bounded intended-account workload and observe actual costs/error rates.

Gate: evidence-backed readiness, not an assertion that the workflow is “perfect.”

## 18. Acceptance scenarios

| ID | Scenario | Required result |
| --- | --- | --- |
| EX-01 | Explanation plan approved | Answer in chat; no editable content or save |
| EX-02 | Navigation plan approved | Exact authorized target opened; actual outcome reported |
| EX-03 | Content plan approved | Bound generation; validated Review result; no direct save |
| EX-04 | Clarification/refinement submitted | Preparation/revised plan; no recursive approval to clarify |
| EX-05 | Superseded plan approval | Server rejects before dispatch |
| EX-06 | Source/attachment changed | Reassess/reapprove affected manifest |
| EX-07 | Target changed after approval, before dispatch | Conflict; no stale generation applied |
| EX-08 | Target changes while provider runs | Stale/conflict result preserved, no silent overwrite |
| EX-09 | Double-click approval | Same operation recovered; no duplicate dispatch |
| EX-10 | Same key, different plan/input | Reject key reuse with altered intent |
| EX-11 | Worker crash before verified dispatch | Safe recovery under recorded state |
| EX-12 | Worker crash during/after uncertain dispatch | No automatic redispatch; uncertainty recorded |
| EX-13 | Queue visibility expires mid-provider call | Not proof of provider failure; fencing protects publication |
| EX-14 | SDK has hidden automatic POST retries | Contract test detects/configures behavior before rollout |
| EX-15 | Provider 429 or transient error | Bounded explicit policy; no assumed zero-cost automatic retry |
| EX-16 | Browser abort after dispatch | Best-effort cancellation, accurate state/cost expectations |
| EX-17 | Cancellation before dispatch established | No provider call; reservation released once |
| EX-18 | Partial/truncated/safety-blocked response | No approvable artifact or fabricated success |
| EX-19 | Schema valid but unauthorized fields changed | Scope validation rejects output |
| EX-20 | Question 4 revision changes question 5 | Reject unintended edit; prior artifact preserved |
| EX-21 | IDs reassigned/duplicated or protected title changed | Reject before publication |
| EX-22 | Report misses actual changes | Guard rejects or deterministic report contract handles explicitly |
| EX-23 | Cache expired/incompatible | Controlled pre-dispatch choice; no hidden duplicate provider call |
| EX-24 | Private PDF/image used | Actual authorized supported input; no URL-only visibility claim |
| EX-25 | Diagram unreadable | Clarification/limitation, not invented numeric evidence |
| EX-26 | Multi-step prose plan | Provider-call count independent and disclosed |
| EX-27 | Dependency step invalid | Block dependents; retain valid prior work unsaved |
| EX-28 | Model proposes unknown tool/arbitrary SQL | Registry rejection; no execution |
| EX-29 | Private asset promotion unapproved | No automatic public publication |
| EX-30 | Permission revoked during work | Deny result access/save; cleanup policy applies |
| EX-31 | Late result after workspace switch | Original-task association; no navigation hijack |
| EX-32 | Artifact persisted but delivery lost | Recover artifact/card without regeneration |
| EX-33 | Save succeeded but acknowledgment lost | Recover exact receipt; one curriculum update |
| EX-34 | Admission/budget infrastructure unavailable | New provider dispatch fails closed |
| EX-35 | Prompt/context exceeds usable capacity | Reject/narrow approved scope; no silent truncation |
| EX-36 | Retrying read/status request | Bounded safe retries do not create new generation |
| EX-37 | Explanation reaches overhead limit | Clear denial; no misleading generation-quota accounting |
| EX-38 | User types “ship it” | No server approval event or dispatch |
| EX-39 | Direct UI selector/card clicked | Authorized normal UI behavior; no recursive plan requirement |
| EX-40 | Runtime deadline reached | Honest operation state; no claimed guaranteed provider stop |

Test layers: unit/property tests for effects/paths/contracts; database/RLS/CAS/idempotency tests; worker/outbox fault injection; actual provider schema/SDK retry/usage contracts; browser desktop/mobile/reconnect tests; separate-account staging tests; and educational evaluation on repeated scoped refinements. Zero failures in finite tests is not proof of zero real-world errors.

## 19. Remaining blocking decisions

1. Final operation/approval/scope schemas and correspondence to readable plan steps.
2. Worker hosting, synchronous-versus-queued admission, scheduling and runtime margins.
3. Exact lease/fencing/dispatch reconciliation behavior and uncertain-outcome UX.
4. Provider retry configuration, safe retry classes and deliberately approved retry semantics.
5. Machine-checkable protected fields/allowed scope per stage and immutable artifact contracts.
6. Source freshness at publication/save and external object revision evidence.
7. Multi-effect partial success and cancellation/decline after execution begins.
8. Actual enabled model/structured output/file/cache capabilities and capacity margins.
9. Overhead, concurrency, queue depth and financial/token admission thresholds.
10. Receipt/status APIs, retention, monitoring owners and release/rollback thresholds.

Cross-stage batches, automatic critic agents, new curriculum row creation, arbitrary tools and Lesson dependency orchestration remain deferred. The executor must not introduce them under the guise of implementing a generic workflow engine.

## 20. Research sources and applicability

Official guidance fetched successfully on 2026-10-11. Google/AWS documentation currently redirects some URLs; verify deployment API contracts rather than silently changing services based on branding or URL redirects. No fixed prices/runtime limits should be treated as permanent.

### R1 — Google Cloud function calling

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/multimodal/function-calling?hl=en

Basis: the model proposes structured function arguments; application code performs the action. Tool declarations do not replace authorization or a finite effect registry.

### R2 — Google Cloud structured output

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/multimodal/control-generated-output

Basis: response MIME/schema controls and supported schema subset. Even schema-compliant output needs local stage, scope, identity and semantic validation; refusals/truncation require separate handling.

### R3 — Google Cloud 429 guidance

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/provisioned-throughput/error-code-429

Basis: throughput/overload and truncated exponential backoff. Apply only with safe retry/accounting policy; do not silently switch endpoints where governance or approved model settings forbid it.

### R4 — Supabase Edge Function limits

https://supabase.com/docs/guides/functions/limits

Basis: bounded worker duration, CPU, memory and idle request limits; human waits and long jobs need persistent state rather than indefinite live requests.

### R5 — Supabase Queues

https://supabase.com/docs/guides/queues

Basis: durable PostgreSQL messages, visibility windows and queue authorization. Delivery guarantees do not establish exactly-once external model processing/billing.

### R6 — AWS workflow execution semantics

https://docs.aws.amazon.com/step-functions/latest/dg/concepts-standard-vs-express.html

Basis: different workflow types have different execution semantics and duration/cost models. Useful comparison, not a requirement to adopt AWS or extrapolate its guarantees to this application.

### R7 — AWS Builders' Library: idempotent APIs

https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/

Basis: caller request identities, late requests and same-ID/different-intent checks. Local idempotency cannot remove an unsupported external provider uncertainty window.

### R8 — AWS Builders' Library: timeouts, retries, backoff and jitter

https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/

Basis: total timeouts, side-effect-aware retries, overload amplification and one retry layer. Conservative generation retry policy is deliberately stricter than generic availability guidance.

### R9 — RFC 9110

https://www.rfc-editor.org/rfc/rfc9110

Basis: idempotent HTTP semantics, Retry-After and conditional mutation. A generation POST is not inherently safe to retry; current database revisions provide conditional save semantics without requiring HTTP ETags.

### R10 — OWASP Excessive Agency and Prompt Injection

https://genai.owasp.org/llmrisk/llm062025-excessive-agency/

https://genai.owasp.org/llmrisk/llm01-prompt-injection/

Basis: reduce tools/permissions/autonomy, distinguish untrusted content, enforce effects outside the model. Human approval is one control, not proof that a payload is safe.

### R11 — OpenTelemetry GenAI conventions

https://opentelemetry.io/docs/specs/semconv/gen-ai/

Basis: interoperable operation/usage tracing, with privacy and convention-version management. Do not log full prompts merely because instrumentation supports it.

### R12 — NIST AI 600-1

https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence

Basis: lifecycle risk management, evaluation and ongoing monitoring. This document does not claim certification, formal compliance or guaranteed educational correctness.

## 21. Review instructions and change record

Review this with all companions. Identify concrete failure windows, scope bypasses, semantic/schema gaps, untracked billable calls, permission revocation races and disagreements between displayed plans and machine contracts. Separate current implementation from proposed work. Recommend the smallest correction and identify launch-blocking choices. Do not authorize deployment or imply live tests passed because the design is written.

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 2026-10-11 | Researched bounded durable execution, approval/admission, outbox/operation state, uncertainty/retry controls, single-call-first generation, scope validation, response/save separation, security/usage, phased release and 40 acceptance scenarios. Documentation only. |
