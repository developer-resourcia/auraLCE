# Response Handling

Version: 0.3 — design specification  
Date: 2026-10-11  
Feature: 3 — Response Handling  
Product: Forge Furnace / Content Engine  
Status: agreed presentation direction; implementation and final schemas pending

## 1. Purpose and companion specifications

Response Handling determines how authorized operations return answers, clarifications, action plans, generated content, and failures to the correct task and interface. Read this with `docs/REQUEST_HANDLING_SPEC.md`, `docs/CONTEXT_SESSION_MANAGEMENT_SPEC.md`, and `docs/EXTERNAL_FILE_HANDLING_SPEC.md`.

**AGREED change:** Full action proposals belong in Review, not in chat. Chat contains conversation, clarification, and cards linking to exact action proposals or generated results. Proposal and Report share the same Review view location with different rendering and approval semantics.

This supersedes earlier full-plan-in-chat placement rules. It does not merge plan approval with content approval or authorize implementation/deployment. **RECOMMENDED** details below are architecture proposals; **OPEN** choices need resolution before release. Response Handling is designed before Approved Plan Execution, even though execution precedes its generated response at runtime.

Execution companion: `docs/APPROVED_PLAN_EXECUTION_SPEC.md` defines Feature 4, including server-bound approval/admission, durable operations, effect-specific handlers, single-call-first generation, validation and uncertain-outcome recovery. Its architecture is proposed, not implemented by this document.

**AGREED plan-first revision:** Every substantive submitted request has a proportional proposal, including explanations, evaluations, navigation, and content follow-ups. Do not perform the requested outcome until its exact plan is explicitly approved. Clarification questions/answers and plan refinements establish or revise the plan without recursive approvals; ordinary UI controls (opening cards/panels, selectors, approval/decline) are not submitted natural-language requests. Bounded interpretation/source preparation remains pre-approval work under usage limits. This replaces earlier discussion/navigation bypasses.

## 2. Response categories and destinations

| Category | Destination | Permitted effect |
| --- | --- | --- |
| Conversation/explanation | Chat after explanation-plan approval | Answer only; no curriculum writes |
| Clarification | Chat | Collect missing target/reference/attachment details |
| Action proposal | Chat entry card → Review Proposal | Await explicit approval for conversation, navigation, or content effects |
| App-action outcome | Chat and resolved application view | Confirm an allowlisted action authorized independently by the app |
| Generated result | Chat entry card → Review Report/Preview/JSON | Offer validated proposal for separate save approval |
| Failure/limitation | Chat or bound operation view | Explain state and available safe recovery |

A category is a strict validated routing discriminator, not an arbitrary model string. The application resolves permissions, effects, and delivery. A response cannot assert its own authorization, success, validation status, or database commit.

Discussion that suggests edits remains conversation unless the user requests a content task. Mixed responses should have explicitly separated typed components; a prose answer cannot hide an execution command. Model-proposed app actions require the Request Handling registry/resolver before execution; their result is produced from actual app outcome, not model claims.

## 3. Shared Proposal/Report view

Reuse the Review location and shared layout infrastructure, not one ambiguous approval state or generic payload schema.

| Review state | Shared primary view label | Additional views | Approval effect |
| --- | --- | --- | --- |
| Action plan | Proposal | None in V1 | Authorize the exact answer, navigation, or content operation named in the plan |
| Generated result | Report | Preview and JSON | Approve saving this exact validated content |

**AGREED:** Before generated output exists, do not show Preview/JSON as generated-content views. Do not fabricate sample output to populate them. A possible plan-JSON viewer is separate future work, not implicit authorization here.

Selecting a historical plan card opens Proposal even if a later result exists. Selecting a result card opens Report with its Preview/JSON. Availability follows the selected artifact type and state, not whichever stage or view was last selected globally.

### 3.1 Proposal rendering

Render:

- Objective.
- Ordered Steps, each with Action, Constraint, Result.
- Exact target and audience labels.
- Selected references, attachment roles/scopes/source relationships, and planned source precedence.
- Limitations, unresolved blockers, and warnings where relevant.
- Proposed effects and generation scope, with expected execution count when applicable.

Results are expected outcomes, not completed work. Do not display output-validation success statistics, actual changes, or before/after content fragments as though execution already happened. Before approval, material blockers must be resolved and the plan must satisfy its schema/scope contract.

Refinement is entered in chat or an appropriate refinement affordance that returns to chat. It creates an immutable revised plan and another revision-bound entry card. Do not mutate an approved/historical plan in place.

### 3.2 Report rendering

Preserve the existing structured report: summary points, actual changes, reasons, affected locations, warnings, and app-derived statistics. Before/after JSON fragments are derived from validated baseline/output at the reported locations, not trusted model-supplied copies.

Render changed-content boundaries and value colors according to the agreed Review UI. Keep labels, titles, pills, original/AI comparisons, sync scrolling, and mobile contextual controls consistent with existing behavior. This specification changes entry and artifact-state semantics, not the established comparison design.

No report may claim “saved” before a confirmed persistence receipt. “Validation passed” reflects actual application checks and does not establish educational correctness. Distinguish structural/schema validation, scope validation, and any educational checks actually performed.

## 4. Chat entry cards

### 4.0 Context Briefing & Action Launcher

**AGREED:** Preserve the useful stage-aware opening briefing and make its functionality accessible throughout long-running conversations through a persistent Context & Actions launcher. The initial historical message and the live launcher are different views of information; neither replaces task memory or Review approval.

Current implementation evidence: `src/app/components/EnginePage.tsx` contains `INITIAL_MESSAGES`, `buildGreeting`, stage-specific collection/Outline greetings, and choice handlers. These briefings show content inventory and actions such as Source, Marked, Perform Tasks, Show Outline, Select Chapter, or opening a Resource. Several stage/selection handlers currently replace the message list using `setMessages([...])`. That behavior is not suitable as the durable conversation contract and must be replaced deliberately during integration, not treated as session persistence.

#### Historical briefing versus live context

- The opening briefing belongs to conversation history and describes the selection/data at the time it was produced. Keep its target identity and timestamp; old counts must not masquerade as current inventory.
- A persistent, accessible launcher near the chat controls opens a compact panel with current authorized subject/grade, stage, chapter, topic/segment where relevant, live content inventory, and applicable actions.
- Reopening the launcher refreshes or validates the current data. It does not require scrolling to the beginning, sending another message, invoking AI, or starting a new chat.
- Opening/closing the panel never clears messages, resets a task, changes source priority, approves a plan, starts generation, or saves content.
- Stage/subject/chapter/segment changes update live launcher context without replacing existing conversation history or retargeting existing plans/proposals.

#### Actions and relevance

Build actions from trusted application capabilities and actual current inventory, not unrestricted model-generated commands. Examples include opening Source/Marked documents, viewing Outline, selecting a required chapter/segment, opening existing Resource/Practice/Quiz content, and initiating an existing supported task flow. Only expose actions relevant to the resolved stage and permissions. Lesson launcher actions may retain existing supported tools without claiming new orchestration support.

Use the Request Handling action registry and exact-ID resolver. A navigation action opens the authorized record; a content-generation action enters Request Handling/planning rather than bypassing plan approval. Write-capable actions retain their independent validation/confirmation requirements. The label Perform Tasks is not blanket permission to execute arbitrary tasks.

Historical message action buttons must resolve their captured targets, not silently substitute the user's current selection. Recheck permissions and availability when clicked. If the target or available actions changed, explain and offer the live launcher; do not execute a stale operation against another chapter.

#### Freshness, accessibility, and recovery

Bind panel loads to actor, workspace, selection epoch, and exact selected IDs. Ignore late responses for previous selections; show bounded loading, empty, error, and retry states. An unavailable inventory service must not erase chat history or suggest that a populated library is empty. Recheck action permissions at use time, not only when opening the panel.

The launcher remains available on mobile and desktop throughout a long conversation, independently of whether the initial message is currently rendered or virtualized. Provide an accessible name, keyboard activation, managed panel focus, and an explicit close control. Do not regress fixed mobile headers/composer or add a scrollbar spanning the entire chat interface.

Persist conversation history according to the Context specification; local message-array replacement must not delete durable turns. Store the briefing as historical presentation, not a privileged instruction or provider-cache source of truth. Live inventory lookup is an application read and does not create paid Vertex caches simply because the user opens the launcher.

**OPEN implementation choices:** final icon/placement, panel format, whether live refresh uses validated cached application data before background refresh, historical briefing presentation after selection changes, and integration with existing action handlers. These do not change the agreed non-destructive, always-accessible behavior.

**AGREED:** Chat displays a clickable card when a plan or validated generated result is ready. The card opens Review with the appropriate views; clicking it never approves, executes, saves, or imports content.

Recommended card fields:

- Kind: Action proposal / Generated result.
- Concise title and stage/subject/grade/chapter/segment labels as applicable.
- Task identity internally, artifact identity/revision, and operation identity.
- State: ready, executing, superseded, declined, approved, stale, unavailable, or failed as supported by the artifact lifecycle.
- Clear accessible action: Open proposal / Open result.

State is derived from authorized server records. Compact card text is an entry-point summary, not a replacement for the full plan/report or an executable instruction.

Cards should be keyboard-operable, have meaningful accessible names, and show loading/failure state without blanking chat. Avoid nested conflicting click targets. Opening is a read operation; ownership/revision lookup must still be validated.

### 4.1 Exact artifact binding

A card references an exact task and plan/proposal revision. Do not bind it to “the latest output” without identity. If the workspace currently shows Chapter B and the card belongs to Chapter A, open the Chapter A artifact with its captured context labels, not Chapter B's content.

Opening Review does not silently retarget the active generation task or rewrite the subject selector. Whether it deliberately navigates selectors is OPEN; in either case the artifact identity and visible labels must be explicit. Review can display captured comparison data independent of the current selection after fresh authorization checks.

### 4.2 Historical cards

Keep superseded/declined/approved cards available for history under retention policy. Old cards must never resurrect their approval authority. Read-only access to an old artifact is distinct from permission to execute/save it.

If content was removed by retention or permission changed, show an unavailable state with no data disclosure. Do not substitute another revision silently. A deleted card target must not produce an empty application screen.

## 5. Approval semantics and controls

Shared round icon controls may be reused, but labels, tooltips/accessibility names, confirmation modal copy, and server commands must be artifact-specific.

| Action | Proposal state | Result state |
| --- | --- | --- |
| Approve | “Approve and proceed?” with exact answer/navigation/generation effect shown | “Approve and save this content?” |
| Decline | Decline this plan; no generation starts | Decline this output; no curriculum update |
| Refine | Revise objective/steps/reference interpretation | Request an approved replacement generation; preserve valid prior proposal |

Confirmation identifies the target and exact revision. Natural-language agreement, opening a card, successful file processing, reusable-reference registration, and a model response are not approval events.

Before dispatch/save, the server checks actor, current permissions, artifact state, immutable bindings, source/target freshness, and operation idempotency. Superseded or stale controls are disabled in UI and rejected server-side. A stale UI button must not bypass these checks.

If plan approval was accepted but execution is awaiting admission or failed, reflect the actual operation state. Do not run a second generation when the user clicks again. Use existing operation/receipt recovery after lost acknowledgment. Declining after execution has started is not guaranteed provider cancellation; cancellation semantics must be explicitly defined.

## 6. Response contracts and validation

**RECOMMENDED:** Separate the server delivery envelope from model content. Server-derived correlation/authorization metadata must not be copied from model-generated IDs.

The server envelope should bind response ID, schema version, actor-authorized task/operation, response kind, immutable artifact ID/revision, context manifest, target, terminal/partial status, and timestamps. The payload is discriminated by response kind and validated independently.

Illustrative card envelope, not an implemented API contract:

```json
{
  "schemaVersion": 1,
  "responseId": "d04ca8cf-8409-4c37-a66b-443f5402527c",
  "kind": "action_proposal_ready",
  "taskId": "649e9137-8459-49e9-814b-1f0458c79db4",
  "operationId": "c08d52ee-c465-4b1f-8e57-0df0539b1497",
  "artifact": {
    "type": "plan",
    "id": "1382cfcc-029e-4b2a-9dab-5f81b9c1cae6",
    "revision": 2
  },
  "entryView": "proposal",
  "title": "Revise the chapter overview"
}
```

Validate schema version, supported kind/artifact combinations, bounded text/arrays, exact ownership and associations, and allowed view states. A plan card cannot reference a result while claiming plan-approval semantics.

Plan payloads validate Objective, ordered Steps with Action/Constraint/Result, stage/target scope, and reference bindings. Generated payloads validate complete stage JSON, identity/title rules, MCQ formats, protected fields, and report/diff agreement. Existing report/statistics guards should be reused rather than replaced by a generic text response parser.

An invalid output becomes an explicit failure, not a ready result card with enabled save controls. Preserve the prior valid proposal. Do not automatically repair invalid JSON through repeated paid calls unless a separately approved retry policy exists.

## 7. Delivery, streaming, and asynchronous safety

Partial conversational text may be streamed if supported and safely rendered. Partial plan JSON or generated content must not become approvable or replace the valid working artifact. Show bounded progress state, then publish the card/artifact only after complete validation and durable association.

Use stable response/operation IDs to deduplicate retries/realtime reconnects. Late responses remain attached to the original task/context; they cannot auto-open another workspace or overwrite its active Review. Active user navigation must not be hijacked when background delivery arrives.

Persist successful artifacts and their delivery status so reconnect can recover a card without regenerating. Do not promise an atomic browser delivery transaction with provider dispatch or database persistence. Use recoverable records and reconciliation; protect active-artifact updates with revision checks.

On permission revocation, deny reads and stop unauthorized delivery even when the original request was valid. Server cache/response records do not grant indefinite access.

## 8. Failures and recovery

Errors identify what failed: context resolution, attachment preparation, planning, admission, provider dispatch, output validation, artifact persistence, or content save. Show a user-readable explanation and operation correlation ID; omit secrets, raw credential-bearing URLs, and private source text from logs/errors.

Offer only valid recovery: clarify, refresh context, open latest revision, retry deliberately when safe, or recover an existing operation/receipt. Unknown provider outcome must not be relabeled as definitive failure followed by automatic regeneration.

Cards can show failure/stale/unavailable states, but generated result cards require valid artifacts. A rejected output is not a saveable result. Preserve immutable history and the latest valid proposal across errors.

## 9. Mobile and desktop behavior

Both screen types open the same bound artifact and enforce identical approval semantics. Reuse the agreed Review contextual header and approve/decline confirmations, updating their accessible labels and commands by artifact state.

For action proposals, mobile contextual controls must not expose the AI/Existing generated-content toggle when no generated comparison exists. For generated results, preserve the existing Report/Preview/JSON behavior and applicable comparison toggle. Auto-hide/lock behavior should remain consistent with the current contextual-header design.

Chat cards must not regress mobile chat scroll containment, fixed composer, or header layout. Long plan text belongs in the Review scroll region, not a new full-page chat scrollbar. Navigation and approvals must remain accessible without hover-only affordances.

## 10. Acceptance scenarios

| ID | Scenario | Required outcome |
| --- | --- | --- |
| RS-01 | Plan ready | Chat card opens full Proposal in Review |
| RS-02 | No generated artifact yet | No generated Preview/JSON or fabricated output |
| RS-03 | Valid result ready | Chat card opens Report; Preview/JSON available |
| RS-04 | Plan approval clicked | “Approve and proceed” confirmation naming actual effect; approved scope only |
| RS-05 | Result approval clicked | Save-specific confirmation and atomic content approval |
| RS-06 | Card opened | Read/navigation only; no approval/provider call/save |
| RS-07 | Chapter B selected; Chapter A card opened | Exact A artifact/labels; no B retargeting |
| RS-08 | Superseded plan card opened | Historical display; approval unavailable and server-rejected |
| RS-09 | Plan refined in chat | New immutable revision/card; old approval invalidated |
| RS-10 | Invalid generated JSON/report | Failure; prior valid artifact preserved; no enabled save |
| RS-11 | Partial streamed plan/output | Progress only; no premature approval/card publication |
| RS-12 | Realtime event delivered twice | One logical response/card; no repeated dispatch/save |
| RS-13 | Late result arrives after workspace switch | Original task association; no navigation hijack |
| RS-14 | Ownership revoked before opening | Denial/unavailable state without data leakage |
| RS-15 | Provider outcome unknown | Honest uncertainty; controlled recovery, no automatic paid retry |
| RS-16 | Saved receipt acknowledgment lost | Recover committed receipt; one curriculum update |
| RS-17 | Model claims validation/saving succeeded | App-derived validation/receipt state wins |
| RS-18 | Discussion-only request | Concise explanation proposal first; approved answer in chat without editable result |
| RS-19 | Mobile Proposal opened | Plan controls present; no meaningless AI/Existing comparison |
| RS-20 | Artifact removed by retention | Clear unavailable state; no silent revision substitution |
| RS-21 | Artifact type/envelope mismatch | Reject before rendering or executing commands |
| RS-22 | App action denied | Show actual denial; no model-invented success |
| RS-23 | Double-click plan approval | Recover one operation; no duplicate generation |
| RS-24 | Existing report rendered | Preserve before/after fragments and app-derived statistics |
| RS-25 | Long conversation hides initial briefing | Persistent launcher provides live context/actions without scrolling back |
| RS-26 | Launcher opened/closed | No history reset, task retarget, generation, approval, or save |
| RS-27 | Subject/chapter/stage changes | Live inventory changes; durable conversation and prior task bindings preserved |
| RS-28 | Old briefing button clicked after selection change | Captured authorized target resolved; no silent current-target substitution |
| RS-29 | Inventory refresh fails | Error/retry state; no fabricated empty inventory or history deletion |
| RS-30 | Late inventory result arrives for previous selection | Ignored for active panel; correct selection remains visible |
| RS-31 | Launcher initiates content task | Request/plan workflow starts; no approval bypass |
| RS-32 | Mobile launcher used during long chat | Accessible panel and existing scroll/composer containment preserved |
| RS-33 | “Why that answer?” follow-up | One-step explanation plan; no content editing |
| RS-34 | “Make question 4 simpler” follow-up | Scoped revision plan and approval before replacement generation |
| RS-35 | Clarification question/answer or pending-plan refinement | Proceed as bounded preparation; no recursive plan for clarification itself |
| RS-36 | Natural-language navigation request | Navigation plan approved before action; no generated result/report |

Test strict schemas, artifact associations, revision conflicts, authorization, reconnects, streaming boundaries, desktop/mobile render states, confirmation copy, and unchanged normal-mode behavior. Real staging transaction/access tests remain necessary; documentation does not establish their success.

## 11. Implementation plan and remaining decisions

1. Finalize typed response/artifact/view contracts and server-derived correlation metadata.
2. Implement shared primary view with distinct Proposal and Report renderers.
3. Implement chat entry cards bound to exact artifacts, with authorized opening/recovery.
4. Integrate distinct plan and content approval commands/confirmations.
5. Add historical revision states, delivery deduplication, partial-output guards, and failure rendering.
6. Validate UI regression, server approval, and recovery tests before connecting live generation.

Integrate the Context Briefing & Action Launcher alongside chat cards: reuse authorized inventory/action handlers where appropriate, preserve historical greetings, and replace destructive message-list resets with durable context-change handling. Test long conversations, historical targets, and loading failures before claiming it replaces the current onboarding behavior.

**OPEN:** Final envelope/schema names; storage/delivery API; card presentation; selector navigation on card opening; plan confirmation UI; proposal refinement affordance; streaming behavior; cancellation after approval; historical artifact retention; response recovery visibility; treatment of detached results. These decisions must not weaken the agreed dual-approval or exact-artifact contract.

Existing Review supports generated-content comparison, not proof of plan approval persistence or response delivery integration. Approved Plan Execution is documented in the companion specification but remains an implementation dependency; no generation code should be enabled merely because the renderer exists.

## 12. Change record

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 2026-10-11 | Established shared Review Proposal/Report view, chat entry cards, distinct plan/content approvals, typed delivery, validation/recovery boundaries, mobile rules, and 24 acceptance scenarios. Documentation only. |
| 0.2 | 2026-10-11 | Added persistent Context Briefing & Action Launcher, historical-versus-live inventory distinction, exact-target action rules, non-destructive conversation behavior, and eight acceptance scenarios; 32 total. Documentation only. |
| 0.3 | 2026-10-11 | Applied plan-first handling to substantive explanation/navigation/follow-up requests, distinct post-approval destinations, “Approve and proceed” copy, and clarification/UI exemptions; 36 acceptance scenarios. Workflow remains design-only. |
