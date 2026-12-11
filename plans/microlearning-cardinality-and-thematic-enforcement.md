# Micro-Learning Cardinality Enforcement (`> 1` Subdomains & `> 1` Sections Across All Reports) & Low-Model Reliability Plan

## 1. Research Findings: Why Small Models Collapsed to 1 Domain / 1 Subdomain & How Micro-Learning Fixes It

### 1.1 Pedagogical & Curriculum Research on Micro-Learning Granularity
1. **Micro-Learning Decomposition Theory (Hug 2005; Dolasinski & Reynolds 2020)**:
   - Micro-learning architectures succeed by unpacking macro curriculum strands into **multiple discrete, bite-sized thematic units** rather than bundling an entire strand into one monolithic block.
   - Each tier in the curriculum tree must act as a **progressive thematic unpacker**:
     - **Domains (`>= 2` across a multi-strand syllabus)**: Distinct macro themes / syllabus strands.
     - **Subdomains (`> 1`, i.e. `2 to 6` per Domain)**: Distinct micro-learning thematic units within the Domain (e.g., under *The Human Body*: Subdomain 1 *The Circulatory System*, Subdomain 2 *The Respiratory System*, Subdomain 3 *The Digestive System*; or under *L'Identité et les Salutations*: Subdomain 1 *Saluer et prendre congé*, Subdomain 2 *Se présenter*, Subdomain 3 *Présenter quelqu'un*).
     - **Sections (`> 1`, i.e. `2 to 5` per Subdomain, Chapter, and Topic card across all reports)**: Bite-sized micro-thematic parts of that Subdomain/Chapter/Topic (e.g., under *The Circulatory System*: Section 1 *The Heart*, Section 2 *The Blood*, Section 3 *The Blood Vessels* — never activity containers like *Dialogue*, *Content*, or *Questions*).
2. **Ausubel's Progressive Differentiation (1968) & Minimum Branching Factor (`k >= 2`)**:
   - In hierarchical curriculum design, differentiating a parent concept into child nodes requires a **minimum branching factor of `k >= 2` (`> 1` child node)**. A `1 -> 1 -> 1` chain (1 Domain -> 1 Subdomain -> 1 Section) provides zero structural differentiation and starves Phase 2 (Units/Chapters), Phase 3 (Topics), and Phases 4–5 (Segments).

### 1.2 Prompt-Engineering Research on Small-Model Cardinality Collapse (`gpt-4.1-mini` / `gemini-2.5-flash-lite`)
1. **Few-Shot Cardinality Anchoring Bias**:
   - Autoregressive small models strongly copy the **exact array length** shown in `[BLOCK 4]` (Schema Contract) and `[BLOCK 5]` (Minimal Few-Shot Exemplar).
   - Previously, `Empty/Phase1_Prompt.ts` and `Existing/Phase1_Prompt.ts` showed **only 1 item** in `"alignedScope": [ { ... } ]` in Block 4 and Block 5, and Phase 3/4 schema templates showed **only 1 item** in `"sections": [{ "title": "...", "items": ["..."] }]`. Small models copied that `length = 1` structural pattern.
2. **Over-Consolidation Instruction Trap**:
   - Telling a small model *"Never create a Subdomain for a narrow heading; consolidate related headings into a single overarching Subdomain"* triggers over-compression: the model merges all syllabus sub-strands into **1 single Subdomain** and **1 single Domain**.
   - Replacing "consolidate into a single overarching Subdomain" with **"Micro-Learning Thematic Unpacking (`> 1` Subdomains per Domain and `> 1` Sections per Subdomain/Card)"** reverses this bias.

---

## 2. 4-Layer High-Enforcement Architecture for `> 1` Subdomains & `> 1` Sections Across All Reports

### Layer 1: Prompt Guardrail Laws (`src/utils/OutlinePrompts/Framework/shared.ts`)

1. **Update `PHASE1_CURRICULUM_AUTHORITY_BLOCK` (`shared.ts`)**:
   - Replace the over-consolidation wording with the **Micro-Learning Thematic Unpacking & Strict `> 1` Cardinality Law**:
     - **Multiple Domains Rule**: Unpack the syllabus into multiple distinct Core Domains (`2 to 8 Domains` matching the syllabus strands/themes; never collapse a multi-strand syllabus into a single Domain).
     - **Strict `> 1` Subdomains Per Domain Rule (`alignedScope.length + missingScope.length >= 2`, i.e., at least 2 to 6 Subdomains per Domain — NEVER 1 Subdomain)**:
       - Every Domain MUST be unpacked into **more than 1 Subdomain (`>= 2` Subdomains)** representing distinct micro-learning thematic topics (e.g., *The Circulatory System*, *The Respiratory System*, *The Digestive System* — or *Saluer et prendre congé*, *Se présenter*, *Présenter autrui*).
       - Even if a syllabus strand or textbook chapter appears compact, decompose its thematic progression into **at least 2 distinct thematic Subdomains** in `alignedScope` / `missingScope`.
     - **Strict `> 1` Sections Per Subdomain Rule (`2 <= sections.length <= 5` on every Subdomain — NEVER 0 or 1 Section)**:
       - Every Subdomain MUST contain **more than 1 Section (`>= 2` micro-thematic `sections`)** breaking that Subdomain into its bite-sized sub-thematics (e.g., under *The Circulatory System*: Section 1 *The Heart*, Section 2 *The Blood*, Section 3 *The Blood Vessels*).
       - Keep the strict ban on activity/modality labels (`Dialogue`, `Conversation`, `Content`, `Reading`, `Vocabulary`, `Grammar`, `Activity`, `Questions`, `Exercises`, `Practice`, `Review`).
2. **Update `PHASE1_CARD_SECTIONS_RULE` (`shared.ts`)**:
   - Explicitly mandate that across **all Outline phase reports** (Phase 1 Subdomains, Phase 2A Subdomains, Phase 2B Chapters, Phase 3 Chapters, and Phase 4 Topics & Chapters), every populated card `sections` array MUST contain **more than 1 section (`sections.length >= 2`, i.e. 2 to 5 thematic sections)**, while preserving the exact substring required by existing contract tests (`Card \`sections\`: the report lists them under the card's Summary as Sections... with \`items\` optional and every title and item a plain string... omit \`sections\` when there is nothing to break down`).
3. **Update `PHASE2_CURRICULUM_STRUCTURE_BLOCK`, `PHASE3_PEDAGOGICAL_CONTENTS_BLOCK`, and `PHASE4_CONTENT_MAPPING_BLOCK` (`shared.ts`)**:
   - Reinforce that:
     - **Phase 2**: Every Unit report card and Chapter card has **`> 1` (`2 to 5`) thematic `sections` per Chapter** (and `>= 2` Chapters per Unit whenever the Domain has `>= 2` Subdomains/Sections).
     - **Phase 3**: Every Chapter card has **`> 1` (`2 to 5`) thematic `topics`** AND **`> 1` (`2 to 5`) `sections`**.
     - **Phase 4**: Every Chapter card and every Topic card has **`> 1` (`2 to 5`) `sections`** summarizing the micro-thematic breakdown under that Chapter and Topic.

---

### Layer 2: Multi-Item `[BLOCK 4]` Schema Templates & `[BLOCK 5]` Few-Shot Exemplars Across Phases 1–4

Eliminate all single-item (`length = 1`) array examples in the prompts so small models never anchor on `1`:

1. **`src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase1_Prompt.ts` & `Existing/Phase1_Prompt.ts` & `Phase1_Edit_Prompt.ts`**:
   - **Block 3**: Add an explicit **MICRO-LEARNING CARDINALITY GATE (MANDATORY `> 1` SUBDOMAINS & `> 1` SECTIONS)**:
     - *"Every Domain MUST contain **at least 2 Subdomains** (`alignedScope.length + missingScope.length >= 2` — NEVER emit only 1 Subdomain in a Domain)."*
     - *"Every Subdomain MUST contain **at least 2 thematic `sections`** (`sections.length >= 2` — NEVER emit 0 or 1 section)."*
   - **Block 5 (Few-Shot Exemplar)**: Update the `<aura_phase1_domains>` exemplar in both `Empty/Phase1_Prompt.ts` and `Existing/Phase1_Prompt.ts` so `alignedScope` explicitly contains **2 distinct Subdomains**, and each Subdomain explicitly contains **2 distinct thematic `sections`**.
   - **Block 7 (Final Output Trigger)**: Add a pre-emission self-check: *"Before emitting `<aura_phase1_domains>`, verify that every Domain has `>= 2` Subdomains (`> 1` Subdomain) and every Subdomain has `>= 2` thematic `sections` (`> 1` Section, zero activity labels like Dialogue/Content/Questions)."*
2. **`src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase2_Prompt.ts`, `Existing/Phase2_Prompt.ts`, `Phase2_Edit_Prompt.ts`**:
   - Verify Block 4 and Block 5 show `>= 2` Chapters and `>= 2` `sections` per Chapter, and add the Block 7 pre-emission check requiring `sections.length >= 2` (`> 1` section) on every Chapter card.
3. **`src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase3_Prompt.ts`, `Existing/Phase3_Prompt.ts`, `Phase3_Edit_Prompt.ts`**:
   - Update Block 4 and Block 7 to explicitly require `topics.length >= 2` (`> 1` topic) AND `sections.length >= 2` (`> 1` section) on every Chapter card.
4. **`src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase4_Prompt.ts`, `Existing/Phase4_Prompt.ts`, `Phase4_Edit_Prompt.ts`**:
   - Update Block 4 and Block 5 so Topic `sections` and Chapter `sections` in Phase 4 reports also contain **`>= 2` sections (`> 1` section)** outlining the micro-thematic breakdown of the mapped content.

---

### Layer 3: Deterministic Parser & Runtime Auto-Expansion Guardrails (`shared.ts` & `engineRequestHandler.ts`)

Even if a tiny model ignores the prompt and emits only `1` Subdomain in a Domain or only `1` Section on a report card, deterministic code in `src/utils/OutlinePrompts/Framework/shared.ts` and `src/utils/engineRequestHandler.ts` will automatically expand it to `>= 2`:

1. **`ensureMinimumTwoSubdomainSections(subdomainTitle: string, rawSections?: ReadonlyArray<EngineOutlineCardSection>, descriptionOrSummary?: string): EngineOutlineCardSection[]` (`shared.ts`)**:
   - Sanitizes any activity/modality titles (`Dialogue`, `Content`, `Questions`) via `sanitizeThematicCardSections`.
   - If `sections.length >= 2`, returns `sections.slice(0, 5)`.
   - If `sections.length === 1`:
     - If `sections[0].items` has `>= 2` items, promotes those items into `2..5` distinct micro-thematic `sections` (each with descriptive sub-items).
     - Otherwise, if `descriptionOrSummary` contains multiple clauses/sentences or comma-separated themes, extracts a second micro-thematic section from `descriptionOrSummary`, or splits `subdomainTitle` into two complementary micro-learning sections (`Core Concepts and Forms of <Title>` and `Contextual Usage and Applications of <Title>`).
2. **`ensureMinimumTwoSubdomainsPerDomain(domain: EngineOutlinePhase1DomainReport): EngineOutlinePhase1DomainReport` (`shared.ts`)**:
   - Checks if a Domain has fewer than 2 active Subdomains (`domain.alignedScope.length + domain.missingScope.length < 2`).
   - **Case A**: `domain.alignedScope.length === 1 && domain.missingScope.length === 0`:
     - Inspects the sole Subdomain `only = domain.alignedScope[0]`.
     - If `only.sections && only.sections.length >= 2`: splits `only.sections` across **2 (or up to `only.sections.length`) distinct Subdomains** in `alignedScope`! Each promoted Subdomain gets one of the complete-thought sections as its `title`, preserves `coordinates` and `path`, and has its own `2..5` micro-thematic `sections` derived from that section's `items` via `ensureMinimumTwoSubdomainSections`.
     - If `only.sections` had `< 2` sections: expands `only` into 2 sequential micro-learning Subdomains (Subdomain 1: foundational concepts/forms of `only.title`; Subdomain 2: contextual applications/interactions of `only.title`), each with `>= 2` thematic `sections`, and updates `domain.stats.aligned` and `domain.stats.topicsCount`.
   - **Case B**: `domain.alignedScope.length === 0 && domain.missingScope.length === 1`:
     - Performs the same deterministic 2-Subdomain split on `domain.missingScope[0]` and updates `domain.stats.missing` and `domain.stats.topicsCount`.
   - Also ensures **every** Subdomain in `alignedScope` and `missingScope` has `sections.length >= 2` via `ensureMinimumTwoSubdomainSections`.
3. **Wire Cardinality Guardrails Across All Phase Reports in `parseAnalyzedChatReply` & Merge Helpers (`engineRequestHandler.ts`)**:
   - **Phase 1 (`parseAnalyzedChatReply`)**: Run `ensureMinimumTwoSubdomainsPerDomain` on every parsed/merged Phase 1 Domain during live Phase 1 turns (`!isPhase1ChatTurn`), guaranteeing **`>= 2` Subdomains per Domain** and **`>= 2` Sections per Subdomain**.
   - **Phase 2A (`parseOutlinePhase2ASubdomains` / `parseAnalyzedChatReply`)**: Ensure `subdomains.length >= 2` and `sd.sections.length >= 2` on live Phase 2A turns.
   - **Phase 2B (`parseAnalyzedChatReply` & `buildDeterministicPhase2FromDomain`)**: Guarantee every Chapter has `sections.length >= 2` (`2..5` sections), and if a Unit was built from a Domain with `>= 2` Subdomains/Sections under Option A/B, guarantee `chapters.length >= 2`.
   - **Phase 3 (`parseAnalyzedChatReply` & `buildDeterministicPhase3FromPhase2Unit`)**: Guarantee every Chapter has `topics.length >= 2` (`2..5` topics) AND `sections.length >= 2` (`2..5` sections).
   - **Phase 4 (`mergeOutlinePhase4TopicIntoReport` & `parseAnalyzedChatReply`)**: Guarantee every Topic and every Chapter in Phase 4 has `sections.length >= 2` (building `>= 2` micro-thematic `sections` from `plannedSegments`, `headers[].commentParts`, or `headers[].content` sentences when only 1 header/segment exists).

---

## 3. Files to Modify

1. `src/utils/OutlinePrompts/Framework/shared.ts`:
   - Update `PHASE1_CURRICULUM_AUTHORITY_BLOCK`, `PHASE1_CARD_SECTIONS_RULE`, `PHASE2_CURRICULUM_STRUCTURE_BLOCK`, `PHASE3_PEDAGOGICAL_CONTENTS_BLOCK`, and `PHASE4_CONTENT_MAPPING_BLOCK`.
   - Add and export `ensureMinimumTwoSubdomainSections` and `ensureMinimumTwoSubdomainsPerDomain`.
2. `src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase1_Prompt.ts` & `Existing/Phase1_Prompt.ts` & `Feedback/PhaseEdits/Phase1_Edit_Prompt.ts`:
   - Add the Micro-Learning Cardinality Gate (`> 1` Subdomains per Domain, `> 1` Sections per Subdomain), update Block 4 & Block 5 exemplars to show `>= 2` Subdomains and `>= 2` Sections per Subdomain, and add the Block 7 pre-emission verification rule.
3. `src/utils/OutlinePrompts/PhasesMode/Input/Empty/Phase4_Prompt.ts` & `Existing/Phase4_Prompt.ts` & `Feedback/PhaseEdits/Phase4_Edit_Prompt.ts`:
   - Update Block 4 and Block 5 so Topic `sections` and Chapter `sections` always have `>= 2` entries (`> 1` section).
4. `src/utils/stageAnalysisPrompts/index.ts` & `src/utils/engineRequestHandler.ts`:
   - Re-export `ensureMinimumTwoSubdomainSections` and `ensureMinimumTwoSubdomainsPerDomain`.
   - Wire `ensureMinimumTwoSubdomainsPerDomain` into `parseAnalyzedChatReply` for Phase 1 domains.
   - Wire `ensureMinimumTwoSubdomainSections` into `mergeOutlinePhase4TopicIntoReport` and `parseOutlinePhase4Mapping` so Phase 4 Topic `sections` and Chapter `sections` always have `>= 2` sections.
5. `tests/engineContextLookup.test.mjs`:
   - Add unit and integration tests verifying:
     - `ensureMinimumTwoSubdomainsPerDomain` expands a 1-Subdomain Domain into `>= 2` Subdomains, each with `>= 2` micro-thematic `sections`.
     - `parseAnalyzedChatReply` enforces `> 1` (`>= 2`) Subdomains and `> 1` (`>= 2`) Sections across Phase 1, Phase 2, Phase 3, and Phase 4 reports.
     - Phase 1–4 prompt builders include the Micro-Learning `> 1` Subdomain and `> 1` Section cardinality gates and multi-item exemplars.
