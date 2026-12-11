import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { useParams } from 'react-router';
import {
  Trophy, Flame, Activity, Award, BookOpen, Library,
  ClipboardList, Target, ChevronRight, Sparkles,
} from 'lucide-react';
import { supabase } from '../../utils/supabase/client';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { WALKTHROUGHS } from '../data/walkthroughs';
import { HEATMAP_SCALE } from '../data/palette';
import { SkeletonStudentDetailDashboard, Skeleton } from './Skeleton';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import { renderQuestionText } from '../utils/questionText';

// ---------- Types ----------
type Period = 'WEEK' | 'MONTH' | 'ALL';
type AchTab = 'GOAL' | 'BADGES' | 'JOURNEY';
type LearnView = 'DAILY' | 'MIX';
type ScoreType = 'ALL' | 'QUIZ' | 'PRACTICE';
type ScorePeriod = 'DAY' | 'WEEK' | 'MONTH';

interface Student {
  id: string;
  first_name: string;
  last_name: string;
  login_email: string;
  profile_pic_url?: string | null;
  status: string;
  grade?: string | null;
  subjects?: any;
}
interface TimeRow {
  date: string;
  progress: { quiz?: number; practice?: number; lesson?: number; resource?: number } | null;
  total_seconds: number;
}
interface QuizInstance {
  submitted_at: string; percentage: number; score: number; total: number;
}
interface QuizRow {
  quiz_id: string; instances: QuizInstance[] | null;
  Quizzes: { title: string; Subjects: { id: string; name: string } | null } | null;
}
interface PracticeRow {
  chapter_id: string; instances: QuizInstance[] | null;
  Chapters: { title: string; Units: { Subjects: { id: string; name: string } | null } | null } | null;
}

// ---------- Helpers ----------
const parseJsonbStringArray = (raw: unknown): string[] => {
  if (Array.isArray(raw)) return raw.filter((v): v is string => typeof v === 'string');
  if (typeof raw === 'string') { try { const p = JSON.parse(raw); return Array.isArray(p) ? p.filter((v): v is string => typeof v === 'string') : []; } catch { return []; } }
  return [];
};
const toISODate = (d: Date) => {
  const y = d.getFullYear(); const m = String(d.getMonth() + 1).padStart(2, '0'); const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};
const fmtTime = (s: number) => {
  if (s < 60) return `${Math.round(s)}s`;
  const m = s / 60; if (m < 60) return `${Math.round(m)}m`;
  const h = m / 60; return `${h.toFixed(1)}h`;
};
const fmtRelative = (iso: string | null) => {
  if (!iso) return null;
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
};
const initialsOf = (f: string, l: string) => `${f?.[0] || ''}${l?.[0] || ''}`.toUpperCase() || '?';

// ---------- Streak ----------
const computeStreaks = (rows: TimeRow[]) => {
  const map = new Map(rows.map(r => [r.date, r.total_seconds]));
  const today = new Date(); today.setHours(0, 0, 0, 0);
  let current = 0; const cur = new Date(today);
  if (!(map.get(toISODate(cur)) ?? 0)) cur.setDate(cur.getDate() - 1);
  while ((map.get(toISODate(cur)) ?? 0) > 0) { current++; cur.setDate(cur.getDate() - 1); }
  let best = 0; let run = 0;
  const dates = [...map.keys()].sort();
  let prev: Date | null = null;
  for (const d of dates) {
    if ((map.get(d) ?? 0) <= 0) { run = 0; prev = null; continue; }
    const cd = new Date(d);
    if (prev && (cd.getTime() - prev.getTime()) === 86400000) run++; else run = 1;
    best = Math.max(best, run); prev = cd;
  }
  return { current, best };
};

// ---------- Page ----------
export const StudentDetailPage: React.FC = () => {
  const { studentId, subjectId } = useParams<{subjectId?: string; studentId: string }>();
  const scoped = Boolean(subjectId);
  const [scopedSubjectName, setScopedSubjectName] = useState<string>('');
  const [student, setStudent] = useState<Student | null>(null);
  const [subjectsList, setSubjectsList] = useState<{ id: string; name: string }[]>([]);
  const [timeRows, setTimeRows] = useState<TimeRow[]>([]);
  const [quizRows, setQuizRows] = useState<QuizRow[]>([]);
  const [practiceRows, setPracticeRows] = useState<PracticeRow[]>([]);
  const [practiceQuestionsByChapter, setPracticeQuestionsByChapter] = useState<Record<string, any[]>>({});
  const [reviewing, setReviewing] = useState<null | {
    title: string; subject: string; type: 'QUIZ' | 'PRACTICE';
    score: number; total: number; pct: number; submittedAt: string;
    questions: any[]; answers: any[];
  }>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const [achTab, setAchTab] = useState<AchTab>('GOAL');
  const [learnView, setLearnView] = useState<LearnView>('DAILY');
  const [learnPeriod, setLearnPeriod] = useState<Period>('WEEK');
  const [learnSubjectId, setLearnSubjectId] = useState<string | 'ALL'>('ALL');
  const [scoreType, setScoreType] = useState<ScoreType>('ALL');
  const [scorePeriod, setScorePeriod] = useState<ScorePeriod>('WEEK');
  const [scoreSubjectId, setScoreSubjectId] = useState<string | 'ALL'>('ALL');

  useWalkthrough(WALKTHROUGHS.studentDetail);

  const load = useCallback(async () => {
    if (!studentId) return;
    setLoading(true); setFailed(false);

    const { data: s, error: sErr } = await supabase
      .from('Students')
      .select('*')
      .eq('id', studentId).maybeSingle();
    if (sErr || !s) {
      console.error('Student load failed:', sErr);
      setFailed(true);
      setLoading(false); return;
    }
    setStudent(s as Student);

    const subjectIds = parseJsonbStringArray((s as any).subjects);
    const subjectsP = subjectIds.length
      ? supabase.from('Aura_Subjects').select('id, name').in('id', subjectIds)
      : Promise.resolve({ data: [], error: null } as any);
    if (subjectId) {
      supabase.from('Aura_Subjects').select('name').eq('id', subjectId).maybeSingle()
        .then(({ data }) => { if (data?.name) setScopedSubjectName(data.name); });
    }

    const [
      { data: subs,  error: subsErr  },
      { data: tRows, error: tErr     },
      { data: qRows, error: qErr     },
      { data: pRows, error: pErr     },
    ] = await Promise.all([
      subjectsP,
      supabase.from('Progress_Time').select('date, progress, total_seconds').eq('user_id', studentId),
      supabase.from('Quiz_Progress').select('quiz_id, instances, Quizzes:Aura_Quizzes(title, questions, Subjects:Aura_Subjects(id, name))').eq('user_id', studentId),
      supabase.from('Practice_Progress').select('chapter_id, instances, Chapters:Aura_Chapters(title, Units:Aura_Units(Subjects:Aura_Subjects(id, name)))').eq('user_id', studentId),
    ]);
    setSubjectsList((subs as any[]) || []);
    setTimeRows((tRows as TimeRow[]) || []);
    setQuizRows((qRows as any[]) || []);
    setPracticeRows((pRows as any[]) || []);

    const chapterIds = Array.from(new Set(((pRows as any[]) || []).map(r => r.chapter_id).filter(Boolean)));
    if (chapterIds.length) {
      const { data: practiceDefs } = await supabase
        .from('Aura_Practice')
        .select('chapter_id, questions')
        .in('chapter_id', chapterIds);
      const map: Record<string, any[]> = {};
      (practiceDefs || []).forEach((row: any) => {
        try {
          map[row.chapter_id] = typeof row.questions === 'string' ? JSON.parse(row.questions) : (row.questions || []);
        } catch { map[row.chapter_id] = []; }
      });
      setPracticeQuestionsByChapter(map);
    }

    setLoading(false);
  }, [studentId, subjectId]);

  useEffect(() => { load(); }, [load]);

  const slow = useSlowLoad(loading);

  // ---------- Scoped filters ----------
  const effectiveQuizRows = useMemo(
    () => scoped ? quizRows.filter(q => q.Quizzes?.Subjects?.id === subjectId) : quizRows,
    [quizRows, scoped, subjectId]
  );
  const effectivePracticeRows = useMemo(
    () => scoped ? practiceRows.filter(p => p.Chapters?.Units?.Subjects?.id === subjectId) : practiceRows,
    [practiceRows, scoped, subjectId]
  );
  // When scoped, Progress_Time has no per-subject breakdown — synthesize a per-day series
  // from quiz/practice instance.time_taken_seconds for this subject.
  const effectiveTimeRows: TimeRow[] = useMemo(() => {
    if (!scoped) return timeRows;
    const byDate = new Map<string, { quiz: number; practice: number }>();
    const parse = (v: any): any[] => { if (!v) return []; if (typeof v === 'string') { try { return JSON.parse(v) || []; } catch { return []; } } return v; };
    effectiveQuizRows.forEach(q => parse(q.instances).forEach((i: any) => {
      const d = (i.submitted_at || '').slice(0, 10); if (!d) return;
      const cur = byDate.get(d) || { quiz: 0, practice: 0 };
      cur.quiz += Number(i.time_taken_seconds) || 0;
      byDate.set(d, cur);
    }));
    effectivePracticeRows.forEach(p => parse(p.instances).forEach((i: any) => {
      const d = (i.submitted_at || '').slice(0, 10); if (!d) return;
      const cur = byDate.get(d) || { quiz: 0, practice: 0 };
      cur.practice += Number(i.time_taken_seconds) || 0;
      byDate.set(d, cur);
    }));
    return [...byDate.entries()].map(([date, p]) => ({
      date,
      progress: { quiz: p.quiz, practice: p.practice, lesson: 0, resource: 0 },
      total_seconds: p.quiz + p.practice,
    }));
  }, [scoped, timeRows, effectiveQuizRows, effectivePracticeRows]);

  // ---------- Derived ----------
  const streaks = useMemo(() => computeStreaks(effectiveTimeRows), [effectiveTimeRows]);
  const todaySec = useMemo(() => {
    const t = toISODate(new Date());
    return effectiveTimeRows.find(r => r.date === t)?.total_seconds ?? 0;
  }, [effectiveTimeRows]);
  const dailyGoalSec = 3600;
  const goalPct = Math.min(100, Math.round((todaySec / dailyGoalSec) * 100));

  const lastActiveISO = useMemo(() => {
    const dates = effectiveTimeRows.filter(r => r.total_seconds > 0).map(r => r.date).sort();
    return dates.length ? new Date(dates[dates.length - 1] + 'T00:00:00').toISOString() : null;
  }, [effectiveTimeRows]);

  // 12-week heatmap (84 days, oldest left)
  const heatmap = useMemo(() => {
    const cells: { date: string; sec: number }[] = [];
    const map = new Map(effectiveTimeRows.map(r => [r.date, r.total_seconds]));
    const today = new Date(); today.setHours(0, 0, 0, 0);
    for (let i = 83; i >= 0; i--) {
      const d = new Date(today); d.setDate(today.getDate() - i);
      const key = toISODate(d);
      cells.push({ date: key, sec: map.get(key) ?? 0 });
    }
    return cells;
  }, [effectiveTimeRows]);

  // Learning dashboard period window
  const learnWindow = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    if (learnPeriod === 'WEEK') {
      const monday = new Date(today); const dow = monday.getDay();
      monday.setDate(monday.getDate() + (dow === 0 ? -6 : 1 - dow));
      return { start: monday, end: today };
    }
    if (learnPeriod === 'MONTH') {
      const start = new Date(today); start.setDate(1);
      return { start, end: today };
    }
    return { start: new Date(2000, 0, 1), end: today };
  }, [learnPeriod]);

  const inWindow = (dateStr: string) => {
    const d = new Date(dateStr + 'T00:00:00');
    return d >= learnWindow.start && d <= learnWindow.end;
  };
  const filteredTime = useMemo(() => effectiveTimeRows.filter(r => inWindow(r.date)), [effectiveTimeRows, learnWindow]);

  // Bar series
  const barSeries = useMemo(() => {
    if (learnPeriod === 'WEEK') {
      const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const arr = labels.map((label, idx) => {
        const d = new Date(learnWindow.start); d.setDate(d.getDate() + idx);
        const key = toISODate(d);
        const sec = filteredTime.find(r => r.date === key)?.total_seconds ?? 0;
        const isToday = key === toISODate(new Date());
        return { label, sec, isToday };
      });
      return arr;
    }
    if (learnPeriod === 'MONTH') {
      const weeks: { label: string; sec: number; isToday: boolean }[] = [];
      const start = new Date(learnWindow.start);
      let cursor = new Date(start);
      let i = 1;
      while (cursor <= learnWindow.end) {
        const wkStart = new Date(cursor);
        const wkEnd = new Date(cursor); wkEnd.setDate(wkEnd.getDate() + 6);
        const sec = filteredTime.filter(r => { const d = new Date(r.date + 'T00:00:00'); return d >= wkStart && d <= wkEnd; })
          .reduce((acc, r) => acc + r.total_seconds, 0);
        weeks.push({ label: `W${i}`, sec, isToday: false });
        cursor.setDate(cursor.getDate() + 7); i++;
      }
      return weeks;
    }
    const byMonth = new Map<string, number>();
    effectiveTimeRows.forEach(r => {
      const d = new Date(r.date + 'T00:00:00');
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      byMonth.set(key, (byMonth.get(key) ?? 0) + r.total_seconds);
    });
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return [...byMonth.entries()].sort().map(([k, sec]) => ({ label: months[parseInt(k.split('-')[1])], sec, isToday: false }));
  }, [filteredTime, learnPeriod, learnWindow, effectiveTimeRows]);

  const maxBar = useMemo(() => Math.max(1, ...barSeries.map(b => b.sec)), [barSeries]);

  // Mix totals
  const mix = useMemo(() => {
    const acc = { lesson: 0, resource: 0, quiz: 0, practice: 0 };
    filteredTime.forEach(r => {
      acc.lesson += r.progress?.lesson ?? 0;
      acc.resource += r.progress?.resource ?? 0;
      acc.quiz += r.progress?.quiz ?? 0;
      acc.practice += r.progress?.practice ?? 0;
    });
    const total = acc.lesson + acc.resource + acc.quiz + acc.practice;
    return { ...acc, total };
  }, [filteredTime]);

  // Subjects pane (learning)
  const subjectsTime = useMemo(() => {
    const totals = new Map<string, { id: string; name: string; sec: number }>();
    subjectsList.forEach(s => totals.set(s.id, { id: s.id, name: s.name, sec: 0 }));
    // Distribute quiz+practice time only (we know the subject for these)
    effectiveQuizRows.forEach(q => {
      const sid = q.Quizzes?.Subjects?.id; if (!sid) return;
      const entry = totals.get(sid); if (!entry) return;
      const sec = (q.instances ?? []).reduce((acc, inst: any) => acc + (Number(inst.time_taken_seconds) || 0), 0);
      entry.sec += sec;
    });
    effectivePracticeRows.forEach(p => {
      const sid = p.Chapters?.Units?.Subjects?.id; if (!sid) return;
      const entry = totals.get(sid); if (!entry) return;
      const sec = (p.instances ?? []).reduce((acc, inst: any) => acc + (Number(inst.time_taken_seconds) || 0), 0);
      entry.sec += sec;
    });
    return [...totals.values()].sort((a, b) => b.sec - a.sec);
  }, [subjectsList, effectiveQuizRows, effectivePracticeRows]);

  const allSubjectsTotal = useMemo(() => filteredTime.reduce((a, r) => a + r.total_seconds, 0), [filteredTime]);

  // Score period window
  const scoreWindow = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    if (scorePeriod === 'DAY') return { start: today, end: new Date() };
    if (scorePeriod === 'WEEK') {
      const monday = new Date(today); const dow = monday.getDay();
      monday.setDate(monday.getDate() + (dow === 0 ? -6 : 1 - dow));
      return { start: monday, end: new Date() };
    }
    const start = new Date(today); start.setDate(1);
    return { start, end: new Date() };
  }, [scorePeriod]);

  const parseJson = (v: any): any => {
    if (!v) return null;
    if (typeof v === 'string') { try { return JSON.parse(v); } catch { return null; } }
    return v;
  };

  type Attempt = {
    key: string; title: string; subject: string; subjectId: string;
    type: 'QUIZ' | 'PRACTICE'; pct: number; score: number; total: number; ts: number;
    submittedAt: string; answers: any[]; questions: any[];
  };
  const allAttempts: Attempt[] = useMemo(() => {
    const out: Attempt[] = [];
    effectiveQuizRows.forEach(q => {
      const instances = parseJson(q.instances) || [];
      const questions = parseJson((q as any).Quizzes?.questions) || [];
      instances.forEach((i: any) => {
        const ts = new Date(i.submitted_at).getTime();
        if (ts < scoreWindow.start.getTime() || ts > scoreWindow.end.getTime()) return;
        out.push({
          key: `q-${q.quiz_id}-${i.instance_no}`, title: q.Quizzes?.title ?? 'Quiz',
          subject: q.Quizzes?.Subjects?.name ?? '—', subjectId: q.Quizzes?.Subjects?.id ?? '',
          type: 'QUIZ', pct: i.percentage, score: i.score, total: i.total, ts,
          submittedAt: i.submitted_at, answers: i.answers || [], questions,
        });
      });
    });
    effectivePracticeRows.forEach(p => {
      const instances = parseJson(p.instances) || [];
      const questions = practiceQuestionsByChapter[p.chapter_id] || [];
      instances.forEach((i: any) => {
        const ts = new Date(i.submitted_at).getTime();
        if (ts < scoreWindow.start.getTime() || ts > scoreWindow.end.getTime()) return;
        out.push({
          key: `p-${p.chapter_id}-${i.instance_no}`, title: p.Chapters?.title ?? 'Practice',
          subject: p.Chapters?.Units?.Subjects?.name ?? '—', subjectId: p.Chapters?.Units?.Subjects?.id ?? '',
          type: 'PRACTICE', pct: i.percentage, score: i.score, total: i.total, ts,
          submittedAt: i.submitted_at, answers: i.answers || [], questions,
        });
      });
    });
    return out;
  }, [effectiveQuizRows, effectivePracticeRows, practiceQuestionsByChapter, scoreWindow]);

  const bestAttempts = useMemo(() => {
    const best = new Map<string, Attempt>();
    allAttempts.forEach(a => {
      if (scoreType !== 'ALL' && a.type !== scoreType) return;
      if (scoreSubjectId !== 'ALL' && a.subjectId !== scoreSubjectId) return;
      const k = `${a.type}-${a.title}-${a.subjectId}`;
      const cur = best.get(k);
      if (!cur || a.pct > cur.pct) best.set(k, a);
    });
    return [...best.values()].sort((a, b) => b.pct - a.pct);
  }, [allAttempts, scoreType, scoreSubjectId]);

  const subjectsScores = useMemo(() => {
    const cnt = new Map<string, number>();
    allAttempts.forEach(a => { if (scoreType === 'ALL' || a.type === scoreType) cnt.set(a.subjectId, (cnt.get(a.subjectId) ?? 0) + 1); });
    return subjectsList.map(s => ({ id: s.id, name: s.name, count: cnt.get(s.id) ?? 0 })).sort((a, b) => b.count - a.count);
  }, [allAttempts, subjectsList, scoreType]);

  const totalAttemptsCount = useMemo(() => allAttempts.filter(a => scoreType === 'ALL' || a.type === scoreType).length, [allAttempts, scoreType]);

  if (failed || (loading && slow)) {
    return <SlowLoadFallback onRetry={load} />;
  }

  // ---------- Render ----------
  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8">
      {/* Header — Student Name Card */}
      <div className="flex flex-col gap-6 mb-8 md:mb-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          data-tour="student-header"
          className="flex flex-col md:flex-row md:items-center justify-between gap-6"
        >
          <div className="flex items-center gap-4 md:gap-6 min-w-0">
            {student?.profile_pic_url ? (
              <img src={student.profile_pic_url} alt={`${student.first_name} ${student.last_name}`}
                className="w-16 h-16 md:w-20 md:h-20 rounded-2xl md:rounded-3xl object-cover shadow-lg shadow-violet-100 transform -rotate-3" />
            ) : (
              <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl md:rounded-3xl bg-gradient-to-br from-violet-500 to-violet-600 text-white shadow-lg shadow-violet-100 flex items-center justify-center transform -rotate-3">
                <span className="text-2xl md:text-3xl font-black">
                  {student ? initialsOf(student.first_name, student.last_name) : '?'}
                </span>
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight truncate">
                {student ? `${student.first_name} ${student.last_name}` : '…'}
              </h1>
              <p className="text-slate-500 text-base md:text-lg truncate">
                {scoped
                  ? (scopedSubjectName ? `Progress in ${scopedSubjectName}` : 'Progress in this subject')
                  : student?.grade
                    ? `${student.grade} · ${subjectsList.length} subject${subjectsList.length === 1 ? '' : 's'} enrolled`
                    : subjectsList.length
                      ? `${subjectsList.length} subject${subjectsList.length === 1 ? '' : 's'} enrolled`
                      : student?.login_email ?? ''}
              </p>
            </div>
          </div>
          {lastActiveISO && (
            <div className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 text-slate-600 text-xs font-bold self-start md:self-auto">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Active {fmtRelative(lastActiveISO)}
            </div>
          )}
        </motion.div>

        {/* Mobile-only streak stats: shown right after the name card */}
        <div className="md:hidden bg-white px-6 py-4 rounded-2xl shadow-sm border border-slate-100 flex justify-around gap-8" data-tour="student-streak-stats">
          <div className="text-center">
            {loading ? (
              <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" />
            ) : (
              <p className="text-2xl font-bold text-slate-800">{streaks.current}</p>
            )}
            <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Current</p>
          </div>
          <div className="w-px bg-slate-100"></div>
          <div className="text-center">
            {loading ? (
              <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" />
            ) : (
              <p className="text-2xl font-bold text-slate-800">{streaks.best}</p>
            )}
            <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Best</p>
          </div>
        </div>
      </div>

      {loading ? (
        <SkeletonStudentDetailDashboard />
      ) : (
      <>
      <motion.div
        initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-[2rem] shadow-sm border border-slate-100 overflow-hidden mb-12"
      >
      {/* ACHIEVEMENT SECTION */}
      <section data-tour="student-achievements">
        <div className="px-5 md:px-8 py-5 md:py-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-violet-500 to-violet-600 flex items-center justify-center text-white shadow-sm">
              <Trophy size={20} strokeWidth={2.5} />
            </div>
            <div>
              <p className="text-[10px] md:text-xs font-extrabold uppercase tracking-wider text-violet-600">Achievements</p>
              <h3 className="text-lg md:text-xl font-extrabold text-slate-900">
                {achTab === 'GOAL' ? "Today's progress" : achTab === 'BADGES' ? `${Math.min(6, Math.floor(streaks.best / 2))} of 6 badges` : 'Last 12 weeks'}
              </h3>
            </div>
          </div>
          <div className="flex bg-slate-100 p-1 rounded-xl self-start md:self-auto">
            {(['GOAL', 'BADGES', 'JOURNEY'] as AchTab[]).map(t => (
              <button key={t} onClick={() => setAchTab(t)}
                className={`px-3 md:px-4 py-1.5 md:py-2 rounded-lg text-xs md:text-sm font-bold transition-all ${achTab === t ? 'bg-white text-violet-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                {t === 'GOAL' ? "Today's Goal" : t === 'BADGES' ? 'Badges' : 'Your Journey'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 md:divide-x md:divide-slate-100">
          {/* Streaks pane */}
          <div className="md:col-span-1 flex flex-col gap-3 p-5 md:p-8">
            {[
              { label: 'Current streak', value: streaks.current, sub: 'in a row', Icon: Flame, tone: 'text-violet-600 bg-violet-50' },
              { label: 'Best streak', value: streaks.best, sub: 'personal record', Icon: Trophy, tone: 'text-indigo-600 bg-indigo-50' },
            ].map(s => (
              <div key={s.label} className="hidden md:flex rounded-2xl bg-white border border-slate-100 shadow-sm p-4 items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${s.tone}`}>
                  <s.Icon size={18} strokeWidth={2.5} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">{s.label}</p>
                  {loading ? (
                    <div className="mt-1 space-y-1.5">
                      <Skeleton className="h-6 w-12" rounded="rounded-md" />
                      <Skeleton className="h-2.5 w-20" rounded="rounded-full" />
                    </div>
                  ) : (
                    <>
                      <p className="text-2xl font-black text-slate-900 leading-none mt-0.5">{s.value}</p>
                      <p className="text-[11px] font-bold text-slate-500 mt-1">{s.sub}</p>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Right pane */}
          <div className="md:col-span-3 p-5 md:p-8">
            {achTab === 'GOAL' && (
              <div className="flex flex-col items-center justify-center h-full py-4">
                <div className="relative w-44 h-44 md:w-52 md:h-52">
                  <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                    <circle cx="50" cy="50" r="42" stroke="var(--surface-subtle)" strokeWidth="10" fill="none" />
                    <circle cx="50" cy="50" r="42" stroke="url(#goalGrad)" strokeWidth="10" fill="none"
                      strokeDasharray={`${(goalPct / 100) * 263.9} 263.9`} strokeLinecap="round" />
                    <defs>
                      <linearGradient id="goalGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="var(--brand-600)" /><stop offset="100%" stopColor="var(--brand-accent-600)" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <p className="text-4xl md:text-5xl font-black text-slate-900">{goalPct}%</p>
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mt-1">of 1 hour</p>
                  </div>
                </div>
                <p className="text-sm md:text-base font-extrabold text-slate-700 mt-4">
                  {goalPct >= 100 ? '🎉 Goal smashed!' : goalPct >= 50 ? '💪 Halfway there!' : goalPct > 0 ? '✨ Nice start!' : "🚀 Let's begin today."}
                </p>
              </div>
            )}
            {achTab === 'BADGES' && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                {[
                  { name: '3-day streak', emoji: '🔥', need: 3 },
                  { name: '7-day streak', emoji: '⭐', need: 7 },
                  { name: '14-day streak', emoji: '🏅', need: 14 },
                  { name: '30-day streak', emoji: '🏆', need: 30 },
                  { name: '60-day streak', emoji: '💎', need: 60 },
                  { name: '100-day streak', emoji: '👑', need: 100 },
                ].map(b => {
                  const earned = streaks.best >= b.need;
                  return (
                    <div key={b.name} className={`aspect-square rounded-2xl flex flex-col items-center justify-center p-2 text-center ${earned ? 'bg-gradient-to-br from-violet-500 to-violet-600 text-white shadow-md' : 'bg-slate-100 text-slate-400'}`}>
                      <span className={`text-2xl md:text-3xl mb-1 ${earned ? '' : 'grayscale opacity-50'}`}>{b.emoji}</span>
                      <span className="text-[9px] md:text-[10px] font-extrabold uppercase tracking-wide">{b.name}</span>
                    </div>
                  );
                })}
              </div>
            )}
            {achTab === 'JOURNEY' && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-flow-col grid-rows-7 gap-1">
                  {heatmap.map(c => {
                    const lvl = c.sec === 0 ? 0 : c.sec < 600 ? 1 : c.sec < 1800 ? 2 : c.sec < 3600 ? 3 : 4;
                    const bg = HEATMAP_SCALE[lvl];
                    return <div key={c.date} title={`${c.date}: ${fmtTime(c.sec)}`} className={`w-3 h-3 md:w-3.5 md:h-3.5 rounded-sm ${bg}`} />;
                  })}
                </div>
                <div className="flex items-center justify-end gap-1 text-[10px] font-bold text-slate-400 uppercase">
                  Less
                  {HEATMAP_SCALE.map(b => <div key={b} className={`w-3 h-3 rounded-sm ${b}`} />)}
                  More
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Divider */}
      <div className="space-y-1.5">
        <div className="h-px bg-gradient-to-r from-transparent via-violet-300 to-transparent" />
        <div className="h-px bg-gradient-to-r from-transparent via-indigo-300 to-transparent" />
      </div>

      {/* LEARNING DASHBOARD */}
      <section data-tour="student-learning">
        <div className="px-5 md:px-8 py-5 md:py-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center text-white shadow-sm">
              <Activity size={20} strokeWidth={2.5} />
            </div>
            <div>
              <p className="text-[10px] md:text-xs font-extrabold uppercase tracking-wider text-indigo-600">Time Usage</p>
              <h3 className="text-lg md:text-xl font-extrabold text-slate-900">{learnPeriod === 'WEEK' ? 'This Week' : learnPeriod === 'MONTH' ? 'This Month' : 'All Time'}</h3>
            </div>
            <div className="md:hidden flex bg-slate-100 p-1 rounded-xl ml-auto">
              {(['WEEK', 'MONTH', 'ALL'] as Period[]).map(p => (
                <button key={p} onClick={() => setLearnPeriod(p)}
                  className={`px-2 py-1.5 rounded-lg text-xs font-bold transition-all ${learnPeriod === p ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  {p === 'WEEK' ? 'W' : p === 'MONTH' ? 'M' : 'A'}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 self-start md:self-auto">
            <div className="flex bg-slate-100 p-1 rounded-xl">
              {(['DAILY', 'MIX'] as LearnView[]).map(t => (
                <button key={t} onClick={() => setLearnView(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${learnView === t ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  {t === 'DAILY' ? 'Time Spent' : 'Activity'}
                </button>
              ))}
            </div>
            <div className="hidden md:flex bg-slate-100 p-1 rounded-xl">
              {(['WEEK', 'MONTH', 'ALL'] as Period[]).map(p => (
                <button key={p} onClick={() => setLearnPeriod(p)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${learnPeriod === p ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  {p === 'WEEK' ? 'Week' : p === 'MONTH' ? 'Month' : 'All'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className={`grid grid-cols-1 ${scoped ? '' : 'md:grid-cols-4 md:divide-x md:divide-slate-100'}`}>
          {!scoped && (
            <div className="md:col-span-1 flex flex-col gap-2 p-5 md:p-8">
              <button onClick={() => setLearnSubjectId('ALL')}
                className={`px-4 py-3 rounded-xl flex items-center justify-between transition-all ${learnSubjectId === 'ALL' ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow-md' : 'text-slate-700 hover:bg-slate-50'}`}>
                <span className="text-sm font-extrabold">All Subjects</span>
                <span className="text-xs font-bold opacity-90">{fmtTime(allSubjectsTotal)}</span>
              </button>
              {subjectsTime.map(s => (
                <button key={s.id} onClick={() => setLearnSubjectId(s.id)}
                  className={`px-4 py-3 rounded-xl flex items-center justify-between transition-all ${learnSubjectId === s.id ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow-md' : 'text-slate-700 hover:bg-slate-50'}`}>
                  <span className="text-sm font-bold truncate">{s.name}</span>
                  <span className="text-xs font-bold opacity-90 ml-2">{fmtTime(s.sec)}</span>
                </button>
              ))}
            </div>
          )}

          {/* Right pane */}
          <div className={`${scoped ? '' : 'md:col-span-3'} p-5 md:p-8`}>
            {filteredTime.length === 0 || allSubjectsTotal === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <span className="text-5xl mb-3">{learnPeriod === 'ALL' ? '🌱' : '📈'}</span>
                <p className="text-lg font-extrabold text-slate-700 mb-1">
                  {learnPeriod === 'WEEK' ? 'No activity this week' : learnPeriod === 'MONTH' ? 'No activity this month' : 'No activity yet'}
                </p>
                <span className="mt-3 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-extrabold uppercase tracking-wider">Every minute counts</span>
              </div>
            ) : learnView === 'DAILY' ? (
              <div className="relative">
                <div className="flex items-end gap-2 md:gap-3 h-48 md:h-56 border-l border-b border-dashed border-slate-200 pl-2 pb-1">
                  {barSeries.map(b => {
                    const h = b.sec === 0 ? 4 : Math.max(8, (b.sec / maxBar) * 180);
                    const empty = b.sec === 0;
                    const grad = b.isToday ? 'from-indigo-500 to-violet-600' : 'from-indigo-500 to-violet-500';
                    return (
                      <div key={b.label} className="flex-1 flex flex-col items-center gap-1.5">
                        <span className="text-[10px] font-bold text-slate-500">{b.sec > 0 ? fmtTime(b.sec) : ''}</span>
                        <div className={`w-full rounded-t-lg ${empty ? 'bg-slate-100' : `bg-gradient-to-t ${grad}`}`} style={{ height: `${h}px` }} />
                        <span className="text-[10px] font-extrabold text-slate-500">{b.label}</span>
                      </div>
                    );
                  })}
                </div>
                {learnPeriod === 'WEEK' && (
                  <div className="absolute left-2 right-0 top-1/2 border-t border-dashed border-emerald-400/60 pointer-events-none">
                    <span className="absolute -top-3 right-0 text-[10px] font-extrabold text-emerald-600 bg-white px-1.5">GOAL</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                {/* Donut */}
                <div className="relative w-44 h-44 md:w-52 md:h-52 mx-auto">
                  <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                    {(() => {
                      const segs = [
                        { val: mix.lesson, color: 'var(--chart-1)' },
                        { val: mix.resource, color: 'var(--chart-2)' },
                        { val: mix.quiz, color: 'var(--chart-3)' },
                        { val: mix.practice, color: 'var(--chart-4)' },
                      ];
                      let cum = 0;
                      return segs.map((s, i) => {
                        const frac = mix.total > 0 ? s.val / mix.total : 0;
                        const dash = frac * 100; const off = cum;
                        cum += dash;
                        return <circle key={i} cx="18" cy="18" r="15.915" fill="none" stroke={s.color} strokeWidth="4"
                          strokeDasharray={`${dash} ${100 - dash}`} strokeDashoffset={-off} />;
                      });
                    })()}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <p className="text-2xl md:text-3xl font-black text-slate-900">{fmtTime(mix.total)}</p>
                    <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">total</p>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  {[
                    { k: 'lesson', label: 'Lessons', Icon: BookOpen, color: 'text-indigo-600 bg-indigo-50', val: mix.lesson },
                    { k: 'resource', label: 'Reading', Icon: Library, color: 'text-violet-600 bg-violet-50', val: mix.resource },
                    { k: 'quiz', label: 'Quizzes', Icon: ClipboardList, color: 'text-emerald-600 bg-emerald-50', val: mix.quiz },
                    { k: 'practice', label: 'Practice', Icon: Target, color: 'text-amber-600 bg-amber-50', val: mix.practice },
                  ].map(({ k, label, Icon, color, val }) => {
                    const pct = mix.total ? Math.round((val / mix.total) * 100) : 0;
                    return (
                      <div key={k} className="flex items-center gap-3 px-3 py-2 rounded-xl bg-slate-50">
                        <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${color}`}><Icon size={16} strokeWidth={2.5} /></div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-extrabold text-slate-800">{label}</p>
                          <p className="text-[11px] font-bold text-slate-500">{fmtTime(val)}</p>
                        </div>
                        <span className="text-sm font-extrabold text-slate-700">{pct}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Divider */}
      <div className="space-y-1.5">
        <div className="h-px bg-gradient-to-r from-transparent via-indigo-300 to-transparent" />
        <div className="h-px bg-gradient-to-r from-transparent via-emerald-300 to-transparent" />
      </div>

      {/* SCORES DASHBOARD */}
      <section data-tour="student-scores">
        <div className="px-5 md:px-8 py-5 md:py-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center text-white shadow-sm">
              <Award size={20} strokeWidth={2.5} />
            </div>
            <div>
              <p className="text-[10px] md:text-xs font-extrabold uppercase tracking-wider text-emerald-600">Latest Scores</p>
              <h3 className="text-lg md:text-xl font-extrabold text-slate-900">
                {scorePeriod === 'DAY' ? 'Today' : scorePeriod === 'WEEK' ? 'This Week' : 'This Month'}
              </h3>
            </div>
            <div className="md:hidden flex bg-slate-100 p-1 rounded-xl ml-auto">
              {(['DAY', 'WEEK', 'MONTH'] as ScorePeriod[]).map(p => (
                <button key={p} onClick={() => setScorePeriod(p)}
                  className={`px-2 py-1.5 rounded-lg text-xs font-bold transition-all ${scorePeriod === p ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  {p === 'DAY' ? 'D' : p === 'WEEK' ? 'W' : 'M'}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 self-start md:self-auto">
            <div className="flex bg-slate-100 p-1 rounded-xl">
              {(['ALL', 'QUIZ', 'PRACTICE'] as ScoreType[]).map(t => (
                <button key={t} onClick={() => setScoreType(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${scoreType === t ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  {t === 'ALL' ? 'All' : t === 'QUIZ' ? 'Quiz' : 'Practice'}
                </button>
              ))}
            </div>
            <div className="hidden md:flex bg-slate-100 p-1 rounded-xl ml-auto">
              {(['DAY', 'WEEK', 'MONTH'] as ScorePeriod[]).map(p => (
                <button key={p} onClick={() => setScorePeriod(p)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${scorePeriod === p ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  {p === 'DAY' ? 'Day' : p === 'WEEK' ? 'Week' : 'Month'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className={`grid grid-cols-1 ${scoped ? '' : 'md:grid-cols-4 md:divide-x md:divide-slate-100'}`}>
          {!scoped && (
            <div className="md:col-span-1 flex flex-col gap-2 p-5 md:p-8">
              <button onClick={() => setScoreSubjectId('ALL')}
                className={`px-4 py-3 rounded-xl flex items-center justify-between transition-all ${scoreSubjectId === 'ALL' ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md' : 'text-slate-700 hover:bg-slate-50'}`}>
                <span className="text-sm font-extrabold">All Subjects</span>
                <span className="text-xs font-bold opacity-90">{totalAttemptsCount}</span>
              </button>
              {subjectsScores.map(s => (
                <button key={s.id} onClick={() => setScoreSubjectId(s.id)}
                  className={`px-4 py-3 rounded-xl flex items-center justify-between transition-all ${scoreSubjectId === s.id ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md' : 'text-slate-700 hover:bg-slate-50'}`}>
                  <span className="text-sm font-bold truncate">{s.name}</span>
                  <span className="text-xs font-bold opacity-90 ml-2">{s.count}</span>
                </button>
              ))}
            </div>
          )}

          {/* Attempts list */}
          <div className={`${scoped ? 'p-5 md:p-8' : 'md:col-span-3'}`}>
            {bestAttempts.length === 0 ? (
              <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-100 p-8 text-center">
                <span className="text-5xl mb-3 block">🎯</span>
                <p className="text-lg font-extrabold text-slate-700">
                  No attempts {scorePeriod === 'DAY' ? 'today' : scorePeriod === 'WEEK' ? 'this week' : 'this month'}
                </p>
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {bestAttempts.map(a => {
                  const emoji = a.pct >= 90 ? '🌟' : a.pct >= 70 ? '😊' : a.pct >= 50 ? '💪' : '📚';
                  const pill = a.pct >= 90 ? 'bg-emerald-100 text-emerald-700'
                    : a.pct >= 70 ? 'bg-indigo-100 text-indigo-600'
                    : a.pct >= 50 ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700';
                  return (
                    <li key={a.key}
                      onClick={() => setReviewing({
                        title: a.title, subject: a.subject, type: a.type,
                        score: a.score, total: a.total, pct: a.pct,
                        submittedAt: a.submittedAt, answers: a.answers, questions: a.questions,
                      })}
                      className="flex items-center gap-3 px-4 py-3 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer">
                      <span className="text-2xl">{emoji}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm md:text-base font-extrabold text-slate-800 truncate">{a.title}</p>
                        <p className="text-[11px] md:text-xs font-bold text-slate-500 truncate">
                          {a.subject} · {a.type === 'QUIZ' ? 'Quiz' : 'Practice'} · {a.score}/{a.total}
                        </p>
                      </div>
                      <span className={`px-3 py-1 rounded-lg text-sm font-extrabold ${pill}`}>{a.pct}%</span>
                      <ChevronRight size={16} className="text-slate-300" />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>
      </motion.div>
      </>
      )}

      {reviewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={() => setReviewing(null)}>
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col"
          >
            <div className="px-6 py-5 border-b border-slate-100 flex items-start gap-4">
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600">
                  {reviewing.type === 'QUIZ' ? 'Quiz Review' : 'Practice Review'}
                </p>
                <h2 className="text-xl md:text-2xl font-extrabold text-slate-900 truncate">{reviewing.title}</h2>
                <p className="text-xs font-bold text-slate-500 mt-0.5">
                  {reviewing.subject} · Submitted {new Date(reviewing.submittedAt).toLocaleString()}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-2xl font-black text-slate-900">{reviewing.pct}%</p>
                <p className="text-xs font-bold text-slate-500">{reviewing.score}/{reviewing.total}</p>
              </div>
              <button onClick={() => setReviewing(null)} className="text-slate-400 hover:text-slate-700 px-2 py-1 text-2xl leading-none">×</button>
            </div>
            <div className="overflow-y-auto p-6 space-y-4">
              {reviewing.questions.length === 0 ? (
                <p className="text-center text-slate-400 py-8 text-sm font-medium">
                  Question bank isn't available for this attempt.
                </p>
              ) : reviewing.questions.map((q: any, qIdx: number) => {
                const ans = reviewing.answers.find((a: any) => a.question_id === q.id);
                const correctIdx = typeof q.correctAnswer === 'number' ? q.correctAnswer : ans?.correct_option_index;
                const selectedIdx = ans?.selected_option_index;
                const isCorrect = ans?.is_correct;
                return (
                  <div key={q.id || qIdx} className="rounded-2xl border border-slate-100 p-4 md:p-5">
                    <div className="flex items-start gap-3 mb-3">
                      <span className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold ${isCorrect ? 'bg-emerald-100 text-emerald-700' : selectedIdx == null ? 'bg-slate-100 text-slate-500' : 'bg-rose-100 text-rose-700'}`}>
                        {qIdx + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm md:text-base font-extrabold text-slate-900">{renderQuestionText(q.question)}</p>
                        {q.imageUrl && (
                          <img src={q.imageUrl} alt="" className="mt-3 max-h-56 rounded-xl object-contain bg-slate-50" />
                        )}
                      </div>
                    </div>
                    <div className="space-y-1.5 mt-3">
                      {(q.options || []).map((opt: string, oIdx: number) => {
                        const isCorrectOpt = oIdx === correctIdx;
                        const isSelectedOpt = oIdx === selectedIdx;
                        const base = 'flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium border';
                        const cls = isCorrectOpt
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : isSelectedOpt
                          ? 'bg-rose-50 border-rose-200 text-rose-800'
                          : 'bg-slate-50 border-slate-100 text-slate-700';
                        return (
                          <div key={oIdx} className={`${base} ${cls}`}>
                            <span className="w-5 h-5 rounded-full bg-white border border-slate-200 text-[10px] font-extrabold flex items-center justify-center shrink-0">
                              {String.fromCharCode(65 + oIdx)}
                            </span>
                            <span className="flex-1">{renderQuestionText(opt)}</span>
                            {isCorrectOpt && <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">Correct</span>}
                            {isSelectedOpt && !isCorrectOpt && <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700">Chose</span>}
                            {isSelectedOpt && isCorrectOpt && <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">Chose</span>}
                          </div>
                        );
                      })}
                      {selectedIdx == null && (
                        <p className="text-xs font-bold text-slate-400 italic pt-1">No answer submitted</p>
                      )}
                    </div>
                    {q.explanation && (
                      <div className="mt-3 px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-100">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 mb-0.5">Explanation</p>
                        <p className="text-xs text-indigo-600">{renderQuestionText(q.explanation)}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
};
