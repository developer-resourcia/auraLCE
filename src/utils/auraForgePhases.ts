import { isUuid } from './engineChats';
import {
  formatDeterministicAssessmentPhase1Bubble,
  type AssessmentStage,
  type EngineAssessmentPhase1DomainReport,
} from './AssessmentPrompts/Framework/shared';
import {
  formatDeterministicPresentPhase1Bubble,
  type EnginePresentPhase1SegmentReport,
} from './PresentPrompts/Framework/shared';
import {
  formatDeterministicLessonPhase1Bubble,
  type EngineLessonPhase1Report,
} from './LessonPrompts/Framework/shared';

export type AuraForgeSupportedStage = AssessmentStage | 'Present' | 'Lesson';

export interface AuraForgePhaseWorkflowRow {
  id?: string;
  subject_id: string;
  stage: AuraForgeSupportedStage;
  target_id: string;
  scope_key: string;
  title: string;
  order_index: number;
  active_phase: 1 | 2;
  workflow_status:
    | 'not_started'
    | 'in_progress'
    | 'running'
    | 'paused'
    | 'awaiting_review'
    | 'completed'
    | 'failed'
    | 'cancelled'
    | 'superseded';
  structure: {
    domainReport?: EngineAssessmentPhase1DomainReport;
    segmentReport?: EnginePresentPhase1SegmentReport;
    lessonReport?: EngineLessonPhase1Report;
    phase2ProposalId?: string | null;
  };
  workspace_id?: string | null;
  chat_id?: string | null;
  revision?: number;
  archived_at?: string | null;
  created_at?: string;
  updated_at?: string;
  completed_at?: string | null;
}

export interface AuraForgePhaseReportRow {
  id: string;
  workflow_id: string;
  subject_id: string;
  stage: AuraForgeSupportedStage;
  target_id: string;
  unit_key: string;
  phase: 1 | 2;
  report_kind: 'domain' | 'segment' | 'phase_2';
  report_revision: number;
  report: unknown;
  report_hash: string;
  status: 'awaiting_review' | 'approved' | 'rejected' | 'superseded' | 'stale' | 'failed';
  feedback_history?: unknown[];
  parent_report_id?: string | null;
  supersedes_report_id?: string | null;
  proposal_id?: string | null;
  generated_at?: string;
  approved_at?: string | null;
  rejected_at?: string | null;
}

export interface AuraForgeAssessmentState {
  workflows: AuraForgePhaseWorkflowRow[];
  reports: AuraForgePhaseReportRow[];
}

export interface AssessmentPhaseOverviewCardItem {
  id: string;
  domainId: string;
  title: string;
  subtitle: string;
  phase: 1 | 2;
  status: 'completed' | 'in_progress' | 'unfinished';
  domainReport: EngineAssessmentPhase1DomainReport;
  allPhase1Domains: EngineAssessmentPhase1DomainReport[];
  workflowId?: string;
  proposalId?: string;
}

export interface AssessmentPhaseOverviewGroup {
  phase: 1 | 2;
  label: string;
  shortLabel: string;
  status: 'completed' | 'in_progress' | 'unfinished' | 'locked';
  totalCount: number;
  completedCount: number;
  unfinishedCount: number;
  cards: AssessmentPhaseOverviewCardItem[];
}

export interface AssessmentPhaseOverviewSummary {
  activePhase: 1 | 2;
  totalUnfinishedCards: number;
  phases: AssessmentPhaseOverviewGroup[];
}

export interface AssessmentHistoryEntry {
  role: 'user' | 'assistant';
  text: string;
  assessmentPhase1Domains?: EngineAssessmentPhase1DomainReport[];
  proposalStatus?: 'pending' | 'approved' | 'declined' | 'stale';
  generatedResult?: {
    proposalId?: string;
    stage?: string;
    status?: string;
    title?: string;
    assessmentWorkflow?: {
      workflowKey?: string;
      domainId: string;
      domainTitle: string;
      chapterId?: string;
    };
    snapshot?: {
      proposalId?: string;
      after?: unknown;
    };
  };
}

const normalizedKey = (value: unknown) =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

const canonicalJson = (value: unknown): string => {
  const sortKeys = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(sortKeys);
    if (node && typeof node === 'object') {
      return Object.fromEntries(
        Object.entries(node as Record<string, unknown>)
          .filter(([, v]) => v !== undefined)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => [k, sortKeys(v)]),
      );
    }
    return node;
  };
  return JSON.stringify(sortKeys(value));
};

export function assessmentPhaseStateSignature(state: AuraForgeAssessmentState): string {
  return JSON.stringify({
    w: state.workflows.map(w => ({
      id: w.id ?? null,
      key: w.scope_key,
      rev: w.revision ?? 0,
      ap: w.active_phase,
      st: w.workflow_status,
      arch: w.archived_at ?? null,
      dom: w.structure?.domainReport ?? null,
      seg: w.structure?.segmentReport ?? null,
      p2: w.structure?.phase2ProposalId ?? null,
    })),
    r: state.reports.map(r => ({
      id: r.id,
      wf: r.workflow_id,
      p: r.phase,
      rev: r.report_revision,
      st: r.status,
      h: r.report_hash,
    })),
  });
}

export function hasAssessmentPhaseArtifacts(
  history: ReadonlyArray<AssessmentHistoryEntry>,
): boolean {
  return history.some(
    m =>
      (Array.isArray(m.assessmentPhase1Domains) && m.assessmentPhase1Domains.length > 0) ||
      Boolean(m.generatedResult?.assessmentWorkflow),
  );
}

export function assessmentHistorySignature(
  history: ReadonlyArray<AssessmentHistoryEntry>,
): string {
  return JSON.stringify(
    history
      .filter(
        m =>
          (Array.isArray(m.assessmentPhase1Domains) && m.assessmentPhase1Domains.length > 0) ||
          Boolean(m.generatedResult?.assessmentWorkflow),
      )
      .map(m => ({
        d: m.assessmentPhase1Domains ?? null,
        g: m.generatedResult?.assessmentWorkflow
          ? {
              p: m.generatedResult.proposalId,
              s: m.proposalStatus ?? m.generatedResult.status,
              w: m.generatedResult.assessmentWorkflow,
            }
          : null,
      })),
  );
}

export async function loadAuraForgeAssessmentState(
  client: any,
  identity: {
    subjectId: string;
    stage: AssessmentStage;
    targetId: string;
  },
): Promise<AuraForgeAssessmentState> {
  if (!client?.from || !isUuid(identity.subjectId) || !isUuid(identity.targetId)) {
    return { workflows: [], reports: [] };
  }
  try {
    const { data: wfData, error: wfError } = await client
      .from('AuraForge_PhaseWorkflows')
      .select('*')
      .eq('subject_id', identity.subjectId)
      .eq('stage', identity.stage)
      .eq('target_id', identity.targetId)
      .order('order_index', { ascending: true });
    if (wfError || !Array.isArray(wfData)) {
      return { workflows: [], reports: [] };
    }
    const workflows = (wfData as AuraForgePhaseWorkflowRow[]).filter(w => !w.archived_at);
    const wfIds = workflows.map(w => w.id).filter((id): id is string => Boolean(id));
    if (wfIds.length === 0) {
      return { workflows, reports: [] };
    }
    const { data: repData, error: repError } = await client
      .from('AuraForge_PhaseReports')
      .select('*')
      .in('workflow_id', wfIds)
      .order('report_revision', { ascending: false });
    const reports = !repError && Array.isArray(repData) ? (repData as AuraForgePhaseReportRow[]) : [];
    return { workflows, reports };
  } catch {
    return { workflows: [], reports: [] };
  }
}

const latestReportForWorkflow = (
  reports: ReadonlyArray<AuraForgePhaseReportRow>,
  workflowId: string,
  phaseNum: 1 | 2,
): AuraForgePhaseReportRow | null =>
  reports
    .filter(r => r.workflow_id === workflowId && r.phase === phaseNum)
    .sort((a, b) => b.report_revision - a.report_revision)[0] ?? null;

const approvedReportForWorkflow = (
  reports: ReadonlyArray<AuraForgePhaseReportRow>,
  workflowId: string,
  phaseNum: 1 | 2,
): AuraForgePhaseReportRow | null =>
  reports
    .filter(r => r.workflow_id === workflowId && r.phase === phaseNum && r.status === 'approved')
    .sort((a, b) => b.report_revision - a.report_revision)[0] ?? null;

export function assessmentPhaseRowsToHistory(
  state: AuraForgeAssessmentState,
): AssessmentHistoryEntry[] {
  const liveWorkflows = state.workflows
    .filter(w => !w.archived_at)
    .sort((a, b) => a.order_index - b.order_index);
  if (liveWorkflows.length === 0) return [];

  const history: AssessmentHistoryEntry[] = [];
  const domains: EngineAssessmentPhase1DomainReport[] = [];

  for (const wf of liveWorkflows) {
    const approvedP1 = wf.id ? approvedReportForWorkflow(state.reports, wf.id, 1) : null;
    const latestP1 = wf.id ? latestReportForWorkflow(state.reports, wf.id, 1) : null;
    const chosenReport =
      (latestP1 &&
      latestP1.status === 'awaiting_review' &&
      (!approvedP1 || latestP1.report_revision > approvedP1.report_revision)
        ? (latestP1.report as EngineAssessmentPhase1DomainReport)
        : null) ??
      (approvedP1?.report as EngineAssessmentPhase1DomainReport | undefined) ??
      wf.structure?.domainReport;
    if (chosenReport && typeof chosenReport === 'object' && chosenReport.title) {
      domains.push({
        ...chosenReport,
        id: wf.scope_key || chosenReport.id,
      });
    }
  }

  if (domains.length > 0) {
    history.push({
      role: 'assistant',
      text: formatDeterministicAssessmentPhase1Bubble(domains),
      assessmentPhase1Domains: domains,
    });
  }

  for (const wf of liveWorkflows) {
    if (!wf.id) continue;
    const approvedP1 = approvedReportForWorkflow(state.reports, wf.id, 1);
    const approvedDomObj =
      (approvedP1?.report as EngineAssessmentPhase1DomainReport | undefined) ??
      wf.structure?.domainReport;
    const domTitle = approvedDomObj?.title || wf.title;
    if (approvedP1 || wf.active_phase >= 2) {
      const secTitles = (approvedDomObj?.sections ?? []).map(s => s.title).filter(Boolean);
      history.push({
        role: 'user',
        text: `Approved Examinable Domain "${domTitle}"${secTitles.length > 0 ? ` (${secTitles.join(', ')})` : ''}. Proceed to Phase 2: ${wf.stage} Question Generation.`,
      });
    }
    const approvedP2 = approvedReportForWorkflow(state.reports, wf.id, 2);
    const latestP2 = latestReportForWorkflow(state.reports, wf.id, 2);
    const effectiveP2 = approvedP2 ?? latestP2;
    const propId = effectiveP2?.proposal_id ?? wf.structure?.phase2ProposalId ?? undefined;
    if (propId) {
      const status = approvedP2
        ? 'approved'
        : latestP2?.status === 'rejected'
          ? 'declined'
          : 'pending';
      history.push({
        role: 'assistant',
        text: `Stored Phase 2 ${wf.stage} generation for Domain "${domTitle}".`,
        proposalStatus: status,
        generatedResult: {
          proposalId: propId,
          stage: wf.stage,
          status,
          assessmentWorkflow: {
            workflowKey: `${wf.target_id}::${wf.scope_key}`,
            domainId: wf.scope_key,
            domainTitle: domTitle,
            chapterId: wf.target_id,
          },
          ...(Array.isArray(effectiveP2?.report)
            ? {
                snapshot: {
                  proposalId: propId,
                  after: effectiveP2!.report,
                },
              }
            : {}),
        },
      });
    }
  }

  return history;
}

export async function saveAuraForgeAssessmentFromHistory(
  client: any,
  history: ReadonlyArray<AssessmentHistoryEntry>,
  identity: {
    subjectId: string;
    stage: AssessmentStage;
    targetId: string;
    workspaceId?: string | null;
    chatId?: string | null;
  },
  current: AuraForgeAssessmentState,
): Promise<AuraForgeAssessmentState> {
  if (!client?.rpc || !isUuid(identity.subjectId) || !isUuid(identity.targetId)) {
    return current;
  }

  const domainMap = new Map<string, EngineAssessmentPhase1DomainReport>();
  for (const msg of history) {
    for (const dom of msg.assessmentPhase1Domains ?? []) {
      if (dom.stage && dom.stage !== identity.stage) continue;
      const key = String(dom.id || `domain-${domainMap.size + 1}`).trim();
      const normT = normalizedKey(dom.title);
      for (const [existingK, existingD] of domainMap.entries()) {
        if (existingK !== key && normT && normalizedKey(existingD.title) === normT) {
          domainMap.delete(existingK);
        }
      }
      domainMap.set(key, { ...dom, id: key });
    }
  }
  if (domainMap.size === 0) return current;

  const wfPayloads = [...domainMap.values()].flatMap((dom, idx) => {
    const stored = current.workflows.find(
      w =>
        !w.archived_at &&
        (w.scope_key === dom.id || normalizedKey(w.title) === normalizedKey(dom.title)),
    );
    const gen = [...history]
      .reverse()
      .find(
        m =>
          m.generatedResult?.assessmentWorkflow &&
          (m.generatedResult.assessmentWorkflow.domainId === (stored?.scope_key ?? dom.id) ||
            normalizedKey(m.generatedResult.assessmentWorkflow.domainTitle) ===
              normalizedKey(dom.title)),
      );
    const p2PropId = gen?.generatedResult?.proposalId ?? stored?.structure?.phase2ProposalId ?? null;
    const nextStructure = {
      domainReport: dom,
      ...(p2PropId ? { phase2ProposalId: p2PropId } : {}),
    };
    const payload: Record<string, unknown> = {
      ...(stored?.id ? { id: stored.id, revision: stored.revision } : {}),
      subject_id: identity.subjectId,
      stage: identity.stage,
      target_id: identity.targetId,
      scope_key: stored?.scope_key ?? dom.id,
      title: dom.title,
      order_index: stored?.order_index ?? idx,
      active_phase: stored?.active_phase ?? 1,
      workflow_status: stored?.workflow_status ?? 'awaiting_review',
      structure: nextStructure,
      workspace_id: identity.workspaceId && isUuid(identity.workspaceId) ? identity.workspaceId : null,
      chat_id: identity.chatId && isUuid(identity.chatId) ? identity.chatId : null,
      archived_at: null,
    };
    if (
      stored?.id &&
      stored.title === payload.title &&
      stored.order_index === payload.order_index &&
      canonicalJson(stored.structure) === canonicalJson(nextStructure) &&
      !stored.archived_at
    ) {
      return [];
    }
    return [payload];
  });

  let workflows = [...current.workflows];
  let reports = [...current.reports];

  try {
    if (wfPayloads.length > 0) {
      const { data: syncedWfs, error: wfErr } = await client.rpc('auraforge_phase_workflows_sync', {
        p_rows: wfPayloads,
      });
      if (!wfErr && Array.isArray(syncedWfs)) {
        const byId = new Map(workflows.map(w => [w.id, w]));
        for (const row of syncedWfs as AuraForgePhaseWorkflowRow[]) {
          if (row.id) byId.set(row.id, row);
        }
        workflows = [...byId.values()];
      }
    }

    for (const dom of domainMap.values()) {
      const wf = workflows.find(
        w =>
          !w.archived_at &&
          (w.scope_key === dom.id || normalizedKey(w.title) === normalizedKey(dom.title)),
      );
      if (!wf?.id) continue;
      const latestP1 = latestReportForWorkflow(reports, wf.id, 1);
      if (!latestP1 || canonicalJson(latestP1.report) !== canonicalJson(dom)) {
        const { data: repRow, error: repErr } = await client.rpc('auraforge_phase_report_upsert', {
          p_workflow_id: wf.id,
          p_phase: 1,
          p_report_kind: 'domain',
          p_report: dom,
          p_unit_key: '',
          p_edit_in_place: true,
        });
        if (!repErr && repRow && typeof repRow === 'object' && (repRow as any).id) {
          reports = [
            ...reports.filter(r => r.id !== (repRow as AuraForgePhaseReportRow).id),
            repRow as AuraForgePhaseReportRow,
          ];
        }
      }

      const gen = [...history]
        .reverse()
        .find(
          m =>
            m.generatedResult?.assessmentWorkflow &&
            (m.generatedResult.assessmentWorkflow.domainId === wf.scope_key ||
              normalizedKey(m.generatedResult.assessmentWorkflow.domainTitle) ===
                normalizedKey(dom.title)),
        );
      const p2After = gen?.generatedResult?.snapshot?.after;
      const p2PropId = gen?.generatedResult?.proposalId ?? null;
      const approvedP1 = approvedReportForWorkflow(reports, wf.id, 1);
      if (Array.isArray(p2After) && p2PropId) {
        const existingP2 = reports.find(
          r => r.workflow_id === wf.id && r.phase === 2 && r.proposal_id === p2PropId,
        );
        if (!existingP2) {
          const { data: p2Row, error: p2Err } = await client.rpc('auraforge_phase_report_upsert', {
            p_workflow_id: wf.id,
            p_phase: 2,
            p_report_kind: 'phase_2',
            p_report: p2After,
            p_unit_key: '',
            p_parent_report_id: approvedP1?.id ?? null,
            p_proposal_id: p2PropId,
            p_edit_in_place: true,
          });
          if (!p2Err && p2Row && typeof p2Row === 'object' && (p2Row as any).id) {
            reports = [
              ...reports.filter(r => r.id !== (p2Row as AuraForgePhaseReportRow).id),
              p2Row as AuraForgePhaseReportRow,
            ];
          }
        }
      }
    }
  } catch {
    // Gracefully keep local state if AuraForge_Phase* SQL tables/RPCs are not deployed yet.
  }

  return { workflows, reports };
}

export async function decideAuraForgeAssessmentReport(
  client: any,
  identity: {
    subjectId: string;
    stage: AssessmentStage;
    targetId: string;
    workspaceId?: string | null;
    chatId?: string | null;
  },
  state: AuraForgeAssessmentState,
  input: {
    phase: 1 | 2;
    decision: 'approved' | 'rejected';
    domain: EngineAssessmentPhase1DomainReport;
    allDomains?: EngineAssessmentPhase1DomainReport[];
    phase2Questions?: unknown;
    proposalId?: string | null;
  },
): Promise<AuraForgeAssessmentState> {
  let nextState = state;
  if (!isUuid(identity.subjectId) || !isUuid(identity.targetId) || !client?.rpc) {
    return nextState;
  }

  const syntheticHistory: AssessmentHistoryEntry[] = [
    {
      role: 'assistant',
      text: '',
      assessmentPhase1Domains:
        input.allDomains && input.allDomains.length > 0 ? input.allDomains : [input.domain],
    },
    ...(input.phase === 2 && input.proposalId && Array.isArray(input.phase2Questions)
      ? [
          {
            role: 'assistant' as const,
            text: '',
            proposalStatus: 'pending' as const,
            generatedResult: {
              proposalId: input.proposalId,
              stage: identity.stage,
              status: 'pending',
              assessmentWorkflow: {
                workflowKey: `${identity.targetId}::${input.domain.id}`,
                domainId: input.domain.id,
                domainTitle: input.domain.title,
                chapterId: identity.targetId,
              },
              snapshot: {
                proposalId: input.proposalId,
                after: input.phase2Questions,
              },
            },
          },
        ]
      : []),
  ];

  nextState = await saveAuraForgeAssessmentFromHistory(
    client,
    syntheticHistory,
    identity,
    nextState,
  );

  const wf = nextState.workflows.find(
    w =>
      !w.archived_at &&
      (w.scope_key === input.domain.id ||
        normalizedKey(w.title) === normalizedKey(input.domain.title)),
  );
  if (!wf?.id) return nextState;

  const cleanProposalId = input.proposalId ?? null;
  const targetReport =
    input.phase === 2 && cleanProposalId
      ? nextState.reports.find(
          r =>
            r.workflow_id === wf.id &&
            r.phase === 2 &&
            (r.proposal_id === cleanProposalId ||
              r.proposal_id?.split(':')[0] === cleanProposalId.split(':')[0]),
        ) ?? latestReportForWorkflow(nextState.reports, wf.id, 2)
      : latestReportForWorkflow(nextState.reports, wf.id, 1);

  if (!targetReport?.id) return nextState;

  try {
    const { data, error } = await client.rpc('auraforge_phase_report_decide', {
      p_report_id: targetReport.id,
      p_expected_hash: targetReport.report_hash ?? null,
      p_decision: input.decision,
      p_note: null,
    });
    if (!error && data?.report) {
      const decidedRow = data.report as AuraForgePhaseReportRow;
      const bumpedWorkflow = data.idempotent !== true && input.decision === 'approved';
      nextState = {
        workflows: nextState.workflows.map(w =>
          w.id === wf.id
            ? {
                ...w,
                active_phase: input.phase === 1 && input.decision === 'approved' ? 2 : w.active_phase,
                workflow_status:
                  input.decision === 'approved'
                    ? input.phase === 2
                      ? 'completed'
                      : 'in_progress'
                    : w.workflow_status,
                ...(bumpedWorkflow ? { revision: (w.revision ?? 1) + 1 } : {}),
              }
            : w,
        ),
        reports: [
          ...nextState.reports.filter(r => r.id !== decidedRow.id),
          decidedRow,
        ],
      };
    }
  } catch {
    // Keep optimistic local state if RPC is unavailable.
  }

  return nextState;
}

export async function deleteAuraForgeAssessmentPhaseCard(
  client: any,
  state: AuraForgeAssessmentState,
  card: AssessmentPhaseOverviewCardItem,
): Promise<AuraForgeAssessmentState> {
  const wf = state.workflows.find(
    w =>
      !w.archived_at &&
      ((card.workflowId && w.id === card.workflowId) ||
        w.scope_key === card.domainId ||
        normalizedKey(w.title) === normalizedKey(card.title)),
  );
  if (wf?.id && client?.rpc) {
    try {
      await client.rpc('auraforge_phase_delete', {
        p_workflow_id: wf.id,
        p_phase: card.phase,
        p_unit_key: '',
      });
    } catch {
      // Ignore if RPC not yet deployed.
    }
  }
  if (card.phase === 1) {
    return {
      workflows: state.workflows.filter(w => w.id !== wf?.id && w.scope_key !== card.domainId),
      reports: state.reports.filter(r => r.workflow_id !== wf?.id),
    };
  }
  return {
    workflows: state.workflows.map(w =>
      w.id === wf?.id
        ? {
            ...w,
            active_phase: 2,
            workflow_status: 'in_progress',
            revision: (w.revision ?? 1) + 1,
          }
        : w,
    ),
    reports: state.reports.filter(r => !(r.workflow_id === wf?.id && r.phase >= 2)),
  };
}

export async function deleteAuraForgePresentPhaseCard(
  client: any,
  state: AuraForgeAssessmentState,
  card: Pick<PresentPhaseOverviewCardItem, 'id' | 'segmentId' | 'title' | 'phase' | 'workflowId'>,
): Promise<AuraForgeAssessmentState> {
  const wf = state.workflows.find(
    w =>
      !w.archived_at &&
      ((card.workflowId && w.id === card.workflowId) ||
        w.scope_key === card.segmentId ||
        normalizedKey(w.title) === normalizedKey(card.title)),
  );
  if (wf?.id && client?.rpc) {
    try {
      await client.rpc('auraforge_phase_delete', {
        p_workflow_id: wf.id,
        p_phase: card.phase,
        p_unit_key: '',
      });
    } catch {
      // Ignore if RPC not yet deployed.
    }
  }
  if (card.phase === 1) {
    return {
      workflows: state.workflows.filter(w => w.id !== wf?.id && w.scope_key !== card.segmentId),
      reports: state.reports.filter(r => r.workflow_id !== wf?.id),
    };
  }
  return {
    workflows: state.workflows.map(w =>
      w.id === wf?.id
        ? {
            ...w,
            active_phase: 2,
            workflow_status: 'in_progress',
            revision: (w.revision ?? 1) + 1,
          }
        : w,
    ),
    reports: state.reports.filter(r => !(r.workflow_id === wf?.id && r.phase >= 2)),
  };
}

export function buildAssessmentPhaseOverview(
  history: ReadonlyArray<AssessmentHistoryEntry>,
  state: AuraForgeAssessmentState,
  existingQuestions?: ReadonlyArray<Record<string, any>> | null,
  stage: AssessmentStage = 'Practice',
): AssessmentPhaseOverviewSummary {
  const domainMap = new Map<string, EngineAssessmentPhase1DomainReport>();
  const approvedDomainKeys = new Set<string>();
  const phase2StartedDomainKeys = new Set<string>();
  const phase2CompletedDomainKeys = new Set<string>();
  const phase2ProposalByDomainKey = new Map<string, string>();

  for (const msg of history) {
    if (msg.role === 'user') {
      const m = String(msg.text ?? '').match(
        /\bApproved\s+Examinable\s+Domain\s+"([^"]+)"[\s\S]*?\bPhase\s*2\b/i,
      );
      if (m?.[1]?.trim()) {
        const normT = normalizedKey(m[1]);
        for (const [k, d] of domainMap.entries()) {
          if (normalizedKey(d.title) === normT) {
            approvedDomainKeys.add(k);
            phase2StartedDomainKeys.add(k);
          }
        }
      }
      continue;
    }
    for (const dom of msg.assessmentPhase1Domains ?? []) {
      if (dom.stage && dom.stage !== stage) continue;
      const key = String(dom.id || `domain-${domainMap.size + 1}`).trim();
      const normT = normalizedKey(dom.title);
      for (const [ek, ed] of domainMap.entries()) {
        if (ek !== key && normT && normalizedKey(ed.title) === normT) {
          domainMap.delete(ek);
        }
      }
      domainMap.set(key, { ...dom, id: key });
    }
    const wfMeta = msg.generatedResult?.assessmentWorkflow;
    if (wfMeta) {
      const matchedEntry = [...domainMap.entries()].find(
        ([k, d]) =>
          k === wfMeta.domainId || normalizedKey(d.title) === normalizedKey(wfMeta.domainTitle),
      );
      const key = matchedEntry?.[0] ?? wfMeta.domainId;
      if (key) {
        approvedDomainKeys.add(key);
        phase2StartedDomainKeys.add(key);
        if (msg.generatedResult?.proposalId) {
          phase2ProposalByDomainKey.set(key, msg.generatedResult.proposalId);
        }
        if (msg.proposalStatus === 'approved' || msg.generatedResult?.status === 'approved') {
          phase2CompletedDomainKeys.add(key);
        }
      }
    }
  }

  // Overlay authoritative DB state from AuraForge_PhaseWorkflows & AuraForge_PhaseReports
  const liveWorkflows = state.workflows
    .filter(w => !w.archived_at)
    .sort((a, b) => a.order_index - b.order_index);
  for (const wf of liveWorkflows) {
    const approvedP1 = wf.id ? approvedReportForWorkflow(state.reports, wf.id, 1) : null;
    const latestP1 = wf.id ? latestReportForWorkflow(state.reports, wf.id, 1) : null;
    const domPayload =
      (latestP1 && latestP1.status === 'awaiting_review'
        ? (latestP1.report as EngineAssessmentPhase1DomainReport)
        : null) ??
      (approvedP1?.report as EngineAssessmentPhase1DomainReport | undefined) ??
      wf.structure?.domainReport;
    if (domPayload && domPayload.title && !domainMap.has(wf.scope_key)) {
      domainMap.set(wf.scope_key, { ...domPayload, id: wf.scope_key });
    }
    if (approvedP1) {
      approvedDomainKeys.add(wf.scope_key);
    }
    if (wf.id) {
      const approvedP2 = approvedReportForWorkflow(state.reports, wf.id, 2);
      const latestP2 = latestReportForWorkflow(state.reports, wf.id, 2);
      if (latestP2 && latestP2.status !== 'rejected') {
        phase2StartedDomainKeys.add(wf.scope_key);
        if (latestP2.proposal_id) {
          phase2ProposalByDomainKey.set(wf.scope_key, latestP2.proposal_id);
        }
      }
      if (approvedP2) {
        approvedDomainKeys.add(wf.scope_key);
        phase2CompletedDomainKeys.add(wf.scope_key);
      }
    }
  }

  // Also check live stored questions (`q_<domain_slug>_*`) in Aura_Practice / Aura_QuizBank
  for (const [key] of domainMap.entries()) {
    const prefix = `q_${key.replace(/[^a-z0-9_]+/gi, '_').toLowerCase()}_`;
    const hasSavedDomainQuestions = (existingQuestions ?? []).some(q =>
      String(q?.id ?? '').toLowerCase().startsWith(prefix),
    );
    if (hasSavedDomainQuestions) {
      approvedDomainKeys.add(key);
      phase2CompletedDomainKeys.add(key);
    }
  }

  const allDomains = [...domainMap.values()];
  const phase1Cards: AssessmentPhaseOverviewCardItem[] = allDomains.map((dom, idx) => {
    const wf = liveWorkflows.find(
      w => w.scope_key === dom.id || normalizedKey(w.title) === normalizedKey(dom.title),
    );
    const isApproved = approvedDomainKeys.has(dom.id);
    return {
      id: `ap1-${dom.id || idx}`,
      domainId: dom.id,
      title: dom.title,
      subtitle: `${dom.sections.length} section(s) · ${dom.recommendedQuestionCount} planned Qs`,
      phase: 1,
      status: isApproved ? 'completed' : 'in_progress',
      domainReport: dom,
      allPhase1Domains: allDomains,
      ...(wf?.id ? { workflowId: wf.id } : {}),
    };
  });

  const phase2Domains = allDomains.filter(
    dom =>
      approvedDomainKeys.has(dom.id) ||
      phase2StartedDomainKeys.has(dom.id) ||
      phase2CompletedDomainKeys.has(dom.id),
  );
  const phase2Cards: AssessmentPhaseOverviewCardItem[] = phase2Domains.map((dom, idx) => {
    const wf = liveWorkflows.find(
      w => w.scope_key === dom.id || normalizedKey(w.title) === normalizedKey(dom.title),
    );
    const done = phase2CompletedDomainKeys.has(dom.id);
    const started = phase2StartedDomainKeys.has(dom.id);
    const propId = phase2ProposalByDomainKey.get(dom.id);
    return {
      id: `ap2-${dom.id || idx}`,
      domainId: dom.id,
      title: dom.title,
      subtitle: done
        ? `Saved to ${stage} Bank`
        : started
          ? `${stage} questions awaiting approval`
          : `Ready for Phase 2 ${stage} Generation`,
      phase: 2,
      status: done ? 'completed' : started ? 'in_progress' : 'unfinished',
      domainReport: dom,
      allPhase1Domains: allDomains,
      ...(wf?.id ? { workflowId: wf.id } : {}),
      ...(propId ? { proposalId: propId } : {}),
    };
  });

  const makeGroup = (
    phase: 1 | 2,
    label: string,
    shortLabel: string,
    cards: AssessmentPhaseOverviewCardItem[],
    unlocked: boolean,
  ): AssessmentPhaseOverviewGroup => {
    const totalCount = cards.length;
    const completedCount = cards.filter(c => c.status === 'completed').length;
    const unfinishedCount = totalCount - completedCount;
    let status: AssessmentPhaseOverviewGroup['status'] = 'locked';
    if (totalCount > 0) {
      status =
        completedCount === totalCount
          ? 'completed'
          : completedCount > 0 || cards.some(c => c.status === 'in_progress')
            ? 'in_progress'
            : 'unfinished';
    } else if (unlocked) {
      status = 'unfinished';
    }
    return {
      phase,
      label,
      shortLabel,
      status,
      totalCount,
      completedCount,
      unfinishedCount,
      cards,
    };
  };

  const phases: AssessmentPhaseOverviewGroup[] = [
    makeGroup(1, 'Phase 1: Examinable Domains', 'P1', phase1Cards, true),
    makeGroup(
      2,
      `Phase 2: ${stage} Generation`,
      'P2',
      phase2Cards,
      phase1Cards.some(c => c.status === 'completed'),
    ),
  ];

  const activePhase: 1 | 2 = phase2Cards.length > 0 ? 2 : 1;
  const totalUnfinishedCards = phases.reduce((sum, g) => sum + g.unfinishedCount, 0);

  return {
    activePhase,
    totalUnfinishedCards,
    phases,
  };
}

// ── Present 2-Phase Workflow Persistence & Overview (`stage = 'Present'`) ────

export interface PresentHistoryEntry {
  role: 'user' | 'assistant';
  text: string;
  presentPhase1Segments?: EnginePresentPhase1SegmentReport[];
  proposalStatus?: 'pending' | 'approved' | 'declined' | 'stale';
  generatedResult?: {
    proposalId?: string;
    stage?: string;
    status?: 'pending' | 'approved' | 'declined';
    presentWorkflow?: {
      workflowKey: string;
      segmentId: string;
      segmentTitle: string;
      partId: string;
    };
    snapshot?: {
      proposalId?: string;
      after?: unknown;
    };
  };
}

export interface PresentPhaseOverviewCardItem {
  id: string;
  segmentId: string;
  title: string;
  subtitle: string;
  phase: 1 | 2;
  status: 'completed' | 'in_progress' | 'unfinished';
  segmentReport: EnginePresentPhase1SegmentReport;
  allPhase1Segments: EnginePresentPhase1SegmentReport[];
  workflowId?: string;
  proposalId?: string;
}

export interface PresentPhaseOverviewGroup {
  phase: 1 | 2;
  label: string;
  shortLabel: string;
  status: 'completed' | 'in_progress' | 'unfinished' | 'locked';
  totalCount: number;
  completedCount: number;
  unfinishedCount: number;
  cards: PresentPhaseOverviewCardItem[];
}

export interface PresentPhaseOverviewSummary {
  activePhase: 1 | 2;
  totalUnfinishedCards: number;
  phases: PresentPhaseOverviewGroup[];
}

export function hasPresentPhaseArtifacts(
  history: ReadonlyArray<PresentHistoryEntry>,
): boolean {
  return history.some(
    m =>
      (Array.isArray(m.presentPhase1Segments) && m.presentPhase1Segments.length > 0) ||
      Boolean(m.generatedResult?.presentWorkflow),
  );
}

export function presentHistorySignature(
  history: ReadonlyArray<PresentHistoryEntry>,
): string {
  return JSON.stringify(
    history
      .filter(
        m =>
          (Array.isArray(m.presentPhase1Segments) && m.presentPhase1Segments.length > 0) ||
          Boolean(m.generatedResult?.presentWorkflow),
      )
      .map(m => ({
        s: m.presentPhase1Segments ?? null,
        g: m.generatedResult?.presentWorkflow
          ? {
              p: m.generatedResult.proposalId,
              st: m.proposalStatus ?? m.generatedResult.status,
              w: m.generatedResult.presentWorkflow,
            }
          : null,
      })),
  );
}

export async function loadAuraForgePresentState(
  client: any,
  identity: {
    subjectId: string;
    partId: string;
  },
): Promise<AuraForgeAssessmentState> {
  if (!client?.from || !isUuid(identity.subjectId) || !isUuid(identity.partId)) {
    return { workflows: [], reports: [] };
  }
  const [wfRes, repRes] = await Promise.all([
    client
      .from('AuraForge_PhaseWorkflows')
      .select('*')
      .eq('subject_id', identity.subjectId)
      .eq('stage', 'Present')
      .eq('target_id', identity.partId)
      .is('archived_at', null)
      .order('order_index', { ascending: true }),
    client
      .from('AuraForge_PhaseReports')
      .select('*')
      .eq('subject_id', identity.subjectId)
      .eq('stage', 'Present')
      .eq('target_id', identity.partId)
      .order('report_revision', { ascending: true }),
  ]);
  if (wfRes.error || repRes.error) {
    return { workflows: [], reports: [] };
  }
  return {
    workflows: Array.isArray(wfRes.data) ? (wfRes.data as AuraForgePhaseWorkflowRow[]) : [],
    reports: Array.isArray(repRes.data) ? (repRes.data as AuraForgePhaseReportRow[]) : [],
  };
}

export function presentPhaseRowsToHistory(
  state: AuraForgeAssessmentState,
): PresentHistoryEntry[] {
  const liveWorkflows = state.workflows
    .filter(w => !w.archived_at && w.stage === 'Present')
    .sort((a, b) => a.order_index - b.order_index);
  if (liveWorkflows.length === 0) return [];

  const history: PresentHistoryEntry[] = [];
  const segments: EnginePresentPhase1SegmentReport[] = [];
  for (const wf of liveWorkflows) {
    const approvedP1 = wf.id ? approvedReportForWorkflow(state.reports, wf.id, 1) : null;
    const latestP1 = wf.id ? latestReportForWorkflow(state.reports, wf.id, 1) : null;
    const chosen =
      (latestP1 &&
      latestP1.status === 'awaiting_review' &&
      (!approvedP1 || latestP1.report_revision > approvedP1.report_revision)
        ? (latestP1.report as EnginePresentPhase1SegmentReport)
        : null) ??
      (approvedP1?.report as EnginePresentPhase1SegmentReport | undefined) ??
      wf.structure?.segmentReport;
    if (chosen && typeof chosen === 'object' && chosen.title) {
      segments.push({ ...chosen, id: wf.scope_key || chosen.id });
    }
  }
  if (segments.length > 0) {
    history.push({
      role: 'assistant',
      text: formatDeterministicPresentPhase1Bubble(segments),
      presentPhase1Segments: segments,
    });
  }
  for (const wf of liveWorkflows) {
    if (!wf.id) continue;
    const approvedP1 = approvedReportForWorkflow(state.reports, wf.id, 1);
    const segObj =
      (approvedP1?.report as EnginePresentPhase1SegmentReport | undefined) ??
      wf.structure?.segmentReport;
    const segTitle = segObj?.title || wf.title;
    if (approvedP1 || wf.active_phase >= 2) {
      const slideTitles = (segObj?.slideBeats ?? []).map(b => b.title).filter(Boolean);
      history.push({
        role: 'user',
        text: `Approved Segment Storyboard "${segTitle}"${slideTitles.length > 0 ? ` (${slideTitles.join(', ')})` : ''}. Proceed to Phase 2: Present Generation.`,
      });
    }
    const approvedP2 = approvedReportForWorkflow(state.reports, wf.id, 2);
    const latestP2 = latestReportForWorkflow(state.reports, wf.id, 2);
    const effectiveP2 = approvedP2 ?? latestP2;
    const propId = effectiveP2?.proposal_id ?? wf.structure?.phase2ProposalId ?? undefined;
    if (propId) {
      const status = approvedP2
        ? 'approved'
        : latestP2?.status === 'rejected'
          ? 'declined'
          : 'pending';
      history.push({
        role: 'assistant',
        text: `Stored Phase 2 Present generation for Segment "${segTitle}".`,
        proposalStatus: status,
        generatedResult: {
          proposalId: propId,
          stage: 'Present',
          status,
          presentWorkflow: {
            workflowKey: `${wf.target_id}::${wf.scope_key}`,
            segmentId: wf.scope_key,
            segmentTitle: segTitle,
            partId: wf.target_id,
          },
          ...(effectiveP2?.report && typeof effectiveP2.report === 'object'
            ? {
                snapshot: {
                  proposalId: propId,
                  after: effectiveP2.report,
                },
              }
            : {}),
        },
      });
    }
  }
  return history;
}

export async function saveAuraForgePresentFromHistory(
  client: any,
  history: ReadonlyArray<PresentHistoryEntry>,
  identity: {
    subjectId: string;
    partId: string;
    workspaceId?: string | null;
    chatId?: string | null;
  },
  current: AuraForgeAssessmentState,
): Promise<AuraForgeAssessmentState> {
  if (!client?.rpc || !isUuid(identity.subjectId) || !isUuid(identity.partId)) {
    return current;
  }
  const segMap = new Map<string, EnginePresentPhase1SegmentReport>();
  for (const msg of history) {
    for (const seg of msg.presentPhase1Segments ?? []) {
      const key = String(seg.id || `segment-${segMap.size + 1}`).trim();
      const normT = normalizedKey(seg.title);
      for (const [existingK, existingS] of segMap.entries()) {
        if (existingK !== key && normT && normalizedKey(existingS.title) === normT) {
          segMap.delete(existingK);
        }
      }
      segMap.set(key, { ...seg, id: key });
    }
  }
  if (segMap.size === 0) return current;

  const wfPayloads = [...segMap.values()].flatMap((seg, idx) => {
    const stored = current.workflows.find(
      w =>
        !w.archived_at &&
        (w.scope_key === seg.id || normalizedKey(w.title) === normalizedKey(seg.title)),
    );
    const p2Card = [...history]
      .reverse()
      .find(
        m =>
          m.generatedResult?.presentWorkflow &&
          (m.generatedResult.presentWorkflow.segmentId === (stored?.scope_key ?? seg.id) ||
            normalizedKey(m.generatedResult.presentWorkflow.segmentTitle) ===
              normalizedKey(seg.title)),
      );
    const p2PropId =
      p2Card?.generatedResult?.proposalId ?? stored?.structure?.phase2ProposalId ?? null;
    const nextStructure = {
      segmentReport: seg,
      ...(p2PropId ? { phase2ProposalId: p2PropId } : {}),
    };
    const payload: Record<string, unknown> = {
      ...(stored?.id ? { id: stored.id, revision: stored.revision } : {}),
      subject_id: identity.subjectId,
      stage: 'Present',
      target_id: identity.partId,
      scope_key: stored?.scope_key ?? seg.id,
      title: seg.title,
      order_index: stored?.order_index ?? idx,
      active_phase: stored?.active_phase ?? 1,
      workflow_status: stored?.workflow_status ?? 'awaiting_review',
      structure: nextStructure,
      workspace_id: isUuid(identity.workspaceId) ? identity.workspaceId : null,
      chat_id: isUuid(identity.chatId) ? identity.chatId : null,
      archived_at: null,
    };
    if (
      stored?.id &&
      stored.title === payload.title &&
      stored.order_index === payload.order_index &&
      canonicalJson(stored.structure) === canonicalJson(nextStructure) &&
      !stored.archived_at
    ) {
      return [];
    }
    return [payload];
  });

  let workflows = [...current.workflows];
  let reports = [...current.reports];

  try {
    if (wfPayloads.length > 0) {
      const { data: syncedWfs, error: wfErr } = await client.rpc('auraforge_phase_workflows_sync', {
        p_rows: wfPayloads,
      });
      if (!wfErr && Array.isArray(syncedWfs)) {
        const byId = new Map(workflows.map(w => [w.id, w]));
        for (const row of syncedWfs as AuraForgePhaseWorkflowRow[]) {
          if (row.id) byId.set(row.id, row);
        }
        workflows = [...byId.values()];
      }
    }

    for (const seg of segMap.values()) {
      const wf = workflows.find(
        w =>
          !w.archived_at &&
          (w.scope_key === seg.id || normalizedKey(w.title) === normalizedKey(seg.title)),
      );
      if (!wf?.id) continue;
      const latestP1 = latestReportForWorkflow(reports, wf.id, 1);
      if (!latestP1 || canonicalJson(latestP1.report) !== canonicalJson(seg)) {
        const { data: repRow, error: repErr } = await client.rpc('auraforge_phase_report_upsert', {
          p_workflow_id: wf.id,
          p_phase: 1,
          p_report_kind: 'segment',
          p_report: seg,
          p_unit_key: '',
          p_edit_in_place: true,
        });
        if (!repErr && repRow && typeof repRow === 'object' && (repRow as any).id) {
          reports = [
            ...reports.filter(r => r.id !== (repRow as AuraForgePhaseReportRow).id),
            repRow as AuraForgePhaseReportRow,
          ];
        }
      }

      const p2Card = [...history]
        .reverse()
        .find(
          m =>
            m.generatedResult?.presentWorkflow &&
            (m.generatedResult.presentWorkflow.segmentId === wf.scope_key ||
              normalizedKey(m.generatedResult.presentWorkflow.segmentTitle) ===
                normalizedKey(seg.title)),
        );
      const p2After = p2Card?.generatedResult?.snapshot?.after;
      const p2PropId = p2Card?.generatedResult?.proposalId ?? null;
      const approvedP1 = approvedReportForWorkflow(reports, wf.id, 1);
      if (p2After && typeof p2After === 'object' && p2PropId) {
        const existingP2 = reports.find(
          r => r.workflow_id === wf.id && r.phase === 2 && r.proposal_id === p2PropId,
        );
        if (!existingP2) {
          const { data: p2Row, error: p2Err } = await client.rpc('auraforge_phase_report_upsert', {
            p_workflow_id: wf.id,
            p_phase: 2,
            p_report_kind: 'phase_2',
            p_report: p2After,
            p_unit_key: '',
            p_parent_report_id: approvedP1?.id ?? null,
            p_proposal_id: p2PropId,
            p_edit_in_place: true,
          });
          if (!p2Err && p2Row && typeof p2Row === 'object' && (p2Row as any).id) {
            reports = [
              ...reports.filter(r => r.id !== (p2Row as AuraForgePhaseReportRow).id),
              p2Row as AuraForgePhaseReportRow,
            ];
          }
        }
      }
    }
  } catch {
    // Gracefully keep local state if AuraForge_Phase* SQL tables/RPCs are unavailable.
  }

  return { workflows, reports };
}

export async function decideAuraForgePresentReport(
  client: any,
  identity: {
    subjectId: string;
    partId: string;
    workspaceId?: string | null;
    chatId?: string | null;
  },
  current: AuraForgeAssessmentState,
  input: {
    phase: 1 | 2;
    decision: 'approved' | 'rejected';
    segment: EnginePresentPhase1SegmentReport;
    allSegments: EnginePresentPhase1SegmentReport[];
    phase2Presentation?: unknown;
    proposalId?: string | null;
  },
): Promise<AuraForgeAssessmentState> {
  let working = current;
  if (!isUuid(identity.subjectId) || !isUuid(identity.partId) || !client?.rpc) {
    return working;
  }
  const syntheticHistory: PresentHistoryEntry[] = [
    {
      role: 'assistant',
      text: '',
      presentPhase1Segments:
        input.allSegments && input.allSegments.length > 0 ? input.allSegments : [input.segment],
    },
    ...(input.phase === 2 &&
    input.proposalId &&
    input.phase2Presentation &&
    typeof input.phase2Presentation === 'object'
      ? [
          {
            role: 'assistant' as const,
            text: '',
            proposalStatus: 'pending' as const,
            generatedResult: {
              proposalId: input.proposalId,
              stage: 'Present',
              status: 'pending' as const,
              presentWorkflow: {
                workflowKey: `${identity.partId}::${input.segment.id}`,
                segmentId: input.segment.id,
                segmentTitle: input.segment.title,
                partId: identity.partId,
              },
              snapshot: {
                proposalId: input.proposalId,
                after: input.phase2Presentation,
              },
            },
          },
        ]
      : []),
  ];
  working = await saveAuraForgePresentFromHistory(client, syntheticHistory, identity, working);
  const wf = working.workflows.find(
    w =>
      !w.archived_at &&
      (w.scope_key === input.segment.id ||
        normalizedKey(w.title) === normalizedKey(input.segment.title)),
  );
  if (!wf?.id) return working;

  const cleanProposalId = input.proposalId ?? null;
  const targetReport =
    input.phase === 2 && cleanProposalId
      ? working.reports.find(
          r =>
            r.workflow_id === wf.id &&
            r.phase === 2 &&
            (r.proposal_id === cleanProposalId ||
              r.proposal_id?.split(':')[0] === cleanProposalId.split(':')[0]),
        ) ?? latestReportForWorkflow(working.reports, wf.id, 2)
      : latestReportForWorkflow(working.reports, wf.id, 1);

  if (!targetReport?.id) return working;

  try {
    const { data, error } = await client.rpc('auraforge_phase_report_decide', {
      p_report_id: targetReport.id,
      p_expected_hash: targetReport.report_hash ?? null,
      p_decision: input.decision,
      p_note: null,
    });
    if (!error && data?.report) {
      const decidedRow = data.report as AuraForgePhaseReportRow;
      const bumpedWorkflow = data.idempotent !== true && input.decision === 'approved';
      working = {
        workflows: working.workflows.map(w =>
          w.id === wf.id
            ? {
                ...w,
                active_phase: input.phase === 1 && input.decision === 'approved' ? 2 : w.active_phase,
                workflow_status:
                  input.decision === 'approved'
                    ? input.phase === 2
                      ? 'completed'
                      : 'in_progress'
                    : w.workflow_status,
                ...(bumpedWorkflow ? { revision: (w.revision ?? 1) + 1 } : {}),
              }
            : w,
        ),
        reports: [...working.reports.filter(r => r.id !== decidedRow.id), decidedRow],
      };
    }
  } catch {
    // Keep optimistic local state if RPC is unavailable.
  }
  return working;
}

export function buildPresentPhaseOverview(
  history: ReadonlyArray<PresentHistoryEntry>,
  state: AuraForgeAssessmentState,
  liveObjectives?: ReadonlyArray<{ id?: string; title?: string; contents?: any }> | null,
): PresentPhaseOverviewSummary {
  const segMap = new Map<string, EnginePresentPhase1SegmentReport>();
  const approvedKeys = new Set<string>();
  const p2StartedKeys = new Set<string>();
  const p2CompletedKeys = new Set<string>();
  const p2ProposalByKey = new Map<string, string>();

  for (const msg of history) {
    if (msg.role === 'user') {
      const m = String(msg.text ?? '').match(
        /\bApproved\s+Segment\s+Storyboard\s+"([^"]+)"[\s\S]*?\bPhase\s*2\b/i,
      );
      if (m?.[1]?.trim()) {
        const normT = normalizedKey(m[1]);
        for (const [k, s] of segMap.entries()) {
          if (normalizedKey(s.title) === normT) {
            approvedKeys.add(k);
            p2StartedKeys.add(k);
          }
        }
      }
      continue;
    }
    for (const seg of msg.presentPhase1Segments ?? []) {
      const key = String(seg.id || `segment-${segMap.size + 1}`).trim();
      segMap.set(key, { ...seg, id: key });
    }
    const wfMeta = msg.generatedResult?.presentWorkflow;
    if (wfMeta) {
      const matched = [...segMap.entries()].find(
        ([k, s]) =>
          k === wfMeta.segmentId || normalizedKey(s.title) === normalizedKey(wfMeta.segmentTitle),
      );
      const key = matched?.[0] ?? wfMeta.segmentId;
      if (key) {
        approvedKeys.add(key);
        p2StartedKeys.add(key);
        if (msg.generatedResult?.proposalId) {
          p2ProposalByKey.set(key, msg.generatedResult.proposalId);
        }
        if (msg.proposalStatus === 'approved' || msg.generatedResult?.status === 'approved') {
          p2CompletedKeys.add(key);
        }
      }
    }
  }

  const liveWorkflows = state.workflows
    .filter(w => !w.archived_at && w.stage === 'Present')
    .sort((a, b) => a.order_index - b.order_index);
  for (const wf of liveWorkflows) {
    const approvedP1 = wf.id ? approvedReportForWorkflow(state.reports, wf.id, 1) : null;
    const latestP1 = wf.id ? latestReportForWorkflow(state.reports, wf.id, 1) : null;
    const payload =
      (latestP1 && latestP1.status === 'awaiting_review'
        ? (latestP1.report as EnginePresentPhase1SegmentReport)
        : null) ??
      (approvedP1?.report as EnginePresentPhase1SegmentReport | undefined) ??
      wf.structure?.segmentReport;
    if (payload && payload.title && !segMap.has(wf.scope_key)) {
      segMap.set(wf.scope_key, { ...payload, id: wf.scope_key });
    }
    if (approvedP1) approvedKeys.add(wf.scope_key);
    if (wf.id) {
      const approvedP2 = approvedReportForWorkflow(state.reports, wf.id, 2);
      const latestP2 = latestReportForWorkflow(state.reports, wf.id, 2);
      if (latestP2 && latestP2.status !== 'rejected') {
        p2StartedKeys.add(wf.scope_key);
        if (latestP2.proposal_id) p2ProposalByKey.set(wf.scope_key, latestP2.proposal_id);
      }
      if (approvedP2) {
        approvedKeys.add(wf.scope_key);
        p2CompletedKeys.add(wf.scope_key);
      }
    }
  }

  // Check live saved Aura_Segments.presentation content
  for (const [key, seg] of segMap.entries()) {
    const liveSeg = (liveObjectives ?? []).find(
      o => o?.id === key || normalizedKey(o?.title) === normalizedKey(seg.title),
    );
    const c = liveSeg?.contents;
    if (
      c &&
      typeof c === 'object' &&
      ((Array.isArray(c.notes) && c.notes.length > 0) ||
        (Array.isArray(c.images) && c.images.length > 0) ||
        (Array.isArray(c.videos) && c.videos.length > 0) ||
        (Array.isArray(c.embeds) && c.embeds.length > 0) ||
        (Array.isArray(c.practiceQuestions) && c.practiceQuestions.length > 0))
    ) {
      approvedKeys.add(key);
      p2CompletedKeys.add(key);
    }
  }

  const allSegments = [...segMap.values()];
  const phase1Cards: PresentPhaseOverviewCardItem[] = allSegments.map((seg, idx) => {
    const wf = liveWorkflows.find(
      w => w.scope_key === seg.id || normalizedKey(w.title) === normalizedKey(seg.title),
    );
    const isApproved = approvedKeys.has(seg.id);
    return {
      id: `pp1-${seg.id || idx}`,
      segmentId: seg.id,
      title: seg.title,
      subtitle: `${seg.slideBeats.length} slide(s) · ${seg.recommendedCheckpointCount} checkpoint(s)`,
      phase: 1,
      status: isApproved ? 'completed' : 'in_progress',
      segmentReport: seg,
      allPhase1Segments: allSegments,
      ...(wf?.id ? { workflowId: wf.id } : {}),
    };
  });

  const phase2Segments = allSegments.filter(
    s => approvedKeys.has(s.id) || p2StartedKeys.has(s.id) || p2CompletedKeys.has(s.id),
  );
  const phase2Cards: PresentPhaseOverviewCardItem[] = phase2Segments.map((seg, idx) => {
    const wf = liveWorkflows.find(
      w => w.scope_key === seg.id || normalizedKey(w.title) === normalizedKey(seg.title),
    );
    const done = p2CompletedKeys.has(seg.id);
    const started = p2StartedKeys.has(seg.id);
    const propId = p2ProposalByKey.get(seg.id);
    return {
      id: `pp2-${seg.id || idx}`,
      segmentId: seg.id,
      title: seg.title,
      subtitle: done
        ? 'Saved to Segment Presentation'
        : started
          ? 'Presentation awaiting approval'
          : 'Ready for Phase 2 Slide Generation',
      phase: 2,
      status: done ? 'completed' : started ? 'in_progress' : 'unfinished',
      segmentReport: seg,
      allPhase1Segments: allSegments,
      ...(wf?.id ? { workflowId: wf.id } : {}),
      ...(propId ? { proposalId: propId } : {}),
    };
  });

  const makeGroup = (
    phase: 1 | 2,
    label: string,
    shortLabel: string,
    cards: PresentPhaseOverviewCardItem[],
    unlocked: boolean,
  ): PresentPhaseOverviewGroup => {
    const totalCount = cards.length;
    const completedCount = cards.filter(c => c.status === 'completed').length;
    const unfinishedCount = totalCount - completedCount;
    let status: PresentPhaseOverviewGroup['status'] = 'locked';
    if (totalCount > 0) {
      status =
        completedCount === totalCount
          ? 'completed'
          : completedCount > 0 || cards.some(c => c.status === 'in_progress')
            ? 'in_progress'
            : 'unfinished';
    } else if (unlocked) {
      status = 'unfinished';
    }
    return { phase, label, shortLabel, status, totalCount, completedCount, unfinishedCount, cards };
  };

  const phases: PresentPhaseOverviewGroup[] = [
    makeGroup(1, 'Phase 1: Segment Storyboards', 'P1', phase1Cards, true),
    makeGroup(
      2,
      'Phase 2: Presentation Generation',
      'P2',
      phase2Cards,
      phase1Cards.some(c => c.status === 'completed'),
    ),
  ];
  const activePhase: 1 | 2 = phase2Cards.length > 0 ? 2 : 1;
  return {
    activePhase,
    totalUnfinishedCards: phases.reduce((sum, g) => sum + g.unfinishedCount, 0),
    phases,
  };
}

// ── Lesson 2-Phase Workflow Persistence & Overview (`stage = 'Lesson'`) ─────

export interface LessonHistoryEntry {
  role: 'user' | 'assistant';
  text: string;
  lessonPhase1Report?: EngineLessonPhase1Report;
  proposalStatus?: 'pending' | 'approved' | 'declined' | 'stale';
  generatedResult?: {
    proposalId?: string;
    stage?: string;
    status?: string;
    lessonWorkflow?: {
      workflowKey: string;
      partId: string;
      partTitle: string;
    };
    snapshot?: {
      proposalId?: string;
      after?: unknown;
    };
  };
}

export interface LessonPhaseOverviewCardItem {
  id: string;
  partId: string;
  title: string;
  subtitle: string;
  phase: 1 | 2;
  status: 'unfinished' | 'in_progress' | 'completed';
  lessonReport: EngineLessonPhase1Report;
  workflowId?: string;
  proposalId?: string;
}

export interface LessonPhaseOverviewGroup {
  phase: 1 | 2;
  label: string;
  shortLabel: string;
  status: 'completed' | 'in_progress' | 'unfinished' | 'locked';
  totalCount: number;
  completedCount: number;
  unfinishedCount: number;
  cards: LessonPhaseOverviewCardItem[];
}

export interface LessonPhaseOverviewSummary {
  activePhase: 1 | 2;
  totalUnfinishedCards: number;
  phases: LessonPhaseOverviewGroup[];
}

export function hasLessonPhaseArtifacts(
  history: ReadonlyArray<LessonHistoryEntry>,
): boolean {
  return history.some(
    m => Boolean(m.lessonPhase1Report) || Boolean(m.generatedResult?.lessonWorkflow),
  );
}

export function lessonHistorySignature(
  history: ReadonlyArray<LessonHistoryEntry>,
): string {
  return JSON.stringify(
    history
      .filter(m => Boolean(m.lessonPhase1Report) || Boolean(m.generatedResult?.lessonWorkflow))
      .map(m => ({
        r: m.role,
        p: m.lessonPhase1Report
          ? `${m.lessonPhase1Report.partId}:${m.lessonPhase1Report.videoPlans?.length ?? 0}:${m.lessonPhase1Report.recommendedPracticeQuestionCount}`
          : '',
        g: m.generatedResult?.lessonWorkflow
          ? `${m.generatedResult.proposalId}:${m.generatedResult.status}`
          : '',
      })),
  );
}

export async function loadAuraForgeLessonState(
  client: any,
  identity: {
    subjectId: string;
    partId: string;
  },
): Promise<AuraForgeAssessmentState> {
  const { subjectId, partId } = identity;
  if (!client?.from || !isUuid(subjectId) || !isUuid(partId)) {
    return { workflows: [], reports: [] };
  }
  try {
    const [wfRes, repRes] = await Promise.all([
      client
        .from('AuraForge_PhaseWorkflows')
        .select('*')
        .eq('subject_id', subjectId)
        .eq('stage', 'Lesson')
        .eq('target_id', partId)
        .is('archived_at', null)
        .order('order_index', { ascending: true }),
      client
        .from('AuraForge_PhaseReports')
        .select('*')
        .eq('subject_id', subjectId)
        .eq('stage', 'Lesson')
        .eq('target_id', partId)
        .order('report_revision', { ascending: false }),
    ]);
    return {
      workflows: Array.isArray(wfRes?.data) ? (wfRes.data as AuraForgePhaseWorkflowRow[]) : [],
      reports: Array.isArray(repRes?.data) ? (repRes.data as AuraForgePhaseReportRow[]) : [],
    };
  } catch {
    return { workflows: [], reports: [] };
  }
}

export function lessonPhaseRowsToHistory(
  state: AuraForgeAssessmentState,
): LessonHistoryEntry[] {
  const liveWorkflows = state.workflows
    .filter(w => !w.archived_at && w.stage === 'Lesson')
    .sort((a, b) => a.order_index - b.order_index);
  if (liveWorkflows.length === 0) return [];

  const wf = liveWorkflows[0];
  const wfReports = state.reports.filter(r => r.workflow_id === wf.id);
  const latestP1 = wfReports.find(r => r.phase === 1 && r.status !== 'stale');
  const approvedP1 = wfReports.find(r => r.phase === 1 && r.status === 'approved');
  const rep =
    (latestP1?.report && typeof latestP1.report === 'object'
      ? (latestP1.report as EngineLessonPhase1Report)
      : undefined) ??
    (approvedP1?.report as EngineLessonPhase1Report | undefined) ??
    wf.structure?.lessonReport;
  if (!rep) return [];

  const history: LessonHistoryEntry[] = [
    {
      role: 'assistant',
      text: formatDeterministicLessonPhase1Bubble(rep),
      lessonPhase1Report: rep,
    },
  ];

  const approvedP2 = wfReports.find(r => r.phase === 2 && r.status === 'approved');
  if (approvedP1 || wf.active_phase >= 2 || wf.workflow_status === 'completed') {
    history.push({
      role: 'user',
      text: `Approved Lesson Blueprint "${rep.partTitle}". Proceed to Phase 2: Lesson Generation.`,
    });
  }
  if (approvedP2) {
    const p2Payload = approvedP2.report as Record<string, any> | undefined;
    const p2After = p2Payload?.lesson ?? p2Payload?.after ?? null;
    history.push({
      role: 'assistant',
      text: `Stored Phase 2 Lesson generation for "${rep.partTitle}".`,
      proposalStatus: 'approved',
      generatedResult: {
        proposalId: approvedP2.proposal_id || wf.structure?.phase2ProposalId || `lesson-p2-${wf.id}`,
        stage: 'Lesson',
        status: 'approved',
        lessonWorkflow: {
          workflowKey: `${wf.target_id}::default`,
          partId: wf.target_id,
          partTitle: rep.partTitle,
        },
        ...(p2After
          ? {
              snapshot: {
                proposalId: approvedP2.proposal_id || `lesson-p2-${wf.id}`,
                after: p2After,
              },
            }
          : {}),
      },
    });
  }
  return history;
}

export async function saveAuraForgeLessonFromHistory(
  client: any,
  history: ReadonlyArray<LessonHistoryEntry>,
  identity: {
    subjectId: string;
    partId: string;
    workspaceId?: string | null;
    chatId?: string | null;
  },
  currentState: AuraForgeAssessmentState,
): Promise<AuraForgeAssessmentState> {
  if (!client?.rpc || !isUuid(identity.subjectId) || !isUuid(identity.partId)) {
    return currentState;
  }
  let latestReport: EngineLessonPhase1Report | null = null;
  let p1Approved = false;
  for (const msg of history) {
    if (msg.lessonPhase1Report) {
      latestReport = msg.lessonPhase1Report;
    }
    if (
      msg.role === 'user' &&
      /\bApproved\s+Lesson\s+Blueprint\b/i.test(msg.text)
    ) {
      p1Approved = true;
    }
    if (msg.generatedResult?.lessonWorkflow) {
      p1Approved = true;
    }
  }
  if (!latestReport) return currentState;

  const stored = currentState.workflows.find(
    w => !w.archived_at && w.stage === 'Lesson' && w.target_id === identity.partId,
  );
  const p2Card = [...history]
    .reverse()
    .find(
      m =>
        m.generatedResult?.lessonWorkflow &&
        m.generatedResult.lessonWorkflow.partId === identity.partId,
    )?.generatedResult;
  const p2Approved = p2Card?.status === 'approved';
  const activePhase: 1 | 2 =
    p1Approved || p2Card || (stored?.active_phase ?? 1) >= 2 ? 2 : 1;
  const workflowStatus: AuraForgePhaseWorkflowRow['workflow_status'] = p2Approved
    ? 'completed'
    : p2Card
      ? 'awaiting_review'
      : activePhase === 2
        ? 'in_progress'
        : 'awaiting_review';

  const wfPayload = [
    {
      ...(stored?.id ? { id: stored.id, revision: stored.revision ?? 1 } : {}),
      subject_id: identity.subjectId,
      stage: 'Lesson',
      target_id: identity.partId,
      scope_key: 'default',
      title: latestReport.partTitle,
      order_index: 0,
      active_phase: activePhase,
      workflow_status: workflowStatus,
      structure: {
        lessonReport: latestReport,
        phase2ProposalId: p2Card?.proposalId ?? stored?.structure?.phase2ProposalId ?? null,
      },
      workspace_id: isUuid(identity.workspaceId) ? identity.workspaceId : null,
      chat_id: isUuid(identity.chatId) ? identity.chatId : null,
    },
  ];

  try {
    const wfRes = await client.rpc('auraforge_phase_workflows_sync', { p_rows: wfPayload });
    const savedWorkflows: AuraForgePhaseWorkflowRow[] = Array.isArray(wfRes?.data)
      ? (wfRes.data as AuraForgePhaseWorkflowRow[])
      : currentState.workflows;
    const wf = savedWorkflows[0];
    const nextReports = [...currentState.reports];
    const putReport = (row: AuraForgePhaseReportRow) => {
      const idx = nextReports.findIndex(r => r.id === row.id);
      if (idx >= 0) nextReports[idx] = row;
      else nextReports.unshift(row);
    };

    if (wf?.id) {
      const existingP1 = nextReports.find(
        r => r.workflow_id === wf.id && r.phase === 1 && r.status !== 'stale',
      );
      const nextJsonStr = JSON.stringify(latestReport);
      const prevJsonStr = existingP1 ? JSON.stringify(existingP1.report) : '';
      if (!existingP1 || (existingP1.status === 'awaiting_review' && nextJsonStr !== prevJsonStr)) {
        const upRes = await client.rpc('auraforge_phase_report_upsert', {
          p_workflow_id: wf.id,
          p_phase: 1,
          p_report_kind: 'lesson_phase1_blueprint',
          p_report: latestReport,
          p_unit_key: '',
          p_proposal_id: null,
          p_feedback_entry: null,
        });
        if (upRes?.data && typeof upRes.data === 'object') {
          putReport(upRes.data as AuraForgePhaseReportRow);
        }
      }

      if (p2Card?.snapshot?.after) {
        const existingP2 = nextReports.find(
          r => r.workflow_id === wf.id && r.phase === 2 && r.status !== 'stale',
        );
        if (!existingP2 || existingP2.proposal_id !== p2Card.proposalId) {
          const up2 = await client.rpc('auraforge_phase_report_upsert', {
            p_workflow_id: wf.id,
            p_phase: 2,
            p_report_kind: 'lesson_phase2_generation',
            p_report: {
              partId: wf.target_id,
              partTitle: latestReport.partTitle,
              lesson: p2Card.snapshot.after,
            },
            p_unit_key: '',
            p_proposal_id: p2Card.proposalId ?? null,
            p_feedback_entry: null,
          });
          if (up2?.data && typeof up2.data === 'object') {
            putReport(up2.data as AuraForgePhaseReportRow);
          }
        }
      }
    }
    return { workflows: savedWorkflows, reports: nextReports };
  } catch {
    return currentState;
  }
}

export async function decideAuraForgeLessonReport(
  client: any,
  identity: {
    subjectId: string;
    partId: string;
    workspaceId?: string | null;
    chatId?: string | null;
  },
  currentState: AuraForgeAssessmentState,
  input: {
    phase: 1 | 2;
    decision: 'approved' | 'rejected';
    report: EngineLessonPhase1Report;
    proposalId?: string | null;
    phase2Lesson?: unknown;
  },
): Promise<AuraForgeAssessmentState> {
  const syntheticHistory: LessonHistoryEntry[] = [
    { role: 'assistant', text: '', lessonPhase1Report: input.report },
    ...(input.phase === 2 && input.phase2Lesson && typeof input.phase2Lesson === 'object'
      ? [
          {
            role: 'assistant' as const,
            text: '',
            proposalStatus: input.decision === 'approved' ? ('approved' as const) : ('declined' as const),
            generatedResult: {
              proposalId: input.proposalId || `lesson-p2-${input.report.partId}`,
              stage: 'Lesson',
              status: input.decision === 'approved' ? 'approved' : 'declined',
              lessonWorkflow: {
                workflowKey: `${identity.partId}::default`,
                partId: identity.partId,
                partTitle: input.report.partTitle,
              },
              snapshot: {
                proposalId: input.proposalId || `lesson-p2-${input.report.partId}`,
                after: input.phase2Lesson,
              },
            },
          },
        ]
      : []),
  ];

  const working = await saveAuraForgeLessonFromHistory(
    client,
    syntheticHistory,
    identity,
    currentState,
  );
  const wf = working.workflows.find(
    w => !w.archived_at && w.stage === 'Lesson' && w.target_id === identity.partId,
  );
  if (!wf?.id || !client?.rpc) return working;
  const targetReport = working.reports.find(
    r => r.workflow_id === wf.id && r.phase === input.phase && r.status !== 'stale',
  );
  if (!targetReport?.id) return working;

  try {
    const decRes = await client.rpc('auraforge_phase_report_decide', {
      p_report_id: targetReport.id,
      p_decision: input.decision,
      p_decision_note: null,
      p_proposal_id: input.proposalId ?? targetReport.proposal_id ?? null,
    });
    const updatedReport = (decRes?.data?.report ?? null) as AuraForgePhaseReportRow | null;
    const didMutateWorkflow =
      input.decision === 'approved' && decRes?.data?.idempotent !== true;
    return {
      workflows: working.workflows.map(w =>
        w.id === wf.id
          ? {
              ...w,
              active_phase:
                input.phase === 1 && input.decision === 'approved' ? 2 : w.active_phase,
              workflow_status:
                input.phase === 2 && input.decision === 'approved'
                  ? 'completed'
                  : input.decision === 'rejected'
                    ? 'paused'
                    : 'in_progress',
              revision: didMutateWorkflow ? (w.revision ?? 1) + 1 : w.revision,
            }
          : w,
      ),
      reports: updatedReport
        ? working.reports.map(r => (r.id === updatedReport.id ? updatedReport : r))
        : working.reports,
    };
  } catch {
    return working;
  }
}

export async function deleteAuraForgeLessonPhaseCard(
  client: any,
  state: AuraForgeAssessmentState,
  card: Pick<LessonPhaseOverviewCardItem, 'id' | 'partId' | 'title' | 'phase' | 'workflowId'>,
): Promise<AuraForgeAssessmentState> {
  const wf = state.workflows.find(
    w =>
      !w.archived_at &&
      w.stage === 'Lesson' &&
      ((card.workflowId && w.id === card.workflowId) || w.target_id === card.partId),
  );
  if (wf?.id && client?.rpc) {
    try {
      await client.rpc('auraforge_phase_delete', {
        p_workflow_id: wf.id,
        p_phase: card.phase,
        p_unit_key: '',
      });
    } catch {
      // Ignore if RPC not yet deployed.
    }
  }
  if (card.phase === 1) {
    return {
      workflows: state.workflows.filter(w => w.id !== wf?.id && w.target_id !== card.partId),
      reports: state.reports.filter(r => r.workflow_id !== wf?.id),
    };
  }
  return {
    workflows: state.workflows.map(w =>
      w.id === wf?.id
        ? {
            ...w,
            active_phase: 2,
            workflow_status: 'in_progress',
            revision: (w.revision ?? 1) + 1,
          }
        : w,
    ),
    reports: state.reports.filter(r => !(r.workflow_id === wf?.id && r.phase >= 2)),
  };
}

export function buildLessonPhaseOverview(
  history: ReadonlyArray<LessonHistoryEntry>,
  state: AuraForgeAssessmentState,
  existingLessonContents?: Record<string, any> | null,
): LessonPhaseOverviewSummary {
  let latestReport: EngineLessonPhase1Report | null = null;
  let p1Approved = false;
  let p2Started = false;
  let p2Completed = false;
  let p2ProposalId: string | undefined;

  for (const msg of history) {
    if (msg.lessonPhase1Report) {
      latestReport = msg.lessonPhase1Report;
    }
    if (msg.role === 'user' && /\bApproved\s+Lesson\s+Blueprint\b/i.test(msg.text)) {
      p1Approved = true;
    }
    if (msg.generatedResult?.lessonWorkflow) {
      p1Approved = true;
      p2Started = true;
      if (msg.generatedResult.proposalId) p2ProposalId = msg.generatedResult.proposalId;
      if (msg.generatedResult.status === 'approved' || msg.proposalStatus === 'approved') {
        p2Completed = true;
      }
    }
  }

  const wf = state.workflows.find(w => !w.archived_at && w.stage === 'Lesson');
  if (wf) {
    const wfReports = state.reports.filter(r => r.workflow_id === wf.id);
    const latestP1 = wfReports.find(r => r.phase === 1 && r.status !== 'stale');
    const approvedP1 = wfReports.find(r => r.phase === 1 && r.status === 'approved');
    const approvedP2 = wfReports.find(r => r.phase === 2 && r.status === 'approved');
    const pendingP2 = wfReports.find(r => r.phase === 2 && r.status === 'awaiting_review');
    const rep =
      (latestP1?.report && typeof latestP1.report === 'object'
        ? (latestP1.report as EngineLessonPhase1Report)
        : undefined) ??
      (approvedP1?.report as EngineLessonPhase1Report | undefined) ??
      wf.structure?.lessonReport;
    if (rep && !latestReport) latestReport = rep;
    if (approvedP1 || wf.active_phase >= 2 || wf.workflow_status === 'completed') {
      p1Approved = true;
    }
    if (pendingP2 || wf.structure?.phase2ProposalId) {
      p2Started = true;
      const propId = pendingP2?.proposal_id ?? wf.structure?.phase2ProposalId;
      if (propId) p2ProposalId = propId;
    }
    if (approvedP2 || wf.workflow_status === 'completed') {
      p2Started = true;
      p2Completed = true;
    }
  }

  if (latestReport && existingLessonContents && typeof existingLessonContents === 'object') {
    const hasSavedLessonArtifacts =
      (Array.isArray(existingLessonContents.videos) &&
        existingLessonContents.videos.some((v: any) => Array.isArray(v?.questions) && v.questions.length > 0)) ||
      (Array.isArray(existingLessonContents.read) && existingLessonContents.read.length > 0) ||
      (Array.isArray(existingLessonContents.embed) && existingLessonContents.embed.length > 0) ||
      (Array.isArray(existingLessonContents.practiceQuestions) &&
        existingLessonContents.practiceQuestions.length > 0);
    if (hasSavedLessonArtifacts && p1Approved) {
      p2Completed = true;
    }
  }

  const phase1Cards: LessonPhaseOverviewCardItem[] = latestReport
    ? [
        {
          id: `lp1-${latestReport.partId}`,
          partId: latestReport.partId,
          title: latestReport.partTitle,
          subtitle: `${latestReport.videoPlans.length} Video${latestReport.videoPlans.length === 1 ? '' : 's'} · ${latestReport.mediaPlan.length} Media Specs · ${latestReport.recommendedPracticeQuestionCount} Practice Qs`,
          phase: 1,
          status: p1Approved ? 'completed' : 'unfinished',
          lessonReport: latestReport,
          ...(wf?.id ? { workflowId: wf.id } : {}),
        },
      ]
    : [];

  const phase2Cards: LessonPhaseOverviewCardItem[] =
    latestReport && p1Approved
      ? [
          {
            id: `lp2-${latestReport.partId}`,
            partId: latestReport.partId,
            title: latestReport.partTitle,
            subtitle: p2Completed
              ? 'Saved to Topic Lesson'
              : p2Started
                ? 'Lesson awaiting approval'
                : 'Ready for Phase 2 Lesson Generation',
            phase: 2,
            status: p2Completed ? 'completed' : p2Started ? 'in_progress' : 'unfinished',
            lessonReport: latestReport,
            ...(wf?.id ? { workflowId: wf.id } : {}),
            ...(p2ProposalId ? { proposalId: p2ProposalId } : {}),
          },
        ]
      : [];

  const makeGroup = (
    phase: 1 | 2,
    label: string,
    shortLabel: string,
    cards: LessonPhaseOverviewCardItem[],
    unlocked: boolean,
  ): LessonPhaseOverviewGroup => {
    const totalCount = cards.length;
    const completedCount = cards.filter(c => c.status === 'completed').length;
    const unfinishedCount = totalCount - completedCount;
    let status: LessonPhaseOverviewGroup['status'] = 'locked';
    if (totalCount > 0) {
      status =
        completedCount === totalCount
          ? 'completed'
          : completedCount > 0 || cards.some(c => c.status === 'in_progress')
            ? 'in_progress'
            : 'unfinished';
    } else if (unlocked) {
      status = 'unfinished';
    }
    return { phase, label, shortLabel, status, totalCount, completedCount, unfinishedCount, cards };
  };

  const phases: LessonPhaseOverviewGroup[] = [
    makeGroup(1, 'Phase 1: Lesson Blueprint', 'P1', phase1Cards, true),
    makeGroup(2, 'Phase 2: Lesson Generation', 'P2', phase2Cards, p1Approved),
  ];
  const activePhase: 1 | 2 = phase2Cards.length > 0 ? 2 : 1;
  return {
    activePhase,
    totalUnfinishedCards: phases.reduce((sum, g) => sum + g.unfinishedCount, 0),
    phases,
  };
}
