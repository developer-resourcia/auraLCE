import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useParams, useSearchParams } from 'react-router';
import { supabase } from '../../utils/supabase/client';
import { fetchSegments, toLegacyContents } from '../../utils/segments';
import { Maximize2, Minimize2, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Pencil, X, Image, Wand2, StickyNote, Eraser, Trash2, Lock, Unlock, HelpCircle, Video, Play, Pause, Volume2, VolumeX, Gauge, Repeat, Globe, Shapes, Square, Circle, Minus, ArrowRight, Triangle, Star, Table2, Pentagon, Dot, Redo2, Undo2, Camera, Crosshair, Ruler, LogOut, Palette, ZoomIn, ZoomOut } from 'lucide-react';
import { toPng } from 'html-to-image';
import { recognizeCharacter, loadModel, onModelStatus, type ModelStatus } from '../../utils/autoWrite';
import { renderQuestionText } from '../utils/questionText';
import { useScaledEmbedViewport } from '../../utils/embedViewportScale';

type NodeRef = { id: string; label: string };

// Dynamic node graph — root label and objective list come from real data.
const NodeGraph: React.FC<{
  rootLabel: string;
  objectives: NodeRef[];
  onNodeClick: (node: NodeRef) => void;
}> = ({ rootLabel, objectives, onNodeClick }) => {
  const ROOT = { x: 150, y: 281 };
  const count = objectives.length;
  // Spread objectives evenly between y=90 and y=472 (the safe SVG band).
  const objNodes = objectives.map((obj, i) => ({
    ...obj,
    x: 700,
    y: count <= 1 ? 281 : 90 + (i / (count - 1)) * 382,
  }));

  // Wrap long labels at ~16 chars per line for the SVG text.
  const wrapLabel = (label: string, maxChars = 16): string[] => {
    if (label.length <= maxChars) return [label];
    const words = label.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length > maxChars && cur) { lines.push(cur.trim()); cur = w; }
      else cur = (cur + ' ' + w).trim();
    }
    if (cur) lines.push(cur);
    return lines;
  };

  return (
    <svg
      className="absolute inset-0 w-full h-full"
      viewBox="0 0 1000 562"
      preserveAspectRatio="xMidYMid meet"
    >
      {/* Connector lines */}
      {objNodes.map((o) => (
        <line
          key={`line-${o.id}`}
          x1={ROOT.x + 52} y1={ROOT.y}
          x2={o.x - 160} y2={o.y}
          style={{ stroke: 'rgb(var(--fr-acc, 251 191 36) / 0.35)' }} strokeWidth={2}
          strokeDasharray="6 4"
        />
      ))}

      {/* Objective nodes */}
      {objNodes.map((o) => {
        // One line by default; wrap to further lines only when the label
        // exceeds the rect's usable width (~38 chars at 13px semibold in 320px).
        const lines = wrapLabel(o.label, 38);
        const nodeH = Math.max(54, lines.length * 20 + 18);
        // Single line → middle-aligned; two or more lines → shift to left-aligned.
        const multiLine = lines.length > 1;
        const textX = multiLine ? o.x - 148 : o.x;
        const anchor = multiLine ? 'start' : 'middle';
        return (
          <g key={`node-${o.id}`} className="cursor-pointer" onClick={() => onNodeClick({ id: o.id, label: o.label })}>
            <rect
              x={o.x - 160} y={o.y - nodeH / 2} width={320} height={nodeH} rx={12}
              style={{ fill: 'rgb(var(--fr-fg, 255 255 255) / 0.055)', stroke: 'rgb(var(--fr-acc, 251 191 36) / 0.5)' }} strokeWidth={1.5}
            />
            {/* Hover fill via filter — SVG doesn't support CSS hover easily; use feColorMatrix */}
            {lines.map((line, li) => (
              <text
                key={li}
                x={textX} y={o.y - ((lines.length - 1) * 10) + li * 20}
                textAnchor={anchor}
                dominantBaseline="middle"
                className="fill-white/90 pointer-events-none select-none"
                fontSize={13}
                fontWeight={600}
              >
                {line}
              </text>
            ))}
          </g>
        );
      })}

      {/* Root / topic node */}
      {(() => {
        const rootLines = wrapLabel(rootLabel, 12);
        return (
          <g className="cursor-pointer" onClick={() => onNodeClick({ id: 'root', label: rootLabel })}>
            <circle cx={ROOT.x} cy={ROOT.y} r={58} fill="url(#rootGrad)" />
            {rootLines.map((line, li) => (
              <text
                key={li}
                x={ROOT.x} y={ROOT.y - ((rootLines.length - 1) * 9) + li * 18}
                textAnchor="middle"
                dominantBaseline="middle"
                className="pointer-events-none select-none"
                style={{ fill: 'rgb(var(--fr-on-acc, 255 255 255))' }}
                fontSize={15}
                fontWeight={700}
              >
                {line}
              </text>
            ))}
          </g>
        );
      })()}

      <defs>
        <linearGradient id="rootGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" style={{ stopColor: 'rgb(var(--fr-acc, 245 158 11))' }} />
          <stop offset="100%" style={{ stopColor: 'rgb(var(--fr-acc-2, 234 88 12))' }} />
        </linearGradient>
      </defs>
    </svg>
  );
};

type ShapeKind = 'rect' | 'circle' | 'line' | 'arrow' | 'curved-arrow' | 'curved-arrow-2' | 'triangle' | 'star' | 'table' | 'polygon' | 'point' | 'grid-line';
type Stroke = { pts: [number, number][]; color: string; size: number; eraser: boolean; shape?: ShapeKind; tableRows?: number; tableCols?: number; tableBorder?: boolean; polygonSides?: number; gridLineFraction?: number; smooth?: boolean; charText?: string; charFontSize?: number };

const PEN_COLORS = ['#ffffff', '#fbbf24', '#f87171', '#34d399', '#60a5fa', '#f0abfc', '#000000'];
const PEN_SIZES = [3, 6, 9];
const FILM_COLORS = [
  { label: 'Dark', value: 'rgba(0,0,0,0.5)' },
  { label: 'Slate', value: 'rgba(15,23,42,0.65)' },
  { label: 'Warm', value: 'rgba(60,20,10,0.55)' },
  { label: 'Clear', value: 'rgba(0,0,0,0.08)' },
  { label: 'White', value: 'rgba(255,255,255,1)' },
];

// True when a film backdrop is a light, mostly-opaque colour (e.g. White) —
// used to force dark precision dots that stay legible on a bright canvas.
const filmIsLight = (film: string): boolean => {
  const m = film.match(/rgba?\(([^)]+)\)/);
  if (!m) return false;
  const [r, g, b, a = 1] = m[1].split(',').map(Number);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return a > 0.5 && lum > 150;
};

// ── Presentation colour themes ───────────────────────────────────────────────
// Each theme remaps the frame's neutral (white/slate) and accent (amber/gold)
// palette to a complementary set. Colours are stored as "R G B" triplets so a
// single value can drive both solid and translucent — rgb(var(--x) / a) — usages.
// The scoped CSS block below (FRAME_THEME_CSS) rewrites every amber/white/slate
// Tailwind utility used in the frame onto these variables, so switching a theme
// re-skins the whole surface: e.g. on a light theme the white dots/accents flip
// to dark for contrast, and the gold accent becomes the theme's own accent hue.
type FrameTheme = {
  id: string;
  label: string;
  base: string;      // canvas + panels (the dark/light ground)
  baseSoft: string;  // gradient end / slightly lifted base
  fg: string;        // foreground neutral — replaces every "white"
  acc: string;       // solid accent — replaces amber-400/500 fills & borders
  acc2: string;      // secondary complement — gradient partner for the accent
  accText: string;   // accent text — replaces amber-200/300/400 text
  onAcc?: string;    // text/icon colour ON a solid accent fill (defaults white)
};

const FRAME_THEMES: FrameTheme[] = [
  { id: 'midnight', label: 'Midnight', base: '15 23 42',   baseSoft: '30 41 59',   fg: '255 255 255', acc: '245 158 11', acc2: '234 88 12',  accText: '252 211 77' },
  { id: 'snow',     label: 'Snow',     base: '255 255 255', baseSoft: '241 245 249', fg: '15 23 42',   acc: '79 70 229',  acc2: '37 99 235',  accText: '67 56 202' },
  { id: 'sand',     label: 'Sand',     base: '250 246 238', baseSoft: '240 232 218', fg: '61 44 30',   acc: '234 88 12',  acc2: '217 119 6',  accText: '154 52 18' },
  { id: 'charcoal', label: 'Charcoal', base: '24 24 27',    baseSoft: '39 39 42',   fg: '255 255 255', acc: '16 185 129', acc2: '13 148 136', accText: '52 211 153' },
  { id: 'ocean',    label: 'Ocean',    base: '8 21 42',     baseSoft: '15 34 64',   fg: '255 255 255', acc: '56 189 248', acc2: '14 165 233', accText: '125 211 252' },
  { id: 'forest',   label: 'Forest',   base: '10 30 22',    baseSoft: '18 46 34',   fg: '255 255 255', acc: '132 204 22', acc2: '34 197 94',  accText: '190 242 100' },
  { id: 'plum',     label: 'Plum',     base: '33 15 45',    baseSoft: '50 24 66',   fg: '255 255 255', acc: '217 70 239', acc2: '168 85 247', accText: '240 171 252' },
  { id: 'rose',     label: 'Rose',     base: '42 18 24',    baseSoft: '60 26 34',   fg: '255 255 255', acc: '244 63 94',  acc2: '225 29 72',  accText: '253 164 175' },
];

const frameThemeVars = (t: FrameTheme): React.CSSProperties => ({
  ['--fr-base' as any]: t.base,
  ['--fr-base-soft' as any]: t.baseSoft,
  ['--fr-fg' as any]: t.fg,
  ['--fr-acc' as any]: t.acc,
  ['--fr-acc-2' as any]: t.acc2,
  ['--fr-acc-t' as any]: t.accText,
  ['--fr-on-acc' as any]: t.onAcc ?? '255 255 255',
});

// One-time generated stylesheet: rewrites the exact colour utilities used across
// the frame onto the theme variables. Scoped to [data-frame-theme] so nothing
// outside the presentation surface is affected.
const FRAME_THEME_CSS = (() => {
  const P = '[data-frame-theme] ';
  const esc = (c: string) => c.replace(/[:/]/g, ch => '\\' + ch);
  const out: string[] = [];
  const c = (v: string, a?: number) => (a == null ? `rgb(var(${v}))` : `rgb(var(${v}) / ${a})`);
  const at = (cls: string) => `.${esc(cls)}`;
  const hov = (cls: string) => `.${esc(cls)}:hover`;
  const grp = (cls: string) => `.group:hover .${esc(cls)}`;
  const foc = (cls: string) => `.${esc(cls)}:focus`;
  const push = (sel: string, decls: string) => out.push(`${P}${sel}{${decls}}`);

  // Foreground neutral (white) — text / bg / border / fill
  for (const o of [null, 90, 80, 75, 70, 60, 55, 50, 40, 35, 30, 25, 20] as (number | null)[]) {
    const cls = o == null ? 'text-white' : `text-white/${o}`;
    push(at(cls), `color:${c('--fr-fg', o == null ? undefined : o / 100)} !important;`);
  }
  for (const o of [40, 25, 20, 15, 10, 8, 5]) push(at(`bg-white/${o}`), `background-color:${c('--fr-fg', o / 100)} !important;`);
  for (const o of [60, 50, 30, 25, 15, 10]) push(at(`border-white/${o}`), `border-color:${c('--fr-fg', o / 100)} !important;`);
  push(at('fill-white'), `fill:${c('--fr-fg')} !important;`);
  push(at('fill-white/90'), `fill:${c('--fr-fg', 0.9)} !important;`);
  push(hov('hover:text-white'), `color:${c('--fr-fg')} !important;`);
  push(grp('group-hover:text-white'), `color:${c('--fr-fg')} !important;`);
  for (const o of [20, 15, 10, 5]) push(hov(`hover:bg-white/${o}`), `background-color:${c('--fr-fg', o / 100)} !important;`);
  for (const o of [60, 50, 30, 25]) push(hov(`hover:border-white/${o}`), `border-color:${c('--fr-fg', o / 100)} !important;`);

  // Base (slate panels + gradients)
  for (const o of [95, 85, 80, 60, 40]) {
    push(at(`bg-slate-950/${o}`), `background-color:${c('--fr-base', o / 100)} !important;`);
    push(at(`bg-slate-900/${o}`), `background-color:${c('--fr-base', o / 100)} !important;`);
  }
  push(at('border-slate-200'), `border-color:${c('--fr-fg', 0.15)} !important;`);
  push(at('border-slate-900'), `border-color:${c('--fr-fg', 0.20)} !important;`);
  // Only override the from/to colour *values* — Tailwind's own utility already
  // declares --tw-gradient-stops (incl. the via-transparent middle on the image
  // scrim), so we must not redeclare stops here or the vignette collapses.
  // Tailwind v4: --tw-gradient-from/-to hold the COLOUR only (position is a
  // separate var), so override just the colour — appending a position var here
  // corrupts the value and drops the whole gradient.
  push(at('from-slate-900'), `--tw-gradient-from:${c('--fr-base')} !important;`);
  push(at('to-slate-800'), `--tw-gradient-to:${c('--fr-base-soft')} !important;`);
  push(at('from-slate-900/70'), `--tw-gradient-from:${c('--fr-base', 0.7)} !important;`);
  push(at('to-slate-900/40'), `--tw-gradient-to:${c('--fr-base', 0.4)} !important;`);
  push(at('to-slate-900/60'), `--tw-gradient-to:${c('--fr-base', 0.6)} !important;`);

  // Accent solid (amber 400/500) — bg / border / ring / accent-color
  // Solid accent fills also force the "on-accent" text colour so buttons like
  // `bg-amber-500 text-white` keep light contrast text even on light themes
  // (where --fr-fg flips dark). Emitted after the .text-white rules so the
  // !important tie is won by source order.
  push(at('bg-amber-500'), `background-color:${c('--fr-acc')} !important;color:${c('--fr-on-acc')} !important;`);
  push(at('bg-amber-400'), `background-color:${c('--fr-acc')} !important;color:${c('--fr-on-acc')} !important;`);
  push(at('bg-amber-500/20'), `background-color:${c('--fr-acc', 0.2)} !important;`);
  push(at('bg-amber-500/15'), `background-color:${c('--fr-acc', 0.15)} !important;`);
  push(at('bg-amber-500/10'), `background-color:${c('--fr-acc', 0.1)} !important;`);
  push(at('bg-amber-400/60'), `background-color:${c('--fr-acc', 0.6)} !important;`);
  push(at('bg-amber-400/30'), `background-color:${c('--fr-acc', 0.3)} !important;`);
  push(at('border-amber-400'), `border-color:${c('--fr-acc')} !important;`);
  push(at('border-amber-300'), `border-color:${c('--fr-acc')} !important;`);
  push(at('border-amber-400/60'), `border-color:${c('--fr-acc', 0.6)} !important;`);
  push(at('border-amber-400/70'), `border-color:${c('--fr-acc', 0.7)} !important;`);
  push(at('border-amber-400/40'), `border-color:${c('--fr-acc', 0.4)} !important;`);
  push(at('ring-amber-400/30'), `--tw-ring-color:${c('--fr-acc', 0.3)} !important;`);
  push(at('accent-amber-400'), `accent-color:${c('--fr-acc')} !important;`);

  // Accent text (amber 200/300/400)
  push(at('text-amber-400'), `color:${c('--fr-acc-t')} !important;`);
  push(at('text-amber-300'), `color:${c('--fr-acc-t')} !important;`);
  push(at('text-amber-200'), `color:${c('--fr-acc-t')} !important;`);
  push(at('text-amber-300/80'), `color:${c('--fr-acc-t', 0.8)} !important;`);
  push(at('text-amber-300/70'), `color:${c('--fr-acc-t', 0.7)} !important;`);
  push(at('text-amber-400/70'), `color:${c('--fr-acc-t', 0.7)} !important;`);

  // Accent hover / group / focus
  push(hov('hover:bg-amber-400'), `background-color:${c('--fr-acc')} !important;color:${c('--fr-on-acc')} !important;`);
  push(hov('hover:bg-amber-500/20'), `background-color:${c('--fr-acc', 0.2)} !important;`);
  push(hov('hover:text-amber-300'), `color:${c('--fr-acc-t')} !important;`);
  push(hov('hover:text-amber-400'), `color:${c('--fr-acc-t')} !important;`);
  push(hov('hover:border-amber-400/70'), `border-color:${c('--fr-acc', 0.7)} !important;`);
  push(foc('focus:border-amber-400/60'), `border-color:${c('--fr-acc', 0.6)} !important;`);
  push(grp('group-hover:bg-amber-500'), `background-color:${c('--fr-acc')} !important;color:${c('--fr-on-acc')} !important;`);

  return out.join('\n');
})();

const DrawSurface: React.FC<{
  strokesStore: React.MutableRefObject<Stroke[]>;
  filmRight?: number;
  filmLeft?: number;
  filmColor: string;
  tool: 'pen' | 'eraser' | 'shape';
  penColor: string;
  penSize: number;
  activeShape: ShapeKind;
  tableRows: number;
  tableCols: number;
  tableBorder: boolean;
  polygonSides: number;
  gridLineFraction: number;
  clearRef: React.MutableRefObject<(() => void) | null>;
  undoRef: React.MutableRefObject<(() => void) | null>;
  precisionMode: boolean;
  precisionPenMode: 'polygonal' | 'circular';
  autoWrite: boolean;
  autoWriteStrokeBase: React.MutableRefObject<number>;
}> = ({ strokesStore, filmRight = 0, filmLeft = 0, filmColor, tool, penColor, penSize, activeShape, tableRows, tableCols, tableBorder, polygonSides, gridLineFraction, clearRef, undoRef, precisionMode, precisionPenMode, autoWrite, autoWriteStrokeBase }) => {

  const eraserCursor = useMemo(() => {
    const diameter = Math.round(penSize * 5);
    const r = diameter / 2;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${diameter}" height="${diameter}"><circle cx="${r}" cy="${r}" r="${r - 1.5}" fill="rgba(255,255,255,0.12)" stroke="rgba(0,0,0,0.6)" stroke-width="2.5"/><circle cx="${r}" cy="${r}" r="${r - 1.5}" fill="none" stroke="white" stroke-width="1" stroke-dasharray="3 2"/></svg>`;
    return `url('data:image/svg+xml;base64,${btoa(svg)}') ${r} ${r}, cell`;
  }, [penSize]);

  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const strokes = strokesStore;
  const live = useRef<Stroke | null>(null);
  const toolRef = useRef(tool);
  const colorRef = useRef(penColor);
  const sizeRef = useRef(penSize);
  const shapeRef = useRef(activeShape);
  const tableRowsRef = useRef(tableRows);
  const tableColsRef = useRef(tableCols);
  const tableBorderRef = useRef(tableBorder);
  const polygonSidesRef = useRef(polygonSides);
  const gridLineFractionRef = useRef(gridLineFraction);

  useEffect(() => { toolRef.current = tool; }, [tool]);
  useEffect(() => { colorRef.current = penColor; }, [penColor]);
  useEffect(() => { sizeRef.current = penSize; }, [penSize]);
  useEffect(() => { shapeRef.current = activeShape; }, [activeShape]);
  useEffect(() => { tableRowsRef.current = tableRows; }, [tableRows]);
  useEffect(() => { tableColsRef.current = tableCols; }, [tableCols]);
  useEffect(() => { tableBorderRef.current = tableBorder; }, [tableBorder]);
  useEffect(() => { polygonSidesRef.current = polygonSides; }, [polygonSides]);
  useEffect(() => { gridLineFractionRef.current = gridLineFraction; }, [gridLineFraction]);

  const SNAP_GRID = 48;
  const precisionModeRef = useRef(precisionMode);
  const precisionPenModeRef = useRef(precisionPenMode);
  const precisionAnchorRef = useRef<[number, number] | null>(null);
  const precisionPreviewRef = useRef<[number, number] | null>(null);
  const precisionCircularPathRef = useRef<[number, number][]>([]);
  useEffect(() => {
    precisionModeRef.current = precisionMode;
    if (!precisionMode) {
      precisionAnchorRef.current = null;
      precisionPreviewRef.current = null;
      precisionCircularPathRef.current = [];
    }
  }, [precisionMode]);
  useEffect(() => {
    precisionPenModeRef.current = precisionPenMode;
    precisionAnchorRef.current = null;
    precisionPreviewRef.current = null;
    precisionCircularPathRef.current = [];
    redrawAll();
  }, [precisionPenMode]);

  const snapToGrid = (pt: [number, number]): [number, number] => {
    const canvas = canvasRef.current;
    if (!canvas) return pt;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    const step = SNAP_GRID / 2; // snap to corners AND midpoints
    return [
      Math.round(pt[0] * w / step) * step / w,
      Math.round(pt[1] * h / step) * step / h,
    ];
  };

  const applyStyle = (ctx: CanvasRenderingContext2D, s: Stroke, dpr: number) => {
    ctx.globalCompositeOperation = s.eraser ? 'destination-out' : 'source-over';
    ctx.strokeStyle = s.eraser ? 'rgba(0,0,0,1)' : s.color;
    ctx.lineWidth = (s.eraser ? s.size * 5 : s.size) * dpr;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const renderStroke = (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, s: Stroke) => {
    if (s.pts.length < 1) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.save();

    // Recognised text character — rendered as fillText at the stroke anchor
    if (s.charText) {
      const px = s.pts[0][0] * canvas.width;
      const py = s.pts[0][1] * canvas.height;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = s.color;
      ctx.font = `${(s.charFontSize ?? 32) * dpr}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.textBaseline = 'top';
      ctx.fillText(s.charText, px, py);
      ctx.restore();
      return;
    }

    if (s.pts.length < 2 && s.shape !== 'point') return;

    // Point: filled dot, drawn separately
    if (s.shape === 'point') {
      const px = s.pts[0][0] * canvas.width;
      const py = s.pts[0][1] * canvas.height;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(px, py, s.size * 2.5 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (s.shape) {
      const x1 = s.pts[0][0] * canvas.width, y1 = s.pts[0][1] * canvas.height;
      const x2 = s.pts[s.pts.length - 1][0] * canvas.width, y2 = s.pts[s.pts.length - 1][1] * canvas.height;
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size * dpr;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (s.shape === 'rect') {
        ctx.rect(x1, y1, x2 - x1, y2 - y1);
      } else if (s.shape === 'circle') {
        ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2);
      } else if (s.shape === 'line') {
        ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      } else if (s.shape === 'arrow') {
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const len = Math.hypot(x2 - x1, y2 - y1);
        const head = Math.min(len * 0.35, 24 * dpr);
        ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        ctx.moveTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(x2, y2);
        ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
      } else if (s.shape === 'curved-arrow' || s.shape === 'curved-arrow-2') {
        const dist = Math.hypot(x2 - x1, y2 - y1) || 1;
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        const sign = s.shape === 'curved-arrow-2' ? 1 : -1;
        const nx = sign * (y2 - y1) / dist, ny = sign * -(x2 - x1) / dist;
        const cpx = mx + nx * dist * 0.4, cpy = my + ny * dist * 0.4;
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(cpx, cpy, x2, y2);
        ctx.stroke();
        const headAngle = Math.atan2(y2 - cpy, x2 - cpx);
        const head = Math.min(dist * 0.22, 20 * dpr);
        ctx.beginPath();
        ctx.moveTo(x2 - head * Math.cos(headAngle - Math.PI / 6), y2 - head * Math.sin(headAngle - Math.PI / 6));
        ctx.lineTo(x2, y2);
        ctx.lineTo(x2 - head * Math.cos(headAngle + Math.PI / 6), y2 - head * Math.sin(headAngle + Math.PI / 6));
      } else if (s.shape === 'triangle') {
        ctx.moveTo((x1 + x2) / 2, y1); ctx.lineTo(x2, y2); ctx.lineTo(x1, y2); ctx.closePath();
      } else if (s.shape === 'star') {
        const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
        const outer = Math.min(Math.abs(x2 - x1), Math.abs(y2 - y1)) / 2;
        const inner = outer * 0.4;
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5 - Math.PI / 2;
          const r = i % 2 === 0 ? outer : inner;
          i === 0 ? ctx.moveTo(cx + r * Math.cos(a), cy + r * Math.sin(a)) : ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
        }
        ctx.closePath();
      } else if (s.shape === 'polygon') {
        const sides = s.polygonSides ?? 6;
        const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
        const rx = Math.abs(x2 - x1) / 2, ry = Math.abs(y2 - y1) / 2;
        for (let i = 0; i <= sides; i++) {
          const angle = (i * 2 * Math.PI) / sides - Math.PI / 2;
          const px = cx + rx * Math.cos(angle), py = cy + ry * Math.sin(angle);
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else if (s.shape === 'grid-line') {
        const fraction = s.gridLineFraction ?? 0.5;
        const dx = x2 - x1, dy = y2 - y1;
        const dist = Math.hypot(dx, dy);
        if (dist < 1) { ctx.restore(); return; }
        const len = fraction * 48 * dpr;
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 + (dx / dist) * len, y1 + (dy / dist) * len);
      } else if (s.shape === 'table') {
        const rows = s.tableRows ?? 3, cols = s.tableCols ?? 3;
        const w = x2 - x1, h = y2 - y1;
        if (s.tableBorder !== false) {
          ctx.rect(x1, y1, w, h);
          ctx.stroke();
          ctx.beginPath();
        }
        // column lines
        for (let c = 1; c < cols; c++) {
          const lx = x1 + (w * c) / cols;
          ctx.moveTo(lx, y1); ctx.lineTo(lx, y2);
        }
        // row lines
        for (let r = 1; r < rows; r++) {
          const ly = y1 + (h * r) / rows;
          ctx.moveTo(x1, ly); ctx.lineTo(x2, ly);
        }
      }
      ctx.stroke();
    } else {
      applyStyle(ctx, s, dpr);
      ctx.beginPath();
      if (s.smooth && s.pts.length >= 2) {
        ctx.moveTo(s.pts[0][0] * canvas.width, s.pts[0][1] * canvas.height);
        for (let i = 0; i < s.pts.length - 1; i++) {
          const p0 = s.pts[Math.max(0, i - 1)];
          const p1 = s.pts[i];
          const p2 = s.pts[i + 1];
          const p3 = s.pts[Math.min(s.pts.length - 1, i + 2)];
          const t = 1 / 6;
          ctx.bezierCurveTo(
            (p1[0] + (p2[0] - p0[0]) * t) * canvas.width,
            (p1[1] + (p2[1] - p0[1]) * t) * canvas.height,
            (p2[0] - (p3[0] - p1[0]) * t) * canvas.width,
            (p2[1] - (p3[1] - p1[1]) * t) * canvas.height,
            p2[0] * canvas.width, p2[1] * canvas.height,
          );
        }
      } else {
        ctx.moveTo(s.pts[0][0] * canvas.width, s.pts[0][1] * canvas.height);
        for (let i = 1; i < s.pts.length; i++) ctx.lineTo(s.pts[i][0] * canvas.width, s.pts[i][1] * canvas.height);
      }
      ctx.stroke();
    }

    ctx.restore();
  };

  const redrawAll = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || !canvas) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of strokes.current) renderStroke(ctx, canvas, s);
    if (live.current) renderStroke(ctx, canvas, live.current);
    // Precision preview
    if (precisionModeRef.current && precisionPreviewRef.current) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.5 * dpr;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([5 * dpr, 4 * dpr]);

      if (precisionPenModeRef.current === 'circular' && precisionCircularPathRef.current.length > 0) {
        // Smooth curve preview through all accumulated points + cursor
        const allPts = [...precisionCircularPathRef.current, precisionPreviewRef.current];
        ctx.beginPath();
        ctx.moveTo(allPts[0][0] * canvas.width, allPts[0][1] * canvas.height);
        for (let i = 0; i < allPts.length - 1; i++) {
          const p0 = allPts[Math.max(0, i - 1)];
          const p1 = allPts[i];
          const p2 = allPts[i + 1];
          const p3 = allPts[Math.min(allPts.length - 1, i + 2)];
          const t = 1 / 6;
          ctx.bezierCurveTo(
            (p1[0] + (p2[0] - p0[0]) * t) * canvas.width,
            (p1[1] + (p2[1] - p0[1]) * t) * canvas.height,
            (p2[0] - (p3[0] - p1[0]) * t) * canvas.width,
            (p2[1] - (p3[1] - p1[1]) * t) * canvas.height,
            p2[0] * canvas.width, p2[1] * canvas.height,
          );
        }
        ctx.stroke();
        // Dot at each accumulated point
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(251,191,36,0.9)';
        for (const [px, py] of precisionCircularPathRef.current) {
          ctx.beginPath();
          ctx.arc(px * canvas.width, py * canvas.height, 3 * dpr, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (precisionAnchorRef.current) {
        // Polygonal: dashed line from anchor to cursor
        const [ax, ay] = precisionAnchorRef.current;
        const [px, py] = precisionPreviewRef.current;
        ctx.beginPath();
        ctx.moveTo(ax * canvas.width, ay * canvas.height);
        ctx.lineTo(px * canvas.width, py * canvas.height);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(251,191,36,0.9)';
        ctx.beginPath();
        ctx.arc(ax * canvas.width, ay * canvas.height, 4 * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  };

  // Keep canvas resolution in sync with its display size
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver(() => {
      const dpr = window.devicePixelRatio || 1;
      const { width, height } = canvas.getBoundingClientRect();
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      redrawAll();
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  const pointAt = (e: React.PointerEvent): [number, number] => {
    const rect = surfaceRef.current!.getBoundingClientRect();
    return [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height];
  };

  const drawSegment = (from: [number, number], to: [number, number], s: Stroke) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || !canvas) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.save();
    applyStyle(ctx, s, dpr);
    ctx.beginPath();
    ctx.moveTo(from[0] * canvas.width, from[1] * canvas.height);
    ctx.lineTo(to[0] * canvas.width, to[1] * canvas.height);
    ctx.stroke();
    ctx.restore();
  };

  const start = (e: React.PointerEvent) => {
    e.preventDefault();

    // Precision + pen: click-to-click mode
    if (precisionModeRef.current && toolRef.current === 'pen') {
      const pt = snapToGrid(pointAt(e));
      if (precisionPenModeRef.current === 'circular') {
        if (precisionCircularPathRef.current.length === 0) {
          precisionCircularPathRef.current = [pt];
        } else {
          precisionCircularPathRef.current = [...precisionCircularPathRef.current, pt];
        }
        precisionPreviewRef.current = pt;
      } else {
        // Polygonal
        if (!precisionAnchorRef.current) {
          precisionAnchorRef.current = pt;
          precisionPreviewRef.current = pt;
        } else {
          strokes.current = [...strokes.current, {
            pts: [precisionAnchorRef.current, pt],
            color: colorRef.current,
            size: sizeRef.current,
            eraser: false,
          }];
          precisionAnchorRef.current = pt;
        }
      }
      redrawAll();
      return;
    }

    drawing.current = true;
    surfaceRef.current?.setPointerCapture(e.pointerId);
    const isShape = toolRef.current === 'shape';
    const isTable = isShape && shapeRef.current === 'table';
    const isPolygon = isShape && shapeRef.current === 'polygon';
    const isPoint = isShape && shapeRef.current === 'point';
    const isGridLine = isShape && shapeRef.current === 'grid-line';
    const rawPt = pointAt(e);
    const startPt = precisionModeRef.current ? snapToGrid(rawPt) : rawPt;
    live.current = {
      pts: [startPt],
      color: colorRef.current,
      size: sizeRef.current,
      eraser: toolRef.current === 'eraser',
      ...(isShape ? { shape: shapeRef.current } : {}),
      ...(isTable ? { tableRows: tableRowsRef.current, tableCols: tableColsRef.current, tableBorder: tableBorderRef.current } : {}),
      ...(isPolygon ? { polygonSides: polygonSidesRef.current } : {}),
      ...(isGridLine ? { gridLineFraction: gridLineFractionRef.current } : {}),
    };
    if (isPoint) {
      strokes.current = [...strokes.current, live.current];
      live.current = null;
      drawing.current = false;
      redrawAll();
    }
  };

  const move = (e: React.PointerEvent) => {
    // Precision + pen: update preview only
    if (precisionModeRef.current && toolRef.current === 'pen') {
      const snapped = snapToGrid(pointAt(e));
      const hasPath = precisionPenModeRef.current === 'circular'
        ? precisionCircularPathRef.current.length > 0
        : precisionAnchorRef.current !== null;
      if (hasPath) {
        precisionPreviewRef.current = snapped;
        redrawAll();
      }
      return;
    }
    if (!drawing.current || !live.current) return;
    const rawPt = pointAt(e);
    const pt = precisionModeRef.current ? snapToGrid(rawPt) : rawPt;
    if (live.current.shape) {
      live.current.pts = [live.current.pts[0], pt];
      redrawAll();
    } else {
      const prev = live.current.pts[live.current.pts.length - 1];
      live.current.pts.push(pt);
      drawSegment(prev, pt, live.current);
    }
  };

  const autoWriteRef = useRef(autoWrite);
  useEffect(() => { autoWriteRef.current = autoWrite; }, [autoWrite]);
  const autoWriteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerAutoWrite = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !autoWriteRef.current) return;
    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.width / dpr;
    const cssH = canvas.height / dpr;
    const pending = strokes.current.slice(autoWriteStrokeBase.current).filter(s => !s.eraser && !s.charText);
    if (pending.length === 0) return;

    const result = await recognizeCharacter(pending, cssW, cssH);
    if (!result) return;

    // Compute bounding box to position & size the text
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const s of pending) {
      for (const [nx, ny] of s.pts) {
        const x = nx * cssW, y = ny * cssH;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    const charH = Math.max(12, maxY - minY);

    // Remove pending strokes, add text stroke
    strokes.current = [
      ...strokes.current.slice(0, autoWriteStrokeBase.current),
      {
        pts: [[minX / cssW, minY / cssH]],
        color: colorRef.current,
        size: 1,
        eraser: false,
        charText: result.char,
        charFontSize: charH,
      },
    ];
    autoWriteStrokeBase.current = strokes.current.length;
    redrawAll();
  };

  const end = () => {
    if (precisionModeRef.current && toolRef.current === 'pen') return; // click-click handles its own commits
    if (!drawing.current || !live.current) return;
    drawing.current = false;
    if (live.current.pts.length > 1) strokes.current = [...strokes.current, live.current];
    live.current = null;
    // Schedule auto-write recognition after short pause
    if (autoWriteRef.current) {
      if (autoWriteTimer.current) clearTimeout(autoWriteTimer.current);
      autoWriteTimer.current = setTimeout(triggerAutoWrite, 700);
    }
  };


  const clear = () => {
    strokes.current = [];
    live.current = null;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const undo = () => {
    if (strokes.current.length === 0) return;
    strokes.current = strokes.current.slice(0, -1);
    live.current = null;
    redrawAll();
  };

  useEffect(() => { clearRef.current = clear; undoRef.current = undo; });

  return (
    <div
      ref={surfaceRef}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={() => {
        if (precisionModeRef.current) {
          if (precisionPenModeRef.current === 'circular' && precisionCircularPathRef.current.length >= 2) {
            strokes.current = [...strokes.current, {
              pts: [...precisionCircularPathRef.current],
              color: colorRef.current,
              size: sizeRef.current,
              eraser: false,
              smooth: true,
            }];
          }
          precisionAnchorRef.current = null;
          precisionPreviewRef.current = null;
          precisionCircularPathRef.current = [];
          redrawAll();
        }
      }}
      className="absolute inset-0 touch-none"
      style={{ cursor: tool === 'eraser' ? eraserCursor : 'crosshair' }}
    >
      {/* Film backdrop */}
      <div
        className="absolute inset-0 pointer-events-none backdrop-blur-[1px]"
        style={{
          backgroundColor: filmColor,
          // Gridlines go dark on a light film (e.g. White), else follow the theme
          // foreground — same rule as the precision dots.
          backgroundImage: `linear-gradient(rgb(${filmIsLight(filmColor) ? '0 0 0' : 'var(--fr-fg, 255 255 255)'} / 0.07) 1px, transparent 1px), linear-gradient(90deg, rgb(${filmIsLight(filmColor) ? '0 0 0' : 'var(--fr-fg, 255 255 255)'} / 0.07) 1px, transparent 1px)`,
          backgroundSize: '48px 48px',
          clipPath: `inset(0 ${filmRight}px 0 ${filmLeft}px)`,
        }}
      />
      {/* Precision snap grid — visible dot lattice, excluded from snapshots */}
      {precisionMode && (() => {
        // On a light film (e.g. White) force black dots; otherwise follow the
        // theme foreground so they contrast the darker canvas.
        const dot = filmIsLight(filmColor) ? '0 0 0' : 'var(--fr-fg, 255 255 255)';
        return (
          <div
            data-snap-hide="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: [
                `radial-gradient(circle at 0 0, rgb(${dot} / 0.6) 2px, transparent 2px)`,
                `radial-gradient(circle at 50% 0, rgb(${dot} / 0.3) 1.5px, transparent 1.5px)`,
                `radial-gradient(circle at 0 50%, rgb(${dot} / 0.3) 1.5px, transparent 1.5px)`,
                `radial-gradient(circle at 50% 50%, rgb(${dot} / 0.3) 1.5px, transparent 1.5px)`,
              ].join(', '),
              backgroundSize: `${SNAP_GRID}px ${SNAP_GRID}px`,
            }}
          />
        );
      })()}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
    </div>
  );
};

const SPEEDS = [0.5, 1, 1.25, 1.5, 2];

type EmbedPlatform = 'Scratch' | 'MakeCode' | 'Tinkercad' | 'HTML' | 'Web';
const PLATFORM_COLOR: Record<EmbedPlatform, string> = {
  Scratch: '#ff7b26',
  MakeCode: '#5c6bc0',
  Tinkercad: '#00bcd4',
  HTML: '#0ea5e9',
  Web: '#64748b',
};

const detectPlatform = (url: string): EmbedPlatform => {
  if (/scratch\.mit\.edu/i.test(url)) return 'Scratch';
  if (/makecode|microbit/i.test(url)) return 'MakeCode';
  if (/tinkercad/i.test(url)) return 'Tinkercad';
  if (/\.html?(?:[?#]|$)/i.test(url)) return 'HTML';
  return 'Web';
};

// ── Per-objective content types (parsed from Aura_Lessons.Objective_Contents) ──
type FrameAnnotation = { id: number; x: number; y: number; label: string; body: string };
type FrameImage = { title: string; url: string; annotations: FrameAnnotation[] };
type FrameVideo = { title: string; url: string };
type FrameEmbed = { title: string; platform: EmbedPlatform; url: string };
type FrameNote = { heading: string; body: string | null; bullets?: string[] };
type FrameQuestion = { q: string; options: string[]; imageUrl?: string };
export type PresentationContent = {
  images: FrameImage[];
  videos: FrameVideo[];
  embeds: FrameEmbed[];
  notes: FrameNote[];
  questions: FrameQuestion[];
};
type ObjectiveContent = PresentationContent;
const EMPTY_CONTENT: ObjectiveContent = { images: [], videos: [], embeds: [], notes: [], questions: [] };

// Grid → percentage conversion for annotation pins (mirrors ObjectivesPage).
const gridDimsFor = (layout: string) => layout === 'portrait' ? { cols: 28, rows: 40 } : { cols: 40, rows: 28 };
const positionToXY = (pos: unknown, cols: number, rows: number): { x: number; y: number } => {
  if (typeof pos !== 'string') return { x: 50, y: 50 };
  const m = pos.match(/Col\s*(\d+)\s*[×x]\s*Row\s*(\d+)/i);
  const col = m ? Math.max(1, Math.min(cols, parseInt(m[1], 10))) : 1;
  const row = m ? Math.max(1, Math.min(rows, parseInt(m[2], 10))) : 1;
  return {
    x: ((col - 1) / (cols - 1)) * 100,
    y: ((row - 1) / (rows - 1)) * 100,
  };
};

// Parse a single objective's stored `contents` block into presentation-ready content.
const parseObjectiveContent = (contents: any): ObjectiveContent => {
  const c = contents ?? {};
  const images: FrameImage[] = (Array.isArray(c.images) ? c.images : []).map((r: any) => {
    const layout = r?.gridLayout === 'portrait' ? 'portrait' : 'landscape';
    const { cols, rows } = gridDimsFor(layout);
    return {
      title: r?.title ?? 'Untitled image',
      url: r?.fileUrl || r?.url || '',
      annotations: (Array.isArray(r?.annotations) ? r.annotations : []).map((a: any, ai: number) => {
        const { x, y } = positionToXY(a?.position, cols, rows);
        return {
          id: typeof a?.index_id === 'number' ? a.index_id : typeof a?.index === 'number' ? a.index : ai + 1,
          x, y,
          label: a?.title ?? `Point ${ai + 1}`,
          body: a?.comment ?? '',
        } as FrameAnnotation;
      }),
    } as FrameImage;
  }).filter((im: FrameImage) => im.url);

  const videos: FrameVideo[] = (Array.isArray(c.videos) ? c.videos : []).map((v: any) => ({
    title: v?.title ?? 'Untitled video',
    url: v?.url || v?.fileUrl || '',
  })).filter((vd: FrameVideo) => vd.url);

  const embeds: FrameEmbed[] = (Array.isArray(c.embeds) ? c.embeds : []).map((e: any) => {
    const url = e?.fileUrl || e?.url || '';
    return { title: e?.title ?? 'Untitled embed', platform: detectPlatform(url), url };
  }).filter((em: FrameEmbed) => em.url);

  const notes: FrameNote[] = (Array.isArray(c.notes) ? c.notes : [])
    .map((n: any, i: number): FrameNote => {
      if (typeof n === 'string') {
        return { heading: `Note ${i + 1}`, body: n, bullets: undefined };
      }
      const bullets = Array.isArray(n?.points)
        ? n.points.map(String).filter((p: string) => p.trim())
        : undefined;
      return {
        heading: (typeof n?.title === 'string' && n.title.trim()) ? n.title : `Note ${i + 1}`,
        body: null,
        bullets: bullets && bullets.length ? bullets : undefined,
      };
    })
    .filter((n: FrameNote) => (n.body && n.body.trim()) || (n.bullets && n.bullets.length));

  const questions: FrameQuestion[] = (Array.isArray(c.practiceQuestions) ? c.practiceQuestions : [])
    .map((q: any) => ({
      q: q?.question ?? '',
      options: Array.isArray(q?.options) ? q.options.map(String).filter(Boolean) : [],
      imageUrl: typeof q?.imageUrl === 'string' && q.imageUrl.trim() ? q.imageUrl.trim() : undefined,
    }))
    .filter((q: FrameQuestion) => q.q && q.options.length > 0);

  return { images, videos, embeds, notes, questions };
};

export const presentationContentFromJson = (contents: unknown): PresentationContent =>
  parseObjectiveContent(contents);

const resolveEmbed = (url: string): string => {
  // Scratch share URL → embed URL
  const scratch = url.match(/scratch\.mit\.edu\/projects\/(\d+)(?!\/embed)/);
  if (scratch) return `https://scratch.mit.edu/projects/${scratch[1]}/embed`;
  // Tinkercad /things/ URL → /embed/ URL (strip sharecode, add editbtn)
  const tinkercad = url.match(/tinkercad\.com\/things\/([^?]+)/);
  if (tinkercad) return `https://www.tinkercad.com/embed/${tinkercad[1]}?editbtn=1`;
  return url;
};

const PresentationEmbedStage: React.FC<{ url: string; title: string }> = ({ url, title }) => {
  const resolvedSrc = resolveEmbed(url);
  const { containerRef, iframeRef, onIframeLoad, iframeStyle } = useScaledEmbedViewport(resolvedSrc);
  return (
    <div
      ref={containerRef}
      style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}
      className="relative h-full w-full overflow-hidden bg-white"
    >
      <iframe
        key={url}
        ref={iframeRef}
        onLoad={onIframeLoad}
        src={resolvedSrc}
        title={title}
        style={iframeStyle}
        className="block h-full w-full border-0"
        referrerPolicy="strict-origin-when-cross-origin"
        allow="autoplay; encrypted-media; fullscreen"
        allowFullScreen
        // @ts-ignore
        allowtransparency="true"
        scrolling="no"
      />
    </div>
  );
};

// The shared presentation frame shell. When `onClose` is provided it renders an
// X button (used by the dedicated per-node frame).
const resolveVideo = (url: string): { kind: 'iframe' | 'video'; src: string } | null => {
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if (yt) return { kind: 'iframe', src: `https://www.youtube.com/embed/${yt[1]}?autoplay=1&rel=0&enablejsapi=1` };
  const gd = url.match(/drive\.google\.com\/file\/d\/([^/]+)/);
  if (gd) return { kind: 'iframe', src: `https://drive.google.com/file/d/${gd[1]}/preview` };
  if (/\.(mp4|webm|ogg|mov)(\?|$)/i.test(url) || url.includes('supabase')) return { kind: 'video', src: url };
  if (url.startsWith('http')) return { kind: 'iframe', src: url };
  return null;
};

const slideVariants = {
  enter: (dir: number) => ({ x: dir >= 0 ? '100%' : '-100%', opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir >= 0 ? '-100%' : '100%', opacity: 0 }),
};

const Frame: React.FC<{
  eyebrow?: string;
  title: string;
  childTitle?: string;
  onClose?: () => void;
  fullscreen: boolean;
  onFullscreenChange: (v: boolean) => void;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  direction?: number;
  frameKey?: number;
  content?: ObjectiveContent;
  onExitPreview?: () => void;
  children: React.ReactNode;
}> = ({ eyebrow, title, childTitle, onClose, fullscreen, onFullscreenChange, onPrev, onNext, hasPrev, hasNext, direction = 1, frameKey = 0, content = EMPTY_CONTENT, onExitPreview, children }) => {
  const { images, videos, embeds, notes, questions } = content;
  const [showImage, setShowImage] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);
  const [imageCollapsed, setImageCollapsed] = useState(false);
  const [showVideo, setShowVideo] = useState(false);
  const [mockVideoIndex, setMockVideoIndex] = useState(0);
  const [videoCollapsed, setVideoCollapsed] = useState(false);
  const [showWeb, setShowWeb] = useState(false);
  const [webIndex, setWebIndex] = useState(0);
  const [webCollapsed, setWebCollapsed] = useState(false);
  // Activation-order stack — last item = highest z-index.
  const [layerOrder, setLayerOrder] = useState<string[]>([]);
  const activateLayer = (name: string) =>
    setLayerOrder(prev => [...prev.filter(n => n !== name), name]);
  // tier 0 = overlay/draw surface, tier 1 = pane, tier 2 = toggle button
  const layerZ = (name: string, tier: 0 | 1 | 2 = 0) => {
    const idx = layerOrder.indexOf(name);
    return idx === -1 ? 10 + tier : 10 + idx * 10 + tier;
  };
  // Illustrate sits above all panes when active so you can draw over them.
  // Tap-forwarding in DrawSurface keeps pane buttons clickable even so.
  // ── Illustrate state ──────────────────────────────────────────────────────
  const [illustrate, setIllustrate] = useState(false);
  const [toolbarOpen, setToolbarOpen] = useState(true);
  const [illustrateTool, setIllustrateTool] = useState<'pen' | 'eraser' | 'shape'>('pen');
  const [penColor, setPenColor] = useState(PEN_COLORS[0]);
  const [penSize, setPenSize] = useState(PEN_SIZES[1]);
  const [filmColor, setFilmColor] = useState(FILM_COLORS[0].value);
  const [activeShape, setActiveShape] = useState<ShapeKind>('rect');
  const [showShapeMenu, setShowShapeMenu] = useState(false);
  const [shapeConfigMode, setShapeConfigMode] = useState<'table' | 'polygon' | 'grid-line' | null>(null);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);
  const [tableBorder, setTableBorder] = useState(true);
  const [polygonSides, setPolygonSides] = useState(6);
  const [gridLineFraction, setGridLineFraction] = useState(0.5);
  const shapeMenuBtnRef = useRef<HTMLButtonElement>(null);
  const [illustrateLocked, setIllustrateLocked] = useState(false);
  const [precisionMode, setPrecisionMode] = useState(false);
  const [precisionPenMode, setPrecisionPenMode] = useState<'polygonal' | 'circular'>('polygonal');
  const [showPenMenu, setShowPenMenu] = useState(false);
  const penMenuBtnRef = useRef<HTMLButtonElement>(null);
  const [autoWrite, setAutoWrite] = useState(false);
  const [autoWriteModelStatus, setAutoWriteModelStatus] = useState<ModelStatus>('unloaded');
  const autoWriteStrokeBase = useRef(0);
  useEffect(() => {
    return onModelStatus(setAutoWriteModelStatus);
  }, []);
  const toggleAutoWrite = () => {
    setAutoWrite(v => {
      const next = !v;
      if (next && autoWriteModelStatus === 'unloaded') loadModel();
      if (!next) autoWriteStrokeBase.current = 0;
      return next;
    });
  };
  const illustrateClearRef = useRef<(() => void) | null>(null);
  const illustrateUndoRef = useRef<(() => void) | null>(null);
  const illCollapseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetIllTimer = () => {
    if (illustrateLocked) return;
    if (illCollapseTimer.current) clearTimeout(illCollapseTimer.current);
    illCollapseTimer.current = setTimeout(() => setToolbarOpen(false), 3000);
  };
  const clearIllTimer = () => { if (illCollapseTimer.current) clearTimeout(illCollapseTimer.current); };
  useEffect(() => {
    if (illCollapseTimer.current) clearTimeout(illCollapseTimer.current);
    if (toolbarOpen && !illustrateLocked) {
      illCollapseTimer.current = setTimeout(() => setToolbarOpen(false), 3000);
    }
    return () => { if (illCollapseTimer.current) clearTimeout(illCollapseTimer.current); };
  }, [toolbarOpen, illustrateLocked]);

  // ── Video state ───────────────────────────────────────────────────────────
  const [videoToolbarOpen, setVideoToolbarOpen] = useState(true);
  const [isVideoPaused, setIsVideoPaused] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [videoSpeed, setVideoSpeed] = useState(1);
  const [videoVolume, setVideoVolume] = useState(100);
  const [videoToolbarLocked, setVideoToolbarLocked] = useState(false);
  const [imageToolbarOpen, setImageToolbarOpen] = useState(true);
  const [imageToolbarLocked, setImageToolbarLocked] = useState(false);
  const [imageZoom, setImageZoom] = useState(1);
  const [imageShownKey, setImageShownKey] = useState<string | null>(null); // question showing image in place of options
  const videoIframeRef = useRef<HTMLIFrameElement>(null);
  const videoElRef = useRef<HTMLVideoElement>(null); // native R2/mp4 <video>
  const vidCollapseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const imgCollapseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetImgTimer = () => {
    if (imageToolbarLocked) return;
    if (imgCollapseTimer.current) clearTimeout(imgCollapseTimer.current);
    imgCollapseTimer.current = setTimeout(() => setImageToolbarOpen(false), 3000);
  };
  const clearImgTimer = () => {
    if (imgCollapseTimer.current) clearTimeout(imgCollapseTimer.current);
  };
  useEffect(() => {
    if (imgCollapseTimer.current) clearTimeout(imgCollapseTimer.current);
    if (imageToolbarOpen && !imageToolbarLocked) {
      imgCollapseTimer.current = setTimeout(() => setImageToolbarOpen(false), 3000);
    }
    return () => {
      if (imgCollapseTimer.current) clearTimeout(imgCollapseTimer.current);
    };
  }, [imageToolbarOpen, imageToolbarLocked]);
  const sendToVideo = (func: string, args?: unknown[]) => {
    const iframe = videoIframeRef.current;
    if (!iframe?.contentWindow) return;
    iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: args ?? '' }), '*');
  };
  // Unified controls — route each command to whichever player is mounted
  // (a YouTube/Drive iframe via postMessage, or a native <video> element).
  const videoCtl = {
    play: () => { videoElRef.current?.play().catch(() => {}); sendToVideo('playVideo'); },
    pause: () => { videoElRef.current?.pause(); sendToVideo('pauseVideo'); },
    mute: () => { if (videoElRef.current) videoElRef.current.muted = true; sendToVideo('mute'); },
    unmute: () => {
      if (videoElRef.current) { videoElRef.current.muted = false; videoElRef.current.volume = videoVolume / 100; }
      sendToVideo('unMute'); sendToVideo('setVolume', [videoVolume]);
    },
    setVolume: (v: number) => { if (videoElRef.current) videoElRef.current.volume = v / 100; sendToVideo('setVolume', [v]); },
    setRate: (r: number) => { if (videoElRef.current) videoElRef.current.playbackRate = r; sendToVideo('setPlaybackRate', [r]); },
  };
  const resetVidTimer = () => {
    if (videoToolbarLocked) return;
    if (vidCollapseTimer.current) clearTimeout(vidCollapseTimer.current);
    vidCollapseTimer.current = setTimeout(() => setVideoToolbarOpen(false), 3000);
  };
  const clearVidTimer = () => { if (vidCollapseTimer.current) clearTimeout(vidCollapseTimer.current); };
  useEffect(() => {
    if (vidCollapseTimer.current) clearTimeout(vidCollapseTimer.current);
    if (videoToolbarOpen && !videoToolbarLocked) {
      vidCollapseTimer.current = setTimeout(() => setVideoToolbarOpen(false), 3000);
    }
    return () => { if (vidCollapseTimer.current) clearTimeout(vidCollapseTimer.current); };
  }, [videoToolbarOpen, videoToolbarLocked]);
  const [showNotes, setShowNotes] = useState(false);
  const [notesSide, setNotesSide] = useState<'L' | 'M' | 'R'>('R');
  const [notesIndex, setNotesIndex] = useState(0);
  const [showQuestions, setShowQuestions] = useState(false);
  const [questionsSide, setQuestionsSide] = useState<'L' | 'M' | 'R'>('R');
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [activePin, setActivePin] = useState<number | null>(null);
  // ── Colour theme ────────────────────────────────────────────────────────────
  const [themeId, setThemeId] = useState<string>(() => {
    try { return localStorage.getItem('presentationFrameTheme') || 'midnight'; } catch { return 'midnight'; }
  });
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const activeTheme = FRAME_THEMES.find(t => t.id === themeId) ?? FRAME_THEMES[0];
  useEffect(() => { try { localStorage.setItem('presentationFrameTheme', themeId); } catch { /* ignore */ } }, [themeId]);
  // Reset all pane indices when the objective (frame) changes so we never index
  // past a shorter content list on the next objective.
  useEffect(() => {
    setImageIndex(0);
    setImageZoom(1);
    setMockVideoIndex(0);
    setWebIndex(0);
    setNotesIndex(0);
    setQuestionIndex(0);
    setActivePin(null);
    setSelectedAnswers({});
  }, [frameKey]);
  useEffect(() => {
    setImageZoom(1);
  }, [imageIndex]);
  const strokesStore = useRef<Stroke[]>([]);
  const headerRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [snapping, setSnapping] = useState(false);
  const takeSnapshot = async () => {
    if (!frameRef.current || snapping) return;
    setSnapping(true);
    try {
      const pixelRatio = 2;
      const hideEls = Array.from(
        frameRef.current.querySelectorAll<HTMLElement>('[data-snap-hide]')
      );
      hideEls.forEach(el => { el.style.visibility = 'hidden'; });
      const fullDataUrl = await toPng(frameRef.current, { pixelRatio });
      hideEls.forEach(el => { el.style.visibility = ''; });

      // Crop out the header rows by slicing from headerH * pixelRatio downward
      const img = new window.Image();
      img.src = fullDataUrl;
      await new Promise<void>(res => { img.onload = () => res(); });

      const cropTop = Math.round(headerH * pixelRatio);
      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = img.width;
      cropCanvas.height = img.height - cropTop;
      cropCanvas.getContext('2d')!.drawImage(img, 0, -cropTop);

      const link = document.createElement('a');
      link.download = `snapshot-${Date.now()}.png`;
      link.href = cropCanvas.toDataURL('image/png');
      link.click();
    } finally {
      setSnapping(false);
    }
  };
  const [headerH, setHeaderH] = useState(0);
  useEffect(() => {
    if (!headerRef.current) return;
    const el = headerRef.current;
    const update = () => setHeaderH(el.offsetHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [childTitle, fullscreen]);
  // Film clip insets — carve the film out of any open pane column so pane contents stay clear.
  // Image/video/web panes sit on the right; notes/questions can be left, right, or middle.
  const filmRight =
    (showImage && !imageCollapsed) || (showVideo && !videoCollapsed) || (showWeb && !webCollapsed) ||
    (showNotes && notesSide === 'R') || (showQuestions && questionsSide === 'R') ? 384 : 0;
  const filmLeft =
    (showNotes && notesSide === 'L') || (showQuestions && questionsSide === 'L') ? 384 : 0;
  const frame = (
    <motion.div
      ref={frameRef}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      className={`overflow-hidden border bg-gradient-to-br from-slate-900 to-slate-800 shadow-2xl ${
        fullscreen
          ? 'fixed inset-0 z-[100] w-screen h-screen rounded-none border-transparent'
          : 'relative w-full h-full rounded-[2rem] border-slate-200'
      }`}
    >
      {/* Content area — clips slide so it never goes under the header or outside the frame */}
      <div className="absolute inset-x-0 bottom-0 overflow-hidden" style={{ top: headerH }}>
        <AnimatePresence custom={direction} mode="popLayout">
          <motion.div
            key={frameKey}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.35, ease: [0.4, 0, 0.2, 1] }}
            className="absolute inset-0"
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Selected image shown in the main area behind the image pane */}
      {images[imageIndex] && (
        <motion.div
          aria-hidden={!showImage}
          initial={false}
          animate={{ opacity: showImage ? 1 : 0 }}
          transition={{ duration: 0.25 }}
          className="absolute inset-x-0 bottom-0 overflow-hidden"
          style={{ top: headerH, pointerEvents: 'none', zIndex: layerZ('image', 0) }}
        >
          <img
            src={images[imageIndex].url}
            alt={images[imageIndex].title}
            className="w-full h-full object-cover"
            style={{
              transform: `scale(${imageZoom})`,
              transformOrigin: 'center center',
              transition: 'transform 0.2s ease',
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/70 via-transparent to-slate-900/40" />
        </motion.div>
      )}

      {/* Selected video shown in the main area behind the video pane */}
      <AnimatePresence>
        {showVideo && (
          <motion.div
            key={`video-display-${mockVideoIndex}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-x-0 bottom-0 bg-black"
            style={{ top: headerH, zIndex: layerZ('video', 0) }}
          >
            {(() => {
              const current = videos[mockVideoIndex];
              const resolved = current ? resolveVideo(current.url) : null;
              return resolved?.kind === 'iframe' ? (
                <iframe
                  ref={videoIframeRef}
                  key={current!.url}
                  src={resolved.src}
                  className="w-full h-full border-0"
                  // YouTube needs a Referer or it shows Error 153 instead of the video.
                  referrerPolicy="strict-origin-when-cross-origin"
                  allow="autoplay; encrypted-media; fullscreen"
                  allowFullScreen
                />
              ) : resolved?.kind === 'video' ? (
                <video
                  ref={videoElRef}
                  key={current!.url}
                  src={resolved.src}
                  className="w-full h-full object-contain bg-black"
                  controls
                  autoPlay
                  muted={isVideoMuted}
                  onLoadedMetadata={e => {
                    const v = e.currentTarget;
                    v.playbackRate = videoSpeed;
                    v.volume = videoVolume / 100;
                  }}
                  onPlay={() => setIsVideoPaused(false)}
                  onPause={() => setIsVideoPaused(true)}
                  onVolumeChange={e => {
                    const v = e.currentTarget;
                    setIsVideoMuted(v.muted);
                    if (!v.muted) setVideoVolume(Math.round(v.volume * 100));
                  }}
                  onRateChange={e => setVideoSpeed(e.currentTarget.playbackRate)}
                />
              ) : null;
            })()}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Image pane — full width, no internal tab strip */}
      <AnimatePresence>
        {showImage && (
          <motion.aside
            key="image-pane"
            initial={{ x: '100%' }}
            animate={{ x: imageCollapsed ? '100%' : '0%' }}
            exit={{ x: '100%' }}
            transition={{ type: 'tween', duration: 0.25 }}
            className="absolute right-0 bottom-0 w-full max-w-sm bg-slate-950/85 backdrop-blur-md border-l border-white/10 overflow-y-auto [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-white/5 [&::-webkit-scrollbar-thumb]:bg-white/25 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-white/40"
            style={{ top: headerH, zIndex: illustrate ? 500 + layerZ('image', 1) : layerZ('image', 1) }}
          >
            <div className="p-3 flex flex-col gap-3">
              <div className="flex items-center gap-2 text-amber-300/80">
                <Image size={13} strokeWidth={2.5} />
                <span className="text-[11px] font-bold uppercase tracking-widest">Images</span>
                <span className="text-[10px] font-semibold text-white/35 ml-auto">{images.length ? imageIndex + 1 : 0} / {images.length}</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {images.length === 0 && (
                  <p className="text-[11px] text-white/35 italic py-4 text-center">No images for this segment.</p>
                )}
                {images.map((img, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setImageIndex(i)}
                    className={`w-full text-left rounded-xl overflow-hidden border transition-all ${i === imageIndex ? 'border-amber-400/60 ring-1 ring-amber-400/30' : 'border-white/10 hover:border-white/25'}`}
                  >
                    <div className="relative h-16">
                      <img src={img.url} alt={img.title} className="w-full h-full object-cover" />
                      <div className={`absolute inset-0 transition-colors ${i === imageIndex ? 'bg-amber-500/15' : 'bg-slate-900/40'}`} />
                      {i === imageIndex && (
                        <span className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-amber-500 flex items-center justify-center">
                          <span className="w-1 h-1 rounded-full bg-white" />
                        </span>
                      )}
                    </div>
                    <div className="px-2 py-1.5 bg-slate-900/60">
                      <p className={`text-[11px] font-semibold leading-snug truncate ${i === imageIndex ? 'text-amber-300' : 'text-white/60'}`}>{img.title}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Image pane toggle — floats independently on the pane's left edge or alone at far right */}
      <AnimatePresence>
        {showImage && (
          <motion.button
            key="image-pane-toggle"
            type="button"
            title={imageCollapsed ? 'Expand images' : 'Collapse images'}
            initial={{ x: 0, opacity: 0 }}
            animate={{ x: imageCollapsed ? 0 : -366, opacity: 1 }}
            exit={{ x: 0, opacity: 0 }}
            transition={{ type: 'tween', duration: 0.25 }}
            onClick={() => setImageCollapsed(v => !v)}
            className="absolute right-2 w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur flex items-center justify-center text-amber-400 hover:text-amber-300 transition-colors"
            style={{ top: headerH + 12, zIndex: 1000 }}
          >
            {imageCollapsed ? <ChevronLeft size={16} strokeWidth={2.5} /> : <ChevronRight size={16} strokeWidth={2.5} />}
          </motion.button>
        )}
      </AnimatePresence>

      {/* Video pane — full width, no internal tab strip */}
      <AnimatePresence>
        {showVideo && (
          <motion.aside
            key="video-pane"
            initial={{ x: '100%' }}
            animate={{ x: videoCollapsed ? '100%' : '0%' }}
            exit={{ x: '100%' }}
            transition={{ type: 'tween', duration: 0.25 }}
            className="absolute right-0 bottom-0 w-full max-w-sm bg-slate-950/85 backdrop-blur-md border-l border-white/10 overflow-y-auto [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-white/5 [&::-webkit-scrollbar-thumb]:bg-white/25 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-white/40"
            style={{ top: headerH, zIndex: illustrate ? 500 + layerZ('video', 1) : layerZ('video', 1) }}
          >
            <div className="p-3 flex flex-col gap-3">
              <div className="flex items-center gap-2 text-amber-300/80">
                <Video size={13} strokeWidth={2.5} />
                <span className="text-[11px] font-bold uppercase tracking-widest">Videos</span>
                <span className="text-[10px] font-semibold text-white/35 ml-auto">{videos.length ? mockVideoIndex + 1 : 0} / {videos.length}</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {videos.length === 0 && (
                  <p className="text-[11px] text-white/35 italic py-4 text-center">No videos for this segment.</p>
                )}
                {videos.map((vid, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setMockVideoIndex(i)}
                    className={`w-full text-left rounded-xl border p-2.5 flex items-start gap-2 transition-all ${i === mockVideoIndex ? 'border-amber-400/60 bg-amber-500/10 ring-1 ring-amber-400/30' : 'border-white/10 hover:border-white/25 hover:bg-white/5'}`}
                  >
                    <span className={`mt-0.5 flex-shrink-0 w-6 h-6 rounded-lg flex items-center justify-center ${i === mockVideoIndex ? 'bg-amber-500 text-white' : 'bg-white/8 text-white/35'}`}>
                      <Play size={11} strokeWidth={2.5} />
                    </span>
                    <div className="min-w-0">
                      <p className={`text-[11px] font-semibold leading-snug truncate ${i === mockVideoIndex ? 'text-amber-300' : 'text-white/60'}`}>{vid.title}</p>
                      <p className="text-[10px] text-white/25 mt-0.5">Video {i + 1}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Video pane toggle — floats independently on the pane's left edge or alone at far right */}
      <AnimatePresence>
        {showVideo && (
          <motion.button
            key="video-pane-toggle"
            type="button"
            title={videoCollapsed ? 'Expand videos' : 'Collapse videos'}
            initial={{ x: 0, opacity: 0 }}
            animate={{ x: videoCollapsed ? 0 : -366, opacity: 1 }}
            exit={{ x: 0, opacity: 0 }}
            transition={{ type: 'tween', duration: 0.25 }}
            onClick={() => setVideoCollapsed(v => !v)}
            className="absolute right-2 w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur flex items-center justify-center text-amber-400 hover:text-amber-300 transition-colors"
            style={{ top: headerH + 12, zIndex: 1000 }}
          >
            {videoCollapsed ? <ChevronLeft size={16} strokeWidth={2.5} /> : <ChevronRight size={16} strokeWidth={2.5} />}
          </motion.button>
        )}
      </AnimatePresence>

      {/* Web embed overlay — full area iframe, behind web pane */}
      <AnimatePresence>
        {showWeb && (
          <motion.div
            key={`web-display-${webIndex}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-x-0 bottom-0 bg-white"
            style={{ top: headerH, zIndex: layerZ('web', 0) }}
          >
            {embeds[webIndex] && (
              <PresentationEmbedStage url={embeds[webIndex].url} title={embeds[webIndex].title} />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Web pane — lists embed items */}
      <AnimatePresence>
        {showWeb && (
          <motion.aside
            key="web-pane"
            initial={{ x: '100%' }}
            animate={{ x: webCollapsed ? '100%' : '0%' }}
            exit={{ x: '100%' }}
            transition={{ type: 'tween', duration: 0.25 }}
            className="absolute right-0 bottom-0 w-full max-w-sm bg-slate-950/85 backdrop-blur-md border-l border-white/10 overflow-y-auto [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-white/5 [&::-webkit-scrollbar-thumb]:bg-white/25 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-white/40"
            style={{ top: headerH, zIndex: layerZ('web', 1) }}
          >
            <div className="p-3 flex flex-col gap-3">
              <div className="flex items-center gap-2 text-amber-300/80">
                <Globe size={13} strokeWidth={2.5} />
                <span className="text-[11px] font-bold uppercase tracking-widest">Embeds</span>
                <span className="text-[10px] font-semibold text-white/35 ml-auto">{embeds.length ? webIndex + 1 : 0} / {embeds.length}</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {embeds.length === 0 && (
                  <p className="text-[11px] text-white/35 italic py-4 text-center">No embeds for this segment.</p>
                )}
                {embeds.map((embed, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setWebIndex(i)}
                    className={`w-full text-left rounded-xl border p-2.5 flex items-start gap-2.5 transition-all ${i === webIndex ? 'border-amber-400/60 bg-amber-500/10 ring-1 ring-amber-400/30' : 'border-white/10 hover:border-white/25 hover:bg-white/5'}`}
                  >
                    <span
                      className="mt-0.5 flex-shrink-0 w-6 h-6 rounded-lg flex items-center justify-center text-white text-[9px] font-black"
                      style={{ backgroundColor: PLATFORM_COLOR[embed.platform] }}
                    >
                      {embed.platform[0]}
                    </span>
                    <div className="min-w-0">
                      <p className={`text-[11px] font-semibold leading-snug ${i === webIndex ? 'text-amber-300' : 'text-white/60'}`}>{embed.title}</p>
                      <p className="text-[10px] mt-0.5" style={{ color: PLATFORM_COLOR[embed.platform] + 'aa' }}>{embed.platform}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Web pane toggle — independent floating button */}
      <AnimatePresence>
        {showWeb && (
          <motion.button
            key="web-pane-toggle"
            type="button"
            title={webCollapsed ? 'Expand embeds' : 'Collapse embeds'}
            initial={{ x: 0, opacity: 0 }}
            animate={{ x: webCollapsed ? 0 : -366, opacity: 1 }}
            exit={{ x: 0, opacity: 0 }}
            transition={{ type: 'tween', duration: 0.25 }}
            onClick={() => setWebCollapsed(v => !v)}
            className="absolute right-2 w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur flex items-center justify-center text-amber-400 hover:text-amber-300 transition-colors"
            style={{ top: headerH + 12, zIndex: 1000 }}
          >
            {webCollapsed ? <ChevronLeft size={16} strokeWidth={2.5} /> : <ChevronRight size={16} strokeWidth={2.5} />}
          </motion.button>
        )}
      </AnimatePresence>

      {/* Annotation pins — only when image is visible and not obscured by video above it */}
      {showImage && (!showVideo || layerZ('image', 0) > layerZ('video', 0)) && <div
        className="absolute inset-x-0 bottom-0 pointer-events-none"
        style={{
          top: headerH,
          zIndex: illustrate ? 510 : layerZ('image', 1) - 1,
          transform: `scale(${imageZoom})`,
          transformOrigin: 'center center',
          transition: 'transform 0.2s ease',
        }}
      >
        {(images[imageIndex]?.annotations ?? []).map(pin => {
          // Keep the popover inside the main area: flip it below the pin when the
          // pin sits in the upper region (otherwise it would spill into the header),
          // and shift it left/right when the pin is near a horizontal edge.
          const placeBelow = pin.y < 32;
          const align = pin.x < 18 ? 'left' : pin.x > 82 ? 'right' : 'center';
          const popHClass =
            align === 'left' ? 'left-0' :
            align === 'right' ? 'right-0' :
            'left-1/2 -translate-x-1/2';
          const arrowHClass =
            align === 'left' ? 'left-3.5' :
            align === 'right' ? 'right-3.5' :
            'left-1/2 -translate-x-1/2';
          return (
          <div
            key={pin.id}
            className="absolute transition-opacity duration-200"
            style={{
              left: `${pin.x}%`,
              top: `${pin.y}%`,
              opacity: activePin !== null && activePin !== pin.id ? 0 : 1,
              pointerEvents: activePin !== null && activePin !== pin.id ? 'none' : 'auto',
            }}
          >
          <div style={{ transform: `translate(-50%, -100%) scale(${(fullscreen ? 1.35 : 1) / imageZoom})`, transformOrigin: '50% 100%', transition: 'transform 0.3s ease' }}>
            {/* Popover */}
            <AnimatePresence>
              {activePin === pin.id && (
                <motion.div
                  key="pop"
                  initial={{ opacity: 0, y: placeBelow ? -6 : 6, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: placeBelow ? -4 : 4, scale: 0.94 }}
                  transition={{ duration: 0.15 }}
                  className={`absolute w-52 rounded-xl bg-slate-900/95 backdrop-blur-md border border-white/10 shadow-2xl p-3 z-50 ${popHClass} ${placeBelow ? 'top-full mt-2' : 'bottom-full mb-2'}`}
                >
                  <button
                    type="button"
                    onClick={() => setActivePin(null)}
                    className="absolute top-1.5 right-1.5 w-5 h-5 rounded-md flex items-center justify-center text-white/40 hover:text-white hover:bg-white/10 transition-colors"
                    aria-label="Close"
                  >
                    <X size={12} strokeWidth={2.5} />
                  </button>
                  <p className="text-amber-300 text-[10px] font-bold uppercase tracking-widest mb-1 pr-5">{pin.label}</p>
                  <p className="text-white/75 text-[11px] leading-relaxed">{pin.body}</p>
                  {placeBelow ? (
                    <div className={`absolute ${arrowHClass} bottom-full w-2 h-2 bg-slate-900/95 border-l border-t border-white/10 rotate-45 -mb-1`} />
                  ) : (
                    <div className={`absolute ${arrowHClass} top-full w-2 h-2 bg-slate-900/95 border-r border-b border-white/10 rotate-45 -mt-1`} />
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Pin button */}
            <button
              type="button"
              onClick={() => setActivePin(p => p === pin.id ? null : pin.id)}
              className="relative flex flex-col items-center focus:outline-none group"
            >
              {/* Pulse ring */}
              <span className="absolute inset-0 rounded-full bg-amber-400/30 animate-ping" style={{ animationDuration: '2s' }} />
              {/* Circle */}
              <span className={`relative z-10 w-7 h-7 rounded-full border-2 flex items-center justify-center text-[11px] font-bold shadow-lg transition-all duration-150 ${activePin === pin.id ? 'bg-amber-500 border-amber-300 text-white scale-110' : 'bg-slate-900/80 border-amber-400 text-amber-300 group-hover:scale-110 group-hover:bg-amber-500 group-hover:text-white'}`}>
                {pin.id}
              </span>
              {/* Stem */}
              <span className="w-0.5 h-2 bg-amber-400 rounded-b-full" />
              {/* Foot dot */}
              <span className="w-1 h-1 rounded-full bg-amber-400/60" />
            </button>
          </div>
          </div>
          );
        })}
      </div>}

      {/* Illustrate mode — always mounted so strokes survive toggling; visibility via CSS only */}
      <div
        className="absolute inset-x-0 bottom-0 transition-opacity duration-200"
        style={{ top: headerH, opacity: illustrate ? 1 : 0, pointerEvents: illustrate ? 'auto' : 'none', zIndex: illustrate ? 500 : layerZ('illustrate', 0) }}
      >
        <DrawSurface
          strokesStore={strokesStore}
          filmRight={filmRight}
          filmLeft={filmLeft}
          filmColor={filmColor}
          tool={illustrateTool}
          penColor={penColor}
          penSize={penSize}
          activeShape={activeShape}
          tableRows={tableRows}
          tableCols={tableCols}
          tableBorder={tableBorder}
          polygonSides={polygonSides}
          gridLineFraction={gridLineFraction}
          clearRef={illustrateClearRef}
          undoRef={illustrateUndoRef}
          precisionMode={precisionMode}
          precisionPenMode={precisionPenMode}
          autoWrite={autoWrite}
          autoWriteStrokeBase={autoWriteStrokeBase}
        />
      </div>

      {/* Notes: a slide-in panel, position controlled by L/M/R toggle */}
      <AnimatePresence>
        {showNotes && (
          <motion.aside
            key={`notes-${notesSide}`}
            initial={{ x: notesSide === 'R' ? '100%' : notesSide === 'L' ? '-100%' : 0, opacity: notesSide === 'M' ? 0 : 1 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: notesSide === 'R' ? '100%' : notesSide === 'L' ? '-100%' : 0, opacity: notesSide === 'M' ? 0 : 1 }}
            transition={{ type: 'tween', duration: 0.25 }}
            className={`absolute bottom-0 w-full max-w-sm bg-slate-950/80 backdrop-blur-md overflow-y-scroll [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-white/5 [&::-webkit-scrollbar-thumb]:bg-white/25 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-white/40 ${
              notesSide === 'L' ? 'left-0 border-r border-white/10' :
              notesSide === 'R' ? 'right-0 border-l border-white/10' :
              'left-1/2 -translate-x-1/2 border border-white/10 rounded-b-2xl'
            }`}
            style={{ top: headerH, zIndex: layerZ('notes', 1) }}
          >
            {(() => {
              const NOTES = notes;
              const total = NOTES.length;
              const note = NOTES[notesIndex];
              if (!note) {
                return (
                  <div className="p-5 flex flex-col gap-5">
                    <div className="flex items-center gap-2 text-amber-300/80">
                      <StickyNote size={16} strokeWidth={2.5} />
                      <span className="text-xs font-bold uppercase tracking-widest">Notes</span>
                      <div className="ml-auto inline-flex items-center rounded-lg border border-white/15 bg-white/5 p-0.5">
                        {(['L', 'M', 'R'] as const).map((s) => (
                          <button key={s} type="button" onClick={() => setNotesSide(s)}
                            className={`w-6 h-6 rounded-md text-[11px] font-bold transition-colors ${notesSide === s ? 'bg-amber-500 text-white' : 'text-white/50 hover:text-white'}`}>
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="text-[13px] text-white/35 italic text-center py-6">No notes for this segment.</p>
                  </div>
                );
              }
              return (
                <div className="p-5 flex flex-col gap-5">
                  {/* Header with counter */}
                  <div className="flex items-center gap-2 text-amber-300/80">
                    <StickyNote size={16} strokeWidth={2.5} />
                    <span className="text-xs font-bold uppercase tracking-widest">Notes</span>
                    <span className="text-[11px] font-semibold text-white/35 ml-1">{notesIndex + 1} / {total}</span>
                    <div className="ml-auto inline-flex items-center rounded-lg border border-white/15 bg-white/5 p-0.5">
                      {(['L', 'M', 'R'] as const).map((s) => (
                        <button key={s} type="button" onClick={() => setNotesSide(s)}
                          className={`w-6 h-6 rounded-md text-[11px] font-bold transition-colors ${notesSide === s ? 'bg-amber-500 text-white' : 'text-white/50 hover:text-white'}`}>
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Note content */}
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={notesIndex}
                      initial={{ opacity: 0, x: 24 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -24 }}
                      transition={{ duration: 0.2 }}
                      className="space-y-3"
                    >
                      <p className="text-amber-300/70 text-[13px] font-bold uppercase tracking-widest">{note.heading}</p>
                      {note.body && (
                        <p className="text-white/80 text-[16px] leading-relaxed">{note.body}</p>
                      )}
                      {note.bullets && (
                        <ol className="space-y-2.5">
                          {note.bullets.map((b, i) => (
                            <li key={i} className="flex items-start gap-3">
                              <span className="mt-0.5 w-6 h-6 rounded-md bg-amber-500/20 text-amber-300 text-[12px] font-bold flex items-center justify-center flex-shrink-0">
                                {i + 1}
                              </span>
                              <span className="text-white/80 text-[16px] leading-relaxed">{b}</span>
                            </li>
                          ))}
                        </ol>
                      )}
                    </motion.div>
                  </AnimatePresence>

                  {/* Navigation */}
                  <div className="flex items-center justify-between pt-2 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => setNotesIndex(i => Math.max(0, i - 1))}
                      disabled={notesIndex === 0}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${notesIndex === 0 ? 'text-white/20 cursor-not-allowed' : 'text-white/60 hover:text-white hover:bg-white/10'}`}
                    >
                      ← Prev
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotesIndex(i => Math.min(total - 1, i + 1))}
                      disabled={notesIndex === total - 1}
                      className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${notesIndex === total - 1 ? 'bg-white/5 text-white/20 cursor-not-allowed' : 'bg-amber-500 hover:bg-amber-400 text-white'}`}
                    >
                      Next →
                    </button>
                  </div>
                </div>
              );
            })()}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Questions: MCQ panel, mirrors notes behaviour */}
      <AnimatePresence>
        {showQuestions && (
          <motion.aside
            key={`questions-${questionsSide}`}
            initial={{ x: questionsSide === 'R' ? '100%' : questionsSide === 'L' ? '-100%' : 0, opacity: questionsSide === 'M' ? 0 : 1 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: questionsSide === 'R' ? '100%' : questionsSide === 'L' ? '-100%' : 0, opacity: questionsSide === 'M' ? 0 : 1 }}
            transition={{ type: 'tween', duration: 0.25 }}
            className={`absolute bottom-0 w-full max-w-sm bg-slate-950/80 backdrop-blur-md overflow-y-scroll [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-white/5 [&::-webkit-scrollbar-thumb]:bg-white/25 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-white/40 ${
              questionsSide === 'L' ? 'left-0 border-r border-white/10' :
              questionsSide === 'R' ? 'right-0 border-l border-white/10' :
              'left-1/2 -translate-x-1/2 border border-white/10 rounded-b-2xl'
            }`}
            style={{ top: headerH, zIndex: layerZ('questions', 1) }}
          >
            {(() => {
              const MCQ = questions;
              const PER_PAGE = 2;
              const totalPages = Math.ceil(MCQ.length / PER_PAGE);
              const page = questionIndex;
              const pageQuestions = MCQ.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
              const firstNum = MCQ.length ? page * PER_PAGE + 1 : 0;
              const lastNum = Math.min(page * PER_PAGE + PER_PAGE, MCQ.length);
              if (MCQ.length === 0) {
                return (
                  <div className="p-5 flex flex-col gap-5">
                    <div className="flex items-center gap-2 text-amber-300/80">
                      <HelpCircle size={16} strokeWidth={2.5} />
                      <span className="text-xs font-bold uppercase tracking-widest">Questions</span>
                      <div className="ml-auto inline-flex items-center rounded-lg border border-white/15 bg-white/5 p-0.5">
                        {(['L', 'M', 'R'] as const).map((s) => (
                          <button key={s} type="button" onClick={() => setQuestionsSide(s)}
                            className={`w-6 h-6 rounded-md text-[11px] font-bold transition-colors ${questionsSide === s ? 'bg-amber-500 text-white' : 'text-white/50 hover:text-white'}`}>
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="text-[13px] text-white/35 italic text-center py-6">No questions for this segment.</p>
                  </div>
                );
              }
              return (
                <div className="p-5 flex flex-col gap-5">
                  {/* Header with counter */}
                  <div className="flex items-center gap-2 text-amber-300/80">
                    <HelpCircle size={16} strokeWidth={2.5} />
                    <span className="text-xs font-bold uppercase tracking-widest">Questions</span>
                    <span className="text-[11px] font-semibold text-white/35 ml-1">{firstNum}–{lastNum} / {MCQ.length}</span>
                    <div className="ml-auto inline-flex items-center rounded-lg border border-white/15 bg-white/5 p-0.5">
                      {(['L', 'M', 'R'] as const).map((s) => (
                        <button key={s} type="button" onClick={() => setQuestionsSide(s)}
                          className={`w-6 h-6 rounded-md text-[11px] font-bold transition-colors ${questionsSide === s ? 'bg-amber-500 text-white' : 'text-white/50 hover:text-white'}`}>
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Questions — two per page */}
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={page}
                      initial={{ opacity: 0, x: 24 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -24 }}
                      transition={{ duration: 0.2 }}
                      className="space-y-6"
                    >
                      {pageQuestions.map((item, i) => {
                        const key = `${page}-${i}`;
                        const showingImage = imageShownKey === key && !!item.imageUrl;
                        return (
                        <div key={i} className="space-y-3">
                          <p className="text-white text-[17px] font-semibold leading-snug">
                            <span className="text-amber-400/70 mr-1">{page * PER_PAGE + i + 1}.</span>{renderQuestionText(item.q)}
                          </p>
                          {item.imageUrl && (
                            <button
                              type="button"
                              onClick={() => setImageShownKey(showingImage ? null : key)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 text-amber-200 text-[12px] font-semibold hover:bg-amber-500/20 hover:border-amber-400/70 transition-colors"
                            >
                              <Image size={13} strokeWidth={2.5} />
                              {showingImage ? 'Show options' : 'View image'}
                            </button>
                          )}
                          {showingImage ? (
                            <div className="rounded-xl overflow-hidden border border-white/10 bg-black flex items-center justify-center">
                              <img
                                src={item.imageUrl}
                                alt="Question image"
                                className="max-w-full max-h-[420px] object-contain"
                              />
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {item.options.map((opt, oi) => {
                                const selected = selectedAnswers[key] === oi;
                                return (
                                  <button
                                    key={oi}
                                    type="button"
                                    onClick={() => setSelectedAnswers(a => ({ ...a, [key]: oi }))}
                                    className={`w-full text-left px-4 py-2.5 rounded-xl border text-[14px] leading-snug font-medium transition-all duration-150 ${
                                      selected
                                        ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                                        : 'bg-white/5 border-white/10 text-white/55 hover:bg-white/10 hover:border-white/25 hover:text-white'
                                    }`}
                                  >
                                    {renderQuestionText(opt)}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                        );
                      })}
                    </motion.div>
                  </AnimatePresence>

                  {/* Navigation */}
                  <div className="flex items-center justify-between pt-2 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => setQuestionIndex(i => Math.max(0, i - 1))}
                      disabled={page === 0}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${page === 0 ? 'text-white/20 cursor-not-allowed' : 'text-white/60 hover:text-white hover:bg-white/10'}`}
                    >
                      ← Prev
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuestionIndex(i => Math.min(totalPages - 1, i + 1))}
                      disabled={page === totalPages - 1}
                      className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${page === totalPages - 1 ? 'bg-white/5 text-white/20 cursor-not-allowed' : 'bg-amber-500 hover:bg-amber-400 text-white'}`}
                    >
                      Next →
                    </button>
                  </div>
                </div>
              );
            })()}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Header: label + controls, then (optionally) the child-title divider row */}
      <div ref={headerRef} className="absolute top-0 left-0 right-0 z-10 flex flex-col">
      <div className="flex items-center justify-between gap-4 px-5 py-3">
        {/* Label */}
        <div className="min-w-0">
          {eyebrow && (
            <p className="text-amber-300/70 text-[10px] md:text-xs font-bold uppercase tracking-widest mb-0.5 truncate">
              {eyebrow}
            </p>
          )}
          {title && (
            <h1 className="text-base md:text-xl font-extrabold text-white/90 tracking-tight truncate">
              {title}
            </h1>
          )}
          {childTitle && (
            <p className="text-white text-sm md:text-base font-medium tracking-tight truncate mt-0.5">
              {childTitle}
            </p>
          )}
        </div>

        {/* Navigation buttons */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {/* Illustrate toolbar toggle */}
          {illustrate && (
            <>
              <button type="button"
                title={toolbarOpen ? 'Collapse illustrate toolbar' : 'Expand illustrate toolbar'}
                onClick={() => setToolbarOpen(v => !v)}
                onPointerEnter={clearIllTimer}
                onPointerLeave={resetIllTimer}
                className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur flex items-center justify-center text-amber-400 hover:text-amber-300 transition-colors"
              >
                {toolbarOpen ? <ChevronUp size={16} strokeWidth={2.5} /> : <ChevronDown size={16} strokeWidth={2.5} />}
              </button>
              <div className="h-5 w-px bg-white/15" />
            </>
          )}
          {/* Video toolbar toggle */}
          {showVideo && (
            <>
              <button type="button"
                title={videoToolbarOpen ? 'Collapse video toolbar' : 'Expand video toolbar'}
                onClick={() => setVideoToolbarOpen(v => !v)}
                onPointerEnter={clearVidTimer}
                onPointerLeave={resetVidTimer}
                className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur flex items-center justify-center text-amber-400 hover:text-amber-300 transition-colors"
              >
                <Video size={13} strokeWidth={2.5} className="mr-1" />
                {videoToolbarOpen ? <ChevronUp size={13} strokeWidth={2.5} /> : <ChevronDown size={13} strokeWidth={2.5} />}
              </button>
              <div className="h-5 w-px bg-white/15" />
            </>
          )}
          {/* Image toolbar toggle */}
          {showImage && (
            <>
              <button
                type="button"
                title={imageToolbarOpen ? 'Collapse image toolbar' : 'Expand image toolbar'}
                onClick={() => setImageToolbarOpen(v => !v)}
                onPointerEnter={clearImgTimer}
                onPointerLeave={resetImgTimer}
                className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur flex items-center justify-center text-amber-400 hover:text-amber-300 transition-colors"
              >
                <Image size={13} strokeWidth={2.5} className="mr-1" />
                {imageToolbarOpen ? (
                  <ChevronUp size={13} strokeWidth={2.5} />
                ) : (
                  <ChevronDown size={13} strokeWidth={2.5} />
                )}
              </button>
              <div className="h-5 w-px bg-white/15" />
            </>
          )}
          <button type="button" title="Previous" onClick={onPrev} disabled={!hasPrev}
            className={`w-9 h-9 rounded-xl backdrop-blur flex items-center justify-center transition-colors ${hasPrev ? 'bg-white/10 hover:bg-white/20 text-white/70 hover:text-white' : 'bg-white/5 text-white/20 cursor-not-allowed'}`}>
            <ChevronLeft size={16} strokeWidth={2.5} />
          </button>
          <button type="button" title="Next" onClick={onNext} disabled={!hasNext}
            className={`w-9 h-9 rounded-xl backdrop-blur flex items-center justify-center transition-colors ${hasNext ? 'bg-white/10 hover:bg-white/20 text-white/70 hover:text-white' : 'bg-white/5 text-white/20 cursor-not-allowed'}`}>
            <ChevronRight size={16} strokeWidth={2.5} />
          </button>

          <div className="h-5 w-px bg-white/15 mx-0.5" />

          <button type="button" title="Image"
            onClick={() => { setShowImage(v => { if (!v) { activateLayer('image'); setImageToolbarOpen(true); } return !v; }); setImageCollapsed(false); }}
            className={`w-9 h-9 rounded-xl backdrop-blur flex items-center justify-center transition-colors ${showImage ? 'bg-amber-500 text-white hover:bg-amber-400' : 'bg-white/10 hover:bg-white/20 text-white/70 hover:text-white'}`}>
            <Image size={16} strokeWidth={2.5} />
          </button>
          <button type="button" title="Video"
            onClick={() => { setShowVideo(v => { if (!v) { activateLayer('video'); setVideoToolbarOpen(true); } return !v; }); setVideoCollapsed(false); }}
            className={`w-9 h-9 rounded-xl backdrop-blur flex items-center justify-center transition-colors ${showVideo ? 'bg-amber-500 text-white hover:bg-amber-400' : 'bg-white/10 hover:bg-white/20 text-white/70 hover:text-white'}`}>
            <Video size={16} strokeWidth={2.5} />
          </button>
          <button type="button" title="Web Embeds"
            onClick={() => { setShowWeb(v => { if (!v) activateLayer('web'); return !v; }); setWebCollapsed(false); }}
            className={`w-9 h-9 rounded-xl backdrop-blur flex items-center justify-center transition-colors ${showWeb ? 'bg-amber-500 text-white hover:bg-amber-400' : 'bg-white/10 hover:bg-white/20 text-white/70 hover:text-white'}`}>
            <Globe size={16} strokeWidth={2.5} />
          </button>
          <button type="button" title="Illustrate"
            onClick={() => setIllustrate(v => { if (!v) { activateLayer('illustrate'); setToolbarOpen(true); } return !v; })}
            className={`w-9 h-9 rounded-xl backdrop-blur flex items-center justify-center transition-colors ${illustrate ? 'bg-amber-500 text-white hover:bg-amber-400' : 'bg-white/10 hover:bg-white/20 text-white/70 hover:text-white'}`}>
            <Wand2 size={16} strokeWidth={2.5} />
          </button>
          <button type="button" title="Notes"
            onClick={() => setShowNotes(v => { if (!v) activateLayer('notes'); return !v; })}
            className={`w-9 h-9 rounded-xl backdrop-blur flex items-center justify-center transition-colors ${showNotes ? 'bg-amber-500 text-white hover:bg-amber-400' : 'bg-white/10 hover:bg-white/20 text-white/70 hover:text-white'}`}>
            <StickyNote size={16} strokeWidth={2.5} />
          </button>
          <button type="button" title="Questions"
            onClick={() => setShowQuestions(v => { if (!v) activateLayer('questions'); return !v; })}
            className={`w-9 h-9 rounded-xl backdrop-blur flex items-center justify-center transition-colors ${showQuestions ? 'bg-amber-500 text-white hover:bg-amber-400' : 'bg-white/10 hover:bg-white/20 text-white/70 hover:text-white'}`}>
            <HelpCircle size={16} strokeWidth={2.5} />
          </button>

          <div className="h-5 w-px bg-white/15 mx-0.5" />

          <button type="button" title="Snapshot" onClick={takeSnapshot} disabled={snapping}
            className={`w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur flex items-center justify-center transition-colors ${snapping ? 'text-amber-400 animate-pulse' : 'text-white/70 hover:text-white'}`}>
            <Camera size={16} strokeWidth={2.5} />
          </button>
          {/* Theme picker */}
          <div className="relative">
            <button type="button" title="Colour theme"
              onClick={() => setShowThemeMenu(v => !v)}
              className={`w-9 h-9 rounded-xl backdrop-blur flex items-center justify-center transition-colors ${showThemeMenu ? 'bg-amber-500 text-white hover:bg-amber-400' : 'bg-white/10 hover:bg-white/20 text-white/70 hover:text-white'}`}>
              <Palette size={16} strokeWidth={2.5} />
            </button>
            {showThemeMenu && (
              <>
                <div className="fixed inset-0 z-[1190]" onClick={() => setShowThemeMenu(false)} data-snap-hide />
                <div className="absolute right-0 top-full mt-2 w-56 rounded-2xl bg-slate-900/95 backdrop-blur-md border border-white/10 shadow-2xl p-3 z-[1200]" data-snap-hide>
                  <p className="text-amber-300 text-[10px] font-bold uppercase tracking-widest mb-2">Colour theme</p>
                  <div className="grid grid-cols-4 gap-2">
                    {FRAME_THEMES.map(t => (
                      <button key={t.id} type="button" title={t.label}
                        onClick={() => { setThemeId(t.id); setShowThemeMenu(false); }}
                        className={`relative aspect-square rounded-xl border-2 flex items-center justify-center transition-transform ${themeId === t.id ? 'border-amber-400 scale-105' : 'border-white/10 hover:border-white/30'}`}
                        style={{ background: `rgb(${t.base})` }}>
                        <span className="w-4 h-4 rounded-full" style={{ background: `rgb(${t.acc})`, boxShadow: `0 0 0 1px rgb(${t.fg} / 0.45)` }} />
                      </button>
                    ))}
                  </div>
                  <p className="mt-2.5 text-white/50 text-[11px] text-center font-medium">{activeTheme.label}</p>
                </div>
              </>
            )}
          </div>
          <button type="button" title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            onClick={() => onFullscreenChange(!fullscreen)}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur flex items-center justify-center text-white/70 hover:text-white transition-colors">
            {fullscreen ? <Minimize2 size={16} strokeWidth={2.5} /> : <Maximize2 size={16} strokeWidth={2.5} />}
          </button>
          {onClose && (
            <>
              <div className="h-5 w-px bg-white/15 mx-0.5" />
              <button type="button" title="Close" onClick={onClose}
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur flex items-center justify-center text-white/70 hover:text-white transition-colors">
                <X size={16} strokeWidth={2.5} />
              </button>
            </>
          )}
          {onExitPreview && (
            <>
              <div className="h-5 w-px bg-white/15 mx-0.5" />
              <button type="button" title="Exit preview" onClick={onExitPreview}
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-red-500/80 backdrop-blur flex items-center justify-center text-white/70 hover:text-white transition-colors">
                <LogOut size={16} strokeWidth={2.5} className="text-red-400" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── Toolbar panels — slide down below the nav row ───────────────────── */}
      <AnimatePresence mode="wait">
        {illustrate && toolbarOpen ? (
          <motion.div
            key="ill-panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'tween', duration: 0.18 }}
            className="overflow-hidden"
            onPointerEnter={clearIllTimer}
            onPointerLeave={resetIllTimer}
            onPointerDown={resetIllTimer}
          >
            <div className="px-5 pt-2 pb-3 flex items-center justify-center gap-2 flex-wrap">
              {/* Pen (dropdown when precision is on) */}
              <button ref={penMenuBtnRef} type="button"
                title={precisionMode ? 'Pen mode — click to choose polygonal or circular' : 'Pen'}
                onClick={() => { setIllustrateTool('pen'); if (precisionMode) setShowPenMenu(v => !v); }}
                className={`relative w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${illustrateTool === 'pen' ? 'bg-amber-500 text-white' : 'text-white/50 hover:text-white hover:bg-white/10'}`}>
                <Pencil size={13} strokeWidth={2.5} />
                {precisionMode && <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-400 border border-slate-900" />}
              </button>
              {/* Pen mode dropdown — portalled to body */}
              {showPenMenu && precisionMode && penMenuBtnRef.current && (() => {
                const r = penMenuBtnRef.current!.getBoundingClientRect();
                return createPortal(
                  <div style={{ position: 'fixed', top: r.bottom + 6, left: r.left + r.width / 2, transform: 'translateX(-50%)', zIndex: 99999 }}
                    className="rounded-xl bg-slate-900/95 border border-white/10 backdrop-blur-md shadow-xl overflow-hidden min-w-[130px]">
                    {(['polygonal', 'circular'] as const).map(mode => (
                      <button key={mode} type="button"
                        onClick={() => { setPrecisionPenMode(mode); setShowPenMenu(false); }}
                        className={`w-full px-4 py-2 text-left text-[11px] font-medium transition-colors capitalize ${precisionPenMode === mode ? 'bg-amber-500/20 text-amber-400' : 'text-white/60 hover:bg-white/10 hover:text-white'}`}>
                        {mode === 'polygonal' ? '⟋ Polygonal' : '⌒ Circular'}
                      </button>
                    ))}
                  </div>,
                  document.body
                );
              })()}
              {/* Eraser */}
              <button type="button" title="Eraser" onClick={() => setIllustrateTool('eraser')}
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${illustrateTool === 'eraser' ? 'bg-amber-500 text-white' : 'text-white/50 hover:text-white hover:bg-white/10'}`}>
                <Eraser size={13} strokeWidth={2.5} />
              </button>
              {/* Undo */}
              <button type="button" title="Undo last stroke" onClick={() => illustrateUndoRef.current?.()}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 transition-colors">
                <Undo2 size={13} strokeWidth={2.5} />
              </button>
              {/* Shapes */}
              <button ref={shapeMenuBtnRef} type="button" title="Shapes"
                onClick={() => { setIllustrateTool('shape'); setShowShapeMenu(v => { if (v) setShapeConfigMode(null); return !v; }); }}
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${illustrateTool === 'shape' ? 'bg-amber-500 text-white' : 'text-white/50 hover:text-white hover:bg-white/10'}`}>
                <Shapes size={13} strokeWidth={2.5} />
              </button>
              {/* Shape menu — portalled to body to escape overflow:hidden */}
              {showShapeMenu && shapeMenuBtnRef.current && (() => {
                const r = shapeMenuBtnRef.current!.getBoundingClientRect();
                return createPortal(
                  <div
                    style={{
                      position: 'fixed',
                      top: r.bottom + 8,
                      left: r.left + r.width / 2,
                      transform: 'translateX(-50%)',
                      zIndex: 99999,
                    }}
                    className="rounded-xl bg-slate-900/95 border border-white/10 backdrop-blur-md shadow-xl overflow-hidden"
                  >
                    {shapeConfigMode === 'table' ? (
                      /* Table config */
                      <div className="flex flex-col gap-3 p-3 w-52">
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => setShapeConfigMode(null)}
                            className="text-white/40 hover:text-white transition-colors text-[11px]">← Back</button>
                          <span className="text-white/60 text-[11px] font-semibold uppercase tracking-widest ml-auto">Table</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <label className="flex-1 flex flex-col gap-1">
                            <span className="text-white/40 text-[10px] uppercase tracking-widest">Rows</span>
                            <input type="number" min={1} max={20} value={tableRows}
                              onChange={e => setTableRows(Math.max(1, Math.min(20, Number(e.target.value))))}
                              className="w-full bg-white/8 border border-white/15 rounded-lg px-2 py-1.5 text-white text-sm text-center focus:outline-none focus:border-amber-400/60"
                            />
                          </label>
                          <span className="text-white/25 mt-4">×</span>
                          <label className="flex-1 flex flex-col gap-1">
                            <span className="text-white/40 text-[10px] uppercase tracking-widest">Columns</span>
                            <input type="number" min={1} max={20} value={tableCols}
                              onChange={e => setTableCols(Math.max(1, Math.min(20, Number(e.target.value))))}
                              className="w-full bg-white/8 border border-white/15 rounded-lg px-2 py-1.5 text-white text-sm text-center focus:outline-none focus:border-amber-400/60"
                            />
                          </label>
                        </div>
                        {/* Boundary toggle */}
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input type="checkbox" checked={tableBorder} onChange={e => setTableBorder(e.target.checked)}
                            className="w-3.5 h-3.5 rounded accent-amber-400 cursor-pointer"
                          />
                          <span className="text-white/55 text-[11px]">Show boundary</span>
                        </label>
                        {/* Preview grid */}
                        <div className="w-full h-16 overflow-hidden rounded-lg"
                          style={{
                            display: 'grid',
                            gridTemplateColumns: `repeat(${tableCols}, 1fr)`,
                            gridTemplateRows: `repeat(${tableRows}, 1fr)`,
                            border: tableBorder ? '1px solid rgba(255,255,255,0.15)' : 'none',
                          }}>
                          {Array.from({ length: tableRows * tableCols }).map((_, i) => (
                            <div key={i} className="border border-white/15" />
                          ))}
                        </div>
                        <button type="button"
                          onClick={() => { setActiveShape('table'); setIllustrateTool('shape'); setShowShapeMenu(false); setShapeConfigMode(null); }}
                          className="w-full py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-white text-[12px] font-bold transition-colors">
                          Draw table
                        </button>
                      </div>
                    ) : shapeConfigMode === 'grid-line' ? (
                      /* Grid-line config */
                      <div className="flex flex-col gap-3 p-3 w-44">
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => setShapeConfigMode(null)}
                            className="text-white/40 hover:text-white transition-colors text-[11px]">← Back</button>
                          <span className="text-white/60 text-[11px] font-semibold uppercase tracking-widest ml-auto">Grid line</span>
                        </div>
                        <span className="text-white/40 text-[10px] uppercase tracking-widest">Length</span>
                        <div className="grid grid-cols-4 gap-1.5">
                          {([['¼', 0.25], ['½', 0.5], ['1×', 1], ['2×', 2]] as [string, number][]).map(([label, val]) => (
                            <button key={val} type="button"
                              onClick={() => setGridLineFraction(val)}
                              className={`py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${gridLineFraction === val ? 'bg-amber-500 text-white' : 'bg-white/10 text-white/60 hover:bg-white/20 hover:text-white'}`}>
                              {label}
                            </button>
                          ))}
                        </div>
                        {/* Live preview */}
                        <svg viewBox="0 0 80 40" className="w-full h-10">
                          <line x1="8" y1="20" x2={8 + 64 * gridLineFraction} y2="20"
                            style={{ stroke: 'rgb(var(--fr-acc, 251 191 36) / 0.8)' }} strokeWidth="2" strokeLinecap="round" />
                          <circle cx="8" cy="20" r="2.5" style={{ fill: 'rgb(var(--fr-acc, 251 191 36) / 0.9)' }} />
                        </svg>
                        <button type="button"
                          onClick={() => { setActiveShape('grid-line'); setIllustrateTool('shape'); setShowShapeMenu(false); setShapeConfigMode(null); }}
                          className="w-full py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-white text-[12px] font-bold transition-colors">
                          Draw
                        </button>
                      </div>
                    ) : shapeConfigMode === 'polygon' ? (
                      /* Polygon config */
                      <div className="flex flex-col gap-3 p-3 w-44">
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => setShapeConfigMode(null)}
                            className="text-white/40 hover:text-white transition-colors text-[11px]">← Back</button>
                          <span className="text-white/60 text-[11px] font-semibold uppercase tracking-widest ml-auto">Polygon</span>
                        </div>
                        <label className="flex flex-col gap-1">
                          <span className="text-white/40 text-[10px] uppercase tracking-widest">Sides</span>
                          <input type="number" min={3} max={32} value={polygonSides}
                            onChange={e => setPolygonSides(Math.max(3, Math.min(32, Number(e.target.value))))}
                            className="w-full bg-white/8 border border-white/15 rounded-lg px-2 py-1.5 text-white text-sm text-center focus:outline-none focus:border-amber-400/60"
                          />
                        </label>
                        {/* SVG preview */}
                        <svg viewBox="-1.2 -1.2 2.4 2.4" className="w-full h-16">
                          <polygon
                            points={Array.from({ length: polygonSides }, (_, i) => {
                              const a = (i * 2 * Math.PI) / polygonSides - Math.PI / 2;
                              return `${Math.cos(a).toFixed(3)},${Math.sin(a).toFixed(3)}`;
                            }).join(' ')}
                            fill="none" style={{ stroke: 'rgb(var(--fr-acc, 251 191 36) / 0.7)' }} strokeWidth="0.1" strokeLinejoin="round"
                          />
                        </svg>
                        <button type="button"
                          onClick={() => { setActiveShape('polygon'); setIllustrateTool('shape'); setShowShapeMenu(false); setShapeConfigMode(null); }}
                          className="w-full py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-white text-[12px] font-bold transition-colors">
                          Draw polygon
                        </button>
                      </div>
                    ) : (
                      /* Shape grid */
                      <div className="flex flex-wrap items-center gap-1 px-2 py-1.5 max-w-[224px]">
                        {([['rect', <Square size={12} key="sq" />], ['circle', <Circle size={12} key="ci" />], ['line', <Minus size={12} key="ln" />], ['arrow', <ArrowRight size={12} key="ar" />], ['curved-arrow', <Redo2 size={12} key="ca" />], ['curved-arrow-2', <Undo2 size={12} key="ca2" />], ['triangle', <Triangle size={12} key="tr" />], ['star', <Star size={12} key="st" />]] as [ShapeKind, React.ReactNode][]).map(([shape, icon]) => (
                          <button key={shape} type="button" title={shape}
                            onClick={() => { setActiveShape(shape); setShowShapeMenu(false); }}
                            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${activeShape === shape ? 'bg-amber-500 text-white' : 'text-white/60 hover:text-white hover:bg-white/15'}`}>
                            {icon}
                          </button>
                        ))}
                        <div className="w-px h-5 bg-white/15" />
                        <button type="button" title="Table" onClick={() => setShapeConfigMode('table')}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${activeShape === 'table' ? 'bg-amber-500 text-white' : 'text-white/60 hover:text-white hover:bg-white/15'}`}>
                          <Table2 size={12} />
                        </button>
                        <button type="button" title="Polygon" onClick={() => setShapeConfigMode('polygon')}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${activeShape === 'polygon' ? 'bg-amber-500 text-white' : 'text-white/60 hover:text-white hover:bg-white/15'}`}>
                          <Pentagon size={12} />
                        </button>
                        <button type="button" title="Point — click to place"
                          onClick={() => { setActiveShape('point'); setShowShapeMenu(false); }}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${activeShape === 'point' ? 'bg-amber-500 text-white' : 'text-white/60 hover:text-white hover:bg-white/15'}`}>
                          <Dot size={14} />
                        </button>
                        <button type="button" title="Grid line — click & drag direction"
                          onClick={() => setShapeConfigMode('grid-line')}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${activeShape === 'grid-line' ? 'bg-amber-500 text-white' : 'text-white/60 hover:text-white hover:bg-white/15'}`}>
                          <Ruler size={12} />
                        </button>
                      </div>
                    )}
                  </div>,
                  document.body
                );
              })()}
              {/* Precision mode */}
              <button type="button" title="Strict precision — snap to grid; click to draw, double-click to end"
                onClick={() => setPrecisionMode(v => !v)}
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${precisionMode ? 'bg-amber-500 text-white' : 'text-white/50 hover:text-white hover:bg-white/10'}`}>
                <Crosshair size={13} strokeWidth={2.5} />
              </button>
              {/* Auto-write */}
              <button type="button"
                title={autoWriteModelStatus === 'loading' ? 'Auto-write — loading model…' : autoWriteModelStatus === 'error' ? 'Auto-write — model unavailable' : 'Auto-write — draw a character, it becomes real text'}
                onClick={toggleAutoWrite}
                disabled={autoWriteModelStatus === 'loading' || autoWriteModelStatus === 'error'}
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors relative
                  ${autoWrite && autoWriteModelStatus === 'ready' ? 'bg-amber-500 text-white' : autoWriteModelStatus === 'error' ? 'text-red-400/60 cursor-not-allowed' : 'text-white/50 hover:text-white hover:bg-white/10'}`}>
                <span className="text-[11px] font-bold leading-none select-none">Aa</span>
                {autoWriteModelStatus === 'loading' && (
                  <span className="absolute inset-0 rounded-lg border-2 border-amber-400/60 animate-ping" />
                )}
              </button>
              <div className="w-px h-5 bg-white/15" />
              {/* Pen colours */}
              {PEN_COLORS.map(c => (
                <button key={c} type="button" title={c}
                  onClick={() => { setPenColor(c); if (illustrateTool === 'eraser') setIllustrateTool('pen'); }}
                  className={`w-4 h-4 rounded-full border-2 transition-all ${penColor === c && illustrateTool !== 'eraser' ? 'border-amber-400 scale-125' : 'border-white/30 hover:border-white/60'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <div className="w-px h-5 bg-white/15" />
              {/* Pen sizes */}
              {PEN_SIZES.map(s => (
                <button key={s} type="button" title={`Size ${s}`}
                  onClick={() => setPenSize(s)}
                  className={`w-6 h-6 rounded-full flex items-center justify-center transition-all ${penSize === s ? 'bg-amber-500' : 'bg-white/10 hover:bg-white/20'}`}
                >
                  <span className="rounded-full block" style={{ width: s + 2, height: s + 2, backgroundColor: penSize === s ? 'white' : 'rgba(255,255,255,0.5)' }} />
                </button>
              ))}
              <div className="w-px h-5 bg-white/15" />
              {/* Film colours */}
              {FILM_COLORS.map(fc => (
                <button key={fc.value} type="button" title={fc.label}
                  onClick={() => setFilmColor(fc.value)}
                  className={`w-5 h-5 rounded-full border-2 transition-all ${filmColor === fc.value ? 'border-amber-400 scale-110' : 'border-white/25 hover:border-white/50'}`}
                  style={{ backgroundColor: fc.value.replace(/[\d.]+\)$/, '0.85)') }}
                />
              ))}
              <div className="w-px h-5 bg-white/15" />
              {/* Clear */}
              <button type="button" title="Clear all annotations"
                onClick={() => illustrateClearRef.current?.()}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-white/50 hover:text-red-400 hover:bg-white/10 transition-colors">
                <Trash2 size={13} strokeWidth={2.5} />
              </button>
              {/* Lock */}
              <button type="button" title={illustrateLocked ? 'Unlock toolbar' : 'Lock toolbar open'}
                onClick={() => setIllustrateLocked(v => !v)}
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${illustrateLocked ? 'bg-amber-500 text-white' : 'text-white/50 hover:text-amber-400 hover:bg-white/10'}`}>
                {illustrateLocked ? <Lock size={13} strokeWidth={2.5} /> : <Unlock size={13} strokeWidth={2.5} />}
              </button>
            </div>
          </motion.div>
        ) : showVideo && videoToolbarOpen ? (
          <motion.div
            key="vid-panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'tween', duration: 0.18 }}
            className="overflow-hidden"
            onPointerEnter={clearVidTimer}
            onPointerLeave={resetVidTimer}
            onPointerDown={resetVidTimer}
          >
            <div className="px-5 pt-2 pb-3 flex items-center justify-center gap-2">
              {/* Play / Pause */}
              <button type="button" title={isVideoPaused ? 'Play' : 'Pause'}
                onClick={() => { if (isVideoPaused) { videoCtl.play(); setIsVideoPaused(false); } else { videoCtl.pause(); setIsVideoPaused(true); } }}
                className="w-8 h-8 rounded-lg bg-amber-500 hover:bg-amber-400 text-white flex items-center justify-center transition-colors">
                {isVideoPaused ? <Play size={14} strokeWidth={2.5} /> : <Pause size={14} strokeWidth={2.5} />}
              </button>
              {/* Mute */}
              <button type="button" title={isVideoMuted ? 'Unmute' : 'Mute'}
                onClick={() => { if (isVideoMuted) { videoCtl.unmute(); setIsVideoMuted(false); } else { videoCtl.mute(); setIsVideoMuted(true); } }}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors">
                {isVideoMuted ? <VolumeX size={13} strokeWidth={2.5} /> : <Volume2 size={13} strokeWidth={2.5} />}
              </button>
              {/* Volume */}
              <input type="range" min={0} max={100} value={isVideoMuted ? 0 : videoVolume}
                onChange={e => { const v = Number(e.target.value); setVideoVolume(v); if (!isVideoMuted) videoCtl.setVolume(v); }}
                className="w-20 h-1 accent-amber-400 cursor-pointer"
              />
              <div className="w-px h-5 bg-white/15" />
              {/* Speed */}
              {SPEEDS.map(s => (
                <button key={s} type="button" title={`${s}x speed`}
                  onClick={() => { videoCtl.setRate(s); setVideoSpeed(s); }}
                  className={`h-6 px-1.5 rounded-md text-[10px] font-bold transition-colors ${videoSpeed === s ? 'bg-amber-500 text-white' : 'text-white/50 hover:text-white hover:bg-white/10'}`}>
                  {s}x
                </button>
              ))}
              <div className="w-px h-5 bg-white/15" />
              {/* Lock */}
              <button type="button" title={videoToolbarLocked ? 'Unlock toolbar' : 'Lock toolbar open'}
                onClick={() => setVideoToolbarLocked(v => !v)}
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${videoToolbarLocked ? 'bg-amber-500 text-white' : 'text-white/50 hover:text-amber-400 hover:bg-white/10'}`}>
                {videoToolbarLocked ? <Lock size={13} strokeWidth={2.5} /> : <Unlock size={13} strokeWidth={2.5} />}
              </button>
            </div>
          </motion.div>
        ) : showImage && imageToolbarOpen ? (
          <motion.div
            key="img-panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'tween', duration: 0.18 }}
            className="overflow-hidden"
            onPointerEnter={clearImgTimer}
            onPointerLeave={resetImgTimer}
            onPointerDown={resetImgTimer}
          >
            <div className="px-5 pt-2 pb-3 flex items-center justify-center gap-2">
              {/* Zoom Out (magnifier low) */}
              <button
                type="button"
                title="Zoom out"
                aria-label="Zoom out"
                disabled={imageZoom <= 0.5}
                onClick={() => setImageZoom(z => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 disabled:cursor-not-allowed text-white flex items-center justify-center transition-colors"
              >
                <ZoomOut size={15} strokeWidth={2.5} />
              </button>
              {/* Zoom percentage / reset */}
              <button
                type="button"
                title="Reset zoom to 100%"
                onClick={() => setImageZoom(1)}
                className="h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-amber-300 transition-colors"
              >
                {Math.round(imageZoom * 100)}%
              </button>
              {/* Zoom In (magnifier up) */}
              <button
                type="button"
                title="Zoom in"
                aria-label="Zoom in"
                disabled={imageZoom >= 3}
                onClick={() => setImageZoom(z => Math.min(3, Number((z + 0.25).toFixed(2))))}
                className="w-8 h-8 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-35 disabled:cursor-not-allowed text-white flex items-center justify-center transition-colors"
              >
                <ZoomIn size={15} strokeWidth={2.5} />
              </button>
              <div className="w-px h-5 bg-white/15" />
              {/* Lock */}
              <button
                type="button"
                title={imageToolbarLocked ? 'Unlock toolbar' : 'Lock toolbar open'}
                onClick={() => setImageToolbarLocked(v => !v)}
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${imageToolbarLocked ? 'bg-amber-500 text-white' : 'text-white/50 hover:text-amber-400 hover:bg-white/10'}`}
              >
                {imageToolbarLocked ? (
                  <Lock size={13} strokeWidth={2.5} />
                ) : (
                  <Unlock size={13} strokeWidth={2.5} />
                )}
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="border-b border-white/15" />
      </div>
    </motion.div>
  );
  // Always render inline (never portal). Fullscreen is handled purely by the
  // `fixed inset-0 z-[100]` classes on `frame`, so the DOM node — and the live
  // <video>/<iframe> inside it — stays mounted when toggling fullscreen. Moving
  // it in/out of a body portal would remount the subtree and restart playback.
  // `display: contents` keeps the wrapper boxless so the frame's own sizing
  // (w-full/h-full or fixed inset-0 in fullscreen) is unaffected, while still
  // establishing the [data-frame-theme] scope + CSS variables for every
  // descendant utility the theme stylesheet remaps.
  return (
    <div data-frame-theme={themeId} style={{ display: 'contents', ...frameThemeVars(activeTheme) }}>
      <style dangerouslySetInnerHTML={{ __html: FRAME_THEME_CSS }} />
      {frame}
    </div>
  );
};

// ─── Objective entry (parsed from Objective_Contents) ────────────────────────

type ObjectiveEntry = {
  id: string;        // unique key: `${lessonId}-${index}`
  index: number;
  label: string;     // Objective_Contents.objectives[].title
  content: ObjectiveContent; // images / videos / embeds / notes / questions
};

export type PresentationDeckSlide = {
  id: string;
  label: string;
  content?: PresentationContent;
  body?: React.ReactNode;
};

export const PresentationDeck: React.FC<{
  title: string;
  eyebrow?: string;
  slides: PresentationDeckSlide[];
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  onExitPreview?: () => void;
}> = ({
  title,
  eyebrow = 'Presentation',
  slides,
  loading = false,
  emptyTitle = 'No slides found',
  emptyDescription = 'Add content to begin presenting.',
  onExitPreview,
}) => {
  const [frameIndex, setFrameIndex] = useState(0);
  const [navDirection, setNavDirection] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    setFrameIndex(current => Math.min(current, slides.length));
  }, [slides.length]);

  const totalFrames = slides.length + 1;
  const selectedSlide = frameIndex > 0 ? (slides[frameIndex - 1] ?? null) : null;
  const navTo = (next: number) => {
    setNavDirection(next > frameIndex ? 1 : -1);
    setFrameIndex(next);
  };
  const graphObjectives = slides.map(slide => ({ id: slide.id, label: slide.label }));

  return (
    <div className="w-full h-full flex flex-col">
      <div className="flex-1 min-h-0">
        <Frame
          eyebrow={loading ? '' : (selectedSlide ? title : eyebrow)}
          title={loading ? 'Loading…' : selectedSlide ? '' : title}
          childTitle={selectedSlide?.label}
          onClose={selectedSlide ? () => navTo(0) : undefined}
          fullscreen={fullscreen}
          onFullscreenChange={setFullscreen}
          onPrev={() => navTo(Math.max(0, frameIndex - 1))}
          onNext={() => navTo(Math.min(totalFrames - 1, frameIndex + 1))}
          hasPrev={frameIndex > 0}
          hasNext={frameIndex < totalFrames - 1}
          direction={navDirection}
          frameKey={frameIndex}
          content={selectedSlide?.content ?? EMPTY_CONTENT}
          onExitPreview={onExitPreview}
        >
          {selectedSlide ? (
            selectedSlide.body ?? (
              <div
                className="absolute inset-0"
                data-snap-hide="true"
                style={{
                  backgroundImage: 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
                  backgroundSize: '28px 28px',
                }}
              />
            )
          ) : loading ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="flex flex-col items-center gap-3">
                <div className="w-8 h-8 rounded-full border-2 border-amber-400/40 border-t-amber-400 animate-spin" />
                <p className="text-white/40 text-sm font-medium">Loading presentation…</p>
              </div>
            </div>
          ) : slides.length === 0 ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-center max-w-xs">
                <p className="text-white/30 text-4xl mb-3">◎</p>
                <p className="text-white/50 text-sm font-medium">{emptyTitle}</p>
                <p className="text-white/25 text-xs mt-1">{emptyDescription}</p>
              </div>
            </div>
          ) : (
            <NodeGraph
              rootLabel={title}
              objectives={graphObjectives}
              onNodeClick={(node) => {
                if (node.id === 'root') return;
                const index = slides.findIndex(slide => slide.id === node.id);
                if (index >= 0) navTo(index + 1);
              }}
            />
          )}
        </Frame>
      </div>
    </div>
  );
};

export const PresentationFramePage: React.FC<{ onExitPreview?: () => void }> = ({ onExitPreview }) => {
  const { unitId, chapterId } = useParams<{ subjectId: string; unitId: string; chapterId: string }>();
  const [searchParams] = useSearchParams();
  const partId = searchParams.get('part'); // Aura_Lessons.id selected on the topic list

  // ── Data state ────────────────────────────────────────────────────────────
  const [unitTitle, setUnitTitle] = useState<string>('');
  const [chapterTitle, setChapterTitle] = useState<string>('');    // Aura_Chapters.title (gold eyebrow)
  const [partTitle, setPartTitle] = useState<string>('');          // Aura_Chapters.title (topic root)
  const [objectives, setObjectives] = useState<ObjectiveEntry[]>([]); // from Objective_Contents
  const [loading, setLoading] = useState(true);

  // ── Data fetch ────────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!chapterId) { setLoading(false); return; }

      // Fetch unit title (kept) and chapter title for the gold eyebrow.
      if (unitId) {
        const { data: unit } = await supabase
          .from('Aura_Units')
          .select('title')
          .eq('id', unitId)
          .maybeSingle();
        if (!cancelled && unit?.title) setUnitTitle(unit.title);
      }
      const { data: chapter } = await supabase
        .from('Aura_Chapters')
        .select('title')
        .eq('id', chapterId)
        .maybeSingle();
      if (!cancelled && chapter?.title) setChapterTitle(chapter.title);

      // Everything for the presentation comes strictly from Aura_Lessons.
      // The topic list passes the selected part's lesson id via ?part=<id>.
      // For now: verify the selected part actually has an id before fetching.
      if (!partId) {
        console.warn('[PresentationFrame] No part id in URL (?part=) — cannot resolve the selected part.');
        if (!cancelled) setLoading(false);
        return;
      }

      // Read the lesson directly with the anon client — same approach as the
      // quiz / resource / practice previews. This works for logged-in teachers
      // and anonymous share-link visitors alike because Aura_Lessons exposes a
      // public-preview SELECT policy for the anon role (see migration
      // 20260928_aura_lessons_public_preview.sql).
      const { data: part, error: partError } = await supabase
        .from('Aura_Lessons')
        .select('id, part_title')
        .eq('id', partId)
        .maybeSingle();

      if (cancelled) return;

      if (partError) {
        console.warn('[PresentationFrame] Failed to load lesson:', partError);
      }

      if (!part?.id) {
        console.warn('[PresentationFrame] Selected part has no id / was not found:', partId);
        setLoading(false);
        return;
      }

      // Use the selected part's own title as the topic root node.
      if (part.part_title) setPartTitle(part.part_title);

      // Treat this single selected part as the working set.
      // Segments (Aura_Segments) replace the old Objective_Contents column.
      const segs = await fetchSegments(part.id);
      if (cancelled) return;
      const lessons = [{ id: part.id, Objective_Contents: toLegacyContents(segs) }];

      // Collect unique objectives across all lessons, keyed by index
      const seen = new Map<number, ObjectiveEntry>();
      for (const lesson of lessons ?? []) {
        const oc = lesson.Objective_Contents;
        const objList: any[] = Array.isArray(oc?.objectives) ? oc.objectives : [];
        for (const obj of objList) {
          const idx: number = obj.index ?? 0;
          if (!seen.has(idx)) {
            // Content lives under obj.contents (editor shape); fall back to obj itself.
            seen.set(idx, {
              id: `${lesson.id}-${idx}`,
              index: idx,
              label: obj.title ?? `Segment ${idx}`,
              content: parseObjectiveContent(obj.contents ?? obj),
            });
          }
        }
      }

      // Sort by index so objectives appear in order
      const sorted = [...seen.values()].sort((a, b) => a.index - b.index);
      if (!cancelled) {
        setObjectives(sorted);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [chapterId, unitId, partId]);

  return (
    <div className="w-full h-[calc(100vh-5rem)] px-4 md:px-6 py-4 flex flex-col">
      <PresentationDeck
        title={partTitle || 'Untitled'}
        eyebrow={chapterTitle}
        slides={objectives.map(objective => ({
          id: objective.id,
          label: objective.label,
          content: objective.content,
        }))}
        loading={loading}
        emptyTitle="No segments found"
        emptyDescription="Segments are edited in Engine → Outline."
        onExitPreview={onExitPreview}
      />
    </div>
  );
};
