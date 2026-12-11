# Questions & Equations (LaTeX) — Authoring & Rendering Guide

This document explains how math / equations are written into questions and how they
are rendered across AuraOCE. It covers the delimiter syntax, where it works, and the
implementation so future changes stay consistent.

---

## 1. TL;DR for authors & AI

You do **not** need a special field or a different input box. Every question box is a
plain text input. To show math, just embed LaTeX inside the text using any of these
delimiters:

| Purpose        | Delimiters          | Example                          |
| -------------- | ------------------- | -------------------------------- |
| Inline math    | `$ … $`             | `What is $x^2 + 1$ equal to?`    |
| Inline math    | `\( … \)`           | `Use \(a^2 + b^2 = c^2\).`       |
| Display math   | `$$ … $$`           | `Evaluate $$\int_0^1 x\,dx$$`    |
| Display math   | `\[ … \]`           | `Then \[E = mc^2\]`              |

Both delimiter styles are supported everywhere — pick whichever you prefer. The AI can
emit either; standard `$…$` / `$$…$$` is what it produces by default.

Existing text formatting still works alongside math:

- `{braced text}` → **bold**
- (StepWise only) `%Bold%…%Bold%`, `%Underline%…`, `%Highlight,#ffd…%…`, `%Pill%…`,
  `%strikethrough%…` inline tag markers.

### Currency is safe
A lone dollar amount is **not** treated as math. `"It costs $5 and $10"` renders as-is.
The parser follows pandoc's rule: an opening `$` must not be followed by whitespace, and
a closing `$` must not be preceded by whitespace nor immediately followed by a digit. So
`"$20 but $a=2$ here"` renders only `a=2` as math and leaves `$20` alone. If you ever hit
an edge case, use the unambiguous `\( … \)` / `\[ … \]` form.

### Invalid LaTeX never disappears
If a formula fails to parse, the raw source text (with its delimiters) is shown instead
of throwing or rendering blank — so a typo is visible and fixable, not silently lost.

---

## 2. Where equations render

No data-model change was made. All content is still plain strings — LaTeX simply lives
inside them. Coverage is **comprehensive**: not just questions, but every user-authored
content string displayed across the cartridges and question surfaces (overviews,
headings, key words, definitions, worked examples, matching games, glossaries,
assessments, etc.).

### 2.1 Core question previews (via `renderQuestionText`)
Question stem **+ every option + explanation + revealed answers/model answers**:
- Practice Zone — `PracticeDetail.tsx`, `QuestionPreview.tsx` (timed practice)
- Quizzes — `QuizBankPage.tsx`, `QuizStudentReviewPage.tsx`
- Course Work — `ChapterEditor.tsx` question previews
- Student reports — `StudentDetailPage.tsx`

### 2.2 Cartridge question blocks
All four question types render equations in both question text **and** answer parts:

| Type                 | Legacy cartridge | StepWise cartridge | Concept Mapping |
| -------------------- | ---------------- | ------------------ | --------------- |
| Multiple choice      | stem + options   | stem + options     | stem + options  |
| True / False         | stem + options   | stem               | stem + options  |
| Fill in the blank    | stem + word-bank chips + revealed answer | same | same |
| Open ended           | stem (disabled in Legacy) | stem + model answer | stem + AI feedback |
| MCQ gate (pre-quiz)  | stem + options   | stem + options     | gate heading + options |

### 2.3 Full cartridge content coverage (the "everywhere" sweep)
Beyond questions, **every displayed authored string** in the three cartridges now renders
math. Legacy + StepWise use their respective formatters; Concept Mapping uses
`renderQuestionText`.

- **Legacy** (`LegacyCartridge.tsx`, via `renderQuestionText`): overview / intro /
  objectives body + list items, key-word chips + definitions, read-view key words, step
  subheadings, chapter + stage titles, read-gate headings, matching game
  (word / definition / review), glossary, assessment checklist.
- **StepWise** (`StepWiseCartridge.tsx`, via `applyTextFormat`): chapter + stage titles,
  topic headings, key words + glossary, worked-example step titles + final answer,
  guided-practice display (step titles, option chips, selected answers, highlighted
  targets, final answers), assessment checklist. Edit-mode `<input>`/`<textarea>`
  bindings are intentionally left raw so authoring still works — math shows in the
  preview.
- **Concept Mapping** (`ConceptMappingCartridge.tsx`, via `renderQuestionText`): slots
  (value / explanation / emphasis), concept pills, mapped examples
  (sentence / explanation / syntax rule), word chips, step-wise
  sentences / comments / results, check-your-understanding, bullets, glossary, key words,
  matching game, lesson titles, self-check items.

> **Native `<select>` limitation:** fill-in-the-blank dropdown `<option>` items are native
> HTML and cannot render formatted math/HTML — they show raw word text. The word-bank
> chips above the sentence and the revealed answer *do* render math. **Do not put
> equations in blank dropdown choices** — keep those as plain words. This is a browser
> constraint, not a stylable one.

### 2.4 Intentionally left raw (do not "fix")
- Authoring `<input>` / `<textarea>` `value=` / `onChange` bindings (you type LaTeX; it
  renders in the preview, not in the edit box).
- Native `<select>` / `<option>` text (see limitation above).
- HTML attributes: `title=`, `alt=`, `placeholder=`, `aria-*`, `href=`, `src=`,
  `className`, `style`.
- Numbers, scores, indices, timers, percentages, dates, keys.
- Hardcoded English UI chrome / fixed labels.

---

## 3. Implementation

### 3.1 Shared renderer — `src/app/utils/questionText.tsx`
`renderQuestionText(text)` is the single source of truth used by every non-StepWise
surface. It:
1. Fast-paths plain text (no `$` or `\`) — only `{bold}` handling.
2. Splits the string on the math regex, rendering each math run with KaTeX and each
   plain run through the `{bold}` splitter.
3. Uses `katex.renderToString(tex, { displayMode, throwOnError: true, output: 'html' })`
   inside a `try/catch`; on failure it returns the raw source.

Display math is wrapped in `block my-2 text-center overflow-x-auto`; inline math in
`inline`.

### 3.2 StepWise renderer — `applyTextFormat` in `StepWiseCartridge.tsx`
StepWise has its own richer inline formatter for `%tag%` markers. To add math without
disturbing that engine, `applyTextFormat` was split in two:
- `applyTextFormat(input)` — **math-aware entry point.** Splits on the math regex,
  renders math with KaTeX (`renderStepMath`), and routes each non-math run to
  `applyTagFormat`.
- `applyTagFormat(input)` — the original `%tag%` / `{bold}` engine (renamed). Its
  recursive inner-span call goes back through `applyTextFormat`, so math works inside
  formatting tags too.

### 3.3 The math regex (shared shape)
```
/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?!\s)((?:\\\$|[^$])+?)(?<!\s)\$(?!\d)/g
```
Alternation order matters — display forms (`$$…$$`, `\[…\]`) are matched before inline
forms (`\(…\)`, `$…$`) so the greedier display delimiters win. Capture groups:
1 = `$$` body, 2 = `\[ \]` body, 3 = `\( \)` body, 4 = `$ $` body. A match is display mode
when group 1 or 2 is set.

### 3.4 KaTeX assets
- Package: `katex@0.18.7` (+ `@types/katex`) — already installed.
- Stylesheet: `@import 'katex/dist/katex.min.css';` already present in
  `src/styles/index.css`. **Required** — without it math renders unstyled. Do not remove.
- StepWise also keeps a separate `LatexRenderer` component (dynamic import + MathJax
  fallback) used for full standalone equation blocks; that is independent of the inline
  `renderStepMath` path added here.

---

## 4. Extending to a new surface
When adding a new place that displays question/answer text:
1. Import `renderQuestionText` from `../utils/questionText` (or `applyTextFormat` inside
   StepWise).
2. Replace `{someText}` with `{renderQuestionText(someText)}`.
3. Do **not** use it inside a native `<option>` — those can't render HTML.
4. No schema/prompt changes are needed; LaTeX already lives in the stored string.

---

## 5. Quick test cases
| Input                              | Rendered                          |
| ---------------------------------- | --------------------------------- |
| `What is $x^2+1$?`                 | inline formula                    |
| `Evaluate $$\int_0^1 x\,dx$$`      | centered display formula          |
| `Use \(a^2+b^2\) and \[E=mc^2\]`   | inline + display                  |
| `It costs $5 and $10`              | plain text (no math)              |
| `price $20 but $a=2$ here`         | only `a=2` as math                |
| `\sqrt{` (broken)                  | raw source shown, no crash        |
