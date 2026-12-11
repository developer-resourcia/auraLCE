# Master Implementation Plan: Outline Phase 2 Prompt Architecture (`src/utils/OutlinePrompts/`)

## 1. Audit of Discovered Repository Files, Schemas & Curriculum Research

### 1.1 Existing Phase 2 Code Paths & Orchestration Files
| File Path | Current Role in Phase 2 | Key Findings for Phase 2 Refactor |
| :--- | :--- | :--- |
| `src/utils/stageAnalysisPrompts/outlinePrompt.ts` (lines 281–363) | Monolithic Phase 2 prompt builder (`!status.phase2BCompleted && !status.phase2Completed`) | Bundles Greenfield (`Empty`), Existing-Outline (`Existing`), Options A–E branching, and Feedback Edits into one inline block alongside Phases 1 and 3–6. Emits `<aura_phase2b_structure>` with `rationale` before `coordinates`/`alignedItems`/`integratedGaps`. |
| `src/utils/engineRequestHandler.ts` (`parseOutlinePhase2Units`, `parseOutlinePhase2BStructure`, `formatPhase2IndentedChatText`) | Parser & normalizer for `<aura_phase2b_structure>` | Supports both single-Unit (`units: [Unit]` or top-level Unit object for Options A, B, D, E) and multi-Unit (`units: [Unit1, Unit2, ...]` for Option C). Normalizes `unitId`, `unitTitle`, `domainId`, `domainTitle`, `isExistingUnit`, `summary`, and `chapters[]` (`id`, `chapter`, `existingChapterId`, `existingChapterTitle`, `sourceSubdomainId`, `rationale`, `summary`, `sections`, `coordinates`, `alignedItems`, `missingItems`, `integratedGaps`, `estimatedTopics`). |
| `src/app/components/engine/outlinePhaseReview.ts` (`phase2BReview`, lines 480–649) | Right-canvas Review Mode adapter for Phase 2 | Probes each Chapter's `coordinates` against `TextbookHeadingIndex` (computing mapped headings, subsections, source lines, and % share of unit textbook volume) and probes `existingChapterId` / `existingChapterTitle` against `Aura_Source.final_structure` (computing saved topics, headers, segments, word counts, and shared-chapter division warnings). |
| `src/app/components/EnginePage.tsx` (lines 3740–3839, 7293–7383, 11008–11104) | Phase 1 $\rightarrow$ Phase 2 Option Card (`A`–`E`), Unit Report Card(s), & Phase 2 $\rightarrow$ Phase 3 approval (`proceedToPhase3`) | Approval of a Phase 1 Domain displays the 5-option Phase 2 structure selector (`selectPhase2BMode:suggested|direct|subdomains_sections|custom|other`). Approving a Phase 2 Unit Report Card locks `unitTitle` and `chapters` and transitions to Phase 3 (`phase3TopicsPromptForReport`). |

### 1.2 Target Phase 2 Files in `src/utils/OutlinePrompts/`
1. `src/utils/OutlinePrompts/Framework/shared.ts` (Phase 2 Extensions) — Shared Phase 2 boundary constants (`PHASE2_STRUCTURAL_BOUNDARY_RULE`, `PHASE2_CONFIRMED_UNIT_TITLE_RULE`, `PHASE2_INDENTED_HIERARCHY_RULE`), dual-envelope parser (`parsePhase2MessageBubble`, `formatDeterministicPhase2Bubble`), in-place multi-unit merge helper (`mergeEditedPhase2Units`), and deterministic fallback builders for 1-to-1 structural mappings (Option B & Option C).
2. `src/utils/OutlinePrompts/Framework/promptCatalogue.ts` (Phase 2 Registry Entries) — Typed metadata descriptors for the 4 Phase 2 prompt files (`Input/Empty`, `Input/Existing`, `Feedback/PhaseEdits`, `Feedback/PhaseChats`).
3. `src/utils/OutlinePrompts/Framework/OutlineHandler_Prompt.ts` (Phase 2 Intent Router & Option Classifier) — Deterministic fast-path (`resolveOutlinePhase2Route`) detecting Option A (`suggested`), Option B (`direct`), Option C (`subdomains_sections`), Option D (`custom`), Option E (`other`), Phase 2 In-Place Edits (`Phase2_Edit_Prompt`), and Phase 2 Read-Only Chats (`Phase2_Chat_Prompt`), plus LLM fallback classification.
4. `src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase2_Prompt.ts` — Greenfield Phase 2 Course Structure prompt (transforms an approved Phase 1 Domain's `alignedScope` + `missingScope` Subdomains and `sections` into 1 cohesive Unit with ordered Chapters for Options A/B/D/E, or multiple sibling Units with Chapters for Option C, while strictly excluding `outOfScope` skipped items).
5. `src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase2_Prompt.ts` — Existing-Outline Phase 2 Course Structure prompt (reconciles an approved Phase 1 Existing-Unit/Domain audit report into a locked Unit & Chapter skeleton, preserving `unitId`, `existingChapterId`, `existingChapterTitle`, and `coordinates` verbatim, folding `upgrade` / `add_from_textbook` / `synthesize` items into `integratedGaps`, and excluding `outOfScope` `skip` / `drift` items unless explicitly retained).
6. `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt.ts` — In-place Phase 2 Unit & Chapter structure editor (applies teacher refinements—renaming a Unit or Chapter, merging/splitting/reordering Chapters, moving `sections` / `coordinates` / `integratedGaps` across Chapters, or adding/removing a Chapter—while preserving `unitId` and `domainId` so the existing Unit Report Card updates in place).
7. `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt.ts` — Read-only Phase 2 Course Structure prober (answers teacher questions about chapter sequencing rationale, textbook line/heading load per chapter, shared saved-chapter splits, or how `integratedGaps` are distributed without mutating the Phase 2 report).

### 1.3 Synthesis of Local (`Prompt_Implementation/`) & Online Curriculum / SLM Research for Phase 2

#### A. Macro-to-Meso Curriculum Structuring & Sequencing Frameworks
| Framework & Source | Core Methodological Principles | Direct Application to Phase 2 Unit & Chapter Prompts |
| :--- | :--- | :--- |
| **Jeroen van Merriënboer's *4C/ID Model* & Cognitive Load Theory** (van Merriënboer, 1997; van Merriënboer, Clark, & de Croock, 2002; Sweller, 2008, 2011) | 1. **Task Classes as Chapters (Meso Scope):** Within a macro Domain/Unit, instruction is organized into sequential *Task Classes* (Chapters) ordered from lowest intrinsic element interactivity (simplest whole-task conditions) to highest element interactivity.<br>2. **Cognitive Load Balancing across Chapters:** Avoid overloading a single Chapter with disproportionate source volume or too many unrelated component skills while leaving adjacent Chapters thin. | • **Option A (Suggested Structure) & Chapter Load Balancing:** Instructs the model to inspect the `coordinates` and `sections` of each Phase 1 Subdomain: if a Subdomain maps a disproportionately large number of textbook headings/sections ($\ge 6$ distinct sections) while another maps only 1, Option A splits the overloaded Subdomain into two sequential Chapters or merges closely related micro-subdomains so each Chapter holds a balanced instructional scope (typically **2 to 5 Sections / planned Topics per Chapter**, directly preparing for Phase 3's strict 2–5 Topic rule). |
| **Charles Reigeluth's *Elaboration Theory* & *Simplifying Conditions Method (SCM)*** (Reigeluth & Darwazeh, 1982; Reigeluth, 1992, 1999, 2017) | 1. **Zoom-Lens Epitome-to-Elaboration Sequence:** Chapter 1 of a Unit establishes the *Epitome* (foundational concepts or simplest representative whole-task), and subsequent Chapters progressively elaborate conceptual depth, procedural complexity, or theoretical principles.<br>2. **Macro-Meso-Micro Alignment (Vol. III Ch. 1):** Phase 1 organized *Macro* Domains $\rightarrow$ *Meso* Subdomains $\rightarrow$ *Micro* Sections. Phase 2 locks the **Unit & Chapter** skeleton (*Macro $\rightarrow$ Meso*) and previews each Chapter's `sections` (*Meso $\rightarrow$ Micro*) without prematurely generating Phase 3 Bloom ladders. | • **Chapter Sequencing Algorithm (`rationale`):** Every Chapter's `rationale` must explicitly state *(a)* what structural scope it covers and *(b)* why it sits at position $k$ in the Unit sequence (e.g., *"Establishes foundational vocabulary and regular verb paradigms required before reflexive and past-tense narration in Chapter 2"*). |
| **George J. Posner's *Vertical & Horizontal Organization* & Robert Gagné's *Learning Hierarchies*** (Posner, 2004, Ch. 6; Gagné, 1985) | 1. **Prerequisite Dependency Chain:** If Concept/Skill $B$ requires prior mastery of Concept/Skill $A$, the Chapter teaching $A$ must precede the Chapter teaching $B$.<br>2. **Integrative Gap Placement (No Orphan "Gap Chapters" Unless Necessary):** Syllabus gaps (`missingScope`: `add_from_textbook`, `synthesize`, `upgrade`) should be woven organically into the Chapter where they conceptually belong (`integratedGaps`), rather than dumped into a disconnected "Miscellaneous Gaps" chapter at the end of the Unit—unless the gap is a standalone macro sub-strand that warrants its own dedicated Chapter. | • **Organic Gap Integration Rule:** Instructs the model to fold each Phase 1 `missingScope` item into the specific Chapter whose conceptual theme matches it (recording it in that Chapter's `integratedGaps` and `sections`), or create a dedicated Chapter positioned at its proper prerequisite point in the Unit sequence. |
| **David A. Squires's *Balanced Curriculum Nesting* & AAAS *Unburdening Lock*** (Squires, 2009, Ch. 6 & Ch. 8–9; Wiggins & McTighe, 2011) | 1. **Strict Exclusion of Phase 1 `outOfScope` Items:** Once a Domain is approved in Phase 1, items classified in `outOfScope` (`action: "skip"` or `"drift"`) are excluded from the Phase 2 Unit & Chapter structure unless the teacher explicitly asked to retain one.<br>2. **Zero Loss of Approved Scope:** Every single `alignedScope` item and `missingScope` item from the approved Phase 1 Domain must be accounted for across the Phase 2 Chapters (`alignedItems`, `coordinates`, and `integratedGaps`). | • **Scope Conservation Invariant:** Total `alignedScope` coordinates + `missingScope` gaps from the approved Phase 1 Domain must be 100% conserved across the generated Phase 2 Chapters, with zero silent drops and zero re-introduction of skipped `outOfScope` textbook fluff. |

#### B. 2026 Small-Language-Model (SLM) Structured Output Engineering for Phase 2
| Empirical Finding & Study | Failure Mode Prevented in `gpt-4.1-mini` / 7B–9B SLMs | Concrete Design Application in Phase 2 Prompts |
| :--- | :--- | :--- |
| **1. Evidence-First (`(R, A)`) Key Ordering in Chapter Objects** (arXiv:2610.12056, 2026; Ray, arXiv:2605.26128, 2026) | When a model writes `chapter` title and `rationale` *before* listing `coordinates`, `alignedItems`, `integratedGaps`, and `sections`, small models often hallucinate vague rationales or forget to copy all coordinates from the Phase 1 Subdomain. | • **Evidence-Before-Synthesis Key Ordering inside each `chapters[]` Object:**<br>  `id` $\rightarrow$ `chapter` $\rightarrow$ `sourceSubdomainId` $\rightarrow$ `existingChapterId` $\rightarrow$ `existingChapterTitle` $\rightarrow$ `coordinates` $\rightarrow$ `alignedItems` $\rightarrow$ `integratedGaps` $\rightarrow$ `sections` $\rightarrow$ `summary` $\rightarrow$ `rationale` $\rightarrow$ `estimatedTopics`.<br>  By copying the concrete anchors (`coordinates`, `alignedItems`, `integratedGaps`, `sections`) **first**, the model grounds `summary`, `rationale`, and `estimatedTopics` (`sections.length` clamped to `2..5`) in the actual mapped evidence! |
| **2. Unit Chapters-Before-Summary Ordering** (arXiv:2610.12056, 2026) | Writing the Unit-level `summary` array before generating the `chapters` array causes small models to misstate the number of chapters or their sequence. | • **Chapters-Before-Summary Key Ordering inside each Unit Object:**<br>  `unitId` $\rightarrow$ `unitTitle` $\rightarrow$ `isExistingUnit` $\rightarrow$ `chapters` $\rightarrow$ `summary`.<br>  The model builds the complete `chapters` array first and then summarizes the exact structure it just constructed! |
| **3. Dual-Envelope Separation (`<aura_message_bubble>` + `<aura_phase2b_structure>`)** (Lin, arXiv:2608.08254, 2026; arXiv:2605.02363, 2026) | Freeform chat prose mixed with XML/JSON tags causes small models either to inline chapters in parentheses (`- **Unit 1** (Ch 1, Ch 2)`) or leak raw JSON fences into the chat bubble. | • **Explicit `<aura_message_bubble>` + Deterministic Indented Tree Formatter:** Part 1 (`<aura_message_bubble>`) carries the structured unit/chapter overview, and `formatDeterministicPhase2Bubble` + `formatPhase2IndentedChatText` guarantee the chat bubble **always** renders top-level Unit bullets with indented Chapter sub-bullets (`- **Unit 1: <Title>**\n  - Chapter 1.1: <Title>`). |

---

## 2. Standardized Phase 2 Prompt Template Architecture (7-Block Design)

Every Phase 2 prompt function (`buildPhase2EmptyPrompt`, `buildPhase2ExistingPrompt`, `buildPhase2EditPrompt`, `buildPhase2ChatPrompt`) follows the exact 7-Block static-to-dynamic anatomy established in Phase 1:

```text
[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]
- Calm, declarative 2-sentence definition of the Phase 2 task (Course Structure: Units & Chapters).
- Positive statement of how the Aura UI renders `<aura_message_bubble>` and `<aura_phase2b_structure>` into clickable Unit Report Card(s) and the right-hand Review canvas.

[BLOCK 2: COURSE STRUCTURE & SCOPE CONSERVATION GUARDRAILS]
- Numbered affirmative rules:
  1. Strict Phase 2 Structural Boundary: Work exclusively with **Units**, **Chapters**, and each Chapter's provisional **Sections** (`sections: [{ "title": "...", "items": ["..."] }]`). Leave Phase 3 chapter pedagogical contents (`description`, `objectives`, `prerequisites`, full `topics` array) strictly for Phase 3.
  2. 100% Scope Conservation & Unburdening Lock: Carry forward every approved `alignedScope` item (`coordinates` + `alignedItems`) and every `missingScope` item (`integratedGaps`) from the approved Phase 1 Domain. Exclude `outOfScope` (`skip` / `drift`) items unless the user explicitly requested keeping one.
  3. Option-Specific Structural Mapping (Options A, B, C, D, E):
     • Option A (`suggested`): Synthesize the clearest pedagogical Unit & Chapter sequence (1 cohesive Unit with ordered Chapters, splitting overloaded subdomains or merging micro-subdomains so each Chapter holds 2–5 coherent `sections`).
     • Option B (`direct` 1-to-1): Keep the Phase 1 Domain title as the single `unitTitle` and map each Phase 1 Subdomain (`alignedScope` + `missingScope`) 1-to-1 as a Chapter, preserving its `sections`, `coordinates`, `alignedItems`, and `integratedGaps`.
     • Option C (`subdomains_sections` Multi-Unit): Map each Phase 1 Subdomain as its own separate **Unit** inside `"units": [ ... ]`, and map the **Sections** (`sections` / mapped headings) under that Subdomain as the **Chapters** of that Unit.
     • Option D / E (`custom` / `other`): Adopt the user's custom Unit title(s), Chapter list, or structural instructions verbatim while mapping all relevant `coordinates`, `alignedItems`, `integratedGaps`, and `sections` into those Chapters.
  4. Coordinate & Existing-Chapter ID Fidelity: Copy textbook `coordinates` (`"fileId:position"`) verbatim, and in Existing-Outline mode copy `unitId`, `existingChapterId`, and `existingChapterTitle` verbatim from the saved outline summary.

[BLOCK 3: STEP-BY-STEP PROCEDURAL EXECUTION SEQUENCE]
- Deterministic Step 1 → Step 2 → Step 3 → Step 4 → Step 5 algorithm.

[BLOCK 4: FIXED DUAL-OUTPUT SCHEMA CONTRACT (EVIDENCE-FIRST `(R, A)` KEY ORDERING)]
- Part 1: `<aura_message_bubble>` JSON envelope.
- Part 2: `<aura_phase2b_structure>` JSON envelope (with `coordinates` → `alignedItems` → `integratedGaps` → `sections` → `summary` → `rationale` → `estimatedTopics` inside each Chapter, and `chapters` before `summary` inside each Unit) + `<aura_action>{"intent":"conversation"}</aura_action>`.

[BLOCK 5: MINIMAL FEW-SHOT EXEMPLAR]
- 1 compact, complete dual-output exemplar with realistic `"fileId:position"` coordinates and zero markdown code fences around XML tags.

[BLOCK 6: DYNAMIC CONTEXT VARIABLES (BOUNDED & SERIALIZED)]
- Selected Phase 2 Mode (`suggested` | `direct` | `subdomains_sections` | `custom` | `other`), Approved Phase 1 Domain digest (`focusedDomainSummary`), Textbook `heading_index` (`[id: fileId:position]`), Existing Outline Unit/Chapter ID digest (for `Existing`), or Active Phase 2 Unit Report JSON (for `PhaseEdits` / `PhaseChats`).

[BLOCK 7: FINAL OUTPUT TRIGGER]
- Closing 2-line procedural trigger specifying the exact opening and closing XML tags.
```

### 2.1 Dual-Output Envelope Contract for Phase 2

1. **Part 1 — The In-Chat Message Bubble (`<aura_message_bubble>...</aura_message_bubble>`):**
   ```json
   <aura_message_bubble>
   {
     "phase": 2,
     "mode": "input_empty | input_existing | feedback_edit | feedback_chat",
     "status": "awaiting_review | updated_in_place | answered",
     "heading": "Phase 2: Course Structure (Units & Chapters) — L'Identité",
     "overview": "2-3 sentences summarizing how the approved Phase 1 Domain scope is organized into Units and Chapters.",
     "unitsTree": [
       {
         "unitTitle": "Unit 1: L'Identité",
         "chapters": [
           "Chapter 1.1: Salutations et Présentations",
           "Chapter 1.2: La Famille et les Relations"
         ]
       }
     ],
     "nextActionPrompt": "Click any Unit Card below to inspect its full Unit & Chapter structure on the right-hand canvas, and click Approve on the Unit Report you want to lock in for Phase 3: Chapter Pedagogical Contents."
   }
   </aura_message_bubble>
   ```
   - **Guaranteed Indented Hierarchy in Chat Bubble:** `parsePhase2MessageBubble` (and `formatDeterministicPhase2Bubble` when `<aura_message_bubble>` is omitted by a weak model) formats `unitsTree` (or the parsed `phase2Units` array) into strict two-level Markdown bullets:
     ```markdown
     ### Phase 2: Course Structure (Units & Chapters) — L'Identité

     <overview>

     - **Unit 1: L'Identité**
       - Chapter 1.1: Salutations et Présentations
       - Chapter 1.2: La Famille et les Relations

     <nextActionPrompt>
     ```
   - This guarantees that chapters are **never** inlined in parentheses on the same line as the Unit (`- **Unit 1** (Ch 1, Ch 2)`).

2. **Part 2 — The Phase 2 Structure Artifact (`<aura_phase2b_structure>...</aura_phase2b_structure>` + `<aura_action>`):**
   ```json
   <aura_phase2b_structure>
   {
     "domainId": "domain-1",
     "domainTitle": "<Approved Phase 1 Domain Title>",
     "units": [
       {
         "unitId": "unit-1",
         "unitTitle": "<Confirmed or Proposed Unit Title>",
         "isExistingUnit": false,
         "chapters": [
           {
             "id": "chapter-1",
             "chapter": "<Chapter 1 Title>",
             "sourceSubdomainId": "subdomain-1",
             "existingChapterId": "<only in Existing mode: exact stored id from Aura_Source.final_structure; omit if new>",
             "existingChapterTitle": "<only in Existing mode: e.g. Ch 1.1 \"Introduction\"; omit if new>",
             "coordinates": ["fileId:pos"],
             "alignedItems": ["<Mapped Textbook Heading Title>"],
             "integratedGaps": ["<Approved Phase 1 Missing/Upgrade Item folded into this Chapter>"],
             "sections": [
               {
                 "title": "<Section 1 / Planned Topic Cluster (2 to 5 sections per Chapter)>",
                 "items": ["<Concrete concept, vocabulary, or skill covered>"]
               },
               {
                 "title": "<Section 2 / Planned Topic Cluster>",
                 "items": ["<Concrete concept, vocabulary, or skill covered>"]
               }
             ],
             "summary": "2-4 sentences describing what to expect in this Chapter: its core concepts and the topics it will include.",
             "rationale": "1-2 sentences explaining this Chapter's structural scope and why it sits at this position in the Unit sequence.",
             "estimatedTopics": 2
           }
         ],
         "summary": [
           "Sentence 1 summarizing this Unit's Chapter progression and prerequisite logic.",
           "Sentence 2 summarizing textbook coordinate coverage and integrated syllabus gaps across its Chapters."
         ]
       }
     ]
   }
   </aura_phase2b_structure>
   <aura_action>{"intent":"conversation"}</aura_action>
   ```

---

## 3. Comprehensive File-by-File Specification for Phase 2 (`src/utils/OutlinePrompts/`)

### 3.1 `Framework/shared.ts` (Phase 2 Additions)
- **Exported Phase 2 Types & Constants:**
  - `export type Phase2StructureOptionMode = 'suggested' | 'direct' | 'subdomains_sections' | 'custom' | 'other'`
  - `export interface Phase2PromptContext { targetSnapshot?: EngineTargetSnapshot; userPrompt?: string; optionMode?: Phase2StructureOptionMode; approvedDomain?: EngineOutlinePhase1DomainReport | null; existingUnits?: EngineOutlinePhase2BReport[]; focusedUnitId?: string | null; focusedUnitTitle?: string | null; }`
  - `export interface Phase2MessageBubblePayload { phase: 2; mode: 'input_empty' | 'input_existing' | 'feedback_edit' | 'feedback_chat'; status: 'awaiting_review' | 'updated_in_place' | 'answered'; heading: string; overview: string; unitsTree?: Array<{ unitTitle: string; chapters: string[] }>; nextActionPrompt: string; }`
  - `export const PHASE2_STRUCTURAL_BOUNDARY_RULE: string` — Affirmative constraint stating that Phase 2 builds the **Unit & Chapter skeleton** (`unitTitle`, `chapters`, `coordinates`, `alignedItems`, `integratedGaps`, `sections`, `summary`, `rationale`) and leaves Phase 3 chapter contents (`description`, 4 Bloom `objectives`, `"I know..."` `prerequisites`, full `topics` array) strictly to Phase 3.
  - `export const PHASE2_CONFIRMED_UNIT_TITLE_RULE: string` — Enforces preserving the user's chosen or confirmed `unitTitle` across edits and downstream transitions without reverting to the raw Phase 1 Domain title.
  - `export function detectPhase2OptionMode(userPrompt: string): Phase2StructureOptionMode` — Deterministically classifies the user's Phase 2 option selection from `userPrompt`:
    - Matches `"use the Subdomains as Units and their Sections as Chapters"` or `/\bsubdomains?\s+(?:and\s+their\s+sections\s+)?as\s+units\b/i` $\rightarrow$ `'subdomains_sections'` (Option C).
    - Matches `"adopt the Domain as the Unit"` or `/\b1-to-1\s+as\s+(?:the\s+)?(?:unit\s*&\s*)?chapters?\b/i` $\rightarrow$ `'direct'` (Option B).
    - Matches `"suggested Unit & Chapter sequence"` or `/\bsuggested\s+unit\s*(?:&|and)\s*chapter\b/i` $\rightarrow$ `'suggested'` (Option A).
    - Matches custom user-specified Unit/Chapter lists $\rightarrow$ `'custom'` (Option D/E).
  - `export function parsePhase2MessageBubble(rawReply: string, parsedUnits?: readonly EngineOutlinePhase2BReport[]): { markdown: string | null; payload: Phase2MessageBubblePayload | null; strippedReply: string }`
  - `export function formatDeterministicPhase2Bubble(units: readonly EngineOutlinePhase2BReport[], mode?: 'input_empty' | 'input_existing' | 'feedback_edit'): string`
  - `export function buildDeterministicPhase2FromDomain(domain: EngineOutlinePhase1DomainReport, optionMode: 'direct' | 'subdomains_sections'): EngineOutlinePhase2BReport[]` — Pure deterministic fallback builder that can construct Option B (1 Unit, Subdomains $\rightarrow$ Chapters) or Option C (Multiple Units, Subdomains $\rightarrow$ Units & Sections $\rightarrow$ Chapters) directly from the approved Phase 1 Domain report if a low-parameter model fails to emit `<aura_phase2b_structure>` on a deterministic 1-to-1 option!
  - `export function mergeEditedPhase2Units(existingUnits: readonly EngineOutlinePhase2BReport[], incomingUnits: readonly EngineOutlinePhase2BReport[], focusedUnitId?: string | null): EngineOutlinePhase2BReport[]` — Preserves sibling Units when Option C produced multiple Units (`units: [Unit1, Unit2, ...]`) and the teacher edits only one Unit in place.

### 3.2 `Framework/promptCatalogue.ts` (Phase 2 Catalogue Entries)
- Registers the 4 Phase 2 prompt modules with exact metadata:
  1. `PhasesMode/Input/Empty/Phase2_Prompt`:
     - `mode: 'PhasesMode'`, `subMode: 'InputEmpty'`, `phase: 2`, `targetLevel: 'Unit'`, `mutatesReportInPlace: false`, `emitsPhase2StructureTag: true`, `requiresUploadedSyllabus: true`, `requiresApprovedTextbook: true`, `requiresExistingOutline: false`, `requiresActivePhaseReport: false` (requires approved Phase 1 Domain).
  2. `PhasesMode/Input/Existing/Phase2_Prompt`:
     - `mode: 'PhasesMode'`, `subMode: 'InputExisting'`, `phase: 2`, `targetLevel: 'Unit'`, `mutatesReportInPlace: false`, `emitsPhase2StructureTag: true`, `requiresUploadedSyllabus: true`, `requiresApprovedTextbook: true`, `requiresExistingOutline: true`, `requiresActivePhaseReport: false`.
  3. `PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt`:
     - `mode: 'PhasesMode'`, `subMode: 'FeedbackEdit'`, `phase: 2`, `targetLevel: 'Unit'`, `mutatesReportInPlace: true`, `emitsPhase2StructureTag: true`, `requiresActivePhaseReport: true`.
  4. `PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt`:
     - `mode: 'PhasesMode'`, `subMode: 'FeedbackChat'`, `phase: 2`, `targetLevel: 'Unit'`, `mutatesReportInPlace: false`, `emitsPhase2StructureTag: false`, `requiresActivePhaseReport: true`.

### 3.3 `Framework/OutlineHandler_Prompt.ts` (Phase 2 Routing & Option Disambiguation)
- **Deterministic Fast-Path (`resolveOutlinePhase2Route` — 0 LLM calls):**
  1. **Initial Phase 2 Structure Generation (`phase1Completed && !hasPhase2UnitsForActiveDomain` or user clicked Option A / B / C / D / E on the Phase 2 Options Card):**
     - Detects `optionMode = detectPhase2OptionMode(userPrompt)` (`'suggested' | 'direct' | 'subdomains_sections' | 'custom' | 'other'`).
     - Routes to `PhasesMode/Input/Existing/Phase2_Prompt` when `hasExistingOutline === true` (or `approvedDomain.isExistingUnit === true`), and to `PhasesMode/Input/Empty/Phase2_Prompt` when `hasExistingOutline === false`.
  2. **Option Switching While in Phase 2:**
     - If `hasPhase2UnitsForActiveDomain` is already true, but the user clicks a different option on the Phase 2 Options card (e.g., switching from Option A to Option B or Option C) or asks to *"switch to Option C / use Subdomains as Units"*, routes back to `Input/Empty/Phase2_Prompt` or `Input/Existing/Phase2_Prompt` with the new `optionMode`.
  3. **Active Phase 2 Feedback Routing (`hasPhase2UnitsForActiveDomain && (activePhase === 2 || activeFeedbackPhase === 2)`):**
     - **Edit Intent (`PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt`):** Triggered when `userPrompt` requests any structural modification to the Phase 2 Unit(s) or Chapter(s)—including renaming a Unit or Chapter, merging two Chapters, splitting an overloaded Chapter into two Chapters, reordering Chapters, adding/removing a Chapter, or moving a section/gap/coordinate between Chapters (`/^(?:can|could|would|should)\s+(?:you|we)\s+(?:please\s+)?(?:rename|merge|combine|split|divide|reorder|swap|move|add|insert|remove|delete|drop|change|update|keep|include)/i` or direct imperative mutation verbs).
     - **Chat / Probe Intent (`PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt`):** Triggered when `userPrompt` asks a diagnostic/explanatory question about the Phase 2 Unit/Chapter report (`/\b(?:why\s+is|why\s+did|why\s+are|how\s+many|which\s+textbook|what\s+is\s+covered|is\s+chapter\s+\d+\s+too\s+long|explain\s+the\s+order|show\s+me)\b/i`) with zero mutation verbs.

### 3.4 `PhasesMode/Input/Empty/Phase2_Prompt.ts` (Greenfield Phase 2: Domain $\rightarrow$ Units & Chapters)
- **Input State:**
  - `hasExistingOutline === false`
  - Approved Phase 1 Domain context (`focusedDomainTitle`, `focusedDomainSummary` containing `alignedScope` Subdomains with `coordinates` & `sections`, `missingScope` gaps with `sections`, and excluded `outOfScope` items)
  - Selected `optionMode`: `'suggested'` (Option A), `'direct'` (Option B), `'subdomains_sections'` (Option C), or `'custom'` / `'other'` (Options D/E)
- **Model Execution Task (6-Step Procedural Sequence Grounded in Reigeluth Elaboration Theory, van Merriënboer 4C/ID Task Classes, Posner Vertical Sequencing, & Squires Scope Conservation):**
  1. **Filter & Conserve Approved Phase 1 Scope:**
     - Collect every Subdomain in `alignedScope` and every gap Subdomain in `missingScope` from the approved Phase 1 Domain.
     - Exclude all items listed under `outOfScope` (`action: "skip"`) unless the user's prompt explicitly asks to include one.
  2. **Execute Option-Specific Unit & Chapter Partitioning (`optionMode`):**
     - **If `optionMode === 'suggested'` (Option A — Pedagogically Optimized Sequence):**
       • Create **1 cohesive Unit** (`unitId: "unit-1"`, `unitTitle`: clearest curriculum Unit title derived from the Domain).
       • Organize the approved Subdomains (`alignedScope` + `missingScope`) into an ordered sequence of **Chapters** (`id: "chapter-1"`, `"chapter-2"`, …) using Reigeluth's *Epitome-to-Elaboration* and van Merriënboer's *Simple-to-Complex Task Class* principles:
         - Place foundational/prerequisite concepts in Chapter 1 (*Epitome*).
         - **Cognitive Load Balancing Check:** If any Phase 1 Subdomain is overloaded ($\ge 6$ sections or spanning multiple distinct syllabus strands), split it into 2 consecutive Chapters. Conversely, if two Phase 1 Subdomains (or a small `missingScope` gap and an `alignedScope` Subdomain) cover closely coupled aspects of the same concept, fold the gap into the Chapter's `integratedGaps` and `sections` rather than creating a tiny 1-topic orphan Chapter.
     - **If `optionMode === 'direct'` (Option B — 1-to-1 Domain $\rightarrow$ Unit & Subdomains $\rightarrow$ Chapters):**
       • Keep the approved Phase 1 Domain title verbatim as the single **Unit** (`unitTitle = domainTitle`).
       • Map each approved Phase 1 Subdomain (`alignedScope` + `missingScope`) **1-to-1** as a **Chapter** (`chapters`), preserving its exact `sections`, `coordinates`, `alignedItems`, and `integratedGaps`.
     - **If `optionMode === 'subdomains_sections'` (Option C — Multi-Unit: Subdomains $\rightarrow$ Units & Sections $\rightarrow$ Chapters):**
       • Emit **multiple Unit objects** inside `"units": [ <Unit 1>, <Unit 2>, ... ]`—one separate **Unit** (`unitId: "unit-1"`, `"unit-2"`, …) for each approved Phase 1 Subdomain!
       • Inside each Unit, map the **Sections** (`sections` / mapped textbook headings) of that Subdomain as the ordered **Chapters** (`chapter-1`, `chapter-2`, …) of that Unit, distributing the Subdomain's `coordinates`, `alignedItems`, and `integratedGaps` across its Chapters and breaking each Chapter down into 2–5 sub-sections (`sections`) for Phase 3.
     - **If `optionMode === 'custom'` or `'other'` (Options D / E — Teacher-Specified Structure):**
       • Adopt the teacher's exact requested Unit title(s) and Chapter titles/order verbatim, and map all approved Phase 1 `coordinates`, `alignedItems`, `integratedGaps`, and `sections` into the matching user-defined Chapters.
  3. **Populate Evidence-First Chapter Fields (`coordinates` $\rightarrow$ `alignedItems` $\rightarrow$ `integratedGaps` $\rightarrow$ `sections`):**
     - `coordinates`: Verbatim `"fileId:position"` strings copied from the Phase 1 Subdomain / Textbook `heading_index` (empty array `[]` only if a Chapter is 100% synthesized from a syllabus gap).
     - `alignedItems`: Exact titles of the Textbook headings mapped into this Chapter.
     - `integratedGaps`: Exact titles + action notes of any Phase 1 `missingScope` items folded into this Chapter.
     - `sections`: **2 to 5 provisional Sections** (`[{ "title": "<Section / Planned Topic Cluster>", "items": ["<Enabling concept/skill>"] }]`) outlining what the Chapter covers in teaching order (sizing the Chapter cleanly for Phase 3's 2–5 Topic rule).
  4. **Author Grounded Chapter `summary`, `rationale`, & `estimatedTopics`:**
     - `summary`: 2–4 plain-prose sentences for the reviewer describing the core concepts and topics to expect in this Chapter.
     - `rationale`: 1–2 sentences explaining why this Chapter holds this scope and why it is sequenced at this position in the Unit (citing prerequisite links).
     - `estimatedTopics`: Integer (`2` to `5`) matching `sections.length` (clamped to `2..5`).
  5. **Author Unit-Level `summary` (After `chapters`):**
     - 2 concise bullets summarizing the Unit's Chapter progression and how textbook coordinates and syllabus gaps are distributed across the Chapters.
  6. **Single-Turn Dual-Envelope Output:**
     - Emit `<aura_message_bubble>` + `<aura_phase2b_structure>` + `<aura_action>{"intent":"conversation"}</aura_action>`.

### 3.5 `PhasesMode/Input/Existing/Phase2_Prompt.ts` (Existing-Outline Phase 2: Tri-Source Structural Reconciliation)
- **Input State:**
  - `hasExistingOutline === true` (`Aura_Source.final_structure` digest in `target.currentSummary`)
  - Approved Phase 1 Existing-Unit/Domain Audit Report (`alignedScope` with `auditDetails`, `missingScope` with `upgrade` / `add_from_textbook` / `synthesize`, `outOfScope` with `drift` / `skip`)
  - Selected `optionMode`: `'suggested'` (Option A), `'direct'` (Option B), `'subdomains_sections'` (Option C), or `'custom'` / `'other'` (Options D/E)
- **Model Execution Task (6-Step Procedural Sequence with Permanent ID & Saved-Chapter Probe Lock):**
  1. **Preserve Permanent Unit & Chapter Identity (`unitId`, `existingChapterId`, `existingChapterTitle`):**
     - Copy the existing Unit's `unitId` verbatim (`isExistingUnit: true`).
     - Whenever a Phase 2 Chapter corresponds to or upgrades an existing saved chapter from `Aura_Source.final_structure`, copy its exact stored `existingChapterId` (from `[id: ...]` in `target.currentSummary`) and set `existingChapterTitle` to its exact summary label (e.g., `Ch 1.2 "Wave Properties"`).
     - **Why this is critical:** `phase2BReview` in `outlinePhaseReview.ts` uses `existingChapterId` and `existingChapterTitle` to look up the saved chapter in `Aura_Source.final_structure` and display its saved description, objectives, prerequisites, topics, headers, and segments on the right-hand Review canvas!
  2. **Reconcile Approved Scope & Upgrades into Chapters (`optionMode`):**
     - Keep all `alignedScope` chapters (`action: "aligned"`) and `missingScope` upgrade chapters (`action: "upgrade"`), recording the specific upgrade needs (e.g., `"Upgrade objectives to 4/4 progressive Bloom rungs"`, `"Add 3 I know... prerequisites"`) inside that Chapter's `integratedGaps` array.
     - For `missingScope` additions (`action: "add_from_textbook"` or `"synthesize"`):
       • Under **Option A (`suggested`)**: Either fold the gap into an existing Chapter's `integratedGaps` and `sections` (if it is a subtopic of that existing Chapter) or insert a new Chapter (`existingChapterId` omitted) at the proper Posner/Gagné prerequisite position in the Unit sequence.
       • Under **Option B (`direct`)**: Map each Phase 1 Subdomain (`alignedScope` + `missingScope`) 1-to-1 as a Chapter.
       • Under **Option C (`subdomains_sections`)**: Emit one Unit per Phase 1 Subdomain and map its `sections` as Chapters, preserving `existingChapterId` on Chapters that map back to saved outline chapters.
       • Under **Option D / E (`custom` / `other`)**: Follow the teacher's custom Unit/Chapter structure while preserving `existingChapterId` and `coordinates` wherever an existing chapter's material is used.
     - Exclude `outOfScope` items (`action: "skip"` textbook fluff and `action: "drift"` unaligned outline chapters) unless the teacher explicitly requested keeping a drift chapter.
  3. **Shared Saved-Chapter Division Check:**
     - If an overloaded existing chapter is split across two Phase 2 Chapters (both referencing the same `existingChapterId`), partition its `coordinates`, `alignedItems`, and `sections` cleanly (disjointly) between the two Chapters so `phase2BReview`'s `mappedBy` probe shows an exact, non-overlapping division of headers!
  4. **Populate Evidence-First Chapter Fields (`coordinates` $\rightarrow$ `alignedItems` $\rightarrow$ `integratedGaps` $\rightarrow$ `sections` $\rightarrow$ `summary` $\rightarrow$ `rationale` $\rightarrow$ `estimatedTopics`):**
     - Ensure every Chapter has 2–5 `sections` (`[{ "title", "items" }]`), verbatim textbook `coordinates`, `alignedItems`, `integratedGaps`, a 2–4 sentence `summary`, and a 1–2 sentence `rationale`.
  5. **Author Unit-Level `summary` (After `chapters`):**
     - Summarize how existing saved chapters are preserved/upgraded, where new syllabus gaps are integrated, and which coordinates are mapped.
  6. **Single-Turn Dual-Envelope Output:**
     - Emit `<aura_message_bubble>` (`mode: "input_existing"`, `status: "awaiting_review"`) + `<aura_phase2b_structure>` + `<aura_action>{"intent":"conversation"}</aura_action>`.

### 3.6 `PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt.ts` (In-Place Phase 2 Structure Editor)
- **Input State:**
  - Active Phase 2 Unit Report(s) JSON (`existingUnits: EngineOutlinePhase2BReport[]`, plus `focusedUnitId` / `focusedUnitTitle`)
  - Approved Phase 1 Domain context + Textbook `heading_index` (`[id: fileId:position]`)
  - Teacher's edit instruction in `userPrompt`
- **7 Canonical In-Place Phase 2 Edit Operations Supported:**
  1. **Unit Rename (`unitTitle` Update with `unitId` Lock):**
     - Updates `unitTitle` to the teacher's chosen title while **strictly preserving `unitId` and `domainId` verbatim** so the database workflow row updates in place and `CONFIRMED_UNIT_TITLE_RULE` carries the new `unitTitle` into Phases 3–6.
  2. **Chapter Rename:**
     - Updates `chapter` title on the target Chapter while preserving its `id`, `existingChapterId`, `coordinates`, `alignedItems`, `integratedGaps`, and `sections`.
  3. **Merge Two or More Chapters:**
     - Combines Chapters $i$ and $j$ into a single consolidated Chapter, taking the union of their `coordinates`, `alignedItems`, and `integratedGaps`, consolidating their `sections` into 2–5 logical sections, and updating `summary` and `rationale`.
  4. **Split an Overloaded Chapter into Two Sequential Chapters:**
     - Divides a Chapter into Chapter $k_1$ (foundational concepts/sections) and Chapter $k_2$ (advanced/applied concepts/sections), partitioning its `coordinates`, `alignedItems`, `integratedGaps`, and `sections` cleanly between the two Chapters so neither has empty `sections`.
  5. **Reorder Chapters:**
     - Updates the sequence of `chapters` in the Unit and updates each moved Chapter's `rationale` to reflect its new position in the prerequisite sequence.
  6. **Add or Remove a Chapter / Move Sections or Gaps Between Chapters:**
     - Moves specific `sections`, `coordinates`, or `integratedGaps` from one Chapter to another, or adds a requested Chapter mapped to valid textbook `coordinates` / syllabus gaps.
  7. **Multi-Unit Edit (when Option C produced multiple Units):**
     - Edits the targeted Unit(s) inside `"units": [ ... ]` while preserving untouched sibling Units verbatim (and `mergeEditedPhase2Units` in TypeScript guarantees no sibling Unit is ever dropped even if a small model only emits the 1 edited Unit).
- **Model Execution Sequence:**
  1. Start from the exact `existingUnits` JSON provided in context.
  2. Apply only the teacher's requested modification(s) while keeping all untouched Units, Chapters, `unitId`s, `domainId`s, `existingChapterId`s, and `coordinates` verbatim.
  3. Update the Unit-level `summary` to reflect the revised Chapter count and sequence.
  4. Emit `<aura_message_bubble>` (`mode: "feedback_edit"`, `status: "updated_in_place"`, with the updated `unitsTree`) + `<aura_phase2b_structure>` + `<aura_action>{"intent":"conversation"}</aura_action>`.

### 3.7 `PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt.ts` (Read-Only Phase 2 Structure Prober)
- **Input State:**
  - Active Phase 2 Unit Report(s) JSON (`existingUnits: EngineOutlinePhase2BReport[]`) + Approved Phase 1 Domain context + Textbook `heading_index`
  - Teacher's question in `userPrompt` (e.g., *"Why did you split Subdomain 2 into two chapters?"*, *"How much textbook material is in Chapter 1.2?"*, *"Where is the missing syllabus gap on pronunciation placed?"*, *"Is Chapter 3 overloaded?"*).
- **4 Diagnostic Probe Categories Handled:**
  1. **Sequencing & Rationale Probe:** Explains the vertical prerequisite logic (Posner / Gagné / Reigeluth Elaboration Theory) behind the proposed Chapter order.
  2. **Chapter Volume & Cognitive Load Probe:** Summarizes the textbook `coordinates`, `alignedItems`, and `sections` mapped to each Chapter and advises whether a Chapter should be split or merged before advancing to Phase 3.
  3. **Gap Integration Traceability Probe:** Pinpoints exactly which Chapter(s) hold each Phase 1 `missingScope` item (`integratedGaps`) and how those gaps fit with the aligned textbook sections.
  4. **Existing-Chapter Mapping Probe (`Existing` Mode):** Explains how saved chapters from `Aura_Source.final_structure` (`existingChapterId` / `existingChapterTitle`) map to the proposed Phase 2 Chapters.
- **Read-Only Output Contract:**
  - Emit `<aura_message_bubble>` (`mode: "feedback_chat"`, `status: "answered"`) + `<aura_action>{"intent":"conversation"}</aura_action>` only.
  - **Never** emit `<aura_phase2b_structure>` so the active Phase 2 Unit Report Card(s) remain untouched.

---

## 4. Validation, Parser Hardening & Fallback Strategy for Low-Parameter Models

1. **Dual-Envelope & Indented Hierarchy Guarantees (`src/utils/engineRequestHandler.ts`):**
   - **Primary Path:** `parsePhase2MessageBubble(rawReply, phase2Units)` extracts `<aura_message_bubble>`, validates `heading`, `overview`, `unitsTree`, and `nextActionPrompt`, and renders a clean Markdown summary where every Unit is a top-level bullet (`- **Unit 1: <Title>**`) and its Chapters are indented sub-bullets (`  - Chapter 1.1: <Title>`).
   - **Fallback 1 (Missing `<aura_message_bubble>`):** If a small model omits `<aura_message_bubble>` and writes freeform prose above `<aura_phase2b_structure>`, `formatPhase2IndentedChatText` converts any inline parenthetical chapter lists into indented sub-bullets, or `formatDeterministicPhase2Bubble(phase2Units)` synthesizes the complete bubble deterministically from the parsed `phase2Units` array if the prose is empty.
   - **Fallback 2 (Code-Fenced JSON or Missing Closing Tag):** `parseOutlinePhase2Units` and `stripAuraActionBlock` strip ` ```json ` fences both outside and inside `<aura_phase2b_structure>`, and also recognize bare fenced `{"units": [...]}` / `{"unitTitle": "...", "chapters": [...]}` payloads when Phase 2 is active so raw JSON never leaks into the chat bubble.
   - **Fallback 3 (Deterministic Option B / Option C Recovery):** If the user clicked **Option B (`direct`)** or **Option C (`subdomains_sections`)** and a low-parameter model fails to emit valid JSON or drops chapters, `buildDeterministicPhase2FromDomain(approvedDomain, optionMode)` deterministically constructs the exact 1-to-1 Unit & Chapter structure from the approved Phase 1 Domain report so Options B and C succeed 100% of the time!
   - **Fallback 4 (Multi-Unit Partial Edit Merge):** When Option C generated $M$ sibling Units (`phase2Units.length > 1`) and a teacher edits one Unit in Feedback Edit mode, `mergeEditedPhase2Units(existingUnits, incomingUnits, focusedUnitId)` merges the updated Unit into the existing $M$-Unit list by `unitId` or normalized `unitTitle` so the other $M - 1$ Unit Report Cards are never lost.
   - **Fallback 5 (Chapter `sections` & `estimatedTopics` Normalization):** If a small model omits `estimatedTopics` on a Chapter, the parser derives `estimatedTopics = Math.min(5, Math.max(2, chapter.sections?.length || 2))` so Phase 3 always receives a valid 2–5 topic estimate.

---

## 5. Sequential Execution Roadmap (For Phase 2 Implementation)

1. **Step 1 — Extend `src/utils/OutlinePrompts/Framework/shared.ts` with Phase 2 Primitives:**
   - Add `PHASE2_STRUCTURAL_BOUNDARY_RULE`, `PHASE2_CONFIRMED_UNIT_TITLE_RULE`, `detectPhase2OptionMode`, `parsePhase2MessageBubble`, `formatDeterministicPhase2Bubble`, `buildDeterministicPhase2FromDomain`, and `mergeEditedPhase2Units`.
2. **Step 2 — Register Phase 2 Entries in `src/utils/OutlinePrompts/Framework/promptCatalogue.ts`:**
   - Add complete catalogue descriptors for `PhasesMode/Input/Empty/Phase2_Prompt`, `PhasesMode/Input/Existing/Phase2_Prompt`, `PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt`, and `PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt`.
3. **Step 3 — Add Phase 2 Routing to `src/utils/OutlinePrompts/Framework/OutlineHandler_Prompt.ts`:**
   - Implement `resolveOutlinePhase2Route` (handling Options A, B, C, D, E, option switching, polite modal edit requests, and read-only diagnostic chats) and wire Phase 2 into `buildOutlineHandlerPrompt`.
4. **Step 4 — Populate `src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase2_Prompt.ts`:**
   - Author the 7-block Greenfield Phase 2 prompt supporting Options A (`suggested`), B (`direct`), C (`subdomains_sections` multi-unit), and D/E (`custom`/`other`) with Evidence-First `(R, A)` key ordering and dual-output exemplar.
5. **Step 5 — Populate `src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase2_Prompt.ts`:**
   - Author the 7-block Existing-Outline Phase 2 prompt with `unitId`, `existingChapterId`, and `existingChapterTitle` preservation locks, shared-chapter header partitioning rules, and Evidence-First `(R, A)` key ordering.
6. **Step 6 — Populate `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt.ts`:**
   - Author the 7-block In-Place Phase 2 Unit & Chapter editor prompt supporting the 7 canonical structural edit operations while preserving `unitId` and sibling Units.
7. **Step 7 — Populate `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt.ts`:**
   - Author the 7-block Read-Only Phase 2 Course Structure prober prompt.
8. **Step 8 — Wire Phase 2 Routing & Parser Support (`outlinePrompt.ts` & `engineRequestHandler.ts`) + Unit Tests:**
   - Connect Phase 2 in `outlinePrompt.ts` and `engineRequestHandler.ts` to the new Phase 2 modules and verify with unit tests in `tests/engineContextLookup.test.mjs` and `tests/outlineReportSummary.test.mjs`.
