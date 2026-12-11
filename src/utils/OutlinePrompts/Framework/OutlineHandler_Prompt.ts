import type { EngineTargetSnapshot } from '../../engineContextSnapshot';
import type {
  EngineOutlinePhase1DomainReport,
  EngineOutlinePhase2BReport,
  EngineOutlinePhase3Report,
  EngineOutlinePhase4Report,
  EngineOutlinePhase5Report,
} from '../../engineRequestHandler';
import {
  getPhase1PromptCatalogueEntries,
  getPhase2PromptCatalogueEntries,
  getPhase3PromptCatalogueEntries,
  getPhase4PromptCatalogueEntries,
  getPhase5PromptCatalogueEntries,
  getPhase6PromptCatalogueEntries,
  getSurgicalPromptCatalogueEntries,
  type OutlinePromptId,
} from './promptCatalogue';
import {
  checkPhase1PreconditionGate,
  detectOutlineSurgicalTargetLevel,
  detectPhase2OptionMode,
  detectPhase3OptionMode,
  detectPhase5OptionMode,
  type OutlineSurgicalTargetLevel,
  type Phase1PromptContext,
  type Phase2PromptContext,
  type Phase2StructureOptionMode,
  type Phase3PromptContext,
  type Phase3TopicOptionMode,
  type Phase4PromptContext,
  type Phase5PromptContext,
  type Phase5SegmentOptionMode,
  type Phase6PromptContext,
  type SurgicalPromptContext,
} from './shared';
import { buildPhase1EmptyPrompt } from '../PhasesMode/Input/Empty/Phase1_Prompt';
import { buildPhase1ExistingPrompt } from '../PhasesMode/Input/Existing/Phase1_Prompt';
import { buildPhase1EditPrompt } from '../PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt';
import { buildPhase1ChatPrompt } from '../PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt';
import { buildPhase2EmptyPrompt } from '../PhasesMode/Input/Empty/Phase2_Prompt';
import { buildPhase2ExistingPrompt } from '../PhasesMode/Input/Existing/Phase2_Prompt';
import { buildPhase2EditPrompt } from '../PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt';
import { buildPhase2ChatPrompt } from '../PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt';
import { buildPhase3EmptyPrompt } from '../PhasesMode/Input/Empty/Phase3_Prompt';
import { buildPhase3ExistingPrompt } from '../PhasesMode/Input/Existing/Phase3_Prompt';
import { buildPhase3EditPrompt } from '../PhasesMode/Feedback/PhaseEdits/Phase3_Edit_Prompt';
import { buildPhase3ChatPrompt } from '../PhasesMode/Feedback/PhaseChats/Phase3_Chat_Prompt';
import { buildPhase4EmptyPrompt } from '../PhasesMode/Input/Empty/Phase4_Prompt';
import { buildPhase4ExistingPrompt } from '../PhasesMode/Input/Existing/Phase4_Prompt';
import { buildPhase4EditPrompt } from '../PhasesMode/Feedback/PhaseEdits/Phase4_Edit_Prompt';
import { buildPhase4ChatPrompt } from '../PhasesMode/Feedback/PhaseChats/Phase4_Chat_Prompt';
import { buildPhase5EmptyPrompt } from '../PhasesMode/Input/Empty/Phase5_Prompt';
import { buildPhase5ExistingPrompt } from '../PhasesMode/Input/Existing/Phase5_Prompt';
import { buildPhase5EditPrompt } from '../PhasesMode/Feedback/PhaseEdits/Phase5_Edit_Prompt';
import { buildPhase5ChatPrompt } from '../PhasesMode/Feedback/PhaseChats/Phase5_Chat_Prompt';
import { buildPhase6EmptyPrompt } from '../PhasesMode/Input/Empty/Phase6_Prompt';
import { buildPhase6ExistingPrompt } from '../PhasesMode/Input/Existing/Phase6_Prompt';
import { buildPhase6EditPrompt } from '../PhasesMode/Feedback/PhaseEdits/Phase6_Edit_Prompt';
import { buildPhase6ChatPrompt } from '../PhasesMode/Feedback/PhaseChats/Phase6_Chat_Prompt';
import { buildUnitSurgicalPrompt } from '../SurgicalMode/Unit_Surgical_Prompt';
import { buildChapterSurgicalPrompt } from '../SurgicalMode/Chapter_Surgical_Prompt';
import { buildTopicSurgicalPrompt } from '../SurgicalMode/Topic_Surgical_Prompt';
import { buildSegmentSurgicalPrompt } from '../SurgicalMode/Segment_Surgical_Prompt';

export interface OutlineHandlerState {
  hasUploadedSyllabus: boolean;
  hasApprovedTextbook: boolean;
  hasExistingOutline: boolean;
  activePhase: 1 | 2 | 3 | 4 | 5 | 6;
  activeFeedbackPhase?: 1 | 2 | 3 | 4 | 5 | 6 | null;
  activeDomainId?: string | null;
  activeDomainTitle?: string | null;
  hasPhase1Domains: boolean;
  phase1Completed: boolean;
  explicitFeedbackMode?: 'edit' | 'chat' | null;
  /** Read by the Phase 2 classifier prompt only: whether the focused Domain already has Phase 2 Units. */
  hasPhase2UnitsForActiveDomain?: boolean;
  /** Read by the Phase 3 classifier prompt only: whether the focused Unit already has a Phase 3 report. */
  hasPhase3ReportForActiveUnit?: boolean;
  /** Read by the Phase 4 classifier prompt only: whether the focused Unit already has a Phase 4 report. */
  hasPhase4ReportForActiveUnit?: boolean;
  /** Read by the Phase 5 classifier prompt only: whether the focused Unit already has a Phase 5 report. */
  hasPhase5ReportForActiveUnit?: boolean;
  /** Read by the Phase 6 classifier prompt only: whether the focused Unit already has a pending Phase 6 proposal. */
  hasPendingPhase6Proposal?: boolean;
}

/** The signal that decided a deterministic route, so callers can tell explicit intent from the fallback default. */
export type OutlineRouteSignal =
  | 'precondition_gate'
  | 'explicit_feedback_mode'
  | 'initial_or_rerun'
  | 'option_switch'
  | 'polite_modal_edit'
  | 'acknowledgement'
  | 'interrogative_question'
  | 'inquiry_phrase'
  | 'mutation_verb'
  | 'question_mark'
  | 'default_fallback';

export interface OutlinePhase1RouteResult {
  routeType:
    | 'precondition_gate'
    | 'input_empty'
    | 'input_existing'
    | 'feedback_edit'
    | 'feedback_chat';
  promptId: OutlinePromptId | null;
  targetDomainId?: string | null;
  targetDomainTitle?: string | null;
  matchedBy: OutlineRouteSignal;
  reason: string;
}

export interface OutlinePhase2HandlerState {
  hasExistingOutline: boolean;
  activePhase: 1 | 2 | 3 | 4 | 5 | 6;
  activeFeedbackPhase?: 1 | 2 | 3 | 4 | 5 | 6 | null;
  activeUnitId?: string | null;
  activeUnitTitle?: string | null;
  hasPhase2UnitsForActiveDomain: boolean;
  phase1Completed: boolean;
  phase2Completed?: boolean;
  explicitFeedbackMode?: 'edit' | 'chat' | null;
  explicitOptionMode?: Phase2StructureOptionMode | null;
}

export interface OutlinePhase2RouteResult {
  routeType:
    | 'input_empty'
    | 'input_existing'
    | 'feedback_edit'
    | 'feedback_chat';
  promptId: OutlinePromptId;
  optionMode: Phase2StructureOptionMode;
  targetUnitId?: string | null;
  targetUnitTitle?: string | null;
  matchedBy: OutlineRouteSignal;
  reason: string;
}

export interface OutlinePhase3HandlerState {
  hasExistingOutline: boolean;
  activePhase: 1 | 2 | 3 | 4 | 5 | 6;
  activeFeedbackPhase?: 1 | 2 | 3 | 4 | 5 | 6 | null;
  activeUnitId?: string | null;
  activeUnitTitle?: string | null;
  hasPhase3ReportForActiveUnit: boolean;
  phase2Completed: boolean;
  phase3Completed?: boolean;
  explicitFeedbackMode?: 'edit' | 'chat' | null;
  explicitOptionMode?: Phase3TopicOptionMode | null;
}

export interface OutlinePhase3RouteResult {
  routeType:
    | 'input_empty'
    | 'input_existing'
    | 'feedback_edit'
    | 'feedback_chat';
  promptId: OutlinePromptId;
  optionMode: Phase3TopicOptionMode;
  targetUnitId?: string | null;
  targetUnitTitle?: string | null;
  matchedBy: OutlineRouteSignal;
  reason: string;
}

export interface OutlinePhase4HandlerState {
  hasExistingOutline: boolean;
  activePhase: 1 | 2 | 3 | 4 | 5 | 6;
  activeFeedbackPhase?: 1 | 2 | 3 | 4 | 5 | 6 | null;
  activeUnitId?: string | null;
  activeUnitTitle?: string | null;
  hasPhase4ReportForActiveUnit: boolean;
  phase3Completed: boolean;
  phase4Completed?: boolean;
  explicitFeedbackMode?: 'edit' | 'chat' | null;
}

export interface OutlinePhase4RouteResult {
  routeType:
    | 'input_empty'
    | 'input_existing'
    | 'feedback_edit'
    | 'feedback_chat';
  promptId: OutlinePromptId;
  targetUnitId?: string | null;
  targetUnitTitle?: string | null;
  matchedBy: OutlineRouteSignal;
  reason: string;
}

export interface OutlinePhase5HandlerState {
  hasExistingOutline: boolean;
  activePhase: 1 | 2 | 3 | 4 | 5 | 6;
  activeFeedbackPhase?: 1 | 2 | 3 | 4 | 5 | 6 | null;
  activeUnitId?: string | null;
  activeUnitTitle?: string | null;
  hasPhase5ReportForActiveUnit: boolean;
  phase4Completed: boolean;
  phase5Completed?: boolean;
  explicitFeedbackMode?: 'edit' | 'chat' | null;
  explicitOptionMode?: Phase5SegmentOptionMode | null;
}

export interface OutlinePhase5RouteResult {
  routeType:
    | 'input_empty'
    | 'input_existing'
    | 'feedback_edit'
    | 'feedback_chat';
  promptId: OutlinePromptId;
  optionMode: Phase5SegmentOptionMode;
  targetUnitId?: string | null;
  targetUnitTitle?: string | null;
  matchedBy: OutlineRouteSignal;
  reason: string;
}

export interface OutlinePhase6HandlerState {
  hasExistingOutline: boolean;
  activePhase: 1 | 2 | 3 | 4 | 5 | 6;
  activeFeedbackPhase?: 1 | 2 | 3 | 4 | 5 | 6 | null;
  activeUnitId?: string | null;
  activeUnitTitle?: string | null;
  hasPendingPhase6Proposal: boolean;
  phase5Completed: boolean;
  explicitFeedbackMode?: 'edit' | 'chat' | null;
}

export interface OutlinePhase6RouteResult {
  routeType:
    | 'input_empty'
    | 'input_existing'
    | 'feedback_edit'
    | 'feedback_chat';
  promptId: OutlinePromptId;
  targetUnitId?: string | null;
  targetUnitTitle?: string | null;
  matchedBy: OutlineRouteSignal;
  reason: string;
}

export interface OutlineLLMRouteDecision {
  reason: string;
  intent: 'input_empty' | 'input_existing' | 'phase_edit' | 'phase_chat';
  targetPhase: 1 | 2 | 3 | 4 | 5 | 6;
  targetDomainTitle?: string | null;
  routeId: OutlinePromptId;
}

const PHASE1_FULL_RERUN_RE =
  /\b(?:re-?run\s+phase\s*1|start\s+phase\s*1\s+over|re-?audit\s+all\s+domains|regenerate\s+(?:all\s+)?phase\s*1)\b/i;

const PHASE1_POLITE_MODAL_EDIT_RE =
  /\b(?:(?:can|could|would|should)\s+(?:you|we)\s+(?:please\s+)?|why\s+don'?t\s+(?:we|you)\s+)(?:move|reclassify|change|rename|retitle|add|include|insert|remove|delete|drop|exclude|merge|combine|split|divide|keep|retain|skip|upgrade|synthesize|mark\s+as|put\s+in|shift\s+to|update|edit|revise|modify)\b/i;

const PHASE1_EDIT_MUTATION_RE =
  /\b(?:move|reclassify|change|rename|retitle|add|include|insert|remove|delete|drop|exclude|merge|combine|split|divide|keep|retain|skip|upgrade|synthesize|mark\s+as|put\s+(?:it\s+)?(?:in|into|under)|shift\s+(?:it\s+)?(?:to|into)|update\s+(?:the\s+)?(?:summary|sections?|domain|subdomain|title|warnings?|scope)|edit|revise|modify|reword|rewrite)\b/i;

const PHASE1_CHAT_INQUIRY_RE =
  /\b(?:why\s+is|why\s+was|why\s+did|why\s+are|what\s+does|what\s+is|which\s+textbook|where\s+in\s+the|how\s+many|explain\s+why|tell\s+me\s+more|show\s+me\s+the\s+difference|can\s+you\s+explain|what\s+happens\s+if|how\s+does\s+this\s+align)\b/i;

function stripPastTenseInquiryVerbs(text: string): string {
  return text
    .replace(
      /\bwhy\s+(?:did\s+you|have\s+you)\s+(?:move|reclassify|change|rename|retitle|add|include|insert|remove|delete|drop|exclude|merge|combine|split|divide|keep|retain|skip|upgrade|synthesize|put|shift)\b/gi,
      'why did you',
    )
    .replace(
      /\bwhy\s+(?:was|were|is|are)\s+(?:[^?.,;]{1,50}?)\s+(?:moved|reclassified|changed|renamed|retitled|added|included|inserted|removed|deleted|dropped|excluded|merged|combined|split|divided|kept|retained|skipped|upgraded|synthesized|put|shifted)\b/gi,
      'why was it',
    );
}

const PHASE2_OPTION_SWITCH_OR_INIT_RE =
  /\b(?:Approved\s+Domain|Proceed\s+with)\s+"[^"]+"[\s\S]*\bPhase\s*2\b|\bsuggested\s+unit\s*(?:&|and)\s*chapter\b|\badopt\s+the\s+domain\s+as\s+the\s+unit\b|\buse\s+the\s+subdomains?\s+as\s+units\b|\bswitch\s+to\s+option\s*[abcde]\b|\buse\s+option\s*[abcde]\b|\bre-?run\s+phase\s*2\b/i;

const PHASE2_POLITE_MODAL_EDIT_RE =
  /\b(?:(?:can|could|would|should)\s+(?:you|we)\s+(?:please\s+)?|why\s+don'?t\s+(?:we|you)\s+)(?:rename|retitle|call|name|merge|combine|split|divide|reorder|re-order|swap|move|put|shift|add|insert|include|remove|delete|drop|exclude|change|update|edit|revise|modify|keep)\b/i;

const PHASE2_EDIT_MUTATION_RE =
  /\b(?:rename|retitle|call\s+(?:the\s+unit|this\s+unit|chapter)|name\s+(?:the\s+unit|this\s+unit|chapter)|merge|combine|split|divide|reorder|re-order|swap|move\s+(?:chapter|section|unit)|put\s+(?:chapter|section)|shift|add\s+(?:a\s+)?(?:chapter|section|unit)|insert|remove\s+(?:chapter|section)|delete|drop|change|update|edit|revise|modify|switch\s+(?:the\s+)?(?:order|chapters?)|reverse\s+(?:the\s+)?order)\b/i;

const PHASE2_CHAT_INQUIRY_RE =
  /\b(?:why\s+is|why\s+was|why\s+did|why\s+are|what\s+does|what\s+is\s+covered|which\s+textbook|where\s+is|how\s+many|how\s+much\s+textbook|is\s+chapter\s+\d+\s+too\s+long|is\s+chapter\s+\d+\s+overloaded|explain\s+the\s+order|explain\s+why|tell\s+me\s+more|show\s+me)\b/i;

const PHASE3_OPTION_SWITCH_OR_INIT_RE =
  /\bConfirmed\s+Course\s+Structure\b[\s\S]*\bPhase\s*3\b|\bselectPhase3Mode:(?:suggested|sections|custom|other)\b|\bdraft\s+a\s+suggested\s+topic\s+list\b|\buse\s+the\s+chapter\s+sections\s+(?:directly\s+)?as\s+(?:the\s+)?topic\s+titles\b|\bswitch\s+to\s+option\s*[abcd]\b|\buse\s+option\s*[abcd]\b|\bre-?run\s+phase\s*3\b/i;

const PHASE3_POLITE_MODAL_EDIT_RE =
  /\b(?:(?:can|could|would|should)\s+(?:you|we)\s+(?:please\s+)?|why\s+don'?t\s+(?:we|you)\s+)(?:rename|retitle|call|name|merge|combine|split|divide|reorder|re-order|swap|move|put|shift|add|insert|include|remove|delete|drop|exclude|change|update|edit|revise|modify|rewrite|reword|align|cover|map)\b/i;

const PHASE3_EDIT_MUTATION_RE =
  /\b(?:rename|retitle|merge|combine|split|divide|reorder|re-order|swap|move\s+(?:topic|objective|prerequisite)|add\s+(?:a\s+)?(?:topic|objective|prerequisite)|insert|remove\s+(?:topic|objective|prerequisite)|delete|drop|change|update|edit|revise|modify|rewrite|reword|use\s+(?:the\s+)?(?:chapter\s+)?sections\s+as\s+(?:the\s+)?topics?|cover\s+objective\s*\d|align\s+topic)\b/i;

const PHASE3_CHAT_INQUIRY_RE =
  /\b(?:why\s+is|why\s+was|why\s+did|why\s+are|what\s+does|what\s+is|which\s+objective|which\s+topic|which\s+textbook|where\s+is|how\s+many|how\s+does|is\s+objective|are\s+all\s+4\s+objectives|explain\s+why|explain\s+how|tell\s+me\s+more|show\s+me)\b/i;

const PHASE4_INIT_OR_RESUME_RE =
  /\bConfirmed\s+Chapter\s+(?:Pedagogical\s+)?Contents\b[\s\S]*\bPhase\s*4\b|\bproceed\s+to\s+phase\s*4\b|\bresume\s+phase\s*4\b|\bre-?run\s+phase\s*4\b|\bstart\s+phase\s*4\b/i;

const PHASE4_POLITE_MODAL_EDIT_RE =
  /\b(?:(?:can|could|would|should)\s+(?:you|we)\s+(?:please\s+)?|why\s+don'?t\s+(?:we|you)\s+)(?:refine|remap|re-map|map|merge|combine|split|divide|rename|retitle|add|insert|include|remove|delete|drop|change|update|edit|revise|modify|rewrite|reword|expand|shorten|clean|segment)\b/i;

const PHASE4_EDIT_MUTATION_RE =
  /\b(?:refine|remap|re-map|merge|combine|split|divide|rename|retitle|add\s+(?:a\s+|an\s+)?(?:header|segment|analogy|example|trick|walkthrough|comment|content)|insert|remove\s+(?:header|segment)|delete|drop|change|update|edit|revise|modify|rewrite|reword|expand|shorten|keep\s+as\s+\d+\s+segment)\b/i;

const PHASE4_CHAT_INQUIRY_RE =
  /\b(?:why\s+is|why\s+was|why\s+did|why\s+are|what\s+is|what\s+does|which\s+header|which\s+segment|which\s+textbook|where\s+is|how\s+many|how\s+does|explain\s+why|explain\s+how|explain\s+the|tell\s+me\s+more|show\s+me)\b/i;

const PHASE5_OPTION_SWITCH_OR_INIT_RE =
  /\bConfirmed\s+(?:Content\s+Mapping|Mapped\s+Contents)\b[\s\S]*\bPhase\s*5\b|\bselectPhase5Mode:(?:planned|objectives|sections|headers|custom|other)\b|\buse\s+(?:the\s+)?planned\s+micro-objective\s+segment\s+titles\b|\buse\s+(?:the\s+)?aligned\s+objectives?\s+(?:of\s+each\s+topic\s+|under\s+each\s+topic\s+)?as\s+(?:its\s+|the\s+)?segment(?:\s+titles)?\b|\buse\s+(?:the\s+)?(?:topic\s+)?sections\s+under\s+(?:each\s+|the\s+)?topics?\s+as\s+(?:the\s+)?segment\s+titles\b|\buse\s+(?:the\s+)?mapped\s+source\s+headings\s+under\s+each\s+topic\s+as\s+(?:the\s+)?segment\s+titles\b|\bswitch\s+to\s+option\s*[abcdef]\b|\buse\s+option\s*[abcdef]\b|\bresume\s+phase\s*5\b|\bre-?run\s+phase\s*5\b|\bstart\s+phase\s*5\b/i;

const PHASE5_POLITE_MODAL_EDIT_RE =
  /\b(?:(?:can|could|would|should)\s+(?:you|we)\s+(?:please\s+)?|why\s+don'?t\s+(?:we|you)\s+)(?:refine|split|divide|merge|combine|rename|retitle|reorder|re-order|swap|add|insert|include|remove|delete|drop|change|update|edit|revise|modify|rewrite|reword|expand|shorten)\b/i;

const PHASE5_EDIT_MUTATION_RE =
  /\b(?:refine|split|divide|merge|combine|rename|retitle|reorder|re-order|swap|add\s+(?:a\s+|an\s+)?(?:segment|scene|example|analogy|comment|content)|insert|remove\s+(?:segment|scene)|delete|drop|change|update|edit|revise|modify|rewrite|reword|expand|shorten)\b/i;

const PHASE5_CHAT_INQUIRY_RE =
  /\b(?:why\s+is|why\s+was|why\s+did|why\s+are|what\s+is|what\s+does|which\s+segment|which\s+header|which\s+textbook|where\s+is|how\s+many|how\s+does|explain\s+why|explain\s+how|explain\s+the|tell\s+me\s+more|show\s+me)\b/i;

const PHASE6_INIT_OR_RERUN_RE =
  /\bConfirmed\s+(?:Segmentation|Segments)\b[\s\S]*\bPhase\s*6\b|\bproceed\s+to\s+phase\s*6\b|\bre-?run\s+phase\s*6\b|\bstart\s+phase\s*6\b|\bcompile\s+(?:the\s+)?(?:confirmed\s+)?(?:unit|curriculum|outline|schema)\b/i;

const PHASE6_POLITE_MODAL_EDIT_RE =
  /\b(?:(?:can|could|would|should)\s+(?:you|we)\s+(?:please\s+)?|why\s+don'?t\s+(?:we|you)\s+)(?:refine|update|change|edit|revise|modify|include|add|remove|keep|preserve|rename|retitle|adjust)\b/i;

const PHASE6_EDIT_MUTATION_RE =
  /\b(?:refine|update|change|edit|revise|modify|include|add|remove|preserve|rename|retitle|adjust)\b/i;

const PHASE6_CHAT_INQUIRY_RE =
  /\b(?:why\s+is|why\s+was|why\s+did|what\s+is|what\s+does|what\s+gets|which\s+unit|which\s+chapter|how\s+many|how\s+does|will\s+existing|explain\s+why|explain\s+how|explain\s+the|tell\s+me\s+more|show\s+me)\b/i;

const ACKNOWLEDGEMENT_ONLY_RE =
  /^(?:ok(?:ay)?|thanks?(?:\s+you)?|thank\s+you(?:\s+so\s+much)?|great|perfect|nice|cool|awesome|got\s+it|understood|noted|sounds\s+good|looks\s+good|alright|all\s+right)(?:[\s,!.]+(?:ok(?:ay)?|thanks?(?:\s+you)?|thank\s+you|great|perfect|nice|cool|awesome))*[\s!.]*$/i;

// A wh-question asks about the report even when it names a mutation ("How come you split Subdomain 2?"), while
// suggestion idioms such as "Why not merge…?" or "How about…?" are requests.
const INTERROGATIVE_LEAD_RE = /^(?:why|how|what|which|where|when|who|whose)\b/i;
const SUGGESTION_LEAD_RE = /^(?:why\s+(?:not|don'?t)|how\s+about|what\s+about)\b/i;
const ENDS_WITH_QUESTION_RE = /\?["'”’)\s]*$/;

type OutlineFeedbackSignal = Extract<
  OutlineRouteSignal,
  | 'polite_modal_edit'
  | 'acknowledgement'
  | 'interrogative_question'
  | 'inquiry_phrase'
  | 'mutation_verb'
  | 'question_mark'
  | 'default_fallback'
>;

const FEEDBACK_ROUTE_REASONS: Record<OutlineFeedbackSignal, string> = {
  polite_modal_edit: 'Polite modal request contains a structural mutation verb.',
  acknowledgement: 'Acknowledgement-only message; answering read-only without changing the report.',
  interrogative_question: 'Wh-question about the active report; answering read-only.',
  inquiry_phrase: 'Explanatory or diagnostic question with zero mutation verbs.',
  mutation_verb: 'Message contains a structural edit directive.',
  question_mark: 'Question-form inquiry on the active report.',
  default_fallback: 'Defaulting active statement feedback to an in-place edit.',
};

/** Edit vs. read-only chat for feedback on an active phase report, shared by the Phase 1 and Phase 2 routers. */
function classifyOutlineFeedback(
  cleaned: string,
  patterns: { politeModalEdit: RegExp; mutation: RegExp; inquiry: RegExp },
): { mode: 'edit' | 'chat'; matchedBy: OutlineFeedbackSignal } {
  if (patterns.politeModalEdit.test(cleaned)) return { mode: 'edit', matchedBy: 'polite_modal_edit' };
  if (ACKNOWLEDGEMENT_ONLY_RE.test(cleaned)) return { mode: 'chat', matchedBy: 'acknowledgement' };
  if (
    ENDS_WITH_QUESTION_RE.test(cleaned) &&
    INTERROGATIVE_LEAD_RE.test(cleaned) &&
    !SUGGESTION_LEAD_RE.test(cleaned)
  ) {
    return { mode: 'chat', matchedBy: 'interrogative_question' };
  }
  const hasMutationVerb = patterns.mutation.test(stripPastTenseInquiryVerbs(cleaned));
  if (patterns.inquiry.test(cleaned) && !hasMutationVerb) return { mode: 'chat', matchedBy: 'inquiry_phrase' };
  if (hasMutationVerb) return { mode: 'edit', matchedBy: 'mutation_verb' };
  if (cleaned.endsWith('?')) return { mode: 'chat', matchedBy: 'question_mark' };
  return { mode: 'edit', matchedBy: 'default_fallback' };
}

const PHASE1_PROMPT_BY_ROUTE: Record<OutlinePhase1RouteResult['routeType'], OutlinePromptId | null> = {
  precondition_gate: null,
  input_empty: 'PhasesMode/Input/Empty/Phase1_Prompt',
  input_existing: 'PhasesMode/Input/Existing/Phase1_Prompt',
  feedback_edit: 'PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt',
  feedback_chat: 'PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt',
};

const PHASE2_PROMPT_BY_ROUTE: Record<OutlinePhase2RouteResult['routeType'], OutlinePromptId> = {
  input_empty: 'PhasesMode/Input/Empty/Phase2_Prompt',
  input_existing: 'PhasesMode/Input/Existing/Phase2_Prompt',
  feedback_edit: 'PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt',
  feedback_chat: 'PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt',
};

const PHASE3_PROMPT_BY_ROUTE: Record<OutlinePhase3RouteResult['routeType'], OutlinePromptId> = {
  input_empty: 'PhasesMode/Input/Empty/Phase3_Prompt',
  input_existing: 'PhasesMode/Input/Existing/Phase3_Prompt',
  feedback_edit: 'PhasesMode/Feedback/PhaseEdits/Phase3_Edit_Prompt',
  feedback_chat: 'PhasesMode/Feedback/PhaseChats/Phase3_Chat_Prompt',
};

const PHASE4_PROMPT_BY_ROUTE: Record<OutlinePhase4RouteResult['routeType'], OutlinePromptId> = {
  input_empty: 'PhasesMode/Input/Empty/Phase4_Prompt',
  input_existing: 'PhasesMode/Input/Existing/Phase4_Prompt',
  feedback_edit: 'PhasesMode/Feedback/PhaseEdits/Phase4_Edit_Prompt',
  feedback_chat: 'PhasesMode/Feedback/PhaseChats/Phase4_Chat_Prompt',
};

const PHASE5_PROMPT_BY_ROUTE: Record<OutlinePhase5RouteResult['routeType'], OutlinePromptId> = {
  input_empty: 'PhasesMode/Input/Empty/Phase5_Prompt',
  input_existing: 'PhasesMode/Input/Existing/Phase5_Prompt',
  feedback_edit: 'PhasesMode/Feedback/PhaseEdits/Phase5_Edit_Prompt',
  feedback_chat: 'PhasesMode/Feedback/PhaseChats/Phase5_Chat_Prompt',
};

const PHASE6_PROMPT_BY_ROUTE: Record<OutlinePhase6RouteResult['routeType'], OutlinePromptId> = {
  input_empty: 'PhasesMode/Input/Empty/Phase6_Prompt',
  input_existing: 'PhasesMode/Input/Existing/Phase6_Prompt',
  feedback_edit: 'PhasesMode/Feedback/PhaseEdits/Phase6_Edit_Prompt',
  feedback_chat: 'PhasesMode/Feedback/PhaseChats/Phase6_Chat_Prompt',
};

/**
 * Deterministic fast-path router for Outline Phase 1 (0 extra LLM calls).
 */
export function resolveOutlinePhase1Route(
  userPrompt: string,
  state: OutlineHandlerState,
): OutlinePhase1RouteResult {
  const cleaned = String(userPrompt ?? '').trim();
  const routeTo = (
    routeType: OutlinePhase1RouteResult['routeType'],
    matchedBy: OutlineRouteSignal,
    reason: string,
  ): OutlinePhase1RouteResult => ({
    routeType,
    promptId: PHASE1_PROMPT_BY_ROUTE[routeType],
    targetDomainId: state.activeDomainId ?? null,
    targetDomainTitle: state.activeDomainTitle ?? null,
    matchedBy,
    reason,
  });
  const inputRouteType = state.hasExistingOutline ? 'input_existing' : 'input_empty';

  // 1. Precondition Gate Check
  if (!state.hasUploadedSyllabus || !state.hasApprovedTextbook) {
    return routeTo(
      'precondition_gate',
      'precondition_gate',
      'Missing uploaded official syllabus or approved textbook document.',
    );
  }

  // 2. Explicit Feedback Mode override when set on status
  if (state.explicitFeedbackMode && state.hasPhase1Domains) {
    return state.explicitFeedbackMode === 'edit'
      ? routeTo('feedback_edit', 'explicit_feedback_mode', 'Explicit Phase 1 Feedback Edit mode active.')
      : routeTo('feedback_chat', 'explicit_feedback_mode', 'Explicit Phase 1 Feedback Chat mode active.');
  }

  // 3. Initial Phase 1 Input Execution or Explicit Full Re-Run
  if ((!state.hasPhase1Domains && !state.phase1Completed) || PHASE1_FULL_RERUN_RE.test(cleaned)) {
    return routeTo(
      inputRouteType,
      'initial_or_rerun',
      state.hasExistingOutline
        ? 'Existing outline detected; routing to Phase 1 Tri-Source Reconciliation & Audit.'
        : 'Greenfield outline detected; routing to Phase 1 Syllabus Alignment & Gap Analysis.',
    );
  }

  // 4. Active Phase 1 Feedback Routing (when Phase 1 Domains exist and Phase 1 is active/focused)
  if (state.hasPhase1Domains && (state.activePhase === 1 || state.activeFeedbackPhase === 1)) {
    const feedback = classifyOutlineFeedback(cleaned, {
      politeModalEdit: PHASE1_POLITE_MODAL_EDIT_RE,
      mutation: PHASE1_EDIT_MUTATION_RE,
      inquiry: PHASE1_CHAT_INQUIRY_RE,
    });
    return routeTo(
      feedback.mode === 'edit' ? 'feedback_edit' : 'feedback_chat',
      feedback.matchedBy,
      `Phase 1 Domain report: ${FEEDBACK_ROUTE_REASONS[feedback.matchedBy]}`,
    );
  }

  // Default fallback to Phase 1 Input
  return routeTo(
    inputRouteType,
    'default_fallback',
    state.hasExistingOutline ? 'Default Phase 1 Existing-Outline route.' : 'Default Phase 1 Greenfield route.',
  );
}

export const resolveOutlinePromptRoute = resolveOutlinePhase1Route;

/**
 * Deterministic fast-path router for Outline Phase 2 (0 extra LLM calls).
 */
export function resolveOutlinePhase2Route(
  userPrompt: string,
  state: OutlinePhase2HandlerState,
): OutlinePhase2RouteResult {
  const cleaned = String(userPrompt ?? '').trim();
  const optionMode = state.explicitOptionMode ?? detectPhase2OptionMode(cleaned);
  const routeTo = (
    routeType: OutlinePhase2RouteResult['routeType'],
    matchedBy: OutlineRouteSignal,
    reason: string,
  ): OutlinePhase2RouteResult => ({
    routeType,
    promptId: PHASE2_PROMPT_BY_ROUTE[routeType],
    optionMode,
    targetUnitId: state.activeUnitId ?? null,
    targetUnitTitle: state.activeUnitTitle ?? null,
    matchedBy,
    reason,
  });
  const inputRouteType = state.hasExistingOutline ? 'input_existing' : 'input_empty';
  const inputRouteReason = state.hasExistingOutline
    ? `Routing to Existing-Outline Phase 2 Course Structure with optionMode="${optionMode}".`
    : `Routing to Greenfield Phase 2 Course Structure with optionMode="${optionMode}".`;

  // 1. Explicit Feedback Mode override when set on status
  if (state.explicitFeedbackMode && state.hasPhase2UnitsForActiveDomain) {
    return state.explicitFeedbackMode === 'edit'
      ? routeTo('feedback_edit', 'explicit_feedback_mode', 'Explicit Phase 2 Feedback Edit mode active.')
      : routeTo('feedback_chat', 'explicit_feedback_mode', 'Explicit Phase 2 Feedback Chat mode active.');
  }

  // 2. Initial Phase 2 Structure Generation or Option Switch (Options A, B, C, D, E)
  if (!state.hasPhase2UnitsForActiveDomain) {
    return routeTo(inputRouteType, 'initial_or_rerun', inputRouteReason);
  }
  if (PHASE2_OPTION_SWITCH_OR_INIT_RE.test(cleaned)) {
    return routeTo(inputRouteType, 'option_switch', inputRouteReason);
  }

  // 3. Active Phase 2 Feedback Routing (Edit vs. Chat)
  if (state.activePhase === 2 || state.activeFeedbackPhase === 2) {
    const feedback = classifyOutlineFeedback(cleaned, {
      politeModalEdit: PHASE2_POLITE_MODAL_EDIT_RE,
      mutation: PHASE2_EDIT_MUTATION_RE,
      inquiry: PHASE2_CHAT_INQUIRY_RE,
    });
    return routeTo(
      feedback.mode === 'edit' ? 'feedback_edit' : 'feedback_chat',
      feedback.matchedBy,
      `Phase 2 Unit & Chapter structure: ${FEEDBACK_ROUTE_REASONS[feedback.matchedBy]}`,
    );
  }

  return routeTo(
    inputRouteType,
    'default_fallback',
    state.hasExistingOutline ? 'Default Phase 2 Existing-Outline route.' : 'Default Phase 2 Greenfield route.',
  );
}

/**
 * Deterministic fast-path router for Outline Phase 3 (0 extra LLM calls).
 */
export function resolveOutlinePhase3Route(
  userPrompt: string,
  state: OutlinePhase3HandlerState,
): OutlinePhase3RouteResult {
  const cleaned = String(userPrompt ?? '').trim();
  const optionMode = state.explicitOptionMode ?? detectPhase3OptionMode(cleaned);
  const routeTo = (
    routeType: OutlinePhase3RouteResult['routeType'],
    matchedBy: OutlineRouteSignal,
    reason: string,
  ): OutlinePhase3RouteResult => ({
    routeType,
    promptId: PHASE3_PROMPT_BY_ROUTE[routeType],
    optionMode,
    targetUnitId: state.activeUnitId ?? null,
    targetUnitTitle: state.activeUnitTitle ?? null,
    matchedBy,
    reason,
  });
  const inputRouteType = state.hasExistingOutline ? 'input_existing' : 'input_empty';
  const inputRouteReason = state.hasExistingOutline
    ? `Routing to Existing-Outline Phase 3 Chapter Pedagogical Contents with optionMode="${optionMode}".`
    : `Routing to Greenfield Phase 3 Chapter Pedagogical Contents with optionMode="${optionMode}".`;

  // 1. Explicit Feedback Mode override when set on status
  if (state.explicitFeedbackMode && state.hasPhase3ReportForActiveUnit) {
    return state.explicitFeedbackMode === 'edit'
      ? routeTo('feedback_edit', 'explicit_feedback_mode', 'Explicit Phase 3 Feedback Edit mode active.')
      : routeTo('feedback_chat', 'explicit_feedback_mode', 'Explicit Phase 3 Feedback Chat mode active.');
  }

  // 2. Initial Phase 3 Contents Generation or Option Switch (Options A, B, C, D)
  if (!state.hasPhase3ReportForActiveUnit) {
    return routeTo(inputRouteType, 'initial_or_rerun', inputRouteReason);
  }
  if (PHASE3_OPTION_SWITCH_OR_INIT_RE.test(cleaned)) {
    return routeTo(inputRouteType, 'option_switch', inputRouteReason);
  }

  // 3. Active Phase 3 Feedback Routing (Edit vs. Chat)
  if (state.activePhase === 3 || state.activeFeedbackPhase === 3) {
    const feedback = classifyOutlineFeedback(cleaned, {
      politeModalEdit: PHASE3_POLITE_MODAL_EDIT_RE,
      mutation: PHASE3_EDIT_MUTATION_RE,
      inquiry: PHASE3_CHAT_INQUIRY_RE,
    });
    return routeTo(
      feedback.mode === 'edit' ? 'feedback_edit' : 'feedback_chat',
      feedback.matchedBy,
      `Phase 3 Chapter Pedagogical Contents: ${FEEDBACK_ROUTE_REASONS[feedback.matchedBy]}`,
    );
  }

  return routeTo(
    inputRouteType,
    'default_fallback',
    state.hasExistingOutline ? 'Default Phase 3 Existing-Outline route.' : 'Default Phase 3 Greenfield route.',
  );
}

/**
 * Deterministic fast-path router for Outline Phase 4 (0 extra LLM calls).
 */
export function resolveOutlinePhase4Route(
  userPrompt: string,
  state: OutlinePhase4HandlerState,
): OutlinePhase4RouteResult {
  const cleaned = String(userPrompt ?? '').trim();
  const routeTo = (
    routeType: OutlinePhase4RouteResult['routeType'],
    matchedBy: OutlineRouteSignal,
    reason: string,
  ): OutlinePhase4RouteResult => ({
    routeType,
    promptId: PHASE4_PROMPT_BY_ROUTE[routeType],
    targetUnitId: state.activeUnitId ?? null,
    targetUnitTitle: state.activeUnitTitle ?? null,
    matchedBy,
    reason,
  });
  const inputRouteType = state.hasExistingOutline ? 'input_existing' : 'input_empty';
  const inputRouteReason = state.hasExistingOutline
    ? 'Routing to Existing-Outline Phase 4 Content Mapping & Segmenting.'
    : 'Routing to Greenfield Phase 4 Content Mapping & Segmenting.';

  // 1. Explicit Feedback Mode override when set on status
  if (state.explicitFeedbackMode && state.hasPhase4ReportForActiveUnit) {
    return state.explicitFeedbackMode === 'edit'
      ? routeTo('feedback_edit', 'explicit_feedback_mode', 'Explicit Phase 4 Feedback Edit mode active.')
      : routeTo('feedback_chat', 'explicit_feedback_mode', 'Explicit Phase 4 Feedback Chat mode active.');
  }

  // 2. Initial Phase 4 Entry, Resume Phase 4, or Explicit Full Re-Run
  if (!state.hasPhase4ReportForActiveUnit || PHASE4_INIT_OR_RESUME_RE.test(cleaned)) {
    return routeTo(inputRouteType, 'initial_or_rerun', inputRouteReason);
  }

  // 3. Active Phase 4 Feedback Routing (Edit vs. Chat)
  if (state.activePhase === 4 || state.activeFeedbackPhase === 4) {
    const feedback = classifyOutlineFeedback(cleaned, {
      politeModalEdit: PHASE4_POLITE_MODAL_EDIT_RE,
      mutation: PHASE4_EDIT_MUTATION_RE,
      inquiry: PHASE4_CHAT_INQUIRY_RE,
    });
    return routeTo(
      feedback.mode === 'edit' ? 'feedback_edit' : 'feedback_chat',
      feedback.matchedBy,
      `Phase 4 Content Mapping: ${FEEDBACK_ROUTE_REASONS[feedback.matchedBy]}`,
    );
  }

  return routeTo(
    inputRouteType,
    'default_fallback',
    state.hasExistingOutline ? 'Default Phase 4 Existing-Outline route.' : 'Default Phase 4 Greenfield route.',
  );
}

/**
 * Deterministic fast-path router for Outline Phase 5 (0 extra LLM calls).
 */
export function resolveOutlinePhase5Route(
  userPrompt: string,
  state: OutlinePhase5HandlerState,
): OutlinePhase5RouteResult {
  const cleaned = String(userPrompt ?? '').trim();
  const optionMode = state.explicitOptionMode ?? detectPhase5OptionMode(cleaned);
  const routeTo = (
    routeType: OutlinePhase5RouteResult['routeType'],
    matchedBy: OutlineRouteSignal,
    reason: string,
  ): OutlinePhase5RouteResult => ({
    routeType,
    promptId: PHASE5_PROMPT_BY_ROUTE[routeType],
    optionMode,
    targetUnitId: state.activeUnitId ?? null,
    targetUnitTitle: state.activeUnitTitle ?? null,
    matchedBy,
    reason,
  });
  const inputRouteType = state.hasExistingOutline ? 'input_existing' : 'input_empty';
  const inputRouteReason = state.hasExistingOutline
    ? `Routing to Existing-Outline Phase 5 Segmentation with optionMode="${optionMode}".`
    : `Routing to Greenfield Phase 5 Segmentation with optionMode="${optionMode}".`;

  // 1. Explicit Feedback Mode override when set on status
  if (state.explicitFeedbackMode && state.hasPhase5ReportForActiveUnit) {
    return state.explicitFeedbackMode === 'edit'
      ? routeTo('feedback_edit', 'explicit_feedback_mode', 'Explicit Phase 5 Feedback Edit mode active.')
      : routeTo('feedback_chat', 'explicit_feedback_mode', 'Explicit Phase 5 Feedback Chat mode active.');
  }

  // 2. Initial Phase 5 Entry, Option Switch (Options A–E), Resume Phase 5, or Explicit Full Re-Run
  if (!state.hasPhase5ReportForActiveUnit) {
    return routeTo(inputRouteType, 'initial_or_rerun', inputRouteReason);
  }
  if (PHASE5_OPTION_SWITCH_OR_INIT_RE.test(cleaned)) {
    return routeTo(inputRouteType, 'option_switch', inputRouteReason);
  }

  // 3. Active Phase 5 Feedback Routing (Edit vs. Chat)
  if (state.activePhase === 5 || state.activeFeedbackPhase === 5) {
    const feedback = classifyOutlineFeedback(cleaned, {
      politeModalEdit: PHASE5_POLITE_MODAL_EDIT_RE,
      mutation: PHASE5_EDIT_MUTATION_RE,
      inquiry: PHASE5_CHAT_INQUIRY_RE,
    });
    return routeTo(
      feedback.mode === 'edit' ? 'feedback_edit' : 'feedback_chat',
      feedback.matchedBy,
      `Phase 5 Segmentation: ${FEEDBACK_ROUTE_REASONS[feedback.matchedBy]}`,
    );
  }

  return routeTo(
    inputRouteType,
    'default_fallback',
    state.hasExistingOutline ? 'Default Phase 5 Existing-Outline route.' : 'Default Phase 5 Greenfield route.',
  );
}

/**
 * Deterministic fast-path router for Outline Phase 6 Schema Compilation (0 extra LLM calls).
 */
export function resolveOutlinePhase6Route(
  userPrompt: string,
  state: OutlinePhase6HandlerState,
): OutlinePhase6RouteResult {
  const cleaned = String(userPrompt ?? '').trim();
  const routeTo = (
    routeType: OutlinePhase6RouteResult['routeType'],
    matchedBy: OutlineRouteSignal,
    reason: string,
  ): OutlinePhase6RouteResult => ({
    routeType,
    promptId: PHASE6_PROMPT_BY_ROUTE[routeType],
    targetUnitId: state.activeUnitId ?? null,
    targetUnitTitle: state.activeUnitTitle ?? null,
    matchedBy,
    reason,
  });
  const inputRouteType = state.hasExistingOutline ? 'input_existing' : 'input_empty';
  const inputRouteReason = state.hasExistingOutline
    ? 'Routing to Existing-Outline Phase 6 Non-Destructive Schema Compilation Proposal.'
    : 'Routing to Greenfield Phase 6 Schema Compilation Proposal.';

  // 1. Explicit Feedback Mode override when set on status
  if (state.explicitFeedbackMode) {
    return state.explicitFeedbackMode === 'edit'
      ? routeTo('feedback_edit', 'explicit_feedback_mode', 'Explicit Phase 6 Feedback Edit mode active.')
      : routeTo('feedback_chat', 'explicit_feedback_mode', 'Explicit Phase 6 Feedback Chat mode active.');
  }

  // 2. Explicit Initial Phase 6 Entry or Re-Run
  if (PHASE6_INIT_OR_RERUN_RE.test(cleaned)) {
    return routeTo(inputRouteType, 'initial_or_rerun', inputRouteReason);
  }

  // 3. Active Phase 6 Feedback Routing (Edit vs. Chat)
  if (state.activePhase === 6 || state.activeFeedbackPhase === 6) {
    const feedback = classifyOutlineFeedback(cleaned, {
      politeModalEdit: PHASE6_POLITE_MODAL_EDIT_RE,
      mutation: PHASE6_EDIT_MUTATION_RE,
      inquiry: PHASE6_CHAT_INQUIRY_RE,
    });
    if (feedback.mode === 'chat' && feedback.matchedBy !== 'default_fallback') {
      return routeTo(
        'feedback_chat',
        feedback.matchedBy,
        `Phase 6 Schema Compilation: ${FEEDBACK_ROUTE_REASONS[feedback.matchedBy]}`,
      );
    }
    if (state.hasPendingPhase6Proposal) {
      return routeTo(
        feedback.mode === 'edit' ? 'feedback_edit' : 'feedback_chat',
        feedback.matchedBy,
        `Phase 6 Schema Compilation: ${FEEDBACK_ROUTE_REASONS[feedback.matchedBy]}`,
      );
    }
  }

  return routeTo(inputRouteType, 'initial_or_rerun', inputRouteReason);
}

/**
 * Returns true when the given `EngineTargetSnapshot` is currently in an Outline Phase 1 gate,
 * Phase 1 initial execution, or Phase 1 feedback (edit/chat) turn.
 */
export function isOutlinePhase1Active(targetSnapshot?: EngineTargetSnapshot): boolean {
  const status = targetSnapshot?.outlineSourceStatus;
  if (!status) return false;
  return (
    !status.hasUploadedSyllabus ||
    (status.markedDocCount === 0 && status.sourceDocCount > 0 && !status.sourceDocApproved) ||
    (status.markedDocCount === 0 && status.sourceDocCount === 0) ||
    !status.phase1Completed ||
    status.phase1FeedbackMode === 'edit' ||
    status.phase1FeedbackMode === 'chat'
  );
}

/**
 * Returns true when the given `EngineTargetSnapshot` is currently in an Outline Phase 2
 * initial execution or Phase 2 feedback (edit/chat) turn.
 */
export function isOutlinePhase2Active(targetSnapshot?: EngineTargetSnapshot): boolean {
  const status = targetSnapshot?.outlineSourceStatus;
  if (!status || isOutlinePhase1Active(targetSnapshot)) return false;
  return (
    (!status.phase2BCompleted && !status.phase2Completed) ||
    status.phase2FeedbackMode === 'edit' ||
    status.phase2FeedbackMode === 'chat'
  );
}

/**
 * Returns true when the given `EngineTargetSnapshot` is currently in an Outline Phase 3
 * initial execution or Phase 3 feedback (edit/chat) turn.
 */
export function isOutlinePhase3Active(targetSnapshot?: EngineTargetSnapshot): boolean {
  const status = targetSnapshot?.outlineSourceStatus;
  if (!status || isOutlinePhase1Active(targetSnapshot) || isOutlinePhase2Active(targetSnapshot)) {
    return false;
  }
  return (
    !status.phase3Completed ||
    status.phase3FeedbackMode === 'edit' ||
    status.phase3FeedbackMode === 'chat'
  );
}

/**
 * Returns true when the given `EngineTargetSnapshot` is currently in an Outline Phase 4
 * initial execution, single-topic sequential mapping, or Phase 4 feedback (edit/chat) turn.
 */
export function isOutlinePhase4Active(targetSnapshot?: EngineTargetSnapshot): boolean {
  const status = targetSnapshot?.outlineSourceStatus;
  if (
    !status ||
    isOutlinePhase1Active(targetSnapshot) ||
    isOutlinePhase2Active(targetSnapshot) ||
    isOutlinePhase3Active(targetSnapshot)
  ) {
    return false;
  }
  return (
    !status.phase4Completed ||
    status.phase4FeedbackMode === 'edit' ||
    status.phase4FeedbackMode === 'chat'
  );
}

/**
 * Returns true when the given `EngineTargetSnapshot` is currently in an Outline Phase 5
 * initial execution, single-segment sequential execution, or Phase 5 feedback (edit/chat) turn.
 */
export function isOutlinePhase5Active(targetSnapshot?: EngineTargetSnapshot): boolean {
  const status = targetSnapshot?.outlineSourceStatus;
  if (
    !status ||
    isOutlinePhase1Active(targetSnapshot) ||
    isOutlinePhase2Active(targetSnapshot) ||
    isOutlinePhase3Active(targetSnapshot) ||
    isOutlinePhase4Active(targetSnapshot)
  ) {
    return false;
  }
  return (
    !status.phase5Completed ||
    status.phase5FeedbackMode === 'edit' ||
    status.phase5FeedbackMode === 'chat'
  );
}

/**
 * Returns true when the given `EngineTargetSnapshot` is currently in an Outline Phase 6
 * Schema Compilation Proposal, refinement, or consultation turn.
 */
export function isOutlinePhase6Active(targetSnapshot?: EngineTargetSnapshot): boolean {
  const status = targetSnapshot?.outlineSourceStatus;
  if (
    !status ||
    isOutlinePhase1Active(targetSnapshot) ||
    isOutlinePhase2Active(targetSnapshot) ||
    isOutlinePhase3Active(targetSnapshot) ||
    isOutlinePhase4Active(targetSnapshot) ||
    isOutlinePhase5Active(targetSnapshot)
  ) {
    return false;
  }
  return Boolean(status.phase5Completed);
}

/**
 * Builds the compact LLM classifier prompt (`<aura_outline_route>`) for disambiguating freeform requests.
 */
export function buildOutlineHandlerPrompt(
  userPrompt: string,
  state: OutlineHandlerState,
): string {
  const phase: 1 | 2 | 3 | 4 | 5 | 6 =
    state.activePhase === 6
      ? 6
      : state.activePhase === 5
      ? 5
      : state.activePhase === 4
        ? 4
        : state.activePhase === 3
          ? 3
          : state.activePhase === 2
            ? 2
            : 1;
  const entries =
    phase === 6
      ? getPhase6PromptCatalogueEntries()
      : phase === 5
      ? getPhase5PromptCatalogueEntries()
      : phase === 4
        ? getPhase4PromptCatalogueEntries()
        : phase === 3
          ? getPhase3PromptCatalogueEntries()
          : phase === 2
            ? getPhase2PromptCatalogueEntries()
            : getPhase1PromptCatalogueEntries();
  const catalogueSummary = entries
    .map(
      entry =>
        `- "${entry.id}" (${entry.subMode}): ${entry.description} Triggers: ${entry.positiveTriggerPatterns.join('; ')}`,
    )
    .join('\n');
  const classificationRules =
    phase === 6
      ? [
          '1. If `hasPendingPhase6Proposal` is false, or the teacher enters/re-runs Phase 6 Schema Compilation, choose `"PhasesMode/Input/Existing/Phase6_Prompt"` when `hasExistingOutline` is true, or `"PhasesMode/Input/Empty/Phase6_Prompt"` when `hasExistingOutline` is false.',
          '2. If `hasPendingPhase6Proposal` is true and the teacher asks to refine, update, or adjust the Phase 6 compilation proposal, choose `"PhasesMode/Feedback/PhaseEdits/Phase6_Edit_Prompt"`.',
          '3. If the teacher asks a read-only question about Phase 6 compilation, `Aura_Bibliography.content` syncing, or `Aura_Source.final_structure`, choose `"PhasesMode/Feedback/PhaseChats/Phase6_Chat_Prompt"`.',
        ]
      : phase === 5
        ? [
          '1. If `hasPhase5ReportForActiveUnit` is false, or the teacher selects/switches a Phase 5 option (Options A–E) or enters/resumes/re-runs Phase 5, choose `"PhasesMode/Input/Existing/Phase5_Prompt"` when `hasExistingOutline` is true, or `"PhasesMode/Input/Empty/Phase5_Prompt"` when `hasExistingOutline` is false.',
          '2. If `hasPhase5ReportForActiveUnit` is true and the teacher asks to refine, split, merge, rename, or update any Segment’s `content` or English `comment` (including polite requests like "Can we split Segment 1.1.1 into two segments?"), choose `"PhasesMode/Feedback/PhaseEdits/Phase5_Edit_Prompt"`.',
          '3. If `hasPhase5ReportForActiveUnit` is true and the teacher asks a read-only question ("Why was Topic 1.1 split into 2 segments?", "What is the downstream-AI directive for Segment 1.1.1?"), choose `"PhasesMode/Feedback/PhaseChats/Phase5_Chat_Prompt"`.',
        ]
      : phase === 4
        ? [
          '1. If `hasPhase4ReportForActiveUnit` is false, or the teacher enters/resumes/re-runs Phase 4, choose `"PhasesMode/Input/Existing/Phase4_Prompt"` when `hasExistingOutline` is true, or `"PhasesMode/Input/Empty/Phase4_Prompt"` when `hasExistingOutline` is false.',
          '2. If `hasPhase4ReportForActiveUnit` is true and the teacher asks to refine, expand, merge, split, or update any Topic’s mapped `content`, 5-part `commentParts` / `comment`, or `plannedSegments` (including polite requests like "Can we combine the 2 planned segments in Topic 1.1?"), choose `"PhasesMode/Feedback/PhaseEdits/Phase4_Edit_Prompt"`.',
          '3. If `hasPhase4ReportForActiveUnit` is true and the teacher asks a read-only question ("Why was Topic 1.2 kept as 1 segment?", "Explain the downstream-AI directive for Header 1.1"), choose `"PhasesMode/Feedback/PhaseChats/Phase4_Chat_Prompt"`.',
        ]
      : phase === 3
        ? [
            '1. If `hasPhase3ReportForActiveUnit` is false, or the teacher selects or switches a Phase 3 Topic option (Options A–D) or asks to re-run Phase 3, choose `"PhasesMode/Input/Existing/Phase3_Prompt"` when `hasExistingOutline` is true, or `"PhasesMode/Input/Empty/Phase3_Prompt"` when `hasExistingOutline` is false.',
            '2. If `hasPhase3ReportForActiveUnit` is true and the teacher asks to rename, merge, split, reorder, add, remove, or rewrite any Topic, Objective, Prerequisite, or Description (including polite requests like "Can we merge Topic 1.1 and Topic 1.2?"), choose `"PhasesMode/Feedback/PhaseEdits/Phase3_Edit_Prompt"`.',
            '3. If `hasPhase3ReportForActiveUnit` is true and the teacher asks a read-only question ("Which Topic covers Objective 4?", "Why are there 3 Topics in Chapter 1?"), choose `"PhasesMode/Feedback/PhaseChats/Phase3_Chat_Prompt"`.',
          ]
      : phase === 2
        ? [
            '1. If `hasPhase2UnitsForActiveDomain` is false, or the teacher selects or switches a Phase 2 structure option (Options A–E) or asks to re-run Phase 2, choose `"PhasesMode/Input/Existing/Phase2_Prompt"` when `hasExistingOutline` is true, or `"PhasesMode/Input/Empty/Phase2_Prompt"` when `hasExistingOutline` is false.',
            '2. If `hasPhase2UnitsForActiveDomain` is true and the teacher asks to rename, merge, split, reorder, add, remove, or move any Unit, Chapter, or Section (including polite requests like "Can we merge Chapter 1 and Chapter 2?"), choose `"PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt"`.',
            '3. If `hasPhase2UnitsForActiveDomain` is true and the teacher asks a read-only question ("Why is Chapter 2 placed before Chapter 3?", "How much textbook material is in Chapter 2?"), choose `"PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt"`.',
          ]
        : [
            '1. If `hasPhase1Domains` is false, choose `"PhasesMode/Input/Existing/Phase1_Prompt"` when `hasExistingOutline` is true, or `"PhasesMode/Input/Empty/Phase1_Prompt"` when `hasExistingOutline` is false.',
            '2. If `hasPhase1Domains` is true and the teacher asks to move, reclassify, add, remove, rename, merge, or split any Domain, Subdomain, Section, or Warning (including polite requests like "Can we move X to Aligned Scope?"), choose `"PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt"`.',
            '3. If `hasPhase1Domains` is true and the teacher asks a read-only question ("Why is X out of scope?", "Which textbook coordinates cover Domain 2?"), choose `"PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt"`.',
          ];

  return [
    '[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]',
    `You are the Aura Outline Phase ${phase} Intent Router (\`Framework/OutlineHandler_Prompt\`).`,
    `Your single task is to classify the teacher’s message into one of the registered Phase ${phase} prompt routes and emit \`<aura_outline_route>\` with Evidence-First key ordering (\`reason\` before \`routeId\`).`,
    '',
    `[BLOCK 2: REGISTERED PHASE ${phase} PROMPT CATALOGUE]`,
    catalogueSummary,
    '',
    '[BLOCK 3: CLASSIFICATION RULES]',
    ...classificationRules,
    '',
    '[BLOCK 4: OUTPUT SCHEMA CONTRACT (EVIDENCE-FIRST)]',
    '<aura_outline_route>',
    '{',
    '  "reason": "1-sentence evidence explaining why this route matches the teacher message.",',
    '  "intent": "input_empty | input_existing | phase_edit | phase_chat",',
    `  "targetPhase": ${phase},`,
    phase >= 2
      ? '  "targetDomainTitle": "<Unit or Domain title if mentioned, or null>",'
      : '  "targetDomainTitle": "<Domain title if mentioned, or null>",',
    `  "routeId": "PhasesMode/Feedback/PhaseEdits/Phase${phase}_Edit_Prompt"`,
    '}',
    '</aura_outline_route>',
    '',
    '[BLOCK 5: DYNAMIC STATE & TEACHER MESSAGE]',
    `- hasExistingOutline: ${Boolean(state.hasExistingOutline)}`,
    phase === 6
      ? `- hasPendingPhase6Proposal: ${Boolean(state.hasPendingPhase6Proposal)}`
      : phase === 5
        ? `- hasPhase5ReportForActiveUnit: ${Boolean(state.hasPhase5ReportForActiveUnit)}`
      : phase === 4
        ? `- hasPhase4ReportForActiveUnit: ${Boolean(state.hasPhase4ReportForActiveUnit)}`
      : phase === 3
        ? `- hasPhase3ReportForActiveUnit: ${Boolean(state.hasPhase3ReportForActiveUnit)}`
      : phase === 2
        ? `- hasPhase2UnitsForActiveDomain: ${Boolean(state.hasPhase2UnitsForActiveDomain)}`
        : `- hasPhase1Domains: ${Boolean(state.hasPhase1Domains)}`,
    `- activeDomainTitle: ${state.activeDomainTitle ?? 'null'}`,
    `- Teacher Message: "${String(userPrompt ?? '').trim()}"`,
    '',
    '[BLOCK 6: FINAL OUTPUT TRIGGER]',
    'Emit `<aura_outline_route>...</aura_outline_route>` only, with zero markdown code fences.',
  ].join('\n');
}

const AURA_OUTLINE_ROUTE_RE =
  /<aura_outline_route>\s*([\s\S]*?)\s*(?:<\/aura_outline_route>|$)/i;

export function parseOutlineHandlerRoute(rawReply: string): OutlineLLMRouteDecision | null {
  const match = String(rawReply ?? '').match(AURA_OUTLINE_ROUTE_RE);
  if (!match || !match[1]) return null;
  const inner = match[1]
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    const parsed = JSON.parse(inner) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    const routeId = String(parsed.routeId ?? '').trim() as OutlinePromptId;
    if (!routeId) return null;
    const intentRaw = String(parsed.intent ?? 'phase_chat').trim();
    const intent: OutlineLLMRouteDecision['intent'] =
      intentRaw === 'input_empty' ||
      intentRaw === 'input_existing' ||
      intentRaw === 'phase_edit' ||
      intentRaw === 'phase_chat'
        ? intentRaw
        : routeId.includes('PhaseEdits')
          ? 'phase_edit'
          : routeId.includes('Input/Existing')
            ? 'input_existing'
            : routeId.includes('Input/Empty')
              ? 'input_empty'
              : 'phase_chat';
    return {
      reason: String(parsed.reason ?? '').trim(),
      intent,
      targetPhase:
        parsed.targetPhase === 6 || routeId.includes('Phase6')
          ? 6
          : parsed.targetPhase === 5 || routeId.includes('Phase5')
            ? 5
          : parsed.targetPhase === 4 || routeId.includes('Phase4')
            ? 4
          : parsed.targetPhase === 3 || routeId.includes('Phase3')
            ? 3
          : parsed.targetPhase === 2 || routeId.includes('Phase2')
            ? 2
            : 1,
      targetDomainTitle:
        typeof parsed.targetDomainTitle === 'string' && parsed.targetDomainTitle.trim()
          ? parsed.targetDomainTitle.trim()
          : null,
      routeId,
    };
  } catch {
    return null;
  }
}

/**
 * High-level Phase 1 prompt dispatcher invoked by `buildOutlineAnalysisPrompt` (and directly by tests/handlers).
 */
export function buildOutlinePhase1PromptForTarget(
  targetSnapshot?: EngineTargetSnapshot,
  options?: Omit<Phase1PromptContext, 'targetSnapshot'>,
): string {
  const status = targetSnapshot?.outlineSourceStatus;
  const gate = checkPhase1PreconditionGate(status);
  if (gate.blocked && gate.promptText) {
    return gate.promptText;
  }

  const existingDomains = (
    options?.existingDomains ??
    (Array.isArray(status?.existingPhase1Domains)
      ? (status.existingPhase1Domains as EngineOutlinePhase1DomainReport[])
      : [])
  );
  const userPrompt = options?.userPrompt ?? status?.userPrompt ?? '';
  const focusedDomainId = options?.focusedDomainId ?? status?.activePhase1DomainId ?? null;
  const focusedDomainTitle =
    options?.focusedDomainTitle ??
    status?.activePhase1DomainTitle ??
    status?.focusedDomainTitle ??
    null;
  const hasApprovedTextbook = Boolean(
    status &&
      (status.markedDocCount > 0 || (status.sourceDocCount > 0 && status.sourceDocApproved)),
  );
  const hasPhase1Domains =
    existingDomains.length > 0 || Boolean(status?.phase1FeedbackMode);

  const route = resolveOutlinePhase1Route(userPrompt, {
    hasUploadedSyllabus: Boolean(status?.hasUploadedSyllabus),
    hasApprovedTextbook,
    hasExistingOutline: Boolean(status?.hasExistingOutline),
    activePhase: 1,
    activeFeedbackPhase: status?.phase1FeedbackMode ? 1 : null,
    activeDomainId: focusedDomainId,
    activeDomainTitle: focusedDomainTitle,
    hasPhase1Domains,
    phase1Completed: Boolean(status?.phase1Completed),
    explicitFeedbackMode: status?.phase1FeedbackMode ?? null,
  });

  const ctx: Phase1PromptContext = {
    targetSnapshot,
    userPrompt,
    focusedDomainId,
    focusedDomainTitle,
    existingDomains,
  };

  switch (route.routeType) {
    case 'feedback_edit':
      return buildPhase1EditPrompt(ctx);
    case 'feedback_chat':
      return buildPhase1ChatPrompt(ctx);
    case 'input_existing':
      return buildPhase1ExistingPrompt(ctx);
    case 'input_empty':
    default:
      return buildPhase1EmptyPrompt(ctx);
  }
}

/**
 * High-level Phase 2 prompt dispatcher invoked by `buildOutlineAnalysisPrompt` (and directly by tests/handlers).
 */
export function buildOutlinePhase2PromptForTarget(
  targetSnapshot?: EngineTargetSnapshot,
  options?: Omit<Phase2PromptContext, 'targetSnapshot'>,
): string {
  const status = targetSnapshot?.outlineSourceStatus;
  const existingUnits =
    options?.existingUnits ??
    (Array.isArray(status?.existingPhase2Units)
      ? (status.existingPhase2Units as EngineOutlinePhase2BReport[])
      : []);
  const userPrompt = options?.userPrompt ?? status?.userPrompt ?? '';
  const focusedUnitId = options?.focusedUnitId ?? status?.activePhase2UnitId ?? null;
  const focusedUnitTitle =
    options?.focusedUnitTitle ??
    status?.activePhase2UnitTitle ??
    status?.focusedDomainTitle ??
    null;
  const hasPhase2UnitsForActiveDomain =
    existingUnits.length > 0 || Boolean(status?.phase2FeedbackMode);

  const route = resolveOutlinePhase2Route(userPrompt, {
    hasExistingOutline: Boolean(status?.hasExistingOutline),
    activePhase: 2,
    activeFeedbackPhase: status?.phase2FeedbackMode ? 2 : null,
    activeUnitId: focusedUnitId,
    activeUnitTitle: focusedUnitTitle,
    hasPhase2UnitsForActiveDomain,
    phase1Completed: Boolean(status?.phase1Completed),
    phase2Completed: Boolean(status?.phase2BCompleted || status?.phase2Completed),
    explicitFeedbackMode: status?.phase2FeedbackMode ?? null,
    explicitOptionMode: options?.optionMode ?? status?.phase2OptionMode ?? null,
  });

  const ctx: Phase2PromptContext = {
    targetSnapshot,
    userPrompt,
    optionMode: route.optionMode,
    approvedDomain: options?.approvedDomain ?? null,
    existingUnits,
    focusedUnitId,
    focusedUnitTitle,
  };

  switch (route.routeType) {
    case 'feedback_edit':
      return buildPhase2EditPrompt(ctx);
    case 'feedback_chat':
      return buildPhase2ChatPrompt(ctx);
    case 'input_existing':
      return buildPhase2ExistingPrompt(ctx);
    case 'input_empty':
    default:
      return buildPhase2EmptyPrompt(ctx);
  }
}

/**
 * High-level Phase 3 prompt dispatcher invoked by `buildOutlineAnalysisPrompt` (and directly by tests/handlers).
 */
export function buildOutlinePhase3PromptForTarget(
  targetSnapshot?: EngineTargetSnapshot,
  options?: Omit<Phase3PromptContext, 'targetSnapshot'>,
): string {
  const status = targetSnapshot?.outlineSourceStatus;
  const existingPhase3Report =
    options?.existingPhase3Report ??
    (status?.existingPhase3Report && typeof status.existingPhase3Report === 'object'
      ? (status.existingPhase3Report as EngineOutlinePhase3Report)
      : null);
  const userPrompt = options?.userPrompt ?? status?.userPrompt ?? '';
  const focusedUnitId =
    options?.focusedUnitId ??
    status?.activePhase3UnitId ??
    status?.activePhase2UnitId ??
    null;
  const focusedUnitTitle =
    options?.focusedUnitTitle ??
    status?.activePhase3UnitTitle ??
    status?.activePhase2UnitTitle ??
    status?.focusedDomainTitle ??
    null;
  const hasPhase3ReportForActiveUnit =
    Boolean(existingPhase3Report && existingPhase3Report.chapters?.length > 0) ||
    Boolean(status?.phase3FeedbackMode);

  const route = resolveOutlinePhase3Route(userPrompt, {
    hasExistingOutline: Boolean(status?.hasExistingOutline),
    activePhase: 3,
    activeFeedbackPhase: status?.phase3FeedbackMode ? 3 : null,
    activeUnitId: focusedUnitId,
    activeUnitTitle: focusedUnitTitle,
    hasPhase3ReportForActiveUnit,
    phase2Completed: Boolean(status?.phase2BCompleted || status?.phase2Completed),
    phase3Completed: Boolean(status?.phase3Completed),
    explicitFeedbackMode: status?.phase3FeedbackMode ?? null,
    explicitOptionMode: options?.optionMode ?? status?.phase3OptionMode ?? null,
  });

  const ctx: Phase3PromptContext = {
    targetSnapshot,
    userPrompt,
    optionMode: route.optionMode,
    approvedPhase2Unit: options?.approvedPhase2Unit ?? null,
    existingPhase3Report,
    focusedUnitId,
    focusedUnitTitle,
  };

  switch (route.routeType) {
    case 'feedback_edit':
      return buildPhase3EditPrompt(ctx);
    case 'feedback_chat':
      return buildPhase3ChatPrompt(ctx);
    case 'input_existing':
      return buildPhase3ExistingPrompt(ctx);
    case 'input_empty':
    default:
      return buildPhase3EmptyPrompt(ctx);
  }
}

/**
 * High-level Phase 4 prompt dispatcher invoked by `buildOutlineAnalysisPrompt` (and directly by tests/handlers).
 */
export function buildOutlinePhase4PromptForTarget(
  targetSnapshot?: EngineTargetSnapshot,
  options?: Omit<Phase4PromptContext, 'targetSnapshot'>,
): string {
  const status = targetSnapshot?.outlineSourceStatus;
  const existingPhase4Report =
    options?.existingPhase4Report ??
    (status?.existingPhase4Report && typeof status.existingPhase4Report === 'object'
      ? (status.existingPhase4Report as EngineOutlinePhase4Report)
      : null);
  const userPrompt = options?.userPrompt ?? status?.userPrompt ?? '';
  const targetTopicPrompt =
    options?.targetTopicPrompt ?? status?.phase4TargetTopicPrompt ?? null;
  const focusedUnitId =
    options?.focusedUnitId ??
    status?.activePhase4UnitId ??
    status?.activePhase3UnitId ??
    status?.activePhase2UnitId ??
    null;
  const focusedUnitTitle =
    options?.focusedUnitTitle ??
    status?.activePhase4UnitTitle ??
    status?.activePhase3UnitTitle ??
    status?.activePhase2UnitTitle ??
    status?.focusedDomainTitle ??
    null;
  const hasPhase4ReportForActiveUnit =
    Boolean(existingPhase4Report && existingPhase4Report.chapters?.length > 0) ||
    Boolean(status?.phase4FeedbackMode);

  const route = resolveOutlinePhase4Route(userPrompt, {
    hasExistingOutline: Boolean(status?.hasExistingOutline),
    activePhase: 4,
    activeFeedbackPhase: status?.phase4FeedbackMode ? 4 : null,
    activeUnitId: focusedUnitId,
    activeUnitTitle: focusedUnitTitle,
    hasPhase4ReportForActiveUnit,
    phase3Completed: Boolean(status?.phase3Completed),
    phase4Completed: Boolean(status?.phase4Completed),
    explicitFeedbackMode: status?.phase4FeedbackMode ?? null,
  });

  const ctx: Phase4PromptContext = {
    targetSnapshot,
    userPrompt,
    targetTopicPrompt,
    approvedPhase3Report: options?.approvedPhase3Report ?? null,
    existingPhase4Report,
    focusedUnitId,
    focusedUnitTitle,
  };

  switch (route.routeType) {
    case 'feedback_edit':
      return buildPhase4EditPrompt(ctx);
    case 'feedback_chat':
      return buildPhase4ChatPrompt(ctx);
    case 'input_existing':
      return buildPhase4ExistingPrompt(ctx);
    case 'input_empty':
    default:
      return buildPhase4EmptyPrompt(ctx);
  }
}

/**
 * High-level Phase 5 prompt dispatcher invoked by `buildOutlineAnalysisPrompt` (and directly by tests/handlers).
 */
export function buildOutlinePhase5PromptForTarget(
  targetSnapshot?: EngineTargetSnapshot,
  options?: Omit<Phase5PromptContext, 'targetSnapshot'>,
): string {
  const status = targetSnapshot?.outlineSourceStatus;
  const existingPhase5Report =
    options?.existingPhase5Report ??
    (status?.existingPhase5Report && typeof status.existingPhase5Report === 'object'
      ? (status.existingPhase5Report as EngineOutlinePhase5Report)
      : null);
  const userPrompt = options?.userPrompt ?? status?.userPrompt ?? '';
  const targetTopicPrompt =
    options?.targetTopicPrompt ?? status?.phase5TargetTopicPrompt ?? null;
  const focusedUnitId =
    options?.focusedUnitId ??
    status?.activePhase5UnitId ??
    status?.activePhase4UnitId ??
    status?.activePhase3UnitId ??
    status?.activePhase2UnitId ??
    null;
  const focusedUnitTitle =
    options?.focusedUnitTitle ??
    status?.activePhase5UnitTitle ??
    status?.activePhase4UnitTitle ??
    status?.activePhase3UnitTitle ??
    status?.activePhase2UnitTitle ??
    status?.focusedDomainTitle ??
    null;
  const hasPhase5ReportForActiveUnit =
    Boolean(existingPhase5Report && existingPhase5Report.chapters?.length > 0) ||
    Boolean(status?.phase5FeedbackMode);

  const route = resolveOutlinePhase5Route(userPrompt, {
    hasExistingOutline: Boolean(status?.hasExistingOutline),
    activePhase: 5,
    activeFeedbackPhase: status?.phase5FeedbackMode ? 5 : null,
    activeUnitId: focusedUnitId,
    activeUnitTitle: focusedUnitTitle,
    hasPhase5ReportForActiveUnit,
    phase4Completed: Boolean(status?.phase4Completed),
    phase5Completed: Boolean(status?.phase5Completed),
    explicitFeedbackMode: status?.phase5FeedbackMode ?? null,
    explicitOptionMode: options?.optionMode ?? status?.phase5OptionMode ?? null,
  });

  const ctx: Phase5PromptContext = {
    targetSnapshot,
    userPrompt,
    optionMode: route.optionMode,
    targetTopicPrompt,
    approvedPhase4Report: options?.approvedPhase4Report ?? null,
    existingPhase5Report,
    focusedUnitId,
    focusedUnitTitle,
  };

  switch (route.routeType) {
    case 'feedback_edit':
      return buildPhase5EditPrompt(ctx);
    case 'feedback_chat':
      return buildPhase5ChatPrompt(ctx);
    case 'input_existing':
      return buildPhase5ExistingPrompt(ctx);
    case 'input_empty':
    default:
      return buildPhase5EmptyPrompt(ctx);
  }
}

/**
 * High-level Phase 6 prompt dispatcher invoked by `buildOutlineAnalysisPrompt` (and directly by tests/handlers).
 */
export function buildOutlinePhase6PromptForTarget(
  targetSnapshot?: EngineTargetSnapshot,
  options?: Omit<Phase6PromptContext, 'targetSnapshot'>,
): string {
  const status = targetSnapshot?.outlineSourceStatus;
  const userPrompt = options?.userPrompt ?? status?.userPrompt ?? '';
  const focusedUnitId =
    options?.focusedUnitId ??
    status?.activePhase6UnitId ??
    status?.activePhase5UnitId ??
    status?.activePhase4UnitId ??
    status?.activePhase3UnitId ??
    status?.activePhase2UnitId ??
    null;
  const focusedUnitTitle =
    options?.focusedUnitTitle ??
    status?.activePhase6UnitTitle ??
    status?.activePhase5UnitTitle ??
    status?.activePhase4UnitTitle ??
    status?.activePhase3UnitTitle ??
    status?.activePhase2UnitTitle ??
    status?.focusedDomainTitle ??
    targetSnapshot?.unitTitle ??
    null;
  const hasPendingPhase6Proposal = Boolean(
    options?.hasPendingPhase6Proposal ??
      status?.hasPendingPhase6Proposal ??
      targetSnapshot?.hasActiveProposal ??
      status?.phase6FeedbackMode,
  );

  const route = resolveOutlinePhase6Route(userPrompt, {
    hasExistingOutline: Boolean(status?.hasExistingOutline),
    activePhase: 6,
    activeFeedbackPhase: status?.phase6FeedbackMode ? 6 : hasPendingPhase6Proposal ? 6 : null,
    activeUnitId: focusedUnitId,
    activeUnitTitle: focusedUnitTitle,
    hasPendingPhase6Proposal,
    phase5Completed: Boolean(status?.phase5Completed),
    explicitFeedbackMode: status?.phase6FeedbackMode ?? null,
  });

  const ctx: Phase6PromptContext = {
    targetSnapshot,
    userPrompt,
    approvedPhase5Report: options?.approvedPhase5Report ?? null,
    hasPendingPhase6Proposal,
    focusedUnitId,
    focusedUnitTitle,
  };

  switch (route.routeType) {
    case 'feedback_edit':
      return buildPhase6EditPrompt(ctx);
    case 'feedback_chat':
      return buildPhase6ChatPrompt(ctx);
    case 'input_existing':
      return buildPhase6ExistingPrompt(ctx);
    case 'input_empty':
    default:
      return buildPhase6EmptyPrompt(ctx);
  }
}

export interface OutlineSurgicalHandlerState {
  hasExistingOutline: boolean;
  targetLevel?: OutlineSurgicalTargetLevel | null;
  targetSnapshot?: EngineTargetSnapshot;
  activeUnitId?: string | null;
  activeUnitTitle?: string | null;
  activeChapterId?: string | null;
  activeChapterTitle?: string | null;
}

export interface OutlineSurgicalRouteResult {
  routeType:
    | 'surgical_unit'
    | 'surgical_chapter'
    | 'surgical_topic'
    | 'surgical_segment';
  promptId: OutlinePromptId;
  targetLevel: OutlineSurgicalTargetLevel;
  targetUnitId?: string | null;
  targetUnitTitle?: string | null;
  targetChapterId?: string | null;
  targetChapterTitle?: string | null;
  reason: string;
}

const SURGICAL_PROMPT_BY_LEVEL: Record<OutlineSurgicalTargetLevel, OutlinePromptId> = {
  Unit: 'SurgicalMode/Unit_Surgical_Prompt',
  Chapter: 'SurgicalMode/Chapter_Surgical_Prompt',
  Topic: 'SurgicalMode/Topic_Surgical_Prompt',
  Segment: 'SurgicalMode/Segment_Surgical_Prompt',
};

const SURGICAL_ROUTE_TYPE_BY_LEVEL: Record<
  OutlineSurgicalTargetLevel,
  OutlineSurgicalRouteResult['routeType']
> = {
  Unit: 'surgical_unit',
  Chapter: 'surgical_chapter',
  Topic: 'surgical_topic',
  Segment: 'surgical_segment',
};

/**
 * Deterministic router for Outline `SurgicalMode` (0 extra LLM calls).
 */
export function resolveOutlineSurgicalRoute(
  userPrompt: string,
  state: OutlineSurgicalHandlerState,
): OutlineSurgicalRouteResult {
  const targetLevel =
    state.targetLevel ?? detectOutlineSurgicalTargetLevel(userPrompt, state.targetSnapshot);
  const routeType = SURGICAL_ROUTE_TYPE_BY_LEVEL[targetLevel];
  const promptId = SURGICAL_PROMPT_BY_LEVEL[targetLevel];
  void getSurgicalPromptCatalogueEntries;
  return {
    routeType,
    promptId,
    targetLevel,
    targetUnitId: state.activeUnitId ?? state.targetSnapshot?.unitId ?? null,
    targetUnitTitle: state.activeUnitTitle ?? state.targetSnapshot?.unitTitle ?? null,
    targetChapterId: state.activeChapterId ?? state.targetSnapshot?.chapterId ?? null,
    targetChapterTitle: state.activeChapterTitle ?? state.targetSnapshot?.chapterTitle ?? null,
    reason: `Routing to SurgicalMode ${targetLevel}-level outline editor (${promptId}).`,
  };
}

/**
 * Returns true when the given `EngineTargetSnapshot` is in an Outline `SurgicalMode` turn.
 */
export function isOutlineSurgicalModeActive(targetSnapshot?: EngineTargetSnapshot): boolean {
  const status = targetSnapshot?.outlineSourceStatus;
  if (!status || !status.hasExistingOutline) return false;
  return (
    status.surgicalTargetLevel === 'Unit' ||
    status.surgicalTargetLevel === 'Chapter' ||
    status.surgicalTargetLevel === 'Topic' ||
    status.surgicalTargetLevel === 'Segment'
  );
}

/**
 * High-level `SurgicalMode` prompt dispatcher invoked by `buildOutlineAnalysisPrompt` (and directly by tests/handlers).
 */
export function buildOutlineSurgicalPromptForTarget(
  targetSnapshot?: EngineTargetSnapshot,
  options?: Omit<SurgicalPromptContext, 'targetSnapshot'>,
): string {
  const status = targetSnapshot?.outlineSourceStatus;
  const userPrompt = options?.userPrompt ?? status?.userPrompt ?? '';
  const route = resolveOutlineSurgicalRoute(userPrompt, {
    hasExistingOutline: Boolean(status?.hasExistingOutline ?? true),
    targetLevel: options?.targetLevel ?? status?.surgicalTargetLevel ?? null,
    targetSnapshot,
    activeUnitId: options?.focusedUnitId ?? targetSnapshot?.unitId ?? null,
    activeUnitTitle:
      options?.focusedUnitTitle ??
      targetSnapshot?.unitTitle ??
      status?.focusedDomainTitle ??
      null,
    activeChapterId: options?.focusedChapterId ?? targetSnapshot?.chapterId ?? null,
    activeChapterTitle: options?.focusedChapterTitle ?? targetSnapshot?.chapterTitle ?? null,
  });

  const ctx: SurgicalPromptContext = {
    targetSnapshot,
    userPrompt,
    targetLevel: route.targetLevel,
    focusedUnitId: route.targetUnitId,
    focusedUnitTitle: route.targetUnitTitle,
    focusedChapterId: route.targetChapterId,
    focusedChapterTitle: route.targetChapterTitle,
    focusedTopicTitle: options?.focusedTopicTitle ?? null,
    focusedSegmentTitle: options?.focusedSegmentTitle ?? targetSnapshot?.segmentTitle ?? null,
  };

  switch (route.targetLevel) {
    case 'Segment':
      return buildSegmentSurgicalPrompt(ctx);
    case 'Topic':
      return buildTopicSurgicalPrompt(ctx);
    case 'Chapter':
      return buildChapterSurgicalPrompt(ctx);
    case 'Unit':
    default:
      return buildUnitSurgicalPrompt(ctx);
  }
}
