import type { EngineConfirmGenerationAction } from './engineRequestHandler';
import {
  applyReviewedOutput,
  reviewChanges,
  reviewReportSchema,
  validateReviewOutput,
  type ReviewContext,
  type ReviewReport,
} from './engineReview';
import { captureReviewProposal, type ReviewProposal } from './engineReviewLifecycle';
import { isEngineTitlePath } from './engineUiPolicy';
import type { EngineStage } from './engineValidation';
import { validateStageMcqQuality } from './mcqQualityEngine';
import { sanitizeAndValidateStageQuestionFormats } from './questionFormatEngine';
import { isSelfReferentialKeyWordDefinition } from './ResourcePrompts/Framework/shared';

export type CanonicalStageSection =
  | 'overview'
  | 'objectives'
  | 'introduction'
  | 'key_words'
  | 'step_by_step_understanding'
  | 'guided_practice'
  | 'exercise'
  | 'assignment'
  | 'assessment'
  | 'notes'
  | 'images'
  | 'videos'
  | 'embeds'
  | 'read'
  | 'embed'
  | 'practiceQuestions'
  | 'questions'
  | 'outline';

export interface StageOutputValidationResult {
  valid: boolean;
  repairedAfter: unknown;
  repairedReport: ReviewReport | null;
  issues: string[];
}

function isPlainObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Coerces common LLM formatting quirks on `report` (`summary` or `warnings` emitted as a single
 * string instead of `string[]`, or omitted `warnings`) while leaving `changes` untouched.
 */
export function coerceReportFields(rawReport: unknown): unknown {
  if (!isPlainObject(rawReport)) return rawReport;
  const clone: Record<string, unknown> = { ...rawReport };

  if (typeof clone.summary === 'string') {
    const trimmed = clone.summary.trim();
    clone.summary = trimmed ? [trimmed] : [];
  } else if (Array.isArray(clone.summary)) {
    clone.summary = clone.summary
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim());
  }

  if (clone.warnings === undefined || clone.warnings === null) {
    clone.warnings = [];
  } else if (typeof clone.warnings === 'string') {
    const trimmed = clone.warnings.trim();
    clone.warnings = trimmed && !/^none\.?$/i.test(trimmed) ? [trimmed] : [];
  } else if (Array.isArray(clone.warnings)) {
    clone.warnings = clone.warnings
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim());
  }

  return clone;
}

function canonicalIdentityPayload(value: Record<string, unknown>): string {
  const canonical = (entry: unknown): unknown => {
    if (Array.isArray(entry)) return entry.map(canonical);
    if (entry !== null && typeof entry === 'object') {
      return Object.fromEntries(
        Object.entries(entry)
          .filter(([key]) => key !== 'id' && key !== 'index_id')
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([key, child]) => [key, canonical(child)]),
      );
    }
    return entry;
  };
  return JSON.stringify(canonical(value));
}

function isIdentifiedObjectArray(value: unknown): value is Record<string, any>[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (entry) =>
        entry !== null &&
        typeof entry === 'object' &&
        !Array.isArray(entry) &&
        typeof (entry as Record<string, unknown>).id === 'string' &&
        String((entry as Record<string, unknown>).id).trim().length > 0,
    )
  );
}

/**
 * Reconciles replaced item identities in-place when the model generates fresh IDs (e.g. `q_item_1`)
 * for a list that already contained items in `before`.
 * - Preserves existing `before` IDs in order within the same list/owner so in-place regeneration
 *   updates existing slots rather than silently dropping their identities.
 * - Never reassigns an ID between two existing `before` items (preserving swap detection).
 * - Deduplicates any accidentally repeated newly minted IDs across the document.
 */
export function reconcileReplacedStageIdentities(
  before: unknown,
  after: unknown,
): unknown {
  if (before === null || before === undefined || after === null || after === undefined) {
    return after;
  }
  if (typeof before !== 'object' || typeof after !== 'object') {
    return after;
  }

  const allBeforeIds = new Set<string>();
  const collectBeforeIds = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(collectBeforeIds);
      return;
    }
    const rec = node as Record<string, unknown>;
    if (typeof rec.id === 'string' && rec.id.trim()) {
      allBeforeIds.add(rec.id);
    }
    for (const [k, v] of Object.entries(rec)) {
      if (k === 'parent_id') continue;
      collectBeforeIds(v);
    }
  };
  collectBeforeIds(before);

  const cloneAfter = structuredClone(after);
  const usedAfterIds = new Set<string>();
  const collectAfterIds = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(collectAfterIds);
      return;
    }
    const rec = node as Record<string, unknown>;
    if (typeof rec.id === 'string' && rec.id.trim()) {
      usedAfterIds.add(rec.id);
    }
    for (const [k, v] of Object.entries(rec)) {
      if (k === 'parent_id') continue;
      collectAfterIds(v);
    }
  };
  collectAfterIds(cloneAfter);

  let freshIdCounter = 1;
  const mintFreshId = (prefix = 'gen_item') => {
    let candidate = `${prefix}_${freshIdCounter++}`;
    while (allBeforeIds.has(candidate) || usedAfterIds.has(candidate)) {
      candidate = `${prefix}_${freshIdCounter++}`;
    }
    usedAfterIds.add(candidate);
    return candidate;
  };

  const stripBeforeIdsInNewSubtree = (node: unknown, inStepwiseRow = false) => {
    if (!node || typeof node !== 'object' || inStepwiseRow) return;
    if (Array.isArray(node)) {
      node.forEach((child) => stripBeforeIdsInNewSubtree(child, inStepwiseRow));
      return;
    }
    const rec = node as Record<string, unknown>;
    if (typeof rec.id === 'string' && allBeforeIds.has(rec.id)) {
      usedAfterIds.delete(rec.id);
      rec.id = mintFreshId('gen_sub');
    }
    for (const [k, v] of Object.entries(rec)) {
      if (k === 'parent_id') continue;
      stripBeforeIdsInNewSubtree(v, inStepwiseRow || k === 'row');
    }
  };

  const reconcileNode = (bNode: unknown, aNode: unknown, inStepwiseRow = false) => {
    if (!bNode || !aNode || typeof bNode !== 'object' || typeof aNode !== 'object') return;
    if (inStepwiseRow) return;

    if (Array.isArray(bNode) && Array.isArray(aNode)) {
      if (isIdentifiedObjectArray(bNode) && isIdentifiedObjectArray(aNode)) {
        const beforeList = bNode as Record<string, any>[];
        const afterList = aNode as Record<string, any>[];

        const beforeIdsInList = new Set(beforeList.map((item) => String(item.id)));
        const beforePayloads = new Map<string, string>();
        for (const bItem of beforeList) {
          beforePayloads.set(String(bItem.id), canonicalIdentityPayload(bItem));
        }

        // 0. If an item in `afterList` carries an ID that belongs to a DIFFERENT `before` owner
        //    (`allBeforeIds.has(id) && !beforeIdsInList.has(id)`), replace it with a fresh ID first
        //    so it never triggers cross-owner movement errors.
        for (const aItem of afterList) {
          const currentId = String(aItem.id);
          if (allBeforeIds.has(currentId) && !beforeIdsInList.has(currentId)) {
            usedAfterIds.delete(currentId);
            aItem.id = mintFreshId('gen_item');
          }
        }

        // 0b. If an item in `afterList` has a `beforeList` ID whose payload changed AND its new payload
        //     is identical to a different `beforeList` item's payload, detach its `beforeList` ID so
        //     step 1 can pair the exact payload with its original `beforeList` ID.
        for (const aItem of afterList) {
          const currentId = String(aItem.id);
          if (!beforeIdsInList.has(currentId)) continue;
          const aPayload = canonicalIdentityPayload(aItem);
          if (beforePayloads.get(currentId) === aPayload) continue;
          const matchingOtherBId = [...beforePayloads.entries()].find(
            ([bId, bPay]) => bId !== currentId && bPay === aPayload,
          )?.[0];
          if (matchingOtherBId) {
            usedAfterIds.delete(currentId);
            aItem.id = mintFreshId('gen_swap');
          }
        }

        const afterIdSet = new Set(afterList.map((item) => String(item.id)));

        // 1. If an item in `afterList` has a newly minted ID (`!allBeforeIds.has(id)`) whose
        //    payload is identical to a missing `beforeList` item, restore that exact `before` ID first.
        for (const bItem of beforeList) {
          const bId = String(bItem.id);
          if (afterIdSet.has(bId) || usedAfterIds.has(bId)) continue;
          const bPayload = beforePayloads.get(bId);
          const exactNewMatch = afterList.find(
            (aItem) =>
              !allBeforeIds.has(String(aItem.id)) &&
              canonicalIdentityPayload(aItem) === bPayload,
          );
          if (exactNewMatch) {
            usedAfterIds.delete(String(exactNewMatch.id));
            afterIdSet.delete(String(exactNewMatch.id));
            exactNewMatch.id = bId;
            afterIdSet.add(bId);
            usedAfterIds.add(bId);
          }
        }

        // 2. For any remaining `beforeList` items whose IDs were replaced by newly minted IDs
        //    (`!allBeforeIds.has(aItem.id)`), map the missing `before` IDs in order onto the
        //    newly minted items (as long as the new item's payload doesn't match a different `before` item).
        const missingBeforeIds = beforeList
          .map((item) => String(item.id))
          .filter((id) => !afterIdSet.has(id) && !usedAfterIds.has(id));

        if (missingBeforeIds.length > 0) {
          const otherBeforePayloads = new Set(beforePayloads.values());
          let missingIdx = 0;
          for (const aItem of afterList) {
            if (missingIdx >= missingBeforeIds.length) break;
            const currentId = String(aItem.id);
            if (allBeforeIds.has(currentId)) continue;
            const aPayload = canonicalIdentityPayload(aItem);
            if (otherBeforePayloads.has(aPayload)) continue;
            const restoredId = missingBeforeIds[missingIdx++];
            usedAfterIds.delete(currentId);
            afterIdSet.delete(currentId);
            aItem.id = restoredId;
            afterIdSet.add(restoredId);
            usedAfterIds.add(restoredId);
          }
        }

        // Recurse ONLY into matching identified items by ID (never across mismatched parent IDs,
        // because child identities are scoped to `id:<parentId>` in `validateIdentities`).
        const beforeById = new Map(beforeList.map((item) => [String(item.id), item]));
        afterList.forEach((aItem) => {
          const matchedBefore = beforeById.get(String(aItem.id));
          if (matchedBefore) {
            for (const key of Object.keys(aItem)) {
              if (key === 'id' || key === 'index_id' || key === 'parent_id') continue;
              reconcileNode(matchedBefore[key], aItem[key], key === 'row');
            }
          } else {
            for (const key of Object.keys(aItem)) {
              if (key === 'id' || key === 'index_id' || key === 'parent_id') continue;
              stripBeforeIdsInNewSubtree(aItem[key], key === 'row');
            }
          }
        });
        return;
      }

      const len = Math.min(bNode.length, aNode.length);
      for (let i = 0; i < len; i++) {
        reconcileNode(bNode[i], aNode[i], inStepwiseRow);
      }
      return;
    }

    if (!Array.isArray(bNode) && !Array.isArray(aNode)) {
      const bRec = bNode as Record<string, unknown>;
      const aRec = aNode as Record<string, unknown>;
      for (const key of Object.keys(aRec)) {
        if (key === 'id' || key === 'index_id' || key === 'parent_id') continue;
        if (bRec[key] !== undefined) {
          reconcileNode(bRec[key], aRec[key], key === 'row');
        }
      }
    }
  };

  reconcileNode(before, cloneAfter, false);

  // Finally, ensure no duplicate `id` values exist in `cloneAfter` (outside StepWise `row` / `parent_id`)
  const seenIds = new Set<string>();
  let dedupCounter = 1;
  const dedupWalk = (node: unknown, inStepwiseRow = false) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach((child) => dedupWalk(child, inStepwiseRow));
      return;
    }
    const rec = node as Record<string, unknown>;
    if (!inStepwiseRow && typeof rec.id === 'string' && rec.id.trim()) {
      const id = rec.id.trim();
      if (seenIds.has(id)) {
        let candidate = `gen_item_${dedupCounter++}`;
        while (seenIds.has(candidate) || allBeforeIds.has(candidate) || usedAfterIds.has(candidate)) {
          candidate = `gen_item_${dedupCounter++}`;
        }
        rec.id = candidate;
        seenIds.add(candidate);
      } else {
        seenIds.add(id);
      }
    }
    for (const [k, v] of Object.entries(rec)) {
      if (k === 'parent_id') continue;
      dedupWalk(v, inStepwiseRow || k === 'row');
    }
  };
  dedupWalk(cloneAfter, false);

  return cloneAfter;
}

function collectDocumentIdentities(document: unknown) {
  const found = new Map<string, { path: (string | number)[]; value: Record<string, unknown> }>();
  const visit = (value: unknown, path: (string | number)[]) => {
    if (value === null || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      value.forEach((entry, index) => visit(entry, [...path, index]));
      return;
    }
    const record = value as Record<string, unknown>;
    if (typeof record.id === 'string' && !found.has(record.id)) {
      found.set(record.id, { path, value: record });
    }
    for (const [key, child] of Object.entries(record)) {
      visit(child, [...path, key]);
    }
  };
  visit(document, []);
  return found;
}

function pathContains(parent: (string | number)[], child: (string | number)[]): boolean {
  return (
    parent.length <= child.length &&
    parent.every((key, index) => String(key) === String(child[index]))
  );
}

/**
 * Restores Outline-owned title fields on non-Outline stages if the model accidentally
 * altered a title string during generation.
 */
export function restoreImmutableStageTitles(
  stage: EngineStage,
  before: unknown,
  after: unknown,
): unknown {
  if (stage === 'Outline' || !isPlainObject(before) || !isPlainObject(after)) {
    return after;
  }
  const diffs = reviewChanges(before, after);
  const titleDiffs = diffs.filter((d) => isEngineTitlePath(d.path));
  if (titleDiffs.length === 0) return after;

  const clone: any = structuredClone(after);
  for (const diff of titleDiffs) {
    if (diff.path.length === 0) continue;
    let srcCursor: any = before;
    let dstCursor: any = clone;
    for (let i = 0; i < diff.path.length - 1; i++) {
      const key = diff.path[i];
      srcCursor = srcCursor?.[key];
      dstCursor = dstCursor?.[key];
    }
    const lastKey = diff.path[diff.path.length - 1];
    if (dstCursor && typeof dstCursor === 'object' && srcCursor !== undefined) {
      if (srcCursor?.[lastKey] === undefined) {
        delete dstCursor[lastKey];
      } else {
        dstCursor[lastKey] = structuredClone(srcCursor[lastKey]);
      }
    }
  }
  return clone;
}

/**
 * Synchronizes `report` with the actual diff between `before` and `after` when `after`
 * is structurally valid but the model's `report` had string `summary`/`warnings` or
 * `report.changes` paths had minor indexing drift or undisclosed removals.
 */
export function reconcileReportWithDiff(
  before: unknown,
  after: unknown,
  rawReport: unknown,
  stage: EngineStage,
  fallbackSummary?: string,
): ReviewReport {
  const coerced = coerceReportFields(rawReport);
  const parsedReport = reviewReportSchema.safeParse(coerced);
  const rawObj = isPlainObject(coerced) ? coerced : {};
  const diffs = reviewChanges(before, after);

  const rawSummaryArr = Array.isArray(rawObj.summary)
    ? rawObj.summary.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    : [];

  const summary =
    parsedReport.success && parsedReport.data.summary.length > 0
      ? parsedReport.data.summary
      : rawSummaryArr.length > 0
        ? rawSummaryArr
        : [fallbackSummary?.trim() || `Generated updated ${stage} content.`];

  const rawWarningsArr = Array.isArray(rawObj.warnings)
    ? rawObj.warnings.filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
    : [];

  const warnings = parsedReport.success ? parsedReport.data.warnings : rawWarningsArr;

  if (diffs.length === 0) {
    return {
      summary,
      changes: [],
      warnings,
    };
  }

  const rawFirstChange =
    Array.isArray(rawObj.changes) && isPlainObject(rawObj.changes[0]) ? rawObj.changes[0] : null;

  const primaryTitle =
    (parsedReport.success && parsedReport.data.changes[0]?.title) ||
    (typeof rawFirstChange?.title === 'string' && rawFirstChange.title.trim()) ||
    `Updated ${stage} content`;
  const primaryDescription =
    (parsedReport.success && parsedReport.data.changes[0]?.description) ||
    (typeof rawFirstChange?.description === 'string' && rawFirstChange.description.trim()) ||
    summary[0] ||
    `Updated ${stage} content according to the approved generation plan.`;
  const primaryReason =
    (parsedReport.success && parsedReport.data.changes[0]?.reason) ||
    (typeof rawFirstChange?.reason === 'string' && rawFirstChange.reason.trim()) ||
    'Fulfill the approved curriculum authoring request.';

  const valueAtDoc = (doc: unknown, p: (string | number)[]): unknown =>
    p.reduce<unknown>(
      (val, key) =>
        val !== null && typeof val === 'object' && Object.prototype.hasOwnProperty.call(val, key)
          ? (val as Record<string | number, unknown>)[key]
          : undefined,
      doc,
    );

  // Check if any existing `before` identities were genuinely removed in `after`
  const beforeIdentities = collectDocumentIdentities(before);
  const afterIdentities = collectDocumentIdentities(after);
  const removedIdentityEntries: ReviewReport['changes'] = [];
  const seenRemovedPaths = new Set<string>();

  for (const [id, item] of beforeIdentities) {
    if (!afterIdentities.has(id)) {
      let effectivePath = item.path;
      for (let len = 1; len < item.path.length; len++) {
        const candidatePrefix = item.path.slice(0, len);
        if (valueAtDoc(after, candidatePrefix) === undefined) {
          effectivePath = candidatePrefix;
          break;
        }
      }
      const pathKey = JSON.stringify(effectivePath.map(String));
      if (seenRemovedPaths.has(pathKey)) continue;
      if (removedIdentityEntries.some((rem) => pathContains(rem.path, effectivePath))) continue;
      seenRemovedPaths.add(pathKey);
      removedIdentityEntries.push({
        title: `Removed ${stage} item`,
        description: `Removed item at ${effectivePath.join(' → ') || 'root'}.`,
        reason: primaryReason,
        action: 'removed',
        path: effectivePath,
      });
    }
  }

  // Check if there are diffs outside the removed identity paths
  const nonRemovalDiffs = diffs.filter(
    (d) => !removedIdentityEntries.some((rem) => pathContains(rem.path, d.path)),
  );

  const hasRemovals = diffs.some((d) => d.kind === 'removed') || removedIdentityEntries.length > 0;
  const rootAction: 'added' | 'updated' | 'removed' =
    !hasRemovals &&
    Array.isArray(before) &&
    Array.isArray(after) &&
    after.length > before.length &&
    diffs.every((d) => d.kind === 'added')
      ? 'added'
      : 'updated';

  const changes: ReviewReport['changes'] = [];
  if (nonRemovalDiffs.length > 0 || removedIdentityEntries.length === 0) {
    changes.push({
      title: primaryTitle,
      description: primaryDescription,
      reason: primaryReason,
      action: rootAction,
      path: [],
    });
  }
  for (const rem of removedIdentityEntries) {
    if (rem.path.length > 0) {
      changes.push(rem);
    }
  }

  return {
    summary,
    changes,
    warnings,
  };
}

function isSectionPopulated(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (isPlainObject(value)) {
    return Object.entries(value).some(([k, v]) => {
      if (k === 'id' || k === 'index_id') return false;
      return isSectionPopulated(v);
    });
  }
  return false;
}

/**
 * Deterministically validates a generated stage output (and auto-heals trivial title/report
 * path drift when safe). Returns `valid: true` with `repairedAfter` & `repairedReport`,
 * or `valid: false` with actionable `issues` for the Self-Repair loop.
 */
export function validateGeneratedStageOutput(input: {
  proposalId: string;
  targetId: string;
  revision: string;
  stage: EngineStage;
  chapter: string;
  context: ReviewContext;
  before: unknown;
  after: unknown;
  report: unknown;
  action?: EngineConfirmGenerationAction;
  targetSections?: ReadonlyArray<CanonicalStageSection>;
}): StageOutputValidationResult {
  const issues: string[] = [];

  if (input.after === null || input.after === undefined) {
    return {
      valid: false,
      repairedAfter: input.after,
      repairedReport: null,
      issues: ['Generated `after` document is null or undefined.'],
    };
  }

  // Step 1: Restore any accidentally modified Outline-owned titles on non-Outline stages
  const titleSafeAfter = restoreImmutableStageTitles(input.stage, input.before, input.after);

  // Step 1b: Run Question Format Engine sanitization & delimiter validation (`{ }`, `$...$`, `_____`, option hygiene)
  const formatResult = sanitizeAndValidateStageQuestionFormats(input.stage, titleSafeAfter);
  const formatSanitizedAfter = formatResult.repairedAfter;
  if (!formatResult.valid) {
    issues.push(...formatResult.issues);
  }

  // Step 1c: Reconcile replaced identities in-place when the model minted new IDs over existing `before` slots
  const identitySafeAfter = reconcileReplacedStageIdentities(input.before, formatSanitizedAfter);

  // Step 2: Validate stage schema & normalize (`validateReviewOutput`)
  const stageCheck = validateReviewOutput(input.stage, JSON.stringify(identitySafeAfter), input.before);
  if (!stageCheck.valid) {
    for (const issue of stageCheck.issues) {
      issues.push(`${issue.path}: ${issue.message}`);
    }
    return {
      valid: false,
      repairedAfter: identitySafeAfter,
      repairedReport: null,
      issues,
    };
  }

  const normalizedAfter = reconcileReplacedStageIdentities(
    input.before,
    stageCheck.normalized ?? identitySafeAfter,
  );

  // Step 2b: Run MCQ Quality Engine psychometric validation on newly added/modified MCQs
  const mcqQuality = validateStageMcqQuality(input.stage, input.before, normalizedAfter);
  if (!mcqQuality.valid) {
    issues.push(...mcqQuality.issues);
  }

  // Step 3: Verify substantive change occurred
  const diffs = reviewChanges(input.before, normalizedAfter);
  if (diffs.length === 0) {
    issues.push(
      'Generated `after` document is identical to `before`; no content was added or updated.',
    );
    return {
      valid: false,
      repairedAfter: normalizedAfter,
      repairedReport: null,
      issues,
    };
  }

  // Step 4: Verify targeted sections were populated when explicit `targetSections` are given
  if (
    Array.isArray(input.targetSections) &&
    input.targetSections.length > 0 &&
    isPlainObject(normalizedAfter)
  ) {
    for (const section of input.targetSections) {
      if (section === 'questions' || section === 'outline') continue;
      if (section === 'guided_practice') {
        const steps = Array.isArray(normalizedAfter.step_by_step_understanding)
          ? normalizedAfter.step_by_step_understanding
          : [];
        const hasGuided =
          isSectionPopulated(normalizedAfter.guided_practice) ||
          steps.some((s: any) => isSectionPopulated(s?.guided_practice));
        if (!hasGuided) {
          issues.push(
            'Target section `guided_practice` is still empty. Populate guided practice items as requested.',
          );
        }
        continue;
      }
      if (!isSectionPopulated(normalizedAfter[section])) {
        issues.push(
          `Target section \`${section}\` is empty in \`after\`. Populate \`${section}\` with complete content.`,
        );
      }
    }
  }

  // Step 4b: Enforce Lesson Phase 2 per-video, per-read-image, and practice question quotas
  // so `videos[i].questions: []` can NEVER silently pass validation without Self-Repair!
  if (
    input.stage === 'Lesson' &&
    input.action?.lessonGenerationMeta &&
    isPlainObject(normalizedAfter)
  ) {
    const lessonMeta = input.action.lessonGenerationMeta;
    const videosTargeted =
      !input.targetSections ||
      input.targetSections.length === 0 ||
      input.targetSections.includes('videos');
    if (videosTargeted && Array.isArray(lessonMeta.uploadedVideos)) {
      const afterVideos = Array.isArray(normalizedAfter.videos) ? normalizedAfter.videos : [];
      lessonMeta.uploadedVideos.forEach((vid, vIdx) => {
        const expectedVidQs =
          typeof vid.questionCount === 'number'
            ? vid.questionCount
            : lessonMeta.report?.videoPlans?.[vIdx]?.recommendedQuestionCount ?? 0;
        if (expectedVidQs > 0) {
          const actualVidQs = Array.isArray(afterVideos[vIdx]?.questions)
            ? afterVideos[vIdx].questions.length
            : 0;
          if (actualVidQs === 0) {
            issues.push(
              `videos[${vIdx}].questions is empty ([]), but Video ${vIdx + 1} ("${vid.name}") requires ${expectedVidQs} checkpoint question(s) derived strictly from Video ${vIdx + 1}'s transcript. Populate \`after.videos[${vIdx}].questions\` with ${expectedVidQs} complete MCQ object(s) (\`id\`, \`index_id\`, \`question\`, \`options\`, \`correctAnswer\`, \`explanation\`).`,
            );
          }
        }
      });
    }
    const readTargeted =
      !input.targetSections ||
      input.targetSections.length === 0 ||
      input.targetSections.includes('read');
    const expectedReadQs = lessonMeta.readQuestionsPerImage ?? 0;
    if (
      readTargeted &&
      expectedReadQs > 0 &&
      Array.isArray(lessonMeta.uploadedImages) &&
      lessonMeta.uploadedImages.length > 0
    ) {
      const afterReads = Array.isArray(normalizedAfter.read) ? normalizedAfter.read : [];
      lessonMeta.uploadedImages.forEach((img, rIdx) => {
        const actualReadQs = Array.isArray(afterReads[rIdx]?.questions)
          ? afterReads[rIdx].questions.length
          : 0;
        if (actualReadQs === 0) {
          issues.push(
            `read[${rIdx}].questions is empty ([]), but Read Slide ${rIdx + 1} ("${img.name}") requires ${expectedReadQs} annotation-check question(s). Populate \`after.read[${rIdx}].questions\` with ${expectedReadQs} complete MCQ object(s).`,
          );
        }
      });
    }
    const practiceTargeted =
      !input.targetSections ||
      input.targetSections.length === 0 ||
      input.targetSections.includes('practiceQuestions');
    const expectedPracticeQs = lessonMeta.practiceQuestionCount ?? 0;
    if (practiceTargeted && expectedPracticeQs > 0) {
      const actualPracticeQs = Array.isArray(normalizedAfter.practiceQuestions)
        ? normalizedAfter.practiceQuestions.length
        : 0;
      if (actualPracticeQs === 0) {
        issues.push(
          `practiceQuestions is empty ([]), but this Lesson requires ${expectedPracticeQs} end-of-lesson practice question(s). Populate \`after.practiceQuestions\` with ${expectedPracticeQs} complete MCQ object(s).`,
        );
      }
    }
  }

  // Step 4c: Enforce Resource Base Knowledge non-empty quotas (`overview`, `objectives`,
  // `introduction` 2-3 paragraphs, `key_words.terms` non-self-referential, `assessment`, and section `mcqs`)
  if (
    input.stage === 'Resource' &&
    input.action?.resourceBaseKnowledgeMeta &&
    isPlainObject(normalizedAfter)
  ) {
    const bkMeta = input.action.resourceBaseKnowledgeMeta;
    const expectedMcqs = Math.max(1, bkMeta.mcqsPerSection ?? 3);
    const langRaw = String(bkMeta.contentLanguage ?? '').trim().toLowerCase();
    const isExplicitNonEnglish =
      Boolean(langRaw) &&
      langRaw !== 'same as content' &&
      !langRaw.startsWith('english');
    const isTargeted = (sec: CanonicalStageSection) =>
      !input.targetSections ||
      input.targetSections.length === 0 ||
      input.targetSections.includes(sec);

    for (const secKey of ['overview', 'objectives', 'introduction'] as const) {
      if (!isTargeted(secKey)) continue;
      const sec = normalizedAfter[secKey];
      const textList = isPlainObject(sec) && Array.isArray(sec.text)
        ? sec.text.filter((t: any) => typeof t === 'string' && t.trim().length > 0)
        : Array.isArray(sec)
          ? sec.filter((t: any) => typeof t === 'string' && t.trim().length > 0)
          : [];
      if (textList.length === 0) {
        issues.push(
          `\`${secKey}.text\` is empty in \`after\`. Populate \`${secKey}.text\` with complete paragraphs/items and \`${secKey}.mcqs\` with ${expectedMcqs} checkpoint MCQ(s).`,
        );
      } else if (isPlainObject(sec)) {
        if (secKey === 'introduction' && textList.length < 2) {
          issues.push(
            `\`introduction.text\` has only ${textList.length} paragraph, but Base Knowledge requires 2 to 3 continuous 4-sentence paragraphs (A. Core Concept -> B. Supporting Evidence 1 -> C. Supporting Evidence 2 -> D. Relatable Analogy or Direct Real-World Application).`,
          );
        }
        if (
          secKey === 'objectives' &&
          !isExplicitNonEnglish &&
          textList.some((line: string) => /^[A-Za-z]/.test(line) && !/^you\s+will\s+be\s+able\s+to\b/i.test(line.trim()))
        ) {
          issues.push(
            'Every English item in `objectives.text` must begin with `"You will be able to "` followed by a measurable action verb.',
          );
        }
        const mcqList = Array.isArray(sec.mcqs) ? sec.mcqs : [];
        if (mcqList.length === 0) {
          issues.push(
            `\`${secKey}.mcqs\` is empty ([]), but Base Knowledge requires ${expectedMcqs} checkpoint MCQ(s) in \`${secKey}.mcqs\`.`,
          );
        }
      }
    }
    if (isTargeted('key_words')) {
      const kw = normalizedAfter.key_words;
      const kwTerms = isPlainObject(kw) && Array.isArray(kw.terms)
        ? kw.terms.filter((t: any) => isPlainObject(t) && String(t.word ?? '').trim() && String(t.definition ?? '').trim())
        : [];
      if (kwTerms.length < 3) {
        issues.push(
          `\`key_words.terms\` has ${kwTerms.length} term(s), but Base Knowledge requires 4 to 6 key vocabulary terms (\`{ id, index_id, word, definition }\`) so both Read and the Key Words matching exercise work properly.`,
        );
      } else {
        const selfRef = kwTerms.find((t: any) =>
          isSelfReferentialKeyWordDefinition(String(t.word ?? ''), String(t.definition ?? '')),
        );
        if (selfRef) {
          issues.push(
            `\`key_words.terms\` definition for "${selfRef.word}" repeats the target term in a self-referential construction ("${selfRef.definition}"). Rewrite each definition as a single factual sentence without repeating the defined word inside its own definition.`,
          );
        }
        if (isPlainObject(kw) && (!Array.isArray(kw.mcqs) || kw.mcqs.length === 0)) {
          issues.push(
            `\`key_words.mcqs\` is empty ([]), but Base Knowledge requires ${expectedMcqs} checkpoint MCQ(s) in \`key_words.mcqs\`.`,
          );
        }
      }
    }
    if (isTargeted('assessment')) {
      const assList = Array.isArray(normalizedAfter.assessment)
        ? normalizedAfter.assessment.filter((s: any) => typeof s === 'string' && s.trim().length > 0)
        : [];
      if (assList.length < 1) {
        issues.push(
          '`assessment` is empty ([]), but Base Knowledge requires 1 first-person `"I can ..."` self-evaluation statement per chapter Topic in `after.assessment`.',
        );
      } else if (
        !isExplicitNonEnglish &&
        assList.some((line: string) => /^[A-Za-z]/.test(line) && !/^i\s+can\s+/i.test(line.trim()))
      ) {
        issues.push(
          'Every English statement in `after.assessment` must begin strictly with `"I can "` followed by one clear, measurable learner ability.',
        );
      }
    }
  }

  if (issues.length > 0) {
    return {
      valid: false,
      repairedAfter: normalizedAfter,
      repairedReport: null,
      issues,
    };
  }

  // Step 5: Run full lifecycle validation (`captureReviewProposal`), with deterministic report reconciliation fallback
  const coercedReport = coerceReportFields(input.report);
  const parsedCoercedReport = reviewReportSchema.safeParse(coercedReport);
  const candidateProposal: ReviewProposal = {
    proposalId: input.proposalId,
    targetId: input.targetId,
    revision: input.revision,
    stage: input.stage,
    chapter: input.chapter,
    context: input.context,
    before: input.before,
    after: normalizedAfter,
    report: parsedCoercedReport.success
      ? parsedCoercedReport.data
      : reconcileReportWithDiff(
          input.before,
          normalizedAfter,
          coercedReport,
          input.stage,
          input.action?.summary,
        ),
  };

  try {
    const verified = captureReviewProposal(candidateProposal);
    return {
      valid: true,
      repairedAfter: verified.after,
      repairedReport: verified.report,
      issues: [],
    };
  } catch (firstErr: any) {
    const firstMsg = firstErr instanceof Error ? firstErr.message : String(firstErr);
    // If the failure was a `report.changes` path mismatch or undisclosed removal, reconcile the report and re-verify
    if (
      firstMsg.includes('report') ||
      firstMsg.includes('identities') ||
      firstMsg.includes('silently removed')
    ) {
      try {
        const reconciled = reconcileReportWithDiff(
          input.before,
          normalizedAfter,
          coercedReport,
          input.stage,
          input.action?.summary,
        );
        const verified = captureReviewProposal({
          ...candidateProposal,
          report: reconciled,
        });
        return {
          valid: true,
          repairedAfter: verified.after,
          repairedReport: verified.report,
          issues: [],
        };
      } catch (secondErr: any) {
        issues.push(secondErr instanceof Error ? secondErr.message : String(secondErr));
      }
    } else {
      issues.push(firstMsg);
    }
  }

  return {
    valid: false,
    repairedAfter: normalizedAfter,
    repairedReport: null,
    issues,
  };
}

/**
 * Appends a bounded Self-Repair directive to the end of a generation prompt so the static
 * prefix (stage contract + attached files + server source + stored document) remains 100%
 * cached by Vertex AI Implicit Prefix Caching.
 */
export function buildSelfRepairPrompt(
  basePrompt: string,
  issues: ReadonlyArray<string>,
  maxChars = 23500,
): string {
  const uniqueIssues = Array.from(new Set(issues.map((i) => i.trim()).filter(Boolean))).slice(0, 6);
  const repairSuffix = [
    '',
    'SELF-REPAIR DIRECTIVE (PREVIOUS ATTEMPT FAILED VALIDATION):',
    'Your previous JSON output was rejected by the deterministic stage validator for the following reason(s):',
    ...uniqueIssues.map((issue, idx) => `${idx + 1}. ${issue}`),
    'Fix every listed validation error and return the complete, valid `{ "after": ..., "report": ... }` JSON object:',
    '- CRITICAL `report` SCHEMA: `report.summary` MUST be a JSON array of non-empty strings (`["Summary point 1"]`), NEVER a plain string. `report.warnings` MUST be a JSON array of strings (`[]` if none). `report.changes` MUST be `[ { "title": "Updated content", "description": "Summary of changes", "reason": "Fulfill request", "action": "updated", "path": [] } ]`.',
    '- CRITICAL IDENTITY PRESERVATION: Every `"id"` present in `Stored document` (`before`) MUST remain in `after` inside the same list/section! When regenerating or replacing items in a list that already has items in `Stored document`, REUSE those existing `"id"` strings in order for the first items in `after` (updating their `question`, `options`, `correctAnswer`, `explanation` in-place), and only assign new unique IDs (e.g. `"q_item_1"`, `"res_item_1"`) to additional items beyond the count in `Stored document`.',
    '- Do not modify stage titles outside the Outline stage.',
    '- Ensure all MCQ `options` are 2 (`["True", "False"]`) or 4 distinct non-empty strings without leading `"A) "` prefixes, trailing `?`, `{ }` brackets, or banned meta-options (`"All of the above"`, `"None of the above"`), `correctAnswer` is a valid zero-based integer index, and Practice/Quiz question objects include `"type"` set to one of `"Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create"`.',
    '- Ensure every `{` has a matching `}`, every LaTeX `$` has a matching `$` with double-escaped backslashes (`\\\\frac`, `\\\\sqrt`, `\\\\times`), and stems/explanations contain zero external source-attribution phrases (`"According to the passage/video..."`).',
    '- Ensure StepWise `parent_id` references only box IDs in preceding rows of the same example and valid `exp_index` values.',
  ].join('\n');

  if (basePrompt.length + repairSuffix.length <= maxChars) {
    return `${basePrompt}${repairSuffix}`;
  }
  const availableBase = Math.max(1000, maxChars - repairSuffix.length);
  const checklistMarker = 'FINAL SERVER VALIDATION CHECKLIST (MANDATORY):';
  const markerIdx = basePrompt.lastIndexOf(checklistMarker);
  if (markerIdx !== -1) {
    const tailBlock = basePrompt.slice(markerIdx);
    if (tailBlock.length + 120 < availableBase) {
      const headBudget = availableBase - tailBlock.length - 28;
      return `${basePrompt.slice(0, headBudget)}… [truncated]\n\n${tailBlock}${repairSuffix}`;
    }
  }
  return `${basePrompt.slice(0, availableBase)}${repairSuffix}`;
}

/**
 * Carries forward populated non-targeted sections from an active unapproved draft (`activeDraftValue`)
 * into a follow-up generation (`generatedAfter`) when the server baseline (`baselineValue`) had those
 * sections empty or older, so iterative follow-up prompts chain onto the active draft without
 * requiring the teacher to approve the draft to the database first.
 */
export function mergeUntargetedDraftSections(
  stage: EngineStage,
  baselineValue: unknown,
  activeDraftValue: unknown,
  generatedAfter: unknown,
  targetSections?: ReadonlyArray<CanonicalStageSection>,
): unknown {
  if (!activeDraftValue || !isPlainObject(activeDraftValue) || !isPlainObject(generatedAfter)) {
    return generatedAfter;
  }
  if (stage !== 'Resource' && stage !== 'Lesson' && stage !== 'Present') {
    return generatedAfter;
  }
  const targeted = new Set<string>(targetSections ?? []);
  const baseObj = isPlainObject(baselineValue) ? baselineValue : {};
  const merged = structuredClone(generatedAfter);

  for (const [key, draftSection] of Object.entries(activeDraftValue)) {
    if (key === 'id' || key === 'index_id' || key === 'title' || key === 'chapter') continue;
    if (targeted.has(key)) continue;
    if (!isSectionPopulated(draftSection)) continue;

    // If the generated output reverted this non-targeted section back to the DB baseline
    // (or left it empty), preserve the populated section from the active unapproved draft.
    const generatedSection = merged[key];
    const revertedToBaseline =
      !isSectionPopulated(generatedSection) ||
      reviewChanges(baseObj[key], generatedSection).length === 0;
    if (revertedToBaseline) {
      merged[key] = structuredClone(draftSection);
    }
  }
  return merged;
}

/**
 * Rebases an older, pending, approved, or declined `ReviewProposal` snapshot onto the latest live target
 * document (`liveTarget.revision` & `liveTarget.value`) so revisiting, previewing, or restoring any
 * historical generation in Review succeeds cleanly even if newer generations or edits were saved since.
 */
export function rebaseProposalOntoLiveTarget(
  proposal: ReviewProposal,
  liveTarget?: { revision: string; value: unknown } | null,
): ReviewProposal {
  const sanitizedAfter = sanitizeAndValidateStageQuestionFormats(
    proposal.stage,
    proposal.after,
  ).repairedAfter;

  // Helper to sanitize a proposal against a chosen `before` baseline
  const baseProposalId = proposal.proposalId.split(':')[0] || proposal.proposalId;
  const buildCleanProposalAgainst = (
    baselineValue: unknown,
    baselineRevision: string,
    useRevisionScopedReceipt = false,
  ): ReviewProposal => {
    const titleSafe = restoreImmutableStageTitles(proposal.stage, baselineValue, sanitizedAfter);
    const identitySafe = reconcileReplacedStageIdentities(baselineValue, titleSafe);
    const stageCheck = validateReviewOutput(proposal.stage, JSON.stringify(identitySafe), baselineValue);
    const finalAfter = stageCheck.valid
      ? reconcileReplacedStageIdentities(baselineValue, stageCheck.normalized ?? identitySafe)
      : identitySafe;
    const finalReport = reconcileReportWithDiff(
      baselineValue,
      finalAfter,
      proposal.report,
      proposal.stage,
    );
    return {
      ...proposal,
      proposalId:
        useRevisionScopedReceipt && baselineRevision !== proposal.revision
          ? `${baseProposalId}:${baselineRevision}`.slice(0, 180)
          : baseProposalId,
      revision: baselineRevision,
      before: baselineValue,
      after: finalAfter,
      report: finalReport,
    };
  };

  if (!liveTarget) {
    return buildCleanProposalAgainst(proposal.before, proposal.revision, false);
  }

  const candidateAgainstLive = buildCleanProposalAgainst(
    liveTarget.value,
    liveTarget.revision,
    true,
  );

  // If `liveTarget.value` in the database ALREADY matches this version's `after` content
  // (e.g. the teacher is previewing the version that is currently committed in the DB),
  // preserve its original `before` diff so Review still shows what this version changed,
  // while keeping `liveTarget.revision` so `approve()` recognizes it as already committed.
  if (
    reviewChanges(liveTarget.value, candidateAgainstLive.after).length === 0 &&
    reviewChanges(proposal.before, proposal.after).length > 0
  ) {
    return buildCleanProposalAgainst(proposal.before, liveTarget.revision);
  }

  return candidateAgainstLive;
}
