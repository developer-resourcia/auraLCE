import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate, useParams } from 'react-router';
import { Chapter } from '../types';
import { ChapterFormModal } from './ChapterFormModal';
import { supabase } from '../../utils/supabase/client';
import { SkeletonChapterDetail } from './Skeleton';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { WALKTHROUGHS } from '../data/walkthroughs';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import { RowActionMenu } from './RowActionMenu';
import { ResourceAiModal } from './ResourceDetail';
import { buildPersonaPrompt, type Persona } from '../../utils/personaPromptBuilder';
import { scoreChapterContents } from '../utils/contentScore';
import {
  Pencil,
  Trash2,
  ArrowLeft,
  Target,
  ListChecks,
  Video,
  FileText,
  Clock,
  AlertTriangle,
  X,
  CircleDot,
  Eye,
  EyeOff,
  CalendarClock,
  Sparkles,
  Layers,
  Code2,
  HelpCircle,
  Info,
  BookOpen,
  Dumbbell,
  FolderOpen,
  Check,
  Bot,
  Plus,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Wand2,
} from 'lucide-react';


// A populated URL is any non-empty string across the slots contentLoader reads.
const hasUrl = (o: any): boolean =>
  ['url', 'r2Url', 'fileUrl'].some(k => typeof o?.[k] === 'string' && o[k].trim());

// Count the unique populated items inside a part's `contents` jsonb, per type.
// Mirrors contentLoader.lessonToSection's shape logic so the plan counts match
// what the player actually renders.
const countContents = (contents: any) => {
  const c = contents || {};

  const videos = (Array.isArray(c.videos) ? c.videos : []).filter(hasUrl).length;

  const readSource: any[] =
    Array.isArray(c.read) && c.read.length > 0
      ? c.read
      : Array.isArray(c.readSections) && c.readSections.length > 0
        ? c.readSections
        : c.readImage
          ? [{ url: c.readImage }]
          : [];
  const reads = readSource.filter(hasUrl).length;

  const embeds = (Array.isArray(c.embed) ? c.embed : []).filter(hasUrl).length;

  const practice = Array.isArray(c.practiceQuestions) ? c.practiceQuestions.length : 0;

  return { videos, reads, embeds, practice, total: videos + reads + embeds + practice };
};

export const ChapterPlanDetail: React.FC = () => {
  const { subjectId, unitId, chapterId } = useParams<{subjectId: string;
    unitId: string;
    chapterId: string;
  }>();
  const navigate = useNavigate();

  useWalkthrough(WALKTHROUGHS.chapterPlanDetail);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [contentsModalOpen, setContentsModalOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [, bump] = useState(0);
  const refresh = () => bump(n => n + 1);

  const [dbChapter, setDbChapter] = useState<Chapter | null>(null);
  const [dbUnitTitle, setDbUnitTitle] = useState<string | null>(null);
  const [dbSubjectName, setDbSubjectName] = useState<string | null>(null);
  const [dbGrade, setDbGrade] = useState<string | null>(null);
  const [dbContents, setDbContents] = useState<any>(null);
  const [loadingDb, setLoadingDb] = useState(false);

  // Autogenerate panel
  const [autogenOpen, setAutogenOpen] = useState(false);
  const [autogenJson, setAutogenJson] = useState('');
  const [autogenJsonErr, setAutogenJsonErr] = useState<string | null>(null);
  const [autogenDescription, setAutogenDescription] = useState('');
  const [autogenObjectives, setAutogenObjectives] = useState<string[]>(['']);
  const [autogenPrerequisites, setAutogenPrerequisites] = useState<string[]>(['']);
  const [autogenPersonaOpen, setAutogenPersonaOpen] = useState(false);
  const [autogenGenerating, setAutogenGenerating] = useState(false);
  const [autogenGenerateErr, setAutogenGenerateErr] = useState<string | null>(null);
  const [autogenSaving, setAutogenSaving] = useState(false);
  const [autogenSaveErr, setAutogenSaveErr] = useState<string | null>(null);
  const [autogenSaved, setAutogenSaved] = useState(false);
  const [autogenTab, setAutogenTab] = useState<'json' | 'render'>('json');

// Lessons (parts) and publish status from Supabase
  const [lessons, setLessons] = useState<Array<{
    id: string;
    part_title: string;
    description?: string;
    max_duration_minutes?: number;
    contents: any;
    order_index: number;
  }>>([]);
  const [publishInfo, setPublishInfo] = useState<{
    status: 'Published' | 'Scheduled' | 'Draft' | 'Unpublished';
    published_date?: string | null;
    scheduled_date?: string | null;
  } | null>(null);
  // The three sibling content sources (beyond coursework) that feed the
  // "Contents = X / 4" score.
  const [practiceQuestions, setPracticeQuestions] = useState<any[] | null>(null);
  const [practiceTimelimit, setPracticeTimelimit] = useState<number>(0);
  const [quizQuestions, setQuizQuestions] = useState<any[] | null>(null);
  const [resourceRows, setResourceRows] = useState<Array<{ content: any }>>([]);

  const loadChapter = useCallback(async () => {
    if (!chapterId) return;
    setLoadingDb(true);
    const [lessonsRes, publishRes, chapterRes, practiceRes, quizRes, resourcesRes] = await Promise.all([
      supabase
        .from('Aura_Lessons')
        .select('id, part_title, description, max_duration_minutes, contents, order_index')
        .eq('chapter_id', chapterId)
        .is('archived_at', null)
        .order('order_index', { ascending: true }),
      supabase
        .from('Published_Lessons')
        .select('status, published_date, scheduled_date')
        .eq('chapter_id', chapterId)
        .maybeSingle(),
      supabase
        .from('Aura_Chapters')
        .select(`
          id, title, description, objectives, prerequisites, contents,
          Units:Aura_Units!inner ( id, title, Subjects:Aura_Subjects!inner ( id, name, grade ) )
        `)
        .eq('id', chapterId)
        .maybeSingle(),
      supabase
        .from('Aura_Practice')
        .select('questions, timelimit')
        .eq('chapter_id', chapterId)
        .maybeSingle(),
      supabase
        .from('Aura_QuizBank')
        .select('questions')
        .eq('chapter_id', chapterId)
        .maybeSingle(),
      supabase
        .from('Aura_Resources')
        .select('content')
        .eq('chapter_id', chapterId),
    ]);
    if (!lessonsRes.error) setLessons(lessonsRes.data || []);
    if (!publishRes.error) setPublishInfo(publishRes.data as any);
    if (!practiceRes.error) {
      setPracticeQuestions(Array.isArray((practiceRes.data as any)?.questions) ? (practiceRes.data as any).questions : []);
      setPracticeTimelimit(typeof (practiceRes.data as any)?.timelimit === 'number' ? (practiceRes.data as any).timelimit : 0);
    }
    if (!quizRes.error) setQuizQuestions(Array.isArray((quizRes.data as any)?.questions) ? (quizRes.data as any).questions : []);
    if (!resourcesRes.error) setResourceRows((resourcesRes.data as any[]) || []);
    const data = chapterRes.data;
    if (data) {
      const u = (data as any).Units;
      const s = u?.Subjects;
      setDbChapter({
        id: data.id,
        title: data.title,
        description: data.description || undefined,
        objectives: Array.isArray((data as any).objectives) ? (data as any).objectives : [],
        prerequisites: Array.isArray((data as any).prerequisites) ? (data as any).prerequisites : [],
        videoUrl: '',
        slideContent: [],
        practiceQuestions: [],
        exerciseQuestions: [],
        isLocked: false,
        sections: [],
      });
      setDbContents((data as any).contents ?? null);
      setDbUnitTitle(u?.title ?? null);
      setDbSubjectName(s?.name ?? null);
      setDbGrade(s?.grade ?? null);
    }
    setLoadingDb(false);
  }, [chapterId]);

  useEffect(() => { loadChapter(); }, [loadChapter]);

  const slow = useSlowLoad(loadingDb);
  if (loadingDb && slow) {
    return <SlowLoadFallback onRetry={loadChapter} />;
  }

  const chapter = dbChapter;
  const unit = dbUnitTitle ? { id: unitId!, title: dbUnitTitle, chapters: [] as Chapter[], isLocked: false } : null;
  const subject = dbSubjectName ? { id: subjectId!, name: dbSubjectName, units: [] as any[] } as any : null;

  const parseAutogenJson = (raw: string) => {
    setAutogenJsonErr(null);
    if (!raw.trim()) return;
    let parsed: any;
    try { parsed = JSON.parse(raw.trim()); } catch {
      setAutogenJsonErr('Invalid JSON');
      return;
    }
    if (typeof parsed !== 'object' || Array.isArray(parsed) || !parsed) {
      setAutogenJsonErr('Expected a JSON object');
      return;
    }
    if (typeof parsed.description === 'string') setAutogenDescription(parsed.description);
    if (Array.isArray(parsed.objectives)) {
      const items = parsed.objectives.map((o: unknown) => String(o ?? '')).filter(Boolean);
      setAutogenObjectives(items.length ? items : ['']);
    }
    if (Array.isArray(parsed.prerequisites)) {
      const items = parsed.prerequisites.map((p: unknown) => String(p ?? '')).filter(Boolean);
      setAutogenPrerequisites(items.length ? items : ['']);
    }
  };

  const handleAutogenSave = async () => {
    if (!chapter) return;
    setAutogenSaving(true);
    setAutogenSaveErr(null);
    setAutogenSaved(false);
    const { error } = await supabase
      .from('Aura_Chapters')
      .update({
        description: autogenDescription.trim() || null,
        objectives: autogenObjectives.map(o => o.trim()).filter(Boolean),
        prerequisites: autogenPrerequisites.map(p => p.trim()).filter(Boolean),
        updated_at: new Date().toISOString(),
      })
      .eq('id', chapter.id);
    if (error) {
      setAutogenSaveErr(error.message);
    } else {
      setAutogenSaved(true);
      await loadChapter();
      setTimeout(() => { setAutogenSaved(false); setAutogenOpen(false); }, 1200);
    }
    setAutogenSaving(false);
  };

  const handleEditSubmit = async (updated: Chapter) => {
    if (!chapter) return;
    const { error } = await supabase
      .from('Aura_Chapters')
      .update({
        title: updated.title,
        description: updated.description || null,
        objectives: updated.objectives || [],
        prerequisites: updated.prerequisites || [],
      })
      .eq('id', chapter.id);
    if (error) return;
    setDbChapter({ ...chapter, ...updated });
    setEditOpen(false);
    refresh();
  };

  if (loadingDb) {
    return <SkeletonChapterDetail partsCount={4} goalsCount={4} />;
  }

  if (!subject || !unit || !chapter) {
    return <div className="p-8 text-center text-slate-500">Chapter not found</div>;
  }

  const sections = chapter.sections ?? [];
  const totalSteps = sections.reduce((acc, s) => acc + (s.steps?.length ?? 0), 0);
  const totalVideos = sections.reduce(
    (acc, s) => acc + (s.steps?.filter(st => st.type === 'VIDEO').length ?? 0),
    0,
  );
  const totalReads = sections.reduce(
    (acc, s) => acc + (s.steps?.filter(st => st.type === 'READ').length ?? 0),
    0,
  );
  const totalQuestions = sections.reduce((acc, s) => {
    return (
      acc +
      (s.steps?.reduce((a, st) => a + ((st as any).questions?.length ?? 0), 0) ?? 0)
    );
  }, 0);
  const totalDuration = sections.reduce((acc, s) => acc + (s.maxDurationMins ?? 0), 0);

  // Stats derived from Lessons table
  const lessonParts = lessons.length;
  const contentScore = scoreChapterContents({
    lessons,
    practiceQuestions,
    resources: resourceRows,
    quizQuestions,
  });
  // Duration maps to the content check: only content types that PASSED (scored 1)
  // contribute their duration.
  //   Coursework → sum of Aura_Lessons.max_duration_minutes
  //   Practice   → Aura_Practice.timelimit
  //   Quizzes    → fixed 30 min
  //   Resources  → fixed 30 min
  const courseworkDuration = lessons.reduce((acc, l) => acc + (l.max_duration_minutes ?? 0), 0);
  const lessonDuration =
    (contentScore.coursework ? courseworkDuration : 0) +
    (contentScore.practice ? practiceTimelimit : 0) +
    (contentScore.quizzes ? 30 : 0) +
    (contentScore.resources ? 30 : 0);
  const publishStatus = publishInfo?.status ?? 'Draft';

  const hasContent = sections.length > 0;
  const status: 'pending' | 'published' | 'unpublished' | 'scheduled' = !hasContent
    ? 'pending'
    : chapter.publishStatus ?? 'unpublished';

  const statusMeta = {
    pending:     { bg: 'bg-slate-100',  text: 'text-slate-600',   label: 'Pending',     Icon: CircleDot },
    published:   { bg: 'bg-emerald-50', text: 'text-emerald-700', label: 'Published',   Icon: Eye },
    unpublished: { bg: 'bg-amber-50',   text: 'text-amber-700',   label: 'Unpublished', Icon: EyeOff },
    scheduled:   { bg: 'bg-indigo-50',  text: 'text-indigo-600',  label: 'Scheduled',   Icon: CalendarClock },
  }[status];

  const handleDelete = async () => {
    const { error } = await supabase.from('Aura_Chapters').delete().eq('id', chapter.id);
    if (error) return;
    navigate(`/subjects/${subjectId}/plan`);
  };

return (
    <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 md:py-8 pb-32">
<motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="relative bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden"
      >
        <div className="absolute top-0 right-0 w-48 h-48 bg-gradient-to-br from-indigo-500/10 to-violet-500/5 rounded-bl-[5rem] pointer-events-none" />

        <div data-tour="plan-header" className="relative p-6 md:p-8 border-b border-slate-100">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-start gap-4 flex-1 min-w-0">
              <div className="w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-indigo-200 flex-shrink-0">
                <span className="font-black text-xl">{chapter.title.charAt(0).toUpperCase()}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="hidden md:block text-[11px] font-bold uppercase tracking-[0.08em] text-indigo-600 mb-1">
                  {subject.name} · {unit.title}
                </p>
                <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight mb-2 break-words">
                  {chapter.title}
                </h1>
              </div>
            </div>

            <div className="hidden md:flex items-center gap-2 flex-shrink-0">
              <button
                onClick={() => {
                  setAutogenDescription(chapter.description ?? '');
                  setAutogenObjectives(chapter.objectives?.length ? [...chapter.objectives] : ['']);
                  setAutogenPrerequisites(chapter.prerequisites?.length ? [...chapter.prerequisites] : ['']);
                  setAutogenJson('');
                  setAutogenJsonErr(null);
                  setAutogenGenerateErr(null);
                  setAutogenSaveErr(null);
                  setAutogenSaved(false);
                  setAutogenTab('json');
                  setAutogenOpen(true);
                }}
                aria-label="Autogenerate"
                title="Autogenerate description, objectives & prerequisites"
                className="w-11 h-11 rounded-2xl bg-violet-50 text-violet-600 flex items-center justify-center ring-1 ring-violet-100 hover:bg-violet-100 active:scale-95 transition-all"
              >
                <Wand2 size={16} strokeWidth={2.5} />
              </button>
              <button
                onClick={() => setEditOpen(true)}
                aria-label="Edit chapter"
                title="Edit chapter"
                className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-indigo-200 hover:shadow-xl active:scale-95 transition-all"
              >
                <Pencil size={16} strokeWidth={2.5} />
              </button>
              <button
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete chapter"
                title="Delete chapter"
                className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center ring-1 ring-rose-100 hover:bg-rose-100 active:scale-95 transition-all"
              >
                <Trash2 size={16} strokeWidth={2.5} />
              </button>
            </div>
            <RowActionMenu
              mobileOnly
              actions={[
                { icon: <Wand2 size={16} strokeWidth={2.5} />, label: 'Autogenerate', onClick: () => {
                  setAutogenDescription(chapter.description ?? '');
                  setAutogenObjectives(chapter.objectives?.length ? [...chapter.objectives] : ['']);
                  setAutogenPrerequisites(chapter.prerequisites?.length ? [...chapter.prerequisites] : ['']);
                  setAutogenJson('');
                  setAutogenJsonErr(null);
                  setAutogenGenerateErr(null);
                  setAutogenSaveErr(null);
                  setAutogenSaved(false);
                  setAutogenTab('json');
                  setAutogenOpen(true);
                }},
                { icon: <Pencil size={16} strokeWidth={2.5} />, label: 'Edit chapter', onClick: () => setEditOpen(true) },
                { icon: <Trash2 size={16} strokeWidth={2.5} />, label: 'Delete chapter', tone: 'danger', onClick: () => setConfirmDelete(true) },
              ]}
            />
          </div>

          {chapter.description && (
            <p className="mt-5 text-sm md:text-base text-slate-600 leading-relaxed">{chapter.description}</p>
          )}
        </div>

        <div data-tour="plan-stats" className="px-5 md:px-8 py-5 md:py-6 border-b border-slate-100">
          <div className="w-full px-5 md:px-8 py-5 md:py-6 rounded-3xl bg-gradient-to-b from-indigo-50/60 via-white to-transparent ring-1 ring-indigo-100/70">
            <div className="inline-flex items-center gap-1.5 h-6 pl-1 pr-3 mb-4 rounded-full bg-indigo-100 ring-1 ring-indigo-200/70 text-indigo-600">
              <span className="w-5 h-5 rounded-full bg-white/70 flex items-center justify-center">
                <Sparkles size={11} strokeWidth={2.75} />
              </span>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em]">Chapter at a glance</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 md:gap-3 max-w-3xl mx-auto">
              {[
                { label: 'Parts',     value: lessonParts,          Icon: ListChecks, tone: 'text-indigo-600 bg-indigo-50 ring-indigo-100', onClick: undefined as undefined | (() => void) },
                { label: 'Contents',  value: `${contentScore.score} / 4`, Icon: Layers, tone: 'text-violet-600 bg-violet-50 ring-violet-100', onClick: () => setContentsModalOpen(true) },
                { label: 'Duration',  value: `${lessonDuration}m`, Icon: Clock,      tone: 'text-emerald-600 bg-emerald-50 ring-emerald-100', onClick: undefined },
                { label: 'Status',    value: contentScore.score === 4 ? 'Ready' : 'Draft',
                  Icon: contentScore.score === 4 ? CheckCircle2 : CircleDot,
                  tone: contentScore.score === 4 ? 'text-emerald-600 bg-emerald-50 ring-emerald-100' : 'text-slate-600 bg-slate-50 ring-slate-100',
                  onClick: undefined },
              ].map((stat) => {
                const Tag: any = stat.onClick ? 'button' : 'div';
                return (
                <Tag
                  key={stat.label}
                  {...(stat.onClick
                    ? { onClick: stat.onClick, type: 'button', title: 'See what has been completed', 'aria-label': 'Contents breakdown' }
                    : {})}
                  className={`group relative flex flex-col items-center justify-center gap-1.5 px-3 py-3 rounded-2xl bg-white border shadow-sm shadow-slate-200/40 hover:-translate-y-0.5 hover:shadow-md hover:shadow-slate-200/60 transition-all ${
                    stat.onClick ? 'border-violet-200/80 hover:border-violet-300 cursor-pointer' : 'border-slate-200/80'
                  }`}
                >
                  {stat.onClick && (
                    <span className="absolute top-2 right-2 text-violet-400 group-hover:text-violet-600 transition-colors">
                      <Info size={13} strokeWidth={2.5} />
                    </span>
                  )}
                  <span className={`w-9 h-9 rounded-xl flex items-center justify-center ring-1 ${stat.tone} group-hover:scale-105 transition-transform`}>
                    <stat.Icon size={15} strokeWidth={2.5} />
                  </span>
                  <span className="text-xl font-extrabold text-slate-900 leading-none tabular-nums">{stat.value}</span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">{stat.label}</span>
                </Tag>
                );
              })}
            </div>
          </div>
        </div>

        <div className="relative p-6 md:p-8 flex flex-col gap-4">
          {chapter.objectives && chapter.objectives.length > 0 && (
            <div className="w-full px-5 md:px-8 py-5 md:py-6 rounded-3xl bg-gradient-to-b from-indigo-50/60 via-white to-transparent ring-1 ring-indigo-100/70">
              <div className="inline-flex items-center gap-1.5 h-6 pl-1 pr-3 mb-4 rounded-full bg-indigo-100 ring-1 ring-indigo-200/70 text-indigo-600">
                <span className="w-5 h-5 rounded-full bg-white/70 flex items-center justify-center">
                  <Target size={11} strokeWidth={2.75} />
                </span>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em]">Learning Goals</p>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 md:gap-3 max-w-3xl mx-auto">
                {chapter.objectives.map((obj, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-3 px-4 py-3 rounded-2xl bg-white border border-slate-200/80 shadow-sm shadow-slate-200/40 hover:-translate-y-0.5 hover:shadow-md hover:shadow-slate-200/60 transition-all"
                  >
                    <span className="mt-0.5 w-6 h-6 rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100 flex items-center justify-center text-[11px] font-black flex-shrink-0 tabular-nums">
                      {i + 1}
                    </span>
                    <span className="text-sm text-slate-700 leading-relaxed">{obj}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {chapter.prerequisites && chapter.prerequisites.length > 0 && (
            <div className="w-full px-5 md:px-8 py-5 md:py-6 rounded-3xl bg-gradient-to-b from-violet-50/60 via-white to-transparent ring-1 ring-violet-100/70">
              <div className="inline-flex items-center gap-1.5 h-6 pl-1 pr-3 mb-4 rounded-full bg-violet-100 ring-1 ring-violet-200/70 text-violet-600">
                <span className="w-5 h-5 rounded-full bg-white/70 flex items-center justify-center">
                  <ListChecks size={11} strokeWidth={2.75} />
                </span>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em]">Prerequisites</p>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 md:gap-3 max-w-3xl mx-auto">
                {chapter.prerequisites.map((pre, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-3 px-4 py-3 rounded-2xl bg-white border border-slate-200/80 shadow-sm shadow-slate-200/40 hover:-translate-y-0.5 hover:shadow-md hover:shadow-slate-200/60 transition-all"
                  >
                    <span className="mt-0.5 w-6 h-6 rounded-lg bg-violet-50 text-violet-600 ring-1 ring-violet-100 flex items-center justify-center text-[11px] font-black flex-shrink-0 tabular-nums">
                      {i + 1}
                    </span>
                    <span className="text-sm text-slate-700 leading-relaxed">{pre}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {lessons.length > 0 && (
          <div data-tour="plan-parts" className="relative px-6 md:px-8 pb-8">
            <div className="w-full px-5 md:px-8 py-5 md:py-6 rounded-3xl bg-gradient-to-b from-indigo-50/60 via-white to-transparent ring-1 ring-indigo-100/70">
              <div className="inline-flex items-center gap-1.5 h-6 pl-1 pr-3 mb-4 rounded-full bg-indigo-100 ring-1 ring-indigo-200/70 text-indigo-600">
                <span className="w-5 h-5 rounded-full bg-white/70 flex items-center justify-center">
                  <Layers size={11} strokeWidth={2.75} />
                </span>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em]">Parts</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 md:gap-3 max-w-3xl mx-auto">
                {lessons.map((lesson, i) => {
                  const counts = countContents(lesson.contents);
                  const breakdown: { key: string; count: number; Icon: typeof Video; tone: string }[] = [
                    { key: 'video', count: counts.videos, Icon: Video, tone: 'text-rose-600 bg-rose-50 ring-rose-100' },
                    { key: 'read', count: counts.reads, Icon: FileText, tone: 'text-amber-600 bg-amber-50 ring-amber-100' },
                    { key: 'embed', count: counts.embeds, Icon: Code2, tone: 'text-sky-600 bg-sky-50 ring-sky-100' },
                    { key: 'practice', count: counts.practice, Icon: HelpCircle, tone: 'text-emerald-600 bg-emerald-50 ring-emerald-100' },
                  ].filter(b => b.count > 0);
                  return (
                    <div
                      key={lesson.id}
                      className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-white border border-slate-200/80 shadow-sm shadow-slate-200/40 hover:-translate-y-0.5 hover:shadow-md hover:shadow-slate-200/60 transition-all"
                    >
                      <span className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100 flex items-center justify-center font-black text-sm flex-shrink-0 tabular-nums">
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-slate-800 truncate">{lesson.part_title}</p>
                        {breakdown.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            {breakdown.map(({ key, count, Icon, tone }) => (
                              <span
                                key={key}
                                className={`inline-flex items-center gap-1 h-5 pl-1 pr-2 rounded-full ring-1 text-[11px] font-bold tabular-nums ${tone}`}
                              >
                                <Icon size={11} strokeWidth={2.75} />
                                {count}
                              </span>
                            ))}
                            {lesson.max_duration_minutes ? (
                              <span className="inline-flex items-center gap-1 h-5 pl-1 pr-2 rounded-full ring-1 text-[11px] font-bold tabular-nums text-slate-500 bg-slate-50 ring-slate-100">
                                <Clock size={11} strokeWidth={2.75} />
                                {lesson.max_duration_minutes}m
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 mt-0.5">
                            No content yet
                            {lesson.max_duration_minutes ? ` · ${lesson.max_duration_minutes} min` : ''}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </motion.div>

      <AnimatePresence>
        {contentsModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-6"
            onClick={() => setContentsModalOpen(false)}
          >
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              onClick={e => e.stopPropagation()}
              className="bg-white w-full md:max-w-md rounded-t-[2rem] md:rounded-[2rem] shadow-2xl overflow-hidden"
            >
              <div className="flex items-start justify-between gap-3 p-6 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-violet-100 text-violet-600 flex items-center justify-center">
                    <Layers size={20} strokeWidth={2.5} />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-violet-600">CONTENTS</p>
                    <h3 className="text-xl font-bold text-slate-800">{contentScore.score} of 4 completed</h3>
                  </div>
                </div>
                <button
                  onClick={() => setContentsModalOpen(false)}
                  className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 flex-shrink-0"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="p-6 space-y-2.5">
                <p className="text-xs text-slate-500 mb-1">
                  A type counts only when every item stored in it is fully complete.
                </p>
                {[
                  { label: 'Coursework', hint: 'Videos, reads, embeds & practice', Icon: BookOpen, done: contentScore.coursework, mins: courseworkDuration },
                  { label: 'Practice zone', hint: 'Practice questions', Icon: Dumbbell, done: contentScore.practice, mins: practiceTimelimit },
                  { label: 'Resources', hint: 'Learning cartridges', Icon: FolderOpen, done: contentScore.resources, mins: 30 },
                  { label: 'Quizzes', hint: 'Quiz bank questions', Icon: HelpCircle, done: contentScore.quizzes, mins: 30 },
                ].map(({ label, hint, Icon, done, mins }) => (
                  <div
                    key={label}
                    className={`flex items-center gap-3 px-4 py-3 rounded-2xl border transition-colors ${
                      done ? 'bg-emerald-50/60 border-emerald-200/70' : 'bg-slate-50/70 border-slate-200/70'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center ring-1 flex-shrink-0 ${
                        done ? 'bg-emerald-100 text-emerald-600 ring-emerald-200' : 'bg-white text-slate-400 ring-slate-200'
                      }`}
                    >
                      <Icon size={16} strokeWidth={2.5} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className={`font-bold ${done ? 'text-slate-800' : 'text-slate-500'}`}>{label}</p>
                      <p className="text-xs text-slate-400">
                        {hint}
                        {done && mins > 0 ? ` · ${mins} min` : ''}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 h-6 pl-1.5 pr-2.5 rounded-full text-[11px] font-bold flex-shrink-0 ${
                        done ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200/70 text-slate-500'
                      }`}
                    >
                      {done ? <><Check size={12} strokeWidth={3} /> Done</> : 'Incomplete'}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-6"
            onClick={() => setConfirmDelete(false)}
          >
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              onClick={e => e.stopPropagation()}
              className="bg-white w-full md:max-w-md rounded-t-[2rem] md:rounded-[2rem] shadow-2xl overflow-hidden"
            >
              <div className="flex items-start justify-between gap-3 p-6 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
                    <AlertTriangle size={20} strokeWidth={2.5} />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-rose-600">DELETE CHAPTER</p>
                    <h3 className="text-xl font-bold text-slate-800">Are you sure?</h3>
                  </div>
                </div>
                <button
                  onClick={() => setConfirmDelete(false)}
                  className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 flex-shrink-0"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="p-6">
                <p className="text-sm text-slate-600">
                  <span className="font-bold text-slate-800">{chapter.title}</span> will be removed from
                  <span className="font-bold text-slate-800"> {unit.title}</span>. This cannot be undone.
                </p>
              </div>
              <div className="flex items-center justify-end gap-3 p-6 border-t border-slate-100 bg-slate-50/50">
                <button
                  onClick={() => setConfirmDelete(false)}
                  className="h-11 px-5 rounded-2xl font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  className="h-11 px-6 rounded-2xl bg-rose-600 text-white font-bold shadow-lg shadow-rose-200 hover:bg-rose-700 active:scale-95 transition-all"
                >
                  Delete chapter
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ChapterFormModal
        open={editOpen}
        unitTitle={unit.title}
        initialChapter={chapter}
        onClose={() => setEditOpen(false)}
        onSubmit={handleEditSubmit}
      />

      {/* ── Autogenerate side panel ── */}
      <AnimatePresence>
        {autogenOpen && (
          <>
            {/* backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm"
              onClick={() => setAutogenOpen(false)}
            />
            {/* panel */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-[480px] bg-white shadow-2xl flex flex-col"
            >
              {/* header */}
              <div className="flex items-center justify-between gap-3 px-6 py-5 border-b border-slate-100 flex-shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-violet-100 text-violet-600 flex items-center justify-center">
                    <Wand2 size={16} strokeWidth={2.5} />
                  </div>
                  <h2 className="text-lg font-bold text-slate-800">Autogenerate</h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setAutogenPersonaOpen(true)}
                    disabled={autogenGenerating}
                    aria-label="Generate with Persona"
                    title="Generate with Persona"
                    className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-violet-200 hover:shadow-lg active:scale-95 disabled:opacity-60 transition-all"
                  >
                    {autogenGenerating
                      ? <Loader2 size={15} className="animate-spin" />
                      : <Bot size={15} strokeWidth={2.5} />}
                  </button>
                  <button
                    onClick={() => setAutogenOpen(false)}
                    className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* tabs */}
              <div className="flex-shrink-0 flex items-center gap-1 px-6 pt-4 pb-0">
                {(['json', 'render'] as const).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setAutogenTab(tab)}
                    className={`h-8 px-4 rounded-lg text-xs font-bold transition-colors ${
                      autogenTab === tab
                        ? 'bg-violet-100 text-violet-700'
                        : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tab === 'json' ? 'JSON' : 'Render'}
                  </button>
                ))}
              </div>

              {autogenGenerateErr && (
                <div className="flex-shrink-0 flex items-start gap-2 text-rose-600 text-xs font-medium px-6 pt-3">
                  <AlertCircle size={13} className="mt-0.5 flex-shrink-0" />
                  {autogenGenerateErr}
                </div>
              )}

              {/* JSON tab */}
              {autogenTab === 'json' && (
                <div className="flex-1 flex flex-col px-6 py-4 min-h-0">
                  <textarea
                    value={autogenJson}
                    onChange={e => {
                      setAutogenJson(e.target.value);
                      parseAutogenJson(e.target.value);
                    }}
                    spellCheck={false}
                    placeholder={'{\n  "description": "...",\n  "objectives": ["...", "..."],\n  "prerequisites": ["..."]\n}'}
                    className="flex-1 w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50 outline-none text-xs font-mono text-slate-700 focus:border-violet-400 focus:ring-2 focus:ring-violet-100 resize-none transition-all"
                  />
                  {autogenJsonErr && (
                    <p className="mt-1.5 text-[11px] text-rose-500 font-medium flex items-center gap-1 flex-shrink-0">
                      <AlertCircle size={11} /> {autogenJsonErr}
                    </p>
                  )}
                </div>
              )}

              {/* Render tab */}
              {autogenTab === 'render' && (
                <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
                  {/* Description */}
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Description</p>
                    <textarea
                      value={autogenDescription}
                      onChange={e => setAutogenDescription(e.target.value)}
                      rows={4}
                      placeholder="What is this chapter about?"
                      className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-white outline-none text-sm text-slate-800 focus:border-violet-400 focus:ring-2 focus:ring-violet-100 resize-none transition-all"
                    />
                  </div>

                  {/* Objectives */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <Target size={13} strokeWidth={2.5} className="text-emerald-500" />
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">What You'll Learn</p>
                    </div>
                    <div className="space-y-2">
                      {autogenObjectives.map((obj, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <span className="text-xs font-bold text-emerald-500 w-5 flex-shrink-0">{i + 1}.</span>
                          <input
                            value={obj}
                            onChange={e => {
                              const next = [...autogenObjectives];
                              next[i] = e.target.value;
                              setAutogenObjectives(next);
                            }}
                            placeholder="You will be able to…"
                            className="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-white outline-none text-sm text-slate-800 focus:border-violet-400 transition-colors"
                          />
                          <button
                            onClick={() => setAutogenObjectives(autogenObjectives.filter((_, idx) => idx !== i))}
                            className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 flex items-center justify-center flex-shrink-0"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ))}
                      <button
                        onClick={() => setAutogenObjectives([...autogenObjectives, ''])}
                        className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 hover:text-emerald-700 mt-1"
                      >
                        <Plus size={13} strokeWidth={3} /> Add objective
                      </button>
                    </div>
                  </div>

                  {/* Prerequisites */}
                  <div className="pb-4">
                    <div className="flex items-center gap-2 mb-2">
                      <ListChecks size={13} strokeWidth={2.5} className="text-amber-500" />
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">What You Should Know Already</p>
                    </div>
                    <div className="space-y-2">
                      {autogenPrerequisites.map((pre, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <span className="text-xs font-bold text-amber-500 w-5 flex-shrink-0">{i + 1}.</span>
                          <input
                            value={pre}
                            onChange={e => {
                              const next = [...autogenPrerequisites];
                              next[i] = e.target.value;
                              setAutogenPrerequisites(next);
                            }}
                            placeholder="e.g. I know that…"
                            className="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-white outline-none text-sm text-slate-800 focus:border-violet-400 transition-colors"
                          />
                          <button
                            onClick={() => setAutogenPrerequisites(autogenPrerequisites.filter((_, idx) => idx !== i))}
                            className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 flex items-center justify-center flex-shrink-0"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ))}
                      <button
                        onClick={() => setAutogenPrerequisites([...autogenPrerequisites, ''])}
                        className="flex items-center gap-1.5 text-xs font-bold text-amber-600 hover:text-amber-700 mt-1"
                      >
                        <Plus size={13} strokeWidth={3} /> Add prerequisite
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* footer */}
              <div className="flex-shrink-0 px-6 py-4 border-t border-slate-100 bg-white flex items-center justify-between gap-3">
                <button
                  onClick={() => setAutogenOpen(false)}
                  className="h-10 px-4 rounded-xl font-bold text-sm text-slate-500 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                {autogenSaveErr && (
                  <p className="text-xs text-rose-500 font-medium flex-1 text-center">{autogenSaveErr}</p>
                )}
                <button
                  onClick={handleAutogenSave}
                  disabled={autogenSaving || autogenSaved}
                  className="h-10 px-5 rounded-xl font-bold text-sm flex items-center gap-2 bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-md shadow-violet-200 hover:shadow-lg active:scale-95 disabled:opacity-60 transition-all"
                >
                  {autogenSaved
                    ? <><CheckCircle2 size={15} /> Saved!</>
                    : autogenSaving
                    ? <><Loader2 size={15} className="animate-spin" /> Saving…</>
                    : 'Save Changes'}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Persona picker — opened from within the autogen panel */}
      <ResourceAiModal
        open={autogenPersonaOpen}
        onClose={() => setAutogenPersonaOpen(false)}
        generating={autogenGenerating}
        chapterInfo={{
          title: chapter.title,
          description: chapter.description ?? '',
          objectives: Array.isArray(chapter.objectives) ? chapter.objectives : [],
          prerequisites: Array.isArray(chapter.prerequisites) ? chapter.prerequisites : [],
          unitTitle: unit.title,
          subjectName: subject.name,
          grade: dbGrade,
          extraContent: dbContents ? JSON.stringify(dbContents) : null,
        }}
        onGenerate={async (persona: Persona, nationality: string) => {
          setAutogenPersonaOpen(false);
          setAutogenGenerating(true);
          setAutogenGenerateErr(null);
          try {
            const chapterInfoForPrompt = {
              title: chapter.title,
              description: chapter.description ?? '',
              objectives: Array.isArray(chapter.objectives) ? chapter.objectives : [],
              prerequisites: Array.isArray(chapter.prerequisites) ? chapter.prerequisites : [],
              unitTitle: unit.title,
              subjectName: subject.name,
              grade: dbGrade,
              extraContent: dbContents ? JSON.stringify(dbContents) : null,
            };
            const prompt = buildPersonaPrompt(persona, nationality, 0, chapterInfoForPrompt);
            const { data, error } = await supabase.functions.invoke('gemini-chat', { body: { prompt } });
            if (error) throw new Error(error.message ?? 'gemini-chat invocation failed');
            const raw: string = data?.response ?? data?.text ?? '';
            if (!raw) throw new Error('AI returned an empty response.');
            const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
            const s = cleaned.indexOf('{');
            const e = cleaned.lastIndexOf('}');
            if (s === -1 || e === -1) throw new Error('No valid JSON in AI response.');
            const prettyJson = JSON.stringify(JSON.parse(cleaned.slice(s, e + 1)), null, 2);
            setAutogenJson(prettyJson);
            parseAutogenJson(prettyJson);
            setAutogenTab('render');
          } catch (err: any) {
            setAutogenGenerateErr(err?.message ?? 'Generation failed');
          }
          setAutogenGenerating(false);
        }}
      />

    </div>
  );
};
