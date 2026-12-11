import type { EngineTargetSnapshot } from '../../engineContextSnapshot';
import {
  resolveResourcePhase1Route,
  resolveResourcePhase2Route,
  resolveResourcePhase3Route,
} from './shared';
import { buildResourcePhase1EmptyPrompt } from '../PhasesMode/Input/Empty/Phase1_Prompt';
import { buildResourcePhase1ExistingPrompt } from '../PhasesMode/Input/Existing/Phase1_Prompt';
import { buildResourcePhase1EditPrompt } from '../PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt';
import { buildResourcePhase1ChatPrompt } from '../PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt';
import { buildResourcePhase2EmptyPrompt } from '../PhasesMode/Input/Empty/Phase2_Prompt';
import { buildResourcePhase2ExistingPrompt } from '../PhasesMode/Input/Existing/Phase2_Prompt';
import { buildResourcePhase2EditPrompt } from '../PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt';
import { buildResourcePhase2ChatPrompt } from '../PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt';
import { buildResourcePhase3EmptyPrompt } from '../PhasesMode/Input/Empty/Phase3_Prompt';
import { buildResourcePhase3ExistingPrompt } from '../PhasesMode/Input/Existing/Phase3_Prompt';
import { buildResourcePhase3EditPrompt } from '../PhasesMode/Feedback/PhaseEdits/Phase3_Edit_Prompt';
import { buildResourcePhase3ChatPrompt } from '../PhasesMode/Feedback/PhaseChats/Phase3_Chat_Prompt';

export function buildResourcePhase1HandlerPrompt(targetSnapshot?: EngineTargetSnapshot): string {
  const status = targetSnapshot?.resourceSourceStatus;
  if (
    status?.phase1Completed &&
    status?.phase2Completed &&
    !status.phase1FeedbackMode &&
    !status.phase2FeedbackMode &&
    !status.phase3Completed
  ) {
    const p3Route = resolveResourcePhase3Route(status.userPrompt || '', {
      hasExistingResource: status.hasExistingResource,
      hasPhase3Report: status.hasPhase3Report,
      explicitFeedbackMode: status.phase3FeedbackMode ?? null,
    });
    switch (p3Route.routeType) {
      case 'feedback_edit':
        return buildResourcePhase3EditPrompt(targetSnapshot);
      case 'feedback_chat':
        return buildResourcePhase3ChatPrompt(targetSnapshot);
      case 'input_existing':
        return buildResourcePhase3ExistingPrompt(targetSnapshot);
      case 'input_empty':
      default:
        return buildResourcePhase3EmptyPrompt(targetSnapshot);
    }
  }
  if (status?.phase1Completed && !status.phase1FeedbackMode) {
    const p2Route = resolveResourcePhase2Route(status.userPrompt || '', {
      hasExistingResource: status.hasExistingResource,
      hasPhase2Report: status.hasPhase2Report,
      explicitFeedbackMode: status.phase2FeedbackMode ?? null,
    });
    switch (p2Route.routeType) {
      case 'feedback_edit':
        return buildResourcePhase2EditPrompt(targetSnapshot);
      case 'feedback_chat':
        return buildResourcePhase2ChatPrompt(targetSnapshot);
      case 'input_existing':
        return buildResourcePhase2ExistingPrompt(targetSnapshot);
      case 'input_empty':
      default:
        return buildResourcePhase2EmptyPrompt(targetSnapshot);
    }
  }
  const route = resolveResourcePhase1Route(status?.userPrompt || '', {
    hasExistingResource: status?.hasExistingResource,
    hasPhase1Report: status?.hasPhase1Report,
    explicitFeedbackMode: status?.phase1FeedbackMode ?? null,
  });
  switch (route.routeType) {
    case 'feedback_edit':
      return buildResourcePhase1EditPrompt(targetSnapshot);
    case 'feedback_chat':
      return buildResourcePhase1ChatPrompt(targetSnapshot);
    case 'input_existing':
      return buildResourcePhase1ExistingPrompt(targetSnapshot);
    case 'input_empty':
    default:
      return buildResourcePhase1EmptyPrompt(targetSnapshot);
  }
}
