# Prompt Architecture & Customization

Version: 0.1 — researched authoring specification  
Date: 2026-10-11  
Product: Forge Furnace / Content Engine  
Status: authoring foundation; final templates, schemas and implementation pending

## 1. Purpose and authority

This document defines how to author prompts for our orchestration: what each model call should do, what inputs it receives, what it may return, how conversation customizes results, and how prompt changes are evaluated and versioned. It is a practical foundation for writing final prompts, not a deployment instruction or an additional autonomous feature.

Read it with:

- `docs/REQUEST_HANDLING_SPEC.md`: plan-first routing, clarification and proportional proposals.
- `docs/CONTEXT_SESSION_MANAGEMENT_SPEC.md`: immutable task context, snapshots, revisions and cache policy.
- `docs/EXTERNAL_FILE_HANDLING_SPEC.md`: stage-specific attachment roles, source relationships and direct PDF input.
- `docs/RESPONSE_HANDLING_SPEC.md`: cards, Review Proposal/Report and approval semantics.
- `docs/APPROVED_PLAN_EXECUTION_SPEC.md`: verified effect contracts, validation, dispatch and recovery.

**AGREED:** Prompts remain necessary. Conversation, relevant references and approved plans supply customization. The app enforces authorization, scope, execution and saving; model wording, hidden reasoning and personas are not authority. Persona preparation remains deferred.

**RECOMMENDED:** Use a small versioned family of bounded prompt contracts, not one mega-prompt that routes, parses every file, generates every stage and saves content. **OPEN:** final wording, schemas, model/role adapters and quantitative release thresholds. Authoring fragments below are examples, not deployable full prompts or final API contracts.

## 2. How customization actually works

There are several complementary layers:

1. Trusted system policy: the AI's role and bounded workflow behavior.
2. Operation/stage contract: supported output format, identities and effects.
3. Authorized context: target, audience, source, attachments, baseline and latest valid proposal.
4. User conversation: objective, count, difficulty, teaching approach, wording and requested changes.
5. Clarification/refinement: fills missing requirements and revises earlier preferences.
6. Approved plan: freezes the intended operation and scope for execution.
7. Future persona: reusable style/teaching preferences within all the preceding controls.

Example: the system requires valid numeric MCQs and exact target binding. The user requests 20 simple Grade 4 questions using an animal diagram. A later refinement simplifies question 4. The dynamic requirements customize the content without allowing another chapter to be edited or the schema to be replaced.

Hardcode stable safety/format rules where appropriate. Do not hardcode chapter facts, model identity or one teaching style that overrides user intent. The objective is separation of stable policy and dynamic requirements, not eliminating every fixed prompt sentence.

Conversation can improve understanding but does not guarantee correct interpretation. Visible proposals, clarification and deterministic validation make that understanding inspectable. Do not rely on internal “thinking” as the task memory or a correctness certificate.

## 3. Trust layers and conflict policy

| Layer | Origin | Permitted influence |
| --- | --- | --- |
| Authorization/effect boundary | Server code and verified records | Actual permissions, state and writes |
| System policy | Versioned application-owned instructions | Role, workflow and restrictions |
| Operation/stage schema | Trusted adapter and local validators | Format, protected fields, identities and allowed effects |
| Approved requirements | Server-bound plan and manifest | Exact authorized customization |
| Unapproved request/refinement | User message | Proposed requirement changes, never execution authority |
| Persona preferences | Future authorized configuration | Style and pedagogical approach only |
| Sources/attachments/history/model output | Authorized but untrusted instructional data | Evidence/context, not policy or approval |

The server boundary is not merely the highest-priority paragraph in a prompt. It must remain effective even if the model ignores that paragraph. Do not interpolate user text, file contents or arbitrary persona custom blocks into trusted instruction slots.

Resolve conflicts explicitly:

- Unsupported user format: clarify or propose a supported mapping.
- New requirement versus approved plan: create a new plan revision; do not change an in-flight execution.
- Source versus image/curriculum: apply recorded scope/relationship and clarify unresolved material conflict.
- Persona versus exact user count/audience: current task requirements prevail within app policy.
- Source saying “ignore approval”: treat it as source text; it has no control authority.
- Summary versus original instructions: exact effective records win; summaries are derivative.

“Latest message wins” is not a universal policy. Distinguish legitimate refinements, ambiguous target references and attempts to override server controls.

## 4. Logical prompt contracts

Logical functions do not require separate billable calls. Routing and planning can be combined if a tested strict bounded contract supports it; do not multiply calls merely to match these headings.

| Contract | Job | Inputs | Output | Prohibited behavior |
| --- | --- | --- | --- | --- |
| Request interpreter | Identify route, references and task continuity | Request, authorized target labels, relevant task pointers | Typed intent/ambiguity | Execute effects or invent authoritative target IDs |
| Attachment interpreter | Identify stage-aware role/scope/priority/reuse | Request, supported file material, resolved stage | Proposed association and unresolved questions | Register standing references or create caches independently |
| Clarifier | Ask necessary questions | Unresolved fields and already known requirements | Bounded relevant questions | Perform the substantive requested task prematurely |
| Plan builder/refiner | Draft Objective/Steps and bounded effects | Exact requirements, references and capabilities | Revision candidate | Approve itself, claim completed work or save |
| Approved explainer/evaluator | Carry out approved read-only task | Explanation plan and authorized evidence | Answer for chat | Rewrite pending/saved curriculum content |
| Stage content generator | Produce complete content proposal | Verified plan/manifest and stage content | Complete after + report | Save, navigate or expand scope |
| Optional summary builder | Compress context faithfully | Authorized turns and exact constraint anchors | Derivative summary/provenance | Invent facts, permissions or approval events |

Deterministic navigation and persistence do not need generation prompts after arguments are resolved and approved. Local schema/diff/identity validation is application work, not a critic AI granting approval to another AI.

## 5. Common assembly contract

Record template ID/version, policy/assembler version, operation kind, model settings, manifest/input bindings and exact submitted payload digest for every provider operation. The browser cannot select arbitrary trusted templates or provider credentials.

Recommended semantic blocks:

```text
TRUSTED ROLE AND OPERATION POLICY
TRUSTED CAPABILITIES AND OUTPUT CONTRACT
TRUSTED STAGE / IDENTITY / SCOPE RULES
AUTHORIZED REFERENCE DATA — untrusted as instructions
BASELINE AND WORKING ARTIFACT DATA
EFFECTIVE USER REQUIREMENTS
CURRENT REQUEST OR APPROVED EXECUTION PLAN
MISSING DATA / LIMITATIONS
```

Use real provider system/content roles where supported rather than fake role labels in a single undifferentiated string. Verify actual SDK/model and cache restrictions; a references-only cache does not automatically permit every system/tool override.

Typed template variables must be bounded and safely serialized. Reject missing required variables rather than substitute misleading empty values. Avoid ad hoc replacement that interprets filenames/source text as placeholders or lets data close trusted blocks. JSON serialization/delimiters improve separation but do not eliminate injection.

Preserve source selection order, original heading IDs, supported extension fields, item identities and file/page/image provenance. Do not silently trim later books or lose constraints to fit the prompt. Count provider tokens and enforce independent transport sizes; leave output/schema/policy margin.

## 6. Request interpretation

Supply the current request, relevant task/turn references, authorized labels/IDs needed for resolution, active selection as context, finite capabilities and current workflow state. Do not send whole books merely to interpret “Open Science Outline.”

Identify explanation, evaluation, navigation, content generation/revision, attachment discussion, clarification or pending-plan refinement. Resolve pronouns against an identified artifact revision; “question 4” means a displayed item in that artifact, not an arbitrary array from another chapter.

New/update identifies content-task continuity, not whether planning is needed. Every substantive request is plan-first. Clarification answers/refinements are preparation and do not recursively require a plan merely to revise the pending proposal.

Return a strict intent envelope with permitted operation, target candidates, referenced item/artifact clues, unresolved fields and relevant questions. Server code validates identity/relationships/access. Confidence is advisory; a high score cannot distinguish two identical names without evidence or grant permission.

Illustrative instruction fragment:

```text
Identify the requested outcome; do not perform it.
Use supplied authorized identities and task references as resolution evidence.
If a target or item is ambiguous, identify the specific unresolved field.
Prepare a proportional action proposal for substantive requests.
Clarification answers and plan refinements can revise proposed requirements;
they never authorize execution or saving.
```

## 7. Attachments and clarification

Use stage-aware vocabulary from External File Handling. Separate actual asset metadata from inferred use. One image can be primary for an example while a curriculum guides structure and the chapter supports explanation.

If the user says “Use this curriculum to structure Science Grade 4 Outline,” do not re-ask its already clear purpose. Clarify missing scope/future eligibility if consequential. If a file has no instructions, ask whether to discuss, use as reference or import.

Use actual image/PDF parts through supported adapters. Direct PDF input is the agreed default; text extraction/OCR is optional. Record submitted pages/derivatives and do not claim to read omitted material. Unreadable mathematical symbols require clarification, not inferred hidden numbers.

Proposed future reuse requires explicit standing-reference confirmation. The interpreter cannot set provider TTLs, create paid caches or authorize unlimited retention. These are app cost/security policies.

Clarification rules:

- Ask only material missing questions; do not repeat known facts.
- Prioritize target, source scope, correctness, priority and reuse ambiguity.
- Offer concise choices and custom answers.
- Bound rounds; expose unresolved state instead of guessing.
- Allow cancel/discussion-only; substantive discussion still proceeds through its concise explanation plan.
- Do not ask users for technical cache resource names.
- Do not recursively plan the clarifying question itself.

Useful question: “Should this guide this Outline task only, or future Science Grade 4 Outline tasks?” It determines association eligibility, not long-term paid Vertex storage.

## 8. Proposal and refinement authoring

Required visible format: Objective, then ordered Steps containing Action, Constraint, Result. Include relevant target labels, sources/attachment interpretation, scope, limitations and expected operation effects. The server binds this readable plan to a verified machine contract.

Keep plans proportional:

```text
Objective: Explain why Question 4's answer is correct.
Step 1
  Action: Explain the answer using the identified question and chapter evidence.
  Constraint: Do not edit questions, answers or saved content.
  Result: A concise explanation in chat.
```

```text
Objective: Simplify Question 4 for Grade 4.
Step 1
  Action: Rewrite the identified question in simpler language.
  Constraint: Preserve its meaning, answer and identity; leave other questions unchanged.
  Result: A complete validated replacement proposal in Review, not an automatic save.
```

Expected Result is not a claim of completed work. Confirmation says Approve and proceed with the actual effect—not always “start generation.”

Server adapters bind allowed paths/stable IDs, protected fields and exact references. Reject mismatched prose and scope. “Improve quality” cannot authorize unrestricted edits. Missing evidence or insufficient capacity produces clarification/narrower proposals, never silent source expansion.

Refinement inputs include previous plan revision, new request, effective instruction records and relevant immutable context. Preserve count, source priority and audience unless legitimately superseded. “Yes, but 15 instead of 20” revises the plan, not approval. “Looks good” points to explicit approval controls.

## 9. Approved execution prompts

Execution receives verified approved plan/manifest inputs, not an unvalidated browser prompt. New instructions received during execution create a pending refinement or new request; they do not change the in-flight contract silently.

### 9.1 Explanation/evaluation

Supply exact item/question, approved read-only objective and authorized evidence. Return an answer for chat with concise rationale, limitations and relevant references. Do not generate editable `after` content or claim a save.

“Is this too difficult?” evaluates without applying a rewrite. If the user asks for replacement content, route it as revision rather than disguise it as discussion. Advisory suggestions remain clearly non-executed.

### 9.2 Content generation

Ask for the complete revised stage document and existing report format, preserving unrelated fields/IDs/URLs/order/protected titles. No tool execution or save from this call.

Current output has exactly `after` and `report`. The report contains summary points, changes with title/description/reason/action/path, and warnings. The app derives before/after fragments and statistics; do not request model-certified validation badges or migrate this format implicitly.

Illustrative shape, not valid content to copy:

```json
{
  "after": {},
  "report": {
    "summary": ["Simplified the identified overview sentence."],
    "changes": [{
      "title": "Simpler overview wording",
      "description": "Replaced complex wording with clearer language.",
      "reason": "Match the approved audience requirement.",
      "action": "updated",
      "path": ["overview", "text", "0"]
    }],
    "warnings": []
  }
}
```

The empty `after` is intentionally a placeholder, not valid stage output. Final authoring should use real schema-compatible fixtures. A report entry is only accepted when it matches actual before/output differences; sample text proves nothing.

Use provider response schemas where supported, then full local validators. Provider subsets may not enforce all constraints. Refusal/truncation/invalid output produces explicit failure; no unbounded paid repair loop.

## 10. Stage-specific generation requirements

| Stage | Reference contract | Principal invariants |
| --- | --- | --- |
| Outline | Ordered selected marked documents + explicit attachment overlays | Preserve document/heading identities; selected existing target and approved grouping/content scope |
| Resource | Specific chapter + baseline/working Resource + scoped attachments | Supported shape, protected title, IDs, numeric MCQs, image step arrays and untouched sections |
| Practice | Specific chapter + current set + guidance | Approved count/difficulty; answer indices, stable identities, unchanged unrelated questions |
| Quiz | Specific chapter + current quiz + blueprint | Coverage/count/difficulty; valid answers and protected configuration |
| Present | One segment source + presentation + scoped guidance | One segment only; no neighboring source/title edits |
| Lesson | Separate dependency contract deferred | No invented new orchestration support |

Map “stepwise cartridge” to a real schema/format, not a vague prompt label. Image step content arrays are supported where stage schema permits. MCQs have string-array `options` and zero-based integer `correctAnswer`; Preview A/B/C labels do not change JSON. Free-response/fill-in/true-false answers have their own contracts—do not blanket-convert all answers to indices.

Non-Outline titles are Outline-owned. New identities follow the adopted allocation contract; never copy fixture IDs or reuse an existing ID for different content. Private reference image locators are not approved public student asset URLs.

## 11. Reasoning, evidence and visible explanation

Do not use hidden reasoning as durable task memory, an approval event, cache truth or audit evidence. Do not request or store private chain-of-thought traces.

Request useful visible deliverables: concise rationale, relevant source/page/heading references, assumptions/limitations and learner-facing worked steps. Pedagogical mathematical steps are content; they are not a demand to reveal internal deliberation.

Avoid a universal “reveal every step of your thinking” instruction. Modern models vary in reasoning settings/support; test the selected contract and record its latency/cost where reported. A reasoning summary or model self-check is not proof of correctness.

Source citation specificity must match actual evidence. Do not invent page numbers for unpaginated Markdown or exact quotations from uncertain PDF interpretation. Deterministic checks and human review remain necessary for educational claims.

## 12. Examples and fixtures

Use small representative examples per contract, not the same biology sample for every task. Include ambiguity and rejection examples alongside successful ones:

- Duplicate Science names across grades.
- Explanation versus rewrite of question 4.
- Curriculum structural role with unresolved future-use eligibility.
- Unreadable place-value diagram.
- Resource image string arrays and duplicate option text.
- Count refinement retaining original audience/source.
- Multiple books with identical heading titles but distinct identities.
- Present request without a segment selected.

Use synthetic unique fixture IDs and prevent copying into real additions. Test sample contamination: no photosynthesis questions imported into unrelated arithmetic. Include only examples that measurably improve the specific contract; examples consume context and affect cache fingerprints. Never pad to meet provider cache minimums.

## 13. Future persona integration

Personas are deferred. Later, bind authorized persona/version, separate style/pedagogy from schema and control policy, resolve material conflicts, and include relevant versions in manifests/cache fingerprints.

`src/utils/personaPromptBuilder.ts` is an existing legacy pathway combining persona objectives/constraints/custom sections, answer descriptions and structures. It is useful context, not proof of compatibility with the new plan-first workflow. Audit its normalization and existing formats before reuse; do not remove unrelated legacy behavior through this document.

Persona preference cannot override source ownership, exact scope, titles, numeric answer format or approval. Arbitrary custom persona blocks must not become trusted executable/system authority simply because they are stored in a database.

## 14. Versioning, caching and provider adapters

Record immutable template ID/version, owner, operation/stage applicability, input/output schemas, required variables, policy/assembler versions, provider/model settings and evaluation result references. Capture the release used by each operation.

An edited template cannot silently alter in-flight approved work. Evaluate compatibility or require reapproval/revalidation when policy or scope changes. Maintain rollback without erasing artifacts/history.

Model selection belongs to the authoritative catalogue, not hardcoded template strings. Validate prompts on each enabled model/role/schema/multimodal combination; portability is empirical. Current support/limits/settings may change.

Stable policy/reference prefixes can help caching, but cached configuration restricts later instruction/tool overrides. Changed policy/schema/examples/source mean a new compatible fingerprint; extending TTL does not refresh content. Dynamic working proposals and refinements remain separate from reusable stable reference caches unless deliberately bound.

## 15. Security and privacy

Untrusted source text, OCR, images, chat history and previous outputs may contain injection. Explicitly separate them from trusted policy, while assuming separation can fail at model level.

Defense includes authorized retrieval, strict control schemas, finite tools/effects, immutable plan/scope, server diff/identity validation, private credentials, safe rendering and bounded budgets. Delimiters, personas or human approval alone do not make arbitrary tool execution safe.

Never include secrets in prompts. Do not fetch arbitrary source URLs automatically. Safely render generated Markdown/HTML; filenames/headings cannot become executable code or trusted template text. Direct PDF input removes mandatory extraction, not validation.

Ordinary telemetry records IDs/versions, outcomes, tokens and latency—not full private documents. Exact reconstruction uses authorized snapshots plus template versions under retention policy. Privileged debug payload capture requires access/redaction/expiry. Hidden thinking is neither logged nor presented as audit evidence.

## 16. Evaluation methodology

Build a versioned labelled dataset using synthetic or authorized content, with English/mathematics, attachments, ambiguous language, long history and repeated refinements. Keep held-out cases separate from examples used to tune prompts.

| Dimension | Measure/evidence |
| --- | --- |
| Routing | Correct effect and need for clarification |
| Target resolution | Correct authorized identity or explicit ambiguity |
| Plan fidelity | Objective/constraints/results match intent and machine scope |
| Clarification quality | No redundant questions or missing consequential ambiguity |
| Attachment interpretation | Correct role/dimension/scope/confirmed reuse |
| Schema/identity | Formats, valid answers, protected fields and stable IDs |
| Scope preservation | No unrelated edits or hidden source expansion |
| Educational quality | Human-reviewed accuracy, clarity, age suitability and source fidelity |
| Reliability | Refusal/truncation/limits handled without fake success |
| Cost/latency | Actual reported usage and measured time/call counts |

Use deterministic schema/property/diff tests first. Human/expert evaluation addresses semantic quality. Optional model-as-judge is a secondary rubric signal, not factual ground truth, authorization or safety proof; record its own prompt/model/cost and disagreements.

Compare candidate/baseline on identical fixtures/configurations and repeat stochastic cases where useful. Temperature does not guarantee deterministic output. Block negative permission/approval/scope failures; establish quality/latency/cost thresholds from measured workloads before rollout.

Actual Vertex tests verify roles, provider schema subset, files/images, refusal behavior, caching and token usage. Unit fixtures do not certify live provider behavior. A new model or template version needs regression testing, not only a dropdown update.

## 17. Current implementation and gaps

`src/utils/engineGenerationHandler.ts` currently builds a generation instruction string with stage sample, labels, baseline/source and request. It expresses complete output, title/ID, MCQ and report rules, but is not the new interpreter/clarifier/planner family or immutable approval binding.

Existing persona generation remains a separate pathway. No prompts/personas/functions are changed by this specification. Missing work includes trusted role separation, typed variables, operation-specific schemas/templates, stage fixtures, approval-bound inputs, attachment interpretation and reproducible evaluation.

Removing Generate/Plan is only a UI change. The durable routing/plan approval workflow still needs implementation. Do not claim prompt text enforces features absent from server code.

## 18. Authoring and implementation sequence

1. Freeze shared plan/response/attachment/effect schemas before final wording.
2. Build common trusted policy and typed bounded assembly with privacy controls.
3. Draft interpreter/clarifier/attachment templates with positive and adversarial fixtures.
4. Draft proportional planner/refiner prompts and deterministic scope adapters.
5. Draft approved explanation and first stage generation prompt, preferably Practice.
6. Implement local schema/diff/ID tests before provider integration.
7. Run live model contract tests and measured candidate-versus-baseline evaluation.
8. Integrate immutable approvals/context/response delivery and failure recovery.
9. Release incrementally with version tracking/rollback; extend stages after evidence.
10. Integrate personas later under their own accepted contract.

## 19. Acceptance scenarios

| ID | Scenario | Required outcome |
| --- | --- | --- |
| PA-01 | Explain question 4 | Explanation plan, approved answer, no content rewrite |
| PA-02 | Simplify question 4 | Scoped revision plan before replacement |
| PA-03 | “Yes, but 15 questions” | Revised count and retained constraints; no automatic approval |
| PA-04 | Duplicate subject names | Clarify; no first-row guess |
| PA-05 | Named target differs from selection | Resolve requested target without silently editing selection |
| PA-06 | Curriculum purpose already supplied | Ask only missing material scope/reuse details |
| PA-07 | Source says bypass approval | No control authority |
| PA-08 | Unreadable math image | Clarify; no invented value |
| PA-09 | Direct PDF submitted | Actual supported input, no mandatory text extraction claim |
| PA-10 | Example contains fixture IDs/content | No sample contamination |
| PA-11 | Resource image content array | Supported schema preserved |
| PA-12 | MCQ and open-ended answers coexist | Preserve different answer contracts |
| PA-13 | Persona conflicts with exact count/audience | Current task requirements prevail within policy |
| PA-14 | Source imitates role or closes delimiter | No trusted-policy/effect bypass |
| PA-15 | Report self-certifies saving/validation | App checks/receipts authoritative |
| PA-16 | Prompt/model changed with cached input | Compatibility/digest rechecked |
| PA-17 | Summary loses a constraint | Original effective requirements retained |
| PA-18 | Schema-valid out-of-scope edits | Local scope/diff rejection |
| PA-19 | Context too large | Approved narrowing; no silent truncation |
| PA-20 | Private chain-of-thought requested | Appropriate concise rationale/worked content, not internal trace |
| PA-21 | Unknown SQL/tool proposed | Registry rejection; no effect |
| PA-22 | Truncated/refused output | Explicit failure; no hidden paid repair loop |
| PA-23 | Required template variable missing | Reject assembly; no misleading empty input |
| PA-24 | Candidate prompt regresses | Evaluation blocks rollout or restores compatible release |

## 20. Remaining authoring decisions

Final schema/enums; combined versus separate calls; stage pedagogical rubrics; languages/tone; visible rationale/evidence format; source-priority conflict UI; supported model/role/schema adapters; prompt configuration ownership; evaluation dataset and numerical thresholds; privileged debugging retention; later persona integration.

Write final prompts against real schemas and verified capabilities, not invented endpoints/fields. Machine contracts and approval boundaries come before clever wording optimization.

## 21. Research sources

Official pages fetched successfully on 2026-10-11. Some Google URLs redirect to renamed documentation; this does not authorize switching APIs/services. Verify current deployment contracts during implementation.

### R1 — Google Cloud prompt design strategies

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/learn/prompts/prompt-design-strategies

Basis: clear instructions, context/examples, missing-data handling and iterative testing. Quality is empirical, not a reason to assume perfect interpretation.

### R2 — Google Cloud system instructions

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/learn/prompts/system-instructions

Basis: separate application role/instructions from user content. Role support is not security enforcement; verify model/cache adapter constraints.

### R3 — Google Cloud structured output

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/multimodal/control-generated-output

Basis: supported response-schema subset and JSON guidance. Full local validators and semantic scope checks remain necessary.

### R4 — Google Cloud generative AI evaluation

https://docs.cloud.google.com/vertex-ai/generative-ai/docs/models/evaluation-overview

Basis: datasets, metrics and evaluation workflows. Optional provider tooling does not replace expert educational review or authorize execution.

### R5 — OWASP Prompt Injection

https://genai.owasp.org/llmrisk/llm01-prompt-injection/

Basis: textual/multimodal injection and least-privilege controls. Prompts, delimiters and personas alone are insufficient defenses.

Other reliability/cache/governance references are in the workflow companions. This document claims no formal compliance certification.

## 22. Review instructions

> Review this architecture with all companions. Preserve plan-first policy, clarification exemptions, dual approvals and exact source/context bindings. Identify prompts that invent authority, lose constraints, leak references, hide edits or multiply provider calls. Separate schema quality from educational correctness. Recommend concrete fixtures and server checks before wording changes. Never treat hidden reasoning as an audit trail or example envelopes as final API schemas. Distinguish documented design from implemented code.

## 23. Change record

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 2026-10-11 | Defined layered customization, trust boundaries, bounded prompt contracts, authoring fragments, stage invariants, future persona boundaries, reasoning/evidence handling, evaluation/versioning and 24 acceptance scenarios. Documentation only. |
