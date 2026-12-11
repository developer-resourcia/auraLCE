/**
 * Concept Mapping Cartridge — PDF Template
 *
 * Mirrors the on-screen ConceptMappingCartridge "read" view as closely as a
 * static PDF allows: topic headings, explanation bullets, the "Concepts :" pill
 * row, "Examples :" (sentence + A/B/C breakdown + slot cards) and "Practice :"
 * (guided practice rendered statically). Exercise / assignment / assessment
 * reuse the shared StepWise renderers so both cartridges look identical there.
 *
 *   renderConceptMappingContent(ctx, content)  — used by chapterPdfExport.ts
 */

import {
  Ctx, M, CW, C,
  txt, gap, hrule, secHead, check, clean,
  normText, normKeyWords, renderExerciseBlock,
} from './stepwisePdfExport';

// ─── Slot palette (mirrors SLOT_PALETTES in ConceptMappingCartridge.tsx) ──────
type Pal = { bg: [number, number, number]; text: [number, number, number]; border: [number, number, number] };

const SLOT_PAL: Pal[] = [
  { bg: [224, 231, 255], text: [55, 48, 163],  border: [165, 180, 252] }, // indigo
  { bg: [237, 233, 254], text: [91, 33, 182],  border: [196, 181, 253] }, // violet
  { bg: [254, 243, 199], text: [146, 64, 14],  border: [252, 211, 77]  }, // amber
  { bg: [209, 250, 229], text: [6, 95, 70],    border: [110, 231, 183] }, // emerald
  { bg: [255, 228, 230], text: [159, 18, 57],  border: [253, 164, 175] }, // rose
  { bg: [224, 242, 254], text: [7, 89, 133],   border: [125, 211, 252] }, // sky
];
const slotPal = (i: number) => SLOT_PAL[((i % SLOT_PAL.length) + SLOT_PAL.length) % SLOT_PAL.length];

const BLUE:   [number, number, number] = [37, 99, 235];
const VIOLET: [number, number, number] = [124, 58, 237];
const ROSE:   [number, number, number] = [225, 29, 72];

// ─── Concept-mapping types (subset used for rendering) ────────────────────────
interface PillItem { name: string; explanation: string }
interface SlotValue { value: string; description?: string; explanation?: string; emphasis?: string }
interface MappedExample {
  sentence: string;
  syntax_rule?: string;
  explanation?: string;
  mapping: Record<string, SlotValue>;
}
interface PatternSlots { slots: string[]; pillItems?: PillItem[]; summary?: string }
interface SyntaxRule { pattern_slots: PatternSlots; mapped_examples: MappedExample[] }
interface GPStep {
  step_number: number;
  title: string;
  explanation: string;
  result?: { highlighted_sentence?: string; comment?: string };
}
interface GPData { question?: string; sentence?: string; comment?: string; steps?: GPStep[]; final_answer?: string }
interface ConceptMap { pills: (string | PillItem)[]; summary?: string; examples?: MappedExample[] }
interface SyntaxBullet {
  title?: string;
  explanation?: string;
  explanation_bullets?: string[];
  rule?: SyntaxRule;
  guided_practice?: GPData;
}
interface SyntaxStep {
  topic_heading?: string;
  explanation_points?: string[];
  explanation_bullets?: string[];
  concept_map?: ConceptMap;
  rule?: SyntaxRule;
  guided_practice?: GPData;
  bullet_points?: SyntaxBullet[];
}

// ─── Text cleaners ────────────────────────────────────────────────────────────
/** Strip {highlight} and {{highlight}} braces, keeping inner text. */
function stripBraces(s: unknown): string {
  if (!s || typeof s !== 'string') return '';
  return s.replace(/\{\{([^}]*)\}\}/g, '$1').replace(/\{([^}]*)\}/g, '$1').replace(/\s{2,}/g, ' ').trim();
}

// ─── Pill row ─────────────────────────────────────────────────────────────────
interface PillDef { label: string; pal: Pal }

/** Draw a horizontal, wrapping row of rounded pills, optionally joined by "+". */
function renderPills(ctx: Ctx, items: PillDef[], joinPlus = true) {
  const clean = items.filter(it => it.label && it.label.trim());
  if (clean.length === 0) return;
  const h = 7.5, padX = 3.4, size = 9.5, plusW = 4;
  gap(ctx, 1);
  check(ctx, h + 3);
  let x = M;
  clean.forEach((it, i) => {
    ctx.doc.setFontSize(size);
    ctx.doc.setFont('helvetica', 'bold');
    const tw = ctx.doc.getTextWidth(it.label);
    // Too wide for a pill → render as a bold coloured line instead.
    if (tw + padX * 2 > CW) {
      if (x > M) { ctx.y += h + 3; x = M; }
      txt(ctx, it.label, { size: 10, bold: true, color: it.pal.text, indent: 2 });
      return;
    }
    const w = tw + padX * 2;
    if (x + w > M + CW) { ctx.y += h + 3; x = M; check(ctx, h + 3); }
    ctx.doc.setFillColor(...it.pal.bg);
    ctx.doc.roundedRect(x, ctx.y, w, h, h / 2, h / 2, 'F');
    ctx.doc.setDrawColor(...it.pal.border);
    ctx.doc.setLineWidth(0.5);
    ctx.doc.roundedRect(x, ctx.y, w, h, h / 2, h / 2, 'S');
    ctx.doc.setTextColor(...it.pal.text);
    ctx.doc.setFontSize(size);
    ctx.doc.setFont('helvetica', 'bold');
    ctx.doc.text(it.label, x + w / 2, ctx.y + h / 2, { align: 'center', baseline: 'middle' });
    x += w;
    if (joinPlus && i < clean.length - 1) {
      if (x + plusW + 2 > M + CW) { ctx.y += h + 3; x = M; }
      ctx.doc.setTextColor(148, 163, 184);
      ctx.doc.setFontSize(12);
      ctx.doc.setFont('helvetica', 'bold');
      ctx.doc.text('+', x + 1.5, ctx.y + h / 2, { baseline: 'middle' });
      x += plusW + 2;
    } else {
      x += 2.5;
    }
  });
  ctx.y += h + 3;
}

// ─── Mini section label ("CONCEPTS :", "EXAMPLES :", "PRACTICE :") ────────────
function miniLabel(ctx: Ctx, label: string, col: [number, number, number]) {
  gap(ctx, 3);
  check(ctx, 8);
  txt(ctx, label.toUpperCase(), { size: 9, bold: true, color: col });
}

// ─── Mapped example ───────────────────────────────────────────────────────────
function renderMappedExample(ctx: Ctx, ex: MappedExample, slots: string[]) {
  check(ctx, 14);
  // Sentence — blue, bold, centred
  txt(ctx, stripBraces(ex.sentence), { size: 12.5, bold: true, color: BLUE, align: 'center' });
  gap(ctx, 1);

  // A / B / C breakdown
  const letter = ['A', 'B', 'C'];
  let li = 0;
  if (ex.explanation) { txt(ctx, `${letter[li++]}.  ${stripBraces(ex.explanation)}`, { size: 9.5, color: C.slate7, indent: 2 }); }
  if (ex.syntax_rule) { txt(ctx, `${letter[li++]}.  ${stripBraces(ex.syntax_rule)}`, { size: 9.5, color: C.slate7, indent: 2 }); }
  if (slots.length > 0 && (ex.explanation || ex.syntax_rule)) {
    txt(ctx, `${letter[li++]}.  Now let's break down each part of this sentence and see exactly how it works.`, { size: 9.5, color: C.slate7, indent: 2 });
  }

  // "Let's Know the Parts" — value pills, then per-slot detail cards
  const visible = slots.filter(s => ex.mapping?.[s]?.value);
  if (visible.length > 0) {
    gap(ctx, 1);
    renderPills(ctx, visible.map(s => ({ label: ex.mapping[s].value, pal: slotPal(slots.indexOf(s)) })), true);
    visible.forEach(s => {
      const pal = slotPal(slots.indexOf(s));
      const sv = ex.mapping[s];
      check(ctx, 8);
      // Slot value heading (coloured) with its slot name
      txt(ctx, `${sv.value}  ·  ${s}`, { size: 9, bold: true, color: pal.text, indent: 3 });
      if (sv.description) txt(ctx, `• ${stripBraces(sv.description)}`, { size: 9, color: C.slate7, indent: 7 });
      if (sv.explanation) txt(ctx, `• ${stripBraces(sv.explanation)}`, { size: 9, color: C.slate7, indent: 7 });
      if (sv.emphasis)    txt(ctx, `• ${stripBraces(sv.emphasis)}`,    { size: 9, color: [220, 38, 38], indent: 7 });
    });
  }
  gap(ctx, 3);
}

// ─── Guided practice (rendered statically) ────────────────────────────────────
function renderGuidedPractice(ctx: Ctx, gp: GPData) {
  if (gp.sentence) {
    txt(ctx, stripBraces(gp.sentence), { size: 12, bold: true, color: BLUE, align: 'center' });
    gap(ctx, 1);
  }
  if (gp.question) txt(ctx, `1.  ${stripBraces(gp.question)}`, { size: 9.5, color: C.slate9, indent: 2 });
  if (gp.comment)  txt(ctx, `2.  ${stripBraces(gp.comment)}`,  { size: 9.5, color: C.slate9, indent: 2 });

  (gp.steps ?? []).forEach((step) => {
    check(ctx, 12);
    txt(ctx, `Step ${step.step_number}: ${stripBraces(step.title)}`, { size: 9.5, bold: true, color: [79, 70, 229], indent: 2 });
    if (step.explanation) txt(ctx, stripBraces(step.explanation), { size: 9.5, color: C.emerald, indent: 4 });
    if (step.result?.highlighted_sentence) txt(ctx, stripBraces(step.result.highlighted_sentence), { size: 9.5, indent: 4, color: C.slate9 });
    if (step.result?.comment) txt(ctx, `✓ ${stripBraces(step.result.comment)}`, { size: 9, color: C.emerald, indent: 4 });
    gap(ctx, 1.5);
  });

  if (gp.final_answer) {
    check(ctx, 10);
    ctx.doc.setFillColor(...C.emerald);
    ctx.doc.roundedRect(M, ctx.y, CW, 8.5, 2, 2, 'F');
    ctx.doc.setFontSize(9.5);
    ctx.doc.setFont('helvetica', 'bold');
    ctx.doc.setTextColor(...C.white);
    ctx.doc.text(`Final Answer: ${stripBraces(gp.final_answer)}`, M + 4, ctx.y + 5.8);
    ctx.y += 10;
  }
  gap(ctx, 2);
}

// ─── Single bullet / rule card ────────────────────────────────────────────────
function renderBullet(ctx: Ctx, bullet: SyntaxBullet, idx: number) {
  const slots = bullet.rule?.pattern_slots?.slots ?? [];
  const pillItems = bullet.rule?.pattern_slots?.pillItems;
  const summary = bullet.rule?.pattern_slots?.summary;
  const examples = bullet.rule?.mapped_examples ?? [];

  // Title (numbered) with dashed underline
  if (bullet.title) {
    gap(ctx, 4);
    check(ctx, 12);
    ctx.doc.setFillColor(30, 41, 59);
    ctx.doc.circle(M + 3, ctx.y + 2.6, 3, 'F');
    ctx.doc.setFontSize(8);
    ctx.doc.setFont('helvetica', 'bold');
    ctx.doc.setTextColor(...C.white);
    ctx.doc.text(String(idx + 1), M + 3, ctx.y + 2.7, { align: 'center', baseline: 'middle' });
    ctx.doc.setFontSize(11.5);
    ctx.doc.setTextColor(...C.slate9);
    const tl = ctx.doc.splitTextToSize(stripBraces(bullet.title), CW - 10);
    ctx.doc.text(tl, M + 8, ctx.y + 3.4);
    ctx.y += 4 + (tl.length - 1) * 5;
    hrule(ctx, [252, 211, 77], 0.5);
  }

  if (bullet.explanation) {
    txt(ctx, stripBraces(bullet.explanation), { size: 10, color: C.slate7 });
    gap(ctx, 1);
  }
  (bullet.explanation_bullets ?? []).forEach(pt => {
    txt(ctx, `• ${stripBraces(pt)}`, { size: 10, color: C.slate7, indent: 4 });
  });

  // Concepts — pill row
  if (slots.length > 0 || (pillItems && pillItems.length > 0)) {
    miniLabel(ctx, 'Concepts :', BLUE);
    if (summary) txt(ctx, stripBraces(summary), { size: 9.5, color: C.slate7, indent: 2 });
    if (pillItems && pillItems.length > 0) {
      renderPills(ctx, pillItems.map((p, i) => ({ label: p.name, pal: slotPal(i) })), false);
      pillItems.forEach((p, i) => {
        const pal = slotPal(i);
        txt(ctx, `${p.name}`, { size: 9, bold: true, color: pal.text, indent: 3 });
        if (p.explanation) txt(ctx, stripBraces(p.explanation), { size: 9, color: C.slate7, indent: 7 });
      });
    } else {
      renderPills(ctx, slots.map((s, i) => ({ label: s, pal: slotPal(i) })), true);
    }
  }

  // Examples
  if (examples.length > 0) {
    miniLabel(ctx, 'Examples :', VIOLET);
    examples.forEach(ex => renderMappedExample(ctx, ex, slots));
  }

  // Practice
  if (bullet.guided_practice && (bullet.guided_practice.steps?.length || bullet.guided_practice.sentence)) {
    miniLabel(ctx, 'Practice :', ROSE);
    renderGuidedPractice(ctx, bullet.guided_practice);
  }
}

// ─── Normalize a step into bullets (mirrors SyntaxReadView) ────────────────────
function stepToBullets(s: SyntaxStep): SyntaxBullet[] {
  const normalisedRule: SyntaxRule | undefined = s.rule ?? (s.concept_map ? (() => {
    const rawPills = s.concept_map!.pills ?? [];
    const pillItems: PillItem[] = rawPills.every(p => typeof p === 'object') ? (rawPills as PillItem[]) : [];
    const slots: string[] = pillItems.length > 0 ? pillItems.map(p => p.name) : (rawPills as string[]);
    return {
      pattern_slots: { slots, pillItems: pillItems.length > 0 ? pillItems : undefined, summary: s.concept_map!.summary },
      mapped_examples: s.concept_map!.examples ?? [],
    };
  })() : undefined);

  if (Array.isArray(s.bullet_points) && s.bullet_points.length > 0) return s.bullet_points;
  return [{
    title: s.topic_heading,
    explanation: undefined,
    explanation_bullets: Array.isArray(s.explanation_points) ? s.explanation_points
                       : Array.isArray(s.explanation_bullets) ? s.explanation_bullets : [],
    rule: normalisedRule,
    guided_practice: s.guided_practice,
  }];
}

// ─── Main renderer ────────────────────────────────────────────────────────────
export function renderConceptMappingContent(ctx: Ctx, content: Record<string, any>) {
  // Overview
  const overview = normText(content.overview);
  if (overview.length) {
    secHead(ctx, 'Overview', C.indigo);
    overview.forEach(p => { txt(ctx, clean(p), { size: 10 }); gap(ctx, 1); });
  }

  // Objectives
  const objectives = normText(content.objectives);
  if (objectives.length) {
    secHead(ctx, "What You'll Learn", C.violet);
    objectives.forEach(o => txt(ctx, `• ${clean(o)}`, { size: 10, indent: 3 }));
  }

  // Key Words
  const kws = normKeyWords(content.key_words);
  if (kws.length) {
    secHead(ctx, 'Key Words', C.amber);
    kws.forEach(kw => {
      check(ctx, 9);
      txt(ctx, kw.word, { size: 10, bold: true, color: C.amber });
      txt(ctx, kw.definition, { size: 9.5, indent: 5, color: C.slate7 });
      gap(ctx, 1.5);
    });
  }

  // Introduction
  const intro = normText(content.introduction);
  if (intro.length) {
    secHead(ctx, 'Introduction', C.emerald);
    intro.forEach(p => { txt(ctx, clean(p), { size: 10 }); gap(ctx, 1.5); });
  }

  // Step by Step Understanding
  const steps: SyntaxStep[] = Array.isArray(content.step_by_step_understanding) ? content.step_by_step_understanding : [];
  if (steps.length) {
    secHead(ctx, 'Step by Step Understanding', C.rose);
    // Number bullets continuously across the whole section so each numbered
    // circle is unique (a step can expand into multiple bullets).
    let bulletIdx = 0;
    steps.forEach(s => {
      const bullets = stepToBullets(s);
      bullets.forEach(b => renderBullet(ctx, b, bulletIdx++));
    });
  }

  // Exercise / Assignment (shared with StepWise)
  if (content.exercise && typeof content.exercise === 'object' && !Array.isArray(content.exercise)) {
    renderExerciseBlock(ctx, content.exercise, 'Exercise', C.violet);
  }
  if (content.assignment && typeof content.assignment === 'object' && !Array.isArray(content.assignment)) {
    renderExerciseBlock(ctx, content.assignment, 'Assignment', C.emerald);
  }

  // Assessment checklist
  const assessment: any[] = Array.isArray(content.assessment) ? content.assessment : [];
  if (assessment.length) {
    secHead(ctx, 'Assessment Checklist', C.rose);
    assessment.forEach((item: any) => {
      check(ctx, 8);
      ctx.doc.setDrawColor(...C.rose);
      ctx.doc.setLineWidth(0.4);
      ctx.doc.roundedRect(M + 2, ctx.y - 3.5, 4, 4, 0.8, 0.8, 'S');
      txt(ctx, clean(typeof item === 'string' ? item : item.text ?? ''), { size: 10, indent: 9 });
      gap(ctx, 1.5);
    });
  }
}
