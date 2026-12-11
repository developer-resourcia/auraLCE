import type {
  EngineLessonUploadedVideo,
  EnginePresentUploadedEmbed,
  EnginePresentUploadedImage,
  EnginePresentUploadedVideo,
} from './presentImageGridComposite';

export type EngineStageKey =
  | 'outline'
  | 'resources'
  | 'practice'
  | 'quiz'
  | 'present'
  | 'lesson';

export interface EngineOutlineSourceStatus {
  hasExistingOutline: boolean;
  hasUploadedSyllabus: boolean;
  uploadedSyllabusNames: string[];
  markedDocCount: number;
  markedDocNames: string[];
  sourceDocCount: number;
  sourceDocNames: string[];
  sourceDocApproved: boolean;
  phase1Completed: boolean;
  phase2Completed?: boolean;
  phase2ACompleted?: boolean;
  phase2BCompleted?: boolean;
  phase3Completed?: boolean;
  phase4Completed?: boolean;
  phase5Completed?: boolean;
  focusedDomainTitle?: string;
  focusedDomainSummary?: string;
  phase4TargetTopicPrompt?: string;
  phase5TargetTopicPrompt?: string;
  phase1FeedbackMode?: 'edit' | 'chat' | null;
  activePhase1DomainId?: string | null;
  activePhase1DomainTitle?: string | null;
  existingPhase1Domains?: unknown[];
  phase2OptionMode?: 'suggested' | 'direct' | 'subdomains_sections' | 'custom' | 'other' | null;
  phase2FeedbackMode?: 'edit' | 'chat' | null;
  activePhase2UnitId?: string | null;
  activePhase2UnitTitle?: string | null;
  existingPhase2Units?: unknown[];
  phase3OptionMode?: 'suggested' | 'sections' | 'custom' | 'other' | null;
  phase3FeedbackMode?: 'edit' | 'chat' | null;
  activePhase3UnitId?: string | null;
  activePhase3UnitTitle?: string | null;
  existingPhase3Report?: unknown;
  phase4FeedbackMode?: 'edit' | 'chat' | null;
  activePhase4UnitId?: string | null;
  activePhase4UnitTitle?: string | null;
  existingPhase4Report?: unknown;
  phase5OptionMode?: 'planned' | 'objectives' | 'sections' | 'headers' | 'custom' | 'other' | null;
  phase5FeedbackMode?: 'edit' | 'chat' | null;
  activePhase5UnitId?: string | null;
  activePhase5UnitTitle?: string | null;
  existingPhase5Report?: unknown;
  phase6FeedbackMode?: 'edit' | 'chat' | null;
  activePhase6UnitId?: string | null;
  activePhase6UnitTitle?: string | null;
  hasPendingPhase6Proposal?: boolean;
  surgicalTargetLevel?: 'Unit' | 'Chapter' | 'Topic' | 'Segment' | null;
  userPrompt?: string;
}

export interface EngineAssessmentChapterTopicContent {
  id?: string;
  title: string;
  headers?: Array<{
    id?: string;
    title: string;
    content: string;
    comment?: string;
  }>;
  segments?: Array<{
    id?: string;
    title: string;
    content: string;
    comment?: string;
  }>;
}

export interface EngineAssessmentSourceStatus {
  stage: 'Practice' | 'Quiz';
  hasExistingQuestions: boolean;
  existingQuestionCount: number;
  questionLanguage?: string;
  questionSamples?: Array<{
    name: string;
    excerpt: string;
  }>;
  requestedQuestionCount?: {
    count: number;
    scope: 'total';
  } | null;
  needsQuestionCount?: boolean;
  chapterDescription?: string;
  chapterObjectives?: string[];
  chapterPrerequisites?: string[];
  chapterTopicContents?: EngineAssessmentChapterTopicContent[];
  hasPhase1Domains: boolean;
  phase1Completed: boolean;
  focusedDomainId?: string | null;
  focusedDomainTitle?: string | null;
  existingPhase1Domains?: unknown[];
  approvedDomainReport?: unknown;
  phase1FeedbackMode?: 'edit' | 'chat' | null;
  phase2FeedbackMode?: 'edit' | 'chat' | null;
  hasPendingPhase2Proposal?: boolean;
  surgicalTargetKind?: 'question' | 'distractor' | 'explanation' | null;
  userPrompt?: string;
}

export interface EnginePresentSegmentSourceItem {
  id: string;
  index: number;
  title: string;
  sourceContent: string;
  sourceComment: string;
  sourceContentImages: string[];
  sourceQuestionImages: string[];
  hasExistingPresentation: boolean;
  existingNotesCount: number;
  existingImagesCount: number;
  existingVideosCount: number;
  existingEmbedsCount: number;
  existingQuestionsCount: number;
}

export interface EnginePresentSourceStatus {
  partId: string;
  partTitle: string;
  partDescription?: string;
  chapterDescription?: string;
  chapterObjectives?: string[];
  selectedSegmentId?: string | null;
  selectedSegmentTitle?: string | null;
  segments: EnginePresentSegmentSourceItem[];
  hasExistingPresentation: boolean;
  checkpointQuestionCount?: number | null;
  needsSetupConfirmation?: boolean;
  contentLanguage?: string;
  presentationSamples?: Array<{
    name: string;
    excerpt: string;
  }>;
  uploadedImages?: EnginePresentUploadedImage[];
  uploadedVideos?: EnginePresentUploadedVideo[];
  uploadedEmbeds?: EnginePresentUploadedEmbed[];
  hasPhase1Storyboards: boolean;
  phase1Completed: boolean;
  focusedSegmentId?: string | null;
  focusedSegmentTitle?: string | null;
  existingPhase1Storyboards?: unknown[];
  approvedStoryboardReport?: unknown;
  phase1FeedbackMode?: 'edit' | 'chat' | null;
  phase2FeedbackMode?: 'edit' | 'chat' | null;
  hasPendingPhase2Proposal?: boolean;
  surgicalTargetKind?:
    | 'note'
    | 'image_annotation'
    | 'video'
    | 'embed'
    | 'practice_question'
    | null;
  userPrompt?: string;
}

export interface EngineLessonSourceStatus {
  partId: string;
  partTitle: string;
  partDescription?: string;
  chapterDescription?: string;
  chapterObjectives?: string[];
  topicHeaders?: Array<{
    id?: string;
    title: string;
    content: string;
    comment: string;
  }>;
  segments: EnginePresentSegmentSourceItem[];
  hasExistingLesson: boolean;
  existingVideosCount?: number;
  existingReadsCount?: number;
  existingEmbedsCount?: number;
  existingPracticeQuestionsCount?: number;
  /** Pre-Phase-1 uploaded/linked videos with their audio transcripts. */
  uploadedVideos?: EngineLessonUploadedVideo[];
  /** Phase 2 uploaded Read Slide images (with Col × Row maps). */
  uploadedImages?: EnginePresentUploadedImage[];
  /** Phase 2 uploaded self-contained `.html` interactive simulator embeds. */
  uploadedEmbeds?: EnginePresentUploadedEmbed[];
  readQuestionsPerImage?: number;
  practiceQuestionCount?: number;
  needsSetupConfirmation?: boolean;
  contentLanguage?: string;
  hasPhase1Report: boolean;
  phase1Completed: boolean;
  existingPhase1Report?: unknown;
  approvedPhase1Report?: unknown;
  phase1FeedbackMode?: 'edit' | 'chat' | null;
  phase2FeedbackMode?: 'edit' | 'chat' | null;
  hasPendingPhase2Proposal?: boolean;
  surgicalTargetKind?:
    | 'video'
    | 'read_slide'
    | 'embed'
    | 'practice_question'
    | null;
  userPrompt?: string;
}

export type EngineResourceCartridge =
  | 'tree-stepwise'
  | 'image-stepwise'
  | 'concept-mapping'
  | 'legacy';

export interface EngineResourceChapterTopicSource {
  topicNumber: number;
  title: string;
  headings?: Array<{ title: string; content?: string; comment?: string }>;
  segments?: Array<{ title: string; content?: string; comment?: string }>;
}

export interface EngineResourceSourceStatus {
  chapterId?: string;
  chapterTitle: string;
  chapterDescription?: string;
  chapterObjectives?: string[];
  resourceRowId?: string | null;
  resourceTitle?: string | null;
  existingCartridge?: EngineResourceCartridge | null;
  selectedCartridge?: EngineResourceCartridge | null;
  contentLanguage?: string;
  hasExistingResource?: boolean;
  existingResourceSummary?: string;
  chapterTopicsSource?: EngineResourceChapterTopicSource[];
  chapterTopicTitles?: string[];
  hasPhase1Report?: boolean;
  phase1Completed?: boolean;
  existingPhase1Report?: unknown;
  phase1FeedbackMode?: 'edit' | 'chat' | null;
  hasPhase2Report?: boolean;
  phase2Completed?: boolean;
  existingPhase2Report?: unknown;
  phase2FeedbackMode?: 'edit' | 'chat' | null;
  hasPhase3Report?: boolean;
  phase3Completed?: boolean;
  existingPhase3Report?: any;
  phase3FeedbackMode?: 'edit' | 'chat' | null;
  imageStepwiseTopics?: import('./resourceStepImageComposite').EngineResourceImageStepwiseTopicInput[];
  surgicalTargetKind?:
    | 'overview'
    | 'objectives'
    | 'introduction'
    | 'key_words'
    | 'step_by_step_understanding'
    | 'exercise'
    | 'assignment'
    | null;
  userPrompt?: string;
}

export interface EngineTargetSnapshot {
  stage?: string;
  targetReady?: boolean;
  missingTargetHint?: string;
  targetId?: string | null;
  subjectId?: string | null;
  subjectName?: string;
  className?: string;
  unitId?: string | null;
  unitTitle?: string;
  chapterId?: string | null;
  chapterNumber?: number | null;
  chapterTitle?: string;
  segmentId?: string | null;
  segmentTitle?: string;
  hasActiveProposal?: boolean;
  chapterTopics?: unknown[];
  outlineSourceStatus?: EngineOutlineSourceStatus;
  assessmentSourceStatus?: EngineAssessmentSourceStatus;
  presentSourceStatus?: EnginePresentSourceStatus;
  lessonSourceStatus?: EngineLessonSourceStatus;
  resourceSourceStatus?: EngineResourceSourceStatus;
  [key: string]: unknown;
}
