import type { EngineGenerationModel } from './engineGenerationModels';
import {
  buildSelfRepairPrompt,
  mergeUntargetedDraftSections,
  reconcileReplacedStageIdentities,
  reconcileReportWithDiff,
  restoreImmutableStageTitles,
  validateGeneratedStageOutput,
  type CanonicalStageSection,
} from './engineOutputValidator';
import type { ProposalTransport, RequestInput } from './engineProposalRequests';
import type { EngineConfirmGenerationAction } from './engineRequestHandler';
import type { ReviewReport } from './engineReview';
import type { ReviewTarget } from './engineReviewLifecycle';
import {
  MAX_GENERATION_PROMPT_CHARS,
  trimPromptPreservingTailChecklist,
} from './engineResponseHandler';
import type { EngineStage } from './engineValidation';

export const MAX_SELF_REPAIR_RETRIES = 1;
export const MAX_DECOMPOSED_PASSES = 3;

export interface ExecutionPassSpec {
  index: number;
  total: number;
  label: string;
  targetSections: CanonicalStageSection[];
}

export interface ExecutionLoopTelemetry {
  totalPasses: number;
  completedPasses: number;
  selfRepairRetries: number;
  decomposed: boolean;
  passLabels: string[];
}

function isPlainObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

const RESOURCE_SECTION_PATTERNS: ReadonlyArray<{
  section: CanonicalStageSection;
  regex: RegExp;
}> = [
  { section: 'overview', regex: /\boverview\b/i },
  { section: 'objectives', regex: /\bobjectives?\b|\blearning goals?\b/i },
  { section: 'introduction', regex: /\bintroduction\b|\bintro\b/i },
  { section: 'key_words', regex: /\bkey\s*words?\b|\bvocabulary\b|\bglossary\b|\bterms?\b/i },
  {
    section: 'step_by_step_understanding',
    regex: /\bstep[_\s-]*by[_\s-]*step\b|\bstepwise\b|\bworked\s+examples?\b|\bcore\s+concepts?\b/i,
  },
  { section: 'guided_practice', regex: /\bguided[_\s-]*practice\b/i },
  {
    section: 'exercise',
    regex: /\bexercises?\b|\btrue[_\s/]*or[_\s/]*false\b|\bfill[_\s-]*in[_\s-]*the[_\s-]*blanks?\b|\bopen[_\s-]*ended\b/i,
  },
  { section: 'assignment', regex: /\bassignments?\b|\bhomework\b/i },
  { section: 'assessment', regex: /\bassessments?\b/i },
];

const LESSON_SECTION_PATTERNS: ReadonlyArray<{
  section: CanonicalStageSection;
  regex: RegExp;
}> = [
  { section: 'videos', regex: /\bvideos?\b|\btranscripts?\b|\bvideo\s+checkpoints?\b/i },
  { section: 'read', regex: /\bread(?:\s+slides?|\s+sections?|\s+images?)?\b|\bannotations?\b/i },
  { section: 'embed', regex: /\bembeds?\b|\bsimulations?\b/i },
  { section: 'practiceQuestions', regex: /\bpractice\s+questions?\b|\bpracticequestions\b/i },
];

const PRESENT_SECTION_PATTERNS: ReadonlyArray<{
  section: CanonicalStageSection;
  regex: RegExp;
}> = [
  { section: 'notes', regex: /\bnotes?\b|\bslide\s+notes?\b|\btalking\s+points?\b/i },
  { section: 'images', regex: /\bimages?\b|\bvisuals?\b|\bdiagrams?\b|\bannotations?\b/i },
  { section: 'videos', regex: /\bvideos?\b/i },
  { section: 'embeds', regex: /\bembeds?\b/i },
  { section: 'practiceQuestions', regex: /\bpractice\s+questions?\b|\bcheckpoints?\b|\bmcqs?\b/i },
];

/**
 * Infers which canonical stage sections are targeted by a confirmed generation action.
 */
export function inferTargetSectionsFromAction(
  stage: EngineStage,
  action?: EngineConfirmGenerationAction,
): CanonicalStageSection[] {
  if (!action) return [];
  if (stage === 'Outline') return ['outline'];
  if (stage === 'Practice' || stage === 'Quiz') return ['questions'];

  const corpusParts: string[] = [
    action.refinedPrompt || '',
    action.summary || '',
    action.proposal?.title || '',
    action.proposal?.objective || '',
  ];
  for (const item of action.proposal?.breakdown ?? []) {
    if (item) {
      corpusParts.push(`${item.label || ''} ${item.details || ''}`);
    }
  }
  const corpus = corpusParts.join(' \n ');

  const patterns =
    stage === 'Resource'
      ? RESOURCE_SECTION_PATTERNS
      : stage === 'Lesson'
        ? LESSON_SECTION_PATTERNS
        : PRESENT_SECTION_PATTERNS;

  const matched: CanonicalStageSection[] = [];
  for (const { section, regex } of patterns) {
    if (regex.test(corpus) && !matched.includes(section)) {
      matched.push(section);
    }
  }

  // If the user explicitly asked for a "full resource" / "complete resource" / "all sections"
  if (
    stage === 'Resource' &&
    matched.length < 4 &&
    /\b(?:full|complete|entire)\s+resource\b|\ball\s+sections\b/i.test(corpus)
  ) {
    return [
      'overview',
      'objectives',
      'introduction',
      'key_words',
      'step_by_step_understanding',
      'exercise',
    ];
  }

  return matched;
}

/**
 * Adaptively decomposes a large multi-section Step 2 generation into 2–3 bounded section
 * passes while keeping small/normal requests as a single atomic pass.
 */
export function decomposeGenerationAction(
  stage: EngineStage,
  action?: EngineConfirmGenerationAction,
): ExecutionPassSpec[] {
  const targetSections = inferTargetSectionsFromAction(stage, action);
  const breakdownCount = action?.proposal?.breakdown?.length ?? 0;

  if (stage === 'Resource') {
    if (action?.resourceBaseKnowledgeMeta) {
      return [
        {
          index: 1,
          total: 2,
          label: 'Overview, Objectives & Assessment',
          targetSections: ['overview', 'objectives', 'assessment'],
        },
        {
          index: 2,
          total: 2,
          label: 'Introduction & Key Words',
          targetSections: ['introduction', 'key_words'],
        },
      ];
    }
    const foundations = targetSections.filter((s) =>
      ['overview', 'objectives', 'introduction', 'key_words'].includes(s),
    );
    const stepwise = targetSections.filter((s) =>
      ['step_by_step_understanding', 'guided_practice'].includes(s),
    );
    const exercises = targetSections.filter((s) =>
      ['exercise', 'assignment', 'assessment'].includes(s),
    );

    const activeGroups: Array<{ label: string; sections: CanonicalStageSection[] }> = [];
    if (foundations.length > 0) {
      activeGroups.push({
        label: 'Overview, Objectives & Key Words',
        sections: foundations,
      });
    }
    if (stepwise.length > 0) {
      activeGroups.push({
        label: 'StepWise Understanding & Examples',
        sections: stepwise,
      });
    }
    if (exercises.length > 0) {
      activeGroups.push({
        label: 'Exercises & Assignments',
        sections: exercises,
      });
    }

    // Only decompose when spanning at least 2 distinct Resource groups AND >= 4 target sections (or >= 4 breakdown items)
    if (activeGroups.length >= 2 && (targetSections.length >= 4 || breakdownCount >= 4)) {
      return activeGroups.map((group, idx) => ({
        index: idx + 1,
        total: activeGroups.length,
        label: group.label,
        targetSections: group.sections,
      }));
    }
  }

  // Keep `Lesson` as a single atomic pass so `videos[].questions`, `read[].questions`,
  // and `practiceQuestions[]` are generated together in one coherent JSON output without
  // Pass-1 ("Videos & Read Slides") leaving `videos[].questions = []` for Pass-2.

  if (stage === 'Present') {
    const slideContent = targetSections.filter((s) =>
      ['notes', 'images', 'videos', 'embeds'].includes(s),
    );
    const checkpoints = targetSections.filter((s) => s === 'practiceQuestions');
    if (slideContent.length >= 2 && checkpoints.length > 0 && breakdownCount >= 3) {
      return [
        {
          index: 1,
          total: 2,
          label: 'Slide Notes & Visual Media',
          targetSections: slideContent,
        },
        {
          index: 2,
          total: 2,
          label: 'Slide Practice Questions',
          targetSections: checkpoints,
        },
      ];
    }
  }

  return [
    {
      index: 1,
      total: 1,
      label: `${stage} Generation`,
      targetSections,
    },
  ];
}

/**
 * Appends a pass-scoping directive at the end of `basePrompt` so the static prefix
 * remains 100% cached across all passes in Vertex AI.
 */
export function buildPassPrompt(
  basePrompt: string,
  pass: ExecutionPassSpec,
  maxChars = MAX_GENERATION_PROMPT_CHARS,
): string {
  if (pass.total <= 1) {
    return trimPromptPreservingTailChecklist(basePrompt, maxChars);
  }
  const sectionList = pass.targetSections.join(', ');
  const passSuffix = [
    '',
    `EXECUTION PASS SCOPE (Pass ${pass.index} of ${pass.total} — ${pass.label}):`,
    `- FAST PASS RULE: In this pass, generate or update ONLY these top-level section(s) in \`after\`: **${sectionList}**.`,
    `- Do NOT spend time planning, reasoning about, or authoring untargeted sections in this pass — copy all other top-level sections in \`after\` unchanged from \`Stored document\` (keeping empty arrays \`[]\` empty) so they merge cleanly across passes.`,
  ].join('\n');

  if (basePrompt.length + passSuffix.length <= maxChars) {
    return `${basePrompt}${passSuffix}`;
  }
  const availableBase = Math.max(1000, maxChars - passSuffix.length);
  return `${trimPromptPreservingTailChecklist(basePrompt, availableBase)}${passSuffix}`;
}

/**
 * Ensures newly generated IDs in later passes never collide with IDs minted in earlier passes,
 * while keeping all IDs that existed in `baseline` untouched.
 */
export function deduplicateMergedStageIds(
  stage: EngineStage,
  baseline: unknown,
  merged: unknown,
): unknown {
  if (!isPlainObject(merged)) return merged;
  const baselineIds = new Set<string>();
  const collectIds = (val: unknown) => {
    if (!val || typeof val !== 'object') return;
    if (Array.isArray(val)) {
      val.forEach(collectIds);
      return;
    }
    const rec = val as Record<string, unknown>;
    if (typeof rec.id === 'string' && rec.id.trim()) {
      baselineIds.add(rec.id);
    }
    for (const child of Object.values(rec)) collectIds(child);
  };
  collectIds(baseline);

  const clone = structuredClone(merged);
  const seenIds = new Set<string>(baselineIds);
  let counter = 1;

  const disambiguate = (val: unknown, inStepwiseRow = false) => {
    if (!val || typeof val !== 'object') return;
    if (Array.isArray(val)) {
      val.forEach((item) => disambiguate(item, inStepwiseRow));
      return;
    }
    const rec = val as Record<string, unknown>;
    // Do not rename StepWise expression box IDs (`s1_r1_b1`) since `parent_id` references them within the same example
    if (!inStepwiseRow && typeof rec.id === 'string' && rec.id.trim()) {
      const currentId = rec.id;
      if (!baselineIds.has(currentId)) {
        if (seenIds.has(currentId)) {
          let nextId = `${stage.toLowerCase()}_merged_${counter++}`;
          while (seenIds.has(nextId)) {
            nextId = `${stage.toLowerCase()}_merged_${counter++}`;
          }
          rec.id = nextId;
          seenIds.add(nextId);
        } else {
          seenIds.add(currentId);
        }
      }
    }
    for (const [key, child] of Object.entries(rec)) {
      if (key === 'parent_id') continue;
      disambiguate(child, inStepwiseRow || key === 'row');
    }
  };

  disambiguate(clone, false);
  return clone;
}

/**
 * Merges the targeted sections from each completed pass onto `baselineValue`.
 */
export function mergeStagePassOutputs(
  stage: EngineStage,
  baselineValue: unknown,
  passResults: ReadonlyArray<{
    pass: ExecutionPassSpec;
    after: unknown;
    report: ReviewReport;
  }>,
  fallbackSummary?: string,
  activeDraftValue?: unknown,
): { after: unknown; report: ReviewReport } {
  if (passResults.length === 0) {
    throw new Error('No generation pass results available to merge.');
  }
  if (passResults.length === 1) {
    return {
      after: passResults[0].after,
      report: passResults[0].report,
    };
  }

  const baseObj = isPlainObject(activeDraftValue)
    ? structuredClone(activeDraftValue)
    : isPlainObject(baselineValue)
      ? structuredClone(baselineValue)
      : isPlainObject(passResults[0].after)
        ? structuredClone(passResults[0].after)
        : {};

  for (const { pass, after } of passResults) {
    if (!isPlainObject(after)) continue;
    for (const section of pass.targetSections) {
      if (section === 'questions' || section === 'outline') continue;
      if (after[section] !== undefined) {
        baseObj[section] = structuredClone(after[section]);
      }
    }
  }

  const titleRestored = restoreImmutableStageTitles(stage, baselineValue, baseObj);
  const identityReconciled = reconcileReplacedStageIdentities(baselineValue, titleRestored);
  const deduplicated = deduplicateMergedStageIds(stage, baselineValue, identityReconciled);

  const summarySet = new Set<string>();
  const warningSet = new Set<string>();
  for (const { report } of passResults) {
    for (const s of report.summary ?? []) {
      if (s?.trim()) summarySet.add(s.trim());
    }
    for (const w of report.warnings ?? []) {
      if (w?.trim()) warningSet.add(w.trim());
    }
  }

  const combinedRawReport: ReviewReport = {
    summary:
      summarySet.size > 0
        ? Array.from(summarySet)
        : [fallbackSummary?.trim() || `Generated ${stage} content across ${passResults.length} passes.`],
    changes: passResults[0]?.report?.changes ?? [],
    warnings: Array.from(warningSet),
  };

  const reconciledReport = reconcileReportWithDiff(
    baselineValue,
    deduplicated,
    combinedRawReport,
    stage,
    fallbackSummary,
  );

  return {
    after: deduplicated,
    report: reconciledReport,
  };
}

/**
 * Determines whether an error thrown during a Step 2 pass is a validation/schema defect
 * that can be fixed by a bounded Self-Repair pass (as opposed to auth, quota, concurrency,
 * stale revision, disabled feature, or cancellation errors, which must fail immediately).
 */
export function isRepairableGenerationError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  if ((error as { name?: string }).name === 'AbortError') return false;
  const message = error instanceof Error ? error.message : String(error);
  if (!message) return false;

  // Never retry auth, quota, concurrency, stale revision, disabled, or network timeout errors
  if (
    /Sign in|Unsupported|allowance reached|Two Engine generations|already attempted|Content changed|disabled|unavailable|does not match|timed out|cancelled/i.test(
      message,
    )
  ) {
    return false;
  }

  return /AI output failed|failed content, report, title or identity validation|AI output is too large|Invalid JSON|Unrecognized Resource|Referenced expression box|Referenced box|Duplicate identity|Answer must point to|Existing content identities|Stage titles are owned by Outline|The report|Generated questions need|Generated MCQs need/i.test(
    message,
  );
}

function extractBaselineIdManifest(baselineValue: unknown, maxIds = 40): string | null {
  const ids: string[] = [];
  const seen = new Set<string>();
  const walk = (node: unknown, inStepwiseRow = false) => {
    if (!node || typeof node !== 'object' || ids.length >= maxIds) return;
    if (Array.isArray(node)) {
      node.forEach((child) => walk(child, inStepwiseRow));
      return;
    }
    const rec = node as Record<string, unknown>;
    if (!inStepwiseRow && typeof rec.id === 'string' && rec.id.trim() && !seen.has(rec.id.trim())) {
      seen.add(rec.id.trim());
      ids.push(rec.id.trim());
    }
    for (const [k, v] of Object.entries(rec)) {
      if (k === 'parent_id') continue;
      walk(v, inStepwiseRow || k === 'row');
    }
  };
  walk(baselineValue, false);
  if (ids.length === 0) return null;
  return `Required existing IDs from Stored document that MUST be retained/reused in-place in "after": ${JSON.stringify(ids)}`;
}

async function waitWithAbort(delayMs: number, signal: AbortSignal): Promise<void> {
  if (delayMs <= 0) return;
  if (signal.aborted) {
    throw new DOMException('Proposal request cancelled.', 'AbortError');
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, delayMs);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Proposal request cancelled.', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export interface BoundedExecutionLoopOptions {
  basePrompt: string;
  action?: EngineConfirmGenerationAction;
  model?: EngineGenerationModel;
  activeDraftValue?: unknown;
  baseTransport: ProposalTransport;
  createPassTransport: (prompt: string) => ProposalTransport;
  onProgress?: (statusText: string, telemetry: ExecutionLoopTelemetry) => void;
  maxSelfRepairRetries?: number;
  retryDelayMs?: number;
}

/**
 * Wraps Step 2 generation in a Bounded Two-Tier Execution Loop:
 * - Tier 1: Adaptive Multi-Section Task Decomposition (1 pass for normal scope; 2–3 passes for large multi-section scope)
 * - Tier 2: Deterministic Output Validation & Self-Repair Retry (max 1 targeted repair retry on validation failure)
 */
export function createBoundedExecutionLoopTransport(
  options: BoundedExecutionLoopOptions,
): ProposalTransport {
  const maxRetries = options.maxSelfRepairRetries ?? MAX_SELF_REPAIR_RETRIES;
  const retryDelayMs = options.retryDelayMs ?? 250;

  return async (input: RequestInput & { baseline: ReviewTarget; signal: AbortSignal }) => {
    const passes = decomposeGenerationAction(input.stage, options.action);
    const telemetry: ExecutionLoopTelemetry = {
      totalPasses: passes.length,
      completedPasses: 0,
      selfRepairRetries: 0,
      decomposed: passes.length > 1,
      passLabels: passes.map((p) => p.label),
    };

    const baselineIdManifest = extractBaselineIdManifest(input.baseline?.value);

    const passResults: Array<{
      pass: ExecutionPassSpec;
      after: unknown;
      report: ReviewReport;
    }> = [];

    for (const pass of passes) {
      if (input.signal.aborted) {
        throw new DOMException('Proposal request cancelled.', 'AbortError');
      }

      const initialPassPrompt = buildPassPrompt(options.basePrompt, pass);
      if (passes.length > 1) {
        options.onProgress?.(
          `Pass ${pass.index} of ${pass.total}: Generating ${pass.label}…`,
          telemetry,
        );
      }

      let currentPrompt = initialPassPrompt;
      let attempt = 0;
      let passSucceeded = false;
      let lastRepairableError: string | null = null;

      while (attempt <= maxRetries && !passSucceeded) {
        if (input.signal.aborted) {
          throw new DOMException('Proposal request cancelled.', 'AbortError');
        }

        if (attempt > 0 && retryDelayMs > 0) {
          await waitWithAbort(retryDelayMs, input.signal);
        }

        const isFirstPrimaryCall = pass.index === 1 && pass.total === 1 && attempt === 0;
        const transport = isFirstPrimaryCall
          ? options.baseTransport
          : options.createPassTransport(currentPrompt);
        const passInput = isFirstPrimaryCall
          ? input
          : { ...input, proposalId: crypto.randomUUID() };

        let rawOutput: { after: unknown; report: unknown };
        try {
          rawOutput = (await transport(passInput)) as { after: unknown; report: unknown };
        } catch (err: any) {
          const errMessage = err instanceof Error ? err.message : String(err);
          if (attempt < maxRetries && isRepairableGenerationError(err)) {
            attempt++;
            telemetry.selfRepairRetries++;
            lastRepairableError = errMessage;
            options.onProgress?.(
              passes.length > 1
                ? `Pass ${pass.index}/${pass.total}: Auto-repairing validation issue…`
                : 'Auto-repairing schema validation issue…',
              telemetry,
            );
            const repairIssues = [errMessage];
            if (baselineIdManifest) {
              repairIssues.push(baselineIdManifest);
            }
            currentPrompt = buildSelfRepairPrompt(initialPassPrompt, repairIssues);
            continue;
          }
          if (
            attempt > 0 &&
            lastRepairableError &&
            /AI generation failed\. No content was saved/i.test(errMessage)
          ) {
            throw new Error(`${errMessage} (Initial validation error: ${lastRepairableError})`);
          }
          throw err;
        }

        const candidateAfter = options.activeDraftValue
          ? mergeUntargetedDraftSections(
              input.stage,
              input.baseline.value,
              options.activeDraftValue,
              rawOutput?.after,
              pass.targetSections,
            )
          : rawOutput?.after;

        const validation = validateGeneratedStageOutput({
          proposalId: passInput.proposalId,
          targetId: input.targetId,
          revision: input.baseline.revision,
          stage: input.stage,
          chapter: input.chapter,
          context: input.context,
          before: input.baseline.value,
          after: candidateAfter,
          report: rawOutput?.report,
          action: options.action,
          targetSections: passes.length > 1 ? pass.targetSections : undefined,
        });

        if (validation.valid && validation.repairedReport) {
          passResults.push({
            pass,
            after: validation.repairedAfter,
            report: validation.repairedReport,
          });
          telemetry.completedPasses++;
          passSucceeded = true;
          break;
        }

        if (attempt < maxRetries) {
          attempt++;
          telemetry.selfRepairRetries++;
          options.onProgress?.(
            passes.length > 1
              ? `Pass ${pass.index}/${pass.total}: Auto-repairing output structure…`
              : 'Auto-repairing output structure…',
            telemetry,
          );
          currentPrompt = buildSelfRepairPrompt(
            initialPassPrompt,
            validation.issues.length > 0
              ? validation.issues
              : ['Generated output did not satisfy stage schema validation.'],
          );
          continue;
        }

        // If we exhausted self-repair retries, return the last normalized output so
        // `captureReviewProposal` surfaces the canonical error message to the caller.
        return {
          after: validation.repairedAfter ?? rawOutput?.after,
          report: rawOutput?.report,
        };
      }
    }

    if (passResults.length === 1) {
      return {
        after: passResults[0].after,
        report: passResults[0].report,
      };
    }

    const merged = mergeStagePassOutputs(
      input.stage,
      input.baseline.value,
      passResults,
      options.action?.summary,
      options.activeDraftValue,
    );

    const finalValidation = validateGeneratedStageOutput({
      proposalId: input.proposalId,
      targetId: input.targetId,
      revision: input.baseline.revision,
      stage: input.stage,
      chapter: input.chapter,
      context: input.context,
      before: input.baseline.value,
      after: merged.after,
      report: merged.report,
      action: options.action,
    });

    if (finalValidation.valid && finalValidation.repairedReport) {
      return {
        after: finalValidation.repairedAfter,
        report: finalValidation.repairedReport,
      };
    }

    return merged;
  };
}
