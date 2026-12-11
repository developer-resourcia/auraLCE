import React from 'react';
import katex from 'katex';

/**
 * Shared rich-text renderer for question / option / explanation strings.
 *
 * Supports (all optional, plain text passes straight through):
 *   • {braced} segments  → bold
 *   • Inline math         → $ … $   or  \( … \)
 *   • Display math        → $$ … $$  or  \[ … \]
 *
 * LaTeX lives inside the plain text string — no schema change is needed. Authors
 * or the AI simply embed math with the delimiters above. Rendering is done with
 * KaTeX (already bundled + CSS imported globally in styles/index.css). Invalid
 * LaTeX falls back to the raw source text instead of throwing.
 *
 * The $…$ rule follows pandoc's convention to avoid treating currency as math:
 * the opening $ is not followed by whitespace, the closing $ is not preceded by
 * whitespace and not immediately followed by a digit (so "$5 and $10" is left
 * untouched).
 */

// Display: $$…$$ or \[…\]   Inline: \(…\) or $…$ (optionally wrapped in {…} for bold emphasis)
const MATH_RE =
  /\{\s*(\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?!\s)((?:\\\$|[^$])+?)(?<!\s)\$(?!\d))\s*\}|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?!\s)((?:\\\$|[^$])+?)(?<!\s)\$(?!\d)/g;

// Fallback for standalone LaTeX commands outside $…$ delimiters (e.g. \frac{1}{2}, \sqrt{x}, \times)
const BARE_LATEX_RE =
  /\\(?:frac|dfrac|tfrac)\s*\{(?:[^{}]|\{[^{}]*\})*\}\s*\{(?:[^{}]|\{[^{}]*\})*\}|\\sqrt(?:\[[^\]]*\])?\s*\{(?:[^{}]|\{[^{}]*\})*\}|\\(?:text|textbf|textit|mathrm|mathbf)\s*\{(?:[^{}]|\{[^{}]*\})*\}|\\(?:times|div|pm|mp|cdot|leq|geq|neq|approx|equiv|sim|propto|infty|pi|theta|alpha|beta|gamma|delta|lambda|mu|sigma|omega|Delta|Omega|degree|circ|angle|triangle|perp|parallel|subset|subseteq|cup|cap|in|notin|forall|exists|rightarrow|leftarrow|Rightarrow|Leftarrow)\b/g;

function normalizeLatexEscapes(input: string): string {
  return input
    // Recover control characters produced when single-backslash JSON escapes collided with LaTeX commands
    .replace(/\x0c(rac\b|orall\b)/g, '\\f$1')
    .replace(/\t(imes\b|ext(?:bf|it|rm)?\b|frac\b|heta\b|riangle\b|au\b|o\b)/g, '\\t$1')
    .replace(/\x08(egin\b|eta\b|ar\b|inom\b|ig(?:ger|l|r)?\b)/g, '\\b$1')
    .replace(/\r(ight(?:arrow|harpoondown|harpoonup)?\b|ho\b|angle\b)/g, '\\r$1')
    // Collapse accidental double backslashes before common LaTeX commands
    .replace(/\\\\(?=(?:frac|dfrac|tfrac|sqrt|times|div|pm|mp|cdot|leq|geq|neq|approx|equiv|sim|propto|infty|pi|theta|alpha|beta|gamma|delta|lambda|mu|sigma|omega|Delta|Omega|degree|circ|angle|triangle|perp|parallel|text|textbf|textit|mathrm|mathbf|left|right|begin|end)\b)/g, '\\');
}

export function hasQuestionLatexOrBrace(text: string): boolean {
  if (!text || typeof text !== 'string') return false;
  const normalized = normalizeLatexEscapes(text);
  MATH_RE.lastIndex = 0;
  if (MATH_RE.test(normalized)) return true;
  BARE_LATEX_RE.lastIndex = 0;
  if (BARE_LATEX_RE.test(normalized)) return true;
  return /\{[^{}\n]+\}/.test(normalized);
}

function renderMath(tex: string, displayMode: boolean, key: React.Key, bold = false): React.ReactNode {
  try {
    const html = katex.renderToString(tex, {
      displayMode,
      throwOnError: true,
      output: 'html',
    });
    return (
      <span
        key={key}
        className={`${displayMode ? 'block my-2 text-center overflow-x-auto' : 'inline'}${bold ? ' font-bold' : ''}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  } catch {
    // Invalid LaTeX → show the raw source so nothing disappears.
    return <React.Fragment key={key}>{displayMode ? `$$${tex}$$` : `$${tex}$`}</React.Fragment>;
  }
}

// Split a plain (non-$math$) run on standalone LaTeX commands and {braced} segments.
function renderPlainAndBareLatex(text: string, keyPrefix: string): React.ReactNode[] {
  if (!text) return [];
  if (text.includes('\\')) {
    const out: React.ReactNode[] = [];
    let last = 0;
    let m: RegExpExecArray | null;
    BARE_LATEX_RE.lastIndex = 0;
    while ((m = BARE_LATEX_RE.exec(text)) !== null) {
      if (m.index > last) {
        out.push(...renderBold(text.slice(last, m.index), `${keyPrefix}-p${last}`));
      }
      out.push(renderMath(m[0], false, `${keyPrefix}-bm${m.index}`));
      last = m.index + m[0].length;
    }
    if (out.length > 0) {
      if (last < text.length) {
        out.push(...renderBold(text.slice(last), `${keyPrefix}-p${last}`));
      }
      return out;
    }
  }
  return renderBold(text, keyPrefix);
}

// Split a plain (non-math) run on {braced} segments, rendering them bold.
function renderBold(text: string, keyPrefix: string): React.ReactNode[] {
  if (!text.includes('{')) return [<React.Fragment key={keyPrefix}>{text}</React.Fragment>];
  return text.split(/(\{[^{}]+\})/g).map((part, i) => {
    if (part.startsWith('{') && part.endsWith('}') && part.length > 2) {
      const inner = part.slice(1, -1);
      return (
        <strong key={`${keyPrefix}-${i}`} className="font-semibold">
          {inner.includes('\\') || inner.includes('$') ? renderQuestionText(inner) : inner}
        </strong>
      );
    }
    return <React.Fragment key={`${keyPrefix}-${i}`}>{part}</React.Fragment>;
  });
}

export function renderQuestionText(rawText: string): React.ReactNode {
  if (!rawText) return rawText;
  const text = normalizeLatexEscapes(rawText);

  // Fast path: no math delimiters at all → just handle {bold}.
  if (!/[$\\]/.test(text)) {
    return text.includes('{') ? <>{renderBold(text, 'b')}</> : text;
  }

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const re = new RegExp(MATH_RE.source, 'g');

  while ((match = re.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(...renderPlainAndBareLatex(text.slice(lastIndex, match.index), `t${lastIndex}`));
    }
    const [
      full,
      bracedFull,
      bDisp1,
      bDisp2,
      bInl1,
      bInl2,
      disp1,
      disp2,
      inl1,
      inl2,
    ] = match;
    const isBraced = bracedFull !== undefined;
    const displayMode = (bDisp1 ?? bDisp2 ?? disp1 ?? disp2) !== undefined;
    const tex = (bDisp1 ?? bDisp2 ?? bInl1 ?? bInl2 ?? disp1 ?? disp2 ?? inl1 ?? inl2 ?? '').trim();
    nodes.push(renderMath(tex, displayMode, `m${match.index}`, isBraced));
    lastIndex = match.index + full.length;
  }

  if (lastIndex < text.length) {
    nodes.push(...renderPlainAndBareLatex(text.slice(lastIndex), `t${lastIndex}`));
  }

  return <>{nodes}</>;
}
