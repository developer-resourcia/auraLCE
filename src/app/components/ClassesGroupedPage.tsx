import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router';
import { supabase, logSbError } from '../../utils/supabase/client';
import { SkeletonCard, Skeleton } from './Skeleton';
import { useOnlineStatus } from '../context/OnlineStatusContext';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import {
  School,
  BookOpen,
  Users,
  GraduationCap,
  Layers,
} from 'lucide-react';

type ClassRow = {
  classId: string;
  className: string;
  subjectCount: number;
  activeCount: number;
};

const CLASS_STYLES = [
  { gradient: 'from-indigo-600 to-violet-600', textColor: 'text-indigo-600', illustration: (size: number) => <School size={size} className="absolute -bottom-4 -right-4 text-indigo-500/10 rotate-12" /> },
  { gradient: 'from-emerald-500 to-teal-600',  textColor: 'text-emerald-600', illustration: (size: number) => <Users size={size} className="absolute -bottom-4 -right-4 text-emerald-500/10 rotate-12" /> },
  { gradient: 'from-amber-500 to-orange-600',  textColor: 'text-amber-600', illustration: (size: number) => <GraduationCap size={size} className="absolute -bottom-4 -right-4 text-amber-500/10 rotate-12" /> },
  { gradient: 'from-rose-500 to-pink-600',     textColor: 'text-rose-600', illustration: (size: number) => <BookOpen size={size} className="absolute -bottom-4 -right-4 text-rose-500/10 rotate-12" /> },
  { gradient: 'from-sky-500 to-cyan-600',      textColor: 'text-sky-600', illustration: (size: number) => <Layers size={size} className="absolute -bottom-4 -right-4 text-sky-500/10 rotate-12" /> },
  { gradient: 'from-violet-500 to-purple-600', textColor: 'text-violet-600', illustration: (size: number) => <School size={size} className="absolute -bottom-4 -right-4 text-violet-500/10 rotate-12" /> },
];

const CLASS_ICONS = [School, Users, GraduationCap, BookOpen, Layers, School];

export const ClassesGroupedPage: React.FC = () => {
  const navigate = useNavigate();
  const { online } = useOnlineStatus();
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);

    let userId: string | undefined;
    try {
      const { data: sessionData, error: sessErr } = await supabase.auth.getSession();
      if (!sessErr) userId = sessionData.session?.user?.id;
    } catch { /* offline */ }

    if (!online || !userId) { setFailed(true); setLoading(false); return; }

    const { data: teacher, error: tErr } = await supabase
      .from('Aura_Teachers')
      .select('subjects')
      .eq('id', userId)
      .maybeSingle();

    if (logSbError('ClassesGroupedPage:teacher', tErr) || !teacher) { setFailed(true); setLoading(false); return; }

    const subjectIds: string[] = Array.isArray(teacher.subjects) ? teacher.subjects : [];
    if (subjectIds.length === 0) { setClasses([]); setLoading(false); return; }

    const { data: subjectRows, error: sErr } = await supabase
      .from('Aura_Subjects')
      .select('id, status, class_id')
      .in('id', subjectIds);

    if (logSbError('ClassesGroupedPage:subjects', sErr)) { setFailed(true); setLoading(false); return; }

    const rows = subjectRows || [];
    const classIds = [...new Set(rows.map(s => s.class_id).filter(Boolean))] as string[];

    if (classIds.length === 0) { setClasses([]); setLoading(false); return; }

    const { data: classRows, error: cErr } = await supabase
      .from('Aura_Classes')
      .select('id, name')
      .in('id', classIds);

    if (logSbError('ClassesGroupedPage:classes', cErr)) { setFailed(true); setLoading(false); return; }

    const classNameMap = Object.fromEntries((classRows || []).map(c => [c.id, c.name]));

    const grouped: Record<string, { total: number; active: number }> = {};
    for (const s of rows) {
      if (!s.class_id) continue;
      if (!grouped[s.class_id]) grouped[s.class_id] = { total: 0, active: 0 };
      grouped[s.class_id].total++;
      if (s.status === 'Active') grouped[s.class_id].active++;
    }

    setClasses(
      classIds.map(id => ({
        classId: id,
        className: classNameMap[id] || 'Unknown Class',
        subjectCount: grouped[id]?.total ?? 0,
        activeCount: grouped[id]?.active ?? 0,
      }))
    );
    setLoading(false);
  }, [online]);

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
              <span className="text-3xl md:text-4xl font-black text-white">C</span>
            </div>
            <div>
              <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">Classes</h1>
              <p className="text-slate-500 text-base md:text-lg">
                Select a class to view its subjects
              </p>
            </div>
          </div>

          <div className="w-full md:w-auto">
            <div className="bg-white px-6 py-4 rounded-2xl shadow-sm border border-slate-100 flex justify-around md:justify-start gap-8">
              <div className="text-center">
                {loading ? (
                  <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" />
                ) : (
                  <p className="text-2xl font-bold text-slate-800">{classes.length}</p>
                )}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Classes</p>
              </div>
              <div className="w-px bg-slate-100" />
              <div className="text-center">
                {loading ? (
                  <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" />
                ) : (
                  <p className="text-2xl font-bold text-slate-800">
                    {classes.reduce((sum, c) => sum + c.subjectCount, 0)}
                  </p>
                )}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Subjects</p>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 pb-20">
          {[0, 1, 2].map(i => <SkeletonCard key={i} />)}
        </div>
      ) : classes.length === 0 ? (
        <div className="bg-white rounded-[2rem] border border-slate-100 p-10 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
            <School size={26} strokeWidth={2.5} />
          </div>
          <h3 className="text-lg font-bold text-slate-800">No classes found</h3>
          <p className="text-sm text-slate-500 mt-1.5 max-w-sm mx-auto">
            Your subjects don't have any classes assigned yet.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 pb-20 md:pb-0">
          {classes.map((cls, idx) => {
            const style = CLASS_STYLES[idx % CLASS_STYLES.length];
            const Icon = CLASS_ICONS[idx % CLASS_ICONS.length];
            return (
              <motion.div
                key={cls.classId}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: idx * 0.1 }}
                whileHover={{ y: -5, scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => navigate(`/classes/${cls.classId}`)}
                className="group relative bg-white rounded-[2rem] p-6 md:p-8 shadow-sm border border-slate-100 overflow-hidden transition-all duration-300 cursor-pointer hover:shadow-2xl active:bg-slate-50"
              >
                {style.illustration(80)}
                <div className={`absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${style.gradient} opacity-5 rounded-bl-[4rem]`} />

                <div className="flex items-start gap-5 md:gap-6 relative z-10">
                  <div className={`w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-gradient-to-br ${style.gradient} shadow-lg flex items-center justify-center text-white flex-shrink-0 group-hover:scale-110 transition-transform duration-300`}>
                    <Icon size={28} strokeWidth={2.5} />
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className={`text-[10px] font-bold uppercase tracking-wider mb-1 ${style.textColor}`}>
                      {cls.subjectCount} {cls.subjectCount === 1 ? 'SUBJECT' : 'SUBJECTS'}
                    </p>
                    <h3 className="text-xl md:text-2xl font-bold mb-1.5 md:mb-2 text-slate-800 truncate">{cls.className}</h3>
                    <p className="text-sm md:text-base font-medium leading-relaxed text-slate-500">
                      {cls.activeCount > 0
                        ? `${cls.activeCount} active ${cls.activeCount === 1 ? 'subject' : 'subjects'}`
                        : 'No active subjects'}
                    </p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};
