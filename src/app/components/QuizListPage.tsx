import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useParams, useNavigate } from 'react-router';
import { supabase, logSbError } from '../../utils/supabase/client';
import { SkeletonListGroup, Skeleton } from './Skeleton';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { WALKTHROUGHS } from '../data/walkthroughs';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import { RowActionMenu } from './RowActionMenu';
import { MoreInfoPopover } from './MoreInfoPopover';
import {
  ClipboardList,
  CheckCircle2,
  Clock,
  AlarmClock,
  Calendar,
  ArrowRight,
  Trophy,
  PlayCircle,
  Lock,
  Plus,
  X,
  Check,
  Type,
  CalendarClock,
  CalendarX,
  Loader2,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  ChevronDown,
  CircleDot,
} from 'lucide-react';

type QuizStatus = 'PENDING' | 'ONGOING' | 'ELAPSED';

interface QuizRow {
  id: string;
  subject_id: string;
  created_by: string;
  title: string;
  description: string | null;
  start_at: string;
  deadline_at: string;
  questions: any[];
  status: string | null;
  timeframe: 'Pending' | 'Ongoing' | 'Elapsed' | null;
}

interface QuizItem {
  id: string;
  title: string;
  description: string | null;
  topic: string;
  date: string;
  deadline: string;
  status: QuizStatus;
  dbStatus: string;
  score?: number;
  totalQuestions: number;
}


const mapTimeframe = (tf: QuizRow['timeframe'], startAt: string, deadlineAt: string): QuizStatus => {
  if (tf === 'Ongoing') return 'ONGOING';
  if (tf === 'Elapsed') return 'ELAPSED';
  if (tf === 'Pending') return 'PENDING';
  // Fallback: derive locally if DB field is null
  const now = Date.now();
  const start = new Date(startAt).getTime();
  const end = new Date(deadlineAt).getTime();
  return now < start ? 'PENDING' : now > end ? 'ELAPSED' : 'ONGOING';
};

const rowToItem = (row: QuizRow): QuizItem => ({
  id: row.id,
  title: row.title,
  description: row.description ?? null,
  topic: row.description ?? 'Custom quiz',
  date: row.start_at,
  deadline: row.deadline_at,
  status: mapTimeframe(row.timeframe, row.start_at, row.deadline_at),
  dbStatus: row.status ?? 'Draft',
  totalQuestions: Array.isArray(row.questions) ? row.questions.length : 0,
});

const STATUS_STYLES: Record<QuizStatus, { label: string; chip: string; dot: string; icon: React.ReactNode; action: string; actionBg: string }> = {
  ELAPSED: {
    label: 'Elapsed',
    chip: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
    dot: 'bg-slate-400',
    icon: <CheckCircle2 size={14} strokeWidth={2.5} />,
    action: 'Review',
    actionBg: 'bg-slate-100 text-slate-700 hover:bg-slate-200',
  },
  ONGOING: {
    label: 'Ongoing',
    chip: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
    dot: 'bg-amber-500 animate-pulse',
    icon: <PlayCircle size={14} strokeWidth={2.5} />,
    action: 'Continue',
    actionBg: 'bg-amber-500 text-white hover:bg-amber-600 shadow-sm shadow-amber-200',
  },
  PENDING: {
    label: 'Pending',
    chip: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
    dot: 'bg-slate-400',
    icon: <Clock size={14} strokeWidth={2.5} />,
    action: 'Start',
    actionBg: 'bg-indigo-600 text-white hover:bg-indigo-600 shadow-sm shadow-indigo-200',
  },
};

const GROUP_STYLES: Record<QuizStatus, {
  title: string;
  gradient: string;
  text: string;
  bg: string;
  headerIcon: React.ReactNode;
}> = {
  ONGOING: {
    title: 'Ongoing',
    gradient: 'from-amber-500 to-amber-600',
    text: 'text-amber-600',
    bg: 'bg-amber-50',
    headerIcon: <PlayCircle size={22} strokeWidth={2.5} />,
  },
  PENDING: {
    title: 'Pending',
    gradient: 'from-slate-400 to-slate-500',
    text: 'text-slate-500',
    bg: 'bg-slate-100',
    headerIcon: <Lock size={20} strokeWidth={2.5} />,
  },
  ELAPSED: {
    title: 'Elapsed',
    gradient: 'from-slate-400 to-slate-500',
    text: 'text-slate-500',
    bg: 'bg-slate-100',
    headerIcon: <Trophy size={22} strokeWidth={2.5} />,
  },
};

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

const daysUntil = (iso: string) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(iso);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86400000);
};

export const QuizListPage: React.FC = () => {
  const { subjectId } = useParams<{subjectId: string }>();
  const navigate = useNavigate();

  const [subjectName, setSubjectName] = useState<string>('');
  const subject = { id: subjectId, name: subjectName };

  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [realSubjectId, setRealSubjectId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState({ title: '', description: '', startDate: '', startTime: '09:00', deadlineDate: '' });
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [editTarget, setEditTarget] = useState<QuizItem | null>(null);
  const [editDraft, setEditDraft] = useState({ title: '', description: '', startDate: '', startTime: '09:00', deadlineDate: '' });
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<QuizItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [menuOpenUpward, setMenuOpenUpward] = useState(false);

  useWalkthrough(WALKTHROUGHS.quizzes);

  const fetchQuizzes = useCallback(async () => {
    if (!subjectId) return;
    setLoading(true);
    setFailed(false);

    // Resolve subject directly by its UUID
    const { data: subjectRow, error: subjErr } = await supabase
      .from('Aura_Subjects')
      .select('id, name')
      .eq('id', subjectId)
      .maybeSingle();

    if (subjErr || !subjectRow) {
      setFailed(true);
      setLoading(false);
      return;
    }

    setSubjectName(subjectRow.name);
    const uuid = subjectRow.id as string;
    setRealSubjectId(uuid);

    const { data, error: err } = await supabase
      .from('Aura_Quizzes')
      .select('*')
      .eq('subject_id', uuid)
      .order('start_at', { ascending: true });
    if (err) {
      setFailed(true);
    } else {
      setQuizzes((data ?? []).map(rowToItem));
    }
    setLoading(false);
  }, [subjectId]);

  useEffect(() => { fetchQuizzes(); }, [fetchQuizzes]);

  useEffect(() => {
    if (!formOpen && !editTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setFormOpen(false); setEditTarget(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [formOpen, editTarget]);

  const openForm = () => {
    setDraft({ title: '', description: '', startDate: '', startTime: '09:00', deadlineDate: '' });
    setFormError(null);
    setFormOpen(true);
  };

  const handleCreate = async () => {
    const title = draft.title.trim();
    if (!title) return setFormError('Give the quiz a title.');
    if (!draft.startDate) return setFormError('Pick a start date.');
    if (!draft.startTime) return setFormError('Pick a start time.');
    if (!draft.deadlineDate) return setFormError('Pick a deadline date.');
    const startISO = `${draft.startDate}T${draft.startTime}:00`;
    const deadlineISO = `${draft.deadlineDate}T23:59:00`;
    if (new Date(deadlineISO).getTime() < new Date(startISO).getTime()) {
      return setFormError('Deadline must be on or after the start date.');
    }

    if (!realSubjectId) return setFormError("Subject details aren't loaded yet. Please reload the page and try again.");
    setCreating(true);
    const { data: { user }, error: userErr } = await supabase.auth.getUser();
    if (userErr) { logSbError('QuizListPage:create:getUser', userErr); setCreating(false); return setFormError("Couldn't verify your session. Please reload and try again."); }
    const { data, error: err } = await supabase
      .from('Aura_Quizzes')
      .insert({
        subject_id: realSubjectId,
        created_by: user?.id,
        title,
        description: draft.description.trim() || null,
        start_at: startISO,
        deadline_at: deadlineISO,
        questions: [],
        status: 'Draft',
      })
      .select()
      .single();

    setCreating(false);
    if (err || !data) {
      setFormError("We couldn't create the quiz. Please try again.");
      return;
    }
    setFormOpen(false);
    navigate(`/subjects/${subjectId}/quizzes/${data.id}`);
  };

  const openEdit = (q: QuizItem) => {
    const startDt = new Date(q.date);
    setEditDraft({
      title: q.title,
      description: q.description ?? '',
      startDate: startDt.toISOString().slice(0, 10),
      startTime: startDt.toTimeString().slice(0, 5),
      deadlineDate: new Date(q.deadline).toISOString().slice(0, 10),
    });
    setEditError(null);
    setEditTarget(q);
    setMenuOpenId(null);
  };

  const handleSaveEdit = async () => {
    if (!editTarget) return;
    const title = editDraft.title.trim();
    if (!title) return setEditError('Title is required.');
    if (!editDraft.startDate) return setEditError('Pick a start date.');
    if (!editDraft.deadlineDate) return setEditError('Pick a deadline date.');
    const startISO = `${editDraft.startDate}T${editDraft.startTime}:00`;
    const deadlineISO = `${editDraft.deadlineDate}T23:59:00`;
    if (new Date(deadlineISO) < new Date(startISO)) return setEditError('Deadline must be on or after start date.');
    setSaving(true);
    const { error: err } = await supabase
      .from('Aura_Quizzes')
      .update({ title, description: editDraft.description.trim() || null, start_at: startISO, deadline_at: deadlineISO })
      .eq('id', editTarget.id);
    setSaving(false);
    if (err) return setEditError("We couldn't save your changes. Please try again.");
    setEditTarget(null);
    fetchQuizzes();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    await supabase.from('Aura_Quizzes').delete().eq('id', deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    fetchQuizzes();
  };

  const handleTogglePublish = async (q: QuizItem) => {
    const nextStatus = q.dbStatus === 'Published' ? 'Draft' : 'Published';
    setPublishingId(q.id);
    setMenuOpenId(null);
    await supabase.from('Aura_Quizzes').update({ status: nextStatus }).eq('id', q.id);
    const { data: row } = await supabase
      .from('Aura_Quizzes')
      .select('id, subject_id, title, start_at, deadline_at')
      .eq('id', q.id)
      .maybeSingle();
    if (row) {
    }
    setPublishingId(null);
    fetchQuizzes();
  };

  const stats = useMemo(() => {
    const completed = quizzes.filter((q) => q.status === 'ELAPSED');
    const ongoing = quizzes.filter((q) => q.status === 'ONGOING');
    const pending = quizzes.filter((q) => q.status === 'PENDING');
    const avg =
      completed.length > 0
        ? Math.round(completed.reduce((sum, q) => sum + (q.score ?? 0), 0) / completed.length)
        : 0;
    return { completed: completed.length, ongoing: ongoing.length, pending: pending.length, avg };
  }, [quizzes]);

  const slow = useSlowLoad(loading);
  if (failed || (loading && slow)) {
    return <SlowLoadFallback onRetry={fetchQuizzes} />;
  }

  if (!subject) {
    return <div className="p-8 text-center">Subject not found</div>;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8">
      <div className="flex flex-col gap-6 mb-8 md:mb-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          data-tour="quizzes-header"
          className="flex flex-col md:flex-row md:items-center justify-between gap-6"
        >
          <div className="flex items-center gap-4 md:gap-6">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl md:rounded-3xl bg-gradient-to-br from-violet-500 to-violet-600 shadow-lg shadow-violet-100 flex items-center justify-center transform -rotate-3">
              <ClipboardList size={32} strokeWidth={2.5} className="text-white md:w-10 md:h-10" />
            </div>
            <div>
              <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">Quizzes</h1>
              <p className="text-slate-500 text-base md:text-lg">Scheduled assessments &amp; deadlines</p>
            </div>
          </div>

          <div className="w-full md:w-auto" data-tour="quizzes-stats">
            <div className="bg-white px-6 py-4 rounded-2xl shadow-sm border border-slate-100 flex justify-around md:justify-start gap-8 md:gap-8">
              <div className="text-center">
                {loading ? <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" /> : <p className="text-2xl font-bold text-slate-800">{stats.completed}</p>}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Done</p>
              </div>
              <div className="w-px bg-slate-100"></div>
              <div className="text-center">
                {loading ? <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" /> : <p className="text-2xl font-bold text-slate-800">{stats.ongoing + stats.pending}</p>}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Upcoming</p>
              </div>
              <div className="w-px bg-slate-100"></div>
              <div className="text-center">
                {loading ? <Skeleton className="h-7 w-12 mx-auto mb-1" rounded="rounded-md" /> : <p className="text-2xl font-bold text-slate-800">{stats.avg}%</p>}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Avg</p>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Loading / error states */}
      {loading && (
        <div className="flex flex-col gap-8 pb-20">
          {[3, 2, 2].map((count, i) => <SkeletonListGroup key={i} rows={count} />)}
        </div>
      )}

      {!loading && quizzes.length === 0 && (
        <div className="text-center py-24 rounded-[2rem] border-2 border-dashed border-slate-200 bg-gradient-to-b from-white to-slate-50">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-violet-600 to-violet-600 text-white flex items-center justify-center mx-auto mb-4 shadow-xl shadow-violet-200">
            <ClipboardList size={32} strokeWidth={2} />
          </div>
          <p className="font-extrabold text-slate-800 text-lg">No quizzes yet</p>
          <p className="text-sm text-slate-500 mt-1.5 mb-5 max-w-xs mx-auto">
            Create the first quiz for this subject using the + button below.
          </p>
        </div>
      )}

      {/* Grouped by status */}
      {!loading && quizzes.length > 0 && (
        <div className="flex flex-col gap-8 pb-20 md:pb-0">
          {(() => { let firstGroupRendered = false; return (['ONGOING', 'PENDING', 'ELAPSED'] as QuizStatus[]).map((groupStatus, gIdx) => {
            const groupQuizzes = quizzes.filter((q) => q.status === groupStatus);
            if (groupQuizzes.length === 0) return null;
            const isFirstGroup = !firstGroupRendered;
            firstGroupRendered = true;

            const groupStyle = GROUP_STYLES[groupStatus];
            const isGroupLocked = groupStatus === 'PENDING';

            return (
              <motion.div
                key={groupStatus}
                data-tour={isFirstGroup ? 'quizzes-group' : undefined}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: gIdx * 0.1 }}
                className={`group relative bg-white rounded-[2rem] shadow-sm border overflow-hidden transition-shadow duration-300 ${
                  isGroupLocked ? 'border-slate-200 opacity-90' : 'border-slate-100 hover:shadow-md'
                }`}
              >
                {groupStatus === 'ELAPSED' && <Trophy size={100} className="absolute -bottom-4 -right-4 text-slate-400/10 rotate-12" />}
                {groupStatus === 'ONGOING' && <PlayCircle size={100} className="absolute -bottom-4 -right-4 text-amber-500/10 rotate-12" />}
                {groupStatus === 'PENDING' && <Lock size={100} className="absolute -bottom-4 -right-4 text-slate-400/10 rotate-12" />}
                <div className={`absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${groupStyle.gradient} opacity-5 rounded-bl-[4rem]`}></div>

                <div className="px-6 md:px-8 py-6 border-b border-slate-50 bg-slate-50/30 flex items-start gap-5 md:gap-6 relative z-10">
                  <div className={`w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-gradient-to-br ${groupStyle.gradient} shadow-lg flex items-center justify-center text-white flex-shrink-0 mt-1`}>
                    {groupStyle.headerIcon}
                  </div>
                  <div className="flex-1">
                    <p className={`text-[10px] md:text-xs font-bold uppercase tracking-wider mb-1 ${groupStyle.text}`}>STATUS</p>
                    <h3 className="text-lg md:text-xl font-bold mb-1 leading-snug text-slate-800">{groupStyle.title}</h3>
                    <p className="text-xs md:text-sm text-slate-500 font-medium">
                      {groupQuizzes.length} Quiz{groupQuizzes.length === 1 ? '' : 'zes'}
                    </p>
                  </div>
                  {groupStatus === 'ELAPSED' && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 25 }}
                      className="flex-shrink-0"
                    >
                      <div className="w-10 h-10 md:w-12 md:h-12 rounded-xl bg-slate-400 shadow-lg shadow-slate-200 flex items-center justify-center">
                        <CheckCircle2 size={20} className="text-white" strokeWidth={2.5} />
                      </div>
                    </motion.div>
                  )}
                </div>

                <div className="px-4 md:px-6 py-4 space-y-2 relative z-10">
                  {groupQuizzes.map((q, qIdx) => {
                    const days = daysUntil(q.deadline);
                    const overdue = days < 0 && q.status !== 'ELAPSED';
                    const isLocked = q.status === 'PENDING';
                    const startsIn = daysUntil(q.date);
                    const isMenuOpen = menuOpenId === q.id;
                    const isPublishing = publishingId === q.id;

                    return (
                      <motion.div
                        key={q.id}
                        data-tour={qIdx === 0 ? 'quizzes-item' : undefined}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.1 + qIdx * 0.05 }}
                        className={`group/quiz flex items-start gap-4 p-3 md:p-4 rounded-xl border transition-all backdrop-blur-sm hover:bg-slate-50 border-transparent hover:border-slate-100 bg-white/50 ${
                          isLocked ? 'opacity-80' : ''
                        }`}
                      >
                        {/* Icon */}
                        <div
                          role="link"
                          tabIndex={0}
                          onClick={() => navigate(`/subjects/${subjectId}/quizzes/${q.id}`)}
                          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/subjects/${subjectId}/quizzes/${q.id}`); } }}
                          aria-label={`Open quiz: ${q.title}`}
                          className={`w-8 h-8 md:w-9 md:h-9 rounded-lg ${groupStyle.bg} ${groupStyle.text} flex items-center justify-center flex-shrink-0 mt-0.5 ${!isLocked && 'group-hover/quiz:scale-110'} transition-transform cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500`}
                        >
                          {isLocked ? <Lock size={16} strokeWidth={2.5} /> : <ClipboardList size={16} strokeWidth={2.5} />}
                        </div>

                        {/* Info */}
                        <div
                          role="link"
                          tabIndex={0}
                          className="flex-1 min-w-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg"
                          onClick={() => navigate(`/subjects/${subjectId}/quizzes/${q.id}`)}
                          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/subjects/${subjectId}/quizzes/${q.id}`); } }}
                          aria-label={`Open quiz: ${q.title}`}
                        >
                          <h4 className={`text-sm md:text-lg font-bold leading-snug whitespace-normal break-words ${
                            isLocked ? 'text-slate-400' : 'text-slate-700 group-hover/quiz:text-indigo-600'
                          }`}>
                            {q.title}
                          </h4>
                          <div className="mt-1">
                            <div className="hidden md:flex items-center flex-wrap gap-3 text-[10px] text-slate-400 font-medium">
                              <span className="flex items-center gap-1">
                                <Calendar size={10} />
                                Starts {fmtDate(q.date)} · {new Date(q.date).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                              </span>
                              <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                              <span className="flex items-center gap-1">
                                <CalendarX size={10} />
                                Due {fmtDate(q.deadline)}
                              </span>
                            </div>
                            <div className="md:hidden">
                              <MoreInfoPopover title={q.title}>
                                <p className="flex items-center gap-1.5">
                                  <Calendar size={12} /> Starts {fmtDate(q.date)} · {new Date(q.date).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                                </p>
                                <p className="flex items-center gap-1.5">
                                  <CalendarX size={12} /> Due {fmtDate(q.deadline)}
                                </p>
                              </MoreInfoPopover>
                            </div>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-1.5 self-center flex-shrink-0" onClick={e => e.stopPropagation()}>
                          {/* Status pill + dropdown */}
                          <div className="relative hidden sm:block" data-tour={qIdx === 0 ? 'quizzes-publish' : undefined}>
                            {(() => {
                              const isPublished = q.dbStatus === 'Published';
                              const pillStyle = isPublished
                                ? { bg: 'bg-emerald-50', text: 'text-emerald-700', ring: 'ring-emerald-200', label: 'Published', Icon: Eye }
                                : { bg: 'bg-slate-100',  text: 'text-slate-500',   ring: 'ring-slate-200',   label: 'Draft',     Icon: CircleDot };
                              const PillIcon = pillStyle.Icon;
                              return (
                                <>
                                  <button
                                    type="button"
                                    disabled={isPublishing}
                                    onClick={(e) => {
                                      if (isMenuOpen) {
                                        setMenuOpenId(null);
                                      } else {
                                        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                                        setMenuOpenUpward(rect.bottom + 220 > window.innerHeight);
                                        setMenuOpenId(q.id);
                                      }
                                    }}
                                    className={`flex items-center gap-1.5 h-8 pl-2.5 pr-2 rounded-full ring-1 ${pillStyle.bg} ${pillStyle.text} ${pillStyle.ring} text-[11px] font-bold transition-all ${
                                      isPublishing ? 'cursor-not-allowed opacity-70' : 'hover:brightness-95 active:scale-95'
                                    }`}
                                  >
                                    {isPublishing
                                      ? <Loader2 size={12} className="animate-spin" />
                                      : <PillIcon size={12} strokeWidth={2.5} />
                                    }
                                    <span className="hidden sm:inline">{pillStyle.label}</span>
                                    {!isPublishing && <ChevronDown size={12} strokeWidth={2.5} className={`transition-transform ${isMenuOpen ? 'rotate-180' : ''}`} />}
                                  </button>

                                  <AnimatePresence>
                                    {isMenuOpen && (
                                      <>
                                        <div className="fixed inset-0 z-30" onClick={() => setMenuOpenId(null)} />
                                        <motion.div
                                          initial={{ opacity: 0, y: menuOpenUpward ? 4 : -4, scale: 0.96 }}
                                          animate={{ opacity: 1, y: 0, scale: 1 }}
                                          exit={{ opacity: 0, y: menuOpenUpward ? 4 : -4, scale: 0.96 }}
                                          transition={{ duration: 0.12 }}
                                          className={`absolute right-0 z-40 w-52 bg-white rounded-2xl shadow-2xl ring-1 ring-slate-200 overflow-hidden ${menuOpenUpward ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]'}`}
                                          onClick={e => e.stopPropagation()}
                                        >
                                          <div className="p-1.5">
                                            <button
                                              type="button"
                                              onClick={() => { if (!isPublished) handleTogglePublish(q); else setMenuOpenId(null); }}
                                              className="w-full flex items-start gap-3 px-3 py-2.5 rounded-xl hover:bg-emerald-50 text-left"
                                            >
                                              <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center flex-shrink-0">
                                                <Eye size={14} strokeWidth={2.5} />
                                              </div>
                                              <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                  <p className="text-sm font-bold text-slate-800">Publish</p>
                                                  {isPublished && <Check size={12} className="text-emerald-600" strokeWidth={3} />}
                                                </div>
                                                <p className="text-[11px] text-slate-500 leading-tight">Visible to students</p>
                                              </div>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => { if (isPublished) handleTogglePublish(q); else setMenuOpenId(null); }}
                                              className="w-full flex items-start gap-3 px-3 py-2.5 rounded-xl hover:bg-amber-50 text-left"
                                            >
                                              <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center flex-shrink-0">
                                                <EyeOff size={14} strokeWidth={2.5} />
                                              </div>
                                              <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                  <p className="text-sm font-bold text-slate-800">Unpublish</p>
                                                  {!isPublished && <Check size={12} className="text-amber-600" strokeWidth={3} />}
                                                </div>
                                                <p className="text-[11px] text-slate-500 leading-tight">Hidden from students</p>
                                              </div>
                                            </button>
                                          </div>
                                        </motion.div>
                                      </>
                                    )}
                                  </AnimatePresence>
                                </>
                              );
                            })()}
                          </div>

                          <RowActionMenu
                            size="sm"
                            actions={[
                              {
                                icon: q.dbStatus === 'Published'
                                  ? <Eye size={13} strokeWidth={2.5} className="text-emerald-600" />
                                  : <CircleDot size={13} strokeWidth={2.5} className="text-slate-500" />,
                                label: q.dbStatus === 'Published' ? 'Status: Published' : 'Status: Draft',
                                submenu: [
                                  { icon: <Eye size={13} strokeWidth={2.5} className="text-emerald-600" />, label: 'Publish', onClick: () => { if (q.dbStatus !== 'Published') handleTogglePublish(q); } },
                                  { icon: <EyeOff size={13} strokeWidth={2.5} className="text-amber-600" />, label: 'Unpublish', onClick: () => { if (q.dbStatus === 'Published') handleTogglePublish(q); } },
                                ],
                              },
                              { icon: <Pencil size={13} strokeWidth={2.5} />, label: 'Edit', onClick: () => openEdit(q) },
                              { icon: <Trash2 size={13} strokeWidth={2.5} />, label: 'Delete', tone: 'danger', onClick: () => setDeleteTarget(q) },
                            ]}
                          />
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </motion.div>
            );
          }); })()}
        </div>
      )}

      {/* Add Quiz FAB */}
      <motion.button
        type="button"
        data-tour="quizzes-fab"
        onClick={openForm}
        aria-label="Create a new quiz"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 300, damping: 22 }}
        className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-gradient-to-br from-violet-600 to-violet-600 text-white shadow-2xl shadow-violet-400/40 flex items-center justify-center hover:shadow-violet-400/60 transition-shadow"
      >
        <Plus size={26} strokeWidth={3} />
      </motion.button>

      {/* Edit Quiz Modal */}
      <AnimatePresence>
        {editTarget && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setEditTarget(null)}
              className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              className="fixed inset-x-0 bottom-0 md:inset-0 md:m-auto md:max-w-lg md:h-fit z-50 bg-white rounded-t-3xl md:rounded-3xl shadow-2xl border border-slate-100 overflow-hidden"
            >
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 bg-gradient-to-br from-indigo-50/70 to-white">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-md shadow-indigo-200">
                    <Pencil size={16} strokeWidth={2.5} />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-indigo-600">Edit Quiz</p>
                    <h2 className="text-lg font-extrabold text-slate-900 truncate max-w-[220px]">{editTarget.title}</h2>
                  </div>
                </div>
                <button onClick={() => setEditTarget(null)} className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 transition-colors">
                  <X size={18} />
                </button>
              </div>

              <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                    <Type size={12} /> Title
                  </label>
                  <input
                    autoFocus
                    value={editDraft.title}
                    onChange={e => { setEditDraft(d => ({ ...d, title: e.target.value })); setEditError(null); }}
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                    <Type size={12} /> Description <span className="normal-case font-medium text-slate-400">(optional)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={editDraft.description}
                    onChange={e => setEditDraft(d => ({ ...d, description: e.target.value }))}
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors resize-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                      <CalendarClock size={12} /> Start Date
                    </label>
                    <input
                      type="date"
                      value={editDraft.startDate}
                      onChange={e => { setEditDraft(d => ({ ...d, startDate: e.target.value })); setEditError(null); }}
                      className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                      <Clock size={12} /> Start Time
                    </label>
                    <input
                      type="time"
                      value={editDraft.startTime}
                      onChange={e => { setEditDraft(d => ({ ...d, startTime: e.target.value })); setEditError(null); }}
                      className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                    <CalendarX size={12} /> Deadline Date
                  </label>
                  <input
                    type="date"
                    value={editDraft.deadlineDate}
                    min={editDraft.startDate || undefined}
                    onChange={e => { setEditDraft(d => ({ ...d, deadlineDate: e.target.value })); setEditError(null); }}
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                  />
                </div>
                {editError && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 ring-1 ring-rose-100 text-rose-700 text-xs font-medium">{editError}</div>
                )}
              </div>

              <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-end gap-2">
                <button onClick={() => setEditTarget(null)} className="h-10 px-4 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 transition-colors">
                  Cancel
                </button>
                <button
                  onClick={handleSaveEdit}
                  disabled={saving}
                  className="h-10 px-4 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white text-sm font-bold shadow-md shadow-indigo-200 inline-flex items-center gap-1.5 hover:shadow-lg transition-all disabled:opacity-60"
                >
                  {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} strokeWidth={3} />}
                  {saving ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Delete Confirmation */}
      <AnimatePresence>
        {deleteTarget && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setDeleteTarget(null)}
              className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 350, damping: 28 }}
              className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm h-fit z-50 bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden p-6"
            >
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-4">
                <Trash2 size={22} strokeWidth={2.5} />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900">Delete Quiz?</h3>
              <p className="text-sm text-slate-500 mt-1.5">
                <span className="font-bold text-slate-700">"{deleteTarget.title}"</span> and all its questions will be permanently removed. This cannot be undone.
              </p>
              <div className="flex gap-2 mt-6">
                <button
                  onClick={() => setDeleteTarget(null)}
                  className="flex-1 h-10 rounded-xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="flex-1 h-10 rounded-xl text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                >
                  {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} strokeWidth={2.5} />}
                  {deleting ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* New Quiz Modal */}
      <AnimatePresence>
        {formOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setFormOpen(false)}
              className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              className="fixed inset-x-0 bottom-0 md:inset-0 md:m-auto md:max-w-lg md:h-fit z-50 bg-white rounded-t-3xl md:rounded-3xl shadow-2xl border border-slate-100 overflow-hidden"
            >
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 bg-gradient-to-br from-violet-50/70 to-white">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-600 to-violet-600 text-white flex items-center justify-center shadow-md shadow-violet-200">
                    <ClipboardList size={18} strokeWidth={2.5} />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-violet-600">{subject.name}</p>
                    <h2 className="text-lg font-extrabold text-slate-900">New Quiz</h2>
                  </div>
                </div>
                <button
                  onClick={() => setFormOpen(false)}
                  className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 transition-colors"
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                    <Type size={12} /> Title
                  </label>
                  <input
                    autoFocus
                    value={draft.title}
                    onChange={e => { setDraft(d => ({ ...d, title: e.target.value })); setFormError(null); }}
                    placeholder="e.g. Unit 3 Mastery Quiz"
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-violet-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                    <Type size={12} /> Description <span className="normal-case font-medium text-slate-400">(optional)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={draft.description}
                    onChange={e => setDraft(d => ({ ...d, description: e.target.value }))}
                    placeholder="e.g. Covers chapters 4–6 on fractions and decimals"
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-violet-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                      <CalendarClock size={12} /> Start Date
                    </label>
                    <input
                      type="date"
                      value={draft.startDate}
                      onChange={e => { setDraft(d => ({ ...d, startDate: e.target.value })); setFormError(null); }}
                      className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-violet-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                      <Clock size={12} /> Start Time
                    </label>
                    <input
                      type="time"
                      value={draft.startTime}
                      onChange={e => { setDraft(d => ({ ...d, startTime: e.target.value })); setFormError(null); }}
                      className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-violet-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                    <CalendarX size={12} /> Deadline Date
                  </label>
                  <input
                    type="date"
                    value={draft.deadlineDate}
                    min={draft.startDate || undefined}
                    onChange={e => { setDraft(d => ({ ...d, deadlineDate: e.target.value })); setFormError(null); }}
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-violet-500 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">Students will see the quiz until 11:59 PM on this date.</p>
                </div>

                {formError && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 ring-1 ring-rose-100 text-rose-700 text-xs font-medium">
                    {formError}
                  </div>
                )}
              </div>

              <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-end gap-2">
                <button
                  onClick={() => setFormOpen(false)}
                  className="h-10 px-4 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreate}
                  disabled={creating}
                  className="h-10 px-4 rounded-2xl bg-gradient-to-br from-violet-600 to-violet-600 text-white text-sm font-bold shadow-md shadow-violet-200 inline-flex items-center gap-1.5 hover:shadow-lg transition-all disabled:opacity-60"
                >
                  {creating ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} strokeWidth={3} />}
                  {creating ? 'Creating…' : 'Create Quiz'}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
