import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { Trophy, Eye, Users, TrendingUp, Award, Medal } from 'lucide-react';
import { supabase } from '../../utils/supabase/client';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { WALKTHROUGHS } from '../data/walkthroughs';
import { AVATAR_PALETTES as PALETTES } from '../data/palette';

const ROSTER = [
  'Ama Boateng',
  'Kojo Mensah',
  'Akosua Owusu',
  'Yaw Asante',
  'Adwoa Sarpong',
  'Kwame Acheampong',
  'Efua Darko',
  'Kofi Annan',
  'Esi Nyarko',
  'Nana Adjei',
];

const initials = (name: string) =>
  name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase();

// Deterministic pseudo-random score so the same quiz always shows the same scores
const seededScore = (seed: string): number => {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return 45 + (h % 56); // 45–100
};

const scoreTone = (s: number) => {
  if (s >= 85) return { text: 'text-emerald-600', bg: 'bg-emerald-50', ring: 'ring-emerald-100' };
  if (s >= 70) return { text: 'text-indigo-600', bg: 'bg-indigo-50', ring: 'ring-indigo-100' };
  if (s >= 50) return { text: 'text-amber-600', bg: 'bg-amber-50', ring: 'ring-amber-100' };
  return { text: 'text-rose-600', bg: 'bg-rose-50', ring: 'ring-rose-100' };
};

export const QuizResultsPage: React.FC = () => {
  const { subjectId, quizId } = useParams<{subjectId: string; quizId: string }>();
  const navigate = useNavigate();

  useWalkthrough(WALKTHROUGHS.quizResults);

  const [quiz, setQuiz] = useState<{ id: string; title: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!quizId) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      const { data, error } = await supabase
        .from('Aura_Quizzes')
        .select('id, title')
        .eq('id', quizId)
        .maybeSingle();
      if (cancelled) return;
      if (error || !data) setNotFound(true);
      else setQuiz(data as { id: string; title: string });
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [quizId]);

  const results = useMemo(
    () =>
      ROSTER.map((name, i) => ({
        id: `s${i + 1}`,
        name,
        score: seededScore(`${quizId ?? ''}-${name}`),
      })).sort((a, b) => b.score - a.score),
    [quizId]
  );

  const avg = Math.round(results.reduce((a, b) => a + b.score, 0) / results.length);
  const top = results[0]?.score ?? 0;
  const pass = results.filter(r => r.score >= 50).length;

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading…</div>;
  }
  if (notFound || !quiz) {
    return <div className="p-8 text-center text-slate-500">Quiz not found</div>;
  }

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-6 md:py-8 pb-32">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="space-y-5"
      >
        {/* Header */}
        <div data-tour="results-header" className="relative bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
          <div className="absolute top-0 right-0 w-48 h-48 bg-gradient-to-br from-indigo-500/10 to-violet-500/5 rounded-bl-[5rem] pointer-events-none" />
          <div className="relative p-6 md:p-8 flex items-start gap-4">
            <div className="w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-indigo-200 flex-shrink-0">
              <Trophy size={24} strokeWidth={2.5} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-indigo-600 mb-1">
                Quiz Results
              </p>
              <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
                {quiz.title}
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                {results.length} students participated · sorted by score
              </p>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div data-tour="results-stats" className="grid grid-cols-3 gap-3">
          {[
            { icon: Users, label: 'Participants', value: results.length, tone: 'text-indigo-600 bg-indigo-50' },
            { icon: TrendingUp, label: 'Average', value: `${avg}%`, tone: 'text-violet-600 bg-violet-50' },
            { icon: Award, label: 'Top Score', value: `${top}%`, tone: 'text-emerald-600 bg-emerald-50' },
          ].map(s => (
            <div key={s.label} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${s.tone}`}>
                <s.icon size={18} strokeWidth={2.5} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{s.label}</p>
                <p className="text-lg font-extrabold text-slate-900">{s.value}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Leaderboard */}
        <div data-tour="results-list" className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="px-5 md:px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Leaderboard</p>
              <p className="text-xs text-slate-400 mt-0.5">{pass} of {results.length} students passed (≥50%)</p>
            </div>
          </div>
          <ul className="divide-y divide-slate-100">
            {results.map((r, idx) => {
              const tone = scoreTone(r.score);
              const palette = PALETTES[idx % PALETTES.length];
              const isPodium = idx < 3;
              const medalColor =
                idx === 0 ? 'text-amber-500' : idx === 1 ? 'text-slate-400' : 'text-amber-400';
              return (
                <motion.li
                  key={r.id}
                  data-tour={idx === 0 ? 'results-row' : undefined}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.03 }}
                  className="px-5 md:px-6 py-3.5 flex items-center gap-4 hover:bg-slate-50 transition-colors"
                >
                  <div className="w-7 flex items-center justify-center">
                    {isPodium ? (
                      <Medal size={20} className={medalColor} strokeWidth={2.5} />
                    ) : (
                      <span className="text-xs font-bold text-slate-400">{idx + 1}</span>
                    )}
                  </div>
                  <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${palette} text-white text-xs font-bold flex items-center justify-center flex-shrink-0 shadow-sm`}>
                    {initials(r.name)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-800 truncate">{r.name}</p>
                    <p className="text-[10px] text-slate-400 font-medium">Grade 3</p>
                  </div>
                  <div className={`px-3 py-1.5 rounded-xl text-sm font-extrabold ring-1 ${tone.bg} ${tone.text} ${tone.ring}`}>
                    {r.score}%
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/subjects/${subjectId}/quizzes/${quizId}/results/${r.id}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-violet-50 hover:text-violet-600 transition-all"
                  >
                    <Eye size={13} strokeWidth={2.5} />
                    Review
                  </button>
                </motion.li>
              );
            })}
          </ul>
        </div>
      </motion.div>
    </div>
  );
};
