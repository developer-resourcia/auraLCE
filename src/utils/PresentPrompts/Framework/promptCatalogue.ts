export type PresentPromptId =
  | 'PhasesMode/Input/Clarify/Setup_Prompt'
  | 'PhasesMode/Input/Empty/Phase1_Prompt'
  | 'PhasesMode/Input/Existing/Phase1_Prompt'
  | 'PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt'
  | 'PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt'
  | 'PhasesMode/Input/Empty/Phase2_Prompt'
  | 'PhasesMode/Input/Existing/Phase2_Prompt'
  | 'PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt'
  | 'PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt'
  | 'SurgicalMode/NoteSlide_Surgical_Prompt'
  | 'SurgicalMode/ImageAnnotation_Surgical_Prompt'
  | 'SurgicalMode/Video_Surgical_Prompt'
  | 'SurgicalMode/Embed_Surgical_Prompt'
  | 'SurgicalMode/PracticeQuestion_Surgical_Prompt';

export interface PresentPromptCatalogueEntry {
  id: PresentPromptId;
  phase: 1 | 2 | 'surgical';
  mode:
    | 'clarify_setup'
    | 'input_empty'
    | 'input_existing'
    | 'feedback_edit'
    | 'feedback_chat'
    | 'surgical';
  emitsPhase1SegmentsTag: boolean;
  emitsConfirmGenerationAction: boolean;
  summary: string;
}

export const PRESENT_PROMPT_CATALOGUE: ReadonlyArray<PresentPromptCatalogueEntry> = [
  {
    id: 'PhasesMode/Input/Clarify/Setup_Prompt',
    phase: 1,
    mode: 'clarify_setup',
    emitsPhase1SegmentsTag: false,
    emitsConfirmGenerationAction: false,
    summary: 'Requests checkpoint question count per segment, slide/question language, and optional presentation samples before Phase 1.',
  },
  {
    id: 'PhasesMode/Input/Empty/Phase1_Prompt',
    phase: 1,
    mode: 'input_empty',
    emitsPhase1SegmentsTag: true,
    emitsConfirmGenerationAction: false,
    summary: 'Builds per-segment Presentation Storyboards (2–5 slide beats, visual/annotation plan, and checkpoint blueprint) from Aura_Segments.source.',
  },
  {
    id: 'PhasesMode/Input/Existing/Phase1_Prompt',
    phase: 1,
    mode: 'input_existing',
    emitsPhase1SegmentsTag: true,
    emitsConfirmGenerationAction: false,
    summary: 'Audits existing Aura_Segments.presentation slides/media/checkpoints against Aura_Segments.source and surfaces per-segment Storyboards.',
  },
  {
    id: 'PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt',
    phase: 1,
    mode: 'feedback_edit',
    emitsPhase1SegmentsTag: true,
    emitsConfirmGenerationAction: false,
    summary: 'Updates Phase 1 Segment Presentation Storyboards, slide sequences, visual pins, or checkpoint plans in place.',
  },
  {
    id: 'PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt',
    phase: 1,
    mode: 'feedback_chat',
    emitsPhase1SegmentsTag: false,
    emitsConfirmGenerationAction: false,
    summary: 'Read-only consultation on active Phase 1 Segment Presentation Storyboards.',
  },
  {
    id: 'PhasesMode/Input/Empty/Phase2_Prompt',
    phase: 2,
    mode: 'input_empty',
    emitsPhase1SegmentsTag: false,
    emitsConfirmGenerationAction: true,
    summary: 'Prepares Phase 2 generation of Aura_Segments.presentation (notes, images+annotations, videos, embeds, practiceQuestions) for an approved Segment.',
  },
  {
    id: 'PhasesMode/Input/Existing/Phase2_Prompt',
    phase: 2,
    mode: 'input_existing',
    emitsPhase1SegmentsTag: false,
    emitsConfirmGenerationAction: true,
    summary: 'Updates an approved Segment’s existing presentation while preserving permanent item IDs.',
  },
  {
    id: 'PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt',
    phase: 2,
    mode: 'feedback_edit',
    emitsPhase1SegmentsTag: false,
    emitsConfirmGenerationAction: true,
    summary: 'Refines the Phase 2 presentation generation blueprint for the focused Segment.',
  },
  {
    id: 'PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt',
    phase: 2,
    mode: 'feedback_chat',
    emitsPhase1SegmentsTag: false,
    emitsConfirmGenerationAction: false,
    summary: 'Read-only consultation during Phase 2 presentation review.',
  },
  {
    id: 'SurgicalMode/NoteSlide_Surgical_Prompt',
    phase: 'surgical',
    mode: 'surgical',
    emitsPhase1SegmentsTag: false,
    emitsConfirmGenerationAction: true,
    summary: 'Surgically edits specific note slide(s) in Aura_Segments.presentation.notes.',
  },
  {
    id: 'SurgicalMode/ImageAnnotation_Surgical_Prompt',
    phase: 'surgical',
    mode: 'surgical',
    emitsPhase1SegmentsTag: false,
    emitsConfirmGenerationAction: true,
    summary: 'Surgically edits image slides or Col X × Row Y annotations in Aura_Segments.presentation.images.',
  },
  {
    id: 'SurgicalMode/Video_Surgical_Prompt',
    phase: 'surgical',
    mode: 'surgical',
    emitsPhase1SegmentsTag: false,
    emitsConfirmGenerationAction: true,
    summary: 'Surgically edits video items in Aura_Segments.presentation.videos.',
  },
  {
    id: 'SurgicalMode/Embed_Surgical_Prompt',
    phase: 'surgical',
    mode: 'surgical',
    emitsPhase1SegmentsTag: false,
    emitsConfirmGenerationAction: true,
    summary: 'Surgically edits interactive embed items in Aura_Segments.presentation.embeds.',
  },
  {
    id: 'SurgicalMode/PracticeQuestion_Surgical_Prompt',
    phase: 'surgical',
    mode: 'surgical',
    emitsPhase1SegmentsTag: false,
    emitsConfirmGenerationAction: true,
    summary: 'Surgically edits in-segment practiceQuestions items while locking notes and media.',
  },
];
