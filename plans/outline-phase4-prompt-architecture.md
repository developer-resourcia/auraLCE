# Outline Phase 4 Modular Prompt Architecture & Pedagogical Engineering Plan (`PhasesMode` Input, Feedback & `Framework` Router)

## 1. Executive Architectural Overview & Design Foundations

This plan upgrades **Outline Phase 4 (Mapping Contents & Micro-Objective Segmenting: Source-Language Content Refinement, 5-Part Analytical Scaffolding, Single-Paragraph English Downstream-AI Directives & Content-Length-Aware Planned Segments)** from an inline block inside `src/utils/stageAnalysisPrompts/outlinePrompt.ts` (lines 75–190) into a **modular, 4-file prompt architecture** under `src/utils/OutlinePrompts/`, governed by `Framework/shared.ts`, `Framework/promptCatalogue.ts`, and `Framework/OutlineHandler_Prompt.ts`.

It follows the exact 7-Block architecture, Evidence-First `(R, A)` key ordering, dual-envelope `<aura_message_bubble>` contract, and audit-hardened routing/scoping patterns implemented across Phases 1, 2, and 3, while seamlessly supporting Phase 4's **Single-Topic Sequential Execution Loop** (`phase4TargetTopicPrompt` + `mergeOutlinePhase4TopicIntoReport`), **Targeted Topic/Chapter Refinements** (`resolvePhase4RefinementTopicTargets`), and **Read-Only Diagnostic Q&A Consultations** (`Phase4_Chat_Prompt`).

### 1.1 Scholarly Curriculum & Prompt-Engineering Research Foundations Applied to Phase 4
1. **Shulman's Pedagogical Content Knowledge (`PCK`, 1986/1987) & 5-Part Analytical Decomposition (`commentParts` → `comment`)**:
   - Shulman (1986, *"Those Who Understand: Knowledge Growth in Teaching"*) established that transforming raw subject-matter text into teachable representations requires five distinct analytical components:
     - `concept`: The core disciplinary learning aim that must be preserved.
     - `analogy`: The conceptual model, representation, or comparison that bridges prior intuition to the target concept.
     - `examples`: Concrete canonical instances and non-instances the generated material must use.
     - `trick`: Critical boundaries, student misconceptions, and diagnostic distinctions to test in assessments.
     - `walkthrough`: The cognitive reasoning sequence or underlying conceptual skill behind any activity, investigation, experiment, play, or practice.
   - **Evidence-First `commentParts` → `comment` Chain**: In autoregressive LLM decoding, emitting the structured 5-part `commentParts` object **before** the single-paragraph `comment` acts as an explicit in-schema Chain-of-Thought scaffold, preventing generic boilerplate directives and ensuring `cleanInstructionalCommentParagraph(h.comment, h.commentParts)` in `src/utils/engineRequestHandler.ts` (line 6204) always has both a synthesized single paragraph and a 5-part fallback.
   - **Absolute Comment-Language Rule & Downstream-AI Meta-Directive**: Every `comment` and every value in `commentParts` MUST always be written in English, regardless of the language of the source content, syllabus, Topic, title, or user input. The `comment` is NOT a classroom teaching script; it is a strict specification for a downstream AI that will generate notes, explanations, Resources, examples, practice questions, quizzes, and assessments from `content`.
2. **Bilingual Content Fidelity & Pure Standard Prose (`headers[].content`)**:
   - **Absolute Content-Language Rule**: `content` MUST always remain in the exact language of its mapped source passage (`sourceType: "textbook" | "upgrade" | "synthesized"`). Never translate, anglicize, or switch the content language. For synthesized or upgraded text, write in the same language as the source material being supplemented.
   - **Pure Standard Prose Rule**: Strip all markdown formatting symbols (`*`, `#`, numbered markdown lists, backticks) so `content` consists of clean standard prose paragraphs ready for `Aura_Bibliography.content` (written on Phase 6 approval) and downstream stage generation (enforced deterministically by `cleanMappedContentProse` at line 6190 of `src/utils/engineRequestHandler.ts`).
3. **Mayer's Segmenting Principle (2009) & Sweller's Cognitive Load Theory (1988/2011) (`plannedSegments` — 1 to 3 Max per Topic)**:
   - Evaluates both the **micro-objectives** inside the Topic and the **length/density of the mapped `content`**, because each segment in Phase 5 must stand on its own as a complete teachable part.
   - **Combine When Short Enough to Teach Together**: Over-fragmenting short passages (< 80 words, or a single compact paragraph < 100 words) increases extraneous split-attention load. If a Topic has 2 micro-objectives and the mapped `content` is compact enough to be taught together as one cohesive part, keep it as **1 segment instead of 2** (enforced both by prompt instruction and deterministically by `consolidatePlannedSegmentsByContentLength` at line 1336 of `src/utils/engineRequestHandler.ts`).
   - **Strict Cap**: Every Topic has **between 1 and 3 `plannedSegments` maximum (`1 <= plannedSegments.length <= 3`)**, each with `id`, `title`, optional `existingSegmentId`, `sourceHeaderIds`, and `analysis` (explaining which slice of the Topic's mapped content belongs to that segment for Phase 5).
4. **Evidence-First Autoregressive `(R, A)` Key Ordering**:
   - Inside every **Header** object: `id` → `title` → `existingHeaderId` (if Existing) → `sourceType` → `coordinates` → `content` → `commentParts` → `comment`.
   - Inside every **Topic** object: `id` → `title` → `existingTopicId` (if Existing) → `alignedObjectives` → `headers` → `plannedSegments` → `sections` → `summary`.
   - Inside every **Chapter** object: `id` → `chapter` → `existingChapterId` (if Existing) → `topics` → `sections` → `summary`.
   - Inside the **Unit** root object: `unitId` → `unitTitle` → `isExistingUnit` → `chapters` → `summary`.
5. **Dual-Mode Execution Contract (Single-Topic Sequential Loop + Read-Only Consultation Bypass)**:
   - Currently in `src/app/components/EnginePage.tsx` (lines 5627–5672), any user message sent while Phase 4 is active falls into `resolvePhase4RefinementTopicTargets` and re-runs the sequential LLM mapping loop—even when the teacher only asked a read-only question (`"Why was Topic 1.2 kept as 1 segment?"`, `"What is the downstream-AI directive for Topic 1.1?"`, or `"Thanks!"`).
   - With `resolveOutlinePhase4Route`, read-only questions and acknowledgements route to `feedback_chat` (`phase4FeedbackMode = 'chat'`), **bypassing the sequential re-mapping loop** to answer in a single read-only turn via `Phase4_Chat_Prompt` without mutating `phase4Report`.
   - Initial Phase 4 entry, `Resume Phase 4`, task retries, and targeted Topic/Chapter/Header/PlannedSegment edits route to `input_empty`, `input_existing`, or `feedback_edit` and execute through the sequential topic-by-topic pipeline (or single-turn in direct API/test calls) using `buildOutlinePhase4PromptForTarget`.

### 1.2 Complete Codebase Audit of Phase 4 Touchpoints
| File | Current Role in Phase 4 | Planned Change |
| :--- | :--- | :--- |
| `src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase4_Prompt.ts` | Empty 0-byte scaffold file | Implement `buildPhase4EmptyPrompt(context)` (7-Block Greenfield Phase 4 prompt) |
| `src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase4_Prompt.ts` | Empty 0-byte scaffold file | Implement `buildPhase4ExistingPrompt(context)` (7-Block Existing-Outline Phase 4 prompt) |
| `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase4_Edit_Prompt.ts` | Empty 0-byte scaffold file | Implement `buildPhase4EditPrompt(context)` + re-export `mergeEditedPhase4Report` |
| `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase4_Chat_Prompt.ts` | Empty 0-byte scaffold file | Implement `buildPhase4ChatPrompt(context)` (7-Block Read-Only Phase 4 consultation prompt) |
| `src/utils/OutlinePrompts/Framework/shared.ts` | Phase 1–3 shared types & helpers | Add `Phase4PromptContext`, `Phase4MessageBubblePayload`, `PHASE4_CONTENT_MAPPING_BLOCK`, `PHASE4_INDENTED_HIERARCHY_RULE`, `parsePhase4MessageBubble`, `formatDeterministicPhase4Bubble`, `formatPhase4IndentedChatText`, `buildDeterministicPhase4FromPhase3Report`, and `mergeEditedPhase4Report` |
| `src/utils/OutlinePrompts/Framework/promptCatalogue.ts` | Registers Phase 1–3 & Surgical entries | Add `emitsPhase4MappingTag?: boolean`, register all 4 Phase 4 catalogue entries, and export `getPhase4PromptCatalogueEntries()` |
| `src/utils/OutlinePrompts/Framework/OutlineHandler_Prompt.ts` | Phase 1–3 routers & dispatchers | Add `OutlinePhase4HandlerState`, `OutlinePhase4RouteResult`, `resolveOutlinePhase4Route`, `isOutlinePhase4Active`, `buildOutlinePhase4PromptForTarget`, and Phase 4 support in `buildOutlineHandlerPrompt` / `parseOutlineHandlerRoute` |
| `src/utils/engineContextSnapshot.ts` | `EngineOutlineSourceStatus` interface | Add `phase4FeedbackMode`, `activePhase4UnitId`, `activePhase4UnitTitle`, and `existingPhase4Report` |
| `src/utils/stageAnalysisPrompts/outlinePrompt.ts` | Contains inline Phase 4 prompt block (lines 75–190) | Replace inline Phase 4 block with `buildOutlinePhase4PromptForTarget(targetSnapshot)` and return self-contained Phase 4 prompt on `isPhase4Turn` |
| `src/utils/stageAnalysisPrompts/index.ts` | Re-exports Phase 1–3 helpers; wraps active phase prompts | Re-export Phase 4 helpers and include `isOutlinePhase4Active(targetSnapshot)` in `getStageAnalysisPrompt` |
| `src/utils/engineRequestHandler.ts` | `parseOutlinePhase4Mapping`, `mergeOutlinePhase4TopicIntoReport`, `parseAnalyzedChatReply` | Add `selectLatestPhase4ReportForUnit`, gated untagged JSON in `parseOutlinePhase4Mapping`, read-only chat enforcement (`isPhase4ChatTurn`), in-place merge (`mergeEditedPhase4Report`), and `<aura_message_bubble>` parsing in `parseAnalyzedChatReply` |
| `src/app/components/EnginePage.tsx` | Runs Phase 4 sequential topic loop (lines 5627–5959) and `proceedToPhase5` (line 7659) | Wire `selectLatestPhase4ReportForUnit` and `resolveOutlinePhase4Route`; bypass the sequential topic re-mapping loop when `phase4FeedbackMode === 'chat'` so read-only questions are answered in 1 turn without mutating `phase4Report` |
| `src/app/components/engine/outlinePhaseReview.ts` & `OutlineDomainReportView.tsx` | Renders `phase4Review` (`headers`, `commentParts`, `comment`, `plannedSegments`) and `-->` FAB to Phase 5 | Verified compatible without changes; consumes `EngineOutlinePhase4Report` produced by the parser and merge helpers |
| `src/utils/outlineCurriculum.ts` & `src/utils/engineChats.ts` | Persists `phase4_report` in chat messages and `phase_4` in `OutlineUnitWorkflow` | Verified compatible without changes |

---

## 2. Target File & Module Architecture

```text
src/utils/OutlinePrompts/
├── Framework/
│   ├── shared.ts                                         [UPDATE: Phase 4 shared constants, types, bubble parser/formatter, deterministic fallback builder, in-place topic/chapter merge helper]
│   ├── promptCatalogue.ts                                [UPDATE: Register 4 Phase 4 prompt entries + getPhase4PromptCatalogueEntries()]
│   └── OutlineHandler_Prompt.ts                          [UPDATE: Phase 4 state/result types, resolveOutlinePhase4Route, isOutlinePhase4Active, buildOutlinePhase4PromptForTarget, Phase 4 support in buildOutlineHandlerPrompt]
└── PhasesMode/
    ├── Input/
    │   ├── Empty/
    │   │   └── Phase4_Prompt.ts                          [IMPLEMENT: Greenfield Phase 4 Content Mapping & Micro-Objective Segmenting prompt]
    │   └── Existing/
    │       └── Phase4_Prompt.ts                          [IMPLEMENT: Existing-Outline Phase 4 Tri-Source Content Mapping & Header/Segment Identity Preservation prompt]
    └── Feedback/
        ├── PhaseEdits/
        │   └── Phase4_Edit_Prompt.ts                     [IMPLEMENT: In-Place Phase 4 Topic/Header/Directive/PlannedSegment Edit prompt + re-export mergeEditedPhase4Report]
        └── PhaseChats/
            └── Phase4_Chat_Prompt.ts                     [IMPLEMENT: Read-Only Phase 4 Content Mapping, 5-Part Directive & Segmenting Q&A Consultation prompt]
```

Integration files updated to wire Phase 4 end-to-end:
- `src/utils/engineContextSnapshot.ts`: Add `phase4FeedbackMode`, `activePhase4UnitId`, `activePhase4UnitTitle`, and `existingPhase4Report` to `EngineOutlineSourceStatus`.
- `src/utils/stageAnalysisPrompts/outlinePrompt.ts`: Replace the inline Phase 4 block (lines 75–190) with `buildOutlinePhase4PromptForTarget(targetSnapshot)` when `isPhase4InputOrFeedback` is true, and return the self-contained Phase 4 prompt when `isPhase4Turn` is true.
- `src/utils/stageAnalysisPrompts/index.ts`: Re-export all Phase 4 prompt builders, router helpers, and shared utilities; include `isOutlinePhase4Active(targetSnapshot)` in `getStageAnalysisPrompt` so active Phase 4 turns use the clean 7-block wrapper without conflicting Phase 6 `confirm_generation` / `proposal.breakdown` instructions.
- `src/utils/engineRequestHandler.ts`:
  - Re-export Phase 4 helpers.
  - Add `selectLatestPhase4ReportForUnit(history, focus, fallbackReport)` so multi-Unit / multi-Domain sessions never leak or merge another Unit's Phase 4 report.
  - Update `parseOutlinePhase4Mapping(rawText, fallbackUnitTitle, options)` to support gated untagged fenced JSON fallback when `options?.allowUntaggedJson` is true during active Phase 4 (rejecting Phase 5 payloads where `topics[].segments` have `hasScreenAndScript` or Screen/Script pairs without `headers`).
  - Update `parseAnalyzedChatReply` to:
    1. Enforce read-only chat (`isPhase4ChatTurn` ignores any `<aura_phase4_mapping>` tag emitted by a model).
    2. Merge partial Topic/Chapter edits via `mergeEditedPhase4Report` when `existingPhase4Report` is provided on edit turns.
    3. Parse `<aura_message_bubble>` (`parsePhase4MessageBubble`), fall back to `formatDeterministicPhase4Bubble`, and format `cleanText` with `formatPhase4IndentedChatText`.
- `src/app/components/EnginePage.tsx`:
  - Compute `existingPhase4ReportForUnit` using `selectLatestPhase4ReportForUnit` scoped to the focused Unit/Domain.
  - Route Phase 4 user turns through `resolveOutlinePhase4Route` when `phase3Completed` is true and (`!phase4Completed` or `Boolean(activePhase4Report)`).
  - When `phase4FeedbackMode === 'chat'`, skip the sequential Topic-by-Topic re-mapping loop so the teacher's question is answered read-only in a single turn using `Phase4_Chat_Prompt` without re-running or overwriting the Phase 4 report!
  - When `phase4FeedbackMode === 'edit'` or initial/resume Phase 4 execution runs, pass `phase4FeedbackMode`, `activePhase4UnitId`, `activePhase4UnitTitle`, and `existingPhase4Report` into `outlineSourceStatus` / `topicOutlineStatus`.
- `tests/engineContextLookup.test.mjs`: Add comprehensive unit and regression tests for the Phase 4 prompt architecture, router, 7-block Evidence-First prompts, single-topic vs. full-unit execution, in-place topic/chapter merge, read-only chat enforcement, and multi-Unit isolation.

---

## 3. Detailed Specification of Each Module

### 3.1 `src/utils/OutlinePrompts/Framework/shared.ts` (Phase 4 Additions)

#### A. Types & Interfaces
```ts
export interface Phase4PromptContext {
  targetSnapshot?: EngineTargetSnapshot;
  userPrompt?: string;
  targetTopicPrompt?: string | null;
  approvedPhase3Report?: EngineOutlinePhase3Report | null;
  existingPhase4Report?: EngineOutlinePhase4Report | null;
  focusedUnitId?: string | null;
  focusedUnitTitle?: string | null;
}

export interface Phase4MessageBubbleTopicNode {
  topicTitle: string;
  headersCount?: number;
  plannedSegments?: string[];
}

export interface Phase4MessageBubbleChapterNode {
  chapterTitle: string;
  topics: Phase4MessageBubbleTopicNode[];
}

export interface Phase4MessageBubblePayload {
  phase: 4;
  mode: 'input_empty' | 'input_existing' | 'feedback_edit' | 'feedback_chat';
  status: 'awaiting_review' | 'updated_in_place' | 'answered';
  heading: string;
  overview: string;
  chaptersTree?: Phase4MessageBubbleChapterNode[];
  highlights?: Array<{ label: string; summary: string }>;
  nextActionPrompt: string;
}
```

#### B. Shared Pedagogical & Formatting Rules (`shared.ts`)
- `PHASE4_CONTENT_MAPPING_BLOCK`:
  - `[BLOCK 2: CONTENT MAPPING, DOWNSTREAM-AI DIRECTIVE & TEACHABLE-PART SEGMENTING GUARDRAILS]`
  - Preserves the exact required rules and phrases tested by existing suites:
    1. **Mapping & Refining Source Content (`content`)**:
       - Identify the textbook/source section(s) that map to the given Topic under its Chapter (`"sourceType": "textbook"`, `"upgrade"`, or `"synthesized"`), preserving exact coordinates (`"id": "fileId:pos"` / `"coordinates": ["fileId:pos"]`).
       - **ABSOLUTE CONTENT-LANGUAGE RULE**: `content` MUST always remain in the language of its mapped source passage. NEVER translate, anglicize, or switch the content language. For synthesized or upgraded text, write in the same language as the source material being supplemented.
       - **Pure Standard Prose Rule**: Remove all markdown formatting elements (`*`, `#`, numbered markdown lists, backticks) so `content` is pure, high-quality standard prose paragraphs.
    2. **Generating the 5-Part Analysis (`commentParts`) & Single-Paragraph Downstream-AI `comment`**:
       - **ABSOLUTE COMMENT-LANGUAGE RULE**: Every `comment` and every value in `commentParts` MUST always be written in English, regardless of the language of the source content, syllabus, Topic, title, or user input. `comment` MUST NOT switch to the source language.
       - The `comment` is NOT a teaching script and MUST NOT tell a teacher how to present the lesson. It is a strict directive for another AI that will generate notes, explanations, Resources, examples, practice questions, quizzes, and assessments from this content.
       - If the source contains practice, play, an activity, an investigation, or an experiment, identify the underlying conceptual purpose or skill being developed. Direct the downstream AI to generate from that core aim rather than merely reproducing procedural steps, game mechanics, apparatus instructions, or classroom-management language.
       - Use `commentParts` (`concept`, `analogy`, `examples`, `trick`, `walkthrough`) as a structured analysis feeding the single-paragraph `comment` (no numbered lists, no bullet points, no `*` or `#`).
    3. **Segmenting the Topic by Micro-Objectives AND Content Length (`plannedSegments` — 1 to 3 Teachable Parts Max per Topic)**:
       - Analyze both the micro-objectives inside the Topic and the length/density of the mapped `content`, because each segment is a standalone teachable part.
       - **Content-Length & Teachable-Part Rule (Combine When Short Enough to Teach Together)**: Do NOT automatically create one segment per micro-objective. If a Topic has 2 micro-objectives and the mapped `content` is short or compact enough that both micro-objectives can be taught together as one cohesive part, **keep it as 1 segment instead of 2**.
       - **STRICT CAP**: Each Topic MUST have **between 1 and 3 `plannedSegments` maximum (NEVER more than 3 segments per Topic)**.
- `PHASE4_INDENTED_HIERARCHY_RULE`:
  - Formats Chapter -> Topic -> Planned Segments as nested markdown bullets.
- `parsePhase4MessageBubble(rawReply, parsedReport)`, `formatDeterministicPhase4Bubble(report, mode)`, and `formatPhase4IndentedChatText(rawText, report)`:
  - Renders `<aura_message_bubble>` with `phase: 4` and `chaptersTree` / `highlights`, and provides deterministic markdown fallback when prose is empty or minimal.
- `buildDeterministicPhase4FromPhase3Report(phase3Report: EngineOutlinePhase3Report, targetTopic?: EngineOutlinePhase4TopicTarget | null): EngineOutlinePhase4Report`:
  - Pure deterministic fallback builder from a confirmed Phase 3 report (for all Topics or a single `targetTopic`) when a weak model omits `<aura_phase4_mapping>` on an active Phase 4 input turn.
- `mergeEditedPhase4Report(existingReport: EngineOutlinePhase4Report | null | undefined, incomingReport: EngineOutlinePhase4Report | null | undefined): EngineOutlinePhase4Report | null`:
  - Merges incoming Chapters and Topics into `existingReport` in place by matching Chapter (`existingChapterId`, `id`, or normalized `chapter` title) and Topic (`existingTopicId`, `id`, or normalized `title`), preserving untouched sibling Chapters and Topics, preserving `existingHeaderId` and `existingSegmentId` on matched headers/segments, and updating `progress` and `tasks` when present.

---

### 3.2 `src/utils/OutlinePrompts/Framework/promptCatalogue.ts`

Add `emitsPhase4MappingTag?: boolean` to `OutlinePromptCatalogueEntry`, register the 4 Phase 4 catalogue entries, and export `getPhase4PromptCatalogueEntries()`:
1. `'PhasesMode/Input/Empty/Phase4_Prompt'` (`subMode: 'InputEmpty'`, `phase: 4`, `targetLevel: 'Header'`, `mutatesReportInPlace: false`, `emitsPhase4MappingTag: true`, `requiresExistingOutline: false`, `requiresActivePhaseReport: false`).
2. `'PhasesMode/Input/Existing/Phase4_Prompt'` (`subMode: 'InputExisting'`, `phase: 4`, `targetLevel: 'Header'`, `mutatesReportInPlace: false`, `emitsPhase4MappingTag: true`, `requiresExistingOutline: true`, `requiresActivePhaseReport: false`).
3. `'PhasesMode/Feedback/PhaseEdits/Phase4_Edit_Prompt'` (`subMode: 'FeedbackEdit'`, `phase: 4`, `targetLevel: 'Header'`, `mutatesReportInPlace: true`, `emitsPhase4MappingTag: true`, `requiresExistingOutline: null`, `requiresActivePhaseReport: true`).
4. `'PhasesMode/Feedback/PhaseChats/Phase4_Chat_Prompt'` (`subMode: 'FeedbackChat'`, `phase: 4`, `targetLevel: 'Header'`, `mutatesReportInPlace: false`, `emitsPhase4MappingTag: false`, `requiresExistingOutline: null`, `requiresActivePhaseReport: true`).

---

### 3.3 `src/utils/OutlinePrompts/Framework/OutlineHandler_Prompt.ts`

#### A. Phase 4 Router State & Result Interfaces
```ts
export interface OutlinePhase4HandlerState {
  hasExistingOutline: boolean;
  activePhase: 1 | 2 | 3 | 4 | 5 | 6;
  activeFeedbackPhase?: 1 | 2 | 3 | 4 | 5 | 6 | null;
  activeUnitId?: string | null;
  activeUnitTitle?: string | null;
  hasPhase4ReportForActiveUnit: boolean;
  phase3Completed: boolean;
  phase4Completed?: boolean;
  explicitFeedbackMode?: 'edit' | 'chat' | null;
}

export interface OutlinePhase4RouteResult {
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

#### B. Phase 4 Regexes & `resolveOutlinePhase4Route`
- `PHASE4_INIT_OR_RESUME_RE`:
  - Matches `/\bConfirmed\s+Chapter\s+(?:Pedagogical\s+)?Contents\b[\s\S]*\bPhase\s*4\b|\bproceed\s+to\s+phase\s*4\b|\bresume\s+phase\s*4\b|\bre-?run\s+phase\s*4\b|\bstart\s+phase\s*4\b/i`.
- `PHASE4_POLITE_MODAL_EDIT_RE`:
  - Matches polite requests (`can/could/would/should you/we`, `why don't we/you`) followed by Phase 4 mutation verbs (`refine`, `remap`, `re-map`, `map`, `merge`, `combine`, `split`, `divide`, `rename`, `retitle`, `add`, `insert`, `include`, `remove`, `delete`, `drop`, `change`, `update`, `edit`, `revise`, `modify`, `rewrite`, `reword`, `expand`, `shorten`, `clean`, `segment`).
- `PHASE4_EDIT_MUTATION_RE`:
  - Matches direct mutations on Phase 4 entities (`refine`, `remap`, `re-map`, `merge`, `combine`, `split`, `divide`, `rename`, `retitle`, `add\s+(?:a\s+|an\s+)?(?:header|segment|analogy|example|trick|walkthrough|comment|content)`, `insert`, `remove\s+(?:header|segment)`, `delete`, `drop`, `change`, `update`, `edit`, `revise`, `modify`, `rewrite`, `reword`, `expand`, `shorten`, `keep\s+as\s+\d+\s+segment`).
- `PHASE4_CHAT_INQUIRY_RE`:
  - Matches read-only diagnostic questions (`why is`, `why was`, `why did`, `why are`, `what is`, `what does`, `which header`, `which segment`, `which textbook`, `where is`, `how many`, `how does`, `explain`, `tell me more`, `show me`).
- `resolveOutlinePhase4Route(userPrompt, state)`:
  1. If `state.explicitFeedbackMode` (`'edit' | 'chat'`) and `state.hasPhase4ReportForActiveUnit`, route with `matchedBy: 'explicit_feedback_mode'`.
  2. If `!state.hasPhase4ReportForActiveUnit` or `PHASE4_INIT_OR_RESUME_RE.test(cleaned)`, route to `input_existing` / `input_empty` with `matchedBy: 'initial_or_rerun'`.
  3. If `state.activePhase === 4 || state.activeFeedbackPhase === 4`, classify using `classifyOutlineFeedback(cleaned, { politeModalEdit: PHASE4_POLITE_MODAL_EDIT_RE, mutation: PHASE4_EDIT_MUTATION_RE, inquiry: PHASE4_CHAT_INQUIRY_RE })` so wh-questions containing mutation verbs (`"Why did you split Topic 1.2 into 2 planned segments?"`) and acknowledgements (`"Thanks!"`) route to `feedback_chat`, while polite modal edits, suggestion idioms, and imperative edits route to `feedback_edit`.
  4. Otherwise default to `input_existing` / `input_empty` with `matchedBy: 'default_fallback'`.

#### C. Active-Phase Guard & Prompt Dispatcher
- `isOutlinePhase4Active(targetSnapshot?: EngineTargetSnapshot): boolean`:
  - Returns `false` if `!status` or `isOutlinePhase1Active(targetSnapshot)` or `isOutlinePhase2Active(targetSnapshot)` or `isOutlinePhase3Active(targetSnapshot)`.
  - Returns `true` when `!status.phase4Completed || status.phase4FeedbackMode === 'edit' || status.phase4FeedbackMode === 'chat'`.
- `buildOutlinePhase4PromptForTarget(targetSnapshot?: EngineTargetSnapshot, options?: Omit<Phase4PromptContext, 'targetSnapshot'>): string`:
  - Resolves `existingPhase4Report`, `targetTopicPrompt`, `userPrompt`, `focusedUnitId`, and `focusedUnitTitle` from `options` and `targetSnapshot.outlineSourceStatus`.
  - Calls `resolveOutlinePhase4Route` and dispatches to `buildPhase4EditPrompt`, `buildPhase4ChatPrompt`, `buildPhase4ExistingPrompt`, or `buildPhase4EmptyPrompt`.
- Extend `buildOutlineHandlerPrompt` and `parseOutlineHandlerRoute` so `state.activePhase === 4` uses `getPhase4PromptCatalogueEntries()`, `hasPhase4ReportForActiveUnit`, and `targetPhase: 4`.

---

### 3.4 The 4 Phase 4 Prompt Modules (7-Block Anatomy)

Every Phase 4 prompt module follows the 7-Block anatomy used across Phases 1–3:
- `[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]`
- `[BLOCK 2: CONTENT MAPPING, DOWNSTREAM-AI DIRECTIVE & TEACHABLE-PART SEGMENTING GUARDRAILS]` (`PHASE4_CONTENT_MAPPING_BLOCK`)
- `[BLOCK 3: STEP-BY-STEP PROCEDURAL EXECUTION SEQUENCE]` (including `- SINGLE-TOPIC SEQUENTIAL EXECUTION TARGET (MANDATORY):` whenever `status.phase4TargetTopicPrompt` is present)
- `[BLOCK 4: FIXED DUAL-OUTPUT SCHEMA CONTRACT (EVIDENCE-FIRST (R, A) KEY ORDERING)]`
- `[BLOCK 5: MINIMAL FEW-SHOT EXEMPLAR]`
- `[BLOCK 6: DYNAMIC CONTEXT VARIABLES (BOUNDED & SERIALIZED)]`
- `[BLOCK 7: FINAL OUTPUT TRIGGER]`

#### Module 1: `src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase4_Prompt.ts` (`buildPhase4EmptyPrompt`)
- **Role**: Greenfield Phase 4 Content Mapping & Micro-Objective Segmenting generator.
- **Key Procedural Steps (Block 3)**:
  - **Step 1 (Map & Refine Source-Language `content`)**: Fetch the textbook/synthesized section(s) for the target Topic(s), preserve `[id: fileId:pos]` coordinates, keep `content` strictly in the source passage's language, and strip all markdown (`*`, `#`, lists, backticks).
  - **Step 2 (Author 5-Part English `commentParts` & Single-Paragraph English `comment`)**: Populate `commentParts` (`concept`, `analogy`, `examples`, `trick`, `walkthrough`) in English first, then synthesize the single-paragraph English downstream-AI generation directive in `comment`.
  - **Step 3 (Segment Topic by Micro-Objectives & Content Length into 1–3 `plannedSegments`)**: Evaluate micro-objectives and `content` length; combine 2 micro-objectives into 1 segment when short enough to teach together; cap strictly at `1..3` `plannedSegments` per Topic.
  - **Step 4 (Author Topic & Chapter `sections` and `summary`)**: Populate reviewer `sections` and `summary` after `headers` and `plannedSegments`.
  - **Step 5 (Single-Turn Output Emission)**: Emit `<aura_message_bubble>` + `<aura_phase4_mapping>` + `<aura_action>{"intent":"conversation"}</aura_action>`.

#### Module 2: `src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase4_Prompt.ts` (`buildPhase4ExistingPrompt`)
- **Role**: Existing-Outline Tri-Source Phase 4 Content Mapping & Upgrade prompt.
- **Key Existing-Outline Rules**:
  - Preserves `unitId` (`isExistingUnit: true`), `existingChapterId`, `existingTopicId`, `existingHeaderId`, and `existingSegmentId` values copied verbatim from `context.target.currentSummary` (`Aura_Source.final_structure`) and the confirmed Phase 3 report.
  - Marks preserved textbook headers as `sourceType: "textbook"`, upgraded existing headers as `"upgrade"`, and newly synthesized syllabus gap headers as `"synthesized"`, while enforcing source-language markdown-free `content`, English 5-part `commentParts` + single-paragraph `comment`, and `1..3` `plannedSegments` per Topic.

#### Module 3: `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase4_Edit_Prompt.ts` (`buildPhase4EditPrompt` + `mergeEditedPhase4Report`)
- **Role**: In-Place Phase 4 Content Mapping, Directive & Planned-Segment editor.
- **Supported In-Place Edit Operations**:
  1. **Refine or Expand Mapped `content`**: Clean, expand, or re-map a Topic's `headers[].content` in its original source language while keeping it 100% markdown-free (`*` and `#` stripped).
  2. **Refine 5-Part `commentParts` & Single-Paragraph English `comment`**: Update `concept`, `analogy`, `examples`, `trick`, or `walkthrough` and regenerate the single-paragraph English downstream-AI directive `comment`.
  3. **Merge, Split, Rename, or Adjust `plannedSegments` (1 to 3 Max per Topic)**: Combine 2 planned segments into 1 cohesive teachable part, split a dense Topic into 2 or 3 segments (max 3), or rename `plannedSegments[].title` and update `analysis`.
  4. **Sibling Topic & Chapter Preservation**: When editing a single Topic (via `phase4TargetTopicPrompt` or freeform refinement), preserve all untouched Chapters, Topics, `unitId`, `existingChapterId`, `existingTopicId`, `existingHeaderId`, and `existingSegmentId` values verbatim.

#### Module 4: `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase4_Chat_Prompt.ts` (`buildPhase4ChatPrompt`)
- **Role**: Read-Only Phase 4 Content Mapping, Downstream-AI Directive & Segmenting Consultation (`mode: "feedback_chat"`, `status: "answered"`).
- **Diagnostic Probe Categories**:
  1. **Source Content & Coordinate Traceability Probe**: Explain which textbook `[id: fileId:pos]` passages or synthesized sections were mapped to a Topic and how the source language was preserved.
  2. **5-Part Downstream-AI Directive Probe**: Explain the `concept`, `analogy`, `examples`, `trick`, and `walkthrough` in a Header's English `commentParts` and `comment`.
  3. **Teachable-Part Segmenting & Content-Length Probe**: Explain why a Topic was segmented into 1, 2, or 3 `plannedSegments` based on micro-objectives and content length.
- **Strict Read-Only Rule**: Emits `<aura_message_bubble>` + `<aura_action>{"intent":"conversation"}</aura_action>` only. Never emits `<aura_phase4_mapping>`.

---

## 4. Verification & Test Strategy

1. **Automated Unit & Regression Suite (`tests/engineContextLookup.test.mjs`)**:
   - Verify all existing Phase 4 tests in `tests/engineContextLookup.test.mjs` (lines 1180–1446) continue to pass without modification.
   - Add a comprehensive Phase 4 modular architecture test covering:
     - All 4 Phase 4 catalogue entries in `OUTLINE_PROMPT_CATALOGUE` and `getPhase4PromptCatalogueEntries()`.
     - `resolveOutlinePhase4Route` across initial entry / `Resume Phase 4` (`matchedBy: 'initial_or_rerun'`), polite modal edits (`matchedBy: 'polite_modal_edit'`), direct header/comment/segment mutations (`matchedBy: 'mutation_verb'`), wh-questions containing mutation verbs (`matchedBy: 'interrogative_question'`), and acknowledgements (`matchedBy: 'acknowledgement'`).
     - All 4 Phase 4 prompt builders (`buildPhase4EmptyPrompt`, `buildPhase4ExistingPrompt`, `buildPhase4EditPrompt`, `buildPhase4ChatPrompt`) emitting all 7 blocks (`[BLOCK 1:` .. `[BLOCK 7:`), enforcing Evidence-First key ordering (`content` -> `commentParts` -> `comment` inside Headers; `headers` -> `plannedSegments` -> `sections` -> `summary` inside Topics; `chapters` before Unit `summary`), and `getStageAnalysisPrompt('Outline', p4Snapshot)` using the clean 7-block wrapper.
     - `<aura_message_bubble>` (`chaptersTree`) parsing, `mergeEditedPhase4Report` preserving untouched Topics/Chapters and `existingHeaderId` / `existingSegmentId` on targeted edits, read-only chat enforcement (`isPhase4ChatTurn` ignoring stray `<aura_phase4_mapping>` tags), deterministic fallback (`buildDeterministicPhase4FromPhase3Report`), and multi-Unit isolation via `selectLatestPhase4ReportForUnit`.
2. **Type-Check & Bundle Check**:
   - Run `tsc --noEmit` to verify zero new TypeScript errors vs. the 342 pre-existing baseline.
   - Run the esbuild bundle check on `src/app/components/EnginePage.tsx` and the full 4-file node test suite (`tests/engineContextLookup.test.mjs`, `tests/outlineReportSummary.test.mjs`, `tests/engineChatWiring.test.mjs`, `tests/outlineCurriculumPersistence.test.mjs`).
