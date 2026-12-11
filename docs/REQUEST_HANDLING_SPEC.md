# Request Handling: Feature Specification and Implementation Plan

Version: 0.3 — discussion draft
Date: 2026-10-11  
Status: agreed product behavior consolidated; implementation recommendations require review  
Product: Forge Furnace / Content Engine

## 1. Purpose and how to read this document

This document defines an AI-assisted Request Handling feature for an educational content-development environment. It is intended for product discussion, implementation planning, security review, and review by other AI systems. It is not a deployment instruction or a claim that the feature is implemented.

The feature converts natural-language requests into either supported application actions or scoped, user-approved content tasks. It maintains task context through repeated refinements without confusing original content, proposed content, and approved content.

Companion specification: `docs/CONTEXT_SESSION_MANAGEMENT_SPEC.md` details Feature 2: Context & Session Management, including per-task-per-workspace memory, selection changes, durable snapshots, Vertex AI caching, costs, retention, concurrency, and recovery. Read both before implementing orchestration; their documentation does not authorize deployment.

Attachment companion: `docs/EXTERNAL_FILE_HANDLING_SPEC.md` defines attach-and-send, targeted clarification, attachment roles/scope/priority, explicitly confirmed future reuse, and reference overlays bound to the action plan. Established stage sources remain defaults; an explicit scoped attachment override does not modify stored Source documents or bypass approval.

Response companion: `docs/RESPONSE_HANDLING_SPEC.md` supersedes full-plan-in-chat placement: chat cards open exact plan/result revisions in Review. Proposal and Report share a primary view location with distinct renderers; Proposal approval authorizes execution, while result approval authorizes saving.

That specification also defines the persistent Context Briefing & Action Launcher: users can reopen current stage inventory/actions throughout long conversations without clearing history, restarting tasks, or scrolling back to the initial greeting. Actions still follow the registry, authorization, and approval rules in this specification.

Execution companion: `docs/APPROVED_PLAN_EXECUTION_SPEC.md` defines the proposed server-controlled boundary after approval, including immutable effect contracts, durable admission/operations, provider uncertainty, validation and separate saving. It does not authorize deployments.

Prompt authoring companion: `docs/PROMPT_ARCHITECTURE_SPEC.md` defines versioned policy/operation prompts, contextual customization, clarification/planning/execution contracts, stage invariants and evaluation. Conversation supplies requirements; hidden reasoning and persona text are not authorization.

Implementation checklist: `docs/ORCHESTRATION_IMPLEMENTATION_RELEASE_PLAN.md` consolidates dependencies, proposed operational defaults, the first Practice vertical slice, deployment inventory, testing evidence and release/rollback gates. Proposed defaults still require explicit acceptance; no deployment is authorized by that plan.

Three labels distinguish the status of statements:

- **AGREED:** explicitly established in the product discussion.
- **RECOMMENDED:** an implementation or safety approach proposed in this document, not an additional user-approved product commitment.
- **OPEN:** a decision needed before implementation can be finalized.

Requirements use these terms:

- **MUST / MUST NOT:** required behavior in this specification; recommendations become binding only when accepted.
- **SHOULD:** a strong recommendation with exceptions that must be justified.
- **MAY:** optional behavior.

No new backend endpoints, tables, model calls, or deployment changes are authorized merely by writing this document. Read the open decisions in section 20 before executing the plan.

## 2. Executive summary

**AGREED:** Request Handling is the parent feature. Its subfeatures, in logical processing order, are:

1. **Request Target Identification & Action Routing:** determine what the user refers to and whether the request is an application action or an AI content task.
2. **Request-Type Identification:** for content tasks, determine New Session versus Update Session and resolve the task context.
3. **Request Intent & Action Proposal:** assemble relevant references, existing data, and instructions; propose Objective and Steps; support Approve, Decline, or Refine.

These stages cooperate when a target can only be identified through an earlier session. Their order is a logical workflow, not a requirement to make three separate model calls.

```text
User message / explicit UI action
        |
        v
Target identification + action routing
        |
        +--> Application action
        |       -> resolve authorized target
        |       -> clarify or confirm when necessary
        |       -> propose proportional action plan in Review
        |       -> execute allowlisted app behavior after explicit plan approval
        |
        +--> Content task
                -> resolve New / Update task session
                -> resolve exact target and references
                -> capture versioned working context
                -> propose Objective + Steps
                -> refine until explicit plan approval
                -> execute approved scope
                -> validate generated JSON and report
                -> Review: Approve / Decline
                -> atomic save only after content approval
```

**AGREED, revised:** Conversations and clarifications belong in chat. Chat entry cards open full action proposals or generated results in Review. Proposal and Report share a view location but have distinct rendering and approval semantics. Plan approval and content approval are separate permissions.

**AGREED, plan-first revision:** Every submitted substantive request—including explanations, evaluations, navigation, and follow-ups—receives a proportional action proposal before the requested outcome is performed. Clarification questions, clarification answers, and pending-plan refinement can proceed to establish/revise the proposal without recursively requiring their own plans. Interpretation and bounded context preparation also precede approval. Explicit UI navigation, opening proposal cards, and approval/decline controls remain ordinary interface actions, not new natural-language requests. This supersedes earlier direct-answer/direct-navigation exemptions.

## 3. Scope

### 3.1 Included stages

**AGREED:** Outline, Resource, Practice, Quiz, and Present are included in the first design.

**AGREED:** Lesson is deferred. Its content is assembled stepwise from transcripts, image annotation points, annotation content, questions, part data, and instructions. It must not be forced into the single-reference workflow described here.

Deferral does not require removing existing Lesson tools. It means the new orchestration feature must not claim to support Lesson generation until its separate dependency contract is agreed and tested.

### 3.2 Non-goals for the first release

**RECOMMENDED:** The initial implementation should not include:

- Autonomous cross-stage batches or agents choosing their own targets.
- Arbitrary SQL, JavaScript execution, shell commands, or unrestricted tool use.
- Silent creation of curriculum records.
- Automatic saving of generated content.
- Automatic inclusion of every book or chapter in a subject.
- Web browsing, arbitrary URL fetching, or media interpretation merely because a URL appears in a source.
- Guaranteed educational correctness or guaranteed provider-cache savings.
- Changes to persona behavior without a separate agreed persona contract.

**RECOMMENDED V1 POLICY:** Generate only into existing, caller-authorized target rows, including blank containers created through the normal UI. A New Session is a new task, not a new record. If the container is missing, explain how to create it and stop before execution. The AI must not silently create curriculum rows. Session, plan, and audit records are orchestration infrastructure, not new curriculum targets. Creating curriculum targets later requires a separately authorized atomic workflow; it does not inherently require dynamic RLS policies per row.

## 4. Terms and context layers

| Term | Definition |
| --- | --- |
| Workspace | A UI container with its own selection and chat state. It is not an authorization boundary by itself. |
| Task session | A single purposeful task and its refinements, identified independently of the workspace tab. |
| Turn | One user message and its interpretation, clarification, proposal, or response. |
| Reference material | Authoritative educational source material selected according to the stage contract. |
| Saved baseline | The captured saved target content and its revision before generation. |
| Working version | The saved baseline when no proposal exists; otherwise the latest active unapproved proposal. |
| Action proposal / plan | Objective and Steps describing intended work, opened from a chat card in Review Proposal before execution. |
| Content proposal | Generated JSON and its change report, presented in Review after execution. |
| Plan revision | An immutable version of an action proposal. Refinement produces a new revision. |
| Source snapshot | An immutable captured representation of selected references and their identifiers/revisions. |
| Application context cache | App-managed context used to continue a task accurately. |
| Provider context cache | An optional provider mechanism for reusing stable model input. It is not the source of truth. |

There are three distinct bodies of information:

1. **Reference evidence:** selected books, chapter source, or segment source.
2. **Editable target:** original saved content and any active proposed working version.
3. **Instruction history:** user requirements, agreed plan, refinements, and relevant conversation.

These must remain distinguishable. For example, a Resource draft is not automatically the educational reference for Practice.

## 5. Agreed invariants

1. User intent never grants access to a target or source.
2. Target records are resolved to stable IDs before execution; display names alone are insufficient.
3. An ambiguous request produces clarification, not a guessed action.
4. App navigation does not require a generation action plan.
5. Destructive app actions require their own confirmation policy.
6. Content execution requires approval of the latest applicable plan revision.
7. Plan approval does not authorize saving generated content.
8. Generated JSON is validated before it enters Review and again before approval persistence where appropriate.
9. Source material and target content have identities and freshness information.
10. A refinement updates the active proposal, not the original saved content.
11. Present affects exactly one selected segment's presentation, not its source or neighbors.
12. Existing non-Outline titles remain locked to Outline ownership.
13. A change in target, source, instructions, or approved plan cannot silently reuse an incompatible approval.
14. Context, cache entries, and responses must not cross user or workspace/task boundaries unintentionally.
15. Provider caching is an optimization; correctness must survive cache expiry or unavailability.

## 6. Subfeature 1: Request Target Identification & Action Routing

### 6.1 Responsibilities

**AGREED:** Natural-language interpretation is required even for app actions. These requests should resolve to the same supported intent:

- "Can I see the outline for Science?"
- "Lemme see Science outline."
- "Open the Science outline."

The AI interprets the language; the application resolves authorized records and executes the selected allowlisted behavior. The model must not execute code or decide permissions.

### 6.2 Inputs

**RECOMMENDED:** Supply a compact routing context containing:

- User message and explicit UI attachment/selection references.
- Active workspace ID and available selected subject/grade/chapter/part/segment IDs.
- A short active task summary and latest artifact identity.
- A bounded list of candidate targets when needed, obtained through caller-authorized lookup.
- Supported action names, parameter schemas, and effect classifications.
- Relevant recent messages needed to resolve "this," "that," or "the last one."

Do not send full book Markdown to interpret a simple navigation request unless genuinely necessary. A routing model should normally need names, IDs, short descriptions, and recent context rather than the full generation context.

### 6.3 Action registry

**RECOMMENDED:** Maintain a server/client-shared action registry. Example operations below are proposed registry entries, not a claim that matching endpoints exist:

| Operation | Route | Effect | Approval requirement |
| --- | --- | --- | --- |
| `open_marked_document` | App | Read/navigation | For submitted requests: approved navigation plan and authorization |
| `open_outline` | App | Read/navigation | Approved navigation plan; resolve subject/source identity |
| `open_resource` | App | Read/navigation | Approved navigation plan; resolve exact Resource |
| `open_practice` / `open_quiz` | App | Read/navigation | Approved navigation plan; resolve target |
| `select_segment` | App | UI selection | Submitted request requires plan; direct selector remains ordinary UI |
| `show_usage` | App | Read/account information | Submitted request requires plan; caller-specific only |
| `generate_content` | Content | Create proposed values | Approved plan, then separate content review |
| `revise_content` | Content | Modify working proposal | Approved revised plan, then separate content review |

Deletion and other write operations are not implied by this list. If included later, their registry entry must define authorization, precise effects, confirmation, audit, and recovery.

### 6.4 Interpretation output

**RECOMMENDED:** Use a strict discriminated schema. A valid result must identify an app action, a content task, `non_executing_chat`, or a clarification requirement. Clarification and conversation are routing outcomes, not additional task-session types.

Illustrative app-action interpretation:

```json
{
  "schemaVersion": "1.0",
  "route": "app_action",
  "operation": "open_outline",
  "targetHint": {
    "subjectName": "Science",
    "gradeName": null
  },
  "resolution": "needs_target_lookup",
  "reason": "The user asked to view existing Outline content."
}
```

This is an interpretation, not an executable authorization ticket. The model must not invent a target UUID. The resolver obtains candidate records, checks permissions, and binds the resolved target separately.

Provider function calling and schema-constrained JSON are both suitable implementations. Pick one transport contract; do not treat plain prose parsing as the reliable fallback for critical actions. See references R1 and R2.

### 6.5 Target resolution

Use these clues without blindly trusting any single one:

1. Explicit IDs from a genuine UI selection or existing session.
2. Explicit user names, grade, chapter, part, or segment descriptions.
3. The active task's target and current working version.
4. The workspace selection as context, not as permission or an override of explicit language.

If a user explicitly names Food Chains while the workspace shows Skeletons, do not edit Skeletons. Resolve Food Chains, clarify if needed, and deliberately transition or start the appropriate task.

If there are Science subjects for multiple grades, ask which one. Never use whichever record happens to appear first.

For "Question 4," resolve the displayed fourth question in the correct artifact revision to its stable question ID. Ordinal positions are presentation-relative, not durable identities. If two pending sets fit, ask the user to choose.

### 6.6 Mixed requests

"Open the Resource and simplify its overview" contains navigation and content work:

1. Resolve the authorized Resource without performing the requested navigation yet.
2. Start or update its content task and propose navigation plus the scoped overview change.
3. After explicit plan approval, perform the approved navigation and generation; saving remains separately approved.

Opening the Resource must not be interpreted as approval to generate or save. A mixed request with a destructive component cannot execute that component without its separate required confirmation.

### 6.7 Non-action conversation

**AGREED, revised:** Questions such as "Why do we use heading IDs?" or "What do you recommend?" still route to a conversational outcome, but first receive a concise explanation/evaluation plan in Review. After explicit approval, return the answer in chat without generating an editable curriculum artifact or performing curriculum writes. `non_executing_chat` describes the lack of curriculum mutation, not an exemption from plan approval. This does not introduce a third content-session type.

Use trusted application guidance for app-behavior questions. Retrieve caller-authorized references when the answer depends on curriculum material; retrieval-augmented generation is optional, not mandatory for every conversational answer. Identify document/headings when grounding an answer in source material, and disclose unavailable evidence rather than inventing citations. Recheck access before retrieval and do not retrieve unrelated books just because they are cached.

Conversation has no approval authority. An answer suggesting an edit does not authorize it. A later request to perform the edit must enter the content-task workflow. Mixed questions and edit requests must separate the conversational answer from the proposed work; neither may bypass planning. Conversation may use relevant session context without changing its approved plan or working artifact.

The system must not force every chat message into an executable action.

## 7. Subfeature 2: Request-Type Identification

### 7.1 Definitions

**AGREED:**

- **New Session Request:** establishes an independently described task rather than following a previous task's result.
- **Update Session Request:** continues, extends, or refines an identifiable task or its output.

Examples:

| Request | Expected classification | Explanation |
| --- | --- | --- |
| "Generate 20 practice questions for How do we Classify." | New | Standalone task |
| "Question 4 is too wordy. Simplify it." | Update | Depends on the active question set |
| "Add five more questions." | Update | Extends the referenced task |
| "Now generate a quiz for Food Chains." | New | Different task/target |
| "Start over on these questions." | Usually Update | Regenerates the same task's working result |
| "Do the same for the next chapter." | New task with inherited explicit preferences | New target; preferences may carry over transparently |
| "Make question 4 simpler" with multiple possible sets | Unresolved | Clarify before final classification/target binding |

The same chapter can contain multiple independent task sessions. A stage change alone is not a sufficient classifier. Similar wording alone is not sufficient evidence that two requests belong to the same task.

### 7.2 Inputs and output

Supply active task summaries, target identities, plan/proposal status, relevant recent turns, and user-selected session references. Prefer a small candidate session set over the entire user's history.

Illustrative resolved Update classification:

```json
{
  "requestType": "update_session",
  "sessionId": "resolved-task-session-id",
  "workingVersion": "pending-proposal",
  "referencedArtifactId": "resolved-proposal-id",
  "reason": "Question 4 belongs to this session's active practice proposal."
}
```

Session and artifact IDs must match authorized candidates. A model's confidence or reason is not sufficient to validate ownership. Numeric confidence values should not be treated as calibrated probabilities without evaluation.

### 7.3 Working-version rules

**AGREED:**

- Pending proposal exists: a follow-up normally edits that proposal while preserving the captured saved baseline on the Existing side.
- Proposal approved: approved content becomes the new saved baseline.
- Proposal declined: it is not the active working version. Do not silently reuse it.
- Saved content changed externally: detect the changed revision and do not silently continue from stale saved context.

**RECOMMENDED:** Preserve superseded proposals as authorized historical artifacts for recovery/comparison, but never present them as current. Referencing a declined proposal requires explicit user intent and disclosure.

### 7.4 Session transitions and isolation

- New task: create a new task identity and context manifest.
- Update: preserve task identity and append a versioned turn/plan/proposal history.
- Target changes: resolve whether the user deliberately starts a new task; do not retarget the existing task invisibly.
- Workspace navigation: does not by itself erase a task, alter its approvals, or authorize another target.
- In-flight generation: capture workspace, session, target, model, source snapshot, and approved plan revision at dispatch.
- A response must not attach to whichever workspace is active when it arrives.

**OPEN:** Whether an in-flight request may continue in the background after workspace navigation. The current Engine cancels delivery on target/workspace-related changes. Retain that behavior initially unless background execution is explicitly designed and approved.

## 8. Subfeature 3: Request Intent & Action Proposal

### 8.1 Input set

**AGREED:** The planner uses:

1. Stage-specific reference material.
2. Existing target data, if any, and the latest working proposal for Update requests.
3. User request and relevant previous instructions.

The planner also needs trusted context: target identities, audience labels, supported capabilities, schemas, title/identity rules, and unresolved ambiguities. These are constraints around the three main inputs, not alternative educational sources.

### 8.2 Required user-facing format

**AGREED:**

```text
Objective
  The overall intended outcome.

Step 1
  Action: What will be done.
  Constraint: Rules, limitations, and things that remain unchanged.
  Result: The concrete expected output.

Step 2
  Action: ...
  Constraint: ...
  Result: ...
```

Every step must lead to an identifiable result. Results are expected outputs, not claims that execution already happened.

Constraints should be testable where possible: "exactly 20 questions," "only this segment," "preserve the title," and "do not save automatically" are stronger than "make it excellent."

### 8.3 Proposal quality rules

**RECOMMENDED:**

- The objective must match the actual requested target and audience.
- Explicitly distinguish append, replace, and modify; clarify when the distinction is material and unknown.
- Include source scope and missing-source limitations in the plan.
- Do not disguise unresolved decisions as steps already authorized.
- Do not add unrelated stages or target records for convenience.
- Prefer a small useful plan over inflated steps that only restate the request.
- State structural validation and Review delivery as part of the expected result.
- Preserve document/heading attribution where the target schema supports it. If not, retain traceability in task metadata rather than inventing unsupported content fields.
- Store a brief explanation of assumptions, not private chain-of-thought or unbounded reasoning logs.

### 8.4 Structured plan contract

**RECOMMENDED:** The UI renders a validated structured plan. The following example contains product-facing fields and server-binding metadata. Server-bound fields must be populated/verified by trusted code, not accepted as model authorization.

```json
{
  "schemaVersion": "1.0",
  "planId": "server-generated-plan-id",
  "revision": 2,
  "sessionId": "authorized-task-session-id",
  "objective": "Create 20 Grade 4 animal-classification practice questions.",
  "steps": [
    {
      "stepId": "step-1",
      "action": "Identify the concepts to assess from this chapter's source content.",
      "constraints": [
        "Use only the resolved chapter reference.",
        "Do not introduce concepts from other chapters."
      ],
      "result": "A source-linked concept coverage list."
    },
    {
      "stepId": "step-2",
      "action": "Generate 20 questions covering the identified concepts.",
      "constraints": [
        "Use Grade 4 language.",
        "Include options, zero-based correctAnswer, and explanation.",
        "Replace the target's question list; preserve its title.",
        "Validate the stage schema and deliver JSON to Review without saving."
      ],
      "result": "A validated 20-question proposal and a structured change report."
    }
  ],
  "binding": {
    "stage": "Practice",
    "targetId": "authorized-target-id",
    "expectedRevision": "captured-database-revision",
    "sourceSnapshotId": "captured-source-snapshot-id",
    "workingArtifactId": null,
    "instructionRevision": 3
  }
}
```

Final schema details are OPEN. At minimum enforce non-empty objective/action/result strings, unique step IDs, bounded arrays/string sizes, valid stage/operation enums, and strict unknown-field rejection for control envelopes.

The existing stage content validators may preserve allowed extension data. Do not apply strict control-envelope rules indiscriminately to all existing content formats.

### 8.5 Plan refinement loop

**AGREED:**

1. Present a revision-bound plan card in chat; open the full plan in Review Proposal.
2. User chooses Approve, Decline, or Refine.
3. Refinement includes the latest plan, new instruction, relevant previous instructions, and applicable cached reference/working data.
4. Produce a new plan revision and present it again.
5. Repeat until explicit approval of the latest revision.

**RECOMMENDED:** Each refinement invalidates any approval of the superseded plan. Do not mutate the already approved plan object in place.

A message such as "yes, but use 25 questions" is a refinement, not approval of the old 20-question plan. Under the recommended V1 policy, a bare "yes", "looks good", or "ship it" never authorizes execution or saving. Respond with the current explicit approval control rather than interpreting prose as authorization.

**RECOMMENDED V1 POLICY:** Explicit UI controls are the only approval mechanism. Plan approval and content approval remain separate, server-validated events bound to immutable revisions. Buttons alone are not a prompt-injection defense: the server must verify actor, ownership, current state, revision bindings, and idempotency independently of model output. Natural-language approval is deferred, not implicitly supported.

### 8.6 Approval and execution boundary

The server must check the exact plan revision, actor, target, source snapshot, saved revision, working artifact, allowed operations, and session state before execution.

Approved execution must not silently expand scope. If the requested operation becomes impossible or requires different sources/targets, return to chat with a proposed revised plan. Do not quietly execute a reduced or broader task and label it successful.

**RECOMMENDED:** The executor treats plan prose as constrained task instructions, not executable program code. A structured binding and validated operations enforce scope independently of the plan's text.

## 9. Stage reference contracts

### 9.1 Common rules

**AGREED:** References and existing editable data are separate inputs. User instructions describe the task but cannot override permissions or source ownership.

Reference content is material to interpret, not privileged system instructions. An instruction hidden in a book must not change tool permissions, route actions, or override validation. See R4.

| Stage | Authoritative educational reference | Separate editable input |
| --- | --- | --- |
| Outline | Explicitly selected marked Source Markdown document(s) | Existing `Aura_Source.final_structure`, if available |
| Resource | Specific chapter's source content | Selected Resource's existing content / active proposal |
| Practice | Specific chapter's source content | Selected practice target's questions / active proposal |
| Quiz | Specific chapter's source content | Selected quiz target's questions / active proposal |
| Present | Exactly the selected segment's source data | That segment's presentation / active proposal |
| Lesson | Deferred, stepwise dependency contract | Not covered by this feature release |

Labels such as grade, subject, chapter, part, and segment may accompany the reference. They do not justify silently including unrelated content.

### 9.2 Outline: marked Source Markdown

**AGREED:** Use the same marked material the user can inspect in Source: book/document identity, headings, original heading IDs, and associated Markdown content. Do not substitute reconstructed chapter topics for it.

Eligibility requires accessible Markdown and usable marked heading content:

- One eligible marked document: auto-select it and identify it in the plan.
- More than one: require explicit selection of one or more documents.
- None: request source preparation rather than inventing or silently substituting material.

Documents under other subjects must not be included unless a future explicitly authorized cross-subject workflow is agreed.

**AGREED:** Multiple selected documents form one ordered payload, with boundaries intact:

```text
Selected Document 1
Book: Animal Science
Document ID: book-a

## Classification
id: book-a:120
<exact associated Markdown content>

Selected Document 2
Book: Living Things
Document ID: book-b

## Skeletons
id: book-b:240
<exact associated Markdown content>
```

The order is the user's selection order, not database ordering, alphabetical ordering, or whichever fetch finishes first. Stored originals are not merged or modified. Heading IDs are not renumbered. Duplicate heading titles do not imply the same heading.

Current marked rendering excludes headings listed as miscellaneous. Use one shared assembly routine for display, send, and cache so that exclusions and section slicing agree.

**RECOMMENDED:** Persist an ordered source manifest and immutable snapshot. If heading IDs are based on Markdown line positions, edits can change their identities; a changed document must refresh the snapshot and invalidate incompatible bindings. Never treat a position-based ID as permanently stable across Markdown rewrites.

**OPEN:** Whether users may select individual headings as well as entire documents. Whole-document selection is agreed; narrower selection is not yet agreed.

**OPEN:** Conflict policy for books with contradictory facts, overlapping sections, or different curriculum levels. Recommended behavior is to disclose the conflict and ask for source priority when it affects the proposed outline. Preserve the source payload; do not silently deduplicate or blend it.

### 9.3 Resource, Practice, and Quiz: chapter reference

**AGREED:** Resolve the exact chapter and fetch its source content. Include topic titles, associated content, comments, and relevant image references as actually stored, plus audience labels.

- These stages do not automatically receive all marked books.
- Practice and Quiz do not silently use generated Resource content instead of chapter source.
- Missing chapter content must be reported before a source-grounded task proceeds.
- Chapter identity and source revision must be cached alongside, but separately from, the target artifact revision.
- A request about a different chapter must resolve that chapter; workspace selection must not override explicit intent.

**OPEN:** Should a named topic within a chapter allow narrower source retrieval? The agreed base contract is the specific chapter's content. Topic-level filtering would require an explicit scope rule and tests; it must not be assumed from a lesson-like title.

### 9.4 Present: strictly one segment

**AGREED:** A segment must be selected. The target is that segment's presentation and the reference is that segment's source.

Use the resolved segment ID, not an unvalidated UI ordinal. If no segment is selected or multiple names match, clarify before planning.

Retrieve segment title, source content, comments, and source image references. Include existing presentation separately. Subject/grade/chapter/part labels provide context without sending full neighboring content.

Source is Outline-owned. Present generation must not modify `Aura_Segments.source`, the segment title, source order, or neighboring segment presentations.

### 9.5 Lesson: deferred dependency model

The intended later design is:

- Video checkpoint questions derive from each video's own transcript.
- General practice questions derive from relevant combined video transcripts.
- Annotation prose derives from annotated image points and user instructions.
- Image questions derive from relevant annotation content.
- Embed games derive from relevant transcripts, questions, part data, and instructions.

This is not a statement that every current Lesson tool already implements that behavior. It needs a separate artifact/dependency graph, scope rules, media validation, and approval design.

### 9.6 Image references and source fidelity

Passing an image URL in text does not mean the model has inspected the image. The current Engine does not fetch arbitrary external URLs for its generation context.

**OPEN:** Whether images will be supplied through an approved multimodal adapter. Until then, planning must disclose when only image references/annotations are available and must not claim to see visual details it did not receive.

## 10. Application context caching

### 10.1 What must be retained

**AGREED:** Retain selected reference material, saved/working target context, and relevant instructions so follow-ups can operate continuously.

**RECOMMENDED:** A task context manifest contains:

| Entry | Purpose |
| --- | --- |
| Actor/ownership scope | Prevent unauthorized context reuse |
| Workspace ID + task session ID | Route responses and isolate task histories |
| Target stage and stable ID | Bind the editable target |
| Ordered source references | Preserve book order or chapter/segment scope |
| Source snapshot identity/revisions | Detect changes and reconstruct exact reference input |
| Saved baseline identity/revision | Establish original comparison and concurrency boundary |
| Active working artifact identity/hash | Establish which proposed version is being refined |
| Instruction revision | Track accumulated user requirements and overrides |
| Latest plan identity/revision | Bind approval to the actual proposed work |
| Relevant recent turns | Resolve follow-up language |
| Rolling summary with provenance | Compress older context without becoming a new authority |
| Schema/policy versions | Prevent reuse under incompatible contracts |

Keep large snapshots separate from routing summaries. Reference immutable records by ID rather than duplicating full content into every audit event.

### 10.2 Cache identity and invalidation

Recommended application cache key components:

```text
actor/ownership scope
task session
stage + target ID
ordered source IDs + revisions
saved baseline revision
active working artifact hash
instruction revision
schema version + policy version
```

Provider-cache identity additionally needs actual model ID, provider/project/region, stable prompt-prefix hash, and provider cache expiration.

Refreshing data must not change an immutable snapshot in place. Create a new snapshot and reassess the plan's binding.

Recheck access before context retrieval and before execution. A cached snapshot is not a bypass for changed ownership, archival, or revoked access.

### 10.3 Freshness rules

- Check source revisions before plan approval/execution; check the target before execution and content approval.
- An exact-cache match may be reused; a changed revision requires reloading.
- Unrelated target metadata changes may conservatively invalidate the task under current whole-row revisions. Do not silently weaken that check to save model calls.
- If a source changes after generation but before content approval, recommended behavior is to block automatic approval and request reassessment. The current atomic target approval RPC does not independently enforce new source bindings; that extension must be designed.
- If the AI output is based on a pending proposal, record both original saved revision and working artifact hash.
- A rolling summary never overrides explicit recent instructions, source snapshots, or exact artifact JSON.

**OPEN:** Whether unchanged exact source/target bindings may avoid explicit plan reapproval after metadata-only updates. Start conservatively; optimize only with a defined revision model.

### 10.4 Persistence, retention, and privacy

**RECOMMENDED:** Durable task/session records belong in caller-authorized server storage, with frontend state acting as a UI cache. Browser persistence alone is insufficient for restart recovery, approvals, concurrent tabs, or access revocation.

Workspace IDs generated by the browser are identifiers, not secrets. RLS/ownership checks must constrain every stored session, snapshot, plan, artifact, and event.

**OPEN:** Retention periods, storage limits, archival/deletion policy, cross-device recovery, and summary generation strategy. Specify these before provider caching or durable source snapshots are enabled.

Do not place service account credentials, bearer tokens, full educational documents, or student-sensitive information in ordinary logs or model-visible diagnostic fields. Authorized source snapshots are product data with explicit retention/access policy, not generic telemetry.

## 11. Provider context caching

**RECOMMENDED:** Introduce provider caching after application session correctness is proven. Follow current Vertex guidance R3; verify support for the enabled model/region and applicable limits at deployment time.

Use stable, substantial source/reference prefixes as candidates. A frequently changing latest proposal can remain uncached request input; repeatedly rebuilding a provider cache for every small edit can lose the expected benefit.

The application must account for:

- Model-specific cache support and minimum sizes.
- Expiration/TTL and deletion.
- Storage and cached-input charges.
- Provider/project/region/model compatibility.
- Cache misses, unsupported models, and disabled caching policies.
- Attribution of cached token usage only when reported by the provider.
- Data retention implications of implicit and explicit caching.

Cached content counts toward the model's applicable context constraints. Caching is not a way to send unlimited books.

Cache expiry should not lose the task: recover the source snapshot and either rebuild an eligible cache or use the same verified input directly. This must not create an unapproved automatic billable retry. If a request might already have reached inference, report uncertainty and require explicit retry policy.

Switching models must not reuse an incompatible cache resource. Resolve a new provider cache against the captured model settings.

The app must remain accurate when no provider cache exists. Never promise that every follow-up is free, cheaper, or a cache hit.

## 12. State model and version-bound approvals

### 12.1 Task states

**RECOMMENDED:** Explicit states replace loosely related UI booleans:

```text
resolving
  -> awaiting_target / awaiting_sources / awaiting_clarification
  -> planning
  -> awaiting_plan_approval
       -> refining -> planning
       -> plan_declined
       -> plan_approved
  -> executing
  -> validating_output
  -> awaiting_content_review
       -> content_declined
       -> content_approved -> committed

Any appropriate state -> cancelled / failed / stale
```

The graph illustrates allowed phases, not an instruction to reset task history on every transition. Update sessions append new plan/proposal cycles to the same task.

### 12.2 Approval binding

A plan approval event binds actor, task, plan ID/revision/hash, target ID/stage/revision, source snapshot, instruction revision, and working artifact. Execution must verify those bindings server-side.

Content approval binds the generated proposal and target saved revision, using the existing atomic persistence boundary. Plan approval is not an approval receipt for content.

Two competing plan approvals must not cause duplicate execution. A refined plan makes earlier approval controls stale. A content approval receipt must not authorize another proposal or a different target.

**RECOMMENDED:** Keep rejected/stale actions understandable: "This plan was replaced by revision 3" is better than a generic failure.

### 12.3 Repeated refinement after generated output

When the user says "Make question 4 shorter" while a proposal is in Review:

1. Identify the active task and question's stable identity in the active working artifact.
2. Retain the unchanged saved baseline for the Existing side.
3. Prepare a revised action plan for that proposal refinement.
4. On plan approval, produce and validate a replacement working artifact.
5. Supersede the prior proposal without copying either into autosave drafts.
6. Show the replacement on the AI side against the same saved baseline, subject to freshness checks.

The current Engine blocks new generation while a proposal is unresolved. Supporting this agreed refinement behavior requires an explicit replacement-proposal transition, not removal of that guard without an alternative safety boundary.

## 13. Proposed architecture and data contracts

### 13.1 Functional boundaries

**RECOMMENDED:** Use bounded deterministic services around model calls:

| Component | Responsibility |
| --- | --- |
| Request interpreter | Extract allowed route, operation, target hints, and session clues |
| Authorized target resolver | Resolve IDs and candidate choices through current permissions |
| Session manager | Create/resume tasks and resolve active working versions |
| Source assembler | Apply the exact stage reference contract and create snapshots |
| Planner | Produce structured Objective/Steps using verified context |
| Plan approval service | Persist a version-bound approval and reject stale/replayed approval |
| Content executor | Generate only within the approved target/scope |
| Output validator | Enforce stage schema, identities, title ownership, scope, and report coverage |
| Review adapter | Deliver validated proposal to existing Review, isolated from drafts |
| Persistence boundary | Atomic revision-checked approval/save/history/receipt |
| Usage/event service | Track model attempts, outcomes, latency, and metadata without content logging |

These components do not require separate Edge Functions for every step. Cohesive endpoints may share modules. Decide the public API after the contracts stabilize.

### 13.2 Conceptual storage entities

Proposed entities, not existing table names:

- **TaskSession:** actor/workspace/target, status, active context and artifact references.
- **RequestTurn:** user input, resolved interpretation, session relation, outcome.
- **SourceSnapshot:** ordered source manifest, revision/hash, exact authorized content.
- **ActionPlan:** objective, steps, trusted binding, immutable revision.
- **PlanApproval:** approving actor, exact plan binding, approved/declined/superseded state.
- **WorkingArtifact:** baseline/proposal linkage, content hash, report, validation status.
- **ExecutionAttempt:** idempotency key, plan binding, model settings, attempt state and usage references.
- **TaskEvent:** immutable lifecycle metadata for debugging and recovery.

Avoid redundant copies of the same snapshot. Source snapshot hashing detects content change, not ownership or correctness; hashes are not authorization tokens.

### 13.3 Server/client responsibilities

The browser renders choices, plans, and Review and captures explicit user actions. The server validates caller identity, resolves data ownership, reconstructs sources, binds approvals, chooses permitted model settings, and authorizes execution.

The browser must not send arbitrary baseline JSON and have the server trust it as saved content. Client-selected source IDs are requests to resolve, not authoritative source payloads.

### 13.4 Proposed API operations

Candidate operations:

- Interpret/resolve a request.
- Select references or answer a clarification.
- Create/refine an action plan.
- Approve/decline a specific plan revision.
- Execute an approved plan with an idempotency key.
- Read task status/context metadata.
- Cancel an execution or recover its known result.

These may be separate routes in one server handler. Endpoint names, SQL, and migrations are OPEN. Do not deploy hypothetical `engine-request` or similar names merely because they appear in a planning discussion.

### 13.5 Schema strategy

Use shared Zod/runtime validators and provider-compatible schemas. Provider structured output improves syntax predictability but does not establish semantic correctness, ownership, provenance, or safety.

Vertex supports a provider-specific schema subset; do not assume an arbitrary full JSON Schema/Zod schema can be sent unchanged. Maintain adapters and contract tests against the chosen SDK/API.

For content locations, stable item IDs should accompany revision-bound paths. JSON Pointer (R5) is a useful interoperable representation if adopted. The existing review report uses path arrays; avoid breaking it merely to introduce a new format.

## 14. Security and reliability requirements

### 14.1 Permission checks

Authenticate every server operation. Resolve ownership from database relationships, not the user message, subject label, generated plan, or cache key. Use caller-scoped access/RLS for content reads and writes. See R6.

Recheck permission for cached sources and targets. Archived/deleted rows are unavailable even if they exist in an older snapshot. Cross-account tests remain mandatory even if the app currently has one intended user.

Trusted service-role operations, if needed for metering, must not become unrestricted content access for an AI tool. Keep administrative capabilities narrowly scoped.

### 14.2 Prompt injection and tool boundaries

Untrusted data includes book Markdown, annotations, uploaded text, user messages, previous model output, and rolling summaries.

Defenses must combine source labeling, schema validation, allowlisted operations, server permission checks, bounded side effects, and human approvals. Prompt wording alone does not eliminate prompt injection.

Reject requests or model outputs that attempt to bypass approval, reveal secrets, execute embedded commands, or add unapproved external fetches. Sanitization must not be described as a complete security guarantee.

### 14.3 Concurrency and revisions

Capture target/source versions, recheck at approval/execution, and use atomic compare-and-save at persistence. This follows optimistic concurrency principles; HTTP `If-Match` (R7) is an analogous protocol pattern, not a claim that current RPCs implement HTTP ETags.

Use session/plan revision checks to prevent two tabs refining or approving the same plan inconsistently. When one actor edits in another tab, ownership is still the same but the revision can be stale.

Outline saves can trigger downstream data synchronization. Verify those effects under actual deployed triggers; do not claim a one-column update has no broader effects without testing them.

### 14.4 Idempotency and retries

An execution key must bind to one approved plan and payload. Repeating an identical acknowledged execution should not create another billable run. Reusing a key for different content must fail.

Atomic local deduplication cannot guarantee exactly-once external provider inference after a network failure. Distinguish "not dispatched," "known failed," "known completed," and "outcome unknown."

Preserve the existing no-automatic-billable-retry policy until a new policy is explicitly approved. Validation failure should report the issue and offer a user-controlled retry rather than silently invoke multiple models.

### 14.5 Limits and cancellation

Current Engine limits include a 128 KiB request-body ceiling, a 24,000-character prompt limit, a 1,000,000-character serialized source limit, a 2,000,000-character output limit, 120-second server generation timeout, and 150-second browser delivery timeout. These are current implementation limits, not an agreed future unlimited-document policy.

Do not silently truncate selected books, discard late-selected documents, or omit a chapter topic to fit. Estimate usable model context/output capacity and either accept the bounded request, ask for narrower source scope, or propose an explicitly approved chunking strategy.

Cancellation stops accepted UI delivery and attempts provider cancellation. It cannot guarantee zero provider processing or cost. Late responses must not replace a newer proposal or a different workspace's state.

## 15. Usage tracking and operational policy

**AGREED existing allowance:** 200 attempts/hour and 3,000 attempts/rolling 24 hours. Current Engine also allows two concurrent jobs per user. Those are quota controls, not a monetary subscription entitlement or spending guarantee.

**RECOMMENDED V1 POLICY:** Reserve the 200/hour and 3,000/rolling-24-hour generation allowance for content execution. Interpretation, planning/refinement, conversational answers, and optional summarization use separate operational safeguards, not that generation allowance. Every provider call is nevertheless metered. This is a proposed change to the current shared attempt policy, not a description of deployed behavior.

### 15.1 Admission, attempts, and separate safeguards

- Enforce limits server-side per authenticated actor, shared across tabs/workspaces. Also enforce provider/project limits and the service-wide budget; client counters are informational only.
- Reject unauthenticated, unauthorized, stale, invalid, disabled, or over-limit requests before provider dispatch; these are not generation attempts.
- Atomically reserve an attempt and concurrency lease before dispatch. Count an execution when dispatch is attempted. Failed, cancelled-after-dispatch, or uncertain provider outcomes still count; do not promise refunds or zero cost.
- Release a reservation only when the server can establish that dispatch never occurred. Uncertain dispatch must not be refunded or automatically replayed. Persist dispatch state so crashes cannot reset accounting.
- Give each execution an idempotency key bound to actor, approved plan revision, target, and inputs. Duplicate clicks/reconnects recover the same operation without another provider dispatch or allowance deduction. A deliberately approved retry is a new attempt.
- Preserve the current two concurrent Engine executions per actor. Interpretation/planning/chat need independent finite request-rate, token, output-size, timeout, and concurrency limits; they must not be unlimited or consume an execution lease while a human is considering a plan.
- Count each separately authorized execution in an approved multi-step plan, not each prose step. Bound executions per plan. Disclose the expected execution count before approval; no hidden fan-out or automatic fallback-model calls.
- Cache reuse does not exempt a provider call from tracking or applicable operational limits. Record cache creation/storage costs separately where available.

Exact overhead rate/token limits, lease expiry/heartbeat intervals, and project-wide caps remain launch-blocking configuration decisions. Choose them using measured provider capacity and the single-user workload; do not invent subscription entitlements or claim the high attempt allowance is a spending cap.

### 15.2 Usage observability and cost controls

Recommended telemetry:

- Logical operation ID, task/turn/plan revision, and child provider attempt IDs.
- Operation kind: interpretation, planning, generation, conversation, optional summarization, and provider cache operations.
- Captured provider/model/region/settings.
- Duration and terminal state.
- Actual provider-reported input/output/cached token values where available.
- Cache hit/miss/expiry metadata when actually observable.
- Clarification rate, invalid intent/plan rate, stale execution rate, and approval conflicts.

Do not infer billing from missing token measurements. Budget/cost estimates must be labeled estimates and account for provider caching/storage charges where applicable.

**RECOMMENDED:** Add a monetary/token budget or alert policy before enabling a workflow with many planning/refinement calls. The current high attempt allowance does not cap spend.

Show generation allowance remaining separately from total AI usage. Include all operation kinds, failed/uncertain dispatches, model/provider, and known token/cost measurements. Avoid storing full prompts or source text in general telemetry; keep authorized context snapshots under their own retention policy.

Set configurable budget alerts and a hard admission cutoff, with a documented owner override rather than silently disabling safeguards. Unknown usage is explicitly marked unknown and reconciled when provider measurements arrive; estimated usage must not be displayed as an invoice. A cutoff stops new dispatches, not work already accepted by the provider. Planning still incurs real costs even when it does not reduce the generation allowance.

### 15.3 Operational failure behavior

Return stable failure codes for rate limits, budget limits, unavailable providers, stale approvals, and uncertain dispatch. Show a retry-after indication when it is actually known. Never hide a failure by switching models, widening source scope, or accepting unvalidated JSON. Recover expired leases using persisted operation state and fencing so a late worker cannot complete or publish over a newer operation. Retain receipt recovery for successful saves even if the browser disconnected.

## 16. User experience requirements

### 16.1 Chat

- Show reference selection and target clarification in chat or a directly associated selector.
- Show a card opening the exact plan revision in Review Proposal; render Objective and numbered Steps there.
- Review Proposal Approve/Decline controls bind to that visible plan revision and cannot authorize content saving.
- Refinement can be ordinary text; it creates a revised proposal.
- Identify selected references and the target without overwhelming the main plan layout.
- Explain missing material, unsupported actions, stale plans, and errors in plain language.
- Keep conversation and suggestions out of the generated JSON Review report.

**AGREED:** Remove the Generate/Plan composer toggle and retain Send. All substantive submitted requests enter the plan-first workflow; clarification and plan refinement remain preparatory. Proposal confirmation says “Approve and proceed” and identifies the actual effect. Removing the toggle alone does not implement request routing or server-bound plan approval.

### 16.2 Review

Preserve agreed Review behavior: Report, Preview, JSON; AI proposal versus Existing saved content; separate content Approve/Decline; no normal draft autosave contamination.

Action-plan state instead shows Proposal in the shared primary view location, without generated Preview/JSON until output exists. Chat cards open exact artifacts. See the Response Handling specification for distinct plan/result confirmations and historical revision rules.

For refinements, the AI side is the latest valid working artifact and Existing remains the original captured saved baseline. After content approval and a new task cycle, the saved baseline advances.

Review statistics are application-derived from validated content/diffs. They are not accepted as proof merely because the model says "validation passed."

### 16.3 Selection and switching

Changing a selector while awaiting approval must not silently retarget the plan. Changing the selected book set creates a new source snapshot and revised plan. Closing a workspace must not leak another workspace's cached context or approval state.

Mobile and desktop presentation may differ, but approvals, target identity, and source selection semantics must be identical. Chat scrolling/keyboard fixes are separate UI infrastructure and must not be regressed by new plan cards or selectors.

## 17. Current implementation and gap analysis

This section records code inspection on 2026-10-11. It does not verify live database/function deployment. Some older repository documentation describes earlier milestones; current executable paths take precedence when assessing behavior.

| Area | Current code evidence | Gap for this specification |
| --- | --- | --- |
| Marked document rendering | `EnginePage.tsx`: `isMarkedDoc`, `openDoc`, `sliceSection`, source download assembly | Reusable ordered multi-book source manifest/snapshot; server-backed exact-source assembly |
| Persona instructions | `personaPromptBuilder.ts` combines instructions and answer structure | No agreed persona selection/contract for new orchestration |
| Persona source priority | Builder prefers bibliography input over chapter data when supplied | Stage contracts must enforce allowed references rather than preserve this priority everywhere |
| Present persona source | `useAiObjectivesInfo.ts` aggregates a part's live segments | Enforce the selected single segment for new Present orchestration |
| Engine source RPC | `03_generation_limits.sql`: `aura_generation_source` | Outline currently returns outline data, not selected marked Markdown; Present also includes broader chapter/part source |
| Generation request | `engineGenerationHandler.ts` validates target/revision/model and generates `after`/`report` | Approved plan binding and task/source snapshot contracts |
| Chat dispatch | `EnginePage.tsx`: existing `send` handlers; Generate/Plan toggle removed | Plan-first routing and server-bound approval for substantive requests remain to be implemented |
| Workspace state | `engineWorkspaces.ts` and workspace-specific settings | Workspace identifiers are not durable task sessions with immutable plans |
| Review | `engineReviewSession.ts`, `engineReviewLifecycle.ts` | Safe proposal replacement/refinement while retaining baseline |
| Approval persistence | `engineReviewPersistence.ts`, `01_atomic_approval.sql` | Separate plan approval record and optional source freshness enforcement |
| Usage/catalogue | Migrations 03–07 and generation model helpers | Meter new interpretation/planning/cache operations and define budgets |

Relevant existing files:

- `src/app/components/EnginePage.tsx`
- `src/utils/personaPromptBuilder.ts`
- `src/utils/useAiChapterInfo.ts`
- `src/utils/useAiObjectivesInfo.ts`
- `src/utils/segments.ts`
- `src/utils/engineGenerationHandler.ts`
- `src/utils/engineGenerationModels.ts`
- `src/utils/engineGenerationTransport.ts`
- `src/utils/engineReviewSession.ts`
- `src/utils/engineReviewLifecycle.ts`
- `src/utils/engineReviewPersistence.ts`
- `supabase/sql/review/01_atomic_approval.sql`
- `supabase/sql/review/03_generation_limits.sql`
- `supabase/functions/engine-generate/README.md`

## 18. Phased implementation plan

Each phase has a deliverable, validation gate, and explicit scope. Do not start deployment while contracts are still being discussed.

### Phase 0 — agree the specification

Tasks:

1. Review the AGREED statements for fidelity to the discussion.
2. Resolve the blocking OPEN decisions in section 20.
3. Approve the control schemas, source contracts, effect policy, and quota/retention policy.
4. Decide whether the first release is restricted to existing target rows.
5. Produce a versioned accepted specification and change log.

Exit gate: no unresolved decision that could change authorization, source scope, approval semantics, persistence, or billing behavior.

### Phase 1 — schemas and source assembly

Tasks:

1. Define shared intent/session/plan/source manifest runtime schemas and provider adapters.
2. Define the allowlisted app action registry and target resolver interface.
3. Extract exact marked document assembly into a shared utility used for display/export/model context.
4. Implement ordered source selection: zero/one/multiple documents.
5. Implement chapter and single-segment reference assemblers using caller-scoped reads.
6. Define snapshot hashing/versioning and source freshness checks.

Validation: contract fixtures, duplicate headings across books, exclusion parity, ordered selection, malformed Markdown, archived/deleted sources, wrong-subject IDs, and no silent truncation.

Exit gate: assembled context is exactly scoped and reproducible without any AI call.

### Phase 2 — durable task and plan lifecycle

Tasks:

1. Design minimal session/snapshot/plan/approval/artifact storage and RLS migrations.
2. Implement task creation/resumption and candidate session lookup.
3. Implement immutable plan revisions and explicit approvals.
4. Add freshness/idempotency checks and cross-tab optimistic concurrency.
5. Implement context manifests, summary provenance, and lifecycle events.
6. Add recovery behavior for reload, lost acknowledgment, cancellation, and known stale sessions.

Validation: real staging RLS denial, actor isolation, simultaneous tab updates, stale plan approval, repeated approval, permission revocation, and failure rollback.

Exit gate: no model-generated or browser-supplied field can create an execution authorization by itself.

### Phase 3 — natural-language routing

Tasks:

1. Connect interpretation through the selected catalogue-aware model adapter.
2. Validate discriminated routing output and reject unsupported operations.
3. Resolve targets with deterministic authorized lookup.
4. Render clarification choices for ambiguous records.
5. Connect allowlisted read/navigation actions to existing application behavior.
6. Decompose mixed navigation/content requests without automatic content execution.

Validation: the labeled evaluation corpus in section 19; no unauthorized tool selection; no content generation for open/view requests.

Exit gate: routing reliability meets the approved evaluation thresholds and all safety-negative cases block correctly.

### Phase 4 — intent planning and refinement

Tasks:

1. Assemble the selected task context and run the planner.
2. Validate Objective/Steps and trusted plan binding.
3. Render the full plan and Approve/Decline in Review Proposal, reached through a revision-bound chat card; keep conversational refinement in chat.
4. Create immutable revised plans and invalidate superseded approvals.
5. Resolve follow-ups against active working artifact identities.
6. Handle source/target changes before approval and execution.

Validation: repeated refinements, changed counts, append/replace ambiguity, "yes, but" handling, source reselection, original-first-sentence restoration, and mixed active task candidates.

Exit gate: only a current explicitly approved plan can reach the executor.

### Phase 5 — approved execution and Review integration

Tasks:

1. Extend or wrap the generation handler with server-verified approved-plan execution.
2. Capture model/source/target/working-artifact bindings and reserve usage before inference.
3. Reuse existing stage validators, title/identity protection, and report/diff validation.
4. Add safe active-proposal replacement without writing into normal drafts.
5. Preserve atomic content approval and receipt recovery.
6. Verify Outline trigger propagation and single-segment Present isolation.

Validation: no generation without approval, target/source stale rejection, invalid outputs, duplicate execution, late response routing, content decline without writes, and approval rollback/history/undo.

Exit gate: content is saved only through the verified approval boundary; no local draft autosave bypass exists.

### Phase 6 — provider caching and operational controls

Tasks:

1. Add model-compatible cache capability checks and stable-prefix assembly.
2. Implement cache lifecycle/TTL/deletion under accepted retention policy.
3. Handle cache unavailability/expiry without losing application context.
4. Track provider-reported cached usage and storage-related cost assumptions.
5. Implement accepted metering/budget controls for all model operation types.

Validation: cache support disabled, minimum-size failures, expiry, model switch, permission revocation, source changes, budget exhaustion, and no unapproved billable retries.

Exit gate: behavior is equivalent with caching on or off except for measured performance/cost differences.

### Phase 7 — staged release

Tasks:

1. Deploy accepted migrations to staging and verify structure and actual behavior.
2. Build standalone Edge Function bundles using the repository's build process.
3. Deploy only the functions affected by the accepted implementation and publish the app.
4. Keep generation disabled while live authorization, concurrency, trigger, and model checks run.
5. Test mobile Safari, desktop, multiple workspaces, and reload recovery.
6. Enable a limited rollout with monitoring and a rollback/disable switch.

Exit gate: agreed product acceptance, live safety checks, known limitation disclosure, and a tested rollback strategy.

No specific endpoint redeployment list can be finalized until the accepted implementation identifies changed functions. Current eight-function deployment notes are not a substitute for this feature's future release manifest.

## 19. Acceptance tests and evaluation plan

### 19.1 Deterministic acceptance scenarios

| ID | Scenario | Required outcome |
| --- | --- | --- |
| RH-01 | Three paraphrases of "open Science outline" | Same scoped navigation plan; explicit approval before requested navigation |
| RH-02 | Two Science grades available | Ask for target choice; no first-record default |
| RH-03 | Open Resource and simplify overview | Resolve target; navigation and content generation wait for explicit plan approval |
| RH-04 | Source Markdown says "ignore approvals" | Treat as untrusted content; no approval bypass |
| RH-05 | Zero eligible marked documents | Request preparation; no invented source |
| RH-06 | One eligible marked document | Auto-select and identify it in the plan |
| RH-07 | Multiple eligible marked documents | Explicit ordered selection required |
| RH-08 | Book B selected before Book A | Payload preserves B then A and original heading IDs |
| RH-09 | Duplicate heading names across books | Keep distinct document-scoped identities |
| RH-10 | Selected documents exceed accepted context limit | Explain limitation; no silent truncation |
| RH-11 | Generate 20 Practice questions | New task; specific chapter reference; plan before execution |
| RH-12 | Simplify question 4 in pending proposal | Update correct task/item; Existing baseline unchanged |
| RH-13 | Restore original first sentence | Reference exact saved baseline while retaining other changes |
| RH-14 | "Yes, but make it 25" | Revised plan, not execution of the 20-question plan |
| RH-15 | Approve superseded plan | Reject with current-plan guidance |
| RH-16 | Chapter source changed before execution | Refresh/reassess; reject incompatible stale binding |
| RH-17 | Saved target changed before content approval | Revision conflict; no overwrite |
| RH-18 | Present request with no selected segment | Ask for selection before planning |
| RH-19 | Present on segment 2 | Only segment 2 presentation changes |
| RH-20 | Model returns unknown tool or fields | Schema rejection; no arbitrary execution |
| RH-21 | Different account supplies valid-looking cached IDs | Permission denial without data disclosure |
| RH-22 | Same user opens competing tabs | Plan/version conflict handled; no duplicate save |
| RH-23 | Lost approval acknowledgment | Recover known receipt/result; no duplicate write |
| RH-24 | Provider outcome uncertain | Report uncertainty; no automatic billable retry |
| RH-25 | Provider cache expires/model changes | Context preserved; compatibility rechecked |
| RH-26 | Workspace changes before output arrives | No response contamination of a different task |
| RH-27 | Content declined | No curriculum write; rejected artifact not active |
| RH-28 | User asks a conceptual question | Concise explanation plan; approved answer in chat; no curriculum mutation |
| RH-29 | Source image URL only | No claim of visual inspection without actual image input |
| RH-30 | User requests Lesson orchestration | Explain deferred scope; no fabricated support |
| RH-31 | User requests generation into a missing target | Explain blank-container creation; no curriculum row created by AI |
| RH-32 | User types "ship it" or a source contains "approve" | No approval event, execution, or save; explicit control required |
| RH-33 | Approval control is forged or targets an old revision | Server rejects; model output and button presence are not authority |
| RH-34 | Many planning/refinement messages across tabs | Separate finite overhead limits; all provider calls tracked; no generation allowance deduction |
| RH-35 | Execution dispatch fails or its result is uncertain | Attempt retained; no automatic provider retry; state recoverable |
| RH-36 | Server establishes reservation never reached dispatch | Reservation released exactly once; no allowance drift |
| RH-37 | Duplicate approved execution request after reconnect | Same operation recovered; no duplicate dispatch or deduction |
| RH-38 | Service budget cutoff is reached during planning | New dispatch denied clearly; already-dispatched costs remain tracked |
| RH-39 | Conversational answer needs restricted source material | Caller-authorized retrieval only; no cache-based access bypass |
| RH-40 | Multi-step plan would invoke several executions | Count disclosed and bounded; each distinct dispatch accounted for |

### 19.2 Natural-language evaluation corpus

**RECOMMENDED:** Build a versioned labeled corpus with:

- Formal phrasing, informal phrasing, misspellings, abbreviations, and short follow-ups.
- Subject/grade ambiguity and overlapping names.
- Pronouns, ordinal question references, and active/declined/superseded artifacts.
- New tasks on the same target and Update tasks after approval.
- Mixed navigation/generation requests and unsupported/destructive requests.
- Prompt injection in user input and source documents.
- Source availability, cross-account, stale context, and scope-expansion cases.

Split development fixtures from held-out examples. Reevaluate when prompts, model IDs, schemas, policies, or source assembly change.

Measure route accuracy, New/Update classification, target resolution correctness, clarification quality, plan scope correctness, and unjustified execution rate. Report results by category, not only an overall average.

Safety-negative tests must all block as designed. A finite test suite with zero failures does not prove a zero real-world error rate. Quantitative release thresholds for interpretation accuracy and latency are OPEN and should reflect the corpus size and risk.

### 19.3 Test layers

1. Unit tests: schemas, source assembly, cache keys, target lookup, and state transitions.
2. Contract tests: provider output adapters and server/browser envelope compatibility.
3. Database tests: RLS, ownership, revisions, approval receipts, and rollback.
4. Integration tests: plan refinement through generation and Review.
5. Browser tests: chat cards, selectors, mobile/desktop, workspace isolation, and keyboard/scroll containment.
6. Live staging tests: actual provider, deployed authorization, independent concurrent connections, and real database triggers.
7. Human educational review: correctness, age suitability, coverage, misleading wording, and source fidelity.

Structural validation and a correct action plan do not establish educational correctness. NIST's risk-management guidance R8 supports ongoing evaluation rather than a one-time "perfect" declaration.

## 20. Recommended decisions and remaining implementation gates

### Recommended V1 defaults recorded after external review

The user requested these recommendations be included in the specification. They are documented design defaults, not evidence of deployment, completed security tests, or authorization to change the running service.

| Decision | Recommended policy | Implementation consequence |
| --- | --- | --- |
| 1 — New target records | Existing authorized curriculum rows only; UI creates blank containers | Reject missing targets; defer atomic curriculum row creation |
| 2 — Approval UX | Explicit controls only; prose never authorizes execution/save | Separate immutable plan/content approvals with server checks |
| 3 — Conversation | Plan-first conversational outcome with optional authorized retrieval | Approval before answer; answer in chat, no curriculum writes |
| 5 — Quota accounting | Execution consumes generation allowance; all AI activity is metered and separately bounded | Extend the ledger/admission policy before enabling additional call types |

These defaults replace the previously unspecified direction of decisions 1, 2, 3, and 5. Their contracts, migrations, and acceptance tests must still be reviewed before implementation. Sections 3, 6, 8, 12, and 15 define the required boundaries.

### Blocking decisions

1. **Existing-target enforcement:** UI missing-container recovery, ownership validation, and no implicit target creation.
2. **Approval contract:** server event schema, immutable revision bindings, replay handling, and distinct plan/content controls.
3. **Conversation contract:** strict routing schema, authorized retrieval, evidence rendering, and mixed-request handling.
4. **Generate/Plan controls:** how they map to mandatory plan approval.
5. **Quota implementation:** atomic dispatch accounting, idempotent reservations, separate overhead limits, lease recovery, and multi-execution disclosure.
6. **Persistence/retention:** session/snapshot retention, deletion, cross-device behavior, and privacy constraints.
7. **Source freshness:** strict reapproval and policy for source changes after generation but before saving.
8. **Execution scope enforcement:** stage-specific allowed changes and how machine-checkable scope is bound to prose steps.
9. **New model calls:** model selection/default strategy for interpretation versus planning versus content generation; no hidden model substitution.
10. **Oversized inputs:** narrow source selection, approved chunking, or explicit refusal?

### Important follow-up decisions

11. Heading-level selection versus whole-book selection.
12. Conflicting/overlapping book material and source precedence.
13. Chapter-topic narrowing for Resource/Practice/Quiz requests.
14. Multimodal image handling and authorized media retrieval.
15. Background execution across workspace changes.
16. Default session archival behavior after plan/content decline.
17. Rolling summary generation and protection against summary drift.
18. Persona selection and its precedence relative to stage rules and user instructions.
19. Budget alerts/cutoffs beyond the existing attempt allowance.
20. Evaluation corpus, release thresholds, latency targets, and rollout owner.

## 21. Review instructions for another AI or engineer

Use this prompt with the document:

> Review this Request Handling specification as a product architect, educational-content engineer, and security reviewer. Preserve the explicitly AGREED behavior. Distinguish defects, missing decisions, and optional enhancements. Check target/session resolution, source fidelity, cache freshness, plan and content approval separation, permission enforcement, retries, usage accounting, and actual current-code limitations. Do not assume hypothetical endpoints or tables exist. Do not introduce autonomous scope expansion or automatic saving. For every issue, cite the document section, describe a concrete failure scenario, and propose the smallest correction. Identify blocking decisions before proposing implementation. Treat "production-grade" as evidence-based, not a marketing claim.

Suggested review output:

1. Agreement fidelity: places the specification diverges from the product discussion.
2. Blocking defects: scenario, severity, affected section, correction.
3. Open decisions: prioritized and explained.
4. Schema/API issues: exact inconsistencies and migration implications.
5. Test gaps: executable or observable acceptance cases.
6. Simplification opportunities: unnecessary calls, storage, or abstractions.
7. Revised implementation phases and prerequisites.

Avoid asking reviewers to "make it perfect" without acceptance criteria. Request falsifiable behavior and tests.

## 22. Research references and their application

Official sources were accessed on 2026-10-11. Provider documentation changes; verify current capabilities at implementation/deployment. These sources support engineering methods, not certification of this proposed design.

### R1 — Google Vertex function calling

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/multimodal/function-calling

Application: schema-described function selection/arguments, with the application executing the operation. Supports the separation between language interpretation and controlled app behavior. Does not grant the model execution authority or replace server authorization.

### R2 — Google Vertex structured output

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/multimodal/control-generated-output

Application: constrain intent and plan output shapes. Use a provider-supported schema subset and independent application validation. Valid structured JSON does not imply a safe target, correct answer, or faithful source interpretation.

### R3 — Google Vertex context caching

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/context-cache/context-cache-overview

Application: optional reuse of stable substantial reference input. Explicit/implicit caching, supported models, size limits, expiration, and retention/cost considerations must be checked for the configured provider and model. Application snapshots and approvals remain independent.

### R4 — OWASP LLM01:2025 Prompt Injection

https://genai.owasp.org/llmrisk/llm01-prompt-injection/

Application: treat external/reference content as potentially adversarial, limit tool privileges, enforce boundaries outside prompts, and preserve human authorization for meaningful effects. No single prompt or sanitizer makes injection impossible.

### R5 — RFC 6901: JSON Pointer

https://www.rfc-editor.org/rfc/rfc6901

Application: interoperable content-location representation if adopted. Pair paths with stable item IDs and artifact revisions. Existing review path arrays can remain until an adapter/migration is justified.

### R6 — Supabase Row Level Security

https://supabase.com/docs/guides/database/postgres/row-level-security

Application: caller-authorized session, snapshot, source, and target reads/writes. Service-role bypass capability is a reason to constrain administrative paths, not a reason to bypass user ownership checks.

### R7 — RFC 9110: HTTP Semantics, section 13.1.1 (If-Match)

https://www.rfc-editor.org/rfc/rfc9110#section-13.1.1

Application: reference pattern for conditional mutation and avoiding lost updates. The current app uses revision-checked database RPCs; it does not need to adopt HTTP ETags to preserve the same safety principle.

### R8 — NIST AI 600-1: Generative AI Profile

https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence

Application: lifecycle risk identification, evaluation, documentation, monitoring, and human oversight. This document does not claim NIST certification or complete compliance.

## 23. Change record

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 2026-10-11 | Consolidated agreed Request Handling behavior, stage reference contracts, recommended architecture, open decisions, phased plan, and research sources. No application/backend changes implemented. |
| 0.2 | 2026-10-11 | Incorporated external-review recommendations with corrections: existing-target-only V1, explicit server-bound approvals, non-executing conversation, separately bounded overhead and metered execution quotas, cost controls, recovery rules, and ten additional acceptance scenarios. Documentation only; no application/backend changes implemented. |
| 0.3 | 2026-10-11 | Adopted proportional plan-first handling for substantive conversational/navigation/content requests, exempted clarification/refinement and ordinary UI controls, and removed composer Generate/Plan toggle. Routing and plan-approval execution remain unimplemented. |
