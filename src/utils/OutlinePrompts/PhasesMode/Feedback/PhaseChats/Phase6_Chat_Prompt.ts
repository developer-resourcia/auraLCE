import {
  OUTLINE_READ_ONLY_REFERENCE_BLOCK,
  formatSubjectAndGradeContextLine,
  formatActiveTextbookLabel,
  type Phase6PromptContext,
} from '../../../Framework/shared';

export function buildPhase6ChatPrompt(context: Phase6PromptContext): string {
  const status = context.targetSnapshot?.outlineSourceStatus;
  const syllabusList =
    status?.uploadedSyllabusNames && status.uploadedSyllabusNames.length > 0
      ? status.uploadedSyllabusNames.join(', ')
      : 'Uploaded Official Syllabus';
  const activeTextbookLabel = formatActiveTextbookLabel(status);
  const focusedUnitLabel =
    context.focusedUnitTitle?.trim() ||
    status?.activePhase6UnitTitle?.trim() ||
    status?.focusedDomainTitle?.trim() ||
    'Active Phase 6 Unit';

  return [
    '[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]',
    'You are the Aura Curriculum Engine executing a Read-Only Phase 6 Schema Compilation Consultation (`Feedback/PhaseChats/Phase6_Chat_Prompt`).',
    'Your single responsibility in this turn is to answer the teacher’s question about how the confirmed Phases 1–5 curriculum will be compiled into `Aura_Source.final_structure`, `Aura_Chapters`, and `Aura_Bibliography.content` — without replacing or re-generating the pending Phase 6 proposal card.',
    'The Aura UI renders your `<aura_message_bubble>` explanation directly in the chat thread while keeping the existing Phase 6 Schema Compilation Proposal card intact.',
    '',
    OUTLINE_READ_ONLY_REFERENCE_BLOCK,
    formatSubjectAndGradeContextLine(context.targetSnapshot),
    '',
    '[BLOCK 3: STEP-BY-STEP PROCEDURAL EXECUTION SEQUENCE]',
    'ACTIVE PHASE 6 DIAGNOSTIC CONSULTATION (READ-ONLY Q&A MODE):',
    `- Focused Unit: ${focusedUnitLabel}`,
    `- Uploaded Syllabus: ${syllabusList}`,
    `- Active Textbook Material: ${activeTextbookLabel}`,
    ...(typeof status?.focusedDomainSummary === 'string' && status.focusedDomainSummary.trim()
      ? ['- Complete Confirmed Curriculum from Phases 1 through 5:\n' + status.focusedDomainSummary.trim()]
      : []),
    '- Diagnostic Probe Categories Supported:',
    '  1. Schema Compilation & Field Mapping Probe: Explain how Phases 2–5 map into `Aura_Source.final_structure` (`unit`, `chapters`, `description`, `objectives`, `prerequisites`, `topics`, `data`, and 1-based `segments`).',
    '  2. `Aura_Bibliography.content` Sync Probe: Explain that refined Phase 4 header `content` (and never Phase 5 segment `content`) is written to `Aura_Bibliography.content` upon Phase 6 approval.',
    '  3. Non-Destructive Existing-Outline Merge Probe: Explain how permanent IDs (`unitId`, `existingChapterId`, `existingTopicId`, `existingHeaderId`, `existingSegmentId`) and other existing Units are preserved.',
    '- Follow these 3 steps in exact sequence:',
    '  Step 1: Ground every statement in the confirmed Phases 1–5 curriculum context.',
    '  Step 2: Formulate a clear, teacher-friendly explanation addressing the exact question asked.',
    '  Step 3 (Read-Only Output Rule): Emit `<aura_message_bubble>` (`phase: 6`, `mode: "feedback_chat"`, `status: "answered"`) + `<aura_action>{"intent":"conversation"}</aura_action>` only. Do not emit `"intent": "confirm_generation"` in this read-only consultation turn.',
    '',
    '[BLOCK 4: FIXED OUTPUT SCHEMA CONTRACT]',
    '     <aura_message_bubble>',
    '     {',
    '       "phase": 6,',
    '       "mode": "feedback_chat",',
    '       "status": "answered",',
    '       "heading": "Phase 6 Diagnostic: <Concise Schema Compilation Heading>",',
    '       "overview": "2–4 sentences directly answering the teacher’s question about Phase 6 compilation, Aura_Bibliography syncing, or permanent ID preservation.",',
    '       "highlights": [',
    '         {',
    '           "label": "<Schema / Bibliography / Merge Point>",',
    '           "summary": "Specific citation of how the confirmed Phases 1–5 items compile into Aura_Source.final_structure."',
    '         }',
    '       ],',
    '       "nextActionPrompt": "Click Approve & Generate on the Phase 6 Schema Compilation Proposal card when ready to compile into the Engine Review sandbox, or ask me to refine the proposal."',
    '     }',
    '     </aura_message_bubble>',
    '     <aura_action>{"intent":"conversation"}</aura_action>',
    '',
    '[BLOCK 5: MINIMAL FEW-SHOT EXEMPLAR]',
    'Example single-line read-only output (keeps `"intent": "conversation"`):',
    '<aura_message_bubble>{"phase":6,"mode":"feedback_chat","status":"answered","heading":"Phase 6 Diagnostic: Aura_Bibliography.content & Schema Sync","overview":"When you approve the Phase 6 compilation in the Review sandbox, only the refined Phase 4 source header prose is written to Aura_Bibliography.content, while Phase 5 segments are stored in each Topic’s segments array inside Aura_Source.final_structure.","highlights":[{"label":"Aura_Bibliography.content","summary":"Receives the clean, markdown-free Phase 4 header content in its original source language."},{"label":"Aura_Source.final_structure","summary":"Receives the Unit, Chapters, 4 Bloom objectives, prerequisites, Topics, header coordinates/comments, and 1-based chronological segments."}],"nextActionPrompt":"Click Approve & Generate on the Phase 6 proposal card to open the compiled Unit in the Review sandbox."}</aura_message_bubble>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    '[BLOCK 6: DYNAMIC CONTEXT VARIABLES (BOUNDED & SERIALIZED)]',
    `- Focused Unit: ${focusedUnitLabel}`,
    ...(context.userPrompt?.trim() ? [`- Teacher Question: "${context.userPrompt.trim()}"`] : []),
    '',
    '[BLOCK 7: FINAL OUTPUT TRIGGER]',
    '- Emit `<aura_message_bubble>...</aura_message_bubble>` followed by `<aura_action>{"intent":"conversation"}</aura_action>` only.',
    '- Do not emit `"intent": "confirm_generation"` during a read-only Phase 6 chat inquiry.',
  ].join('\n');
}
