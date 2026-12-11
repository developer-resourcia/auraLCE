import type { EngineTargetSnapshot } from '../../engineContextSnapshot';
import type { PresentPromptId } from './promptCatalogue';
import {
  extractPresentCheckpointCountFromText,
  type EnginePresentPhase1SegmentReport,
  type PresentSurgicalTargetKind,
} from './shared';
import { buildPresentSetupClarifyPrompt } from '../PhasesMode/Input/Clarify/Setup_Prompt';
import { buildPresentPhase1EmptyPrompt } from '../PhasesMode/Input/Empty/Phase1_Prompt';
import { buildPresentPhase1ExistingPrompt } from '../PhasesMode/Input/Existing/Phase1_Prompt';
import { buildPresentPhase1EditPrompt } from '../PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt';
import { buildPresentPhase1ChatPrompt } from '../PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt';
import { buildPresentPhase2EmptyPrompt } from '../PhasesMode/Input/Empty/Phase2_Prompt';
import { buildPresentPhase2ExistingPrompt } from '../PhasesMode/Input/Existing/Phase2_Prompt';
import { buildPresentPhase2EditPrompt } from '../PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt';
import { buildPresentPhase2ChatPrompt } from '../PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt';
import { buildNoteSlideSurgicalPrompt } from '../SurgicalMode/NoteSlide_Surgical_Prompt';
import { buildImageAnnotationSurgicalPrompt } from '../SurgicalMode/ImageAnnotation_Surgical_Prompt';
import { buildVideoSurgicalPrompt } from '../SurgicalMode/Video_Surgical_Prompt';
import { buildEmbedSurgicalPrompt } from '../SurgicalMode/Embed_Surgical_Prompt';
import { buildPracticeQuestionSurgicalPrompt } from '../SurgicalMode/PracticeQuestion_Surgical_Prompt';

const ACKNOWLEDGEMENT_ONLY_RE =
  /^(?:ok(?:ay)?|thanks?(?:\s+you)?|thank\s+you|great|perfect|nice|cool|got\s+it|understood|sounds\s+good|looks\s+good)[\s!.]*$/i;
const INTERROGATIVE_LEAD_RE =
  /^(?:why|how|what|which|where|when|who|can\s+you\s+explain|explain\s+why|tell\s+me)\b/i;
const SUGGESTION_LEAD_RE = /^(?:why\s+(?:not|don'?t)|how\s+about|what\s+about)\b/i;
const PHASE1_RERUN_RE =
  /\b(?:re-?run\s+phase\s*1|start\s+over|regenerate\s+(?:all\s+)?storyboards?)\b/i;
const PHASE1_MUTATION_RE =
  /\b(?:add|remove|delete|rename|retitle|split|merge|combine|change|update|edit|revise|modify|slide|annotation|checkpoint|visual)\b/i;

export function detectPresentSurgicalTargetKind(
  userPrompt: string,
  hasSelectedSegmentPresentation: boolean,
): PresentSurgicalTargetKind | null {
  if (!hasSelectedSegmentPresentation) return null;
  const cleaned = String(userPrompt ?? '').trim();
  if (!cleaned) return null;
  if (INTERROGATIVE_LEAD_RE.test(cleaned) && cleaned.endsWith('?') && !SUGGESTION_LEAD_RE.test(cleaned)) {
    return null;
  }
  if (/\b(?:annotation|pin|callout|col\s*\d+|grid\s*layout|image\s*#?\d+)\b/i.test(cleaned)) {
    return 'image_annotation';
  }
  if (/\b(?:video\s*#?\d+|update\s+video|add\s+video)\b/i.test(cleaned)) {
    return 'video';
  }
  if (/\b(?:embed\s*#?\d+|iframe|simulation\s+embed)\b/i.test(cleaned)) {
    return 'embed';
  }
  if (/\b(?:question\s*#?\d+|checkpoint\s*#?\d+|q\s*#?\d+|distractors?|explanation\s+(?:on|for)\s+q)/i.test(cleaned)) {
    return 'practice_question';
  }
  if (/\b(?:slide\s*#?\d+|note\s*#?\d+|bullet\s+points?\s+on\s+slide)\b/i.test(cleaned)) {
    return 'note';
  }
  return null;
}

export function resolvePresentPhase1Route(
  userPrompt: string,
  state: {
    hasExistingPresentation: boolean;
    hasPhase1Storyboards: boolean;
    explicitFeedbackMode?: 'edit' | 'chat' | null;
    checkpointQuestionCount?: number | null;
    needsSetupConfirmation?: boolean;
  },
): {
  routeType: 'clarify_setup' | 'input_empty' | 'input_existing' | 'feedback_edit' | 'feedback_chat';
  promptId: PresentPromptId;
} {
  const cleaned = String(userPrompt ?? '').trim();
  if (state.explicitFeedbackMode === 'edit') {
    return { routeType: 'feedback_edit', promptId: 'PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt' };
  }
  if (state.explicitFeedbackMode === 'chat') {
    return { routeType: 'feedback_chat', promptId: 'PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt' };
  }
  if (!state.hasPhase1Storyboards || PHASE1_RERUN_RE.test(cleaned)) {
    const effectiveCount =
      state.checkpointQuestionCount !== undefined
        ? state.checkpointQuestionCount
        : extractPresentCheckpointCountFromText(cleaned);
    if (state.needsSetupConfirmation || effectiveCount === null) {
      return {
        routeType: 'clarify_setup',
        promptId: 'PhasesMode/Input/Clarify/Setup_Prompt',
      };
    }
    return state.hasExistingPresentation
      ? { routeType: 'input_existing', promptId: 'PhasesMode/Input/Existing/Phase1_Prompt' }
      : { routeType: 'input_empty', promptId: 'PhasesMode/Input/Empty/Phase1_Prompt' };
  }
  if (
    ACKNOWLEDGEMENT_ONLY_RE.test(cleaned) ||
    (INTERROGATIVE_LEAD_RE.test(cleaned) && cleaned.endsWith('?') && !SUGGESTION_LEAD_RE.test(cleaned)) ||
    (INTERROGATIVE_LEAD_RE.test(cleaned) && !SUGGESTION_LEAD_RE.test(cleaned) && !PHASE1_MUTATION_RE.test(cleaned)) ||
    (cleaned.endsWith('?') && !SUGGESTION_LEAD_RE.test(cleaned) && !PHASE1_MUTATION_RE.test(cleaned))
  ) {
    return { routeType: 'feedback_chat', promptId: 'PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt' };
  }
  return { routeType: 'feedback_edit', promptId: 'PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt' };
}

export function buildPresentPromptForTarget(targetSnapshot?: EngineTargetSnapshot): string {
  const status = targetSnapshot?.presentSourceStatus;
  const userPrompt = status?.userPrompt ?? '';
  const existingSegments = Array.isArray(status?.existingPhase1Storyboards)
    ? (status.existingPhase1Storyboards as EnginePresentPhase1SegmentReport[])
    : [];
  const approvedSegment =
    status?.approvedStoryboardReport && typeof status.approvedStoryboardReport === 'object'
      ? (status.approvedStoryboardReport as EnginePresentPhase1SegmentReport)
      : null;

  if (status?.surgicalTargetKind) {
    const ctx = { targetSnapshot, userPrompt, targetKind: status.surgicalTargetKind };
    if (status.surgicalTargetKind === 'image_annotation') return buildImageAnnotationSurgicalPrompt(ctx);
    if (status.surgicalTargetKind === 'video') return buildVideoSurgicalPrompt(ctx);
    if (status.surgicalTargetKind === 'embed') return buildEmbedSurgicalPrompt(ctx);
    if (status.surgicalTargetKind === 'practice_question') return buildPracticeQuestionSurgicalPrompt(ctx);
    return buildNoteSlideSurgicalPrompt(ctx);
  }

  if (status?.phase1Completed && !status.phase1FeedbackMode) {
    const p2Ctx = {
      targetSnapshot,
      userPrompt,
      approvedSegment,
      hasPendingPhase2Proposal: status.hasPendingPhase2Proposal,
    };
    if (status.phase2FeedbackMode === 'chat') return buildPresentPhase2ChatPrompt(p2Ctx);
    if (status.phase2FeedbackMode === 'edit') return buildPresentPhase2EditPrompt(p2Ctx);
    return status.hasExistingPresentation
      ? buildPresentPhase2ExistingPrompt(p2Ctx)
      : buildPresentPhase2EmptyPrompt(p2Ctx);
  }

  const route = resolvePresentPhase1Route(userPrompt, {
    hasExistingPresentation: Boolean(status?.hasExistingPresentation),
    hasPhase1Storyboards: Boolean(status?.hasPhase1Storyboards || existingSegments.length > 0),
    explicitFeedbackMode: status?.phase1FeedbackMode ?? null,
    checkpointQuestionCount:
      status?.checkpointQuestionCount !== undefined
        ? status.checkpointQuestionCount
        : extractPresentCheckpointCountFromText(userPrompt),
    needsSetupConfirmation: Boolean(status?.needsSetupConfirmation),
  });
  const p1Ctx = {
    targetSnapshot,
    userPrompt,
    checkpointQuestionCount:
      status?.checkpointQuestionCount ?? extractPresentCheckpointCountFromText(userPrompt),
    contentLanguage: status?.contentLanguage,
    presentationSamples: status?.presentationSamples,
    focusedSegmentId: status?.focusedSegmentId ?? null,
    focusedSegmentTitle: status?.focusedSegmentTitle ?? null,
    existingSegments,
  };
  if (route.routeType === 'clarify_setup') return buildPresentSetupClarifyPrompt(p1Ctx);
  if (route.routeType === 'feedback_chat') return buildPresentPhase1ChatPrompt(p1Ctx);
  if (route.routeType === 'feedback_edit') return buildPresentPhase1EditPrompt(p1Ctx);
  if (route.routeType === 'input_existing') return buildPresentPhase1ExistingPrompt(p1Ctx);
  return buildPresentPhase1EmptyPrompt(p1Ctx);
}
