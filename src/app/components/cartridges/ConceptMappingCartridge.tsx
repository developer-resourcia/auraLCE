import React, { startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  X, CheckCircle2, Circle, Lock, Sparkles, BookOpen,
  PuzzleIcon, ClipboardList, GraduationCap, ListChecks, RotateCcw,
  ArrowRight, Check, Trophy, ChevronLeft, Info, BookOpenCheck, Loader2,
  XCircle, Layers, PenLine,
} from 'lucide-react';
import { supabase } from '../../../utils/supabase/client';
import type { CartridgeProps } from './cartridgeRegistry';
import { renderQuestionText } from '../../utils/questionText';
import { checkpointQuestions } from '../../../utils/resourceCheckpointSchema';
import { resourceForCartridge } from '../../../utils/resourceMcqSchema';

// ---------- Shared types ----------

interface KW { word: string; definition: string }
interface TF { question: string; answer: string }
interface MC { question: string; options: Record<string, string>; answer: string }
interface FIB { word_bank?: string[]; questions?: { question: string; answer: string }[] }
interface OE { question: string; answer?: string }
interface Exercise { true_or_false?: TF[]; multiple_choice?: MC[]; fill_in_the_blank?: FIB; open_ended?: OE[] }
interface MCQ { question: string; options: Record<string, string>; answer: string }

// ---------- Language-syntax-specific types ----------

interface SlotValue { value: string; description?: string; explanation: string; emphasis?: string }
interface MappedExample {
  sentence: string;
  syntax?: string;
  syntax_sentence?: string;
  syntax_rule?: string;
  explanation?: string;
  mapping: Record<string, SlotValue>;
}
interface PillItem { name: string; explanation: string }
interface PatternSlots {
  slots: string[];
  pillItems?: PillItem[];
  summary?: string;
}
interface SyntaxRule {
  pattern_slots: PatternSlots;
  mapped_examples: MappedExample[];
}
interface ConceptMap {
  pills: (string | PillItem)[];
  summary?: string;
  examples: MappedExample[];
}
interface GPInteraction {
  question: string;
  options: Record<string, string>;
  answer: string;
}

interface GPCYUItem {
  sentence: string;
  question: string;
  options: Record<string, string>;
  answer: string;
}

interface GPStep {
  step_number: number;
  title: string;
  explanation: string;
  user_interaction: GPInteraction;
  result: { highlighted_sentence: string; comment: string };
  check_your_understanding?: GPCYUItem[];
}

interface GPData {
  question: string;
  sentence: string;
  comment: string;
  steps: GPStep[];
  final_answer: string;
}

interface SyntaxBullet {
  title?: string;
  explanation?: string;
  explanation_bullets?: string[];
  rule?: SyntaxRule;
  guided_practice?: GPData;
}

interface SyntaxStep {
  topic_heading?: string;
  explanation_points?: string[];   // new
  explanation_bullets?: string[];  // legacy
  concept_map?: ConceptMap;        // new
  rule?: SyntaxRule;               // legacy
  guided_practice?: GPData;
  mcqs?: MCQ[];
  questions?: MCQ[];
  bullet_points?: SyntaxBullet[];  // legacy nested format
}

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

// ---------- DOC_COLOR ----------

const DOC_COLOR: Record<string, { bar: string; label: string; bg: string }> = {
  indigo:  { bar: 'bg-indigo-500',  label: 'text-indigo-700',  bg: 'bg-indigo-50/50' },
  violet:  { bar: 'bg-violet-500',  label: 'text-violet-700',  bg: 'bg-violet-50/50' },
  emerald: { bar: 'bg-emerald-500', label: 'text-emerald-700', bg: 'bg-emerald-50/50' },
  rose:    { bar: 'bg-rose-500',    label: 'text-rose-700',    bg: 'bg-rose-50/50' },
  amber:   { bar: 'bg-amber-500',   label: 'text-amber-700',   bg: 'bg-amber-50/50' },
};

// ---------- Stage intro data ----------

const STAGE_INTRO: Record<Stage, { title: string; about: string; steps: string[]; color: keyof typeof DOC_COLOR }> = {
  read: {
    title: 'Read', color: 'indigo',
    about: 'This is where you learn the language rules. Study each rule and its examples carefully.',
    steps: [
      'Read every section from top to bottom.',
      'Study the pattern slots and example sentences in each rule card.',
      'When you see "I have read this section", tap it and answer the quick check.',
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
  read: <BookOpen size={26} />,
  keywords: <PuzzleIcon size={26} />,
  exercise: <ClipboardList size={26} />,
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

// ---------- Normalizers ----------

const normalizeText = (v: any): { text: string[]; mcqs?: MCQ[] } => {
  if (!v) return { text: [] };
  if (Array.isArray(v)) return { text: v };
  const mcqs = checkpointQuestions(v);
  return { text: Array.isArray(v.text) ? v.text : [], mcqs };
};

const normalizeKeyWords = (v: any): { terms: KW[]; mcqs?: MCQ[] } => {
  if (!v) return { terms: [] };
  if (Array.isArray(v)) return { terms: v };
  return { terms: Array.isArray(v.terms) ? v.terms : [], mcqs: checkpointQuestions(v) };
};

// ---------- Helpers ----------

function exerciseHasQuestions(ex?: Exercise): boolean {
  if (!ex) return false;
  if (ex.true_or_false && ex.true_or_false.length > 0) return true;
  if (ex.multiple_choice && ex.multiple_choice.length > 0) return true;
  if (ex.fill_in_the_blank?.questions && ex.fill_in_the_blank.questions.length > 0) return true;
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
  // open_ended disabled — not required for completion
  return true;
}

// ---------- Slot colour palette ----------

const SLOT_PALETTES = [
  { bg: 'bg-indigo-100', text: 'text-indigo-800', border: 'border-indigo-300', pill: 'bg-indigo-600', headerBg: 'bg-indigo-50', headerText: 'text-indigo-700', hex: '#4f46e5' },
  { bg: 'bg-violet-100', text: 'text-violet-800', border: 'border-violet-300', pill: 'bg-violet-600', headerBg: 'bg-violet-50', headerText: 'text-violet-700', hex: '#7c3aed' },
  { bg: 'bg-amber-100',  text: 'text-amber-800',  border: 'border-amber-300',  pill: 'bg-amber-500',  headerBg: 'bg-amber-50',  headerText: 'text-amber-700',  hex: '#f59e0b' },
  { bg: 'bg-emerald-100',text: 'text-emerald-800',border: 'border-emerald-300',pill: 'bg-emerald-600',headerBg: 'bg-emerald-50',headerText: 'text-emerald-700',hex: '#059669' },
  { bg: 'bg-rose-100',   text: 'text-rose-800',   border: 'border-rose-300',   pill: 'bg-rose-500',   headerBg: 'bg-rose-50',   headerText: 'text-rose-700',   hex: '#f43f5e' },
  { bg: 'bg-sky-100',    text: 'text-sky-800',    border: 'border-sky-300',    pill: 'bg-sky-600',    headerBg: 'bg-sky-50',    headerText: 'text-sky-700',    hex: '#0284c7' },
];

const slotPalette = (i: number) => SLOT_PALETTES[i % SLOT_PALETTES.length];

// ---------- MappedExampleView helpers ----------

const SentencePills: React.FC<{ slots: string[]; mapping: MappedExample['mapping'] }> = ({ slots, mapping }) => (
  <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1.5">
    {slots.map((slotName, si) => {
      const pal = slotPalette(si);
      const value = mapping?.[slotName]?.value;
      if (!value) return null;
      return (
        <span key={si} className={`inline-flex items-center px-4 py-2 rounded-full text-base font-extrabold whitespace-nowrap shrink-0 ${pal.bg} ${pal.text} border-2 ${pal.border}`}>
          {value}
        </span>
      );
    })}
  </div>
);

const SentenceCards: React.FC<{ slots: string[]; mapping: MappedExample['mapping'] }> = ({ slots, mapping }) => (
  <div className="flex flex-wrap items-end gap-2">
    {slots.map((slotName, si) => {
      const pal = slotPalette(si);
      const value = mapping?.[slotName]?.value;
      if (!value) return null;
      return (
        <React.Fragment key={si}>
          <div className={`inline-flex flex-col rounded-xl border-2 ${pal.border} overflow-hidden text-center min-w-[56px]`}>
            <div className={`${pal.bg} px-3 py-2`}>
              <span className={`text-sm font-extrabold ${pal.text} leading-snug`}>{value}</span>
            </div>
            <div className={`border-t-2 ${pal.border} ${pal.headerBg} px-2 py-1`}>
              <span className={`text-[9px] font-black uppercase tracking-wider ${pal.headerText} leading-none`}>{slotName}</span>
            </div>
          </div>
          {si < slots.length - 1 && (
            <span className="text-slate-500 font-black text-xl leading-none self-center">+</span>
          )}
        </React.Fragment>
      );
    })}
  </div>
);

const renderDescription = (text: string, color: string) => {
  const parts = text.split(/(\{[^}]+\})/g);
  return parts.map((part, i) => {
    if (part.startsWith('{') && part.endsWith('}')) {
      return <span key={i} style={{ color }} className="font-bold">{part.slice(1, -1)}</span>;
    }
    return <span key={i}>{part}</span>;
  });
};

const ConnectedPartsView: React.FC<{ slots: string[]; mapping: MappedExample['mapping'] }> = ({ slots, mapping }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const pillRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [arrows, setArrows] = useState<Array<{ x1: number; y1: number; x2: number; y2: number; hex: string }>>([]);

  const visibleSlots = slots.filter(s => mapping?.[s]?.value);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const next: typeof arrows = [];
    visibleSlots.forEach((_, i) => {
      const pill = pillRefs.current[i];
      const card = cardRefs.current[i];
      if (!pill || !card) return;
      const pr = pill.getBoundingClientRect();
      const cr = card.getBoundingClientRect();
      next.push({
        x1: pr.left + pr.width / 2 - rect.left,
        y1: pr.bottom - rect.top,
        x2: cr.left + cr.width / 2 - rect.left,
        y2: cr.top - rect.top,
        hex: SLOT_PALETTES[i % SLOT_PALETTES.length].hex,
      });
    });
    setArrows(next);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="text-center">
      {/* Scrollable composite: pills + arrows + cards */}
      <div className="overflow-x-auto pb-1 flex justify-center">
        <div ref={containerRef} className="relative min-w-max">
          {/* Pills */}
          <div className="flex justify-center gap-x-2 gap-y-2 px-2">
            {visibleSlots.map((slotName, si) => {
              const pal = slotPalette(slots.indexOf(slotName));
              return (
                <span
                  key={si}
                  ref={el => { pillRefs.current[si] = el; }}
                  className={`inline-flex items-center px-4 py-2 rounded-full text-base font-extrabold whitespace-nowrap shrink-0 ${pal.bg} ${pal.text} border-2 ${pal.border}`}
                >
                  {mapping[slotName].value}
                </span>
              );
            })}
          </div>

          {/* Arrow gap */}
          <div className="h-24" />

          {/* Cards */}
          <div className="flex items-stretch gap-2">
            {visibleSlots.map((slotName, si) => {
              const palIdx = slots.indexOf(slotName);
              const pal = slotPalette(palIdx);
              const slotData = mapping[slotName];
              const isLast = si === visibleSlots.length - 1;
              return (
                <React.Fragment key={si}>
                  <div
                    ref={el => { cardRefs.current[si] = el; }}
                    className={`rounded-xl border-2 ${pal.border} overflow-hidden flex flex-col w-[140px] shrink-0`}
                  >
                <div className={`${pal.bg} px-2 py-3 flex items-center justify-center`}>
                  <p className={`text-sm font-extrabold ${pal.text} leading-tight text-center`}>{renderQuestionText(slotData.value)}</p>
                </div>
                {slotData.description && (
                  <div className={`border-t-2 ${pal.border} bg-white px-2.5 py-2`}>
                    <p className="text-xs font-bold text-slate-700 leading-snug flex items-start gap-1.5">
                      <span className="shrink-0 mt-px">•</span>
                      <span>{renderDescription(slotData.description, pal.hex)}</span>
                    </p>
                  </div>
                )}
                {slotData.explanation && (
                  <div className={`border-t-2 ${pal.border} bg-white px-2.5 py-2`}>
                    <p className="text-xs font-bold text-slate-700 leading-snug flex items-start gap-1.5">
                      <span className="shrink-0 mt-px">•</span>
                      <span>{renderQuestionText(slotData.explanation)}</span>
                    </p>
                  </div>
                )}
                {slotData.emphasis && (
                  <div className={`border-t-2 ${pal.border} bg-white px-2.5 py-2`}>
                    <p className="text-xs font-bold text-red-500 leading-snug flex items-start gap-1.5">
                      <span className="shrink-0 mt-px">•</span>
                      <span>{renderQuestionText(slotData.emphasis)}</span>
                    </p>
                  </div>
                )}
              </div>
              {!isLast && (
                <span className="text-slate-400 font-black text-4xl leading-none select-none self-center shrink-0">+</span>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* SVG arrow overlay */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ overflow: 'visible' }}
      >
        <defs>
          {SLOT_PALETTES.map((pal, i) => (
            <marker key={i} id={`arrowhead-${i}`} markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
              <circle cx="4" cy="4" r="3" fill={pal.hex} />
            </marker>
          ))}
        </defs>
        {arrows.map((a, i) => {
          const palIdx = i % SLOT_PALETTES.length;
          const mid = a.y1 + (a.y2 - a.y1) * 0.5;
          return (
            <path
              key={i}
              d={`M ${a.x1} ${a.y1} C ${a.x1} ${mid}, ${a.x2} ${mid}, ${a.x2} ${a.y2}`}
              fill="none"
              stroke={a.hex}
              strokeWidth="2"
              strokeDasharray="5 4"
              markerEnd={`url(#arrowhead-${palIdx})`}
            />
          );
        })}
      </svg>
        </div>
      </div>
    </div>
  );
};

const ConceptPillsView: React.FC<{ pillItems: PillItem[] }> = ({ pillItems }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const pillRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [arrows, setArrows] = useState<Array<{ x1: number; y1: number; x2: number; y2: number; hex: string }>>([]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const next: typeof arrows = [];
    pillItems.forEach((_, i) => {
      const pill = pillRefs.current[i];
      const card = cardRefs.current[i];
      if (!pill || !card) return;
      const pr = pill.getBoundingClientRect();
      const cr = card.getBoundingClientRect();
      next.push({
        x1: pr.left + pr.width / 2 - rect.left,
        y1: pr.bottom - rect.top,
        x2: cr.left + cr.width / 2 - rect.left,
        y2: cr.top - rect.top,
        hex: SLOT_PALETTES[i % SLOT_PALETTES.length].hex,
      });
    });
    setArrows(next);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pillItems.length]);

  return (
    <div className="text-center">
      <div className="overflow-x-auto pb-1 flex justify-center">
        <div ref={containerRef} className="relative min-w-max">
          {/* Pill names */}
          <div className="flex justify-center gap-x-2 gap-y-2 px-2">
            {pillItems.map((pill, i) => {
              const pal = slotPalette(i);
              return (
                <span
                  key={i}
                  ref={el => { pillRefs.current[i] = el; }}
                  className={`inline-flex items-center px-4 py-2 rounded-full text-base font-extrabold whitespace-nowrap shrink-0 ${pal.bg} ${pal.text} border-2 ${pal.border}`}
                >
                  {pill.name}
                </span>
              );
            })}
          </div>

          {/* Arrow gap */}
          <div className="h-20" />

          {/* Explanation cards */}
          <div className="flex items-stretch gap-2">
            {pillItems.map((pill, i) => {
              const pal = slotPalette(i);
              const isLast = i === pillItems.length - 1;
              return (
                <React.Fragment key={i}>
                  <div
                    ref={el => { cardRefs.current[i] = el; }}
                    className={`rounded-xl border-2 ${pal.border} overflow-hidden flex flex-col w-[140px] shrink-0`}
                  >
                    <div className={`${pal.bg} px-2 py-3 flex items-center justify-center`}>
                      <p className={`text-sm font-extrabold ${pal.text} leading-tight text-center`}>{renderQuestionText(pill.name)}</p>
                    </div>
                    <div className={`border-t-2 ${pal.border} bg-white px-2.5 py-2 flex-1`}>
                      <p className="text-xs text-slate-700 leading-snug">{renderQuestionText(pill.explanation)}</p>
                    </div>
                  </div>
                  {!isLast && (
                    <span className="text-slate-400 font-black text-4xl leading-none select-none self-center shrink-0">+</span>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {/* SVG arrows */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ overflow: 'visible' }}>
            <defs>
              {SLOT_PALETTES.map((pal, i) => (
                <marker key={i} id={`cpv-arrowhead-${i}`} markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
                  <circle cx="4" cy="4" r="3" fill={pal.hex} />
                </marker>
              ))}
            </defs>
            {arrows.map((a, i) => {
              const palIdx = i % SLOT_PALETTES.length;
              const mid = a.y1 + (a.y2 - a.y1) * 0.5;
              return (
                <path
                  key={i}
                  d={`M ${a.x1} ${a.y1} C ${a.x1} ${mid}, ${a.x2} ${mid}, ${a.x2} ${a.y2}`}
                  fill="none"
                  stroke={a.hex}
                  strokeWidth="2"
                  strokeDasharray="5 4"
                  markerEnd={`url(#cpv-arrowhead-${palIdx})`}
                />
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
};

const MappedExampleView: React.FC<{ example: MappedExample; slots: string[]; exIdx: number }> = ({ example, slots, exIdx }) => {
  return (
    <div className="space-y-6">
      {/* Sentence */}
      <p className="text-2xl font-extrabold text-blue-600 leading-snug text-center">{renderQuestionText(example.sentence)}</p>

      {/* A/B/C explanation list */}
      {(example.explanation || example.syntax_rule) && (
        <ol className="space-y-1.5 list-none pl-2">
          {example.explanation && (
            <li className="flex items-start gap-2.5">
              <span className="shrink-0 mt-0.5 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-black flex items-center justify-center">A</span>
              <p className="text-lg text-slate-700 leading-relaxed text-justify">{renderQuestionText(example.explanation)}</p>
            </li>
          )}
          {example.syntax_rule && (
            <li className="flex items-start gap-2.5">
              <span className="shrink-0 mt-0.5 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-black flex items-center justify-center">B</span>
              <p className="text-lg text-slate-700 leading-relaxed text-justify">{renderQuestionText(example.syntax_rule)}</p>
            </li>
          )}
          {slots.length > 0 && (
            <li className="flex items-start gap-2.5">
              <span className="shrink-0 mt-0.5 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-black flex items-center justify-center">C</span>
              <p className="text-lg text-slate-700 leading-relaxed">Now let's break down each part of this sentence and see exactly how it works.</p>
            </li>
          )}
        </ol>
      )}

      {/* Let's Know the Parts */}
      {slots.length > 0 && (
        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-4">
            <ConnectedPartsView slots={slots} mapping={example.mapping} />
          </div>
        </div>
      )}
    </div>
  );
};

// ---------- GuidedPracticeView ----------

const WordChips: React.FC<{
  options: Record<string, string>;
  picked?: string;
  result: 'none' | 'wrong' | 'correct';
  answer: string;
  onPick: (k: string) => void;
  theme: 'emerald' | 'indigo';
}> = ({ options, picked, result, answer, onPick, theme }) => (
  <div className="flex flex-wrap gap-2">
    {Object.entries(options ?? {}).map(([k, v]) => {
      const isPicked = picked === k;
      const isCorrect = k.toLowerCase() === (answer ?? '').toLowerCase();
      let cls = theme === 'emerald'
        ? 'border-slate-200 bg-white text-slate-700 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800'
        : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-800';
      if (result === 'correct') {
        cls = isCorrect
          ? 'border-emerald-500 bg-emerald-50 text-emerald-800 cursor-default'
          : 'border-slate-100 bg-slate-50 text-slate-300 cursor-default';
      } else if (result === 'wrong' && isPicked) {
        cls = 'border-rose-400 bg-rose-50 text-rose-700';
      } else if (isPicked) {
        cls = theme === 'emerald'
          ? 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-200'
          : 'border-indigo-500 bg-indigo-50 text-indigo-800 ring-2 ring-indigo-200';
      }
      return (
        <button key={k} disabled={result === 'correct'} onClick={() => onPick(k)}
          className={`px-4 py-2 rounded-full border-2 text-sm font-bold transition-all ${cls}`}>
          {renderQuestionText(v)}
          {result === 'correct' && isCorrect && <Check size={12} className="inline ml-1.5 -mt-0.5" />}
        </button>
      );
    })}
  </div>
);

const AnswerSlot: React.FC<{
  label: string;
  picked?: string;
  options: Record<string, string>;
  result: 'none' | 'wrong' | 'correct';
  onSubmit: () => void;
  theme: 'emerald' | 'indigo';
  wrong: boolean;
}> = ({ label, picked, options, result, onSubmit, theme, wrong }) => {
  if (result === 'correct') return null;
  const btnCls = theme === 'emerald'
    ? 'bg-emerald-600 hover:bg-emerald-700'
    : 'bg-indigo-600 hover:bg-indigo-700';
  return (
    <div className="mt-4 space-y-2">
      <p className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">{label}</p>
      <div className="flex items-center gap-2">
        <div className={`flex-1 h-11 rounded-xl border-2 border-dashed flex items-center px-4 transition-all ${
          picked
            ? wrong
              ? 'border-rose-300 bg-rose-50'
              : theme === 'emerald'
                ? 'border-emerald-300 bg-emerald-50'
                : 'border-indigo-300 bg-indigo-50'
            : 'border-slate-200 bg-slate-50'
        }`}>
          {picked
            ? <span className={`text-sm font-extrabold ${wrong ? 'text-rose-700' : theme === 'emerald' ? 'text-emerald-800' : 'text-indigo-800'}`}>
                {options?.[picked]}
              </span>
            : <span className="text-sm text-slate-400 italic">Tap a word above to select it…</span>
          }
        </div>
        <button disabled={!picked} onClick={onSubmit}
          className={`px-5 py-2.5 rounded-xl ${btnCls} disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-sm font-extrabold inline-flex items-center gap-1.5 shrink-0 transition-colors shadow-sm`}>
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

const renderHighlightedSentence = (text: string): React.ReactNode => {
  const parts = text.split(/(\{\{[^}]+\}\})/g);
  return parts.map((part, i) => {
    if (part.startsWith('{{') && part.endsWith('}}')) {
      const word = part.slice(2, -2);
      return (
        <span key={i} className="bg-emerald-100 text-emerald-900 font-extrabold px-1.5 py-0.5 rounded-lg border border-emerald-300">
          {word}
        </span>
      );
    }
    return <span key={i}>{part}</span>;
  });
};

const GuidedPracticeView: React.FC<{ data: GPData; onComplete?: () => void }> = ({ data, onComplete }) => {
  const steps = data.steps ?? [];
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
    <div className="space-y-6">

      {/* Sentence — blue, bold, big, centered */}
      <p className="text-2xl font-extrabold text-blue-600 leading-snug text-center">{renderQuestionText(data.sentence)}</p>

      {/* Numbered list */}
      <div className="space-y-1.5 pl-2">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-black flex items-center justify-center shrink-0">1</span>
          <p className="text-lg text-slate-800 leading-relaxed text-justify">{renderQuestionText(data.question)}</p>
        </div>
        <div className="flex items-start gap-3">
          <span className="mt-0.5 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-black flex items-center justify-center shrink-0">2</span>
          <p className="text-lg text-slate-800 leading-relaxed text-justify">{renderQuestionText(data.comment)}</p>
        </div>
        <div className="flex items-start gap-3">
          <span className="mt-0.5 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-black flex items-center justify-center shrink-0">3</span>
          <p className="text-lg text-slate-800 leading-relaxed">{"Now let's practice this step by step."}</p>
        </div>
      </div>

      {!done && (
        <div>
          {/* Step card */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 pt-4 pb-2 flex items-center gap-2">
              <p className="text-sm font-black uppercase tracking-wider text-indigo-600">
                {showCyu ? 'Check Your Understanding' : `Step ${step.step_number}: ${step.title}`}
              </p>
              <div className="flex-1 h-px bg-slate-200" />
            </div>

            <div className="p-4 space-y-4">
              {/* Explanation — always visible */}
              <div className="flex items-start gap-2.5">
                <span className="shrink-0 mt-0.5 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-black flex items-center justify-center">I</span>
                <p className="text-lg font-bold text-emerald-600 leading-relaxed text-justify">{renderQuestionText(step.explanation)}</p>
              </div>

              {/* Sliding interactive area */}
              <div className="overflow-hidden">
                <AnimatePresence mode="wait">

                  {/* Phase 1 — Question */}
                  {!mainCorrect && (
                    <motion.div key="question"
                      initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -40, opacity: 0 }}
                      transition={{ duration: 0.25 }}
                      className="space-y-3">
                      <div className="px-4 py-3 text-center">
                        <p className="text-lg font-bold text-blue-600">{renderQuestionText(data.sentence)}</p>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <span className="shrink-0 mt-0.5 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-black flex items-center justify-center">Q</span>
                        <p className="text-base font-bold text-emerald-600 leading-relaxed">{renderQuestionText(step.user_interaction?.question ?? '')}</p>
                      </div>
                      <WordChips
                        options={step.user_interaction?.options ?? {}}
                        picked={mainPick}
                        result={mainWrong ? 'wrong' : 'none'}
                        answer={step.user_interaction?.answer ?? ''}
                        onPick={setMainPick}
                        theme="emerald"
                      />
                      <AnswerSlot
                        label="Your answer"
                        picked={mainPick}
                        options={step.user_interaction?.options ?? {}}
                        result={mainWrong ? 'wrong' : 'none'}
                        onSubmit={handleMainCheck}
                        theme="emerald"
                        wrong={mainWrong}
                      />
                    </motion.div>
                  )}

                  {/* Phase 2 — Result */}
                  {mainCorrect && !showCyu && (
                    <motion.div key="result"
                      initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -40, opacity: 0 }}
                      transition={{ duration: 0.25 }}
                      className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 space-y-3">
                      <p className="text-base leading-relaxed font-semibold text-slate-800">
                        {renderHighlightedSentence(step.result.highlighted_sentence)}
                      </p>
                      <p className="text-sm text-emerald-700 font-bold flex items-center gap-1.5">
                        <Check size={13} className="shrink-0" /> {renderQuestionText(step.result.comment)}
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
                      <div className="rounded-lg bg-white border border-indigo-100 px-4 py-3 text-center">
                        <p className="text-base text-slate-700 italic">{renderQuestionText(cyu.sentence)}</p>
                      </div>
                      <p className="text-base font-extrabold text-slate-900">{renderQuestionText(cyu.question)}</p>
                      {!cyuCorrect && (
                        <>
                          <WordChips
                            options={cyu.options ?? {}}
                            picked={cyuPick}
                            result={cyuWrong ? 'wrong' : 'none'}
                            answer={cyu.answer}
                            onPick={setCyuPick}
                            theme="indigo"
                          />
                          <AnswerSlot
                            label="Your answer"
                            picked={cyuPick}
                            options={cyu.options ?? {}}
                            result={cyuWrong ? 'wrong' : 'none'}
                            onSubmit={handleCyuCheck}
                            theme="indigo"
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
        </div>
      )}

      {/* ── Final Answer ── */}
      {done && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <div className="bg-emerald-600 px-4 py-2 rounded-lg mb-4">
            <p className="text-sm font-black uppercase tracking-wider text-white">Final Answer</p>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-2">
            <Trophy size={24} className="mx-auto text-emerald-600" />
            <p className="text-xl font-extrabold text-slate-900">{renderQuestionText(data.final_answer)}</p>
            <p className="text-sm text-emerald-700 italic">{renderQuestionText(data.question)}</p>
          </div>
        </motion.div>
      )}

    </div>
  );
};

// ---------- SyntaxRuleCard ----------

const SyntaxRuleCard: React.FC<{ bullet: SyntaxBullet; bulletIdx: number; isLocked?: boolean; onComplete?: () => void }> = ({ bullet, bulletIdx, isLocked = false, onComplete }) => {
  const patternSlots = bullet.rule?.pattern_slots;
  const slots = patternSlots?.slots ?? [];
  const pillItems = patternSlots?.pillItems;
  const slotSummary = patternSlots?.summary;
  const examples = bullet.rule?.mapped_examples ?? [];

  if (isLocked) {
    return (
      <div className="mb-14 relative">
        <div className="absolute inset-0 bg-white/70 backdrop-blur-sm z-10 rounded-xl flex items-center justify-center pointer-events-none">
          <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-slate-100 border border-slate-300 text-slate-500 text-sm font-bold">
            <Lock size={14} /> Complete the previous practice to unlock
          </div>
        </div>
        <div className="opacity-40 pointer-events-none select-none">
          {bullet.title && (
            <div className="mb-4">
              <div className="flex items-center gap-2 pb-1">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-800 text-white font-black text-xs shrink-0">{bulletIdx + 1}</span>
                <p className="text-lg font-extrabold text-slate-900">{renderQuestionText(bullet.title)}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mb-14">
      {bullet.title && (
        <div className="mb-4">
          <div className="flex items-center gap-2 pb-1">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-800 text-white font-black text-xs shrink-0">{bulletIdx + 1}</span>
            <p className="text-lg font-extrabold text-slate-900">{renderQuestionText(bullet.title)}</p>
          </div>
          <div className="border-b-2 border-dashed border-amber-300 w-full" />
        </div>
      )}

      <div className="space-y-12">
        {/* Description — single string */}
        {bullet.explanation && (
          <p className="text-slate-700 leading-relaxed text-lg text-justify">{renderQuestionText(bullet.explanation)}</p>
        )}

        {/* Description — bullet list (new format) */}
        {bullet.explanation_bullets && bullet.explanation_bullets.length > 0 && (
          <ul className="space-y-2 list-none">
            {bullet.explanation_bullets.map((pt, pi) => (
              <li key={pi} className="flex items-start gap-3">
                <span className="shrink-0 mt-2 w-2 h-2 rounded-full bg-rose-400" />
                <p className="text-lg text-slate-700 leading-relaxed text-justify">{renderQuestionText(pt)}</p>
              </li>
            ))}
          </ul>
        )}

        {/* Structure */}
        {slots.length > 0 && (
          <div>
            <div className="flex items-center gap-3 mb-4">
              <Layers size={18} className="text-blue-600 shrink-0" />
              <p className="text-lg font-black uppercase tracking-wider text-blue-600">Concepts :</p>
            </div>
            {slotSummary && (
              <p className="text-lg text-slate-700 leading-relaxed mb-4 text-justify">
                {slotSummary.split(/(\{[^}]+\})/g).map((part, i) => {
                  if (part.startsWith('{') && part.endsWith('}')) {
                    const name = part.slice(1, -1);
                    const slotIdx = slots.indexOf(name);
                    const hex = slotIdx >= 0 ? SLOT_PALETTES[slotIdx % SLOT_PALETTES.length].hex : '#6366f1';
                    return <span key={i} style={{ color: hex }} className="font-bold">{name}</span>;
                  }
                  return <span key={i}>{part}</span>;
                })}
              </p>
            )}
            {pillItems && pillItems.length > 0 ? (
              <ConceptPillsView pillItems={pillItems} />
            ) : (
              <div className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 justify-center">
                {slots.map((slot, si) => {
                  const pal = slotPalette(si);
                  return (
                    <React.Fragment key={si}>
                      <span className={`inline-flex items-center px-4 py-2 rounded-full text-sm font-extrabold whitespace-nowrap shrink-0 ${pal.bg} ${pal.text} border-2 ${pal.border}`}>
                        {renderQuestionText(slot)}
                      </span>
                      {si < slots.length - 1 && (
                        <span className="text-slate-400 font-black text-xl">+</span>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Examples */}
        {examples.length > 0 && (
          <div>
            <div className="flex items-center gap-3 mb-4">
              <BookOpen size={18} className="text-violet-500 shrink-0" />
              <p className="text-lg font-black uppercase tracking-wider text-violet-500">Examples :</p>
            </div>
            <div className="space-y-2">
              {examples.map((ex, ei) => (
                <MappedExampleView key={ei} example={ex} slots={slots} exIdx={ei} />
              ))}
            </div>
          </div>
        )}

        {/* Practice */}
        {bullet.guided_practice && (
          <div>
            <div className="flex items-center gap-3 mb-4">
              <PenLine size={18} className="text-rose-500 shrink-0" />
              <p className="text-lg font-black uppercase tracking-wider text-rose-500">Practice :</p>
            </div>
            <GuidedPracticeView data={bullet.guided_practice} onComplete={onComplete} />
          </div>
        )}
      </div>
    </div>
  );
};

// ---------- Shared primitive components ----------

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
        <button
          onClick={onBack}
          className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-extrabold text-sm inline-flex items-center justify-center gap-1.5"
        >
          <ChevronLeft size={16} /> Back to {backLabel}
        </button>
      )}
      {onNext && (
        <button
          onClick={onNext}
          disabled={nextDisabled}
          className="px-4 py-2.5 rounded-xl bg-white text-emerald-700 disabled:bg-white/40 disabled:text-emerald-900/60 disabled:cursor-not-allowed font-extrabold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-emerald-50 shadow-sm"
        >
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
            <button
              disabled={!jumpable}
              onClick={() => jumpable && onJump(s)}
              title={!jumpable ? 'Finish the previous stage to unlock' : undefined}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold border-2 transition-all whitespace-nowrap shrink-0 ${color}`}
            >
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
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        className="font-bold text-indigo-700 underline decoration-dotted decoration-indigo-400 underline-offset-2 hover:text-indigo-900"
      >
        {word}
      </button>
      <AnimatePresence>
        {open && (
          <motion.span
            initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}
            className="absolute z-20 left-0 top-full mt-1 w-60 p-2.5 rounded-lg bg-slate-900 text-white text-xs shadow-lg block"
          >
            <span className="block font-extrabold mb-0.5">{word}</span>
            <span className="block opacity-90">{definition}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
};

const HighlightedText: React.FC<{ text: string; keyWords: KW[] }> = ({ text, keyWords }) => {
  if (keyWords.length === 0) return <>{text}</>;
  const sorted = [...keyWords].sort((a, b) => b.word.length - a.word.length);
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`\\b(${sorted.map(k => escape(k.word)).join('|')})\\b`, 'gi');
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, i) => {
        const match = sorted.find(k => k.word.toLowerCase() === part.toLowerCase());
        if (!match) return <React.Fragment key={i}>{part}</React.Fragment>;
        return <KeyWordChip key={i} word={part} definition={match.definition} />;
      })}
    </>
  );
};

// ---------- Read Gate Modal ----------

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
        <motion.div
          key="read-gate-modal"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.18 }}
            className="bg-white rounded-3xl shadow-2xl max-w-xl w-full overflow-hidden"
          >
            {failed ? (
              <>
                <div className="bg-gradient-to-br from-amber-400 to-amber-500 p-5 text-white flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                    <RotateCcw size={22} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] opacity-80">Quick check · {renderQuestionText(gate.heading)}</p>
                    <p className="font-black text-lg">Not quite — give it another read</p>
                  </div>
                </div>
                <div className="p-5">
                  <p className="text-slate-700 leading-relaxed">
                    Some answers weren&apos;t right yet. Go back and read <span className="font-extrabold">{gate.heading}</span> one more time, then tap <span className="font-extrabold">I have read this section</span> again to retry.
                  </p>
                  <button
                    onClick={onClose}
                    className="mt-5 w-full px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold inline-flex items-center justify-center gap-2 shadow-sm"
                  >
                    <BookOpen size={16} /> Read {gate.heading} Again
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="bg-gradient-to-br from-indigo-500 to-violet-600 p-5 text-white flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                    <BookOpenCheck size={22} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] opacity-80">Quick check · {renderQuestionText(gate.heading)}</p>
                    <p className="font-black text-lg">Question {idx + 1} of {total}</p>
                  </div>
                  <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 text-white/80 hover:text-white">
                    <X size={18} />
                  </button>
                </div>
                <div className="p-5">
                  <p className="text-slate-800 text-base md:text-lg font-bold leading-relaxed">{renderQuestionText(q.question)}</p>
                  <div className="mt-4 space-y-2">
                    {Object.entries(q.options).map(([k, v]) => {
                      const isPicked = picked === k;
                      const cls = isPicked
                        ? 'bg-indigo-50 border-indigo-500 text-indigo-800'
                        : 'bg-white border-slate-200 hover:border-indigo-300 text-slate-700';
                      return (
                        <button
                          key={k}
                          onClick={() => setPicks(p => ({ ...p, [safeIdx]: k }))}
                          className={`w-full text-left px-3 py-2.5 rounded-lg border-2 text-sm inline-flex items-center gap-2 ${cls}`}
                        >
                          <span className="font-extrabold uppercase">{k}.</span>
                          <span className="flex-1">{renderQuestionText(v)}</span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    onClick={handleNext}
                    disabled={!picked}
                    className="mt-5 w-full px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-extrabold inline-flex items-center justify-center gap-2 shadow-sm"
                  >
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

// ---------- Stage Intro Modal ----------

const StageIntroModal: React.FC<{
  stage: Stage | null;
  onClose: () => void;
}> = ({ stage, onClose }) => (
  <AnimatePresence>
    {stage && (() => {
      const intro = STAGE_INTRO[stage];
      const theme = STAGE_INTRO_THEME[intro.color];
      return (
        <motion.div
          key="stage-intro-modal"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.18 }}
            className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden"
          >
            <div className={`bg-gradient-to-br ${theme.from} ${theme.to} p-5 text-white flex items-center gap-3`}>
              <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                {STAGE_INTRO_ICON[stage]}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] opacity-80">Welcome to</p>
                <p className="font-black text-2xl leading-tight">{intro.title}</p>
              </div>
              <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 text-white/80 hover:text-white">
                <X size={18} />
              </button>
            </div>
            <div className="p-5">
              <p className="text-slate-700 leading-relaxed">{intro.about}</p>
              <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500 mb-3 inline-flex items-center gap-1.5">
                <ListChecks size={14} /> What to do
              </p>
              <ol className="space-y-2">
                {intro.steps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2.5 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200">
                    <span className={`shrink-0 mt-0.5 w-6 h-6 rounded-full inline-flex items-center justify-center text-white font-extrabold text-xs bg-gradient-to-br ${theme.from} ${theme.to}`}>
                      {i + 1}
                    </span>
                    <span className="flex-1 text-sm text-slate-700 leading-snug">{step}</span>
                  </li>
                ))}
              </ol>
              <button
                onClick={onClose}
                className={`mt-5 w-full px-4 py-2.5 rounded-xl text-white font-extrabold inline-flex items-center justify-center gap-2 shadow-sm ${theme.cta}`}
              >
                {"Let's go"} <ArrowRight size={16} />
              </button>
            </div>
          </motion.div>
        </motion.div>
      );
    })()}
  </AnimatePresence>
);

// ---------- Activity Modal ----------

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
        <motion.div
          key="activity-modal"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.18 }}
            className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden"
          >
            {modal.kind === 'congrats' && (
              <>
                <div className="bg-gradient-to-br from-emerald-500 to-teal-500 p-6 text-white text-center">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-white/20 flex items-center justify-center mb-3">
                    <Trophy size={28} />
                  </div>
                  <p className="font-black text-2xl">Brilliant work!</p>
                  {score && <p className="text-sm opacity-90 mt-1">Perfect score — {score.correct} out of {score.total}.</p>}
                </div>
                <div className="p-6">
                  <p className="text-slate-700 leading-relaxed">
                    You nailed every one. That&apos;s exactly the kind of focus that makes new ideas stick. Ready for what&apos;s next?
                  </p>
                  <button
                    onClick={onMoveNext}
                    className="mt-6 w-full px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold inline-flex items-center justify-center gap-2 shadow-sm"
                  >
                    {nextLabel} <ArrowRight size={16} />
                  </button>
                </div>
              </>
            )}
            {content && (
              <div className="flex flex-col sm:flex-row">
                <div className={`bg-gradient-to-br ${content.headerFrom} ${content.headerTo} p-5 text-white text-center sm:text-left sm:w-56 sm:shrink-0 flex flex-row sm:flex-col items-center sm:items-start gap-3`}>
                  <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                    {content.icon}
                  </div>
                  <div className="min-w-0">
                    <p className="font-black text-xl leading-tight">{content.title}</p>
                    {modal.kind === 'review' && score && (
                      <p className="text-xs opacity-90 mt-1">{score.correct} of {score.total} right</p>
                    )}
                    {modal.kind === 'retry' && (
                      <p className="text-xs opacity-90 mt-1">Show what you learned.</p>
                    )}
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
                          <button
                            type="button"
                            onClick={() => toggle(i)}
                            className={`w-full text-left flex items-start gap-2.5 px-3 py-2 rounded-lg border-2 transition-all ${on ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-slate-200 hover:border-indigo-300'}`}
                          >
                            <span className={`shrink-0 mt-0.5 w-5 h-5 rounded-md inline-flex items-center justify-center ${on ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-400'}`}>
                              {on ? <Check size={12} /> : <span className="font-extrabold text-[11px]">{i + 1}</span>}
                            </span>
                            <span className={`flex-1 text-sm leading-snug ${on ? 'text-emerald-900 font-bold' : 'text-slate-700'}`}>
                              {step}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <button
                    onClick={onClose}
                    disabled={!allChecked}
                    className="mt-4 w-full px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-extrabold inline-flex items-center justify-center gap-2 shadow-sm"
                  >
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

// ---------- Key Words Game ----------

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
          <span className="sm:hidden">Tap a word at the top, then tap its definition below (or the other way round) to pair them. Tap a pair again to undo.</span>
          <span className="hidden sm:inline">Tap a word on the left, then tap its definition on the right (or the other way round) to pair them. Tap a pair again to undo.</span>
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        <div className="space-y-2">
          {keyWords.map((k, i) => {
            const hasPair = local[i] !== undefined;
            return (
              <button
                type="button"
                key={i}
                disabled={inReview && !hasPair}
                onClick={() => tapWord(i)}
                className={`w-full text-left px-3 py-3 rounded-xl border-2 text-sm font-extrabold transition-all ${wordCls(i)}`}
              >
                <span className="block">{renderQuestionText(k.word)}</span>
                {hasPair && (
                  <span className="block text-[11px] font-bold uppercase tracking-wider opacity-70 mt-0.5">↔ paired</span>
                )}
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
              <button
                type="button"
                key={defIdx}
                disabled={inReview ? !used : used}
                onClick={() => tapDef(defIdx)}
                className={`w-full text-left px-3 py-3 rounded-xl border-2 text-sm font-medium transition-all ${defCls(defIdx)}`}
              >
                {renderQuestionText(keyWords[defIdx].definition)}
                {used && (
                  <span className={`${inReview ? 'inline-block' : 'hidden'} mt-1.5 px-2 py-0.5 rounded-full bg-black text-amber-300 text-[11px] font-bold uppercase tracking-wider`}>
                    This should match with {renderQuestionText(keyWords[defIdx].word)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      {inReview && (
        <ul className="mt-5 space-y-1">
          {keyWords.map((k, i) => {
            const ok = local[i] === i;
            if (ok) return null;
            return (
              <li key={i} className="text-xs text-emerald-700 font-bold inline-flex items-center gap-1">
                <Check size={12} /> {renderQuestionText(k.word)}: {renderQuestionText(k.definition)}
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-6 flex justify-end">
        {!inReview && (
          <button
            disabled={!allPaired}
            onClick={handleSubmit}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm"
          >
            <Check size={16} /> Submit pairs
          </button>
        )}
        {inReview && !perfectAt && (
          <button
            onClick={onReview}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm"
          >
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
          <p className="font-extrabold text-slate-900 text-sm">{renderQuestionText(k.word)}</p>
          <p className="text-sm text-slate-600">{renderQuestionText(k.definition)}</p>
        </li>
      ))}
    </ul>
  </SectionCard>
);

// ---------- Question blocks ----------

const TFQuestion: React.FC<{
  q: TF; idx: number; value?: string; onChange: (v: string) => void; locked: boolean; reveal: boolean;
}> = ({ q, idx, value, onChange, locked, reveal }) => {
  const correct = String(q.answer).toLowerCase();
  return (
    <div className="py-2">
      <p className="text-base text-slate-800 mb-3 leading-relaxed"><span className="font-bold text-slate-500 mr-1">{idx + 1}.</span>{renderQuestionText(q.question)}</p>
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
            <button
              key={opt}
              disabled={locked}
              onClick={() => onChange(opt)}
              className={`flex-1 py-2 rounded-lg border-2 font-bold text-sm inline-flex items-center justify-center gap-1 ${cls}`}
            >
              {(reveal || locked) && isCorrect ? <Check size={14} /> : null}
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const MCQuestion: React.FC<{
  q: MC; idx: number; value?: string; onChange: (v: string) => void; locked: boolean; reveal: boolean;
}> = ({ q, idx, value, onChange, locked, reveal }) => {
  const correct = String(q.answer).toLowerCase();
  return (
    <div className="py-2">
      <p className="text-base text-slate-800 mb-3 leading-relaxed"><span className="font-bold text-slate-500 mr-1">{idx + 1}.</span>{renderQuestionText(q.question)}</p>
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
            <button
              key={k}
              disabled={locked}
              onClick={() => onChange(k)}
              className={`text-left px-3 py-2 rounded-lg border-2 text-sm inline-flex items-center gap-2 ${cls}`}
            >
              <span className="font-extrabold uppercase">{k}.</span>
              <span className="flex-1">{renderQuestionText(v)}</span>
              {(reveal || locked) && isCorrect ? <Check size={14} /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const FIBSection: React.FC<{
  data: FIB;
  answers: Answers;
  setAns: (k: string, v: any) => void;
  locked: boolean;
  reveal: boolean;
}> = ({ data, answers, setAns, locked, reveal }) => {
  const wordBank = data.word_bank ?? [];
  const questions = data.questions ?? [];
  const [focused, setFocused] = useState<number | null>(null);

  const usedWords = new Set(
    Object.entries(answers)
      .filter(([k]) => k.startsWith('fib-'))
      .map(([, v]) => String(v ?? '').toLowerCase())
      .filter(Boolean)
  );

  const clearBlank = (i: number) => {
    if (locked) return;
    setAns(`fib-${i}`, '');
    setFocused(i);
  };

  return (
    <div>
      {wordBank.length > 0 && (
        <div className="mb-3 p-3 rounded-xl bg-amber-50 border border-amber-200">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 mb-2">Word bank</p>
          <div className="flex flex-wrap gap-2">
            {wordBank.map((w, i) => {
              const used = usedWords.has(w.toLowerCase());
              return (
                <span
                  key={i}
                  className={`px-2.5 py-1 rounded-full text-xs font-bold border ${used ? 'bg-slate-200 text-slate-400 border-slate-200 line-through' : 'bg-white text-amber-800 border-amber-300'}`}
                >
                  {renderQuestionText(w)}
                </span>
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
                    <span>{renderQuestionText(p)}</span>
                    {j < parts.length - 1 && (
                      <select
                        disabled={locked}
                        value={value}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v === '') clearBlank(i);
                          else setAns(`fib-${i}`, v);
                        }}
                        style={{
                          width: `${Math.max(6, ...wordBank.map(w => w.length)) + 4}ch`,
                          backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='%234f46e5'><path d='M5 7l5 6 5-6z'/></svg>")`,
                          backgroundRepeat: 'no-repeat',
                          backgroundPosition: 'right 2px center',
                          backgroundSize: '14px 14px',
                          paddingRight: '18px',
                        }}
                        className={`appearance-none inline-block align-baseline bg-transparent text-center px-1 py-0 mx-0.5 border-0 border-b-2 rounded-none text-base font-bold cursor-pointer focus:outline-none focus:ring-0 ${
                          (reveal || locked) && value
                            ? isCorrect
                              ? 'border-emerald-500 text-emerald-700'
                              : 'border-rose-500 text-rose-700'
                            : value
                              ? 'border-indigo-500 text-indigo-700'
                              : 'border-dashed border-indigo-400 text-indigo-400 hover:border-indigo-600'
                        }`}
                      >
                        <option value=""> </option>
                        {wordBank.map((w, wi) => {
                          const usedElsewhere = usedWords.has(w.toLowerCase()) && w.toLowerCase() !== value.toLowerCase();
                          return (<option key={wi} value={w} disabled={usedElsewhere}>{w}</option>);
                        })}
                      </select>
                    )}
                  </React.Fragment>
                ))}
              </p>
              {(reveal || locked) && !isCorrect && (
                <p className="text-sm md:text-base text-emerald-700 mt-2 font-bold inline-flex items-center gap-1.5">
                  <Check size={16} /> Answer: {renderQuestionText(correctRaw)}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface AIGrade { correct: boolean; score: number; feedback: string }

const OEQuestion: React.FC<{
  q: OE; idx: number; value?: string; onChange: (v: string) => void;
  locked: boolean; reveal: boolean; aiGrade?: AIGrade; grading?: boolean;
}> = ({ q, idx, value, onChange, locked, reveal, aiGrade, grading }) => {
  const textareaCls = locked
    ? aiGrade
      ? aiGrade.correct
        ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
        : 'bg-rose-50 border-rose-400 text-rose-800'
      : 'bg-white border-slate-200 text-slate-600'
    : 'bg-white border-slate-200 hover:border-indigo-300 focus:border-indigo-500 text-slate-800';

  return (
    <div className="py-2">
      <p className="text-base text-slate-800 mb-3 leading-relaxed">
        <span className="font-bold text-slate-500 mr-1">{idx + 1}.</span>{renderQuestionText(q.question)}
      </p>
      <textarea
        disabled={locked}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        rows={4}
        placeholder="Write your answer here…"
        className={`w-full rounded-xl border-2 px-3 py-2.5 text-sm leading-relaxed resize-none focus:outline-none transition-all ${textareaCls}`}
      />
      {grading && (
        <p className="mt-2 text-xs text-indigo-600 font-semibold inline-flex items-center gap-1.5">
          <Loader2 size={12} className="animate-spin" /> AI is marking your answer…
        </p>
      )}
      {reveal && aiGrade && (
        <p className={`text-sm md:text-base mt-2 font-bold inline-flex items-center gap-1.5 ${aiGrade.correct ? 'text-emerald-700' : 'text-rose-600'}`}>
          {aiGrade.correct
            ? <><Check size={16} /> {renderQuestionText(aiGrade.feedback)}</>
            : <><XCircle size={16} /> {renderQuestionText(aiGrade.feedback)}</>}
        </p>
      )}
    </div>
  );
};

const QuestionBlocks: React.FC<{
  data: Exercise;
  answers: Answers;
  setAns: (k: string, v: any) => void;
  locked: boolean;
  revealCorrect: boolean;
  aiGrades?: Record<number, AIGrade>;
  gradingOE?: boolean;
}> = ({ data, answers, setAns, locked, revealCorrect, aiGrades, gradingOE }) => (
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
    {/* open_ended disabled */}
  </>
);

const SubmittableRunner: React.FC<{
  data: Exercise;
  savedAnswers: Answers;
  submittedAt?: string;
  score?: { correct: number; total: number };
  perfectAt?: string;
  submitLabel?: string;
  onChange: (answers: Answers, allAnswered: boolean) => void;
  onSubmit: (answers: Answers, score: { correct: number; total: number }) => void;
  onReview: () => void;
}> = ({ data, savedAnswers, submittedAt, score, perfectAt, submitLabel = 'Submit', onChange, onSubmit, onReview }) => {
  const [answers, setAnswers] = useState<Answers>(savedAnswers);
  const [gradingOE, setGradingOE] = useState(false);
  const [aiGrades, setAiGrades] = useState<Record<number, AIGrade>>({});
  const [gradeError, setGradeError] = useState<string | null>(null);

  const inReview = !!submittedAt;
  const allAnswered = isAllAnswered(data, answers);
  const hasOE = false; // open_ended disabled

  const oeAllGraded = !hasOE || Object.keys(aiGrades).length === (data.open_ended?.length ?? 0);
  const isPerfect = !!score && (score.total === 0 || score.correct === score.total);

  useEffect(() => { if (!inReview) onChange(answers, allAnswered); }, [answers, allAnswered, inReview]); // eslint-disable-line react-hooks/exhaustive-deps

  const setAns = (k: string, v: any) => setAnswers(a => ({ ...a, [k]: v }));

  const handleSubmit = async () => {
    const autoScore = gradeAnswers(data, answers);

    if (!hasOE) {
      onSubmit(answers, autoScore);
      return;
    }

    setGradingOE(true);
    setGradeError(null);
    try {
      const qLines = (data.open_ended ?? []).map((q, i) =>
        `Question ${i + 1}:\nQuestion: ${q.question}\nModel answer: ${q.answer ?? '(none provided — use your judgement)'}\nStudent answer: ${String(answers[`oe-${i}`] ?? '').trim() || '(blank)'}`
      ).join('\n\n---\n\n');

      const prompt = `You are a fair, encouraging teacher grading student open-ended answers for a school exercise.

GRADING RULES:
1. Mark "correct": true if the student's answer covers at least 30% of the key idea in the model answer.
2. Mark "correct": false only if the answer is completely off-topic, blank, or shows zero understanding.
3. Never penalise for spelling mistakes or informal language.
4. "feedback" must be one short, encouraging sentence.
5. "score" field: 0–100 reflecting closeness to model answer.

QUESTIONS TO GRADE:
${qLines}

Return ONLY a valid JSON array. Schema per item:
{ "idx": <0-based int>, "correct": <boolean>, "score": <0-100 int>, "feedback": <string> }`;

      const { data: resp, error } = await supabase.functions.invoke('gemini-chat', { body: { prompt } });
      if (error) throw new Error(error.message);

      const raw: string = resp?.response ?? resp?.text ?? '';
      const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
      const grades: { idx: number; correct: boolean; score: number; feedback: string }[] = JSON.parse(cleaned);

      const gradeMap: Record<number, AIGrade> = {};
      for (const g of grades) gradeMap[g.idx] = { correct: g.correct, score: g.score ?? (g.correct ? 100 : 0), feedback: g.feedback };
      setAiGrades(gradeMap);

      const oeCorrect = Object.values(gradeMap).filter(g => g.correct).length;
      const combined = { correct: autoScore.correct + oeCorrect, total: autoScore.total };
      onSubmit(answers, combined);
    } catch {
      setGradeError('AI marking failed — submitting without open-ended scores.');
      const combined = { correct: autoScore.correct, total: autoScore.total };
      onSubmit(answers, combined);
    } finally {
      setGradingOE(false);
    }
  };

  return (
    <div>
      <QuestionBlocks data={data} answers={answers} setAns={setAns} locked={inReview} revealCorrect={inReview} aiGrades={aiGrades} gradingOE={gradingOE} />
      {gradeError && <p className="mt-3 text-xs text-amber-600 font-medium">{gradeError}</p>}
      <div className="mt-8 flex justify-end">
        {!inReview && (
          <button
            disabled={!allAnswered || gradingOE}
            onClick={handleSubmit}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm"
          >
            {gradingOE ? <><Loader2 size={15} className="animate-spin" /> Marking…</> : <><Check size={16} /> {submitLabel}</>}
          </button>
        )}
        {inReview && !isPerfect && !perfectAt && oeAllGraded && (
          <button
            onClick={onReview}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm"
          >
            <RotateCcw size={16} /> I have reviewed
          </button>
        )}
      </div>
    </div>
  );
};

const AssessmentChecklist: React.FC<{
  items: string[];
  ticks: Record<number, boolean>;
  completedAt?: string;
  onTick: (ticks: Record<number, boolean>) => void;
}> = ({ items, ticks, completedAt, onTick }) => (
  <DocSection color="rose" heading="Self-check">
    <p className="text-sm text-slate-500 -mt-2 mb-4 italic">Tick each one you can honestly say yes to.</p>
    <ul className="space-y-2">
      {items.map((it, i) => {
        const checked = !!ticks[i];
        return (
          <li key={i}>
            <button
              type="button"
              disabled={!!completedAt}
              onClick={() => onTick({ ...ticks, [i]: !checked })}
              className={`w-full text-left flex items-start gap-3 px-3 py-2.5 rounded-xl border-2 transition-all ${checked ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-slate-200 hover:border-indigo-300'}`}
            >
              {checked ? <CheckCircle2 className="text-emerald-600 mt-0.5 shrink-0" size={18} /> : <Circle className="text-slate-400 mt-0.5 shrink-0" size={18} />}
              <span className={`text-base ${checked ? 'text-emerald-900 font-bold' : 'text-slate-700'}`}>{renderQuestionText(it)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  </DocSection>
);

// ---------- Syntax Read View ----------

const SyntaxReadView: React.FC<{
  title: string;
  content: Record<string, any>;
  keyWords: KW[];
  gates: Record<string, boolean>;
  onGatePass: (key: string) => void;
  onOpenIntro: () => void;
  onDone: () => void;
  isEditMode?: boolean;
  onHeadingChange?: (stepIdx: number, heading: string) => void;
}> = ({ title, content, keyWords, gates, onGatePass, onOpenIntro, onDone, isEditMode = false, onHeadingChange }) => {
  const overview = normalizeText(content.overview);
  const objectives = normalizeText(content.objectives);
  const introduction = normalizeText(content.introduction);
  const kwSection = normalizeKeyWords(content.key_words);
  const steps: SyntaxStep[] = content.step_by_step_understanding ?? [];

  const [openGate, setOpenGate] = useState<{ key: string; mcqs: MCQ[]; heading: string } | null>(null);
  const [completedBullets, setCompletedBullets] = useState<Set<number>>(new Set());
  const markBulletDone = (globalIdx: number) =>
    startTransition(() => setCompletedBullets(prev => new Set([...prev, globalIdx])));

  type ReadSection = {
    key: string;
    heading: string;
    color: keyof typeof DOC_COLOR;
    mcqs?: MCQ[];
    render: (opts: { isBlurred: boolean }) => React.ReactNode;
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
              <span className="font-extrabold text-slate-900 shrink-0">{renderQuestionText(k.word)}</span>
              <span className="text-slate-400">—</span>
              <span className="text-lg leading-relaxed">{renderQuestionText(k.definition)}</span>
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

  if (steps.length > 0) {
    sections.push({
      key: 'step_by_step',
      heading: 'Step by Step Understanding',
      color: 'rose',
      mcqs: undefined,
      render: () => (
        <div>
          {steps.map((s, i) => {
            const normalisedRule: SyntaxRule | undefined = s.rule ?? (s.concept_map ? (() => {
              const rawPills = s.concept_map!.pills ?? [];
              const pillItems: PillItem[] = rawPills.every(p => typeof p === 'object')
                ? (rawPills as PillItem[])
                : [];
              const slots: string[] = pillItems.length > 0
                ? pillItems.map(p => p.name)
                : (rawPills as string[]);
              return {
                pattern_slots: { slots, pillItems: pillItems.length > 0 ? pillItems : undefined, summary: s.concept_map!.summary },
                mapped_examples: s.concept_map!.examples ?? [],
              };
            })() : undefined);

            const bullets: SyntaxBullet[] = Array.isArray(s.bullet_points) && s.bullet_points.length > 0
              ? s.bullet_points
              : [{
                  title: s.topic_heading,
                  explanation: undefined,
                  explanation_bullets: Array.isArray(s.explanation_points) ? s.explanation_points
                                     : Array.isArray(s.explanation_bullets) ? s.explanation_bullets : [],
                  rule: normalisedRule,
                  guided_practice: s.guided_practice,
                }];

            return bullets.map((bullet, bi) => {
              const isLocked = i > 0 && bi === 0 && !!steps[i - 1].guided_practice && !completedBullets.has(i - 1);
              return (
                <SyntaxRuleCard
                  key={`${i}-${bi}`}
                  bullet={bullet}
                  bulletIdx={i}
                  isLocked={isLocked}
                  onComplete={() => markBulletDone(i)}
                />
              );
            });
          })}
        </div>
      ),
    });
  }


  let firstUnpassedIdx = -1;
  if (!isEditMode) {
    for (let i = 0; i < sections.length; i++) {
      const sec = sections[i];
      if (sec.mcqs && sec.mcqs.length > 0 && !gates[sec.key]) { firstUnpassedIdx = i; break; }
    }
  }
  const allGatesPassed = isEditMode || firstUnpassedIdx === -1;

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-10 py-8 md:py-12 pb-32">
      <article className="text-justify [hyphens:auto]">
        <div className="flex items-center gap-2 text-slate-500 mb-2">
          <BookOpen size={16} />
          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-bold uppercase tracking-[0.2em]">Read</span>
          <button onClick={onOpenIntro} className="p-1 rounded-full text-slate-400 hover:text-indigo-700 hover:bg-indigo-50" title="What is this section?"><Info size={16} /></button>
        </div>
        <h1 className="text-[31px] md:text-[55px] font-black text-slate-900 leading-tight tracking-tight">{renderQuestionText(title)}</h1>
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
                  {sec.key !== 'step_by_step' && showButton && (
                    <div className="ml-auto inline-flex items-center gap-1">
                      <motion.span
                        aria-hidden
                        animate={{ x: [0, 6, 0] }}
                        transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
                        className="text-xl select-none"
                      >
                        👉
                      </motion.span>
                      <button
                        onClick={() => setOpenGate({ key: sec.key, mcqs: sec.mcqs!, heading: sec.heading })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-sm"
                      >
                        <BookOpenCheck size={14} /> I have read this section
                      </button>
                    </div>
                  )}
                </div>
                {sec.render({ isBlurred })}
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
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <Sparkles size={22} />
          </div>
          <div className="min-w-0">
            <p className="font-extrabold text-lg">Done reading?</p>
            <p className="text-sm opacity-90">
              {allGatesPassed ? 'Test what you remember in the Key Words activity.' : 'Finish the section checks above to unlock this.'}
            </p>
          </div>
        </div>
        <button
          onClick={onDone}
          disabled={!allGatesPassed}
          className="px-4 py-2.5 rounded-xl bg-white text-emerald-700 disabled:bg-white/40 disabled:text-emerald-900/60 disabled:cursor-not-allowed font-extrabold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-emerald-50 shadow-sm shrink-0"
        >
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

// ---------- Main LanguageSyntaxCartridge ----------

export const ConceptMappingCartridge: React.FC<CartridgeProps> = ({ content: originalContent, title, description, onClose, isEditMode = false, onContentChange }) => {
  const content = useMemo(() => resourceForCartridge(originalContent), [originalContent]);
  const [saved, setSaved] = useState<SavedState>({});
  const [introStage, setIntroStage] = useState<Stage | null>(null);

  type ActivityKey = 'keywords' | 'exercise' | 'assignment';
  type ModalKind = 'review' | 'retry' | 'congrats';
  const [activityModal, setActivityModal] = useState<{ stage: ActivityKey; kind: ModalKind } | null>(null);

  const NEXT_LABEL: Record<ActivityKey, { label: string; next: Stage }> = {
    keywords:   { label: 'Move to Exercise',   next: 'exercise' },
    exercise:   { label: 'Move to Assignment', next: 'assignment' },
    assignment: { label: 'Move to Assessment', next: 'assessment' },
  };

  const resolvedTitle = (content.title as string) || title;
  const keyWords: KW[] = normalizeKeyWords(content.key_words).terms.filter((k: KW) => k.word && k.definition);
  const exercise: Exercise | undefined = content.exercise;
  const assignment: Exercise | undefined = content.assignment;
  const assessment: string[] = Array.isArray(content.assessment) ? content.assessment : [];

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
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-slate-50 flex flex-col"
    >
      {/* Top bar */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="flex items-center h-14 px-4">
          <button
            onClick={onClose}
            className="inline-flex items-center gap-2 text-slate-700 hover:text-slate-900 transition-colors"
          >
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
            <div className="w-9 h-9 rounded-full bg-orange-400 flex items-center justify-center text-white font-bold text-sm select-none">
              S
            </div>
          </div>
        </div>

        <Stepper
          stageStatus={stageStatus}
          currentStage={currentStage}
          canJump={canJump}
          onJump={goStage}
        />
      </div>

      {/* Body */}
      <div ref={scrollerRef} className="flex-1 overflow-y-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentStage}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            {currentStage === 'read' && (
              <SyntaxReadView
                title={resolvedTitle}
                content={content}
                keyWords={keyWords}
                gates={saved.readGates ?? {}}
                onOpenIntro={() => setIntroStage('read')}
                onGatePass={(key) => setSaved(s => ({ ...s, readGates: { ...(s.readGates ?? {}), [key]: true } }))}
                onDone={() => {
                  setSaved(s => ({ ...s, readDone: true }));
                  goStage('keywords');
                }}
                isEditMode={isEditMode}
                onHeadingChange={(stepIdx, heading) => {
                  if (!onContentChange) return;
                  const steps: SyntaxStep[] = content.step_by_step_understanding ?? [];
                  onContentChange({
                    ...content,
                    step_by_step_understanding: steps.map((s, i) =>
                      i === stepIdx ? { ...s, topic_heading: heading } : s
                    ),
                  });
                }}
              />
            )}

            {currentStage === 'keywords' && (
              <div className="max-w-4xl mx-auto px-4 md:px-10 py-8 md:py-12 pb-32">
                <div className="flex items-center gap-2 mb-2">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 text-[11px] font-bold uppercase tracking-[0.2em]">Key Words</span>
                  <button onClick={() => setIntroStage('keywords')} className="p-1 rounded-full text-slate-400 hover:text-amber-700 hover:bg-amber-50" title="What is this section?"><Info size={16} /></button>
                </div>
                <h1 className="text-[31px] md:text-[55px] font-black text-slate-900 leading-tight tracking-tight">{renderQuestionText(resolvedTitle)}</h1>
                <p className="mt-2 text-slate-500 text-base md:text-lg">A quick warm-up to test what you remember.</p>
                <div className="mt-3 h-1 w-16 rounded-full bg-slate-300" />
                <div className="mt-8">
                  {saved.keyWordsScore && saved.keyWordsSubmittedAt && (
                    <ScoreBanner score={saved.keyWordsScore} submittedAt={saved.keyWordsSubmittedAt} color="amber" label="Submitted" />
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
                          ...s,
                          keyWordsPairings: pairings,
                          keyWordsSubmittedAt: now,
                          keyWordsScore: score,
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
                  onBack={() => goStage('read')}
                  backLabel="Read"
                  onNext={() => {
                    if (!hasKeyWordsGame && keyWords.length > 0) setSaved(s => ({ ...s, keyWordsDone: true }));
                    goStage('exercise');
                  }}
                  nextLabel="Move to Exercise"
                  nextDisabled={hasKeyWordsGame ? !saved.keyWordsPerfectAt : false}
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
                <h1 className="text-[31px] md:text-[55px] font-black text-slate-900 leading-tight tracking-tight">{renderQuestionText(resolvedTitle)}</h1>
                <p className="mt-2 text-slate-500 text-base md:text-lg">Practice — retry as many times as you like.</p>
                <div className="mt-3 h-1 w-16 rounded-full bg-slate-300" />
                <div className="mt-8">
                  {saved.exerciseScore && saved.exerciseSubmittedAt && (
                    <ScoreBanner score={saved.exerciseScore} submittedAt={saved.exerciseSubmittedAt} color="violet" label="Submitted" />
                  )}
                  {!hasExercise ? (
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
                        setSaved(s => ({
                          ...s,
                          exerciseAnswers: answers,
                          exerciseSubmittedAt: now,
                          exerciseScore: score,
                          exercisePerfectAt: perfect ? now : s.exercisePerfectAt,
                        }));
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
                  onBack={() => goStage('keywords')}
                  backLabel="Key Words"
                  onNext={() => goStage('assignment')}
                  nextLabel="Move to Assignment"
                  nextDisabled={hasExercise ? !saved.exercisePerfectAt : false}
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
                <h1 className="text-[31px] md:text-[55px] font-black text-slate-900 leading-tight tracking-tight">{renderQuestionText(resolvedTitle)}</h1>
                <p className="mt-2 text-slate-500 text-base md:text-lg">One submission. Make it count.</p>
                <div className="mt-3 h-1 w-16 rounded-full bg-slate-300" />
                <div className="mt-8">
                  {!hasAssignment ? (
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
                        setSaved(s => ({
                          ...s,
                          assignmentAnswers: answers,
                          assignmentSubmittedAt: now,
                          assignmentScore: score,
                          assignmentPerfectAt: perfect ? now : s.assignmentPerfectAt,
                        }));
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
                  onBack={() => goStage('exercise')}
                  backLabel="Exercise"
                  onNext={() => goStage('assessment')}
                  nextLabel="Move to Assessment"
                  nextDisabled={hasAssignment ? !saved.assignmentPerfectAt : false}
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
                <h1 className="text-[31px] md:text-[55px] font-black text-slate-900 leading-tight tracking-tight">{renderQuestionText(resolvedTitle)}</h1>
                <p className="mt-2 text-slate-500 text-base md:text-lg">{"Reflect on what you've learned."}</p>
                <div className="mt-3 h-1 w-16 rounded-full bg-slate-300" />
                <div className="mt-8">
                  {!hasAssessment ? (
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
                    <button
                      onClick={onClose}
                      className="mt-4 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-emerald-700 font-extrabold text-sm hover:bg-emerald-50 shadow-sm"
                    >
                      <CheckCircle2 size={16} /> Close preview
                    </button>
                  </div>
                ) : (
                  <StageNav
                    onBack={() => goStage('assignment')}
                    backLabel="Assignment"
                    onNext={() => {
                      const now = new Date().toISOString();
                      setSaved(s => ({ ...s, completedAt: s.completedAt ?? now }));
                    }}
                    nextLabel="Mark as complete"
                    nextDisabled={hasAssessment ? !assessment.every((_, i) => saved.assessmentTicks?.[i]) : false}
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

  return createPortal(node, document.body);
};
