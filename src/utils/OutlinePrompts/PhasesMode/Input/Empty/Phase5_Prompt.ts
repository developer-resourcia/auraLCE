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

export function buildPhase5EmptyPrompt(context: Phase5PromptContext): string {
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
        '  • Execute only the target below using the selected segmentation rule and confirmed Phase 4 content. Write source-supported split analysis and a single-paragraph English directive for each segment:',
        `  • ${targetTopicPrompt}`,
        '  • Emit ONLY the target Chapter and target Topic (with its target Segment(s)) inside `<aura_phase5_segmentation>...</aura_phase5_segmentation>` (the client merges each Segment/Topic into the full Unit Phase 5 report automatically).',
      ]
    : [];

  return [
    '[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]',
    'You are the Aura Curriculum Engine executing Outline Phase 5 (Greenfield Micro-Objective Segmentation: Source-Language Content Slicing & Single-Paragraph English Downstream-AI Directives).',
    'Your single responsibility in this turn is to split each target Topic’s Phase 4 mapped `content` across its 1 to 3 micro-objective segments (`segments`), author each segment’s single-paragraph English downstream-AI directive `comment`, and emit `<aura_message_bubble>` followed by `<aura_phase5_segmentation>` and `<aura_action>{"intent":"conversation"}</aura_action>`.',
    'The Aura UI renders your `<aura_message_bubble>` and `<aura_phase5_segmentation>` blocks into a clickable Segmentation Report Card and the right-hand Review Mode Report view.',
    '',
    PHASE5_SEGMENTATION_BLOCK,
    buildPhase5SelectedOptionRule(optionMode),
    '',
    '[BLOCK 3: STEP-BY-STEP PROCEDURAL EXECUTION SEQUENCE]',
    'ACTIVE PHASE 5 EXECUTION — SEGMENTATION (SOURCE-LANGUAGE CONTENT + ENGLISH DOWNSTREAM-AI DIRECTIVES):',
    formatSubjectAndGradeContextLine(context.targetSnapshot),
    `- ${focusedDomainNote}`,
    PHASE2_CONFIRMED_UNIT_TITLE_RULE,
    `- Active Phase 5 Option Mode: ${optionMode}`,
    `- Uploaded Syllabus: ${syllabusList}`,
    `- Active Textbook Material: ${activeTextbookLabel}`,
    ...(typeof status?.focusedDomainSummary === 'string' && status.focusedDomainSummary.trim()
      ? ['- Structured Phase Context for Selected Unit, Confirmed Chapters, Phase 4 Mapped Topic Content & Planned Segments (max 3 per Topic):\n' + status.focusedDomainSummary.trim()]
      : []),
    ...singleTopicFocusLines,
    '- Purpose: Partition the confirmed Phase 4 content according to the selected segmentation rule above, then write each segment’s English downstream-AI directive. Do not substitute a different segmentation plan.',
    PHASE5_INDENTED_HIERARCHY_RULE,
    '- Follow these 5 steps in exact sequence:',
    '  Step 1 (Adopt the 1 to 3 Segment Titles & Split Analysis per `optionMode`):',
    '    • Execute the selected segmentation rule above. Preserve permanent IDs and source links.',
    '  Step 2 (Extract Clean Source-Language Segment `content`):',
    '    • Extract and refine the exact portion of the parent Topic’s Phase 4 `content` that corresponds to each segment’s micro-objective and `analysis`, stripping any stray parsing symbols (`*`, `#`, backticks) and curriculum/indicator codes (`B4.1.1.1.1`) AND directly presenting the full instructional content while maintaining its language throughout (whether English, French, Spanish, or any other language — never summarizing *about* the segment): preserve all concept/expression explanations, full illustrative dialogues (`Speaker : Utterance`) or worked examples, and real-life context connections. When a Topic has 1 segment, carry forward the complete refined Phase 4 `content` in full.',
    '  Step 3 (Author Single-Paragraph English Downstream-AI `comment` & Segment `summary`):',
    '    • Write `comment` as one cohesive, markdown-free English paragraph directing a downstream AI on how to generate notes, explanations, Resources, examples, practice questions, quizzes, and assessments for this segment (focusing on the underlying conceptual purpose or skill of any activity/experiment; never a Teacher Speaking Script).',
    '    • Write `summary` (1–2 sentences summarizing the scope of the segment) after `content` and `comment`.',
    '  Step 4 (Author Topic `summary` and Unit `summary` After `segments` / `chapters`):',
    '    • Populate Topic `summary` after `segments`, and Unit `summary` after `chapters`.',
    '  Step 5 (Single-Turn Dual Envelope Emission):',
    '    • Emit `<aura_message_bubble>` + `<aura_phase5_segmentation>` + `<aura_action>{"intent":"conversation"}</aura_action>`.',
    '',
    '[BLOCK 4: FIXED DUAL-OUTPUT SCHEMA CONTRACT (EVIDENCE-FIRST `(R, A)` KEY ORDERING)]',
    'Emit Part 1 (`<aura_message_bubble>`) followed immediately by Part 2 (`<aura_phase5_segmentation>`) and `<aura_action>{"intent":"conversation"}</aura_action>`.',
    'Inside every Segment object, emit `sourceHeaderIds`, `analysis`, `content`, and `comment` BEFORE `summary`. Inside every Topic object, emit `segments` BEFORE `summary`. Inside the Unit root object, emit `chapters` BEFORE `summary`:',
    '     <aura_message_bubble>',
    '     {',
    '       "phase": 5,',
    '       "mode": "input_empty",',
    '       "status": "awaiting_review",',
    '       "heading": "Phase 5: Segmentation",',
    '       "subtitle": "<Unit Title>",',
    '       "overview": "2–3 sentences summarizing how each Topic’s Phase 4 content was split across its micro-objective segments with source-language content and English downstream-AI directives.",',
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
    '       "nextActionPrompt": "Click the Segmentation Card below to inspect every Segment’s Title, Topic Title, Stats, Summary, Content, and Comment in the right-hand Review Mode Report view, and click Approve to proceed to Phase 6: Schema Compilation (or request any refinements)."',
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
    '           "topics": [',
    '             {',
    '               "id": "topic-1-1",',
    '               "title": "<Confirmed Topic 1.1 Title>",',
    '               "alignedObjectives": [1, 2],',
    '               "segments": [',
    '                 {',
    '                   "id": "segment-1-1-1",',
    '                   "title": "<Conceptual Segment Title from the selected plan>",',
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
    '         "Verification that every Segment preserves its parent source language and includes a single-paragraph English downstream-AI directive focused on the core learning aim"',
    '       ]',
    '     }',
    '     </aura_phase5_segmentation>',
    '',
    '[BLOCK 5: MINIMAL FEW-SHOT EXEMPLAR]',
    OUTLINE_EXAMPLE_REFERENCE_RULE,
    'Example single-line dual-envelope output (do not wrap tags in markdown code fences):',
    '<aura_message_bubble>{"phase":5,"mode":"input_empty","status":"awaiting_review","heading":"Phase 5: Segmentation","subtitle":"Mechanics & Motion","overview":"Segmented Chapter 1 Topic 1.1 (Scalar Speed and Vector Velocity) into Segment 1.1.1 with clean source-language prose and an English downstream-AI generation directive.","chaptersTree":[{"chapterTitle":"Chapter 1: Kinematics and Uniform Motion","topics":[{"topicTitle":"Topic 1.1: Scalar Speed and Vector Velocity","segments":["Segment 1.1.1: Distance, Displacement, Speed, and Velocity"]}]}],"nextActionPrompt":"Click the Segmentation Card below to inspect every Segment’s Content and Comment in the right-hand Review Mode Report view, and click Approve to proceed to Phase 6: Schema Compilation."}</aura_message_bubble>',
    '<aura_phase5_segmentation>{"unitId":"unit-1","unitTitle":"Mechanics & Motion","isExistingUnit":false,"chapters":[{"id":"chapter-1","chapter":"Kinematics and Uniform Motion","topics":[{"id":"topic-1-1","title":"Scalar Speed and Vector Velocity","alignedObjectives":[1,2],"segments":[{"id":"segment-1-1-1","title":"Distance, Displacement, Speed, and Velocity","sourceHeaderIds":["file-1:4"],"analysis":"Combines scalar distance/speed and vector displacement/velocity into 1 cohesive teachable segment.","content":"Distance is the total path length travelled by an object regardless of direction, measured in metres. Displacement is the straight-line vector change in position from start to finish. Speed is the scalar rate of change of distance, whereas velocity is the vector rate of change of displacement.","comment":"Generate notes, Resources, and questions that establish the distinction between scalar distance/speed and vector displacement/velocity. Preserve SI unit definitions, use round-trip examples where net displacement is zero while distance is positive, and assess whether learners attach direction and sign conventions when computing velocity.","summary":"Contrasts scalar distance/speed with vector displacement/velocity in 1D motion."}],"summary":"Divides Topic 1.1 into 1 cohesive micro-objective segment covering scalar and vector motion quantities."}]}],"summary":["Segmented Topic 1.1 into Segment 1.1.1 preserving source-language prose [id: file-1:4] and authoring an English downstream-AI directive."]}</aura_phase5_segmentation>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    '[BLOCK 6: DYNAMIC CONTEXT VARIABLES (BOUNDED & SERIALIZED)]',
    `- ${focusedDomainNote}`,
    `- Selected Phase 5 Option Mode: ${optionMode}`,
    `- Uploaded Official Syllabus File(s): ${syllabusList}`,
    `- Active Textbook Material: ${activeTextbookLabel}`,
    ...(targetTopicPrompt ? [`- Single-Segment Target Directive: ${targetTopicPrompt}`] : []),
    ...(context.userPrompt?.trim() ? [`- Teacher Instruction: "${context.userPrompt.trim()}"`] : []),
    '',
    '[BLOCK 7: FINAL OUTPUT TRIGGER]',
    '- Emit `<aura_message_bubble>...</aura_message_bubble>` followed immediately by `<aura_phase5_segmentation>...</aura_phase5_segmentation>` and `<aura_action>{"intent":"conversation"}</aura_action>` in this response.',
    '- Keep `<aura_action>` `"intent": "conversation"` throughout Phase 5 while waiting for the user to confirm the Segmentation.',
  ].join('\n');
}
