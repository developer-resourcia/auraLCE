# WRITING EFFECTIVE MULTIPLE-CHOICE QUESTIONS (MCQs)

**Sources:** Trinity College Dublin Academic Practice (2021) & UCD Teaching and Learning Assessment Workbook (Distilled & Aligned for Aura AI Question Generation)

---

## 1. Core Principles & Supported Question Modes

Multiple-Choice Questions (MCQs) objectively and reliably assess learning outcomes across both **Formative (`Practice` — Assessment *for/as* Learning)** and **Summative (`Quiz` — Assessment *of* Learning)** stages. Well-designed MCQs go beyond surface recall to assess comprehension, application, analysis, and evaluation.

### Supported Single-Select Question Modes (70% / 20% / 10% Default Mix)
1. **Standard 4-Option MCQs (Default ~70% of items):**
   - **Best-Answer / Concept-Application:** Requires applying a rule, concept, or principle to a concrete sentence, problem, or scenario (4 options, `correctAnswer: 0..3`).
   - **Scenario / Case / Data-Driven:** Presents a short context, sentence, table, or diagram (`imageUrl`) followed by an analytical question.
   - **Problem / Solution Evaluation:** Asks the learner to judge or critique the accuracy of a worked step, statement, or analysis.
2. **True / False Items (Default ~20% of items):**
   - Presents a clear proposition, rule application, or grammatical/scientific analysis where the learner selects between 2 options (`options: ["True", "False"]`, `correctAnswer: 0 | 1`).
3. **Odd-One-Out Items (Default ~10% of items):**
   - Presents 4 options where 3 share a defining pattern, category, rule, or grammatical function and 1 violates that pattern (`options: ["...", "...", "...", "..."]`, `correctAnswer: 0..3`), framed positively without negative stem traps.

---

## 2. Constructing the Stem, Distractors, and Key

Every MCQ consists of three core elements:
* **The Stem:** Identifies the single question, sentence, scenario, or problem.
* **The Key:** The single, indisputably correct option (`correctAnswer`).
* **The Distractors:** Plausible but indisputably incorrect options designed around authentic learner misconceptions.

### Stem Design Rules
* **Self-Contained Central Idea:** The stem must contain all relevant information needed to answer the question so that a knowledgeable learner can anticipate the correct answer before reading the options.
* **Concise, Student-Friendly Language:** Maintain the primary body of text in the stem rather than repeating long phrases across the options. Move any shared starting words (e.g., repeated prepositions or clauses) into the stem.
* **Single Question per Stem:** Never combine multiple unrelated questions in one stem.
* **Avoid Negative Stems:** Avoid `NOT`, `EXCEPT`, or double negatives in stems or options, which test logic-parsing rather than content mastery.
* **Grammatical Consistency:** Ensure the stem does not unintentionally leak the correct answer through grammatical cues (such as `a` vs. `an` or singular vs. plural agreement).
* **Cultural & Contextual Inclusivity:** Avoid obscure regional brand names or culturally inaccessible references.
* **Independence Across Items:** Construct every question independently so that the stem or options of one question never provide context or answers to another question in the same set.

### Distractor & Key Design Rules
* **Plausibility via Common Misconceptions:** Every distractor must be viable and appealing to a learner who holds a specific misconception, partial understanding, or procedural error—never use joke or obviously absurd options (e.g., *Batman* or *Dora the Explorer* in a DNA question).
* **Length, Complexity, and Grammatical Parity:** Keep the key and all distractors comparable in length, grammatical structure, and level of precision. Do not make the correct option noticeably longer, more detailed, or more heavily qualified than the distractors.
* **Zero Overlap:** Ensure options are mutually exclusive; numerical or conceptual ranges must never overlap in a way that makes more than one option defensible.
* **No Lexical Clues ("Clang Associations"):** Avoid repeating a distinctive word from the stem exclusively inside the correct option.
* **Forbidden Meta-Options:** Never use *"All of the above"*, *"None of the above"*, or opinion/trick options.
* **Randomized Key Position:** Distribute `correctAnswer` indices evenly across the question set so the correct answer does not favor a single position.

---

## 3. Strategies for Assessing Higher-Order Thinking (Bloom's Taxonomy)

### Bloom's Revised Cognitive Verbs for Stem & Task Framing
* **Remember (Level 1 — Recall Facts & Basic Concepts):**
  - *Skills:* Define, identify, label, list, state, recognize.
* **Understand (Level 2 — Explain Ideas or Concepts in Own Words):**
  - *Skills:* Classify, describe, explain, interpret, predict, summarize, translate, distinguish examples from non-examples.
* **Apply (Level 3 — Use Information in New Situations):**
  - *Skills:* Execute, implement, solve, compute, use, demonstrate, apply a rule or formula to an unseen instance.
* **Analyze (Level 4 — Draw Connections & Determine Internal Relationships):**
  - *Skills:* Differentiate, organize, relate, compare, contrast, examine, infer from data/tables/sentences.
* **Evaluate (Level 5 — Justify a Stand or Decision Using Criteria):**
  - *Skills:* Appraise, critique, judge, defend, assess logical consistency or validity of a proposed solution.

### Four Proven Techniques to Elevate Cognitive Rigor
1. **Use Superficially Similar Peer Distractors:**
   - Require fine-grained discrimination among closely related peers (e.g., four scientists in the same field, four grammatical categories of the same rank, or four stages of a process).
2. **Paraphrase & Use Novel Stimuli (Never Regurgitate Notes):**
   - Never copy definitions verbatim from the textbook/lesson. Present novel sentences, unseen numerical values, or unfamiliar scenarios that require genuine transfer.
3. **"Flip" the Concept and the Example (Concept-Flipping):**
   - Instead of asking for the definition of a term, present a concrete classroom/real-world practice or example in the stem and ask the learner to identify the underlying concept or principle:
   - *Lower-Order (Definition Lookup):* `"What is formative assessment?"` $\rightarrow$ `["Assessment of learning", "Assessment for learning", ...]`
   - *Higher-Order (Concept-Flipped Scenario):* `"In which assessment context does a teacher use a mid-lesson 'think-pair-share' activity to adjust instruction?"` $\rightarrow$ `["Summative", "Formative", "Diagnostic", "Interim"]`
4. **Evaluate a Putative Student Response or Worked Step:**
   - Present a short student explanation, grammatical analysis, or worked solution in the stem and ask the learner to diagnose its accuracy or identify the exact step/reason where it succeeds or fails.

---

## 4. The 11-Point Post-Generation MCQ Editing & Verification Checklist

Before finalizing any generated MCQ, verify all 11 criteria:
1. **Outcome Alignment:** Does the item directly assess a specified learning outcome or topic from the chapter?
2. **Grade-Level Appropriateness:** Is the item neither trivial nor beyond the required curriculum scope for the target class?
3. **Cognitive Level Match:** Does the item genuinely require the intended cognitive process (Recall, Comprehension, Application, Analysis, or Evaluation)?
4. **Indisputable Key & Stem:** Are the stem and the designated `correctAnswer` 100% factually and pedagogically accurate?
5. **Complete Stem Problem:** Does the stem state a complete, self-contained task without requiring the learner to read the options just to figure out what is being asked?
6. **Zero Stem Clutter:** Is every word in the stem necessary, with no leading or distracting fluff?
7. **Plausible Distractors:** Will every distractor appear reasonable to a learner who has not yet mastered the concept?
8. **Indisputably Incorrect Distractors:** Is every distractor 100% defensibly wrong under all reasonable interpretations of the stem?
9. **Mutually Exclusive Options:** Are all options free of numerical, logical, or semantic overlap?
10. **Zero Testwise Clues:** Are the options free of length disparities, grammatical mismatches, repeated stem keywords, and double negatives?
11. **Pertinent Visuals (When Used):** If an image/diagram (`imageUrl`) is referenced, is it clear and essential to answering the question?
