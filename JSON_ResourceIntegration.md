# Resource Integration Guide

This document is for the **student-facing app** that reads from the shared `Resources` table. It explains the recent schema change and how to render the new structured-content resources as an interactive "read → activity → assess" experience.

---

## 1. Schema change: `url` → `content`

The `Resources` table no longer has a `url` column. It now has:

| Column    | Type    | Notes                                                                 |
| --------- | ------- | --------------------------------------------------------------------- |
| `content` | `jsonb` | Either a bare URL string **or** a structured chapter object (see §3). |

Everything else (`id`, `chapter_id`, `title`, `description`, `type`, `order_index`) is unchanged.

### Detecting which kind of content you got

```ts
function isUrlContent(content: unknown): boolean {
  if (typeof content === 'string') return /^https?:\/\//i.test(content.trim());
  if (content && typeof content === 'object') {
    // A structured chapter always has at least one of these keys:
    const keys = Object.keys(content as object);
    return !keys.some(k =>
      ['overview', 'objectives', 'introduction', 'key_words',
       'step_by_step_understanding', 'exercise', 'assignment', 'assessment']
        .includes(k)
    );
  }
  return false;
}
```

- **URL content** → keep the existing PDF / link reader exactly as it works today.
- **Structured content** → render the new reader described below.

### Extracting a URL from a JSON wrapper

Some legacy rows may store `{ "url": "https://..." }`. Treat any object whose only meaningful key is `url`/`href`/`src`/`link` as URL content:

```ts
function extractUrl(content: unknown): string | null {
  if (typeof content === 'string' && /^https?:\/\//i.test(content)) return content.trim();
  if (content && typeof content === 'object') {
    for (const k of ['url', 'href', 'src', 'link']) {
      const v = (content as Record<string, unknown>)[k];
      if (typeof v === 'string' && /^https?:\/\//i.test(v)) return v.trim();
    }
  }
  return null;
}
```

---

## 2. The reading experience at a glance

Structured content is a **chapter**, not a document. The student should:

1. **Read** the chapter — overview, introduction, step-by-step understanding, with key words available as glossary chips.
2. **Play** the Key Words matching game (warm-up; unlocks once they reach the bottom of the reading).
3. **Do the Exercise** (formative practice, instant feedback, can retry).
4. **Do the Assignment** (graded — one submission, no answer key shown until submitted).
5. **Tick the Assessment** (self-reflection checklist; completing it marks the resource as "done").

Treat the whole resource as a single linear flow, not separate pages — use a progress bar or stepper at the top and have each section unlock the next.

---

## 3. The `content` shape

```jsonc
{
  "title": "string",
  "overview": ["paragraph", "..."],
  "objectives": ["learner can ...", "..."],
  "introduction": ["paragraph", "..."],
  "key_words": [
    { "word": "Habitat", "definition": "The natural home of a plant or animal." }
  ],
  "step_by_step_understanding": [
    {
      "topic_heading": "What is a Habitat?",
      "bullet_points": ["...", "..."]
    }
  ],
  "exercise": {
    "true_or_false": [{ "question": "...", "answer": "True" }],
    "multiple_choice": [{
      "question": "...",
      "options": { "a": "...", "b": "...", "c": "..." },
      "answer": "b"
    }],
    "fill_in_the_blank": {
      "word_bank": ["...", "..."],
      "questions": [{ "question": "A ___ is ...", "answer": "habitat" }]
    }
  },
  "assignment": { /* same shape as exercise */ },
  "assessment": ["Can you explain ...?", "..."]
}
```

**All keys are optional.** Render only the sections that exist; never crash on a missing key. Arrays may be empty.

---

## 4. Section-by-section design

### 4.1 Header

- Big chapter title from `content.title` (fall back to the row's `title` column).
- Subtitle = `Resources.description`.
- A sticky progress bar showing the five stages: **Read · Key Words · Exercise · Assignment · Assessment**.

### 4.2 Overview & Objectives

- Render `overview` as the opening paragraphs (slightly larger body type).
- Render `objectives` as a callout card titled **"By the end you'll be able to…"** with check-circle bullets. This sets expectations before reading.

### 4.3 Introduction

- A second paragraph block, visually identical to overview but introduced with a small "Introduction" label.

### 4.4 Step-by-step understanding (the "reading")

This is the meat of the chapter. For each item in `step_by_step_understanding`:

- Render `topic_heading` as an `<h3>`.
- Render `bullet_points` as a styled list with a left accent bar.
- Inline-link any word that appears in `key_words` to its glossary entry (hover/tap → small popover showing the definition). This is what makes the reading feel "alive."

End the reading section with a clear divider and a **"You've finished reading — let's play!"** call-to-action that scrolls into the Key Words game.

### 4.5 Key Words — matching game

Use `content.key_words` as game data.

- Two columns (or two stacks on mobile): **Words** on the left, **Definitions** on the right, both shuffled.
- Tap a word, then tap a definition (or drag-and-drop on touch). Correct match → both tiles snap together and turn green. Wrong → shake + brief red flash, both reset.
- Show a small counter: `3 / 8 matched`.
- When all matched, reveal an unlock animation and a button **"Start Exercise →"**.
- If there are fewer than 3 key words, skip the game and just show a glossary card (a matching game with 2 pairs is boring).

### 4.6 Exercise (formative, retry allowed)

Render all three sub-sections if present, in this order: **True/False → Multiple Choice → Fill in the Blank**.

- **True/False**: each question is a card with two big buttons (True / False). On answer, button turns green/red and the correct answer is highlighted. Show a short "Why?" line if you want to extend later (not in the JSON today — leave a slot).
- **Multiple Choice**: render `options` as labelled radio chips (a, b, c…). On answer, the chosen chip turns green if it matches `answer`, red otherwise; the correct one is always highlighted green after submission.
- **Fill in the Blank**:
  - Render the `word_bank` as draggable/tappable chips at the top.
  - Each question shows the sentence with a blank slot the student drags a chip into (or taps a chip after focusing the blank).
  - Chips can be moved back to the bank or swapped between blanks.
  - On check, correct blanks lock green, wrong blanks shake and clear.

The exercise is **retryable**. Show a "Try Again" button that resets state. A small "Show answers" link is fine here — this is practice, not assessment.

When all questions in the exercise are answered (not necessarily correctly), reveal the Assignment section.

### 4.7 Assignment (graded, single submission)

Same three sub-sections, same UI as the exercise, with these differences:

- **No "Show answers"** link.
- One **Submit Assignment** button at the bottom.
- After submit: lock all inputs, show per-question correct/incorrect colouring, show a score header (`8 / 10 — Great job!`), and post the result back to your gradebook table.
- If the student has already submitted, render in read-only review mode with their previous answers and the correct ones.

### 4.8 Assessment (self-check, marks resource complete)

`content.assessment` is a list of reflective prompts ("Can you explain what a habitat is?").

- Render each as a row with a checkbox/toggle.
- Add the line: **"Tick each one you can honestly say yes to."**
- A **Mark as complete** button at the bottom — enabled only when all are ticked. Clicking it sets the resource's completion record for this student and shows a celebratory state ("Chapter complete!").

This is the *only* action that marks the resource as done. Do not auto-complete based on exercise/assignment scores — the student has to self-affirm.

---

## 5. Progression / gating rules

| Stage          | Unlocks when                                                |
| -------------- | ----------------------------------------------------------- |
| Key Words game | Reader has scrolled past the last `step_by_step` section.   |
| Exercise       | All key-word pairs matched (or skipped if < 3 key words).   |
| Assignment     | Every exercise question has an answer (correct or not).     |
| Assessment     | Assignment has been submitted.                              |
| Complete       | Every assessment item is ticked and "Mark as complete" hit. |

Keep gates **soft** — show locked sections greyed out with a tooltip explaining what unlocks them, rather than hiding them entirely. The student should always see the road ahead.

---

## 6. Visual & UX notes

- One scrollable page, not tabs — the flow is the lesson.
- Use the same palette as the rest of the app; section dividers (overview → reading → game → exercise → assignment → assessment) should be visually distinct so the student feels they're crossing milestones.
- Animate transitions when a section unlocks (slide-down + subtle confetti for completion).
- Mobile-first: tap targets ≥ 44px, no drag-only interactions without a tap fallback.
- Accessibility: every drag interaction must have a keyboard/tap equivalent; colour cues (green/red) must be paired with icons (✓ / ✗) for colour-blind users.

---

## 7. Data you should persist back

For each `(student_id, resource_id)`:

- `key_words_completed_at`
- `exercise_attempts` (array of `{ submitted_at, score, answers }`) — optional, useful for analytics
- `assignment_submission` (`{ submitted_at, score, answers }`) — single record
- `assessment_ticks` (object keyed by item index → boolean)
- `completed_at` (set when "Mark as complete" is pressed)

Schema for these tables is out of scope for this doc — coordinate with the backend team.

---

## 8. Backwards compatibility checklist

- [ ] Reader detects URL vs structured content (§1).
- [ ] URL path still opens the existing PDF/link viewer untouched.
- [ ] Structured path renders all sections that exist, skips ones that don't.
- [ ] No crash if `content` is `null`, an empty object, or a malformed shape — fall back to "This resource has no content yet."
