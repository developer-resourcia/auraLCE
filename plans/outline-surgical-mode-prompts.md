# Outline `SurgicalMode` Modular Prompt Architecture & Non-Destructive Point-Edit Plan (`Unit`, `Chapter`, `Topic` & `Segment`)

## 1. Executive Architectural Overview & Design Foundations

This plan implements the 4 **`SurgicalMode` prompt modules** under `src/utils/OutlinePrompts/SurgicalMode/` (`Unit_Surgical_Prompt.ts`, `Chapter_Surgical_Prompt.ts`, `Topic_Surgical_Prompt.ts`, and `Segment_Surgical_Prompt.ts`), completing all 28 registered entries in `OUTLINE_PROMPT_CATALOGUE` (`24 PhasesMode` + `4 SurgicalMode`).

Whereas `PhasesMode` guides the teacher through the 6-phase curriculum alignment and design pipeline (`Phases 1 → 2 → 3 → 4 → 5 → 6`), **`SurgicalMode`** enables **direct, non-destructive point-edits** to an existing saved Outline in `Aura_Source.final_structure` (`hasExistingOutline === true`) at four exact hierarchy levels—**Unit**, **Chapter**, **Topic** (including its mapped `data` headers), and **Segment**—outside the 6-phase workflow.

### 1.1 Core Curriculum & Compiler Engineering Foundations Applied to `SurgicalMode`
1. **Zero Collateral Mutation (Strict Blast-Radius Lock)**:
   - A surgical edit at level $L \in \{\text{Unit}, \text{Chapter}, \text{Topic}, \text{Segment}\}$ must modify **only** the targeted node(s) and their directly dependent fields while preserving 100% of untouched sibling and parent nodes across `Aura_Source.final_structure` verbatim.
2. **Permanent Identity & 1-Based Index Conservation (`id` & `index_id`)**:
   - Every existing `unit.id`, `chapter.id`, `topic.id`, `header.id`, and `segment.id` MUST be preserved verbatim so downstream stage links (`Aura_Chapters`, `Aura_Bibliography`, `Resource`, `Practice`, `Quiz`, `Present`, `Lesson`) are never orphaned.
   - Sequential 1-based `index_id` numbering is maintained across Units, Chapters, Topics, Headers (`data`), and Segments.
3. **Strict Pedagogical & Schema Invariants Enforced at Each Surgical Level**:
   - **Level 1 — `Unit_Surgical_Prompt` (`targetLevel: 'Unit'`)**:
     - Supports renaming a Unit (`unit`), reordering Chapters within a Unit, adding/removing a Chapter shell, or merging/splitting Units while preserving all permanent `id`s and child Chapter/Topic/Header/Segment contents.
   - **Level 2 — `Chapter_Surgical_Prompt` (`targetLevel: 'Chapter'`)**:
     - Supports surgically updating a Chapter's title (`chapter`), 2–3 sentence conceptual `description` (strictly conceptual, zero physical lab actions), 4 progressive Bloom's Taxonomy `objectives` (every objective starting strictly with `"You will be able to "` with zero Bloom tier prefixes/suffixes), 3–5 `"I know..."` `prerequisites`, or reordering its `topics` while preserving all Topic `data` and `segments`.
   - **Level 3 — `Topic_Surgical_Prompt` (`targetLevel: 'Topic'`)**:
     - Supports renaming, adding, removing, merging, splitting, or reordering Topics within a Chapter (maintaining `2 <= topics.length <= 5` where applicable) and surgically updating a Topic's mapped `data` headers (`coordinates: { text, level, fileId, position }`, source-language markdown-free `content`, and single-paragraph English downstream-AI directive `comment`).
   - **Level 4 — `Segment_Surgical_Prompt` (`targetLevel: 'Segment'`)**:
     - Supports surgically editing, splitting, merging, renaming, or reordering a Topic's chronological teaching `segments` (`1 <= segments.length <= 3`), enforcing source-language markdown-free `content` and a single-paragraph English downstream-AI generation directive `comment` (focused on the core learning aim, never a Teacher Speaking Script).
4. **7-Block Prompt Anatomy & Evidence-First `(R, A)` Key Ordering**:
   - Each of the 4 `SurgicalMode` prompt builders emits all 7 architectural blocks (`[BLOCK 1:` .. `[BLOCK 7:`) and instructs the model to emit `<aura_message_bubble>` (`phase: "surgical"`, `targetLevel`, `surgicalHighlights`) followed immediately by `<aura_action>{"intent":"confirm_generation", ...}</aura_action>` with Evidence-First key ordering (`breakdown` and `approach` before `title`, `summary`, and `objective`).

---

## 2. Target File & Module Architecture

```text
src/utils/OutlinePrompts/
├── Framework/
│   ├── shared.ts                                         [UPDATE: SurgicalMode types, guardrails block, target-level detector, surgical bubble parser/formatter]
│   ├── promptCatalogue.ts                                [UPDATE: Add emitsSurgicalConfirmGeneration?: boolean, enrich 4 SurgicalMode entries, export getSurgicalPromptCatalogueEntries()]
│   └── OutlineHandler_Prompt.ts                          [UPDATE: OutlineSurgicalHandlerState, OutlineSurgicalRouteResult, resolveOutlineSurgicalRoute, isOutlineSurgicalModeActive, buildOutlineSurgicalPromptForTarget]
└── SurgicalMode/
    ├── Unit_Surgical_Prompt.ts                           [IMPLEMENT: 7-Block Unit-level surgical editor prompt]
    ├── Chapter_Surgical_Prompt.ts                        [IMPLEMENT: 7-Block Chapter-level surgical editor prompt]
    ├── Topic_Surgical_Prompt.ts                          [IMPLEMENT: 7-Block Topic & Header-level surgical editor prompt]
    └── Segment_Surgical_Prompt.ts                        [IMPLEMENT: 7-Block Segment-level surgical editor prompt]
```

Integration files updated to wire `SurgicalMode` end-to-end:
- `src/utils/engineContextSnapshot.ts`: Add `surgicalTargetLevel?: 'Unit' | 'Chapter' | 'Topic' | 'Segment' | null` to `EngineOutlineSourceStatus`.
- `src/utils/stageAnalysisPrompts/outlinePrompt.ts`: Check `isOutlineSurgicalModeActive(targetSnapshot)` first and dispatch to `buildOutlineSurgicalPromptForTarget(targetSnapshot)`.
- `src/utils/stageAnalysisPrompts/index.ts`: Re-export all `SurgicalMode` prompt builders, router helpers, and shared utilities; include `isOutlineSurgicalModeActive(targetSnapshot)` in `getStageAnalysisPrompt`.
- `src/utils/engineRequestHandler.ts`:
  - Re-export `SurgicalMode` helpers.
  - In `parseAnalyzedChatReply`, parse `surgicalBubble = parseSurgicalMessageBubble(rawReply)`, unlock `confirm_generation` when `Boolean(outlineStatus?.surgicalTargetLevel && outlineStatus?.hasExistingOutline)` so surgical edits on an existing Outline produce a `confirm_generation` proposal card directly without requiring Phases 1–5 to run first.
- `src/app/components/EnginePage.tsx`:
  - In `replyInChat`, when `hasExistingOutline` is true and either the user explicitly requests a surgical edit (`/\bsurgically\b/i`) or no phased workflow is active (`!hasUploadedSyllabus && !phase1Completed && !activePhase1DomainReport && !activePhase2BReport && !activePhase3Report && !activePhase4Report && !activePhase5Report`), call `resolveOutlineSurgicalRoute` and set `surgicalTargetLevel` on `outlineSourceStatus`.
- `tests/engineContextLookup.test.mjs`: Add comprehensive unit and regression tests for all 4 `SurgicalMode` prompt modules, `detectOutlineSurgicalTargetLevel`, `resolveOutlineSurgicalRoute`, `getStageAnalysisPrompt` surgical dispatch, `<aura_message_bubble>` parsing, and `confirm_generation` proposal unlocking.

---

## 3. Detailed Specification of Each Module

### 3.1 `src/utils/OutlinePrompts/Framework/shared.ts` (`SurgicalMode` Additions)

#### A. Types & Interfaces
```ts
export type OutlineSurgicalTargetLevel = 'Unit' | 'Chapter' | 'Topic' | 'Segment';

export interface SurgicalPromptContext {
  targetSnapshot?: EngineTargetSnapshot;
  userPrompt?: string;
  targetLevel?: OutlineSurgicalTargetLevel;
  focusedUnitId?: string | null;
  focusedUnitTitle?: string | null;
  focusedChapterId?: string | null;
  focusedChapterTitle?: string | null;
  focusedTopicTitle?: string | null;
  focusedSegmentTitle?: string | null;
}

export interface SurgicalMessageBubblePayload {
  phase: 'surgical';
  targetLevel: OutlineSurgicalTargetLevel;
  mode: 'surgical_unit' | 'surgical_chapter' | 'surgical_topic' | 'surgical_segment';
  status: 'awaiting_review' | 'updated_in_place';
  heading: string;
  overview: string;
  surgicalHighlights?: Array<{ label: string; summary: string }>;
  highlights?: Array<{ label: string; summary: string }>;
  nextActionPrompt: string;
}
```

#### B. Shared Guardrails & Helpers (`shared.ts`)
- `OUTLINE_SURGICAL_PRESERVATION_BLOCK`:
  - `[BLOCK 2: SURGICAL NON-DESTRUCTIVE EDITING & PERMANENT IDENTITY PRESERVATION GUARDRAILS (AURA_SOURCE.FINAL_STRUCTURE CONTRACT)]`
  - Defines:
    1. **Strict Blast-Radius Lock (Zero Collateral Mutation)**: Modify ONLY the targeted node(s) requested by the teacher. Keep all other Units, Chapters, Topics, Headers (`data`), and Segments in `Aura_Source.final_structure` 100% untouched.
    2. **Permanent ID & 1-Based `index_id` Conservation**: Preserve all existing `id` values (`unit.id`, `chapter.id`, `topic.id`, `header.id`, `segment.id`) verbatim and maintain sequential 1-based `index_id` numbering.
    3. **Schema & Pedagogical Invariants**:
       - Chapter `description`: 2–3 conceptual sentences (never physical lab actions).
       - Chapter `objectives`: 4 progressive Bloom's Taxonomy objectives starting strictly with `"You will be able to "` (no tier labels).
       - Chapter `prerequisites`: 3–5 `"I know..."` statements.
       - Topic `data` (Headers) & `segments`: Clean, markdown-free `content` in the exact source language and a single-paragraph English downstream-AI generation directive `comment` (never a Teacher Speaking Script).
- `detectOutlineSurgicalTargetLevel(userPrompt?: string, targetSnapshot?: EngineTargetSnapshot): OutlineSurgicalTargetLevel`:
  - Inspects `userPrompt` and `targetSnapshot` from finest to broadest granularity (`'Segment'` → `'Topic'` → `'Chapter'` → `'Unit'`):
    1. `'Segment'`: matches `/\b(?:segment|scene)s?\b/i` or when `targetSnapshot?.segmentId` / `targetSnapshot?.segmentTitle` is set.
    2. `'Topic'`: matches `/\b(?:topic|header|heading)s?\b/i`.
    3. `'Chapter'`: matches `/\b(?:chapter|ch\.?|description|objective|prerequisite)s?\b/i` or when `targetSnapshot?.chapterId` / `targetSnapshot?.chapterTitle` is set.
    4. `'Unit'`: default when modifying Unit title, Unit order, or top-level Unit structure.
- `parseSurgicalMessageBubble(rawReply: string)` & `formatDeterministicSurgicalBubble(targetLevel, targetTitle, overview)`.

---

### 3.2 `src/utils/OutlinePrompts/Framework/promptCatalogue.ts`

- Add `emitsSurgicalConfirmGeneration?: boolean` to `OutlinePromptCatalogueEntry`.
- Enrich the 4 `SurgicalMode` catalogue entries (`'SurgicalMode/Unit_Surgical_Prompt'`, `'SurgicalMode/Chapter_Surgical_Prompt'`, `'SurgicalMode/Topic_Surgical_Prompt'`, `'SurgicalMode/Segment_Surgical_Prompt'`) with `emitsSurgicalConfirmGeneration: true`, comprehensive `whenToUse` conditions, and `positiveTriggerPatterns`.
- Export `getSurgicalPromptCatalogueEntries()`.

---

### 3.3 `src/utils/OutlinePrompts/Framework/OutlineHandler_Prompt.ts`

```ts
export interface OutlineSurgicalHandlerState {
  hasExistingOutline: boolean;
  targetLevel?: OutlineSurgicalTargetLevel | null;
  activeUnitId?: string | null;
  activeUnitTitle?: string | null;
  activeChapterId?: string | null;
  activeChapterTitle?: string | null;
}

export interface OutlineSurgicalRouteResult {
  routeType:
    | 'surgical_unit'
    | 'surgical_chapter'
    | 'surgical_topic'
    | 'surgical_segment';
  promptId: OutlinePromptId;
  targetLevel: OutlineSurgicalTargetLevel;
  targetUnitId?: string | null;
  targetUnitTitle?: string | null;
  targetChapterId?: string | null;
  targetChapterTitle?: string | null;
  reason: string;
}
```
- Implement `resolveOutlineSurgicalRoute(userPrompt, state)`, `isOutlineSurgicalModeActive(targetSnapshot)`, and `buildOutlineSurgicalPromptForTarget(targetSnapshot, options)`.
- Extend `buildOutlineHandlerPrompt` and `parseOutlineHandlerRoute` to support `SurgicalMode/*` routes when `state.isSurgicalMode` is true.

---

### 3.4 The 4 `SurgicalMode` Prompt Modules (7-Block Anatomy)

1. **`src/utils/OutlinePrompts/SurgicalMode/Unit_Surgical_Prompt.ts` (`buildUnitSurgicalPrompt`)**:
   - Role: Direct surgical Unit-level editor (`targetLevel: 'Unit'`).
   - Operations: Rename a Unit (`unit`), reorder Chapters within a Unit, add/remove a Chapter in a Unit, or merge/split Units while preserving all permanent `id`s and untouched Units in `Aura_Source.final_structure`.
   - Output: `<aura_message_bubble>` (`phase: "surgical"`, `targetLevel: "Unit"`, `mode: "surgical_unit"`) + `<aura_action>{"intent":"confirm_generation", ...}</aura_action>` with `proposal.title: "Outline (Surgical Unit Edit): <Unit Title>"`.
2. **`src/utils/OutlinePrompts/SurgicalMode/Chapter_Surgical_Prompt.ts` (`buildChapterSurgicalPrompt`)**:
   - Role: Direct surgical Chapter-level editor (`targetLevel: 'Chapter'`).
   - Operations: Rename a Chapter (`chapter`), rewrite its 2–3 sentence conceptual `description`, upgrade/edit its 4 progressive `"You will be able to ..."` Bloom `objectives`, edit its 3–5 `"I know..."` `prerequisites`, or reorder its `topics` while preserving all Topic `data` and `segments` verbatim.
   - Output: `<aura_message_bubble>` (`phase: "surgical"`, `targetLevel: "Chapter"`, `mode: "surgical_chapter"`) + `<aura_action>{"intent":"confirm_generation", ...}</aura_action>` with `proposal.title: "Outline (Surgical Chapter Edit): <Chapter Title>"`.
3. **`src/utils/OutlinePrompts/SurgicalMode/Topic_Surgical_Prompt.ts` (`buildTopicSurgicalPrompt`)**:
   - Role: Direct surgical Topic & Header (`data`) editor (`targetLevel: 'Topic'`).
   - Operations: Rename, add, remove, merge, split, or reorder Topics within a Chapter, or surgically update a Topic's mapped `data` headers (`coordinates`, clean markdown-free source-language `content`, and single-paragraph English downstream-AI directive `comment`) while keeping all untouched Topics, Chapters, and Units verbatim.
   - Output: `<aura_message_bubble>` (`phase: "surgical"`, `targetLevel: "Topic"`, `mode: "surgical_topic"`) + `<aura_action>{"intent":"confirm_generation", ...}</aura_action>` with `proposal.title: "Outline (Surgical Topic Edit): <Topic or Chapter Title>"`.
4. **`src/utils/OutlinePrompts/SurgicalMode/Segment_Surgical_Prompt.ts` (`buildSegmentSurgicalPrompt`)**:
   - Role: Direct surgical Segment-level editor (`targetLevel: 'Segment'`).
   - Operations: Edit, split, merge, rename, or reorder a Topic's chronological `segments` (`1..3` per Topic), updating source-language markdown-free `content` and/or the single-paragraph English downstream-AI generation directive `comment` while keeping all untouched Segments, Topics, Chapters, and Units verbatim.
   - Output: `<aura_message_bubble>` (`phase: "surgical"`, `targetLevel: "Segment"`, `mode: "surgical_segment"`) + `<aura_action>{"intent":"confirm_generation", ...}</aura_action>` with `proposal.title: "Outline (Surgical Segment Edit): <Segment or Topic Title>"`.

---

## 4. Verification & Test Strategy

1. **Automated Unit & Regression Suite (`tests/engineContextLookup.test.mjs`)**:
   - Verify all 4 `SurgicalMode` catalogue entries in `OUTLINE_PROMPT_CATALOGUE` and `getSurgicalPromptCatalogueEntries()`.
   - Verify `detectOutlineSurgicalTargetLevel` and `resolveOutlineSurgicalRoute` across Unit, Chapter, Topic, and Segment surgical edit requests.
   - Verify all 4 `SurgicalMode` prompt builders (`buildUnitSurgicalPrompt`, `buildChapterSurgicalPrompt`, `buildTopicSurgicalPrompt`, `buildSegmentSurgicalPrompt`) emit all 7 blocks (`[BLOCK 1:` .. `[BLOCK 7:`), enforce Evidence-First key ordering (`breakdown` and `approach` before `title`, `summary`, and `objective`), and dispatch cleanly through `getStageAnalysisPrompt('Outline', surgicalSnapshot)`.
   - Verify `<aura_message_bubble>` (`phase: "surgical"`) parsing and `confirm_generation` proposal unlocking in `parseAnalyzedChatReply` when `outlineSourceStatus.surgicalTargetLevel` is active on an existing Outline.
2. **Type-Check & Bundle Check**:
   - Run `tsc --noEmit` to verify zero new TypeScript errors.
   - Run the esbuild bundle check on `src/app/components/EnginePage.tsx` and the full 4-file node test suite.
