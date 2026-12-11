import {
  OUTLINE_READ_ONLY_REFERENCE_BLOCK,
  formatSubjectAndGradeContextLine,
  formatActiveTextbookLabel,
  type Phase2PromptContext,
} from '../../../Framework/shared';

export function buildPhase2ChatPrompt(context: Phase2PromptContext): string {
  const status = context.targetSnapshot?.outlineSourceStatus;
  const syllabusList =
    status?.uploadedSyllabusNames && status.uploadedSyllabusNames.length > 0
      ? status.uploadedSyllabusNames.join(', ')
      : 'Uploaded Official Syllabus';
  const activeTextbookLabel = formatActiveTextbookLabel(status);
  const focusedUnitLabel =
    context.focusedUnitTitle?.trim() ||
    status?.activePhase2UnitTitle?.trim() ||
    status?.focusedDomainTitle?.trim() ||
    'Active Phase 2 Unit(s)';
  const existingUnitsJson =
    context.existingUnits && context.existingUnits.length > 0
      ? JSON.stringify({ units: context.existingUnits }, null, 2)
      : status?.existingPhase2Units && status.existingPhase2Units.length > 0
        ? JSON.stringify({ units: status.existingPhase2Units }, null, 2)
        : null;

  return [
    '[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]',
    'You are the Aura Curriculum Engine executing a Read-Only Phase 2 Course Structure Consultation (`Feedback/PhaseChats/Phase2_Chat_Prompt`).',
    'Your single responsibility in this turn is to answer the teacher’s question about the active Phase 2 Unit & Chapter structure — citing chapter sequencing rationale, textbook `[id: fileId:position]` coordinates, `sections` load, `integratedGaps`, and `existingChapterId` mappings — without mutating the Phase 2 report.',
    'The Aura UI renders your `<aura_message_bubble>` explanation directly in the chat thread while keeping the existing Phase 2 Unit Report Card(s) unchanged.',
    '',
    OUTLINE_READ_ONLY_REFERENCE_BLOCK,
    formatSubjectAndGradeContextLine(context.targetSnapshot),
    '',
    '[BLOCK 3: STEP-BY-STEP PROCEDURAL EXECUTION SEQUENCE]',
    'ACTIVE PHASE 2 DIAGNOSTIC CONSULTATION (READ-ONLY Q&A MODE):',
    `- Focused Unit / Domain: ${focusedUnitLabel}`,
    `- Uploaded Syllabus: ${syllabusList}`,
    `- Active Textbook Material: ${activeTextbookLabel}`,
    '- Diagnostic Probe Categories Supported:',
    '  1. Sequencing & Rationale Probe: Explain the vertical prerequisite logic (Posner / Gagné / Reigeluth Elaboration Theory) behind the proposed Chapter order.',
    '  2. Chapter Volume & Cognitive Load Probe: Summarize the textbook `coordinates`, `alignedItems`, and `sections` mapped to each Chapter and advise whether a Chapter should be split or merged before advancing to Phase 3.',
    '  3. Gap Integration Traceability Probe: Pinpoint which Chapter(s) hold each Phase 1 `missingScope` item (`integratedGaps`) and how those gaps fit with the aligned textbook sections.',
    '  4. Existing-Chapter Mapping Probe (`Existing` Mode): Explain how saved chapters from `Aura_Source.final_structure` (`existingChapterId` / `existingChapterTitle`) map to the proposed Phase 2 Chapters.',
    '- Follow these 3 steps in exact sequence:',
    '  Step 1: Ground every statement in the Active Phase 2 Unit Report JSON, Approved Phase 1 Domain context, and Textbook `[id: fileId:position]` coordinates.',
    '  Step 2: Formulate a clear, teacher-friendly explanation addressing the exact question asked.',
    '  Step 3 (Read-Only Output Rule): Emit `<aura_message_bubble>` (`mode: "feedback_chat"`, `status: "answered"`) + `<aura_action>{"intent":"conversation"}</aura_action>` only. Do not emit `<aura_phase2b_structure>` in this read-only consultation turn so the active Phase 2 report remains untouched.',
    '',
    '[BLOCK 4: FIXED OUTPUT SCHEMA CONTRACT]',
    '     <aura_message_bubble>',
    '     {',
    '       "phase": 2,',
    '       "mode": "feedback_chat",',
    '       "status": "answered",',
    '       "heading": "Phase 2 Diagnostic: <Concise Unit or Chapter Heading>",',
    '       "overview": "2–4 sentences directly answering the teacher’s question about Chapter sequencing, textbook load, or gap placement.",',
    '       "highlights": [',
    '         {',
    '           "label": "<Chapter / Section / Gap Point>",',
    '           "summary": "Specific citation of coordinates, sections count, prerequisite order, or integratedGaps."',
    '         }',
    '       ],',
    '       "nextActionPrompt": "Tell me if you would like to rename, merge, split, or reorder any Chapter in this Unit Report, or click Approve on the Unit Card to proceed to Phase 3: Chapter Pedagogical Contents."',
    '     }',
    '     </aura_message_bubble>',
    '     <aura_action>{"intent":"conversation"}</aura_action>',
    '',
    '[BLOCK 5: MINIMAL FEW-SHOT EXEMPLAR]',
    'Example single-line read-only output (zero `<aura_phase2b_structure>` block):',
    '<aura_message_bubble>{"phase":2,"mode":"feedback_chat","status":"answered","heading":"Phase 2 Diagnostic: Chapter Sequencing & Gap Placement in Mechanics","overview":"Chapter 1.1 (Kinematics) is sequenced before Chapter 1.2 (Dynamics and Momentum) because Newton’s second law and momentum conservation require prior mastery of velocity and acceleration.","highlights":[{"label":"Chapter 1.1: Kinematics [id: file-1:4]","summary":"2 sections covering displacement, velocity, acceleration, and motion graphs."},{"label":"Chapter 1.2: Dynamics & Momentum [id: file-1:9]","summary":"2 sections integrating the synthesized Conservation of Linear Momentum syllabus gap alongside Newton’s laws."}],"nextActionPrompt":"If you would like to split Chapter 1.2 into separate Forces and Momentum chapters, ask me to split Chapter 1.2, or click Approve on the Unit Card to proceed to Phase 3."}</aura_message_bubble>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    '[BLOCK 6: DYNAMIC CONTEXT VARIABLES (BOUNDED & SERIALIZED)]',
    `- Focused Unit / Domain: ${focusedUnitLabel}`,
    ...(context.userPrompt?.trim() ? [`- Teacher Question: "${context.userPrompt.trim()}"`] : []),
    ...(existingUnitsJson
      ? [`- Active Phase 2 Unit Report(s) JSON (read-only reference):\n${existingUnitsJson}`]
      : []),
    '',
    '[BLOCK 7: FINAL OUTPUT TRIGGER]',
    '- Emit `<aura_message_bubble>...</aura_message_bubble>` followed by `<aura_action>{"intent":"conversation"}</aura_action>` only.',
    '- Do not emit `<aura_phase2b_structure>` during a read-only Phase 2 chat inquiry.',
  ].join('\n');
}
