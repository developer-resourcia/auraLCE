import type { EngineTargetSnapshot } from '../../engineContextSnapshot';
import type { AssessmentPromptId } from './promptCatalogue';
import {
  extractAssessmentQuestionCountFromText,
  type AssessmentStage,
  type AssessmentSurgicalTargetKind,
  type EngineAssessmentPhase1DomainReport,
  type RequestedAssessmentQuestionCount,
} from './shared';
import { buildAssessmentQuestionCountClarifyPrompt } from '../PhasesMode/Input/Clarify/QuestionCount_Prompt';
import { buildAssessmentPhase1EmptyPrompt } from '../PhasesMode/Input/Empty/Phase1_Prompt';
import { buildAssessmentPhase1ExistingPrompt } from '../PhasesMode/Input/Existing/Phase1_Prompt';
import { buildAssessmentPhase1EditPrompt } from '../PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt';
import { buildAssessmentPhase1ChatPrompt } from '../PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt';
import { buildAssessmentPhase2EmptyPrompt } from '../PhasesMode/Input/Empty/Phase2_Prompt';
import { buildAssessmentPhase2ExistingPrompt } from '../PhasesMode/Input/Existing/Phase2_Prompt';
import { buildAssessmentPhase2EditPrompt } from '../PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt';
import { buildAssessmentPhase2ChatPrompt } from '../PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt';
import { buildQuestionSurgicalPrompt } from '../SurgicalMode/Question_Surgical_Prompt';
import { buildDistractorSurgicalPrompt } from '../SurgicalMode/Distractor_Surgical_Prompt';
import { buildExplanationSurgicalPrompt } from '../SurgicalMode/Explanation_Surgical_Prompt';

const ACKNOWLEDGEMENT_ONLY_RE =
  /^(?:ok(?:ay)?|thanks?(?:\s+you)?|thank\s+you|great|perfect|nice|cool|got\s+it|understood|sounds\s+good|looks\s+good)[\s!.]*$/i;
const INTERROGATIVE_LEAD_RE = /^(?:why|how|what|which|where|when|who|can\s+you\s+explain|explain\s+why|tell\s+me)\b/i;
const SUGGESTION_LEAD_RE = /^(?:why\s+(?:not|don'?t)|how\s+about|what\s+about)\b/i;
const PHASE1_RERUN_RE =
  /\b(?:re-?run\s+phase\s*1|start\s+over|regenerate\s+(?:all\s+)?domains|identify\s+(?:the\s+)?examinable\s+domains)\b/i;
const PHASE1_MUTATION_RE =
  /\b(?:add|remove|delete|rename|retitle|split|merge|combine|change|update|edit|revise|modify|increase|decrease|more\s+questions|fewer\s+questions|\d+\s+questions|bloom|section|sample)\b/i;
const SURGICAL_QUESTION_REF_RE =
  /\b(?:question\s*#?\d+|q\s*#?\d+|q_[a-z0-9_]+)\b/i;

export function detectAssessmentSurgicalTargetKind(
  userPrompt: string,
  hasExistingQuestions: boolean,
): AssessmentSurgicalTargetKind | null {
  if (!hasExistingQuestions) return null;
  const cleaned = String(userPrompt ?? '').trim();
  if (!SURGICAL_QUESTION_REF_RE.test(cleaned)) return null;
  if (INTERROGATIVE_LEAD_RE.test(cleaned) && cleaned.endsWith('?') && !SUGGESTION_LEAD_RE.test(cleaned)) {
    return null;
  }
  if (/\b(?:distractors?|wrong\s+options?|incorrect\s+options?|options?|choices?)\b/i.test(cleaned)) {
    return 'distractor';
  }
  if (/\b(?:explanations?|rationales?|why\s+it\s+is\s+correct)\b/i.test(cleaned)) {
    return 'explanation';
  }
  return 'question';
}

export function resolveAssessmentPhase1Route(
  userPrompt: string,
  state: {
    hasExistingQuestions: boolean;
    hasPhase1Domains: boolean;
    explicitFeedbackMode?: 'edit' | 'chat' | null;
    requestedQuestionCount?: RequestedAssessmentQuestionCount | null;
    needsQuestionCount?: boolean;
  },
): {
  routeType: 'clarify_count' | 'input_empty' | 'input_existing' | 'feedback_edit' | 'feedback_chat';
  promptId: AssessmentPromptId;
} {
  const cleaned = String(userPrompt ?? '').trim();
  if (state.explicitFeedbackMode === 'edit') {
    return { routeType: 'feedback_edit', promptId: 'PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt' };
  }
  if (state.explicitFeedbackMode === 'chat') {
    return { routeType: 'feedback_chat', promptId: 'PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt' };
  }
  if (!state.hasPhase1Domains || PHASE1_RERUN_RE.test(cleaned)) {
    const effectiveCount =
      state.requestedQuestionCount !== undefined
        ? state.requestedQuestionCount
        : extractAssessmentQuestionCountFromText(cleaned);
    if (state.needsQuestionCount || !effectiveCount) {
      return {
        routeType: 'clarify_count',
        promptId: 'PhasesMode/Input/Clarify/QuestionCount_Prompt',
      };
    }
    return state.hasExistingQuestions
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

export function buildAssessmentPromptForTarget(
  stage: AssessmentStage,
  targetSnapshot?: EngineTargetSnapshot,
): string {
  const status = targetSnapshot?.assessmentSourceStatus;
  const userPrompt = status?.userPrompt ?? '';
  const existingDomains = Array.isArray(status?.existingPhase1Domains)
    ? (status.existingPhase1Domains as EngineAssessmentPhase1DomainReport[])
    : [];
  const approvedDomain =
    status?.approvedDomainReport && typeof status.approvedDomainReport === 'object'
      ? (status.approvedDomainReport as EngineAssessmentPhase1DomainReport)
      : null;

  if (status?.surgicalTargetKind) {
    const ctx = { stage, targetSnapshot, userPrompt, targetKind: status.surgicalTargetKind };
    if (status.surgicalTargetKind === 'distractor') return buildDistractorSurgicalPrompt(ctx);
    if (status.surgicalTargetKind === 'explanation') return buildExplanationSurgicalPrompt(ctx);
    return buildQuestionSurgicalPrompt(ctx);
  }

  if (status?.phase1Completed && !status.phase1FeedbackMode) {
    const p2Ctx = {
      stage,
      targetSnapshot,
      userPrompt,
      approvedDomain,
      hasPendingPhase2Proposal: status.hasPendingPhase2Proposal,
    };
    if (status.phase2FeedbackMode === 'chat') return buildAssessmentPhase2ChatPrompt(p2Ctx);
    if (status.phase2FeedbackMode === 'edit') return buildAssessmentPhase2EditPrompt(p2Ctx);
    return status.hasExistingQuestions
      ? buildAssessmentPhase2ExistingPrompt(p2Ctx)
      : buildAssessmentPhase2EmptyPrompt(p2Ctx);
  }

  const route = resolveAssessmentPhase1Route(userPrompt, {
    hasExistingQuestions: Boolean(status?.hasExistingQuestions),
    hasPhase1Domains: Boolean(status?.hasPhase1Domains || existingDomains.length > 0),
    explicitFeedbackMode: status?.phase1FeedbackMode ?? null,
    requestedQuestionCount:
      status?.requestedQuestionCount !== undefined
        ? status.requestedQuestionCount
        : extractAssessmentQuestionCountFromText(userPrompt),
    needsQuestionCount: Boolean(status?.needsQuestionCount),
  });
  const p1Ctx = {
    stage,
    targetSnapshot,
    userPrompt,
    questionLanguage: status?.questionLanguage,
    questionSamples: status?.questionSamples,
    requestedQuestionCount:
      status?.requestedQuestionCount ?? extractAssessmentQuestionCountFromText(userPrompt),
    focusedDomainId: status?.focusedDomainId ?? null,
    focusedDomainTitle: status?.focusedDomainTitle ?? null,
    existingDomains,
  };
  if (route.routeType === 'clarify_count') return buildAssessmentQuestionCountClarifyPrompt(p1Ctx);
  if (route.routeType === 'feedback_chat') return buildAssessmentPhase1ChatPrompt(p1Ctx);
  if (route.routeType === 'feedback_edit') return buildAssessmentPhase1EditPrompt(p1Ctx);
  if (route.routeType === 'input_existing') return buildAssessmentPhase1ExistingPrompt(p1Ctx);
  return buildAssessmentPhase1EmptyPrompt(p1Ctx);
}
