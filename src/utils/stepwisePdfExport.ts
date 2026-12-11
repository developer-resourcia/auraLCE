/**
 * StepWise Cartridge — PDF Template
 *
 * Dedicated renderer for the StepWise JSON structure. Can be used in two ways:
 *   1. Standalone:  buildStepwisePdf(content, title)  → jsPDF
 *   2. Integrated:  renderStepwiseContent(ctx, content)  — used by chapterPdfExport.ts
 */

import jsPDF from 'jspdf';
import type { StepwiseAssets, RasterAsset } from './stepwiseEquationAssets';

// ─── Layout ──────────────────────────────────────────────────────────────────
export const M = 18;               // margin (matches chapterPdfExport.ts)
export const PW = 210;             // page width mm
const PH = 297;             // page height mm
export const CW = PW - M * 2;     // content width = 174
const SAFE = PH - 22;       // bottom safe line

// ─── Shared Ctx (compatible with chapterPdfExport.ts) ────────────────────────
export interface Ctx {
  doc: jsPDF;
  y: number;
  pageNum: number;
  chapterTitle?: string;
  // Pre-rendered equation/image raster assets, keyed by their raw source string.
  assets?: StepwiseAssets;
  // When true we are measuring a block's height on a scratch doc — page breaks
  // are suppressed so ctx.y accumulates the block's full, uninterrupted height.
  measuring?: boolean;
  // Auto-fit knobs used by the chapter-opener container so the whole opener
  // (Overview → Introduction) is guaranteed to fit on one page. sscale scales
  // every inter-element gap; hfont/bfont override the header/body point sizes.
  sscale?: number;
  hfont?: number;
  bfont?: number;
}

// ─── Color palette ────────────────────────────────────────────────────────────
export const C = {
  indigo:    [63,  81, 181] as [number, number, number],
  indigoL:   [235,237,254] as [number, number, number],
  indigoDim: [92, 107, 192] as [number, number, number],
  violet:    [109, 40, 217] as [number, number, number],
  violetL:   [243,232,255] as [number, number, number],
  rose:      [225, 29,  72] as [number, number, number],
  roseL:     [255,228,230] as [number, number, number],
  amber:     [180, 83,   9] as [number, number, number],
  amberL:    [254,243,199] as [number, number, number],
  emerald:   [ 4, 120, 87] as [number, number, number],
  emeraldL:  [209,250,229] as [number, number, number],
  slate9:    [ 15, 23, 42] as [number, number, number],
  slate7:    [ 51, 65, 85] as [number, number, number],
  slate5:    [100,116,139] as [number, number, number],
  slate3:    [203,213,225] as [number, number, number],
  white:     [255,255,255] as [number, number, number],
};

// Step card palette — cycles across worked example steps
const STEP_PAL = [
  { bg: C.indigoL,  accent: C.indigo  },
  { bg: C.violetL,  accent: C.violet  },
  { bg: C.amberL,   accent: C.amber   },
  { bg: C.emeraldL, accent: C.emerald },
  { bg: C.roseL,    accent: C.rose    },
];

// ─── Page helpers ─────────────────────────────────────────────────────────────

function addPage(ctx: Ctx) {
  if (ctx.measuring) return;   // suppressed during height measurement
  ctx.doc.addPage();
  ctx.pageNum++;
  ctx.y = M + 4;

  // Running header strip
  if (ctx.chapterTitle) {
    ctx.doc.setFillColor(...C.indigo);
    ctx.doc.rect(0, 0, PW, 10, 'F');
    ctx.doc.setFontSize(12);
    ctx.doc.setFont('helvetica', 'normal');
    ctx.doc.setTextColor(...C.white);
    ctx.doc.text(ctx.chapterTitle, M, 5.4, { baseline: 'middle' });
    ctx.doc.text(String(ctx.pageNum), PW - M, 5.4, { align: 'right', baseline: 'middle' });
    // Extra breathing room below the running header strip so the first line /
    // section header on continuation pages is not crowded against the blue bar.
    ctx.y = 20;
  }
}

export function check(ctx: Ctx, need: number) {
  if (ctx.y + need > SAFE) addPage(ctx);
}

// Measures how much vertical space a render block consumes, without drawing on
// the real document. Renders onto a throwaway page with page breaks suppressed
// so the returned height is the block's full, uninterrupted extent. Used to keep
// a worked-example step together on a single page.
function measureHeight(base: Ctx, render: (c: Ctx) => void): number {
  const scratch: Ctx = {
    doc: new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' }),
    y: base.y,
    pageNum: base.pageNum,
    chapterTitle: base.chapterTitle,
    assets: base.assets,
    measuring: true,
    sscale: base.sscale,
    hfont: base.hfont,
    bfont: base.bfont,
  };
  const y0 = scratch.y;
  render(scratch);
  return scratch.y - y0;
}

// ─── Text primitives ──────────────────────────────────────────────────────────

// Enforced textbook type scale (pt) — the single source of truth for every text
// element. Section headers 13, sub-headers 12, all running content 11. Content is
// justified and everything uses 1.5 line spacing.
export const SECTION_HEAD = 13;  // section headers (OVERVIEW, INTRODUCTION, …)
export const SUB_HEAD = 12;      // sub-headers (topic, step title, category, labels)
export const BODY = 11;          // all running content
// 1.5 line spacing: baseline-to-baseline = 1.5 × font size.
// lineH(mm) = size(pt) × (25.4/72) × 1.5 = size × 0.529.
const LEADING = 0.529;
const PARA_GAP = 2.4;  // space after a paragraph (mm)

interface TxtOpts {
  size?:    number;
  bold?:    boolean;
  italic?:  boolean;
  color?:   [number, number, number];
  indent?:  number;
  maxW?:    number;
  lh?:      number;
  align?:   'left' | 'right' | 'center' | 'justify';
  after?:   number;   // trailing space (mm) — defaults to PARA_GAP
}

export function txt(ctx: Ctx, s: string, opts: TxtOpts = {}) {
  const {
    size   = BODY,
    bold   = false,
    italic = false,
    color  = C.slate9,
    indent = 0,
    maxW,
    lh,
    align  = 'justify',   // content is justified by default (textbook standard)
    after  = PARA_GAP,
  } = opts;

  if (!s) return;
  ctx.doc.setFontSize(size);
  ctx.doc.setFont(
    'helvetica',
    bold ? (italic ? 'bolditalic' : 'bold') : (italic ? 'italic' : 'normal'),
  );
  ctx.doc.setTextColor(...color);

  const w     = (maxW ?? CW) - indent;
  let lines   = ctx.doc.splitTextToSize(curly(s), w) as string[];
  lines       = fixWidow(lines);   // avoid a lone word on the last line
  const lineH = lh ?? size * LEADING;
  const left  = M + indent;

  // Orphan control: keep the first two lines of a paragraph together so a
  // paragraph never begins with a single line stranded at the page bottom.
  check(ctx, Math.min(2, lines.length) * lineH + 1);

  lines.forEach((line, i) => {
    check(ctx, lineH);
    const isLast = i === lines.length - 1;
    if (align === 'justify' && !isLast) {
      // Justify every line except the paragraph's last (textbook standard).
      const words = line.split(' ').filter(Boolean);
      if (words.length > 1) {
        const wordsW = words.reduce((a, wd) => a + ctx.doc.getTextWidth(wd), 0);
        const extra = (w - wordsW) / (words.length - 1);
        let x = left;
        words.forEach(wd => { ctx.doc.text(wd, x, ctx.y); x += ctx.doc.getTextWidth(wd) + extra; });
      } else {
        ctx.doc.text(line, left, ctx.y);
      }
    } else {
      const x = align === 'right' ? PW - M : align === 'center' ? PW / 2 : left;
      ctx.doc.text(line, x, ctx.y, align === 'right' || align === 'center' ? { align } : undefined);
    }
    ctx.y += lineH;
  });
  ctx.y += after;
}

export function gap(ctx: Ctx, h = 4) { ctx.y += h * (ctx.sscale ?? 1); }

// A list item with a hanging indent: the marker sits in the gutter and wrapped
// lines align under the text, not under the marker (textbook list style).
interface BulletOpts { size?: number; indent?: number; color?: [number, number, number]; marker?: string; after?: number; }
export function bullet(ctx: Ctx, text: string, opts: BulletOpts = {}) {
  const size = opts.size ?? BODY;
  const ind = opts.indent ?? 4;
  const color = opts.color ?? C.slate9;
  const marker = opts.marker ?? '•';
  if (!text) return;
  ctx.doc.setFontSize(size);
  ctx.doc.setFont('helvetica', 'normal');
  const hang = ctx.doc.getTextWidth(marker) + 1.8;
  check(ctx, size * LEADING);
  ctx.doc.setTextColor(...color);
  ctx.doc.text(marker, M + ind, ctx.y);
  txt(ctx, text, { size, indent: ind + hang, color, align: 'justify', after: opts.after ?? 1.4 });
}

export function hrule(ctx: Ctx, color = C.slate3, lw = 0.25) {
  check(ctx, 4);
  ctx.doc.setDrawColor(...color);
  ctx.doc.setLineWidth(lw);
  ctx.doc.line(M, ctx.y, PW - M, ctx.y);
  ctx.y += 3;
}

// ─── Section heading ──────────────────────────────────────────────────────────

export function secHead(ctx: Ctx, label: string, _col: [number, number, number] = C.indigo) {
  // Clean, accent-free section header: bold uppercase label in ink over a thin
  // hairline rule. Compact by design so the whole opener fits on one page.
  const fs = ctx.hfont ?? SECTION_HEAD;
  gap(ctx, 5);
  check(ctx, fs * 0.35 + 5);
  ctx.doc.setFontSize(fs);
  ctx.doc.setFont('helvetica', 'bold');
  ctx.doc.setTextColor(...C.slate9);
  ctx.doc.text(label.toUpperCase(), M, ctx.y + fs * 0.35, { charSpace: 0.5 });
  ctx.y += fs * 0.35 + 1.6 * (ctx.sscale ?? 1);
  hrule(ctx, C.slate3, 0.4);
  gap(ctx, 7.5);
}

// ─── Topic heading (inside step-by-step section) ──────────────────────────────

function topicHead(ctx: Ctx, label: string, n: number, first = false) {
  // Accent-free numbered sub-heading (no colored box). Bold ink over a thin rule.
  // The first topic sits tight under the section header; later topics get air.
  if (first) ctx.y -= 4.5;
  else gap(ctx, 5);
  ctx.doc.setFontSize(SUB_HEAD);
  ctx.doc.setFont('helvetica', 'bold');
  const heading = ctx.doc.splitTextToSize(`${n}. ${label}`, CW) as string[];
  const lineH = SUB_HEAD * LEADING;
  check(ctx, heading.length * lineH + 6);
  ctx.doc.setTextColor(...C.slate9);
  ctx.doc.text(heading, M, ctx.y + SUB_HEAD * 0.35, { lineHeightFactor: 1.5 });
  ctx.y += (heading.length - 1) * lineH + SUB_HEAD * 0.35 + 1.6;
  hrule(ctx, C.slate3, 0.4);
  gap(ctx, 4);
}

// ─── Text cleaners ────────────────────────────────────────────────────────────

/**
 * Convert straight quotes/apostrophes to typographic (curly) ones — the single
 * biggest tell of professional typesetting. Idempotent: curly input is left
 * untouched. Also promotes " -- " / "--" to an em dash and "..." to an ellipsis.
 */
export function curly(s: string): string {
  if (!s) return s;
  return s
    .replace(/---/g, '—')                        // triple hyphen → em dash
    .replace(/(\S)--(\S)/g, '$1—$2')             // word--word → em dash
    .replace(/\.\.\./g, '…')                     // ... → ellipsis
    .replace(/(^|[\s([{<—"])'/g, '$1‘')     // opening single quote
    .replace(/'/g, '’')                           // closing single / apostrophe
    .replace(/(^|[\s([{<—‘])"/g, '$1“') // opening double quote
    .replace(/"/g, '”');                          // closing double quote
}

/** Strip %Pill%, %Bold%, %Highlight%, %Underline%, %strikethrough% markers. */
export function clean(s: unknown): string {
  if (!s || typeof s !== 'string') return '';
  return curly(s
    .replace(/%(?:Pill|Bold|Underline|Highlight|Italic|strikethrough)(?:,[^%]*)?%/gi, '')
    .replace(/\{([^}]+)\}/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim());
}

// ─── Bullet enforcer ──────────────────────────────────────────────────────────
// Bullet data arrives in many shapes across cartridges: plain strings, a single
// newline-joined string, arrays of strings, or arrays of objects (e.g.
// { text }, { point }, { title, bullet_points: [...] }). This normalizer flattens
// ANY of those into renderable items so bullet points are never silently dropped.
export interface BulletItem { title?: string; lines: string[] }

function strFromObj(o: Record<string, unknown>): string {
  for (const k of ['text', 'explanation', 'content', 'point', 'value', 'description', 'bullet', 'item', 'label', 'name']) {
    const v = o[k];
    if (typeof v === 'string' && v.trim()) return v;
  }
  return '';
}

export function normBulletItems(raw: unknown): BulletItem[] {
  const items: BulletItem[] = [];
  const pushLine = (s: unknown) => {
    if (typeof s !== 'string') return;
    s.split(/\r?\n/).forEach(part => { const t = clean(part); if (t) items.push({ lines: [t] }); });
  };
  const nestedKeys = ['bullet_points', 'points', 'items', 'children', 'sub', 'subpoints', 'lines'];
  const visit = (b: unknown) => {
    if (b == null) return;
    if (typeof b === 'string') { pushLine(b); return; }
    if (typeof b === 'number' || typeof b === 'boolean') { const t = clean(String(b)); if (t) items.push({ lines: [t] }); return; }
    if (Array.isArray(b)) { b.forEach(visit); return; }
    if (typeof b === 'object') {
      const obj = b as Record<string, unknown>;
      const nested = nestedKeys.find(k => Array.isArray(obj[k]));
      const title = typeof obj.title === 'string' ? clean(obj.title) : '';
      if (title || nested) {
        const lines: string[] = [];
        if (nested) for (const x of obj[nested] as unknown[]) {
          if (typeof x === 'string') { const t = clean(x); if (t) lines.push(t); }
          else if (x && typeof x === 'object') { const t = clean(strFromObj(x as Record<string, unknown>)); if (t) lines.push(t); }
        }
        // No nested array — surface the object's own body text (e.g. an
        // `explanation`) as the line so a titled item is never left empty.
        if (!lines.length) { const body = clean(strFromObj(obj)); if (body) lines.push(body); }
        if (title || lines.length) { items.push({ title: title || undefined, lines }); return; }
      }
      const direct = strFromObj(obj);
      if (direct) { pushLine(direct); return; }
      // Last resort: surface any string values so nothing is lost.
      Object.values(obj).forEach(v => pushLine(v));
    }
  };
  visit(raw);
  return items;
}

/**
 * Widow control: if a wrapped paragraph's last line is a single word and the
 * previous line can spare one, pull a word down so the last line has ≥2 words.
 */
function fixWidow(lines: string[]): string[] {
  if (lines.length < 2) return lines;
  const out = [...lines];
  const last = out[out.length - 1].trim();
  if (last && last.split(/\s+/).length === 1) {
    const prev = out[out.length - 2].split(/\s+/);
    if (prev.length > 2) {
      const moved = prev.pop() as string;
      out[out.length - 2] = prev.join(' ');
      out[out.length - 1] = `${moved} ${last}`;
    }
  }
  return out;
}

// ─── Data normalizers ─────────────────────────────────────────────────────────

/** Extract plain string lines from overview/objectives/introduction fields. */
export function normText(v: unknown): string[] {
  if (!v) return [];
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.flatMap(x => normText(x)).filter(Boolean);
  if (typeof v === 'object') {
    const obj = v as Record<string, unknown>;
    if (Array.isArray(obj.text)) return normText(obj.text);
  }
  return [];
}

/** Extract key-word term/definition pairs. */
export function normKeyWords(v: unknown): { word: string; definition: string }[] {
  if (!v) return [];
  const arr = Array.isArray(v)
    ? v
    : Array.isArray((v as any).terms)
    ? (v as any).terms
    : [];
  return arr
    .map((k: any) => ({
      word:       String(k.word ?? k.term ?? '').trim(),
      definition: String(k.definition ?? k.meaning ?? '').trim(),
    }))
    .filter(k => k.word);
}

/** Flatten a step's value.content rows to readable text lines. */
function normValueRows(value: unknown): string[] {
  if (!value) return [];
  const v = value as any;

  if (v.type === 'equation') {
    // LaTeX can't render in PDF; show a placeholder
    const raw = Array.isArray(v.content)
      ? v.content
          .map((r: any) =>
            Array.isArray(r.row)
              ? r.row.map((n: any) => String(n.data ?? '')).join(' ')
              : String(r),
          )
          .join(' | ')
      : String(v.content ?? '');
    return raw ? [`[Equation: ${raw.slice(0, 100)}]`] : [];
  }

  if (v.type === 'image') return ['[Image]'];

  // text type — ContentRow[]
  const content = v.content ?? v;
  if (Array.isArray(content)) {
    if (typeof content[0] === 'string') return content.map(clean).filter(Boolean);
    return [...content]
      .sort((a: any, b: any) => (a.row_index ?? 0) - (b.row_index ?? 0))
      .flatMap((row: any) =>
        Array.isArray(row.row)
          ? row.row.map((n: any) => clean(n.data ?? '')).filter(Boolean)
          : [],
      );
  }
  if (typeof content === 'string') return [clean(content)];
  return [];
}

// ─── Worked-example renderer ──────────────────────────────────────────────────

// Worked-example header bar (shared by the vector and image renderers).
function drawExampleLabel(ctx: Ctx, label: string) {
  // Accent-free label: bold uppercase ink over a thin hairline rule.
  ctx.doc.setFontSize(SUB_HEAD);
  ctx.doc.setFont('helvetica', 'bold');
  ctx.doc.setTextColor(...C.slate9);
  ctx.doc.text(label.toUpperCase(), M, ctx.y + SUB_HEAD * 0.35, { charSpace: 0.5 });
  ctx.y += SUB_HEAD * 0.35 + 1.6;
  hrule(ctx, C.slate3, 0.4);
  ctx.y += 7.5;   // breathing room before content
}

// ─── Rich-text inline drawer ──────────────────────────────────────────────────
// Mirrors the cartridge's applyTextFormat markers so the PDF shows pills, bold,
// underline, highlight and strikethrough exactly as the renderer does.
const PX_TO_MM = 25.4 / 96;

interface RunStyle {
  bold?: boolean;
  underline?: boolean;
  strike?: boolean;
  highlight?: string;
  color?: [number, number, number];
}

type Atom =
  | { type: 'word'; text: string; style: RunStyle }
  | { type: 'space'; style: RunStyle }
  | { type: 'pill'; text: string; color?: string };

function hexToRgb(hex?: string): [number, number, number] | undefined {
  if (!hex) return undefined;
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  if (h.length < 6) return undefined;
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function parseAtoms(rawInput: string): Atom[] {
  const atoms: Atom[] = [];
  if (!rawInput || typeof rawInput !== 'string') return atoms;
  const input = curly(rawInput);   // typographic quotes/dashes in formatted text
  const style: RunStyle = {};
  let i = 0;

  const pushText = (txt: string, st: RunStyle) => {
    for (const p of txt.split(/(\s+)/)) {
      if (!p) continue;
      if (/^\s+$/.test(p)) atoms.push({ type: 'space', style: { ...st } });
      else atoms.push({ type: 'word', text: p, style: { ...st } });
    }
  };

  while (i < input.length) {
    const rest = input.slice(i);

    // Pill — atomic block from opening to matching close marker.
    const pillOpen = /^%Pill(?:,(#[0-9a-fA-F]{3,8}))?%/.exec(rest);
    if (pillOpen) {
      const after = rest.slice(pillOpen[0].length);
      const close = /%Pill(?:,[^%]*)?%/.exec(after);
      const inner = close ? after.slice(0, close.index) : after;
      atoms.push({ type: 'pill', text: clean(inner), color: pillOpen[1] });
      i += pillOpen[0].length + (close ? close.index + close[0].length : after.length);
      continue;
    }

    // Toggle markers.
    const tog = /^%(Bold|Underline|strikethrough|Highlight)(?:,(#[0-9a-fA-F]{3,8}))?%/.exec(rest);
    if (tog) {
      const tag = tog[1];
      const color = tog[2];
      if (tag === 'Bold') {
        if (!style.bold) { style.bold = true; if (color) style.color = hexToRgb(color); }
        else { style.bold = false; style.color = undefined; }
      } else if (tag === 'Underline') {
        style.underline = !style.underline;
        style.color = style.underline ? hexToRgb(color) : undefined;
      } else if (tag === 'strikethrough') {
        style.strike = !style.strike;
      } else if (tag === 'Highlight') {
        style.highlight = style.highlight ? undefined : (color ?? '#fef08a');
      }
      i += tog[0].length;
      continue;
    }

    // {brace} → bold shorthand.
    if (rest[0] === '{') {
      const end = rest.indexOf('}');
      if (end >= 0) {
        pushText(rest.slice(1, end), { ...style, bold: true });
        i += end + 1;
        continue;
      }
    }

    // Plain run up to the next marker/brace.
    const nextIdx = rest.search(/%(?:Bold|Underline|strikethrough|Highlight|Pill)(?:,[^%]*)?%|\{/);
    if (nextIdx === -1) { pushText(rest, style); break; }
    if (nextIdx === 0) { pushText(rest[0], style); i += 1; }       // stray char — consume one
    else { pushText(rest.slice(0, nextIdx), style); i += nextIdx; }
  }
  return atoms;
}

interface RichOpts {
  size?: number;
  color?: [number, number, number];
  indent?: number;
  align?: 'left' | 'center';
  maxW?: number;
  lh?: number;
  boldAll?: boolean;
}

// Draws formatted text with word-wrap, advancing ctx.y. Handles page breaks.
function drawRich(ctx: Ctx, input: string, opts: RichOpts = {}) {
  const doc = ctx.doc;
  const size = opts.size ?? 10;
  const base = opts.color ?? C.slate9;
  const indent = opts.indent ?? 0;
  const align = opts.align ?? 'left';
  const startX = M + indent;
  const availW = opts.maxW ?? (CW - indent);
  const lh = opts.lh ?? size * LEADING;
  const PILL_PADX = 1.6;
  const boldAll = opts.boldAll ?? false;

  const atoms = parseAtoms(input);
  if (atoms.length === 0) return;

  const spaceW = () => { doc.setFontSize(size); doc.setFont('helvetica', 'normal'); return doc.getTextWidth(' '); };
  const wordW = (a: Extract<Atom, { type: 'word' }>) => {
    doc.setFontSize(size); doc.setFont('helvetica', (a.style.bold || boldAll) ? 'bold' : 'normal');
    return doc.getTextWidth(a.text);
  };
  const pillW = (a: Extract<Atom, { type: 'pill' }>) => {
    doc.setFontSize(size); doc.setFont('helvetica', 'bold');
    return doc.getTextWidth(a.text) + PILL_PADX * 2;
  };

  type LT = { atom: Atom; w: number };
  let line: LT[] = [];
  let lineW = 0;

  const flush = () => {
    while (line.length && line[line.length - 1].atom.type === 'space') { lineW -= line[line.length - 1].w; line.pop(); }
    if (line.length === 0) { ctx.y += lh; return; }
    check(ctx, lh + 1);
    let x = align === 'center' ? startX + Math.max(0, (availW - lineW) / 2) : startX;
    for (const { atom, w } of line) {
      if (atom.type === 'space') { x += w; continue; }
      if (atom.type === 'pill') {
        const rgb = hexToRgb(atom.color) ?? [224, 231, 255];
        const txtRgb: [number, number, number] = atom.color ? [255, 255, 255] : [67, 56, 202];
        const ph = size * 0.52;
        doc.setFillColor(...rgb);
        doc.roundedRect(x, ctx.y - ph * 0.78, w, ph, ph * 0.45, ph * 0.45, 'F');
        doc.setFont('helvetica', 'bold'); doc.setFontSize(size);
        doc.setTextColor(...txtRgb);
        doc.text(atom.text, x + PILL_PADX, ctx.y);
        x += w;
        continue;
      }
      const st = atom.style;
      doc.setFont('helvetica', (st.bold || boldAll) ? 'bold' : 'normal'); doc.setFontSize(size);
      const col = st.color ?? base;
      if (st.highlight) {
        const hrgb = hexToRgb(st.highlight) ?? [254, 240, 138];
        doc.setFillColor(...hrgb);
        doc.rect(x, ctx.y - size * 0.36, w, size * 0.46, 'F');
      }
      doc.setTextColor(...col);
      doc.text(atom.text, x, ctx.y);
      if (st.underline) { doc.setDrawColor(...col); doc.setLineWidth(0.3); doc.line(x, ctx.y + 0.6, x + w, ctx.y + 0.6); }
      if (st.strike) { doc.setDrawColor(...col); doc.setLineWidth(0.3); doc.line(x, ctx.y - size * 0.12, x + w, ctx.y - size * 0.12); }
      x += w;
    }
    ctx.y += lh;
    line = [];
    lineW = 0;
  };

  for (const atom of atoms) {
    const w = atom.type === 'space' ? spaceW() : atom.type === 'pill' ? pillW(atom) : wordW(atom);
    if (atom.type === 'space') { if (line.length === 0) continue; line.push({ atom, w }); lineW += w; continue; }
    if (lineW + w > availW && line.length > 0) flush();
    line.push({ atom, w });
    lineW += w;
  }
  if (line.length) flush();
}

// ─── Inline rich-text (single line, no wrap) ──────────────────────────────────
// Used inside value rows where cells sit side-by-side. Unlike drawRich, this
// draws all atoms on one baseline at a fixed vertical midpoint and returns the
// width, so a cell keeps its inline pills / highlight / bold within the row.
const INLINE_PILL_PAD = 2;

function drawInline(ctx: Ctx, atoms: Atom[], x: number, yMid: number, size: number, baseColor: [number, number, number], boldAll = false) {
  const doc = ctx.doc;
  for (const a of atoms) {
    if (a.type === 'space') { doc.setFontSize(size); doc.setFont('helvetica', 'normal'); x += doc.getTextWidth(' '); continue; }
    if (a.type === 'pill') {
      doc.setFontSize(size); doc.setFont('helvetica', 'bold');
      const tw = doc.getTextWidth(a.text);
      const pw = tw + INLINE_PILL_PAD * 2;
      const ph = size * 0.52;
      const rgb = hexToRgb(a.color) ?? [224, 231, 255];
      const txtRgb: [number, number, number] = a.color ? [255, 255, 255] : [67, 56, 202];
      doc.setFillColor(...rgb);
      doc.roundedRect(x, yMid - ph / 2, pw, ph, ph * 0.45, ph * 0.45, 'F');
      doc.setTextColor(...txtRgb);
      doc.text(a.text, x + pw / 2, yMid, { align: 'center', baseline: 'middle' });
      x += pw + 1;
      continue;
    }
    const st = a.style;
    doc.setFontSize(size); doc.setFont('helvetica', (st.bold || boldAll) ? 'bold' : 'normal');
    const tw = doc.getTextWidth(a.text);
    const col = st.color ?? baseColor;
    if (st.highlight) { const hrgb = hexToRgb(st.highlight) ?? [254, 240, 138]; doc.setFillColor(...hrgb); doc.rect(x, yMid - size * 0.18, tw, size * 0.36, 'F'); }
    doc.setTextColor(...col);
    doc.text(a.text, x, yMid, { baseline: 'middle' });
    if (st.underline) { doc.setDrawColor(...col); doc.setLineWidth(0.3); doc.line(x, yMid + size * 0.2, x + tw, yMid + size * 0.2); }
    if (st.strike) { doc.setDrawColor(...col); doc.setLineWidth(0.3); doc.line(x, yMid, x + tw, yMid); }
    x += tw;
  }
}

// ─── Equation / image asset placement ─────────────────────────────────────────
function placeAsset(ctx: Ctx, asset: RasterAsset, opts: { maxW?: number; align?: 'left' | 'center'; scale?: number; padY?: number } = {}) {
  const maxW = opts.maxW ?? CW;
  const scale = opts.scale ?? 1;
  const padY = opts.padY ?? 0; // vertical breathing room above and below (mm)
  let w = asset.wPx * PX_TO_MM * scale;
  if (w > maxW) w = maxW;
  if (w < 4) w = Math.min(maxW, 4);
  let h = w * asset.ratio;
  const maxH = SAFE - (M + 4);
  if (h > maxH) { h = maxH; w = h / asset.ratio; }
  check(ctx, h + 2 + padY * 2);
  ctx.y += padY;
  const x = opts.align === 'left' ? M : M + (CW - w) / 2;
  ctx.doc.addImage(asset.png, 'PNG', x, ctx.y, w, h, undefined, 'FAST');
  ctx.y += h + 2 + padY;
}

// Small downward connector between value rows (mirrors the cartridge arrow).
function downArrow(ctx: Ctx, color: [number, number, number]) {
  check(ctx, 6);
  const cx = M + CW / 2;
  ctx.doc.setDrawColor(...color);
  ctx.doc.setLineWidth(0.6);
  ctx.doc.line(cx, ctx.y, cx, ctx.y + 3);
  ctx.doc.line(cx, ctx.y + 3.4, cx - 1.7, ctx.y + 1.5);
  ctx.doc.line(cx, ctx.y + 3.4, cx + 1.7, ctx.y + 1.5);
  ctx.y += 5.5;
}

// ─── Step value — faithful port of the cartridge's tree renderer ──────────────
// The cartridge treats a step's `value` as a small DAG. Text values are drawn by
// TreeContent: rows stacked vertically, nodes within a row laid out in equal
// columns, and curved arrows connecting each node to its parent(s) in the row
// above (with relay/ghost nodes inserted so every link spans one row). Arrows may
// carry an `exp_index` badge that keys into the step's "Follow this" list.
// Image/equation values are a simple vertical sequence with down-chevrons.

const VAL_SIZE = 11;      // value text size (mirrors the cartridge's ~1.19rem)
const PILL_PADX = 3;      // horizontal padding inside a full-pill chip
const T_GAP = 6;          // horizontal gap between cells in a tree row (mm)
const ROW_GAP = 13;       // vertical gap between rows — room for the arrows (mm)
const CELL_PADY = 1.6;    // vertical padding inside a text cell

// Parsed node model (mirrors ContentNode / ParentRef in the cartridge).
interface PNode { id: string; data: string; parents: { id: string; exp?: number }[]; isRelay?: boolean; }
interface PRow { row_index: number; row: PNode[]; }

interface CellDesc {
  kind: 'pill' | 'text';
  text: string;
  raw: string;
  color?: string;
  w: number;
}

function drawPillChip(ctx: Ctx, d: CellDesc, x: number, y: number, h: number, fontScale = 1) {
  const doc = ctx.doc;
  const rgb = hexToRgb(d.color) ?? [224, 231, 255];
  const txtRgb: [number, number, number] = d.color ? [255, 255, 255] : [67, 56, 202];
  doc.setFillColor(...rgb);
  doc.roundedRect(x, y, d.w, h, h / 2, h / 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(VAL_SIZE * fontScale);
  doc.setTextColor(...txtRgb);
  doc.text(d.text, x + d.w / 2, y + h / 2, { align: 'center', baseline: 'middle' });
}

// Coerce a raw parent_id (string | {id,exp_index} | array of either) to refs.
function toParents(pid: any): { id: string; exp?: number }[] {
  if (!pid) return [];
  const one = (p: any) => (typeof p === 'string' ? { id: p } : { id: String(p.id), exp: p.exp_index });
  if (Array.isArray(pid)) return pid.filter(Boolean).map(one);
  if (typeof pid === 'object' || typeof pid === 'string') return [one(pid)];
  return [];
}

// Port of normalizeStepValue → always returns rows of nodes.
function normalizeValue(value: any): { type: 'text' | 'image' | 'equation'; rows: PRow[] } {
  if (!value) return { type: 'image', rows: [] };
  if (typeof value === 'string') {
    return { type: 'image', rows: [{ row_index: 1, row: [{ id: '__root', data: value, parents: [] }] }] };
  }
  const type = (value.type as 'text' | 'image' | 'equation') ?? 'text';
  const content = value.content;
  if (typeof content === 'string') {
    return content ? { type, rows: [{ row_index: 1, row: [{ id: '__root', data: content, parents: [] }] }] } : { type, rows: [] };
  }
  if (!Array.isArray(content) || content.length === 0) return { type, rows: [] };

  // Old format: string[] — chained one per row.
  if (typeof content[0] === 'string') {
    const rows: PRow[] = (content as string[]).map((s, i) => ({
      row_index: i + 1,
      row: [{ id: `__item_${i}`, data: s, parents: i === 0 ? [] : [{ id: `__item_${i - 1}` }] }],
    }));
    return { type, rows };
  }

  // Flat format: [{ id, parent_id, text }]
  if (typeof content[0] === 'object' && content[0] !== null && 'text' in content[0]) {
    const rows: PRow[] = (content as any[]).map((item, i) => ({
      row_index: i + 1,
      row: [{ id: String(item.id ?? `__item_${i}`), data: String(item.text ?? ''), parents: toParents(item.parent_id) }],
    }));
    return { type, rows };
  }

  // ContentRow[] format: [{ row_index, row: node[] }]
  const rows: PRow[] = [...content]
    .sort((a: any, b: any) => (a.row_index ?? 0) - (b.row_index ?? 0))
    .map((r: any) => ({
      row_index: r.row_index ?? 0,
      row: (r.row ?? []).map((n: any) => ({
        id: String(n.id),
        data: String(n.data ?? ''),
        parents: toParents(n.parent_id),
        isRelay: n.isRelay,
      })),
    }));
  return { type, rows };
}

// Port of insertRelays — every parent ends up in the immediately preceding row,
// inserting ghost relay nodes down the intermediate rows when needed.
function insertRelaysPdf(rows: PRow[]): PRow[] {
  const sorted = [...rows].sort((a, b) => a.row_index - b.row_index);
  const idToRow = new Map<string, number>();
  const idToNode = new Map<string, PNode>();
  sorted.forEach(r => r.row.forEach(n => { idToRow.set(n.id, r.row_index); idToNode.set(n.id, n); }));

  const resultMap = new Map<number, PNode[]>();
  sorted.forEach(r => resultMap.set(r.row_index, r.row.map(n => ({ ...n, parents: n.parents.map(p => ({ ...p })) }))));

  sorted.forEach(childRow => {
    const prev = childRow.row_index - 1;
    childRow.row.forEach(child => {
      if (!child.parents.length) return;
      const newRefs: { id: string; exp?: number }[] = [];
      child.parents.forEach(pref => {
        const pri = idToRow.get(pref.id);
        if (pri === undefined || pri === prev) { newRefs.push(pref); return; }
        let cur = pref.id;
        for (let ri = pri + 1; ri <= prev; ri++) {
          const relayId = `${pref.id}__relay_${ri}`;
          if (!resultMap.has(ri)) resultMap.set(ri, []);
          const rn = resultMap.get(ri)!;
          if (!rn.find(n => n.id === relayId)) {
            rn.push({ id: relayId, data: idToNode.get(pref.id)?.data ?? '', parents: [{ id: cur }], isRelay: true });
            idToRow.set(relayId, ri);
          }
          cur = relayId;
        }
        newRefs.push({ id: cur, exp: pref.exp });
      });
      const rc = resultMap.get(childRow.row_index)?.find(n => n.id === child.id);
      if (rc) rc.parents = newRefs;
    });
  });

  return [...resultMap.entries()].sort((a, b) => a[0] - b[0]).map(([row_index, row]) => ({ row_index, row }));
}

// ── Inline atom wrapping (measure + draw) for multi-line text cells ────────────
interface AtomLine { items: { a: Atom; w: number }[]; w: number; }
interface AtomLayout { lines: AtomLine[]; lh: number; height: number; }

function layoutAtoms(ctx: Ctx, atoms: Atom[], maxW: number, size: number, boldAll = false): AtomLayout {
  const doc = ctx.doc;
  const lh = size * LEADING;
  const lines: AtomLine[] = [];
  let cur: { a: Atom; w: number }[] = [];
  let curW = 0;
  const flush = () => {
    while (cur.length && cur[cur.length - 1].a.type === 'space') { curW -= cur[cur.length - 1].w; cur.pop(); }
    lines.push({ items: cur, w: curW });
    cur = []; curW = 0;
  };
  for (const a of atoms) {
    let w: number;
    if (a.type === 'space') { doc.setFontSize(size); doc.setFont('helvetica', 'normal'); w = doc.getTextWidth(' '); }
    else if (a.type === 'pill') { doc.setFontSize(size); doc.setFont('helvetica', 'bold'); w = doc.getTextWidth(a.text) + INLINE_PILL_PAD * 2 + 1; }
    else { doc.setFontSize(size); doc.setFont('helvetica', (a.style.bold || boldAll) ? 'bold' : 'normal'); w = doc.getTextWidth(a.text); }
    if (a.type === 'space') { if (cur.length === 0) continue; cur.push({ a, w }); curW += w; continue; }
    if (curW + w > maxW && cur.length > 0) flush();
    cur.push({ a, w }); curW += w;
  }
  if (cur.length) flush();
  return { lines, lh, height: Math.max(1, lines.length) * lh };
}

function drawAtomLayout(ctx: Ctx, layout: AtomLayout, cx: number, top: number, size: number, baseColor: [number, number, number], boldAll = false) {
  layout.lines.forEach((line, i) => {
    const yMid = top + i * layout.lh + layout.lh / 2;
    drawInline(ctx, line.items.map(it => it.a), cx - line.w / 2, yMid, size, baseColor, boldAll);
  });
}

// A cubic-bezier connector from a parent's bottom-center to a child's top-center,
// with a filled arrowhead and an optional numbered exp_index badge at the middle.
function bezierPt(p0: number[], p1: number[], p2: number[], p3: number[], t: number): [number, number] {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
}

function drawConnector(ctx: Ctx, px: number, py: number, cx: number, cy: number, color: [number, number, number], exp?: number) {
  const doc = ctx.doc;
  const AH = 2.2;                       // arrowhead height
  const AW = 1.6;                       // arrowhead half-width
  const dy = cy - py;
  const ctrl = Math.max(4, dy * 0.45);
  const p0 = [px, py], p1 = [px, py + ctrl], p2 = [cx, cy - ctrl], p3 = [cx, cy - AH];
  doc.setDrawColor(...color);
  doc.setLineWidth(0.7);
  let prev = p0;
  const N = 20;
  for (let i = 1; i <= N; i++) {
    const pt = bezierPt(p0, p1, p2, p3, i / N);
    doc.line(prev[0], prev[1], pt[0], pt[1]);
    prev = pt;
  }
  doc.setFillColor(...color);
  doc.triangle(cx - AW, cy - AH, cx + AW, cy - AH, cx, cy, 'F');

  if (exp != null) {
    const mx = (px + cx) / 2;
    const my = (py + cy) / 2;
    doc.setFillColor(...color);
    doc.circle(mx, my, 2.7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(String(exp), mx, my, { align: 'center', baseline: 'middle' });
  }
}

// Renders a text value as the cartridge's TreeContent does.
function renderTextTree(ctx: Ctx, rows0: PRow[], pal: { accent: [number, number, number] }) {
  const rows = insertRelaysPdf(rows0);
  if (!rows.length) return;

  interface Meas {
    node: PNode; kind: 'pill' | 'text'; color?: string; text: string;
    w: number; h: number; layout?: AtomLayout;
  }
  const fullPill = /^%Pill(?:,(#[0-9a-fA-F]{3,8}))?%([\s\S]*?)%Pill(?:,[^%]*)?%$/;
  const pillH = VAL_SIZE * 0.5 + 3.2;

  // Measure every node within its equal-width column.
  const rowMeas = rows.map(r => {
    const n = r.row.length;
    const colW = Math.max(14, (CW - T_GAP * (n - 1)) / n);
    const ms: Meas[] = r.row.map(node => {
      const t = (node.data ?? '').trim();
      const m = t.match(fullPill);
      // Only treat as a single solid chip when the whole node is exactly ONE
      // pill. If the inner content holds further %Pill% markers (a sentence made
      // of several differently-coloured pills), fall through to the atom renderer
      // so each pill keeps its own colour instead of collapsing to the first.
      if (m && !/%Pill/i.test(m[2])) {
        ctx.doc.setFontSize(VAL_SIZE); ctx.doc.setFont('helvetica', 'bold');
        const text = clean(m[2]);
        const w = Math.min(colW, ctx.doc.getTextWidth(text) + PILL_PADX * 2);
        return { node, kind: 'pill', color: m[1], text, w, h: pillH };
      }
      const atoms = parseAtoms(t);
      const layout = layoutAtoms(ctx, atoms, colW - 2, VAL_SIZE, true);
      return { node, kind: 'text', text: clean(t), w: colW, h: Math.max(pillH, layout.height + CELL_PADY * 2), layout };
    });
    const rowH = Math.max(pillH, ...ms.map(m => m.h));
    return { ms, colW, rowH };
  });

  const totalH = rowMeas.reduce((s, r) => s + r.rowH, 0) + ROW_GAP * (rowMeas.length - 1);
  if (ctx.y + totalH > SAFE && totalH <= SAFE - (M + 4)) addPage(ctx);

  gap(ctx, 2);
  const boxes = new Map<string, { cx: number; cellTop: number; cellBottom: number }>();

  // Place + draw the cells; record anchor boxes for the arrows.
  rowMeas.forEach((rm, ri) => {
    const top = ctx.y;
    rm.ms.forEach((meas, ci) => {
      const colX = M + ci * (rm.colW + T_GAP);
      const cx = colX + rm.colW / 2;
      const cellTop = top + (rm.rowH - meas.h) / 2;
      boxes.set(meas.node.id, { cx, cellTop, cellBottom: cellTop + meas.h });
      if (meas.kind === 'pill') {
        drawPillChip(ctx, { kind: 'pill', text: meas.text, raw: '', color: meas.color, w: meas.w }, cx - meas.w / 2, cellTop, meas.h);
      } else if (meas.layout) {
        const col = meas.node.isRelay ? C.slate5 : pal.accent;
        drawAtomLayout(ctx, meas.layout, cx, cellTop + CELL_PADY, VAL_SIZE, col, true);
      }
    });
    ctx.y = top + rm.rowH + (ri < rowMeas.length - 1 ? ROW_GAP : 0);
  });

  // Draw every connection over the placed cells.
  rows.forEach(r => {
    r.row.forEach(child => {
      const cb = boxes.get(child.id);
      if (!cb) return;
      child.parents.forEach(p => {
        const pb = boxes.get(p.id);
        if (!pb) return;
        drawConnector(ctx, pb.cx, pb.cellBottom, cb.cx, cb.cellTop, pal.accent, p.exp);
      });
    });
  });

  gap(ctx, 2);
}

// Image / equation values: a vertical sequence with a down-chevron between items.
function renderSequential(ctx: Ctx, type: 'image' | 'equation', rows: PRow[], pal: { accent: [number, number, number] }) {
  const nodes = rows.flatMap(r => r.row);
  nodes.forEach((node, i) => {
    if (i > 0) downArrow(ctx, pal.accent);
    const src = node.data;
    if (type === 'equation') {
      const a = ctx.assets?.equations.get(src);
      if (a) placeAsset(ctx, a, { align: 'center', maxW: CW - 8 });
      else drawRich(ctx, src, { size: BODY, align: 'center', color: C.slate7 });
    } else {
      const a = ctx.assets?.images.get(src);
      if (a) placeAsset(ctx, a, { align: 'center', maxW: CW * 0.55, padY: 3 });
      else drawRich(ctx, '[image unavailable]', { size: BODY, align: 'center', color: C.slate5 });
    }
  });
}

function renderStepValue(ctx: Ctx, value: any, pal: { bg: [number, number, number]; accent: [number, number, number] }) {
  const { type, rows } = normalizeValue(value);
  if (rows.length === 0) return;
  gap(ctx, 2.5);
  if (type === 'text') renderTextTree(ctx, rows, pal);
  else renderSequential(ctx, type, rows, pal);
  gap(ctx, 2.5);
}

// ─── Info pane list (Understand / Follow / Note / Remember this) ──────────────
// Mirrors the cartridge's renderInfoList: structured { exp_index, text }[] items
// get a numbered badge matching the arrow badges; plain string[]/string just wrap.
function drawNumberedRich(ctx: Ctx, num: number, text: string, accent: [number, number, number]) {
  check(ctx, 6);
  const r = 2;
  const bx = M + 4 + r;
  const by = ctx.y - 1.2;
  ctx.doc.setFillColor(...accent);
  ctx.doc.circle(bx, by, r, 'F');
  ctx.doc.setTextColor(255, 255, 255);
  ctx.doc.setFont('helvetica', 'bold');
  ctx.doc.setFontSize(6.5);
  ctx.doc.text(String(num), bx, by, { align: 'center', baseline: 'middle' });
  drawRich(ctx, text, { size: BODY, indent: 10, color: C.slate7 });
  gap(ctx, 1);
}

const INFO_LABEL = SUB_HEAD;   // info-pane label — sub-header tier

function infoList(ctx: Ctx, label: string, items: unknown, accent: [number, number, number]) {
  if (items == null) return;

  // Build the block renderer once so we can measure it whole and keep the label
  // together with its values — a label must never be orphaned from its content.
  let render: ((c: Ctx) => void) | null = null;

  if (typeof items === 'string') {
    if (!clean(items)) return;
    render = (c) => {
      txt(c, label, { size: INFO_LABEL, bold: true, indent: 4, color: accent, after: 1 });
      drawRich(c, items, { size: BODY, indent: 4, color: C.slate7 });
      gap(c, 1.5);
    };
  } else {
    if (!Array.isArray(items) || items.length === 0) return;
    const structured = items[0] !== null && typeof items[0] === 'object' && 'exp_index' in (items[0] as object);
    const rows = items
      .map((it: any, i: number) => ({
        num: structured ? it.exp_index : i + 1,
        text: structured ? String(it.text ?? '') : (typeof it === 'string' ? it : ''),
      }))
      .filter(r => clean(r.text).length > 0);
    if (rows.length === 0) return;
    render = (c) => {
      txt(c, label, { size: INFO_LABEL, bold: true, indent: 4, color: accent, after: 1 });
      rows.forEach(r => drawNumberedRich(c, r.num, r.text, accent));
      gap(c, 1.5);
    };
  }

  if (!render) return;

  // Keep the label with its values: if the whole block will not fit on the
  // current page (but does fit on a fresh page), break before drawing it.
  const blockH = measureHeight(ctx, render);
  const usable = SAFE - M;
  if (blockH <= usable && ctx.y + blockH > SAFE) addPage(ctx);
  render(ctx);
}

// ─── Problem statement ────────────────────────────────────────────────────────
function renderProblem(ctx: Ctx, problem: any) {
  const blue: [number, number, number] = [29, 78, 216];
  if (!problem) return;

  if (typeof problem === 'string') {
    if (/\\|\$\$?/.test(problem)) {
      const a = ctx.assets?.equations.get(problem);
      if (a) { placeAsset(ctx, a, { align: 'center', maxW: CW - 6 }); return; }
    }
    drawRich(ctx, problem, { size: SUB_HEAD, color: blue, align: 'center', boldAll: true });
    return;
  }

  const fmt = problem.format === 'latex' ? 'equation' : (problem.format ?? 'text');
  const content = String(problem.content ?? '');
  if (fmt === 'equation') {
    const a = ctx.assets?.equations.get(content);
    if (a) { placeAsset(ctx, a, { align: 'center', maxW: CW - 6 }); return; }
    drawRich(ctx, content, { size: SUB_HEAD, color: blue, align: 'center', boldAll: true });
  } else if (fmt === 'image') {
    const a = ctx.assets?.images.get(content);
    if (a) placeAsset(ctx, a, { align: 'center', maxW: CW * 0.6, padY: 3 });
    else drawRich(ctx, problem.alt ?? '[problem image]', { size: BODY, align: 'center', color: C.slate5 });
  } else {
    drawRich(ctx, content, { size: SUB_HEAD, color: blue, align: 'center', boldAll: true });
  }
}

// Draws an "A / B / C" indigo bullet, then runs the content renderer indented.
function abcItem(ctx: Ctx, letter: string, render: () => void) {
  check(ctx, 6);
  const r = 2.2;
  const cy = ctx.y - 1.4;
  ctx.doc.setFillColor(224, 231, 255);
  ctx.doc.circle(M + 2 + r, cy, r, 'F');
  ctx.doc.setFontSize(7);
  ctx.doc.setFont('helvetica', 'bold');
  ctx.doc.setTextColor(55, 48, 163);
  ctx.doc.text(letter, M + 2 + r, cy, { align: 'center', baseline: 'middle' });
  render();
}

function renderWorkedExample(ctx: Ctx, ex: any, label: string, lead?: (c: Ctx) => void) {
  const steps: any[] = ex.steps ?? [];

  // The example's opening block = banner + problem + A/B/C intro (everything
  // except the steps). It must sit whole on a page: if it won't fit in the space
  // remaining, move the whole example to a fresh page. Steps then handle their
  // own per-step breaks below. An optional `lead` (the topic heading + intro) is
  // folded into this block so a heading is never stranded from its first example.
  const renderOpening = (c: Ctx) => {
    if (lead) lead(c);
    // Example header bar
    drawExampleLabel(c, label);

    // Problem — text (blue, bold, centered) / equation / image, as the cartridge.
    renderProblem(c, ex.problem);
    gap(c, 3);

    // A / B / C intro list (mirrors MathExampleView order: summary, answer, steps).
    if (ex.summary) {
      abcItem(c, 'A', () => {
        if (typeof ex.summary === 'string') {
          drawRich(c, ex.summary, { size: BODY, indent: 8, color: C.slate7 });
        } else {
          drawRich(c, ex.summary.intro ?? '', { size: BODY, indent: 8, color: C.slate7 });
          (ex.summary.summary_points ?? []).forEach((pt: string, i: number) => {
            drawRich(c, `${i + 1}. ${pt}`, { size: BODY, indent: 12, color: C.slate7 });
          });
        }
      });
      gap(c, 2);
    }

    if (ex.final_answer) {
      abcItem(c, 'B', () => {
        drawRich(c, `The final answer is %Bold,#1d4ed8%${clean(ex.final_answer)}%Bold%.`,
          { size: BODY, indent: 8, color: C.slate7 });
      });
      gap(c, 2);
    }

    if (steps.length > 0) {
      abcItem(c, 'C', () => {
        drawRich(c, "Now let's walk through each step below.", { size: BODY, indent: 8, color: C.slate7 });
      });
      gap(c, 2.5);
    }
  };

  gap(ctx, 3);
  const openH = measureHeight(ctx, renderOpening);
  if (ctx.y + openH > SAFE) addPage(ctx);   // keep opening (minus steps) whole
  renderOpening(ctx);

  // Step cards. A step may start on the current page as long as its header +
  // diagram (the rows) fit in the space left; its info panes then flow naturally.
  // If the diagram would not fit, break to a fresh page first.
  const usable = SAFE - 13;   // height available on a fresh page
  steps.forEach((step: any, si: number) => {
    const diagramH = measureHeight(ctx, c => renderStep(c, step, si, 'head'));
    const willBreak = diagramH <= usable && ctx.y + diagramH > SAFE;
    if (willBreak) addPage(ctx);
    else if (si > 0) downArrow(ctx, C.slate3);   // connector only within a page
    renderStep(ctx, step, si);
  });

  gap(ctx, 4);
}

// Renders a single worked-example step (header + value tree + info panes) as one
// atomic block. No leading/trailing connector — the caller handles spacing so a
// step can be measured and kept together on a page.
function renderStep(ctx: Ctx, step: any, si: number, part: 'all' | 'head' = 'all') {
  const pal = STEP_PAL[si % STEP_PAL.length];

  // Row 1 — header (accent-free): numbered prefix + title in ink over a rule.
  ctx.doc.setFontSize(SUB_HEAD);
  ctx.doc.setFont('helvetica', 'bold');
  const num = String(step.step_number ?? si + 1);
  const titleLines: string[] = ctx.doc.splitTextToSize(`${num}.  ${clean(step.title ?? '')}`, CW);
  const titleLH = SUB_HEAD * LEADING;
  ctx.doc.setTextColor(...C.slate9);
  ctx.doc.text(titleLines, M, ctx.y + SUB_HEAD * 0.35, { lineHeightFactor: 1.5 });
  ctx.y += (titleLines.length - 1) * titleLH + SUB_HEAD * 0.35 + 1.6;
  hrule(ctx, C.slate3, 0.4);
  ctx.y += 2.5;

  // Row 2 — value content (text tree / equation / image)
  renderStepValue(ctx, step.value, pal);

  // Break-decision measurement only needs the header + diagram (the rows).
  if (part === 'head') return;

  // Row 3 — info pane (mirrors the cartridge's InfoPane). Numbered "Follow this"
  // items reuse their exp_index so they match the badges drawn on the arrows.
  infoList(ctx, 'UNDERSTAND THIS:', Object.hasOwn(step, 'understand_this') ? step.understand_this : step.description, pal.accent);
  infoList(ctx, 'FOLLOW THIS:', Object.hasOwn(step, 'follow_this') ? step.follow_this : step.explanation, pal.accent);
  infoList(ctx, 'KNOW THIS:', Object.hasOwn(step, 'know_this') ? step.know_this : step.emphasis, pal.accent);
  infoList(ctx, 'REMEMBER THIS:', Object.hasOwn(step, 'remember_this') ? step.remember_this : step.warning, pal.accent);
}

// ─── Exercise/assignment renderer (all 4 question types) ─────────────────────

export interface ExerciseOpts {
  answers?: boolean;   // draw the "Answer:" lines (default true)
  rules?:   boolean;   // draw the hairline rule under each subsection header (default true)
}

export function renderExerciseBlock(
  ctx: Ctx,
  data: any,
  label: string,
  col: [number, number, number],
  opts: ExerciseOpts = {},
) {
  const { answers = true, rules = true } = opts;

  // The section header (Exercise / Assignment) may not stand alone at the bottom
  // of a page — it must always travel with the first question type. We defer it
  // and fold it into the first non-empty type's keep-together block.
  let headerPending = true;

  // Question / answer text all at content size; category labels are sub-headers.
  const QSIZE = BODY;    // question text
  const ASIZE = BODY;    // answer / option text
  const subHead = (c: Ctx, label: string) => {
    gap(c, 2);
    txt(c, label, { size: SUB_HEAD, bold: true, color: col, after: 0.8 });
    if (rules) hrule(c, col.map(v => Math.min(255, v + 80)) as [number, number, number], 0.2);
  };

  const usable = SAFE - M;

  // A question type may begin on the current page only if its header plus at
  // least its first two questions (or all of them, if fewer) fit fully in the
  // remaining space — otherwise the whole type moves to the next page. Every
  // question is then flowed while being kept entirely on one page. The section
  // header (Exercise / Assignment) travels inside this starter block, so it can
  // never be stranded alone at the bottom of a page.
  const renderType = (
    header: string,
    lead: number,
    items: any[],
    drawQ: (c: Ctx, q: any, i: number) => void,
    trail: number,
    preamble?: (c: Ctx) => void,
  ) => {
    if (!items.length) return;
    const withHeader = headerPending;   // this type carries the section header

    // Starter block = (section header) + subsection header + preamble + the
    // first min(2, n) questions. If it won't fit here, break to a fresh page.
    const starterCount = Math.min(2, items.length);
    const starter = (c: Ctx) => {
      if (withHeader) secHead(c, label, col);
      if (lead) gap(c, lead);
      subHead(c, header);
      if (preamble) preamble(c);
      for (let i = 0; i < starterCount; i++) { drawQ(c, items[i], i); gap(c, trail); }
    };
    const starterH = measureHeight(ctx, starter);
    if (starterH <= usable && ctx.y + starterH > SAFE) addPage(ctx);

    // Draw the header + preamble, then flow every question keeping each whole.
    if (withHeader) secHead(ctx, label, col);
    if (lead) gap(ctx, lead);
    subHead(ctx, header);
    if (preamble) preamble(ctx);
    headerPending = false;
    items.forEach((q, i) => {
      const one = (c: Ctx) => drawQ(c, q, i);
      const h = measureHeight(ctx, one);
      if (h <= usable && ctx.y + h > SAFE) addPage(ctx);
      one(ctx);
      gap(ctx, trail);
    });
  };

  renderType('True or False', 0, data.true_or_false ?? [], (c, q, i) => {
    txt(c, `${i + 1}.  ${clean(q.question)}`, { size: QSIZE, indent: 5, after: 0.8 });
    if (answers) txt(c, `Answer: ${q.answer}`, { size: ASIZE, bold: true, color: C.emerald, indent: 9 });
  }, 1.8);

  renderType('Multiple Choice', 3, data.multiple_choice ?? [], (c, q, i) => {
    txt(c, `${i + 1}.  ${clean(q.question)}`, { size: QSIZE, indent: 5, after: 1 });
    const opts = q.options ?? {};
    Object.entries(opts).forEach(([k, v]) => {
      txt(c, `${k.toUpperCase()}.  ${clean(v as string)}`, { size: ASIZE, indent: 11, color: C.slate7, after: 0.6 });
    });
    if (answers) txt(c, `Answer: ${String(q.answer).toUpperCase()}`, { size: ASIZE, bold: true, color: C.emerald, indent: 9 });
  }, 2.2);

  const fibData = data.fill_in_the_blank;
  const wb: string[] = fibData?.word_bank ?? [];
  renderType('Fill in the Blank', 3, fibData?.questions ?? [], (c, q, i) => {
    txt(c, `${i + 1}.  ${clean(q.question)}`, { size: QSIZE, indent: 5, after: 0.8 });
    if (answers) txt(c, `Answer: ${clean(q.answer)}`, { size: ASIZE, bold: true, color: C.emerald, indent: 9 });
  }, 1.8, wb.length ? (c) => {
    txt(c, `Word bank:  ${wb.join('  ·  ')}`, { size: ASIZE, italic: true, color: C.slate5, indent: 5 });
    gap(c, 1);
  } : undefined);

  renderType('Open Ended', 3, data.open_ended ?? [], (c, q, i) => {
    txt(c, `${i + 1}.  ${clean(q.question)}`, { size: QSIZE, indent: 5, align: 'justify', after: 0.8 });
    if (answers && q.answer) {
      txt(c, `Answer: ${clean(q.answer)}`, { size: ASIZE, color: C.emerald, indent: 9 });
    } else {
      // Blank answer box — thin-outlined rectangle for the learner to write in.
      const boxH = 20;
      const boxX = M + 5;
      const boxW = CW - 5;
      c.doc.setDrawColor(...C.slate3);
      c.doc.setLineWidth(0.2);
      c.doc.roundedRect(boxX, c.y, boxW, boxH, 1, 1, 'S');
      c.y += boxH;
      gap(c, 5);   // breathing room beneath the write-in box
    }
  }, 2.5);
}

// ─── Main StepWise content renderer ─────────────────────────────────────────

/**
 * Renders StepWise chapter content into an existing Ctx.
 * Called by chapterPdfExport.ts after the chapter header is drawn.
 */
// Collects every worked-example object in a StepWise cartridge, in render order.
// Used by the pre-capture pass to snapshot each live example to an image.
export function collectStepwiseExamples(content: Record<string, any>): any[] {
  const out: any[] = [];
  const steps: any[] = content?.step_by_step_understanding ?? [];
  steps.forEach((step: any) => {
    if (step?.example) {
      const examples = Array.isArray(step.example) ? step.example : [step.example];
      examples.forEach((ex: any) => out.push(ex));
    }
  });
  return out;
}

// ── Chapter opener — Overview, What You'll Learn, Key Words, Introduction ──
// These four blocks are guaranteed to live together on the opener page. They are
// rendered through an auto-fit container that first compresses the spacing
// between sections and, only if that is not enough, gently steps the font sizes
// down until the whole opener fits within one page. Shared by StepWise + Legacy.
function renderChapterOpener(ctx: Ctx, content: Record<string, any>) {
  const overviewLines = normText(content.overview);
  const objLines = normText(content.objectives);
  const kws = normKeyWords(content.key_words);
  const introLines = normText(content.introduction);

  const renderOpener = (c: Ctx) => {
    const bf = c.bfont ?? BODY;
    if (overviewLines.length) {
      secHead(c, 'Overview');
      overviewLines.forEach(p => txt(c, clean(p), { size: bf, align: 'justify' }));
    }
    if (objLines.length) {
      secHead(c, "What You'll Learn");
      objLines.forEach(o => bullet(c, clean(o), { size: bf, indent: 3 }));
    }
    if (kws.length) {
      secHead(c, 'Key Words');
      kws.forEach(kw => {
        txt(c, kw.word, { size: bf + 1, bold: true, color: C.slate9, after: 0.6 });
        txt(c, kw.definition, { size: bf, indent: 6, color: C.slate7, align: 'justify' });
        gap(c, 1.5);
      });
    }
    if (introLines.length) {
      secHead(c, 'Introduction');
      introLines.forEach(p => txt(c, clean(p), { size: bf, align: 'justify' }));
    }
  };

  if (!(overviewLines.length || objLines.length || kws.length || introLines.length)) return;

  const usable = SAFE - ctx.y;
  // Progressive fit: relax spacing first, then trim the type scale a touch.
  const attempts = [
    { s: 1,    f: 1    },
    { s: 0.8,  f: 1    },
    { s: 0.6,  f: 1    },
    { s: 0.45, f: 1    },
    { s: 0.5,  f: 0.95 },
    { s: 0.45, f: 0.9  },
    { s: 0.4,  f: 0.85 },
    { s: 0.35, f: 0.82 },
  ];
  let chosen = attempts[attempts.length - 1];
  for (const a of attempts) {
    const probe: Ctx = { ...ctx, sscale: a.s, hfont: SECTION_HEAD * a.f, bfont: BODY * a.f };
    if (measureHeight(probe, renderOpener) <= usable) { chosen = a; break; }
  }
  ctx.sscale = chosen.s;
  ctx.hfont = SECTION_HEAD * chosen.f;
  ctx.bfont = BODY * chosen.f;
  renderOpener(ctx);
  // Reset knobs so the remaining sections use the standard scale.
  ctx.sscale = undefined;
  ctx.hfont = undefined;
  ctx.bfont = undefined;
}

// ── Exercise / Assignment / Assessment tail — shared by StepWise + Legacy ──
// Exercise starts on a fresh page; Assignment follows directly after it and the
// Assessment checklist follows Assignment, all with the StepWise pagination
// rules (no answers, no subsection rules, keep-together per question / item).
function renderExerciseSections(ctx: Ctx, content: Record<string, any>) {
  // ── PAGE BREAK ── Exercise on its own page.
  if (content.exercise && typeof content.exercise === 'object' && !Array.isArray(content.exercise)) {
    addPage(ctx);
    renderExerciseBlock(ctx, content.exercise, 'Exercise', C.violet, { answers: false, rules: false });
  }

  // Assignment follows directly after Exercise (no forced page break).
  if (content.assignment && typeof content.assignment === 'object' && !Array.isArray(content.assignment)) {
    renderExerciseBlock(ctx, content.assignment, 'Assignment', C.emerald, { answers: false, rules: false });
  }

  // Assessment follows directly after Assignment (no forced page break). If the
  // whole checklist — header plus every item — fits on a page it stays together;
  // if it will not fit in the space left, it moves to the next page. The header
  // never stands alone: it always travels with at least its first item.
  const assessment: any[] = Array.isArray(content.assessment) ? content.assessment : [];
  if (assessment.length) {
    const usable = SAFE - M;
    const drawItem = (c: Ctx, item: any) => {
      // Checkbox square
      c.doc.setDrawColor(...C.rose);
      c.doc.setLineWidth(0.4);
      c.doc.roundedRect(M + 2, c.y - 3.4, 4.2, 4.2, 0.8, 0.8, 'S');
      txt(c, clean(typeof item === 'string' ? item : item.text ?? ''), {
        size: BODY, indent: 10, after: 1.8,
      });
    };
    const whole = (c: Ctx) => {
      secHead(c, 'Assessment Checklist', C.rose);
      assessment.forEach(item => drawItem(c, item));
    };
    const wholeH = measureHeight(ctx, whole);
    if (wholeH <= usable) {
      // Fits on a page — keep the entire checklist together.
      if (ctx.y + wholeH > SAFE) addPage(ctx);
      whole(ctx);
    } else {
      // Too large for one page — keep the header with the first item, then flow.
      const intro = (c: Ctx) => { secHead(c, 'Assessment Checklist', C.rose); drawItem(c, assessment[0]); };
      const introH = measureHeight(ctx, intro);
      if (introH <= usable && ctx.y + introH > SAFE) addPage(ctx);
      intro(ctx);
      assessment.slice(1).forEach(item => {
        const h = measureHeight(ctx, c => drawItem(c, item));
        if (h <= usable && ctx.y + h > SAFE) addPage(ctx);
        drawItem(ctx, item);
      });
    }
  }
}

export function renderStepwiseContent(ctx: Ctx, content: Record<string, any>) {
  renderChapterOpener(ctx, content);

  // ── PAGE BREAK ── Step-by-Step Understanding opens on its own page.
  const mathSteps: any[] = content.step_by_step_understanding ?? [];
  if (mathSteps.length) {
    addPage(ctx);
    secHead(ctx, 'Step-by-Step Understanding', C.rose);

    mathSteps.forEach((step: any, si: number) => {
      // Topic intro = heading + bullet points + "TO SUMMARIZE" (everything before
      // the worked example). A topic heading may only start on a page where this
      // whole intro fits; otherwise the topic breaks to a fresh page.
      //
      // Rule: when the topic HAS bullet explanations, show them as the bullets and
      // then the "summarize" points under a "TO SUMMARIZE:" label. When it has NO
      // bullet explanations, the summarize points become the main bullets, shown
      // plainly without the "TO SUMMARIZE:" label.
      const bulletItems = normBulletItems(step.bullet_points ?? step.bullet_explanation);
      const summarizeItems = normBulletItems(step.explanation_points ?? step.summary_points ?? step.summary);
      const hasBullets = bulletItems.length > 0;
      const drawItems = (c: Ctx, its: BulletItem[]) => {
        its.forEach(it => {
          if (it.title) txt(c, it.title, { size: SUB_HEAD, bold: true, indent: 4, after: 1 });
          it.lines.forEach(l => bullet(c, l, { size: BODY, indent: it.title ? 8 : 4 }));
        });
      };
      const renderTopicIntro = (c: Ctx, first: boolean) => {
        if (step.topic_heading) topicHead(c, step.topic_heading, si + 1, first);
        if (hasBullets) {
          drawItems(c, bulletItems);
          if (summarizeItems.length) {
            gap(c, 2);
            txt(c, 'TO SUMMARIZE:', { size: SUB_HEAD, bold: true, indent: 4, color: C.rose, after: 1 });
            drawItems(c, summarizeItems);
          }
        } else {
          // No bullet explanations — the summarize points are the main bullets.
          drawItems(c, summarizeItems);
        }
      };

      const isFirst = si === 0;
      const examples: any[] = step.example
        ? (Array.isArray(step.example) ? step.example : [step.example])
        : [];

      if (examples.length === 0) {
        // No worked example — the topic intro keeps itself together. The first
        // topic follows the section header directly (no break); later topics
        // break to a fresh page if their intro will not fit whole.
        if (!isFirst) {
          const introH = measureHeight(ctx, c => renderTopicIntro(c, false));
          if (ctx.y + introH > SAFE) addPage(ctx);
        }
        renderTopicIntro(ctx, isFirst);
      } else {
        // The topic heading + intro must always travel with its first worked
        // example: fold the intro into the first example's opening keep-together
        // block so the heading can never be stranded at the bottom of a page.
        const multi = examples.length > 1;
        examples.forEach((ex, ei) => {
          const label = multi ? `Worked Example ${ei + 1}` : 'Worked Example';
          const lead = ei === 0 ? (c: Ctx) => renderTopicIntro(c, isFirst) : undefined;
          renderWorkedExample(ctx, ex, label, lead);
        });
      }

      // guided_practice intentionally excluded (no guided practice in PDF)
    });
  }

  renderExerciseSections(ctx, content);
}

// Legacy cartridge — identical to StepWise in every section except Step-by-Step
// Understanding, which here consists only of a topic heading followed by its
// bullet points (no worked examples). All other rules (accent-free headers,
// auto-fit opener, keep-together topics, exercise/assignment/assessment
// pagination) are shared with the StepWise renderer.
export function renderLegacyContent(ctx: Ctx, content: Record<string, any>) {
  renderChapterOpener(ctx, content);

  // ── PAGE BREAK ── Step-by-Step Understanding opens on its own page.
  const steps: any[] = content.step_by_step_understanding ?? [];
  if (steps.length) {
    addPage(ctx);
    secHead(ctx, 'Step-by-Step Understanding', C.rose);

    steps.forEach((step: any, si: number) => {
      // A legacy topic = heading + its bullet points (with explanations).
      const items = normBulletItems(step.bullet_points ?? step.explanation_points ?? step.summary_points ?? step.summary);
      const renderTopic = (c: Ctx, first: boolean) => {
        if (step.topic_heading) topicHead(c, step.topic_heading, si + 1, first);
        items.forEach(it => {
          if (it.title) txt(c, it.title, { size: SUB_HEAD, bold: true, indent: 4, after: 1 });
          it.lines.forEach(l => bullet(c, l, { size: BODY, indent: it.title ? 8 : 4 }));
        });
        // Attached topic image (mirrors the on-screen figure below the bullets).
        const imgUrl = typeof step.imageUrl === 'string' ? step.imageUrl.trim() : '';
        if (imgUrl) {
          const asset = c.assets?.images.get(imgUrl);
          if (asset) placeAsset(c, asset, { align: 'center', padY: 3 });
        }
      };

      // A topic heading may only start on a page where its whole content fits;
      // otherwise it breaks to a fresh page. The first topic follows the section
      // header directly (no break).
      const isFirst = si === 0;
      if (!isFirst) {
        const h = measureHeight(ctx, c => renderTopic(c, false));
        if (ctx.y + h > SAFE) addPage(ctx);
      }
      renderTopic(ctx, isFirst);
    });
  }

  renderExerciseSections(ctx, content);
}

// ─── Standalone PDF builder ───────────────────────────────────────────────────

/**
 * Builds a complete, standalone PDF for a single StepWise chapter.
 * Includes its own decorative cover header distinct from the multi-chapter flow.
 */
export function buildStepwisePdf(
  content: Record<string, any>,
  chapterTitle: string,
  unitTitle?: string,
): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const ctx: Ctx = { doc, y: M, pageNum: 1, chapterTitle };

  // ── Cover header ────────────────────────────────────────────────────────────
  doc.setFillColor(...C.indigo);
  doc.rect(0, 0, PW, 54, 'F');

  // Diagonal accent stripe
  doc.setFillColor(...C.indigoDim);
  doc.rect(0, 54, PW, 2.5, 'F');

  // "STEP-WISE" label pill (top-right)
  doc.setFillColor(...C.violet);
  doc.roundedRect(PW - M - 26, 7, 26, 6.5, 1.5, 1.5, 'F');
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...C.white);
  doc.text('STEP-WISE', PW - M - 13, 11.5, { align: 'center' });

  // Unit title
  if (unitTitle) {
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.indigoL);
    doc.text(unitTitle.toUpperCase(), M, 18);
  }

  // Chapter title
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...C.white);
  const titleLines = doc.splitTextToSize(chapterTitle, CW - 30);
  titleLines.forEach((line: string, i: number) => {
    doc.text(line, M, 30 + i * 10);
  });

  ctx.y = 62;

  // Render content
  renderStepwiseContent(ctx, content);

  // Page numbers on every page
  const total = ctx.pageNum;
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.slate5);
    doc.text(`${p} / ${total}`, PW - M, PH - 8, { align: 'right' });
  }

  return doc;
}
