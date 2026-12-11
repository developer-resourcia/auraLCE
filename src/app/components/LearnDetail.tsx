import React, { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useParams, useNavigate, useOutletContext, useSearchParams } from 'react-router';
import { Unit, Chapter, Section, SectionStep, Question, Subject } from '../data/mockData';
import { loadChapterContext, loadLessonsAsSections } from '../utils/contentLoader';
import {
  Play,
  FileText,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  Check,
  CheckCircle,
  Lock,
  Sparkles,
  X,
  Rocket,
  PartyPopper,
  Trophy,
  ExternalLink,
  Target,
  ArrowRight,
  AlertTriangle,
  ChevronDown,
  MousePointer2,
  Maximize,
  Minimize,
  RotateCcw,
  Pause,
  Volume2,
  VolumeX,
  Gauge,
  Unlock,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import {
  recordPartCompletion,
  upsertStepProgress,
  loadChapterProgress,
  loadLessonLastActivity,
  saveLessonLastActivity,
  clearLessonLastActivity,
  type PartProgress,
  type StepProgress,
} from '../utils/lessonProgress';
import { RouterContextType } from '../types/routerContext';
import { useSlowLoad, SlowLoadFallback, ErrorFallback } from './LoadingFallback';
import { QuestionImage } from './QuestionImage';
import { renderQuestionText } from '../utils/questionText';

// ---------------------------------------------------------------------------
// Step derivation
// ---------------------------------------------------------------------------

const CHECKPOINT_CHUNK = 3;

const ForwardCursor: React.FC<{ tone?: 'indigo' | 'amber' | 'emerald' }> = ({ tone = 'indigo' }) => {
  const color = tone === 'amber' ? 'text-amber-500' : tone === 'emerald' ? 'text-emerald-500' : 'text-indigo-500';
  return (
    <motion.span
      aria-hidden
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: [0, 6, 0] }}
      transition={{ opacity: { duration: 0.3 }, y: { duration: 1.2, repeat: Infinity, ease: 'easeInOut' } }}
      style={{ transform: 'rotate(180deg)' }}
      className={`absolute left-1/2 -bottom-7 -translate-x-[20%] ${color} drop-shadow-lg pointer-events-none`}
    >
      <MousePointer2 size={36} strokeWidth={2.5} fill="currentColor" />
    </motion.span>
  );
};

// Auto-derive steps when a section has no authored `steps`. Splits the
// section's practiceQuestions across the available content steps as
// checkpoint questions, with the remainder forming the final PRACTICE step.
const deriveStepsForSection = (section: Section): SectionStep[] => {
  if (section.steps && section.steps.length > 0) return section.steps;

  const steps: SectionStep[] = [];
  const pool = [...(section.practiceQuestions ?? [])];
  const take = (n: number) => pool.splice(0, n);

  if (section.videoUrl || section.videoLocalPath) {
    steps.push({
      type: 'VIDEO',
      title: 'Watch the lesson',
      videoUrl: section.videoUrl,
      videoLocalPath: section.videoLocalPath,
      questions: take(CHECKPOINT_CHUNK),
    });
  }
  if (section.pdfUrl || section.pdfLocalPath || section.readContent) {
    steps.push({
      type: 'READ',
      title: 'Read the slides',
      pdfUrl: section.pdfUrl,
      pdfLocalPath: section.pdfLocalPath,
      content: section.readContent,
      questions: take(CHECKPOINT_CHUNK),
    });
  }
  if (pool.length > 0) {
    steps.push({
      type: 'PRACTICE',
      title: 'Practice',
      questions: pool,
    });
  }
  return steps;
};

const deriveSections = (chapter: Chapter): Section[] => {
  if (chapter.sections && chapter.sections.length > 0) return chapter.sections;
  const qs = chapter.practiceQuestions ?? [];
  if (qs.length === 0) {
    return [
      {
        id: `${chapter.id}-s1`,
        title: 'Full Lesson',
        videoUrl: chapter.videoUrl,
        videoLocalPath: chapter.videoLocalPath,
        pdfUrl: chapter.pdfUrl,
        pdfLocalPath: chapter.pdfLocalPath,
        practiceQuestions: [],
      },
    ];
  }
  // Each auto-derived section gets ~9 questions: 3 video, 3 read, 3 practice
  const chunkSize = 9;
  const chunks: Question[][] = Array.from(
    { length: Math.ceil(qs.length / chunkSize) },
    (_, i) => qs.slice(i * chunkSize, i * chunkSize + chunkSize),
  );
  return chunks.map((practiceQuestions, idx) => ({
    id: `${chapter.id}-s${idx + 1}`,
    title: chunks.length === 1 ? 'Full Lesson' : `Part ${idx + 1}`,
    videoUrl: chapter.videoUrl,
    videoLocalPath: chapter.videoLocalPath,
    pdfUrl: chapter.pdfUrl,
    pdfLocalPath: chapter.pdfLocalPath,
    practiceQuestions,
  }));
};

// ---------------------------------------------------------------------------
// Persisted section completion
// ---------------------------------------------------------------------------

const sectionDoneKey = (chapterId: string, sectionId: string) =>
  `learn:section-done:${chapterId}:${sectionId}`;

const readSectionDone = (chapterId: string, sectionId: string) => {
  try {
    return localStorage.getItem(sectionDoneKey(chapterId, sectionId)) === '1';
  } catch {
    return false;
  }
};

const writeSectionDone = (chapterId: string, sectionId: string) => {
  try {
    localStorage.setItem(sectionDoneKey(chapterId, sectionId), '1');
  } catch {
    /* ignore */
  }
};

const stepMeta: Record<SectionStep['type'], { label: string; icon: React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }> }> = {
  VIDEO: { label: 'Watch', icon: Play },
  READ: { label: 'Read', icon: FileText },
  PRACTICE: { label: 'Practice', icon: HelpCircle },
};

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export const LearnDetail: React.FC = () => {
  const { subjectId, unitId, chapterId } = useParams<{
    subjectId: string;
    unitId: string;
    chapterId: string;
  }>();
  const [searchParams] = useSearchParams();
  // When launched from the editor's Play button on a focused part, restrict the
  // player to just that part (its lesson id === the section id).
  const focusPartId = searchParams.get('part');
  const [ctx, setCtx] = useState<{ subject: Subject; unit: Unit; chapter: Chapter } | null>(null);
  const [dbSections, setDbSections] = useState<Section[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!subjectId || !unitId || !chapterId) return;
    let cancelled = false;
    setCtx(null);
    setDbSections(null);
    setLoadError(null);
    (async () => {
      try {
        const c = await loadChapterContext(subjectId, unitId, chapterId);
        if (cancelled) return;
        // Network / RLS / server error — leave ctx null so the SlowLoadFallback
        // path takes over instead of showing "Content not found".
        if (!c) return;
        const secs = await loadLessonsAsSections(chapterId);
        if (cancelled) return;
        const scoped = focusPartId ? secs.filter((s) => s.id === focusPartId) : secs;
        setCtx(c);
        setDbSections(scoped.length > 0 ? scoped : secs);
      } catch {
        // swallow — loading state stays alive for SlowLoadFallback
      }
    })();
    return () => { cancelled = true; };
  }, [subjectId, unitId, chapterId, focusPartId]);

  const isLoading = !ctx || dbSections === null;
  const slow = useSlowLoad(isLoading);
  if (loadError || slow) return (
    <SlowLoadFallback
      message="This chapter is taking longer than usual to load. This is a slow connection to the server or a problem at our side."
    />
  );
  if (!ctx || dbSections === null) {
    return <LearnDetailSkeleton />;
  }
  return <LearnDetailInner subject={ctx.subject} unit={ctx.unit} chapter={ctx.chapter} dbSections={dbSections} />;
};

const LearnDetailInner: React.FC<{
  subject: Subject;
  unit: Unit;
  chapter: Chapter;
  dbSections: Section[];
}> = ({ subject, unit, chapter, dbSections }) => {
  const navigate = useNavigate();
  const { subjectId } = useParams<{ subjectId: string }>();
  // On the public /preview/lesson route there is no RootLayout Outlet, so
  // useOutletContext() returns null. Fall back to an empty object; both consumers
  // below already guard for missing setters.
  const outletCtx = (useOutletContext<RouterContextType>() ?? {}) as Partial<RouterContextType>;
  const { setCompletionRefreshKey, setTitlebarSlot } = outletCtx;

  const sections = dbSections;
  const lessonIds = useMemo(() => sections.map(s => s.id), [sections]);

  type ChapterPhase = 'INTRO' | 'PLACEMENT' | 'PLAYING';
  const [chapterPhase, setChapterPhase] = useState<ChapterPhase>('INTRO');
  const [placementTargetIdx, setPlacementTargetIdx] = useState<number | null>(null);
  const [activeSectionIdx, setActiveSectionIdx] = useState(0);
  const [progressTick, setProgressTick] = useState(0);
  const [remoteCompletedIds, setRemoteCompletedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await loadChapterProgress(chapter.id);
      if (cancelled || !res) return;
      setRemoteCompletedIds(res.completedLessonIds);
    })();
    return () => { cancelled = true; };
  }, [chapter.id, progressTick]);
  const [chromeOpen, setChromeOpen] = useState(false);
  const [videoActive, setVideoActive] = useState(false);
  const [readingState, setReadingState] = useState<{ done: (() => void) | null; canFinish: boolean }>({ done: null, canFinish: false });
  const handleReadingChange = useCallback(
    (s: { done: (() => void) | null; canFinish: boolean }) => setReadingState(s),
    [],
  );

  const hydratedRef = useRef(false);
  useEffect(() => {
    hydratedRef.current = false;
    setActiveSectionIdx(0);
    setChapterPhase('INTRO');
    setPlacementTargetIdx(null);
  }, [chapter.id]);

  // Hydrate from Lesson_Progress.last_activity once per chapter so the learner
  // resumes on the section/phase they left off — even on another device.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const remote = await loadLessonLastActivity(chapter.id);
      if (cancelled) { hydratedRef.current = true; return; }
      if (remote && typeof remote === 'object') {
        const r = remote as { activeSectionIdx?: number; chapterPhase?: ChapterPhase };
        if (typeof r.activeSectionIdx === 'number' && r.activeSectionIdx < sections.length) {
          setActiveSectionIdx(r.activeSectionIdx);
        }
        if (r.chapterPhase === 'INTRO' || r.chapterPhase === 'PLAYING') {
          // PLACEMENT is a transient gate — never restore directly into it.
          setChapterPhase(r.chapterPhase);
        }
      }
      hydratedRef.current = true;
    })();
    return () => { cancelled = true; };
  }, [chapter.id, sections.length]);

  // Persist the in-flight cursor; clear it once the whole chapter is done.
  const dbWriteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (dbWriteTimer.current) clearTimeout(dbWriteTimer.current);
    dbWriteTimer.current = setTimeout(() => {
      void saveLessonLastActivity({
        chapterId: chapter.id,
        payload: { activeSectionIdx, chapterPhase },
      });
    }, 800);
    return () => { if (dbWriteTimer.current) clearTimeout(dbWriteTimer.current); };
  }, [chapter.id, activeSectionIdx, chapterPhase]);

  const activeSection = sections[activeSectionIdx];

  const sectionStatus = useMemo(() => {
    void progressTick;
    return sections.map((s) => ({
      completed: remoteCompletedIds.has(s.id) || readSectionDone(chapter.id, s.id),
    }));
  }, [sections, chapter.id, progressTick, remoteCompletedIds]);

  const completedCount = sectionStatus.filter((s) => s.completed).length;
  const overallPct = sections.length === 0
    ? 0
    : Math.round((completedCount / sections.length) * 100);

  // Whole chapter done → null out last_activity so reopening starts at INTRO.
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (sections.length === 0) return;
    if (completedCount >= sections.length) {
      void clearLessonLastActivity(chapter.id);
    }
  }, [chapter.id, completedCount, sections.length]);

  const findAdjacentChapter = (
    direction: 'NEXT' | 'PREV',
  ): { unit: Unit; chapter: Chapter } | null => {
    const unitIdx = subject.units.findIndex((u) => u.id === unit.id);
    const chapterIdx = unit.chapters.findIndex((c) => c.id === chapter.id);
    if (direction === 'NEXT') {
      if (chapterIdx < unit.chapters.length - 1)
        return { unit, chapter: unit.chapters[chapterIdx + 1] };
      if (unitIdx < subject.units.length - 1) {
        const nextUnit = subject.units[unitIdx + 1];
        if (nextUnit.chapters.length > 0)
          return { unit: nextUnit, chapter: nextUnit.chapters[0] };
      }
    } else {
      if (chapterIdx > 0) return { unit, chapter: unit.chapters[chapterIdx - 1] };
      if (unitIdx > 0) {
        const prevUnit = subject.units[unitIdx - 1];
        if (prevUnit.chapters.length > 0)
          return { unit: prevUnit, chapter: prevUnit.chapters[prevUnit.chapters.length - 1] };
      }
    }
    return null;
  };
  const nextChapter = findAdjacentChapter('NEXT');
  const prevChapter = findAdjacentChapter('PREV');

  const handleSectionComplete = useCallback(() => {
    if (!activeSection) return;
    writeSectionDone(chapter.id, activeSection.id);
    setProgressTick((t) => t + 1);
    setCompletionRefreshKey?.((p) => p + 1);
  }, [chapter.id, activeSection?.id, setCompletionRefreshKey]);

  const handleAdvanceToNextSection = useCallback(() => {
    if (activeSectionIdx < sections.length - 1) {
      setActiveSectionIdx(activeSectionIdx + 1);
    }
  }, [activeSectionIdx, sections.length]);

  const handlePickPart = useCallback(
    (idx: number) => {
      if (idx <= 0) {
        setActiveSectionIdx(0);
        setChapterPhase('PLAYING');
        return;
      }
      // Jumping ahead — require placement test on all prior parts
      setPlacementTargetIdx(idx);
      setChapterPhase('PLACEMENT');
    },
    [],
  );

  const handlePlacementPass = useCallback(() => {
    if (placementTargetIdx != null) {
      setActiveSectionIdx(placementTargetIdx);
    }
    setPlacementTargetIdx(null);
    setChapterPhase('PLAYING');
  }, [placementTargetIdx]);

  const handlePlacementFail = useCallback((failedSectionIdx: number) => {
    setActiveSectionIdx(failedSectionIdx);
    setPlacementTargetIdx(null);
    setChapterPhase('PLAYING');
  }, []);

  const handleChapterNav = (target: { unit: Unit; chapter: Chapter } | null) => {
    if (!target) return;
    navigate(`/subjects/${subjectId}/study/${target.unit.id}/${target.chapter.id}`);
  };

  const unitNumber = unit.title.match(/Unit\s+(\d+)/i)?.[1] || '1';

  useEffect(() => {
    if (!setTitlebarSlot) return;
    setTitlebarSlot(
      <button
        data-chrome-toggle
        onClick={() => setChromeOpen((v) => !v)}
        aria-label="Chapter details"
        className={`relative w-10 h-10 flex items-center justify-center rounded-full transition-colors ${
          chromeOpen
            ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200'
            : 'text-slate-500 hover:text-indigo-600 hover:bg-indigo-50'
        }`}
      >
        <HelpCircle size={20} strokeWidth={2.25} />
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

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <div data-tour="learn-main" className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8 w-full flex-1 flex flex-col">
        <AnimatePresence initial={false}>
        {chromeOpen && (
        <motion.div
          key="chrome"
          data-chrome-panel
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.25 }}
          className="overflow-hidden"
        >
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-4 md:gap-6 mb-6"
        >
          <div className="w-14 h-14 md:w-16 md:h-16 rounded-2xl md:rounded-3xl bg-gradient-to-br from-blue-600 to-indigo-600 shadow-lg shadow-indigo-100 flex items-center justify-center transform -rotate-3 shrink-0">
            <span className="text-2xl md:text-3xl font-black text-white">{unitNumber}</span>
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 tracking-tight leading-snug mb-1 line-clamp-2">
              {chapter.title}
            </h1>
            <p className="text-slate-500 text-xs md:text-sm font-medium truncate">
              {unit.title} · {sections.length} part{sections.length === 1 ? '' : 's'}
            </p>
          </div>
          <div className="hidden md:flex flex-col items-end shrink-0">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Progress
            </span>
            <span className="text-lg font-extrabold text-indigo-600">
              {completedCount}/{sections.length}
            </span>
          </div>
          <button
            onClick={() => setChromeOpen(false)}
            aria-label="Hide chapter details"
            className="ml-2 w-9 h-9 flex items-center justify-center rounded-full text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors shrink-0"
          >
            <ChevronDown size={18} className="rotate-180" />
          </button>
        </motion.div>

        <div className="w-full mb-6 pt-6">
          <div className="relative w-full">
            {/* Track */}
            <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
              <motion.div
                initial={false}
                animate={{ width: `${overallPct}%` }}
                transition={{ duration: 0.4 }}
                className="h-full bg-gradient-to-r from-blue-500 to-indigo-600"
              />
            </div>
            {/* Demarcation ticks + labels for each part */}
            {sections.map((s, idx) => {
              const leftPct = (idx / sections.length) * 100;
              const isActive = idx === activeSectionIdx;
              const isCompleted = sectionStatus[idx].completed;
              return (
                <div
                  key={`part-${idx}`}
                  className="absolute top-0 -translate-y-full pb-1.5 flex flex-col items-start"
                  style={{ left: `${leftPct}%` }}
                >
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] md:text-xs font-bold uppercase tracking-wider whitespace-nowrap border transition-colors ${
                      isActive
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm shadow-indigo-200'
                        : isCompleted
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-white border-slate-200 text-slate-500'
                    }`}
                  >
                    {isCompleted && !isActive && <Check size={10} strokeWidth={3} />}
                    {s.id === 'summary' ? 'Summary' : `Part ${idx + 1}`}
                  </span>
                </div>
              );
            })}
            {sections.map((s, idx) => {
              const leftPct = (idx / sections.length) * 100;
              const isCompleted = sectionStatus[idx].completed;
              const isActive = idx === activeSectionIdx;
              return (
                <span
                  key={`tick-${idx}`}
                  className={`absolute top-1/2 w-0.5 h-3 -translate-y-1/2 -translate-x-1/2 rounded-full ${
                    isActive
                      ? 'bg-indigo-700'
                      : isCompleted
                        ? 'bg-emerald-500'
                        : 'bg-slate-300'
                  }`}
                  style={{ left: `${leftPct}%` }}
                />
              );
            })}
            {/* End cap */}
            <span
              className={`absolute top-1/2 right-0 w-0.5 h-3 -translate-y-1/2 rounded-full ${
                overallPct >= 100 ? 'bg-emerald-500' : 'bg-slate-300'
              }`}
            />
          </div>
        </div>
        </motion.div>
        )}
        </AnimatePresence>

        {/* Active section: full-width container that swaps between chapter phases */}
        <div className={`bg-white rounded-2xl md:rounded-[2rem] shadow-sm border border-slate-200 overflow-hidden flex flex-col relative transition-all ${videoActive ? 'h-[92vh] max-h-[1080px] min-h-[520px]' : 'h-[80vh] max-h-[720px] min-h-[520px]'}`}>
          {chapterPhase === 'INTRO' && (
            <ChapterIntro
              chapter={chapter}
              unit={unit}
              subjectName={subject.name}
              sections={sections}
              sectionStatus={sectionStatus}
              onPickPart={handlePickPart}
            />
          )}
          {chapterPhase === 'PLACEMENT' && placementTargetIdx != null && (
            <PlacementTest
              key={`placement-${placementTargetIdx}`}
              sections={sections}
              targetIdx={placementTargetIdx}
              onPass={handlePlacementPass}
              onFail={handlePlacementFail}
              onCancel={() => {
                setPlacementTargetIdx(null);
                setChapterPhase('INTRO');
              }}
            />
          )}
          {chapterPhase === 'PLAYING' && (
            <LessonPlayer
              key={`${chapter.id}-${activeSection.id}`}
              section={activeSection}
              chapterId={chapter.id}
              chapterTitle={chapter.title}
              unitTitle={unit.title}
              subjectName={subject.name}
              isLastSection={activeSectionIdx === sections.length - 1}
              alreadyCompleted={sectionStatus[activeSectionIdx].completed}
              lessonIds={lessonIds}
              onSectionComplete={handleSectionComplete}
              onAdvanceToNextSection={handleAdvanceToNextSection}
              onBackToChapterIntro={() => setChapterPhase('INTRO')}
              onVideoActiveChange={setVideoActive}
              onReadingChange={handleReadingChange}
              onDoneChapter={() => navigate(`/subjects/${subjectId}/learn`)}
            />
          )}

              {/* Chapter-level nav footer */}
              {!videoActive && (
              <div className="bg-white border-t border-slate-100 py-4 px-4 md:px-6">
                <div className="flex justify-between items-center gap-3">
                  <button
                    onClick={() => handleChapterNav(prevChapter)}
                    disabled={!prevChapter}
                    className="flex items-center gap-2 px-3 md:px-5 py-2 md:py-2.5 rounded-xl font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent transition-all text-sm md:text-base border border-slate-200 hover:border-slate-300 disabled:border-transparent"
                  >
                    <ChevronLeft size={18} />
                    <span className="hidden xs:inline">Prev Chapter</span>
                  </button>
                  <div className="flex gap-1.5 items-center">
                    {sections.map((_, idx) => (
                      <span
                        key={idx}
                        className={`rounded-full transition-all ${
                          idx === activeSectionIdx
                            ? 'w-3 h-1.5 md:w-4 md:h-2 bg-indigo-600'
                            : sectionStatus[idx].completed
                              ? 'w-1.5 h-1.5 md:w-2 md:h-2 bg-emerald-500'
                              : 'w-1.5 h-1.5 md:w-2 md:h-2 bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
              )}
            </div>
      </div>
    </div>
  );
};

// ===========================================================================
// LessonPlayer — guided immersive flow for a single section
// ===========================================================================
// Phase machine:
//   INTRO          → big "Start Part" card with overview
//   COUNTDOWN      → 3, 2, 1, Go!
//   CONTENT        → video plays / read material shows
//   QUESTION       → modal overlay with one question; must answer correctly
//   STEP_DONE      → "Great! Ready for the next part?" → user confirms → COUNTDOWN
//   COMPLETE       → final celebration, "Continue to next Part" button
// ===========================================================================

type Phase =
  | 'INTRO'
  | 'COUNTDOWN'
  | 'CONTENT'
  | 'QUESTION'
  | 'STEP_DONE'
  | 'COMPLETE';

const LessonPlayer: React.FC<{
  section: Section;
  chapterId: string;
  chapterTitle: string;
  unitTitle: string;
  subjectName: string;
  isLastSection: boolean;
  alreadyCompleted: boolean;
  lessonIds: string[];
  onSectionComplete: () => void;
  onAdvanceToNextSection: () => void;
  onBackToChapterIntro?: () => void;
  onVideoActiveChange?: (active: boolean) => void;
  onReadingChange?: (state: { done: (() => void) | null; canFinish: boolean }) => void;
  onDoneChapter?: () => void;
}> = ({
  section,
  chapterId,
  chapterTitle,
  unitTitle,
  subjectName,
  isLastSection,
  alreadyCompleted,
  lessonIds,
  onSectionComplete,
  onAdvanceToNextSection,
  onBackToChapterIntro,
  onVideoActiveChange,
  onReadingChange,
  onDoneChapter,
}) => {
  const steps = useMemo(() => deriveStepsForSection(section), [section]);

  const [phase, setPhase] = useState<Phase>('INTRO');
  const [stepIdx, setStepIdx] = useState(0);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [contentFinished, setContentFinished] = useState(false);
  const reportedRef = useRef(false);
  const partStartedAtRef = useRef<Date>(new Date());

  // Pseudo-fullscreen for the entire lesson player. The real Fullscreen API
  // is blocked by the host iframe's permissions policy, so we expand this
  // container to cover the viewport via CSS. State lives here (not inside a
  // step) so it persists across step transitions — the learner stays in
  // fullscreen until they tap Exit.
  const [isFs, setIsFs] = useState(true);
  useEffect(() => {
    if (!isFs) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsFs(false); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [isFs]);

  // Reset whenever the section changes
  useEffect(() => {
    setPhase('INTRO');
    setStepIdx(0);
    setQuestionIdx(0);
    setContentFinished(false);
    reportedRef.current = false;
    partStartedAtRef.current = new Date();
  }, [section.id]);

  // Report video active state up so parent can hide chrome / expand container
  const activeStepForReport = steps[stepIdx];
  const videoActive = phase === 'CONTENT' && activeStepForReport?.type === 'VIDEO';
  useEffect(() => {
    onVideoActiveChange?.(videoActive);
    return () => onVideoActiveChange?.(false);
  }, [videoActive, onVideoActiveChange]);

  // The iOS status-bar zone sits above the safe-area boundary and is painted by
  // the browser using the html element's background-color. When the video player
  // is fullscreen the dark content doesn't reach that zone, leaving a white strip.
  // Setting html bg to black while fullscreen+video is active makes it blend in.
  useEffect(() => {
    const el = document.documentElement;
    if (isFs && videoActive) {
      const prev = el.style.backgroundColor;
      el.style.backgroundColor = '#000';
      return () => { el.style.backgroundColor = prev; };
    }
  }, [isFs, videoActive]);

  const activeStep = steps[stepIdx];
  const activeQuestions = (activeStep && 'questions' in activeStep ? activeStep.questions : []) ?? [];
  const activeQuestion = activeQuestions[questionIdx];

  const startContent = useCallback(() => {
    setContentFinished(false);
    setQuestionIdx(0);
    setPhase('COUNTDOWN');
  }, []);

  const onCountdownDone = useCallback(() => {
    setPhase('CONTENT');
  }, []);

  const onContentDone = useCallback(() => {
    setContentFinished(true);
    if (activeQuestions.length > 0) {
      setPhase('QUESTION');
    } else {
      // No questions for this step — go straight to step-done
      if (stepIdx < steps.length - 1) setPhase('STEP_DONE');
      else finishSection();
    }
  }, [activeQuestions.length, stepIdx, steps.length]); // finishSection declared below — adding it to deps would hit TDZ

  const onCorrectAnswer = useCallback(() => {
    // Pause for celebration is handled inside QuestionOverlay; this handler
    // is what runs after the celebration finishes.
    if (questionIdx < activeQuestions.length - 1) {
      setQuestionIdx(questionIdx + 1);
      // stay in QUESTION phase
    } else {
      // All checkpoint questions for this step are done
      if (stepIdx < steps.length - 1) {
        setPhase('STEP_DONE');
      } else {
        finishSection();
      }
    }
  }, [questionIdx, activeQuestions.length, stepIdx, steps.length]); // finishSection declared below — adding it to deps would hit TDZ

  const finishSection = useCallback(() => {
    if (!reportedRef.current) {
      reportedRef.current = true;
      // Build per-step progress entry. The player forces the learner to answer
      // every question correctly before advancing, so question-bearing steps
      // get score=100. The READ step has no questions; we just mark it done.
      const stepEntries: PartProgress['steps'] = {};
      // Read step completion is gated upstream by canFinish (all annotation
      // pins clicked for annotated reads, dwell timer for plain reads), so
      // reaching finishSection already proves it was completed.
      for (const s of steps) {
        if (!s.stepKey) continue;
        const entry: StepProgress = { completed: true };
        if ('questions' in s && (s.questions?.length ?? 0) > 0) {
          entry.score = 100;
        }
        stepEntries[s.stepKey] = entry;
      }
      const startedAt = partStartedAtRef.current;
      const completedAt = new Date();
      const timeTakenSeconds = Math.max(
        0,
        Math.round((completedAt.getTime() - startedAt.getTime()) / 1000),
      );
      const pad = (n: number) => String(n).padStart(2, '0');
      const date = `${completedAt.getFullYear()}-${pad(completedAt.getMonth() + 1)}-${pad(completedAt.getDate())}`;
      const time = `${pad(completedAt.getHours())}:${pad(completedAt.getMinutes())}:${pad(completedAt.getSeconds())}`;
      void recordPartCompletion({
        chapterId,
        lessonId: section.id,
        partEntry: {
          completed: true,
          completed_at: completedAt.toISOString(),
          steps: stepEntries,
          attempts: [{
            started_at: startedAt.toISOString(),
            completed_at: completedAt.toISOString(),
            time_taken_seconds: timeTakenSeconds,
            date,
            time,
          }],
        },
        allLessonIdsInChapter: lessonIds,
      });
    }
    onSectionComplete();
    setPhase('COMPLETE');
  }, [steps, chapterId, chapterTitle, unitTitle, subjectName, section.id, lessonIds, onSectionComplete]);

  const advanceToNextStep = useCallback(() => {
    // Persist the just-finished step into instances so partial progress
    // (and today's session attempt) is captured even if the learner stops
    // before completing the part.
    const finishedStep = steps[stepIdx];
    if (finishedStep?.stepKey) {
      const stepState: { completed: boolean; score?: number } = { completed: true };
      if ('questions' in finishedStep && (finishedStep.questions?.length ?? 0) > 0) {
        stepState.score = 100;
      }
      void upsertStepProgress({
        chapterId,
        lessonId: section.id,
        stepKey: finishedStep.stepKey,
        stepState,
      });
    }
    setStepIdx(stepIdx + 1);
    setQuestionIdx(0);
    setContentFinished(false);
    setPhase('COUNTDOWN');
  }, [stepIdx, steps, chapterId, section.id]);

  if (steps.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-12 text-slate-400">
        <div className="text-center">
          <HelpCircle size={48} className="mx-auto mb-3 opacity-40" />
          <p>No content available for this part.</p>
        </div>
      </div>
    );
  }

  const toggleFs = useCallback(() => setIsFs((v) => !v), []);

  // The guided intermediate phases (Let's start / 3-2-1 countdown / between-step
  // hand-off / completion) always fill the whole viewport so no page chrome
  // peeks in above them. CONTENT/QUESTION only go full screen when opted in.
  const overlayPhase =
    phase === 'INTRO' ||
    phase === 'COUNTDOWN' ||
    phase === 'STEP_DONE' ||
    phase === 'COMPLETE';
  const shellClass =
    overlayPhase || isFs ? 'fixed inset-0 z-[200]' : 'flex-1 relative';

  return (
    <div className={`${shellClass} flex flex-col ${isFs && videoActive ? 'bg-black' : 'bg-slate-50'}`}>
      {/* Main content area */}
      <div className="flex-1 relative">
        {/* Base layer: the active content (always rendered when in CONTENT/QUESTION) */}
        {phase === 'CONTENT' && activeStep && (
          <StepContent
            step={activeStep}
            onFinished={onContentDone}
            contentFinished={contentFinished}
            onReadingChange={onReadingChange}
            isFs={isFs}
            onToggleFs={toggleFs}
          />
        )}

        {/* Overlay layers */}
        <AnimatePresence>
          {phase === 'INTRO' && (
            <IntroOverlay
              key="intro"
              section={section}
              steps={steps}
              alreadyCompleted={alreadyCompleted}
              onStart={() => {
                setStepIdx(0);
                setQuestionIdx(0);
                setContentFinished(false);
                setPhase('COUNTDOWN');
              }}
            />
          )}

          {phase === 'COUNTDOWN' && (
            <CountdownOverlay
              key={`cd-${stepIdx}`}
              label={stepLabel(activeStep)}
              onDone={onCountdownDone}
            />
          )}

          {phase === 'QUESTION' && activeQuestion && (
            <QuestionOverlay
              key={`q-${stepIdx}-${questionIdx}`}
              question={activeQuestion}
              questionNumber={questionIdx + 1}
              totalQuestions={activeQuestions.length}
              onCorrect={onCorrectAnswer}
              isFs={isFs}
              onToggleFs={toggleFs}
            />
          )}

          {phase === 'STEP_DONE' && (
            <StepDoneOverlay
              key={`done-${stepIdx}`}
              nextStep={steps[stepIdx + 1]}
              onReady={advanceToNextStep}
            />
          )}

          {phase === 'COMPLETE' && (
            <CompleteOverlay
              key="complete"
              sectionTitle={section.title}
              isLastSection={isLastSection}
              onContinue={onAdvanceToNextSection}
              onReplay={() => {
                setStepIdx(0);
                setQuestionIdx(0);
                setContentFinished(false);
                reportedRef.current = false;
                setPhase('INTRO');
              }}
              onDoneChapter={onDoneChapter}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

const FullscreenButton: React.FC<{ isFs: boolean; onToggle: () => void }> = ({ isFs, onToggle }) => (
  <button
    type="button"
    onClick={onToggle}
    className="relative px-4 py-2 bg-rose-600 hover:bg-rose-700 rounded-lg text-sm font-bold text-white transition-colors flex items-center justify-center gap-2 shrink-0 basis-full w-full md:basis-auto md:w-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
    aria-label={isFs ? 'Exit full screen' : 'Full screen'}
  >
    {isFs ? <Minimize size={16} strokeWidth={2.5} /> : <Maximize size={16} strokeWidth={2.5} />}
    <span>{isFs ? 'Exit full screen' : 'Full screen'}</span>
  </button>
);

const StepToolbar: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <div
    className="shrink-0 bg-slate-800 px-4 md:px-6 pt-3 flex flex-wrap md:flex-nowrap gap-2 justify-between items-center border-t border-white/5"
    style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
  >
    {children}
  </div>
);

const stepLabel = (step: SectionStep | undefined): string => {
  if (!step) return '';
  if (step.type === 'VIDEO') return step.title || 'Video';
  if (step.type === 'READ') return step.title || 'Reading';
  return step.title || 'Practice';
};

// ---------------------------------------------------------------------------
// StepContent — renders the video / read material for the active step
// ---------------------------------------------------------------------------

const StepContent: React.FC<{
  step: SectionStep;
  onFinished: () => void;
  contentFinished: boolean;
  onReadingChange?: (state: { done: (() => void) | null; canFinish: boolean }) => void;
  isFs: boolean;
  onToggleFs: () => void;
}> = ({ step, onFinished, contentFinished, onReadingChange, isFs, onToggleFs }) => {
  if (step.type === 'VIDEO') {
    return <VideoContent step={step} onFinished={onFinished} contentFinished={contentFinished} isFs={isFs} onToggleFs={onToggleFs} />;
  }
  if (step.type === 'READ') {
    return <ReadContent step={step} onFinished={onFinished} contentFinished={contentFinished} onReadingChange={onReadingChange} isFs={isFs} onToggleFs={onToggleFs} />;
  }
  // PRACTICE step: there's no separate content phase — content is just the
  // questions. Trigger onFinished immediately so the question overlay opens.
  return <PracticeContentPlaceholder onFinished={onFinished} contentFinished={contentFinished} />;
};

const PracticeContentPlaceholder: React.FC<{
  onFinished: () => void;
  contentFinished: boolean;
}> = ({ onFinished, contentFinished }) => {
  useEffect(() => {
    if (!contentFinished) {
      const t = setTimeout(onFinished, 300);
      return () => clearTimeout(t);
    }
  }, [contentFinished, onFinished]);
  return (
    <div className="flex-1 flex items-center justify-center bg-gradient-to-br from-indigo-50 to-blue-50 h-full">
      <div className="text-center">
        <Sparkles size={48} className="mx-auto text-indigo-400 mb-3" />
        <p className="text-slate-600 font-bold">Getting questions ready…</p>
      </div>
    </div>
  );
};

// Helpers to recognize YouTube embeds and extract the video id so we can
// attach the YT IFrame Player API and auto-advance when the video ends.
const isYouTubeUrl = (url: string) =>
  /(?:youtube\.com|youtu\.be|youtube-nocookie\.com)/.test(url);

// Direct media files (R2 public objects, plain hosted files) should play in a
// real <video> element so we get autoplay + an `ended` event to auto-advance to
// the checkpoint. Everything else (embed players) stays in an <iframe>.
const isDirectVideoFile = (url: string) =>
  /\.(mp4|webm|ogg|ogv|mov|m4v)(\?|#|$)/i.test(url) || /\br2\.dev\//i.test(url);

const extractYouTubeId = (url: string): string | null => {
  const m =
    url.match(/youtube\.com\/embed\/([\w-]+)/) ||
    url.match(/youtu\.be\/([\w-]+)/) ||
    url.match(/[?&]v=([\w-]+)/);
  return m ? m[1] : null;
};

// Lazy-load the YouTube IFrame API once per page.
const loadYouTubeAPI = (): Promise<any> => {
  const w = window as any;
  if (w.YT && w.YT.Player) return Promise.resolve(w.YT);
  if (w.__ytApiPromise) return w.__ytApiPromise;
  w.__ytApiPromise = new Promise((resolve) => {
    const prev = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(w.YT);
    };
    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      document.body.appendChild(tag);
    }
  });
  return w.__ytApiPromise;
};

// Detect a touch device held UPRIGHT (phone or tablet in portrait). We gate on
// `pointer: coarse` so a desktop browser window that merely happens to be taller
// than it is wide never triggers the rotation. Re-evaluates whenever the user
// physically rotates the device, so once they turn to real landscape this
// reports false and the forced rotation switches itself off.
const usePortraitTouch = (): boolean => {
  const [portraitTouch, setPortraitTouch] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(orientation: portrait) and (pointer: coarse)');
    const update = () => setPortraitTouch(mq.matches);
    update();
    // Safari < 14 only supports the deprecated addListener signature.
    mq.addEventListener ? mq.addEventListener('change', update) : mq.addListener(update);
    return () => {
      mq.removeEventListener ? mq.removeEventListener('change', update) : mq.removeListener(update);
    };
  }, []);
  return portraitTouch;
};

// Format seconds → m:ss (or h:mm:ss for long videos).
const fmtTime = (s: number): string => {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const total = Math.floor(s);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? h + ':' : ''}${mm}:${String(sec).padStart(2, '0')}`;
};

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

// A direct <video> with a custom, cross-platform control bar: draggable seek,
// buffered indicator, elapsed/total time, mute/volume, playback speed, and
// fullscreen. Native controls are disabled so the UI is identical on every
// device instead of the browser default.
const DirectVideoPlayer: React.FC<{
  src: string;
  onEnded: () => void;
  landscape: boolean;
  onExitLandscape?: () => void;
  onSkip?: (() => void) | null;
}> = ({ src, onEnded, landscape, onExitLandscape, onSkip }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [rate, setRate] = useState(1);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [locked, setLocked] = useState(false);

  const showControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      // Keep the bar up while paused or when the speed menu is open.
      if (videoRef.current && !videoRef.current.paused && !speedOpen) setControlsVisible(false);
    }, 2800);
  }, [speedOpen]);

  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current); }, []);

  // Tapping the video toggles the controls: reveal if hidden, hide if showing.
  const toggleControls = useCallback(() => {
    setControlsVisible((v) => {
      if (v) {
        if (hideTimer.current) clearTimeout(hideTimer.current);
        return false;
      }
      return true;
    });
    // If we just revealed them, arm the auto-hide timer.
    if (!controlsVisible) showControls();
  }, [controlsVisible, showControls]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      setStarted(true);
      v.play().catch(() => {});
    } else {
      v.pause();
    }
    showControls();
  }, [showControls]);

  const seekTo = (t: number) => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(t)) return;
    v.currentTime = Math.max(0, Math.min(t, v.duration || 0));
    setCurrent(v.currentTime);
  };

  const skip = (delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    seekTo(v.currentTime + delta);
    showControls();
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
    showControls();
  };

  const pickSpeed = (r: number) => {
    const v = videoRef.current;
    if (v) v.playbackRate = r;
    setRate(r);
    setSpeedOpen(false);
    showControls();
  };

  const toggleFullscreen = () => {
    const el: any = wrapRef.current;
    const v: any = videoRef.current;
    const doc: any = document;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      (doc.exitFullscreen || doc.webkitExitFullscreen)?.call(doc);
    } else if (el?.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    } else if (el?.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    } else if (v?.webkitEnterFullscreen) {
      // iPhone Safari: only the <video> itself can go fullscreen.
      v.webkitEnterFullscreen();
    }
    showControls();
  };

  const pct = duration > 0 ? (current / duration) * 100 : 0;
  const bufPct = duration > 0 ? (buffered / duration) * 100 : 0;

  // Time / mute / speed / lock. Rendered as floating pills in landscape (top
  // right) or as inline bar controls in portrait (below the seek slider).
  const lockBtn = (
    <button
      type="button"
      onClick={() => { setLocked(true); setSpeedOpen(false); }}
      aria-label="Lock controls"
      className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-black/55 backdrop-blur text-white ring-1 ring-white/15 hover:bg-black/70 transition-colors"
    >
      <Unlock size={20} strokeWidth={2.5} />
    </button>
  );

  const renderAux = (pill: boolean, menuUp: boolean, showLock: boolean) => (
    <>
      <span
        className={
          pill
            ? 'px-3.5 py-2 rounded-full bg-black/55 backdrop-blur ring-1 ring-white/15 text-white text-sm font-semibold tabular-nums'
            : 'text-sm font-semibold tabular-nums text-white/90'
        }
      >
        {fmtTime(current)} <span className="text-white/50">/ {fmtTime(duration)}</span>
      </span>

      <button
        type="button"
        onClick={toggleMute}
        aria-label={muted ? 'Unmute' : 'Mute'}
        className={
          pill
            ? 'inline-flex items-center justify-center w-11 h-11 rounded-full bg-black/55 backdrop-blur text-white ring-1 ring-white/15 hover:bg-black/70 transition-colors'
            : 'w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/15 hover:text-indigo-300 transition-colors'
        }
      >
        {muted || volume === 0 ? <VolumeX size={22} /> : <Volume2 size={22} />}
      </button>

      <div className="relative">
        <button
          type="button"
          onClick={() => { setSpeedOpen((o) => !o); showControls(); }}
          aria-label="Playback speed"
          className={
            pill
              ? 'flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-black/55 backdrop-blur ring-1 ring-white/15 text-white hover:bg-black/70 transition-colors text-sm font-bold'
              : 'flex items-center gap-1.5 px-3 h-11 rounded-full hover:bg-white/15 transition-colors text-sm font-bold'
          }
        >
          <Gauge size={20} /> {rate}×
        </button>
        {speedOpen && (
          <div
            className={`absolute right-0 py-1 rounded-xl bg-slate-900/95 ring-1 ring-white/15 shadow-xl backdrop-blur min-w-[96px] ${
              menuUp ? 'bottom-full mb-2' : 'top-full mt-2'
            }`}
          >
            {SPEEDS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => pickSpeed(r)}
                className={`w-full text-left px-3.5 py-2 text-sm font-bold transition-colors ${
                  rate === r ? 'text-indigo-400' : 'text-white/85 hover:bg-white/10'
                }`}
              >
                {r === 1 ? 'Normal' : `${r}×`}
              </button>
            ))}
          </div>
        )}
      </div>

      {showLock && lockBtn}
    </>
  );

  return (
    <div
      ref={wrapRef}
      className="relative w-full h-full bg-black group"
      onMouseMove={showControls}
    >
      <video
        ref={videoRef}
        playsInline
        className="border-0 w-full h-full object-contain bg-black"
        onClick={toggleControls}
        onPlay={() => { setPlaying(true); setStarted(true); showControls(); }}
        onPause={() => { setPlaying(false); showControls(); }}
        onEnded={onEnded}
        onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onProgress={(e) => {
          const v = e.currentTarget;
          if (v.buffered.length) setBuffered(v.buffered.end(v.buffered.length - 1));
        }}
        onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
      >
        <source src={src} />
        Your browser does not support the video tag.
      </video>

      {/* Locked → floating unlock pill, top-right (both orientations). */}
      {locked && (
        <div
          className={`absolute top-3 right-3 z-20 transition-opacity duration-200 ${
            controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <button
            type="button"
            onClick={() => { setLocked(false); showControls(); }}
            aria-label="Unlock controls"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-black/55 backdrop-blur text-white text-sm font-bold ring-1 ring-white/15 hover:bg-black/70 transition-colors"
          >
            <Lock size={18} strokeWidth={2.5} /> Locked
          </button>
        </div>
      )}

      {/* Landscape → all aux controls float top-right, in line with the portrait toggle. */}
      {!locked && landscape && (
        <div
          className={`absolute top-3 right-3 z-20 flex items-center gap-3 transition-opacity duration-200 ${
            controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          {renderAux(true, false, true)}
        </div>
      )}

      {/* Landscape → Exit / Skip float top-left as translucent pills that
          auto-hide with the rest of the controls, so full screen isn't pushed
          up by a solid bar. */}
      {!locked && landscape && (onExitLandscape || onSkip) && (
        <div
          className={`absolute top-3 left-3 z-20 flex items-center gap-2 transition-opacity duration-200 ${
            controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          {onExitLandscape && (
            <button
              type="button"
              onClick={() => { onExitLandscape(); }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-black/55 backdrop-blur text-white text-xs font-bold ring-1 ring-white/15 hover:bg-black/70 transition-colors"
            >
              <Minimize size={15} strokeWidth={2.5} /> Exit
            </button>
          )}
          {onSkip && (
            <button
              type="button"
              onClick={() => { onSkip(); }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-black/55 backdrop-blur text-white text-xs font-bold ring-1 ring-white/15 hover:bg-black/70 transition-colors"
            >
              Skip <ChevronRight size={15} strokeWidth={2.5} />
            </button>
          )}
        </div>
      )}

      {/* Portrait → lock floats top-right so the bottom timer has room. */}
      {!locked && !landscape && (
        <div
          className={`absolute top-3 right-3 z-20 transition-opacity duration-200 ${
            controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          {lockBtn}
        </div>
      )}

      {/* Big center play button before first play */}
      {!started && !locked && (
        <button
          type="button"
          onClick={togglePlay}
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/40 hover:bg-black/30 transition-colors"
          aria-label="Play video"
        >
          <span className="w-20 h-20 rounded-full bg-white/95 shadow-xl flex items-center justify-center">
            <Play size={34} className="text-slate-900 translate-x-0.5" fill="currentColor" />
          </span>
          <span className="text-white text-sm font-bold drop-shadow">Tap to play</span>
        </button>
      )}

      {/* Center transport: rewind · play/pause · forward — standard layout. */}
      {started && !locked && (
        <div
          className={`absolute inset-0 flex items-center justify-center gap-10 md:gap-14 pointer-events-none transition-opacity duration-200 ${
            controlsVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <button
            type="button"
            onClick={() => skip(-10)}
            aria-label="Rewind 10 seconds"
            className="pointer-events-auto w-14 h-14 flex items-center justify-center rounded-full bg-black/45 backdrop-blur text-white ring-1 ring-white/15 hover:bg-black/65 transition-colors"
          >
            <SkipBack size={26} fill="currentColor" />
          </button>
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Pause' : 'Play'}
            className="pointer-events-auto w-20 h-20 flex items-center justify-center rounded-full bg-white/95 text-slate-900 shadow-xl hover:bg-white transition-colors"
          >
            {playing ? <Pause size={34} fill="currentColor" /> : <Play size={34} fill="currentColor" className="translate-x-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => skip(10)}
            aria-label="Forward 10 seconds"
            className="pointer-events-auto w-14 h-14 flex items-center justify-center rounded-full bg-black/45 backdrop-blur text-white ring-1 ring-white/15 hover:bg-black/65 transition-colors"
          >
            <SkipForward size={26} fill="currentColor" />
          </button>
        </div>
      )}

      {/* Control bar */}
      <div
        className={`absolute inset-x-0 bottom-0 px-4 pt-8 bg-gradient-to-t from-black/80 via-black/40 to-transparent transition-opacity duration-200 ${
          locked ? 'opacity-0 pointer-events-none' : controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
      >
        {/* Seek bar */}
        <div className="relative h-4 flex items-center mb-2.5 group/seek">
          <div className="absolute inset-x-0 h-1.5 rounded-full bg-white/25 overflow-hidden">
            <div className="absolute inset-y-0 left-0 bg-white/30" style={{ width: `${bufPct}%` }} />
            <div className="absolute inset-y-0 left-0 bg-indigo-500" style={{ width: `${pct}%` }} />
          </div>
          {/* Thumb */}
          <div
            className="absolute w-3 h-3 rounded-full bg-white shadow -translate-x-1/2 opacity-0 group-hover/seek:opacity-100 transition-opacity pointer-events-none"
            style={{ left: `${pct}%` }}
          />
          <input
            type="range"
            min={0}
            max={duration || 0}
            step="any"
            value={current}
            onChange={(e) => seekTo(parseFloat(e.target.value))}
            aria-label="Seek"
            className="absolute inset-x-0 w-full h-4 opacity-0 cursor-pointer"
          />
        </div>

        {/* Buttons row — portrait only. Play/pause lives in the center
            transport; the aux controls (time/mute/speed) sit here below the
            slider. In landscape the aux float top-right and there's no
            fullscreen button (we're already filling the screen). */}
        {!landscape && (
          <div className="flex items-center gap-4 text-white px-1">
            {renderAux(false, true, false)}

            <div className="flex-1" />

            <button type="button" onClick={toggleFullscreen} aria-label="Fullscreen" className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/15 hover:text-indigo-300 transition-colors">
              <Maximize size={22} strokeWidth={2.5} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

const VideoContent: React.FC<{
  step: Extract<SectionStep, { type: 'VIDEO' }>;
  onFinished: () => void;
  contentFinished: boolean;
  isFs: boolean;
  onToggleFs: () => void;
}> = ({ step, onFinished, contentFinished, isFs, onToggleFs }) => {
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const onFinishedRef = useRef(onFinished);
  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  const youTubeId =
    step.videoUrl && isYouTubeUrl(step.videoUrl)
      ? extractYouTubeId(step.videoUrl)
      : null;

  // Prefer a real <video> element for local paths and direct file URLs (R2).
  const directVideoSrc =
    step.videoLocalPath ||
    (step.videoUrl && !youTubeId && isDirectVideoFile(step.videoUrl) ? step.videoUrl : null);

  const hasVideo = Boolean(directVideoSrc || youTubeId || step.videoUrl);

  // Auto-landscape: a phone/tablet in portrait wastes most of the screen on a
  // 16:9 video. When we detect a portrait touch device we rotate the whole
  // player into landscape so it fills the display. The user can opt back to
  // portrait; physically rotating the device also cancels it automatically.
  const portraitTouch = usePortraitTouch();
  const [optOut, setOptOut] = useState(false);
  const rotated = portraitTouch && !optOut && hasVideo;


  // Progressive enhancement: browsers that support the Screen Orientation lock
  // (Android Chrome) get a real hardware landscape lock; iOS Safari doesn't, so
  // the CSS rotation below is the reliable cross-platform baseline. Any failure
  // is swallowed — the CSS rotation still applies.
  useEffect(() => {
    if (!rotated) return;
    const so: any = (typeof screen !== 'undefined' ? (screen as any).orientation : null);
    try {
      so?.lock?.('landscape')?.catch?.(() => {});
    } catch {
      /* unsupported */
    }
    return () => {
      try {
        so?.unlock?.();
      } catch {
        /* unsupported */
      }
    };
  }, [rotated]);

  // Create the iframe ourselves so its referrer policy is set before the first request.
  // The API can then attach to it without losing the ENDED event used for auto-advance.
  useEffect(() => {
    if (!youTubeId || !ytHostRef.current) return;
    let cancelled = false;

    loadYouTubeAPI().then((YT) => {
      if (cancelled || !ytHostRef.current) return;
      const iframe = document.createElement('iframe');
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      iframe.title = step.title || 'Lesson video';
      iframe.allow =
        'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      iframe.allowFullscreen = true;
      iframe.className = 'border-0 w-full h-full';
      const embedUrl = new URL(`https://www.youtube.com/embed/${youTubeId}`);
      embedUrl.search = new URLSearchParams({
        enablejsapi: '1',
        origin: window.location.origin,
        autoplay: '1',
        modestbranding: '1',
        rel: '0',
        playsinline: '1',
      }).toString();
      iframe.src = embedUrl.toString();
      ytHostRef.current.replaceChildren(iframe);
      ytPlayerRef.current = new YT.Player(iframe, {
        events: {
          onStateChange: (e: any) => {
            if (e.data === YT.PlayerState.ENDED) {
              onFinishedRef.current();
            }
          },
        },
      });
    });

    return () => {
      cancelled = true;
      try {
        ytPlayerRef.current?.destroy?.();
      } catch {
        /* ignore */
      }
      ytPlayerRef.current = null;
      ytHostRef.current?.replaceChildren();
    };
  }, [youTubeId]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className={rotated ? 'fixed z-[70] flex flex-col bg-slate-900' : 'absolute inset-0 flex flex-col bg-slate-900'}
      style={
        rotated
          ? {
              // Rotate 90° about the top-left corner and offset by one viewport
              // width so the rotated box lands flush over the whole screen.
              // Dynamic viewport units (dvh/dvw) exclude the mobile browser
              // chrome, so the bottom control row isn't hidden under it.
              top: 0,
              left: '100dvw',
              width: '100dvh',
              height: '100dvw',
              transformOrigin: 'top left',
              transform: 'rotate(90deg)',
            }
          : undefined
      }
    >
      {/* Portrait: offer a button to enter landscape. In landscape the Exit
          pill (rendered by the player, top-left) handles going back. */}
      {portraitTouch && hasVideo && !rotated && (
        <button
          type="button"
          onClick={() => setOptOut((v) => !v)}
          className="absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-black/55 backdrop-blur text-white text-sm font-bold ring-1 ring-white/15 hover:bg-black/70 transition-colors"
          aria-label="Switch to landscape view"
        >
          <RotateCcw size={18} strokeWidth={2.5} /> Landscape
        </button>
      )}
      <div className="flex-1 min-h-0 flex items-center justify-center bg-black p-0 md:p-6">
        <div className="w-full h-full md:w-auto md:h-full md:max-w-full md:max-h-full md:aspect-video bg-black md:rounded-2xl shadow-2xl overflow-hidden ring-1 ring-white/10">
          {directVideoSrc ? (
            <DirectVideoPlayer
              src={directVideoSrc}
              onEnded={onFinished}
              landscape={rotated}
              onExitLandscape={rotated ? () => setOptOut(true) : undefined}
              onSkip={rotated && !contentFinished ? onFinished : null}
            />
          ) : youTubeId ? (
            // Keep a React-owned container around the API-managed iframe.
            <div ref={ytHostRef} className="w-full h-full [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:block" />
          ) : step.videoUrl ? (
            <iframe
              src={`${step.videoUrl}?modestbranding=1&rel=0&playsinline=1&autoplay=1`}
              title={step.title || 'Lesson video'}
              referrerPolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="border-0 w-full h-full"
            />
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-slate-500 p-8">
              <Play size={48} className="opacity-40 mb-3" />
              <p>No video available.</p>
            </div>
          )}
        </div>
      </div>
      {/* In landscape the Exit / Skip pills float over the video (top-left) and
          auto-hide with the controls, so we drop the solid toolbar there. */}
      {!rotated && (
        <StepToolbar>
          <FullscreenButton isFs={isFs} onToggle={onToggleFs} />
          {!contentFinished && (
            <button
              onClick={onFinished}
              className="relative px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-sm font-bold text-white transition-colors flex items-center justify-center gap-2 shrink-0 basis-full w-full md:basis-auto md:w-auto"
            >
              Skip to questions <ChevronRight size={16} />
              <ForwardCursor />
            </button>
          )}
        </StepToolbar>
      )}
    </motion.div>
  );
};

type AnnotationDef = { x: number; y: number; label: string; title?: string; comment: string };

const AnnotatedImage: React.FC<{
  src: string;
  alt: string;
  annotations: AnnotationDef[];
  openedPins: Set<number>;
  activePin: number | null;
  onPinOpen: (i: number) => void;
  onClose: () => void;
}> = ({ src, alt, annotations, openedPins, activePin, onPinOpen, onClose }) => {
  return (
    <div className="absolute inset-0 flex flex-col bg-white">
      <div
        className="relative flex-1 min-h-0 flex items-center justify-center bg-slate-100"
        onClick={onClose}
      >
        <div className="relative inline-block max-w-full max-h-full">
          <img
            src={src}
            alt={alt}
            className="block max-w-full max-h-full object-contain select-none pointer-events-none"
            draggable={false}
          />
          {(() => {
            let nextUnopenedIdx = -1;
            for (let k = 0; k < annotations.length; k++) {
              if (!openedPins.has(k)) { nextUnopenedIdx = k; break; }
            }
            return annotations.map((a, i) => {
            const opened = openedPins.has(i);
            const isActive = activePin === i;
            const isNext = i === nextUnopenedIdx;
            const locked = !opened && !isNext;
            return (
              <React.Fragment key={i}>
                <button
                  type="button"
                  disabled={locked}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (locked) return;
                    onPinOpen(i);
                  }}
                  aria-label={locked ? `Locked — open pin ${annotations[nextUnopenedIdx]?.label ?? ''} first` : `Reveal note ${a.label}`}
                  style={{ left: `${a.x}%`, top: `${a.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 md:w-8 md:h-8 rounded-full flex items-center justify-center font-black text-xs md:text-sm shadow-lg ring-2 ring-white transition-transform ${
                    opened
                      ? 'bg-emerald-500 text-white hover:scale-110'
                      : locked
                        ? 'bg-slate-300 text-slate-500 cursor-not-allowed opacity-70'
                        : 'bg-indigo-600 text-white animate-pulse hover:scale-110'
                  }`}
                >
                  {a.label}
                  {isNext && <ForwardCursor />}
                </button>
                {isActive && (() => {
                  // Keep the popover inside the image bounds: anchor its edge
                  // (left/right/top/bottom) to the pin instead of always
                  // centering, depending on which side it would overflow.
                  const anchorLeft = a.x < 25;
                  const anchorRight = a.x > 75;
                  const showAbove = a.y > 65;
                  const horizStyle = anchorLeft
                    ? { left: `calc(${a.x}% + 22px)` }
                    : anchorRight
                      ? { right: `calc(${100 - a.x}% + 22px)` }
                      : { left: `${a.x}%` };
                  const vertStyle = showAbove
                    ? { bottom: `calc(${100 - a.y}% + 22px)` }
                    : { top: `calc(${a.y}% + 22px)` };
                  const translate = anchorLeft || anchorRight ? '' : '-translate-x-1/2';
                  return (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    onClick={(e) => e.stopPropagation()}
                    style={{ ...horizStyle, ...vertStyle }}
                    className={`absolute ${translate} z-10 w-[min(260px,calc(100%-1rem))] md:w-auto md:max-w-xs bg-white border-2 border-indigo-200 rounded-xl shadow-xl p-3`}
                  >
                    <div className="flex items-start gap-2">
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-indigo-600 text-white font-black text-xs shrink-0">
                        {a.label}
                      </span>
                      <div className="min-w-0">
                        {a.title && (
                          <p className="text-sm font-bold text-slate-900 leading-snug mb-0.5">{a.title}</p>
                        )}
                        <p className="text-sm text-slate-700 leading-snug">{a.comment}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClose();
                      }}
                      className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-white border border-slate-200 shadow flex items-center justify-center text-slate-400 hover:text-slate-700"
                      aria-label="Close"
                    >
                      <X size={12} strokeWidth={3} />
                    </button>
                  </motion.div>
                  );
                })()}
              </React.Fragment>
            );
          });
          })()}
        </div>
      </div>
    </div>
  );
};

const ReadContent: React.FC<{
  step: Extract<SectionStep, { type: 'READ' }>;
  onFinished: () => void;
  contentFinished: boolean;
  onReadingChange?: (state: { done: (() => void) | null; canFinish: boolean }) => void;
  isFs: boolean;
  onToggleFs: () => void;
}> = ({ step, onFinished, contentFinished, onReadingChange, isFs, onToggleFs }) => {
  const pdfSrc = step.pdfLocalPath || step.pdfUrl;
  const annotations = step.annotations ?? [];
  const isAnnotated = !!step.imageUrl && annotations.length > 0;
  const MIN_DWELL_MS = 4000;

  // Auto-landscape for Read (images / annotated slides) and Embed (iframes /
  // PDFs) — same behaviour as the video step: a portrait touch device rotates
  // the whole surface into landscape for a larger viewing area. The toggle lets
  // users return to portrait; physically rotating cancels it automatically.
  const hasContent = Boolean(step.imageUrl || step.content || pdfSrc);
  const portraitTouch = usePortraitTouch();
  const [optOut, setOptOut] = useState(false);
  const rotated = portraitTouch && !optOut && hasContent;

  useEffect(() => {
    if (!rotated) return;
    const so: any = (typeof screen !== 'undefined' ? (screen as any).orientation : null);
    try {
      so?.lock?.('landscape')?.catch?.(() => {});
    } catch {
      /* unsupported */
    }
    return () => {
      try {
        so?.unlock?.();
      } catch {
        /* unsupported */
      }
    };
  }, [rotated]);

  const [canFinishDwell, setCanFinishDwell] = useState(false);
  const [openedPins, setOpenedPins] = useState<Set<number>>(new Set());
  const [activePin, setActivePin] = useState<number | null>(null);
  // Landscape: tap the surface to toggle the floating Exit / Done pills, so they
  // behave like the video controls and don't occupy layout space.
  const [lsControls, setLsControls] = useState(true);

  useEffect(() => {
    setCanFinishDwell(false);
    setOpenedPins(new Set());
    setActivePin(null);
    const t = setTimeout(() => setCanFinishDwell(true), MIN_DWELL_MS);
    return () => clearTimeout(t);
  }, [step.pdfUrl, step.pdfLocalPath, step.content, step.imageUrl]);

  const canFinish = isAnnotated
    ? openedPins.size >= annotations.length
    : canFinishDwell;

  useEffect(() => {
    if (contentFinished) {
      onReadingChange?.({ done: null, canFinish: false });
      return;
    }
    onReadingChange?.({ done: onFinished, canFinish });
    return () => onReadingChange?.({ done: null, canFinish: false });
  }, [onReadingChange, onFinished, canFinish, contentFinished]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className={rotated ? 'fixed z-[70] flex flex-col bg-slate-50' : 'absolute inset-0 flex flex-col bg-slate-50'}
      style={
        rotated
          ? {
              // Rotate 90° about the top-left corner; dynamic viewport units keep
              // the surface flush with the visible area on mobile browsers.
              top: 0,
              left: '100dvw',
              width: '100dvh',
              height: '100dvw',
              transformOrigin: 'top left',
              transform: 'rotate(90deg)',
            }
          : undefined
      }
    >
      {/* Portrait: offer a button to enter landscape. In landscape the Exit
          pill (top-left, below) handles going back. */}
      {portraitTouch && hasContent && !rotated && (
        <button
          type="button"
          onClick={() => setOptOut((v) => !v)}
          className="absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-black/55 backdrop-blur text-white text-sm font-bold ring-1 ring-white/15 hover:bg-black/70 transition-colors"
          aria-label="Switch to landscape view"
        >
          <RotateCcw size={18} strokeWidth={2.5} /> Landscape
        </button>
      )}

      {/* Landscape → Exit / Done float top-left as translucent pills that
          auto-hide on tap, matching the video controls and freeing full screen. */}
      {rotated && (
        <div
          className={`absolute top-3 left-3 z-20 flex items-center gap-2 transition-opacity duration-200 ${
            lsControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <button
            type="button"
            onClick={() => setOptOut(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-black/55 backdrop-blur text-white text-xs font-bold ring-1 ring-white/15 hover:bg-black/70 transition-colors"
          >
            <Minimize size={15} strokeWidth={2.5} /> Exit
          </button>
          {!contentFinished && (
            <button
              type="button"
              onClick={onFinished}
              disabled={!canFinish}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-black/55 backdrop-blur text-white text-xs font-bold ring-1 ring-white/15 hover:bg-black/70 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              {canFinish ? 'Done' : 'Reading…'} <ChevronRight size={15} strokeWidth={2.5} />
            </button>
          )}
        </div>
      )}
      <div
        className="flex-1 min-h-0 overflow-hidden relative"
        onClick={rotated ? () => setLsControls((v) => !v) : undefined}
      >
        {step.imageUrl && isAnnotated ? (
          <AnnotatedImage
            src={step.imageUrl}
            alt={step.title || 'Annotated reading'}
            annotations={annotations}
            openedPins={openedPins}
            activePin={activePin}
            onPinOpen={(i) => {
              setActivePin(i);
              setOpenedPins((prev) => {
                if (prev.has(i)) return prev;
                const next = new Set(prev);
                next.add(i);
                return next;
              });
            }}
            onClose={() => setActivePin(null)}
          />
        ) : step.imageUrl ? (
          <img
            src={step.imageUrl}
            alt={step.title || 'Reading material'}
            className="w-full h-full object-contain bg-white"
          />
        ) : step.content ? (
          <div className="absolute inset-0 overflow-y-auto p-6 md:p-10">
            <div className="max-w-3xl mx-auto prose prose-slate prose-sm md:prose-base whitespace-pre-wrap text-slate-700 leading-relaxed">
              {step.content}
            </div>
          </div>
        ) : pdfSrc ? (
          <iframe
            src={pdfSrc}
            className="w-full h-full border-0 absolute inset-0 bg-slate-200"
            title="Slides"
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-12 text-slate-400 h-full">
            <FileText size={64} className="mb-4 opacity-50" />
            <p>No reading material for this step.</p>
          </div>
        )}
      </div>
      {/* In landscape the Exit / Done pills float over the content (top-left),
          so we drop the solid toolbar there. */}
      {!rotated && (
        <StepToolbar>
          <FullscreenButton isFs={isFs} onToggle={onToggleFs} />
          {!contentFinished && (
            <button
              onClick={onFinished}
              disabled={!canFinish}
              className="relative px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-600 disabled:text-slate-400 disabled:cursor-not-allowed rounded-lg text-sm font-bold text-white transition-colors flex items-center justify-center gap-2 shrink-0 basis-full w-full md:basis-auto md:w-auto"
            >
              {canFinish ? "I'm done reading" : 'Reading…'} <ChevronRight size={16} />
              {canFinish && <ForwardCursor />}
            </button>
          )}
        </StepToolbar>
      )}
    </motion.div>
  );
};

// ---------------------------------------------------------------------------
// Overlays
// ---------------------------------------------------------------------------

const Backdrop: React.FC<{ children: React.ReactNode; tone?: 'dark' | 'light' }> = ({
  children,
  tone = 'dark',
}) => (
  <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    className={`absolute inset-0 z-20 flex items-center justify-center p-4 ${
      tone === 'dark' ? 'bg-slate-900/85 backdrop-blur-sm' : 'bg-white/85 backdrop-blur-sm'
    }`}
  >
    {children}
  </motion.div>
);

const IntroOverlay: React.FC<{
  section: Section;
  steps: SectionStep[];
  alreadyCompleted: boolean;
  onStart: () => void;
}> = ({ section, alreadyCompleted, onStart }) => {
  return (
    <Backdrop tone="light">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 overflow-hidden flex flex-col items-center justify-center text-center px-6 py-8 bg-gradient-to-br from-amber-50 via-rose-50 to-indigo-100"
      >
        {/* Floating decorative shapes */}
        <motion.div
          aria-hidden
          initial={{ y: -10, opacity: 0 }}
          animate={{ y: [0, -12, 0], opacity: 1 }}
          transition={{ y: { repeat: Infinity, duration: 4, ease: 'easeInOut' }, opacity: { duration: 0.5 } }}
          className="absolute top-6 left-6 md:top-10 md:left-12 text-3xl md:text-5xl select-none"
        >
          🌟
        </motion.div>
        <motion.div
          aria-hidden
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: [0, 12, 0], opacity: 1 }}
          transition={{ y: { repeat: Infinity, duration: 5, ease: 'easeInOut', delay: 0.5 }, opacity: { duration: 0.5 } }}
          className="absolute bottom-10 right-8 md:bottom-16 md:right-16 text-3xl md:text-5xl select-none"
        >
          🎈
        </motion.div>
        <motion.div
          aria-hidden
          initial={{ rotate: -15, opacity: 0 }}
          animate={{ rotate: [-15, 15, -15], opacity: 1 }}
          transition={{ rotate: { repeat: Infinity, duration: 6, ease: 'easeInOut' }, opacity: { duration: 0.5 } }}
          className="absolute top-12 right-10 md:top-16 md:right-20 text-2xl md:text-4xl select-none"
        >
          ✨
        </motion.div>
        <motion.div
          aria-hidden
          initial={{ rotate: 10, opacity: 0 }}
          animate={{ rotate: [10, -10, 10], opacity: 1 }}
          transition={{ rotate: { repeat: Infinity, duration: 7, ease: 'easeInOut', delay: 1 }, opacity: { duration: 0.5 } }}
          className="absolute bottom-8 left-10 md:bottom-14 md:left-20 text-2xl md:text-4xl select-none"
        >
          📚
        </motion.div>

        {/* Mascot / Rocket */}
        <motion.div
          initial={{ y: 30, scale: 0.6, opacity: 0 }}
          animate={{ y: 0, scale: 1, opacity: 1 }}
          transition={{ delay: 0.15, type: 'spring', stiffness: 180, damping: 14 }}
          className="relative mb-4"
        >
          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-10 h-1.5 rounded-full bg-indigo-900/10 blur-[2px]" />
        </motion.div>

        <motion.h2
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="text-xl md:text-3xl font-extrabold text-slate-900 mb-3 leading-tight max-w-xl"
        >
          {section.title}
        </motion.h2>

        {section.description && (
          <motion.p
            initial={{ y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="text-slate-600 mb-6 text-sm md:text-base max-w-md leading-relaxed"
          >
            {section.description}
          </motion.p>
        )}

        <motion.button
          initial={{ y: 10, opacity: 0, scale: 0.95 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          transition={{ delay: 0.6, type: 'spring', stiffness: 200 }}
          whileHover={{ scale: 1.05, y: -2 }}
          whileTap={{ scale: 0.97 }}
          onClick={onStart}
          className="relative bg-gradient-to-r from-indigo-600 to-blue-500 hover:from-indigo-700 hover:to-blue-600 text-white px-10 md:px-14 py-3.5 md:py-4 rounded-2xl font-extrabold text-base md:text-lg shadow-xl shadow-indigo-300 transition-shadow flex items-center justify-center gap-2"
        >
          {alreadyCompleted ? "Let's Go Again!" : "Let's Start! 🚀"}
          <ForwardCursor />
        </motion.button>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="text-[11px] md:text-xs text-slate-400 mt-4 font-medium"
        >
          Tip: it's okay to try again. Mistakes help your brain grow! 🧠
        </motion.p>
      </motion.div>
    </Backdrop>
  );
};

const CountdownOverlay: React.FC<{ label: string; onDone: () => void }> = ({ label, onDone }) => {
  const [n, setN] = useState<number | 'GO'>(3);
  useEffect(() => {
    if (n === 'GO') {
      const t = setTimeout(onDone, 600);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      setN((prev) => (prev === 1 ? 'GO' : (prev as number) - 1));
    }, 800);
    return () => clearTimeout(t);
  }, [n, onDone]);

  return (
    <Backdrop>
      <div className="text-center text-white">
        <p className="text-indigo-300 text-sm md:text-base font-bold uppercase tracking-wider mb-3">
          Up next · {label}
        </p>
        <AnimatePresence mode="wait">
          <motion.div
            key={String(n)}
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 1.6, opacity: 0 }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
            className={`font-black ${n === 'GO' ? 'text-6xl md:text-8xl text-emerald-400' : 'text-7xl md:text-9xl'}`}
          >
            {n}
          </motion.div>
        </AnimatePresence>
      </div>
    </Backdrop>
  );
};

const QuestionOverlay: React.FC<{
  question: Question;
  questionNumber: number;
  totalQuestions: number;
  onCorrect: () => void;
  isFs: boolean;
  onToggleFs: () => void;
}> = ({ question, questionNumber, totalQuestions, onCorrect, isFs, onToggleFs }) => {
  const [selected, setSelected] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<'idle' | 'wrong' | 'correct'>('idle');
  // Holds the pending advance/reset timer so it can be cancelled when the
  // question changes or the overlay unmounts (a click handler's returned
  // cleanup is discarded, so it must be tracked explicitly).
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset when the question changes
  useEffect(() => {
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    setSelected(null);
    setFeedback('idle');
  }, [question.id]);

  // Cancel any pending timer on unmount.
  useEffect(() => () => { if (feedbackTimer.current) clearTimeout(feedbackTimer.current); }, []);

  const handleSelect = (idx: number) => {
    if (feedback === 'correct') return;
    setSelected(idx);
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    if (idx === question.correctAnswer) {
      setFeedback('correct');
      // Brief celebration, then advance
      feedbackTimer.current = setTimeout(onCorrect, 1100);
    } else {
      setFeedback('wrong');
      // Shake + allow retry
      feedbackTimer.current = setTimeout(() => setFeedback('idle'), 700);
    }
  };

  return (
    <motion.div
      key={feedback}
      initial={{ opacity: 0 }}
      animate={
        feedback === 'wrong'
          ? { x: [0, -10, 10, -10, 10, 0], opacity: 1 }
          : { opacity: 1 }
      }
      exit={{ opacity: 0 }}
      transition={{ duration: feedback === 'wrong' ? 0.4 : 0.25 }}
      className="absolute inset-0 z-20 bg-gradient-to-br from-white via-indigo-50 to-blue-50 flex flex-col overflow-hidden"
    >
      <div className="flex-1 min-h-0 flex flex-col px-5 py-5 md:px-8 md:py-6 overflow-y-auto">
        <div className="w-full max-w-3xl mx-auto flex flex-col">
          <div className="flex justify-between items-center mb-3 shrink-0">
            <p className="text-xs md:text-sm font-bold uppercase tracking-widest text-indigo-600">
              Question {questionNumber} of {totalQuestions}
            </p>
            <div className="flex gap-1.5">
              {Array.from({ length: totalQuestions }).map((_, i) => (
                <span
                  key={i}
                  className={`h-2 rounded-full transition-all ${
                    i < questionNumber - 1
                      ? 'w-2 bg-emerald-500'
                      : i === questionNumber - 1
                        ? 'w-6 bg-indigo-600'
                        : 'w-2 bg-slate-200'
                  }`}
                />
              ))}
            </div>
          </div>
          <h3 className="text-lg md:text-xl font-extrabold text-slate-900 mb-4 leading-snug shrink-0">
            {renderQuestionText(question.question)}
          </h3>
          {question.imageUrl && (
            <div className="self-start mb-4 shrink-0">
              <QuestionImage
                imageUrl={question.imageUrl}
                question={renderQuestionText(question.question)}
                eyebrow={`Question ${questionNumber} of ${totalQuestions}`}
                resetKey={question.id}
                boxClassName="w-[320px] h-[240px] rounded-xl border border-slate-200 bg-slate-50 p-1.5 shadow-sm"
                imgClassName="w-full h-full object-contain rounded-lg bg-white"
              />
            </div>
          )}
          <div className="flex flex-col gap-2.5 md:gap-3 mt-4 md:mt-6">
            {question.options.map((opt, idx) => {
              const isSelected = selected === idx;
              const isCorrectOpt = idx === question.correctAnswer;
              let cls =
                'w-full text-left px-4 py-3 md:px-5 md:py-3.5 rounded-xl border-2 transition-all font-medium flex justify-between items-center text-sm md:text-base shadow-sm ';
              if (feedback === 'correct') {
                if (isCorrectOpt) cls += 'bg-emerald-50 border-emerald-500 text-emerald-800';
                else cls += 'bg-white border-slate-100 text-slate-400';
              } else if (feedback === 'wrong' && isSelected) {
                cls += 'bg-rose-50 border-rose-400 text-rose-700';
              } else if (isSelected) {
                cls += 'bg-indigo-50 border-indigo-500 text-indigo-700';
              } else {
                cls +=
                  'bg-white border-slate-200 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/60';
              }
              return (
                <button
                  key={idx}
                  onClick={() => handleSelect(idx)}
                  disabled={feedback === 'correct'}
                  className={cls}
                >
                  <span>{renderQuestionText(opt)}</span>
                  {feedback === 'correct' && isCorrectOpt && (
                    <Check size={18} className="text-emerald-600 shrink-0 ml-2" />
                  )}
                  {feedback === 'wrong' && isSelected && (
                    <X size={18} className="text-rose-600 shrink-0 ml-2" />
                  )}
                </button>
              );
            })}
          </div>
          <AnimatePresence>
            {feedback === 'wrong' && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-3 px-3 py-2.5 bg-rose-50 border-2 border-rose-200 rounded-xl text-center text-rose-700 font-medium text-sm md:text-base shrink-0"
              >
                Not quite — give it another try. You can do it! 💪
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <AnimatePresence>
          {feedback === 'correct' && <CorrectCelebration />}
        </AnimatePresence>
      </div>
      <StepToolbar>
        <FullscreenButton isFs={isFs} onToggle={onToggleFs} />
      </StepToolbar>
    </motion.div>
  );
};

const CONFETTI_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#3b82f6', '#a855f7'];

const CorrectCelebration: React.FC = () => {
  const pieces = useMemo(
    () =>
      Array.from({ length: 36 }).map((_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 0.2,
        duration: 1.2 + Math.random() * 0.9,
        rotate: Math.random() * 360,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        size: 8 + Math.random() * 8,
        drift: (Math.random() - 0.5) * 120,
      })),
    [],
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-30 flex items-center justify-center bg-emerald-900/30 backdrop-blur-sm overflow-hidden"
    >
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          initial={{ y: -40, x: 0, opacity: 0, rotate: 0 }}
          animate={{ y: '110%', x: p.drift, opacity: [0, 1, 1, 0], rotate: p.rotate }}
          transition={{ duration: p.duration, delay: p.delay, ease: 'easeIn' }}
          className="absolute top-0 rounded-sm"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size * 0.5,
            backgroundColor: p.color,
          }}
        />
      ))}
      <motion.div
        initial={{ scale: 0.6, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.8, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 220, damping: 16 }}
        className="relative bg-white rounded-3xl shadow-2xl border-4 border-emerald-300 px-8 py-8 md:px-12 md:py-10 max-w-sm w-[80%] text-center"
      >
        <motion.div
          initial={{ scale: 0, rotate: -30 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ delay: 0.15, type: 'spring', stiffness: 240, damping: 12 }}
          className="mx-auto w-20 h-20 md:w-24 md:h-24 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-300 mb-4"
        >
          <Check size={48} className="text-white" strokeWidth={3.5} />
        </motion.div>
        <motion.h3
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.25 }}
          className="text-2xl md:text-3xl font-extrabold text-emerald-700 mb-1"
        >
          Correct! 🎉
        </motion.h3>
        <motion.p
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.35 }}
          className="text-slate-600 font-medium text-sm md:text-base"
        >
          Great job! Keep it up! ⭐
        </motion.p>
      </motion.div>
    </motion.div>
  );
};

const StepDoneOverlay: React.FC<{
  nextStep: SectionStep | undefined;
  onReady: () => void;
}> = ({ nextStep, onReady }) => {
  const NextIcon = nextStep ? stepMeta[nextStep.type].icon : ChevronRight;
  return (
    <Backdrop tone="light">
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full p-6 md:p-10 text-center"
      >
        <motion.div
          initial={{ rotate: -20, scale: 0.6 }}
          animate={{ rotate: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 200 }}
          className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center mb-4 shadow-lg shadow-emerald-200"
        >
          <PartyPopper size={28} className="text-white" strokeWidth={2.5} />
        </motion.div>
        <h2 className="text-2xl md:text-3xl font-extrabold text-slate-900 mb-2">
          Congrats! 🎉
        </h2>
        {nextStep ? (
          <>
            <p className="text-slate-500 mb-6 text-sm md:text-base">
              Moving on to{' '}
              <span className="font-bold text-slate-800">
                {nextStep.title || stepMeta[nextStep.type].label}
              </span>
              . Ready?
            </p>
            <button
              onClick={onReady}
              className="relative w-full md:w-auto bg-indigo-600 hover:bg-indigo-700 text-white px-10 py-4 rounded-2xl font-bold text-lg shadow-xl hover:shadow-indigo-200 hover:-translate-y-1 transition-all flex items-center justify-center gap-2 mx-auto"
            >
              <NextIcon size={20} /> Yes, let's go!
              <ForwardCursor />
            </button>
          </>
        ) : (
          <button
            onClick={onReady}
            className="relative w-full md:w-auto bg-indigo-600 hover:bg-indigo-700 text-white px-10 py-4 rounded-2xl font-bold text-lg shadow-xl hover:shadow-indigo-200 hover:-translate-y-1 transition-all flex items-center justify-center gap-2 mx-auto"
          >
            Continue <ChevronRight size={20} />
            <ForwardCursor />
          </button>
        )}
      </motion.div>
    </Backdrop>
  );
};

const CompleteOverlay: React.FC<{
  sectionTitle: string;
  isLastSection: boolean;
  onContinue: () => void;
  onReplay: () => void;
  onDoneChapter?: () => void;
}> = ({ sectionTitle, isLastSection, onContinue, onReplay, onDoneChapter }) => (
  <Backdrop tone="light">
    <motion.div
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 0.9, opacity: 0 }}
      className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full p-6 md:p-10 text-center"
    >
      <motion.div
        initial={{ rotate: -20, scale: 0.6 }}
        animate={{ rotate: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 200 }}
        className="w-20 h-20 mx-auto rounded-3xl bg-gradient-to-br from-amber-400 to-amber-500 flex items-center justify-center mb-4 shadow-lg shadow-amber-200"
      >
        <Trophy size={36} className="text-white" strokeWidth={2.5} />
      </motion.div>
      <p className="text-xs font-bold uppercase tracking-wider text-amber-500 mb-1">
        Part complete!
      </p>
      <h2 className="text-2xl md:text-3xl font-extrabold text-slate-900 mb-2">
        {sectionTitle}
      </h2>
      <p className="text-slate-500 mb-6 text-sm md:text-base">
        {isLastSection
          ? "You've finished every part of this chapter. Outstanding work!"
          : "You're crushing it. Ready for the next Part?"}
      </p>
      <div className="flex flex-col gap-2">
        {isLastSection ? (
          <button
            onClick={() => onDoneChapter?.()}
            className="relative w-full bg-emerald-600 hover:bg-emerald-700 text-white px-8 py-4 rounded-2xl font-bold text-lg shadow-xl hover:shadow-emerald-200 hover:-translate-y-1 transition-all flex items-center justify-center gap-2"
          >
            <CheckCircle size={20} /> Done
            <ForwardCursor tone="emerald" />
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              onClick={onReplay}
              className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 px-6 py-4 rounded-2xl font-bold transition-all"
            >
              Replay Part
            </button>
            <button
              onClick={onContinue}
              className="relative flex-[2] bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-4 rounded-2xl font-bold text-lg shadow-xl hover:shadow-indigo-200 hover:-translate-y-1 transition-all flex items-center justify-center gap-2"
            >
              Next Part <ChevronRight size={20} />
              <ForwardCursor />
            </button>
          </div>
        )}
      </div>
    </motion.div>
  </Backdrop>
);

// ===========================================================================
// ChapterIntro — welcome + objectives + Part chooser shown when a learner
// first opens a chapter. Picking a later part triggers a placement test.
// ===========================================================================

const partLabel = (s: Section, idx: number) =>
  s.id === 'summary' ? 'Summary' : `Part ${idx + 1}`;

const ChapterIntro: React.FC<{
  chapter: Chapter;
  unit: Unit;
  subjectName: string;
  sections: Section[];
  sectionStatus: { completed: boolean }[];
  onPickPart: (idx: number) => void;
}> = ({ chapter, unit, subjectName, sections, sectionStatus, onPickPart }) => {
  const objectives = chapter.objectives ?? [];
  const prerequisites = chapter.prerequisites ?? [];
  const description = chapter.description ?? '';
  const hasObjectives = objectives.length > 0;
  const hasPrereqs = prerequisites.length > 0;

  // Dynamic step list: intro is always first; objectives + prereqs included
  // only when present; parts chooser is always last.
  type StepKind = 'intro' | 'objectives' | 'prereqs' | 'parts';
  const stepOrder: StepKind[] = [
    'intro',
    ...(hasObjectives ? (['objectives'] as StepKind[]) : []),
    ...(hasPrereqs ? (['prereqs'] as StepKind[]) : []),
    'parts',
  ];
  const [stepIdx, setStepIdx] = useState(0);
  const current = stepOrder[stepIdx];
  const goNext = () => setStepIdx((i) => Math.min(i + 1, stepOrder.length - 1));
  const goBack = () => setStepIdx((i) => Math.max(i - 1, 0));

  const [checkedPrereqs, setCheckedPrereqs] = useState<boolean[]>(() =>
    prerequisites.map(() => false),
  );
  const allChecked = checkedPrereqs.every(Boolean);
  const [showPrereqWarning, setShowPrereqWarning] = useState(false);
  const toggleCheck = (i: number) =>
    setCheckedPrereqs((arr) => arr.map((v, j) => (j === i ? !v : v)));
  const handlePrereqNext = () => {
    if (allChecked) {
      setShowPrereqWarning(false);
      goNext();
    } else {
      setShowPrereqWarning(true);
    }
  };
  const confirmKnowAll = () => {
    setCheckedPrereqs((arr) => arr.map(() => true));
    setShowPrereqWarning(false);
    goNext();
  };

  const stepDots = (
    <div className="flex gap-1.5 justify-center mt-5">
      {stepOrder.map((_, i) => (
        <span
          key={i}
          className={`h-2 rounded-full transition-all ${
            i === stepIdx ? 'w-6 bg-indigo-600' : i < stepIdx ? 'w-2 bg-emerald-500' : 'w-2 bg-slate-200'
          }`}
        />
      ))}
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex-1 min-h-0 flex flex-col bg-gradient-to-br from-indigo-50 via-white to-blue-50 overflow-hidden"
    >
      <div className="flex-1 flex items-center justify-center px-5 py-6 md:px-8 md:py-8 min-h-0">
        <AnimatePresence mode="wait">
          {current === 'intro' && (
            <motion.div
              key="intro"
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              transition={{ duration: 0.25 }}
              className="w-full max-w-3xl max-h-full overflow-hidden bg-white rounded-3xl border-2 border-indigo-100 shadow-md p-8 md:p-12 text-center"
            >
              <p className="text-xs md:text-sm font-extrabold uppercase tracking-widest text-indigo-600 mb-3">
                👋 Welcome · {subjectName} · {unit.title}
              </p>
              <h2 className="text-2xl md:text-4xl font-extrabold text-slate-900 leading-tight mb-4">
                {chapter.title}
              </h2>
              <p className="text-slate-600 text-base md:text-lg leading-relaxed max-w-2xl mx-auto">
                {description}
              </p>
              <button
                onClick={goNext}
                className="mt-6 inline-flex items-center gap-1.5 bg-gradient-to-r from-indigo-600 to-blue-500 hover:from-indigo-700 hover:to-blue-600 text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-md shadow-indigo-200 transition-shadow"
              >
                Next <ArrowRight size={16} />
              </button>
              {stepDots}
            </motion.div>
          )}

          {current === 'objectives' && (
            <motion.div
              key="objectives"
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              transition={{ duration: 0.25 }}
              className="w-full max-w-2xl bg-white rounded-3xl border-2 border-indigo-100 shadow-md p-6 md:p-8"
            >
              <div className="flex items-center gap-2 mb-4">
                <div className="w-9 h-9 md:w-10 md:h-10 rounded-full bg-gradient-to-br from-indigo-500 to-blue-500 flex items-center justify-center shadow shadow-indigo-200">
                  <Target size={18} className="text-white" strokeWidth={3} />
                </div>
                <h3 className="text-lg md:text-xl font-extrabold text-slate-900">
                  What you'll learn
                </h3>
              </div>
              <ul className="space-y-2.5 mb-4">
                {objectives.map((obj, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 text-sm md:text-base text-slate-700"
                  >
                    <Check
                      size={18}
                      className="text-emerald-500 shrink-0 mt-0.5"
                      strokeWidth={3}
                    />
                    <span>{obj}</span>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between mt-6 gap-3">
                <button
                  onClick={goBack}
                  className="inline-flex items-center gap-1 px-4 py-2.5 rounded-2xl font-bold text-slate-600 hover:bg-slate-100 text-sm md:text-base"
                >
                  <ChevronLeft size={16} /> Back
                </button>
                <button
                  onClick={goNext}
                  className="inline-flex items-center gap-2 bg-gradient-to-r from-indigo-600 to-blue-500 hover:from-indigo-700 hover:to-blue-600 text-white px-6 md:px-8 py-3 rounded-2xl font-extrabold text-sm md:text-base shadow-lg shadow-indigo-200 transition-shadow"
                >
                  Next <ArrowRight size={18} />
                </button>
              </div>
              {stepDots}
            </motion.div>
          )}

          {current === 'prereqs' && (
            <motion.div
              key="prereqs"
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              transition={{ duration: 0.25 }}
              className="w-full max-w-2xl bg-white rounded-3xl border-2 border-amber-100 shadow-md p-6 md:p-8"
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="w-9 h-9 md:w-10 md:h-10 rounded-full bg-gradient-to-br from-amber-500 to-amber-500 flex items-center justify-center shadow shadow-amber-200">
                  <AlertTriangle size={18} className="text-white" strokeWidth={3} />
                </div>
                <h3 className="text-lg md:text-xl font-extrabold text-slate-900">
                  You Should Know
                </h3>
              </div>
              <p className="text-xs md:text-sm text-slate-500 mb-4">
                Tick each one you're comfortable with before you keep going.
              </p>
              <ul className="space-y-2">
                {prerequisites.map((p, i) => {
                  const checked = checkedPrereqs[i];
                  return (
                    <li key={i}>
                      <label
                        className={`flex items-start gap-3 cursor-pointer rounded-xl border-2 px-3 py-2.5 transition-colors ${
                          checked
                            ? 'border-emerald-300 bg-emerald-50'
                            : 'border-slate-200 hover:border-amber-300'
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${
                            checked
                              ? 'border-emerald-500 bg-emerald-500'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {checked && <Check size={14} className="text-white" strokeWidth={4} />}
                        </span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCheck(i)}
                          className="sr-only"
                        />
                        <span className="text-sm md:text-base text-slate-700">{p}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>

              {showPrereqWarning && !allChecked && (
                <div className="mt-4 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4">
                  <p className="text-sm font-bold text-amber-800 mb-2">
                    Please check every box so we know you're ready.
                  </p>
                  <p className="text-xs text-amber-700 mb-3">
                    If you already know all of these, tap the button below to confirm.
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={confirmKnowAll}
                      className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-700 text-white px-3.5 py-2 rounded-xl font-bold text-xs"
                    >
                      <Check size={14} strokeWidth={3} /> I know all of these
                    </button>
                    <button
                      onClick={() => setShowPrereqWarning(false)}
                      className="inline-flex items-center px-3.5 py-2 rounded-xl font-bold text-xs text-amber-800 hover:bg-amber-100"
                    >
                      Let me check
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between mt-6 gap-3">
                <button
                  onClick={goBack}
                  className="inline-flex items-center gap-1 px-4 py-2.5 rounded-2xl font-bold text-slate-600 hover:bg-slate-100 text-sm md:text-base"
                >
                  <ChevronLeft size={16} /> Back
                </button>
                <button
                  onClick={handlePrereqNext}
                  className={`inline-flex items-center gap-2 px-6 md:px-8 py-3 rounded-2xl font-extrabold text-sm md:text-base shadow-lg transition-all ${
                    allChecked
                      ? 'bg-gradient-to-r from-indigo-600 to-blue-500 hover:from-indigo-700 hover:to-blue-600 text-white shadow-indigo-200'
                      : 'bg-slate-200 text-slate-500 shadow-slate-200 hover:bg-slate-300'
                  }`}
                >
                  Next <ArrowRight size={18} />
                </button>
              </div>
              {stepDots}
            </motion.div>
          )}

          {current === 'parts' && (
            <motion.div
              key="parts"
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              transition={{ duration: 0.25 }}
              className="w-full max-w-3xl bg-white rounded-3xl border-2 border-indigo-100 shadow-md p-6 md:p-8 flex flex-col min-h-0 max-h-full"
            >
              <div className="flex items-center justify-between mb-4 shrink-0">
                <h3 className="text-lg md:text-xl font-extrabold text-slate-900">
                  Choose where to start
                </h3>
                <span className="text-xs md:text-sm font-bold text-slate-500">
                  {sectionStatus.filter((s) => s.completed).length}/{sections.length} done
                </span>
              </div>
              {sections.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center mb-3">
                    <FileText size={22} className="text-indigo-500" strokeWidth={2.5} />
                  </div>
                  <p className="text-sm md:text-base font-bold text-slate-700 mb-1">
                    No parts published yet
                  </p>
                  <p className="text-xs md:text-sm text-slate-500 max-w-sm">
                    Your teacher hasn't published any lessons for this chapter. Check back soon!
                  </p>
                </div>
              ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto pr-1">
                {sections.map((s, idx) => {
                  const done = sectionStatus[idx].completed;
                  const needsTest = idx > 0;
                  return (
                    <button
                      key={`part-btn-${idx}`}
                      onClick={() => onPickPart(idx)}
                      className={`text-left bg-white border-2 rounded-xl px-3 py-2.5 md:px-3.5 md:py-3 transition-all hover:shadow-md ${
                        done
                          ? 'border-emerald-300 hover:border-emerald-400'
                          : 'border-slate-200 hover:border-indigo-400'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            done
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-indigo-100 text-indigo-700'
                          }`}
                        >
                          {done && <Check size={10} strokeWidth={3} />}
                          {partLabel(s, idx)}
                        </span>
                        {needsTest && !done && (
                          <span className="text-[10px] font-bold text-amber-600 inline-flex items-center gap-1">
                            <Target size={10} strokeWidth={3} /> Test first
                          </span>
                        )}
                      </div>
                      <p className="font-extrabold text-slate-900 text-sm leading-tight mb-0.5">
                        {s.title}
                      </p>
                      <p className="text-[11px] md:text-xs text-slate-500 inline-flex items-center gap-1">
                        {done ? 'Replay this part' : 'Start this part'}
                        <ArrowRight size={11} />
                      </p>
                    </button>
                  );
                })}
              </div>
              )}
              <div className="flex items-center justify-start mt-2 shrink-0 order-last">
                <button
                  onClick={goBack}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold bg-indigo-600 hover:bg-indigo-700 text-white text-xs shadow-sm shadow-indigo-200 transition-colors"
                >
                  <ChevronLeft size={13} /> Back
                </button>
              </div>
              {stepDots}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
};

// ===========================================================================
// PlacementTest — when a learner jumps ahead, run all questions from prior
// parts (across all steps). One wrong → bounce them to the start of the
// part the failed question came from.
// ===========================================================================

interface PlacementQ {
  question: Question;
  sectionIdx: number;
}

const PlacementTest: React.FC<{
  sections: Section[];
  targetIdx: number;
  onPass: () => void;
  onFail: (failedSectionIdx: number) => void;
  onCancel: () => void;
}> = ({ sections, targetIdx, onPass, onFail, onCancel }) => {
  const pool: PlacementQ[] = useMemo(() => {
    const out: PlacementQ[] = [];
    for (let i = 0; i < targetIdx; i++) {
      const sec = sections[i];
      const steps = deriveStepsForSection(sec);
      steps.forEach((st) => {
        if ('questions' in st && st.questions) {
          st.questions.forEach((q) => out.push({ question: q, sectionIdx: i }));
        }
      });
    }
    return out;
  }, [sections, targetIdx]);

  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const pickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (pool.length === 0) onPass();
  }, [pool.length, onPass]);

  // Cancel any pending advance/fail timer on unmount.
  useEffect(() => () => { if (pickTimer.current) clearTimeout(pickTimer.current); }, []);

  if (pool.length === 0) return null;

  const current = pool[idx];
  const total = pool.length;

  const handlePick = (i: number) => {
    if (feedback !== 'idle') return;
    setSelected(i);
    if (i === current.question.correctAnswer) {
      setFeedback('correct');
      pickTimer.current = setTimeout(() => {
        if (idx < total - 1) {
          setIdx(idx + 1);
          setSelected(null);
          setFeedback('idle');
        } else {
          onPass();
        }
      }, 650);
    } else {
      setFeedback('wrong');
      pickTimer.current = setTimeout(() => {
        onFail(current.sectionIdx);
      }, 1400);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex-1 flex flex-col bg-gradient-to-br from-amber-50 via-white to-indigo-50"
    >
      <div className="px-5 pt-4 md:px-8 md:pt-5">
        <div className="flex justify-between items-center mb-2">
          <span className="text-[10px] md:text-xs font-extrabold uppercase tracking-widest text-amber-700">
            Question {idx + 1} of {total}
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] md:text-xs font-bold text-rose-600">
            <AlertTriangle size={12} strokeWidth={3} /> One wrong answer sends you back
          </span>
        </div>
        <div className="w-full h-1.5 bg-amber-100 rounded-full overflow-hidden">
          <motion.div
            initial={false}
            animate={{ width: `${((idx + (feedback === 'correct' ? 1 : 0)) / total) * 100}%` }}
            transition={{ duration: 0.3 }}
            className="h-full bg-gradient-to-r from-amber-400 to-amber-500"
          />
        </div>
      </div>

      <div className="flex-1 flex flex-col px-5 py-5 md:px-8 md:py-6 min-h-0">
        <AnimatePresence mode="wait">
          <motion.div
            key={idx}
            initial={{ opacity: 0, x: 20 }}
            animate={
              feedback === 'wrong'
                ? { opacity: 1, x: [0, -10, 10, -10, 10, 0] }
                : { opacity: 1, x: 0 }
            }
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: feedback === 'wrong' ? 0.4 : 0.25 }}
            className="flex-1 flex flex-col min-h-0"
          >
            <h3 className="text-lg md:text-xl font-extrabold text-slate-900 mb-5 leading-snug">
              {renderQuestionText(current.question.question)}
            </h3>
            {current.question.imageUrl && (
              <div className="self-start mb-5">
                <QuestionImage
                  imageUrl={current.question.imageUrl}
                  question={renderQuestionText(current.question.question)}
                  eyebrow={`Question ${idx + 1} of ${total}`}
                  resetKey={current.question.id}
                  boxClassName="w-[320px] h-[240px] rounded-xl border border-slate-200 bg-slate-50 p-1.5 shadow-sm"
                  imgClassName="w-full h-full object-contain rounded-lg bg-white"
                />
              </div>
            )}
            <div className="flex flex-col gap-2.5 md:gap-3">
              {current.question.options.map((opt, i) => {
                const isSelected = selected === i;
                const isCorrectOpt = i === current.question.correctAnswer;
                let cls =
                  'w-full text-left px-4 py-3 md:px-5 md:py-3.5 rounded-xl border-2 transition-all font-medium flex justify-between items-center text-sm md:text-base shadow-sm ';
                if (feedback === 'correct' && isCorrectOpt) {
                  cls += 'bg-emerald-50 border-emerald-500 text-emerald-800';
                } else if (feedback === 'wrong' && isSelected) {
                  cls += 'bg-rose-50 border-rose-400 text-rose-700';
                } else if (feedback === 'wrong' && isCorrectOpt) {
                  cls += 'bg-emerald-50 border-emerald-300 text-emerald-700';
                } else if (isSelected) {
                  cls += 'bg-indigo-50 border-indigo-500 text-indigo-700';
                } else {
                  cls +=
                    'bg-white border-slate-200 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/60';
                }
                return (
                  <button
                    key={i}
                    disabled={feedback !== 'idle'}
                    onClick={() => handlePick(i)}
                    className={cls}
                  >
                    <span>{renderQuestionText(opt)}</span>
                    {feedback === 'correct' && isCorrectOpt && (
                      <Check size={18} className="text-emerald-600 shrink-0 ml-2" />
                    )}
                    {feedback === 'wrong' && isSelected && (
                      <X size={18} className="text-rose-600 shrink-0 ml-2" />
                    )}
                  </button>
                );
              })}
            </div>
            <AnimatePresence>
              {feedback === 'wrong' && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-4 px-4 py-3 bg-rose-50 border-2 border-rose-200 rounded-xl text-rose-700 font-bold text-sm md:text-base flex items-center gap-2"
                >
                  <AlertTriangle size={18} className="shrink-0" />
                  Not quite — let's start {partLabel(sections[current.sectionIdx], current.sectionIdx)} together.
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
};

// ---------------------------------------------------------------------------
// LearnDetailSkeleton — mirrors header, progress bar, and container layout
// ---------------------------------------------------------------------------

const LearnDetailSkeleton: React.FC = () => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8 w-full flex-1 flex flex-col">
        {/* Main container */}
        <div className="bg-white rounded-2xl md:rounded-[2rem] shadow-sm border border-slate-200 overflow-hidden flex flex-col relative h-[80vh] max-h-[720px] min-h-[520px]">
          {/* Body — mirrors intro card */}
          <div className="flex-1 min-h-0 flex items-center justify-center bg-gradient-to-br from-indigo-50 via-white to-blue-50 px-5 py-6 md:px-8 md:py-8">
            <div className="w-full max-w-3xl bg-white rounded-3xl border-2 border-indigo-100 shadow-md p-8 md:p-12 flex flex-col items-center text-center gap-4">
              <div className="h-3.5 md:h-4 w-56 max-w-full bg-slate-100 animate-pulse rounded" />
              <div className="h-8 md:h-10 w-3/4 max-w-lg bg-slate-100 animate-pulse rounded-lg" />
              <div className="w-full max-w-2xl space-y-2 mt-1">
                <div className="h-4 md:h-5 w-full bg-slate-100 animate-pulse rounded" />
                <div className="h-4 md:h-5 w-11/12 bg-slate-100 animate-pulse rounded" />
                <div className="h-4 md:h-5 w-5/6 bg-slate-100 animate-pulse rounded" />
              </div>
              <div className="mt-4 h-10 w-28 bg-slate-100 animate-pulse rounded-xl" />
              <div className="flex gap-1.5 mt-3">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={`h-2 rounded-full bg-slate-100 animate-pulse ${i === 0 ? 'w-6' : 'w-2'}`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Chapter-level nav footer */}
          <div className="bg-white border-t border-slate-100 py-4 px-4 md:px-6">
            <div className="flex justify-between items-center gap-3">
              <div className="h-10 md:h-11 w-28 md:w-36 bg-slate-100 animate-pulse rounded-xl" />
              <div className="flex gap-1.5 items-center">
                {[0, 1, 2, 3, 4].map((i) => (
                  <span
                    key={i}
                    className={`rounded-full bg-slate-100 animate-pulse ${
                      i === 0 ? 'w-3 h-1.5 md:w-4 md:h-2' : 'w-1.5 h-1.5 md:w-2 md:h-2'
                    }`}
                  />
                ))}
              </div>
              <div className="h-10 w-40 md:w-44 bg-slate-100 animate-pulse rounded-lg" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
