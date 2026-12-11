import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { Users, UserCheck, UserMinus, Mail, TrendingUp, ChevronRight, BookOpen } from 'lucide-react';
import { supabase } from '../../utils/supabase/client';
import { Skeleton, SkeletonSubjectStudents } from './Skeleton';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { WALKTHROUGHS } from '../data/walkthroughs';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import { AVATAR_PALETTES } from '../data/palette';

type Student = {
  id: string;
  first_name: string;
  last_name: string;
  login_email: string;
  status: string;
};

const PALETTES = AVATAR_PALETTES.map(gradient => ({ gradient }));

const getInitials = (first: string, last: string) =>
  `${first?.[0] || ''}${last?.[0] || ''}`.toUpperCase();

const parseJsonbStringArray = (raw: unknown): string[] => {
  if (Array.isArray(raw)) return raw.filter((v): v is string => typeof v === 'string');
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch { return []; }
  }
  return [];
};

const getProgressColor = (progress: number): string => {
  if (progress >= 80) return 'bg-emerald-500';
  if (progress >= 60) return 'bg-indigo-500';
  if (progress >= 40) return 'bg-amber-500';
  return 'bg-rose-500';
};

export const SubjectStudentsPage: React.FC = () => {
  const { subjectId } = useParams<{subjectId: string }>();
  const navigate = useNavigate();
  const [subjectName, setSubjectName] = useState<string>('');

  const [students, setStudents] = useState<Student[]>([]);
  const [progressByStudent, setProgressByStudent] = useState<Record<string, number>>({});
  const [totalItems, setTotalItems] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useWalkthrough(WALKTHROUGHS.students);

  const load = useCallback(async () => {
    if (!subjectId) return;
      setLoading(true);
      setFailed(false);

      const { data: subjectRow, error: subjErr } = await supabase
        .from('Aura_Subjects')
        .select('id, name, student_access')
        .eq('id', subjectId)
        .maybeSingle();

      if (subjErr || !subjectRow) {
        setFailed(true);
        setLoading(false);
        return;
      }

      setSubjectName(subjectRow.name ?? '');
      const studentIds = parseJsonbStringArray(subjectRow.student_access);
      if (studentIds.length === 0) {
        setStudents([]);
        setLoading(false);
        return;
      }

      const { data: studentRows, error: studErr } = await supabase
        .from('Students')
        .select('id, first_name, last_name, login_email, status')
        .in('id', studentIds);

      if (studErr) {
        setFailed(true);
        setLoading(false);
        return;
      }

      const sorted = (studentRows || []).slice().sort((a, b) => {
        const an = `${a.first_name} ${a.last_name}`.toLowerCase();
        const bn = `${b.first_name} ${b.last_name}`.toLowerCase();
        return an.localeCompare(bn);
      }) as Student[];

      setStudents(sorted);

      // ---- Real progress: published items in this subject vs each student's completions ----
      // 1. All chapter IDs in this subject (via Units → Chapters)
      const { data: unitRows } = await supabase
        .from('Aura_Units')
        .select('id, Chapters:Aura_Chapters(id)')
        .eq('subject_id', subjectId)
        .is('archived_at', null)
        .is('Chapters.archived_at', null);
      const chapterIds: string[] = [];
      (unitRows || []).forEach((u: any) => (u.Chapters || []).forEach((c: any) => chapterIds.push(c.id)));

      // 2. Published items keyed by chapter / quiz IDs
      const [{ data: pubLessons }, { data: pubPractice }, { data: pubResources }, { data: pubQuizzes }] = await Promise.all([
        chapterIds.length
          ? supabase.from('Published_Lessons').select('chapter_id').eq('status', 'Published').in('chapter_id', chapterIds)
          : Promise.resolve({ data: [] } as any),
        chapterIds.length
          ? supabase.from('Published_Practice').select('chapter_id').eq('status', 'Published').in('chapter_id', chapterIds)
          : Promise.resolve({ data: [] } as any),
        chapterIds.length
          ? supabase.from('Published_Resources').select('chapter_id').eq('status', 'Published').in('chapter_id', chapterIds)
          : Promise.resolve({ data: [] } as any),
        supabase.from('Aura_Quizzes').select('id').eq('subject_id', subjectId).eq('status', 'Published'),
      ]);

      const lessonChapters = new Set<string>((pubLessons || []).map((r: any) => r.chapter_id));
      const practiceChapters = new Set<string>((pubPractice || []).map((r: any) => r.chapter_id));
      const resourceChapters = new Set<string>((pubResources || []).map((r: any) => r.chapter_id));
      const quizIds = new Set<string>((pubQuizzes || []).map((r: any) => r.id));
      const total = lessonChapters.size + practiceChapters.size + resourceChapters.size + quizIds.size;
      setTotalItems(total);

      if (total === 0) {
        setProgressByStudent(Object.fromEntries(sorted.map(s => [s.id, 0])));
        setLoading(false);
        return;
      }

      // 3. Per-student completions
      const studentIdList = sorted.map(s => s.id);
      const [{ data: lessonProg }, { data: practiceProg }, { data: resourceProg }, { data: quizProg }] = await Promise.all([
        lessonChapters.size
          ? supabase.from('Lesson_Progress').select('user_id, chapter_id, completed')
              .in('user_id', studentIdList).in('chapter_id', Array.from(lessonChapters)).eq('completed', true)
          : Promise.resolve({ data: [] } as any),
        practiceChapters.size
          ? supabase.from('Practice_Progress').select('user_id, chapter_id, best_percentage')
              .in('user_id', studentIdList).in('chapter_id', Array.from(practiceChapters)).not('best_percentage', 'is', null)
          : Promise.resolve({ data: [] } as any),
        resourceChapters.size
          ? supabase.from('Resource_Progress').select('user_id, chapter_id')
              .in('user_id', studentIdList).in('chapter_id', Array.from(resourceChapters))
          : Promise.resolve({ data: [] } as any),
        quizIds.size
          ? supabase.from('Quiz_Progress').select('user_id, quiz_id, best_percentage')
              .in('user_id', studentIdList).in('quiz_id', Array.from(quizIds)).not('best_percentage', 'is', null)
          : Promise.resolve({ data: [] } as any),
      ]);

      // Per-student unique-key sets (dedupe in case multiple rows exist)
      const done = new Map<string, Set<string>>();
      const bump = (uid: string, key: string) => {
        if (!done.has(uid)) done.set(uid, new Set());
        done.get(uid)!.add(key);
      };
      (lessonProg || []).forEach((r: any) => bump(r.user_id, `L:${r.chapter_id}`));
      (practiceProg || []).forEach((r: any) => bump(r.user_id, `P:${r.chapter_id}`));
      (resourceProg || []).forEach((r: any) => bump(r.user_id, `R:${r.chapter_id}`));
      (quizProg || []).forEach((r: any) => bump(r.user_id, `Q:${r.quiz_id}`));

      const pctMap: Record<string, number> = {};
      sorted.forEach(s => {
        const completed = done.get(s.id)?.size ?? 0;
        pctMap[s.id] = Math.round((completed / total) * 100);
      });
      setProgressByStudent(pctMap);

      setLoading(false);
  }, [subjectId]);

  useEffect(() => { load(); }, [load]);

  const slow = useSlowLoad(loading);

  const activeCount = useMemo(() => students.filter(s => s.status === 'Active').length, [students]);
  const offCount = useMemo(() => students.filter(s => s.status !== 'Active').length, [students]);

  if (failed || (loading && slow)) {
    return <SlowLoadFallback onRetry={load} />;
  }

  const subject = { name: subjectName };

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8">
      <div className="flex flex-col gap-6 mb-8 md:mb-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          data-tour="students-header"
          className="flex flex-col md:flex-row md:items-center justify-between gap-6"
        >
          <div className="flex items-center gap-4 md:gap-6">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl md:rounded-3xl bg-indigo-600 shadow-lg shadow-indigo-100 flex items-center justify-center transform -rotate-3">
              <Users size={32} strokeWidth={2.5} className="text-white md:w-10 md:h-10" />
            </div>
            <div>
              <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">Students</h1>
              <p className="text-slate-500 text-base md:text-lg">Enrolled in {subject.name}</p>
            </div>
          </div>

          <div className="w-full md:w-auto" data-tour="students-stats">
            <div className="bg-white px-6 py-4 rounded-2xl shadow-sm border border-slate-100 flex justify-around md:justify-start gap-8">
              <div className="text-center">
                {loading ? <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" /> : <p className="text-2xl font-bold text-slate-800">{students.length}</p>}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Total</p>
              </div>
              <div className="w-px bg-slate-100" />
              <div className="text-center">
                {loading ? <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" /> : <p className="text-2xl font-bold text-slate-800">{activeCount}</p>}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Active</p>
              </div>
              <div className="w-px bg-slate-100" />
              <div className="text-center">
                {loading ? <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" /> : <p className="text-2xl font-bold text-slate-800">{offCount}</p>}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Off</p>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {loading ? (
        <SkeletonSubjectStudents rows={6} />
      ) : students.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <Users size={48} className="mx-auto mb-3 opacity-50" />
          <p className="font-medium">No students enrolled in {subject.name} yet.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-8 pb-20 md:pb-0">
          {(() => {
            const headerStyle = PALETTES[0];
            const activeInGroup = students.filter(s => s.status === 'Active').length;
            return (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="group relative bg-white rounded-[2rem] shadow-sm border border-slate-100 overflow-hidden transition-shadow duration-300 hover:shadow-md"
              >
                <BookOpen size={100} className="absolute -bottom-4 -right-4 text-indigo-600 opacity-[0.08] rotate-12" />
                <div className={`absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${headerStyle.gradient} opacity-5 rounded-bl-[4rem]`} />

                {/* Subject Header */}
                <div className="px-6 md:px-8 py-6 border-b border-slate-50 bg-slate-50/30 flex items-start gap-5 md:gap-6 relative z-10">
                  <div className={`w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-gradient-to-br ${headerStyle.gradient} shadow-lg flex items-center justify-center text-white flex-shrink-0 mt-1`}>
                    <BookOpen size={22} strokeWidth={2.5} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] md:text-xs font-bold uppercase tracking-wider mb-1 text-indigo-600">SUBJECT</p>
                    <h3 className="text-lg md:text-xl font-bold mb-1 leading-snug text-slate-800">{subject.name}</h3>
                    <p className="text-xs md:text-sm text-slate-500 font-medium">
                      {students.length} Student{students.length === 1 ? '' : 's'} · {activeInGroup} Active
                    </p>
                  </div>
                </div>

                {/* Students List */}
                <div className="px-4 md:px-6 py-4 space-y-2 relative z-10">
                  {students.map((s, sIdx) => {
                    const palette = PALETTES[sIdx % PALETTES.length];
                    const isActive = s.status === 'Active';
                    const progress = progressByStudent[s.id] ?? 0;
                    const progressColor = getProgressColor(progress);
                    return (
                      <motion.button
                        key={s.id}
                        type="button"
                        data-tour={sIdx === 0 ? 'students-row' : undefined}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.1 + sIdx * 0.05 }}
                        onClick={() => navigate(`/subjects/${subjectId}/students/${s.id}`)}
                        aria-label={`Open ${s.first_name} ${s.last_name}`}
                        className="group/row w-full text-left flex items-center gap-4 p-3 md:p-4 rounded-xl border border-transparent hover:border-slate-100 hover:bg-slate-50 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <div className={`w-9 h-9 md:w-10 md:h-10 rounded-lg bg-gradient-to-br ${palette.gradient} text-white text-xs md:text-sm font-extrabold flex items-center justify-center flex-shrink-0 shadow-sm group-hover/row:scale-105 transition-transform`}>
                          {getInitials(s.first_name, s.last_name) || '—'}
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
                          <div className="flex-1 min-w-0">
                            <h4 className="text-sm md:text-base font-bold leading-snug text-slate-700 group-hover/row:text-indigo-600 truncate">
                              {s.first_name} {s.last_name}
                            </h4>
                            <p className="hidden md:flex text-[10px] md:text-xs text-slate-400 font-medium items-center gap-1 truncate mt-0.5">
                              <Mail size={10} strokeWidth={2.5} className="flex-shrink-0" />
                              <span className="truncate">{s.login_email}</span>
                            </p>
                          </div>
                          <div className="flex items-center gap-3 md:min-w-[200px]" data-tour={sIdx === 0 ? 'students-progress' : undefined}>
                            <div className="flex-1 md:flex-initial md:w-40">
                              <div className="hidden md:flex items-center justify-between mb-1">
                                <div className="flex items-center gap-1.5">
                                  <TrendingUp size={12} className="text-slate-400" strokeWidth={2.5} />
                                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">Progress</span>
                                </div>
                                <span className="text-xs font-extrabold text-slate-700">{progress}%</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <div className="w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
                                  <motion.div
                                    initial={{ width: 0 }}
                                    animate={{ width: `${progress}%` }}
                                    transition={{ duration: 0.6, delay: 0.05 * sIdx + 0.2, ease: 'easeOut' }}
                                    className={`h-full ${progressColor} rounded-full`}
                                  />
                                </div>
                                <span className="text-[11px] font-extrabold text-slate-700 tabular-nums">{progress}%</span>
                              </div>
                            </div>
                          </div>
                        </div>
                        <span
                          className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ring-1 ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                              : 'bg-slate-100 text-slate-500 ring-slate-200'
                          }`}
                        >
                          {isActive
                            ? <UserCheck size={11} strokeWidth={3} />
                            : <UserMinus size={11} strokeWidth={3} />}
                          {s.status}
                        </span>
                        <ChevronRight size={16} className="text-slate-300 flex-shrink-0 group-hover/row:text-slate-500 transition-colors" />
                      </motion.button>
                    );
                  })}
                </div>
              </motion.div>
            );
          })()}
        </div>
      )}
    </div>
  );
};