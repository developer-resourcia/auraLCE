import type { EngineTargetSnapshot } from '../../engineContextSnapshot';
import type { LessonPromptId } from './promptCatalogue';
import type { EngineLessonPhase1Report, LessonSurgicalTargetKind } from './shared';
import { buildLessonSetupClarifyPrompt } from '../PhasesMode/Input/Clarify/Setup_Prompt';
import { buildLessonPhase1EmptyPrompt } from '../PhasesMode/Input/Empty/Phase1_Prompt';
import { buildLessonPhase1ExistingPrompt } from '../PhasesMode/Input/Existing/Phase1_Prompt';
import { buildLessonPhase1EditPrompt } from '../PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt';
import { buildLessonPhase1ChatPrompt } from '../PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt';
import { buildLessonPhase2EmptyPrompt } from '../PhasesMode/Input/Empty/Phase2_Prompt';
import { buildLessonPhase2ExistingPrompt } from '../PhasesMode/Input/Existing/Phase2_Prompt';
import { buildLessonPhase2EditPrompt } from '../PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt';
import { buildLessonPhase2ChatPrompt } from '../PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt';
import { buildLessonVideoSurgicalPrompt } from '../SurgicalMode/Video_Surgical_Prompt';
import { buildLessonReadSlideSurgicalPrompt } from '../SurgicalMode/ReadSlide_Surgical_Prompt';
import { buildLessonEmbedSurgicalPrompt } from '../SurgicalMode/Embed_Surgical_Prompt';
import { buildLessonPracticeQuestionSurgicalPrompt } from '../SurgicalMode/PracticeQuestion_Surgical_Prompt';

const ACKNOWLEDGEMENT_ONLY_RE =
  /^(?:ok(?:ay)?|thanks?(?:\s+you)?|thank\s+you|great|perfect|nice|cool|got\s+it|understood|sounds\s+good|looks\s+good)[\s!.]*$/i;
const INTERROGATIVE_LEAD_RE =
  /^(?:why|how|what|which|where|when|who|can\s+you\s+explain|explain\s+why|tell\s+me)\b/i;
const SUGGESTION_LEAD_RE = /^(?:why\s+(?:not|don'?t)|how\s+about|what\s+about)\b/i;
const PHASE1_RERUN_RE =
  /\b(?:re-?run\s+phase\s*1|start\s+over|regenerate\s+(?:lesson\s+)?blueprint)\b/i;
const PHASE1_MUTATION_RE =
  /\b(?:add|remove|delete|rename|retitle|split|merge|combine|change|update|edit|revise|modify|video|image|read|embed|simulator|question|checkpoint|practice)\b/i;

export function detectLessonSurgicalTargetKind(
  userPrompt: string,
  hasExistingLesson: boolean,
): LessonSurgicalTargetKind | null {
  if (!hasExistingLesson) return null;
  const cleaned = String(userPrompt ?? '').trim();
  if (!cleaned) return null;
  if (INTERROGATIVE_LEAD_RE.test(cleaned) && cleaned.endsWith('?') && !SUGGESTION_LEAD_RE.test(cleaned)) {
    return null;
  }
  if (/\b(?:annotation|pin|callout|col\s*\d+|grid\s*layout|read\s*(?:slide|image)?\s*#?\d+|image\s*#?\d+)\b/i.test(cleaned)) {
    return 'read_slide';
  }
  if (/\b(?:video\s*#?\d+|update\s+video|video\s+question)\b/i.test(cleaned)) {
    return 'video';
  }
  if (/\b(?:embed\s*#?\d+|iframe|simulation\s+embed|simulator\s*#?\d+)\b/i.test(cleaned)) {
    return 'embed';
  }
  if (/\b(?:practice\s+question|question\s*#?\d+|q\s*#?\d+|distractors?|explanation\s+(?:on|for)\s+q)/i.test(cleaned)) {
    return 'practice_question';
  }
  return null;
}

export function resolveLessonPhase1Route(
  userPrompt: string,
  state: {
    hasExistingLesson: boolean;
    hasPhase1Report: boolean;
    hasTranscribedVideos: boolean;
    explicitFeedbackMode?: 'edit' | 'chat' | null;
    needsSetupConfirmation?: boolean;
  },
): {
  routeType: 'clarify_setup' | 'input_empty' | 'input_existing' | 'feedback_edit' | 'feedback_chat';
  promptId: LessonPromptId;
} {
  const cleaned = String(userPrompt ?? '').trim();
  if (state.explicitFeedbackMode === 'edit') {
    return { routeType: 'feedback_edit', promptId: 'PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt' };
  }
  if (state.explicitFeedbackMode === 'chat') {
    return { routeType: 'feedback_chat', promptId: 'PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt' };
  }
  if (!state.hasPhase1Report || PHASE1_RERUN_RE.test(cleaned)) {
    if (state.needsSetupConfirmation || !state.hasTranscribedVideos) {
      return {
        routeType: 'clarify_setup',
        promptId: 'PhasesMode/Input/Clarify/Setup_Prompt',
      };
    }
    return state.hasExistingLesson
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

export function buildLessonPromptForTarget(targetSnapshot?: EngineTargetSnapshot): string {
  const status = targetSnapshot?.lessonSourceStatus;
  const userPrompt = status?.userPrompt ?? '';
  const existingReport =
    status?.existingPhase1Report && typeof status.existingPhase1Report === 'object'
      ? (status.existingPhase1Report as EngineLessonPhase1Report)
      : null;
  const approvedReport =
    status?.approvedPhase1Report && typeof status.approvedPhase1Report === 'object'
      ? (status.approvedPhase1Report as EngineLessonPhase1Report)
      : null;
  const hasTranscribedVideos = Boolean(
    status?.uploadedVideos &&
      status.uploadedVideos.length > 0 &&
      status.uploadedVideos.every(v => Boolean(v.transcript?.trim())),
  );

  if (status?.surgicalTargetKind) {
    const ctx = { targetSnapshot, userPrompt, targetKind: status.surgicalTargetKind };
    if (status.surgicalTargetKind === 'read_slide') return buildLessonReadSlideSurgicalPrompt(ctx);
    if (status.surgicalTargetKind === 'embed') return buildLessonEmbedSurgicalPrompt(ctx);
    if (status.surgicalTargetKind === 'practice_question') return buildLessonPracticeQuestionSurgicalPrompt(ctx);
    return buildLessonVideoSurgicalPrompt(ctx);
  }

  if (status?.phase1Completed && !status.phase1FeedbackMode) {
    const p2Ctx = {
      targetSnapshot,
      userPrompt,
      approvedReport,
      hasPendingPhase2Proposal: status.hasPendingPhase2Proposal,
    };
    if (status.phase2FeedbackMode === 'chat') return buildLessonPhase2ChatPrompt(p2Ctx);
    if (status.phase2FeedbackMode === 'edit') return buildLessonPhase2EditPrompt(p2Ctx);
    return status.hasExistingLesson
      ? buildLessonPhase2ExistingPrompt(p2Ctx)
      : buildLessonPhase2EmptyPrompt(p2Ctx);
  }

  const route = resolveLessonPhase1Route(userPrompt, {
    hasExistingLesson: Boolean(status?.hasExistingLesson),
    hasPhase1Report: Boolean(status?.hasPhase1Report || existingReport),
    hasTranscribedVideos,
    explicitFeedbackMode: status?.phase1FeedbackMode ?? null,
    needsSetupConfirmation: Boolean(status?.needsSetupConfirmation),
  });
  const p1Ctx = {
    targetSnapshot,
    userPrompt,
    contentLanguage: status?.contentLanguage,
    existingReport,
  };
  if (route.routeType === 'clarify_setup') return buildLessonSetupClarifyPrompt(p1Ctx);
  if (route.routeType === 'feedback_chat') return buildLessonPhase1ChatPrompt(p1Ctx);
  if (route.routeType === 'feedback_edit') return buildLessonPhase1EditPrompt(p1Ctx);
  if (route.routeType === 'input_existing') return buildLessonPhase1ExistingPrompt(p1Ctx);
  return buildLessonPhase1EmptyPrompt(p1Ctx);
}
