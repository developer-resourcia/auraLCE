# Outline Phases 1–6 Low-Model High-Outcome Gap & Micro-Gap Remediation Plan

## 1. Goal & Architectural Scope

Ensure that even the lowest-parameter models (`gpt-4.1-mini`, `gemini-2.5-flash-lite`, and similar compact models) deterministically produce exhibition-grade curriculum outputs across **Outline Phases 1 through 6** without dropping reports on minor JSON/tag quirks, inventing activity/modality sections (`Dialogue`, `Content`, `Questions`), emitting narrow 1-section Subdomains/Chapters or 1-topic Chapters, or collapsing Phase 4/5 instructional content into summaries or raw dialogue dumps.

This plan closes **12 concrete macro and micro-gaps** across three defense layers:
1. **Layer A — JSON & Tag Survival Layer** (so unescaped inner quotes or loose XML tags never drop a Phase 1–5 report).
2. **Layer B — Phase 1–3 Structural & Thematic Substantiality Layer** (so every Subdomain, Section, Chapter, and Topic carries substantial thematic weight, never uses activity/modality container labels, and satisfies strict count/alignment invariants).
3. **Layer C — Phase 4–5 Direct Instructional Content & Downstream-AI Directive Layer** (so every Header and Segment contains complete, self-contained instructional prose + illustrative dialogues/examples in its own language throughout, paired with a strict single-paragraph English downstream-AI directive).

---

## 2. Detailed Specification of the 12 Gap & Micro-Gap Fixes

### Layer A: JSON Syntax & Envelope Survival Micro-Gaps

#### Gap 1: Lookahead Inner-Quote Disambiguation & Balanced JSON Extraction (`sanitizeLlmJsonString` & `sanitizeBubbleJsonCandidate`)
- **Files**:
  - `src/utils/engineRequestHandler.ts` (`sanitizeLlmJsonString`, lines 5338–5391)
  - `src/utils/OutlinePrompts/Framework/shared.ts` (`sanitizeBubbleJsonCandidate`, lines 787–840)
- **Root Cause**:
  - Low-parameter models frequently emit unescaped ASCII double quotes (`"..."`) inside JSON string values (e.g., `"content": "When greeting someone, we say "Bonjour" which means "Hello"."` or `"summary": "Aligned with "The Circulatory System" in Chapter 2."`).
  - Currently, `sanitizeLlmJsonString` blindly toggles `inString = false` on any unescaped `"`, causing `JSON.parse()` to throw and `parseOutlinePhase1Domains` .. `parseOutlinePhase5Segmentation` to return `null` / `[]`.
  - Additionally, slicing from `indexOf('{')` to `lastIndexOf('}')` grabs trailing JSON from `<aura_action>{"intent":"conversation"}</aura_action>` if a model omits a closing `</aura_phase*>` tag.
- **Implementation**:
  1. Add a helper `extractFirstBalancedJsonBlock(text: string): string` that extracts the first balanced `{ ... }` or `[ ... ]` block while respecting string state.
  2. In the character loop of `sanitizeLlmJsonString` and `sanitizeBubbleJsonCandidate`, when `inString === true` and `ch === '"'`, inspect the next non-whitespace character `nextNonWs`:
     - Treat `"` as a true closing quote **only** when `nextNonWs` is `:`, `,`, `}`, `]`, or end-of-string (or `"` preceded by a newline where the model omitted a trailing comma before the next property key).
     - For any other `nextNonWs` (such as a letter, digit, or opening parenthesis inside prose), emit `\"` and keep `inString = true`.

#### Gap 2: Resilient Phase Report Tag Matching (`AURA_PHASE1_DOMAINS_TAG_RE` .. `AURA_PHASE5_SEGMENTATION_TAG_RE` & `stripAuraActionBlock`)
- **File**: `src/utils/engineRequestHandler.ts` (lines 5302–5336)
- **Root Cause**:
  - Small models occasionally omit underscores (`<auraphase4mapping>`), insert XML attributes (`<aura_phase4_mapping unit="unit-1">`), or omit the closing tag before `<aura_action>`.
- **Implementation**:
  - Update `AURA_PHASE1_DOMAINS_TAG_RE` through `AURA_PHASE5_SEGMENTATION_TAG_RE` to accept optional underscores and attributes (`<aura_?phase1_?domains\b[^>]*>`) and terminate capture at `(?:<\/aura_?phase1_?domains\s*>|(?=<aura_?(?:action|message_?bubble|lookup)\b)|$)`.
  - Update `stripAuraActionBlock` to strip underscore-dropped `<auraphase*>` tags so raw report payloads never leak into the visible chat bubble.

---

### Layer B: Phase 1–3 Structural & Thematic Substantiality Micro-Gaps

#### Gap 3: Thematic Content Previews & Modality Filtering in `Complete Marked Heading Index` (`extractTextFromSubjectSource`)
- **File**: `src/utils/engineChatAttachments.ts` (`extractTextFromSubjectSource`, lines 550–596)
- **Root Cause**:
  - Textbook attachments truncate at `MAX_CHARS_PER_ATTACHMENT` (`20,000` chars). For chapters beyond character `20,000`, the model only sees `Complete Marked Heading Index`. When a textbook uses `(H3) Dialogue`, `(H3) Content`, `(H3) Questions` as sub-headings, the model cannot see the thematic concepts (`The Heart`, `The Blood`, `The Blood Vessels`) inside later chapters.
- **Implementation**:
  - When `rawMd` is loaded in `extractTextFromSubjectSource`, compute a compact 1-line thematic snippet (`<= 110` chars, cleaned of markdown, curriculum codes, and speaker/activity prefixes) from the first substantive prose lines under each heading.
  - Append `— Thematic scope: <snippet>` to headings in `Complete Marked Heading Index` whenever the heading is an H1/H2 chapter/section or its title is a bare modality label (`Dialogue`, `Content`, `Vocabulary`), capping the total index header so it stays compact while giving Phase 1 complete thematic visibility across the entire textbook.

#### Gap 4: Phase 1 Subdomain Substantiality & Title Sanitization (`normalizeScopeEntry` & `parseOutlinePhase1Domains`)
- **File**: `src/utils/engineRequestHandler.ts` (`normalizeScopeEntry`, lines 5651–5740; `parseOutlinePhase1Domains`, lines 5742–5845)
- **Root Cause**:
  - If a small model emits curriculum codes (`B4.1.1.1`, `Strand 1:`) in a Domain or Subdomain `title`, names a Subdomain after an activity (`"Dialogue"`), or emits an `alignedScope`/`missingScope` Subdomain whose single section holds `>= 2` sub-thematic `items` (`[{ title: "The Circulatory System", items: ["The Heart", "The Blood", "The Blood Vessels"] }]`), `normalizeScopeEntry` does not promote those `items` into `2..5` distinct `sections`.
- **Implementation**:
  1. Clean Domain `title` and Subdomain `title` with `cleanCurriculumHeaderTitle`.
  2. If a Subdomain `title` is a bare activity/modality label (`isActivityOrModalityOnlyTitle(title)`), replace it with the first thematic section title or cleaned `summary` noun phrase.
  3. In `normalizeScopeEntry`, when `sections` is present on an `alignedScope` or `missingScope` entry and `sections.length === 1` with `(sections[0].items?.length ?? 0) >= 2`, call `ensureMinimumTwoChapterSections(title, sections)` to promote the sub-thematic items into `2..5` thematic sections. (When `r.sections` is absent or malformed in raw input, keep `sections` omitted so `tests/outlineReportSummary.test.mjs` line 321 remains satisfied.)

#### Gap 5: Live-Turn Minimum 2 Sections (Phase 2) & Minimum 2 Topics + 4/4 Alignment (Phase 3) Enforcement in `parseAnalyzedChatReply`
- **File**: `src/utils/engineRequestHandler.ts` (`parseAnalyzedChatReply`, lines 7668–7744)
- **Root Cause**:
  - `ensureMinimumTwoChapterSections` and `ensureMinimumTwoChapterTopics` were wired into the deterministic Option B/C fallback builders, but not applied when a small model directly emits `<aura_phase2b_structure>` with a 1-section Chapter or `<aura_phase3_chapter_contents>` with a 1-topic Chapter during a live chat turn.
- **Implementation**:
  - In `parseAnalyzedChatReply`:
    - When `isPhase2StructureTurn` is `true` and `phase2Units.length > 0`, map each Chapter through `ensureMinimumTwoChapterSections(ch.chapter, ch.sections, ch.alignedItems, ch.integratedGaps)` and update `estimatedTopics = Math.min(5, Math.max(2, sections.length))`.
    - When `isPhase3ContentsTurn` is `true` and `phase3Report` is non-null, map each Chapter through `ensureMinimumTwoChapterTopics(ch, cIdx)` so every live Phase 3 Chapter is guaranteed to have `2 <= topics.length <= 5`, `sections.length >= 2`, and 4/4 `alignedObjectives` coverage. (Keeping `parseOutlinePhase2BStructure` and `parseOutlinePhase3ChapterContents` raw for unit-level warning tests in `tests/outlineReportSummary.test.mjs`.)

#### Gap 6: Close Escape Hatch in `PHASE1_CARD_SECTIONS_RULE` & Align Block 4/5 Schema Placeholders (`shared.ts`, `Phase1_Prompt.ts`, `Phase1_Edit_Prompt.ts`)
- **Files**:
  - `src/utils/OutlinePrompts/Framework/shared.ts` (`PHASE1_CARD_SECTIONS_RULE`, line 260)
  - `src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase1_Prompt.ts` (lines 96, 108)
  - `src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase1_Prompt.ts` (lines 105, 125)
  - `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt.ts` (line 302)
- **Implementation**:
  - In `PHASE1_CARD_SECTIONS_RULE`, preserve the exact tested phrases (`Card \`sections\`: the report lists them under the card's Summary as Sections`, `with \`items\` optional and every title and item a plain string`, `omit \`sections\` when there is nothing to break down`) while explicitly specifying that for every `alignedScope` / `missingScope` Subdomain and Phase 2/3 Chapter, `sections` MUST contain 2 to 5 complete-thought thematic sections (never activities like `Dialogue`, `Content`, or `Questions`) with sub-thematic `items`.
  - In `Empty/Phase1_Prompt.ts` and `Existing/Phase1_Prompt.ts` Block 4, update `"title"` placeholders to `"<Overarching Thematic Subdomain Title (encompassing 2–5 complete-thought Sections)>"`.
  - In `Phase1_Edit_Prompt.ts` Block 5, update the two `alignedScope` Subdomains in the exemplar so each has 2 complete-thought thematic `sections`.

---

### Layer C: Phase 3–5 Pedagogical Metadata, Direct Content Creation & Downstream-AI Directive Micro-Gaps

#### Gap 7: Strip Echoed Context Tags (`[Obj 1]`, `[P1]`, `Objective 1 (Remember):`) & Pad Missing Objectives/Prerequisites in Phase 3
- **File**: `src/utils/engineRequestHandler.ts` (`normalizeOutlineObjectiveText`, line 6182; `normalizeOutlinePrerequisiteText`, line 6204) and `src/utils/OutlinePrompts/Framework/shared.ts` (`ensureMinimumTwoChapterTopics`, line 2400)
- **Root Cause**:
  - `buildFocusedOutlinePhaseContext` prints `[Obj 1] "..."` and `[P1] "..."`, which small models echo back on Phase 3 edits.
  - Small models also occasionally emit 3 objectives instead of 4, or 1–2 prerequisites instead of 3–5, causing downstream Phase 6 validation failures.
- **Implementation**:
  - Update `normalizeOutlineObjectiveText` to strip leading `\[Obj(?:ective)?\s*\d+\]\s*` and parenthetical Bloom labels like `^(?:Objective\s*\d+\s*)?\((?:Remember|Understand|Apply|Analyze|Analyse|Evaluate|Create)[^)]*\)\s*[:·\-–—]?\s*`.
  - Update `normalizeOutlinePrerequisiteText` to strip leading `\[P(?:rerequisite)?\s*\d+\]\s*`.
  - In `ensureMinimumTwoChapterTopics` (called on live Phase 3 turns), if `chapter.objectives.length` is between `1` and `3`, pad missing progressive `"You will be able to ..."` Bloom rungs up to `4`; if `chapter.prerequisites.length` is between `1` and `2`, pad `"I know ..."` prerequisites up to `3`.

#### Gap 8: Deterministic 4/4 Constructive Alignment Repair (`ensureMinimumTwoChapterTopics`)
- **File**: `src/utils/OutlinePrompts/Framework/shared.ts` (`ensureMinimumTwoChapterTopics`, line 2400)
- **Root Cause**:
  - When a small model emits `2..5` Topics in Phase 3, `ensureMinimumTwoChapterTopics` previously only assigned `alignedObjectives` when `topics.length` was `0` or `1`. If the model emitted 2 Topics but left `alignedObjectives` empty or omitted objective `4`, `uncoveredObjectives` remained non-empty.
- **Implementation**:
  - In `ensureMinimumTwoChapterTopics`, when `topics.length >= 2`:
    1. Ensure every Topic with an empty `alignedObjectives` array receives `distributeAlignedObjectives(topics.length, tIdx)`.
    2. Check if any objective index `1..4` is still uncovered across `topics`; if so, append the missing objective index(es) to the appropriate Topic (`objIdx <= 2` on the first Topic, `objIdx >= 3` on the last Topic) so `uncoveredObjectives` is always empty on live Phase 3 turns.

#### Gap 9: Guard Against "Dialogue-Only / Raw-List-Only" Output Missing Introductory Exposition (`enforcePhase4ContentRefinementGuardrails`)
- **File**: `src/utils/engineRequestHandler.ts` (`enforcePhase4ContentRefinementGuardrails`, line 6560)
- **Root Cause**:
  - While `meta_summary_collapse` and `dialogue_structure_dropped` are caught, a very weak model can output **only** raw speaker turns (`Paul : Bonjour, Rose.\nRose : Bonjour, Paul...`) without an introductory exposition paragraph explaining the concepts/expressions.
- **Implementation**:
  - In `enforcePhase4ContentRefinementGuardrails`, detect when `cleanedCandidate` starts immediately with a speaker turn (`extractDialogueSpeakerTurns(firstLine).length > 0`) or consists solely of dialogue lines while `sourceContent` has non-dialogue explanatory lines.
  - When detected (`exposition_paragraph_missing`), extract the non-dialogue lines from `sourceContent`, clean them into an introductory exposition paragraph, and prepend them before the dialogue block.

#### Gap 10: Normalize Classroom Speaking Scripts into Downstream-AI Directives (`cleanInstructionalCommentParagraph`)
- **File**: `src/utils/engineRequestHandler.ts` (`cleanInstructionalCommentParagraph`, line 7031)
- **Root Cause**:
  - Small models sometimes write `comment` as a classroom speaking script (`"Teacher says: Start by greeting the class..."`, `"Speaking Script: Ask students to..."`) instead of a downstream-AI generation directive.
- **Implementation**:
  - In `cleanInstructionalCommentParagraph`, strip leading `"Speaking Script:"`, `"Teacher Script:"`, `"Teacher Note:"`, `"Lesson Delivery:"`, and `"Classroom Instruction:"` prefixes in addition to the existing 5-part labels.

#### Gap 11: Phase 5 Single-Segment Content Retention & Textbook Attachment De-Noise (`mergeOutlinePhase5TopicIntoReport` & `EnginePage.tsx`)
- **Files**:
  - `src/utils/engineRequestHandler.ts` (`mergeOutlinePhase5TopicIntoReport`, line 2445)
  - `src/app/components/EnginePage.tsx` (line 5860)
- **Root Cause**:
  - When a Topic has **1 segment** in Phase 5 (`tp.segments.length === 1`), `enforcePhase4ContentRefinementGuardrails` only restored Phase 4's `headers[].content` if the model compressed it below `45%`. If Phase 4 produced a 900-char passage and a small model in Phase 5 summarized it to 450 chars (`50%`), half of the approved Phase 4 instructional prose was lost.
  - Additionally, `EnginePage.tsx` re-attached the 20,000-char raw textbook during Phase 5 even though Phase 4's refined `headers[].content` is already provided inline in `phase5TargetTopicPrompt`.
- **Implementation**:
  - In `mergeOutlinePhase5TopicIntoReport`, when a Topic has **1 segment** (`tp.segments.length === 1` or `incomingTopic.segments.length === 1`) and `singleSegmentParentSource` is present, if `enforced.content.length < Math.floor(parentHeadersCombinedContent.length * 0.75)`, restore `parentHeadersCombinedContent` so a 1-segment Topic never loses its approved Phase 4 exposition or dialogue.
  - In `EnginePage.tsx` (line 5860), skip auto-hydrating full raw textbook/syllabus attachments once `phase4Completed === true` (unless the user explicitly attached files on the current turn or is in Phase 1–4), keeping Phase 5 prompts lean and focused on the approved Phase 4 content.

#### Gap 12: Phase 4 High-Enforcement Mandate Fallback When `matchedSourceSections` Is Empty (`formatMatchedMarkedDocumentSectionsPrompt`)
- **Files**:
  - `src/utils/engineRequestHandler.ts` (`formatMatchedMarkedDocumentSectionsPrompt`, line 6712)
  - `src/app/components/EnginePage.tsx` (lines 6269–6276)
- **Root Cause**:
  - When a Topic is `"synthesized"` or its title does not match any heading in `loadedMarkedDocSources` (`matchedSourceSections.length === 0`), `formatMatchedMarkedDocumentSectionsPrompt` returns `""`, leaving the single-topic turn without the inline `STRICT HIGH-ENFORCEMENT REFINEMENT MANDATE` block.
- **Implementation**:
  - Update `formatMatchedMarkedDocumentSectionsPrompt(sections, fallbackTopicInfo?)` so that when `sections.length === 0`, it emits a `SYNTHESIZED / UNMATCHED TOPIC CONTENT CREATION MANDATE` block instructing the model to author complete, self-contained instructional content in the curriculum's language throughout (1. Cohesive exposition of concepts/expressions and their meanings; 2. Full illustrative dialogue or worked example; 3. Real-life or disciplinary context closing) without summarizing `curriculumScopePointer`.

---

## 3. Verification Strategy

1. **Unit & Regression Tests (`tests/engineContextLookup.test.mjs` & `tests/outlineReportSummary.test.mjs`)**:
   - Add a comprehensive test in `tests/engineContextLookup.test.mjs` covering all 12 micro-gap fixes:
     - `sanitizeLlmJsonString` & `sanitizeBubbleJsonCandidate` recovering JSON containing unescaped inner ASCII double quotes (`"When greeting, we say "Bonjour" which means "Hello""`) and trailing unclosed tag text.
     - Loose/underscore-dropped `<auraphase1domains>` .. `<auraphase5segmentation>` tag parsing and stripping.
     - Phase 1 `normalizeScopeEntry` stripping curriculum codes from titles, replacing bare modality Subdomain titles, and promoting 1-section multi-item Subdomains into `>= 2` thematic sections.
     - `parseAnalyzedChatReply` enforcing `>= 2` sections per Chapter on live Phase 2 turns and `>= 2` topics, `4` progressive Bloom objectives (`[Obj 1]` stripped), `3..5` `"I know..."` prerequisites (`[P1]` stripped), and 4/4 `alignedObjectives` coverage on live Phase 3 turns.
     - `enforcePhase4ContentRefinementGuardrails` prepending introductory exposition when a weak model emits dialogue-only output (`exposition_paragraph_missing`).
     - `mergeOutlinePhase5TopicIntoReport` preserving full Phase 4 `headers[].content` on 1-segment Topics when a weak model summarizes `segments[0].content` to 50% length.
     - `formatMatchedMarkedDocumentSectionsPrompt([])` emitting the synthesized/unmatched content creation mandate when `sections.length === 0`.
   - Run the full 4-file test suite (`tests/engineContextLookup.test.mjs`, `tests/outlineReportSummary.test.mjs`, `tests/engineChatWiring.test.mjs`, `tests/outlineCurriculumPersistence.test.mjs`).
2. **Build & Patch Hygiene**:
   - Run `pnpm run build` and `git diff --check` to confirm zero build or formatting errors.
