import jsPDF from 'jspdf';
import { detectCartridge } from '../app/components/cartridges/cartridgeRegistry';
import { renderStepwiseContent, renderLegacyContent, collectStepwiseExamples, curly } from './stepwisePdfExport';
import { renderConceptMappingContent } from './conceptMappingPdfExport';
import type { StepwiseAssets } from './stepwiseEquationAssets';

// ─── Layout constants ─────────────────────────────────────────────────────────
const MARGIN = 18;
const PAGE_W = 210;
const PAGE_H = 297;
const CONTENT_W = PAGE_W - MARGIN * 2;
const BOTTOM_SAFE = PAGE_H - 22;

// ─── Renderer state ───────────────────────────────────────────────────────────
interface Ctx {
  doc: jsPDF;
  y: number;
  pageNum: number;
  chapterTitle?: string;
  assets?: StepwiseAssets;
}

function newPage(ctx: Ctx) {
  ctx.doc.addPage();
  ctx.pageNum++;
  ctx.y = MARGIN + 6;
  // page number footer
  ctx.doc.setFontSize(8);
  ctx.doc.setTextColor(160, 160, 160);
  ctx.doc.text(String(ctx.pageNum), PAGE_W / 2, PAGE_H - 8, { align: 'center' });
}

function checkY(ctx: Ctx, needed: number) {
  if (ctx.y + needed > BOTTOM_SAFE) newPage(ctx);
}

// Enforced type scale — mirrors stepwisePdfExport.ts.
const SECTION_HEAD = 13;   // section headers
const BODY = 11;           // running content
const LEADING = 0.529;     // 1.5 line spacing (baseline = 1.5 × font size)

function text(
  ctx: Ctx,
  content: string,
  opts: { size?: number; bold?: boolean; color?: [number, number, number]; indent?: number; lineH?: number; justify?: boolean; after?: number } = {},
) {
  const { size = BODY, bold = false, color = [30, 30, 30], indent = 0, lineH, justify = true, after = 2.4 } = opts;
  ctx.doc.setFontSize(size);
  ctx.doc.setFont('helvetica', bold ? 'bold' : 'normal');
  ctx.doc.setTextColor(...color);
  const maxW = CONTENT_W - indent;
  const lines = ctx.doc.splitTextToSize(curly(content), maxW) as string[];
  const lh = lineH ?? size * LEADING;
  checkY(ctx, lines.length * lh + 2);
  if (justify) {
    const left = MARGIN + indent;
    lines.forEach((line, i) => {
      const isLast = i === lines.length - 1;
      const words = line.split(' ').filter(Boolean);
      if (!isLast && words.length > 1) {
        const wordsW = words.reduce((a, wd) => a + ctx.doc.getTextWidth(wd), 0);
        const extra = (maxW - wordsW) / (words.length - 1);
        let x = left;
        words.forEach(wd => { ctx.doc.text(wd, x, ctx.y); x += ctx.doc.getTextWidth(wd) + extra; });
      } else {
        ctx.doc.text(line, left, ctx.y);
      }
      ctx.y += lh;
    });
    ctx.y += after;
    return;
  }
  ctx.doc.text(lines, MARGIN + indent, ctx.y);
  ctx.y += lines.length * lh + after;
}

function gap(ctx: Ctx, h = 4) {
  ctx.y += h;
}

function divider(ctx: Ctx) {
  checkY(ctx, 6);
  ctx.doc.setDrawColor(210, 210, 210);
  ctx.doc.setLineWidth(0.3);
  ctx.doc.line(MARGIN, ctx.y, PAGE_W - MARGIN, ctx.y);
  ctx.y += 5;
}

function sectionHeading(ctx: Ctx, label: string) {
  // Clean, accent-free header: bold uppercase ink over a thin hairline rule.
  gap(ctx, 5);
  checkY(ctx, SECTION_HEAD * 0.35 + 5);
  ctx.doc.setFontSize(SECTION_HEAD);
  ctx.doc.setFont('helvetica', 'bold');
  ctx.doc.setTextColor(15, 23, 42);
  ctx.doc.text(label.toUpperCase(), MARGIN, ctx.y + SECTION_HEAD * 0.35, { charSpace: 0.5 });
  ctx.y += SECTION_HEAD * 0.35 + 1.6;
  ctx.doc.setDrawColor(203, 213, 225);
  ctx.doc.setLineWidth(0.4);
  ctx.doc.line(MARGIN, ctx.y, PAGE_W - MARGIN, ctx.y);
  ctx.y += 3;
  gap(ctx, 7.5);
}

// ─── Chapter-level section renderer ──────────────────────────────────────────

function renderChapterHeader(ctx: Ctx, title: string, unitTitle: string, index: number) {
  // Each chapter opens on its own page (standard book layout).
  ctx.doc.addPage();
  ctx.pageNum++;

  // Reduced upper margin — the opener page must force-fit the chapter title,
  // objectives, key words and introduction, so the title starts high.
  ctx.y = MARGIN - 4;

  // Eyebrow — "CHAPTER N", letter-spaced and muted.
  ctx.doc.setFont('helvetica', 'bold');
  ctx.doc.setFontSize(9);
  ctx.doc.setTextColor(150, 150, 160);
  ctx.doc.text(`CHAPTER ${index + 1}`, MARGIN, ctx.y, { charSpace: 1.5 });
  ctx.y += 8;

  // Title — large serif, book style, no container.
  ctx.doc.setFont('times', 'bold');
  ctx.doc.setFontSize(24);
  ctx.doc.setTextColor(20, 20, 30);
  const titleLines = ctx.doc.splitTextToSize(title, CONTENT_W);
  titleLines.forEach((line: string, i: number) => {
    ctx.doc.text(line, MARGIN, ctx.y + i * 10);
  });
  ctx.y += (titleLines.length - 1) * 10 + 6;

  // Unit / section attribution in italic serif.
  if (unitTitle) {
    ctx.doc.setFont('times', 'italic');
    ctx.doc.setFontSize(11);
    ctx.doc.setTextColor(110, 110, 125);
    ctx.doc.text(unitTitle, MARGIN, ctx.y);
    ctx.y += 5;
  }

  // Thin rule under the opener.
  ctx.y += 2.5;
  ctx.doc.setDrawColor(30, 30, 40);
  ctx.doc.setLineWidth(0.6);
  ctx.doc.line(MARGIN, ctx.y, MARGIN + CONTENT_W, ctx.y);
  ctx.y += 6;
}

// ─── Public API ───────────────────────────────────────────────────────────────

export interface ChapterResourcePart {
  title: string;
  content: Record<string, any> | null;
}

export interface ChapterExportData {
  id: string;
  title: string;
  unitTitle: string;
  // Rendered resource "parts" (cartridge JSON) for this chapter, in order.
  parts: ChapterResourcePart[];
}

// Render a single resource part's cartridge content through the matching renderer.
function renderPart(ctx: Ctx, content: Record<string, any>, chapterTitle: string) {
  const cartridge = detectCartridge(content);
  if (cartridge?.id === 'stepwise') {
    ctx.chapterTitle = chapterTitle;
    renderStepwiseContent(ctx, content);
  } else if (cartridge?.id === 'concept-mapping') {
    ctx.chapterTitle = chapterTitle;
    renderConceptMappingContent(ctx, content);
  } else {
    // Legacy uses the StepWise renderer's rules (bullets-only step-by-step).
    ctx.chapterTitle = chapterTitle;
    renderLegacyContent(ctx, content);
  }
}

// Pre-render the equation/image assets every StepWise example references, so the
// PDF draws real math and images (not placeholders) while staying vector text
// everywhere else.
async function prepareAllAssets(chapters: ChapterExportData[]): Promise<StepwiseAssets | undefined> {
  const examples: any[] = [];
  for (const ch of chapters) {
    for (const part of ch.parts ?? []) {
      const content = part.content;
      if (!content) continue;
      const cart = detectCartridge(content);
      if (cart?.id === 'stepwise') {
        for (const ex of collectStepwiseExamples(content)) examples.push(ex);
      } else if (cart?.id !== 'concept-mapping') {
        // Legacy: preload each step/topic's attached image so it can be drawn.
        // prepareStepwiseAssets collects image URLs from step values (a bare
        // string value is treated as an image URL), so wrap each URL that way.
        for (const step of (content.step_by_step_understanding ?? [])) {
          const url = typeof step?.imageUrl === 'string' ? step.imageUrl.trim() : '';
          if (url) examples.push({ steps: [{ value: url }] });
        }
      }
    }
  }
  if (examples.length === 0) return undefined;

  try {
    const { prepareStepwiseAssets } = await import('./stepwiseEquationAssets');
    return await prepareStepwiseAssets(examples);
  } catch (err) {
    console.error('[PDF] asset prep unavailable; equations/images will fall back to text', err);
    return undefined;
  }
}

export async function buildChapterPdf(
  chapters: ChapterExportData[],
  subjectName: string,
): Promise<jsPDF> {
  const assets = await prepareAllAssets(chapters);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const ctx: Ctx = { doc, y: MARGIN, pageNum: 1, assets };

  // Cover page
  doc.setFillColor(50, 60, 140);
  doc.rect(0, 0, PAGE_W, 60, 'F');
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text(subjectName || 'Chapter Export', MARGIN, 36);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text(`${chapters.length} chapter${chapters.length !== 1 ? 's' : ''}`, MARGIN, 48);
  ctx.y = 72;

  // TOC
  text(ctx, 'Contents', { size: SECTION_HEAD, bold: true, color: [30, 30, 80] });
  gap(ctx, 2);
  chapters.forEach((ch, i) => {
    text(ctx, `${i + 1}. ${ch.title}`, { size: BODY, indent: 3, color: [60, 60, 100] });
    if (ch.unitTitle) text(ctx, ch.unitTitle, { size: BODY, indent: 9, color: [130, 130, 130] });
  });

  // Chapters
  chapters.forEach((ch, i) => {
    renderChapterHeader(ctx, ch.title, ch.unitTitle, i);

    const parts = (ch.parts ?? []).filter(p => p.content && Object.keys(p.content).length > 0);
    if (parts.length === 0) {
      text(ctx, 'No content available for this chapter.', { size: 10, color: [150, 150, 150] });
      return;
    }

    parts.forEach((part, pi) => {
      // Label each part when a chapter has more than one resource part.
      if (parts.length > 1) {
        sectionHeading(ctx, part.title?.trim() || `Part ${pi + 1}`);
      }
      renderPart(ctx, part.content as Record<string, any>, ch.title);
      if (pi < parts.length - 1) gap(ctx, 4);
    });

    divider(ctx);
  });

  // Page numbers on cover
  doc.setPage(1);
  doc.setFontSize(8);
  doc.setTextColor(160, 160, 160);
  doc.text('1', PAGE_W / 2, PAGE_H - 8, { align: 'center' });

  return doc;
}
