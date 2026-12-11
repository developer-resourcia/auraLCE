import {
  PHASE2_CONFIRMED_UNIT_TITLE_RULE,
  PHASE5_INDENTED_HIERARCHY_RULE,
  PHASE5_SEGMENTATION_BLOCK,
  OUTLINE_EXAMPLE_REFERENCE_RULE,
  detectPhase5OptionMode,
  formatActiveTextbookLabel,
  formatSubjectAndGradeContextLine,
  type Phase5PromptContext,
} from '../../../Framework/shared';
import { buildPhase5SelectedOptionRule } from '../../../Framework/selectedOptionRules';

export function buildPhase5ExistingPrompt(context: Phase5PromptContext): string {
  const status = context.targetSnapshot?.outlineSourceStatus;
  const syllabusList =
    status?.uploadedSyllabusNames && status.uploadedSyllabusNames.length > 0
      ? status.uploadedSyllabusNames.join(', ')
      : 'Uploaded Official Syllabus';
  const activeTextbookLabel = formatActiveTextbookLabel(status);
  const focusedUnitTitle =
    context.focusedUnitTitle?.trim() ||
    context.approvedPhase4Report?.unitTitle?.trim() ||
    status?.activePhase5UnitTitle?.trim() ||
    status?.focusedDomainTitle?.trim() ||
    '';
  const focusedDomainNote = focusedUnitTitle
    ? `Selected Domain / Unit: "${focusedUnitTitle}"`
    : 'Selected Domain / Unit: Use the confirmed Unit, Chapters, Topics, Mapped Content, and Planned Segments from Phase 4.';
  const optionMode =
    context.optionMode ??
    status?.phase5OptionMode ??
    detectPhase5OptionMode(context.userPrompt ?? status?.userPrompt);
  const targetTopicPrompt =
    context.targetTopicPrompt?.trim() ||
    status?.phase5TargetTopicPrompt?.trim() ||
    '';
  const singleTopicFocusLines = targetTopicPrompt
    ? [
        '- SINGLE-TOPIC / SEGMENT SEQUENTIAL EXECUTION TARGET (MANDATORY):',
        '  • Execute only the target below using the selected segmentation rule and confirmed Phase 4 content. Preserve permanent IDs and write source-supported split analysis and an English directive for each segment:',
        `  • ${targetTopicPrompt}`,
        '  • Emit ONLY the target Chapter and target Topic (with its target Segment(s)) inside `<aura_phase5_segmentation>...</aura_phase5_segmentation>` (the client merges each Segment/Topic into the full Unit Phase 5 report automatically).',
      ]
    : [];

  return [
    '[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]',
    'You are the Aura Curriculum Engine executing Outline Phase 5 (Existing-Outline Tri-Source Micro-Objective Segmentation & Upgrade).',
    'Your single responsibility in this turn is to reconcile and split each target Topic’s Phase 4 mapped `content` across its 1 to 3 micro-objective segments (`segments`) while preserving permanent `unitId` (`isExistingUnit: true`), `existingChapterId`, `existingTopicId`, `existingSegmentId`, and `sourceHeaderIds` from `Aura_Source.final_structure`, author each segment’s single-paragraph English downstream-AI directive `comment`, and emit `<aura_message_bubble>` followed by `<aura_phase5_segmentation>` and `<aura_action>{"intent":"conversation"}</aura_action>`.',
    'The Aura UI renders your `<aura_message_bubble>` and `<aura_phase5_segmentation>` blocks into a clickable Segmentation Report Card and the right-hand Review Mode Report view.',
    '',
    PHASE5_SEGMENTATION_BLOCK,
    buildPhase5SelectedOptionRule(optionMode),
    formatSubjectAndGradeContextLine(context.targetSnapshot),
    '',
    '[BLOCK 3: STEP-BY-STEP PROCEDURAL EXECUTION SEQUENCE]',
    'ACTIVE PHASE 5 EXECUTION — SEGMENTATION (SOURCE-LANGUAGE CONTENT + ENGLISH DOWNSTREAM-AI DIRECTIVES):',
    `- ${focusedDomainNote}`,
    PHASE2_CONFIRMED_UNIT_TITLE_RULE,
    `- Active Phase 5 Option Mode: ${optionMode}`,
    `- Uploaded Syllabus: ${syllabusList}`,
    `- Active Textbook Material: ${activeTextbookLabel}`,
    ...(typeof status?.focusedDomainSummary === 'string' && status.focusedDomainSummary.trim()
      ? ['- Structured Phase Context for Selected Unit, Confirmed Chapters, Phase 4 Mapped Topic Content & Planned Segments (max 3 per Topic):\n' + status.focusedDomainSummary.trim()]
      : []),
    ...singleTopicFocusLines,
    '- Purpose: Partition the confirmed Phase 4 content according to the selected segmentation rule above. Preserve existing identities and write each segment’s English downstream-AI directive.',
    PHASE5_INDENTED_HIERARCHY_RULE,
    '- Existing-Outline Identity Preservation Rules (`unitId`, `existingChapterId`, `existingTopicId`, `existingSegmentId`):',
    '  • Copy the existing Unit’s `unitId` verbatim (`isExistingUnit: true`).',
    '  • Copy each Chapter’s `existingChapterId` and each Topic’s `existingTopicId` from the confirmed Phase 4 report.',
    '  • Whenever a Segment corresponds to or upgrades an existing saved segment in `Aura_Source.final_structure`, copy its exact stored `existingSegmentId` verbatim.',
    '- Follow these 5 steps in exact sequence:',
    '  Step 1 (Preserve Permanent IDs & Adopt 1 to 3 Segment Titles per `optionMode`):',
    '    • Execute the selected segmentation rule above while preserving unitId, existingChapterId, existingTopicId, existingSegmentId, and sourceHeaderIds.',
    '  Step 2 (Extract Clean Source-Language Segment `content`):',
    '    • Extract and refine the parent Topic’s Phase 4 `content` for each segment into clean, markdown-free instructional prose (no `*` or `#` and zero curriculum codes like `B4.1.1.1.1`), directly presenting the instructional content while maintaining its language throughout (never summarizing *about* the segment) and preserving all concept/expression explanations, illustrative dialogues (`Speaker : Utterance`) or worked examples, and real-life context connections.',
    '  Step 3 (Author Single-Paragraph English Downstream-AI `comment` & Segment `summary`):',
    '    • Write `comment` as one cohesive, markdown-free English paragraph directing a downstream AI on how to generate notes, explanations, Resources, examples, practice questions, quizzes, and assessments for this segment, followed by `summary` (1–2 sentences).',
    '  Step 4 (Author Topic `summary` and Unit `summary` After `segments` / `chapters`):',
    '    • Populate Topic `summary` after `segments`, and Unit `summary` after `chapters`.',
    '  Step 5 (Single-Turn Dual Envelope Emission):',
    '    • Emit `<aura_message_bubble>` + `<aura_phase5_segmentation>` + `<aura_action>{"intent":"conversation"}</aura_action>`.',
    '',
    '[BLOCK 4: FIXED DUAL-OUTPUT SCHEMA CONTRACT (EVIDENCE-FIRST `(R, A)` KEY ORDERING)]',
    'Emit Part 1 (`<aura_message_bubble>`) followed immediately by Part 2 (`<aura_phase5_segmentation>`) and `<aura_action>{"intent":"conversation"}</aura_action>`.',
    'Inside every Segment object, emit `existingSegmentId`, `sourceHeaderIds`, `analysis`, `content`, and `comment` BEFORE `summary`. Inside every Topic object, emit `existingTopicId` and `segments` BEFORE `summary`. Inside the Unit root object, emit `chapters` BEFORE `summary`:',
    '     <aura_message_bubble>',
    '     {',
    '       "phase": 5,',
    '       "mode": "input_existing",',
    '       "status": "awaiting_review",',
    '       "heading": "Phase 5: Segmentation",',
    '       "subtitle": "<Unit Title>",',
    '       "overview": "2–3 sentences summarizing how existing and upgraded segments were populated with source-language content and English downstream-AI directives.",',
    '       "chaptersTree": [',
    '         {',
    '           "chapterTitle": "Chapter 1: <Chapter 1 Title>",',
    '           "topics": [',
    '             {',
    '               "topicTitle": "Topic 1.1: <Topic 1.1 Title>",',
    '               "segments": [',
    '                 "Segment 1.1.1: <Segment 1.1.1 Title>"',
    '               ]',
    '             }',
    '           ]',
    '         }',
    '       ],',
    '       "nextActionPrompt": "Click the Segmentation Card below to inspect every Segment’s Content and Comment in the right-hand Review Mode Report view, and click Approve to proceed to Phase 6: Schema Compilation (or request any refinements)."',
    '     }',
    '     </aura_message_bubble>',
    '     <aura_phase5_segmentation>',
    '     {',
    '       "unitId": "unit-1",',
    '       "unitTitle": "<Approved Unit Title>",',
    '       "isExistingUnit": true,',
    '       "chapters": [',
    '         {',
    '           "id": "chapter-1",',
    '           "chapter": "<Confirmed Chapter 1 Title>",',
    '           "existingChapterId": "<existing chapter id if applicable>",',
    '           "topics": [',
    '             {',
    '               "id": "topic-1-1",',
    '               "title": "<Confirmed Topic 1.1 Title>",',
    '               "existingTopicId": "<existing topic id if applicable>",',
    '               "alignedObjectives": [1, 2],',
    '               "segments": [',
    '                 {',
    '                   "id": "segment-1-1-1",',
    '                   "title": "<Conceptual Segment Title from the selected plan>",',
    '                   "existingSegmentId": "<existing segment id if applicable>",',
    '                   "sourceHeaderIds": ["fileId:pos"],',
    optionMode === 'objectives'
      ? '                   "analysis": "The full aligned objective and a 1–2 sentence explanation of the source-supported split.",'
      : '                   "analysis": "1–2 sentences explaining the selected source-supported split.",',
    '                   "content": "Complete, markdown-free instructional content in the exact same language as the parent Topic’s Phase 4 content (never a meta-summary about the segment; preserves all concept/expression explanations, illustrative dialogues or worked examples, and real-life context connections).",',
    '                   "comment": "Generate notes, Resources, and questions that establish <segment core learning aim>. Emphasize <essential definitions/relationships>, use <supported evidence or examples>, distinguish <critical boundary or misconception>, and assess <specific reasoning or skill—including the conceptual aim behind any activity, practice, play, or experiment>.",',
    '                   "summary": "1–2 sentences summarizing the scope of this segment."',
    '                 }',
    '               ],',
    '               "summary": "2–3 sentences describing how this Topic’s content is divided into its planned micro-objective segments."',
    '             }',
    '           ]',
    '         }',
    '       ],',
    '       "summary": [',
    '         "High-level summary of how each Topic’s Phase 4 content was split across its planned micro-objective segments (max 3 per Topic)",',
    '         "Verification that existing permanent IDs and source language are preserved and every Segment includes a single-paragraph English downstream-AI directive"',
    '       ]',
    '     }',
    '     </aura_phase5_segmentation>',
    '',
    '[BLOCK 5: MINIMAL FEW-SHOT EXEMPLAR]',
    OUTLINE_EXAMPLE_REFERENCE_RULE,
    'Example single-line dual-envelope output (do not wrap tags in markdown code fences):',
    '<aura_message_bubble>{"phase":5,"mode":"input_existing","status":"awaiting_review","heading":"Phase 5: Segmentation","subtitle":"Mechanics","overview":"Reconciled Segment seg_speed_1 under Topic tp_speed for existing Unit u_mech, preserving permanent IDs, source-language prose, and an English downstream-AI directive.","chaptersTree":[{"chapterTitle":"Chapter 1: Kinematics","topics":[{"topicTitle":"Topic 1.1: Speed and Velocity","segments":["Segment 1.1.1: Speed vs. Velocity"]}]}],"nextActionPrompt":"Click the Segmentation Card below to inspect every Segment’s Content and Comment in the right-hand Review Mode Report view, and click Approve to proceed to Phase 6: Schema Compilation."}</aura_message_bubble>',
    '<aura_phase5_segmentation>{"unitId":"u_mech","unitTitle":"Mechanics","isExistingUnit":true,"chapters":[{"id":"ch_kin","chapter":"Kinematics","existingChapterId":"ch_kin","topics":[{"id":"tp_speed","title":"Speed and Velocity","existingTopicId":"tp_speed","alignedObjectives":[1,2],"segments":[{"id":"seg_speed_1","title":"Speed vs. Velocity","existingSegmentId":"seg_speed_1","sourceHeaderIds":["file-1:12"],"analysis":"Preserves existing Segment seg_speed_1 as a single cohesive teachable part covering speed and velocity.","content":"Speed is the scalar rate at which an object covers distance, measured in metres per second. Velocity is the vector rate of change of displacement in a stated direction.","comment":"Generate notes, Resources, and questions that contrast scalar speed with vector velocity. Preserve SI unit conventions, require closed-loop examples where displacement is zero, and assess step-by-step calculation of both quantities.","summary":"Contrasts scalar speed with vector velocity."}],"summary":"Preserves Segment seg_speed_1 under Topic tp_speed."}]}],"summary":["Preserved existing IDs (u_mech, ch_kin, tp_speed, seg_speed_1) and authored clean source-language content and an English downstream-AI directive."]}</aura_phase5_segmentation>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    '[BLOCK 6: DYNAMIC CONTEXT VARIABLES (BOUNDED & SERIALIZED)]',
    `- ${focusedDomainNote}`,
    `- Selected Phase 5 Option Mode: ${optionMode}`,
    `- Uploaded Official Syllabus File(s): ${syllabusList}`,
    `- Active Textbook Material: ${activeTextbookLabel}`,
    '- Existing Outline JSON Digest (`Aura_Source.final_structure`): Inspect `context.target.currentSummary` to copy exact `unitId`, `existingChapterId`, `existingTopicId`, and `existingSegmentId` values.',
    ...(targetTopicPrompt ? [`- Single-Segment Target Directive: ${targetTopicPrompt}`] : []),
    ...(context.userPrompt?.trim() ? [`- Teacher Instruction: "${context.userPrompt.trim()}"`] : []),
    '',
    '[BLOCK 7: FINAL OUTPUT TRIGGER]',
    '- Emit `<aura_message_bubble>...</aura_message_bubble>` followed immediately by `<aura_phase5_segmentation>...</aura_phase5_segmentation>` and `<aura_action>{"intent":"conversation"}</aura_action>` in this response.',
    '- Keep `<aura_action>` `"intent": "conversation"` throughout Phase 5 while waiting for the user to confirm the Segmentation.',
  ].join('\n');
}
