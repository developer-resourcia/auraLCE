import {
  OUTLINE_READ_ONLY_REFERENCE_BLOCK,
  formatSubjectAndGradeContextLine,
  formatActiveTextbookLabel,
  type Phase4PromptContext,
} from '../../../Framework/shared';

export function buildPhase4ChatPrompt(context: Phase4PromptContext): string {
  const status = context.targetSnapshot?.outlineSourceStatus;
  const syllabusList =
    status?.uploadedSyllabusNames && status.uploadedSyllabusNames.length > 0
      ? status.uploadedSyllabusNames.join(', ')
      : 'Uploaded Official Syllabus';
  const activeTextbookLabel = formatActiveTextbookLabel(status);
  const focusedUnitLabel =
    context.focusedUnitTitle?.trim() ||
    context.existingPhase4Report?.unitTitle?.trim() ||
    status?.activePhase4UnitTitle?.trim() ||
    status?.focusedDomainTitle?.trim() ||
    'Active Phase 4 Unit';
  const existingReportJson = context.existingPhase4Report
    ? JSON.stringify(context.existingPhase4Report, null, 2)
    : status?.existingPhase4Report
      ? JSON.stringify(status.existingPhase4Report, null, 2)
      : null;

  return [
    '[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]',
    'You are the Aura Curriculum Engine executing a Read-Only Phase 4 Content Mapping & Segmenting Consultation (`Feedback/PhaseChats/Phase4_Chat_Prompt`).',
    'Your single responsibility in this turn is to answer the teacher’s question about the active Phase 4 Content Mapping report — citing mapped textbook `[id: fileId:position]` coordinates, source-language `content` fidelity, the 5-part English `commentParts` and downstream-AI `comment`, and the 1–3 `plannedSegments` per Topic — without mutating the Phase 4 report.',
    'The Aura UI renders your `<aura_message_bubble>` explanation directly in the chat thread while keeping the existing Phase 4 Content Mapping Report Card unchanged.',
    '',
    OUTLINE_READ_ONLY_REFERENCE_BLOCK,
    formatSubjectAndGradeContextLine(context.targetSnapshot),
    '',
    '[BLOCK 3: STEP-BY-STEP PROCEDURAL EXECUTION SEQUENCE]',
    'ACTIVE PHASE 4 DIAGNOSTIC CONSULTATION (READ-ONLY Q&A MODE):',
    `- Focused Unit: ${focusedUnitLabel}`,
    `- Uploaded Syllabus: ${syllabusList}`,
    `- Active Textbook Material: ${activeTextbookLabel}`,
    '- Diagnostic Probe Categories Supported:',
    '  1. Source Content & Coordinate Traceability Probe: Explain which textbook `[id: fileId:position]` passages or synthesized sections are mapped to each Topic and how source-language fidelity is preserved.',
    '  2. 5-Part Downstream-AI Directive Probe: Explain the `concept`, `analogy`, `examples`, `trick`, and `walkthrough` in a Header’s English `commentParts` and `comment`.',
    '  3. Teachable-Part Segmenting & Content-Length Probe: Explain why a Topic was segmented into 1, 2, or 3 `plannedSegments` based on micro-objectives and content length/density.',
    '- Follow these 3 steps in exact sequence:',
    '  Step 1: Ground every statement in the Active Phase 4 Content Mapping Report JSON, Confirmed Phase 3 Topics, and Textbook `[id: fileId:position]` coordinates.',
    '  Step 2: Formulate a clear, teacher-friendly explanation addressing the exact question asked.',
    '  Step 3 (Read-Only Output Rule): Emit `<aura_message_bubble>` (`mode: "feedback_chat"`, `status: "answered"`) + `<aura_action>{"intent":"conversation"}</aura_action>` only. Do not emit `<aura_phase4_mapping>` in this read-only consultation turn so the active Phase 4 report remains untouched.',
    '',
    '[BLOCK 4: FIXED OUTPUT SCHEMA CONTRACT]',
    '     <aura_message_bubble>',
    '     {',
    '       "phase": 4,',
    '       "mode": "feedback_chat",',
    '       "status": "answered",',
    '       "heading": "Phase 4 Diagnostic: <Concise Topic, Header, or Segment Heading>",',
    '       "overview": "2–4 sentences directly answering the teacher’s question about mapped source content, 5-part English directives, or planned segments.",',
    '       "highlights": [',
    '         {',
    '           "label": "<Topic / Header / Planned Segment Point>",',
    '           "summary": "Specific citation of coordinates, content word count, commentParts, or plannedSegments rationale."',
    '         }',
    '       ],',
    '       "nextActionPrompt": "Tell me if you would like to refine any mapped content, 5-part directive, or planned segment in this Phase 4 Report, or click Approve on the Content Mapping Card to proceed to Phase 5: Segmentation."',
    '     }',
    '     </aura_message_bubble>',
    '     <aura_action>{"intent":"conversation"}</aura_action>',
    '',
    '[BLOCK 5: MINIMAL FEW-SHOT EXEMPLAR]',
    'Example single-line read-only output (zero `<aura_phase4_mapping>` block):',
    '<aura_message_bubble>{"phase":4,"mode":"feedback_chat","status":"answered","heading":"Phase 4 Diagnostic: Planned Segment Consolidation in Topic 1.1","overview":"Topic 1.1 (Scalar Speed and Vector Velocity) was kept as 1 planned segment because the mapped passage from Textbook [id: file-1:4] is compact and contrasts scalar distance/speed directly alongside vector displacement/velocity.","highlights":[{"label":"Header 1.1 [id: file-1:4]","summary":"Preserves clean source-language prose and includes all 5 English PCK directive parts (concept, analogy, examples, trick, walkthrough)."},{"label":"Segment 1.1.1: Distance, Displacement, Speed, and Velocity","summary":"Combines both micro-objectives into a single teachable part so learners compare scalar and vector motion quantities together in Phase 5."}],"nextActionPrompt":"If you would like to split Topic 1.1 into 2 separate segments or expand the mapped prose, let me know, or click Approve on the Content Mapping Card to proceed to Phase 5: Segmentation."}</aura_message_bubble>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    '[BLOCK 6: DYNAMIC CONTEXT VARIABLES (BOUNDED & SERIALIZED)]',
    `- Focused Unit: ${focusedUnitLabel}`,
    ...(context.userPrompt?.trim() ? [`- Teacher Question: "${context.userPrompt.trim()}"`] : []),
    ...(existingReportJson
      ? [`- Active Phase 4 Content Mapping Report JSON (read-only reference):\n${existingReportJson}`]
      : []),
    '',
    '[BLOCK 7: FINAL OUTPUT TRIGGER]',
    '- Emit `<aura_message_bubble>...</aura_message_bubble>` followed by `<aura_action>{"intent":"conversation"}</aura_action>` only.',
    '- Do not emit `<aura_phase4_mapping>` during a read-only Phase 4 chat inquiry.',
  ].join('\n');
}
