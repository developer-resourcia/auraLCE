import {
  isOutlinePhase4ReportComplete,
  isOutlinePhase5ReportComplete,
  matchesFocusedOutlineDomain,
  type EngineOutlinePhase1DomainReport,
  type EngineOutlinePhase2AReport,
  type EngineOutlinePhase2BReport,
  type EngineOutlinePhase3Report,
  type EngineOutlinePhase4Report,
  type EngineOutlinePhase5Report,
  type OutlinePhaseOverviewCardItem,
  type OutlinePhaseOverviewSummary,
} from './engineRequestHandler';
import { isUuid } from './engineChats';
import { normalizeEngineOutline } from './engineValidation';

type OutlineReportPayload = Record<string, unknown> | unknown[];

export type OutlinePlanStatus =
  | 'not_started'
  | 'in_progress'
  | 'awaiting_review'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type OutlineWorkflowPhaseStatus =
  | 'not_started'
  | 'ready'
  | 'running'
  | 'paused'
  | 'awaiting_review'
  | 'approved'
  | 'completed'
  | 'failed'
  | 'rejected'
  | 'superseded';

export interface OutlineWorkflowPhase<T = unknown> {
  status: OutlineWorkflowPhaseStatus;
  report?: T | null;
  proposalId?: string | null;
  error?: string | null;
}

export interface OutlineDomainRow {
  id?: string;
  subject_id: string;
  source_id: string;
  domain_key: string;
  title: string;
  order_index: number;
  domain_report: EngineOutlinePhase1DomainReport;
  proposed_unit_map: Array<{ unit_id: string; title: string }>;
  status: OutlinePlanStatus;
  revision?: number;
  archived_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface OutlineUnitRow {
  id?: string;
  domain_id: string;
  unit_key: string;
  title: string;
  order_index: number;
  unit_report: EngineOutlinePhase2BReport;
  chapter_map: EngineOutlinePhase2BReport['chapters'];
  status: OutlinePlanStatus;
  revision?: number;
  archived_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface OutlineWorkflowRow {
  id?: string;
  unit_id: string;
  workspace_id: string | null;
  chat_id: string | null;
  active_phase: 3 | 4 | 5 | 6;
  workflow_status:
    | 'not_started'
    | 'running'
    | 'paused'
    | 'awaiting_review'
    | 'completed'
    | 'failed'
    | 'cancelled'
    | 'superseded';
  phase_3: OutlineWorkflowPhase<EngineOutlinePhase3Report>;
  phase_4: OutlineWorkflowPhase<EngineOutlinePhase4Report>;
  phase_5: OutlineWorkflowPhase<EngineOutlinePhase5Report>;
  phase_6: OutlineWorkflowPhase;
  revision?: number;
  created_at?: string;
  updated_at?: string;
  completed_at?: string | null;
}

export interface OutlineReportRow {
  id: string;
  subject_id: string;
  source_id: string;
  domain_id: string | null;
  unit_id: string | null;
  workflow_id: string | null;
  phase: 1 | 2 | 3 | 4 | 5 | 6;
  report_kind: 'domain' | 'phase_2a' | 'unit' | 'phase_3' | 'phase_4' | 'phase_5' | 'phase_6';
  report_revision: number;
  report: OutlineReportPayload;
  report_hash: string;
  status: 'awaiting_review' | 'approved' | 'rejected' | 'superseded' | 'stale' | 'failed';
  parent_report_id: string | null;
  supersedes_report_id: string | null;
  proposal_id: string | null;
  generated_at: string;
  approved_by: string | null;
  approved_at: string | null;
  rejected_by: string | null;
  rejected_at: string | null;
  decision_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface OutlineCurriculumState {
  domains: OutlineDomainRow[];
  units: OutlineUnitRow[];
  workflows: OutlineWorkflowRow[];
  reports: OutlineReportRow[];
}

type OutlineHistoryEntry = {
  role: string;
  text?: string;
  phase1Domains?: EngineOutlinePhase1DomainReport[] | null;
  phase2aReport?: EngineOutlinePhase2AReport | null;
  phase2bReport?: EngineOutlinePhase2BReport | null;
  phase2Units?: EngineOutlinePhase2BReport[] | null;
  phase3TopicsPromptForReport?: EngineOutlinePhase2BReport | null;
  phase3Report?: EngineOutlinePhase3Report | null;
  phase4Report?: EngineOutlinePhase4Report | null;
  phase5SegmentsPromptForReport?: EngineOutlinePhase4Report | null;
  phase5Report?: EngineOutlinePhase5Report | null;
  generatedResult?: {
    proposalId?: string;
    status?: string;
    outlineWorkflow?: { workflowKey?: string; unitId?: string; unitTitle?: string };
    snapshot?: { proposalId?: string; after?: unknown };
  } | null;
  proposalStatus?: string | null;
};

export interface OutlineCurriculumHistoryEntry {
  role: 'user' | 'assistant';
  text: string;
  phase1Domains?: EngineOutlinePhase1DomainReport[];
  phase2bReport?: EngineOutlinePhase2BReport;
  phase2Units?: EngineOutlinePhase2BReport[];
  phase3TopicsPromptForReport?: EngineOutlinePhase2BReport;
  phase3Report?: EngineOutlinePhase3Report;
  phase4Report?: EngineOutlinePhase4Report;
  phase5SegmentsPromptForReport?: EngineOutlinePhase4Report;
  phase5Report?: EngineOutlinePhase5Report;
  generatedResult?: {
    proposalId?: string;
    status: 'pending' | 'approved' | 'declined';
    outlineWorkflow: { workflowKey?: string; unitId: string; unitTitle: string };
    snapshot?: { proposalId?: string; after?: unknown };
  };
  proposalStatus?: 'pending' | 'approved' | 'declined';
}

const EMPTY_STATE: OutlineCurriculumState = { domains: [], units: [], workflows: [], reports: [] };
const normalized = (value: unknown) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').toLowerCase() : '';
const canonicalJson = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, child]) => `${JSON.stringify(key)}:${canonicalJson(child)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
};
const phase = <T>(
  status: OutlineWorkflowPhaseStatus,
  report?: T | null,
  extra: Partial<OutlineWorkflowPhase<T>> = {},
): OutlineWorkflowPhase<T> => ({
  status,
  ...(report ? { report } : {}),
  ...extra,
});

export const outlineWorkflowKey = (
  unit: Pick<EngineOutlinePhase2BReport, 'domainId' | 'domainTitle' | 'unitId' | 'unitTitle'>,
) => {
  const domain = String(unit.domainId || unit.domainTitle || 'domain').trim().toLowerCase();
  const unitIdentity = String(unit.unitId || unit.unitTitle || 'unit').trim().toLowerCase();
  return `${domain}::${unitIdentity}`.slice(0, 500);
};

const domainKey = (report: EngineOutlinePhase1DomainReport) =>
  String(report.id || report.title).trim().slice(0, 240);
const unitKey = (report: EngineOutlinePhase2BReport) =>
  String(report.unitId || report.unitTitle).trim().slice(0, 240);
const isProvisionalOutlineId = (value: unknown): boolean =>
  typeof value === 'string' && /^(?:unit|domain)[-_]?\d+$/i.test(value.trim());
const sluggedUnitKey = (title: string | undefined, fallback = 'unit-1') => {
  const slug = normalized(title)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (slug ? `unit-${slug}` : fallback).slice(0, 240);
};
const resolveDomainForReport = (
  domains: OutlineDomainRow[],
  report: { domainId?: string; domainTitle?: string; unitTitle?: string } | null | undefined,
): OutlineDomainRow | undefined => {
  if (!report) return undefined;
  const wantDomainTitle = normalized(report.domainTitle);
  if (wantDomainTitle) {
    const byExactTitle = domains.find(row => normalized(row.title) === wantDomainTitle);
    if (byExactTitle) return byExactTitle;
    const byOverlapTitle = domains.find(row =>
      matchesFocusedOutlineDomain(row.title, report.domainTitle),
    );
    if (byOverlapTitle) return byOverlapTitle;
  }
  const wantDomainId = typeof report.domainId === 'string' ? report.domainId.trim() : '';
  if (wantDomainId) {
    const byKey = domains.find(row => row.domain_key === wantDomainId || row.id === wantDomainId);
    if (byKey && (!wantDomainTitle || !isProvisionalOutlineId(wantDomainId) || domains.length === 1)) {
      return byKey;
    }
  }
  const wantUnitTitle = normalized(report.unitTitle);
  if (wantUnitTitle) {
    const byUnitTitle = domains.find(
      row =>
        normalized(row.title) === wantUnitTitle ||
        matchesFocusedOutlineDomain(row.title, report.unitTitle),
    );
    if (byUnitTitle) return byUnitTitle;
  }
  if (wantDomainId) {
    return domains.find(row => row.domain_key === wantDomainId || row.id === wantDomainId);
  }
  return undefined;
};

export function normalizeOutlineDomainReport(
  row: Pick<OutlineDomainRow, 'id' | 'domain_key' | 'title' | 'domain_report'>,
): EngineOutlinePhase1DomainReport {
  const raw = (
    row.domain_report && typeof row.domain_report === 'object' ? row.domain_report : {}
  ) as Partial<EngineOutlinePhase1DomainReport> & Record<string, any>;
  const alignedScope = Array.isArray(raw.alignedScope)
    ? raw.alignedScope
    : Array.isArray(raw.aligned_scope)
      ? raw.aligned_scope
      : [];
  const missingScope = Array.isArray(raw.missingScope)
    ? raw.missingScope
    : Array.isArray(raw.missing_scope)
      ? raw.missing_scope
      : [];
  const outOfScope = Array.isArray(raw.outOfScope)
    ? raw.outOfScope
    : Array.isArray(raw.out_of_scope)
      ? raw.out_of_scope
      : [];
  const warnings = Array.isArray(raw.warnings)
    ? raw.warnings.filter((w): w is string => typeof w === 'string')
    : [];
  const summary = Array.isArray(raw.summary)
    ? raw.summary.filter((s): s is string => typeof s === 'string')
    : typeof raw.summary === 'string' && raw.summary.trim()
      ? [raw.summary.trim()]
      : [];
  const rawStats =
    raw.stats && typeof raw.stats === 'object' ? (raw.stats as Record<string, any>) : {};
  return {
    ...raw,
    id: String(raw.id || row.domain_key || row.id || 'domain-1').trim(),
    title: String(raw.title || row.title || row.domain_key || 'Untitled Domain').trim(),
    stats: {
      aligned: typeof rawStats.aligned === 'number' ? rawStats.aligned : alignedScope.length,
      missing: typeof rawStats.missing === 'number' ? rawStats.missing : missingScope.length,
      outOfScope: typeof rawStats.outOfScope === 'number' ? rawStats.outOfScope : outOfScope.length,
      chaptersCount: typeof rawStats.chaptersCount === 'number' ? rawStats.chaptersCount : 0,
      topicsCount: typeof rawStats.topicsCount === 'number' ? rawStats.topicsCount : 0,
      headersCount: typeof rawStats.headersCount === 'number' ? rawStats.headersCount : 0,
      segmentsCount: typeof rawStats.segmentsCount === 'number' ? rawStats.segmentsCount : 0,
      warningsCount:
        typeof rawStats.warningsCount === 'number' ? rawStats.warningsCount : warnings.length,
    },
    summary,
    alignedScope,
    missingScope,
    outOfScope,
    warnings,
  };
}

const normalizeOutlineDomainRow = (row: OutlineDomainRow): OutlineDomainRow => ({
  ...row,
  domain_report: normalizeOutlineDomainReport(row),
});

const reportUnits = (message: OutlineHistoryEntry): EngineOutlinePhase2BReport[] =>
  Array.isArray(message.phase2Units) && message.phase2Units.length
    ? message.phase2Units
    : message.phase2bReport
      ? [message.phase2bReport]
      : [];

const unitMatches = (
  report: { unitId?: string; unitTitle?: string } | null | undefined,
  unit: OutlineUnitRow,
) => {
  if (!report) return false;
  const reportTitle = normalized(report.unitTitle);
  const storedTitle = normalized(unit.title);
  if (reportTitle && storedTitle) {
    if (reportTitle === storedTitle) return true;
    // Provisional IDs like "unit-1" repeat across Domains and must never match a differently-titled Unit.
    if (isProvisionalOutlineId(report.unitId) || isProvisionalOutlineId(unit.unit_key)) {
      return false;
    }
  }
  return Boolean(report.unitId && report.unitId === unit.unit_key);
};

const latestMatching = <T>(
  history: ReadonlyArray<OutlineHistoryEntry>,
  pick: (message: OutlineHistoryEntry) => T | null | undefined,
  matches: (report: T) => boolean,
): T | null => {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const report = pick(history[index]);
    if (report && matches(report)) return report;
  }
  return null;
};

const mergeRows = <T extends { id?: string }>(current: T[], saved: T[]) => {
  const byId = new Map(current.filter(row => row.id).map(row => [row.id!, row]));
  for (const row of saved) {
    if (row.id) byId.set(row.id, row);
  }
  return [...byId.values()];
};

const approvedReport = (
  reports: OutlineReportRow[],
  phaseNumber: number,
  owner: { domainId?: string; unitId?: string; workflowId?: string },
) =>
  reports.find(
    report =>
      report.phase === phaseNumber &&
      report.status === 'approved' &&
      (owner.domainId ? report.domain_id === owner.domainId : true) &&
      (owner.unitId ? report.unit_id === owner.unitId : true) &&
      (owner.workflowId ? report.workflow_id === owner.workflowId : true),
  );

const latestReport = (
  reports: OutlineReportRow[],
  phaseNumber: number,
  owner: { domainId?: string; unitId?: string; workflowId?: string },
) =>
  reports
    .filter(
      report =>
        report.phase === phaseNumber &&
        report.status !== 'superseded' &&
        report.status !== 'stale' &&
        (owner.domainId ? report.domain_id === owner.domainId : true) &&
        (owner.unitId ? report.unit_id === owner.unitId : true) &&
        (owner.workflowId ? report.workflow_id === owner.workflowId : true),
    )
    .sort((left, right) => right.report_revision - left.report_revision)[0] ?? null;

export interface OutlineRpcError extends Error {
  code?: string;
  details?: string;
  hint?: string;
}

export function isOutlineRevisionConflictError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = typeof (error as any).code === 'string' ? (error as any).code : '';
  const message = typeof (error as any).message === 'string' ? (error as any).message : '';
  const details = typeof (error as any).details === 'string' ? (error as any).details : '';
  return (
    code === '40001' ||
    /changed in another tab or device|reload and retry|expected_revision/i.test(
      `${message} ${details}`,
    )
  );
}

const toOutlineRpcError = (error: any, fallbackMessage: string): OutlineRpcError => {
  const err = new Error(error?.message || fallbackMessage) as OutlineRpcError;
  if (typeof error?.code === 'string') err.code = error.code;
  if (typeof error?.details === 'string') err.details = error.details;
  if (typeof error?.hint === 'string') err.hint = error.hint;
  return err;
};

const rpcRows = async <T>(client: any, name: string, rows: unknown[]): Promise<T[]> => {
  if (!rows.length) return [];
  const { data, error } = await client.rpc(name, { p_rows: rows });
  if (error) throw toOutlineRpcError(error, `Could not save ${name}.`);
  return Array.isArray(data) ? (data as T[]) : [];
};

const createReport = async (
  client: any,
  input: {
    ownerType: 'domain' | 'unit' | 'workflow';
    ownerId: string;
    phase: 1 | 2 | 3 | 4 | 5 | 6;
    report: OutlineReportPayload;
    parentReportId?: string | null;
    proposalId?: string | null;
  },
): Promise<OutlineReportRow> => {
  const { data, error } = await client.rpc('aura_outline_report_create', {
    p_owner_type: input.ownerType,
    p_owner_id: input.ownerId,
    p_phase: input.phase,
    p_report: input.report,
    p_parent_report_id: input.parentReportId ?? null,
    p_proposal_id: input.proposalId ?? null,
  });
  if (error) throw toOutlineRpcError(error, 'Could not store Outline report.');
  return data as OutlineReportRow;
};

export function phase6ReportPayloadFromGeneration(
  generatedResult: {
    snapshot?: {
      after?: unknown;
    };
  } | null | undefined,
): unknown[] | null {
  const compiledOutline = generatedResult?.snapshot?.after;
  if (!Array.isArray(compiledOutline)) return null;
  return normalizeEngineOutline(compiledOutline, 'input');
}

export async function decideOutlineReport(
  client: any,
  report: OutlineReportRow,
  decision: 'approved' | 'rejected',
  note?: string,
): Promise<{ report: OutlineReportRow; nextPhase: number | null; invalidated: number; idempotent: boolean }> {
  const { data, error } = await client.rpc('aura_outline_report_decide', {
    p_report_id: report.id,
    p_expected_hash: report.report_hash,
    p_decision: decision,
    p_note: note?.trim() || null,
  });
  if (error) throw toOutlineRpcError(error, 'Could not decide Outline report.');
  return data;
}

export async function deleteOutlinePhaseCard(
  client: any,
  state: OutlineCurriculumState,
  card: OutlinePhaseOverviewCardItem,
): Promise<void> {
  const domain =
    resolveDomainForReport(state.domains, card.phase2bReport) ??
    state.domains.find(row => card.domainReport?.id && row.domain_key === card.domainReport.id) ??
    state.domains.find(row => normalized(row.title) === normalized(card.title));
  const report = card.phase2bReport ?? card.phase3Report ?? card.phase4Report ?? card.phase5Report;
  const unit =
    state.units.find(
      row =>
        (!domain?.id || row.domain_id === domain.id) &&
        unitMatches({ unitId: report?.unitId, unitTitle: card.title }, row),
    ) ??
    state.units.find(row => normalized(row.title) === normalized(card.title));
  const workflow = unit?.id
    ? state.workflows.find(row => row.unit_id === unit.id)
    : undefined;
  if (card.phase === 1 && !domain?.id) throw new Error('This Phase 1 Domain could not be found.');
  if (card.phase === 2 && !unit?.id) throw new Error('This Phase 2 Unit could not be found.');
  if (card.phase >= 3 && !workflow?.id) throw new Error(`This Phase ${card.phase} workflow could not be found.`);
  const { error } = await client.rpc('aura_outline_phase_delete', {
    p_phase: card.phase,
    p_domain_id: card.phase === 1 ? domain?.id ?? null : null,
    p_unit_id: card.phase === 2 ? unit?.id ?? null : null,
    p_workflow_id: card.phase >= 3 ? workflow?.id ?? null : null,
  });
  if (error) throw toOutlineRpcError(error, `Could not delete Phase ${card.phase}.`);
}

export function outlineCurriculumStateSignature(
  state: OutlineCurriculumState | null | undefined,
): string {
  if (!state) return '';
  return canonicalJson({
    domains: state.domains.map(d => ({
      id: d.id ?? null,
      key: d.domain_key,
      rev: d.revision ?? 0,
      status: d.status,
      title: d.title,
      order: d.order_index,
      archivedAt: d.archived_at ?? null,
      map: d.proposed_unit_map ?? [],
      report: normalizeOutlineDomainReport(d),
    })),
    units: state.units.map(u => ({
      id: u.id ?? null,
      domainId: u.domain_id,
      key: u.unit_key,
      rev: u.revision ?? 0,
      status: u.status,
      title: u.title,
      order: u.order_index,
      archivedAt: u.archived_at ?? null,
      chapterMap: u.chapter_map ?? [],
      report: u.unit_report,
    })),
    workflows: state.workflows.map(w => ({
      id: w.id ?? null,
      unitId: w.unit_id,
      rev: w.revision ?? 0,
      activePhase: w.active_phase,
      status: w.workflow_status,
      p3: w.phase_3 ?? null,
      p4: w.phase_4 ?? null,
      p5: w.phase_5 ?? null,
      p6: w.phase_6 ?? null,
    })),
    reports: state.reports.map(r => ({
      id: r.id,
      phase: r.phase,
      rev: r.report_revision,
      status: r.status,
      hash: r.report_hash,
    })),
  });
}

function outlineReportStructureSignature(
  phaseNum: 1 | 2 | 3 | 4 | 5 | 6,
  expectedKind: string,
  report: Record<string, any> | null | undefined,
): string {
  if (!report || typeof report !== 'object') return '';
  if (phaseNum === 1) {
    const scopes = [
      ...(Array.isArray(report.alignedScope) ? report.alignedScope : []),
      ...(Array.isArray(report.missingScope) ? report.missingScope : []),
    ];
    return scopes.map((s: any) => normalized(s?.title)).filter(Boolean).join('|');
  }
  if (phaseNum === 2 && expectedKind === 'phase_2a') {
    const subs = Array.isArray(report.subdomains) ? report.subdomains : [];
    return subs.map((s: any) => normalized(s?.title)).filter(Boolean).join('|');
  }
  const chapters = Array.isArray(report.chapters) ? report.chapters : [];
  if (phaseNum === 2) {
    return chapters.map((c: any) => normalized(c?.chapter ?? c?.title)).join('||');
  }
  if (phaseNum === 3) {
    return chapters
      .map((c: any) => {
        const chTitle = normalized(c?.chapter ?? c?.title);
        const topics = Array.isArray(c?.topics) ? c.topics : [];
        return `${chTitle}=>${topics.map((t: any) => normalized(t?.title ?? t?.topic)).join('|')}`;
      })
      .join('||');
  }
  if (phaseNum === 4) {
    return chapters
      .map((c: any) => {
        const chTitle = normalized(c?.chapter ?? c?.title);
        const topics = Array.isArray(c?.topics) ? c.topics : [];
        return `${chTitle}=>${topics
          .map((t: any) => {
            const hdrs = Array.isArray(t?.headers) ? t.headers : [];
            return `${normalized(t?.title ?? t?.topic)}:${hdrs
              .map((h: any) => `${normalized(h?.title)}:${String(h?.content ?? '').trim().length}`)
              .join(',')}`;
          })
          .join('|')}`;
      })
      .join('||');
  }
  if (phaseNum === 5) {
    return chapters
      .map((c: any) => {
        const chTitle = normalized(c?.chapter ?? c?.title);
        const topics = Array.isArray(c?.topics) ? c.topics : [];
        return `${chTitle}=>${topics
          .map((t: any) => {
            const segs = Array.isArray(t?.segments) ? t.segments : [];
            return `${normalized(t?.title ?? t?.topic)}:${segs
              .map((s: any) => `${normalized(s?.title)}:${String(s?.content ?? '').trim().length}`)
              .join(',')}`;
          })
          .join('|')}`;
      })
      .join('||');
  }
  return '';
}

export function findOutlineReport(
  state: OutlineCurriculumState,
  input: {
    phase: 1 | 2 | 3 | 4 | 5 | 6;
    report?: unknown;
    proposalId?: string | null;
    includeRejected?: boolean;
  },
): OutlineReportRow | null {
  const normalizedInputReport =
    input.phase === 6 && Array.isArray(input.report)
      ? normalizeEngineOutline(input.report, 'input')
      : input.report;
  const reportValue = normalizedInputReport as Record<string, any> | null | undefined;
  const expectedKind =
    input.phase === 1
      ? 'domain'
      : input.phase === 2
        ? reportValue?.unitId
          ? 'unit'
          : 'phase_2a'
        : `phase_${input.phase}`;
  const candidates = state.reports
    .filter(row => row.phase === input.phase)
    .filter(row => row.report_kind === expectedKind)
    .filter(
      row =>
        row.status === 'awaiting_review' ||
        row.status === 'approved' ||
        (Boolean(input.includeRejected) && row.status === 'rejected'),
    )
    .sort((a, b) => b.report_revision - a.report_revision);
  const expectedReport =
    normalizedInputReport === undefined ? null : canonicalJson(normalizedInputReport);
  if (input.proposalId) {
    const byProposal = candidates.find(
      row =>
        row.proposal_id === input.proposalId &&
        (expectedReport === null || canonicalJson(row.report) === expectedReport),
    );
    if (byProposal) return byProposal;
    const baseProposalId = input.proposalId.split(':')[0] || input.proposalId;
    const byBaseProposal = candidates.find(
      row =>
        Boolean(row.proposal_id) &&
        (row.proposal_id === baseProposalId ||
          row.proposal_id!.split(':')[0] === baseProposalId) &&
        (expectedReport === null || canonicalJson(row.report) === expectedReport),
    );
    if (byBaseProposal) return byBaseProposal;
  }
  if (normalizedInputReport !== undefined) {
    const serialized = expectedReport!;
    const byContent = candidates.find(row => canonicalJson(row.report) === serialized);
    if (byContent) return byContent;
    if (input.phase === 6) return null;
    const targetStructureSig = outlineReportStructureSignature(
      input.phase,
      expectedKind,
      reportValue,
    );
    const hasSameReportStructure = (stored: Record<string, any> | null | undefined) => {
      const storedSig = outlineReportStructureSignature(input.phase, expectedKind, stored);
      return targetStructureSig === storedSig;
    };
    const exactIdentityMatches = candidates.filter(row => {
      const stored = row.report as Record<string, any>;
      if (!hasSameReportStructure(stored)) return false;
      if (input.phase === 1) {
        const targetTitle = normalized(reportValue?.title);
        const storedTitle = normalized(stored?.title);
        if (targetTitle && storedTitle && targetTitle !== storedTitle && isProvisionalOutlineId(reportValue?.id)) {
          return false;
        }
        return Boolean(reportValue?.id && stored.id === reportValue.id);
      }
      if (input.phase === 2 && expectedKind === 'phase_2a') {
        const targetTitle = normalized(reportValue?.domainTitle);
        const storedTitle = normalized(stored?.domainTitle);
        if (targetTitle && storedTitle && targetTitle !== storedTitle && isProvisionalOutlineId(reportValue?.domainId)) {
          return false;
        }
        return Boolean(reportValue?.domainId && stored.domainId === reportValue.domainId);
      }
      const targetTitle = normalized(reportValue?.unitTitle);
      const storedTitle = normalized(stored?.unitTitle);
      if (targetTitle && storedTitle && targetTitle !== storedTitle) {
        return false;
      }
      if (
        input.phase === 2 &&
        expectedKind === 'unit' &&
        normalized(reportValue?.domainTitle) &&
        normalized(stored?.domainTitle) &&
        normalized(reportValue?.domainTitle) !== normalized(stored?.domainTitle)
      ) {
        return false;
      }
      return Boolean(reportValue?.unitId && stored.unitId === reportValue.unitId);
    });
    if (exactIdentityMatches.length > 0) return exactIdentityMatches[0];

    const titleMatches = candidates.filter(row => {
      const stored = row.report as Record<string, any>;
      if (!hasSameReportStructure(stored)) return false;
      if (input.phase === 1) {
        const targetTitle = normalized(reportValue?.title);
        return Boolean(targetTitle && normalized(stored.title) === targetTitle);
      }
      if (input.phase === 2 && expectedKind === 'phase_2a') {
        const targetTitle = normalized(reportValue?.domainTitle);
        return Boolean(targetTitle && normalized(stored.domainTitle) === targetTitle);
      }
      const targetTitle = normalized(reportValue?.unitTitle);
      return Boolean(targetTitle && normalized(stored.unitTitle) === targetTitle);
    });
    if (titleMatches.length === 1) return titleMatches[0];
  }
  return null;
}

export function inferPhase6OutlineWorkflow(
  state: OutlineCurriculumState,
  input: {
    proposalId?: string | null;
    cardProposalId?: string | null;
    beforeOutline?: unknown;
    afterOutline?: unknown;
  },
): { workflowKey: string; unitId: string; unitTitle: string } | null {
  const liveDomains = state.domains.filter(row => !row.archived_at);
  const liveUnits = state.units.filter(row => !row.archived_at);
  const toWorkflowMeta = (unit: OutlineUnitRow) => {
    const domain = liveDomains.find(row => row.id === unit.domain_id);
    return {
      workflowKey: outlineWorkflowKey({
        domainId: domain?.domain_key ?? unit.domain_id,
        domainTitle: domain?.title ?? '',
        unitId: unit.unit_key,
        unitTitle: unit.title,
      }),
      unitId: unit.unit_key,
      unitTitle: unit.title,
    };
  };
  const candidateIds = [
    input.proposalId,
    input.cardProposalId,
    input.proposalId?.split(':')[0],
    input.cardProposalId?.split(':')[0],
  ].filter((value): value is string => Boolean(value && value.trim()));

  if (candidateIds.length > 0) {
    const matchingReport = [...state.reports]
      .filter(row => row.phase === 6 && Boolean(row.proposal_id))
      .sort((a, b) => b.report_revision - a.report_revision)
      .find(row => {
        const rowBase = row.proposal_id!.split(':')[0];
        return candidateIds.some(id => row.proposal_id === id || rowBase === id);
      });
    if (matchingReport?.workflow_id) {
      const workflow = state.workflows.find(row => row.id === matchingReport.workflow_id);
      const unit = workflow ? liveUnits.find(row => row.id === workflow.unit_id) : null;
      if (unit) return toWorkflowMeta(unit);
    }
    const matchingWorkflow = state.workflows.find(row => {
      const wfProposalId = row.phase_6?.proposalId;
      if (!wfProposalId) return false;
      const wfBase = wfProposalId.split(':')[0];
      return candidateIds.some(id => wfProposalId === id || wfBase === id);
    });
    if (matchingWorkflow) {
      const unit = liveUnits.find(row => row.id === matchingWorkflow.unit_id);
      if (unit) return toWorkflowMeta(unit);
    }
  }

  const phase5ReadyUnits = liveUnits.filter(unit => {
    if (!unit.id) return false;
    const workflow = state.workflows.find(row => row.unit_id === unit.id);
    if (!workflow?.id) return false;
    return Boolean(
      approvedReport(state.reports, 5, { workflowId: workflow.id }) ||
        workflow.phase_5?.status === 'completed' ||
        workflow.phase_5?.status === 'approved',
    );
  });
  const candidateUnits = phase5ReadyUnits.length > 0 ? phase5ReadyUnits : liveUnits;
  if (candidateUnits.length === 0) return null;

  const afterArray = Array.isArray(input.afterOutline)
    ? normalizeEngineOutline(input.afterOutline, 'input')
    : [];
  const beforeArray = Array.isArray(input.beforeOutline)
    ? normalizeEngineOutline(input.beforeOutline, 'input')
    : [];
  if (afterArray.length > 0) {
    const matchingUnits = candidateUnits.filter(unit =>
      afterArray.some(
        (item: any) =>
          unitMatches(
            {
              unitId: typeof item?.id === 'string' ? item.id.trim() : undefined,
              unitTitle: typeof item?.unit === 'string' ? item.unit : undefined,
            },
            unit,
          ),
      ),
    );
    if (matchingUnits.length === 1) {
      return toWorkflowMeta(matchingUnits[0]);
    }
    if (matchingUnits.length > 1) {
      const changedUnits = matchingUnits.filter(unit => {
        const afterItem = afterArray.find(
          (item: any) =>
            unitMatches(
              {
                unitId: typeof item?.id === 'string' ? item.id.trim() : undefined,
                unitTitle: typeof item?.unit === 'string' ? item.unit : undefined,
              },
              unit,
            ),
        );
        const beforeItem = beforeArray.find(
          (item: any) =>
            unitMatches(
              {
                unitId: typeof item?.id === 'string' ? item.id.trim() : undefined,
                unitTitle: typeof item?.unit === 'string' ? item.unit : undefined,
              },
              unit,
            ),
        );
        return canonicalJson(afterItem) !== canonicalJson(beforeItem);
      });
      if (changedUnits.length === 1) {
        return toWorkflowMeta(changedUnits[0]);
      }
      return toWorkflowMeta(matchingUnits[matchingUnits.length - 1]);
    }
  }
  if (phase5ReadyUnits.length === 1) {
    return toWorkflowMeta(phase5ReadyUnits[0]);
  }
  return null;
}

export function outlineCurriculumSignature(history: ReadonlyArray<OutlineHistoryEntry>): string {
  return JSON.stringify(
    history.map(message => ({
      role: message.role,
      approval:
        message.role === 'user' &&
        /\b(?:Approved\s+Domain|Confirmed\s+Course\s+Structure|Confirmed\s+Chapter\s+(?:Pedagogical\s+)?Contents|Confirmed\s+(?:Content\s+Mapping|Mapped\s+Contents)|Confirmed\s+(?:Segmentation|Segments))\b/i.test(
          String(message.text ?? ''),
        )
          ? message.text
          : '',
      phase1: message.phase1Domains,
      phase2a: message.phase2aReport,
      phase2: reportUnits(message),
      phase3: message.phase3Report,
      phase4: message.phase4Report,
      phase5: message.phase5Report,
      phase6: message.generatedResult
        ? {
            proposalId: message.generatedResult.proposalId,
            snapshotProposalId: message.generatedResult.snapshot?.proposalId,
            status: message.proposalStatus || message.generatedResult.status,
            outlineWorkflow: message.generatedResult.outlineWorkflow,
          }
        : null,
    })),
  );
}

export const hasOutlineCurriculumArtifacts = (history: ReadonlyArray<OutlineHistoryEntry>) =>
  history.some(
    message =>
      Boolean(
        message.phase1Domains?.length ||
          message.phase2aReport ||
          reportUnits(message).length ||
          message.phase3Report ||
          message.phase4Report ||
          message.phase5Report ||
          message.generatedResult?.outlineWorkflow,
      ) ||
      (message.role === 'user' &&
        /\b(?:Approved\s+Domain|Confirmed\s+Course\s+Structure|Confirmed\s+Chapter\s+(?:Pedagogical\s+)?Contents|Confirmed\s+(?:Content\s+Mapping|Mapped\s+Contents)|Confirmed\s+(?:Segmentation|Segments))\b/i.test(
          String(message.text ?? ''),
        )),
  );

export async function loadOutlineCurriculumState(
  client: any,
  input: { subjectId?: string | null; sourceId?: string | null },
  options?: { includeArchived?: boolean; requireReports?: boolean },
): Promise<OutlineCurriculumState> {
  const hasSubject = Boolean(input.subjectId && isUuid(input.subjectId));
  const hasSource = Boolean(input.sourceId && isUuid(input.sourceId));
  if (!client?.from || (!hasSubject && !hasSource)) return EMPTY_STATE;
  const loadDomains = (column: 'subject_id' | 'source_id', value: string) =>
    client
      .from('Aura_OutlineDomains')
      .select('*')
      .eq(column, value)
      .order('order_index', { ascending: true });
  let { data: domains, error: domainError } = hasSubject
    ? await loadDomains('subject_id', input.subjectId!)
    : await loadDomains('source_id', input.sourceId!);
  if (domainError) throw new Error(domainError.message);
  const loadedDomains = (Array.isArray(domains) ? (domains as OutlineDomainRow[]) : []).filter(
    row => !hasSubject || !row.subject_id || row.subject_id === input.subjectId,
  );
  const allLiveDomains = loadedDomains.filter(row => !row.archived_at);
  const sourceLiveDomains = hasSource
    ? allLiveDomains.filter(row => row.source_id === input.sourceId)
    : allLiveDomains;
  const liveDomains =
    hasSource && sourceLiveDomains.length > 0 ? sourceLiveDomains : allLiveDomains;
  const sourceAllDomains = hasSource
    ? loadedDomains.filter(row => row.source_id === input.sourceId)
    : loadedDomains;
  const fallbackDomains =
    hasSource && sourceAllDomains.length > 0 ? sourceAllDomains : loadedDomains;
  const domainRows = (
    options?.includeArchived || liveDomains.length === 0 ? fallbackDomains : liveDomains
  ).map(normalizeOutlineDomainRow);
  if (!domainRows.length) return { ...EMPTY_STATE };

  const activeSourceIds = new Set(
    domainRows.map(row => row.source_id).filter((id): id is string => Boolean(id)),
  );
  let reportRows: OutlineReportRow[] = [];
  try {
    let reportQuery = client.from('Aura_OutlineReports').select('*');
    reportQuery = hasSubject
      ? reportQuery.eq('subject_id', input.subjectId!)
      : reportQuery.eq('source_id', input.sourceId!);
    const { data: reports, error: reportError } = await reportQuery.order('created_at', {
      ascending: true,
    });
    if (reportError && options?.requireReports) {
      throw new Error(reportError.message);
    }
    if (!reportError && Array.isArray(reports)) {
      reportRows = (reports as OutlineReportRow[]).filter(
        row =>
          (!hasSubject || !row.subject_id || row.subject_id === input.subjectId) &&
          (activeSourceIds.size === 0 || !row.source_id || activeSourceIds.has(row.source_id)),
      );
    }
  } catch (error) {
    if (options?.requireReports) throw error;
    reportRows = [];
  }

  let unitRows: OutlineUnitRow[] = [];
  try {
    const { data: units, error: unitError } = await client
      .from('Aura_OutlineUnits')
      .select('*')
      .in('domain_id', domainRows.map(row => row.id))
      .order('order_index', { ascending: true });
    if (!unitError && Array.isArray(units)) {
      unitRows = units as OutlineUnitRow[];
    }
  } catch {
    unitRows = [];
  }
  if (!unitRows.length) return { domains: domainRows, units: [], workflows: [], reports: reportRows };

  let workflowRows: OutlineWorkflowRow[] = [];
  try {
    const { data: workflows, error: workflowError } = await client
      .from('Aura_OutlineWorkflows')
      .select('*')
      .in('unit_id', unitRows.map(row => row.id));
    if (!workflowError && Array.isArray(workflows)) {
      workflowRows = workflows as OutlineWorkflowRow[];
    }
  } catch {
    workflowRows = [];
  }
  return {
    domains: domainRows,
    units: unitRows,
    workflows: workflowRows,
    reports: reportRows,
  };
}

export function outlineCurriculumRowsToHistory(
  state: OutlineCurriculumState,
): OutlineCurriculumHistoryEntry[] {
  const history: OutlineCurriculumHistoryEntry[] = [];
  const liveDomains = state.domains
    .filter(row => !row.archived_at)
    .sort((a, b) => a.order_index - b.order_index);
  if (liveDomains.length) {
    history.push({
      role: 'assistant',
      text: 'Stored Phase 1 Domain reports.',
      phase1Domains: liveDomains.map(normalizeOutlineDomainReport),
    });
  }
  const tsOf = (iso?: string | null): number => {
    if (!iso || typeof iso !== 'string') return 0;
    const parsed = Date.parse(iso);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const domainActivityTs = (domain: OutlineDomainRow): number => {
    let latest = Math.max(tsOf(domain.updated_at), tsOf(domain.created_at));
    if (domain.id) {
      for (const r of state.reports) {
        if (r.domain_id === domain.id) {
          latest = Math.max(latest, tsOf(r.approved_at), tsOf(r.updated_at), tsOf(r.created_at));
        }
      }
    }
    const domainUnits = state.units.filter(row => row.domain_id === domain.id && !row.archived_at);
    for (const u of domainUnits) {
      latest = Math.max(latest, tsOf(u.updated_at), tsOf(u.created_at));
      if (u.id) {
        for (const r of state.reports) {
          if (r.unit_id === u.id) {
            latest = Math.max(latest, tsOf(r.approved_at), tsOf(r.updated_at), tsOf(r.created_at));
          }
        }
        const wf = state.workflows.find(row => row.unit_id === u.id);
        if (wf) {
          latest = Math.max(latest, tsOf(wf.updated_at), tsOf(wf.created_at));
          if (wf.id) {
            for (const r of state.reports) {
              if (r.workflow_id === wf.id) {
                latest = Math.max(latest, tsOf(r.approved_at), tsOf(r.updated_at), tsOf(r.created_at));
              }
            }
          }
        }
      }
    }
    return latest;
  };
  const domainsByActivity = [...liveDomains].sort(
    (a, b) => domainActivityTs(a) - domainActivityTs(b) || a.order_index - b.order_index,
  );
  for (const domain of domainsByActivity) {
    const hasDomainReports = Boolean(
      domain.id && state.reports.some(row => row.phase === 1 && row.domain_id === domain.id),
    );
    const approvedDomainReport = domain.id
      ? approvedReport(state.reports, 1, { domainId: domain.id })
      : null;
    if (approvedDomainReport || (!hasDomainReports && domain.status === 'completed')) {
      history.push({
        role: 'user',
        text: `Approved Domain "${domain.title}". Proceed to Phase 2: Course Structure.`,
      });
    }
    const units = state.units
      .filter(row => row.domain_id === domain.id && !row.archived_at)
      .sort((a, b) => a.order_index - b.order_index);
    const normalizedUnitReport = (row: OutlineUnitRow): EngineOutlinePhase2BReport => ({
      ...row.unit_report,
      domainId: domain.domain_key || row.unit_report?.domainId,
      domainTitle: domain.title || row.unit_report?.domainTitle,
      unitId: row.unit_key || row.unit_report?.unitId || 'unit-1',
      unitTitle: row.title || row.unit_report?.unitTitle || 'Unit 1',
    });
    if (units.length) {
      history.push({
        role: 'assistant',
        text: `Stored Phase 2 Units for Domain "${domain.title}".`,
        phase2bReport: normalizedUnitReport(units[0]),
        phase2Units: units.map(normalizedUnitReport),
      });
    }
    for (const unit of units) {
      const unitReport = normalizedUnitReport(unit);
      const hasUnitReports = Boolean(
        unit.id && state.reports.some(row => row.phase === 2 && row.unit_id === unit.id),
      );
      const approvedUnitReport = unit.id
        ? approvedReport(state.reports, 2, { unitId: unit.id })
        : null;
      if (approvedUnitReport || (!hasUnitReports && unit.status === 'completed')) {
        history.push({
          role: 'user',
          text: `Confirmed Course Structure for Unit "${unit.title}". Proceed to Phase 3: Chapter Pedagogical Contents.`,
        });
        history.push({
          role: 'assistant',
          text: '',
          phase3TopicsPromptForReport: unitReport,
        });
      }
      const workflow = state.workflows.find(row => row.unit_id === unit.id);
      if (!workflow) continue;
      const hasWorkflowReports = (phaseNum: 3 | 4 | 5 | 6) =>
        Boolean(
          workflow.id &&
            state.reports.some(row => row.phase === phaseNum && row.workflow_id === workflow.id),
        );
      const approvedPhase3 = workflow.id
        ? approvedReport(state.reports, 3, { workflowId: workflow.id })
        : null;
      const approvedPhase4 = workflow.id
        ? approvedReport(state.reports, 4, { workflowId: workflow.id })
        : null;
      const approvedPhase5 = workflow.id
        ? approvedReport(state.reports, 5, { workflowId: workflow.id })
        : null;
      const approvedPhase6 = workflow.id
        ? approvedReport(state.reports, 6, { workflowId: workflow.id })
        : null;
      const latestPhase3 = workflow.id
        ? latestReport(state.reports, 3, { workflowId: workflow.id })
        : null;
      const latestPhase4 = workflow.id
        ? latestReport(state.reports, 4, { workflowId: workflow.id })
        : null;
      const latestPhase5 = workflow.id
        ? latestReport(state.reports, 5, { workflowId: workflow.id })
        : null;
      const latestPhase6 = workflow.id
        ? latestReport(state.reports, 6, { workflowId: workflow.id })
        : null;
      const hasReportChapters = <T extends { chapters?: unknown }>(val: unknown): val is T =>
        Boolean(val && typeof val === 'object' && Array.isArray((val as T).chapters) && ((val as T).chapters as unknown[]).length > 0);
      const resolveAuthoritativePhaseReport = <T extends { chapters?: unknown }>(
        approvedRow: OutlineReportRow | null,
        latestRow: OutlineReportRow | null,
        workflowFallback: T | undefined,
      ): T | undefined => {
        if (
          latestRow &&
          latestRow.status === 'awaiting_review' &&
          (!approvedRow || latestRow.report_revision > approvedRow.report_revision) &&
          hasReportChapters<T>(latestRow.report)
        ) {
          return latestRow.report;
        }
        if (approvedRow && hasReportChapters<T>(approvedRow.report)) {
          return approvedRow.report;
        }
        if (
          latestRow &&
          latestRow.status !== 'rejected' &&
          latestRow.status !== 'superseded' &&
          hasReportChapters<T>(latestRow.report)
        ) {
          return latestRow.report;
        }
        return workflowFallback;
      };
      const effectivePhase3Report = resolveAuthoritativePhaseReport<EngineOutlinePhase3Report>(
        approvedPhase3,
        latestPhase3,
        workflow.phase_3.report,
      );
      const effectivePhase4Report = resolveAuthoritativePhaseReport<EngineOutlinePhase4Report>(
        approvedPhase4,
        latestPhase4,
        workflow.phase_4.report,
      );
      const effectivePhase5Report = resolveAuthoritativePhaseReport<EngineOutlinePhase5Report>(
        approvedPhase5,
        latestPhase5,
        workflow.phase_5.report,
      );
      const phase3Done =
        Boolean(approvedPhase3) ||
        (!hasWorkflowReports(3) &&
          (workflow.phase_3.status === 'completed' || workflow.phase_3.status === 'approved'));
      const phase4Done =
        Boolean(approvedPhase4) ||
        (!hasWorkflowReports(4) &&
          (workflow.phase_4.status === 'completed' || workflow.phase_4.status === 'approved'));
      const phase5Done =
        Boolean(approvedPhase5) ||
        (!hasWorkflowReports(5) &&
          (workflow.phase_5.status === 'completed' || workflow.phase_5.status === 'approved'));
      const phase6Done =
        Boolean(approvedPhase6) ||
        (!hasWorkflowReports(6) &&
          (workflow.phase_6.status === 'completed' || workflow.phase_6.status === 'approved'));
      if (effectivePhase3Report) {
        history.push({
          role: 'assistant',
          text: `Stored Phase 3 workflow for Unit "${unit.title}".`,
          phase3Report: effectivePhase3Report,
        });
      }
      if (phase3Done) {
        history.push({
          role: 'user',
          text: `Confirmed Chapter Pedagogical Contents for Unit "${unit.title}". Proceed to Phase 4: Mapping Contents.`,
        });
      }
      if (effectivePhase4Report) {
        history.push({
          role: 'assistant',
          text: `Stored Phase 4 workflow for Unit "${unit.title}".`,
          phase4Report: effectivePhase4Report,
        });
      }
      if (phase4Done && effectivePhase4Report) {
        history.push({
          role: 'assistant',
          text: '',
          phase5SegmentsPromptForReport: effectivePhase4Report,
        });
      }
      if (effectivePhase5Report) {
        history.push({
          role: 'assistant',
          text: `Stored Phase 5 workflow for Unit "${unit.title}".`,
          phase5Report: effectivePhase5Report,
        });
      }
      if (phase5Done) {
        history.push({
          role: 'user',
          text: `Confirmed Segmentation for Unit "${unit.title}". Proceed to Phase 6: Schema Compilation.`,
        });
      }
      const effectivePhase6Report = approvedPhase6 ?? latestPhase6;
      const effectivePhase6ProposalId =
        approvedPhase6?.proposal_id ??
        latestPhase6?.proposal_id ??
        workflow.phase_6.proposalId ??
        undefined;
      if (effectivePhase6ProposalId) {
        const status =
          phase6Done
            ? 'approved'
            : latestPhase6?.status === 'rejected' || workflow.phase_6.status === 'rejected'
              ? 'declined'
              : 'pending';
        const snapshotAfter = Array.isArray(effectivePhase6Report?.report)
          ? (effectivePhase6Report!.report as unknown[])
          : undefined;
        history.push({
          role: 'assistant',
          text: `Stored Phase 6 workflow for Unit "${unit.title}".`,
          proposalStatus: status,
          generatedResult: {
            proposalId: effectivePhase6ProposalId,
            status,
            outlineWorkflow: {
              workflowKey: outlineWorkflowKey(unitReport),
              unitId: unit.unit_key,
              unitTitle: unit.title,
            },
            ...(snapshotAfter
              ? {
                  snapshot: {
                    proposalId: effectivePhase6ProposalId,
                    after: snapshotAfter,
                  },
                }
              : {}),
          },
        });
      }
    }
  }
  return history;
}

const reportStatusForCard = (
  reports: OutlineReportRow[],
  phaseNumber: 1 | 2 | 3 | 4 | 5 | 6,
  owner: { domainId?: string; unitId?: string; workflowId?: string },
): OutlinePhaseOverviewCardItem['status'] | null => {
  const report = reports
    .filter(row => row.phase === phaseNumber)
    .filter(row => (owner.domainId ? row.domain_id === owner.domainId : true))
    .filter(row => (owner.unitId ? row.unit_id === owner.unitId : true))
    .filter(row => (owner.workflowId ? row.workflow_id === owner.workflowId : true))
    .sort((left, right) => right.report_revision - left.report_revision)[0];
  if (!report) return null;
  if (report.status === 'approved') return 'completed';
  if (report.status === 'awaiting_review') return 'in_progress';
  return 'unfinished';
};

const projectedPhaseStatus = (
  status: OutlineWorkflowPhaseStatus | undefined,
): OutlinePhaseOverviewCardItem['status'] | null => {
  if (status === 'completed' || status === 'approved') return 'completed';
  if (status && ['running', 'paused', 'awaiting_review'].includes(status)) return 'in_progress';
  if (status) return 'unfinished';
  return null;
};

const projectedBlueprintStatus = (
  status: OutlineBlueprintStatus | undefined,
): OutlinePhaseOverviewCardItem['status'] | null => {
  if (status === 'completed') return 'completed';
  if (status === 'in_progress' || status === 'awaiting_review') return 'in_progress';
  if (status) return 'unfinished';
  return null;
};

/**
 * Keeps report payloads from the live/session overview, but makes persisted
 * approval and progress state authoritative for every card backed by the DB.
 */
export function applyOutlineCurriculumStatusToOverview(
  overview: OutlinePhaseOverviewSummary,
  state: OutlineCurriculumState,
): OutlinePhaseOverviewSummary {
  const liveDomains = state.domains
    .filter(row => !row.archived_at)
    .sort((a, b) => a.order_index - b.order_index);
  const liveUnits = state.units
    .filter(row => !row.archived_at)
    .sort((a, b) => a.order_index - b.order_index);
  const normalizedDomains = liveDomains.map(normalizeOutlineDomainReport);
  const normalizedKey = (value: unknown) => normalized(value);
  const domainForCard = (card: OutlinePhaseOverviewCardItem) =>
    liveDomains.find(row => card.domainReport?.id && row.domain_key === card.domainReport.id) ??
    liveDomains.find(row => normalizedKey(row.title) === normalizedKey(card.title));
  const unitForCard = (card: OutlinePhaseOverviewCardItem) => {
    const report =
      card.phase2bReport ??
      card.phase3Report ??
      card.phase4Report ??
      card.phase5Report;
    const matchingDomain = resolveDomainForReport(liveDomains, card.phase2bReport) ?? null;
    return (
      liveUnits.find(
        row =>
          (!matchingDomain || row.domain_id === matchingDomain.id) &&
          unitMatches({ unitId: report?.unitId, unitTitle: card.title }, row),
      ) ??
      liveUnits.find(
        row =>
          (!matchingDomain || row.domain_id === matchingDomain.id) &&
          normalizedKey(row.title) === normalizedKey(card.title),
      ) ??
      liveUnits.find(row => unitMatches({ unitId: report?.unitId, unitTitle: card.title }, row))
    );
  };
  const statusForCard = (card: OutlinePhaseOverviewCardItem) => {
    if (card.phase === 1) {
      const domain = domainForCard(card);
      if (!domain) return null;
      const persistedReportStatus = domain.id
        ? reportStatusForCard(state.reports, 1, { domainId: domain.id })
        : null;
      if (persistedReportStatus) return persistedReportStatus;
      return projectedBlueprintStatus(domain.status);
    }
    const unit = unitForCard(card);
    if (!unit?.id) return null;
    if (card.phase === 2) {
      const persistedReportStatus = reportStatusForCard(state.reports, 2, { unitId: unit.id });
      if (persistedReportStatus) return persistedReportStatus;
      return projectedBlueprintStatus(unit.status);
    }
    const workflow = state.workflows.find(row => row.unit_id === unit.id);
    if (!workflow?.id) return null;
    if (card.phase === 6 && card.status === 'completed') {
      const latestPhase6 = latestReport(state.reports, 6, { workflowId: workflow.id });
      if (latestPhase6?.status !== 'rejected' && workflow.phase_6?.status !== 'rejected') {
        return 'completed';
      }
    }
    const persistedReportStatus = reportStatusForCard(state.reports, card.phase, {
      workflowId: workflow.id,
    });
    if (persistedReportStatus) return persistedReportStatus;
    return projectedPhaseStatus(workflow[`phase_${card.phase}`]?.status);
  };

  const phases = overview.phases.map(group => {
    let sourceCards = [...group.cards];
    if (group.phase === 1 && normalizedDomains.length > 0) {
      const allPhase1Domains = [
        ...normalizedDomains,
        ...sourceCards
          .map(c => c.domainReport)
          .filter((d): d is EngineOutlinePhase1DomainReport => Boolean(d))
          .filter(
            d =>
              !normalizedDomains.some(
                nd => nd.id === d.id || normalizedKey(nd.title) === normalizedKey(d.title),
              ),
          ),
      ];
      for (let idx = 0; idx < normalizedDomains.length; idx += 1) {
        const dom = normalizedDomains[idx];
        const exists = sourceCards.some(
          card =>
            (card.domainReport?.id && card.domainReport.id === dom.id) ||
            normalizedKey(card.title) === normalizedKey(dom.title),
        );
        if (!exists) {
          const gaps = dom.stats?.missing ?? 0;
          sourceCards.push({
            id: `p1-${dom.id || idx}`,
            title: dom.title,
            subtitle: `${dom.alignedScope.length + dom.missingScope.length} subdomain(s)${gaps > 0 ? ` · ${gaps} gap(s)` : ''}`,
            phase: 1,
            status: 'unfinished',
            domainReport: dom,
            allPhase1Domains,
          });
        }
      }
      sourceCards = sourceCards.map(card =>
        card.domainReport ? { ...card, allPhase1Domains } : card,
      );
    }
    const cards = sourceCards.map(card => {
      const status = statusForCard(card);
      if (!status) return card;
      return {
        ...card,
        status,
        ...(card.phase === 6 && status === 'completed'
          ? { subtitle: 'Compiled into Outline' }
          : {}),
      };
    });
    const totalCount = cards.length;
    const completedCount = cards.filter(card => card.status === 'completed').length;
    const unfinishedCount = totalCount - completedCount;
    const status =
      totalCount === 0
        ? group.status
        : completedCount === totalCount
          ? 'completed'
          : cards.some(card => card.status === 'in_progress') || completedCount > 0
            ? 'in_progress'
            : 'unfinished';
    return { ...group, cards, totalCount, completedCount, unfinishedCount, status };
  });
  const totalUnfinishedCards = phases.reduce(
    (total, group) => total + group.cards.filter(card => card.status !== 'completed').length,
    0,
  );
  const persistedWorkflowPhases = state.workflows
    .filter(workflow => liveUnits.some(unit => unit.id === workflow.unit_id))
    .map(workflow => workflow.active_phase);
  const hasApprovedDomain = liveDomains.some(
    domain =>
      domain.status === 'completed' ||
      (Boolean(domain.id) &&
        reportStatusForCard(state.reports, 1, { domainId: domain.id }) === 'completed'),
  );
  const activePhase =
    persistedWorkflowPhases.length > 0
      ? (Math.max(...persistedWorkflowPhases) as 3 | 4 | 5 | 6)
      : liveUnits.length > 0 || hasApprovedDomain
        ? 2
        : liveDomains.length > 0
          ? 1
          : overview.activePhase;
  return { ...overview, activePhase, phases, totalUnfinishedCards };
}

let saveQueue: Promise<unknown> = Promise.resolve();
const scopedInFlightSaves = new Map<string, Promise<OutlineCurriculumState>>();

export async function saveOutlineCurriculumFromHistory(
  client: any,
  history: ReadonlyArray<OutlineHistoryEntry>,
  identity: {
    subjectId: string;
    sourceId: string;
    workspaceId?: string | null;
    chatId?: string | null;
  },
  current: OutlineCurriculumState,
  options?: { requirePhase6Report?: boolean },
): Promise<OutlineCurriculumState> {
  if (
    !client?.rpc ||
    !isUuid(identity.subjectId) ||
    !isUuid(identity.sourceId)
  ) {
    return current;
  }
  const historySig = outlineCurriculumSignature(history);
  const dedupeKey = `${identity.subjectId}:${identity.sourceId}:${historySig}`;
  const existingInFlight = scopedInFlightSaves.get(dedupeKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const syncAgainstBaseState = async (
    baseState: OutlineCurriculumState,
  ): Promise<OutlineCurriculumState> => {
    const domainReports = new Map<string, EngineOutlinePhase1DomainReport>();
    for (const message of history) {
      for (const report of message.phase1Domains ?? []) {
        const key = domainKey(report);
        const reportTitle = normalized(report.title);
        for (const [existingKey, existingReport] of domainReports.entries()) {
          if (existingKey !== key && reportTitle && normalized(existingReport.title) === reportTitle) {
            domainReports.delete(existingKey);
          }
        }
        domainReports.set(key, report);
      }
    }

    const rawDomainPayloads = [...domainReports.values()].flatMap((report, orderIndex) => {
      const key = domainKey(report);
      const stored =
        baseState.domains.find(
          row =>
            row.source_id === identity.sourceId &&
            (row.domain_key === key || normalized(row.title) === normalized(report.title)),
        ) ??
        baseState.domains.find(
          row => row.domain_key === key || normalized(row.title) === normalized(report.title),
        );
      const nextReport = stored?.status === 'completed' ? stored.domain_report : report;
      const payload = {
        ...(stored?.id ? { id: stored.id, revision: stored.revision } : {}),
        subject_id: stored?.subject_id ?? identity.subjectId,
        source_id: stored?.source_id ?? identity.sourceId,
        domain_key: stored?.domain_key ?? key,
        title: report.title,
        order_index: stored?.order_index ?? orderIndex,
        domain_report: nextReport,
        proposed_unit_map: stored?.proposed_unit_map ?? [],
        status: stored?.status ?? 'awaiting_review',
        archived_at: null,
      };
      if (
        stored?.id &&
        stored.domain_key === payload.domain_key &&
        stored.title === payload.title &&
        stored.order_index === payload.order_index &&
        (canonicalJson(stored.domain_report) === canonicalJson(payload.domain_report) ||
          canonicalJson(normalizeOutlineDomainReport(stored)) ===
            canonicalJson(
              normalizeOutlineDomainReport({
                id: stored.id,
                domain_key: payload.domain_key,
                title: payload.title,
                domain_report: payload.domain_report,
              }),
            )) &&
        canonicalJson(stored.proposed_unit_map ?? []) === canonicalJson(payload.proposed_unit_map) &&
        stored.status === payload.status &&
        !stored.archived_at
      ) {
        return [];
      }
      return [payload];
    });
    const dedupedDomainPayloadsByTarget = new Map<string, (typeof rawDomainPayloads)[number]>();
    for (const payload of rawDomainPayloads) {
      const targetKey = payload.id
        ? `id:${payload.id}`
        : `key:${payload.source_id}:${payload.domain_key}`;
      dedupedDomainPayloadsByTarget.set(targetKey, payload);
    }
    const domainPayloads = [...dedupedDomainPayloadsByTarget.values()];
    const savedDomains = await rpcRows<OutlineDomainRow>(
      client,
      'aura_outline_domains_sync',
      domainPayloads,
    );
    let domains = mergeRows(baseState.domains, savedDomains).map(normalizeOutlineDomainRow);

    const unitReports = new Map<string, EngineOutlinePhase2BReport>();
    for (const message of history) {
      for (const rawReport of reportUnits(message)) {
        const matchedDomain = resolveDomainForReport(domains, rawReport);
        const report: EngineOutlinePhase2BReport = matchedDomain
          ? {
              ...rawReport,
              domainId: matchedDomain.domain_key || rawReport.domainId,
              domainTitle: matchedDomain.title || rawReport.domainTitle,
            }
          : rawReport;
        const mapKey =
          isProvisionalOutlineId(report.unitId) && report.unitTitle?.trim()
            ? `${String(report.domainId || report.domainTitle || 'domain').trim().toLowerCase()}::${normalized(report.unitTitle)}`
            : outlineWorkflowKey(report);
        unitReports.set(mapKey, report);
      }
    }
    const perDomainPosition = new Map<string, number>();
    const unitPayloads = [...unitReports.values()].flatMap(report => {
      const domain = resolveDomainForReport(domains, report);
      if (!domain?.id) return [];
      const rawKey = unitKey(report);
      const stored =
        baseState.units.find(
          row =>
            row.domain_id === domain.id &&
            normalized(row.title) === normalized(report.unitTitle),
        ) ??
        (!isProvisionalOutlineId(rawKey) ||
        !baseState.units.some(
          row =>
            row.domain_id === domain.id &&
            row.unit_key === rawKey &&
            normalized(row.title) !== normalized(report.unitTitle),
        )
          ? baseState.units.find(row => row.domain_id === domain.id && row.unit_key === rawKey)
          : undefined);
      const key =
        stored?.unit_key ??
        (baseState.units.some(
          row =>
            row.domain_id === domain.id &&
            row.unit_key === rawKey &&
            normalized(row.title) !== normalized(report.unitTitle),
        )
          ? sluggedUnitKey(report.unitTitle, rawKey)
          : rawKey);
      const position = perDomainPosition.get(domain.id) ?? 0;
      perDomainPosition.set(domain.id, position + 1);
      const nextReport = stored?.status === 'completed' ? stored.unit_report : report;
      const nextChapterMap =
        stored?.status === 'completed' ? stored.chapter_map : report.chapters;
      const payload = {
        ...(stored?.id ? { id: stored.id, revision: stored.revision } : {}),
        domain_id: domain.id,
        unit_key: stored?.unit_key ?? key,
        title: report.unitTitle,
        order_index: stored?.order_index ?? position,
        unit_report: nextReport,
        chapter_map: nextChapterMap,
        status: stored?.status ?? 'awaiting_review',
        archived_at: null,
      };
      if (
        stored?.id &&
        stored.unit_key === payload.unit_key &&
        stored.title === payload.title &&
        stored.order_index === payload.order_index &&
        canonicalJson(stored.unit_report) === canonicalJson(payload.unit_report) &&
        canonicalJson(stored.chapter_map ?? []) === canonicalJson(payload.chapter_map) &&
        stored.status === payload.status &&
        !stored.archived_at
      ) {
        return [];
      }
      return [payload];
    });
    const savedUnits = await rpcRows<OutlineUnitRow>(
      client,
      'aura_outline_units_sync',
      unitPayloads,
    );
    let units = mergeRows(baseState.units, savedUnits);

    const domainMapPayloads = domains.flatMap(domain => {
      const children = units
        .filter(unit => unit.domain_id === domain.id && !unit.archived_at && unit.id)
        .sort((a, b) => a.order_index - b.order_index)
        .map(unit => ({ unit_id: unit.id!, title: unit.title }));
      if (
        canonicalJson(children) === canonicalJson(domain.proposed_unit_map ?? []) ||
        !domain.id ||
        !domain.revision
      ) return [];
      return [{
        id: domain.id,
        revision: domain.revision,
        subject_id: domain.subject_id,
        source_id: domain.source_id,
        domain_key: domain.domain_key,
        title: domain.title,
        order_index: domain.order_index,
        domain_report: domain.domain_report,
        proposed_unit_map: children,
        status: domain.status,
        archived_at: domain.archived_at ?? null,
      }];
    });
    const mappedDomains = await rpcRows<OutlineDomainRow>(
      client,
      'aura_outline_domains_sync',
      domainMapPayloads,
    );
    domains = mergeRows(domains, mappedDomains).map(normalizeOutlineDomainRow);

    const workflowPayloads = units.flatMap(unit => {
      if (!unit.id) return [];
      const stored = baseState.workflows.find(row => row.unit_id === unit.id);
      const phase3Report = latestMatching(
        history,
        message => message.phase3Report,
        report => unitMatches(report, unit),
      );
      const phase4Report = latestMatching(
        history,
        message => message.phase4Report,
        report => unitMatches(report, unit),
      );
      const phase5Report = latestMatching(
        history,
        message => message.phase5Report,
        report => unitMatches(report, unit),
      );
      const generation = [...history].reverse().find(message => {
        const generated = message.generatedResult;
        return Boolean(
          generated?.outlineWorkflow && unitMatches(generated.outlineWorkflow, unit),
        );
      });
      if (
        unit.status !== 'completed' &&
        !stored &&
        !phase3Report &&
        !phase4Report &&
        !phase5Report &&
        !generation
      ) {
        return [];
      }
      const proposalStatus =
        generation?.proposalStatus || generation?.generatedResult?.status || null;
      const proposalId = generation?.generatedResult?.proposalId ?? null;
      const hasApprovedPhase6Report = Boolean(
        stored?.id && approvedReport(baseState.reports, 6, { workflowId: stored.id }),
      );
      const approvedStoredP3 = stored?.id
        ? approvedReport(baseState.reports, 3, { workflowId: stored.id })
        : null;
      const approvedStoredP4 = stored?.id
        ? approvedReport(baseState.reports, 4, { workflowId: stored.id })
        : null;
      const approvedStoredP5 = stored?.id
        ? approvedReport(baseState.reports, 5, { workflowId: stored.id })
        : null;
      const phase3Completed =
        stored?.phase_3.status === 'completed' || stored?.phase_3.status === 'approved';
      const phase4Completed =
        stored?.phase_4.status === 'completed' || stored?.phase_4.status === 'approved';
      const phase5Completed =
        stored?.phase_5.status === 'completed' || stored?.phase_5.status === 'approved';
      const phase6Completed =
        stored?.phase_6.status === 'completed' ||
        stored?.phase_6.status === 'approved' ||
        proposalStatus === 'approved' ||
        hasApprovedPhase6Report;
      const phase3Status: OutlineWorkflowPhaseStatus = phase3Completed
        ? 'completed'
        : phase3Report
          ? 'awaiting_review'
          : 'ready';
      const phase4Status: OutlineWorkflowPhaseStatus = phase4Completed
        ? 'completed'
          : !phase4Report
          ? phase3Completed
            ? 'ready'
            : 'not_started'
          : phase4Report.progress?.status === 'paused'
            ? 'paused'
            : phase4Report.progress?.status === 'running'
              ? 'running'
              : isOutlinePhase4ReportComplete(phase4Report)
                ? 'awaiting_review'
                : 'running';
      const phase5Status: OutlineWorkflowPhaseStatus = phase5Completed
        ? 'completed'
        : !phase5Report
          ? phase4Completed
            ? 'ready'
            : 'not_started'
          : phase5Report.progress?.status === 'paused'
            ? 'paused'
            : phase5Report.progress?.status === 'running'
              ? 'running'
              : isOutlinePhase5ReportComplete(phase5Report)
                ? 'awaiting_review'
                : 'running';
      const phase6Status: OutlineWorkflowPhaseStatus = phase6Completed
        ? 'completed'
        : proposalStatus === 'declined'
          ? 'rejected'
          : proposalId
            ? 'awaiting_review'
            : phase5Completed
              ? 'ready'
              : 'not_started';
      const activePhase: 3 | 4 | 5 | 6 =
        phase6Status !== 'not_started'
          ? 6
          : phase5Status !== 'not_started'
            ? 5
            : phase4Status !== 'not_started'
              ? 4
              : 3;
      const workflowStatus: OutlineWorkflowRow['workflow_status'] =
        phase6Status === 'completed'
          ? 'completed'
          : phase4Status === 'paused' || phase5Status === 'paused'
            ? 'paused'
            : [phase3Status, phase4Status, phase5Status, phase6Status].includes('awaiting_review')
              ? 'awaiting_review'
              : 'running';
      const payload = {
        ...(stored?.id ? { id: stored.id, revision: stored.revision } : {}),
        unit_id: unit.id,
        workspace_id:
          identity.workspaceId && isUuid(identity.workspaceId) ? identity.workspaceId : null,
        chat_id: identity.chatId && isUuid(identity.chatId) ? identity.chatId : null,
        active_phase: activePhase,
        workflow_status: workflowStatus,
        phase_3: phase(
          phase3Status,
          phase3Completed
            ? ((approvedStoredP3?.report &&
              typeof approvedStoredP3.report === 'object' &&
              Array.isArray((approvedStoredP3.report as EngineOutlinePhase3Report).chapters)
                ? (approvedStoredP3.report as EngineOutlinePhase3Report)
                : undefined) ?? stored?.phase_3.report)
            : phase3Report,
        ),
        phase_4: phase(
          phase4Status,
          phase4Completed
            ? ((approvedStoredP4?.report &&
              typeof approvedStoredP4.report === 'object' &&
              Array.isArray((approvedStoredP4.report as EngineOutlinePhase4Report).chapters)
                ? (approvedStoredP4.report as EngineOutlinePhase4Report)
                : undefined) ?? stored?.phase_4.report)
            : phase4Report,
          {
          error: phase4Report?.progress?.lastError ?? null,
        }),
        phase_5: phase(
          phase5Status,
          phase5Completed
            ? ((approvedStoredP5?.report &&
              typeof approvedStoredP5.report === 'object' &&
              Array.isArray((approvedStoredP5.report as EngineOutlinePhase5Report).chapters)
                ? (approvedStoredP5.report as EngineOutlinePhase5Report)
                : undefined) ?? stored?.phase_5.report)
            : phase5Report,
          {
          error: phase5Report?.progress?.lastError ?? null,
        }),
        phase_6: phase(phase6Status, null, {
          proposalId: phase6Completed ? stored?.phase_6.proposalId : proposalId,
        }),
      };
      if (
        stored?.id &&
        stored.workspace_id === payload.workspace_id &&
        stored.chat_id === payload.chat_id &&
        stored.active_phase === payload.active_phase &&
        stored.workflow_status === payload.workflow_status &&
        canonicalJson(stored.phase_3) === canonicalJson(payload.phase_3) &&
        canonicalJson(stored.phase_4) === canonicalJson(payload.phase_4) &&
        canonicalJson(stored.phase_5) === canonicalJson(payload.phase_5) &&
        canonicalJson(stored.phase_6) === canonicalJson(payload.phase_6)
      ) {
        return [];
      }
      return [payload];
    });
    const savedWorkflows = await rpcRows<OutlineWorkflowRow>(
      client,
      'aura_outline_workflows_sync_v2',
      workflowPayloads,
    );
    let workflows = mergeRows(baseState.workflows, savedWorkflows);
    let reports = baseState.reports.filter(row => !row.id.startsWith('fallback-'));
    const rememberReport = (report: OutlineReportRow | null) => {
      if (report) reports = mergeRows(reports, [report]);
      return report;
    };
    const reportCreationErrors: Error[] = [];
    const tryCreateReport = async (
      input: Parameters<typeof createReport>[1],
      required = false,
    ): Promise<OutlineReportRow | null> => {
      try {
        return await createReport(client, input);
      } catch (error) {
        const normalizedError =
          error instanceof Error ? error : new Error('Could not store Outline report.');
        reportCreationErrors.push(normalizedError);
        if (required) throw normalizedError;
        return null;
      }
    };
    const tryApproveBackfilledReport = async (
      reportRow: OutlineReportRow | null,
      note: string,
      required = false,
    ): Promise<OutlineReportRow | null> => {
      if (!reportRow) return null;
      if (reportRow.status === 'approved') return rememberReport(reportRow);
      try {
        await decideOutlineReport(client, reportRow, 'approved', note);
        return rememberReport({ ...reportRow, status: 'approved' });
      } catch (error) {
        const normalizedError =
          error instanceof Error ? error : new Error('Could not approve parent Outline report.');
        reportCreationErrors.push(normalizedError);
        if (required) throw normalizedError;
        return null;
      }
    };

    for (const report of domainReports.values()) {
      const domain = domains.find(
        row =>
          row.domain_key === domainKey(report) ||
          normalized(row.title) === normalized(report.title),
      );
      if (!domain?.id) continue;
      rememberReport(await tryCreateReport({
        ownerType: 'domain',
        ownerId: domain.id,
        phase: 1,
        report: report as unknown as Record<string, unknown>,
      }));
    }

    for (const message of history) {
      const report = message.phase2aReport;
      if (!report) continue;
      const domain = resolveDomainForReport(domains, report);
      const parent = domain?.id
        ? approvedReport(reports, 1, { domainId: domain.id })
        : null;
      if (!domain?.id || !parent) continue;
      rememberReport(await tryCreateReport({
        ownerType: 'domain',
        ownerId: domain.id,
        phase: 2,
        report: report as unknown as Record<string, unknown>,
        parentReportId: parent.id,
      }));
    }

    for (const report of unitReports.values()) {
      const domain = resolveDomainForReport(domains, report);
      const unit = units.find(
        row =>
          row.domain_id === domain?.id &&
          unitMatches(report, row),
      );
      const parent = domain?.id
        ? approvedReport(reports, 2, { domainId: domain.id }) ??
          approvedReport(reports, 1, { domainId: domain.id })
        : null;
      if (!unit?.id || !parent) continue;
      rememberReport(await tryCreateReport({
        ownerType: 'unit',
        ownerId: unit.id,
        phase: 2,
        report: report as unknown as Record<string, unknown>,
        parentReportId: parent.id,
      }));
    }

    for (const unit of units) {
      if (!unit.id) continue;
      const workflow = workflows.find(row => row.unit_id === unit.id);
      if (!workflow?.id) continue;
      const phase3Report = latestMatching(
        history,
        message => message.phase3Report,
        report => unitMatches(report, unit),
      );
      const phase4Report = latestMatching(
        history,
        message => message.phase4Report,
        report => unitMatches(report, unit),
      );
      const phase5Report = latestMatching(
        history,
        message => message.phase5Report,
        report => unitMatches(report, unit),
      );
      const phase2Parent = approvedReport(reports, 2, { unitId: unit.id });
      if (phase3Report && phase2Parent) {
        rememberReport(await tryCreateReport({
          ownerType: 'workflow',
          ownerId: workflow.id,
          phase: 3,
          report: phase3Report as unknown as Record<string, unknown>,
          parentReportId: phase2Parent.id,
        }));
      }
      const phase3Parent = approvedReport(reports, 3, { workflowId: workflow.id });
      if (phase4Report && phase3Parent) {
        rememberReport(await tryCreateReport({
          ownerType: 'workflow',
          ownerId: workflow.id,
          phase: 4,
          report: phase4Report as unknown as Record<string, unknown>,
          parentReportId: phase3Parent.id,
        }));
      }
      const phase4Parent = approvedReport(reports, 4, { workflowId: workflow.id });
      if (phase5Report && phase4Parent) {
        rememberReport(await tryCreateReport({
          ownerType: 'workflow',
          ownerId: workflow.id,
          phase: 5,
          report: phase5Report as unknown as Record<string, unknown>,
          parentReportId: phase4Parent.id,
        }));
      }
      let phase5Parent = approvedReport(reports, 5, { workflowId: workflow.id });
      const generation = [...history].reverse().find(message => {
        const generated = message.generatedResult;
        return Boolean(
          generated?.outlineWorkflow && unitMatches(generated.outlineWorkflow, unit),
        );
      });
      const proposalId =
        generation?.generatedResult?.snapshot?.proposalId ||
        generation?.generatedResult?.proposalId;
      const generationStatus =
        generation?.proposalStatus || generation?.generatedResult?.status || 'pending';
      const phase6Report = phase6ReportPayloadFromGeneration(generation?.generatedResult);
      const hasTerminalPhase6ReportForProposal = Boolean(
        proposalId &&
          reports.some(
            row =>
              row.phase === 6 &&
              row.workflow_id === workflow.id &&
              (row.proposal_id === proposalId ||
                row.proposal_id?.split(':')[0] === proposalId.split(':')[0]) &&
              (row.status === 'approved' || row.status === 'rejected'),
          ),
      );
      if (
        !phase5Parent &&
        proposalId &&
        phase6Report &&
        generationStatus === 'pending' &&
        !hasTerminalPhase6ReportForProposal
      ) {
        const requireChain = Boolean(options?.requirePhase6Report);
        const domain = domains.find(row => row.id === unit.domain_id);
        if (domain?.id) {
          let p1Parent = approvedReport(reports, 1, { domainId: domain.id });
          if (!p1Parent) {
            const p1Payload: Record<string, unknown> =
              domain.domain_report && typeof domain.domain_report === 'object'
                ? (domain.domain_report as unknown as Record<string, unknown>)
                : { id: domain.domain_key, title: domain.title };
            const p1Candidate =
              reports.find(
                r =>
                  r.phase === 1 &&
                  r.domain_id === domain.id &&
                  r.status === 'awaiting_review',
              ) ??
              rememberReport(
                await tryCreateReport(
                  {
                    ownerType: 'domain',
                    ownerId: domain.id,
                    phase: 1,
                    report: p1Payload,
                  },
                  requireChain,
                ),
              );
            p1Parent = await tryApproveBackfilledReport(
              p1Candidate ?? null,
              'Backfilled from completed Domain',
              requireChain,
            );
          }
          let p2Parent = approvedReport(reports, 2, { unitId: unit.id });
          if (!p2Parent && p1Parent) {
            const baseP2Payload: Record<string, unknown> =
              unit.unit_report && typeof unit.unit_report === 'object'
                ? (unit.unit_report as unknown as Record<string, unknown>)
                : {
                    domainId: domain.domain_key,
                    domainTitle: domain.title,
                    unitId: unit.unit_key,
                    unitTitle: unit.title,
                    chapters: unit.chapter_map ?? [],
                  };
            const hasMismatchedP2 = reports.some(
              r =>
                r.phase === 2 &&
                r.report_kind === 'unit' &&
                r.unit_id === unit.id &&
                r.status === 'awaiting_review' &&
                r.parent_report_id !== p1Parent.id,
            );
            const p2Payload = hasMismatchedP2
              ? { ...baseP2Payload, _parentReportId: p1Parent.id }
              : baseP2Payload;
            const p2Candidate =
              reports.find(
                r =>
                  r.phase === 2 &&
                  r.report_kind === 'unit' &&
                  r.unit_id === unit.id &&
                  r.status === 'awaiting_review' &&
                  r.parent_report_id === p1Parent.id,
              ) ??
              rememberReport(
                await tryCreateReport(
                  {
                    ownerType: 'unit',
                    ownerId: unit.id,
                    phase: 2,
                    report: p2Payload,
                    parentReportId: p1Parent.id,
                  },
                  requireChain,
                ),
              );
            p2Parent = await tryApproveBackfilledReport(
              p2Candidate ?? null,
              'Backfilled from completed Unit',
              requireChain,
            );
          }
          let p3Parent = approvedReport(reports, 3, { workflowId: workflow.id });
          const baseP3Payload: Record<string, unknown> =
            (phase3Report as unknown as Record<string, unknown> | undefined) ??
            (workflow.phase_3?.report && typeof workflow.phase_3.report === 'object'
              ? (workflow.phase_3.report as unknown as Record<string, unknown>)
              : {
                  domainId: domain.domain_key,
                  domainTitle: domain.title,
                  unitId: unit.unit_key,
                  unitTitle: unit.title,
                  chapters: unit.chapter_map ?? [],
                });
          if (!p3Parent && p2Parent) {
            const hasMismatchedP3 = reports.some(
              r =>
                r.phase === 3 &&
                r.workflow_id === workflow.id &&
                r.status === 'awaiting_review' &&
                r.parent_report_id !== p2Parent.id,
            );
            const p3Payload = hasMismatchedP3
              ? { ...baseP3Payload, _parentReportId: p2Parent.id }
              : baseP3Payload;
            const p3Candidate =
              reports.find(
                r =>
                  r.phase === 3 &&
                  r.workflow_id === workflow.id &&
                  r.status === 'awaiting_review' &&
                  r.parent_report_id === p2Parent.id,
              ) ??
              rememberReport(
                await tryCreateReport(
                  {
                    ownerType: 'workflow',
                    ownerId: workflow.id,
                    phase: 3,
                    report: p3Payload,
                    parentReportId: p2Parent.id,
                  },
                  requireChain,
                ),
              );
            p3Parent = await tryApproveBackfilledReport(
              p3Candidate ?? null,
              'Backfilled from completed Phase 3',
              requireChain,
            );
          }
          let p4Parent = approvedReport(reports, 4, { workflowId: workflow.id });
          const baseP4Payload: Record<string, unknown> =
            (phase4Report as unknown as Record<string, unknown> | undefined) ??
            (workflow.phase_4?.report && typeof workflow.phase_4.report === 'object'
              ? (workflow.phase_4.report as unknown as Record<string, unknown>)
              : {
                  domainId: domain.domain_key,
                  domainTitle: domain.title,
                  unitId: unit.unit_key,
                  unitTitle: unit.title,
                  chapters: unit.chapter_map ?? [],
                  progress: {
                    status: 'completed',
                    completedChapters: (unit.chapter_map ?? []).length,
                    totalChapters: (unit.chapter_map ?? []).length,
                  },
                });
          if (!p4Parent && p3Parent) {
            const hasMismatchedP4 = reports.some(
              r =>
                r.phase === 4 &&
                r.workflow_id === workflow.id &&
                r.status === 'awaiting_review' &&
                r.parent_report_id !== p3Parent.id,
            );
            const p4Payload = hasMismatchedP4
              ? { ...baseP4Payload, _parentReportId: p3Parent.id }
              : baseP4Payload;
            const p4Candidate =
              reports.find(
                r =>
                  r.phase === 4 &&
                  r.workflow_id === workflow.id &&
                  r.status === 'awaiting_review' &&
                  r.parent_report_id === p3Parent.id,
              ) ??
              rememberReport(
                await tryCreateReport(
                  {
                    ownerType: 'workflow',
                    ownerId: workflow.id,
                    phase: 4,
                    report: p4Payload,
                    parentReportId: p3Parent.id,
                  },
                  requireChain,
                ),
              );
            p4Parent = await tryApproveBackfilledReport(
              p4Candidate ?? null,
              'Backfilled from completed Phase 4',
              requireChain,
            );
          }
          const baseP5Payload: Record<string, unknown> =
            (phase5Report as unknown as Record<string, unknown> | undefined) ??
            (workflow.phase_5?.report && typeof workflow.phase_5.report === 'object'
              ? (workflow.phase_5.report as unknown as Record<string, unknown>)
              : {
                  domainId: domain.domain_key,
                  domainTitle: domain.title,
                  unitId: unit.unit_key,
                  unitTitle: unit.title,
                  chapters: unit.chapter_map ?? [],
                  progress: {
                    status: 'completed',
                    completedChapters: (unit.chapter_map ?? []).length,
                    totalChapters: (unit.chapter_map ?? []).length,
                  },
                });
          if (!phase5Parent && p4Parent) {
            const hasMismatchedP5 = reports.some(
              r =>
                r.phase === 5 &&
                r.workflow_id === workflow.id &&
                r.status === 'awaiting_review' &&
                r.parent_report_id !== p4Parent.id,
            );
            const p5Payload = hasMismatchedP5
              ? { ...baseP5Payload, _parentReportId: p4Parent.id }
              : baseP5Payload;
            const p5Candidate =
              reports.find(
                r =>
                  r.phase === 5 &&
                  r.workflow_id === workflow.id &&
                  r.status === 'awaiting_review' &&
                  r.parent_report_id === p4Parent.id,
              ) ??
              rememberReport(
                await tryCreateReport(
                  {
                    ownerType: 'workflow',
                    ownerId: workflow.id,
                    phase: 5,
                    report: p5Payload,
                    parentReportId: p4Parent.id,
                  },
                  requireChain,
                ),
              );
            phase5Parent = await tryApproveBackfilledReport(
              p5Candidate ?? null,
              'Backfilled from completed Phase 5',
              requireChain,
            );
          }
          if (p1Parent) {
            domains = domains.map(d =>
              d.id === domain.id ? { ...d, status: 'completed' as const } : d,
            );
          }
          if (p2Parent) {
            units = units.map(u =>
              u.id === unit.id ? { ...u, status: 'completed' as const } : u,
            );
          }
          if (p3Parent || p4Parent || phase5Parent) {
            workflows = workflows.map(w =>
              w.id === workflow.id
                ? {
                    ...w,
                    phase_3: p3Parent
                      ? { ...w.phase_3, status: 'completed' as const, reportId: p3Parent.id }
                      : w.phase_3,
                    phase_4: p4Parent
                      ? { ...w.phase_4, status: 'completed' as const, reportId: p4Parent.id }
                      : w.phase_4,
                    phase_5: phase5Parent
                      ? { ...w.phase_5, status: 'completed' as const, reportId: phase5Parent.id }
                      : w.phase_5,
                  }
                : w,
            );
          }
        }
      }
      if (
        proposalId &&
        phase5Parent &&
        phase6Report &&
        generationStatus === 'pending' &&
        !hasTerminalPhase6ReportForProposal
      ) {
        rememberReport(
          await tryCreateReport(
            {
              ownerType: 'workflow',
              ownerId: workflow.id,
              phase: 6,
              report: phase6Report,
              parentReportId: phase5Parent.id,
              proposalId,
            },
            Boolean(options?.requirePhase6Report),
          ),
        );
      }
    }

    if (reportCreationErrors.length > 0) {
      console.warn('[outline-curriculum] report persistence', reportCreationErrors[0]);
    }

    const liveReturnedDomains = domains.filter(row => !row.archived_at);
    return {
      domains: liveReturnedDomains.length > 0 ? liveReturnedDomains : domains,
      units,
      workflows,
      reports,
    };
  };

  const operation = async (): Promise<OutlineCurriculumState> => {
    let baseState = current;
    if (baseState.domains.length === 0 && typeof client?.from === 'function') {
      try {
        baseState = await loadOutlineCurriculumState(client, identity, { includeArchived: true });
      } catch {
        baseState = current;
      }
    }
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        return await syncAgainstBaseState(baseState);
      } catch (error) {
        if (
          attempt === 0 &&
          isOutlineRevisionConflictError(error) &&
          typeof client?.from === 'function'
        ) {
          try {
            baseState = await loadOutlineCurriculumState(client, identity, {
              includeArchived: true,
            });
            continue;
          } catch {
            // Rethrow original conflict error when state reload fails.
          }
        }
        throw error;
      }
    }
    return baseState;
  };

  const queued = saveQueue.then(operation, operation).finally(() => {
    if (scopedInFlightSaves.get(dedupeKey) === queued) {
      scopedInFlightSaves.delete(dedupeKey);
    }
  });
  scopedInFlightSaves.set(dedupeKey, queued);
  saveQueue = queued.then(() => undefined, () => undefined);
  return queued;
}

export async function applyOutlinePhaseDecisionFallback(
  client: any,
  input: {
    phase: 1 | 2 | 3 | 4 | 5;
    decision: 'approved' | 'rejected';
    report: unknown;
    subjectId: string;
    sourceId: string;
    workspaceId?: string | null;
    chatId?: string | null;
  },
  current: OutlineCurriculumState,
): Promise<OutlineCurriculumState> {
  if (!client?.rpc || !isUuid(input.subjectId) || !isUuid(input.sourceId) || !input.report) {
    return current;
  }
  const applyOnce = async (
    baseState: OutlineCurriculumState,
  ): Promise<OutlineCurriculumState> => {
    let domains = [...baseState.domains];
    let units = [...baseState.units];
    let workflows = [...baseState.workflows];
    let reports = [...baseState.reports];
  const reportObj = input.report as Record<string, any>;

  if (input.phase === 1) {
    const domainReport = input.report as EngineOutlinePhase1DomainReport;
    const key = domainKey(domainReport);
    const stored = domains.find(
      row => row.domain_key === key || normalized(row.title) === normalized(domainReport.title),
    );
    const nextStatus: OutlineBlueprintStatus =
      input.decision === 'approved' ? 'completed' : 'cancelled';
    const savedDomains = await rpcRows<OutlineDomainRow>(client, 'aura_outline_domains_sync', [
      {
        ...(stored?.id ? { id: stored.id, revision: stored.revision } : {}),
        subject_id: stored?.subject_id ?? input.subjectId,
        source_id: stored?.source_id ?? input.sourceId,
        domain_key: stored?.domain_key ?? key,
        title: domainReport.title || stored?.title || 'Untitled Domain',
        order_index: stored?.order_index ?? domains.length,
        domain_report: domainReport,
        proposed_unit_map: stored?.proposed_unit_map ?? [],
        status: nextStatus,
        archived_at: null,
      },
    ]);
    domains = mergeRows(domains, savedDomains).map(normalizeOutlineDomainRow);
    const saved = domains.find(
      row => row.domain_key === key || normalized(row.title) === normalized(domainReport.title),
    );
    if (saved?.id) {
      const syntheticId = `fallback-p1-${saved.id}`;
      reports = mergeRows(reports, [
        {
          id: syntheticId,
          subject_id: saved.subject_id,
          source_id: saved.source_id,
          domain_id: saved.id,
          unit_id: null,
          workflow_id: null,
          phase: 1,
          report_kind: 'domain',
          report_revision: 1,
          report: domainReport as unknown as Record<string, unknown>,
          report_hash: '0'.repeat(32),
          status: input.decision,
        },
      ]);
    }
    return { domains, units, workflows, reports };
  }

  if (input.phase === 2 && !reportObj?.unitId && Array.isArray(reportObj?.subdomains)) {
    const phase2a = input.report as EngineOutlinePhase2AReport;
    const stored = resolveDomainForReport(domains, phase2a);
    if (stored?.id) {
      if (input.decision === 'approved' && stored.status !== 'completed') {
        const savedDomains = await rpcRows<OutlineDomainRow>(client, 'aura_outline_domains_sync', [
          {
            id: stored.id,
            revision: stored.revision,
            subject_id: stored.subject_id,
            source_id: stored.source_id,
            domain_key: stored.domain_key,
            title: stored.title,
            order_index: stored.order_index,
            domain_report: stored.domain_report,
            proposed_unit_map: stored.proposed_unit_map ?? [],
            status: 'in_progress',
            archived_at: stored.archived_at ?? null,
          },
        ]);
        domains = mergeRows(domains, savedDomains).map(normalizeOutlineDomainRow);
      }
      reports = mergeRows(reports, [
        {
          id: `fallback-p2a-${stored.id}`,
          subject_id: stored.subject_id,
          source_id: stored.source_id,
          domain_id: stored.id,
          unit_id: null,
          workflow_id: null,
          phase: 2,
          report_kind: 'phase_2a',
          report_revision: 1,
          report: phase2a as unknown as Record<string, unknown>,
          report_hash: '0'.repeat(32),
          status: input.decision,
        },
      ]);
    }
    return { domains, units, workflows, reports };
  }

  if (input.phase === 2) {
    const unitReport = input.report as EngineOutlinePhase2BReport;
    const domain =
      resolveDomainForReport(domains, unitReport) ??
      domains[0];
    if (domain?.id) {
      const key = unitKey(unitReport);
      const stored = units.find(
        row =>
          row.domain_id === domain.id &&
          unitMatches(unitReport, row),
      );
      const nextStatus: OutlineBlueprintStatus =
        input.decision === 'approved' ? 'completed' : 'cancelled';
      const savedUnits = await rpcRows<OutlineUnitRow>(client, 'aura_outline_units_sync', [
        {
          ...(stored?.id ? { id: stored.id, revision: stored.revision } : {}),
          domain_id: domain.id,
          unit_key: stored?.unit_key ?? key,
          title: unitReport.unitTitle || stored?.title || 'Untitled Unit',
          order_index: stored?.order_index ?? units.filter(u => u.domain_id === domain.id).length,
          unit_report: unitReport,
          chapter_map: unitReport.chapters ?? [],
          status: nextStatus,
          archived_at: null,
        },
      ]);
      units = mergeRows(units, savedUnits);
      const saved = units.find(
        row =>
          row.domain_id === domain.id &&
          (row.unit_key === key || normalized(row.title) === normalized(unitReport.unitTitle)),
      );
      if (saved?.id) {
        reports = mergeRows(reports, [
          {
            id: `fallback-p2-${saved.id}`,
            subject_id: domain.subject_id,
            source_id: domain.source_id,
            domain_id: null,
            unit_id: saved.id,
            workflow_id: null,
            phase: 2,
            report_kind: 'unit',
            report_revision: 1,
            report: unitReport as unknown as Record<string, unknown>,
            report_hash: '0'.repeat(32),
            status: input.decision,
          },
        ]);
      }
    }
    return { domains, units, workflows, reports };
  }

  const unit = units.find(row => unitMatches(reportObj, row));
  if (unit?.id) {
    const stored = workflows.find(row => row.unit_id === unit.id);
    const phaseKey = `phase_${input.phase}` as 'phase_3' | 'phase_4' | 'phase_5';
    const nextPhaseStatus: OutlineWorkflowPhaseStatus =
      input.decision === 'approved' ? 'completed' : 'rejected';
    const nextActivePhase: 3 | 4 | 5 | 6 =
      input.decision === 'approved'
        ? ((Math.min(6, input.phase + 1) as 3 | 4 | 5 | 6))
        : (input.phase as 3 | 4 | 5);
    const payload = {
      ...(stored?.id ? { id: stored.id, revision: stored.revision } : {}),
      unit_id: unit.id,
      workspace_id: input.workspaceId && isUuid(input.workspaceId) ? input.workspaceId : null,
      chat_id: input.chatId && isUuid(input.chatId) ? input.chatId : null,
      active_phase: nextActivePhase,
      workflow_status: 'running' as const,
      phase_3: stored?.phase_3 ?? phase('not_started'),
      phase_4: stored?.phase_4 ?? phase('not_started'),
      phase_5: stored?.phase_5 ?? phase('not_started'),
      phase_6: stored?.phase_6 ?? phase('not_started'),
      [phaseKey]: phase(nextPhaseStatus, input.report),
    };
    const savedWorkflows = await rpcRows<OutlineWorkflowRow>(
      client,
      'aura_outline_workflows_sync_v2',
      [payload],
    );
    workflows = mergeRows(workflows, savedWorkflows);
  }
  return { domains, units, workflows, reports };
  };

  let baseState = current;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await applyOnce(baseState);
    } catch (error) {
      if (
        attempt === 0 &&
        isOutlineRevisionConflictError(error) &&
        typeof client?.from === 'function'
      ) {
        try {
          baseState = await loadOutlineCurriculumState(client, {
            subjectId: input.subjectId,
            sourceId: input.sourceId,
          });
          continue;
        } catch {
          // Rethrow original conflict error when state reload fails.
        }
      }
      throw error;
    }
  }
  return baseState;
}
