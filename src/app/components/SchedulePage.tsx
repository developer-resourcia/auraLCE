import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import {
  Video,
  PlayCircle,
  Clock,
  Lock,
  Trophy,
  CheckCircle2,
  Calendar,
  Link as LinkIcon,
  CircleDot,
  AlarmClock,
  Plus,
  X,
  Type,
  CalendarClock,
  CalendarX,
  Repeat,
  Check,
  Loader2,
  AlertCircle,
  Pencil,
  Trash2,
  Users,
  ChevronDown,
} from 'lucide-react';
import { supabase } from '../../utils/supabase/client';
import { FUNCTIONS_URL, SUPABASE_ANON_KEY } from '../../utils/supabase/info';
import { Skeleton, SkeletonListGroup } from './Skeleton';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { WALKTHROUGHS } from '../data/walkthroughs';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import { RowActionMenu } from './RowActionMenu';
import { MoreInfoPopover } from './MoreInfoPopover';

type SessionStatus = 'PENDING' | 'ONGOING' | 'ELAPSED';

interface ScheduledClass {
  id: string;
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  meetingUrl: string;
}

interface ClassScheduleRow {
  id: string;
  title: string;
  description: string | null;
  start_date: string;
  start_time: string;
  duration_min: number;
  meeting_url: string | null;
}

const rowToSession = (r: ClassScheduleRow): ScheduledClass => {
  const startAt = new Date(`${r.start_date}T${r.start_time}`);
  const endAt = new Date(startAt.getTime() + r.duration_min * 60000);
  return {
    id: r.id,
    title: r.title,
    description: r.description ?? '',
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
    meetingUrl: r.meeting_url ?? '',
  };
};

const deriveStatus = (startAt: string, endAt: string): SessionStatus => {
  const t = Date.now();
  const s = new Date(startAt).getTime();
  const e = new Date(endAt).getTime();
  return t < s ? 'PENDING' : t > e ? 'ELAPSED' : 'ONGOING';
};

const GROUP_STYLES: Record<SessionStatus, {
  title: string;
  gradient: string;
  text: string;
  bg: string;
  headerIcon: React.ReactNode;
}> = {
  ONGOING: {
    title: 'Ongoing',
    gradient: 'from-amber-500 to-amber-600',
    text: 'text-amber-600',
    bg: 'bg-amber-50',
    headerIcon: <PlayCircle size={22} strokeWidth={2.5} />,
  },
  PENDING: {
    title: 'Pending',
    gradient: 'from-slate-400 to-slate-500',
    text: 'text-slate-500',
    bg: 'bg-slate-100',
    headerIcon: <Lock size={20} strokeWidth={2.5} />,
  },
  ELAPSED: {
    title: 'Elapsed',
    gradient: 'from-emerald-600 to-emerald-500',
    text: 'text-emerald-600',
    bg: 'bg-emerald-50',
    headerIcon: <Trophy size={22} strokeWidth={2.5} />,
  },
};

const fmtDate = (i: string) =>
  new Date(i).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const fmtTime = (i: string) =>
  new Date(i).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

interface SubjectStudent {
  id: string;
  first_name: string | null;
  last_name: string | null;
}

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

const todayISO = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const SchedulePage: React.FC = () => {
  const { subjectId } = useParams<{subjectId: string }>();
  const [subjectName, setSubjectName] = useState('');
  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState<ScheduledClass[]>([]);
  const [failed, setFailed] = useState(false);

  useWalkthrough(WALKTHROUGHS.schedule);

  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState({
    title: '',
    description: '',
    startDate: todayISO(),
    endDate: '',
    startTime: '09:00',
    duration: '60',
    meetingUrl: '',
    repeat: false,
    customInterval: 1,
    customUnit: 'WEEK' as 'DAY' | 'WEEK' | 'MONTH',
    customDays: [] as number[], // 0=Sun..6=Sat
    repeatUntil: '',
    participants: [] as string[],
  });
  const [subjectStudents, setSubjectStudents] = useState<SubjectStudent[]>([]);
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ScheduledClass | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openForm = () => {
    setEditId(null);
    setDraft({
      title: '',
      description: '',
      startDate: todayISO(),
      endDate: '',
      startTime: '09:00',
      duration: '60',
      meetingUrl: '',
      repeat: false,
      customInterval: 1,
      customUnit: 'WEEK',
      customDays: [],
      repeatUntil: '',
      participants: [],
    });
    setFormError(null);
    setParticipantsOpen(false);
    setFormOpen(true);
  };

  const openEdit = async (s: ScheduledClass) => {
    const { data: row } = await supabase
      .from('Class_Schedule')
      .select('title, description, start_date, end_date, start_time, duration_min, meeting_url, repeat, repeat_interval, repeat_unit, repeat_days, repeat_until, participants')
      .eq('id', s.id)
      .maybeSingle();
    if (!row) return;
    setEditId(s.id);
    setDraft({
      title: row.title ?? '',
      description: row.description ?? '',
      startDate: row.start_date ?? todayISO(),
      endDate: row.end_date ?? '',
      startTime: (row.start_time ?? '09:00:00').slice(0, 5),
      duration: String(row.duration_min ?? 60),
      meetingUrl: row.meeting_url ?? '',
      repeat: !!row.repeat,
      customInterval: row.repeat_interval ?? 1,
      customUnit: (row.repeat_unit as 'DAY' | 'WEEK' | 'MONTH') ?? 'WEEK',
      customDays: (row.repeat_days ?? []) as number[],
      repeatUntil: row.repeat_until ?? '',
      participants: parseJsonbStringArray((row as any).participants),
    });
    setFormError(null);
    setParticipantsOpen(false);
    setFormOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error: delErr } = await supabase
      .from('Class_Schedule')
      .delete()
      .eq('id', deleteTarget.id);
    setDeleting(false);
    if (!delErr) {
      setSessions(prev => prev.filter(p => p.id !== deleteTarget.id));
      setDeleteTarget(null);
    }
  };

  useEffect(() => {
    if (!formOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFormOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [formOpen]);

  const showWeekdayPicker = draft.repeat && draft.customUnit === 'WEEK';

  const repeatSummary = useMemo(() => {
    if (!draft.repeat) return "Doesn't repeat";
    const names = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    const pickedDays = [...draft.customDays].sort((a,b)=>a-b).map(d => names[d]).join(', ');
    const onClause = showWeekdayPicker && draft.customDays.length > 0 ? ` on ${pickedDays}` : '';
    const unit = draft.customUnit === 'DAY' ? 'day' : draft.customUnit === 'WEEK' ? 'week' : 'month';
    const base = `Repeats every ${draft.customInterval} ${unit}${draft.customInterval === 1 ? '' : 's'}`;
    return `${base}${onClause}`;
  }, [draft, showWeekdayPicker]);

  const handleCreate = async () => {
    const title = draft.title.trim();
    if (!title) return setFormError('Give the class a title.');
    if (!draft.startDate) return setFormError('Pick a start date.');
    if (!draft.startTime) return setFormError('Pick a start time.');
    if (draft.endDate && draft.endDate < draft.startDate) return setFormError('End date must be after start date.');
    if (!subjectId) return setFormError('Subject not loaded yet. Please reload the page.');
    if (draft.participants.length === 0) return setFormError('Pick at least one participant.');

    setCreating(true);
    try {
      const payload = {
        title,
        description: draft.description.trim() || null,
        start_date: draft.startDate,
        end_date: draft.endDate || null,
        start_time: draft.startTime,
        duration_min: parseInt(draft.duration, 10),
        meeting_url: draft.meetingUrl.trim() || null,
        repeat: draft.repeat,
        repeat_interval: draft.repeat ? draft.customInterval : 1,
        repeat_unit: draft.repeat ? draft.customUnit : 'WEEK',
        repeat_days: draft.repeat && draft.customUnit === 'WEEK' ? draft.customDays : [],
        repeat_until: draft.repeat && draft.repeatUntil ? draft.repeatUntil : null,
        participants: draft.participants,
      };
      const cols = 'id, title, description, start_date, start_time, duration_min, meeting_url';

      if (editId) {
        const { data: row, error: updErr } = await supabase
          .from('Class_Schedule')
          .update(payload)
          .eq('id', editId)
          .select(cols)
          .single();
        if (updErr || !row) throw updErr ?? new Error('update-failed');
        const updated = rowToSession(row as ClassScheduleRow);
        setSessions(prev => prev.map(p => (p.id === editId ? updated : p)));
      } else {
        const { data: userData, error: userErr } = await supabase.auth.getUser();
        if (userErr) throw userErr;
        const createdBy = userData?.user?.id;
        if (!createdBy) throw new Error('not-authenticated');
        const { data: row, error: insertErr } = await supabase
          .from('Class_Schedule')
          .insert({ ...payload, subject_id: subjectId, created_by: createdBy })
          .select(cols)
          .single();
        if (insertErr || !row) throw insertErr ?? new Error('insert-failed');
        setSessions(prev => [...prev, rowToSession(row as ClassScheduleRow)]);
      }
      setCreating(false);
      setFormOpen(false);
      setEditId(null);
    } catch {
      setCreating(false);
      setFormError(editId ? "We couldn't save your changes. Please try again." : "We couldn't schedule the class. Please try again.");
    }
  };

  const toggleRepeatDay = (d: number) => {
    setDraft(s => ({
      ...s,
      customDays: s.customDays.includes(d) ? s.customDays.filter(x => x !== d) : [...s.customDays, d],
    }));
  };

  const loadSchedule = useCallback(async () => {
    if (!subjectId) return;
    setLoading(true);
    setFailed(false);
    // Best-effort: roll any elapsed recurring sessions forward before reading.
    try {
      await fetch(`${FUNCTIONS_URL}/schedule-rollover`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      });
    } catch {}
    const [{ data: subj }, { data: rows, error: rowsErr }] = await Promise.all([
      supabase.from('Aura_Subjects').select('name').eq('id', subjectId).maybeSingle(),
      supabase
        .from('Class_Schedule')
        .select('id, title, description, start_date, start_time, duration_min, meeting_url')
        .eq('subject_id', subjectId)
        .order('start_date', { ascending: true })
        .order('start_time', { ascending: true }),
    ]);
    setSubjectName(subj?.name ?? '');
    if (rowsErr) {
      setFailed(true);
      setSessions([]);
    } else {
      setSessions((rows ?? []).map(r => rowToSession(r as ClassScheduleRow)));
    }
    setLoading(false);
  }, [subjectId]);

  useEffect(() => { loadSchedule(); }, [loadSchedule]);

  useEffect(() => {
    if (!subjectId) return;
    let cancelled = false;
    (async () => {
      const { data: subj } = await supabase
        .from('Aura_Subjects')
        .select('student_access')
        .eq('id', subjectId)
        .maybeSingle();
      const ids = parseJsonbStringArray(subj?.student_access);
      if (ids.length === 0) { if (!cancelled) setSubjectStudents([]); return; }
      const { data: rows } = await supabase
        .from('Students')
        .select('id, first_name, last_name')
        .in('id', ids);
      if (cancelled) return;
      const sorted = (rows ?? []).slice().sort((a, b) => {
        const an = `${a.first_name ?? ''} ${a.last_name ?? ''}`.toLowerCase();
        const bn = `${b.first_name ?? ''} ${b.last_name ?? ''}`.toLowerCase();
        return an.localeCompare(bn);
      }) as SubjectStudent[];
      setSubjectStudents(sorted);
    })();
    return () => { cancelled = true; };
  }, [subjectId]);

  const slow = useSlowLoad(loading);

  const enriched = useMemo(
    () => sessions.map(s => ({ ...s, status: deriveStatus(s.startAt, s.endAt) })),
    [sessions],
  );

  const stats = useMemo(() => {
    const ongoing = enriched.filter(s => s.status === 'ONGOING').length;
    const pending = enriched.filter(s => s.status === 'PENDING').length;
    const elapsed = enriched.filter(s => s.status === 'ELAPSED').length;
    return { ongoing, pending, elapsed };
  }, [enriched]);

  if (failed || (loading && slow)) {
    return <SlowLoadFallback onRetry={loadSchedule} />;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8">
      {/* Header */}
      <div className="flex flex-col gap-6 mb-8 md:mb-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          data-tour="schedule-header"
          className="flex flex-col md:flex-row md:items-center justify-between gap-6"
        >
          <div className="flex items-center gap-4 md:gap-6">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl md:rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 shadow-lg shadow-indigo-100 flex items-center justify-center transform -rotate-3">
              <Video size={32} strokeWidth={2.5} className="text-white md:w-10 md:h-10" />
            </div>
            <div>
              <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">Schedule</h1>
              {loading
                ? <Skeleton className="h-5 w-48 mt-1" rounded="rounded-full" />
                : <p className="text-slate-500 text-base md:text-lg">Live sessions for {subjectName || 'this subject'}</p>}
            </div>
          </div>

          <div className="w-full md:w-auto" data-tour="schedule-stats">
            <div className="bg-white px-6 py-4 rounded-2xl shadow-sm border border-slate-100 flex justify-around md:justify-start gap-8 md:gap-8">
              <div className="text-center">
                {loading
                  ? <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" />
                  : <p className="text-2xl font-bold text-slate-800">{stats.ongoing}</p>}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Live</p>
              </div>
              <div className="w-px bg-slate-100"></div>
              <div className="text-center">
                {loading
                  ? <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" />
                  : <p className="text-2xl font-bold text-slate-800">{stats.pending}</p>}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Upcoming</p>
              </div>
              <div className="w-px bg-slate-100"></div>
              <div className="text-center">
                {loading
                  ? <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" />
                  : <p className="text-2xl font-bold text-slate-800">{stats.elapsed}</p>}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Past</p>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {loading && (
        <div className="flex flex-col gap-8 pb-20">
          {[3, 2, 2].map((c, i) => <SkeletonListGroup key={i} rows={c} />)}
        </div>
      )}

      {!loading && sessions.length === 0 && (
        <div className="text-center py-24 rounded-[2rem] border-2 border-dashed border-slate-200 bg-gradient-to-b from-white to-slate-50">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center mx-auto mb-4 shadow-xl shadow-indigo-200">
            <Video size={32} strokeWidth={2} />
          </div>
          <p className="font-extrabold text-slate-800 text-lg">No classes scheduled yet</p>
          <p className="text-sm text-slate-500 mt-1.5 mb-5 max-w-xs mx-auto">
            Schedule your first live class for this subject using the + button below.
          </p>
        </div>
      )}

      {!loading && sessions.length > 0 && (
        <div className="flex flex-col gap-8 pb-20 md:pb-0">
          {(() => { let firstGroupRendered = false; return (['ONGOING', 'PENDING', 'ELAPSED'] as SessionStatus[]).map((groupStatus, gIdx) => {
            const groupItems = enriched.filter(s => s.status === groupStatus);
            if (groupItems.length === 0) return null;
            const isFirstGroup = !firstGroupRendered;
            firstGroupRendered = true;

            const groupStyle = GROUP_STYLES[groupStatus];
            const isGroupLocked = groupStatus === 'PENDING';

            return (
              <motion.div
                key={groupStatus}
                data-tour={isFirstGroup ? 'schedule-group' : undefined}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: gIdx * 0.1 }}
                className={`group relative bg-white rounded-[2rem] shadow-sm border overflow-hidden transition-shadow duration-300 ${
                  isGroupLocked ? 'border-slate-200 opacity-90' : 'border-slate-100 hover:shadow-md'
                }`}
              >
                {groupStatus === 'ELAPSED' && <Trophy size={100} className="absolute -bottom-4 -right-4 text-emerald-500/10 rotate-12" />}
                {groupStatus === 'ONGOING' && <PlayCircle size={100} className="absolute -bottom-4 -right-4 text-amber-500/10 rotate-12" />}
                {groupStatus === 'PENDING' && <Lock size={100} className="absolute -bottom-4 -right-4 text-slate-400/10 rotate-12" />}
                <div className={`absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${groupStyle.gradient} opacity-5 rounded-bl-[4rem]`}></div>

                <div className="px-6 md:px-8 py-6 border-b border-slate-50 bg-slate-50/30 flex items-start gap-5 md:gap-6 relative z-10">
                  <div className={`w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-gradient-to-br ${groupStyle.gradient} shadow-lg flex items-center justify-center text-white flex-shrink-0 mt-1`}>
                    {groupStyle.headerIcon}
                  </div>
                  <div className="flex-1">
                    <p className={`text-[10px] md:text-xs font-bold uppercase tracking-wider mb-1 ${groupStyle.text}`}>STATUS</p>
                    <h3 className="text-lg md:text-xl font-bold mb-1 leading-snug text-slate-800">{groupStyle.title}</h3>
                    <p className="text-xs md:text-sm text-slate-500 font-medium">
                      {groupItems.length} Class{groupItems.length === 1 ? '' : 'es'}
                    </p>
                  </div>
                  {groupStatus === 'ONGOING' && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 25 }}
                      className="flex-shrink-0"
                    >
                      <div className="w-10 h-10 md:w-12 md:h-12 rounded-xl bg-amber-500 shadow-lg shadow-amber-200 flex items-center justify-center">
                        <PlayCircle size={20} className="text-white" strokeWidth={2.5} />
                      </div>
                    </motion.div>
                  )}
                  {groupStatus === 'ELAPSED' && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 25 }}
                      className="flex-shrink-0"
                    >
                      <div className="w-10 h-10 md:w-12 md:h-12 rounded-xl bg-emerald-500 shadow-lg shadow-emerald-200 flex items-center justify-center">
                        <CheckCircle2 size={20} className="text-white" strokeWidth={2.5} />
                      </div>
                    </motion.div>
                  )}
                </div>

                <div className="px-4 md:px-6 py-4 space-y-2 relative z-10">
                  {groupItems.map((s, idx) => {
                    const isLocked = s.status === 'PENDING';
                    const tf = s.status === 'ONGOING'
                      ? { bg: 'bg-amber-50', text: 'text-amber-700', ring: 'ring-amber-200', label: 'Live now', Icon: PlayCircle }
                      : s.status === 'PENDING'
                        ? { bg: 'bg-slate-100', text: 'text-slate-600', ring: 'ring-slate-200', label: 'Upcoming', Icon: AlarmClock }
                        : { bg: 'bg-emerald-50', text: 'text-emerald-700', ring: 'ring-emerald-200', label: 'Ended', Icon: CircleDot };
                    const PillIcon = tf.Icon;
                    const durationMin = Math.round((new Date(s.endAt).getTime() - new Date(s.startAt).getTime()) / 60000);

                    return (
                      <motion.div
                        key={s.id}
                        data-tour={idx === 0 ? 'schedule-item' : undefined}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.1 + idx * 0.05 }}
                        className={`group/item flex items-start gap-4 p-3 md:p-4 rounded-xl border transition-all backdrop-blur-sm hover:bg-slate-50 border-transparent hover:border-slate-100 bg-white/50 ${
                          isLocked ? 'opacity-80' : ''
                        }`}
                      >
                        <div className={`w-8 h-8 md:w-9 md:h-9 rounded-lg ${groupStyle.bg} ${groupStyle.text} flex items-center justify-center flex-shrink-0 mt-0.5 transition-transform`}>
                          {isLocked ? <Lock size={16} strokeWidth={2.5} /> : <Video size={16} strokeWidth={2.5} />}
                        </div>

                        <div className="flex-1 min-w-0">
                          <h4 className={`text-sm md:text-lg font-bold leading-snug whitespace-normal break-words ${
                            isLocked ? 'text-slate-500' : 'text-slate-700'
                          }`}>
                            {s.title}
                          </h4>
                          {s.description && (
                            <p className="hidden md:block text-xs text-slate-500 mt-0.5 line-clamp-1">{s.description}</p>
                          )}
                          <div className="md:hidden mt-0.5">
                            <MoreInfoPopover title={s.title}>
                              {s.description && (
                                <p className="text-xs text-slate-600 leading-snug">{s.description}</p>
                              )}
                              <p className="flex items-center gap-1.5">
                                <Calendar size={12} /> {fmtDate(s.startAt)} · {fmtTime(s.startAt)}
                              </p>
                              <p className="flex items-center gap-1.5">
                                <Clock size={12} /> {durationMin} min
                              </p>
                            </MoreInfoPopover>
                          </div>
                          <div className="mt-1.5 hidden md:block">
                            <div className="flex items-center flex-wrap gap-3 text-[10px] text-slate-400 font-medium">
                              <span className="flex items-center gap-1">
                                <Calendar size={10} />
                                {fmtDate(s.startAt)} · {fmtTime(s.startAt)}
                              </span>
                              <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                              <span className="flex items-center gap-1">
                                <Clock size={10} />
                                {durationMin} min
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 self-center flex-shrink-0">
                          <span className={`hidden sm:flex items-center gap-1.5 h-8 px-2.5 rounded-full ring-1 ${tf.bg} ${tf.text} ${tf.ring} text-[11px] font-bold`}>
                            <PillIcon size={12} strokeWidth={2.5} />
                            <span className="hidden sm:inline">{tf.label}</span>
                          </span>

                          {s.status === 'ONGOING' && (
                            <a
                              href={s.meetingUrl}
                              target="_blank"
                              rel="noreferrer"
                              data-tour={idx === 0 ? 'schedule-join' : undefined}
                              className="h-8 px-3 rounded-full inline-flex items-center gap-1.5 bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-[11px] font-extrabold shadow-sm shadow-indigo-200 hover:brightness-105 transition"
                            >
                              <Video size={12} strokeWidth={2.5} />
                              <span className="hidden sm:inline">Join</span>
                            </a>
                          )}
                          {s.status === 'PENDING' && (
                            <a
                              href={s.meetingUrl}
                              target="_blank"
                              rel="noreferrer"
                              data-tour={idx === 0 ? 'schedule-join' : undefined}
                              className="h-8 px-3 rounded-full inline-flex items-center gap-1.5 bg-slate-100 text-slate-600 text-[11px] font-bold ring-1 ring-slate-200 hover:bg-slate-200 transition"
                            >
                              <LinkIcon size={12} strokeWidth={2.5} />
                              <span className="hidden sm:inline">Link</span>
                            </a>
                          )}
                          <RowActionMenu
                            size="sm"
                            actions={[
                              { icon: <Pencil size={13} strokeWidth={2.5} />, label: 'Edit', onClick: () => openEdit(s) },
                              { icon: <Trash2 size={13} strokeWidth={2.5} />, label: 'Delete', tone: 'danger', onClick: () => setDeleteTarget(s) },
                            ]}
                          />
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </motion.div>
            );
          }); })()}
        </div>
      )}

      {/* Add Class FAB */}
      <motion.button
        type="button"
        data-tour="schedule-fab"
        onClick={openForm}
        aria-label="Schedule a new class"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 300, damping: 22 }}
        className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-2xl shadow-indigo-200 flex items-center justify-center hover:shadow-indigo-200 transition-shadow"
      >
        <Plus size={26} strokeWidth={3} />
      </motion.button>

      {/* New Live Class Modal */}
      <AnimatePresence>
        {formOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setFormOpen(false)}
              className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              className="fixed inset-x-0 bottom-0 md:inset-0 md:m-auto md:max-w-lg md:h-fit z-50 bg-white rounded-t-3xl md:rounded-3xl shadow-2xl border border-slate-100 overflow-hidden"
            >
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 bg-gradient-to-br from-indigo-50/70 to-white">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-md shadow-indigo-200">
                    <Video size={18} strokeWidth={2.5} />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-indigo-600">{subjectName || 'Subject'}</p>
                    <h2 className="text-lg font-extrabold text-slate-900">{editId ? 'Edit Live Class' : 'Add Live Class'}</h2>
                  </div>
                </div>
                <button
                  onClick={() => setFormOpen(false)}
                  className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 transition-colors"
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                    <Type size={12} /> Title
                  </label>
                  <input
                    autoFocus
                    value={draft.title}
                    onChange={e => { setDraft(d => ({ ...d, title: e.target.value })); setFormError(null); }}
                    placeholder="e.g. Fractions — Live Walkthrough"
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-600 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                    <Type size={12} /> Description <span className="normal-case font-medium text-slate-400">(optional)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={draft.description}
                    onChange={e => setDraft(d => ({ ...d, description: e.target.value }))}
                    placeholder="What will you cover in this class?"
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-600 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                      <CalendarClock size={12} /> Start Date
                    </label>
                    <input
                      type="date"
                      value={draft.startDate}
                      onChange={e => { setDraft(d => ({ ...d, startDate: e.target.value })); setFormError(null); }}
                      className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-600 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                      <CalendarX size={12} /> End Date <span className="normal-case font-medium text-slate-400">(opt.)</span>
                    </label>
                    <input
                      type="date"
                      value={draft.endDate}
                      onChange={e => { setDraft(d => ({ ...d, endDate: e.target.value })); setFormError(null); }}
                      className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-600 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                      <Clock size={12} /> Start Time
                    </label>
                    <input
                      type="time"
                      value={draft.startTime}
                      onChange={e => { setDraft(d => ({ ...d, startTime: e.target.value })); setFormError(null); }}
                      className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-600 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                      <AlarmClock size={12} /> Duration
                    </label>
                    <select
                      value={draft.duration}
                      onChange={e => setDraft(d => ({ ...d, duration: e.target.value }))}
                      className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-600 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                    >
                      <option value="15">15 min</option>
                      <option value="30">30 min</option>
                      <option value="45">45 min</option>
                      <option value="60">1 hour</option>
                      <option value="90">1.5 hours</option>
                      <option value="120">2 hours</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                    <LinkIcon size={12} /> Meeting URL <span className="normal-case font-medium text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="url"
                    value={draft.meetingUrl}
                    onChange={e => setDraft(d => ({ ...d, meetingUrl: e.target.value }))}
                    placeholder="https://meet.google.com/..."
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-600 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                    <Users size={12} /> Participants <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setParticipantsOpen(o => !o)}
                    className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 hover:border-slate-200 focus:border-indigo-600 outline-none text-sm text-left bg-slate-50/40 hover:bg-white transition-colors flex items-center justify-between gap-2"
                  >
                    <span className={draft.participants.length === 0 ? 'text-slate-400' : 'text-slate-800 font-medium'}>
                      {subjectStudents.length === 0
                        ? 'No students in this subject yet'
                        : draft.participants.length === 0
                          ? 'Select students…'
                          : draft.participants.length === subjectStudents.length
                            ? `All students (${subjectStudents.length})`
                            : `${draft.participants.length} of ${subjectStudents.length} selected`}
                    </span>
                    <ChevronDown size={16} className={`text-slate-400 transition-transform ${participantsOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {participantsOpen && subjectStudents.length > 0 && (
                    <div className="mt-2 rounded-xl border-2 border-slate-100 bg-white max-h-56 overflow-y-auto">
                      <label className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-slate-100 cursor-pointer hover:bg-slate-50">
                        <input
                          type="checkbox"
                          checked={draft.participants.length === subjectStudents.length}
                          onChange={e => {
                            setFormError(null);
                            setDraft(d => ({
                              ...d,
                              participants: e.target.checked ? subjectStudents.map(s => s.id) : [],
                            }));
                          }}
                          className="w-4 h-4 accent-indigo-600"
                        />
                        <span className="text-sm font-bold text-slate-800">All</span>
                      </label>
                      {subjectStudents.map(s => {
                        const checked = draft.participants.includes(s.id);
                        return (
                          <label key={s.id} className="flex items-center gap-2.5 px-3.5 py-2 cursor-pointer hover:bg-slate-50">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                setFormError(null);
                                setDraft(d => ({
                                  ...d,
                                  participants: checked
                                    ? d.participants.filter(id => id !== s.id)
                                    : [...d.participants, s.id],
                                }));
                              }}
                              className="w-4 h-4 accent-indigo-600"
                            />
                            <span className="text-sm text-slate-700">
                              {`${s.first_name ?? ''} ${s.last_name ?? ''}`.trim() || 'Unnamed student'}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setDraft(d => ({ ...d, repeat: !d.repeat }))}
                  className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl border-2 transition-all text-left ${
                    draft.repeat
                      ? 'border-indigo-500 bg-indigo-50/60'
                      : 'border-slate-100 bg-slate-50/40 hover:border-slate-200'
                  }`}
                >
                  <span className={`w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 transition-all ${
                    draft.repeat
                      ? 'bg-gradient-to-br from-indigo-600 to-violet-600 shadow-sm shadow-indigo-200'
                      : 'bg-white ring-2 ring-slate-300'
                  }`}>
                    {draft.repeat && <Check size={13} strokeWidth={3.5} className="text-white" />}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                      <Repeat size={13} strokeWidth={2.5} className="text-indigo-600" /> Repeat
                    </p>
                    <p className="text-[11px] text-slate-500 font-medium mt-0.5">{repeatSummary}</p>
                  </div>
                </button>

                {draft.repeat && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-3.5 rounded-xl bg-indigo-50/50 ring-1 ring-indigo-100 space-y-4"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-600">Every</span>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={draft.customInterval}
                        onChange={e => setDraft(d => ({ ...d, customInterval: Math.max(1, parseInt(e.target.value || '1', 10)) }))}
                        className="w-16 px-2 py-1.5 rounded-lg border-2 border-slate-100 focus:border-indigo-600 outline-none text-sm font-bold text-slate-800 bg-white text-center"
                      />
                      <select
                        value={draft.customUnit}
                        onChange={e => setDraft(d => ({ ...d, customUnit: e.target.value as any }))}
                        className="flex-1 px-2.5 py-1.5 rounded-lg border-2 border-slate-100 focus:border-indigo-600 outline-none text-sm font-bold text-slate-800 bg-white"
                      >
                        <option value="DAY">day{draft.customInterval === 1 ? '' : 's'}</option>
                        <option value="WEEK">week{draft.customInterval === 1 ? '' : 's'}</option>
                        <option value="MONTH">month{draft.customInterval === 1 ? '' : 's'}</option>
                      </select>
                    </div>

                    {showWeekdayPicker && (
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600 flex items-center gap-1.5 mb-1.5">
                          <Calendar size={12} /> Repeat on
                        </p>
                        <div className="flex gap-1.5">
                          {WEEKDAYS.map((d, i) => {
                            const active = draft.customDays.includes(i);
                            return (
                              <button
                                key={i}
                                type="button"
                                onClick={() => toggleRepeatDay(i)}
                                className={`w-9 h-9 rounded-full text-xs font-extrabold transition-all ${
                                  active
                                    ? 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-200'
                                    : 'bg-white text-slate-500 ring-1 ring-slate-200 hover:ring-indigo-600'
                                }`}
                              >
                                {d}
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1.5">
                          Start date anchors the series; classes recur on the selected days.
                        </p>
                      </div>
                    )}

                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600 flex items-center gap-1.5 mb-1.5">
                        <CalendarX size={12} /> Ends <span className="normal-case font-medium text-slate-400">(optional)</span>
                      </p>
                      <input
                        type="date"
                        value={draft.repeatUntil}
                        onChange={e => setDraft(d => ({ ...d, repeatUntil: e.target.value }))}
                        className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-indigo-600 outline-none text-sm text-slate-800 bg-white transition-colors"
                      />
                    </div>
                  </motion.div>
                )}

                {formError && (
                  <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 ring-1 ring-rose-100 text-rose-700 text-xs font-medium">
                    <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
                    {formError}
                  </div>
                )}
              </div>

              <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-end gap-2">
                <button
                  onClick={() => setFormOpen(false)}
                  className="h-10 px-4 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreate}
                  disabled={creating}
                  className="h-10 px-4 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white text-sm font-bold shadow-md shadow-indigo-200 inline-flex items-center gap-1.5 hover:shadow-lg transition-all disabled:opacity-60"
                >
                  {creating ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} strokeWidth={3} />}
                  {creating
                    ? (editId ? 'Saving…' : 'Scheduling…')
                    : (editId ? 'Save Changes' : 'Schedule Class')}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Delete Confirmation */}
      <AnimatePresence>
        {deleteTarget && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => !deleting && setDeleteTarget(null)}
              className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 350, damping: 28 }}
              className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm h-fit z-50 bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden p-6"
            >
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-4">
                <Trash2 size={22} strokeWidth={2.5} />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900">Delete Live Class?</h3>
              <p className="text-sm text-slate-500 mt-1.5">
                <span className="font-bold text-slate-700">"{deleteTarget.title}"</span> will be permanently removed. This cannot be undone.
              </p>
              <div className="flex gap-2 mt-6">
                <button
                  onClick={() => setDeleteTarget(null)}
                  disabled={deleting}
                  className="flex-1 h-10 rounded-xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="flex-1 h-10 rounded-xl text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                >
                  {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} strokeWidth={2.5} />}
                  {deleting ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
