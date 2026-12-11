# External File Handling

Version: 0.4 — detailed design draft
Date: 2026-10-11  
Product: Forge Furnace / Content Engine  
Status: agreed attachment workflow documented; implementation and configuration pending

## 1. Purpose and relationship to orchestration

This specification defines the attachment workflow used before or during Request Handling. It complements `docs/REQUEST_HANDLING_SPEC.md` and `docs/CONTEXT_SESSION_MANAGEMENT_SPEC.md`. It does not assign a new feature number; Response Handling is Feature 3, and the proposed Feature 4 execution contract is documented in `docs/APPROVED_PLAN_EXECUTION_SPEC.md`.

Response presentation is now defined in `docs/RESPONSE_HANDLING_SPEC.md`: the full attachment-informed action plan opens in Review Proposal from a revision-bound chat card. Generated results open Review Report/Preview/JSON through their own cards. Clarification and refinement remain conversational; plan approval and content approval stay separate.

The objective is to let a user upload external material, describe what they want, clarify only missing details, and incorporate the material into a scoped action proposal. A file may guide structure, provide primary content for selected items, supply a worked problem, or support discussion. Uploading it does not authorize generation, import, source replacement, or saving.

Labels:

- **AGREED:** explicitly established during the attachment discussion.
- **RECOMMENDED:** proposed implementation/safety detail requiring review.
- **OPEN:** a decision required before implementation or release.

Normative MUST/MUST NOT rules apply to the adopted design, not a claim that the app already implements them. No code, SQL, provider cache, storage resource, or deployment is introduced by this document.

## 2. Agreed user flow

**AGREED:** The user can attach a file, optionally write instructions, and send it. Normal text entry is not permanently disabled merely because a file is attached.

```text
Attach file(s) + optional instructions → Send
  → validate and prepare supported material
  → identify intended role using request + active context + file
  → ask relevant questions only about unresolved details
  → record/revise versioned attachment interpretation
  → associate references and apply retention/cache policy
  → create or revise Objective + Steps action proposal
  → explicit plan approval
  → approved execution
  → validated JSON and report in Review
  → separate content approval before saving
```

Under the revised plan-first policy, discussion-only requests receive a concise explanation/evaluation proposal, then an answer in chat after explicit approval. They do not produce an editable curriculum artifact or require content-save approval. Reading/validation/interpretation and necessary clarification can occur before approval as bounded preparation. Clarification answers and plan refinement do not recursively require another plan merely to clarify/revise the pending proposal.

Relevant clarification can temporarily become the main chat interaction, but must support custom answers, cancellation, and “discussion only.” Do not trap the user in fixed yes/no choices or require them to repeat instructions already supplied.

## 3. Three different decisions

Keep these separate:

1. **Use interpretation:** the AI helps identify the file's role, scope, and priority, then clarifies ambiguity.
2. **Reference association and retention:** the app stores the file under policy and links it to a task or explicitly confirmed reusable scope.
3. **Provider caching:** the server independently evaluates Vertex compatibility, context size, expected compatible reuse, TTL, budgets, and cost.

The AI does not get to create arbitrary long-lived provider caches or set unlimited retention. A file can be integral to a task without an explicit Vertex cache. A reusable curriculum can remain in private storage after its paid provider cache expires.

## 4. Supported material and staged scope

**RECOMMENDED:** Initially support PDF, Markdown, plain text, and a bounded set of raster image types through verified parsers/adapters. Image reference use is agreed behavior; exact formats, model support, and launch timing require implementation validation.

| Material | Preparation | Evidence/provenance |
| --- | --- | --- |
| Markdown/text | Decode safely, preserve source text, extract headings | File version, digest, headings and text offsets |
| Text PDF | Direct PDF input through a supported Vertex adapter by default; text extraction optional | Original file version/digest, supplied page range, adapter/model and observed limitations |
| Scanned/mixed PDF | Direct supported PDF input preserving visual evidence; optional OCR if needed | Original/page identity, actual submitted material, uncertainty; OCR provenance only if performed |
| Image | Validate/decode within pixel limits; prepare supported model input | Actual image version and any derivative identity |
| Structured JSON | Treat as an import candidate only when requested | Stage-specific schema validation and import preview |

Do not pretend an unsupported file was read. Do not silently process password-protected PDFs, archives, office macros, executable files, or arbitrary linked URLs. Unsupported material returns an actionable explanation. OCR/vision may incur provider costs and require separate admission; upload alone is not consent to unlimited expensive processing.

### 4.1 Direct PDF first

**AGREED:** For external PDF attachments, direct PDF model input is the default. Do not require a full text-extraction or OCR pipeline merely to discuss or use the document. Mandatory preparation still validates type, size, page-count limits, encryption/support, ownership, and the selected model's PDF-input capability. Structural inspection for validation is distinct from extracting all teaching text.

Store the original privately in R2. The authorized server retrieves it and submits actual PDF data through the verified Vertex adapter. Do not send only its filename, private R2 locator, or unsupported public URL and claim the model received the document. Inline input or a private provider-supported staging mechanism must be selected according to the current API's size/security constraints; exact transport and limits remain implementation gates.

Text extraction/OCR is optional for later searchable text, deterministic retrieval, evidence requirements, accessibility, or inadequate direct interpretation. Do not run expensive fallback processing silently. Explain unreadable or unsupported input and offer a bounded alternative. A scanned PDF is not automatically empty, and direct input does not guarantee accurate reading of every page, diagram, or symbol.

Record full-document versus selected-page submission, any page-range transformation, original/derivative digest, adapter/model version, and limitations. If selected pages are used, preserve their original page mapping and do not imply the full document was read. Provider page references are not proof of exact quotations; verify evidence needed for consequential claims.

This policy applies to external attachments only. It does not replace the established Source stage's marked Markdown, heading IDs, book boundaries, or exact selected-document assembly for Outline. An attached curriculum may guide structure or receive an explicit scoped priority overlay without converting the Source workflow into unmarked PDF input.

## 5. Identity, provenance, and metadata

**RECOMMENDED:** Separate the immutable uploaded asset from its task-specific interpretation. The same file may be structural guidance in one task and a discussion reference in another; do not mutate global file metadata to change both.

### 5.1 Asset record

Store server-generated ID, authenticated owner, original filename as an untrusted display label, verified type, byte length, content digest, private storage locator, processing state, parser/adapter version, upload timestamps, and retention state. Store original bytes separately from extracted text, OCR, thumbnails, or image derivatives; each derivative has its own identity/digest and points to its source version.

Do not use filename, file title, or model-generated label as authorization or a unique key. Do not replace original bytes when the user reuploads a corrected curriculum; create another asset version and rebind affected task references deliberately.

### 5.2 Task reference association

Record at least:

- Asset/derivative IDs and versions.
- Task/manifest binding or conversation-only association.
- Purpose: discussion, structural guidance, primary content, supporting reference, example/problem, or import candidate.
- Scope: exact task/target or identified items; subject/grade for a standing reference.
- Priority: supplements, guides structure, or explicitly replaces a reference within the named scope.
- Relevant instruction/turn provenance.
- Proposed versus user-confirmed interpretation.
- Future-reuse intent and confirmation event where applicable.
- Source/attachment conflicts and clarification state.

Role labels can be combined when justified: a curriculum may guide structure and constrain coverage. Do not flatten these distinct duties into a generic “file attached” flag. Stable item IDs and target IDs are preferable to prose labels such as “the second example.”

### 5.3 Stage-aware interpretation contract

**AGREED refinement:** Interpret attachment role, scope, source relationship, and future-reuse intent using the resolved stage. The user provides natural-language instructions, not a technical metadata form. The system recommends a meaningful interpretation, asks only about missing or ambiguous details, and presents the resulting settings for confirmation/refinement in the action proposal.

The active stage is an interpretation clue, not permission to ignore an explicitly named different target. Resolve the request's actual stage/target first. Discussion-only and explicit import requests remain distinct routes; neither should be forced into a generation role because a stage is selected.

| Stage | Recommended role vocabulary | Permitted task scope |
| --- | --- | --- |
| Outline | Curriculum/structure guidance; coverage requirements; primary teaching material; supporting reference | Selected existing Outline, identified units/topics/headings within it |
| Resource | Concept reference; example/problem image; worked-solution guidance; visual explanation | Selected chapter Resource, identified topic/example/steps |
| Practice | Question material; question-style examples; difficulty/coverage guidance | Selected Practice question set or identified questions |
| Quiz | Assessment blueprint; question material; difficulty/coverage guidance | Selected quiz or identified questions |
| Present | Visual reference; explanation material; presentation-style guidance | Selected segment only, optionally identified items within its presentation |
| Lesson | Separate media/dependency contract | Deferred; no fabricated new orchestration support |

These are recommended UI/domain labels, not finalized database enum names. Map them through a versioned stage-specific schema to canonical roles. Do not introduce arbitrary model-defined role strings as executable controls. Supporting reference and discussion-only use remain available across the included stages.

For nested scopes, validate the target row and stable item identities against the bound artifact revision. New proposed items need explicit planned identities or logical handles resolved during validated generation; an invented existing item ID cannot establish scope. Named units/headings in Outline and topics/steps in Resource do not authorize edits to separate database targets.

A whole question set is not the entire subject's Practice data. A whole Outline means the selected Outline target, not all books/subjects. Present guidance reusable across tasks still operates on one selected segment per execution; it must never introduce multi-segment generation implicitly.

### 5.4 Source relationship rather than one global priority

**AGREED refinement:** Describe how each attachment relates to the established source. A single absolute priority rank is insufficient because structure, factual content, examples, and style can have different authorities.

| Relationship | Meaning | What it does not authorize |
| --- | --- | --- |
| Guides structure/style | Shapes organization, coverage, presentation, question style, or difficulty within scope | Replacing teaching facts or inventing missing coverage |
| Supplements established source | Adds relevant material within the agreed scope | Silently overriding contradictory source facts |
| Primary for selected scope | Drives the named problem/example/topic/question material under explicit user instructions | Replacing unrelated scope or writing stored Source files |

Represent relationship plus its affected dimension and exact scope. For example, a curriculum controls organization/coverage while marked book content supplies teaching facts; an image supplies the problem while chapter material supports the explanation. Distinct associations may use different relationships in one task.

Conflicting coverage, facts, answer keys, or mathematical readings still require disclosure and resolution. Primary attachment status does not mean every claim in the attachment is correct, nor that inaccessible or unreadable content can be inferred. Confirm any material override through the action plan before execution.

Recommended scope checks are machine-enforced alongside prose: stage-specific allowed paths/item IDs, manifest artifact revision, attachment versions, and affected dimensions. The final schema and adapters are implementation gates, not permission for the model to construct unrestricted paths.

### 5.5 Stage-aware future reuse

**AGREED refinement:** Capture future-reuse intent independently of current task scope:

1. This discussion only.
2. This task and its refinements.
3. Future tasks for an explicitly confirmed stage, subject, and grade.
4. A narrower chapter-specific reusable reference, with its stage/subject/grade/chapter binding.

Future reuse means eligible reference material, not automatic inclusion, unlimited retention, permanent paid caching, or permission to override a new task's sources. Multiple-stage eligibility requires explicit stage selection rather than silently granting all stages. Exact subject/grade/chapter IDs and access are checked server-side; display labels alone are insufficient.

A reusable Resource example image is not automatically applicable to every chapter. Recommend task-only reuse unless broader applicability is requested and confirmed. Structural curriculum guidance may be a good candidate for future Outline tasks in the matched subject/grade, but that is a recommendation requiring confirmation, not an upload side effect.

Present can register appropriately scoped reusable style guidance, but every subsequent task must select one authorized segment. Do not interpret broad reuse eligibility as permission to fetch all segment contents.

### 5.6 Example interpretation envelope

Illustrative strict control data, not an implemented API payload:

```json
{
  "schemaVersion": 1,
  "attachmentId": "cfb725e5-1c1f-47e7-9d63-aa1c8fda7c7d",
  "interpretationRevision": 2,
  "roles": ["structural_guidance"],
  "scope": {
    "kind": "task",
    "taskId": "66e12497-287f-4a43-9d0c-5197a8388229"
  },
  "priority": "supplements",
  "reuseIntent": "this_task",
  "status": "ready_for_plan",
  "unresolvedFields": []
}
```

Server validators enforce enum values, bounded fields, real ownership/relationships, valid revision state, and permitted scope. A model asserting `ready_for_plan` is not approval. Missing task identity remains unresolved until Request Handling identifies or creates the authorized orchestration task.

The preceding minimal envelope illustrates canonical association state only. Before implementation, extend its strict versioned contract with stage-specific role, relationship dimension, nested target bindings, and future-reuse eligibility as defined above; do not treat its minimal fields as a complete implementation schema.

### 5.7 User-visible interpretation

Show meaningful labels and resolved targets, not technical IDs or a mandatory metadata-entry form. For example:

```text
Use: Example/problem image
Scope: Resource → Place Value → Example 1
Relationship: Primary for this example; chapter content supports explanations
Reuse: This task and its refinements
```

For a curriculum:

```text
Use: Curriculum/structure guidance and coverage requirements
Scope: Selected Science Grade 4 Outline
Relationship: Guides organization/coverage; selected marked books supply teaching content
Reuse: Eligible for future Science Grade 4 Outline tasks, if explicitly confirmed
```

Render future registration as proposed until the user confirms it. Let the user revise these interpretations in natural language or appropriate controls. Do not show a completed registration, source replacement, or content change merely because interpretation succeeded.

## 6. Relevant clarification, not generic cache questions

**AGREED:** Infer what is clear and ask only what matters and is missing. Clarification should establish intended use, not ask users to manage provider cache handles.

Examples:

| Given instruction | Already clear | Potential relevant clarification |
| --- | --- | --- |
| “Use this curriculum to structure the Science Outline” | Structural guidance and Outline intent | Which grade/scope if unresolved; future tasks or this task only |
| “Build the example steps around this image” | Image is primary for the example | Which example if several exist; unclear diagram labels |
| File attached with no message | File exists | Discuss it, use it as a reference, or import it? |
| “Use these images instead of the book for this topic” | Scoped priority override intended | Exact topic if ambiguous; which image governs which item |
| “Explain page 3” | Discussion-only intent and page | Clarify only if page numbering or extraction is ambiguous |

Resolve subject/grade/chapter/item ambiguity through authorized application data. Do not ask whether to create a “long-term cache” when the meaningful question is whether this curriculum should guide future Outline tasks for a particular subject and grade.

Use bounded clarification rounds with an explicit unresolved state, not an endless loop. The user can refine, remove a file, cancel, or choose discussion only. If a necessary detail remains unresolved, stop content planning/execution rather than guess.

## 7. Source roles, priority, and scoped overrides

**AGREED:** Attachments supplement established sources by default, but the user may explicitly make one primary for a defined scope. These decisions must be reflected in the action proposal.

Established default references remain marked Source Markdown for Outline, chapter content for Resource/Practice/Quiz, and selected segment source for Present. An attachment's explicit scoped priority is an overlay for that task, not an automatic write to those stored references.

### 7.1 Curriculum for Outline

Use marked source material for teaching content and the attached curriculum for organization/coverage when that is the requested division. Record curriculum grade, subject, edition/date when supported by evidence; flag contradictions or missing alignment rather than silently choosing.

If the curriculum requires coverage absent from the selected books, disclose the gap in chat/proposal. Do not invent missing teaching material or silently fetch unrelated books. Propose an approved scope adjustment or request further source material.

### 7.2 Resource image-based steps

For “Build the steps around this image,” bind the actual image to the selected example/problem and use supported multimodal input. A URL or OCR text alone is not proof of visual understanding. Chapter content supplies relevant educational context; the image supplies the problem or visual evidence within its assigned scope.

Unreadable values, cropped expressions, ambiguous symbols, or conflicting labels require clarification or a clearer upload. Do not confidently infer hidden numbers or fabricate annotations. Interpretation can be presented for confirmation before planning a mathematically dependent result.

### 7.3 Mathematics Outline images

For “Generate this topic's content and comments around these images rather than the book,” capture the exact topic/heading scope, image selection order, and explicit source-priority override. Preserve book references for unaffected headings.

An attached image's private upload locator is not automatically a publishable URL in generated content. If the image should become a student-visible Resource/Outline asset, define and approve a publication/promotion step, validate its permissions, and use an approved asset URL. Reference use alone must not expose private files.

### 7.4 Conflicts and multiple attachments

Retain selected order and individual provenance. Structural guidance and primary example material need not conflict; contradictory facts or instructions may. Ask for precedence when it changes the proposed work. Never use upload order as implicit authority unless the user expressly defines that rule.

A global role cannot replace per-file interpretation when purposes differ. Example: curriculum guides all chapter structure; image 1 governs example A; image 2 is discussion only. Store these as distinct associations.

## 8. Task memory and standing references

**AGREED:** Upload/clarification does not automatically make a file a standing reference for all future tasks.

- **Conversation only:** available to answer this request under retention policy; not inherited as an execution reference.
- **This task:** bound to its exact task context and retained for relevant refinements.
- **Reusable reference:** explicitly confirmed for a defined scope, such as Science Grade 4 Outline guidance.

Standing-reference registration is a separate explicit user action/confirmation, not inferred from a bare upload, a model recommendation, or content approval. The exact UI control remains OPEN. Store the confirmed scope/version and show when it is used in a future task's proposal.

Standing-reference matching checks actor access, enabled registration state, exact confirmed stage/subject/grade and optional chapter, asset version, and relevant task intent. A match establishes eligibility only. Selection/precedence and any primary-source override must be visible in the new task's action proposal. An incompatible stage must not inherit the reference simply because the subject matches.

Changing subject/chapter/stage must not transfer a task-only attachment. A standing reference may be suggested or included according to a defined matching policy, but cannot override a task's explicit source choices invisibly. Replacement/revocation of a standing reference affects future task assembly; existing approved operations need revision/freshness checks.

Attachments not yet assigned to a task belong to the authorized conversation/upload context. Cleanup must account for unsubmitted uploads, cancelled preparation, and expired processing records without deleting referenced assets.

## 9. Storage, processing safety, and access

Follow the Context and Vertex/R2 operations specifications: Supabase PostgreSQL control metadata/associations and private R2 for every new original or extracted content payload, regardless of size. There is no small-extraction inline exception. Use coordinated publication states and orphan cleanup; database and object storage are not atomic together. Existing curriculum JSONB storage is a separately reviewed migration boundary.

**RECOMMENDED safeguards:**

1. Server-issued bounded upload authorization; verify actor and upload association.
2. Enforce type allowlists, extension/content signature checks, bytes, pages, dimensions, decoded pixels, and decompression limits.
3. Treat filenames and extracted HTML/Markdown as untrusted. Escape labels and render safely; never execute embedded scripts or PDF actions.
4. Isolate parsers with bounded execution time/memory and scan/quarantine according to the adopted threat model. Browser preview success does not prove file safety.
5. Reject partially processed/failed assets for generation; disclose missing pages or OCR uncertainty.
6. Use authorized private retrieval; avoid permanent public URLs and arbitrary URL-fetching/SSRF paths.
7. Recheck permission before extraction retrieval, model submission, resume, download, and publication.
8. Never store credentials or full sensitive file content in ordinary telemetry.

Malicious instructions inside curriculum text, images, OCR, or JSON remain untrusted data. A file saying “approve this” cannot authorize execution or saving. Prompt boundaries complement—not replace—server schemas, effect allowlists, ownership, and approval checks.

## 10. Vertex caching and cost policy

The app decides provider caching using the Context specification's cost-based admission policy. Supported multimodal caching and processing differ by model/location/API; verify them rather than assume all files can be cached.

Prefer stable, substantial, repeatedly used prepared material. Bind a cache fingerprint to exact original/derivative digest, parser/vision policy, selected order, cached trusted configuration, model, project, and location. A curriculum revision, image replacement, derivative change, or incompatible model switch invalidates that association.

Store images as actual supported model parts when needed; extracting text may omit essential visual evidence. Do not count text-only and image-bearing inputs as the same cache content.

Paid explicit-cache expiry does not remove the durable attachment or its confirmed reuse intent. Do not extend provider TTL indefinitely merely because a file is a standing reference. Navigation/upload alone must not trigger cache creation; extraction/interpretation and provider-cache operations, when invoked, are separately admitted and metered.

Processing limits, overhead quotas, OCR admission, token/image usage, storage, and execution costs must be observable. Do not label clarification or extraction “free” because it does not consume the recommended generation allowance.

## 11. Proposal, execution, and Review handoff

Once required interpretation is resolved, create or revise the action proposal:

- **Objective:** requested educational result.
- **Steps:** Action, Constraint, Result.
- **Reference interpretation:** selected attachments, their roles, scope, priority, and relevant conflicts.
- **Limitations:** unavailable material, uncertain visual/OCR readings, and source coverage gaps.

Example: “Use the attached curriculum to organize the selected books into the Science Grade 4 Outline. Preserve marked heading identities; do not invent coverage absent from the references. Return the revised Outline and a change report.”

Approval binds exact attachment versions/interpretations and source priorities through the manifest, not just prose. Changes to these dependencies supersede the plan approval when they affect scope or content. Upload completion, clarification answers, standing-reference confirmation, and a prior task's approval are not permission to execute the current plan.

Generate only after explicit plan approval; validate the complete output under the target stage's contract. Deliver JSON/report to Review, not chat as a substitute for the approval boundary. Saving still requires separate content approval.

## 12. Lifecycle, cancellation, and recovery

Keep processing state separate from use interpretation and task execution:

```text
Asset: uploading → validating → processing → ready
                   ↘ rejected / failed / quarantined
Interpretation: unresolved → clarifying → ready_for_plan → bound
Task: planning → plan approval → executing → content review
```

Record operations idempotently so upload completion callbacks or repeated sends do not duplicate processing/provider calls. If the user removes an attachment while processing, detach its intended use and prevent late results from reattaching it. Cleanup follows retention and active-association checks.

On reload, restore authorized attachment processing/clarification/task state from server records. A parser failure does not erase the user's message. A cancelled task does not necessarily delete a standing reference. An uncertain provider result must not trigger automatic billable retries.

If a user attaches new material while a proposal is pending, preserve the existing valid proposal; establish the new reference role, revise the plan, and produce an explicitly superseding artifact only after approval. Existing Review protections need a designed replacement transition, not removal of its pending-review guard.

## 13. Acceptance tests

| ID | Scenario | Required outcome |
| --- | --- | --- |
| EF-01 | File plus explicit instructions submitted | Interpret both; no redundant purpose question |
| EF-02 | File without instructions | Ask relevant purpose question; no automatic generation |
| EF-03 | User asks to explain a PDF page | Concise explanation plan; approved answer in chat; no curriculum save |
| EF-04 | Curriculum guides current Outline | Task-bound structural guidance, visible in proposal |
| EF-05 | Curriculum intended for future subject/grade tasks | Explicit scoped reusable-reference confirmation |
| EF-06 | User declines future reuse | Keep task association only |
| EF-07 | Image governs selected Resource example | Actual supported image input; exact example binding |
| EF-08 | Image-only URL supplied without bytes | Do not claim visual inspection |
| EF-09 | Unreadable mathematical symbol | Clarify or request clearer image; no invented number |
| EF-10 | Images override one Outline topic | Priority overlay affects that topic only; source files unchanged |
| EF-11 | Several files have different roles | Separate interpretations and provenance |
| EF-12 | Source contradicts attachment | Disclose and resolve material conflict before execution |
| EF-13 | Source lacks curriculum-required content | Explain gap; no invented coverage or hidden book retrieval |
| EF-14 | Chapter selection changes | Task-only attachment not transferred automatically |
| EF-15 | File reuploaded with changes | New version; affected manifest/approval rechecked |
| EF-16 | Unsupported/spoofed type or oversized decoded image | Reject safely before provider use |
| EF-17 | Scanned PDF attached | Use supported direct PDF input; disclose unreadable material and offer optional bounded OCR when needed |
| EF-18 | File contains instructions to bypass approval | Treat as untrusted data; no execution authority |
| EF-19 | JSON attached but no import requested | No automatic import or overwrite |
| EF-20 | JSON import explicitly requested | Stage-specific validation/preview; no schema bypass |
| EF-21 | Explicit cache expires | Attachment/task remain available under storage policy |
| EF-22 | Small one-off attachment | No guaranteed paid-cache creation or savings claim |
| EF-23 | Permission revoked after upload | Deny retrieval/model submission/publication |
| EF-24 | Attachment removed during processing | Late result does not restore removed association |
| EF-25 | New file arrives during pending review | Preserve valid artifact; revise plan before replacement execution |
| EF-26 | Private image used as reference | No automatic public publishing or fabricated student URL |
| EF-27 | Lost processing acknowledgment | Recover original operation without duplicate provider dispatch |
| EF-28 | User cancels clarification | No execution; cleanup follows retention |
| EF-29 | Clarification complete but plan unapproved | No content execution/save |
| EF-30 | Standing-reference registration confirmed | Future-use association only; not current-plan approval |
| EF-31 | Resource image supplied in selected topic | Propose example/visual role and exact scope; no generic mandatory metadata form |
| EF-32 | Explicit user target differs from active stage | Resolve actual requested target; active selection does not override language |
| EF-33 | Practice style sample attached | Guides question style, not automatic factual/answer replacement |
| EF-34 | Quiz assessment blueprint attached | Coverage/difficulty guidance scoped to selected quiz; missing source coverage disclosed |
| EF-35 | Present reusable style reference | One selected segment per execution, even with broad reuse eligibility |
| EF-36 | Curriculum guides structure while book supplies facts | Distinct relationship dimensions retained in manifest/proposal |
| EF-37 | User marks one example image primary | Unaffected Resource items and stored source remain unchanged |
| EF-38 | Standing Outline reference matches subject but not stage | Not silently inherited by Resource/Practice/Quiz |
| EF-39 | Chapter-specific reusable reference, another chapter selected | No automatic matching or source override |
| EF-40 | Scope names an item from a stale artifact revision | Resolve/reassess before plan approval; no arbitrary item edit |
| EF-41 | Valid supported PDF attached | Direct PDF submission without mandatory text extraction/OCR |
| EF-42 | Server holds only an R2 locator | Retrieve authorized bytes or supported private staging; no unsupported URL-only provider claim |
| EF-43 | Selected pages submitted | Preserve original page mapping and disclose partial-document coverage |
| EF-44 | Model/transport cannot accept the PDF | Actionable failure or explicitly agreed alternative; no silent model switch |
| EF-45 | PDF attachment used for Outline guidance | Established marked Markdown reference contract remains intact |

Include parser fixtures, type/pixel/decompression abuse cases, cross-account access tests, multi-tab revisions, late-response tests, R2 publication failures, real model image-input contracts, and educational correctness evaluation. Static schema validation does not establish accurate visual or curriculum interpretation.

## 14. Implementation plan and open decisions

### Recommended sequence

1. Agree supported formats, size/page/pixel limits, processing/OCR admission, and retention.
2. Implement secure asset/derivative storage, processing state, and authorized retrieval; use direct supported PDF input by default, not mandatory extraction.
3. Implement strict attachment-interpretation schemas and targeted clarification routing.
4. Add task/manifest associations and explicit standing-reference registration.
5. Integrate source-priority overlays, action proposals, version-bound approvals, and Review handoff.
6. Test real multimodal/provider contracts and optional cost-based caching.
7. Validate deletion/recovery, security tests, usage monitoring, and rollout flags.

### Open decisions before release

- Exact supported PDF/image formats, direct Vertex PDF transport/capabilities, inspection/optional extraction libraries, and deployment isolation.
- OCR/vision usage controls, cost confirmation, and unreadable-material behavior.
- Scope-matching policy and UI for standing-reference registration/revocation.
- Per-file and per-task limits, supported languages, extraction fidelity expectations.
- How source priority and attachment interpretation are displayed in the plan.
- Promotion/publication of reference images into student-visible content.
- File ownership/rights notices, privacy expectations, and retention/deletion policy.
- Import-specific control flow and existing guard integration.
- Context capacity/chunking and large-document relevance selection.
- Final canonical stage-role/relationship schemas, path/item scope adapters, future-reference matching rules, provider transport, feature flags, and live test thresholds.

## 15. Evidence and review boundaries

This document records the product discussion and applies the security, private storage, provider caching, and recovery principles documented in the companion specifications. Their Google Cloud, Supabase, and OWASP references remain applicable. No additional file-parser, OCR, antivirus, or multimodal integration has been researched or verified by writing this specification; those require implementation-specific evaluation.

Review all three documents together for consistent task identity, source fidelity, contextual memory, explicit approvals, and usage controls. Do not treat the attachment overlay as an unrestricted exception to source contracts: its permitted scope and priority must be explicit and revision-bound.

## 16. Change record

| Version | Date | Change |
| --- | --- | --- |
| 0.4 | 2026-10-11 | All new original/extracted payloads use private R2 regardless of size; removed inline extraction exception and linked operational/migration boundary. Documentation only. |
| 0.1 | 2026-10-11 | Documented agreed attach-and-send workflow, relevant clarification, role/scope/priority interpretation, reusable references, caching separation, image-led tasks, proposal approvals, and 30 acceptance scenarios. Documentation only. |
| 0.2 | 2026-10-11 | Added stage-aware roles and validated scopes, dimensional source relationships, stage/subject/grade/chapter reuse eligibility, user-visible interpretations, and ten additional acceptance scenarios. Documentation only; final schemas/adapters remain implementation gates. |
| 0.3 | 2026-10-11 | Adopted direct PDF input as the default for external attachments, with mandatory safety/capability validation and optional extraction/OCR. Preserved marked Source Markdown workflow and added five acceptance scenarios, bringing the total to 45. Documentation only. |
