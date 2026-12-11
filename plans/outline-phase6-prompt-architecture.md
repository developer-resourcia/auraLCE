# Outline Phase 6 Modular Prompt Architecture & Schema Compilation Plan (`PhasesMode` Input, Feedback & `Framework` Router)

## 1. Executive Architectural Overview & Design Foundations

This plan upgrades **Outline Phase 6 (Schema Compilation: Translating Confirmed Phases 1–5 Curriculum into a Strict `Aura_Source.final_structure` JSON Proposal & Review Sandbox Compilation)** from the final remaining inline block inside `src/utils/stageAnalysisPrompts/outlinePrompt.ts` (lines 102–137) into a **modular, 4-file prompt architecture** under `src/utils/OutlinePrompts/`, governed by `Framework/shared.ts`, `Framework/promptCatalogue.ts`, and `Framework/OutlineHandler_Prompt.ts`.

Completing Phase 6 finishes the entire 6-phase modular prompt transformation (`Phases 1 → 2 → 3 → 4 → 5 → 6`), giving every phase of the Aura Outline workflow a uniform 7-Block prompt anatomy, Evidence-First `(R, A)` key ordering, dual-envelope `<aura_message_bubble>` formatting, deterministic routing with `matchedBy` signal reporting, and strict read-only consultation safeguards.

### 1.1 Curriculum & Compiler Engineering Foundations Applied to Phase 6
1. **End-to-End Curriculum Conservation & Deterministic Compilation (`compileOutlinePhase6FromBundle`)**:
   - Phase 6 is the **compilation bridge** between the human-reviewed curriculum design phases (Phases 1–5) and the strict database schema stored in `Aura_Source.final_structure` (`units[].chapters[].topics[].{data, segments}`), `Aura_Chapters` (`description`, `objectives`, `prerequisites`), and `Aura_Bibliography.content` (refined source-language header prose, never segment prose).
   - All 5 upstream phases are locked into the Phase 6 compilation bundle (`FocusedDomainPhaseReportsBundle`):
     - **Step 1 — Unit & Chapter Structural Skeleton (Phase 2)**: Preserves confirmed `unitTitle` (`unit`), permanent `unitId` / `existingChapterId`, and ordered `chapters`.
     - **Step 2 — Chapter Pedagogical Metadata & Constructive Alignment (Phase 3)**: Preserves each Chapter's 2–3 sentence conceptual `description`, 4 progressive `"You will be able to ..."` Bloom `objectives`, 3–5 `"I know ..."` `prerequisites`, and 2–5 constructively aligned `topics`.
     - **Step 3 — Source Header Mapping & Generation Directives (Phase 4)**: Populates each Topic's `data` array with textbook `coordinates` (`{ text, level, fileId, position }`), clean source-language `content` (written to `Aura_Bibliography.content` on approval), and single-paragraph English downstream-AI `comment`.
     - **Step 4 — Micro-Objective Segments & Generation Directives (Phase 5)**: Populates each Topic's `segments` array with 1-based sequential `index_id`, `title`, source-language `content`, and single-paragraph English downstream-AI `comment`.
     - **Step 5 — Non-Destructive Merge vs. Greenfield Validation**: In `Existing` mode (`hasExistingOutline: true`), merges non-destructively into `Aura_Source.final_structure` while preserving all permanent `id`s and untouched Units; in `Empty` (greenfield) mode (`hasExistingOutline: false`), validates 1-based `index_id` numbering and strict Outline schema rules before opening the Engine Review sandbox (`Report`, `Preview`, and `JSON` tabs).
2. **Strict Phase Lock & Anti-Regression Guard**:
   - During Phase 6, the model MUST NOT re-emit `<aura_phase1_domains>`, `<aura_phase2a_subdomains>`, `<aura_phase2b_structure>`, `<aura_phase3_chapter_contents>`, `<aura_phase4_mapping>`, or `<aura_phase5_segmentation>` tags.
   - Instead, Phase 6 Input (`Phase6_Prompt` Empty/Existing) and Phase 6 Edit (`Phase6_Edit_Prompt`) emit `<aura_message_bubble>` (`phase: 6`) followed by `<aura_action>{"intent":"confirm_generation", ...}</aura_action>` containing the structured 5-step `proposal.breakdown`, `proposal.approach`, and complete `refinedPrompt`.
3. **Read-Only Phase 6 Consultation (`Phase6_Chat_Prompt`)**:
   - When a teacher asks a read-only question during Phase 6 (`"What gets written to Aura_Bibliography when I approve Phase 6?"`, `"How many total chapters, topics, headers, and segments will be compiled?"`, or `"Thanks!"`), `resolveOutlinePhase6Route` routes to `feedback_chat` (`phase6FeedbackMode = 'chat'`).
   - In `feedback_chat` mode, the prompt emits `<aura_message_bubble>` (`phase: 6`, `mode: "feedback_chat"`, `status: "answered"`) + `<aura_action>{"intent":"conversation"}</aura_action>`, and `parseAnalyzedChatReply` enforces `intent: 'conversation'` (suppressing `confirm_generation` promotion) so the existing pending Phase 6 proposal card is never overwritten by a Q&A turn.

### 1.2 Complete Codebase Audit of Phase 6 Touchpoints
| File | Current Role in Phase 6 | Planned Change |
| :--- | :--- | :--- |
| `src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase6_Prompt.ts` | Empty 0-byte scaffold file | Implement `buildPhase6EmptyPrompt(context)` (7-Block Greenfield Phase 6 Schema Compilation prompt) |
| `src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase6_Prompt.ts` | Empty 0-byte scaffold file | Implement `buildPhase6ExistingPrompt(context)` (7-Block Existing-Outline Non-Destructive Merge Phase 6 prompt) |
| `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase6_Edit_Prompt.ts` | Empty 0-byte scaffold file | Implement `buildPhase6EditPrompt(context)` + re-export `buildDeterministicPhase6Proposal` |
| `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase6_Chat_Prompt.ts` | Empty 0-byte scaffold file | Implement `buildPhase6ChatPrompt(context)` (7-Block Read-Only Phase 6 Schema Compilation consultation prompt) |
| `src/utils/OutlinePrompts/Framework/shared.ts` | Phase 1–5 shared types & helpers | Add `Phase6PromptContext`, `Phase6MessageBubblePayload`, `PHASE6_SCHEMA_COMPILATION_BLOCK`, `parsePhase6MessageBubble`, `formatDeterministicPhase6Bubble`, and `buildDeterministicPhase6Proposal` |
| `src/utils/OutlinePrompts/Framework/promptCatalogue.ts` | Registers Phase 1–5 & Surgical entries | Add `emitsPhase6ConfirmGeneration?: boolean`, register all 4 Phase 6 catalogue entries, and export `getPhase6PromptCatalogueEntries()` |
| `src/utils/OutlinePrompts/Framework/OutlineHandler_Prompt.ts` | Phase 1–5 routers & dispatchers | Add `OutlinePhase6HandlerState`, `OutlinePhase6RouteResult`, `resolveOutlinePhase6Route`, `isOutlinePhase6Active`, `buildOutlinePhase6PromptForTarget`, and Phase 6 support in `buildOutlineHandlerPrompt` / `parseOutlineHandlerRoute` |
| `src/utils/engineContextSnapshot.ts` | `EngineOutlineSourceStatus` interface | Add `phase6FeedbackMode`, `activePhase6UnitId`, `activePhase6UnitTitle`, and `hasPendingPhase6Proposal` |
| `src/utils/stageAnalysisPrompts/outlinePrompt.ts` | Contains inline Phase 6 prompt block (lines 102–137) | Replace inline Phase 6 block with `buildOutlinePhase6PromptForTarget(targetSnapshot)` and return self-contained Phase 6 prompt on `isPhase6Turn` |
| `src/utils/stageAnalysisPrompts/index.ts` | Re-exports Phase 1–5 helpers; wraps active phase prompts | Re-export Phase 6 helpers and include `isOutlinePhase6Active(targetSnapshot)` in `getStageAnalysisPrompt` |
| `src/utils/engineRequestHandler.ts` | `compileOutlinePhase6FromBundle`, `parseAnalyzedChatReply` | Re-export Phase 6 helpers; enforce read-only `conversation` intent when `isPhase6ChatTurn` is true; parse `phase6Bubble = parsePhase6MessageBubble(rawReply)` and fall back to `formatDeterministicPhase6Bubble` |
| `src/app/components/EnginePage.tsx` | `proceedToPhase6` (line 7858) and `replyInChat` | Wire `resolveOutlinePhase6Route` when `phase5Completed` is true and pass `phase6FeedbackMode`, `activePhase6UnitId`, `activePhase6UnitTitle`, and `hasPendingPhase6Proposal` in `outlineSourceStatus` |

---

## 2. Target File & Module Architecture

```text
src/utils/OutlinePrompts/
├── Framework/
│   ├── shared.ts                                         [UPDATE: Phase 6 shared constants, types, bubble parser/formatter, deterministic Phase 6 proposal builder]
│   ├── promptCatalogue.ts                                [UPDATE: Register 4 Phase 6 prompt entries + getPhase6PromptCatalogueEntries()]
│   └── OutlineHandler_Prompt.ts                          [UPDATE: Phase 6 state/result types, resolveOutlinePhase6Route, isOutlinePhase6Active, buildOutlinePhase6PromptForTarget, Phase 6 support in buildOutlineHandlerPrompt]
└── PhasesMode/
    ├── Input/
    │   ├── Empty/
    │   │   └── Phase6_Prompt.ts                          [IMPLEMENT: Greenfield Phase 6 Schema Compilation Proposal prompt]
    │   └── Existing/
    │       └── Phase6_Prompt.ts                          [IMPLEMENT: Existing-Outline Phase 6 Non-Destructive Schema Compilation Proposal prompt]
    └── Feedback/
        ├── PhaseEdits/
        │   └── Phase6_Edit_Prompt.ts                     [IMPLEMENT: In-Place Phase 6 Compilation Proposal Refinement prompt + re-export buildDeterministicPhase6Proposal]
        └── PhaseChats/
            └── Phase6_Chat_Prompt.ts                     [IMPLEMENT: Read-Only Phase 6 Schema Compilation & Audit Q&A Consultation prompt]
```

---

## 3. Detailed Specification of Each Module

### 3.1 `src/utils/OutlinePrompts/Framework/shared.ts` (Phase 6 Additions)

#### A. Types & Interfaces
```ts
export interface Phase6PromptContext {
  targetSnapshot?: EngineTargetSnapshot;
  userPrompt?: string;
  approvedPhase5Report?: EngineOutlinePhase5Report | null;
  hasPendingPhase6Proposal?: boolean;
  focusedUnitId?: string | null;
  focusedUnitTitle?: string | null;
}

export interface Phase6MessageBubblePayload {
  phase: 6;
  mode: 'input_empty' | 'input_existing' | 'feedback_edit' | 'feedback_chat';
  status: 'awaiting_review' | 'updated_in_place' | 'answered';
  heading: string;
  overview: string;
  compilationHighlights?: Array<{ label: string; summary: string }>;
  highlights?: Array<{ label: string; summary: string }>;
  nextActionPrompt: string;
}
```

#### B. Shared Pedagogical & Schema Compilation Rules (`shared.ts`)
- `PHASE6_SCHEMA_COMPILATION_BLOCK`:
  - `[BLOCK 2: PHASE 6 SCHEMA COMPILATION & NON-DESTRUCTIVE MERGE GUARDRAILS (AURA_SOURCE.FINAL_STRUCTURE CONTRACT)]`
  - Preserves all required Phase 6 instructions and exact phrases tested by `tests/engineContextLookup.test.mjs` (lines 1732–1734):
    1. **Strict Phase 6 Boundary (Zero Phase 1–5 Report Tags)**:
       - Do NOT re-emit `<aura_phase1_domains>`, `<aura_phase2a_subdomains>`, `<aura_phase2b_structure>`, `<aura_phase3_chapter_contents>`, `<aura_phase4_mapping>`, or `<aura_phase5_segmentation>` tags during Phase 6.
    2. **5-Step Schema Compilation Breakdown (`proposal.breakdown`)**:
       - Step 1: **Unit & Chapter Structural Skeleton (Phase 2)** — list the Unit title (`unit`), permanent `id` preservation, and the ordered Chapters (`chapter`).
       - Step 2: **Chapter Pedagogical Metadata & Constructive Alignment (Phase 3)** — confirm each Chapter's 2–3 sentence conceptual `description`, 4 progressive Bloom's Taxonomy `objectives` (`"You will be able to ..."`), 3–5 `"I know..."` `prerequisites`, and ordered `topics`.
       - Step 3: **Source Header Mapping & Generation Directives (Phase 4)** — confirm how each Topic's `data` array is populated with `coordinates` (`{ text, level, fileId, position }`), source-language textbook/synthesized `content` (synced to `Aura_Bibliography.content`), and an English downstream-AI `comment` focused on the core learning aim.
       - Step 4: **Micro-Objective Segments & Generation Directives (Phase 5)** — confirm how each Topic's `segments` array is populated with sequential 1-based `index_id`, `title`, source-language `content`, and an English downstream-AI `comment` for generating notes, Resources, practice questions, quizzes, and assessments.
       - Step 5: **Non-Destructive Merge into Existing Outline** (`Existing` mode) / **Strict `Aura_Source.final_structure` Validation & Review Sandbox** (`Empty` mode).
    3. **Proposal Title & Summary Contract**:
       - `proposal.title`: `"Outline: <Approved Unit Title> — Phase 6 Schema Compilation"`.
       - `summary` and `proposal.summary`: Concise 1–2 sentence scope statement starting with `"This proposal will compile..."`.
- `parsePhase6MessageBubble(rawReply: string)` & `formatDeterministicPhase6Bubble(unitTitle: string, mode, isExisting)`:
  - Parses `<aura_message_bubble>` with `phase: 6` (`compilationHighlights` / `highlights`) and formats clean markdown for the chat bubble above the Phase 6 `confirm_generation` proposal card.
- `buildDeterministicPhase6Proposal(unitTitle: string, isExisting: boolean, focusedDomainSummary?: string, userRefinement?: string)`:
  - Pure deterministic builder that constructs the 5-step Phase 6 `proposal` object (`title`, `summary`, `objective`, 5-item `breakdown`, 3-item `approach`, and `refinedPrompt`) when needed by tests or fallback recovery.

---

### 3.2 `src/utils/OutlinePrompts/Framework/promptCatalogue.ts`

Add `emitsPhase6ConfirmGeneration?: boolean` to `OutlinePromptCatalogueEntry`, register the 4 Phase 6 catalogue entries, and export `getPhase6PromptCatalogueEntries()`:
1. `'PhasesMode/Input/Empty/Phase6_Prompt'` (`subMode: 'InputEmpty'`, `phase: 6`, `targetLevel: 'Unit'`, `mutatesReportInPlace: false`, `emitsPhase6ConfirmGeneration: true`, `requiresExistingOutline: false`, `requiresActivePhaseReport: false`).
2. `'PhasesMode/Input/Existing/Phase6_Prompt'` (`subMode: 'InputExisting'`, `phase: 6`, `targetLevel: 'Unit'`, `mutatesReportInPlace: false`, `emitsPhase6ConfirmGeneration: true`, `requiresExistingOutline: true`, `requiresActivePhaseReport: false`).
3. `'PhasesMode/Feedback/PhaseEdits/Phase6_Edit_Prompt'` (`subMode: 'FeedbackEdit'`, `phase: 6`, `targetLevel: 'Unit'`, `mutatesReportInPlace: true`, `emitsPhase6ConfirmGeneration: true`, `requiresExistingOutline: null`, `requiresActivePhaseReport: true`).
4. `'PhasesMode/Feedback/PhaseChats/Phase6_Chat_Prompt'` (`subMode: 'FeedbackChat'`, `phase: 6`, `targetLevel: 'Unit'`, `mutatesReportInPlace: false`, `emitsPhase6ConfirmGeneration: false`, `requiresExistingOutline: null`, `requiresActivePhaseReport: true`).

---

### 3.3 `src/utils/OutlinePrompts/Framework/OutlineHandler_Prompt.ts`

#### A. Phase 6 Router State & Result Interfaces
```ts
export interface OutlinePhase6HandlerState {
  hasExistingOutline: boolean;
  activePhase: 1 | 2 | 3 | 4 | 5 | 6;
  activeFeedbackPhase?: 1 | 2 | 3 | 4 | 5 | 6 | null;
  activeUnitId?: string | null;
  activeUnitTitle?: string | null;
  hasPendingPhase6Proposal: boolean;
  phase5Completed: boolean;
  explicitFeedbackMode?: 'edit' | 'chat' | null;
}

export interface OutlinePhase6RouteResult {
  routeType:
    | 'input_empty'
    | 'input_existing'
    | 'feedback_edit'
    | 'feedback_chat';
  promptId: OutlinePromptId;
  targetUnitId?: string | null;
  targetUnitTitle?: string | null;
  matchedBy: OutlineRouteSignal;
  reason: string;
}
```

#### B. Phase 6 Regexes & `resolveOutlinePhase6Route`
- `PHASE6_INIT_OR_RERUN_RE`:
  - Matches `/\bConfirmed\s+(?:Segmentation|Segments)\b[\s\S]*\bPhase\s*6\b|\bproceed\s+to\s+phase\s*6\b|\bre-?run\s+phase\s*6\b|\bstart\s+phase\s*6\b|\bcompile\s+(?:the\s+)?(?:confirmed\s+)?(?:unit|curriculum|outline|schema)\b/i`.
- `PHASE6_POLITE_MODAL_EDIT_RE`:
  - Matches polite requests (`can/could/would/should you/we`, `why don't we/you`) followed by Phase 6 mutation verbs (`refine`, `update`, `change`, `edit`, `revise`, `modify`, `include`, `add`, `remove`, `keep`, `preserve`, `rename`, `retitle`, `adjust`).
- `PHASE6_EDIT_MUTATION_RE`:
  - Matches direct mutations on the Phase 6 compilation proposal (`refine`, `update`, `change`, `edit`, `revise`, `modify`, `include`, `add`, `remove`, `preserve`, `rename`, `retitle`, `adjust`).
- `PHASE6_CHAT_INQUIRY_RE`:
  - Matches read-only diagnostic questions (`why is`, `why was`, `why did`, `what is`, `what does`, `what gets`, `which unit`, `which chapter`, `how many`, `how does`, `explain`, `tell me more`, `show me`).
- `resolveOutlinePhase6Route(userPrompt, state)`:
  1. If `state.explicitFeedbackMode` (`'edit' | 'chat'`), route with `matchedBy: 'explicit_feedback_mode'`.
  2. If `PHASE6_INIT_OR_RERUN_RE.test(cleaned)`, route to `input_existing` / `input_empty` with `matchedBy: 'initial_or_rerun'`.
  3. Classify using `classifyOutlineFeedback(cleaned, { politeModalEdit: PHASE6_POLITE_MODAL_EDIT_RE, mutation: PHASE6_EDIT_MUTATION_RE, inquiry: PHASE6_CHAT_INQUIRY_RE })`:
     - If `feedback.mode === 'chat'` and `feedback.matchedBy !== 'default_fallback'` (i.e. a clear wh-question, inquiry phrase, question mark, or acknowledgement), route to `feedback_chat` even if `hasPendingPhase6Proposal` is false so read-only questions during Phase 6 never trigger an unwanted compilation proposal!
     - If `state.hasPendingPhase6Proposal` is true and `feedback.mode === 'edit'`, route to `feedback_edit`.
  4. Otherwise route to `input_existing` / `input_empty` with `matchedBy: state.hasPendingPhase6Proposal ? 'default_fallback' : 'initial_or_rerun'`.

#### C. Active-Phase Guard & Prompt Dispatcher
- `isOutlinePhase6Active(targetSnapshot?: EngineTargetSnapshot): boolean`:
  - Returns `false` if `!status` or any of Phases 1–5 is active.
  - Returns `true` when `Boolean(status.phase5Completed)`.
- `buildOutlinePhase6PromptForTarget(targetSnapshot?: EngineTargetSnapshot, options?: Omit<Phase6PromptContext, 'targetSnapshot'>): string`:
  - Resolves `hasPendingPhase6Proposal`, `userPrompt`, `focusedUnitId`, and `focusedUnitTitle` from `options` and `targetSnapshot` (`targetSnapshot.hasActiveProposal` / `status.hasPendingPhase6Proposal`).
  - Calls `resolveOutlinePhase6Route` and dispatches to `buildPhase6EditPrompt`, `buildPhase6ChatPrompt`, `buildPhase6ExistingPrompt`, or `buildPhase6EmptyPrompt`.
- Extend `buildOutlineHandlerPrompt` and `parseOutlineHandlerRoute` so `state.activePhase === 6` uses `getPhase6PromptCatalogueEntries()`, `hasPendingPhase6Proposal`, and `targetPhase: 6`.

---

### 3.4 The 4 Phase 6 Prompt Modules (7-Block Anatomy)

1. **`PhasesMode/Input/Empty/Phase6_Prompt.ts` (`buildPhase6EmptyPrompt`)**:
   - Greenfield Phase 6 Schema Compilation Proposal generator emitting `<aura_message_bubble>` (`phase: 6`, `mode: "input_empty"`) followed by `<aura_action>{"intent":"confirm_generation", ...}</aura_action>` with `proposal.title: "Outline: <Approved Unit Title> — Phase 6 Schema Compilation"`, `summary` starting with `"This proposal will compile..."`, the 5-step `proposal.breakdown` (Step 5: Strict `Aura_Source.final_structure` Validation & Review Sandbox), `proposal.approach`, and complete `refinedPrompt`.
2. **`PhasesMode/Input/Existing/Phase6_Prompt.ts` (`buildPhase6ExistingPrompt`)**:
   - Existing-Outline Phase 6 Non-Destructive Schema Compilation Proposal generator emitting `<aura_message_bubble>` (`phase: 6`, `mode: "input_existing"`) followed by `<aura_action>{"intent":"confirm_generation", ...}</aura_action>` where Step 5 of `proposal.breakdown` enforces **Non-Destructive Merge into Existing Outline** (preserving all permanent `id`s on the Unit, Chapters, Topics, Headers, and Segments plus all other existing Units in `Aura_Source.final_structure`).
3. **`PhasesMode/Feedback/PhaseEdits/Phase6_Edit_Prompt.ts` (`buildPhase6EditPrompt` + `buildDeterministicPhase6Proposal`)**:
   - In-place Phase 6 Compilation Proposal editor that updates `proposal.summary`, `proposal.objective`, `proposal.breakdown`, `proposal.approach`, and `refinedPrompt` to lock in the teacher's requested compilation refinement while keeping `<aura_action>{"intent":"confirm_generation", ...}</aura_action>` ready for immediate **Approve & Generate**.
4. **`PhasesMode/Feedback/PhaseChats/Phase6_Chat_Prompt.ts` (`buildPhase6ChatPrompt`)**:
   - Read-only Phase 6 consultation prompt answering questions about the compiled curriculum, `Aura_Bibliography.content` syncing, or schema structure using `<aura_message_bubble>` (`phase: 6`, `mode: "feedback_chat"`, `status: "answered"`) + `<aura_action>{"intent":"conversation"}</aura_action>`.

---

## 4. Verification & Test Strategy

1. **Automated Unit & Regression Suite (`tests/engineContextLookup.test.mjs`)**:
   - Verify all existing Phase 6 tests in `tests/engineContextLookup.test.mjs` (lines 1702–1992) continue to pass without modification.
   - Add a comprehensive Phase 6 modular architecture test covering:
     - All 4 Phase 6 catalogue entries in `OUTLINE_PROMPT_CATALOGUE` (`OUTLINE_PROMPT_CATALOGUE.length === 28` across all 6 phases + SurgicalMode) and `getPhase6PromptCatalogueEntries()`.
     - `resolveOutlinePhase6Route` across initial Phase 6 entry (`matchedBy: 'initial_or_rerun'`), polite modal proposal edits (`matchedBy: 'polite_modal_edit'`), direct proposal mutations (`matchedBy: 'mutation_verb'`), wh-questions containing mutation verbs (`matchedBy: 'interrogative_question'`), and acknowledgements (`matchedBy: 'acknowledgement'`).
     - All 4 Phase 6 prompt builders (`buildPhase6EmptyPrompt`, `buildPhase6ExistingPrompt`, `buildPhase6EditPrompt`, `buildPhase6ChatPrompt`) emitting all 7 blocks (`[BLOCK 1:` .. `[BLOCK 7:`), enforcing Evidence-First ordering, and `getStageAnalysisPrompt('Outline', p6Snapshot)` wrapping Phase 6 cleanly.
     - `<aura_message_bubble>` (`phase: 6`) parsing, `buildDeterministicPhase6Proposal`, `confirm_generation` promotion on input/edit turns, and read-only `conversation` enforcement on `phase6FeedbackMode === 'chat'` turns.
2. **Type-Check & Bundle Check**:
   - Run `tsc --noEmit` to verify zero new TypeScript errors vs. the 342 pre-existing baseline.
   - Run the esbuild bundle check on `src/app/components/EnginePage.tsx` and the full 4-file node test suite (`tests/engineContextLookup.test.mjs`, `tests/outlineReportSummary.test.mjs`, `tests/engineChatWiring.test.mjs`, `tests/outlineCurriculumPersistence.test.mjs`).
