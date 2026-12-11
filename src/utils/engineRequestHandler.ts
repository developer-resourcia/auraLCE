import { DEFAULT_ENGINE_MODEL_ID } from './engineGenerationModels';
import {
  META_SUMMARY_COLLAPSE_RE,
  getOutlinePhase4TopicIncompleteReason,
  hasIncompletePhase4TrailingSentence,
  isOutlinePhase4TopicComplete,
} from './outlineMappingValidation';
export { getOutlinePhase4TopicIncompleteReason, isOutlinePhase4TopicComplete } from './outlineMappingValidation';
import { isUuid, type EngineChatStage, type EngineInlineInputPrompt } from './engineChats';
import type {
  EngineAssessmentSourceStatus,
  EngineLessonSourceStatus,
  EngineOutlineSourceStatus,
  EnginePresentSourceStatus,
  EngineResourceSourceStatus,
} from './engineContextSnapshot';
import {
  buildDeterministicMissingQuestionCountMessage,
  extractAssessmentQuestionCountFromText,
  formatAssessmentPhase1IndentedChatText,
  formatDeterministicAssessmentPhase1Bubble,
  mergeEditedAssessmentPhase1Domains,
  parseAssessmentMessageBubble,
  parseAssessmentPhase1Domains,
  stripAssessmentPhaseTags,
  type EngineAssessmentPhase1DomainReport,
} from './AssessmentPrompts/Framework/shared';
import { formatDeterministicNeedsTargetBubble } from './structuredMessageBubble';
import {
  extractQuestionLanguageFromText,
  normalizeQuestionLanguage,
} from './questionLanguages';
export type { EngineAssessmentPhase1DomainReport } from './AssessmentPrompts/Framework/shared';
import {
  buildDeterministicMissingPresentSetupMessage,
  extractPresentCheckpointCountFromText,
  formatDeterministicPresentPhase1Bubble,
  mergeEditedPresentPhase1Segments,
  parsePresentMessageBubble,
  parsePresentPhase1Segments,
  stripPresentPhaseTags,
  type EnginePresentPhase1SegmentReport,
} from './PresentPrompts/Framework/shared';
export type { EnginePresentPhase1SegmentReport } from './PresentPrompts/Framework/shared';
import {
  buildDeterministicMissingLessonSetupMessage,
  formatDeterministicLessonPhase1Bubble,
  parseLessonMessageBubble,
  parseLessonPhase1Report,
  stripLessonPhaseTags,
  type EngineLessonPhase1Report,
} from './LessonPrompts/Framework/shared';
export type { EngineLessonPhase1Report } from './LessonPrompts/Framework/shared';
import {
  formatDeterministicResourcePhase1Bubble,
  formatDeterministicResourcePhase2Bubble,
  parseResourceMessageBubble,
  parseResourcePhase1Report,
  parseResourcePhase2Report,
  stripResourcePhaseTags,
  type EngineResourcePhase1Report,
  type EngineResourcePhase2Report,
} from './ResourcePrompts/Framework/shared';
import {
  formatDeterministicResourcePhase3Bubble,
  parseResourcePhase3Report,
  type EngineResourcePhase3Report,
} from './ResourcePrompts/Phase3Mode';
export type { EngineResourcePhase3Report };
export type {
  EngineResourcePhase1Report,
  EngineResourcePhase2Report,
} from './ResourcePrompts/Framework/shared';
import type {
  EngineLessonUploadedVideo,
  EnginePresentUploadedEmbed,
  EnginePresentUploadedImage,
  EnginePresentUploadedVideo,
} from './presentImageGridComposite';
import { normalizeEngineOutline } from './engineValidation';
import {
  buildDeterministicPhase2FromDomain,
  buildDeterministicPhase3FromPhase2Unit,
  buildDeterministicPhase4FromPhase3Report,
  buildDeterministicPhase5FromPhase4Report,
  buildDeterministicPhase6Proposal,
  checkPhase1PreconditionGate,
  detectOutlineSurgicalTargetLevel,
  detectPhase2OptionMode,
  detectPhase3OptionMode,
  detectPhase5OptionMode,
  ensureMinimumTwoChapterSections,
  ensureMinimumTwoChapterTopics,
  ensureMinimumTwoSubdomainSections,
  ensureMinimumTwoSubdomainsPerDomain,
  hasModalityFormatSplitAcrossSections,
  stripModalityFormatQualifiers,
  needsObjectiveSegmentTitleRefinement,
  normalizeTitleToGradeAppropriateWords,
  refineObjectiveStatementToSegmentTitle,
  isActivityOrModalityOnlyTitle,
  sanitizeThematicCardSections,
  sanitizeJsonStringWithInnerQuoteRepair,
  formatDeterministicPhase1Bubble,
  formatDeterministicPhase2Bubble,
  formatDeterministicPhase3Bubble,
  formatDeterministicPhase4Bubble,
  formatDeterministicPhase5Bubble,
  formatDeterministicPhase6Bubble,
  formatDeterministicSurgicalBubble,
  formatPhase3IndentedChatText,
  formatPhase4IndentedChatText,
  formatPhase5IndentedChatText,
  mergeEditedPhase2Units,
  mergeEditedPhase3Report,
  mergeEditedPhase4Report,
  mergeEditedPhase5Report,
  AuraMessageBubbleSchema,
  Phase1MessageBubbleSchema,
  Phase2MessageBubbleSchema,
  Phase3MessageBubbleSchema,
  Phase4MessageBubbleSchema,
  Phase5MessageBubbleSchema,
  Phase6MessageBubbleSchema,
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  SurgicalMessageBubbleSchema,
  isEligibleMessageBubbleText,
  normalizeLooseAuraMessageBubbleText,
  parsePhase1MessageBubble,
  parsePhase2MessageBubble,
  parsePhase3MessageBubble,
  parsePhase4MessageBubble,
  parsePhase5MessageBubble,
  parsePhase6MessageBubble,
  parseSurgicalMessageBubble,
  recoverBubblePayloadFromMalformedJson,
  extractStrictSingleSubtitle,
  splitBubbleHeadingAndSubtitle,
  stripAuraMessageBubbleEnvelope,
  stripEmDashesFromBubbleProse,
} from './OutlinePrompts/Framework/shared';
import {
  OUTLINE_PROMPT_CATALOGUE,
  getOutlinePromptCatalogueEntry,
  getPhase1PromptCatalogueEntries,
  getPhase2PromptCatalogueEntries,
  getPhase3PromptCatalogueEntries,
  getPhase4PromptCatalogueEntries,
  getPhase5PromptCatalogueEntries,
  getPhase6PromptCatalogueEntries,
  getSurgicalPromptCatalogueEntries,
} from './OutlinePrompts/Framework/promptCatalogue';
import {
  buildOutlineHandlerPrompt,
  buildOutlinePhase1PromptForTarget,
  buildOutlinePhase2PromptForTarget,
  buildOutlinePhase3PromptForTarget,
  buildOutlinePhase4PromptForTarget,
  buildOutlinePhase5PromptForTarget,
  buildOutlinePhase6PromptForTarget,
  buildOutlineSurgicalPromptForTarget,
  isOutlinePhase1Active,
  isOutlinePhase2Active,
  isOutlinePhase3Active,
  isOutlinePhase4Active,
  isOutlinePhase5Active,
  isOutlinePhase6Active,
  isOutlineSurgicalModeActive,
  parseOutlineHandlerRoute,
  resolveOutlinePhase1Route,
  resolveOutlinePhase2Route,
  resolveOutlinePhase3Route,
  resolveOutlinePhase4Route,
  resolveOutlinePhase5Route,
  resolveOutlinePhase6Route,
  resolveOutlineSurgicalRoute,
  resolveOutlinePromptRoute,
} from './OutlinePrompts/Framework/OutlineHandler_Prompt';
import { buildPhase1EmptyPrompt } from './OutlinePrompts/PhasesMode/Input/Empty/Phase1_Prompt';
import { buildPhase1ExistingPrompt } from './OutlinePrompts/PhasesMode/Input/Existing/Phase1_Prompt';
import {
  buildPhase1EditPrompt,
  mergeEditedPhase1Domains,
} from './OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt';
import { buildPhase1ChatPrompt } from './OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt';
import { buildPhase2EmptyPrompt } from './OutlinePrompts/PhasesMode/Input/Empty/Phase2_Prompt';
import { buildPhase2ExistingPrompt } from './OutlinePrompts/PhasesMode/Input/Existing/Phase2_Prompt';
import { buildPhase2EditPrompt } from './OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt';
import { buildPhase2ChatPrompt } from './OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt';
import { buildPhase3EmptyPrompt } from './OutlinePrompts/PhasesMode/Input/Empty/Phase3_Prompt';
import { buildPhase3ExistingPrompt } from './OutlinePrompts/PhasesMode/Input/Existing/Phase3_Prompt';
import { buildPhase3EditPrompt } from './OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase3_Edit_Prompt';
import { buildPhase3ChatPrompt } from './OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase3_Chat_Prompt';
import { buildPhase4EmptyPrompt } from './OutlinePrompts/PhasesMode/Input/Empty/Phase4_Prompt';
import { buildPhase4ExistingPrompt } from './OutlinePrompts/PhasesMode/Input/Existing/Phase4_Prompt';
import { buildPhase4EditPrompt } from './OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase4_Edit_Prompt';
import { buildPhase4ChatPrompt } from './OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase4_Chat_Prompt';
import { buildPhase5EmptyPrompt } from './OutlinePrompts/PhasesMode/Input/Empty/Phase5_Prompt';
import { buildPhase5ExistingPrompt } from './OutlinePrompts/PhasesMode/Input/Existing/Phase5_Prompt';
import { buildPhase5EditPrompt } from './OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase5_Edit_Prompt';
import { buildPhase5ChatPrompt } from './OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase5_Chat_Prompt';
import { buildPhase6EmptyPrompt } from './OutlinePrompts/PhasesMode/Input/Empty/Phase6_Prompt';
import { buildPhase6ExistingPrompt } from './OutlinePrompts/PhasesMode/Input/Existing/Phase6_Prompt';
import { buildPhase6EditPrompt } from './OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase6_Edit_Prompt';
import { buildPhase6ChatPrompt } from './OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase6_Chat_Prompt';
import { buildUnitSurgicalPrompt } from './OutlinePrompts/SurgicalMode/Unit_Surgical_Prompt';
import { buildChapterSurgicalPrompt } from './OutlinePrompts/SurgicalMode/Chapter_Surgical_Prompt';
import { buildTopicSurgicalPrompt } from './OutlinePrompts/SurgicalMode/Topic_Surgical_Prompt';
import { buildSegmentSurgicalPrompt } from './OutlinePrompts/SurgicalMode/Segment_Surgical_Prompt';

export type { EngineOutlineSourceStatus };
export {
  checkPhase1PreconditionGate,
  parsePhase1MessageBubble,
  formatDeterministicPhase1Bubble,
  detectPhase2OptionMode,
  parsePhase2MessageBubble,
  formatDeterministicPhase2Bubble,
  buildDeterministicPhase2FromDomain,
  mergeEditedPhase2Units,
  detectPhase3OptionMode,
  parsePhase3MessageBubble,
  formatDeterministicPhase3Bubble,
  formatPhase3IndentedChatText,
  buildDeterministicPhase3FromPhase2Unit,
  mergeEditedPhase3Report,
  parsePhase4MessageBubble,
  formatDeterministicPhase4Bubble,
  formatPhase4IndentedChatText,
  buildDeterministicPhase4FromPhase3Report,
  mergeEditedPhase4Report,
  detectPhase5OptionMode,
  parsePhase5MessageBubble,
  formatDeterministicPhase5Bubble,
  formatPhase5IndentedChatText,
  buildDeterministicPhase5FromPhase4Report,
  mergeEditedPhase5Report,
  parsePhase6MessageBubble,
  formatDeterministicPhase6Bubble,
  buildDeterministicPhase6Proposal,
  detectOutlineSurgicalTargetLevel,
  parseSurgicalMessageBubble,
  formatDeterministicSurgicalBubble,
  ensureMinimumTwoChapterSections,
  ensureMinimumTwoChapterTopics,
  ensureMinimumTwoSubdomainSections,
  ensureMinimumTwoSubdomainsPerDomain,
  hasModalityFormatSplitAcrossSections,
  stripModalityFormatQualifiers,
  refineObjectiveStatementToSegmentTitle,
  AuraMessageBubbleSchema,
  Phase1MessageBubbleSchema,
  Phase2MessageBubbleSchema,
  Phase3MessageBubbleSchema,
  Phase4MessageBubbleSchema,
  Phase5MessageBubbleSchema,
  Phase6MessageBubbleSchema,
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  SurgicalMessageBubbleSchema,
  isEligibleMessageBubbleText,
  normalizeLooseAuraMessageBubbleText,
  recoverBubblePayloadFromMalformedJson,
  stripAuraMessageBubbleEnvelope,
  OUTLINE_PROMPT_CATALOGUE,
  getOutlinePromptCatalogueEntry,
  getPhase1PromptCatalogueEntries,
  getPhase2PromptCatalogueEntries,
  getPhase3PromptCatalogueEntries,
  getPhase4PromptCatalogueEntries,
  getPhase5PromptCatalogueEntries,
  getPhase6PromptCatalogueEntries,
  getSurgicalPromptCatalogueEntries,
  resolveOutlinePhase1Route,
  resolveOutlinePhase2Route,
  resolveOutlinePhase3Route,
  resolveOutlinePhase4Route,
  resolveOutlinePhase5Route,
  resolveOutlinePhase6Route,
  resolveOutlineSurgicalRoute,
  resolveOutlinePromptRoute,
  isOutlinePhase1Active,
  isOutlinePhase2Active,
  isOutlinePhase3Active,
  isOutlinePhase4Active,
  isOutlinePhase5Active,
  isOutlinePhase6Active,
  isOutlineSurgicalModeActive,
  buildOutlineHandlerPrompt,
  parseOutlineHandlerRoute,
  buildOutlinePhase1PromptForTarget,
  buildOutlinePhase2PromptForTarget,
  buildOutlinePhase3PromptForTarget,
  buildOutlinePhase4PromptForTarget,
  buildOutlinePhase5PromptForTarget,
  buildOutlinePhase6PromptForTarget,
  buildOutlineSurgicalPromptForTarget,
  buildPhase1EmptyPrompt,
  buildPhase1ExistingPrompt,
  buildPhase1EditPrompt,
  mergeEditedPhase1Domains,
  buildPhase1ChatPrompt,
  buildPhase2EmptyPrompt,
  buildPhase2ExistingPrompt,
  buildPhase2EditPrompt,
  buildPhase2ChatPrompt,
  buildPhase3EmptyPrompt,
  buildPhase3ExistingPrompt,
  buildPhase3EditPrompt,
  buildPhase3ChatPrompt,
  buildPhase4EmptyPrompt,
  buildPhase4ExistingPrompt,
  buildPhase4EditPrompt,
  buildPhase4ChatPrompt,
  buildPhase5EmptyPrompt,
  buildPhase5ExistingPrompt,
  buildPhase5EditPrompt,
  buildPhase5ChatPrompt,
  buildPhase6EmptyPrompt,
  buildPhase6ExistingPrompt,
  buildPhase6EditPrompt,
  buildPhase6ChatPrompt,
  buildUnitSurgicalPrompt,
  buildChapterSurgicalPrompt,
  buildTopicSurgicalPrompt,
  buildSegmentSurgicalPrompt,
};

export type GeneratableEngineStage =
  | 'Outline'
  | 'Resource'
  | 'Practice'
  | 'Quiz'
  | 'Present'
  | 'Lesson';

export const GENERATABLE_ENGINE_STAGES: readonly GeneratableEngineStage[] = [
  'Outline',
  'Resource',
  'Practice',
  'Quiz',
  'Present',
  'Lesson',
] as const;

export function isGeneratableStage(stage: unknown): stage is GeneratableEngineStage {
  return GENERATABLE_ENGINE_STAGES.includes(stage as GeneratableEngineStage);
}

export interface EngineChapterTopicSnapshot {
  title: string;
  headings: string[];
  segments: string[];
}

export interface EngineRequestTargetSnapshot {
  stage: EngineChatStage;
  generatableStage: boolean;
  className: string | null;
  subjectName: string | null;
  chapterId?: string | null;
  chapterTitle: string | null;
  targetId: string | null;
  targetReady: boolean;
  targetLabel: string;
  missingTargetHint: string | null;
  parts: string[];
  segments: string[];
  chapterTopics?: EngineChapterTopicSnapshot[];
  existingItemCount?: number;
  hasActiveProposal?: boolean;
  currentSummary?: string;
  outlineSourceStatus?: EngineOutlineSourceStatus;
  assessmentSourceStatus?: EngineAssessmentSourceStatus;
  presentSourceStatus?: EnginePresentSourceStatus;
  lessonSourceStatus?: EngineLessonSourceStatus;
  resourceSourceStatus?: EngineResourceSourceStatus;
}

export interface EngineProposalBreakdownItem {
  label: string;
  count?: string;
  details: string;
}

export interface EngineStructuredProposal {
  title: string;
  subtitle?: string;
  summary?: string;
  summaryBullets?: string[];
  stats?: Array<{ label: string; value: string }>;
  objective: string;
  breakdown: EngineProposalBreakdownItem[];
  approach: (EngineProposalBreakdownItem | string)[];
  notes?: string;
}

export interface EngineConfirmGenerationAction {
  id: string;
  stage: GeneratableEngineStage;
  targetId: string;
  targetLabel: string;
  chapterId?: string;
  chapterTitle: string;
  summary: string;
  refinedPrompt: string;
  model: string;
  parts: string[];
  segments: string[];
  proposal: EngineStructuredProposal;
  status: 'pending' | 'confirmed' | 'cancelled' | 'superseded';
  /**
   * Present Phase 2 segment and teacher-uploaded media. Kept on the action so every run of it
   * (first run, Approve & Generate after a failure, Retry, or after a reload) still sends the
   * images with their reference maps and reconciles them into the output.
   */
  presentSegmentMeta?: EnginePresentSegmentGenerationMeta;
  /** Lesson Phase 2 auto-captured videos + transcripts and uploaded read images / HTML embeds. */
  lessonGenerationMeta?: EngineLessonGenerationMeta;
  /** Resource Phase 2 Base Knowledge metadata (`overview`, `objectives`, `introduction`, `key_words`, `assessment`). */
  resourceBaseKnowledgeMeta?: EngineResourceBaseKnowledgeMeta;
}

export interface EngineResourceBaseKnowledgeMeta {
  chapterId: string;
  chapterTitle: string;
  phase1Report?: EngineResourcePhase1Report;
  phase2Report?: EngineResourcePhase2Report;
  mcqsPerSection: number;
  contentLanguage: string;
}

export interface EnginePresentSegmentGenerationMeta {
  segment: EnginePresentPhase1SegmentReport;
  allSegments: EnginePresentPhase1SegmentReport[];
  partId: string;
  uploadedImages?: EnginePresentUploadedImage[];
  uploadedVideos?: EnginePresentUploadedVideo[];
  uploadedEmbeds?: EnginePresentUploadedEmbed[];
}

export interface EngineLessonGenerationMeta {
  report: EngineLessonPhase1Report;
  partId: string;
  uploadedVideos: EngineLessonUploadedVideo[];
  uploadedImages?: EnginePresentUploadedImage[];
  uploadedEmbeds?: EnginePresentUploadedEmbed[];
  readQuestionsPerImage?: number;
  practiceQuestionCount?: number;
}

/** One of a report card's AI `sections`: a section of the content under that card, with what it covers. */
export interface EngineOutlineCardSection {
  title: string;
  items?: string[];
}

export interface EngineOutlinePhase1ScopeEntry {
  title: string;
  action: 'aligned' | 'upgrade' | 'add_from_textbook' | 'synthesize' | 'skip' | 'drift';
  description: string;
  reason: string;
  /** Reviewer-facing prose on the content under this entry and the topics it includes; the report card's Summary. */
  summary?: string;
  /** The content under this entry outlined as its sections; listed under the report card's Summary as Sections. */
  sections?: EngineOutlineCardSection[];
  path: (string | number)[];
  coordinates?: string[];
  auditDetails?: {
    chapterTitle?: string;
    descriptionStatus?: string;
    objectivesStatus?: string;
    prerequisitesStatus?: string;
    headersStatus?: string;
    segmentsStatus?: string;
  };
}

export interface EngineOutlinePhase1DomainStats {
  aligned: number;
  missing: number;
  outOfScope: number;
  chaptersCount: number;
  topicsCount: number;
  headersCount: number;
  segmentsCount: number;
  warningsCount: number;
}

export interface EngineOutlinePhase1DomainReport {
  id: string;
  title: string;
  unitId?: string;
  isExistingUnit?: boolean;
  subtitle?: string;
  stats: EngineOutlinePhase1DomainStats;
  summary: string[];
  alignedScope: EngineOutlinePhase1ScopeEntry[];
  missingScope: EngineOutlinePhase1ScopeEntry[];
  outOfScope: EngineOutlinePhase1ScopeEntry[];
  warnings: string[];
}

export interface EngineOutlinePhase2ASubdomain {
  id: string;
  title: string;
  rationale: string;
  /** Reviewer-facing prose on what to expect under this subdomain and the topics it includes; the report card's Summary. */
  summary?: string;
  /** This subdomain's content outlined as its sections; listed under the report card's Summary as Sections. */
  sections?: EngineOutlineCardSection[];
  existingChapterId?: string;
  /** The existing chapter as the outline summary lists it (e.g. `Ch 2.3 "Sound"`); for display and lookup, never an id. */
  existingChapterTitle?: string;
  alignedItems: EngineOutlinePhase1ScopeEntry[];
  missingItems: EngineOutlinePhase1ScopeEntry[];
  estimatedTopics: string[];
}

export interface EngineOutlinePhase2AReport {
  domainId: string;
  domainTitle: string;
  unitId?: string;
  summary: string[];
  subdomains: EngineOutlinePhase2ASubdomain[];
}

export interface EngineOutlinePhase2BChapter {
  id: string;
  chapter: string;
  existingChapterId?: string;
  /** The existing chapter as the outline summary lists it (e.g. `Ch 2.3 "Sound"`); for display and lookup, never an id. */
  existingChapterTitle?: string;
  sourceSubdomainId?: string;
  rationale: string;
  /** Reviewer-facing prose on what to expect in this chapter and the topics it includes; the report card's Summary. */
  summary?: string;
  /** The provisional sections this chapter will include; listed under the report card's Summary as Sections. */
  sections?: EngineOutlineCardSection[];
  coordinates?: string[];
  integratedGaps?: string[];
  alignedItems?: string[];
  missingItems?: string[];
  estimatedTopics?: number;
}

export interface EngineOutlinePhase2BReport {
  unitId: string;
  unitTitle: string;
  domainId?: string;
  domainTitle?: string;
  isExistingUnit?: boolean;
  summary: string[];
  chapters: EngineOutlinePhase2BChapter[];
}

export interface EngineOutlinePhase3Topic {
  id: string;
  title: string;
  existingTopicId?: string;
  sourceType: 'textbook' | 'synthesized' | 'upgrade';
  coordinates?: string[];
  scopeNote?: string;
  alignedObjectives?: number[];
}

export interface EngineOutlinePhase3Chapter {
  id: string;
  chapter: string;
  existingChapterId?: string;
  description: string;
  /** Reviewer-facing prose on what to expect in this chapter and the topics it includes; the report card's Summary. */
  summary?: string;
  /** This chapter's topics grouped into its sections; listed under the report card's Summary as Sections. */
  sections?: EngineOutlineCardSection[];
  objectives: string[];
  prerequisites: string[];
  topics: EngineOutlinePhase3Topic[];
  uncoveredObjectives?: number[];
}

export interface EngineOutlinePhase3Report {
  unitId: string;
  unitTitle: string;
  isExistingUnit?: boolean;
  summary: string[];
  chapters: EngineOutlinePhase3Chapter[];
}

export interface EngineOutlinePhase4CommentParts {
  concept?: string;
  analogy?: string;
  examples?: string;
  trick?: string;
  walkthrough?: string;
}

export interface EngineOutlinePhase4Header {
  id: string;
  title: string;
  existingHeaderId?: string;
  sourceType: 'textbook' | 'synthesized' | 'upgrade';
  coordinates?: string[];
  content: string;
  comment: string;
  commentParts?: EngineOutlinePhase4CommentParts;
  hasAllFiveParts?: boolean;
  /** Set by local source anchoring, never accepted from model JSON. */
  sourceMatchId?: string;
}

export interface EngineOutlinePhase4PlannedSegment {
  id: string;
  title: string;
  existingSegmentId?: string;
  sourceHeaderIds?: string[];
  analysis: string;
  userSpecified?: boolean;
}

export interface EngineOutlinePhase4Topic {
  id: string;
  title: string;
  existingTopicId?: string;
  alignedObjectives?: number[];
  /** Reviewer-facing prose on what this topic covers and the source headers mapped under it; the report card's Summary. */
  summary?: string;
  /** The mapped headers or conceptual sections of this topic; listed under the report card's Summary as Sections. */
  sections?: EngineOutlineCardSection[];
  headers: EngineOutlinePhase4Header[];
  /** Micro-objectives (max 3 per topic) identified from the mapped content during Phase 4 Segmenting, with segment title and analysis for Phase 5. */
  plannedSegments?: EngineOutlinePhase4PlannedSegment[];
}

export interface EngineOutlinePhase4Chapter {
  id: string;
  chapter: string;
  existingChapterId?: string;
  /** Reviewer-facing prose on what to expect in this chapter; the report card's Summary. */
  summary?: string;
  /** This chapter's topics and mapped headers outlined as sections; listed under the report card's Summary as Sections. */
  sections?: EngineOutlineCardSection[];
  topics: EngineOutlinePhase4Topic[];
}

export interface EngineOutlinePhase4TaskItem {
  key: string;
  chapterIndex: number;
  topicIndex: number;
  chapterId: string;
  topicId: string;
  chapterTitle: string;
  topicTitle: string;
  status: 'pending' | 'running' | 'completed' | 'paused';
  headersCount?: number;
  segmentsCount?: number;
  error?: string;
}

export interface EngineOutlinePhase4Progress {
  status: 'running' | 'paused' | 'completed';
  completedTopics: number;
  totalTopics: number;
  targetTopicKeys?: string[];
  activeTopicKey?: string;
  lastError?: string;
  tasks?: EngineOutlinePhase4TaskItem[];
}

export interface EngineOutlinePhase4Report {
  unitId: string;
  unitTitle: string;
  isExistingUnit?: boolean;
  summary: string[];
  chapters: EngineOutlinePhase4Chapter[];
  progress?: EngineOutlinePhase4Progress;
}

export interface EngineOutlinePhase4TopicTarget {
  chapterIndex: number;
  topicIndex: number;
  chapterId: string;
  chapterTitle: string;
  existingChapterId?: string;
  topicId: string;
  topicTitle: string;
  existingTopicId?: string;
  sourceType: 'textbook' | 'synthesized' | 'upgrade';
  coordinates?: string[];
  scopeNote?: string;
  alignedObjectives?: number[];
}

export interface EngineOutlinePhase5Segment {
  id: string;
  title: string;
  existingSegmentId?: string;
  sourceHeaderIds?: string[];
  analysis?: string;
  summary?: string;
  content: string;
  comment: string;
  hasScreenAndScript?: boolean;
}

export interface EngineOutlinePhase5Topic {
  id: string;
  title: string;
  existingTopicId?: string;
  alignedObjectives?: number[];
  summary?: string;
  sections?: EngineOutlineCardSection[];
  segments: EngineOutlinePhase5Segment[];
}

export interface EngineOutlinePhase5Chapter {
  id: string;
  chapter: string;
  existingChapterId?: string;
  summary?: string;
  sections?: EngineOutlineCardSection[];
  topics: EngineOutlinePhase5Topic[];
}

export interface EngineOutlinePhase5TaskItem {
  key: string;
  chapterIndex: number;
  topicIndex: number;
  segmentIndex?: number;
  chapterId: string;
  topicId: string;
  segmentId?: string;
  chapterTitle: string;
  topicTitle: string;
  segmentTitle?: string;
  segmentAnalysis?: string;
  status: 'pending' | 'running' | 'completed' | 'paused';
  segmentsCount?: number;
  error?: string;
}

export interface EngineOutlinePhase5Progress {
  status: 'running' | 'paused' | 'completed';
  completedTopics: number;
  totalTopics: number;
  targetTopicKeys?: string[];
  activeTopicKey?: string;
  lastError?: string;
  tasks?: EngineOutlinePhase5TaskItem[];
}

export interface EngineOutlinePhase5Report {
  unitId: string;
  unitTitle: string;
  isExistingUnit?: boolean;
  summary: string[];
  chapters: EngineOutlinePhase5Chapter[];
  progress?: EngineOutlinePhase5Progress;
}

export interface EngineOutlinePhase5TopicTarget {
  chapterIndex: number;
  topicIndex: number;
  segmentIndex?: number;
  segmentId?: string;
  segmentTitle?: string;
  existingSegmentId?: string;
  segmentAnalysis?: string;
  plannedSegments?: EngineOutlinePhase4PlannedSegment[];
  chapterId: string;
  chapterTitle: string;
  existingChapterId?: string;
  topicId: string;
  topicTitle: string;
  existingTopicId?: string;
  alignedObjectives?: number[];
  headers: EngineOutlinePhase4Header[];
}

export interface ParsedAnalyzedChatReply {
  text: string;
  intent: 'conversation' | 'needs_target' | 'confirm_generation';
  confirmAction?: EngineConfirmGenerationAction;
  missingTargetChoices?: { id: string; label: string; hint?: string }[];
  inlineInputPrompt?: EngineInlineInputPrompt;
  phase1Domains?: EngineOutlinePhase1DomainReport[];
  phase2aReport?: EngineOutlinePhase2AReport;
  phase2bReport?: EngineOutlinePhase2BReport;
  phase2Units?: EngineOutlinePhase2BReport[];
  phase3Report?: EngineOutlinePhase3Report;
  phase4Report?: EngineOutlinePhase4Report;
  phase5Report?: EngineOutlinePhase5Report;
  assessmentPhase1Domains?: EngineAssessmentPhase1DomainReport[];
  presentPhase1Segments?: EnginePresentPhase1SegmentReport[];
  lessonPhase1Report?: EngineLessonPhase1Report;
  resourcePhase1Report?: EngineResourcePhase1Report;
  resourcePhase2Report?: EngineResourcePhase2Report;
  resourcePhase3Report?: EngineResourcePhase3Report;
}

export function buildRequestTargetSnapshot(input: {
  stage: string;
  className?: string | null;
  subjectName?: string | null;
  chapterId?: string | null;
  chapterTitle?: string | null;
  resourceTitle?: string | null;
  partTitle?: string | null;
  segmentTitle?: string | null;
  targetId?: string | null;
  chapterTopics?: EngineChapterTopicSnapshot[];
  existingItemCount?: number;
  hasChapters?: boolean;
  hasParts?: boolean;
  hasActiveProposal?: boolean;
  currentSummary?: string;
  outlineSourceStatus?: EngineOutlineSourceStatus;
  assessmentSourceStatus?: EngineAssessmentSourceStatus;
  presentSourceStatus?: EnginePresentSourceStatus;
  lessonSourceStatus?: EngineLessonSourceStatus;
  resourceSourceStatus?: EngineResourceSourceStatus;
}): EngineRequestTargetSnapshot {
  const rawStage = (input.stage === 'Chat' ? 'Source' : input.stage) as EngineChatStage;
  const generatableStage = isGeneratableStage(rawStage);
  const className = input.className?.trim() || null;
  const subjectName = input.subjectName?.trim() || null;
  const chapterId = isUuid(input.chapterId) ? input.chapterId.trim() : null;
  const chapterTitle = input.chapterTitle?.trim() || null;
  const explicitTargetId = isUuid(input.targetId) ? input.targetId.trim() : null;
  const fallbackPresentPartId =
    rawStage === 'Present' && isUuid(input.presentSourceStatus?.partId)
      ? input.presentSourceStatus!.partId.trim()
      : null;
  const fallbackLessonPartId =
    rawStage === 'Lesson' && isUuid(input.lessonSourceStatus?.partId)
      ? input.lessonSourceStatus!.partId.trim()
      : null;
  const targetId =
    explicitTargetId ||
    fallbackPresentPartId ||
    fallbackLessonPartId ||
    ((rawStage === 'Practice' || rawStage === 'Quiz' || rawStage === 'Resource') &&
    chapterTitle &&
    chapterId
      ? chapterId
      : null);
  const targetReady = Boolean(generatableStage && targetId && subjectName);

  const subjectDisplay =
    subjectName && className ? `${subjectName} (${className})` : subjectName || 'No subject selected';

  let targetLabel = `${rawStage} · ${subjectDisplay}`;
  if (rawStage === 'Outline') {
    targetLabel = `Outline · ${subjectDisplay}`;
  } else if (rawStage === 'Resource') {
    targetLabel = [
      'Resource',
      chapterTitle,
      input.resourceTitle?.trim() || null,
    ]
      .filter(Boolean)
      .join(' · ');
  } else if (rawStage === 'Practice' || rawStage === 'Quiz') {
    targetLabel = [rawStage, chapterTitle || subjectDisplay].filter(Boolean).join(' · ');
  } else if (rawStage === 'Lesson') {
    targetLabel = ['Lesson', chapterTitle, input.partTitle?.trim() || null].filter(Boolean).join(' · ');
  } else if (rawStage === 'Present') {
    targetLabel = [
      'Present',
      chapterTitle,
      input.partTitle?.trim() || null,
      input.segmentTitle?.trim() || null,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  let missingTargetHint: string | null = null;
  if (!subjectName) {
    missingTargetHint = 'Select a Class and Subject in the workspace pane first.';
  } else if (!generatableStage) {
    missingTargetHint =
      'Switch the stage selector from Source to the target stage (Outline, Resource, Practice, Quiz, Present, or Lesson).';
  } else if (!targetReady) {
    if (rawStage === 'Outline') {
      missingTargetHint = 'Create or load a Library source for this subject first so the Outline has a target record.';
    } else if (rawStage === 'Resource') {
      missingTargetHint = chapterTitle
        ? `Open Resource for "${chapterTitle}" first.`
        : 'Select a Chapter in the workspace pane first to generate a Resource.';
    } else if (rawStage === 'Practice' || rawStage === 'Quiz') {
      missingTargetHint = chapterTitle
        ? `Open ${rawStage} for "${chapterTitle}" first so a target row exists.`
        : `Select a Chapter in the workspace pane first to generate ${rawStage} questions.`;
    } else if (rawStage === 'Lesson') {
      missingTargetHint = !chapterTitle
        ? 'Select a Chapter and Topic (Part) in the workspace pane first.'
        : 'Select a Topic (Part) in the workspace pane first.';
    } else if (rawStage === 'Present') {
      missingTargetHint = !chapterTitle
        ? 'Select a Chapter and Topic (Part) in the workspace pane first.'
        : 'Select a Topic (Part) in the workspace pane first.';
    }
  }

  return {
    stage: rawStage,
    generatableStage,
    className,
    subjectName,
    ...(chapterId ? { chapterId } : {}),
    chapterTitle: chapterTitle || subjectName,
    targetId,
    targetReady,
    targetLabel,
    missingTargetHint,
    parts: input.partTitle?.trim() ? [input.partTitle.trim()] : [],
    segments: input.segmentTitle?.trim() ? [input.segmentTitle.trim()] : [],
    ...(Array.isArray(input.chapterTopics) && input.chapterTopics.length > 0
      ? { chapterTopics: input.chapterTopics }
      : {}),
    ...(typeof input.existingItemCount === 'number'
      ? { existingItemCount: input.existingItemCount }
      : {}),
    ...(input.hasActiveProposal ? { hasActiveProposal: true } : {}),
    ...(input.currentSummary ? { currentSummary: input.currentSummary } : {}),
    ...(input.outlineSourceStatus ? { outlineSourceStatus: input.outlineSourceStatus } : {}),
    ...(input.assessmentSourceStatus ? { assessmentSourceStatus: input.assessmentSourceStatus } : {}),
    ...(input.presentSourceStatus ? { presentSourceStatus: input.presentSourceStatus } : {}),
    ...(input.lessonSourceStatus ? { lessonSourceStatus: input.lessonSourceStatus } : {}),
    ...(input.resourceSourceStatus ? { resourceSourceStatus: input.resourceSourceStatus } : {}),
  };
}

const EXPLICIT_SOURCE_APPROVAL_RE =
  /\b(use\s+(?:the\s+)?source|allow\s+source|with\s+(?:the\s+)?source\s+doc(?:ument)?s?|source\s+doc(?:ument)?s?\s+(?:is|are)\s+(?:fine|ok|okay)|from\s+(?:the\s+)?source\s+doc(?:ument)?s?|proceed\s+with\s+(?:the\s+)?source)\b/i;

const ASSISTANT_ASKED_SOURCE_FALLBACK_RE =
  /(?:no\s+marked\s+documents?|marked\s+documents?\s+do\s+not\s+exist|without\s+a\s+marked\s+document)[\s\S]*?\bsource\s+documents?\b|\buse\s+the\s+source\s+documents?\s+instead\b/i;

const AFFIRMATIVE_REPLY_RE =
  /^(?:yes|yeah|yep|sure|ok|okay|please\s+do|go\s+ahead|proceed|approved?|use\s+it|use\s+them|do\s+that|yes\s+please|yes\s*,?\s*use)\b/i;

export function hasUserApprovedSourceDocumentFallback(
  userPrompt: string,
  history: ReadonlyArray<{ role: string; text: string }>,
  attachments?: ReadonlyArray<{ kind?: string }>,
): boolean {
  if (Array.isArray(attachments) && attachments.some(a => a?.kind === 'source')) {
    return true;
  }
  const trimmedPrompt = String(userPrompt ?? '').trim();
  if (EXPLICIT_SOURCE_APPROVAL_RE.test(trimmedPrompt)) {
    return true;
  }
  for (const msg of history) {
    if (msg.role === 'user' && EXPLICIT_SOURCE_APPROVAL_RE.test(String(msg.text ?? ''))) {
      return true;
    }
  }
  const assistantAskedSource = history.some(
    msg => msg.role === 'assistant' && ASSISTANT_ASKED_SOURCE_FALLBACK_RE.test(String(msg.text ?? '')),
  );
  if (assistantAskedSource) {
    if (AFFIRMATIVE_REPLY_RE.test(trimmedPrompt)) return true;
    const lastAskIdx = [...history]
      .map((m, idx) => (m.role === 'assistant' && ASSISTANT_ASKED_SOURCE_FALLBACK_RE.test(String(m.text ?? '')) ? idx : -1))
      .filter(idx => idx >= 0)
      .pop();
    if (typeof lastAskIdx === 'number') {
      const userApprovedAfterAsk = history
        .slice(lastAskIdx + 1)
        .some(m => m.role === 'user' && AFFIRMATIVE_REPLY_RE.test(String(m.text ?? '').trim()));
      if (userApprovedAfterAsk) return true;
    }
  }
  return false;
}

const PHASE_1_ANALYSIS_PRESENTED_RE =
  /<aura_phase1_domains>/i;

const PHASE_2A_ANALYSIS_PRESENTED_RE =
  /\bPhase\s*2A\s*:\s*Finding\s+Domain\s+Scope\b|\bSubdomain\s+Breakdown\b[\s\S]*?\bSubdomain\s+1\b|\bSubdomain\s+1\b[\s\S]*?\bSubdomain\s+2\b|<aura_phase2a_subdomains>/i;

const PHASE_2B_ANALYSIS_PRESENTED_RE =
  /\bPhase\s*2B?\s*:\s*Course\s+Structure\b|<aura_phase2b?_structure>/i;

const PHASE_3_ANALYSIS_PRESENTED_RE =
  /\bPhase\s*3\s*:\s*Chapter\s+(?:Pedagogical\s+)?Contents\b|<aura_phase3_chapter_contents>/i;

const PHASE_4_ANALYSIS_PRESENTED_RE =
  /\bPhase\s*4\s*:\s*Mapping\s+Contents\b|<aura_phase4_mapping>/i;

const PHASE_5_ANALYSIS_PRESENTED_RE =
  /\bPhase\s*5\s*:\s*Segmentation\b|<aura_phase5_segmentation>/i;

export function hasCompletedOutlinePhase1(
  history: ReadonlyArray<{
    role: string;
    text: string;
    phase1Domains?: unknown[];
    phase2aReport?: unknown;
    phase2bReport?: unknown;
    phase2Units?: unknown[];
    phase3Report?: unknown;
    phase4Report?: unknown;
    phase5Report?: unknown;
  }>,
  hasUploadedSyllabus: boolean,
  hasApprovedTextbook: boolean,
): boolean {
  const hasDownstreamPhaseReport = history.some(
    msg =>
      msg.role === 'assistant' &&
      (Boolean(msg.phase2aReport) ||
        Boolean(msg.phase2bReport) ||
        (Array.isArray(msg.phase2Units) && msg.phase2Units.length > 0) ||
        Boolean(msg.phase3Report) ||
        Boolean(msg.phase4Report) ||
        Boolean(msg.phase5Report)),
  );
  if ((!hasUploadedSyllabus || !hasApprovedTextbook) && !hasDownstreamPhaseReport) return false;
  return (
    hasDownstreamPhaseReport ||
    history.some(
      msg =>
        msg.role === 'assistant' &&
        ((Array.isArray(msg.phase1Domains) && msg.phase1Domains.length > 0) ||
          PHASE_1_ANALYSIS_PRESENTED_RE.test(String(msg.text ?? ''))),
    )
  );
}

type OutlineLineagePhase = '2a' | '2b' | '3' | '4' | '5';
type OutlineLineageUnitReport = {
  unitTitle?: unknown;
  domainId?: unknown;
  domainTitle?: unknown;
  chapters?: unknown;
} | null;

/** The chat history fields that tie Domain and Unit titles together; every message shape provides them. */
export interface OutlineLineageHistoryEntry {
  role: string;
  phase1Domains?: ReadonlyArray<unknown>;
  phase2aReport?: { domainId?: unknown; domainTitle?: unknown; subdomains?: unknown } | null;
  phase2bReport?: OutlineLineageUnitReport;
  phase2Units?: ReadonlyArray<OutlineLineageUnitReport>;
  phase3Report?: OutlineLineageUnitReport;
  phase4Report?: OutlineLineageUnitReport;
  phase5Report?: OutlineLineageUnitReport;
}

/** Each normalized Domain or Unit title in chat history, mapped to the normalized title of its Phase 1 Domain. */
export type OutlineDomainLineage = ReadonlyMap<string, string>;

const normalizeOutlineTitle = (title: unknown): string =>
  typeof title === 'string' ? title.toLowerCase().trim() : '';
const outlineTitlesOverlap = (a: string, b: string): boolean => a === b || a.includes(b) || b.includes(a);
const hasOutlineItems = (items: unknown): boolean => Array.isArray(items) && items.length > 0;

/**
 * Ties every Domain and Unit title in chat history to its Phase 1 Domain. Reports name their Domain or Unit only by
 * title, and Phase 2B can confirm a Unit title the user chose, such as "Forces and Motion" for the Domain "Mechanics",
 * which Phases 3-5 then keep. Replaying the reports in order recovers the Domain behind each title, including after a
 * reload. Returns null until a Phase 2A report starts a Domain, which leaves plain title matching in place.
 */
const OUTLINE_SIBLING_UNITS_SYMBOL = Symbol.for('AuraForge.outlineSiblingUnitsByDomain');

type OutlineDomainLineageWithSiblings = OutlineDomainLineage & {
  [OUTLINE_SIBLING_UNITS_SYMBOL]?: ReadonlyMap<string, ReadonlySet<string>>;
};

export function buildOutlineDomainLineage(
  history: ReadonlyArray<OutlineLineageHistoryEntry>,
): OutlineDomainLineage | null {
  const domainByTitle = new Map<string, string>() as Map<string, string> & {
    [OUTLINE_SIBLING_UNITS_SYMBOL]?: ReadonlyMap<string, ReadonlySet<string>>;
  };
  const phase1Titles = new Set<string>();
  const phase1TitleById = new Map<string, string>();
  // Domains with a Phase 2A report; a Unit title only belongs to another Domain once that Domain has started.
  const startedDomains = new Set<string>();
  const chaptersByDomain = new Map<string, Set<string>>();
  const siblingUnitsByDomain = new Map<string, Set<string>>();
  const latestDomainByPhase = new Map<OutlineLineagePhase, string>();
  let currentDomain: string | undefined;

  const overlapsDomain = (title: string, domain: string) =>
    [...domainByTitle].some(([known, owner]) => owner === domain && outlineTitlesOverlap(known, title));
  // The one started Domain whose Units already hold most of these Chapters, as when a Unit is renamed but keeps them.
  const domainHoldingChapters = (chapters: string[]) => {
    const holders = [...startedDomains].filter(domain => {
      const held = chaptersByDomain.get(domain);
      return held !== undefined && chapters.filter(chapter => held.has(chapter)).length * 2 > chapters.length;
    });
    return holders.length === 1 ? holders[0] : undefined;
  };
  const record = (title: string, domain: string, phase: OutlineLineagePhase) => {
    if (!domainByTitle.has(title)) domainByTitle.set(title, domain);
    latestDomainByPhase.set(phase, domain);
    currentDomain = domain;
  };

  for (const msg of history) {
    if (msg.role === 'user') {
      const proceedMatch = String(msg.text ?? '').match(
        /\b(?:Proceed\s+with\s+(?:Phase\s*1\s+)?(?:Domain\s+)?|Approved\s+Domain\s+)"([^"]+)"/i,
      );
      if (proceedMatch?.[1]) {
        const chosen = normalizeOutlineTitle(proceedMatch[1]);
        const matchedDomain =
          domainByTitle.get(chosen) ??
          [...phase1Titles].filter(t => outlineTitlesOverlap(t, chosen)).sort((x, y) => y.length - x.length)[0];
        if (matchedDomain && phase1Titles.has(matchedDomain)) {
          startedDomains.add(matchedDomain);
          latestDomainByPhase.set('2a', matchedDomain);
          currentDomain = matchedDomain;
        }
      }
      continue;
    }
    if (msg.role !== 'assistant') continue;
    for (const entry of msg.phase1Domains ?? []) {
      const phase1Domain = entry as { id?: unknown; title?: unknown } | null;
      const title = normalizeOutlineTitle(phase1Domain?.title);
      if (!title) continue;
      domainByTitle.set(title, title);
      phase1Titles.add(title);
      if (typeof phase1Domain?.id === 'string' && phase1Domain.id.trim()) {
        phase1TitleById.set(phase1Domain.id.trim(), title);
      }
    }

    const phase2a = msg.phase2aReport;
    const phase2aTitle = phase2a && hasOutlineItems(phase2a.subdomains) ? normalizeOutlineTitle(phase2a.domainTitle) : '';
    if (phase2a && phase2aTitle) {
      const domainId = typeof phase2a.domainId === 'string' ? phase2a.domainId.trim() : '';
      const domain =
        domainByTitle.get(phase2aTitle) ??
        phase1TitleById.get(domainId) ??
        [...phase1Titles].filter(t => outlineTitlesOverlap(t, phase2aTitle)).sort((x, y) => y.length - x.length)[0] ??
        phase2aTitle;
      startedDomains.add(domain);
      record(phase2aTitle, domain, '2a');
    }

    const phase2bList: OutlineLineageUnitReport[] = Array.isArray(msg.phase2Units) && msg.phase2Units.length > 0
      ? msg.phase2Units
      : msg.phase2bReport
        ? [msg.phase2bReport]
        : [];
    const isMultiUnitBatch = Array.isArray(msg.phase2Units) && msg.phase2Units.length > 1;
    const unitReports: Array<[OutlineLineagePhase, OutlineLineagePhase, OutlineLineageUnitReport | undefined]> = [
      ...phase2bList.map(r => ['2b', '2a', r] as [OutlineLineagePhase, OutlineLineagePhase, OutlineLineageUnitReport | undefined]),
      ['3', '2b', msg.phase3Report],
      ['4', '3', msg.phase4Report],
      ['5', '4', msg.phase5Report],
    ];
    for (const [phase, precedingPhase, report] of unitReports) {
      const title = report && hasOutlineItems(report.chapters) ? normalizeOutlineTitle(report.unitTitle) : '';
      if (!report || !title) continue;
      const chapters = (report.chapters as unknown[])
        .map(chapter => normalizeOutlineTitle((chapter as { chapter?: unknown } | null)?.chapter))
        .filter(Boolean);
      const explicitDomainTitle = normalizeOutlineTitle(report.domainTitle);
      const explicitDomainId = typeof report.domainId === 'string' ? report.domainId.trim() : '';
      const explicitDomain =
        (explicitDomainTitle
          ? domainByTitle.get(explicitDomainTitle) ??
            [...phase1Titles].filter(t => outlineTitlesOverlap(t, explicitDomainTitle)).sort((x, y) => y.length - x.length)[0] ??
            explicitDomainTitle
          : undefined) ??
        (explicitDomainId ? phase1TitleById.get(explicitDomainId) : undefined);
      // A new Unit title stays with the Domain in progress: the one the phase before it worked on, or the latest
      // report's when the user went back to an earlier Domain. Another Domain claims it only by already holding most of
      // its Chapters, as when a Unit is renamed, so "Forces and Motion" stays with Mechanics even after "Motion" started.
      if (explicitDomain) {
        startedDomains.add(explicitDomain);
      }
      const precedingDomain =
        latestDomainByPhase.get(precedingPhase) ??
        latestDomainByPhase.get(phase) ??
        currentDomain;
      const domain =
        explicitDomain ??
        domainHoldingChapters(chapters) ??
        [precedingDomain, currentDomain].find(d => d !== undefined && overlapsDomain(title, d)) ??
        (startedDomains.has(domainByTitle.get(title) ?? '') ? domainByTitle.get(title) : undefined) ??
        precedingDomain;
      if (!domain) continue;
      startedDomains.add(domain);
      record(title, domain, phase);
      if (phase === '2b' && (isMultiUnitBatch || title !== domain)) {
        const siblings = siblingUnitsByDomain.get(domain) ?? new Set<string>();
        siblings.add(title);
        siblingUnitsByDomain.set(domain, siblings);
      }
      const held = chaptersByDomain.get(domain) ?? new Set<string>();
      chapters.forEach(chapter => held.add(chapter));
      chaptersByDomain.set(domain, held);
    }
  }
  if (siblingUnitsByDomain.size > 0) {
    Object.defineProperty(domainByTitle, OUTLINE_SIBLING_UNITS_SYMBOL, {
      value: siblingUnitsByDomain,
      enumerable: false,
    });
  }
  return startedDomains.size > 0 ? domainByTitle : null;
}

// The Domain behind a normalized title: its own lineage entry, else the one Domain with an overlapping title.
function resolveOutlineDomain(lineage: OutlineDomainLineage, title: string): string | undefined {
  const known = lineage.get(title);
  if (known) return known;
  let match: string | undefined;
  for (const [knownTitle, domain] of lineage) {
    if (!outlineTitlesOverlap(knownTitle, title)) continue;
    if (match && match !== domain) return undefined;
    match = domain;
  }
  return match;
}

export function matchesFocusedOutlineDomain(
  candidateTitle: string | undefined,
  focusedDomainTitle: string | undefined,
  lineage?: OutlineDomainLineage | null,
): boolean {
  if (!focusedDomainTitle || !focusedDomainTitle.trim()) return true;
  if (!candidateTitle || !candidateTitle.trim()) return true;
  const a = candidateTitle.toLowerCase().trim();
  const b = focusedDomainTitle.toLowerCase().trim();
  if (a === b) return true;
  // Titles that history ties to Phase 1 Domains match when they share a Domain, so a Unit renamed in Phase 2B still
  // matches its Domain while another Domain whose title merely overlaps it does not. However, when a Phase 1 Domain
  // was split into multiple sibling Units in Phase 2 (e.g. Option C), two distinct sibling Unit titles under that
  // same Domain must not match each other.
  const candidateDomain = lineage ? resolveOutlineDomain(lineage, a) : undefined;
  const focusedDomain = lineage ? resolveOutlineDomain(lineage, b) : undefined;
  if (candidateDomain && focusedDomain) {
    if (candidateDomain !== focusedDomain) return false;
    const siblingMap = (lineage as OutlineDomainLineageWithSiblings | null | undefined)?.[
      OUTLINE_SIBLING_UNITS_SYMBOL
    ];
    const siblings = siblingMap?.get(candidateDomain);
    if (siblings && siblings.size > 1 && siblings.has(a) && siblings.has(b)) {
      return a === b;
    }
    return true;
  }
  return a.includes(b) || b.includes(a);
}

function createFocusedOutlineDomainMatcher(
  history: ReadonlyArray<OutlineLineageHistoryEntry>,
  focusedDomainTitle: string | undefined,
): (title: string | undefined) => boolean {
  const lineage = focusedDomainTitle?.trim() ? buildOutlineDomainLineage(history) : null;
  return title => matchesFocusedOutlineDomain(title, focusedDomainTitle, lineage);
}

/** The Phase 1 Domain a Domain or Unit title names: an exact title first, then the title's lineage, then any overlap. */
function findOutlinePhase1Domain<T extends { title: string }>(
  domains: ReadonlyArray<T>,
  title: string,
  lineage: OutlineDomainLineage | null,
): T | undefined {
  const want = normalizeOutlineTitle(title);
  const lineageDomain = lineage ? resolveOutlineDomain(lineage, want) : undefined;
  return (
    domains.find(d => normalizeOutlineTitle(d.title) === want) ??
    (lineageDomain ? domains.find(d => normalizeOutlineTitle(d.title) === lineageDomain) : undefined) ??
    domains.find(d => matchesFocusedOutlineDomain(d.title, title, lineage))
  );
}

const OUTLINE_PHASE_REFINEMENT_VERB_RE =
  /\b(?:merge|split|combine|separate|rename|reorder|re-order|swap|add|include|insert|remove|delete|drop|exclude|change|modify|update|revise|edit|refine|rewrite|reword|adjust|fix|replace)\b/i;

// Phase 2A Sections (formerly Subdomains) and the sections listed under them. Plain "domains" are the Phase 1 Units.
const SECTION_NOUN = String.raw`(?:(?:sub)?sections?|subdomains?)`;
// What can precede "chapter(s)" when sections become chapters: "as its own chapter", "into separate chapters".
const CHAPTER_DETERMINERS = String.raw`(?:(?:the|a|an|one|its\s+own|their\s+own|separate|standalone|individual|new|distinct|full)\s+){0,2}`;
// "Call it a day" and "call it good" accept the structure rather than name the Unit.
const CALL_IT_IDIOM = String.raw`(?:a\s+(?:day|night|wrap)|quits)\b|(?:good|great|fine|perfect|done|complete|finished|ready|ok|okay)\b(?=\s*(?:$|[^\w\s]|(?:and|but|then|now|for|so|here|enough|thanks?|please)\b))`;
// Words after "move" or "put" that navigate or assemble rather than reorder: "move to chapter contents", "move on to
// the chapters", "put together the chapters".
const NON_REORDER_WORD = String.raw`(?:to|on|onto|into|in|with|towards?|forward|ahead|along|over|through|past|straight|directly|back|together)\b`;

// The user decides the course structure after the Phase 2B report. Choosing the sections as chapters, giving the Unit
// or Chapters titles of their own, or reordering Chapters redrafts the structure in Phase 2B, whereas plain acceptance
// still confirms it.
const OUTLINE_PHASE_2B_STRUCTURE_CHOICE_RE = new RegExp(
  [
    // "use the nested sections as chapters", "I want the subsections to be chapters"
    String.raw`\b${SECTION_NOUN}\b[^.!?\n]{0,60}?\b(?:as|into|become|becomes|be)\s+${CHAPTER_DETERMINERS}chapters?\b`,
    // "convert the sections to chapters", "map the subdomains -> chapters"
    String.raw`\b${SECTION_NOUN}\s+(?:to|->|→)\s+${CHAPTER_DETERMINERS}chapters?\b`,
    // "make the subsections chapters", "make the sections the chapters"
    String.raw`\b${SECTION_NOUN}\s+(?:the\s+)?chapters\b`,
    // "each section should be its own chapter", "map each subsection to a chapter"
    String.raw`\b(?:each|every)\s+(?:\w+\s+){0,3}${SECTION_NOUN}\s+(?:(?:should|will|can|must|could|would)\s+)?(?:(?:as|into|to|becomes?|be|is)\s+)?${CHAPTER_DETERMINERS}chapters?\b`,
    // "a chapter per section", "chapters for each subsection"
    String.raw`\bchapters?\s+(?:per|for\s+(?:each|every))\s+${SECTION_NOUN}\b`,
  ].join('|'),
  'i',
);

const OUTLINE_PHASE_2B_NAMING_RE = new RegExp(
  [
    // "use my own unit title", "our own chapter names"
    String.raw`\b(?:my|our)\s+own\s+(?:unit|chapters?|titles?|names?|structure)\b`,
    // "call the unit X", "name chapter 2 X"
    String.raw`\b(?:call|name|title|retitle)\s+(?:the\s+unit|this\s+unit|the\s+chapters?|chapter\s+\d+)\b`,
    // "call it X", "name it X", but not "call it a day"
    String.raw`\b(?:call|name|title|retitle)\s+it\s+(?!${CALL_IT_IDIOM})\S`,
    // "the unit should be called X", "chapter 2 to be named X"
    String.raw`\b(?:unit|chapter(?:\s+\d+)?|it)\s+(?:(?:should|must|will|would|could|can|to)\s+)?be\s+(?:called|named|titled|renamed|retitled)\b`,
    // "I'd like it called X", "want the unit named X"
    String.raw`\b(?:want|like|prefer|need)\s+(?:it|the\s+unit|this\s+unit|chapter\s+\d+)\s+(?:to\s+be\s+)?(?:called|named|titled)\b`,
    // "unit name: X", "chapter 2 title should be X"
    String.raw`\b(?:unit|chapter(?:\s+\d+)?)\s+(?:titles?|names?)\s*(?::|(?:should|must|will|would|could|can)\s+be\b)`,
    // "Unit: X", "Chapter 1: X; Chapter 2: Y"
    String.raw`\b(?:unit|chapters?)\s*:|\bchapter\s+\d+\s*[:–—-]`,
  ].join('|'),
  'i',
);

const OUTLINE_PHASE_2B_REORDER_RE = new RegExp(
  [
    // "move chapter 3 before chapter 2", "put the momentum section last", but not "move to chapter contents"
    String.raw`\b(?:move|put|shift|reposition|relocate)\s+(?:(?!${NON_REORDER_WORD})[\w'’-]+\s+){0,4}(?:chapters?|${SECTION_NOUN})\b`,
    // "put Energy before Momentum", "move Kinematics after Forces"
    String.raw`\b(?:move|put|shift|reposition|relocate)\s+(?!${NON_REORDER_WORD})[^.!?\n]{1,60}?\b(?:before|after|ahead\s+of|above|below|first|last|earlier|later)\b`,
    // "chapter 3 should come before chapter 2", "the Energy chapter goes last"
    String.raw`\bchapters?(?:\s+\d+)?\s+(?:(?!contents?\b)\w+\s+){0,3}?(?:comes?|goes?|appears?|be\s+(?:placed|moved|put))\s+(?:before|after|first|last|earlier|later|ahead|next|above|below)\b`,
    // "chapter 2 before chapter 1"
    String.raw`\bchapters?\s+\d+\s+(?:before|after|ahead\s+of)\s+(?:chapters?\s+)?\d+\b`,
    // "switch chapters 2 and 3", "reverse the order"
    String.raw`\b(?:switch|flip|reverse|invert)\s+(?:the\s+)?(?:order|positions?|sequence|chapters?)\b`,
  ].join('|'),
  'i',
);

export function isOutlinePhaseRefinementRequest(
  userPrompt: string | undefined,
  targetNextPhase: '2b' | '3' | '4' | '5' | '6',
): boolean {
  const cleaned = String(userPrompt ?? '').trim();
  if (!cleaned) return false;
  if (targetNextPhase === '2b') {
    if (
      /\b(?:proceed|move|continue|advance|go)\b[\s\S]*\bphase\s*2b\b|\bconfirmed\s+(?:subdomains|sections)\b|\b(?:unit|chapters?)\s*:|\bchapter\s+\d+\s*[:–—-]/i.test(
        cleaned,
      ) ||
      OUTLINE_PHASE_2B_STRUCTURE_CHOICE_RE.test(cleaned) ||
      OUTLINE_PHASE_2B_NAMING_RE.test(cleaned)
    ) {
      return false;
    }
    if (/\bstay\s+in\s+phase\s*2a\b|\bin\s+phase\s*2a\b/i.test(cleaned)) return true;
  } else if (targetNextPhase === '3') {
    if (
      /\b(?:proceed|move|continue|advance|go)\b[\s\S]*\bphase\s*3\b|\bconfirmed\s+course\s+structure\b|\btopic\s+\d+\.\d+\s*[:–—.-]/i.test(
        cleaned,
      )
    ) {
      return false;
    }
    if (/\bstay\s+in\s+phase\s*2b\b|\bin\s+phase\s*2b\b/i.test(cleaned)) return true;
    if (
      OUTLINE_PHASE_2B_STRUCTURE_CHOICE_RE.test(cleaned) ||
      OUTLINE_PHASE_2B_NAMING_RE.test(cleaned) ||
      OUTLINE_PHASE_2B_REORDER_RE.test(cleaned)
    ) {
      return true;
    }
  } else if (targetNextPhase === '4') {
    if (/\b(?:proceed|move|continue|advance|go)\b[\s\S]*\bphase\s*4\b|\bconfirmed\s+chapter\s+(?:pedagogical\s+)?contents\b/i.test(cleaned)) {
      return false;
    }
    if (/\bstay\s+in\s+phase\s*3\b|\bin\s+phase\s*3\b/i.test(cleaned)) return true;
  } else if (targetNextPhase === '5') {
    if (
      /\b(?:proceed|move|continue|advance|go)\b[\s\S]*\bphase\s*5\b|\bconfirmed\s+(?:mapped\s+contents|content\s+mapping|mapping\s+contents)\b|\bsegment\s+\d+\.\d+\.\d+\b|\btopic\s+\d+\.\d+[^:\n]*:/i.test(
        cleaned,
      )
    ) {
      return false;
    }
    if (/\bstay\s+in\s+phase\s*4\b|\bin\s+phase\s*4\b/i.test(cleaned)) return true;
  } else if (targetNextPhase === '6') {
    if (/\b(?:proceed|move|continue|advance|go)\b[\s\S]*\bphase\s*6\b|\bconfirmed\s+(?:segmentation|segments|scene\s+segmentation)\b/i.test(cleaned)) {
      return false;
    }
    if (/\bstay\s+in\s+phase\s*5\b|\bin\s+phase\s*5\b/i.test(cleaned)) return true;
  }
  return OUTLINE_PHASE_REFINEMENT_VERB_RE.test(cleaned);
}

const OUTLINE_PHASE_1_ACCEPTANCE_RE =
  /\b(?:Approved\s+Domain|Proceed\s+with)\s+"([^"]+)"|\b(?:proceed|move|continue|advance|go)\b[\s\S]*\bphase\s*2[ab]?\b|\b(?:agree|go)\s+with\s+(?:the\s+|your\s+)?(?:ai\s+)?suggestion\b|\blooks?\s+good\b[\s\S]*\b(?:proceed|continue|move|advance|next)\b|\bapprove[d]?\b[\s\S]*\b(?:phase\s*1|domain)\b/i;

export function hasCompletedOutlinePhase2A(
  history: ReadonlyArray<{
    role: string;
    text: string;
    phase1Domains?: unknown[];
    phase2aReport?: EngineOutlinePhase2AReport | null;
    phase2bReport?: EngineOutlinePhase2BReport | null;
    phase2Units?: ReadonlyArray<EngineOutlinePhase2BReport>;
  }>,
  phase1Completed: boolean,
  options?: { focusedDomainTitle?: string; latestUserPrompt?: string },
): boolean {
  if (!phase1Completed) return false;
  if (options === undefined) return true;
  const focusedDomainTitle = options.focusedDomainTitle;
  const latestUserPrompt = String(options.latestUserPrompt ?? '').trim();
  if (/\bstay\s+in\s+phase\s*1\b|\bin\s+phase\s*1\b/i.test(latestUserPrompt)) {
    return false;
  }
  if (focusedDomainTitle?.trim()) return true;
  if (OUTLINE_PHASE_1_ACCEPTANCE_RE.test(latestUserPrompt)) return true;
  const hasDownstreamOrApprovalInHistory = history.some(msg => {
    if (msg.role === 'user') {
      return OUTLINE_PHASE_1_ACCEPTANCE_RE.test(String(msg.text ?? ''));
    }
    if (msg.role === 'assistant') {
      return Boolean(
        msg.phase2aReport ||
          msg.phase2bReport ||
          (Array.isArray(msg.phase2Units) && msg.phase2Units.length > 0) ||
          (msg as { phase2StructurePromptForDomain?: unknown }).phase2StructurePromptForDomain,
      );
    }
    return false;
  });
  return hasDownstreamOrApprovalInHistory;
}

export function hasCompletedOutlinePhase2B(
  history: ReadonlyArray<{
    role: string;
    text: string;
    phase2bReport?: EngineOutlinePhase2BReport | null;
    phase2Units?: ReadonlyArray<EngineOutlinePhase2BReport>;
    phase3Report?: EngineOutlinePhase3Report | null;
  }>,
  phase2ACompleted: boolean,
  options?: { focusedDomainTitle?: string; latestUserPrompt?: string },
): boolean {
  if (!phase2ACompleted) return false;
  const focusedDomainTitle = options?.focusedDomainTitle;
  const matchesFocusedDomain = createFocusedOutlineDomainMatcher(history, focusedDomainTitle);
  const matchesUnitReport = (r: EngineOutlinePhase2BReport | null | undefined): boolean =>
    Boolean(
      r &&
        Array.isArray(r.chapters) &&
        r.chapters.length > 0 &&
        (matchesFocusedDomain(r.unitTitle) || (r.domainTitle && matchesFocusedDomain(r.domainTitle))),
    );
  const hasDomainPhase2B = history.some(
    msg =>
      msg.role === 'assistant' &&
      (matchesUnitReport(msg.phase2bReport) ||
        (Array.isArray(msg.phase2Units) && msg.phase2Units.some(matchesUnitReport)) ||
        (!focusedDomainTitle && PHASE_2B_ANALYSIS_PRESENTED_RE.test(String(msg.text ?? '')))),
  );
  if (!hasDomainPhase2B) return false;

  const hasDomainPhase3Already = history.some(
    msg =>
      msg.role === 'assistant' &&
      Boolean(
        msg.phase3Report &&
          Array.isArray(msg.phase3Report.chapters) &&
          msg.phase3Report.chapters.length > 0 &&
          matchesFocusedDomain(msg.phase3Report.unitTitle),
      ),
  );
  const hasConfirmedPhase2StructurePrompt =
    !/\bstay\s+in\s+phase\s*2b?\b|\bin\s+phase\s*2b?\b/i.test(String(options?.latestUserPrompt ?? '')) &&
    (OUTLINE_PHASE_2B_ACCEPTANCE_RE.test(String(options?.latestUserPrompt ?? '').trim()) ||
      history.some(msg => {
        if (msg.role === 'user') {
          const text = String(msg.text ?? '');
          const m = text.match(
            /\bConfirmed\s+Course\s+Structure\s+for(?:\s+Unit)?\s+(?:"([^"]+)"|([^\n.]+?)(?=\s*\(|\s*\.|$))/i,
          );
          const candidate = (m?.[1] || m?.[2] || '').trim();
          if (candidate) {
            return matchesFocusedDomain(candidate);
          }
          return (
            !focusedDomainTitle &&
            (/\bLet\s+me\s+define\s+my\s+own\s+custom\s+Topic\s+titles\b/i.test(text) ||
              OUTLINE_PHASE_2B_ACCEPTANCE_RE.test(text))
          );
        }
        if (msg.role === 'assistant') {
          const promptUnit = (msg as { phase3TopicsPromptForReport?: EngineOutlinePhase2BReport | null })
            .phase3TopicsPromptForReport;
          if (promptUnit) {
            return matchesFocusedDomain(promptUnit.unitTitle);
          }
        }
        return false;
      }));
  if (!hasDomainPhase3Already && !hasConfirmedPhase2StructurePrompt && isOutlinePhaseRefinementRequest(options?.latestUserPrompt, '3')) {
    return false;
  }
  if (options !== undefined && !hasDomainPhase3Already && !hasConfirmedPhase2StructurePrompt) {
    return false;
  }
  return true;
}

const OUTLINE_PHASE_2B_ACCEPTANCE_RE =
  /\bConfirmed\s+Course\s+Structure\b|\b(?:proceed|move|continue|advance|go)\b[\s\S]*\bphase\s*3\b|\b(?:agree|go)\s+with\s+(?:the\s+|your\s+)?(?:ai\s+)?suggestion\b|\blooks?\s+good\b[\s\S]*\b(?:proceed|continue|move|advance|next)\b|\bapprove[d]?\b[\s\S]*\b(?:phase\s*2b?|structure|chapters?|unit)\b/i;

const OUTLINE_PHASE_3_ACCEPTANCE_RE =
  /\bConfirmed\s+Chapter\s+(?:Pedagogical\s+)?Contents\b|\b(?:proceed|move|continue|advance|go)\b[\s\S]*\bphase\s*4\b|\b(?:agree|go)\s+with\s+(?:the\s+|your\s+)?(?:ai\s+)?suggestion\b|\blooks?\s+good\b[\s\S]*\b(?:proceed|continue|move|advance|next)\b|\bapprove[d]?\b[\s\S]*\b(?:phase\s*3|chapter\s+contents?|topics?|objectives?)\b/i;

const OUTLINE_PHASE_4_ACCEPTANCE_RE =
  /\bConfirmed\s+(?:Content\s+Mapping|Mapped\s+Contents|Mapping\s+Contents)\b|\b(?:proceed|move|continue|advance|go)\b[\s\S]*\bphase\s*5\b|\b(?:agree|go)\s+with\s+(?:the\s+|your\s+)?(?:ai\s+)?suggestion\b|\blooks?\s+good\b[\s\S]*\b(?:proceed|continue|move|advance|next)\b|\bapprove[d]?\b[\s\S]*\b(?:phase\s*4|mapping|headers?)\b/i;

const OUTLINE_PHASE_5_ACCEPTANCE_RE =
  /\bConfirmed\s+(?:Segmentation|Segments|Scene\s+Segmentation)\b|\b(?:proceed|move|continue|advance|go)\b[\s\S]*\bphase\s*6\b|\bcompile\b[\s\S]*\bphase\s*6\b|\b(?:agree|go)\s+with\s+(?:the\s+|your\s+)?(?:ai\s+)?suggestion\b|\blooks?\s+good\b[\s\S]*\b(?:proceed|continue|move|advance|next|compile)\b|\bapprove[d]?\b[\s\S]*\b(?:phase\s*5|segmentation|segments?)\b/i;

export function hasCompletedOutlinePhase3(
  history: ReadonlyArray<{
    role: string;
    text: string;
    phase3Report?: EngineOutlinePhase3Report | null;
    phase4Report?: EngineOutlinePhase4Report | null;
  }>,
  phase2BCompleted: boolean,
  options?: { focusedDomainTitle?: string; latestUserPrompt?: string },
): boolean {
  if (!phase2BCompleted) return false;
  const focusedDomainTitle = options?.focusedDomainTitle;
  const matchesFocusedDomain = createFocusedOutlineDomainMatcher(history, focusedDomainTitle);
  const hasDomainPhase3 = history.some(
    msg =>
      msg.role === 'assistant' &&
      ((Boolean(
        msg.phase3Report &&
          Array.isArray(msg.phase3Report.chapters) &&
          msg.phase3Report.chapters.length > 0 &&
          matchesFocusedDomain(msg.phase3Report.unitTitle),
      )) ||
        (!focusedDomainTitle && PHASE_3_ANALYSIS_PRESENTED_RE.test(String(msg.text ?? '')))),
  );
  if (!hasDomainPhase3) return false;

  const hasDomainPhase4Already = history.some(
    msg =>
      msg.role === 'assistant' &&
      Boolean(
        msg.phase4Report &&
          Array.isArray(msg.phase4Report.chapters) &&
          msg.phase4Report.chapters.length > 0 &&
          matchesFocusedDomain(msg.phase4Report.unitTitle),
      ),
  );
  const hasConfirmedPhase3ContentsPrompt =
    !/\bstay\s+in\s+phase\s*3\b|\bin\s+phase\s*3\b/i.test(String(options?.latestUserPrompt ?? '')) &&
    (OUTLINE_PHASE_3_ACCEPTANCE_RE.test(String(options?.latestUserPrompt ?? '').trim()) ||
      history.some(msg => {
        if (msg.role === 'user') {
          const text = String(msg.text ?? '');
          const m = text.match(
            /\bConfirmed\s+Chapter\s+(?:Pedagogical\s+)?Contents\s+for(?:\s+Unit)?\s+(?:"([^"]+)"|([^\n.]+?)(?=\s*\(|\s*\.|$))/i,
          );
          const candidate = (m?.[1] || m?.[2] || '').trim();
          if (candidate) {
            return matchesFocusedDomain(candidate);
          }
          return !focusedDomainTitle && OUTLINE_PHASE_3_ACCEPTANCE_RE.test(text);
        }
        return false;
      }));
  if (isOutlinePhaseRefinementRequest(options?.latestUserPrompt, '4')) {
    return Boolean(hasDomainPhase4Already);
  }
  if (options !== undefined && !hasDomainPhase4Already && !hasConfirmedPhase3ContentsPrompt) {
    return false;
  }
  return true;
}

export function isOutlinePhase4ReportComplete(
  report: EngineOutlinePhase4Report | null | undefined,
): boolean {
  if (!report || !Array.isArray(report.chapters) || report.chapters.length === 0) return false;
  if (report.progress && report.progress.status !== 'completed') return false;
  const allTopics = report.chapters.flatMap(ch => (Array.isArray(ch.topics) ? ch.topics : []));
  if (allTopics.length === 0) return false;
  return allTopics.every(isOutlinePhase4TopicComplete);
}

export function buildOutlinePhase4TopicTargets(
  phase3Report: EngineOutlinePhase3Report,
): EngineOutlinePhase4TopicTarget[] {
  const targets: EngineOutlinePhase4TopicTarget[] = [];
  phase3Report.chapters.forEach((ch, cIdx) => {
    ch.topics.forEach((tp, tIdx) => {
      targets.push({
        chapterIndex: cIdx,
        topicIndex: tIdx,
        chapterId: ch.id || `chapter-${cIdx + 1}`,
        chapterTitle: ch.chapter,
        ...(ch.existingChapterId ? { existingChapterId: ch.existingChapterId } : {}),
        topicId: tp.id || `topic-${cIdx + 1}-${tIdx + 1}`,
        topicTitle: tp.title,
        ...(tp.existingTopicId ? { existingTopicId: tp.existingTopicId } : {}),
        sourceType: tp.sourceType,
        ...(tp.coordinates && tp.coordinates.length > 0 ? { coordinates: tp.coordinates } : {}),
        ...(tp.scopeNote ? { scopeNote: tp.scopeNote } : {}),
        ...(tp.alignedObjectives && tp.alignedObjectives.length > 0
          ? { alignedObjectives: tp.alignedObjectives }
          : {}),
      });
    });
  });
  return targets;
}

function consolidatePlannedSegmentsByContentLength(
  segments: ReadonlyArray<EngineOutlinePhase4PlannedSegment>,
  topic: EngineOutlinePhase4Topic,
): EngineOutlinePhase4PlannedSegment[] {
  const capped = segments.slice(0, 3).map(seg => ({ ...seg }));
  if (capped.length <= 1) return capped;

  const totalContent = (topic.headers ?? [])
    .map(h => String(h.content ?? '').trim())
    .filter(Boolean)
    .join('\n\n');
  const wordCount = totalContent ? totalContent.split(/\s+/).filter(Boolean).length : 0;
  const paragraphCount = totalContent
    ? totalContent
        .split(/\n\s*\n/)
        .map(p => p.trim())
        .filter(Boolean).length
    : 0;

  // Each segment must be a substantial teachable part. If the mapped content is short enough
  // to be taught together as one part (e.g. < 80 words, or a single compact paragraph < 100 words),
  // keep 2 micro-objectives together as 1 segment instead of splitting into 2.
  const maxTeachableSegments =
    wordCount === 0
      ? 3
      : wordCount < 80 || (paragraphCount <= 1 && wordCount < 100)
        ? 1
        : wordCount < 140 && paragraphCount <= 2
          ? 2
          : 3;

  const result = [...capped];
  while (result.length > maxTeachableSegments) {
    const last = result.pop()!;
    const prev = result.pop()!;
    const mergedTitle = prev.title.toLowerCase().includes(last.title.toLowerCase())
      ? prev.title
      : `${prev.title} & ${last.title}`;
    const mergedSourceHeaderIds = Array.from(
      new Set([...(prev.sourceHeaderIds ?? []), ...(last.sourceHeaderIds ?? [])]),
    );
    const mergedAnalysis = [prev.analysis?.trim(), last.analysis?.trim()]
      .filter(Boolean)
      .join(' ')
      .trim();
    result.push({
      id: prev.id,
      title: mergedTitle,
      ...(prev.existingSegmentId || last.existingSegmentId
        ? { existingSegmentId: prev.existingSegmentId ?? last.existingSegmentId }
        : {}),
      ...(mergedSourceHeaderIds.length > 0 ? { sourceHeaderIds: mergedSourceHeaderIds } : {}),
      analysis:
        mergedAnalysis ||
        `Teach "${mergedTitle}" together as a single cohesive part covering the mapped content of "${topic.title}".`,
    });
  }
  return result;
}

export function resolveTopicPlannedSegments(
  topic: EngineOutlinePhase4Topic,
  chapterIndex = 0,
  topicIndex = 0,
): EngineOutlinePhase4PlannedSegment[] {
  if (Array.isArray(topic.plannedSegments) && topic.plannedSegments.length > 0) {
    const sanitizedPlanned = topic.plannedSegments.map(seg => {
      const rawTitle = String(seg.title ?? '').trim();
      const shouldRefine =
        !seg.userSpecified ||
        /^Aligned to Objective\b/i.test(seg.analysis ?? '') ||
        needsObjectiveSegmentTitleRefinement(rawTitle);
      const refinedTitle = shouldRefine
        ? needsObjectiveSegmentTitleRefinement(rawTitle)
          ? refineObjectiveStatementToSegmentTitle(rawTitle, topic.title)
          : normalizeTitleToGradeAppropriateWords(rawTitle) || rawTitle
        : rawTitle;
      return {
        ...seg,
        title: refinedTitle,
      };
    });
    if (topic.plannedSegments.some(seg => seg.userSpecified)) {
      return sanitizedPlanned.slice(0, 3);
    }
    return consolidatePlannedSegmentsByContentLength(sanitizedPlanned, topic);
  }
  if (!Array.isArray(topic.headers) || topic.headers.length === 0) {
    return [];
  }
  const topicCoords = Array.from(
    new Set(topic.headers.flatMap(h => h.coordinates ?? (h.id?.includes(':') ? [h.id] : []))),
  );
  if (Array.isArray(topic.sections) && topic.sections.length > 0) {
    const fromSections = topic.sections.slice(0, 3).map((sec, sIdx) => ({
      id: `segment-${chapterIndex + 1}-${topicIndex + 1}-${sIdx + 1}`,
      title: sec.title,
      ...(topicCoords.length > 0 ? { sourceHeaderIds: topicCoords } : {}),
      analysis:
        sec.items && sec.items.length > 0
          ? `Focus on ${sec.title}: ${sec.items.join('; ')}.`
          : `Split the mapped content of "${topic.title}" covering ${sec.title} so the teaching sequence flows naturally.`,
    }));
    return consolidatePlannedSegmentsByContentLength(fromSections, topic);
  }
  const fromHeaders = topic.headers.slice(0, 3).map((hdr, sIdx) => ({
    id: `segment-${chapterIndex + 1}-${topicIndex + 1}-${sIdx + 1}`,
    title: hdr.title,
    ...(hdr.coordinates?.length
      ? { sourceHeaderIds: hdr.coordinates }
      : hdr.id
        ? { sourceHeaderIds: [hdr.id] }
        : {}),
    analysis:
      hdr.commentParts?.concept ||
      `Split the mapped content of "${topic.title}" corresponding to "${hdr.title}" for a coherent teaching flow.`,
  }));
  return consolidatePlannedSegmentsByContentLength(fromHeaders, topic);
}

export function buildOutlinePhase4Tasks(
  chapters: ReadonlyArray<EngineOutlinePhase4Chapter>,
  options?: {
    activeTopicKey?: string;
    pausedTopicKey?: string;
    pausedError?: string;
  },
): EngineOutlinePhase4TaskItem[] {
  const tasks: EngineOutlinePhase4TaskItem[] = [];
  chapters.forEach((ch, cIdx) => {
    ch.topics.forEach((tp, tIdx) => {
      const key = `${cIdx}:${tIdx}`;
      const incompleteReason = getOutlinePhase4TopicIncompleteReason(tp);
      const isComplete = !incompleteReason;
      const plannedCount = isComplete ? resolveTopicPlannedSegments(tp, cIdx, tIdx).length : 0;
      const isPaused = options?.pausedTopicKey === key;
      const isRunning = !isPaused && options?.activeTopicKey === key;
      const status: EngineOutlinePhase4TaskItem['status'] = isPaused
        ? 'paused'
        : isRunning
          ? 'running'
          : isComplete
            ? 'completed'
            : tp.headers.length > 0
              ? 'paused'
              : 'pending';
      tasks.push({
        key,
        chapterIndex: cIdx,
        topicIndex: tIdx,
        chapterId: ch.id,
        topicId: tp.id,
        chapterTitle: ch.chapter,
        topicTitle: tp.title,
        status,
        ...(isComplete ? { headersCount: tp.headers.length, segmentsCount: plannedCount } : {}),
        ...(isPaused && options?.pausedError
          ? { error: options.pausedError }
          : status === 'paused' && incompleteReason
            ? { error: incompleteReason }
            : {}),
      });
    });
  });
  return tasks;
}

export function resolveOutlinePhase4RetryTarget(
  targets: ReadonlyArray<EngineOutlinePhase4TopicTarget>,
  identity: {
    chapterId?: string;
    topicId?: string;
    taskKey?: string;
  },
): EngineOutlinePhase4TopicTarget | null {
  const chapterId = identity.chapterId?.trim().toLowerCase();
  const topicId = identity.topicId?.trim().toLowerCase();
  const stableMatches =
    chapterId && topicId
      ? targets.filter(
          target =>
            target.chapterId.trim().toLowerCase() === chapterId &&
            target.topicId.trim().toLowerCase() === topicId,
        )
      : [];
  if (stableMatches.length === 1) return stableMatches[0];
  if (chapterId || topicId) return null;
  const positionalMatches = targets.filter(
    target => `${target.chapterIndex}:${target.topicIndex}` === identity.taskKey,
  );
  return positionalMatches.length === 1 ? positionalMatches[0] : null;
}

export function acquireOutlineTaskRetryLock(
  lock: { current: string | null },
  retryKey: string,
): boolean {
  if (lock.current) return false;
  lock.current = retryKey;
  return true;
}

export function releaseOutlineTaskRetryLock(
  lock: { current: string | null },
  retryKey: string,
): void {
  if (lock.current === retryKey) lock.current = null;
}

export function createOutlinePhase4SkeletonReport(
  phase3Report: EngineOutlinePhase3Report,
  existingPhase4Report?: EngineOutlinePhase4Report | null,
): EngineOutlinePhase4Report {
  const isProvisionalPhase3TopicId = (id?: string) =>
    /^topic[-_]?\d+(?:[-_.]\d+)*$/i.test(String(id ?? '').trim());
  const chapters: EngineOutlinePhase4Chapter[] = phase3Report.chapters.map((ch, cIdx) => {
    const existingCh = existingPhase4Report?.chapters.find(
      ec =>
        (ec.id && ch.id && ec.id.toLowerCase() === ch.id.toLowerCase()) ||
        (ec.existingChapterId &&
          ch.existingChapterId &&
          ec.existingChapterId.toLowerCase() === ch.existingChapterId.toLowerCase()) ||
        ec.chapter.trim().toLowerCase() === ch.chapter.trim().toLowerCase(),
    );
    const topics: EngineOutlinePhase4Topic[] = ch.topics.map((tp, tIdx) => {
      const normP3TopicTitle = normalizeOutlineTitle(tp.title);
      const existingTp = existingCh?.topics.find(
        et => {
          if (
            et.existingTopicId &&
            tp.existingTopicId &&
            et.existingTopicId.toLowerCase() === tp.existingTopicId.toLowerCase()
          ) {
            return normalizeOutlineTitle(et.title) === normP3TopicTitle;
          }
          if (normalizeOutlineTitle(et.title) === normP3TopicTitle) {
            return true;
          }
          if (
            et.id &&
            tp.id &&
            !isProvisionalPhase3TopicId(tp.id) &&
            !isProvisionalPhase3TopicId(et.id) &&
            et.id.toLowerCase() === tp.id.toLowerCase()
          ) {
            return true;
          }
          return false;
        },
      );
      return {
        id: tp.id || `topic-${cIdx + 1}-${tIdx + 1}`,
        title: tp.title,
        ...(tp.existingTopicId ? { existingTopicId: tp.existingTopicId } : {}),
        ...(tp.alignedObjectives && tp.alignedObjectives.length > 0
          ? { alignedObjectives: tp.alignedObjectives }
          : {}),
        ...(existingTp?.summary ? { summary: existingTp.summary } : {}),
        ...(existingTp?.sections ? { sections: existingTp.sections } : {}),
        headers: existingTp?.headers && existingTp.headers.length > 0 ? existingTp.headers : [],
        ...(existingTp?.plannedSegments && existingTp.plannedSegments.length > 0
          ? { plannedSegments: existingTp.plannedSegments.slice(0, 3) }
          : {}),
      };
    });
    return {
      id: ch.id || `chapter-${cIdx + 1}`,
      chapter: ch.chapter,
      ...(ch.existingChapterId ? { existingChapterId: ch.existingChapterId } : {}),
      ...(existingCh?.summary || ch.summary ? { summary: existingCh?.summary || ch.summary } : {}),
      ...(existingCh?.sections || ch.sections ? { sections: existingCh?.sections || ch.sections } : {}),
      topics,
    };
  });

  const allTopics = chapters.flatMap(c => c.topics);
  const completedTopics = allTopics.filter(isOutlinePhase4TopicComplete).length;
  const totalTopics = allTopics.length;
  const totalHeaders = allTopics.reduce((acc, t) => acc + t.headers.length, 0);
  const status: EngineOutlinePhase4Progress['status'] =
    totalTopics > 0 && completedTopics >= totalTopics ? 'completed' : 'running';
  const firstPending = buildOutlinePhase4Tasks(chapters).find(t => t.status === 'pending');

  return {
    unitId: phase3Report.unitId,
    unitTitle: phase3Report.unitTitle,
    ...(phase3Report.isExistingUnit ? { isExistingUnit: true } : {}),
    summary: [
      status === 'completed'
        ? `Mapped ${totalHeaders} textbook/synthesized section(s) across ${chapters.length} Chapter(s) and ${totalTopics} Topic(s) with source-language content and English downstream-AI generation directives.`
        : `Mapping contents for Unit "${phase3Report.unitTitle}": ${completedTopics} of ${totalTopics} topic(s) mapped (${totalHeaders} header(s) so far).`,
    ],
    chapters,
    progress: {
      status,
      completedTopics,
      totalTopics,
      ...(firstPending ? { activeTopicKey: firstPending.key } : {}),
      tasks: buildOutlinePhase4Tasks(chapters, {
        activeTopicKey: firstPending?.key,
      }),
    },
  };
}

export function mergeOutlinePhase4TopicIntoReport(
  baseReport: EngineOutlinePhase4Report,
  target: EngineOutlinePhase4TopicTarget,
  incomingReport: EngineOutlinePhase4Report,
  nextStatus: EngineOutlinePhase4Progress['status'] = 'running',
  options?: {
    targetTopicKeys?: string[];
    activeTopicKey?: string;
    lastError?: string;
    matchedSourceSections?: ReadonlyArray<MatchedMarkedDocumentHeaderSection>;
    /** Live mapping must supply actual source passages for textbook/upgrade headers. */
    requireSourceEvidence?: boolean;
  },
): EngineOutlinePhase4Report {
  const incomingChapters = incomingReport.chapters;
  const incomingChapter =
    incomingChapters.find(
      c =>
        (c.id && c.id.toLowerCase() === target.chapterId.toLowerCase()) ||
        c.chapter.trim().toLowerCase() === target.chapterTitle.trim().toLowerCase(),
    ) ?? incomingChapters[0];
  const incomingTopics = incomingChapter?.topics ?? incomingChapters.flatMap(c => c.topics);
  const rawIncomingTopic =
    incomingTopics.find(
      t =>
        (t.id && t.id.toLowerCase() === target.topicId.toLowerCase()) ||
        t.title.trim().toLowerCase() === target.topicTitle.trim().toLowerCase(),
    ) ?? incomingTopics[0];
  const incomingTopic =
    rawIncomingTopic && options?.matchedSourceSections && options.matchedSourceSections.length > 0
      ? anchorPhase4TopicHeadersToMarkedSource(rawIncomingTopic, options.matchedSourceSections, {
          rejectUnrefined: options.requireSourceEvidence,
        })
      : rawIncomingTopic;

  if (options?.requireSourceEvidence) {
    const incompleteReason = getOutlinePhase4TopicIncompleteReason(incomingTopic);
    if (incompleteReason) throw new Error(incompleteReason);
    const headers = incomingTopic!.headers;
    const suppliedSourceIds = new Set(
      (options.matchedSourceSections ?? [])
        .filter(section => (section.cleanedContent || section.rawContent).trim())
        .map(section => section.id),
    );
    const hasCurrentSourceMatch = (header: EngineOutlinePhase4Header) =>
      Boolean(header.sourceMatchId && suppliedSourceIds.has(header.sourceMatchId));
    if (
      (target.sourceType !== 'synthesized' && !headers.some(hasCurrentSourceMatch)) ||
      headers.some(h => h.sourceType !== 'synthesized' && !hasCurrentSourceMatch(h))
    ) {
      throw new Error('Textbook content could not be matched to a supplied source passage. Check the marked document and retry this topic.');
    }
  }

  const chapters = baseReport.chapters.map((ch, cIdx) => {
    if (cIdx !== target.chapterIndex) return ch;
    const updatedTopics = ch.topics.map((tp, tIdx) => {
      if (tIdx !== target.topicIndex || !incomingTopic) return tp;
      const resolvedPlannedSegments = resolveTopicPlannedSegments(incomingTopic, cIdx, tIdx).slice(0, 3);
      const rawTopicSections: EngineOutlineCardSection[] | undefined =
        incomingTopic.sections && incomingTopic.sections.length > 0
          ? incomingTopic.sections
          : incomingTopic.headers.length > 0
            ? incomingTopic.headers.map(h => ({
                title: h.title,
                ...(h.commentParts?.concept ? { items: [h.commentParts.concept] } : {}),
              }))
            : tp.sections;
      const mergedSections = ensureMinimumTwoSubdomainSections(
        tp.title,
        rawTopicSections,
        incomingTopic.headers[0]?.content || incomingTopic.summary || tp.summary,
      );
      return {
        ...tp,
        id: tp.id,
        title: tp.title,
        ...(incomingTopic.summary ? { summary: incomingTopic.summary } : {}),
        sections: mergedSections,
        headers: incomingTopic.headers,
        ...(resolvedPlannedSegments.length > 0 ? { plannedSegments: resolvedPlannedSegments } : {}),
      };
    });
    const chapterSections: EngineOutlineCardSection[] = updatedTopics.map(t => ({
      title: t.title,
      ...(t.headers.length > 0 ? { items: t.headers.map(h => h.title) } : {}),
    }));
    return {
      ...ch,
      ...(incomingChapter?.summary ? { summary: incomingChapter.summary } : {}),
      sections: ensureMinimumTwoSubdomainSections(
        ch.chapter,
        incomingChapter?.sections && incomingChapter.sections.length > 0
          ? incomingChapter.sections
          : chapterSections,
        incomingChapter?.summary || ch.summary,
      ),
      topics: updatedTopics,
    };
  });

  const allTopics = chapters.flatMap(c => c.topics);
  const completedTopics = allTopics.filter(isOutlinePhase4TopicComplete).length;
  const totalTopics = allTopics.length;
  const totalHeaders = allTopics.reduce((acc, t) => acc + t.headers.length, 0);
  const effectiveStatus: EngineOutlinePhase4Progress['status'] =
    nextStatus === 'paused'
      ? 'paused'
      : totalTopics > 0 &&
          completedTopics >= totalTopics &&
          !options?.targetTopicKeys?.length
        ? 'completed'
        : !options?.targetTopicKeys?.length
          ? 'paused'
          : 'running';
  const nextActiveKey =
    effectiveStatus === 'running'
      ? options?.activeTopicKey ?? options?.targetTopicKeys?.[0]
      : undefined;

  const summary =
    effectiveStatus === 'completed'
      ? [
          `Mapped ${totalHeaders} textbook/synthesized section(s) across ${chapters.length} Chapter(s) and ${totalTopics} Topic(s) with source-language content and English downstream-AI generation directives.`,
          ...incomingReport.summary.filter(
            s => !/^Mapped \d+ textbook\/synthesized section/i.test(s),
          ),
        ].slice(0, 3)
      : [
          `Mapped ${completedTopics} of ${totalTopics} topic(s) across ${chapters.length} Chapter(s) (${totalHeaders} header(s) mapped so far).`,
        ];

  return {
    ...baseReport,
    summary,
    chapters,
    progress: {
      status: effectiveStatus,
      completedTopics,
      totalTopics,
      ...(options?.targetTopicKeys && options.targetTopicKeys.length > 0
        ? { targetTopicKeys: options.targetTopicKeys }
        : {}),
      ...(nextActiveKey ? { activeTopicKey: nextActiveKey } : {}),
      ...(options?.lastError ? { lastError: options.lastError } : {}),
      tasks: buildOutlinePhase4Tasks(chapters, {
        activeTopicKey: nextActiveKey,
      }),
    },
  };
}

export function resolvePhase4RefinementTopicTargets(
  userPrompt: string,
  phase3Report: EngineOutlinePhase3Report,
): EngineOutlinePhase4TopicTarget[] {
  const allTargets = buildOutlinePhase4TopicTargets(phase3Report);
  const cleaned = String(userPrompt ?? '').trim();
  if (!cleaned || allTargets.length === 0) return allTargets;
  const lower = cleaned.toLowerCase();

  // Check for explicit numeric Topic references like "Topic 1.2", "topic 2.1", "1.2"
  const matchedIndices = new Set<string>();
  for (const target of allTargets) {
    const key = `${target.chapterIndex}:${target.topicIndex}`;
    const numCode = `${target.chapterIndex + 1}.${target.topicIndex + 1}`;
    const topicNumRe = new RegExp(`\\b(?:topic\\s*)?${target.chapterIndex + 1}\\.${target.topicIndex + 1}\\b`, 'i');
    if (topicNumRe.test(cleaned)) {
      matchedIndices.add(key);
      continue;
    }
    if (target.topicId && lower.includes(target.topicId.toLowerCase())) {
      matchedIndices.add(key);
      continue;
    }
    const normTopicTitle = normalizeOutlineTitle(target.topicTitle);
    if (normTopicTitle.length >= 4 && normalizeOutlineTitle(cleaned).includes(normTopicTitle)) {
      matchedIndices.add(key);
      continue;
    }
    const topicTokens = tokenizeDomainWords(target.topicTitle).filter(tok => tok.length >= 4);
    if (topicTokens.length >= 2) {
      const promptTokens = new Set(tokenizeDomainWords(cleaned));
      const overlap = topicTokens.filter(tok => promptTokens.has(tok)).length;
      if (overlap >= Math.ceil(topicTokens.length * 0.6)) {
        matchedIndices.add(key);
        continue;
      }
    }
    void numCode;
  }

  if (matchedIndices.size > 0) {
    return allTargets.filter(t => matchedIndices.has(`${t.chapterIndex}:${t.topicIndex}`));
  }

  // Otherwise check if specific Chapter(s) were referenced ("Chapter 2", "Ch 1", or chapter title)
  const matchedChapters = new Set<number>();
  phase3Report.chapters.forEach((ch, cIdx) => {
    const chNumRe = new RegExp(`\\b(?:chapter|ch\\.?)[\\s#-]*${cIdx + 1}\\b`, 'i');
    if (chNumRe.test(cleaned)) {
      matchedChapters.add(cIdx);
      return;
    }
    const normChTitle = normalizeOutlineTitle(ch.chapter);
    if (normChTitle.length >= 4 && normalizeOutlineTitle(cleaned).includes(normChTitle)) {
      matchedChapters.add(cIdx);
      return;
    }
    const chTokens = tokenizeDomainWords(ch.chapter).filter(tok => tok.length >= 4);
    if (chTokens.length >= 2) {
      const promptTokens = new Set(tokenizeDomainWords(cleaned));
      const overlap = chTokens.filter(tok => promptTokens.has(tok)).length;
      if (overlap >= Math.ceil(chTokens.length * 0.6)) {
        matchedChapters.add(cIdx);
      }
    }
  });

  if (matchedChapters.size > 0) {
    return allTargets.filter(t => matchedChapters.has(t.chapterIndex));
  }

  return allTargets;
}

export function isOutlinePhase5SegmentComplete(
  seg: EngineOutlinePhase5Segment | null | undefined,
): boolean {
  if (!seg) return false;
  if (seg.hasScreenAndScript === false) return false;
  return Boolean(seg.content?.trim() && seg.comment?.trim());
}

export function isOutlinePhase5ReportComplete(
  report: EngineOutlinePhase5Report | null | undefined,
): boolean {
  if (!report || !Array.isArray(report.chapters) || report.chapters.length === 0) return false;
  if (report.progress && report.progress.status !== 'completed') return false;
  const allTopics = report.chapters.flatMap(ch => (Array.isArray(ch.topics) ? ch.topics : []));
  if (allTopics.length === 0) return false;
  return allTopics.every(
    tp =>
      Array.isArray(tp.segments) &&
      tp.segments.length > 0 &&
      tp.segments.every(seg => isOutlinePhase5SegmentComplete(seg)),
  );
}

export function applyPhase5SegmentModeToPhase4Report(
  phase4Report: EngineOutlinePhase4Report,
  userPrompt?: string,
  phase3Report?: EngineOutlinePhase3Report | null,
): EngineOutlinePhase4Report {
  const cleaned = String(userPrompt ?? '').trim();
  if (!cleaned) return phase4Report;

  // Option B (Objectives): Use the aligned Objectives of each Topic as the Segment titles
  if (
    /\bselectPhase5Mode:objectives\b|\buse\s+(?:the\s+)?aligned\s+objectives?\s+(?:of\s+each\s+topic\s+|under\s+each\s+topic\s+)?as\s+(?:its\s+|the\s+)?segment(?:\s+titles)?\b|\baligned\s+objectives\s+of\s+each\s+topic\s+as\s+(?:the\s+)?segment\s+titles\b/i.test(
      cleaned,
    )
  ) {
    return {
      ...phase4Report,
      chapters: phase4Report.chapters.map((ch, cIdx) => {
        const p3Chapter =
          phase3Report?.chapters?.find(
            c =>
              (c.id && ch.id && c.id.toLowerCase() === ch.id.toLowerCase()) ||
              (c.existingChapterId &&
                ch.existingChapterId &&
                c.existingChapterId.toLowerCase() === ch.existingChapterId.toLowerCase()) ||
              c.chapter.trim().toLowerCase() === ch.chapter.trim().toLowerCase(),
          ) ?? phase3Report?.chapters?.[cIdx];
        const p3Topics = p3Chapter?.topics ?? [];
        const objectiveUsageCount = new Map<number, number>();
        ch.topics.forEach((tp, tIdx) => {
          const p3Tp =
            p3Topics.find(
              pt =>
                (pt.id && tp.id && pt.id.toLowerCase() === tp.id.toLowerCase()) ||
                pt.title.trim().toLowerCase() === tp.title.trim().toLowerCase(),
            ) ?? p3Topics[tIdx];
          const objs =
            tp.alignedObjectives && tp.alignedObjectives.length > 0
              ? tp.alignedObjectives
              : p3Tp?.alignedObjectives && p3Tp.alignedObjectives.length > 0
                ? p3Tp.alignedObjectives
                : ch.topics.length === 2
                  ? tIdx === 0
                    ? [1, 2]
                    : [3, 4]
                  : [Math.min(4, tIdx + 1)];
          for (const objNum of objs) {
            objectiveUsageCount.set(objNum, (objectiveUsageCount.get(objNum) ?? 0) + 1);
          }
        });

        return {
          ...ch,
          topics: ch.topics.map((tp, tIdx) => {
            const topicCoords = Array.from(
              new Set(
                (tp.headers ?? []).flatMap(h => h.coordinates ?? (h.id?.includes(':') ? [h.id] : [])),
              ),
            );
            const p3Tp =
              p3Topics.find(
                pt =>
                  (pt.id && tp.id && pt.id.toLowerCase() === tp.id.toLowerCase()) ||
                  pt.title.trim().toLowerCase() === tp.title.trim().toLowerCase(),
              ) ?? p3Topics[tIdx];
            const rawAligned =
              tp.alignedObjectives && tp.alignedObjectives.length > 0
                ? tp.alignedObjectives
                : p3Tp?.alignedObjectives && p3Tp.alignedObjectives.length > 0
                  ? p3Tp.alignedObjectives
                  : ch.topics.length === 2
                    ? tIdx === 0
                      ? [1, 2]
                      : [3, 4]
                    : ch.topics.length === 3
                      ? tIdx === 0
                        ? [1]
                        : tIdx === 1
                          ? [2]
                          : [3, 4]
                      : [Math.min(4, tIdx + 1)];
            const objGroups: number[][] =
              rawAligned.length <= 3
                ? rawAligned.map(n => [n])
                : [[rawAligned[0]], [rawAligned[1]], rawAligned.slice(2)];

            const fromObjectives: EngineOutlinePhase4PlannedSegment[] = objGroups
              .slice(0, 3)
              .map((group, sIdx) => {
                const primaryIdx = group[0];
                const isShared = (objectiveUsageCount.get(primaryIdx) ?? 0) > 1;
                const rawObjText =
                  p3Chapter?.objectives?.[primaryIdx - 1] ||
                  (primaryIdx === 1
                    ? `You will be able to identify and define the foundational concepts of ${tp.title}.`
                    : primaryIdx === 2
                      ? `You will be able to explain and apply the core relationships in ${tp.title}.`
                      : primaryIdx === 3
                        ? `You will be able to analyze contextual scenarios involving ${tp.title}.`
                        : `You will be able to evaluate and synthesize solutions for ${tp.title}.`);
                const segTitle = refineObjectiveStatementToSegmentTitle(
                  rawObjText,
                  tp.title,
                  isShared,
                );
                const allGroupObjTexts = group
                  .map(n => p3Chapter?.objectives?.[n - 1] || rawObjText)
                  .join(' ');
                return {
                  id: `segment-${cIdx + 1}-${tIdx + 1}-${sIdx + 1}`,
                  title: segTitle,
                  userSpecified: true,
                  ...(topicCoords.length > 0 ? { sourceHeaderIds: topicCoords } : {}),
                  analysis: `Aligned to Objective ${group.join(' & ')} ("${allGroupObjTexts}"): extract and refine the portion of Topic "${tp.title}"'s mapped content that directly teaches "${segTitle}", and author an English downstream-AI directive assessing this objective.`,
                };
              });
            return {
              ...tp,
              ...(rawAligned.length > 0 ? { alignedObjectives: rawAligned } : {}),
              ...(fromObjectives.length > 0 ? { plannedSegments: fromObjectives } : {}),
            };
          }),
        };
      }),
    };
  }

  // Option C (Sections): Use the Sections under each Topic as the Segment titles
  if (
    /\buse\s+(?:the\s+)?(?:topic\s+)?sections\s+under\s+(?:each\s+|the\s+)?topics?\s+as\s+(?:the\s+)?segment\s+titles\b/i.test(
      cleaned,
    )
  ) {
    return {
      ...phase4Report,
      chapters: phase4Report.chapters.map((ch, cIdx) => ({
        ...ch,
        topics: ch.topics.map((tp, tIdx) => {
          const topicCoords = Array.from(
            new Set((tp.headers ?? []).flatMap(h => h.coordinates ?? (h.id?.includes(':') ? [h.id] : []))),
          );
          const rawSections =
            tp.sections && tp.sections.length > 0
              ? tp.sections.filter(sec => String(sec.title ?? '').trim())
              : (tp.headers ?? []).map(h => ({
                  title: h.title,
                  ...(h.commentParts?.concept ? { items: [h.commentParts.concept] } : {}),
                }));
          const fromSections: EngineOutlinePhase4PlannedSegment[] = rawSections.slice(0, 3).map((sec, sIdx) => ({
            id: `segment-${cIdx + 1}-${tIdx + 1}-${sIdx + 1}`,
            title: sec.title.trim(),
            userSpecified: true,
            ...(topicCoords.length > 0 ? { sourceHeaderIds: topicCoords } : {}),
            analysis:
              sec.items && sec.items.length > 0
                ? `Split and present the mapped content of "${tp.title}" covering section "${sec.title.trim()}" (${sec.items.join('; ')}).`
                : `Split and present the mapped content of "${tp.title}" corresponding to section "${sec.title.trim()}" for a coherent teaching flow.`,
          }));
          return {
            ...tp,
            ...(fromSections.length > 0 ? { plannedSegments: fromSections } : {}),
          };
        }),
      })),
    };
  }

  // Option C: Use the mapped Source Headings under each Topic as the Segment titles
  if (/\buse\s+(?:the\s+)?mapped\s+source\s+headings\s+under\s+each\s+topic\s+as\s+(?:the\s+)?segment\s+titles\b/i.test(cleaned)) {
    return {
      ...phase4Report,
      chapters: phase4Report.chapters.map((ch, cIdx) => ({
        ...ch,
        topics: ch.topics.map((tp, tIdx) => {
          const fromHeaders: EngineOutlinePhase4PlannedSegment[] = (tp.headers ?? []).slice(0, 3).map((hdr, sIdx) => ({
            id: `segment-${cIdx + 1}-${tIdx + 1}-${sIdx + 1}`,
            title: hdr.title,
            userSpecified: true,
            ...(hdr.coordinates?.length
              ? { sourceHeaderIds: hdr.coordinates }
              : hdr.id
                ? { sourceHeaderIds: [hdr.id] }
                : {}),
            analysis:
              hdr.commentParts?.concept ||
              `Split the mapped content of "${tp.title}" corresponding to "${hdr.title}" for a coherent teaching flow.`,
          }));
          return {
            ...tp,
            ...(fromHeaders.length > 0 ? { plannedSegments: fromHeaders } : {}),
          };
        }),
      })),
    };
  }

  // Option C / Custom user-entered Segment titles
  // Ignore our own Option A / standard transition prompt
  if (
    /\buse\s+(?:the\s+)?planned\s+micro-objective\s+segment\s+titles\b/i.test(cleaned) ||
    /^confirmed\s+content\s+mapping\s+for\s+unit\b[\s\S]*?\bproceed\s+to\s+phase\s*5\s*:\s*segmentation\.?$/i.test(cleaned)
  ) {
    return phase4Report;
  }

  // Parse custom segment titles if user provided numbered or bulleted or colon-delimited segment lists
  const allTopics = phase4Report.chapters.flatMap((ch, cIdx) =>
    ch.topics.map((tp, tIdx) => ({ cIdx, tIdx, key: `${cIdx}:${tIdx}`, num: `${cIdx + 1}.${tIdx + 1}`, title: tp.title })),
  );
  if (allTopics.length === 0) return phase4Report;

  const customByTopicKey = new Map<string, string[]>();
  const lines = cleaned
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  // 1) Check for explicit 3-part segment numbering e.g. "1.1.1 Title" or "Segment 1.1.1: Title"
  for (const line of lines) {
    const cleanLine = line.replace(/\*\*/g, '').trim();
    const seg3Match = cleanLine.match(/^(?:[-*•]\s*)?(?:segment\s*)?(\d+)\.(\d+)\.(\d+)\s*[:–—.-]?\s*(.+)$/i);
    if (seg3Match) {
      const cIdx = Number(seg3Match[1]) - 1;
      const tIdx = Number(seg3Match[2]) - 1;
      const segTitle = seg3Match[4].trim();
      if (cIdx >= 0 && tIdx >= 0 && segTitle) {
        const key = `${cIdx}:${tIdx}`;
        const list = customByTopicKey.get(key) ?? [];
        if (list.length < 3) list.push(segTitle);
        customByTopicKey.set(key, list);
      }
    }
  }

  // 2) Check for Topic headers or inline "Topic 1.1: Seg A, Seg B" or "1.1 <Topic>: Seg A; Seg B"
  if (customByTopicKey.size === 0) {
    let activeKey: string | null = allTopics.length === 1 ? allTopics[0].key : null;
    for (const rawLine of lines) {
      const line = rawLine.replace(/\*\*/g, '').trim();
      const inlineTopicMatch = line.match(/^(?:[-*•]\s*)?(?:topic\s*)?(\d+)\.(\d+)(?:\s+[^:–—-]+)?(?:\s*[:–—-]\s*(.*))?$/i);
      if (inlineTopicMatch) {
        const cIdx = Number(inlineTopicMatch[1]) - 1;
        const tIdx = Number(inlineTopicMatch[2]) - 1;
        const key = `${cIdx}:${tIdx}`;
        const rhs = (inlineTopicMatch[3] ?? '').trim();
        const matchingTopic = allTopics.find(t => t.key === key);
        if (matchingTopic) {
          activeKey = key;
          // If the RHS is non-empty and not just the topic title itself, parse inline segments
          if (rhs && normalizeOutlineTitle(rhs) !== normalizeOutlineTitle(matchingTopic.title)) {
            const sepRe = /[;|]/.test(rhs) ? /\s*[;|]\s*/ : /\s*,\s*/;
            const parts = rhs
              .split(sepRe)
              .map(s => s.replace(/^(?:segment\s*[\d.]+\s*[:–—.-]\s*)/i, '').trim())
              .filter(Boolean);
            if (parts.length > 0) {
              customByTopicKey.set(key, parts.slice(0, 3));
            }
          }
          continue;
        }
      }
      // Check if line matches a topic title (with or without trailing colon) e.g. "Speed and Velocity: Seg 1, Seg 2" or "Speed and Velocity"
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        const lhs = line.slice(0, colonIdx).replace(/^[-*•\d.)\s]+/, '').trim();
        const rhs = line.slice(colonIdx + 1).trim();
        const matchedTopic = allTopics.find(
          t => normalizeOutlineTitle(t.title) === normalizeOutlineTitle(lhs),
        );
        if (matchedTopic) {
          activeKey = matchedTopic.key;
          if (rhs) {
            const sepRe = /[;|]/.test(rhs) ? /\s*[;|]\s*/ : /\s*,\s*/;
            const parts = rhs
              .split(sepRe)
              .map(s => s.replace(/^(?:segment\s*[\d.]+\s*[:–—.-]\s*)/i, '').trim())
              .filter(Boolean);
            if (parts.length > 0) {
              customByTopicKey.set(matchedTopic.key, parts.slice(0, 3));
            }
          }
          continue;
        }
      } else {
        const strippedHeader = line.replace(/^[-*•\d.)\s]+/, '').trim();
        const matchedTopicNoColon = allTopics.find(
          t => normalizeOutlineTitle(t.title) === normalizeOutlineTitle(strippedHeader),
        );
        if (matchedTopicNoColon) {
          activeKey = matchedTopicNoColon.key;
          continue;
        }
      }
      if (activeKey) {
        const item = line
          .replace(/^(?:[-*•]|\d+[.)])\s*/, '')
          .replace(/^(?:segment\s*[\d.]*\s*[:–—.-]\s*)/i, '')
          .trim();
        if (item && !/^(?:confirmed|proceed|phase|use\s+these\s+custom|for\s+phase)\b/i.test(item)) {
          const list = customByTopicKey.get(activeKey) ?? [];
          if (list.length < 3) list.push(item);
          customByTopicKey.set(activeKey, list);
        }
      }
    }
  }

  if (customByTopicKey.size === 0) return phase4Report;

  return {
    ...phase4Report,
    chapters: phase4Report.chapters.map((ch, cIdx) => ({
      ...ch,
      topics: ch.topics.map((tp, tIdx) => {
        const customTitles = customByTopicKey.get(`${cIdx}:${tIdx}`);
        if (!customTitles || customTitles.length === 0) return tp;
        const topicCoords = Array.from(
          new Set((tp.headers ?? []).flatMap(h => h.coordinates ?? (h.id?.includes(':') ? [h.id] : []))),
        );
        const customPlanned: EngineOutlinePhase4PlannedSegment[] = customTitles.slice(0, 3).map((segTitle, sIdx) => ({
          id: `segment-${cIdx + 1}-${tIdx + 1}-${sIdx + 1}`,
          title: segTitle,
          userSpecified: true,
          ...(topicCoords.length > 0 ? { sourceHeaderIds: topicCoords } : {}),
          analysis: `Split and present the mapped content of "${tp.title}" specifically for segment "${segTitle}" (${sIdx + 1} of ${Math.min(3, customTitles.length)}).`,
        }));
        return {
          ...tp,
          plannedSegments: customPlanned,
        };
      }),
    })),
  };
}

export function buildOutlinePhase5TopicTargets(
  phase4Report: EngineOutlinePhase4Report,
): EngineOutlinePhase5TopicTarget[] {
  const targets: EngineOutlinePhase5TopicTarget[] = [];
  phase4Report.chapters.forEach((ch, cIdx) => {
    ch.topics.forEach((tp, tIdx) => {
      const plannedSegments = resolveTopicPlannedSegments(tp, cIdx, tIdx).slice(0, 3);
      const effectivePlanned: EngineOutlinePhase4PlannedSegment[] =
        plannedSegments.length > 0
          ? plannedSegments
          : [
              {
                id: `segment-${cIdx + 1}-${tIdx + 1}-1`,
                title: tp.title,
                analysis: `Split and present the mapped content of "${tp.title}" in a clear teaching flow.`,
              },
            ];
      effectivePlanned.forEach((planned, sIdx) => {
        targets.push({
          chapterIndex: cIdx,
          topicIndex: tIdx,
          segmentIndex: sIdx,
          segmentId: planned.id || `segment-${cIdx + 1}-${tIdx + 1}-${sIdx + 1}`,
          segmentTitle: planned.title,
          ...(planned.existingSegmentId ? { existingSegmentId: planned.existingSegmentId } : {}),
          segmentAnalysis: planned.analysis,
          plannedSegments: effectivePlanned,
          chapterId: ch.id || `chapter-${cIdx + 1}`,
          chapterTitle: ch.chapter,
          ...(ch.existingChapterId ? { existingChapterId: ch.existingChapterId } : {}),
          topicId: tp.id || `topic-${cIdx + 1}-${tIdx + 1}`,
          topicTitle: tp.title,
          ...(tp.existingTopicId ? { existingTopicId: tp.existingTopicId } : {}),
          ...(tp.alignedObjectives && tp.alignedObjectives.length > 0
            ? { alignedObjectives: tp.alignedObjectives }
            : {}),
          headers: tp.headers ?? [],
        });
      });
    });
  });
  return targets;
}

export function buildOutlinePhase5Tasks(
  chapters: ReadonlyArray<EngineOutlinePhase5Chapter>,
  options?: {
    activeTopicKey?: string;
    pausedTopicKey?: string;
    pausedError?: string;
  },
): EngineOutlinePhase5TaskItem[] {
  const tasks: EngineOutlinePhase5TaskItem[] = [];
  chapters.forEach((ch, cIdx) => {
    ch.topics.forEach((tp, tIdx) => {
      const topicKey = `${cIdx}:${tIdx}`;
      const segs = Array.isArray(tp.segments) ? tp.segments.slice(0, 3) : [];
      if (segs.length === 0) {
        const key = `${cIdx}:${tIdx}:0`;
        const isPaused = options?.pausedTopicKey === key || options?.pausedTopicKey === topicKey;
        const isRunning =
          !isPaused && (options?.activeTopicKey === key || options?.activeTopicKey === topicKey);
        const status: EngineOutlinePhase5TaskItem['status'] = isPaused
          ? 'paused'
          : isRunning
            ? 'running'
            : 'pending';
        tasks.push({
          key,
          chapterIndex: cIdx,
          topicIndex: tIdx,
          segmentIndex: 0,
          chapterId: ch.id,
          topicId: tp.id,
          chapterTitle: ch.chapter,
          topicTitle: tp.title,
          segmentTitle: tp.title,
          status,
          ...(isPaused && options?.pausedError ? { error: options.pausedError } : {}),
        });
        return;
      }
      segs.forEach((seg, sIdx) => {
        const key = `${cIdx}:${tIdx}:${sIdx}`;
        const isCompleted = isOutlinePhase5SegmentComplete(seg);
        const isPaused =
          options?.pausedTopicKey === key || (sIdx === 0 && options?.pausedTopicKey === topicKey);
        const isRunning =
          !isPaused &&
          (options?.activeTopicKey === key || (sIdx === 0 && options?.activeTopicKey === topicKey));
        const status: EngineOutlinePhase5TaskItem['status'] = isPaused
          ? 'paused'
          : isRunning
            ? 'running'
            : isCompleted
              ? 'completed'
              : 'pending';
        tasks.push({
          key,
          chapterIndex: cIdx,
          topicIndex: tIdx,
          segmentIndex: sIdx,
          chapterId: ch.id,
          topicId: tp.id,
          ...(seg.id ? { segmentId: seg.id } : {}),
          chapterTitle: ch.chapter,
          topicTitle: tp.title,
          segmentTitle: seg.title,
          ...(seg.analysis ? { segmentAnalysis: seg.analysis } : {}),
          status,
          ...(isCompleted ? { segmentsCount: 1 } : {}),
          ...(isPaused && options?.pausedError ? { error: options.pausedError } : {}),
        });
      });
    });
  });
  return tasks;
}

export function resolveOutlinePhase5RetryTarget(
  targets: ReadonlyArray<EngineOutlinePhase5TopicTarget>,
  identity: {
    chapterId?: string;
    topicId?: string;
    segmentId?: string;
    taskKey?: string;
  },
): EngineOutlinePhase5TopicTarget | null {
  const chapterId = identity.chapterId?.trim().toLowerCase();
  const topicId = identity.topicId?.trim().toLowerCase();
  const segmentId = identity.segmentId?.trim().toLowerCase();
  const hasStableIdentity = Boolean(chapterId || topicId || segmentId);
  const stableMatches = hasStableIdentity
    ? targets.filter(
        target =>
          (!chapterId || target.chapterId.trim().toLowerCase() === chapterId) &&
          (!topicId || target.topicId.trim().toLowerCase() === topicId) &&
          (!segmentId || target.segmentId?.trim().toLowerCase() === segmentId),
      )
    : [];
  if (stableMatches.length === 1) return stableMatches[0];
  if (hasStableIdentity) return null;
  const positionalMatches = targets.filter(
    target =>
      `${target.chapterIndex}:${target.topicIndex}:${target.segmentIndex ?? 0}` ===
      identity.taskKey,
  );
  return positionalMatches.length === 1 ? positionalMatches[0] : null;
}

export function createOutlinePhase5SkeletonReport(
  phase4Report: EngineOutlinePhase4Report,
  existingPhase5Report?: EngineOutlinePhase5Report | null,
): EngineOutlinePhase5Report {
  const chapters: EngineOutlinePhase5Chapter[] = phase4Report.chapters.map((ch, cIdx) => {
    const existingCh = existingPhase5Report?.chapters.find(
      ec =>
        (ec.id && ch.id && ec.id.toLowerCase() === ch.id.toLowerCase()) ||
        (ec.existingChapterId &&
          ch.existingChapterId &&
          ec.existingChapterId.toLowerCase() === ch.existingChapterId.toLowerCase()) ||
        ec.chapter.trim().toLowerCase() === ch.chapter.trim().toLowerCase(),
    );
    const topics: EngineOutlinePhase5Topic[] = ch.topics.map((tp, tIdx) => {
      const existingTp = existingCh?.topics.find(
        et =>
          (et.id && tp.id && et.id.toLowerCase() === tp.id.toLowerCase()) ||
          (et.existingTopicId &&
            tp.existingTopicId &&
            et.existingTopicId.toLowerCase() === tp.existingTopicId.toLowerCase()) ||
          et.title.trim().toLowerCase() === tp.title.trim().toLowerCase(),
      );
      const plannedSegments = resolveTopicPlannedSegments(tp, cIdx, tIdx).slice(0, 3);
      const effectivePlanned: EngineOutlinePhase4PlannedSegment[] =
        plannedSegments.length > 0
          ? plannedSegments
          : [
              {
                id: `segment-${cIdx + 1}-${tIdx + 1}-1`,
                title: tp.title,
                analysis: `Split and present the mapped content of "${tp.title}" in a clear teaching flow.`,
              },
            ];
      const existingSegs = Array.isArray(existingTp?.segments) ? existingTp.segments.slice(0, 3) : [];
      const segments: EngineOutlinePhase5Segment[] = effectivePlanned.map((planned, sIdx) => {
        const matchedExisting =
          existingSegs.find(
            es => es.title.trim().toLowerCase() === planned.title.trim().toLowerCase(),
          ) ??
          (!planned.userSpecified
            ? existingSegs.find(
                es => es.id && planned.id && es.id.toLowerCase() === planned.id.toLowerCase(),
              ) ?? existingSegs[sIdx]
            : undefined);
        if (matchedExisting && isOutlinePhase5SegmentComplete(matchedExisting)) {
          return {
            ...matchedExisting,
            title: planned.userSpecified ? planned.title : matchedExisting.title || planned.title,
            analysis: matchedExisting.analysis || planned.analysis,
            hasScreenAndScript: true,
          };
        }
        return {
          id: planned.id || `segment-${cIdx + 1}-${tIdx + 1}-${sIdx + 1}`,
          title: planned.title,
          ...(planned.existingSegmentId ? { existingSegmentId: planned.existingSegmentId } : {}),
          ...(planned.sourceHeaderIds?.length ? { sourceHeaderIds: planned.sourceHeaderIds } : {}),
          analysis: planned.analysis,
          summary: planned.analysis,
          content: '',
          comment: '',
          hasScreenAndScript: false,
        };
      });
      return {
        id: tp.id || `topic-${cIdx + 1}-${tIdx + 1}`,
        title: tp.title,
        ...(tp.existingTopicId ? { existingTopicId: tp.existingTopicId } : {}),
        ...(tp.alignedObjectives && tp.alignedObjectives.length > 0
          ? { alignedObjectives: tp.alignedObjectives }
          : {}),
        ...(existingTp?.summary || tp.summary ? { summary: existingTp?.summary || tp.summary } : {}),
        ...(existingTp?.sections ? { sections: existingTp.sections } : {}),
        segments,
      };
    });
    return {
      id: ch.id || `chapter-${cIdx + 1}`,
      chapter: ch.chapter,
      ...(ch.existingChapterId ? { existingChapterId: ch.existingChapterId } : {}),
      ...(existingCh?.summary || ch.summary ? { summary: existingCh?.summary || ch.summary } : {}),
      ...(existingCh?.sections || ch.sections ? { sections: existingCh?.sections || ch.sections } : {}),
      topics,
    };
  });

  const allSegments = chapters.flatMap(c => c.topics.flatMap(t => t.segments));
  const completedSegments = allSegments.filter(s => isOutlinePhase5SegmentComplete(s)).length;
  const totalSegments = allSegments.length;
  const status: EngineOutlinePhase5Progress['status'] =
    totalSegments > 0 && completedSegments >= totalSegments ? 'completed' : 'running';
  const firstPending = buildOutlinePhase5Tasks(chapters).find(t => t.status === 'pending');

  return {
    unitId: phase4Report.unitId,
    unitTitle: phase4Report.unitTitle,
    ...(phase4Report.isExistingUnit ? { isExistingUnit: true } : {}),
    summary: [
      status === 'completed'
        ? `Split ${chapters.flatMap(c => c.topics).length} Topic(s) across ${chapters.length} Chapter(s) into ${totalSegments} micro-objective Segment(s) with source-language content and English downstream-AI generation directives.`
        : `Segmenting contents for Unit "${phase4Report.unitTitle}": ${completedSegments} of ${totalSegments} segment(s) completed.`,
    ],
    chapters,
    progress: {
      status,
      completedTopics: completedSegments,
      totalTopics: totalSegments,
      ...(firstPending ? { activeTopicKey: firstPending.key } : {}),
      tasks: buildOutlinePhase5Tasks(chapters, {
        activeTopicKey: firstPending?.key,
      }),
    },
  };
}

export function mergeOutlinePhase5TopicIntoReport(
  baseReport: EngineOutlinePhase5Report,
  target: EngineOutlinePhase5TopicTarget,
  incomingReport: EngineOutlinePhase5Report,
  nextStatus: EngineOutlinePhase5Progress['status'] = 'running',
  options?: { targetTopicKeys?: string[]; activeTopicKey?: string; lastError?: string },
): EngineOutlinePhase5Report {
  const incomingChapters = incomingReport.chapters;
  const incomingChapter =
    incomingChapters.find(
      c =>
        (c.id && c.id.toLowerCase() === target.chapterId.toLowerCase()) ||
        c.chapter.trim().toLowerCase() === target.chapterTitle.trim().toLowerCase(),
    ) ?? incomingChapters[0];
  const incomingTopics = incomingChapter?.topics ?? incomingChapters.flatMap(c => c.topics);
  const incomingTopic =
    incomingTopics.find(
      t =>
        (t.id && t.id.toLowerCase() === target.topicId.toLowerCase()) ||
        t.title.trim().toLowerCase() === target.topicTitle.trim().toLowerCase(),
    ) ?? incomingTopics[0];

  const chapters = baseReport.chapters.map((ch, cIdx) => {
    if (cIdx !== target.chapterIndex) return ch;
    const updatedTopics = ch.topics.map((tp, tIdx) => {
      if (tIdx !== target.topicIndex || !incomingTopic) return tp;
      let nextSegments: EngineOutlinePhase5Segment[];
      const parentHeadersCombinedContent = (target.headers ?? [])
        .map(h => cleanMappedContentProse(h.content))
        .filter(Boolean)
        .join('\n\n');
      const singleSegmentParentSource: MatchedMarkedDocumentHeaderSection | null =
        tp.segments.length === 1 && parentHeadersCombinedContent
          ? {
              id: target.headers?.[0]?.id || 'phase4-header',
              fileId: 'phase4',
              fileTitle: target.topicTitle,
              position: 0,
              level: 2,
              title: target.topicTitle,
              rawContent: parentHeadersCombinedContent,
              cleanedContent: parentHeadersCombinedContent,
              matchKind: 'coordinate',
            }
          : null;
      if (typeof target.segmentIndex === 'number' && tp.segments.length > 0) {
        const sIdx = target.segmentIndex;
        const incomingSeg =
          incomingTopic.segments.find(
            s =>
              (target.segmentId && s.id && s.id.toLowerCase() === target.segmentId.toLowerCase()) ||
              (target.segmentTitle &&
                s.title.trim().toLowerCase() === target.segmentTitle.trim().toLowerCase()),
          ) ??
          incomingTopic.segments[sIdx] ??
          incomingTopic.segments[0];
        nextSegments = tp.segments.slice(0, 3).map((existingSeg, idx) => {
          if (idx !== sIdx || !incomingSeg) return existingSeg;
          let content = enforcePhase4ContentRefinementGuardrails(
            incomingSeg.content,
            singleSegmentParentSource,
          ).content;
          if (
            tp.segments.length === 1 &&
            parentHeadersCombinedContent &&
            content.length < Math.floor(parentHeadersCombinedContent.length * 0.75)
          ) {
            content = parentHeadersCombinedContent;
          }
          const comment = cleanInstructionalCommentParagraph(incomingSeg.comment);
          const rawSegTitle = existingSeg.title || target.segmentTitle || incomingSeg.title;
          const cleanedSegTitle = cleanCurriculumHeaderTitle(rawSegTitle) || rawSegTitle;
          const finalSegTitle = needsObjectiveSegmentTitleRefinement(cleanedSegTitle)
            ? refineObjectiveStatementToSegmentTitle(cleanedSegTitle, target.topicTitle)
            : cleanedSegTitle;
          return {
            ...existingSeg,
            ...incomingSeg,
            id: existingSeg.id || incomingSeg.id || `segment-${cIdx + 1}-${tIdx + 1}-${sIdx + 1}`,
            title: finalSegTitle,
            ...(existingSeg.analysis || target.segmentAnalysis
              ? { analysis: existingSeg.analysis || target.segmentAnalysis }
              : {}),
            summary: incomingSeg.summary || existingSeg.summary || target.segmentAnalysis,
            content,
            comment,
            hasScreenAndScript: Boolean(content.length > 0 && comment.length > 0),
          };
        });
      } else {
        const multiSourceRef =
          incomingTopic.segments.length === 1 ? singleSegmentParentSource : null;
        nextSegments = incomingTopic.segments.slice(0, 3).map((seg, sIdx) => {
          let content = enforcePhase4ContentRefinementGuardrails(
            seg.content,
            multiSourceRef,
          ).content;
          if (
            incomingTopic.segments.length === 1 &&
            parentHeadersCombinedContent &&
            content.length < Math.floor(parentHeadersCombinedContent.length * 0.75)
          ) {
            content = parentHeadersCombinedContent;
          }
          const comment = cleanInstructionalCommentParagraph(seg.comment);
          const cleanedSegTitle = cleanCurriculumHeaderTitle(seg.title) || seg.title;
          const finalSegTitle = needsObjectiveSegmentTitleRefinement(cleanedSegTitle)
            ? refineObjectiveStatementToSegmentTitle(cleanedSegTitle, target.topicTitle)
            : cleanedSegTitle;
          return {
            ...seg,
            id: seg.id || `segment-${cIdx + 1}-${tIdx + 1}-${sIdx + 1}`,
            title: finalSegTitle,
            content,
            comment,
            hasScreenAndScript: Boolean(content.length > 0 && comment.length > 0),
          };
        });
      }

      const mergedSections: EngineOutlineCardSection[] | undefined =
        incomingTopic.sections && incomingTopic.sections.length > 0
          ? incomingTopic.sections
          : nextSegments.length > 0
            ? nextSegments.map(s => ({
                title: s.title,
                ...(s.content ? { items: [s.content.slice(0, 180)] } : {}),
              }))
            : tp.sections;
      return {
        ...tp,
        ...(incomingTopic.summary ? { summary: incomingTopic.summary } : {}),
        ...(mergedSections ? { sections: mergedSections } : {}),
        segments: nextSegments,
      };
    });
    const chapterSections: EngineOutlineCardSection[] = updatedTopics.map(t => ({
      title: t.title,
      ...(t.segments.length > 0 ? { items: t.segments.map(s => s.title) } : {}),
    }));
    return {
      ...ch,
      ...(incomingChapter?.summary ? { summary: incomingChapter.summary } : {}),
      sections:
        incomingChapter?.sections && incomingChapter.sections.length > 0
          ? incomingChapter.sections
          : chapterSections,
      topics: updatedTopics,
    };
  });

  const allTopics = chapters.flatMap(c => c.topics);
  const allSegments = allTopics.flatMap(t => t.segments);
  const completedSegments = allSegments.filter(s => isOutlinePhase5SegmentComplete(s)).length;
  const totalSegments = allSegments.length;
  const effectiveStatus: EngineOutlinePhase5Progress['status'] =
    nextStatus === 'paused'
      ? 'paused'
      : totalSegments > 0 &&
          completedSegments >= totalSegments &&
          !options?.targetTopicKeys?.length
        ? 'completed'
        : !options?.targetTopicKeys?.length
          ? 'paused'
          : 'running';
  const nextActiveKey =
    effectiveStatus === 'running'
      ? options?.activeTopicKey ?? options?.targetTopicKeys?.[0]
      : undefined;

  const summary =
    effectiveStatus === 'completed'
      ? [
          `Split ${allTopics.length} Topic(s) across ${chapters.length} Chapter(s) into ${totalSegments} micro-objective Segment(s) with source-language content and English downstream-AI generation directives.`,
          ...incomingReport.summary.filter(
            s => !/^(?:Sliced|Split) \d+ Topic/i.test(s),
          ),
        ].slice(0, 3)
      : [
          `Segmented ${completedSegments} of ${totalSegments} segment(s) across ${chapters.length} Chapter(s).`,
        ];

  return {
    ...baseReport,
    summary,
    chapters,
    progress: {
      status: effectiveStatus,
      completedTopics: completedSegments,
      totalTopics: totalSegments,
      ...(options?.targetTopicKeys && options.targetTopicKeys.length > 0
        ? { targetTopicKeys: options.targetTopicKeys }
        : {}),
      ...(nextActiveKey ? { activeTopicKey: nextActiveKey } : {}),
      ...(options?.lastError ? { lastError: options.lastError } : {}),
      tasks: buildOutlinePhase5Tasks(chapters, {
        activeTopicKey: nextActiveKey,
      }),
    },
  };
}

export function resolvePhase5RefinementTopicTargets(
  userPrompt: string,
  phase4Report: EngineOutlinePhase4Report,
): EngineOutlinePhase5TopicTarget[] {
  const allTargets = buildOutlinePhase5TopicTargets(phase4Report);
  const cleaned = String(userPrompt ?? '').trim();
  if (!cleaned || allTargets.length === 0) return allTargets;
  const lower = cleaned.toLowerCase();

  // Check for explicit 3-part segment references like "Segment 1.1.2" or segment titles first
  const matchedSegmentKeys = new Set<string>();
  for (const target of allTargets) {
    const sIdx = target.segmentIndex ?? 0;
    const segKey = `${target.chapterIndex}:${target.topicIndex}:${sIdx}`;
    const segNumRe = new RegExp(
      `\\b(?:segment|scene)?\\s*${target.chapterIndex + 1}\\.${target.topicIndex + 1}\\.${sIdx + 1}\\b`,
      'i',
    );
    if (segNumRe.test(cleaned)) {
      matchedSegmentKeys.add(segKey);
      continue;
    }
    if (target.segmentId && lower.includes(target.segmentId.toLowerCase())) {
      matchedSegmentKeys.add(segKey);
      continue;
    }
    if (target.segmentTitle) {
      const normSegTitle = normalizeOutlineTitle(target.segmentTitle);
      if (normSegTitle.length >= 4 && normalizeOutlineTitle(cleaned).includes(normSegTitle)) {
        matchedSegmentKeys.add(segKey);
        continue;
      }
    }
  }
  if (matchedSegmentKeys.size > 0) {
    return allTargets.filter(t =>
      matchedSegmentKeys.has(`${t.chapterIndex}:${t.topicIndex}:${t.segmentIndex ?? 0}`),
    );
  }

  const matchedIndices = new Set<string>();
  for (const target of allTargets) {
    const key = `${target.chapterIndex}:${target.topicIndex}`;
    const topicNumRe = new RegExp(`\\b(?:topic|segment\\s*)?${target.chapterIndex + 1}\\.${target.topicIndex + 1}\\b`, 'i');
    if (topicNumRe.test(cleaned)) {
      matchedIndices.add(key);
      continue;
    }
    if (target.topicId && lower.includes(target.topicId.toLowerCase())) {
      matchedIndices.add(key);
      continue;
    }
    const normTopicTitle = normalizeOutlineTitle(target.topicTitle);
    if (normTopicTitle.length >= 4 && normalizeOutlineTitle(cleaned).includes(normTopicTitle)) {
      matchedIndices.add(key);
      continue;
    }
    const topicTokens = tokenizeDomainWords(target.topicTitle).filter(tok => tok.length >= 4);
    if (topicTokens.length >= 2) {
      const promptTokens = new Set(tokenizeDomainWords(cleaned));
      const overlap = topicTokens.filter(tok => promptTokens.has(tok)).length;
      if (overlap >= Math.ceil(topicTokens.length * 0.6)) {
        matchedIndices.add(key);
        continue;
      }
    }
  }

  if (matchedIndices.size > 0) {
    return allTargets.filter(t => matchedIndices.has(`${t.chapterIndex}:${t.topicIndex}`));
  }

  const matchedChapters = new Set<number>();
  phase4Report.chapters.forEach((ch, cIdx) => {
    const chNumRe = new RegExp(`\\b(?:chapter|ch\\.?)[\\s#-]*${cIdx + 1}\\b`, 'i');
    if (chNumRe.test(cleaned)) {
      matchedChapters.add(cIdx);
      return;
    }
    const normChTitle = normalizeOutlineTitle(ch.chapter);
    if (normChTitle.length >= 4 && normalizeOutlineTitle(cleaned).includes(normChTitle)) {
      matchedChapters.add(cIdx);
      return;
    }
    const chTokens = tokenizeDomainWords(ch.chapter).filter(tok => tok.length >= 4);
    if (chTokens.length >= 2) {
      const promptTokens = new Set(tokenizeDomainWords(cleaned));
      const overlap = chTokens.filter(tok => promptTokens.has(tok)).length;
      if (overlap >= Math.ceil(chTokens.length * 0.6)) {
        matchedChapters.add(cIdx);
      }
    }
  });

  if (matchedChapters.size > 0) {
    return allTargets.filter(t => matchedChapters.has(t.chapterIndex));
  }

  return allTargets;
}

export function hasCompletedOutlinePhase4(
  history: ReadonlyArray<{
    role: string;
    text: string;
    phase4Report?: EngineOutlinePhase4Report | null;
    phase5Report?: EngineOutlinePhase5Report | null;
  }>,
  phase3Completed: boolean,
  options?: { focusedDomainTitle?: string; latestUserPrompt?: string },
): boolean {
  if (!phase3Completed) return false;
  const focusedDomainTitle = options?.focusedDomainTitle;
  const matchesFocusedDomain = createFocusedOutlineDomainMatcher(history, focusedDomainTitle);
  const hasDomainPhase4 = history.some(
    msg =>
      msg.role === 'assistant' &&
      ((Boolean(
        msg.phase4Report &&
          isOutlinePhase4ReportComplete(msg.phase4Report) &&
          matchesFocusedDomain(msg.phase4Report.unitTitle),
      )) ||
        (!focusedDomainTitle && !msg.phase4Report && PHASE_4_ANALYSIS_PRESENTED_RE.test(String(msg.text ?? '')))),
  );
  if (!hasDomainPhase4) return false;

  const hasDomainPhase5Already = history.some(
    msg =>
      msg.role === 'assistant' &&
      Boolean(
        msg.phase5Report &&
          isOutlinePhase5ReportComplete(msg.phase5Report) &&
          matchesFocusedDomain(msg.phase5Report.unitTitle),
      ),
  );
  const hasConfirmedPhase4MappingPrompt =
    !/\bstay\s+in\s+phase\s*4\b|\bin\s+phase\s*4\b/i.test(String(options?.latestUserPrompt ?? '')) &&
    (OUTLINE_PHASE_4_ACCEPTANCE_RE.test(String(options?.latestUserPrompt ?? '').trim()) ||
      history.some(msg => {
        if (msg.role === 'user') {
          const text = String(msg.text ?? '');
          const m = text.match(
            /\bConfirmed\s+(?:Content\s+Mapping|Mapped\s+Contents|Mapping\s+Contents)\s+for(?:\s+Unit)?\s+(?:"([^"]+)"|([^\n.]+?)(?=\s*\(|\s*\.|$))/i,
          );
          const candidate = (m?.[1] || m?.[2] || '').trim();
          if (candidate) {
            return matchesFocusedDomain(candidate);
          }
          return (
            !focusedDomainTitle &&
            (/\bLet\s+me\s+define\s+my\s+own\s+custom\s+Segment\s+titles\b/i.test(text) ||
              OUTLINE_PHASE_4_ACCEPTANCE_RE.test(text))
          );
        }
        if (msg.role === 'assistant') {
          const promptUnit = (msg as { phase5SegmentsPromptForReport?: EngineOutlinePhase4Report | null })
            .phase5SegmentsPromptForReport;
          if (promptUnit) {
            return matchesFocusedDomain(promptUnit.unitTitle);
          }
        }
        return false;
      }));
  if (!hasDomainPhase5Already && !hasConfirmedPhase4MappingPrompt && isOutlinePhaseRefinementRequest(options?.latestUserPrompt, '5')) {
    return false;
  }
  if (options !== undefined && !hasDomainPhase5Already && !hasConfirmedPhase4MappingPrompt) {
    return false;
  }
  return true;
}

export function hasCompletedOutlinePhase5(
  history: ReadonlyArray<{
    role: string;
    text: string;
    phase5Report?: EngineOutlinePhase5Report | null;
    confirmAction?: { summary?: string; refinedPrompt?: string } | null;
  }>,
  phase4Completed: boolean,
  options?: { focusedDomainTitle?: string; latestUserPrompt?: string },
): boolean {
  if (!phase4Completed) return false;
  const focusedDomainTitle = options?.focusedDomainTitle;
  const matchesFocusedDomain = createFocusedOutlineDomainMatcher(history, focusedDomainTitle);
  const hasDomainPhase5 = history.some(
    msg =>
      msg.role === 'assistant' &&
      ((Boolean(
        msg.phase5Report &&
          isOutlinePhase5ReportComplete(msg.phase5Report) &&
          matchesFocusedDomain(msg.phase5Report.unitTitle),
      )) ||
        (!focusedDomainTitle && !msg.phase5Report && PHASE_5_ANALYSIS_PRESENTED_RE.test(String(msg.text ?? '')))),
  );
  if (!hasDomainPhase5) return false;

  const hasDomainPhase6Already = history.some(msg => {
    if (msg.role !== 'assistant' || !msg.confirmAction) return false;
    const m =
      String(msg.confirmAction.refinedPrompt ?? '').match(
        /PHASE\s+[2345]\s+CONFIRMED\s+[^(\n]+\(Unit\s+"([^"]+)"/i,
      ) ??
      String(msg.confirmAction.summary ?? '').match(/Unit\s+"([^"]+)"/i);
    if (m?.[1]?.trim()) {
      return matchesFocusedDomain(m[1].trim());
    }
    return !focusedDomainTitle;
  });

  const hasConfirmedPhase5SegmentationPrompt =
    !/\bstay\s+in\s+phase\s*5\b|\bin\s+phase\s*5\b/i.test(String(options?.latestUserPrompt ?? '')) &&
    (OUTLINE_PHASE_5_ACCEPTANCE_RE.test(String(options?.latestUserPrompt ?? '').trim()) ||
      history.some(msg => {
        if (msg.role === 'user') {
          const text = String(msg.text ?? '');
          const m = text.match(
            /\bConfirmed\s+(?:Segmentation|Segments|Scene\s+Segmentation)\s+for(?:\s+Unit)?\s+(?:"([^"]+)"|([^\n.]+?)(?=\s*\(|\s*\.|$))/i,
          );
          const candidate = (m?.[1] || m?.[2] || '').trim();
          if (candidate) {
            return matchesFocusedDomain(candidate);
          }
          return !focusedDomainTitle && OUTLINE_PHASE_5_ACCEPTANCE_RE.test(text);
        }
        return false;
      }));
  if (isOutlinePhaseRefinementRequest(options?.latestUserPrompt, '6')) {
    return Boolean(hasDomainPhase6Already);
  }
  if (
    options?.latestUserPrompt !== undefined &&
    !hasDomainPhase6Already &&
    !hasConfirmedPhase5SegmentationPrompt
  ) {
    return false;
  }
  return true;
}

const DOMAIN_STOP_WORDS = new Set([
  'proceed',
  'proceeding',
  'continue',
  'start',
  'begin',
  'work',
  'working',
  'focus',
  'focusing',
  'move',
  'moving',
  'go',
  'going',
  'with',
  'on',
  'in',
  'into',
  'to',
  'for',
  'from',
  'the',
  'a',
  'an',
  'of',
  'and',
  'or',
  'let',
  'lets',
  'us',
  'do',
  'build',
  'create',
  'draft',
  'select',
  'choose',
  'pick',
  'use',
  'domain',
  'domains',
  'unit',
  'units',
  'chapter',
  'chapters',
  'course',
  'structure',
  'pedagogical',
  'contents',
  'content',
  'mapping',
  'description',
  'descriptions',
  'prerequisite',
  'prerequisites',
  'objective',
  'objectives',
  'topic',
  'topics',
  'confirmed',
  'confirm',
  'approve',
  'approved',
  'phase',
  '1',
  '2',
  '2a',
  '2b',
  '3',
  '4',
  '5',
  '6',
  'scope',
  'finding',
  'subdomains',
  'subdomain',
  'please',
  'now',
  'next',
  'first',
  'one',
]);

const ORDINAL_WORD_TO_INDEX: Record<string, number> = {
  first: 0,
  '1st': 0,
  one: 0,
  second: 1,
  '2nd': 1,
  two: 1,
  third: 2,
  '3rd': 2,
  three: 2,
  fourth: 3,
  '4th': 3,
  four: 3,
  fifth: 4,
  '5th': 4,
  five: 4,
  sixth: 5,
  '6th': 5,
  six: 5,
};

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[b.length];
}

function tokenSimilarity(a: string, b: string): number {
  const ca = a.toLowerCase().trim();
  const cb = b.toLowerCase().trim();
  if (!ca || !cb) return 0;
  if (ca === cb) return 1;
  if (ca.length >= 4 && cb.length >= 4 && (ca.startsWith(cb) || cb.startsWith(ca))) {
    return 0.9;
  }
  const maxLen = Math.max(ca.length, cb.length);
  if (maxLen < 3) return 0;
  const dist = levenshteinDistance(ca, cb);
  return Math.max(0, 1 - dist / maxLen);
}

function tokenizeDomainWords(text: string): string[] {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map(w => w.trim())
    .filter(w => w.length >= 2 && !DOMAIN_STOP_WORDS.has(w));
}

export function extractAvailablePhase1Domains(
  history: ReadonlyArray<{ role: string; text: string; phase1Domains?: EngineOutlinePhase1DomainReport[] }>,
  outlineUnits?: ReadonlyArray<any>,
): EngineOutlinePhase1DomainReport[] {
  const orderedDomains: EngineOutlinePhase1DomainReport[] = [];
  for (const msg of history) {
    if (msg.role === 'assistant' && Array.isArray(msg.phase1Domains) && msg.phase1Domains.length > 0) {
      const msgDomains = msg.phase1Domains.filter(
        (d): d is EngineOutlinePhase1DomainReport => Boolean(d && typeof d === 'object'),
      );
      const uniqueIdsInMsg = new Set(
        msgDomains
          .map(d => String(d.unitId ?? d.id ?? '').trim().toLowerCase())
          .filter(Boolean),
      );
      const hasUniqueIdsInMsg = uniqueIdsInMsg.size === msgDomains.length;
      const isFullSnapshot = msgDomains.length >= orderedDomains.length;

      for (const domain of msgDomains) {
        const domainIdKey = String(domain.unitId ?? domain.id ?? '').trim().toLowerCase();
        const titleKey = normalizeOutlineTitle(String(domain.title ?? ''));
        if (!titleKey && !domainIdKey) continue;
        const canMatchById =
          hasUniqueIdsInMsg &&
          Boolean(domainIdKey) &&
          (isFullSnapshot || !/^(?:domain|unit)-1$/i.test(domainIdKey));
        const existingIdx = orderedDomains.findIndex(existingDom => {
          const existingTitleKey = normalizeOutlineTitle(String(existingDom.title ?? ''));
          const existingIdKey = String(existingDom.unitId ?? existingDom.id ?? '').trim().toLowerCase();
          if (titleKey && existingTitleKey === titleKey) return true;
          if (canMatchById && existingIdKey && existingIdKey === domainIdKey) return true;
          return false;
        });
        if (existingIdx >= 0) {
          orderedDomains[existingIdx] = domain;
        } else {
          orderedDomains.push(domain);
        }
      }
    }
  }
  if (orderedDomains.length > 0) {
    return orderedDomains;
  }
  if (Array.isArray(outlineUnits) && outlineUnits.length > 0) {
    return outlineUnits.map((u: any, idx: number) => ({
      id: String(u?.id ?? `unit-${idx + 1}`),
      unitId: typeof u?.id === 'string' ? u.id : undefined,
      isExistingUnit: true,
      title: String(u?.title ?? u?.unit ?? `Unit ${idx + 1}`),
      stats: {
        aligned: Array.isArray(u?.chapters) ? u.chapters.length : 0,
        missing: 0,
        outOfScope: 0,
        chaptersCount: Array.isArray(u?.chapters) ? u.chapters.length : 0,
        topicsCount: 0,
        headersCount: 0,
        segmentsCount: 0,
        warningsCount: 0,
      },
      summary: [],
      alignedScope: [],
      missingScope: [],
      outOfScope: [],
      warnings: [],
    }));
  }
  return [];
}

/**
 * The newest Phase 2 Units in history that belong to the focused Phase 1 Domain, so a Domain starting Phase 2 never
 * inherits (or merges into) another Domain's Units. A Unit belongs by its `domainId`, else by its Domain title (or,
 * for legacy Units without Domain fields, its Unit title) resolving to the focused Domain through history lineage.
 * Units of another Domain inside the same reply are left out. Without a focused Domain the newest Units are returned;
 * when history holds none for the Domain, the matching `fallbackUnits` (such as an open Unit report) are.
 */
export function selectLatestPhase2UnitsForDomain(
  history: ReadonlyArray<
    OutlineLineageHistoryEntry & {
      phase2bReport?: EngineOutlinePhase2BReport | null;
      phase2Units?: ReadonlyArray<EngineOutlinePhase2BReport>;
    }
  >,
  focus: { domainId?: string | null; domainTitle?: string | null },
  fallbackUnits: ReadonlyArray<EngineOutlinePhase2BReport> = [],
): EngineOutlinePhase2BReport[] {
  const focusId = String(focus.domainId ?? '').trim().toLowerCase();
  const focusTitle = normalizeOutlineTitle(focus.domainTitle);
  const lineage = focusTitle ? buildOutlineDomainLineage(history) : null;
  const focusDomain = lineage ? resolveOutlineDomain(lineage, focusTitle) ?? focusTitle : focusTitle;
  const titleBelongs = (title: unknown): boolean => {
    const normalized = normalizeOutlineTitle(title);
    if (!normalized || !focusTitle) return false;
    if (normalized === focusTitle) return true;
    const owner = lineage ? resolveOutlineDomain(lineage, normalized) : undefined;
    return Boolean(owner && owner === focusDomain);
  };
  const belongs = (unit: EngineOutlinePhase2BReport): boolean => {
    if (!focusId && !focusTitle) return true;
    const unitDomainId = String(unit.domainId ?? '').trim().toLowerCase();
    if (focusId && unitDomainId === focusId) return true;
    if (unit.domainTitle?.trim()) return titleBelongs(unit.domainTitle);
    // A differing `domainId` marks another Domain's Unit; without a focused id it cannot be compared.
    return (!unitDomainId || !focusId) && titleBelongs(unit.unitTitle);
  };
  const isUsableUnit = (unit: EngineOutlinePhase2BReport | null | undefined): unit is EngineOutlinePhase2BReport =>
    Boolean(unit && Array.isArray(unit.chapters) && unit.chapters.length > 0);

  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i];
    if (msg.role !== 'assistant') continue;
    const units =
      Array.isArray(msg.phase2Units) && msg.phase2Units.length > 0
        ? msg.phase2Units
        : msg.phase2bReport
          ? [msg.phase2bReport]
          : [];
    const owned = units.filter(isUsableUnit).filter(belongs);
    if (owned.length > 0) return owned;
  }
  return fallbackUnits.filter(isUsableUnit).filter(belongs);
}

/**
 * The newest Phase 3 Chapter Contents report in history that belongs to the focused Unit/Domain, so a Unit starting
 * Phase 3 never inherits (or merges into) another Unit's or another Domain's Phase 3 report.
 */
export function selectLatestPhase3ReportForUnit(
  history: ReadonlyArray<
    OutlineLineageHistoryEntry & {
      phase3Report?: EngineOutlinePhase3Report | null;
    }
  >,
  focus: { unitId?: string | null; unitTitle?: string | null; domainTitle?: string | null },
  fallbackReport?: EngineOutlinePhase3Report | null,
): EngineOutlinePhase3Report | null {
  const focusUnitId = String(focus.unitId ?? '').trim().toLowerCase();
  const focusTitle = normalizeOutlineTitle(focus.unitTitle || focus.domainTitle);
  const lineage = focusTitle ? buildOutlineDomainLineage(history) : null;
  const isUsableReport = (
    report: EngineOutlinePhase3Report | null | undefined,
  ): report is EngineOutlinePhase3Report =>
    Boolean(report && Array.isArray(report.chapters) && report.chapters.length > 0);
  const belongs = (report: EngineOutlinePhase3Report): boolean => {
    if (!focusUnitId && !focusTitle) return true;
    const reportUnitId = String(report.unitId ?? '').trim().toLowerCase();
    const reportTitle = normalizeOutlineTitle(report.unitTitle);
    if (focusTitle && reportTitle && reportTitle === focusTitle) return true;
    if (focusTitle && report.unitTitle?.trim()) {
      return matchesFocusedOutlineDomain(
        report.unitTitle,
        focus.unitTitle || focus.domainTitle || undefined,
        lineage,
      );
    }
    if (focusUnitId && reportUnitId && reportUnitId !== 'unit-1') {
      return reportUnitId === focusUnitId;
    }
    return false;
  };

  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i];
    if (msg.role !== 'assistant') continue;
    if (isUsableReport(msg.phase3Report) && belongs(msg.phase3Report)) {
      return msg.phase3Report;
    }
  }
  if (isUsableReport(fallbackReport) && belongs(fallbackReport)) {
    return fallbackReport;
  }
  return null;
}

/**
 * The newest Phase 4 Content Mapping report in history that belongs to the focused Unit/Domain, so a Unit in Phase 4
 * never inherits (or merges into) another Unit's or another Domain's Phase 4 report.
 */
export function selectLatestPhase4ReportForUnit(
  history: ReadonlyArray<
    OutlineLineageHistoryEntry & {
      phase4Report?: EngineOutlinePhase4Report | null;
    }
  >,
  focus: { unitId?: string | null; unitTitle?: string | null; domainTitle?: string | null },
  fallbackReport?: EngineOutlinePhase4Report | null,
): EngineOutlinePhase4Report | null {
  const focusUnitId = String(focus.unitId ?? '').trim().toLowerCase();
  const focusTitle = normalizeOutlineTitle(focus.unitTitle || focus.domainTitle);
  const lineage = focusTitle ? buildOutlineDomainLineage(history) : null;
  const isUsableReport = (
    report: EngineOutlinePhase4Report | null | undefined,
  ): report is EngineOutlinePhase4Report =>
    Boolean(report && Array.isArray(report.chapters) && report.chapters.length > 0);
  const belongs = (report: EngineOutlinePhase4Report): boolean => {
    if (!focusUnitId && !focusTitle) return true;
    const reportUnitId = String(report.unitId ?? '').trim().toLowerCase();
    const reportTitle = normalizeOutlineTitle(report.unitTitle);
    if (focusTitle && reportTitle && reportTitle === focusTitle) return true;
    if (focusTitle && report.unitTitle?.trim()) {
      return matchesFocusedOutlineDomain(
        report.unitTitle,
        focus.unitTitle || focus.domainTitle || undefined,
        lineage,
      );
    }
    if (focusUnitId && reportUnitId && reportUnitId !== 'unit-1') {
      return reportUnitId === focusUnitId;
    }
    return false;
  };

  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i];
    if (msg.role !== 'assistant') continue;
    if (isUsableReport(msg.phase4Report) && belongs(msg.phase4Report)) {
      return msg.phase4Report;
    }
  }
  if (isUsableReport(fallbackReport) && belongs(fallbackReport)) {
    return fallbackReport;
  }
  return null;
}

/**
 * The newest Phase 5 Segmentation report in history that belongs to the focused Unit/Domain, so a Unit in Phase 5
 * never inherits (or merges into) another Unit's or another Domain's Phase 5 report.
 */
export function selectLatestPhase5ReportForUnit(
  history: ReadonlyArray<
    OutlineLineageHistoryEntry & {
      phase5Report?: EngineOutlinePhase5Report | null;
    }
  >,
  focus: { unitId?: string | null; unitTitle?: string | null; domainTitle?: string | null },
  fallbackReport?: EngineOutlinePhase5Report | null,
): EngineOutlinePhase5Report | null {
  const focusUnitId = String(focus.unitId ?? '').trim().toLowerCase();
  const focusTitle = normalizeOutlineTitle(focus.unitTitle || focus.domainTitle);
  const lineage = focusTitle ? buildOutlineDomainLineage(history) : null;
  const isUsableReport = (
    report: EngineOutlinePhase5Report | null | undefined,
  ): report is EngineOutlinePhase5Report =>
    Boolean(report && Array.isArray(report.chapters) && report.chapters.length > 0);
  const belongs = (report: EngineOutlinePhase5Report): boolean => {
    if (!focusUnitId && !focusTitle) return true;
    const reportUnitId = String(report.unitId ?? '').trim().toLowerCase();
    const reportTitle = normalizeOutlineTitle(report.unitTitle);
    if (focusTitle && reportTitle && reportTitle === focusTitle) return true;
    if (focusTitle && report.unitTitle?.trim()) {
      return matchesFocusedOutlineDomain(
        report.unitTitle,
        focus.unitTitle || focus.domainTitle || undefined,
        lineage,
      );
    }
    if (focusUnitId && reportUnitId && reportUnitId !== 'unit-1') {
      return reportUnitId === focusUnitId;
    }
    return false;
  };

  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i];
    if (msg.role !== 'assistant') continue;
    if (isUsableReport(msg.phase5Report) && belongs(msg.phase5Report)) {
      return msg.phase5Report;
    }
  }
  if (isUsableReport(fallbackReport) && belongs(fallbackReport)) {
    return fallbackReport;
  }
  return null;
}

export function buildFocusedOutlinePhaseContext(
  history: ReadonlyArray<{
    role: string;
    text: string;
    phase1Domains?: EngineOutlinePhase1DomainReport[];
    phase2aReport?: EngineOutlinePhase2AReport | null;
    phase2bReport?: EngineOutlinePhase2BReport | null;
    phase2Units?: ReadonlyArray<EngineOutlinePhase2BReport>;
    phase3Report?: EngineOutlinePhase3Report | null;
    phase4Report?: EngineOutlinePhase4Report | null;
    phase5Report?: EngineOutlinePhase5Report | null;
  }>,
  resolvedDomain: EngineOutlinePhase1DomainReport | null,
  availableDomains: ReadonlyArray<EngineOutlinePhase1DomainReport>,
): {
  domain: EngineOutlinePhase1DomainReport | null;
  focusedDomainTitle?: string;
  focusedDomainSummary?: string;
} {
  let mostRecentHistoryDomainTitle: string | undefined;
  let explicitConfirmedUnitTitle: string | undefined;
  for (let i = history.length - 1; i >= 0; i--) {
    const m = history[i];
    if (m.role === 'user') {
      const unitMatch = String(m.text ?? '').match(
        /\bConfirmed\s+(?:Course\s+Structure|Chapter\s+(?:Pedagogical\s+)?Contents|Content\s+Mapping|Segmentation)\s+for\s+Unit\s+"([^"]+)"/i,
      );
      if (unitMatch && unitMatch[1]?.trim()) {
        mostRecentHistoryDomainTitle = unitMatch[1].trim();
        explicitConfirmedUnitTitle = unitMatch[1].trim();
        break;
      }
      const domainMatch = String(m.text ?? '').match(
        /\b(?:Proceed\s+with\s+(?:Phase\s*1\s+)?(?:Domain\s+)?|Approved\s+Domain\s+)"([^"]+)"/i,
      );
      if (domainMatch && domainMatch[1]?.trim()) {
        mostRecentHistoryDomainTitle = domainMatch[1].trim();
        break;
      }
      continue;
    }
    if (m.role !== 'assistant') continue;
    const prompt2Domain = (m as { phase2StructurePromptForDomain?: EngineOutlinePhase1DomainReport | null })
      .phase2StructurePromptForDomain;
    if (prompt2Domain?.title?.trim()) {
      mostRecentHistoryDomainTitle = prompt2Domain.title.trim();
      explicitConfirmedUnitTitle = prompt2Domain.title.trim();
      break;
    }
    const prompt2bDomain = (m as { phase2bStructurePromptForReport?: EngineOutlinePhase2AReport | null })
      .phase2bStructurePromptForReport;
    if (prompt2bDomain?.domainTitle?.trim()) {
      mostRecentHistoryDomainTitle = prompt2bDomain.domainTitle.trim();
      explicitConfirmedUnitTitle = prompt2bDomain.domainTitle.trim();
      break;
    }
    const prompt3Unit = (m as { phase3TopicsPromptForReport?: EngineOutlinePhase2BReport | null })
      .phase3TopicsPromptForReport;
    if (prompt3Unit?.unitTitle?.trim()) {
      mostRecentHistoryDomainTitle = prompt3Unit.unitTitle.trim();
      explicitConfirmedUnitTitle = prompt3Unit.unitTitle.trim();
      break;
    }
    const prompt5Unit = (m as { phase5SegmentsPromptForReport?: EngineOutlinePhase4Report | null })
      .phase5SegmentsPromptForReport;
    if (prompt5Unit?.unitTitle?.trim()) {
      mostRecentHistoryDomainTitle = prompt5Unit.unitTitle.trim();
      explicitConfirmedUnitTitle = prompt5Unit.unitTitle.trim();
      break;
    }
    if (m.phase5Report && Array.isArray(m.phase5Report.chapters) && m.phase5Report.chapters.length > 0) {
      mostRecentHistoryDomainTitle = m.phase5Report.unitTitle;
      break;
    }
    if (m.phase4Report && Array.isArray(m.phase4Report.chapters) && m.phase4Report.chapters.length > 0) {
      mostRecentHistoryDomainTitle = m.phase4Report.unitTitle;
      break;
    }
    if (m.phase3Report && Array.isArray(m.phase3Report.chapters) && m.phase3Report.chapters.length > 0) {
      mostRecentHistoryDomainTitle = m.phase3Report.unitTitle;
      break;
    }
    if (m.phase2bReport && Array.isArray(m.phase2bReport.chapters) && m.phase2bReport.chapters.length > 0) {
      mostRecentHistoryDomainTitle = m.phase2bReport.unitTitle;
      break;
    }
    if (Array.isArray(m.phase2Units) && m.phase2Units.length > 0 && m.phase2Units[0]?.unitTitle) {
      mostRecentHistoryDomainTitle = m.phase2Units[0].unitTitle;
      break;
    }
    if (m.phase2aReport && Array.isArray(m.phase2aReport.subdomains) && m.phase2aReport.subdomains.length > 0) {
      mostRecentHistoryDomainTitle = m.phase2aReport.domainTitle;
      break;
    }
  }
  const lineage = buildOutlineDomainLineage(history);
  // If the user explicitly confirmed a specific sibling Unit (e.g. Unit 2 of a multi-unit Domain), focus on that
  // exact Unit title so Phases 3–5 do not inherit reports from an earlier sibling Unit under the same Domain.
  const targetDomainFilter =
    explicitConfirmedUnitTitle || resolvedDomain?.title || mostRecentHistoryDomainTitle;
  let latestPhase5: EngineOutlinePhase5Report | null = null;
  let latestPhase4: EngineOutlinePhase4Report | null = null;
  let latestPhase3: EngineOutlinePhase3Report | null = null;
  let latestPhase2B: EngineOutlinePhase2BReport | null = null;
  let latestPhase2A: EngineOutlinePhase2AReport | null = null;
  for (let i = history.length - 1; i >= 0; i--) {
    const m = history[i];
    if (m.role !== 'assistant') continue;
    if (
      !latestPhase5 &&
      m.phase5Report &&
      Array.isArray(m.phase5Report.chapters) &&
      m.phase5Report.chapters.length > 0 &&
      matchesFocusedOutlineDomain(m.phase5Report.unitTitle, targetDomainFilter, lineage)
    ) {
      latestPhase5 = m.phase5Report;
    }
    if (
      !latestPhase4 &&
      m.phase4Report &&
      Array.isArray(m.phase4Report.chapters) &&
      m.phase4Report.chapters.length > 0 &&
      matchesFocusedOutlineDomain(m.phase4Report.unitTitle, targetDomainFilter, lineage)
    ) {
      latestPhase4 = m.phase4Report;
    }
    if (
      !latestPhase3 &&
      m.phase3Report &&
      Array.isArray(m.phase3Report.chapters) &&
      m.phase3Report.chapters.length > 0 &&
      matchesFocusedOutlineDomain(m.phase3Report.unitTitle, targetDomainFilter, lineage)
    ) {
      latestPhase3 = m.phase3Report;
    }
    if (!latestPhase2B) {
      const units =
        Array.isArray(m.phase2Units) && m.phase2Units.length > 0
          ? m.phase2Units
          : m.phase2bReport
            ? [m.phase2bReport]
            : [];
      const exactUnit =
        targetDomainFilter &&
        units.find(
          u =>
            Array.isArray(u.chapters) &&
            u.chapters.length > 0 &&
            normalizeOutlineTitle(u.unitTitle) === normalizeOutlineTitle(targetDomainFilter),
        );
      const matchedUnit =
        exactUnit ??
        units.find(
          u =>
            Array.isArray(u.chapters) &&
            u.chapters.length > 0 &&
            (matchesFocusedOutlineDomain(u.unitTitle, targetDomainFilter, lineage) ||
              (!explicitConfirmedUnitTitle &&
                u.domainTitle &&
                matchesFocusedOutlineDomain(u.domainTitle, targetDomainFilter, lineage))),
        );
      if (matchedUnit) {
        latestPhase2B = matchedUnit;
      }
    }
    if (
      !latestPhase2A &&
      m.phase2aReport &&
      Array.isArray(m.phase2aReport.subdomains) &&
      m.phase2aReport.subdomains.length > 0 &&
      matchesFocusedOutlineDomain(m.phase2aReport.domainTitle, targetDomainFilter, lineage)
    ) {
      latestPhase2A = m.phase2aReport;
    }
  }

  let domain =
    explicitConfirmedUnitTitle &&
    resolvedDomain &&
    !matchesFocusedOutlineDomain(explicitConfirmedUnitTitle, resolvedDomain.title, lineage)
      ? null
      : resolvedDomain;
  const fallbackTitle =
    explicitConfirmedUnitTitle ||
    latestPhase5?.unitTitle ||
    latestPhase4?.unitTitle ||
    latestPhase3?.unitTitle ||
    latestPhase2B?.unitTitle ||
    latestPhase2A?.domainTitle ||
    undefined;
  if (!domain && fallbackTitle && availableDomains.length > 0) {
    domain = findOutlinePhase1Domain(availableDomains, fallbackTitle, lineage) ?? null;
  }

  const focusedDomainTitle = domain?.title || fallbackTitle;
  const effectiveUnitFilter = explicitConfirmedUnitTitle || latestPhase2B?.unitTitle?.trim() || targetDomainFilter || focusedDomainTitle;
  const isFocused = (title: string) =>
    matchesFocusedOutlineDomain(title, effectiveUnitFilter, lineage);
  // From Phase 2 on, the Unit carries the title confirmed there, which can be one the user chose over the Domain's.
  const confirmedUnitTitle =
    explicitConfirmedUnitTitle ||
    (latestPhase2B && (isFocused(latestPhase2B.unitTitle) || (latestPhase2B.domainTitle && isFocused(latestPhase2B.domainTitle)))
      ? latestPhase2B.unitTitle.trim()
      : '');
  const focusedUnitTitle = confirmedUnitTitle || focusedDomainTitle;
  const lines: string[] = [];

  if (domain) {
    lines.push(`PHASE 1 DOMAIN ALIGNMENT CONTEXT ("${domain.title}"${domain.unitId ? ` [unitId: ${domain.unitId}]` : ''}):`);
    if (domain.alignedScope.length > 0) {
      lines.push(
        `  • Aligned Scope / Subdomains (${domain.alignedScope.length}): ` +
          domain.alignedScope
            .map(e => {
              const secList = (readCardSections(e.sections) ?? []).map(sec =>
                sec.items ? `${sec.title} (${sec.items.join(', ')})` : sec.title,
              );
              return (
                `${e.title}${e.coordinates?.length ? ` [id: ${e.coordinates.join(', ')}]` : ''} (${e.description})` +
                (secList.length > 0 ? ` [Sections: ${secList.join('; ')}]` : '')
              );
            })
            .join(' | '),
      );
    }
    if (domain.missingScope.length > 0) {
      lines.push(
        `  • Missing / Upgrade Scope (${domain.missingScope.length}): ` +
          domain.missingScope
            .map(e => {
              const secList = (readCardSections(e.sections) ?? []).map(sec =>
                sec.items ? `${sec.title} (${sec.items.join(', ')})` : sec.title,
              );
              return (
                `${e.title} [${e.action}]${e.coordinates?.length ? ` [id: ${e.coordinates.join(', ')}]` : ''} (${e.description})` +
                (secList.length > 0 ? ` [Sections: ${secList.join('; ')}]` : '')
              );
            })
            .join(' | '),
      );
    }
    if (domain.outOfScope.length > 0) {
      lines.push(
        `  • Out of Scope / Excluded (${domain.outOfScope.length}): ` +
          domain.outOfScope.map(e => e.title).join(', '),
      );
    }
  }

  if (latestPhase2A && isFocused(latestPhase2A.domainTitle)) {
    lines.push(`PHASE 2A CONFIRMED SECTIONS ("${latestPhase2A.domainTitle}"):`);
    latestPhase2A.subdomains.forEach((sd, idx) => {
      const coords = sd.alignedItems.flatMap(a => a.coordinates ?? []);
      const gaps = sd.missingItems.map(m => `${m.title} [${m.action}]`);
      // The Sections the report lists under this Section, which the user may choose as the Phase 2B chapters.
      const listed = (readCardSections(sd.sections) ?? []).map(section =>
        section.items ? `${section.title} (${section.items.join(', ')})` : section.title,
      );
      lines.push(
        `  • Section ${idx + 1}: "${sd.title}"${sd.existingChapterId ? ` [existingChapterId: ${sd.existingChapterId}]` : ''}${sd.existingChapterTitle ? ` [existing chapter: ${sd.existingChapterTitle}]` : ''} — ${sd.rationale}` +
          (coords.length > 0 ? ` | Coordinates: [id: ${coords.join(', ')}]` : '') +
          (gaps.length > 0 ? ` | Integrated Gaps: ${gaps.join(', ')}` : '') +
          (sd.estimatedTopics.length > 0 ? ` | Planned Topics: ${sd.estimatedTopics.join(', ')}` : '') +
          (listed.length > 0 ? ` | Sections listed under it: ${listed.join('; ')}` : ''),
      );
    });
  }

  if (latestPhase2B && (isFocused(latestPhase2B.unitTitle) || (latestPhase2B.domainTitle && isFocused(latestPhase2B.domainTitle)))) {
    lines.push(`PHASE 2 CONFIRMED COURSE STRUCTURE (Unit "${latestPhase2B.unitTitle}" [unitId: ${latestPhase2B.unitId}]):`);
    latestPhase2B.chapters.forEach((ch, idx) => {
      const listedSections = (readCardSections(ch.sections) ?? []).map(sec =>
        sec.items?.length ? `${sec.title} (${sec.items.join(', ')})` : sec.title,
      );
      lines.push(
        `  • Chapter ${idx + 1}: "${ch.chapter}" [id: ${ch.id}]${ch.existingChapterId ? ` [existingChapterId: ${ch.existingChapterId}]` : ''}${ch.existingChapterTitle ? ` [existing chapter: ${ch.existingChapterTitle}]` : ''} — ${ch.rationale}` +
          (ch.coordinates?.length ? ` | Coordinates: [id: ${ch.coordinates.join(', ')}]` : '') +
          (ch.alignedItems?.length ? ` | Aligned Headings: ${ch.alignedItems.join(', ')}` : '') +
          (ch.integratedGaps?.length ? ` | Integrated Gaps: ${ch.integratedGaps.join(', ')}` : '') +
          (listedSections.length > 0 ? ` | Chapter Sections: ${listedSections.join('; ')}` : '') +
          (typeof ch.estimatedTopics === 'number' ? ` | Estimated Topics: ${ch.estimatedTopics}` : ''),
      );
    });
  }

  if (latestPhase3 && isFocused(latestPhase3.unitTitle)) {
    lines.push(`PHASE 3 CONFIRMED CHAPTER CONTENTS (Unit "${latestPhase3.unitTitle}" [unitId: ${latestPhase3.unitId}]):`);
    latestPhase3.chapters.forEach((ch, idx) => {
      const topicSummary = ch.topics
        .map(
          t =>
            `${t.title} [id: ${t.id}]${t.existingTopicId ? ` [existingTopicId: ${t.existingTopicId}]` : ''}${t.coordinates?.length ? ` [coords: ${t.coordinates.join(', ')}]` : ''}` +
            `${t.alignedObjectives?.length ? ` [Obj ${t.alignedObjectives.join(',')}]` : ''} (${t.sourceType}${t.scopeNote ? ` — ${t.scopeNote}` : ''})`,
        )
        .join('; ');
      lines.push(
        `  • Chapter ${idx + 1}: "${ch.chapter}" [id: ${ch.id}]${ch.existingChapterId ? ` [existingChapterId: ${ch.existingChapterId}]` : ''} | Objectives: ${ch.objectives.length} | Prerequisites: ${ch.prerequisites.length} | Topics (${ch.topics.length}): ${topicSummary}`,
      );
      if (ch.description) {
        lines.push(`    - Description: "${ch.description}"`);
      }
      if (ch.objectives.length > 0) {
        lines.push(
          `    - 4 Bloom Objectives: ${ch.objectives.map((o, oIdx) => `[Obj ${oIdx + 1}] "${o}"`).join(' | ')}`,
        );
      }
      if (ch.prerequisites.length > 0) {
        lines.push(
          `    - Prerequisites ("I know..."): ${ch.prerequisites.map((p, pIdx) => `[P${pIdx + 1}] "${p}"`).join(' | ')}`,
        );
      }
    });
  }

  if (latestPhase4 && isFocused(latestPhase4.unitTitle)) {
    lines.push(`PHASE 4 CONFIRMED MAPPED CONTENTS & 5-PART TEACHER COMMENTS (Unit "${latestPhase4.unitTitle}" [unitId: ${latestPhase4.unitId}]):`);
    latestPhase4.chapters.forEach((ch, idx) => {
      const topicDetails = ch.topics
        .map((t, tIdx) => {
          const hdrs = t.headers
            .map(h => {
              const contentBlock = h.content ? ` — Content: "${h.content}"` : '';
              const commentBlock = h.comment ? ` | Comment (5-Part Teacher Guide): "${h.comment}"` : '';
              return `${h.title}${h.coordinates?.length ? ` [id: ${h.coordinates.join(', ')}]` : ''}${h.existingHeaderId ? ` [existingHeaderId: ${h.existingHeaderId}]` : ''} (${h.sourceType}, 5-part comment: ${h.hasAllFiveParts ? 'complete' : 'authored'}${contentBlock}${commentBlock})`;
            })
            .join(', ');
          const plannedSegs = resolveTopicPlannedSegments(t, idx, tIdx).slice(0, 3);
          const plannedBlock =
            plannedSegs.length > 0
              ? ` | Planned Segments (max 3): ${plannedSegs
                  .map(
                    (ps, psIdx) =>
                      `Segment ${idx + 1}.${tIdx + 1}.${psIdx + 1} "${ps.title}" [id: ${ps.id}] (Analysis: "${ps.analysis}")`,
                  )
                  .join('; ')}`
              : '';
          return `${t.title} [id: ${t.id}] [${t.headers.length} header(s): ${hdrs}]${plannedBlock}`;
        })
        .join(' | ');
      lines.push(`  • Chapter ${idx + 1}: "${ch.chapter}" — ${topicDetails}`);
    });
  }

  if (latestPhase5 && isFocused(latestPhase5.unitTitle)) {
    lines.push(`PHASE 5 CONFIRMED CHRONOLOGICAL SEGMENTS (Unit "${latestPhase5.unitTitle}" [unitId: ${latestPhase5.unitId}]):`);
    latestPhase5.chapters.forEach((ch, idx) => {
      const topicDetails = ch.topics
        .map(t => {
          const segs = t.segments
            .map((s, sIdx) => {
              const screenBlock = s.content ? ` — Screen: "${s.content}"` : '';
              const scriptBlock = s.comment ? ` | Script: "${s.comment}"` : '';
              return `${sIdx + 1}. ${s.title} [id: ${s.id}]${s.existingSegmentId ? ` [existingSegmentId: ${s.existingSegmentId}]` : ''}${s.sourceHeaderIds?.length ? ` [headers: ${s.sourceHeaderIds.join(', ')}]` : ''}${screenBlock}${scriptBlock}`;
            })
            .join('; ');
          return `${t.title} [id: ${t.id}] [${t.segments.length} segment(s): ${segs}]`;
        })
        .join(' | ');
      lines.push(`  • Chapter ${idx + 1}: "${ch.chapter}" — ${topicDetails}`);
    });
  }

  return {
    domain,
    ...(focusedUnitTitle ? { focusedDomainTitle: focusedUnitTitle } : {}),
    ...(lines.length > 0 ? { focusedDomainSummary: lines.join('\n') } : {}),
  };
}

export interface FocusedDomainPhaseReportsBundle {
  domainTitle?: string;
  phase1Domain: EngineOutlinePhase1DomainReport | null;
  allPhase1Domains: EngineOutlinePhase1DomainReport[];
  phase2aReport: EngineOutlinePhase2AReport | null;
  phase2bReport: EngineOutlinePhase2BReport | null;
  phase3Report: EngineOutlinePhase3Report | null;
  phase4Report: EngineOutlinePhase4Report | null;
  phase5Report: EngineOutlinePhase5Report | null;
}

export function extractFocusedDomainPhaseReports(
  history: readonly {
    role: 'user' | 'assistant';
    text: string;
    phase1Domains?: EngineOutlinePhase1DomainReport[];
    phase2aReport?: EngineOutlinePhase2AReport;
    phase2bReport?: EngineOutlinePhase2BReport;
    phase2Units?: EngineOutlinePhase2BReport[];
    phase3Report?: EngineOutlinePhase3Report;
    phase4Report?: EngineOutlinePhase4Report;
    phase5Report?: EngineOutlinePhase5Report;
  }[],
  targetDomainTitle?: string | null,
): FocusedDomainPhaseReportsBundle {
  const allPhase1Domains = extractAvailablePhase1Domains(history);
  let mostRecentHistoryTitle: string | undefined;
  let explicitConfirmedUnitTitle: string | undefined;
  for (let i = history.length - 1; i >= 0; i--) {
    const m = history[i];
    if (m.role === 'user') {
      const unitMatch = String(m.text ?? '').match(
        /\bConfirmed\s+(?:Course\s+Structure|Chapter\s+(?:Pedagogical\s+)?Contents|Content\s+Mapping|Segmentation)\s+for\s+Unit\s+"([^"]+)"/i,
      );
      if (unitMatch && unitMatch[1]?.trim()) {
        mostRecentHistoryTitle = unitMatch[1].trim();
        explicitConfirmedUnitTitle = unitMatch[1].trim();
        break;
      }
      const domainMatch = String(m.text ?? '').match(
        /\b(?:Proceed\s+with\s+(?:Phase\s*1\s+)?(?:Domain\s+)?|Approved\s+Domain\s+)"([^"]+)"/i,
      );
      if (domainMatch && domainMatch[1]?.trim()) {
        mostRecentHistoryTitle = domainMatch[1].trim();
        break;
      }
      continue;
    }
    if (m.role !== 'assistant') continue;
    const prompt2Domain = (m as { phase2StructurePromptForDomain?: EngineOutlinePhase1DomainReport | null })
      .phase2StructurePromptForDomain;
    if (prompt2Domain?.title?.trim()) {
      mostRecentHistoryTitle = prompt2Domain.title.trim();
      explicitConfirmedUnitTitle = prompt2Domain.title.trim();
      break;
    }
    const prompt2bDomain = (m as { phase2bStructurePromptForReport?: EngineOutlinePhase2AReport | null })
      .phase2bStructurePromptForReport;
    if (prompt2bDomain?.domainTitle?.trim()) {
      mostRecentHistoryTitle = prompt2bDomain.domainTitle.trim();
      explicitConfirmedUnitTitle = prompt2bDomain.domainTitle.trim();
      break;
    }
    const prompt3Unit = (m as { phase3TopicsPromptForReport?: EngineOutlinePhase2BReport | null })
      .phase3TopicsPromptForReport;
    if (prompt3Unit?.unitTitle?.trim()) {
      mostRecentHistoryTitle = prompt3Unit.unitTitle.trim();
      explicitConfirmedUnitTitle = prompt3Unit.unitTitle.trim();
      break;
    }
    const prompt5Unit = (m as { phase5SegmentsPromptForReport?: EngineOutlinePhase4Report | null })
      .phase5SegmentsPromptForReport;
    if (prompt5Unit?.unitTitle?.trim()) {
      mostRecentHistoryTitle = prompt5Unit.unitTitle.trim();
      explicitConfirmedUnitTitle = prompt5Unit.unitTitle.trim();
      break;
    }
    if (m.phase5Report?.unitTitle) {
      mostRecentHistoryTitle = m.phase5Report.unitTitle;
      break;
    }
    if (m.phase4Report?.unitTitle) {
      mostRecentHistoryTitle = m.phase4Report.unitTitle;
      break;
    }
    if (m.phase3Report?.unitTitle) {
      mostRecentHistoryTitle = m.phase3Report.unitTitle;
      break;
    }
    if (m.phase2bReport?.unitTitle) {
      mostRecentHistoryTitle = m.phase2bReport.unitTitle;
      break;
    }
    if (Array.isArray(m.phase2Units) && m.phase2Units[0]?.unitTitle) {
      mostRecentHistoryTitle = m.phase2Units[0].unitTitle;
      break;
    }
    if (m.phase2aReport?.domainTitle) {
      mostRecentHistoryTitle = m.phase2aReport.domainTitle;
      break;
    }
  }
  const lineage = buildOutlineDomainLineage(history);
  const trimmedTarget = targetDomainTitle?.trim();
  const domainFilter =
    explicitConfirmedUnitTitle &&
    (!trimmedTarget || matchesFocusedOutlineDomain(explicitConfirmedUnitTitle, trimmedTarget, lineage))
      ? explicitConfirmedUnitTitle
      : trimmedTarget || explicitConfirmedUnitTitle || mostRecentHistoryTitle || undefined;

  let phase5Report: EngineOutlinePhase5Report | null = null;
  let phase4Report: EngineOutlinePhase4Report | null = null;
  let phase3Report: EngineOutlinePhase3Report | null = null;
  let phase2bReport: EngineOutlinePhase2BReport | null = null;
  let phase2aReport: EngineOutlinePhase2AReport | null = null;

  const matchesFilter = (title: string | undefined, filter: string | undefined) =>
    matchesFocusedOutlineDomain(title ?? '', filter, lineage);

  const collectForFilter = (filter: string | undefined) => {
    for (let i = history.length - 1; i >= 0; i--) {
      const m = history[i];
      if (m.role !== 'assistant') continue;
      if (
        !phase5Report &&
        m.phase5Report &&
        Array.isArray(m.phase5Report.chapters) &&
        m.phase5Report.chapters.length > 0 &&
        matchesFilter(m.phase5Report.unitTitle, filter)
      ) {
        phase5Report = m.phase5Report;
      }
      if (
        !phase4Report &&
        m.phase4Report &&
        Array.isArray(m.phase4Report.chapters) &&
        m.phase4Report.chapters.length > 0 &&
        matchesFilter(m.phase4Report.unitTitle, filter)
      ) {
        phase4Report = m.phase4Report;
      }
      if (
        !phase3Report &&
        m.phase3Report &&
        Array.isArray(m.phase3Report.chapters) &&
        m.phase3Report.chapters.length > 0 &&
        matchesFilter(m.phase3Report.unitTitle, filter)
      ) {
        phase3Report = m.phase3Report;
      }
      if (!phase2bReport) {
        const candidateUnits = Array.isArray(m.phase2Units) && m.phase2Units.length > 0
          ? m.phase2Units
          : m.phase2bReport
            ? [m.phase2bReport]
            : [];
        const exactUnit =
          filter &&
          candidateUnits.find(
            u =>
              u &&
              Array.isArray(u.chapters) &&
              u.chapters.length > 0 &&
              normalizeOutlineTitle(u.unitTitle) === normalizeOutlineTitle(filter),
          );
        if (exactUnit) {
          phase2bReport = exactUnit;
        } else {
          for (const u of candidateUnits) {
            if (
              u &&
              Array.isArray(u.chapters) &&
              u.chapters.length > 0 &&
              (matchesFilter(u.unitTitle, filter) ||
                (!explicitConfirmedUnitTitle && u.domainTitle && matchesFilter(u.domainTitle, filter)))
            ) {
              phase2bReport = u;
              break;
            }
          }
        }
      }
      if (
        !phase2aReport &&
        m.phase2aReport &&
        Array.isArray(m.phase2aReport.subdomains) &&
        m.phase2aReport.subdomains.length > 0 &&
        matchesFilter(m.phase2aReport.domainTitle, filter)
      ) {
        phase2aReport = m.phase2aReport;
      }
    }
  };

  collectForFilter(domainFilter);
  const targetMatchesKnownDomain = Boolean(
    domainFilter &&
      allPhase1Domains.some(
        d =>
          normalizeOutlineTitle(d.title) === normalizeOutlineTitle(domainFilter) ||
          matchesFocusedOutlineDomain(d.title, domainFilter, lineage),
      ),
  );
  const recentBelongsToDifferentDomain = Boolean(
    allPhase1Domains.length > 1 &&
      targetMatchesKnownDomain &&
      mostRecentHistoryTitle &&
      domainFilter &&
      !matchesFocusedOutlineDomain(mostRecentHistoryTitle, domainFilter, lineage),
  );
  if (
    mostRecentHistoryTitle &&
    mostRecentHistoryTitle !== domainFilter &&
    !recentBelongsToDifferentDomain &&
    !phase5Report &&
    !phase4Report &&
    !phase3Report &&
    !phase2bReport
  ) {
    collectForFilter(mostRecentHistoryTitle);
  }

  const phase1Domain =
    (phase2bReport?.domainTitle
      ? findOutlinePhase1Domain(allPhase1Domains, phase2bReport.domainTitle, lineage)
      : null) ??
    (phase2aReport?.domainTitle
      ? findOutlinePhase1Domain(allPhase1Domains, phase2aReport.domainTitle, lineage)
      : null) ??
    (domainFilter
      ? findOutlinePhase1Domain(allPhase1Domains, domainFilter, lineage)
      : null) ??
    (!recentBelongsToDifferentDomain && mostRecentHistoryTitle
      ? findOutlinePhase1Domain(allPhase1Domains, mostRecentHistoryTitle, lineage)
      : null) ??
    history
      .map(
        m =>
          (m as { phase2StructurePromptForDomain?: EngineOutlinePhase1DomainReport | null })
            .phase2StructurePromptForDomain ?? null,
      )
      .find(
        d =>
          d &&
          domainFilter &&
          matchesFocusedOutlineDomain(d.title, domainFilter, lineage),
      ) ??
    (allPhase1Domains.length === 1 ? allPhase1Domains[0] : null) ??
    null;

  return {
    domainTitle:
      phase5Report?.unitTitle ||
      phase4Report?.unitTitle ||
      phase3Report?.unitTitle ||
      phase2bReport?.unitTitle ||
      domainFilter ||
      phase1Domain?.title,
    phase1Domain,
    allPhase1Domains,
    phase2aReport,
    phase2bReport,
    phase3Report,
    phase4Report,
    phase5Report,
  };
}

export interface CompiledOutlinePhase6Result {
  after: any[];
  report: {
    summary: string[];
    changes: Array<{
      title: string;
      description: string;
      reason: string;
      action: 'added' | 'updated' | 'removed';
      path: (string | number)[];
    }>;
    warnings: string[];
  };
}

/**
 * Deterministically compiles the confirmed plain-text curriculum across Phases 1 through 5
 * (`phase2bReport`, `phase3Report`, `phase4Report`, `phase5Report`) into a strict
 * `Aura_Source.final_structure` JSON array (`after`) and a validated `ReviewReport` (`report`),
 * merging non-destructively with any existing Units in `existingOutline` (`before`).
 */
export interface OutlinePhaseOverviewCardItem {
  id: string;
  title: string;
  subtitle: string;
  phase: 1 | 2 | 3 | 4 | 5 | 6;
  status: 'completed' | 'in_progress' | 'unfinished';
  domainReport?: EngineOutlinePhase1DomainReport;
  allPhase1Domains?: EngineOutlinePhase1DomainReport[];
  phase2bReport?: EngineOutlinePhase2BReport;
  phase3Report?: EngineOutlinePhase3Report;
  phase4Report?: EngineOutlinePhase4Report;
  phase5Report?: EngineOutlinePhase5Report;
}

export interface OutlinePhaseOverviewPhaseGroup {
  phase: 1 | 2 | 3 | 4 | 5 | 6;
  label: string;
  shortLabel: string;
  status: 'completed' | 'in_progress' | 'unfinished' | 'locked';
  totalCount: number;
  completedCount: number;
  unfinishedCount: number;
  cards: OutlinePhaseOverviewCardItem[];
}

export interface OutlinePhaseOverviewSummary {
  activePhase: 1 | 2 | 3 | 4 | 5 | 6;
  totalUnfinishedCards: number;
  phases: OutlinePhaseOverviewPhaseGroup[];
}

export function buildOutlinePhaseOverview(
  history: ReadonlyArray<{
    role: string;
    text: string;
    phase1Domains?: EngineOutlinePhase1DomainReport[] | null;
    phase2aReport?: EngineOutlinePhase2AReport | null;
    phase2bReport?: EngineOutlinePhase2BReport | null;
    phase2Units?: EngineOutlinePhase2BReport[] | null;
    phase3Report?: EngineOutlinePhase3Report | null;
    phase4Report?: EngineOutlinePhase4Report | null;
    phase5Report?: EngineOutlinePhase5Report | null;
    confirmAction?: {
      summary?: string;
      refinedPrompt?: string;
      status?: string;
    } | null;
    generatedResult?: {
      title?: string;
      status?: string;
      outlineWorkflow?: {
        unitId?: string;
        unitTitle?: string;
      };
      snapshot?: {
        after?: unknown;
      };
    } | null;
    proposalStatus?: string | null;
  }>,
  existingOutlineUnits?: ReadonlyArray<{ id?: string; title?: string; unit?: string }> | null,
): OutlinePhaseOverviewSummary {
  const lineage = buildOutlineDomainLineage(
    history as ReadonlyArray<{
      role: string;
      text?: string;
      phase1Domains?: EngineOutlinePhase1DomainReport[] | null;
      phase2aReport?: EngineOutlinePhase2AReport | null;
      phase2bReport?: EngineOutlinePhase2BReport | null;
      phase2Units?: EngineOutlinePhase2BReport[] | null;
    }>,
  );
  const allPhase1Domains = extractAvailablePhase1Domains(
    history as ReadonlyArray<{
      role: string;
      text: string;
      phase1Domains?: EngineOutlinePhase1DomainReport[] | null;
    }>,
    existingOutlineUnits,
  );

  // Collect all unique Phase 2 Unit reports in chronological order (latest version wins per unitTitle)
  const phase2UnitsMap = new Map<string, EngineOutlinePhase2BReport>();
  const phase3ReportsMap = new Map<string, EngineOutlinePhase3Report>();
  const phase4ReportsMap = new Map<string, EngineOutlinePhase4Report>();
  const phase5ReportsMap = new Map<string, EngineOutlinePhase5Report>();
  const phase6CompiledTitles = new Set<string>();
  const phase6StartedTitles = new Set<string>();
  let pendingPhase6Title = '';

  for (const msg of history) {
    if (msg.role === 'user') {
      const m6 = String(msg.text ?? '').match(
        /\bConfirmed\s+Segmentation\s+for\s+Unit\s+"([^"]+)"[\s\S]*?\bPhase\s*6\b/i,
      );
      if (m6?.[1]?.trim()) {
        pendingPhase6Title = m6[1].trim();
        phase6StartedTitles.add(normalizeOutlineTitle(pendingPhase6Title));
      }
      continue;
    }
    if (msg.role !== 'assistant') continue;
    const p2List =
      Array.isArray(msg.phase2Units) && msg.phase2Units.length > 0
        ? msg.phase2Units
        : msg.phase2bReport
          ? [msg.phase2bReport]
          : [];
    for (const u of p2List) {
      if (u && Array.isArray(u.chapters) && u.chapters.length > 0 && u.unitTitle?.trim()) {
        phase2UnitsMap.set(normalizeOutlineTitle(u.unitTitle), u);
      }
    }
    if (
      msg.phase3Report &&
      Array.isArray(msg.phase3Report.chapters) &&
      msg.phase3Report.chapters.length > 0 &&
      msg.phase3Report.unitTitle?.trim()
    ) {
      phase3ReportsMap.set(normalizeOutlineTitle(msg.phase3Report.unitTitle), msg.phase3Report);
    }
    if (
      msg.phase4Report &&
      Array.isArray(msg.phase4Report.chapters) &&
      msg.phase4Report.chapters.length > 0 &&
      msg.phase4Report.unitTitle?.trim()
    ) {
      phase4ReportsMap.set(normalizeOutlineTitle(msg.phase4Report.unitTitle), msg.phase4Report);
    }
    if (
      msg.phase5Report &&
      Array.isArray(msg.phase5Report.chapters) &&
      msg.phase5Report.chapters.length > 0 &&
      msg.phase5Report.unitTitle?.trim()
    ) {
      phase5ReportsMap.set(normalizeOutlineTitle(msg.phase5Report.unitTitle), msg.phase5Report);
    }
    if (msg.confirmAction) {
      const m =
        String(msg.confirmAction.refinedPrompt ?? '').match(
          /PHASE\s+[2345]\s+CONFIRMED\s+[^(\n]+\(Unit\s+"([^"]+)"/i,
        ) ??
          String(msg.confirmAction.summary ?? '').match(/Unit\s+"([^"]+)"/i);
      if (m?.[1]?.trim()) {
        phase6StartedTitles.add(normalizeOutlineTitle(m[1].trim()));
      }
    }
    if (
      msg.generatedResult &&
      (msg.proposalStatus === 'approved' || msg.generatedResult.status === 'approved')
    ) {
      const approvedUnitTitle =
        msg.generatedResult.outlineWorkflow?.unitTitle ||
        (typeof (msg.generatedResult as { title?: string }).title === 'string'
          ? (msg.generatedResult as { title?: string }).title
              ?.match(/^Outline:\s+(.+?)\s+—\s+Phase\s*6/i)?.[1]
              ?.trim()
          : undefined) ||
        pendingPhase6Title;
      if (approvedUnitTitle) {
        phase6CompiledTitles.add(normalizeOutlineTitle(approvedUnitTitle));
      }
    }
  }

  for (const existing of existingOutlineUnits ?? []) {
    const t = String(existing.unit ?? existing.title ?? '').trim();
    if (t) phase6CompiledTitles.add(normalizeOutlineTitle(t));
  }

  const allPhase2Units = Array.from(phase2UnitsMap.values());
  const allPhase3Reports = Array.from(phase3ReportsMap.values());
  const allPhase4Reports = Array.from(phase4ReportsMap.values());
  const allPhase5Reports = Array.from(phase5ReportsMap.values());

  const isUnitDoneInPhase6 = (unitTitle: string): boolean => {
    const norm = normalizeOutlineTitle(unitTitle);
    if (!norm) return false;
    if (phase6CompiledTitles.has(norm)) return true;
    for (const compiled of phase6CompiledTitles) {
      if (
        compiled &&
        (compiled.includes(norm) ||
          norm.includes(compiled) ||
          matchesFocusedOutlineDomain(compiled, norm, lineage))
      ) {
        return true;
      }
    }
    return false;
  };

  const findMatchingReport = <T extends { unitTitle: string }>(
    reports: T[],
    unitTitle: string,
  ): T | undefined => {
    const norm = normalizeOutlineTitle(unitTitle);
    return (
      reports.find(r => normalizeOutlineTitle(r.unitTitle) === norm) ??
      reports.find(r => matchesFocusedOutlineDomain(r.unitTitle, unitTitle, lineage))
    );
  };

  // Phase 1 cards: all domains from Phase 1
  const phase1Cards: OutlinePhaseOverviewCardItem[] = allPhase1Domains.map((dom, idx) => {
    const childUnits = allPhase2Units.filter(
      u =>
        matchesFocusedOutlineDomain(u.unitTitle, dom.title, lineage) ||
        (u.domainTitle && matchesFocusedOutlineDomain(u.domainTitle, dom.title, lineage)),
    );
    const hasPhase2 = childUnits.length > 0;
    const allChildrenDone =
      hasPhase2 &&
      childUnits.every(u => {
        const p5 = findMatchingReport(allPhase5Reports, u.unitTitle);
        return (p5 && isOutlinePhase5ReportComplete(p5)) || isUnitDoneInPhase6(u.unitTitle);
      });
    const status: OutlinePhaseOverviewCardItem['status'] = allChildrenDone
      ? 'completed'
      : hasPhase2
        ? 'in_progress'
        : 'unfinished';
    const gaps = dom.stats?.missing ?? 0;
    return {
      id: `p1-${dom.id || idx}`,
      title: dom.title,
      subtitle: `${dom.alignedScope.length + dom.missingScope.length} subdomain(s)${gaps > 0 ? ` · ${gaps} gap(s)` : ''}`,
      phase: 1,
      status,
      domainReport: dom,
      allPhase1Domains,
    };
  });

  // Phase 2 cards: all Phase 2 Unit cards
  const phase2Cards: OutlinePhaseOverviewCardItem[] = allPhase2Units.map((u, idx) => {
    const p3 = findMatchingReport(allPhase3Reports, u.unitTitle);
    const p4 = findMatchingReport(allPhase4Reports, u.unitTitle);
    const p5 = findMatchingReport(allPhase5Reports, u.unitTitle);
    const isCompleted = Boolean(p3 && p3.chapters.length > 0);
    const isInProgress = !isCompleted && Boolean(p4 || p5);
    return {
      id: `p2-${u.unitId || idx}`,
      title: u.unitTitle,
      subtitle: `${u.chapters.length} chapter(s)`,
      phase: 2,
      status: isCompleted ? 'completed' : isInProgress ? 'in_progress' : 'unfinished',
      phase2bReport: u,
    };
  });

  // Phase 3 cards: Units that have Phase 3 reports + Units from Phase 2 that haven't finished Phase 3 yet
  const phase3Cards: OutlinePhaseOverviewCardItem[] = allPhase2Units.map((u, idx) => {
    const p3 = findMatchingReport(allPhase3Reports, u.unitTitle);
    const p4 = findMatchingReport(allPhase4Reports, u.unitTitle);
    const hasP3 = Boolean(p3 && p3.chapters.length > 0);
    const hasP4 = Boolean(p4 && isOutlinePhase4ReportComplete(p4));
    const totalTopics = p3 ? p3.chapters.reduce((s, c) => s + c.topics.length, 0) : 0;
    return {
      id: `p3-${u.unitId || idx}`,
      title: u.unitTitle,
      subtitle: hasP3
        ? `${p3!.chapters.length} chapter(s) · ${totalTopics} topic(s)`
        : `${u.chapters.length} chapter(s) · Ready for Phase 3`,
      phase: 3,
      status: hasP4 ? 'completed' : hasP3 ? 'in_progress' : 'unfinished',
      phase2bReport: u,
      ...(p3 ? { phase3Report: p3 } : {}),
    };
  });

  // Phase 4 cards: Units that have Phase 3 or Phase 4 reports (including Phase 3 reports not listed in phase2Units)
  const phase4CandidateUnits: Array<{
    unitId: string;
    unitTitle: string;
    phase2bReport?: EngineOutlinePhase2BReport;
    phase3Report?: EngineOutlinePhase3Report;
    phase4Report?: EngineOutlinePhase4Report;
  }> = [];
  const seenPhase4Keys = new Set<string>();
  for (const u of allPhase2Units) {
    const p3 = findMatchingReport(allPhase3Reports, u.unitTitle);
    const p4 = findMatchingReport(allPhase4Reports, u.unitTitle);
    if (!p3 && !p4) continue;
    const key = normalizeOutlineTitle(p4?.unitTitle || p3?.unitTitle || u.unitTitle);
    seenPhase4Keys.add(key);
    phase4CandidateUnits.push({
      unitId: u.unitId,
      unitTitle: p4?.unitTitle || p3?.unitTitle || u.unitTitle,
      phase2bReport: u,
      phase3Report: p3,
      phase4Report: p4,
    });
  }
  for (const p3 of allPhase3Reports) {
    const key = normalizeOutlineTitle(p3.unitTitle);
    if (seenPhase4Keys.has(key)) continue;
    seenPhase4Keys.add(key);
    const p4 = findMatchingReport(allPhase4Reports, p3.unitTitle);
    phase4CandidateUnits.push({
      unitId: p3.unitId,
      unitTitle: p4?.unitTitle || p3.unitTitle,
      phase3Report: p3,
      phase4Report: p4,
    });
  }
  for (const p4 of allPhase4Reports) {
    const key = normalizeOutlineTitle(p4.unitTitle);
    if (seenPhase4Keys.has(key)) continue;
    seenPhase4Keys.add(key);
    phase4CandidateUnits.push({
      unitId: p4.unitId,
      unitTitle: p4.unitTitle,
      phase4Report: p4,
    });
  }
  const phase4Cards: OutlinePhaseOverviewCardItem[] = phase4CandidateUnits.map((u, idx) => {
    const p3 = u.phase3Report;
    const p4 = u.phase4Report;
    const p5 = findMatchingReport(allPhase5Reports, u.unitTitle);
    const p4Complete = Boolean(p4 && isOutlinePhase4ReportComplete(p4));
    const p5Started = Boolean(p5 && p5.chapters.length > 0);
    const allTopics = p4 ? p4.chapters.flatMap(c => c.topics) : [];
    const mappedCount = allTopics.filter(isOutlinePhase4TopicComplete).length;
    return {
      id: `p4-${u.unitId || idx}`,
      title: u.unitTitle,
      subtitle: p4
        ? `${mappedCount}/${allTopics.length} topic(s) mapped`
        : `Ready for Phase 4 Content Mapping`,
      phase: 4,
      status: p5Started || p4Complete ? 'completed' : p4 ? 'in_progress' : 'unfinished',
      ...(u.phase2bReport ? { phase2bReport: u.phase2bReport } : {}),
      ...(p3 ? { phase3Report: p3 } : {}),
      ...(p4 ? { phase4Report: p4 } : {}),
    };
  });

  // Phase 5 cards: Units that have Phase 4 or Phase 5 reports
  const phase5CandidateUnits: Array<{
    unitId: string;
    unitTitle: string;
    phase2bReport?: EngineOutlinePhase2BReport;
    phase4Report?: EngineOutlinePhase4Report;
    phase5Report?: EngineOutlinePhase5Report;
  }> = [];
  const seenPhase5Keys = new Set<string>();
  for (const u of allPhase2Units) {
    const p4 = findMatchingReport(allPhase4Reports, u.unitTitle);
    const p5 = findMatchingReport(allPhase5Reports, u.unitTitle);
    if (!p4 && !p5) continue;
    const key = normalizeOutlineTitle(p5?.unitTitle || p4?.unitTitle || u.unitTitle);
    seenPhase5Keys.add(key);
    phase5CandidateUnits.push({
      unitId: u.unitId,
      unitTitle: p5?.unitTitle || p4?.unitTitle || u.unitTitle,
      phase2bReport: u,
      phase4Report: p4,
      phase5Report: p5,
    });
  }
  for (const p4 of allPhase4Reports) {
    const key = normalizeOutlineTitle(p4.unitTitle);
    if (seenPhase5Keys.has(key)) continue;
    seenPhase5Keys.add(key);
    const p5 = findMatchingReport(allPhase5Reports, p4.unitTitle);
    phase5CandidateUnits.push({
      unitId: p4.unitId,
      unitTitle: p5?.unitTitle || p4.unitTitle,
      phase4Report: p4,
      phase5Report: p5,
    });
  }
  for (const p5 of allPhase5Reports) {
    const key = normalizeOutlineTitle(p5.unitTitle);
    if (seenPhase5Keys.has(key)) continue;
    seenPhase5Keys.add(key);
    phase5CandidateUnits.push({
      unitId: p5.unitId,
      unitTitle: p5.unitTitle,
      phase5Report: p5,
    });
  }
  const phase5Cards: OutlinePhaseOverviewCardItem[] = phase5CandidateUnits.map((u, idx) => {
    const p4 = u.phase4Report;
    const p5 = u.phase5Report;
    const p5Complete = Boolean(p5 && isOutlinePhase5ReportComplete(p5));
    const allSegs = p5 ? p5.chapters.flatMap(c => c.topics.flatMap(t => t.segments)) : [];
    const doneSegs = allSegs.filter(s => isOutlinePhase5SegmentComplete(s)).length;
    return {
      id: `p5-${u.unitId || idx}`,
      title: u.unitTitle,
      subtitle: p5
        ? `${doneSegs}/${allSegs.length} segment(s) complete`
        : `Ready for Phase 5 Segmentation`,
      phase: 5,
      status: p5Complete ? 'completed' : p5 ? 'in_progress' : 'unfinished',
      ...(u.phase2bReport ? { phase2bReport: u.phase2bReport } : {}),
      ...(p4 ? { phase4Report: p4 } : {}),
      ...(p5 ? { phase5Report: p5 } : {}),
    };
  });

  // Phase 6 workflow evidence is authoritative once compilation has started. Older
  // persisted Phase 5 payloads may no longer satisfy the latest completeness rules,
  // but that must not hide an awaiting-review or approved Phase 6 card.
  const phase6CandidateUnits = allPhase5Reports.filter(
    p5 =>
      isOutlinePhase5ReportComplete(p5) ||
      phase6StartedTitles.has(normalizeOutlineTitle(p5.unitTitle)) ||
      isUnitDoneInPhase6(p5.unitTitle),
  );
  const phase6Cards: OutlinePhaseOverviewCardItem[] = phase6CandidateUnits.map((p5, idx) => {
    const p2 = findMatchingReport(allPhase2Units, p5.unitTitle);
    const compiled = isUnitDoneInPhase6(p5.unitTitle);
    const compilationStarted = phase6StartedTitles.has(normalizeOutlineTitle(p5.unitTitle));
    return {
      id: `p6-${p5.unitId || idx}`,
      title: p5.unitTitle,
      subtitle: compiled
        ? `Compiled into Outline`
        : compilationStarted
          ? `Schema compilation awaiting approval`
          : `Ready for Phase 6 Schema Compilation`,
      phase: 6,
      status: compiled ? 'completed' : compilationStarted ? 'in_progress' : 'unfinished',
      ...(p2 ? { phase2bReport: p2 } : {}),
      phase5Report: p5,
    };
  });

  const makeGroup = (
    phase: 1 | 2 | 3 | 4 | 5 | 6,
    label: string,
    shortLabel: string,
    cards: OutlinePhaseOverviewCardItem[],
    unlocked: boolean,
  ): OutlinePhaseOverviewPhaseGroup => {
    const totalCount = cards.length;
    const completedCount = cards.filter(c => c.status === 'completed').length;
    const unfinishedCount = cards.filter(c => c.status !== 'completed').length;
    let status: OutlinePhaseOverviewPhaseGroup['status'] = 'locked';
    if (totalCount > 0) {
      status =
        completedCount === totalCount
          ? 'completed'
          : completedCount > 0 || cards.some(c => c.status === 'in_progress')
            ? 'in_progress'
            : 'unfinished';
    } else if (unlocked) {
      status = 'unfinished';
    }
    return {
      phase,
      label,
      shortLabel,
      status,
      totalCount,
      completedCount,
      unfinishedCount,
      cards,
    };
  };

  const phases: OutlinePhaseOverviewPhaseGroup[] = [
    makeGroup(1, 'Phase 1: Domain Alignment', 'P1', phase1Cards, true),
    makeGroup(2, 'Phase 2: Course Structure', 'P2', phase2Cards, phase1Cards.length > 0),
    makeGroup(3, 'Phase 3: Chapter Contents', 'P3', phase3Cards, phase2Cards.length > 0),
    makeGroup(4, 'Phase 4: Mapping Contents', 'P4', phase4Cards, phase3Cards.some(c => Boolean(c.phase3Report))),
    makeGroup(5, 'Phase 5: Segmentation', 'P5', phase5Cards, phase4Cards.some(c => Boolean(c.phase4Report))),
    makeGroup(6, 'Phase 6: Schema Compilation', 'P6', phase6Cards, phase5Cards.some(c => c.status === 'completed')),
  ];

  let activePhase: 1 | 2 | 3 | 4 | 5 | 6 = 1;
  for (let i = phases.length - 1; i >= 0; i--) {
    if (phases[i].totalCount > 0) {
      activePhase = phases[i].phase;
      break;
    }
  }

  const totalUnfinishedCards =
    phase1Cards.filter(c => c.status === 'unfinished').length +
    phase2Cards.filter(c => c.status === 'unfinished').length +
    phase3Cards.filter(c => c.status === 'unfinished' && Boolean(c.phase3Report)).length +
    phase4Cards.filter(c => c.status !== 'completed' && Boolean(c.phase4Report)).length +
    phase5Cards.filter(c => c.status !== 'completed' && Boolean(c.phase5Report)).length +
    phase6Cards.filter(c => c.status !== 'completed').length;

  return {
    activePhase,
    totalUnfinishedCards,
    phases,
  };
}

export function compileOutlinePhase6FromBundle(
  bundle: Partial<FocusedDomainPhaseReportsBundle>,
  existingOutline?: unknown,
): CompiledOutlinePhase6Result | null {
  const p2b = bundle.phase2bReport ?? null;
  const p3 = bundle.phase3Report ?? null;
  const p4 = bundle.phase4Report ?? null;
  const p5 = bundle.phase5Report ?? null;
  const p1 = bundle.phase1Domain ?? null;

  if (!p3 && !p4 && !p5 && !p2b) {
    return null;
  }

  const beforeUnits: any[] = Array.isArray(existingOutline)
    ? structuredClone(existingOutline)
    : [];

  const usedIds = new Set<string>();
  const registerTreeIds = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(registerTreeIds);
      return;
    }
    const rec = node as Record<string, unknown>;
    if (typeof rec.id === 'string' && rec.id.trim()) {
      usedIds.add(rec.id.trim());
    }
    for (const val of Object.values(rec)) {
      registerTreeIds(val);
    }
  };

  const unitTitle =
    p5?.unitTitle?.trim() ||
    p4?.unitTitle?.trim() ||
    p3?.unitTitle?.trim() ||
    p2b?.unitTitle?.trim() ||
    p1?.title?.trim() ||
    bundle.domainTitle?.trim() ||
    'Unit 1';

  const normUnitTitle = normalizeOutlineTitle(unitTitle);
  const allDomains = Array.isArray(bundle.allPhase1Domains) ? bundle.allPhase1Domains : [];
  const resolvedP1 =
    (p2b?.domainTitle
      ? findOutlinePhase1Domain(allDomains, p2b.domainTitle, null)
      : undefined) ??
    p1 ??
    findOutlinePhase1Domain(allDomains, unitTitle, null) ??
    null;
  const normDomainTitle = normalizeOutlineTitle(resolvedP1?.title ?? p1?.title);
  const rawP2bDomainId = String(p2b?.domainId ?? '').trim().toLowerCase();
  const resolvedP1Id = String(resolvedP1?.id ?? p1?.id ?? '').trim().toLowerCase();
  const isProvisionalDomainId = /^(?:domain|unit)[-_]?\d+$/i.test(rawP2bDomainId);
  const p2bDomainIdCollidesWithOtherStoredUnit = Boolean(
    rawP2bDomainId &&
      isProvisionalDomainId &&
      beforeUnits.some(u => {
        if (!u || typeof u !== 'object') return false;
        const storedDom = String(u.domain_id ?? '').trim().toLowerCase();
        if (storedDom !== rawP2bDomainId) return false;
        const storedTitle = normalizeOutlineTitle(String(u.unit ?? u.title ?? ''));
        return (
          Boolean(storedTitle) &&
          storedTitle !== normUnitTitle &&
          storedTitle !== normDomainTitle &&
          storedTitle !== normalizeOutlineTitle(p2b?.domainTitle)
        );
      }),
  );
  const domainId =
    String(
      (resolvedP1Id && (!rawP2bDomainId || (isProvisionalDomainId && rawP2bDomainId !== resolvedP1Id))
        ? resolvedP1Id
        : !p2bDomainIdCollidesWithOtherStoredUnit && rawP2bDomainId
          ? rawP2bDomainId
          : resolvedP1Id || p2b?.domainTitle || resolvedP1?.title || p1?.title || unitTitle || 'domain'),
    )
      .trim()
      .toLowerCase();
  const selectedUnitIds = [
    p5?.unitId,
    p4?.unitId,
    p3?.unitId,
    p2b?.unitId,
  ]
    .map(id => (typeof id === 'string' ? id.trim() : ''))
    .filter(Boolean);
  const localUnitId = selectedUnitIds[0] || unitTitle;
  const workflowKey = `${domainId}::${String(localUnitId).trim().toLowerCase()}`.slice(0, 500);
  const parentUnitIds = [resolvedP1?.unitId, resolvedP1?.id, p1?.unitId, p1?.id]
    .map(id => (typeof id === 'string' ? id.trim() : ''))
    .filter(Boolean);
  const phase2DomainTitle = normalizeOutlineTitle(p2b?.domainTitle);
  const isExplicitlyExistingDomainOrUnit =
    Boolean(p2b?.isExistingUnit) &&
    (!resolvedP1 || resolvedP1.isExistingUnit !== false);
  const selectedCarriesParentIdentity =
    isExplicitlyExistingDomainOrUnit &&
    selectedUnitIds.some(id => parentUnitIds.includes(id));
  const isSubUnitOfDomain =
    Boolean(
      normUnitTitle &&
        normDomainTitle &&
        normUnitTitle !== normDomainTitle &&
        phase2DomainTitle === normDomainTitle,
    ) &&
    !selectedCarriesParentIdentity;
  // A Phase 1 ID identifies the parent Domain. Once Phase 2 splits that Domain into
  // sibling Units, using the parent ID for a child would overwrite the first Unit.
  const candidateUnitIds = [
    ...selectedUnitIds,
    ...(isSubUnitOfDomain ? [] : parentUnitIds),
  ];

  let matchedUnitIdx = beforeUnits.findIndex(
    unit => {
      if (!unit || typeof unit !== 'object') return false;
      const matchesWorkflowOrDomainUnit =
        String(unit.workflow_key ?? '').trim().toLowerCase() === workflowKey ||
        (String(unit.domain_id ?? '').trim().toLowerCase() === domainId &&
          String(unit.unit_id ?? '').trim().toLowerCase() ===
            String(localUnitId).trim().toLowerCase());
      if (!matchesWorkflowOrDomainUnit) return false;
      // Guard against two different Domains both emitting generic "domain-1" + "unit-1":
      if (
        /^(?:domain|unit)[-_]?\d+$/i.test(domainId) &&
        /^(?:domain|unit)[-_]?\d+$/i.test(String(localUnitId).trim())
      ) {
        const storedTitle = normalizeOutlineTitle(String(unit.unit ?? unit.title ?? ''));
        if (
          storedTitle &&
          normUnitTitle &&
          storedTitle !== normUnitTitle &&
          storedTitle !== normDomainTitle &&
          storedTitle !== phase2DomainTitle
        ) {
          return false;
        }
      }
      return true;
    },
  );
  // Only an explicitly existing Unit may use a bare permanent node ID for
  // replacement. Generated IDs such as "unit-1" are provisional and can repeat
  // under different Domains.
  if (matchedUnitIdx === -1 && isExplicitlyExistingDomainOrUnit) {
    for (const cid of candidateUnitIds) {
      const isProvisionalCid = /^(?:unit|domain)[-_]?\d+$/i.test(cid);
      const idx = beforeUnits.findIndex(u => {
        if (!u || typeof u !== 'object' || typeof u.id !== 'string' || u.id.trim() !== cid) {
          return false;
        }
        const storedDomainId = String(u.domain_id ?? '').trim().toLowerCase();
        if (storedDomainId && storedDomainId !== domainId) {
          return false;
        }
        if (isProvisionalCid && storedDomainId) {
          const storedTitle = normalizeOutlineTitle(String(u.unit ?? u.title ?? ''));
          return storedTitle === normUnitTitle || storedTitle === normDomainTitle;
        }
        return true;
      });
      if (idx >= 0) {
        matchedUnitIdx = idx;
        break;
      }
    }
  }
  // Legacy Phase 2B reports did not carry Domain identity. Preserve their
  // established bare-ID update behavior, but never use it once Domain identity
  // is available because provisional IDs can repeat across Domains.
  if (
    matchedUnitIdx === -1 &&
    p2b &&
    !p2b.domainId &&
    !p2b.domainTitle
  ) {
    for (const cid of selectedUnitIds) {
      const idx = beforeUnits.findIndex(
        unit =>
          unit &&
          typeof unit === 'object' &&
          !unit.workflow_key &&
          !unit.domain_id &&
          typeof unit.id === 'string' &&
          unit.id.trim() === cid,
      );
      if (idx >= 0) {
        matchedUnitIdx = idx;
        break;
      }
    }
  }
  if (matchedUnitIdx === -1) {
    // The confirmed Unit title can be one the user chose in Phase 2B that overlaps another Domain's Unit, such as
    // "Forces and Motion" next to "Motion". When a Phase 1 Domain was split into multiple Units (e.g. Option C),
    // the Unit title differs from `p1.title` while `p2b.domainTitle` (or `p1.title`) is the parent Domain; in that
    // case we must only match `beforeUnits` by the specific `unitTitle` (unless `beforeUnits` has a placeholder
    // Unit whose title is still `p1.title`), never overwriting a sibling Unit with a different title.
    const wantTitles =
      !p2b || isExplicitlyExistingDomainOrUnit
        ? [normDomainTitle, normUnitTitle].filter(Boolean)
        : isSubUnitOfDomain
          ? []
          : [normDomainTitle].filter(Boolean);
    const titleMatchers = [
      (title: string) => wantTitles.includes(normalizeOutlineTitle(title)),
      ...wantTitles.map(want => (title: string) => matchesFocusedOutlineDomain(title, want)),
    ];
    for (const matchesTitle of titleMatchers) {
      matchedUnitIdx = beforeUnits.findIndex(unit => {
        if (!unit || typeof unit !== 'object') return false;
        const storedDomainId = String(unit.domain_id ?? '').trim().toLowerCase();
        if (storedDomainId && storedDomainId !== domainId) return false;
        return matchesTitle(String(unit.unit ?? unit.title ?? ''));
      });
      if (matchedUnitIdx >= 0) break;
    }
  }

  // Reserve all IDs from untouched units first so our compiled unit never collides with them
  beforeUnits.forEach((u, idx) => {
    if (idx !== matchedUnitIdx) {
      registerTreeIds(u);
    }
  });

  let autoCounter = 1;
  const allocUniqueId = (preferred: string | undefined, prefix: string): string => {
    const clean = typeof preferred === 'string' ? preferred.trim() : '';
    if (clean && !usedIds.has(clean)) {
      usedIds.add(clean);
      return clean;
    }
    let candidate = `${prefix}_${autoCounter++}`;
    while (usedIds.has(candidate)) {
      candidate = `${prefix}_${autoCounter++}`;
    }
    usedIds.add(candidate);
    return candidate;
  };

  const beforeUnit = matchedUnitIdx >= 0 ? beforeUnits[matchedUnitIdx] : null;
  const targetUnitIndex = matchedUnitIdx >= 0 ? matchedUnitIdx : beforeUnits.length;
  const unitId = allocUniqueId(
    (typeof beforeUnit?.id === 'string' && beforeUnit.id.trim()) || candidateUnitIds[0],
    'unit',
  );

  const removedChanges: Array<{
    title: string;
    description: string;
    reason: string;
    action: 'removed';
    path: (string | number)[];
  }> = [];

  const sourceChapters =
    (p3?.chapters && p3.chapters.length > 0 && p3.chapters) ||
    (p5?.chapters && p5.chapters.length > 0 && p5.chapters) ||
    (p4?.chapters && p4.chapters.length > 0 && p4.chapters) ||
    (p2b?.chapters && p2b.chapters.length > 0 && p2b.chapters) ||
    [];

  if (sourceChapters.length === 0) {
    return null;
  }

  const beforeChapters: any[] = Array.isArray(beforeUnit?.chapters) ? beforeUnit.chapters : [];
  const usedBeforeChapterIndices = new Set<number>();

  const matchBeforeChapter = (ch: { id?: string; existingChapterId?: string; chapter: string }, cIdx: number) => {
    const cands = [ch.existingChapterId, ch.id].map(v => (typeof v === 'string' ? v.trim() : '')).filter(Boolean);
    for (const cid of cands) {
      const idx = beforeChapters.findIndex(
        (bc, i) => !usedBeforeChapterIndices.has(i) && typeof bc?.id === 'string' && bc.id.trim() === cid,
      );
      if (idx >= 0) {
        usedBeforeChapterIndices.add(idx);
        return { item: beforeChapters[idx], index: idx };
      }
    }
    const byTitleIdx = beforeChapters.findIndex(
      (bc, i) =>
        !usedBeforeChapterIndices.has(i) &&
        matchesFocusedOutlineDomain(String(bc?.chapter ?? bc?.title ?? ''), ch.chapter),
    );
    if (byTitleIdx >= 0) {
      usedBeforeChapterIndices.add(byTitleIdx);
      return { item: beforeChapters[byTitleIdx], index: byTitleIdx };
    }
    if (cIdx < beforeChapters.length && !usedBeforeChapterIndices.has(cIdx)) {
      usedBeforeChapterIndices.add(cIdx);
      return { item: beforeChapters[cIdx], index: cIdx };
    }
    return null;
  };

  let totalCompiledTopics = 0;
  let totalCompiledHeaders = 0;
  let totalCompiledSegments = 0;

  const compiledChapters = sourceChapters.map((rawCh, cIdx) => {
    const chTitle = String(rawCh.chapter || `Chapter ${cIdx + 1}`).trim();
    const p3Ch =
      p3?.chapters?.find(
        c =>
          (c.id && c.id === rawCh.id) ||
          (c.existingChapterId && c.existingChapterId === (rawCh as any).existingChapterId) ||
          matchesFocusedOutlineDomain(c.chapter, chTitle),
      ) ?? p3?.chapters?.[cIdx];
    const p4Ch =
      p4?.chapters?.find(
        c =>
          (c.id && c.id === rawCh.id) ||
          (c.existingChapterId && c.existingChapterId === (rawCh as any).existingChapterId) ||
          matchesFocusedOutlineDomain(c.chapter, chTitle),
      ) ?? p4?.chapters?.[cIdx];
    const p5Ch =
      p5?.chapters?.find(
        c =>
          (c.id && c.id === rawCh.id) ||
          (c.existingChapterId && c.existingChapterId === (rawCh as any).existingChapterId) ||
          matchesFocusedOutlineDomain(c.chapter, chTitle),
      ) ?? p5?.chapters?.[cIdx];
    const p2bCh =
      p2b?.chapters?.find(
        c =>
          (c.id && c.id === rawCh.id) ||
          (c.existingChapterId && c.existingChapterId === (rawCh as any).existingChapterId) ||
          matchesFocusedOutlineDomain(c.chapter, chTitle),
      ) ?? p2b?.chapters?.[cIdx];

    const matchedBeforeCh = matchBeforeChapter(
      {
        id: rawCh.id,
        existingChapterId: (rawCh as any).existingChapterId || p3Ch?.existingChapterId || p2bCh?.existingChapterId,
        chapter: chTitle,
      },
      cIdx,
    );
    const beforeCh = matchedBeforeCh?.item ?? null;
    const beforeChIdx = matchedBeforeCh?.index ?? cIdx;

    const chapterId = allocUniqueId(
      (typeof beforeCh?.id === 'string' && beforeCh.id.trim()) ||
        (rawCh as any).existingChapterId ||
        p3Ch?.existingChapterId ||
        p2bCh?.existingChapterId ||
        rawCh.id,
      `ch_${cIdx + 1}`,
    );

    const description =
      p3Ch?.description?.trim() ||
      (typeof beforeCh?.description === 'string' && beforeCh.description.trim()) ||
      p2bCh?.rationale?.trim() ||
      `Students explore the foundational principles, theoretical models, and analytical relationships of ${chTitle}. They develop conceptual understanding across the core topics of ${unitTitle}.`;

    const rawObjectives =
      (Array.isArray(p3Ch?.objectives) && p3Ch!.objectives.length > 0
        ? p3Ch!.objectives
        : Array.isArray(beforeCh?.objectives) && beforeCh.objectives.length > 0
          ? beforeCh.objectives
          : []
      )
        .map((o: unknown) => String(o ?? '').trim())
        .filter(Boolean);

    const sanitizeConceptualObjective = (obj: string): string =>
      normalizeOutlineObjectiveText(
        obj
          .replace(/\bdissect\b/gi, 'analyze the structure of')
          .replace(/\b(?:observe\s+with\s+a?\s*microscope|use\s+a\s+microscope)\b/gi, 'examine the microscopic structure of')
          .replace(/\b(?:conduct\s+an?\s+experiment|perform\s+an?\s+experiment|hands-on\s+experiment)\b/gi, 'analyze experimental data and theoretical predictions')
          .replace(/\b(?:physically\s+measure|measure\s+with\s+a)\b/gi, 'determine and calculate using')
          .replace(/\b(?:in\s+the\s+lab(?:oratory)?|using\s+lab\s+equipment)\b/gi, 'in theoretical and analytical contexts')
          .replace(/\bcollect\s+physical\s+samples\b/gi, 'classify representative examples')
          .replace(/\bbuild\s+a\s+physical\s+model\b/gi, 'construct a conceptual model'),
      );

    const defaultConceptualObjectives = [
      `You will be able to identify the core definitions, quantities, and fundamental concepts of ${chTitle}.`,
      `You will be able to explain the conceptual principles and governing relationships within ${chTitle}.`,
      `You will be able to analyze representative problems and compare theoretical models in ${chTitle}.`,
      `You will be able to evaluate complex scenarios and justify predictions using the principles of ${chTitle}.`,
    ];
    const objectives: string[] = [];
    for (let i = 0; i < 4; i++) {
      const candidate = sanitizeConceptualObjective(rawObjectives[i] || '');
      objectives.push(candidate || defaultConceptualObjectives[i]);
    }

    const rawPrerequisites =
      (Array.isArray(p3Ch?.prerequisites) && p3Ch!.prerequisites.length > 0
        ? p3Ch!.prerequisites
        : Array.isArray(beforeCh?.prerequisites) && beforeCh.prerequisites.length > 0
          ? beforeCh.prerequisites
          : []
      )
        .map((p: unknown) => String(p ?? '').trim())
        .filter(Boolean)
        .map((p: string) => (/^I know\b/i.test(p) ? p : `I know that ${p.charAt(0).toLowerCase()}${p.slice(1)}`));

    const defaultPrerequisites = [
      `I know the foundational terminology and basic concepts related to ${unitTitle}.`,
      `I know how to interpret fundamental mathematical and conceptual relationships needed for ${chTitle}.`,
      `I know how core scientific and analytical quantities are represented and compared before studying ${chTitle}.`,
    ];
    const prerequisites = rawPrerequisites.slice(0, 5);
    while (prerequisites.length < 3) {
      prerequisites.push(defaultPrerequisites[prerequisites.length]);
    }

    const sourceTopics =
      (p5Ch?.topics && p5Ch.topics.length > 0 && p5Ch.topics) ||
      (p4Ch?.topics && p4Ch.topics.length > 0 && p4Ch.topics) ||
      (p3Ch?.topics && p3Ch.topics.length > 0 && p3Ch.topics) ||
      [];

    const beforeTopics: any[] = Array.isArray(beforeCh?.topics) ? beforeCh.topics : [];
    const usedBeforeTopicIndices = new Set<number>();

    const matchBeforeTopic = (tp: { id?: string; existingTopicId?: string; title: string }, tIdx: number) => {
      const cands = [tp.existingTopicId, tp.id].map(v => (typeof v === 'string' ? v.trim() : '')).filter(Boolean);
      for (const tid of cands) {
        const idx = beforeTopics.findIndex(
          (bt, i) => !usedBeforeTopicIndices.has(i) && typeof bt?.id === 'string' && bt.id.trim() === tid,
        );
        if (idx >= 0) {
          usedBeforeTopicIndices.add(idx);
          return { item: beforeTopics[idx], index: idx };
        }
      }
      const byTitleIdx = beforeTopics.findIndex(
        (bt, i) =>
          !usedBeforeTopicIndices.has(i) &&
          matchesFocusedOutlineDomain(String(bt?.title ?? bt?.topic ?? ''), tp.title),
      );
      if (byTitleIdx >= 0) {
        usedBeforeTopicIndices.add(byTitleIdx);
        return { item: beforeTopics[byTitleIdx], index: byTitleIdx };
      }
      if (tIdx < beforeTopics.length && !usedBeforeTopicIndices.has(tIdx)) {
        usedBeforeTopicIndices.add(tIdx);
        return { item: beforeTopics[tIdx], index: tIdx };
      }
      return null;
    };

    const compiledTopics = sourceTopics.map((rawTp, tIdx) => {
      totalCompiledTopics++;
      const tpTitle = String(rawTp.title || `Topic ${cIdx + 1}.${tIdx + 1}`).trim();
      const p3Tp =
        p3Ch?.topics?.find(
          t =>
            (t.id && t.id === rawTp.id) ||
            (t.existingTopicId && t.existingTopicId === (rawTp as any).existingTopicId) ||
            matchesFocusedOutlineDomain(t.title, tpTitle),
        ) ?? p3Ch?.topics?.[tIdx];
      const p4Tp =
        p4Ch?.topics?.find(
          t =>
            (t.id && t.id === rawTp.id) ||
            (t.existingTopicId && t.existingTopicId === (rawTp as any).existingTopicId) ||
            matchesFocusedOutlineDomain(t.title, tpTitle),
        ) ?? p4Ch?.topics?.[tIdx];
      const p5Tp =
        p5Ch?.topics?.find(
          t =>
            (t.id && t.id === rawTp.id) ||
            (t.existingTopicId && t.existingTopicId === (rawTp as any).existingTopicId) ||
            matchesFocusedOutlineDomain(t.title, tpTitle),
        ) ?? p5Ch?.topics?.[tIdx];

      const matchedBeforeTp = matchBeforeTopic(
        {
          id: rawTp.id,
          existingTopicId: (rawTp as any).existingTopicId || p3Tp?.existingTopicId || p4Tp?.existingTopicId || p5Tp?.existingTopicId,
          title: tpTitle,
        },
        tIdx,
      );
      const beforeTp = matchedBeforeTp?.item ?? null;
      const beforeTpIdx = matchedBeforeTp?.index ?? tIdx;

      const topicId = allocUniqueId(
        (typeof beforeTp?.id === 'string' && beforeTp.id.trim()) ||
          (rawTp as any).existingTopicId ||
          p3Tp?.existingTopicId ||
          p4Tp?.existingTopicId ||
          p5Tp?.existingTopicId ||
          rawTp.id,
        `tp_${cIdx + 1}_${tIdx + 1}`,
      );

      // Compile Phase 4 Mapped Headers -> topic.data
      const beforeHeaders: any[] = Array.isArray(beforeTp?.data)
        ? beforeTp.data
        : Array.isArray(beforeTp?.headings)
          ? beforeTp.headings
          : [];
      const usedBeforeHeaderIndices = new Set<number>();

      const rawHeaders = p4Tp?.headers ?? [];
      const compiledData = rawHeaders.map((h, hIdx) => {
        totalCompiledHeaders++;
        const coordRaw = h.coordinates?.[0] || p3Tp?.coordinates?.[0] || h.id || '';
        const colonIdx = coordRaw.lastIndexOf(':');
        let fileId = 'textbook';
        let position = hIdx + 1;
        if (colonIdx > 0) {
          fileId = coordRaw.slice(0, colonIdx).trim() || 'textbook';
          const parsedPos = Number.parseInt(coordRaw.slice(colonIdx + 1).trim(), 10);
          position = Number.isInteger(parsedPos) && parsedPos >= 0 ? parsedPos : hIdx + 1;
        } else if (h.sourceType === 'synthesized') {
          fileId = 'synthesized';
          position = hIdx + 1;
        } else if (coordRaw.trim()) {
          fileId = coordRaw.trim();
        }

        let beforeHdr: any = null;
        if (hIdx < beforeHeaders.length && !usedBeforeHeaderIndices.has(hIdx)) {
          usedBeforeHeaderIndices.add(hIdx);
          beforeHdr = beforeHeaders[hIdx];
        }

        const preservedHdrId =
          typeof beforeHdr?.id === 'string' && beforeHdr.id.trim()
            ? allocUniqueId(beforeHdr.id.trim(), `hdr_${cIdx + 1}_${tIdx + 1}_${hIdx + 1}`)
            : undefined;

        const preservedImages =
          beforeHdr?.images && typeof beforeHdr.images === 'object' && !Array.isArray(beforeHdr.images)
            ? {
                content: Array.isArray(beforeHdr.images.content) ? beforeHdr.images.content : [],
                question: Array.isArray(beforeHdr.images.question) ? beforeHdr.images.question : [],
              }
            : { content: [], question: [] };

        return {
          ...(preservedHdrId ? { id: preservedHdrId } : {}),
          index_id: hIdx + 1,
          coordinates: {
            text: h.title || tpTitle,
            level: typeof beforeHdr?.coordinates?.level === 'number' ? beforeHdr.coordinates.level : 2,
            fileId,
            position,
          },
          content: h.content || '',
          comment: h.comment || '',
          images: preservedImages,
        };
      });

      // Disclose any removed existing header identities
      beforeHeaders.forEach((bh, bhIdx) => {
        if (!usedBeforeHeaderIndices.has(bhIdx) && typeof bh?.id === 'string' && bh.id.trim()) {
          const dataKey = Array.isArray(beforeTp?.data) ? 'data' : 'headings';
          removedChanges.push({
            title: `Removed superseded source header ${bhIdx + 1}`,
            description: `Removed superseded header from "${tpTitle}" during Phase 6 Schema Compilation.`,
            reason: 'Consolidated into confirmed Phase 4 Content Mapping headers.',
            action: 'removed',
            path: [targetUnitIndex, 'chapters', beforeChIdx, 'topics', beforeTpIdx, dataKey, bhIdx],
          });
        }
      });

      // Compile Phase 5 Segments -> topic.segments
      const beforeSegments: any[] = Array.isArray(beforeTp?.segments) ? beforeTp.segments : [];
      const usedBeforeSegmentIndices = new Set<number>();

      const rawSegments = p5Tp?.segments ?? [];
      const compiledSegments = rawSegments.map((s, sIdx) => {
        totalCompiledSegments++;
        let beforeSeg: any = null;
        const segCands = [s.existingSegmentId, s.id].map(v => (typeof v === 'string' ? v.trim() : '')).filter(Boolean);
        for (const sid of segCands) {
          const idx = beforeSegments.findIndex(
            (bs, i) => !usedBeforeSegmentIndices.has(i) && typeof bs?.id === 'string' && bs.id.trim() === sid,
          );
          if (idx >= 0) {
            usedBeforeSegmentIndices.add(idx);
            beforeSeg = beforeSegments[idx];
            break;
          }
        }
        if (!beforeSeg && sIdx < beforeSegments.length && !usedBeforeSegmentIndices.has(sIdx)) {
          usedBeforeSegmentIndices.add(sIdx);
          beforeSeg = beforeSegments[sIdx];
        }

        const segmentId = allocUniqueId(
          (typeof beforeSeg?.id === 'string' && beforeSeg.id.trim()) || s.existingSegmentId || s.id,
          `seg_${cIdx + 1}_${tIdx + 1}_${sIdx + 1}`,
        );

        const preservedImages =
          beforeSeg?.images && typeof beforeSeg.images === 'object' && !Array.isArray(beforeSeg.images)
            ? {
                content: Array.isArray(beforeSeg.images.content) ? beforeSeg.images.content : [],
                question: Array.isArray(beforeSeg.images.question) ? beforeSeg.images.question : [],
              }
            : { content: [], question: [] };

        return {
          id: segmentId,
          index_id: sIdx + 1,
          title: s.title || `Segment ${sIdx + 1}`,
          content: s.content || '',
          comment: s.comment || '',
          images: preservedImages,
        };
      });

      beforeSegments.forEach((bs, bsIdx) => {
        if (!usedBeforeSegmentIndices.has(bsIdx) && typeof bs?.id === 'string' && bs.id.trim()) {
          removedChanges.push({
            title: `Removed superseded segment "${String(bs.title || bsIdx + 1)}"`,
            description: `Removed superseded teaching segment from "${tpTitle}" during Phase 6 Schema Compilation.`,
            reason: 'Consolidated into confirmed Phase 5 chronological teaching scenes.',
            action: 'removed',
            path: [targetUnitIndex, 'chapters', beforeChIdx, 'topics', beforeTpIdx, 'segments', bsIdx],
          });
        }
      });

      return {
        id: topicId,
        index_id: tIdx + 1,
        title: tpTitle,
        data: compiledData,
        segments: compiledSegments,
      };
    });

    beforeTopics.forEach((bt, btIdx) => {
      if (!usedBeforeTopicIndices.has(btIdx) && typeof bt?.id === 'string' && bt.id.trim()) {
        removedChanges.push({
          title: `Removed superseded topic "${String(bt.title || bt.topic || btIdx + 1)}"`,
          description: `Removed superseded topic from "${chTitle}" during Phase 6 Schema Compilation.`,
          reason: 'Consolidated into confirmed Phase 3 Chapter Pedagogical Contents.',
          action: 'removed',
          path: [targetUnitIndex, 'chapters', beforeChIdx, 'topics', btIdx],
        });
      }
    });

    return {
      id: chapterId,
      index_id: cIdx + 1,
      chapter: chTitle,
      description,
      objectives,
      prerequisites,
      topics: compiledTopics,
    };
  });

  beforeChapters.forEach((bc, bcIdx) => {
    if (!usedBeforeChapterIndices.has(bcIdx) && typeof bc?.id === 'string' && bc.id.trim()) {
      removedChanges.push({
        title: `Removed superseded chapter "${String(bc.chapter || bc.title || bcIdx + 1)}"`,
        description: `Removed superseded chapter from "${unitTitle}" during Phase 6 Schema Compilation.`,
        reason: 'Consolidated into confirmed Phase 2B Course Structure.',
        action: 'removed',
        path: [targetUnitIndex, 'chapters', bcIdx],
      });
    }
  });

  const compiledUnit = {
    id: unitId,
    index_id: targetUnitIndex + 1,
    domain_id: domainId,
    unit_id: localUnitId,
    workflow_key: workflowKey,
    unit: unitTitle,
    chapters: compiledChapters,
  };

  const nextOutline = [...beforeUnits];
  if (matchedUnitIdx >= 0) {
    nextOutline[matchedUnitIdx] = compiledUnit;
  } else {
    nextOutline.push(compiledUnit);
  }

  const normalizedAfter = normalizeEngineOutline(nextOutline, 'ai');
  const normalizedBefore = beforeUnits.length > 0 ? normalizeEngineOutline(beforeUnits, 'ai') : [];
  const hasAnyActualDiff = JSON.stringify(normalizedBefore) !== JSON.stringify(normalizedAfter);

  const summary = [
    `Compiled Unit "${unitTitle}" across ${compiledChapters.length} Chapter(s), ${totalCompiledTopics} Topic(s), ${totalCompiledHeaders} mapped source-language Header(s) with English downstream-AI generation directives, and ${totalCompiledSegments} micro-objective Segment(s).`,
    'Verified all Chapter descriptions, 4 progressive Bloom’s Taxonomy objectives, 3–5 "I know..." prerequisites, and permanent node identities against the strict Aura_Source.final_structure schema.',
  ];

  const rootChange = {
    title: `Phase 6: Schema Compilation (${unitTitle})`,
    description: `Compiled ${compiledChapters.length} chapter(s), ${totalCompiledTopics} topic(s), ${totalCompiledHeaders} mapped header(s), and ${totalCompiledSegments} segment(s) into Aura_Source.final_structure.`,
    reason: 'Translated confirmed curriculum from Phases 1 through 5 into strict Outline JSON for Review.',
    action: (matchedUnitIdx < 0 ? 'added' : 'updated') as 'added' | 'updated',
    path: [] as (string | number)[],
  };

  return {
    after: normalizedAfter,
    report: {
      summary,
      changes: hasAnyActualDiff ? [rootChange, ...removedChanges] : [],
      warnings: p1?.warnings ?? [],
    },
  };
}

const PHASE_2_PROCEED_INTENT_RE =
  /\b(proceed|continue|start\s+with|work\s+on|focus\s+on|move\s+to|go\s+to|let'?s\s+(?:do|work|start|proceed|focus)|phase\s*2a?|finding\s+domain\s+scope|subdomains?)\b/i;

export function isExplicitOutlineDomainSwitchPrompt(userPrompt: string): boolean {
  const cleaned = String(userPrompt ?? '').trim();
  if (!cleaned) return false;
  return /\b(?:proceed\s+with|approved\s+domain|confirmed\s+(?:subdomains|sections|course\s+structure|chapter\s+(?:pedagogical\s+)?contents|content\s+mapping|mapped\s+contents|segmentation|segments|scene\s+segmentation)\s+for(?:\s+unit)?|switch\s+to|start\s+with|work\s+on|focus\s+on|move\s+to\s+domain|move\s+to\s+unit|next\s+domain|next\s+unit|domain\s+\d+|unit\s+\d+|first\s+domain|second\s+domain|third\s+domain|fourth\s+domain|fifth\s+domain|sixth\s+domain|into\s+phase\s*2a?)\b/i.test(
    cleaned,
  );
}

export type Phase1DomainMatchResult =
  | { status: 'matched'; domain: EngineOutlinePhase1DomainReport; score: number }
  | { status: 'ambiguous'; candidates: EngineOutlinePhase1DomainReport[] }
  | { status: 'not_applicable' };

export function resolvePhase1DomainMatch(
  userPrompt: string,
  availableDomains: ReadonlyArray<EngineOutlinePhase1DomainReport>,
  history?: ReadonlyArray<OutlineLineageHistoryEntry>,
): Phase1DomainMatchResult {
  const cleanedPrompt = String(userPrompt ?? '').trim();
  if (!cleanedPrompt || availableDomains.length === 0) {
    return { status: 'not_applicable' };
  }
  // Unit titles confirmed in Phase 2B, including ones the user chose, also name their Phase 1 Domain.
  const lineage = history ? buildOutlineDomainLineage(history) : null;

  // 0. Check explicit quoted domain/unit title from FAB transitions:
  // e.g. 'Proceed with "<Domain>" into Phase 2A' or 'Confirmed ... for Unit "<Domain>"'
  const explicitQuotedMatch = cleanedPrompt.match(
    /\b(?:proceed\s+with|approved\s+domain|confirmed\s+(?:subdomains|sections|course\s+structure|chapter\s+(?:pedagogical\s+)?contents|content\s+mapping|mapped\s+contents|segmentation|segments|scene\s+segmentation)\s+for(?:\s+unit)?)\s+"([^"]+)"/i,
  );
  if (explicitQuotedMatch && explicitQuotedMatch[1]) {
    const quoted = explicitQuotedMatch[1].trim();
    const matchedByQuote = findOutlinePhase1Domain(availableDomains, quoted, lineage);
    if (matchedByQuote) {
      return { status: 'matched', domain: matchedByQuote, score: 1 };
    }
  }

  // 1. Check explicit index / ordinal reference: e.g. "domain 1", "unit 2", "first domain", "second unit"
  const numMatch = cleanedPrompt.match(/\b(?:domain|unit|#)\s*(\d+)\b/i);
  if (numMatch) {
    const idx = Number(numMatch[1]) - 1;
    if (idx >= 0 && idx < availableDomains.length) {
      return { status: 'matched', domain: availableDomains[idx], score: 1 };
    }
    return { status: 'ambiguous', candidates: [...availableDomains] };
  }
  const ordMatch = cleanedPrompt.match(/\b(first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th|sixth|6th)\s+(?:domain|unit|one)\b/i);
  if (ordMatch) {
    const idx = ORDINAL_WORD_TO_INDEX[ordMatch[1].toLowerCase()];
    if (idx !== undefined && idx < availableDomains.length) {
      return { status: 'matched', domain: availableDomains[idx], score: 1 };
    }
  }

  // 2. Score each domain via normalized title substring & fuzzy token similarity
  const promptLower = cleanedPrompt.toLowerCase();
  const promptTokens = tokenizeDomainWords(cleanedPrompt);
  const unitTitlesByDomain = new Map<string, string[]>();
  for (const [title, domain] of lineage ?? []) {
    if (title !== domain && title.length >= 3) {
      unitTitlesByDomain.set(domain, [...(unitTitlesByDomain.get(domain) ?? []), title]);
    }
  }
  // Another Domain's Unit titles hide the words inside them, so "Motion" does not match within "Forces and Motion".
  const promptWithoutOtherUnitTitles = (domainTitle: string) =>
    [...unitTitlesByDomain]
      .filter(([domain]) => domain !== domainTitle)
      .flatMap(([, titles]) => titles)
      .reduce((prompt, title) => prompt.split(title).join(' '), promptLower);

  const scored = availableDomains.map(domain => {
    const titleLower = domain.title.toLowerCase().trim();
    const strippedTitle = titleLower.replace(/^(?:domain|unit)\s*\d+\s*[:\-–—]?\s*/i, '').trim();
    const domainTokens = tokenizeDomainWords(strippedTitle || titleLower);
    const domainPrompt = promptWithoutOtherUnitTitles(titleLower);

    // Exact or full-phrase substring match
    if (strippedTitle.length >= 3 && domainPrompt.includes(strippedTitle)) {
      return { domain, score: 0.98 + strippedTitle.length * 0.0005 };
    }
    if (titleLower.length >= 3 && domainPrompt.includes(titleLower)) {
      return { domain, score: 0.97 + titleLower.length * 0.0005 };
    }
    // A Unit title confirmed for this Domain names it as fully as the Domain title does.
    const unitTitle = (unitTitlesByDomain.get(titleLower) ?? [])
      .filter(t => promptLower.includes(t))
      .sort((a, b) => b.length - a.length)[0];
    if (unitTitle) {
      return { domain, score: 0.97 + unitTitle.length * 0.0005 };
    }

    if (promptTokens.length === 0 || domainTokens.length === 0) {
      return { domain, score: 0 };
    }

    // For each user token, find its best similarity against the domain's tokens
    let matchedUserTokenWeight = 0;
    let bestSingleSim = 0;
    for (const pt of promptTokens) {
      let bestForPt = 0;
      for (const dt of domainTokens) {
        const sim = tokenSimilarity(pt, dt);
        if (sim > bestForPt) bestForPt = sim;
      }
      if (bestForPt > bestSingleSim) bestSingleSim = bestForPt;
      if (bestForPt >= 0.72) {
        matchedUserTokenWeight += bestForPt;
      }
    }

    if (bestSingleSim < 0.72) {
      return { domain, score: bestSingleSim * 0.5 };
    }

    const userCoverage = matchedUserTokenWeight / promptTokens.length;
    const domainCoverage = Math.min(1, matchedUserTokenWeight / domainTokens.length);
    const combinedScore = bestSingleSim * 0.55 + userCoverage * 0.3 + domainCoverage * 0.15;
    return { domain, score: combinedScore };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  const runnerUp = scored[1];

  const isClearMatch =
    top &&
    top.score >= 0.72 &&
    (!runnerUp || top.score - runnerUp.score >= 0.12 || top.score >= 0.97);

  if (isClearMatch) {
    return { status: 'matched', domain: top.domain, score: top.score };
  }

  // If the user expressed intent to proceed to Phase 2 / work on a domain (or there was a close tie >= 0.65),
  // ask the user to select which domain they want to work on in Phase 2.
  const hasProceedIntent = PHASE_2_PROCEED_INTENT_RE.test(cleanedPrompt);
  const hasAmbiguousTie = Boolean(top && runnerUp && top.score >= 0.65 && top.score - runnerUp.score < 0.12);

  if (hasProceedIntent || hasAmbiguousTie) {
    return { status: 'ambiguous', candidates: [...availableDomains] };
  }

  return { status: 'not_applicable' };
}

const ACTIONABLE_VERB_RE =
  /\b(generate|create|draft|write|rewrite|add|build|make|produce|populate|fill|update|modify|edit|revise|replace|expand|convert|prepare|design|author|compile)\b/i;

const ACTIONABLE_NOUN_RE =
  /\b(outline|units?|chapters?|topics?|headings?|segments?|segmentation|schema|compilation|resources?|readings?|coursebook|textbook|slides?|stepwise|worked\s+examples?|objectives?|overview|introduction|key\s*words?|mcqs?|questions?|quiz(?:zes)?|practice|lessons?|presentations?|scripts?|videos?|checkpoints?|exercises?|assignments?)\b/i;

const PHASE_6_COMPILE_INTENT_RE =
  /\b(?:proceed|move|continue|advance|go)\b[\s\S]*\bphase\s*6\b|\bphase\s*6\s*:\s*schema\s+compilation\b|\bconfirmed\s+(?:segmentation|segments|scene\s+segmentation)\b|\bcompile\s+(?:the\s+)?(?:schema|outline)\b/i;

const QUESTION_ONLY_RE =
  /^(what|why|how\s+does|how\s+do\s+i|where\s+is|who|when|can\s+you\s+explain|explain\s+to\s+me|tell\s+me\s+about)\b/i;

export function isActionableGenerationPrompt(text: string): boolean {
  const cleaned = String(text ?? '').trim();
  if (!cleaned || cleaned.length < 6) return false;
  if (PHASE_6_COMPILE_INTENT_RE.test(cleaned)) {
    return true;
  }
  if (QUESTION_ONLY_RE.test(cleaned) && !/\b(generate|create|draft|write|add|rewrite|update|compile)\b/i.test(cleaned)) {
    return false;
  }
  return ACTIONABLE_VERB_RE.test(cleaned) && (ACTIONABLE_NOUN_RE.test(cleaned) || cleaned.split(/\s+/).length >= 4);
}

const AURA_ACTION_TAG_RE = /<aura_action>\s*([\s\S]*?)\s*(?:<\/aura_action>|$)/i;
const AURA_PHASE1_DOMAINS_TAG_RE =
  /<aura_?phase1_?domains\b[^>]*>\s*([\s\S]*?)\s*(?:<\/aura_?phase1_?domains\s*>|(?=<aura_?(?:action|message_?bubble|lookup)\b)|$)/i;
const AURA_PHASE2A_SUBDOMAINS_TAG_RE =
  /<aura_?phase2a_?subdomains\b[^>]*>\s*([\s\S]*?)\s*(?:<\/aura_?phase2a_?subdomains\s*>|(?=<aura_?(?:action|message_?bubble|lookup)\b)|$)/i;
const AURA_PHASE2B_STRUCTURE_TAG_RE =
  /<aura_?phase2b?_?structure\b[^>]*>\s*([\s\S]*?)\s*(?:<\/aura_?phase2b?_?structure\s*>|(?=<aura_?(?:action|message_?bubble|lookup)\b)|$)/i;
const AURA_PHASE3_CHAPTER_CONTENTS_TAG_RE =
  /<aura_?phase3_?chapter_?contents\b[^>]*>\s*([\s\S]*?)\s*(?:<\/aura_?phase3_?chapter_?contents\s*>|(?=<aura_?(?:action|message_?bubble|lookup)\b)|$)/i;
const AURA_PHASE4_MAPPING_TAG_RE =
  /<aura_?phase4_?mapping\b[^>]*>\s*([\s\S]*?)\s*(?:<\/aura_?phase4_?mapping\s*>|(?=<aura_?(?:action|message_?bubble|lookup)\b)|$)/i;
const AURA_PHASE5_SEGMENTATION_TAG_RE =
  /<aura_?phase5_?segmentation\b[^>]*>\s*([\s\S]*?)\s*(?:<\/aura_?phase5_?segmentation\s*>|(?=<aura_?(?:action|message_?bubble|lookup)\b)|$)/i;

export function stripAuraActionBlock(rawText: string): string {
  return stripAuraMessageBubbleEnvelope(String(rawText ?? ''))
    .replace(/```(?:json)?\s*<aura_?action\b[\s\S]*?(?:<\/aura_?action\s*>\s*```|```|$)/gi, '')
    .replace(/<aura_?action\b[\s\S]*?(?:<\/aura_?action\s*>|$)/gi, '')
    .replace(/```(?:json)?\s*<aura_?lookup\b[\s\S]*?(?:<\/aura_?lookup\s*>\s*```|```|$)/gi, '')
    .replace(/<aura_?lookup\b[\s\S]*?(?:<\/aura_?lookup\s*>|$)/gi, '')
    .replace(/```(?:json)?\s*<aura_outline_route>[\s\S]*?(?:<\/aura_outline_route>\s*```|```|$)/gi, '')
    .replace(/<aura_outline_route>[\s\S]*?(?:<\/aura_outline_route>|$)/gi, '')
    .replace(/```(?:json)?\s*<aura_?phase1_?domains\b[^>]*>[\s\S]*?(?:<\/aura_?phase1_?domains\s*>\s*```|```|$)/gi, '')
    .replace(/<aura_?phase1_?domains\b[^>]*>[\s\S]*?(?:<\/aura_?phase1_?domains\s*>|$)/gi, '')
    .replace(/```(?:json)?\s*\{\s*"domains"\s*:\s*\[[\s\S]*?```/gi, '')
    .replace(/```(?:json)?\s*<aura_?phase2a_?subdomains\b[^>]*>[\s\S]*?(?:<\/aura_?phase2a_?subdomains\s*>\s*```|```|$)/gi, '')
    .replace(/<aura_?phase2a_?subdomains\b[^>]*>[\s\S]*?(?:<\/aura_?phase2a_?subdomains\s*>|$)/gi, '')
    .replace(/```(?:json)?\s*<aura_?phase2b?_?structure\b[^>]*>[\s\S]*?(?:<\/aura_?phase2b?_?structure\s*>\s*```|```|$)/gi, '')
    .replace(/<aura_?phase2b?_?structure\b[^>]*>[\s\S]*?(?:<\/aura_?phase2b?_?structure\s*>|$)/gi, '')
    .replace(/```(?:json)?\s*\{\s*"(?:domainId|domainTitle|units)"\s*:[\s\S]*?"chapters"\s*:\s*\[[\s\S]*?```/gi, '')
    .replace(/```(?:json)?\s*<aura_?phase3_?chapter_?contents\b[^>]*>[\s\S]*?(?:<\/aura_?phase3_?chapter_?contents\s*>\s*```|```|$)/gi, '')
    .replace(/<aura_?phase3_?chapter_?contents\b[^>]*>[\s\S]*?(?:<\/aura_?phase3_?chapter_?contents\s*>|$)/gi, '')
    .replace(/```(?:json)?\s*\{\s*"(?:unitId|unitTitle|unit)"\s*:[\s\S]*?"(?:objectives|topics)"\s*:\s*\[[\s\S]*?```/gi, '')
    .replace(/```(?:json)?\s*<aura_?phase4_?mapping\b[^>]*>[\s\S]*?(?:<\/aura_?phase4_?mapping\s*>\s*```|```|$)/gi, '')
    .replace(/<aura_?phase4_?mapping\b[^>]*>[\s\S]*?(?:<\/aura_?phase4_?mapping\s*>|$)/gi, '')
    .replace(/```(?:json)?\s*\{\s*"(?:unitId|unitTitle|unit)"\s*:[\s\S]*?"headers"\s*:\s*\[[\s\S]*?```/gi, '')
    .replace(/```(?:json)?\s*<aura_?phase5_?segmentation\b[^>]*>[\s\S]*?(?:<\/aura_?phase5_?segmentation\s*>\s*```|```|$)/gi, '')
    .replace(/<aura_?phase5_?segmentation\b[^>]*>[\s\S]*?(?:<\/aura_?phase5_?segmentation\s*>|$)/gi, '')
    .replace(/```(?:json)?\s*\{\s*"(?:unitId|unitTitle|unit)"\s*:[\s\S]*?"segments"\s*:\s*\[[\s\S]*?```/gi, '')
    .replace(/<\/?aura_?(?:message_?bubble|action|lookup|outline_route|phase\d[a-z0-9_]*)\b[^>]*>/gi, '')
    .trim();
}

export function sanitizeLlmJsonString(raw: string): string {
  return sanitizeJsonStringWithInnerQuoteRepair(raw);
}

export function deriveActionSummary(userPrompt: string, stage: string, targetLabel: string): string {
  const cleaned = String(userPrompt ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return `Generate ${stage} proposal for ${targetLabel}`;
  return cleaned.length <= 110 ? cleaned : `${cleaned.slice(0, 107).trimEnd()}…`;
}

const CANCEL_REFINEMENT_RE = /^(cancel|stop|never\s*mind|forget\s*it|abort)\b/i;

export function splitBreakdownDetailsIntoPoints(details: string): string[] {
  const raw = String(details ?? '').trim();
  if (!raw) return [];
  const lines = raw
    .split(/\r?\n|(?:^|\s)[•●▪]\s+/)
    .flatMap((line) => {
      const cleanedLine = stripEmDashesFromBubbleProse(
        line.replace(/^(?:[-*•●▪]|\d+[.)])\s+/, '').trim(),
      );
      if (!cleanedLine) return [];
      if (/\s(?:·|→)\s/.test(cleanedLine)) {
        const parts = cleanedLine
          .split(/\s*(?:·|→)\s*/)
          .map((p) => p.trim())
          .filter(Boolean);
        if (parts.length >= 2) return parts;
      }
      return [cleanedLine];
    })
    .filter(Boolean);

  if (lines.length > 1) return lines;

  const single = lines[0] || stripEmDashesFromBubbleProse(raw);
  const protectedText = single.replace(
    /\b(e\.g\.|i\.e\.|etc\.|vs\.|cf\.|ch\.|sec\.|fig\.|no\.|dr\.|mr\.|mrs\.|ms\.|prof\.)\s+/gi,
    (match) => match.replace(/\s+$/, '\u0000'),
  );
  const sentences = protectedText
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"`'(\[])/)
    .map((s) =>
      stripEmDashesFromBubbleProse(
        s.replace(/\u0000/g, ' ').replace(/^(?:[-*•●▪]|\d+[.)])\s+/, '').trim(),
      ),
    )
    .filter(Boolean);

  return sentences.length > 0 ? sentences : [single];
}

export function normalizeProposalSectionItems(
  rawItems: unknown,
  defaultPrefix = 'Section',
): EngineProposalBreakdownItem[] {
  if (!Array.isArray(rawItems)) return [];
  const items: EngineProposalBreakdownItem[] = [];
  rawItems.forEach((raw, idx) => {
    if (typeof raw === 'string') {
      const cleaned = raw.trim();
      if (!cleaned) return;
      const colonIdx = cleaned.indexOf(':');
      if (colonIdx > 1 && colonIdx <= 65) {
        items.push({
          label: cleaned.slice(0, colonIdx).replace(/^[-*•●▪\d.)\s]+/, '').trim(),
          details: cleaned.slice(colonIdx + 1).trim(),
        });
        return;
      }
      const pts = splitBreakdownDetailsIntoPoints(cleaned);
      if (pts.length > 1) {
        items.push({
          label: pts[0].replace(/[.!?]+$/, ''),
          details: pts.slice(1).join('\n'),
        });
      } else {
        items.push({
          label: `${defaultPrefix} ${idx + 1}`,
          details: cleaned,
        });
      }
      return;
    }
    if (!raw || typeof raw !== 'object') return;
    const item = raw as Record<string, unknown>;
    const pointList = Array.isArray(item.points)
      ? item.points
      : Array.isArray(item.bullets)
        ? item.bullets
        : null;
    const detailsFromPoints = pointList
      ? pointList
          .filter((p): p is string => typeof p === 'string' && Boolean(p.trim()))
          .map((p) => p.replace(/^(?:[-*•●▪]|\d+[.)])\s+/, '').trim())
          .join('\n')
      : '';
    const label =
      typeof item.label === 'string' && item.label.trim()
        ? item.label.trim()
        : typeof item.title === 'string' && item.title.trim()
          ? item.title.trim()
          : typeof item.topic === 'string' && item.topic.trim()
            ? item.topic.trim()
            : `${defaultPrefix} ${idx + 1}`;
    const count =
      typeof item.count === 'string' && item.count.trim()
        ? stripEmDashesFromBubbleProse(item.count.trim()).replace(/\s*·\s*/g, ', ')
        : typeof item.subtitle === 'string' && item.subtitle.trim()
          ? stripEmDashesFromBubbleProse(item.subtitle.trim()).replace(/\s*·\s*/g, ', ')
          : typeof item.count === 'number'
            ? String(item.count)
            : undefined;
    const details =
      detailsFromPoints ||
      (typeof item.details === 'string' && item.details.trim()
        ? item.details.trim()
        : typeof item.description === 'string' && item.description.trim()
          ? item.description.trim()
          : '');
    if (label || details) {
      items.push({
        label,
        ...(count ? { count } : {}),
        details,
      });
    }
  });
  return items;
}

export function formatProposalSummaryText(raw: string): string {
  const cleaned = String(raw ?? '').trim();
  if (!cleaned) return '';
  const lines = cleaned.split(/\r?\n/);
  const firstLine = lines[0].trim();
  const restLines = lines
    .slice(1)
    .map(l => l.trim())
    .filter(Boolean);

  let formattedLead = '';
  if (/^this\s+proposal\b/i.test(firstLine)) {
    const normalizedPrefix = `This proposal${firstLine.slice('this proposal'.length)}`;
    formattedLead = /[.!?]$/.test(normalizedPrefix) ? normalizedPrefix : `${normalizedPrefix}.`;
  } else {
    const lowerFirst = firstLine.charAt(0).toLowerCase() + firstLine.slice(1);
    const withPrefix = /^(will|is|aims|outlines|covers|generates|creates|drafts|builds|updates|adds|rewrites)\b/i.test(firstLine)
      ? `This proposal ${lowerFirst}`
      : /^(generate|create|draft|write|rewrite|add|build|make|produce|populate|fill|update|modify|edit|revise|replace|expand|convert|prepare|design|author)\b/i.test(firstLine)
        ? `This proposal will ${lowerFirst}`
        : `This proposal covers ${lowerFirst}`;
    formattedLead = /[.!?]$/.test(withPrefix) ? withPrefix : `${withPrefix}.`;
  }

  return restLines.length > 0 ? [formattedLead, ...restLines].join('\n') : formattedLead;
}

function cleanOptionalPluralArtifact(text: string): string {
  return text.replace(/\b(\d+)\s+([^,;.()\n]*?)\(s\)/gi, (_m, numStr: string, stem: string) => {
    const n = Number(numStr);
    return `${numStr} ${stem}${n === 1 ? '' : 's'}`;
  });
}

/**
 * Splits a proposal introduction (`summary`) into a concise `This proposal ...` lead sentence
 * plus optional structured bullet points so deliverables/counts/constraints are never crammed
 * into a single heavy paragraph.
 */
export function parseProposalIntroduction(rawSummary: string): {
  lead: string;
  points: string[];
} {
  const formatted = formatProposalSummaryText(rawSummary);
  if (!formatted) return { lead: '', points: [] };

  const rawLines = formatted
    .split(/\r?\n/)
    .map(l => cleanOptionalPluralArtifact(stripEmDashesFromBubbleProse(l.trim())))
    .filter(Boolean);
  if (rawLines.length === 0) return { lead: '', points: [] };

  const bulletLineRe = /^(?:[-*•]|\d+[.)])\s+(.+)$/;
  const explicitLeadLines: string[] = [];
  const explicitPoints: string[] = [];
  for (const line of rawLines) {
    const bMatch = line.match(bulletLineRe);
    if (bMatch) {
      explicitPoints.push(bMatch[1].replace(/\s*·\s*/g, ', ').trim());
    } else if (explicitPoints.length === 0) {
      explicitLeadLines.push(line);
    } else {
      explicitPoints.push(line.replace(/\s*·\s*/g, ', ').trim());
    }
  }
  if (explicitPoints.length > 0) {
    const leadJoined = formatProposalSummaryText(explicitLeadLines.join(' '));
    return { lead: leadJoined, points: explicitPoints };
  }

  const singleParagraph = rawLines.join(' ');
  // Unpack jammed parenthetical deliverable lists such as:
  // `This proposal will generate ... for Segment "X" (3 teaching note slides, 1 visual/media item(s), and 5 checkpoint questions) in "Y".`
  const parenMatch = singleParagraph.match(/\(([^()]{10,})\)/);
  if (parenMatch) {
    const inside = parenMatch[1].trim();
    const candidateParts = inside
      .split(/(?:\s*;\s*|\s*·\s*|\s*,\s*and\s+|\s*,\s*|\s+and\s+)/i)
      .map(p => cleanOptionalPluralArtifact(p.trim()))
      .filter(Boolean);
    const looksLikeDeliverableList =
      candidateParts.length >= 2 &&
      candidateParts.some(p =>
        /\b(?:\d+|slides?|questions?|checkpoints?|media|images?|videos?|stems?|options?|explanations?|samples?|bloom|sections?|chapters?|topics?|segments?)\b/i.test(
          p,
        ),
      );
    if (looksLikeDeliverableList) {
      const strippedLead = singleParagraph
        .replace(parenMatch[0], '')
        .replace(/\s{2,}/g, ' ')
        .replace(/\s+([.,;!?])/g, '$1')
        .trim();
      return {
        lead: formatProposalSummaryText(strippedLead),
        points: candidateParts,
      };
    }
  }

  // Unpack multi-sentence introductions into lead + points when 2+ follow-up sentences exist
  const sentences = singleParagraph
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/)
    .map(s => s.trim())
    .filter(Boolean);
  if (sentences.length >= 2) {
    return {
      lead: formatProposalSummaryText(sentences[0]),
      points: sentences.slice(1).map(s => s.replace(/[.]+$/, '').trim()),
    };
  }

  return { lead: singleParagraph, points: [] };
}

function buildFallbackProposalSections(
  snapshot: EngineRequestTargetSnapshot,
  userPrompt: string,
): {
  breakdown: EngineProposalBreakdownItem[];
  approach: EngineProposalBreakdownItem[];
} {
  const topicNames =
    snapshot.chapterTopics?.map((t) => t.title).filter(Boolean).slice(0, 4).join(', ') ||
    snapshot.chapterTitle ||
    snapshot.subjectName ||
    snapshot.stage;
  const gradeLabel = snapshot.className || 'the target grade level';
  const singleTargetSubtitle =
    extractStrictSingleSubtitle(snapshot.targetLabel) || snapshot.chapterTitle || snapshot.stage;
  return {
    breakdown: [
      {
        label: 'Inspect Curriculum & Source Scope',
        count: singleTargetSubtitle,
        details: `Examine the target scope (${topicNames}) and any attached reference materials.\nExtract core concepts, terminology, and learning objectives aligned with ${gradeLabel}.`,
      },
      {
        label: 'Map Concepts & Allocate Coverage',
        details: `Distribute requested ${snapshot.stage} items across the identified topics without omitting key subtopics.\nAlign item counts and structure with the user instruction: "${userPrompt.trim().slice(0, 140)}".`,
      },
      {
        label: 'Synthesize Stage Content & Explanations',
        details: `Draft each ${snapshot.stage} item with clear grade-appropriate phrasing and worked reasoning.\nEnsure every item includes accurate explanations and plausible distractors or scaffolding where applicable.`,
      },
      {
        label: 'Validate Schema & Curriculum Fidelity',
        details: `Verify all generated items against the strict ${snapshot.stage} JSON contract.\nConfirm zero duplicate items and complete fidelity to the source material before presenting for Review.`,
      },
    ],
    approach: [
      {
        label: 'Pedagogical & Grade-Level Alignment',
        count: gradeLabel,
        details: `Calibrate vocabulary, cognitive depth, and examples to ${gradeLabel} (${snapshot.subjectName || snapshot.stage}).\nBalance recall, conceptual understanding, and applied reasoning.`,
      },
      {
        label: 'Strict Stage Schema & Review Gate',
        count: snapshot.stage,
        details: `Enforce canonical ${snapshot.stage} field structures and deterministic IDs.\nPresent the generated output in Review (Report, Preview, and JSON) for explicit approval before saving.`,
      },
    ],
  };
}

function normalizeStructuredProposal(
  rawProposal: unknown,
  fallbackTitle: string,
  fallbackText: string,
  snapshot: EngineRequestTargetSnapshot,
  userPrompt: string,
  previousProposal?: EngineConfirmGenerationAction | null,
): EngineStructuredProposal {
  const obj = rawProposal && typeof rawProposal === 'object' ? (rawProposal as Record<string, unknown>) : {};
  const rawTitle =
    typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : fallbackTitle;
  const rawSubtitle =
    typeof obj.subtitle === 'string' && obj.subtitle.trim()
      ? obj.subtitle.trim()
      : snapshot.targetLabel && !rawTitle.toLowerCase().includes(snapshot.targetLabel.toLowerCase())
        ? snapshot.targetLabel
        : '';
  const splitHdr = splitBubbleHeadingAndSubtitle(rawTitle, rawSubtitle, snapshot.stage);
  const rawSummary =
    typeof obj.summary === 'string' && obj.summary.trim()
      ? obj.summary.trim()
      : typeof obj.notes === 'string' && obj.notes.trim()
        ? obj.notes.trim()
        : splitHdr.heading;
  const parsedIntro = parseProposalIntroduction(rawSummary);
  const summary = stripEmDashesFromBubbleProse(parsedIntro.lead);
  const objective =
    typeof obj.objective === 'string' && obj.objective.trim()
      ? stripEmDashesFromBubbleProse(obj.objective.trim())
      : fallbackText && !fallbackText.startsWith('{')
        ? stripEmDashesFromBubbleProse(fallbackText.split('\n\n')[0].replace(/^[#>*-\s]+/, '').trim())
        : splitHdr.heading;
  const rawSummaryBullets = Array.isArray(obj.summaryBullets)
    ? obj.summaryBullets
        .map((b: unknown) => stripEmDashesFromBubbleProse(String(b ?? '').trim()))
        .filter(Boolean)
    : [];
  const rawStats = Array.isArray(obj.stats)
    ? obj.stats
        .filter((s: any) => s && typeof s === 'object' && s.label && s.value)
        .map((s: any) => ({
          label: stripEmDashesFromBubbleProse(String(s.label).trim()),
          value: stripEmDashesFromBubbleProse(String(s.value).trim()),
        }))
        .filter(s => Boolean(s.label) && Boolean(s.value))
    : [];
  const parsedBreakdown = normalizeProposalSectionItems(obj.breakdown, 'Step');
  const parsedApproach = normalizeProposalSectionItems(obj.approach, 'Approach');
  const prevBreakdown = previousProposal?.proposal?.breakdown ?? [];
  const prevApproach = normalizeProposalSectionItems(previousProposal?.proposal?.approach, 'Approach');
  const fallbackSections = buildFallbackProposalSections(snapshot, userPrompt);

  const breakdown =
    parsedBreakdown.length > 0
      ? parsedBreakdown
      : prevBreakdown.length > 0
        ? prevBreakdown
        : fallbackSections.breakdown;
  const approach =
    parsedApproach.length > 0
      ? parsedApproach
      : prevApproach.length > 0
        ? prevApproach
        : fallbackSections.approach;

  const notes =
    typeof obj.notes === 'string' && obj.notes.trim() ? obj.notes.trim() : undefined;

  const synthesizedSummaryBullets =
    rawSummaryBullets.length >= 2
      ? rawSummaryBullets
      : [
          ...(objective && objective.toLowerCase() !== summary.toLowerCase() ? [objective] : []),
          ...parsedIntro.points,
          ...approach.slice(0, 2).map(a => {
            const firstPt = splitBreakdownDetailsIntoPoints(a.details)[0];
            return firstPt ? `${a.label}: ${firstPt}` : a.label;
          }),
        ].slice(0, 4);

  return {
    title: splitHdr.heading,
    ...(splitHdr.subtitle ? { subtitle: splitHdr.subtitle } : {}),
    ...(summary ? { summary } : {}),
    ...(synthesizedSummaryBullets.length >= 2 ? { summaryBullets: synthesizedSummaryBullets } : {}),
    ...(rawStats.length > 0 ? { stats: rawStats } : {}),
    objective,
    breakdown,
    approach,
    ...(notes ? { notes: stripEmDashesFromBubbleProse(notes) } : {}),
  };
}

/** A report card's `summary` is prose, but models sometimes return it as a list of sentences. */
function readCardSummary(value: unknown): string | undefined {
  const text = Array.isArray(value)
    ? value.map(part => String(part ?? '').trim()).filter(Boolean).join(' ')
    : typeof value === 'string'
      ? value.trim()
      : '';
  return text || undefined;
}

export {
  isActivityOrModalityOnlyTitle,
  sanitizeThematicCardSections,
  sanitizeJsonStringWithInnerQuoteRepair,
};

/**
 * A report card's `sections`, each `{ title, items? }` with the items it covers. Anything else — a value that
 * is not an array, an entry without a non-empty string `title`, non-string items — is dropped, never stringified.
 */
function readCardSections(value: unknown, parentTitle?: string): EngineOutlineCardSection[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const sections: EngineOutlineCardSection[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const { title, items } = raw as Record<string, unknown>;
    if (typeof title !== 'string' || !title.trim()) continue;
    const covered = Array.isArray(items)
      ? items.filter((item): item is string => typeof item === 'string').map(item => item.trim()).filter(Boolean)
      : [];
    sections.push({ title: title.trim(), ...(covered.length > 0 ? { items: covered } : {}) });
  }
  return sections.length > 0 ? sanitizeThematicCardSections(sections, parentTitle) : undefined;
}

function cleanPhase1ScopeTitle(rawTitle: string): string {
  const raw = String(rawTitle ?? '').trim();
  if (!raw) return '';
  const hasCodeOrSubstrand =
    /\b(?:B|BS|KG|JHS|SHS)\d+(?:\.\d+){2,5}\b|\bSub-?strand\s*\d+/i.test(raw);
  if (hasCodeOrSubstrand) {
    return cleanCurriculumHeaderTitle(raw) || raw;
  }
  return raw
    .replace(/\[\s*id\s*:\s*[^\]\n]+\]/gi, '')
    .replace(/[*#`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeScopeEntry(raw: unknown, fallbackAction: EngineOutlinePhase1ScopeEntry['action']): EngineOutlinePhase1ScopeEntry | null {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const coordMatches = Array.from(trimmed.matchAll(/\[id:\s*([^\]]+)\]/gi)).map(m => m[1].trim());
    return {
      title: trimmed.slice(0, 90),
      action: fallbackAction,
      description: trimmed,
      reason:
        fallbackAction === 'aligned'
          ? 'Aligned across Syllabus & Textbook'
          : fallbackAction === 'skip'
            ? 'Not required by uploaded Syllabus'
            : 'Gap identified during Phase 1 alignment',
      path: [],
      ...(coordMatches.length > 0 ? { coordinates: coordMatches } : {}),
    };
  }
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const rawTitle = String(r.title ?? r.topic ?? r.chapter ?? r.name ?? '').trim();
  const cleanedSubdomainTitle = cleanPhase1ScopeTitle(rawTitle) || rawTitle;
  const description = String(r.description ?? r.details ?? cleanedSubdomainTitle).trim();
  const summary = readCardSummary(r.summary);
  const rawSections = readCardSections(r.sections, cleanedSubdomainTitle || description);
  const sections =
    rawSections && rawSections.length === 1 && (rawSections[0].items?.length ?? 0) >= 2
      ? ensureMinimumTwoChapterSections(cleanedSubdomainTitle || description, rawSections)
      : rawSections;
  const title =
    isActivityOrModalityOnlyTitle(cleanedSubdomainTitle) && sections && sections.length > 0
      ? sections[0].title
      : cleanedSubdomainTitle;
  if (!title && !description) return null;
  const explicitActionRaw = r.action ?? r.status;
  const rawAction = String(explicitActionRaw ?? '').trim().toLowerCase();
  let action: EngineOutlinePhase1ScopeEntry['action'] = fallbackAction;
  if (rawAction === 'aligned' || rawAction === 'complete' || rawAction === 'valid') action = 'aligned';
  else if (rawAction === 'upgrade' || rawAction === 'needs_upgrade' || rawAction === 'shallow' || rawAction === 'incomplete') action = 'upgrade';
  else if (rawAction === 'add_from_textbook' || rawAction === 'textbook_available' || rawAction === 'add') action = 'add_from_textbook';
  else if (rawAction === 'synthesize' || rawAction === 'ai_synthesis' || rawAction === 'missing_from_both') action = 'synthesize';
  else if (rawAction === 'skip' || rawAction === 'out_of_scope') action = 'skip';
  else if (rawAction === 'drift' || rawAction === 'outline_drift') action = 'drift';
  else if (explicitActionRaw === undefined || explicitActionRaw === null || !rawAction) {
    if (fallbackAction === 'add_from_textbook') {
      const hasAudit = Boolean(r.auditDetails && typeof r.auditDetails === 'object' && Object.keys(r.auditDetails as object).length > 0);
      const hasCoords = Array.isArray(r.coordinates) && r.coordinates.some(c => Boolean(String(c ?? '').trim()));
      action = hasAudit ? 'upgrade' : hasCoords ? 'add_from_textbook' : 'synthesize';
    } else if (fallbackAction === 'skip') {
      const isUnitsPath =
        Array.isArray(r.path) && String(r.path[0] ?? '').trim().toLowerCase() === 'units';
      action = isUnitsPath ? 'drift' : 'skip';
    }
  }

  const reason = String(r.reason ?? r.rationale ?? r.sourceNote ?? '').trim() || (
    action === 'aligned'
      ? 'Aligned across Syllabus & Textbook'
      : action === 'upgrade'
        ? 'Present in Outline but requires pedagogical depth or structural upgrade'
        : action === 'add_from_textbook'
          ? 'Required by Syllabus and available in Marked/Source Textbook'
          : action === 'synthesize'
            ? 'Required by Syllabus; absent from Textbook (requires AI synthesis)'
            : action === 'drift'
              ? 'Present in existing Outline but not required by uploaded Syllabus'
              : 'Present in Textbook but excluded from uploaded Syllabus'
  );
  const path = Array.isArray(r.path)
    ? r.path.map(p => (typeof p === 'number' ? p : String(p ?? '').trim())).filter(p => p !== '')
    : [];
  const coordinates = Array.isArray(r.coordinates)
    ? r.coordinates.map(c => String(c ?? '').trim()).filter(Boolean)
    : [];
  const auditObj = r.auditDetails && typeof r.auditDetails === 'object' ? (r.auditDetails as Record<string, unknown>) : null;
  const auditDetails = auditObj
    ? {
        ...(typeof auditObj.chapterTitle === 'string' ? { chapterTitle: auditObj.chapterTitle.trim() } : {}),
        ...(typeof auditObj.descriptionStatus === 'string' ? { descriptionStatus: auditObj.descriptionStatus.trim() } : {}),
        ...(typeof auditObj.objectivesStatus === 'string' ? { objectivesStatus: auditObj.objectivesStatus.trim() } : {}),
        ...(typeof auditObj.prerequisitesStatus === 'string' ? { prerequisitesStatus: auditObj.prerequisitesStatus.trim() } : {}),
        ...(typeof auditObj.headersStatus === 'string' ? { headersStatus: auditObj.headersStatus.trim() } : {}),
        ...(typeof auditObj.segmentsStatus === 'string' ? { segmentsStatus: auditObj.segmentsStatus.trim() } : {}),
      }
    : undefined;

  return {
    title: title || description.slice(0, 80),
    action,
    description: description || title,
    reason,
    ...(summary ? { summary } : {}),
    ...(sections ? { sections } : {}),
    path,
    ...(coordinates.length > 0 ? { coordinates } : {}),
    ...(auditDetails && Object.keys(auditDetails).length > 0 ? { auditDetails } : {}),
  };
}

export function parseOutlinePhase1Domains(rawText: string): EngineOutlinePhase1DomainReport[] {
  const text = String(rawText ?? '');
  const match =
    text.match(AURA_PHASE1_DOMAINS_TAG_RE) ??
    text.match(/```(?:json)?\s*(\{\s*"domains"\s*:\s*\[[\s\S]*?\})\s*```/i);
  if (!match || !match[1]) return [];
  const rawBlock = match[1]
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const firstBracket = rawBlock.indexOf('[');
    const firstBrace = rawBlock.indexOf('{');
    let parsed: unknown;
    if (firstBracket >= 0 && (firstBrace === -1 || firstBracket < firstBrace)) {
      const lastBracket = rawBlock.lastIndexOf(']');
      const slice = lastBracket > firstBracket ? rawBlock.slice(firstBracket, lastBracket + 1) : rawBlock;
      parsed = JSON.parse(slice);
    } else {
      const cleaned = sanitizeLlmJsonString(rawBlock);
      parsed = JSON.parse(cleaned);
    }

    const rawDomains = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).domains)
        ? ((parsed as Record<string, unknown>).domains as unknown[])
        : [];

    const results: EngineOutlinePhase1DomainReport[] = [];
    rawDomains.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const d = item as Record<string, unknown>;
      const rawDomainTitle = String(d.title ?? d.domain ?? d.unitTitle ?? `Domain ${idx + 1}`).trim();
      const title = cleanPhase1ScopeTitle(rawDomainTitle) || rawDomainTitle;
      if (!title) return;
      const id = String(d.id ?? d.domainId ?? d.unitId ?? `domain-${idx + 1}`).trim();
      const unitId = typeof d.unitId === 'string' && d.unitId.trim() ? d.unitId.trim() : undefined;
      const isExistingUnit = Boolean(d.isExistingUnit ?? unitId);
      const subtitle = typeof d.subtitle === 'string' && d.subtitle.trim() ? d.subtitle.trim() : undefined;

      const alignedRaw = Array.isArray(d.alignedScope) ? d.alignedScope : Array.isArray(d.aligned) ? d.aligned : [];
      const missingRaw = Array.isArray(d.missingScope) ? d.missingScope : Array.isArray(d.missing) ? d.missing : [];
      const outOfScopeRaw = Array.isArray(d.outOfScope) ? d.outOfScope : [];

      const alignedScope = alignedRaw
        .map(entry => normalizeScopeEntry(entry, 'aligned'))
        .filter((e): e is EngineOutlinePhase1ScopeEntry => e !== null);
      const missingScope = missingRaw
        .map(entry => normalizeScopeEntry(entry, 'add_from_textbook'))
        .filter((e): e is EngineOutlinePhase1ScopeEntry => e !== null);
      const outOfScope = outOfScopeRaw
        .map(entry => normalizeScopeEntry(entry, 'skip'))
        .filter((e): e is EngineOutlinePhase1ScopeEntry => e !== null);

      const warnings = Array.isArray(d.warnings)
        ? d.warnings.map(w => String(w ?? '').trim()).filter(Boolean)
        : [];
      const summary = Array.isArray(d.summary)
        ? d.summary.map(s => String(s ?? '').trim()).filter(Boolean)
        : [];

      const rawStats = d.stats && typeof d.stats === 'object' ? (d.stats as Record<string, unknown>) : {};
      const resolveBucketCount = (rawVal: unknown, arrLen: number): number =>
        typeof rawVal === 'number' && Number.isFinite(rawVal) && (rawVal > 0 || arrLen === 0)
          ? rawVal
          : arrLen;
      const stats: EngineOutlinePhase1DomainStats = {
        aligned: resolveBucketCount(rawStats.aligned, alignedScope.length),
        missing: resolveBucketCount(rawStats.missing, missingScope.length),
        outOfScope: resolveBucketCount(rawStats.outOfScope, outOfScope.length),
        chaptersCount: typeof rawStats.chaptersCount === 'number' ? rawStats.chaptersCount : 0,
        topicsCount: typeof rawStats.topicsCount === 'number' ? rawStats.topicsCount : 0,
        headersCount: typeof rawStats.headersCount === 'number' ? rawStats.headersCount : 0,
        segmentsCount: typeof rawStats.segmentsCount === 'number' ? rawStats.segmentsCount : 0,
        warningsCount: resolveBucketCount(rawStats.warningsCount, warnings.length),
      };

      if (summary.length === 0) {
        summary.push(
          `${alignedScope.length} aligned scope item(s), ${missingScope.length} missing/upgrade item(s), and ${outOfScope.length} out-of-scope item(s).`,
        );
      }

      results.push({
        id,
        title,
        ...(unitId ? { unitId } : {}),
        isExistingUnit,
        ...(subtitle ? { subtitle } : {}),
        stats,
        summary,
        alignedScope,
        missingScope,
        outOfScope,
        warnings,
      });
    });

    return results;
  } catch {
    return [];
  }
}

export function parseOutlinePhase2ASubdomains(
  rawText: string,
  fallbackDomainTitle?: string,
): EngineOutlinePhase2AReport | null {
  const match = String(rawText ?? '').match(AURA_PHASE2A_SUBDOMAINS_TAG_RE);
  if (!match || !match[1]) return null;
  const rawBlock = match[1]
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const cleaned = sanitizeLlmJsonString(rawBlock);
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    const rawSubdomains = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.subdomains)
        ? (parsed.subdomains as unknown[])
        : [];
    if (rawSubdomains.length === 0) return null;

    const domainTitle =
      String(parsed.domainTitle ?? parsed.domain ?? fallbackDomainTitle ?? 'Selected Domain').trim() ||
      'Selected Domain';
    const domainId =
      String(parsed.domainId ?? parsed.unitId ?? `domain-${domainTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`).trim();
    const unitId = typeof parsed.unitId === 'string' && parsed.unitId.trim() ? parsed.unitId.trim() : undefined;
    const summary = Array.isArray(parsed.summary)
      ? parsed.summary.map(s => String(s ?? '').trim()).filter(Boolean)
      : [];

    const subdomains: EngineOutlinePhase2ASubdomain[] = [];
    rawSubdomains.forEach((raw, idx) => {
      if (!raw || typeof raw !== 'object') return;
      const sd = raw as Record<string, unknown>;
      const title = String(sd.title ?? sd.subdomain ?? sd.chapter ?? `Subdomain ${idx + 1}`).trim();
      if (!title) return;
      // A subdomain is a provisional grouping, so it never takes its existing chapter's id: several
      // subdomains may draw on the same chapter.
      const id = String(sd.id ?? sd.subdomainId ?? `subdomain-${idx + 1}`).trim();
      const rationale = String(sd.rationale ?? sd.description ?? sd.reason ?? '').trim();
      const summary = readCardSummary(sd.summary);
      const sections = readCardSections(sd.sections, title);
      const existingChapterId =
        typeof sd.existingChapterId === 'string' && sd.existingChapterId.trim()
          ? sd.existingChapterId.trim()
          : undefined;
      const existingChapterTitle =
        typeof sd.existingChapterTitle === 'string' && sd.existingChapterTitle.trim()
          ? sd.existingChapterTitle.trim()
          : undefined;

      const alignedRaw = Array.isArray(sd.alignedItems)
        ? sd.alignedItems
        : Array.isArray(sd.alignedScope)
          ? sd.alignedScope
          : Array.isArray(sd.aligned)
            ? sd.aligned
            : [];
      const missingRaw = Array.isArray(sd.missingItems)
        ? sd.missingItems
        : Array.isArray(sd.missingScope)
          ? sd.missingScope
          : Array.isArray(sd.missing)
            ? sd.missing
            : [];

      const alignedItems = alignedRaw
        .map(entry => normalizeScopeEntry(entry, 'aligned'))
        .filter((e): e is EngineOutlinePhase1ScopeEntry => e !== null);
      const missingItems = missingRaw
        .map(entry => normalizeScopeEntry(entry, 'add_from_textbook'))
        .filter((e): e is EngineOutlinePhase1ScopeEntry => e !== null);

      const estimatedTopics = Array.isArray(sd.estimatedTopics)
        ? sd.estimatedTopics.map(t => String(t ?? '').trim()).filter(Boolean)
        : Array.isArray(sd.topics)
          ? sd.topics.map(t => String(t ?? '').trim()).filter(Boolean)
          : [];

      subdomains.push({
        id,
        title,
        rationale: rationale || `Logical subdomain grouping within ${domainTitle}.`,
        ...(summary ? { summary } : {}),
        ...(sections ? { sections } : {}),
        ...(existingChapterId ? { existingChapterId } : {}),
        ...(existingChapterTitle ? { existingChapterTitle } : {}),
        alignedItems,
        missingItems,
        estimatedTopics,
      });
    });

    if (subdomains.length === 0) return null;

    if (summary.length === 0) {
      const totalAligned = subdomains.reduce((acc, s) => acc + s.alignedItems.length, 0);
      const totalMissing = subdomains.reduce((acc, s) => acc + s.missingItems.length, 0);
      summary.push(
        `Partitioned "${domainTitle}" into ${subdomains.length} logical subdomain(s) covering ${totalAligned} aligned textbook heading(s) and ${totalMissing} syllabus gap(s).`,
      );
    }

    return {
      domainId,
      domainTitle,
      ...(unitId ? { unitId } : {}),
      summary,
      subdomains,
    };
  } catch {
    return null;
  }
}

function parseSinglePhase2UnitObject(
  parsed: Record<string, unknown>,
  fallbackUnitTitle?: string,
  parentDomainId?: string,
  parentDomainTitle?: string,
  unitIdx = 0,
): EngineOutlinePhase2BReport | null {
  const rawChapters = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.chapters)
      ? (parsed.chapters as unknown[])
      : [];
  if (rawChapters.length === 0) return null;

  const domainTitle =
    String(parsed.domainTitle ?? parentDomainTitle ?? fallbackUnitTitle ?? '').trim() || undefined;
  const domainId =
    String(parsed.domainId ?? parentDomainId ?? '').trim() || undefined;
  const unitTitle =
    String(parsed.unitTitle ?? parsed.unit ?? parsed.title ?? parsed.domainTitle ?? fallbackUnitTitle ?? `Unit ${unitIdx + 1}`).trim() ||
    `Unit ${unitIdx + 1}`;
  const unitId =
    String(parsed.unitId ?? parsed.id ?? `unit-${unitTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`).trim();
  const isExistingUnit = Boolean(parsed.isExistingUnit);
  const summary = Array.isArray(parsed.summary)
    ? parsed.summary.map(s => String(s ?? '').trim()).filter(Boolean)
    : [];

  const chapters: EngineOutlinePhase2BChapter[] = [];
  rawChapters.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const ch = raw as Record<string, unknown>;
    const chapterTitle = String(ch.chapter ?? ch.title ?? ch.name ?? `Chapter ${idx + 1}`).trim();
    if (!chapterTitle) return;
    const id = String(ch.id ?? ch.chapterId ?? ch.existingChapterId ?? `chapter-${idx + 1}`).trim();
    const existingChapterId =
      typeof ch.existingChapterId === 'string' && ch.existingChapterId.trim()
        ? ch.existingChapterId.trim()
        : undefined;
    const existingChapterTitle =
      typeof ch.existingChapterTitle === 'string' && ch.existingChapterTitle.trim()
        ? ch.existingChapterTitle.trim()
        : undefined;
    const sourceSubdomainId =
      typeof ch.sourceSubdomainId === 'string' && ch.sourceSubdomainId.trim()
        ? ch.sourceSubdomainId.trim()
        : undefined;
    const rationale =
      String(ch.rationale ?? ch.description ?? ch.scopeNote ?? '').trim() ||
      `Chapter ${idx + 1} scope and textbook/syllabus alignment for Unit "${unitTitle}".`;
    const chSummary = readCardSummary(ch.summary);
    const sections = readCardSections(ch.sections, chapterTitle);
    const coordinates = Array.isArray(ch.coordinates)
      ? ch.coordinates.map(c => String(c ?? '').trim()).filter(Boolean)
      : [];
    const alignedItems = Array.isArray(ch.alignedItems)
      ? ch.alignedItems.map(a => String(a ?? '').trim()).filter(Boolean)
      : [];
    const missingItems = Array.isArray(ch.missingItems)
      ? ch.missingItems.map(m => String(m ?? '').trim()).filter(Boolean)
      : [];
    const integratedGaps = Array.isArray(ch.integratedGaps)
      ? ch.integratedGaps.map(g => String(g ?? '').trim()).filter(Boolean)
      : missingItems.length > 0
        ? missingItems
        : [];
    // Phase 3 plans 2–5 Topics per Chapter, so the estimate is kept in that range: the stated count when there is one,
    // else one Topic per Section.
    const statedEstimate =
      typeof ch.estimatedTopics === 'number'
        ? ch.estimatedTopics
        : typeof ch.estimatedTopics === 'string'
          ? Number.parseFloat(ch.estimatedTopics)
          : Number.NaN;
    const estimatedTopics = Math.min(
      5,
      Math.max(2, Number.isFinite(statedEstimate) ? Math.round(statedEstimate) : (sections?.length ?? 0)),
    );

    chapters.push({
      id,
      chapter: chapterTitle,
      ...(existingChapterId ? { existingChapterId } : {}),
      ...(existingChapterTitle ? { existingChapterTitle } : {}),
      ...(sourceSubdomainId ? { sourceSubdomainId } : {}),
      rationale,
      ...(chSummary ? { summary: chSummary } : {}),
      ...(sections ? { sections } : {}),
      ...(coordinates.length > 0 ? { coordinates } : {}),
      ...(alignedItems.length > 0 ? { alignedItems } : {}),
      ...(missingItems.length > 0 ? { missingItems } : {}),
      ...(integratedGaps.length > 0 ? { integratedGaps } : {}),
      estimatedTopics,
    });
  });

  if (chapters.length === 0) return null;

  if (summary.length === 0) {
    summary.push(
      `Course structure for Unit "${unitTitle}": ${chapters.length} Chapter(s) with mapped textbook headings and syllabus gap coverage.`,
    );
  }

  return {
    unitId,
    unitTitle,
    ...(domainId ? { domainId } : {}),
    ...(domainTitle ? { domainTitle } : {}),
    isExistingUnit,
    summary,
    chapters,
  };
}

const OTHER_OUTLINE_PHASE_TAG_RE =
  /<aura_phase(?:1_domains|2a_subdomains|3_chapter_contents|4_mapping|5_segmentation)>/i;
const UNTAGGED_PHASE2_JSON_RE =
  /```(?:json)?\s*(\{\s*"(?:domainId|domainTitle|units|unitId|unitTitle)"[\s\S]*?"chapters"\s*:\s*\[[\s\S]*?\})\s*```/i;
// Chapter fields that only Phase 3–5 payloads carry; their Unit/Chapter JSON otherwise resembles a Phase 2 structure.
const LATER_PHASE_CHAPTER_KEYS = ['objectives', 'prerequisites', 'topics', 'plannedSegments', 'segments', 'scenes'];

function hasLaterPhaseChapterFields(parsed: Record<string, unknown>): boolean {
  const unitObjects: unknown[] = Array.isArray(parsed.units) ? parsed.units : [parsed];
  return unitObjects.some(unit => {
    const chapters = unit && typeof unit === 'object' ? (unit as Record<string, unknown>).chapters : undefined;
    return (
      Array.isArray(chapters) &&
      chapters.some(
        chapter =>
          Boolean(chapter) &&
          typeof chapter === 'object' &&
          LATER_PHASE_CHAPTER_KEYS.some(key => key in (chapter as Record<string, unknown>)),
      )
    );
  });
}

/**
 * Parses the Phase 2 Unit structure from `<aura_phase2b_structure>`. With `allowUntaggedJson`, which callers set
 * only while Phase 2 is the active phase, a fenced JSON structure without the tag is accepted too, unless the reply
 * carries another phase's tag or the JSON has Phase 3–5 Chapter fields.
 */
export function parseOutlinePhase2Units(
  rawText: string,
  fallbackUnitTitle?: string,
  options?: { allowUntaggedJson?: boolean },
): EngineOutlinePhase2BReport[] {
  const text = String(rawText ?? '');
  const taggedMatch = text.match(AURA_PHASE2B_STRUCTURE_TAG_RE);
  const untaggedMatch =
    !taggedMatch && options?.allowUntaggedJson && !OTHER_OUTLINE_PHASE_TAG_RE.test(text)
      ? text.match(UNTAGGED_PHASE2_JSON_RE)
      : null;
  const match = taggedMatch ?? untaggedMatch;
  if (!match || !match[1]) return [];
  const rawBlock = match[1]
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const cleaned = sanitizeLlmJsonString(rawBlock);
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return [];
    if (untaggedMatch && hasLaterPhaseChapterFields(parsed)) return [];

    const parentDomainId = typeof parsed.domainId === 'string' ? parsed.domainId.trim() : undefined;
    const parentDomainTitle =
      typeof parsed.domainTitle === 'string' && parsed.domainTitle.trim()
        ? parsed.domainTitle.trim()
        : fallbackUnitTitle;

    if (Array.isArray(parsed.units) && parsed.units.length > 0) {
      const units: EngineOutlinePhase2BReport[] = [];
      (parsed.units as unknown[]).forEach((rawUnit, idx) => {
        if (!rawUnit || typeof rawUnit !== 'object') return;
        const unitObj = parseSinglePhase2UnitObject(
          rawUnit as Record<string, unknown>,
          fallbackUnitTitle,
          parentDomainId,
          parentDomainTitle,
          idx,
        );
        if (unitObj) units.push(unitObj);
      });
      if (units.length > 0) return units;
    }

    const single = parseSinglePhase2UnitObject(
      parsed,
      fallbackUnitTitle,
      parentDomainId,
      parentDomainTitle,
      0,
    );
    return single ? [single] : [];
  } catch {
    return [];
  }
}

export function parseOutlinePhase2BStructure(
  rawText: string,
  fallbackUnitTitle?: string,
): EngineOutlinePhase2BReport | null {
  const units = parseOutlinePhase2Units(rawText, fallbackUnitTitle);
  return units[0] ?? null;
}

export function normalizeOutlineObjectiveText(raw: string): string {
  let text = String(raw ?? '').trim();
  if (!text) return '';
  text = text
    .replace(/^\[?\s*(?:Obj(?:ective)?|O)\s*\d+\s*\]?\s*[:·.\-–—]?\s*/i, '')
    .replace(
      /^(?:Objective\s*\d+\s*)?\((?:Remember|Understand|Apply|Analyze|Analyse|Evaluate|Create|Identify|Explain|Predict|Synthesize)[^)]*\)\s*[:·.\-–—]?\s*/i,
      '',
    )
    .replace(/^(?:\d+\s*[·.)\-:]\s*)?(?:(?:Remember|Understand|Apply|Analyze|Analyse|Evaluate|Create|Identify|Explain|Predict|Synthesize)(?:\s*\/\s*(?:Remember|Understand|Apply|Analyze|Analyse|Evaluate|Create|Identify|Explain|Predict|Synthesize))*)\s*:\s*/i, '')
    .replace(/^(?:Level\s*\d+|Objective\s*\d+)\s*[:·\-]\s*/i, '')
    .replace(/\s*\((?:Remember|Understand|Apply|Analyze|Analyse|Evaluate|Create|Identify|Explain|Predict|Synthesize)(?:\s*\/\s*(?:Remember|Understand|Apply|Analyze|Analyse|Evaluate|Create|Identify|Explain|Predict|Synthesize))*\)\s*\.?$/i, m => (m.trim().endsWith('.') ? '.' : ''))
    .trim();
  if (!text) return '';
  if (/^You\s+will\s+be\s+able\s+to\b/i.test(text)) {
    return text.replace(/^you\s+will\s+be\s+able\s+to\b/i, 'You will be able to');
  }
  if (/^(?:Students?|Learners?|Pupils?)\s+will\s+be\s+able\s+to\b/i.test(text)) {
    return text.replace(/^(?:Students?|Learners?|Pupils?)\s+will\s+be\s+able\s+to\b/i, 'You will be able to');
  }
  if (/^To\s+be\s+able\s+to\b/i.test(text)) {
    return text.replace(/^To\s+be\s+able\s+to\b/i, 'You will be able to');
  }
  if (/^To\s+[a-z]/i.test(text)) {
    return `You will be able to ${text.slice(3).trim()}`;
  }
  return `You will be able to ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}

export function normalizeOutlinePrerequisiteText(raw: string): string {
  let text = String(raw ?? '').trim();
  if (!text) return '';
  text = text
    .replace(/^\[?\s*(?:P(?:rerequisite)?)\s*\d+\s*\]?\s*[:·.\-–—]?\s*/i, '')
    .replace(/^(?:(?:\d+|P\d+|Prerequisite\s*\d+)\s*[·.)\-:]\s*|[-*•]\s+)/i, '')
    .trim();
  if (!text) return '';
  if (/^I\s+know\b/i.test(text)) {
    return text.replace(/^i\s+know\b/i, 'I know');
  }
  if (/^(?:Students?|Learners?|Pupils?)\s+know\b/i.test(text)) {
    return text.replace(/^(?:Students?|Learners?|Pupils?)\s+know\b/i, 'I know');
  }
  if (/^Know(?:ing)?\s+/i.test(text)) {
    return `I know ${text.replace(/^Know(?:ing)?\s+/i, '').trim()}`;
  }
  return `I know ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}

const NON_PHASE3_OUTLINE_TAG_RE =
  /<aura_phase(?:1_domains|2a_subdomains|2b?_structure|4_mapping|5_segmentation)>/i;
const UNTAGGED_PHASE3_JSON_RE =
  /```(?:json)?\s*(\{\s*"(?:unitId|unitTitle|unit|chapters)"[\s\S]*?"(?:objectives|topics)"\s*:\s*\[[\s\S]*?\})\s*```/i;
const PHASE4_OR_5_TOPIC_KEYS = ['headers', 'commentParts', 'plannedSegments', 'segments', 'scenes'];

function hasPhase4Or5TopicFields(parsed: Record<string, unknown>): boolean {
  const chapters = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.chapters)
      ? (parsed.chapters as unknown[])
      : [];
  return chapters.some(ch => {
    if (!ch || typeof ch !== 'object') return false;
    const chObj = ch as Record<string, unknown>;
    if (PHASE4_OR_5_TOPIC_KEYS.some(k => k in chObj)) return true;
    const topics = Array.isArray(chObj.topics) ? (chObj.topics as unknown[]) : [];
    return topics.some(
      tp =>
        Boolean(tp) &&
        typeof tp === 'object' &&
        PHASE4_OR_5_TOPIC_KEYS.some(k => k in (tp as Record<string, unknown>)),
    );
  });
}

export function parseOutlinePhase3ChapterContents(
  rawText: string,
  fallbackUnitTitle?: string,
  options?: { allowUntaggedJson?: boolean },
): EngineOutlinePhase3Report | null {
  const text = String(rawText ?? '');
  const taggedMatch = text.match(AURA_PHASE3_CHAPTER_CONTENTS_TAG_RE);
  const untaggedMatch =
    !taggedMatch && options?.allowUntaggedJson && !NON_PHASE3_OUTLINE_TAG_RE.test(text)
      ? text.match(UNTAGGED_PHASE3_JSON_RE)
      : null;
  const match = taggedMatch ?? untaggedMatch;
  if (!match || !match[1]) return null;
  const rawBlock = match[1]
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const cleaned = sanitizeLlmJsonString(rawBlock);
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (untaggedMatch && hasPhase4Or5TopicFields(parsed)) return null;

    const rawChapters = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.chapters)
        ? (parsed.chapters as unknown[])
        : [];
    if (rawChapters.length === 0) return null;

    const unitTitle =
      String(parsed.unitTitle ?? parsed.unit ?? parsed.domainTitle ?? fallbackUnitTitle ?? 'Selected Unit').trim() ||
      'Selected Unit';
    const unitId =
      String(parsed.unitId ?? parsed.id ?? `unit-${unitTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`).trim();
    const isExistingUnit = Boolean(parsed.isExistingUnit);
    const summary = Array.isArray(parsed.summary)
      ? parsed.summary.map(s => String(s ?? '').trim()).filter(Boolean)
      : [];

    const chapters: EngineOutlinePhase3Chapter[] = [];
    rawChapters.forEach((raw, idx) => {
      if (!raw || typeof raw !== 'object') return;
      const ch = raw as Record<string, unknown>;
      const chapterTitle = String(ch.chapter ?? ch.title ?? ch.name ?? `Chapter ${idx + 1}`).trim();
      if (!chapterTitle) return;
      const id = String(ch.id ?? ch.chapterId ?? ch.existingChapterId ?? `chapter-${idx + 1}`).trim();
      const existingChapterId =
        typeof ch.existingChapterId === 'string' && ch.existingChapterId.trim()
          ? ch.existingChapterId.trim()
          : undefined;
      const description = String(ch.description ?? '').trim();
      const summary = readCardSummary(ch.summary);
      const sections = readCardSections(ch.sections, chapterTitle);
      const objectives = Array.isArray(ch.objectives)
        ? ch.objectives.map(o => normalizeOutlineObjectiveText(String(o ?? ''))).filter(Boolean)
        : [];
      const prerequisites = Array.isArray(ch.prerequisites)
        ? ch.prerequisites.map(p => normalizeOutlinePrerequisiteText(String(p ?? ''))).filter(Boolean)
        : [];

      const rawTopics = Array.isArray(ch.topics) ? (ch.topics as unknown[]) : [];
      const topics: EngineOutlinePhase3Topic[] = [];
      rawTopics.forEach((rawTopic, tIdx) => {
        if (typeof rawTopic === 'string') {
          const tTitle = rawTopic.trim();
          if (!tTitle) return;
          const coordMatches = Array.from(tTitle.matchAll(/\[id:\s*([^\]]+)\]/gi)).map(m => m[1].trim());
          topics.push({
            id: `topic-${idx + 1}-${tIdx + 1}`,
            title: tTitle.replace(/\s*\[id:\s*[^\]]+\]/gi, '').trim() || tTitle,
            sourceType: /synthesiz/i.test(tTitle) ? 'synthesized' : 'textbook',
            ...(coordMatches.length > 0 ? { coordinates: coordMatches } : {}),
          });
          return;
        }
        if (!rawTopic || typeof rawTopic !== 'object') return;
        const tp = rawTopic as Record<string, unknown>;
        const rawTTitle = String(tp.title ?? tp.topic ?? tp.name ?? '').trim();
        if (!rawTTitle) return;
        const rawScopeNote =
          typeof tp.scopeNote === 'string' && tp.scopeNote.trim()
            ? tp.scopeNote.trim()
            : typeof tp.description === 'string' && tp.description.trim()
              ? tp.description.trim()
              : undefined;
        const tTitle =
          isActivityOrModalityOnlyTitle(rawTTitle) && rawScopeNote && !isActivityOrModalityOnlyTitle(rawScopeNote)
            ? rawScopeNote.replace(/^(?:covers|introduces|explains|teaches)\s+/i, '').replace(/[.]+$/, '').slice(0, 80).trim() || rawTTitle
            : rawTTitle;
        if (!tTitle) return;
        const tId = String(tp.id ?? tp.topicId ?? tp.existingTopicId ?? `topic-${idx + 1}-${tIdx + 1}`).trim();
        const existingTopicId =
          typeof tp.existingTopicId === 'string' && tp.existingTopicId.trim()
            ? tp.existingTopicId.trim()
            : undefined;
        const rawSource = String(tp.sourceType ?? tp.action ?? 'textbook').toLowerCase();
        const sourceType: EngineOutlinePhase3Topic['sourceType'] =
          rawSource.includes('synth')
            ? 'synthesized'
            : rawSource.includes('upgr')
              ? 'upgrade'
              : 'textbook';
        const coordinates = Array.isArray(tp.coordinates)
          ? tp.coordinates.map(c => String(c ?? '').trim()).filter(Boolean)
          : [];
        const scopeNote =
          typeof tp.scopeNote === 'string' && tp.scopeNote.trim()
            ? tp.scopeNote.trim()
            : typeof tp.description === 'string' && tp.description.trim()
              ? tp.description.trim()
              : undefined;
        const maxObjIndex = Math.max(4, objectives.length);
        const rawAlignedObjs = Array.isArray(tp.alignedObjectives)
          ? tp.alignedObjectives
          : Array.isArray(tp.objectives)
            ? tp.objectives
            : [];
        const alignedObjectives = Array.from(
          new Set(
            rawAlignedObjs
              .map(val => {
                if (typeof val === 'number' && Number.isInteger(val)) return val;
                const m = String(val ?? '').match(/(\d+)/);
                return m ? Number(m[1]) : NaN;
              })
              .filter(n => Number.isInteger(n) && n >= 1 && n <= maxObjIndex),
          ),
        ).sort((a, b) => a - b);
        topics.push({
          id: tId,
          title: tTitle,
          ...(existingTopicId ? { existingTopicId } : {}),
          sourceType,
          ...(coordinates.length > 0 ? { coordinates } : {}),
          ...(scopeNote ? { scopeNote } : {}),
          ...(alignedObjectives.length > 0 ? { alignedObjectives } : {}),
        });
      });

      // Strict Phase 3 Topic Count Rule: maximum of 5 topics per Chapter (2-5 topics strictly).
      // If more than 5 topics were emitted, consolidate excess topics into the 5th topic without losing coordinates or alignedObjectives.
      while (topics.length > 5) {
        const last = topics.pop()!;
        const prev = topics.pop()!;
        const mergedTitle = prev.title.toLowerCase().includes(last.title.toLowerCase())
          ? prev.title
          : `${prev.title} & ${last.title}`;
        const mergedCoords = Array.from(
          new Set([...(prev.coordinates ?? []), ...(last.coordinates ?? [])]),
        );
        const mergedAlignedObjs = Array.from(
          new Set([...(prev.alignedObjectives ?? []), ...(last.alignedObjectives ?? [])]),
        ).sort((a, b) => a - b);
        const mergedScopeNote = [prev.scopeNote?.trim(), last.scopeNote?.trim()]
          .filter(Boolean)
          .join(' ')
          .trim();
        const mergedSourceType: EngineOutlinePhase3Topic['sourceType'] =
          prev.sourceType === last.sourceType
            ? prev.sourceType
            : prev.sourceType === 'upgrade' || last.sourceType === 'upgrade'
              ? 'upgrade'
              : 'textbook';
        topics.push({
          id: prev.id,
          title: mergedTitle,
          ...(prev.existingTopicId || last.existingTopicId
            ? { existingTopicId: prev.existingTopicId ?? last.existingTopicId }
            : {}),
          sourceType: mergedSourceType,
          ...(mergedCoords.length > 0 ? { coordinates: mergedCoords } : {}),
          ...(mergedScopeNote ? { scopeNote: mergedScopeNote } : {}),
          ...(mergedAlignedObjs.length > 0 ? { alignedObjectives: mergedAlignedObjs } : {}),
        });
      }

      const coveredSet = new Set<number>();
      topics.forEach(tp => {
        tp.alignedObjectives?.forEach(n => coveredSet.add(n));
      });
      const expectedCount = objectives.length > 0 ? objectives.length : 4;
      const uncoveredObjectives: number[] = [];
      if (coveredSet.size > 0) {
        for (let i = 1; i <= expectedCount; i++) {
          if (!coveredSet.has(i)) uncoveredObjectives.push(i);
        }
      }

      chapters.push({
        id,
        chapter: chapterTitle,
        ...(existingChapterId ? { existingChapterId } : {}),
        description,
        ...(summary ? { summary } : {}),
        ...(sections ? { sections } : {}),
        objectives,
        prerequisites,
        topics,
        ...(uncoveredObjectives.length > 0 ? { uncoveredObjectives } : {}),
      });
    });

    if (chapters.length === 0) return null;

    if (summary.length === 0) {
      const totalTopics = chapters.reduce((acc, c) => acc + c.topics.length, 0);
      summary.push(
        `Authored pedagogical contents for Unit "${unitTitle}" across ${chapters.length} Chapter(s) and ${totalTopics} Topic(s) with descriptions, 4 Bloom-progressive objectives, and "I know..." prerequisites.`,
      );
    }

    return {
      unitId,
      unitTitle,
      isExistingUnit,
      summary,
      chapters,
    };
  } catch {
    return null;
  }
}

export function cleanMappedContentProse(raw: string): string {
  const text = String(raw ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u200B-\u200D\uFEFF\u00AD\uFFFD\f]/g, '')
    .trim();
  if (!text) return '';
  return text
    // Rejoin words split across lines by PDF/OCR hyphenation (e.g., "photosyn-\nthesis" -> "photosynthesis")
    .replace(/([A-Za-zÀ-ÖØ-öø-ÿŒœ]{2,})-\s*\n\s*([a-zà-öø-ÿœ]{2,})/g, '$1$2')
    // Strip echoed coordinate tags such as [id: fileId:123]
    .replace(/\[\s*id\s*:\s*[^\]\n]+\]/gi, '')
    // Normalize HTML line breaks and paragraphs from markdown/OCR converters before stripping tags
    .replace(/<\s*br\s*\/?\s*>/gi, '\n')
    .replace(/<\s*\/\s*(?:p|div|li|tr|h[1-6])\s*>/gi, '\n')
    .replace(/<\s*\/?\s*[a-zA-Z][^>\n]*>/g, '')
    // Decode common HTML entities produced by document parsers
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&laquo;/gi, '«')
    .replace(/&raquo;/gi, '»')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&hellip;/gi, '…')
    // Strip standalone administrative curriculum metadata lines (including pipe-separated Content Standard | Indicator lines)
    .replace(
      /^[ \t]*(?:#{1,6}[ \t]*)?(?:(?:(?:Content[ \t]+Standard|Learning[ \t]+Indicator|Performance[ \t]+Indicator|Indicator(?:[ \t]*\(s\))?)[ \t]*[:.\-–—]?[ \t]*[\[(]?[A-Z]{1,4}\d+(?:\.\d+){1,5}[\])]?[ \t]*(?:\|[ \t]*|[ \t]*))+|(?:Strand|Sub-?strand)[ \t]*\d+[ \t]*[:.\-–—][ \t]*(?:Oral[ \t]+Language|Reading|Writing|Grammar|Literature|Listening|Speaking)?[ \t]*|(?:Core[ \t]+Competenc(?:y|ies)|Subject[- ]Specific[ \t]+Practices?|Values[ \t]+and[ \t]+Attitudes|Curriculum[ \t]+Reference|Syllabus[ \t]+Reference)[ \t]*[:.\-–—][^\n]*)$/gim,
      '',
    )
    // Strip compound "Strand X: <Label> — Sub-strand Y:" prefixes on heading lines
    .replace(
      /\bStrand[ \t]*\d+[ \t]*[:.\-–—][ \t]*[^:\n—–-]+?[ \t]*[—–|-][ \t]*Sub-?strand[ \t]*\d+[ \t]*[:.\-–—][ \t]*/gi,
      '',
    )
    // Strip inline administrative curriculum prefixes (e.g., "Sub-strand 1: Saluer" -> "Saluer", "Indicator B4.1.1.1.1: Saluer" -> "Saluer")
    .replace(
      /\b(?:(?:Strand|Sub-?strand)[ \t]*\d+[ \t]*[:.\-–—][ \t]*(?:Sub-?strand[ \t]*\d+[ \t]*[:.\-–—][ \t]*)?|(?:Content[ \t]+Standard|Learning[ \t]+Indicator|Performance[ \t]+Indicator|Indicator(?:[ \t]*\(s\))?|Syllabus[ \t]+Ref(?:erence)?|Curriculum[ \t]+Code)[ \t]*[:.\-–—]?[ \t]*(?:[\[(]?[A-Z]{1,4}\d+(?:\.\d+){1,5}[\])]?[ \t]*[:.\-–—]?[ \t]*)?)/gi,
      '',
    )
    // Strip curriculum/syllabus standard & indicator codes such as B4.1.1.1, B4.1.1.1.1, [B4.1.1.1], (JHS1.2.1.1)
    .replace(/[\[(]?\b(?:B|BS|KG|JHS|SHS)\d+(?:\.\d+){2,5}\b[\])]?[ \t]*[:.\-–—]?[ \t]*/g, '')
    // Strip broken physical-page or missing-audio worksheet instructions
    .replace(
      /^[ \t]*(?:Look[ \t]+at[ \t]+the[ \t]+picture(?:s)?[ \t]+(?:on[ \t]+page[ \t]+\d+|below|above)|Listen[ \t]+to[ \t]+(?:the[ \t]+)?(?:tape|CD|audio[ \t]+track)[ \t]*\d*|See[ \t]+page[ \t]+\d+|Turn[ \t]+to[ \t]+page[ \t]+\d+)[ \t]*[.!]?[ \t]*$/gim,
      '',
    )
    // Strip classroom worksheet activity headers and comprehension exercise instructions
    .replace(
      /^[ \t]*(?:Activit[éee]s?(?:\s+d['’]application)?[ \t]*:?|Exercices?(?:\s+d['’]application)?[ \t]*:?|Voici\s+une\s+activit[éee]\s+pour\s+[^\n:]+:|Les\s+(?:élèves|apprenants)\s+doivent\s+lire\s+le\s+texte[^\n]*:)[ \t]*$/gim,
      '',
    )
    // Strip numbered comprehension questions (ending with ?) and their [placeholder] fill-in-the-blank answer lines
    .replace(
      /^[ \t]*\d+[.)][ \t]*(?:[-–—][ \t]*)?[^\n?\r]+\?[ \t]*(?:\n[ \t]*[-–—][ \t]*[^\n]*\[[^\]]+\][^\n]*)?$/gm,
      '',
    )
    // Strip standalone worksheet fill-in-the-blank response lines such as "– Il s'appelle [nom de la personne]"
    .replace(
      /^[ \t]*[-–—][ \t]*[^\n]*\[(?:nom|prénom|âge|profession|nationalité|lieu|réponse)[^\]]*\][^\n]*$/gim,
      '',
    )
    // Strip page-layout navigation words mistakenly defined as vocabulary (e.g. « ci-dessus » signifiant « above »)
    .replace(
      /,?\s*«\s*ci-dess(?:us|ous)\s*»\s*(?:signifiant|qui\s+signifie|veut\s+dire|pour)\s*«\s*(?:above|below)\s*»(?:\s+et(?=\s+«))?/gi,
      '',
    )
    // Correct nationality adjective terminology when mislabeled as possessive adjective
    .replace(
      /l['’]adjectif\s+possessif\s+correspondant(\s*,\s*ici\s+«\s*[a-zà-öø-ÿœ]+\s*»)/gi,
      "l'adjectif de nationalité correspondant$1",
    )
    // Remove markdown image embeds and unwrap markdown inline links
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // Remove markdown table alignment rows (e.g., | :--- | :---: |) and convert pipe cells into clean text
    .replace(/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/gm, '')
    .replace(/^\s*\|\s*(.*?)\s*\|\s*$/gm, '$1')
    .replace(/\s*\|\s*/g, ' — ')
    // Remove standalone horizontal rules and PDF page-number artifacts
    .replace(/^\s*(?:[-*_~]\s*){3,}$/gm, '')
    .replace(/^\s*(?:page|p\.)\s+\d+(?:\s+of\s+\d+)?\s*$/gim, '')
    // Remove worksheet fill-in-the-blank underscore runs and TOC dot leaders
    .replace(/_{3,}/g, '')
    .replace(/\.{4,}/g, ' ')
    // Strip markdown heading hashes, blockquote markers, list markers, emphasis, and backticks
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^[ \t]*-[ \t]+(?=[«"“])/gm, '')
    .replace(/^\s*(?:[*+◦▪▫▸►➢➤]|•\s*(?=[*#`]))\s*/gm, '')
    .replace(/\*{1,3}([^*\n]+)\*{1,3}/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/[*#]/g, '')
    // Rejoin split dialogue continuation questions/remarks (e.g. "Rose : Ça va bien, merci.\n\nEt toi ?\nPaul : Ça va.")
    .replace(
      /((?:^|\n)[ \t]*[A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿŒœ'.\-]*(?:\s+[A-Za-zÀ-ÖØ-öø-ÿŒœ0-9'.\-]+){0,2}\s*:\s*[^\n]+)\n{1,2}[ \t]*((?:Et\s+(?:toi|vous)\s*\?|À\s+(?:bientôt|demain|plus\s+tard)[.!]*|Merci(?:\s+beaucoup)?[.!]*))[ \t]*(?=\n[ \t]*[A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿŒœ'.\-]*(?:\s+[A-Za-zÀ-ÖØ-öø-ÿŒœ0-9'.\-]+){0,2}\s*:)/gi,
      '$1 $2',
    )
    // Restore missing speaker labels on 2-person unlabeled greeting dialogues ("Bonjour, Madame.\nBonjour, Luc.\n...")
    .replace(
      /(Dialogue[^\n:]*:\n)([ \t]*(?:Bonjour|Bonsoir|Salut)\s*,\s*([A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿŒœ'.\-]+)[.!]\n[ \t]*(?:Bonjour|Bonsoir|Salut)\s*,\s*([A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿŒœ'.\-]+)[.!]\n[\s\S]*?)(?=\n\n|$)/g,
      (_match, headerLine: string, blockBody: string, addressee1: string, addressee2: string) => {
        const rawLines = blockBody.split('\n').map(l => l.trim()).filter(Boolean);
        if (rawLines.some(l => /^[A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿŒœ'.\-]*\s*:/.test(l))) {
          return `${headerLine}${blockBody}`;
        }
        const speakerA = addressee2;
        const speakerB = addressee1;
        let nextSpeaker = speakerA;
        const labeled = rawLines.map((line, idx) => {
          if (idx === 0) {
            nextSpeaker = speakerB;
            return `${speakerA} : ${line}`;
          }
          if (idx === 1) {
            // If line 2 is just "Bonjour, <speakerA>." and line 3 is a question ("Comment vas-tu ?"), speakerB continues on line 3
            nextSpeaker = speakerB;
            return `${speakerB} : ${line}`;
          }
          const current = nextSpeaker;
          nextSpeaker = current === speakerA ? speakerB : speakerA;
          return `${current} : ${line}`;
        });
        return `${headerLine}${labeled.join('\n')}`;
      },
    )
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function cleanCurriculumHeaderTitle(rawTitle: string): string {
  return cleanMappedContentProse(rawTitle)
    .replace(/^\s*[:.\-–—]+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const NON_SPEAKER_LABEL_RE =
  /^(?:note|notes|example|examples|exemple|exemples|definition|définition|rule|règle|summary|résumé|formula|formule|equation|équation|phase|step|étape|objective|objectif|chapter|chapitre|topic|section|unit|unité|strand|sub-?strand|indicator|standard|source|header|segment|activity|activité|exercise|exercice|vocabulary|vocabulaire|grammar|grammaire)\b/i;

/**
 * Extracts conversational dialogue speaker turns (e.g., `Kofi : Bonjour, Ama !`, `Ama: Ça va bien, merci.`)
 * from a textbook passage so Phase 4 guardrails can verify that dialogue structure is preserved.
 */
export function extractDialogueSpeakerTurns(text: string): string[] {
  const cleaned = cleanMappedContentProse(text);
  if (!cleaned) return [];
  const turns: string[] = [];
  const lines = cleaned.split('\n');
  const lineTurnRe =
    /^\s*(?:[-–—]\s*)?([A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿŒœ'.\-]*(?:\s+[A-Za-zÀ-ÖØ-öø-ÿŒœ0-9'.\-]+){0,2})\s*:\s+(.+)$/;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = line.match(lineTurnRe);
    if (m) {
      const speaker = m[1].trim();
      const utterance = m[2].trim();
      if (
        speaker.length >= 2 &&
        speaker.length <= 25 &&
        utterance.length >= 2 &&
        !NON_SPEAKER_LABEL_RE.test(speaker)
      ) {
        turns.push(`${speaker} : ${utterance}`);
      }
    }
  }
  return turns;
}

const CONTENT_GUARDRAIL_STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'are', 'was', 'were', 'have', 'has', 'had',
  'will', 'would', 'can', 'could', 'should', 'into', 'onto', 'upon', 'about', 'above', 'below',
  'between', 'among', 'through', 'during', 'before', 'after', 'under', 'over', 'again', 'further',
  'then', 'once', 'here', 'there', 'when', 'where', 'why', 'how', 'all', 'any', 'both', 'each',
  'few', 'more', 'most', 'other', 'some', 'such', 'only', 'own', 'same', 'than', 'too', 'very',
  'used', 'using', 'use', 'also', 'well', 'les', 'des', 'une', 'dans', 'pour', 'que', 'qui',
  'sur', 'avec', 'par', 'plus', 'sont', 'est', 'aux', 'comme', 'tout', 'tous', 'mais', 'ou',
]);

function extractSignificantSourceTerms(text: string): string[] {
  const cleaned = cleanMappedContentProse(text).toLowerCase();
  const matches = cleaned.match(/[a-zà-öø-ÿœ]{4,}/gi) ?? [];
  const unique = new Set<string>();
  for (const rawWord of matches) {
    const w = rawWord.toLowerCase();
    if (CONTENT_GUARDRAIL_STOPWORDS.has(w)) continue;
    unique.add(w);
  }
  return Array.from(unique);
}

/**
 * High-enforcement Phase 4 content refinement guardrail verifier & deterministic repairer.
 * Enforces 5 strict invariants on `headers[].content`:
 * 1. Strips all stray parsing artifacts, markdown symbols, worksheet blanks, and curriculum/indicator codes.
 * 2. Rejects vague third-person meta-summaries ("This section covers...").
 * 3. Rejects over-compressed outputs (< 45% of substantial source passages).
 * 4. Preserves conversational dialogue speaker turns (`Speaker : Utterance`) when the source excerpt contains a dialogue.
 * 5. Preserves target-language & core disciplinary vocabulary from the source excerpt.
 * 6. Rejects incomplete or truncated trailing prose.
 */
export function enforcePhase4ContentRefinementGuardrails(
  candidateContent: string,
  sourceSection?: MatchedMarkedDocumentHeaderSection | null,
): {
  content: string;
  repaired: boolean;
  violations: string[];
} {
  const violations: string[] = [];
  const rawCandidate = String(candidateContent ?? '');
  if (
    /\[\s*id\s*:|[*#`]|<\s*br\b|\b(?:B|BS|KG|JHS|SHS)\d+(?:\.\d+){2,5}\b|\b(?:Strand|Sub-?strand)\s*\d+\s*:/i.test(
      rawCandidate,
    )
  ) {
    violations.push('stray_artifacts_or_curriculum_codes_stripped');
  }

  let cleanedCandidate = cleanMappedContentProse(rawCandidate);
  const sourceContent = sourceSection ? cleanMappedContentProse(sourceSection.cleanedContent || sourceSection.rawContent) : '';
  const hasIncompleteTrailingSentence = hasIncompletePhase4TrailingSentence(cleanedCandidate);
  if (hasIncompleteTrailingSentence) {
    violations.push('incomplete_trailing_sentence');
  }

  if (!sourceContent) {
    return {
      content: cleanedCandidate,
      repaired: violations.length > 0,
      violations,
    };
  }

  const isMetaSummary = META_SUMMARY_COLLAPSE_RE.test(cleanedCandidate);
  if (isMetaSummary) {
    violations.push('meta_summary_collapse');
  }

  const isOverlyCompressed =
    !cleanedCandidate ||
    (sourceContent.length >= 80 &&
      (sourceContent.length <= 700
        ? cleanedCandidate.length < Math.floor(sourceContent.length * 0.35)
        : cleanedCandidate.length < 200));
  if (isOverlyCompressed) {
    violations.push('overly_compressed');
  }

  // Check target-language & core vocabulary retention:
  // Allow the AI to rewrite English textbook notes into target-language instructional prose (e.g. French throughout),
  // and allow topic-focused refinement from larger multi-topic chapter sections without requiring unrelated sibling-topic words.
  const sourceTerms = extractSignificantSourceTerms(sourceContent);
  const candidateTermsSet = new Set(extractSignificantSourceTerms(cleanedCandidate));
  const retainedCount = sourceTerms.filter(t => candidateTermsSet.has(t)).length;
  const retentionRatio = sourceTerms.length > 0 ? retainedCount / sourceTerms.length : 1;
  const sourceAccentedTerms = sourceTerms.filter(t => /[à-öø-ÿœ]/i.test(t));
  const candidateHasAccentedOrGuillemets =
    /[à-öø-ÿœ«»]/i.test(cleanedCandidate) ||
    /\b(?:bonjour|bonsoir|salut|comment|merci|revoir|demain|bientôt)\b/i.test(cleanedCandidate);
  const droppedForeignLanguage =
    sourceAccentedTerms.length >= 2 &&
    !candidateHasAccentedOrGuillemets &&
    retentionRatio < 0.35;
  const droppedCoreVocabulary =
    sourceTerms.length >= 4 &&
    (sourceTerms.length <= 25
      ? retentionRatio < 0.2 && retainedCount < 3
      : retainedCount < 4 && retentionRatio < 0.12);
  const droppedTargetLanguageTerms =
    droppedForeignLanguage ||
    (droppedCoreVocabulary && !(sourceAccentedTerms.length > 0 && candidateHasAccentedOrGuillemets));
  if (droppedTargetLanguageTerms) {
    violations.push('target_language_terms_dropped');
  }

  if (
    isMetaSummary ||
    isOverlyCompressed ||
    droppedTargetLanguageTerms ||
    hasIncompleteTrailingSentence
  ) {
    return {
      content: sourceContent,
      repaired: true,
      violations,
    };
  }

  // Check conversational dialogue structure preservation
  const sourceDialogues = extractDialogueSpeakerTurns(sourceContent);
  const candidateDialogues = extractDialogueSpeakerTurns(cleanedCandidate);
  const candidateLines = cleanedCandidate.split('\n').map(l => l.trim()).filter(Boolean);
  const startsWithSpeakerTurn =
    candidateLines.length > 0 && extractDialogueSpeakerTurns(candidateLines[0]).length > 0;
  if (startsWithSpeakerTurn) {
    const nonDialogueSourceLines = sourceContent
      .split('\n')
      .map(l => l.trim())
      .filter(
        l =>
          Boolean(l) &&
          extractDialogueSpeakerTurns(l).length === 0 &&
          !/^dialogue\b/i.test(l),
      );
    if (nonDialogueSourceLines.length > 0) {
      violations.push('exposition_paragraph_missing');
      const introParagraph = nonDialogueSourceLines.join(' ').replace(/\s{2,}/g, ' ').trim();
      const hasFrenchCues = /[à-öø-ÿœ«»]|\b(?:bonjour|salut|au\s+revoir)\b/i.test(cleanedCandidate);
      const dialogueHeader = hasFrenchCues ? 'Voici un dialogue illustratif :' : 'Illustrative dialogue:';
      cleanedCandidate = `${introParagraph}\n\n${dialogueHeader}\n\n${cleanedCandidate}`.trim();
    }
  }
  if (sourceDialogues.length >= 2 && candidateDialogues.length < 2) {
    violations.push('dialogue_structure_dropped');
    const dialogueBlock = sourceDialogues.join('\n');
    const hasDialogueIntro = /voici\s+un\s+dialogue|dialogue\s*:/i.test(cleanedCandidate);
    const formattedDialogueSection = hasDialogueIntro
      ? dialogueBlock
      : /[à-öø-ÿœ«»]|\b(?:bonjour|salut|au\s+revoir)\b/i.test(cleanedCandidate)
        ? `Voici un dialogue illustratif :\n\n${dialogueBlock}`
        : dialogueBlock;
    cleanedCandidate = `${cleanedCandidate}\n\n${formattedDialogueSection}`.trim();
    return {
      content: cleanedCandidate,
      repaired: true,
      violations,
    };
  }

  return {
    content: cleanedCandidate,
    repaired: violations.length > 0,
    violations,
  };
}

export interface MarkedDocumentHeadingEntry {
  level: number;
  text: string;
  position: number;
}

export interface MarkedDocumentSourceInput {
  id: string;
  title?: string | null;
  heading_index?: ReadonlyArray<MarkedDocumentHeadingEntry> | null;
  markdown: string;
  content?: unknown;
}

export interface MatchedMarkedDocumentHeaderSection {
  id: string;
  fileId: string;
  fileTitle: string;
  position: number;
  level: number;
  title: string;
  rawContent: string;
  cleanedContent: string;
  matchKind: 'coordinate' | 'title';
}

function sliceMarkedMarkdownSection(
  markdown: string,
  level: number,
  position: number,
): string {
  const lines = String(markdown ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n');
  if (position < 0 || position >= lines.length) return '';
  const collected: string[] = [];
  for (let i = position + 1; i < lines.length; i++) {
    const hMatch = lines[i].match(/^(#{1,6})\s+(.+)$/);
    if (hMatch && hMatch[1].length <= level) break;
    collected.push(lines[i]);
  }
  return collected.join('\n').trim();
}

function resolveStoredBibliographyHeaderOverride(
  rawContentColumn: unknown,
  coordId: string,
  topicId?: string,
  topicTitle?: string,
): string | null {
  if (!Array.isArray(rawContentColumn)) return null;
  const normTopicTitle = normalizeOutlineTitle(topicTitle);
  for (const entry of rawContentColumn) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const entryTopicId = typeof rec.topic_id === 'string' ? rec.topic_id.trim() : '';
    const entryTopicTitle = normalizeOutlineTitle(
      typeof rec.topic === 'string' ? rec.topic : typeof rec.title === 'string' ? rec.title : '',
    );
    const topicMatches =
      !topicId && !normTopicTitle
        ? true
        : (topicId && entryTopicId && entryTopicId.toLowerCase() === topicId.toLowerCase()) ||
          (normTopicTitle && entryTopicTitle && entryTopicTitle === normTopicTitle);
    const headers = Array.isArray(rec.headers) ? rec.headers : [];
    for (const h of headers) {
      if (!h || typeof h !== 'object') continue;
      const hRec = h as Record<string, unknown>;
      if (String(hRec.id ?? '').trim() === coordId && typeof hRec.content === 'string' && hRec.content.trim()) {
        if (topicMatches) return hRec.content.trim();
      }
    }
  }
  // Second pass: match by coordinate ID across any stored topic bucket if not found under current topicId
  for (const entry of rawContentColumn) {
    if (!entry || typeof entry !== 'object') continue;
    const headers = Array.isArray((entry as Record<string, unknown>).headers)
      ? ((entry as Record<string, unknown>).headers as unknown[])
      : [];
    for (const h of headers) {
      if (!h || typeof h !== 'object') continue;
      const hRec = h as Record<string, unknown>;
      if (String(hRec.id ?? '').trim() === coordId && typeof hRec.content === 'string' && hRec.content.trim()) {
        return hRec.content.trim();
      }
    }
  }
  return null;
}

function normalizeHeaderMatchTitle(raw: string | null | undefined): string {
  return normalizeOutlineTitle(
    String(raw ?? '')
      .replace(/\[\s*id\s*:\s*[^\]]+\]/gi, '')
      .replace(
        /^(?:(?:strand|sub-?strand|unit|chapter|topic|section|part|module|lesson)\s*\d+(?:\.\d+)*\s*[:.\-–—]?\s*|\d+(?:\.\d+)*\s*[:.\-–—)]?\s*)/i,
        '',
      ),
  );
}

const GENERIC_TOPIC_FILLER_TOKENS = new Set([
  'all',
  'things',
  'thing',
  'other',
  'others',
  'ways',
  'way',
  'types',
  'type',
  'kinds',
  'kind',
  'about',
  'understanding',
  'meaning',
  'importance',
  'introduction',
  'overview',
  'basic',
  'basics',
  'concept',
  'concepts',
]);

function extractCoreTopicMatchTokens(title: string | null | undefined): string[] {
  const base = tokenizeDomainWords(normalizeHeaderMatchTitle(title)).filter(t => t.length >= 3);
  const filtered = base.filter(t => !GENERIC_TOPIC_FILLER_TOKENS.has(t));
  return filtered.length > 0 ? filtered : base;
}

function resolveEffectiveDocHeadings(doc: MarkedDocumentSourceInput): MarkedDocumentHeadingEntry[] {
  if (Array.isArray(doc.heading_index) && doc.heading_index.length > 0) {
    return [...doc.heading_index];
  }
  if (!doc.markdown) return [];
  const lines = doc.markdown.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const derived: MarkedDocumentHeadingEntry[] = [];
  lines.forEach((line, idx) => {
    const m = line.match(/^(#{1,6})\s+(.+)$/);
    if (m) {
      derived.push({
        level: m[1].length,
        text: m[2].replace(/\[\s*id\s*:[^\]]+\]/gi, '').trim(),
        position: idx,
      });
    }
  });
  return derived;
}

function boundOversizedSectionToTopicWindow(
  cleanedContent: string,
  topicTokens: ReadonlyArray<string>,
  maxChars = 9000,
): string {
  if (cleanedContent.length <= maxChars) return cleanedContent;
  const paragraphs = cleanedContent.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  if (paragraphs.length <= 1) {
    const slice = cleanedContent.slice(0, maxChars);
    const lastPeriod = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('.\n'));
    return lastPeriod > maxChars * 0.6 ? slice.slice(0, lastPeriod + 1).trim() : slice.trim();
  }
  if (topicTokens.length === 0) {
    const acc: string[] = [];
    let len = 0;
    for (const p of paragraphs) {
      if (len + p.length + 2 > maxChars && acc.length > 0) break;
      acc.push(p);
      len += p.length + 2;
    }
    return acc.join('\n\n');
  }
  let bestIdx = 0;
  let bestScore = -1;
  paragraphs.forEach((p, idx) => {
    const lower = p.toLowerCase();
    const score = topicTokens.reduce((sum, tok) => sum + (lower.includes(tok) ? 1 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });
  const selected: string[] = [paragraphs[bestIdx]];
  let total = paragraphs[bestIdx].length;
  let left = bestIdx - 1;
  let right = bestIdx + 1;
  while (left >= 0 || right < paragraphs.length) {
    if (right < paragraphs.length && total + paragraphs[right].length + 2 <= maxChars) {
      selected.push(paragraphs[right]);
      total += paragraphs[right].length + 2;
      right++;
    } else if (left >= 0 && total + paragraphs[left].length + 2 <= maxChars) {
      selected.unshift(paragraphs[left]);
      total += paragraphs[left].length + 2;
      left--;
    } else {
      break;
    }
  }
  return selected.join('\n\n');
}

export function extractMatchedMarkedDocumentSectionsForTopic(
  target: {
    topicId?: string;
    topicTitle: string;
    chapterTitle?: string;
    coordinates?: ReadonlyArray<string>;
    scopeNote?: string;
  },
  markedDocs: ReadonlyArray<MarkedDocumentSourceInput>,
): MatchedMarkedDocumentHeaderSection[] {
  if (!Array.isArray(markedDocs) || markedDocs.length === 0) return [];
  const results: MatchedMarkedDocumentHeaderSection[] = [];
  const seenIds = new Set<string>();
  const normTopicTitle = normalizeHeaderMatchTitle(target.topicTitle);
  const topicTokens = extractCoreTopicMatchTokens(target.topicTitle);

  const requestedCoords = (target.coordinates ?? [])
    .map(c => String(c ?? '').replace(/^\[\s*id\s*:\s*|\s*\]$/gi, '').trim())
    .filter(Boolean);

  const addHeadingMatch = (
    doc: MarkedDocumentSourceInput,
    heading: MarkedDocumentHeadingEntry,
    matchKind: 'coordinate' | 'title',
  ) => {
    const coordId = `${doc.id}:${heading.position}`;
    if (seenIds.has(coordId)) return;
    const overrideProse = resolveStoredBibliographyHeaderOverride(
      doc.content,
      coordId,
      target.topicId,
      target.topicTitle,
    );
    const slicedRaw = overrideProse ?? sliceMarkedMarkdownSection(doc.markdown, heading.level, heading.position);
    const rawCleaned = cleanMappedContentProse(slicedRaw);
    const cleanedContent = boundOversizedSectionToTopicWindow(rawCleaned, topicTokens);
    if (!cleanedContent) return;
    seenIds.add(coordId);
    results.push({
      id: coordId,
      fileId: doc.id,
      fileTitle: String(doc.title ?? 'Marked Textbook').trim() || 'Marked Textbook',
      position: heading.position,
      level: heading.level,
      title: cleanCurriculumHeaderTitle(heading.text) || heading.text.trim(),
      rawContent: slicedRaw,
      cleanedContent,
      matchKind,
    });
  };

  // Pass 1: Exact coordinate ID match (`fileId:position`)
  for (const coord of requestedCoords) {
    const lastColon = coord.lastIndexOf(':');
    const fileId = lastColon > 0 ? coord.slice(0, lastColon).trim() : '';
    const pos = lastColon > 0 ? Number(coord.slice(lastColon + 1).trim()) : /^\d+$/.test(coord) ? Number(coord) : NaN;
    if (!Number.isFinite(pos)) continue;
    const matchedDoc =
      (fileId ? markedDocs.find(d => d.id === fileId) : undefined) ??
      (markedDocs.length === 1 ? markedDocs[0] : undefined);
    if (!matchedDoc) continue;
    const headings = resolveEffectiveDocHeadings(matchedDoc);
    const exactHeading = headings.find((h: MarkedDocumentHeadingEntry) => Number(h.position) === pos);
    if (exactHeading) {
      addHeadingMatch(matchedDoc, exactHeading, 'coordinate');
    } else if (matchedDoc.markdown) {
      const lines = matchedDoc.markdown.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
      const line = lines[pos] ?? '';
      const hMatch = line.match(/^(#{1,6})\s+(.+)$/);
      if (hMatch) {
        addHeadingMatch(
          matchedDoc,
          { level: hMatch[1].length, text: hMatch[2].trim(), position: pos },
          'coordinate',
        );
      }
    }
  }

  // Pass 2: Header Title <-> Topic Title match when coordinate match is absent or additional sub-headers match Topic title
  if (normTopicTitle) {
    const scoredCandidates: Array<{
      doc: MarkedDocumentSourceInput;
      heading: MarkedDocumentHeadingEntry;
      score: number;
    }> = [];

    for (const doc of markedDocs) {
      const headings = resolveEffectiveDocHeadings(doc);
      for (const h of headings) {
        const coordId = `${doc.id}:${h.position}`;
        if (seenIds.has(coordId)) continue;
        const normHeading = normalizeHeaderMatchTitle(h.text);
        if (!normHeading) continue;
        if (normHeading === normTopicTitle) {
          scoredCandidates.push({ doc, heading: h, score: 1.0 });
          continue;
        }
        if (
          normHeading.length >= 5 &&
          normTopicTitle.length >= 5 &&
          (normHeading.includes(normTopicTitle) || normTopicTitle.includes(normHeading))
        ) {
          scoredCandidates.push({ doc, heading: h, score: 0.88 });
          continue;
        }
        const headingCoreTokens = extractCoreTopicMatchTokens(h.text);
        if (topicTokens.length >= 1 && headingCoreTokens.length >= 1) {
          const headingTokens = new Set(headingCoreTokens);
          if (headingTokens.size === 0) continue;
          const overlap = topicTokens.filter(t => headingTokens.has(t)).length;
          const topicRatio = overlap / topicTokens.length;
          const headingRatio = overlap / headingTokens.size;
          if (
            (overlap >= 2 && (topicRatio >= 0.5 || headingRatio >= 0.75)) ||
            (overlap === 1 && topicTokens.length === 1 && headingTokens.size === 1 && topicTokens[0].length >= 4)
          ) {
            scoredCandidates.push({
              doc,
              heading: h,
              score: Math.max(topicRatio, headingRatio * 0.92) * 0.85,
            });
          }
        }
      }
    }

    scoredCandidates
      .sort((a, b) => b.score - a.score || a.heading.position - b.heading.position)
      .slice(0, results.length > 0 ? 1 : 3)
      .forEach(cand => {
        if (results.length === 0 || cand.score >= 0.88) {
          addHeadingMatch(cand.doc, cand.heading, 'title');
        }
      });
  }

  // Pass 3: Chapter Title or Section-Body lexical match when Phase 3 omitted coordinates and textbook uses broad chapter headings
  if (results.length === 0) {
    const chapterTokens = extractCoreTopicMatchTokens(target.chapterTitle);
    const scopeTokens = extractCoreTopicMatchTokens(target.scopeNote).slice(0, 6);
    const searchTokens = Array.from(new Set([...topicTokens, ...chapterTokens, ...scopeTokens]));
    let bestBodyCand: { doc: MarkedDocumentSourceInput; heading: MarkedDocumentHeadingEntry; score: number } | null =
      null;

    for (const doc of markedDocs) {
      const headings = resolveEffectiveDocHeadings(doc);
      if (headings.length === 0 && doc.markdown?.trim()) {
        const cleanedDoc = cleanMappedContentProse(doc.markdown);
        const lowerDoc = cleanedDoc.toLowerCase();
        const bodyHits = searchTokens.filter(tok => lowerDoc.includes(tok)).length;
        if (cleanedDoc && (bodyHits >= 2 || (searchTokens.length === 1 && bodyHits === 1))) {
          const windowed = boundOversizedSectionToTopicWindow(cleanedDoc, topicTokens);
          results.push({
            id: `${doc.id}:0`,
            fileId: doc.id,
            fileTitle: String(doc.title ?? 'Marked Textbook').trim() || 'Marked Textbook',
            position: 0,
            level: 1,
            title: cleanCurriculumHeaderTitle(target.chapterTitle || target.topicTitle) || target.topicTitle,
            rawContent: windowed,
            cleanedContent: windowed,
            matchKind: 'title',
          });
          break;
        }
        continue;
      }
      for (const h of headings) {
        const normHeading = normalizeHeaderMatchTitle(h.text);
        const normChapter = normalizeHeaderMatchTitle(target.chapterTitle);
        let score = 0;
        if (normChapter && normHeading && (normHeading === normChapter || normHeading.includes(normChapter) || normChapter.includes(normHeading))) {
          score += 3;
        }
        if (chapterTokens.length > 0) {
          const hTokens = new Set(extractCoreTopicMatchTokens(h.text));
          const chOverlap = chapterTokens.filter(t => hTokens.has(t)).length;
          if (chOverlap >= 2 || (chapterTokens.length === 1 && chOverlap === 1)) {
            score += chOverlap * 1.5;
          }
        }
        if (topicTokens.length > 0 && doc.markdown) {
          const sliced = cleanMappedContentProse(sliceMarkedMarkdownSection(doc.markdown, h.level, h.position)).toLowerCase();
          if (sliced) {
            const topicHits = topicTokens.filter(t => sliced.includes(t)).length;
            if (topicHits >= 2 || (topicTokens.length === 1 && topicHits === 1)) {
              score += topicHits * 1.25;
            }
          }
        }
        if (score >= 2.5 && (!bestBodyCand || score > bestBodyCand.score)) {
          bestBodyCand = { doc, heading: h, score };
        }
      }
    }
    if (results.length === 0 && bestBodyCand) {
      addHeadingMatch(bestBodyCand.doc, bestBodyCand.heading, 'title');
    }
  }

  return results;
}

export function formatMatchedMarkedDocumentSectionsPrompt(
  sections: ReadonlyArray<MatchedMarkedDocumentHeaderSection>,
): string {
  if (!Array.isArray(sections) || sections.length === 0) {
    return [
      'SYNTHESIZED / UNMATCHED TOPIC CONTENT CREATION MANDATE (NO DIRECT MARKED-HEADER MATCH FOUND):',
      '  • DO NOT summarize the topic or copy `curriculumScopePointer` as a third-person overview ("This section covers...").',
      '  • Directly author and create the full instructional lesson content in the curriculum’s language throughout:',
      '    1. Write a cohesive exposition paragraph explaining each key concept, rule, statement, or expression, when/how it is used, and what it means.',
      '    2. Include a complete illustrative dialogue (Speaker A : ... / Speaker B : ...) or worked example demonstrating the concepts in context.',
      '    3. Close with a sentence anchoring the real-life or disciplinary contexts where the content applies.',
    ].join('\n');
  }
  const blocks = sections.map((sec, idx) => {
    const dialogueTurns = extractDialogueSpeakerTurns(sec.cleanedContent);
    const dialogueGuardrailNote =
      dialogueTurns.length >= 2
        ? `  • DIALOGUE GUARDRAIL (${dialogueTurns.length} speaker turns detected): Introduce the dialogue (e.g., "Voici un dialogue illustratif :") and preserve all speaker turns ("Speaker : Utterance") and target-language utterances on separate lines; NEVER flatten or replace the dialogue with a third-person summary.`
        : '  • DIALOGUE & EXAMPLE GUARDRAIL: Preserve all concrete target-language expressions, examples, formulas, and speaker exchanges in full.';
    return [
      `SOURCE HEADER ${idx + 1}: "${sec.title}" [id: ${sec.id}] (from Marked Document "${sec.fileTitle}", H${sec.level}, matched by ${sec.matchKind})`,
      `STRICT HIGH-ENFORCEMENT REFINEMENT MANDATE FOR THIS SOURCE EXCERPT:`,
      `  • STRIP NOISE & CURRICULUM CODES: Remove any stray parsing artifacts, OCR hyphenation, markdown symbols (*, #, |, backticks), worksheet blanks (____), and curriculum/indicator codes (e.g., B4.1.1.1.1, Strand, Sub-strand, Content Standard, Indicator).`,
      `  • CREATE & REFINE THE INSTRUCTIONAL CONTENT WHILE MAINTAINING ITS LANGUAGE THROUGHOUT (NEVER SUMMARIZE ABOUT IT): Do NOT write a summary about what the section covers ("This section covers..."). Instead, directly author and refine the instructional content while maintaining its language throughout (whether English, French, Spanish, or any other language). Explain each concept, statement, or expression by its situation, function, or principle (and what it means), present any illustrative dialogue or worked example in full, and close by anchoring the real-life or disciplinary contexts.`,
      dialogueGuardrailNote,
      `EXACT MARKED-DOCUMENT PASSAGE UNDER THIS HEADER:`,
      `"""\n${sec.cleanedContent}\n"""`,
    ].join('\n');
  });
  return [
    `VERBATIM MATCHED MARKED-DOCUMENT SOURCE PASSAGES FOR THIS TOPIC (${sections.length} matched header(s) — USE THIS EXACT SPECIFIC SOURCE CONTENT FOR headers[].content IN ITS ORIGINAL SOURCE LANGUAGE):`,
    ...blocks,
  ].join('\n\n');
}

export function anchorPhase4TopicHeadersToMarkedSource(
  topic: EngineOutlinePhase4Topic,
  matchedSections: ReadonlyArray<MatchedMarkedDocumentHeaderSection>,
  options?: { rejectUnrefined?: boolean },
): EngineOutlinePhase4Topic {
  if (!Array.isArray(matchedSections) || matchedSections.length === 0) return topic;
  const existingHeaders = Array.isArray(topic.headers) ? topic.headers : [];
  if (existingHeaders.length === 0) return topic;

  const updatedHeaders: EngineOutlinePhase4Header[] = existingHeaders.map(hdr => {
    const hdrCoords = (hdr.coordinates ?? []).map(c => c.trim());
    const matchedByCoord = matchedSections.find(sec => hdrCoords.includes(sec.id));
    const hasExplicitForeignCoord =
      !matchedByCoord &&
      hdrCoords.some(c => /^[^:\s]+:\d+$/.test(c) && !matchedSections.some(sec => sec.id === c));
    const normHdrTitle = normalizeHeaderMatchTitle(hdr.title);
    const hdrCoreTokens = extractCoreTopicMatchTokens(hdr.title);
    const matchedByTitle =
      matchedByCoord ??
      (!hasExplicitForeignCoord
        ? matchedSections.find(sec => normalizeHeaderMatchTitle(sec.title) === normHdrTitle) ??
          matchedSections.find(sec => {
            const secTokens = new Set(extractCoreTopicMatchTokens(sec.title));
            const overlap = hdrCoreTokens.filter(t => secTokens.has(t)).length;
            return overlap >= 2 || (hdrCoreTokens.length === 1 && secTokens.size === 1 && overlap === 1);
          }) ??
          (existingHeaders.length === 1 && matchedSections.length >= 1 ? matchedSections[0] : undefined)
        : undefined);

    if (!matchedByTitle || !(matchedByTitle.cleanedContent || matchedByTitle.rawContent).trim()) {
      const fallbackGuardrail = enforcePhase4ContentRefinementGuardrails(hdr.content ?? '', null);
      return {
        ...hdr,
        title: cleanCurriculumHeaderTitle(hdr.title) || hdr.title,
        content: fallbackGuardrail.content,
        sourceMatchId: undefined,
      };
    }

    const guardrailReferenceSection: MatchedMarkedDocumentHeaderSection =
      existingHeaders.length === 1 && matchedSections.length > 1
        ? {
            ...matchedByTitle,
            cleanedContent: matchedSections
              .map(sec => sec.cleanedContent || sec.rawContent)
              .filter(Boolean)
              .join('\n\n'),
          }
        : matchedByTitle;
    const enforced = enforcePhase4ContentRefinementGuardrails(
      hdr.content ?? '',
      guardrailReferenceSection,
    );
    const blockingViolations = enforced.violations.filter(violation =>
      [
        'meta_summary_collapse',
        'overly_compressed',
        'target_language_terms_dropped',
        'incomplete_trailing_sentence',
      ].includes(violation),
    );
    if (options?.rejectUnrefined && blockingViolations.length > 0) {
      throw new Error(
        `Mapped content for Topic "${topic.title}" was not sufficiently refined (${blockingViolations.join(', ')}). Retry this topic with topic-specific, grammatically complete instructional prose instead of copying or summarizing the source passage.`,
      );
    }
    const nextCoordinates =
      hdrCoords.length > 0 && hdrCoords.includes(matchedByTitle.id)
        ? hdrCoords
        : [matchedByTitle.id, ...hdrCoords.filter(c => c !== matchedByTitle.id)];

    return {
      ...hdr,
      title: cleanCurriculumHeaderTitle(hdr.title) || matchedByTitle.title,
      sourceType: 'textbook',
      coordinates: nextCoordinates,
      content: enforced.content,
      sourceMatchId: matchedByTitle.id,
    };
  });

  return {
    ...topic,
    headers: updatedHeaders,
  };
}

export function cleanInstructionalCommentParagraph(
  rawComment: string,
  commentParts?: EngineOutlinePhase4CommentParts,
): string {
  const stripLabelsAndMarkdown = (value: string) =>
    value
      .replace(
        /(?:^|\n+|\s+\d+\.\s+)(?:\d+\.\s*)?(?:Concept|Physical\s+Analogy|Analogy|Concrete\s+Examples?|Examples?|Identification\s+Trick|Trick|Step-by-Step\s+Walkthrough|Walkthrough|Teacher(?:'s|’s)?\s+(?:Guide|Script|Note)|Speaking\s+(?:Script|Notes?)|Lesson\s+Delivery|Classroom\s+Instruction)\s*:\s*/gi,
        ' ',
      )
      .replace(/^\s*#{1,6}\s+/gm, '')
      .replace(/^\s*[-*•+]\s+/gm, '')
      .replace(/\*{1,3}([^*\n]+)\*{1,3}/g, '$1')
      .replace(/`([^`\n]+)`/g, '$1')
      .replace(/[*#]/g, '')
      .replace(/\s*\n+\s*/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();

  const cleanedDirect = stripLabelsAndMarkdown(String(rawComment ?? ''));
  if (cleanedDirect) return cleanedDirect;

  if (!commentParts) return '';
  const clauses = [
    commentParts.concept ? stripLabelsAndMarkdown(commentParts.concept) : '',
    commentParts.analogy ? stripLabelsAndMarkdown(commentParts.analogy) : '',
    commentParts.examples ? stripLabelsAndMarkdown(commentParts.examples) : '',
    commentParts.trick ? stripLabelsAndMarkdown(commentParts.trick) : '',
    commentParts.walkthrough ? stripLabelsAndMarkdown(commentParts.walkthrough) : '',
  ].filter(Boolean);
  return clauses.join(' ').replace(/\s{2,}/g, ' ').trim();
}

const NON_PHASE4_OUTLINE_TAG_RE =
  /<aura_phase(?:1_domains|2a_subdomains|2b?_structure|3_chapter_contents|5_segmentation)>/i;
const UNTAGGED_PHASE4_JSON_RE =
  /```(?:json)?\s*(\{\s*"(?:unitId|unitTitle|unit|chapters)"[\s\S]*?"headers"\s*:\s*\[[\s\S]*?\})\s*```/i;

export function parseOutlinePhase4Mapping(
  rawText: string,
  fallbackUnitTitle?: string,
  options?: { allowUntaggedJson?: boolean },
): EngineOutlinePhase4Report | null {
  const text = String(rawText ?? '');
  const taggedMatch = text.match(AURA_PHASE4_MAPPING_TAG_RE);
  const untaggedMatch =
    !taggedMatch && options?.allowUntaggedJson && !NON_PHASE4_OUTLINE_TAG_RE.test(text)
      ? text.match(UNTAGGED_PHASE4_JSON_RE)
      : null;
  const match = taggedMatch ?? untaggedMatch;
  if (!match || !match[1]) return null;
  const rawBlock = match[1]
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const cleaned = sanitizeLlmJsonString(rawBlock);
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    const rawChapters = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.chapters)
        ? (parsed.chapters as unknown[])
        : [];
    if (rawChapters.length === 0) return null;

    const unitTitle =
      String(parsed.unitTitle ?? parsed.unit ?? parsed.domainTitle ?? fallbackUnitTitle ?? 'Selected Unit').trim() ||
      'Selected Unit';
    const unitId =
      String(parsed.unitId ?? parsed.id ?? `unit-${unitTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`).trim();
    const isExistingUnit = Boolean(parsed.isExistingUnit);
    const summary = Array.isArray(parsed.summary)
      ? parsed.summary.map(s => String(s ?? '').trim()).filter(Boolean)
      : [];

    const chapters: EngineOutlinePhase4Chapter[] = [];
    rawChapters.forEach((raw, idx) => {
      if (!raw || typeof raw !== 'object') return;
      const ch = raw as Record<string, unknown>;
      const chapterTitle = String(ch.chapter ?? ch.title ?? ch.name ?? `Chapter ${idx + 1}`).trim();
      if (!chapterTitle) return;
      const id = String(ch.id ?? ch.chapterId ?? ch.existingChapterId ?? `chapter-${idx + 1}`).trim();
      const existingChapterId =
        typeof ch.existingChapterId === 'string' && ch.existingChapterId.trim()
          ? ch.existingChapterId.trim()
          : undefined;
      const chapterSummary = readCardSummary(ch.summary);
      const chapterSections = readCardSections(ch.sections);

      const rawTopics = Array.isArray(ch.topics) ? (ch.topics as unknown[]) : [];
      const topics: EngineOutlinePhase4Topic[] = [];
      rawTopics.forEach((rawTopic, tIdx) => {
        if (!rawTopic || typeof rawTopic !== 'object') return;
        const tp = rawTopic as Record<string, unknown>;
        const tTitle = String(tp.title ?? tp.topic ?? tp.name ?? `Topic ${idx + 1}.${tIdx + 1}`).trim();
        if (!tTitle) return;
        const tId = String(tp.id ?? tp.topicId ?? tp.existingTopicId ?? `topic-${idx + 1}-${tIdx + 1}`).trim();
        const existingTopicId =
          typeof tp.existingTopicId === 'string' && tp.existingTopicId.trim()
            ? tp.existingTopicId.trim()
            : undefined;
        const topicSummary = readCardSummary(tp.summary);
        const topicSections = readCardSections(tp.sections);
        const rawAlignedObjs = Array.isArray(tp.alignedObjectives) ? tp.alignedObjectives : [];
        const alignedObjectives = Array.from(
          new Set(
            rawAlignedObjs
              .map(val => {
                if (typeof val === 'number' && Number.isInteger(val)) return val;
                const m = String(val ?? '').match(/(\d+)/);
                return m ? Number(m[1]) : NaN;
              })
              .filter(n => Number.isInteger(n) && n >= 1 && n <= 8),
          ),
        ).sort((a, b) => a - b);

        const rawHeaders = Array.isArray(tp.headers)
          ? (tp.headers as unknown[])
          : Array.isArray(tp.data)
            ? (tp.data as unknown[])
            : [];
        const headers: EngineOutlinePhase4Header[] = [];
        rawHeaders.forEach((rawHdr, hIdx) => {
          if (!rawHdr || typeof rawHdr !== 'object') return;
          const h = rawHdr as Record<string, unknown>;
          const rawHTitle = String(h.title ?? h.header ?? h.name ?? `Header ${idx + 1}.${tIdx + 1}.${hIdx + 1}`).trim();
          const hTitle = cleanCurriculumHeaderTitle(rawHTitle) || rawHTitle;
          if (!hTitle) return;
          const hId = String(h.id ?? h.headerId ?? h.existingHeaderId ?? `header-${idx + 1}-${tIdx + 1}-${hIdx + 1}`).trim();
          const existingHeaderId =
            typeof h.existingHeaderId === 'string' && h.existingHeaderId.trim()
              ? h.existingHeaderId.trim()
              : undefined;
          const rawSource = String(h.sourceType ?? h.action ?? 'textbook').toLowerCase();
          const sourceType: EngineOutlinePhase4Header['sourceType'] =
            rawSource.includes('synth')
              ? 'synthesized'
              : rawSource.includes('upgr')
                ? 'upgrade'
                : 'textbook';
          const coordinates = Array.isArray(h.coordinates)
            ? h.coordinates.map(c => String(c ?? '').trim()).filter(Boolean)
            : typeof h.id === 'string' && h.id.includes(':')
              ? [h.id.trim()]
              : [];
          const content = enforcePhase4ContentRefinementGuardrails(
            String(h.content ?? h.text ?? h.sourceText ?? ''),
            null,
          ).content;

          const rawParts =
            h.commentParts && typeof h.commentParts === 'object'
              ? (h.commentParts as Record<string, unknown>)
              : null;
          const commentParts: EngineOutlinePhase4CommentParts | undefined = rawParts
            ? {
                ...(typeof rawParts.concept === 'string' && rawParts.concept.trim()
                  ? { concept: rawParts.concept.trim() }
                  : {}),
                ...(typeof rawParts.analogy === 'string' && rawParts.analogy.trim()
                  ? { analogy: rawParts.analogy.trim() }
                  : {}),
                ...(typeof rawParts.examples === 'string' && rawParts.examples.trim()
                  ? { examples: rawParts.examples.trim() }
                  : {}),
                ...(typeof rawParts.trick === 'string' && rawParts.trick.trim()
                  ? { trick: rawParts.trick.trim() }
                  : {}),
                ...(typeof rawParts.walkthrough === 'string' && rawParts.walkthrough.trim()
                  ? { walkthrough: rawParts.walkthrough.trim() }
                  : {}),
              }
            : undefined;

          const comment = cleanInstructionalCommentParagraph(String(h.comment ?? ''), commentParts);

          const hasAllFiveParts = Boolean(
            commentParts?.concept &&
              commentParts.analogy &&
              commentParts.examples &&
              commentParts.trick &&
              commentParts.walkthrough,
          );

          headers.push({
            id: hId,
            title: hTitle,
            ...(existingHeaderId ? { existingHeaderId } : {}),
            sourceType,
            ...(coordinates.length > 0 ? { coordinates } : {}),
            content,
            comment,
            ...(commentParts && Object.keys(commentParts).length > 0 ? { commentParts } : {}),
            hasAllFiveParts,
          });
        });

        const rawPlannedSegments = Array.isArray(tp.plannedSegments)
          ? (tp.plannedSegments as unknown[])
          : Array.isArray(tp.segments)
            ? (tp.segments as unknown[])
            : Array.isArray(tp.microObjectives)
              ? (tp.microObjectives as unknown[])
              : [];
        const parsedPlannedSegments: EngineOutlinePhase4PlannedSegment[] = [];
        rawPlannedSegments.slice(0, 3).forEach((rawPlan, pIdx) => {
          if (!rawPlan || typeof rawPlan !== 'object') return;
          const ps = rawPlan as Record<string, unknown>;
          const psTitle = cleanCurriculumHeaderTitle(
            String(
              ps.title ??
                ps.segment ??
                ps.microObjective ??
                ps.name ??
                `Segment ${idx + 1}.${tIdx + 1}.${pIdx + 1}`,
            ),
          );
          if (!psTitle) return;
          const refinedPsTitle = needsObjectiveSegmentTitleRefinement(psTitle)
            ? refineObjectiveStatementToSegmentTitle(psTitle, tTitle)
            : psTitle;
          const psId = String(
            ps.id ?? ps.segmentId ?? ps.existingSegmentId ?? `segment-${idx + 1}-${tIdx + 1}-${pIdx + 1}`,
          ).trim();
          const existingSegmentId =
            typeof ps.existingSegmentId === 'string' && ps.existingSegmentId.trim()
              ? ps.existingSegmentId.trim()
              : undefined;
          const sourceHeaderIds = Array.isArray(ps.sourceHeaderIds)
            ? ps.sourceHeaderIds.map(id => String(id ?? '').trim()).filter(Boolean)
            : Array.isArray(ps.coordinates)
              ? ps.coordinates.map(c => String(c ?? '').trim()).filter(Boolean)
              : [];
          const analysis = cleanMappedContentProse(
            String(
              ps.analysis ??
                ps.rationale ??
                ps.splitAnalysis ??
                ps.summary ??
                ps.description ??
                `Focuses on the "${psTitle}" micro-objective from Topic ${idx + 1}.${tIdx + 1}.`,
            ),
          );
          parsedPlannedSegments.push({
            id: psId,
            title: refinedPsTitle,
            ...(existingSegmentId ? { existingSegmentId } : {}),
            ...(sourceHeaderIds.length > 0 ? { sourceHeaderIds } : {}),
            analysis: analysis || `Focuses on the "${psTitle}" micro-objective from Topic ${idx + 1}.${tIdx + 1}.`,
          });
        });

        const topicCandidate: EngineOutlinePhase4Topic = {
          id: tId,
          title: tTitle,
          ...(existingTopicId ? { existingTopicId } : {}),
          ...(alignedObjectives.length > 0 ? { alignedObjectives } : {}),
          ...(topicSummary ? { summary: topicSummary } : {}),
          ...(topicSections ? { sections: topicSections } : {}),
          headers,
          ...(parsedPlannedSegments.length > 0 ? { plannedSegments: parsedPlannedSegments.slice(0, 3) } : {}),
        };
        const topicComplete = isOutlinePhase4TopicComplete(topicCandidate);
        const resolvedPlanned = topicComplete
          ? resolveTopicPlannedSegments(topicCandidate, idx, tIdx).slice(0, 3)
          : [];
        const ensuredTopicSections = topicComplete
          ? ensureMinimumTwoSubdomainSections(tTitle, topicSections, headers[0]?.content || topicSummary)
          : topicSections;

        topics.push({
          ...topicCandidate,
          ...(ensuredTopicSections ? { sections: ensuredTopicSections } : {}),
          ...(resolvedPlanned.length > 0 ? { plannedSegments: resolvedPlanned } : {}),
        });
      });

      if (topics.length === 0) return;
      const ensuredChapterSections = ensureMinimumTwoSubdomainSections(
        chapterTitle,
        chapterSections && chapterSections.length > 0
          ? chapterSections
          : topics.map(t => ({ title: t.title, items: t.headers.map(h => h.title) })),
        chapterSummary,
      );

      chapters.push({
        id,
        chapter: chapterTitle,
        ...(existingChapterId ? { existingChapterId } : {}),
        ...(chapterSummary ? { summary: chapterSummary } : {}),
        sections: ensuredChapterSections,
        topics,
      });
    });

    if (chapters.length === 0) return null;

    const allTopics = chapters.flatMap(c => c.topics);
    const completedTopicsCount = allTopics.filter(isOutlinePhase4TopicComplete).length;
    if (summary.length === 0) {
      const totalTopics = chapters.reduce((acc, c) => acc + c.topics.length, 0);
      const totalHeaders = chapters.reduce(
        (acc, c) => acc + c.topics.reduce((tAcc, t) => tAcc + t.headers.length, 0),
        0,
      );
      const totalPlannedSegs = chapters.reduce(
        (acc, c) => acc + c.topics.reduce((tAcc, t) => tAcc + (t.plannedSegments?.length ?? 0), 0),
        0,
      );
      summary.push(
        completedTopicsCount === totalTopics
          ? `Mapped ${totalHeaders} textbook/synthesized section(s) across ${chapters.length} Chapter(s) and ${totalTopics} Topic(s) with source-language content, English downstream-AI generation directives, and ${totalPlannedSegs} micro-objective segment(s).`
          : `Content mapping is incomplete: ${completedTopicsCount} of ${totalTopics} topics have instructional content and generation directives. Retry the pending topics.`,
      );
    }

    const isComplete = allTopics.length > 0 && completedTopicsCount === allTopics.length;
    const progressStatus = isComplete ? 'completed' : 'paused';

    return {
      unitId,
      unitTitle,
      isExistingUnit,
      summary,
      chapters,
      progress: {
        status: progressStatus,
        completedTopics: completedTopicsCount,
        totalTopics: allTopics.length,
        tasks: buildOutlinePhase4Tasks(chapters),
      },
    };
  } catch {
    return null;
  }
}

const NON_PHASE5_OUTLINE_TAG_RE =
  /<aura_phase(?:1_domains|2a_subdomains|2b?_structure|3_chapter_contents|4_mapping)>/i;
const UNTAGGED_PHASE5_JSON_RE =
  /```(?:json)?\s*(\{\s*"(?:unitId|unitTitle|unit|chapters)"[\s\S]*?"(?:segments|scenes)"\s*:\s*\[[\s\S]*?\})\s*```/i;

export function parseOutlinePhase5Segmentation(
  rawText: string,
  fallbackUnitTitle?: string,
  options?: { allowUntaggedJson?: boolean },
): EngineOutlinePhase5Report | null {
  const text = String(rawText ?? '');
  const taggedMatch = text.match(AURA_PHASE5_SEGMENTATION_TAG_RE);
  const untaggedMatch =
    !taggedMatch && options?.allowUntaggedJson && !NON_PHASE5_OUTLINE_TAG_RE.test(text)
      ? text.match(UNTAGGED_PHASE5_JSON_RE)
      : null;
  const match = taggedMatch ?? untaggedMatch;
  if (!match || !match[1]) return null;
  const rawBlock = match[1]
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const cleaned = sanitizeLlmJsonString(rawBlock);
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    const rawChapters = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.chapters)
        ? (parsed.chapters as unknown[])
        : [];
    if (rawChapters.length === 0) return null;

    const unitTitle =
      String(parsed.unitTitle ?? parsed.unit ?? parsed.domainTitle ?? fallbackUnitTitle ?? 'Selected Unit').trim() ||
      'Selected Unit';
    const unitId =
      String(parsed.unitId ?? parsed.id ?? `unit-${unitTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`).trim();
    const isExistingUnit = Boolean(parsed.isExistingUnit);
    const summary = Array.isArray(parsed.summary)
      ? parsed.summary.map(s => String(s ?? '').trim()).filter(Boolean)
      : [];

    const chapters: EngineOutlinePhase5Chapter[] = [];
    rawChapters.forEach((raw, idx) => {
      if (!raw || typeof raw !== 'object') return;
      const ch = raw as Record<string, unknown>;
      const chapterTitle = String(ch.chapter ?? ch.title ?? ch.name ?? `Chapter ${idx + 1}`).trim();
      if (!chapterTitle) return;
      const id = String(ch.id ?? ch.chapterId ?? ch.existingChapterId ?? `chapter-${idx + 1}`).trim();
      const existingChapterId =
        typeof ch.existingChapterId === 'string' && ch.existingChapterId.trim()
          ? ch.existingChapterId.trim()
          : undefined;

      const rawTopics = Array.isArray(ch.topics) ? (ch.topics as unknown[]) : [];
      const topics: EngineOutlinePhase5Topic[] = [];
      rawTopics.forEach((rawTopic, tIdx) => {
        if (!rawTopic || typeof rawTopic !== 'object') return;
        const tp = rawTopic as Record<string, unknown>;
        const tTitle = String(tp.title ?? tp.topic ?? tp.name ?? `Topic ${idx + 1}.${tIdx + 1}`).trim();
        if (!tTitle) return;
        const tId = String(tp.id ?? tp.topicId ?? tp.existingTopicId ?? `topic-${idx + 1}-${tIdx + 1}`).trim();
        const existingTopicId =
          typeof tp.existingTopicId === 'string' && tp.existingTopicId.trim()
            ? tp.existingTopicId.trim()
            : undefined;
        const rawAlignedObjs = Array.isArray(tp.alignedObjectives) ? tp.alignedObjectives : [];
        const alignedObjectives = Array.from(
          new Set(
            rawAlignedObjs
              .map(val => {
                if (typeof val === 'number' && Number.isInteger(val)) return val;
                const m = String(val ?? '').match(/(\d+)/);
                return m ? Number(m[1]) : NaN;
              })
              .filter(n => Number.isInteger(n) && n >= 1 && n <= 8),
          ),
        ).sort((a, b) => a - b);

        const rawSegments = Array.isArray(tp.segments)
          ? (tp.segments as unknown[])
          : Array.isArray(tp.scenes)
            ? (tp.scenes as unknown[])
            : [];
        const segments: EngineOutlinePhase5Segment[] = [];
        rawSegments.slice(0, 3).forEach((rawSeg, sIdx) => {
          if (!rawSeg || typeof rawSeg !== 'object') return;
          const s = rawSeg as Record<string, unknown>;
          const rawSTitle = String(s.title ?? s.segment ?? s.scene ?? s.name ?? `Segment ${idx + 1}.${tIdx + 1}.${sIdx + 1}`).trim();
          const cleanedSTitle = cleanCurriculumHeaderTitle(rawSTitle) || rawSTitle;
          const sTitle = needsObjectiveSegmentTitleRefinement(cleanedSTitle)
            ? refineObjectiveStatementToSegmentTitle(cleanedSTitle, tTitle)
            : cleanedSTitle;
          if (!sTitle) return;
          const sId = String(s.id ?? s.segmentId ?? s.existingSegmentId ?? `segment-${idx + 1}-${tIdx + 1}-${sIdx + 1}`).trim();
          const existingSegmentId =
            typeof s.existingSegmentId === 'string' && s.existingSegmentId.trim()
              ? s.existingSegmentId.trim()
              : undefined;
          const sourceHeaderIds = Array.isArray(s.sourceHeaderIds)
            ? s.sourceHeaderIds.map(id => String(id ?? '').trim()).filter(Boolean)
            : Array.isArray(s.coordinates)
              ? s.coordinates.map(c => String(c ?? '').trim()).filter(Boolean)
              : [];
          const segSummary = readCardSummary(s.summary);
          const segAnalysis = cleanMappedContentProse(String(s.analysis ?? s.rationale ?? s.splitAnalysis ?? ''));
          const content = enforcePhase4ContentRefinementGuardrails(
            String(s.content ?? s.screen ?? s.screenContent ?? s.visual ?? ''),
            null,
          ).content;
          const comment = cleanInstructionalCommentParagraph(
            String(s.comment ?? s.script ?? s.speakingNotes ?? s.teacherScript ?? ''),
          );
          const hasScreenAndScript = Boolean(content.length > 0 && comment.length > 0);

          segments.push({
            id: sId,
            title: sTitle,
            ...(existingSegmentId ? { existingSegmentId } : {}),
            ...(sourceHeaderIds.length > 0 ? { sourceHeaderIds } : {}),
            ...(segSummary ? { summary: segSummary } : {}),
            ...(segAnalysis ? { analysis: segAnalysis } : {}),
            content,
            comment,
            hasScreenAndScript,
          });
        });

        if (segments.length === 0) return;

        topics.push({
          id: tId,
          title: tTitle,
          ...(existingTopicId ? { existingTopicId } : {}),
          ...(alignedObjectives.length > 0 ? { alignedObjectives } : {}),
          segments,
        });
      });

      if (topics.length === 0) return;

      chapters.push({
        id,
        chapter: chapterTitle,
        ...(existingChapterId ? { existingChapterId } : {}),
        topics,
      });
    });

    if (chapters.length === 0) return null;

    if (summary.length === 0) {
      const totalTopics = chapters.reduce((acc, c) => acc + c.topics.length, 0);
      const totalSegments = chapters.reduce(
        (acc, c) => acc + c.topics.reduce((tAcc, t) => tAcc + t.segments.length, 0),
        0,
      );
      summary.push(
        `Sliced ${totalTopics} Topic(s) across ${chapters.length} Chapter(s) into ${totalSegments} chronological teaching Segment(s) with on-screen visuals and speaking scripts.`,
      );
    }

    const allTopics = chapters.flatMap(c => c.topics);
    const completedTopicsCount = allTopics.filter(
      t => t.segments.length > 0 && t.segments.every(isOutlinePhase5SegmentComplete),
    ).length;
    const progressStatus: EngineOutlinePhase5Progress['status'] =
      allTopics.length > 0 && completedTopicsCount >= allTopics.length ? 'completed' : 'running';

    return {
      unitId,
      unitTitle,
      isExistingUnit,
      summary,
      chapters,
      progress: {
        status: progressStatus,
        completedTopics: completedTopicsCount,
        totalTopics: allTopics.length,
        tasks: buildOutlinePhase5Tasks(chapters),
      },
    };
  } catch {
    return null;
  }
}

export function formatPhase2IndentedChatText(
  text: string,
  units: readonly EngineOutlinePhase2BReport[],
): string {
  if (!text) return text;
  // Normalize any inline "- **Unit ...** (Chapters: A, B)" lines into indented sub-bullets
  let normalized = text.replace(
    /^(\s*[•\-*+]\s+\*\*[^*\n]+\*\*)\s*\((?:Chapters?|Sections?)\s*:\s*([^)\n]+)\)/gim,
    (_m, unitPrefix: string, chaptersRaw: string) => {
      const items = chaptersRaw
        .replace(/[*_]/g, '')
        .split(/\s*,\s*/)
        .map(s => s.trim())
        .filter(Boolean);
      if (items.length === 0) return unitPrefix;
      return `${unitPrefix}\n${items.map((ch, idx) => `  - Chapter ${idx + 1}: ${ch}`).join('\n')}`;
    },
  );

  // If the AI didn't include any indented chapter bullets at all, and we have parsed units, check if we should append the clean hierarchy
  const hasIndentedBullet = /^\s{2,}[•\-*+]\s+/m.test(normalized);
  if (!hasIndentedBullet && units.length > 0 && !/\bChapter\s+\d/i.test(normalized)) {
    const treeLines = units.flatMap((u, uIdx) => [
      `- **${/^unit\s+\d/i.test(u.unitTitle) ? u.unitTitle : `Unit ${uIdx + 1}: ${u.unitTitle}`}**`,
      ...u.chapters.map((c, cIdx) => `  - Chapter ${uIdx + 1}.${cIdx + 1}: ${c.chapter}`),
    ]);
    normalized = `${normalized.trim()}\n\n${treeLines.join('\n')}`;
  }
  return normalized;
}

export function parseAnalyzedChatReply(input: {
  rawReply: string;
  userPrompt: string;
  snapshot: EngineRequestTargetSnapshot;
  model?: string;
  previousProposal?: EngineConfirmGenerationAction | null;
}): ParsedAnalyzedChatReply {
  const { rawReply, userPrompt, snapshot, previousProposal } = input;
  const model = input.model?.trim() || DEFAULT_ENGINE_MODEL_ID;
  const match = String(rawReply ?? '').match(AURA_ACTION_TAG_RE);
  const outlineStatus = snapshot.stage === 'Outline' ? snapshot.outlineSourceStatus : undefined;
  // Feedback chat turns are read-only: a report tag the model emits anyway is never persisted as new cards.
  const isPhase1ChatTurn = outlineStatus?.phase1FeedbackMode === 'chat';
  const isPhase2ChatTurn = outlineStatus?.phase2FeedbackMode === 'chat';
  const isPhase3ChatTurn = outlineStatus?.phase3FeedbackMode === 'chat';
  const isPhase4ChatTurn = outlineStatus?.phase4FeedbackMode === 'chat';
  const isPhase5ChatTurn = outlineStatus?.phase5FeedbackMode === 'chat';
  const isPhase6ChatTurn = outlineStatus?.phase6FeedbackMode === 'chat';
  const parsedPhase1Domains = isPhase1ChatTurn ? [] : parseOutlinePhase1Domains(rawReply);
  const existingPhase1Domains = Array.isArray(outlineStatus?.existingPhase1Domains)
    ? (outlineStatus.existingPhase1Domains as EngineOutlinePhase1DomainReport[])
    : [];
  // Edits merge into the existing Domains in place. A Phase 1 input turn (a full re-run arrives with
  // `phase1Completed` reset) replaces them; any other turn that returns only some Domains keeps the rest.
  const rawPhase1Domains =
    parsedPhase1Domains.length > 0 &&
    existingPhase1Domains.length > 0 &&
    (outlineStatus?.phase1FeedbackMode === 'edit' ||
      (Boolean(outlineStatus?.phase1Completed) && parsedPhase1Domains.length < existingPhase1Domains.length))
      ? mergeEditedPhase1Domains(
          existingPhase1Domains,
          parsedPhase1Domains,
          outlineStatus?.activePhase1DomainId,
          outlineStatus?.activePhase1DomainTitle ?? outlineStatus?.focusedDomainTitle,
        )
      : parsedPhase1Domains;
  const phase1Domains = rawPhase1Domains.map(d => ensureMinimumTwoSubdomainsPerDomain(d));
  const phase1Bubble = parsePhase1MessageBubble(rawReply);
  const rawPhase2aReport =
    !outlineStatus || outlineStatus.phase1Completed
      ? parseOutlinePhase2ASubdomains(
          rawReply,
          snapshot.outlineSourceStatus?.focusedDomainTitle || undefined,
        )
      : null;
  const phase2aReport = rawPhase2aReport
    ? {
        ...rawPhase2aReport,
        subdomains: (rawPhase2aReport.subdomains.length === 1
          ? [
              rawPhase2aReport.subdomains[0],
              {
                ...rawPhase2aReport.subdomains[0],
                id: `${rawPhase2aReport.subdomains[0].id}-2`,
                title: `Contextual Applications in ${rawPhase2aReport.subdomains[0].title}`,
                rationale: `Complements ${rawPhase2aReport.subdomains[0].title} within ${rawPhase2aReport.domainTitle}.`,
              },
            ]
          : rawPhase2aReport.subdomains
        ).map(sd => ({
          ...sd,
          sections: ensureMinimumTwoSubdomainSections(
            sd.title,
            sd.sections,
            sd.summary || sd.rationale,
          ),
        })),
      }
    : null;
  // An untagged fenced structure counts only while Phase 2 itself is producing one, so a later phase's JSON is never
  // read as Phase 2 Units.
  const isPhase2StructureTurn = Boolean(
    outlineStatus?.phase1Completed &&
      !outlineStatus.phase1FeedbackMode &&
      !isPhase2ChatTurn &&
      ((!outlineStatus.phase2BCompleted && !outlineStatus.phase2Completed) ||
        outlineStatus.phase2FeedbackMode === 'edit'),
  );
  const parsedPhase2UnitsRaw =
    (!outlineStatus || outlineStatus.phase1Completed) && !isPhase2ChatTurn
      ? parseOutlinePhase2Units(
          rawReply,
          snapshot.outlineSourceStatus?.focusedDomainTitle || undefined,
          { allowUntaggedJson: isPhase2StructureTurn },
        )
      : [];
  const existingPhase2Units = Array.isArray(outlineStatus?.existingPhase2Units)
    ? (outlineStatus.existingPhase2Units as EngineOutlinePhase2BReport[])
    : [];
  const activePhase2OptionMode =
    outlineStatus?.phase2OptionMode ??
    (outlineStatus?.phase1Completed &&
    !outlineStatus?.phase2BCompleted &&
    !outlineStatus?.phase2Completed
      ? detectPhase2OptionMode(userPrompt)
      : null);
  const deterministicOptionBOrCUnits =
    parsedPhase2UnitsRaw.length === 0 &&
    outlineStatus?.phase1Completed &&
    !outlineStatus?.phase2BCompleted &&
    !outlineStatus?.phase2Completed &&
    !outlineStatus?.phase2FeedbackMode &&
    (activePhase2OptionMode === 'direct' || activePhase2OptionMode === 'subdomains_sections') &&
    existingPhase1Domains.length > 0
      ? (() => {
          // Never build another Domain's structure: without a title match, only a sole Domain qualifies.
          const focusTitle = normalizeOutlineTitle(outlineStatus?.focusedDomainTitle);
          const matchedDom =
            existingPhase1Domains.find(d => normalizeOutlineTitle(d.title) === focusTitle) ??
            (existingPhase1Domains.length === 1 ? existingPhase1Domains[0] : undefined);
          return matchedDom
            ? buildDeterministicPhase2FromDomain(matchedDom, activePhase2OptionMode)
            : [];
        })()
      : [];
  // Edits merge into the focused Domain's Units in place. A Phase 2 input turn (initial structure or option switch,
  // marked by `phase2OptionMode`) replaces them; any other turn that returns only some Units keeps the rest.
  const isPhase2InputTurn = !outlineStatus?.phase2FeedbackMode && Boolean(outlineStatus?.phase2OptionMode);
  const mergedOrParsedPhase2Units =
    parsedPhase2UnitsRaw.length > 0
      ? existingPhase2Units.length > 0 &&
        (outlineStatus?.phase2FeedbackMode === 'edit' ||
          (!isPhase2InputTurn && parsedPhase2UnitsRaw.length < existingPhase2Units.length))
        ? mergeEditedPhase2Units(
            existingPhase2Units,
            parsedPhase2UnitsRaw,
            outlineStatus?.activePhase2UnitId,
            outlineStatus?.activePhase2UnitTitle ?? outlineStatus?.focusedDomainTitle,
          )
        : parsedPhase2UnitsRaw
      : deterministicOptionBOrCUnits;
  const phase2Units = isPhase2StructureTurn
    ? mergedOrParsedPhase2Units.map(unit => {
        const chapterFormatSplitRepaired = hasModalityFormatSplitAcrossSections(
          unit.chapters.map(c => ({ title: c.chapter })),
        )
          ? sanitizeThematicCardSections(
              unit.chapters.map(c => ({
                title: c.chapter,
                ...(c.sections && c.sections.length > 0
                  ? { items: c.sections.map(s => s.title) }
                  : {}),
              })),
              unit.unitTitle,
            )
          : undefined;
        return {
          ...unit,
          chapters: unit.chapters.map((ch, chIdx) => {
            const repairedChapterTitle = chapterFormatSplitRepaired?.[chIdx]?.title || ch.chapter;
            const ensuredSections = ensureMinimumTwoChapterSections(
              repairedChapterTitle,
              ch.sections,
              ch.alignedItems,
              ch.integratedGaps,
            );
            return {
              ...ch,
              chapter: repairedChapterTitle,
              sections: ensuredSections,
              estimatedTopics: Math.min(5, Math.max(2, ch.estimatedTopics ?? ensuredSections.length)),
            };
          }),
        };
      })
    : mergedOrParsedPhase2Units;
  const phase2bReport = phase2Units[0] ?? null;
  const phase2Bubble = parsePhase2MessageBubble(rawReply, phase2Units);
  const focusedUnitFallback =
    userPrompt.match(
      /\bConfirmed\s+(?:Course\s+Structure|Chapter\s+(?:Pedagogical\s+)?Contents|Content\s+Mapping|Segmentation)\s+for\s+Unit\s+"([^"]+)"/i,
    )?.[1]?.trim() ||
    snapshot.outlineSourceStatus?.focusedDomainTitle ||
    undefined;
  const isPhase3ContentsTurn = Boolean(
    outlineStatus?.phase2BCompleted &&
      !outlineStatus.phase1FeedbackMode &&
      !outlineStatus.phase2FeedbackMode &&
      !isPhase3ChatTurn &&
      (!outlineStatus.phase3Completed || outlineStatus.phase3FeedbackMode === 'edit'),
  );
  const parsedPhase3ReportRaw =
    (!outlineStatus || outlineStatus.phase2BCompleted) && !isPhase3ChatTurn
      ? parseOutlinePhase3ChapterContents(
          rawReply,
          focusedUnitFallback,
          { allowUntaggedJson: isPhase3ContentsTurn },
        )
      : null;
  const existingPhase3Report =
    outlineStatus?.existingPhase3Report && typeof outlineStatus.existingPhase3Report === 'object'
      ? (outlineStatus.existingPhase3Report as EngineOutlinePhase3Report)
      : null;
  const activePhase3OptionMode =
    outlineStatus?.phase3OptionMode ??
    (outlineStatus?.phase2BCompleted && !outlineStatus?.phase3Completed
      ? detectPhase3OptionMode(userPrompt)
      : null);
  const deterministicOptionBPhase3Report =
    !parsedPhase3ReportRaw &&
    outlineStatus?.phase2BCompleted &&
    !outlineStatus?.phase3Completed &&
    !outlineStatus?.phase3FeedbackMode &&
    activePhase3OptionMode === 'sections' &&
    existingPhase2Units.length > 0
      ? (() => {
          const focusTitle = normalizeOutlineTitle(
            focusedUnitFallback ?? outlineStatus?.activePhase3UnitTitle ?? outlineStatus?.activePhase2UnitTitle,
          );
          const matchedUnit =
            existingPhase2Units.find(u => normalizeOutlineTitle(u.unitTitle) === focusTitle) ??
            existingPhase2Units.find(
              u => u.domainTitle && normalizeOutlineTitle(u.domainTitle) === focusTitle,
            ) ??
            (existingPhase2Units.length === 1 ? existingPhase2Units[0] : undefined);
          return matchedUnit ? buildDeterministicPhase3FromPhase2Unit(matchedUnit, 'sections') : null;
        })()
      : null;
  const isPhase3InputTurn = !outlineStatus?.phase3FeedbackMode && Boolean(outlineStatus?.phase3OptionMode);
  const rawPhase3Report = parsedPhase3ReportRaw
    ? existingPhase3Report &&
      existingPhase3Report.chapters?.length > 0 &&
      (outlineStatus?.phase3FeedbackMode === 'edit' ||
        (!isPhase3InputTurn &&
          parsedPhase3ReportRaw.chapters.length < existingPhase3Report.chapters.length))
      ? mergeEditedPhase3Report(existingPhase3Report, parsedPhase3ReportRaw)
      : parsedPhase3ReportRaw
    : deterministicOptionBPhase3Report;
  const phase3Report =
    isPhase3ContentsTurn && rawPhase3Report
      ? {
          ...rawPhase3Report,
          chapters: rawPhase3Report.chapters.map((ch, cIdx) =>
            ensureMinimumTwoChapterTopics(ch, cIdx),
          ),
        }
      : rawPhase3Report;
  const phase3Bubble = parsePhase3MessageBubble(rawReply, phase3Report);
  const isPhase4MappingTurn = Boolean(
    outlineStatus?.phase3Completed &&
      !outlineStatus.phase1FeedbackMode &&
      !outlineStatus.phase2FeedbackMode &&
      !outlineStatus.phase3FeedbackMode &&
      !isPhase4ChatTurn &&
      (!outlineStatus.phase4Completed || outlineStatus.phase4FeedbackMode === 'edit'),
  );
  const parsedPhase4ReportRaw =
    (!outlineStatus || outlineStatus.phase3Completed) && !isPhase4ChatTurn
      ? parseOutlinePhase4Mapping(
          rawReply,
          focusedUnitFallback,
          { allowUntaggedJson: isPhase4MappingTurn },
        )
      : null;
  const existingPhase4Report =
    outlineStatus?.existingPhase4Report && typeof outlineStatus.existingPhase4Report === 'object'
      ? (outlineStatus.existingPhase4Report as EngineOutlinePhase4Report)
      : null;
  const isSingleTopicPhase4Turn = Boolean(outlineStatus?.phase4TargetTopicPrompt?.trim());
  const phase4Report = parsedPhase4ReportRaw
    ? existingPhase4Report &&
      existingPhase4Report.chapters?.length > 0 &&
      !isSingleTopicPhase4Turn &&
      outlineStatus?.phase4FeedbackMode === 'edit'
      ? mergeEditedPhase4Report(existingPhase4Report, parsedPhase4ReportRaw)
      : parsedPhase4ReportRaw
    : null;
  const phase4Bubble = parsePhase4MessageBubble(rawReply, phase4Report);
  const isPhase5SegmentationTurn = Boolean(
    outlineStatus?.phase4Completed &&
      !outlineStatus.phase1FeedbackMode &&
      !outlineStatus.phase2FeedbackMode &&
      !outlineStatus.phase3FeedbackMode &&
      !outlineStatus.phase4FeedbackMode &&
      !isPhase5ChatTurn &&
      (!outlineStatus.phase5Completed || outlineStatus.phase5FeedbackMode === 'edit'),
  );
  const parsedPhase5ReportRaw =
    (!outlineStatus || outlineStatus.phase4Completed) && !isPhase5ChatTurn
      ? parseOutlinePhase5Segmentation(
          rawReply,
          focusedUnitFallback,
          { allowUntaggedJson: isPhase5SegmentationTurn },
        )
      : null;
  const existingPhase5Report =
    outlineStatus?.existingPhase5Report && typeof outlineStatus.existingPhase5Report === 'object'
      ? (outlineStatus.existingPhase5Report as EngineOutlinePhase5Report)
      : null;
  const isSingleTopicPhase5Turn = Boolean(outlineStatus?.phase5TargetTopicPrompt?.trim());
  const activePhase5OptionMode =
    outlineStatus?.phase5OptionMode ??
    (outlineStatus?.phase4Completed && !outlineStatus?.phase5Completed
      ? detectPhase5OptionMode(userPrompt)
      : null);
  const deterministicPhase5Report =
    !parsedPhase5ReportRaw &&
    outlineStatus?.phase4Completed &&
    !outlineStatus?.phase5Completed &&
    !outlineStatus?.phase5FeedbackMode &&
    !isSingleTopicPhase5Turn &&
    (activePhase5OptionMode === 'planned' ||
      activePhase5OptionMode === 'objectives' ||
      activePhase5OptionMode === 'sections' ||
      activePhase5OptionMode === 'headers') &&
    existingPhase4Report &&
    existingPhase4Report.chapters?.length > 0
      ? buildDeterministicPhase5FromPhase4Report(
          activePhase5OptionMode === 'objectives'
            ? applyPhase5SegmentModeToPhase4Report(
                existingPhase4Report,
                'selectPhase5Mode:objectives',
                existingPhase3Report,
              )
            : existingPhase4Report,
          activePhase5OptionMode,
          null,
          existingPhase3Report,
        )
      : null;
  const isPhase5InputTurn = !outlineStatus?.phase5FeedbackMode && Boolean(outlineStatus?.phase5OptionMode);
  const phase5Report = parsedPhase5ReportRaw
    ? existingPhase5Report &&
      existingPhase5Report.chapters?.length > 0 &&
      !isSingleTopicPhase5Turn &&
      (outlineStatus?.phase5FeedbackMode === 'edit' ||
        (!isPhase5InputTurn &&
          parsedPhase5ReportRaw.chapters.length < existingPhase5Report.chapters.length))
      ? mergeEditedPhase5Report(existingPhase5Report, parsedPhase5ReportRaw)
      : parsedPhase5ReportRaw
    : deterministicPhase5Report;
  const phase5Bubble = parsePhase5MessageBubble(rawReply, phase5Report);
  const phase6Bubble = parsePhase6MessageBubble(rawReply);
  const surgicalBubble = parseSurgicalMessageBubble(rawReply);
  const assessmentStatus =
    snapshot.stage === 'Practice' || snapshot.stage === 'Quiz'
      ? snapshot.assessmentSourceStatus
      : undefined;
  const assessmentStageLabel: 'Practice' | 'Quiz' =
    snapshot.stage === 'Quiz' ? 'Quiz' : 'Practice';
  const directAssessmentCountInPrompt = extractAssessmentQuestionCountFromText(userPrompt);
  const effectiveAssessmentRequestedCount = assessmentStatus
    ? directAssessmentCountInPrompt ??
      (assessmentStatus.requestedQuestionCount !== undefined
        ? assessmentStatus.requestedQuestionCount
        : null)
    : null;
  const effectiveAssessmentLanguage = assessmentStatus
    ? normalizeQuestionLanguage(
        extractQuestionLanguageFromText(userPrompt) ?? assessmentStatus.questionLanguage,
      )
    : undefined;
  const isAssessmentPhase1ChatTurn = assessmentStatus?.phase1FeedbackMode === 'chat';
  const isAssessmentPhase2ChatTurn = assessmentStatus?.phase2FeedbackMode === 'chat';
  const isAssessmentFeedbackOrUpdate = Boolean(
    assessmentStatus?.phase1FeedbackMode === 'edit' || assessmentStatus?.hasPhase1Domains,
  );
  const isAssessmentMissingQuestionCount = Boolean(
    assessmentStatus &&
      !assessmentStatus.surgicalTargetKind &&
      !assessmentStatus.phase1Completed &&
      assessmentStatus.phase1FeedbackMode !== 'edit' &&
      assessmentStatus.phase1FeedbackMode !== 'chat' &&
      !assessmentStatus.hasPhase1Domains &&
      (assessmentStatus.needsQuestionCount || !effectiveAssessmentRequestedCount),
  );
  const parsedAssessmentPhase1Raw =
    assessmentStatus && !isAssessmentPhase1ChatTurn && !isAssessmentMissingQuestionCount
      ? parseAssessmentPhase1Domains(rawReply, {
          stage: assessmentStageLabel,
          chapterId: snapshot.chapterId,
          chapterTitle: snapshot.chapterTitle,
          questionLanguage: effectiveAssessmentLanguage,
          questionSamples: assessmentStatus.questionSamples,
          allowSingleDomain: isAssessmentFeedbackOrUpdate,
          ...(!isAssessmentFeedbackOrUpdate
            ? { requestedQuestionCount: effectiveAssessmentRequestedCount }
            : {}),
        })
      : [];
  const existingAssessmentDomains = Array.isArray(assessmentStatus?.existingPhase1Domains)
    ? (assessmentStatus.existingPhase1Domains as EngineAssessmentPhase1DomainReport[])
    : [];
  const assessmentPhase1Domains =
    parsedAssessmentPhase1Raw.length > 0 &&
    existingAssessmentDomains.length > 0 &&
    (assessmentStatus?.phase1FeedbackMode === 'edit' ||
      parsedAssessmentPhase1Raw.length < existingAssessmentDomains.length)
      ? mergeEditedAssessmentPhase1Domains(
          existingAssessmentDomains,
          parsedAssessmentPhase1Raw,
          assessmentStatus?.focusedDomainId,
          assessmentStatus?.focusedDomainTitle,
        )
      : parsedAssessmentPhase1Raw;
  const assessmentBubble =
    assessmentStatus || snapshot.stage !== 'Outline'
    ? parseAssessmentMessageBubble(
        rawReply,
        isAssessmentMissingQuestionCount ? null : assessmentPhase1Domains,
      )
    : { bubble: null, markdown: null };

  // Present 2-Phase Storyboard & Setup Gate parsing
  const presentStatus = snapshot.stage === 'Present' ? snapshot.presentSourceStatus : undefined;
  const directPresentCountInPrompt = extractPresentCheckpointCountFromText(userPrompt);
  const effectivePresentCheckpointCount = presentStatus
    ? directPresentCountInPrompt !== null
      ? directPresentCountInPrompt
      : presentStatus.checkpointQuestionCount !== undefined &&
          presentStatus.checkpointQuestionCount !== null
        ? presentStatus.checkpointQuestionCount
        : null
    : null;
  const effectivePresentLanguage = presentStatus
    ? normalizeQuestionLanguage(
        extractQuestionLanguageFromText(userPrompt) ?? presentStatus.contentLanguage,
      )
    : undefined;
  const isPresentPhase1ChatTurn = presentStatus?.phase1FeedbackMode === 'chat';
  const isPresentPhase2ChatTurn = presentStatus?.phase2FeedbackMode === 'chat';
  const isPresentFeedbackOrUpdate = Boolean(
    presentStatus?.phase1FeedbackMode === 'edit' || presentStatus?.hasPhase1Storyboards,
  );
  const isPresentMissingSetup = Boolean(
    presentStatus &&
      !presentStatus.surgicalTargetKind &&
      !presentStatus.phase1Completed &&
      presentStatus.phase1FeedbackMode !== 'edit' &&
      presentStatus.phase1FeedbackMode !== 'chat' &&
      !presentStatus.hasPhase1Storyboards &&
      (presentStatus.needsSetupConfirmation || effectivePresentCheckpointCount === null),
  );
  const parsedPresentPhase1Raw =
    presentStatus && !isPresentPhase1ChatTurn && !isPresentMissingSetup
      ? parsePresentPhase1Segments(rawReply, {
          partId: presentStatus.partId,
          partTitle: presentStatus.partTitle,
          chapterId: snapshot.chapterId,
          chapterTitle: snapshot.chapterTitle,
          knownSegments: presentStatus.segments,
          ...(!isPresentFeedbackOrUpdate
            ? { checkpointQuestionCount: effectivePresentCheckpointCount }
            : {}),
          contentLanguage: effectivePresentLanguage,
          presentationSamples: presentStatus.presentationSamples,
          focusedSegmentId: presentStatus.focusedSegmentId,
          focusedSegmentTitle: presentStatus.focusedSegmentTitle,
          isFeedbackEdit: isPresentFeedbackOrUpdate,
        })
      : [];
  const existingPresentSegments = Array.isArray(presentStatus?.existingPhase1Storyboards)
    ? (presentStatus.existingPhase1Storyboards as EnginePresentPhase1SegmentReport[])
    : [];
  const presentPhase1Segments =
    parsedPresentPhase1Raw.length > 0 &&
    existingPresentSegments.length > 0 &&
    (presentStatus?.phase1FeedbackMode === 'edit' ||
      parsedPresentPhase1Raw.length < existingPresentSegments.length)
      ? mergeEditedPresentPhase1Segments(
          existingPresentSegments,
          parsedPresentPhase1Raw,
          presentStatus?.focusedSegmentId,
          presentStatus?.focusedSegmentTitle,
        )
      : parsedPresentPhase1Raw;
  const presentBubble = presentStatus
    ? parsePresentMessageBubble(
        rawReply,
        isPresentMissingSetup ? null : presentPhase1Segments,
      )
    : { bubble: null, markdown: null };

  // Lesson 2-Phase Transcript Blueprint & Setup Gate parsing
  const lessonStatus = snapshot.stage === 'Lesson' ? snapshot.lessonSourceStatus : undefined;
  const effectiveLessonLanguage = lessonStatus
    ? normalizeQuestionLanguage(
        extractQuestionLanguageFromText(userPrompt) ?? lessonStatus.contentLanguage,
      )
    : undefined;
  const hasTranscribedLessonVideos = Boolean(
    lessonStatus?.uploadedVideos &&
      lessonStatus.uploadedVideos.length > 0 &&
      lessonStatus.uploadedVideos.every(v => Boolean(v.transcript?.trim())),
  );
  const isLessonPhase1ChatTurn = lessonStatus?.phase1FeedbackMode === 'chat';
  const isLessonPhase2ChatTurn = lessonStatus?.phase2FeedbackMode === 'chat';
  const isLessonMissingSetup = Boolean(
    lessonStatus &&
      !lessonStatus.surgicalTargetKind &&
      !lessonStatus.phase1Completed &&
      lessonStatus.phase1FeedbackMode !== 'edit' &&
      lessonStatus.phase1FeedbackMode !== 'chat' &&
      !lessonStatus.hasPhase1Report &&
      (lessonStatus.needsSetupConfirmation || !hasTranscribedLessonVideos),
  );
  const lessonPhase1Report =
    lessonStatus && !isLessonPhase1ChatTurn && !isLessonMissingSetup
      ? parseLessonPhase1Report(rawReply, {
          partId: lessonStatus.partId,
          partTitle: lessonStatus.partTitle,
          chapterId: snapshot.chapterId,
          chapterTitle: snapshot.chapterTitle,
          knownVideos: lessonStatus.uploadedVideos,
          contentLanguage: effectiveLessonLanguage,
        })
      : null;
  const lessonBubble = lessonStatus
    ? parseLessonMessageBubble(
        rawReply,
        isLessonMissingSetup ? null : lessonPhase1Report,
      )
    : { bubble: null, markdown: null };

  // Resource Phase 1 Cartridge & Content Language Setup Gate parsing
  const resourceStatus = snapshot.stage === 'Resource' ? snapshot.resourceSourceStatus : undefined;
  const isResourcePhase1ChatTurn = resourceStatus?.phase1FeedbackMode === 'chat';
  const isResourcePhase2ChatTurn = resourceStatus?.phase2FeedbackMode === 'chat';
  const isResourcePhase3ChatTurn = resourceStatus?.phase3FeedbackMode === 'chat';
  const resourcePhase1Report =
    resourceStatus &&
    !resourceStatus.surgicalTargetKind &&
    !resourceStatus.phase1Completed &&
    !isResourcePhase1ChatTurn
      ? parseResourcePhase1Report(rawReply, {
          chapterId: resourceStatus.chapterId || snapshot.chapterId,
          chapterTitle: resourceStatus.chapterTitle || snapshot.chapterTitle,
          knownTopics: (resourceStatus.chapterTopicTitles ?? []).map(title => ({ title })),
          knownObjectives: resourceStatus.chapterObjectives,
        })
    : null;
  const resourcePhase2Report =
    resourceStatus &&
    !resourceStatus.surgicalTargetKind &&
    Boolean(resourceStatus.phase1Completed) &&
    !resourceStatus.phase2Completed &&
    !isResourcePhase2ChatTurn
      ? parseResourcePhase2Report(rawReply, {
          chapterId: resourceStatus.chapterId || snapshot.chapterId,
          chapterTitle: resourceStatus.chapterTitle || snapshot.chapterTitle,
          phase1Report:
            (resourceStatus.existingPhase1Report as EngineResourcePhase1Report | undefined) ?? null,
        })
      : null;
  const resourcePhase3Report =
    resourceStatus &&
    !resourceStatus.surgicalTargetKind &&
    Boolean(resourceStatus.phase1Completed) &&
    Boolean(resourceStatus.phase2Completed) &&
    !resourceStatus.phase3Completed &&
    !isResourcePhase3ChatTurn
      ? parseResourcePhase3Report(rawReply, {
          chapterId: resourceStatus.chapterId || snapshot.chapterId,
          chapterTitle: resourceStatus.chapterTitle || snapshot.chapterTitle,
          selectedCartridge: resourceStatus.selectedCartridge,
          contentLanguage: resourceStatus.contentLanguage,
          knownTopics: resourceStatus.chapterTopicTitles ?? [],
          imageStepwiseTopics: resourceStatus.imageStepwiseTopics,
        })
      : null;
  const resourceBubble = resourceStatus
    ? parseResourceMessageBubble(rawReply)
    : { bubble: null, markdown: null };

  const strippedText = stripResourcePhaseTags(
    stripLessonPhaseTags(
      stripPresentPhaseTags(stripAssessmentPhaseTags(stripAuraActionBlock(rawReply))),
    ),
  );

  let parsedIntent: 'conversation' | 'needs_target' | 'confirm_generation' | null = null;
  let parsedSummary = '';
  let parsedRefinedPrompt = '';
  let parsedProposalRaw: unknown = null;
  let parsedMessageText = '';

  const tryParseActionJson = (jsonCandidate: string) => {
    const cleaned = sanitizeLlmJsonString(jsonCandidate);
    const obj = JSON.parse(cleaned);
    if (
      obj?.intent === 'conversation' ||
      obj?.intent === 'needs_target' ||
      obj?.intent === 'confirm_generation'
    ) {
      parsedIntent = obj.intent;
    }
    if (typeof obj?.summary === 'string') parsedSummary = obj.summary.trim();
    if (typeof obj?.refinedPrompt === 'string') parsedRefinedPrompt = obj.refinedPrompt.trim();
    if (obj?.proposal && typeof obj.proposal === 'object') parsedProposalRaw = obj.proposal;
    if (typeof obj?.message === 'string') parsedMessageText = obj.message.trim();
  };

  if (match && match[1]) {
    try {
      tryParseActionJson(match[1]);
    } catch {
      // Fallback to deterministic intent detection below if JSON block was malformed.
    }
  } else if (strippedText.startsWith('{') || /^```(?:json)?\s*\{/i.test(strippedText)) {
    try {
      tryParseActionJson(strippedText);
    } catch {
      // Ignore if not valid JSON.
    }
  }

  const candidateBubbleText =
    resourceBubble.markdown ||
    lessonBubble.markdown ||
    presentBubble.markdown ||
    assessmentBubble.markdown ||
    surgicalBubble.markdown ||
    phase6Bubble.markdown ||
    phase5Bubble.markdown ||
    phase4Bubble.markdown ||
    phase3Bubble.markdown ||
    phase2Bubble.markdown ||
    phase1Bubble.markdown ||
    (strippedText && isEligibleMessageBubbleText(strippedText)
      ? strippedText
      : '');
  const normalizedFallbackBubble =
    !isEligibleMessageBubbleText(candidateBubbleText)
      ? normalizeLooseAuraMessageBubbleText(rawReply)
      : '';
  const proseOrBubbleText = isEligibleMessageBubbleText(candidateBubbleText)
    ? candidateBubbleText
    : isEligibleMessageBubbleText(normalizedFallbackBubble)
      ? normalizedFallbackBubble
      : '';
  const deterministicPhase1Fallback =
    phase1Domains.length > 0 && (!proseOrBubbleText || proseOrBubbleText.trim().length < 20)
      ? formatDeterministicPhase1Bubble(
          phase1Domains,
          outlineStatus?.phase1FeedbackMode === 'edit'
            ? 'feedback_edit'
            : outlineStatus?.hasExistingOutline
              ? 'input_existing'
              : 'input_empty',
        )
      : '';
  const deterministicPhase2Fallback =
    phase2Units.length > 0 && (!proseOrBubbleText || proseOrBubbleText.trim().length < 20)
      ? formatDeterministicPhase2Bubble(
          phase2Units,
          outlineStatus?.phase2FeedbackMode === 'edit'
            ? 'feedback_edit'
            : outlineStatus?.hasExistingOutline
              ? 'input_existing'
              : 'input_empty',
        )
      : '';
  const deterministicPhase3Fallback =
    phase3Report &&
    phase3Report.chapters.length > 0 &&
    (!proseOrBubbleText || proseOrBubbleText.trim().length < 20)
      ? formatDeterministicPhase3Bubble(
          phase3Report,
          outlineStatus?.phase3FeedbackMode === 'edit'
            ? 'feedback_edit'
            : outlineStatus?.hasExistingOutline
              ? 'input_existing'
              : 'input_empty',
        )
      : '';
  const deterministicPhase4Fallback =
    phase4Report &&
    phase4Report.chapters.length > 0 &&
    (!proseOrBubbleText || proseOrBubbleText.trim().length < 20)
      ? formatDeterministicPhase4Bubble(
          phase4Report,
          outlineStatus?.phase4FeedbackMode === 'edit'
            ? 'feedback_edit'
            : outlineStatus?.hasExistingOutline
              ? 'input_existing'
              : 'input_empty',
        )
      : '';
  const deterministicPhase5Fallback =
    phase5Report &&
    phase5Report.chapters.length > 0 &&
    (!proseOrBubbleText || proseOrBubbleText.trim().length < 20)
      ? formatDeterministicPhase5Bubble(
          phase5Report,
          outlineStatus?.phase5FeedbackMode === 'edit'
            ? 'feedback_edit'
            : outlineStatus?.hasExistingOutline
              ? 'input_existing'
              : 'input_empty',
        )
      : '';
  const deterministicAssessmentPhase1Fallback =
    assessmentPhase1Domains.length > 0 && (!proseOrBubbleText || proseOrBubbleText.trim().length < 20)
      ? formatDeterministicAssessmentPhase1Bubble(
          assessmentPhase1Domains,
          assessmentStatus?.phase1FeedbackMode === 'edit'
            ? 'feedback_edit'
            : assessmentStatus?.hasExistingQuestions
              ? 'input_existing'
              : 'input_empty',
        )
      : '';
  const deterministicPresentPhase1Fallback =
    presentPhase1Segments.length > 0 && (!proseOrBubbleText || proseOrBubbleText.trim().length < 20)
      ? formatDeterministicPresentPhase1Bubble(
          presentPhase1Segments,
          presentStatus?.phase1FeedbackMode === 'edit'
            ? 'feedback_edit'
            : presentStatus?.hasExistingPresentation
              ? 'input_existing'
              : 'input_empty',
        )
      : '';
  const deterministicLessonPhase1Fallback =
    lessonPhase1Report && (!proseOrBubbleText || proseOrBubbleText.trim().length < 20)
      ? formatDeterministicLessonPhase1Bubble(
          lessonPhase1Report,
          lessonStatus?.phase1FeedbackMode === 'edit'
            ? 'feedback_edit'
            : lessonStatus?.hasExistingLesson
              ? 'input_existing'
              : 'input_empty',
        )
      : '';
  const deterministicResourcePhase1Fallback =
    resourcePhase1Report && (!proseOrBubbleText || proseOrBubbleText.trim().length < 20)
      ? formatDeterministicResourcePhase1Bubble(
          resourcePhase1Report,
          resourceStatus?.phase1FeedbackMode === 'edit'
            ? 'feedback_edit'
            : resourceStatus?.hasExistingResource
              ? 'input_existing'
              : 'input_empty',
        )
      : '';
  const deterministicResourcePhase2Fallback =
    resourcePhase2Report && (!proseOrBubbleText || proseOrBubbleText.trim().length < 20)
      ? formatDeterministicResourcePhase2Bubble(
          resourcePhase2Report,
          resourceStatus?.phase2FeedbackMode === 'edit'
            ? 'feedback_edit'
            : resourceStatus?.hasExistingResource
              ? 'input_existing'
              : 'input_empty',
        )
      : '';
  const deterministicResourcePhase3Fallback =
    resourcePhase3Report && (!proseOrBubbleText || proseOrBubbleText.trim().length < 20)
      ? formatDeterministicResourcePhase3Bubble(
          resourcePhase3Report,
          resourceStatus?.phase3FeedbackMode === 'edit' ? 'feedback_edit' : 'input',
        )
      : '';
  const rawCleanText =
    (isLessonMissingSetup &&
    (!proseOrBubbleText || lessonBubble.bubble?.mode !== 'clarify_setup')
      ? buildDeterministicMissingLessonSetupMessage(
          lessonStatus?.partTitle || snapshot.parts?.[0],
          (lessonStatus?.segments ?? []).map(s => s.title),
        )
      : '') ||
    (isPresentMissingSetup &&
    (!proseOrBubbleText || presentBubble.bubble?.mode !== 'clarify_setup')
      ? buildDeterministicMissingPresentSetupMessage(
          presentStatus?.partTitle || snapshot.parts?.[0],
          (presentStatus?.segments ?? []).map(s => s.title),
        )
      : '') ||
    (isAssessmentMissingQuestionCount &&
    (!proseOrBubbleText ||
      (assessmentBubble.bubble?.mode !== 'clarify_count' &&
        !/\b(?:how\s+many|number\s+of(?:\s+\w+)?\s+questions?|question\s+count)\b/i.test(
        proseOrBubbleText,
        )))
      ? buildDeterministicMissingQuestionCountMessage(
          assessmentStageLabel,
          snapshot.chapterTitle,
          (assessmentStatus?.chapterTopicContents ?? []).map(t => t.title),
        )
      : '') ||
    deterministicResourcePhase3Fallback ||
    deterministicResourcePhase2Fallback ||
    deterministicResourcePhase1Fallback ||
    deterministicLessonPhase1Fallback ||
    deterministicPresentPhase1Fallback ||
    deterministicAssessmentPhase1Fallback ||
    deterministicPhase5Fallback ||
    deterministicPhase4Fallback ||
    deterministicPhase3Fallback ||
    deterministicPhase2Fallback ||
    deterministicPhase1Fallback ||
    proseOrBubbleText ||
    parsedMessageText ||
    parsedSummary ||
    'I analyzed your request. Review the proposal below to refine or approve it.';
  const formattedCleanText =
    assessmentPhase1Domains.length > 0
      ? formatAssessmentPhase1IndentedChatText(rawCleanText, assessmentPhase1Domains)
      : phase5Report && phase5Report.chapters.length > 0
      ? formatPhase5IndentedChatText(rawCleanText, phase5Report)
      : phase4Report && phase4Report.chapters.length > 0
        ? formatPhase4IndentedChatText(rawCleanText, phase4Report)
        : phase3Report && phase3Report.chapters.length > 0
          ? formatPhase3IndentedChatText(rawCleanText, phase3Report)
          : phase2Units.length > 0
            ? formatPhase2IndentedChatText(rawCleanText, phase2Units)
            : rawCleanText;
  const cleanText = normalizeLooseAuraMessageBubbleText(formattedCleanText);

  const isCompatiblePreviousProposal = Boolean(
    previousProposal &&
      previousProposal.status === 'pending' &&
      previousProposal.stage === snapshot.stage &&
      (!previousProposal.targetId || !snapshot.targetId || previousProposal.targetId === snapshot.targetId),
  );

  const isRefiningProposal = Boolean(
    isCompatiblePreviousProposal &&
      !CANCEL_REFINEMENT_RE.test(String(userPrompt ?? '').trim()),
  );

  if (!parsedIntent) {
    if (isActionableGenerationPrompt(userPrompt) || isRefiningProposal) {
      parsedIntent = snapshot.targetReady ? 'confirm_generation' : 'needs_target';
    } else {
      parsedIntent = 'conversation';
    }
  }

  // Safety guard: never offer a confirm_generation card if the workspace target is not ready.
  if (parsedIntent === 'confirm_generation' && (!snapshot.targetReady || !snapshot.targetId || !isGeneratableStage(snapshot.stage))) {
    parsedIntent = 'needs_target';
  }

  // Phase 1, 2A, 2B, 3, 4, & 5 Outline guard (new & existing outlines): never offer a confirm_generation card while Phase 1..5
  // are presenting domain/subdomain/structure/chapter-content/mapping/segmentation reports.
  const hasAnyPhaseReportInReply =
    phase1Domains.length > 0 ||
    assessmentPhase1Domains.length > 0 ||
    presentPhase1Segments.length > 0 ||
    Boolean(lessonPhase1Report) ||
    Boolean(resourcePhase1Report) ||
    Boolean(resourcePhase2Report) ||
    Boolean(resourcePhase3Report) ||
    Boolean(phase2aReport) ||
    Boolean(phase2bReport) ||
    Boolean(phase3Report) ||
    Boolean(phase4Report) ||
    Boolean(phase5Report) ||
    PHASE_2A_ANALYSIS_PRESENTED_RE.test(cleanText) ||
    PHASE_2B_ANALYSIS_PRESENTED_RE.test(cleanText) ||
    PHASE_3_ANALYSIS_PRESENTED_RE.test(cleanText) ||
    PHASE_4_ANALYSIS_PRESENTED_RE.test(cleanText) ||
    PHASE_5_ANALYSIS_PRESENTED_RE.test(cleanText);

  // Strict Phase Lock for Outline stage: Phase 6 (confirm_generation) is ONLY unlocked when all prerequisites
  // (Phases 1, 2, 3, 4, and 5) are completed AND approved for the focused Unit, and no Phase 1..5 report is being presented.
  const isSurgicalModeTurn = Boolean(
    snapshot.stage === 'Outline' &&
      snapshot.outlineSourceStatus?.hasExistingOutline &&
      snapshot.outlineSourceStatus?.surgicalTargetLevel,
  );
  const isOutlinePhase6Locked =
    snapshot.stage === 'Outline' &&
    !isSurgicalModeTurn &&
    Boolean(
      snapshot.outlineSourceStatus &&
        (!snapshot.outlineSourceStatus.phase1Completed ||
          !snapshot.outlineSourceStatus.phase2ACompleted ||
          !snapshot.outlineSourceStatus.phase2BCompleted ||
          !snapshot.outlineSourceStatus.phase3Completed ||
          !snapshot.outlineSourceStatus.phase4Completed ||
          !snapshot.outlineSourceStatus.phase5Completed),
    );

  if (
    parsedIntent === 'confirm_generation' &&
    snapshot.stage === 'Outline' &&
    (isOutlinePhase6Locked || hasAnyPhaseReportInReply || isPhase6ChatTurn)
  ) {
    parsedIntent = 'conversation';
  }
  const isAssessmentPhase2Locked = Boolean(
    assessmentStatus &&
      !assessmentStatus.surgicalTargetKind &&
      (!assessmentStatus.phase1Completed ||
        isAssessmentMissingQuestionCount ||
        assessmentPhase1Domains.length > 0 ||
        isAssessmentPhase1ChatTurn ||
        isAssessmentPhase2ChatTurn),
  );
  if (
    parsedIntent === 'confirm_generation' &&
    (snapshot.stage === 'Practice' || snapshot.stage === 'Quiz') &&
    isAssessmentPhase2Locked
  ) {
    parsedIntent = 'conversation';
  }
  const isPresentPhase2Locked = Boolean(
    presentStatus &&
      !presentStatus.surgicalTargetKind &&
      (!presentStatus.phase1Completed ||
        isPresentMissingSetup ||
        presentPhase1Segments.length > 0 ||
        isPresentPhase1ChatTurn ||
        isPresentPhase2ChatTurn),
  );
  if (
    parsedIntent === 'confirm_generation' &&
    snapshot.stage === 'Present' &&
    isPresentPhase2Locked
  ) {
    parsedIntent = 'conversation';
  }
  const isLessonPhase2Locked = Boolean(
    lessonStatus &&
      !lessonStatus.surgicalTargetKind &&
      (!lessonStatus.phase1Completed ||
        isLessonMissingSetup ||
        Boolean(lessonPhase1Report) ||
        isLessonPhase1ChatTurn ||
        isLessonPhase2ChatTurn),
  );
  if (
    parsedIntent === 'confirm_generation' &&
    snapshot.stage === 'Lesson' &&
    isLessonPhase2Locked
  ) {
    parsedIntent = 'conversation';
  }
  const isResourcePhase2Locked = Boolean(
    resourceStatus &&
      !resourceStatus.surgicalTargetKind &&
      (!resourceStatus.phase1Completed ||
        !resourceStatus.phase2Completed ||
        !resourceStatus.phase3Completed ||
        Boolean(resourcePhase1Report) ||
        Boolean(resourcePhase2Report) ||
        Boolean(resourcePhase3Report) ||
        isResourcePhase1ChatTurn ||
        isResourcePhase2ChatTurn ||
        isResourcePhase3ChatTurn),
  );
  if (
    parsedIntent === 'confirm_generation' &&
    snapshot.stage === 'Resource' &&
    isResourcePhase2Locked
  ) {
    parsedIntent = 'conversation';
  }

  // Phase 6 Schema Compilation promotion: once Phase 5 is completed and the user triggers Phase 6 Schema Compilation,
  // ensure a confirm_generation proposal card is produced (when targetReady) even if the model returned "conversation".
  if (
    parsedIntent === 'conversation' &&
    snapshot.stage === 'Outline' &&
    snapshot.outlineSourceStatus?.phase5Completed &&
    !isPhase6ChatTurn &&
    !hasAnyPhaseReportInReply &&
    PHASE_6_COMPILE_INTENT_RE.test(String(userPrompt ?? '').trim())
  ) {
    parsedIntent = snapshot.targetReady ? 'confirm_generation' : 'needs_target';
  }

  if (parsedIntent === 'confirm_generation' && snapshot.targetReady && snapshot.targetId && isGeneratableStage(snapshot.stage)) {
    const mergedFallbackPrompt =
      isRefiningProposal && previousProposal?.refinedPrompt
        ? `${previousProposal.refinedPrompt}\n\nRefinement: ${userPrompt.trim()}`
        : userPrompt.trim();
    const summary =
      parsedSummary ||
      deriveActionSummary(
        isRefiningProposal ? `${previousProposal?.summary || ''} (${userPrompt.trim()})` : userPrompt,
        snapshot.stage,
        snapshot.targetLabel,
      );
    const prevAttachmentIdx = previousProposal?.refinedPrompt?.indexOf('--- ATTACHED REFERENCE FILES ---') ?? -1;
    const prevCrossStageIdx = previousProposal?.refinedPrompt?.indexOf('--- CROSS-STAGE REFERENCE CONTEXT ---') ?? -1;
    const prevTrailingIdx =
      prevAttachmentIdx >= 0 && prevCrossStageIdx >= 0
        ? Math.min(prevAttachmentIdx, prevCrossStageIdx)
        : prevAttachmentIdx >= 0
          ? prevAttachmentIdx
          : prevCrossStageIdx;
    const prevTrailingBlock =
      isRefiningProposal && prevTrailingIdx >= 0 && previousProposal?.refinedPrompt
        ? previousProposal.refinedPrompt.slice(prevTrailingIdx)
        : '';
    const baseRefinedPrompt = parsedRefinedPrompt || mergedFallbackPrompt;
    const withTrailingRefinedPrompt =
      prevTrailingBlock &&
      !baseRefinedPrompt.includes('--- ATTACHED REFERENCE FILES ---') &&
      !baseRefinedPrompt.includes('--- CROSS-STAGE REFERENCE CONTEXT ---')
        ? `${baseRefinedPrompt.trim()}\n\n${prevTrailingBlock}`
        : baseRefinedPrompt;
    const phase6ContextMarker = '--- CONFIRMED OUTLINE PHASES 1–5 CURRICULUM CONTEXT ---';
    const outlinePhaseSummary =
      snapshot.stage === 'Outline' ? snapshot.outlineSourceStatus?.focusedDomainSummary?.trim() : '';
    const refinedPrompt =
      outlinePhaseSummary && !withTrailingRefinedPrompt.includes(phase6ContextMarker)
        ? `${withTrailingRefinedPrompt.trim()}\n\n${phase6ContextMarker}\n${outlinePhaseSummary}`
        : withTrailingRefinedPrompt;
    const proposal = normalizeStructuredProposal(
      parsedProposalRaw,
      summary,
      cleanText,
      snapshot,
      userPrompt,
      isRefiningProposal ? previousProposal : null,
    );
    return {
      text: cleanText,
      intent: 'confirm_generation',
      confirmAction: {
        id: `confirm-${Date.now()}`,
        stage: snapshot.stage,
        targetId: snapshot.targetId,
        targetLabel: snapshot.targetLabel,
        ...(snapshot.chapterId ? { chapterId: snapshot.chapterId } : {}),
        chapterTitle: snapshot.chapterTitle || snapshot.subjectName || snapshot.stage,
        summary,
        refinedPrompt,
        model,
        parts: snapshot.parts,
        segments: snapshot.segments,
        proposal,
        status: 'pending',
      },
      ...(phase1Domains.length > 0 ? { phase1Domains } : {}),
      ...(phase2aReport ? { phase2aReport } : {}),
      ...(phase2bReport ? { phase2bReport } : {}),
      ...(phase2Units.length > 0 ? { phase2Units } : {}),
      ...(phase3Report ? { phase3Report } : {}),
      ...(phase4Report ? { phase4Report } : {}),
      ...(phase5Report ? { phase5Report } : {}),
      ...(assessmentPhase1Domains.length > 0 ? { assessmentPhase1Domains } : {}),
      ...(presentPhase1Segments.length > 0 ? { presentPhase1Segments } : {}),
      ...(lessonPhase1Report ? { lessonPhase1Report } : {}),
      ...(resourcePhase1Report ? { resourcePhase1Report } : {}),
      ...(resourcePhase2Report ? { resourcePhase2Report } : {}),
      ...(resourcePhase3Report ? { resourcePhase3Report } : {}),
    };
  }

  if (parsedIntent === 'needs_target') {
    const choices: { id: string; label: string; hint?: string }[] = [];
    if (
      snapshot.stage === 'Resource' ||
      snapshot.stage === 'Practice' ||
      snapshot.stage === 'Quiz' ||
      snapshot.stage === 'Lesson' ||
      snapshot.stage === 'Present'
    ) {
      if (!snapshot.chapterTitle || snapshot.chapterTitle === snapshot.subjectName) {
        choices.push({ id: 'pickChapter', label: 'Select Chapter' });
      } else if ((snapshot.stage === 'Lesson' || snapshot.stage === 'Present') && snapshot.parts.length === 0) {
        choices.push({ id: 'pickPart', label: 'Select Part' });
      }
    }
    const structuredNeedsTargetText = formatDeterministicNeedsTargetBubble(
      snapshot,
      choices,
      cleanText,
    );
    return {
      text: structuredNeedsTargetText,
      intent: 'needs_target',
      ...(choices.length > 0 ? { missingTargetChoices: choices } : {}),
      ...(phase1Domains.length > 0 ? { phase1Domains } : {}),
      ...(phase2aReport ? { phase2aReport } : {}),
      ...(phase2bReport ? { phase2bReport } : {}),
      ...(phase2Units.length > 0 ? { phase2Units } : {}),
      ...(phase3Report ? { phase3Report } : {}),
      ...(phase4Report ? { phase4Report } : {}),
      ...(phase5Report ? { phase5Report } : {}),
      ...(assessmentPhase1Domains.length > 0 ? { assessmentPhase1Domains } : {}),
      ...(presentPhase1Segments.length > 0 ? { presentPhase1Segments } : {}),
      ...(lessonPhase1Report ? { lessonPhase1Report } : {}),
      ...(resourcePhase1Report ? { resourcePhase1Report } : {}),
      ...(resourcePhase2Report ? { resourcePhase2Report } : {}),
      ...(resourcePhase3Report ? { resourcePhase3Report } : {}),
    };
  }

  const outlineGateForInlineInput =
    snapshot.stage === 'Outline' &&
    outlineStatus &&
    !outlineStatus.phase1Completed &&
    !outlineStatus.surgicalTargetLevel &&
    phase1Domains.length === 0
      ? checkPhase1PreconditionGate(outlineStatus)
      : { blocked: false as const, gateId: null };

  const derivedInlineInputPrompt: EngineInlineInputPrompt | undefined =
    isLessonMissingSetup
      ? {
          kind: 'lesson_setup',
          ...(lessonStatus?.partId ? { partId: lessonStatus.partId } : {}),
          ...(lessonStatus?.partTitle ? { partTitle: lessonStatus.partTitle } : {}),
          ...(effectiveLessonLanguage ? { defaultLanguage: effectiveLessonLanguage } : {}),
          ...(lessonStatus?.uploadedVideos?.length
            ? { uploadedVideos: lessonStatus.uploadedVideos }
            : {}),
          status: 'pending',
        }
      : isPresentMissingSetup
      ? {
          kind: 'present_setup',
          ...(presentStatus?.partTitle ? { partTitle: presentStatus.partTitle } : {}),
          ...(effectivePresentLanguage ? { defaultLanguage: effectivePresentLanguage } : {}),
          status: 'pending',
        }
      : isAssessmentMissingQuestionCount
      ? {
          kind: 'question_count',
          stage: assessmentStageLabel,
          ...(snapshot.chapterTitle ? { chapterTitle: snapshot.chapterTitle } : {}),
          ...(effectiveAssessmentLanguage ? { defaultLanguage: effectiveAssessmentLanguage } : {}),
          status: 'pending',
        }
      : outlineGateForInlineInput.blocked &&
          outlineGateForInlineInput.gateId === 'unapproved_source_doc'
        ? {
            kind: 'source_doc_permission',
            ...(outlineStatus?.sourceDocNames?.length
              ? { sourceDocNames: outlineStatus.sourceDocNames }
              : {}),
            status: 'pending',
          }
        : outlineGateForInlineInput.blocked &&
            outlineGateForInlineInput.gateId === 'missing_syllabus'
          ? {
              kind: 'syllabus_upload',
              status: 'pending',
            }
          : outlineGateForInlineInput.blocked &&
              outlineGateForInlineInput.gateId === 'no_textbook_docs'
            ? {
                kind: 'textbook_upload',
                status: 'pending',
              }
            : undefined;

  return {
    text: cleanText,
    intent: 'conversation',
    ...(derivedInlineInputPrompt ? { inlineInputPrompt: derivedInlineInputPrompt } : {}),
    ...(phase1Domains.length > 0 ? { phase1Domains } : {}),
    ...(phase2aReport ? { phase2aReport } : {}),
    ...(phase2bReport ? { phase2bReport } : {}),
    ...(phase2Units.length > 0 ? { phase2Units } : {}),
    ...(phase3Report ? { phase3Report } : {}),
    ...(phase4Report ? { phase4Report } : {}),
    ...(phase5Report ? { phase5Report } : {}),
    ...(assessmentPhase1Domains.length > 0 ? { assessmentPhase1Domains } : {}),
    ...(presentPhase1Segments.length > 0 ? { presentPhase1Segments } : {}),
    ...(lessonPhase1Report ? { lessonPhase1Report } : {}),
    ...(resourcePhase1Report ? { resourcePhase1Report } : {}),
    ...(resourcePhase2Report ? { resourcePhase2Report } : {}),
    ...(resourcePhase3Report ? { resourcePhase3Report } : {}),
  };
}

export type OutlineReportFeedbackTarget =
  | {
      phase: 'resource-1';
      chapterId: string;
      chapterTitle: string;
      report: EngineResourcePhase1Report;
    }
  | {
      phase: 'resource-2';
      chapterId: string;
      chapterTitle: string;
      report: EngineResourcePhase2Report;
    }
  | {
      phase: 'resource-3';
      chapterId: string;
      chapterTitle: string;
      report: EngineResourcePhase3Report;
    }
  | {
      phase: 'lesson-1';
      partId: string;
      partTitle: string;
      report: EngineLessonPhase1Report;
    }
  | {
      phase: 'present-1';
      segmentId: string;
      segmentTitle: string;
      segment: EnginePresentPhase1SegmentReport;
      allSegments: EnginePresentPhase1SegmentReport[];
    }
  | {
      phase: 'assessment-1';
      stage: 'Practice' | 'Quiz';
      domainId: string;
      domainTitle: string;
      domain: EngineAssessmentPhase1DomainReport;
      allDomains: EngineAssessmentPhase1DomainReport[];
    }
  | {
      phase: 1;
      domainId: string;
      domainTitle: string;
      domain: EngineOutlinePhase1DomainReport;
      allDomains: EngineOutlinePhase1DomainReport[];
    }
  | {
      phase: '2a';
      domainId: string;
      domainTitle: string;
      report: EngineOutlinePhase2AReport;
    }
  | {
      phase: 2;
      unitId: string;
      unitTitle: string;
      domainId?: string;
      domainTitle?: string;
      report: EngineOutlinePhase2BReport;
      allUnits?: EngineOutlinePhase2BReport[];
    }
  | {
      phase: 3;
      unitId: string;
      unitTitle: string;
      report: EngineOutlinePhase3Report;
    }
  | {
      phase: 4;
      unitId: string;
      unitTitle: string;
      focusedTopicKey?: string | null;
      report: EngineOutlinePhase4Report;
    }
  | {
      phase: 5;
      unitId: string;
      unitTitle: string;
      focusedTopicKey?: string | null;
      report: EngineOutlinePhase5Report;
    };

export function formatOutlineReportFeedbackChatPrompt(
  target: OutlineReportFeedbackTarget,
): string {
  if (target.phase === 'resource-1') {
    return `Please describe the edit to be made in **Phase 1: Chapter Resource Blueprint — ${target.chapterTitle}**.`;
  }
  if (target.phase === 'resource-2') {
    return `Please describe the edit to be made in **Phase 2: Base Knowledge Blueprint — ${target.chapterTitle}**.`;
  }
  if (target.phase === 'resource-3') {
    return `Please describe the edit to be made in **Phase 3: Step-by-Step Blueprint — ${target.chapterTitle}**.`;
  }
  if (target.phase === 'lesson-1') {
    return `Please describe the edit to be made in **Phase 1: Lesson Blueprint — ${target.partTitle}**.`;
  }
  if (target.phase === 'present-1') {
    return `Please describe the edit to be made in **Phase 1: Present Storyboard — ${target.segmentTitle}**.`;
  }
  if (target.phase === 'assessment-1') {
    return `Please describe the edit to be made in **Phase 1: Examinable Domains (${target.stage}) — ${target.domainTitle}**.`;
  }
  if (target.phase === 1) {
    return `Please describe the edit to be made in **Phase 1: Domain Alignment — ${target.domainTitle}**.`;
  }
  if (target.phase === '2a') {
    return `Please describe the edit to be made in **Phase 2A: Subdomains — ${target.domainTitle}**.`;
  }
  if (target.phase === 2) {
    return `Please describe the edit to be made in **Phase 2: Course Structure — ${target.unitTitle}**.`;
  }
  if (target.phase === 3) {
    return `Please describe the edit to be made in **Phase 3: Chapter Contents — ${target.unitTitle}**.`;
  }
  if (target.phase === 4) {
    let topicSuffix = '';
    if (target.focusedTopicKey) {
      const [cIdxStr, tIdxStr] = target.focusedTopicKey.split(':');
      const cIdx = Number(cIdxStr);
      const tIdx = Number(tIdxStr);
      const tp = target.report.chapters[cIdx]?.topics[tIdx];
      if (tp) {
        topicSuffix = ` (Topic ${cIdx + 1}.${tIdx + 1}: ${tp.title})`;
      }
    }
    return `Please describe the edit to be made in **Phase 4: Mapping Contents — ${target.unitTitle}${topicSuffix}**.`;
  }
  let topicSuffix = '';
  if (target.focusedTopicKey) {
    const [cIdxStr, tIdxStr] = target.focusedTopicKey.split(':');
    const cIdx = Number(cIdxStr);
    const tIdx = Number(tIdxStr);
    const tp = target.report.chapters[cIdx]?.topics[tIdx];
    if (tp) {
      topicSuffix = ` (Topic ${cIdx + 1}.${tIdx + 1}: ${tp.title})`;
    }
  }
  return `Please describe the edit to be made in **Phase 5: Segmentation — ${target.unitTitle}${topicSuffix}**.`;
}

export function buildOutlineReportFeedbackInlinePrompt(
  target: OutlineReportFeedbackTarget,
): Extract<EngineInlineInputPrompt, { kind: 'report_feedback' }> {
  if (target.phase === 'resource-1') {
    return {
      kind: 'report_feedback',
      stage: 'Resource',
      reportTitle: 'Phase 1: Chapter Resource Blueprint',
      targetTitle: target.chapterTitle,
      feedbackPhase: 'resource-1',
      targetId: target.chapterId,
      status: 'pending',
    };
  }
  if (target.phase === 'resource-2') {
    return {
      kind: 'report_feedback',
      stage: 'Resource',
      reportTitle: 'Phase 2: Base Knowledge Blueprint',
      targetTitle: target.chapterTitle,
      feedbackPhase: 'resource-2',
      targetId: target.chapterId,
      status: 'pending',
    };
  }
  if (target.phase === 'resource-3') {
    return {
      kind: 'report_feedback',
      stage: 'Resource',
      reportTitle: 'Phase 3: Step-by-Step Blueprint',
      targetTitle: target.chapterTitle,
      feedbackPhase: 'resource-3',
      targetId: target.chapterId,
      status: 'pending',
    };
  }
  if (target.phase === 'lesson-1') {
    return {
      kind: 'report_feedback',
      stage: 'Lesson',
      reportTitle: 'Phase 1: Lesson Blueprint',
      targetTitle: target.partTitle,
      feedbackPhase: 'lesson-1',
      targetId: target.partId,
      status: 'pending',
    };
  }
  if (target.phase === 'present-1') {
    return {
      kind: 'report_feedback',
      stage: 'Present',
      reportTitle: 'Phase 1: Present Storyboard',
      targetTitle: target.segmentTitle,
      feedbackPhase: 'present-1',
      targetId: target.segmentId,
      status: 'pending',
    };
  }
  if (target.phase === 'assessment-1') {
    return {
      kind: 'report_feedback',
      stage: target.stage,
      reportTitle: 'Phase 1: Examinable Domains',
      targetTitle: target.domainTitle,
      feedbackPhase: 'assessment-1',
      targetId: target.domainId,
      status: 'pending',
    };
  }
  if (target.phase === 1) {
    return {
      kind: 'report_feedback',
      stage: 'Outline',
      reportTitle: 'Phase 1: Domain Alignment',
      targetTitle: target.domainTitle,
      feedbackPhase: 1,
      targetId: target.domainId,
      status: 'pending',
    };
  }
  if (target.phase === '2a') {
    return {
      kind: 'report_feedback',
      stage: 'Outline',
      reportTitle: 'Phase 2A: Subdomains',
      targetTitle: target.domainTitle,
      feedbackPhase: '2a',
      targetId: target.domainId,
      status: 'pending',
    };
  }
  if (target.phase === 2) {
    return {
      kind: 'report_feedback',
      stage: 'Outline',
      reportTitle: 'Phase 2: Course Structure',
      targetTitle: target.unitTitle,
      unitTitle: target.unitTitle,
      feedbackPhase: 2,
      targetId: target.unitId,
      status: 'pending',
    };
  }
  if (target.phase === 3) {
    return {
      kind: 'report_feedback',
      stage: 'Outline',
      reportTitle: 'Phase 3: Chapter Contents',
      targetTitle: target.unitTitle,
      unitTitle: target.unitTitle,
      feedbackPhase: 3,
      targetId: target.unitId,
      status: 'pending',
    };
  }
  const resolveFocusedTopicLabel = (
    chapters: ReadonlyArray<{ topics: ReadonlyArray<{ title: string }> }>,
    focusedTopicKey?: string | null,
  ): string | null => {
    if (!focusedTopicKey) return null;
    const [cIdxStr, tIdxStr] = focusedTopicKey.split(':');
    const cIdx = Number(cIdxStr);
    const tIdx = Number(tIdxStr);
    const tp = chapters[cIdx]?.topics[tIdx];
    return tp ? `Topic ${cIdx + 1}.${tIdx + 1}: ${tp.title}` : null;
  };
  if (target.phase === 4) {
    const focusedTopicLabel = resolveFocusedTopicLabel(
      target.report.chapters,
      target.focusedTopicKey,
    );
    return {
      kind: 'report_feedback',
      stage: 'Outline',
      reportTitle: 'Phase 4: Mapping Contents',
      targetTitle: focusedTopicLabel || target.unitTitle,
      unitTitle: target.unitTitle,
      feedbackPhase: 4,
      targetId: target.unitId,
      ...(target.focusedTopicKey ? { focusedTopicKey: target.focusedTopicKey } : {}),
      status: 'pending',
    };
  }
  const focusedTopicLabel = resolveFocusedTopicLabel(
    target.report.chapters,
    target.focusedTopicKey,
  );
  return {
    kind: 'report_feedback',
    stage: 'Outline',
    reportTitle: 'Phase 5: Segmentation',
    targetTitle: focusedTopicLabel || target.unitTitle,
    unitTitle: target.unitTitle,
    feedbackPhase: 5,
    targetId: target.unitId,
    ...(target.focusedTopicKey ? { focusedTopicKey: target.focusedTopicKey } : {}),
    status: 'pending',
  };
}

export function synthesizePhase3ReportFromPhase4Report(
  report: EngineOutlinePhase4Report,
): EngineOutlinePhase3Report {
  return {
    unitId: report.unitId,
    unitTitle: report.unitTitle,
    ...(report.isExistingUnit ? { isExistingUnit: true } : {}),
    summary: report.summary ?? [],
    chapters: report.chapters.map(ch => ({
      id: ch.id,
      chapter: ch.chapter,
      ...(ch.existingChapterId ? { existingChapterId: ch.existingChapterId } : {}),
      description: ch.summary || `Covers ${ch.chapter}.`,
      ...(ch.summary ? { summary: ch.summary } : {}),
      ...(ch.sections ? { sections: ch.sections } : {}),
      objectives: [
        `You will be able to identify core concepts in ${ch.chapter}.`,
        `You will be able to explain key relationships in ${ch.chapter}.`,
        `You will be able to apply ${ch.chapter} principles to problems.`,
        `You will be able to evaluate scenarios involving ${ch.chapter}.`,
      ],
      prerequisites: [`I know foundational concepts leading into ${ch.chapter}.`],
      topics: ch.topics.map(tp => {
        const coords = Array.from(
          new Set(tp.headers.flatMap(h => h.coordinates ?? (h.id ? [h.id] : [])).filter(Boolean)),
        );
        return {
          id: tp.id,
          title: tp.title,
          ...(tp.existingTopicId ? { existingTopicId: tp.existingTopicId } : {}),
          sourceType: tp.headers[0]?.sourceType ?? 'textbook',
          ...(coords.length > 0 ? { coordinates: coords } : {}),
          ...(tp.alignedObjectives?.length ? { alignedObjectives: tp.alignedObjectives } : {}),
          ...(tp.summary ? { scopeNote: tp.summary } : {}),
        };
      }),
    })),
  };
}

export function synthesizePhase4ReportFromPhase5Report(
  report: EngineOutlinePhase5Report,
): EngineOutlinePhase4Report {
  return {
    unitId: report.unitId,
    unitTitle: report.unitTitle,
    ...(report.isExistingUnit ? { isExistingUnit: true } : {}),
    summary: report.summary ?? [],
    chapters: report.chapters.map((ch, cIdx) => ({
      id: ch.id,
      chapter: ch.chapter,
      ...(ch.existingChapterId ? { existingChapterId: ch.existingChapterId } : {}),
      topics: ch.topics.map((tp, tIdx) => ({
        id: tp.id,
        title: tp.title,
        ...(tp.existingTopicId ? { existingTopicId: tp.existingTopicId } : {}),
        ...(tp.alignedObjectives?.length ? { alignedObjectives: tp.alignedObjectives } : {}),
        headers: tp.segments.map((seg, sIdx) => ({
          id: seg.sourceHeaderIds?.[0] || `synth:${cIdx + 1}-${tIdx + 1}-${sIdx + 1}`,
          title: seg.title,
          sourceType: seg.sourceHeaderIds?.length ? 'upgrade' as const : 'synthesized' as const,
          ...(seg.sourceHeaderIds?.length ? { coordinates: seg.sourceHeaderIds } : {}),
          content: seg.content,
          comment: seg.comment,
          hasAllFiveParts: false,
        })),
        plannedSegments: tp.segments.map(seg => ({
          id: seg.id,
          title: seg.title,
          ...(seg.existingSegmentId ? { existingSegmentId: seg.existingSegmentId } : {}),
          ...(seg.sourceHeaderIds?.length ? { sourceHeaderIds: seg.sourceHeaderIds } : {}),
          analysis: seg.analysis || seg.summary || `Covers "${seg.title}".`,
        })),
      })),
    })),
  };
}

/**
 * Guarantees that an edit submitted via the Report Feedback button modifies ONLY the targeted report
 * (`domainId` / `unitId` / `focusedTopicKey`) and leaves all sibling domains, units, chapters, topics,
 * and other phases 100% untouched.
 */
export function applyIsolatedOutlineReportFeedbackUpdate(
  target: OutlineReportFeedbackTarget,
  analyzed: Partial<ParsedAnalyzedChatReply>,
): {
  presentPhase1Segment?: EnginePresentPhase1SegmentReport;
  presentPhase1AllSegments?: EnginePresentPhase1SegmentReport[];
  assessmentPhase1Domain?: EngineAssessmentPhase1DomainReport;
  assessmentPhase1AllDomains?: EngineAssessmentPhase1DomainReport[];
  phase1Domain?: EngineOutlinePhase1DomainReport;
  phase1AllDomains?: EngineOutlinePhase1DomainReport[];
  phase2aReport?: EngineOutlinePhase2AReport;
  phase2bReport?: EngineOutlinePhase2BReport;
  phase2AllUnits?: EngineOutlinePhase2BReport[];
  phase3Report?: EngineOutlinePhase3Report;
  phase4Report?: EngineOutlinePhase4Report;
  phase5Report?: EngineOutlinePhase5Report;
  lessonPhase1Report?: EngineLessonPhase1Report;
  resourcePhase1Report?: EngineResourcePhase1Report;
  resourcePhase2Report?: EngineResourcePhase2Report;
  resourcePhase3Report?: EngineResourcePhase3Report;
} {
  if (target.phase === 'resource-1') {
    const updated: EngineResourcePhase1Report = analyzed.resourcePhase1Report
      ? {
          ...analyzed.resourcePhase1Report,
          id: target.report.id,
          chapterId: target.report.chapterId,
          chapterTitle: target.report.chapterTitle,
          title: target.report.title,
        }
      : target.report;
    return { resourcePhase1Report: updated };
  }
  if (target.phase === 'resource-2') {
    const updated: EngineResourcePhase2Report = analyzed.resourcePhase2Report
      ? {
          ...analyzed.resourcePhase2Report,
          id: target.report.id,
          chapterId: target.report.chapterId,
          chapterTitle: target.report.chapterTitle,
          title: target.report.title,
        }
      : target.report;
    return { resourcePhase2Report: updated };
  }
  if (target.phase === 'resource-3') {
    const priorImages = target.report.imageStepwiseTopics;
    const updated: EngineResourcePhase3Report = analyzed.resourcePhase3Report
      ? {
          ...analyzed.resourcePhase3Report,
          id: target.report.id,
          chapterId: target.report.chapterId,
          chapterTitle: target.report.chapterTitle,
          selectedCartridge: target.report.selectedCartridge,
          ...(priorImages ? { imageStepwiseTopics: priorImages } : {}),
        }
      : target.report;
    return { resourcePhase3Report: updated };
  }
  if (target.phase === 'lesson-1') {
    const priorVideos = target.report.uploadedVideos ?? [];
    const priorPlans = target.report.videoPlans ?? [];
    const updated: EngineLessonPhase1Report = analyzed.lessonPhase1Report
      ? {
          ...analyzed.lessonPhase1Report,
          id: target.report.id,
          partId: target.report.partId,
          partTitle: target.report.partTitle,
          chapterTitle: target.report.chapterTitle,
          title: target.report.title,
          ...(target.report.chapterId ? { chapterId: target.report.chapterId } : {}),
          videoPlans: analyzed.lessonPhase1Report.videoPlans.map((vp, idx) => {
            const prevPlan = priorPlans.find(p => p.id === vp.id) ?? priorPlans[idx];
            const prevVid = priorVideos.find(v => v.id === vp.id) ?? priorVideos[idx];
            return {
              ...vp,
              fileUrl: vp.fileUrl || prevVid?.fileUrl || prevPlan?.fileUrl || '',
              url: vp.url || prevVid?.url || prevPlan?.url || '',
              transcript: vp.transcript || prevVid?.transcript || prevPlan?.transcript || '',
            };
          }),
          ...(analyzed.lessonPhase1Report.uploadedVideos?.length
            ? {
                uploadedVideos: analyzed.lessonPhase1Report.uploadedVideos.map((v, idx) => {
                  const prevVid = priorVideos.find(p => p.id === v.id) ?? priorVideos[idx];
                  return {
                    ...v,
                    fileUrl: v.fileUrl || prevVid?.fileUrl || '',
                    url: v.url || prevVid?.url || '',
                    transcript: v.transcript || prevVid?.transcript || '',
                  };
                }),
              }
            : priorVideos.length > 0
              ? { uploadedVideos: priorVideos }
              : {}),
        }
      : target.report;
    return { lessonPhase1Report: updated };
  }
  if (target.phase === 'present-1') {
    const incoming = analyzed.presentPhase1Segments ?? [];
    const mergedSingle =
      incoming.length > 0
        ? mergeEditedPresentPhase1Segments(
            [target.segment],
            incoming,
            target.segmentId,
            target.segmentTitle,
          )[0] ?? target.segment
        : target.segment;
    const isolatedSegment: EnginePresentPhase1SegmentReport = {
      ...mergedSingle,
      id: target.segment.id,
      title: target.segment.title,
      partTitle: target.segment.partTitle,
      chapterTitle: target.segment.chapterTitle,
      ...(target.segment.partId ? { partId: target.segment.partId } : {}),
      ...(target.segment.chapterId ? { chapterId: target.segment.chapterId } : {}),
    };
    const baseAll = target.allSegments.length > 0 ? target.allSegments : [target.segment];
    const normTarget = normalizeOutlineTitle(target.segmentTitle);
    const isolatedAll = baseAll.map(seg =>
      seg.id === target.segmentId || normalizeOutlineTitle(seg.title) === normTarget
        ? isolatedSegment
        : seg,
    );
    return {
      presentPhase1Segment: isolatedSegment,
      presentPhase1AllSegments: isolatedAll,
    };
  }
  if (target.phase === 'assessment-1') {
    const incoming = analyzed.assessmentPhase1Domains ?? [];
    const mergedSingle =
      incoming.length > 0
        ? mergeEditedAssessmentPhase1Domains(
            [target.domain],
            incoming,
            target.domainId,
            target.domainTitle,
          )[0] ?? target.domain
        : target.domain;
    const isolatedDomain: EngineAssessmentPhase1DomainReport = {
      ...mergedSingle,
      id: target.domain.id,
      stage: target.stage,
      chapterTitle: target.domain.chapterTitle,
      ...(target.domain.chapterId ? { chapterId: target.domain.chapterId } : {}),
    };
    const baseAll = target.allDomains.length > 0 ? target.allDomains : [target.domain];
    const normTargetTitle = normalizeOutlineTitle(target.domainTitle);
    const isolatedAll = baseAll.map(dom =>
      dom.id === target.domainId || normalizeOutlineTitle(dom.title) === normTargetTitle
        ? isolatedDomain
        : dom,
    );
    return {
      assessmentPhase1Domain: isolatedDomain,
      assessmentPhase1AllDomains: isolatedAll,
    };
  }

  if (target.phase === 1) {
    const incoming = analyzed.phase1Domains ?? [];
    const mergedSingle =
      incoming.length > 0
        ? mergeEditedPhase1Domains([target.domain], incoming, target.domainId, target.domainTitle)[0] ??
          target.domain
        : target.domain;
    const isolatedDomain: EngineOutlinePhase1DomainReport = {
      ...mergedSingle,
      id: target.domain.id,
      ...(target.domain.unitId ? { unitId: target.domain.unitId } : {}),
      isExistingUnit: target.domain.isExistingUnit,
    };
    const baseAll = target.allDomains.length > 0 ? target.allDomains : [target.domain];
    const normTargetTitle = normalizeOutlineTitle(target.domainTitle);
    const isolatedAll = baseAll.map(dom =>
      dom.id === target.domainId || normalizeOutlineTitle(dom.title) === normTargetTitle
        ? isolatedDomain
        : dom,
    );
    return {
      phase1Domain: isolatedDomain,
      phase1AllDomains: isolatedAll,
    };
  }

  if (target.phase === '2a') {
    const incoming = analyzed.phase2aReport;
    const isolated2A: EngineOutlinePhase2AReport = incoming
      ? {
          ...incoming,
          domainId: target.domainId,
          domainTitle: target.domainTitle,
        }
      : target.report;
    return { phase2aReport: isolated2A };
  }

  if (target.phase === 2) {
    const incomingUnits =
      analyzed.phase2Units && analyzed.phase2Units.length > 0
        ? analyzed.phase2Units
        : analyzed.phase2bReport
          ? [analyzed.phase2bReport]
          : [];
    const mergedSingle =
      incomingUnits.length > 0
        ? mergeEditedPhase2Units([target.report], incomingUnits, target.unitId, target.unitTitle)[0] ??
          target.report
        : target.report;
    const isolatedUnit: EngineOutlinePhase2BReport = {
      ...mergedSingle,
      unitId: target.unitId,
      ...(target.domainId || target.report.domainId
        ? { domainId: target.domainId ?? target.report.domainId }
        : {}),
      ...(target.domainTitle || target.report.domainTitle
        ? { domainTitle: target.domainTitle ?? target.report.domainTitle }
        : {}),
    };
    const baseUnits =
      target.allUnits && target.allUnits.length > 0 ? target.allUnits : [target.report];
    const normTargetTitle = normalizeOutlineTitle(target.unitTitle);
    const isolatedAllUnits = baseUnits.map(u =>
      u.unitId === target.unitId || normalizeOutlineTitle(u.unitTitle) === normTargetTitle
        ? isolatedUnit
        : u,
    );
    return {
      phase2bReport: isolatedUnit,
      phase2AllUnits: isolatedAllUnits,
    };
  }

  if (target.phase === 3) {
    const incoming = analyzed.phase3Report;
    const merged = incoming ? mergeEditedPhase3Report(target.report, incoming) : target.report;
    const isolated3: EngineOutlinePhase3Report = {
      ...(merged ?? target.report),
      unitId: target.unitId,
    };
    return { phase3Report: isolated3 };
  }

  if (target.phase === 4) {
    const incoming = analyzed.phase4Report;
    const merged = incoming ? mergeEditedPhase4Report(target.report, incoming) : target.report;
    const baseMerged = merged ?? target.report;
    if (target.focusedTopicKey) {
      const [cIdxStr, tIdxStr] = target.focusedTopicKey.split(':');
      const focusCIdx = Number(cIdxStr);
      const focusTIdx = Number(tIdxStr);
      if (Number.isInteger(focusCIdx) && Number.isInteger(focusTIdx)) {
        return {
          phase4Report: {
            ...target.report,
            summary: baseMerged.summary ?? target.report.summary,
            chapters: target.report.chapters.map((origCh, cIdx) => {
              if (cIdx !== focusCIdx) return origCh;
              const updatedCh = baseMerged.chapters[cIdx] ?? baseMerged.chapters[0];
              return {
                ...origCh,
                topics: origCh.topics.map((origTp, tIdx) => {
                  if (tIdx !== focusTIdx) return origTp;
                  return (
                    updatedCh?.topics[tIdx] ??
                    updatedCh?.topics.find(t => t.id === origTp.id) ??
                    updatedCh?.topics[0] ??
                    origTp
                  );
                }),
              };
            }),
          },
        };
      }
    }
    return {
      phase4Report: {
        ...baseMerged,
        unitId: target.unitId,
      },
    };
  }

  const incoming = analyzed.phase5Report;
  const merged = incoming ? mergeEditedPhase5Report(target.report, incoming) : target.report;
  const baseMerged = merged ?? target.report;
  if (target.focusedTopicKey) {
    const [cIdxStr, tIdxStr] = target.focusedTopicKey.split(':');
    const focusCIdx = Number(cIdxStr);
    const focusTIdx = Number(tIdxStr);
    if (Number.isInteger(focusCIdx) && Number.isInteger(focusTIdx)) {
      return {
        phase5Report: {
          ...target.report,
          summary: baseMerged.summary ?? target.report.summary,
          chapters: target.report.chapters.map((origCh, cIdx) => {
            if (cIdx !== focusCIdx) return origCh;
            const updatedCh = baseMerged.chapters[cIdx] ?? baseMerged.chapters[0];
            return {
              ...origCh,
              topics: origCh.topics.map((origTp, tIdx) => {
                if (tIdx !== focusTIdx) return origTp;
                return (
                  updatedCh?.topics[tIdx] ??
                  updatedCh?.topics.find(t => t.id === origTp.id) ??
                  updatedCh?.topics[0] ??
                  origTp
                );
              }),
            };
          }),
        },
      };
    }
  }
  return {
    phase5Report: {
      ...baseMerged,
      unitId: target.unitId,
    },
  };
}
