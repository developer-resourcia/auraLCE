# Question Text Formatting Reference

This document describes **every formatting syntax accepted in question text** across the app,
so it can be embedded into an authoring/AI-generation prompt.

All formatting lives **inside the plain text string** — there is no separate schema, field,
or flag. Authors (or the AI) simply embed the delimiters below directly in the text.

Rendering is performed by a single shared renderer, `renderQuestionText`
(`src/app/utils/questionText.tsx`), which uses **KaTeX** for math and a lightweight rule for
bold. The KaTeX stylesheet is imported globally, so no extra setup is required.

---

## 1. Where formatting applies

The same renderer is used for **all** student-facing question content, so the syntax below
works identically in every one of these fields and surfaces:

**Fields**
- Question text
- Every answer option (multiple choice)
- Explanations / feedback

**Surfaces (all standardized)**
- Practice zone (question player + list previews)
- Quizzes (preview, quiz bank, student review)
- Learn / lesson player — in-lesson questions **and** the placement (skip-ahead) test
- Objective presentation frame (projector view)
- Cartridges (Legacy, Step-Wise, Concept-Mapping) and student detail

> Note: the quiz **author/editor** screens intentionally show the raw source in text areas
> (so you can edit the delimiters). Everything a student actually *sees* is rendered.

---

## 2. Supported formatting

There are exactly three families of syntax: **bold**, **inline math**, and **display math**.
Anything that is not one of these passes through unchanged as plain text.

### 2.1 Bold — `{braced text}`

Wrap text in curly braces to make it **bold**.

| You write | Renders as |
|-----------|------------|
| `The {mitochondria} is the powerhouse.` | The **mitochondria** is the powerhouse. |
| `Select the {correct} answer.` | Select the **correct** answer. |

Rules:
- The braces must contain **at least one character**. `{a}` renders as bold **a**;
  an empty `{}` is left as literal text.
- Braces do **not** nest and do not span across other braces — each `{…}` is an
  independent bold run.
- Because `{` and `}` are the bold markers, avoid using bare curly braces for other
  purposes in question prose. (Inside math, braces are fine — see below.)

### 2.2 Inline math — `$ … $` or `\( … \)`

Renders math **on the same line** as the surrounding text.

| You write | Result |
|-----------|--------|
| `The area is $\pi r^2$ square units.` | π r² inline in the sentence |
| `Solve for \(x\) when \(x + 3 = 7\).` | x … x + 3 = 7 inline |

**Currency-safe `$` rule** (follows pandoc convention) — a `$…$` pair is treated as math
**only** when:
- the opening `$` is **not** immediately followed by whitespace, and
- the closing `$` is **not** immediately preceded by whitespace, and
- the closing `$` is **not** immediately followed by a digit.

This means ordinary money text is left alone:

| You write | Treated as |
|-----------|-----------|
| `It costs $5 and $10 total.` | plain text (not math) |
| `$x + y$` | math (`x + y`) |
| `$ x $` | plain text (has spaces just inside the `$`) |

To show a **literal dollar sign** inside an inline-math span, escape it as `\$`
(e.g. `$\$5 \text{ vs } \$10$`). Outside math, a plain `$` followed by a space or a digit
is already safe and needs no escaping.

The `\( … \)` form has **no** currency ambiguity, so prefer it when a sentence also
contains real dollar amounts.

### 2.3 Display math — `$$ … $$` or `\[ … \]`

Renders math as a **centered block** on its own line (with horizontal scroll if wide).
Use this for standalone equations.

```
The quadratic formula:
$$x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}$$
```

or equivalently:

```
\[ x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a} \]
```

---

## 3. What you can write inside math (KaTeX)

Anything KaTeX supports is valid inside the math delimiters. Common examples:

| Purpose | Example source | Notes |
|---------|----------------|-------|
| Fractions | `\frac{a}{b}` | |
| Exponents / subscripts | `x^2`, `a_i`, `x^{n+1}` | group multi-char with `{}` |
| Roots | `\sqrt{2}`, `\sqrt[3]{x}` | |
| Greek | `\alpha \beta \pi \theta \Delta \Omega` | |
| Operators | `\times \div \pm \cdot \leq \geq \neq \approx` | |
| Sums / integrals | `\sum_{i=1}^{n} i`, `\int_0^1 x\,dx` | |
| Limits | `\lim_{x \to 0} \frac{\sin x}{x}` | |
| Vectors / bars | `\vec{v}`, `\bar{x}`, `\hat{n}` | |
| Text inside math | `\text{if } x > 0` | keeps upright words |
| Matrices | `\begin{pmatrix} a & b \\ c & d \end{pmatrix}` | |
| Chemistry-ish | `H_2O`, `CO_2`, `x \rightarrow y` | |

For the full command list see the KaTeX support table:
<https://katex.org/docs/supported.html>

---

## 4. Combining features

All three families can appear in the same string and can be mixed with plain text:

```
{Newton's second law} states that $F = ma$, where the net force is:
$$F_{net} = \sum_i F_i$$
Choose the option that gives $a$ in terms of $F$ and $m$.
```

Renders as: bold lead-in, an inline equation, a centered display equation, and a final
inline-math sentence — all in one field.

---

## 5. Error handling & edge cases

- **Invalid LaTeX never breaks the page.** If KaTeX cannot parse the content, the renderer
  falls back to showing the **raw source** (e.g. literal `$\frac{1}{$`), so nothing
  disappears and the author can spot the typo.
- **Unmatched delimiters** are treated as plain text. A lone `$`, or `$$` without a closing
  `$$`, will just display literally.
- **Whitespace inside `$…$`** disables inline math (currency rule). Use `\(…\)` if you need
  leading/trailing spaces visually, or put the spaces outside the delimiters.
- **Line breaks:** put display math (`$$…$$` / `\[…\]`) on its own line for clarity; the
  renderer centers it as a block regardless, but it reads best isolated.
- **No Markdown:** headings (`#`), links (`[]()`), italics (`*`), lists, and code fences are
  **not** interpreted — only the three families above. Bold is `{…}`, *not* `**…**`.

---

## 6. Quick reference (cheat sheet)

| Feature | Delimiter(s) | Example | Renders |
|---------|--------------|---------|---------|
| Bold | `{ }` | `{key term}` | **key term** |
| Inline math | `$…$` or `\(…\)` | `$a^2+b^2$` | a²+b² inline |
| Display math | `$$…$$` or `\[…\]` | `$$E=mc^2$$` | centered block |
| Literal `$` in math | `\$` | `$\$5$` | $5 |
| Literal money in prose | (nothing) | `costs $5` | costs $5 |

---

## 7. Ready-to-paste prompt snippet

Copy the block below into an authoring/generation prompt to instruct the model on the
accepted formats:

```
FORMATTING RULES for question text, answer options, and explanations
(all rendered by KaTeX + a bold rule — put markup directly in the text):

1. BOLD: wrap a phrase in curly braces → {like this}. Do NOT use **markdown**.
2. INLINE MATH: wrap in $...$ or \(...\). Example: "the area is $\pi r^2$".
   - With $...$, do NOT put a space just inside the dollar signs, and do NOT
     follow the closing $ with a digit — otherwise it is treated as plain text
     (this protects real money like "$5"). When a sentence also mentions dollar
     amounts, prefer \(...\) to avoid ambiguity.
   - For a literal dollar sign inside math, write \$.
3. DISPLAY (block, centered) MATH: wrap in $$...$$ or \[...\]. Use for standalone
   equations, e.g. $$x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}$$.
4. Inside math you may use any standard KaTeX/LaTeX: \frac, ^, _, \sqrt, \sum,
   \int, \lim, Greek letters, \vec, \text{...}, matrices, etc.
5. Only these three families are interpreted. No other Markdown (no #, *, -, links,
   code fences). Invalid LaTeX will display as raw text, so keep it well-formed.

Examples:
- "{Photosynthesis} converts $CO_2$ and water into glucose."
- "Solve for \(x\): \(2x + 6 = 14\)."
- "Given the identity: $$\sin^2\theta + \cos^2\theta = 1$$ which value is correct?"
```
