# DISTRACTOR GENERATION PRINCIPLES FOR MULTIPLE-CHOICE QUESTIONS

**Source:** Semere Kiros Bitew, Johannes Deleu, Chris Develder, & Thomas Demeester (2023), *Distractor Generation for Multiple-Choice Questions with Predictive Prompting and Large Language Models* (Distilled for AI Item & Distractor Engineering)

---

## 1. The 4-Class Distractor Quality Audit Rubric

Every candidate distractor (incorrect option) generated for a Multiple-Choice Question must be evaluated against the four-level teacher quality rubric. **Only Class 2 ("Good Distractor") is permitted in final items:**

1. **Class 1 — True-Answer Overlap (REJECT IMMEDIATELY):**
   - The distractor partially, conditionally, or completely overlaps with the correct answer key.
   - *Fix:* Replace any distractor that could be defended as correct under a reasonable reading of the stem.
2. **Class 2 — Good Distractor (REQUIRED FOR ALL INCORRECT OPTIONS):**
   - The distractor is contextually plausible, belongs to the exact same grammatical or semantic category as the answer key, targets a genuine learner misconception or error pattern, and is suitable for immediate classroom or assessment use.
3. **Class 3 — Poor Distractor (REJECT & UPGRADE):**
   - The distractor is superficially on-topic, but can be easily ruled out by testwise students without genuine mastery of the target concept (e.g., due to implausible magnitude, mismatched tone, or obvious irrelevance).
   - *Fix:* Anchor the distractor in a specific cognitive error, partial calculation, rule overgeneralization, or closely related competing concept.
4. **Class 4 — Nonsense Distractor (STRICTLY FORBIDDEN):**
   - The distractor is out of context, belongs to the wrong syntactic/grammatical class, or acts as random semantic filler.

---

## 2. Critical Distinction: Language/Grammar Distractors vs. General/Factoid Distractors

Empirical evaluation across teachers shows that zero-shot LLMs fail nearly **twice as often** on **Language/English Grammar distractors** compared to **General/Factoid subjects** (Science, Biology, History, Geography) unless explicitly constrained to the target paradigm.

### A. English Grammar & Language Learning — The Paradigmatic Distractor Rule
* **Why Zero-Shot Prompting Fails in Grammar:**
  - When completing or analyzing a sentence stem, unconstrained LLMs default to generating *semantically plausible phrases* rather than *grammatically competing forms*.
  - *Example Stem:* `"They don't speak English and cannot make ___ understood."` (Correct Answer: `themselves`)
  - *Zero-Shot Failure (Nonsense Distractors):* `["any sense", "a sentence", "appropriate gestures", "complete thoughts"]` — these change the meaning into random noun phrases instead of testing reflexive pronouns.
  - *Paradigm-Aligned Success (Good Distractors):* `["them", "us", "themself", "theirself"]` — every distractor stays strictly within the **pronoun / reflexive morphology paradigm**, directly testing whether the student can distinguish reflexive pronouns from object pronouns (`them`, `us`) and non-standard reflexive formations (`themself`, `theirself`).
* **Mandatory Rule for English Grammar Distractors:**
  1. **Target Identification / Classification Stems** (e.g., identifying the part of speech, clause type, grammatical function, or sentence type of a `{bracketed}` target):
     - All 4 options must be **co-level grammatical categories** from the same taxonomy (e.g., `["Declarative sentence", "Interrogative sentence", "Imperative sentence", "Exclamatory sentence"]` or `["Adverb of manner", "Adjective", "Preposition", "Conjunction"]`).
  2. **Usage / Inflection / Sentence Transformation Stems**:
     - All 4 options must vary **only the target grammatical feature** (e.g., verb tense/aspect, subject-verb agreement, pronoun case, punctuation placement, or clause connector) while keeping the surrounding lexical content parallel.

### B. General Subjects (Science, Math, History, Geography) — The Ontological Peer Rule
* **Why General/Factoid Distractors Succeed:**
  - In factual, conceptual, and quantitative domains, effective distractors are **ontological peers (co-hyponyms)** or **procedural near-misses** that share the exact unit, category, and syntactic form of the correct answer.
  - *Example:* If the correct answer is a European capital (`Brussels`), strong distractors are peer cities in the same region or country (`Ghent`, `Antwerp`, `Amsterdam`) — never unrelated nouns or countries.
* **Mandatory Rule for General Subject Distractors:**
  1. **Conceptual / Factual Stems:** All 4 options must belong to the same domain ontology (e.g., four cell organelles, four states/processes of matter, four historical treaties, or four geometric properties).
  2. **Quantitative / Procedural Stems:** Each distractor must correspond to a predictable calculation or procedural mistake (e.g., sign inversion, omitting a conversion step, or applying the adjacent formula).

---

## 3. Domain-Matched Exemplar Anchoring (In-Context Demonstration Principle)

Providing domain-matched structural patterns (separating **English Grammar** item patterns from **General Subject** item patterns) reduces nonsense distractors by more than half:

| Domain Mode | Correct Answer Type | Required Distractor Space |
| :--- | :--- | :--- |
| **English Grammar (`Jake — English Grammar`)** | Grammatical category, syntactic function, punctuation rule, or inflected word/sentence form | Competing categories from the same grammatical rank, or parallel forms reflecting common learner syntax/inflection errors |
| **General Subjects (`Jake — General`)** | Scientific concept, cause-effect principle, mathematical value/expression, or historical/geographic entity | Co-hyponym concepts from the same chapter ontology, inverted cause-effect mechanisms, or step-specific procedural error results |
