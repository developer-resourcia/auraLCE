import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { useParams } from 'react-router';
import { Trophy, Crown, Medal, Flame } from 'lucide-react';
import { supabase } from '../../utils/supabase/client';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { WALKTHROUGHS } from '../data/walkthroughs';
import { SkeletonLeaderboard } from './Skeleton';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import { AVATAR_PALETTES as PALETTES } from '../data/palette';

type Period = 'WEEK' | 'MONTH' | 'ALL';

interface LeaderboardRow {
  student_id: string;
  first_name: string | null;
  last_name: string | null;
  quiz_seconds: number;
  practice_seconds: number;
  lesson_seconds: number;
  resource_seconds: number;
  total_seconds: number;
  active_days: number;
  last_active: string | null;
}

interface Ranked {
  student_id: string;
  name: string;
  initials: string;
  hours: number;
  active_days: number;
  rank: number;
}

const RANK_STYLES: Record<1 | 2 | 3, { bg: string; ring: string; text: string; icon: React.ReactNode }> = {
  1: { bg: 'bg-gradient-to-br from-amber-400 to-amber-500', ring: 'ring-amber-200', text: 'text-amber-700', icon: <Crown size={16} strokeWidth={2.5} /> },
  2: { bg: 'bg-gradient-to-br from-slate-300 to-slate-400',  ring: 'ring-slate-200', text: 'text-slate-600', icon: <Medal size={14} strokeWidth={2.5} /> },
  3: { bg: 'bg-gradient-to-br from-amber-400 to-amber-500', ring: 'ring-amber-200', text: 'text-amber-700', icon: <Medal size={14} strokeWidth={2.5} /> },
};

const initialsOf = (first: string | null, last: string | null) =>
  `${first?.[0] || ''}${last?.[0] || ''}`.toUpperCase() || '—';

const fullName = (first: string | null, last: string | null) =>
  `${first ?? ''} ${last ?? ''}`.trim() || 'Unknown';

export const SubjectLeaderboardPage: React.FC = () => {
  const { subjectId } = useParams<{subjectId: string }>();
  const [period, setPeriod] = useState<Period>('WEEK');
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [subjectName, setSubjectName] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useWalkthrough(WALKTHROUGHS.leaderboard);

  const load = useCallback(async () => {
    if (!subjectId) return;
    setLoading(true);
    setFailed(false);

    const [{ data: subject }, { data: board, error: bErr }] = await Promise.all([
      supabase.from('Aura_Subjects').select('name').eq('id', subjectId).maybeSingle(),
      supabase
        .from('Subject_Leaderboard')
        .select('rows')
        .eq('subject_id', subjectId)
        .eq('period', period)
        .maybeSingle(),
    ]);

    if (subject?.name) setSubjectName(subject.name);

    if (bErr) {
      setFailed(true);
      setLoading(false);
      return;
    }

    const arr: LeaderboardRow[] = Array.isArray(board?.rows) ? board!.rows : [];
    const sorted = arr.slice().sort((a, b) => b.total_seconds - a.total_seconds);
    setRows(sorted);
    setLoading(false);
  }, [subjectId, period]);

  useEffect(() => { load(); }, [load]);

  const slow = useSlowLoad(loading);

  const ranked: Ranked[] = useMemo(() => rows.map((r, idx) => ({
    student_id: r.student_id,
    name: fullName(r.first_name, r.last_name),
    initials: initialsOf(r.first_name, r.last_name),
    hours: r.total_seconds / 3600,
    active_days: r.active_days,
    rank: idx + 1,
  })), [rows]);

  const top3 = ranked.slice(0, 3);

  if (failed || (loading && slow)) {
    return <SlowLoadFallback onRetry={load} />;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8">
      <div className="flex flex-col gap-6 mb-8 md:mb-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          data-tour="leaderboard-header"
          className="flex flex-col md:flex-row md:items-center justify-between gap-6"
        >
          <div className="flex items-center gap-4 md:gap-6">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl md:rounded-3xl bg-gradient-to-br from-amber-400 to-amber-500 shadow-lg shadow-amber-100 flex items-center justify-center transform -rotate-3">
              <Trophy size={32} strokeWidth={2.5} className="text-white md:w-10 md:h-10" />
            </div>
            <div>
              <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">Leaderboard</h1>
              <p className="text-slate-500 text-base md:text-lg">
                {subjectName ? `Top performers in ${subjectName}` : 'Top performers in this subject'}
              </p>
            </div>
          </div>

          <div className="hidden md:flex bg-slate-100 p-1.5 rounded-2xl">
            {(['WEEK', 'MONTH', 'ALL'] as Period[]).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-5 py-2.5 rounded-xl text-base font-bold transition-all ${
                  period === p ? 'bg-white text-amber-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {p === 'WEEK' ? 'Weekly' : p === 'MONTH' ? 'Monthly' : 'All Time'}
              </button>
            ))}
          </div>
        </motion.div>
      </div>

      {loading ? (
        <div className="pb-20">
          <SkeletonLeaderboard rows={6} />
        </div>
      ) : ranked.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <Trophy size={48} className="mx-auto mb-3 opacity-50" />
          <p className="font-medium">No leaderboard data yet for this period.</p>
        </div>
      ) : (
        <>
          {top3.length > 0 && (
            <div data-tour="leaderboard-podium" className="bg-white rounded-2xl md:rounded-3xl shadow-sm border border-slate-100 p-5 md:p-8 mb-6 md:mb-8">
              <div data-tour="leaderboard-period" className="md:hidden flex bg-slate-100 p-1 rounded-xl mb-8 w-fit ml-auto">
                {(['WEEK', 'MONTH', 'ALL'] as Period[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPeriod(p)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-bold transition-all ${
                      period === p ? 'bg-white text-amber-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {p === 'WEEK' ? 'W' : p === 'MONTH' ? 'M' : 'A'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-3 md:gap-5 items-end">
                {[top3[1], top3[0], top3[2]].filter(Boolean).map((c, i) => {
                  const podiumRank = c.rank as 1 | 2 | 3;
                  const style = RANK_STYLES[podiumRank];
                  const podiumH = podiumRank === 1 ? 'h-32 md:h-40' : podiumRank === 2 ? 'h-24 md:h-32' : 'h-20 md:h-24';
                  const palette = PALETTES[c.rank % PALETTES.length];
                  return (
                    <motion.div
                      key={c.student_id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.05 * i }}
                      className="flex flex-col items-center"
                    >
                      <div className={`relative mb-3 ${podiumRank === 1 ? 'scale-110' : ''}`}>
                        <div className={`w-16 h-16 md:w-20 md:h-20 rounded-full bg-gradient-to-br ${palette} text-white font-extrabold text-xl md:text-2xl flex items-center justify-center ring-4 ${style.ring} shadow-md`}>
                          {c.initials}
                        </div>
                        <span className={`absolute -top-1 -right-1 w-7 h-7 md:w-8 md:h-8 rounded-full ${style.bg} text-white flex items-center justify-center shadow-md ring-2 ring-white`}>
                          {style.icon}
                        </span>
                      </div>
                      <p className="text-sm md:text-base font-extrabold text-slate-900 text-center line-clamp-1">{c.name}</p>
                      <p className={`text-xs md:text-sm font-bold ${style.text} mb-2`}>{c.hours.toFixed(1)} hrs</p>
                      <div className={`w-full ${podiumH} ${style.bg} rounded-t-2xl flex items-start justify-center pt-3 text-white font-black text-xl md:text-2xl shadow-inner`}>
                        #{podiumRank}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl md:rounded-3xl overflow-hidden shadow-sm">
            <div className="px-4 md:px-6 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <p className="text-xs md:text-sm font-extrabold uppercase tracking-wider text-slate-500">Subject Ranking</p>
              <p className="text-xs md:text-sm font-bold text-slate-400">{ranked.length} students</p>
            </div>
            <ul>
              {ranked.map((c) => {
                const palette = PALETTES[c.rank % PALETTES.length];
                return (
                  <motion.li
                    key={c.student_id}
                    data-tour={c.rank === 1 ? 'leaderboard-row' : undefined}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.02 * c.rank }}
                    className="flex items-center gap-3 md:gap-4 px-4 md:px-6 py-3 border-b border-slate-100 last:border-b-0 hover:bg-slate-50 transition-colors"
                  >
                    <span
                      className={`w-8 h-8 md:w-9 md:h-9 shrink-0 rounded-full flex items-center justify-center font-extrabold text-sm md:text-base ${
                        c.rank <= 3
                          ? `${RANK_STYLES[c.rank as 1 | 2 | 3].bg} text-white shadow`
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {c.rank}
                    </span>
                    <div className={`w-10 h-10 md:w-11 md:h-11 rounded-full bg-gradient-to-br ${palette} text-white font-extrabold text-sm flex items-center justify-center shrink-0 shadow-sm`}>
                      {c.initials}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-extrabold text-slate-900 text-sm md:text-base truncate">{c.name}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Flame size={11} className="text-amber-500" /> {c.active_days} active day{c.active_days === 1 ? '' : 's'}
                        </span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-base md:text-lg font-extrabold text-slate-900">{c.hours.toFixed(1)}</p>
                      <p className="text-[10px] md:text-xs font-bold uppercase tracking-wider text-slate-400">hours</p>
                    </div>
                  </motion.li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </div>
  );
};
