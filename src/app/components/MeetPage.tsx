import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Video,
  Calendar,
  Clock,
  ExternalLink,
  PlayCircle,
  AlarmClock,
  CalendarX,
  BookOpen,
} from 'lucide-react';
import { supabase, logSbError } from '../../utils/supabase/client';
import { Skeleton, SkeletonMeetGroup } from './Skeleton';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { WALKTHROUGHS } from '../data/walkthroughs';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import { MoreInfoPopover } from './MoreInfoPopover';

type SessionStatus = 'ONGOING' | 'UPCOMING';

interface Meeting {
  id: string;
  title: string;
  description: string;
  subjectId: string;
  subjectName: string;
  startAt: string;
  endAt: string;
  meetingUrl: string;
  status: SessionStatus;
}

interface ScheduleRow {
  id: string;
  title: string;
  description: string | null;
  start_date: string;
  start_time: string;
  duration_min: number;
  meeting_url: string | null;
  subject_id: string;
}

const fmtDate = (i: string) =>
  new Date(i).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const fmtTime = (i: string) =>
  new Date(i).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

const GROUP_STYLES: Record<SessionStatus, {
  title: string;
  gradient: string;
  text: string;
  headerIcon: React.ReactNode;
}> = {
  ONGOING: {
    title: 'Ongoing',
    gradient: 'from-amber-500 to-amber-600',
    text: 'text-amber-600',
    headerIcon: <PlayCircle size={22} strokeWidth={2.5} />,
  },
  UPCOMING: {
    title: 'Upcoming',
    gradient: 'from-sky-500 to-sky-600',
    text: 'text-sky-600',
    headerIcon: <AlarmClock size={22} strokeWidth={2.5} />,
  },
};

export const MeetPage: React.FC = () => {
  useWalkthrough(WALKTHROUGHS.meet);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const loadMeetings = useCallback(async () => {
    setLoading(true);
    setFailed(false);

    const { data: sessionData, error: sessErr } = await supabase.auth.getSession();
    if (logSbError('MeetPage:getSession', sessErr)) { setFailed(true); setLoading(false); return; }
    const userId = sessionData.session?.user?.id;
    if (!userId) {
      setFailed(true);
      setLoading(false);
      return;
    }

    const { data: teacher, error: teacherErr } = await supabase
      .from('Aura_Teachers')
      .select('subjects')
      .eq('id', userId)
      .maybeSingle();

    if (teacherErr) {
      setFailed(true);
      setLoading(false);
      return;
    }

    const subjectIds: string[] = Array.isArray(teacher?.subjects) ? teacher.subjects : [];
    if (subjectIds.length === 0) {
      setMeetings([]);
      setLoading(false);
      return;
    }

    const [{ data: subjectRows, error: subjErr }, { data: scheduleRows, error: schedErr }] = await Promise.all([
      supabase.from('Aura_Subjects').select('id, name').in('id', subjectIds),
      supabase.from('Class_Schedule').select('id, title, description, start_date, start_time, duration_min, meeting_url, subject_id').in('subject_id', subjectIds),
    ]);

    if (subjErr || schedErr) {
      setFailed(true);
      setLoading(false);
      return;
    }

    const subjectNameById = new Map<string, string>();
    (subjectRows || []).forEach(s => subjectNameById.set(s.id, s.name));

    const now = Date.now();
    const parsed: Meeting[] = ((scheduleRows as ScheduleRow[]) || [])
      .map(r => {
        const startAt = new Date(`${r.start_date}T${r.start_time}`);
        const endAt = new Date(startAt.getTime() + r.duration_min * 60000);
        const t = now;
        const s = startAt.getTime();
        const e = endAt.getTime();
        let status: SessionStatus | null = null;
        if (t >= s && t <= e) status = 'ONGOING';
        else if (t < s) status = 'UPCOMING';
        if (!status) return null;
        return {
          id: r.id,
          title: r.title,
          description: r.description ?? '',
          subjectId: r.subject_id,
          subjectName: subjectNameById.get(r.subject_id) ?? 'Subject',
          startAt: startAt.toISOString(),
          endAt: endAt.toISOString(),
          meetingUrl: r.meeting_url ?? '',
          status,
        } as Meeting;
      })
      .filter((m): m is Meeting => m !== null)
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

    setMeetings(parsed);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadMeetings();
  }, [loadMeetings]);

  const slow = useSlowLoad(loading);

  const grouped = useMemo(() => ({
    ONGOING: meetings.filter(m => m.status === 'ONGOING'),
    UPCOMING: meetings.filter(m => m.status === 'UPCOMING'),
  }), [meetings]);

  if (failed || (loading && slow)) {
    return <SlowLoadFallback onRetry={loadMeetings} />;
  }

  const ongoingCount = grouped.ONGOING.length;
  const upcomingCount = grouped.UPCOMING.length;

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8" data-tour="meet-list">
      <div className="flex flex-col gap-6 mb-8 md:mb-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col md:flex-row md:items-center justify-between gap-6"
        >
          <div className="flex items-center gap-4 md:gap-6">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl md:rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 shadow-lg shadow-indigo-200 flex items-center justify-center transform -rotate-3">
              <Video size={32} className="text-white" strokeWidth={2.5} />
            </div>
            <div>
              <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">Meetings</h1>
              <p className="text-slate-500 text-base md:text-lg">Ongoing and upcoming live sessions</p>
            </div>
          </div>

          <div className="w-full md:w-auto">
            <div className="bg-white px-6 py-4 rounded-2xl shadow-sm border border-slate-100 flex justify-around md:justify-start gap-8 md:gap-8">
              <div className="text-center">
                {loading ? (
                  <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" />
                ) : (
                  <p className="text-2xl font-bold text-slate-800">{ongoingCount}</p>
                )}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Ongoing</p>
              </div>
              <div className="w-px bg-slate-100"></div>
              <div className="text-center">
                {loading ? (
                  <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" />
                ) : (
                  <p className="text-2xl font-bold text-slate-800">{upcomingCount}</p>
                )}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Upcoming</p>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {loading ? (
        <div className="space-y-6 pb-20 md:pb-0">
          <SkeletonMeetGroup items={2} />
          <SkeletonMeetGroup items={2} />
        </div>
      ) : meetings.length === 0 ? (
        <div className="bg-white rounded-[2rem] border border-slate-100 p-10 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
            <CalendarX size={26} strokeWidth={2.5} />
          </div>
          <h3 className="text-lg font-bold text-slate-800">No meetings to join</h3>
          <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
            You don't have any ongoing or upcoming live sessions right now. Schedule one from a subject.
          </p>
        </div>
      ) : (
        <div className="space-y-6 pb-20 md:pb-0">
          {(['ONGOING', 'UPCOMING'] as const).map(group => {
            const items = grouped[group];
            if (items.length === 0) return null;
            const style = GROUP_STYLES[group];
            return (
              <motion.div
                key={group}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative bg-white rounded-[2rem] p-6 md:p-8 shadow-sm border border-slate-100 overflow-hidden"
              >
                <div className={`absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${style.gradient} opacity-5 rounded-bl-[4rem]`}></div>

                <div className="flex items-center gap-4 mb-6 relative z-10">
                  <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${style.gradient} shadow-lg flex items-center justify-center text-white`}>
                    {style.headerIcon}
                  </div>
                  <div>
                    <p className={`text-xs font-bold uppercase tracking-wider ${style.text}`}>{group === 'ONGOING' ? 'Live now' : 'Coming up'}</p>
                    <h2 className="text-xl md:text-2xl font-bold text-slate-800">{style.title}</h2>
                  </div>
                  <span className="ml-auto px-3 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-bold">{items.length}</span>
                </div>

                <div className="space-y-3 relative z-10">
                  {items.map((m, idx) => (
                    <motion.div
                      key={m.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.04 }}
                      className="bg-slate-50 hover:bg-white hover:shadow-md border border-slate-100 rounded-2xl p-4 md:p-5 transition-all flex flex-col md:flex-row md:items-center gap-4"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                          <span className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${group === 'ONGOING' ? 'bg-amber-100 text-amber-700' : 'bg-sky-100 text-sky-700'}`}>
                            <BookOpen size={10} strokeWidth={3} /> {m.subjectName}
                          </span>
                          {group === 'ONGOING' && (
                            <span className="flex items-center gap-1.5 px-2 py-0.5 bg-rose-100 text-rose-600 rounded-full text-[10px] font-bold uppercase tracking-wide animate-pulse">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span> Live
                            </span>
                          )}
                        </div>
                        <h3 className="text-base md:text-lg font-bold text-slate-800 truncate">{m.title}</h3>
                        <div className="mt-2">
                          <div className="hidden md:flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500">
                            <span className="flex items-center gap-1.5"><Calendar size={13} strokeWidth={2.5} /> {fmtDate(m.startAt)}</span>
                            <span className="flex items-center gap-1.5"><Clock size={13} strokeWidth={2.5} /> {fmtTime(m.startAt)} – {fmtTime(m.endAt)}</span>
                            <MoreInfoPopover title={m.title ?? 'Meeting'}>
                              {m.description && <p className="text-slate-600">{m.description}</p>}
                              <p className="flex items-center gap-1.5"><Calendar size={13} strokeWidth={2.5} /> {fmtDate(m.startAt)}</p>
                              <p className="flex items-center gap-1.5"><Clock size={13} strokeWidth={2.5} /> {fmtTime(m.startAt)} – {fmtTime(m.endAt)}</p>
                            </MoreInfoPopover>
                          </div>
                          <div className="md:hidden">
                            <MoreInfoPopover title={m.title ?? 'Meeting'}>
                              {m.description && <p className="text-slate-600">{m.description}</p>}
                              <p className="flex items-center gap-1.5"><Calendar size={13} strokeWidth={2.5} /> {fmtDate(m.startAt)}</p>
                              <p className="flex items-center gap-1.5"><Clock size={13} strokeWidth={2.5} /> {fmtTime(m.startAt)} – {fmtTime(m.endAt)}</p>
                            </MoreInfoPopover>
                          </div>
                        </div>
                      </div>

                      {m.meetingUrl ? (
                        <a
                          href={m.meetingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className={`w-full md:w-auto px-5 py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg text-white ${group === 'ONGOING' ? 'bg-gradient-to-r from-amber-500 to-amber-600 shadow-amber-100 hover:-translate-y-0.5' : 'bg-gradient-to-r from-indigo-600 to-violet-600 shadow-indigo-200 hover:-translate-y-0.5'}`}
                        >
                          Join <ExternalLink size={16} strokeWidth={2.5} />
                        </a>
                      ) : (
                        <span className="w-full md:w-auto px-5 py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 bg-slate-100 text-slate-400 cursor-not-allowed">
                          No link
                        </span>
                      )}
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};
