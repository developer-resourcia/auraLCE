# Outline Phase 5 Modular Prompt Architecture & Pedagogical Engineering Plan (`PhasesMode` Input, Feedback & `Framework` Router)

## 1. Executive Architectural Overview & Design Foundations

This plan upgrades **Outline Phase 5 (Segmentation: Micro-Objective Content Slicing, Source-Language Fidelity & Single-Paragraph English Downstream-AI Directives)** from an inline block inside `src/utils/stageAnalysisPrompts/outlinePrompt.ts` (lines 88–178) into a **modular, 4-file prompt architecture** under `src/utils/OutlinePrompts/`, governed by `Framework/shared.ts`, `Framework/promptCatalogue.ts`, and `Framework/OutlineHandler_Prompt.ts`.

It follows the exact 7-Block architecture, Evidence-First `(R, A)` key ordering, dual-envelope `<aura_message_bubble>` contract, and audit-hardened routing/scoping patterns implemented across Phases 1, 2, 3, and 4, while seamlessly supporting Phase 5's **5 Option Modes (`Options A–E`)**, **Single-Segment Sequential Execution Loop** (`phase5TargetTopicPrompt` + `mergeOutlinePhase5TopicIntoReport`), **Targeted Segment/Topic/Chapter Refinements** (`resolvePhase5RefinementTopicTargets`), and **Read-Only Diagnostic Q&A Consultations** (`Phase5_Chat_Prompt`).

### 1.1 Scholarly Curriculum & Prompt-Engineering Research Foundations Applied to Phase 5
1. **Mayer's Segmenting Principle (2009) & Sweller's Intrinsic/Extraneous Load Partitioning (1988/2011)**:
   - Phase 4 already established each Topic's **1 to 3 teachable parts** (`plannedSegments`, with `id`, `title`, and `analysis`) and mapped/refined the parent Topic's source-language `content` and 5-part English `commentParts` / `comment`.
   - In Phase 5, each planned segment (`1 <= segments.length <= 3` per Topic) receives its exact slice of the parent Topic's Phase 4 `content` following its Phase 4 `analysis`, so teaching flows chronologically from Segment 1 to Segment $N$ without overlap, repetition, or omitted concepts.
2. **5-Option Segment Structuring (`Phase5SegmentOptionMode` — Options A, B, C, D, E)**:
   - Triggered by the interactive `phase5-segments` card (`data-engine-figma-options-card="phase5-segments"` in `EnginePage.tsx` lines 11786–11816) and processed by `applyPhase5SegmentModeToPhase4Report`:
     - **Option A (`planned` — `selectPhase5Mode:planned:<unitTitle>`)**: Use the planned micro-objective Segment titles (`1–3` per Topic) and split analysis from Phase 4.
     - **Option B (`sections` — `selectPhase5Mode:sections:<unitTitle>`)**: Use the `sections` under each Topic as the Segment titles (`1–3` per Topic).
     - **Option C (`headers` — `selectPhase5Mode:headers:<unitTitle>`)**: Use the mapped Source Headings (`headers[].title`) under each Topic as the Segment titles (`1–3` per Topic).
     - **Option D (`custom` — `selectPhase5Mode:custom:<unitTitle>`)**: Adopt the teacher's custom Segment titles (`1–3` per Topic) verbatim.
     - **Option E (`other` — `selectPhase5Mode:other:<unitTitle>`)**: Follow the teacher's freeform segmentation instructions while keeping `1 <= segments.length <= 3` per Topic.
3. **Bilingual Content Fidelity & Pure Standard Prose (`segments[].content`)**:
   - **Absolute Content-Language Rule**: Every segment `content` MUST remain in **exactly the same language as its parent Phase 4 source content**. Never translate, anglicize, or switch its language.
   - **Pure Standard Prose Rule**: Clean, markdown-free prose paragraphs split directly from the parent Topic's Phase 4 `content` (no `*` or `#` symbols; enforced deterministically by `cleanMappedContentProse`).
4. **Shulman PCK Micro-Objective Specification (`segments[].comment`)**:
   - **Absolute Comment-Language Rule**: Every segment `comment` MUST always be written in English, regardless of the language of the source content, syllabus, Topic, Segment title, or user input.
   - **Downstream-AI Generation Directive (Never a Teacher Speaking Script)**: `comment` is NOT a Teacher Speaking Script or lesson-delivery instruction. It is a strict single-paragraph directive for a downstream AI that will generate notes, explanations, Resources, examples, practice questions, quizzes, and assessments around the segment's core learning aim. When the segment contains practice, play, an activity, an investigation, or an experiment, the directive identifies its **underlying conceptual purpose or target skill** rather than reproducing procedural steps.
5. **Evidence-First Autoregressive `(R, A)` Key Ordering**:
   - Inside every **Segment** object: `id` → `title` → `existingSegmentId` (if Existing) → `sourceHeaderIds` → `analysis` → `content` → `comment` → `summary`.
   - Inside every **Topic** object: `id` → `title` → `existingTopicId` (if Existing) → `alignedObjectives` → `segments` → `sections` → `summary`.
   - Inside every **Chapter** object: `id` → `chapter` → `existingChapterId` (if Existing) → `topics` → `sections` → `summary`.
   - Inside the **Unit** root object: `unitId` → `unitTitle` → `isExistingUnit` → `chapters` → `summary`.
6. **Dual-Mode Execution Contract (Single-Segment Sequential Loop + Read-Only Consultation Bypass)**:
   - Currently in `src/app/components/EnginePage.tsx` (lines 6045–6157), any user message sent while Phase 5 is active falls into `resolvePhase5RefinementTopicTargets` and re-runs the sequential LLM segmentation loop—even when the teacher only asked a read-only question (`"Why was Topic 1.1 split into 2 segments?"`, `"What is the downstream-AI directive for Segment 1.1.1?"`, or `"Thanks!"`).
   - With `resolveOutlinePhase5Route`, read-only questions and acknowledgements route to `feedback_chat` (`phase5FeedbackMode = 'chat'`), **bypassing the sequential re-segmentation loop** to answer in a single read-only turn via `Phase5_Chat_Prompt` without mutating `phase5Report`.
   - Initial Phase 5 entry, Option A–E switches, `Resume Phase 5`, task retries, and targeted Segment/Topic/Chapter edits route to `input_empty`, `input_existing`, or `feedback_edit` and execute through the sequential segment-by-segment pipeline (or single-turn in direct API/test calls) using `buildOutlinePhase5PromptForTarget`.

### 1.2 Complete Codebase Audit of Phase 5 Touchpoints
| File | Current Role in Phase 5 | Planned Change |
| :--- | :--- | :--- |
| `src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase5_Prompt.ts` | Empty 0-byte scaffold file | Implement `buildPhase5EmptyPrompt(context)` (7-Block Greenfield Phase 5 prompt, Options A–E) |
| `src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase5_Prompt.ts` | Empty 0-byte scaffold file | Implement `buildPhase5ExistingPrompt(context)` (7-Block Existing-Outline Phase 5 prompt, Options A–E) |
| `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase5_Edit_Prompt.ts` | Empty 0-byte scaffold file | Implement `buildPhase5EditPrompt(context)` + re-export `mergeEditedPhase5Report` |
| `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase5_Chat_Prompt.ts` | Empty 0-byte scaffold file | Implement `buildPhase5ChatPrompt(context)` (7-Block Read-Only Phase 5 consultation prompt) |
| `src/utils/OutlinePrompts/Framework/shared.ts` | Phase 1–4 shared types & helpers | Add `Phase5SegmentOptionMode`, `Phase5PromptContext`, `Phase5MessageBubblePayload`, `PHASE5_SEGMENTATION_BLOCK`, `PHASE5_INDENTED_HIERARCHY_RULE`, `detectPhase5OptionMode`, `parsePhase5MessageBubble`, `formatDeterministicPhase5Bubble`, `formatPhase5IndentedChatText`, `buildDeterministicPhase5FromPhase4Report`, and `mergeEditedPhase5Report` |
| `src/utils/OutlinePrompts/Framework/promptCatalogue.ts` | Registers Phase 1–4 & Surgical entries | Add `emitsPhase5SegmentationTag?: boolean`, register all 4 Phase 5 catalogue entries, and export `getPhase5PromptCatalogueEntries()` |
| `src/utils/OutlinePrompts/Framework/OutlineHandler_Prompt.ts` | Phase 1–4 routers & dispatchers | Add `OutlinePhase5HandlerState`, `OutlinePhase5RouteResult`, `resolveOutlinePhase5Route`, `isOutlinePhase5Active`, `buildOutlinePhase5PromptForTarget`, and Phase 5 support in `buildOutlineHandlerPrompt` / `parseOutlineHandlerRoute` |
| `src/utils/engineContextSnapshot.ts` | `EngineOutlineSourceStatus` interface | Add `phase5OptionMode`, `phase5FeedbackMode`, `activePhase5UnitId`, `activePhase5UnitTitle`, and `existingPhase5Report` |
| `src/utils/stageAnalysisPrompts/outlinePrompt.ts` | Contains inline Phase 5 prompt block (lines 88–178) | Replace inline Phase 5 block with `buildOutlinePhase5PromptForTarget(targetSnapshot)` and return self-contained Phase 5 prompt on `isPhase5Turn` |
| `src/utils/stageAnalysisPrompts/index.ts` | Re-exports Phase 1–4 helpers; wraps active phase prompts | Re-export Phase 5 helpers and include `isOutlinePhase5Active(targetSnapshot)` in `getStageAnalysisPrompt` |
| `src/utils/engineRequestHandler.ts` | `parseOutlinePhase5Segmentation`, `mergeOutlinePhase5TopicIntoReport`, `parseAnalyzedChatReply` | Add `selectLatestPhase5ReportForUnit`, gated untagged JSON in `parseOutlinePhase5Segmentation`, read-only chat enforcement (`isPhase5ChatTurn`), deterministic Option A/B/C fallback (`buildDeterministicPhase5FromPhase4Report`), in-place merge (`mergeEditedPhase5Report`), and `<aura_message_bubble>` parsing in `parseAnalyzedChatReply` |
| `src/app/components/EnginePage.tsx` | Runs Phase 5 sequential segment loop (lines 6045–6450) and `proceedToPhase6` (line 7688) | Wire `selectLatestPhase5ReportForUnit` and `resolveOutlinePhase5Route`; bypass the sequential segment re-running loop when `phase5FeedbackMode === 'chat'` so read-only questions are answered in 1 turn without mutating `phase5Report` |
| `src/app/components/engine/outlinePhaseReview.ts` & `OutlineDomainReportView.tsx` | Renders `phase5Review` (`segments[].title`, `content`, `comment`, `sourceHeaderIds`) and `-->` FAB to Phase 6 | Verified compatible without changes |
| `src/utils/outlineCurriculum.ts` & `src/utils/engineChats.ts` | Persists `phase5_report` in chat messages and `phase_5` in `OutlineUnitWorkflow` | Verified compatible without changes |

---

## 2. Target File & Module Architecture

```text
src/utils/OutlinePrompts/
├── Framework/
│   ├── shared.ts                                         [UPDATE: Phase 5 shared constants, types, option detector, bubble parser/formatter, deterministic fallback builder, in-place segment/topic/chapter merge helper]
│   ├── promptCatalogue.ts                                [UPDATE: Register 4 Phase 5 prompt entries + getPhase5PromptCatalogueEntries()]
│   └── OutlineHandler_Prompt.ts                          [UPDATE: Phase 5 state/result types, resolveOutlinePhase5Route, isOutlinePhase5Active, buildOutlinePhase5PromptForTarget, Phase 5 support in buildOutlineHandlerPrompt]
└── PhasesMode/
    ├── Input/
    │   ├── Empty/
    │   │   └── Phase5_Prompt.ts                          [IMPLEMENT: Greenfield Phase 5 Segmentation prompt (Options A–E)]
    │   └── Existing/
    │       └── Phase5_Prompt.ts                          [IMPLEMENT: Existing-Outline Phase 5 Tri-Source Segmentation & Segment Identity Preservation prompt (Options A–E)]
    └── Feedback/
        ├── PhaseEdits/
        │   └── Phase5_Edit_Prompt.ts                     [IMPLEMENT: In-Place Phase 5 Segment Content/Directive/Split Edit prompt + re-export mergeEditedPhase5Report]
        └── PhaseChats/
            └── Phase5_Chat_Prompt.ts                     [IMPLEMENT: Read-Only Phase 5 Segmentation, Source-Language Slicing & Directive Q&A Consultation prompt]
```

---

## 3. Detailed Specification of Each Module

### 3.1 `src/utils/OutlinePrompts/Framework/shared.ts` (Phase 5 Additions)

#### A. Types & Interfaces
```ts
export type Phase5SegmentOptionMode =
  | 'planned'
  | 'sections'
  | 'headers'
  | 'custom'
  | 'other';

export interface Phase5PromptContext {
  targetSnapshot?: EngineTargetSnapshot;
  userPrompt?: string;
  optionMode?: Phase5SegmentOptionMode;
  targetTopicPrompt?: string | null;
  approvedPhase4Report?: EngineOutlinePhase4Report | null;
  existingPhase5Report?: EngineOutlinePhase5Report | null;
  focusedUnitId?: string | null;
  focusedUnitTitle?: string | null;
}

export interface Phase5MessageBubbleTopicNode {
  topicTitle: string;
  segments: string[];
}

export interface Phase5MessageBubbleChapterNode {
  chapterTitle: string;
  topics: Phase5MessageBubbleTopicNode[];
}

export interface Phase5MessageBubblePayload {
  phase: 5;
  mode: 'input_empty' | 'input_existing' | 'feedback_edit' | 'feedback_chat';
  status: 'awaiting_review' | 'updated_in_place' | 'answered';
  heading: string;
  overview: string;
  chaptersTree?: Phase5MessageBubbleChapterNode[];
  highlights?: Array<{ label: string; summary: string }>;
  nextActionPrompt: string;
}
```

#### B. Shared Pedagogical & Formatting Rules (`shared.ts`)
- `PHASE5_SEGMENTATION_BLOCK`:
  - `[BLOCK 2: MICRO-OBJECTIVE SEGMENTATION, SOURCE-LANGUAGE FIDELITY & DOWNSTREAM-AI DIRECTIVE GUARDRAILS (MAYER SEGMENTING / SWELLER / SHULMAN PCK)]`
  - Preserves the exact required rules and phrases tested by existing suites (`tests/engineContextLookup.test.mjs` lines 1505–1511):
    1. **Use the Phase 4 Planned Segment Titles & Analysis (`segments[].title` + `segments[].analysis`, max 3 per Topic)**:
       - Preserve the exact Segment Title(s) (`"title"`) and `"id"` established in Phase 4's `plannedSegments` (or the teacher's selected Option B `sections`, Option C `headers`, or Option D `custom` titles; strictly 1 to 3 segments maximum per Topic).
       - Follow each segment's Phase 4 `analysis` to split the parent Topic's mapped `content` cleanly across the segments so teaching flows chronologically without overlap or gaps.
       - Link each segment back to its Phase 4 header coordinate(s) via `"sourceHeaderIds": ["fileId:pos"]` and preserve `"existingSegmentId"` when upgrading an existing Outline.
    2. **Extract Source-Language Segment `content` & Write English Downstream-AI `comment`**:
       - **ABSOLUTE CONTENT-LANGUAGE RULE**: Every segment `content` MUST remain in exactly the same language as its parent Phase 4 source content. NEVER translate, anglicize, or switch its language.
       - **ABSOLUTE COMMENT-LANGUAGE RULE**: Every segment `comment` MUST always be written in English, regardless of the language of the source content, syllabus, Topic, Segment title, or user input.
       - `comment` is NOT a Teacher Speaking Script or lesson-delivery instruction. It is a strict single-paragraph directive for another AI that will generate notes, explanations, Resources, examples, practice questions, quizzes, and assessments.
       - When the segment contains practice, play, an activity, an investigation, or an experiment, identify its underlying conceptual purpose or target skill and direct the downstream AI to generate from that core aim—not merely reproduce the procedure, game, apparatus, or classroom activity.
- `detectPhase5OptionMode(userPrompt?: string): Phase5SegmentOptionMode`:
  - Detects Option B (`'sections'`) when matching `/\bselectPhase5Mode:sections\b|\buse\s+(?:the\s+)?(?:topic\s+)?sections\s+under\s+(?:each\s+|the\s+)?topics?\s+as\s+(?:the\s+)?segment\s+titles\b|\boption\s*b\b/i`.
  - Detects Option C (`'headers'`) when matching `/\bselectPhase5Mode:headers\b|\buse\s+(?:the\s+)?mapped\s+source\s+headings\s+under\s+each\s+topic\s+as\s+(?:the\s+)?segment\s+titles\b|\boption\s*c\b/i`.
  - Detects Option A (`'planned'`) when empty or matching `/\bselectPhase5Mode:planned\b|\buse\s+(?:the\s+)?planned\s+micro-objective\s+segment\s+titles\b|\boption\s*a\b/i` or standard Phase 4 → Phase 5 confirmation.
  - Detects Option D (`'custom'`) when matching `/\bselectPhase5Mode:custom\b|\b(?:my|our)\s+own\s+custom\s+segment\s+titles\b|\b(?:segment\s*)?\d+\.\d+\.\d+\s*[:–—.-]/i`.
  - Detects Option E (`'other'`) for any other non-empty freeform instruction.
- `parsePhase5MessageBubble`, `formatDeterministicPhase5Bubble`, `formatPhase5IndentedChatText`:
  - Renders `<aura_message_bubble>` with `phase: 5` and nested Chapter → Topic → Segment hierarchy.
- `buildDeterministicPhase5FromPhase4Report(phase4Report: EngineOutlinePhase4Report, optionMode?: Phase5SegmentOptionMode, targetTopic?: EngineOutlinePhase5TopicTarget | null): EngineOutlinePhase5Report`:
  - Pure deterministic Phase 5 builder from a confirmed Phase 4 report (supporting Options A `planned`, B `sections`, and C `headers`, for all Topics or a single `targetTopic`) when a weak model omits `<aura_phase5_segmentation>`.
  - Splits the parent Topic's `headers[].content` across the Topic's `1..3` planned segments and synthesizes each segment's English downstream-AI `comment` from the parent header's `comment` / `commentParts` and segment `analysis`.
- `mergeEditedPhase5Report(existingReport: EngineOutlinePhase5Report | null | undefined, incomingReport: EngineOutlinePhase5Report | null | undefined): EngineOutlinePhase5Report | null`:
  - Merges incoming Chapters, Topics, and Segments into `existingReport` in place, preserving untouched sibling Chapters, Topics, and Segments, `unitId`, `existingChapterId`, `existingTopicId`, `existingSegmentId`, and `sourceHeaderIds`, and updating `progress` and `tasks`.

---

### 3.2 `src/utils/OutlinePrompts/Framework/promptCatalogue.ts`

Add `emitsPhase5SegmentationTag?: boolean` to `OutlinePromptCatalogueEntry`, register the 4 Phase 5 catalogue entries, and export `getPhase5PromptCatalogueEntries()`:
1. `'PhasesMode/Input/Empty/Phase5_Prompt'` (`subMode: 'InputEmpty'`, `phase: 5`, `targetLevel: 'Segment'`, `mutatesReportInPlace: false`, `emitsPhase5SegmentationTag: true`, `requiresExistingOutline: false`, `requiresActivePhaseReport: false`).
2. `'PhasesMode/Input/Existing/Phase5_Prompt'` (`subMode: 'InputExisting'`, `phase: 5`, `targetLevel: 'Segment'`, `mutatesReportInPlace: false`, `emitsPhase5SegmentationTag: true`, `requiresExistingOutline: true`, `requiresActivePhaseReport: false`).
3. `'PhasesMode/Feedback/PhaseEdits/Phase5_Edit_Prompt'` (`subMode: 'FeedbackEdit'`, `phase: 5`, `targetLevel: 'Segment'`, `mutatesReportInPlace: true`, `emitsPhase5SegmentationTag: true`, `requiresExistingOutline: null`, `requiresActivePhaseReport: true`).
4. `'PhasesMode/Feedback/PhaseChats/Phase5_Chat_Prompt'` (`subMode: 'FeedbackChat'`, `phase: 5`, `targetLevel: 'Segment'`, `mutatesReportInPlace: false`, `emitsPhase5SegmentationTag: false`, `requiresExistingOutline: null`, `requiresActivePhaseReport: true`).

---

### 3.3 `src/utils/OutlinePrompts/Framework/OutlineHandler_Prompt.ts`

#### A. Phase 5 Router State & Result Interfaces
```ts
export interface OutlinePhase5HandlerState {
  hasExistingOutline: boolean;
  activePhase: 1 | 2 | 3 | 4 | 5 | 6;
  activeFeedbackPhase?: 1 | 2 | 3 | 4 | 5 | 6 | null;
  activeUnitId?: string | null;
  activeUnitTitle?: string | null;
  hasPhase5ReportForActiveUnit: boolean;
  phase4Completed: boolean;
  phase5Completed?: boolean;
  explicitFeedbackMode?: 'edit' | 'chat' | null;
  explicitOptionMode?: Phase5SegmentOptionMode | null;
}

export interface OutlinePhase5RouteResult {
  routeType:
    | 'input_empty'
    | 'input_existing'
    | 'feedback_edit'
    | 'feedback_chat';
  promptId: OutlinePromptId;
  optionMode: Phase5SegmentOptionMode;
  targetUnitId?: string | null;
  targetUnitTitle?: string | null;
  matchedBy: OutlineRouteSignal;
  reason: string;
}
```

#### B. Phase 5 Regexes & `resolveOutlinePhase5Route`
- `PHASE5_OPTION_SWITCH_OR_INIT_RE`:
  - Matches `/\bConfirmed\s+(?:Content\s+Mapping|Mapped\s+Contents)\b[\s\S]*\bPhase\s*5\b|\bselectPhase5Mode:(?:planned|sections|headers|custom|other)\b|\buse\s+(?:the\s+)?planned\s+micro-objective\s+segment\s+titles\b|\buse\s+(?:the\s+)?(?:topic\s+)?sections\s+under\s+(?:each\s+|the\s+)?topics?\s+as\s+(?:the\s+)?segment\s+titles\b|\buse\s+(?:the\s+)?mapped\s+source\s+headings\s+under\s+each\s+topic\s+as\s+(?:the\s+)?segment\s+titles\b|\bswitch\s+to\s+option\s*[abcde]\b|\buse\s+option\s*[abcde]\b|\bresume\s+phase\s*5\b|\bre-?run\s+phase\s*5\b/i`.
- `PHASE5_POLITE_MODAL_EDIT_RE`:
  - Matches polite requests (`can/could/would/should you/we`, `why don't we/you`) followed by Phase 5 mutation verbs (`refine`, `split`, `divide`, `merge`, `combine`, `rename`, `retitle`, `reorder`, `re-order`, `swap`, `add`, `insert`, `include`, `remove`, `delete`, `drop`, `change`, `update`, `edit`, `revise`, `modify`, `rewrite`, `reword`, `expand`, `shorten`).
- `PHASE5_EDIT_MUTATION_RE`:
  - Matches direct mutations on Phase 5 entities (`refine`, `split`, `divide`, `merge`, `combine`, `rename`, `retitle`, `reorder`, `re-order`, `swap`, `add\s+(?:a\s+|an\s+)?(?:segment|scene|example|analogy|comment|content)`, `insert`, `remove\s+(?:segment|scene)`, `delete`, `drop`, `change`, `update`, `edit`, `revise`, `modify`, `rewrite`, `reword`, `expand`, `shorten`).
- `PHASE5_CHAT_INQUIRY_RE`:
  - Matches read-only diagnostic questions (`why is`, `why was`, `why did`, `why are`, `what is`, `what does`, `which segment`, `which header`, `which textbook`, `where is`, `how many`, `how does`, `explain`, `tell me more`, `show me`).
- `resolveOutlinePhase5Route(userPrompt, state)`:
  1. If `state.explicitFeedbackMode` (`'edit' | 'chat'`) and `state.hasPhase5ReportForActiveUnit`, route with `matchedBy: 'explicit_feedback_mode'`.
  2. If `!state.hasPhase5ReportForActiveUnit`, route to `input_existing` / `input_empty` with `matchedBy: 'initial_or_rerun'`.
  3. If `PHASE5_OPTION_SWITCH_OR_INIT_RE.test(cleaned)`, route to `input_existing` / `input_empty` with `matchedBy: 'option_switch'`.
  4. If `state.activePhase === 5 || state.activeFeedbackPhase === 5`, classify using `classifyOutlineFeedback(cleaned, { politeModalEdit: PHASE5_POLITE_MODAL_EDIT_RE, mutation: PHASE5_EDIT_MUTATION_RE, inquiry: PHASE5_CHAT_INQUIRY_RE })` so wh-questions containing mutation verbs and acknowledgements route to `feedback_chat`, while polite modal edits, suggestion idioms, and imperative edits route to `feedback_edit`.
  5. Otherwise default to `input_existing` / `input_empty` with `matchedBy: 'default_fallback'`.

#### C. Active-Phase Guard & Prompt Dispatcher
- `isOutlinePhase5Active(targetSnapshot?: EngineTargetSnapshot): boolean`:
  - Returns `false` if `!status` or any of Phases 1–4 is active.
  - Returns `true` when `!status.phase5Completed || status.phase5FeedbackMode === 'edit' || status.phase5FeedbackMode === 'chat'`.
- `buildOutlinePhase5PromptForTarget(targetSnapshot?: EngineTargetSnapshot, options?: Omit<Phase5PromptContext, 'targetSnapshot'>): string`:
  - Resolves `existingPhase5Report`, `targetTopicPrompt`, `userPrompt`, `focusedUnitId`, and `focusedUnitTitle` from `options` and `targetSnapshot.outlineSourceStatus`.
  - Calls `resolveOutlinePhase5Route` and dispatches to `buildPhase5EditPrompt`, `buildPhase5ChatPrompt`, `buildPhase5ExistingPrompt`, or `buildPhase5EmptyPrompt`.
- Extend `buildOutlineHandlerPrompt` and `parseOutlineHandlerRoute` so `state.activePhase === 5` uses `getPhase5PromptCatalogueEntries()`, `hasPhase5ReportForActiveUnit`, and `targetPhase: 5`.

---

### 3.4 The 4 Phase 5 Prompt Modules (7-Block Anatomy)

1. **`PhasesMode/Input/Empty/Phase5_Prompt.ts` (`buildPhase5EmptyPrompt`)**:
   - Greenfield Phase 5 Segmentation prompt supporting Options A–E (`planned`, `sections`, `headers`, `custom`, `other`) and single-segment sequential execution (`status.phase5TargetTopicPrompt`), with Evidence-First key ordering (`analysis` → `content` → `comment` → `summary` inside each Segment; `segments` before Topic `summary`; `chapters` before Unit `summary`).
2. **`PhasesMode/Input/Existing/Phase5_Prompt.ts` (`buildPhase5ExistingPrompt`)**:
   - Existing-Outline Tri-Source Phase 5 Segmentation & Upgrade prompt preserving `unitId` (`isExistingUnit: true`), `existingChapterId`, `existingTopicId`, `existingSegmentId`, and `sourceHeaderIds`.
3. **`PhasesMode/Feedback/PhaseEdits/Phase5_Edit_Prompt.ts` (`buildPhase5EditPrompt` + `mergeEditedPhase5Report`)**:
   - In-place Phase 5 editor for refining segment source-language `content`, updating the single-paragraph English downstream-AI `comment`, or splitting/merging/renaming segments (`1..3` max per Topic) while preserving untouched Segments, Topics, and Chapters.
4. **`PhasesMode/Feedback/PhaseChats/Phase5_Chat_Prompt.ts` (`buildPhase5ChatPrompt`)**:
   - Read-only Phase 5 consultation prompt answering questions about segment slicing, source-language prose, or English downstream-AI directives without emitting `<aura_phase5_segmentation>`.

---

## 4. Verification & Test Strategy

1. **Automated Unit & Regression Suite (`tests/engineContextLookup.test.mjs`)**:
   - Verify all existing Phase 5 tests in `tests/engineContextLookup.test.mjs` (lines 1478–1654) continue to pass without modification.
   - Add a comprehensive Phase 5 modular architecture test covering:
     - All 4 Phase 5 catalogue entries in `OUTLINE_PROMPT_CATALOGUE` and `getPhase5PromptCatalogueEntries()`.
     - `detectPhase5OptionMode` and `resolveOutlinePhase5Route` across Options A (`planned`), B (`sections`), C (`headers`), D (`custom`), and E (`other`), `Resume Phase 5`, polite modal edits (`matchedBy: 'polite_modal_edit'`), direct segment mutations (`matchedBy: 'mutation_verb'`), wh-questions containing mutation verbs (`matchedBy: 'interrogative_question'`), and acknowledgements (`matchedBy: 'acknowledgement'`).
     - All 4 Phase 5 prompt builders (`buildPhase5EmptyPrompt`, `buildPhase5ExistingPrompt`, `buildPhase5EditPrompt`, `buildPhase5ChatPrompt`) emitting all 7 blocks (`[BLOCK 1:` .. `[BLOCK 7:`), enforcing Evidence-First key ordering (`analysis` -> `content` -> `comment` -> `summary` inside Segments; `chapters` before Unit `summary`), and `getStageAnalysisPrompt('Outline', p5Snapshot)` using the clean 7-block wrapper.
     - `<aura_message_bubble>` (`chaptersTree`) parsing, deterministic fallback (`buildDeterministicPhase5FromPhase4Report`), in-place segment/topic merge (`mergeEditedPhase5Report`), read-only chat enforcement (`isPhase5ChatTurn` ignoring stray `<aura_phase5_segmentation>` tags), and multi-Unit isolation (`selectLatestPhase5ReportForUnit`).
2. **Type-Check & Bundle Check**:
   - Run `tsc --noEmit` to verify zero new TypeScript errors vs. the 342 pre-existing baseline.
   - Run the esbuild bundle check on `src/app/components/EnginePage.tsx` and the full 4-file node test suite (`tests/engineContextLookup.test.mjs`, `tests/outlineReportSummary.test.mjs`, `tests/engineChatWiring.test.mjs`, `tests/outlineCurriculumPersistence.test.mjs`).
