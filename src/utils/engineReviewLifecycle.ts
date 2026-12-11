import { z } from 'zod';
import { applyReviewedOutput, reviewChanges, reviewReportSchema, validateReviewOutput } from './engineReview';
import type { EngineStage } from './engineValidation';

export const reviewProposalSchema = z.object({
  proposalId: z.string().min(1),
  targetId: z.string().min(1),
  revision: z.string().min(1),
  stage: z.enum(['Resource', 'Practice', 'Quiz', 'Present', 'Lesson', 'Outline']),
  chapter: z.string().min(1),
  target: z.string().optional(),
  context: z.object({
    className: z.string().min(1), subject: z.string().min(1), chapter: z.string().min(1),
    parts: z.array(z.string()).optional(), segments: z.array(z.string()),
  }).strict(),
  before: z.unknown(),
  after: z.unknown(),
  report: reviewReportSchema,
}).strict();

export type ReviewProposal = z.infer<typeof reviewProposalSchema>;
export type ReviewTarget = { targetId: string; revision: string; value: unknown };
export type ReviewPersistence = {
  read: (targetId: string, stage: EngineStage) => Promise<ReviewTarget>;
  commit: (input: { targetId: string; stage: EngineStage; expectedRevision: string; value: unknown; proposalId: string }) => Promise<void>;
  isCommitted?: (input: { targetId: string; stage: EngineStage; expectedRevision: string; value: unknown; proposalId: string }) => Promise<boolean>;
};

type ReviewPath = (string | number)[];

function valueAt(document: unknown, path: ReviewPath): unknown {
  return path.reduce<unknown>((value, key) => value !== null && typeof value === 'object' && Object.hasOwn(value, key)
    ? (value as Record<string | number, unknown>)[key] : undefined, document);
}

function containsPath(parent: ReviewPath, child: ReviewPath): boolean {
  return parent.length <= child.length && parent.every((key, index) => String(key) === String(child[index]));
}

function proposalChanges(before: unknown, after: unknown, path: ReviewPath = []): ReturnType<typeof reviewChanges> {
  const identified = (value: unknown): value is Record<string, unknown>[] => Array.isArray(value)
    && value.every(entry => entry !== null && typeof entry === 'object' && typeof entry.id === 'string');
  if (identified(before) && identified(after)) {
    const oldItems = new Map(before.map(entry => [entry.id, entry]));
    const newItems = new Map(after.map(entry => [entry.id, entry]));
    const changes = before.flatMap((entry, index) => newItems.has(entry.id) ? [] : reviewChanges(entry, undefined, [...path, index]));
    after.forEach((entry, index) => changes.push(...proposalChanges(oldItems.get(entry.id), entry, [...path, index])));
    const oldOrder = before.filter(entry => newItems.has(entry.id)).map(entry => entry.id);
    const newOrder = after.filter(entry => oldItems.has(entry.id)).map(entry => entry.id);
    if (JSON.stringify(oldOrder) !== JSON.stringify(newOrder)) changes.push({ path, kind: 'changed', before, after });
    return changes;
  }
  if (before !== null && after !== null && typeof before === 'object' && typeof after === 'object'
    && !Array.isArray(before) && !Array.isArray(after)) {
    const oldRecord = before as Record<string, unknown>;
    const newRecord = after as Record<string, unknown>;
    return [...new Set([...Object.keys(oldRecord), ...Object.keys(newRecord)])]
      .filter(key => key !== 'id' && key !== 'index_id')
      .flatMap(key => proposalChanges(oldRecord[key], newRecord[key], [...path, key]));
  }
  return reviewChanges(before, after, path);
}

function validateReportChanges(proposal: ReviewProposal) {
  const changes = proposalChanges(proposal.before, proposal.after);
  const beforeIds = collectIdentities(proposal.before);
  const afterIds = collectIdentities(proposal.after);
  const reported = proposal.report.changes;
  const seen = new Set<string>();
  for (const change of reported) {
    const key = JSON.stringify(change.path.map(String));
    if (seen.has(key)) throw new Error('The report repeats an affected location.');
    seen.add(key);
    const before = valueAt(proposal.before, change.path);
    const after = valueAt(proposal.after, change.path);
    const removedIdentity = before !== null && typeof before === 'object'
      && typeof (before as Record<string, unknown>).id === 'string'
      && !afterIds.has((before as { id: string }).id);
    const addedIdentity = after !== null && typeof after === 'object'
      && typeof (after as Record<string, unknown>).id === 'string'
      && !beforeIds.has((after as { id: string }).id);
    const action = before === undefined || addedIdentity && !removedIdentity ? 'added' : after === undefined || removedIdentity ? 'removed' : 'updated';
    const matchingChanges = changes.filter(actual => containsPath(change.path, actual.path));
    const pureArrayAddition =
      Array.isArray(before) &&
      Array.isArray(after) &&
      after.length > before.length &&
      matchingChanges.length > 0 &&
      matchingChanges.every(actual => actual.kind === 'added');
    const actionMatches =
      change.action === action || (pureArrayAddition && change.action === 'added');
    if (!actionMatches || matchingChanges.length === 0) {
      throw new Error(`The report does not match the actual change at ${change.path.join(' → ') || 'JSON'}.`);
    }
  }
  if (changes.some(actual => !reported.some(change => containsPath(change.path, actual.path)))) {
    throw new Error('The report must include every content change.');
  }
}

function collectIdentities(document: unknown) {
  const found = new Map<string, { owner: string; value: Record<string, unknown>; path: ReviewPath }>();
  const visit = (value: unknown, path: ReviewPath, owner: string) => {
    if (value === null || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      value.forEach((entry, index) => visit(entry, [...path, index], owner));
      return;
    }
    const record = value as Record<string, unknown>;
    let childOwner = owner;
    if (typeof record.id === 'string') {
      if (found.has(record.id)) throw new Error('Review content contains a duplicate identity.');
      found.set(record.id, { owner, value: record, path });
      childOwner = `id:${record.id}`;
    }
    for (const [key, child] of Object.entries(record)) visit(child, [...path, key], `${childOwner}/${key}`);
  };
  visit(document, [], 'root');
  return found;
}

function identityPayload(value: Record<string, unknown>): string {
  const canonical = (entry: unknown): unknown => {
    if (Array.isArray(entry)) return entry.map(canonical);
    if (entry !== null && typeof entry === 'object') return Object.fromEntries(Object.entries(entry)
      .filter(([key]) => key !== 'id' && key !== 'index_id')
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, child]) => [key, canonical(child)]));
    return entry;
  };
  return JSON.stringify(canonical(value));
}

function validateIdentities(proposal: ReviewProposal) {
  const before = collectIdentities(proposal.before);
  const after = collectIdentities(proposal.after);
  for (const [id, item] of before) {
    const next = after.get(id);
    if (!next) {
      const disclosed = proposal.report.changes.some(change => change.action === 'removed'
        && containsPath(change.path, item.path) && (valueAt(proposal.after, change.path) === undefined
          || typeof (valueAt(proposal.before, change.path) as { id?: unknown } | undefined)?.id === 'string'
          && !after.has((valueAt(proposal.before, change.path) as { id: string }).id)));
      if (!disclosed) throw new Error('Existing content identities cannot be replaced or silently removed by a proposal.');
      continue;
    }
    if (item.owner !== next.owner) throw new Error('Existing content identities cannot move to another owner.');
    const oldPayload = identityPayload(item.value);
    const newPayload = identityPayload(next.value);
    if (oldPayload !== newPayload && [...before].some(([otherId, other]) => otherId !== id
      && other.owner === item.owner && identityPayload(other.value) === newPayload)) {
      throw new Error('Existing content identities cannot be reassigned between items.');
    }
  }
  for (const [id, item] of after) {
    if (!before.has(id) && [...before.values()].some(old => old.owner === item.owner
      && !after.has(String(old.value.id)) && identityPayload(old.value) === identityPayload(item.value))) {
      throw new Error('Existing content identities cannot be replaced by new identities.');
    }
  }
}

export function captureReviewProposal(input: ReviewProposal): ReviewProposal {
  const proposal = reviewProposalSchema.parse(structuredClone(input));
  const validation = validateReviewOutput(proposal.stage, JSON.stringify(proposal.after), proposal.before);
  if (!validation.valid) throw new Error(validation.issues.map(issue => `${issue.path}: ${issue.message}`).join('; '));
  applyReviewedOutput(proposal.stage, proposal.before, proposal.before, JSON.stringify(proposal.after));
  validateIdentities(proposal);
  validateReportChanges(proposal);
  return proposal;
}

export function createReviewLifecycle(persistence?: ReviewPersistence) {
  let proposal: ReviewProposal | null = null;
  let decision: 'pending' | 'approved' | 'declined' = 'pending';
  let busy = false;
  return {
    receive(input: ReviewProposal) {
      if (busy) throw new Error('Wait for the current approval to finish.');
      proposal = captureReviewProposal(input);
      decision = 'pending';
      return structuredClone(proposal);
    },
    snapshot() { return { proposal: structuredClone(proposal), decision, busy }; },
    decline() {
      if (!proposal || decision !== 'pending' || busy) throw new Error('No pending review can be declined.');
      decision = 'declined';
    },
    async approve() {
      if (!proposal || decision !== 'pending' || busy) throw new Error('No pending review can be approved.');
      if (!persistence) throw new Error('Approval saving is not connected. Original content is unchanged.');
      busy = true;
      try {
        const capturedValue = applyReviewedOutput(proposal.stage, proposal.before, proposal.before, JSON.stringify(proposal.after));
        if (await persistence.isCommitted?.({ targetId: proposal.targetId, stage: proposal.stage, expectedRevision: proposal.revision, value: capturedValue, proposalId: proposal.proposalId })) {
          decision = 'approved';
          return structuredClone(capturedValue);
        }
        const current = await persistence.read(proposal.targetId, proposal.stage);
        if (current.targetId === proposal.targetId && reviewChanges(current.value, capturedValue).length === 0) {
          decision = 'approved';
          return structuredClone(current.value);
        }
        if (current.targetId !== proposal.targetId || current.revision !== proposal.revision) throw new Error('The content changed after this proposal was captured. Generate a new review.');
        const value = applyReviewedOutput(proposal.stage, proposal.before, current.value, JSON.stringify(proposal.after));
        await persistence.commit({ targetId: proposal.targetId, stage: proposal.stage, expectedRevision: proposal.revision, value, proposalId: proposal.proposalId });
        decision = 'approved';
        return structuredClone(value);
      } finally { busy = false; }
    },
  };
}
