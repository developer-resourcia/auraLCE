import React, { useEffect, useState, useCallback, useRef } from 'react';
import { QUESTION_BLOOM_TYPES, normalizeQuestionBloomType, toDraftQuestion, toStrictQuestions, type QuestionBloomType } from '../../utils/questionSchema';
import { withPermanentIds } from '../../utils/editorIds';
import { useParams, useOutletContext, useNavigate, useLocation } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { RouterContextType } from '../types/routerContext';
import { supabase } from '../../utils/supabase/client';
import { SkeletonQuestionCard } from './Skeleton';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { WALKTHROUGHS } from '../data/walkthroughs';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import { renderQuestionText } from '../utils/questionText';
import { ResourceAiModal, type Persona, type ChapterInfo as AiChapterInfo } from './ResourceDetail';
import {
  Plus,
  Trash2,
  Save,
  Check,
  BadgeCheck,
  FileJson,
  HelpCircle as HelpCircleIcon,
  X,
  Target,
  Sparkles,
  Pencil,
  Image as ImageIcon,
  ClipboardList,
  LayoutGrid,
  Loader2,
  Clock,
  ChevronsUpDown,
  ChevronsDownUp,
  GripVertical,
  FileDown,
  FileUp,
  AlertCircle,
  Play,
  Link,
} from 'lucide-react';
import {
  applyNavigationQuestionImport,
  parseQuestionsJson,
  questionBankPath,
  readNavigationQuestionImport,
  triggerJsonDownload,
  type NavigationQuestionImport,
} from '../utils/questionImport';
import { QuestionPreview } from './QuestionPreview';
import { QuestionImageField } from './QuestionComponents';

// ---------- Types ----------
type DraftQuestion = {
  id: string;
  type?: QuestionBloomType;
  question: string;
  imageUrl: string | null;
  options: string[];
  correctAnswer: number;
  explanation: string;
};

type ChapterInfo = AiChapterInfo & {
  objectives: string[];
  prerequisites: string[];
  unitTitle: string;
};

const blankQuestion = (): DraftQuestion => ({
  id: crypto.randomUUID(),
  question: '',
  imageUrl: '',
  options: ['', '', '', ''],
  correctAnswer: 0,
  explanation: '',
});

// ---------- Styles ----------
const inputBase =
  'w-full px-4 py-3 rounded-xl border-2 border-slate-100 bg-white outline-none text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 transition-all';

const inputSm =
  'w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 bg-white outline-none text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 transition-all';

const Field: React.FC<{ label: string; children: React.ReactNode; hint?: string }> = ({ label, children, hint }) => (
  <label className="block">
    <div className="flex items-baseline justify-between mb-2">
      <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">{label}</span>
      {hint && <span className="text-[11px] text-slate-400">{hint}</span>}
    </div>
    {children}
  </label>
);

const IconButton: React.FC<{
  onClick?: (e: React.MouseEvent) => void;
  label: string;
  variant?: 'ghost' | 'danger';
  children: React.ReactNode;
}> = ({ onClick, label, variant = 'ghost', children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    title={label}
    className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${
      variant === 'danger'
        ? 'text-rose-500 hover:bg-rose-50 hover:text-rose-600'
        : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
    }`}
  >
    {children}
  </button>
);

// ---------- Question Card ----------
const QuestionCard: React.FC<{
  question: DraftQuestion;
  index: number;
  total: number;
  collapsed: boolean;
  onChange: (q: DraftQuestion) => void;
  onRemove: () => void;
  onRemoveAll: () => void;
  onRemoveSome: (indices: number[]) => void;
  onToggleCollapse: () => void;
  onCollapseAll: () => void;
  onExpandAll: () => void;
}> = ({ question, index, total, collapsed, onChange, onRemove, onRemoveAll, onRemoveSome, onToggleCollapse, onCollapseAll, onExpandAll }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: question.id });
  const dragStyle = { transform: CSS.Transform.toString(transform), transition };

  const [menuOpen, setMenuOpen] = React.useState(false);
  const [expandMenuOpen, setExpandMenuOpen] = React.useState(false);
  const [someOpen, setSomeOpen] = React.useState(false);
  const [someInput, setSomeInput] = React.useState('');
  const menuRef = React.useRef<HTMLDivElement>(null);
  const expandMenuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!expandMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (!expandMenuRef.current?.contains(e.target as Node)) setExpandMenuOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [expandMenuOpen]);

  React.useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [menuOpen]);

  const handleDeleteSome = () => {
    const raw = someInput.split(/[\s,]+/).map(s => parseInt(s.trim())).filter(n => !isNaN(n) && n >= 1 && n <= total);
    const indices = [...new Set(raw)].map(n => n - 1);
    if (indices.length === 0) return;
    onRemoveSome(indices);
    setSomeOpen(false);
    setSomeInput('');
  };

  return (
  <div ref={setNodeRef} style={dragStyle}
    className={`bg-white rounded-2xl p-4 md:p-5 border-2 transition-colors ${isDragging ? 'border-indigo-300 shadow-xl shadow-indigo-100 opacity-80 z-50 relative' : 'border-slate-100 hover:border-slate-200'}`}>
    <div className={collapsed ? '' : 'mb-4'}>

      {/* ── Top action bar ── */}
      <div className="flex items-center gap-2 mb-3">
        <button type="button" {...attributes} {...listeners}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-300 hover:text-slate-500 hover:bg-slate-100 transition-colors flex-shrink-0 cursor-grab active:cursor-grabbing"
          aria-label="Drag to reorder">
          <GripVertical size={15} strokeWidth={2} />
        </button>
        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white font-bold text-xs flex items-center justify-center flex-shrink-0 shadow-sm">
          {index + 1}
        </div>
        {question.type && (
          <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold uppercase tracking-wider border border-indigo-100 flex-shrink-0">
            {question.type}
          </span>
        )}
        <p className="flex-1 min-w-0 text-sm font-semibold text-slate-500 truncate">
          {question.question.trim() ? renderQuestionText(question.question) : <span className="italic font-normal text-slate-400">Untitled question</span>}
        </p>

        {/* Expand / Collapse dropdown */}
        <div className="relative flex-shrink-0" ref={expandMenuRef}>
          <button type="button" onClick={() => setExpandMenuOpen(v => !v)} aria-label="Expand options"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors">
            {collapsed ? <ChevronsUpDown size={14} /> : <ChevronsDownUp size={14} />}
          </button>
          <AnimatePresence>
            {expandMenuOpen && (
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: -4 }} transition={{ duration: 0.12 }}
                className="absolute right-0 top-8 z-50 w-44 bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden"
              >
                <button type="button" onClick={() => { onToggleCollapse(); setExpandMenuOpen(false); }}
                  className="w-full flex items-center gap-2.5 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors">
                  {collapsed ? <ChevronsUpDown size={14} strokeWidth={2.5} /> : <ChevronsDownUp size={14} strokeWidth={2.5} />}
                  {collapsed ? 'Expand this' : 'Collapse this'}
                </button>
                <div className="h-px bg-slate-100 mx-3" />
                {collapsed
                  ? <button type="button" onClick={() => { onExpandAll(); setExpandMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors">
                      <ChevronsUpDown size={14} strokeWidth={2.5} />Expand all
                    </button>
                  : <button type="button" onClick={() => { onCollapseAll(); setExpandMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors">
                      <ChevronsDownUp size={14} strokeWidth={2.5} />Collapse all
                    </button>
                }
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Delete dropdown */}
        <div className="relative flex-shrink-0" ref={menuRef}>
          <button type="button" onClick={() => setMenuOpen(v => !v)} aria-label="Delete options"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-rose-400 hover:bg-rose-50 hover:text-rose-600 transition-colors">
            <Trash2 size={14} />
          </button>
          <AnimatePresence>
            {menuOpen && (
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: -4 }} transition={{ duration: 0.12 }}
                className="absolute right-0 top-8 z-50 w-44 bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden"
              >
                <button type="button" onClick={() => { onRemove(); setMenuOpen(false); }}
                  className="w-full flex items-center gap-2.5 px-4 py-3 text-sm font-semibold text-rose-600 hover:bg-rose-50 transition-colors">
                  <Trash2 size={14} strokeWidth={2.5} />Delete this
                </button>
                <div className="h-px bg-slate-100 mx-3" />
                <button type="button" onClick={() => { setSomeOpen(true); setMenuOpen(false); }}
                  className="w-full flex items-center gap-2.5 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors">
                  <LayoutGrid size={14} strokeWidth={2.5} />Delete some
                </button>
                <div className="h-px bg-slate-100 mx-3" />
                <button type="button" onClick={() => { onRemoveAll(); setMenuOpen(false); }}
                  className="w-full flex items-center gap-2.5 px-4 py-3 text-sm font-semibold text-rose-700 hover:bg-rose-50 transition-colors">
                  <X size={14} strokeWidth={2.5} />Delete all
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Delete some modal */}
        <AnimatePresence>
          {someOpen && (
            <>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                onClick={() => setSomeOpen(false)}
                className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm" />
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 16 }}
                transition={{ type: 'spring', stiffness: 340, damping: 28 }}
                className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm h-fit z-50 bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden"
              >
                <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-100">
                  <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center flex-shrink-0">
                    <Trash2 size={18} strokeWidth={2.5} />
                  </div>
                  <div className="flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-rose-500">Delete Questions</p>
                    <h2 className="text-base font-extrabold text-slate-900">Which ones?</h2>
                  </div>
                  <button onClick={() => setSomeOpen(false)}
                    className="w-8 h-8 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 transition-colors">
                    <X size={16} />
                  </button>
                </div>
                <div className="p-5 space-y-4">
                  <div>
                    <p className="text-xs text-slate-500 mb-2">
                      Enter question numbers separated by commas or spaces. You have <span className="font-bold text-slate-700">{total}</span> questions.
                    </p>
                    <input autoFocus value={someInput} onChange={e => setSomeInput(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleDeleteSome()}
                      placeholder="e.g. 1, 3, 5" className={inputSm} />
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => setSomeOpen(false)}
                      className="flex-1 h-11 rounded-2xl border-2 border-slate-200 text-slate-700 text-sm font-bold hover:bg-slate-50 transition-all">
                      Cancel
                    </button>
                    <button onClick={handleDeleteSome}
                      className="flex-1 h-11 rounded-2xl bg-gradient-to-br from-rose-500 to-rose-600 text-white text-sm font-bold shadow-md shadow-rose-200 hover:shadow-lg transition-all">
                      Delete
                    </button>
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>

      {/* ── Content fields (expanded only) ── */}
      {!collapsed && <div className="space-y-2.5">
        <Field label="Bloom's Taxonomy Level">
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
        </Field>
        <Field label="Question">
          <textarea
            value={question.question}
            onChange={e => onChange({ ...question, question: e.target.value })}
            placeholder="Type the question here…"
            rows={2}
            className={inputBase + ' resize-none'}
          />
        </Field>
        <QuestionImageField
          imageUrl={question.imageUrl}
          onChange={url => onChange({ ...question, imageUrl: url })}
        />
      </div>}

    </div>

    {!collapsed && <div className="space-y-2 mt-3">
      {question.options.map((opt, i) => {
        const isCorrect = i === question.correctAnswer;
        return (
          <label
            key={i}
            className={`flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all ${
              isCorrect
                ? 'border-emerald-300 bg-emerald-50'
                : 'border-slate-100 hover:border-slate-200 bg-slate-50/50'
            }`}
          >
            <input
              type="radio"
              name={`correct-${question.id}`}
              checked={isCorrect}
              onChange={() => onChange({ ...question, correctAnswer: i })}
              className="accent-emerald-600 w-4 h-4 flex-shrink-0"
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
        value={question.explanation}
        onChange={e => onChange({ ...question, explanation: e.target.value })}
        placeholder="Explanation (optional, shown after answering)"
        rows={2}
        className={inputSm + ' resize-none mt-2'}
      />
    </div>}
  </div>
  );
};

// ---------- Main ----------
export const PracticeDetail: React.FC = () => {
  const { classId, subjectId, unitId, chapterId } = useParams<{classId: string; subjectId: string; unitId: string; chapterId: string;
  }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { setTitlebarSlot } = useOutletContext<RouterContextType>();

  const [chapterInfo, setChapterInfo] = useState<ChapterInfo | null>(null);
  const [questions, setQuestions] = useState<DraftQuestion[]>([]);
  const [durationMins, setDurationMins] = useState<number>(30);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved]   = useState(false);
  const [saving, setSaving] = useState(false);
  const hasLoadedRef = useRef(false);
  const loadRunRef = useRef(0);
  const pendingNavigationImportRef = useRef<NavigationQuestionImport<DraftQuestion> | null>(
    readNavigationQuestionImport<DraftQuestion>(location.state),
  );
  const [chromeOpen, setChromeOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiPersonaOpen, setAiPersonaOpen] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const closeAddModal = () => { setAddModalOpen(false); setAiError(null); };
  const [navOpen, setNavOpen] = useState(false);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [previewOpen, setPreviewOpen] = useState(false);

  // Download / upload JSON dropdown
  const uploadRef = useRef<HTMLInputElement>(null);
  const jsonMenuRef = useRef<HTMLDivElement>(null);
  const [jsonMenuOpen, setJsonMenuOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [pendingImport, setPendingImport] = useState<{ questions: DraftQuestion[]; filename: string; error?: string } | null>(null);

  useEffect(() => {
    if (!jsonMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (!jsonMenuRef.current?.contains(e.target as Node)) setJsonMenuOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [jsonMenuOpen]);

  const handleDownload = () => {
    const date = new Date().toISOString().slice(0, 10);
    const name = (chapterInfo?.title ?? 'practice').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerJsonDownload(questions as any, `practice-${name}-${date}.json`);
    setJsonMenuOpen(false);
  };

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = parseQuestionsJson(ev.target?.result as string, {
          chapterId, chapterTitle: chapterInfo?.title, unitId, unitTitle: chapterInfo?.unitTitle,
        });
        setPendingImport({ questions: parsed as DraftQuestion[], filename: file.name });
      } catch (err: any) {
        setPendingImport({ questions: [], filename: file.name, error: err?.message ?? 'Failed to parse file.' });
      }
    };
    reader.readAsText(file);
  };

  useWalkthrough(WALKTHROUGHS.practiceAuthor);

  const goToImport = () =>
    navigate(`${questionBankPath({ classId, subjectId, unitId, chapterId }, 'practice')}/import`);

  // Load chapter info + practice from Supabase
  const loadPractice = useCallback(async () => {
    if (!chapterId) return;
    const run = ++loadRunRef.current;
    setLoading(true);
    const [chapterRes, practiceRes] = await Promise.all([
      supabase
        .from('Aura_Chapters')
        .select('title, description, objectives, prerequisites, contents, Units:Aura_Units(title, Subjects:Aura_Subjects(name, grade))')
        .eq('id', chapterId)
        .single(),
      supabase
        .from('Aura_Practice')
        .select('id, timelimit, questions')
        .eq('chapter_id', chapterId)
        .maybeSingle(),
    ]);

    if (run !== loadRunRef.current) return;

    if (chapterRes.data) {
      const d = chapterRes.data as any;
      setChapterInfo({
        title: d.title || '',
        description: d.description || '',
        objectives: Array.isArray(d.objectives) ? d.objectives : [],
        prerequisites: Array.isArray(d.prerequisites) ? d.prerequisites : [],
        unitTitle: d.Units?.title || '',
        subjectName: d.Units?.Subjects?.name || '',
        extraContent: d.contents != null ? (typeof d.contents === 'string' ? d.contents : JSON.stringify(d.contents)) : null,
        grade: d.Units?.Subjects?.grade ?? '',
      });
    }

    let loadedQuestions: DraftQuestion[] = [];
    if (practiceRes.data) {
      if (typeof practiceRes.data.timelimit === 'number') {
        setDurationMins(practiceRes.data.timelimit);
      }
      if (Array.isArray(practiceRes.data.questions)) {
        loadedQuestions = practiceRes.data.questions.map(toDraftQuestion) as DraftQuestion[];
      }
    }

    const pendingImport = pendingNavigationImportRef.current;
    pendingNavigationImportRef.current = null;
    setQuestions(
      withPermanentIds(
        applyNavigationQuestionImport(loadedQuestions, pendingImport),
        'q',
      ),
    );
    setLoading(false);
    hasLoadedRef.current = true;
    if (pendingImport) navigate(location.pathname, { replace: true, state: null });
  }, [chapterId, location.pathname, navigate]);

  useEffect(() => { loadPractice(); }, [loadPractice]);

  // Auto-save whenever questions or duration change (skip the initial load population)
  useEffect(() => {
    if (!hasLoadedRef.current) return;
    const t = setTimeout(() => { handleSave(); }, 1500);
    return () => clearTimeout(t);
  }, [questions, durationMins]); // eslint-disable-line react-hooks/exhaustive-deps

  const slow = useSlowLoad(loading);

  // Titlebar ? button
  useEffect(() => {
    if (!setTitlebarSlot) return;
    setTitlebarSlot(
      <button
        data-chrome-toggle
        onClick={() => setChromeOpen(v => !v)}
        aria-label="Chapter details"
        className={`relative w-10 h-10 flex items-center justify-center rounded-full transition-colors ${
          chromeOpen
            ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200'
            : 'text-slate-500 hover:text-indigo-600 hover:bg-indigo-50'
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

  const handleSave = useCallback(async () => {
    if (!chapterId) return;
    setSaving(true);

    const stableQuestions = withPermanentIds(questions, 'q');
    if (stableQuestions !== questions) setQuestions(stableQuestions);
    const valid = stableQuestions.filter(q => q.question.trim() && q.options.filter(o => o.trim()).length >= 2);

    // Prepare questions for JSONB storage
    const questionsData = toStrictQuestions(valid.map((q) => ({
      id: q.id,
      ...(q.type ? { type: q.type } : {}),
      question: q.question.trim(),
      imageUrl: q.imageUrl?.trim() || '',
      options: q.options.map(o => o.trim()),
      correctAnswer: q.correctAnswer,
      explanation: q.explanation.trim() || '',
    })));

    // Check if Practice record exists
    const { data: existing, error: fetchErr } = await supabase
      .from('Aura_Practice')
      .select('id')
      .eq('chapter_id', chapterId)
      .maybeSingle();

    if (fetchErr) { return; }

    if (existing) {
      // Update existing Practice record
      const { error } = await supabase
        .from('Aura_Practice')
        .update({
          timelimit: durationMins,
          questions: questionsData,
        })
        .eq('chapter_id', chapterId);

      if (error) { return; }
    } else {
      // Create new Practice record
      const { error } = await supabase
        .from('Aura_Practice')
        .insert({
          chapter_id: chapterId,
          timelimit: durationMins,
          questions: questionsData,
          order_index: 0,
        });

      if (error) { return; }
    }

    // Ensure Published_Practice row exists
    const { data: pubExists } = await supabase
      .from('Published_Practice')
      .select('id')
      .eq('chapter_id', chapterId)
      .maybeSingle();

    if (!pubExists) {
      await supabase.from('Published_Practice').insert({ chapter_id: chapterId, status: 'Draft' });
    }

    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }, [chapterId, questions, durationMins]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setQuestions(prev => {
      const oldIndex = prev.findIndex(q => q.id === active.id);
      const newIndex = prev.findIndex(q => q.id === over.id);
      return arrayMove(prev, oldIndex, newIndex);
    });
  };

  const addQuestion = () => setQuestions(prev => [...prev, blankQuestion()]);

  const goToQuestion = (qi: number) => {
    const list = document.querySelector<HTMLElement>('[data-practice-questions]');
    const target = list?.children?.[qi] as HTMLElement | undefined;
    if (target) window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - 96, behavior: 'smooth' });
    setNavOpen(false);
  };

  const totalQuestions    = questions.length;
  const completeQuestions = questions.filter(q => q.question.trim() && q.options.filter(o => o.trim()).length >= 2).length;
  const incomplete        = totalQuestions - completeQuestions;
  const withImages        = questions.filter(q => q.imageUrl?.trim()).length;
  const withExplanations  = questions.filter(q => q.explanation.trim()).length;

  const stats = [
    { label: 'Questions', value: totalQuestions,    icon: <Target size={13} strokeWidth={2.5} />,    tone: 'text-emerald-600 bg-emerald-50' },
    { label: 'Ready',     value: completeQuestions, icon: <Check size={13} strokeWidth={2.5} />,     tone: 'text-indigo-600 bg-indigo-50' },
    { label: 'Images',    value: withImages,        icon: <ImageIcon size={13} strokeWidth={2.5} />, tone: 'text-amber-600 bg-amber-50' },
    { label: 'Explained', value: withExplanations,  icon: <Sparkles size={13} strokeWidth={2.5} />,  tone: 'text-violet-600 bg-violet-50' },
  ];

  if (loading && slow) {
    return <SlowLoadFallback onRetry={loadPractice} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50/80 via-white to-white">
      <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 md:py-8 pb-32 md:pb-24">

        {/* Chapter Details Panel */}
        <AnimatePresence initial={false}>
          {chromeOpen && chapterInfo && (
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
                    <div className="relative w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-200 flex-shrink-0">
                      <ClipboardList size={28} strokeWidth={2.25} />
                      <span className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-gradient-to-br from-violet-500 to-indigo-500 text-white flex items-center justify-center border-[3px] border-white shadow-sm">
                        <Pencil size={10} strokeWidth={3} />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 text-[10px] font-bold uppercase tracking-wider">
                          Practice Zone
                        </span>
                        {(chapterInfo.subjectName || chapterInfo.unitTitle) && (
                          <>
                            <span className="text-slate-300 text-[10px]">•</span>
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider truncate">
                              {chapterInfo.subjectName}{chapterInfo.unitTitle ? ` · ${chapterInfo.unitTitle}` : ''}
                            </span>
                          </>
                        )}
                      </div>
                      <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
                        {renderQuestionText(chapterInfo.title)}
                      </h1>
                      {chapterInfo.description && (
                        <p className="text-sm text-slate-600 mt-2 leading-relaxed">{renderQuestionText(chapterInfo.description)}</p>
                      )}
                    </div>
                  </div>

                  {(chapterInfo.objectives.length > 0 || chapterInfo.prerequisites.length > 0) && (
                    <div className="mt-6 pt-6 border-t border-slate-100 divide-y divide-slate-100">
                      {chapterInfo.objectives.length > 0 && (
                        <div className="w-full flex flex-col md:flex-row md:items-start gap-3 md:gap-5 py-4 first:pt-0">
                          <div className="flex items-center gap-2.5 flex-shrink-0 md:w-48 md:pt-1">
                            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-indigo-600 text-white flex items-center justify-center shadow-sm">
                              <Target size={13} strokeWidth={2.75} />
                            </span>
                            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-indigo-600">Learning Goals</p>
                          </div>
                          <ul className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                            {chapterInfo.objectives.map((o, i) => (
                              <li key={i} className="flex items-start gap-2 text-sm text-slate-700 leading-snug">
                                <span className="flex items-center justify-center w-4 h-4 rounded-md bg-indigo-100 text-indigo-600 mt-0.5 flex-shrink-0">
                                  <Check size={11} strokeWidth={3} />
                                </span>
                                <span>{renderQuestionText(o)}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {chapterInfo.prerequisites.length > 0 && (
                        <div className="w-full flex flex-col md:flex-row md:items-start gap-3 md:gap-5 py-4 last:pb-0">
                          <div className="flex items-center gap-2.5 flex-shrink-0 md:w-48 md:pt-1">
                            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-500 to-violet-600 text-white flex items-center justify-center shadow-sm">
                              <Sparkles size={13} strokeWidth={2.75} />
                            </span>
                            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-violet-600">Prerequisites</p>
                          </div>
                          <ul className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                            {chapterInfo.prerequisites.map((o, i) => (
                              <li key={i} className="flex items-start gap-2.5 text-sm text-slate-700 leading-snug">
                                <span className="w-1.5 h-1.5 rounded-full bg-violet-500 mt-2 flex-shrink-0" />
                                <span>{renderQuestionText(o)}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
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
                <div key={s.label} className="flex items-center gap-2 px-3 h-10 rounded-xl bg-slate-50/80 border border-slate-100 flex-shrink-0 relative overflow-hidden">
                  {loading && (
                    <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/80 to-transparent pointer-events-none" />
                  )}
                  <span className={`w-6 h-6 rounded-lg flex items-center justify-center ${loading ? 'bg-slate-200/70' : s.tone}`}>{!loading && s.icon}</span>
                  <span className={`text-sm font-black ${loading ? 'bg-slate-200/70 rounded-full h-3 w-4 inline-block' : 'text-slate-900'}`}>{!loading && s.value}</span>
                  <span className={`text-[10px] uppercase font-bold tracking-wider ${loading ? 'bg-slate-200/70 rounded-full h-2.5 w-14' : 'text-slate-400'}`}>{!loading && s.label}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 px-3 h-10 rounded-xl bg-slate-50/80 border border-slate-100 flex-shrink-0">

              <input
                type="number"
                min="1"
                max="180"
                value={durationMins}
                onChange={e => setDurationMins(Math.max(1, Math.min(180, parseInt(e.target.value) || 30)))}
                className="w-14 px-2 py-1 rounded-lg border border-slate-200 bg-white text-sm font-black text-slate-900 text-center outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">min</span>
            </div>

            <motion.button whileTap={{ scale: 0.95 }} onClick={handleSave}
              data-tour="author-save"
              aria-label={saving ? 'Saving…' : saved ? 'Saved' : 'Save Practice'}
              className={`flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md transition-all flex-shrink-0 ml-auto ${
                saved   ? 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-200'
                : saving ? 'bg-gradient-to-br from-amber-400 to-orange-500 shadow-amber-200'
                         : 'bg-gradient-to-br from-slate-800 to-slate-950 shadow-slate-300 hover:shadow-lg'
              }`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {saved
                  ? <motion.span key="check"   initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}><Check size={17} strokeWidth={3} /></motion.span>
                  : saving
                  ? <motion.span key="spinner" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}><Loader2 size={17} strokeWidth={2.5} className="animate-spin" /></motion.span>
                  : <motion.span key="save"    initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}><Save    size={17} strokeWidth={2.5} /></motion.span>
                }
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
                const url = `https://auraoce.figma.site/preview/practice/${chapterId}`;
                try { await navigator.clipboard.writeText(url); } catch { window.open(url, '_blank'); return; }
                setShareCopied(true);
                setTimeout(() => setShareCopied(false), 2500);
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

            {/* JSON download / upload dropdown */}
            <div ref={jsonMenuRef} className="relative flex-shrink-0">
              <motion.button whileTap={{ scale: 0.95 }} onClick={() => setJsonMenuOpen(o => !o)}
                title="Download / Upload JSON"
                aria-label="Download or upload questions JSON"
                className="flex items-center justify-center w-10 h-10 rounded-xl text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-all"
              >
                <FileJson size={17} strokeWidth={2.5} />
              </motion.button>
              <AnimatePresence>
                {jsonMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    transition={{ duration: 0.12 }}
                    className="absolute right-0 top-full mt-1.5 w-48 bg-white rounded-2xl shadow-xl ring-1 ring-slate-200 overflow-hidden z-40"
                  >
                    <button type="button" onClick={handleDownload}
                      className="w-full flex items-center gap-2.5 px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors">
                      <FileDown size={14} strokeWidth={2.5} className="text-slate-400" /> Download JSON
                    </button>
                    <button type="button" onClick={() => { uploadRef.current?.click(); setJsonMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors border-t border-slate-100">
                      <FileUp size={14} strokeWidth={2.5} className="text-slate-400" /> Upload JSON
                    </button>
                    <button type="button" onClick={() => { setJsonMenuOpen(false); goToImport(); }}
                      data-tour="author-import"
                      className="w-full flex items-center gap-2.5 px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors border-t border-slate-100">
                      <FileJson size={14} strokeWidth={2.5} className="text-slate-400" /> Paste JSON
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
              <input ref={uploadRef} type="file" accept="application/json,.json" className="hidden" onChange={handleUploadFile} />
            </div>

            <motion.button whileTap={{ scale: 0.95 }} onClick={() => setAddModalOpen(true)}
              data-tour="author-add"
              aria-label="Add Question"
              className="flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md shadow-indigo-200 bg-gradient-to-br from-indigo-600 to-violet-600 hover:shadow-lg transition-all flex-shrink-0"
            >
              <Plus size={17} strokeWidth={3} />
            </motion.button>
          </div>

          {/* Mobile stats toolbar (second row) */}
          <div className="sm:hidden mt-2 bg-white/85 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-200/40 p-2 flex items-center gap-1 overflow-x-auto">
            {stats.map(s => (
              <div key={s.label} className="flex items-center gap-2 px-3 h-10 rounded-xl bg-slate-50/80 border border-slate-100 flex-1 min-w-0 justify-center relative overflow-hidden">
                {loading && (
                  <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/80 to-transparent pointer-events-none" />
                )}
                <span className={`w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 ${loading ? 'bg-slate-200/70' : s.tone}`}>{!loading && s.icon}</span>
                <span className={`text-sm font-black ${loading ? 'bg-slate-200/70 rounded-full h-3 w-4 inline-block' : 'text-slate-900'}`}>{!loading && s.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Pending upload banner */}
        {pendingImport && (
          <div className={`rounded-2xl border p-4 flex items-start gap-3 ${pendingImport.error ? 'bg-rose-50 border-rose-100' : 'bg-indigo-50 border-indigo-100'}`}>
            {pendingImport.error
              ? <AlertCircle size={18} className="text-rose-500 flex-shrink-0 mt-0.5" strokeWidth={2.5} />
              : <FileUp size={18} className="text-indigo-500 flex-shrink-0 mt-0.5" strokeWidth={2.5} />
            }
            <div className="flex-1 min-w-0">
              {pendingImport.error
                ? <p className="text-sm font-semibold text-rose-700">{pendingImport.error}</p>
                : <>
                    <p className="text-sm font-semibold text-indigo-800">
                      {pendingImport.questions.length} question{pendingImport.questions.length !== 1 ? 's' : ''} from <span className="font-bold">"{pendingImport.filename}"</span> — add to existing or replace all?
                    </p>
                    <div className="flex gap-2 mt-3 flex-wrap">
                      <button
                        type="button"
                        onClick={() => { setQuestions(prev => withPermanentIds([...prev, ...pendingImport.questions], 'q')); setPendingImport(null); }}
                        className="h-8 px-4 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors"
                      >
                        Append
                      </button>
                      <button
                        type="button"
                        onClick={() => { setQuestions(pendingImport.questions); setPendingImport(null); }}
                        className="h-8 px-4 rounded-xl bg-white border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-50 transition-colors"
                      >
                        Replace all
                      </button>
                    </div>
                  </>
              }
            </div>
            <button type="button" onClick={() => setPendingImport(null)} className="text-slate-400 hover:text-slate-600 transition-colors flex-shrink-0">
              <X size={16} strokeWidth={2.5} />
            </button>
          </div>
        )}

        {/* Questions list */}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={questions.map(q => q.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-3" data-practice-questions data-tour="author-content">
          {loading && Array.from({ length: 3 }).map((_, i) => <SkeletonQuestionCard key={`sk-${i}`} />)}
          {!loading && questions.map((q, qi) => (
            <QuestionCard
              key={q.id}
              index={qi}
              total={questions.length}
              collapsed={collapsedIds.has(q.id)}
              question={q}
              onChange={updated => setQuestions(prev => prev.map((x, i) => i === qi ? updated : x))}
              onRemove={() => setQuestions(prev => prev.filter((_, i) => i !== qi))}
              onRemoveAll={() => setQuestions([])}
              onRemoveSome={indices => setQuestions(prev => prev.filter((_, i) => !indices.includes(i)))}
              onToggleCollapse={() => setCollapsedIds(prev => {
                const next = new Set(prev);
                next.has(q.id) ? next.delete(q.id) : next.add(q.id);
                return next;
              })}
              onCollapseAll={() => setCollapsedIds(new Set(questions.map(x => x.id)))}
              onExpandAll={() => setCollapsedIds(new Set())}
            />
          ))}

          {!loading && questions.length === 0 && (
            <div className="relative text-center py-20 rounded-[2rem] border-2 border-dashed border-slate-200 bg-gradient-to-b from-white to-slate-50 overflow-hidden">
              <div className="absolute inset-0 opacity-50 [background-image:radial-gradient(circle_at_center,theme(colors.slate.200)_0.5px,transparent_1px)] [background-size:20px_20px] pointer-events-none" />
              <div className="relative">
                <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center mx-auto mb-4 shadow-xl shadow-emerald-200">
                  <Target size={32} strokeWidth={2} />
                </div>
                <p className="font-extrabold text-slate-800 text-lg">Build the practice bank</p>
                <p className="text-sm text-slate-500 mt-1.5 mb-5 max-w-xs mx-auto">
                  Add multiple-choice questions for students to practice, or paste a JSON array to bulk import.
                </p>
                <div className="inline-flex items-center gap-2">
                  <button onClick={() => setAddModalOpen(true)}
                    className="inline-flex items-center gap-2 h-11 px-6 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white text-sm font-bold shadow-lg shadow-indigo-200 hover:shadow-xl active:scale-95 transition-all"
                  >
                    <Plus size={15} strokeWidth={3} /> Add First Question
                  </button>
                  <button onClick={goToImport}
                    className="inline-flex items-center gap-2 h-11 px-5 rounded-2xl bg-white border-2 border-slate-200 text-slate-700 text-sm font-bold hover:bg-slate-50 transition-all"
                  >
                    <FileJson size={15} strokeWidth={2.5} /> Import JSON
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
          </SortableContext>
        </DndContext>

        {incomplete > 0 && questions.length > 0 && (
          <p className="mt-6 text-center text-xs font-bold text-amber-600">
            {incomplete} question{incomplete === 1 ? '' : 's'} incomplete — fill in text and at least 2 options before saving.
          </p>
        )}
      </div>

      {/* Question navigation FAB */}
      {questions.length > 0 && (
        <motion.button type="button" onClick={() => setNavOpen(true)} data-tour="author-nav-fab" aria-label="Jump to question"
          initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
          transition={{ type: 'spring', stiffness: 300, damping: 22 }}
          className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-2xl shadow-indigo-200 flex items-center justify-center"
        >
          <LayoutGrid size={22} strokeWidth={2.5} />
          <span className="absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1.5 rounded-full bg-white text-indigo-600 text-[11px] font-black flex items-center justify-center shadow-md ring-2 ring-white">
            {questions.length}
          </span>
        </motion.button>
      )}

      {/* Question navigation modal */}
      <AnimatePresence>
        {navOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setNavOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0, y: 20 }}
              transition={{ type: 'spring', stiffness: 280, damping: 26 }}
              onClick={e => e.stopPropagation()}
              className="bg-white w-full max-w-2xl max-h-[85vh] rounded-[2rem] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between gap-3 p-5 md:p-6 border-b border-slate-100 flex-shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-indigo-200">
                    <LayoutGrid size={20} strokeWidth={2.5} />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Navigate</p>
                    <h2 className="text-xl font-bold text-slate-800">Jump to a question</h2>
                  </div>
                </div>
                <IconButton onClick={() => setNavOpen(false)} label="Close"><X size={20} /></IconButton>
              </div>

              <div className="overflow-y-auto flex-1 p-5 md:p-6">
                <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2.5">
                  {questions.map((q, qi) => {
                    const isEmpty = !q.question.trim() || q.options.filter(o => o.trim()).length < 2;
                    return (
                      <motion.button key={qi} type="button" whileHover={{ y: -2 }} whileTap={{ scale: 0.94 }}
                        onClick={() => goToQuestion(qi)}
                        title={q.question.trim() || `Question ${qi + 1}`}
                        aria-label={`Go to question ${qi + 1}`}
                        className={`aspect-square w-full rounded-2xl text-sm font-black flex items-center justify-center transition-all ${
                          isEmpty
                            ? 'bg-slate-100 text-slate-400 border-2 border-dashed border-slate-200'
                            : 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-200'
                        }`}
                      >
                        {qi + 1}
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Add Question modal: Manual vs AI ───────────────────────────────── */}
      <AnimatePresence>
        {addModalOpen && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={closeAddModal}
              className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm" />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              transition={{ type: 'spring', stiffness: 340, damping: 28 }}
              className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm h-fit z-50 bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden"
            >
              <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-100">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-md shadow-indigo-200 flex-shrink-0">
                  <ClipboardList size={18} strokeWidth={2.5} />
                </div>
                <div className="flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-500">New Questions</p>
                  <h2 className="text-base font-extrabold text-slate-900">How do you want to add?</h2>
                </div>
                <button onClick={closeAddModal}
                  className="w-8 h-8 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0">
                  <X size={16} strokeWidth={2.5} />
                </button>
              </div>
              <div className="p-4 space-y-2.5">
                <button onClick={() => { addQuestion(); closeAddModal(); }}
                  className="w-full flex items-center gap-4 p-4 rounded-2xl border-2 border-slate-100 hover:border-indigo-300 hover:bg-indigo-50/40 active:scale-[0.98] transition-all text-left group">
                  <div className="w-11 h-11 rounded-2xl bg-slate-100 group-hover:bg-indigo-100 text-slate-500 group-hover:text-indigo-600 flex items-center justify-center flex-shrink-0 transition-colors shadow-sm">
                    <Pencil size={20} strokeWidth={2.5} />
                  </div>
                  <div className="flex-1">
                    <p className="font-extrabold text-slate-800 group-hover:text-indigo-700 transition-colors">Add Manually</p>
                    <p className="text-sm text-slate-500 leading-snug mt-0.5">Write your own question, answer options, and explanation.</p>
                  </div>
                </button>
                <button onClick={() => { closeAddModal(); setAiPersonaOpen(true); }}
                  className="w-full flex items-center gap-4 p-4 rounded-2xl border-2 border-slate-100 hover:border-violet-300 hover:bg-violet-50/40 active:scale-[0.98] transition-all text-left group">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-100 to-indigo-100 group-hover:from-violet-200 group-hover:to-indigo-200 text-violet-600 flex items-center justify-center flex-shrink-0 transition-colors shadow-sm">
                    <Sparkles size={20} strokeWidth={2.5} />
                  </div>
                  <div className="flex-1">
                    <p className="font-extrabold text-slate-800 group-hover:text-violet-700 transition-colors">Generate with AI</p>
                    <p className="text-sm text-slate-500 leading-snug mt-0.5">Let AI craft questions from this chapter's content.</p>
                  </div>
                  <span className="text-slate-300 flex-shrink-0">›</span>
                </button>
                {aiError && <p className="text-xs text-red-500 bg-red-50 px-3 py-2 rounded-xl">{aiError}</p>}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Persona picker — persona + nationality + total questions, then generates directly */}
      <ResourceAiModal
        open={aiPersonaOpen}
        onClose={() => setAiPersonaOpen(false)}
        generating={aiGenerating}
        chapterInfo={chapterInfo}
        onGenerate={async (persona, nationality, totalQuestions) => {
          setAiPersonaOpen(false);
          setAiError(null);
          setAiGenerating(true);
          try {
            let sourceJson = '';
            if (chapterInfo?.extraContent) {
              try {
                const parsed = typeof chapterInfo.extraContent === 'string' ? JSON.parse(chapterInfo.extraContent) : chapterInfo.extraContent;
                const topicsArr: any[] = parsed?.topics ?? [];
                const titles: string[] = [];
                const contentObj: Record<string, any> = {};
                for (const topic of topicsArr) {
                  if (!topic.title?.trim()) continue;
                  titles.push(topic.title);
                  contentObj[topic.title] = {
                    content: (topic.data ?? []).map((d: any) => d.content).filter(Boolean).join('\n'),
                    comment: (topic.data ?? []).map((d: any) => d.comment).filter(Boolean).join('\n'),
                    images: (topic.data ?? []).flatMap((d: any) => [...(d.images?.content ?? []), ...(d.images?.question ?? [])]).filter(Boolean),
                  };
                }
                if (titles.length > 0) sourceJson = JSON.stringify({ Topics: titles, Material: contentObj }, null, 2);
              } catch {}
            }
            const subVars = (text: string) => text
              .replace(/\{\{chapter_title\}\}/g,       chapterInfo?.title ?? '')
              .replace(/\{\{chapter_description\}\}/g, chapterInfo?.description ?? '')
              .replace(/\{\{subject_name\}\}/g,        chapterInfo?.subjectName ?? '')
              .replace(/\{\{grade\}\}/g,               String(chapterInfo?.grade ?? ''))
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
            if (fts(inst.final_validation).trim()) promptParts.push(`FINAL VALIDATION:\n${subVars(fts(inst.final_validation))}`);
            const prompt = [
              promptParts.join('\n\n'),
              sourceJson ? `SOURCE PAYLOAD:\n${sourceJson}` : '',
              `ANSWER STRUCTURE PAYLOAD (output must match this schema exactly):\n${JSON.stringify(persona.answer_structure, null, 2)}`,
            ].filter(Boolean).join('\n\n');
            const { data, error } = await supabase.functions.invoke('gemini-chat', { body: { prompt } });
            if (error) throw new Error(error.message);
            const raw: string = data?.response ?? data?.text ?? '';
            if (!raw) throw new Error('AI returned an empty response.');
            const imported = parseQuestionsJson(raw, {
              chapterId, chapterTitle: chapterInfo?.title, unitId, unitTitle: chapterInfo?.unitTitle,
            });
            setQuestions(prev => withPermanentIds([...prev, ...imported], 'q'));
          } catch (err: any) {
            setAiError(err?.message ?? 'Generation failed. Please try again.');
            setAddModalOpen(true);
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
                <p className="text-sm text-slate-500 mt-1">AI is crafting questions from the chapter content.</p>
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

      {/* Student-view preview overlay — renders the in-memory authored questions */}
      <AnimatePresence>
        {previewOpen && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] bg-slate-50 overflow-y-auto"
          >
            <QuestionPreview
              onExit={() => setPreviewOpen(false)}
              chapterTitle={chapterInfo?.title ?? ''}
              unitTitle={chapterInfo?.unitTitle ?? ''}
              subjectName={chapterInfo?.subjectName ?? ''}
              chapterId={chapterId}
              timeLimitMins={durationMins}
              questions={questions
                .filter(q => q.question.trim() && q.options.filter(o => o.trim()).length >= 2)
                .map(q => ({
                  id: q.id,
                  ...(q.type ? { type: q.type } : {}),
                  question: q.question.trim(),
                  imageUrl: q.imageUrl?.trim() || undefined,
                  options: q.options.map(o => o.trim()),
                  correctAnswer: q.correctAnswer,
                  explanation: q.explanation.trim() || undefined,
                }))}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
