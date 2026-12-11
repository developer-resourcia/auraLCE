import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ReadGateButton, gateMsFor, STEP_GATE_MS } from './ReadGateButton';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  X, CheckCircle2, Circle, Lock, Sparkles, BookOpen,
  PuzzleIcon, ClipboardList, GraduationCap, ListChecks, RotateCcw,
  ArrowRight, Check, Trophy, ChevronLeft, Info, BookOpenCheck, Loader2,
  XCircle, Upload, Eye,
} from 'lucide-react';
import { supabase } from '../../../utils/supabase/client';
import { uploadToR2 } from '../../../utils/r2Upload';
import type { CartridgeProps } from './cartridgeRegistry';
import { renderQuestionText } from '../../utils/questionText';
import { newLegacyQuestion, spliceResourceOptions, toStrictLegacyResource } from '../../../utils/resourceSchema';
import { checkpointQuestions } from '../../../utils/resourceCheckpointSchema';
import { resourceForCartridge } from '../../../utils/resourceMcqSchema';

// ---------- Local types ----------

interface KW { word: string; definition: string }
interface TF { question: string; answer: string }
interface MC { question: string; options: Record<string, string>; answer: string }
interface FIB { word_bank?: string[]; questions?: { question: string; answer: string }[] }
interface OE { question: string; answer?: string }
interface Exercise { true_or_false?: TF[]; multiple_choice?: MC[]; fill_in_the_blank?: FIB; open_ended?: OE[] }
interface MCQ { question: string; options: Record<string, string>; answer: string }
interface Step { topic_heading?: string; bullet_points?: string[]; mcqs?: MCQ[]; questions?: MCQ[] }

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
    about: 'This is where you learn the chapter. Read each part carefully.',
    steps: [
      'Read every section from top to bottom.',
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

const SCORE_COLOR: Record<string, { bg: string; border: string; text: string; subtext: string; icon: string }> = {
  indigo:  { bg: 'bg-indigo-50',  border: 'border-indigo-200',  text: 'text-indigo-900',  subtext: 'text-indigo-700',  icon: 'text-indigo-600' },
  amber:   { bg: 'bg-amber-50',   border: 'border-amber-200',   text: 'text-amber-900',   subtext: 'text-amber-700',   icon: 'text-amber-600' },
  violet:  { bg: 'bg-violet-50',  border: 'border-violet-200',  text: 'text-violet-900',  subtext: 'text-violet-700',  icon: 'text-violet-600' },
  emerald: { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-900', subtext: 'text-emerald-700', icon: 'text-emerald-600' },
};

// ---------- Primitive components ----------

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
        <p className={`font-extrabold ${c.text}`}>
          {score.correct} / {score.total} — {message}
        </p>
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
    <div className="flex items-center gap-1 overflow-x-auto">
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
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold border-2 transition-all ${color}`}
            >
              {status === 'done' ? <Check size={12} /> : <Icon size={12} />}
              {STAGE_META[s].label}
            </button>
            {i < STAGE_ORDER.length - 1 && (
              <div className={`h-0.5 w-3 ${status === 'done' ? 'bg-emerald-400' : 'bg-slate-200'}`} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  </div>
);

// ---------- Inline keyword highlighting ----------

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
        {renderQuestionText(word)}
      </button>
      <AnimatePresence>
        {open && (
          <motion.span
            initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}
            className="absolute z-20 left-0 top-full mt-1 w-60 p-2.5 rounded-lg bg-slate-900 text-white text-xs shadow-lg block"
          >
            <span className="block font-extrabold mb-0.5">{renderQuestionText(word)}</span>
            <span className="block opacity-90">{renderQuestionText(definition)}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
};

const HighlightedText: React.FC<{ text: string; keyWords: KW[] }> = ({ text, keyWords }) => {
  if (keyWords.length === 0) return <>{renderQuestionText(text)}</>;
  const sorted = [...keyWords].sort((a, b) => b.word.length - a.word.length);
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`\\b(${sorted.map(k => escape(k.word)).join('|')})\\b`, 'gi');
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, i) => {
        const match = sorted.find(k => k.word.toLowerCase() === part.toLowerCase());
        if (!match) return <React.Fragment key={i}>{renderQuestionText(part)}</React.Fragment>;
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
                    Some answers weren't right yet. Go back and read <span className="font-extrabold">{renderQuestionText(gate.heading)}</span> one more time, then tap <span className="font-extrabold">I am done with {renderQuestionText(gate.heading)}</span> again to retry.
                  </p>
                  <button
                    onClick={onClose}
                    className="mt-5 w-full px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold inline-flex items-center justify-center gap-2 shadow-sm"
                  >
                    <BookOpen size={16} /> Read {renderQuestionText(gate.heading)} Again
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

// ---------- Read View ----------

type ReadDraft = {
  overviewText: string[];
  objectivesText: string[];
  introText: string[];
  steps: Array<{ heading: string; bullets: string[]; imageUrl: string }>;
};

const EditableText: React.FC<{ value: string; onChange: (v: string) => void; className?: string }> = ({ value, onChange, className = '' }) => (
  <textarea
    value={value}
    onChange={e => onChange(e.target.value)}
    rows={Math.max(1, Math.ceil(value.length / 72))}
    spellCheck={false}
    className={`w-full bg-amber-50/40 border border-dashed border-amber-300 rounded-lg px-2 py-1 resize-none outline-none focus:border-amber-500 focus:bg-amber-50 transition-colors ${className}`}
  />
);

const TopicImageButton: React.FC<{
  imageUrl: string;
  onUploaded: (url: string) => void;
  onView: () => void;
}> = ({ imageUrl, onUploaded, onView }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadToR2(file, 'Resource/Images');
      onUploaded(url);
    } catch (err) {
      console.error('Topic image upload failed', err);
      alert('Image upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  };
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.png,.jpg,.jpeg,.webp,.gif,.svg"
        onChange={handleFile}
        className="hidden"
      />
      {imageUrl ? (
        <button
          type="button"
          onClick={onView}
          className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-200 text-xs font-bold transition-colors"
        >
          <Eye size={14} /> View
        </button>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg bg-slate-100 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-200 hover:text-amber-600 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-bold transition-colors"
        >
          {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Upload
        </button>
      )}
    </>
  );
};

const ReadView: React.FC<{
  title: string;
  content: Record<string, any>;
  keyWords: KW[];
  gates: Record<string, boolean>;
  onGatePass: (key: string) => void;
  onOpenIntro: () => void;
  onDone: () => void;
  isEditMode?: boolean;
  onDraftChange?: (draft: ReadDraft) => void;
}> = ({ title, content, keyWords, gates, onGatePass, onOpenIntro, onDone, isEditMode = false, onDraftChange }) => {
  const overview = normalizeText(content.overview);
  const objectives = normalizeText(content.objectives);
  const introduction = normalizeText(content.introduction);
  const kwSection = normalizeKeyWords(content.key_words);
  const steps: Step[] = content.step_by_step_understanding ?? [];

  // Draft state for inline editing — initialized once from content
  const [draft, setDraft] = useState<ReadDraft>(() => ({
    overviewText: overview.text.length ? overview.text : [''],
    objectivesText: objectives.text.length ? objectives.text : [''],
    introText: introduction.text.length ? introduction.text : [''],
    steps: steps.map(s => ({ heading: s.topic_heading ?? '', bullets: s.bullet_points ?? [], imageUrl: (s as any).imageUrl ?? '' })),
  }));

  // Image view modal (edit mode)
  const [viewImage, setViewImage] = useState<string | null>(null);

  const updateDraft = (updater: (prev: ReadDraft) => ReadDraft) => {
    setDraft(prev => {
      const next = updater(prev);
      onDraftChange?.(next);
      return next;
    });
  };

  const [openGate, setOpenGate] = useState<{ key: string; mcqs: MCQ[]; heading: string } | null>(null);

  type ReadSection = {
    key: string;
    heading: string;
    color: keyof typeof DOC_COLOR;
    mcqs?: MCQ[];
    render: (opts: { isBlurred: boolean; next?: string }) => React.ReactNode;
  };

  const sections: ReadSection[] = [];

  if (overview.text.length > 0) {
    sections.push({
      key: 'overview', heading: 'Overview', color: 'indigo', mcqs: overview.mcqs,
      render: () => (
        <div className="space-y-3 text-slate-700 leading-relaxed text-lg">
          {isEditMode
            ? draft.overviewText.map((p, i) => (
                <EditableText key={i} value={p} onChange={v => updateDraft(d => ({ ...d, overviewText: d.overviewText.map((x, j) => j === i ? v : x) }))} className="text-lg leading-relaxed" />
              ))
            : overview.text.map((p, i) => (<p key={i}><HighlightedText text={p} keyWords={keyWords} /></p>))
          }
        </div>
      ),
    });
  }
  if (objectives.text.length > 0 || isEditMode) {
    sections.push({
      key: 'objectives', heading: "What you'll learn", color: 'violet', mcqs: objectives.mcqs,
      render: () => (
        <ul className="space-y-2">
          {isEditMode
            ? draft.objectivesText.map((o, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 size={20} className="text-slate-400 mt-2 shrink-0" />
                  <EditableText value={o} onChange={v => updateDraft(d => ({ ...d, objectivesText: d.objectivesText.map((x, j) => j === i ? v : x) }))} className="text-lg leading-relaxed flex-1" />
                </li>
              ))
            : objectives.text.map((o, i) => (
                <li key={i} className="flex items-start gap-2 text-slate-700 text-lg leading-relaxed">
                  <CheckCircle2 size={20} className="text-slate-400 mt-1 shrink-0" />
                  <span><HighlightedText text={o} keyWords={keyWords} /></span>
                </li>
              ))
          }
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
          {isEditMode
            ? draft.introText.map((p, i) => (
                <EditableText key={i} value={p} onChange={v => updateDraft(d => ({ ...d, introText: d.introText.map((x, j) => j === i ? v : x) }))} className="text-lg leading-relaxed" />
              ))
            : introduction.text.map((p, i) => (<p key={i}><HighlightedText text={p} keyWords={keyWords} /></p>))
          }
        </div>
      ),
    });
  }
  steps.forEach((s, i) => {
    const stepKey = `step-${i}`;
    const stepHeading = isEditMode ? (draft.steps[i]?.heading ?? s.topic_heading ?? `Step ${i + 1}`) : (s.topic_heading || `Step ${i + 1}`);
    const stepMcqs = checkpointQuestions(s);
    sections.push({
      key: stepKey, heading: i === 0 ? 'Step by Step Understanding' : stepHeading, color: 'rose', mcqs: isEditMode ? undefined : stepMcqs,
      render: ({ isBlurred, next }) => {
        const isGate = !isEditMode && !!(stepMcqs && stepMcqs.length > 0);
        const passed = isGate && !!gates[stepKey];
        const showButton = isGate && !passed && !isBlurred;
        const draftStep = draft.steps[i] ?? { heading: s.topic_heading ?? '', bullets: s.bullet_points ?? [], imageUrl: (s as any).imageUrl ?? '' };
        return (
          <div>
            <div className="flex items-center gap-3 mb-3 flex-wrap">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-800 text-white font-black text-xs shrink-0">{i + 1}</span>
              {isEditMode ? (
                <input
                  type="text"
                  value={draftStep.heading}
                  onChange={e => updateDraft(d => ({ ...d, steps: d.steps.map((st, si) => si === i ? { ...st, heading: e.target.value } : st) }))}
                  className="text-base md:text-lg font-extrabold text-slate-900 bg-amber-50/40 border-b-2 border-dashed border-amber-300 focus:border-amber-500 outline-none px-1 flex-1"
                  placeholder={`Step ${i + 1} heading`}
                />
              ) : (
                <h3 className="text-base md:text-lg font-extrabold text-slate-900">{renderQuestionText(stepHeading)}</h3>
              )}
              {isEditMode && (
                <div className="ml-auto shrink-0">
                  <TopicImageButton
                    imageUrl={draftStep.imageUrl}
                    onUploaded={url => updateDraft(d => ({ ...d, steps: d.steps.map((st, si) => si === i ? { ...st, imageUrl: url } : st) }))}
                    onView={() => setViewImage(draftStep.imageUrl)}
                  />
                </div>
              )}
              {!isEditMode && passed && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold uppercase tracking-wider">
                  <Check size={12} /> Read
                </span>
              )}
            </div>
            <ul className="border-l-2 border-slate-200 pl-4 space-y-2">
              {isEditMode
                ? draftStep.bullets.map((b, j) => (
                    <li key={j} className="flex items-start gap-2">
                      <span className="text-slate-400 mt-2 shrink-0 text-sm">•</span>
                      <EditableText value={b} onChange={v => updateDraft(d => ({ ...d, steps: d.steps.map((st, si) => si === i ? { ...st, bullets: st.bullets.map((bx, bj) => bj === j ? v : bx) } : st) }))} className="text-lg leading-relaxed flex-1" />
                    </li>
                  ))
                : (s.bullet_points ?? []).map((b, j) => (
                    <li key={j} className="text-slate-700 leading-relaxed text-lg">
                      <HighlightedText text={b} keyWords={keyWords} />
                    </li>
                  ))
              }
            </ul>
            {!isEditMode && (s as any).imageUrl && (
              <figure className="mt-4 rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
                <img
                  src={(s as any).imageUrl}
                  alt={stepHeading}
                  loading="lazy"
                  className="block w-full max-h-[520px] object-contain bg-slate-50"
                />
              </figure>
            )}
            {showButton && (
              <ReadGateButton className="mt-5" ms={STEP_GATE_MS} label={`I am done with ${stepHeading}`} next={next} onClick={() => setOpenGate({ key: stepKey, mcqs: stepMcqs!, heading: stepHeading })} />
            )}
          </div>
        );
      },
    });
  });

  // In edit mode all gates are bypassed; otherwise compute normally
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
      <article>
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
                  {!(sec.key.startsWith('step-') && sec.key !== 'step-0') && (
                    <>
                      <span className={`inline-block w-1.5 h-7 rounded-full ${c.bar}`} />
                      <h2 className={`text-[22px] md:text-[28px] font-extrabold ${c.label}`}>{sec.heading}</h2>
                    </>
                  )}
                  {!sec.key.startsWith('step-') && passed && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold uppercase tracking-wider">
                      <Check size={12} /> Read
                    </span>
                  )}
                </div>
                {sec.render({ isBlurred, next: sections[idx + 1]?.heading })}
                {!sec.key.startsWith('step-') && showButton && (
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

      {viewImage && createPortal(
        <div
          className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setViewImage(null)}
        >
          <div className="relative max-w-3xl max-h-[85vh]" onClick={e => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setViewImage(null)}
              aria-label="Close"
              className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-white text-slate-700 shadow-lg flex items-center justify-center hover:bg-slate-100"
            >
              <X size={18} />
            </button>
            <img
              src={viewImage}
              alt="Topic image"
              className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl object-contain bg-white"
            />
          </div>
        </div>,
        document.body
      )}
    </div>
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
            ? <><Check size={16} /> {aiGrade.feedback}</>
            : <><XCircle size={16} /> {aiGrade.feedback}</>}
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
        <p className="text-sm text-slate-500 -mt-2 mb-4 italic">Read each statement and tap True if it's correct, or False if it isn't.</p>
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

    // Build AI grading prompt for open-ended questions
    setGradingOE(true);
    setGradeError(null);
    try {
      const qLines = (data.open_ended ?? []).map((q, i) =>
        `Question ${i + 1}:\nQuestion: ${q.question}\nModel answer: ${q.answer ?? '(none provided — use your judgement)'}\nStudent answer: ${String(answers[`oe-${i}`] ?? '').trim() || '(blank)'}`
      ).join('\n\n---\n\n');

      const prompt = `You are a fair, encouraging teacher grading student open-ended answers for a school exercise.

GRADING RULES — follow these strictly:
1. Mark "correct": true if the student's answer covers at least 30% of the key idea in the model answer. Students may not be perfectly direct or use exact wording — that is fine. Credit any answer that shows genuine partial understanding of the concept, even if expressed loosely, informally, or indirectly.
2. Mark "correct": false only if the answer is completely off-topic, blank, or shows zero understanding of the concept.
3. Never penalise for spelling mistakes, informal language, or not matching the model answer word-for-word.
4. "feedback" must be one short, encouraging sentence. If correct, affirm what they got right. If incorrect, gently point to the key concept they missed without giving the answer away.
5. Also return a "score" field: a whole number from 0 to 100 reflecting how close the student was to the full model answer (0 = blank/wrong, 30–60 = partial, 80–100 = strong or full match). This is separate from the correct/incorrect flag.

QUESTIONS TO GRADE:
${qLines}

Return ONLY a valid JSON array — no markdown fences, no explanation. Schema per item:
{ "idx": <0-based int>, "correct": <boolean>, "score": <0-100 int>, "feedback": <string> }

Example: [{"idx":0,"correct":true,"score":75,"feedback":"Good — you identified the key role of the backbone."},{"idx":1,"correct":false,"score":10,"feedback":"Think about what makes vertebrates different from invertebrates."}]`;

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
      <QuestionBlocks
        data={data} answers={answers} setAns={setAns}
        locked={inReview} revealCorrect={inReview}
        aiGrades={aiGrades} gradingOE={gradingOE}
      />
      {gradeError && (
        <p className="mt-3 text-xs text-amber-600 font-medium">{gradeError}</p>
      )}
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

// ---------- Assessment Checklist ----------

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
                  <EditableText value={q.question} onChange={v => patch({ true_or_false: tf.map((x, j) => j === i ? { ...x, question: v } : x) })} />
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
                    <EditableText value={q.question} onChange={v => setQ({ question: v })} />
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
                        <EditableText value={q.options[k] ?? ''} onChange={v => setQ({ options: { ...q.options, [k]: v } })} />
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
                      <EditableText value={q.question} onChange={v => patchFib({ questions: fibQs.map((x, j) => j === i ? { ...x, question: v } : x) })} />
                    </div>
                    <button onClick={() => patchFib({ questions: fibQs.filter((_, j) => j !== i) })} className="text-slate-400 hover:text-rose-600 shrink-0 mt-6" title="Remove"><X size={16} /></button>
                  </div>
                  <div className="mt-2">
                    <EditFieldLabel>Answer</EditFieldLabel>
                    <EditableText value={q.answer} onChange={v => patchFib({ questions: fibQs.map((x, j) => j === i ? { ...x, answer: v } : x) })} />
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
          <EditableText value={it} onChange={v => onChange(items.map((x, j) => j === i ? v : x))} />
        </div>
        <button onClick={() => onChange(items.filter((_, j) => j !== i))} className="mt-2 text-slate-400 hover:text-rose-600 shrink-0" title="Remove"><X size={16} /></button>
      </div>
    ))}
    {items.length === 0 && <p className="text-sm text-slate-400 italic">No self-check items.</p>}
    <button onClick={() => onChange([...items, ''])} className="text-xs font-bold text-indigo-600 hover:text-indigo-700">+ Add item</button>
  </div>
);

// ---------- Main ConceptualCartridge ----------

export const LegacyCartridge: React.FC<CartridgeProps> = ({ content: originalContent, title, description, onClose, isEditMode = false, onContentChange }) => {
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

  // Unified content draft for edit mode. The parent persists edits by replacing
  // the whole content object, so every editor (read stage + exercise/assignment/
  // assessment) must mutate one shared draft — otherwise the last section edited
  // would clobber edits made in the others.
  const editing = isEditMode && !!onContentChange;
  const [draftContent, setDraftContent] = useState<any>(() => resourceForCartridge(toStrictLegacyResource(content)));
  const patchContent = (patch: any) => {
    setDraftContent((prev: any) => {
      const next = toStrictLegacyResource({ ...prev, ...patch });
      onContentChange?.(next);
      return resourceForCartridge(next);
    });
  };
  const src: any = editing ? draftContent : content;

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

  const node = (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-slate-50 flex flex-col"
    >
      {/* Top bar — exact match to student app Navbar */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="flex items-center h-14 px-4">
          {/* Back button */}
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

          {/* Student placeholder */}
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
              <ReadView
                title={resolvedTitle}
                content={src}
                keyWords={keyWords}
                gates={saved.readGates ?? {}}
                onOpenIntro={() => setIntroStage('read')}
                onGatePass={(key) => setSaved(s => ({ ...s, readGates: { ...(s.readGates ?? {}), [key]: true } }))}
                onDone={() => {
                  setSaved(s => ({ ...s, readDone: true }));
                  goStage('keywords');
                }}
                isEditMode={isEditMode}
                onDraftChange={draft => {
                  if (!onContentChange) return;
                  const steps: Step[] = src.step_by_step_understanding ?? [];
                  patchContent({
                    overview: { ...src.overview, text: draft.overviewText },
                    objectives: { ...src.objectives, text: draft.objectivesText },
                    introduction: { ...src.introduction, text: draft.introText },
                    step_by_step_understanding: steps.map((s, i) => ({
                      ...s,
                      topic_heading: draft.steps[i]?.heading ?? s.topic_heading,
                      bullet_points: draft.steps[i]?.bullets ?? s.bullet_points,
                      imageUrl: draft.steps[i]?.imageUrl ?? (s as any).imageUrl,
                    })),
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
                <h1 className="text-[31px] md:text-[55px] font-black text-slate-900 leading-tight tracking-tight">{renderQuestionText(resolvedTitle)}</h1>
                <p className="mt-2 text-slate-500 text-base md:text-lg">Practice — retry as many times as you like.</p>
                <div className="mt-3 h-1 w-16 rounded-full bg-slate-300" />
                <div className="mt-8">
                  {saved.exerciseScore && saved.exerciseSubmittedAt && (
                    <ScoreBanner score={saved.exerciseScore} submittedAt={saved.exerciseSubmittedAt} color="violet" label="Submitted" />
                  )}
                  {editing ? (
                    <ExerciseEditor data={exercise ?? {}} onChange={next => patchContent({ exercise: next })} />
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
                <h1 className="text-[31px] md:text-[55px] font-black text-slate-900 leading-tight tracking-tight">{renderQuestionText(resolvedTitle)}</h1>
                <p className="mt-2 text-slate-500 text-base md:text-lg">One submission. Make it count.</p>
                <div className="mt-3 h-1 w-16 rounded-full bg-slate-300" />
                <div className="mt-8">
                  {editing ? (
                    <ExerciseEditor data={assignment ?? {}} onChange={next => patchContent({ assignment: next })} />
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
                <h1 className="text-[31px] md:text-[55px] font-black text-slate-900 leading-tight tracking-tight">{renderQuestionText(resolvedTitle)}</h1>
                <p className="mt-2 text-slate-500 text-base md:text-lg">{"Reflect on what you've learned."}</p>
                <div className="mt-3 h-1 w-16 rounded-full bg-slate-300" />
                <div className="mt-8">
                  {editing ? (
                    <AssessmentEditor items={assessment} onChange={next => patchContent({ assessment: next })} />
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

  return createPortal(node, document.body);
};
