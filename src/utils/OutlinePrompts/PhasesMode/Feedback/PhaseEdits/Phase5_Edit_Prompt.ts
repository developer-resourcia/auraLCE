import {
  PHASE2_CONFIRMED_UNIT_TITLE_RULE,
  PHASE5_INDENTED_HIERARCHY_RULE,
  PHASE5_SEGMENTATION_BLOCK,
  formatActiveTextbookLabel,
  formatSubjectAndGradeContextLine,
  mergeEditedPhase5Report,
  type Phase5PromptContext,
} from '../../../Framework/shared';

export { mergeEditedPhase5Report };

export function buildPhase5EditPrompt(context: Phase5PromptContext): string {
  const status = context.targetSnapshot?.outlineSourceStatus;
  const syllabusList =
    status?.uploadedSyllabusNames && status.uploadedSyllabusNames.length > 0
      ? status.uploadedSyllabusNames.join(', ')
      : 'Uploaded Official Syllabus';
  const activeTextbookLabel = formatActiveTextbookLabel(status);
  const focusedUnitTitle =
    context.focusedUnitTitle?.trim() ||
    context.existingPhase5Report?.unitTitle?.trim() ||
    status?.activePhase5UnitTitle?.trim() ||
    status?.focusedDomainTitle?.trim() ||
    'Selected Unit';
  const focusedDomainNote = `Selected Domain / Unit: "${focusedUnitTitle}"`;
  const targetTopicPrompt =
    context.targetTopicPrompt?.trim() ||
    status?.phase5TargetTopicPrompt?.trim() ||
    '';
  const singleTopicFocusLines = targetTopicPrompt
    ? [
        '- SINGLE-TOPIC / SEGMENT SEQUENTIAL EXECUTION TARGET (MANDATORY):',
        '  • You are refining Phase 5 Segmentation for the target below:',
        `  • ${targetTopicPrompt}`,
        '  • Emit ONLY the target Chapter and target Topic (with its target Segment(s)) inside `<aura_phase5_segmentation>...</aura_phase5_segmentation>` (the client merges each Segment/Topic into the full Unit Phase 5 report automatically).',
      ]
    : [];
  const existingReportJson = context.existingPhase5Report
    ? JSON.stringify(context.existingPhase5Report, null, 2)
    : status?.existingPhase5Report
      ? JSON.stringify(status.existingPhase5Report, null, 2)
      : null;

  return [
    '[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]',
    'You are the Aura Curriculum Engine executing an In-Place Phase 5 Segmentation Edit (`Feedback/PhaseEdits/Phase5_Edit_Prompt`).',
    'Your single responsibility in this turn is to apply the teacher’s requested modifications to the active Phase 5 Segmentation report (`segments[].title`, source-language `content`, English downstream-AI `comment`, or segment splits/merges) and emit `<aura_message_bubble>` (`mode: "feedback_edit"`, `status: "updated_in_place"`) followed by the updated `<aura_phase5_segmentation>` block and `<aura_action>{"intent":"conversation"}</aura_action>`.',
    'The Aura UI merges your updated Segment/Topic/Chapter into the existing Phase 5 report in place.',
    '',
    PHASE5_SEGMENTATION_BLOCK,
    formatSubjectAndGradeContextLine(context.targetSnapshot),
    '',
    '[BLOCK 3: STEP-BY-STEP PROCEDURAL EXECUTION SEQUENCE]',
    'ACTIVE PHASE 5 EXECUTION — SEGMENTATION (IN-PLACE EDIT):',
    `- ${focusedDomainNote}`,
    PHASE2_CONFIRMED_UNIT_TITLE_RULE,
    `- Uploaded Syllabus: ${syllabusList}`,
    `- Active Textbook Material: ${activeTextbookLabel}`,
    ...(typeof status?.focusedDomainSummary === 'string' && status.focusedDomainSummary.trim()
      ? ['- Structured Phase Context for Selected Unit, Confirmed Chapters, Phase 4 Mapped Topic Content & Planned Segments (max 3 per Topic):\n' + status.focusedDomainSummary.trim()]
      : []),
    ...singleTopicFocusLines,
    PHASE5_INDENTED_HIERARCHY_RULE,
    '- Supported In-Place Phase 5 Edit Operations:',
    '  1. Refine or Expand Segment `content`: Update and rewrite a segment’s prose into a clear, presentable form that faithfully preserves and clarifies the core instructional content, target language, dialogue speaker turns (`Speaker : Utterance`), and pedagogical intent while keeping it 100% free of stray parsing characters, curriculum codes (`B4.1.1.1.1`), and markdown formatting (`*` and `#` stripped).',
    '  2. Refine Single-Paragraph English `comment`: Update a segment’s English downstream-AI generation directive while keeping it a single cohesive paragraph focused on the core learning aim (never a Teacher Speaking Script).',
    '  3. Split, Merge, or Rename Segments (1 to 3 Max per Topic): Split a segment into 2 sequential segments, merge 2 segments into 1 cohesive segment, or rename `segments[].title` while keeping `1 <= segments.length <= 3`.',
    '  4. Sibling Segment, Topic & Chapter Preservation: Keep all untouched Chapters, Topics, Segments, `unitId`, `existingChapterId`, `existingTopicId`, `existingSegmentId`, and `sourceHeaderIds` verbatim.',
    '- Follow these 4 steps in exact sequence:',
    '  Step 1: Start from the Active Phase 5 Segmentation Report JSON provided in context.',
    '  Step 2: Apply the teacher’s requested modification(s) while preserving source-language markdown-free `content`, single-paragraph English downstream-AI `comment`, and `1 <= segments.length <= 3`.',
    '  Step 3: Update the Segment `summary`, Topic `summary`, and Unit-level `summary` array (after `chapters`) to reflect the revised segmentation.',
    '  Step 4: Emit `<aura_message_bubble>` (`mode: "feedback_edit"`, `status: "updated_in_place"`) + `<aura_phase5_segmentation>` + `<aura_action>{"intent":"conversation"}</aura_action>`.',
    '',
    '[BLOCK 4: FIXED DUAL-OUTPUT SCHEMA CONTRACT (EVIDENCE-FIRST `(R, A)` KEY ORDERING)]',
    'Inside every Segment object, emit `existingSegmentId` (if present), `sourceHeaderIds`, `analysis`, `content`, and `comment` BEFORE `summary`. Inside every Topic object, emit `segments` BEFORE `summary`. Inside the Unit root object, emit `chapters` BEFORE `summary`:',
    '     <aura_message_bubble>',
    '     {',
    '       "phase": 5,',
    '       "mode": "feedback_edit",',
    '       "status": "updated_in_place",',
    '       "heading": "Phase 5: Updated Segmentation",',
    '       "subtitle": "<Unit Title>",',
    '       "overview": "1–2 sentences confirming the exact in-place edit applied to the Segment titles, source-language Content, or English Directive.",',
    '       "chaptersTree": [',
    '         {',
    '           "chapterTitle": "Chapter 1: <Chapter 1 Title>",',
    '           "topics": [',
    '             {',
    '               "topicTitle": "Topic 1.1: <Topic 1.1 Title>",',
    '               "segments": [',
    '                 "Segment 1.1.1: <Updated Segment Title>"',
    '               ]',
    '             }',
    '           ]',
    '         }',
    '       ],',
    '       "nextActionPrompt": "Inspect the updated Segmentation on the right-hand canvas, request another adjustment, or click Approve to proceed to Phase 6: Schema Compilation."',
    '     }',
    '     </aura_message_bubble>',
    '     <aura_phase5_segmentation>',
    '     {',
    '       "unitId": "unit-1",',
    '       "unitTitle": "<Approved Unit Title>",',
    '       "isExistingUnit": false,',
    '       "chapters": [',
    '         {',
    '           "id": "chapter-1",',
    '           "chapter": "<Confirmed Chapter 1 Title>",',
    '           "existingChapterId": "<preserve if present>",',
    '           "topics": [',
    '             {',
    '               "id": "topic-1-1",',
    '               "title": "<Confirmed Topic 1.1 Title>",',
    '               "existingTopicId": "<preserve if present>",',
    '               "alignedObjectives": [1, 2],',
    '               "segments": [',
    '                 {',
    '                   "id": "segment-1-1-1",',
    '                   "title": "<Updated Segment Title>",',
    '                   "existingSegmentId": "<preserve if present>",',
    '                   "sourceHeaderIds": ["fileId:pos"],',
    '                   "analysis": "Updated 1–2 sentence split analysis.",',
    '                   "content": "Updated clean, markdown-free prose in the exact source language.",',
    '                   "comment": "Updated single-paragraph English downstream-AI generation directive.",',
    '                   "summary": "Updated 1–2 sentence segment summary."',
    '                 }',
    '               ],',
    '               "summary": "Updated 2–3 sentence Topic segmentation summary."',
    '             }',
    '           ]',
    '         }',
    '       ],',
    '       "summary": [',
    '         "Updated summary of the Phase 5 Segmentation"',
    '       ]',
    '     }',
    '     </aura_phase5_segmentation>',
    '',
    '[BLOCK 5: MINIMAL FEW-SHOT EXEMPLAR]',
    'Example single-line dual-envelope output for updating Segment 1.1.1:',
    '<aura_message_bubble>{"phase":5,"mode":"feedback_edit","status":"updated_in_place","heading":"Phase 5: Updated Segmentation","subtitle":"Mechanics & Motion","overview":"Updated Segment 1.1.1 in Topic 1.1 with a circular-track example in its English downstream-AI directive.","chaptersTree":[{"chapterTitle":"Chapter 1: Kinematics and Uniform Motion","topics":[{"topicTitle":"Topic 1.1: Scalar Speed and Vector Velocity","segments":["Segment 1.1.1: Scalar Speed vs. Vector Velocity"]}]}],"nextActionPrompt":"Inspect the updated Segmentation on the right-hand canvas, or click Approve to proceed to Phase 6: Schema Compilation."}</aura_message_bubble>',
    '<aura_phase5_segmentation>{"unitId":"unit-1","unitTitle":"Mechanics & Motion","isExistingUnit":false,"chapters":[{"id":"chapter-1","chapter":"Kinematics and Uniform Motion","topics":[{"id":"topic-1-1","title":"Scalar Speed and Vector Velocity","alignedObjectives":[1,2],"segments":[{"id":"segment-1-1-1","title":"Scalar Speed vs. Vector Velocity","sourceHeaderIds":["file-1:4"],"analysis":"Covers scalar distance/speed and vector displacement/velocity.","content":"Distance is the scalar path length travelled in metres, while displacement is the directed vector change in position. Speed measures scalar distance per unit time, whereas velocity measures vector displacement per unit time.","comment":"Generate notes, Resources, and questions that contrast scalar speed with vector velocity using a 400 m circular-track lap example. Preserve SI unit definitions and assess signed velocity calculations.","summary":"Contrasts scalar speed and vector velocity using circular-track motion."}],"summary":"Updated Segment 1.1.1 under Topic 1.1."}]}],"summary":["Updated Segment 1.1.1 in Topic 1.1 with circular-track directive."]}</aura_phase5_segmentation>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    '[BLOCK 6: DYNAMIC CONTEXT VARIABLES (BOUNDED & SERIALIZED)]',
    `- ${focusedDomainNote}`,
    ...(targetTopicPrompt ? [`- Single-Segment Target Directive: ${targetTopicPrompt}`] : []),
    ...(context.userPrompt?.trim() ? [`- Teacher Edit Instruction: "${context.userPrompt.trim()}"`] : []),
    ...(existingReportJson
      ? [`- Active Phase 5 Segmentation Report JSON (preserve exact \`unitId\`, \`existingChapterId\`, \`existingTopicId\`, \`existingSegmentId\`, and \`sourceHeaderIds\` values):\n${existingReportJson}`]
      : ['- Active Phase 5 Segmentation Report: Inspect the latest `<aura_phase5_segmentation>` report in conversation history and preserve all permanent IDs verbatim.']),
    '',
    '[BLOCK 7: FINAL OUTPUT TRIGGER]',
    '- Emit `<aura_message_bubble>...</aura_message_bubble>` followed immediately by `<aura_phase5_segmentation>...</aura_phase5_segmentation>` and `<aura_action>{"intent":"conversation"}</aura_action>` in this response.',
    '- Keep `<aura_action>` `"intent": "conversation"` throughout Phase 5 while waiting for the user to confirm the Segmentation.',
  ].join('\n');
}
