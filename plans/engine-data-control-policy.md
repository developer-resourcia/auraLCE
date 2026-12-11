# Engine Data Control Policy & Architecture Plan

Version: 1.0 — deep architectural specification & staged execution plan  
Product: AuraForgeLCE — Forge Furnace / Content Engine  
Scope: Frontend lifecycle governance, Realtime channel topology, hydration vs. dirty-state persistence, background polling budgets, startup cache warming, and revision-conflict recovery across all Engine workspaces and stages.  
Backend Constraint: Respects `CLAUDE.md` / `AGENT.md` — frontend enforcement requires zero SQL or Edge Function modifications; optional database idempotency hardening is isolated in a separately approval-gated phase.

---

## 1. Incident Summary & Architectural Motivation

### 1.1 What happened on the Supabase Nano instance
1. **Observed symptom:** 97% CPU utilization, 22/60 active database connections, and **3,540 PostgreSQL errors out of 3,579 Postgres requests in 60 minutes** (~1 error/second) with a single authenticated user.
2. **Confirmed root cause from Postgres Logs:** SQLSTATE `40001` (`Outline workflow changed in another tab or device. Reload and retry.`) raised by `public.aura_outline_workflows_sync(p_rows jsonb)`.
3. **Why a single user triggered multi-writer contention:**
   - `EngineWorkspaceTabs.tsx` keeps up to **8 workspaces simultaneously mounted** in the DOM (`state.tabs.map(...)`), hiding inactive workspaces with CSS (`hidden`) rather than unmounting or suspending their network effects.
   - Each mounted `EngineWorkspace` independently ran `loadOutlineWorkflowRows`, subscribed to `postgres_changes` on `Aura_OutlineWorkflows`, and ran the 250ms debounced `saveOutlineWorkflowRows` effect.
   - Before the initial `loadOutlineWorkflowRows` promise resolved—or whenever another workspace incremented `revision`—mounted workspaces computed `rows` from `combinedOutlineHistory` with missing or stale `revision` values and invoked `aura_outline_workflows_sync`.
   - On `40001`, `saveOutlineWorkflowRows` called `loadOutlineWorkflowRows` and returned the rows into `setOutlineWorkflowRows(saved)`, which mutated `outlineWorkflowRows` (a dependency of the save effect) and re-triggered the save cycle.

### 1.2 Why a holistic Engine Data Control Policy is required
Even with the immediate `Aura_OutlineWorkflows` active-workspace guard in place, the codebase audit exposed systemic patterns across `EnginePage.tsx`, `CollectionPanel.tsx`, `collab.ts`, `bibliographyParsePoller.ts`, and `cacheWarmer.ts` that will cause similar connection, CPU, or overwrite incidents as usage grows:

| Subsystem | Current Behavior Discovered in Codebase | Risk / Resource Multiply Factor |
|---|---|---|
| **Workspace Mounting** (`EngineWorkspaceTabs.tsx:169`) | All `state.tabs` (up to 8) stay mounted at all times. | Every unguarded `useEffect` in `EngineWorkspace` and its children runs $N$ times ($1 \le N \le 8$). |
| **Chat Realtime Channels** (`EnginePage.tsx:2523`) | Each workspace opens `supabase.channel('engine-chats:${workspaceId}:${user.id}')` on `Aura_EngineChats` (`user_id=eq.${user.id}`). | Up to **8 identical Postgres logical-replication subscriptions** per browser tab for the same `user_id`. |
| **File Vault Reads & Channels** (`EnginePage.tsx:3666, 3720`) | Each workspace runs `loadUserUploadedFiles()` on mount and opens `supabase.channel('engine-files:${workspaceId}:${user.id}')` on `Aura_EngineFiles`. | Up to **8 initial SELECTs + 8 identical Realtime subscriptions** for user-global files. |
| **Chat History Index & Prefetch** (`EnginePage.tsx:2324, 2399`) | Each workspace maintains its own `historyRows` state and `prefetchedChatIdsRef`, fetching `Aura_EngineChats` independently. | Duplicate history reads and message prefetches across workspaces. |
| **Stage Auto-Load Effects** (`EnginePage.tsx:1889, 1947, 1990, 2553, 2930`) | Source (`Aura_Source`), Outline (`fetchOutline` + `refreshLiveBib`), Collection (`fetchCollection`), initial chat restore, and Lesson segments (`fetchSegments`) do not all gate on `active`. | Restoring 8 workspaces on page reload fires a burst of parallel joins across `Aura_Source`, `Aura_Bibliography`, `Aura_Units`, `Aura_Chapters`, `Aura_Lessons`, `Aura_Resources`, `Aura_Practice`, `Aura_QuizBank`, and `Aura_Segments`. |
| **Inactive CollectionPanel Autosave & Room Listeners** (`CollectionPanel.tsx:486, 508, 731, 759, 767`) | When a workspace has `collView` open, `CollectionPanel` stays mounted when switching to another workspace tab, keeping its `canUndo`, `seenMark`, `room.onSaved`, and `dirty` autosave timers alive. | Hidden workspaces can reload or attempt background saves if state changes while hidden. |
| **Bibliography Parse Polling** (`EnginePage.tsx:3554`, `BibliographyPage.tsx:205`, `BibliographyAuthorPage.tsx:1982`) | Polls `stepBibliographyParse` every 12s while `parse_status === 'parsing'`, even if the browser tab is hidden (`document.visibilityState === 'hidden'`) or a file is orphaned in `'parsing'` with no progress. | Indefinite Edge Function + DB polling if a tab is left open in the background. |
| **Startup Cache Warmer** (`App.tsx:76`, `cacheWarmer.ts:24, 77`) | Fires `warmNav` and `warmAuthoring` in parallel immediately on login, concurrently with the active route's own queries, downloading `SELECT *` on every `Aura_Source` and `Aura_Bibliography` row plus R2 Markdown files across all subjects. | Login/reload CPU and bandwidth spike on Nano compute. |

---

## 2. Core Policy Principles (Non-Negotiable Invariants)

1. **Rule 1 — Dormant Hidden Workspaces (`Zero Background I/O`):**
   An inactive Engine workspace (`active === false`) preserves its in-memory React UI state (scroll positions, open drawers, unsaved local draft in memory) but **MUST NOT** open Realtime subscriptions, start polling intervals, issue automatic background reads, or trigger debounced autosaves.
   - *Exception:* If the user explicitly switches away from a workspace that has a dirty manual draft or an in-flight save, a single bounded **deactivate-flush** or **cancel-and-hold** policy applies (defined in §4.4).

2. **Rule 2 — Four-Tier Ownership Hierarchy:**
   Every piece of remote data belongs to exactly one controller tier. Lower tiers MUST NOT create duplicate controllers for higher-tier data:
   - **Tier 0: App Shell (`AuthProvider` / `OnlineStatusProvider`)** — Auth session, `Aura_Teachers` profile, browser online/visibility state, idle-deferred cache warming.
   - **Tier 1: Engine Shell (`EngineDataController` at `EngineWorkspaceTabs` level)** — User-scoped shared state: teacher's classes/subjects list (`loadSubjectGroups`), `Aura_EngineFiles` vault + 1 Realtime channel, `Aura_EngineChats` history index + 1 Realtime channel.
   - **Tier 2: Active Workspace (`EngineWorkspace` when `active === true`)** — Selected subject's `useSubjectRoom` presence/broadcast socket, `Aura_OutlineWorkflows` state + 1 Realtime channel (when in Outline mode or holding Outline workflow history), active chat thread message body, and active bibliography parse poller.
   - **Tier 3: Active Document (`Outline` editor or `CollectionPanel` for the active stage/chapter/part)** — Single-writer optimistic concurrency (`seenMark` / `savedByOthersSince` / `revision`), `Aura_Versions` undo check, and debounced document autosave.

3. **Rule 3 — Strict Separation of Hydration and Local Mutation:**
   Data arriving from initial DB reads, Realtime events, conflict recovery reloads, version history restores, or localStorage session restores is **hydration**.
   - Hydration updates the baseline signature/revision (`hydratedRevision`, `hydratedSignature`, `saved.current`) and **MUST NEVER** mark a record `dirty` or schedule an automatic write.
   - Only an explicit user action or an explicit local AI workflow transition sets `dirty = true` (or advances `localMutationSeq > hydratedMutationSeq`).

4. **Rule 4 — No Write Before Hydration & Lock Readiness:**
   No autosave or workflow sync RPC may fire until:
   - `active === true` and `document.visibilityState === 'visible'` (except an explicit user-triggered "Save" click or handover flush),
   - The target's initial read has completed (`phase === 'hydrated' | 'dirty'`),
   - Known database `revision` / `seenMark` baseline is attached,
   - Presence edit-lock check (`room.lockReady && !room.lockedBy`) has resolved (for collaborative scopes).

5. **Rule 5 — Conflict Circuit-Breaker (`No Automatic Retry on Stale Revision`):**
   SQLSTATE `40001` (serialization / optimistic-revision mismatch) and version-history conflicts are **deterministic state mismatches**, never transient network glitches.
   - On `40001`, the writer **MUST immediately trip a conflict circuit-breaker** for that `workflow_key` / scope, fetch the authoritative DB row once, adopt its `revision` and payload if equivalent, or enter `conflicted` state if local unpersisted progress differs.
   - It **MUST NEVER** re-enter the save queue with the same or unmerged payload automatically.

6. **Rule 6 — Visibility-Gated & Time-Bounded Polling:**
   Any interval poller (such as `stepBibliographyParse`) MUST pause when `document.visibilityState !== 'visible'`, MUST run only in the single active controller for that `sourceId`, MUST enforce exponential backoff on errors, and MUST stop after a hard maximum wall-clock budget (e.g., 20 minutes per file) rather than polling forever.

7. **Rule 7 — Connection & Subscription Ceiling:**
   Regardless of whether a user has 1 or 8 Engine workspaces open, a single browser tab in the Engine MUST maintain **at most**:
   - **1** multiplex Supabase Realtime WebSocket for `postgres_changes` (`engine-chats:user`, `engine-files:user`, and at most 1 active `outline-workflows:source`), and
   - **1** subject collaboration `RealtimeClient` (`aura-subject:${activeSubjectId}`) for the active workspace only.

---

## 3. Target Architecture & Module Design

### 3.1 New Shared Module: `src/utils/engineDataControl.ts`
Introduce a focused, pure TypeScript coordination module (testable in Node via `node --test` without DOM dependencies) that implements the state machines and budgets used by `EngineWorkspaceTabs`, `EnginePage`, `CollectionPanel`, and `outlineWorkflows`.

#### 3.1.1 Document / Workflow Persistence State Machine
```ts
export type DataControlPhase =
  | 'dormant'      // Workspace is inactive or target not selected
  | 'loading'      // Initial read in flight; writes strictly blocked
  | 'hydrated'     // Synchronized with DB; dirty === false; writes blocked
  | 'dirty'        // Local user/AI mutation occurred since hydration; eligible to save
  | 'saving'       // Write RPC/query in flight
  | 'conflicted'   // 40001 or savedByOthersSince mismatch; automatic saves halted
  | 'error';       // Non-conflict write failure; automatic retries bounded by backoff

export interface RevisionBoundState<T> {
  phase: DataControlPhase;
  targetKey: string | null;       // e.g. `${userId}:${sourceId}` or `${mode}:${chapterId}`
  hydratedSignature: string;      // Canonical JSON signature of last DB-hydrated or DB-saved state
  localSignature: string;         // Canonical JSON signature of current in-memory state
  revisionsByKey: ReadonlyMap<string, number>; // workflow_key -> revision
  conflictCount: number;
  lastErrorCode: string | null;
}
```

**Transition Rules:**
- `selectTarget(targetKey)` → transitions to `'loading'`, clears `hydratedSignature`, blocks saves.
- `applyHydration(payload, revisions)` → sets `hydratedSignature = canonicalSignature(payload)`, `localSignature = hydratedSignature`, updates `revisionsByKey`, transitions to `'hydrated'`. Never triggers a save.
- `applyLocalMutation(payload)` → updates `localSignature = canonicalSignature(payload)`. Transitions to `'dirty'` **if and only if** `phase` was `'hydrated' | 'dirty' | 'error'` and `localSignature !== hydratedSignature`.
- `beginSave()` → valid only when `active === true && phase === 'dirty'`. Transitions to `'saving'`.
- `completeSave(savedPayload, revisions)` → sets `hydratedSignature = canonicalSignature(savedPayload)`, updates `revisionsByKey`, transitions to `'hydrated'` (or `'dirty'` if `localSignature` changed while `'saving'`).
- `handleConflict(authoritativeRows)` → increments `conflictCount`, updates `revisionsByKey` and `hydratedSignature` from `authoritativeRows`. If `localSignature === hydratedSignature`, transitions to `'hydrated'`; otherwise transitions to `'conflicted'` and halts automatic saves until the next explicit local action or user reload.

#### 3.1.2 Canonical Signature Without Revision Noise
A critical subtlety in `Aura_OutlineWorkflows`:
- `buildOutlineWorkflowRows(...)` produces rows **without** `revision`, `id`, `created_at`, or `updated_at`.
- `saveOutlineWorkflowRows(...)` returns DB rows **with** `revision`, `id`, `created_at`, and `updated_at`.
- Canonical signature computation (`canonicalWorkflowRowsSignature(rows)`) MUST strip volatile server metadata (`id`, `revision`, `created_at`, `updated_at`, `completed_at`, `workspace_id`, `chat_id`) so comparing a newly loaded DB row against `buildOutlineWorkflowRows` is 100% deterministic and never false-positives as a local edit.

---

### 3.2 Tier 1 Refactor: Engine-Level Shared Data (`EngineWorkspaceTabs` / `EngineSharedDataContext`)

Currently, each `EngineWorkspace` instance independently manages user-global data. We will hoist user-global concerns to a shared provider mounted once inside `EnginePage` (wrapping `EngineWorkspaceTabs`):

1. **Single `Aura_EngineFiles` Controller:**
   - Loads `Aura_EngineFiles` once per authenticated `user.id`.
   - Opens **1** Realtime channel: `engine-files:shared:${user.id}` (instead of 8 workspace-suffixed channels).
   - Exposes `{ userUploadedFiles, engineFilesTableReady, reloadFiles, recordFilesInVault, deleteFileFromVault }` to all workspaces via context.

2. **Single `Aura_EngineChats` Realtime & History Index Controller:**
   - Opens **1** Realtime channel: `engine-chats:shared:${user.id}` (instead of `engine-chats:${workspaceId}:${user.id}` per tab).
   - Routes incoming `INSERT`/`UPDATE`/`DELETE` row payloads to:
     - The shared history tree (`historyRows`), and
     - Whichever mounted workspace currently has `activeChatIdRef.current === row.id`.
   - Eliminates up to 7 redundant Postgres logical-replication subscriptions on `Aura_EngineChats`.

3. **Shared Classes & Subjects Catalog (`loadSubjectGroups`):**
   - Loaded once at the Engine shell level with a request deduplication promise and shared across all workspace tabs, with an explicit `refreshClasses()` when the workspace pane opens if stale (> 5 minutes).

---

### 3.3 Tier 2 Refactor: Active-Workspace Lifecycle Gating in `EnginePage.tsx`

Audit and gate every remaining `useEffect` in `EngineWorkspace`:

| Effect in `EnginePage.tsx` | Current Line(s) | Required Policy Change |
|---|---|---|
| `loadOutlineWorkflowRows` | `901–923` | Gate on `active` (applied in hotfix); integrate with `DataControlPhase` so switching tabs re-validates freshness only when needed. |
| `outline-workflows` Realtime channel | `925–962` | Gate on `active && (contentMode === 'Outline' || outlineWorkflowRows.length > 0)` so non-Outline workspaces do not hold a publication filter. |
| `saveOutlineWorkflowRows` | `986–1034` | Gate on `active`, hydration completion, `localMutationSeq`, and conflict circuit-breaker. |
| `refreshOutlineUndo` (`canUndo`) | `1136` | Gate on `active && contentMode === 'Outline' && !!outlineScope`. |
| `libHeads` heading index fetch (`Aura_Bibliography`) | `1180–1205` | Gate on `active && contentMode === 'Outline' && !!outlineView && !!librarySourceId`. |
| Legacy PDF storage download | `1735–1761` | Gate on `active && !!activeDoc`. |
| Source mode library load (`Aura_Source`) | `1889–1925` | Gate on `active && contentMode === 'Source' && !!selected`. |
| Outline mode metadata load (`fetchOutline` + `refreshLiveBib`) | `1947–1976` | Gate on `active && contentMode === 'Outline' && !!selected`. Cache per `subjectId` across tab switches unless invalidated by `room.onSaved`. |
| Collection mode load (`fetchCollection`) | `1990–2014` | Gate on `active && isCollMode && !!selected`. |
| Initial chat thread restore (`Aura_EngineChats`) | `2553–2583` | Gate on `active`: lazy-hydrate a restored workspace tab's chat messages the first time that tab becomes `active`, rather than hydrating all 8 tabs simultaneously on browser reload. |
| Stage switch chat message fetch | `2586–2655` | Gate remote fallback `SELECT messages` on `active`. |
| Active chat upsert + AI title summarization | `2658–2825` | Only run when a message is actually appended/mutated in the active workspace (or an in-flight generation in that workspace completes). |
| Lesson segment load (`fetchSegments`) | `2930–2943` | Gate on `active && contentMode === 'Lesson' && !!lessonPartId`. |
| Bibliography parse poller (`stepBibliographyParse`) | `3554–3571` | Gate on `active && documentVisible && parsingIds.length > 0`. |

---

### 3.4 Tier 3 Refactor: `CollectionPanel.tsx` & Outline Editor Single-Writer Discipline

1. **Pass `active` into `CollectionPanel`:**
   - When a workspace is hidden (`active === false`), `CollectionPanel` must not poll `canUndo` (`486`) or `seenMark` (`508`) and must pause its 1200ms debounced autosave timer (`767`).
   - ** Tab-Switch Flush Policy:** When a user clicks another workspace tab while `outlineDirty` or `collDirty` is `true` and `!locked`:
     - Immediately trigger a single non-blocking background flush of the dirty draft using the baseline `mark` already captured while active, **or** keep the dirty draft in memory and badge the tab with an unsaved dot (`●`) so it saves when the user returns.
     - **Recommended Default:** Flush once on tab-deactivate if valid (`validateEngineCollection` / `validateEngineJson` passes) and unlocked; if validation fails, keep the draft in memory without database requests and show an unsaved indicator on the tab.

2. **Outline Workflow Conflict Resolution (`src/utils/outlineWorkflows.ts`):**
   - Change `saveOutlineWorkflowRows` return type (or companion helper `syncOutlineWorkflowRowsWithControl`) to explicitly report `{ status: 'saved' | 'conflict_recovered' | 'error'; rows: OutlineWorkflowRow[] }`.
   - When `status === 'conflict_recovered'`:
     - `EnginePage` updates `outlineWorkflowRows` and immediately baselines `outlineWorkflowSaveSigRef.current = canonicalWorkflowRowsSignature(rows)`.
     - It does **not** re-trigger `saveOutlineWorkflowRows` until a new user/AI message is added to `messages`.

---

### 3.5 Polling & Startup Cache Warming Governance

1. **Centralized Bibliography Parse Coordinator (`src/utils/bibliographyParsePoller.ts`):**
   - Add a `document.visibilityState === 'visible'` check inside the interval loop so background browser tabs do not call `aura-parse-bibliography` every 12 seconds.
   - Track `pollStartedAt` and `unchangedStepCount` per `entryId`. If a file remains in `'parsing'` for more than **100 consecutive steps (~20 minutes)** without transitioning, stop client polling for that session and surface a clear `"Parsing timed out — click Retry"` state instead of polling forever.
   - Broadcast parse completion via a browser `CustomEvent('aura-bibliography-parse-updated')` / `BroadcastChannel` so other mounted views update their local state without redundant `SELECT`s.

2. **Deferred & Narrowed Startup Cache Warmer (`src/App.tsx` & `src/utils/cacheWarmer.ts`):**
   - **Current problem:** `CacheWarmer` fires `warmNav` and `warmAuthoring` immediately on mount, competing with `EnginePage` or `SubjectPage` for Nano CPU and connections, and `warmAuthoring` runs `SELECT *` on `Aura_Source` and `Aura_Bibliography` (including huge `final_structure`, `content`, `comments`, `heading_index` JSONB columns) for every subject.
   - **Policy change:**
     1. **Skip `CacheWarmer` entirely while the user is on `/engine`** (the Engine manages its own scoped loading and does not use `BibliographyAuthorPage` offline caches).
     2. On non-Engine routes, **defer `warmNav` by 3 seconds (`requestIdleCallback` / `setTimeout`)** after initial route hydration, and **defer `warmAuthoring` until idle (+10 seconds)** with a concurrency limit of **2 subjects at a time** (instead of unbounded `Promise.all` across all subjects and sources).
     3. Narrow `warmNav` queries and ensure `warmAuthoring` only runs when `document.visibilityState === 'visible'`.

---

### 3.6 Lightweight Diagnostics & Telemetry (`EngineDataDiagnostics`)
Add an in-memory, zero-network diagnostic registry in `src/utils/engineDataControl.ts` exposed in development/preview as `window.__auraEngineDataStats`:
- `activeChannels`: list of currently subscribed channel names
- `activePollers`: list of active interval keys
- `inFlightRequests`: count of active Engine reads/writes
- `rpcCallsByFunction`: counter + last status (`200`, `40001`, etc.)
- `conflictCircuitTrips`: count of prevented conflict loops

This makes it verifiable in 1 second from DevTools (and in automated tests) that opening 8 workspaces keeps channel count and background RPC calls flat.

---

## 4. Staged Implementation Plan

### Phase 1 — Core Data Control State Machine & Outline Workflow Hardening (Frontend Only)
**Files:**
- `src/utils/engineDataControl.ts` *(new)*
- `src/utils/outlineWorkflows.ts`
- `src/app/components/EnginePage.tsx`

**Work:**
1. Implement `canonicalWorkflowRowsSignature` (stripping server-stamped metadata), `OutlineWorkflowSyncController`, and the `40001` circuit-breaker.
2. Update `saveOutlineWorkflowRows` to return structured outcome metadata (`saved` vs `conflict_recovered` vs `error`) while remaining backward-compatible with existing callers/tests.
3. Ensure `EnginePage` only schedules `saveOutlineWorkflowRows` when a local chat/workflow mutation advances the canonical signature beyond the last hydrated/recovered signature.

### Phase 2 — Active-Workspace Lazy Hydration & Shared Engine Shell Channels (Frontend Only)
**Files:**
- `src/app/components/EnginePage.tsx`
- `src/app/components/engine/CollectionPanel.tsx`

**Work:**
1. Hoist `Aura_EngineFiles` loading + Realtime channel and `Aura_EngineChats` Realtime channel + shared `loadSubjectGroups` above `EngineWorkspace` so 1 channel per table serves all 8 workspace tabs.
2. Gate all remaining stage auto-load effects (`Source`, `Outline`, `Collection`, `Lesson` segments, initial chat message hydration, `canUndo`, `libHeads`) on `active === true` so inactive restored tabs lazy-load only when the user selects them.
3. Pass `active` to `CollectionPanel` to pause background undo/mark checks and handle clean deactivate behavior.

### Phase 3 — Poller Governance & Idle-Deferred Cache Warmer (Frontend Only)
**Files:**
- `src/utils/bibliographyParsePoller.ts`
- `src/app/components/EnginePage.tsx`
- `src/app/components/BibliographyPage.tsx`
- `src/app/components/BibliographyAuthorPage.tsx`
- `src/app/App.tsx`
- `src/utils/cacheWarmer.ts`

**Work:**
1. Add visibility gating (`document.visibilityState === 'visible'`), max-duration cap, and cross-view event notification to bibliography parse polling.
2. Skip `CacheWarmer` on `/engine` routes and stagger `warmNav` / `warmAuthoring` behind idle delays with bounded concurrency (max 2 subjects in parallel).

### Phase 4 — Documentation & Regression Suite
**Files:**
- `docs/ENGINE_DATA_CONTROL_POLICY_SPEC.md` *(new architecture spec matching `docs/CONTEXT_SESSION_MANAGEMENT_SPEC.md` format)*
- `tests/engineDataControlPolicy.test.mjs` *(new)*
- `tests/engineChatWiring.test.mjs`

**Work:**
1. Write the permanent engineering specification in `docs/ENGINE_DATA_CONTROL_POLICY_SPEC.md`.
2. Add deterministic Node regression tests verifying:
   - 8 mounted workspaces open at most 1 shared chat channel, 1 shared file channel, 1 active outline workflow channel, and 1 active subject collaboration room.
   - Inactive workspaces perform 0 DB reads and 0 RPC writes on mount.
   - Receiving a Realtime update or recovering from `40001` updates the hydrated baseline and produces **zero** follow-up `aura_outline_workflows_sync` calls until a new local mutation occurs.
   - Canonical workflow signature ignores server-assigned `id`, `revision`, `created_at`, and `updated_at`.
   - Bibliography parse poller pauses when hidden and halts after max step budget.

### Phase 5 — Optional Database Idempotency Hardening *(Deferred / Requires Separate Backend Approval)*
**Files (only if user explicitly approves SQL later):**
- `supabase/sql/outline/02_outline_workflows_idempotent_sync.sql`

**Concept (not needed for frontend fix, documented for completeness):**
- Update `public.aura_outline_workflows_sync` so that if `expected_revision <> existing_row.revision` **but** the submitted phase payload (`phase_2`..`phase_6`, `active_phase`, `workflow_status`, `unit_title`, `unit_position`) is byte-identical to `existing_row`, the RPC returns `existing_row` as a no-op `200 OK` without incrementing `revision` or raising `40001`. True concurrent edits with differing payloads still raise `40001`.

---

## 5. Verification & Acceptance Criteria

1. **Automated Test Suite:** `node --test tests/*.test.mjs` passes 100% including the new `tests/engineDataControlPolicy.test.mjs`.
2. **Supabase Studio Metrics Check:**
   - With multiple Engine workspaces open across stages (`Source`, `Outline`, `Resource`, `Practice`, `Quiz`, `Present`, `Lesson`), **Postgres Errors remain at 0** during idle and normal navigation.
   - Active database connections remain stable and low, and Nano CPU returns to baseline (< 10–15% when idle).
3. **Functional Preservation:**
   - Switching between workspace tabs preserves local unsaved drafts and chat state.
   - Activating a previously hidden workspace hydrates its stage data cleanly on demand.
   - Multi-unit Outline Phases 1–6 progression, Phase Lock, and Review approvals continue to work identically.
