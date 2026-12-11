import type {
  EngineChatAttachmentItem,
  EngineChatAttachmentMeta,
} from './engineChatAttachments';
import type {
  EngineConfirmGenerationAction,
  EngineResourcePhase1Report,
} from './engineRequestHandler';
import { reviewChanges, type ReviewContext, type ReviewReport } from './engineReview';
import type { ReviewProposal } from './engineReviewLifecycle';
import type { EngineStage } from './engineValidation';
import { extractResourceCartridgeFromText } from './ResourcePrompts/Framework/shared';
import { getStageGenerationPrompt } from './stageGenerationPrompts';

const MAX_GENERATION_IMAGES = 5;
const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);

function isImageAttachmentRef(extOrName: string, mimeType?: string): boolean {
  if (mimeType && /^image\/(png|jpe?g|webp)$/i.test(mimeType.trim())) return true;
  const clean = String(extOrName || '').trim().toLowerCase();
  const ext = clean.includes('.') ? clean.slice(clean.lastIndexOf('.') + 1) : clean;
  return IMAGE_EXTENSIONS.has(ext);
}

function normalizeGenerationImageMime(
  extOrName: string,
  mimeType?: string,
): 'image/png' | 'image/jpeg' | 'image/webp' {
  const m = String(mimeType || '').trim().toLowerCase();
  if (m === 'image/png') return 'image/png';
  if (m === 'image/webp') return 'image/webp';
  if (m === 'image/jpeg' || m === 'image/jpg') return 'image/jpeg';
  const clean = String(extOrName || '').trim().toLowerCase();
  const ext = clean.includes('.') ? clean.slice(clean.lastIndexOf('.') + 1) : clean;
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return 'image/jpeg';
}

export interface EngineGenerationImageInput {
  name: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  data: string;
}

/**
 * Maximum prompt length accepted by `engine-generate` (`24000` chars).
 * Keep a safety margin so combined stage contract + attached file excerpts + proposal plan
 * never fail server-side request validation.
 */
export const MAX_GENERATION_PROMPT_CHARS = 23500;

export interface EngineGeneratedResultStats {
  added: number;
  changed: number;
  removed: number;
  questionsCount: number | null;
}

export interface EngineGeneratedResultSnapshot {
  proposalId: string;
  targetId: string;
  revision: string;
  stage: EngineStage;
  chapter: string;
  target?: string;
  context: ReviewContext;
  before: unknown;
  after: unknown;
  report: ReviewReport;
}

export interface EngineGeneratedResultCard {
  proposalId: string;
  targetId: string;
  stage: EngineStage;
  chapter: string;
  title: string;
  subtitle?: string;
  summary: string;
  highlights: string[];
  warnings: string[];
  stats: EngineGeneratedResultStats;
  model: string;
  createdAt: string;
  status: 'pending' | 'approved' | 'declined';
  favorite?: boolean;
  outlineWorkflow?: {
    workflowKey: string;
    unitId: string;
    unitTitle: string;
  };
  assessmentWorkflow?: {
    workflowKey: string;
    domainId: string;
    domainTitle: string;
    chapterId?: string;
  };
  presentWorkflow?: {
    workflowKey: string;
    segmentId: string;
    segmentTitle: string;
    partId: string;
  };
  lessonWorkflow?: {
    workflowKey: string;
    partId: string;
    partTitle: string;
  };
  resourceWorkflow?: {
    kind: 'base_knowledge' | 'phase3_sbs';
    chapterId: string;
    chapterTitle: string;
    contentLanguage?: string;
    recommendedCartridge?: 'tree-stepwise' | 'image-stepwise' | 'concept-mapping' | 'legacy' | null;
    selectedCartridge?: 'tree-stepwise' | 'image-stepwise' | 'concept-mapping' | 'legacy' | null;
    phase1Report?: EngineResourcePhase1Report;
  };
  snapshot?: EngineGeneratedResultSnapshot;
}

export interface ActiveUnapprovedDraftInfo {
  proposalId: string;
  title: string;
  summary: string;
  after: unknown;
}

/**
 * Resolves the active unapproved draft (`after` JSON) for a given `(stage, targetId)`
 * from either the currently open pending Review session or the latest pending version card in chat.
 */
export function resolveActiveUnapprovedDraftForTarget(input: {
  stage: string;
  targetId?: string | null;
  activeReview?: {
    proposalId?: string;
    stage?: string;
    targetId?: string;
    chapter?: string;
    after?: unknown;
    report?: { summary?: string[] };
  } | null;
  reviewDecision?: 'pending' | 'approved' | 'declined';
  isDemoReview?: boolean;
  messages?: ReadonlyArray<{
    generatedResult?: EngineGeneratedResultCard;
    proposalStatus?: string;
  }>;
}): ActiveUnapprovedDraftInfo | null {
  const { stage, targetId, activeReview, reviewDecision, isDemoReview, messages = [] } = input;
  if (
    !isDemoReview &&
    activeReview &&
    activeReview.stage === stage &&
    (!targetId || !activeReview.targetId || activeReview.targetId === targetId) &&
    reviewDecision === 'pending' &&
    activeReview.after !== undefined &&
    activeReview.after !== null
  ) {
    return {
      proposalId: activeReview.proposalId || 'active-review',
      title: activeReview.chapter || `${stage} draft`,
      summary: Array.isArray(activeReview.report?.summary)
        ? activeReview.report!.summary.join(' ')
        : `Unapproved ${stage} draft in Review`,
      after: activeReview.after,
    };
  }

  for (let i = messages.length - 1; i >= 0; i--) {
    const card = messages[i]?.generatedResult;
    if (!card || card.stage !== stage) continue;
    if (targetId && card.targetId && card.targetId !== targetId) continue;
    const status = messages[i]?.proposalStatus || card.status;
    if (status === 'approved' || status === 'declined') {
      return null;
    }
    if (status === 'pending' && card.snapshot?.after !== undefined && card.snapshot?.after !== null) {
      return {
        proposalId: card.proposalId,
        title: card.title,
        summary: card.summary,
        after: card.snapshot.after,
      };
    }
  }
  return null;
}

/**
 * Builds the rich generation prompt sent to `engine-generate` when the user clicks
 * **Approve & Generate** on a confirmed proposal card.
 *
 * Includes:
 * 1. The refined instruction and structured proposal breakdown/approach.
 * 2. Any active unapproved draft JSON for the same target so follow-up prompts chain onto the draft.
 * 3. Any text excerpts from files attached in the conversation so `engine-generate`
 *    grounds its JSON output in the uploaded documents as well as the subject source.
 */
export function buildGenerationPromptFromAction(
  action: EngineConfirmGenerationAction,
  conversationMessages: ReadonlyArray<{
    role?: string;
    attachments?: Array<
      Partial<EngineChatAttachmentItem & EngineChatAttachmentMeta> & {
        id?: string;
        name?: string;
        ext?: string;
        content?: string;
        textContent?: string;
        textExcerpt?: string;
      }
    >;
  }> = [],
  sessionAttachments: ReadonlyArray<
    Partial<EngineChatAttachmentItem> & {
      id?: string;
      name?: string;
      ext?: string;
      content?: string;
      textContent?: string;
      textExcerpt?: string;
    }
  > = [],
  activeDraftValue?: unknown,
): string {
  const rawRefined = (action.refinedPrompt || action.summary || '').trim();
  const attachedMarker = '--- ATTACHED REFERENCE FILES ---';
  const crossStageMarker = '--- CROSS-STAGE REFERENCE CONTEXT ---';
  const attachedIdx = rawRefined.indexOf(attachedMarker);
  const crossIdx = rawRefined.indexOf(crossStageMarker);
  const firstMarkerIdx =
    attachedIdx >= 0 && crossIdx >= 0
      ? Math.min(attachedIdx, crossIdx)
      : attachedIdx >= 0
        ? attachedIdx
        : crossIdx;
  const baseInstruction =
    firstMarkerIdx >= 0 ? rawRefined.slice(0, firstMarkerIdx).trim() : rawRefined;
  const embeddedAttachmentBlock =
    attachedIdx >= 0
      ? rawRefined
          .slice(
            attachedIdx + attachedMarker.length,
            crossIdx > attachedIdx ? crossIdx : undefined,
          )
          .trim()
      : '';
  const embeddedCrossStageBlock =
    crossIdx >= 0
      ? rawRefined
          .slice(
            crossIdx + crossStageMarker.length,
            attachedIdx > crossIdx ? attachedIdx : undefined,
          )
          .trim()
      : '';
  const prop = action.proposal;

  const sections: string[] = [];
  if (baseInstruction) {
    sections.push(baseInstruction);
  }

  if (prop && !action.lessonGenerationMeta && !action.resourceBaseKnowledgeMeta) {
    const specLines: string[] = [];
    if (prop.title) specLines.push(`Approved generation plan: ${prop.title}`);
    if (prop.objective && prop.objective !== baseInstruction) {
      specLines.push(`Objective: ${prop.objective}`);
    }
    if (Array.isArray(prop.breakdown) && prop.breakdown.length > 0) {
      specLines.push('Breakdown:');
      for (const item of prop.breakdown) {
        if (!item || (!item.label && !item.details)) continue;
        const countTag = item.count ? ` (${item.count})` : '';
        specLines.push(`- ${item.label || 'Section'}${countTag}: ${item.details || ''}`.trim());
      }
    }
    if (Array.isArray(prop.approach) && prop.approach.length > 0) {
      specLines.push('Approach:');
      for (const item of prop.approach) {
        if (typeof item === 'string') {
          if (item.trim()) specLines.push(`- ${item.trim()}`);
        } else if (item && (item.label || item.details)) {
          const countTag = item.count ? ` (${item.count})` : '';
          specLines.push(`- ${item.label || 'Approach'}${countTag}: ${item.details || ''}`.trim());
        }
      }
    }
    if (specLines.length > 0) {
      sections.push(specLines.join('\n'));
    }
  }

  if (activeDraftValue !== undefined && activeDraftValue !== null) {
    try {
      const rawDraftJson = JSON.stringify(activeDraftValue);
      if (rawDraftJson && rawDraftJson !== '{}' && rawDraftJson !== '[]') {
        const boundedDraftJson =
          rawDraftJson.length > 5_200
            ? `${rawDraftJson.slice(0, 5_170)}… [truncated]`
            : rawDraftJson;
        sections.push(
          [
            '--- ACTIVE UNAPPROVED DRAFT JSON (CHAIN THIS FOLLOW-UP ONTO THIS DRAFT) ---',
            'The teacher is iterating on the following unapproved draft version before saving to the database.',
            'Use this draft as your working starting point for "after" (while preserving existing "id" values from Stored document where items correspond), and apply the new instructions above on top of this draft:',
            boundedDraftJson,
          ].join('\n'),
        );
      }
    } catch {
      // Ignore draft serialization issues
    }
  }

  // Collect unique attachments from session + conversation that carry extracted text
  const seenKeys = new Set<string>();
  const textAttachments: Array<{ name: string; text: string }> = [];
  const pushTextAttachment = (att: {
    id?: string;
    name?: string;
    ext?: string;
    mimeType?: string;
    imageDataBase64?: string;
    content?: string;
    textContent?: string;
    textExcerpt?: string;
  }) => {
    if (!att) return;
    if (att.imageDataBase64 || isImageAttachmentRef(att.ext || att.name || '', att.mimeType)) return;
    const rawText = (att.content || att.textContent || att.textExcerpt || '').trim();
    if (!rawText || rawText.startsWith('[Attached Image:')) return;
    const key = `${(att.name || '').toLowerCase()}::${att.ext || ''}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    textAttachments.push({ name: att.name || 'Attached file', text: rawText });
  };

  for (let i = sessionAttachments.length - 1; i >= 0; i--) {
    pushTextAttachment(sessionAttachments[i]);
  }
  for (let i = conversationMessages.length - 1; i >= 0; i--) {
    const msg = conversationMessages[i];
    if (!Array.isArray(msg?.attachments)) continue;
    for (const att of msg.attachments) {
      pushTextAttachment(att);
    }
  }

  const finalValidationChecklist = [
    'FINAL SERVER VALIDATION CHECKLIST (MANDATORY):',
    '1. Return ONLY `{ "after": ..., "report": { "summary": ["..."], "changes": [{"title": "...", "description": "...", "reason": "...", "action": "updated", "path": []}], "warnings": [] } }`.',
    '2. `report.summary` and `report.warnings` MUST be JSON arrays of strings (`["..."]` / `[]`), NEVER a plain string.',
    '3. Preserve every existing `"id"` from `Stored document` in the same list in `"after"` (reuse existing `"id"`s in-place when overwriting/regenerating items; mint new `"id"`s only for additional items beyond the existing count).',
    '4. For every MCQ item (Standard 4-Option MCQ, 2-Option `["True", "False"]` True/False MCQ, or 4-Option Odd-One-Out MCQ), `"options"` MUST be a plain string array (`string[]`, NEVER `{a,b,c,d}`), `"correctAnswer"` MUST be a 0-based integer index (`0 <= correctAnswer < options.length`), `"explanation"` MUST be a non-empty string, and every `$...$` or `{...}` delimiter MUST be balanced.',
  ].join('\n');

  const rawDynamicPrompt = sections.join('\n\n').trim() || 'Generate the requested stage content.';
  const staticContractBlock = getStageGenerationPrompt(
    action.stage,
    action.stage === 'Resource'
      ? {
          baseKnowledgeOnly: Boolean(action.resourceBaseKnowledgeMeta),
          selectedCartridge: action.resourceBaseKnowledgeMeta
            ? null
            : extractResourceCartridgeFromText(baseInstruction),
        }
      : undefined,
  );
  // Reserve 1,500 chars of headroom under MAX_GENERATION_PROMPT_CHARS so multi-pass or
  // self-repair suffixes can be appended without slicing off the dynamic instruction or checklist.
  const basePromptBudget = Math.max(8_000, MAX_GENERATION_PROMPT_CHARS - 1_500);
  const maxDynamicBodyChars = Math.max(
    2_500,
    basePromptBudget - staticContractBlock.length - finalValidationChecklist.length - 120,
  );
  const boundedDynamicBody =
    rawDynamicPrompt.length > maxDynamicBodyChars
      ? `${rawDynamicPrompt.slice(0, maxDynamicBodyChars - 24)}… [truncated]`
      : rawDynamicPrompt;
  const dynamicPrompt = `${boundedDynamicBody}\n\n${finalValidationChecklist}`;

  const attachmentBlocks: string[] = [];
  if (embeddedAttachmentBlock) {
    attachmentBlocks.push(embeddedAttachmentBlock);
  }
  if (textAttachments.length > 0) {
    const roughRemaining = Math.max(
      1_200,
      basePromptBudget - staticContractBlock.length - dynamicPrompt.length - 200,
    );
    const perFileBudget = Math.max(400, Math.floor(roughRemaining / textAttachments.length));
    for (const att of textAttachments) {
      const excerpt =
        att.text.length > perFileBudget
          ? `${att.text.slice(0, perFileBudget)}… [truncated]`
          : att.text;
      attachmentBlocks.push(`--- Attached File: ${att.name} ---\n${excerpt}`);
    }
  }

  const rawAttachmentSection =
    attachmentBlocks.length > 0
      ? `\n\nAttached reference material:\n${attachmentBlocks.join('\n\n')}`
      : '';
  const rawCrossStageSection = embeddedCrossStageBlock
    ? `\n\nCross-stage curriculum reference:\n${embeddedCrossStageBlock}`
    : '';
  const combinedMiddle = `${rawAttachmentSection}${rawCrossStageSection}`;

  const availableMiddleBudget = Math.max(
    0,
    basePromptBudget - staticContractBlock.length - dynamicPrompt.length - 4,
  );
  const boundedMiddle =
    combinedMiddle.length > availableMiddleBudget
      ? availableMiddleBudget > 160
        ? `${combinedMiddle.slice(0, availableMiddleBudget - 24)}… [truncated]`
        : ''
      : combinedMiddle;

  return trimPromptPreservingTailChecklist(
    `${staticContractBlock}${boundedMiddle}\n\n${dynamicPrompt}`,
    MAX_GENERATION_PROMPT_CHARS,
  );
}

/**
 * Trims a prompt to `maxChars` without slicing off the trailing `FINAL SERVER VALIDATION CHECKLIST`
 * or dynamic user instructions at the bottom of the prompt.
 */
export function trimPromptPreservingTailChecklist(
  prompt: string,
  maxChars: number = MAX_GENERATION_PROMPT_CHARS,
): string {
  if (prompt.length <= maxChars) return prompt;
  const checklistMarker = 'FINAL SERVER VALIDATION CHECKLIST (MANDATORY):';
  const markerIdx = prompt.lastIndexOf(checklistMarker);
  if (markerIdx === -1) {
    return prompt.slice(0, maxChars);
  }
  const tailBlock = prompt.slice(markerIdx);
  if (tailBlock.length + 120 >= maxChars) {
    return prompt.slice(0, maxChars);
  }
  const headBudget = maxChars - tailBlock.length - 28;
  return `${prompt.slice(0, headBudget)}… [truncated]\n\n${tailBlock}`;
}

/**
 * Resolves up to 5 unique image attachments from the active session and chat messages
 * so Step 2 (`engine-generate`) can receive them as multimodal inputs alongside text.
 */
export async function resolveGenerationImagesForAction(
  conversationMessages: ReadonlyArray<{
    role?: string;
    attachments?: Array<
      Partial<EngineChatAttachmentItem & EngineChatAttachmentMeta> & {
        id?: string;
        name?: string;
        ext?: string;
        url?: string;
        mimeType?: string;
        imageDataBase64?: string;
      }
    >;
  }> = [],
  sessionAttachments: ReadonlyArray<
    Partial<EngineChatAttachmentItem> & {
      id?: string;
      name?: string;
      ext?: string;
      url?: string;
      mimeType?: string;
      imageDataBase64?: string;
    }
  > = [],
  fetchRemoteImage?: (
    url: string,
    name: string,
    ext?: string,
  ) => Promise<{ imageDataBase64?: string; mimeType?: string }>,
): Promise<EngineGenerationImageInput[]> {
  const seenKeys = new Set<string>();
  const candidates: Array<{
    name: string;
    ext: string;
    mimeType?: string;
    imageDataBase64?: string;
    url?: string;
  }> = [];

  const pushCandidate = (att: {
    name?: string;
    ext?: string;
    mimeType?: string;
    imageDataBase64?: string;
    url?: string;
  }) => {
    if (!att) return;
    const isImg = Boolean(att.imageDataBase64) || isImageAttachmentRef(att.ext || att.name || '', att.mimeType);
    if (!isImg) return;
    const name = (att.name || 'Attached Image').trim();
    const ext = (att.ext || '').toLowerCase();
    const key = `${name.toLowerCase()}::${ext}::${att.url || ''}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    candidates.push({
      name,
      ext,
      mimeType: att.mimeType,
      imageDataBase64: att.imageDataBase64,
      url: att.url,
    });
  };

  for (let i = sessionAttachments.length - 1; i >= 0; i--) {
    pushCandidate(sessionAttachments[i]);
  }
  for (let i = conversationMessages.length - 1; i >= 0; i--) {
    const msg = conversationMessages[i];
    if (!Array.isArray(msg?.attachments)) continue;
    for (const att of msg.attachments) {
      pushCandidate(att);
    }
  }

  const resolved: EngineGenerationImageInput[] = [];
  for (const cand of candidates.slice(0, MAX_GENERATION_IMAGES)) {
    let base64 = cand.imageDataBase64?.trim() || '';
    let mimeType = normalizeGenerationImageMime(cand.ext || cand.name, cand.mimeType);
    if (!base64 && cand.url && fetchRemoteImage) {
      try {
        const fetched = await fetchRemoteImage(cand.url, cand.name, cand.ext);
        if (fetched.imageDataBase64) {
          base64 = fetched.imageDataBase64.trim();
          if (fetched.mimeType) {
            mimeType = normalizeGenerationImageMime(cand.ext || cand.name, fetched.mimeType);
          }
        }
      } catch {
        // Ignore remote image fetch failure and continue with remaining attachments
      }
    }
    if (base64) {
      resolved.push({
        name: cand.name,
        mimeType,
        data: base64,
      });
    }
  }
  return resolved;
}

function countQuestionsInValue(value: unknown): number | null {
  if (Array.isArray(value)) {
    const hasQuestions = value.some(
      (item) =>
        item &&
        typeof item === 'object' &&
        ('question' in item || 'options' in item || 'correctAnswer' in item),
    );
    return hasQuestions || value.length === 0 ? value.length : null;
  }
  if (!value || typeof value !== 'object') return null;
  const rec = value as Record<string, any>;
  if (Array.isArray(rec.questions)) return rec.questions.length;
  if (Array.isArray(rec.practiceQuestions)) {
    let total = rec.practiceQuestions.length;
    if (Array.isArray(rec.videos)) {
      for (const v of rec.videos) {
        if (Array.isArray(v?.questions)) total += v.questions.length;
      }
    }
    if (Array.isArray(rec.read)) {
      for (const r of rec.read) {
        if (Array.isArray(r?.questions)) total += r.questions.length;
      }
    }
    return total;
  }
  if ('overview' in rec || 'exercise' in rec || 'step_by_step_understanding' in rec) {
    let total = 0;
    let found = false;
    for (const sec of ['overview', 'objectives', 'introduction', 'key_words']) {
      if (Array.isArray(rec[sec]?.mcqs)) {
        total += rec[sec].mcqs.length;
        found = true;
      }
    }
    if (Array.isArray(rec.step_by_step_understanding)) {
      for (const step of rec.step_by_step_understanding) {
        if (Array.isArray(step?.mcqs)) {
          total += step.mcqs.length;
          found = true;
        }
      }
    }
    if (Array.isArray(rec.exercise?.multiple_choice)) {
      total += rec.exercise.multiple_choice.length;
      found = true;
    }
    return found ? total : null;
  }
  return null;
}

/**
 * Computes human-readable diff and question statistics from `before`, `after`, and optional `report`.
 */
export function computeGeneratedResultStats(
  before: unknown,
  after: unknown,
  report?: { changes?: ReadonlyArray<{ action?: string; type?: string; path?: unknown }> } | null,
): EngineGeneratedResultStats {
  const reportChanges = Array.isArray(report?.changes) ? report!.changes : [];
  const isSingleRootReportChange =
    reportChanges.length === 1 &&
    Array.isArray(reportChanges[0]?.path) &&
    (reportChanges[0]!.path as unknown[]).length === 0;
  let added = 0;
  let changed = 0;
  let removed = 0;

  if (reportChanges.length > 0 && !isSingleRootReportChange) {
    for (const item of reportChanges) {
      const kind = item?.action || item?.type;
      if (kind === 'added') added++;
      else if (kind === 'removed') removed++;
      else changed++;
    }
  } else {
    const rawDiff = reviewChanges(before, after);
    for (const ch of rawDiff) {
      if (ch.kind === 'added') added++;
      else if (ch.kind === 'removed') removed++;
      else changed++;
    }
  }

  return {
    added,
    changed,
    removed,
    questionsCount: countQuestionsInValue(after),
  };
}

/**
 * Builds the structured `EngineGeneratedResultCard` to attach to the assistant chat message
 * once `reviewSession.requestProposal(...)` resolves.
 */
export function buildGeneratedResultCard(input: {
  proposal: ReviewProposal & { baselineRevision?: string; createdAt?: string };
  action?: EngineConfirmGenerationAction;
  model: string;
}): EngineGeneratedResultCard {
  const { proposal, action, model } = input;
  const stats = computeGeneratedResultStats(proposal.before, proposal.after, proposal.report as any);

  const rawReportSummary: unknown = (proposal.report as any)?.summary;
  const reportSummary = Array.isArray(rawReportSummary)
    ? rawReportSummary.filter((s) => typeof s === 'string' && s.trim()).join(' ')
    : typeof rawReportSummary === 'string'
      ? rawReportSummary.trim()
      : '';

  const title =
    action?.proposal?.title?.trim() ||
    (typeof (proposal.report as any)?.title === 'string' && (proposal.report as any).title.trim()) ||
    `${proposal.stage} Proposal Ready — ${proposal.chapter || 'Selected Target'}`;
  const subtitle =
    action?.proposal?.subtitle?.trim() ||
    action?.segments?.[0]?.trim() ||
    action?.parts?.[0]?.trim() ||
    proposal.chapter?.trim() ||
    undefined;

  const summary =
    reportSummary ||
    action?.summary?.trim() ||
    `Generated validated ${proposal.stage} JSON for ${proposal.chapter}.`;

  const rawChanges: any[] = Array.isArray((proposal.report as any)?.changes)
    ? (proposal.report as any).changes
    : [];
  const highlights = rawChanges
    .map((c) => {
      if (!c || typeof c !== 'object') return '';
      if (typeof c.title === 'string' && c.title.trim()) {
        const desc = typeof c.description === 'string' && c.description.trim() ? ` — ${c.description.trim()}` : '';
        return `${c.title.trim()}${desc}`;
      }
      if (typeof c.summary === 'string' && c.summary.trim()) {
        return c.summary.trim();
      }
      return '';
    })
    .filter(Boolean)
    .slice(0, 6);

  const warnings: string[] = Array.isArray((proposal.report as any)?.warnings)
    ? (proposal.report as any).warnings.filter((w: unknown) => typeof w === 'string' && w.trim())
    : [];

  const revision =
    (typeof proposal.revision === 'string' && proposal.revision) ||
    (typeof proposal.baselineRevision === 'string' && proposal.baselineRevision) ||
    '0';

  const normalizedReport: ReviewReport = {
    summary: Array.isArray(rawReportSummary) && rawReportSummary.length > 0
      ? rawReportSummary
      : [summary],
    changes: rawChanges
      .map((c) => ({
        title: typeof c?.title === 'string' && c.title.trim() ? c.title.trim() : (typeof c?.summary === 'string' && c.summary.trim() ? c.summary.trim() : 'Updated content'),
        description: typeof c?.description === 'string' && c.description.trim() ? c.description.trim() : (typeof c?.summary === 'string' && c.summary.trim() ? c.summary.trim() : 'Updated stage content'),
        reason: typeof c?.reason === 'string' && c.reason.trim() ? c.reason.trim() : 'Requested in chat',
        action: (c?.action === 'added' || c?.action === 'removed' || c?.action === 'updated'
          ? c.action
          : c?.type === 'added' || c?.type === 'removed'
            ? c.type
            : 'updated') as 'added' | 'updated' | 'removed',
        path: Array.isArray(c?.path)
          ? c.path
          : typeof c?.path === 'string' && c.path.trim()
            ? [c.path.trim()]
            : [],
      })),
    warnings,
  };

  return {
    proposalId: proposal.proposalId,
    targetId: proposal.targetId,
    stage: proposal.stage,
    chapter: proposal.chapter,
    title,
    ...(subtitle ? { subtitle } : {}),
    summary,
    highlights,
    warnings,
    stats,
    model,
    createdAt: proposal.createdAt || new Date().toISOString(),
    status: 'pending',
    snapshot: {
      proposalId: proposal.proposalId,
      targetId: proposal.targetId,
      revision,
      stage: proposal.stage,
      chapter: proposal.chapter,
      ...(proposal.target ? { target: proposal.target } : {}),
      context: proposal.context || {
        className: 'Class',
        subject: 'Subject',
        chapter: proposal.chapter || 'Chapter',
        segments: [],
      },
      before: proposal.before,
      after: proposal.after,
      report: normalizedReport,
    },
  };
}

/**
 * Reconstructs a full `ReviewProposal` from a persisted `EngineGeneratedResultCard`
 * so the teacher can click **Open in Review** on a historical or current chat message
 * and inspect the full diff (`Report`, `Preview`, `JSON`).
 */
export function reconstructReviewProposalFromCard(
  card: EngineGeneratedResultCard,
  overrideSnapshot?: EngineGeneratedResultSnapshot | null,
): ReviewProposal | null {
  const snap = overrideSnapshot ?? card?.snapshot;
  if (!snap) return null;
  return {
    proposalId: snap.proposalId || card.proposalId,
    targetId: snap.targetId || card.targetId,
    revision: snap.revision || '0',
    stage: snap.stage || card.stage,
    chapter: snap.chapter || card.chapter,
    ...(snap.target ? { target: snap.target } : {}),
    context: snap.context || {
      className: 'Class',
      subject: 'Subject',
      chapter: snap.chapter || card.chapter || 'Chapter',
      segments: [],
    },
    before: snap.before,
    after: snap.after,
    report: snap.report,
  };
}

/**
 * Formats an ISO timestamp on a version card into a concise human-readable label.
 */
export function formatVersionCardTimestamp(iso?: string | null): string {
  if (!iso || typeof iso !== 'string') return 'Just now';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Just now';

  const now = new Date();
  const diffSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diffSeconds >= 0 && diffSeconds < 60) {
    return 'Just now';
  }
  if (diffSeconds >= 60 && diffSeconds < 3600) {
    return `${Math.floor(diffSeconds / 60)}m ago`;
  }

  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const timeStr = date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

  if (sameDay) {
    return `Today, ${timeStr}`;
  }

  const dateStr = date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  });
  return `${dateStr}, ${timeStr}`;
}
