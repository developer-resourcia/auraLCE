import {
  PHASE1_CARD_SECTIONS_RULE,
  PHASE1_CARD_SUMMARY_RULE,
  PHASE2_CONFIRMED_UNIT_TITLE_RULE,
  PHASE3_INDENTED_HIERARCHY_RULE,
  PHASE3_PEDAGOGICAL_CONTENTS_BLOCK,
  formatActiveTextbookLabel,
  mergeEditedPhase3Report,
  type Phase3PromptContext,
} from '../../../Framework/shared';

export { mergeEditedPhase3Report };

export function buildPhase3EditPrompt(context: Phase3PromptContext): string {
  const status = context.targetSnapshot?.outlineSourceStatus;
  const syllabusList =
    status?.uploadedSyllabusNames && status.uploadedSyllabusNames.length > 0
      ? status.uploadedSyllabusNames.join(', ')
      : 'Uploaded Official Syllabus';
  const activeTextbookLabel = formatActiveTextbookLabel(status);
  const focusedUnitTitle =
    context.focusedUnitTitle?.trim() ||
    context.existingPhase3Report?.unitTitle?.trim() ||
    status?.activePhase3UnitTitle?.trim() ||
    status?.focusedDomainTitle?.trim() ||
    'Selected Unit';
  const focusedDomainNote = `Selected Unit: "${focusedUnitTitle}"`;
  const existingReportJson = context.existingPhase3Report
    ? JSON.stringify(context.existingPhase3Report, null, 2)
    : status?.existingPhase3Report
      ? JSON.stringify(status.existingPhase3Report, null, 2)
      : null;

  return [
    '[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]',
    'You are the Aura Curriculum Engine executing an In-Place Phase 3 Chapter Pedagogical Contents Edit (`Feedback/PhaseEdits/Phase3_Edit_Prompt`).',
    'Your single responsibility in this turn is to apply the teacher’s requested modifications to the active Phase 3 Chapter Pedagogical Contents report (`topics`, 4 progressive Bloom `objectives`, `"I know..."` `prerequisites`, `sections`, `description`, or `summary`) and emit `<aura_message_bubble>` (`mode: "feedback_edit"`, `status: "updated_in_place"`) followed by the updated `<aura_phase3_chapter_contents>` block and `<aura_action>{"intent":"conversation"}</aura_action>`.',
    'The Aura UI updates the existing Chapter Contents Report Card and right-hand Review canvas in place.',
    '',
    PHASE3_PEDAGOGICAL_CONTENTS_BLOCK,
    '',
    '[BLOCK 3: STEP-BY-STEP PROCEDURAL EXECUTION SEQUENCE]',
    'ACTIVE PHASE 3 EXECUTION — CHAPTER PEDAGOGICAL CONTENTS (IN-PLACE EDIT):',
    `- ${focusedDomainNote}`,
    PHASE2_CONFIRMED_UNIT_TITLE_RULE,
    `- Uploaded Syllabus: ${syllabusList}`,
    `- Active Textbook Material: ${activeTextbookLabel}`,
    ...(typeof status?.focusedDomainSummary === 'string' && status.focusedDomainSummary.trim()
      ? ['- Structured Phase Context for Selected Unit & Confirmed Phase 2 Chapters:\n' + status.focusedDomainSummary.trim()]
      : []),
    PHASE3_INDENTED_HIERARCHY_RULE,
    '- Supported In-Place Phase 3 Edit Operations:',
    '  1. Topic Rename / Merge / Split / Add / Remove / Reorder (Strict 2–5 Topics Rule): Modify `topics` in the targeted Chapter(s) while strictly keeping `2 <= topics.length <= 5`, preserving `existingTopicId` and textbook `coordinates`, and updating `sections` and `alignedObjectives` (`1..4`) so all 4 objectives remain covered.',
    '  2. Adopt Chapter Sections or Custom Topic Titles: If the teacher asks to use the Chapter Sections as Topic titles or supplies custom Topic titles, replace the Chapter’s `topics` with those exact titles (`2..5` per Chapter) and map `coordinates`, `scopeNote`, and `alignedObjectives` (`1..4`).',
    '  3. Objective Rewrite / Re-Alignment (`"You will be able to ..."`): Update any of the 4 progressive Bloom `objectives` while keeping `"You will be able to "` phrasing (zero Bloom tier prefixes/suffixes) and verifying that `topics[].alignedObjectives` covers all 4 objectives (`1, 2, 3, 4`).',
    '  4. Prerequisite / Description / Summary Edit (`"I know..."`): Add, remove, or reword `"I know ..."` `prerequisites` (keeping 3–5 per Chapter), conceptual `description`, or reviewer `summary`.',
    '  5. Sibling Chapter Preservation: Keep all untouched Chapters, `unitId`, `existingChapterId`, `existingTopicId`, and `coordinates` verbatim.',
    '- Follow these 4 steps in exact sequence:',
    '  Step 1: Start from the Active Phase 3 Chapter Contents Report JSON provided in context.',
  '  Step 2: Apply the teacher’s requested modification(s) while keeping **strictly `2 <= topics.length <= 5` (at least 2 Topics per Chapter, never 1 Topic)**, specific concept-driven Topic titles, at least 2 `sections` per Chapter, 4/4 `alignedObjectives` coverage, `"You will be able to "` objective phrasing, and `"I know ..."` prerequisite phrasing.',
    '    • ❌ **FORBIDDEN**: NEVER use activity container titles (`"Dialogue"`, `"Content"`, `"Questions"`) and NEVER split the same concept by delivery format or skill channel (`"Oral <Concept>"` vs. `"Written <Concept> and Recognition"`, `"Theoretical ..."` vs. `"Practical ..."`).',
    '  Step 3: Update the Chapter `sections`, `summary`, and Unit-level `summary` array (after `chapters`) to reflect the revised contents.',
    '  Step 4: Emit `<aura_message_bubble>` (`mode: "feedback_edit"`, `status: "updated_in_place"`, with updated `chaptersTree`) + `<aura_phase3_chapter_contents>` + `<aura_action>{"intent":"conversation"}</aura_action>`.',
    '',
    '[BLOCK 4: FIXED DUAL-OUTPUT SCHEMA CONTRACT (EVIDENCE-FIRST `(R, A)` KEY ORDERING)]',
    'Inside every Chapter object, emit `existingChapterId` (if present), `topics`, `objectives`, `prerequisites`, and `sections` BEFORE `description` and `summary`. Inside the Unit root object, emit `chapters` BEFORE `summary`:',
    '     <aura_message_bubble>',
    '     {',
    '       "phase": 3,',
    '       "mode": "feedback_edit",',
    '       "status": "updated_in_place",',
    '       "heading": "Phase 3: Updated Chapter Pedagogical Contents",',
    '       "subtitle": "<Unit Title>",',
    '       "overview": "1–2 sentences confirming the exact in-place edit applied to the Chapter Topics, Objectives, Prerequisites, or Description.",',
    '       "chaptersTree": [',
    '         {',
    '           "chapterTitle": "Chapter 1: <Chapter 1 Title>",',
    '           "topics": [',
    '             "Topic 1.1: <Topic 1.1 Title>",',
    '             "Topic 1.2: <Topic 1.2 Title>"',
    '           ]',
    '         }',
    '       ],',
    '       "nextActionPrompt": "Inspect the updated Chapter Pedagogical Contents on the right-hand canvas, request another adjustment, or click Approve to proceed to Phase 4: Mapping Contents."',
    '     }',
    '     </aura_message_bubble>',
    '     <aura_phase3_chapter_contents>',
    '     {',
    '       "unitId": "unit-1",',
    '       "unitTitle": "<Approved Unit Title>",',
    '       "isExistingUnit": false,',
    '       "chapters": [',
    '         {',
    '           "id": "chapter-1",',
    '           "chapter": "<Chapter 1 Title>",',
    '           "existingChapterId": "<preserve if present>",',
    '           "topics": [',
    '             {',
    '               "id": "topic-1-1",',
    '               "title": "<Updated Topic 1.1 Title (2 to 5 topics per Chapter)>",',
    '               "existingTopicId": "<preserve if present>",',
    '               "sourceType": "textbook | synthesized | upgrade",',
    '               "coordinates": ["fileId:pos"],',
    '               "alignedObjectives": [1, 2],',
    '               "scopeNote": "Updated Topic 1.1 scope note."',
    '             },',
    '             {',
    '               "id": "topic-1-2",',
    '               "title": "<Updated Topic 1.2 Title (2 to 5 topics per Chapter)>",',
    '               "existingTopicId": "<preserve if present>",',
    '               "sourceType": "textbook | synthesized | upgrade",',
    '               "coordinates": ["fileId:pos"],',
    '               "alignedObjectives": [3, 4],',
    '               "scopeNote": "Updated Topic 1.2 scope note."',
    '             }',
    '           ],',
    '           "objectives": [',
    '             "You will be able to identify and define <foundational concept>.",',
    '             "You will be able to explain and classify <conceptual mechanism>.",',
    '             "You will be able to compare and analyze <relationships/applications>.",',
    '             "You will be able to evaluate and predict <higher-order reasoning>."',
    '           ],',
    '           "prerequisites": [',
    '             "I know <foundational concept 1>.",',
    '             "I know <foundational concept 2>.",',
    '             "I know <foundational concept 3>."',
    '           ],',
          '           "sections": [{ "title": "<Section 1 grouping consecutive topics>", "items": ["<Topic 1.1 Title>"] }, { "title": "<Section 2 (strictly >= 2 sections per Chapter — never just 1)>", "items": ["<Topic 1.2 Title>"] }],',
    '           "description": "2–3 conceptual sentences introducing the chapter scope.",',
    '           "summary": "2–4 reviewer sentences describing what to expect in this Chapter and the topics it includes."',
    '         }',
    '       ],',
    '       "summary": [',
    '         "Updated summary of the Chapter descriptions, 4 progressive Bloom objectives, prerequisites, and 2–5 Topics"',
    '       ]',
    '     }',
    '     </aura_phase3_chapter_contents>',
    PHASE1_CARD_SUMMARY_RULE,
    PHASE1_CARD_SECTIONS_RULE,
    '',
    '[BLOCK 5: MINIMAL FEW-SHOT EXEMPLAR]',
    'Example single-line dual-envelope output for renaming a Topic and updating Objective 4:',
    '<aura_message_bubble>{"phase":3,"mode":"feedback_edit","status":"updated_in_place","heading":"Phase 3: Updated Chapter Pedagogical Contents","subtitle":"Mechanics & Motion","overview":"Renamed Topic 1.2 to \\"Uniform Acceleration, Free Fall, and Motion Graphs\\" and updated Objective 4 in Chapter 1 while preserving all coordinates and 4/4 objective alignment.","chaptersTree":[{"chapterTitle":"Chapter 1: Kinematics and Uniform Motion","topics":["Topic 1.1: Scalar Speed and Vector Velocity","Topic 1.2: Uniform Acceleration, Free Fall, and Motion Graphs"]}],"nextActionPrompt":"Inspect the updated Chapter Pedagogical Contents on the right-hand canvas, or click Approve to proceed to Phase 4: Mapping Contents."}</aura_message_bubble>',
    '<aura_phase3_chapter_contents>{"unitId":"unit-1","unitTitle":"Mechanics & Motion","isExistingUnit":false,"chapters":[{"id":"chapter-1","chapter":"Kinematics and Uniform Motion","topics":[{"id":"topic-1-1","title":"Scalar Speed and Vector Velocity","sourceType":"textbook","coordinates":["file-1:4"],"alignedObjectives":[1,2],"scopeNote":"Distinguishes distance vs. displacement and speed vs. velocity."},{"id":"topic-1-2","title":"Uniform Acceleration, Free Fall, and Motion Graphs","sourceType":"textbook","coordinates":["file-1:4"],"alignedObjectives":[3,4],"scopeNote":"Covers uniform acceleration, free-fall motion, and velocity-time graph analysis."}],"objectives":["You will be able to define distance, displacement, speed, and velocity using SI units.","You will be able to explain the difference between scalar speed and vector velocity in 1D motion.","You will be able to calculate acceleration and displacement from velocity-time graphs.","You will be able to evaluate free-fall and multi-stage 1D motion scenarios using kinematic equations."],"prerequisites":["I know how to measure length in metres and time in seconds.","I know how to plot and read linear graphs on Cartesian axes.","I know the meaning of rate of change in everyday contexts."],"sections":[{"title":"Speed & Velocity Foundations","items":["Scalar Speed and Vector Velocity"]},{"title":"Acceleration, Free Fall & Graphs","items":["Uniform Acceleration, Free Fall, and Motion Graphs"]}],"description":"Introduces the mathematical and graphical foundations of one-dimensional kinematics, including uniform acceleration and free fall.","summary":"Covers scalar speed and vector velocity in Topic 1.1 followed by uniform acceleration, free fall, and motion graphs in Topic 1.2."}],"summary":["Updated Topic 1.2 and Objective 4 in Chapter 1 to include free-fall motion while maintaining 4/4 Constructive Alignment."]}</aura_phase3_chapter_contents>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    '[BLOCK 6: DYNAMIC CONTEXT VARIABLES (BOUNDED & SERIALIZED)]',
    `- ${focusedDomainNote}`,
    ...(context.userPrompt?.trim() ? [`- Teacher Edit Instruction: "${context.userPrompt.trim()}"`] : []),
    ...(existingReportJson
      ? [`- Active Phase 3 Chapter Contents Report JSON (preserve exact \`unitId\`, \`existingChapterId\`, and \`existingTopicId\` values):\n${existingReportJson}`]
      : ['- Active Phase 3 Chapter Contents Report: Inspect the latest `<aura_phase3_chapter_contents>` report in conversation history and preserve all `unitId`, `existingChapterId`, and `existingTopicId` values verbatim.']),
    '',
    '[BLOCK 7: FINAL OUTPUT TRIGGER]',
    '- Pre-Emission Self-Check: Before emitting `<aura_phase3_chapter_contents>`, verify that every Chapter has `2 <= topics.length <= 5` (`> 1` Topic) AND `sections.length >= 2` (`> 1` Section), with zero activity labels and zero format/skill-channel splits (like Oral vs. Written/Recognition or Theoretical vs. Practical).',
    '- Emit `<aura_message_bubble>...</aura_message_bubble>` followed immediately by `<aura_phase3_chapter_contents>...</aura_phase3_chapter_contents>` and `<aura_action>{"intent":"conversation"}</aura_action>` in this response.',
    '- Keep `<aura_action>` `"intent": "conversation"` throughout Phase 3 while the user reviews and approves the Chapter Pedagogical Contents.',
  ].join('\n');
}
