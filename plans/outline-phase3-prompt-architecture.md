# Outline Phase 3 Modular Prompt Architecture & Pedagogical Engineering Plan (`PhasesMode` Input, Feedback & `Framework` Router)

## 1. Executive Architectural Overview & Design Foundations

This plan upgrades **Outline Phase 3 (Chapter Pedagogical Contents: Descriptions, `"I know..."` Prerequisites, 4 Progressive Bloom Objectives & Constructively Aligned Topics)** from a monolithic inline block inside `src/utils/stageAnalysisPrompts/outlinePrompt.ts` (lines 63–163) into a **modular, 4-file prompt architecture** under `src/utils/OutlinePrompts/`, governed by the shared utilities in `Framework/shared.ts`, the prompt registry in `Framework/promptCatalogue.ts`, and the deterministic + LLM-assisted router in `Framework/OutlineHandler_Prompt.ts`.

It incorporates all architectural conventions established in Phases 1 and 2 as well as all hardening rules from the Phase 1/2 audit (domain/unit-scoped history selection, input-vs-edit replacement policy, read-only chat enforcement, gated untagged JSON fallback, and `matchedBy` route-signal reporting).

### 1.1 Core Curriculum & Prompt Engineering Frameworks Applied to Phase 3
1. **Constructive Alignment (John Biggs, 1996) & Revised Bloom's Taxonomy (Anderson & Krathwohl, 2001)**:
   - Every confirmed Chapter from Phase 2 receives **4 progressive Bloom's Taxonomy learning objectives** ascending from lower-order to higher-order cognition:
     - **Objective 1 (Remember / Understand)**: Identify, define, state, or describe foundational concepts and terminology.
     - **Objective 2 (Understand / Apply)**: Explain, classify, interpret, or calculate core conceptual mechanisms and relationships.
     - **Objective 3 (Apply / Analyze)**: Apply, compare, contrast, differentiate, or analyze multi-variable scenarios and applications.
     - **Objective 4 (Analyze / Evaluate / Create)**: Evaluate, justify, predict, synthesize, or design solutions for complex or novel problems.
   - **Strict Phrasing Contract**: Every objective MUST begin with `"You will be able to "` and MUST NOT prefix or suffix Bloom tier labels (never `"1 · Remember: ..."`, `"Remember: ..."`, `"Students will be able to..."`, or trailing `"(Remember)"`).
   - **Bidirectional Topic ↔ Objective Alignment (`alignedObjectives: [1..4]`)**: Every Topic in a Chapter specifies `"alignedObjectives"` (`1..4`), and the union of `alignedObjectives` across a Chapter's 2–5 Topics **must cover all 4 objectives (`{1, 2, 3, 4}`)** with zero orphan Topics and zero uncovered objectives (`uncoveredObjectives: []`).
2. **Ausubel's Meaningful Learning & Gagné's Prior-Knowledge Activation (`prerequisites`)**:
   - Every Chapter includes **3 to 5 learner-voiced prerequisite statements** starting strictly with `"I know ..."` (e.g., `"I know how to measure distance in metres and time in seconds."`) that bridge prior Chapters/grades to the Chapter's 4 objectives.
3. **Conceptual Chapter Framing vs. Procedural Activity (`description` & `summary`)**:
   - `description` (2–3 sentences): Introduces what learners will understand conceptually in the Chapter (never physical classroom/lab actions or worksheet instructions).
   - `summary` (2–4 sentences): Reviewer-facing overview shown on the Chapter report card's **Summary** section, describing what to expect in the Chapter and how its 2–5 Topics progress in teaching order.
   - `sections` (`[{ "title": "...", "items": ["..."] }]`): Groups consecutive Topics in teaching order for the Chapter card's **Sections** list.
4. **Cognitive Load & Topic Granularity (Sweller; Strict 2–5 Topics per Chapter Rule)**:
   - Every Chapter MUST contain **strictly 2 to 5 Topics (`2 <= topics.length <= 5`)** — never 1 single monolithic Topic and never more than 5 Topics.
   - Supports all 4 Phase 2 → Phase 3 handoff modes (`Phase3TopicOptionMode`) triggered by `phase3TopicsPromptForReport` (`data-engine-figma-options-card="phase3-topics"`):
     - **Option A (`suggested` — `selectPhase3Mode:suggested:<unitTitle>`)**: Draft a suggested Topic list (2–5 Topics per Chapter) synthesized from the Chapter's Phase 2 `sections`, `alignedItems`, `integratedGaps`, and textbook `coordinates`.
     - **Option B (`sections` — `selectPhase3Mode:sections:<unitTitle>`)**: Use the confirmed Phase 2 Chapter `sections` directly 1-to-1 as the Topic titles (`2..5` Topics per Chapter), mapping each section's coordinates, sourceType, scopeNote, and `alignedObjectives` (`1..4`).
     - **Option C (`custom` — `selectPhase3Mode:custom:<unitTitle>`)**: Adopt the teacher's custom Topic titles (2–5 per Chapter) verbatim and map textbook coordinates, `sourceType`, `scopeNote`, and `alignedObjectives` (`1..4`) to those exact Topic titles.
     - **Option D (`other` — `selectPhase3Mode:other:<unitTitle>`)**: Follow the teacher's freeform pedagogical or structural instructions for Phase 3 while enforcing the 2–5 Topics per Chapter and 4/4 Bloom objective rules.
5. **Evidence-First Autoregressive Ordering (`(R, A)` Ordering)**:
   - Inside every Chapter object in `<aura_phase3_chapter_contents>`, concrete evidence and structural anchors are emitted **before** prose synthesis:
     - `id` → `chapter` → `existingChapterId` (if Existing) → `topics` (with `id`, `title`, `existingTopicId`, `sourceType`, `coordinates`, `alignedObjectives`, `scopeNote`) → `objectives` (`1..4`) → `prerequisites` (`"I know..."`) → `sections` → `description` → `summary`.
   - Inside the Unit root object, `chapters` is emitted **before** the Unit-level `summary` array.
6. **Dual-Envelope Output Contract (`<aura_message_bubble>` + `<aura_phase3_chapter_contents>`)**:
   - Input and Edit prompts emit `<aura_message_bubble>` (`phase: 3`, `chaptersTree` listing each Chapter and its numbered Topics `Topic 1.1`, `Topic 1.2`) followed by `<aura_phase3_chapter_contents>` and `<aura_action>{"intent":"conversation"}</aura_action>`.
   - Read-only Chat prompts emit `<aura_message_bubble>` (`phase: 3`, `mode: "feedback_chat"`, `status: "answered"`, `highlights`) + `<aura_action>{"intent":"conversation"}</aura_action>` with **zero** `<aura_phase3_chapter_contents>` tag, and `parseAnalyzedChatReply` enforces read-only behavior even if a small model emits the tag anyway.

---

## 2. Target File & Module Architecture

```text
src/utils/OutlinePrompts/
├── Framework/
│   ├── shared.ts                                         [UPDATE: Phase 3 shared constants, types, option detector, bubble parser/formatter, deterministic Option B builder, in-place chapter/topic merge helper]
│   ├── promptCatalogue.ts                                [UPDATE: Register 4 Phase 3 prompt entries + getPhase3PromptCatalogueEntries()]
│   └── OutlineHandler_Prompt.ts                          [UPDATE: Phase 3 state/result types, resolveOutlinePhase3Route, isOutlinePhase3Active, buildOutlinePhase3PromptForTarget, Phase 3 support in buildOutlineHandlerPrompt]
└── PhasesMode/
    ├── Input/
    │   ├── Empty/
    │   │   └── Phase3_Prompt.ts                          [IMPLEMENT: Greenfield Phase 3 Chapter Pedagogical Contents prompt (Options A–D)]
    │   └── Existing/
    │       └── Phase3_Prompt.ts                          [IMPLEMENT: Existing-Outline Phase 3 Chapter & Topic Tri-Source Audit/Upgrade prompt (Options A–D)]
    └── Feedback/
        ├── PhaseEdits/
        │   └── Phase3_Edit_Prompt.ts                     [IMPLEMENT: In-Place Phase 3 Chapter Contents Edit prompt + re-export mergeEditedPhase3Report]
        └── PhaseChats/
            └── Phase3_Chat_Prompt.ts                     [IMPLEMENT: Read-Only Phase 3 Pedagogical & Constructive Alignment Q&A Consultation prompt]
```

Integration files updated to wire Phase 3 end-to-end:
- `src/utils/engineContextSnapshot.ts`: Add `phase3OptionMode`, `phase3FeedbackMode`, `activePhase3UnitId`, `activePhase3UnitTitle`, and `existingPhase3Report` to `EngineOutlineSourceStatus`.
- `src/utils/stageAnalysisPrompts/outlinePrompt.ts`: Replace the inline Phase 3 block (lines 63–163) with `buildOutlinePhase3PromptForTarget(targetSnapshot)` when `isOutlinePhase3Active(targetSnapshot)` is true.
- `src/utils/stageAnalysisPrompts/index.ts`: Re-export all Phase 3 prompt builders, router helpers, and shared utilities; include `isOutlinePhase3Active(targetSnapshot)` in `getStageAnalysisPrompt` so active Phase 3 turns use the clean 7-block wrapper without conflicting Phase 6 `confirm_generation` / `proposal.breakdown` instructions.
- `src/utils/engineRequestHandler.ts`:
  - Re-export Phase 3 helpers.
  - Enhance `buildFocusedOutlinePhaseContext` so `PHASE 2 CONFIRMED COURSE STRUCTURE` includes each Chapter's `sections` and `estimatedTopics` (giving Phase 3 prompts and Option B `sections` complete visibility).
  - Add `selectLatestPhase3ReportForUnit(history, focus, fallbackReport)` so multi-Unit / multi-Domain sessions never leak or merge another Unit's Phase 3 report.
  - Update `parseOutlinePhase3ChapterContents(rawText, fallbackUnitTitle, options)` to normalize `"I know ..."` prerequisites (`normalizeOutlinePrerequisiteText`), support gated untagged JSON fallback only when `allowUntaggedJson` is true during active Phase 3 (rejecting Phase 4/5 chapter payloads with `headers`, `commentParts`, `plannedSegments`, `segments`, or `scenes`), and synthesize default `sections` from `topics` when omitted.
  - Update `parseAnalyzedChatReply` to:
    1. Enforce read-only chat (`isPhase3ChatTurn` ignores any `<aura_phase3_chapter_contents>` tag emitted by a model).
    2. Recover Option B (`sections`) deterministically via `buildDeterministicPhase3FromPhase2Unit` when the model omits `<aura_phase3_chapter_contents>` on a Phase 3 input turn.
    3. Merge partial Chapter edits in place via `mergeEditedPhase3Report` on edit turns (while replacing on input/option-switch turns).
    4. Parse `<aura_message_bubble>` (`parsePhase3MessageBubble`), fall back to `formatDeterministicPhase3Bubble`, and apply `formatPhase3IndentedChatText` so Chapter/Topic trees always render with clean nested markdown bullets.
- `src/app/components/EnginePage.tsx`:
  - Compute `existingPhase3ReportForUnit` using `selectLatestPhase3ReportForUnit` scoped to the focused Unit/Domain.
  - Route Phase 3 user turns through `resolveOutlinePhase3Route` when `phase2BCompleted` is true and either `!phase3Completed` or `Boolean(activePhase3Report)` (and the prompt is not an explicit Phase 4/5/6 confirmation).
  - Pass `phase3OptionMode` (on input routes only), `phase3FeedbackMode` (`'edit' | 'chat'`), `activePhase3UnitId`, `activePhase3UnitTitle`, and `existingPhase3Report` into `outlineSourceStatus`.
- `tests/engineContextLookup.test.mjs`: Add comprehensive unit and regression tests for the Phase 3 prompt architecture, router, Option B deterministic builder, in-place Chapter/Topic merge, read-only chat enforcement, and multi-Unit isolation.

---

## 3. Detailed Specification of Each Module

### 3.1 `src/utils/OutlinePrompts/Framework/shared.ts` (Phase 3 Additions)

#### A. Types & Interfaces
```ts
export type Phase3TopicOptionMode =
  | 'suggested'
  | 'sections'
  | 'custom'
  | 'other';

export interface Phase3PromptContext {
  targetSnapshot?: EngineTargetSnapshot;
  userPrompt?: string;
  optionMode?: Phase3TopicOptionMode;
  approvedPhase2Unit?: EngineOutlinePhase2BReport | null;
  existingPhase3Report?: EngineOutlinePhase3Report | null;
  focusedUnitId?: string | null;
  focusedUnitTitle?: string | null;
}

export interface Phase3MessageBubbleChapterNode {
  chapterTitle: string;
  topics: string[];
}

export interface Phase3MessageBubblePayload {
  phase: 3;
  mode: 'input_empty' | 'input_existing' | 'feedback_edit' | 'feedback_chat';
  status: 'awaiting_review' | 'updated_in_place' | 'answered';
  heading: string;
  overview: string;
  chaptersTree?: Phase3MessageBubbleChapterNode[];
  highlights?: Phase1MessageBubbleHighlight[];
  nextActionPrompt: string;
}
```

#### B. Shared Pedagogical & Formatting Rules (`shared.ts`)
- `PHASE3_PEDAGOGICAL_CONTENTS_BLOCK`:
  - `[BLOCK 2: PEDAGOGICAL & CURRICULUM AUTHORITY HIERARCHY (PHASE 3 CHAPTER CONTENTS)]`
  - Defines:
    1. **Locked Phase 2 Unit & Chapter Skeleton**: Keep the confirmed `unitId`, `unitTitle`, and ordered `chapters` (`id`, `chapter`, `existingChapterId`) from Phase 2 intact unless the teacher explicitly asks to rename/adjust a Chapter during Phase 3.
    2. **Strict 4-Rung Progressive Bloom Objectives (`objectives`)**: Exactly 4 objectives per Chapter ascending Remember/Understand → Understand/Apply → Apply/Analyze → Analyze/Evaluate/Create; every objective starts strictly with `"You will be able to "` with zero Bloom tier labels or parenthetical suffixes.
    3. **Ausubel / Gagné Prior-Knowledge Prerequisites (`prerequisites`)**: 3 to 5 learner-voiced statements per Chapter starting strictly with `"I know ..."`.
    4. **Conceptual Chapter `description` & Reviewer `summary`**: `description` is 2–3 conceptual sentences on what learners will understand (never physical lab/classroom procedures); `summary` is 2–4 sentences previewing the Chapter's scope and topics in teaching order.
    5. **Strict 2–5 Topics per Chapter & Constructive Alignment (`topics`)**: `2 <= topics.length <= 5` strictly; each Topic carries `id`, `title`, optional `existingTopicId`, `sourceType` (`"textbook" | "synthesized" | "upgrade"`), verbatim `coordinates` (`["fileId:pos"]`), `alignedObjectives` (`[1..4]`), and `scopeNote`. Across a Chapter's 2–5 Topics, all 4 objectives (`1, 2, 3, 4`) MUST be covered.
- `PHASE3_INDENTED_HIERARCHY_RULE`:
  - Requires visible Chapter & Topic lists in `<aura_message_bubble>` (`chaptersTree`) to nest `Topic M.1`, `Topic M.2` underneath `Chapter M`.
- `detectPhase3OptionMode(userPrompt?: string): Phase3TopicOptionMode`:
  - Detects Option B (`'sections'`) when the prompt matches `/\bselectPhase3Mode:sections\b|\buse\s+the\s+chapter\s+sections\s+(?:directly\s+)?as\s+(?:the\s+)?topic\s+titles\b|\bchapter\s+sections\s+as\s+topics\b|\boption\s*b\b/i`.
  - Detects Option A (`'suggested'`) when empty or matching `/\bselectPhase3Mode:suggested\b|\bdraft\s+a\s+suggested\s+topic\s+list\b|\boption\s*a\b/i` or the standard Phase 2 → Phase 3 confirmation (`Confirmed Course Structure for Unit "..." ... Proceed to Phase 3: Chapter Pedagogical Contents` without `"use the Chapter Sections"` or custom topic lists).
  - Detects Option C (`'custom'`) when matching `/\bselectPhase3Mode:custom\b|\b(?:my|our)\s+own\s+custom\s+topic\s+titles\b|\bchapter\s*\d+[\s\S]*\btopic\s*\d+(?:\.\d+)?\s*[:–—-]/i`.
  - Detects Option D (`'other'`) for any other non-empty freeform instruction.
- `parsePhase3MessageBubble(rawReply: string, parsedReport?: EngineOutlinePhase3Report | null)` & `formatDeterministicPhase3Bubble(report: EngineOutlinePhase3Report, mode)` & `formatPhase3IndentedChatText(rawText: string, report: EngineOutlinePhase3Report)`:
  - Mirrors `parsePhase2MessageBubble`, `formatDeterministicPhase2Bubble`, and `formatPhase2IndentedChatText`, rendering each Chapter and its 2–5 Topics as:
    ```markdown
    - **Chapter 1: Kinematics and Uniform Motion**
      - Topic 1.1: Scalar Speed and Vector Velocity
      - Topic 1.2: Uniform Acceleration and Motion Graphs
    ```
- `buildDeterministicPhase3FromPhase2Unit(unit: EngineOutlinePhase2BReport, optionMode: 'sections' | 'suggested'): EngineOutlinePhase3Report`:
  - Pure deterministic fallback used when a weak model omits `<aura_phase3_chapter_contents>` on a Phase 3 input turn (especially Option B `sections`).
  - For each Chapter in `unit.chapters`:
    - Extracts 2–5 Topic seeds from `ch.sections` (if `< 2`, splits or supplements from `ch.alignedItems` / `ch.integratedGaps`; if `> 5`, consolidates trailing sections into the 5th Topic so `2 <= topics.length <= 5` holds strictly).
    - Assigns `id: "topic-${cIdx + 1}-${tIdx + 1}"`, `title`, `sourceType` (`"synthesized"` if matched to an `[synthesize]` gap, `"upgrade"` if `unit.isExistingUnit` and matched to an `[upgrade]` gap, else `"textbook"`), `coordinates` copied from `ch.coordinates`, `scopeNote` from the section's `items` / Chapter `rationale`, and distributes `alignedObjectives` across the 2–5 Topics so `{1, 2, 3, 4}` are 100% covered (`uncoveredObjectives` is empty).
    - Generates 4 progressive `"You will be able to ..."` objectives grounded in the Chapter title and Topic titles, 3 `"I know ..."` prerequisites, `description`, `summary`, and `sections`.
- `mergeEditedPhase3Report(existingReport: EngineOutlinePhase3Report, incomingReport: EngineOutlinePhase3Report): EngineOutlinePhase3Report`:
  - Preserves `existingReport.unitId`, `existingReport.unitTitle` (unless explicitly renamed), and `existingReport.isExistingUnit`.
  - If the model emits only the modified Chapter(s) during a Phase 3 edit turn (`incomingReport.chapters.length < existingReport.chapters.length`) or emits updated Chapters matching existing Chapters by `id`, `existingChapterId`, or normalized `chapter` title, merges each incoming Chapter in place while preserving untouched sibling Chapters at their original positions and preserving `existingChapterId` / `existingTopicId` on matched Chapters and Topics.
  - Recomputes `uncoveredObjectives` on every merged Chapter and refreshes the Unit-level `summary` if the incoming report did not supply one.

---

### 3.2 `src/utils/OutlinePrompts/Framework/promptCatalogue.ts`

Add `emitsPhase3ContentsTag?: boolean` to `OutlinePromptCatalogueEntry`, register the 4 Phase 3 catalogue entries, and export `getPhase3PromptCatalogueEntries()`:
1. `'PhasesMode/Input/Empty/Phase3_Prompt'` (`subMode: 'InputEmpty'`, `phase: 3`, `targetLevel: 'Chapter'`, `mutatesReportInPlace: false`, `emitsPhase3ContentsTag: true`, `requiresExistingOutline: false`, `requiresActivePhaseReport: false`).
2. `'PhasesMode/Input/Existing/Phase3_Prompt'` (`subMode: 'InputExisting'`, `phase: 3`, `targetLevel: 'Chapter'`, `mutatesReportInPlace: false`, `emitsPhase3ContentsTag: true`, `requiresExistingOutline: true`, `requiresActivePhaseReport: false`).
3. `'PhasesMode/Feedback/PhaseEdits/Phase3_Edit_Prompt'` (`subMode: 'FeedbackEdit'`, `phase: 3`, `targetLevel: 'Chapter'`, `mutatesReportInPlace: true`, `emitsPhase3ContentsTag: true`, `requiresExistingOutline: null`, `requiresActivePhaseReport: true`).
4. `'PhasesMode/Feedback/PhaseChats/Phase3_Chat_Prompt'` (`subMode: 'FeedbackChat'`, `phase: 3`, `targetLevel: 'Chapter'`, `mutatesReportInPlace: false`, `emitsPhase3ContentsTag: false`, `requiresExistingOutline: null`, `requiresActivePhaseReport: true`).

---

### 3.3 `src/utils/OutlinePrompts/Framework/OutlineHandler_Prompt.ts`

#### A. Phase 3 Router State & Result Interfaces
```ts
export interface OutlinePhase3HandlerState {
  hasExistingOutline: boolean;
  activePhase: 1 | 2 | 3 | 4 | 5 | 6;
  activeFeedbackPhase?: 1 | 2 | 3 | 4 | 5 | 6 | null;
  activeUnitId?: string | null;
  activeUnitTitle?: string | null;
  hasPhase3ReportForActiveUnit: boolean;
  phase2Completed: boolean;
  phase3Completed?: boolean;
  explicitFeedbackMode?: 'edit' | 'chat' | null;
  explicitOptionMode?: Phase3TopicOptionMode | null;
}

export interface OutlinePhase3RouteResult {
  routeType:
    | 'input_empty'
    | 'input_existing'
    | 'feedback_edit'
    | 'feedback_chat';
  promptId: OutlinePromptId;
  optionMode: Phase3TopicOptionMode;
  targetUnitId?: string | null;
  targetUnitTitle?: string | null;
  matchedBy: OutlineRouteSignal;
  reason: string;
}
```

#### B. Phase 3 Regexes & `resolveOutlinePhase3Route`
- `PHASE3_OPTION_SWITCH_OR_INIT_RE`:
  - Matches `/\bConfirmed\s+Course\s+Structure\b[\s\S]*\bPhase\s*3\b|\bselectPhase3Mode:(?:suggested|sections|custom|other)\b|\bdraft\s+a\s+suggested\s+topic\s+list\b|\buse\s+the\s+chapter\s+sections\s+(?:directly\s+)?as\s+(?:the\s+)?topic\s+titles\b|\bswitch\s+to\s+option\s*[abcd]\b|\buse\s+option\s*[abcd]\b|\bre-?run\s+phase\s*3\b/i`.
- `PHASE3_POLITE_MODAL_EDIT_RE`:
  - Matches polite requests (`can/could/would/should you/we`, `why don't we/you`) followed by Phase 3 mutation verbs (`rename`, `retitle`, `merge`, `combine`, `split`, `divide`, `reorder`, `re-order`, `swap`, `move`, `add`, `insert`, `include`, `remove`, `delete`, `drop`, `change`, `update`, `edit`, `revise`, `modify`, `rewrite`, `reword`, `align`, `cover`, `map`).
- `PHASE3_EDIT_MUTATION_RE`:
  - Matches direct mutations on Phase 3 entities (`rename`, `retitle`, `merge`, `combine`, `split`, `divide`, `reorder`, `re-order`, `swap`, `move\s+(?:topic|objective|prerequisite)`, `add\s+(?:a\s+)?(?:topic|objective|prerequisite)`, `insert`, `remove\s+(?:topic|objective|prerequisite)`, `delete`, `drop`, `change`, `update`, `edit`, `revise`, `modify`, `rewrite`, `reword`, `use\s+(?:the\s+)?(?:chapter\s+)?sections\s+as\s+topics`, `cover\s+objective\s*\d`).
- `PHASE3_CHAT_INQUIRY_RE`:
  - Matches read-only diagnostic questions (`why is`, `why was`, `why did`, `why are`, `what does`, `what is`, `which objective`, `which topic`, `which textbook`, `where is`, `how many`, `how does`, `is objective`, `are all 4 objectives`, `explain`, `tell me more`, `show me`).
- `resolveOutlinePhase3Route(userPrompt, state)`:
  1. If `state.explicitFeedbackMode` (`'edit' | 'chat'`) and `state.hasPhase3ReportForActiveUnit`, route with `matchedBy: 'explicit_feedback_mode'`.
  2. If `!state.hasPhase3ReportForActiveUnit`, route to `input_existing` / `input_empty` with `matchedBy: 'initial_or_rerun'`.
  3. If `PHASE3_OPTION_SWITCH_OR_INIT_RE.test(cleaned)`, route to `input_existing` / `input_empty` with `matchedBy: 'option_switch'`.
  4. If `state.activePhase === 3 || state.activeFeedbackPhase === 3`, classify using the shared `classifyOutlineFeedback(cleaned, { politeModalEdit: PHASE3_POLITE_MODAL_EDIT_RE, mutation: PHASE3_EDIT_MUTATION_RE, inquiry: PHASE3_CHAT_INQUIRY_RE })` so wh-questions containing mutation verbs and acknowledgements always route to `feedback_chat`, while polite modal edits, suggestion idioms (`"Why not merge Topic 1.1 and 1.2?"`), and imperative edits route to `feedback_edit`.
  5. Otherwise default to `input_existing` / `input_empty` with `matchedBy: 'default_fallback'`.

#### C. Active-Phase Guard & Prompt Dispatcher
- `isOutlinePhase3Active(targetSnapshot?: EngineTargetSnapshot): boolean`:
  - Returns `false` if `!status` or `isOutlinePhase1Active(targetSnapshot)` or `isOutlinePhase2Active(targetSnapshot)`.
  - Returns `true` when `!status.phase3Completed || status.phase3FeedbackMode === 'edit' || status.phase3FeedbackMode === 'chat'`.
- `buildOutlinePhase3PromptForTarget(targetSnapshot?: EngineTargetSnapshot, options?: Omit<Phase3PromptContext, 'targetSnapshot'>): string`:
  - Resolves `existingPhase3Report`, `approvedPhase2Unit`, `userPrompt`, `focusedUnitId`, and `focusedUnitTitle` from `options` and `targetSnapshot.outlineSourceStatus`.
  - Calls `resolveOutlinePhase3Route` and dispatches to `buildPhase3EditPrompt`, `buildPhase3ChatPrompt`, `buildPhase3ExistingPrompt`, or `buildPhase3EmptyPrompt`.
- Extend `buildOutlineHandlerPrompt` and `parseOutlineHandlerRoute` so `state.activePhase === 3` uses `getPhase3PromptCatalogueEntries()`, `hasPhase3ReportForActiveUnit`, and `targetPhase: 3`.

---

### 3.4 The 4 Phase 3 Prompt Modules (7-Block Anatomy)

Every Phase 3 prompt module follows the exact 7-Block anatomy used in Phases 1 and 2:
- `[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]`
- `[BLOCK 2: PEDAGOGICAL & CURRICULUM AUTHORITY HIERARCHY (PHASE 3 CHAPTER CONTENTS)]` (`PHASE3_PEDAGOGICAL_CONTENTS_BLOCK`)
- `[BLOCK 3: STEP-BY-STEP PROCEDURAL EXECUTION SEQUENCE]`
- `[BLOCK 4: FIXED DUAL-OUTPUT SCHEMA CONTRACT (EVIDENCE-FIRST (R, A) KEY ORDERING)]`
- `[BLOCK 5: MINIMAL FEW-SHOT EXEMPLAR]`
- `[BLOCK 6: DYNAMIC CONTEXT VARIABLES (BOUNDED & SERIALIZED)]`
- `[BLOCK 7: FINAL OUTPUT TRIGGER]`

#### Module 1: `src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase3_Prompt.ts` (`buildPhase3EmptyPrompt`)
- **Role**: Greenfield Phase 3 Chapter Pedagogical Contents generator for the confirmed Phase 2 Unit & Chapters.
- **Procedural Steps (Block 3)**:
  - **Step 1 (Lock Confirmed Phase 2 Unit & Chapter Skeleton)**: Copy `unitId`, `unitTitle`, and each confirmed Chapter's `id` and `chapter` title from Phase 2 (`PHASE2_CONFIRMED_UNIT_TITLE_RULE`).
  - **Step 2 (Derive 2–5 Ordered Topics per Chapter per `optionMode`)**:
    - `optionMode === "suggested"` (Option A): Synthesize 2 to 5 sequential Topics per Chapter from the Chapter's Phase 2 `sections`, `alignedItems`, `integratedGaps`, and textbook `coordinates`.
    - `optionMode === "sections"` (Option B): Adopt the Chapter's Phase 2 `sections` directly 1-to-1 as the Topic titles (consolidating only if a Chapter had > 5 sections or splitting into 2 if it had 1 section, so `2 <= topics.length <= 5` holds strictly).
    - `optionMode === "custom"` or `"other"` (Options C / D): Adopt the teacher's custom Topic titles or structural instructions verbatim while enforcing `2 <= topics.length <= 5`.
  - **Step 3 (Populate Evidence-First Topic Fields & Constructive Alignment `1..4`)**:
    - For each Topic, emit `id` (`"topic-1-1"`), `title`, `sourceType` (`"textbook" | "synthesized" | "upgrade"`), verbatim `coordinates` (`["fileId:pos"]`), `alignedObjectives` (`[1..4]`), and `scopeNote`.
    - Verify that across the 2–5 Topics of each Chapter, **all 4 objectives (`1, 2, 3, 4`) are covered**.
  - **Step 4 (Author 4 Progressive Bloom `objectives` & 3–5 `"I know..."` `prerequisites`)**:
    - Write 4 progressive Bloom objectives starting strictly with `"You will be able to "` (no Bloom labels) and 3–5 prerequisites starting strictly with `"I know ..."`.
  - **Step 5 (Author Chapter `sections`, Conceptual `description`, Reviewer `summary`, and Unit `summary`)**:
    - Group consecutive Topics into `sections` (`[{ "title": "...", "items": ["<Topic Title>"] }]`), write the 2–3 sentence conceptual `description` and 2–4 sentence reviewer `summary`, and finally write the Unit-level `summary` array after `chapters`.
  - **Step 6 (Single-Turn Dual Envelope Emission)**:
    - Emit `<aura_message_bubble>` (with `chaptersTree`) + `<aura_phase3_chapter_contents>` + `<aura_action>{"intent":"conversation"}</aura_action>`.

#### Module 2: `src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase3_Prompt.ts` (`buildPhase3ExistingPrompt`)
- **Role**: Existing-Outline Tri-Source Phase 3 Chapter Pedagogical Contents reconciliation & upgrade prompt.
- **Key Existing-Outline Rules**:
  - Preserves `unitId`, `isExistingUnit: true`, each Chapter's `existingChapterId`, and each existing Topic's `existingTopicId` (copied verbatim from `[id: ...]` in `context.target.currentSummary` / `Aura_Source.final_structure`).
  - Audits existing chapter descriptions, objectives, prerequisites, and topics against the Syllabus and Textbook:
    - Upgrades existing objectives to 4 progressive `"You will be able to ..."` Bloom objectives when fewer than 4, non-progressive, or mis-phrased.
    - Upgrades or supplements `"I know ..."` prerequisites to 3–5 statements.
    - Marks existing aligned topics as `sourceType: "textbook"` (or `"upgrade"` when enriched with missing syllabus depth/coordinates) and newly added gap topics as `"synthesized"` or `"textbook"`.
    - Enforces `2 <= topics.length <= 5` and 4/4 `alignedObjectives` coverage per Chapter.

#### Module 3: `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase3_Edit_Prompt.ts` (`buildPhase3EditPrompt` + `mergeEditedPhase3Report`)
- **Role**: In-Place Phase 3 Chapter Pedagogical Contents editor.
- **Supported In-Place Edit Operations**:
  1. **Rename / Reword / Add / Remove / Merge / Split / Reorder Topics** within a Chapter while strictly keeping `2 <= topics.length <= 5` and preserving `coordinates` and `existingTopicId`s.
  2. **Switch Topic Structure to Chapter Sections** (e.g., `"Use the Chapter Sections as the Topic titles"` after the Phase 3 report is already displayed).
  3. **Rewrite or Upgrade Bloom `objectives` (`1..4`)** while maintaining `"You will be able to "` phrasing and updating `topics[].alignedObjectives` so all 4 objectives remain covered (`uncoveredObjectives: []`).
  4. **Edit `"I know..."` `prerequisites`, Conceptual `description`, Reviewer `summary`, or `sections`**.
  5. **Sibling Chapter Preservation**: Preserve all untouched Chapters, `unitId`, `existingChapterId`, `existingTopicId`, and `coordinates` verbatim.

#### Module 4: `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase3_Chat_Prompt.ts` (`buildPhase3ChatPrompt`)
- **Role**: Read-Only Phase 3 Pedagogical & Constructive Alignment Consultation (`mode: "feedback_chat"`, `status: "answered"`).
- **Diagnostic Probe Categories**:
  1. **Constructive Alignment & Uncovered Objective Probe**: Explain which Topics cover Objectives `1..4` and why any warning was raised.
  2. **Bloom Progression & Cognitive Depth Probe**: Explain how the 4 objectives progress from Remember/Understand to Analyze/Evaluate/Create for the target grade level.
  3. **Topic Granularity & Coordinate Traceability Probe**: Explain how Phase 2 Chapter `sections`, textbook `[id: fileId:pos]` coordinates, and `integratedGaps` were mapped into the Chapter's 2–5 Topics.
  4. **Prerequisite Readiness Probe**: Explain why specific `"I know ..."` prerequisites were chosen.
- **Strict Read-Only Rule**: Emits `<aura_message_bubble>` + `<aura_action>{"intent":"conversation"}</aura_action>` only. Never emits `<aura_phase3_chapter_contents>`.

---

## 4. Parser, Context & Runtime Wiring Details

### 4.1 `buildFocusedOutlinePhaseContext` (`src/utils/engineRequestHandler.ts`)
In `PHASE 2 CONFIRMED COURSE STRUCTURE` (around line 3235 of `src/utils/engineRequestHandler.ts`), include each Phase 2 Chapter's `sections` and `estimatedTopics` so Phase 3 prompts have the exact section titles and planned topic counts in `status.focusedDomainSummary`:
```ts
const listedSections = (readCardSections(ch.sections) ?? []).map(sec =>
  sec.items?.length ? `${sec.title} (${sec.items.join(', ')})` : sec.title,
);
// Appended to each Chapter bullet:
// + (listedSections.length > 0 ? ` | Chapter Sections: ${listedSections.join('; ')}` : '')
// + (typeof ch.estimatedTopics === 'number' ? ` | Estimated Topics: ${ch.estimatedTopics}` : '')
```

### 4.2 Domain/Unit-Scoped Phase 3 Report Selector (`selectLatestPhase3ReportForUnit`)
Add `selectLatestPhase3ReportForUnit(history, focus, fallbackReport)` in `src/utils/engineRequestHandler.ts`:
- Scans `history` from newest to oldest for assistant messages with a non-empty `msg.phase3Report`.
- Matches the report against `focus.unitId`, `focus.unitTitle`, or `focus.domainTitle` using `buildOutlineDomainLineage(history)` so a Unit entering Phase 3 never inherits or merges into another Unit's or another Domain's `phase3Report`.
- Falls back to `fallbackReport` (`activePhase3Report`) only when it belongs to the focused Unit/Domain.

### 4.3 `parseOutlinePhase3ChapterContents` Enhancements (`src/utils/engineRequestHandler.ts`)
1. **Prerequisite Normalization (`normalizeOutlinePrerequisiteText`)**:
   - Strips leading bullets/numbers (`1.`, `•`, `-`, `P1:`) and normalizes `"Students know..."` / `"Learner knows..."` / bare clauses so every prerequisite starts with `"I know "` (preserving existing `"I know..."` statements verbatim).
2. **Gated Untagged Fenced JSON Fallback (`options?: { allowUntaggedJson?: boolean }`)**:
   - Matches `<aura_phase3_chapter_contents>` first.
   - Only when `options?.allowUntaggedJson` is true (active Phase 3 non-chat turn) and no other phase tag (`<aura_phase1_domains>`, `<aura_phase2a_subdomains>`, `<aura_phase2b_structure>`, `<aura_phase4_mapping>`, `<aura_phase5_segmentation>`) is present, accepts a fenced JSON block containing `"chapters"` and `"objectives"` / `"topics"`, provided its chapters/topics do **not** contain Phase 4/5 keys (`headers`, `commentParts`, `plannedSegments`, `segments`, `scenes`).
3. **Default Chapter `sections` Synthesis**:
   - When a parsed Chapter has `topics.length > 0` but omits `sections`, derives `sections` from `topics` (`topics.map(t => ({ title: t.title, ...(t.scopeNote ? { items: [t.scopeNote] } : {}) }))`) so the right-hand Review Report card always displays populated Sections under its Summary.

### 4.4 `parseAnalyzedChatReply` Phase 3 Pipeline (`src/utils/engineRequestHandler.ts`)
1. **Read-Only Chat Gate**:
   - `const isPhase3ChatTurn = outlineStatus?.phase3FeedbackMode === 'chat';`
   - When `isPhase3ChatTurn` is true, `phase3Report` is `null` even if the model emitted `<aura_phase3_chapter_contents>`.
2. **Active Phase 3 Detection & Untagged JSON Gate**:
   - `isPhase3ContentsTurn` is true when `outlineStatus?.phase2BCompleted && !isOutlinePhase1Active && !isOutlinePhase2Active && !isPhase3ChatTurn && (!outlineStatus?.phase3Completed || outlineStatus?.phase3FeedbackMode === 'edit')`.
3. **Deterministic Option B (`sections`) Recovery**:
   - If `parsedPhase3ReportRaw` is `null` on a Phase 3 input turn (`!outlineStatus?.phase3FeedbackMode`) and `activePhase3OptionMode === 'sections'`, locates the focused Unit in `existingPhase2Units` and builds the Phase 3 report via `buildDeterministicPhase3FromPhase2Unit(matchedUnit, 'sections')`.
4. **In-Place Merge vs. Input Replacement**:
   - On edit turns (`outlineStatus?.phase3FeedbackMode === 'edit'`) or non-input turns where `existingPhase3Report` exists and `parsedPhase3ReportRaw.chapters.length < existingPhase3Report.chapters.length`, calls `mergeEditedPhase3Report(existingPhase3Report, parsedPhase3ReportRaw)`.
   - On Phase 3 input/option-switch turns (`Boolean(outlineStatus?.phase3OptionMode) && !outlineStatus?.phase3FeedbackMode`), replaces the report cleanly.
5. **Dual-Envelope Bubble & Indented Chapter/Topic Hierarchy**:
   - Parses `phase3Bubble = parsePhase3MessageBubble(rawReply, phase3Report)`, falls back to `formatDeterministicPhase3Bubble(phase3Report, ...)` when prose is empty/minimal, and formats visible chat text through `formatPhase3IndentedChatText(rawCleanText, phase3Report)`.

### 4.5 `EnginePage.tsx` Phase 3 Routing Integration
In `replyInChat` (right after the Phase 2 routing block around line 5305):
- Compute `existingPhase3ReportForUnit` via `selectLatestPhase3ReportForUnit(chatHistoryForTurn, { unitId: activePhase2UnitId ?? resolvedPhase2Domain?.unitId ?? null, unitTitle: focusedDomainTitle ?? null, domainTitle: resolvedPhase2Domain?.title ?? null }, activePhase3Report)`.
- When `phase1Completed && !phase1FeedbackMode && phase2BCompleted && !phase2FeedbackMode && (!phase3Completed || Boolean(activePhase3Report))` and the prompt does not match a Phase 4/5/6 confirmation (`/\bConfirmed\s+(?:Chapter\s+(?:Pedagogical\s+)?Contents|Content\s+Mapping|Mapped\s+Contents|Segmentation|Segments)\b/i`):
  - Call `resolveOutlinePhase3Route(text, { hasExistingOutline, activePhase: 3, activeFeedbackPhase: existingPhase3ReportForUnit ? 3 : null, activeUnitId: existingPhase3ReportForUnit?.unitId ?? activePhase2UnitId, activeUnitTitle: existingPhase3ReportForUnit?.unitTitle ?? focusedDomainTitle ?? null, hasPhase3ReportForActiveUnit: Boolean(existingPhase3ReportForUnit), phase2Completed: true, phase3Completed })`.
  - If `p3Route.routeType === 'feedback_edit'`, set `phase3FeedbackMode = 'edit'` and `phase3Completed = false`.
  - If `p3Route.routeType === 'feedback_chat'`, set `phase3FeedbackMode = 'chat'` and `phase3Completed = false`.
  - If `p3Route.routeType === 'input_empty' || p3Route.routeType === 'input_existing'`, set `phase3OptionMode = p3Route.optionMode` and `phase3Completed = false`.
- Include `phase3OptionMode`, `phase3FeedbackMode`, `activePhase3UnitId`, `activePhase3UnitTitle`, and `existingPhase3Report` in `outlineSourceStatus`.

---

## 5. Verification & Test Strategy

1. **Automated Unit & Regression Suite (`tests/engineContextLookup.test.mjs`)**:
   - Verify all 4 Phase 3 prompt entries in `OUTLINE_PROMPT_CATALOGUE` and `getPhase3PromptCatalogueEntries()`.
   - Verify `detectPhase3OptionMode` and `resolveOutlinePhase3Route` across Options A (`suggested`), B (`sections`), C (`custom`), and D (`other`), polite modal edits, direct Topic/Objective mutations, wh-questions containing mutation verbs (`matchedBy: 'interrogative_question'`), and acknowledgements (`matchedBy: 'acknowledgement'`).
   - Verify all 4 Phase 3 prompt builders (`buildPhase3EmptyPrompt`, `buildPhase3ExistingPrompt`, `buildPhase3EditPrompt`, `buildPhase3ChatPrompt`) emit all 7 blocks (`[BLOCK 1:` .. `[BLOCK 7:`), enforce Evidence-First key ordering (`topics` -> `objectives` -> `prerequisites` -> `sections` -> `description` -> `summary`, and `chapters` before Unit `summary`), and that `getStageAnalysisPrompt('Outline', p3Snapshot)` uses the clean 7-block wrapper.
   - Verify `<aura_message_bubble>` (`chaptersTree`) parsing, `normalizeOutlinePrerequisiteText` (`"I know ..."`), `normalizeOutlineObjectiveText` (`"You will be able to ..."`), >5 topics consolidation, and `uncoveredObjectives` detection.
   - Verify deterministic Option B (`sections`) recovery via `buildDeterministicPhase3FromPhase2Unit` when a model omits `<aura_phase3_chapter_contents>`.
   - Verify `mergeEditedPhase3Report` preserves untouched sibling Chapters and `existingChapterId`/`existingTopicId` on single-Chapter edits, while Phase 3 input/option-switch turns replace the report cleanly and Phase 3 chat turns remain strictly read-only.
   - Verify `selectLatestPhase3ReportForUnit` isolates Phase 3 reports across multiple Units/Domains.
2. **Type-Check & Bundle Check**:
   - Run `tsc --noEmit` to verify zero new TypeScript errors vs. the 342 pre-existing baseline.
   - Run the esbuild bundle check on `src/app/components/EnginePage.tsx` and the full 4-file node test suite (`tests/engineContextLookup.test.mjs`, `tests/outlineReportSummary.test.mjs`, `tests/engineChatWiring.test.mjs`, `tests/outlineCurriculumPersistence.test.mjs`).
