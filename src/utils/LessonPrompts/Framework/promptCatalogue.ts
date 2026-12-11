export type LessonPromptId =
  | 'PhasesMode/Input/Clarify/Setup_Prompt'
  | 'PhasesMode/Input/Empty/Phase1_Prompt'
  | 'PhasesMode/Input/Existing/Phase1_Prompt'
  | 'PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt'
  | 'PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt'
  | 'PhasesMode/Input/Empty/Phase2_Prompt'
  | 'PhasesMode/Input/Existing/Phase2_Prompt'
  | 'PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt'
  | 'PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt'
  | 'SurgicalMode/Video_Surgical_Prompt'
  | 'SurgicalMode/ReadSlide_Surgical_Prompt'
  | 'SurgicalMode/Embed_Surgical_Prompt'
  | 'SurgicalMode/PracticeQuestion_Surgical_Prompt';

export const LESSON_PROMPT_CATALOGUE: ReadonlyArray<{
  id: LessonPromptId;
  phase: 1 | 2 | 'surgical';
  summary: string;
}> = [
  {
    id: 'PhasesMode/Input/Clarify/Setup_Prompt',
    phase: 1,
    summary: 'Requests Pre-Phase-1 Lesson video upload(s) with audio transcription and language setup.',
  },
  {
    id: 'PhasesMode/Input/Empty/Phase1_Prompt',
    phase: 1,
    summary: 'Analyzes each video transcript + topic content/comment into per-video question plans, composite image/embed prompts, and overall practice blueprint.',
  },
  {
    id: 'PhasesMode/Input/Existing/Phase1_Prompt',
    phase: 1,
    summary: 'Audits an existing Lesson alongside video transcripts and topic content to build a Phase 1 Lesson Blueprint.',
  },
  {
    id: 'PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt',
    phase: 1,
    summary: 'Updates the Phase 1 Lesson Blueprint in place from teacher feedback.',
  },
  {
    id: 'PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt',
    phase: 1,
    summary: 'Answers read-only questions about the Phase 1 Lesson Blueprint.',
  },
  {
    id: 'PhasesMode/Input/Empty/Phase2_Prompt',
    phase: 2,
    summary: 'Prepares Phase 2 generation of Aura_Lessons.contents (videos, read, embed, practiceQuestions).',
  },
  {
    id: 'PhasesMode/Input/Existing/Phase2_Prompt',
    phase: 2,
    summary: 'Prepares Phase 2 update of existing Aura_Lessons.contents preserving item IDs.',
  },
  {
    id: 'PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt',
    phase: 2,
    summary: 'Refines a pending Phase 2 Lesson generation proposal.',
  },
  {
    id: 'PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt',
    phase: 2,
    summary: 'Answers read-only questions about Phase 2 Lesson artifacts.',
  },
  {
    id: 'SurgicalMode/Video_Surgical_Prompt',
    phase: 'surgical',
    summary: 'Surgically edits video metadata or transcript-isolated video checkpoint questions.',
  },
  {
    id: 'SurgicalMode/ReadSlide_Surgical_Prompt',
    phase: 'surgical',
    summary: 'Surgically edits Read Slide annotations or Read Slide comprehension questions.',
  },
  {
    id: 'SurgicalMode/Embed_Surgical_Prompt',
    phase: 'surgical',
    summary: 'Surgically edits interactive embed items in Aura_Lessons.contents.embed.',
  },
  {
    id: 'SurgicalMode/PracticeQuestion_Surgical_Prompt',
    phase: 'surgical',
    summary: 'Surgically edits end-of-lesson practiceQuestions in Aura_Lessons.contents.',
  },
];
