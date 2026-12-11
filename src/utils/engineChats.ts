import { workspaceSettingKey, workspaceTitle } from './engineWorkspaces';
import type {
  EngineConfirmGenerationAction,
  EngineOutlinePhase1DomainReport,
  EngineOutlinePhase2AReport,
  EngineOutlinePhase2BReport,
  EngineOutlinePhase3Report,
  EngineOutlinePhase4Report,
  EngineOutlinePhase5Report,
} from './engineRequestHandler';
import type {
  EngineAssessmentPhase1DomainReport,
  EngineAssessmentQuestionSample,
} from './AssessmentPrompts/Framework/shared';
import type { EnginePresentPhase1SegmentReport } from './PresentPrompts/Framework/shared';
import type { EngineLessonPhase1Report } from './LessonPrompts/Framework/shared';
import type {
  EngineResourcePhase1Report,
  EngineResourcePhase2Report,
} from './ResourcePrompts/Framework/shared';
import type { EngineResourceBaseKnowledgeTodoState } from './ResourcePrompts/BaseKnowledgeMode';
import type {
  EngineResourcePhase3Report,
  EngineResourcePhase3TodoState,
} from './ResourcePrompts/Phase3Mode';
import {
  sanitizeImageStepwiseTopicsForStorage,
  sanitizeLegacyTopicImagesForStorage,
  type EngineResourceImageStepwiseTopicInput,
  type EngineResourceLegacyTopicImage,
} from './resourceStepImageComposite';
import type { EngineResourceCartridge } from './engineContextSnapshot';
import {
  sanitizeLessonGenerationMetaForStorage,
  sanitizeLessonUploadedVideosForStorage,
  sanitizePresentSegmentMetaForStorage,
  sanitizePresentUploadedEmbedsForStorage,
  sanitizePresentUploadedImagesForStorage,
  sanitizePresentUploadedVideosForStorage,
  type EngineLessonUploadedVideo,
  type EnginePresentUploadedEmbed,
  type EnginePresentUploadedImage,
  type EnginePresentUploadedVideo,
} from './presentImageGridComposite';
import type { EngineGeneratedResultCard } from './engineResponseHandler';
import type { EngineDiagnosticInfo } from './engineChatTransport';
import { normalizeLooseAuraMessageBubbleText } from './OutlinePrompts/Framework/shared';

export type EngineChatStage =
  | 'Chat'
  | 'Source'
  | 'Outline'
  | 'Resource'
  | 'Practice'
  | 'Quiz'
  | 'Present'
  | 'Lesson';

export const ENGINE_CHAT_STAGES: readonly EngineChatStage[] = [
  'Chat',
  'Source',
  'Outline',
  'Resource',
  'Practice',
  'Quiz',
  'Present',
  'Lesson',
] as const;

export async function detachOutlineWorkflowsFromChat(
  client: any,
  chatId: string,
): Promise<void> {
  if (!client?.from || !isUuid(chatId)) return;
  // ON DELETE SET NULL also runs the workflow revision trigger. Detach explicitly
  // with the required revision increment so chat deletion cannot violate it.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data, error } = await client
      .from('Aura_OutlineWorkflows')
      .select('id, revision')
      .eq('chat_id', chatId);
    if (error) throw new Error(error.message || 'Could not detach Outline workflow from chat.');
    const rows = Array.isArray(data) ? data : [];
    if (rows.length === 0) return;
    let retry = false;
    for (const row of rows) {
      const revision = Number(row?.revision);
      if (!isUuid(row?.id) || !Number.isInteger(revision) || revision < 1) {
        throw new Error('Outline workflow revision is invalid. Refresh and try again.');
      }
      const { error: updateError } = await client
        .from('Aura_OutlineWorkflows')
        .update({ chat_id: null, revision: revision + 1 })
        .eq('id', row.id)
        .eq('revision', revision);
      if (updateError) {
        if (attempt < 2) {
          retry = true;
          break;
        }
        throw new Error(updateError.message || 'Could not detach Outline workflow from chat.');
      }
    }
    if (!retry) return;
  }
}

export async function detachAuraForgeWorkflowsFromChat(
  client: any,
  chatId: string,
): Promise<void> {
  if (!client?.from || !isUuid(chatId)) return;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data, error } = await client
      .from('AuraForge_PhaseWorkflows')
      .select('id, revision')
      .eq('chat_id', chatId);
    if (error) {
      // Gracefully skip if AuraForge_PhaseWorkflows SQL migration is not deployed yet.
      return;
    }
    const rows = Array.isArray(data) ? data : [];
    if (rows.length === 0) return;
    let retry = false;
    for (const row of rows) {
      const revision = Number(row?.revision);
      if (!isUuid(row?.id) || !Number.isInteger(revision) || revision < 1) {
        continue;
      }
      const { error: updateError } = await client
        .from('AuraForge_PhaseWorkflows')
        .update({ chat_id: null, revision: revision + 1 })
        .eq('id', row.id)
        .eq('revision', revision);
      if (updateError) {
        if (attempt < 2) {
          retry = true;
          break;
        }
        throw new Error(updateError.message || 'Could not detach Phase workflow from chat.');
      }
    }
    if (!retry) return;
  }
}

export interface EngineChatAttachment {
  id?: string;
  name: string;
  ext?: string;
  kind?: 'upload' | 'source';
  size?: number;
  sourceFileId?: string;
  charCount?: number;
  mimeType?: string;
  url?: string;
  createdAt?: string;
}

export interface EngineChatChoice {
  id: string;
  label: string;
  hint?: string;
}

export interface EngineSaveFilesPromptItem {
  entryId: string;
  name: string;
  ext: string;
  size: number;
  mimeType: string;
  createdAt: string;
  charCount?: number;
}

export interface EngineSaveFilesPrompt {
  files: EngineSaveFilesPromptItem[];
  selectedIds: string[];
  status: 'pending' | 'saving' | 'saved' | 'skipped';
  savedCount?: number;
}

/** `cancelled`: the teacher closed the card with Cancel instead of answering it. */
export type EngineInlineInputStatus = 'pending' | 'submitted' | 'cancelled' | 'dismissed';

export type EngineInlineInputPrompt =
  | {
      kind: 'question_count';
      stage: 'Practice' | 'Quiz';
      chapterTitle?: string;
      defaultLanguage?: string;
      questionSamples?: EngineAssessmentQuestionSample[];
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'domain_question_count';
      stage: 'Practice' | 'Quiz';
      domainId: string;
      domainTitle: string;
      chapterId?: string;
      chapterTitle?: string;
      suggestedCount: number;
      questionLanguage?: string;
      questionSamples?: EngineAssessmentQuestionSample[];
      domainReport: EngineAssessmentPhase1DomainReport;
      allDomains: EngineAssessmentPhase1DomainReport[];
      /** Sibling domain IDs already assigned in Phase 2 so remaining shares subtract from T. */
      lockedDomainIds?: string[];
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'present_setup';
      partTitle?: string;
      defaultLanguage?: string;
      presentationSamples?: EngineAssessmentQuestionSample[];
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'resource_setup';
      chapterId?: string;
      chapterTitle?: string;
      resourceRowId?: string | null;
      resourceTitle?: string | null;
      topicCount?: number;
      recommendedCartridge?: EngineResourceCartridge | null;
      defaultCartridge?: EngineResourceCartridge | 'stepwise' | null;
      selectedCartridge?: EngineResourceCartridge | 'stepwise' | null;
      resourceReport?: EngineResourcePhase1Report;
      defaultLanguage?: string;
      contentLanguage?: string;
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'resource_base_knowledge_input';
      chapterId: string;
      chapterTitle: string;
      resourceRowId?: string | null;
      resourceTitle?: string | null;
      suggestedMcqsPerSection: number;
      defaultLanguage?: string;
      contentLanguage?: string;
      phase1Report?: EngineResourcePhase1Report;
      phase2Report?: EngineResourcePhase2Report;
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'resource_image_stepwise_input';
      chapterId: string;
      chapterTitle: string;
      contentLanguage?: string;
      topics: Array<{ topicNumber: number; topicTitle: string }>;
      seededImageTopics?: EngineResourceImageStepwiseTopicInput[];
      phase1Report?: EngineResourcePhase1Report;
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'resource_phase3_topic_input';
      chapterId: string;
      chapterTitle: string;
      selectedCartridge: EngineResourceCartridge;
      suggestedQuestionsPerTopic: number;
      contentLanguage?: string;
      phase1Report?: EngineResourcePhase1Report;
      phase3Report: EngineResourcePhase3Report;
      uploadedLegacyImages?: EngineResourceLegacyTopicImage[];
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'present_segment_count';
      segmentId: string;
      segmentTitle: string;
      partId?: string;
      partTitle?: string;
      suggestedCount: number;
      contentLanguage?: string;
      presentationSamples?: EngineAssessmentQuestionSample[];
      uploadedImages?: EnginePresentUploadedImage[];
      uploadedVideos?: EnginePresentUploadedVideo[];
      uploadedEmbeds?: EnginePresentUploadedEmbed[];
      segmentReport: EnginePresentPhase1SegmentReport;
      allSegments: EnginePresentPhase1SegmentReport[];
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'lesson_setup';
      partId?: string;
      partTitle?: string;
      defaultLanguage?: string;
      uploadedVideos?: EngineLessonUploadedVideo[];
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'lesson_phase2_input';
      partId: string;
      partTitle: string;
      suggestedPracticeCount: number;
      suggestedReadQuestionsPerImage: number;
      contentLanguage?: string;
      uploadedVideos: EngineLessonUploadedVideo[];
      uploadedImages?: EnginePresentUploadedImage[];
      uploadedEmbeds?: EnginePresentUploadedEmbed[];
      lessonReport: EngineLessonPhase1Report;
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'source_doc_permission';
      sourceDocNames?: string[];
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'syllabus_upload';
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'textbook_upload';
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'custom_phase2_structure';
      domainTitle: string;
      defaultChapters?: string[];
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'custom_phase3_topics';
      unitTitle: string;
      chapters: { title: string; defaultTopics?: string[] }[];
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'custom_phase5_segments';
      unitTitle: string;
      topics: { chapterTitle: string; topicTitle: string; defaultSegments?: string[] }[];
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'confirm_file_delete';
      fileName: string;
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    }
  | {
      kind: 'report_feedback';
      stage: EngineChatStage;
      reportTitle: string;
      targetTitle?: string;
      unitTitle?: string;
      feedbackPhase?: 'resource-1' | 'resource-2' | 'resource-3' | 'lesson-1' | 'present-1' | 'assessment-1' | 1 | '2a' | 2 | 3 | 4 | 5 | 'proposal';
      targetId?: string;
      focusedTopicKey?: string | null;
      status: EngineInlineInputStatus;
      submittedSummary?: string;
    };

export function summarizeReportFeedbackSubmission(rawText: string): string {
  const singleLine = String(rawText ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!singleLine) return 'Feedback submitted';
  const clipped =
    singleLine.length > 84 ? `${singleLine.slice(0, 83).trimEnd()}...` : singleLine;
  return `Requested edit: ${clipped}`;
}

export function parseLegacyReportFeedbackPrompt(
  rawText: string,
  fallbackStage?: unknown,
): Omit<Extract<EngineInlineInputPrompt, { kind: 'report_feedback' }>, 'status' | 'submittedSummary'> | null {
  const match = String(rawText ?? '')
    .trim()
    .match(/^Please describe the edit to be made in \*\*(.+?)\*\*\.?$/i);
  if (!match) return null;
  const inner = match[1].trim();
  const normalizedFallback = normalizeChatStage(fallbackStage);
  const effectiveFallback: EngineChatStage =
    normalizedFallback === 'Chat' ? 'Outline' : normalizedFallback;

  const dashSplit = inner.match(/^(.+?)\s*(?:—|–)\s*(.+)$/);
  if (dashSplit) {
    const left = dashSplit[1].trim();
    const right = dashSplit[2].trim();
    if (/^Phase\s*1:\s*Present Storyboard$/i.test(left)) {
      return {
        kind: 'report_feedback',
        stage: 'Present',
        reportTitle: 'Phase 1: Present Storyboard',
        targetTitle: right,
        feedbackPhase: 'present-1',
      };
    }
    if (/^Phase\s*1:\s*Lesson Blueprint$/i.test(left)) {
      return {
        kind: 'report_feedback',
        stage: 'Lesson',
        reportTitle: 'Phase 1: Lesson Blueprint',
        targetTitle: right,
        feedbackPhase: 'lesson-1',
      };
    }
    if (/^Phase\s*1:\s*(?:Chapter\s+)?Resource Blueprint$/i.test(left)) {
      return {
        kind: 'report_feedback',
        stage: 'Resource',
        reportTitle: 'Phase 1: Chapter Resource Blueprint',
        targetTitle: right,
        feedbackPhase: 'resource-1',
      };
    }
    if (/^Phase\s*2:\s*Base Knowledge Blueprint$/i.test(left)) {
      return {
        kind: 'report_feedback',
        stage: 'Resource',
        reportTitle: 'Phase 2: Base Knowledge Blueprint',
        targetTitle: right,
        feedbackPhase: 'resource-2',
      };
    }
    if (/^Phase\s*3:\s*Step-by-Step Blueprint$/i.test(left)) {
      return {
        kind: 'report_feedback',
        stage: 'Resource',
        reportTitle: 'Phase 3: Step-by-Step Blueprint',
        targetTitle: right,
        feedbackPhase: 'resource-3',
      };
    }
    const assessMatch = left.match(/^Phase\s*1:\s*Examinable Domains(?:\s*\((Practice|Quiz)\))?$/i);
    if (assessMatch) {
      const stage: 'Practice' | 'Quiz' =
        assessMatch[1]?.toLowerCase() === 'quiz'
          ? 'Quiz'
          : assessMatch[1]?.toLowerCase() === 'practice'
            ? 'Practice'
            : effectiveFallback === 'Quiz'
              ? 'Quiz'
              : 'Practice';
      return {
        kind: 'report_feedback',
        stage,
        reportTitle: 'Phase 1: Examinable Domains',
        targetTitle: right,
        feedbackPhase: 'assessment-1',
      };
    }
    if (/^Phase\s*1:\s*Domain Alignment$/i.test(left)) {
      return {
        kind: 'report_feedback',
        stage: 'Outline',
        reportTitle: 'Phase 1: Domain Alignment',
        targetTitle: right,
        feedbackPhase: 1,
      };
    }
    if (/^Phase\s*2A:\s*Subdomains$/i.test(left)) {
      return {
        kind: 'report_feedback',
        stage: 'Outline',
        reportTitle: 'Phase 2A: Subdomains',
        targetTitle: right,
        feedbackPhase: '2a',
      };
    }
    if (/^Phase\s*2:\s*Course Structure$/i.test(left)) {
      return {
        kind: 'report_feedback',
        stage: 'Outline',
        reportTitle: 'Phase 2: Course Structure',
        targetTitle: right,
        unitTitle: right,
        feedbackPhase: 2,
      };
    }
    if (/^Phase\s*3:\s*Chapter Contents$/i.test(left)) {
      return {
        kind: 'report_feedback',
        stage: 'Outline',
        reportTitle: 'Phase 3: Chapter Contents',
        targetTitle: right,
        unitTitle: right,
        feedbackPhase: 3,
      };
    }
    const p45Match = left.match(/^Phase\s*(4|5):\s*(Mapping Contents|Segmentation)$/i);
    if (p45Match) {
      const phaseNum = Number(p45Match[1]) as 4 | 5;
      const reportTitle = phaseNum === 4 ? 'Phase 4: Mapping Contents' : 'Phase 5: Segmentation';
      const topicSuffixMatch = right.match(/^(.+?)\s*\((Topic\s+(\d+)\.(\d+):\s*.+)\)$/i);
      if (topicSuffixMatch) {
        const unitTitle = topicSuffixMatch[1].trim();
        const topicLabel = topicSuffixMatch[2].trim();
        const cIdx = Math.max(0, Number(topicSuffixMatch[3]) - 1);
        const tIdx = Math.max(0, Number(topicSuffixMatch[4]) - 1);
        return {
          kind: 'report_feedback',
          stage: 'Outline',
          reportTitle,
          targetTitle: topicLabel,
          unitTitle,
          feedbackPhase: phaseNum,
          focusedTopicKey: `${cIdx}:${tIdx}`,
        };
      }
      return {
        kind: 'report_feedback',
        stage: 'Outline',
        reportTitle,
        targetTitle: right,
        unitTitle: right,
        feedbackPhase: phaseNum,
      };
    }
    return {
      kind: 'report_feedback',
      stage: effectiveFallback,
      reportTitle: left,
      targetTitle: right,
      feedbackPhase: 'proposal',
    };
  }

  return {
    kind: 'report_feedback',
    stage: effectiveFallback,
    reportTitle:
      effectiveFallback === 'Outline'
        ? 'Phase 6: Schema Compilation'
        : `${effectiveFallback} Review`,
    targetTitle: inner,
    feedbackPhase: 'proposal',
  };
}

export interface EngineStoredChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  model?: string;
  stage?: EngineChatStage;
  is_bot?: boolean;
  /** User-role message relayed by the Mediator on the teacher's behalf (not typed by them). */
  is_mediator?: boolean;
  worked_seconds?: number;
  attachments?: EngineChatAttachment[];
  choices?: EngineChatChoice[];
  choice_action?: 'kind' | 'file' | 'task' | 'delete';
  confirm_action?: EngineConfirmGenerationAction;
  save_files_prompt?: EngineSaveFilesPrompt;
  inline_input_prompt?: EngineInlineInputPrompt;
  generated_result?: EngineGeneratedResultCard;
  phase1_domains?: EngineOutlinePhase1DomainReport[];
  phase2_structure_prompt?: EngineOutlinePhase1DomainReport;
  phase2a_report?: EngineOutlinePhase2AReport;
  phase2b_report?: EngineOutlinePhase2BReport;
  phase2_units?: EngineOutlinePhase2BReport[];
  phase3_topics_prompt?: EngineOutlinePhase2BReport;
  phase3_report?: EngineOutlinePhase3Report;
  phase4_report?: EngineOutlinePhase4Report;
  phase5_segments_prompt?: EngineOutlinePhase4Report;
  phase5_report?: EngineOutlinePhase5Report;
  assessment_phase1_domains?: EngineAssessmentPhase1DomainReport[];
  present_phase1_segments?: EnginePresentPhase1SegmentReport[];
  lesson_phase1_report?: EngineLessonPhase1Report;
  resource_phase1_report?: EngineResourcePhase1Report;
  resource_phase2_report?: EngineResourcePhase2Report;
  resource_base_knowledge_todo?: EngineResourceBaseKnowledgeTodoState;
  resource_phase3_report?: EngineResourcePhase3Report;
  resource_phase3_todo?: EngineResourcePhase3TodoState;
  proposal_id?: string;
  proposal_status?: 'pending' | 'approved' | 'declined' | 'stale';
  error_details?: EngineDiagnosticInfo;
  created_at: string;
}

export interface EngineTargetContext {
  className?: string;
  subjectName?: string;
  chapterId?: string;
  chapterTitle?: string;
  resourceIndex?: number;
  partId?: string;
  segmentIndex?: number;
  titleMilestone?: number;
  aiTitle?: string;
}

export interface EngineChatRow {
  id: string;
  workspace_id: string;
  user_id: string;
  class_id: string | null;
  subject_id: string | null;
  stage: EngineChatStage;
  title: string;
  messages: EngineStoredChatMessage[];
  target_context: EngineTargetContext;
  created_at: string;
  updated_at: string;
}

export interface EngineHistoryChatItem {
  id: string;
  name: string;
  timestamp: string;
  updatedAt: string;
  stage: EngineChatStage;
  workspaceId: string;
  classId: string | null;
  subjectId: string | null;
  targetContext: EngineTargetContext;
}

export interface EngineHistoryStageGroup {
  stage: EngineChatStage;
  chats: EngineHistoryChatItem[];
}

export interface EngineHistoryTreeWorkspace {
  id: string;
  name: string;
  timestamp: string;
  updatedAt: string;
  classId: string | null;
  subjectId: string | null;
  stages: EngineHistoryStageGroup[];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

export function normalizeChatStage(value: unknown): EngineChatStage {
  return ENGINE_CHAT_STAGES.includes(value as EngineChatStage)
    ? (value as EngineChatStage)
    : 'Chat';
}

export function setWorkspaceUuidInStorage(
  workspaceId: string,
  uuid: string,
  storage?: { setItem?: (k: string, v: string) => void; removeItem?: (k: string) => void } | null,
): string {
  const valid = isUuid(uuid) ? uuid.trim().toLowerCase() : crypto.randomUUID();
  const key = workspaceSettingKey(workspaceId || 'default', 'workspaceUuid');
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    store?.setItem?.(key, valid);
    store?.removeItem?.(`aura.engine.workspaceUuid.${workspaceId}`);
  } catch {
    // Ignore storage write errors.
  }
  return valid;
}

export function resolveWorkspaceUuid(
  workspaceId: string,
  storage?: {
    getItem?: (k: string) => string | null;
    setItem?: (k: string, v: string) => void;
    removeItem?: (k: string) => void;
  } | null,
): string {
  if (isUuid(workspaceId)) return workspaceId.trim().toLowerCase();
  const key = workspaceSettingKey(workspaceId || 'default', 'workspaceUuid');
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    store?.removeItem?.(`aura.engine.workspaceUuid.${workspaceId}`);
    const existing = store?.getItem?.(key);
    if (isUuid(existing)) return existing.trim().toLowerCase();
    const generated = crypto.randomUUID();
    store?.setItem?.(key, generated);
    return generated;
  } catch {
    return crypto.randomUUID();
  }
}

export function chatContentSignature(
  stage: unknown,
  messages: readonly {
    id?: string;
    role?: string;
    text?: string;
    isBot?: boolean;
    is_bot?: boolean;
    attachments?: readonly { id?: string; name?: string; kind?: string }[];
    choices?: unknown;
    choiceAction?: string;
    choice_action?: string;
    confirmAction?: EngineConfirmGenerationAction;
    confirm_action?: EngineConfirmGenerationAction;
    saveFilesPrompt?: EngineSaveFilesPrompt;
    save_files_prompt?: EngineSaveFilesPrompt;
    inlineInputPrompt?: EngineInlineInputPrompt;
    inline_input_prompt?: EngineInlineInputPrompt;
    generatedResult?: EngineGeneratedResultCard;
    generated_result?: EngineGeneratedResultCard;
    phase1Domains?: EngineOutlinePhase1DomainReport[];
    phase1_domains?: EngineOutlinePhase1DomainReport[];
    phase2StructurePromptForDomain?: EngineOutlinePhase1DomainReport;
    phase2_structure_prompt?: EngineOutlinePhase1DomainReport;
    phase2aReport?: EngineOutlinePhase2AReport;
    phase2a_report?: EngineOutlinePhase2AReport;
    phase2bReport?: EngineOutlinePhase2BReport;
    phase2b_report?: EngineOutlinePhase2BReport;
    phase2Units?: EngineOutlinePhase2BReport[];
    phase2_units?: EngineOutlinePhase2BReport[];
    phase3TopicsPromptForReport?: EngineOutlinePhase2BReport;
    phase3_topics_prompt?: EngineOutlinePhase2BReport;
    phase3Report?: EngineOutlinePhase3Report;
    phase3_report?: EngineOutlinePhase3Report;
    phase4Report?: EngineOutlinePhase4Report;
    phase4_report?: EngineOutlinePhase4Report;
    phase5SegmentsPromptForReport?: EngineOutlinePhase4Report;
    phase5_segments_prompt?: EngineOutlinePhase4Report;
    phase5Report?: EngineOutlinePhase5Report;
    phase5_report?: EngineOutlinePhase5Report;
    assessmentPhase1Domains?: EngineAssessmentPhase1DomainReport[];
    assessment_phase1_domains?: EngineAssessmentPhase1DomainReport[];
    presentPhase1Segments?: EnginePresentPhase1SegmentReport[];
    present_phase1_segments?: EnginePresentPhase1SegmentReport[];
    lessonPhase1Report?: EngineLessonPhase1Report;
    lesson_phase1_report?: EngineLessonPhase1Report;
    resourcePhase1Report?: EngineResourcePhase1Report;
    resource_phase1_report?: EngineResourcePhase1Report;
    resourcePhase2Report?: EngineResourcePhase2Report;
    resource_phase2_report?: EngineResourcePhase2Report;
    proposal_id?: string;
    proposal_status?: string;
    errorDetails?: EngineDiagnosticInfo;
    error_details?: EngineDiagnosticInfo;
  }[],
): string {
  const normalizedStage = normalizeChatStage(stage);
  const items = Array.isArray(messages)
    ? messages.map((m) => {
        const confirm = m?.confirmAction ?? m?.confirm_action;
        const savePrompt = m?.saveFilesPrompt ?? m?.save_files_prompt;
        const inlinePrompt = m?.inlineInputPrompt ?? m?.inline_input_prompt;
        const genResult = m?.generatedResult ?? m?.generated_result;
        const phase1Domains = m?.phase1Domains ?? m?.phase1_domains;
        const phase2StructurePrompt = m?.phase2StructurePromptForDomain ?? m?.phase2_structure_prompt;
        const phase2aReport = m?.phase2aReport ?? m?.phase2a_report;
        const phase2bReport = m?.phase2bReport ?? m?.phase2b_report;
        const phase2Units = m?.phase2Units ?? m?.phase2_units;
        const phase3TopicsPrompt = m?.phase3TopicsPromptForReport ?? m?.phase3_topics_prompt;
        const phase3Report = m?.phase3Report ?? m?.phase3_report;
        const phase4Report = m?.phase4Report ?? m?.phase4_report;
        const phase5SegmentsPrompt = m?.phase5SegmentsPromptForReport ?? m?.phase5_segments_prompt;
        const phase5Report = m?.phase5Report ?? m?.phase5_report;
        const assessmentPhase1Domains = m?.assessmentPhase1Domains ?? m?.assessment_phase1_domains;
        const presentPhase1Segments = m?.presentPhase1Segments ?? m?.present_phase1_segments;
        const lessonPhase1Report = m?.lessonPhase1Report ?? m?.lesson_phase1_report;
        const resourcePhase1Report = m?.resourcePhase1Report ?? m?.resource_phase1_report;
        const resourcePhase2Report = m?.resourcePhase2Report ?? m?.resource_phase2_report;
        const errorDetails = m?.errorDetails ?? m?.error_details;
        const attachments = Array.isArray(m?.attachments)
          ? m.attachments.map((a) => `${a?.kind ?? 'upload'}:${a?.id ?? ''}:${a?.name ?? ''}`).join('|')
          : '';
        return {
          id: typeof m?.id === 'string' ? m.id : '',
          role: m?.role === 'user' ? 'user' : 'assistant',
          text: typeof m?.text === 'string' ? m.text : '',
          bot: Boolean(m?.isBot || m?.is_bot),
          ...(attachments ? { attachments } : {}),
          choiceAction: m?.choiceAction ?? m?.choice_action ?? '',
          choices: Array.isArray(m?.choices) ? m.choices : undefined,
          confirmStatus: confirm ? `${confirm.id}:${confirm.status}` : '',
          ...(savePrompt ? { savePromptStatus: `${savePrompt.status}:${(savePrompt.selectedIds ?? []).join(',')}` } : {}),
          ...(inlinePrompt
            ? { inlinePromptStatus: `${inlinePrompt.kind}:${inlinePrompt.status}:${inlinePrompt.submittedSummary ?? ''}` }
            : {}),
          ...(genResult
            ? {
                genResultStatus: `${genResult.proposalId}:${genResult.status}:${genResult.title ?? ''}:${Boolean(genResult.favorite)}`,
              }
            : {}),
          ...(Array.isArray(phase1Domains) && phase1Domains.length > 0
            ? { phase1DomainIds: phase1Domains.map((d) => d.id).join(',') }
            : {}),
          ...(Array.isArray(assessmentPhase1Domains) && assessmentPhase1Domains.length > 0
            ? {
                assessmentDomainIds: assessmentPhase1Domains
                  .map((d) => `${d.id}:${d.title}:${d.recommendedQuestionCount}:${d.sections?.length ?? 0}`)
                  .join('|'),
              }
            : {}),
          ...(Array.isArray(presentPhase1Segments) && presentPhase1Segments.length > 0
            ? {
                presentSegmentIds: presentPhase1Segments
                  .map((s) => `${s.id}:${s.title}:${s.slideBeats?.length ?? 0}:${s.recommendedCheckpointCount}`)
                  .join('|'),
              }
            : {}),
          ...(lessonPhase1Report && typeof lessonPhase1Report === 'object'
            ? {
                lessonReportId: `${lessonPhase1Report.partId}:${lessonPhase1Report.videoPlans?.length ?? 0}:${lessonPhase1Report.recommendedPracticeQuestionCount}`,
              }
            : {}),
          ...(resourcePhase1Report && typeof resourcePhase1Report === 'object'
            ? {
                resourceReportId: `${resourcePhase1Report.chapterId}:${resourcePhase1Report.topics?.length ?? 0}:${resourcePhase1Report.cartridgeRecommendation?.recommendedCartridge ?? ''}`,
              }
            : {}),
          ...(resourcePhase2Report && typeof resourcePhase2Report === 'object'
            ? {
                resourceP2ReportId: `${resourcePhase2Report.chapterId}:${resourcePhase2Report.keyWordsPlan?.plannedTerms?.length ?? 0}:${resourcePhase2Report.assessmentPlan?.plannedStatements?.length ?? 0}`,
              }
            : {}),
          ...(phase2StructurePrompt && typeof phase2StructurePrompt === 'object'
            ? { phase2StructurePromptId: phase2StructurePrompt.id || phase2StructurePrompt.title }
            : {}),
          ...(phase2aReport && Array.isArray(phase2aReport.subdomains)
            ? { phase2aSubdomainIds: `${phase2aReport.domainId}:${phase2aReport.subdomains.map((s) => s.id).join(',')}` }
            : {}),
          ...(phase2bReport && Array.isArray(phase2bReport.chapters)
            ? { phase2bChapterIds: `${phase2bReport.unitId}:${phase2bReport.chapters.map((c) => c.id).join(',')}` }
            : {}),
          ...(Array.isArray(phase2Units) && phase2Units.length > 0
            ? { phase2UnitIds: phase2Units.map((u) => `${u.unitId}:${(u.chapters ?? []).map((c) => c.id).join(',')}`).join('|') }
            : {}),
          ...(phase3TopicsPrompt && typeof phase3TopicsPrompt === 'object'
            ? { phase3TopicsPromptId: phase3TopicsPrompt.unitId || phase3TopicsPrompt.unitTitle }
            : {}),
          ...(phase3Report && Array.isArray(phase3Report.chapters)
            ? { phase3ChapterIds: `${phase3Report.unitId}:${phase3Report.chapters.map((c) => c.id).join(',')}` }
            : {}),
          ...(phase5SegmentsPrompt && typeof phase5SegmentsPrompt === 'object'
            ? { phase5SegmentsPromptId: phase5SegmentsPrompt.unitId || phase5SegmentsPrompt.unitTitle }
            : {}),
          ...(phase4Report && Array.isArray(phase4Report.chapters)
            ? {
                phase4ChapterIds: `${phase4Report.unitId}:${phase4Report.progress?.status ?? 'done'}:${phase4Report.progress?.activeTopicKey ?? ''}:${phase4Report.progress?.completedTopics ?? 0}:${phase4Report.chapters
                  .map(
                    (c: any) =>
                      `${c.id}:${Array.isArray(c.topics) ? c.topics.reduce((n: number, t: any) => n + (Array.isArray(t.headers) ? t.headers.length : 0) + (Array.isArray(t.plannedSegments) ? t.plannedSegments.length : 0), 0) : 0}`,
                  )
                  .join(',')}`,
              }
            : {}),
          ...(phase5Report && Array.isArray(phase5Report.chapters)
            ? {
                phase5ChapterIds: `${phase5Report.unitId}:${phase5Report.progress?.status ?? 'done'}:${phase5Report.progress?.activeTopicKey ?? ''}:${phase5Report.progress?.completedTopics ?? 0}:${(phase5Report.progress?.tasks ?? []).filter((tk: any) => tk?.status === 'completed').length}:${phase5Report.chapters
                  .map(
                    (c: any) =>
                      `${c.id}:${Array.isArray(c.topics) ? c.topics.reduce((n: number, t: any) => n + (Array.isArray(t.segments) ? t.segments.filter((s: any) => Boolean(s?.content && s?.comment)).length : 0), 0) : 0}`,
                  )
                  .join(',')}`,
              }
            : {}),
          proposalId: m?.proposal_id ?? '',
          proposalStatus: m?.proposal_status ?? '',
          ...(errorDetails?.timestamp ? { errorTimestamp: errorDetails.timestamp } : {}),
        };
      })
    : [];
  return JSON.stringify({ stage: normalizedStage, items });
}

export function purgeLegacyChatPersistence(
  activeWorkspaceIds?: readonly string[],
  storage?: Storage | null,
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return;
    const activeSet = activeWorkspaceIds ? new Set(activeWorkspaceIds) : null;
    const keysToRemove: string[] = [];

    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (!k) continue;
      if (
        k.startsWith('aura.engine.') ||
        k.startsWith('engine.chat.') ||
        k.startsWith('engine.chats') ||
        k.startsWith('engine.history') ||
        k.startsWith('engine.messages')
      ) {
        keysToRemove.push(k);
        continue;
      }
      if (activeSet) {
        const wsMatch = k.match(/^engine\.workspace\.([^.]+)\./);
        if (wsMatch && !activeSet.has(wsMatch[1])) {
          keysToRemove.push(k);
          continue;
        }
      }
      if (k === 'engine.session' || /^engine\.workspace\.[^.]+\.session$/.test(k)) {
        try {
          const raw = store.getItem(k);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== 'object') continue;
          let mutated = false;
          if ('chatId' in parsed && parsed.chatId !== null && !isUuid(parsed.chatId)) {
            delete parsed.chatId;
            mutated = true;
          }
          if ('workspaceUuid' in parsed && parsed.workspaceUuid !== null && !isUuid(parsed.workspaceUuid)) {
            delete parsed.workspaceUuid;
            mutated = true;
          }
          if ('messages' in parsed) {
            delete parsed.messages;
            mutated = true;
          }
          if ('history' in parsed) {
            delete parsed.history;
            mutated = true;
          }
          if ('workspaceName' in parsed || 'workspace_name' in parsed) {
            delete parsed.workspaceName;
            delete parsed.workspace_name;
            mutated = true;
          }
          if (mutated) {
            store.setItem(k, JSON.stringify(parsed));
          }
        } catch {
          keysToRemove.push(k);
        }
      }
    }

    for (const k of keysToRemove) {
      store.removeItem(k);
    }
  } catch {
    // Ignore storage cleanup errors.
  }
}

const GREETING_ONLY_RE =
  /^(hi+|hello+|hey+|yo+|good\s+(morning|afternoon|evening|day)|greetings|howdy|sup|what'?s\s+up|thanks|thank\s+you|ok|okay|yes|no|sure|start|test|help|aura|hi\s+aura|hello\s+aura|hey\s+aura)[!.?\s]*$/i;

export function isSubstantiveUserPrompt(text: string): boolean {
  const cleaned = String(text ?? '')
    .replace(/[`*_#>\[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || GREETING_ONLY_RE.test(cleaned)) return false;
  const words = cleaned.split(/\s+/).filter(Boolean);
  return cleaned.length >= 10 || words.length >= 3;
}

export function deriveChatTitle(
  input: string | readonly { role?: string; text?: string; isBot?: boolean; is_bot?: boolean }[],
  fallback = 'New chat',
): string {
  const rawCandidate =
    typeof input === 'string'
      ? input
      : (input.find(
          (m) =>
            m?.role === 'user' &&
            !m?.isBot &&
            !m?.is_bot &&
            typeof m?.text === 'string' &&
            isSubstantiveUserPrompt(m.text),
        )?.text ?? '');

  const cleaned = String(rawCandidate ?? '')
    .replace(/[`*_#>\[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || GREETING_ONLY_RE.test(cleaned)) return fallback;
  return cleaned.length <= 56 ? cleaned : `${cleaned.slice(0, 53).trimEnd()}…`;
}

export function cleanAiChatTitle(raw: string, fallback = 'New chat'): string {
  const firstLine = String(raw ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean) ?? '';
  const cleaned = firstLine
    .replace(/^(title\s*:\s*)/i, '')
    .replace(/^["'`“”‘’*#-]+|["'`“”‘’*#.-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length < 3) return fallback;
  return cleaned.length <= 56 ? cleaned : `${cleaned.slice(0, 53).trimEnd()}…`;
}

export function shouldSummarizeChatTitle(
  userMessages: readonly string[],
  completedMilestone = 0,
): 1 | 3 | null {
  const cleaned = userMessages.map((m) => String(m ?? '').trim()).filter(Boolean);
  if (cleaned.length >= 3 && completedMilestone < 3 && cleaned.some(isSubstantiveUserPrompt)) {
    return 3;
  }
  if (completedMilestone < 1 && cleaned.some(isSubstantiveUserPrompt)) {
    return 1;
  }
  return null;
}

export function buildChatTitlePrompt(
  userMessages: readonly string[],
  stage: EngineChatStage,
  subjectLabel?: string,
): string {
  const slice = userMessages
    .map((m) => String(m ?? '').trim())
    .filter(Boolean)
    .slice(0, 3);
  const contextLine = [subjectLabel ? `Subject: ${subjectLabel}` : '', `Stage: ${stage}`]
    .filter(Boolean)
    .join(' | ');
  return [
    'Generate a concise, specific 3 to 6 word title summarizing the user’s goal in this conversation.',
    'Rules: Return ONLY the title text. No quotes, no markdown, no trailing period, no preamble.',
    contextLine,
    ...slice.map((msg, i) => `User message ${i + 1}: ${msg}`),
  ].join('\n');
}

export function formatHistoryTimestamp(iso: string | null | undefined, now = new Date()): string {
  if (!iso) return 'Just now';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfDate) / 86_400_000);
  if (diffDays === 0) {
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function isTransientBotErrorMessage(m: unknown): boolean {
  if (!m || typeof m !== 'object') return false;
  const msg = m as Record<string, any>;
  if (msg.role === 'user') return false;
  const text = typeof msg.text === 'string' ? msg.text : '';
  return (
    /I couldn't load the chapters for/i.test(text) ||
    /I couldn't reach the .+ library just now/i.test(text) ||
    ((msg.isBot || msg.is_bot) && /has no library yet\.\s*\n>\s*Click \*\*Add New Library\*\*/i.test(text))
  );
}

export function toStoredMessages(
  messages: readonly any[],
  defaultStage: EngineChatStage = 'Chat',
  defaultModel?: string,
): EngineStoredChatMessage[] {
  if (!Array.isArray(messages)) return [];
  const nowIso = new Date().toISOString();
  return messages
    .filter((m) => m && typeof m === 'object' && typeof m.text === 'string' && !isTransientBotErrorMessage(m))
    .map((m, index) => {
      const role: 'user' | 'assistant' = m.role === 'user' ? 'user' : 'assistant';
      const rawText = m.text.replace(/\u0000/g, '');
      const entry: EngineStoredChatMessage = {
        id: typeof m.id === 'string' && m.id.trim() ? m.id.trim() : `${role[0]}-${Date.now()}-${index}`,
        role,
        text: role === 'assistant' ? normalizeLooseAuraMessageBubbleText(rawText) : rawText,
        created_at:
          typeof m.created_at === 'string' && m.created_at
            ? m.created_at
            : typeof m.createdAt === 'string' && m.createdAt
              ? m.createdAt
              : nowIso,
      };
      const stage = m.stage ? normalizeChatStage(m.stage) : defaultStage;
      if (stage) entry.stage = stage;
      const model = typeof m.model === 'string' && m.model.trim() ? m.model.trim() : defaultModel;
      if (model && !m.isBot && !m.is_bot) entry.model = model;
      if (m.isBot || m.is_bot) entry.is_bot = true;
      if (m.mediator || m.is_mediator) entry.is_mediator = true;
      const workedSeconds =
        typeof m.workedSeconds === 'number'
          ? m.workedSeconds
          : typeof m.worked_seconds === 'number'
            ? m.worked_seconds
            : undefined;
      if (workedSeconds !== undefined && Number.isFinite(workedSeconds)) {
        entry.worked_seconds = workedSeconds;
      }
      if (Array.isArray(m.attachments) && m.attachments.length > 0) {
        entry.attachments = m.attachments
          .filter((a: any) => a && typeof a.name === 'string')
          .map((a: any, ai: number) => ({
            id: typeof a.id === 'string' && a.id ? a.id : `att-${index}-${ai}`,
            name: String(a.name),
            ext: typeof a.ext === 'string' ? a.ext : '',
            kind: a.kind === 'source' ? 'source' : 'upload',
            ...(typeof a.size === 'number' && Number.isFinite(a.size) ? { size: a.size } : {}),
            ...(typeof a.sourceFileId === 'string' && a.sourceFileId ? { sourceFileId: a.sourceFileId } : {}),
            ...(typeof a.charCount === 'number' && Number.isFinite(a.charCount) ? { charCount: a.charCount } : {}),
            ...(typeof a.mimeType === 'string' && a.mimeType ? { mimeType: a.mimeType } : {}),
            ...(typeof a.url === 'string' && a.url ? { url: a.url } : {}),
            ...(typeof a.createdAt === 'string' && a.createdAt ? { createdAt: a.createdAt } : {}),
          }));
      }
      if (Array.isArray(m.choices) && m.choices.length > 0) {
        entry.choices = m.choices
          .filter((c: any) => c && typeof c.id === 'string' && typeof c.label === 'string')
          .map((c: any) => ({
            id: String(c.id),
            label: String(c.label),
            ...(typeof c.hint === 'string' && c.hint ? { hint: c.hint } : {}),
          }));
      }
      const choiceAction = m.choiceAction ?? m.choice_action;
      if (
        choiceAction === 'kind' ||
        choiceAction === 'file' ||
        choiceAction === 'task' ||
        choiceAction === 'delete'
      ) {
        entry.choice_action = choiceAction;
      }
      const confirmAction = m.confirmAction ?? m.confirm_action;
      if (confirmAction && typeof confirmAction === 'object' && typeof confirmAction.targetId === 'string') {
        entry.confirm_action =
          confirmAction.presentSegmentMeta && typeof confirmAction.presentSegmentMeta === 'object'
            ? {
                ...confirmAction,
                presentSegmentMeta: sanitizePresentSegmentMetaForStorage(confirmAction.presentSegmentMeta),
              }
            : confirmAction.lessonGenerationMeta && typeof confirmAction.lessonGenerationMeta === 'object'
              ? {
                  ...confirmAction,
                  lessonGenerationMeta: sanitizeLessonGenerationMetaForStorage(confirmAction.lessonGenerationMeta),
                }
            : confirmAction;
      }
      const saveFilesPrompt = m.saveFilesPrompt ?? m.save_files_prompt;
      if (saveFilesPrompt && typeof saveFilesPrompt === 'object' && Array.isArray(saveFilesPrompt.files)) {
        entry.save_files_prompt = saveFilesPrompt;
      }
      const inlineInputPrompt = m.inlineInputPrompt ?? m.inline_input_prompt;
      if (
        inlineInputPrompt &&
        typeof inlineInputPrompt === 'object' &&
        typeof inlineInputPrompt.kind === 'string'
      ) {
        if (inlineInputPrompt.kind === 'present_segment_count') {
          const cleanedCarrier = sanitizePresentSegmentMetaForStorage(inlineInputPrompt);
          const cleanImages = sanitizePresentUploadedImagesForStorage(
            cleanedCarrier.uploadedImages,
          );
          const cleanVideos = sanitizePresentUploadedVideosForStorage(
            cleanedCarrier.uploadedVideos,
          );
          const cleanEmbeds = sanitizePresentUploadedEmbedsForStorage(
            cleanedCarrier.uploadedEmbeds,
          );
          const {
            uploadedImages: _dropRawImages,
            uploadedVideos: _dropRawVideos,
            uploadedEmbeds: _dropRawEmbeds,
            ...restPrompt
          } = cleanedCarrier;
          entry.inline_input_prompt = {
            ...restPrompt,
            ...(cleanImages.length > 0 ? { uploadedImages: cleanImages } : {}),
            ...(cleanVideos.length > 0 ? { uploadedVideos: cleanVideos } : {}),
            ...(cleanEmbeds.length > 0 ? { uploadedEmbeds: cleanEmbeds } : {}),
          };
        } else if (inlineInputPrompt.kind === 'lesson_setup') {
          const cleanVideos = sanitizeLessonUploadedVideosForStorage(
            inlineInputPrompt.uploadedVideos,
          );
          const { uploadedVideos: _dropRaw, ...restPrompt } = inlineInputPrompt;
          entry.inline_input_prompt = {
            ...restPrompt,
            ...(cleanVideos.length > 0 ? { uploadedVideos: cleanVideos } : {}),
          };
        } else if (inlineInputPrompt.kind === 'lesson_phase2_input') {
          const cleanedCarrier = sanitizeLessonGenerationMetaForStorage(inlineInputPrompt);
          const cleanVideos = sanitizeLessonUploadedVideosForStorage(
            cleanedCarrier.uploadedVideos,
          );
          const cleanImages = sanitizePresentUploadedImagesForStorage(
            cleanedCarrier.uploadedImages,
          );
          const cleanEmbeds = sanitizePresentUploadedEmbedsForStorage(
            cleanedCarrier.uploadedEmbeds,
          );
          const {
            uploadedVideos: _dropVids,
            uploadedImages: _dropImgs,
            uploadedEmbeds: _dropEmbs,
            ...restPrompt
          } = cleanedCarrier;
          entry.inline_input_prompt = {
            ...restPrompt,
            uploadedVideos: cleanVideos,
            ...(cleanImages.length > 0 ? { uploadedImages: cleanImages } : {}),
            ...(cleanEmbeds.length > 0 ? { uploadedEmbeds: cleanEmbeds } : {}),
          };
        } else if (inlineInputPrompt.kind === 'resource_image_stepwise_input') {
          entry.inline_input_prompt = {
            ...inlineInputPrompt,
            ...(inlineInputPrompt.seededImageTopics
              ? {
                  seededImageTopics: sanitizeImageStepwiseTopicsForStorage(
                    inlineInputPrompt.seededImageTopics,
                  ),
                }
              : {}),
          };
        } else if (inlineInputPrompt.kind === 'resource_phase3_topic_input') {
          entry.inline_input_prompt = {
            ...inlineInputPrompt,
            phase3Report: {
              ...inlineInputPrompt.phase3Report,
              ...(inlineInputPrompt.phase3Report.imageStepwiseTopics
                ? {
                    imageStepwiseTopics: sanitizeImageStepwiseTopicsForStorage(
                      inlineInputPrompt.phase3Report.imageStepwiseTopics,
                    ),
                  }
                : {}),
            },
            ...(inlineInputPrompt.uploadedLegacyImages
              ? {
                  uploadedLegacyImages: sanitizeLegacyTopicImagesForStorage(
                    inlineInputPrompt.uploadedLegacyImages,
                  ),
                }
              : {}),
          };
        } else {
          entry.inline_input_prompt = inlineInputPrompt;
        }
      }
      const generatedResult = m.generatedResult ?? m.generated_result;
      if (
        generatedResult &&
        typeof generatedResult === 'object' &&
        typeof generatedResult.proposalId === 'string'
      ) {
        entry.generated_result = generatedResult;
      }
      const phase1Domains = m.phase1Domains ?? m.phase1_domains;
      if (Array.isArray(phase1Domains) && phase1Domains.length > 0) {
        entry.phase1_domains = phase1Domains;
      }
      const phase2StructurePrompt = m.phase2StructurePromptForDomain ?? m.phase2_structure_prompt;
      if (phase2StructurePrompt && typeof phase2StructurePrompt === 'object' && typeof phase2StructurePrompt.title === 'string') {
        entry.phase2_structure_prompt = phase2StructurePrompt;
      }
      const phase2aReport = m.phase2aReport ?? m.phase2a_report;
      if (phase2aReport && typeof phase2aReport === 'object' && Array.isArray(phase2aReport.subdomains)) {
        entry.phase2a_report = phase2aReport;
      }
      const phase2bReport = m.phase2bReport ?? m.phase2b_report;
      if (phase2bReport && typeof phase2bReport === 'object' && Array.isArray(phase2bReport.chapters)) {
        entry.phase2b_report = phase2bReport;
      }
      const phase2Units = m.phase2Units ?? m.phase2_units;
      if (Array.isArray(phase2Units) && phase2Units.length > 0) {
        entry.phase2_units = phase2Units;
      }
      const phase3TopicsPrompt = m.phase3TopicsPromptForReport ?? m.phase3_topics_prompt;
      if (phase3TopicsPrompt && typeof phase3TopicsPrompt === 'object' && Array.isArray(phase3TopicsPrompt.chapters)) {
        entry.phase3_topics_prompt = phase3TopicsPrompt;
      }
      const phase3Report = m.phase3Report ?? m.phase3_report;
      if (phase3Report && typeof phase3Report === 'object' && Array.isArray(phase3Report.chapters)) {
        entry.phase3_report = phase3Report;
      }
      const phase4Report = m.phase4Report ?? m.phase4_report;
      if (phase4Report && typeof phase4Report === 'object' && Array.isArray(phase4Report.chapters)) {
        entry.phase4_report = phase4Report;
      }
      const phase5SegmentsPrompt = m.phase5SegmentsPromptForReport ?? m.phase5_segments_prompt;
      if (phase5SegmentsPrompt && typeof phase5SegmentsPrompt === 'object' && Array.isArray(phase5SegmentsPrompt.chapters)) {
        entry.phase5_segments_prompt = phase5SegmentsPrompt;
      }
      const phase5Report = m.phase5Report ?? m.phase5_report;
      if (phase5Report && typeof phase5Report === 'object' && Array.isArray(phase5Report.chapters)) {
        entry.phase5_report = phase5Report;
      }
      const assessmentPhase1Domains = m.assessmentPhase1Domains ?? m.assessment_phase1_domains;
      if (Array.isArray(assessmentPhase1Domains) && assessmentPhase1Domains.length > 0) {
        entry.assessment_phase1_domains = assessmentPhase1Domains;
      }
      const presentPhase1Segments = m.presentPhase1Segments ?? m.present_phase1_segments;
      if (Array.isArray(presentPhase1Segments) && presentPhase1Segments.length > 0) {
        entry.present_phase1_segments = presentPhase1Segments;
      }
      const lessonPhase1Report = m.lessonPhase1Report ?? m.lesson_phase1_report;
      if (lessonPhase1Report && typeof lessonPhase1Report === 'object' && typeof lessonPhase1Report.partId === 'string') {
        entry.lesson_phase1_report = sanitizeLessonGenerationMetaForStorage({
          report: lessonPhase1Report,
        }).report;
      }
      const resourcePhase1Report = m.resourcePhase1Report ?? m.resource_phase1_report;
      if (
        resourcePhase1Report &&
        typeof resourcePhase1Report === 'object' &&
        typeof resourcePhase1Report.chapterId === 'string'
      ) {
        entry.resource_phase1_report = resourcePhase1Report;
      }
      const resourcePhase2Report = m.resourcePhase2Report ?? m.resource_phase2_report;
      if (
        resourcePhase2Report &&
        typeof resourcePhase2Report === 'object' &&
        typeof resourcePhase2Report.chapterId === 'string'
      ) {
        entry.resource_phase2_report = resourcePhase2Report;
      }
      const resourceBaseKnowledgeTodo =
        m.resourceBaseKnowledgeTodo ?? m.resource_base_knowledge_todo;
      if (
        resourceBaseKnowledgeTodo &&
        typeof resourceBaseKnowledgeTodo === 'object' &&
        typeof resourceBaseKnowledgeTodo.chapterId === 'string' &&
        Array.isArray(resourceBaseKnowledgeTodo.tasks)
      ) {
        entry.resource_base_knowledge_todo = resourceBaseKnowledgeTodo;
      }
      const resourcePhase3Report = m.resourcePhase3Report ?? m.resource_phase3_report;
      if (
        resourcePhase3Report &&
        typeof resourcePhase3Report === 'object' &&
        typeof resourcePhase3Report.chapterId === 'string' &&
        Array.isArray(resourcePhase3Report.topicPlans)
      ) {
        entry.resource_phase3_report = {
          ...resourcePhase3Report,
          ...(resourcePhase3Report.imageStepwiseTopics
            ? {
                imageStepwiseTopics: sanitizeImageStepwiseTopicsForStorage(
                  resourcePhase3Report.imageStepwiseTopics,
                ),
              }
            : {}),
        };
      }
      const resourcePhase3Todo = m.resourcePhase3Todo ?? m.resource_phase3_todo;
      if (
        resourcePhase3Todo &&
        typeof resourcePhase3Todo === 'object' &&
        typeof resourcePhase3Todo.chapterId === 'string' &&
        Array.isArray(resourcePhase3Todo.tasks)
      ) {
        entry.resource_phase3_todo = {
          ...resourcePhase3Todo,
          ...(resourcePhase3Todo.imageStepwiseTopics
            ? {
                imageStepwiseTopics: sanitizeImageStepwiseTopicsForStorage(
                  resourcePhase3Todo.imageStepwiseTopics,
                ),
              }
            : {}),
          ...(resourcePhase3Todo.legacyTopicImages
            ? {
                legacyTopicImages: sanitizeLegacyTopicImagesForStorage(
                  resourcePhase3Todo.legacyTopicImages,
                ),
              }
            : {}),
        };
      }
      const proposalId = m.proposalId ?? m.proposal_id ?? generatedResult?.proposalId;
      if (typeof proposalId === 'string' && proposalId) entry.proposal_id = proposalId;
      const proposalStatus = m.proposalStatus ?? m.proposal_status ?? generatedResult?.status;
      if (
        proposalStatus === 'pending' ||
        proposalStatus === 'approved' ||
        proposalStatus === 'declined' ||
        proposalStatus === 'stale'
      ) {
        entry.proposal_status = proposalStatus;
      }
      const errorDetails = m.errorDetails ?? m.error_details;
      if (errorDetails && typeof errorDetails === 'object' && typeof errorDetails.endpoint === 'string') {
        entry.error_details = errorDetails;
      }
      return entry;
    });
}

export function fromStoredMessages(raw: unknown): {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isBot?: boolean;
  mediator?: boolean;
  workedSeconds?: number;
  choices?: EngineChatChoice[];
  choiceAction?: 'kind' | 'file' | 'task' | 'delete';
  confirmAction?: EngineConfirmGenerationAction;
  saveFilesPrompt?: EngineSaveFilesPrompt;
  inlineInputPrompt?: EngineInlineInputPrompt;
  generatedResult?: EngineGeneratedResultCard;
  phase1Domains?: EngineOutlinePhase1DomainReport[];
  phase2StructurePromptForDomain?: EngineOutlinePhase1DomainReport;
  phase2aReport?: EngineOutlinePhase2AReport;
  phase2bReport?: EngineOutlinePhase2BReport;
  phase2Units?: EngineOutlinePhase2BReport[];
  phase3TopicsPromptForReport?: EngineOutlinePhase2BReport;
  phase3Report?: EngineOutlinePhase3Report;
  phase4Report?: EngineOutlinePhase4Report;
  phase5SegmentsPromptForReport?: EngineOutlinePhase4Report;
  phase5Report?: EngineOutlinePhase5Report;
  assessmentPhase1Domains?: EngineAssessmentPhase1DomainReport[];
  presentPhase1Segments?: EnginePresentPhase1SegmentReport[];
  lessonPhase1Report?: EngineLessonPhase1Report;
  proposalId?: string;
  proposalStatus?: 'pending' | 'approved' | 'declined' | 'stale';
  errorDetails?: EngineDiagnosticInfo;
  attachments?: EngineChatAttachment[];
  model?: string;
  stage?: EngineChatStage;
  createdAt?: string;
}[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m) => m && typeof m === 'object' && typeof (m as any).text === 'string' && !isTransientBotErrorMessage(m))
    .map((m: any, index, arr) => {
      const role: 'user' | 'assistant' = m.role === 'user' ? 'user' : 'assistant';
      const confirm = m.confirm_action ?? m.confirmAction;
      const rawSavePrompt = m.save_files_prompt ?? m.saveFilesPrompt;
      const rawInlinePrompt = m.inline_input_prompt ?? m.inlineInputPrompt;
      const rawGenResult = m.generated_result ?? m.generatedResult;
      const rawPhase1Domains = m.phase1_domains ?? m.phase1Domains;
      const rawPhase2StructurePrompt = m.phase2_structure_prompt ?? m.phase2StructurePromptForDomain;
      const rawPhase2aReport = m.phase2a_report ?? m.phase2aReport;
      const rawPhase2bReport = m.phase2b_report ?? m.phase2bReport;
      const rawPhase2Units = m.phase2_units ?? m.phase2Units;
      const rawPhase3TopicsPrompt = m.phase3_topics_prompt ?? m.phase3TopicsPromptForReport;
      const rawPhase3Report = m.phase3_report ?? m.phase3Report;
      const rawPhase4Report = m.phase4_report ?? m.phase4Report;
      const rawPhase5SegmentsPrompt = m.phase5_segments_prompt ?? m.phase5SegmentsPromptForReport;
      const rawPhase5Report = m.phase5_report ?? m.phase5Report;
      const rawAssessmentPhase1Domains = m.assessment_phase1_domains ?? m.assessmentPhase1Domains;
      const rawPresentPhase1Segments = m.present_phase1_segments ?? m.presentPhase1Segments;
      const rawLessonPhase1Report = m.lesson_phase1_report ?? m.lessonPhase1Report;
      const rawResourcePhase1Report = m.resource_phase1_report ?? m.resourcePhase1Report;
      const rawResourcePhase2Report = m.resource_phase2_report ?? m.resourcePhase2Report;
      const isLastMessage = index === arr.length - 1;
      const legacyFeedbackPrompt =
        role === 'assistant' && !rawInlinePrompt
          ? parseLegacyReportFeedbackPrompt(m.text, m.stage)
          : null;
      const nextRawMessage = index + 1 < arr.length ? (arr[index + 1] as any) : null;
      const saveFilesPrompt: EngineSaveFilesPrompt | undefined =
        rawSavePrompt && typeof rawSavePrompt === 'object' && Array.isArray(rawSavePrompt.files)
          ? {
              files: rawSavePrompt.files,
              selectedIds: Array.isArray(rawSavePrompt.selectedIds) ? rawSavePrompt.selectedIds : [],
              status:
                rawSavePrompt.status === 'saved' || rawSavePrompt.status === 'skipped'
                  ? rawSavePrompt.status
                  : isLastMessage
                    ? 'pending'
                    : 'skipped',
              ...(typeof rawSavePrompt.savedCount === 'number' ? { savedCount: rawSavePrompt.savedCount } : {}),
            }
          : undefined;
      const inlineInputPrompt: EngineInlineInputPrompt | undefined =
        rawInlinePrompt &&
        typeof rawInlinePrompt === 'object' &&
        typeof rawInlinePrompt.kind === 'string'
          ? ({
              ...rawInlinePrompt,
              status:
                rawInlinePrompt.status === 'submitted' ||
                rawInlinePrompt.status === 'cancelled' ||
                rawInlinePrompt.status === 'dismissed'
                  ? rawInlinePrompt.status
                  : isLastMessage
                    ? 'pending'
                    : 'dismissed',
            } as EngineInlineInputPrompt)
          : legacyFeedbackPrompt
            ? {
                ...legacyFeedbackPrompt,
                status: isLastMessage
                  ? 'pending'
                  : nextRawMessage?.role === 'user'
                    ? 'submitted'
                    : 'dismissed',
                ...(nextRawMessage?.role === 'user' && typeof nextRawMessage.text === 'string'
                  ? { submittedSummary: summarizeReportFeedbackSubmission(nextRawMessage.text) }
                  : {}),
              }
          : undefined;
      const rawResourceBkTodo = m.resource_base_knowledge_todo ?? m.resourceBaseKnowledgeTodo;
      const normalizedResourceBkTodo: EngineResourceBaseKnowledgeTodoState | undefined =
        rawResourceBkTodo &&
        typeof rawResourceBkTodo === 'object' &&
        typeof rawResourceBkTodo.chapterId === 'string' &&
        Array.isArray(rawResourceBkTodo.tasks)
          ? {
              ...(rawResourceBkTodo as EngineResourceBaseKnowledgeTodoState),
              status:
                rawResourceBkTodo.status === 'running' ? 'paused' : rawResourceBkTodo.status,
              tasks: rawResourceBkTodo.tasks.map((t: any) =>
                t?.status === 'running'
                  ? { ...t, status: 'paused', error: t.error || 'Interrupted. Click Retry to continue.' }
                  : t,
              ),
            }
          : undefined;
      const rawResourcePhase3Report = m.resource_phase3_report ?? m.resourcePhase3Report;
      const rawResourcePhase3Todo = m.resource_phase3_todo ?? m.resourcePhase3Todo;
      const normalizedResourcePhase3Todo: EngineResourcePhase3TodoState | undefined =
        rawResourcePhase3Todo &&
        typeof rawResourcePhase3Todo === 'object' &&
        typeof rawResourcePhase3Todo.chapterId === 'string' &&
        Array.isArray(rawResourcePhase3Todo.tasks)
          ? {
              ...(rawResourcePhase3Todo as EngineResourcePhase3TodoState),
              status:
                rawResourcePhase3Todo.status === 'running'
                  ? 'paused'
                  : rawResourcePhase3Todo.status,
              tasks: rawResourcePhase3Todo.tasks.map((t: any) =>
                t?.status === 'running'
                  ? { ...t, status: 'paused', error: t.error || 'Interrupted. Click Retry to continue.' }
                  : t,
              ),
            }
          : undefined;
      return {
        id: typeof m.id === 'string' && m.id.trim() ? m.id.trim() : `${role[0]}-${index}`,
        role,
        text: legacyFeedbackPrompt
          ? ''
          : role === 'assistant'
            ? normalizeLooseAuraMessageBubbleText(m.text)
            : m.text,
        ...(m.is_bot || m.isBot ? { isBot: true } : {}),
        ...(m.is_mediator || m.mediator ? { mediator: true } : {}),
        ...(typeof m.worked_seconds === 'number'
          ? { workedSeconds: m.worked_seconds }
          : typeof m.workedSeconds === 'number'
            ? { workedSeconds: m.workedSeconds }
            : {}),
        ...(Array.isArray(m.choices) && m.choices.length > 0 ? { choices: m.choices } : {}),
        ...(m.choice_action || m.choiceAction
          ? { choiceAction: m.choice_action ?? m.choiceAction }
          : {}),
        ...(confirm && typeof confirm === 'object' && typeof confirm.targetId === 'string'
          ? { confirmAction: confirm }
          : {}),
        ...(saveFilesPrompt ? { saveFilesPrompt } : {}),
        ...(inlineInputPrompt ? { inlineInputPrompt } : {}),
        ...(rawGenResult && typeof rawGenResult === 'object' && typeof rawGenResult.proposalId === 'string'
          ? { generatedResult: rawGenResult as EngineGeneratedResultCard }
          : {}),
        ...(Array.isArray(rawPhase1Domains) && rawPhase1Domains.length > 0
          ? { phase1Domains: rawPhase1Domains as EngineOutlinePhase1DomainReport[] }
          : {}),
        ...(rawPhase2StructurePrompt && typeof rawPhase2StructurePrompt === 'object' && typeof rawPhase2StructurePrompt.title === 'string'
          ? { phase2StructurePromptForDomain: rawPhase2StructurePrompt as EngineOutlinePhase1DomainReport }
          : {}),
        ...(rawPhase2aReport && typeof rawPhase2aReport === 'object' && Array.isArray(rawPhase2aReport.subdomains)
          ? { phase2aReport: rawPhase2aReport as EngineOutlinePhase2AReport }
          : {}),
        ...(rawPhase2bReport && typeof rawPhase2bReport === 'object' && Array.isArray(rawPhase2bReport.chapters)
          ? { phase2bReport: rawPhase2bReport as EngineOutlinePhase2BReport }
          : {}),
        ...(Array.isArray(rawPhase2Units) && rawPhase2Units.length > 0
          ? { phase2Units: rawPhase2Units as EngineOutlinePhase2BReport[] }
          : {}),
        ...(rawPhase3TopicsPrompt && typeof rawPhase3TopicsPrompt === 'object' && Array.isArray(rawPhase3TopicsPrompt.chapters)
          ? { phase3TopicsPromptForReport: rawPhase3TopicsPrompt as EngineOutlinePhase2BReport }
          : {}),
        ...(rawPhase3Report && typeof rawPhase3Report === 'object' && Array.isArray(rawPhase3Report.chapters)
          ? { phase3Report: rawPhase3Report as EngineOutlinePhase3Report }
          : {}),
        ...(rawPhase4Report && typeof rawPhase4Report === 'object' && Array.isArray(rawPhase4Report.chapters)
          ? { phase4Report: rawPhase4Report as EngineOutlinePhase4Report }
          : {}),
        ...(rawPhase5SegmentsPrompt && typeof rawPhase5SegmentsPrompt === 'object' && Array.isArray(rawPhase5SegmentsPrompt.chapters)
          ? { phase5SegmentsPromptForReport: rawPhase5SegmentsPrompt as EngineOutlinePhase4Report }
          : {}),
        ...(rawPhase5Report && typeof rawPhase5Report === 'object' && Array.isArray(rawPhase5Report.chapters)
          ? { phase5Report: rawPhase5Report as EngineOutlinePhase5Report }
          : {}),
        ...(Array.isArray(rawAssessmentPhase1Domains) && rawAssessmentPhase1Domains.length > 0
          ? { assessmentPhase1Domains: rawAssessmentPhase1Domains as EngineAssessmentPhase1DomainReport[] }
          : {}),
        ...(Array.isArray(rawPresentPhase1Segments) && rawPresentPhase1Segments.length > 0
          ? { presentPhase1Segments: rawPresentPhase1Segments as EnginePresentPhase1SegmentReport[] }
          : {}),
        ...(rawLessonPhase1Report && typeof rawLessonPhase1Report === 'object' && typeof rawLessonPhase1Report.partId === 'string'
          ? { lessonPhase1Report: rawLessonPhase1Report as EngineLessonPhase1Report }
          : {}),
        ...(rawResourcePhase1Report &&
        typeof rawResourcePhase1Report === 'object' &&
        typeof rawResourcePhase1Report.chapterId === 'string'
          ? { resourcePhase1Report: rawResourcePhase1Report as EngineResourcePhase1Report }
          : {}),
        ...(rawResourcePhase2Report &&
        typeof rawResourcePhase2Report === 'object' &&
        typeof rawResourcePhase2Report.chapterId === 'string'
          ? { resourcePhase2Report: rawResourcePhase2Report as EngineResourcePhase2Report }
          : {}),
        ...(normalizedResourceBkTodo
          ? { resourceBaseKnowledgeTodo: normalizedResourceBkTodo }
          : {}),
        ...(rawResourcePhase3Report &&
        typeof rawResourcePhase3Report === 'object' &&
        typeof rawResourcePhase3Report.chapterId === 'string'
          ? { resourcePhase3Report: rawResourcePhase3Report as EngineResourcePhase3Report }
          : {}),
        ...(normalizedResourcePhase3Todo
          ? { resourcePhase3Todo: normalizedResourcePhase3Todo }
          : {}),
        ...(typeof (m.proposal_id ?? m.proposalId) === 'string'
          ? { proposalId: m.proposal_id ?? m.proposalId }
          : {}),
        ...(m.proposal_status || m.proposalStatus
          ? { proposalStatus: m.proposal_status ?? m.proposalStatus }
          : {}),
        ...((m.error_details || m.errorDetails) &&
        typeof (m.error_details ?? m.errorDetails) === 'object' &&
        typeof (m.error_details ?? m.errorDetails).endpoint === 'string'
          ? { errorDetails: (m.error_details ?? m.errorDetails) as EngineDiagnosticInfo }
          : {}),
        ...(Array.isArray(m.attachments) && m.attachments.length > 0
          ? { attachments: m.attachments }
          : {}),
        ...(typeof m.model === 'string' ? { model: m.model } : {}),
        ...(m.stage ? { stage: normalizeChatStage(m.stage) } : {}),
        ...(typeof m.created_at === 'string'
          ? { createdAt: m.created_at }
          : typeof m.createdAt === 'string'
            ? { createdAt: m.createdAt }
            : {}),
      };
    });
}

export function buildHistoryTree(
  rows: readonly Partial<EngineChatRow>[],
  subjectLookup?: ReadonlyMap<string, { subjectName: string; className: string }>,
  now = new Date(),
): EngineHistoryTreeWorkspace[] {
  const byWorkspace = new Map<
    string,
    {
      id: string;
      name: string;
      updatedAt: string;
      classId: string | null;
      subjectId: string | null;
      stagesMap: Map<EngineChatStage, EngineHistoryChatItem[]>;
    }
  >();

  const sortedRows = [...(rows ?? [])]
    .filter((r) => r && typeof r.id === 'string' && typeof r.workspace_id === 'string')
    .sort((a, b) => String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')));

  for (const row of sortedRows) {
    const wsId = String(row.workspace_id);
    const stage = normalizeChatStage(row.stage);
    const updatedAt = typeof row.updated_at === 'string' && row.updated_at ? row.updated_at : new Date(0).toISOString();
    const targetContext: EngineTargetContext =
      row.target_context && typeof row.target_context === 'object' && !Array.isArray(row.target_context)
        ? (row.target_context as EngineTargetContext)
        : {};
    const subjectId = typeof row.subject_id === 'string' ? row.subject_id : null;
    const classId = typeof row.class_id === 'string' ? row.class_id : null;

    const resolvedSubject =
      (subjectId && subjectLookup?.get(subjectId)) ||
      (targetContext.subjectName && targetContext.className
        ? { subjectName: targetContext.subjectName, className: targetContext.className }
        : null);
    const wsName = workspaceTitle(resolvedSubject);

    let ws = byWorkspace.get(wsId);
    if (!ws) {
      ws = {
        id: wsId,
        name: wsName,
        updatedAt,
        classId,
        subjectId,
        stagesMap: new Map(),
      };
      byWorkspace.set(wsId, ws);
    } else {
      if (ws.name === 'Workspace' && wsName !== 'Workspace') ws.name = wsName;
      if (!ws.subjectId && subjectId) ws.subjectId = subjectId;
      if (!ws.classId && classId) ws.classId = classId;
      if (updatedAt > ws.updatedAt) ws.updatedAt = updatedAt;
    }

    const stageChats = ws.stagesMap.get(stage) ?? [];
    stageChats.push({
      id: String(row.id),
      name: typeof row.title === 'string' && row.title.trim() ? row.title.trim() : 'New chat',
      timestamp: formatHistoryTimestamp(updatedAt, now),
      updatedAt,
      stage,
      workspaceId: wsId,
      classId,
      subjectId,
      targetContext,
    });
    ws.stagesMap.set(stage, stageChats);
  }

  return Array.from(byWorkspace.values())
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((ws) => ({
      id: ws.id,
      name: ws.name,
      timestamp: formatHistoryTimestamp(ws.updatedAt, now),
      updatedAt: ws.updatedAt,
      classId: ws.classId,
      subjectId: ws.subjectId,
      stages: Array.from(ws.stagesMap.entries()).map(([stage, chats]) => ({
        stage,
        chats: chats.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      })),
    }));
}
