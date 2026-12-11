import type { EngineStageKey, EngineTargetSnapshot } from './engineContextSnapshot';
import type { EngineStage } from './engineValidation';
import { normalizeQuestionBloomType } from './questionSchema';
import { detectSubjectDomain } from './sourceContentEngine';

export interface QuestionFormatValidationResult {
  valid: boolean;
  repairedAfter: unknown;
  issues: string[];
  autoRepairedCount: number;
}

/**
 * Step 1 (Analysis & Planning):
 * Provides the notation, typography, curly-bracket `{ }`, LaTeX `$...$`, and blank `_____`
 * formatting rules so Step 1 plans properly formatted stems, options, and explanations.
 */
export function buildStep1QuestionFormatDirections(
  stage: EngineStageKey | EngineStage | string,
  targetSnapshot?: EngineTargetSnapshot,
): string {
  const domainMode = detectSubjectDomain(targetSnapshot);
  const raw = String(stage || '').trim().toLowerCase();

  return [
    'QUESTION FORMAT ENGINE — NOTATION, TYPOGRAPHY & RENDERING RULES:',
    '- Curly Brackets `{ }` for Emphasis, Boldening & Target Isolation:',
    domainMode === 'english_grammar'
      ? '  * **English Grammar Target Rule**: Wrap the specific word, phrase, or clause being tested in the question stem inside a single pair of curly brackets `{...}` (e.g., `Identify the grammatical function of {under the old bridge} in the sentence above.`). Never wrap the entire sentence in `{ }`, and NEVER put `{ }` inside `options[]`.'
      : '  * Use curly brackets `{...}` in stems when isolating or boldening a specific target word, term, or phrase within a stimulus sentence. Never wrap the entire stem in `{ }`, and NEVER place `{ }` inside `options[]`.',
    '- Standard Blank Notation (`_____`):',
    '  * For sentence-completion or fill-in-the-blank stems, always use five underscores `_____` (never `{_____}`, `[blank]`, or `___?___`).',
    '- LaTeX Mathematical & Scientific Notation (`$...$`):',
    '  * Wrap mathematical equations, fractions, exponents, roots, inequalities, geometric symbols, units, and chemical formulas in inline `$...$` delimiters (e.g., `$\\frac{3x + 2}{5} = 4$`, `$x^2 - 9 = 0$`, `$\\text{H}_2\\text{O}$`).',
    '- Question-Type Option Formats:',
    '  * **Standard 4-Option MCQ & Odd-One-Out**: 4 parallel options with NO leading letter/number prefixes (`"A) "`, `"B. "`, `"1. "`) and NO trailing question marks (`?`).',
    raw === 'resource' || raw === 'resources'
      ? '  * **True / False**: In section `mcqs` (`options` array), use exact `["True", "False"]` with `"correctAnswer": 0 | 1`. In `exercise.true_or_false` / `assignment.true_or_false`, use string `"answer": "True" | "False"`.'
      : '  * **True / False**: `"options"` MUST be the exact 2-element array `["True", "False"]` with `"correctAnswer": 0` (True) or `1` (False).',
  ].join('\n');
}

/**
 * Step 2 (Generation Authoring):
 * Provides the static, cache-friendly JSON formatting, `{ }` emphasis, `$...$` LaTeX escaping,
 * and option/explanation hygiene rules for Step 2 generation.
 */
export function buildStep2QuestionFormatDirections(
  stage?: EngineStage | EngineStageKey | string,
): string {
  const raw = String(stage || '').trim().toLowerCase();

  return [
    'QUESTION FORMAT ENGINE — STRICT NOTATION, LATEX & JSON TYPOGRAPHY CONTRACT:',
    '1. CURLY BRACKETS `{ }` FOR TARGET EMPHASIS & BOLDENING:',
    '   - To highlight/bolden a tested word, phrase, or clause inside a stem (`"question"`), wrap ONLY that target span in a single `{...}` pair (e.g., `"Which part of speech is {quickly} in the sentence above?"`).',
    '   - Every `{` MUST have a matching `}`. Never wrap an entire stem in `{ }`, and NEVER place `{` or `}` inside any `"options"` string.',
    '2. BLANK NOTATION (`_____`):',
    '   - Use five underscores `_____` for any fill-in-the-blank or sentence-completion slot in `"question"`. Never write `{_____}` or `[blank]`.',
    '3. LATEX MATH & SCIENTIFIC NOTATION (`$...$`) & JSON ESCAPING:',
    '   - Wrap inline math expressions, variables, fractions, exponents, roots, angles, and chemical formulas in single `$...$` delimiters (e.g., `"Solve for $x$: $\\\\frac{2x + 1}{3} = 5$"`). Do NOT use `$$...$$` display blocks inside `"options"`.',
    '   - CRITICAL JSON BACKSLASH RULE: Because your output is raw JSON, you MUST double-escape every LaTeX backslash (`\\\\frac`, `\\\\sqrt`, `\\\\times`, `\\\\div`, `\\\\text`, `\\\\theta`, `\\\\pi`, `\\\\leq`, `\\\\geq`, `\\\\neq`, `\\\\rightarrow`) so `\\f`, `\\t`, `\\b`, and `\\r` are never interpreted as JSON control characters.',
    '   - Every opening `$` math delimiter MUST have a matching closing `$`.',
    '4. OPTION (`"options"`) & EXPLANATION (`"explanation"`) HYGIENE:',
    '   - NEVER prefix options with `"A) "`, `"B. "`, `"(a) "`, or `"1. "` — the UI renders option badges automatically.',
    '   - NEVER end any option in `"options"` with a question mark (`?`).',
    raw === 'resource' || raw === 'resources'
      ? '   - For 2-option True/False MCQs in `mcqs`, `"options"` MUST be `["True", "False"]` (capitalized). For `true_or_false` arrays inside `exercise`/`assignment`, set `"answer"` to `"True"` or `"False"`.'
      : '   - For 2-option True/False items, `"options"` MUST be the exact array `["True", "False"]` (capitalized, in that order, with `"correctAnswer": 0` for True or `1` for False).',
    '   - Separate distinct paragraphs or steps in `"explanation"` using clean newline breaks (`\\n\\n`).',
  ].join('\n');
}

/**
 * Repairs accidental control characters produced when an LLM writes single-backslash
 * LaTeX commands inside JSON strings (e.g. `\frac` -> `\x0crac`, `\times` -> `\times`,
 * `\text` -> `\text`, `\theta` -> `\theta`, `\beta` -> `\x08eta`, `\binom` -> `\x08inom`).
 */
export function repairLatexControlEscapesInText(text: string): {
  text: string;
  repaired: boolean;
} {
  if (!text) return { text, repaired: false };
  let updated = text;

  // \f (0x0c) before rac, orall, infty
  updated = updated.replace(/\x0c(rac|orall|infty)\b/g, '\\f$1');
  // \t (0x09) before imes, ext, heta, an, riangle, o,au, approx,frac
  updated = updated.replace(
    /\t(imes|ext|heta|an|riangle|au|o\b|approx|frac|sqrt|left|right)\b/g,
    '\\t$1',
  );
  // \b (0x08) before eta, inom, egin, ar, ig, oxed, oldsymbol
  updated = updated.replace(
    /\x08(eta|inom|egin|ar|ig|oxed|oldsymbol|ackslash)\b/g,
    '\\b$1',
  );
  // \r (0x0d) not followed by \n before ho, ight, ightarrow, angle
  updated = updated.replace(/\r(?!\n)(ho|ight|ightarrow|angle)\b/g, '\\r$1');
  // Collapse accidental double backslashes before LaTeX commands (e.g. \\frac -> \frac)
  updated = updated.replace(
    /\\\\(?=(?:frac|dfrac|tfrac|sqrt|times|div|pm|mp|cdot|leq|geq|neq|approx|equiv|sim|propto|infty|pi|theta|alpha|beta|gamma|delta|lambda|mu|sigma|omega|Delta|Omega|degree|circ|angle|triangle|perp|parallel|text|textbf|textit|mathrm|mathbf|left|right|begin|end)\b)/g,
    '\\',
  );

  return {
    text: updated,
    repaired: updated !== text,
  };
}

const LEADING_OPTION_LABEL_REGEX =
  /^\s*(?:\([A-Da-d1-4]\)|[A-Da-d1-4][.)]\s+|[A-Da-d]\s*[-–:]\s+)\s*/;

/**
 * Checks whether `{` and `}` are properly balanced in `text` (ignoring LaTeX `$...$` spans
 * so math braces like `\frac{1}{2}` do not conflict with emphasis `{ }` validation, while
 * also verifying overall brace balance).
 */
export function hasBalancedCurlyBraces(text: string): boolean {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\') {
      i++;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

/**
 * Checks whether inline `$` math delimiters (excluding escaped `\$` and currency like `$50`
 * when not paired with LaTeX commands) are balanced.
 */
export function hasBalancedMathDelimiters(text: string): boolean {
  if (!text.includes('$')) return true;
  // Only enforce strict `$` parity when the string contains LaTeX indicators (`\`, `^`, `_`, `{`)
  // or multiple `$` signs, so plain currency like "$15" does not trigger a false positive.
  const unescapedDollars: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\') {
      i++;
      continue;
    }
    if (text[i] === '$') {
      // Handle `$$` as a pair
      if (text[i + 1] === '$') {
        i++;
        continue;
      }
      unescapedDollars.push(i);
    }
  }

  if (unescapedDollars.length === 0) return true;
  if (unescapedDollars.length % 2 === 0) return true;

  // If odd number of `$`, check if it's plain currency (e.g. "$25") with no LaTeX syntax
  const hasLatexSyntax = /\\[a-zA-Z]+|[_^]\{|\{[^{}]*\}/.test(text);
  if (!hasLatexSyntax && unescapedDollars.every((idx) => /^\$\d/.test(text.slice(idx, idx + 4)))) {
    return true;
  }

  return false;
}

function isPlainObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Deterministically balances unmatched `{` or `}` curly brackets in `text` so minor
 * LLM bracket slips are healed in-place without triggering a full LLM self-repair retry.
 */
export function autoBalanceCurlyBraces(text: string): {
  text: string;
  repaired: boolean;
} {
  if (!text || hasBalancedCurlyBraces(text)) {
    return { text, repaired: false };
  }

  // Pass 1: Remove any unmatched closing `}` where depth is 0
  let out = '';
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\' && i + 1 < text.length) {
      out += ch + text[i + 1];
      i++;
      continue;
    }
    if (ch === '{') {
      depth++;
      out += ch;
    } else if (ch === '}') {
      if (depth > 0) {
        depth--;
        out += ch;
      }
      // else drop stray closing `}`
    } else {
      out += ch;
    }
  }

  // Pass 2: If `depth > 0`, close unclosed `{` spans
  if (depth > 0) {
    // If there is an unclosed `{phrase` before `" in this sentence` or before `$` or trailing punctuation,
    // close it at the natural boundary; otherwise close before trailing sentence punctuation.
    const naturalBoundary = out.replace(
      /\{([^{}$]+?)(?=\s+(?:in\s+this\s+sentence|in\s+the\s+sentence|and\s+\$|below|above)\b|[:?.!]\s*$)/,
      (_m, inner) => `{${inner.trimEnd()}}`,
    );
    if (naturalBoundary !== out) {
      out = naturalBoundary;
      // Recalculate remaining depth
      depth = 0;
      for (let i = 0; i < out.length; i++) {
        if (out[i] === '\\') {
          i++;
          continue;
        }
        if (out[i] === '{') depth++;
        else if (out[i] === '}' && depth > 0) depth--;
      }
    }
    if (depth > 0) {
      const trailingPunctMatch = /([:?.!]+)\s*$/.exec(out);
      if (trailingPunctMatch && trailingPunctMatch.index > 0) {
        out =
          out.slice(0, trailingPunctMatch.index) +
          '}'.repeat(depth) +
          out.slice(trailingPunctMatch.index);
      } else {
        out += '}'.repeat(depth);
      }
    }
  }

  if (!hasBalancedCurlyBraces(out)) {
    out = out.replace(/[{}]/g, '');
  }

  return {
    text: out,
    repaired: out !== text,
  };
}

/**
 * Deterministically balances unmatched inline `$` math delimiters in `text` so a single
 * missing closing `$` does not trigger a full LLM self-repair retry.
 */
export function autoBalanceMathDelimiters(text: string): {
  text: string;
  repaired: boolean;
} {
  if (!text || hasBalancedMathDelimiters(text)) {
    return { text, repaired: false };
  }

  const unescapedDollars: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\') {
      i++;
      continue;
    }
    if (text[i] === '$') {
      if (text[i + 1] === '$') {
        i++;
        continue;
      }
      unescapedDollars.push(i);
    }
  }

  if (unescapedDollars.length % 2 === 0) {
    return { text, repaired: false };
  }

  const lastIdx = unescapedDollars[unescapedDollars.length - 1];
  const tail = text.slice(lastIdx + 1);
  const hasMathInTail = /\\[a-zA-Z]+|[_^]|\{[^{}]*\}|[=+\-*/<>]/.test(tail);

  let out = text;
  if (hasMathInTail) {
    const trailingPunctMatch = /([:?.!,;]+)\s*$/.exec(out);
    if (trailingPunctMatch && trailingPunctMatch.index > lastIdx) {
      out =
        out.slice(0, trailingPunctMatch.index) +
        '$' +
        out.slice(trailingPunctMatch.index);
    } else {
      out = `${out}$`;
    }
  } else {
    // Remove the stray unmatched `$`
    out = text.slice(0, lastIdx) + text.slice(lastIdx + 1);
  }

  return {
    text: out,
    repaired: out !== text,
  };
}

const LEADING_SOURCE_ATTRIBUTION_PREFIX_RE =
  /^(?:according\s+to\s+the\s+(?:passage|text|chapter|resource|notes|video|transcript|slide|presentation|author|lesson)(?:\s+above|\s+provided)?|based\s+on\s+the\s+(?:passage|text|chapter|resource|notes|video|transcript|slide|presentation|lesson)(?:\s+above|\s+provided|\s+you\s+just\s+read)?|as\s+mentioned\s+in\s+the\s+(?:passage|text|chapter|video|slide|notes|lesson)(?:\s+above)?|in\s+the\s+(?:passage|video|slide|transcript)\s+above)\s*,\s*/i;

function stripLeadingSourceAttribution(text: string): {
  text: string;
  repaired: boolean;
} {
  if (!text) return { text, repaired: false };
  const match = LEADING_SOURCE_ATTRIBUTION_PREFIX_RE.exec(text.trimStart());
  if (!match) return { text, repaired: false };
  const remainder = text.trimStart().slice(match[0].length).trimStart();
  if (remainder.length < 8) return { text, repaired: false };
  const capitalized = remainder.charAt(0).toUpperCase() + remainder.slice(1);
  return { text: capitalized, repaired: true };
}

function coerceOptionEntryToString(opt: unknown): string {
  if (typeof opt === 'string') return opt;
  if (isPlainObject(opt)) {
    for (const k of ['text', 'label', 'value', 'option', 'content']) {
      if (typeof opt[k] === 'string' && opt[k].trim()) return opt[k];
    }
  }
  return String(opt ?? '');
}

function resolveZeroBasedCorrectAnswer(
  rawAns: unknown,
  options: string[],
  keyOrder?: string[],
): { index: number; coerced: boolean } {
  const len = options.length;
  if (len === 0) return { index: 0, coerced: rawAns !== 0 };

  if (typeof rawAns === 'number' && Number.isFinite(rawAns)) {
    const intVal = Math.trunc(rawAns);
    if (intVal >= 0 && intVal < len) {
      return { index: intVal, coerced: intVal !== rawAns };
    }
    if (intVal === len && intVal >= 1) {
      return { index: intVal - 1, coerced: true };
    }
    return { index: 0, coerced: true };
  }

  if (typeof rawAns === 'boolean') {
    if (len === 2) {
      const falseFirst = /^false$/i.test(options[0]?.trim() || '');
      const idx = rawAns ? (falseFirst ? 1 : 0) : falseFirst ? 0 : 1;
      return { index: idx, coerced: true };
    }
    return { index: rawAns ? 0 : Math.min(1, len - 1), coerced: true };
  }

  if (typeof rawAns === 'string') {
    const clean = rawAns.trim();
    const cleanLower = clean.toLowerCase();
    if (!clean) return { index: 0, coerced: true };

    if (keyOrder && keyOrder.length > 0) {
      const kIdx = keyOrder.findIndex((k) => k.toLowerCase() === cleanLower);
      if (kIdx >= 0 && kIdx < len) {
        return { index: kIdx, coerced: true };
      }
    }

    const strippedMatchIdx = options.findIndex(
      (o) =>
        String(o ?? '')
          .replace(LEADING_OPTION_LABEL_REGEX, '')
          .trim()
          .toLowerCase() === cleanLower,
    );
    if (strippedMatchIdx >= 0) {
      return { index: strippedMatchIdx, coerced: true };
    }

    if (/^[a-d]$/i.test(clean)) {
      const letterIdx = cleanLower.charCodeAt(0) - 97;
      if (letterIdx >= 0 && letterIdx < len) {
        return { index: letterIdx, coerced: true };
      }
    }

    if (/^\d+$/.test(clean)) {
      const num = Number.parseInt(clean, 10);
      if (num >= 0 && num < len) {
        return { index: num, coerced: true };
      }
      if (num === len && num >= 1) {
        return { index: num - 1, coerced: true };
      }
    }

    if (len === 2 && /^(true|t|yes|false|f|no)$/i.test(clean)) {
      const isTrue = /^(true|t|yes)$/i.test(clean);
      const falseFirst = /^false$/i.test(options[0]?.trim() || '');
      return {
        index: isTrue ? (falseFirst ? 1 : 0) : falseFirst ? 0 : 1,
        coerced: true,
      };
    }
  }

  return { index: 0, coerced: true };
}

function sanitizeMcqItemFormat(
  item: Record<string, any>,
  itemPath: string,
  issues: string[],
  preserveBloomType = false,
): number {
  let repairs = 0;

  // 0a. Clean null/empty optional metadata (`imageUrl: null`, etc.) and map common field aliases on every MCQ in every stage
  if (item.imageUrl === null || (typeof item.imageUrl === 'string' && !item.imageUrl.trim())) {
    delete item.imageUrl;
    repairs++;
  }
  for (const [k, v] of Object.entries(item)) {
    if (v === null && !['question', 'options', 'correctAnswer', 'explanation'].includes(k)) {
      delete item[k];
      repairs++;
    }
  }

  // Map question aliases (`stem`, `prompt`, `text`, `questionText`, `question_text`) -> `question`
  if (typeof item.question !== 'string' || !item.question.trim()) {
    const stemAlias =
      item.stem ?? item.prompt ?? item.text ?? item.questionText ?? item.question_text;
    if (typeof stemAlias === 'string' && stemAlias.trim()) {
      item.question = stemAlias.trim();
      repairs++;
    }
  }
  for (const aliasKey of ['stem', 'prompt', 'text', 'questionText', 'question_text']) {
    if (aliasKey in item) {
      delete item[aliasKey];
      repairs++;
    }
  }

  // Map options aliases (`choices`, `answers`, `option_list`) -> `options`
  if (item.options === undefined || item.options === null) {
    const optAlias = item.choices ?? item.answers ?? item.option_list;
    if (optAlias !== undefined && optAlias !== null) {
      item.options = optAlias;
      repairs++;
    }
  }
  for (const aliasKey of ['choices', 'answers', 'option_list']) {
    if (aliasKey in item) {
      delete item[aliasKey];
      repairs++;
    }
  }

  // Map explanation aliases (`rationale`, `reason`, `feedback`, `solution`) -> `explanation`
  if (typeof item.explanation !== 'string' || !item.explanation.trim()) {
    const expAlias = item.rationale ?? item.reason ?? item.feedback ?? item.solution;
    if (typeof expAlias === 'string' && expAlias.trim()) {
      item.explanation = expAlias.trim();
      repairs++;
    }
  }
  if (preserveBloomType) {
    const rawBloom =
      item.type ??
      item.bloom ??
      item.bloomType ??
      item.bloom_level ??
      item.bloomLevel ??
      item.cognitiveLevel ??
      item.cognitive_level;
    const normalizedBloom = normalizeQuestionBloomType(rawBloom);
    if (normalizedBloom) {
      if (item.type !== normalizedBloom) {
        item.type = normalizedBloom;
        repairs++;
      }
    } else if ('type' in item) {
      delete item.type;
      repairs++;
    }
  }
  for (const aliasKey of [
    'rationale',
    'reason',
    'feedback',
    'solution',
    ...(preserveBloomType ? [] : ['type']),
    'bloom',
    'bloomType',
    'bloom_level',
    'bloomLevel',
    'cognitiveLevel',
    'cognitive_level',
    'difficulty',
    'category',
  ]) {
    if (aliasKey in item) {
      delete item[aliasKey];
      repairs++;
    }
  }

  // 0b. If `options` was emitted as a keyed object `{ a: "...", b: "...", c: "...", d: "..." }`,
  //     convert it to a string array and map letter/key answers to 0-based `correctAnswer`.
  let extractedKeyOrder: string[] | undefined;
  if (!Array.isArray(item.options) && isPlainObject(item.options)) {
    const keys = Object.keys(item.options).sort((a, b) =>
      a.toLowerCase().localeCompare(b.toLowerCase()),
    );
    extractedKeyOrder = keys;
    item.options = keys.map((k) => coerceOptionEntryToString(item.options[k]));
    repairs++;
  }

  // 0c. Capture any answer alias (`correctAnswer`, `answer`, `correct_answer`, `answer_key`, `correctOption`, `correctIndex`)
  const hasAnswerAlias =
    'answer' in item ||
    'correct_answer' in item ||
    'answer_key' in item ||
    'correctOption' in item ||
    'correctIndex' in item;
  const rawAnswerCandidate =
    item.correctAnswer !== undefined && item.correctAnswer !== null
      ? item.correctAnswer
      : (item.answer ??
        item.correct_answer ??
        item.answer_key ??
        item.correctOption ??
        item.correctIndex);

  // If `options` is still not an array (or has < 2 entries) and the answer is a True/False value, canonicalize to 2-option ["True", "False"]
  if (!Array.isArray(item.options) || item.options.length < 2) {
    if (
      typeof rawAnswerCandidate === 'boolean' ||
      (typeof rawAnswerCandidate === 'string' &&
        /^(true|false|t|f|yes|no)$/i.test(rawAnswerCandidate.trim()))
    ) {
      item.options = ['True', 'False'];
      item.correctAnswer = /^(true|t|yes)$/i.test(String(rawAnswerCandidate).trim()) ? 0 : 1;
      repairs++;
    }
  }

  // Remove non-canonical answer aliases so `numericQuestion` in `engineValidation.ts` never rejects `'answer' in value`
  if (hasAnswerAlias && Array.isArray(item.options)) {
    delete item.answer;
    delete item.correct_answer;
    delete item.answer_key;
    delete item.correctOption;
    delete item.correctIndex;
    repairs++;
  }

  // 1. Stem (`question`) sanitization, LaTeX/brace auto-heal & validation
  if (typeof item.question !== 'string') {
    item.question = String(item.question ?? '').trim();
    repairs++;
  }
  if (typeof item.question === 'string') {
    let q = item.question;
    const latexFix = repairLatexControlEscapesInText(q);
    if (latexFix.repaired) {
      q = latexFix.text;
      repairs++;
    }
    const sourceFix = stripLeadingSourceAttribution(q);
    if (sourceFix.repaired) {
      q = sourceFix.text;
      repairs++;
    }
    // Normalize non-standard blank tokens (`{_____}`, `[blank]`) to `_____`
    const normalizedBlank = q
      .replace(/\{_{2,}\}/g, '_____')
      .replace(/\[\s*blank\s*\]/gi, '_____');
    if (normalizedBlank !== q) {
      q = normalizedBlank;
      repairs++;
    }
    // If the entire stem was wrapped in `{...}`, unwrap the outer braces
    if (/^\{[^{}]+\}$/.test(q.trim())) {
      q = q.trim().slice(1, -1).trim();
      repairs++;
    }
    const braceFix = autoBalanceCurlyBraces(q);
    if (braceFix.repaired) {
      q = braceFix.text;
      repairs++;
    }
    const mathFix = autoBalanceMathDelimiters(q);
    if (mathFix.repaired) {
      q = mathFix.text;
      repairs++;
    }
    if (q !== item.question) {
      item.question = q;
    }

    if (!hasBalancedCurlyBraces(item.question)) {
      issues.push(
        `${itemPath}.question: Unbalanced curly brackets "{ }" in question stem. Ensure every "{" has a matching "}".`,
      );
    }
    if (!hasBalancedMathDelimiters(item.question)) {
      issues.push(
        `${itemPath}.question: Unbalanced LaTeX "$" delimiter in question stem. Wrap math expressions in matching "$...$".`,
      );
    }
  }

  // 2. Options (`options[]`) sanitization, 2-option True/False & 4-option Standard/Odd-One-Out canonicalization
  if (Array.isArray(item.options)) {
    for (let i = 0; i < item.options.length; i++) {
      if (typeof item.options[i] !== 'string') {
        item.options[i] = coerceOptionEntryToString(item.options[i]);
        repairs++;
      }
      let opt = item.options[i];

      const latexFix = repairLatexControlEscapesInText(opt);
      if (latexFix.repaired) {
        opt = latexFix.text;
        repairs++;
      }

      // Strip leading option prefixes like "A) ", "B. ", "(c) "
      const strippedLabel = opt.replace(LEADING_OPTION_LABEL_REGEX, '');
      if (strippedLabel !== opt && strippedLabel.trim().length > 0) {
        opt = strippedLabel;
        repairs++;
      }

      // Strip curly brackets `{ }` leaked into options outside LaTeX math, or outer `{...}` wrapping `$...$`
      if (opt.includes('{') || opt.includes('}')) {
        if (/^\{\s*(\$[\s\S]+\$)\s*\}$/.test(opt.trim())) {
          opt = opt.trim().replace(/^\{\s*(\$[\s\S]+\$)\s*\}$/, '$1');
          repairs++;
        } else {
          const hasLatex = opt.includes('$') || /\\[a-zA-Z]+/.test(opt);
          if (!hasLatex) {
            const strippedBraces = opt.replace(/[{}]/g, '');
            if (strippedBraces !== opt) {
              opt = strippedBraces;
              repairs++;
            }
          } else {
            const braceFix = autoBalanceCurlyBraces(opt);
            if (braceFix.repaired) {
              opt = braceFix.text;
              repairs++;
            }
          }
        }
      }

      // Strip trailing `?` on options
      if (/\?\s*$/.test(opt) && opt.trim().length > 1) {
        opt = opt.replace(/\?+\s*$/, '').trim();
        repairs++;
      }

      const mathFix = autoBalanceMathDelimiters(opt);
      if (mathFix.repaired) {
        opt = mathFix.text;
        repairs++;
      }

      if (!opt.trim()) {
        opt = `Option ${String.fromCharCode(65 + i)}`;
        repairs++;
      }

      if (opt !== item.options[i]) {
        item.options[i] = opt;
      }

      if (!hasBalancedMathDelimiters(opt)) {
        issues.push(
          `${itemPath}.options[${i}]: Unbalanced LaTeX "$" delimiter in option "${opt}".`,
        );
      }
    }

    // Resolve `correctAnswer` now that options are normalized strings
    const resolvedAns = resolveZeroBasedCorrectAnswer(
      rawAnswerCandidate,
      item.options,
      extractedKeyOrder,
    );
    if (item.correctAnswer !== resolvedAns.index) {
      item.correctAnswer = resolvedAns.index;
      if (resolvedAns.coerced) repairs++;
    }

    // Cap options at 4 if the model accidentally generated > 4 options
    if (item.options.length > 4) {
      if (item.correctAnswer >= 4 && item.correctAnswer < item.options.length) {
        item.options[3] = item.options[item.correctAnswer];
        item.correctAnswer = 3;
      }
      item.options = item.options.slice(0, 4);
      repairs++;
    }

    // Canonicalize 2-option True/False arrays (`["true", "false"]`, `["T", "F"]`, `["Yes", "No"]`, `["False", "True"]`)
    if (item.options.length === 2) {
      const o0 = String(item.options[0] || '').trim().toLowerCase();
      const o1 = String(item.options[1] || '').trim().toLowerCase();
      if (
        (o0 === 'true' || o0 === 't' || o0 === 'yes') &&
        (o1 === 'false' || o1 === 'f' || o1 === 'no')
      ) {
        if (item.options[0] !== 'True' || item.options[1] !== 'False') {
          item.options[0] = 'True';
          item.options[1] = 'False';
          repairs++;
        }
      } else if (
        (o0 === 'false' || o0 === 'f' || o0 === 'no') &&
        (o1 === 'true' || o1 === 't' || o1 === 'yes')
      ) {
        // Flip to canonical ["True", "False"] order and invert correctAnswer (0 <-> 1)
        item.options[0] = 'True';
        item.options[1] = 'False';
        if (item.correctAnswer === 0) item.correctAnswer = 1;
        else if (item.correctAnswer === 1) item.correctAnswer = 0;
        repairs++;
      }
    }
  }

  // 3. Explanation (`explanation`) fallback, sanitization & delimiter auto-heal
  if (typeof item.explanation !== 'string' || !item.explanation.trim()) {
    const correctOptText =
      Array.isArray(item.options) &&
      typeof item.correctAnswer === 'number' &&
      item.options[item.correctAnswer]
        ? item.options[item.correctAnswer]
        : '';
    item.explanation = correctOptText
      ? `"${correctOptText}" is correct based on the concept tested in this question.`
      : 'Correct based on the concept tested in this question.';
    repairs++;
  }
  if (typeof item.explanation === 'string') {
    let exp = item.explanation;
    const latexFix = repairLatexControlEscapesInText(exp);
    if (latexFix.repaired) {
      exp = latexFix.text;
      repairs++;
    }
    const sourceFix = stripLeadingSourceAttribution(exp);
    if (sourceFix.repaired) {
      exp = sourceFix.text;
      repairs++;
    }
    const braceFix = autoBalanceCurlyBraces(exp);
    if (braceFix.repaired) {
      exp = braceFix.text;
      repairs++;
    }
    const mathFix = autoBalanceMathDelimiters(exp);
    if (mathFix.repaired) {
      exp = mathFix.text;
      repairs++;
    }
    if (exp !== item.explanation) {
      item.explanation = exp;
    }
    if (!hasBalancedCurlyBraces(item.explanation)) {
      issues.push(
        `${itemPath}.explanation: Unbalanced curly brackets "{ }" in explanation.`,
      );
    }
    if (!hasBalancedMathDelimiters(item.explanation)) {
      issues.push(
        `${itemPath}.explanation: Unbalanced LaTeX "$" delimiter in explanation.`,
      );
    }
  }

  return repairs;
}

function sanitizeNonMcqQuestionList(
  arr: unknown,
  basePath: string,
  issues: string[],
  isTrueFalseList = false,
  isFillInBlankList = false,
  idPrefix = 'res_q',
): number {
  if (!Array.isArray(arr)) return 0;
  let totalRepairs = 0;
  const seenIds = new Set<string>();
  let fallbackCounter = 1;

  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    if (!isPlainObject(item)) continue;
    const itemPath = `${basePath}[${i}]`;

    // Clean null/empty optional metadata
    if (item.imageUrl === null || (typeof item.imageUrl === 'string' && !item.imageUrl.trim())) {
      delete item.imageUrl;
      totalRepairs++;
    }
    for (const [k, v] of Object.entries(item)) {
      if (v === null && !['question', 'answer', 'explanation'].includes(k)) {
        delete item[k];
        totalRepairs++;
      }
    }

    // Ensure valid unique `id` and sequential `index_id`
    const rawId = typeof item.id === 'string' ? item.id.trim() : '';
    if (!rawId || /^q\d+$/i.test(rawId) || seenIds.has(rawId)) {
      let nextId = `${idPrefix}_${fallbackCounter++}`;
      while (seenIds.has(nextId)) {
        nextId = `${idPrefix}_${fallbackCounter++}`;
      }
      item.id = nextId;
      seenIds.add(nextId);
      totalRepairs++;
    } else {
      if (item.id !== rawId) {
        item.id = rawId;
        totalRepairs++;
      }
      seenIds.add(rawId);
    }
    if (item.index_id !== i + 1) {
      item.index_id = i + 1;
      totalRepairs++;
    }

    // If the AI accidentally emitted MCQ-style `options` + `correctAnswer` inside Resource `true_or_false` / `open_ended` / `fill_in_the_blank`,
    // convert `correctAnswer` to string `answer` and strip `options` & `correctAnswer` so Resource's `plainQuestions` Zod schema passes cleanly.
    if ('correctAnswer' in item) {
      if (item.answer === undefined) {
        if (
          Array.isArray(item.options) &&
          typeof item.correctAnswer === 'number' &&
          item.correctAnswer >= 0 &&
          item.correctAnswer < item.options.length
        ) {
          item.answer = String(item.options[item.correctAnswer] ?? '');
        } else if (typeof item.correctAnswer === 'string') {
          item.answer = item.correctAnswer;
        } else if (isTrueFalseList && typeof item.correctAnswer === 'number') {
          item.answer = item.correctAnswer === 0 ? 'True' : 'False';
        }
      }
      delete item.correctAnswer;
      totalRepairs++;
    }
    if (Array.isArray(item.options)) {
      delete item.options;
      totalRepairs++;
    }

    if (typeof item.question === 'string') {
      let q = item.question;
      const latexFix = repairLatexControlEscapesInText(q);
      if (latexFix.repaired) {
        q = latexFix.text;
        totalRepairs++;
      }
      const sourceFix = stripLeadingSourceAttribution(q);
      if (sourceFix.repaired) {
        q = sourceFix.text;
        totalRepairs++;
      }
      if (isFillInBlankList) {
        const normalizedBlank = q
          .replace(/\{_{2,}\}/g, '_____')
          .replace(/\[\s*blank\s*\]/gi, '_____');
        if (normalizedBlank !== q) {
          q = normalizedBlank;
          totalRepairs++;
        }
      }
      const braceFix = autoBalanceCurlyBraces(q);
      if (braceFix.repaired) {
        q = braceFix.text;
        totalRepairs++;
      }
      const mathFix = autoBalanceMathDelimiters(q);
      if (mathFix.repaired) {
        q = mathFix.text;
        totalRepairs++;
      }
      if (q !== item.question) item.question = q;

      if (!hasBalancedCurlyBraces(item.question)) {
        issues.push(
          `${itemPath}.question: Unbalanced curly brackets "{ }" in question stem.`,
        );
      }
      if (!hasBalancedMathDelimiters(item.question)) {
        issues.push(
          `${itemPath}.question: Unbalanced LaTeX "$" delimiter in question stem.`,
        );
      }
    }

    if (typeof item.answer === 'string') {
      let ans = item.answer;
      const latexFix = repairLatexControlEscapesInText(ans);
      if (latexFix.repaired) {
        ans = latexFix.text;
        totalRepairs++;
      }
      if (isTrueFalseList) {
        const lower = ans.trim().toLowerCase();
        if (lower === 'true' || lower === 't' || lower === 'yes') {
          if (ans !== 'True') {
            ans = 'True';
            totalRepairs++;
          }
        } else if (lower === 'false' || lower === 'f' || lower === 'no') {
          if (ans !== 'False') {
            ans = 'False';
            totalRepairs++;
          }
        }
      }
      const mathFix = autoBalanceMathDelimiters(ans);
      if (mathFix.repaired) {
        ans = mathFix.text;
        totalRepairs++;
      }
      if (ans !== item.answer) item.answer = ans;

      if (!hasBalancedMathDelimiters(item.answer)) {
        issues.push(`${itemPath}.answer: Unbalanced LaTeX "$" delimiter in answer.`);
      }
    }

    if (typeof item.explanation === 'string') {
      let exp = item.explanation;
      const latexFix = repairLatexControlEscapesInText(exp);
      if (latexFix.repaired) {
        exp = latexFix.text;
        totalRepairs++;
      }
      const sourceFix = stripLeadingSourceAttribution(exp);
      if (sourceFix.repaired) {
        exp = sourceFix.text;
        totalRepairs++;
      }
      const braceFix = autoBalanceCurlyBraces(exp);
      if (braceFix.repaired) {
        exp = braceFix.text;
        totalRepairs++;
      }
      const mathFix = autoBalanceMathDelimiters(exp);
      if (mathFix.repaired) {
        exp = mathFix.text;
        totalRepairs++;
      }
      if (exp !== item.explanation) {
        item.explanation = exp;
      }
      if (!hasBalancedCurlyBraces(item.explanation)) {
        issues.push(
          `${itemPath}.explanation: Unbalanced curly brackets "{ }" in explanation.`,
        );
      }
      if (!hasBalancedMathDelimiters(item.explanation)) {
        issues.push(
          `${itemPath}.explanation: Unbalanced LaTeX "$" delimiter in explanation.`,
        );
      }
    }
  }
  return totalRepairs;
}

const EXPLANATION_HARDCODED_OPTION_LETTER_RE =
  /\b(?:option|choice|answer)\s+[A-D]\b/i;

/**
 * Deterministically rebalances `correctAnswer` positions across `0, 1, 2, 3` when an LLM
 * clusters > 50% of 4-option MCQs on a single index (such as `0`) or repeats the same
 * `correctAnswer` index 3+ times consecutively, while preserving items whose explanation
 * explicitly references a letter ("Option A/B/C/D").
 */
function rebalanceFourOptionMcqPositions(arr: unknown[]): number {
  const fourOptItems = arr.filter(
    (item): item is Record<string, any> =>
      isPlainObject(item) &&
      Array.isArray(item.options) &&
      item.options.length === 4 &&
      typeof item.correctAnswer === 'number' &&
      item.correctAnswer >= 0 &&
      item.correctAnswer < 4,
  );

  if (fourOptItems.length < 4) return 0;

  const counts = [0, 0, 0, 0];
  let maxStreak = 1;
  let currentStreak = 1;
  for (let i = 0; i < fourOptItems.length; i++) {
    const ans = fourOptItems[i].correctAnswer as number;
    counts[ans]++;
    if (i > 0 && ans === fourOptItems[i - 1].correctAnswer) {
      currentStreak++;
      if (currentStreak > maxStreak) maxStreak = currentStreak;
    } else {
      currentStreak = 1;
    }
  }

  const maxCount = Math.max(...counts);
  const needsRebalance = maxCount > Math.ceil(fourOptItems.length * 0.5) || maxStreak >= 3;
  if (!needsRebalance) return 0;

  let repairs = 0;
  for (let i = 0; i < fourOptItems.length; i++) {
    const item = fourOptItems[i];
    const exp = typeof item.explanation === 'string' ? item.explanation : '';
    if (EXPLANATION_HARDCODED_OPTION_LETTER_RE.test(exp)) continue;

    // Deterministic target index spreads items across 0, 1, 2, 3 without streaks
    const targetIdx = (i * 3 + Math.floor(i / 4)) % 4;
    const currentIdx = item.correctAnswer as number;
    if (currentIdx !== targetIdx) {
      const opts = [...item.options];
      const temp = opts[targetIdx];
      opts[targetIdx] = opts[currentIdx];
      opts[currentIdx] = temp;
      item.options = opts;
      item.correctAnswer = targetIdx;
      repairs++;
    }
  }

  return repairs;
}

function sanitizeMcqList(
  arr: unknown,
  basePath: string,
  issues: string[],
  idPrefix = 'q_item',
  preserveBloomType = false,
): number {
  if (!Array.isArray(arr)) return 0;
  let totalRepairs = 0;
  const seenIds = new Set<string>();
  let fallbackCounter = 1;

  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    if (isPlainObject(item)) {
      const rawId = typeof item.id === 'string' ? item.id.trim() : '';
      if (!rawId || /^q\d+$/i.test(rawId) || seenIds.has(rawId)) {
        let nextId = `${idPrefix}_${fallbackCounter++}`;
        while (seenIds.has(nextId)) {
          nextId = `${idPrefix}_${fallbackCounter++}`;
        }
        item.id = nextId;
        seenIds.add(nextId);
        totalRepairs++;
      } else {
        if (item.id !== rawId) {
          item.id = rawId;
          totalRepairs++;
        }
        seenIds.add(rawId);
      }
      if (item.index_id !== i + 1) {
        item.index_id = i + 1;
        totalRepairs++;
      }
      totalRepairs += sanitizeMcqItemFormat(
        item,
        `${basePath}[${i}]`,
        issues,
        preserveBloomType,
      );
    }
  }

  totalRepairs += rebalanceFourOptionMcqPositions(arr);
  return totalRepairs;
}

function sanitizeGuidedPracticeBlock(
  gpBlock: unknown,
  basePath: string,
  issues: string[],
  idPrefix: string,
): number {
  if (!gpBlock) return 0;
  let repairs = 0;
  const gpList = Array.isArray(gpBlock) ? gpBlock : isPlainObject(gpBlock) ? [gpBlock] : [];
  gpList.forEach((gp, gpIdx) => {
    if (!isPlainObject(gp) || !Array.isArray(gp.steps)) return;
    gp.steps.forEach((step: unknown, sIdx: number) => {
      if (!isPlainObject(step)) return;
      if (isPlainObject(step.user_interaction)) {
        repairs += sanitizeMcqItemFormat(
          step.user_interaction,
          `${basePath}[${gpIdx}].steps[${sIdx}].user_interaction`,
          issues,
        );
      }
      if (Array.isArray(step.check_your_understanding)) {
        repairs += sanitizeMcqList(
          step.check_your_understanding,
          `${basePath}[${gpIdx}].steps[${sIdx}].check_your_understanding`,
          issues,
          `${idPrefix}_gp${gpIdx + 1}_s${sIdx + 1}_cyu`,
        );
      }
    });
  });
  return repairs;
}

/**
 * Deterministically sanitizes and validates question notation/formatting across all 5
 * question-bearing stages (`Practice`, `Quiz`, `Present`, `Lesson`, `Resource`).
 * Canonicalizes Standard 4-option MCQs, 2-option True/False (`["True", "False"]`), and
 * 4-option Odd-One-Out items, repairs LaTeX escapes and stray `{ }` / `$` delimiters,
 * coerces option/answer representations, and normalizes container keys and IDs.
 */
export function sanitizeAndValidateStageQuestionFormats(
  stage: EngineStage | EngineStageKey | string,
  after: unknown,
): QuestionFormatValidationResult {
  const rawStage = String(stage || '').trim().toLowerCase();
  if (after === null || after === undefined || rawStage === 'outline') {
    return {
      valid: true,
      repairedAfter: after,
      issues: [],
      autoRepairedCount: 0,
    };
  }

  let clone: any = structuredClone(after);
  const issues: string[] = [];
  let autoRepairedCount = 0;

  if (rawStage === 'practice' || rawStage === 'quiz') {
    if (isPlainObject(clone)) {
      for (const key of ['questions', 'practiceQuestions', 'quizQuestions', 'mcqs', 'items', 'data']) {
        if (Array.isArray(clone[key])) {
          clone = clone[key];
          autoRepairedCount++;
          break;
        }
      }
    }
    if (Array.isArray(clone)) {
      autoRepairedCount += sanitizeMcqList(clone, 'questions', issues, 'q_item', true);
    }
  } else if (rawStage === 'present' && isPlainObject(clone)) {
    // Ensure required Present top-level arrays exist
    for (const reqKey of ['notes', 'images', 'videos', 'embeds', 'practiceQuestions']) {
      if (!Array.isArray(clone[reqKey])) {
        clone[reqKey] = [];
        autoRepairedCount++;
      }
    }
    // If the AI placed MCQs under top-level `questions` or `mcqs` instead of `practiceQuestions`, move them
    for (const aliasKey of ['questions', 'mcqs']) {
      if (Array.isArray(clone[aliasKey])) {
        if (clone.practiceQuestions.length === 0 && clone[aliasKey].length > 0) {
          clone.practiceQuestions = clone[aliasKey];
        }
        delete clone[aliasKey];
        autoRepairedCount++;
      }
    }
    // If the AI placed `questions` or `mcqs` inside any Present media item (`images`, `videos`, `embeds`), hoist them to `practiceQuestions`
    for (const mediaKey of ['images', 'videos', 'embeds']) {
      if (Array.isArray(clone[mediaKey])) {
        clone[mediaKey].forEach((entry: unknown) => {
          if (!isPlainObject(entry)) return;
          for (const qKey of ['questions', 'mcqs']) {
            if (Array.isArray(entry[qKey])) {
              if (entry[qKey].length > 0) {
                clone.practiceQuestions.push(...entry[qKey]);
              }
              delete entry[qKey];
              autoRepairedCount++;
            }
          }
        });
      }
    }
    autoRepairedCount += sanitizeMcqList(
      clone.practiceQuestions,
      'practiceQuestions',
      issues,
      'pres_q',
    );
  } else if (rawStage === 'lesson' && isPlainObject(clone)) {
    // Ensure required Lesson top-level arrays exist
    for (const reqKey of ['videos', 'read', 'embed', 'practiceQuestions']) {
      if (!Array.isArray(clone[reqKey])) {
        clone[reqKey] = [];
        autoRepairedCount++;
      }
    }
    // Fold legacy top-level `video1Questions`, `video2Questions`, ... or `videoQuestions` into `videos[i].questions`
    for (const key of Object.keys(clone)) {
      const numberedMatch = key.match(/^video(\d+)Questions$/i);
      if (numberedMatch && Array.isArray(clone[key])) {
        const vIdx = Number(numberedMatch[1]) - 1;
        if (
          vIdx >= 0 &&
          isPlainObject(clone.videos[vIdx]) &&
          (!Array.isArray(clone.videos[vIdx].questions) || clone.videos[vIdx].questions.length === 0) &&
          clone[key].length > 0
        ) {
          clone.videos[vIdx].questions = clone[key];
        }
        delete clone[key];
        autoRepairedCount++;
      }
    }
    if (Array.isArray(clone.videoQuestions)) {
      if (clone.videoQuestions.every((entry: unknown) => Array.isArray(entry))) {
        clone.videoQuestions.forEach((qArr: unknown[], vIdx: number) => {
          if (
            isPlainObject(clone.videos[vIdx]) &&
            (!Array.isArray(clone.videos[vIdx].questions) || clone.videos[vIdx].questions.length === 0) &&
            qArr.length > 0
          ) {
            clone.videos[vIdx].questions = qArr;
          }
        });
      } else if (
        clone.videos.length === 1 &&
        isPlainObject(clone.videos[0]) &&
        (!Array.isArray(clone.videos[0].questions) || clone.videos[0].questions.length === 0) &&
        clone.videoQuestions.length > 0
      ) {
        clone.videos[0].questions = clone.videoQuestions;
      }
      delete clone.videoQuestions;
      autoRepairedCount++;
    }
    // If the AI placed MCQs under top-level `questions` or `mcqs` instead of `practiceQuestions`, move them
    for (const aliasKey of ['questions', 'mcqs']) {
      if (Array.isArray(clone[aliasKey])) {
        if (clone.practiceQuestions.length === 0 && clone[aliasKey].length > 0) {
          clone.practiceQuestions = clone[aliasKey];
        }
        delete clone[aliasKey];
        autoRepairedCount++;
      }
    }
    if (Array.isArray(clone.videos)) {
      clone.videos.forEach((vid: unknown, vIdx: number) => {
        if (isPlainObject(vid)) {
          for (const vAlias of [
            'mcqs',
            'checkpointQuestions',
            'checkpoints',
            'videoQuestions',
            'practiceQuestions',
            'items',
          ]) {
            if (Array.isArray(vid[vAlias])) {
              if (
                (!Array.isArray(vid.questions) || vid.questions.length === 0) &&
                vid[vAlias].length > 0
              ) {
                vid.questions = vid[vAlias];
              }
              delete vid[vAlias];
              autoRepairedCount++;
            }
          }
          if (!Array.isArray(vid.questions)) {
            vid.questions = [];
            autoRepairedCount++;
          }
          autoRepairedCount += sanitizeMcqList(
            vid.questions,
            `videos[${vIdx}].questions`,
            issues,
            `les_vq_${vIdx + 1}`,
          );
        }
      });
    }
    if (Array.isArray(clone.read)) {
      clone.read.forEach((readItem: unknown, rIdx: number) => {
        if (isPlainObject(readItem)) {
          for (const rAlias of [
            'mcqs',
            'checkpointQuestions',
            'checkpoints',
            'readQuestions',
            'annotationQuestions',
            'items',
          ]) {
            if (Array.isArray(readItem[rAlias])) {
              if (
                (!Array.isArray(readItem.questions) || readItem.questions.length === 0) &&
                readItem[rAlias].length > 0
              ) {
                readItem.questions = readItem[rAlias];
              }
              delete readItem[rAlias];
              autoRepairedCount++;
            }
          }
          if (!Array.isArray(readItem.questions)) {
            readItem.questions = [];
            autoRepairedCount++;
          }
          autoRepairedCount += sanitizeMcqList(
            readItem.questions,
            `read[${rIdx}].questions`,
            issues,
            `les_rq_${rIdx + 1}`,
          );
        }
      });
    }
    autoRepairedCount += sanitizeMcqList(
      clone.practiceQuestions,
      'practiceQuestions',
      issues,
      'les_pq',
    );
  } else if ((rawStage === 'resource' || rawStage === 'resources') && isPlainObject(clone)) {
    for (const secKey of ['overview', 'objectives', 'introduction', 'key_words']) {
      if (isPlainObject(clone[secKey])) {
        if (!Array.isArray(clone[secKey].mcqs) && Array.isArray(clone[secKey].questions)) {
          clone[secKey].mcqs = clone[secKey].questions;
          delete clone[secKey].questions;
          autoRepairedCount++;
        }
        autoRepairedCount += sanitizeMcqList(
          clone[secKey].mcqs,
          `${secKey}.mcqs`,
          issues,
          `res_${secKey}_mcq`,
        );
      }
    }
    if (Array.isArray(clone.step_by_step_understanding)) {
      clone.step_by_step_understanding.forEach((topic: unknown, tIdx: number) => {
        if (isPlainObject(topic)) {
          if (!Array.isArray(topic.mcqs) && Array.isArray(topic.questions)) {
            topic.mcqs = topic.questions;
            delete topic.questions;
            autoRepairedCount++;
          }
          autoRepairedCount += sanitizeMcqList(
            topic.mcqs,
            `step_by_step_understanding[${tIdx}].mcqs`,
            issues,
            `res_t${tIdx + 1}_mcq`,
          );
          // Also sanitize MCQs inside worked-example `steps[].check_your_understanding`
          const exList = Array.isArray(topic.example)
            ? topic.example
            : isPlainObject(topic.example)
              ? [topic.example]
              : [];
          exList.forEach((ex: unknown, exIdx: number) => {
            if (isPlainObject(ex) && Array.isArray(ex.steps)) {
              ex.steps.forEach((step: unknown, sIdx: number) => {
                if (isPlainObject(step) && Array.isArray(step.check_your_understanding)) {
                  autoRepairedCount += sanitizeMcqList(
                    step.check_your_understanding,
                    `step_by_step_understanding[${tIdx}].example[${exIdx}].steps[${sIdx}].check_your_understanding`,
                    issues,
                    `res_t${tIdx + 1}_ex${exIdx + 1}_s${sIdx + 1}_cyu`,
                  );
                }
              });
            }
          });
          // Also sanitize MCQs inside topic `guided_practice`
          autoRepairedCount += sanitizeGuidedPracticeBlock(
            topic.guided_practice,
            `step_by_step_understanding[${tIdx}].guided_practice`,
            issues,
            `res_t${tIdx + 1}`,
          );
        }
      });
    }
    // Also sanitize top-level `guided_practice` if present
    autoRepairedCount += sanitizeGuidedPracticeBlock(
      clone.guided_practice,
      'guided_practice',
      issues,
      'res_root',
    );
    for (const assessKey of ['exercise', 'assignment']) {
      const block = clone[assessKey];
      if (isPlainObject(block)) {
        autoRepairedCount += sanitizeMcqList(
          block.multiple_choice,
          `${assessKey}.multiple_choice`,
          issues,
          `res_${assessKey}_mcq`,
        );
        autoRepairedCount += sanitizeMcqList(
          block.mcqs,
          `${assessKey}.mcqs`,
          issues,
          `res_${assessKey}_mcqs`,
        );
        autoRepairedCount += sanitizeMcqList(
          block.questions,
          `${assessKey}.questions`,
          issues,
          `res_${assessKey}_q`,
        );
        if (isPlainObject(block.fill_in_the_blank)) {
          autoRepairedCount += sanitizeNonMcqQuestionList(
            block.fill_in_the_blank.questions,
            `${assessKey}.fill_in_the_blank.questions`,
            issues,
            false,
            true,
            `res_${assessKey}_fib`,
          );
        }
        autoRepairedCount += sanitizeNonMcqQuestionList(
          block.true_or_false,
          `${assessKey}.true_or_false`,
          issues,
          true,
          false,
          `res_${assessKey}_tf`,
        );
        autoRepairedCount += sanitizeNonMcqQuestionList(
          block.open_ended,
          `${assessKey}.open_ended`,
          issues,
          false,
          false,
          `res_${assessKey}_oe`,
        );
      }
    }
  }

  return {
    valid: issues.length === 0,
    repairedAfter: clone,
    issues,
    autoRepairedCount,
  };
}
