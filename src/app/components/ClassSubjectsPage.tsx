import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useNavigate, useParams } from 'react-router';
import { supabase, logSbError } from '../../utils/supabase/client';
import { SkeletonCard, Skeleton } from './Skeleton';
import { useOnlineStatus } from '../context/OnlineStatusContext';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import { getSubjectStyle } from '../data/palette';
import { InactiveSubjectDialog } from './InactiveSubjectDialog';
import {
  Calculator,
  BookOpen,
  FlaskConical,
  Atom,
  Sigma,
  Pencil,
  GraduationCap,
  Lock,
} from 'lucide-react';

type SubjectRow = {
  id: string;
  name: string;
  description: string | null;
  grade: string;
  status: string;
};

const SUBJECT_META: Record<string, { illustration: React.ReactNode; icon: React.ElementType; fallbackDescription: string }> = {
  Mathematics: {
    illustration: <Sigma size={80} className="absolute -bottom-4 -right-4 text-indigo-500/10 rotate-12" />,
    icon: Calculator,
    fallbackDescription: 'Master arithmetic, geometry, and problem solving skills.',
  },
  English: {
    illustration: <Pencil size={80} className="absolute -bottom-4 -right-4 text-rose-500/10 rotate-12" />,
    icon: BookOpen,
    fallbackDescription: 'Improve your grammar, vocabulary, and comprehension.',
  },
  Science: {
    illustration: <Atom size={80} className="absolute -bottom-4 -right-4 text-teal-500/10 rotate-12" />,
    icon: FlaskConical,
    fallbackDescription: 'Explore the world around you through experiments.',
  },
};

const getStyleFor = (subjectName: string) => {
  const meta = SUBJECT_META[subjectName] ?? {
    illustration: <GraduationCap size={80} className="absolute -bottom-4 -right-4 text-slate-500/10 rotate-12" />,
    icon: BookOpen,
    fallbackDescription: 'Learn new topics.',
  };
  const { gradient, textColor } = getSubjectStyle(subjectName);
  return { gradient, textColor, ...meta };
};

export const ClassSubjectsPage: React.FC = () => {
  const { classId } = useParams<{ classId: string }>();
  const navigate = useNavigate();
  const { online } = useOnlineStatus();
  const [className, setClassName] = useState('');
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [inactiveSubjectName, setInactiveSubjectName] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);

    let userId: string | undefined;
    try {
      const { data: sessionData, error: sessErr } = await supabase.auth.getSession();
      if (!sessErr) userId = sessionData.session?.user?.id;
    } catch { /* offline */ }

    if (!online || !userId || !classId) { setFailed(true); setLoading(false); return; }

    // Fetch class name
    const { data: classRow } = await supabase
      .from('Aura_Classes')
      .select('name')
      .eq('id', classId)
      .maybeSingle();
    setClassName(classRow?.name ?? '');

    // Fetch teacher's allowed subject IDs
    const { data: teacher, error: tErr } = await supabase
      .from('Aura_Teachers')
      .select('subjects')
      .eq('id', userId)
      .maybeSingle();

    if (logSbError('ClassSubjectsPage:teacher', tErr) || !teacher) { setFailed(true); setLoading(false); return; }

    const allowedIds: string[] = Array.isArray(teacher.subjects) ? teacher.subjects : [];
    if (allowedIds.length === 0) { setSubjects([]); setLoading(false); return; }

    // Fetch subjects in this class that the teacher can access
    const { data: subjectRows, error: sErr } = await supabase
      .from('Aura_Subjects')
      .select('id, name, description, grade, status')
      .in('id', allowedIds)
      .eq('class_id', classId);

    if (logSbError('ClassSubjectsPage:subjects', sErr)) { setFailed(true); setLoading(false); return; }

    setSubjects(subjectRows || []);
    setLoading(false);
  }, [online, classId]);

  useEffect(() => { load(); }, [load]);

  const slow = useSlowLoad(loading);

  if (failed && !loading) {
    if (!online) return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center px-6">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center text-3xl">📶</div>
        <h2 className="text-xl font-bold text-slate-800">No offline data available</h2>
        <p className="text-slate-500 text-sm max-w-xs">Visit this page while online to enable offline access.</p>
      </div>
    );
    return <SlowLoadFallback onRetry={load} />;
  }
  if (loading && slow) return <SlowLoadFallback onRetry={load} />;

  const headerLetter = className ? className[0].toUpperCase() : 'C';

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8">
      <div className="flex flex-col gap-6 mb-8 md:mb-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col md:flex-row md:items-center justify-between gap-6"
        >
          <div className="flex items-center gap-4 md:gap-6">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl md:rounded-3xl bg-emerald-600 shadow-lg shadow-emerald-100 flex items-center justify-center transform -rotate-3">
              <span className="text-3xl md:text-4xl font-black text-white">{headerLetter}</span>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-0.5">Class</p>
              <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">
                {loading
                  ? <span className="inline-block w-48 h-9 rounded-lg bg-slate-200 animate-pulse" />
                  : (className || 'Unknown Class')}
              </h1>
              <p className="text-slate-500 text-base md:text-lg">
                Select a subject to start teaching
              </p>
            </div>
          </div>

          <div className="w-full md:w-auto">
            <div className="bg-white px-6 py-4 rounded-2xl shadow-sm border border-slate-100 flex justify-around md:justify-start gap-8">
              <div className="text-center">
                {loading ? (
                  <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" />
                ) : (
                  <p className="text-2xl font-bold text-slate-800">{subjects.length}</p>
                )}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Subjects</p>
              </div>
              <div className="w-px bg-slate-100" />
              <div className="text-center">
                {loading ? (
                  <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" />
                ) : (
                  <p className="text-2xl font-bold text-slate-800">{subjects.filter(s => s.status === 'Active').length}</p>
                )}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Active</p>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 pb-20">
          {[0, 1, 2].map(i => <SkeletonCard key={i} />)}
        </div>
      ) : subjects.length === 0 ? (
        <div className="bg-white rounded-[2rem] border border-slate-100 p-10 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
            <BookOpen size={26} strokeWidth={2.5} />
          </div>
          <h3 className="text-lg font-bold text-slate-800">No subjects in this class</h3>
          <p className="text-sm text-slate-500 mt-1.5 max-w-sm mx-auto">
            You don't have any subjects assigned in this class yet.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 pb-20 md:pb-0">
          {subjects.map((subject, idx) => {
            const style = getStyleFor(subject.name);
            const Icon = style.icon;
            const isInactive = subject.status !== 'Active';
            const openSubject = () => {
              if (isInactive) {
                setInactiveSubjectName(subject.name);
                return;
              }
              navigate(`/classes/${classId}/subjects/${subject.id}`);
            };
            return (
              <motion.div
                key={subject.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: idx * 0.1 }}
                whileHover={isInactive ? undefined : { y: -5, scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={openSubject}
                onKeyDown={event => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    openSubject();
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label={isInactive ? `${subject.name} is inactive` : `Open ${subject.name}`}
                className={`group relative bg-white rounded-[2rem] p-6 md:p-8 shadow-sm border overflow-hidden transition-all duration-300 cursor-pointer active:bg-slate-50 ${
                  isInactive
                    ? 'border-slate-200 opacity-70 grayscale'
                    : 'border-slate-100 hover:shadow-2xl'
                }`}
              >
                {style.illustration}
                <div className={`absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${style.gradient} opacity-5 rounded-bl-[4rem]`} />

                <div className="flex items-start gap-5 md:gap-6 relative z-10">
                  <div className={`w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-gradient-to-br ${style.gradient} shadow-lg flex items-center justify-center text-white flex-shrink-0 transition-transform duration-300 ${isInactive ? '' : 'group-hover:scale-110'}`}>
                    {isInactive
                      ? <Lock size={26} strokeWidth={2.5} aria-hidden="true" />
                      : <Icon size={28} strokeWidth={2.5} aria-hidden="true" />}
                  </div>

                  <div className="flex-1 min-w-0">
                    {subject.grade && (
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        {subject.grade}
                      </p>
                    )}
                    <h3 className="text-xl md:text-2xl font-bold mb-1.5 md:mb-2 text-slate-800">{subject.name}</h3>
                    {(isInactive || subject.description) && (
                      <p className="text-sm md:text-base font-medium leading-relaxed text-slate-500">
                        {isInactive ? 'Inactive' : subject.description}
                      </p>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
      <InactiveSubjectDialog
        subjectName={inactiveSubjectName}
        onOpenChange={open => {
          if (!open) setInactiveSubjectName(null);
        }}
      />
    </div>
  );
};
