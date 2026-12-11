// Prepares raster assets for the StepWise PDF renderer:
//   • Equations  → rendered with MathJax to a self-contained SVG (glyph paths,
//     no web fonts) then rasterized to a crisp PNG. MathJax SVG needs no
//     external font files, so it rasterizes cleanly to a canvas — unlike a
//     full-DOM snapshot, whose KaTeX/Google web-fonts the browser refuses to
//     inline across origins (which is why that approach came out blank).
//   • Images     → fetched and embedded as data URLs.
//
// Assets are keyed by their raw source string (LaTeX or URL) so the renderer can
// look them up while drawing. The whole pass is async and runs once up-front.

export interface RasterAsset {
  png: string;   // PNG data URL
  ratio: number; // height / width
  wPx: number;   // natural width in CSS px (for sizing)
}

export interface StepwiseAssets {
  equations: Map<string, RasterAsset>;
  images: Map<string, RasterAsset | null>; // null = failed to load
}

const LATEX_PATTERN = /\\|\$\$?/;
const EX_TO_PX = 8;          // MathJax sizes are in ex; ~8px per ex at 16px base
const RASTER_SCALE = 3;      // supersample for crisp glyphs

// ── MathJax singleton loader (mirrors the cartridge's loader) ────────────────
let _mjPromise: Promise<void> | null = null;

function ensureMathJax(): Promise<void> {
  if (_mjPromise) return _mjPromise;
  _mjPromise = new Promise<void>((resolve, reject) => {
    const w = window as any;
    if (w.MathJax?.tex2svgPromise) {
      resolve();
      return;
    }
    w.MathJax = {
      svg: { fontCache: 'local' },
      startup: {
        typeset: false,
        ready() {
          w.MathJax.startup.defaultReady();
          resolve();
        },
      },
    };
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-svg.js';
    s.async = true;
    s.onerror = () => {
      _mjPromise = null;
      reject(new Error('MathJax failed to load'));
    };
    document.head.appendChild(s);
  });
  return _mjPromise;
}

// Strip constructs web renderers reject (mirrors preprocessLatex in the cartridge).
function skipBraceGroup(input: string, start: number): number {
  let i = start;
  let depth = 0;
  while (i < input.length) {
    if (input[i] === '{') depth++;
    else if (input[i] === '}') {
      depth--;
      if (depth === 0) return i + 1;
    }
    i++;
  }
  return i;
}

function preprocessLatex(input: string): string {
  let out = '';
  let i = 0;
  while (i < input.length) {
    if (input[i] === '@' && input[i + 1] === '{') {
      i = skipBraceGroup(input, i + 1);
    } else if (input.startsWith('\\noalign', i)) {
      i += 8;
      while (i < input.length && input[i] === ' ') i++;
      if (input[i] === '{') i = skipBraceGroup(input, i);
    } else {
      out += input[i++];
    }
  }
  return out;
}

// ── Rasterizers ──────────────────────────────────────────────────────────────

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = src;
  });
}

async function rasterizeEquation(latex: string): Promise<RasterAsset | null> {
  try {
    await ensureMathJax();
    const w = window as any;
    const node: HTMLElement = await w.MathJax.tex2svgPromise(preprocessLatex(latex), { display: true });
    const svg = node.querySelector('svg') as SVGSVGElement | null;
    if (!svg) return null;

    const wEx = parseFloat(svg.getAttribute('width') || '0');
    const hEx = parseFloat(svg.getAttribute('height') || '0');
    const wPx = Math.max(1, wEx * EX_TO_PX);
    const hPx = Math.max(1, hEx * EX_TO_PX);
    const ratio = hPx / wPx;

    // Force explicit pixel size + solid glyph colour so it rasterizes standalone.
    svg.setAttribute('width', String(wPx));
    svg.setAttribute('height', String(hPx));
    const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    style.textContent = 'path, use, rect { fill: #0f172a; stroke: transparent; }';
    svg.insertBefore(style, svg.firstChild);

    const xml = new XMLSerializer().serializeToString(svg);
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
    const img = await loadImage(url);

    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(wPx * RASTER_SCALE);
    canvas.height = Math.ceil(hPx * RASTER_SCALE);
    const c = canvas.getContext('2d');
    if (!c) return null;
    c.scale(RASTER_SCALE, RASTER_SCALE);
    c.drawImage(img, 0, 0, wPx, hPx);
    return { png: canvas.toDataURL('image/png'), ratio, wPx };
  } catch (err) {
    console.error('[stepwise assets] equation raster failed', latex, err);
    return null;
  }
}

async function loadRasterImage(src: string): Promise<RasterAsset | null> {
  try {
    const img = await loadImage(src);
    const wPx = img.naturalWidth || img.width || 1;
    const hPx = img.naturalHeight || img.height || 1;
    const canvas = document.createElement('canvas');
    canvas.width = wPx;
    canvas.height = hPx;
    const c = canvas.getContext('2d');
    if (!c) return null;
    c.drawImage(img, 0, 0);
    return { png: canvas.toDataURL('image/png'), ratio: hPx / wPx, wPx };
  } catch (err) {
    // A missing/unreachable image URL is expected for user content (e.g. a
    // placeholder URL that was never uploaded). It's handled gracefully — the
    // image is simply skipped in the PDF — so warn rather than error.
    console.warn('[stepwise assets] image skipped (could not load)', src, err);
    return null;
  }
}

// ── Collection ───────────────────────────────────────────────────────────────

// Pull the raw data strings out of a step value (or problem) by declared type.
function valueStrings(value: any): { type: 'text' | 'equation' | 'image'; data: string[] } {
  if (!value) return { type: 'text', data: [] };
  if (typeof value === 'string') {
    // A bare string value is treated as an image URL by the cartridge.
    return { type: 'image', data: [value] };
  }
  const type = (value.type as 'text' | 'equation' | 'image') ?? 'text';
  const content = value.content ?? [];
  const data: string[] = [];
  if (Array.isArray(content)) {
    content.forEach((row: any) => {
      if (typeof row === 'string') data.push(row);
      else if (Array.isArray(row.row)) row.row.forEach((n: any) => n?.data && data.push(String(n.data)));
      else if (row?.text) data.push(String(row.text));
      else if (row?.data) data.push(String(row.data));
    });
  } else if (typeof content === 'string') {
    data.push(content);
  }
  return { type, data };
}

function problemStrings(problem: any): { type: 'text' | 'equation' | 'image'; data: string } {
  if (typeof problem === 'string') {
    return { type: LATEX_PATTERN.test(problem) ? 'equation' : 'text', data: problem };
  }
  if (problem && typeof problem === 'object') {
    const fmt = problem.format === 'latex' ? 'equation' : (problem.format ?? 'text');
    return { type: fmt, data: String(problem.content ?? '') };
  }
  return { type: 'text', data: '' };
}

// Walk every example and prepare the equation/image assets they reference.
export async function prepareStepwiseAssets(examples: any[]): Promise<StepwiseAssets> {
  const equations = new Set<string>();
  const images = new Set<string>();

  for (const ex of examples) {
    const p = problemStrings(ex?.problem);
    if (p.type === 'equation' && p.data) equations.add(p.data);
    if (p.type === 'image' && p.data) images.add(p.data);

    for (const step of ex?.steps ?? []) {
      const v = valueStrings(step?.value);
      if (v.type === 'equation') v.data.forEach((d) => d && equations.add(d));
      if (v.type === 'image') v.data.forEach((d) => d && images.add(d));
    }
  }

  const eqMap = new Map<string, RasterAsset>();
  const imgMap = new Map<string, RasterAsset | null>();

  // Equations sequentially (single MathJax instance); images in parallel.
  for (const latex of equations) {
    const a = await rasterizeEquation(latex);
    if (a) eqMap.set(latex, a);
  }
  await Promise.all(
    [...images].map(async (src) => {
      imgMap.set(src, await loadRasterImage(src));
    }),
  );

  return { equations: eqMap, images: imgMap };
}
