import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ReadGateButton, gateMsFor } from './ReadGateButton';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  X, CheckCircle2, Circle, Lock, Sparkles, BookOpen,
  PuzzleIcon, ClipboardList, GraduationCap, ListChecks, RotateCcw,
  ArrowRight, Check, Trophy, ChevronLeft, Info, BookOpenCheck,
  XCircle, AlertTriangle, Zap, ImageIcon, Upload, Loader2,
} from 'lucide-react';
import type { CartridgeProps } from './cartridgeRegistry';
import { uploadToR2 } from '../../../utils/r2Upload';
import { newLegacyQuestion, spliceResourceOptions, toDraftResource } from '../../../utils/resourceSchema';
import { resourceForCartridge } from '../../../utils/resourceMcqSchema';
import { checkpointQuestions } from '../../../utils/resourceCheckpointSchema';
import katex from 'katex';
// renderQuestionText replaced by applyTextFormat below

// ── Inline LaTeX support ──────────────────────────────────────────────────────
// Display: $$…$$ or \[…\]   Inline: \(…\) or $…$  (currency-safe $ rule).
const STEP_MATH_RE =
  /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?!\s)((?:\\\$|[^$])+?)(?<!\s)\$(?!\d)/g;

function renderStepMath(tex: string, displayMode: boolean, key: React.Key): React.ReactNode {
  try {
    const html = katex.renderToString(tex, { displayMode, throwOnError: true, output: 'html' });
    return (
      <span key={key} className={displayMode ? 'block my-2 text-center overflow-x-auto' : 'inline'}
        dangerouslySetInnerHTML={{ __html: html }} />
    );
  } catch {
    return <React.Fragment key={key}>{displayMode ? `$$${tex}$$` : `$${tex}$`}</React.Fragment>;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared types
// ─────────────────────────────────────────────────────────────────────────────

interface KW { word: string; definition: string }
interface TF { question: string; answer: string }
interface MC { question: string; options: Record<string, string>; answer: string; imageUrl?: string }
interface FIB { word_bank?: string[]; questions?: { question: string; answer: string }[] }
interface OE { question: string; answer?: string }
interface Exercise { true_or_false?: TF[]; multiple_choice?: MC[]; fill_in_the_blank?: FIB; open_ended?: OE[] }
interface MCQ { question: string; options: Record<string, string>; answer: string; imageUrl?: string }

// ─────────────────────────────────────────────────────────────────────────────
// Math-specific types
// ─────────────────────────────────────────────────────────────────────────────

// New tree-based content format
interface ParentRef {
  id: string;
  exp_index?: number;
}
interface ContentNode {
  id: string;
  data: string;
  parent_id: ParentRef[] | null;
  isRelay?: boolean; // injected by the renderer, never in source data
}
interface ContentRow {
  row_index: number;
  row: ContentNode[];
}

interface MathStepValue {
  type: 'image' | 'text' | 'equation';
  content: string[] | ContentRow[]; // old: string[], new: ContentRow[]
}

// Normalized form used internally — always rows
interface NormalizedStepValue {
  type: 'image' | 'text' | 'equation';
  rows: ContentRow[];
}

interface ExplanationItem {
  exp_index: number;
  text: string;
}

interface MathExampleStep {
  step_number: number;
  title: string;
  value: string | MathStepValue;
  understand_this: string;
  follow_this: string | string[] | ExplanationItem[];
  know_this?: string | string[];
  remember_this?: string | string[];
}

interface MathProblem {
  format: 'text' | 'equation' | 'image';
  content: string;
  alt?: string;
}

interface MathSummary {
  intro: string;
  summary_points: string[];
}

interface MathExample {
  problem: string | MathProblem;
  final_answer: string;
  summary: string | MathSummary;
  steps: MathExampleStep[];
}

interface MathGPInteraction {
  question: string;
  options: Record<string, string>;
  answer: string;
}

interface MathGPCYU {
  question: string;
  options: Record<string, string>;
  answer: string;
}

interface MathGPStep {
  step_number: number;
  title: string;
  explanation: string | ExplanationItem[];
  user_interaction: MathGPInteraction;
  result: { highlighted_target: string; comment: string };
  check_your_understanding?: MathGPCYU[];
}

interface MathGPItem {
  practice_id: string;
  problem?: string | MathProblem;
  question?: string;
  comment: string;
  steps: MathGPStep[];
  final_answer: string;
}

interface MathStep {
  topic_heading?: string;
  explanation_points?: string[];
  bullet_points?: string[];
  example?: MathExample | MathExample[];
  guided_practice?: MathGPItem[];
  mcqs?: any[];
  questions?: any[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Stage system
// ─────────────────────────────────────────────────────────────────────────────

type Stage = 'read' | 'keywords' | 'exercise' | 'assignment' | 'assessment';
const STAGE_ORDER: Stage[] = ['read', 'keywords', 'exercise', 'assignment', 'assessment'];

const STAGE_META: Record<Stage, { label: string; icon: React.ComponentType<any> }> = {
  read:       { label: 'Read',       icon: BookOpen },
  keywords:   { label: 'Key Words',  icon: PuzzleIcon },
  exercise:   { label: 'Exercise',   icon: ClipboardList },
  assignment: { label: 'Assignment', icon: GraduationCap },
  assessment: { label: 'Assessment', icon: ListChecks },
};

type Answers = Record<string, any>;

interface SavedState {
  readDone?: boolean;
  currentStage?: Stage;
  keyWordsDone?: boolean;
  keyWordsPairings?: Record<number, number>;
  keyWordsAllPaired?: boolean;
  keyWordsSubmittedAt?: string;
  keyWordsScore?: { correct: number; total: number };
  keyWordsPerfectAt?: string;
  exerciseAnswers?: Answers;
  exerciseAllAnswered?: boolean;
  exerciseSubmittedAt?: string;
  exerciseScore?: { correct: number; total: number };
  exercisePerfectAt?: string;
  assignmentAnswers?: Answers;
  assignmentAllAnswered?: boolean;
  assignmentSubmittedAt?: string;
  assignmentScore?: { correct: number; total: number };
  assignmentPerfectAt?: string;
  assessmentTicks?: Record<number, boolean>;
  completedAt?: string;
  readGates?: Record<string, boolean>;
  seenStageIntros?: Partial<Record<Stage, boolean>>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Colour tokens
// ─────────────────────────────────────────────────────────────────────────────

const DOC_COLOR: Record<string, { bar: string; label: string; bg: string }> = {
  indigo:  { bar: 'bg-indigo-500',  label: 'text-indigo-700',  bg: 'bg-indigo-50/50' },
  violet:  { bar: 'bg-violet-500',  label: 'text-violet-700',  bg: 'bg-violet-50/50' },
  emerald: { bar: 'bg-emerald-500', label: 'text-emerald-700', bg: 'bg-emerald-50/50' },
  rose:    { bar: 'bg-rose-500',    label: 'text-rose-700',    bg: 'bg-rose-50/50' },
  amber:   { bar: 'bg-amber-500',   label: 'text-amber-700',   bg: 'bg-amber-50/50' },
};

const STAGE_INTRO: Record<Stage, { title: string; about: string; steps: string[]; color: keyof typeof DOC_COLOR }> = {
  read: {
    title: 'Read', color: 'indigo',
    about: 'This is where you learn the concept. Study each section and its worked examples carefully.',
    steps: [
      'Read every section from top to bottom.',
      'Study the example steps and the image illustrations.',
      'When you see "I am done with …" under a section, tap it and answer the quick check.',
      'When every section is unlocked, tap "Move to Key Words" at the bottom.',
    ],
  },
  keywords: {
    title: 'Key Words', color: 'amber',
    about: 'A matching game to make sure you know the big words from the chapter.',
    steps: [
      'Tap a word on the left, then tap its matching meaning on the right.',
      'When every word has a match, tap Submit.',
      'If you get them all right, you move on. If not, review and try again.',
    ],
  },
  exercise: {
    title: 'Exercise', color: 'violet',
    about: 'Quick practice questions to test what you read.',
    steps: [
      'Answer every question — True or False, Multiple Choice, and Fill in the Blank.',
      'When all the answers are in, tap Submit.',
      'If some are wrong, review them, then try again until every answer is right.',
    ],
  },
  assignment: {
    title: 'Assignment', color: 'emerald',
    about: 'Your chance to show what you have learned.',
    steps: [
      'Answer every question carefully.',
      'When all the answers are in, tap Submit.',
      'Review any wrong answers and try again until they are all right.',
    ],
  },
  assessment: {
    title: 'Assessment', color: 'rose',
    about: 'A short self-check to wrap up the chapter.',
    steps: [
      'Read each statement.',
      'Tick the ones you can honestly say yes to.',
      'When every box is ticked, the chapter is complete!',
    ],
  },
};

const STAGE_INTRO_THEME: Record<keyof typeof DOC_COLOR, { from: string; to: string; pill: string; cta: string }> = {
  indigo:  { from: 'from-indigo-500',  to: 'to-violet-600',  pill: 'bg-indigo-100 text-indigo-700',   cta: 'bg-indigo-600 hover:bg-indigo-700' },
  violet:  { from: 'from-violet-500',  to: 'to-fuchsia-600', pill: 'bg-violet-100 text-violet-700',   cta: 'bg-violet-600 hover:bg-violet-700' },
  emerald: { from: 'from-emerald-500', to: 'to-teal-600',    pill: 'bg-emerald-100 text-emerald-700', cta: 'bg-emerald-600 hover:bg-emerald-700' },
  rose:    { from: 'from-rose-500',    to: 'to-rose-600',    pill: 'bg-rose-100 text-rose-700',       cta: 'bg-rose-600 hover:bg-rose-700' },
  amber:   { from: 'from-amber-400',   to: 'to-amber-500',   pill: 'bg-amber-100 text-amber-800',     cta: 'bg-amber-500 hover:bg-amber-600' },
};

const STAGE_INTRO_ICON: Record<Stage, React.ReactNode> = {
  read:       <BookOpen size={26} />,
  keywords:   <PuzzleIcon size={26} />,
  exercise:   <ClipboardList size={26} />,
  assignment: <GraduationCap size={26} />,
  assessment: <ListChecks size={26} />,
};

const INSTRUCTION_CONTENT: Record<'review' | 'retry', {
  headerFrom: string; headerTo: string; icon: React.ReactNode;
  title: string; steps: string[];
}> = {
  review: {
    headerFrom: 'from-amber-400', headerTo: 'to-amber-500',
    icon: <RotateCcw size={28} />,
    title: 'Almost there!',
    steps: [
      'Look at the red answers — those ones are wrong.',
      'Read the green answer next to each red one. That is the right one.',
      'When you understand all of them, tap "I have reviewed" at the bottom.',
    ],
  },
  retry: {
    headerFrom: 'from-indigo-500', headerTo: 'to-violet-600',
    icon: <Sparkles size={28} />,
    title: 'Give it another go!',
    steps: [
      'Go back to the activity. It is empty now.',
      'Answer every question again. Use what you learned.',
      'When all the answers are in, tap Submit.',
    ],
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Slot palette
// ─────────────────────────────────────────────────────────────────────────────

const SLOT_PALETTES = [
  { bg: 'bg-indigo-100', text: 'text-indigo-800', border: 'border-indigo-300', pill: 'bg-indigo-600', headerBg: 'bg-indigo-50', headerText: 'text-indigo-700', hex: '#4f46e5', divider: 'bg-indigo-200' },
  { bg: 'bg-violet-100', text: 'text-violet-800', border: 'border-violet-300', pill: 'bg-violet-600', headerBg: 'bg-violet-50', headerText: 'text-violet-700', hex: '#7c3aed', divider: 'bg-violet-200' },
  { bg: 'bg-amber-100',  text: 'text-amber-800',  border: 'border-amber-300',  pill: 'bg-amber-500',  headerBg: 'bg-amber-50',  headerText: 'text-amber-700',  hex: '#f59e0b', divider: 'bg-amber-200'  },
  { bg: 'bg-emerald-100',text: 'text-emerald-800',border: 'border-emerald-300',pill: 'bg-emerald-600',headerBg: 'bg-emerald-50',headerText: 'text-emerald-700',hex: '#059669', divider: 'bg-emerald-200'},
  { bg: 'bg-rose-100',   text: 'text-rose-800',   border: 'border-rose-300',   pill: 'bg-rose-500',   headerBg: 'bg-rose-50',   headerText: 'text-rose-700',   hex: '#f43f5e', divider: 'bg-rose-200'   },
  { bg: 'bg-sky-100',    text: 'text-sky-800',    border: 'border-sky-300',    pill: 'bg-sky-600',    headerBg: 'bg-sky-50',    headerText: 'text-sky-700',    hex: '#0284c7', divider: 'bg-sky-200'    },
];

const slotPalette = (i: number) => SLOT_PALETTES[i % SLOT_PALETTES.length];

// ─────────────────────────────────────────────────────────────────────────────
// Normalizers & helpers
// ─────────────────────────────────────────────────────────────────────────────

const imgOf = (o: any): string | undefined => {
  if (!o || typeof o !== 'object') return undefined;
  const u = o.imageUrl ?? o.image_url ?? o.img_url ?? o.image;
  const c = typeof u === 'string' ? cleanImageUrl(u) : '';
  return /^(https?:|data:image|\/)/.test(c) ? c : undefined;
};

const ImgBlock: React.FC<{ src?: string; className?: string }> = ({ src, className = '' }) =>
  src ? (
    <div className={`rounded-2xl border border-slate-200 bg-slate-50 p-3 flex justify-center ${className}`}>
      <img src={src} alt="" className="max-h-72 object-contain rounded-xl" />
    </div>
  ) : null;

const sectionMcqs = (v: any): MCQ[] | undefined => {
  const raw = checkpointQuestions(v);
  const qs = raw.map((q: any) => normalizeStepMcq(q)).filter(Boolean) as MCQ[];
  return qs.length ? qs : undefined;
};

const normalizeText = (v: any): { text: string[]; mcqs?: MCQ[] } => {
  if (!v) return { text: [] };
  if (Array.isArray(v)) return { text: v };
  return { text: Array.isArray(v.text) ? v.text : [], mcqs: sectionMcqs(v) };
};

const normalizeKeyWords = (v: any): { terms: KW[]; mcqs?: MCQ[] } => {
  if (!v) return { terms: [] };
  if (Array.isArray(v)) return { terms: v };
  return { terms: Array.isArray(v.terms) ? v.terms : [], mcqs: sectionMcqs(v) };
};

// ─── Rich text formatter ──────────────────────────────────────────────────────
// Inline markers in any content string:
//   %Bold%text%Bold%                    → <strong>
//   %Underline%text%Underline%          → underlined span
//   %Pill%text%Pill%                    → indigo pill chip
//   %strikethrough%text%strikethrough%  → line-through
//   {text}                              → <strong> (legacy compat)

// Math-aware entry point: splits on LaTeX delimiters, renders math with KaTeX,
// and routes the remaining plain text through the %tag% / {bold} formatter.
function applyTextFormat(input: string): React.ReactNode {
  if (!input || typeof input !== 'string') return null;
  if (!/[$\\]/.test(input)) return applyTagFormat(input);

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  STEP_MATH_RE.lastIndex = 0;
  while ((m = STEP_MATH_RE.exec(input)) !== null) {
    if (m.index > lastIndex) nodes.push(<React.Fragment key={`t${lastIndex}`}>{applyTagFormat(input.slice(lastIndex, m.index))}</React.Fragment>);
    const [full, disp1, disp2, inl1, inl2] = m;
    const displayMode = disp1 !== undefined || disp2 !== undefined;
    const tex = (disp1 ?? disp2 ?? inl1 ?? inl2 ?? '').trim();
    nodes.push(renderStepMath(tex, displayMode, `m${m.index}`));
    lastIndex = m.index + full.length;
  }
  if (lastIndex < input.length) nodes.push(<React.Fragment key={`t${lastIndex}`}>{applyTagFormat(input.slice(lastIndex))}</React.Fragment>);
  return <>{nodes}</>;
}

function applyTagFormat(input: string): React.ReactNode {
  if (!input || typeof input !== 'string') return null;
  if (!input.includes('%') && !input.includes('{')) return input;

  // Group 1: tag name  Group 2: optional #hex color  Group 3: {brace} content
  const MARKER = /%(Underline|Bold|Pill|strikethrough|Highlight)(?:,(#[0-9a-fA-F]{3,8}))?%|\{([^}]+)\}/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let openTag: { tag: string; color?: string; contentStart: number } | null = null;

  let m: RegExpExecArray | null;
  while ((m = MARKER.exec(input)) !== null) {
    const tag = m[1];
    const color = m[2];          // hex from opening marker, may be undefined
    const braceContent = m[3];   // {text} shorthand
    const matchStart = m.index;
    const matchEnd = m.index + m[0].length;

    if (openTag === null) {
      if (matchStart > lastIndex) nodes.push(input.slice(lastIndex, matchStart));
    }

    if (braceContent !== undefined) {
      if (openTag === null) {
        nodes.push(<strong key={nodes.length}>{braceContent}</strong>);
        lastIndex = matchEnd;
      }
    } else if (tag) {
      if (openTag === null) {
        openTag = { tag, color, contentStart: matchEnd };
        lastIndex = matchEnd;
      } else if (openTag.tag === tag) {
        const spanText = input.slice(openTag.contentStart, matchStart);
        const inner = applyTextFormat(spanText);
        const k = nodes.length;
        const c = openTag.color;

        if (tag === 'Underline') {
          nodes.push(
            <span key={k} className="underline decoration-2 underline-offset-2"
              style={c ? { textDecorationColor: c, color: c } : undefined}>
              {inner}
            </span>
          );
        } else if (tag === 'Bold') {
          nodes.push(<strong key={k} style={c ? { color: c } : undefined}>{inner}</strong>);
        } else if (tag === 'Pill') {
          nodes.push(
            <span key={k}
              className="inline-flex flex-wrap items-center px-2 py-1 rounded-full text-[0.88em] font-bold mx-0.5 align-middle max-w-full break-words"
              style={c ? { backgroundColor: c, color: '#fff' } : { backgroundColor: '#e0e7ff', color: '#4338ca' }}>
              {inner}
            </span>
          );
        } else if (tag === 'strikethrough') {
          nodes.push(
            <span key={k} className="line-through"
              style={c ? { textDecorationColor: c, color: c } : { opacity: 0.6 }}>
              {inner}
            </span>
          );
        } else if (tag === 'Highlight') {
          nodes.push(
            <mark key={k} className="rounded-sm px-0.5"
              style={{ backgroundColor: c ?? '#fef08a', color: 'inherit' }}>
              {inner}
            </mark>
          );
        }
        openTag = null;
        lastIndex = matchEnd;
      }
    }
  }

  if (openTag === null && lastIndex < input.length) {
    nodes.push(input.slice(lastIndex));
  } else if (openTag !== null && openTag.contentStart < input.length) {
    nodes.push(input.slice(openTag.contentStart));
  }

  if (nodes.length === 0) return null;
  if (nodes.length === 1 && typeof nodes[0] === 'string') return nodes[0];
  return <>{nodes}</>;
}

function exerciseHasQuestions(ex?: Exercise): boolean {
  if (!ex) return false;
  if (ex.true_or_false && ex.true_or_false.length > 0) return true;
  if (ex.multiple_choice && ex.multiple_choice.length > 0) return true;
  if (ex.fill_in_the_blank?.questions && ex.fill_in_the_blank.questions.length > 0) return true;
  if (ex.open_ended && ex.open_ended.length > 0) return true;
  return false;
}

function gradeAnswers(data: Exercise, answers: Answers): { correct: number; total: number } {
  let correct = 0, total = 0;
  (data.true_or_false ?? []).forEach((q, i) => {
    total++;
    if (String(answers[`tf-${i}`] ?? '').toLowerCase() === String(q.answer).toLowerCase()) correct++;
  });
  (data.multiple_choice ?? []).forEach((q, i) => {
    total++;
    if (String(answers[`mc-${i}`] ?? '').toLowerCase() === String(q.answer).toLowerCase()) correct++;
  });
  (data.fill_in_the_blank?.questions ?? []).forEach((q, i) => {
    total++;
    if (String(answers[`fib-${i}`] ?? '').trim().toLowerCase() === String(q.answer).trim().toLowerCase()) correct++;
  });
  return { correct, total };
}

function isAllAnswered(data: Exercise, answers: Answers): boolean {
  const has = (k: string) => answers[k] !== undefined && answers[k] !== null && String(answers[k]).length > 0;
  for (let i = 0; i < (data.true_or_false?.length ?? 0); i++) if (!has(`tf-${i}`)) return false;
  for (let i = 0; i < (data.multiple_choice?.length ?? 0); i++) if (!has(`mc-${i}`)) return false;
  for (let i = 0; i < (data.fill_in_the_blank?.questions?.length ?? 0); i++) if (!has(`fib-${i}`)) return false;
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared primitive components
// ─────────────────────────────────────────────────────────────────────────────

const SCORE_COLOR: Record<string, { bg: string; border: string; text: string; subtext: string; icon: string }> = {
  indigo:  { bg: 'bg-indigo-50',  border: 'border-indigo-200',  text: 'text-indigo-900',  subtext: 'text-indigo-700',  icon: 'text-indigo-600' },
  amber:   { bg: 'bg-amber-50',   border: 'border-amber-200',   text: 'text-amber-900',   subtext: 'text-amber-700',   icon: 'text-amber-600' },
  violet:  { bg: 'bg-violet-50',  border: 'border-violet-200',  text: 'text-violet-900',  subtext: 'text-violet-700',  icon: 'text-violet-600' },
  emerald: { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-900', subtext: 'text-emerald-700', icon: 'text-emerald-600' },
};

const ScoreBanner: React.FC<{
  score: { correct: number; total: number };
  submittedAt: string;
  color?: keyof typeof SCORE_COLOR;
  label?: string;
}> = ({ score, submittedAt, color = 'indigo', label = 'Submitted' }) => {
  const c = SCORE_COLOR[color];
  const ratio = score.total > 0 ? score.correct / score.total : 0;
  const message = ratio === 1 ? 'Perfect!' : ratio >= 0.8 ? 'Great job!' : ratio >= 0.5 ? 'Good effort!' : 'Keep practising!';
  return (
    <div className={`mb-6 rounded-2xl ${c.bg} border ${c.border} p-4 flex items-center gap-3`}>
      <Trophy className={c.icon} />
      <div className="flex-1">
        <p className={`font-extrabold ${c.text}`}>{score.correct} / {score.total} — {message}</p>
        <p className={`text-xs ${c.subtext}`}>{label} {new Date(submittedAt).toLocaleString()}</p>
      </div>
    </div>
  );
};

const SectionCard: React.FC<{ label: string; icon: React.ReactNode; children: React.ReactNode }> = ({ label, icon, children }) => (
  <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5 md:p-6">
    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-3 flex items-center gap-2">
      <span className="text-indigo-600">{icon}</span> {label}
    </p>
    {children}
  </div>
);

const DocSection: React.FC<{ color?: keyof typeof DOC_COLOR; heading: string; children: React.ReactNode }> = ({ color = 'indigo', heading, children }) => {
  const c = DOC_COLOR[color];
  return (
    <section className="mt-10">
      <div className="flex items-center gap-3 mb-4">
        <span className={`inline-block w-1.5 h-7 rounded-full ${c.bar}`} />
        <h2 className={`text-[22px] md:text-[28px] font-extrabold ${c.label}`}>{heading}</h2>
      </div>
      {children}
    </section>
  );
};

const StageNav: React.FC<{
  onBack?: () => void;
  backLabel?: string;
  onNext?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  promptTitle?: string;
  promptSubtitle?: string;
}> = ({ onBack, backLabel = 'Back', onNext, nextLabel = 'Next', nextDisabled, promptTitle, promptSubtitle }) => (
  <motion.div
    initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
    className="mt-6 rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white p-5 md:p-6 shadow-lg flex flex-col md:flex-row md:items-center gap-4"
  >
    <div className="flex items-center gap-3 flex-1 min-w-0">
      <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
        <Sparkles size={22} />
      </div>
      <div className="min-w-0">
        {promptTitle && <p className="font-extrabold text-lg">{promptTitle}</p>}
        {promptSubtitle && <p className="text-sm opacity-90">{promptSubtitle}</p>}
      </div>
    </div>
    <div className="flex items-center gap-2 shrink-0">
      {onBack && (
        <button onClick={onBack} className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-extrabold text-sm inline-flex items-center justify-center gap-1.5">
          <ChevronLeft size={16} /> Back to {backLabel}
        </button>
      )}
      {onNext && (
        <button onClick={onNext} disabled={nextDisabled}
          className="px-4 py-2.5 rounded-xl bg-white text-emerald-700 disabled:bg-white/40 disabled:text-emerald-900/60 disabled:cursor-not-allowed font-extrabold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-emerald-50 shadow-sm">
          {nextLabel} <ArrowRight size={16} />
        </button>
      )}
    </div>
  </motion.div>
);

const Stepper: React.FC<{
  stageStatus: Record<Stage, 'done' | 'active' | 'locked'>;
  currentStage: Stage;
  canJump: (s: Stage) => boolean;
  onJump: (s: Stage) => void;
}> = ({ stageStatus, currentStage, canJump, onJump }) => (
  <div className="max-w-4xl mx-auto px-4 md:px-6 pb-3">
    <div className="flex items-center gap-1 overflow-x-auto flex-nowrap scrollbar-thin pb-1">
      {STAGE_ORDER.map((s, i) => {
        const status = stageStatus[s];
        const Icon = STAGE_META[s].icon;
        const isCurrent = currentStage === s;
        const jumpable = canJump(s);
        const color =
          isCurrent ? 'bg-indigo-600 text-white border-indigo-600' :
          status === 'done' ? 'bg-emerald-600 text-white border-emerald-600' :
          jumpable ? 'bg-white text-slate-600 border-slate-300 hover:border-indigo-400' :
          'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed';
        return (
          <React.Fragment key={s}>
            <button disabled={!jumpable} onClick={() => jumpable && onJump(s)}
              title={!jumpable ? 'Finish the previous stage to unlock' : undefined}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold border-2 transition-all whitespace-nowrap shrink-0 ${color}`}>
              {status === 'done' ? <Check size={12} /> : <Icon size={12} />}
              {STAGE_META[s].label}
            </button>
            {i < STAGE_ORDER.length - 1 && (
              <div className={`h-1 w-3 ${status === 'done' ? 'bg-emerald-400' : 'bg-slate-200'}`} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  </div>
);

const KeyWordChip: React.FC<{ word: string; definition: string }> = ({ word, definition }) => {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-block">
      <button type="button" onClick={() => setOpen(o => !o)} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
        className="font-bold text-indigo-700 underline decoration-dotted decoration-indigo-400 underline-offset-2 hover:text-indigo-900">
        {applyTextFormat(word)}
      </button>
      <AnimatePresence>
        {open && (
          <motion.span initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}
            className="absolute z-20 left-0 top-full mt-1 w-60 p-2.5 rounded-lg bg-slate-900 text-white text-xs shadow-lg block">
            <span className="block font-extrabold mb-0.5">{applyTextFormat(word)}</span>
            <span className="block opacity-90">{applyTextFormat(definition)}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
};

const HighlightedText: React.FC<{ text: string; keyWords: KW[] }> = ({ text, keyWords }) => {
  if (keyWords.length === 0) return <>{applyTextFormat(text)}</>;
  const sorted = [...keyWords].sort((a, b) => b.word.length - a.word.length);
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`\\b(${sorted.map(k => escape(k.word)).join('|')})\\b`, 'gi');
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, i) => {
        const match = sorted.find(k => k.word.toLowerCase() === part.toLowerCase());
        if (!match) return <React.Fragment key={i}>{applyTextFormat(part)}</React.Fragment>;
        return <KeyWordChip key={i} word={part} definition={match.definition} />;
      })}
    </>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Read Gate Modal
// ─────────────────────────────────────────────────────────────────────────────

const ReadGateModal: React.FC<{
  gate: { key: string; mcqs: MCQ[]; heading: string } | null;
  onClose: () => void;
  onPass: (key: string) => void;
}> = ({ gate, onClose, onPass }) => {
  const [idx, setIdx] = useState(0);
  const [picks, setPicks] = useState<Record<number, string>>({});
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (gate) { setIdx(0); setPicks({}); setFailed(false); }
  }, [gate?.key]);

  if (!gate || gate.mcqs.length === 0) return <AnimatePresence>{null}</AnimatePresence>;

  const total = gate.mcqs.length;
  const safeIdx = Math.min(idx, Math.max(total - 1, 0));
  const q = gate.mcqs[safeIdx];
  const picked = picks[safeIdx];
  const isLast = idx === total - 1;

  const handleNext = () => {
    if (!picked) return;
    if (isLast) {
      let allRight = true;
      for (let i = 0; i < total; i++) {
        if ((picks[i] ?? '').toLowerCase() !== String(gate.mcqs[i].answer).toLowerCase()) { allRight = false; break; }
      }
      if (allRight) onPass(gate.key);
      else setFailed(true);
    } else {
      setIdx(idx + 1);
    }
  };

  return (
    <AnimatePresence>
      {gate && (
        <motion.div key="read-gate-modal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }} transition={{ duration: 0.18 }}
            className="bg-white rounded-3xl shadow-2xl max-w-xl w-full overflow-hidden">
            {failed ? (
              <>
                <div className="bg-gradient-to-br from-amber-400 to-amber-500 p-5 text-white flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0"><RotateCcw size={22} /></div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] opacity-80">Quick check · {gate.heading}</p>
                    <p className="font-black text-lg">Not quite — give it another read</p>
                  </div>
                </div>
                <div className="p-5">
                  <p className="text-slate-700 leading-relaxed">
                    Some answers weren&apos;t right yet. Go back and read <span className="font-extrabold">{gate.heading}</span> one more time, then tap <span className="font-extrabold">I am done with {gate.heading}</span> again to retry.
                  </p>
                  <button onClick={onClose}
                    className="mt-5 w-full px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold inline-flex items-center justify-center gap-2 shadow-sm">
                    <BookOpen size={16} /> Read {gate.heading} Again
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="bg-gradient-to-br from-indigo-500 to-violet-600 p-5 text-white flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0"><BookOpenCheck size={22} /></div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] opacity-80">Quick check · {gate.heading}</p>
                    <p className="font-black text-lg">Question {idx + 1} of {total}</p>
                  </div>
                  <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 text-white/80 hover:text-white"><X size={18} /></button>
                </div>
                <div className="p-5">
                  <p className="text-slate-800 text-base md:text-lg font-bold leading-relaxed">{applyTextFormat(q.question)}</p>
                  <ImgBlock src={q.imageUrl} className="mt-3" />
                  <div className="mt-4 space-y-2">
                    {Object.entries(q.options).map(([k, v]) => {
                      const isPicked = picked === k;
                      const cls = isPicked ? 'bg-indigo-50 border-indigo-500 text-indigo-800' : 'bg-white border-slate-200 hover:border-indigo-300 text-slate-700';
                      return (
                        <button key={k} onClick={() => setPicks(p => ({ ...p, [safeIdx]: k }))}
                          className={`w-full text-left px-3 py-2.5 rounded-lg border-2 text-sm inline-flex items-center gap-2 ${cls}`}>
                          <span className="font-extrabold uppercase">{k}.</span>
                          <span className="flex-1">{applyTextFormat(v)}</span>
                        </button>
                      );
                    })}
                  </div>
                  <button onClick={handleNext} disabled={!picked}
                    className="mt-5 w-full px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-extrabold inline-flex items-center justify-center gap-2 shadow-sm">
                    {isLast ? 'Finish' : 'Next question'} <ArrowRight size={16} />
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Stage Intro Modal
// ─────────────────────────────────────────────────────────────────────────────

const StageIntroModal: React.FC<{ stage: Stage | null; onClose: () => void }> = ({ stage, onClose }) => {
  const intro = stage ? STAGE_INTRO[stage] : null;
  const theme = intro ? STAGE_INTRO_THEME[intro.color] : null;
  return (
    <AnimatePresence>
      {stage && intro && theme && (
        <motion.div key="stage-intro-modal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }} transition={{ duration: 0.18 }}
            className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden">
            <div className={`bg-gradient-to-br ${theme.from} ${theme.to} p-5 text-white flex items-center gap-3`}>
              <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">{STAGE_INTRO_ICON[stage]}</div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] opacity-80">Welcome to</p>
                <p className="font-black text-2xl leading-tight">{intro.title}</p>
              </div>
              <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 text-white/80 hover:text-white"><X size={18} /></button>
            </div>
            <div className="p-5">
              <p className="text-slate-700 leading-relaxed">{intro.about}</p>
              <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500 mb-3 inline-flex items-center gap-1.5">
                <ListChecks size={14} /> What to do
              </p>
              <ol className="space-y-2">
                {intro.steps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2.5 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200">
                    <span className={`shrink-0 mt-0.5 w-6 h-6 rounded-full inline-flex items-center justify-center text-white font-extrabold text-xs bg-gradient-to-br ${theme.from} ${theme.to}`}>{i + 1}</span>
                    <span className="flex-1 text-sm text-slate-700 leading-snug">{step}</span>
                  </li>
                ))}
              </ol>
              <button onClick={onClose}
                className={`mt-5 w-full px-4 py-2.5 rounded-xl text-white font-extrabold inline-flex items-center justify-center gap-2 shadow-sm ${theme.cta}`}>
                {"Let's go"} <ArrowRight size={16} />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Activity Modal
// ─────────────────────────────────────────────────────────────────────────────

const ActivityModal: React.FC<{
  modal: { stage: 'keywords' | 'exercise' | 'assignment'; kind: 'review' | 'retry' | 'congrats' } | null;
  score?: { correct: number; total: number };
  nextLabel: string;
  onClose: () => void;
  onMoveNext: () => void;
}> = ({ modal, score, nextLabel, onClose, onMoveNext }) => {
  const [checked, setChecked] = useState<boolean[]>([]);
  const content = modal && modal.kind !== 'congrats' ? INSTRUCTION_CONTENT[modal.kind] : null;

  useEffect(() => {
    if (!modal || modal.kind === 'congrats') return;
    setChecked(INSTRUCTION_CONTENT[modal.kind].steps.map(() => false));
  }, [modal?.kind, modal?.stage]);

  const allChecked = checked.length > 0 && checked.every(Boolean);
  const toggle = (i: number) => setChecked(prev => prev.map((v, j) => j === i ? !v : v));

  return (
    <AnimatePresence>
      {modal && (
        <motion.div key="activity-modal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }} transition={{ duration: 0.18 }}
            className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden">
            {modal.kind === 'congrats' && (
              <>
                <div className="bg-gradient-to-br from-emerald-500 to-teal-500 p-6 text-white text-center">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-white/20 flex items-center justify-center mb-3"><Trophy size={28} /></div>
                  <p className="font-black text-2xl">Brilliant work!</p>
                  {score && <p className="text-sm opacity-90 mt-1">Perfect score — {score.correct} out of {score.total}.</p>}
                </div>
                <div className="p-6">
                  <p className="text-slate-700 leading-relaxed">You nailed every one. That&apos;s exactly the kind of focus that makes new ideas stick. Ready for what&apos;s next?</p>
                  <button onClick={onMoveNext}
                    className="mt-6 w-full px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold inline-flex items-center justify-center gap-2 shadow-sm">
                    {nextLabel} <ArrowRight size={16} />
                  </button>
                </div>
              </>
            )}
            {content && (
              <div className="flex flex-col sm:flex-row">
                <div className={`bg-gradient-to-br ${content.headerFrom} ${content.headerTo} p-5 text-white text-center sm:text-left sm:w-56 sm:shrink-0 flex flex-row sm:flex-col items-center sm:items-start gap-3`}>
                  <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">{content.icon}</div>
                  <div className="min-w-0">
                    <p className="font-black text-xl leading-tight">{content.title}</p>
                    {modal.kind === 'review' && score && <p className="text-xs opacity-90 mt-1">{score.correct} of {score.total} right</p>}
                    {modal.kind === 'retry' && <p className="text-xs opacity-90 mt-1">Show what you learned.</p>}
                  </div>
                </div>
                <div className="p-5 flex-1 min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500 mb-3 inline-flex items-center gap-1.5">
                    <BookOpenCheck size={14} /> Tick each step as you read it
                  </p>
                  <ul className="grid grid-cols-1 gap-2">
                    {content.steps.map((step, i) => {
                      const on = !!checked[i];
                      return (
                        <li key={i}>
                          <button type="button" onClick={() => toggle(i)}
                            className={`w-full text-left flex items-start gap-2.5 px-3 py-2 rounded-lg border-2 transition-all ${on ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-slate-200 hover:border-indigo-300'}`}>
                            <span className={`shrink-0 mt-0.5 w-5 h-5 rounded-md inline-flex items-center justify-center ${on ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-400'}`}>
                              {on ? <Check size={12} /> : <span className="font-extrabold text-[11px]">{i + 1}</span>}
                            </span>
                            <span className={`flex-1 text-sm leading-snug ${on ? 'text-emerald-900 font-bold' : 'text-slate-700'}`}>{step}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <button onClick={onClose} disabled={!allChecked}
                    className="mt-4 w-full px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-extrabold inline-flex items-center justify-center gap-2 shadow-sm">
                    <Check size={16} /> Done
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Key Words game
// ─────────────────────────────────────────────────────────────────────────────

const KeyWordsGame: React.FC<{
  keyWords: KW[];
  pairings: Record<number, number>;
  submittedAt?: string;
  perfectAt?: string;
  onChange: (pairings: Record<number, number>, allPaired: boolean) => void;
  onSubmit: (pairings: Record<number, number>, score: { correct: number; total: number }) => void;
  onReview: () => void;
}> = ({ keyWords, pairings, submittedAt, perfectAt, onChange, onSubmit, onReview }) => {
  const total = keyWords.length;
  const [local, setLocal] = useState<Record<number, number>>(pairings);
  const [focusedWord, setFocusedWord] = useState<number | null>(null);
  const [focusedDef, setFocusedDef] = useState<number | null>(null);
  const inReview = !!submittedAt;
  const allPaired = Object.keys(local).length === total;

  useEffect(() => { if (!inReview) onChange(local, allPaired); }, [local, allPaired, inReview]); // eslint-disable-line react-hooks/exhaustive-deps

  const shuffledDefs = useMemo(() => {
    const idx = keyWords.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    return idx;
  }, [keyWords.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const wordPairOf = (defIdx: number): number | null => {
    for (const [k, v] of Object.entries(local)) if (v === defIdx) return Number(k);
    return null;
  };

  const pair = (wordIdx: number, defIdx: number) => {
    const next: Record<number, number> = {};
    for (const [k, v] of Object.entries(local)) {
      if (Number(k) !== wordIdx && v !== defIdx) next[Number(k)] = v;
    }
    next[wordIdx] = defIdx;
    setLocal(next);
    setFocusedWord(null);
    setFocusedDef(null);
  };

  const tapWord = (i: number) => {
    if (inReview) return;
    if (local[i] !== undefined) {
      const next = { ...local };
      delete next[i];
      setLocal(next);
      setFocusedWord(null);
      setFocusedDef(null);
      return;
    }
    if (focusedDef !== null) { pair(i, focusedDef); return; }
    setFocusedWord(focusedWord === i ? null : i);
  };

  const tapDef = (defIdx: number) => {
    if (inReview) return;
    const owner = wordPairOf(defIdx);
    if (owner !== null) return;
    if (focusedWord !== null) { pair(focusedWord, defIdx); return; }
    setFocusedDef(focusedDef === defIdx ? null : defIdx);
  };

  const handleSubmit = () => {
    let correct = 0;
    for (let i = 0; i < total; i++) if (local[i] === i) correct++;
    onSubmit(local, { correct, total });
  };

  const wordCls = (i: number) => {
    const hasPair = local[i] !== undefined;
    if (inReview) {
      if (hasPair && local[i] === i) return 'bg-emerald-50 border-emerald-400 text-emerald-800';
      if (hasPair) return 'bg-rose-50 border-rose-400 text-rose-800';
      return 'bg-white border-slate-200 text-slate-500';
    }
    if (focusedWord === i) return 'bg-indigo-50 border-indigo-500 text-indigo-800 ring-2 ring-indigo-200';
    if (hasPair) return 'bg-indigo-50 border-indigo-400 text-indigo-800 hover:bg-indigo-100';
    return 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300';
  };

  const defCls = (defIdx: number) => {
    const owner = wordPairOf(defIdx);
    const used = owner !== null;
    if (inReview) {
      if (used && owner === defIdx) return 'bg-emerald-50 border-emerald-400 text-emerald-800';
      if (used) return 'bg-rose-50 border-rose-400 text-rose-800';
      return 'bg-white border-slate-200 text-slate-500';
    }
    if (focusedDef === defIdx) return 'bg-amber-50 border-amber-500 text-amber-900 ring-2 ring-amber-200';
    if (used) return 'bg-amber-50 border-amber-400 text-amber-900 hover:bg-amber-100';
    return 'bg-white border-slate-200 text-slate-700 hover:border-amber-300';
  };

  return (
    <div>
      {!inReview && (
        <p className="text-sm text-slate-500 mb-4 italic">
          <span className="sm:hidden">Tap a word at the top, then tap its definition below (or the other way round) to pair them.</span>
          <span className="hidden sm:inline">Tap a word on the left, then tap its definition on the right (or the other way round) to pair them. Tap a pair again to undo.</span>
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        <div className="space-y-2">
          {keyWords.map((k, i) => {
            const hasPair = local[i] !== undefined;
            return (
              <button type="button" key={i} disabled={inReview && !hasPair} onClick={() => tapWord(i)}
                className={`w-full text-left px-3 py-3 rounded-xl border-2 text-sm font-extrabold transition-all ${wordCls(i)}`}>
                <span className="block">{applyTextFormat(k.word)}</span>
                {hasPair && <span className="block text-[11px] font-bold uppercase tracking-wider opacity-70 mt-0.5">↔ paired</span>}
              </button>
            );
          })}
        </div>
        <div className="sm:hidden flex items-center gap-3 my-1" aria-hidden>
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">Matches to</span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>
        <div className="space-y-2">
          {shuffledDefs.map((defIdx) => {
            const owner = wordPairOf(defIdx);
            const used = owner !== null;
            return (
              <button type="button" key={defIdx} disabled={inReview ? !used : used} onClick={() => tapDef(defIdx)}
                className={`w-full text-left px-3 py-3 rounded-xl border-2 text-sm font-medium transition-all ${defCls(defIdx)}`}>
                {applyTextFormat(keyWords[defIdx].definition)}
                {used && (
                  <span className={`${inReview ? 'inline-block' : 'hidden'} mt-1.5 px-2 py-0.5 rounded-full bg-black text-amber-300 text-[11px] font-bold uppercase tracking-wider`}>
                    This should match with {applyTextFormat(keyWords[defIdx].word)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-6 flex justify-end">
        {!inReview && (
          <button disabled={!allPaired} onClick={handleSubmit}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm">
            <Check size={16} /> Submit pairs
          </button>
        )}
        {inReview && !perfectAt && (
          <button onClick={onReview}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm">
            <RotateCcw size={16} /> I have reviewed
          </button>
        )}
      </div>
    </div>
  );
};

const GlossaryCard: React.FC<{ keyWords: KW[] }> = ({ keyWords }) => (
  <SectionCard label="Glossary" icon={<PuzzleIcon size={16} />}>
    <ul className="space-y-2">
      {keyWords.map((k, i) => (
        <li key={i} className="bg-slate-50 rounded-xl p-3">
          <p className="font-extrabold text-slate-900 text-sm">{applyTextFormat(k.word)}</p>
          <p className="text-sm text-slate-600">{applyTextFormat(k.definition)}</p>
        </li>
      ))}
    </ul>
  </SectionCard>
);

// ─────────────────────────────────────────────────────────────────────────────
// Question blocks
// ─────────────────────────────────────────────────────────────────────────────

const TFQuestion: React.FC<{ q: TF; idx: number; value?: string; onChange: (v: string) => void; locked: boolean; reveal: boolean }> = ({ q, idx, value, onChange, locked, reveal }) => {
  const correct = String(q.answer).toLowerCase();
  return (
    <div className="py-2">
      <p className="text-base text-slate-800 mb-3 leading-relaxed"><span className="font-bold text-slate-500 mr-1">{idx + 1}.</span>{applyTextFormat(q.question)}</p>
      <ImgBlock src={imgOf(q)} className="mb-3" />
      <div className="flex gap-2 max-w-md">
        {['True', 'False'].map(opt => {
          const isPicked = value?.toLowerCase() === opt.toLowerCase();
          const isCorrect = opt.toLowerCase() === correct;
          let cls = 'bg-white border-slate-200 hover:border-indigo-300 text-slate-700';
          if (reveal || locked) {
            if (isCorrect) cls = 'bg-emerald-50 border-emerald-400 text-emerald-800';
            else if (isPicked) cls = 'bg-rose-50 border-rose-400 text-rose-800';
          } else if (isPicked) {
            cls = 'bg-indigo-50 border-indigo-500 text-indigo-800';
          }
          return (
            <button key={opt} disabled={locked} onClick={() => onChange(opt)}
              className={`flex-1 py-2 rounded-lg border-2 font-bold text-sm inline-flex items-center justify-center gap-1 ${cls}`}>
              {(reveal || locked) && isCorrect ? <Check size={14} /> : null}
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const MCQuestion: React.FC<{ q: MC; idx: number; value?: string; onChange: (v: string) => void; locked: boolean; reveal: boolean }> = ({ q, idx, value, onChange, locked, reveal }) => {
  const correct = String(q.answer).toLowerCase();
  return (
    <div className="py-2">
      <p className="text-base text-slate-800 mb-3 leading-relaxed"><span className="font-bold text-slate-500 mr-1">{idx + 1}.</span>{applyTextFormat(q.question)}</p>
      <ImgBlock src={q.imageUrl ?? imgOf(q)} className="mb-3" />
      <div className="grid grid-cols-1 gap-2">
        {Object.entries(q.options).map(([k, v]) => {
          const isPicked = value === k;
          const isCorrect = k.toLowerCase() === correct;
          let cls = 'bg-white border-slate-200 hover:border-indigo-300 text-slate-700';
          if (reveal || locked) {
            if (isCorrect) cls = 'bg-emerald-50 border-emerald-400 text-emerald-800';
            else if (isPicked) cls = 'bg-rose-50 border-rose-400 text-rose-800';
          } else if (isPicked) {
            cls = 'bg-indigo-50 border-indigo-500 text-indigo-800';
          }
          return (
            <button key={k} disabled={locked} onClick={() => onChange(k)}
              className={`text-left px-3 py-2 rounded-lg border-2 text-sm inline-flex items-center gap-2 ${cls}`}>
              <span className="font-extrabold uppercase">{k}.</span>
              <span className="flex-1">{applyTextFormat(v)}</span>
              {(reveal || locked) && isCorrect ? <Check size={14} /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
};

// Topic MCQs (step_by_step_understanding[].mcqs / questions), shown after Practice. Accepts options as an
// object or a list, and the answer as a key, the option text, or a 0/1-based index.
const normalizeStepMcq = (raw: any): MC | null => {
  if (!raw || typeof raw !== 'object' || !raw.question) return null;
  const opts: Record<string, string> = Array.isArray(raw.options)
    ? Object.fromEntries(raw.options.map((o: any, i: number) => [String(i + 1), typeof o === 'object' && o ? String(o.text ?? o.value ?? '') : String(o)]))
    : raw.options && typeof raw.options === 'object' ? Object.fromEntries(Object.entries(raw.options).map(([k, v]) => [k, String(v)])) : {};
  const keys = Object.keys(opts);
  const a = raw.answer ?? raw.correctAnswer ?? raw.correct_answer ?? raw.answer_key;
  let answer = '';
  if (a != null) {
    const as = String(a).trim();
    answer = keys.find((k) => k.toLowerCase() === as.toLowerCase())
      ?? keys.find((k) => opts[k].trim().toLowerCase() === as.toLowerCase())
      ?? (typeof a === 'number' && Array.isArray(raw.options) ? keys[a] ?? '' : '');
  }
  return keys.length ? { question: String(raw.question), options: opts, answer, imageUrl: imgOf(raw) } : null;
};

const StepMcqs: React.FC<{ items: any[] }> = ({ items }) => {
  const qs = items.map(normalizeStepMcq).filter(Boolean) as MC[];
  const [picks, setPicks] = useState<Record<number, string>>({});
  if (!qs.length) return null;
  return (
    <div className="divide-y divide-slate-100">
      {qs.map((q, i) => (
        <MCQuestion key={i} q={q} idx={i} value={picks[i]} onChange={(v) => setPicks((p) => ({ ...p, [i]: v }))} locked={picks[i] != null} reveal={picks[i] != null} />
      ))}
    </div>
  );
};

const FIBSection: React.FC<{
  data: FIB; answers: Answers; setAns: (k: string, v: any) => void; locked: boolean; reveal: boolean;
}> = ({ data, answers, setAns, locked, reveal }) => {
  const wordBank = data.word_bank ?? [];
  const questions = data.questions ?? [];

  const usedWords = new Set(
    Object.entries(answers)
      .filter(([k]) => k.startsWith('fib-'))
      .map(([, v]) => String(v ?? '').toLowerCase())
      .filter(Boolean)
  );

  return (
    <div>
      {wordBank.length > 0 && (
        <div className="mb-3 p-3 rounded-xl bg-amber-50 border border-amber-200">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 mb-2">Word bank</p>
          <div className="flex flex-wrap gap-2">
            {wordBank.map((w, i) => {
              const used = usedWords.has(w.toLowerCase());
              return (
                <span key={i} className={`px-2.5 py-1 rounded-full text-xs font-bold border ${used ? 'bg-slate-200 text-slate-400 border-slate-200 line-through' : 'bg-white text-amber-800 border-amber-300'}`}>{applyTextFormat(w)}</span>
              );
            })}
          </div>
        </div>
      )}
      <div className="space-y-3">
        {questions.map((q, i) => {
          const value = String(answers[`fib-${i}`] ?? '');
          const correctRaw = String(q.answer ?? '');
          const isCorrect = value.trim().toLowerCase() === correctRaw.trim().toLowerCase();
          const parts = q.question.split(/_{2,}/);
          return (
            <div key={i} className="py-2">
              <p className="text-base text-slate-800 leading-relaxed">
                <span className="font-bold text-slate-500 mr-1">{i + 1}.</span>
                {parts.map((p, j) => (
                  <React.Fragment key={j}>
                    <span>{applyTextFormat(p)}</span>
                    {j < parts.length - 1 && (
                      <select disabled={locked} value={value}
                        onChange={(e) => { const v = e.target.value; setAns(`fib-${i}`, v); }}
                        style={{
                          width: `${Math.max(6, ...wordBank.map(w => w.length)) + 4}ch`,
                          backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='%234f46e5'><path d='M5 7l5 6 5-6z'/></svg>")`,
                          backgroundRepeat: 'no-repeat', backgroundPosition: 'right 2px center', backgroundSize: '14px 14px', paddingRight: '18px',
                        }}
                        className={`appearance-none inline-block align-baseline bg-transparent text-center px-1 py-0 mx-0.5 border-0 border-b-2 rounded-none text-base font-bold cursor-pointer focus:outline-none focus:ring-0 ${
                          (reveal || locked) && value
                            ? isCorrect ? 'border-emerald-500 text-emerald-700' : 'border-rose-500 text-rose-700'
                            : value ? 'border-indigo-500 text-indigo-700' : 'border-dashed border-indigo-400 text-indigo-400 hover:border-indigo-600'
                        }`}>
                        <option value=""> </option>
                        {wordBank.map((w, wi) => {
                          const usedElsewhere = usedWords.has(w.toLowerCase()) && w.toLowerCase() !== value.toLowerCase();
                          return <option key={wi} value={w} disabled={usedElsewhere}>{w}</option>;
                        })}
                      </select>
                    )}
                  </React.Fragment>
                ))}
              </p>
              {(reveal || locked) && !isCorrect && (
                <p className="text-sm md:text-base text-emerald-700 mt-2 font-bold inline-flex items-center gap-1.5">
                  <Check size={16} /> Answer: {applyTextFormat(correctRaw)}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const OEQuestion: React.FC<{
  q: OE; idx: number; value?: string; onChange: (v: string) => void; locked: boolean; reveal: boolean;
}> = ({ q, idx, value, onChange, locked, reveal }) => (
  <div className="py-2">
    <p className="text-base text-slate-800 mb-3 leading-relaxed"><span className="font-bold text-slate-500 mr-1">{idx + 1}.</span>{applyTextFormat(q.question)}</p>
    <ImgBlock src={imgOf(q)} className="mb-3" />
    <textarea disabled={locked} value={value ?? ''} onChange={(e) => onChange(e.target.value)} rows={4}
      placeholder="Write your answer here…"
      className="w-full rounded-xl border-2 px-3 py-2.5 text-sm leading-relaxed resize-none focus:outline-none transition-all bg-white border-slate-200 hover:border-indigo-300 focus:border-indigo-500 text-slate-800" />
    {reveal && q.answer && (
      <p className="text-sm md:text-base text-emerald-700 mt-2 font-bold inline-flex items-center gap-1.5">
        <Check size={16} /> Model answer: {applyTextFormat(q.answer)}
      </p>
    )}
  </div>
);

interface AIGrade { correct: boolean; score: number; feedback: string }

const QuestionBlocks: React.FC<{
  data: Exercise; answers: Answers; setAns: (k: string, v: any) => void; locked: boolean; revealCorrect: boolean;
  aiGrades?: Record<number, AIGrade>; gradingOE?: boolean;
}> = ({ data, answers, setAns, locked, revealCorrect }) => (
  <>
    {data.true_or_false && data.true_or_false.length > 0 && (
      <DocSection color="indigo" heading="True or False">
        <p className="text-sm text-slate-500 -mt-2 mb-4 italic">Read each statement and tap True if it&apos;s correct, or False if it isn&apos;t.</p>
        <div className="space-y-3">
          {data.true_or_false.map((q, i) => (
            <TFQuestion key={i} q={q} idx={i} value={answers[`tf-${i}`]} onChange={(v) => setAns(`tf-${i}`, v)} locked={locked} reveal={revealCorrect} />
          ))}
        </div>
      </DocSection>
    )}
    {data.multiple_choice && data.multiple_choice.length > 0 && (
      <DocSection color="violet" heading="Multiple Choice">
        <p className="text-sm text-slate-500 -mt-2 mb-4 italic">Pick the one option that best answers the question.</p>
        <div className="space-y-3">
          {data.multiple_choice.map((q, i) => (
            <MCQuestion key={i} q={q} idx={i} value={answers[`mc-${i}`]} onChange={(v) => setAns(`mc-${i}`, v)} locked={locked} reveal={revealCorrect} />
          ))}
        </div>
      </DocSection>
    )}
    {data.fill_in_the_blank?.questions && data.fill_in_the_blank.questions.length > 0 && (
      <DocSection color="amber" heading="Fill in the Blank">
        <p className="text-sm text-slate-500 -mt-2 mb-4 italic">For each blank, open the dropdown and pick the word that completes the sentence.</p>
        <FIBSection data={data.fill_in_the_blank} answers={answers} setAns={setAns} locked={locked} reveal={revealCorrect} />
      </DocSection>
    )}
    {data.open_ended && data.open_ended.length > 0 && (
      <DocSection color="rose" heading="Open Ended">
        <p className="text-sm text-slate-500 -mt-2 mb-4 italic">Write your answer in your own words.</p>
        <div className="space-y-3">
          {data.open_ended.map((q, i) => (
            <OEQuestion key={i} q={q} idx={i} value={answers[`oe-${i}`]} onChange={(v) => setAns(`oe-${i}`, v)} locked={locked} reveal={revealCorrect} />
          ))}
        </div>
      </DocSection>
    )}
  </>
);

const SubmittableRunner: React.FC<{
  data: Exercise; savedAnswers: Answers; submittedAt?: string; score?: { correct: number; total: number };
  perfectAt?: string; submitLabel?: string;
  onChange: (answers: Answers, allAnswered: boolean) => void;
  onSubmit: (answers: Answers, score: { correct: number; total: number }) => void;
  onReview: () => void;
}> = ({ data, savedAnswers, submittedAt, score, perfectAt, submitLabel = 'Submit', onChange, onSubmit, onReview }) => {
  const [answers, setAnswers] = useState<Answers>(savedAnswers);
  const inReview = !!submittedAt;
  const allAnswered = isAllAnswered(data, answers);
  const isPerfect = !!score && (score.total === 0 || score.correct === score.total);

  useEffect(() => { if (!inReview) onChange(answers, allAnswered); }, [answers, allAnswered, inReview]); // eslint-disable-line react-hooks/exhaustive-deps

  const setAns = (k: string, v: any) => setAnswers(a => ({ ...a, [k]: v }));

  const handleSubmit = () => {
    const autoScore = gradeAnswers(data, answers);
    onSubmit(answers, autoScore);
  };

  return (
    <div>
      <QuestionBlocks data={data} answers={answers} setAns={setAns} locked={inReview} revealCorrect={inReview} />
      <div className="mt-8 flex justify-end">
        {!inReview && (
          <button disabled={!allAnswered} onClick={handleSubmit}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm">
            <Check size={16} /> {submitLabel}
          </button>
        )}
        {inReview && !isPerfect && !perfectAt && (
          <button onClick={onReview}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm">
            <RotateCcw size={16} /> I have reviewed
          </button>
        )}
      </div>
    </div>
  );
};

const AssessmentChecklist: React.FC<{
  items: string[]; ticks: Record<number, boolean>; completedAt?: string;
  onTick: (ticks: Record<number, boolean>) => void;
}> = ({ items, ticks, completedAt, onTick }) => (
  <DocSection color="rose" heading="Self-check">
    <p className="text-sm text-slate-500 -mt-2 mb-4 italic">Tick each one you can honestly say yes to.</p>
    <ul className="space-y-2">
      {items.map((it, i) => {
        const checked = !!ticks[i];
        return (
          <li key={i}>
            <button type="button" disabled={!!completedAt} onClick={() => onTick({ ...ticks, [i]: !checked })}
              className={`w-full text-left flex items-start gap-3 px-3 py-2.5 rounded-xl border-2 transition-all ${checked ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-slate-200 hover:border-indigo-300'}`}>
              {checked ? <CheckCircle2 className="text-emerald-600 mt-0.5 shrink-0" size={18} /> : <Circle className="text-slate-400 mt-0.5 shrink-0" size={18} />}
              <span className={`text-base ${checked ? 'text-emerald-900 font-bold' : 'text-slate-700'}`}>{applyTextFormat(it)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  </DocSection>
);

// ─────────────────────────────────────────────────────────────────────────────
// Math step-by-step components
// ─────────────────────────────────────────────────────────────────────────────

// Extracts a bare, usable image URL from values that may arrive wrapped as
// markdown links `[text](url)` and/or Google redirect links
// (`https://www.google.com/search?q=<real-url>&utm_source=gemini`).
export function cleanImageUrl(raw: string): string {
  if (!raw) return raw;
  let url = raw.trim();
  // Markdown link: prefer the destination inside (...)
  const md = url.match(/\[[^\]]*\]\(([^)]+)\)/);
  if (md) url = md[1].trim();
  // Google redirect wrapper: pull the real URL out of the q= param
  const g = url.match(/^https?:\/\/(?:www\.)?google\.[^/]+\/(?:url|search)\?(?:[^&]*&)*q=([^&]+)/i);
  if (g) {
    try { url = decodeURIComponent(g[1]); } catch { url = g[1]; }
  }
  // Strip any leftover stray brackets/whitespace
  return url.replace(/^[[(\s]+|[\])\s]+$/g, '').trim();
}

function normalizeStepValue(value: string | MathStepValue | undefined): NormalizedStepValue {
  if (!value) return { type: 'image', rows: [] };

  if (typeof value === 'string') {
    return { type: 'image', rows: [{ row_index: 1, row: [{ id: '__root', data: value, parent_id: null }] }] };
  }

  // Type is read case-insensitively ("Image" → image); a lone string content is one entry.
  const type = String(value.type ?? '').trim().toLowerCase() as NormalizedStepValue['type'];
  const content: any = typeof value.content === 'string' ? [value.content] : value.content;
  if (!content || content.length === 0) return { type, rows: [] };

  // Old format: string[]
  if (typeof content[0] === 'string') {
    const rows: ContentRow[] = (content as string[]).map((s, i) => ({
      row_index: i + 1,
      row: [{ id: `__item_${i}`, data: s, parent_id: i === 0 ? null : [{ id: `__item_${i - 1}` }] }],
    }));
    return { type, rows };
  }

  // Flat format: [{ id, parent_id, text }] — text field instead of row_index/row
  if (typeof content[0] === 'object' && 'text' in content[0]) {
    const rows: ContentRow[] = (content as any[]).map((item, i) => ({
      row_index: i + 1,
      row: [{ id: item.id ?? `__item_${i}`, data: item.text ?? '', parent_id: item.parent_id ?? null }],
    }));
    return { type, rows };
  }

  // ContentRow[] format: [{ row_index, row: CellItem[] }]
  const rows = (content as ContentRow[]).slice().sort((a, b) => a.row_index - b.row_index);
  return { type, rows };
}

const StepValueCell: React.FC<{
  type: 'image' | 'text' | 'equation';
  content: string;
  stepNum: number;
  pal: (typeof SLOT_PALETTES)[number];
  isRelay?: boolean;
}> = ({ type, content, stepNum, pal, isRelay }) => {
  const [imgError, setImgError] = useState(false);

  if (type === 'image') {
    return imgError ? (
      <div className="w-full flex flex-col items-center justify-center gap-2 bg-white py-6">
        <div className={`w-12 h-12 rounded-xl ${pal.pill} flex items-center justify-center shadow-md`}>
          <span className="text-white font-black text-xl">{stepNum}</span>
        </div>
        <ImageIcon size={14} className={`${pal.text} opacity-40`} />
        <p className={`text-[10px] font-bold text-center leading-tight ${pal.text} opacity-60`}>illustration</p>
      </div>
    ) : (
      <img
        src={cleanImageUrl(content)}
        alt={`Step ${stepNum}`}
        className="w-full object-contain bg-white"
        onError={() => setImgError(true)}
      />
    );
  }

  if (type === 'equation') {
    return (
      <div className="w-full flex items-center justify-center bg-white px-4 py-4">
        <LatexRenderer content={content} />
      </div>
    );
  }

  // Count pill markers — each pill pair = 2 markers (%Pill...% open + %Pill...% close)
  const pillMarkers = content.match(/%Pill(?:,[^%]+)?%/g) ?? [];
  const pillPairCount = Math.floor(pillMarkers.length / 2);

  // Single full-pill: entire content is exactly one pill
  const fullPillMatch = pillPairCount === 1
    ? content.trim().match(/^%Pill(?:,([^%]+))?%([\s\S]*?)%Pill(?:,[^%]+)?%$/)
    : null;

  if (fullPillMatch) {
    const pillColor = fullPillMatch[1];
    const innerText = fullPillMatch[2];
    return (
      <div className="w-full flex items-center justify-center bg-white p-3">
        <div
          className="w-fit max-w-full text-[1.1875rem] font-bold text-center leading-snug rounded-2xl px-3 py-2"
          style={pillColor ? { backgroundColor: pillColor, color: '#fff' } : { backgroundColor: '#e0e7ff', color: '#4338ca' }}
        >
          {applyTextFormat(innerText)}
        </div>
      </div>
    );
  }

  // Multi-pill: render pills inline, no outer wrapper border
  if (pillPairCount >= 2) {
    return (
      <div className="w-full flex items-center justify-center flex-wrap gap-1 bg-white px-3 py-3">
        <span className="text-[1.1875rem] font-bold leading-snug">
          {applyTextFormat(content)}
        </span>
      </div>
    );
  }

  return (
    <div className="w-full flex items-center justify-center bg-white px-3 py-3">
      <p className={`w-fit max-w-full text-[1.1875rem] font-bold text-center leading-snug break-words ${pal.text}`}>{applyTextFormat(content)}</p>
    </div>
  );
};

// ── insertRelays: ensures every parent_id points to the immediately preceding row.
// If a child's parent is 2+ rows above, relay (ghost) nodes are inserted at each
// intermediate row, forming a clean chain of adjacent-only connections.
function insertRelays(rows: ContentRow[]): ContentRow[] {
  const sorted = [...rows].sort((a, b) => a.row_index - b.row_index);

  const idToRowIndex = new Map<string, number>();
  const idToNode = new Map<string, ContentNode>();
  sorted.forEach(row => row.row.forEach(node => {
    idToRowIndex.set(node.id, row.row_index);
    idToNode.set(node.id, node);
  }));

  const resultMap = new Map<number, ContentNode[]>();
  sorted.forEach(row => resultMap.set(row.row_index, row.row.map(n => ({ ...n }))));

  sorted.forEach(childRow => {
    const childRowIndex = childRow.row_index;
    const prevRowIndex = childRowIndex - 1;

    childRow.row.forEach(child => {
      if (!child.parent_id || child.parent_id.length === 0) return;

      const newParentRefs: ParentRef[] = [];

      child.parent_id.forEach(pref => {
        const parentRowIndex = idToRowIndex.get(pref.id);
        if (parentRowIndex === undefined || parentRowIndex === prevRowIndex) {
          newParentRefs.push(pref);
          return;
        }

        // Build relay chain; exp_index travels only on the final hop (relay → child)
        let currentPid = pref.id;
        for (let ri = parentRowIndex + 1; ri <= prevRowIndex; ri++) {
          const relayId = `${pref.id}__relay_${ri}`;
          if (!resultMap.has(ri)) resultMap.set(ri, []);
          const rowNodes = resultMap.get(ri)!;

          if (!rowNodes.find(n => n.id === relayId)) {
            rowNodes.push({
              id: relayId,
              data: idToNode.get(pref.id)?.data ?? '',
              parent_id: [{ id: currentPid }], // no badge on intermediate hops
              isRelay: true,
            });
            idToRowIndex.set(relayId, ri);
          }
          currentPid = relayId;
        }
        // Final ref carries the original exp_index
        newParentRefs.push({ id: currentPid, exp_index: pref.exp_index });
      });

      const resultChild = resultMap.get(childRowIndex)?.find(n => n.id === child.id);
      if (resultChild) resultChild.parent_id = newParentRefs;
    });
  });

  return [...resultMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([row_index, row]) => ({ row_index, row }));
}

// ── TreeContent: measures every node, draws all connections in one SVG overlay.
// Handles split (1 parent → N children), merge (N parents → 1 child),
// and cross-row connections (parent_id pointing to any row above, not just adjacent).
const TreeContent: React.FC<{
  rows: ContentRow[];
  pal: (typeof SLOT_PALETTES)[number];
  stepNum: number;
  explanations?: ExplanationItem[];
  cellType?: 'text' | 'equation';
}> = ({ rows, pal, stepNum, explanations = [], cellType = 'text' }) => {
  const sorted = useMemo(() => insertRelays(rows), [rows]);

  const containerRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  type Popup = { expIndex: number; text: string; x: number; y: number };
  const [popup, setPopup] = useState<Popup | null>(null);

  useEffect(() => {
    if (!popup) return;
    const close = () => setPopup(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [popup]);

  const handleBadgeClick = useCallback((e: React.MouseEvent<HTMLSpanElement>, expIndex: number) => {
    e.stopPropagation();
    if (popup?.expIndex === expIndex) { setPopup(null); return; }
    const expl = explanations.find(ex => ex.exp_index === expIndex);
    if (!expl || !containerRef.current) return;
    const cRect = containerRef.current.getBoundingClientRect();
    const tRect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setPopup({ expIndex, text: expl.text, x: tRect.left + tRect.width / 2 - cRect.left, y: tRect.top - cRect.top });
  }, [popup, explanations]);

  type SvgPath = { d: string; arrowX: number; arrowY: number; expIndex?: number; midX: number; midY: number };
  const [svgState, setSvgState] = useState<{ w: number; h: number; paths: SvgPath[] }>({ w: 0, h: 0, paths: [] });

  const measure = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const cRect = container.getBoundingClientRect();
    const paths: SvgPath[] = [];
    const AH = 10;

    sorted.forEach(row => {
      row.row.forEach(child => {
        if (!child.parent_id || child.parent_id.length === 0) return;
        const childEl = nodeRefs.current.get(child.id);
        if (!childEl) return;
        const cR = childEl.getBoundingClientRect();
        const toX = cR.left + cR.width / 2 - cRect.left;
        const toY = cR.top - cRect.top;

        child.parent_id.forEach(pref => {
          const parentEl = nodeRefs.current.get(pref.id);
          if (!parentEl) return;
          const pR = parentEl.getBoundingClientRect();
          const fromX = pR.left + pR.width / 2 - cRect.left;
          const fromY = pR.bottom - cRect.top;

          const dy = toY - fromY;
          const ctrl = Math.max(20, dy * 0.45);
          const d = `M ${fromX},${fromY} C ${fromX},${fromY + ctrl} ${toX},${toY - ctrl} ${toX},${toY - AH}`;
          // Bezier midpoint at t=0.5; badge centered on the line
          const midX = (fromX + toX) / 2;
          const midY = (fromY + toY) / 2;
          paths.push({ d, arrowX: toX, arrowY: toY, expIndex: pref.exp_index, midX, midY });
        });
      });
    });

    setSvgState({ w: cRect.width, h: cRect.height, paths });
  }, [sorted]);

  // Measure before first paint to avoid flicker, then watch for resizes
  useLayoutEffect(() => {
    measure();
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(() => requestAnimationFrame(measure));
    ro.observe(container);
    return () => ro.disconnect();
  }, [measure]);

  const AW = 6; // arrowhead half-width
  const AH = 10;

  return (
    <div ref={containerRef} className={`relative w-full py-4 px-4 ${pal.text}`}>
      {/* Single SVG overlay — covers all rows and draws every connection */}
      {svgState.w > 0 && (
        <svg
          className="absolute inset-0 pointer-events-none"
          style={{ overflow: 'visible' }}
          width={svgState.w}
          height={svgState.h}
        >
          {svgState.paths.map(({ d, arrowX, arrowY }, i) => (
            <g key={i}>
              <path d={d} stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" />
              <polygon
                points={`${arrowX - AW},${arrowY - AH} ${arrowX + AW},${arrowY - AH} ${arrowX},${arrowY}`}
                fill="currentColor" stroke="none"
              />
            </g>
          ))}
        </svg>
      )}

      {/* exp_index badges — centered on each arrow line, clickable */}
      {svgState.paths.filter(p => p.expIndex != null).map((p, i) => (
        <span
          key={i}
          onClick={e => handleBadgeClick(e, p.expIndex!)}
          className={`absolute flex items-center justify-center w-8 h-8 rounded-full ${pal.pill} text-white text-sm font-black leading-none shadow-md cursor-pointer select-none transition-transform hover:scale-110 active:scale-95`}
          style={{ left: p.midX - 16, top: p.midY - 16 }}
        >
          {p.expIndex}
        </span>
      ))}

      {/* Explanation popup */}
      {popup && (
        <div
          onClick={e => e.stopPropagation()}
          className="absolute z-50 bg-white rounded-2xl shadow-2xl border border-slate-100 p-4 w-64"
          style={{ left: popup.x, top: popup.y - 12, transform: 'translate(-50%, -100%)' }}
        >
          <div className="flex items-start gap-2.5">
            <span className={`shrink-0 flex items-center justify-center w-6 h-6 rounded-full ${pal.pill} text-white text-[11px] font-black leading-none mt-0.5`}>
              {popup.expIndex}
            </span>
            <p className="text-sm text-slate-700 leading-snug">{popup.text}</p>
          </div>
          <div className="absolute left-1/2 -translate-x-1/2 bottom-0 translate-y-1/2 w-3 h-3 bg-white border-r border-b border-slate-100 rotate-45" />
        </div>
      )}

      {/* Rows — spaced apart so curves have room between them */}
      {sorted.map((rowData, rowIdx) => (
        <div
          key={rowData.row_index}
          className={`flex flex-row items-stretch justify-center gap-3 px-4${rowIdx < sorted.length - 1 ? ' mb-14' : ''}`}
        >
          {rowData.row.map(node => (
            <div
              key={node.id}
              ref={el => { el ? nodeRefs.current.set(node.id, el) : nodeRefs.current.delete(node.id); }}
              className="flex-1 min-w-0 flex flex-col"
            >
              <StepValueCell type={cellType} content={node.data} stepNum={stepNum} pal={pal} isRelay={node.isRelay} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Edit-mode plumbing (Tier 1: topic/bullets/explanation_points, Tier 2: example)
// Guided practice is intentionally NOT editable.
// ─────────────────────────────────────────────────────────────────────────────

type StepEditApi = {
  isEditMode: boolean;
  update: (path: (string | number)[], value: any) => void;
  uploadImage: (file: File) => Promise<string>;
};
const StepEditContext = React.createContext<StepEditApi>({
  isEditMode: false,
  update: () => {},
  uploadImage: async () => '',
});
const useStepEdit = () => React.useContext(StepEditContext);

const EDIT_INPUT_CLS =
  'w-full bg-amber-50/40 border border-dashed border-amber-300 rounded-lg px-2 py-1 outline-none focus:border-amber-500 focus:bg-amber-50 transition-colors text-slate-800';

const EditArea: React.FC<{ value: string; onChange: (v: string) => void; placeholder?: string; className?: string }> = ({ value, onChange, placeholder, className = '' }) => (
  <textarea
    value={value}
    onChange={e => onChange(e.target.value)}
    placeholder={placeholder}
    rows={Math.max(1, Math.ceil((value?.length ?? 0) / 60))}
    spellCheck={false}
    className={`${EDIT_INPUT_CLS} resize-y ${className}`}
  />
);

const EditLine: React.FC<{ value: string; onChange: (v: string) => void; placeholder?: string; className?: string }> = ({ value, onChange, placeholder, className = '' }) => (
  <input
    type="text"
    value={value}
    onChange={e => onChange(e.target.value)}
    placeholder={placeholder}
    spellCheck={false}
    className={`${EDIT_INPUT_CLS} ${className}`}
  />
);

// ---------- Edit-mode editors (Exercise / Assignment / Assessment) ----------

const EditFieldLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-1">{children}</p>
);

const ExerciseEditor: React.FC<{ data: Exercise; onChange: (next: Exercise) => void }> = ({ data, onChange }) => {
  const tf = data.true_or_false ?? [];
  const mc = data.multiple_choice ?? [];
  const fib = data.fill_in_the_blank ?? {};
  const fibQs = fib.questions ?? [];
  const wordBank = fib.word_bank ?? [];
  const patch = (p: Partial<Exercise>) => onChange({ ...data, ...p });
  const patchFib = (p: Partial<FIB>) => patch({ fill_in_the_blank: { ...fib, ...p } });

  return (
    <div className="space-y-8">
      {/* True / False */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-extrabold text-slate-700 uppercase tracking-wide">True / False</h3>
          <button onClick={() => patch({ true_or_false: [...tf, newLegacyQuestion()] })} className="text-xs font-bold text-indigo-600 hover:text-indigo-700">+ Add question</button>
        </div>
        <div className="space-y-4">
          {tf.map((q, i) => (
            <div key={i} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <EditFieldLabel>Question {i + 1}</EditFieldLabel>
                  <EditArea value={q.question} onChange={v => patch({ true_or_false: tf.map((x, j) => j === i ? { ...x, question: v } : x) })} />
                </div>
                <button onClick={() => patch({ true_or_false: tf.filter((_, j) => j !== i) })} className="text-slate-400 hover:text-rose-600 shrink-0 mt-6" title="Remove"><X size={16} /></button>
              </div>
              <div className="mt-2 flex gap-2">
                {['True', 'False'].map(opt => (
                  <button key={opt} onClick={() => patch({ true_or_false: tf.map((x, j) => j === i ? { ...x, answer: opt } : x) })}
                    className={`px-3 py-1.5 rounded-lg text-sm font-bold border-2 transition-colors ${String(q.answer).toLowerCase() === opt.toLowerCase() ? 'bg-emerald-50 border-emerald-400 text-emerald-700' : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'}`}>{opt}</button>
                ))}
              </div>
            </div>
          ))}
          {tf.length === 0 && <p className="text-sm text-slate-400 italic">No true/false questions.</p>}
        </div>
      </section>

      {/* Multiple choice */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-extrabold text-slate-700 uppercase tracking-wide">Multiple Choice</h3>
          <button onClick={() => patch({ multiple_choice: [...mc, newLegacyQuestion(true) as MC] })} className="text-xs font-bold text-indigo-600 hover:text-indigo-700">+ Add question</button>
        </div>
        <div className="space-y-4">
          {mc.map((q, i) => {
            const keys = Object.keys(q.options ?? {});
            const setQ = (patchQ: Partial<MC>) => patch({ multiple_choice: mc.map((x, j) => j === i ? { ...x, ...patchQ } : x) });
            return (
              <div key={i} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <EditFieldLabel>Question {i + 1}</EditFieldLabel>
                    <EditArea value={q.question} onChange={v => setQ({ question: v })} />
                  </div>
                  <button onClick={() => patch({ multiple_choice: mc.filter((_, j) => j !== i) })} className="text-slate-400 hover:text-rose-600 shrink-0 mt-6" title="Remove"><X size={16} /></button>
                </div>
                <p className="text-[11px] text-slate-400 mt-3 mb-1">Tap the circle to mark the correct answer.</p>
                <div className="space-y-2">
                  {keys.map(k => (
                    <div key={k} className="flex items-center gap-2">
                      <button onClick={() => setQ({ answer: k })} className="shrink-0" title="Mark correct">
                        {String(q.answer) === k ? <CheckCircle2 size={20} className="text-emerald-600" /> : <Circle size={20} className="text-slate-300 hover:text-slate-400" />}
                      </button>
                      <span className="font-bold uppercase text-slate-400 w-5 text-center shrink-0">{k}</span>
                      <div className="flex-1">
                        <EditLine value={q.options[k] ?? ''} onChange={v => setQ({ options: { ...q.options, [k]: v } })} />
                      </div>
                      <button onClick={() => {
                        const next = spliceResourceOptions({ mcqs: [q] }, ['mcqs', 0, 'options'], keys.indexOf(k));
                        if (next) setQ(next.mcqs[0]);
                      }} className="text-slate-400 hover:text-rose-600 shrink-0" title="Remove option"><X size={14} /></button>
                    </div>
                  ))}
                </div>
                <button disabled={keys.length >= 4} onClick={() => {
                  const nextKey = String.fromCharCode(97 + keys.length);
                  setQ({ options: { ...q.options, [nextKey]: '' } });
                }} className="mt-2 text-xs font-bold text-indigo-600 hover:text-indigo-700">+ Add option</button>
              </div>
            );
          })}
          {mc.length === 0 && <p className="text-sm text-slate-400 italic">No multiple-choice questions.</p>}
        </div>
      </section>

      {/* Fill in the blank */}
      <section>
        <h3 className="text-sm font-extrabold text-slate-700 uppercase tracking-wide mb-3">Fill in the Blank</h3>
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <EditFieldLabel>Word bank</EditFieldLabel>
              <button onClick={() => patchFib({ word_bank: [...wordBank, ''] })} className="text-xs font-bold text-indigo-600 hover:text-indigo-700">+ Add word</button>
            </div>
            <div className="flex flex-wrap gap-2">
              {wordBank.map((w, i) => (
                <div key={i} className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg pl-2">
                  <input value={w} onChange={e => patchFib({ word_bank: wordBank.map((x, j) => j === i ? e.target.value : x) })} className="bg-transparent outline-none text-sm py-1 w-24" />
                  <button onClick={() => patchFib({ word_bank: wordBank.filter((_, j) => j !== i) })} className="text-slate-400 hover:text-rose-600 pr-1.5"><X size={13} /></button>
                </div>
              ))}
              {wordBank.length === 0 && <p className="text-sm text-slate-400 italic">No words.</p>}
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <EditFieldLabel>Questions</EditFieldLabel>
              <button onClick={() => patchFib({ questions: [...fibQs, newLegacyQuestion()] })} className="text-xs font-bold text-indigo-600 hover:text-indigo-700">+ Add question</button>
            </div>
            <div className="space-y-4">
              {fibQs.map((q, i) => (
                <div key={i} className="border-t border-slate-100 pt-3 first:border-t-0 first:pt-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <p className="text-[11px] text-slate-400 mb-1">Use _______ to mark the blank.</p>
                      <EditArea value={q.question} onChange={v => patchFib({ questions: fibQs.map((x, j) => j === i ? { ...x, question: v } : x) })} />
                    </div>
                    <button onClick={() => patchFib({ questions: fibQs.filter((_, j) => j !== i) })} className="text-slate-400 hover:text-rose-600 shrink-0 mt-6" title="Remove"><X size={16} /></button>
                  </div>
                  <div className="mt-2">
                    <EditFieldLabel>Answer</EditFieldLabel>
                    <EditLine value={q.answer} onChange={v => patchFib({ questions: fibQs.map((x, j) => j === i ? { ...x, answer: v } : x) })} />
                  </div>
                </div>
              ))}
              {fibQs.length === 0 && <p className="text-sm text-slate-400 italic">No fill-in-the-blank questions.</p>}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

const AssessmentEditor: React.FC<{ items: string[]; onChange: (next: string[]) => void }> = ({ items, onChange }) => (
  <div className="space-y-3">
    {items.map((it, i) => (
      <div key={i} className="flex items-start gap-2">
        <span className="mt-2 text-slate-400 font-bold shrink-0">{i + 1}.</span>
        <div className="flex-1">
          <EditArea value={it} onChange={v => onChange(items.map((x, j) => j === i ? v : x))} />
        </div>
        <button onClick={() => onChange(items.filter((_, j) => j !== i))} className="mt-2 text-slate-400 hover:text-rose-600 shrink-0" title="Remove"><X size={16} /></button>
      </div>
    ))}
    {items.length === 0 && <p className="text-sm text-slate-400 italic">No self-check items.</p>}
    <button onClick={() => onChange([...items, ''])} className="text-xs font-bold text-indigo-600 hover:text-indigo-700">+ Add item</button>
  </div>
);

// URL text field + upload button, for editing an image value in a worked example.
const StepImageField: React.FC<{ url: string; onChange: (v: string) => void }> = ({ url, onChange }) => {
  const { uploadImage } = useStepEdit();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [viewing, setViewing] = useState(false);
  const cleaned = url ? cleanImageUrl(url) : '';
  const handle = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try { onChange(await uploadImage(file)); }
    catch (err) { console.error('Step image upload failed', err); alert('Image upload failed. Please try again.'); }
    finally { setUploading(false); }
  };
  return (
    <div className="flex items-center gap-2">
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.png,.jpg,.jpeg,.webp,.gif,.svg" onChange={handle} className="hidden" />
      {cleaned && (
        <button
          type="button"
          onClick={() => setViewing(true)}
          title="View image"
          className="w-8 h-8 rounded-lg overflow-hidden ring-1 ring-slate-200 bg-white shrink-0 hover:ring-amber-400 transition-shadow"
        >
          <img src={cleaned} alt="preview" className="w-full h-full object-cover" />
        </button>
      )}
      <input
        type="text"
        value={url}
        onChange={e => onChange(e.target.value)}
        placeholder="Image URL"
        className={`${EDIT_INPUT_CLS} flex-1 text-xs font-mono`}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg bg-slate-100 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-200 hover:text-amber-600 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-bold shrink-0 transition-colors"
      >
        {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />} Upload
      </button>
      {viewing && cleaned && createPortal(
        <div className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setViewing(false)}>
          <div className="relative max-w-3xl max-h-[85vh]" onClick={e => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setViewing(false)}
              aria-label="Close"
              className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-white text-slate-700 shadow-lg flex items-center justify-center hover:bg-slate-100"
            >
              <X size={18} />
            </button>
            <img src={cleaned} alt="Step image" className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl object-contain bg-white" />
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
};

// Small labeled wrapper used around editable groups in the worked example.
const EditGroup: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/30 p-3">
    <p className="text-[11px] font-black uppercase tracking-wider text-amber-600">{label}</p>
    {children}
  </div>
);

// Editable renderer for the polymorphic explanation/emphasis/warning fields.
// Preserves each item's shape: ExplanationItem[] edits `.text`, string[] edits
// each entry, a bare string edits as one field.
const EditableInfoList: React.FC<{ items: string | string[] | ExplanationItem[]; basePath: (string | number)[] }> = ({ items, basePath }) => {
  const { update } = useStepEdit();
  if (Array.isArray(items)) {
    const isStructured = items.length > 0 && items[0] !== null && typeof items[0] === 'object' && 'exp_index' in (items[0] as object);
    return (
      <div className="space-y-1.5">
        {isStructured
          ? (items as ExplanationItem[]).map((item, i) => (
              <EditArea key={i} value={item.text} onChange={v => update([...basePath, i, 'text'], v)} />
            ))
          : (items as string[]).map((line, i) => (
              <EditArea key={i} value={line} onChange={v => update([...basePath, i], v)} />
            ))
        }
      </div>
    );
  }
  return <EditArea value={items as string} onChange={v => update(basePath, v)} />;
};

// Editable renderer for a text/equation step value. Edits the leaf content
// strings in place while preserving the tree structure (ids, parent_id relays).
// Handles all three raw shapes normalizeStepValue accepts.
const StepValueTextEditor: React.FC<{ raw: any; valuePath: (string | number)[]; isEquation: boolean }> = ({ raw, valuePath, isEquation }) => {
  const { update } = useStepEdit();
  const mono = isEquation ? 'font-mono text-sm' : '';
  const content = raw?.content;
  if (!Array.isArray(content) || content.length === 0) {
    return <EditArea value={typeof raw === 'string' ? raw : ''} onChange={v => update(raw && typeof raw === 'object' ? [...valuePath, 'content'] : valuePath, raw && typeof raw === 'object' ? [v] : v)} className={mono} placeholder={isEquation ? 'LaTeX' : 'Text'} />;
  }
  // Old format: string[]
  if (typeof content[0] === 'string') {
    return (
      <div className="space-y-1.5">
        {(content as string[]).map((s, k) => (
          <EditArea key={k} value={s} onChange={v => update([...valuePath, 'content', k], v)} className={mono} />
        ))}
      </div>
    );
  }
  // Flat format: [{ id, parent_id, text }]
  if (typeof content[0] === 'object' && content[0] !== null && 'text' in content[0]) {
    return (
      <div className="space-y-1.5">
        {(content as any[]).map((it, k) => (
          <EditArea key={it.id ?? k} value={it.text ?? ''} onChange={v => update([...valuePath, 'content', k, 'text'], v)} className={mono} />
        ))}
      </div>
    );
  }
  // ContentRow[] tree: [{ row_index, row: [{ id, data, parent_id }] }]
  return (
    <div className="space-y-1.5">
      {(content as any[]).map((row, ri) =>
        (row?.row ?? []).map((node: any, ni: number) => (
          <EditArea key={node.id ?? `${ri}-${ni}`} value={node.data ?? ''} onChange={v => update([...valuePath, 'content', ri, 'row', ni, 'data'], v)} className={mono} />
        )),
      )}
    </div>
  );
};

const MathStepCard: React.FC<{ step: MathExampleStep; isLast: boolean; basePath?: (string | number)[] }> = ({ step, isLast, basePath = [] }) => {
  const pal = slotPalette(step.step_number - 1);
  const sv = normalizeStepValue(step.value);
  const { isEditMode, update } = useStepEdit();

  if (isEditMode) {
    const rawVal = step.value as any;
    const isImageVal =
      typeof rawVal === 'string' ||
      (rawVal && typeof rawVal === 'object' && String(rawVal.type).toLowerCase() === 'image');
    const imageEntries: { url: string; path: (string | number)[] }[] = typeof rawVal === 'string'
      ? [{ url: rawVal, path: [...basePath, 'value'] }]
      : isImageVal && Array.isArray(rawVal.content) ? rawVal.content.flatMap((entry: any, contentIndex: number) => {
        const contentPath = [...basePath, 'value', 'content', contentIndex];
        if (typeof entry === 'string') return [{ url: entry, path: contentPath }];
        if (entry && typeof entry.text === 'string') return [{ url: entry.text, path: [...contentPath, 'text'] }];
        return (entry?.row ?? []).map((box: any, boxIndex: number) => ({ url: box.data ?? '', path: [...contentPath, 'row', boxIndex, 'data'] }));
      }) : [];
    return (
      <div className="mb-4 rounded-2xl border-2 border-amber-200 bg-white overflow-hidden">
        <div className="bg-amber-50/60 px-4 py-2 flex items-center gap-2">
          <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full ${pal.pill} text-white font-black text-xs shrink-0`}>{step.step_number}</span>
          <EditLine value={step.title ?? ''} onChange={v => update([...basePath, 'title'], v)} placeholder="Step title" className="font-extrabold" />
        </div>
        <div className="p-4 space-y-3">
          {isImageVal ? (
            <EditGroup label="Image">
              {imageEntries.length > 0 ? (
                imageEntries.map((entry, index) => (
                  <StepImageField
                    key={index}
                    url={entry.url}
                    onChange={value => update(entry.path, value)}
                  />
                ))
              ) : (
                <StepImageField url="" onChange={v => update([...basePath, 'value'], { ...(rawVal && typeof rawVal === 'object' ? rawVal : {}), type: 'image', content: [v] })} />
              )}
            </EditGroup>
          ) : (
            <EditGroup label={rawVal && rawVal.type === 'equation' ? 'Equation (LaTeX)' : 'Text content'}>
              <StepValueTextEditor raw={rawVal} valuePath={[...basePath, 'value']} isEquation={String(rawVal?.type ?? '').toLowerCase() === 'equation'} />
            </EditGroup>
          )}
          {step.understand_this !== undefined && (
            <EditGroup label="Understand This"><EditArea value={step.understand_this ?? ''} onChange={v => update([...basePath, 'understand_this'], v)} /></EditGroup>
          )}
          {step.follow_this !== undefined && (
            <EditGroup label="Follow This"><EditableInfoList items={step.follow_this} basePath={[...basePath, 'follow_this']} /></EditGroup>
          )}
          {step.know_this !== undefined && (
            <EditGroup label="Know This"><EditableInfoList items={step.know_this} basePath={[...basePath, 'know_this']} /></EditGroup>
          )}
          {step.remember_this !== undefined && (
            <EditGroup label="Remember This"><EditableInfoList items={step.remember_this} basePath={[...basePath, 'remember_this']} /></EditGroup>
          )}
        </div>
      </div>
    );
  }

  // ── Reusable info block (description → warning) ─────────────────────────
  const renderInfoList = (items: string | string[] | ExplanationItem[]) => {
    if (Array.isArray(items)) {
      // New structured format: { exp_index, text }[]
      const isStructured = items.length > 0 && items[0] !== null && typeof items[0] === 'object' && 'exp_index' in (items[0] as object);
      return (
        <ol className="space-y-1">
          {isStructured
            ? (items as ExplanationItem[]).map(item => (
                <li key={item.exp_index} className="flex items-start gap-2">
                  <span className={`shrink-0 mt-0.5 w-6 h-6 rounded-full ${pal.pill} text-white text-[11px] font-black flex items-center justify-center leading-none`}>{item.exp_index}</span>
                  <p className="text-lg text-slate-600 leading-relaxed">{applyTextFormat(item.text)}</p>
                </li>
              ))
            : (items as string[]).map((line, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className={`shrink-0 mt-0.5 w-6 h-6 rounded-full ${pal.pill} text-white text-[11px] font-black flex items-center justify-center leading-none`}>{i + 1}</span>
                  <p className="text-lg text-slate-600 leading-relaxed">{applyTextFormat(line)}</p>
                </li>
              ))
          }
        </ol>
      );
    }
    return (
      <p className="text-lg text-slate-600 leading-relaxed">{applyTextFormat(items as string)}</p>
    );
  };

  // Shared simple arrow for image/equation sequential display
  const SimpleArrow = () => (
    <div className={`shrink-0 flex items-center justify-center py-1 ${pal.text}`}>
      <svg width="52" height="36" viewBox="0 0 52 36" fill="none">
        <line x1="26" y1="1" x2="26" y2="22" stroke="currentColor" strokeWidth="7" strokeLinecap="round"/>
        <path d="M8 16 L26 34 L44 16" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
      </svg>
    </div>
  );

  const InfoPane: React.FC<{ className?: string }> = ({ className = '' }) => (
    <div className={`space-y-3 ${className}`}>
      {step.understand_this && (
        <div className="space-y-1">
          <p className={`text-sm font-black uppercase tracking-widest ${pal.text}`}>Understand this:</p>
          <div className={`h-px ${pal.divider}`} />
          <p className="text-lg text-slate-600 leading-relaxed">{applyTextFormat(step.understand_this)}</p>
        </div>
      )}
      {step.follow_this && (
        <div className="space-y-1">
          <p className={`text-sm font-black uppercase tracking-widest ${pal.text}`}>Follow this:</p>
          <div className={`h-px ${pal.divider}`} />
          {renderInfoList(step.follow_this)}
        </div>
      )}
      {step.know_this && (
        <div className="space-y-1">
          <p className={`text-sm font-black uppercase tracking-widest ${pal.text}`}>Know this:</p>
          <div className={`h-px ${pal.divider}`} />
          {renderInfoList(step.know_this)}
        </div>
      )}
      {step.remember_this && (
        <div className="space-y-1">
          <p className={`text-sm font-black uppercase tracking-widest ${pal.text}`}>Remember this:</p>
          <div className={`h-px ${pal.divider}`} />
          {renderInfoList(step.remember_this)}
        </div>
      )}
    </div>
  );

  return (
    <div>
      <div className={`rounded-2xl border-2 ${pal.border} overflow-hidden`}>

        {/* Row 1 — Header */}
        <div className="bg-white px-4 py-3 flex items-center gap-3">
          <span className={`inline-flex items-center justify-center w-8 h-8 rounded-full ${pal.pill} text-white font-black text-sm shrink-0`}>
            {step.step_number}
          </span>
          <p className={`font-extrabold text-lg ${pal.text}`}>{applyTextFormat(step.title)}</p>
        </div>

        {/* Row 2 — Value content */}
        {sv.rows.length > 0 && (
          <div className={`border-t-2 ${pal.border} bg-white`}>
            {sv.type === 'text' ||
            (sv.type === 'equation' &&
              sv.rows.some(
                r =>
                  r.row.length > 1 ||
                  r.row.some(
                    n =>
                      Array.isArray(n.parent_id) &&
                      n.parent_id.length > 0 &&
                      !String(n.id).startsWith('__item_'),
                  ),
              )) ? (
              <TreeContent rows={sv.rows} pal={pal} stepNum={step.step_number} cellType={sv.type}
                explanations={Array.isArray(step.follow_this) ? step.follow_this as ExplanationItem[] : []} />
            ) : (
              <div className="flex flex-col items-center py-4 gap-0 bg-white">
                {sv.rows.flatMap(r => r.row).map((node, idx) => (
                  <React.Fragment key={node.id}>
                    {idx > 0 && <SimpleArrow />}
                    <div className="w-full max-w-md mx-auto">
                      {sv.type === 'image' && idx === 0 && stepAnnotations(step).length > 0
                        ? <AnnotatedStepImage src={cleanImageUrl(node.data)} pins={stepAnnotations(step)} pal={pal} />
                        : <StepValueCell type={sv.type} content={node.data} stepNum={step.step_number} pal={pal} />}
                    </div>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Row 3 — Info pane */}
        <div className={`border-t-2 ${pal.border} bg-white`}>
          <InfoPane className="p-4" />
        </div>

      </div>

      {/* Connector to next step */}
      {!isLast && (
        <div className="flex justify-center py-1.5">
          <div className="flex flex-col items-center">
            <div className="w-px h-3 bg-slate-300" />
            <ArrowRight size={16} className="text-slate-400 rotate-90" />
            <div className="w-px h-3 bg-slate-300" />
          </div>
        </div>
      )}
    </div>
  );
};

// ─── Image annotations ──────────────────────────────────────────────────────
// value.annotations: [{ exp_index, col, row }] — each pin marks where one explanation applies on the
// image. Same dot grid as the Read pins / Engine JSON editor: 40 × 28, or 28 × 40 for a portrait image.
// Stored as { position: { col, row }, reference: { cols, rows }, exp_index } — the reference is the
// grid (total cols × total rows) the position was placed on. Older { col, row } pins still read.
type ImagePin = { exp_index?: number; col: number; row: number; cols?: number; rows?: number };
export const readPin = (a: any): ImagePin | null => {
  if (!a || typeof a !== 'object') return null;
  const col = Number(a.position?.col ?? a.col), row = Number(a.position?.row ?? a.row);
  if (!(col > 0 && row > 0)) return null;
  const cols = Number(a.reference?.cols), rows = Number(a.reference?.rows);
  return { exp_index: a.exp_index == null ? undefined : Number(a.exp_index), col, row, ...(cols > 1 && rows > 1 ? { cols, rows } : {}) };
};
export const readPins = (v: any): ImagePin[] => (Array.isArray(v) ? v.map(readPin).filter(Boolean) as ImagePin[] : []);
const stepAnnotations = (step: any): ImagePin[] => readPins(step?.value?.annotations);
export const pinPos = (n: number, count: number) => 1 + ((n - 1) / (count - 1)) * 98;
export const pinGrid = (portrait: boolean) => (portrait ? { cols: 28, rows: 40 } : { cols: 40, rows: 28 });

// Only the numbers, at their positions — learners match them to the "Follow this" points themselves.
const AnnotatedStepImage: React.FC<{ src: string; pins: ImagePin[]; pal: { pill: string } }> = ({ src, pins, pal }) => {
  const [portrait, setPortrait] = useState(false);
  const [failed, setFailed] = useState(false);
  const { cols, rows } = pinGrid(portrait);
  if (failed) return <div className="flex items-center justify-center gap-2 bg-white py-8 text-slate-400"><ImageIcon size={18} /><span className="text-sm font-bold">Image unavailable</span></div>;
  return (
    <div className="relative w-full bg-white">
      <img src={src} alt="" className="block w-full object-contain" onError={() => setFailed(true)}
        onLoad={(e) => setPortrait(e.currentTarget.naturalHeight > e.currentTarget.naturalWidth)} />
      {pins.map((a, i) => (
        <span key={i} aria-hidden
          style={{ left: `${pinPos(a.col, a.cols ?? cols)}%`, top: `${pinPos(a.row, a.rows ?? rows)}%` }}
          className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 grid place-items-center w-7 h-7 rounded-full ${pal.pill} text-white text-xs font-black ring-[3px] ring-white shadow-lg`}>
          {a.exp_index ?? i + 1}
        </span>
      ))}
    </div>
  );
};

// ─── Problem format renderers ───────────────────────────────────────────────

type ProblemPayload =
  | { format: 'text';     content: string }
  | { format: 'equation'; content: string }
  | { format: 'image';    content: string; alt?: string };

const LATEX_PATTERN = /\\|\$\$?/;

const IMG_URL = /^(data:image\/|https?:\/\/\S+\.(png|jpe?g|gif|webp|svg|avif|bmp)(\?\S*)?$)/i;
const firstStr = (c: any): string => {
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return firstStr(c.find((x) => firstStr(x)) ?? '');
  if (c && typeof c === 'object') return firstStr(c.url ?? c.src ?? c.imageUrl ?? c.image_url ?? c.content ?? c.data ?? '');
  return c == null ? '' : String(c);
};

/** Shared by the cartridge and the Engine preview so both read problems identically. */
export function toProblemPayload(problem: any): ProblemPayload {
  if (problem && typeof problem === 'object') {
    const fmt = String(problem.format ?? problem.type ?? '').trim().toLowerCase();
    const content = firstStr(problem.content ?? problem.url ?? problem.imageUrl ?? problem.image_url);
    if (/^(image|img|picture|photo)$/.test(fmt) || (!fmt && IMG_URL.test(cleanImageUrl(content))))
      return { format: 'image', content: cleanImageUrl(content), alt: problem.alt };
    if (fmt === 'latex' || fmt === 'equation') return { format: 'equation', content };
    return { format: 'text', content };
  }
  problem = problem == null ? '' : String(problem);
  if (IMG_URL.test(cleanImageUrl(problem))) return { format: 'image', content: cleanImageUrl(problem) };
  {
    return LATEX_PATTERN.test(problem)
      ? { format: 'equation', content: problem }
      : { format: 'text',     content: problem };
  }
}

// ── LaTeX pre-processor ───────────────────────────────────────────────────────
// Normalises LaTeX so it passes through KaTeX / MathJax without crashing.
// Strips constructs neither browser renderer supports:
//   • @{...}   – inter-column spacing specs in array column definitions
//   • \noalign{...} – vertical spacing between rows (not supported in web renderers)
function skipBraceGroup(input: string, start: number): number {
  let i = start;
  let depth = 0;
  while (i < input.length) {
    if (input[i] === '{') depth++;
    else if (input[i] === '}') { depth--; if (depth === 0) return i + 1; }
    i++;
  }
  return i;
}

function preprocessLatex(input: string): string {
  let out = '';
  let i = 0;
  while (i < input.length) {
    // Strip @{...} column separators
    if (input[i] === '@' && input[i + 1] === '{') {
      i = skipBraceGroup(input, i + 1); // skip @{...}
    }
    // Strip \noalign{...}
    else if (input.startsWith('\\noalign', i)) {
      i += 8; // skip \noalign
      while (i < input.length && input[i] === ' ') i++; // skip spaces
      if (input[i] === '{') i = skipBraceGroup(input, i);
    }
    else {
      out += input[i++];
    }
  }
  return out;
}

// ── MathJax singleton loader ──────────────────────────────────────────────────
let _mjPromise: Promise<void> | null = null;

function ensureMathJax(): Promise<void> {
  if (_mjPromise) return _mjPromise;
  _mjPromise = new Promise<void>((resolve, reject) => {
    if ((window as any).MathJax?.tex2svgPromise) { resolve(); return; }
    (window as any).MathJax = {
      svg: { fontCache: 'global' },
      startup: {
        typeset: false,
        ready() {
          (window as any).MathJax.startup.defaultReady();
          resolve();
        },
      },
    };
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-svg.js';
    s.async = true;
    s.onerror = () => { _mjPromise = null; reject(new Error('MathJax failed to load')); };
    document.head.appendChild(s);
  });
  return _mjPromise;
}

// ── KaTeX → MathJax fallback ──────────────────────────────────────────────────
const LatexRenderer: React.FC<{ content: string }> = ({ content }) => {
  const processed = useMemo(() => preprocessLatex(content), [content]);

  // null = KaTeX failed, undefined = still loading KaTeX
  const [katexHtml, setKatexHtml] = useState<string | null | undefined>(undefined);
  const [mjSvg, setMjSvg] = useState<string | null>(null);
  const [mjLoading, setMjLoading] = useState(false);
  const [mjFailed, setMjFailed] = useState(false);

  // 1️⃣ Dynamically import KaTeX and try to render
  useEffect(() => {
    let cancelled = false;
    setKatexHtml(undefined);
    import('katex').then(({ default: katex }) => {
      if (cancelled) return;
      try {
        const html = katex.renderToString(processed, {
          displayMode: true,
          throwOnError: true,
          trust: false,
          output: 'html',
        });
        setKatexHtml(html);
      } catch {
        setKatexHtml(null); // signal: KaTeX failed, try MathJax
      }
    }).catch(() => {
      if (!cancelled) setKatexHtml(null);
    });
    return () => { cancelled = true; };
  }, [processed]);

  // 2️⃣ KaTeX failed → load MathJax and extract the clean SVG
  useEffect(() => {
    if (katexHtml !== null) return;
    let cancelled = false;
    setMjLoading(true);
    setMjFailed(false);
    ensureMathJax()
      .then(async () => {
        const node: HTMLElement = await (window as any).MathJax.tex2svgPromise(processed, { display: true });
        const svg = node.querySelector('svg');
        if (!cancelled) {
          if (svg) {
            svg.removeAttribute('style');
            svg.style.maxWidth = '100%';
            svg.style.display  = 'block';
            setMjSvg(svg.outerHTML);
          } else {
            setMjFailed(true);
          }
          setMjLoading(false);
        }
      })
      .catch(() => { if (!cancelled) { setMjFailed(true); setMjLoading(false); } });
    return () => { cancelled = true; };
  }, [processed, katexHtml]);

  // KaTeX still loading
  if (katexHtml === undefined) {
    return (
      <div className="flex justify-center py-3">
        <span className="text-sm text-slate-400 animate-pulse font-medium">Rendering equation…</span>
      </div>
    );
  }

  // KaTeX success
  if (katexHtml !== null) {
    return (
      <div className="flex justify-center w-full" style={{ fontSize: '1.15rem' }}
        dangerouslySetInnerHTML={{ __html: katexHtml }} />
    );
  }

  // MathJax loading
  if (mjLoading) {
    return (
      <div className="flex justify-center py-3">
        <span className="text-sm text-slate-400 animate-pulse font-medium">Rendering equation…</span>
      </div>
    );
  }

  // MathJax success
  if (mjSvg) {
    return (
      <div className="flex justify-center w-full" style={{ fontSize: '1.15rem' }}
        dangerouslySetInnerHTML={{ __html: mjSvg }} />
    );
  }

  // Both failed — show raw LaTeX
  return (
    <pre className="text-sm text-slate-500 font-mono whitespace-pre-wrap text-center overflow-x-auto px-4">
      {content}
    </pre>
  );
};

const ProblemRenderer: React.FC<{ problem: string | MathProblem; compact?: boolean }> = ({ problem, compact }) => {
  const [imgError, setImgError] = useState(false);
  const payload = toProblemPayload(problem);

  switch (payload.format) {
    case 'equation':
      return <LatexRenderer content={payload.content} />;

    case 'image':
      return (
        <div className="flex justify-center">
          <div
            className="rounded-xl border-2 border-indigo-200 overflow-hidden bg-indigo-50"
            style={{ maxWidth: 360, width: '100%' }}
          >
            {!imgError ? (
              <img
                src={payload.content}
                alt={payload.alt ?? 'Problem illustration'}
                className="w-full object-contain"
                onError={() => setImgError(true)}
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 p-8 text-indigo-400">
                <ImageIcon size={32} />
                <p className="text-sm font-bold text-center">{payload.alt ?? 'Image unavailable'}</p>
              </div>
            )}
          </div>
        </div>
      );

    case 'text':
    default:
      return (
        <p className={compact
          ? 'text-base font-semibold text-blue-700 leading-relaxed text-center'
          : 'text-xl font-bold text-blue-700 leading-relaxed text-center max-w-2xl mx-auto'}>
          {applyTextFormat(payload.content)}
        </p>
      );
  }
};

// ────────────────────────────────────────────────────────────────────────────

export const MathExampleView: React.FC<{ example: MathExample; basePath?: (string | number)[] }> = ({ example, basePath = [] }) => {
  const { isEditMode, update } = useStepEdit();

  if (isEditMode) {
    const problem = example.problem as any;
    const problemIsObj = problem && typeof problem === 'object';
    const problemIsImage = problemIsObj && toProblemPayload(problem).format === 'image';
    const summary = example.summary as any;
    const summaryIsObj = summary && typeof summary === 'object';
    return (
      <div className="space-y-3">
        <EditGroup label={`Problem${problemIsImage ? ' (image)' : ''}`}>
          {problemIsImage ? (
            <StepImageField url={problem.content ?? ''} onChange={v => update([...basePath, 'problem', 'content'], v)} />
          ) : problemIsObj ? (
            <EditArea value={problem.content ?? ''} onChange={v => update([...basePath, 'problem', 'content'], v)} />
          ) : (
            <EditArea value={(problem as string) ?? ''} onChange={v => update([...basePath, 'problem'], v)} />
          )}
        </EditGroup>

        {example.summary !== undefined && (
          <EditGroup label="Summary">
            {summaryIsObj ? (
              <div className="space-y-1.5">
                <EditArea value={summary.intro ?? ''} onChange={v => update([...basePath, 'summary', 'intro'], v)} placeholder="Intro" />
                {(summary.summary_points ?? []).map((pt: string, i: number) => (
                  <EditArea key={i} value={pt} onChange={v => update([...basePath, 'summary', 'summary_points', i], v)} />
                ))}
              </div>
            ) : (
              <EditArea value={(summary as string) ?? ''} onChange={v => update([...basePath, 'summary'], v)} />
            )}
          </EditGroup>
        )}

        {example.final_answer !== undefined && (
          <EditGroup label="Final answer">
            <EditLine value={example.final_answer ?? ''} onChange={v => update([...basePath, 'final_answer'], v)} />
          </EditGroup>
        )}

        {example.steps.length > 0 && (
          <div className="space-y-0">
            {example.steps.map((step, i) => (
              <MathStepCard key={i} step={step} isLast={i === example.steps.length - 1} basePath={[...basePath, 'steps', i]} />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Problem — rendered by format */}
      <ProblemRenderer problem={example.problem} />

      {/* Summary + final answer + step intro */}
      <ol className="space-y-1.5 list-none pl-2">
        {example.summary && (
          <li className="flex items-start gap-2.5">
            <span className="shrink-0 mt-0.5 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-black flex items-center justify-center">A</span>
            {typeof example.summary === 'string' ? (
              <p className="text-lg text-slate-700 leading-relaxed text-justify">{applyTextFormat(example.summary)}</p>
            ) : (
              <div className="space-y-1.5">
                <p className="text-lg text-slate-700 leading-relaxed text-justify">{applyTextFormat(example.summary.intro)}</p>
                <ul className="pl-4 space-y-1.5">
                  {example.summary.summary_points.map((pt, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="shrink-0 mt-0.5 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-black flex items-center justify-center">{i + 1}</span>
                      <p className="text-lg text-slate-700 leading-relaxed">{applyTextFormat(pt)}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </li>
        )}
        {example.final_answer && (
          <li className="flex items-start gap-2.5">
            <span className="shrink-0 mt-0.5 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-black flex items-center justify-center">B</span>
            <p className="text-lg text-slate-700 leading-relaxed">
              The final answer is <span className="font-extrabold text-blue-600">{applyTextFormat(example.final_answer)}</span>.
            </p>
          </li>
        )}
        {example.steps.length > 0 && (
          <li className="flex items-start gap-2.5">
            <span className="shrink-0 mt-0.5 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-black flex items-center justify-center">C</span>
            <p className="text-lg text-slate-700 leading-relaxed">{"Now let's walk through each step below."}</p>
          </li>
        )}
      </ol>

      {/* Step cards */}
      {example.steps.length > 0 && (
        <div className="space-y-0">
          {example.steps.map((step, i) => (
            <MathStepCard key={i} step={step} isLast={i === example.steps.length - 1} />
          ))}
        </div>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Math guided practice
// ─────────────────────────────────────────────────────────────────────────────

const MathWordChips: React.FC<{
  options: Record<string, string>;
  picked?: string;
  result: 'none' | 'wrong' | 'correct';
  answer: string;
  onPick: (k: string) => void;
}> = ({ options, picked, result, answer, onPick }) => (
  <div className="flex flex-col gap-2">
    {Object.entries(options ?? {}).map(([k, v]) => {
      const isPicked = picked === k;
      const isCorrect = k.toLowerCase() === (answer ?? '').toLowerCase();
      let cls = 'border-slate-200 bg-white text-slate-700 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800';
      if (result === 'correct') {
        cls = isCorrect
          ? 'border-emerald-500 bg-emerald-50 text-emerald-800 cursor-default'
          : 'border-slate-100 bg-slate-50 text-slate-300 cursor-default';
      } else if (result === 'wrong' && isPicked) {
        cls = 'border-rose-400 bg-rose-50 text-rose-700';
      } else if (isPicked) {
        cls = 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-200';
      }
      return (
        <button key={k} disabled={result === 'correct'} onClick={() => onPick(k)}
          className={`w-full px-4 py-2.5 rounded-full border-2 text-sm font-bold transition-all text-left ${cls}`}>
          {applyTextFormat(v)}
          {result === 'correct' && isCorrect && <Check size={12} className="inline ml-1.5 -mt-0.5" />}
        </button>
      );
    })}
  </div>
);

const MathAnswerSlot: React.FC<{
  picked?: string;
  options: Record<string, string>;
  result: 'none' | 'wrong' | 'correct';
  onSubmit: () => void;
  wrong: boolean;
}> = ({ picked, options, result, onSubmit, wrong }) => {
  if (result === 'correct') return null;
  return (
    <div className="mt-4 space-y-2">
      <p className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">Your answer</p>
      <div className="flex items-center gap-2">
        <div className={`flex-1 h-11 rounded-xl border-2 border-dashed flex items-center px-4 transition-all ${
          picked ? wrong ? 'border-rose-300 bg-rose-50' : 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-slate-50'
        }`}>
          {picked
            ? <span className={`text-sm font-extrabold ${wrong ? 'text-rose-700' : 'text-emerald-800'}`}>{applyTextFormat(options?.[picked] ?? '')}</span>
            : <span className="text-sm text-slate-400 italic">Tap a word above to select it…</span>
          }
        </div>
        <button disabled={!picked} onClick={onSubmit}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-sm font-extrabold inline-flex items-center gap-1.5 shrink-0 transition-colors shadow-sm">
          <Check size={14} /> Check Answer
        </button>
      </div>
      {wrong && (
        <p className="text-sm text-rose-600 font-bold flex items-center gap-1.5">
          <XCircle size={13} /> Not quite — try a different word!
        </p>
      )}
    </div>
  );
};

const MathGuidedPracticeItem: React.FC<{ item: MathGPItem; onComplete?: () => void }> = ({ item, onComplete }) => {
  const steps = item.steps ?? [];
  const [currentStep, setCurrentStep] = useState(0);
  const [mainPick, setMainPick] = useState<string | undefined>();
  const [mainWrong, setMainWrong] = useState(false);
  const [mainCorrect, setMainCorrect] = useState(false);
  const [showCyu, setShowCyu] = useState(false);
  const [cyuPick, setCyuPick] = useState<string | undefined>();
  const [cyuWrong, setCyuWrong] = useState(false);
  const [cyuCorrect, setCyuCorrect] = useState(false);
  const [done, setDone] = useState(false);

  if (steps.length === 0) return null;

  const step = steps[Math.min(currentStep, steps.length - 1)];
  const cyu = step.check_your_understanding?.[0];
  const isLastStep = currentStep === steps.length - 1;

  const advanceStep = () => {
    if (isLastStep) {
      setDone(true);
      onComplete?.();
    } else {
      setCurrentStep(s => s + 1);
      setMainPick(undefined);
      setMainWrong(false);
      setMainCorrect(false);
      setShowCyu(false);
      setCyuPick(undefined);
      setCyuWrong(false);
      setCyuCorrect(false);
    }
  };

  const handleMainCheck = () => {
    if (!mainPick) return;
    const correct = mainPick.toLowerCase() === (step.user_interaction?.answer ?? '').toLowerCase();
    if (correct) {
      setMainWrong(false);
      setMainCorrect(true);
    } else {
      setMainWrong(true);
      setTimeout(() => { setMainPick(undefined); setMainWrong(false); }, 1000);
    }
  };

  const handleCyuCheck = () => {
    if (!cyuPick || !cyu) return;
    const correct = cyuPick.toLowerCase() === cyu.answer.toLowerCase();
    if (correct) {
      setCyuWrong(false);
      setCyuCorrect(true);
    } else {
      setCyuWrong(true);
      setTimeout(() => { setCyuPick(undefined); setCyuWrong(false); }, 1000);
    }
  };

  return (
    <div className="space-y-5">
      {/* Problem display — plain text, no container */}
      {item.problem
        ? <ProblemRenderer problem={item.problem} />
        : item.question
          ? <p className="text-xl font-bold text-blue-700 leading-relaxed text-center max-w-2xl mx-auto">{applyTextFormat(item.question)}</p>
          : null}
      <ImgBlock src={imgOf(item)} className="max-w-2xl mx-auto" />

      {/* Intro points: comment + first step's explanation items */}
      {(item.comment || (steps[0]?.explanation && (typeof steps[0].explanation === 'string' ? steps[0].explanation : (steps[0].explanation as ExplanationItem[]).length > 0))) && (
        <ol className="space-y-1.5 pl-2">
          {item.comment && (
            <li className="flex items-start gap-3">
              <span className="shrink-0 mt-0.5 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-black flex items-center justify-center">1</span>
              <p className="text-lg text-slate-700 leading-relaxed">{applyTextFormat(item.comment)}</p>
            </li>
          )}
          {steps[0]?.explanation && Array.isArray(steps[0].explanation)
            ? (steps[0].explanation as ExplanationItem[]).map((exItem, i) => (
                <li key={exItem.exp_index} className="flex items-start gap-3">
                  <span className="shrink-0 mt-0.5 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-black flex items-center justify-center">{item.comment ? i + 2 : i + 1}</span>
                  <p className="text-lg text-slate-700 leading-relaxed">{applyTextFormat(exItem.text)}</p>
                </li>
              ))
            : steps[0]?.explanation && typeof steps[0].explanation === 'string'
              ? (
                <li className="flex items-start gap-3">
                  <span className="shrink-0 mt-0.5 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-black flex items-center justify-center">{item.comment ? 2 : 1}</span>
                  <p className="text-lg text-slate-700 leading-relaxed">{applyTextFormat(steps[0].explanation as string)}</p>
                </li>
              )
              : null}
        </ol>
      )}

      {!done && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 pt-4 pb-2 flex items-center gap-2">
            <p className="text-sm font-black uppercase tracking-wider text-indigo-600">
              {showCyu ? 'Check Your Understanding' : <>Step {step.step_number}: {applyTextFormat(step.title)}</>}
            </p>
            <div className="flex-1 h-px bg-slate-200" />
            <span className="text-xs text-slate-400 font-bold">{currentStep + 1} / {steps.length}</span>
          </div>

          <div className="p-4 space-y-4">
            {/* Interactive area */}
            <div className="overflow-hidden">
              <AnimatePresence mode="wait">

                {/* Phase 1 — Question */}
                {!mainCorrect && (
                  <motion.div key="question"
                    initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -40, opacity: 0 }}
                    transition={{ duration: 0.25 }} className="space-y-3">
                    <div className="flex items-start gap-2.5">
                      <span className="shrink-0 mt-0.5 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-black flex items-center justify-center">Q</span>
                      <p className="text-base font-bold text-emerald-600 leading-relaxed">{applyTextFormat(step.user_interaction?.question ?? '')}</p>
                      <ImgBlock src={imgOf(step.user_interaction)} />
                    </div>
                    <MathWordChips
                      options={step.user_interaction?.options ?? {}}
                      picked={mainPick}
                      result={mainWrong ? 'wrong' : 'none'}
                      answer={step.user_interaction?.answer ?? ''}
                      onPick={setMainPick}
                    />
                    <MathAnswerSlot
                      picked={mainPick}
                      options={step.user_interaction?.options ?? {}}
                      result={mainWrong ? 'wrong' : 'none'}
                      onSubmit={handleMainCheck}
                      wrong={mainWrong}
                    />
                  </motion.div>
                )}

                {/* Phase 2 — Result */}
                {mainCorrect && !showCyu && (
                  <motion.div key="result"
                    initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -40, opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-3">
                    {/* highlighted_target shown as an equation result box */}
                    <div className="rounded-lg bg-white border-2 border-emerald-300 px-4 py-3 text-center">
                      <p className="text-2xl font-black text-emerald-800 tracking-wide font-mono">{applyTextFormat(step.result.highlighted_target)}</p>
                    </div>
                    <p className="text-sm text-emerald-700 font-bold flex items-center gap-1.5">
                      <Check size={13} className="shrink-0" /> {applyTextFormat(step.result.comment)}
                    </p>
                    <div className="flex justify-end">
                      <button onClick={cyu ? () => setShowCyu(true) : advanceStep}
                        className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold inline-flex items-center gap-1.5 transition-colors">
                        Next <ArrowRight size={14} />
                      </button>
                    </div>
                  </motion.div>
                )}

                {/* Phase 3 — Check Your Understanding */}
                {showCyu && cyu && (
                  <motion.div key="cyu"
                    initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -40, opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="rounded-lg bg-indigo-50 border border-indigo-200 p-4 space-y-4">
                    <p className="text-base font-extrabold text-slate-900">{applyTextFormat(cyu.question)}</p>
                    <ImgBlock src={imgOf(cyu)} />
                    {!cyuCorrect && (
                      <>
                        <MathWordChips
                          options={cyu.options ?? {}}
                          picked={cyuPick}
                          result={cyuWrong ? 'wrong' : 'none'}
                          answer={cyu.answer}
                          onPick={setCyuPick}
                        />
                        <MathAnswerSlot
                          picked={cyuPick}
                          options={cyu.options ?? {}}
                          result={cyuWrong ? 'wrong' : 'none'}
                          onSubmit={handleCyuCheck}
                          wrong={cyuWrong}
                        />
                      </>
                    )}
                    {cyuCorrect && (
                      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
                        <p className="text-sm text-emerald-700 font-bold flex items-center gap-1.5">
                          <Check size={13} className="shrink-0" /> Correct! Great work.
                        </p>
                        <div className="flex justify-end">
                          <button onClick={advanceStep}
                            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-sm font-extrabold inline-flex items-center gap-1.5 transition-colors">
                            {isLastStep ? 'See Final Answer' : 'Next Step'} <ArrowRight size={14} />
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </motion.div>
                )}

              </AnimatePresence>
            </div>
          </div>
        </div>
      )}

      {/* Final answer */}
      {done && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <div className="bg-emerald-600 px-4 py-2 rounded-lg mb-4">
            <p className="text-sm font-black uppercase tracking-wider text-white">Final Answer</p>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-2">
            <Trophy size={24} className="mx-auto text-emerald-600" />
            <p className="text-xl font-extrabold text-slate-900">{applyTextFormat(item.final_answer)}</p>
            {item.question && (
              <p className="text-sm text-emerald-700 italic">{applyTextFormat(item.question)}</p>
            )}
          </div>
        </motion.div>
      )}
    </div>
  );
};

const MathGuidedPracticeView: React.FC<{ items: MathGPItem[]; onAllDone?: () => void }> = ({ items, onAllDone }) => {
  const [practiceIdx, setPracticeIdx] = useState(0);
  const [completedItems, setCompletedItems] = useState<Set<number>>(new Set());
  // Every practice item finished → the step's "I have read this section" check unlocks.
  useEffect(() => { if (items.length > 0 && completedItems.size >= items.length) onAllDone?.(); }, [completedItems, items.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (items.length === 0) return null;

  const item = items[practiceIdx];

  return (
    <div className="space-y-4">
      {/* Practice navigation header */}
      {items.length > 1 && (
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5">
            {items.map((_, i) => (
              <button key={i} onClick={() => setPracticeIdx(i)}
                className={`w-8 h-8 rounded-full text-xs font-black transition-all inline-flex items-center justify-center border-2 ${
                  i === practiceIdx
                    ? 'bg-rose-600 border-rose-600 text-white'
                    : completedItems.has(i)
                      ? 'bg-emerald-100 border-emerald-400 text-emerald-700'
                      : 'bg-white border-slate-300 text-slate-500 hover:border-rose-400'
                }`}>
                {completedItems.has(i) ? <Check size={12} /> : i + 1}
              </button>
            ))}
          </div>
          <p className="text-sm text-slate-500 font-medium">Practice {practiceIdx + 1} of {items.length}</p>
        </div>
      )}

      <MathGuidedPracticeItem
        key={`${practiceIdx}-${item.practice_id}`}
        item={item}
        onComplete={() => {
          setCompletedItems(prev => new Set([...prev, practiceIdx]));
        }}
      />

      {/* Next practice button */}
      {completedItems.has(practiceIdx) && practiceIdx < items.length - 1 && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
          <button onClick={() => setPracticeIdx(i => i + 1)}
            className="w-full px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold inline-flex items-center justify-center gap-2 transition-colors shadow-sm">
            Next Practice Problem <ArrowRight size={16} />
          </button>
        </motion.div>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Math Read View
// ─────────────────────────────────────────────────────────────────────────────

const MathReadView: React.FC<{
  title: string;
  content: Record<string, any>;
  keyWords: KW[];
  gates: Record<string, boolean>;
  onGatePass: (key: string) => void;
  onOpenIntro: () => void;
  onDone: () => void;
  isEditMode?: boolean;
}> = ({ title, content, keyWords, gates, onGatePass, onOpenIntro, onDone, isEditMode = false }) => {
  const { update } = useStepEdit();
  const overview = normalizeText(content.overview);
  const objectives = normalizeText(content.objectives);
  const introduction = normalizeText(content.introduction);
  const kwSection = normalizeKeyWords(content.key_words);
  const mathSteps: MathStep[] = content.step_by_step_understanding ?? [];

  const [openGate, setOpenGate] = useState<{ key: string; mcqs: MCQ[]; heading: string } | null>(null);
  // Steps whose guided practice is finished (their section check is then open).
  const [gpDone, setGpDone] = useState<Set<number>>(new Set());
  // A step's own MCQs (mcqs + questions) — answered through "I have read this section", like the other sections.
  const stepMcqs = (step: any) => sectionMcqs(step) ?? [];
  const stepGateKey = (si: number) => `step_${si}`;
  // Steps gate like sections: everything after the first step whose check isn't passed stays blurred.
  const firstUnpassedStep = isEditMode ? -1 : mathSteps.findIndex((st, si) => stepMcqs(st).length > 0 && !gates[stepGateKey(si)]);

  type ReadSection = {
    key: string;
    heading: string;
    color: keyof typeof DOC_COLOR;
    mcqs?: MCQ[];
    render: () => React.ReactNode;
  };

  const sections: ReadSection[] = [];

  if (overview.text.length > 0) {
    sections.push({
      key: 'overview', heading: 'Overview', color: 'indigo', mcqs: overview.mcqs,
      render: () => (
        <div className="space-y-3 text-slate-700 leading-relaxed text-lg">
          {overview.text.map((p, i) => (<p key={i}><HighlightedText text={p} keyWords={keyWords} /></p>))}
        </div>
      ),
    });
  }
  if (objectives.text.length > 0) {
    sections.push({
      key: 'objectives', heading: "What you'll learn", color: 'violet', mcqs: objectives.mcqs,
      render: () => (
        <ul className="space-y-2">
          {objectives.text.map((o, i) => (
            <li key={i} className="flex items-start gap-2 text-slate-700 text-lg leading-relaxed">
              <CheckCircle2 size={20} className="text-slate-400 mt-1 shrink-0" />
              <span><HighlightedText text={o} keyWords={keyWords} /></span>
            </li>
          ))}
        </ul>
      ),
    });
  }
  if (kwSection.terms.length > 0) {
    sections.push({
      key: 'key_words', heading: 'Key Words in this chapter', color: 'amber', mcqs: kwSection.mcqs,
      render: () => (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
          {kwSection.terms.map((k, i) => (
            <div key={i} className="flex gap-2 text-slate-700">
              <span className="font-extrabold text-slate-900 shrink-0">{applyTextFormat(k.word)}</span>
              <span className="text-slate-400">—</span>
              <span className="text-lg leading-relaxed">{applyTextFormat(k.definition)}</span>
            </div>
          ))}
        </div>
      ),
    });
  }
  if (introduction.text.length > 0) {
    sections.push({
      key: 'introduction', heading: 'Introduction', color: 'emerald', mcqs: introduction.mcqs,
      render: () => (
        <div className="space-y-3 text-slate-700 leading-relaxed text-lg">
          {introduction.text.map((p, i) => (<p key={i}><HighlightedText text={p} keyWords={keyWords} /></p>))}
        </div>
      ),
    });
  }

  if (mathSteps.length > 0) {
    sections.push({
      key: 'step_by_step',
      heading: 'Step by Step Understanding',
      color: 'rose',
      mcqs: undefined,
      render: () => (
        <div className="space-y-12">
          {mathSteps.map((step, si) => (
            <div key={si} className="relative">
            <div className={`space-y-6 ${firstUnpassedStep !== -1 && si > firstUnpassedStep ? 'pointer-events-none select-none blur-sm opacity-60' : ''}`}>
              {/* Topic heading */}
              {(step.topic_heading || isEditMode) && (
                <div>
                  <div className="flex items-center gap-2 pb-1.5">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-800 text-white font-black text-xs shrink-0">{si + 1}</span>
                    {isEditMode ? (
                      <EditLine value={step.topic_heading ?? ''} onChange={v => update(['step_by_step_understanding', si, 'topic_heading'], v)} placeholder="Topic heading" className="font-extrabold" />
                    ) : (
                      <p className="text-lg font-extrabold text-slate-900">{applyTextFormat(step.topic_heading)}</p>
                    )}
                  </div>
                  <div className="border-b-2 border-dashed border-rose-300 w-full" />
                </div>
              )}
              <ImgBlock src={imgOf(step)} />

              {/* bullet_points */}
              {isEditMode ? (
                (step.bullet_points ?? []).length > 0 && (
                  <div className="space-y-2">
                    {(step.bullet_points ?? []).map((pt, pi) => (
                      <EditArea key={pi} value={pt} onChange={v => update(['step_by_step_understanding', si, 'bullet_points', pi], v)} />
                    ))}
                  </div>
                )
              ) : (
                (step.bullet_points ?? []).length > 0 && (
                  <ul className="space-y-2">
                    {(step.bullet_points ?? []).map((pt, pi) => (
                      <li key={pi} className="flex items-start gap-3">
                        <span className="shrink-0 mt-2 w-2 h-2 rounded-full bg-rose-400" />
                        <p className="text-lg text-slate-700 leading-relaxed text-justify">{applyTextFormat(pt)}</p>
                      </li>
                    ))}
                  </ul>
                )
              )}

              {/* explanation_points — under "To Summarize:" */}
              {(step.explanation_points ?? []).length > 0 && (
                <div className="space-y-3">
                  <p className="text-base font-black uppercase tracking-wider text-rose-500">To Summarize:</p>
                  {isEditMode ? (
                    <div className="space-y-2">
                      {(step.explanation_points ?? []).map((pt, pi) => (
                        <EditArea key={pi} value={pt} onChange={v => update(['step_by_step_understanding', si, 'explanation_points', pi], v)} />
                      ))}
                    </div>
                  ) : (
                    <ul className="space-y-2">
                      {(step.explanation_points ?? []).map((pt, pi) => (
                        <li key={pi} className="flex items-start gap-3">
                          <span className="shrink-0 mt-2 w-2 h-2 rounded-full bg-rose-400" />
                          <p className="text-lg text-slate-700 leading-relaxed text-justify">{applyTextFormat(pt)}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Example with image steps */}
              {step.example && (
                <div className="space-y-10">
                  {(Array.isArray(step.example) ? step.example : [step.example]).map((ex, ei) => (
                    <div key={ei}>
                      <div className="flex items-center gap-3 mb-4">
                        <BookOpen size={18} className="text-violet-500 shrink-0" />
                        <p className="text-lg font-black uppercase tracking-wider text-violet-500">
                          Worked Example{Array.isArray(step.example) && (step.example as MathExample[]).length > 1 ? ` ${ei + 1}` : ''} :
                        </p>
                      </div>
                      <MathExampleView
                        example={ex}
                        basePath={Array.isArray(step.example) ? ['step_by_step_understanding', si, 'example', ei] : ['step_by_step_understanding', si, 'example']}
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Guided practice */}
              {step.guided_practice && step.guided_practice.length > 0 && (
                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <PuzzleIcon size={18} className="text-rose-500 shrink-0" />
                    <p className="text-lg font-black uppercase tracking-wider text-rose-500">Practice :</p>
                  </div>
                  <MathGuidedPracticeView items={step.guided_practice}
                    onAllDone={() => setGpDone((prev) => (prev.has(si) ? prev : new Set([...prev, si])))} />
                </div>
              )}

              {/* Topic MCQs — the step's "I have read this section" check, open once its guided practice is done */}
              {(() => {
                const mcqs = stepMcqs(step);
                if (isEditMode || mcqs.length === 0) return null;
                const key = stepGateKey(si);
                if (gates[key]) return (
                  <div className="flex">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold uppercase tracking-wider">
                      <Check size={12} /> Read
                    </span>
                  </div>
                );
                const ready = !(step.guided_practice && step.guided_practice.length > 0) || gpDone.has(si);
                const heading = step.topic_heading || `Step ${si + 1}`;
                const next = si < mathSteps.length - 1
                  ? (mathSteps[si + 1].topic_heading || `Step ${si + 2}`)
                  : sections[sections.findIndex((x) => x.key === 'step_by_step') + 1]?.heading;
                return (
                  <ReadGateButton ms={0} label={`I am done with ${heading}`} next={next}
                    blocked={ready ? undefined : 'Complete the practice above to unlock this'}
                    onClick={() => setOpenGate({ key, mcqs, heading })} />
                );
              })()}
            </div>
            {firstUnpassedStep !== -1 && si > firstUnpassedStep && (
              <div className="absolute inset-0 flex items-start justify-center pt-10 pointer-events-none">
                <div className="bg-white/80 backdrop-blur-sm rounded-full px-3 py-1.5 inline-flex items-center gap-1.5 text-slate-600 text-xs font-bold shadow-sm">
                  <Lock size={12} /> Finish the check above to unlock
                </div>
              </div>
            )}
            </div>
          ))}
        </div>
      ),
    });
  }

  let firstUnpassedIdx = -1;
  if (!isEditMode) {
    for (let i = 0; i < sections.length; i++) {
      const sec = sections[i];
      if (sec.mcqs && sec.mcqs.length > 0 && !gates[sec.key]) { firstUnpassedIdx = i; break; }
      if (sec.key === 'step_by_step' && firstUnpassedStep !== -1) { firstUnpassedIdx = i; break; }
    }
  }
  const allGatesPassed = isEditMode || (firstUnpassedIdx === -1 && mathSteps.every((st, si) => stepMcqs(st).length === 0 || gates[stepGateKey(si)]));

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-10 py-8 md:py-12 pb-32">
      <article className="text-justify [hyphens:auto]">
        <div className="flex items-center gap-2 text-slate-500 mb-2">
          <BookOpen size={16} />
          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-bold uppercase tracking-[0.2em]">Read</span>
          <button onClick={onOpenIntro} className="p-1 rounded-full text-slate-400 hover:text-indigo-700 hover:bg-indigo-50" title="What is this section?">
            <Info size={16} />
          </button>
        </div>
        <h1 className="text-[31px] md:text-[55px] font-black text-slate-900 leading-tight tracking-tight">{applyTextFormat(title)}</h1>
        <div className="mt-3 h-1 w-16 rounded-full bg-slate-300" />

        {sections.map((sec, idx) => {
          const isBlurred = !isEditMode && firstUnpassedIdx !== -1 && idx > firstUnpassedIdx;
          const isGate = !isEditMode && !!(sec.mcqs && sec.mcqs.length > 0);
          const passed = isGate && !!gates[sec.key];
          const showButton = isGate && !passed && !isBlurred;
          const c = DOC_COLOR[sec.color];
          return (
            <section key={sec.key} className="mt-10 relative">
              <div className={isBlurred ? 'pointer-events-none select-none blur-sm opacity-60' : ''}>
                <div className="flex items-center gap-3 mb-4 flex-wrap">
                  <span className={`inline-block w-1.5 h-7 rounded-full ${c.bar}`} />
                  <h2 className={`text-[22px] md:text-[28px] font-extrabold ${c.label}`}>{sec.heading}</h2>
                  {sec.key !== 'step_by_step' && passed && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold uppercase tracking-wider">
                      <Check size={12} /> Read
                    </span>
                  )}
                </div>
                <ImgBlock src={imgOf((content as any)[sec.key])} className="mb-4" />
                {sec.render()}
                {sec.key !== 'step_by_step' && showButton && (
                  <ReadGateButton className="mt-5" ms={gateMsFor(sec.key)} label={`I am done with ${sec.heading}`} next={sections[idx + 1]?.heading} onClick={() => setOpenGate({ key: sec.key, mcqs: sec.mcqs!, heading: sec.heading })} />
                )}
              </div>
              {isBlurred && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="bg-white/80 backdrop-blur-sm rounded-full px-3 py-1.5 inline-flex items-center gap-1.5 text-slate-600 text-xs font-bold shadow-sm">
                    <Lock size={12} /> Answer the check above to unlock
                  </div>
                </div>
              )}
            </section>
          );
        })}

        <div className="mt-10 flex items-center gap-3">
          <div className="h-px flex-1 bg-gradient-to-r from-transparent via-slate-300 to-transparent" />
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-slate-400">End of reading</span>
          <div className="h-px flex-1 bg-gradient-to-r from-transparent via-slate-300 to-transparent" />
        </div>
      </article>

      <motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
        className={`mt-6 rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white p-5 md:p-6 shadow-lg flex flex-col md:flex-row md:items-center gap-4 ${allGatesPassed ? '' : 'opacity-60'}`}
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0"><Sparkles size={22} /></div>
          <div className="min-w-0">
            <p className="font-extrabold text-lg">Done reading?</p>
            <p className="text-sm opacity-90">
              {allGatesPassed ? 'Test what you remember in the Key Words activity.' : 'Finish the section checks above to unlock this.'}
            </p>
          </div>
        </div>
        <button onClick={onDone} disabled={!allGatesPassed}
          className="px-4 py-2.5 rounded-xl bg-white text-emerald-700 disabled:bg-white/40 disabled:text-emerald-900/60 disabled:cursor-not-allowed font-extrabold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-emerald-50 shadow-sm shrink-0">
          Move to Key Words <ArrowRight size={16} />
        </button>
      </motion.div>

      <ReadGateModal
        gate={openGate}
        onClose={() => setOpenGate(null)}
        onPass={(key) => { onGatePass(key); setOpenGate(null); }}
      />
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Main StepWiseCartridge export
// ─────────────────────────────────────────────────────────────────────────────

export const StepWiseCartridge: React.FC<CartridgeProps> = ({ content: originalContent, title, description, onClose, isEditMode = false, onContentChange }) => {
  const content = useMemo(() => resourceForCartridge(toDraftResource(originalContent)), [originalContent]);
  const [saved, setSaved] = useState<SavedState>({});
  const [introStage, setIntroStage] = useState<Stage | null>(null);

  // Edit-mode draft: seeded once from content, mutated by immutable path updates.
  const [draft, setDraft] = useState<Record<string, any>>(() => {
    try { return structuredClone(content); } catch { return JSON.parse(JSON.stringify(content ?? {})); }
  });
  const updateDraft = useCallback((path: (string | number)[], value: any) => {
    setDraft(prev => {
      let next: Record<string, any>;
      try { next = structuredClone(prev); } catch { next = JSON.parse(JSON.stringify(prev)); }
      let cur: any = next;
      for (let i = 0; i < path.length - 1; i++) {
        if (cur[path[i]] == null) cur[path[i]] = typeof path[i + 1] === 'number' ? [] : {};
        cur = cur[path[i]];
      }
      cur[path[path.length - 1]] = value;
      const canonical = toDraftResource(next);
      next = resourceForCartridge(canonical);
      onContentChange?.(canonical);
      return next;
    });
  }, [onContentChange]);
  const uploadImage = useCallback((file: File) => uploadToR2(file, 'Resource/Images'), []);
  const editApi = useMemo<StepEditApi>(() => ({ isEditMode, update: updateDraft, uploadImage }), [isEditMode, updateDraft, uploadImage]);

  type ActivityKey = 'keywords' | 'exercise' | 'assignment';
  type ModalKind = 'review' | 'retry' | 'congrats';
  const [activityModal, setActivityModal] = useState<{ stage: ActivityKey; kind: ModalKind } | null>(null);

  const NEXT_LABEL: Record<ActivityKey, { label: string; next: Stage }> = {
    keywords:   { label: 'Move to Exercise',   next: 'exercise' },
    exercise:   { label: 'Move to Assignment', next: 'assignment' },
    assignment: { label: 'Move to Assessment', next: 'assessment' },
  };

  const editing = isEditMode && !!onContentChange;
  const src: any = editing ? draft : content;
  const resolvedTitle = (content.title as string) || title;
  const keyWords: KW[] = normalizeKeyWords(content.key_words).terms.filter((k: KW) => k.word && k.definition);
  const exercise: Exercise | undefined = src.exercise;
  const assignment: Exercise | undefined = src.assignment;
  const assessment: string[] = Array.isArray(src.assessment) ? src.assessment : [];

  const hasKeyWordsGame = keyWords.length >= 3;
  const hasExercise = exerciseHasQuestions(exercise);
  const hasAssignment = exerciseHasQuestions(assignment);
  const hasAssessment = assessment.length > 0;

  const readDone = !!saved.readDone;
  const keyWordsStageDone = !hasKeyWordsGame ? readDone : !!saved.keyWordsDone;
  const exerciseStageDone = !hasExercise ? keyWordsStageDone : !!saved.exerciseAllAnswered;
  const assignmentStageDone = !hasAssignment ? exerciseStageDone : !!saved.assignmentSubmittedAt;
  const completed = !!saved.completedAt;

  const stageDone: Record<Stage, boolean> = {
    read: readDone,
    keywords: keyWordsStageDone,
    exercise: exerciseStageDone,
    assignment: assignmentStageDone,
    assessment: completed,
  };

  const initialStage: Stage = !readDone ? 'read' : !keyWordsStageDone ? 'keywords' : !exerciseStageDone ? 'exercise' : !assignmentStageDone ? 'assignment' : 'assessment';
  const [currentStage, setCurrentStage] = useState<Stage>(initialStage);
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!saved.seenStageIntros?.[currentStage]) {
      setIntroStage(currentStage);
    }
  }, [currentStage]); // eslint-disable-line react-hooks/exhaustive-deps

  const goStage = (s: Stage) => {
    setCurrentStage(s);
    setSaved(prev => ({ ...prev, currentStage: s, seenStageIntros: { ...(prev.seenStageIntros ?? {}), [s]: true } }));
    requestAnimationFrame(() => scrollerRef.current?.scrollTo({ top: 0, behavior: 'smooth' }));
  };

  const stageStatus = useMemo((): Record<Stage, 'done' | 'active' | 'locked'> => {
    const result = {} as Record<Stage, 'done' | 'active' | 'locked'>;
    for (const s of STAGE_ORDER) {
      if (s === currentStage) result[s] = 'active';
      else if (stageDone[s]) result[s] = 'done';
      else result[s] = 'locked';
    }
    return result;
  }, [currentStage, stageDone]); // eslint-disable-line react-hooks/exhaustive-deps

  const canJump = (s: Stage): boolean => {
    const idx = STAGE_ORDER.indexOf(s);
    if (idx === 0) return true;
    return stageDone[STAGE_ORDER[idx - 1]];
  };

  const node = (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-slate-50 flex flex-col">

      {/* Top bar */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="flex items-center h-14 px-4">
          <button onClick={onClose} className="inline-flex items-center gap-2 text-slate-700 hover:text-slate-900 transition-colors">
            <span className="w-8 h-8 rounded-lg border border-slate-300 flex items-center justify-center hover:bg-slate-50 transition-colors">
              <ChevronLeft size={16} />
            </span>
            <span className="font-semibold text-sm">Back</span>
          </button>
          <div className="flex-1" />
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-semibold text-slate-800 leading-tight">Student Name</p>
              <p className="text-xs text-slate-500">Student</p>
            </div>
            <div className="w-9 h-9 rounded-full bg-orange-400 flex items-center justify-center text-white font-bold text-sm select-none">S</div>
          </div>
        </div>
        <Stepper stageStatus={stageStatus} currentStage={currentStage} canJump={canJump} onJump={goStage} />
      </div>

      {/* Body */}
      <div ref={scrollerRef} className="flex-1 overflow-y-auto">
        <AnimatePresence mode="wait">
          <motion.div key={currentStage} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>

            {currentStage === 'read' && (
              <MathReadView
                title={resolvedTitle}
                content={isEditMode ? draft : content}
                keyWords={keyWords}
                gates={saved.readGates ?? {}}
                onOpenIntro={() => setIntroStage('read')}
                onGatePass={(key) => setSaved(s => ({ ...s, readGates: { ...(s.readGates ?? {}), [key]: true } }))}
                onDone={() => { setSaved(s => ({ ...s, readDone: true })); goStage('keywords'); }}
                isEditMode={isEditMode}
              />
            )}

            {currentStage === 'keywords' && (
              <div className="max-w-4xl mx-auto px-4 md:px-10 py-8 md:py-12 pb-32">
                <div className="flex items-center gap-2 mb-2">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 text-[11px] font-bold uppercase tracking-[0.2em]">Key Words</span>
                  <button onClick={() => setIntroStage('keywords')} className="p-1 rounded-full text-slate-400 hover:text-amber-700 hover:bg-amber-50" title="What is this section?"><Info size={16} /></button>
                </div>
                <h1 className="text-[31px] md:text-[55px] font-black text-slate-900 leading-tight tracking-tight">{applyTextFormat(resolvedTitle)}</h1>
                <p className="mt-2 text-slate-500 text-base md:text-lg">A quick warm-up to test what you remember.</p>
                <div className="mt-3 h-1 w-16 rounded-full bg-slate-300" />
                <div className="mt-8">
                  {saved.keyWordsScore && saved.keyWordsSubmittedAt && (
                    <ScoreBanner score={saved.keyWordsScore} submittedAt={saved.keyWordsSubmittedAt} color="amber" />
                  )}
                  {keyWords.length === 0 ? (
                    <SectionCard label="Glossary" icon={<PuzzleIcon size={16} />}>
                      <p className="text-sm text-slate-500">No key words for this chapter.</p>
                    </SectionCard>
                  ) : hasKeyWordsGame ? (
                    <KeyWordsGame
                      key={saved.keyWordsSubmittedAt ?? 'editing'}
                      keyWords={keyWords}
                      pairings={saved.keyWordsPairings ?? {}}
                      submittedAt={saved.keyWordsSubmittedAt}
                      perfectAt={saved.keyWordsPerfectAt}
                      onChange={(pairings, allPaired) => setSaved(s => ({ ...s, keyWordsPairings: pairings, keyWordsAllPaired: allPaired }))}
                      onSubmit={(pairings, score) => {
                        const now = new Date().toISOString();
                        const perfect = score.correct === score.total;
                        setSaved(s => ({
                          ...s, keyWordsPairings: pairings, keyWordsSubmittedAt: now, keyWordsScore: score,
                          keyWordsPerfectAt: perfect ? now : s.keyWordsPerfectAt,
                          keyWordsDone: perfect ? true : s.keyWordsDone,
                        }));
                        setActivityModal({ stage: 'keywords', kind: perfect ? 'congrats' : 'review' });
                      }}
                      onReview={() => {
                        setSaved(s => ({ ...s, keyWordsPairings: {}, keyWordsAllPaired: false, keyWordsSubmittedAt: undefined, keyWordsScore: undefined }));
                        setActivityModal({ stage: 'keywords', kind: 'retry' });
                      }}
                    />
                  ) : (
                    <GlossaryCard keyWords={keyWords} />
                  )}
                </div>
                <StageNav
                  onBack={() => goStage('read')} backLabel="Read"
                  onNext={() => { if (!hasKeyWordsGame && keyWords.length > 0) setSaved(s => ({ ...s, keyWordsDone: true })); goStage('exercise'); }}
                  nextLabel="Move to Exercise"
                  nextDisabled={editing ? false : hasKeyWordsGame ? !saved.keyWordsPerfectAt : false}
                  promptTitle="Done with Key Words?"
                  promptSubtitle={hasKeyWordsGame && !saved.keyWordsPerfectAt ? 'Submit a perfect set of pairs to continue.' : 'Time to put it into practice.'}
                />
              </div>
            )}

            {currentStage === 'exercise' && (
              <div className="max-w-4xl mx-auto px-4 md:px-10 py-8 md:py-12 pb-32">
                <div className="flex items-center gap-2 mb-2">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-violet-100 text-violet-700 text-[11px] font-bold uppercase tracking-[0.2em]">Exercise</span>
                  <button onClick={() => setIntroStage('exercise')} className="p-1 rounded-full text-slate-400 hover:text-violet-700 hover:bg-violet-50" title="What is this section?"><Info size={16} /></button>
                </div>
                <h1 className="text-[31px] md:text-[55px] font-black text-slate-900 leading-tight tracking-tight">{applyTextFormat(resolvedTitle)}</h1>
                <p className="mt-2 text-slate-500 text-base md:text-lg">Practice — retry as many times as you like.</p>
                <div className="mt-3 h-1 w-16 rounded-full bg-slate-300" />
                <div className="mt-8">
                  {saved.exerciseScore && saved.exerciseSubmittedAt && (
                    <ScoreBanner score={saved.exerciseScore} submittedAt={saved.exerciseSubmittedAt} color="violet" />
                  )}
                  {editing ? (
                    <ExerciseEditor data={exercise ?? {}} onChange={next => updateDraft(['exercise'], next)} />
                  ) : !hasExercise ? (
                    <SectionCard label="Exercise" icon={<ClipboardList size={16} />}>
                      <p className="text-sm text-slate-500">No exercise for this chapter.</p>
                    </SectionCard>
                  ) : (
                    <SubmittableRunner
                      key={saved.exerciseSubmittedAt ?? 'editing'}
                      data={exercise!}
                      savedAnswers={saved.exerciseAnswers ?? {}}
                      submittedAt={saved.exerciseSubmittedAt}
                      score={saved.exerciseScore}
                      perfectAt={saved.exercisePerfectAt}
                      submitLabel="Submit exercise"
                      onChange={(answers, allAnswered) => setSaved(s => ({ ...s, exerciseAnswers: answers, exerciseAllAnswered: allAnswered }))}
                      onSubmit={(answers, score) => {
                        const now = new Date().toISOString();
                        const perfect = score.correct === score.total;
                        setSaved(s => ({ ...s, exerciseAnswers: answers, exerciseSubmittedAt: now, exerciseScore: score, exercisePerfectAt: perfect ? now : s.exercisePerfectAt }));
                        setActivityModal({ stage: 'exercise', kind: perfect ? 'congrats' : 'review' });
                      }}
                      onReview={() => {
                        setSaved(s => ({ ...s, exerciseAnswers: {}, exerciseAllAnswered: false, exerciseSubmittedAt: undefined, exerciseScore: undefined }));
                        setActivityModal({ stage: 'exercise', kind: 'retry' });
                      }}
                    />
                  )}
                </div>
                <StageNav
                  onBack={() => goStage('keywords')} backLabel="Key Words"
                  onNext={() => goStage('assignment')} nextLabel="Move to Assignment"
                  nextDisabled={editing ? false : hasExercise ? !saved.exercisePerfectAt : false}
                  promptTitle="Done practising?"
                  promptSubtitle={hasExercise && !saved.exercisePerfectAt ? 'Submit a perfect attempt to continue.' : 'Show what you know in the Assignment.'}
                />
              </div>
            )}

            {currentStage === 'assignment' && (
              <div className="max-w-4xl mx-auto px-4 md:px-10 py-8 md:py-12 pb-32">
                <div className="flex items-center gap-2 mb-2">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold uppercase tracking-[0.2em]">Assignment</span>
                  <button onClick={() => setIntroStage('assignment')} className="p-1 rounded-full text-slate-400 hover:text-emerald-700 hover:bg-emerald-50" title="What is this section?"><Info size={16} /></button>
                </div>
                <h1 className="text-[31px] md:text-[55px] font-black text-slate-900 leading-tight tracking-tight">{applyTextFormat(resolvedTitle)}</h1>
                <p className="mt-2 text-slate-500 text-base md:text-lg">One submission. Make it count.</p>
                <div className="mt-3 h-1 w-16 rounded-full bg-slate-300" />
                <div className="mt-8">
                  {editing ? (
                    <ExerciseEditor data={assignment ?? {}} onChange={next => updateDraft(['assignment'], next)} />
                  ) : !hasAssignment ? (
                    <SectionCard label="Assignment" icon={<GraduationCap size={16} />}>
                      <p className="text-sm text-slate-500">No assignment for this chapter.</p>
                    </SectionCard>
                  ) : (
                    <SubmittableRunner
                      key={saved.assignmentSubmittedAt ?? 'editing'}
                      data={assignment!}
                      savedAnswers={saved.assignmentAnswers ?? {}}
                      submittedAt={saved.assignmentSubmittedAt}
                      score={saved.assignmentScore}
                      perfectAt={saved.assignmentPerfectAt}
                      submitLabel="Submit assignment"
                      onChange={(answers, allAnswered) => setSaved(s => ({ ...s, assignmentAnswers: answers, assignmentAllAnswered: allAnswered }))}
                      onSubmit={(answers, score) => {
                        const now = new Date().toISOString();
                        const perfect = score.correct === score.total;
                        setSaved(s => ({ ...s, assignmentAnswers: answers, assignmentSubmittedAt: now, assignmentScore: score, assignmentPerfectAt: perfect ? now : s.assignmentPerfectAt }));
                        setActivityModal({ stage: 'assignment', kind: perfect ? 'congrats' : 'review' });
                      }}
                      onReview={() => {
                        setSaved(s => ({ ...s, assignmentAnswers: {}, assignmentAllAnswered: false, assignmentSubmittedAt: undefined, assignmentScore: undefined }));
                        setActivityModal({ stage: 'assignment', kind: 'retry' });
                      }}
                    />
                  )}
                </div>
                <StageNav
                  onBack={() => goStage('exercise')} backLabel="Exercise"
                  onNext={() => goStage('assessment')} nextLabel="Move to Assessment"
                  nextDisabled={editing ? false : hasAssignment ? !saved.assignmentPerfectAt : false}
                  promptTitle="Assignment done?"
                  promptSubtitle={hasAssignment && !saved.assignmentPerfectAt ? 'Submit a perfect attempt to continue.' : 'Reflect on what you learned.'}
                />
              </div>
            )}

            {currentStage === 'assessment' && (
              <div className="max-w-4xl mx-auto px-4 md:px-10 py-8 md:py-12 pb-32">
                <div className="flex items-center gap-2 mb-2">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-rose-100 text-rose-700 text-[11px] font-bold uppercase tracking-[0.2em]">Assessment</span>
                  <button onClick={() => setIntroStage('assessment')} className="p-1 rounded-full text-slate-400 hover:text-rose-700 hover:bg-rose-50" title="What is this section?"><Info size={16} /></button>
                </div>
                <h1 className="text-[31px] md:text-[55px] font-black text-slate-900 leading-tight tracking-tight">{applyTextFormat(resolvedTitle)}</h1>
                <p className="mt-2 text-slate-500 text-base md:text-lg">{"Reflect on what you've learned."}</p>
                <div className="mt-3 h-1 w-16 rounded-full bg-slate-300" />
                <div className="mt-8">
                  {editing ? (
                    <AssessmentEditor items={assessment} onChange={next => updateDraft(['assessment'], next)} />
                  ) : !hasAssessment ? (
                    <SectionCard label="Assessment" icon={<ListChecks size={16} />}>
                      <p className="text-sm text-slate-500">No assessment for this chapter.</p>
                    </SectionCard>
                  ) : (
                    <AssessmentChecklist
                      items={assessment}
                      ticks={saved.assessmentTicks ?? {}}
                      completedAt={saved.completedAt}
                      onTick={(ticks) => {
                        const allTicked = assessment.every((_, i) => ticks[i]);
                        const now = new Date().toISOString();
                        setSaved(s => ({ ...s, assessmentTicks: ticks, completedAt: allTicked ? (s.completedAt ?? now) : s.completedAt }));
                      }}
                    />
                  )}
                </div>
                {completed ? (
                  <div className="mt-6 rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white p-6 text-center shadow-lg">
                    <Trophy className="mx-auto mb-2" size={36} />
                    <p className="font-extrabold text-xl">Chapter complete!</p>
                    <p className="text-sm opacity-90 mt-1">Brilliant work. Keep exploring!</p>
                    <button onClick={onClose}
                      className="mt-4 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-emerald-700 font-extrabold text-sm hover:bg-emerald-50 shadow-sm">
                      <CheckCircle2 size={16} /> Close preview
                    </button>
                  </div>
                ) : (
                  <StageNav
                    onBack={() => goStage('assignment')} backLabel="Assignment"
                    onNext={() => { const now = new Date().toISOString(); setSaved(s => ({ ...s, completedAt: s.completedAt ?? now })); }}
                    nextLabel="Mark as complete"
                    nextDisabled={editing ? false : hasAssessment ? !assessment.every((_, i) => saved.assessmentTicks?.[i]) : false}
                    promptTitle="Ready to finish?"
                    promptSubtitle={hasAssessment && !assessment.every((_, i) => saved.assessmentTicks?.[i]) ? 'Tick every item you can honestly say yes to.' : 'Mark this chapter complete to wrap up.'}
                  />
                )}
              </div>
            )}

          </motion.div>
        </AnimatePresence>
      </div>

      <StageIntroModal
        stage={introStage}
        onClose={() => {
          if (introStage) setSaved(s => ({ ...s, seenStageIntros: { ...(s.seenStageIntros ?? {}), [introStage]: true } }));
          setIntroStage(null);
        }}
      />

      <ActivityModal
        modal={activityModal}
        score={
          activityModal?.stage === 'keywords' ? saved.keyWordsScore :
          activityModal?.stage === 'exercise' ? saved.exerciseScore :
          activityModal?.stage === 'assignment' ? saved.assignmentScore : undefined
        }
        nextLabel={activityModal ? NEXT_LABEL[activityModal.stage].label : ''}
        onClose={() => setActivityModal(null)}
        onMoveNext={() => {
          if (!activityModal) return;
          const target = NEXT_LABEL[activityModal.stage].next;
          setActivityModal(null);
          goStage(target);
        }}
      />
    </motion.div>
  );

  return createPortal(
    <StepEditContext.Provider value={editApi}>{node}</StepEditContext.Provider>,
    document.body,
  );
};
