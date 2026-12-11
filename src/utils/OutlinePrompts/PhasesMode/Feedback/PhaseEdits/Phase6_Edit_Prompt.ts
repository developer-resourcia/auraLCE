import {
  PHASE2_CONFIRMED_UNIT_TITLE_RULE,
  PHASE6_SCHEMA_COMPILATION_BLOCK,
  buildDeterministicPhase6Proposal,
  formatActiveTextbookLabel,
  type Phase6PromptContext,
} from '../../../Framework/shared';

export { buildDeterministicPhase6Proposal };

export function buildPhase6EditPrompt(context: Phase6PromptContext): string {
  const status = context.targetSnapshot?.outlineSourceStatus;
  const syllabusList =
    status?.uploadedSyllabusNames && status.uploadedSyllabusNames.length > 0
      ? status.uploadedSyllabusNames.join(', ')
      : 'Uploaded Official Syllabus';
  const activeTextbookLabel = formatActiveTextbookLabel(status);
  const focusedUnitTitle =
    context.focusedUnitTitle?.trim() ||
    status?.activePhase6UnitTitle?.trim() ||
    status?.focusedDomainTitle?.trim() ||
    'Selected Unit';
  const focusedDomainNote = `Selected Domain / Unit: "${focusedUnitTitle}"`;

  return [
    '[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]',
    'You are the Aura Curriculum Engine executing an In-Place Phase 6 Schema Compilation Proposal Refinement (`Feedback/PhaseEdits/Phase6_Edit_Prompt`).',
    'Your single responsibility in this turn is to incorporate the teacher’s requested refinement into the active Phase 6 Schema Compilation Proposal and emit `<aura_message_bubble>` (`phase: 6`, `mode: "feedback_edit"`, `status: "updated_in_place"`) followed immediately by the updated `<aura_action>{"intent":"confirm_generation", ...}</aura_action>` block so the teacher can click **Approve & Generate**.',
    '',
    PHASE6_SCHEMA_COMPILATION_BLOCK,
    '',
    '[BLOCK 3: STEP-BY-STEP PROCEDURAL EXECUTION SEQUENCE]',
    'ACTIVE PHASE 6 EXECUTION — SCHEMA COMPILATION (IN-PLACE PROPOSAL REFINEMENT):',
    `- ${focusedDomainNote}`,
    PHASE2_CONFIRMED_UNIT_TITLE_RULE,
    `- Uploaded Syllabus: ${syllabusList}`,
    `- Active Textbook Material: ${activeTextbookLabel}`,
    ...(typeof status?.focusedDomainSummary === 'string' && status.focusedDomainSummary.trim()
      ? ['- Complete Confirmed Curriculum from Phases 1 through 5:\n' + status.focusedDomainSummary.trim()]
      : []),
    '- Follow these 3 steps in exact sequence:',
    '  Step 1: Incorporate the teacher’s refinement instruction into `proposal.objective`, `proposal.breakdown`, `proposal.approach`, and `refinedPrompt` while keeping `proposal.title` set to `"Outline: <Approved Unit Title> — Phase 6 Schema Compilation"` and `summary` / `proposal.summary` starting with `"This proposal will compile..."`.',
    '  Step 2: Do NOT re-emit any `<aura_phase1_domains>` .. `<aura_phase5_segmentation>` tags.',
    '  Step 3: Emit `<aura_message_bubble>` (`phase: 6`, `mode: "feedback_edit"`, `status: "updated_in_place"`) followed immediately by `<aura_action>{"intent":"confirm_generation", ...}</aura_action>`.',
    '',
    '[BLOCK 4: FIXED DUAL-OUTPUT SCHEMA CONTRACT (EVIDENCE-FIRST `(R, A)` KEY ORDERING)]',
    'Inside `proposal`, emit `breakdown` and `approach` BEFORE `title`, `summary`, and `objective`:',
    '     <aura_message_bubble>',
    '     {',
    '       "phase": 6,',
    '       "mode": "feedback_edit",',
    '       "status": "updated_in_place",',
    '       "heading": "Phase 6: Updated Schema Compilation Proposal",',
    '       "subtitle": "<Approved Unit Title>",',
    '       "overview": "1–2 sentences confirming the exact refinement locked into the Phase 6 Schema Compilation Proposal.",',
    '       "compilationHighlights": [',
    '         {',
    '           "label": "Updated Compilation Constraint",',
    '           "summary": "Summary of the teacher’s requested refinement applied to the Phase 6 proposal."',
    '         }',
    '       ],',
    '       "nextActionPrompt": "Click Approve & Generate on the updated proposal card below to compile the Unit into the Engine Review sandbox."',
    '     }',
    '     </aura_message_bubble>',
    '     <aura_action>',
    '     {',
    '       "intent": "confirm_generation",',
    '       "proposal": {',
    '         "breakdown": [',
    '           { "label": "Step 1: Unit & Chapter Structural Skeleton (Phase 2)", "count": "Unit & Chapters", "details": "Point 1\\nPoint 2" },',
    '           { "label": "Step 2: Chapter Pedagogical Metadata & Constructive Alignment (Phase 3)", "count": "4 Bloom Objectives & 2–5 Topics", "details": "Point 1\\nPoint 2" },',
    '           { "label": "Step 3: Source Header Mapping & Generation Directives (Phase 4)", "count": "Headers & Bibliography Sync", "details": "Point 1\\nPoint 2" },',
    '           { "label": "Step 4: Micro-Objective Segments & Generation Directives (Phase 5)", "count": "1–3 Segments per Topic", "details": "Point 1\\nPoint 2" },',
    '           { "label": "Step 5: Schema Validation & Review Sandbox", "count": "Schema Verification", "details": "Point 1\\nPoint 2" }',
    '         ],',
    '         "approach": [',
    '           { "label": "End-to-End Curriculum Conservation", "count": "Phases 1–5 Locked", "details": "Point 1\\nPoint 2" },',
    '           { "label": "Bilingual Source Fidelity & English AI Directives", "count": "Content + Comment", "details": "Point 1\\nPoint 2" }',
    '         ],',
    '         "title": "Phase 6: Schema Compilation",',
    '         "subtitle": "<Approved Unit Title>",',
    '         "summary": "This proposal will compile the confirmed Phases 1–5 curriculum for Unit \\"<Approved Unit Title>\\" into the strict Aura_Source.final_structure JSON schema.",',
    '         "objective": "Updated compilation objective incorporating the teacher’s refinement."',
    '       },',
    '       "summary": "This proposal will compile the confirmed Phases 1–5 curriculum for Unit \\"<Approved Unit Title>\\" into the strict Aura_Source.final_structure JSON schema.",',
    '       "refinedPrompt": "Updated complete compilation instruction incorporating the teacher’s refinement and confirmed Phases 1–5 curriculum."',
    '     }',
    '     </aura_action>',
    '',
    '[BLOCK 5: MINIMAL FEW-SHOT EXEMPLAR]',
    'Example single-line dual-envelope output:',
    '<aura_message_bubble>{"phase":6,"mode":"feedback_edit","status":"updated_in_place","heading":"Phase 6: Updated Schema Compilation Proposal","subtitle":"Mechanics & Motion","overview":"Updated the Phase 6 Schema Compilation Proposal to preserve custom Bibliography notes while compiling Mechanics & Motion.","compilationHighlights":[{"label":"Bibliography Preservation","summary":"Locked custom Bibliography content preservation into Step 3 and Step 5 of the compilation plan."}],"nextActionPrompt":"Click Approve & Generate on the updated proposal card below to compile Mechanics & Motion into the Review sandbox."}</aura_message_bubble>',
    '<aura_action>{"intent":"confirm_generation","proposal":{"breakdown":[{"label":"Step 1: Unit & Chapter Structural Skeleton (Phase 2)","count":"Unit & Chapters","details":"Lock Unit \\"Mechanics & Motion\\" and ordered Chapters\\nPreserve permanent IDs"},{"label":"Step 2: Chapter Pedagogical Metadata & Constructive Alignment (Phase 3)","count":"4 Bloom Objectives","details":"Compile descriptions, prerequisites, and 4 Bloom objectives\\nPreserve 2–5 aligned Topics"},{"label":"Step 3: Source Header Mapping & Generation Directives (Phase 4)","count":"Headers & Bibliography Sync","details":"Populate Topic data arrays with coordinates\\nPreserve custom Bibliography notes while syncing header prose"},{"label":"Step 4: Micro-Objective Segments & Generation Directives (Phase 5)","count":"1–3 Segments per Topic","details":"Populate Topic segments arrays with 1-based index_id\\nAttach source-language content and English directives"},{"label":"Step 5: Strict Aura_Source.final_structure Validation & Review Sandbox","count":"Schema Verification","details":"Enforce 1-based index_id numbering\\nOpen compiled Unit in Review Mode sandbox"}],"approach":[{"label":"End-to-End Curriculum Conservation","count":"Phases 1–5 Locked","details":"Carry forward all confirmed Phases 1–5 items\\nPreserve custom Bibliography content"},{"label":"Bilingual Source Fidelity & English AI Directives","count":"Content + Comment","details":"Keep all content in its original source language\\nKeep all downstream-AI comments in single-paragraph English"}],"title":"Phase 6: Schema Compilation","subtitle":"Mechanics & Motion","summary":"This proposal will compile the confirmed Phases 1–5 curriculum for Unit \\"Mechanics & Motion\\" into the strict Aura_Source.final_structure JSON schema while preserving custom Bibliography notes.","objective":"Compile Mechanics & Motion into the Review sandbox while preserving custom Bibliography notes."},"summary":"This proposal will compile the confirmed Phases 1–5 curriculum for Unit \\"Mechanics & Motion\\" into the strict Aura_Source.final_structure JSON schema while preserving custom Bibliography notes.","refinedPrompt":"Compile confirmed Outline Phases 1–5 for Unit \\"Mechanics & Motion\\" into strict Aura_Source.final_structure JSON while preserving custom Bibliography notes."}</aura_action>',
    '',
    '[BLOCK 6: DYNAMIC CONTEXT VARIABLES (BOUNDED & SERIALIZED)]',
    `- ${focusedDomainNote}`,
    ...(context.userPrompt?.trim() ? [`- Teacher Refinement Instruction: "${context.userPrompt.trim()}"`] : []),
    '',
    '[BLOCK 7: FINAL OUTPUT TRIGGER]',
    '- Emit `<aura_message_bubble>...</aura_message_bubble>` followed immediately by `<aura_action>{"intent":"confirm_generation", ...}</aura_action>` in this response.',
  ].join('\n');
}
