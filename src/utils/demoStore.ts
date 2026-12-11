import { supabase } from './supabase/client';

export type DemoKind = 'Presenter' | 'Practice';

export type DemoRow = {
  id: string;
  user_id: string;
  kind: DemoKind;
  title: string;
  contents: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

const demoColumns = 'id, user_id, kind, title, contents, created_at, updated_at';

export type DemoTopicRow = {
  id: string;
  user_id: string;
  subject: string;
  grade: string;
  topic: string;
  display_order: number;
  created_at: string;
  updated_at: string;
};

const demoTopicColumns = 'id, user_id, subject, grade, topic, display_order, created_at, updated_at';

export type DemoContentsRow = {
  id: string;
  topic_id: string;
  user_id: string;
  presenter: Record<string, unknown>;
  practice: Record<string, unknown>;
  resource: unknown[] | Record<string, unknown>;
  scores?: DemoScoreEntry[] | Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type DemoTypeBreakdown = {
  correct: number;
  total: number;
  percentage: number;
};

export type DemoScoreEntry = {
  type: 'practice' | string;
  status?: 'started' | 'in_progress' | 'completed';
  score: number;
  total: number;
  percentage: number;
  scores?: {
    score: number;
    total: number;
    percentage: number;
  };
  timeTakenSeconds: number;
  timeTakenFormatted: string;
  breakdownByType: Record<string, DemoTypeBreakdown>;
  startedAt?: string;
  completedAt?: string;
  timestamp: string;
};

const demoContentsColumns =
  'id, topic_id, user_id, presenter, practice, resource, scores, created_at, updated_at';

export async function getDemoContentsByTopicId(
  topicId: string,
  userId: string,
): Promise<DemoContentsRow | null> {
  const { data, error } = await supabase
    .from('Aura_DemoContents')
    .select(demoContentsColumns)
    .eq('topic_id', topicId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message || 'Could not load topic contents.');
  return (data as DemoContentsRow | null) ?? null;
}

export async function saveDemoContents(input: {
  topicId: string;
  userId: string;
  presenter?: Record<string, unknown>;
  practice?: Record<string, unknown>;
  resource?: unknown[] | Record<string, unknown>;
}): Promise<DemoContentsRow> {
  const patch: Record<string, unknown> = {
    topic_id: input.topicId,
    user_id: input.userId,
  };
  if (input.presenter !== undefined) patch.presenter = input.presenter;
  if (input.practice !== undefined) patch.practice = input.practice;
  if (input.resource !== undefined) patch.resource = input.resource;

  const { data, error } = await supabase
    .from('Aura_DemoContents')
    .upsert(patch, { onConflict: 'topic_id' })
    .select(demoContentsColumns)
    .single();
  if (error || !data) {
    throw new Error(error?.message || 'Could not save topic contents.');
  }
  return data as DemoContentsRow;
}

let scoreWriteQueue: Promise<void> = Promise.resolve();

async function performRecordDemoPracticeScore(
  topicOrRowId: string,
  entry: DemoScoreEntry,
): Promise<void> {
  if (!topicOrRowId) return;
  try {
    // 1. Try SECURITY DEFINER RPC first (works for anon public preview even if RLS is enabled)
    const { data: rpcDone, error: rpcErr } = await supabase.rpc('aura_record_demo_score', {
      p_topic_id: topicOrRowId,
      p_entry: entry,
    });
    if (!rpcErr && rpcDone === true) {
      return;
    }

    const { data: byTopic, error: byTopicErr } = await supabase
      .from('Aura_DemoContents')
      .select('id, topic_id, scores')
      .eq('topic_id', topicOrRowId)
      .maybeSingle();

    if (byTopicErr) {
      console.error('[recordDemoPracticeScore:selectByTopic]', byTopicErr);
    }

    let target = byTopic;
    if (!target) {
      const { data: byId } = await supabase
        .from('Aura_DemoContents')
        .select('id, topic_id, scores')
        .eq('id', topicOrRowId)
        .maybeSingle();
      target = byId ?? null;
    }

    const prevRaw = (target as any)?.scores;
    const prevAttempts: DemoScoreEntry[] = Array.isArray(prevRaw)
      ? prevRaw
      : prevRaw && typeof prevRaw === 'object' && Array.isArray(prevRaw.attempts)
        ? prevRaw.attempts
        : [];

    // Replace in-progress attempt with same startedAt, or append
    const filteredAttempts = entry.startedAt
      ? prevAttempts.filter(a => a.startedAt !== entry.startedAt)
      : prevAttempts;
    const updatedAttempts = [...filteredAttempts, entry];

    const scoresPayload: Record<string, unknown> = {
      type: entry.type || 'practice',
      status: entry.status ?? 'completed',
      timestamp: entry.timestamp,
      startedAt: entry.startedAt ?? entry.timestamp,
      ...(entry.completedAt ? { completedAt: entry.completedAt } : {}),
      score: entry.score,
      total: entry.total,
      percentage: entry.percentage,
      scores: {
        score: entry.score,
        total: entry.total,
        percentage: entry.percentage,
      },
      breakdownByType: entry.breakdownByType,
      timeTakenSeconds: entry.timeTakenSeconds,
      timeTakenFormatted: entry.timeTakenFormatted,
      attempts: updatedAttempts,
    };

    if (target?.id) {
      const { data: updatedRows, error: updateErr } = await supabase
        .from('Aura_DemoContents')
        .update({ scores: scoresPayload })
        .eq('id', target.id)
        .select('id');
      if (updateErr) {
        console.error('[recordDemoPracticeScore:update]', updateErr);
      }
      if (updatedRows && updatedRows.length > 0) {
        return;
      }
    }

    // No Aura_DemoContents row exists yet for this topic: resolve user_id from Aura_DemoTopics or auth session
    const { data: topicRow } = await supabase
      .from('Aura_DemoTopics')
      .select('user_id')
      .eq('id', topicOrRowId)
      .maybeSingle();

    let ownerUserId: string | undefined = (topicRow as any)?.user_id;
    if (!ownerUserId) {
      const { data: sessionData } = await supabase.auth.getSession();
      ownerUserId = sessionData.session?.user?.id;
    }

    if (ownerUserId) {
      const { error: upsertErr } = await supabase
        .from('Aura_DemoContents')
        .upsert(
          {
            topic_id: topicOrRowId,
            user_id: ownerUserId,
            scores: scoresPayload,
          },
          { onConflict: 'topic_id' },
        );
      if (upsertErr) {
        console.error('[recordDemoPracticeScore:upsert]', upsertErr);
      }
    }
  } catch (err) {
    console.error('[recordDemoPracticeScore]', err);
  }
}

export function recordDemoPracticeScore(
  topicOrRowId: string,
  entry: DemoScoreEntry,
): Promise<void> {
  scoreWriteQueue = scoreWriteQueue
    .catch(() => {})
    .then(() => performRecordDemoPracticeScore(topicOrRowId, entry));
  return scoreWriteQueue;
}

export async function listDemoTopics(userId: string): Promise<DemoTopicRow[]> {
  const { data, error } = await supabase
    .from('Aura_DemoTopics')
    .select(demoTopicColumns)
    .eq('user_id', userId)
    .order('display_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message || 'Could not load demo topics.');
  return (data ?? []) as DemoTopicRow[];
}

export async function getDemoTopic(id: string, userId: string): Promise<DemoTopicRow | null> {
  const { data, error } = await supabase
    .from('Aura_DemoTopics')
    .select(demoTopicColumns)
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message || 'Could not load demo topic.');
  return (data as DemoTopicRow | null) ?? null;
}

export async function getDemoRowById(
  id: string,
  userId: string,
  kind: DemoKind,
): Promise<DemoRow | null> {
  const { data, error } = await supabase
    .from('Aura_Demo')
    .select(demoColumns)
    .eq('id', id)
    .eq('user_id', userId)
    .eq('kind', kind)
    .maybeSingle();
  if (error) throw new Error(error.message || `Could not load ${kind} document.`);
  return (data as DemoRow | null) ?? null;
}

export async function getDemoPracticeByTopicId(
  topicId: string,
  userId: string,
): Promise<DemoRow | null> {
  const rows = await listDemoRows(userId, 'Practice');
  return rows.find(row => row.contents && (row.contents as any).topicId === topicId) ?? null;
}

export async function createDemoTopic(input: {
  userId: string;
  subject: string;
  grade: string;
  topic: string;
  displayOrder?: number;
}): Promise<DemoTopicRow> {
  const { data, error } = await supabase
    .from('Aura_DemoTopics')
    .insert({
      user_id: input.userId,
      subject: input.subject.trim(),
      grade: input.grade.trim(),
      topic: input.topic.trim(),
      display_order: input.displayOrder ?? 0,
    })
    .select(demoTopicColumns)
    .single();
  if (error || !data) throw new Error(error?.message || 'Could not create topic.');
  return data as DemoTopicRow;
}

export async function updateDemoTopic(input: {
  id: string;
  userId: string;
  subject: string;
  grade: string;
  topic: string;
}): Promise<DemoTopicRow> {
  const { data, error } = await supabase
    .from('Aura_DemoTopics')
    .update({
      subject: input.subject.trim(),
      grade: input.grade.trim(),
      topic: input.topic.trim(),
    })
    .eq('id', input.id)
    .eq('user_id', input.userId)
    .select(demoTopicColumns)
    .single();
  if (error || !data) throw new Error(error?.message || 'Could not update topic.');
  return data as DemoTopicRow;
}

export async function deleteDemoTopic(id: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('Aura_DemoTopics')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw new Error(error.message || 'Could not delete topic.');
}

export async function listDemoRows(userId: string, kind: DemoKind): Promise<DemoRow[]> {
  const { data, error } = await supabase
    .from('Aura_Demo')
    .select(demoColumns)
    .eq('user_id', userId)
    .eq('kind', kind)
    .order('updated_at', { ascending: false });
  if (error) throw new Error(error.message || `Could not load ${kind} documents.`);
  return (data ?? []) as DemoRow[];
}

export async function saveDemoRow(input: {
  id?: string | null;
  userId: string;
  kind: DemoKind;
  title: string;
  contents: Record<string, unknown>;
}): Promise<DemoRow> {
  const title = input.title.trim() || 'Untitled';
  if (input.id) {
    const { data, error } = await supabase
      .from('Aura_Demo')
      .upsert(
        {
          id: input.id,
          user_id: input.userId,
          kind: input.kind,
          title,
          contents: input.contents,
        },
        { onConflict: 'id' },
      )
      .select(demoColumns)
      .single();
    if (error || !data) throw new Error(error?.message || `Could not save this ${input.kind} document.`);
    return data as DemoRow;
  }

  const { data, error } = await supabase
    .from('Aura_Demo')
    .insert({
      user_id: input.userId,
      kind: input.kind,
      title,
      contents: input.contents,
    })
    .select(demoColumns)
    .single();
  if (error || !data) throw new Error(error?.message || `Could not create this ${input.kind} document.`);
  return data as DemoRow;
}
