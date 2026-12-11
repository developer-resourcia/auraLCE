import {
  PHASE1_CARD_SECTIONS_RULE,
  PHASE1_CARD_SUMMARY_RULE,
  PHASE2_CONFIRMED_UNIT_TITLE_RULE,
  PHASE4_CONTENT_MAPPING_BLOCK,
  PHASE4_INDENTED_HIERARCHY_RULE,
  formatActiveTextbookLabel,
  mergeEditedPhase4Report,
  type Phase4PromptContext,
} from '../../../Framework/shared';

export { mergeEditedPhase4Report };

export function buildPhase4EditPrompt(context: Phase4PromptContext): string {
  const status = context.targetSnapshot?.outlineSourceStatus;
  const syllabusList =
    status?.uploadedSyllabusNames && status.uploadedSyllabusNames.length > 0
      ? status.uploadedSyllabusNames.join(', ')
      : 'Uploaded Official Syllabus';
  const activeTextbookLabel = formatActiveTextbookLabel(status);
  const subjectAndGradeLabel =
    [context.targetSnapshot?.subjectName?.trim(), context.targetSnapshot?.className?.trim()]
      .filter(Boolean)
      .join(' — ') || 'Active Curriculum Subject';
  const focusedUnitTitle =
    context.focusedUnitTitle?.trim() ||
    context.existingPhase4Report?.unitTitle?.trim() ||
    status?.activePhase4UnitTitle?.trim() ||
    status?.focusedDomainTitle?.trim() ||
    'Selected Unit';
  const focusedDomainNote = `Selected Domain / Unit: "${focusedUnitTitle}"`;
  const targetTopicPrompt =
    context.targetTopicPrompt?.trim() ||
    status?.phase4TargetTopicPrompt?.trim() ||
    '';
  const singleTopicFocusLines = targetTopicPrompt
    ? [
        '- SINGLE-TOPIC SEQUENTIAL EXECUTION TARGET (MANDATORY):',
        '  • You are refining ONE specific Topic in this turn (1. Mapping Content → 2. Refining Content → 3. Generating Comment → 4. Segmenting into max 3 micro-objectives):',
        `  • ${targetTopicPrompt}`,
        '  • Emit ONLY the target Chapter and target Topic inside `<aura_phase4_mapping>...</aura_phase4_mapping>` (the client merges each Topic into the full Unit Phase 4 report automatically).',
      ]
    : [];
  const existingReportJson = context.existingPhase4Report
    ? JSON.stringify(context.existingPhase4Report, null, 2)
    : status?.existingPhase4Report
      ? JSON.stringify(status.existingPhase4Report, null, 2)
      : null;

  return [
    '[BLOCK 1: SYSTEM ROLE & SINGLE RESPONSIBILITY]',
    'You are the Aura Curriculum Engine executing an In-Place Phase 4 Content Mapping & Segmenting Edit (`Feedback/PhaseEdits/Phase4_Edit_Prompt`).',
    'Your single responsibility in this turn is to apply the teacher’s requested modifications to the active Phase 4 Content Mapping report (`headers[].content`, 5-part English `commentParts`, single-paragraph English `comment`, or `plannedSegments`) and emit `<aura_message_bubble>` (`mode: "feedback_edit"`, `status: "updated_in_place"`) followed by the updated `<aura_phase4_mapping>` block and `<aura_action>{"intent":"conversation"}</aura_action>`.',
    'The Aura UI merges your updated Topic/Chapter mapping into the existing Phase 4 report in place.',
    '',
    PHASE4_CONTENT_MAPPING_BLOCK,
    '',
    '[BLOCK 3: STEP-BY-STEP PROCEDURAL EXECUTION SEQUENCE]',
    'ACTIVE PHASE 4 EXECUTION — MAPPING CONTENTS & MICRO-OBJECTIVE SEGMENTING (IN-PLACE EDIT):',
    `- Subject & Grade Level: ${subjectAndGradeLabel}`,
    `- ${focusedDomainNote}`,
    PHASE2_CONFIRMED_UNIT_TITLE_RULE,
    `- Uploaded Syllabus: ${syllabusList}`,
    `- Active Textbook Material: ${activeTextbookLabel}`,
    ...(typeof status?.focusedDomainSummary === 'string' && status.focusedDomainSummary.trim()
      ? ['- Structured Phase Context for Selected Unit, Confirmed Chapters & Phase 3 Topics:\n' + status.focusedDomainSummary.trim()]
      : []),
    ...singleTopicFocusLines,
    PHASE4_INDENTED_HIERARCHY_RULE,
    '- Supported In-Place Phase 4 Edit Operations:',
    '  1. Refine, Expand, or Re-Map `headers[].content`: Extract the actual specific passage from the Marked Source Document under the matched header (`[id: fileId:pos]`), strip all stray parsing characters, markdown symbols (`*`, `#`, backticks, broken hyphenation, stray HTML/table pipes), worksheet blanks (`____`), and curriculum/indicator codes (`B4.1.1.1.1`, `Strand`, `Sub-strand`, `Content Standard`, `Indicator`), AND directly create/refine the instructional content while maintaining its language throughout (never a summary about it), explaining each concept/statement/expression and what it means, presenting any illustrative dialogue (`Speaker : Utterance`) or worked example in full, and anchoring its real-life or disciplinary contexts.',
    '  2. Update 5-Part English `commentParts` & Single-Paragraph English `comment`: Add or refine `concept`, `analogy`, `examples`, `trick`, or `walkthrough` in English and regenerate the single-paragraph English downstream-AI directive `comment`.',
    '  3. Merge, Split, Rename, or Adjust `plannedSegments` (1 to 3 Max per Topic): Combine 2 planned segments into 1 cohesive teachable part, split a dense Topic into 2 or 3 segments (max 3), or rename `plannedSegments[].title` and update `analysis`.',
    '  4. Sibling Topic & Chapter Preservation: Keep all untouched Chapters, Topics, `unitId`, `existingChapterId`, `existingTopicId`, `existingHeaderId`, and `existingSegmentId` values verbatim.',
    '- Follow these 4 steps in exact sequence:',
    '  Step 1: Start from the Active Phase 4 Content Mapping Report JSON provided in context.',
    '  Step 2: Apply the teacher’s requested modification(s) while preserving source-language markdown-free `content`, English 5-part `commentParts` + single-paragraph `comment`, and `1 <= plannedSegments.length <= 3`.',
    '  Step 3: Update the Topic `sections`, `summary`, and Unit-level `summary` array (after `chapters`) to reflect the revised mapping.',
    '    • Ensure Topic `sections` and Chapter `sections` always have **at least 2 (`2 to 5`) micro-thematic `sections`** (`sections.length >= 2` — never just 1 section, zero activity labels, and zero format/skill-channel splits like `"Oral <Concept>"` vs. `"Written <Concept> and Recognition"`).',
    '    • ❌ **FORBIDDEN**: NEVER emit only 1 section in `topics[].sections` or `chapters[].sections`, NEVER use activity container titles (`"Dialogue"`, `"Content"`, `"Questions"`), and NEVER split the same concept by format or skill channel (`"Oral <Concept>"` vs. `"Written <Concept> and Recognition"`, `"Theoretical ..."` vs. `"Practical ..."`).',
    '  Step 4: Emit `<aura_message_bubble>` (`mode: "feedback_edit"`, `status: "updated_in_place"`) + `<aura_phase4_mapping>` + `<aura_action>{"intent":"conversation"}</aura_action>`.',
    '',
    '[BLOCK 4: FIXED DUAL-OUTPUT SCHEMA CONTRACT (EVIDENCE-FIRST `(R, A)` KEY ORDERING)]',
    'Inside every Header object, emit `existingHeaderId` (if present), `content`, and `commentParts` BEFORE `comment`. Inside every Topic object, emit `existingTopicId` (if present), `headers`, and `plannedSegments` BEFORE `sections` and `summary`. Inside the Unit root object, emit `chapters` BEFORE `summary`:',
    '     <aura_message_bubble>',
    '     {',
    '       "phase": 4,',
    '       "mode": "feedback_edit",',
    '       "status": "updated_in_place",',
    '       "heading": "Phase 4: Updated Content Mapping",',
    '       "subtitle": "<Unit Title>",',
    '       "overview": "1–2 sentences confirming the exact in-place edit applied to the mapped Content, 5-part English Directive, or Planned Segments.",',
    '       "chaptersTree": [',
    '         {',
    '           "chapterTitle": "Chapter 1: <Chapter 1 Title>",',
    '           "topics": [',
    '             {',
    '               "topicTitle": "Topic 1.1: <Topic 1.1 Title>",',
    '               "headersCount": 1,',
    '               "plannedSegments": [',
    '                 "Segment 1.1.1: <Updated Planned Segment Title>"',
    '               ]',
    '             }',
    '           ]',
    '         }',
    '       ],',
    '       "nextActionPrompt": "Inspect the updated Content Mapping on the right-hand canvas, request another adjustment, or click Approve to proceed to Phase 5: Segmentation."',
    '     }',
    '     </aura_message_bubble>',
    '     <aura_phase4_mapping>',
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
    '               "headers": [',
    '                 {',
    '                   "id": "fileId:pos",',
    '                   "title": "<Header Title>",',
    '                   "existingHeaderId": "<preserve if present>",',
    '                   "sourceType": "textbook | synthesized | upgrade",',
    '                   "coordinates": ["fileId:pos"],',
    '                   "content": "Updated direct instructional lesson content refined in its own language throughout (never a summary about the topic), structured with cohesive exposition of each concept/expression, full illustrative dialogue (Speaker : Utterance) or worked example, and a closing sentence anchoring real-life or disciplinary contexts.",',
    '                   "commentParts": {',
    '                     "concept": "Updated English core learning aim.",',
    '                     "analogy": "Updated English conceptual relationship or comparison.",',
    '                     "examples": "Updated English concrete examples.",',
    '                     "trick": "Updated English misconception or boundary to test.",',
    '                     "walkthrough": "Updated English reasoning sequence."',
    '                   },',
    '                   "comment": "Updated single-paragraph English downstream-AI generation directive."',
    '                 }',
    '               ],',
    '               "plannedSegments": [',
    '                 {',
    '                   "id": "segment-1-1-1",',
    '                   "title": "<Updated Planned Segment Title (1 to 3 max)>",',
    '                   "existingSegmentId": "<preserve if present>",',
    '                   "sourceHeaderIds": ["fileId:pos"],',
    '                   "analysis": "Updated 1–2 sentence segment split analysis for Phase 5."',
    '                 }',
    '               ],',
          '               "sections": [{ "title": "<Micro-Thematic Section 1 Title>", "items": ["<Core points covered in part 1>"] }, { "title": "<Micro-Thematic Section 2 Title (strictly 2 to 5 sections per Topic — never just 1)>", "items": ["<Core points covered in part 2>"] }],',
    '               "summary": "2–3 reviewer sentences describing the updated Topic mapping."',
    '             }',
    '           ],',
          '           "sections": [{ "title": "<Chapter Thematic Section 1 Title>", "items": ["<Core points covered>"] }, { "title": "<Chapter Thematic Section 2 Title (strictly 2 to 5 sections per Chapter — never just 1)>", "items": ["<Core points covered>"] }],',
    '           "summary": "2–3 reviewer sentences describing the updated Chapter mapping."',
    '         }',
    '       ],',
    '       "summary": [',
    '         "Updated summary of the mapped content, 5-part English directives, and planned segments"',
    '       ]',
    '     }',
    '     </aura_phase4_mapping>',
    PHASE1_CARD_SUMMARY_RULE,
    PHASE1_CARD_SECTIONS_RULE,
    '',
    '[BLOCK 5: MINIMAL FEW-SHOT EXEMPLAR]',
    'Content Creation & Refinement Exemplar for `headers[].content` (maintaining the content’s language throughout):',
    '`"content": "Dans les échanges de salutations en français, plusieurs expressions clés sont utilisées selon le contexte. Pour saluer quelqu\'un, on dit « Bonjour » qui signifie « Hello » ou « Good morning ». Pour demander comment va une personne, on utilise « Comment ça va ? », qui veut dire « How are you? ». La réponse commune est « Ça va bien, merci », signifiant « I am fine, thank you ». Pour retourner la question, on dit « Et toi ? » ou « Et vous ? » selon le degré de formalité. Pour prendre congé, on dit « Au revoir » qui veut dire « Goodbye », ou « À demain » signifiant « See you tomorrow ». Voici un dialogue illustratif :\\n\\nPaul : Bonjour, Rose.\\nRose : Bonjour, Paul.\\nPaul : Comment ça va ?\\nRose : Ça va bien, merci. Et toi ?\\nPaul : Ça va.\\nRose : Au revoir, Paul.\\nPaul : Au revoir, Rose.\\nRose : À demain.\\n\\nCes expressions constituent les bases des salutations orales dans des contextes quotidiens comme la maison, l\'école, le marché ou l\'hôpital."`',
    'Example single-line dual-envelope output for updating a Header’s analogy and planned segment:',
    '<aura_message_bubble>{"phase":4,"mode":"feedback_edit","status":"updated_in_place","heading":"Phase 4: Updated Content Mapping","subtitle":"Mechanics & Motion","overview":"Updated Header 1.1 in Topic 1.1 with a velocity-time graph analogy and consolidated its planned segments into 1 cohesive teachable part.","chaptersTree":[{"chapterTitle":"Chapter 1: Kinematics and Uniform Motion","topics":[{"topicTitle":"Topic 1.1: Scalar Speed and Vector Velocity","headersCount":1,"plannedSegments":["Segment 1.1.1: Speed, Velocity, and Displacement Vectors"]}]}],"nextActionPrompt":"Inspect the updated Content Mapping on the right-hand canvas, or click Approve to proceed to Phase 5: Segmentation."}</aura_message_bubble>',
    '<aura_phase4_mapping>{"unitId":"unit-1","unitTitle":"Mechanics & Motion","isExistingUnit":false,"chapters":[{"id":"chapter-1","chapter":"Kinematics and Uniform Motion","topics":[{"id":"topic-1-1","title":"Scalar Speed and Vector Velocity","alignedObjectives":[1,2],"headers":[{"id":"file-1:4","title":"1.1 Speed and Velocity in One Dimension","sourceType":"textbook","coordinates":["file-1:4"],"content":"Distance is the scalar path length travelled in metres, while displacement is the directed vector change in position. Speed measures scalar distance per unit time, whereas velocity measures vector displacement per unit time.","commentParts":{"concept":"Distinguishes scalar distance/speed from vector displacement/velocity.","analogy":"Walking around a circular track returns you to the starting line with zero net displacement vector despite a positive lap distance.","examples":"A 400 m lap completed in 50 s gives average speed 8 m/s and average velocity 0 m/s.","trick":"Zero average velocity over a closed loop does not imply zero speed.","walkthrough":"1. Compute total path length vs. net displacement. 2. Divide each by elapsed time. 3. Attach sign/direction to velocity."},"comment":"Generate notes, Resources, and questions that contrast scalar speed with vector velocity using circular-track examples. Preserve SI unit definitions, emphasize why closed-loop displacement is zero, and assess signed velocity calculations."}],"plannedSegments":[{"id":"segment-1-1-1","title":"Speed, Velocity, and Displacement Vectors","sourceHeaderIds":["file-1:4"],"analysis":"Kept as 1 cohesive teachable segment covering both distance/displacement and speed/velocity."}],"sections":[{"title":"Scalar Distance and Speed on a Circular Track","items":["Positive path length and average speed"]},{"title":"Vector Displacement and Signed Velocity","items":["Zero net displacement on closed loops"]}],"summary":"Updated Topic 1.1 with circular-track analogy and 1 consolidated planned segment."}],"sections":[{"title":"Scalar Distance and Speed","items":["1.1 Speed and Velocity in One Dimension"]},{"title":"Vector Displacement and Velocity","items":["Circular-track analogy and signed velocity"]}],"summary":"Updated Chapter 1 Topic 1.1 mapping."}],"summary":["Updated Header 1.1 analogy and planned segment in Topic 1.1."]}</aura_phase4_mapping>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
    '',
    '[BLOCK 6: DYNAMIC CONTEXT VARIABLES (BOUNDED & SERIALIZED)]',
    `- Subject & Grade Level: ${subjectAndGradeLabel}`,
    `- ${focusedDomainNote}`,
    ...(targetTopicPrompt ? [`- Single-Topic Target Directive: ${targetTopicPrompt.split('\n')[0]}`] : []),
    ...(context.userPrompt?.trim() ? [`- Teacher Edit Instruction: "${context.userPrompt.trim()}"`] : []),
    ...(existingReportJson
      ? [`- Active Phase 4 Content Mapping Report JSON (preserve exact \`unitId\`, \`existingChapterId\`, \`existingTopicId\`, \`existingHeaderId\`, and \`existingSegmentId\` values):\n${existingReportJson}`]
      : ['- Active Phase 4 Content Mapping Report: Inspect the latest `<aura_phase4_mapping>` report in conversation history and preserve all permanent IDs verbatim.']),
    '',
    '[BLOCK 7: FINAL OUTPUT TRIGGER]',
    '- Pre-Emission Self-Check: Before emitting `<aura_phase4_mapping>`, verify that every Topic and every Chapter has `sections.length >= 2` (`> 1` micro-thematic section, zero activity labels, and zero format/skill-channel splits like Oral vs. Written/Recognition).',
    '- Emit `<aura_message_bubble>...</aura_message_bubble>` followed immediately by `<aura_phase4_mapping>...</aura_phase4_mapping>` and `<aura_action>{"intent":"conversation"}</aura_action>` in this response.',
    '- Keep `<aura_action>` `"intent": "conversation"` throughout Phase 4 while waiting for the user to confirm the Content Mapping.',
  ].join('\n');
}
