import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');

const bundle = await build({
  stdin: {
    contents: `
      export * from './src/utils/engineContextLookup';
      export * from './src/utils/engineRequestHandler';
      export * from './src/utils/engineResponseHandler';
      export * from './src/utils/engineChats';
      export * from './src/utils/engineReview';
      export * from './src/utils/engineReviewLifecycle';
      export * from './src/utils/presentSchema';
      export * from './src/utils/lessonSchema';
      export * from './src/utils/stageAnalysisPrompts';
      export * from './src/utils/stageGenerationPrompts';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});

const {
  summarizeStageDocument,
  summarizeActiveTargetFromChapter,
  detectCrossStageLookupRequests,
  parseAuraLookupDirective,
  executeStep1AnalysisWithLookup,
  appendCrossStageContextToRefinedPrompt,
  buildGenerationPromptFromAction,
  validateReviewOutput,
  toStrictPresentation,
  hasStrictPresentation,
  toStrictLesson,
  hasStrictLesson,
  buildOutlineAnalysisPrompt,
  getStageAnalysisPrompt,
  buildOutlineGenerationPrompt,
  buildRequestTargetSnapshot,
  buildFocusedOutlinePhaseContext,
  buildOutlineDomainLineage,
  compileOutlinePhase6FromBundle,
  captureReviewProposal,
  parseAnalyzedChatReply,
  parseOutlinePhase1Domains,
  parseOutlinePhase2ASubdomains,
  parseOutlinePhase2BStructure,
  parseOutlinePhase3ChapterContents,
  parseOutlinePhase4Mapping,
  parseOutlinePhase5Segmentation,
  extractAvailablePhase1Domains,
  extractFocusedDomainPhaseReports,
  resolvePhase1DomainMatch,
  resolvePhase4RefinementTopicTargets,
  buildOutlinePhase4TopicTargets,
  createOutlinePhase4SkeletonReport,
  mergeOutlinePhase4TopicIntoReport,
  isOutlinePhase4ReportComplete,
  createOutlinePhase5SkeletonReport,
  applyPhase5SegmentModeToPhase4Report,
  hasUserApprovedSourceDocumentFallback,
  hasCompletedOutlinePhase1,
  hasCompletedOutlinePhase2A,
  hasCompletedOutlinePhase2B,
  hasCompletedOutlinePhase3,
  hasCompletedOutlinePhase4,
  hasCompletedOutlinePhase5,
  isExplicitOutlineDomainSwitchPrompt,
  isOutlinePhaseRefinementRequest,
  checkPhase1PreconditionGate,
  parsePhase1MessageBubble,
  formatDeterministicPhase1Bubble,
  detectPhase2OptionMode,
  parsePhase2MessageBubble,
  formatDeterministicPhase2Bubble,
  buildDeterministicPhase2FromDomain,
  mergeEditedPhase2Units,
  selectLatestPhase2UnitsForDomain,
  parseOutlinePhase2Units,
  detectPhase3OptionMode,
  parsePhase3MessageBubble,
  formatDeterministicPhase3Bubble,
  formatPhase3IndentedChatText,
  buildDeterministicPhase3FromPhase2Unit,
  mergeEditedPhase3Report,
  selectLatestPhase3ReportForUnit,
  normalizeOutlinePrerequisiteText,
  parsePhase4MessageBubble,
  formatDeterministicPhase4Bubble,
  formatPhase4IndentedChatText,
  buildDeterministicPhase4FromPhase3Report,
  mergeEditedPhase4Report,
  selectLatestPhase4ReportForUnit,
  detectPhase5OptionMode,
  parsePhase5MessageBubble,
  formatDeterministicPhase5Bubble,
  formatPhase5IndentedChatText,
  buildDeterministicPhase5FromPhase4Report,
  mergeEditedPhase5Report,
  selectLatestPhase5ReportForUnit,
  parsePhase6MessageBubble,
  formatDeterministicPhase6Bubble,
  buildDeterministicPhase6Proposal,
  detectOutlineSurgicalTargetLevel,
  parseSurgicalMessageBubble,
  formatDeterministicSurgicalBubble,
  OUTLINE_PROMPT_CATALOGUE,
  getOutlinePromptCatalogueEntry,
  getPhase1PromptCatalogueEntries,
  getPhase2PromptCatalogueEntries,
  getPhase3PromptCatalogueEntries,
  getPhase4PromptCatalogueEntries,
  getPhase5PromptCatalogueEntries,
  getPhase6PromptCatalogueEntries,
  getSurgicalPromptCatalogueEntries,
  resolveOutlinePhase1Route,
  resolveOutlinePhase2Route,
  resolveOutlinePhase3Route,
  resolveOutlinePhase4Route,
  resolveOutlinePhase5Route,
  resolveOutlinePhase6Route,
  resolveOutlineSurgicalRoute,
  resolveOutlinePromptRoute,
  isOutlinePhase1Active,
  isOutlinePhase2Active,
  isOutlinePhase3Active,
  isOutlinePhase4Active,
  isOutlinePhase5Active,
  isOutlinePhase6Active,
  isOutlineSurgicalModeActive,
  buildOutlineHandlerPrompt,
  parseOutlineHandlerRoute,
  buildOutlinePhase1PromptForTarget,
  buildOutlinePhase2PromptForTarget,
  buildOutlinePhase3PromptForTarget,
  buildOutlinePhase4PromptForTarget,
  buildOutlinePhase5PromptForTarget,
  buildOutlinePhase6PromptForTarget,
  buildOutlineSurgicalPromptForTarget,
  buildPhase1EmptyPrompt,
  buildPhase1ExistingPrompt,
  buildPhase1EditPrompt,
  mergeEditedPhase1Domains,
  buildPhase1ChatPrompt,
  buildPhase2EmptyPrompt,
  buildPhase2ExistingPrompt,
  buildPhase2EditPrompt,
  buildPhase2ChatPrompt,
  buildPhase3EmptyPrompt,
  buildPhase3ExistingPrompt,
  buildPhase3EditPrompt,
  buildPhase3ChatPrompt,
  buildPhase4EmptyPrompt,
  buildPhase4ExistingPrompt,
  buildPhase4EditPrompt,
  buildPhase4ChatPrompt,
  buildPhase5EmptyPrompt,
  buildPhase5ExistingPrompt,
  buildPhase5EditPrompt,
  buildPhase5ChatPrompt,
  buildPhase6EmptyPrompt,
  buildPhase6ExistingPrompt,
  buildPhase6EditPrompt,
  buildPhase6ChatPrompt,
  buildUnitSurgicalPrompt,
  buildChapterSurgicalPrompt,
  buildTopicSurgicalPrompt,
  buildSegmentSurgicalPrompt,
  cleanMappedContentProse,
  cleanCurriculumHeaderTitle,
  extractDialogueSpeakerTurns,
  enforcePhase4ContentRefinementGuardrails,
  extractMatchedMarkedDocumentSectionsForTopic,
  formatMatchedMarkedDocumentSectionsPrompt,
  anchorPhase4TopicHeadersToMarkedSource,
  ensureMinimumTwoChapterSections,
  ensureMinimumTwoChapterTopics,
  ensureMinimumTwoSubdomainSections,
  ensureMinimumTwoSubdomainsPerDomain,
  hasModalityFormatSplitAcrossSections,
  stripModalityFormatQualifiers,
  refineObjectiveStatementToSegmentTitle,
  isActivityOrModalityOnlyTitle,
  sanitizeThematicCardSections,
  sanitizeJsonStringWithInnerQuoteRepair,
  stripAuraActionBlock,
  normalizeOutlineObjectiveText,
  AuraMessageBubbleSchema,
  Phase1MessageBubbleSchema,
  Phase2MessageBubbleSchema,
  Phase3MessageBubbleSchema,
  Phase4MessageBubbleSchema,
  Phase5MessageBubbleSchema,
  Phase6MessageBubbleSchema,
  SurgicalMessageBubbleSchema,
  STRICT_MESSAGE_BUBBLE_SYNTAX_RULE,
  isEligibleMessageBubbleText,
  recoverBubblePayloadFromMalformedJson,
  normalizeLooseAuraMessageBubbleText,
  stripAuraMessageBubbleEnvelope,
  toStoredMessages,
  fromStoredMessages,
} = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

const sampleResourceChapter = {
  id: 'ch-1',
  title: 'Place Value to 10 000',
  resources: [
    {
      rowId: 'res-1',
      title: 'Place Value Coursebook',
      content: {
        overview: { text: ['Digits take different values based on their place.'], mcqs: [{ id: 'm1' }] },
        key_words: {
          terms: [
            { word: 'Thousands', definition: 'A place value 10 times hundreds.' },
            { word: 'Digit', definition: 'A single symbol 0–9.' },
          ],
          mcqs: [],
        },
        step_by_step_understanding: [
          {
            topic_heading: 'Decomposing 4-Digit Numbers',
            bullet_points: ['Break into thousands, hundreds, tens, ones.'],
            mcqs: [],
            example: [{ title: 'Expanded Form of 4358' }],
          },
        ],
        exercise: {
          multiple_choice: [{ id: 'ex1' }, { id: 'ex2' }],
          true_or_false: [{ id: 'tf1' }],
        },
      },
    },
  ],
  questions: [
    { id: 'q_1', type: 'Understand', question: 'What is the value of 3 in 4358?' },
    { id: 'q_2', question: 'Which digit is in the thousands place of 9120?' },
  ],
};

test('summarizeStageDocument and summarizeActiveTargetFromChapter produce rich structural digests', () => {
  const resDigest = summarizeActiveTargetFromChapter({
    stage: 'Resource',
    chapter: sampleResourceChapter,
    resourceIndex: 0,
  });
  assert.match(resDigest, /overview \(1 point\(s\), 1 MCQ\(s\)\)/);
  assert.match(resDigest, /key_words \(2 term\(s\)\): Thousands/);
  assert.match(resDigest, /Decomposing 4-Digit Numbers/);
  assert.match(resDigest, /Expanded Form of 4358/);
  assert.match(resDigest, /exercise \(3 total: 2 MCQ, 1 T\/F/);

  const practiceDigest = summarizeActiveTargetFromChapter({
    stage: 'Practice',
    chapter: sampleResourceChapter,
  });
  assert.match(practiceDigest, /2 existing Practice question\(s\):/);
  assert.match(practiceDigest, /Q1 \[q_1\] \[Understand\]: What is the value of 3 in 4358\?/);
  assert.match(practiceDigest, /Q2 \[q_2\]: Which digit is in the thousands place of 9120\?/);

  const lessonDigest = summarizeStageDocument('Lesson', {
    videos: [{ title: 'Intro to Place Value', transcript: 'Welcome...', questions: [{ id: 'vq1' }] }],
    read: [{ title: 'Place Value Chart', annotations: [{ id: 'a1' }], questions: [] }],
    practiceQuestions: [{ id: 'pq1', question: 'Write 4000 + 300 + 50 + 8.' }],
  });
  assert.match(lessonDigest, /videos \(1\): "Intro to Place Value" \(1 checkpoint\(s\), has transcript\)/);
  assert.match(lessonDigest, /read \(1\): "Place Value Chart" \(1 annotation\(s\), 0 question\(s\)\)/);
  assert.match(lessonDigest, /practiceQuestions \(1\)/);

  const outlineDigest = summarizeStageDocument('Outline', [
    {
      unit: 'Numbers',
      chapters: [
        {
          chapter: 'Place Value to 10 000',
          description: 'Students explore how each digit represents a positional value.',
          objectives: ['Identify place values.', 'Explain digit values.', 'Compare 4-digit numbers.', 'Evaluate decompositions.'],
          prerequisites: ['I know numbers to 1 000.', 'I know hundreds, tens, and ones.', 'I know how to compare 3-digit numbers.'],
          topics: [{ title: 'Understanding Digit Values' }],
        },
      ],
    },
  ]);
  assert.match(outlineDigest, /Place Value to 10 000/);
  assert.match(outlineDigest, /objectives=4/);
  assert.match(outlineDigest, /prerequisites=3/);
  assert.match(outlineDigest, /Understanding Digit Values/);
});

test('Fast Pre-Resolver resolves cross-stage Resource digest in 0 extra LLM calls and forwards to Step 2', async () => {
  const queries = detectCrossStageLookupRequests({
    userPrompt: 'Create 5 quiz questions based on the Resource key words and worked examples.',
    currentStage: 'Quiz',
    currentChapterId: 'ch-1',
    currentChapterTitle: 'Place Value to 10 000',
    availableChapters: [{ id: 'ch-1', title: 'Place Value to 10 000' }],
  });
  assert.equal(queries.length, 1);
  assert.equal(queries[0].stage, 'Resource');

  let llmCalls = 0;
  let receivedDigests = [];
  const { rawReply, crossStageDigests } = await executeStep1AnalysisWithLookup({
    userPrompt: 'Create 5 quiz questions based on the Resource key words and worked examples.',
    subjectId: 'subj-1',
    currentStage: 'Quiz',
    currentChapterId: 'ch-1',
    currentChapterTitle: 'Place Value to 10 000',
    fetchStageCollection: async (mode) => {
      assert.equal(mode, 'Resource');
      return { units: [{ id: 'u-1', title: 'Unit 1', chapters: [sampleResourceChapter] }] };
    },
    sendChat: async (digests) => {
      llmCalls++;
      receivedDigests = digests;
      return '<aura_action>{"intent":"confirm_generation","summary":"This proposal will generate 5 Quiz questions from the Resource key words.","refinedPrompt":"Generate 5 quiz questions grounded in the Resource key words."}</aura_action>';
    },
  });

  assert.equal(llmCalls, 1);
  assert.equal(receivedDigests.length, 1);
  assert.equal(crossStageDigests.length, 1);
  assert.match(crossStageDigests[0].summary, /Thousands/);
  assert.match(rawReply, /confirm_generation/);

  const refinedWithCross = appendCrossStageContextToRefinedPrompt(
    'Generate 5 quiz questions grounded in the Resource key words.',
    crossStageDigests,
  );
  const step2Prompt = buildGenerationPromptFromAction({
    id: 'confirm-1',
    stage: 'Quiz',
    targetId: '11111111-1111-4111-8111-111111111111',
    targetLabel: 'Quiz · Place Value to 10 000',
    chapterTitle: 'Place Value to 10 000',
    summary: 'This proposal will generate 5 Quiz questions.',
    refinedPrompt: refinedWithCross,
    model: 'gemini-2.5-flash',
    parts: [],
    segments: [],
    proposal: {
      title: 'Quiz: Place Value to 10 000',
      objective: 'Create 5 quiz questions.',
      breakdown: [{ label: 'Step 1', details: 'Inspect Resource key words.' }],
      approach: [{ label: 'Alignment', details: 'Grade 4 alignment.' }],
    },
    status: 'confirmed',
  });

  assert.match(step2Prompt, /Cross-stage curriculum reference:/);
  assert.match(step2Prompt, /\[Resource · Place Value to 10 000\]/);
  assert.match(step2Prompt, /Decomposing 4-Digit Numbers/);
  assert.ok(!step2Prompt.includes('--- CROSS-STAGE REFERENCE CONTEXT ---'));
});

test('1-Hop <aura_lookup> directive resolves requested stage/chapter once and strips <aura_lookup> tag', async () => {
  const parsed = parseAuraLookupDirective(
    'Let me check the Resource first.\n<aura_lookup>{"stage":"Resource","chapter":"Place Value to 10 000"}</aura_lookup>',
  );
  assert.ok(parsed);
  assert.equal(parsed.stage, 'Resource');
  assert.equal(parsed.chapterTitle, 'Place Value to 10 000');

  let llmCalls = 0;
  const progressStatuses = [];

  const { rawReply, crossStageDigests } = await executeStep1AnalysisWithLookup({
    userPrompt: 'Make sure our questions cover the vocabulary defined earlier.',
    subjectId: 'subj-1',
    currentStage: 'Practice',
    currentChapterId: 'ch-1',
    currentChapterTitle: 'Place Value to 10 000',
    onLookupProgress: (msg) => progressStatuses.push(msg),
    fetchStageCollection: async (mode) => {
      assert.equal(mode, 'Resource');
      return { units: [{ id: 'u-1', title: 'Unit 1', chapters: [sampleResourceChapter] }] };
    },
    sendChat: async (digests) => {
      llmCalls++;
      if (llmCalls === 1) {
        assert.equal(digests.length, 0);
        return '<aura_lookup>{"stage":"Resource","chapter":"Place Value to 10 000"}</aura_lookup>';
      }
      assert.equal(digests.length, 1);
      return 'We have 2 vocabulary terms in Resource (`Thousands` and `Digit`).\n<aura_action>{"intent":"conversation"}</aura_action>';
    },
  });

  assert.equal(llmCalls, 2);
  assert.equal(progressStatuses.length, 1);
  assert.match(progressStatuses[0], /Inspecting Resource/);
  assert.equal(crossStageDigests.length, 1);
  assert.ok(!rawReply.includes('<aura_lookup>'));
  assert.match(rawReply, /Thousands/);
});

test('Bloom type edge cases: surgical review validation with legacy untouched questions, and stripping stray type from Present/Lesson', () => {
  const before = [
    {
      id: 'q_legacy',
      index_id: 1,
      question: 'Legacy question without type?',
      options: ['A', 'B', 'C', 'D'],
      correctAnswer: 0,
      explanation: 'Legacy explanation.',
    },
    {
      id: 'q_edit',
      index_id: 2,
      question: 'Second question?',
      options: ['1', '2', '3', '4'],
      correctAnswer: 1,
      explanation: 'Old explanation.',
    },
  ];
  const surgicalAfter = [
    before[0],
    {
      ...before[1],
      type: 'Apply',
      explanation: 'Updated explanation with Bloom level.',
    },
  ];

  // Passing `before` allows untouched legacy question without `type` while keeping normalized output clean
  const validWithBefore = validateReviewOutput('Practice', JSON.stringify(surgicalAfter), before);
  assert.equal(validWithBefore.valid, true);
  assert.equal(validWithBefore.normalized[0].type, undefined);
  assert.equal(validWithBefore.normalized[1].type, 'Apply');

  // Present and Lesson schemas strip any stray `type` on questions
  const strictPresent = toStrictPresentation({
    notes: [],
    images: [],
    videos: [],
    embeds: [],
    practiceQuestions: [
      {
        id: 'pq_1',
        type: 'Remember',
        question: 'Slide check?',
        options: ['Yes', 'No'],
        correctAnswer: 0,
        explanation: 'Explanation.',
      },
    ],
  });
  assert.equal(strictPresent.practiceQuestions[0].type, undefined);
  assert.equal(hasStrictPresentation(strictPresent), true);

  const strictLesson = toStrictLesson({
    videos: [
      {
        id: 'v_1',
        title: 'Video 1',
        reference: '',
        fileUrl: '',
        url: '',
        transcript: '',
        questions: [
          {
            id: 'vq_1',
            type: 'Analyze',
            question: 'Video check?',
            options: ['Yes', 'No'],
            correctAnswer: 0,
            explanation: 'Exp.',
          },
        ],
      },
    ],
    read: [],
    embed: [],
    practiceQuestions: [
      {
        id: 'lpq_1',
        type: 'Evaluate',
        question: 'Lesson practice check?',
        options: ['A', 'B'],
        correctAnswer: 1,
        explanation: 'Exp.',
      },
    ],
  });
  assert.equal(strictLesson.videos[0].questions[0].type, undefined);
  assert.equal(strictLesson.practiceQuestions[0].type, undefined);
  assert.equal(hasStrictLesson(strictLesson), true);
});

test('Outline Phase 1 (no existing outline) enforces Syllabus upload, Marked doc priority, Source doc permission, and blocks premature generation', () => {
  // 1. Missing uploaded syllabus
  const missingSyllabusPrompt = buildOutlineAnalysisPrompt({
    stage: 'Outline',
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: false,
      uploadedSyllabusNames: [],
      markedDocCount: 1,
      markedDocNames: ['Grade 8 Physics Textbook'],
      sourceDocCount: 1,
      sourceDocNames: ['Grade 8 Physics Textbook'],
      sourceDocApproved: false,
      phase1Completed: false,
    },
  });
  assert.match(missingSyllabusPrompt, /ACTIVE PHASE 1 GATE — SYLLABUS NOT UPLOADED YET/);
  assert.match(missingSyllabusPrompt, /`\+` button/);

  // 2. Syllabus uploaded, no Marked document exists, Source document exists but not yet approved
  const askSourcePrompt = buildOutlineAnalysisPrompt({
    stage: 'Outline',
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Official_Physics_Syllabus.pdf'],
      markedDocCount: 0,
      markedDocNames: [],
      sourceDocCount: 1,
      sourceDocNames: ['Raw_Physics_Book.pdf'],
      sourceDocApproved: false,
      phase1Completed: false,
    },
  });
  assert.match(askSourcePrompt, /ACTIVE PHASE 1 GATE — NO MARKED DOCUMENTS EXIST/);
  assert.match(askSourcePrompt, /Raw_Physics_Book\.pdf/);

  // 3. User approves using Source document after assistant asks
  const chatHistoryWithSourceAsk = [
    {
      role: 'assistant',
      text: 'No Marked Documents exist for this subject. Would you like me to use the Source Document (Raw_Physics_Book.pdf) instead?',
    },
  ];
  assert.equal(
    hasUserApprovedSourceDocumentFallback('Yes, please use the source document', chatHistoryWithSourceAsk, []),
    true,
  );
  assert.equal(
    hasUserApprovedSourceDocumentFallback('Build the outline', [], []),
    false,
  );

  // 4. Ready for Phase 1 Gap Analysis (Syllabus uploaded + Marked doc or approved Source doc)
  const executePhase1Prompt = buildOutlineAnalysisPrompt({
    stage: 'Outline',
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Official_Physics_Syllabus.pdf'],
      markedDocCount: 0,
      markedDocNames: [],
      sourceDocCount: 1,
      sourceDocNames: ['Raw_Physics_Book.pdf'],
      sourceDocApproved: true,
      phase1Completed: false,
    },
  });
  assert.match(executePhase1Prompt, /ACTIVE PHASE 1 EXECUTION — RUN PER-DOMAIN SYLLABUS ALIGNMENT & GAP ANALYSIS NOW/);
  assert.match(executePhase1Prompt, /<aura_phase1_domains>/);
  assert.match(executePhase1Prompt, /"alignedScope"/);
  assert.match(executePhase1Prompt, /"missingScope"/);
  assert.match(executePhase1Prompt, /"outOfScope"/);

  // 5. Phase 1 guard prevents premature confirm_generation card while phase1Completed === false
  const phase1Snapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 8',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Official_Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Grade 8 Physics Textbook'],
      sourceDocCount: 1,
      sourceDocNames: ['Grade 8 Physics Textbook'],
      sourceDocApproved: false,
      phase1Completed: false,
    },
  });
  const replyDuringPhase1 = parseAnalyzedChatReply({
    rawReply:
      'I have completed the Phase 1 alignment across 2 core domains. Click any Domain Card below to inspect its full Report.\n<aura_phase1_domains>{"domains":[{"id":"dom-1","title":"Mechanics","isExistingUnit":false,"stats":{"aligned":2,"missing":1,"outOfScope":1,"chaptersCount":0,"topicsCount":3,"headersCount":4,"segmentsCount":0,"warningsCount":1},"summary":["2 aligned topics, 1 missing topic."],"alignedScope":[{"title":"Kinematics","action":"aligned","description":"Covered in Chapter 1.","reason":"Matched in Syllabus and Textbook [id: file_1:12].","path":["Mechanics","Kinematics"],"coordinates":["file_1:12"]}],"missingScope":[{"title":"Momentum","action":"synthesize","description":"Required by Syllabus, absent from Textbook.","reason":"Missing from Textbook.","path":["Mechanics","Momentum"]}],"outOfScope":[{"title":"Relativity","action":"skip","description":"Extra textbook section.","reason":"Excluded from Syllabus.","path":["Mechanics","Relativity"]}],"warnings":["Momentum requires synthesis."]}]}</aura_phase1_domains>\n<aura_action>{"intent":"confirm_generation","summary":"Build outline","refinedPrompt":"Build outline"}</aura_action>',
    userPrompt: 'Create the outline from the syllabus',
    snapshot: phase1Snapshot,
  });
  assert.equal(replyDuringPhase1.intent, 'conversation');
  assert.equal(replyDuringPhase1.confirmAction, undefined);
  assert.ok(!replyDuringPhase1.text.includes('<aura_phase1_domains>'));
  assert.equal(replyDuringPhase1.phase1Domains?.length, 1);
  assert.equal(replyDuringPhase1.phase1Domains?.[0].title, 'Mechanics');
  assert.equal(replyDuringPhase1.phase1Domains?.[0].alignedScope[0].coordinates?.[0], 'file_1:12');

  // 6. Once Phase 1 Domain Cards have been presented in history, phase1Completed becomes true
  assert.equal(
    hasCompletedOutlinePhase1(
      [{ role: 'assistant', text: replyDuringPhase1.text, phase1Domains: replyDuringPhase1.phase1Domains }],
      true,
      true,
    ),
    true,
  );
});

test('Outline Phase 1 (existing outline) performs Per-Domain Tri-Source Curriculum Reconciliation & Audit with Two-Tier Adaptive Outline Digest', () => {
  const existingOutlineUnits = [
    {
      id: 'u_mech',
      title: 'Mechanics',
      chapters: [
        {
          id: 'ch_kin',
          title: 'Kinematics',
          description: 'Conceptual overview of motion.',
          objectives: ['Define speed and velocity.', 'Explain acceleration.'],
          prerequisites: ['I know how to measure distance and time.'],
          topics: [
            {
              id: 'top_speed',
              title: 'Speed and Velocity',
              headings: [
                {
                  id: 'file_1:12',
                  title: '1.1 Speed',
                  content: 'Speed is the rate at which an object covers distance over time.',
                  comment: '1. Core Concept: Speed vs velocity. 2. Analogy: Car speedometer.',
                },
              ],
              segments: [
                {
                  id: 'seg_1',
                  title: 'Intro to Speed',
                  content: 'Screen text: v = d / t',
                  comment: 'Voiceover script explaining distance over time.',
                },
              ],
            },
          ],
        },
      ],
    },
  ];

  // 1. Tier 1: Rich Existing Outline JSON audit digest across all units with header & segment content/comment char counts & snippets
  const outlineDigest = summarizeActiveTargetFromChapter({
    stage: 'Outline',
    outlineUnits: existingOutlineUnits,
  });
  assert.match(outlineDigest, /Existing Outline JSON Summary: 1 unit\(s\), 1 chapter\(s\), 1 topic\(s\), 1 header\(s\), 1 segment\(s\)/);
  assert.match(outlineDigest, /\[id:u_mech\] "Mechanics"/);
  assert.match(outlineDigest, /\[id:ch_kin\] "Kinematics": desc=yes, objectives=2\/4, prerequisites=1 \(1 "I know\.\.\."\)/);
  assert.match(outlineDigest, /\[id:top_speed\] "Speed and Velocity": headers=1 \(coords: file_1:12\), segments=1 \(1 populated\)/);
  assert.match(outlineDigest, /\[Header 1 \(file_1:12\) "1\.1 Speed"\]: content=63ch/);
  assert.match(outlineDigest, /\[Segment 1 \[id:seg_1\] "Intro to Speed"\]: content=22ch/);

  // 1b. Tier 2: Focused Unit Deep-Dive includes 100% unabridged header & segment content and comment
  const tier2Digest = summarizeActiveTargetFromChapter({
    stage: 'Outline',
    outlineUnits: existingOutlineUnits,
    focusedUnitId: 'u_mech',
  });
  assert.match(tier2Digest, /=== TIER 2 UNABRIDGED DOMAIN CONTENT FOR SELECTED UNIT\/DOMAIN: "Mechanics" ===/);
  assert.match(tier2Digest, /1\. Core Concept: Speed vs velocity\. 2\. Analogy: Car speedometer\./);
  assert.match(tier2Digest, /Voiceover script explaining distance over time\./);

  // 2. Existing Outline with all 3 sources ready triggers Per-Domain Tri-Source Reconciliation using existing Units as Domains
  const triSourcePrompt = buildOutlineAnalysisPrompt({
    stage: 'Outline',
    currentSummary: outlineDigest,
    outlineSourceStatus: {
      hasExistingOutline: true,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['IGCSE_Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Coursebook_Marked.md'],
      sourceDocCount: 1,
      sourceDocNames: ['Physics_Coursebook.pdf'],
      sourceDocApproved: false,
      phase1Completed: false,
    },
  });
  assert.match(triSourcePrompt, /PHASE 1: TRI-SOURCE CURRICULUM RECONCILIATION & AUDIT/);
  assert.match(triSourcePrompt, /ACTIVE PHASE 1 EXECUTION — RUN PER-DOMAIN TRI-SOURCE CURRICULUM RECONCILIATION & AUDIT NOW/);
  assert.match(triSourcePrompt, /Existing Units ARE the Domains/);
  assert.match(triSourcePrompt, /<aura_phase1_domains>/);

  // 3. Phase 1 guard blocks premature confirm_generation on existing Outline and extracts per-Domain report cards
  const existingSnapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 1,
    currentSummary: outlineDigest,
    outlineSourceStatus: {
      hasExistingOutline: true,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['IGCSE_Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Coursebook_Marked.md'],
      sourceDocCount: 1,
      sourceDocNames: ['Physics_Coursebook.pdf'],
      sourceDocApproved: false,
      phase1Completed: false,
    },
  });
  const replyDuringExistingPhase1 = parseAnalyzedChatReply({
    rawReply:
      'I audited your existing Outline Unit against the Uploaded Syllabus and Marked Textbook. Click the Mechanics card below to inspect the full Report.\n<aura_phase1_domains>{"domains":[{"id":"u_mech","unitId":"u_mech","isExistingUnit":true,"title":"Mechanics","stats":{"aligned":1,"missing":2,"outOfScope":0,"chaptersCount":1,"topicsCount":1,"headersCount":1,"segmentsCount":1,"warningsCount":1},"summary":["Kinematics is aligned but needs 2 more Bloom objectives and 2 more prerequisites."],"alignedScope":[{"title":"Kinematics — Speed and Velocity","action":"aligned","description":"Matches Syllabus 1.1 and has valid header/segment content.","reason":"Aligned across all 3 sources.","path":["units",0,"chapters",0],"coordinates":["file_1:12"],"auditDetails":{"chapterTitle":"Kinematics","descriptionStatus":"valid","objectivesStatus":"2/4 (needs 2 more)","prerequisitesStatus":"1/3 (needs 2 more)","headersStatus":"1/1 populated","segmentsStatus":"1/1 populated"}}],"missingScope":[{"title":"Kinematics Objectives & Prerequisites Upgrade","action":"upgrade","description":"Add 2 higher-order Bloom objectives and 2 I know... prerequisites.","reason":"Incomplete chapter metadata.","path":["units",0,"chapters",0]},{"title":"Forces & Newton Laws","action":"add_from_textbook","description":"Required by Syllabus and available in Textbook [id: file_1:45].","reason":"In Syllabus + Textbook, missing from Outline.","path":["units",0],"coordinates":["file_1:45"]}],"outOfScope":[],"warnings":["Kinematics has only 2/4 objectives and 1 prerequisite."]}]}</aura_phase1_domains>\n<aura_action>{"intent":"confirm_generation","summary":"Update outline","refinedPrompt":"Update outline"}</aura_action>',
    userPrompt: 'Audit and update our outline with this syllabus',
    snapshot: existingSnapshot,
  });
  assert.equal(replyDuringExistingPhase1.intent, 'conversation');
  assert.equal(replyDuringExistingPhase1.confirmAction, undefined);
  assert.equal(replyDuringExistingPhase1.phase1Domains?.length, 1);
  assert.equal(replyDuringExistingPhase1.phase1Domains?.[0].isExistingUnit, true);
  assert.equal(replyDuringExistingPhase1.phase1Domains?.[0].unitId, 'u_mech');
  assert.equal(replyDuringExistingPhase1.phase1Domains?.[0].alignedScope[0].auditDetails?.objectivesStatus, '2/4 (needs 2 more)');

  // 4. After Phase 1 Domain Cards are presented in history, phase1Completed becomes true
  assert.equal(
    hasCompletedOutlinePhase1(
      [{ role: 'assistant', text: replyDuringExistingPhase1.text, phase1Domains: replyDuringExistingPhase1.phase1Domains }],
      true,
      true,
    ),
    true,
  );

  // 5. Phase 2: Once Phase 1 is complete and phase2BCompleted is false, prompt directs Course Structure & Scope (Units & Chapters)
  const phase2APrompt = buildOutlineAnalysisPrompt({
    stage: 'Outline',
    currentSummary: tier2Digest,
    outlineSourceStatus: {
      hasExistingOutline: true,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['IGCSE_Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Coursebook_Marked.md'],
      sourceDocCount: 1,
      sourceDocNames: ['Physics_Coursebook.pdf'],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2ACompleted: false,
      focusedDomainTitle: 'Mechanics',
    },
  });
  assert.match(phase2APrompt, /ACTIVE PHASE 2 EXECUTION — COURSE STRUCTURE & SCOPE \(UNITS & CHAPTERS — STRUCTURAL SKELETON\)/);
  assert.match(phase2APrompt, /Selected Domain: "Mechanics"/);
  assert.match(phase2APrompt, /<aura_phase2b_structure>/);
  assert.match(phase2APrompt, /"existingChapterTitle"/);
  assert.match(phase2APrompt, /"existingChapterId"/);

  const phase2ASnapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 1,
    currentSummary: tier2Digest,
    outlineSourceStatus: {
      hasExistingOutline: true,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['IGCSE_Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Coursebook_Marked.md'],
      sourceDocCount: 1,
      sourceDocNames: ['Physics_Coursebook.pdf'],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2ACompleted: false,
      focusedDomainTitle: 'Mechanics',
    },
  });
  const replyDuringPhase2A = parseAnalyzedChatReply({
    rawReply: [
      '### Phase 2A: Finding Domain Scope — Mechanics',
      'I have partitioned **Mechanics** into 2 logical Subdomains (Kinematics and Forces & Momentum). Click the Subdomain Scope Card below to inspect the full report.',
      '<aura_phase2a_subdomains>',
      JSON.stringify({
        domainId: 'unit-1',
        domainTitle: 'Mechanics',
        unitId: 'unit_mech',
        summary: ['Partitioned Mechanics into Kinematics and Forces & Momentum.'],
        subdomains: [
          {
            id: 'sd-1',
            title: 'Kinematics',
            rationale: 'Covers displacement, velocity, and acceleration.',
            existingChapterId: 'ch_kin',
            existingChapterTitle: 'Ch 1.1 "Kinematics"',
            alignedItems: [
              {
                title: 'Speed, Velocity & Acceleration',
                action: 'aligned',
                description: 'Core kinematics motion equations and graphs.',
                reason: 'Matched in Syllabus and Textbook [id: file_1:12]',
                coordinates: ['file_1:12'],
              },
            ],
            missingItems: [],
            estimatedTopics: ['Displacement & Velocity', 'Acceleration & Graphs'],
          },
          {
            id: 'sd-2',
            title: 'Forces & Momentum',
            rationale: 'Groups Newton laws with impulse and conservation of momentum.',
            alignedItems: [
              {
                title: 'Resultant Forces',
                action: 'aligned',
                description: 'Newton laws of motion.',
                reason: 'Matched in Textbook [id: file_1:45]',
                coordinates: ['file_1:45'],
              },
            ],
            missingItems: [
              {
                title: 'Conservation of Momentum',
                action: 'synthesize',
                description: 'Synthesized syllabus gap for impulse and collisions.',
                reason: 'Required by Syllabus 1.6',
              },
            ],
            estimatedTopics: ["Newton's Laws", 'Momentum & Collisions'],
          },
        ],
      }),
      '</aura_phase2a_subdomains>',
      '<aura_action>{"intent":"confirm_generation","summary":"Build subdomains","refinedPrompt":"Build subdomains"}</aura_action>',
    ].join('\n'),
    userPrompt: "Let's proceed with Mechanics into Phase 2A (Finding Domain Scope).",
    snapshot: phase2ASnapshot,
  });
  assert.equal(replyDuringPhase2A.intent, 'conversation');
  assert.equal(replyDuringPhase2A.confirmAction, undefined);
  assert.ok(replyDuringPhase2A.phase2aReport);
  assert.equal(replyDuringPhase2A.phase2aReport.domainTitle, 'Mechanics');
  assert.equal(replyDuringPhase2A.phase2aReport.subdomains.length, 2);
  assert.equal(replyDuringPhase2A.phase2aReport.subdomains[0].title, 'Kinematics');
  assert.equal(replyDuringPhase2A.phase2aReport.subdomains[0].existingChapterTitle, 'Ch 1.1 "Kinematics"');
  assert.equal(replyDuringPhase2A.phase2aReport.subdomains[1].existingChapterTitle, undefined);
  assert.equal(replyDuringPhase2A.phase2aReport.subdomains[1].missingItems.length, 1);
  assert.doesNotMatch(replyDuringPhase2A.text, /<aura_phase2a_subdomains>/);
  assert.equal(
    hasCompletedOutlinePhase2A(
      [{ role: 'assistant', text: replyDuringPhase2A.text, phase2aReport: replyDuringPhase2A.phase2aReport }],
      true,
    ),
    true,
  );

  // 6. Phase 2B: Once Phase 1 and Phase 2A are complete, prompt directs Course Structure (Units & Chapters — Structural Skeleton) with <aura_phase2b_structure>
  const phase2BPrompt = buildOutlineAnalysisPrompt({
    stage: 'Outline',
    currentSummary: tier2Digest,
    outlineSourceStatus: {
      hasExistingOutline: true,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['IGCSE_Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Coursebook_Marked.md'],
      sourceDocCount: 1,
      sourceDocNames: ['Physics_Coursebook.pdf'],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2ACompleted: true,
      phase2BCompleted: false,
      focusedDomainTitle: 'Mechanics',
    },
  });
  assert.match(phase2BPrompt, /ACTIVE PHASE 2 EXECUTION — COURSE STRUCTURE & SCOPE \(UNITS & CHAPTERS — STRUCTURAL SKELETON\)/);
  assert.match(phase2BPrompt, /<aura_phase2b_structure>/);

  const phase2BSnapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 1,
    currentSummary: tier2Digest,
    outlineSourceStatus: {
      hasExistingOutline: true,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['IGCSE_Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Coursebook_Marked.md'],
      sourceDocCount: 1,
      sourceDocNames: ['Physics_Coursebook.pdf'],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2ACompleted: true,
      phase2BCompleted: false,
      focusedDomainTitle: 'Mechanics',
    },
  });
  const replyDuringPhase2B = parseAnalyzedChatReply({
    rawReply: [
      '### Phase 2B: Course Structure (Units & Chapters) — Mechanics',
      'I have locked **Mechanics** as a Unit with 2 ordered Chapters (Kinematics and Forces & Momentum). Click the Course Structure Card below to inspect the structural skeleton report.',
      '<aura_phase2b_structure>',
      JSON.stringify({
        unitId: 'unit_mech',
        unitTitle: 'Mechanics',
        isExistingUnit: true,
        summary: ['Locked Mechanics into 2 ordered Chapters derived from the confirmed Phase 2A Subdomains.'],
        chapters: [
          {
            id: 'ch_kin',
            chapter: 'Kinematics',
            existingChapterId: 'ch_kin',
            sourceSubdomainId: 'sd-1',
            rationale: 'Establishes motion variables and graphs before introducing forces.',
            coordinates: ['file_1:12', 'file_1:18'],
            integratedGaps: ['Kinematics Objectives & Prerequisites Upgrade'],
          },
          {
            id: 'ch_forces',
            chapter: 'Forces & Momentum',
            sourceSubdomainId: 'sd-2',
            rationale: 'Builds on kinematics by introducing Newton laws and conservation of momentum.',
            coordinates: ['file_1:45'],
            integratedGaps: ['Conservation of Momentum [synthesize]'],
          },
        ],
      }),
      '</aura_phase2b_structure>',
      '<aura_action>{"intent":"confirm_generation","summary":"Build structure","refinedPrompt":"Build structure"}</aura_action>',
    ].join('\n'),
    userPrompt: 'Confirmed Subdomains for Mechanics. Proceed to Phase 2B: Course Structure (Units & Chapters).',
    snapshot: phase2BSnapshot,
  });
  assert.equal(replyDuringPhase2B.intent, 'conversation');
  assert.equal(replyDuringPhase2B.confirmAction, undefined);
  assert.ok(replyDuringPhase2B.phase2bReport);
  assert.equal(replyDuringPhase2B.phase2bReport.unitTitle, 'Mechanics');
  assert.equal(replyDuringPhase2B.phase2bReport.chapters.length, 2);
  assert.equal(replyDuringPhase2B.phase2bReport.chapters[0].chapter, 'Kinematics');
  assert.equal(replyDuringPhase2B.phase2bReport.chapters[0].sourceSubdomainId, 'sd-1');
  assert.deepEqual(replyDuringPhase2B.phase2bReport.chapters[0].coordinates, ['file_1:12', 'file_1:18']);
  assert.doesNotMatch(replyDuringPhase2B.text, /<aura_phase2b_structure>/);
  assert.equal(
    hasCompletedOutlinePhase2B(
      [{ role: 'assistant', text: replyDuringPhase2B.text, phase2bReport: replyDuringPhase2B.phase2bReport }],
      true,
    ),
    true,
  );

  // 7. Phase 3: Once Phase 2B is complete, prompt directs Chapter Pedagogical Contents (description, prerequisites, 4 Bloom objectives & topics) with <aura_phase3_chapter_contents>
  const phase3Prompt = buildOutlineAnalysisPrompt({
    stage: 'Outline',
    currentSummary: tier2Digest,
    outlineSourceStatus: {
      hasExistingOutline: true,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['IGCSE_Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Coursebook_Marked.md'],
      sourceDocCount: 1,
      sourceDocNames: ['Physics_Coursebook.pdf'],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2ACompleted: true,
      phase2BCompleted: true,
      phase3Completed: false,
      focusedDomainTitle: 'Mechanics',
    },
  });
  assert.match(phase3Prompt, /ACTIVE PHASE 3 EXECUTION — CHAPTER PEDAGOGICAL CONTENTS/);
  assert.match(phase3Prompt, /Constructive Alignment Rule \(John Biggs\)/);
  assert.match(phase3Prompt, /<aura_phase3_chapter_contents>/);

  const phase3Snapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 1,
    currentSummary: tier2Digest,
    outlineSourceStatus: {
      hasExistingOutline: true,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['IGCSE_Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Coursebook_Marked.md'],
      sourceDocCount: 1,
      sourceDocNames: ['Physics_Coursebook.pdf'],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2ACompleted: true,
      phase2BCompleted: true,
      phase3Completed: false,
      focusedDomainTitle: 'Mechanics',
    },
  });
  const replyDuringPhase3 = parseAnalyzedChatReply({
    rawReply: [
      '### Phase 3: Chapter Pedagogical Contents — Mechanics',
      'I have authored the `description`, 4 progressive Bloom `objectives`, `"I know..."` `prerequisites`, and constructively aligned `topics` for each Chapter in **Mechanics**.',
      '<aura_phase3_chapter_contents>',
      JSON.stringify({
        unitId: 'unit_mech',
        unitTitle: 'Mechanics',
        isExistingUnit: true,
        summary: ['Authored descriptions, 4 Bloom objectives, 3 I know... prerequisites, and constructively aligned topics for Mechanics.'],
        chapters: [
          {
            id: 'ch_kin',
            chapter: 'Kinematics',
            existingChapterId: 'ch_kin',
            description: 'This chapter introduces the quantitative study of motion using displacement, velocity, and acceleration.',
            objectives: [
              'Students will be able to define displacement, speed, velocity, and acceleration.',
              'Students will be able to explain the difference between scalar and vector quantities in motion.',
              'Students will be able to analyze distance-time and speed-time graphs to determine acceleration.',
              'Students will be able to predict the motion of objects under uniform acceleration.',
            ],
            prerequisites: [
              'I know how to read basic coordinate graphs.',
              'I know the SI units for length and time.',
              'I know how to calculate a rate of change.',
            ],
            topics: [
              {
                id: 'top_vel',
                title: 'Speed, Velocity & Acceleration',
                existingTopicId: 'top_vel',
                sourceType: 'textbook',
                coordinates: ['file_1:12'],
                alignedObjectives: [1, 2],
                scopeNote: 'Covers scalar speed, vector velocity, and uniform acceleration.',
              },
              {
                id: 'top_graphs',
                title: 'Motion Graphs & Uniform Acceleration',
                sourceType: 'textbook',
                coordinates: ['file_1:18'],
                alignedObjectives: [3, 4],
                scopeNote: 'Analyzes distance-time and speed-time graphs to predict motion.',
              },
            ],
          },
        ],
      }),
      '</aura_phase3_chapter_contents>',
      '<aura_action>{"intent":"confirm_generation","summary":"Build chapter contents","refinedPrompt":"Build chapter contents"}</aura_action>',
    ].join('\n'),
    userPrompt: 'Confirmed Course Structure for Mechanics. Proceed to Phase 3: Chapter Pedagogical Contents.',
    snapshot: phase3Snapshot,
  });
  assert.equal(replyDuringPhase3.intent, 'conversation');
  assert.equal(replyDuringPhase3.confirmAction, undefined);
  assert.ok(replyDuringPhase3.phase3Report);
  assert.equal(replyDuringPhase3.phase3Report.unitTitle, 'Mechanics');
  assert.equal(replyDuringPhase3.phase3Report.chapters.length, 1);
  assert.equal(replyDuringPhase3.phase3Report.chapters[0].objectives.length, 4);
  assert.equal(replyDuringPhase3.phase3Report.chapters[0].prerequisites.length, 3);
  assert.equal(replyDuringPhase3.phase3Report.chapters[0].topics[0].coordinates[0], 'file_1:12');
  assert.deepEqual(replyDuringPhase3.phase3Report.chapters[0].topics[0].alignedObjectives, [1, 2]);
  assert.deepEqual(replyDuringPhase3.phase3Report.chapters[0].topics[1].alignedObjectives, [3, 4]);
  assert.equal(replyDuringPhase3.phase3Report.chapters[0].uncoveredObjectives, undefined);
  assert.doesNotMatch(replyDuringPhase3.text, /<aura_phase3_chapter_contents>/);
  assert.equal(
    hasCompletedOutlinePhase3(
      [{ role: 'assistant', text: replyDuringPhase3.text, phase3Report: replyDuringPhase3.phase3Report }],
      true,
    ),
    true,
  );

  // 8. Persistence & Context Recovery across Phase 1 -> 2A -> 2B -> 3 (survives page reload)
  const storedHistory = toStoredMessages(
    [
      {
        id: 'm-p1',
        role: 'assistant',
        text: replyDuringExistingPhase1.text,
        phase1Domains: replyDuringExistingPhase1.phase1Domains,
      },
      {
        id: 'm-p2a',
        role: 'assistant',
        text: replyDuringPhase2A.text,
        phase2aReport: replyDuringPhase2A.phase2aReport,
      },
      {
        id: 'm-p2b',
        role: 'assistant',
        text: replyDuringPhase2B.text,
        phase2bReport: replyDuringPhase2B.phase2bReport,
      },
      {
        id: 'm-p3',
        role: 'assistant',
        text: replyDuringPhase3.text,
        phase3Report: replyDuringPhase3.phase3Report,
      },
    ],
    'Outline',
  );
  const restoredHistory = fromStoredMessages(storedHistory);
  assert.equal(restoredHistory.length, 4);
  assert.equal(restoredHistory[0].phase1Domains.length, 1);
  assert.equal(restoredHistory[1].phase2aReport.domainTitle, 'Mechanics');
  assert.equal(restoredHistory[2].phase2bReport.unitTitle, 'Mechanics');
  assert.equal(restoredHistory[3].phase3Report.unitTitle, 'Mechanics');

  // Even when resolvedDomain is null (e.g. after browser reload), buildFocusedOutlinePhaseContext recovers the domain and builds full context
  const recoveredContext = buildFocusedOutlinePhaseContext(
    restoredHistory,
    null,
    restoredHistory[0].phase1Domains,
  );
  assert.equal(recoveredContext.focusedDomainTitle, 'Mechanics');
  assert.match(recoveredContext.focusedDomainSummary, /PHASE 1 DOMAIN ALIGNMENT CONTEXT/);
  assert.match(recoveredContext.focusedDomainSummary, /PHASE 2A CONFIRMED SECTIONS/);
  assert.match(recoveredContext.focusedDomainSummary, /• Section 1: "/);
  assert.match(recoveredContext.focusedDomainSummary, /\[existingChapterId: ch_kin\] \[existing chapter: Ch 1\.1 "Kinematics"\]/);
  assert.match(recoveredContext.focusedDomainSummary, /PHASE 2 CONFIRMED COURSE STRUCTURE/);
  assert.match(recoveredContext.focusedDomainSummary, /PHASE 3 CONFIRMED CHAPTER CONTENTS/);

  // 9. In-phase refinement stay vs. confirmation advancement & Multi-Domain switching
  // In the 6-phase pipeline, Phase 1 approval advances directly to Phase 2 (Course Structure: Units & Chapters),
  // so hasCompletedOutlinePhase2A is true whenever phase1Completed is true.
  const phase2AOnlyHistory = [restoredHistory[0], restoredHistory[1]];
  assert.equal(
    hasCompletedOutlinePhase2A(phase2AOnlyHistory, true, {
      focusedDomainTitle: 'Mechanics',
    }),
    true,
  );

  // Phase 2 suggests a structure that the user decides on. Choosing the sections as chapters or giving titles of
  // their own keeps Phase 2 open for a redraft, while accepting the suggestion advances to Phase 3.
  const phase2BOnlyHistory = restoredHistory.slice(0, 3);
  for (const choice of [
    'Use the sections listed under the Phase 2A cards as chapters',
    'Make the sections the chapters',
    'Call the unit Forces and Motion',
    'Use my own unit title: Forces and Motion',
    'Chapter 1: Describing Motion; Chapter 2: Why Things Move',
  ]) {
    assert.equal(
      hasCompletedOutlinePhase2B(phase2BOnlyHistory, true, { focusedDomainTitle: 'Mechanics', latestUserPrompt: choice }),
      false,
      choice,
    );
  }
  for (const acceptance of [
    'I agree with the AI suggestion',
    'Go with your suggestion',
    'The chapter titles look good, proceed',
    'Confirmed Course Structure for Unit "Mechanics" (Kinematics, Forces & Momentum). Proceed to Phase 3: Chapter Pedagogical Contents (descriptions, prerequisites, 4 Bloom objectives, and topics).',
  ]) {
    assert.equal(
      hasCompletedOutlinePhase2B(phase2BOnlyHistory, true, { focusedDomainTitle: 'Mechanics', latestUserPrompt: acceptance }),
      true,
      acceptance,
    );
  }

  // Switching to a second domain ("Electricity & Magnetism") resets Phase 2/3 completion for that new domain
  assert.equal(
    hasCompletedOutlinePhase2B(restoredHistory, true, {
      focusedDomainTitle: 'Electricity & Magnetism',
    }),
    false,
  );
  assert.equal(
    hasCompletedOutlinePhase3(restoredHistory, false, {
      focusedDomainTitle: 'Electricity & Magnetism',
    }),
    false,
  );
});

test('resolvePhase1DomainMatch handles exact, substring, fuzzy typo, ordinal, and ambiguous Phase 2 domain selection', () => {
  const domains = [
    {
      id: 'dom-1',
      title: 'Classical Mechanics & Motion',
      stats: { aligned: 3, missing: 1, outOfScope: 0, chaptersCount: 2, topicsCount: 5, headersCount: 6, segmentsCount: 4, warningsCount: 0 },
      summary: [],
      alignedScope: [],
      missingScope: [],
      outOfScope: [],
      warnings: [],
    },
    {
      id: 'dom-2',
      title: 'Electricity & Magnetism',
      stats: { aligned: 2, missing: 2, outOfScope: 1, chaptersCount: 2, topicsCount: 4, headersCount: 5, segmentsCount: 2, warningsCount: 1 },
      summary: [],
      alignedScope: [],
      missingScope: [],
      outOfScope: [],
      warnings: [],
    },
    {
      id: 'dom-3',
      title: 'Thermal Physics & Waves',
      stats: { aligned: 4, missing: 0, outOfScope: 0, chaptersCount: 2, topicsCount: 6, headersCount: 8, segmentsCount: 8, warningsCount: 0 },
      summary: [],
      alignedScope: [],
      missingScope: [],
      outOfScope: [],
      warnings: [],
    },
  ];

  // 1. Substring / partial name match
  const subMatch = resolvePhase1DomainMatch('Proceed with Mechanics', domains);
  assert.equal(subMatch.status, 'matched');
  assert.equal(subMatch.domain.id, 'dom-1');

  // 2. Fuzzy typo match ("Electrcity" / "Mecanics")
  const typoMatch = resolvePhase1DomainMatch("Let's proceed with Electrcity", domains);
  assert.equal(typoMatch.status, 'matched');
  assert.equal(typoMatch.domain.id, 'dom-2');

  // 3. Ordinal / index match ("domain 3" / "second domain")
  const indexMatch = resolvePhase1DomainMatch('Proceed with domain 3', domains);
  assert.equal(indexMatch.status, 'matched');
  assert.equal(indexMatch.domain.id, 'dom-3');

  const ordinalMatch = resolvePhase1DomainMatch('Let us start with the second domain', domains);
  assert.equal(ordinalMatch.status, 'matched');
  assert.equal(ordinalMatch.domain.id, 'dom-2');

  // 4. Unsure / ambiguous when user says "proceed to phase 2" without specifying a domain
  const missingDomain = resolvePhase1DomainMatch("Let's proceed to Phase 2", domains);
  assert.equal(missingDomain.status, 'ambiguous');
  assert.equal(missingDomain.candidates.length, 3);

  // 5. Unsure / ambiguous when user names a non-existent domain ("proceed with Quantum Optics")
  const unknownDomain = resolvePhase1DomainMatch('Proceed with Quantum Optics', domains);
  assert.equal(unknownDomain.status, 'ambiguous');
  assert.equal(unknownDomain.candidates.length, 3);

  // 6. The Phase 2A confirmation names its domain in quotes; that wins over other domains' titles in the
  // section list, in the new "Confirmed Sections" wording and the old "Confirmed Subdomains".
  for (const confirmed of ['Confirmed Sections', 'Confirmed Subdomains']) {
    const quotedMatch = resolvePhase1DomainMatch(
      `${confirmed} for "Electricity & Magnetism" (Classical Mechanics & Motion of charges, Thermal Physics & Waves in circuits). Proceed to Phase 2B: Course Structure (Units & Chapters).`,
      domains,
    );
    assert.equal(quotedMatch.status, 'matched', confirmed);
    assert.equal(quotedMatch.domain.id, 'dom-2', confirmed);
  }
});

test('Phase 4 (Mapping Contents): parses <aura_phase4_mapping>, verifies 5-part Teacher Guide comments, persists in engineChats, and emits ACTIVE PHASE 4 EXECUTION prompt', () => {
  // 1. Prompt emits ACTIVE PHASE 4 EXECUTION when phase3Completed=true and phase4Completed=false
  const phase4Prompt = buildOutlineAnalysisPrompt({
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['IGCSE_Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Coursebook.md'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2ACompleted: true,
      phase2BCompleted: true,
      phase3Completed: true,
      phase4Completed: false,
      focusedDomainTitle: 'Mechanics & Motion',
      focusedDomainSummary: 'Confirmed Phase 3 Topics: 1.1 Speed & Velocity, 1.2 Free Fall.',
    },
  });
  assert.match(phase4Prompt, /ACTIVE PHASE 4 EXECUTION — MAPPING CONTENTS/);
  assert.match(phase4Prompt, /<aura_phase4_mapping>/);
  assert.match(phase4Prompt, /Every `comment` and every value in `commentParts` MUST always be written in English/);
  assert.match(phase4Prompt, /`content` MUST always remain in the language of its mapped source passage/);
  assert.match(phase4Prompt, /strict directive for another AI that will generate notes, explanations, Resources, examples, practice questions, quizzes, and assessments/);
  assert.match(phase4Prompt, /underlying conceptual purpose or skill being developed/);

  // 2. Parse <aura_phase4_mapping> with 5-part commentParts and textbook coordinates
  const rawPhase4Reply = `### Phase 4: Mapping Contents — Mechanics & Motion
I have mapped the textbook sections and authored the 5-part Teacher's Guide comments for every header. Click the Content Mapping Card below to inspect the report.

<aura_phase4_mapping>
{
  "unitId": "unit-1",
  "unitTitle": "Mechanics & Motion",
  "isExistingUnit": false,
  "summary": [
    "Mapped 2 headers across Chapter 1 (Kinematics) with source content and 5-part Teacher's Guide comments."
  ],
  "chapters": [
    {
      "id": "chapter-1",
      "chapter": "Kinematics in One Dimension",
      "topics": [
        {
          "id": "topic-1-1",
          "title": "Speed, Velocity & Acceleration",
          "alignedObjectives": [1, 2],
          "headers": [
            {
              "id": "phys_book:14",
              "title": "1.1 Scalars vs. Vectors in Motion",
              "sourceType": "textbook",
              "coordinates": ["phys_book:14"],
              "content": "Speed is the scalar rate of change of distance ($v = d/t$), whereas velocity is the vector rate of change of displacement.",
              "commentParts": {
                "concept": "Distinguishes direction-independent speed from direction-aware velocity.",
                "analogy": "A car speedometer shows speed; a GPS navigation arrow shows velocity.",
                "examples": "Walking 5 m East then 5 m West in 10 s gives average speed 1 m/s but average velocity 0 m/s.",
                "trick": "Ask: Could a round trip make this quantity zero? If yes, it is displacement/velocity.",
                "walkthrough": "1. Compute total distance vs. net displacement. 2. Divide each by elapsed time. 3. Attach direction to velocity."
              }
            },
            {
              "id": "synth:1-1-b",
              "title": "1.2 Terminal Velocity & Air Resistance",
              "sourceType": "synthesized",
              "coordinates": [],
              "content": "As a falling object accelerates, fluid drag increases until drag equals weight ($F_d = mg$), resulting in zero net force and constant terminal velocity.",
              "commentParts": {
                "concept": "Explains how velocity-dependent drag balances gravity to produce constant terminal speed.",
                "analogy": "Putting your hand out a moving car window: the faster the car moves, the harder the air pushes back.",
                "examples": "A skydiver reaches ~55 m/s belly-to-earth before opening the parachute, then drops to ~5 m/s.",
                "trick": "Zero acceleration at terminal velocity does NOT mean the object stopped moving—it means speed stopped changing.",
                "walkthrough": "1. Draw free-body diagram at t=0, intermediate t, and terminal state. 2. Compare mg and F_drag. 3. Use F_net = ma to find a."
              }
            }
          ]
        }
      ]
    }
  ]
}
</aura_phase4_mapping>
<aura_action>{"intent":"conversation","targetScope":"Outline"}</aura_action>`;

  const parsed = parseOutlinePhase4Mapping(rawPhase4Reply);
  assert.ok(parsed);
  assert.equal(parsed.unitTitle, 'Mechanics & Motion');
  assert.equal(parsed.chapters.length, 1);
  assert.equal(parsed.chapters[0].topics.length, 1);
  assert.equal(parsed.chapters[0].topics[0].headers.length, 2);
  assert.equal(parsed.chapters[0].topics[0].headers[0].hasAllFiveParts, true);
  assert.match(parsed.chapters[0].topics[0].headers[0].comment, /Distinguishes direction-independent speed from direction-aware velocity/);
  assert.match(parsed.chapters[0].topics[0].headers[0].comment, /Attach direction to velocity/);
  assert.ok(Array.isArray(parsed.chapters[0].topics[0].plannedSegments));
  assert.ok(parsed.chapters[0].topics[0].plannedSegments.length >= 1 && parsed.chapters[0].topics[0].plannedSegments.length <= 3);

  const snapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: 'src-1',
    existingItemCount: 0,
  });
  const analyzed = parseAnalyzedChatReply({
    rawReply: rawPhase4Reply,
    userPrompt: 'Proceed to Phase 4: Mapping Contents',
    snapshot,
  });
  assert.ok(analyzed.phase4Report);
  assert.equal(analyzed.confirmAction, undefined);
  assert.doesNotMatch(analyzed.text, /<aura_phase4_mapping>/);

  // 3. Round-trip persistence in engineChats
  const stored = toStoredMessages([
    {
      id: 'm-phase4',
      role: 'assistant',
      text: analyzed.text,
      phase4Report: analyzed.phase4Report,
    },
  ]);
  assert.ok(stored[0].phase4_report);
  const hydrated = fromStoredMessages(stored);
  assert.ok(hydrated[0].phase4Report);
  assert.equal(hydrated[0].phase4Report.chapters[0].topics[0].headers.length, 2);

  // 4. hasCompletedOutlinePhase4 requires user confirmation turn and stays in Phase 4 on refinement
  const historyBeforeConfirm = [
    { role: 'assistant', text: analyzed.text, phase4Report: analyzed.phase4Report },
  ];
  assert.equal(
    hasCompletedOutlinePhase4(historyBeforeConfirm, true, {
      focusedDomainTitle: 'Mechanics & Motion',
      latestUserPrompt: 'Refine header 1.2 to include a vt-graph example',
    }),
    false,
  );

  const historyAfterConfirm = [
    { role: 'assistant', text: analyzed.text, phase4Report: analyzed.phase4Report },
    {
      role: 'user',
      text: 'Confirmed Content Mapping for Unit "Mechanics & Motion" (Kinematics in One Dimension). Proceed to Phase 5: Segmentation.',
    },
  ];
  assert.equal(
    hasCompletedOutlinePhase4(historyAfterConfirm, true, {
      focusedDomainTitle: 'Mechanics & Motion',
      latestUserPrompt:
        'Confirmed Content Mapping for Unit "Mechanics & Motion" (Kinematics in One Dimension). Proceed to Phase 5: Segmentation.',
    }),
    true,
  );

  // 5. buildFocusedOutlinePhaseContext includes confirmed Phase 4 mapped headers summary
  const ctx = buildFocusedOutlinePhaseContext(historyAfterConfirm, null, []);
  assert.match(ctx.focusedDomainSummary, /PHASE 4 CONFIRMED MAPPED CONTENTS & 5-PART TEACHER COMMENTS/);
  assert.match(ctx.focusedDomainSummary, /1\.1 Scalars vs\. Vectors in Motion/);

  // 6. Multi-domain isolation after reload: when Domain 2 is at Phase 2A, Domain 1's earlier Phase 4 report does not bleed in
  const multiDomainHistory = [
    { role: 'assistant', text: 'Phase 4 for Mechanics', phase4Report: analyzed.phase4Report },
    {
      role: 'assistant',
      text: 'Phase 2A for Electricity & Magnetism',
      phase2aReport: {
        domainId: 'dom-2',
        domainTitle: 'Electricity & Magnetism',
        summary: ['Subdomains for Electricity'],
        subdomains: [
          {
            id: 'sd-elec-1',
            title: 'Electrostatics & Charge',
            rationale: 'Foundational charge interactions',
            alignedItems: [],
            missingItems: [],
            estimatedTopics: ['Coulomb Law'],
          },
        ],
      },
    },
  ];
  const isolatedCtx = buildFocusedOutlinePhaseContext(multiDomainHistory, null, []);
  assert.equal(isolatedCtx.focusedDomainTitle, 'Electricity & Magnetism');
  assert.match(isolatedCtx.focusedDomainSummary, /Electrostatics & Charge/);
  assert.doesNotMatch(isolatedCtx.focusedDomainSummary, /Mechanics & Motion/);

  // 7. isExplicitOutlineDomainSwitchPrompt distinguishes domain switch/proceed from in-phase refinement
  assert.equal(
    isExplicitOutlineDomainSwitchPrompt('Proceed with "Electricity & Magnetism" into Phase 2A'),
    true,
  );
  assert.equal(
    isExplicitOutlineDomainSwitchPrompt('Add an analogy about thermal equilibrium to header 1.2'),
    false,
  );

  // 8. Sequential topic-by-topic Phase 4 skeleton, progressive merge, completion gating, and targeted refinement
  const samplePhase3 = {
    unitId: 'unit-1',
    unitTitle: 'Mechanics & Motion',
    isExistingUnit: false,
    summary: ['2 chapters, 2 topics'],
    chapters: [
      {
        id: 'chapter-1',
        chapter: 'Kinematics in One Dimension',
        description: 'Motion in a straight line.',
        objectives: ['Obj 1', 'Obj 2', 'Obj 3', 'Obj 4'],
        prerequisites: ['I know distance.'],
        topics: [
          { id: 'topic-1-1', title: 'Speed, Velocity & Acceleration', sourceType: 'textbook', coordinates: ['phys_book:14'], alignedObjectives: [1, 2] },
          { id: 'topic-1-2', title: 'Free Fall & Gravity', sourceType: 'textbook', coordinates: ['phys_book:22'], alignedObjectives: [3, 4] },
        ],
      },
    ],
  };
  const targets = buildOutlinePhase4TopicTargets(samplePhase3);
  assert.equal(targets.length, 2);
  let skeleton = createOutlinePhase4SkeletonReport(samplePhase3, null);
  assert.equal(isOutlinePhase4ReportComplete(skeleton), false);
  assert.equal(skeleton.progress.completedTopics, 0);
  assert.equal(skeleton.progress.totalTopics, 2);
  assert.equal(
    hasCompletedOutlinePhase4([{ role: 'assistant', text: 'Mapping...', phase4Report: skeleton }], true, {
      focusedDomainTitle: 'Mechanics & Motion',
      latestUserPrompt: 'Confirmed Content Mapping. Proceed to Phase 5: Segmentation.',
    }),
    false,
    'incomplete Phase 4 report does not mark Phase 4 completed',
  );

  const afterFirstTopic = mergeOutlinePhase4TopicIntoReport(skeleton, targets[0], parsed, 'running');
  assert.equal(afterFirstTopic.progress.completedTopics, 1);
  assert.equal(isOutlinePhase4ReportComplete(afterFirstTopic), false);

  const secondTopicParsed = parseOutlinePhase4Mapping(`
<aura_phase4_mapping>
{
  "unitId": "unit-1",
  "unitTitle": "Mechanics & Motion",
  "chapters": [
    {
      "id": "chapter-1",
      "chapter": "Kinematics in One Dimension",
      "topics": [
        {
          "id": "topic-1-2",
          "title": "Free Fall & Gravity",
          "summary": "Covers motion under constant gravitational acceleration.",
          "headers": [
            {
              "id": "phys_book:22",
              "title": "1.3 Acceleration of Free Fall",
              "sourceType": "textbook",
              "coordinates": ["phys_book:22"],
              "content": "Near Earth's surface, objects in free fall accelerate downward at g = 9.8 m/s^2.",
              "commentParts": {
                "concept": "Gravity causes uniform downward acceleration independent of mass.",
                "analogy": "An invisible escalator pulling all falling objects at the same rate.",
                "examples": "A feather and hammer in a vacuum tube fall together.",
                "trick": "At the highest point of a vertical toss, velocity is zero but acceleration is still g downward.",
                "walkthrough": "1. Choose sign convention. 2. Set a = -g. 3. Apply kinematic equations."
              }
            }
          ]
        }
      ]
    }
  ]
}
</aura_phase4_mapping>`);
  const afterSecondTopic = mergeOutlinePhase4TopicIntoReport(afterFirstTopic, targets[1], secondTopicParsed, 'completed');
  assert.equal(afterSecondTopic.progress.completedTopics, 2);
  assert.equal(isOutlinePhase4ReportComplete(afterSecondTopic), true);

  const refinedTargets = resolvePhase4RefinementTopicTargets('Please refine Topic 1.2 Free Fall to add a tossed ball example', samplePhase3);
  assert.equal(refinedTargets.length, 1);
  assert.equal(refinedTargets[0].topicId, 'topic-1-2');
});

test('Phase 5 Segmentation: parses <aura_phase5_segmentation>, verifies Screen + Script scenes, persists in chat, and gates Phase 5 -> Phase 6 transition', () => {
  // 1. Prompt directives when Phase 4 is completed and Phase 5 is active
  const prompt = buildOutlineAnalysisPrompt({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Physics_Syllabus_2026.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Textbook_Marked.md'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2ACompleted: true,
      phase2BCompleted: true,
      phase3Completed: true,
      phase4Completed: true,
      phase5Completed: false,
      focusedDomainTitle: 'Mechanics & Motion',
      focusedDomainSummary:
        'PHASE 4 CONFIRMED MAPPED CONTENTS & 5-PART TEACHER COMMENTS (Unit: "Mechanics & Motion"):\n- Chapter 1: "Kinematics in One Dimension"',
    },
  });

  assert.match(prompt, /ACTIVE PHASE 5 EXECUTION — SEGMENTATION/);
  assert.match(prompt, /<aura_phase5_segmentation>/);
  assert.match(prompt, /ABSOLUTE CONTENT-LANGUAGE RULE: content stays in the parent Phase 4 source language throughout/);
  assert.match(prompt, /ABSOLUTE COMMENT-LANGUAGE RULE: comment is a single-paragraph English downstream-AI generation directive/);
  assert.match(prompt, /not a Teacher Speaking Script/);
  assert.match(prompt, /underlying conceptual purpose/);

  // 2. Parse <aura_phase5_segmentation> with chronological teaching scenes
  const rawPhase5Reply = `### Phase 5: Segmentation — Mechanics & Motion

I have sliced each Topic's mapped headers and 5-part Teacher's Guide into chronological teaching segments with On-Screen Visual \`content\` and Teacher Speaking Script \`comment\`. Click the Segmentation Card below to inspect the full report.

<aura_phase5_segmentation>
{
  "unitId": "unit-1",
  "unitTitle": "Mechanics & Motion",
  "isExistingUnit": false,
  "summary": [
    "Sliced Topic 1.1 across Chapter 1 into 2 chronological teaching scenes with paired On-Screen Visuals and Teacher Speaking Scripts."
  ],
  "chapters": [
    {
      "id": "chapter-1",
      "chapter": "Kinematics in One Dimension",
      "topics": [
        {
          "id": "topic-1-1",
          "title": "Position, Displacement, and Average Velocity",
          "alignedObjectives": [1, 2],
          "segments": [
            {
              "id": "segment-1-1-1",
              "title": "Physical Intuition: Distance vs. Displacement",
              "sourceHeaderIds": ["file1:12"],
              "content": "• Distance (d): Total path length (scalar, SI unit: m)\\n• Displacement (\\\\Delta x = x_f - x_i): Net change in position with direction (vector, SI unit: m)",
              "comment": "Start with the running-track analogy: if you run one full 400 m lap and return to the starting line, your legs feel the 400 m distance, but your net displacement vector is zero."
            },
            {
              "id": "segment-1-1-2",
              "title": "Worked Example: Average Speed vs. Average Velocity",
              "sourceHeaderIds": ["file1:12", "synth-1-1-2"],
              "content": "• Average Speed: v_{avg,speed} = d / \\\\Delta t\\n• Average Velocity: \\\\vec{v}_{avg} = \\\\Delta x / \\\\Delta t = (x_f - x_i) / \\\\Delta t",
              "comment": "Walk students step-by-step through a round-trip walk: 30 m East in 10 s, then 10 m West in 10 s. Point out why the sign of displacement determines the direction of average velocity."
            }
          ]
        }
      ]
    }
  ]
}
</aura_phase5_segmentation>
<aura_action>{"intent":"conversation","targetScope":"Outline"}</aura_action>`;

  const parsed = parseOutlinePhase5Segmentation(rawPhase5Reply);
  assert.ok(parsed);
  assert.equal(parsed.unitTitle, 'Mechanics & Motion');
  assert.equal(parsed.chapters.length, 1);
  assert.equal(parsed.chapters[0].topics.length, 1);
  assert.equal(parsed.chapters[0].topics[0].segments.length, 2);
  assert.equal(parsed.chapters[0].topics[0].segments[0].hasScreenAndScript, true);
  assert.deepEqual(parsed.chapters[0].topics[0].segments[0].sourceHeaderIds, ['file1:12']);

  const snapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: 'src-1',
    existingItemCount: 0,
  });
  const analyzed = parseAnalyzedChatReply({
    rawReply: rawPhase5Reply,
    userPrompt: 'Proceed to Phase 5: Segmentation',
    snapshot,
  });
  assert.ok(analyzed.phase5Report);
  assert.equal(analyzed.confirmAction, undefined);
  assert.doesNotMatch(analyzed.text, /<aura_phase5_segmentation>/);

  // 3. Round-trip persistence in engineChats
  const stored = toStoredMessages([
    {
      id: 'm-phase5',
      role: 'assistant',
      text: analyzed.text,
      phase5Report: analyzed.phase5Report,
    },
  ]);
  assert.ok(stored[0].phase5_report);
  const hydrated = fromStoredMessages(stored);
  assert.ok(hydrated[0].phase5Report);
  assert.equal(hydrated[0].phase5Report.chapters[0].topics[0].segments.length, 2);

  // 4. hasCompletedOutlinePhase5 requires user confirmation turn and stays in Phase 5 on refinement
  const historyBeforeConfirm = [
    { role: 'assistant', text: analyzed.text, phase5Report: analyzed.phase5Report },
  ];
  assert.equal(
    hasCompletedOutlinePhase5(historyBeforeConfirm, true, {
      focusedDomainTitle: 'Mechanics & Motion',
      latestUserPrompt: 'Split Scene 1.1.2 into two separate worked example scenes',
    }),
    false,
  );

  const historyAfterConfirm = [
    { role: 'assistant', text: analyzed.text, phase5Report: analyzed.phase5Report },
    {
      role: 'user',
      text: 'Confirmed Segmentation for Unit "Mechanics & Motion" (Kinematics in One Dimension). Proceed to Phase 6: Schema Compilation.',
    },
  ];
  assert.equal(
    hasCompletedOutlinePhase5(historyAfterConfirm, true, {
      focusedDomainTitle: 'Mechanics & Motion',
      latestUserPrompt:
        'Confirmed Segmentation for Unit "Mechanics & Motion" (Kinematics in One Dimension). Proceed to Phase 6: Schema Compilation.',
    }),
    true,
  );

  // 5. buildFocusedOutlinePhaseContext includes confirmed Phase 5 segmentation summary
  const ctx = buildFocusedOutlinePhaseContext(historyAfterConfirm, null, []);
  assert.match(ctx.focusedDomainSummary, /PHASE 5 CONFIRMED CHRONOLOGICAL SEGMENTS/);
  assert.match(ctx.focusedDomainSummary, /1\. Physical Intuition: Distance vs\. Displacement/);
  assert.match(ctx.focusedDomainSummary, /Screen: "• Distance \(d\): Total path length/);
  assert.match(ctx.focusedDomainSummary, /Script: "Start with the running-track analogy/);

  // 6. Full untruncated Phase 3 + Phase 4 + Phase 5 payload preservation & extractFocusedDomainPhaseReports bundle
  const phase3Sample = parseOutlinePhase3ChapterContents(`
<aura_phase3_chapter_contents>
{
  "unitId": "unit-1",
  "unitTitle": "Mechanics & Motion",
  "summary": ["Complete Chapter 1 pedagogical contents"],
  "chapters": [
    {
      "id": "chapter-1",
      "chapter": "Kinematics in One Dimension",
      "description": "Students explore one-dimensional motion by distinguishing scalar and vector quantities and modeling velocity and acceleration.",
      "objectives": [
        "Students will be able to define position, distance, and displacement.",
        "Students will be able to explain the difference between average speed and average velocity.",
        "Students will be able to analyze position-time and velocity-time graphs.",
        "Students will be able to evaluate multi-stage motion under constant acceleration."
      ],
      "prerequisites": [
        "I know how to plot linear relationships on a Cartesian coordinate plane.",
        "I know how to solve single-variable algebraic equations.",
        "I know the SI base units for length and time."
      ],
      "topics": [
        {
          "id": "topic-1-1",
          "title": "Position, Displacement, and Average Velocity",
          "sourceType": "textbook",
          "coordinates": ["file1:12"],
          "alignedObjectives": [1, 2, 3, 4],
          "scopeNote": "Core kinematics definitions and graphical analysis"
        }
      ]
    }
  ]
}
</aura_phase3_chapter_contents>`);

  const fullHistory = [
    { role: 'assistant', text: 'Phase 3', phase3Report: phase3Sample },
    { role: 'assistant', text: 'Phase 5', phase5Report: analyzed.phase5Report },
  ];
  const fullCtx = buildFocusedOutlinePhaseContext(fullHistory, null, []);
  assert.match(fullCtx.focusedDomainSummary, /Description: "Students explore one-dimensional motion/);
  assert.match(fullCtx.focusedDomainSummary, /\[Obj 1\] "You will be able to define position, distance, and displacement\."/);
  assert.match(fullCtx.focusedDomainSummary, /\[P1\] "I know how to plot linear relationships on a Cartesian coordinate plane\."/);

  const bundle = extractFocusedDomainPhaseReports(fullHistory, 'Mechanics & Motion');
  assert.equal(bundle.domainTitle, 'Mechanics & Motion');
  assert.ok(bundle.phase3Report);
  assert.ok(bundle.phase5Report);
  assert.equal(bundle.phase3Report.chapters[0].objectives.length, 4);
  assert.equal(bundle.phase5Report.chapters[0].topics[0].segments.length, 2);
});

test('Outline Phase 6: Schema Compilation prompt, confirm_generation promotion, and deterministic compilation into Review sandbox', () => {
  // 1. Prompt generation when phase5Completed === true
  const phase6Status = {
    markedDocCount: 1,
    markedDocNames: ['Cambridge IGCSE Physics Marked'],
    sourceDocCount: 1,
    sourceDocNames: ['Cambridge IGCSE Physics PDF'],
    hasUploadedSyllabus: true,
    uploadedSyllabusCount: 1,
    uploadedSyllabusNames: ['2026_IGCSE_Physics_Syllabus.pdf'],
    approvedSourceFallback: false,
    phase1Completed: true,
    phase2ACompleted: true,
    phase2BCompleted: true,
    phase3Completed: true,
    phase4Completed: true,
    phase5Completed: true,
    focusedDomainTitle: 'Mechanics & Motion',
    focusedDomainSummary:
      'PHASE 3 CONFIRMED CHAPTER PEDAGOGICAL CONTENTS...\nPHASE 4 CONFIRMED MAPPED HEADERS...\nPHASE 5 CONFIRMED CHRONOLOGICAL SEGMENTS...',
    hasExistingOutline: false,
  };
  const prompt = buildOutlineAnalysisPrompt({
    stage: 'outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    unitTitle: 'Mechanics & Motion',
    chapterTitle: null,
    outlineSourceStatus: phase6Status,
  });
  assert.match(prompt, /ACTIVE PHASE 6 EXECUTION — SCHEMA COMPILATION/);
  assert.match(prompt, /Set `proposal\.title` to `"Phase 6: Schema Compilation"` and `proposal\.subtitle` to `"<Approved Unit Title>"`/);

  const genPrompt = buildOutlineGenerationPrompt();
  assert.match(genPrompt, /PHASE 6 SCHEMA COMPILATION RULE/);

  // 2. parseAnalyzedChatReply promotes Phase 6 FAB prompt to confirm_generation and embeds confirmed Phases 1-5 context
  const snapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-2222-4333-8444-555555555555',
    outlineSourceStatus: phase6Status,
  });
  const analyzed = parseAnalyzedChatReply({
    rawReply: `### Phase 6: Schema Compilation — Mechanics & Motion\nReady to compile your confirmed Unit into Aura_Source.final_structure.\n<aura_action>{"intent":"conversation"}</aura_action>`,
    userPrompt:
      'Confirmed Segmentation for Unit "Mechanics & Motion" (Kinematics in One Dimension). Proceed to Phase 6: Schema Compilation.',
    snapshot,
  });
  assert.equal(analyzed.intent, 'confirm_generation');
  assert.ok(analyzed.confirmAction);
  assert.match(
    analyzed.confirmAction.refinedPrompt,
    /--- CONFIRMED OUTLINE PHASES 1–5 CURRICULUM CONTEXT ---/,
  );
  assert.match(
    analyzed.confirmAction.refinedPrompt,
    /PHASE 5 CONFIRMED CHRONOLOGICAL SEGMENTS/,
  );

  // 3. Deterministic compilation via compileOutlinePhase6FromBundle for a new Outline and validation through captureReviewProposal
  const p3 = parseOutlinePhase3ChapterContents(`
<aura_phase3_chapter_contents>
{
  "unitId": "unit-mech",
  "unitTitle": "Mechanics & Motion",
  "summary": ["Confirmed Chapter 1 contents"],
  "chapters": [
    {
      "id": "ch-kin",
      "chapter": "Kinematics in One Dimension",
      "description": "Students explore one-dimensional motion by distinguishing scalar and vector quantities and modeling velocity and acceleration. They interpret motion graphs to reason about displacement and rate of change.",
      "objectives": [
        "Identify scalar and vector quantities including position, distance, and displacement.",
        "Explain the conceptual difference between average speed and average velocity.",
        "Analyze position-time and velocity-time graphs to determine velocity and acceleration.",
        "Evaluate multi-stage motion scenarios under constant acceleration using kinematic equations."
      ],
      "prerequisites": [
        "I know how to plot linear relationships and compute slope on a Cartesian coordinate plane.",
        "I know how to rearrange and solve single-variable algebraic equations.",
        "I know the SI base units for length and time."
      ],
      "topics": [
        {
          "id": "tp-pos",
          "title": "Position, Displacement, and Average Velocity",
          "sourceType": "textbook",
          "coordinates": ["file1:12"]
        }
      ]
    }
  ]
}
</aura_phase3_chapter_contents>`);

  const p4 = parseOutlinePhase4Mapping(`
<aura_phase4_mapping>
{
  "unitId": "unit-mech",
  "unitTitle": "Mechanics & Motion",
  "summary": ["Mapped headers with 5-part Teacher Guide"],
  "chapters": [
    {
      "id": "ch-kin",
      "chapter": "Kinematics in One Dimension",
      "topics": [
        {
          "id": "tp-pos",
          "title": "Position, Displacement, and Average Velocity",
          "headers": [
            {
              "id": "file1:12",
              "title": "Scalar Distance vs. Vector Displacement",
              "sourceType": "textbook",
              "coordinates": ["file1:12"],
              "content": "Distance d is the total path length traveled, whereas displacement \\\\Delta x = x_f - x_i is the straight-line change in position.",
              "comment": "1. Concept: Distance measures total ground covered; displacement measures net change in position.\\n\\n2. Physical Analogy: A 400 m track lap gives 400 m distance but 0 m displacement.\\n\\n3. Concrete Examples: Walking 3 m east and 4 m west.\\n\\n4. Identification Trick: Check whether direction matters.\\n\\n5. Step-by-Step Walkthrough: Subtract initial position from final position."
            }
          ]
        }
      ]
    }
  ]
}
</aura_phase4_mapping>`);

  const p5 = parseOutlinePhase5Segmentation(`
<aura_phase5_segmentation>
{
  "unitId": "unit-mech",
  "unitTitle": "Mechanics & Motion",
  "summary": ["Sliced Topic 1.1 into 2 chronological scenes"],
  "chapters": [
    {
      "id": "ch-kin",
      "chapter": "Kinematics in One Dimension",
      "topics": [
        {
          "id": "tp-pos",
          "title": "Position, Displacement, and Average Velocity",
          "segments": [
            {
              "id": "seg-1",
              "title": "Scene 1: Distance vs. Displacement Intuition",
              "sourceHeaderIds": ["file1:12"],
              "content": "• Distance (d): Scalar path length\\n• Displacement (\\\\Delta x = x_f - x_i): Vector change in position",
              "comment": "Use the 400 m running track analogy to show why a full lap yields zero net displacement."
            },
            {
              "id": "seg-2",
              "title": "Scene 2: Average Speed vs. Average Velocity",
              "sourceHeaderIds": ["file1:12"],
              "content": "• Average speed: v_{avg} = d / \\\\Delta t\\n• Average velocity: \\\\vec{v}_{avg} = \\\\Delta x / \\\\Delta t",
              "comment": "Walk through a round-trip numerical example and highlight the sign of average velocity."
            }
          ]
        }
      ]
    }
  ]
}
</aura_phase5_segmentation>`);

  const compiledNew = compileOutlinePhase6FromBundle(
    {
      domainTitle: 'Mechanics & Motion',
      phase3Report: p3,
      phase4Report: p4,
      phase5Report: p5,
    },
    [],
  );
  assert.ok(compiledNew);
  assert.equal(compiledNew.after.length, 1);
  assert.equal(compiledNew.after[0].unit, 'Mechanics & Motion');
  assert.equal(compiledNew.after[0].chapters[0].chapter, 'Kinematics in One Dimension');
  assert.equal(compiledNew.after[0].chapters[0].objectives.length, 4);
  assert.equal(compiledNew.after[0].chapters[0].prerequisites.length, 3);
  assert.equal(compiledNew.after[0].chapters[0].topics[0].data.length, 1);
  assert.equal(compiledNew.after[0].chapters[0].topics[0].data[0].coordinates.fileId, 'file1');
  assert.equal(compiledNew.after[0].chapters[0].topics[0].data[0].coordinates.position, 12);
  assert.match(
    compiledNew.after[0].chapters[0].topics[0].data[0].comment,
    /Distance measures total ground covered/,
    'Phase 4 Teacher Guide is compiled to topic.data[].comment',
  );
  assert.equal(compiledNew.after[0].chapters[0].topics[0].segments.length, 2);
  assert.equal(
    compiledNew.after[0].chapters[0].topics[0].segments[0].comment,
    'Use the 400 m running track analogy to show why a full lap yields zero net displacement.',
    'Phase 5 Teacher Speaking Script is compiled to topic.segments[].comment',
  );

  // Must pass full captureReviewProposal lifecycle validation for new Outline (before = [])
  const capturedNew = captureReviewProposal({
    proposalId: 'prop-new-outline',
    targetId: '11111111-2222-4333-8444-555555555555',
    revision: '0123456789abcdef0123456789abcdef',
    stage: 'Outline',
    chapter: 'Physics',
    context: {
      className: 'Grade 10',
      subject: 'Physics',
      chapter: 'Physics',
      segments: [],
    },
    before: [],
    after: compiledNew.after,
    report: compiledNew.report,
  });
  assert.equal(capturedNew.after.length, 1);

  // 4. Deterministic compilation onto an existing Outline with multiple units and existing permanent IDs (including a removed tail segment)
  const existingOutline = [
    {
      id: 'unit-mech',
      index_id: 1,
      unit: 'Mechanics & Motion',
      chapters: [
        {
          id: 'ch-kin',
          index_id: 1,
          chapter: 'Kinematics in One Dimension',
          description: 'Old description.',
          objectives: [
            'Identify position.',
            'Explain speed.',
            'Analyze graphs.',
            'Evaluate motion.',
          ],
          prerequisites: [
            'I know basic math.',
            'I know units.',
            'I know graphs.',
          ],
          topics: [
            {
              id: 'tp-pos',
              index_id: 1,
              title: 'Position, Displacement, and Average Velocity',
              data: [],
              segments: [
                {
                  id: 'seg-existing-1',
                  index_id: 1,
                  title: 'Old Scene 1',
                  content: 'Old content 1',
                  comment: 'Old comment 1',
                  images: { content: [], question: [] },
                },
                {
                  id: 'seg-existing-2',
                  index_id: 2,
                  title: 'Old Scene 2',
                  content: 'Old content 2',
                  comment: 'Old comment 2',
                  images: { content: [], question: [] },
                },
                {
                  id: 'seg-existing-3-removed',
                  index_id: 3,
                  title: 'Old Scene 3',
                  content: 'Old content 3',
                  comment: 'Old comment 3',
                  images: { content: [], question: [] },
                },
              ],
            },
          ],
        },
      ],
    },
    {
      id: 'unit-waves',
      index_id: 2,
      unit: 'Waves & Optics',
      chapters: [
        {
          id: 'ch-waves-1',
          index_id: 1,
          chapter: 'Wave Properties',
          description: 'Students explore transverse and longitudinal wave motion and wave speed.',
          objectives: [
            'Identify amplitude, wavelength, frequency, and period.',
            'Explain the difference between transverse and longitudinal waves.',
            'Analyze wave speed using the wave equation.',
            'Evaluate wave behavior across boundaries.',
          ],
          prerequisites: [
            'I know how oscillations repeat over time.',
            'I know the SI units for distance, time, and frequency.',
            'I know how to read periodic graphs.',
          ],
          topics: [],
        },
      ],
    },
  ];

  const compiledExisting = compileOutlinePhase6FromBundle(
    {
      domainTitle: 'Mechanics & Motion',
      phase3Report: p3,
      phase4Report: p4,
      phase5Report: p5,
    },
    existingOutline,
  );
  assert.ok(compiledExisting);
  assert.equal(compiledExisting.after.length, 2);
  assert.equal(compiledExisting.after[0].id, 'unit-mech');
  assert.equal(compiledExisting.after[1].id, 'unit-waves');
  assert.equal(compiledExisting.after[0].chapters[0].id, 'ch-kin');
  assert.equal(compiledExisting.after[0].chapters[0].topics[0].id, 'tp-pos');
  assert.equal(compiledExisting.after[0].chapters[0].topics[0].segments[0].id, 'seg-existing-1');
  assert.equal(compiledExisting.after[0].chapters[0].topics[0].segments[1].id, 'seg-existing-2');

  const capturedExisting = captureReviewProposal({
    proposalId: 'prop-existing-outline',
    targetId: '11111111-2222-4333-8444-555555555555',
    revision: '0123456789abcdef0123456789abcdef',
    stage: 'Outline',
    chapter: 'Physics',
    context: {
      className: 'Grade 10',
      subject: 'Physics',
      chapter: 'Physics',
      segments: [],
    },
    before: existingOutline,
    after: compiledExisting.after,
    report: compiledExisting.report,
  });
  assert.equal(capturedExisting.after.length, 2);
});

test('Phase 2A subdomains without an id are numbered, never given the id of the existing chapter they draw on', () => {
  const report = parseOutlinePhase2ASubdomains(
    `<aura_phase2a_subdomains>${JSON.stringify({
      domainTitle: 'Mechanics',
      subdomains: [
        { title: 'Describing motion', existingChapterId: 'ch_kin', existingChapterTitle: 'Ch 1.1 "Kinematics"' },
        { title: 'Vectors in motion', existingChapterId: 'ch_kin' },
      ],
    })}</aura_phase2a_subdomains>`,
  );
  assert.deepEqual(
    report.subdomains.map(subdomain => [subdomain.id, subdomain.existingChapterId, subdomain.existingChapterTitle]),
    [['subdomain-1', 'ch_kin', 'Ch 1.1 "Kinematics"'], ['subdomain-2', 'ch_kin', undefined]],
  );
});

test('the Phase 2B context lists the sections under each Phase 2A Section, so the user can choose them as chapters', () => {
  const phase2aReport = parseOutlinePhase2ASubdomains(
    `<aura_phase2a_subdomains>${JSON.stringify({
      domainTitle: 'Mechanics',
      subdomains: [
        {
          id: 'subdomain-1',
          title: 'Describing motion',
          rationale: 'Motion comes before forces.',
          sections: [{ title: ' Speed and velocity ', items: [' Average speed ', ''] }, { title: 'Acceleration' }, { title: '  ' }],
        },
        { id: 'subdomain-2', title: 'Forces', rationale: 'Why things move.' },
      ],
    })}</aura_phase2a_subdomains>`,
  );
  const { focusedDomainSummary } = buildFocusedOutlinePhaseContext([{ role: 'assistant', text: 'Phase 2A', phase2aReport }], null, []);
  assert.match(focusedDomainSummary, /PHASE 2A CONFIRMED SECTIONS \("Mechanics"\)/);
  const [first, second] = focusedDomainSummary.split('\n').filter(line => line.includes('• Section'));
  assert.match(first, /• Section 1: "Describing motion" — Motion comes before forces\. \| Sections listed under it: Speed and velocity \(Average speed\); Acceleration$/);
  assert.equal(second, '  • Section 2: "Forces" — Why things move.');
});

test('after the Phase 2B report, choosing sections as chapters, naming the Unit, or reordering Chapters redrafts Phase 2B', () => {
  for (const refinement of [
    'Convert the sections to chapters',
    'Map the subsections to chapters',
    'I want the subsections to be chapters',
    'Make the subsections chapters',
    'Each section should be its own chapter',
    'Turn each subdomain into a chapter',
    'One chapter per section, please',
    'The unit should be called Forces and Motion',
    'Chapter 2 should be called Why Things Move',
    'Name the unit Forces and Motion',
    'Call it Forces and Motion',
    'Name it Forces and Motion',
    "I'd like it called Forces and Motion",
    'Unit name: Forces and Motion',
    'Move chapter 3 before chapter 2',
    'Put Energy before Momentum',
    'Move the Energy chapter to the end',
    'Chapter 3 should come before chapter 2',
    'Switch chapters 2 and 3',
  ]) {
    assert.equal(isOutlinePhaseRefinementRequest(refinement, '3'), true, refinement);
  }
  for (const acceptanceOrNavigation of [
    "Let's call it a day",
    'Call it good, thanks',
    'The unit title is fine',
    'The chapter called Kinematics looks good',
    'Accept as is',
    'Keep the sections as they are',
    'Use the domains as chapters',
    'Move to chapter contents',
    'Move onto the chapters',
    'Move forward to chapter contents',
    "Let's move on to the chapter contents",
    'Put it into Phase 3',
    'Put together the chapters',
  ]) {
    assert.equal(isOutlinePhaseRefinementRequest(acceptanceOrNavigation, '3'), false, acceptanceOrNavigation);
  }
});

// Minimal outline phase reports for tying Unit titles to their Phase 1 Domains.
const outlineTag = (tag, report) => `<${tag}>${JSON.stringify(report)}</${tag}>`;
const lineagePhase1Domains = () =>
  parseOutlinePhase1Domains(
    outlineTag('aura_phase1_domains', {
      domains: [
        { id: 'dom-1', title: 'Motion' },
        { id: 'dom-2', title: 'Mechanics' },
        { id: 'dom-3', title: 'Waves' },
      ],
    }),
  );
const lineagePhase2A = (domainId, domainTitle) =>
  parseOutlinePhase2ASubdomains(
    outlineTag('aura_phase2a_subdomains', {
      domainId,
      domainTitle,
      subdomains: [{ id: 'subdomain-1', title: `${domainTitle} basics` }],
    }),
  );
const lineageChapters = (unitTitle, topic) => [
  { id: 'chapter-1', chapter: `${unitTitle} I`, ...(topic ? { topics: [{ id: 'topic-1', title: 'Topic 1', ...topic }] } : {}) },
];
const lineagePhase2B = (unitTitle, chapterUnitTitle = unitTitle) =>
  parseOutlinePhase2BStructure(
    outlineTag('aura_phase2b_structure', { unitId: 'unit-1', unitTitle, chapters: lineageChapters(chapterUnitTitle) }),
  );
const lineagePhase3 = unitTitle =>
  parseOutlinePhase3ChapterContents(
    outlineTag('aura_phase3_chapter_contents', { unitId: 'unit-1', unitTitle, chapters: lineageChapters(unitTitle, {}) }),
  );
const lineagePhase4 = unitTitle =>
  parseOutlinePhase4Mapping(
    outlineTag('aura_phase4_mapping', {
      unitId: 'unit-1',
      unitTitle,
      chapters: lineageChapters(unitTitle, {
        headers: [{ id: 'file_1:1', title: 'Header', content: 'Content', comment: 'Comment' }],
      }),
    }),
  );
const lineagePhase5 = unitTitle =>
  parseOutlinePhase5Segmentation(
    outlineTag('aura_phase5_segmentation', {
      unitId: 'unit-1',
      unitTitle,
      chapters: lineageChapters(unitTitle, {
        segments: [{ id: 'segment-1', title: 'Scene', content: 'Screen', comment: 'Script' }],
      }),
    }),
  );
const assistantReport = fields => ({ role: 'assistant', text: 'Outline report', ...fields });
const userTurn = text => ({ role: 'user', text });

test('a Unit title the user chose in Phase 2B stays with its Phase 1 Domain, not the Domain whose title it contains', () => {
  const history = [
    assistantReport({ phase1Domains: lineagePhase1Domains() }),
    userTurn('Proceed with "Mechanics" into Phase 2A (Finding Domain Scope).'),
    assistantReport({ phase2aReport: lineagePhase2A('dom-2', 'Mechanics') }),
    userTurn('Confirmed Sections for "Mechanics". Proceed to Phase 2B.'),
    assistantReport({ phase2bReport: lineagePhase2B('Mechanics') }),
    userTurn('Call the unit Forces and Motion'),
    assistantReport({ phase2bReport: lineagePhase2B('Forces and Motion') }),
  ];
  const domains = extractAvailablePhase1Domains(history);
  const domainTitled = title => domains.find(d => d.title === title);

  // After a reload the Domain lock is gone, and the latest report names only the chosen Unit title.
  const restored = buildFocusedOutlinePhaseContext(history, null, domains);
  assert.equal(restored.domain?.title, 'Mechanics');
  assert.equal(restored.focusedDomainTitle, 'Forces and Motion');
  assert.match(restored.focusedDomainSummary, /PHASE 2A CONFIRMED SECTIONS \("Mechanics"\)/);
  assert.match(restored.focusedDomainSummary, /Unit "Forces and Motion"/);
  const confirmStructure =
    'Confirmed Course Structure for Unit "Forces and Motion" (Forces and Motion I). Proceed to Phase 3: Chapter Pedagogical Contents.';
  const restoredStatus = { focusedDomainTitle: restored.focusedDomainTitle, latestUserPrompt: confirmStructure };
  assert.equal(hasCompletedOutlinePhase2A(history, true, restoredStatus), true);
  assert.equal(hasCompletedOutlinePhase2B(history, true, restoredStatus), true);
  assert.equal(buildFocusedOutlinePhaseContext(history, domainTitled('Mechanics'), domains).focusedDomainTitle, 'Forces and Motion');

  // "Motion" appears in the chosen title but is another Domain, which has no Sections or course structure yet.
  const motion = buildFocusedOutlinePhaseContext(history, domainTitled('Motion'), domains);
  assert.equal(motion.focusedDomainTitle, 'Motion');
  assert.doesNotMatch(motion.focusedDomainSummary ?? '', /PHASE 2A|PHASE 2B/);
  assert.equal(hasCompletedOutlinePhase2B(history, true, { focusedDomainTitle: 'Motion' }), false);

  // Naming the chosen title selects its Domain, and "Motion" inside it does not count as naming "Motion".
  assert.equal(resolvePhase1DomainMatch('Work on Forces and Motion', domains, history).domain?.title, 'Mechanics');
  assert.equal(resolvePhase1DomainMatch('Proceed with "Forces and Motion" into Phase 2A', domains, history).domain?.title, 'Mechanics');
  assert.equal(resolvePhase1DomainMatch('Work on Motion', domains, history).domain?.title, 'Motion');

  // Phases 3-5 keep the chosen title and still count as the Domain's progress.
  const fullHistory = [
    ...history,
    userTurn(confirmStructure),
    assistantReport({ phase3Report: lineagePhase3('Forces and Motion') }),
    userTurn('Confirmed Chapter Pedagogical Contents for Unit "Forces and Motion". Proceed to Phase 4.'),
    assistantReport({ phase4Report: lineagePhase4('Forces and Motion') }),
    userTurn('Confirmed Content Mapping for Unit "Forces and Motion". Proceed to Phase 5.'),
    assistantReport({ phase5Report: lineagePhase5('Forces and Motion') }),
  ];
  for (const hasCompleted of [hasCompletedOutlinePhase3, hasCompletedOutlinePhase4, hasCompletedOutlinePhase5]) {
    assert.equal(hasCompleted(fullHistory, true, { focusedDomainTitle: 'Mechanics' }), true, hasCompleted.name);
    assert.equal(hasCompleted(fullHistory, true, { focusedDomainTitle: 'Motion' }), false, hasCompleted.name);
  }
  for (const target of [undefined, 'Mechanics', 'Forces and Motion']) {
    const reports = extractFocusedDomainPhaseReports(fullHistory, target);
    assert.equal(reports.phase1Domain?.title, 'Mechanics', target);
    assert.equal(reports.phase2aReport?.domainTitle, 'Mechanics', target);
    assert.equal(reports.phase5Report?.unitTitle, 'Forces and Motion', target);
  }

  // Phase 6 compiles the chosen title into the Domain's existing Unit, never into "Motion"; a matching Unit ID wins.
  const reports = extractFocusedDomainPhaseReports(fullHistory, 'Mechanics');
  const byTitle = compileOutlinePhase6FromBundle(reports, [
    { id: 'unit-motion', unit: 'Motion', chapters: [] },
    { id: 'unit-mechanics', unit: 'Unit 2: Mechanics', chapters: [] },
  ]);
  assert.deepEqual(
    byTitle.after.map(u => [u.id, u.unit]),
    [
      ['unit-motion', 'Motion'],
      ['unit-mechanics', 'Forces and Motion'],
    ],
  );
  const byId = compileOutlinePhase6FromBundle(reports, [
    { id: 'unit-mechanics', unit: 'Mechanics', chapters: [] },
    { id: 'unit-1', unit: 'Earlier title', chapters: [] },
  ]);
  assert.deepEqual(
    byId.after.map(u => [u.id, u.unit]),
    [
      ['unit-mechanics', 'Mechanics'],
      ['unit-1', 'Forces and Motion'],
    ],
  );

  // The full digest of the selected Unit follows its ID rather than the first Unit whose title overlaps.
  const digest = summarizeActiveTargetFromChapter({
    stage: 'Outline',
    outlineUnits: [
      { id: 'unit-motion', title: 'Motion', chapters: [] },
      { id: 'unit-mechanics', title: 'Mechanics', chapters: [] },
    ],
    focusedUnitId: 'unit-mechanics',
    focusedUnitTitle: 'Forces and Motion',
  });
  assert.match(digest, /SELECTED UNIT\/DOMAIN: "Mechanics" ===/);

  const phase3Prompt = buildOutlineAnalysisPrompt({
    stage: 'Outline',
    currentSummary: digest,
    outlineSourceStatus: {
      hasExistingOutline: true,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['IGCSE_Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Coursebook_Marked.md'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2ACompleted: true,
      phase2BCompleted: true,
      phase3Completed: false,
      focusedDomainTitle: 'Forces and Motion',
    },
  });
  assert.match(phase3Prompt, /ACTIVE PHASE 3 EXECUTION/);
  assert.match(phase3Prompt, /Unit Title: The Unit keeps the title confirmed in Phase 2/);
});

test('Unit titles stay with their Domains across sequential Domains, a return to an earlier Domain, and ambiguous titles', () => {
  const phase1Domains = lineagePhase1Domains();
  const history = [
    assistantReport({ phase1Domains }),
    assistantReport({ phase2aReport: lineagePhase2A('dom-2', 'Mechanics') }),
    assistantReport({ phase2bReport: lineagePhase2B('Forces and Motion') }),
    assistantReport({ phase3Report: lineagePhase3('Forces and Motion') }),
    assistantReport({ phase2aReport: lineagePhase2A('dom-3', 'Waves') }),
    assistantReport({ phase2bReport: lineagePhase2B('Sound and Light') }),
    // Back in Mechanics: its Unit continues under its title, and a redraft extending that title stays with it.
    assistantReport({ phase4Report: lineagePhase4('Forces and Motion') }),
    assistantReport({ phase2bReport: lineagePhase2B('Forces and Motion Revisited') }),
  ];
  assert.deepEqual(Object.fromEntries(buildOutlineDomainLineage(history)), {
    motion: 'motion',
    mechanics: 'mechanics',
    waves: 'waves',
    'forces and motion': 'mechanics',
    'sound and light': 'waves',
    'forces and motion revisited': 'mechanics',
  });

  const domains = extractAvailablePhase1Domains(history);
  const waves = buildFocusedOutlinePhaseContext(history, domains.find(d => d.title === 'Waves'), domains);
  assert.equal(waves.focusedDomainTitle, 'Sound and Light');
  assert.doesNotMatch(waves.focusedDomainSummary, /Forces and Motion/);
  const mechanics = extractFocusedDomainPhaseReports(history, 'Mechanics');
  assert.equal(mechanics.phase2aReport?.domainTitle, 'Mechanics');
  assert.equal(mechanics.phase2bReport?.unitTitle, 'Forces and Motion Revisited');
  assert.equal(mechanics.phase4Report?.unitTitle, 'Forces and Motion');

  // A new title overlapping two other started Domains stays with the Domain of the latest Phase 2A.
  const ambiguous = buildOutlineDomainLineage([
    assistantReport({ phase1Domains }),
    assistantReport({ phase2aReport: lineagePhase2A('dom-2', 'Mechanics') }),
    assistantReport({ phase2aReport: lineagePhase2A('dom-3', 'Waves') }),
    assistantReport({ phase2aReport: lineagePhase2A('dom-1', 'Motion') }),
    assistantReport({ phase2bReport: lineagePhase2B('Mechanics of Waves') }),
  ]);
  assert.equal(ambiguous.get('mechanics of waves'), 'motion');

  // A Domain worked on first does not claim a later Unit title that merely contains its title.
  const motionFirst = [
    assistantReport({ phase1Domains }),
    assistantReport({ phase2aReport: lineagePhase2A('dom-1', 'Motion') }),
    assistantReport({ phase2bReport: lineagePhase2B('Motion') }),
    assistantReport({ phase3Report: lineagePhase3('Motion') }),
    assistantReport({ phase2aReport: lineagePhase2A('dom-2', 'Mechanics') }),
    assistantReport({ phase2bReport: lineagePhase2B('Forces and Motion') }),
  ];
  assert.equal(buildOutlineDomainLineage(motionFirst).get('forces and motion'), 'mechanics');
  const motionFirstDomains = extractAvailablePhase1Domains(motionFirst);
  assert.equal(buildFocusedOutlinePhaseContext(motionFirst, null, motionFirstDomains).domain?.title, 'Mechanics');
  const motionContext = buildFocusedOutlinePhaseContext(
    motionFirst,
    motionFirstDomains.find(d => d.title === 'Motion'),
    motionFirstDomains,
  );
  assert.equal(motionContext.focusedDomainTitle, 'Motion');
  assert.equal(resolvePhase1DomainMatch('Work on Forces and Motion', motionFirstDomains, motionFirst).domain?.title, 'Mechanics');

  // Renaming a Unit after returning to its Domain keeps it there, because that Domain already holds its Chapters.
  const renamedOnReturn = buildOutlineDomainLineage([
    assistantReport({ phase1Domains }),
    assistantReport({ phase2aReport: lineagePhase2A('dom-2', 'Mechanics') }),
    assistantReport({ phase2bReport: lineagePhase2B('Mechanics') }),
    assistantReport({ phase2aReport: lineagePhase2A('dom-1', 'Motion') }),
    assistantReport({ phase2bReport: lineagePhase2B('Motion') }),
    assistantReport({ phase2bReport: lineagePhase2B('Forces and Motion', 'Mechanics') }),
  ]);
  assert.equal(renamedOnReturn.get('forces and motion'), 'mechanics');

  // Before any Phase 2A there is no Domain to tie a title to, so plain title matching applies.
  assert.equal(
    buildOutlineDomainLineage([assistantReport({ phase1Domains }), assistantReport({ phase2bReport: lineagePhase2B('Forces and Motion') })]),
    null,
  );

  // Strict Phase 6 Lock in parseAnalyzedChatReply: even if the LLM emits <aura_action>{"intent":"confirm_generation"}</aura_action>
  // without a phase XML tag while any of phase1Completed..phase5Completed is false, parseAnalyzedChatReply downgrades it to conversation.
  for (const incompleteStatus of [
    { phase1Completed: true, phase2ACompleted: true, phase2BCompleted: false, phase3Completed: false, phase4Completed: false, phase5Completed: false },
    { phase1Completed: true, phase2ACompleted: true, phase2BCompleted: true, phase3Completed: false, phase4Completed: false, phase5Completed: false },
    { phase1Completed: true, phase2ACompleted: true, phase2BCompleted: true, phase3Completed: true, phase4Completed: false, phase5Completed: false },
    { phase1Completed: true, phase2ACompleted: true, phase2BCompleted: true, phase3Completed: true, phase4Completed: true, phase5Completed: false },
  ]) {
    const lockedSnapshot = buildRequestTargetSnapshot({
      stage: 'Outline',
      className: 'Grade 10',
      subjectName: 'Physics',
      targetId: '11111111-1111-4111-8111-111111111111',
      existingItemCount: 1,
      outlineSourceStatus: {
        hasExistingOutline: true,
        hasUploadedSyllabus: true,
        uploadedSyllabusNames: ['Syllabus.pdf'],
        markedDocCount: 1,
        markedDocNames: ['Textbook.md'],
        sourceDocCount: 0,
        sourceDocNames: [],
        sourceDocApproved: false,
        ...incompleteStatus,
        focusedDomainTitle: 'Mechanics',
      },
    });
    const prematurePhase6Reply = parseAnalyzedChatReply({
      rawReply: [
        'Here is a summary of your curriculum so far.',
        '<aura_action>{"intent":"confirm_generation","summary":"Compile Outline","refinedPrompt":"Compile Outline"}</aura_action>',
      ].join('\n'),
      userPrompt: 'Looks good, what is next?',
      snapshot: lockedSnapshot,
    });
    assert.equal(
      prematurePhase6Reply.intent,
      'conversation',
      `confirm_generation must be blocked when phase5Completed is false (${JSON.stringify(incompleteStatus)})`,
    );
    assert.equal(prematurePhase6Reply.confirmAction, undefined);
  }
});

test('Outline Phase 1 modular prompt architecture: catalogue, deterministic router, 7-block Evidence-First prompts, <aura_message_bubble> parser, and in-place edits', () => {
  // 1. Prompt Catalogue has all 4 Phase 1 modules registered
  const p1Entries = getPhase1PromptCatalogueEntries();
  assert.equal(p1Entries.length, 4);
  assert.ok(OUTLINE_PROMPT_CATALOGUE.length >= 12, 'catalogue includes Phase 1, Phase 2, and SurgicalMode entries');
  assert.ok(getOutlinePromptCatalogueEntry('PhasesMode/Input/Empty/Phase1_Prompt'));
  assert.ok(getOutlinePromptCatalogueEntry('PhasesMode/Input/Existing/Phase1_Prompt'));
  assert.ok(getOutlinePromptCatalogueEntry('PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt'));
  assert.ok(getOutlinePromptCatalogueEntry('PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt'));
  assert.equal(resolveOutlinePromptRoute, resolveOutlinePhase1Route);

  // 2. Deterministic Router (`resolveOutlinePhase1Route`)
  const gateRoute = resolveOutlinePhase1Route('Start Phase 1', {
    hasUploadedSyllabus: false,
    hasApprovedTextbook: true,
    hasExistingOutline: false,
    activePhase: 1,
    hasPhase1Domains: false,
    phase1Completed: false,
  });
  assert.equal(gateRoute.routeType, 'precondition_gate');

  const emptyInputRoute = resolveOutlinePhase1Route('Start Phase 1', {
    hasUploadedSyllabus: true,
    hasApprovedTextbook: true,
    hasExistingOutline: false,
    activePhase: 1,
    hasPhase1Domains: false,
    phase1Completed: false,
  });
  assert.equal(emptyInputRoute.routeType, 'input_empty');
  assert.equal(emptyInputRoute.promptId, 'PhasesMode/Input/Empty/Phase1_Prompt');

  const existingInputRoute = resolveOutlinePhase1Route('Audit our outline', {
    hasUploadedSyllabus: true,
    hasApprovedTextbook: true,
    hasExistingOutline: true,
    activePhase: 1,
    hasPhase1Domains: false,
    phase1Completed: false,
  });
  assert.equal(existingInputRoute.routeType, 'input_existing');
  assert.equal(existingInputRoute.promptId, 'PhasesMode/Input/Existing/Phase1_Prompt');

  // Polite modal edit requests classify as feedback_edit, never feedback_chat
  const politeModalEditRoute = resolveOutlinePhase1Route(
    "Can we move 'Les salutations' from Out of Scope into Aligned Scope?",
    {
      hasUploadedSyllabus: true,
      hasApprovedTextbook: true,
      hasExistingOutline: false,
      activePhase: 1,
      activeFeedbackPhase: 1,
      hasPhase1Domains: true,
      phase1Completed: true,
    },
  );
  assert.equal(politeModalEditRoute.routeType, 'feedback_edit');
  assert.equal(politeModalEditRoute.promptId, 'PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt');

  // Pure diagnostic inquiry classifies as feedback_chat
  const chatProbeRoute = resolveOutlinePhase1Route(
    'Why is Special Relativity marked as out of scope in Domain 1?',
    {
      hasUploadedSyllabus: true,
      hasApprovedTextbook: true,
      hasExistingOutline: false,
      activePhase: 1,
      activeFeedbackPhase: 1,
      hasPhase1Domains: true,
      phase1Completed: true,
    },
  );
  assert.equal(chatProbeRoute.routeType, 'feedback_chat');
  assert.equal(chatProbeRoute.promptId, 'PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt');

  // LLM Classifier Prompt & Parser (`buildOutlineHandlerPrompt` / `parseOutlineHandlerRoute`)
  const handlerPrompt = buildOutlineHandlerPrompt('Why is Chapter 3 out of scope?', {
    hasUploadedSyllabus: true,
    hasApprovedTextbook: true,
    hasExistingOutline: true,
    activePhase: 1,
    hasPhase1Domains: true,
    phase1Completed: true,
    activeDomainTitle: 'Mechanics',
  });
  assert.match(handlerPrompt, /<aura_outline_route>/);
  const parsedRoute = parseOutlineHandlerRoute(
    '<aura_outline_route>{"reason":"Teacher asked why Chapter 3 is out of scope.","intent":"phase_chat","targetPhase":1,"targetDomainTitle":"Mechanics","routeId":"PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt"}</aura_outline_route>',
  );
  assert.equal(parsedRoute?.intent, 'phase_chat');
  assert.equal(parsedRoute?.routeId, 'PhasesMode/Feedback/PhaseChats/Phase1_Chat_Prompt');

  // 3. 7-Block Prompt Anatomy & Evidence-First Key Ordering
  const emptyPrompt = buildPhase1EmptyPrompt({
    targetSnapshot: {
      stage: 'Outline',
      className: 'Grade 9',
      subjectName: 'Physics',
      outlineSourceStatus: {
        hasExistingOutline: false,
        hasUploadedSyllabus: true,
        uploadedSyllabusNames: ['Physics_Syllabus.pdf'],
        markedDocCount: 1,
        markedDocNames: ['Physics_Book.md'],
        sourceDocCount: 0,
        sourceDocNames: [],
        sourceDocApproved: false,
        phase1Completed: false,
      },
    },
  });
  for (let b = 1; b <= 7; b++) {
    assert.match(emptyPrompt, new RegExp(`\\[BLOCK ${b}:`));
  }
  const editPromptText = buildPhase1EditPrompt({
    userPrompt: 'Move Relativity into Aligned Scope',
    focusedDomainId: 'dom-mech',
    focusedDomainTitle: 'Mechanics',
  });
  const chatPromptText = buildPhase1ChatPrompt({
    userPrompt: 'Why is Relativity out of scope?',
    focusedDomainId: 'dom-mech',
    focusedDomainTitle: 'Mechanics',
  });
  for (let b = 1; b <= 7; b++) {
    assert.match(editPromptText, new RegExp(`\\[BLOCK ${b}:`), `editPrompt block ${b}`);
    assert.match(chatPromptText, new RegExp(`\\[BLOCK ${b}:`), `chatPrompt block ${b}`);
  }
  assert.match(chatPromptText, /Do not emit `<aura_phase1_domains>`/);

  // `getStageAnalysisPrompt` during Phase 1 strips out conflicting Phase 6 `confirm_generation` / `proposal.breakdown` wrapper instructions
  const p1TargetSnapshot = {
    stage: 'Outline',
    className: 'Grade 9',
    subjectName: 'Physics',
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Book.md'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: false,
    },
  };
  assert.equal(isOutlinePhase1Active(p1TargetSnapshot), true);
  const fullWrappedStagePrompt = getStageAnalysisPrompt('Outline', p1TargetSnapshot);
  assert.doesNotMatch(fullWrappedStagePrompt, /CRITICAL RULE FOR proposal\.breakdown AND proposal\.approach/);
  assert.match(fullWrappedStagePrompt, /keep `<aura_action>` set to `\{"intent":"conversation"\}` throughout Phase 1/);

  // Evidence-First key ordering inside scope items: coordinates & summary precede action; alignedScope precedes stats
  const schemaBlock = emptyPrompt.match(/^\s*<aura_phase1_domains>\n([\s\S]*?)^\s*<\/aura_phase1_domains>/m)?.[1] ?? '';
  assert.ok(schemaBlock.indexOf('"coordinates"') < schemaBlock.indexOf('"action"'));
  assert.ok(schemaBlock.indexOf('"summary": "') < schemaBlock.indexOf('"action"'));
  assert.ok(schemaBlock.indexOf('"alignedScope"') < schemaBlock.indexOf('"stats"'));
  // Zero cross-phase leakage in Phase 1 prompt
  assert.doesNotMatch(
    buildOutlineAnalysisPrompt({
      stage: 'Outline',
      outlineSourceStatus: {
        hasExistingOutline: false,
        hasUploadedSyllabus: true,
        uploadedSyllabusNames: ['Physics_Syllabus.pdf'],
        markedDocCount: 1,
        markedDocNames: ['Physics_Book.md'],
        sourceDocCount: 0,
        sourceDocNames: [],
        sourceDocApproved: false,
        phase1Completed: false,
      },
    }),
    /STEP-BY-STEP PROPOSAL BREAKDOWN & APPROACH REQUIREMENTS FOR OUTLINE/,
  );

  // 4. Dual-Envelope `<aura_message_bubble>` parsing & deterministic fallback in `parseAnalyzedChatReply`
  const phase1Snapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 9',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Book.md'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: false,
    },
  });
  const dualEnvelopeReply = parseAnalyzedChatReply({
    rawReply: [
      '<aura_message_bubble>{"phase":1,"mode":"input_empty","status":"awaiting_review","heading":"Phase 1: Domain Alignment & Gap Summary","overview":"Aligned the Grade 9 Physics syllabus with the textbook.","highlights":[{"label":"Domain 1: Mechanics","summary":"1 aligned subdomain, 1 missing gap."}],"nextActionPrompt":"Click a Domain Card below to inspect its report."}</aura_message_bubble>',
      '<aura_phase1_domains>{"domains":[{"id":"dom-mech","isExistingUnit":false,"title":"Mechanics","summary":["Kinematics is aligned."],"alignedScope":[{"title":"Kinematics","coordinates":["file-1:4"],"path":["Mechanics","Aligned"],"summary":"Covers motion.","reason":"Matched.","description":"Aligned."}],"missingScope":[{"title":"Momentum","path":["Mechanics","Missing"],"summary":"Covers collisions.","reason":"Absent from book.","description":"Missing."}],"outOfScope":[{"title":"Relativity","path":["units",0,"chapters",9],"summary":"Covers high-speed motion.","reason":"Not in syllabus.","description":"Drift."}],"warnings":[]}]}</aura_phase1_domains>',
      '<aura_action>{"intent":"conversation"}</aura_action>',
    ].join('\n'),
    userPrompt: 'Start Phase 1',
    snapshot: phase1Snapshot,
  });
  assert.match(dualEnvelopeReply.text, /### Phase 1: Domain Alignment & Gap Summary/);
  assert.match(dualEnvelopeReply.text, /- \*\*Domain 1: Mechanics\*\*: 1 aligned subdomain, 1 missing gap\./);
  assert.doesNotMatch(dualEnvelopeReply.text, /<aura_message_bubble>|<aura_phase1_domains>/);
  // Smart action inference when small model omits `action`
  assert.equal(dualEnvelopeReply.phase1Domains?.[0].alignedScope[0].action, 'aligned');
  assert.equal(dualEnvelopeReply.phase1Domains?.[0].missingScope[0].action, 'synthesize');
  assert.equal(dualEnvelopeReply.phase1Domains?.[0].outOfScope[0].action, 'drift');
  // Deterministic stats rollup when `stats` is omitted
  assert.equal(dualEnvelopeReply.phase1Domains?.[0].stats.aligned, 1);
  assert.equal(dualEnvelopeReply.phase1Domains?.[0].stats.missing, 1);
  assert.equal(dualEnvelopeReply.phase1Domains?.[0].stats.outOfScope, 1);

  // 5. In-Place Phase 1 Edit (`mergeEditedPhase1Domains` & `parseAnalyzedChatReply` partial merge)
  const existingThreeDomains = [
    dualEnvelopeReply.phase1Domains[0],
    {
      id: 'dom-waves',
      isExistingUnit: false,
      title: 'Waves & Optics',
      stats: { aligned: 2, missing: 0, outOfScope: 0, chaptersCount: 0, topicsCount: 2, headersCount: 2, segmentsCount: 0, warningsCount: 0 },
      summary: ['Waves aligned.'],
      alignedScope: [],
      missingScope: [],
      outOfScope: [],
      warnings: [],
    },
  ];
  const editSnapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 9',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Book.md'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: true,
      phase1FeedbackMode: 'edit',
      activePhase1DomainId: 'dom-mech',
      activePhase1DomainTitle: 'Mechanics',
      existingPhase1Domains: existingThreeDomains,
    },
  });
  // Model emits only 1 updated domain with generic id "domain-1" and no <aura_message_bubble>
  const editedReply = parseAnalyzedChatReply({
    rawReply:
      '<aura_phase1_domains>{"domains":[{"id":"domain-1","title":"Mechanics","summary":["Kinematics and Relativity are now aligned."],"alignedScope":[{"title":"Kinematics","action":"aligned","description":"Aligned","reason":"Matched","path":["Mechanics"]},{"title":"Relativity","action":"aligned","description":"Moved from outOfScope","reason":"Teacher requested inclusion","path":["Mechanics"]}],"missingScope":[],"outOfScope":[],"warnings":[]}]}</aura_phase1_domains>\n<aura_action>{"intent":"conversation"}</aura_action>',
    userPrompt: 'Move Relativity into Aligned Scope and drop Momentum',
    snapshot: editSnapshot,
  });
  assert.equal(editedReply.phase1Domains?.length, 2, 'preserves unedited sibling domains');
  assert.equal(editedReply.phase1Domains?.[0].id, 'dom-mech', 'preserves permanent Domain ID in place');
  assert.equal(editedReply.phase1Domains?.[0].stats.aligned, 2, 'recomputes aligned stats from array length');
  assert.equal(editedReply.phase1Domains?.[0].stats.missing, 0, 'recomputes missing stats from array length');
  assert.equal(editedReply.phase1Domains?.[1].id, 'dom-waves', 'keeps Domain 2 untouched');
  assert.match(editedReply.text, /### Phase 1: Updated Domain Alignment & Gap Report/, 'synthesizes deterministic bubble when omitted');

  // 6. `extractAvailablePhase1Domains` updates a renamed Domain in place by its preserved ID instead of creating a duplicate card
  const renamedDomains = mergeEditedPhase1Domains(
    existingThreeDomains,
    [{ ...existingThreeDomains[0], id: 'domain-1', title: 'Classical Mechanics & Forces' }],
    'dom-mech',
    'Mechanics',
  );
  assert.equal(renamedDomains.length, 2);
  assert.equal(renamedDomains[0].id, 'dom-mech');
  assert.equal(renamedDomains[0].title, 'Classical Mechanics & Forces');
  const extractedAfterRename = extractAvailablePhase1Domains([
    { role: 'assistant', text: 'Initial Phase 1', phase1Domains: existingThreeDomains },
    { role: 'assistant', text: 'Renamed Domain 1', phase1Domains: renamedDomains },
  ]);
  assert.equal(extractedAfterRename.length, 2, 'renaming a Phase 1 Domain in place never spawns a 3rd ghost Domain card');
  assert.equal(extractedAfterRename[0].id, 'dom-mech');
  assert.equal(extractedAfterRename[0].title, 'Classical Mechanics & Forces');
  assert.equal(extractedAfterRename[1].id, 'dom-waves');
});

test('Outline Phase 2 modular prompt architecture: catalogue, Options A–E detection & routing, 7-block Evidence-First prompts, <aura_message_bubble> unitsTree, deterministic Option B/C recovery, and multi-unit in-place edits', () => {
  // 1. Prompt Catalogue has all 4 Phase 2 modules registered
  const p2Entries = getPhase2PromptCatalogueEntries();
  assert.equal(p2Entries.length, 4);
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Input/Empty/Phase2_Prompt')?.emitsPhase2StructureTag,
    true,
  );
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt')?.emitsPhase2StructureTag,
    false,
  );

  // 2. Option Mode Detection (`detectPhase2OptionMode`) & Router (`resolveOutlinePhase2Route`)
  assert.equal(
    detectPhase2OptionMode(
      'Approved Domain "Mechanics". Proceed to Phase 2: Course Structure (Units & Chapters) with a suggested Unit & Chapter sequence.',
    ),
    'suggested',
  );
  assert.equal(
    detectPhase2OptionMode(
      'Approved Domain "Mechanics". Proceed to Phase 2: Course Structure (Units & Chapters) and adopt the Domain as the Unit ("Mechanics") and each Subdomain directly 1-to-1 as a Chapter.',
    ),
    'direct',
  );
  assert.equal(
    detectPhase2OptionMode(
      'Approved Domain "Mechanics". Proceed to Phase 2: Course Structure (Units & Chapters) and use the Subdomains as Units and their Sections as Chapters.',
    ),
    'subdomains_sections',
  );
  assert.equal(
    detectPhase2OptionMode('Unit 1: Motion and Forces\nChapter 1: Kinematics\nChapter 2: Dynamics'),
    'custom',
  );

  const optionCRoute = resolveOutlinePhase2Route(
    'Approved Domain "Mechanics". Proceed to Phase 2 and use the Subdomains as Units and their Sections as Chapters.',
    {
      hasExistingOutline: false,
      activePhase: 2,
      hasPhase2UnitsForActiveDomain: false,
      phase1Completed: true,
    },
  );
  assert.equal(optionCRoute.routeType, 'input_empty');
  assert.equal(optionCRoute.promptId, 'PhasesMode/Input/Empty/Phase2_Prompt');
  assert.equal(optionCRoute.optionMode, 'subdomains_sections');

  // Polite modal edit requests in Phase 2 route to Phase2_Edit_Prompt
  const politePhase2Edit = resolveOutlinePhase2Route(
    'Can we merge Chapter 1 and Chapter 2 and rename the unit to Forces and Motion?',
    {
      hasExistingOutline: false,
      activePhase: 2,
      activeFeedbackPhase: 2,
      hasPhase2UnitsForActiveDomain: true,
      phase1Completed: true,
    },
  );
  assert.equal(politePhase2Edit.routeType, 'feedback_edit');
  assert.equal(politePhase2Edit.promptId, 'PhasesMode/Feedback/PhaseEdits/Phase2_Edit_Prompt');

  // Diagnostic questions in Phase 2 route to Phase2_Chat_Prompt
  const phase2ChatRoute = resolveOutlinePhase2Route(
    'Why did you split Subdomain 2 into two chapters and how much textbook material is in Chapter 2?',
    {
      hasExistingOutline: false,
      activePhase: 2,
      activeFeedbackPhase: 2,
      hasPhase2UnitsForActiveDomain: true,
      phase1Completed: true,
    },
  );
  assert.equal(phase2ChatRoute.routeType, 'feedback_chat');
  assert.equal(phase2ChatRoute.promptId, 'PhasesMode/Feedback/PhaseChats/Phase2_Chat_Prompt');

  // 3. 7-Block Prompt Anatomy & Evidence-First Key Ordering across all 4 Phase 2 prompt builders
  const p2EmptyPrompt = buildPhase2EmptyPrompt({
    optionMode: 'suggested',
    focusedUnitTitle: 'Mechanics',
  });
  const p2ExistingPrompt = buildPhase2ExistingPrompt({
    optionMode: 'direct',
    focusedUnitTitle: 'Mechanics',
  });
  const p2EditPrompt = buildPhase2EditPrompt({
    userPrompt: 'Merge Chapter 1 and Chapter 2',
    focusedUnitTitle: 'Mechanics',
  });
  const p2ChatPrompt = buildPhase2ChatPrompt({
    userPrompt: 'Why are these chapters ordered this way?',
    focusedUnitTitle: 'Mechanics',
  });
  for (let b = 1; b <= 7; b++) {
    assert.match(p2EmptyPrompt, new RegExp(`\\[BLOCK ${b}:`), `p2EmptyPrompt block ${b}`);
    assert.match(p2ExistingPrompt, new RegExp(`\\[BLOCK ${b}:`), `p2ExistingPrompt block ${b}`);
    assert.match(p2EditPrompt, new RegExp(`\\[BLOCK ${b}:`), `p2EditPrompt block ${b}`);
    assert.match(p2ChatPrompt, new RegExp(`\\[BLOCK ${b}:`), `p2ChatPrompt block ${b}`);
  }
  assert.match(p2ChatPrompt, /Do not emit `<aura_phase2b_structure>`/);

  // Evidence-First key ordering inside Chapter objects: coordinates, alignedItems, integratedGaps, sections precede summary & rationale; chapters precedes Unit summary
  const p2SchemaBlock =
    p2EmptyPrompt.match(/^\s*<aura_phase2b_structure>\n([\s\S]*?)^\s*<\/aura_phase2b_structure>/m)?.[1] ?? '';
  assert.ok(p2SchemaBlock.indexOf('"coordinates"') < p2SchemaBlock.indexOf('"rationale"'));
  assert.ok(p2SchemaBlock.indexOf('"sections"') < p2SchemaBlock.indexOf('"summary": "'));
  assert.ok(p2SchemaBlock.indexOf('"chapters": [') < p2SchemaBlock.indexOf('"summary": ['));

  // `getStageAnalysisPrompt` during Phase 2 omits conflicting Phase 6 `confirm_generation` / `proposal.breakdown` wrapper instructions
  const p2TargetSnapshot = {
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Book.md'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2BCompleted: false,
      focusedDomainTitle: 'Mechanics',
    },
  };
  assert.equal(isOutlinePhase2Active(p2TargetSnapshot), true);
  const wrappedP2Prompt = getStageAnalysisPrompt('Outline', p2TargetSnapshot);
  assert.doesNotMatch(wrappedP2Prompt, /CRITICAL RULE FOR proposal\.breakdown AND proposal\.approach/);
  assert.match(wrappedP2Prompt, /keep `<aura_action>` set to `\{"intent":"conversation"\}` throughout Phase 2/);

  // 4. Dual-Envelope `<aura_message_bubble>` (`unitsTree`) parsing & `estimatedTopics` derivation from `sections.length`
  const p2RequestSnapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: p2TargetSnapshot.outlineSourceStatus,
  });
  const p2DualReply = parseAnalyzedChatReply({
    rawReply: [
      '<aura_message_bubble>{"phase":2,"mode":"input_empty","status":"awaiting_review","heading":"Phase 2: Course Structure (Units & Chapters) — Mechanics","overview":"Organized Mechanics into 1 Unit with 2 sequential Chapters.","unitsTree":[{"unitTitle":"Unit 1: Mechanics","chapters":["Chapter 1.1: Kinematics","Chapter 1.2: Dynamics & Momentum"]}],"nextActionPrompt":"Click the Unit Card below to inspect its structure."}</aura_message_bubble>',
      '<aura_phase2b_structure>{"domainId":"dom-mech","domainTitle":"Mechanics","units":[{"unitId":"unit-1","unitTitle":"Mechanics","isExistingUnit":false,"chapters":[{"id":"ch-1","chapter":"Kinematics","sourceSubdomainId":"sd-1","coordinates":["file-1:4"],"alignedItems":["Speed and Velocity"],"integratedGaps":[],"sections":[{"title":"Displacement & Velocity","items":["Speed vs velocity"]},{"title":"Acceleration","items":["Motion graphs"]},{"title":"Free Fall","items":["g = 9.8 m/s^2"]}],"summary":"Covers 1D motion.","rationale":"Foundational kinematics epitome."}],"summary":["One unit with kinematics."]}]}</aura_phase2b_structure>',
      '<aura_action>{"intent":"conversation"}</aura_action>',
    ].join('\n'),
    userPrompt: 'Approved Domain "Mechanics". Proceed to Phase 2.',
    snapshot: p2RequestSnapshot,
  });
  assert.match(p2DualReply.text, /### Phase 2: Course Structure \(Units & Chapters\)\n#### Mechanics/);
  assert.match(p2DualReply.text, /- \*\*Unit 1: Mechanics\*\*\n  - Chapter 1\.1: Kinematics/);
  assert.equal(p2DualReply.phase2bReport?.chapters[0].estimatedTopics, 3, 'derives estimatedTopics from sections.length when omitted');

  // 5. Deterministic Option B (`direct`) and Option C (`subdomains_sections`) recovery via `buildDeterministicPhase2FromDomain`
  const sampleApprovedDomain = {
    id: 'dom-mech',
    title: 'Mechanics',
    isExistingUnit: false,
    stats: { aligned: 1, missing: 1, outOfScope: 0, chaptersCount: 0, topicsCount: 2, headersCount: 2, segmentsCount: 0, warningsCount: 0 },
    summary: ['Mechanics domain.'],
    alignedScope: [
      {
        title: 'Kinematics',
        action: 'aligned',
        description: 'Motion in 1D.',
        reason: 'Matched [id: file-1:4].',
        summary: 'Covers speed, velocity, and acceleration.',
        sections: [
          { title: 'Speed and Velocity', items: ['Distance vs displacement'] },
          { title: 'Acceleration', items: ['Velocity-time graphs'] },
        ],
        path: ['Mechanics', 'Aligned'],
        coordinates: ['file-1:4'],
      },
    ],
    missingScope: [
      {
        title: 'Linear Momentum',
        action: 'synthesize',
        description: 'Impulse and collisions.',
        reason: 'Required by syllabus.',
        summary: 'Covers momentum and collisions.',
        sections: [
          { title: 'Impulse', items: ['F * t = delta p'] },
          { title: 'Conservation of Momentum', items: ['1D collisions'] },
        ],
        path: ['Mechanics', 'Missing'],
      },
    ],
    outOfScope: [],
    warnings: [],
  };
  const optionCFallbackSnapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      ...p2TargetSnapshot.outlineSourceStatus,
      existingPhase1Domains: [sampleApprovedDomain],
      phase2OptionMode: 'subdomains_sections',
    },
  });
  // Simulate weak model omitting <aura_phase2b_structure> when user selected Option C
  const optionCRecovered = parseAnalyzedChatReply({
    rawReply: 'Here is the multi-unit structure.\n<aura_action>{"intent":"conversation"}</aura_action>',
    userPrompt:
      'Approved Domain "Mechanics". Proceed to Phase 2: Course Structure (Units & Chapters) and use the Subdomains as Units and their Sections as Chapters.',
    snapshot: optionCFallbackSnapshot,
  });
  assert.equal(optionCRecovered.phase2Units?.length, 2, 'deterministically constructs 2 Units for Option C');
  assert.equal(optionCRecovered.phase2Units?.[0].unitTitle, 'Kinematics');
  assert.equal(optionCRecovered.phase2Units?.[0].chapters.length, 2);
  assert.equal(optionCRecovered.phase2Units?.[1].unitTitle, 'Linear Momentum');
  assert.equal(optionCRecovered.phase2Units?.[1].chapters.length, 2);

  // 6. Multi-Unit In-Place Edit (`mergeEditedPhase2Units`) preserves untouched sibling Units
  const multiUnitEditSnapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      ...p2TargetSnapshot.outlineSourceStatus,
      phase2FeedbackMode: 'edit',
      activePhase2UnitId: 'unit-1',
      activePhase2UnitTitle: 'Kinematics',
      existingPhase2Units: optionCRecovered.phase2Units,
    },
  });
  const editedMultiUnitReply = parseAnalyzedChatReply({
    rawReply:
      '<aura_phase2b_structure>{"domainId":"dom-mech","domainTitle":"Mechanics","units":[{"unitId":"unit-1","unitTitle":"1D Kinematics & Graphs","isExistingUnit":false,"chapters":[{"id":"ch-1","chapter":"Unified Kinematics","rationale":"Merged chapters."}],"summary":["Merged into 1 chapter."]}]}</aura_phase2b_structure>\n<aura_action>{"intent":"conversation"}</aura_action>',
    userPrompt: 'Rename Unit 1 to 1D Kinematics & Graphs and merge its chapters',
    snapshot: multiUnitEditSnapshot,
  });
  assert.equal(editedMultiUnitReply.phase2Units?.length, 2, 'preserves Unit 2 when only Unit 1 is edited');
  assert.equal(editedMultiUnitReply.phase2Units?.[0].unitId, 'unit-1');
  assert.equal(editedMultiUnitReply.phase2Units?.[0].unitTitle, '1D Kinematics & Graphs');
  assert.equal(editedMultiUnitReply.phase2Units?.[1].unitId, 'unit-2');
  assert.equal(editedMultiUnitReply.phase2Units?.[1].unitTitle, 'Linear Momentum');
});

test('Outline Phase 1/2 routing reports its match signal, answers questions and acknowledgements read-only, and keeps suggestion idioms as edits', () => {
  const phase1State = {
    hasUploadedSyllabus: true,
    hasApprovedTextbook: true,
    hasExistingOutline: false,
    activePhase: 1,
    activeFeedbackPhase: 1,
    hasPhase1Domains: true,
    phase1Completed: true,
  };
  const phase2State = {
    hasExistingOutline: false,
    activePhase: 2,
    activeFeedbackPhase: 2,
    hasPhase2UnitsForActiveDomain: true,
    phase1Completed: true,
  };
  const p1 = text => resolveOutlinePhase1Route(text, phase1State);
  const p2 = text => resolveOutlinePhase2Route(text, phase2State);

  // Wh-questions that name a mutation are answered, never applied as edits.
  assert.deepEqual(
    [p2('How come you split Subdomain 2 into two chapters?').routeType, p2('How come you split Subdomain 2 into two chapters?').matchedBy],
    ['feedback_chat', 'interrogative_question'],
  );
  assert.equal(p2('What would happen if we merge chapters 1 and 2?').routeType, 'feedback_chat');
  assert.equal(p1('How many subdomains would remain if we merge Domain 2 and Domain 3?').routeType, 'feedback_chat');
  // Suggestion idioms and multi-sentence directives remain edits.
  assert.equal(p2('Why not merge Chapter 1 and Chapter 2?').routeType, 'feedback_edit');
  assert.equal(p2('How about we split Chapter 3?').routeType, 'feedback_edit');
  assert.equal(p2('Is Chapter 2 too long? Split it into two chapters.').routeType, 'feedback_edit');
  assert.equal(p1('Can we move Kinematics into Aligned Scope?').matchedBy, 'polite_modal_edit');
  assert.equal(p1('Move Kinematics into Aligned Scope').matchedBy, 'mutation_verb');
  // Acknowledgements never trigger an edit pass.
  for (const ack of ['Thanks!', 'OK, thank you.', 'Looks good', 'great, perfect!']) {
    assert.deepEqual([p1(ack).routeType, p1(ack).matchedBy], ['feedback_chat', 'acknowledgement'], ack);
    assert.equal(p2(ack).routeType, 'feedback_chat', ack);
  }
  // Unclassified statements fall back to an edit and say so, which lets the caller send them on to Phase 2 instead.
  assert.deepEqual(
    [p1('Proceed with Mechanics').routeType, p1('Proceed with Mechanics').matchedBy],
    ['feedback_edit', 'default_fallback'],
  );
  assert.equal(
    resolveOutlinePhase2Route('Approved Domain "Mechanics". Proceed to Phase 2: Course Structure (Units & Chapters) with a suggested Unit & Chapter sequence.', phase2State).matchedBy,
    'option_switch',
  );
  assert.equal(
    resolveOutlinePhase2Route('Use option A', { ...phase2State, hasPhase2UnitsForActiveDomain: false }).matchedBy,
    'initial_or_rerun',
  );

  // The classifier prompt names the phase it routes for.
  const phase2HandlerPrompt = buildOutlineHandlerPrompt('Merge Chapter 1 and Chapter 2', {
    hasUploadedSyllabus: true,
    hasApprovedTextbook: true,
    hasExistingOutline: false,
    activePhase: 2,
    hasPhase1Domains: true,
    phase1Completed: true,
    hasPhase2UnitsForActiveDomain: true,
    activeDomainTitle: 'Mechanics',
  });
  assert.match(phase2HandlerPrompt, /Aura Outline Phase 2 Intent Router/);
  assert.match(phase2HandlerPrompt, /- hasPhase2UnitsForActiveDomain: true/);
  assert.match(phase2HandlerPrompt, /"targetPhase": 2/);
  assert.doesNotMatch(phase2HandlerPrompt, /Phase 1 Intent Router|hasPhase1Domains/);
});

test('Outline Phase 2 Units stay with their Domain: selection by Domain, replacement on input turns, read-only chat, and gated untagged JSON', () => {
  const chapter = (id, title, extra = {}) => ({ id, chapter: title, rationale: `${title} rationale.`, ...extra });
  const mechanicsUnits = [
    { unitId: 'unit-1', unitTitle: 'Kinematics', domainId: 'domain-1', domainTitle: 'Mechanics', isExistingUnit: false, summary: ['K'], chapters: [chapter('chapter-1-1', 'Speed')] },
    { unitId: 'unit-2', unitTitle: 'Linear Momentum', domainId: 'domain-1', domainTitle: 'Mechanics', isExistingUnit: false, summary: ['M'], chapters: [chapter('chapter-2-1', 'Impulse')] },
  ];
  const circuitsUnit = { unitId: 'unit-1', unitTitle: 'Electric Circuits', domainId: 'domain-2', domainTitle: 'Electricity', isExistingUnit: false, summary: ['C'], chapters: [chapter('chapter-1', 'Current')] };
  const phase1Domains = [
    { id: 'domain-1', title: 'Mechanics', summary: [], alignedScope: [], missingScope: [], outOfScope: [], warnings: [] },
    { id: 'domain-2', title: 'Electricity', summary: [], alignedScope: [], missingScope: [], outOfScope: [], warnings: [] },
  ];
  const history = [
    { role: 'assistant', text: 'Phase 1 domains', phase1Domains },
    { role: 'user', text: 'Approved Domain "Mechanics". Proceed to Phase 2.' },
    { role: 'assistant', text: 'Phase 2 structure', phase2Units: mechanicsUnits, phase2bReport: mechanicsUnits[0] },
    { role: 'user', text: 'Approved Domain "Electricity". Proceed to Phase 2.' },
  ];

  // A Domain starting Phase 2 inherits no Units from the Domain before it.
  assert.deepEqual(selectLatestPhase2UnitsForDomain(history, { domainId: 'domain-2', domainTitle: 'Electricity' }), []);
  assert.deepEqual(
    selectLatestPhase2UnitsForDomain(history, { domainId: 'domain-1', domainTitle: 'Mechanics' }).map(u => u.unitTitle),
    ['Kinematics', 'Linear Momentum'],
  );
  // Another Domain's Units inside the same reply are left out, and the earlier Domain's Units stay reachable.
  const withElectricity = [
    ...history,
    { role: 'assistant', text: 'Phase 2 structure', phase2Units: [circuitsUnit, mechanicsUnits[1]], phase2bReport: circuitsUnit },
  ];
  assert.deepEqual(
    selectLatestPhase2UnitsForDomain(withElectricity, { domainId: 'domain-2', domainTitle: 'Electricity' }).map(u => u.unitTitle),
    ['Electric Circuits'],
  );
  // Legacy replies with only `phase2bReport` (and no Domain fields) are matched by their Unit title.
  const legacyUnit = { unitId: 'u-legacy', unitTitle: 'Electricity', isExistingUnit: false, summary: [], chapters: [chapter('ch-1', 'Charge')] };
  assert.deepEqual(
    selectLatestPhase2UnitsForDomain([...history, { role: 'assistant', text: 'legacy', phase2bReport: legacyUnit }], { domainTitle: 'Electricity' }),
    [legacyUnit],
  );
  // Without history Units for the Domain, a matching open report is the fallback, and a foreign one is not.
  assert.deepEqual(selectLatestPhase2UnitsForDomain(history, { domainId: 'domain-2', domainTitle: 'Electricity' }, [circuitsUnit]), [circuitsUnit]);
  assert.deepEqual(selectLatestPhase2UnitsForDomain(history, { domainId: 'domain-2', domainTitle: 'Electricity' }, [mechanicsUnits[0]]), []);

  const baseStatus = {
    hasExistingOutline: false,
    hasUploadedSyllabus: true,
    uploadedSyllabusNames: ['Physics_Syllabus.pdf'],
    markedDocCount: 1,
    markedDocNames: ['Physics_Book.md'],
    sourceDocCount: 0,
    sourceDocNames: [],
    sourceDocApproved: false,
    phase1Completed: true,
    phase2BCompleted: false,
    focusedDomainTitle: 'Mechanics',
  };
  const snapshotFor = status =>
    buildRequestTargetSnapshot({
      stage: 'Outline',
      className: 'Grade 10',
      subjectName: 'Physics',
      targetId: '11111111-1111-4111-8111-111111111111',
      existingItemCount: 0,
      outlineSourceStatus: { ...baseStatus, ...status },
    });
  const singleUnitStructure =
    '<aura_phase2b_structure>{"domainId":"domain-1","domainTitle":"Mechanics","units":[{"unitId":"domain-1","unitTitle":"Mechanics","chapters":[{"id":"chapter-1","chapter":"Kinematics","rationale":"First.","estimatedTopics":9},{"id":"chapter-2","chapter":"Momentum","rationale":"Second.","estimatedTopics":1},{"id":"chapter-3","chapter":"Energy","rationale":"Third."}]}]}</aura_phase2b_structure>\n<aura_action>{"intent":"conversation"}</aura_action>';

  // An option switch (input turn) replaces the Domain's Units instead of merging the new Unit next to the old ones.
  const optionSwitchReply = parseAnalyzedChatReply({
    rawReply: singleUnitStructure,
    userPrompt: 'Switch to option B and adopt the Domain as the Unit.',
    snapshot: snapshotFor({ phase2OptionMode: 'direct', existingPhase2Units: mechanicsUnits }),
  });
  assert.deepEqual(optionSwitchReply.phase2Units?.map(u => u.unitTitle), ['Mechanics']);
  // estimatedTopics is kept within Phase 3's 2–5 Topics per Chapter.
  assert.deepEqual(optionSwitchReply.phase2Units?.[0].chapters.map(c => c.estimatedTopics), [5, 2, 2]);

  // An edit still merges into the Domain's Units in place.
  const editReply = parseAnalyzedChatReply({
    rawReply: singleUnitStructure.replace('"unitId":"domain-1","unitTitle":"Mechanics"', '"unitId":"unit-2","unitTitle":"Linear Momentum"'),
    userPrompt: 'Add Energy to the Linear Momentum unit',
    snapshot: snapshotFor({ phase2FeedbackMode: 'edit', activePhase2UnitId: 'unit-2', activePhase2UnitTitle: 'Linear Momentum', existingPhase2Units: mechanicsUnits }),
  });
  assert.deepEqual(editReply.phase2Units?.map(u => u.unitTitle), ['Kinematics', 'Linear Momentum']);
  assert.equal(editReply.phase2Units?.[1].chapters.length, 3);

  // Chat turns are read-only even when the model emits a report tag anyway.
  const phase2ChatReply = parseAnalyzedChatReply({
    rawReply: `Chapter 2 builds on Chapter 1.\n${singleUnitStructure}`,
    userPrompt: 'Why is Momentum after Kinematics?',
    snapshot: snapshotFor({ phase2FeedbackMode: 'chat', existingPhase2Units: mechanicsUnits }),
  });
  assert.equal(phase2ChatReply.phase2Units?.length ?? 0, 0);
  assert.equal(phase2ChatReply.phase2bReport ?? null, null);
  const phase1Tag =
    '<aura_phase1_domains>{"domains":[{"id":"domain-1","title":"Mechanics","summary":["Changed."],"alignedScope":[],"missingScope":[],"outOfScope":[],"warnings":[]}]}</aura_phase1_domains>';
  const phase1ChatReply = parseAnalyzedChatReply({
    rawReply: `Kinematics is aligned because the textbook covers it.\n${phase1Tag}`,
    userPrompt: 'Why is Kinematics aligned?',
    snapshot: snapshotFor({ phase1FeedbackMode: 'chat', existingPhase1Domains: phase1Domains }),
  });
  assert.equal(phase1ChatReply.phase1Domains?.length ?? 0, 0);
  // A full Phase 1 re-run (phase1Completed reset) replaces the Domains rather than keeping stale ones.
  const rerunReply = parseAnalyzedChatReply({
    rawReply: phase1Tag,
    userPrompt: 'Re-run Phase 1',
    snapshot: snapshotFor({ phase1Completed: false, existingPhase1Domains: phase1Domains }),
  });
  assert.deepEqual(rerunReply.phase1Domains?.map(d => d.title), ['Mechanics']);

  // Untagged fenced JSON is read only while Phase 2 is active, and never when it carries Phase 3+ Chapter fields.
  const untaggedPhase2 = '```json\n{"domainId":"domain-1","domainTitle":"Mechanics","units":[{"unitId":"domain-1","unitTitle":"Mechanics","chapters":[{"id":"chapter-1","chapter":"Kinematics","rationale":"First."}]}]}\n```';
  const untaggedPhase3 =
    '```json\n{"unitTitle":"Mechanics","chapters":[{"chapter":"Kinematics","description":"Motion.","objectives":["You will be able to describe motion."],"topics":[{"title":"Speed"}]}]}\n```';
  assert.equal(parseOutlinePhase2Units(untaggedPhase2, 'Mechanics').length, 0, 'untagged JSON needs the caller opt-in');
  assert.equal(parseOutlinePhase2Units(untaggedPhase2, 'Mechanics', { allowUntaggedJson: true }).length, 1);
  assert.equal(parseOutlinePhase2Units(untaggedPhase3, 'Mechanics', { allowUntaggedJson: true }).length, 0);
  assert.equal(
    parseOutlinePhase2Units(`<aura_phase3_chapter_contents>\n${untaggedPhase2}\n</aura_phase3_chapter_contents>`, 'Mechanics', { allowUntaggedJson: true }).length,
    0,
  );
  const phase3TurnReply = parseAnalyzedChatReply({
    rawReply: `### Phase 3: Chapter Pedagogical Contents — Mechanics\n${untaggedPhase2}`,
    userPrompt: 'Make the Kinematics description shorter',
    snapshot: snapshotFor({ phase2BCompleted: true, phase2Completed: true, existingPhase2Units: mechanicsUnits }),
  });
  assert.equal(phase3TurnReply.phase2Units?.length ?? 0, 0, 'a Phase 3 turn never stores Phase 2 Units from untagged JSON');
  const phase2TurnReply = parseAnalyzedChatReply({
    rawReply: `### Phase 2: Course Structure\n${untaggedPhase2}`,
    userPrompt: 'Approved Domain "Mechanics". Proceed to Phase 2.',
    snapshot: snapshotFor({ phase2OptionMode: 'suggested' }),
  });
  assert.equal(phase2TurnReply.phase2Units?.length, 1);

  // Deterministic Option B recovery builds only the focused Domain's structure, never the first listed Domain's.
  const approvedDomain = scope => ({
    ...scope,
    summary: [],
    alignedScope: [{ title: `${scope.title} Core`, action: 'aligned', description: 'Core.', reason: 'Matched.', path: [scope.title] }],
    missingScope: [],
    outOfScope: [],
    warnings: [],
  });
  const twoDomains = [approvedDomain({ id: 'domain-1', title: 'Mechanics' }), approvedDomain({ id: 'domain-2', title: 'Electricity' })];
  const recover = focusedDomainTitle =>
    parseAnalyzedChatReply({
      rawReply: 'Here is the structure.\n<aura_action>{"intent":"conversation"}</aura_action>',
      userPrompt: 'Approved Domain "Electricity". Proceed to Phase 2 and adopt the Domain as the Unit.',
      snapshot: snapshotFor({ focusedDomainTitle, phase2OptionMode: 'direct', existingPhase1Domains: twoDomains }),
    });
  assert.deepEqual(recover('Electricity').phase2Units?.map(u => u.domainTitle), ['Electricity']);
  assert.equal(recover('Thermodynamics').phase2Units?.length ?? 0, 0);
});

test('Phase 1 in-place edits keep existing-outline audit counts and recount greenfield scope', () => {
  const stats = (overrides = {}) => ({ aligned: 0, missing: 0, outOfScope: 0, chaptersCount: 0, topicsCount: 0, headersCount: 0, segmentsCount: 0, warningsCount: 0, ...overrides });
  const item = (title, coordinates = []) => ({ title, action: 'aligned', description: title, reason: 'Matched.', path: [title], coordinates });
  const existingUnit = {
    id: 'u_mech', unitId: 'u_mech', isExistingUnit: true, title: 'Mechanics', summary: [],
    alignedScope: [item('Speed')], missingScope: [], outOfScope: [], warnings: [],
    stats: stats({ aligned: 1, chaptersCount: 4, topicsCount: 12, headersCount: 30, segmentsCount: 20 }),
  };
  const greenfield = {
    id: 'domain-2', isExistingUnit: false, title: 'Electricity', summary: [],
    alignedScope: [item('Current', ['file-1:4'])], missingScope: [], outOfScope: [], warnings: [],
    stats: stats({ aligned: 1, topicsCount: 1, headersCount: 1 }),
  };
  // Edited reports arrive with parser-default zero stats.
  const [editedUnit, editedGreenfield] = mergeEditedPhase1Domains(
    [existingUnit, greenfield],
    [
      { ...existingUnit, alignedScope: [item('Speed'), item('Velocity')], stats: stats() },
      { ...greenfield, missingScope: [item('Resistance', ['file-1:9'])], stats: stats() },
    ],
  );
  assert.deepEqual(
    [editedUnit.stats.aligned, editedUnit.stats.chaptersCount, editedUnit.stats.topicsCount, editedUnit.stats.headersCount, editedUnit.stats.segmentsCount],
    [2, 4, 12, 30, 20],
  );
  assert.deepEqual(
    [editedGreenfield.stats.aligned, editedGreenfield.stats.missing, editedGreenfield.stats.topicsCount, editedGreenfield.stats.headersCount],
    [1, 1, 2, 2],
  );
});

test('Outline Phase 3 modular prompt architecture: catalogue, Options A–D detection & routing, 7-block Evidence-First prompts, <aura_message_bubble> chaptersTree, deterministic Option B recovery, in-place chapter/topic edits, and multi-unit isolation', () => {
  // 1. Prompt Catalogue has all 4 Phase 3 modules registered
  const p3Entries = getPhase3PromptCatalogueEntries();
  assert.equal(p3Entries.length, 4);
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Input/Empty/Phase3_Prompt')?.emitsPhase3ContentsTag,
    true,
  );
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Input/Existing/Phase3_Prompt')?.emitsPhase3ContentsTag,
    true,
  );
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Feedback/PhaseEdits/Phase3_Edit_Prompt')?.emitsPhase3ContentsTag,
    true,
  );
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Feedback/PhaseChats/Phase3_Chat_Prompt')?.emitsPhase3ContentsTag,
    false,
  );

  // 2. Option Mode Detection (`detectPhase3OptionMode`) & Router (`resolveOutlinePhase3Route`)
  assert.equal(
    detectPhase3OptionMode(
      'Confirmed Course Structure for Unit "Mechanics" (Kinematics, Dynamics). Proceed to Phase 3: Chapter Pedagogical Contents (descriptions, prerequisites, 4 Bloom objectives, and strictly 2 to 5 topics per chapter — minimum 2, maximum 5).',
    ),
    'suggested',
  );
  assert.equal(
    detectPhase3OptionMode(
      'Confirmed Course Structure for Unit "Mechanics" (Kinematics, Dynamics). Proceed to Phase 3: Chapter Pedagogical Contents and use the Chapter Sections directly as the Topic titles.',
    ),
    'sections',
  );
  assert.equal(
    detectPhase3OptionMode('Chapter 1: Kinematics\nTopic 1.1: Speed and Velocity\nTopic 1.2: Acceleration'),
    'custom',
  );
  assert.equal(
    detectPhase3OptionMode('Focus heavily on graphical analysis across all chapters'),
    'other',
  );

  const optionBRoute = resolveOutlinePhase3Route(
    'Confirmed Course Structure for Unit "Mechanics". Proceed to Phase 3 and use the Chapter Sections directly as the Topic titles.',
    {
      hasExistingOutline: false,
      activePhase: 3,
      hasPhase3ReportForActiveUnit: false,
      phase2Completed: true,
    },
  );
  assert.equal(optionBRoute.routeType, 'input_empty');
  assert.equal(optionBRoute.promptId, 'PhasesMode/Input/Empty/Phase3_Prompt');
  assert.equal(optionBRoute.optionMode, 'sections');
  assert.equal(optionBRoute.matchedBy, 'initial_or_rerun');

  // Polite modal edit requests in Phase 3 route to Phase3_Edit_Prompt
  const politePhase3Edit = resolveOutlinePhase3Route(
    'Can we merge Topic 1.1 and Topic 1.2 and rewrite Objective 3?',
    {
      hasExistingOutline: false,
      activePhase: 3,
      activeFeedbackPhase: 3,
      hasPhase3ReportForActiveUnit: true,
      phase2Completed: true,
    },
  );
  assert.equal(politePhase3Edit.routeType, 'feedback_edit');
  assert.equal(politePhase3Edit.promptId, 'PhasesMode/Feedback/PhaseEdits/Phase3_Edit_Prompt');
  assert.equal(politePhase3Edit.matchedBy, 'polite_modal_edit');

  // Diagnostic wh-questions in Phase 3 route to Phase3_Chat_Prompt even when they name a mutation verb
  const phase3ChatRoute = resolveOutlinePhase3Route(
    'Why did you split Chapter 1 into three topics and which topic covers Objective 4?',
    {
      hasExistingOutline: false,
      activePhase: 3,
      activeFeedbackPhase: 3,
      hasPhase3ReportForActiveUnit: true,
      phase2Completed: true,
    },
  );
  assert.equal(phase3ChatRoute.routeType, 'feedback_chat');
  assert.equal(phase3ChatRoute.promptId, 'PhasesMode/Feedback/PhaseChats/Phase3_Chat_Prompt');
  assert.equal(phase3ChatRoute.matchedBy, 'interrogative_question');

  // Classifier prompt supports Phase 3
  const phase3HandlerPrompt = buildOutlineHandlerPrompt('Which topic covers Objective 4?', {
    hasUploadedSyllabus: true,
    hasApprovedTextbook: true,
    hasExistingOutline: false,
    activePhase: 3,
    hasPhase1Domains: true,
    phase1Completed: true,
    hasPhase3ReportForActiveUnit: true,
    activeDomainTitle: 'Mechanics',
  });
  assert.match(phase3HandlerPrompt, /Aura Outline Phase 3 Intent Router/);
  assert.match(phase3HandlerPrompt, /- hasPhase3ReportForActiveUnit: true/);
  assert.match(phase3HandlerPrompt, /"targetPhase": 3/);

  // 3. 7-Block Prompt Anatomy & Evidence-First Key Ordering across all 4 Phase 3 prompt builders
  const p3EmptyPrompt = buildPhase3EmptyPrompt({
    optionMode: 'suggested',
    focusedUnitTitle: 'Mechanics',
  });
  const p3ExistingPrompt = buildPhase3ExistingPrompt({
    optionMode: 'sections',
    focusedUnitTitle: 'Mechanics',
  });
  const p3EditPrompt = buildPhase3EditPrompt({
    userPrompt: 'Merge Topic 1.1 and Topic 1.2',
    focusedUnitTitle: 'Mechanics',
  });
  const p3ChatPrompt = buildPhase3ChatPrompt({
    userPrompt: 'Which topic covers Objective 4?',
    focusedUnitTitle: 'Mechanics',
  });
  for (let b = 1; b <= 7; b++) {
    assert.match(p3EmptyPrompt, new RegExp(`\\[BLOCK ${b}:`), `p3EmptyPrompt block ${b}`);
    assert.match(p3ExistingPrompt, new RegExp(`\\[BLOCK ${b}:`), `p3ExistingPrompt block ${b}`);
    assert.match(p3EditPrompt, new RegExp(`\\[BLOCK ${b}:`), `p3EditPrompt block ${b}`);
    assert.match(p3ChatPrompt, new RegExp(`\\[BLOCK ${b}:`), `p3ChatPrompt block ${b}`);
  }
  assert.match(p3ChatPrompt, /Do not emit `<aura_phase3_chapter_contents>`/);

  // Evidence-First key ordering inside Chapter objects: topics, objectives, prerequisites, sections precede description & summary; chapters precedes Unit summary
  const p3SchemaBlock =
    p3EmptyPrompt.match(/^\s*<aura_phase3_chapter_contents>\n([\s\S]*?)^\s*<\/aura_phase3_chapter_contents>/m)?.[1] ?? '';
  assert.ok(p3SchemaBlock.indexOf('"topics"') < p3SchemaBlock.indexOf('"objectives"'));
  assert.ok(p3SchemaBlock.indexOf('"objectives"') < p3SchemaBlock.indexOf('"prerequisites"'));
  assert.ok(p3SchemaBlock.indexOf('"sections"') < p3SchemaBlock.indexOf('"description"'));
  assert.ok(p3SchemaBlock.indexOf('"description"') < p3SchemaBlock.indexOf('"summary": "'));
  assert.ok(p3SchemaBlock.indexOf('"chapters": [') < p3SchemaBlock.indexOf('"summary": ['));

  // `getStageAnalysisPrompt` during Phase 3 omits conflicting Phase 6 `confirm_generation` / `proposal.breakdown` wrapper instructions
  const p3TargetSnapshot = {
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Book.md'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2Completed: true,
      phase2BCompleted: true,
      phase3Completed: false,
      focusedDomainTitle: 'Mechanics',
    },
  };
  assert.equal(isOutlinePhase3Active(p3TargetSnapshot), true);
  const wrappedP3Prompt = getStageAnalysisPrompt('Outline', p3TargetSnapshot);
  assert.doesNotMatch(wrappedP3Prompt, /CRITICAL RULE FOR proposal\.breakdown AND proposal\.approach/);
  assert.match(wrappedP3Prompt, /keep `<aura_action>` set to `\{"intent":"conversation"\}` throughout Phase 3/);

  // 4. Dual-Envelope `<aura_message_bubble>` (`chaptersTree`), prerequisite normalization, and default `sections` synthesis
  assert.equal(
    normalizeOutlinePrerequisiteText('1. Students know how to measure distance in metres.'),
    'I know how to measure distance in metres.',
  );
  const p3RequestSnapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: p3TargetSnapshot.outlineSourceStatus,
  });
  const p3DualReply = parseAnalyzedChatReply({
    rawReply: [
      '<aura_message_bubble>{"phase":3,"mode":"input_empty","status":"awaiting_review","heading":"Phase 3: Chapter Pedagogical Contents — Mechanics","overview":"Authored 4 Bloom objectives and 2 Topics for Kinematics.","chaptersTree":[{"chapterTitle":"Chapter 1: Kinematics","topics":["Topic 1.1: Speed and Velocity","Topic 1.2: Acceleration and Motion Graphs"]}],"nextActionPrompt":"Click the Chapter Contents Card below to inspect its contents."}</aura_message_bubble>',
      '<aura_phase3_chapter_contents>{"unitId":"unit-1","unitTitle":"Mechanics","isExistingUnit":false,"chapters":[{"id":"ch-1","chapter":"Kinematics","topics":[{"id":"tp-1","title":"Speed and Velocity","sourceType":"textbook","coordinates":["file-1:4"],"alignedObjectives":[1,2],"scopeNote":"Covers speed vs. velocity."},{"id":"tp-2","title":"Acceleration and Motion Graphs","sourceType":"textbook","coordinates":["file-1:4"],"alignedObjectives":[3,4],"scopeNote":"Covers acceleration and graphs."}],"objectives":["1. Remember: Define speed and velocity.","Students will be able to explain displacement.","You will be able to calculate uniform acceleration (Apply).","To evaluate velocity-time graphs."],"prerequisites":["1. Students know SI units of length and time.","I know how to plot linear graphs.","Knowing basic algebra."],"sections":[{"title":"Speed & Velocity","items":["Speed and Velocity"]},{"title":"Acceleration & Graphs","items":["Acceleration and Motion Graphs"]}],"description":"Conceptual kinematics.","summary":"Two sequential topics."}],"summary":["Kinematics contents authored."]}</aura_phase3_chapter_contents>',
      '<aura_action>{"intent":"conversation"}</aura_action>',
    ].join('\n'),
    userPrompt: 'Confirmed Course Structure for Unit "Mechanics". Proceed to Phase 3.',
    snapshot: p3RequestSnapshot,
  });
  assert.match(p3DualReply.text, /### Phase 3: Chapter Pedagogical Contents\n#### Mechanics/);
  assert.match(p3DualReply.text, /- \*\*Chapter 1: Kinematics\*\*\n  - Topic 1\.1: Speed and Velocity/);
  assert.ok(p3DualReply.phase3Report?.chapters[0].objectives.every(o => o.startsWith('You will be able to ')));
  assert.ok(p3DualReply.phase3Report?.chapters[0].prerequisites.every(p => p.startsWith('I know ')));
  assert.equal(p3DualReply.phase3Report?.chapters[0].sections?.length, 2, 'preserves parsed sections on Phase 3 chapters');
  assert.equal(p3DualReply.phase3Report?.chapters[0].uncoveredObjectives, undefined);

  // 5. Deterministic Option B (`sections`) recovery via `buildDeterministicPhase3FromPhase2Unit`
  const samplePhase2Unit = {
    unitId: 'unit-1',
    unitTitle: 'Mechanics',
    domainId: 'dom-mech',
    domainTitle: 'Mechanics',
    isExistingUnit: false,
    summary: ['Two chapters.'],
    chapters: [
      {
        id: 'ch-1',
        chapter: 'Kinematics',
        rationale: 'Foundational motion.',
        coordinates: ['file-1:4'],
        sections: [
          { title: 'Speed and Velocity', items: ['Distance vs displacement'] },
          { title: 'Uniform Acceleration', items: ['Equations of motion'] },
        ],
      },
      {
        id: 'ch-2',
        chapter: 'Dynamics & Momentum',
        rationale: 'Forces and momentum.',
        coordinates: ['file-1:9'],
        integratedGaps: ['Linear Momentum [synthesize]'],
        sections: [
          { title: 'Newton Laws of Motion', items: ['Resultant force'] },
          { title: 'Linear Momentum', items: ['Impulse and collisions'] },
        ],
      },
    ],
  };
  const optionBRecoverySnapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      ...p3TargetSnapshot.outlineSourceStatus,
      existingPhase2Units: [samplePhase2Unit],
      phase3OptionMode: 'sections',
    },
  });
  const optionBRecovered = parseAnalyzedChatReply({
    rawReply: 'Here are the chapter contents using your sections.\n<aura_action>{"intent":"conversation"}</aura_action>',
    userPrompt:
      'Confirmed Course Structure for Unit "Mechanics". Proceed to Phase 3 and use the Chapter Sections directly as the Topic titles.',
    snapshot: optionBRecoverySnapshot,
  });
  assert.equal(optionBRecovered.phase3Report?.chapters.length, 2, 'deterministically constructs Phase 3 report for Option B');
  assert.deepEqual(
    optionBRecovered.phase3Report?.chapters[0].topics.map(t => t.title),
    ['Speed and Velocity', 'Uniform Acceleration'],
  );
  assert.equal(optionBRecovered.phase3Report?.chapters[1].topics[1].sourceType, 'synthesized');
  assert.equal(optionBRecovered.phase3Report?.chapters[0].uncoveredObjectives, undefined);

  // 6. Single-Chapter In-Place Edit (`mergeEditedPhase3Report`) preserves untouched sibling Chapters, while chat turns remain read-only
  const editPhase3Snapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      ...p3TargetSnapshot.outlineSourceStatus,
      phase3FeedbackMode: 'edit',
      existingPhase3Report: optionBRecovered.phase3Report,
    },
  });
  const editedChapter1Reply = parseAnalyzedChatReply({
    rawReply:
      '<aura_phase3_chapter_contents>{"unitId":"unit-1","unitTitle":"Mechanics","isExistingUnit":false,"chapters":[{"id":"ch-1","chapter":"Kinematics","topics":[{"id":"topic-1-1","title":"Scalar Speed & Vector Velocity","sourceType":"textbook","alignedObjectives":[1,2]},{"id":"topic-1-2","title":"Acceleration & Free Fall","sourceType":"textbook","alignedObjectives":[3,4]}],"objectives":["You will be able to define speed.","You will be able to explain velocity.","You will be able to calculate acceleration.","You will be able to evaluate free-fall motion."],"prerequisites":["I know SI units.","I know basic graphs.","I know rates of change."],"description":"Updated kinematics.","summary":"Updated summary."}],"summary":["Updated Chapter 1."]}</aura_phase3_chapter_contents>\n<aura_action>{"intent":"conversation"}</aura_action>',
    userPrompt: 'Update Topic 1.2 in Chapter 1 to include Free Fall',
    snapshot: editPhase3Snapshot,
  });
  assert.equal(editedChapter1Reply.phase3Report?.chapters.length, 2, 'preserves Chapter 2 when only Chapter 1 is edited');
  assert.equal(editedChapter1Reply.phase3Report?.chapters[0].topics[1].title, 'Acceleration & Free Fall');
  assert.deepEqual(editedChapter1Reply.phase3Report?.chapters[0].topics[0].coordinates, ['file-1:4'], 'preserves coordinates from previous topic');
  assert.equal(editedChapter1Reply.phase3Report?.chapters[1].chapter, 'Dynamics & Momentum');

  // Read-only Phase 3 chat turns ignore any stray `<aura_phase3_chapter_contents>` tag
  const chatPhase3Snapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      ...p3TargetSnapshot.outlineSourceStatus,
      phase3FeedbackMode: 'chat',
      existingPhase3Report: optionBRecovered.phase3Report,
    },
  });
  const chatPhase3Reply = parseAnalyzedChatReply({
    rawReply:
      'Topic 1.2 covers Objective 4.\n<aura_phase3_chapter_contents>{"unitId":"unit-1","unitTitle":"Mechanics","chapters":[{"id":"ch-1","chapter":"Changed","topics":[{"id":"t1","title":"Only 1"}]}]}</aura_phase3_chapter_contents>\n<aura_action>{"intent":"conversation"}</aura_action>',
    userPrompt: 'Which topic covers Objective 4?',
    snapshot: chatPhase3Snapshot,
  });
  assert.equal(chatPhase3Reply.phase3Report ?? null, null);

  // Multi-Unit Phase 3 isolation via `selectLatestPhase3ReportForUnit`
  const historyWithUnit1Phase3 = [
    {
      role: 'assistant',
      text: 'Phase 1',
      phase1Domains: [
        { id: 'dom-1', title: 'Mechanics', summary: [], alignedScope: [], missingScope: [], outOfScope: [], warnings: [] },
        { id: 'dom-2', title: 'Electricity', summary: [], alignedScope: [], missingScope: [], outOfScope: [], warnings: [] },
      ],
    },
    { role: 'user', text: 'Approved Domain "Mechanics". Proceed to Phase 2.' },
    { role: 'assistant', text: 'Phase 2', phase2Units: [samplePhase2Unit], phase2bReport: samplePhase2Unit },
    { role: 'assistant', text: 'Phase 3 Mechanics', phase3Report: editedChapter1Reply.phase3Report },
  ];
  assert.equal(
    selectLatestPhase3ReportForUnit(historyWithUnit1Phase3, { unitId: 'unit-2', unitTitle: 'Electricity', domainTitle: 'Electricity' }),
    null,
    'Unit 2 (Electricity) does not inherit Mechanics Phase 3 report',
  );
  assert.equal(
    selectLatestPhase3ReportForUnit(historyWithUnit1Phase3, { unitId: 'unit-1', unitTitle: 'Mechanics', domainTitle: 'Mechanics' })?.unitTitle,
    'Mechanics',
  );
});

test('Outline Phase 4 modular prompt architecture: catalogue, deterministic router, 7-block Evidence-First prompts, <aura_message_bubble> chaptersTree, deterministic fallback, in-place topic/chapter edits, read-only chat, and multi-unit isolation', () => {
  // 1. Prompt Catalogue has all 4 Phase 4 modules registered
  const p4Entries = getPhase4PromptCatalogueEntries();
  assert.equal(p4Entries.length, 4);
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Input/Empty/Phase4_Prompt')?.emitsPhase4MappingTag,
    true,
  );
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Input/Existing/Phase4_Prompt')?.emitsPhase4MappingTag,
    true,
  );
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Feedback/PhaseEdits/Phase4_Edit_Prompt')?.emitsPhase4MappingTag,
    true,
  );
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Feedback/PhaseChats/Phase4_Chat_Prompt')?.emitsPhase4MappingTag,
    false,
  );

  // 2. Deterministic Router (`resolveOutlinePhase4Route`)
  const initP4Route = resolveOutlinePhase4Route(
    'Confirmed Chapter Pedagogical Contents for Unit "Mechanics" (Kinematics). Proceed to Phase 4: Mapping Contents.',
    {
      hasExistingOutline: false,
      activePhase: 4,
      hasPhase4ReportForActiveUnit: false,
      phase3Completed: true,
    },
  );
  assert.equal(initP4Route.routeType, 'input_empty');
  assert.equal(initP4Route.promptId, 'PhasesMode/Input/Empty/Phase4_Prompt');
  assert.equal(initP4Route.matchedBy, 'initial_or_rerun');

  const resumeP4Route = resolveOutlinePhase4Route('Resume Phase 4', {
    hasExistingOutline: true,
    activePhase: 4,
    activeFeedbackPhase: 4,
    hasPhase4ReportForActiveUnit: true,
    phase3Completed: true,
  });
  assert.equal(resumeP4Route.routeType, 'input_existing');
  assert.equal(resumeP4Route.promptId, 'PhasesMode/Input/Existing/Phase4_Prompt');
  assert.equal(resumeP4Route.matchedBy, 'initial_or_rerun');

  // Polite modal edit requests in Phase 4 route to Phase4_Edit_Prompt
  const politeP4Edit = resolveOutlinePhase4Route(
    'Can we combine the 2 planned segments in Topic 1.1 and add a circular-track analogy?',
    {
      hasExistingOutline: false,
      activePhase: 4,
      activeFeedbackPhase: 4,
      hasPhase4ReportForActiveUnit: true,
      phase3Completed: true,
    },
  );
  assert.equal(politeP4Edit.routeType, 'feedback_edit');
  assert.equal(politeP4Edit.promptId, 'PhasesMode/Feedback/PhaseEdits/Phase4_Edit_Prompt');
  assert.equal(politeP4Edit.matchedBy, 'polite_modal_edit');

  // Diagnostic wh-questions in Phase 4 route to Phase4_Chat_Prompt even when they name a mutation verb
  const chatP4Route = resolveOutlinePhase4Route(
    'Why did you split Topic 1.2 into 2 planned segments and which textbook coordinate is mapped to Header 1.1?',
    {
      hasExistingOutline: false,
      activePhase: 4,
      activeFeedbackPhase: 4,
      hasPhase4ReportForActiveUnit: true,
      phase3Completed: true,
    },
  );
  assert.equal(chatP4Route.routeType, 'feedback_chat');
  assert.equal(chatP4Route.promptId, 'PhasesMode/Feedback/PhaseChats/Phase4_Chat_Prompt');
  assert.equal(chatP4Route.matchedBy, 'interrogative_question');

  // Classifier prompt supports Phase 4
  const phase4HandlerPrompt = buildOutlineHandlerPrompt('Why was Topic 1.1 kept as 1 segment?', {
    hasUploadedSyllabus: true,
    hasApprovedTextbook: true,
    hasExistingOutline: false,
    activePhase: 4,
    hasPhase1Domains: true,
    phase1Completed: true,
    hasPhase4ReportForActiveUnit: true,
    activeDomainTitle: 'Mechanics',
  });
  assert.match(phase4HandlerPrompt, /Aura Outline Phase 4 Intent Router/);
  assert.match(phase4HandlerPrompt, /- hasPhase4ReportForActiveUnit: true/);
  assert.match(phase4HandlerPrompt, /"targetPhase": 4/);

  // 3. 7-Block Prompt Anatomy & Evidence-First Key Ordering across all 4 Phase 4 prompt builders
  const p4EmptyPrompt = buildPhase4EmptyPrompt({
    focusedUnitTitle: 'Mechanics',
    targetTopicPrompt: 'Target Chapter 1: "Kinematics" | Target Topic 1.1: "Speed and Velocity"',
  });
  const p4ExistingPrompt = buildPhase4ExistingPrompt({
    focusedUnitTitle: 'Mechanics',
  });
  const p4EditPrompt = buildPhase4EditPrompt({
    userPrompt: 'Add a circular-track analogy to Topic 1.1',
    focusedUnitTitle: 'Mechanics',
  });
  const p4ChatPrompt = buildPhase4ChatPrompt({
    userPrompt: 'Why was Topic 1.1 kept as 1 segment?',
    focusedUnitTitle: 'Mechanics',
  });
  for (let b = 1; b <= 7; b++) {
    assert.match(p4EmptyPrompt, new RegExp(`\\[BLOCK ${b}:`), `p4EmptyPrompt block ${b}`);
    assert.match(p4ExistingPrompt, new RegExp(`\\[BLOCK ${b}:`), `p4ExistingPrompt block ${b}`);
    assert.match(p4EditPrompt, new RegExp(`\\[BLOCK ${b}:`), `p4EditPrompt block ${b}`);
    assert.match(p4ChatPrompt, new RegExp(`\\[BLOCK ${b}:`), `p4ChatPrompt block ${b}`);
  }
  assert.match(p4EmptyPrompt, /SINGLE-TOPIC SEQUENTIAL EXECUTION TARGET \(MANDATORY\)/);
  assert.match(p4ChatPrompt, /Do not emit `<aura_phase4_mapping>`/);

  // Evidence-First key ordering inside `<aura_phase4_mapping>`: content -> commentParts -> comment; headers -> plannedSegments -> sections -> summary; chapters before Unit summary
  const p4SchemaBlock =
    p4EmptyPrompt.match(/^\s*<aura_phase4_mapping>\n([\s\S]*?)^\s*<\/aura_phase4_mapping>/m)?.[1] ?? '';
  assert.ok(p4SchemaBlock.indexOf('"content"') < p4SchemaBlock.indexOf('"commentParts"'));
  assert.ok(p4SchemaBlock.indexOf('"commentParts"') < p4SchemaBlock.indexOf('"comment": "'));
  assert.ok(p4SchemaBlock.indexOf('"headers"') < p4SchemaBlock.indexOf('"plannedSegments"'));
  assert.ok(p4SchemaBlock.indexOf('"plannedSegments"') < p4SchemaBlock.indexOf('"sections"'));
  assert.ok(p4SchemaBlock.indexOf('"chapters": [') < p4SchemaBlock.indexOf('"summary": ['));

  // `getStageAnalysisPrompt` during Phase 4 omits conflicting Phase 6 `confirm_generation` / `proposal.breakdown` wrapper instructions
  const p4TargetSnapshot = {
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Book.md'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2Completed: true,
      phase2BCompleted: true,
      phase3Completed: true,
      phase4Completed: false,
      focusedDomainTitle: 'Mechanics',
    },
  };
  assert.equal(isOutlinePhase4Active(p4TargetSnapshot), true);
  const wrappedP4Prompt = getStageAnalysisPrompt('Outline', p4TargetSnapshot);
  assert.doesNotMatch(wrappedP4Prompt, /CRITICAL RULE FOR proposal\.breakdown AND proposal\.approach/);
  assert.match(wrappedP4Prompt, /keep `<aura_action>` set to `\{"intent":"conversation"\}` throughout Phase 4/);

  // 4. Deterministic Fallback (`buildDeterministicPhase4FromPhase3Report`), In-Place Topic Merge (`mergeEditedPhase4Report`), Read-Only Chat, and Multi-Unit Isolation
  const samplePhase3ForP4 = {
    unitId: 'unit-1',
    unitTitle: 'Mechanics',
    isExistingUnit: false,
    summary: ['Two topics in Chapter 1.'],
    chapters: [
      {
        id: 'ch-1',
        chapter: 'Kinematics',
        description: 'Motion in 1D.',
        objectives: [
          'You will be able to define speed.',
          'You will be able to explain velocity.',
          'You will be able to calculate acceleration.',
          'You will be able to evaluate motion graphs.',
        ],
        prerequisites: ['I know SI units.'],
        topics: [
          {
            id: 'tp-1-1',
            title: 'Speed and Velocity',
            sourceType: 'textbook',
            coordinates: ['file-1:4'],
            alignedObjectives: [1, 2],
            scopeNote: 'Covers scalar speed and vector velocity.',
          },
          {
            id: 'tp-1-2',
            title: 'Uniform Acceleration',
            sourceType: 'textbook',
            coordinates: ['file-1:8'],
            alignedObjectives: [3, 4],
            scopeNote: 'Covers uniform acceleration and v-t graphs.',
          },
        ],
      },
    ],
  };
  const detP4Report = buildDeterministicPhase4FromPhase3Report(samplePhase3ForP4);
  assert.equal(detP4Report.chapters.length, 1);
  assert.equal(detP4Report.chapters[0].topics.length, 2);
  assert.deepEqual(detP4Report.chapters[0].topics[0].headers, []);
  assert.equal(detP4Report.chapters[0].topics[0].plannedSegments?.length ?? 0, 0);
  assert.equal(isOutlinePhase4ReportComplete(detP4Report), false);
  assert.equal(detP4Report.progress.status, 'paused');

  // In-place edit of Topic 1.1 preserves Topic 1.2
  const editP4Snapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      ...p4TargetSnapshot.outlineSourceStatus,
      phase4FeedbackMode: 'edit',
      existingPhase4Report: detP4Report,
    },
  });
  const editedTopic1Reply = parseAnalyzedChatReply({
    rawReply: [
      '<aura_message_bubble>{"phase":4,"mode":"feedback_edit","status":"updated_in_place","heading":"Phase 4: Updated Content Mapping — Mechanics","overview":"Updated Topic 1.1 with circular-track analogy.","chaptersTree":[{"chapterTitle":"Chapter 1: Kinematics","topics":[{"topicTitle":"Topic 1.1: Speed and Velocity","headersCount":1,"plannedSegments":["Segment 1.1.1: Circular Track Speed vs. Velocity"]}]}],"nextActionPrompt":"Inspect the updated Content Mapping."}</aura_message_bubble>',
      '<aura_phase4_mapping>{"unitId":"unit-1","unitTitle":"Mechanics","chapters":[{"id":"ch-1","chapter":"Kinematics","topics":[{"id":"tp-1-1","title":"Speed and Velocity","headers":[{"id":"file-1:4","title":"1.1 Speed and Velocity","sourceType":"textbook","coordinates":["file-1:4"],"content":"Updated clean prose on circular track distance vs displacement.","commentParts":{"concept":"Distinguishes speed and velocity.","analogy":"Circular track lap.","examples":"400 m lap.","trick":"Zero displacement on closed loop.","walkthrough":"Divide by time."},"comment":"Generate notes contrasting speed and velocity on a circular track."}],"plannedSegments":[{"id":"segment-1-1-1","title":"Circular Track Speed vs. Velocity","sourceHeaderIds":["file-1:4"],"analysis":"Single segment."}]}]}]}</aura_phase4_mapping>',
      '<aura_action>{"intent":"conversation"}</aura_action>',
    ].join('\n'),
    userPrompt: 'Update Topic 1.1 with a circular-track analogy',
    snapshot: editP4Snapshot,
  });
  assert.equal(editedTopic1Reply.phase4Report?.chapters[0].topics.length, 2, 'preserves Topic 1.2 when only Topic 1.1 is edited');
  assert.equal(
    editedTopic1Reply.phase4Report?.chapters[0].topics[0].plannedSegments?.[0].title,
    'Circular Track Speed vs. Velocity',
  );
  assert.equal(editedTopic1Reply.phase4Report?.chapters[0].topics[1].title, 'Uniform Acceleration');

  // Read-only Phase 4 chat turns ignore any stray `<aura_phase4_mapping>` tag
  const chatP4Snapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      ...p4TargetSnapshot.outlineSourceStatus,
      phase4FeedbackMode: 'chat',
      existingPhase4Report: detP4Report,
    },
  });
  const chatP4Reply = parseAnalyzedChatReply({
    rawReply:
      'Topic 1.1 is 1 segment because its content is compact.\n<aura_phase4_mapping>{"unitId":"unit-1","unitTitle":"Mechanics","chapters":[{"id":"ch-1","chapter":"Changed","topics":[{"id":"tp-1-1","title":"Changed","headers":[{"id":"h1","title":"H","content":"C","comment":"D"}]}]}]}</aura_phase4_mapping>\n<aura_action>{"intent":"conversation"}</aura_action>',
    userPrompt: 'Why was Topic 1.1 kept as 1 segment?',
    snapshot: chatP4Snapshot,
  });
  assert.equal(chatP4Reply.phase4Report ?? null, null);

  // Multi-Unit Phase 4 isolation via `selectLatestPhase4ReportForUnit`
  const historyWithUnit1Phase4 = [
    {
      role: 'assistant',
      text: 'Phase 1',
      phase1Domains: [
        { id: 'dom-1', title: 'Mechanics', summary: [], alignedScope: [], missingScope: [], outOfScope: [], warnings: [] },
        { id: 'dom-2', title: 'Electricity', summary: [], alignedScope: [], missingScope: [], outOfScope: [], warnings: [] },
      ],
    },
    { role: 'user', text: 'Approved Domain "Mechanics". Proceed to Phase 2.' },
    { role: 'assistant', text: 'Phase 4 Mechanics', phase4Report: editedTopic1Reply.phase4Report },
  ];
  assert.equal(
    selectLatestPhase4ReportForUnit(historyWithUnit1Phase4, { unitId: 'unit-2', unitTitle: 'Electricity', domainTitle: 'Electricity' }),
    null,
    'Unit 2 (Electricity) does not inherit Mechanics Phase 4 report',
  );
  assert.equal(
    selectLatestPhase4ReportForUnit(historyWithUnit1Phase4, { unitId: 'unit-1', unitTitle: 'Mechanics', domainTitle: 'Mechanics' })?.unitTitle,
    'Mechanics',
  );
});

test('Outline Phase 5 modular prompt architecture: catalogue, Options A–E detection & routing, 7-block Evidence-First prompts, <aura_message_bubble> chaptersTree, deterministic Option A/B/C recovery, in-place segment edits, read-only chat, and multi-unit isolation', () => {
  // 1. Prompt Catalogue has all 4 Phase 5 modules registered
  const p5Entries = getPhase5PromptCatalogueEntries();
  assert.equal(p5Entries.length, 4);
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Input/Empty/Phase5_Prompt')?.emitsPhase5SegmentationTag,
    true,
  );
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Input/Existing/Phase5_Prompt')?.emitsPhase5SegmentationTag,
    true,
  );
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Feedback/PhaseEdits/Phase5_Edit_Prompt')?.emitsPhase5SegmentationTag,
    true,
  );
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Feedback/PhaseChats/Phase5_Chat_Prompt')?.emitsPhase5SegmentationTag,
    false,
  );

  // 2. Option Mode Detection (`detectPhase5OptionMode`) & Router (`resolveOutlinePhase5Route`)
  assert.equal(
    detectPhase5OptionMode(
      'Confirmed Content Mapping for Unit "Mechanics" (Kinematics). Proceed to Phase 5: Segmentation and use the planned micro-objective Segment titles (1–3 per Topic) from Phase 4.',
    ),
    'planned',
  );
  assert.equal(
    detectPhase5OptionMode(
      'Confirmed Content Mapping for Unit "Mechanics" (Kinematics). Proceed to Phase 5: Segmentation and use the Sections under the Topics as the Segment titles.',
    ),
    'sections',
  );
  assert.equal(
    detectPhase5OptionMode(
      'Confirmed Content Mapping for Unit "Mechanics" (Kinematics). Proceed to Phase 5: Segmentation and use the mapped Source Headings under each Topic as the Segment titles.',
    ),
    'headers',
  );
  assert.equal(
    detectPhase5OptionMode('Segment 1.1.1: Scalar Speed\nSegment 1.1.2: Vector Velocity'),
    'custom',
  );
  assert.equal(
    detectPhase5OptionMode('Keep every topic as a single segment focused on problem solving'),
    'other',
  );

  const optionCRoute = resolveOutlinePhase5Route(
    'Confirmed Content Mapping for Unit "Mechanics". Proceed to Phase 5: Segmentation and use the mapped Source Headings under each Topic as the Segment titles.',
    {
      hasExistingOutline: false,
      activePhase: 5,
      hasPhase5ReportForActiveUnit: false,
      phase4Completed: true,
    },
  );
  assert.equal(optionCRoute.routeType, 'input_empty');
  assert.equal(optionCRoute.promptId, 'PhasesMode/Input/Empty/Phase5_Prompt');
  assert.equal(optionCRoute.optionMode, 'headers');
  assert.equal(optionCRoute.matchedBy, 'initial_or_rerun');

  // Polite modal edit requests in Phase 5 route to Phase5_Edit_Prompt
  const politeP5Edit = resolveOutlinePhase5Route(
    'Can we split Segment 1.1.1 into two segments and refine the comment?',
    {
      hasExistingOutline: false,
      activePhase: 5,
      activeFeedbackPhase: 5,
      hasPhase5ReportForActiveUnit: true,
      phase4Completed: true,
    },
  );
  assert.equal(politeP5Edit.routeType, 'feedback_edit');
  assert.equal(politeP5Edit.promptId, 'PhasesMode/Feedback/PhaseEdits/Phase5_Edit_Prompt');
  assert.equal(politeP5Edit.matchedBy, 'polite_modal_edit');

  // Diagnostic wh-questions in Phase 5 route to Phase5_Chat_Prompt even when they name a mutation verb
  const chatP5Route = resolveOutlinePhase5Route(
    'Why did you split Topic 1.1 into two segments and what is the downstream-AI directive for Segment 1.1.1?',
    {
      hasExistingOutline: false,
      activePhase: 5,
      activeFeedbackPhase: 5,
      hasPhase5ReportForActiveUnit: true,
      phase4Completed: true,
    },
  );
  assert.equal(chatP5Route.routeType, 'feedback_chat');
  assert.equal(chatP5Route.promptId, 'PhasesMode/Feedback/PhaseChats/Phase5_Chat_Prompt');
  assert.equal(chatP5Route.matchedBy, 'interrogative_question');

  // Classifier prompt supports Phase 5
  const phase5HandlerPrompt = buildOutlineHandlerPrompt('What is the directive for Segment 1.1.1?', {
    hasUploadedSyllabus: true,
    hasApprovedTextbook: true,
    hasExistingOutline: false,
    activePhase: 5,
    hasPhase1Domains: true,
    phase1Completed: true,
    hasPhase5ReportForActiveUnit: true,
    activeDomainTitle: 'Mechanics',
  });
  assert.match(phase5HandlerPrompt, /Aura Outline Phase 5 Intent Router/);
  assert.match(phase5HandlerPrompt, /- hasPhase5ReportForActiveUnit: true/);
  assert.match(phase5HandlerPrompt, /"targetPhase": 5/);

  // 3. 7-Block Prompt Anatomy & Evidence-First Key Ordering across all 4 Phase 5 prompt builders
  const p5EmptyPrompt = buildPhase5EmptyPrompt({
    optionMode: 'planned',
    focusedUnitTitle: 'Mechanics',
    targetTopicPrompt: 'Target Chapter 1: "Kinematics" | Target Topic 1.1: "Speed" | Target Segment 1.1.1',
  });
  const p5ExistingPrompt = buildPhase5ExistingPrompt({
    optionMode: 'headers',
    focusedUnitTitle: 'Mechanics',
  });
  const p5EditPrompt = buildPhase5EditPrompt({
    userPrompt: 'Refine Segment 1.1.1 comment',
    focusedUnitTitle: 'Mechanics',
  });
  const p5ChatPrompt = buildPhase5ChatPrompt({
    userPrompt: 'What is the directive for Segment 1.1.1?',
    focusedUnitTitle: 'Mechanics',
  });
  for (let b = 1; b <= 7; b++) {
    assert.match(p5EmptyPrompt, new RegExp(`\\[BLOCK ${b}:`), `p5EmptyPrompt block ${b}`);
    assert.match(p5ExistingPrompt, new RegExp(`\\[BLOCK ${b}:`), `p5ExistingPrompt block ${b}`);
    assert.match(p5EditPrompt, new RegExp(`\\[BLOCK ${b}:`), `p5EditPrompt block ${b}`);
    assert.match(p5ChatPrompt, new RegExp(`\\[BLOCK ${b}:`), `p5ChatPrompt block ${b}`);
  }
  assert.match(p5EmptyPrompt, /SINGLE-TOPIC \/ SEGMENT SEQUENTIAL EXECUTION TARGET \(MANDATORY\)/);
  assert.match(p5ChatPrompt, /Do not emit `<aura_phase5_segmentation>`/);

  // Evidence-First key ordering inside `<aura_phase5_segmentation>`: analysis -> content -> comment -> summary; segments before Topic summary; chapters before Unit summary
  const p5SchemaBlock =
    p5EmptyPrompt.match(/^\s*<aura_phase5_segmentation>\n([\s\S]*?)^\s*<\/aura_phase5_segmentation>/m)?.[1] ?? '';
  assert.ok(p5SchemaBlock.indexOf('"analysis"') < p5SchemaBlock.indexOf('"content"'));
  assert.ok(p5SchemaBlock.indexOf('"content"') < p5SchemaBlock.indexOf('"comment"'));
  assert.ok(p5SchemaBlock.indexOf('"comment"') < p5SchemaBlock.indexOf('"summary": "1–2'));
  assert.ok(p5SchemaBlock.indexOf('"segments"') < p5SchemaBlock.indexOf('"summary": "2–3'));
  assert.ok(p5SchemaBlock.indexOf('"chapters": [') < p5SchemaBlock.indexOf('"summary": ['));

  // `getStageAnalysisPrompt` during Phase 5 omits conflicting Phase 6 `confirm_generation` / `proposal.breakdown` wrapper instructions
  const p5TargetSnapshot = {
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Book.md'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2Completed: true,
      phase2BCompleted: true,
      phase3Completed: true,
      phase4Completed: true,
      phase5Completed: false,
      focusedDomainTitle: 'Mechanics',
    },
  };
  assert.equal(isOutlinePhase5Active(p5TargetSnapshot), true);
  const wrappedP5Prompt = getStageAnalysisPrompt('Outline', p5TargetSnapshot);
  assert.doesNotMatch(wrappedP5Prompt, /CRITICAL RULE FOR proposal\.breakdown AND proposal\.approach/);
  assert.match(wrappedP5Prompt, /keep `<aura_action>` set to `\{"intent":"conversation"\}` throughout Phase 5/);

  // 4. Deterministic Option C (`headers`) recovery via `buildDeterministicPhase5FromPhase4Report`, In-Place Segment Edit (`mergeEditedPhase5Report`), Read-Only Chat, and Multi-Unit Isolation
  const samplePhase4ForP5 = {
    unitId: 'unit-1',
    unitTitle: 'Mechanics',
    isExistingUnit: false,
    summary: ['Mapped 2 topics.'],
    chapters: [
      {
        id: 'ch-1',
        chapter: 'Kinematics',
        topics: [
          {
            id: 'tp-1-1',
            title: 'Speed and Velocity',
            alignedObjectives: [1, 2],
            headers: [
              {
                id: 'file-1:4',
                title: '1.1 Scalar Speed vs. Vector Velocity',
                sourceType: 'textbook',
                coordinates: ['file-1:4'],
                content: 'Speed is scalar distance over time; velocity is vector displacement over time.',
                comment: 'Generate notes contrasting speed and velocity.',
                hasAllFiveParts: true,
              },
            ],
            plannedSegments: [
              {
                id: 'segment-1-1-1',
                title: 'Distance, Displacement, Speed, and Velocity',
                sourceHeaderIds: ['file-1:4'],
                analysis: 'Single cohesive segment.',
              },
            ],
          },
          {
            id: 'tp-1-2',
            title: 'Uniform Acceleration',
            alignedObjectives: [3, 4],
            headers: [
              {
                id: 'file-1:8',
                title: '1.2 Uniform Acceleration Equations',
                sourceType: 'textbook',
                coordinates: ['file-1:8'],
                content: 'Uniform acceleration is constant rate of change of velocity.',
                comment: 'Generate questions on v-t graphs and kinematic equations.',
                hasAllFiveParts: true,
              },
            ],
            plannedSegments: [
              {
                id: 'segment-1-2-1',
                title: 'Uniform Acceleration & Graphs',
                sourceHeaderIds: ['file-1:8'],
                analysis: 'Single cohesive segment.',
              },
            ],
          },
        ],
      },
    ],
  };
  const optionCFallbackSnapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      ...p5TargetSnapshot.outlineSourceStatus,
      existingPhase4Report: samplePhase4ForP5,
      phase5OptionMode: 'headers',
    },
  });
  const optionCRecoveredP5 = parseAnalyzedChatReply({
    rawReply: 'Here are the segments using your mapped source headings.\n<aura_action>{"intent":"conversation"}</aura_action>',
    userPrompt:
      'Confirmed Content Mapping for Unit "Mechanics". Proceed to Phase 5: Segmentation and use the mapped Source Headings under each Topic as the Segment titles.',
    snapshot: optionCFallbackSnapshot,
  });
  assert.equal(optionCRecoveredP5.phase5Report?.chapters[0].topics.length, 2, 'deterministically constructs Phase 5 report for Option C');
  assert.equal(
    optionCRecoveredP5.phase5Report?.chapters[0].topics[0].segments[0].title,
    '1.1 Scalar Speed vs. Vector Velocity',
  );
  assert.equal(
    optionCRecoveredP5.phase5Report?.chapters[0].topics[1].segments[0].title,
    '1.2 Uniform Acceleration Equations',
  );

  // In-place edit of Topic 1.1 preserves Topic 1.2
  const editP5Snapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      ...p5TargetSnapshot.outlineSourceStatus,
      phase5FeedbackMode: 'edit',
      existingPhase5Report: optionCRecoveredP5.phase5Report,
    },
  });
  const editedSegReply = parseAnalyzedChatReply({
    rawReply: [
      '<aura_message_bubble>{"phase":5,"mode":"feedback_edit","status":"updated_in_place","heading":"Phase 5: Updated Segmentation — Mechanics","overview":"Updated Segment 1.1.1 directive.","chaptersTree":[{"chapterTitle":"Chapter 1: Kinematics","topics":[{"topicTitle":"Topic 1.1: Speed and Velocity","segments":["Segment 1.1.1: Speed, Velocity, and Circular Track Motion"]}]}],"nextActionPrompt":"Inspect the updated Segmentation."}</aura_message_bubble>',
      '<aura_phase5_segmentation>{"unitId":"unit-1","unitTitle":"Mechanics","chapters":[{"id":"ch-1","chapter":"Kinematics","topics":[{"id":"tp-1-1","title":"Speed and Velocity","segments":[{"id":"segment-1-1-1","title":"Speed, Velocity, and Circular Track Motion","sourceHeaderIds":["file-1:4"],"analysis":"Updated analysis.","content":"Updated clean prose.","comment":"Updated English directive with circular track."}]}]}]}</aura_phase5_segmentation>',
      '<aura_action>{"intent":"conversation"}</aura_action>',
    ].join('\n'),
    userPrompt: 'Rename Segment 1.1.1 to Speed, Velocity, and Circular Track Motion',
    snapshot: editP5Snapshot,
  });
  assert.equal(editedSegReply.phase5Report?.chapters[0].topics.length, 2, 'preserves Topic 1.2 when only Topic 1.1 is edited');
  assert.equal(
    editedSegReply.phase5Report?.chapters[0].topics[0].segments[0].title,
    'Speed, Velocity, and Circular Track Motion',
  );
  assert.equal(
    editedSegReply.phase5Report?.chapters[0].topics[1].segments[0].title,
    '1.2 Uniform Acceleration Equations',
  );

  // Read-only Phase 5 chat turns ignore any stray `<aura_phase5_segmentation>` tag
  const chatP5Snapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      ...p5TargetSnapshot.outlineSourceStatus,
      phase5FeedbackMode: 'chat',
      existingPhase5Report: optionCRecoveredP5.phase5Report,
    },
  });
  const chatP5Reply = parseAnalyzedChatReply({
    rawReply:
      'Segment 1.1.1 contrasts scalar and vector motion.\n<aura_phase5_segmentation>{"unitId":"unit-1","unitTitle":"Mechanics","chapters":[{"id":"ch-1","chapter":"Changed","topics":[{"id":"tp-1-1","title":"Changed","segments":[{"id":"s1","title":"Changed","content":"C","comment":"D"}]}]}]}</aura_phase5_segmentation>\n<aura_action>{"intent":"conversation"}</aura_action>',
    userPrompt: 'What is the directive for Segment 1.1.1?',
    snapshot: chatP5Snapshot,
  });
  assert.equal(chatP5Reply.phase5Report ?? null, null);

  // Multi-Unit Phase 5 isolation via `selectLatestPhase5ReportForUnit`
  const historyWithUnit1Phase5 = [
    {
      role: 'assistant',
      text: 'Phase 1',
      phase1Domains: [
        { id: 'dom-1', title: 'Mechanics', summary: [], alignedScope: [], missingScope: [], outOfScope: [], warnings: [] },
        { id: 'dom-2', title: 'Electricity', summary: [], alignedScope: [], missingScope: [], outOfScope: [], warnings: [] },
      ],
    },
    { role: 'user', text: 'Approved Domain "Mechanics". Proceed to Phase 2.' },
    { role: 'assistant', text: 'Phase 5 Mechanics', phase5Report: editedSegReply.phase5Report },
  ];
  assert.equal(
    selectLatestPhase5ReportForUnit(historyWithUnit1Phase5, { unitId: 'unit-2', unitTitle: 'Electricity', domainTitle: 'Electricity' }),
    null,
    'Unit 2 (Electricity) does not inherit Mechanics Phase 5 report',
  );
  assert.equal(
    selectLatestPhase5ReportForUnit(historyWithUnit1Phase5, { unitId: 'unit-1', unitTitle: 'Mechanics', domainTitle: 'Mechanics' })?.unitTitle,
    'Mechanics',
  );
});

test('Outline Phase 6 modular prompt architecture: catalogue (all 28 entries), deterministic router, 7-block Evidence-First prompts, <aura_message_bubble> compilationHighlights, deterministic proposal builder, and read-only chat enforcement', () => {
  // 1. Prompt Catalogue has all 4 Phase 6 modules registered (total 28 entries across Phases 1–6 + SurgicalMode)
  const p6Entries = getPhase6PromptCatalogueEntries();
  assert.equal(p6Entries.length, 4);
  assert.equal(OUTLINE_PROMPT_CATALOGUE.length, 28);
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Input/Empty/Phase6_Prompt')?.emitsPhase6ConfirmGeneration,
    true,
  );
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Input/Existing/Phase6_Prompt')?.emitsPhase6ConfirmGeneration,
    true,
  );
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Feedback/PhaseEdits/Phase6_Edit_Prompt')?.emitsPhase6ConfirmGeneration,
    true,
  );
  assert.equal(
    getOutlinePromptCatalogueEntry('PhasesMode/Feedback/PhaseChats/Phase6_Chat_Prompt')?.emitsPhase6ConfirmGeneration,
    false,
  );

  // 2. Deterministic Router (`resolveOutlinePhase6Route`)
  const initP6Route = resolveOutlinePhase6Route(
    'Confirmed Segmentation for Unit "Mechanics" (Kinematics). Proceed to Phase 6: Schema Compilation.',
    {
      hasExistingOutline: false,
      activePhase: 6,
      hasPendingPhase6Proposal: false,
      phase5Completed: true,
    },
  );
  assert.equal(initP6Route.routeType, 'input_empty');
  assert.equal(initP6Route.promptId, 'PhasesMode/Input/Empty/Phase6_Prompt');
  assert.equal(initP6Route.matchedBy, 'initial_or_rerun');

  const existingP6Route = resolveOutlinePhase6Route(
    'Confirmed Segmentation for Unit "Mechanics". Proceed to Phase 6: Schema Compilation.',
    {
      hasExistingOutline: true,
      activePhase: 6,
      hasPendingPhase6Proposal: false,
      phase5Completed: true,
    },
  );
  assert.equal(existingP6Route.routeType, 'input_existing');
  assert.equal(existingP6Route.promptId, 'PhasesMode/Input/Existing/Phase6_Prompt');

  // Polite modal edit requests on a pending Phase 6 proposal route to Phase6_Edit_Prompt
  const politeP6Edit = resolveOutlinePhase6Route(
    'Can we update the compilation proposal to preserve custom Bibliography notes?',
    {
      hasExistingOutline: false,
      activePhase: 6,
      activeFeedbackPhase: 6,
      hasPendingPhase6Proposal: true,
      phase5Completed: true,
    },
  );
  assert.equal(politeP6Edit.routeType, 'feedback_edit');
  assert.equal(politeP6Edit.promptId, 'PhasesMode/Feedback/PhaseEdits/Phase6_Edit_Prompt');
  assert.equal(politeP6Edit.matchedBy, 'polite_modal_edit');

  // Diagnostic wh-questions in Phase 6 route to Phase6_Chat_Prompt
  const chatP6Route = resolveOutlinePhase6Route(
    'What gets written to Aura_Bibliography when I approve Phase 6?',
    {
      hasExistingOutline: false,
      activePhase: 6,
      activeFeedbackPhase: 6,
      hasPendingPhase6Proposal: true,
      phase5Completed: true,
    },
  );
  assert.equal(chatP6Route.routeType, 'feedback_chat');
  assert.equal(chatP6Route.promptId, 'PhasesMode/Feedback/PhaseChats/Phase6_Chat_Prompt');
  assert.equal(chatP6Route.matchedBy, 'interrogative_question');

  // Classifier prompt supports Phase 6
  const phase6HandlerPrompt = buildOutlineHandlerPrompt('What gets written to Aura_Bibliography?', {
    hasUploadedSyllabus: true,
    hasApprovedTextbook: true,
    hasExistingOutline: false,
    activePhase: 6,
    hasPhase1Domains: true,
    phase1Completed: true,
    hasPendingPhase6Proposal: true,
    activeDomainTitle: 'Mechanics',
  });
  assert.match(phase6HandlerPrompt, /Aura Outline Phase 6 Intent Router/);
  assert.match(phase6HandlerPrompt, /- hasPendingPhase6Proposal: true/);
  assert.match(phase6HandlerPrompt, /"targetPhase": 6/);

  // 3. 7-Block Prompt Anatomy & Evidence-First Key Ordering across all 4 Phase 6 prompt builders
  const p6EmptyPrompt = buildPhase6EmptyPrompt({
    focusedUnitTitle: 'Mechanics',
  });
  const p6ExistingPrompt = buildPhase6ExistingPrompt({
    focusedUnitTitle: 'Mechanics',
  });
  const p6EditPrompt = buildPhase6EditPrompt({
    userPrompt: 'Preserve custom Bibliography notes',
    focusedUnitTitle: 'Mechanics',
  });
  const p6ChatPrompt = buildPhase6ChatPrompt({
    userPrompt: 'What gets written to Aura_Bibliography?',
    focusedUnitTitle: 'Mechanics',
  });
  for (let b = 1; b <= 7; b++) {
    assert.match(p6EmptyPrompt, new RegExp(`\\[BLOCK ${b}:`), `p6EmptyPrompt block ${b}`);
    assert.match(p6ExistingPrompt, new RegExp(`\\[BLOCK ${b}:`), `p6ExistingPrompt block ${b}`);
    assert.match(p6EditPrompt, new RegExp(`\\[BLOCK ${b}:`), `p6EditPrompt block ${b}`);
    assert.match(p6ChatPrompt, new RegExp(`\\[BLOCK ${b}:`), `p6ChatPrompt block ${b}`);
  }
  assert.match(p6ChatPrompt, /Do not emit `"intent": "confirm_generation"`/);

  // Evidence-First key ordering inside `<aura_action>` proposal: breakdown & approach precede title, summary, objective
  const p6ActionBlock =
    p6EmptyPrompt.match(/^\s*<aura_action>\n([\s\S]*?)^\s*<\/aura_action>/m)?.[1] ?? '';
  assert.ok(p6ActionBlock.indexOf('"breakdown"') < p6ActionBlock.indexOf('"title"'));
  assert.ok(p6ActionBlock.indexOf('"approach"') < p6ActionBlock.indexOf('"summary"'));

  // `getStageAnalysisPrompt` during Phase 6 uses the clean 7-block Phase 6 wrapper
  const p6TargetSnapshot = {
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Physics_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Physics_Book.md'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2Completed: true,
      phase2ACompleted: true,
      phase2BCompleted: true,
      phase3Completed: true,
      phase4Completed: true,
      phase5Completed: true,
      focusedDomainTitle: 'Mechanics',
    },
  };
  assert.equal(isOutlinePhase6Active(p6TargetSnapshot), true);
  const wrappedP6Prompt = getStageAnalysisPrompt('Outline', p6TargetSnapshot);
  assert.match(wrappedP6Prompt, /Outline Phase 6 — Modular 7-Block Schema Compilation Specification/);

  // 4. Deterministic Phase 6 proposal builder, `<aura_message_bubble>` parsing, and read-only chat enforcement
  const detProposal = buildDeterministicPhase6Proposal('Mechanics', false, 'PHASE 5 SEGMENTS...', 'Keep custom notes');
  assert.equal(detProposal.title, 'Phase 6: Schema Compilation');
  assert.equal(detProposal.subtitle, 'Mechanics');
  assert.equal(detProposal.breakdown.length, 5);
  assert.match(detProposal.summary, /^This proposal will compile/);

  const chatP6Snapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      ...p6TargetSnapshot.outlineSourceStatus,
      phase6FeedbackMode: 'chat',
    },
  });
  const chatP6Reply = parseAnalyzedChatReply({
    rawReply: [
      '<aura_message_bubble>{"phase":6,"mode":"feedback_chat","status":"answered","heading":"Phase 6 Diagnostic: Aura_Bibliography Sync","overview":"Only refined Phase 4 header prose is written to Aura_Bibliography.content.","highlights":[{"label":"Aura_Bibliography.content","summary":"Receives Phase 4 header content."}],"nextActionPrompt":"Click Approve & Generate when ready."}</aura_message_bubble>',
      '<aura_action>{"intent":"confirm_generation"}</aura_action>',
    ].join('\n'),
    userPrompt: 'What gets written to Aura_Bibliography when I approve Phase 6?',
    snapshot: chatP6Snapshot,
  });
  assert.equal(chatP6Reply.intent, 'conversation', 'read-only Phase 6 chat turn never produces a confirm_generation card');
  assert.equal(chatP6Reply.confirmAction, undefined);
  assert.match(chatP6Reply.text, /### Phase 6 Diagnostic: Aura_Bibliography Sync/);
});

test('End-to-end Outline Phases 1 -> 2 -> 3 -> 4 -> 5 -> 6 runtime prompt dispatch & reply pipeline simulation', () => {
  const baseStatus = {
    hasExistingOutline: false,
    hasUploadedSyllabus: true,
    uploadedSyllabusNames: ['IGCSE_Physics_Syllabus.pdf'],
    markedDocCount: 1,
    markedDocNames: ['IGCSE_Physics_Book.md'],
    sourceDocCount: 0,
    sourceDocNames: [],
    sourceDocApproved: false,
    phase1Completed: false,
    phase2Completed: false,
    phase2ACompleted: false,
    phase2BCompleted: false,
    phase3Completed: false,
    phase4Completed: false,
    phase5Completed: false,
    focusedDomainTitle: 'Mechanics',
  };
  const makeSnap = overrides => ({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    targetReady: true,
    outlineSourceStatus: { ...baseStatus, ...overrides },
  });

  // Phase 1 Input, Edit, and Chat dispatch through `getStageAnalysisPrompt`
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: false })),
    /Outline Phase 1 — Modular 7-Block Curriculum Specification[\s\S]*Greenfield Syllabus Alignment & Gap Analysis/,
  );
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase1FeedbackMode: 'edit' })),
    /Feedback\/PhaseEdits\/Phase1_Edit_Prompt/,
  );
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase1FeedbackMode: 'chat' })),
    /Feedback\/PhaseChats\/Phase1_Chat_Prompt/,
  );

  // Phase 2 Input, Edit, and Chat dispatch through `getStageAnalysisPrompt`
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase2BCompleted: false })),
    /Outline Phase 2 — Modular 7-Block Curriculum Specification[\s\S]*Greenfield Course Structure: Units & Chapters/,
  );
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase2BCompleted: false, phase2FeedbackMode: 'edit' })),
    /Feedback\/PhaseEdits\/Phase2_Edit_Prompt/,
  );
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase2BCompleted: false, phase2FeedbackMode: 'chat' })),
    /Feedback\/PhaseChats\/Phase2_Chat_Prompt/,
  );

  // Phase 3 Input, Edit, and Chat dispatch through `getStageAnalysisPrompt`
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase2Completed: true, phase2BCompleted: true, phase3Completed: false })),
    /Outline Phase 3 — Modular 7-Block Curriculum Specification[\s\S]*Greenfield Chapter Pedagogical Contents/,
  );
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase2Completed: true, phase2BCompleted: true, phase3Completed: false, phase3FeedbackMode: 'edit' })),
    /Feedback\/PhaseEdits\/Phase3_Edit_Prompt/,
  );
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase2Completed: true, phase2BCompleted: true, phase3Completed: false, phase3FeedbackMode: 'chat' })),
    /Feedback\/PhaseChats\/Phase3_Chat_Prompt/,
  );

  // Phase 4 Input, Edit, and Chat dispatch through `getStageAnalysisPrompt`
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase2Completed: true, phase2BCompleted: true, phase3Completed: true, phase4Completed: false })),
    /Outline Phase 4 — Modular 7-Block Curriculum Specification[\s\S]*Greenfield Content Mapping & Micro-Objective Segmenting/,
  );
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase2Completed: true, phase2BCompleted: true, phase3Completed: true, phase4Completed: false, phase4FeedbackMode: 'edit' })),
    /Feedback\/PhaseEdits\/Phase4_Edit_Prompt/,
  );
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase2Completed: true, phase2BCompleted: true, phase3Completed: true, phase4Completed: false, phase4FeedbackMode: 'chat' })),
    /Feedback\/PhaseChats\/Phase4_Chat_Prompt/,
  );

  // Phase 5 Input, Edit, and Chat dispatch through `getStageAnalysisPrompt`
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase2Completed: true, phase2BCompleted: true, phase3Completed: true, phase4Completed: true, phase5Completed: false })),
    /Outline Phase 5 — Modular 7-Block Curriculum Specification[\s\S]*Greenfield Micro-Objective Segmentation/,
  );
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase2Completed: true, phase2BCompleted: true, phase3Completed: true, phase4Completed: true, phase5Completed: false, phase5FeedbackMode: 'edit' })),
    /Feedback\/PhaseEdits\/Phase5_Edit_Prompt/,
  );
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase2Completed: true, phase2BCompleted: true, phase3Completed: true, phase4Completed: true, phase5Completed: false, phase5FeedbackMode: 'chat' })),
    /Feedback\/PhaseChats\/Phase5_Chat_Prompt/,
  );

  // Phase 6 Input, Edit, and Chat dispatch through `getStageAnalysisPrompt`
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase2Completed: true, phase2ACompleted: true, phase2BCompleted: true, phase3Completed: true, phase4Completed: true, phase5Completed: true })),
    /Outline Phase 6 — Modular 7-Block Schema Compilation Specification[\s\S]*Greenfield Schema Compilation/,
  );
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase2Completed: true, phase2ACompleted: true, phase2BCompleted: true, phase3Completed: true, phase4Completed: true, phase5Completed: true, phase6FeedbackMode: 'edit', hasPendingPhase6Proposal: true })),
    /Feedback\/PhaseEdits\/Phase6_Edit_Prompt/,
  );
  assert.match(
    getStageAnalysisPrompt('Outline', makeSnap({ phase1Completed: true, phase2Completed: true, phase2ACompleted: true, phase2BCompleted: true, phase3Completed: true, phase4Completed: true, phase5Completed: true, phase6FeedbackMode: 'chat', hasPendingPhase6Proposal: true })),
    /Feedback\/PhaseChats\/Phase6_Chat_Prompt/,
  );
});

test('Outline SurgicalMode modular prompt architecture: catalogue, target-level detector, router, 7-block Evidence-First prompts, <aura_message_bubble> surgicalHighlights, and confirm_generation unlocking', () => {
  // 1. Prompt Catalogue has all 4 SurgicalMode entries registered
  const surgicalEntries = getSurgicalPromptCatalogueEntries();
  assert.equal(surgicalEntries.length, 4);
  assert.equal(
    getOutlinePromptCatalogueEntry('SurgicalMode/Unit_Surgical_Prompt')?.emitsSurgicalConfirmGeneration,
    true,
  );
  assert.equal(
    getOutlinePromptCatalogueEntry('SurgicalMode/Chapter_Surgical_Prompt')?.emitsSurgicalConfirmGeneration,
    true,
  );
  assert.equal(
    getOutlinePromptCatalogueEntry('SurgicalMode/Topic_Surgical_Prompt')?.emitsSurgicalConfirmGeneration,
    true,
  );
  assert.equal(
    getOutlinePromptCatalogueEntry('SurgicalMode/Segment_Surgical_Prompt')?.emitsSurgicalConfirmGeneration,
    true,
  );

  // 2. Target-level detection (`detectOutlineSurgicalTargetLevel`) & Router (`resolveOutlineSurgicalRoute`)
  assert.equal(detectOutlineSurgicalTargetLevel('Surgically rename Unit 1 to Forces and Motion'), 'Unit');
  assert.equal(detectOutlineSurgicalTargetLevel('Surgically update Chapter 2 description and Objective 3'), 'Chapter');
  assert.equal(detectOutlineSurgicalTargetLevel('Surgically add a Topic on Free Fall and update Header 1.2'), 'Topic');
  assert.equal(detectOutlineSurgicalTargetLevel('Surgically split Segment 1.1.2 into two segments'), 'Segment');

  const segRoute = resolveOutlineSurgicalRoute('Surgically refine Segment 1.1.1 comment', {
    hasExistingOutline: true,
  });
  assert.equal(segRoute.routeType, 'surgical_segment');
  assert.equal(segRoute.promptId, 'SurgicalMode/Segment_Surgical_Prompt');
  assert.equal(segRoute.targetLevel, 'Segment');

  // 3. 7-Block Prompt Anatomy & Evidence-First Key Ordering across all 4 SurgicalMode prompt builders
  const unitSurgicalPrompt = buildUnitSurgicalPrompt({
    userPrompt: 'Rename Unit 1 to Forces and Motion',
    focusedUnitTitle: 'Mechanics',
  });
  const chapterSurgicalPrompt = buildChapterSurgicalPrompt({
    userPrompt: 'Update Chapter 1 description and Objective 4',
    focusedChapterTitle: 'Kinematics',
  });
  const topicSurgicalPrompt = buildTopicSurgicalPrompt({
    userPrompt: 'Update Topic 1.1 Header 1.1 comment',
    focusedTopicTitle: 'Speed and Velocity',
  });
  const segmentSurgicalPrompt = buildSegmentSurgicalPrompt({
    userPrompt: 'Refine Segment 1.1.1 directive',
    focusedSegmentTitle: 'Speed vs. Velocity',
  });
  for (let b = 1; b <= 7; b++) {
    assert.match(unitSurgicalPrompt, new RegExp(`\\[BLOCK ${b}:`), `unitSurgicalPrompt block ${b}`);
    assert.match(chapterSurgicalPrompt, new RegExp(`\\[BLOCK ${b}:`), `chapterSurgicalPrompt block ${b}`);
    assert.match(topicSurgicalPrompt, new RegExp(`\\[BLOCK ${b}:`), `topicSurgicalPrompt block ${b}`);
    assert.match(segmentSurgicalPrompt, new RegExp(`\\[BLOCK ${b}:`), `segmentSurgicalPrompt block ${b}`);
  }
  for (const p of [unitSurgicalPrompt, chapterSurgicalPrompt, topicSurgicalPrompt, segmentSurgicalPrompt]) {
    const actionBlock = p.match(/^\s*<aura_action>\n([\s\S]*?)^\s*<\/aura_action>/m)?.[1] ?? '';
    assert.ok(actionBlock.indexOf('"breakdown"') < actionBlock.indexOf('"title"'));
    assert.ok(actionBlock.indexOf('"approach"') < actionBlock.indexOf('"summary"'));
  }

  // 4. `getStageAnalysisPrompt` dispatches to SurgicalMode and `parseAnalyzedChatReply` unlocks `confirm_generation`
  const surgicalTargetSnapshot = {
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetReady: true,
    targetId: '11111111-1111-4111-8111-111111111111',
    chapterTitle: 'Kinematics',
    outlineSourceStatus: {
      hasExistingOutline: true,
      hasUploadedSyllabus: false,
      uploadedSyllabusNames: [],
      markedDocCount: 1,
      markedDocNames: ['Physics_Book.md'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: false,
      surgicalTargetLevel: 'Chapter',
      focusedDomainTitle: 'Mechanics',
    },
  };
  assert.equal(isOutlineSurgicalModeActive(surgicalTargetSnapshot), true);
  const wrappedSurgicalPrompt = getStageAnalysisPrompt('Outline', surgicalTargetSnapshot);
  assert.match(wrappedSurgicalPrompt, /Outline Surgical Mode — Modular 7-Block Chapter-Level Specification/);
  assert.match(wrappedSurgicalPrompt, /SurgicalMode\/Chapter_Surgical_Prompt/);

  const surgicalRequestSnapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 10',
    subjectName: 'Physics',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 1,
    outlineSourceStatus: surgicalTargetSnapshot.outlineSourceStatus,
  });
  const surgicalReply = parseAnalyzedChatReply({
    rawReply: [
      '<aura_message_bubble>{"phase":"surgical","targetLevel":"Chapter","mode":"surgical_chapter","status":"awaiting_review","heading":"Outline Surgical Chapter Edit — Kinematics","overview":"Prepared a surgical Chapter edit for Kinematics.","surgicalHighlights":[{"label":"Chapter ch_kin","summary":"Updates description and Objective 4."}],"nextActionPrompt":"Click Approve & Generate below."}</aura_message_bubble>',
      '<aura_action>{"intent":"confirm_generation","proposal":{"breakdown":[{"label":"Step 1: Locate Target Chapter","details":"Target ch_kin\\nLock sibling Chapters"},{"label":"Step 2: Update Metadata","details":"Update description\\nUpdate Objective 4"},{"label":"Step 3: Preserve Child Topics","details":"Keep Topics\\nKeep Segments"},{"label":"Step 4: Open Review Sandbox","details":"Verify schema\\nOpen Review"}],"approach":[{"label":"Strict Blast-Radius Lock","details":"Modify only ch_kin\\nZero collateral changes"},{"label":"Permanent ID Conservation","details":"Preserve all IDs\\nMaintain 1-based index_id"}],"title":"Outline (Surgical Chapter Edit): Kinematics","summary":"This proposal will surgically update Chapter Kinematics.","objective":"Update ch_kin metadata."},"summary":"This proposal will surgically update Chapter Kinematics.","refinedPrompt":"Surgically update Chapter ch_kin."}</aura_action>',
    ].join('\n'),
    userPrompt: 'Surgically update Chapter 1 Kinematics description and Objective 4',
    snapshot: surgicalRequestSnapshot,
  });
  assert.equal(surgicalReply.intent, 'confirm_generation', 'SurgicalMode unlocks confirm_generation on an existing Outline');
  assert.ok(surgicalReply.confirmAction);
  assert.match(surgicalReply.text, /### Outline Surgical Chapter Edit\n#### Kinematics/);
});

test('Phase 4 Marked-Document Source-Header Extraction, OCR/Markdown Artifact Cleanup, and Specific Content Anchoring', () => {
  // 1. cleanMappedContentProse strips markdown symbols, OCR line-wrap hyphenation, HTML tags/entities, links/images, table pipes, and echoed coordinate tags while preserving exact source language & wording
  const noisyFrenchSource = [
    '### 2.3 La photosyn- ',
    'thèse et le bilan énergétique [id: bib-fr-1:84]',
    '',
    'La **photosynthèse** convertit l’énergie lumineuse en *énergie chimique* selon l’équation `6 CO2 + 6 H2O -> C6H12O6 + 6 O2`.<br/>',
    '![Schéma du chloroplaste](https://example.com/chloroplaste.png)',
    'Voir aussi [les réactions photochimiques](https://example.com/thylakoide) dans la membrane des thylakoïdes &nbsp; (&gt; 95 % d’efficacité).',
    '| Phase | Lieu | Produit clé |',
    '| :--- | :---: | ---: |',
    '| Photochimique | Thylakoïde | ATP &amp; NADPH |',
    '---',
    'Page 42 of 310',
  ].join('\n');

  const cleanedFrench = cleanMappedContentProse(noisyFrenchSource);
  assert.match(cleanedFrench, /2\.3 La photosynthèse et le bilan énergétique/);
  assert.match(
    cleanedFrench,
    /La photosynthèse convertit l’énergie lumineuse en énergie chimique selon l’équation 6 CO2 \+ 6 H2O -> C6H12O6 \+ 6 O2\./,
  );
  assert.match(cleanedFrench, /les réactions photochimiques dans la membrane des thylakoïdes/);
  assert.match(cleanedFrench, /Photochimique — Thylakoïde — ATP & NADPH/);
  assert.doesNotMatch(cleanedFrench, /\[id:\s*bib-fr-1:84\]/i);
  assert.doesNotMatch(cleanedFrench, /[*#`]|<br|!\[Schéma|Page 42 of 310/i);

  // 2. extractMatchedMarkedDocumentSectionsForTopic matches headers by BOTH exact [id: fileId:position] coordinate AND Topic Title <-> Header Title (even past 20,000 characters)
  const fillerLines = Array.from({ length: 450 }, (_, i) => `Ligne de remplissage numéro ${i + 1} avec du texte pédagogique détaillé pour dépasser vingt mille caractères.`);
  const deepMarkdownLines = [
    '# Chapitre 1 : Introduction générale',
    'Texte introductif du chapitre.',
    ...fillerLines,
    '## 1.4 Conservation de la quantité de mouvement lors des collisions',
    'Dans un système isolé, la quantité de mouvement totale p = m·v demeure strictement constante avant et après toute collision élastique ou inélastique.',
    'Lors d’un choc parfaitement inélastique entre un chariot de 2,0 kg à 3,0 m/s et un chariot immobile de 1,0 kg, la vitesse finale commune vaut v_f = 6,0 / 3,0 = 2,0 m/s.',
    '### Application aux propulseurs spatiaux',
    'Une fusée éjectant des gaz vers l’arrière subit une poussée égale et opposée par conservation de la quantité de mouvement.',
    '## 1.5 Énergie potentielle élastique',
    'Un ressort de raideur k stocke E_p = 1/2 k x^2.',
  ];
  const targetHeadingPos = 2 + fillerLines.length; // line index of `## 1.4 Conservation de la quantité de mouvement lors des collisions`
  const nextHeadingPos = targetHeadingPos + 5; // line index of `## 1.5 Énergie potentielle élastique`
  const deepMarkdown = deepMarkdownLines.join('\n');
  assert.ok(deepMarkdown.length > 25000, 'test markdown exceeds 20,000-char attachment truncation limit');

  const markedDocs = [
    {
      id: 'bib-phys-fr',
      title: 'Physique_Mécanique_Marked.md',
      heading_index: [
        { level: 1, text: 'Chapitre 1 : Introduction générale', position: 0 },
        {
          level: 2,
          text: '1.4 Conservation de la quantité de mouvement lors des collisions',
          position: targetHeadingPos,
        },
        { level: 3, text: 'Application aux propulseurs spatiaux', position: targetHeadingPos + 3 },
        { level: 2, text: '1.5 Énergie potentielle élastique', position: nextHeadingPos },
      ],
      markdown: deepMarkdown,
    },
  ];

  // Match by coordinate ID
  const matchedByCoordinate = extractMatchedMarkedDocumentSectionsForTopic(
    {
      topicId: 'topic-1-4',
      topicTitle: 'Topic 1.4: Momentum Conservation',
      coordinates: [`bib-phys-fr:${targetHeadingPos}`],
    },
    markedDocs,
  );
  assert.equal(matchedByCoordinate.length, 1);
  assert.equal(matchedByCoordinate[0].id, `bib-phys-fr:${targetHeadingPos}`);
  assert.equal(matchedByCoordinate[0].matchKind, 'coordinate');
  assert.match(matchedByCoordinate[0].cleanedContent, /chariot de 2,0 kg à 3,0 m\/s/);
  assert.match(matchedByCoordinate[0].cleanedContent, /Application aux propulseurs spatiaux/);
  assert.doesNotMatch(matchedByCoordinate[0].cleanedContent, /Un ressort de raideur k/);

  // Match by Topic Title <-> Header Title even when coordinates are missing
  const matchedByTitle = extractMatchedMarkedDocumentSectionsForTopic(
    {
      topicId: 'topic-1-4',
      topicTitle: 'Topic 1.4: Conservation de la quantité de mouvement lors des collisions',
      coordinates: [],
    },
    markedDocs,
  );
  assert.equal(matchedByTitle.length, 1);
  assert.equal(matchedByTitle[0].id, `bib-phys-fr:${targetHeadingPos}`);
  assert.equal(matchedByTitle[0].matchKind, 'title');
  assert.match(matchedByTitle[0].cleanedContent, /v_f = 6,0 \/ 3,0 = 2,0 m\/s/);

  const formattedPromptBlock = formatMatchedMarkedDocumentSectionsPrompt(matchedByTitle);
  assert.match(formattedPromptBlock, /VERBATIM MATCHED MARKED-DOCUMENT SOURCE PASSAGES FOR THIS TOPIC/);
  assert.match(formattedPromptBlock, new RegExp(`\\[id: bib-phys-fr:${targetHeadingPos}\\]`));

  // 3. mergeOutlinePhase4TopicIntoReport anchors overly brief/generic LLM content to the specific cleaned Marked-Document passage
  const p3Report = {
    unitId: 'unit-1',
    unitTitle: 'Mécanique',
    summary: ['Résumé'],
    chapters: [
      {
        id: 'chapter-1',
        chapter: 'Quantité de mouvement',
        description: 'Description conceptuelle.',
        objectives: [
          'You will be able to define linear momentum.',
          'You will be able to calculate momentum in collisions.',
          'You will be able to analyze inelastic collisions.',
          'You will be able to evaluate propulsion systems.',
        ],
        prerequisites: ['I know how to calculate velocity.'],
        topics: [
          {
            id: 'topic-1-4',
            title: 'Conservation de la quantité de mouvement lors des collisions',
            sourceType: 'textbook',
            coordinates: [`bib-phys-fr:${targetHeadingPos}`],
            alignedObjectives: [1, 2, 3, 4],
          },
        ],
      },
    ],
  };
  const baseP4 = createOutlinePhase4SkeletonReport(p3Report);
  const targets = buildOutlinePhase4TopicTargets(p3Report);
  const genericIncomingP4 = {
    unitId: 'unit-1',
    unitTitle: 'Mécanique',
    summary: ['Mapped 1 topic.'],
    chapters: [
      {
        id: 'chapter-1',
        chapter: 'Quantité de mouvement',
        topics: [
          {
            id: 'topic-1-4',
            title: 'Conservation de la quantité de mouvement lors des collisions',
            headers: [
              {
                id: `bib-phys-fr:${targetHeadingPos}`,
                title: '1.4 Conservation de la quantité de mouvement lors des collisions',
                sourceType: 'textbook',
                coordinates: [`bib-phys-fr:${targetHeadingPos}`],
                content: 'Résumé générique trop court.',
                comment:
                  'Generate notes, worked examples, and questions that establish conservation of linear momentum in isolated collisions, require computing post-collision velocity for inelastic two-cart systems, and connect recoil momentum to rocket propulsion.',
                hasAllFiveParts: true,
              },
            ],
          },
        ],
      },
    ],
  };
  const mergedP4 = mergeOutlinePhase4TopicIntoReport(
    baseP4,
    targets[0],
    genericIncomingP4,
    'completed',
    {
      targetTopicKeys: [],
      matchedSourceSections: matchedByCoordinate,
    },
  );
  const mergedHeader = mergedP4.chapters[0].topics[0].headers[0];
  assert.equal(mergedHeader.coordinates[0], `bib-phys-fr:${targetHeadingPos}`);
  assert.match(
    mergedHeader.content,
    /Lors d’un choc parfaitement inélastique entre un chariot de 2,0 kg à 3,0 m\/s/,
    'Restores the specific Marked-Document passage instead of keeping a generic one-line summary',
  );
  assert.match(mergedHeader.comment, /^Generate notes, worked examples, and questions/);
});

test('Strict <aura_message_bubble> & <auramessagebubble> envelope normalization: parses attribute-style and unclosed-> tags into clean Markdown without leaking raw tags or attribute lines', () => {
  const malformedGateReply = [
    '<aura_message_bubble',
    'mode="input_gate"',
    'status="awaiting_input"',
    'heading="Phase 1 Prerequisite: Official',
    'Syllabus Required"',
    'To begin Phase 1 alignment for the French curriculum outline, please upload the official syllabus using the `+` **button** in the chatbox (you can upload from your computer or attach from previously uploaded files). This syllabus is essential to ensure proper cross-referencing and gap analysis against the textbook.',
    '',
    'Currently, there is 1 marked textbook document available: *A Guide To The Study Of French: For Basic 4*. Once the syllabus is uploaded, Phase 1 can proceed.',
    '',
    'Thank you!',
    '</aura_message_bubble>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
  ].join('\n');

  // 1. parsePhase1MessageBubble recovers structured payload and clean Markdown
  const parsedBubble = parsePhase1MessageBubble(malformedGateReply);
  assert.ok(parsedBubble.payload);
  assert.equal(parsedBubble.payload.mode, 'input_gate');
  assert.equal(parsedBubble.payload.status, 'awaiting_input');
  assert.equal(parsedBubble.payload.heading, 'Phase 1 Prerequisite: Official Syllabus Required');
  assert.match(parsedBubble.markdown ?? '', /^### Phase 1 Prerequisite: Official Syllabus Required/m);
  assert.match(parsedBubble.markdown ?? '', /A Guide To The Study Of French: For Basic 4/);
  assert.doesNotMatch(parsedBubble.markdown ?? '', /<aura_?message_?bubble|mode="input_gate"|status="awaiting_input"|heading="/i);

  // 2. parseAnalyzedChatReply produces clean text with zero raw tags or attribute lines
  const gateSnapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Basic 4',
    subjectName: 'French',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: false,
      uploadedSyllabusNames: [],
      markedDocCount: 1,
      markedDocNames: ['A Guide To The Study Of French: For Basic 4'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: false,
    },
  });
  const analyzed = parseAnalyzedChatReply({
    rawReply: malformedGateReply,
    userPrompt: 'Start Phase 1',
    snapshot: gateSnapshot,
  });
  assert.equal(analyzed.intent, 'conversation');
  assert.match(analyzed.text, /^### Phase 1 Prerequisite: Official Syllabus Required/m);
  assert.doesNotMatch(analyzed.text, /<aura_?message_?bubble|mode=|status=|heading=/i);

  // 3. Legacy stored messages where underscores were already stripped (<auramessagebubble ... </auramessagebubble>) are cleaned on restore via fromStoredMessages and normalizeLooseAuraMessageBubbleText
  const legacyMangledText = malformedGateReply
    .replace('<aura_message_bubble', '<auramessagebubble')
    .replace('</aura_message_bubble>', '</auramessagebubble>')
    .replace('<aura_action>{"intent":"conversation"}</aura_action>', '');
  const restored = fromStoredMessages([
    {
      id: 'msg-legacy-gate',
      role: 'assistant',
      text: legacyMangledText,
    },
  ]);
  assert.equal(restored.length, 1);
  assert.match(restored[0].text, /^### Phase 1 Prerequisite: Official Syllabus Required/m);
  assert.doesNotMatch(restored[0].text, /<aura_?message_?bubble|mode="input_gate"|status="awaiting_input"|heading="/i);
  assert.equal(stripAuraMessageBubbleEnvelope(legacyMangledText), '');

  // 4. checkPhase1PreconditionGate explicitly instructs strict JSON inside <aura_message_bubble>{...}</aura_message_bubble>
  const gateCheck = checkPhase1PreconditionGate(gateSnapshot.outlineSourceStatus, false);
  assert.equal(gateCheck.blocked, true);
  assert.match(gateCheck.promptText ?? '', /<aura_message_bubble>\{"phase":1,"mode":"input_gate"/);
  assert.match(gateCheck.promptText ?? '', /NEVER place XML\/HTML attributes on `<aura_message_bubble>`/);
});

test('Zod Message Bubble Schemas, isEligibleMessageBubbleText Gate, Truncated Phase 2 JSON Recovery, and Prompt Syntax Rules', () => {
  // 1. Zod Schemas validate valid message bubble objects across Phases 1-6 & SurgicalMode and reject invalid payloads
  assert.equal(
    AuraMessageBubbleSchema.safeParse({
      phase: 2,
      mode: 'input_empty',
      status: 'awaiting_review',
      heading: 'Phase 2: Course Structure (Units & Chapters) — L’Identité',
      overview: 'Organized the approved Phase 1 Domain into 5 Units.',
      unitsTree: [{ unitTitle: 'Unit 1: L’Identité', chapters: ['Chapter 1.1: Se présenter'] }],
      nextActionPrompt: 'Click any Unit Card below.',
    }).success,
    true,
  );
  assert.equal(
    AuraMessageBubbleSchema.safeParse({
      phase: 'surgical',
      targetLevel: 'Topic',
      mode: 'surgical_topic',
      status: 'awaiting_review',
      heading: 'Outline Surgical Topic Edit',
      overview: 'Updated Topic 1.1.',
    }).success,
    true,
  );
  assert.equal(
    Phase2MessageBubbleSchema.safeParse({
      phase: 2,
      mode: 'invalid_mode',
      status: 'awaiting_review',
      heading: '',
    }).success,
    false,
  );

  // 2. isEligibleMessageBubbleText strictly rejects raw JSON, leaked bubble keys, and <aura_*> tags
  const leakedPhase2Json =
    '{"phase":2,"mode":"input_empty","status":"awaiting_review","heading":"Phase 2: Course Structure (Units & Chapters) — L’Identité","overview":"Organized the approved Phase 1 Domain \\"L’Identité\\" into 5 separate Units aligned with each Subdomain, using the Subdomain Sections as ordered Chapters. Conserved all textbook coordinate mappings and integrated the Extended Oral Interaction gap as a dedicated final Unit with';
  assert.equal(isEligibleMessageBubbleText(leakedPhase2Json), false, 'Rejects leaked/truncated Phase 2 JSON');
  assert.equal(isEligibleMessageBubbleText('<aura_message_bubble>Hello</aura_message_bubble>'), false, 'Rejects raw <aura_message_bubble> tags');
  assert.equal(
    isEligibleMessageBubbleText('### Phase 2: Course Structure (Units & Chapters) — L’Identité\n\nOrganized the approved Phase 1 Domain into 5 Units.'),
    true,
    'Accepts clean formatted Markdown',
  );

  // 3. Exact screenshot scenario: truncated or unescaped-quote Phase 2 JSON (tagged or untagged) is recovered into clean Markdown and never leaks raw JSON into the chat bubble
  const recovered = recoverBubblePayloadFromMalformedJson(leakedPhase2Json);
  assert.ok(recovered);
  assert.equal(recovered.phase, 2);
  assert.equal(recovered.mode, 'input_empty');
  assert.equal(recovered.status, 'awaiting_review');
  assert.equal(recovered.heading, 'Phase 2: Course Structure (Units & Chapters)');
  assert.equal(recovered.subtitle, 'L’Identité');
  assert.match(String(recovered.overview), /Organized the approved Phase 1 Domain "L’Identité" into 5 separate Units/);

  // Tagged truncated Phase 2 JSON inside parseAnalyzedChatReply
  const p2Snapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Basic 4',
    subjectName: 'French',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['French_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['A Guide To The Study Of French: For Basic 4'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2ACompleted: true,
      phase2BCompleted: false,
      focusedDomainTitle: 'L’Identité',
    },
  });
  const rawTaggedTruncatedReply = [
    `<aura_message_bubble>${leakedPhase2Json}</aura_message_bubble>`,
    '<aura_phase2b_structure>{"domainId":"dom-1","domainTitle":"L’Identité","units":[{"unitId":"unit-1","unitTitle":"Se présenter","chapters":[{"id":"ch-1","chapter":"Dire son nom","rationale":"R1","alignedItems":[],"integratedGaps":[]}]}]}</aura_phase2b_structure>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
  ].join('\n');

  const analyzedTagged = parseAnalyzedChatReply({
    rawReply: rawTaggedTruncatedReply,
    userPrompt: 'Proceed to Phase 2',
    snapshot: p2Snapshot,
  });
  assert.equal(isEligibleMessageBubbleText(analyzedTagged.text), true, 'analyzedTagged.text is eligible clean Markdown');
  assert.match(analyzedTagged.text, /^### Phase 2: Course Structure \(Units & Chapters\)\n#### L’Identité/m);
  assert.match(analyzedTagged.text, /Organized the approved Phase 1 Domain "L’Identité" into 5 separate Units/);
  assert.doesNotMatch(analyzedTagged.text, /^\s*\{|"phase"\s*:\s*2|"mode"\s*:\s*"input_empty"/);

  // Untagged leaked Phase 2 JSON (and already-stored message in chat history)
  const normalizedUntagged = normalizeLooseAuraMessageBubbleText(leakedPhase2Json);
  assert.equal(isEligibleMessageBubbleText(normalizedUntagged), true);
  assert.match(normalizedUntagged, /^### Phase 2: Course Structure \(Units & Chapters\)\n#### L’Identité/m);
  assert.doesNotMatch(normalizedUntagged, /^\s*\{|"phase"\s*:\s*2|"mode"\s*:\s*"input_empty"/);

  const restoredBrokenP2 = fromStoredMessages([
    { id: 'msg-broken-p2', role: 'assistant', text: leakedPhase2Json },
  ]);
  assert.equal(isEligibleMessageBubbleText(restoredBrokenP2[0].text), true);
  assert.match(restoredBrokenP2[0].text, /^### Phase 2: Course Structure \(Units & Chapters\)\n#### L’Identité/m);

  // 4. All Outline prompts include STRICT_MESSAGE_BUBBLE_SYNTAX_RULE with explicit ALWAYS and NEVER directives
  assert.match(STRICT_MESSAGE_BUBBLE_SYNTAX_RULE, /\*\*ALWAYS\*\* wrap the message bubble JSON in exact `<aura_message_bubble>\{\.\.\.\}<\/aura_message_bubble>`/);
  assert.match(STRICT_MESSAGE_BUBBLE_SYNTAX_RULE, /\*\*NEVER\*\* emit raw or untagged bubble JSON/);
  for (const promptText of [
    buildPhase1EmptyPrompt({}),
    buildPhase2EmptyPrompt({}),
    buildPhase3EmptyPrompt({}),
    buildPhase4EmptyPrompt({}),
    buildPhase5EmptyPrompt({}),
    buildPhase6EmptyPrompt({}),
    buildUnitSurgicalPrompt({}),
    buildChapterSurgicalPrompt({}),
    buildTopicSurgicalPrompt({}),
    buildSegmentSurgicalPrompt({}),
  ]) {
    assert.match(promptText, /STRICT MESSAGE BUBBLE CODE SYNTAX RULES/);
    assert.match(promptText, /\*\*ALWAYS\*\* wrap the message bubble JSON/);
    assert.match(promptText, /\*\*NEVER\*\* emit raw or untagged bubble JSON/);
  }
});

test('Minimum 2 Sections / 2 Topics per Chapter guardrails, Topic & Segment Title rules, and Two-Fold Content Refinement rules', () => {
  // 1. ensureMinimumTwoChapterSections expands 0 or 1 section into at least 2 sections
  const fromEmpty = ensureMinimumTwoChapterSections('Kinematics in One Dimension', []);
  assert.ok(fromEmpty.length >= 2, 'expands empty sections to at least 2 sections');

  const fromSingleWithItems = ensureMinimumTwoChapterSections('Kinematics', [
    { title: 'Motion Variables', items: ['Scalar Speed and Distance', 'Vector Velocity and Displacement', 'Uniform Acceleration'] },
  ]);
  assert.equal(fromSingleWithItems.length, 3, 'promotes items of a single section into distinct sections');
  assert.equal(fromSingleWithItems[0].title, 'Scalar Speed and Distance');
  assert.equal(fromSingleWithItems[1].title, 'Vector Velocity and Displacement');

  // 2. buildDeterministicPhase2FromDomain (Option B direct & Option C subdomains_sections) always produces >= 2 sections per Chapter
  const narrowDomain = {
    id: 'dom-fr-1',
    title: 'L’Identité',
    isExistingUnit: false,
    stats: { aligned: 1, missing: 0, outOfScope: 0, chaptersCount: 0, topicsCount: 1, headersCount: 1, segmentsCount: 0, warningsCount: 0 },
    summary: ['Résumé'],
    alignedScope: [
      {
        title: 'Se présenter',
        action: 'aligned',
        description: 'Dire son nom et son âge.',
        reason: 'Matched',
        path: ['L’Identité'],
        sections: [{ title: 'Dire son nom' }],
      },
    ],
    missingScope: [],
    outOfScope: [],
    warnings: [],
  };
  const directUnits = buildDeterministicPhase2FromDomain(narrowDomain, 'direct');
  assert.equal(directUnits.length, 1);
  assert.ok((directUnits[0].chapters[0].sections?.length ?? 0) >= 2, 'Option B direct produces >= 2 sections per Chapter');

  const multiUnits = buildDeterministicPhase2FromDomain(narrowDomain, 'subdomains_sections');
  assert.equal(multiUnits.length, 1);
  assert.ok((multiUnits[0].chapters[0].sections?.length ?? 0) >= 2, 'Option C subdomains_sections produces >= 2 sections per Chapter');

  // 3. ensureMinimumTwoChapterTopics expands a 1-Topic Chapter into 2 Topics and >= 2 sections with 4/4 alignedObjectives coverage
  const oneTopicChapter = {
    id: 'ch-1',
    chapter: 'Se présenter',
    description: 'Introduces self-introduction in French.',
    objectives: [
      'You will be able to state your name.',
      'You will be able to state your age.',
      'You will be able to ask a classmate their name.',
      'You will be able to conduct a short greeting dialogue.',
    ],
    prerequisites: ['I know basic French greetings.'],
    topics: [
      {
        id: 'topic-1-1',
        title: 'Dire son nom et son âge',
        sourceType: 'textbook',
        coordinates: ['fr-1:4'],
        alignedObjectives: [1, 2],
      },
    ],
  };
  const ensuredCh = ensureMinimumTwoChapterTopics(oneTopicChapter, 0);
  assert.equal(ensuredCh.topics.length, 2, 'expands 1 topic to 2 topics');
  assert.ok((ensuredCh.sections?.length ?? 0) >= 2, 'ensures at least 2 sections on the chapter');
  assert.equal(ensuredCh.uncoveredObjectives, undefined, 'all 4 Bloom objectives are covered');

  // 4. Phase 2, 3, 4, 5 & Surgical prompts include the strict section/topic count, title crafting, and two-fold content refinement rules
  const p2Prompt = buildPhase2EmptyPrompt({});
  assert.match(p2Prompt, /STRICT MINIMUM 2 SECTIONS PER CHAPTER RULE/);
  assert.match(p2Prompt, /Section Title Crafting Rule/);

  const p3Prompt = buildPhase3EmptyPrompt({});
  assert.match(p3Prompt, /STRICT MINIMUM 2 TOPICS PER CHAPTER RULE/);
  assert.match(p3Prompt, /STRICT TOPIC TITLE CRAFTING RULE/);

  const p4Prompt = buildPhase4EmptyPrompt({});
  assert.match(p4Prompt, /STRICT TWO-FOLD CONTENT REFINEMENT RULE/);
  assert.match(p4Prompt, /without compromising its original language, structural organization\/flow, pedagogical tone\/register/i);
  assert.match(p4Prompt, /STRICT SEGMENT TITLE CRAFTING RULE/);

  const p5Prompt = buildPhase5EmptyPrompt({});
  assert.match(p5Prompt, /STRICT SEGMENT TITLE CRAFTING RULE/);
  assert.match(p5Prompt, /without compromising the original language, structural flow, pedagogical tone\/register/i);
});

test('High-Enforcement Phase 4 Content Refinement Guardrails: French Greetings Excerpt (Curriculum Code Stripping, Target-Language Fidelity, Dialogue Structure Preservation & Meta-Summary Rejection)', () => {
  const rawFrenchGreetingsExcerpt = [
    '### [id: fr-b4:12] B4.1.1.1.1 Strand 1: Oral Language — Sub-strand 1: Saluer et prendre congé',
    'Content Standard: B4.1.1.1 | Indicator: B4.1.1.1.1',
    'Core Competencies: Communication and Collaboration',
    'Look at the picture on page 4.<br/>',
    '• **Bonjour** (Good morning / Hello) — utilisé le matin ou pendant la journée.',
    '• **Bonsoir** (Good evening) — uti-',
    'lisé le soir.',
    '• **Salut** (Hi / Bye) — entre amis (`tu`).',
    '• **Au revoir** / **À bientôt** (Goodbye / See you soon).',
    'Dialogue :',
    '**Kofi** : Bonjour, Ama ! Comment ça va ?',
    '**Ama** : Bonjour, Kofi ! Ça va bien, merci. Et toi ?',
    '**Kofi** : Ça va bien. Au revoir, Ama ! ____',
    'Page 4 of 92',
  ].join('\n');

  // 1. cleanMappedContentProse & cleanCurriculumHeaderTitle strip curriculum codes, administrative headers, markdown symbols, OCR hyphenation, worksheet blanks, and page artifacts while preserving French vocabulary and dialogue structure
  const cleanedExcerpt = cleanMappedContentProse(rawFrenchGreetingsExcerpt);
  assert.doesNotMatch(
    cleanedExcerpt,
    /\bB4\.1\.1\.1(?:\.1)?\b|Strand\s*1|Sub-?strand\s*1|Content\s+Standard|Indicator|Core\s+Competencies|Look\s+at\s+the\s+picture|Page\s+4\s+of\s+92|\[id:|[*#`]|____/i,
    'Strips all curriculum codes, administrative headers, markdown symbols, worksheet blanks, and page artifacts',
  );
  assert.match(cleanedExcerpt, /Saluer et prendre congé/);
  assert.match(cleanedExcerpt, /Bonjour \(Good morning \/ Hello\) — utilisé le matin ou pendant la journée\./);
  assert.match(cleanedExcerpt, /Bonsoir \(Good evening\) — utilisé le soir\./);
  assert.match(cleanedExcerpt, /Kofi : Bonjour, Ama ! Comment ça va \?/);
  assert.match(cleanedExcerpt, /Ama : Bonjour, Kofi ! Ça va bien, merci\. Et toi \?/);
  assert.match(cleanedExcerpt, /Kofi : Ça va bien\. Au revoir, Ama !/);

  const cleanedHeaderTitle = cleanCurriculumHeaderTitle(
    '### [id: fr-b4:12] B4.1.1.1.1 Strand 1: Sub-strand 1: Saluer et prendre congé',
  );
  assert.equal(cleanedHeaderTitle, 'Saluer et prendre congé');

  // 2. extractDialogueSpeakerTurns detects conversational exchanges while ignoring non-speaker metadata labels
  const turns = extractDialogueSpeakerTurns(rawFrenchGreetingsExcerpt);
  assert.equal(turns.length, 3);
  assert.equal(turns[0], 'Kofi : Bonjour, Ama ! Comment ça va ?');
  assert.equal(turns[1], 'Ama : Bonjour, Kofi ! Ça va bien, merci. Et toi ?');
  assert.equal(turns[2], 'Kofi : Ça va bien. Au revoir, Ama !');

  const matchedSection = {
    id: 'fr-b4:12',
    fileId: 'fr-b4',
    fileTitle: 'A Guide To The Study Of French: For Basic 4',
    position: 12,
    level: 3,
    title: 'Saluer et prendre congé',
    rawContent: rawFrenchGreetingsExcerpt,
    cleanedContent: cleanedExcerpt,
    matchKind: 'coordinate',
  };

  // 3. enforcePhase4ContentRefinementGuardrails accepts well-refined instructional prose that clarifies content and preserves target language + dialogue turns
  const wellRefinedFrenchContent = [
    "Dans les échanges de salutations en français, plusieurs expressions clés sont utilisées selon le contexte. Pour saluer quelqu'un, on dit « Bonjour » qui signifie « Hello » ou « Good morning ». Pour demander comment va une personne, on utilise « Comment ça va ? », qui veut dire « How are you? ». La réponse commune est « Ça va bien, merci », signifiant « I am fine, thank you ». Pour retourner la question, on dit « Et toi ? » ou « Et vous ? » selon le degré de formalité. Pour prendre congé, on dit « Au revoir » qui veut dire « Goodbye », ou « À demain » signifiant « See you tomorrow ». Voici un dialogue illustratif :",
    '',
    'Paul : Bonjour, Rose.',
    'Rose : Bonjour, Paul.',
    'Paul : Comment ça va ?',
    'Rose : Ça va bien, merci. Et toi ?',
    'Paul : Ça va.',
    'Rose : Au revoir, Paul.',
    'Paul : Au revoir, Rose.',
    'Rose : À demain.',
    '',
    "Ces expressions constituent les bases des salutations orales dans des contextes quotidiens comme la maison, l'école, le marché ou l'hôpital.",
  ].join('\n');
  const validResult = enforcePhase4ContentRefinementGuardrails(wellRefinedFrenchContent, matchedSection);
  assert.equal(validResult.repaired, false);
  assert.equal(validResult.violations.length, 0);
  assert.match(validResult.content, /Dans les échanges de salutations en français/);
  assert.match(validResult.content, /Paul : Bonjour, Rose\./);
  assert.match(validResult.content, /comme la maison, l'école, le marché ou l'hôpital\./);

  // 4. When LLM refines vocabulary prose but drops the dialogue exchange, enforcePhase4ContentRefinementGuardrails detects `dialogue_structure_dropped` and deterministically restores the speaker turns
  const dialogueDroppedCandidate =
    'Pour saluer quelqu’un en français, on utilise « Bonjour » (Good morning / Hello) le matin ou pendant la journée, « Bonsoir » (Good evening) le soir, et « Salut » entre amis. Pour demander des nouvelles, on dit « Comment ça va ? » et on répond « Ça va bien, merci ». Pour prendre congé, on dit « Au revoir » ou « À bientôt ».';
  const dialogueRestored = enforcePhase4ContentRefinementGuardrails(dialogueDroppedCandidate, matchedSection);
  assert.equal(dialogueRestored.repaired, true);
  assert.ok(dialogueRestored.violations.includes('dialogue_structure_dropped'));
  assert.match(dialogueRestored.content, /Pour saluer quelqu’un en français/);
  assert.match(dialogueRestored.content, /Kofi : Bonjour, Ama ! Comment ça va \?/);
  assert.match(dialogueRestored.content, /Ama : Bonjour, Kofi ! Ça va bien, merci\. Et toi \?/);

  // 5. When LLM collapses the passage into a third-person meta-summary or drops target-language terms, enforcePhase4ContentRefinementGuardrails rejects it and restores the cleaned source passage
  const metaSummaryCandidate =
    'This section covers basic French greetings and farewells for Basic 4 learners, including how two students greet each other in the morning and evening.';
  const metaRejected = enforcePhase4ContentRefinementGuardrails(metaSummaryCandidate, matchedSection);
  assert.equal(metaRejected.repaired, true);
  assert.ok(metaRejected.violations.includes('meta_summary_collapse'));
  assert.match(metaRejected.content, /Bonjour \(Good morning \/ Hello\)/);
  assert.match(metaRejected.content, /Kofi : Bonjour, Ama ! Comment ça va \?/);

  // 6. formatMatchedMarkedDocumentSectionsPrompt injects the DIALOGUE GUARDRAIL & curriculum-code stripping mandate, and Phase 4 prompts include the 5-Law High-Enforcement French Greetings exemplar
  const promptSectionText = formatMatchedMarkedDocumentSectionsPrompt([matchedSection]);
  assert.match(promptSectionText, /STRICT HIGH-ENFORCEMENT REFINEMENT MANDATE FOR THIS SOURCE EXCERPT/);
  assert.match(promptSectionText, /DIALOGUE GUARDRAIL \(3 speaker turns detected\)/);

  for (const promptText of [
    buildPhase4EmptyPrompt({}),
    buildPhase4ExistingPrompt({}),
    buildPhase4EditPrompt({}),
  ]) {
    assert.match(promptText, /LAW 1 — Strip All Stray Parsing Artifacts, Worksheet Clutter & Curriculum Codes/);
    assert.match(promptText, /LAW 2 — Maintain the Content’s Language Throughout/);
    assert.match(promptText, /LAW 3 — Situation\/Function-First Explanation of Concepts, Terms & Expressions/);
    assert.match(promptText, /LAW 4 — Strictly Preserve Illustrative Dialogue \/ Worked Example Structure & Real-Life Context Closing/);
    assert.match(promptText, /LAW 5 — Concrete High-Enforcement Transformation Exemplar/);
    assert.match(promptText, /Dans les échanges de salutations en français, plusieurs expressions clés sont utilisées selon le contexte\./);
    assert.match(promptText, /Paul : Bonjour, Rose\./);
  }

  // 7. Verify English and Spanish content creation & refinement pass the exact same language-preserving guardrails
  const spanishSource = {
    id: 'es-1:8',
    fileId: 'es-1',
    fileTitle: 'Guía de Español',
    position: 8,
    level: 2,
    title: 'Saludos y despedidas',
    rawContent: 'Hola (Hello) / ¿Cómo estás? (How are you?) / Estoy bien, gracias.\nCarlos : Hola, Elena.\nElena : Hola, Carlos. ¿Cómo estás?\nCarlos : Estoy bien, gracias.',
    cleanedContent: 'Hola (Hello) / ¿Cómo estás? (How are you?) / Estoy bien, gracias.\nCarlos : Hola, Elena.\nElena : Hola, Carlos. ¿Cómo estás?\nCarlos : Estoy bien, gracias.',
    matchKind: 'coordinate',
  };
  const refinedSpanish = [
    'En los intercambios de saludo en español, se emplean distintas expresiones según la situación. Para saludar a alguien, se dice « Hola » que significa « Hello ». Para preguntar cómo se encuentra una persona, se utiliza « ¿Cómo estás? », y la respuesta habitual es « Estoy bien, gracias ».',
    '',
    'Carlos : Hola, Elena.',
    'Elena : Hola, Carlos. ¿Cómo estás?',
    'Carlos : Estoy bien, gracias.',
  ].join('\n');
  const spanishCheck = enforcePhase4ContentRefinementGuardrails(refinedSpanish, spanishSource);
  assert.equal(spanishCheck.repaired, false);
  assert.equal(spanishCheck.violations.length, 0);
  assert.match(spanishCheck.content, /En los intercambios de saludo en español/);
  assert.match(spanishCheck.content, /Carlos : Hola, Elena\./);
});

test('Phase 1–3 4-Tier Thematic Substantiality Hierarchy & Zero-Activity/Modality Section Guardrails (The Human Body -> Circulatory System -> The Heart, The Blood, The Blood Vessels)', () => {
  // 1. isActivityOrModalityOnlyTitle identifies textbook container/activity labels while allowing genuine thematic titles
  for (const modalityLabel of [
    'Dialogue',
    'Content',
    'Questions',
    'Exercises',
    'Activity 1',
    'Section 1: Dialogue',
    'Vocabulary',
    'Reading Passage',
    'Practice',
    'Review Questions',
  ]) {
    assert.equal(
      isActivityOrModalityOnlyTitle(modalityLabel),
      true,
      `flags "${modalityLabel}" as an activity/modality container title`,
    );
  }
  for (const thematicLabel of [
    'The Circulatory System',
    'The Respiratory System',
    'The Heart',
    'The Blood',
    'The Blood Vessels',
    'Saluer et prendre congé',
  ]) {
    assert.equal(
      isActivityOrModalityOnlyTitle(thematicLabel),
      false,
      `preserves genuine thematic title "${thematicLabel}"`,
    );
  }

  // 2. sanitizeThematicCardSections replaces "Dialogue", "Content", "Questions" container titles with the actual sub-thematics ("The Heart", "The Blood", "The Blood Vessels")
  const modalitySectionsCaseA = [
    { title: 'Dialogue', items: ['The Heart', 'Pumping action and cardiac chambers'] },
    { title: 'Content', items: ['The Blood', 'Red blood cells, white blood cells, platelets, and plasma'] },
    { title: 'Questions', items: ['The Blood Vessels', 'Arteries, veins, and capillaries'] },
  ];
  const sanitizedCaseA = sanitizeThematicCardSections(modalitySectionsCaseA, 'The Circulatory System');
  assert.ok(sanitizedCaseA);
  assert.deepEqual(
    sanitizedCaseA.map(s => s.title),
    ['The Heart', 'The Blood', 'The Blood Vessels'],
  );

  // Case B: "Dialogue" and "Questions" only hold procedural instructions while "Content" holds the 3 sub-thematics
  const modalitySectionsCaseB = [
    { title: 'Dialogue', items: ['Read the dialogue between the doctor and student'] },
    { title: 'Content', items: ['The Heart', 'The Blood', 'The Blood Vessels'] },
    { title: 'Questions', items: ['Answer the review questions'] },
  ];
  const sanitizedCaseB = sanitizeThematicCardSections(modalitySectionsCaseB, 'The Circulatory System');
  assert.ok(sanitizedCaseB);
  assert.deepEqual(
    sanitizedCaseB.map(s => s.title),
    ['The Heart', 'The Blood', 'The Blood Vessels'],
  );

  // Case C: Genuine complete-thought thematic sections under an overarching Subdomain remain untouched
  const completeThoughtSections = [
    {
      title: 'The Circulatory System',
      items: ['The Heart and pumping action', 'The Blood and its components', 'The Blood Vessels'],
    },
    {
      title: 'The Respiratory System',
      items: ['The Lungs and alveoli', 'Gas exchange and breathing mechanics'],
    },
  ];
  const sanitizedCaseC = sanitizeThematicCardSections(
    completeThoughtSections,
    'Major Organ Systems of the Human Body',
  );
  assert.deepEqual(sanitizedCaseC, completeThoughtSections);

  // 3. parseOutlinePhase1Domains deterministically sanitizes activity/modality section titles on parsed Subdomains
  const rawPhase1WithModalitySections = `<aura_phase1_domains>${JSON.stringify({
    domains: [
      {
        id: 'domain-1',
        isExistingUnit: false,
        title: 'The Human Body',
        alignedScope: [
          {
            title: 'The Circulatory System',
            coordinates: ['bio-1:10'],
            path: ['Domain 1', 'Aligned Scope'],
            summary: 'Covers the structure and transport functions of the human circulatory system.',
            sections: modalitySectionsCaseA,
            reason: 'Matched in Syllabus and Textbook.',
            description: 'Core human body system.',
            action: 'aligned',
          },
        ],
        missingScope: [],
        outOfScope: [],
        warnings: [],
      },
    ],
  })}</aura_phase1_domains>`;
  const parsedDomains = parseOutlinePhase1Domains(rawPhase1WithModalitySections);
  assert.equal(parsedDomains.length, 1);
  assert.deepEqual(
    parsedDomains[0].alignedScope[0].sections?.map(s => s.title),
    ['The Heart', 'The Blood', 'The Blood Vessels'],
  );

  // 4. Phase 1, Phase 2, and Phase 3 prompts explicitly enforce the 4-Tier Thematic Substantiality Hierarchy and ban activity/modality titles
  for (const p1Prompt of [
    buildPhase1EmptyPrompt({}),
    buildPhase1ExistingPrompt({}),
    buildPhase1EditPrompt({}),
  ]) {
    assert.match(p1Prompt, /4-Tier Thematic Substantiality Hierarchy/);
    assert.match(p1Prompt, /STRICT SUBDOMAIN SUBSTANTIALITY RULE/);
    assert.match(p1Prompt, /COMPLETE-THOUGHT SECTION RULE/);
    assert.match(p1Prompt, /STRICT BAN ON ACTIVITY \/ MODALITY SECTION & SUBDOMAIN TITLES/);
  }
  assert.match(
    buildPhase2EmptyPrompt({}),
    /Section Title Crafting Rule — Substantial Complete-Thought Thematic Sections \(`sections\[\]\.title` — ZERO ACTIVITY\/MODALITY LABELS\)/,
  );
  assert.match(
    buildPhase3EmptyPrompt({}),
    /STRICT TOPIC TITLE CRAFTING RULE \(`topics\[\]\.title` — COMPLETE THEMATIC THOUGHTS, ZERO ACTIVITY\/MODALITY LABELS\)/,
  );
});

test('12-Point Low-Model Micro-Gap Remediation: Inner-Quote JSON Repair, Loose Phase Tags, Phase 1-3 Section/Topic/Alignment Padding, Dialogue-Only Exposition Prepending & Phase 5 Single-Segment Retention', () => {
  // 1. Gap 1: sanitizeJsonStringWithInnerQuoteRepair escapes unescaped inner ASCII double quotes inside JSON string values and stops at the first balanced root object
  const brokenInnerQuotesJson = [
    '{',
    '  "unitId": "unit-1",',
    '  "unitTitle": "L’Identité",',
    '  "chapters": [',
    '    {',
    '      "id": "ch-1",',
    '      "chapter": "Saluer et prendre congé",',
    '      "topics": [',
    '        {',
    '          "id": "tp-1",',
    '          "title": "Les salutations",',
    '          "headers": [',
    '            {',
    '              "id": "fr-b4:12",',
    '              "title": "Saluer",',
    '              "sourceType": "textbook",',
    '              "coordinates": ["fr-b4:12"],',
    '              "content": "Pour saluer quelqu\'un, on dit "Bonjour", qui signifie "Hello" ou "Good morning". Pour demander des nouvelles, on dit "Comment ça va ?".",',
    '              "comment": "Generate notes and questions on French greetings."',
    '            }',
    '          ]',
    '        }',
    '      ]',
    '    }',
    '  ]',
    '}',
    '<aura_action>{"intent":"conversation"}</aura_action>',
  ].join('\n');

  const repairedJsonStr = sanitizeJsonStringWithInnerQuoteRepair(brokenInnerQuotesJson);
  const parsedRepairedObj = JSON.parse(repairedJsonStr);
  assert.equal(parsedRepairedObj.unitId, 'unit-1');
  assert.match(
    parsedRepairedObj.chapters[0].topics[0].headers[0].content,
    /on dit "Bonjour", qui signifie "Hello" ou "Good morning"/,
  );

  // 2. Gap 2: Loose/underscore-dropped <auraphase4mapping> tag without closing tag before <aura_action> parses cleanly and strips cleanly
  const looseTagReply = `<auraphase4mapping attr="1">${brokenInnerQuotesJson}`;
  const parsedLooseP4 = parseOutlinePhase4Mapping(looseTagReply);
  assert.ok(parsedLooseP4, 'parses <auraphase4mapping> with unescaped inner quotes and unclosed tag before <aura_action>');
  assert.equal(parsedLooseP4.chapters[0].topics[0].headers.length, 1);
  assert.equal(stripAuraActionBlock(looseTagReply), '');

  // 3. Gap 4: Phase 1 normalizeScopeEntry strips curriculum codes from Domain/Subdomain titles, replaces bare modality Subdomain titles, and promotes 1-section multi-item Subdomains into >= 2 sections
  const rawP1MicroGap = `<auraphase1domains>{"domains":[{"id":"dom-1","title":"B4.1.1.1 Strand 1: The Human Body","alignedScope":[{"title":"B4.1.1.1.1 Sub-strand 1: Dialogue","coordinates":["bio:1"],"path":["Domain 1"],"summary":"Covers the circulatory system.","sections":[{"title":"The Circulatory System","items":["The Heart and pumping action","The Blood and its components","The Blood Vessels: arteries, veins, and capillaries"]}],"reason":"Matched","description":"Matched","action":"aligned"}],"missingScope":[],"outOfScope":[],"warnings":[]}]}</auraphase1domains>`;
  const parsedP1MicroGap = parseOutlinePhase1Domains(rawP1MicroGap);
  assert.equal(parsedP1MicroGap.length, 1);
  assert.equal(parsedP1MicroGap[0].title, 'The Human Body');
  assert.equal(parsedP1MicroGap[0].alignedScope[0].title, 'The Heart and pumping action');
  assert.equal(parsedP1MicroGap[0].alignedScope[0].sections?.length, 3);
  assert.deepEqual(
    parsedP1MicroGap[0].alignedScope[0].sections?.map(s => s.title),
    [
      'The Heart and pumping action',
      'The Blood and its components',
      'The Blood Vessels: arteries, veins, and capillaries',
    ],
  );

  // 4. Gaps 5, 7, 8: normalizeOutlineObjectiveText / normalizeOutlinePrerequisiteText strip echoed [Obj 1] / [P1] tags, and parseAnalyzedChatReply enforces >= 2 topics, 4 objectives, >= 3 prerequisites, and 4/4 alignment on live Phase 3 turns
  assert.equal(
    normalizeOutlineObjectiveText('[Obj 1] Objective 1 (Remember / Understand): Students will be able to identify the four chambers of the heart (Remember).'),
    'You will be able to identify the four chambers of the heart.',
  );
  assert.equal(
    normalizeOutlinePrerequisiteText('[P1] Students know basic body organs.'),
    'I know basic body organs.',
  );

  const liveP3Snapshot = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Basic 4',
    subjectName: 'Science',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Science_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['Science_Textbook.md'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2ACompleted: true,
      phase2BCompleted: true,
      phase2Completed: true,
      phase3Completed: false,
      focusedDomainTitle: 'The Human Body',
    },
  });
  const weakModelP3Reply = [
    '<aura_message_bubble>{"phase":3,"mode":"input_empty","status":"awaiting_review","heading":"Phase 3: Chapter Contents","overview":"Drafted Chapter 1.","chaptersTree":[{"chapterTitle":"Chapter 1: Circulatory System","topics":["Topic 1.1: The Heart"]}],"nextActionPrompt":"Review and approve."}</aura_message_bubble>',
    '<aura_phase3_chapter_contents>{"unitId":"unit-1","unitTitle":"The Human Body","chapters":[{"id":"ch-1","chapter":"The Circulatory System","description":"Explores the circulatory system.","objectives":["[Obj 1] You will be able to identify the parts of the heart."],"prerequisites":["[P1] I know the human body has organs."],"sections":[{"title":"The Heart"},{"title":"The Blood and Blood Vessels"}],"topics":[{"id":"tp-1","title":"The Heart","sourceType":"textbook","coordinates":["bio:4"],"alignedObjectives":[1]}]}]}</aura_phase3_chapter_contents>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
  ].join('\n');
  const analyzedLiveP3 = parseAnalyzedChatReply({
    rawReply: weakModelP3Reply,
    userPrompt: 'Proceed to Phase 3',
    snapshot: liveP3Snapshot,
  });
  assert.ok(analyzedLiveP3.phase3Report);
  const repairedCh1 = analyzedLiveP3.phase3Report.chapters[0];
  assert.equal(repairedCh1.topics.length, 2, 'expands 1 topic to 2 topics on live Phase 3 turn');
  assert.equal(repairedCh1.objectives.length, 4, 'pads objectives to 4 progressive Bloom rungs');
  assert.ok(repairedCh1.prerequisites.length >= 3, 'pads prerequisites to at least 3');
  assert.equal(repairedCh1.uncoveredObjectives, undefined, 'repairs 4/4 Constructive Alignment');

  // 5. Gap 9: enforcePhase4ContentRefinementGuardrails prepends introductory exposition when a weak model outputs dialogue-only lines
  const sourceWithIntroAndDialogue = {
    id: 'fr-b4:12',
    fileId: 'fr-b4',
    fileTitle: 'French Basic 4',
    position: 12,
    level: 2,
    title: 'Saluer et prendre congé',
    rawContent:
      'Pour saluer quelqu\'un en français, on dit « Bonjour » le matin et « Au revoir » pour prendre congé.\nPaul : Bonjour, Rose.\nRose : Bonjour, Paul.\nPaul : Comment ça va ?\nRose : Ça va bien, merci.',
    cleanedContent:
      'Pour saluer quelqu\'un en français, on dit « Bonjour » le matin et « Au revoir » pour prendre congé.\nPaul : Bonjour, Rose.\nRose : Bonjour, Paul.\nPaul : Comment ça va ?\nRose : Ça va bien, merci.',
    matchKind: 'coordinate',
  };
  const dialogueOnlyCandidate = [
    'Paul : Bonjour, Rose.',
    'Rose : Bonjour, Paul.',
    'Paul : Comment ça va ?',
    'Rose : Ça va bien, merci.',
  ].join('\n');
  const expositionPrepended = enforcePhase4ContentRefinementGuardrails(
    dialogueOnlyCandidate,
    sourceWithIntroAndDialogue,
  );
  assert.equal(expositionPrepended.repaired, true);
  assert.ok(expositionPrepended.violations.includes('exposition_paragraph_missing'));
  assert.match(expositionPrepended.content, /^Pour saluer quelqu'un en français/);
  assert.match(expositionPrepended.content, /Voici un dialogue illustratif :/);
  assert.match(expositionPrepended.content, /Paul : Bonjour, Rose\./);

  // 6. Gap 12: formatMatchedMarkedDocumentSectionsPrompt([]) emits synthesized/unmatched content creation mandate when no header matched
  const unmatchedMandate = formatMatchedMarkedDocumentSectionsPrompt([]);
  assert.match(
    unmatchedMandate,
    /SYNTHESIZED \/ UNMATCHED TOPIC CONTENT CREATION MANDATE/,
  );
  assert.match(unmatchedMandate, /Include a complete illustrative dialogue/);
});

test('Micro-Learning Cardinality Enforcement (> 1 Subdomains per Domain & > 1 Sections across all Phase 1–4 Reports)', () => {
  // 1. ensureMinimumTwoSubdomainSections expands 0 or 1 section into >= 2 micro-thematic sections & sanitizes activity/modality labels
  const promotedFromItems = ensureMinimumTwoSubdomainSections('The Circulatory System', [
    {
      title: 'Content',
      items: ['The Heart and Cardiac Chambers', 'The Blood and Cellular Components', 'The Blood Vessels: Arteries, Veins, and Capillaries'],
    },
  ]);
  assert.equal(promotedFromItems.length, 3);
  assert.deepEqual(
    promotedFromItems.map(s => s.title),
    [
      'The Heart and Cardiac Chambers',
      'The Blood and Cellular Components',
      'The Blood Vessels: Arteries, Veins, and Capillaries',
    ],
  );

  const extractedFromSummary = ensureMinimumTwoSubdomainSections(
    'Saluer et prendre congé',
    [{ title: 'Les salutations formelles et informelles' }],
    'Covers formal and informal greetings; asking about well-being and polite farewells in daily life.',
  );
  assert.ok(extractedFromSummary.length >= 2, 'extracts a 2nd micro-thematic section from summary clauses');
  assert.equal(extractedFromSummary[0].title, 'Les salutations formelles et informelles');

  const splitFromBareTitle = ensureMinimumTwoSubdomainSections('Se présenter', []);
  assert.equal(splitFromBareTitle.length, 2, 'splits 0-section Subdomain into 2 complementary micro-learning sections');
  assert.ok(splitFromBareTitle.every(s => Array.isArray(s.items) && s.items.length > 0));

  // 2. ensureMinimumTwoSubdomainsPerDomain Case A (1 aligned Subdomain with >= 2 complete-thought sections -> splits into >= 2 Subdomains, each with >= 2 sections)
  const collapsedHumanBodyDomain = {
    id: 'domain-1',
    title: 'The Human Body',
    isExistingUnit: false,
    stats: {
      aligned: 1,
      missing: 0,
      outOfScope: 0,
      chaptersCount: 0,
      topicsCount: 1,
      headersCount: 2,
      segmentsCount: 0,
      warningsCount: 0,
    },
    summary: ['Aligned human body systems with Chapter 1.'],
    alignedScope: [
      {
        title: 'Major Organ Systems of the Human Body',
        action: 'aligned',
        coordinates: ['bio-1:4', 'bio-1:9'],
        path: ['Domain 1', 'Aligned Scope'],
        summary: 'Covers the circulatory and respiratory systems of the human body.',
        description: 'Matched in Syllabus Strand 1.',
        reason: 'Matched in Syllabus and Textbook.',
        sections: [
          {
            title: 'The Circulatory System',
            items: ['The Heart', 'The Blood', 'The Blood Vessels'],
          },
          {
            title: 'The Respiratory System',
            items: ['The Lungs and Alveoli', 'Breathing Mechanics and Gas Exchange'],
          },
        ],
      },
    ],
    missingScope: [],
    outOfScope: [],
    warnings: [],
  };
  const expandedHumanBody = ensureMinimumTwoSubdomainsPerDomain(collapsedHumanBodyDomain);
  assert.equal(expandedHumanBody.alignedScope.length, 2, 'splits 1 multi-section Subdomain into 2 distinct Subdomains');
  assert.equal(expandedHumanBody.alignedScope[0].title, 'The Circulatory System');
  assert.equal(expandedHumanBody.alignedScope[1].title, 'The Respiratory System');
  assert.deepEqual(
    expandedHumanBody.alignedScope[0].sections?.map(s => s.title),
    ['The Heart', 'The Blood', 'The Blood Vessels'],
  );
  assert.deepEqual(
    expandedHumanBody.alignedScope[1].sections?.map(s => s.title),
    ['The Lungs and Alveoli', 'Breathing Mechanics and Gas Exchange'],
  );
  assert.equal(expandedHumanBody.stats.aligned, 2);
  assert.equal(expandedHumanBody.stats.topicsCount, 2);

  // 3. ensureMinimumTwoSubdomainsPerDomain Case B (1 missing Subdomain with < 2 sections -> expands into 2 Subdomains, each with >= 2 sections)
  const collapsedMissingDomain = {
    id: 'domain-2',
    title: 'L’Identité',
    isExistingUnit: false,
    stats: {
      aligned: 0,
      missing: 1,
      outOfScope: 0,
      chaptersCount: 0,
      topicsCount: 1,
      headersCount: 0,
      segmentsCount: 0,
      warningsCount: 0,
    },
    summary: ['Requires synthesis for French greetings.'],
    alignedScope: [],
    missingScope: [
      {
        title: 'Saluer et se présenter',
        action: 'synthesize',
        path: ['Domain 2', 'Missing Scope'],
        description: 'Required by Syllabus Strand 1.',
        reason: 'Absent from Textbook.',
        sections: [{ title: 'Saluer et prendre congé' }],
      },
    ],
    outOfScope: [],
    warnings: [],
  };
  const expandedMissing = ensureMinimumTwoSubdomainsPerDomain(collapsedMissingDomain);
  assert.equal(expandedMissing.missingScope.length, 2, 'expands 1 missingScope Subdomain into 2 Subdomains');
  assert.ok(
    expandedMissing.missingScope.every(sd => (sd.sections?.length ?? 0) >= 2),
    'every expanded missingScope Subdomain has >= 2 sections',
  );
  assert.equal(expandedMissing.stats.missing, 2);
  assert.equal(expandedMissing.stats.topicsCount, 2);

  // 4. parseAnalyzedChatReply enforces > 1 Subdomains and > 1 Sections on live Phase 1, Phase 2A, Phase 2B, Phase 3, and Phase 4 turns
  const p1Snap = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Basic 4',
    subjectName: 'French',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['French_B4_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['French_B4_Book.md'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: false,
    },
  });
  const collapsedP1Reply = parseAnalyzedChatReply({
    rawReply: [
      '<aura_message_bubble>{"phase":1,"mode":"input_empty","status":"awaiting_review","heading":"Phase 1: Domain Alignment","overview":"Aligned French syllabus.","highlights":[{"label":"Domain 1: L’Identité","summary":"1 subdomain."}],"nextActionPrompt":"Review and approve."}</aura_message_bubble>',
      '<aura_phase1_domains>{"domains":[{"id":"dom-1","isExistingUnit":false,"title":"L’Identité","summary":["Aligned with Chapter 1."],"alignedScope":[{"title":"Saluer et se présenter","coordinates":["fr-1:2"],"path":["Domain 1","Aligned Scope"],"summary":"Covers greetings and personal introductions.","sections":[{"title":"Saluer et prendre congé"}],"reason":"Matched","description":"Matched","action":"aligned"}],"missingScope":[],"outOfScope":[],"warnings":[]}]}</aura_phase1_domains>',
      '<aura_action>{"intent":"conversation"}</aura_action>',
    ].join('\n'),
    userPrompt: 'Start',
    snapshot: p1Snap,
  });
  assert.equal(collapsedP1Reply.phase1Domains?.length, 1);
  assert.ok(
    (collapsedP1Reply.phase1Domains?.[0].alignedScope.length ?? 0) >= 2,
    'parseAnalyzedChatReply expands a 1-Subdomain Phase 1 Domain to >= 2 Subdomains',
  );
  assert.ok(
    collapsedP1Reply.phase1Domains?.[0].alignedScope.every(sd => (sd.sections?.length ?? 0) >= 2),
    'every Phase 1 Subdomain has >= 2 sections',
  );

  // Phase 4 parseAnalyzedChatReply and mergeOutlinePhase4TopicIntoReport enforce >= 2 sections on Topic and Chapter cards
  const p4Snap = buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Basic 4',
    subjectName: 'French',
    targetId: '11111111-1111-4111-8111-111111111111',
    existingItemCount: 0,
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['French_B4_Syllabus.pdf'],
      markedDocCount: 1,
      markedDocNames: ['French_B4_Book.md'],
      sourceDocCount: 0,
      sourceDocNames: [],
      sourceDocApproved: false,
      phase1Completed: true,
      phase2ACompleted: true,
      phase2BCompleted: true,
      phase2Completed: true,
      phase3Completed: true,
      phase4Completed: false,
      focusedDomainTitle: 'L’Identité',
    },
  });
  const p4SingleSecReply = parseAnalyzedChatReply({
    rawReply: [
      '<aura_message_bubble>{"phase":4,"mode":"input_empty","status":"awaiting_review","heading":"Phase 4: Mapping Contents","overview":"Mapped Topic 1.1.","chaptersTree":[{"chapterTitle":"Chapter 1: Saluer","topics":[{"topicTitle":"Topic 1.1: Dire bonjour","headersCount":1,"plannedSegments":["Segment 1.1.1: Les salutations"]}]}],"nextActionPrompt":"Review."}</aura_message_bubble>',
      '<aura_phase4_mapping>{"unitId":"unit-1","unitTitle":"L’Identité","chapters":[{"id":"ch-1","chapter":"Saluer et prendre congé","sections":[{"title":"Only One Chapter Section"}],"topics":[{"id":"tp-1-1","title":"Dire bonjour et au revoir","sections":[{"title":"Only One Topic Section"}],"headers":[{"id":"fr-1:2","title":"Saluer","sourceType":"textbook","coordinates":["fr-1:2"],"content":"Pour saluer quelqu\'un, on dit Bonjour. Pour prendre congé, on dit Au revoir.","comment":"Generate notes and questions on French greetings and farewells."}],"plannedSegments":[{"id":"seg-1","title":"Les salutations","sourceHeaderIds":["fr-1:2"],"analysis":"Single segment."}]}]}]}</aura_phase4_mapping>',
      '<aura_action>{"intent":"conversation"}</aura_action>',
    ].join('\n'),
    userPrompt: 'Proceed to Phase 4',
    snapshot: p4Snap,
  });
  assert.ok(p4SingleSecReply.phase4Report);
  assert.ok(
    (p4SingleSecReply.phase4Report.chapters[0].sections?.length ?? 0) >= 2,
    'Phase 4 Chapter card has >= 2 sections',
  );
  assert.ok(
    (p4SingleSecReply.phase4Report.chapters[0].topics[0].sections?.length ?? 0) >= 2,
    'Phase 4 Topic card has >= 2 sections',
  );

  // 5. Phase 1–4 prompt builders include the Micro-Learning Cardinality Gates, multi-item Block 5 exemplars, and Block 7 self-checks
  for (const p1Prompt of [
    buildPhase1EmptyPrompt({}),
    buildPhase1ExistingPrompt({}),
    buildPhase1EditPrompt({}),
  ]) {
    assert.match(p1Prompt, /MICRO-LEARNING CARDINALITY GATE/);
    assert.match(p1Prompt, /alignedScope\.length \+ missingScope\.length >= 2/);
    assert.match(p1Prompt, /Pre-Emission Self-Check: Before emitting `<aura_phase1_domains>`/);
    const exemplarLine = p1Prompt
      .split('\n')
      .find(line => line.startsWith('<aura_phase1_domains>{"domains":'));
    assert.ok(exemplarLine, 'Phase 1 prompt has single-line Block 5 exemplar');
    const exemplarJson = JSON.parse(
      exemplarLine.replace(/^<aura_phase1_domains>/, '').replace(/<\/aura_phase1_domains>$/, ''),
    );
    assert.ok(
      exemplarJson.domains[0].alignedScope.length >= 2,
      'Phase 1 Block 5 exemplar has >= 2 Subdomains in alignedScope so small models never anchor on length = 1',
    );
    assert.ok(
      exemplarJson.domains[0].alignedScope.every(sd => sd.sections.length >= 2),
      'Every Subdomain in Phase 1 Block 5 exemplar has >= 2 thematic sections',
    );
  }
  for (const [label, promptFn, minDomains] of [
    ['Empty Phase 1', buildPhase1EmptyPrompt, 4],
    ['Existing Phase 1', buildPhase1ExistingPrompt, 3],
  ]) {
    const p1Text = promptFn({});
    assert.match(p1Text, /FULL SYLLABUS STRAND ENUMERATION MANDATE/);
    assert.match(p1Text, /STRICT ANTI-OVER-MERGING LAW/);
    const exLine = p1Text
      .split('\n')
      .find(line => line.startsWith('<aura_phase1_domains>{"domains":'));
    const exParsed = JSON.parse(
      exLine.replace(/^<aura_phase1_domains>/, '').replace(/<\/aura_phase1_domains>$/, ''),
    );
    assert.ok(
      exParsed.domains.length >= minDomains,
      `${label} Block 5 exemplar shows >= ${minDomains} distinct Domains so models never stop at 2`,
    );
    assert.ok(
      exParsed.domains.every(
        d =>
          d.alignedScope.length + d.missingScope.length >= 2 &&
          [...d.alignedScope, ...d.missingScope].every(sd => sd.sections.length >= 2),
      ),
      `${label} Block 5 exemplar keeps >= 2 Subdomains and >= 2 Sections across all Domains`,
    );
  }

  for (const p4Prompt of [
    buildPhase4EmptyPrompt({}),
    buildPhase4ExistingPrompt({}),
    buildPhase4EditPrompt({}),
  ]) {
    assert.match(p4Prompt, /Strict Micro-Learning `> 1` Sections Rule for Phase 4 Topic & Chapter Cards/);
    assert.match(p4Prompt, /Pre-Emission Self-Check: Before emitting `<aura_phase4_mapping>`/);
    const exemplarLine = p4Prompt
      .split('\n')
      .find(line => line.startsWith('<aura_phase4_mapping>{"unitId":'));
    assert.ok(exemplarLine, 'Phase 4 prompt has single-line Block 5 exemplar');
    const exemplarJson = JSON.parse(
      exemplarLine.replace(/^<aura_phase4_mapping>/, '').replace(/<\/aura_phase4_mapping>$/, ''),
    );
    assert.ok(
      exemplarJson.chapters[0].sections.length >= 2,
      'Phase 4 Block 5 exemplar Chapter has >= 2 sections',
    );
    assert.ok(
      exemplarJson.chapters[0].topics[0].sections.length >= 2,
      'Phase 4 Block 5 exemplar Topic has >= 2 sections',
    );
  }

  // 6. Concept-First / Convergent-Modality Decomposition: detects and repairs modality/skill-channel splits across all subjects (Posner 2004 Convergent Media; Erickson & Lanning 2017; Ainsworth 2006 DeFT)
  const oralWrittenSplitBare = [
    { title: 'Oral Greetings and Social Codes' },
    { title: 'Written Salutations and Recognition' },
  ];
  assert.equal(hasModalityFormatSplitAcrossSections(oralWrittenSplitBare), true);
  const repairedBare = sanitizeThematicCardSections(oralWrittenSplitBare, 'Greetings and Courtesies');
  assert.ok(repairedBare);
  assert.equal(repairedBare.length, 2);
  assert.deepEqual(
    repairedBare.map(s => s.title),
    ['Greetings and Salutations', 'Social Codes and Contextual Usage'],
  );
  assert.ok(
    repairedBare.every(s => !/\b(?:oral|written|recognition)\b/i.test(s.title)),
    'strips Oral/Written/Recognition modality qualifiers and unpacks into distinct conceptual ideas',
  );

  // When concrete sub-thematic items are present under Oral/Written sections, promotes the distinct conceptual ideas
  const oralWrittenSplitWithItems = [
    {
      title: 'Oral Greetings and Social Codes',
      items: ['Greeting Someone and Asking About Well-Being', 'Polite Register and Social Contexts'],
    },
    {
      title: 'Written Salutations and Recognition',
      items: ['Taking Leave and Polite Farewells'],
    },
  ];
  const repairedWithItems = sanitizeThematicCardSections(oralWrittenSplitWithItems, 'Saluer et prendre congé');
  assert.ok(repairedWithItems);
  assert.deepEqual(
    repairedWithItems.map(s => s.title),
    [
      'Greeting Someone and Asking About Well-Being',
      'Polite Register and Social Contexts',
      'Taking Leave and Polite Farewells',
    ],
  );

  // Cross-subject Science & Mathematics format splits ("Theoretical ..." vs. "Practical ...", "Mental ..." vs. "Written ...")
  const scienceTheoryPracticalSplit = [
    { title: 'Theoretical Laws of Motion' },
    { title: 'Practical Lab Experiments on Forces and Acceleration' },
  ];
  assert.equal(hasModalityFormatSplitAcrossSections(scienceTheoryPracticalSplit), true);
  const repairedScience = sanitizeThematicCardSections(scienceTheoryPracticalSplit, 'Dynamics');
  assert.deepEqual(
    repairedScience?.map(s => s.title),
    ['Laws of Motion', 'Forces and Acceleration'],
  );

  const mathMentalWrittenSplit = [
    { title: 'Mental Addition of Fractions' },
    { title: 'Written Addition of Fractions' },
  ];
  assert.equal(hasModalityFormatSplitAcrossSections(mathMentalWrittenSplit), true);
  const repairedMath = sanitizeThematicCardSections(mathMentalWrittenSplit, 'Fractions');
  assert.equal(repairedMath?.length, 2);
  assert.ok(repairedMath?.every(s => !/\b(?:mental|written)\b/i.test(s.title)));

  // Genuine conceptual sections remain 100% untouched
  const genuineScienceSections = [
    { title: 'The Circulatory System', items: ['The Heart', 'The Blood'] },
    { title: 'The Respiratory System', items: ['The Lungs', 'Gas Exchange'] },
  ];
  assert.equal(hasModalityFormatSplitAcrossSections(genuineScienceSections), false);
  assert.deepEqual(sanitizeThematicCardSections(genuineScienceSections), genuineScienceSections);

  // Prompt guardrails across Phases 1–4 include the general Concept-First / Convergent-Modality rule
  assert.match(buildPhase1EmptyPrompt({}), /CONCEPT-FIRST \/ CONVERGENT-MODALITY DECOMPOSITION LAW/);
  assert.match(buildPhase2EmptyPrompt({}), /Concept-First \/ Convergent-Modality Rule/);
  assert.match(buildPhase3EmptyPrompt({}), /CONCEPT-FIRST DECOMPOSITION — NEVER SPLIT THE SAME CONCEPT BY FORMAT OR SKILL CHANNEL/);
  assert.match(buildPhase4EmptyPrompt({}), /Concept-First Decomposition \(Never Split by Format or Skill Channel\)/);

  // Every Phase 1–4 prompt builder includes explicit FORBIDDEN vs. REQUIRED contrastive gates and Pre-Emission Self-Checks
  for (const promptText of [
    buildPhase1EmptyPrompt({}),
    buildPhase1ExistingPrompt({}),
    buildPhase1EditPrompt({}),
    buildPhase2EmptyPrompt({}),
    buildPhase2ExistingPrompt({}),
    buildPhase2EditPrompt({}),
    buildPhase3EmptyPrompt({}),
    buildPhase3ExistingPrompt({}),
    buildPhase3EditPrompt({}),
    buildPhase4EmptyPrompt({}),
    buildPhase4ExistingPrompt({}),
    buildPhase4EditPrompt({}),
  ]) {
    assert.match(promptText, /FORBIDDEN/);
    assert.match(promptText, /Pre-Emission Self-Check:/);
    assert.match(promptText, /Oral.*Written/s);
  }

  // Compound prefixes ("Listening and Oral Expression of..." vs. "Reading and Written Recognition of...") and post-nominal adjectives ("Salutations orales" vs. "Salutations écrites")
  const compoundModalitySplit = [
    { title: 'Listening and Oral Expression of Greetings' },
    { title: 'Reading and Written Recognition of Greetings' },
  ];
  assert.equal(hasModalityFormatSplitAcrossSections(compoundModalitySplit), true);
  const repairedCompound = sanitizeThematicCardSections(compoundModalitySplit, 'Greetings');
  assert.equal(repairedCompound?.length, 2);
  assert.ok(repairedCompound?.every(s => !/\b(?:listening|oral|reading|written|recognition)\b/i.test(s.title)));

  const postNominalFrenchSplit = [
    { title: 'Salutations orales' },
    { title: 'Salutations écrites et reconnaissance' },
  ];
  assert.equal(hasModalityFormatSplitAcrossSections(postNominalFrenchSplit), true);
  const repairedPostNominal = sanitizeThematicCardSections(postNominalFrenchSplit, 'Les salutations');
  assert.equal(repairedPostNominal?.length, 2);
  assert.ok(repairedPostNominal?.every(s => !/\b(?:orales|écrites|reconnaissance)\b/i.test(s.title)));

  // Phase 3 ensureMinimumTwoChapterTopics repairs format-split Topic titles
  const formatSplitP3Chapter = ensureMinimumTwoChapterTopics(
    {
      id: 'ch-1',
      chapter: 'Greetings and Courtesies',
      description: 'Covers greetings and farewells.',
      objectives: [
        'You will be able to identify greetings.',
        'You will be able to explain social register.',
        'You will be able to apply farewells.',
        'You will be able to evaluate dialogues.',
      ],
      prerequisites: ['I know basic words.', 'I know pronouns.', 'I know polite forms.'],
      topics: [
        { id: 'tp-1', title: 'Oral Greetings and Social Codes', sourceType: 'textbook', alignedObjectives: [1, 2] },
        { id: 'tp-2', title: 'Written Salutations and Recognition', sourceType: 'textbook', alignedObjectives: [3, 4] },
      ],
    },
    0,
  );
  assert.deepEqual(
    formatSplitP3Chapter.topics.map(t => t.title),
    ['Greetings and Salutations', 'Social Codes and Contextual Usage'],
  );

  // 7. Real-world 4-Subdomain regression test (Saluer et Prendre Congé, Se Présenter, Présenter Quelqu’un, Décrire Quelqu’un):
  // Strips activity wrappers ("Role-plays of...", "Singing and reciting poems about..."), drops pure media/task containers
  // ("And comprehension of introductory texts", "Simple texts and postcards...", "Notes and descriptions", "Drawing and filling identity cards",
  // "Descriptive texts and photos", "Short postcards and notes..."), deduplicates "Common written greeting phrases" against "Basic greeting phrases",
  // strips trailing "orally", and emits zero robotic "Core concepts, forms, and contextual usage of ... within ..." boilerplate items.
  const realWorldDomain = ensureMinimumTwoSubdomainsPerDomain({
    id: 'dom-fr-1',
    title: 'L’Identité et les Relations Sociales',
    isExistingUnit: false,
    stats: {
      aligned: 4,
      missing: 0,
      outOfScope: 0,
      chaptersCount: 0,
      topicsCount: 4,
      headersCount: 8,
      segmentsCount: 0,
      warningsCount: 0,
    },
    summary: ['Aligned 4 sub-strands.'],
    alignedScope: [
      {
        title: 'Saluer et Prendre Congé',
        action: 'aligned',
        description: 'Required by Syllabus.',
        reason: 'Matched.',
        path: ['Domain 1'],
        sections: [
          {
            title: 'Basic greeting phrases',
            items: ['Core concepts, forms, and contextual usage of Basic greeting phrases within Saluer et Prendre Congé'],
          },
          {
            title: 'Responding to greetings with social politeness',
            items: ['Core concepts, forms, and contextual usage of Responding to greetings with social politeness within Saluer et Prendre Congé'],
          },
          {
            title: 'Contextual use at home, school, market',
            items: ['Core concepts, forms, and contextual usage of Contextual use at home, school, market within Saluer et Prendre Congé'],
          },
          {
            title: 'Common written greeting phrases',
            items: ['Core concepts, forms, and contextual usage of Common written greeting phrases within Saluer et Prendre Congé'],
          },
          {
            title: 'Simple farewell expressions',
            items: ['Core concepts, forms, and contextual usage of Simple farewell expressions within Saluer et Prendre Congé'],
          },
        ],
      },
      {
        title: 'Se Présenter',
        action: 'aligned',
        description: 'Required by Syllabus.',
        reason: 'Matched.',
        path: ['Domain 1'],
        sections: [
          {
            title: 'Introducing oneself and others',
            items: ['Core concepts, forms, and contextual usage of Introducing oneself and others within Se Présenter'],
          },
          {
            title: 'Asking about names and nationality',
            items: ['Core concepts, forms, and contextual usage of Asking about names and nationality within Se Présenter'],
          },
          {
            title: 'Role-plays of introductions in different places',
            items: ['Core concepts, forms, and contextual usage of Role-plays of introductions in different places within Se Présenter'],
          },
          {
            title: 'And comprehension of introductory texts',
            items: ['Core concepts, forms, and contextual usage of And comprehension of introductory texts within Se Présenter'],
          },
          {
            title: 'Personal information',
            items: ['Core concepts, forms, and contextual usage of Personal information within Se Présenter'],
          },
        ],
      },
      {
        title: 'Présenter Quelqu’un',
        action: 'aligned',
        description: 'Required by Syllabus.',
        reason: 'Matched.',
        path: ['Domain 1'],
        sections: [
          {
            title: 'And understanding introductions of third parties',
            items: ['Core concepts, forms, and contextual usage of And understanding introductions of third parties within Présenter Quelqu’un'],
          },
          {
            title: 'Descriptions of people',
            items: ['Core concepts, forms, and contextual usage of Descriptions of people within Présenter Quelqu’un'],
          },
          {
            title: 'Simple texts and postcards presenting others',
            items: ['Core concepts, forms, and contextual usage of Simple texts and postcards presenting others within Présenter Quelqu’un'],
          },
          {
            title: 'Notes and descriptions',
            items: ['Core concepts, forms, and contextual usage of Notes and descriptions within Présenter Quelqu’un'],
          },
          {
            title: 'Drawing and filling identity cards',
            items: ['Core concepts, forms, and contextual usage of Drawing and filling identity cards within Présenter Quelqu’un'],
          },
        ],
      },
      {
        title: 'Décrire Quelqu’un',
        action: 'aligned',
        description: 'Required by Syllabus.',
        reason: 'Matched.',
        path: ['Domain 1'],
        sections: [
          {
            title: 'Identifying and describing body parts',
            items: ['Core concepts, forms, and contextual usage of Identifying and describing body parts within Décrire Quelqu’un'],
          },
          {
            title: 'Using descriptive adjectives orally',
            items: ['Core concepts, forms, and contextual usage of Using descriptive adjectives orally within Décrire Quelqu’un'],
          },
          {
            title: 'Singing and reciting poems about physical traits',
            items: ['Core concepts, forms, and contextual usage of Singing and reciting poems about physical traits within Décrire Quelqu’un'],
          },
          {
            title: 'Descriptive texts and photos',
            items: ['Core concepts, forms, and contextual usage of Descriptive texts and photos within Décrire Quelqu’un'],
          },
          {
            title: 'Short postcards and notes describing persons',
            items: ['Core concepts, forms, and contextual usage of Short postcards and notes describing persons within Décrire Quelqu’un'],
          },
        ],
      },
    ],
    missingScope: [],
    outOfScope: [],
    warnings: [],
  });

  assert.deepEqual(
    realWorldDomain.alignedScope[0].sections?.map(s => s.title),
    [
      'Basic greeting phrases',
      'Responding to greetings with social politeness',
      'Contextual use at home, school, market',
      'Simple farewell expressions',
    ],
    'Change 1 deduplicates Common written greeting phrases against Basic greeting phrases',
  );
  assert.deepEqual(
    realWorldDomain.alignedScope[1].sections?.map(s => s.title),
    [
      'Introducing oneself and others',
      'Asking about names and nationality',
      'Introductions in different places',
      'Personal information',
    ],
    'Change 2 strips Role-plays of... and drops And comprehension of introductory texts',
  );
  assert.deepEqual(
    realWorldDomain.alignedScope[2].sections?.map(s => s.title),
    ['Introductions of third parties', 'Descriptions of people'],
    'Change 3 cleans And understanding... and drops postcards, notes, and drawing/filling identity cards',
  );
  assert.deepEqual(
    realWorldDomain.alignedScope[3].sections?.map(s => s.title),
    ['Identifying and describing body parts', 'Descriptive adjectives', 'Physical traits'],
    'Change 4 cleans Using ... orally, extracts Physical traits from Singing and reciting poems, and drops photos/postcards',
  );
  for (const sd of realWorldDomain.alignedScope) {
    assert.ok((sd.sections?.length ?? 0) >= 2);
    for (const sec of sd.sections ?? []) {
      assert.equal(sec.items, undefined, `Section "${sec.title}" has no robotic boilerplate sub-items`);
    }
  }

  // 8. Phase 4 Content & Title Regression Test (Changes 1, 2, 4, 5, 6, 7, 8 from French Phase 4 Report):
  // - Rejoins split dialogue continuation ("Rose : Ça va bien, merci.\n\nEt toi ?\nPaul : Ça va.")
  // - Restores missing speaker labels on unlabeled 2-person dialogues ("Bonjour, Madame.\nBonjour, Luc.")
  // - Strips worksheet fill-in-the-blank exercises ("Voici une activité...", "1. – Comment il s'appelle ?\n– Il s'appelle [nom de la personne]")
  // - Strips "Activité d'application : Les élèves doivent lire..." and numbered comprehension questions ("1. De qui parle le texte ?")
  // - Strips page-layout artifact "« ci-dessus » signifiant « above »" and fixes "l'adjectif possessif correspondant, ici « ghanéen »"
  // - Cleans Topic/Section titles ("Presentation Dialogues and Descriptive Texts", "Designing Personal Identity Cards", "Self-Presentation Practice")
  const change1Content = cleanMappedContentProse(
    [
      'Voici un dialogue illustratif :',
      '',
      'Paul : Bonjour, Rose.',
      'Rose : Bonjour, Paul.',
      'Paul : Comment ça va ?',
      'Rose : Ça va bien, merci.',
      '',
      'Et toi ?',
      'Paul : Ça va.',
      'Rose : Au revoir, Paul.',
    ].join('\n'),
  );
  assert.match(
    change1Content,
    /Rose : Ça va bien, merci\. Et toi \?\nPaul : Ça va\./,
    'Rejoins split "Et toi ?" onto Rose speaker turn',
  );

  const change2Content = cleanMappedContentProse(
    [
      'Dialogue avec un professeur ou une personne âgée :',
      'Bonjour, Madame.',
      'Bonjour, Luc.',
      'Comment vas-tu ?',
      'Je vais bien, merci. Et vous ?',
      'Je vais aussi bien. Au revoir, Luc. À demain.',
      'Au revoir, Madame.',
    ].join('\n'),
  );
  assert.match(change2Content, /Luc : Bonjour, Madame\./);
  assert.match(change2Content, /Madame : Bonjour, Luc\./);
  assert.match(change2Content, /Luc : Je vais bien, merci\. Et vous \?/);

  const change5Content = cleanMappedContentProse(
    [
      "Pour exprimer la nationalité, on utilise « Il est » suivi de l'adjectif possessif correspondant, ici « ghanéen » indiquant qu'il vient du Ghana.",
      '',
      'Voici une activité pour appliquer ces questions et réponses clés à la présentation des amis ou membres de la famille :',
      '',
      "1. – Comment il s'appelle ?",
      "– Il s'appelle [nom de la personne]",
      '',
      '2. – Quel est son nom de famille ?',
      '– Son nom de famille est [nom de famille]',
      '',
      'Ces questions simples sont fondamentales pour présenter quelqu’un en français.',
    ].join('\n'),
  );
  assert.match(change5Content, /l'adjectif de nationalité correspondant, ici « ghanéen »/);
  assert.doesNotMatch(change5Content, /Voici une activité|\[nom de la personne\]|\[nom de famille\]/);

  const change6Content = cleanMappedContentProse(
    [
      "Dans ce texte, on présente Monsieur André Ayew en donnant des informations personnelles essentielles.",
      '',
      'Voici les vocabulaires clés et leurs significations :',
      '',
      "- « Monsieur » signifie Mister ou Sir, une formule de politesse pour s'adresser à un homme.",
      "- « footballeur » signifie footballer, quelqu'un qui joue au football.",
      '',
      "Activité d'application :",
      '',
      "Les élèves doivent lire le texte attentivement et répondre aux questions suivantes pour pratiquer la compréhension et la restitution d'informations personnelles :",
      '1. De qui parle le texte ?',
      '2. Quel est son nom de famille ?',
      '3. Quel est son prénom ?',
      '',
      'Ce type de présentation textuelle est couramment utilisé dans des contextes scolaires.',
    ].join('\n'),
  );
  assert.doesNotMatch(change6Content, /Activité d'application|Les élèves doivent lire|1\. De qui parle le texte \?/);
  assert.doesNotMatch(change6Content, /^- « Monsieur »/m);

  const change8Content = cleanMappedContentProse(
    'Vocabulaires et expressions importants incluent : « noir » qui signifie « dark », « beau » pour « handsome », « ci-dessus » signifiant « above » et « très » qui veut dire « very ».',
  );
  assert.doesNotMatch(change8Content, /ci-dessus/);
  assert.match(change8Content, /« très » qui veut dire « very »/);

  // Clean Topic & Section titles from Changes 3, 4, 6, 8
  assert.equal(
    stripModalityFormatQualifiers('Presentation Dialogues and Descriptive Texts').stripped,
    'Presentation and Descriptions',
  );
  assert.equal(
    stripModalityFormatQualifiers('Designing Personal Identity Cards').stripped,
    'Personal Identity Information and Records',
  );
  assert.equal(
    stripModalityFormatQualifiers('Creating and Filling Identity Cards with Physical Attributes').stripped,
    'Physical Attributes',
  );
  assert.equal(
    stripModalityFormatQualifiers('Self-Presentation Practice').stripped,
    'Self-Presentation in Everyday Contexts',
  );

  // 9. Phase 3 Disjoint alignedObjectives & Phase 5 "Use the aligned Objectives of each Topic as the Segment titles" (objectives mode):
  // - Verify overlapping Phase 3 alignedObjectives ([1, 2] + [2, 3, 4]) are repaired into disjoint [1, 2] + [3, 4]
  const overlappingP3Chapter = ensureMinimumTwoChapterTopics(
    {
      id: 'ch-1',
      chapter: 'Saluer et prendre congé',
      description: 'Covers French greetings and farewells.',
      objectives: [
        'You will be able to identify common French greeting expressions and their meanings.',
        'You will be able to respond politely to greetings using tu and vous.',
        'You will be able to apply farewell expressions in informal and formal contexts.',
        'You will be able to evaluate social register in greeting and farewell dialogues.',
      ],
      prerequisites: ['I know basic polite words.', 'I know pronouns.', 'I know school contexts.'],
      topics: [
        {
          id: 'tp-1-1',
          title: 'Common Greetings and Polite Expressions',
          sourceType: 'textbook',
          alignedObjectives: [1, 2],
        },
        {
          id: 'tp-1-2',
          title: 'Expressions for Farewells and Future Meetings',
          sourceType: 'textbook',
          alignedObjectives: [2, 3, 4],
        },
      ],
    },
    0,
  );
  assert.deepEqual(
    overlappingP3Chapter.topics[0].alignedObjectives,
    [1, 2],
    'Topic 1.1 keeps Objectives [1, 2]',
  );
  assert.deepEqual(
    overlappingP3Chapter.topics[1].alignedObjectives,
    [3, 4],
    'Topic 1.2 drops duplicate Objective 2 so Objectives [1, 2] and [3, 4] are 100% disjoint across Topics',
  );

  // - Verify detectPhase5OptionMode & resolveOutlinePhase5Route recognize the new 'objectives' option
  assert.equal(
    detectPhase5OptionMode(
      'Confirmed Content Mapping for Unit "L’Identité" (Saluer et prendre congé). Proceed to Phase 5: Segmentation and use the aligned Objectives of each Topic as the Segment titles.',
    ),
    'objectives',
  );
  const objectivesRoute = resolveOutlinePhase5Route(
    'Confirmed Content Mapping for Unit "L’Identité". Proceed to Phase 5: Segmentation and use the aligned Objectives of each Topic as the Segment titles.',
    {
      hasExistingOutline: false,
      activePhase: 5,
      hasPhase5ReportForActiveUnit: false,
      phase4Completed: true,
    },
  );
  assert.equal(objectivesRoute.optionMode, 'objectives');

  // - Verify refineObjectiveStatementToSegmentTitle strips "You will be able to..." AND strips Bloom verbs into a pure conceptual noun phrase
  assert.equal(
    refineObjectiveStatementToSegmentTitle(
      'You will be able to identify parts of God’s creation and analyze their importance.',
    ),
    'Parts of God’s Creation and Their Importance',
  );
  assert.equal(
    refineObjectiveStatementToSegmentTitle(
      'Parts of God’s Creation and Analyze Their Importance',
    ),
    'Parts of God’s Creation and Their Importance',
  );
  assert.equal(
    refineObjectiveStatementToSegmentTitle(
      'You will be able to define moral awareness and explain how humans govern themselves.',
    ),
    'Moral Awareness and Human Self-Governance',
  );
  assert.equal(
    refineObjectiveStatementToSegmentTitle(
      'You will be able to apply your understanding to analyze how humans demonstrate moral awareness and govern themselves.',
    ),
    'Human Moral Awareness and Self-Governance',
  );
  assert.equal(
    refineObjectiveStatementToSegmentTitle(
      'Your Understanding to Analyze How Humans Demonstrate Moral Awareness and Govern Themselves',
    ),
    'Human Moral Awareness and Self-Governance',
  );
  assert.equal(
    refineObjectiveStatementToSegmentTitle(
      'You will be able to evaluate and design responsible actions to protect and sustain the environment.',
    ),
    'Environmental Protection and Sustainability',
  );
  assert.equal(
    refineObjectiveStatementToSegmentTitle(
      'Responsible Actions to Protect and Sustain the Environment',
    ),
    'Environmental Protection and Sustainability',
  );
  assert.equal(
    refineObjectiveStatementToSegmentTitle('Using Farewell Expressions'),
    'Farewell Expressions',
  );
  assert.equal(
    refineObjectiveStatementToSegmentTitle(
      'You will be able to evaluate socio-pragmatic register in greeting and farewell dialogues.',
    ),
    'Polite and Formal Usage in Greeting and Farewell Dialogues',
  );
  assert.equal(
    refineObjectiveStatementToSegmentTitle(
      'You will be able to identify common French greeting expressions and their meanings.',
    ),
    'Common French Greeting Expressions and Meanings',
  );
  assert.equal(
    refineObjectiveStatementToSegmentTitle(
      'You will be able to respond politely to greetings using tu and vous.',
    ),
    'Polite Responses to Greetings',
  );

  // - Verify applyPhase5SegmentModeToPhase4Report + buildDeterministicPhase5FromPhase4Report fetch alignedObjectives from phase3Report, refine Segment titles, and split content/comment per Objective
  const p3ForObjectivesMode = {
    unitId: 'unit-1',
    unitTitle: 'L’Identité',
    isExistingUnit: false,
    summary: ['1 chapter'],
    chapters: [overlappingP3Chapter],
  };
  const p4ForObjectivesMode = {
    unitId: 'unit-1',
    unitTitle: 'L’Identité',
    isExistingUnit: false,
    summary: ['Mapped 2 topics'],
    chapters: [
      {
        id: 'ch-1',
        chapter: 'Saluer et prendre congé',
        topics: [
          {
            id: 'tp-1-1',
            title: 'Common Greetings and Polite Expressions',
            alignedObjectives: [1, 2],
            headers: [
              {
                id: 'fr-1:173',
                title: 'Saluer quelqu’un',
                sourceType: 'textbook',
                coordinates: ['fr-1:173'],
                content:
                  'Pour commencer une conversation, on utilise « Bonjour » qui signifie « Hello ». Pour demander comment va une personne, on dit « Comment ça va ? ».\n\nPaul : Bonjour, Rose.\nRose : Bonjour, Paul. Comment ça va ?\nPaul : Ça va bien, merci. Et toi ?',
                comment: 'Generate notes and questions on French greetings and polite responses.',
                hasAllFiveParts: true,
              },
            ],
            plannedSegments: [
              {
                id: 'seg-1-1-1',
                title: 'French Greetings and Responses',
                sourceHeaderIds: ['fr-1:173'],
                analysis: 'Single consolidated segment.',
              },
            ],
          },
          {
            id: 'tp-1-2',
            title: 'Expressions for Farewells and Future Meetings',
            alignedObjectives: [3, 4],
            headers: [
              {
                id: 'fr-1:220',
                title: 'Prendre congé',
                sourceType: 'textbook',
                coordinates: ['fr-1:220'],
                content:
                  'Pour dire au revoir à un ami, on utilise « Au revoir » et « À bientôt ».\n\nLorsque l’on parle à un professeur, on affiche un respect formel avec « Au revoir, Madame » et « Et vous ? ».',
                comment: 'Generate notes and questions on informal and formal farewells.',
                hasAllFiveParts: true,
              },
            ],
            plannedSegments: [
              {
                id: 'seg-1-2-1',
                title: 'Using Farewell Expressions',
                sourceHeaderIds: ['fr-1:220'],
                analysis: 'Single consolidated segment.',
              },
            ],
          },
        ],
      },
    ],
  };

  const updatedP4WithObjectives = applyPhase5SegmentModeToPhase4Report(
    p4ForObjectivesMode,
    'Confirmed Content Mapping for Unit "L’Identité". Proceed to Phase 5: Segmentation and use the aligned Objectives of each Topic as the Segment titles.',
    p3ForObjectivesMode,
  );
  assert.deepEqual(
    updatedP4WithObjectives.chapters[0].topics[0].plannedSegments?.map(s => s.title),
    [
      'Common French Greeting Expressions and Meanings',
      'Polite Responses to Greetings',
    ],
    'Topic 1.1 plannedSegments are replaced with refined titles for aligned Objectives 1 and 2',
  );
  assert.deepEqual(
    updatedP4WithObjectives.chapters[0].topics[1].plannedSegments?.map(s => s.title),
    [
      'Farewell Expressions in Informal and Formal Contexts',
      'Social Register in Greeting and Farewell Dialogues',
    ],
    'Topic 1.2 plannedSegments are replaced with refined titles for aligned Objectives 3 and 4 (zero overlap with Topic 1.1)',
  );

  const detP5Objectives = buildDeterministicPhase5FromPhase4Report(
    updatedP4WithObjectives,
    'objectives',
    null,
    p3ForObjectivesMode,
  );
  assert.equal(detP5Objectives.chapters[0].topics[0].segments.length, 2);
  assert.equal(detP5Objectives.chapters[0].topics[1].segments.length, 2);
  assert.match(detP5Objectives.chapters[0].topics[0].segments[0].content, /« Bonjour »/);
  assert.match(detP5Objectives.chapters[0].topics[0].segments[1].content, /Paul : Bonjour, Rose\./);

  // - Verify createOutlinePhase5SkeletonReport creates fresh pending tasks with the Objective-refined titles even when a previous Phase 5 report had segment-1-1-1
  const staleExistingP5 = {
    unitId: 'unit-1',
    unitTitle: 'L’Identité',
    summary: ['Old'],
    chapters: [
      {
        id: 'ch-1',
        chapter: 'Saluer et prendre congé',
        topics: [
          {
            id: 'tp-1-1',
            title: 'Common Greetings and Polite Expressions',
            segments: [
              {
                id: 'segment-1-1-1',
                title: 'Old Consolidated Segment Title',
                content: 'Old content.',
                comment: 'Old comment.',
                hasScreenAndScript: true,
              },
            ],
          },
        ],
      },
    ],
  };
  const freshObjectivesSkeleton = createOutlinePhase5SkeletonReport(
    updatedP4WithObjectives,
    staleExistingP5,
  );
  assert.equal(
    freshObjectivesSkeleton.chapters[0].topics[0].segments[0].title,
    'Common French Greeting Expressions and Meanings',
    'Replaces stale segment-1-1-1 title with the new Objective-refined title',
  );
  assert.equal(
    freshObjectivesSkeleton.chapters[0].topics[0].segments[0].hasScreenAndScript,
    false,
    'Marks the new Objective-aligned segment as pending so Phase 5 generates fresh content and comment for it',
  );
});
