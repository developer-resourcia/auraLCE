import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate, useOutletContext } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import { Question } from '../types';
import { RouterContextType } from '../types/routerContext';
import { supabase } from '../../utils/supabase/client';
import { QUESTION_BLOOM_TYPES, normalizeQuestionBloomType, toDraftQuestion, toStrictQuestions, questionId, type QuestionBloomType } from '../../utils/questionSchema';
import { parseQuestionsJson } from '../utils/questionImport';
import { SkeletonQuestionCard } from './Skeleton';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { WALKTHROUGHS } from '../data/walkthroughs';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import { ResourceAiModal, type Persona, type ChapterInfo } from './ResourceDetail';
import { QuestionPreview } from './QuestionPreview';
import { QuestionImageField } from './QuestionComponents';
import {
  Plus,
  Trash2,
  Save,
  Check,
  BadgeCheck,
  X,
  Target,
  Sparkles,
  Pencil,
  Image as ImageIcon,
  ClipboardList,
  LayoutGrid,
  FileJson,
  HelpCircle as HelpCircleIcon,
  CalendarClock,
  CalendarX,
  Loader2,
  Play,
  Link,
} from 'lucide-react';

type DraftQuestion = {
  id?: string;
  type?: QuestionBloomType;
  question: string;
  imageUrl?: string;
  options: string[];
  correctAnswer: number;
  explanation?: string;
};

interface QuizRow {
  id: string;
  subject_id: string;
  title: string;
  description: string | null;
  start_at: string;
  deadline_at: string;
  questions: any[];
  status: string | null;
  duration: number | null;
  allowed_attempts: number | null;
  Subjects?: { name: string; grade: string | null } | null;
}

const blankQuestion = (): DraftQuestion => ({
  id: questionId(),
  question: '',
  options: ['', '', '', ''],
  correctAnswer: 0,
  explanation: '',
});

const inputSm =
  'w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 bg-white outline-none text-sm text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:ring-4 focus:ring-violet-100 transition-all';

const IconButton: React.FC<{
  onClick?: (e: React.MouseEvent) => void;
  label: string;
  variant?: 'ghost' | 'danger';
  children: React.ReactNode;
}> = ({ onClick, label, variant = 'ghost', children }) => {
  const styles =
    variant === 'danger'
      ? 'text-rose-500 hover:bg-rose-50 hover:text-rose-600'
      : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${styles}`}
    >
      {children}
    </button>
  );
};

const QuestionCard: React.FC<{
  question: DraftQuestion;
  index: number;
  onChange: (q: DraftQuestion) => void;
  onRemove: () => void;
}> = ({ question, index, onChange, onRemove }) => (
  <div className="bg-white rounded-2xl p-4 md:p-5 border-2 border-slate-100 hover:border-slate-200 transition-colors">
    <div className="flex items-start gap-3 mb-3">
      <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-violet-600 text-white font-bold text-sm flex items-center justify-center flex-shrink-0 shadow-sm">
        {index + 1}
      </div>
      <input
        value={question.question}
        onChange={e => onChange({ ...question, question: e.target.value })}
        placeholder="Type the question..."
        className={inputSm}
      />
      <IconButton onClick={onRemove} label="Remove question" variant="danger">
        <Trash2 size={16} />
      </IconButton>
    </div>

    <div className="space-y-2 pl-11">
      <select
        value={question.type ?? ''}
        onChange={e => onChange({ ...question, type: normalizeQuestionBloomType(e.target.value) })}
        className={inputSm}
      >
        <option value="">Select Bloom's Taxonomy level…</option>
        {QUESTION_BLOOM_TYPES.map(level => (
          <option key={level} value={level}>{level}</option>
        ))}
      </select>
      <QuestionImageField
        imageUrl={question.imageUrl}
        onChange={url => onChange({ ...question, imageUrl: url })}
      />

      {question.options.map((opt, i) => {
        const isCorrect = question.correctAnswer === i;
        return (
          <label
            key={i}
            className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2 cursor-pointer transition-all ${
              isCorrect
                ? 'border-emerald-300 bg-emerald-50/70'
                : 'border-slate-100 bg-slate-50/60 hover:border-slate-200 hover:bg-white'
            }`}
          >
            <input
              type="radio"
              name={`correct-quiz-${index}`}
              checked={isCorrect}
              onChange={() => onChange({ ...question, correctAnswer: i })}
              className="w-4 h-4 accent-emerald-600 flex-shrink-0"
            />
            <input
              value={opt}
              onChange={e => {
                const options = [...question.options];
                options[i] = e.target.value;
                onChange({ ...question, options });
              }}
              placeholder="Type an option"
              className="flex-1 bg-transparent outline-none text-sm text-slate-800 placeholder:text-slate-400"
            />
            {isCorrect && (
              <BadgeCheck size={18} strokeWidth={2.5} className="ml-auto flex-shrink-0 text-emerald-600" />
            )}
          </label>
        );
      })}

      <textarea
        value={question.explanation ?? ''}
        onChange={e => onChange({ ...question, explanation: e.target.value })}
        placeholder="Explanation (optional, shown after answering)"
        rows={2}
        className={inputSm + ' resize-none mt-2'}
      />
    </div>
  </div>
);

const fmtDateTime = (iso: string) => {
  try {
    return new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
};

export const QuizAuthorPage: React.FC = () => {
  const { classId, subjectId, quizId } = useParams<{classId: string; subjectId: string; quizId: string }>();
  const navigate = useNavigate();
  const { setTitlebarSlot } = useOutletContext<RouterContextType>();

  const [quiz, setQuiz] = useState<QuizRow | null>(null);
  const [failed, setFailed] = useState(false);
  const [questions, setQuestions] = useState<DraftQuestion[]>([]);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [chromeOpen, setChromeOpen] = useState(false);
  const [aiPersonaOpen, setAiPersonaOpen] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  useWalkthrough(WALKTHROUGHS.quizAuthor);
  // Track transient toast-reset timers so they can be cancelled on unmount
  // (prevents setState-after-unmount if the user navigates away mid-timeout).
  const toastTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => { toastTimers.current.forEach(clearTimeout); }, []);
  const [navOpen, setNavOpen] = useState(false);
  const [durationMins, setDurationMins] = useState<number>(30);
  const [allowedAttempts, setAllowedAttempts] = useState<number>(1);

  // Fetch quiz from Supabase on mount
  const loadQuiz = useCallback(async (isCancelled?: () => boolean) => {
    if (!quizId) return;
    setFailed(false);
    const { data, error } = await supabase
      .from('Aura_Quizzes')
      .select('*, Subjects:Aura_Subjects(name, grade)')
      .eq('id', quizId)
      .single();
    // Bail if quizId changed / component unmounted before this resolved,
    // so a stale response can't clobber a newer quiz's data.
    if (isCancelled?.()) return;
    if (error || !data) {
      setFailed(true);
      return;
    }
    setQuiz(data as QuizRow);
    setDurationMins(typeof data.duration === 'number' && data.duration > 0 ? data.duration : 30);
    setAllowedAttempts(typeof data.allowed_attempts === 'number' && data.allowed_attempts > 0 ? data.allowed_attempts : 1);
    const qs: any[] = Array.isArray(data.questions) ? data.questions : [];
    setQuestions(qs.map(toDraftQuestion));
  }, [quizId]);

  useEffect(() => {
    let cancelled = false;
    loadQuiz(() => cancelled);
    return () => { cancelled = true; };
  }, [loadQuiz]);

  const isLoading = !quiz && !failed;
  const slow = useSlowLoad(isLoading);

  const goToImport = () =>
    navigate(
      classId
        ? `/classes/${classId}/subjects/${subjectId}/quizzes/${quizId}/import`
        : `/subjects/${subjectId}/quizzes/${quizId}/import`,
    );

  useEffect(() => {
    if (!setTitlebarSlot) return;
    setTitlebarSlot(
      <button
        data-chrome-toggle
        onClick={() => setChromeOpen(v => !v)}
        aria-label="Quiz details"
        className={`relative w-10 h-10 flex items-center justify-center rounded-full transition-colors ${
          chromeOpen
            ? 'bg-violet-600 text-white shadow-md shadow-violet-200'
            : 'text-slate-500 hover:text-violet-600 hover:bg-violet-50'
        }`}
      >
        <HelpCircleIcon size={20} strokeWidth={2.25} />
      </button>,
    );
    return () => setTitlebarSlot(null);
  }, [setTitlebarSlot, chromeOpen]);

  useEffect(() => {
    if (!chromeOpen) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      if (t.closest('[data-chrome-toggle]') || t.closest('[data-chrome-panel]')) return;
      setChromeOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [chromeOpen]);

  const handleSave = async () => {
    if (!quizId || saving) return;
    setSaving(true);
    const payload = toStrictQuestions(questions.map((q) => ({
      id: q.id,
      ...(q.type ? { type: q.type } : {}),
      question: q.question,
      imageUrl: q.imageUrl || undefined,
      options: q.options,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation || undefined,
    })));
    setQuestions(payload);
    const { error } = await supabase
      .from('Aura_Quizzes')
      .update({ questions: payload, duration: durationMins, allowed_attempts: allowedAttempts })
      .eq('id', quizId);
    setSaving(false);
    if (!error) {
      setSaved(true);
      toastTimers.current.push(setTimeout(() => setSaved(false), 2000));
    }
  };

  const addQuestion = () => setQuestions(prev => [...prev, blankQuestion()]);

  const goToQuestion = (qi: number) => {
    const list = document.querySelector<HTMLElement>('[data-quiz-questions]');
    const target = list?.children?.[qi] as HTMLElement | undefined;
    if (target) {
      const y = target.getBoundingClientRect().top + window.scrollY - 96;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
    setNavOpen(false);
  };

  const total = questions.length;
  const ready = questions.filter(q => q.question.trim() !== '' && q.options.filter(o => o.trim()).length >= 2).length;
  const incomplete = total - ready;
  const withImages = questions.filter(q => (q.imageUrl ?? '').trim()).length;
  const withExplanations = questions.filter(q => (q.explanation ?? '').trim()).length;

  const quizChapterInfo = useMemo<ChapterInfo | null>(() => {
    if (!quiz) return null;
    return {
      title: quiz.title,
      description: quiz.description ?? '',
      objectives: [],
      prerequisites: [],
      unitTitle: '',
      subjectName: quiz.Subjects?.name ?? '',
      grade: quiz.Subjects?.grade ?? null,
      extraContent: null,
    };
  }, [quiz]);

  const stats = [
    { label: 'Questions', value: String(total), icon: <Target size={13} strokeWidth={2.5} />, tone: 'text-violet-600 bg-violet-50' },
    { label: 'Ready', value: String(ready), icon: <Check size={13} strokeWidth={2.5} />, tone: 'text-emerald-600 bg-emerald-50' },
    { label: 'Images', value: String(withImages), icon: <ImageIcon size={13} strokeWidth={2.5} />, tone: 'text-amber-600 bg-amber-50' },
    { label: 'Explained', value: String(withExplanations), icon: <Sparkles size={13} strokeWidth={2.5} />, tone: 'text-indigo-600 bg-indigo-50' },
  ];

  if (failed || (isLoading && slow)) {
    return <SlowLoadFallback onRetry={loadQuiz} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50/80 via-white to-white">
      <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 md:py-8 pb-32 md:pb-24">

        {/* Quiz Details Panel (toggleable via navbar ?) */}
        <AnimatePresence initial={false}>
          {chromeOpen && quiz && (
            <motion.div
              key="chrome"
              data-chrome-panel
              initial={{ opacity: 0, height: 0, marginBottom: 0 }}
              animate={{ opacity: 1, height: 'auto', marginBottom: 24 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              transition={{ duration: 0.25 }}
              className="overflow-hidden"
            >
              <div className="relative bg-white rounded-[2rem] border border-slate-200/70 shadow-lg shadow-slate-200/30 overflow-hidden">
                <div className="p-6 md:p-8">
                  <div className="flex items-start gap-5">
                    <div className="relative w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-gradient-to-br from-violet-600 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-violet-200 flex-shrink-0">
                      <ClipboardList size={28} strokeWidth={2.25} />
                      <span className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-gradient-to-br from-amber-500 to-amber-600 text-white flex items-center justify-center border-[3px] border-white shadow-sm">
                        <Pencil size={10} strokeWidth={3} />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-100 text-violet-600 text-[10px] font-bold uppercase tracking-wider">
                          Quiz
                        </span>
                      </div>
                      <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
                        {quiz.title}
                      </h1>
                      {quiz.description && (
                        <p className="text-sm text-slate-600 mt-2 leading-relaxed">{quiz.description}</p>
                      )}
                    </div>
                  </div>

                  <div className="mt-6 pt-6 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-violet-600 text-white flex items-center justify-center shadow-sm">
                        <CalendarClock size={16} strokeWidth={2.5} />
                      </span>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-violet-600">Starts</p>
                        <p className="text-sm font-semibold text-slate-800">{fmtDateTime(quiz.start_at)}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 text-white flex items-center justify-center shadow-sm">
                        <CalendarX size={16} strokeWidth={2.5} />
                      </span>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-rose-700">Deadline</p>
                        <p className="text-sm font-semibold text-slate-800">{fmtDateTime(quiz.deadline_at)}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Sticky toolbar */}
        <div className="sticky top-3 z-30 mb-6" data-tour="author-toolbar">
          <div className="bg-white/85 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-200/40 p-2 flex items-center gap-2 flex-wrap">
            <div className="hidden sm:flex items-center gap-1 flex-1 min-w-0 overflow-x-auto">
              {stats.map(s => (
                <div
                  key={s.label}
                  className="flex items-center gap-2 px-3 h-10 rounded-xl bg-slate-50/80 border border-slate-100 flex-shrink-0 relative overflow-hidden"
                >
                  {!quiz && (
                    <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/80 to-transparent pointer-events-none" />
                  )}
                  <span className={`w-6 h-6 rounded-lg flex items-center justify-center ${!quiz ? 'bg-slate-200/70' : s.tone}`}>{quiz && s.icon}</span>
                  <span className={`text-sm font-black ${!quiz ? 'bg-slate-200/70 rounded-full h-3 w-4 inline-block' : 'text-slate-900'}`}>{quiz && s.value}</span>
                  <span className={`text-[10px] uppercase font-bold tracking-wider ${!quiz ? 'bg-slate-200/70 rounded-full h-2.5 w-14' : 'text-slate-400'}`}>{quiz && s.label}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-1.5 px-2 h-10 rounded-xl bg-slate-50/80 border border-slate-100 flex-shrink-0 ml-auto sm:ml-0" title="Time limit (minutes)">
              <input
                type="number"
                min={1}
                max={300}
                value={durationMins}
                onChange={e => setDurationMins(Math.max(1, Math.min(300, parseInt(e.target.value) || 30)))}
                disabled={!quiz}
                className="w-16 px-1.5 py-1 rounded-lg border border-slate-200 bg-white text-sm font-black text-slate-900 text-center outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 disabled:opacity-50"
              />
            </div>

            <div className="flex items-center gap-1.5 px-2 h-10 rounded-xl bg-slate-50/80 border border-slate-100 flex-shrink-0" title="Allowed attempts">
              <input
                type="number"
                min={1}
                max={20}
                value={allowedAttempts}
                onChange={e => setAllowedAttempts(Math.max(1, Math.min(20, parseInt(e.target.value) || 1)))}
                disabled={!quiz}
                className="w-14 px-1.5 py-1 rounded-lg border border-slate-200 bg-white text-sm font-black text-slate-900 text-center outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 disabled:opacity-50"
              />
            </div>

            <motion.button
              data-tour="author-save"
              whileTap={{ scale: 0.95 }}
              onClick={handleSave}
              disabled={saving}
              aria-label={saved ? 'Saved' : 'Save Quiz'}
              title={saved ? 'Saved' : 'Save Quiz'}
              className={`flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md transition-all flex-shrink-0 disabled:opacity-60 ${
                saved
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-200'
                  : 'bg-gradient-to-br from-slate-800 to-slate-950 shadow-slate-300 hover:shadow-lg'
              }`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {saving ? (
                  <motion.span key="spin" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                    <Loader2 size={17} className="animate-spin" />
                  </motion.span>
                ) : saved ? (
                  <motion.span key="check" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                    <Check size={17} strokeWidth={3} />
                  </motion.span>
                ) : (
                  <motion.span key="save" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                    <Save size={17} strokeWidth={2.5} />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>

            {/* Play preview */}
            <motion.button
              whileTap={{ scale: 0.95 }}
              disabled={questions.length === 0}
              title={questions.length > 0 ? 'Preview student view' : 'Add questions first to preview'}
              onClick={() => { if (questions.length > 0) setPreviewOpen(true); }}
              className={`flex items-center justify-center w-10 h-10 rounded-xl transition-all flex-shrink-0 ${
                questions.length > 0
                  ? 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-md shadow-indigo-200 hover:shadow-lg'
                  : 'bg-slate-100 text-slate-300 border border-slate-200 cursor-not-allowed'
              }`}
            >
              <Play size={16} strokeWidth={2.5} />
            </motion.button>

            {/* Share link */}
            <motion.button
              whileTap={{ scale: 0.95 }}
              disabled={questions.length === 0}
              title={questions.length > 0 ? 'Copy shareable preview link' : 'Add questions first to share'}
              onClick={async () => {
                if (questions.length === 0) return;
                const url = `https://auraoce.figma.site/preview/quizzes/${quizId}`;
                try { await navigator.clipboard.writeText(url); } catch { window.open(url, '_blank'); return; }
                setShareCopied(true);
                toastTimers.current.push(setTimeout(() => setShareCopied(false), 2500));
              }}
              className={`relative flex items-center justify-center w-10 h-10 rounded-xl transition-all flex-shrink-0 ${
                questions.length > 0
                  ? 'bg-white text-slate-600 border border-slate-200 hover:border-indigo-300 hover:text-indigo-600 shadow-sm'
                  : 'bg-slate-100 text-slate-300 border border-slate-200 cursor-not-allowed'
              }`}
            >
              <AnimatePresence mode="wait">
                {shareCopied ? (
                  <motion.span key="check" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                    <Check size={16} className="text-emerald-500" strokeWidth={2.5} />
                  </motion.span>
                ) : (
                  <motion.span key="link" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                    <Link size={16} strokeWidth={2.5} />
                  </motion.span>
                )}
              </AnimatePresence>
              <AnimatePresence>
                {shareCopied && (
                  <motion.span
                    initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}
                    className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold shadow-lg pointer-events-none"
                  >
                    Link copied!
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>

            <motion.button
              data-tour="author-import"
              whileTap={{ scale: 0.95 }}
              onClick={goToImport}
              aria-label="Import Questions from JSON"
              title="Import Questions from JSON"
              className="flex items-center justify-center w-10 h-10 rounded-xl text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-all flex-shrink-0"
            >
              <FileJson size={17} strokeWidth={2.5} />
            </motion.button>

            <motion.button
              data-tour="author-ai"
              whileTap={{ scale: 0.95 }}
              onClick={() => { setAiError(null); setAiPersonaOpen(true); }}
              disabled={!quiz}
              aria-label="Generate with AI"
              title="Generate with AI"
              className="flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md shadow-indigo-200 bg-gradient-to-br from-indigo-500 to-violet-600 hover:shadow-lg transition-all flex-shrink-0 disabled:opacity-50"
            >
              <Sparkles size={17} strokeWidth={2.5} />
            </motion.button>

            <motion.button
              data-tour="author-add"
              whileTap={{ scale: 0.95 }}
              onClick={addQuestion}
              aria-label="Add Question"
              title="Add Question"
              className="flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md shadow-violet-200 bg-gradient-to-br from-violet-600 to-violet-600 hover:shadow-lg transition-all flex-shrink-0"
            >
              <Plus size={17} strokeWidth={3} />
            </motion.button>
          </div>

          {/* Mobile stats toolbar (second row) */}
          <div className="sm:hidden mt-2 bg-white/85 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-200/40 p-2 flex items-center gap-1 overflow-x-auto">
            {stats.map(s => (
              <div key={s.label} className="flex items-center gap-2 px-3 h-10 rounded-xl bg-slate-50/80 border border-slate-100 flex-1 min-w-0 justify-center relative overflow-hidden">
                {!quiz && (
                  <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/80 to-transparent pointer-events-none" />
                )}
                <span className={`w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 ${!quiz ? 'bg-slate-200/70' : s.tone}`}>{quiz && s.icon}</span>
                <span className={`text-sm font-black ${!quiz ? 'bg-slate-200/70 rounded-full h-3 w-4 inline-block' : 'text-slate-900'}`}>{quiz && s.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Questions list */}
        <div className="space-y-3" data-quiz-questions data-tour="author-content">
          {!quiz && Array.from({ length: 3 }).map((_, i) => <SkeletonQuestionCard key={`sk-${i}`} />)}
          {quiz && questions.map((q, qi) => (
            <QuestionCard
              key={q.id ?? qi}
              index={qi}
              question={q}
              onChange={updated => {
                const next = [...questions];
                next[qi] = updated;
                setQuestions(next);
              }}
              onRemove={() => setQuestions(prev => prev.filter((_, idx) => idx !== qi))}
            />
          ))}
          {quiz && questions.length === 0 && (
            <div className="relative text-center py-20 rounded-[2rem] border-2 border-dashed border-slate-200 bg-gradient-to-b from-white to-slate-50 overflow-hidden">
              <div className="absolute inset-0 opacity-50 [background-image:radial-gradient(circle_at_center,theme(colors.slate.200)_0.5px,transparent_1px)] [background-size:20px_20px] pointer-events-none" />
              <div className="relative">
                <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-violet-600 to-violet-600 text-white flex items-center justify-center mx-auto mb-4 shadow-xl shadow-violet-200">
                  <ClipboardList size={32} strokeWidth={2} />
                </div>
                <p className="font-extrabold text-slate-800 text-lg">Build the quiz</p>
                <p className="text-sm text-slate-500 mt-1.5 mb-5 max-w-xs mx-auto">
                  Add multiple-choice questions, or paste a JSON array to bulk import.
                </p>
                <div className="inline-flex items-center gap-2">
                  <button
                    onClick={addQuestion}
                    className="inline-flex items-center gap-2 h-11 px-6 rounded-2xl bg-gradient-to-br from-violet-600 to-violet-600 text-white text-sm font-bold shadow-lg shadow-violet-200 hover:shadow-xl active:scale-95 transition-all"
                  >
                    <Plus size={15} strokeWidth={3} /> Add First Question
                  </button>
                  <button
                    onClick={goToImport}
                    className="inline-flex items-center gap-2 h-11 px-5 rounded-2xl bg-white border-2 border-slate-200 text-slate-700 text-sm font-bold hover:bg-slate-50 transition-all"
                  >
                    <FileJson size={15} strokeWidth={2.5} /> Import JSON
                  </button>
                  <button
                    onClick={() => { setAiError(null); setAiPersonaOpen(true); }}
                    className="inline-flex items-center gap-2 h-11 px-5 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white text-sm font-bold shadow-lg shadow-indigo-200 hover:shadow-xl active:scale-95 transition-all"
                  >
                    <Sparkles size={15} strokeWidth={2.5} /> Generate with AI
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {incomplete > 0 && questions.length > 0 && (
          <p className="mt-6 text-center text-xs font-bold text-amber-600">
            {incomplete} question{incomplete === 1 ? '' : 's'} incomplete — fill in text and at least 2 options before saving.
          </p>
        )}
      </div>

      {/* Question navigation FAB */}
      {questions.length > 0 && (
        <motion.button
          type="button"
          data-tour="author-nav-fab"
          onClick={() => setNavOpen(true)}
          aria-label="Jump to question"
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          transition={{ type: 'spring', stiffness: 300, damping: 22 }}
          className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-gradient-to-br from-violet-600 to-violet-600 text-white shadow-2xl shadow-violet-400/40 flex items-center justify-center hover:shadow-violet-400/60 transition-shadow"
        >
          <LayoutGrid size={22} strokeWidth={2.5} />
          <span className="absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1.5 rounded-full bg-white text-violet-600 text-[11px] font-black flex items-center justify-center shadow-md ring-2 ring-white">
            {questions.length}
          </span>
        </motion.button>
      )}

      {/* AI Persona modal */}
      <ResourceAiModal
        open={aiPersonaOpen}
        onClose={() => setAiPersonaOpen(false)}
        generating={aiGenerating}
        chapterInfo={quizChapterInfo}
        onGenerate={async (persona, nationality, totalQuestions) => {
          setAiPersonaOpen(false);
          setAiError(null);
          setAiGenerating(true);
          try {
            const subVars = (text: string) => text
              .replace(/\{\{chapter_title\}\}/g,       quizChapterInfo?.title ?? '')
              .replace(/\{\{chapter_description\}\}/g, quizChapterInfo?.description ?? '')
              .replace(/\{\{subject_name\}\}/g,        quizChapterInfo?.subjectName ?? '')
              .replace(/\{\{grade\}\}/g,               String(quizChapterInfo?.grade ?? ''))
              .replace(/\{\{nationality\}\}/g,         nationality)
              .replace(/\{\{total_questions\}\}/g,     String(totalQuestions));
            const rawPayload = persona.instruction_payload;
            let parsedPayload: any = { instruction: {} };
            try { parsedPayload = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload; } catch {}
            const inst = parsedPayload?.instruction ?? {};
            const fts = (v: unknown) => Array.isArray(v) ? (v as string[]).filter(Boolean).join('\n\n') : (typeof v === 'string' ? v : '');
            const promptParts: string[] = [];
            if (fts(inst.persona).trim())          promptParts.push(`PERSONA:\n${subVars(fts(inst.persona))}`);
            if (fts(inst.objective).trim())        promptParts.push(`OBJECTIVE:\n${subVars(fts(inst.objective))}`);
            if (fts(inst.constraints).trim())      promptParts.push(`CONSTRAINTS:\n${subVars(fts(inst.constraints))}`);
            for (const cb of inst.custom ?? []) {
              if (cb.content?.trim()) promptParts.push(`${cb.header.toUpperCase()}:\n${subVars(cb.content)}`);
            }
            const finalValidationPart = fts(inst.final_validation).trim()
              ? `FINAL VALIDATION:\n${subVars(fts(inst.final_validation))}`
              : '';
            const prompt = [
              promptParts.join('\n\n'),
              finalValidationPart,
              `ANSWER STRUCTURE PAYLOAD (output must match this schema exactly):\n${JSON.stringify(persona.answer_structure, null, 2)}`,
            ].filter(Boolean).join('\n\n');
            const { data, error } = await supabase.functions.invoke('gemini-chat', { body: { prompt } });
            if (error) throw new Error(error.message);
            const raw: string = data?.response ?? data?.text ?? '';
            if (!raw) throw new Error('AI returned an empty response.');
            const imported = parseQuestionsJson(raw);
            setQuestions(prev => [...prev, ...imported]);
          } catch (err: any) {
            setAiError(err?.message ?? 'Generation failed. Please try again.');
          } finally {
            setAiGenerating(false);
          }
        }}
      />

      {/* AI generating overlay */}
      <AnimatePresence>
        {aiGenerating && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 12 }}
              className="bg-white rounded-3xl shadow-2xl px-8 py-7 flex flex-col items-center gap-4 max-w-xs w-full mx-4"
            >
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-violet-200">
                <Sparkles size={26} className="text-white" strokeWidth={2} />
              </div>
              <div className="text-center">
                <p className="font-extrabold text-slate-900 text-base">Generating questions…</p>
                <p className="text-sm text-slate-500 mt-1">AI is crafting quiz questions using the selected persona.</p>
              </div>
              <div className="flex items-center gap-1.5">
                {[0, 1, 2].map(i => (
                  <motion.span key={i} className="w-2 h-2 rounded-full bg-violet-500"
                    animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.1, 0.8] }}
                    transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
                  />
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI error notice */}
      <AnimatePresence>
        {aiError && !aiGenerating && (
          <motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-white border border-rose-200 shadow-xl rounded-2xl px-5 py-3 max-w-sm w-full mx-4"
          >
            <span className="w-8 h-8 rounded-xl bg-rose-50 flex items-center justify-center flex-shrink-0">
              <X size={16} className="text-rose-500" />
            </span>
            <p className="text-sm font-semibold text-rose-700 flex-1">{aiError}</p>
            <button onClick={() => setAiError(null)} className="text-slate-400 hover:text-slate-600 p-1">
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {navOpen && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setNavOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0, y: 20 }}
              transition={{ type: 'spring', stiffness: 280, damping: 26 }}
              onClick={e => e.stopPropagation()}
              className="bg-white w-full max-w-2xl max-h-[85vh] rounded-[2rem] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between gap-3 p-5 md:p-6 border-b border-slate-100 flex-shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-600 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-violet-200">
                    <ClipboardList size={20} strokeWidth={2.5} />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-violet-600">Jump to</p>
                    <h2 className="text-lg font-extrabold text-slate-900">Question</h2>
                  </div>
                </div>
                <button
                  onClick={() => setNavOpen(false)}
                  className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 transition-colors"
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="p-5 md:p-6 overflow-y-auto">
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {questions.map((q, i) => {
                    const ok = q.question.trim() && q.options.filter(o => o.trim()).length >= 2;
                    return (
                      <button
                        key={q.id ?? i}
                        onClick={() => goToQuestion(i)}
                        className={`aspect-square rounded-2xl border-2 text-sm font-black transition-all flex items-center justify-center ${
                          ok
                            ? 'border-slate-100 bg-white hover:border-violet-300 hover:bg-violet-50/40 text-slate-700'
                            : 'border-amber-200 bg-amber-50/40 text-amber-700'
                        }`}
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Student-view preview overlay — renders the in-memory authored questions */}
      <AnimatePresence>
        {previewOpen && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] bg-slate-50 overflow-y-auto"
          >
            <QuestionPreview
              onExit={() => setPreviewOpen(false)}
              chapterTitle={quiz?.title ?? ''}
              unitTitle=""
              subjectName={quiz?.Subjects?.name ?? ''}
              chapterId={quizId}
              timeLimitMins={durationMins}
              questions={questions
                .filter(q => q.question.trim() && q.options.filter(o => o.trim()).length >= 2)
                .map((q, i) => ({
                  id: q.id ?? `${quizId}-q-${i + 1}`,
                  question: q.question.trim(),
                  imageUrl: q.imageUrl?.trim() || undefined,
                  options: q.options.map(o => o.trim()),
                  correctAnswer: q.correctAnswer,
                  explanation: q.explanation?.trim() || undefined,
                }))}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
