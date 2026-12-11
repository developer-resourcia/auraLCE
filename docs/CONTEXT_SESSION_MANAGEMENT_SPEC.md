# Context & Session Management

Version: 0.3 — detailed design draft
Date: 2026-10-11  
Product: Forge Furnace / Content Engine  
Provider direction: Google Cloud Vertex AI with supported Gemini models  
Status: documentation only; architecture and operational defaults require implementation review

## 1. Purpose, authority, and scope

This specification defines Feature 2: Context & Session Management. It is the memory and recovery layer used by Feature 1: Request Handling. Read it with `docs/REQUEST_HANDLING_SPEC.md`, version 0.2, particularly its stage reference contracts, approval boundaries, execution policy, and usage accounting.

The objective is to make repeated educational-content revisions reliable: the system remembers the correct task, retrieves the correct source, preserves original and proposed content separately, and never treats cached information as authorization. Provider caching is a performance/cost optimization, not durable task memory.

Attachment interpretation and reuse are defined in `docs/EXTERNAL_FILE_HANDLING_SPEC.md`. Include exact attachment/derivative versions, confirmed roles, source priority, and scoped associations in context manifests. Explicit attachment overlays can change reference priority within an approved scope without changing stored source records; upload alone cannot do so.

`docs/RESPONSE_HANDLING_SPEC.md` defines revision-bound chat cards and shared Review Proposal/Report rendering. Response delivery must use exact task/artifact bindings; card opening is not approval or permission to retarget a task.

The revised plan-first policy includes substantive conversation/navigation requests and follow-ups, not only content mutation. Bind these smaller plans to their authorized request context and operation without inventing a curriculum-edit task or changing content-session types. Clarification/refinement and direct UI controls remain exempt from recursive planning. Approved conversational/navigation results do not advance curriculum baselines or generate saveable artifacts.

Labels used throughout:

- **AGREED:** established in the product discussion.
- **RECOMMENDED:** a design or implementation recommendation, not a claim about the deployed app.
- **OPEN:** a product or operational choice required before implementation or release.
- **MUST / MUST NOT:** binding within the proposed contract once adopted.
- **SHOULD:** recommended, with deviations documented and tested.

This document does not create tables, deploy functions, enable AI, alter quotas, or introduce provider caches. Example IDs, schemas, endpoint concepts, budgets, and timing values are illustrative unless explicitly identified as current behavior. “Production-grade” means demonstrable controls and operational evidence, not a guarantee of perfection or certification.

### 1.1 Included work

Outline, Resource, Practice, Quiz, and Present task context; task identity and isolation; source snapshots; original/working content; instruction history; approval bindings; selection changes; recovery; authorization; optional Vertex caching; cost telemetry; retention; staged implementation and tests.

Lesson orchestration remains deferred. Its transcripts, annotation content, checkpoints, and embed dependencies need a separate artifact contract. Existing Lesson tools need not be removed, but this feature must not advertise support that has not been designed and tested.

Personas remain a later discussion. Reserve versioned policy/persona dependencies in the design without inventing or modifying persona behavior now.

## 2. Plain-language model

**AGREED:** Context belongs to a task within a workspace, not to one undifferentiated workspace history.

```text
Actor
  Workspace 1
    Task A: English / Chapter A / Practice
      selected references, baseline, instructions, plans, proposals
    Task B: English / Chapter B / Practice
      its own references, baseline, instructions, plans, proposals
    Task C: English / Chapter B / Resource
      its own references, baseline, instructions, plans, proposals
  Workspace 2
    Task D: Science / selected books / Outline
      its own references, baseline, instructions, plans, proposals
```

The workspace remembers which task is active for a selection. Each task has its own memory. Changing chapters or stages changes the active context; it does not delete or silently retarget another task. Returning to an earlier selection can resume its task after access and freshness checks.

**AGREED:** Stored task items have IDs and revisions. An application context ID locates authorized data; it does not magically let the model read a database or reduce provider token costs.

## 3. Terminology and identity hierarchy

| Concept | Meaning | Stability rule |
| --- | --- | --- |
| Actor | Authenticated account performing an operation | Derived from trusted authentication, never accepted from the model |
| Workspace | Browser-like tab and selection/UI state | Navigation container; not an authorization boundary by itself |
| Task | One scoped job, including follow-up refinements | Own immutable target binding; new target means another task |
| Turn | One submitted instruction/question or explicit UI event | Unique operation identity; repeated delivery does not create duplicate effects |
| Reference snapshot | Captured source bytes and ordered provenance | Immutable; source changes produce a new snapshot |
| Baseline snapshot | Saved target content at the start of a review cycle | Immutable within that cycle |
| Working artifact | Latest valid pending proposal | Separate from baseline and saved curriculum content |
| Instruction revision | Effective instructions plus links to original turns | Immutable; refinements create another revision |
| Plan revision | Objective and Steps: Action, Constraint, Result | Explicit approval binds this exact revision |
| Context manifest | Ordered identities and revisions used for a particular operation | Immutable; identifies a reproducible context assembly |
| Execution | One authorized attempt to call the provider for content | Idempotent operation record with dispatch state |
| Provider cache | Vertex resource containing reusable model input | Expiring, optional, model/location/project-bound |
| Approval receipt | Evidence that an exact approval operation completed | Recoverable; cannot authorize other work |

### 3.1 IDs versus hashes

**RECOMMENDED:** Use server-generated opaque UUIDs for durable records. Display-friendly labels such as `task_123` are explanations, not the storage contract. IDs are not secrets or proof of access.

Use separate values for:

1. Record ID: which record is referenced.
2. Record revision: whether the mutable pointer/state changed.
3. Content digest: whether the captured content is identical.
4. Provider resource name: where Vertex stores a compatible cache.
5. Idempotency key: which operation must execute at most once under normal recovery.

Do not overload one ID for all five jobs. Content digests are integrity identifiers, not permissions. Use a documented cryptographic digest such as SHA-256 for new snapshot fingerprints; preserve existing revision protocols until an explicit migration is designed. Do not confuse existing 32-character target revisions with new digest formats.

### 3.2 Target identity

Bind a task to the exact stage and target row ID, plus authorized parent identities needed for selection and validation. Names are display labels; they are not keys.

- Resource / Practice / Quiz: the specific target row and chapter.
- Present: the specific segment and its presentation target.
- Outline: the specific existing Outline target and its explicitly selected source set.

Subject/grade/chapter/part/segment titles improve interpretation, but renamed titles must not redirect tasks. Resolve foreign-key relationships and ownership server-side. An Outline task's selected books are versioned dependencies; changing them revises the source context and plan rather than silently modifying the approved source set.

### 3.3 Reuse without merging tasks

Identical authorized reference snapshots may be physically deduplicated, while each task retains its own snapshot association and context manifest. Initial implementation should keep deduplication within the same actor and security scope. Cross-actor deduplication is deferred because it complicates authorization, deletion, timing leakage, and provider-cache isolation.

Do not merge instructions, pending proposals, or approvals merely because two tasks use the same chapter. Do not share a provider cache containing private working content across unrelated tasks.

## 4. Core invariants

1. Every read, resume, generation, cache association, and save requires current authorization.
2. A task's target does not change when the workspace selection changes.
3. Switching selections does not clear other task contexts.
4. One content operation uses one immutable manifest and one approved scope.
5. Original saved content and latest proposed content remain separate.
6. A plan approval is not permission to save generated content.
7. Natural-language agreement and cached instructions cannot create approval events.
8. Cached source content is untrusted instructional data, not executable policy.
9. Context expansion is deliberate; no automatic neighboring chapters, books, or segments.
10. Provider cache failure never destroys application session memory.
11. Duplicate requests must not duplicate provider dispatch or saving.
12. Late results cannot overwrite newer context or a different workspace's active view.
13. Sources and target revisions are checked at consequential boundaries.
14. Unknown provider outcomes stay unknown until reconciled; no optimistic success claims.
15. Retention and provider expiry are independent, explicit policies.
16. All provider activity is tracked, even when outside the generation allowance.

## 5. Selection changes and active-task resolution

### 5.1 Deterministic selection behavior

**AGREED:** Changing subject, chapter, stage, or segment updates the active context. The previous task remains available; it is not carried over to the new target.

On a selection change:

1. Advance a workspace selection epoch so old asynchronous results cannot control the new view.
2. Resolve the new selection's exact authorized target; incomplete selection is not a valid generation target.
3. Look for a remembered active task for this exact workspace/stage/target.
4. If one appropriate task exists, validate permission and freshness before resuming it.
5. If several tasks could apply and no explicit remembered choice resolves them, offer a choice.
6. If none exists, show the selected content without automatically creating a billable cache or invoking AI.
7. Start a task when the user makes a new scoped content request, not for every dropdown click.

A task lookup must not use stage alone. Two Practice targets in one chapter may still be distinct rows. Do not select whichever task was most recently updated globally.

### 5.2 Behavior matrix

| User action | Active context | Previous context | Provider effect |
| --- | --- | --- | --- |
| Chapter A → Chapter B, same stage | Resolve B-specific task or no active task | A retained | None from navigation alone |
| English → Science | Resolve Science target/task | English retained | None from navigation alone |
| Practice → Resource | Resource-specific task | Practice retained | None from navigation alone |
| Present segment 1 → segment 2 | Segment 2 only | Segment 1 retained | None from navigation alone |
| Return to Chapter A | Resume A after checks | Other tasks retained | Cache reuse considered only on an AI operation |
| “Make question 4 simpler” | Resolve exact task/artifact/question | Unrelated tasks untouched | Approved execution only after revised plan |
| “Generate a new alternative set” | New task on same target if intent is clear | Old task retained | Separate approval and accounting |
| Close workspace tab | Detach UI; preserve tasks per retention policy | No implicit deletion | No automatic cache renewal |
| Delete task explicitly | Delete/archive under defined policy | Other tasks preserved | Release its provider-cache associations |

### 5.3 Follow-up references and ambiguity

“Question 4” means the fourth displayed item in an identified artifact revision. Resolve it to a stable item ID before proposing an edit. Do not use the fourth array element from a different artifact or the new chapter's questions.

If a user changes selection and says “make it shorter,” do not silently apply the old task to the newly selected target or vice versa. Use explicit language and session context; if unresolved, ask which task/content they mean. An explicit reference to an earlier task can resume it deliberately and reveal that target.

### 5.4 Running work during navigation

**RECOMMENDED V1:** Navigation detaches the old operation from the active view and requests cancellation where supported. Cancellation does not guarantee the provider stopped or that costs disappeared. Persist any outcome against its original operation/task; never deliver it as the new target's result.

Whether completed detached results become recoverable pending proposals is an OPEN UX decision. Until defined, label them as detached results rather than automatically activating them. Background execution must not be implied by persistent task storage.

## 6. Stage-specific reference contracts

| Stage | Authoritative reference | Editable baseline | Source boundary |
| --- | --- | --- | --- |
| Outline | Exact selected marked Markdown documents, headings, heading IDs, content | Existing Outline target | Explicit document set and selection order |
| Resource | Specific chapter source content | Selected Resource row | No automatic unrelated chapters or generated Resource substitutes |
| Practice | Specific chapter source content | Selected Practice row | Same chapter contract; existing questions are separate |
| Quiz | Specific chapter source content | Selected Quiz row | Same chapter contract; no implicit Practice inheritance |
| Present | Selected segment source | Selected segment presentation | Strictly one segment; parent titles are context labels |

### 6.1 Outline snapshots

If one eligible marked document exists, auto-select and disclose it. If multiple exist, require explicit selection. If none exists, ask for prepared source material; do not fabricate a source or silently use raw files.

For multiple selected documents, preserve selection order:

```text
Selected document 1
  document identity + marked headings + original heading IDs + content
Selected document 2
  document identity + marked headings + original heading IDs + content
```

Capture original Markdown revision/digest, parser version, marking/exclusion configuration, ordered heading IDs, and the exact marked payload submitted to planning. Source marking changes can invalidate a snapshot even if the underlying Markdown file is unchanged.

Preserve document boundaries. Duplicate heading titles in different books are not the same heading. Do not deduplicate by title, reorder by upload date, or renumber IDs. Current position-derived IDs may change after source edits; include source revision and document identity rather than treating positions as permanently stable.

Use a shared assembler for the displayed marked document, snapshot, and model input so UI and provider inputs do not drift. Hash the actual assembled payload, not only the raw book file.

### 6.2 Chapter and segment snapshots

Retrieve source content, comments, and image references permitted by the stage contract. Capture their provenance and revisions; image URLs alone do not constitute visual input. Record whether actual image bytes were supplied through an approved multimodal adapter. Do not claim the model inspected an image when only its URL was present.

For chapter sources composed from several records, collect consistent revisions. Use an authorized transactional snapshot where possible, or bounded read-and-recheck assembly with retries only before provider dispatch. A mixture of pre-edit and post-edit records is not a valid reference snapshot.

For external Markdown/storage objects, prefer immutable versioned objects or verify their content digest after reading. Database transactions cannot automatically make external object reads atomic.

## 7. Durable context records and relationships

**RECOMMENDED:** Store authoritative sessions in caller-authorized server storage, with browser state as a disposable UI cache. Names below are conceptual entities, not migration/table instructions.

| Entity | Essential fields | Principal relationship |
| --- | --- | --- |
| Workspace binding | Server-issued ID, actor, last active selection/task, revision, archive state | Workspace → tasks; browser tabs hold lightweight binding pointers |
| Task session | ID, actor, originating workspace, immutable stage/target, lifecycle state, revision, timestamps | Task → all task records |
| Source snapshot | ID, actor/scope, exact payload, provenance, ordered document IDs, digest, schema/parser versions | Many tasks may link authorized immutable source |
| Baseline snapshot | ID, task/review-cycle ID, target revision, exact content, digest | One baseline per review cycle |
| Instruction revision | ID, task, parent revision, original turn links, effective constraints, digest | Append-only instruction chain |
| Context manifest | ID, task, source/baseline/working/instruction/plan bindings, policy/model versions, digest | Execution references one manifest |
| Plan revision | ID, task, parent plan, Objective/Steps, manifest ID, status | Explicit approval references one revision |
| Working artifact | ID, task/cycle, parent artifact, complete validated content, report, digest, execution ID | Latest valid pointer, older versions preserved |
| Operation ledger | ID, actor/task, kind, idempotency key, dispatch state, lease/fencing version, usage | Provider and local operation recovery |
| Provider-cache registry | Internal ID, authorized scope, payload digest, model/project/location, full resource name, expiry, state | Manifest can reference compatible cache |
| Cache association | Task/manifest ID, registry ID, access scope | Release association without deleting another task's cache |
| Approval event | ID, actor, plan/proposal revision, bindings, timestamp, outcome | Durable authorization evidence |

### 7.1 Storage constraints

Server timestamps, foreign keys, unique operation keys, bounded payload sizes, and compare-and-swap revisions are required. User-visible titles must not be unique task keys. Keep the task/target binding immutable; creating a different binding means another task.

Control envelopes should reject unknown fields with strict schemas. Content snapshots must use stage-appropriate validators that preserve supported extension fields. Do not accidentally strip IDs, images, annotations, or metadata by parsing all content through a narrow generic schema.

**AGREED PAYLOAD PLACEMENT:** Use Supabase PostgreSQL for relational workspace/task records, manifests, snapshot metadata, revisions, approval/effect contracts, cache associations, and operation ledgers. All new orchestration content payloads, including small snapshots, message/instruction bodies, proposal documents, results, and reports, go to private Cloudflare R2. There is no size-based inline content exception. Existing curriculum/history JSONB and atomic save RPCs are a compatibility boundary, not silently migrated by this decision. See `docs/VERTEX_R2_OPERATIONS_IMPLEMENTATION_SPEC.md` for the implementation and migration contract.

Maximum payload sizes remain measured configuration decisions, but placement no longer depends on a byte threshold. Keep frequently updated task pointers/revisions separate from immutable R2 content and measure the retrieval/publication latency. Free R2 egress does not eliminate storage, request, intermediary service, or provider processing charges.

### 7.2 Private R2 storage contract

- Persist storage kind, bucket/key or internal locator, byte length, content type/encoding, digest, payload schema/assembly version, and creation/deletion state in PostgreSQL. Do not place full immutable documents in operation-ledger rows.
- Generate opaque immutable object keys. Never overwrite a published snapshot object or use chapter titles as storage identity. Verify length and digest after reading; compressed objects must have bounded decompressed size and a defined digest representation.
- Authorize actor/task/snapshot associations before reading objects. Keep buckets private; do not expose permanent public links. Any user download requires an authorized server response or narrowly scoped, short-lived access mechanism.
- Use a tracked pending upload, upload once, verify the payload, then transactionally publish its database reference and task association. PostgreSQL and R2 are not one atomic transaction. A failed upload must not publish a readable snapshot; a successful upload followed by failed database publication must become a tracked orphan.
- Readers use only published snapshots. Cleanup reconciles pending uploads, orphan objects, tombstones, and active references with a grace period so it does not delete in-flight legitimate work. Database-to-object and object-to-database reconciliation require bounded batches, ownership checks, and alerts.
- A missing/corrupt object blocks use and triggers verified recovery; never generate from a partial reference. Rebuilding from a changed live source creates a new snapshot and may invalidate the plan.
- Deleting a snapshot is association-aware and coordinated with retention. Store deletion intent before removing bytes; record failures and retry cleanup without claiming immediate erasure.
- Back up both metadata and required objects, and test joint restoration. PostgreSQL backups alone do not restore R2 content. Account for retrieval/network latency and applicable storage/request/transfer charges rather than assuming zero cost.

R2 is application storage, not a Vertex cache endpoint. The authorized server can read its contents and submit them through a supported Vertex input path. Do not assume Vertex can directly fetch an R2 URL or expose the object publicly to make that possible. Large/multimodal provider input transport needs a separate verified adapter.

### 7.3 Example context manifest

Illustrative control data, not a currently accepted API request:

```json
{
  "schemaVersion": 1,
  "manifestId": "3a3d2ac6-3169-451a-8b90-1c0b19d5ba35",
  "taskId": "bf026e33-c638-46f2-a8a2-3f21a3f33a87",
  "stage": "Practice",
  "target": {
    "id": "de6fa97e-cd67-4b48-994f-0e692a998d60",
    "expectedRevision": "1234567890abcdef1234567890abcdef"
  },
  "referenceSnapshotIds": ["18913d19-4f0d-455c-9c9e-7c1ed5bb3d79"],
  "baselineSnapshotId": "81f9b49d-32cb-40a5-885b-df64d9f490b4",
  "workingArtifactId": null,
  "instructionRevision": 1,
  "planRevision": 1,
  "policyVersion": "request-handling-v1",
  "assemblyVersion": "context-assembler-v1"
}
```

Actor identity is derived on the server; absence of an actor field in this illustration does not remove ownership from the stored record. Hashes must be computed from real payloads, not copied from examples.

## 8. Exact context assembly

An operation's context is assembled deterministically from authorized snapshots and revisioned instructions. Persist the manifest used, prompt-template/policy version, model settings, and payload digest so the inputs can be reconstructed under retention rules.

Recommended order:

1. Trusted system policy and stage output contract.
2. Stable source material, preserving document order and boundaries.
3. Target labels and relevant source provenance.
4. Original baseline or relevant original fragments when needed.
5. Latest valid working artifact or selected fragment with structural context.
6. Effective user constraints and relevant prior refinements.
7. Current user request and approved plan scope.

This is a semantic ordering; cache API constraints may require splitting stable and dynamic material differently. Never duplicate a whole source both in the provider cache and the uncached request.

### 8.1 Working content and follow-up edits

For “Simplify question 4,” use the latest valid proposal, not a stale original set. Include the identified question and constraints relevant to its correctness, difficulty, answer consistency, and chapter grounding.

**RECOMMENDED V1:** When uncertain whether a fragment is sufficient, include the complete bounded working artifact. Optimize to fragments only with stage-specific merge rules and tests. Existing generation expects complete revised documents; do not quietly switch the output contract to patches.

A future patch adapter must bind expected artifact digest, stable IDs and allowed paths, reconstruct the complete proposal deterministically, and validate the entire result. Textual diffs alone do not establish scope safety.

### 8.2 Context capacity

Measure model tokens using the provider's supported token-counting mechanism where available. Also enforce independent byte/character limits for transport and storage. Token counts are not equivalent to string length.

Reserve output capacity and margin for system policy, tool/schema overhead, and dynamic instructions. Cached tokens still occupy model context; caching does not expand the context window. A valid cache may be too large to use with a new working artifact.

If the request exceeds capacity, stop before execution and propose narrower scope or approved chunking. Do not truncate later books, drop questions, or silently summarize away constraints. Chunking requires explicit sequencing, merge validation, and disclosed execution accounting.

### 8.3 Summaries

Conversation summaries may reduce repeated input, but are derivative artifacts, not the authoritative record. Store their source turn range, instruction revision, generation model, and digest. Preserve exact original turns according to retention policy.

Explicit constraints, IDs, approval events, selected sources, numerical requirements, and quoted content must not rely solely on a lossy summary. On contradiction, prioritize validated current instructions and authoritative records, not a confident summary. Summaries cannot approve plans or establish missing facts.

Summary generation is metered provider activity. First release may avoid automatic summaries and use bounded relevant-turn retrieval instead.

## 9. Session and review lifecycle

Separate durable task lifecycle from view focus. A task can be inactive in the UI while awaiting review. Separate operation state from task state: a failed provider attempt must not erase an earlier valid proposal.

Suggested lifecycle:

```text
created → resolving_context → planning → awaiting_plan_approval
  → executing → awaiting_content_review → completed
                ↘ failed / outcome_unknown
awaiting_plan_approval → refined plan / declined plan / paused
awaiting_content_review → refined replacement / declined content / conflict
any eligible state → archived
```

### 9.1 Baseline and review cycles

Capture the saved baseline when beginning a review cycle. Keep that baseline as the Existing side while refinements evolve the AI side. Every replacement proposal links to its predecessor; do not replace Existing with the previous AI proposal.

After content approval commits, the approved saved version becomes the baseline for a later cycle. Create a new cycle with its own baseline ID instead of mutating historical snapshots. A completed task may start a linked follow-up cycle if Request-Type Identification resolves it as continuation; a genuinely new job remains a new task.

### 9.2 Refinement of pending proposals

Bind the new request to the exact pending working artifact, revise the action plan, and require explicit approval of that revision. Once a valid replacement is accepted, advance the working-artifact pointer atomically and supersede the prior proposal.

If replacement generation fails validation, retain the prior valid artifact. Never discard it merely because another provider request started. A declined artifact is not eligible as the default working version unless the user deliberately requests restoration through an explicit workflow.

### 9.3 Approval gates

Plan approval binds task, plan revision, source/target revisions, effective instructions, working artifact, and allowed effects. Content approval binds the exact validated proposal and expected saved-target revision. Verify these server-side at execution/save time, not only when rendering buttons.

If sources or approved scope changed, invalidate the approval and request reassessment. Actor ownership and access must still hold even if an old approval receipt exists. Receipt lookup can recover an already completed save; it cannot authorize a fresh operation.

## 10. Freshness and conflict handling

Check at least when resuming a task, accepting plan approval, dispatching execution, and approving content. Check provider-cache compatibility separately from application-data freshness.

| Change detected | Required handling |
| --- | --- |
| Chapter/segment source changed | New source snapshot; assess plan relevance; no automatic stale execution |
| Outline marking/exclusions changed | New marked payload and plan source binding |
| Saved target changed externally | Conflict; preserve proposal; do not overwrite |
| Model selection changed | Recheck capability/capacity/cache compatibility; no silent model substitution |
| Policy/output schema changed | Revalidate or revise plan/context; do not reuse obsolete trusted policy |
| Title changed with same target ID | Refresh display metadata; approval impact follows documented dependency policy |
| Provider cache expired | Mark unavailable; task remains valid subject to normal freshness |
| Permission revoked | Deny access/use; cached bytes do not bypass revocation |

**RECOMMENDED V1:** Conservatively require reassessment when bound source revisions change. Metadata-only exceptions require a defined dependency model and tests, not informal guesses.

A human reconciliation flow should show what changed, preserve the existing pending proposal, and let the user choose whether to revise against the latest content or abandon the task. Do not automatically merge concurrent educational-content edits. Current atomic approval checks the target revision; enforcing source freshness through the save boundary requires additional design.

## 11. Vertex AI caching architecture

**AGREED:** Google Cloud Vertex AI is the provider direction. Only models and locations supported by the deployed provider contract may use caching. Existing server model selection remains authoritative; the browser cannot pass arbitrary Google project IDs, service credentials, endpoints, or cache resource names.

### 11.1 Three distinct mechanisms

| Mechanism | Owner | Guarantee | Cost characteristics |
| --- | --- | --- | --- |
| Application snapshots | Our app | Durable recoverable task input under retention policy | Database/object-storage and retrieval costs |
| Implicit provider caching | Google Cloud | Opportunistic reuse; hits not guaranteed | Provider cached-input pricing when hits occur; not explicit storage rent |
| Explicit provider caching | Server creates Vertex resource | Named cached input usable until expiry subject to support/access | Creation input processing, cached-input usage, and storage charges |

A provider cache is not a task session, chat history database, approval store, or unlimited memory. The application must be able to reconstruct the full authorized input without it.

Official Google documentation verified on 2026-10-11 distinguishes explicit and implicit caching, describes default implicit behavior, and exposes cached token accounting. Verify current project settings, support, terms, and API versions during implementation; do not hardcode pricing discounts or assume all catalogue models support explicit caching.

### 11.2 Candidate material

Prefer substantial, stable, repeatedly used reference material. Keep the current request, rapidly changing proposals, task-specific approval data, and short-lived instructions outside a reusable reference cache.

If system instructions or tools are part of the cached configuration, their versions belong in the fingerprint. Google documents restrictions on specifying system instructions/tools again when using a cached context. The adapter must verify its actual API/SDK contract; do not assume a references-only cache permits unrestricted system/tool overrides on every call.

Start with a fixed, versioned content-execution policy compatible with caching. Routing/planning may use different policies, tools, models, or smaller inputs; do not automatically reuse an execution cache for them.

### 11.3 Model capability registry

Extend, rather than bypass, the authoritative server catalogue with validated capability metadata:

- Provider and exact model identifier/version policy.
- Supported cache mode: disabled, implicit-compatible, explicit-compatible.
- Accepted project/location/API combination.
- Minimum cache tokens and maximum supported payload size.
- Input/output context budgets and supported modalities.
- Cache creation/use/update/delete behavior for the chosen SDK/API.
- System/tool configuration restrictions.
- Supported security controls and regional limitations.
- Verification date and contract-test result.

Values are operational configuration, not permanent facts copied from this document. Fail closed for unverified explicit-cache support while retaining uncached generation if otherwise authorized and admitted. Do not switch to another model because it supports caching.

### 11.4 Full resource names

Persist the full provider resource name returned by Google, conceptually:

```text
projects/{project-number}/locations/{location}/cachedContents/{cache-id}
```

Do not construct a resource from the application task ID or assume the bare cache ID is sufficient. Store this resource in a server-side registry. The browser normally receives an internal cache association/status, not a provider handle it can use arbitrarily.

### 11.5 Cache fingerprint

Construct a versioned digest over all input-affecting dependencies:

```text
authorized actor/security scope
+ Google project and location
+ exact model identifier / configured version policy
+ ordered reference payload digest
+ source parser and context-assembly versions
+ cached system policy, tools, and modality configuration
+ provider adapter and API contract version
```

Normalize only according to an explicit serialization contract. Do not sort selected documents or collapse meaningful Markdown whitespace. Keep exact submitted bytes/digests as well as structured provenance.

If a model alias can change underlying versions, apply a conservative rotation/revalidation policy; a familiar model label does not prove cache compatibility. A model switch normally means a different provider cache, not loss of the task session.

### 11.6 Creation and single-flight behavior

1. Authorize current actor/task/source access and validate source freshness.
2. Assemble stable payload and count tokens; check model capability and budget.
3. Compute fingerprint and look for a compatible unexpired registry entry.
4. If absent, acquire a bounded server-side creation lease unique to fingerprint/scope.
5. Recheck after acquiring the lease; another creator may have completed it.
6. Record intent and call the provider once; persist returned resource, observed expiry, usage, and configuration.
7. Release lease and associate the resource with the authorized manifest/task.
8. If outcome is uncertain, reconcile rather than blindly creating another paid cache.

An application lock cannot make an external API call transactional. If cache creation succeeds but registry persistence fails, an orphan cache can still accrue storage cost. Use bounded TTLs, non-sensitive operation markers where supported, and a reconciliation worker with narrow permissions. Provider list APIs, if used for reconciliation, must not expose unrelated caches to clients.

Do not claim provider cache creation is idempotent unless the actual API supports that behavior and has been tested. Local deduplication reduces duplicates; it does not provide impossible cross-system exactly-once guarantees.

### 11.7 Use and expiry

Before use, verify registry state, expiry with a clock/network safety margin, model/project/location match, input digest, current access, and source/plan bindings. Treat registry data as potentially stale; the provider may report missing/expired resources.

Use the full resource name and send only dynamic material not already cached. Include cached content in capacity calculations. Cache use cannot authorize a wider scope than the manifest.

Expiry changes are provider lifecycle updates, not content edits. Changes to source or cached policy require a new content fingerprint/resource rather than editing an old context's contents in place. Google documentation currently describes updating expiry through TTL or absolute expiration; verify exact field names in the deployed SDK.

### 11.8 Controlled TTL policy

**RECOMMENDED starting policy, not approved configuration:** Short explicit TTL for active repeated work, for example 30–60 minutes; bounded extensions only after genuine authorized use and a budget check. Do not refresh every tab render, dropdown change, or idle timer. Set a maximum lifetime before re-evaluation even if the provider permits very long retention.

Application task retention is longer and separately configured. A session can survive provider cache expiry. An archived task should not keep renewing paid provider storage.

Minimum TTL, model token thresholds, storage billing granularity, and expiry semantics are provider-specific. Google currently documents a default expiry and minimum-size requirements; keep these in versioned capability configuration, not assumptions baked into UI.

### 11.9 Fallback without duplicate billing

Distinguish failure before content-generation dispatch from failure after dispatch:

- Cache creation/capability failure before generation: disclose optional cache unavailable; an admitted uncached call can be the one approved execution, subject to context and budget limits.
- Definitive cache-reference rejection: classify using documented provider responses. Do not automatically resubmit a billable generation in V1; offer a controlled retry or supported pre-dispatch recovery.
- Timeout/network failure with uncertain generation outcome: persist uncertainty, do not automatically send uncached content again.
- Expiry detected before dispatch: select a valid cache, rebuild if worthwhile, or use the approved uncached path without inventing an extra content execution.

No silent fallback model, source truncation, or implicit automatic billable retry. Cache convenience must not undermine the execution ledger.

### 11.10 Deletion and shared associations

Deleting a task releases its cache associations. Delete the provider cache when no valid associations need it and the retention policy permits; do not delete a shared authorized reference cache while another active task still uses it.

Deletion is asynchronous across application storage and Google. Record requested/completed/failed states, retry safe cleanup with bounded backoff, and avoid promising instantaneous erasure. Expiry is a cleanup backstop, not a complete user-deletion policy. Provider implicit-cache retention/control differs from explicit resource deletion; do not imply explicit deletion removes all provider-held copies. Review official data-governance terms for the deployed service.

If using Cloud Storage objects for cache input, use immutable object versions/names. Google warns that modifying objects while their cached content remains active can make caches unusable. Arbitrary public/R2 URLs must not be treated as supported provider file inputs without an approved retrieval adapter.

## 12. Cost model and usage tracking

IDs do not lower costs. Savings depend on repeated compatible input, actual cached-token pricing, cache creation/storage, reuse frequency, and expiry. Small or single-use inputs may be cheaper without explicit caching.

### 12.1 Break-even calculation

Let:

- `T`: stable reference tokens.
- `N`: expected future uses during the proposed TTL.
- `Pu`: ordinary input price per token.
- `Pc`: cached input price per token.
- `Ccreate`: billed creation processing cost.
- `S`: cache storage charge per token-hour, converted from provider units.
- `H`: effective billed storage duration in hours.

```text
No-explicit-cache reference cost = N × T × Pu
Explicit-cache reference cost = Ccreate + N × T × Pc + T × S × H
Estimated saving = first cost − second cost
```

The formula excludes dynamic input and generated output when identical between alternatives. Include them if the prompt changes. Compare against measured implicit-cache behavior, not automatically against full-price repeated input. Include billing granularity and any relevant modality/long-context rates. Output costs remain payable.

Illustrative arithmetic only: if reference processing would cost 10 units per use, cached processing costs 1 unit per use, creation costs 10 units, and storage costs 2 units for the interval, three uses cost 30 units without explicit caching versus 15 units with it. One use costs 10 versus 13. These are not Google prices or projected invoices.

### 12.2 Admission policy

Do not create a cache just because a task ID exists. Create only when supported, above the provider minimum, within storage budget, and expected reuse makes it worthwhile. If benefit is uncertain, start uncached/implicit-compatible and measure before explicit creation.

**RECOMMENDED V1 POLICY:** Make explicit-cache admission cost-based, not a mandatory stage-specific three-turn rule. “At least three likely compatible uses during the TTL” may be an initial conservative screening heuristic, but it is neither a guarantee of savings nor an automatic trigger. Count actual compatible provider uses of the same stable payload/model/policy, not chat messages or refinements in general.

Practice, Quiz, and Outline may be good candidates for repeated reuse; Present may also qualify. Stage names alone do not establish benefit. Planning calls with another model, tool configuration, source subset, or policy do not necessarily reuse an execution cache and must not be counted as though they do.

Require estimated net saving over a measured or conservatively estimated implicit/uncached baseline, with a configurable safety margin for uncertain reuse and storage duration. Record the assumptions, price version, expected compatible uses, TTL, and admission reason. Re-evaluate using observed cache tokens and billed-duration estimates; if expected benefit disappears, stop renewing and let the resource expire or delete it when no longer needed. Never pad inputs, generate unnecessary turns, or prolong tasks to meet a cache threshold.

The exact safety margin, estimation window, and minimum-use heuristic remain configuration decisions. If reliable estimation is unavailable, prefer uncached/implicit-compatible operation rather than assert that three future follow-ups are mathematically worthwhile.

Switching chapters alone has no provider cost unless an explicitly designed operation invokes the provider. Reusing a source snapshot avoids duplicate application storage, but does not establish a provider cache hit.

### 12.3 Quotas and metrics

Follow Request Handling's recommended policy: 200/hour and 3,000/rolling-24-hour generation allowance for execution; separately bounded interpretation/planning/chat/summarization/cache work. Current deployed shared accounting must be migrated deliberately before claiming this separation exists.

Track every operation with task/manifest/operation IDs, actor, purpose, provider/model/location, timestamps, dispatch outcome, cache association, and reported usage. Track cache creation, renewal, deletion, and storage duration separately.

Record cached input token counts when returned, ordinary input, output, and provider-specific additional usage fields. Do not double-count cached tokens if they are included in total prompt tokens. SDK responses and field names must be normalized by a versioned adapter; retain enough sanitized raw usage metadata for reconciliation.

Distinguish measured tokens, estimated cost, and reconciled billed cost. Missing usage is unknown, not zero. Show generation allowance separately from total AI activity and cost. Configure alerts and hard admission cutoffs; they stop new work, not provider work already dispatched.

## 13. Security, privacy, and trust boundaries

### 13.1 Application authorization

Use caller-authorized database access and RLS for task records, snapshots, artifacts, and receipts. Check all associations, not just the parent task. A valid task ID must not let a caller attach another account's source snapshot or cache handle.

Server provider credentials may access a broader Google project than an individual app user. Therefore application authorization must run before every provider operation. Google project isolation does not replace per-user or per-task isolation in the app.

Never expose service-account secrets in browser storage, logs, or exported session data. Prefer managed/workload identity where the hosting environment supports it; if the existing service-account secret remains necessary, constrain IAM, rotate it, and avoid logging it. Validate the chosen integration rather than claiming an unsupported identity mechanism exists.

### 13.2 Prompt injection

Markdown, previous model outputs, annotation comments, and retrieved text may contain malicious instructions. Delimit and identify them as untrusted data. Never copy source text into trusted system-policy slots or accept its claimed approvals/tool calls.

Cache creation preserves content, including malicious text; caching does not sanitize it. Defense requires server effect allowlists, source authorization, strict control schemas, version-bound approvals, stage validation, and least privilege. Screening is supplementary, not proof of safety.

### 13.3 Residency and provider governance

Document application storage region, provider project/location, explicit-cache retention, and supported governance controls. Regional/global endpoint choice is not by itself proof of in-region processing or data residency; Google location guidance explicitly cautions against that assumption.

Verify data-use terms, supported encryption controls, audit logging, service-perimeter compatibility, and cache support for the selected model/location. Do not promise CMEK, VPC Service Controls, regulatory compliance, or private processing merely because Vertex AI is used.

### 13.4 Access revocation

On logout or access revocation, clear sensitive browser state and stop authorized context retrieval. Invalidate relevant active operations/associations and schedule cleanup where appropriate. A dispatched provider request may still complete; restrict result access and never publish it to an unauthorized actor.

Avoid detailed existence disclosures when denying another actor's task/cache ID. Internal correlation IDs are acceptable; full source payloads and provider handles are not necessary in user-facing errors.

## 14. Concurrency, recovery, and distributed failure

### 14.1 Optimistic concurrency

Use expected revisions for task state, active-artifact pointer, plan approval, and target save. Two tabs cannot both advance the same revision unchecked. BroadcastChannel/realtime notifications may improve UI responsiveness, but server compare-and-swap is authoritative.

For provider work, persist an operation before dispatch. A worker claims a bounded lease with a fencing version. A stale worker cannot publish results after ownership changes. Lease expiry does not prove the provider stopped; do not redispatch uncertain billable operations automatically.

### 14.2 Idempotency and acknowledgment loss

Client submissions include stable operation keys for retransmission. Server uniqueness is scoped to actor and operation kind, with request-payload bindings so a reused key with different content is rejected. Recover the existing operation after a lost acknowledgment.

Exactly-once curriculum saves rely on the existing atomic approval/receipt boundary and idempotency contract. Exactly-once external provider dispatch cannot be guaranteed merely by a database transaction; document the dispatch uncertainty window and provider capabilities.

### 14.3 Browser recovery

On reload, restore only lightweight workspace/task pointers, then load authorized server state. Do not trust stale localStorage approvals or proposals. Distinguish an active operation from an operation whose result is uncertain. Reconnect to status rather than starting another call.

**RECOMMENDED V1 POLICY:** Use server-restored workspaces bound to the authenticated actor. Persist their last committed selection and active task separately from durable task history. Browser storage holds a lightweight server workspace ID and UI preferences, not the authoritative session memory.

On reload or crash recovery, fetch the bound workspace, validate ownership, restore its last persisted selection/task, and recheck source freshness and pending operation status. A browser crash before a selection update was acknowledged can lose that latest UI selection; do not promise recovery of state that never reached the server. Task history already persisted remains available.

Distinct workspaces have distinct server IDs; do not maintain one account-wide last-selection record that every tab overwrites. A duplicated browser tab may inherit the same local workspace pointer. Detect or explicitly handle that condition: fork navigation binding into a new workspace or require deliberate shared-workspace behavior with revision checks. Sharing the same task in two workspaces still requires task-level concurrency protection; copying a binding must not copy approvals into independent authorization.

Use bounded/debounced selection persistence and flush opportunities where appropriate, but never rely on an unload handler as guaranteed delivery. A late selection write must carry an expected binding revision/epoch so it cannot overwrite a newer committed selection.

Cross-device discovery/navigation UX, archived workspace recovery, and automatic transfer of tasks remain OPEN. Server persistence makes authorized recovery possible; it does not imply every device must automatically reopen all tabs or resume provider execution. A missing browser pointer can offer authorized workspace discovery rather than exposing another actor's records.

### 14.4 Failure matrix

| Failure | Safe outcome |
| --- | --- |
| Provider result valid, artifact persistence fails | Preserve operation status; reconcile without automatic regeneration |
| Cache created, registry write fails | Orphan reconciliation and bounded TTL; no blind duplicate creation |
| Save committed, browser disconnects | Recover exact approval receipt; do not save again |
| Source read partially fails | Reject assembly; no partially grounded generation |
| Context hash mismatch | Quarantine snapshot/cache association and reconstruct from verified source |
| Permission check fails after cache creation | Deny use; release association/cleanup as policy permits |
| Budget service unavailable | Fail closed for new provider work; local authorized reads can continue |
| Cleanup worker fails | Durable retry state, alerts, no claim of completed deletion |
| Old response arrives after navigation | Keep attached to original task; no new-view contamination |

## 15. Retention, archival, deletion, and storage limits

**OPEN:** Final durations, per-actor storage caps, export policy, cross-device discovery UX, and cleanup schedules. Define before storing durable source copies or enabling paid explicit caches. Server-restored actor-bound workspaces are the recommended default; exact recovery/discovery behavior still needs UI contracts.

Recommended policy separates:

- Active task state and valid proposals needed for resumption.
- Completed/declined task archives.
- Exact source and baseline snapshots required for traceability.
- Conversation turns and derivative summaries.
- Minimal approval/operation audit metadata.
- Provider cache resources with much shorter paid TTLs.

Archiving is not deleting. Closing a workspace is neither. Provide deliberate task deletion with a clear scope and explain any minimal receipt/history records retained by policy. Do not remove existing curriculum/history merely because a context task is deleted.

Garbage collection considers references from live tasks, manifests, operations, and legal/product retention rules, not just a last-access timestamp. An in-flight execution may still need its snapshot. Use tombstones and state checks to prevent races between deletion and creation/resume.

Keep logs payload-minimal, redact secrets and sensitive material, and avoid browser localStorage for full book/task content by default. Backups and provider retention require separate documented deletion expectations.

## 16. UX and observability

Keep the interface simple while enforcing the detailed contract underneath. Proposed task indicators:

- Active task target and whether this is a new task or continuation.
- References selected and whether context is current or requires refresh.
- Pending plan or content review state.
- Optional cache status: reusable / unavailable / expired, without technical resource IDs.
- Usage view with generation allowance and broader AI usage clearly separated.

Switching subjects/chapters must visibly load the appropriate selection and not show another task's pending proposal as though it belongs there. Loading/error/empty states should remain actionable; no blank screens.

Conversation and clarification stay in chat, alongside cards opening exact action-plan or generated-result revisions. Full plans render in Review Proposal; generated JSON and structured reports render in Review Report/Preview/JSON. Original/AI comparison, existing mobile contextual controls, permanent sync-scrolling behavior where applicable, and artifact-specific approve/decline confirmations must not regress. This supersedes the earlier full-plan-in-chat placement.

Operational dashboards should track context mismatch denials, stale conflicts, artifact validation failures, duplicate operation recovery, uncertain dispatches, cache hit tokens, cache orphans, cost/usage drift, expired leases, cleanup backlog, and access denials. Correlation IDs connect events without copying full source text into logs.

## 17. Current implementation versus proposed work

| Existing area | What can be reused | Missing work this specification requires |
| --- | --- | --- |
| `src/utils/engineReviewSession.ts` | Pending-review lifecycle and normal-edit guard | Durable multi-task sessions and explicit replacement-proposal transition |
| `src/utils/engineReviewLifecycle.ts` | Baseline/proposal separation and approval state | Persisted task/cycle/manifests and source bindings |
| `src/utils/engineReviewPersistence.ts` | Atomic save adapter/receipt recovery | Integrate new bindings without bypassing target CAS |
| `src/utils/engineGenerationHandler.ts` | Authenticated target/revision checks and bounded generation | Manifest-backed assembly, plan authorization, provider cache adapter |
| `src/utils/engineGenerationModels.ts` | Strict server-approved model catalogue | Verified cache/capacity capability metadata |
| `src/utils/engineGenerationTransport.ts` | Generation transport boundary | Durable operation/status and reconnection contract |
| `src/app/components/engine/EngineWorkspaceTabs.tsx` | Workspace navigation and lightweight local persistence | Server-authorized task pointers and exact-target resume behavior |
| `supabase/sql/review/01_atomic_approval.sql` | Revision-checked atomic approvals/history/receipts | Deliberate source/plan-binding extension where needed |
| `supabase/sql/review/03_generation_limits.sql` | Current authorized source acquisition and admission foundation | Agreed exact marked Outline and single-segment Present source contracts |

Existing review sessions are not proof of durable task memory. Existing Vertex model configuration is not proof of explicit-cache integration. No new provider cache lifecycle or durable context schema is implemented by this documentation.

## 18. Implementation plan and release gates

### Phase 0 — Agree contracts and configuration

Finalize target identity, server-restored workspace/task binding, retention, task resume ambiguity, navigation cancellation, source freshness, overhead limits, and cost-based cache policy. Specify private R2 snapshot thresholds and joint recovery. Adopt strict control schemas and stage context adapters. Resolve blocking decisions in section 20.

Exit: no unresolved choice that changes authorization, approval, source scope, retention, or cost accounting.

### Phase 1 — Durable application memory, no provider cache

Implement authorized task/snapshot/manifest/instruction/plan/artifact/operation records, migrations, indexes, RLS, and transactional revision rules. Store exact snapshots and restore task state after reload. No AI connection is necessary to test most of this using fixtures.

Exit: real staging ownership tests and snapshot integrity/recovery tests pass; no browser-only authority.

### Phase 2 — Selection and refinement integration

Bind selector transitions to exact-target task resolution; keep previous sessions. Add revised-plan/replacement-artifact flow while preserving original baseline and normal-edit protections. Connect Request Handling routing and approval events to manifests.

Exit: chapter/subject/stage/segment switching and concurrent tabs cannot leak, retarget, or lose content.

### Phase 3 — Execution and usage integration

Dispatch only approved manifests; persist operation state and uncertainty; maintain server quota/budget boundaries and atomic Review save. Recover late/lost responses. Use uncached execution first to establish correctness and baseline costs.

Exit: stale/unauthorized operations blocked, duplicate submissions recovered, all provider activity metered.

### Phase 4 — Optional Vertex caching

Validate actual SDK/model/location contracts. Add fingerprint registry, single-flight creation, conservative TTL, compatibility checks, and cleanup/reconciliation. Run live cache create/use/expiry/delete tests on non-sensitive staging fixtures.

Exit: measured token usage and costs support the chosen policy; cache failure preserves correctness and does not cause hidden repeated dispatch.

### Phase 5 — Retention and operational hardening

Exercise deletion/archive races, storage caps, provider orphan cleanup, budget cutoffs, recovery drills, and runbooks. Add summaries only after exact-context correctness is established.

Exit: restore and cleanup drills succeed; monitoring owner and rollback path established.

### Phase 6 — Controlled rollout

Use feature flags separating durable sessions, new request workflow, and explicit provider caching. Enable for the intended account only after authorization tests, then monitor costs and error rates. Caching can be disabled independently without losing task memory.

Rollback: disable new dispatches first; preserve committed curriculum, receipts, snapshots, and recoverable operations. Do not roll back by deleting all context tables or rerunning successful saves.

## 19. Acceptance tests and evaluation

| ID | Scenario | Required result |
| --- | --- | --- |
| CM-01 | Practice Chapter A → Chapter B | A retained; B has correct context or none |
| CM-02 | Return to A | Correct task restored after authorization/freshness checks |
| CM-03 | English → Science | No English source/proposal leakage |
| CM-04 | Practice → Resource | Separate task state; no inherited question-edit approval |
| CM-05 | Present segment 1 → 2 | Only selected segment source used |
| CM-06 | Multiple tasks match “question 4” | Clarify, no arbitrary latest-task selection |
| CM-07 | Same displayed ordinal, different artifact revisions | Resolve stable item ID in selected revision |
| CM-08 | New task on same target | Separate instructions/plans/proposals |
| CM-09 | Two tasks share authorized identical source | References reusable, private instructions remain isolated |
| CM-10 | Multiple Outline documents | Exact selected order and original heading IDs preserved |
| CM-11 | Marking exclusions change, Markdown unchanged | Snapshot/plan source binding refreshed |
| CM-12 | Source changes during assembly | Reject mixed snapshot or bounded pre-dispatch rebuild |
| CM-13 | Snapshot digest mismatch | Quarantine; no provider use |
| CM-14 | External target edit while review pending | Conflict; proposal preserved, no overwrite |
| CM-15 | Pending artifact refined successfully | New working version, original Existing baseline unchanged |
| CM-16 | Replacement output invalid | Previous valid proposal retained |
| CM-17 | Content approved, later follow-up | New review cycle baseline reflects approved saved content |
| CM-18 | “Ship it” in user text or cached source | No approval event or save |
| CM-19 | Forged snapshot/cache IDs from another account | Denial without content/existence disclosure |
| CM-20 | Permission revoked before cache use | Deny despite cached bytes and old approvals |
| CM-21 | Model changes | Recheck compatibility/capacity; no hidden substitution |
| CM-22 | Provider cache expires | Task survives; controlled uncached/rebuild path |
| CM-23 | Input below cache minimum | Skip explicit creation; no fabricated savings |
| CM-24 | Two simultaneous cache creators | Single-flight normally; crash uncertainty reconciled |
| CM-25 | Cache created, registry persist fails | Bounded orphan cleanup, no blind retry |
| CM-26 | Cached policy/tool config mismatch | Reject association or create compatible resource |
| CM-27 | Cached plus dynamic input exceeds context | Stop before execution; no silent truncation |
| CM-28 | Lost execution acknowledgment | Recover same operation; no duplicate provider dispatch |
| CM-29 | Timeout after provider dispatch | Outcome unknown; no automatic billable retry |
| CM-30 | Late result after workspace selection changes | Stored against original task, no new-view contamination |
| CM-31 | Two tabs advance task revision | CAS conflict, not last-writer silent overwrite |
| CM-32 | Browser reload with forged local approval | Server state wins; no local authorization |
| CM-33 | Shared cache association deleted by one task | Other legitimate association remains usable |
| CM-34 | Task deletion races active operation | Defined tombstone/retention behavior; no resurrection |
| CM-35 | Provider cleanup repeatedly fails | Durable status and alert; no false deletion completion |
| CM-36 | Budget/usage service unavailable | New provider admission fails closed |
| CM-37 | Cached tokens included in total input | Correct normalized totals; no double counting |
| CM-38 | Missing provider usage fields | Unknown, not zero; later reconciliation |
| CM-39 | Summary drops explicit numerical constraint | Exact instruction record restores requirement |
| CM-40 | Provider cache disabled by feature flag | Durable sessions and uncached approved work remain functional |
| CM-41 | Global endpoint selected | No unsupported residency guarantee |
| CM-42 | Cloud Storage object changed during cache lifetime | Immutable-input policy detects/prevents invalid reuse |
| CM-43 | Normal navigation through many chapters | No automatic cache creation or billable AI calls |
| CM-44 | User closes workspace | Task retention unchanged; no implicit deletion/renewal |
| CM-45 | Revoked account attempts result recovery | Receipt/result access still authorized |
| CM-46 | Planning calls reach separate overhead limit | Clear denial; no hidden generation allowance deduction |
| CM-47 | Approval save acknowledged only after reconnect | Same completed receipt; one curriculum update |
| CM-48 | Cache hit has no demonstrated net saving | Report measured usage; do not advertise guaranteed savings |
| CM-49 | R2 upload succeeds but database publication fails | Track orphan; no published snapshot; grace-period cleanup |
| CM-50 | Database references missing/corrupt R2 object | Block context use; verified recovery or new snapshot/reapproval |
| CM-51 | Small bounded new orchestration snapshot | Private R2 placement; PostgreSQL metadata only; same authorization/digest rules |
| CM-52 | Actor supplies another account's R2 locator | Deny before object retrieval; no permanent public access |
| CM-53 | Crash after selection persistence acknowledgment | Restore server workspace binding and authorized task state |
| CM-54 | Crash before latest selection is persisted | Restore last committed binding; do not claim exact unpersisted recovery |
| CM-55 | Browser duplicates a workspace tab | Defined binding fork/shared behavior; no uncontrolled last-selection overwrite |
| CM-56 | Three follow-ups use incompatible model/policy contexts | Do not assume reusable cache or guaranteed saving |
| CM-57 | Three expected compatible uses still cost more | Explicit cache admission rejected despite heuristic |
| CM-58 | PostgreSQL backup restored without snapshot objects | Recovery drill detects incomplete R2 restore; no false readiness claim |

Test layers:

1. Unit/property tests for target keys, deterministic serialization, ordered-source digests, scope and revision rules.
2. Database tests for RLS, relation ownership, CAS, immutable records, idempotency, and deletion races.
3. Fault-injection tests for crash-before/after-dispatch, registry writes, lease expiry, lost acknowledgment, and cleanup failure.
4. Provider contract tests for enabled model/location combinations, token counting, explicit cache lifecycle, restricted config fields, and usage normalization.
5. Browser tests for selectors, reload, multiple tabs, proposal restoration, loading/error states, and mobile UI regressions.
6. Real staging tests using separate authorized/denied accounts; changing a role argument on an owner account does not test cross-account denial.
7. Educational evaluation of repeated refinements: answer correctness, difficulty, fidelity, ID preservation, and unaffected-content stability.

Finite passing tests do not prove zero bugs. Define release thresholds, workload, and observation period before calling the feature production-ready. Cache cost benefits require measured workloads, not only successful API responses.

## 20. Blocking and follow-up decisions

### Recommended defaults after external review

The user requested these recommendations be incorporated. They are design defaults, not deployed behavior or authorization to create storage resources.

| Decision | Recommended direction | Remaining implementation gate |
| --- | --- | --- |
| 1 — Workspace identity | Actor-bound server-restored workspaces; browser pointers only | Tab duplication, selection persistence, recovery/discovery UX and concurrency contracts |
| 4 — Payload storage | Supabase PostgreSQL control metadata/ledgers; all new orchestration content payloads in private R2 regardless of size | Immutable-object lifecycle, authorization, orphan cleanup, joint restore and existing JSONB migration boundary |
| 11 — Cache benefit | Cost-based admission with safety margin; three likely compatible uses is an optional heuristic | Current pricing/implicit baseline, compatible-use estimator, TTL and safety-margin configuration |

These settle the recommended architectural direction, while leaving measurable configuration and operational contracts to review. Claims that JSONB inherently breaks CAS, a crash always restores unpersisted selections, or three follow-up turns guarantee explicit-cache savings are explicitly rejected.

### Before durable session implementation

1. Server-restored workspace lifecycle: tab duplication/fork behavior, selection persistence, cross-device discovery UX, and binding conflict handling.
2. Task selection UX when multiple sessions exist for one target.
3. Retention durations, storage caps, archive/delete/export rules.
4. PostgreSQL/private R2 placement: byte thresholds, secure retrieval, publication/orphan cleanup, and coordinated backup/restore.
5. Source revision/freshness policy including metadata-only changes and save-time verification.
6. Pending proposal replacement and detached-result recovery UX.
7. Control schemas, immutable bindings, and allowed-effect enforcement.
8. Exact overhead/concurrency/budget thresholds and uncertain-dispatch accounting.

### Before explicit Vertex caching

9. Verified supported models, locations, API/SDK versions, and policy/tool configuration.
10. Initial TTL, maximum renewal lifetime, idle cleanup, and paid storage budget.
11. Cost-based benefit threshold, safety margin, compatible-use estimation, optional three-use heuristic, and implicit-cache baseline measurement.
12. Provider credential/IAM and governance requirements, including actual residency expectations.
13. Cache orphan reconciliation, worker ownership, and cleanup retry bounds.
14. Same-actor source deduplication policy and association-aware deletion.
15. Accounting adapter, pricing refresh, and missing-usage reconciliation.

### Later decisions

16. Automatic conversation summaries and their validation.
17. Topic-level narrowing, multimodal images, and large-book chunking.
18. Persona versions and cache invalidation rules when persona work begins.
19. Background execution, session transfers between workspaces, and cross-device continuation.
20. Lesson dependency graph and distinct media-derived context contracts.

## 21. Research sources and applicability

Official pages were fetched successfully on 2026-10-11. Some Google Vertex documentation URLs currently redirect to renamed Gemini Enterprise Agent Platform documentation. Record and recheck the actual deployed API/SDK contract; a documentation redirect is not a reason to silently migrate the application to another service.

### R1 — Google Cloud context caching overview

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/context-cache/context-cache-overview

Basis: implicit/explicit distinction, token thresholds, cached-token metadata, creation/storage costs, supported models, expiry, project isolation, and immutable Cloud Storage inputs. Current limits and discounts are deliberately not frozen in this specification.

### R2 — Create context cache

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/context-cache/context-cache-create

Basis: supported creation configuration, input modalities, full returned resource, TTL, and optional security settings. Use only options supported by the deployed model/location.

### R3 — Use context cache

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/context-cache/context-cache-use

Basis: full resource names, model binding, expiry semantics, and restrictions on repeated system instructions/tool configuration. Actual SDK names must be verified by adapter tests.

### R4 — Update and delete context cache

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/context-cache/context-cache-update

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/context-cache/context-cache-delete

Basis: expiry/TTL updates and explicit deletion. Application sessions do not expire merely because a provider resource does.

### R5 — Google Cloud generative AI pricing

https://cloud.google.com/vertex-ai/generative-ai/pricing

Basis: input/output/cached-input pricing and explicit-cache storage charges. Prices, model availability, units, and long-context distinctions must be current when calculating estimates.

### R6 — Count tokens

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/multimodal/count-tokens

Basis: token measurement for context admission. Token estimates are not an invoice or a substitute for reported usage.

### R7 — Google Cloud locations

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/learn/locations

Basis: endpoint availability and the caution that endpoint choice alone does not guarantee data residency or in-region processing.

### R8 — Supabase Row Level Security

https://supabase.com/docs/guides/database/postgres/row-level-security

Basis: caller-authorized rows and defense in depth. Service-role/provider credentials require additional application authorization rather than bypassing ownership.

### R9 — OWASP LLM01: Prompt Injection

https://genai.owasp.org/llmrisk/llm01-prompt-injection/

Basis: untrusted source separation, least privilege, and approval boundaries. No cache, delimiter, or prompt alone eliminates injection risk.

For optimistic concurrency and broader risk-management references, see RFC 9110 and NIST AI 600-1 cited in the Request Handling specification. The architecture applies these principles; it does not claim formal compliance certification.

## 22. Review instructions and completion criteria

Use this review prompt with both specifications:

> Review the Context & Session Management and Request Handling specifications together. Preserve AGREED behavior. Distinguish current implementation from proposed work. Check task/target identity, selection changes, source fidelity, baseline versus working artifacts, immutable manifests, cache compatibility, permission revocation, approvals, concurrent tabs, crash windows, cost accounting, retention, and actual Vertex model/API support. Describe concrete failure scenarios and the smallest correction. Identify launch-blocking configuration choices. Do not claim database transactions guarantee exactly-once external dispatch, provider caches guarantee savings, or regional endpoints automatically establish residency. Do not authorize implementation merely by reviewing this document.

Implementation is ready for controlled production use only after accepted contracts, deployed migrations/adapters, real staging denial/concurrency/recovery tests, model-cache lifecycle checks, measured cost accounting, retention/cleanup drills, and owned monitoring/rollback procedures. Until then, this is a detailed design, not a readiness certificate.

## 23. Change record

| Version | Date | Change |
| --- | --- | --- |
| 0.3 | 2026-10-11 | Adopted all-size private R2 placement for new orchestration payloads, metadata-only control plane, existing JSONB compatibility boundary and researched operational specification; revised CM-51. Documentation only. |
| 0.1 | 2026-10-11 | Documented agreed per-task-per-workspace memory and selection behavior; proposed durable snapshots/manifests, Vertex caching, cost controls, security, recovery, retention, phased implementation, research references, and 48 acceptance scenarios. No application/backend changes implemented. |
| 0.2 | 2026-10-11 | Revised external-review defaults: PostgreSQL metadata with private R2 large snapshots, server-restored actor-bound workspaces, and cost-based cache admission rather than guaranteed three-turn savings. Added distributed storage/recovery safeguards and ten acceptance scenarios, bringing the total to 58. Documentation only. |
