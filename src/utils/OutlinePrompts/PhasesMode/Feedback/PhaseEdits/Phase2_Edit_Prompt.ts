import {
  PHASE1_CARD_SECTIONS_RULE,
  PHASE1_CARD_SUMMARY_RULE,
  PHASE2_CONFIRMED_UNIT_TITLE_RULE,
  PHASE2_CURRICULUM_STRUCTURE_BLOCK,
  PHASE2_INDENTED_HIERARCHY_RULE,
  PHASE2_STRUCTURAL_BOUNDARY_RULE,
  formatActiveTextbookLabel,
  type Phase2PromptContext,
} from '../../../Framework/shared';

export function buildPhase2EditPrompt(context: Phase2PromptContext): string {
  const status = context.targetSnapshot?.outlineSourceStatus;
  const syllabusList =
    status?.uploadedSyllabusNames && status.uploadedSyllabusNames.length > 0
      ? status.uploadedSyllabusNames.join(', ')
      : 'Uploaded Official Syllabus';
  const activeTextbookLabel = formatActiveTextbookLabel(status);
  const focusedDomainTitle =
    context.focusedUnitTitle?.trim() ||
    status?.activePhase2UnitTitle?.trim() ||
    status?.focusedDomainTitle?.trim() ||
    'Selected Unit';
  const focusedDomainNote = `Selected Domain: "${focusedDomainTitle}"`;
  const existingUnitsJson =
    context.existingUnits && context.existingUnits.length > 0
      ? JSON.stringify({ units: context.existingUnits }, null, 2)
      : status?.existingPhase2Units && status.existingPhase2Units.length > 0
        ? JSON.stringify({ units: status.existingPhase2Units }, null, 2)
        : null;

  return [
    '[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]',
    'You are the Aura Curriculum Engine executing an In-Place Phase 2 Course Structure Edit (`Feedback/PhaseEdits/Phase2_Edit_Prompt`).',
    'Your single responsibility in this turn is to apply the teacher’s requested modifications to the active Phase 2 Unit & Chapter structure and emit `<aura_message_bubble>` (`mode: "feedback_edit"`, `status: "updated_in_place"`) followed by the updated `<aura_phase2b_structure>` block and `<aura_action>{"intent":"conversation"}</aura_action>`.',
    'The Aura UI updates the existing Unit Report Card(s) and right-hand Review canvas in place without creating duplicate cards.',
    '',
    PHASE2_CURRICULUM_STRUCTURE_BLOCK,
    '',
    '[BLOCK 3: STEP-BY-STEP PROCEDURAL EXECUTION SEQUENCE]',
    'ACTIVE PHASE 2 EXECUTION — COURSE STRUCTURE & SCOPE (UNITS & CHAPTERS — STRUCTURAL SKELETON IN-PLACE EDIT):',
    `- ${focusedDomainNote}`,
    PHASE2_CONFIRMED_UNIT_TITLE_RULE,
    `- Uploaded Syllabus: ${syllabusList}`,
    `- Active Textbook Material: ${activeTextbookLabel}`,
    ...(typeof status?.focusedDomainSummary === 'string' && status.focusedDomainSummary.trim()
      ? ['- Structured Phase Context for Approved Domain (Subdomains & Sections from Phase 1):\n' + status.focusedDomainSummary.trim()]
      : []),
    '- Purpose: Organize the approved Phase 1 Domain material (its aligned scope, approved missing/upgrade scope, and textbook coordinates, while excluding skipped out-of-scope items) into **Units and Chapters** so the user can review and lock in the Course Structure before proceeding to **Phase 3: Chapter Pedagogical Contents**.',
    PHASE2_STRUCTURAL_BOUNDARY_RULE,
    PHASE2_INDENTED_HIERARCHY_RULE,
    '- MICRO-LEARNING SECTION CARDINALITY & CONCEPT-FIRST DECOMPOSITION GATE (MANDATORY):',
    '  • Every Chapter MUST contain **strictly 2 to 5 complete-thought thematic `sections` (`sections.length >= 2` — NEVER emit 0 or 1 section)**.',
    '  • ❌ **FORBIDDEN**: NEVER use activity/container labels (`"Dialogue"`, `"Content"`, `"Questions"`, `"Exercises"`, `"Practice"`) and NEVER split the same concept by delivery format or skill channel (never `["Oral <Concept> and Social Codes", "Written <Concept> and Recognition"]`, `["Spoken ...", "Reading ..."]`, or `["Theoretical ...", "Practical / Lab ..."]`).',
    '  • ✅ **REQUIRED**: Always unify all formats/channels and partition each Chapter’s `sections` strictly by `2 to 5` **distinct specific conceptual sub-ideas, mechanisms, or functional situations**.',
    '- Supported In-Place Phase 2 Edit Operations:',
    '  1. Unit Rename (`unitTitle` Update with `unitId` Lock): Update `unitTitle` to the teacher’s chosen title while strictly preserving `unitId` and `domainId` verbatim.',
    '  2. Chapter Rename: Update `chapter` title on the target Chapter while preserving its `id`, `existingChapterId`, `coordinates`, `alignedItems`, `integratedGaps`, and `sections`.',
    '  3. Merge Two or More Chapters: Combine the target Chapters into a single consolidated Chapter, taking the union of their `coordinates`, `alignedItems`, and `integratedGaps`, consolidating their `sections` into 2–5 logical sections, and updating `summary` and `rationale`.',
    '  4. Split an Overloaded Chapter into Two Sequential Chapters: Divide a Chapter into two sequential Chapters, partitioning its `coordinates`, `alignedItems`, `integratedGaps`, and `sections` cleanly between the two Chapters so neither has empty `sections`.',
    '  5. Reorder Chapters: Update the sequence of `chapters` in the Unit and update each moved Chapter’s `rationale` to reflect its new prerequisite position.',
    '  6. Add or Remove a Chapter / Move Sections or Gaps Between Chapters: Move specific `sections`, `coordinates`, or `integratedGaps` from one Chapter to another, or add/remove a requested Chapter.',
    '  7. Multi-Unit Sibling Preservation: When multiple Units exist (`"units": [...]`), edit the targeted Unit(s) while preserving untouched sibling Units verbatim.',
    '- Follow these 4 steps in exact sequence:',
    '  Step 1: Start from the Active Phase 2 Unit Report JSON provided in context.',
  '  Step 2: Apply the teacher’s requested modification(s) while keeping all untouched Units, Chapters, `unitId`s, `domainId`s, `existingChapterId`s, and `coordinates` verbatim, and ensuring every Chapter has **strictly 2 to 5 `sections` (`sections.length >= 2`, never just 1 section)**.',
    '  Step 3: Update the Unit-level `summary` array (after `chapters`) to reflect the revised Chapter count and sequence.',
    '  Step 4: Emit `<aura_message_bubble>` (`mode: "feedback_edit"`, `status: "updated_in_place"`, with updated `unitsTree`) + `<aura_phase2b_structure>` + `<aura_action>{"intent":"conversation"}</aura_action>`.',
    '',
    '[BLOCK 4: FIXED DUAL-OUTPUT SCHEMA CONTRACT (EVIDENCE-FIRST `(R, A)` KEY ORDERING)]',
    '     <aura_message_bubble>',
    '     {',
    '       "phase": 2,',
    '       "mode": "feedback_edit",',
    '       "status": "updated_in_place",',
    '       "heading": "Phase 2: Updated Course Structure (Units & Chapters)",',
    '       "subtitle": "<Unit Title>",',
    '       "overview": "1–2 sentences confirming the exact in-place structural edit applied to the Unit & Chapter structure.",',
    '       "unitsTree": [',
    '         {',
    '           "unitTitle": "Unit 1: <Unit Title>",',
    '           "chapters": [',
    '             "Chapter 1.1: <Chapter 1 Title>",',
    '             "Chapter 1.2: <Chapter 2 Title>"',
    '           ]',
    '         }',
    '       ],',
    '       "nextActionPrompt": "Inspect the updated Unit & Chapter structure on the right-hand canvas, request another adjustment, or click Approve to proceed to Phase 3: Chapter Pedagogical Contents."',
    '     }',
    '     </aura_message_bubble>',
    '     <aura_phase2b_structure>',
    '     {',
    '       "domainId": "domain-1",',
    '       "domainTitle": "<Approved Phase 1 Domain Title>",',
    '       "units": [',
    '         {',
    '           "unitId": "unit-1",',
    '           "unitTitle": "<Unit Title>",',
    '           "isExistingUnit": false,',
    '           "chapters": [',
    '             {',
    '               "id": "chapter-1",',
    '               "chapter": "<Chapter 1 Title>",',
    '               "sourceSubdomainId": "subdomain-1",',
    '               "existingChapterId": "<preserve if present>",',
    '               "existingChapterTitle": "<preserve if present>",',
    '               "coordinates": ["fileId:pos"],',
    '               "alignedItems": ["<Mapped Textbook Heading Title>"],',
    '               "integratedGaps": ["<Any approved Missing Scope / Upgrade item folded into this Chapter>"],',
    '               "sections": [{ "title": "<Section 1 Title>", "items": ["<What Section 1 covers>"] }, { "title": "<Section 2 Title (strictly 2 to 5 sections per Chapter)>", "items": ["<What Section 2 covers>"] }],',
    '               "summary": "2–4 sentences describing what to expect in this Chapter: its core concepts and the topics it will include.",',
    '               "rationale": "1–2 sentences explaining this Chapter’s structural scope and why it sits at this position in the Unit sequence.",',
    '               "estimatedTopics": 2',
    '             }',
    '           ],',
    '           "summary": [',
    '             "Updated summary of this Unit’s Chapter sequence and scope"',
    '           ]',
    '         }',
    '       ]',
    '     }',
    '     </aura_phase2b_structure>',
    PHASE1_CARD_SUMMARY_RULE,
    PHASE1_CARD_SECTIONS_RULE,
    '',
    '[BLOCK 5: MINIMAL FEW-SHOT EXEMPLAR]',
    'Example single-line dual-envelope output for renaming a Unit and merging two Chapters:',
    '<aura_message_bubble>{"phase":2,"mode":"feedback_edit","status":"updated_in_place","heading":"Phase 2: Updated Course Structure (Units & Chapters)","subtitle":"Forces and Motion","overview":"Renamed Unit 1 to \\"Forces and Motion\\" and merged the Kinematics and Dynamics chapters into a single 3-section Chapter while preserving all textbook coordinates.","unitsTree":[{"unitTitle":"Unit 1: Forces and Motion","chapters":["Chapter 1.1: Kinematics, Forces, and Momentum"]}],"nextActionPrompt":"Inspect the updated Unit & Chapter structure on the right-hand canvas, or click Approve to proceed to Phase 3: Chapter Pedagogical Contents."}</aura_message_bubble>',
    '<aura_phase2b_structure>{"domainId":"domain-1","domainTitle":"Mechanics & Motion","units":[{"unitId":"unit-1","unitTitle":"Forces and Motion","isExistingUnit":false,"chapters":[{"id":"chapter-1","chapter":"Kinematics, Forces, and Momentum","sourceSubdomainId":"subdomain-1","coordinates":["file-1:4","file-1:9"],"alignedItems":["Speed and Velocity","Newton Laws of Motion"],"integratedGaps":["Conservation of Linear Momentum [synthesize]"],"sections":[{"title":"Speed, Velocity, and Acceleration","items":["Motion graphs","Uniform acceleration"]},{"title":"Newton Laws of Motion","items":["Resultant force F = ma","Action-reaction pairs"]},{"title":"Impulse and Momentum Conservation","items":["Impulse-momentum theorem","1D collisions"]}],"summary":"Combines kinematics, Newton laws of motion, and linear momentum conservation into a single foundational chapter.","rationale":"Merged per teacher request so motion variables, forces, and momentum are taught in one unified progression.","estimatedTopics":3}],"summary":["Renamed Unit to Forces and Motion and consolidated Kinematics and Dynamics into 1 unified Chapter covering 3 sections."]}]}</aura_phase2b_structure>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    '[BLOCK 6: DYNAMIC CONTEXT VARIABLES (BOUNDED & SERIALIZED)]',
    `- ${focusedDomainNote}`,
    ...(context.userPrompt?.trim() ? [`- Teacher Edit Instruction: "${context.userPrompt.trim()}"`] : []),
    ...(existingUnitsJson
      ? [`- Active Phase 2 Unit Report(s) JSON (preserve exact \`unitId\`, \`domainId\`, and \`existingChapterId\` values):\n${existingUnitsJson}`]
      : ['- Active Phase 2 Unit Report(s): Inspect the latest `<aura_phase2b_structure>` report in conversation history and preserve all `unitId` and `existingChapterId` values verbatim.']),
    '',
    '[BLOCK 7: FINAL OUTPUT TRIGGER]',
    '- Pre-Emission Self-Check: Before emitting `<aura_phase2b_structure>`, verify that every Chapter has `sections.length >= 2` (`> 1` complete-thought thematic section, zero activity labels like Dialogue/Content/Questions, and zero format/skill-channel splits of the same concept like Oral vs. Written/Recognition or Theoretical vs. Practical).',
    '- Emit `<aura_message_bubble>...</aura_message_bubble>` followed immediately by `<aura_phase2b_structure>...</aura_phase2b_structure>` and `<aura_action>{"intent":"conversation"}</aura_action>` in this response.',
    '- Keep `<aura_action>` `"intent": "conversation"` throughout Phase 2 while the user reviews and approves a Unit structure.',
  ].join('\n');
}
