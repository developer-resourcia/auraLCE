import { isUuid } from './engineChats';
import type {
  EngineGeneratedResultCard,
  EngineGeneratedResultSnapshot,
  EngineGeneratedResultStats,
} from './engineResponseHandler';
import type { EngineStage } from './engineValidation';

export interface EngineGenerationRow {
  id: string;
  proposal_id: string;
  user_id: string;
  workspace_id: string | null;
  chat_id: string | null;
  subject_id: string | null;
  stage: EngineStage;
  target_id: string;
  chapter_title: string;
  target_label: string | null;
  title: string;
  summary: string;
  model: string;
  status: 'pending' | 'approved' | 'declined';
  revision: string;
  context: Record<string, unknown>;
  before_json: unknown;
  after_json: unknown;
  report: Record<string, unknown>;
  stats: EngineGeneratedResultStats;
  created_at: string;
  updated_at: string;
}

const snapshotMemoryCache = new Map<string, EngineGeneratedResultSnapshot>();

export function cacheGenerationSnapshot(snapshot: EngineGeneratedResultSnapshot): void {
  if (!snapshot?.proposalId) return;
  snapshotMemoryCache.set(snapshot.proposalId, snapshot);
}

export function getCachedGenerationSnapshot(
  proposalId: string,
): EngineGeneratedResultSnapshot | undefined {
  return snapshotMemoryCache.get(proposalId);
}

export function rowToGenerationSnapshot(
  row: Partial<EngineGenerationRow> | null | undefined,
): EngineGeneratedResultSnapshot | null {
  if (!row || typeof row.proposal_id !== 'string' || typeof row.target_id !== 'string') {
    return null;
  }
  const stage = (row.stage as EngineStage) || 'Practice';
  const chapter = typeof row.chapter_title === 'string' ? row.chapter_title : '';
  const rawContext =
    row.context && typeof row.context === 'object' && !Array.isArray(row.context)
      ? (row.context as any)
      : {};
  const rawReport =
    row.report && typeof row.report === 'object' && !Array.isArray(row.report)
      ? (row.report as any)
      : {};

  const snapshot: EngineGeneratedResultSnapshot = {
    proposalId: row.proposal_id,
    targetId: row.target_id,
    revision: typeof row.revision === 'string' && row.revision ? row.revision : '0',
    stage,
    chapter,
    ...(typeof row.target_label === 'string' && row.target_label
      ? { target: row.target_label }
      : {}),
    context: {
      className: typeof rawContext.className === 'string' ? rawContext.className : 'Class',
      subject: typeof rawContext.subject === 'string' ? rawContext.subject : 'Subject',
      chapter: typeof rawContext.chapter === 'string' ? rawContext.chapter : chapter || 'Chapter',
      segments: Array.isArray(rawContext.segments) ? rawContext.segments : [],
    },
    before: row.before_json ?? null,
    after: row.after_json ?? null,
    report: {
      summary: Array.isArray(rawReport.summary) ? rawReport.summary : [],
      changes: Array.isArray(rawReport.changes) ? rawReport.changes : [],
      warnings: Array.isArray(rawReport.warnings) ? rawReport.warnings : [],
    },
  };
  cacheGenerationSnapshot(snapshot);
  return snapshot;
}

export async function saveEngineGeneration(
  client: any,
  input: {
    userId?: string | null;
    workspaceId?: string | null;
    chatId?: string | null;
    subjectId?: string | null;
    card: EngineGeneratedResultCard;
  },
): Promise<{ saved: boolean; id?: string }> {
  const { card } = input;
  if (card?.snapshot) {
    cacheGenerationSnapshot(card.snapshot);
  }
  if (!client || typeof client.from !== 'function') {
    return { saved: false };
  }
  if (!input.userId || !isUuid(input.userId) || !card?.proposalId || !isUuid(card.targetId)) {
    return { saved: false };
  }
  const snap = card.snapshot;
  if (!snap) {
    return { saved: false };
  }

  const payload = {
    proposal_id: card.proposalId,
    user_id: input.userId,
    workspace_id: input.workspaceId && isUuid(input.workspaceId) ? input.workspaceId : null,
    chat_id: input.chatId && isUuid(input.chatId) ? input.chatId : null,
    subject_id: input.subjectId && isUuid(input.subjectId) ? input.subjectId : null,
    stage: card.stage,
    target_id: card.targetId,
    chapter_title: card.chapter || snap.chapter || '',
    target_label: snap.target || null,
    title: card.title || '',
    summary: card.summary || '',
    model: card.model || '',
    status: card.status || 'pending',
    revision: snap.revision || '0',
    context: {
      ...(snap.context || {}),
      ...(card.outlineWorkflow ? { __outlineWorkflow: card.outlineWorkflow } : {}),
    },
    before_json: snap.before ?? null,
    after_json: snap.after ?? null,
    report: snap.report || {},
    stats: card.stats || { added: 0, changed: 0, removed: 0, questionsCount: null },
  };

  try {
    const { data, error } = await client
      .from('Aura_EngineGenerations')
      .upsert(payload, { onConflict: 'user_id,proposal_id' })
      .select('id')
      .maybeSingle();
    if (error) return { saved: false };
    return { saved: true, ...(data?.id ? { id: String(data.id) } : {}) };
  } catch {
    return { saved: false };
  }
}

export async function updateEngineGenerationStatus(
  client: any,
  input: {
    userId?: string | null;
    proposalId: string;
    status: 'pending' | 'approved' | 'declined';
  },
): Promise<boolean> {
  if (!client || typeof client.from !== 'function') return false;
  if (!input.userId || !isUuid(input.userId) || !input.proposalId) return false;
  try {
    const { error } = await client
      .from('Aura_EngineGenerations')
      .update({ status: input.status })
      .eq('user_id', input.userId)
      .eq('proposal_id', input.proposalId);
    return !error;
  } catch {
    return false;
  }
}

export async function updateEngineGenerationMeta(
  client: any,
  input: {
    userId?: string | null;
    proposalId: string;
    title?: string;
    stats?: Record<string, unknown>;
  },
): Promise<boolean> {
  if (!client || typeof client.from !== 'function') return false;
  if (!input.userId || !isUuid(input.userId) || !input.proposalId) return false;
  const patch: Record<string, unknown> = {};
  if (typeof input.title === 'string' && input.title.trim()) {
    patch.title = input.title.trim();
  }
  if (input.stats && typeof input.stats === 'object') {
    patch.stats = input.stats;
  }
  if (Object.keys(patch).length === 0) return false;
  try {
    const { error } = await client
      .from('Aura_EngineGenerations')
      .update(patch)
      .eq('user_id', input.userId)
      .eq('proposal_id', input.proposalId);
    return !error;
  } catch {
    return false;
  }
}

export async function loadEngineGenerationSnapshot(
  client: any,
  card: EngineGeneratedResultCard,
  userId?: string | null,
): Promise<EngineGeneratedResultSnapshot | null> {
  if (!card?.proposalId) return null;

  const cached = getCachedGenerationSnapshot(card.proposalId);
  if (cached) return cached;

  if (client && typeof client.from === 'function') {
    try {
      let query = client
        .from('Aura_EngineGenerations')
        .select(
          'id, proposal_id, user_id, workspace_id, chat_id, subject_id, stage, target_id, chapter_title, target_label, title, summary, model, status, revision, context, before_json, after_json, report, stats, created_at, updated_at',
        )
        .eq('proposal_id', card.proposalId);
      if (userId && isUuid(userId)) {
        query = query.eq('user_id', userId);
      }
      const { data, error } = await query.maybeSingle();
      if (!error && data) {
        const loaded = rowToGenerationSnapshot(data as Partial<EngineGenerationRow>);
        if (loaded) return loaded;
      }
    } catch {
      // Fall back to inline snapshot on card if table query fails
    }
  }

  if (card.snapshot) {
    cacheGenerationSnapshot(card.snapshot);
    return card.snapshot;
  }
  return null;
}

export function rowToGeneratedResultCard(
  row: Partial<EngineGenerationRow> | null | undefined,
): EngineGeneratedResultCard | null {
  const snap = rowToGenerationSnapshot(row);
  if (!row || !snap) return null;
  const rawStats =
    row.stats && typeof row.stats === 'object' && !Array.isArray(row.stats)
      ? (row.stats as any)
      : {};
  const rawContext =
    row.context && typeof row.context === 'object' && !Array.isArray(row.context)
      ? (row.context as Record<string, unknown>)
      : {};
  const rawOutlineWorkflow =
    rawContext.__outlineWorkflow &&
    typeof rawContext.__outlineWorkflow === 'object' &&
    !Array.isArray(rawContext.__outlineWorkflow)
      ? (rawContext.__outlineWorkflow as Record<string, unknown>)
      : null;
  const outlineWorkflow =
    rawOutlineWorkflow &&
    typeof rawOutlineWorkflow.workflowKey === 'string' &&
    typeof rawOutlineWorkflow.unitId === 'string' &&
    typeof rawOutlineWorkflow.unitTitle === 'string'
      ? {
          workflowKey: rawOutlineWorkflow.workflowKey,
          unitId: rawOutlineWorkflow.unitId,
          unitTitle: rawOutlineWorkflow.unitTitle,
        }
      : null;
  const stats: EngineGeneratedResultStats = {
    added: typeof rawStats.added === 'number' ? rawStats.added : 0,
    changed: typeof rawStats.changed === 'number' ? rawStats.changed : 0,
    removed: typeof rawStats.removed === 'number' ? rawStats.removed : 0,
    questionsCount:
      typeof rawStats.questionsCount === 'number' ? rawStats.questionsCount : null,
  };
  const status: 'pending' | 'approved' | 'declined' =
    row.status === 'approved' || row.status === 'declined' ? row.status : 'pending';
  const highlights = Array.isArray(snap.report.changes)
    ? snap.report.changes
        .map((c: any) =>
          c?.title && c?.description
            ? `${c.title} — ${c.description}`
            : c?.title || c?.description || '',
        )
        .filter(Boolean)
    : [];
  return {
    proposalId: snap.proposalId,
    targetId: snap.targetId,
    stage: snap.stage,
    chapter: snap.chapter,
    title:
      typeof row.title === 'string' && row.title.trim()
        ? row.title.trim()
        : `${snap.stage}: ${snap.chapter || 'Generated version'}`,
    summary:
      typeof row.summary === 'string' && row.summary.trim()
        ? row.summary.trim()
        : snap.report.summary.join(' '),
    highlights,
    warnings: snap.report.warnings,
    stats,
    model: typeof row.model === 'string' ? row.model : '',
    createdAt:
      typeof row.created_at === 'string' && row.created_at
        ? row.created_at
        : new Date().toISOString(),
    status,
    ...(outlineWorkflow ? { outlineWorkflow } : {}),
    ...(rawStats.favorite === true ? { favorite: true } : {}),
    snapshot: snap,
  };
}

export async function listEngineGenerations(
  client: any,
  userId?: string | null,
  subjectId?: string | null,
): Promise<EngineGeneratedResultCard[]> {
  if (!client || typeof client.from !== 'function') return [];
  if (!userId || !isUuid(userId)) return [];
  try {
    let query = client
      .from('Aura_EngineGenerations')
      .select(
        'id, proposal_id, user_id, workspace_id, chat_id, subject_id, stage, target_id, chapter_title, target_label, title, summary, model, status, revision, context, before_json, after_json, report, stats, created_at, updated_at',
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (subjectId && isUuid(subjectId)) {
      query = query.eq('subject_id', subjectId);
    }
    const { data, error } = await query;
    if (error || !Array.isArray(data)) return [];
    return data
      .map((r) => rowToGeneratedResultCard(r as Partial<EngineGenerationRow>))
      .filter((c): c is EngineGeneratedResultCard => c !== null);
  } catch {
    return [];
  }
}
