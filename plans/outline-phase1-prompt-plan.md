# Master Implementation Plan: Outline Phase 1 Prompt Architecture (`src/utils/OutlinePrompts/`)

## 1. Audit of Discovered Repository Files & Resources

### 1.1 Existing Outline Prompt & Orchestration Files
| File Path | Current Role | Key Findings for Phase 1 Refactor |
| :--- | :--- | :--- |
| `src/utils/stageAnalysisPrompts/outlinePrompt.ts` | Monolithic 730-line prompt builder for Outline Phases 1–6 | Mixes Phase 1 input gates, `Empty` vs. `Existing` ternaries, and Phases 2–6 rules into a single prompt. Appends Phase 3 Bloom objective rules and Phase 6 proposal rules even during Phase 1, increasing token usage and confusing small models. |
| `src/utils/stageAnalysisPrompts/index.ts` | Stage analysis wrapper (`getStageAnalysisPrompt`) | Wraps stage instructions with `<aura_action>` and `<aura_lookup>` rules. |
| `src/utils/stageGenerationPrompts/outlineGenerationPrompt.ts` | Step 2 JSON generation contract (`engine-generate`) | Defines canonical `Aura_Source.final_structure` schema rules for Phase 6 / Surgical commits. |
| `src/utils/engineRequestHandler.ts` | Parser & state machine (`parseOutlinePhase1Domains`, `parseAnalyzedChatReply`, `stripAuraActionBlock`) | Extracts `<aura_phase1_domains>` (and fenced `{ "domains": [...] }` blocks), normalizes `alignedScope`, `missingScope`, `outOfScope`, `stats`, `summary`, and `warnings`, and strips raw tags from visible chat text. |
| `src/app/components/engine/outlinePhaseReview.ts` | Review Mode adapter (`phase1DomainReview`) | Maps `EngineOutlinePhase1DomainReport` into the right-hand Review canvas (`missingScope` → `outOfScope` → `alignedScope`, `auditDetails`, and `coordinates` source probes). |
| `src/app/components/engine/OutlineDomainReportView.tsx` | Interactive Phase 1–5 Report View | Renders per-Domain cards, scope actions (`aligned`, `upgrade`, `add_from_textbook`, `synthesize`, `drift`, `skip`), and Approve / Reject actions. |
| `supabase/sql/AuraForge_Phases_SQL/01..03_*.sql` | Consolidated 2-table schema (`AuraForge_PhaseWorkflows`, `AuraForge_PhaseReports`) & RPCs | Stores 1 workflow row per Domain (`stage = 'Outline'`, `scope_key = domain_key`) and supports in-place report edits (`auraforge_phase_report_upsert` with `p_edit_in_place = true`) and approvals (`auraforge_phase_report_decide`). |

### 1.2 Target Phase 1 Files in `src/utils/OutlinePrompts/`
1. `src/utils/OutlinePrompts/Framework/shared.ts` — Shared Phase 1 constants, input-gate builders (Syllabus missing gate, Marked vs. Source textbook permission gate, No textbook gate), dual-output envelope instructions, and positive-constraint formatting rules.
2. `src/utils/OutlinePrompts/Framework/promptCatalogue.ts` — Typed metadata registry indexing all Outline prompt files (`id`, `mode`, `subMode`, `phase`, `targetLevel`, `description`, `whenToUse`, `requiredContext`).
3. `src/utils/OutlinePrompts/Framework/OutlineHandler_Prompt.ts` — Overarching intent router (`resolveOutlinePromptRoute` deterministic fast-path for UI actions + `buildOutlineHandlerPrompt` LLM classifier for freeform user messages).
4. `src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase1_Prompt.ts` — Greenfield Phase 1 prompt (Uploaded Official Syllabus + Marked/Approved Source Textbook → Core Curriculum Domains, Subdomains & Sections).
5. `src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase1_Prompt.ts` — Existing-Outline Phase 1 prompt (Tri-Source Reconciliation & Audit across Uploaded Syllabus, Textbook, and `Aura_Source.final_structure` → Existing Unit Domains + New Syllabus Domains, with `auditDetails` and ID/coordinate preservation).
6. `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt.ts` — In-place Phase 1 Domain report editor (applies teacher feedback to the active Phase 1 Domain report—moving items between `alignedScope`, `missingScope`, and `outOfScope`, renaming domains/subdomains, or updating summaries/sections—without minting duplicate Domain cards).
7. `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt.ts` — Read-only Phase 1 Domain report prober (answers teacher questions about why specific syllabus topics or textbook headings were classified as aligned, missing, or out-of-scope without mutating the report).

### 1.3 Audit of `Prompt_Implementation/` Curriculum Research & `docs/PROMPT_ARCHITECTURE_SPEC.md`

| Resource File | Core Frameworks Extracted | Direct Application to Outline Phase 1 Prompts |
| :--- | :--- | :--- |
| `Prompt_Implementation/ilide.info-george-j-posner-analyzing-the-curriculum-mcgraw-hill-higher-education-2004-pr_a44767407bff1f770e83704f88b4098a.md` (**George J. Posner, 2004 — *Analyzing the Curriculum*, 3rd Ed.**) | 1. **Five Concurrent Curricula (Ch. 1, Table 1.2):** Distinguishes the *Official/Written Curriculum* (Syllabus/Standards) from the *Operational/Taught Curriculum* (Textbook/Enacted Outline) and the *Null Curriculum* (omitted topics).<br>2. **Content Structures (Ch. 6, Fig. 6.2):** *Discrete/Flat*, *Linear*, *Hierarchical* (Gagné's prerequisite pyramids), and *Spiral* (Bruner's recurring themes across developmental levels).<br>3. **Horizontal vs. Vertical Organization & Organizational Principles (Ch. 6):** *World-related* (chronological/spatial/empirical), *Concept-related* (superordinate class membership, logical prerequisites), *Inquiry-related*, and *Learner-related* (familiar-to-unfamiliar / expanding environments, prior-knowledge prerequisites, misconception-driven conceptual change). | • **Domain Clustering & Sequencing (`Empty` & `Existing`):** Instructs the model to group Syllabus topics horizontally into coherent macro **Domains** using Posner's *Concept-related* (superordinate themes), *World-related* (chronological/empirical), or *Learner-related* (expanding environment: self → family → community → world) principles, and order Domains/Subdomains vertically so logical prerequisites precede dependent concepts.<br>• **Surfacing the Null Curriculum:** Explicitly captures Syllabus-mandated topics omitted by the textbook/outline inside `missingScope`. |
| `Prompt_Implementation/ilide.info-curriculum-alignment-david-a-squires-pr_61fdaf3a86cd21b047ff57bdc8d047f8.md` (**David A. Squires, 2009 — *Curriculum Alignment***) | 1. **The Alignment Matrix (Ch. 1, Fig. 1.2) & Empirical Textbook Research (Ch. 3 — Freeman et al., 1983; Howson/TIMSS, 1995; Schmidt et al., 2001):** Textbooks are *"resources, not courses"*—they typically contain 300+ topics ("mile-wide, inch-deep") while matching only 30–50% of official standards.<br>2. **Webb's 4 Alignment Criteria (Ch. 4 — Webb, 1997, 2006):** *Categorical Concurrence* (topic match), *Depth-of-Knowledge (DOK) Consistency* (cognitive complexity match), *Range-of-Knowledge Correspondence* (sub-benchmark coverage), and *Balance of Representation* (preventing over/under-emphasis).<br>3. **AAAS Project 2061 Strand Maps & Unburdening the Curriculum (Ch. 6, #6-1 to #6-9):** Clarify benchmarks, unburden the curriculum, cut extraneous textbook topics, trim excess technical vocabulary, and reduce wasteful repetition.<br>4. **The Balanced Curriculum Nesting (Ch. 8–9):** Macro Units/Domains → Significant Tasks/Subdomains → Sections, focusing 60–70% of core instructional time on standards-aligned tasks. | • **Syllabus-First Authority Rule:** Prohibits copying the textbook's table of contents blindly; the **Uploaded Official Syllabus** defines the Domains, while the Textbook (`[id: fileId:position]`) serves strictly as a coordinate-indexed content repository.<br>• **4-Part Alignment Audit per Domain:** Operationalizes Webb's 4 criteria directly into Phase 1's 3 buckets:<br>  1. `alignedScope` (*Categorical Concurrence* + *Range Correspondence* met in Textbook `[id: fileId:pos]`).<br>  2. `missingScope` (*Omissions* → `add_from_textbook` or `synthesize`; *DOK / Cognitive Depth Deficits* in Existing Outline → `upgrade`).<br>  3. `outOfScope` (*AAAS Unburdening*: extraneous textbook fluff → `skip`; unaligned existing outline topics → `drift`). |
| `Prompt_Implementation/pdf-blooms-taxonomy_compress.md` (**Anderson & Krathwohl, 2001 — *Bloom's Revised Two-Dimensional Taxonomy***) | 1. **2D Taxonomy Table:** Knowledge Dimension (*A. Factual*, *B. Conceptual*, *C. Procedural*, *D. Metacognitive*) × Cognitive Process Dimension (*1. Remember* → *6. Create*).<br>2. **Retention vs. Transfer:** Distinguishes rote recall (`1. Remember`) from meaningful transfer (`2. Understand` → `6. Create`). | • **Existing-Outline Pedagogical Audit (`Existing/Phase1_Prompt.ts`):** Audits whether existing chapters have a valid conceptual `description`, a 4-rung progressive Bloom ladder (`objectivesStatus`: Remember → Understand → Apply/Analyze → Evaluate), and 3–5 `"I know..."` foundational `prerequisites` (`prerequisitesStatus`), flagging shallow recall-only chapters as `action: "upgrade"`. |
| `Prompt_Implementation/Reigeluth et al.md` (**Reigeluth, Beatty, & Myers, 2017 — *Instructional-Design Theories & Models, Vol. III & IV*; Voorhees & Bedard-Voorhees Ch. 2; Francom Ch. 3**) | 1. **Macro-Meso-Micro Scope Continuum (Vol. III Ch. 1, van Merriënboer):** Distinguishes *Macro* curriculum/course-level organization (Domains), *Meso* unit/task-cluster organization (Subdomains), and *Micro* lesson/segment-level instruction (Sections & items).<br>2. **Competency Hierarchy (Vol. IV Ch. 2, Fig. 2.1):** Foundational Knowledge & Skills → Sub-Competencies → Macro Competencies → Authentic Demonstrations.<br>3. **Attainment-Based & Task-Centered Progression (Merrill's First Principles):** Learners must master foundational component skills before advancing to complex whole-task integration. | • **Strict 3-Tier Information Hierarchy in Phase 1:** Defines **Domain** (Macro competency/theme) → **Subdomain** (Meso conceptual cluster / task class in `alignedScope` & `missingScope`) → **Section** (Micro knowledge components in `sections: [{ title, items }]`).<br>• **Prerequisite-First Sequencing:** Enforces that foundational component skills precede integrated application subdomains. |
| `docs/PROMPT_ARCHITECTURE_SPEC.md` | **7-Layer Trust & Assembly Contract:** Separates trusted system policy and output schema contracts from untrusted reference data (Syllabus, Textbook, Existing Outline JSON). | • Enforces strict XML/JSON boundary delimiters, deterministic single-responsibility prompt assembly, and local post-parse validation. |

### 1.4 Synthesis of Online Curriculum Alignment & Small-LLM Prompt Engineering Research

To ensure Phase 1 prompts operate with maximum pedagogical rigor and near-100% structural reliability on smaller models (`gpt-4.1-mini` and 7B–9B SLMs), the plan incorporates two additional bodies of research gathered from curriculum alignment literature and 2025–2026 structured-output LLM studies:

#### A. Curriculum Alignment, Standards Unpacking & Macro-Sequencing Frameworks
| Framework & Source | Core Methodological Mechanics | Concrete Integration into Phase 1 Outline Prompts |
| :--- | :--- | :--- |
| **Wiggins & McTighe's *Understanding by Design (UbD)* Stage 1: Unpacking Standards & 3-Tier Content Priority Filter** (Wiggins & McTighe, 2005, 2011; McTighe, *Demystifying Transfer Goals*, 2022) | 1. **Noun–Verb–Context Unpacking Protocol:** Standards frequently bundle multiple expectations into dense sentences. Unpacking separates:<br>   • *Recurrent Nouns / Noun Phrases* → **Big Ideas & Core Concepts** ("Conceptual Velcro" that connects discrete facts).<br>   • *Action Verbs & Qualifiers* → **Cognitive Demand & Transfer Goals** (Acquisition vs. Meaning-Making vs. Autonomous Transfer).<br>2. **3-Tier Content Prioritization:**<br>   • *Tier 3 (Enduring Understandings & Core Tasks)* → Macro Domains & primary Subdomains.<br>   • *Tier 2 (Important to Know and Do — Enabling Knowledge & Skills)* → Subdomain `sections` & `items`.<br>   • *Tier 1 (Worth Being Familiar With / Tangential Trivia)* → Textbook sidebars/excursions excluded from core standards. | • **Step 1 of `Empty` & `Existing` Phase 1 Prompts:** Instructs the model to unpack every Syllabus benchmark by extracting **recurrent nouns** (to name Subdomains and `sections.items`) and **action verbs** (to judge required cognitive depth).<br>• **Partial-Benchmark Splitting Rule:** When a single Syllabus standard contains two distinct sub-requirements (one covered by the Textbook, one omitted), the model splits them into separate Subdomain entries (`alignedScope` for the covered part, `missingScope` for the omitted part) rather than hiding the gap inside an `"aligned"` card. |
| **Norman Webb's *WebbAlign (WAT)* 4 Operational Thresholds** (Webb, 1997, 2002, 2007) | 1. **Categorical Concurrence:** Same content category appears in both Syllabus and Textbook/Outline.<br>2. **Depth-of-Knowledge (DOK) Consistency ($\ge 50\%$ Rule):** At least **50% of objectives** in the enacted outline must be at or above the cognitive complexity level (DOK 1 Recall, DOK 2 Skill/Concept, DOK 3 Strategic Thinking, DOK 4 Extended Thinking) demanded by the Syllabus.<br>3. **Range-of-Knowledge Correspondence ($\ge 50\%$ Sub-Benchmark Rule):** Breadth of subtopics covered must span the sub-benchmarks of the standard; partial coverage must be explicitly partitioned.<br>4. **Balance of Representation (Index $\ge 0.70$):** Instructional emphasis across subtopics must be proportional rather than heavily skewed toward one easy subtopic. | • **Mechanical Classification Rules in `Existing/Phase1_Prompt.ts`:** An existing chapter is classified as `action: "aligned"` **only** when it meets Categorical Concurrence, Range Correspondence, **and** DOK Consistency (4/4 progressive Bloom objectives spanning Remember → Understand → Apply/Analyze → Evaluate, plus 3–5 `"I know..."` prerequisites). If `< 50%` of its objectives reach higher-order transfer or any metadata field is shallow/missing, it is deterministically routed to `missingScope` with `action: "upgrade"`.<br>• **Balance Warnings:** Disproportionate textbook coverage (e.g., 10 textbook headings on one minor subtopic and 0 on a major syllabus strand) triggers an explicit `warnings` entry on that Domain. |
| **Andrew Porter's *Survey of Enacted Curriculum (SEC)* 2D Matrix & Fenwick English's *Curriculum Audit*** (Porter, 2002; Porter & Smithson, 2001; English, 2000) | 1. **2D Content $\times$ Cognitive Demand Intersection:** Maps every curriculum element at the intersection of *(a) Specific Content Topic* and *(b) Cognitive Expectation* (Memorize, Perform Procedures, Demonstrate Understanding, Conjecture/Analyze, Solve Non-Routine Problems).<br>2. **Porter Alignment Index ($1 - \frac{\sum |y - x|}{2}$):** Penalizes both **Under-Alignment / Omission** ($x > y$: in Syllabus but missing from Outline/Textbook) and **Over-Emphasis / Curriculum Drift** ($y > x$: in Outline/Textbook but absent from Syllabus). | • **Tri-Source Reconciliation Matrix:** Maps `(Syllabus × Textbook × Existing Outline)` across both Topic and Cognitive Demand:<br>  • $x > 0, y_{\text{textbook}} > 0, y_{\text{outline}} > 0$ (full depth) $\rightarrow$ `alignedScope` (`"aligned"`).<br>  • $x > 0, y_{\text{textbook}} > 0, y_{\text{outline}} = 0 \rightarrow$ `missingScope` (`"add_from_textbook"`).<br>  • $x > 0, y_{\text{textbook}} = 0, y_{\text{outline}} = 0 \rightarrow$ `missingScope` (`"synthesize"`).<br>  • $x = 0, y_{\text{outline}} > 0 \rightarrow$ `outOfScope` (`"drift"` — Fenwick English curriculum drift).<br>  • $x = 0, y_{\text{textbook}} > 0 \rightarrow$ `outOfScope` (`"skip"` — AAAS unburdening). |
| **Charles Reigeluth's *Elaboration Theory* & David Ausubel's *Progressive Differentiation & Integrative Reconciliation*** (Reigeluth & Darwazeh, 1982; Reigeluth, 1992, 1999; Ausubel, 1968) | 1. **The Epitome & Zoom-Lens Analogy ($6 \pm 3$ Macro Clusters):** Courses should be organized into **3–8 macro clusters** along a primary orientation: *Conceptual* (superordinate-to-subordinate classes), *Procedural / Simplifying Conditions Method* (simplest whole-task epitome to complex conditions), or *Theoretical* (fundamental cause-effect principles to complex systems).<br>2. **Progressive Differentiation:** Within each Domain, introduce broad, inclusive Subdomains first, then differentiate into granular `sections` and `items`.<br>3. **Integrative Reconciliation:** Explicitly cross-reference how concepts in later Domains/Subdomains build upon or contrast with earlier ones. | • **Domain Count & Granularity Guardrail (`Empty/Phase1_Prompt.ts`):** Bounds greenfield extraction to **3–8 Core Domains** (preventing 1-domain monoliths or 20-domain atomization).<br>• **Within-Domain Progressive Differentiation:** Orders `alignedScope` and `missingScope` Subdomains from foundational/inclusive to specialized/complex, and requires `warnings` / `summary` to note cross-domain prerequisite links (*Integrative Reconciliation*). |

#### B. 2025–2026 Small-Language-Model (SLM) Structured Output Engineering Principles
| Empirical Finding & Study | Failure Mode in Small / Quantized Models (`gpt-4.1-mini`, 7B–9B SLMs) | Architectural Mitigation in Aura Phase 1 Prompts |
| :--- | :--- | :--- |
| **1. Evidence-First (`(R, A)`) vs. Answer-First (`(A, R)`) JSON Key Ordering** (*"How Structured Output Affects LLMs Performance"*, arXiv:2610.12056, 2026; *"The Constraint Tax"*, Ray, arXiv:2605.26128, 2026) | When a JSON schema places classification or count keys (`action`, `stats`) **before** reasoning and evidence keys (`coordinates`, `summary`, `sections`, `auditDetails`, `reason`), autoregressive models suffer from:<br>• **Post-hoc Rationalization:** Committing to the `action` token first causes a 4$\times$ compression of reasoning/summary fields into shallow post-hoc justifications.<br>• **Premature Count Commitment:** Emitting `stats` at the top of a Domain object before generating `alignedScope`, `missingScope`, and `outOfScope` causes small models to guess wrong counts or artificially truncate scope arrays to match the guessed integer. | • **Evidence-Before-Verdict Key Ordering inside Scope Items:** Every item in `alignedScope`, `missingScope`, and `outOfScope` orders keys as:<br>  `title` $\rightarrow$ `coordinates` $\rightarrow$ `path` $\rightarrow$ `summary` $\rightarrow$ `sections` $\rightarrow$ `auditDetails` $\rightarrow$ `reason` $\rightarrow$ `description` $\rightarrow$ `action`.<br>  The model extracts coordinates, summarizes content, and cites syllabus/textbook evidence **before** emitting the `action` token!<br>• **Arrays-Before-Stats Key Ordering inside Domain Objects:** Each Domain object orders keys as:<br>  `id` $\rightarrow$ `unitId` $\rightarrow$ `isExistingUnit` $\rightarrow$ `title` $\rightarrow$ `subtitle` $\rightarrow$ `summary` $\rightarrow$ `alignedScope` $\rightarrow$ `missingScope` $\rightarrow$ `outOfScope` $\rightarrow$ `warnings` $\rightarrow$ `stats`.<br>  Because JSON objects are unordered key-value maps in `JSON.parse`, this is 100% compatible with `parseOutlinePhase1Domains` while eliminating premature count commitment! |
| **2. Super-Additive Compound Constraint Degradation** (Nagaraju, *"Compound Prompt Constraints in LLM Code Generation"*, arXiv:2609.03156, 2026) | Combining elaborate roleplay personas + emotional/urgency threats (`"CRITICAL! DO NOT FAIL!"`) + strict JSON schemas produces super-additive degradation (up to $-12.2$ percentage points on mini models). | • **Calm, Declarative Specification Tone:** Eliminates all emotional urgency language, all-caps threats, and negative "pink elephant" lists; uses concise, numbered affirmative rules (`"Do X"`, `"Format Y as Z"`). |
| **3. Dual-Channel Prompt & Schema Description Alignment** (Lin, *"How Much Do LLMs Weight Structured-Output Schema Descriptions?"*, arXiv:2608.08254, 2026) | Small models vary in how they weight procedural instructions in the prompt body versus inline descriptions inside JSON templates; mismatches between the two channels degrade classification accuracy. | • **1:1 Terminology & Enum Synchronization:** Block 3 (Procedural Steps), Block 4 (JSON Schema Template), and Block 5 (Few-Shot Exemplar) use identical field names, enum values, and decision thresholds. |
| **4. Systematic Markdown-Fence Wrapping** (*"Improving Structured Output Reliability in Small Language Models"*, arXiv:2605.02363, 2026) | Small and mid-sized models frequently wrap XML/JSON output inside ` ```json ... ``` ` blocks even when told not to, causing naive parsers to fail or leak raw JSON into chat UI. | • **Exemplar-Driven Zero-Fence Envelopes + Parser Fence Stripping:** Block 5 shows the exact `<aura_message_bubble>` and `<aura_phase1_domains>` blocks with zero markdown fences, and `parsePhase1MessageBubble` / `parseOutlinePhase1Domains` / `stripAuraActionBlock` strip any accidental fences automatically. |

---

## 2. Standardized Prompt Template Specification (Lowest-Common-Denominator LLM Design)

Every Phase 1 prompt file is engineered under the strict assumption that the active runtime model (e.g. `gpt-4.1-mini` or a smaller/quantized model) requires **explicit, procedural, positive instructions** and **fixed templates**.

### 2.1 Canonical 7-Block Prompt Anatomy
Every Phase 1 prompt function (`buildPhase1EmptyPrompt`, `buildPhase1ExistingPrompt`, `buildPhase1EditPrompt`, `buildPhase1ChatPrompt`) assembles its output in this exact static-to-dynamic order to maximize provider prefix caching and eliminate instruction drift:

```text
[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]
- Calm, neutral 2-sentence functional definition of the single task this prompt performs (zero emotional urgency or roleplay bloat, per Nagaraju 2026).
- Positive statement of what the UI does with the output (e.g., "The Aura UI reads your <aura_message_bubble> and <aura_phase1_domains> blocks and renders clickable Domain Cards automatically.").

[BLOCK 2: CURRICULUM ALIGNMENT & ORGANIZATION GUARDRAILS (POSNER / SQUIRES / WEBB / PORTER / UBD / REIGELUTH / AUSUBEL / BLOOM)]
- Numbered positive rules translating curriculum theory into mechanical checks:
  1. Syllabus Authority & UbD Stage 1 Unpacking (Squires Ch. 3; Wiggins & McTighe 2011): Derive macro Domains from the Official Uploaded Syllabus by unpacking recurrent nouns (Big Ideas / Core Concepts) and action verbs (Cognitive Demand / Transfer Goals). Treat the Textbook strictly as a coordinate-indexed resource (`[id: fileId:position]`), never as a table of contents to copy blindly.
  2. Macro-Meso-Micro Hierarchy & Elaboration Sequencing (Posner Ch. 6; Reigeluth 1999; Ausubel 1968):
     • Macro Level (Domains): Cluster related Syllabus standards horizontally into 3–8 Core Domains (`Empty`) or anchor on Existing Units (`Existing`). Order Domains vertically using Concept-related (superordinate-to-subordinate), Procedural/Simplifying-Conditions (simple whole-task epitome to complex conditions), World-related (chronological/empirical), or Learner-related (familiar-to-unfamiliar expanding environment) principles so prerequisite schemas precede dependent Domains.
     • Meso Level (Subdomains): Within each Domain, order `alignedScope` and `missingScope` Subdomains by Ausubel's Progressive Differentiation (broadest foundational concepts first, specialized applications second).
     • Micro Level (Sections): Within each Subdomain, populate `sections: [{ "title": "<Section Title>", "items": ["<Enabling knowledge/skill 1>", "<Enabling knowledge/skill 2>"] }]` with concrete Tier-2 enabling knowledge and skills.
     • Informational Flexibility Rule: Domains, Subdomains, and Sections strictly organize curriculum information in Phase 1; Phase 2 lets the teacher decide how they map into final Units and Chapters (Options A, B, C, or D).
  3. Porter 2D Matrix & Webb 4-Criterion Classification (Webb 2007; Porter 2002; English 2000):
     • Categorical Concurrence + Range (>=50% sub-benchmarks) + DOK Consistency (>=50% at required Bloom/DOK level) met -> `alignedScope` (`action: "aligned"`).
     • Partial-Benchmark Split Rule: If a Syllabus standard has multiple sub-benchmarks where part is covered in the Textbook and part is omitted, place the covered sub-benchmark in `alignedScope` and split the omitted sub-benchmark into a separate `missingScope` entry.
     • Syllabus benchmark missing from Existing Outline but present in Textbook `[id: fileId:pos]` -> `missingScope` (`action: "add_from_textbook"`).
     • Syllabus benchmark absent from both Textbook and Outline (Posner's Null Curriculum) -> `missingScope` (`action: "synthesize"`).
     • Existing Outline chapter/topic with shallow DOK (<50% higher-order objectives), incomplete Bloom ladder (<4 objectives), <3 "I know..." prerequisites, or missing header/segment directives -> `missingScope` (`action: "upgrade"`).
     • AAAS Project 2061 Unburdening (Tier-1 extraneous textbook chapters/headings not required by Syllabus) -> `outOfScope` (`action: "skip"`).
     • Fenwick English Curriculum Drift (Existing Outline chapters/topics not required by Syllabus) -> `outOfScope` (`action: "drift"`).
  4. Coordinate & ID Fidelity: Copy textbook coordinates verbatim in `"fileId:position"` format and preserve all existing `unitId`s, chapter `id`s, and `path` arrays verbatim.
- Zero cross-phase leakage: Phase 1 prompts contain zero instructions about Phase 2 options, Phase 3 Bloom ladders, or Phase 6 schema compilation.

[BLOCK 3: STEP-BY-STEP PROCEDURAL EXECUTION SEQUENCE]
- Step 1 → Step 2 → Step 3 → Step 4 → Step 5 deterministic algorithm that the model follows mechanically.

[BLOCK 4: FIXED DUAL-OUTPUT SCHEMA CONTRACT (EVIDENCE-FIRST `(R, A)` KEY ORDERING)]
- Exact schema for Part 1 (`<aura_message_bubble>`) and Part 2 (`<aura_phase1_domains>` + `<aura_action>`), ordering evidence fields (`coordinates`, `summary`, `sections`, `auditDetails`, `reason`) before classification (`action`) and scope arrays before `stats`.

[BLOCK 5: MINIMAL FEW-SHOT EXEMPLAR]
- 1 compact, complete input-to-output exemplar showing the exact dual-output structure with realistic coordinates (`"file-1:4"`), Evidence-First key ordering, and zero markdown code fences around XML tags.

[BLOCK 6: DYNAMIC CONTEXT VARIABLES (BOUNDED & SERIALIZED)]
- Injected subject/class labels, Uploaded Syllabus filenames, Textbook `heading_index` (`[id: fileId:position]`), Existing Outline digest (for `Existing`), or Active Domain Report JSON (for `PhaseEdits` / `PhaseChats`).

[BLOCK 7: FINAL OUTPUT TRIGGER]
- Closing 2-line procedural trigger reminding the model of the exact opening and closing tags required in its response.
```

### 2.2 Dual-Output Structural Contract (Preventing Schema Collisions & Markdown Escape Bugs)
To guarantee that both the **In-Chat Message Bubble** and the **Outline Report/Artifact** are predictable—and never collide or leak raw JSON into the chat bubble—every Phase 1 execution response uses **two disjoint, top-level XML-delimited envelopes** (with backward-compatible support in `parseAnalyzedChatReply`):

1. **Part 1 — The In-Chat Message Bubble (`<aura_message_bubble>...</aura_message_bubble>` or structured Markdown header + bullets rendered into the chat bubble):**
   ```json
   <aura_message_bubble>
   {
     "phase": 1,
     "mode": "input_empty | input_existing | feedback_edit | feedback_chat",
     "status": "awaiting_review | updated_in_place | answered",
     "heading": "Phase 1: Domain Alignment & Gap Summary",
     "overview": "2-3 sentences summarizing how the Uploaded Syllabus aligns with the Textbook.",
     "highlights": [
       {
         "label": "Domain 1: L'Identité",
         "summary": "Covers personal introductions and family relationships; 4 aligned textbook sections, 0 gaps."
       }
     ],
     "nextActionPrompt": "Click any Domain Card below to inspect its full Alignment & Gap Report on the right-hand canvas, or click Approve on the Domain you want to structure in Phase 2."
   }
   </aura_message_bubble>
   ```
   - **Why this prevents collisions and markdown bugs:**
     - The frontend parser (`parsePhase1MessageBubble`) extracts `<aura_message_bubble>`, validates its flat string fields, and formats it into clean, consistent Markdown (`### <heading>\n\n<overview>\n\n- **<label>** — <summary>\n\n<nextActionPrompt>`) for `analyzed.text`!
     - If a weak model omits `<aura_message_bubble>` and writes plain Markdown above `<aura_phase1_domains>`, `stripAuraActionBlock` strips `<aura_phase1_domains>` and `<aura_action>` and uses the remaining prose—or synthesizes the bubble deterministically from the parsed `phase1Domains` array if the prose is empty!

2. **Part 2 — The Outline Report/Artifact (`<aura_phase1_domains>...</aura_phase1_domains>` + `<aura_action>`):**
   - Contains the strict `{"domains": [ ... ]}` JSON payload consumed by `parseOutlinePhase1Domains`.
   - **Evidence-First (`(R, A)`) Key Ordering (arXiv:2610.12056 & arXiv:2605.26128):**
     - Inside each Scope Item (`alignedScope`, `missingScope`, `outOfScope`), keys are emitted in **Evidence $\rightarrow$ Synthesis $\rightarrow$ Verdict** order:
       `title` $\rightarrow$ `coordinates` $\rightarrow$ `path` $\rightarrow$ `summary` $\rightarrow$ `sections` $\rightarrow$ `auditDetails` (in `Existing`) $\rightarrow$ `reason` $\rightarrow$ `description` $\rightarrow$ `action`.
     - Inside each Domain object, keys are emitted in **Content Arrays $\rightarrow$ Summary Stats** order:
       `id` $\rightarrow$ `unitId` $\rightarrow$ `isExistingUnit` $\rightarrow$ `title` $\rightarrow$ `subtitle` $\rightarrow$ `summary` $\rightarrow$ `alignedScope` $\rightarrow$ `missingScope` $\rightarrow$ `outOfScope` $\rightarrow$ `warnings` $\rightarrow$ `stats`.
   - **Zero-Fence Rule:** Prompts explicitly show `<aura_phase1_domains>` **without** ` ```json ` markdown fences inside or around the tag, and `parseOutlinePhase1Domains` + `stripAuraActionBlock` strip any accidental fences if a quantized model emits them.
   - **Single-Quotes / Unescaped Newline Protection:** String values inside the JSON exemplar use plain prose without embedded double quotes or multi-line strings, and `sanitizeLlmJsonString` repairs literal newlines and trailing commas before `JSON.parse`.

---

## 3. Comprehensive File-by-File Specification for `src/utils/OutlinePrompts/` (Phase 1)

### 3.1 `Framework/shared.ts` (Phase 1 Gates & Shared Primitives)
- **Exported Types & Functions:**
  - `export interface Phase1PromptContext { targetSnapshot?: EngineTargetSnapshot; userPrompt?: string; focusedDomainId?: string | null; focusedDomainTitle?: string | null; existingDomains?: EngineOutlinePhase1DomainReport[]; }`
  - `export interface Phase1MessageBubblePayload { phase: 1; mode: 'input_empty' | 'input_existing' | 'feedback_edit' | 'feedback_chat' | 'input_gate'; status: 'awaiting_review' | 'updated_in_place' | 'answered' | 'awaiting_input'; heading: string; overview: string; highlights: Array<{ label: string; summary: string }>; nextActionPrompt: string; }`
  - `export const PHASE1_CARD_SUMMARY_RULE: string` — Positive constraint defining each Subdomain card's `summary` as a 2–3 sentence plain-prose synthesis of its core concepts, distinct from `reason`, `description`, and the Domain-level `summary` array.
  - `export const PHASE1_CARD_SECTIONS_RULE: string` — Positive constraint defining each Subdomain card's `sections` as `[{ "title": "<Section Title>", "items": ["<Concrete knowledge/skill item>"] }]`, representing Tier-2 enabling concepts/procedures under that Subdomain.
  - `export const PHASE1_CURRICULUM_AUTHORITY_BLOCK: string` — Shared Block 2 rules synthesizing Posner (2004), Squires (2009), Webb (2007), Porter (2002), Wiggins & McTighe (2011), Reigeluth (1999/2017), and Ausubel (1968).
  - `export function checkPhase1PreconditionGate(status?: EngineOutlineSourceStatus): { blocked: boolean; gateId: 'missing_syllabus' | 'unapproved_source_doc' | 'no_textbook_docs' | null; promptText: string | null }`
  - `export function parsePhase1MessageBubble(rawReply: string): { markdown: string | null; payload: Phase1MessageBubblePayload | null; strippedReply: string }`
  - `export function formatDeterministicPhase1Bubble(domains: EngineOutlinePhase1DomainReport[], mode?: 'input_empty' | 'input_existing' | 'feedback_edit'): string`
- **Exact Pre-Execution Gate Mechanics (`checkPhase1PreconditionGate`):**
  1. **Gate 1 — Official Syllabus Not Uploaded (`!status.hasUploadedSyllabus`):**
     - Emits a compact 4-block gate prompt instructing the model to output `<aura_message_bubble>` (`mode: "input_gate"`, `status: "awaiting_input"`, `heading: "Phase 1 Prerequisite: Official Syllabus Required"`) + `<aura_action>{"intent":"conversation"}</aura_action>` and **zero** `<aura_phase1_domains>`.
     - Explicitly reports current textbook readiness:
       • If `markedDocCount > 0`: confirms Marked Textbook(s) (`markedDocNames.join(', ')`) are ready.
       • If `markedDocCount === 0 && sourceDocCount > 0 && !sourceDocApproved`: informs the teacher that no Marked Documents exist, lists `sourceDocNames.join(', ')`, and asks explicit permission to use the Source Document(s) once the Syllabus is attached via the `+` button.
       • If `markedDocCount === 0 && sourceDocCount === 0`: informs the teacher that both an Official Syllabus (via `+` button) and a Textbook (in Subject Library) are needed.
  2. **Gate 2 — No Marked Textbook & Source Document Not Yet Approved (`markedDocCount === 0 && sourceDocCount > 0 && !sourceDocApproved`):**
     - Emits a compact gate prompt acknowledging the uploaded Syllabus (`uploadedSyllabusNames.join(', ')`), listing available Source Document(s) (`sourceDocNames.join(', ')`), and asking the teacher for explicit permission to use the Source Document(s) (or whether they prefer to mark a textbook first). Outputs `<aura_action>{"intent":"conversation"}</aura_action>` only.
  3. **Gate 3 — No Textbook in Subject Library (`markedDocCount === 0 && sourceDocCount === 0`):**
     - Emits a compact gate prompt acknowledging the uploaded Syllabus and instructing the teacher to upload/mark a textbook in the Subject Library before Phase 1 alignment can run.

### 3.2 `Framework/promptCatalogue.ts` (Prompt Metadata Registry)
- **Purpose:** Provides a strongly typed, machine-readable registry of every prompt module in `src/utils/OutlinePrompts/` so `OutlineHandler_Prompt.ts` can route deterministically (0 extra LLM calls for unambiguous states) or inject a compact routing table into `buildOutlineHandlerPrompt` when disambiguating freeform user text.
- **Exported Types & Constants:**
  ```ts
  export type OutlinePromptId =
    | 'PhasesMode/Input/Empty/Phase1_Prompt'
    | 'PhasesMode/Input/Existing/Phase1_Prompt'
    | 'PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt'
    | 'PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt'
    // Catalogue entries for Phases 2–6 and SurgicalMode also registered for router completeness
    | string;

  export interface OutlinePromptCatalogueEntry {
    id: OutlinePromptId;
    filePath: string;
    mode: 'PhasesMode' | 'SurgicalMode';
    subMode: 'InputEmpty' | 'InputExisting' | 'FeedbackEdit' | 'FeedbackChat' | 'Surgical';
    phase: 1 | 2 | 3 | 4 | 5 | 6 | null;
    targetLevel: 'Domain' | 'Course' | 'Unit' | 'Chapter' | 'Topic' | 'Header' | 'Segment' | null;
    mutatesReportInPlace: boolean;
    emitsPhase1DomainsTag: boolean;
    requiresUploadedSyllabus: boolean;
    requiresApprovedTextbook: boolean;
    requiresExistingOutline: boolean | null;
    requiresActivePhaseReport: boolean;
    description: string;
    whenToUse: string[];
    positiveTriggerPatterns: string[];
  }
  ```
- **Phase 1 Catalogue Entries:**
  1. `PhasesMode/Input/Empty/Phase1_Prompt` — Greenfield Syllabus-to-Textbook alignment (`requiresExistingOutline: false`, `emitsPhase1DomainsTag: true`, `mutatesReportInPlace: false`).
  2. `PhasesMode/Input/Existing/Phase1_Prompt` — Tri-Source Reconciliation & Audit (`requiresExistingOutline: true`, `emitsPhase1DomainsTag: true`, `mutatesReportInPlace: false`).
  3. `PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt` — In-place Phase 1 Domain report editor (`requiresActivePhaseReport: true`, `emitsPhase1DomainsTag: true`, `mutatesReportInPlace: true`).
  4. `PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt` — Read-only Phase 1 Domain report Q&A prober (`requiresActivePhaseReport: true`, `emitsPhase1DomainsTag: false`, `mutatesReportInPlace: false`).

### 3.3 `Framework/OutlineHandler_Prompt.ts` (Intent Router & Classifier)
- **Input State:**
  - `userPrompt: string`
  - `state: { hasUploadedSyllabus: boolean; hasApprovedTextbook: boolean; hasExistingOutline: boolean; activePhase: 1 | 2 | 3 | 4 | 5 | 6; activeFeedbackPhase?: 1 | 2 | 3 | 4 | 5 | 6 | null; activeDomainId?: string | null; activeDomainTitle?: string | null; hasPhase1Domains: boolean; phase1Completed: boolean }`
- **Deterministic Fast-Path (`resolveOutlinePhase1Route` — 0 LLM calls):**
  1. **Precondition Gate Check:** If `!hasUploadedSyllabus || !hasApprovedTextbook`, routes immediately to `Framework/shared.ts -> checkPhase1PreconditionGate`.
  2. **Initial Phase 1 Input Execution (`!hasPhase1Domains && !phase1Completed`):**
     - When `hasExistingOutline === true` $\rightarrow$ routes to `PhasesMode/Input/Existing/Phase1_Prompt`.
     - When `hasExistingOutline === false` $\rightarrow$ routes to `PhasesMode/Input/Empty/Phase1_Prompt`.
     - Also triggers if the user explicitly requests a full Phase 1 re-run (`/\b(?:re-?run\s+phase\s*1|start\s+phase\s*1\s+over|re-?audit\s+all\s+domains)\b/i`).
  3. **Active Phase 1 Feedback Routing (`hasPhase1Domains && (activePhase === 1 || activeFeedbackPhase === 1)`):**
     - **Edit Intent (`PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt`):** Triggered when `userPrompt` contains any structural/scope mutation verb or directive (`/\b(?:move|reclassify|change|rename|add|include|remove|delete|drop|exclude|merge|combine|split|divide|keep|retain|skip|upgrade|synthesize|mark\s+as|put\s+in|shift\s+to|update\s+the\s+summary|edit)\b/i`), **even if phrased politely as a question** (e.g., *"Can we move 'Les salutations' from Out of Scope into Aligned Scope?"* or *"Why don't we include Chapter 4 in Domain 2?"* — polite modal requests `/^(?:can|could|would|should)\s+(?:you|we)\s+(?:please\s+)?(?:move|add|remove|rename|include|exclude|keep|skip|merge|split)/i` are deterministically classified as **Edits**, not Chats!).
     - **Chat / Probe Intent (`PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt`):** Triggered when `userPrompt` is a pure explanatory/diagnostic inquiry (`/\b(?:why\s+is|why\s+was|why\s+did|what\s+does|which\s+textbook|where\s+in\s+the|how\s+many|explain\s+why|tell\s+me\s+more|show\s+me\s+the\s+difference)\b/i`) with **zero** mutation verbs.
- **LLM Classifier Prompt (`buildOutlineHandlerPrompt`):**
  - Used when a freeform request is ambiguous between probing (`PhaseChats`), editing the Phase 1 report (`PhaseEdits`), or performing a direct surgical edit (`SurgicalMode`).
  - Emits a compact Evidence-First JSON envelope (`reason` before `routeId`):
    ```json
    <aura_outline_route>
    {
      "reason": "User asked to move a topic from outOfScope into alignedScope on Domain 1.",
      "intent": "phase_edit",
      "targetPhase": 1,
      "targetDomainTitle": "L'Identité",
      "routeId": "PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt"
    }
    </aura_outline_route>
    ```

### 3.4 `PhasesMode/Input/Empty/Phase1_Prompt.ts` (Greenfield Phase 1)
- **Input State:**
  - `hasExistingOutline === false`
  - `hasUploadedSyllabus === true` (`uploadedSyllabusNames` + attached syllabus text)
  - `hasApprovedTextbook === true` (`markedDocNames` / `sourceDocNames` + textbook `heading_index` `[id: fileId:position]` + markdown)
- **Model Execution Task (6-Step Procedural Sequence Grounded in UbD Stage 1, Posner, Reigeluth, Ausubel, Squires & Webb):**
  1. **UbD Stage 1 Standards Unpacking (Noun–Verb–Context Extraction):** Read the Uploaded Official Syllabus from start to finish. Unpack every standard by identifying its **recurrent nouns/themes** (Big Ideas & enabling concepts) and **action verbs** (required cognitive depth). Never copy the Textbook's Table of Contents as the course structure; the Uploaded Official Syllabus is the sole authority for defining Domains.
  2. **Macro-Domain Clustering & Vertical Prerequisite Sequencing (Posner Ch. 6 & Reigeluth Epitome Rule):** Group the unpacked Syllabus standards horizontally into **3 to 8 Core Domains** (`id: "domain-1"`, `"domain-2"`, …; `isExistingUnit: false`). Select the primary macro-sequencing principle that fits the subject matter:
     - *Conceptual Elaboration (Posner Concept-Related / Ausubel Progressive Differentiation):* Superordinate foundational concepts first, specialized sub-concepts later.
     - *Procedural / Simplifying Conditions (Reigeluth SCM / Merrill Task-Centered):* Simplest authentic whole-task skills first, complex multi-step tasks later.
     - *Learner-Related Expanding Environment (Posner Ch. 6):* Immediate/familiar contexts (e.g., self & daily life) before distant/abstract contexts (e.g., global institutions).
     - *World-Related (Posner Ch. 6):* Chronological or empirical process sequence.
  3. **Webb Categorical & Range Alignment (`alignedScope` — `action: "aligned"`):** For each Core Domain, cross-reference its Syllabus sub-strands against the Textbook `heading_index` (`[id: fileId:position]`). Where the Textbook covers a Syllabus sub-strand:
     - Create an `alignedScope` Subdomain entryordered by Ausubel's *Progressive Differentiation* (broadest foundational subdomain first).
     - Extract exact verbatim `coordinates: ["fileId:pos"]` from the Textbook `heading_index`.
     - Write a 2–3 sentence plain-prose `summary` of the substantive concepts covered.
     - Populate `sections: [{ "title": "<Textbook Section / Subtopic>", "items": ["<Tier-2 enabling concept, vocabulary, or skill>"] }]`.
     - **Partial-Benchmark Split Check (Webb Range Criterion):** If a Syllabus standard contains multiple sub-requirements and the Textbook only covers part of them, place *only* the covered part in `alignedScope` and split the uncovered sub-requirement into a separate `missingScope` entry.
  4. **Null Curriculum & Gap Identification (`missingScope` — `action: "synthesize"`):** Identify every Syllabus sub-strand or benchmark within the Domain that has zero coverage or insufficient cognitive depth in the Textbook (Posner's *Null Curriculum* / Porter's $x > y$ Under-Alignment). Create a `missingScope` Subdomain entry with:
     - `summary`: 2–3 sentences describing the concepts and skills this Syllabus requirement covers.
     - `sections`: `[{ "title": "<Planned Section Title>", "items": ["<Required knowledge/skill item>"] }]` unpacked directly from the Syllabus standard.
     - `reason`: Cite the exact Uploaded Syllabus requirement and state that it is absent from the Textbook.
     - `action: "synthesize"`.
  5. **AAAS Project 2061 Curriculum Unburdening (`outOfScope` — `action: "skip"`):** Identify Textbook chapters or headings (`[id: fileId:pos]`) that sit topically near this Domain (or in the Textbook's table of contents) but are **not** required by the Uploaded Official Syllabus (Squires Ch. 3 "mile-wide textbook fluff", UbD Tier-1 trivia, & AAAS #6-3/#6-5). Create an `outOfScope` entry with exact `coordinates: ["fileId:pos"]`, `summary`, `sections`, `reason: "Present in Textbook [id: fileId:pos] but excluded from Uploaded Official Syllabus"`, and `action: "skip"`.
  6. **Integrative Reconciliation, Balance Warnings & Stats Computation (`warnings` & `stats`):**
     - In `warnings`, record any cross-domain prerequisite dependencies (*Ausubel Integrative Reconciliation*, e.g., `"Requires prior mastery of present-tense conjugation from Domain 1"`) and any *Webb Balance of Representation* warnings (e.g., `"Syllabus places heavy emphasis on oral roleplay, but Textbook [id: file-1:4] provides only reading lists"`).
     - After generating `alignedScope`, `missingScope`, `outOfScope`, and `warnings`, count the exact array lengths to populate `stats` (`aligned = alignedScope.length`, `missing = missingScope.length`, `outOfScope = outOfScope.length`, `warningsCount = warnings.length`, `topicsCount = aligned + missing`, `headersCount = total coordinates referenced`).
     - Emit `<aura_message_bubble>` + `<aura_phase1_domains>` + `<aura_action>{"intent":"conversation"}</aura_action>`.
- **Expected `message_bubble` Schema:**
  - `phase: 1`, `mode: "input_empty"`, `status: "awaiting_review"`, `heading: "Phase 1: Domain Alignment & Gap Summary"`, `overview`, `highlights` (1 entry per Domain with aligned/missing/out-of-scope counts), `nextActionPrompt`.
- **Expected `report_artifact` Schema (`<aura_phase1_domains>` — Evidence-First `(R, A)` Key Ordering):**
  ```json
  <aura_phase1_domains>
  {
    "domains": [
      {
        "id": "domain-1",
        "isExistingUnit": false,
        "title": "<Core Domain Title>",
        "subtitle": "Core Curriculum Domain • Syllabus vs. Textbook Alignment",
        "summary": [
          "Sentence 1 summarizing alignment for this Domain.",
          "Sentence 2 summarizing any missing or out-of-scope items."
        ],
        "alignedScope": [
          {
            "title": "<Subdomain Title>",
            "coordinates": ["fileId:pos"],
            "path": ["Domain 1", "Aligned Scope"],
            "summary": "2-3 sentences describing the content under this Subdomain.",
            "sections": [
              { "title": "<Textbook Section Title>", "items": ["<Concept 1>", "<Concept 2>"] }
            ],
            "reason": "Matched in Uploaded Syllabus and Textbook [id: fileId:pos].",
            "description": "Required by Syllabus and covered in Textbook.",
            "action": "aligned"
          }
        ],
        "missingScope": [
          {
            "title": "<Missing Syllabus Subdomain>",
            "path": ["Domain 1", "Missing Scope"],
            "summary": "2-3 sentences describing the content this gap covers.",
            "sections": [
              { "title": "<Planned Section Title>", "items": ["<Concept 1>"] }
            ],
            "reason": "Required by Syllabus; absent from Textbook.",
            "description": "Required by Syllabus but absent from Textbook.",
            "action": "synthesize"
          }
        ],
        "outOfScope": [
          {
            "title": "<Extra Textbook Section>",
            "coordinates": ["fileId:pos"],
            "path": ["Domain 1", "Out of Scope"],
            "summary": "2-3 sentences describing what this extra section covers.",
            "sections": [
              { "title": "<Extra Heading Title>", "items": ["<Extra detail>"] }
            ],
            "reason": "Not required by Uploaded Official Syllabus.",
            "description": "Present in Textbook but excluded from Syllabus.",
            "action": "skip"
          }
        ],
        "warnings": [
          "Specific gap or prerequisite warning for this Domain."
        ],
        "stats": {
          "aligned": 1,
          "missing": 1,
          "outOfScope": 1,
          "chaptersCount": 0,
          "topicsCount": 2,
          "headersCount": 2,
          "segmentsCount": 0,
          "warningsCount": 1
        }
      }
    ]
  }
  </aura_phase1_domains>
  ```

### 3.5 `PhasesMode/Input/Existing/Phase1_Prompt.ts` (Existing-Outline Tri-Source Audit)
- **Input State:**
  - `hasExistingOutline === true` (`Aura_Source.final_structure` digest in `target.currentSummary`)
  - `hasUploadedSyllabus === true`
  - `hasApprovedTextbook === true`
- **Model Execution Task (6-Step Procedural Sequence Grounded in Porter's SEC Matrix, Fenwick English's Curriculum Audit, Webb's DOK Consistency, & Bloom's 2D Taxonomy):**
  1. **Anchor on Existing Units as Domains (ID & Coordinate Preservation Lock):**
     - Map every existing **Unit** in `Aura_Source.final_structure` (`target.currentSummary`) to a Phase 1 **Domain** (`isExistingUnit: true`, copying its exact `unitId` and `title` verbatim).
     - Append an additional greenfield Domain (`isExistingUnit: false`, `id: "domain-new-1"`) **only** when the Uploaded Official Syllabus mandates an entire macro strand that does not fit any existing Unit.
     - Preserve all permanent `unitId`s, chapter `id`s, topic `id`s, `path` indices (`["units", uIdx, "chapters", cIdx]`), and extracted `fileId:position` coordinates verbatim.
  2. **6-Point Pedagogical & Structural Audit per Existing Chapter (`auditDetails` First):**
     - Before assigning any existing chapter/topic to `alignedScope` or `missingScope`, inspect its 6 structural dimensions in `target.currentSummary` and record its `auditDetails`:
       1. `chapterTitle`: Exact title of the existing chapter.
       2. `descriptionStatus`: Check if `description` is a substantive 2–3 sentence conceptual overview (e.g., `"valid (2-3 conceptual sentences)"` vs. `"missing or 1-line stub"`).
       3. `objectivesStatus`: Check if `objectives` has **4/4 progressive Bloom rungs** starting with `"You will be able to..."` spanning *Remember (1) → Understand (2) → Apply/Analyze (3/4) → Evaluate (5)* and meeting Webb's $\ge 50\%$ higher-order DOK consistency rule (e.g., `"4/4 Bloom-progressive"` vs. `"2/4 objectives (rote recall only — fails Webb DOK consistency)"`).
       4. `prerequisitesStatus`: Check if `prerequisites` has **3–5 first-person `"I know..."` foundational schema affirmations** (Ausubel prior-knowledge anchoring; e.g., `"3/3 I know... affirmations"` vs. `"0/3 missing prerequisites"`).
       5. `headersStatus`: Check if topics have valid `headers` with `"fileId:position"` coordinates, verbatim source-language `content`, and an English downstream-AI generation directive in `comment` (e.g., `"valid coordinates, content & English directive"` vs. `"missing English generation directive on Topic 1.2"`).
       6. `segmentsStatus`: Check if `segments` have both learner-facing screen `content` and teacher/narration `comment` (e.g., `"screen content & speaking comment present"` vs. `"missing segments on Topic 1.1"`).
  3. **Tri-Source Alignment Matrix Classification (Syllabus $\times$ Textbook $\times$ Existing Outline):**
     - **Bucket 1 — `alignedScope` (`action: "aligned"`):**
       • Assigned **only** when the existing chapter/topic matches an Uploaded Syllabus benchmark (*Webb Categorical Concurrence + Range*) **AND** passes all 6 checks in `auditDetails` (*Webb DOK Consistency + Bloom 2D completeness*).
     - **Bucket 2 — `missingScope` (`action: "upgrade" | "add_from_textbook" | "synthesize"`):**
       • `action: "upgrade"`: The chapter/topic is required by the Uploaded Syllabus and already exists in `Aura_Source.final_structure`, **but** fails one or more `auditDetails` checks (e.g., missing/shallow `description`, `< 4` or rote-only `objectives`, `< 3` `"I know..."` `prerequisites`, missing textbook `headers` coordinates/directives, or missing `segments`). Include `auditDetails` on this `upgrade` item so the right-hand Review canvas displays the exact field deficits to the teacher!
       • `action: "add_from_textbook"`: Required by the Uploaded Syllabus, absent from `Aura_Source.final_structure`, and present in the Marked/Approved Textbook at `[id: fileId:position]`.
       • `action: "synthesize"`: Required by the Uploaded Syllabus and absent from both `Aura_Source.final_structure` and the Textbook (Posner's *Null Curriculum*).
     - **Bucket 3 — `outOfScope` (`action: "drift" | "skip"`):**
       • `action: "drift"` (*Fenwick English Curriculum Drift*): Exists in `Aura_Source.final_structure` (`path: ["units", uIdx, "chapters", cIdx]`), but is **not** required by the Uploaded Official Syllabus.
       • `action: "skip"` (*AAAS Project 2061 Unburdening*): Exists in the Textbook (`coordinates: ["fileId:pos"]`), is absent from `Aura_Source.final_structure`, and is **not** required by the Uploaded Official Syllabus.
  4. **Sequence, Prerequisite & Balance Warnings (`warnings`):**
     - Flag any vertical prerequisite inversions (Posner Ch. 6 / Gagné hierarchy, e.g., an advanced chapter sequenced before its prerequisite chapter), Webb *Balance of Representation* skew, or specific `auditDetails` deficits.
  5. **Deterministic `stats` Rollup (Arrays-Before-Stats Ordering):**
     - Compute `aligned = alignedScope.length`, `missing = missingScope.length`, `outOfScope = outOfScope.length`, `chaptersCount`, `topicsCount`, `headersCount`, `segmentsCount`, and `warningsCount = warnings.length` at the bottom of each Domain object.
  6. **Single-Turn Dual Envelope Emission:**
     - Emit `<aura_message_bubble>` (`mode: "input_existing"`, `status: "awaiting_review"`) + `<aura_phase1_domains>` + `<aura_action>{"intent":"conversation"}</aura_action>`.

### 3.6 `PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt.ts` (In-Place Phase 1 Report Editor)
- **Input State:**
  - Active Phase 1 Domain Report(s) JSON (`existingDomains: EngineOutlinePhase1DomainReport[]`, plus optional `focusedDomainId` / `focusedDomainTitle`)
  - Teacher's feedback/edit instruction in `userPrompt` (e.g., *"Move 'Les salutations' from Out of Scope into Aligned Scope"*, *"Rename Domain 1 to …"*, *"Remove the warning on Domain 2"*).
- **6 Canonical In-Place Edit Operations Supported:**
  1. **Bucket Reclassification (Move Item Across Scopes):**
     - Moving an item between `alignedScope`, `missingScope`, and `outOfScope`:
       • Moving to `alignedScope` $\rightarrow$ set `action: "aligned"` and `path: ["<Domain Title>", "Aligned Scope"]` (or existing unit/chapter path), preserving `coordinates`, `summary`, and `sections`.
       • Moving to `missingScope` $\rightarrow$ set `action: "add_from_textbook"` (if `coordinates` exist), `"upgrade"` (if an existing outline chapter), or `"synthesize"` (if no textbook coordinates exist).
       • Moving to `outOfScope` $\rightarrow$ set `action: "drift"` (if an existing outline item) or `"skip"` (if a textbook item).
  2. **Domain / Subdomain Rename or Summary Refinement:**
     - Updating `title`, `subtitle`, Domain `summary`, or Subdomain `summary` while **strictly preserving `id` and `unitId` verbatim** so the database workflow row (`scope_key = domain_key`) updates in place instead of spawning a duplicate card.
  3. **Subdomain Addition / Split / Merge:**
     - Splitting a broad Subdomain into two Subdomains, merging two Subdomains into one, or adding a teacher-requested Subdomain with populated `summary`, `sections`, `reason`, and `action`.
  4. **Section-Level Granular Edit (`sections` array):**
     - Adding, removing, renaming, or reordering `{ "title", "items" }` entries inside a Subdomain's `sections` array.
  5. **Warning Resolution / Update (`warnings` array):**
     - Removing a resolved warning or adding a teacher-specified prerequisite/scope note.
  6. **Cross-Domain Transfer:**
     - Moving a Subdomain item from Domain A to Domain B and recomputing `stats` on both Domain A and Domain B.
- **Model Execution Sequence (5 Mechanical Steps):**
  1. Locate the target Domain(s) in `existingDomains` (matching `focusedDomainId` / `focusedDomainTitle` or the Domain named in `userPrompt`).
  2. Copy all unedited fields (`id`, `unitId`, `isExistingUnit`, untouched scope arrays, `coordinates`, `auditDetails`) verbatim.
  3. Apply the requested edit operation(s) to the targeted scope item(s) using Evidence-First `(R, A)` key ordering.
  4. Recompute `stats` at the bottom of each modified Domain object so `aligned === alignedScope.length`, `missing === missingScope.length`, `outOfScope === outOfScope.length`, and `warningsCount === warnings.length`.
  5. Emit `<aura_message_bubble>` (`mode: "feedback_edit"`, `status: "updated_in_place"`, stating clearly which Domain and Subdomain were updated) + `<aura_phase1_domains>` (with the **exact same Domain `id`s**) + `<aura_action>{"intent":"conversation"}</aura_action>`.

### 3.7 `PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt.ts` (Read-Only Phase 1 Report Prober)
- **Input State:**
  - Active Phase 1 Domain Report(s) JSON (`existingDomains`) + Textbook heading index + Syllabus context
  - Teacher's question in `userPrompt` (e.g., *"Why is Chapter 3 marked as out of scope?"*, *"Which textbook sections cover Domain 2?"*).
- **4 Diagnostic Probe Categories Handled:**
  1. **Classification Rationale Probe:** Explaining why a specific Chapter or Subdomain was placed in `alignedScope` (`aligned`), `missingScope` (`upgrade` / `add_from_textbook` / `synthesize`), or `outOfScope` (`drift` / `skip`), citing exact Syllabus standards, Textbook `[id: fileId:position]` coordinates, and `auditDetails`.
  2. **Textbook Coverage & Coordinate Lookup:** Listing which Textbook sections (`[id: fileId:position]`) support a given Domain or Subdomain and summarizing their `sections` breakdown.
  3. **Pedagogical Quality & Deficit Explanation (`Existing` Outline):** Explaining why an existing chapter was flagged for `upgrade` (e.g., showing which Bloom cognitive rungs or `"I know..."` prerequisites are missing in `auditDetails`).
  4. **What-If / Tradeoff Consultation:** Advising the teacher on the curriculum balance or prerequisite impact of keeping vs. skipping an `outOfScope` item, and reminding them how they can instruct an edit if they decide to change it.
- **Model Execution Task (Read-Only Contract):**
  1. Ground every statement in the active `existingDomains` JSON, Uploaded Syllabus benchmarks, and Textbook `[id: fileId:position]` coordinates.
  2. Frame pedagogical explanations in clear, teacher-friendly language (categorical match, cognitive depth/DOK, syllabus omission, or curriculum unburdening).
  3. **Read-Only Output Rule:** Emit `<aura_message_bubble>` (`mode: "feedback_chat"`, `status: "answered"`) + `<aura_action>{"intent":"conversation"}</aura_action>` only, without emitting `<aura_phase1_domains>` so the active Phase 1 report remains untouched.

---

## 4. Validation & Fallback Strategy for Low-Parameter / Quantized Models

1. **Dual-Envelope & Legacy Fallback Parser (`src/utils/engineRequestHandler.ts`):**
   - **Primary path:** `parsePhase1MessageBubble(rawReply)` parses `<aura_message_bubble>` into structured Markdown (`heading`, `overview`, `highlights`, `nextActionPrompt`), and `parseOutlinePhase1Domains(rawReply)` parses `<aura_phase1_domains>`.
   - **Fallback 1 (Missing `<aura_message_bubble>`):** If a small model emits `<aura_phase1_domains>` with plain prose instead of `<aura_message_bubble>`, use the stripped prose; if the stripped prose is empty or < 20 chars, deterministically synthesize the Phase 1 summary bubble from the parsed `phase1Domains` array (`formatDeterministicPhase1Bubble(phase1Domains)`).
   - **Fallback 2 (Code-Fenced JSON instead of `<aura_phase1_domains>`):** `parseOutlinePhase1Domains` matches both `<aura_phase1_domains>...</aura_phase1_domains>` and fenced ` ```json { "domains": [...] } ``` ` blocks, and `stripAuraActionBlock` strips both so raw JSON never leaks into the chat bubble.
   - **Fallback 3 (Malformed JSON Repair & Deterministic Stats Override):** `sanitizeLlmJsonString` strips markdown fences, repairs unescaped literal newlines inside strings, removes trailing commas before `}` or `]`, normalizes `action` enums if a small model omits or misspells `action` (defaulting `alignedScope` items to `"aligned"`, `missingScope` items to `"upgrade"` when `auditDetails` is present or `"add_from_textbook"` when `coordinates` is non-empty or `"synthesize"` otherwise, and `outOfScope` items to `"drift"` when `path` starts with `"units"` or `"skip"` otherwise), and **always recomputes `stats.aligned`, `stats.missing`, `stats.outOfScope`, and `stats.warningsCount` from the actual parsed array lengths** so UI badges are 100% accurate even if the model miscounted.
   - **Fallback 4 (Auto-Retry on Missing `<aura_phase1_domains>` During Input Execution):** In `EnginePage.tsx`, if an active Phase 1 Input turn (`!phase1Completed` with Syllabus + Approved Textbook ready) returns 0 parsed domains, `replyInChat` automatically performs one targeted follow-up call instructing the model to emit the `<aura_phase1_domains>` block for the domains it identified.
2. **In-Place Edit Identity Preservation (`Phase1_Edit_Prompt`):**
   - When updating a Phase 1 Domain report in Feedback Edit mode, `mergeEditedPhase1Domains(existingDomains, incomingDomains, focusedDomainId)` matches by `id`, `unitId`, or normalized `title` (and falls back to `focusedDomainId` when a small model returns a single edited Domain object with a generic id like `"domain-1"`). Even if a small model only returns the 1 edited Domain inside `<aura_phase1_domains>` instead of all $N$ Domains, the other $N - 1$ Domains are preserved in place in their original order and never lost or duplicated!

---

## 5. Sequential Execution Roadmap (Next Step After Plan Approval)

1. **Step 1 — Populate `src/utils/OutlinePrompts/Framework/shared.ts`:**
   - Implement the 3 pre-Phase-1 input gate prompts (Syllabus gate, Marked/Source textbook permission gate, No textbook gate), shared positive-constraint constants, and deterministic bubble formatters (`parsePhase1MessageBubble`, `formatDeterministicPhase1Bubble`).
2. **Step 2 — Populate `src/utils/OutlinePrompts/Framework/promptCatalogue.ts`:**
   - Define `OutlinePromptCatalogueEntry` and register all Outline prompt descriptors (with complete Phase 1 entries for `Input/Empty`, `Input/Existing`, `Feedback/PhaseEdits`, and `Feedback/PhaseChats`).
3. **Step 3 — Populate `src/utils/OutlinePrompts/Framework/OutlineHandler_Prompt.ts`:**
   - Implement `resolveOutlinePhase1Route` (deterministic classifier for Input Empty, Input Existing, Feedback Edit, and Feedback Chat) and `buildOutlineHandlerPrompt` (LLM classifier prompt with `<aura_outline_route>` JSON output).
4. **Step 4 — Populate `src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase1_Prompt.ts`:**
   - Author the 7-block greenfield Phase 1 prompt with the dual-output contract (`<aura_message_bubble>` + `<aura_phase1_domains>`) and minimal few-shot exemplar.
5. **Step 5 — Populate `src/utils/OutlinePrompts/PhasesMode/Input/Existing/Phase1_Prompt.ts`:**
   - Author the 7-block Tri-Source Reconciliation & Audit Phase 1 prompt with `auditDetails`, permanent ID preservation rules, and dual-output exemplar.
6. **Step 6 — Populate `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt.ts`:**
   - Author the 7-block in-place Phase 1 Domain report editor prompt + `mergeEditedPhase1Domains` helper so partial single-domain edits merge cleanly without duplicating cards.
7. **Step 7 — Populate `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt.ts`:**
   - Author the 7-block read-only Phase 1 Domain report prober prompt.
8. **Step 8 — Wire Phase 1 Routing & Parser Support (`outlinePrompt.ts` & `engineRequestHandler.ts`) + Unit Tests:**
   - Connect Phase 1 in `outlinePrompt.ts` to delegate to the new `OutlinePrompts` Phase 1 modules, wire `<aura_message_bubble>` parsing/stripping and deterministic bubble fallback in `engineRequestHandler.ts`, and verify with unit tests in `tests/engineContextLookup.test.mjs` and `tests/outlineReportSummary.test.mjs`.
