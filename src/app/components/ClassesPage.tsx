import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router';
import {
  Presentation,
  LayoutGrid,
  Cpu,
  FileJson,
  ClipboardList,
  Layers,
} from 'lucide-react';
import { supabase, logSbError } from '../../utils/supabase/client';
import { Skeleton } from './Skeleton';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { useOnlineStatus } from '../context/OnlineStatusContext';
import { cache, cacheKeys } from '../../utils/offlineCache';
import { WALKTHROUGHS } from '../data/walkthroughs';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';

export const ClassesPage: React.FC = () => {
  useWalkthrough(WALKTHROUGHS.home);
  const navigate = useNavigate();
  const { online } = useOnlineStatus();
  const [teacherFirstName, setTeacherFirstName] = useState<string>('');
  const [subjectCount, setSubjectCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [fromCache, setFromCache] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setFailed(false);

    const { data: sessionData, error: sessErr } = await supabase.auth.getSession();
    if (logSbError('ClassesPage:getSession', sessErr)) { setFailed(true); setLoading(false); return; }
    const userId = sessionData.session?.user?.id;
    if (!userId) { setFailed(true); setLoading(false); return; }

    if (!online) {
      const hit = cache.get<{ teacherFirstName: string; subjectCount: number; activeCount: number }>(cacheKeys.classes(userId));
      if (hit) {
        setTeacherFirstName(hit.teacherFirstName);
        setSubjectCount(hit.subjectCount);
        setFromCache(true);
      } else {
        setFailed(true);
      }
      setLoading(false);
      return;
    }

    const { data: teacher, error: tErr } = await supabase
      .from('Aura_Teachers')
      .select('first_name, subjects')
      .eq('id', userId)
      .maybeSingle();

    if (logSbError('ClassesPage:loadTeacher', tErr) || !teacher) { setFailed(true); setLoading(false); return; }
    setTeacherFirstName(teacher.first_name || '');

    const subjectIds: string[] = Array.isArray(teacher.subjects) ? teacher.subjects : [];
    if (subjectIds.length === 0) {
      setSubjectCount(0);
      cache.set(cacheKeys.classes(userId), { teacherFirstName: teacher.first_name || '', subjectCount: 0, activeCount: 0 });
      setLoading(false);
      return;
    }

    const { data: subjectRows, error: sErr } = await supabase
      .from('Aura_Subjects')
      .select('id, status')
      .in('id', subjectIds);

    if (logSbError('ClassesPage:loadSubjects', sErr)) { setFailed(true); setLoading(false); return; }
    const rows = subjectRows || [];
    const sc = rows.length;
    const ac = rows.filter(r => r.status === 'Active').length;
    setSubjectCount(sc);
    cache.set(cacheKeys.classes(userId), { teacherFirstName: teacher.first_name || '', subjectCount: sc, activeCount: ac });
    setFromCache(false);
    setLoading(false);
  }, [online]);

  useEffect(() => { loadData(); }, [loadData]);

  const slow = useSlowLoad(loading);

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  }, []);

  if (failed && !fromCache) {
    if (!online) return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center px-6">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center text-3xl">📶</div>
        <h2 className="text-xl font-bold text-slate-800">No offline data available</h2>
        <p className="text-slate-500 text-sm max-w-xs">Visit this page while online to enable offline access.</p>
      </div>
    );
    return <SlowLoadFallback onRetry={loadData} />;
  }
  if (loading && slow && !fromCache) {
    return <SlowLoadFallback onRetry={loadData} />;
  }

  type OptionKey = 'ENGINE' | 'PRESENTATION' | 'PRESENTER' | 'PRACTICE' | 'DEMO' | 'CLASSES';

  const getOptionStyle = (option: OptionKey) => {
    switch (option) {
      case 'ENGINE':
        return {
          gradient: 'from-cyan-500 to-sky-600',
          textColor: 'text-cyan-600',
          illustration: <Cpu size={80} className="absolute -bottom-4 -right-4 text-cyan-500/10 rotate-12" />,
          icon: Cpu,
          subtitle: 'CONTENT ENGINE',
          title: 'Workspace',
          description: 'Use a controlled flow for creating learning content in an AI-powered workspace.',
        };
      case 'PRESENTATION':
        return {
          gradient: 'from-amber-500 to-orange-600',
          textColor: 'text-amber-600',
          illustration: <Presentation size={80} className="absolute -bottom-4 -right-4 text-amber-500/10 rotate-12" />,
          icon: Presentation,
          subtitle: 'SLIDES',
          title: 'Presentation',
          description: 'Build and present slide decks for your lessons.',
        };
      case 'PRESENTER':
        return {
          gradient: 'from-violet-600 to-fuchsia-600',
          textColor: 'text-violet-600',
          illustration: <FileJson size={80} className="absolute -bottom-4 -right-4 text-violet-500/10 rotate-12" />,
          icon: FileJson,
          subtitle: 'JSON TO SLIDES',
          title: 'Presenter',
          description: 'Paste any JSON data and render it as an interactive presentation.',
        };
      case 'PRACTICE':
        return {
          gradient: 'from-emerald-500 to-teal-600',
          textColor: 'text-emerald-600',
          illustration: <ClipboardList size={80} className="absolute -bottom-4 -right-4 rotate-12 text-emerald-500/10" />,
          icon: ClipboardList,
          subtitle: 'QUESTION AUTHORING',
          title: 'Practice',
          description: 'Build standalone practice banks manually or generate questions from your own context.',
        };
      case 'DEMO':
        return {
          gradient: 'from-indigo-600 to-violet-600',
          textColor: 'text-indigo-600',
          illustration: <Layers size={80} className="absolute -bottom-4 -right-4 rotate-12 text-indigo-500/10" />,
          icon: Layers,
          subtitle: 'TOPIC LIST',
          title: 'Demo',
          description: 'Explore and manage units and chapters in a standalone topic list.',
        };
      case 'CLASSES':
        return {
          gradient: 'from-emerald-500 to-teal-600',
          textColor: 'text-emerald-600',
          illustration: <LayoutGrid size={80} className="absolute -bottom-4 -right-4 text-emerald-500/10 rotate-12" />,
          icon: LayoutGrid,
          subtitle: 'OVERVIEW',
          title: 'Classes',
          description: 'See all your classes and the subjects assigned to each.',
        };
    }
  };

  const options: OptionKey[] = ['ENGINE', 'CLASSES', 'PRESENTATION', 'DEMO'];

  const handleSelect = (option: OptionKey) => {
    if (option === 'ENGINE') navigate('/engine');
    else if (option === 'PRESENTATION') navigate('/presentation');
    else if (option === 'PRESENTER') navigate('/presenter');
    else if (option === 'PRACTICE') navigate('/practice');
    else if (option === 'DEMO') navigate('/demo');
    else if (option === 'CLASSES') navigate('/classes');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8" data-tour="home-intro">
      {fromCache && (
        <div className="mb-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-semibold">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
          Showing cached data
        </div>
      )}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 md:mb-12"
      >
        <div>
          <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight mb-2">
            {greeting}
            {teacherFirstName && (
              <>
                , <br className="block md:hidden" />
                <span className="bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 to-violet-600">
                  {teacherFirstName}
                </span>
              </>
            )}
          </h1>
          <p className="text-slate-500 text-base md:text-lg font-medium">
            Pick an option to get started today.
          </p>
        </div>

        <div className="w-full md:w-auto">
          <div className="bg-white px-6 py-4 rounded-2xl shadow-sm border border-slate-100 flex justify-around md:justify-start gap-8 md:gap-8" data-tour="home-stats">
            <div className="text-center">
              {loading ? (
                <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" />
              ) : (
                <p className="text-2xl font-bold text-slate-800">{subjectCount}</p>
              )}
              <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Subjects</p>
            </div>
            <div className="w-px bg-slate-100"></div>
            <div className="text-center">
              <p className="text-2xl font-bold text-slate-800">{new Date().getDate()}</p>
              <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">{new Date().toLocaleString('default', { month: 'short' })}</p>
            </div>
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 pb-20 md:pb-0">
        {options.map((opt, idx) => {
          const style = getOptionStyle(opt);
          const Icon = style.icon;

          return (
            <motion.div
              key={opt}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: idx * 0.1 }}
              whileHover={!loading ? { y: -5, scale: 1.01 } : undefined}
              whileTap={!loading ? { scale: 0.98 } : undefined}
              onClick={() => !loading && handleSelect(opt)}
              className={`group relative bg-white rounded-[2rem] p-6 md:p-8 shadow-sm border border-slate-100 overflow-hidden transition-all duration-300 ${loading ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:shadow-2xl active:bg-slate-50'}`}
              id={`option-${opt}`}
              data-tour={`option-${opt}`}
            >
              {style.illustration}
              <div className={`absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${style.gradient} opacity-5 rounded-bl-[4rem]`}></div>

              <div className="flex items-start gap-5 md:gap-6 relative z-10">
                <div className={`w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-gradient-to-br ${style.gradient} shadow-lg flex items-center justify-center text-white flex-shrink-0 group-hover:scale-110 transition-transform duration-300`}>
                  <Icon size={28} className="md:w-8 md:h-8" strokeWidth={2.5} />
                </div>

                <div className="flex-1">
                  <p className={`text-xs md:text-sm font-bold uppercase tracking-wider mb-1 ${style.textColor}`}>{style.subtitle}</p>
              <h3 className="text-xl md:text-2xl font-bold text-slate-800 mb-1.5 md:mb-2">{style.title === 'Workspace' ? 'Forge Furnace' : style.title}</h3>
                  <p className="text-sm md:text-base text-slate-500 font-medium leading-relaxed max-w-xs">{style.description}</p>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};
