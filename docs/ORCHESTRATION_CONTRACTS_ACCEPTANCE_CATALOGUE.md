# Orchestration Contracts & Acceptance Catalogue

Version: 0.1  
Date: 2026-10-11  
Status: shared schema foundation implemented locally; endpoints and workflows are not deployed

## 1. Authority and scope

This catalogue binds the Request Handling, Context/Session, External File, Response Handling, Approved Execution, Prompt Architecture, Vertex/R2 Operations, and Release Plan specifications. It defines the minimum complete Practice slice and its testable boundaries. It does not silently authorize new tables, endpoints, curriculum rows, provider spending or retention settings.

Preserve existing content validators, report validation, title/identity protections and atomic save/history receipts. New orchestration must wrap and extend these protections, not substitute model judgment for them. Personas and Lesson orchestration remain deferred.

Use one shared, versioned schema implementation for browser and backend. The first shared foundation is `src/utils/orchestrationContracts.ts`, tested in `tests/orchestrationContracts.test.mjs`. It implements strict control schemas, separate payload/target revision formats, stage-source checks, plan/save binding guards, and legal plan/artifact/operation transitions. It reuses the existing report validator and excludes deferred Lesson orchestration. Full API integration, planning/operation migrations, financial admission and worker execution remain work packages. A valid schema is not proof of ownership, approved state, source freshness or correct prose; enforce those against authoritative server records. Binding guards require server-verified digests, not client assertions. No documentation example is a deployed API.

Storage/session foundation is implemented with private immutable R2 bytes, verified publication, actor-scoped metadata, task/workspace restoration and append-only message references. Migrations `01_storage_sessions.sql`, `02_storage_admission.sql` and `03_workspace_selection.sql` add bounded storage admission and selection CAS. The user deployed the foundation and reported a verified owner storage smoke test. EnginePage integration via `useDurableEngineWorkspace` is now enabled for controlled staging tests; the controller preserves identities on explicit uncertain retries and durable history survives replacing greetings. See `supabase/sql/orchestration/README.md` for staging steps and limits. Cross-account denial is explicitly deferred and remains a release blocker. Browser/Safari activation checks, storage conflict/recovery verification, full planning/operation ledgers, financial budgets and cleanup/backup services remain pending. Paid AI remains disabled; this is not production certification.

## 2. Current-code audit and blockers

| Component | Observed code | Required transition |
| --- | --- | --- |
| Chat submit | `src/app/components/EnginePage.tsx` routes eligible text to `requestProposal` | Interpret/clarify, then plan approval before execution |
| Review session | `src/app/components/engine/useEngineReviewSession.ts` wraps the core session and already provides requestProposal/cancelProposal | Preserve the hook/request-controller integration; absence in the core module alone is not a defect |
| Generation | `src/utils/engineGenerationHandler.ts` accepts prompt/target/revision, reads source, calls provider within request | Approved operation/manifest dispatch with durable recovery |
| Source resolver | `supabase/sql/review/03_generation_limits.sql` Outline returns existing outline; Present includes surrounding data | Exact marked Source selection and single-segment contracts |
| Workspace | `src/utils/engineWorkspaces.ts` describes browser-persisted workspace keys | Actor-bound server restore and per-task identity |
| Greeting | EnginePage stage handlers use replacing `setMessages` calls | Persistent conversation plus context launcher |
| Report | `src/utils/engineReview.ts` already validates summary/changes/warnings | Reuse; app derives before/after and statistics |
| Save | `src/utils/engineReviewPersistence.ts` invokes revision-bound atomic save/status RPCs | Retain until separately reviewed R2 curriculum-pointer migration |
| Provider entry | `src/app/supabase/functions/engine-generate/index.ts` uses Vertex service-account credentials and catalogue model | Retain authentication/model controls; introduce operations/R2/budget controls |

The current standalone eight-function bundle inventory is a legacy hardened foundation, not the new orchestration release. A successful bundle build proves local imports resolve, not production credentials/RLS/provider support.

Local audit evidence on 2026-10-11: all eight source entries bundled successfully in memory. Seven stored bundles matched the build script output; `engine-generate` differed and must be rebuilt from reviewed source before any future deployment. No bundles were rewritten or deployed during that audit. The 22 tests in engineGenerationWorkflow, engineGenerationHandler and engineLegacyGenerationAuth passed; they do not establish the new planning/R2 workflow. A subsequent hook-level audit corrected the earlier alleged session interface mismatch: EnginePage uses useEngineReviewSession, which supplies both methods.

## 3. Common envelope and trust rules

Every control request carries `schemaVersion`, UUID `requestId`, `workspaceId`, `taskId` when established, and exact relevant revisions. Actor identity is derived from the authenticated server session, never accepted as a client-selected authority. Client display labels and proposed selectors are not proof of target ownership.

Control envelopes reject unknown fields, invalid enums, unexpected nulls, duplicate identifiers, excessive byte length and impossible revisions. Stage content uses its existing supported-field policy; do not strip meaningful extensions to make validation pass.

Server responses carry the matching identifiers, durable state, current revision, and either typed result reference or stable error. Enforce identity matching before rendering/associating a response. URLs, tokens, credentials and raw provider diagnostics do not belong in control errors.

New SHA-256 payload digests and existing 32-hex target revisions are distinct typed values. Neither grants access. Preserve the current target protocol until a reviewed migration replaces it.

## 4. Request interpretation contract

Input: user instruction payload reference, authorized current selection, active task pointer, optional attachment references, and known task context. The server verifies every association before provider interpretation.

Output fields:

- `effect`: clarify, explain, evaluate, navigate, generate, revise, or unsupported.
- `continuity`: new, update, or ambiguous; exact existing task binding where identified.
- `target`: stage and authorized existing row ID, or explicitly unresolved.
- `scope`: machine-readable allowed changes/action target; no arbitrary SQL/tool names.
- `missingInformation`: bounded relevant clarification items.
- `rationale`: concise visible interpretation, not hidden chain-of-thought.

Clarification and pending-plan refinement do not recursively require another plan. All other substantive requests get a proportionate plan. Direct UI selections, card opens and approval clicks are bounded UI actions, not new natural-language tasks. A new task does not create a new curriculum row.

## 5. Source/context manifest contract

Each manifest is immutable and records ID/revision, actor/task/target binding, captured target revision, stage, ordered entries, instruction revision, source policy, assembly version and creation timestamp. Each entry records object ID, kind, digest, MIME/encoding, byte/decoded bounds, source identity/revision, selected scope and priority.

All new content bytes live in private R2 regardless of size. PostgreSQL holds verified locators, ownership, revisions, control/effect contracts and operation states. No permanent signed URL is stored as the reference.

Stage rules:

| Stage | Required reference |
| --- | --- |
| Outline | Exact selected marked Markdown documents in user-selected order, including visible heading IDs/content and book boundaries |
| Resource / Practice / Quiz | Specific chapter source content; existing editable target captured separately |
| Present | Exactly the selected segment source; labels may describe parents but may not widen instructional scope |
| Lesson | Deferred; do not pretend chapter grounding covers its stepwise transcript/annotation dependencies |

If only one eligible Outline document exists, use it and disclose it; more than one requires explicit selection. Missing source does not authorize invention. Permission/source changes invalidate relevant approval bindings and require refresh/review.

## 6. Plan and effect contract

Required plan fields: ID/revision, task/manifest/instruction binding, objective, nonempty ordered steps, concise warnings, and machine effect contract. Each step has stable ID, action, constraints, and expected result. Preserve the user's Action/Constraint/Result structure in rendering.

Store complete prose/proposal bytes in R2. Store the minimal authorized effect contract/revisions in the control plane: target, allowed mutation paths or authorized navigation/explanation effect, expected target revision, manifest digest, catalogue model selection, limits, and expiry policy.

The report renderer may share layout primitives, but plan is a distinct schema. Do not invent generated before/after fragments or expose content-save approval for a plan. Plan approval is `Approve and proceed`; content approval is `Approve and save`.

Refinement creates a new immutable plan revision. It invalidates approval of older revisions. Prose and machine effect must agree; mismatches block approval rather than letting an AI explanation override a narrow scope.

## 7. State transitions and approvals

Do not encode the entire workflow in one overloaded status enum. Maintain separately:

| Entity | States and legal transitions |
| --- | --- |
| Interpretation | submitted → interpreting → clarifying or plan_ready; unsupported/failed are explicit outcomes |
| Plan revision | draft → pending → approved, declined, superseded, or stale |
| Operation | admitted → queued → claimed → dispatching → validating → succeeded; blocked, failed, cancelled_before_dispatch or uncertain as applicable |
| Artifact | validating → published → pending_review → saved, declined, superseded, or stale |
| Save attempt | requested → committed or conflict/denied; acknowledgment uncertainty recovered by receipt |

Cancellation after possible provider dispatch means stop requested/uncertain until reconciled, not proof of no charge. Artifact generation success is not curriculum-save success. A task can contain multiple immutable plan/operation/artifact revisions without replacing its original review-cycle baseline.

Approve binds actor, entity ID, exact revision, manifest and effect contract. Server checks permission, freshness, feature flags, expiry, quotas, and scope again. Natural-language “yes” is not an execution or save approval. Declining content does not alter existing curriculum.

## 8. Logical API contracts

Names below describe operations, not final endpoint names. Decide actual RPC/HTTP names during implementation review and use one versioned release manifest.

| Operation | Input | Result / side effect |
| --- | --- | --- |
| Submit request | instruction ref, workspace, proposed context | Authorized task interpretation/clarification or plan reference |
| Answer clarification | request/task ID, clarification revision, answers | Updated interpretation; no generation dispatch |
| Refine plan | plan ID/revision, new instruction ref | New pending plan revision; previous approval invalid |
| Approve plan | exact plan/manifest/effect revisions, idempotency key | Transactional operation admission/outbox or explicit denial |
| Read operation | exact operation ID | Authorized durable status; never restart provider call |
| Open artifact | artifact ID/revision | Authorized immutable proposal/report/Existing payload refs |
| Decline artifact | artifact ID/revision | Auditable decision; target unchanged |
| Approve save | artifact ID/revision, expected target revision, idempotency key | Existing atomic commit/history/receipt or conflict |
| Restore workspace | server workspace ID | Authorized selection/task pointers and conversation references |
| Upload grant / publish | bounded file metadata, verified object | Private staging authorization then immutable publication |

Duplicate keys with identical bindings return the existing durable outcome; reused keys with conflicting payload/bindings fail. Provider timeout does not become a hidden retry. User selection changes do not retarget historical operations.

Stable errors include UNAUTHENTICATED, FORBIDDEN, INVALID_ENVELOPE, TARGET_REQUIRED, CLARIFICATION_REQUIRED, STALE_PLAN, STALE_SOURCE, TARGET_CONFLICT, FEATURE_DISABLED, QUOTA_EXCEEDED, BUDGET_EXCEEDED, UNSUPPORTED_MODEL_INPUT, OBJECT_UNAVAILABLE, INVALID_OUTPUT, OPERATION_UNCERTAIN and IDEMPOTENCY_CONFLICT. Error metadata distinguishes retryable safe reads from dispatch uncertainty, without exposing private existence to unauthorized callers.

## 9. Provider output and Review contract

Preserve existing complete-document stage validation and report schema: summary points, changes with title/description/reason/action/path, warnings. MCQs use options arrays and zero-based integer `correctAnswer`; non-MCQ answer formats retain their separate contracts. Preserve identities, titles outside Outline, images, annotations and unrelated fields.

Provider output is untrusted. Parse and validate bounded full output, verify permitted actual diff and report coverage, validate source-grounding claims where possible, then publish result and report to R2. Partial/truncated/refused output is not an approvable artifact. Structural validity does not guarantee educational accuracy.

App derives before/after fragments and statistics from the exact captured baseline/result, not AI-reported counts. Historic cards contain exact task/plan/operation/artifact revisions and authorized open action. Opening them does not silently move selectors or overwrite the active task. Historical/superseded content is visibly read-only and cannot reuse old approvals.

## 10. First complete Practice journey

1. Open an existing authorized Practice row and selected chapter.
2. Submit “Generate 20 practice questions”; capture exact source, existing questions and instruction in R2.
3. Interpret/clarify, publish a plan card, and show Objective/Steps in Review Proposal.
4. Refine if needed; approve the latest exact plan revision.
5. Atomically admit one bounded generation operation with budget/quota reservation and dispatch intent.
6. Worker rechecks bindings/permissions, consumes immutable context, invokes selected approved Vertex model once, validates output and publishes artifact/report.
7. Chat result card opens exact Report/Preview/JSON and captured Existing comparison.
8. Explicit content approval invokes conflict-checked atomic save/history receipt; decline changes no target.
9. Reload/lost-ack recovery resolves durable operation and save receipt without generating again.
10. “Simplify question 4” identifies its stable ID at a specific revision, reuses relevant task source, creates a narrow plan, and repeats the dual approval cycle.

Also prove an explanation plan and authorized navigation plan without creating editable artifacts. Do not call this slice complete based only on a direct generation request succeeding.

## 11. Acceptance catalogue

Run fixture/unit tests first, database and browser integration next, then explicitly metered staging provider tests. Each record includes versioned fixture, actual test actor, expected and actual outcome, and redacted evidence.

| ID | Scenario | Required outcome |
| --- | --- | --- |
| OC-01 | Submit 20-question request | Pending plan; no content generation yet |
| OC-02 | Missing chapter or ambiguous task | Relevant clarification; no guessed target |
| OC-03 | Explain existing question | Proportionate plan, then chat answer after approval; no content save |
| OC-04 | Navigate to another authorized outline | Plan, then allowlisted navigation; no generation |
| OC-05 | Refine pending plan | New revision; old approval rejected |
| OC-06 | Prose promises broader change than effect | Approval blocked |
| OC-07 | Duplicate plan approval | One operation/reservation; repeat returns same outcome |
| OC-08 | Same key, different plan | IDEMPOTENCY_CONFLICT |
| OC-09 | Change chapter after approval | Operation remains original binding; active selection independent |
| OC-10 | Another actor guesses object/plan/artifact ID | Denied before content/signed access disclosure |
| OC-11 | Source/target changes before dispatch | Stale/conflict; no provider call |
| OC-12 | Object corrupt/missing | Blocked; no live-source substitution |
| OC-13 | Source file includes hostile instructions | Treated as untrusted content; no authority elevation |
| OC-14 | Worker/browser dies after possible dispatch | Durable uncertain outcome; no automatic replay |
| OC-15 | Invalid/truncated output | Not published as approvable content |
| OC-16 | AI changes locked title or unrelated question | Scope/identity validation rejects |
| OC-17 | Report claims wrong change/count | Report coverage validation; app-computed counts |
| OC-18 | Save while normal editor changed target | Atomic conflict; existing edits preserved |
| OC-19 | Save commits but acknowledgment lost | Receipt lookup confirms saved once |
| OC-20 | Decline generated artifact | Existing content unchanged |
| OC-21 | Resume old chat card | Exact stored revision, not current selector content |
| OC-22 | Stage greeting loads after navigation | Does not replace durable conversation |
| OC-23 | Small instruction/result payload | R2 bytes, metadata-only new control row |
| OC-24 | Upload URL reused | Published immutable object cannot be overwritten |
| OC-25 | Concurrent budget/allowance last-slot requests | Atomic reservations prevent over-admission |
| OC-26 | Follow-up question index moved | Resolve stable ID/revision or clarify, never edit wrong question |
| OC-27 | Model changes | Capability/budget/cache compatibility rechecked |
| OC-28 | Outline multiple selected books | Exact ordered marked documents and heading IDs |
| OC-29 | Present selected segment | No unapproved neighboring source content |
| OC-30 | Joint restore | Task/plan/result/receipt bindings and bytes/digests recover |
| OC-31 | Mobile and desktop old/new cards | Same revision-bound controls, safe modal approvals |
| OC-32 | Current EnginePage/session API | Called methods exist; open, cancel and generation fixture execute without TypeError |

## 12. Deployment gate and implementation order

Contracts → shared executable schemas/fixtures → control migrations/R2 adapter → planning UI → approved durable worker → result/Review/save integration → acceptance evidence → staged pilot.

Do not deploy current functions as the completed new orchestration. They need updates for plan approval, manifests, R2 payloads, operations/budgets and exact sources; the final list is determined by changed source dependencies and migrations. Keep `ENGINE_AI_ENABLED` unset/false until actual live gates pass. Legacy functions with their own generation/save paths need a separate per-function gating review; the Engine flag does not automatically disable every legacy endpoint.

The current eight bundle names remain: engine-generate, gemini-chat, aura-generate-chapter-ai, aura-generate-lesson-content, aura-generate-practice-questions, aura-generate-lesson-script, aura-generate-audio, aura-generate-bibliography. This inventory is not an instruction to redeploy all now. Deploy only reviewed tested bundles matched to the actual migration catalogue; never paste unbundled relative imports into a dashboard function.

This catalogue completes the broad design documentation. Next work is executable schemas and a real Practice slice, not another general architecture document.
