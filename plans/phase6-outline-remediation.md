# Phase 6 Outline Approval and Retry Remediation Plan

## Goal

Make Outline Phases 1–6 persist and approve reliably, with Phase 6 atomically committing the exact canonical `Aura_Source.final_structure` array and completing the correct workflow. Eliminate identity mismatches, cross-source state mixing, swallowed persistence failures, and task-retry fall-throughs identified in the audit.

## Success Criteria

- A real Phase 6 proposal whose `snapshot.after` is an Outline array creates an immutable Phase 6 candidate and can be approved atomically with the exact `Aura_Source.final_structure` value.
- The report, review receipt, workflow completion record, generation card, and chat message all refer to the intended proposal and source.
- Approval works:
  - in the generation session;
  - after reopening the saved-versions panel or reloading;
  - after the target revision changes and the proposal is rebased;
  - when a second proposal produces JSON identical to an earlier proposal;
  - when a subject has multiple `Aura_Source` rows.
- A failed post-commit reconciliation cannot leave the UI claiming that an already committed approval failed.
- Phase 4/5 retry controls retry only the selected task, preserve custom segment planning, and leave the queue in an honest resumable state.
- New code introduces no TypeScript diagnostics; existing unrelated repository diagnostics remain unchanged.
- Existing tests pass, and new tests use the production Outline array shape.

## Scope

### Included

- `src/app/components/EnginePage.tsx`
- `src/utils/outlineCurriculum.ts`
- `src/utils/engineGenerations.ts`
- `src/utils/engineRequestHandler.ts`
- Related TypeScript interfaces
- Outline SQL migrations and SQL contract fixtures
- Focused browser/wiring, persistence, and database-contract tests

### Excluded

- Unrelated repository-wide TypeScript cleanup
- Redesigning the full Outline workflow UI
- Changing the canonical `Aura_Source.final_structure` schema from an array
- Migrating historical malformed Phase 6 cards that have neither workflow identity nor a valid snapshot

## Core Design Decisions

1. **The canonical Phase 6 report value is the exact Outline array.**
   - Do not wrap it in `{ units: ... }`; wrapping would break the required receipt/report hash equality.
   - Phases 1–5 remain object-valued reports.
   - The report schema and TypeScript types become phase-aware.

2. **Use two explicit proposal identities.**
   - `cardProposalId`: immutable generation-card ID used by `Aura_EngineGenerations`, chat messages, and UI status.
   - `commitProposalId`: the exact ID from the resolved/rebased `ReviewProposal`, including any revision suffix, used by `Aura_ReviewReceipts` and the Phase 6 report.
   - Never derive one later with ad hoc `split(':')`; calculate both once in the decision handler and pass them explicitly.

3. **The proposal target source is authoritative during approval.**
   - Phase 6 preparation and verification use `resolvedProposal.targetId`.
   - `librarySourceId` may be used only to confirm the current UI context, never to redirect persistence to a different source.
   - Curriculum reads use both source and subject as consistency constraints and must not merge rows from other sources.

4. **Phase 6 report identity includes the proposal ID.**
   - Content-hash deduplication remains valid for Phases 1–5.
   - For Phase 6, an existing row is reusable only when owner, phase, hash, and `proposal_id` all match.

5. **Commit success is the transaction boundary.**
   - Before commit, preparation failures are blocking.
   - After `reviewSession.resolve('approved')` succeeds, subsequent synchronization failures are warnings/reconciliation failures, not “approval failed” errors.

6. **Fallback mode must be explicit.**
   - If immutable report APIs/migrations are unavailable, do not silently continue as if report persistence succeeded.
   - Either use a deliberately supported fallback that can complete Phase 6, or block before commit with the underlying actionable error. The implementation should choose blocking for Phase 6 because atomic report/receipt approval is the intended contract.

## Implementation Plan

### 1. Add an additive Phase 6 array-support migration

Create `supabase/sql/outline/06_phase6_array_reports_and_identity.sql`, applied after migrations 03–05.

#### Table constraint

- Replace the generic `jsonb_typeof(report) = 'object'` constraint with:
  - Phases 1–5: report must be an object.
  - Phase 6: report may be an array; retain object compatibility for already-created historical/test rows if needed for a non-destructive migration.
- Do not rewrite existing report JSON or hashes.

#### `aura_outline_report_create`

- Permit an array only when `p_phase = 6`; continue requiring objects for earlier phases.
- Require a non-empty `p_proposal_id` for Phase 6.
- Keep `report_hash := md5(p_report::text)` so it exactly matches `md5(p_value::text)` in the review receipt.
- Change existing-row lookup:
  - Phases 1–5: retain owner/phase/hash behavior.
  - Phase 6: also require `proposal_id = trim(p_proposal_id)`.
- Preserve advisory locking and revision allocation.
- Keep parent lineage and source/subject checks unchanged.

#### Trigger and guard

- Retain exact matching on subject, source, proposal ID, and value hash.
- Add explicit comments documenting that Phase 6 `report` is the exact canonical `final_structure` array.
- Preserve atomic rollback behavior.

#### Migration verification

- Extend SQL fixtures to use realistic Outline arrays rather than `{"published":"v1"}`.
- Add a fixture where two proposal IDs use identical arrays and verify two separately bound Phase 6 report rows can be approved in sequence.
- Add a fixture for a revision-scoped proposal ID.
- Confirm direct report approval without a matching receipt still fails and a failed commit fully rolls back.

### 2. Make Phase 6 payload extraction array-aware and type-safe

In `src/utils/outlineCurriculum.ts`:

- Change `OutlineReportRow.report` and `createReport` input types to support phase-aware structured JSON (`Record<string, unknown> | unknown[]`), without weakening Phases 1–5 call sites.
- Extend both history entry interfaces so `generatedResult.snapshot.after` is typed.
- Change `phase6ReportPayloadFromGeneration` to:
  - accept only an array for the production Phase 6 path;
  - return a cloned/validated canonical Outline array;
  - reject missing, object-wrapped, or invalid values with a useful result/error rather than silently returning an unrelated object.
- Validate with `normalizeEngineOutline` before report creation so the report hash is computed from the same normalized value that review persistence will commit.
- Ensure the normalized report value and the resolved proposal’s committed value are deep-equal before allowing approval preparation.
- Fix the new TypeScript error at the current `outlineCurriculum.ts:1429`.

### 3. Separate card identity from commit identity in approval

Refactor `handleReviewDecision` in `EnginePage.tsx`:

- Establish:
  - `cardProposalId` from the selected card/original proposal;
  - `commitProposalId` from `resolvedProposal.proposalId` after rebasing.
- Use `cardProposalId` for:
  - locating/updating saved generation cards;
  - chat message status;
  - `updateEngineGenerationStatus`.
- Use `commitProposalId` for:
  - the synthetic canonical Phase 6 history entry;
  - report creation;
  - report lookup before and after commit;
  - receipt/report reconciliation.
- Do not strip suffixes for report or receipt operations.
- Add an exact hash/content check when locating the prepared report, not only a proposal-ID existence check.
- Restrict the Phase 6 barrier to cards that actually represent a Phase 6 workflow compilation. Non-Phase-6 Outline proposals should follow a separately defined approval path rather than receiving a misleading Phase 6 error.

### 4. Persist and restore Phase 6 workflow identity

Use the existing `Aura_EngineGenerations.context` JSONB column to avoid an unnecessary table migration:

- On save, store `outlineWorkflow` under a namespaced context key alongside the review context.
- On load, extract and validate it, then restore `card.outlineWorkflow`.
- Preserve compatibility with existing rows that lack the key.
- When selecting the Phase 6 card, merge candidates by proposal ID and prefer the card/chat copy containing:
  - `outlineWorkflow`;
  - a valid snapshot.
- Do not let an incomplete database-loaded card shadow a complete chat card.
- Add round-trip tests for generation persistence and reload.

### 5. Scope generations and curriculum to the active subject/source

#### Saved versions

- Call `listEngineGenerations(supabase, user.id, selected.subjectId)`.
- Include `selected.subjectId` in the loading effect dependencies.
- Clear or replace saved versions on subject changes so stale cards from the previous subject cannot remain actionable.
- Before opening a saved Outline card, verify its `subject_id`/target belongs to the active subject or switch context explicitly; do not prepare it against the current subject by accident.

#### Curriculum loading

- Change `loadOutlineCurriculumState` semantics:
  - when `sourceId` is present, filter domains and reports by source;
  - if `subjectId` is also present, validate that loaded rows belong to it;
  - use subject-only loading only when no source is known.
- Add `librarySourceId` to effects that load/reload source-scoped curriculum.
- Clear source-scoped state while the source changes.

#### Curriculum saving

- Match stored domains by key/title only within `identity.sourceId`.
- Match reports/workflows only through rows belonging to that source lineage.
- Never preserve a stored row ID/source merely because a title matches across sources.
- Add tests with two sources under one subject and identical domain/unit titles; verify only the selected source is read and updated.

### 6. Stop swallowing report persistence failures

In `outlineCurriculum.ts`:

- Replace `reportCreationAvailable`’s silent catch with structured failure collection.
- Distinguish:
  - feature/migration unavailable;
  - RLS/authorization failure;
  - lineage/parent rejection;
  - transient/revision failure;
  - validation failure.
- Do not let one report failure suppress unrelated report attempts without preserving the original error.
- For Phase 6 preparation, surface the exact report-creation error to the caller.
- For background saves, log one structured warning/toast and retain enough state to retry; do not mark the history signature as successfully persisted until the save succeeds.
- Make report-loading errors observable instead of silently returning `reports: []`; callers may deliberately opt into a compatibility mode for Phases 1–5, but Phase 6 approval must not.

### 7. Make approval completion and reconciliation state-safe

Refactor the decision sequence into explicit stages:

1. Resolve/rebase proposal.
2. Prepare and verify exact Phase 6 candidate.
3. Commit/approve atomically through `reviewSession.resolve`.
4. Mark local generation/chat status approved and close Review immediately after commit success.
5. Reconcile curriculum state, bibliography content, realtime state, and pane display.

Failure behavior:

- Stages 1–2: show blocking error; original content remains unchanged.
- Stage 3: rely on transaction rollback and show approval failure.
- Stages 4–5: never claim original content is unchanged. Show “Approval saved; workflow refresh needs retry” and trigger a reload/reconciliation retry.
- Preserve the committed status even if bibliography synchronization or curriculum reload fails.
- Apply the same ordering discipline to decline: reject the report before final local UI status, or explicitly reconcile if the report rejection fails.

### 8. Correct workflow projection and fallback behavior

- Add an explicit `proposalStatus === 'approved'` projection only where it is safe and backed by an approved report/receipt; do not infer completion from UI status alone.
- Preserve SQL as the authoritative source of `phase_6.status = completed`.
- Ensure background history saves cannot downgrade a SQL-completed workflow to `awaiting_review`.
- If immutable report APIs are unavailable, Phase 6 remains blocked before commit with a migration/setup message; Phases 1–5 may continue using their existing explicit fallback.

### 9. Repair Phase 4/5 targeted retry behavior

#### Stable retry payload

- Persist the full retry identity in task/error state:
  - phase;
  - report message ID;
  - unit, chapter, topic, and optional segment IDs;
  - original segment planning mode or the exact planned segment snapshot.
- If a task-specific retry fails, retain this payload on the error message.
- Render a task-specific retry action that calls `retryOutlineTask`; suppress the generic “Retry request” action for task failures.

#### Phase 5 custom segment mode

- Rebuild Phase 5 retry targets from the existing Phase 5 report’s segment identities/titles, or persist and reapply the original planning mode.
- Do not pass an empty mode and silently reconstruct default segments.
- Fail closed if stable identity is genuinely ambiguous, while preserving the paused report.

#### Queue state

- Decide targeted retry semantics as:
  - retry the selected failed task;
  - on success, leave remaining tasks in `paused`/resumable state rather than `running` with no active task.
- The header Resume action can then process the remaining saved target keys.
- Never display a running task/spinner when no request is in flight.

#### Legacy tasks

- Retain positional fallback only for legacy records missing stable IDs.
- Validate uniqueness before using the fallback and provide a reload/regenerate message if ambiguous.

### 10. Fix task-row visual regressions

- Add explicit Tailwind `size-*` classes to status and spinner icons so the shared `Button` selector does not override the intended size.
- Restore top alignment for multi-line task rows.
- Keep retry buttons accessible with labels, focus styles, disabled state, and no nested interactive elements.
- Cover both Phase 4 and Phase 5 task rows.

## Test Plan

### Unit and persistence tests

- `phase6ReportPayloadFromGeneration` accepts a real normalized Outline array and rejects object wrappers/missing snapshots.
- Engine generation save/load round-trips `outlineWorkflow`.
- Complete chat cards win over incomplete database cards for the same proposal.
- Source-scoped curriculum loading excludes another source under the same subject.
- Saving identical titles cannot update another source’s row.
- A report creation failure is surfaced and does not silently suppress Phase 6.
- Completed workflows are never downgraded by background history projection.

### Approval-flow tests

- Fresh Phase 6 approval.
- Approval after reload.
- Approval after target revision changes, using the exact revision-scoped commit ID.
- Two proposal IDs with identical Outline arrays.
- Already-committed/network-acknowledgement recovery.
- Post-commit reload/bibliography failure retains approved UI state and presents a reconciliation warning.
- Non-Phase-6 Outline proposal does not enter the Phase 6 barrier.
- Wrong-subject saved version cannot prepare against the current source.

### Retry tests

- Phase 4 task warning retries only that topic.
- Phase 5 task warning retries only that segment and preserves custom section/source-heading titles.
- Failed targeted retry retains task identity and never invokes generic prior-message replay.
- Successful single-task retry leaves remaining work paused/resumable, not idle-running.
- Legacy positional retry is accepted only when unique.

### SQL tests

- Phase 6 array report can be created.
- Phases 1–5 reject arrays.
- Phase 6 report hash equals committed Outline array hash.
- Direct Phase 6 decision without receipt fails.
- Atomic commit approves report and workflow.
- Missing/mismatched report rolls back source update and receipt.
- Same array with two proposal IDs creates distinct eligible rows.
- Revision-scoped proposal ID matches report and receipt.
- RLS and cross-source ownership remain enforced.

### Verification Commands

Run in this order:

1. Focused Node tests for Outline persistence, Engine wiring, and retry behavior.
2. SQL contract/static tests.
3. Database fixture via the repository’s `pnpm test:outline-db` when a configured local/test database is available.
4. Full `pnpm test`.
5. `pnpm exec tsc --noEmit -p tsconfig.json --pretty false`; compare against the documented pre-change baseline and require no new diagnostics.
6. `git diff --check`.

Do not start a separate development server; rely on the supervised Figma Make Vite server.

## Rollout and Migration Notes

- Deploy migration 06 before deploying frontend code that sends Phase 6 arrays to `aura_outline_report_create`.
- Keep migration 06 additive and safe for databases that already ran migrations 03–05.
- Existing valid object-shaped Phase 1–5 reports remain untouched.
- Historical Phase 6 rows may remain readable; only rows with an exact receipt/hash can be considered approved.
- After deployment, verify one real Phase 6 array approval in staging, including report status, receipt hash, `Aura_Source.final_structure`, workflow completion, and generation-card status.
- Monitor structured report-persistence/reconciliation warnings during rollout.

## Recommended Implementation Order

1. Migration 06 and SQL fixtures.
2. Array-aware TypeScript report model and source-scoped persistence.
3. Generation workflow identity round-trip.
4. Card/commit identity separation and approval sequencing.
5. Error propagation and reconciliation behavior.
6. Retry-state corrections and task-row polish.
7. Full regression suite and staging database verification.
