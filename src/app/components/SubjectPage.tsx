import React, { useCallback, useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { useParams, useNavigate } from 'react-router';
import { BookOpen, CheckCircle, Library, Zap, Target, Coffee, ClipboardList, CalendarClock, NotebookPen, Layers, Loader2, BookMarked } from 'lucide-react';
import { supabase } from '../../utils/supabase/client';
import { useOnlineStatus } from '../context/OnlineStatusContext';
import { cache, cacheKeys } from '../../utils/offlineCache';
import { Skeleton } from './Skeleton';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { WALKTHROUGHS } from '../data/walkthroughs';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import { MODE_STYLES, getSubjectStyle } from '../data/palette';

type SubjectRow = {
  id: string;
  name: string;
  description: string | null;
  status: string | null;
  grade: string | null;
};

export const SubjectPage: React.FC = () => {
  useWalkthrough(WALKTHROUGHS.subject);
  const { subjectId, classId } = useParams<{ subjectId: string; classId?: string }>();
  const subjectBase = classId ? `/classes/${classId}/subjects/${subjectId}` : `/subjects/${subjectId}`;
  const navigate = useNavigate();
  const { online } = useOnlineStatus();
  const [subject, setSubject] = useState<SubjectRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [quizCount, setQuizCount] = useState(0);
  const [chapterCount, setChapterCount] = useState(0);
  const [fromCache, setFromCache] = useState(false);

  const load = useCallback(async () => {
    if (!subjectId) return;
    setLoading(true);

    if (!online) {
      const hit = cache.get<{ subject: SubjectRow; quizCount: number; chapterCount: number }>(cacheKeys.subject(subjectId));
      if (hit) {
        setSubject(hit.subject);
        setQuizCount(hit.quizCount);
        setChapterCount(hit.chapterCount);
        setFromCache(true);
      } else {
        setSubject(null);
      }
      setLoading(false);
      return;
    }

    const { data: subjectRow } = await supabase
      .from('Aura_Subjects')
      .select('id, name, description, status, grade')
      .eq('id', subjectId)
      .maybeSingle();

    if (!subjectRow) { setSubject(null); setLoading(false); return; }

    const s: SubjectRow = {
      id: subjectRow.id,
      name: subjectRow.name,
      description: subjectRow.description,
      status: subjectRow.status,
      grade: (subjectRow as any).grade ?? null,
    };
    setSubject(s);

    const [{ data: quizzes }, { data: units }] = await Promise.all([
      supabase.from('Aura_Quizzes').select('id').eq('subject_id', subjectRow.id),
      supabase.from('Aura_Units').select('id, Chapters:Aura_Chapters(id)').eq('subject_id', subjectRow.id).is('archived_at', null).is('Chapters.archived_at', null),
    ]);

    const qc = quizzes?.length ?? 0;
    const cc = (units ?? []).reduce((acc: number, u: any) => acc + ((u.Chapters as any[])?.length ?? 0), 0);
    setQuizCount(qc);
    setChapterCount(cc);
    cache.set(cacheKeys.subject(subjectId), { subject: s, quizCount: qc, chapterCount: cc });
    setFromCache(false);
    setLoading(false);
  }, [subjectId, online]);

  useEffect(() => { load(); }, [load]);

  const slow = useSlowLoad(loading);

  const options = [
    {
      id: 'BIBLIOGRAPHY',
      title: 'Bibliography',
      subtitle: 'Source Materials',
      description: 'Manage the textbooks and references that power this subject.',
      icon: BookMarked,
      ...MODE_STYLES.BIBLIOGRAPHY,
      illustration: <BookMarked size={80} className="absolute -bottom-4 -right-4 text-orange-500/10 rotate-12" />,
      disabled: false
    },
    {
      id: 'PLAN',
      title: 'Lesson Plan',
      subtitle: 'Units & Chapters',
      description: 'Build and organize your curriculum for this subject.',
      icon: NotebookPen,
      ...MODE_STYLES.PLAN,
      illustration: <Layers size={80} className="absolute -bottom-4 -right-4 text-indigo-500/10 rotate-12" />,
      disabled: false
    },
    {
      id: 'LEARN',
      title: 'Course Work',
      subtitle: 'Lessons & Videos',
      description: 'Master new concepts with interactive lessons.',
      icon: BookOpen,
      ...MODE_STYLES.LEARN,
      illustration: <Zap size={80} className="absolute -bottom-4 -right-4 text-indigo-500/10 rotate-12" />,
      disabled: false
    },
    {
      id: 'PRACTICE',
      title: 'Practice Zone',
      subtitle: 'Quizzes & Tests',
      description: 'Test your knowledge with timed challenges.',
      icon: CheckCircle,
      ...MODE_STYLES.PRACTICE,
      illustration: <Target size={80} className="absolute -bottom-4 -right-4 text-emerald-500/10 rotate-12" />,
      disabled: false
    },
    {
      id: 'RESOURCES',
      title: 'Library',
      subtitle: 'Books & Docs',
      description: 'Access textbooks and supplementary reading.',
      icon: Library,
      ...MODE_STYLES.RESOURCES,
      illustration: <Coffee size={80} className="absolute -bottom-4 -right-4 text-amber-500/10 rotate-12" />,
      disabled: false
    },
    {
      id: 'QUIZZES',
      title: 'Quizzes',
      subtitle: 'Scheduled Assessments',
      description: 'Track upcoming quizzes, scores, and deadlines.',
      icon: ClipboardList,
      ...MODE_STYLES.QUIZZES,
      illustration: <CalendarClock size={80} className="absolute -bottom-4 -right-4 text-violet-500/10 rotate-12" />,
      disabled: false
    },
  ];

  if (loading && slow && !fromCache) {
    return <SlowLoadFallback onRetry={load} />;
  }

  if (!loading && !subject) {
    if (!online) return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center px-6">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center text-3xl">📶</div>
        <h2 className="text-xl font-bold text-slate-800">No offline data available</h2>
        <p className="text-slate-500 text-sm max-w-xs">Visit this page while online to enable offline access.</p>
      </div>
    );
    return (
      <div className="max-w-3xl mx-auto px-4 md:px-6 py-12 text-center">
        <h1 className="text-2xl font-bold text-slate-800 mb-2">Subject not found</h1>
        <p className="text-slate-500">This subject doesn't exist or you don't have access to it.</p>
      </div>
    );
  }

  const subjectColor = subject ? getSubjectStyle(subject.name).color : 'bg-slate-300';

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8">
      {fromCache && (
        <div className="mb-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-semibold">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
          Showing cached data
        </div>
      )}
      {/* Header */}
      <div className="flex flex-col gap-6 mb-8 md:mb-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col md:flex-row md:items-center justify-between gap-6"
          data-tour="subject-header"
        >
          <div className="flex items-center gap-4 md:gap-6">
            <div className={`w-16 h-16 md:w-20 md:h-20 rounded-2xl md:rounded-3xl ${subjectColor} shadow-lg shadow-indigo-100 flex items-center justify-center transform -rotate-3`}>
              {subject ? (
                <span className="text-3xl md:text-4xl font-black text-white">{subject.name.charAt(0)}</span>
              ) : (
                <Skeleton className="w-8 h-8" rounded="rounded-lg" />
              )}
            </div>
            <div>
              {subject ? (
                <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">{subject.name}</h1>
              ) : (
                <Skeleton className="h-9 md:h-10 w-56 mb-2" rounded="rounded-full" />
              )}
              <p className="text-slate-500 text-base md:text-lg">Select an activity to get started</p>
            </div>
          </div>
          
          <div className="w-full md:w-auto">
            <div className="bg-white px-6 py-4 rounded-2xl shadow-sm border border-slate-100 flex justify-around md:justify-start gap-8 md:gap-8" data-tour="subject-stats">
               <div className="text-center">
                 {loading ? (
                   <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" />
                 ) : (
                   <p className="text-2xl font-bold text-slate-800">{subject?.grade ? subject.grade.replace(/grade\s*/i, '').trim() || subject.grade : '—'}</p>
                 )}
                 <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Grade</p>
               </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Options Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 pb-20 md:pb-0">
        {options.map((option, idx) => (
          <motion.div
            key={option.id}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: idx * 0.1 }}
            whileHover={{ y: -5, scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => navigate(`${subjectBase}/${option.id === 'QUIZZES' ? 'quiz' : option.id.toLowerCase()}`)}
            className="group relative bg-white rounded-[2rem] p-6 md:p-8 shadow-sm hover:shadow-2xl border border-slate-100 cursor-pointer overflow-hidden transition-all duration-300 active:bg-slate-50"
            id={`option-card-${option.id}`}
            data-tour={`subject-option-${option.id}`}
          >
            {/* Background Decorations */}
            {option.illustration}
            <div className={`absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${option.gradient} opacity-5 rounded-bl-[4rem]`}></div>

            <div className="flex items-start gap-5 md:gap-6 relative z-10">
              <div className={`w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-gradient-to-br ${option.gradient} shadow-lg flex items-center justify-center text-white flex-shrink-0 group-hover:scale-110 transition-transform duration-300`}>
                <option.icon size={28} strokeWidth={2.5} className="md:w-8 md:h-8" />
              </div>
              
              <div className="flex-1">
                <p className={`text-xs md:text-sm font-bold uppercase tracking-wider mb-1 ${option.textColor}`}>{option.subtitle}</p>
                <h3 className="text-xl md:text-2xl font-bold text-slate-800 mb-1.5 md:mb-2">{option.title}</h3>
                <p className="text-sm md:text-base text-slate-500 font-medium leading-relaxed">{option.description}</p>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
};