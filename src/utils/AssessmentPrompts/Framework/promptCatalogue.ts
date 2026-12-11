export type AssessmentPromptId =
  | 'PhasesMode/Input/Clarify/QuestionCount_Prompt'
  | 'PhasesMode/Input/Empty/Phase1_Prompt'
  | 'PhasesMode/Input/Existing/Phase1_Prompt'
  | 'PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt'
  | 'PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt'
  | 'PhasesMode/Input/Empty/Phase2_Prompt'
  | 'PhasesMode/Input/Existing/Phase2_Prompt'
  | 'PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt'
  | 'PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt'
  | 'SurgicalMode/Question_Surgical_Prompt'
  | 'SurgicalMode/Distractor_Surgical_Prompt'
  | 'SurgicalMode/Explanation_Surgical_Prompt';

export interface AssessmentPromptCatalogueEntry {
  id: AssessmentPromptId;
  phase: 1 | 2 | 'surgical';
  mode:
    | 'clarify_count'
    | 'input_empty'
    | 'input_existing'
    | 'feedback_edit'
    | 'feedback_chat'
    | 'surgical';
  emitsPhase1DomainsTag: boolean;
  emitsConfirmGenerationAction: boolean;
  summary: string;
}

export const ASSESSMENT_PROMPT_CATALOGUE: ReadonlyArray<AssessmentPromptCatalogueEntry> = [
  {
    id: 'PhasesMode/Input/Clarify/QuestionCount_Prompt',
    phase: 1,
    mode: 'clarify_count',
    emitsPhase1DomainsTag: false,
    emitsConfirmGenerationAction: false,
    summary: 'Asks the teacher for the required number of questions before starting Phase 1 when none was specified.',
  },
  {
    id: 'PhasesMode/Input/Empty/Phase1_Prompt',
    phase: 1,
    mode: 'input_empty',
    emitsPhase1DomainsTag: true,
    emitsConfirmGenerationAction: false,
    summary: 'Identifies 2–5 Examinable Domains from Chapter Topic content & comments with sections and per-Bloom assessment breakdowns.',
  },
  {
    id: 'PhasesMode/Input/Existing/Phase1_Prompt',
    phase: 1,
    mode: 'input_existing',
    emitsPhase1DomainsTag: true,
    emitsConfirmGenerationAction: false,
    summary: 'Audits existing Chapter questions against Chapter Topic content & comments and surfaces Examinable Domains + coverage gaps.',
  },
  {
    id: 'PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt',
    phase: 1,
    mode: 'feedback_edit',
    emitsPhase1DomainsTag: true,
    emitsConfirmGenerationAction: false,
    summary: 'Updates Phase 1 Examinable Domains, sections, question quotas, or Bloom breakdowns in place.',
  },
  {
    id: 'PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt',
    phase: 1,
    mode: 'feedback_chat',
    emitsPhase1DomainsTag: false,
    emitsConfirmGenerationAction: false,
    summary: 'Read-only consultation on the active Phase 1 Examinable Domains report.',
  },
  {
    id: 'PhasesMode/Input/Empty/Phase2_Prompt',
    phase: 2,
    mode: 'input_empty',
    emitsPhase1DomainsTag: false,
    emitsConfirmGenerationAction: true,
    summary: 'Prepares Phase 2 question generation for an approved Examinable Domain using Chapter Topic content & comments.',
  },
  {
    id: 'PhasesMode/Input/Existing/Phase2_Prompt',
    phase: 2,
    mode: 'input_existing',
    emitsPhase1DomainsTag: false,
    emitsConfirmGenerationAction: true,
    summary: 'Prepares non-destructive Phase 2 question generation merging an approved Domain into an existing Chapter question bank.',
  },
  {
    id: 'PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt',
    phase: 2,
    mode: 'feedback_edit',
    emitsPhase1DomainsTag: false,
    emitsConfirmGenerationAction: true,
    summary: 'Refines the Phase 2 question generation blueprint for the focused Examinable Domain.',
  },
  {
    id: 'PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt',
    phase: 2,
    mode: 'feedback_chat',
    emitsPhase1DomainsTag: false,
    emitsConfirmGenerationAction: false,
    summary: 'Read-only consultation during Phase 2 question review.',
  },
  {
    id: 'SurgicalMode/Question_Surgical_Prompt',
    phase: 'surgical',
    mode: 'surgical',
    emitsPhase1DomainsTag: false,
    emitsConfirmGenerationAction: true,
    summary: 'Surgically edits a specific existing question stem, Bloom type, or full item in place.',
  },
  {
    id: 'SurgicalMode/Distractor_Surgical_Prompt',
    phase: 'surgical',
    mode: 'surgical',
    emitsPhase1DomainsTag: false,
    emitsConfirmGenerationAction: true,
    summary: 'Surgically upgrades distractors or options on targeted existing question(s).',
  },
  {
    id: 'SurgicalMode/Explanation_Surgical_Prompt',
    phase: 'surgical',
    mode: 'surgical',
    emitsPhase1DomainsTag: false,
    emitsConfirmGenerationAction: true,
    summary: 'Surgically refines explanations on targeted existing question(s).',
  },
];

export function getAssessmentPromptCatalogueEntry(
  id: AssessmentPromptId,
): AssessmentPromptCatalogueEntry | undefined {
  return ASSESSMENT_PROMPT_CATALOGUE.find(entry => entry.id === id);
}
