# Phase 6 Follow-Up Remediation & Outline Review Hardening Plan

## Context & Goal
Following commit `f199f4a7bef20eec74a83e809878197de601bd9b` (*Harden Phase 6 outline approval*), the primary single-source Phase 6 approval path works with canonical `Aura_Source.final_structure` JSON arrays, per-proposal report deduplication, rebased proposal identities, and persisted workflow metadata.

A follow-up audit identified five remaining edge cases and regressions across background curriculum persistence, Outline proposal decline/revert flows, legacy saved cards missing `outlineWorkflow` metadata, and multi-source/archived-source curriculum hydration. This plan resolves all five issues end to end across SQL, TypeScript state management, and automated tests.

---

## Root Causes & Planned Fixes

### 1. Prevent 250ms Background Curriculum Saves from Resurrecting Declined Phase 6 Reports or Shadowing Rebased Approvals

**Root Cause:**
1. In `src/utils/outlineCurriculum.ts` (`saveOutlineCurriculumFromHistory`, lines 1440–1465), the loop finds the latest Phase 6 `generation` for a unit and unconditionally calls `tryCreateReport(..., 6, phase6Report, proposalId, true)` without checking whether `generation` is `'pending'`, `'approved'`, or `'declined'`.
   - **Decline resurrection:** When a user declines a Phase 6 proposal, `decidePhaseReport(6, 'rejected', ...)` marks the report row `'rejected'` in `Aura_OutlineReports`, and `setMessages` updates `proposalStatus: 'declined'`. 250ms later, the debounced save effect (`src/app/components/EnginePage.tsx:1284`) runs `saveOutlineCurriculumFromHistory`. Because `aura_outline_report_create` (`06_phase6_array_reports_and_identity.sql:158`) only reuses existing rows where `status in ('awaiting_review', 'approved')`, Postgres inserts a **new** `awaiting_review` report revision for the declined proposal, flipping Phase 6 back to `in_progress`.
   - **Rebase shadowing:** When a Phase 6 proposal is rebased onto a live `Aura_Source` target during approval, `resolveReview` prepares and approves the report under `commitProposalId = resolvedProposal.proposalId` (`<id>:rebase:<rev>`) and `canonicalOutline = normalizeEngineOutline(resolvedProposal.after, 'input')`. However, `setMessages` and `setSavedVersions` (`EnginePage.tsx:833–851`) only update `status: 'approved'` while leaving `generatedResult.proposalId` as `cardProposalId` and `generatedResult.snapshot.after` as the pre-rebase array. 250ms later, `saveOutlineCurriculumFromHistory` runs with the stale `cardProposalId` and pre-rebase outline, which can insert a newer `awaiting_review` revision that shadows the approved report in `reportStatusForCard` (`outlineCurriculum.ts:812`).
2. Hardcoding `required = true` in `tryCreateReport` for Phase 6 (`outlineCurriculum.ts:1462`) causes background auto-saves to throw and toast an error whenever `aura_outline_report_create` fails transiently or before migration `06` is deployed.

**Implementation Details:**
- **`src/utils/outlineCurriculum.ts` (`saveOutlineCurriculumFromHistory`):**
  - Add an optional fifth parameter `options?: { requirePhase6Report?: boolean }`.
  - Resolve the effective Phase 6 proposal ID from `generation?.generatedResult?.snapshot?.proposalId || generation?.generatedResult?.proposalId`.
  - Compute `const generationStatus = generation?.proposalStatus ?? generation?.generatedResult?.status ?? 'pending'`.
  - Check whether `reports` already contains a Phase 6 report for `(workflow.id, proposalId)` with `status === 'rejected'` or `status === 'approved'`.
  - Only invoke `tryCreateReport` for Phase 6 when `generationStatus === 'pending'` (or when `options?.requirePhase6Report` is `true` and no `'approved'`/`'rejected'` report exists for that `proposalId`).
  - Pass `Boolean(options?.requirePhase6Report)` as the `required` flag to `tryCreateReport` instead of hardcoding `true`.
  - In `reportStatusForCard` (`outlineCurriculum.ts:802–817`), ensure that if any report for `(phaseNumber, owner)` has `status === 'approved'` and no newer revision has superseded it via upstream invalidation, an older unapproved candidate cannot shadow the approved status when `workflow.phase_6.status === 'completed'`.
- **`src/app/components/EnginePage.tsx` (`resolveReview`, lines 726, 833–852, 6771):**
  - Pass `{ requirePhase6Report: true }` to `saveOutlineCurriculumFromHistory` in `resolveReview` (line 726) and `decidePhaseReport` (line 6771), while leaving the 250ms background effect (line 1284) with the default `{ requirePhase6Report: false }`.
  - When updating `savedVersions` and `messages` after `decision === 'approved'` (lines 833–851), also update `generatedResult.snapshot` on the matching card with the committed `resolvedProposal` fields (`proposalId: resolvedProposal.proposalId`, `targetId: resolvedProposal.targetId`, `revision: resolvedProposal.revision`, `before: resolvedProposal.before`, `after: resolvedProposal.stage === 'Outline' ? normalizeEngineOutline(resolvedProposal.after, 'input') : resolvedProposal.after`, `report: resolvedProposal.report`).
  - Update `outlineCurriculumSignature` (`src/utils/outlineCurriculum.ts:535–541`) to include `snapshotProposalId: message.generatedResult.snapshot?.proposalId` so signature tracking reflects rebased snapshots accurately.

---

### 2. Fix Outline Proposal Decline & Revert Flows (Pending Decline, Reverted Approved Decline, and SQL Constraints)

**Root Cause:**
1. **Declining an already-approved Outline card fails in the DB receipt trigger:**
   - `EnginePage.tsx:808–814` reverts `Aura_Source.final_structure` to `targetProposal.before` by calling `persistence.commit` with `proposalId: "${cardProposalId}:decline:${liveTarget.revision}"`.
   - `aura_outline_phase6_receipt_decide` (`04_phase6_approval_hardening.sql:45–79`) fires on every `Aura_ReviewReceipts` insert where `new.stage = 'Outline'`, looks for an `awaiting_review`/`approved` Phase 6 report with `proposal_id = '<cardProposalId>:decline:<rev>'`, finds none, and aborts the transaction with `'The Phase 6 report is not ready for approval. Wait for it to finish saving.'`
2. **Rejecting an already-approved report violates `aura_outline_reports_decision_shape`:**
   - In `supabase/sql/outline/03_outline_reports_and_approvals.sql:415–422`, `aura_outline_report_decide` updates `status = 'rejected', rejected_by = auth.uid(), rejected_at = now()` without setting `approved_by = null, approved_at = null`. When transitioning an `'approved'` report to `'rejected'`, Postgres raises a `check_violation` on `aura_outline_reports_decision_shape` (lines 60–70). Moreover, it does not update `Aura_OutlineWorkflows` when a Phase 3–6 report is rejected, leaving `workflow_status = 'completed'` and `phase_6.status = 'completed'`.
3. **Declining a pending Outline card mutates UI/DB status before `decidePhaseReport` and cannot synthesize missing Phase 6 reports:**
   - `EnginePage.tsx:827–856` updates `Aura_EngineGenerations`, `savedVersions`, and `messages` to `'declined'` *before* calling `await decidePhaseReport(6, 'rejected', targetProposal.after, cardProposalId)`.
   - Inside `decidePhaseReport` (`EnginePage.tsx:6710–6791`), `syntheticEntry` is only built for Phases 1–5 (`phaseNumber === 6` returns `null`), and after a page reload `outlineCurriculumRowsToHistory` (`outlineCurriculum.ts:779–796`) reconstructs Phase 6 entries without `snapshot.after`. If `storedReport` is not yet in `outlineCurriculum.reports`, `decidePhaseReport` throws at line 6790 after the card was already marked `'declined'`.

**Implementation Details:**
- **`supabase/sql/outline/06_phase6_array_reports_and_identity.sql`:**
  - Extend migration `06` (which is the additive Phase 6 hardening migration applied at the end of `scripts/test-outline-db.sh`) to also update `public.aura_outline_report_decide` and `public.aura_outline_phase6_receipt_decide`:
    1. **`aura_outline_report_decide`:**
       - If `p_decision = 'rejected'` and `selected_row.phase = 6` and `selected_row.status = 'approved'`, require that a revert receipt exists in `public."Aura_ReviewReceipts"` for `(actor_id = auth.uid(), subject_id = selected_row.subject_id, stage = 'Outline', target_id = selected_row.source_id)` with `proposal_id like split_part(selected_row.proposal_id, ':', 1) || ':decline:%'` so an approved Phase 6 report can only be rejected as part of reverting the canonical Outline.
       - When updating `Aura_OutlineReports` to `status = 'rejected'`, explicitly set `approved_by = null, approved_at = null, rejected_by = auth.uid(), rejected_at = now()` to satisfy `aura_outline_reports_decision_shape`.
       - Update the fast UI projection when `p_decision = 'rejected'`:
         - Phase 1: `update "Aura_OutlineDomains" set status = 'awaiting_review', revision = revision + 1 where id = result_row.domain_id and status = 'completed';`
         - Phase 2 unit: `update "Aura_OutlineUnits" set status = 'awaiting_review', revision = revision + 1 where id = result_row.unit_id and status = 'completed';`
         - Phases 3–5: update `"Aura_OutlineWorkflows"` to set `active_phase = result_row.phase`, `workflow_status = 'running'`, and `phase_<n> = jsonb_build_object('status', 'rejected', 'reportId', result_row.id, 'report', result_row.report)`, `revision = revision + 1`.
         - Phase 6: update `"Aura_OutlineWorkflows"` to set `active_phase = 6`, `workflow_status = 'running'`, and `phase_6 = jsonb_build_object('status', 'rejected', 'reportId', result_row.id, 'proposalId', result_row.proposal_id)`, `revision = revision + 1`.
    2. **`aura_outline_phase6_receipt_decide`:**
       - Detect revert receipts when `new.stage = 'Outline'` and `position(':decline:' in new.proposal_id) > 0`.
       - For a revert receipt, extract `base_proposal_id := split_part(new.proposal_id, ':decline:', 1)` and locate the `'approved'` (or `'rejected'`) Phase 6 report on `(subject_id = new.subject_id, source_id = new.target_id, phase = 6)` where `proposal_id = base_proposal_id or proposal_id like base_proposal_id || ':%'`, ordered by `report_revision desc limit 1`.
       - If found, call `perform public.aura_outline_report_decide(report_row.id, report_row.report_hash, 'rejected', 'Reverted approved Outline commit')` and return `new`. If no Phase 6 report exists for that base proposal at all (e.g., a non-Phase-6 Outline revert), allow the revert receipt only if there is no Phase 6 report tied to `base_proposal_id`; otherwise raise `'The approved Phase 6 report could not be found for revert.'`
- **`src/utils/outlineCurriculum.ts`:**
  - **`findOutlineReport` (lines 455–516):**
    - Add optional `includeRejected?: boolean` to `input`. When `includeRejected` is `true`, include `'rejected'` in the candidate status filter so `decidePhaseReport` can recognize already-rejected reports idempotently.
    - For `phase === 6`, normalize `input.report` with `normalizeEngineOutline(input.report, 'input')` when `Array.isArray(input.report)` before comparing `canonicalJson(row.report)`.
    - If `input.proposalId` is passed and no exact `row.proposal_id === input.proposalId` matches, also check base proposal prefix (`row.proposal_id?.split(':')[0] === input.proposalId.split(':')[0]`) when `canonicalJson(row.report) === expectedReport`.
  - **`outlineCurriculumRowsToHistory` (lines 779–796):**
    - Look up `latestPhase6 = workflow.id ? latestReport(state.reports, 6, { workflowId: workflow.id }) : null`.
    - Reconstruct `generatedResult` with `proposalId: approvedPhase6?.proposal_id ?? latestPhase6?.proposal_id ?? workflow.phase_6.proposalId ?? undefined`, accurate `status` (`phase6Done ? 'approved' : latestPhase6?.status === 'rejected' || workflow.phase_6.status === 'rejected' ? 'declined' : 'pending'`), and `snapshot: Array.isArray((approvedPhase6 ?? latestPhase6)?.report) ? { after: (approvedPhase6 ?? latestPhase6)!.report as unknown[] } : undefined`.
- **`src/app/components/EnginePage.tsx` (`resolveReview` and `decidePhaseReport`):**
  - In `resolveReview` (lines 795–857):
    - Determine whether the Outline proposal belongs to a Phase 6 workflow (`const phase6Card = resolvePhase6CardForProposal(...)` or `Boolean(findOutlineReport(outlineCurriculum, { phase: 6, proposalId: cardProposalId, includeRejected: true }))`).
    - Execute `await decidePhaseReport(6, 'rejected', normalizeEngineOutline(targetProposal.after, 'input'), targetProposal.proposalId)` **before** mutating `Aura_EngineGenerations`, `savedVersions`, and `messages` to `'declined'`, and only when the proposal is a Phase 6 workflow card/report.
  - In `decidePhaseReport` (lines 6690–6804):
    - Check `findOutlineReport(state, { phase: phaseNumber, report: normalizedReport, proposalId, includeRejected: decision === 'rejected' })`.
    - If `storedReport?.status === decision`, apply state and return early (idempotent).
    - If `!storedReport` and `phaseNumber === 6`:
      - Reload curriculum state via `loadOutlineCurriculumState(supabase, { subjectId: selected.subjectId, sourceId: effectiveSourceId }, { requireReports: true })`.
      - If still not found, locate the Phase 6 card/workflow (from `messages`, `savedVersions`, or inferred Phase 5 approved unit in `state`), build a `syntheticEntry` with `proposalStatus: 'pending'` and canonical `snapshot.after`, and call `saveOutlineCurriculumFromHistory(..., { requirePhase6Report: true })`.

---

### 3. Infer Phase 6 Workflow Identity for Legacy Saved Cards and Guard Unprepared Outline Approvals

**Root Cause:**
In `src/app/components/EnginePage.tsx:683–686`, Phase 6 report preparation before `reviewSession.resolve('approved')` is gated on `if (phase6Card?.outlineWorkflow)`. If a teacher approves an older Phase 6 card saved to `Aura_EngineGenerations` before `__outlineWorkflow` was persisted (or a card opened from Saved Versions in another chat where `__outlineWorkflow` was absent), `resolveReview` skips preparation and calls `aura_review_commit` directly, which then fails in `aura_outline_phase6_receipt_decide` with `"The Phase 6 report is not ready for approval. Wait for it to finish saving."`

**Implementation Details:**
- **`src/utils/outlineCurriculum.ts`:**
  - Export a helper `inferPhase6OutlineWorkflow(state: OutlineCurriculumState, input: { proposalId?: string | null; cardProposalId?: string | null; beforeOutline?: unknown; afterOutline?: unknown }): { workflowKey: string; unitId: string; unitTitle: string } | null`:
    1. Check `state.reports` for any Phase 6 report matching `proposalId` or `cardProposalId` (or base prefix), then resolve its `workflow_id -> unit_id -> OutlineUnitRow`.
    2. Otherwise, find all live units in `state.units` whose workflow has an approved Phase 5 report (`approvedReport(state.reports, 5, { workflowId: workflow.id })`).
    3. Match those eligible units against the normalized `afterOutline` array (by `unit.unit_key === item.id` or `normalized(unit.title) === normalized(item.unit)`), preferring any unit whose content changed relative to `beforeOutline`, or the sole unit with an approved Phase 5 report.
- **`src/app/components/EnginePage.tsx` (`resolveReview`, lines 671–790):**
  - When `decision === 'approved' && !reviewSession.demo && resolvedProposal?.stage === 'Outline' && cardProposalId`:
    - Require `selected?.subjectId` upfront.
    - Load `loadedCurriculum = await loadOutlineCurriculumState(supabase, { subjectId: selected.subjectId, sourceId: phase6SourceId }, { requireReports: true })`.
    - Resolve `effectiveOutlineWorkflow = phase6Card?.outlineWorkflow ?? inferPhase6OutlineWorkflow(loadedCurriculum, { proposalId: commitProposalId, cardProposalId, beforeOutline: resolvedProposal.before, afterOutline: canonicalOutline })`.
    - If `effectiveOutlineWorkflow` is found, synthesize the canonical Phase 6 entry with `outlineWorkflow: effectiveOutlineWorkflow`, run `saveOutlineCurriculumFromHistory(..., { requirePhase6Report: true })`, and verify `preparedPhase6Report`.
    - If `effectiveOutlineWorkflow` is null and `findOutlineReport(loadedCurriculum, { phase: 6, proposalId: commitProposalId, report: canonicalOutline })` is also null, throw `'The Phase 6 compilation could not be prepared for approval. Confirm that Phase 5 is approved, then try again.'` before calling `reviewSession.resolve('approved')`.
    - Use the same `Boolean(effectiveOutlineWorkflow)` check in post-approval reconciliation (lines 764–789).

---

### 4. Restore Subject Authority with Active-Source Cohort Filtering in `loadOutlineCurriculumState`

**Root Cause:**
In `src/utils/outlineCurriculum.ts:578–588`, changing `loadOutlineCurriculumState` to query `.eq('source_id', input.sourceId!)` first means that against real Postgres, if `input.sourceId` points to an archived `Aura_Source` cohort (which only has `archived_at !== null` domains) while live domains exist for the same `subject_id` under another `source_id`, Postgres only returns the archived source's rows (`liveDomains.length === 0`), so line 587 falls back to returning the archived domains and hides the subject's live curriculum (breaking Test 23 on real Postgres).

**Implementation Details:**
- **`src/utils/outlineCurriculum.ts` (`loadOutlineCurriculumState`, lines 564–646):**
  - Query `Aura_OutlineDomains` by `subject_id` whenever `hasSubject` is true, and by `source_id` only when `!hasSubject && hasSource`:
    ```ts
    let { data: domains, error: domainError } = hasSubject
      ? await loadDomains('subject_id', input.subjectId!)
      : await loadDomains('source_id', input.sourceId!);
    ```
  - Filter `loadedDomains` by `!hasSubject || row.subject_id === input.subjectId`.
  - Compute `allLiveDomains = loadedDomains.filter(row => !row.archived_at)`.
  - When `hasSource` is true:
    - Compute `sourceLiveDomains = allLiveDomains.filter(row => row.source_id === input.sourceId)`.
    - Set `liveDomains = sourceLiveDomains.length > 0 ? sourceLiveDomains : allLiveDomains`. (If the active source has live domains, scope strictly to that source cohort so multiple live sources never merge; if the passed source has no live domains—e.g. an archived source cohort—fall back to the subject's live domains.)
    - For archived fallback (`options?.includeArchived || liveDomains.length === 0`), prefer rows matching `input.sourceId` if present, else `loadedDomains`.
  - Query `Aura_OutlineReports` using the same `hasSubject ? .eq('subject_id', input.subjectId!) : .eq('source_id', input.sourceId!)` filter, and filter `reportRows` in memory to those belonging to the selected `domainRows`'s `source_id` set (`activeSourceIds.has(row.source_id)`).
- **`src/utils/outlineCurriculum.ts` (`saveOutlineCurriculumFromHistory`, lines 1036–1046):**
  - Match `stored` domain in `baseState.domains` by preferring `row.source_id === identity.sourceId` first, and falling back to matching `(row.domain_key === key || normalized(row.title) === normalized(report.title))` when `row.source_id === identity.sourceId` is not found, while syncing `source_id: identity.sourceId` when preparing against an active source.

---

## Files to Modify

1. **`supabase/sql/outline/06_phase6_array_reports_and_identity.sql`**
   - Add `create or replace function public.aura_outline_report_decide(...)` and `create or replace function public.aura_outline_phase6_receipt_decide()` updates to:
     - Clear `approved_by` and `approved_at` when rejecting a report (`aura_outline_reports_decision_shape` compliance).
     - Project `'rejected'` status back onto `Aura_OutlineDomains`, `Aura_OutlineUnits`, and `Aura_OutlineWorkflows`.
     - Support atomic revert receipts (`<proposalId>:decline:<revision>`) in `aura_outline_phase6_receipt_decide` and `aura_outline_report_decide`.
2. **`src/utils/outlineCurriculum.ts`**
   - Update `loadOutlineCurriculumState` to query by `subject_id` when available, scope to `input.sourceId`'s live domains when present, and fall back to the subject's live domains when `input.sourceId` only has archived rows.
   - Update `outlineCurriculumRowsToHistory` to preserve the latest Phase 6 report's `proposal_id`, `status`, and `snapshot.after` array.
   - Update `findOutlineReport` to support `includeRejected`, canonicalize Phase 6 array reports, and match base proposal prefixes when content hashes match.
   - Add `inferPhase6OutlineWorkflow` to recover Phase 6 unit/workflow metadata when legacy saved cards lack `outlineWorkflow`.
   - Update `saveOutlineCurriculumFromHistory` to accept `options?: { requirePhase6Report?: boolean }` and skip creating Phase 6 reports for `'declined'` or already-`'approved'` cards.
   - Update `outlineCurriculumSignature` to include `snapshot.proposalId`.
3. **`src/app/components/EnginePage.tsx`**
   - In `resolveReview`:
     - Infer `outlineWorkflow` via `inferPhase6OutlineWorkflow` when approving legacy/restored Outline cards and fail fast with a clear message if Phase 5 is not approved.
     - Pass `{ requirePhase6Report: true }` during explicit Phase 6 approval preparation and `decidePhaseReport`.
     - Update `savedVersions` and `messages` with the rebased `resolvedProposal` snapshot on approval so the 250ms debounced save stays in sync.
     - Run `decidePhaseReport(6, 'rejected', ...)` before mutating card status to `'declined'`, and handle reverted approved Outline cards cleanly.
   - In `decidePhaseReport`:
     - Support Phase 6 report lookup with `includeRejected: true` (idempotent rejection) and synthesize a pending Phase 6 history entry when needed before calling `decideOutlineReport`.
4. **`tests/outlineCurriculumPersistence.test.mjs`**
   - Update and expand unit tests for:
     - `loadOutlineCurriculumState` subject-first query + active-source cohort filtering + real filter-enforcing mock in the archived-source test.
     - `saveOutlineCurriculumFromHistory` skipping Phase 6 report creation when the Phase 6 card is `'declined'` or `'approved'`.
     - `saveOutlineCurriculumFromHistory` honoring `options?.requirePhase6Report` (`false` in background saves vs `true` in approval preparation).
     - `outlineCurriculumRowsToHistory` restoring Phase 6 `snapshot.after` and `'declined'`/`'approved'` status.
     - `inferPhase6OutlineWorkflow` recovering workflow metadata from approved Phase 5 units or existing Phase 6 reports.
5. **`tests/outlineDatabaseContract.test.mjs` & `tests/fixtures/outlineReportsAssertions.sql`**
   - Add static contract assertions in `tests/outlineDatabaseContract.test.mjs` verifying that `06_phase6_array_reports_and_identity.sql` clears `approved_by`/`approved_at` on rejection and handles `:decline:` revert receipts in `aura_outline_phase6_receipt_decide`.
   - Add SQL integration assertions in `tests/fixtures/outlineReportsAssertions.sql` covering reverting an approved Phase 6 Outline commit (`:decline:`) and rejecting an approved Phase 6 report without violating `aura_outline_reports_decision_shape`.

---

## Verification Strategy

1. Run the focused unit and contract test suites:
   - `node --test tests/outlineCurriculumPersistence.test.mjs tests/outlineDatabaseContract.test.mjs tests/engineGenerationWorkflow.test.mjs tests/engineChatWiring.test.mjs tests/outlineReportSummary.test.mjs`
2. Run the full Node test suite:
   - `pnpm test`
3. Run the production bundle build:
   - `pnpm run build`
4. Check whitespace/patch hygiene:
   - `git diff --check`
