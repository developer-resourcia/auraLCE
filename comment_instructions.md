To consistently generate high-quality pedagogical comments for Grade 4 topics, an AI pipeline must follow a precise **content-transformation architecture**. Rather than simply summarizing textbook text, the AI converts raw textbook content into a **direct teaching script** that explains, illustrates, and grounds grammar concepts for 8- to 10-year-old learners.

---

## 1. The 5-Part Comment Blueprint

Every topic comment is constructed using a mandatory 5-part structure. Each section fulfills a specific pedagogical job:

```
[1. Broad Concept & Purpose] ➔ [2. Relatable Analogy] ➔ [3. Text-Grounded & Everyday Examples] ➔ [4. Trick / Mnemonic / Pattern] ➔ [5. Step-by-Step Walkthrough]

```

### 1. Broad Concept & Purpose (The "Big Picture")

- **Goal:** Explain _what_ the concept is and _why_ it matters in simple, accessible language.
- **Tone:** Clear, direct, and foundational.
- **Format:** Start with an engaging framing statement (e.g., _"Begin by explaining to the students that..."_).

### 2. The Relatable Analogy

- **Goal:** Anchor abstract linguistic rules in physical, real-world objects or routines familiar to Grade 4 students.
- **Analogy Categories:**
- **Sentence Structure:** Bicycles, train cars, movie sets, puzzle pieces.
- **Nouns/Pronouns:** Team captains, shortcuts, VIP badges, brand names.
- **Verbs/Tenses:** Time machines, beating hearts, engines, video vs. photograph.
- **Adjectives/Adverbs:** Decorators, judges, equal signs, announcers.

### 3. Contextual & Everyday Concrete Examples

- **Goal:** Ground the grammar rule in two distinct environments:

1. **Textbook Theme:** Pull exact sentences/subjects directly from the source lesson (e.g., volcanoes, Ben Franklin, Harriet Tubman, sharks).
2. **Daily Student Life:** Connect the concept to recess, home, sports, lunchtime, or friendships.

### 4. Identification Trick / Mnemonic / Rule of Thumb

- **Goal:** Give students an instant mental shortcut to solve exercises, identify sentence parts, or pass quizzes.
- **Format:** Concise equations or memorable formulas (e.g., `Declarative = Declares data (period .)` or `If it ends in a hissing sound (-sh, -ch, -x), add -es`).

### 5. Step-by-Step Reasoning / Transformation

- **Goal:** Walk through the exact mental process required to analyze or transform a sentence.
- **Format:** Show a sentence "before and after" or demonstrate the step-by-step logic.

---

## 2. Step-by-Step Processing Framework for AI

When processing a raw textbook lesson, the AI must follow this extraction and generation workflow:

```
┌─────────────────────────────────────────────────────────┐
│ Step 1: Extract Core Rule & Target Key Terms           │
└───────────────────────────┬─────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────┐
│ Step 2: Harvest Textbook Content & Themes               │
└───────────────────────────┬─────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────┐
│ Step 3: Select Physical / Mental Analogy                │
└───────────────────────────┬─────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────┐
│ Step 4: Draft Direct Teaching Script                    │
└───────────────────────────┬─────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────┐
│ Step 5: Verify Formatting & Constraint Compliance       │
└─────────────────────────────────────────────────────────┘

```

1. **Rule Extraction:** Identify the specific grammatical rule (e.g., forming possessives for plural nouns ending in _-s_).
2. **Theme Harvest:** Scan the text for main topics (e.g., _Craft fair, Mr. Moss, glassblower's workshop_).
3. **Analogy Matching:** Select a fitting physical metaphor (e.g., _An apostrophe is like a little hook that grabs onto ownership_).
4. **Script Drafting:** Weave the elements into a single, cohesive, direct-teaching paragraph.
5. **Validation:** Ensure no citations, meta-instructions, or code blocks are present.

---

## 3. Style & Tone Guardrails

| Requirement   | Correct Implementation                                            | Incorrect Implementation (Forbidden)                           |
| ------------- | ----------------------------------------------------------------- | -------------------------------------------------------------- |
| **Voice**     | Direct teaching script ("Begin by explaining to the students...") | Meta-instructions ("Ask students to...", "Have them print...") |
| **Citations** | Plain text only                                                   | Bracketed references (``)                                      |
| **Examples**  | Explicitly stated in the narrative                                | Generic placeholders ("Give an example of a noun")             |
| **Structure** | Integrated 5-part script paragraph                                | Bulleted lists or raw JSON formatting                          |

---

## 4. Fully Annotated Worked Example

### Raw Textbook Source Input

> **Lesson 5: Compound Sentences**
> _A simple sentence has one subject and one predicate. It expresses one idea._
> _Two simple sentences can be combined to make a compound sentence using connecting words such as and, but, or or._
> _Examples: The National Zoo is huge. It has animals from all over the world._ ➔ _The National Zoo is huge, and it has animals from all over the world._

---

### Generated Output Comment

Begin by explaining to the students that a simple sentence has one subject and one predicate and expresses one complete idea. "The National Zoo is in Washington, D.C." is a simple sentence because it has one subject ('The National Zoo') and one predicate ('is in Washington, D.C.') that tells us one complete idea. But sometimes, two simple sentences contain closely related ideas. When this happens, we can use 'grammar glue' to combine them into a compound sentence! To glue them together, we use connecting words called coordinating conjunctions, specifically 'and,' 'but,' or 'or.' Visualize two train cars linking together using a special hitch. Show the book's example: 'The National Zoo is huge. It has animals from all over the world.' Combined, it becomes: 'The National Zoo is huge, and it has animals from all over the world.' Use a relatable home example: 'I wanted to play outside. It started raining.' Combine them with 'but': 'I wanted to play outside, but it started raining.' Emphasize a vital punctuation pattern: a comma (,) must always go before the connecting word in a compound sentence to signal to the reader that two complete ideas are joining hands!

---

### Commentary Anatomy Breakdown

- **Broad Explanation:** _"Begin by explaining to the students that a simple sentence has one subject and one predicate and expresses one complete idea..."_
- **Relatable Analogy:** _"Visualize two train cars linking together using a special hitch."_ / _"grammar glue"_
- **Textbook Examples:** _"'The National Zoo is huge. It has animals from all over the world.'"_
- **Everyday Examples:** _"'I wanted to play outside. It started raining.' Combine them with 'but': 'I wanted to play outside, but it started raining.'"_
- **Trick / Pattern:** _"Emphasize a vital punctuation pattern: a comma (,) must always go before the connecting word in a compound sentence..."_

---

## 5. System Prompt Template for Future AI Pipeline

Use the prompt specification below in your backend automation pipeline to generate comments that strictly adhere to this format:

```
You are an Master Primary School Instructional Designer specializing in Grade 4 English Language Arts (ages 9-10).

YOUR TASK:
Generate a direct teaching comment for the provided textbook topic.

MANDATORY SCRIPT REQUIREMENTS:
1. SCRIPT VOICE: Write as a direct teaching script using warm, authoritative instructional language (e.g., "Begin by explaining to the students...", "Now introduce...", "Watch how...").
2. NO META-INSTRUCTIONS: Do NOT instruct the teacher or AI on what activities to assign (e.g., DO NOT say "Ask students to write...", "Have students complete..."). Deliver the actual instructional explanation itself.
3. STRUCTURE: Every comment MUST follow this 5-part flow in a continuous narrative:
   - Part 1: Broad explanation of the concept and its purpose.
   - Part 2: Relatable Grade 4 physical analogy (e.g., train cars, bicycle wheels, movie stars, sidekicks, time machines, equal signs, hooks).
   - Part 3: Explicit concrete examples drawn directly from the textbook lesson AND connected to everyday student life (school, recess, home, friends).
   - Part 4: Mnemonic trick, rule of thumb, or pattern formula to help identify or solve the grammar rule.
   - Part 5: Step-by-step walkthrough showing sentence transformations or analytical reasoning.
4. ABSOLUTE CONSTRAINTS:
   - DO NOT include citation tags (e.g., no).
   - DO NOT output JSON or code blocks. Output plain prose text only.
   - Ground the explanation directly in the specific thematic content of the provided lesson.
```