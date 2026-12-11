import type { EngineStageKey, EngineTargetSnapshot } from '../engineContextSnapshot';
import { buildOutlineAnalysisPrompt } from './outlinePrompt';
import { buildResourceAnalysisPrompt } from './resourcePrompt';
import { buildPracticeAnalysisPrompt } from './practicePrompt';
import { buildQuizAnalysisPrompt } from './quizPrompt';
import { buildPresentAnalysisPrompt } from './presentPrompt';
import { buildLessonAnalysisPrompt } from './lessonPrompt';
import { buildWebappBubbleLanguageMandate } from '../questionLanguages';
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
  refineObjectiveStatementToSegmentTitle,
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
  parsePhase1MessageBubble,
  parsePhase2MessageBubble,
  parsePhase3MessageBubble,
  parsePhase4MessageBubble,
  parsePhase5MessageBubble,
  parsePhase6MessageBubble,
  parseSurgicalMessageBubble,
  isActivityOrModalityOnlyTitle,
  sanitizeThematicCardSections,
  sanitizeJsonStringWithInnerQuoteRepair,
} from '../OutlinePrompts/Framework/shared';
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
} from '../OutlinePrompts/Framework/promptCatalogue';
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
} from '../OutlinePrompts/Framework/OutlineHandler_Prompt';
import { buildPhase1EmptyPrompt } from '../OutlinePrompts/PhasesMode/Input/Empty/Phase1_Prompt';
import { buildPhase1ExistingPrompt } from '../OutlinePrompts/PhasesMode/Input/Existing/Phase1_Prompt';
import {
  buildPhase1EditPrompt,
  mergeEditedPhase1Domains,
} from '../OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt';
import { buildPhase1ChatPrompt } from '../OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt';
import { buildPhase2EmptyPrompt } from '../OutlinePrompts/PhasesMode/Input/Empty/Phase2_Prompt';
import { buildPhase2ExistingPrompt } from '../OutlinePrompts/PhasesMode/Input/Existing/Phase2_Prompt';
import { buildPhase2EditPrompt } from '../OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt';
import { buildPhase2ChatPrompt } from '../OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt';
import { buildPhase3EmptyPrompt } from '../OutlinePrompts/PhasesMode/Input/Empty/Phase3_Prompt';
import { buildPhase3ExistingPrompt } from '../OutlinePrompts/PhasesMode/Input/Existing/Phase3_Prompt';
import { buildPhase3EditPrompt } from '../OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase3_Edit_Prompt';
import { buildPhase3ChatPrompt } from '../OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase3_Chat_Prompt';
import { buildPhase4EmptyPrompt } from '../OutlinePrompts/PhasesMode/Input/Empty/Phase4_Prompt';
import { buildPhase4ExistingPrompt } from '../OutlinePrompts/PhasesMode/Input/Existing/Phase4_Prompt';
import { buildPhase4EditPrompt } from '../OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase4_Edit_Prompt';
import { buildPhase4ChatPrompt } from '../OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase4_Chat_Prompt';
import { buildPhase5EmptyPrompt } from '../OutlinePrompts/PhasesMode/Input/Empty/Phase5_Prompt';
import { buildPhase5ExistingPrompt } from '../OutlinePrompts/PhasesMode/Input/Existing/Phase5_Prompt';
import { buildPhase5EditPrompt } from '../OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase5_Edit_Prompt';
import { buildPhase5ChatPrompt } from '../OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase5_Chat_Prompt';
import { buildPhase6EmptyPrompt } from '../OutlinePrompts/PhasesMode/Input/Empty/Phase6_Prompt';
import { buildPhase6ExistingPrompt } from '../OutlinePrompts/PhasesMode/Input/Existing/Phase6_Prompt';
import { buildPhase6EditPrompt } from '../OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase6_Edit_Prompt';
import { buildPhase6ChatPrompt } from '../OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase6_Chat_Prompt';
import { buildUnitSurgicalPrompt } from '../OutlinePrompts/SurgicalMode/Unit_Surgical_Prompt';
import { buildChapterSurgicalPrompt } from '../OutlinePrompts/SurgicalMode/Chapter_Surgical_Prompt';
import { buildTopicSurgicalPrompt } from '../OutlinePrompts/SurgicalMode/Topic_Surgical_Prompt';
import { buildSegmentSurgicalPrompt } from '../OutlinePrompts/SurgicalMode/Segment_Surgical_Prompt';

export {
  buildOutlineAnalysisPrompt,
  buildResourceAnalysisPrompt,
  buildPracticeAnalysisPrompt,
  buildQuizAnalysisPrompt,
  buildPresentAnalysisPrompt,
  buildLessonAnalysisPrompt,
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
  isActivityOrModalityOnlyTitle,
  sanitizeThematicCardSections,
  sanitizeJsonStringWithInnerQuoteRepair,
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

export function normalizeAnalysisStageKey(stage?: EngineStageKey | string): EngineStageKey {
  const raw = String(stage || 'outline').trim().toLowerCase();
  if (raw === 'outline' || raw === 'resources' || raw === 'practice' || raw === 'quiz' || raw === 'present' || raw === 'lesson') {
    return raw;
  }
  if (raw === 'resource') return 'resources';
  return 'outline';
}

export function getStageSpecificAnalysisDirections(
  stage: EngineStageKey | string,
  targetSnapshot?: EngineTargetSnapshot,
): string {
  const normalized = normalizeAnalysisStageKey(stage);
  switch (normalized) {
    case 'outline':
      return buildOutlineAnalysisPrompt(targetSnapshot);
    case 'resources':
      return buildResourceAnalysisPrompt(targetSnapshot);
    case 'practice':
      return buildPracticeAnalysisPrompt(targetSnapshot);
    case 'quiz':
      return buildQuizAnalysisPrompt(targetSnapshot);
    case 'present':
      return buildPresentAnalysisPrompt(targetSnapshot);
    case 'lesson':
      return buildLessonAnalysisPrompt(targetSnapshot);
    default:
      return buildOutlineAnalysisPrompt(targetSnapshot);
  }
}

export function getStageAnalysisPrompt(
  stage?: EngineStageKey | string,
  targetSnapshot?: EngineTargetSnapshot,
): string {
  const normalizedStage = normalizeAnalysisStageKey(stage || targetSnapshot?.stage);
  const stageDirections = getStageSpecificAnalysisDirections(normalizedStage, targetSnapshot);
  const webappBubbleLanguageRule = buildWebappBubbleLanguageMandate();

  // When Outline Phase 1 (gate, input, or feedback edit/chat) is active, return the self-contained
  // 7-block Phase 1 prompt directly without prepending conflicting Phase 6 `confirm_generation` /
  // `proposal.breakdown` instructions that degrade small models.
  if (normalizedStage === 'outline') {
    if (isOutlineSurgicalModeActive(targetSnapshot)) {
      const level = targetSnapshot?.outlineSourceStatus?.surgicalTargetLevel ?? 'Unit';
      return [
        ` Orchestration workflow (Outline Surgical Mode — Modular 7-Block ${level}-Level Specification):`,
        webappBubbleLanguageRule,
        `1. Follow the 7-Block Outline Surgical ${level} specification below and emit \`<aura_message_bubble>\` followed by \`<aura_action>{"intent":"confirm_generation", ...}</aura_action>\` with the surgical \`proposal.breakdown\`, \`proposal.approach\`, and complete \`refinedPrompt\`.`,
        `2. Stage-Specific Analysis & Planning Directions:\n${stageDirections}`,
        '3. Active Target & Cross-Stage Lookup: context.target.currentSummary contains a structural digest of the currently selected target, and Conversation state may include crossStageDigests from other stages/chapters. Only if the user asks to inspect or align with another stage or chapter (Outline, Resource, Practice, Quiz, Present, Lesson) that is NOT yet present in crossStageDigests, emit <aura_lookup>{"stage":"Resource","chapter":"optional chapter title"}</aura_lookup> so the orchestrator can fetch that stage/chapter digest and re-run analysis once.',
      ].join(' ');
    }
    if (isOutlinePhase6Active(targetSnapshot)) {
      const isReadOnlyChat = targetSnapshot?.outlineSourceStatus?.phase6FeedbackMode === 'chat';
      return [
        ' Orchestration workflow (Outline Phase 6 — Modular 7-Block Schema Compilation Specification):',
        webappBubbleLanguageRule,
        isReadOnlyChat
          ? '1. Follow the 7-Block Outline Phase 6 consultation specification below and keep `<aura_action>` set to `{"intent":"conversation"}` for this read-only consultation turn.'
          : '1. Follow the 7-Block Outline Phase 6 specification below and emit `<aura_message_bubble>` followed by `<aura_action>{"intent":"confirm_generation", ...}</aura_action>` with the 5-step `proposal.breakdown`, `proposal.approach`, and complete `refinedPrompt`.',
        `2. Stage-Specific Analysis & Planning Directions:\n${stageDirections}`,
        '3. Active Target & Cross-Stage Lookup: context.target.currentSummary contains a structural digest of the currently selected target, and Conversation state may include crossStageDigests from other stages/chapters. Only if the user asks to inspect or align with another stage or chapter (Outline, Resource, Practice, Quiz, Present, Lesson) that is NOT yet present in crossStageDigests, emit <aura_lookup>{"stage":"Resource","chapter":"optional chapter title"}</aura_lookup> so the orchestrator can fetch that stage/chapter digest and re-run analysis once.',
      ].join(' ');
    }
    const activePhaseNum = isOutlinePhase2Active(targetSnapshot)
      ? 2
      : isOutlinePhase3Active(targetSnapshot)
        ? 3
        : isOutlinePhase4Active(targetSnapshot)
          ? 4
          : isOutlinePhase5Active(targetSnapshot)
            ? 5
            : 1;
    return [
      ` Orchestration workflow (Outline Phase ${activePhaseNum} — Modular 7-Block Curriculum Specification):`,
      webappBubbleLanguageRule,
      `1. Follow the 7-Block Outline Phase ${activePhaseNum} specification below and keep \`<aura_action>\` set to \`{"intent":"conversation"}\` throughout Phase ${activePhaseNum}.`,
      `2. Stage-Specific Analysis & Planning Directions:\n${stageDirections}`,
      '3. Active Target & Cross-Stage Lookup: context.target.currentSummary contains a structural digest of the currently selected target, and Conversation state may include crossStageDigests from other stages/chapters. Only if the user asks to inspect or align with another stage or chapter (Outline, Resource, Practice, Quiz, Present, Lesson) that is NOT yet present in crossStageDigests, emit <aura_lookup>{"stage":"Resource","chapter":"optional chapter title"}</aura_lookup> so the orchestrator can fetch that stage/chapter digest and re-run analysis once.',
    ].join(' ');
  }

  if (
    (normalizedStage === 'practice' || normalizedStage === 'quiz') &&
    targetSnapshot?.assessmentSourceStatus
  ) {
    const assStatus = targetSnapshot.assessmentSourceStatus;
    const isPhase2ProposalTurn =
      Boolean(assStatus.phase1Completed && !assStatus.phase1FeedbackMode && assStatus.phase2FeedbackMode !== 'chat') ||
      Boolean(assStatus.surgicalTargetKind);
    return [
      ` Orchestration workflow (${assStatus.stage} 2-Phase Assessment Specification):`,
      webappBubbleLanguageRule,
      isPhase2ProposalTurn
        ? `1. Follow the ${assStatus.stage} specification below and emit \`<aura_message_bubble>\` followed immediately by \`<aura_action>{"intent":"confirm_generation", ...}</aura_action>\`.`
        : `1. Follow the ${assStatus.stage} Phase 1 specification below and keep \`<aura_action>\` set to \`{"intent":"conversation"}\`.`,
      `2. Stage-Specific Analysis & Planning Directions:\n${stageDirections}`,
      '3. Active Target & Cross-Stage Lookup: Only if the user asks to inspect another stage/chapter not yet in crossStageDigests, emit <aura_lookup>{"stage":"Resource","chapter":"optional chapter title"}</aura_lookup>.',
    ].join(' ');
  }

  if (normalizedStage === 'present' && targetSnapshot?.presentSourceStatus) {
    const presStatus = targetSnapshot.presentSourceStatus;
    const isPhase2ProposalTurn =
      Boolean(presStatus.phase1Completed && !presStatus.phase1FeedbackMode && presStatus.phase2FeedbackMode !== 'chat') ||
      Boolean(presStatus.surgicalTargetKind);
    return [
      ' Orchestration workflow (Present 2-Phase Segment Storyboard & Slide Specification):',
      webappBubbleLanguageRule,
      isPhase2ProposalTurn
        ? '1. Follow the Present specification below and emit `<aura_message_bubble>` followed immediately by `<aura_action>{"intent":"confirm_generation", ...}</aura_action>`.'
        : '1. Follow the Present Phase 1 specification below and keep `<aura_action>` set to `{"intent":"conversation"}`.',
      `2. Stage-Specific Analysis & Planning Directions:\n${stageDirections}`,
      '3. Active Target & Cross-Stage Lookup: Only if the user asks to inspect another stage/chapter not yet in crossStageDigests, emit <aura_lookup>{"stage":"Resource","chapter":"optional chapter title"}</aura_lookup>.',
    ].join(' ');
  }

  if (normalizedStage === 'lesson' && targetSnapshot?.lessonSourceStatus) {
    const lesStatus = targetSnapshot.lessonSourceStatus;
    const isPhase2ProposalTurn =
      Boolean(
        lesStatus.phase1Completed &&
          !lesStatus.phase1FeedbackMode &&
          lesStatus.phase2FeedbackMode !== 'chat',
      ) || Boolean(lesStatus.surgicalTargetKind);
    return [
      ' Orchestration workflow (Lesson 2-Phase Per-Video Transcript & Composite Blueprint Specification):',
      webappBubbleLanguageRule,
      isPhase2ProposalTurn
        ? '1. Follow the Lesson specification below and emit `<aura_message_bubble>` followed immediately by `<aura_action>{"intent":"confirm_generation", ...}</aura_action>`.'
        : '1. Follow the Lesson Phase 1 specification below and keep `<aura_action>` set to `{"intent":"conversation"}`.',
      `2. Stage-Specific Analysis & Planning Directions:\n${stageDirections}`,
      '3. Active Target & Cross-Stage Lookup: Only if the user asks to inspect another stage/chapter not yet in crossStageDigests, emit <aura_lookup>{"stage":"Resource","chapter":"optional chapter title"}</aura_lookup>.',
    ].join(' ');
  }

  if (normalizedStage === 'resources' && targetSnapshot?.resourceSourceStatus) {
    const resStatus = targetSnapshot.resourceSourceStatus;
    const isPostBlueprintOrSurgicalTurn =
      Boolean(
        resStatus.phase1Completed &&
          resStatus.phase2Completed &&
          resStatus.phase3Completed &&
          !resStatus.phase1FeedbackMode &&
          !resStatus.phase2FeedbackMode &&
          !resStatus.phase3FeedbackMode,
      ) ||
      Boolean(resStatus.surgicalTargetKind);
    if (!isPostBlueprintOrSurgicalTurn) {
      const activeResPhase =
        resStatus.phase1Completed &&
        resStatus.phase2Completed &&
        !resStatus.phase1FeedbackMode &&
        !resStatus.phase2FeedbackMode
          ? 3
          : resStatus.phase1Completed && !resStatus.phase1FeedbackMode
            ? 2
            : 1;
      return [
        ` Orchestration workflow (Resource Phase ${activeResPhase} Blueprint Specification):`,
        webappBubbleLanguageRule,
        `1. Follow the Resource Phase ${activeResPhase} specification below and keep \`<aura_action>\` set to \`{"intent":"conversation"}\`.`,
        `2. Stage-Specific Analysis & Planning Directions:\n${stageDirections}`,
        '3. Active Target & Cross-Stage Lookup: Only if the user asks to inspect another stage/chapter not yet in crossStageDigests, emit <aura_lookup>{"stage":"Outline","chapter":"optional chapter title"}</aura_lookup>.',
      ].join(' ');
    }
  }

  return [
    ' Orchestration workflow (Analyze -> Propose -> Refine -> Approve -> Generate JSON):',
    webappBubbleLanguageRule,
    '1. STRICT RULE — NEVER write out the actual generated questions, MCQs, answer keys, full lesson/resource text, or raw stage JSON in chat.',
    '2. When the user asks to create, generate, draft, add, rewrite, or refine curriculum content (or refines/adjusts an existing proposal when context.target.hasActiveProposal is true, INCLUDING consultative refinements like "I think it should be 80% calculations and 20% probing the skill, what do you think?") AND context.target.targetReady is true:',
    '   - If the user asks a consultative question while proposing a refinement or split (e.g., "what do you think?"), address their pedagogical question concisely inside `proposal.objective` (and/or 1-2 brief sentences before `<aura_action>`) AND always emit the updated `<aura_action>{"intent":"confirm_generation", ...}</aura_action>` proposal card locking in their requested split/refinement so they can immediately click Approve & Generate.',
    '   - When no question was asked, do NOT write duplicate prose paragraphs outside <aura_action>; the UI renders your proposal directly from the structured JSON inside <aura_action>.',
    '   - Output a single <aura_action>{"intent":"confirm_generation","summary":"This proposal will ... (1 concise complete-thought paragraph sentence starting with \'This proposal\', ZERO bullets, ZERO parenthetical count dumps, ZERO em-dashes)","refinedPrompt":"complete self-contained generation instruction incorporating the original request, all refinements so far, and if any images are attached in context.attachments, a thorough transcription/extraction of all relevant text, diagrams, questions, or facts visible in the attached image(s)","proposal":{"title":"<Concise Action/Phase Title — NEVER put item/slide/question counts in title>","subtitle":"<Single Leaf Target Title ONLY — NEVER a Stage · Chapter · Topic breadcrumb chain>","summary":"This proposal will ... (1 concise paragraph sentence in a complete thought stating what will be generated; ZERO bullets, ZERO parenthetical count lists, ZERO em-dashes)","summaryBullets":["Short scannable sentence 1 stating what will be built.","Short scannable sentence 2 stating the pedagogical or language rule.","Short scannable sentence 3 stating how schema/coverage quality is guaranteed."],"stats":[{"label":"Stage","value":"<Stage>"},{"label":"Planned Steps","value":"<Number>"}],"objective":"1-2 sentences stating the exact analytical and pedagogical goal","breakdown":[{"label":"Step title describing the analytical action","count":"optional step scope/allocation subtitle","details":"Point 1 explaining the first analytical sub-action\\nPoint 2 explaining the second analytical sub-action\\nPoint 3 explaining the concrete output mapping"}],"approach":[{"label":"Approach pillar title (e.g. Cognitive & Pedagogical Alignment)","count":"optional standard/scope subtitle","details":"Point 1 explaining the pedagogical or technical method\\nPoint 2 explaining how quality, distractors, or explanations are enforced"}]}}</aura_action> block.',
    '   - CRITICAL RULE FOR proposal.breakdown AND proposal.approach — STEP-BY-STEP ANALYSIS PLAN (NO SUMMARIZATION):',
    '     * NEVER collapse or summarize proposal.breakdown into 1 or 2 generic output summaries (e.g., NEVER output a single item like "Multiple-choice Questions: Questions covering core concepts...").',
    '     * Format BOTH proposal.breakdown (4 to 6 items) and proposal.approach (2 to 4 items) as arrays of objects with "label" (title), optional "count" (subtitle), and "details" formatted as 2 to 4 clear, newline-separated points ("Point 1\\nPoint 2\\nPoint 3") so the content under each numbered item renders as distinct bullet points.',
    '     * Instead, proposal.breakdown MUST be a sequence of 4 to 6 concrete analysis steps explaining HOW you will analyze the curriculum/source material and construct the target stage output so the user can determine if your analytical plan is the right call:',
    '       - Step 1 (Inspect Source & Curriculum Structure): Detail which exact chapter topics, headings, segments, or source sections in context.target (including context.target.chapterTopics if present) will be examined and extracted.',
    '       - Step 2 (Map Concepts & Allocate Scope Across Topics): Detail how concepts, facts, and item counts will be mapped across each specific topic/heading in the chapter without summarizing them away.',
    '       - Step 3 (Analyze Cognitive Depth & Misconceptions): Explain how you will analyze grade-level complexity (context.target.className), cognitive levels (recall, comprehension, application), and plausible misconceptions/distractors or step-by-step scaffolding.',
    '       - Step 4 (Synthesize Stage Items & Explanations): Explain how each item stem/section, answer/step, and detailed explanation will be constructed from the analyzed source material.',
    '       - Step 5 (Verify Coverage & Strict Stage Schema): Explain how you will verify complete topic coverage, eliminate duplicates, and enforce the strict stage JSON contract.',
    `   - Stage-Specific Analysis & Planning Directions:\n${stageDirections}`,
    '3. When the user wants to generate or edit curriculum content but context.target.targetReady is false, emit `<aura_message_bubble>{"phase":1,"mode":"needs_target","status":"awaiting_input","heading":"Target Selection Required","subtitle":"<Single Leaf Scope>","overview":"<1 concise complete-thought paragraph sentence with zero bullets and zero em-dashes>","summary":["Select the required curriculum target before generating content.","Unlocks source context, objectives, and schema validation for this stage."],"highlights":[{"label":"Select Active Target","summary":"Choose the required Chapter or Topic in the Workspace Pane."}],"nextActionPrompt":"Click Select Chapter or Select Part below to continue."}</aura_message_bubble>` followed immediately by `<aura_action>{"intent":"needs_target"}</aura_action>`.',
    '4. For general questions or discussion that do not propose content changes, ALWAYS emit `<aura_message_bubble>{"phase":1,"mode":"consultation","status":"answered","heading":"<Concise Topic Heading — zero counts>","subtitle":"<Optional Single Leaf Scope>","overview":"<1 concise complete-thought paragraph sentence answering directly with zero bullets and zero em-dashes>","summary":["<Short scannable takeaway 1.>","<Short scannable takeaway 2.>"],"highlights":[{"label":"<Key Point 1>","summary":"<Supporting detail without inline · or → chains>"}],"nextActionPrompt":"<1 concise next-step sentence>"}</aura_message_bubble>` followed immediately by `<aura_action>{"intent":"conversation"}</aura_action>`.',
    '5. Active Target & Cross-Stage Lookup: context.target.currentSummary contains a structural digest of the currently selected target, and Conversation state may include crossStageDigests from other stages/chapters. Only if the user asks to inspect or align with another stage or chapter (Outline, Resource, Practice, Quiz, Present, Lesson) that is NOT yet present in crossStageDigests, emit <aura_lookup>{"stage":"Resource","chapter":"optional chapter title"}</aura_lookup> so the orchestrator can fetch that stage/chapter digest and re-run analysis once.',
  ].join(' ');
}

export const buildStageAnalysisInstructions = getStageAnalysisPrompt;
