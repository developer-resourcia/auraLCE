import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');

const bundle = await build({
  stdin: {
    contents: `
      export { createElement } from 'react';
      export { renderToStaticMarkup } from 'react-dom/server';
      export { EngineReviewView } from './src/app/components/engine/EngineReviewView';
      export { AssessmentPhaseMessageBubble } from './src/app/components/engine/AssessmentPhaseMessageBubble';
      export { AuraMessageCard } from './src/app/components/engine/AuraMessageCard';
      export { EngineInlineInputBubble } from './src/app/components/engine/EngineInlineInputBubble';
      export { OutlinePhaseApprovalBubble } from './src/app/components/engine/OutlinePhaseApprovalBubble';
      export {
        CollectionPanel,
        hasPresentPartData,
        hasPresentSegmentData,
      } from './src/app/components/engine/CollectionPanel';
      export { presentPhase1SegmentReview } from './src/app/components/engine/presentPhaseReview';
      export { buildPresentAnalysisPrompt } from './src/utils/stageAnalysisPrompts/presentPrompt';
      export { buildPresentGenerationPrompt } from './src/utils/stageGenerationPrompts/presentGenerationPrompt';
      export { buildRequestTargetSnapshot, parseAnalyzedChatReply, applyIsolatedOutlineReportFeedbackUpdate, parseProposalIntroduction } from './src/utils/engineRequestHandler';
      export { parseOutlinePhaseApprovalMessage } from './src/utils/outlineApprovalBubble';
      export { toStoredMessages, fromStoredMessages } from './src/utils/engineChats';
      export { validateEngineJson } from './src/utils/engineValidation';
      export * from './src/utils/PresentPrompts/Framework/shared';
      export * from './src/utils/PresentPrompts/Framework/PresentHandler_Prompt';
      export * from './src/utils/PresentPrompts/Framework/promptCatalogue';
      export * from './src/utils/auraForgePhases';
      export * from './src/utils/structuredMessageBubble';
      export * from './src/utils/questionLanguages';
      export * from './src/utils/presentImageGridComposite';
      export * from './src/utils/embedViewportScale';
      export { buildPresentPhase1EmptyPrompt } from './src/utils/PresentPrompts/PhasesMode/Input/Empty/Phase1_Prompt';
  export { buildPresentPhase1EditPrompt } from './src/utils/PresentPrompts/PhasesMode/Feedback/PhaseEdits/Phase1_Edit_Prompt';
    `,
    resolveDir: process.cwd(),
    loader: 'tsx',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
  jsx: 'automatic',
  loader: { '.css': 'empty' },
  define: { 'process.env.NODE_ENV': '"production"' },
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(process.cwd() + '/package.json');",
  },
  logLevel: 'error',
});

const api = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

const SUBJECT_UUID = '11111111-1111-4111-8111-111111111111';
const CHAPTER_UUID = '22222222-2222-4222-8222-222222222222';
const PART_UUID = '33333333-3333-4333-8333-333333333333';
const SEG1_UUID = '44444444-4444-4444-8444-444444444441';
const SEG2_UUID = '44444444-4444-4444-8444-444444444442';
const WORKSPACE_UUID = '55555555-5555-4555-8555-555555555555';
const CHAT_UUID = '66666666-6666-4666-8666-666666666666';

const sampleSegments = [
  {
    id: SEG1_UUID,
    index: 1,
    title: 'Cardiac Chambers and One-Way Valves',
    sourceContent:
      'The heart has four chambers (right atrium, right ventricle, left atrium, left ventricle) and four valves (tricuspid, pulmonary semilunar, bicuspid/mitral, aortic semilunar) enforcing one-way flow.',
    sourceComment:
      'Create clear presentation slides contrasting atria vs. ventricles and showing how valves prevent backflow.',
    sourceContentImages: ['https://cdn.aura.edu/heart-diagram.png'],
    sourceQuestionImages: [],
    hasExistingPresentation: false,
    existingNotesCount: 0,
    existingImagesCount: 0,
    existingVideosCount: 0,
    existingEmbedsCount: 0,
    existingQuestionsCount: 0,
  },
  {
    id: SEG2_UUID,
    index: 2,
    title: 'Double Circulation and Ventricular Pressure',
    sourceContent:
      'The right ventricle pumps deoxygenated blood to the lungs at lower pressure, while the thicker-walled left ventricle pumps oxygenated blood to the entire body at high systemic pressure.',
    sourceComment:
      'Contrast pulmonary vs. systemic circulation and link left ventricular myocardial thickness to pumping distance.',
    sourceContentImages: [],
    sourceQuestionImages: [],
    hasExistingPresentation: false,
    existingNotesCount: 0,
    existingImagesCount: 0,
    existingVideosCount: 0,
    existingEmbedsCount: 0,
    existingQuestionsCount: 0,
  },
];

test('Present setup gate asks for checkpoint count, language, and samples first when unspecified, and routes all 5 surgical targets', () => {
  assert.equal(api.PRESENT_PROMPT_CATALOGUE.length, 14);
  assert.equal(api.extractPresentCheckpointCountFromText('prepare presentation for Segment 1'), null);
  assert.equal(api.extractPresentCheckpointCountFromText('slides only'), 0);
  assert.equal(api.extractPresentCheckpointCountFromText('Set 3 checkpoint questions per segment'), 3);

  // Surgical detector covers all 5 Present item families
  assert.equal(api.detectPresentSurgicalTargetKind('Rewrite bullet points on slide 2', true), 'note');
  assert.equal(api.detectPresentSurgicalTargetKind('Move annotation pin to Col 24 × Row 12', true), 'image_annotation');
  assert.equal(api.detectPresentSurgicalTargetKind('Update video 1 title', true), 'video');
  assert.equal(api.detectPresentSurgicalTargetKind('Update simulation embed 1', true), 'embed');
  assert.equal(api.detectPresentSurgicalTargetKind('Fix distractors on checkpoint 2', true), 'practice_question');

  const missingSetupSnap = api.buildRequestTargetSnapshot({
    stage: 'Present',
    className: 'Grade 8',
    subjectName: 'Biology',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'The Circulatory System',
    partTitle: 'Structure and Pumping Action of the Heart',
    targetId: null,
    presentSourceStatus: {
      partId: PART_UUID,
      partTitle: 'Structure and Pumping Action of the Heart',
      segments: sampleSegments,
      hasExistingPresentation: false,
      needsSetupConfirmation: true,
      hasPhase1Storyboards: false,
      phase1Completed: false,
      userPrompt: 'prepare presentation',
    },
  });
  assert.equal(missingSetupSnap.targetReady, true, 'Part-level fallback unlocks Phase 1 across all Topic segments');

  const guarded = api.parseAnalyzedChatReply({
    rawReply:
      '<aura_present_phase1_segments>{"segments":[{"id":"s1","title":"Premature"}]}</aura_present_phase1_segments><aura_action>{"intent":"confirm_generation"}</aura_action>',
    userPrompt: 'prepare presentation',
    snapshot: missingSetupSnap,
  });
  assert.equal(guarded.intent, 'conversation');
  assert.equal(guarded.presentPhase1Segments ?? undefined, undefined);
  assert.equal(guarded.inlineInputPrompt?.kind, 'present_setup');

  const setupHtml = api.renderToStaticMarkup(
    api.createElement(api.EngineInlineInputBubble, {
      prompt: guarded.inlineInputPrompt,
      autoFocus: true,
      onSubmit: () => {},
    }),
  );
  assert.match(setupHtml, /Present · Required Response/);
  assert.match(setupHtml, /data-engine-present-checkpoint-input/);
  assert.match(setupHtml, /data-engine-present-checkpoint-preset="0"/);
  assert.match(setupHtml, /Slides Only/);
  assert.match(setupHtml, /data-engine-question-language-picker/);
  assert.doesNotMatch(
    setupHtml,
    /data-engine-question-samples-section/,
    'Present Phase 1 setup card removes Question Samples in favor of Phase 2 multimedia samples',
  );
});

test('Present Phase 1 -> Phase 2 workflow: Storyboard parsing, Review report, isolated Feedback, pre-filled segment confirmation, and AuraForge_Phase* sync', async () => {
  const readySnap = api.buildRequestTargetSnapshot({
    stage: 'Present',
    className: 'Grade 8',
    subjectName: 'Biology',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'The Circulatory System',
    partTitle: 'Structure and Pumping Action of the Heart',
    targetId: SEG1_UUID,
    presentSourceStatus: {
      partId: PART_UUID,
      partTitle: 'Structure and Pumping Action of the Heart',
      segments: sampleSegments,
      hasExistingPresentation: false,
      checkpointQuestionCount: 3,
      contentLanguage: 'French',
      presentationSamples: [{ name: 'Slide_Style_Guide.md', excerpt: 'Max 3 crisp bullets per slide.' }],
      hasPhase1Storyboards: false,
      phase1Completed: false,
      userPrompt: 'Set 3 checkpoint questions per segment (Language: French · Samples: Slide_Style_Guide.md)',
    },
  });

  const p1Prompt = api.buildPresentAnalysisPrompt(readySnap);
  assert.match(p1Prompt, /Present Phase 1 \(Segment Presentation Storyboard/);
  assert.match(p1Prompt, /https:\/\/cdn\.aura\.edu\/heart-diagram\.png/);
  assert.match(p1Prompt, /Slide_Style_Guide\.md/);

  const rawP1Reply = [
    '<aura_message_bubble>{"phase":1,"mode":"input_empty","status":"awaiting_review","heading":"Phase 1: Present Storyboards — Structure and Pumping Action of the Heart","overview":"Designed 2 Segment Storyboards with visual annotations and checkpoints.","highlights":[{"label":"Segment 1","summary":"3 slides"}],"nextActionPrompt":"Inspect a Segment Storyboard Card below."}</aura_message_bubble>',
    '<aura_present_phase1_segments>' +
      JSON.stringify({
        partTitle: 'Structure and Pumping Action of the Heart',
        chapterTitle: 'The Circulatory System',
        segments: [
          {
            id: SEG1_UUID,
            segmentOrder: 1,
            title: 'Cardiac Chambers and One-Way Valves',
            description: 'Introduces the four cardiac chambers and shows how valves enforce unidirectional blood flow.',
            recommendedCheckpointCount: 3,
            slideBeats: [
              { slideNumber: 1, title: 'Upper Atria vs. Lower Ventricles', bulletSummary: ['Receiving vs. pumping chambers', 'Septum separation'] },
              { slideNumber: 2, title: 'Atrioventricular & Semilunar Valves', bulletSummary: ['Tricuspid and bicuspid action', 'Preventing backflow'] },
            ],
            mediaPlan: [
              {
                kind: 'image',
                title: 'Labeled Four-Chamber Heart Diagram',
                sourceUrl: 'https://cdn.aura.edu/heart-diagram.png',
                gridLayout: 'landscape',
                referenceSpec: 'Cross-section of the human heart showing chambers and valves.',
                imagePrompt: 'Clean educational illustration of a human heart cut open from the front, showing the four chambers and four valves, red and blue tones, white background, no text, 10:7 landscape.',
                plannedAnnotations: [
                  { title: 'Bicuspid Valve', position: 'Col 26 × Row 15', comment: 'Prevents backflow into left atrium' },
                ],
              },
            ],
            sampleCheckpoints: ['Quel clapet empêche le reflux du sang vers l’oreillette gauche ?'],
          },
          {
            id: SEG2_UUID,
            segmentOrder: 2,
            title: 'Double Circulation and Ventricular Pressure',
            description: 'Contrasts pulmonary and systemic loops and ventricular wall thickness.',
            recommendedCheckpointCount: 3,
            slideBeats: [
              { slideNumber: 1, title: 'Pulmonary vs. Systemic Loops', bulletSummary: ['Lung oxygenation loop', 'Systemic delivery loop'] },
              { slideNumber: 2, title: 'Why Left Ventricular Wall Is Thicker', bulletSummary: ['High systemic resistance', 'Myocardial force'] },
            ],
            mediaPlan: [],
            sampleCheckpoints: ['Pourquoi la paroi du ventricule gauche est-elle plus épaisse ?'],
          },
        ],
      }) +
      '</aura_present_phase1_segments>',
    '<aura_action>{"intent":"confirm_generation"}</aura_action>',
  ].join('\n');

  const parsed = api.parseAnalyzedChatReply({
    rawReply: rawP1Reply,
    userPrompt: 'Set 3 checkpoint questions per segment',
    snapshot: readySnap,
  });
  assert.equal(parsed.intent, 'conversation', 'Phase 1 locks premature confirm_generation');
  assert.equal(parsed.presentPhase1Segments?.length, 2);
  assert.equal(parsed.presentPhase1Segments[0].id, SEG1_UUID);
  assert.equal(parsed.presentPhase1Segments[0].contentLanguage, 'French');

  // Structured message bubble & Review Mode report render cleanly
  const bubbleView = api.buildUniversalStructuredMessageView({
    stage: 'Present',
    text: parsed.text,
    presentPhase1Segments: parsed.presentPhase1Segments,
  });
  assert.equal(bubbleView.badge, 'Present · Phase 1');

  const rev = api.presentPhase1SegmentReview(parsed.presentPhase1Segments[0], {
    className: 'Grade 8',
    subjectName: 'Biology',
  });
  const revHtml = api.renderToStaticMarkup(
    api.createElement(api.EngineReviewView, {
      review: rev.review,
      analysis: rev.analysis,
      view: 'report',
    }),
  );
  assert.match(revHtml, /Upper Atria vs\. Lower Ventricles/);
  // Phase 1 suggests images with ready-to-use prompts; coordinates are only planned in Phase 2.
  assert.match(revHtml, /Suggested Image: Labeled Four-Chamber Heart Diagram/);
  assert.match(revHtml, /Landscape 10:7 image/);
  assert.match(revHtml, />Image prompt<\/h4>[\s\S]*?Clean educational illustration of a human heart cut open from the front/);
  assert.match(revHtml, />Teaching purpose<\/h4>[\s\S]*?Cross-section of the human heart showing chambers and valves\./);
  assert.doesNotMatch(revHtml, /Col 26 × Row 15|Planned coordinate annotations|landscape grid/, 'no planned coordinate pins in Phase 1');
  assert.equal(parsed.presentPhase1Segments[0].mediaPlan[0].plannedAnnotations, undefined, 'legacy planned pins are dropped when parsed');
  const copied = api.formatPresentImageSuggestionsForCopy(parsed.presentPhase1Segments[0]);
  assert.equal(
    copied,
    [
      'Image suggestions for "Cardiac Chambers and One-Way Valves"',
      '',
      '1. Labeled Four-Chamber Heart Diagram (Landscape, 10:7 aspect ratio)',
      'Prompt: Clean educational illustration of a human heart cut open from the front, showing the four chambers and four valves, red and blue tones, white background, no text, 10:7 landscape.',
      'Purpose: Cross-section of the human heart showing chambers and valves.',
      'Source image: https://cdn.aura.edu/heart-diagram.png',
    ].join('\n'),
  );
  assert.equal(api.formatPresentImageSuggestionsForCopy(parsed.presentPhase1Segments[1]), '', 'segments without image suggestions copy nothing');
  const phase1Prompt = api.buildPresentPhase1EmptyPrompt({ targetSnapshot: readySnap, checkpointQuestionCount: 3 });
  assert.match(phase1Prompt, /`imagePrompt` describes exactly how the image should look/);
  assert.match(phase1Prompt, /"imagePrompt": "<40 to 90 word image-generation prompt/);
  assert.match(phase1Prompt, /Do NOT plan annotation coordinates/);
  assert.doesNotMatch(phase1Prompt, /plannedAnnotations/);
  assert.match(revHtml, /Slide_Style_Guide\.md/);

  // Pre-filled Phase 2 segment confirmation bubble has value="3"
  const segCountHtml = api.renderToStaticMarkup(
    api.createElement(api.EngineInlineInputBubble, {
      prompt: {
        kind: 'present_segment_count',
        segmentId: SEG1_UUID,
        segmentTitle: 'Cardiac Chambers and One-Way Valves',
        suggestedCount: 3,
        contentLanguage: 'French',
        uploadedImages: [
          {
            id: 'pimg-1',
            name: 'heart-cross-section.png',
            fileUrl: 'https://pub-aura.r2.dev/Coursework/Images/Presentation/heart-cross-section.png',
            gridLayout: 'landscape',
            gridReference: 'Col 40 × Row 28',
          },
        ],
        uploadedVideos: [
          {
            id: 'pvid-1',
            name: 'YouTube Video (dQw4w9WgXcQ)',
            sourceKind: 'url',
            fileUrl: '',
            url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          },
        ],
        segmentReport: parsed.presentPhase1Segments[0],
        allSegments: parsed.presentPhase1Segments,
        status: 'pending',
      },
      autoFocus: true,
      onSubmit: () => {},
    }),
  );
  assert.match(segCountHtml, /Present · Phase 2 Input/);
  assert.match(segCountHtml, /value="3"/);
  assert.doesNotMatch(segCountHtml, /data-engine-question-samples-section/);
  assert.match(segCountHtml, /data-engine-present-images-section/);
  assert.match(segCountHtml, /data-engine-present-image-orientation="landscape"/);
  assert.match(segCountHtml, /Landscape \(40×28\)/);
  assert.match(segCountHtml, /Portrait \(28×40\)/);
  assert.match(segCountHtml, /Col 40 × Row 28/);
  assert.match(segCountHtml, /data-engine-present-videos-section/);
  assert.match(segCountHtml, /data-engine-upload-present-video/);
  assert.match(segCountHtml, /data-engine-present-video-url-toggle/);

  // Phase 2 generation spec & Step 2 prompt forbid `"type"` on Present practiceQuestions and enforce English explanations
  const p2Spec = api.buildPresentPhase2GenerationSpec(parsed.presentPhase1Segments[0], readySnap.presentSourceStatus);
  assert.match(p2Spec.refinedPrompt, /Do NOT include a `"type"` field on `practiceQuestions`/);
  assert.match(p2Spec.refinedPrompt, /STRICT TEACHER PRESENTATION \/ SLIDE SAMPLE MANDATE/);
  assert.match(api.buildPresentGenerationPrompt(), /NEVER include a `"type"` field on `practiceQuestions`/);
  assert.match(api.buildPresentGenerationPrompt(), /ALWAYS written strictly in English/);

  // AuraForge_PhaseWorkflows & AuraForge_PhaseReports sync for Present (`0/2 -> 1/2 -> 1/1`)
  const dbWorkflows = new Map();
  const dbReports = new Map();
  let wfSeq = 1;
  let repSeq = 1;
  const mockClient = {
    async rpc(name, args) {
      if (name === 'auraforge_phase_workflows_sync') {
        const saved = args.p_rows.map(r => {
          const id = r.id || `00000000-0000-4000-8000-00000000030${wfSeq++}`;
          assert.equal(r.stage, 'Present');
          assert.equal(r.target_id, PART_UUID);
          const row = { ...r, id, revision: (r.revision ?? 0) + 1 };
          dbWorkflows.set(id, row);
          return row;
        });
        return { data: saved, error: null };
      }
      if (name === 'auraforge_phase_report_upsert') {
        const id = `00000000-0000-4000-8000-00000000040${repSeq++}`;
        const row = {
          id,
          workflow_id: args.p_workflow_id,
          subject_id: SUBJECT_UUID,
          stage: 'Present',
          target_id: PART_UUID,
          unit_key: args.p_unit_key || '',
          phase: args.p_phase,
          report_kind: args.p_report_kind,
          report_revision: 1,
          report: args.p_report,
          report_hash: 'hash-' + id,
          status: 'awaiting_review',
          proposal_id: args.p_proposal_id ?? null,
        };
        dbReports.set(id, row);
        return { data: row, error: null };
      }
      if (name === 'auraforge_phase_report_decide') {
        const existing = dbReports.get(args.p_report_id);
        const updated = { ...existing, status: args.p_decision };
        dbReports.set(existing.id, updated);
        return { data: { report: updated }, error: null };
      }
      return { data: null, error: null };
    },
  };

  let state = await api.saveAuraForgePresentFromHistory(
    mockClient,
    [{ role: 'assistant', text: '', presentPhase1Segments: parsed.presentPhase1Segments }],
    { subjectId: SUBJECT_UUID, partId: PART_UUID, workspaceId: WORKSPACE_UUID, chatId: CHAT_UUID },
    { workflows: [], reports: [] },
  );
  assert.equal(state.workflows.length, 2);
  state = await api.decideAuraForgePresentReport(
    mockClient,
    { subjectId: SUBJECT_UUID, partId: PART_UUID, workspaceId: WORKSPACE_UUID, chatId: CHAT_UUID },
    state,
    {
      phase: 1,
      decision: 'approved',
      segment: parsed.presentPhase1Segments[0],
      allSegments: parsed.presentPhase1Segments,
    },
  );
  const ovAfterP1 = api.buildPresentPhaseOverview([], state, []);
  assert.equal(ovAfterP1.phases[0].completedCount, 1);
  assert.equal(ovAfterP1.phases[1].totalCount, 1);

  // Isolated Feedback on Segment 2 updates ONLY Segment 2 and leaves Segment 1 untouched
  const updatedSeg2 = {
    ...parsed.presentPhase1Segments[1],
    slideBeats: [
      ...parsed.presentPhase1Segments[1].slideBeats,
      { slideNumber: 3, title: 'Coronary Blood Supply to Heart Muscle', bulletSummary: ['Coronary arteries', 'Oxygenating myocardium'] },
    ],
  };
  const isolated = api.applyIsolatedOutlineReportFeedbackUpdate(
    {
      phase: 'present-1',
      segmentId: SEG2_UUID,
      segmentTitle: parsed.presentPhase1Segments[1].title,
      segment: parsed.presentPhase1Segments[1],
      allSegments: parsed.presentPhase1Segments,
    },
    { presentPhase1Segments: [updatedSeg2] },
  );
  assert.equal(isolated.presentPhase1AllSegments?.[0].slideBeats.length, 2, 'Segment 1 untouched');
  assert.equal(isolated.presentPhase1AllSegments?.[1].slideBeats.length, 3, 'Segment 2 updated in place');

  // Approval bubble parses Segment Storyboard approval cleanly
  const approvalBubble = api.parseOutlinePhaseApprovalMessage(
    'Approved Segment Storyboard "Cardiac Chambers and One-Way Valves" (Upper Atria vs. Lower Ventricles, Atrioventricular & Semilunar Valves). Proceed to Phase 2: Present Generation.',
    {
      presentSegmentsByTitle: new Map([
        [
          'cardiac chambers and one-way valves',
          {
            checkpointCount: 3,
            slideBeats: parsed.presentPhase1Segments[0].slideBeats.map(b => ({
              title: `Slide ${b.slideNumber}: ${b.title}`,
              subitems: b.bulletSummary,
            })),
          },
        ],
      ]),
    },
  );
  assert.ok(approvalBubble);
  assert.equal(approvalBubble.targetTitle, 'Cardiac Chambers and One-Way Valves');
  assert.equal(approvalBubble.heading, 'Phase 2: Present Generation');
  assert.equal(approvalBubble.subtitle, 'Cardiac Chambers and One-Way Valves');
  assert.equal(approvalBubble.scopeCountLabel, '2 Slides, 3 Checkpoints');
  assert.match(approvalBubble.nextPhaseBadge, /Phase 2 · Present Generation/);

  // Validated Present JSON conforms to strict Aura_Segments.presentation schema
  const generatedDeck = {
    notes: [
      { id: 'n_1', index_id: 1, title: 'Upper Atria vs. Lower Ventricles', points: ['Les oreillettes reçoivent le sang.', 'Les ventricules propulsent le sang.'] },
    ],
    images: [
      {
        id: 'img_1',
        index_id: 1,
        title: 'Labeled Four-Chamber Heart Diagram',
        fileUrl: '',
        url: 'https://cdn.aura.edu/heart-diagram.png',
        gridLayout: 'landscape',
        gridReference: 'Col 40 × Row 28',
        reference: 'Cross-section of the human heart.',
        annotations: [{ id: 'an_1', index_id: 1, title: 'Bicuspid Valve', position: 'Col 26 × Row 15', comment: 'One-way valve' }],
      },
    ],
    videos: [],
    embeds: [],
    practiceQuestions: [
      {
        id: 'q_1',
        index_id: 1,
        question: 'Quel clapet sépare l’oreillette gauche du ventricule gauche ?',
        options: ['La valvule bicuspide', 'La valvule tricuspide', 'L’aorte', 'La veine cave'],
        correctAnswer: 0,
        explanation: 'The bicuspid (mitral) valve ("La valvule bicuspide") prevents backflow from the left ventricle into the left atrium.',
      },
    ],
  };
  assert.doesNotThrow(() => api.validateEngineJson('Present', generatedDeck, 'ai'));

  // Phase 2 decision completes Segment 1 -> Phase 2 count becomes 1/1 completed
  state = await api.decideAuraForgePresentReport(
    mockClient,
    { subjectId: SUBJECT_UUID, partId: PART_UUID, workspaceId: WORKSPACE_UUID, chatId: CHAT_UUID },
    state,
    {
      phase: 2,
      decision: 'approved',
      segment: parsed.presentPhase1Segments[0],
      allSegments: parsed.presentPhase1Segments,
      phase2Presentation: generatedDeck,
      proposalId: 'prop-present-seg1',
    },
  );
  const ovAfterP2 = api.buildPresentPhaseOverview([], state, []);
  assert.equal(ovAfterP2.phases[1].completedCount, 1);
  assert.equal(ovAfterP2.phases[1].totalCount, 1);
  assert.equal(ovAfterP2.phases[1].status, 'completed');
});

test('QA audit regressions for Present: setup language resolution, isolated Segment 2 feedback edit, revision sync, snapshot restoration, and desktop/mobile chat rules', async () => {
  // 1. Present setup prompt string resolves selected language end-to-end
  const resolvedLang = api.resolveRequestedQuestionLanguage(
    'Set 3 checkpoint questions per segment (Language: French · Samples: Slide_Style_Guide.md)',
    ['prepare presentation'],
  );
  assert.equal(resolvedLang, 'French');

  // 2. Omitted/null recommendedCheckpointCount defaults to 3 (not 0), while explicit 0 stays 0
  const nullChkParsed = api.parsePresentPhase1Segments(
    '<aura_present_phase1_segments>' +
      JSON.stringify({
        segments: [{ id: SEG1_UUID, title: 'Seg 1', recommendedCheckpointCount: null, slideBeats: [] }],
      }) +
      '</aura_present_phase1_segments>',
    { knownSegments: sampleSegments },
  );
  assert.equal(nullChkParsed[0].recommendedCheckpointCount, 3);

  // 3. Isolated Feedback Edit on Segment 2 without explicit id/segmentOrder maps to Segment 2 and preserves updated checkpoint count
  const existingStoryboards = api.parsePresentPhase1Segments(
    '<aura_present_phase1_segments>' +
      JSON.stringify({
        segments: [
          { id: SEG1_UUID, segmentOrder: 1, title: sampleSegments[0].title, recommendedCheckpointCount: 3, slideBeats: [] },
          { id: SEG2_UUID, segmentOrder: 2, title: sampleSegments[1].title, recommendedCheckpointCount: 3, slideBeats: [] },
        ],
      }) +
      '</aura_present_phase1_segments>',
    { knownSegments: sampleSegments, checkpointQuestionCount: 3 },
  );

  const editSnap = api.buildRequestTargetSnapshot({
    stage: 'Present',
    className: 'Grade 8',
    subjectName: 'Biology',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'The Circulatory System',
    partTitle: 'Structure and Pumping Action of the Heart',
    targetId: SEG2_UUID,
    presentSourceStatus: {
      partId: PART_UUID,
      partTitle: 'Structure and Pumping Action of the Heart',
      segments: sampleSegments,
      hasExistingPresentation: false,
      checkpointQuestionCount: 3,
      hasPhase1Storyboards: true,
      phase1Completed: false,
      phase1FeedbackMode: 'edit',
      focusedSegmentId: SEG2_UUID,
      focusedSegmentTitle: sampleSegments[1].title,
      existingPhase1Storyboards: existingStoryboards,
      userPrompt: 'Change Segment 2 to 4 checkpoint questions',
    },
  });

  const editReply =
    '<aura_present_phase1_segments>' +
    JSON.stringify({
      segments: [
        {
          title: 'Paraphrased Ventricular Pressure',
          recommendedCheckpointCount: 4,
          slideBeats: [
            { slideNumber: 1, title: 'Pulmonary Loop', bulletSummary: ['Low pressure'] },
            { slideNumber: 2, title: 'Systemic Loop', bulletSummary: ['High pressure'] },
          ],
        },
      ],
    }) +
    '</aura_present_phase1_segments><aura_action>{"intent":"conversation"}</aura_action>';

  const parsedEdit = api.parseAnalyzedChatReply({
    rawReply: editReply,
    userPrompt: 'Change Segment 2 to 4 checkpoint questions',
    snapshot: editSnap,
  });
  assert.equal(parsedEdit.presentPhase1Segments?.length, 2);
  assert.equal(parsedEdit.presentPhase1Segments[0].id, SEG1_UUID);
  assert.equal(parsedEdit.presentPhase1Segments[0].recommendedCheckpointCount, 3, 'Segment 1 untouched');
  assert.equal(parsedEdit.presentPhase1Segments[1].id, SEG2_UUID);
  assert.equal(parsedEdit.presentPhase1Segments[1].recommendedCheckpointCount, 4, 'Segment 2 checkpoint count updated to 4');

  // 4. Strict revision-checked mock RPC + snapshot restoration + deleteAuraForgePresentPhaseCard
  const dbWorkflows = new Map();
  const dbReports = new Map();
  let seq = 1;
  const strictClient = {
    async rpc(name, args) {
      if (name === 'auraforge_phase_workflows_sync') {
        const saved = args.p_rows.map(r => {
          if (r.id && dbWorkflows.has(r.id)) {
            const existing = dbWorkflows.get(r.id);
            if (r.revision !== existing.revision) {
              // Mirror PostgreSQL stale-revision no-op behavior in 03_AuraForge_Phases_RPCs.sql!
              return existing;
            }
            const updated = { ...existing, ...r, revision: existing.revision + 1 };
            dbWorkflows.set(r.id, updated);
            return updated;
          }
          const id = `00000000-0000-4000-8000-00000000050${seq++}`;
          const created = { ...r, id, revision: 1 };
          dbWorkflows.set(id, created);
          return created;
        });
        return { data: saved, error: null };
      }
      if (name === 'auraforge_phase_report_upsert') {
        const id = `00000000-0000-4000-8000-00000000060${seq++}`;
        const row = {
          id,
          workflow_id: args.p_workflow_id,
          subject_id: SUBJECT_UUID,
          stage: 'Present',
          target_id: PART_UUID,
          unit_key: '',
          phase: args.p_phase,
          report_kind: args.p_report_kind,
          report_revision: 1,
          report: args.p_report,
          report_hash: 'b'.repeat(32),
          status: 'awaiting_review',
          proposal_id: args.p_proposal_id ?? null,
        };
        dbReports.set(id, row);
        return { data: row, error: null };
      }
      if (name === 'auraforge_phase_report_decide') {
        const rep = dbReports.get(args.p_report_id);
        const wf = dbWorkflows.get(rep.workflow_id);
        const updatedRep = { ...rep, status: args.p_decision };
        dbReports.set(rep.id, updatedRep);
        if (wf && args.p_decision === 'approved') {
          dbWorkflows.set(wf.id, { ...wf, revision: wf.revision + 1 });
        }
        return { data: { report: updatedRep, idempotent: false }, error: null };
      }
      if (name === 'auraforge_phase_delete') {
        return { data: { deletedWorkflow: args.p_phase === 1 }, error: null };
      }
      return { data: null, error: null };
    },
  };

  const identity = { subjectId: SUBJECT_UUID, partId: PART_UUID, workspaceId: WORKSPACE_UUID, chatId: CHAT_UUID };
  let state = await api.saveAuraForgePresentFromHistory(
    strictClient,
    [{ role: 'assistant', text: '', presentPhase1Segments: existingStoryboards }],
    identity,
    { workflows: [], reports: [] },
  );
  state = await api.decideAuraForgePresentReport(strictClient, identity, state, {
    phase: 1,
    decision: 'approved',
    segment: existingStoryboards[0],
    allSegments: existingStoryboards,
  });
  // Now save Phase 2 pending proposal AFTER Phase 1 approval: revision must match so phase2ProposalId persists!
  const deckPayload = { notes: [{ id: 'n1', index_id: 1, title: 'Slide 1', points: ['Pt 1'] }], images: [], videos: [], embeds: [], practiceQuestions: [] };
  state = await api.saveAuraForgePresentFromHistory(
    strictClient,
    [
      { role: 'assistant', text: '', presentPhase1Segments: existingStoryboards },
      {
        role: 'assistant',
        text: '',
        proposalStatus: 'pending',
        generatedResult: {
          proposalId: 'prop-strict-1',
          stage: 'Present',
          status: 'pending',
          presentWorkflow: {
            workflowKey: `${PART_UUID}::${SEG1_UUID}`,
            segmentId: SEG1_UUID,
            segmentTitle: existingStoryboards[0].title,
            partId: PART_UUID,
          },
          snapshot: { proposalId: 'prop-strict-1', after: deckPayload },
        },
      },
    ],
    identity,
    state,
  );
  assert.equal(
    state.workflows[0].structure.phase2ProposalId,
    'prop-strict-1',
    'Workflow structure updates cleanly after Phase 1 approval without stale-revision no-op',
  );
  const restoredHistory = api.presentPhaseRowsToHistory(state);
  const p2Entry = restoredHistory.find(h => h.generatedResult?.presentWorkflow);
  assert.deepEqual(p2Entry?.generatedResult?.snapshot?.after, deckPayload);

  // Deleting Phase 2 card keeps workflow at active_phase = 2 (ready to re-run Phase 2) and bumps revision
  const afterP2Delete = await api.deleteAuraForgePresentPhaseCard(strictClient, state, {
    id: 'pp2-1',
    segmentId: SEG1_UUID,
    title: existingStoryboards[0].title,
    phase: 2,
    workflowId: state.workflows[0].id,
  });
  assert.equal(afterP2Delete.workflows[0].active_phase, 2);
  assert.equal(afterP2Delete.reports.some(r => r.phase === 2), false);

  // 5. Verify UI invariants in EnginePage.tsx (chat model unlocked, desktop vs mobile chat collapse, Info beneath Retry)
  const engineSrc = await readFile('src/app/components/EnginePage.tsx', 'utf8');
  const closeChatMatches = [...engineSrc.matchAll(/setChatOpen\(false\)/g)];
  assert.equal(
    closeChatMatches.length,
    2,
    'Only mobile stage tabs and the explicit Collapse chat button may call setChatOpen(false)',
  );
  const p4RetryIdx = engineSrc.indexOf('data-engine-retry-phase4-task');
  const p4InfoIdx = engineSrc.indexOf('data-engine-info-phase4-task');
  assert.ok(p4RetryIdx > 0 && p4InfoIdx > p4RetryIdx && p4InfoIdx - p4RetryIdx < 2500);
  const p5RetryIdx = engineSrc.indexOf('data-engine-retry-phase5-task');
  const p5InfoIdx = engineSrc.indexOf('data-engine-info-phase5-task');
  assert.ok(p5RetryIdx > 0 && p5InfoIdx > p5RetryIdx && p5InfoIdx - p5RetryIdx < 2500);
  assert.match(engineSrc, /aria-label="Generation model"/);
  assert.doesNotMatch(
    engineSrc.slice(
      engineSrc.indexOf('aria-label="Generation model"') - 300,
      engineSrc.indexOf('aria-label="Generation model"') + 100,
    ),
    /isChatComposerLocked/,
    'Chat model dropdown must stay unlocked even when an inline input card locks the composer',
  );
});

test('Present Phase 2 Multimedia: Col 40×28 / Col 28×40 reference points, Slide Language annotations, file+URL videos, and clean R2 reconciliation', () => {
  // 1. Default Landscape (Col 40 × Row 28) vs Portrait (Col 28 × Row 40) grid math (GRID_PAD = 1%)
  const landDims = api.presentGridDimensions();
  assert.equal(landDims.layout, 'landscape');
  assert.equal(landDims.gridReference, 'Col 40 × Row 28');
  const landPts = api.buildPresentGridReferencePoints('landscape');
  assert.equal(landPts.length, 40 * 28);
  assert.equal(landPts[0].position, 'Col 1 × Row 1');
  assert.equal(landPts[0].xPercent, 1);
  assert.equal(landPts[0].yPercent, 1);
  assert.equal(landPts[landPts.length - 1].position, 'Col 40 × Row 28');
  assert.equal(landPts[landPts.length - 1].xPercent, 99);
  assert.equal(landPts[landPts.length - 1].yPercent, 99);

  const portDims = api.presentGridDimensions('portrait');
  assert.equal(portDims.layout, 'portrait');
  assert.equal(portDims.gridReference, 'Col 28 × Row 40');
  const portPts = api.buildPresentGridReferencePoints('portrait');
  assert.equal(portPts.length, 28 * 40);
  assert.equal(portPts[portPts.length - 1].position, 'Col 28 × Row 40');

  // 2. Phase 2 generation spec injects composite reference-point map instructions, Slide Language pin rule, and videos
  const uploadedImages = [
    {
      id: 'img-up-1',
      name: 'heart_anatomy.png',
      fileUrl: 'https://pub-aura.r2.dev/Coursework/Images/Presentation/heart_anatomy.png',
      gridLayout: 'landscape',
      gridReference: 'Col 40 × Row 28',
      compositeBase64: 'ZmFrZS1jb21wb3NpdGUtYmFzZTY0',
      compositeMimeType: 'image/jpeg',
    },
    {
      id: 'img-up-2',
      name: 'tall_valve_column.jpg',
      fileUrl: 'https://pub-aura.r2.dev/Coursework/Images/Presentation/tall_valve_column.jpg',
      gridLayout: 'portrait',
      gridReference: 'Col 28 × Row 40',
      compositeBase64: 'ZmFrZS1wb3J0cmFpdC1iYXNlNjQ=',
      compositeMimeType: 'image/jpeg',
    },
  ];
  const uploadedVideos = [
    {
      id: 'vid-up-1',
      name: 'cardiac_cycle.mp4',
      sourceKind: 'upload',
      fileUrl: 'https://pub-aura.r2.dev/Coursework/Videos/Presentation/cardiac_cycle.mp4',
      url: '',
      durationSeconds: 42,
    },
    {
      id: 'vid-url-2',
      name: 'YouTube Video (abc123def45)',
      sourceKind: 'url',
      fileUrl: '',
      url: 'https://www.youtube.com/watch?v=abc123def45',
    },
  ];

  const segReport = {
    id: SEG1_UUID,
    segmentOrder: 1,
    partTitle: 'Structure and Pumping Action of the Heart',
    chapterTitle: 'The Circulatory System',
    title: 'Cardiac Chambers and One-Way Valves',
    description: 'Four chambers and unidirectional valves.',
    summary: ['Four chambers and unidirectional valves.'],
    sections: [],
    slideBeats: [
      { slideNumber: 1, title: 'Chambers Overview', bulletSummary: ['Oreillettes et ventricules'] },
    ],
    mediaPlan: [],
    recommendedCheckpointCount: 2,
    sampleCheckpoints: ['Quel clapet sépare l’oreillette gauche du ventricule gauche ?'],
    contentLanguage: 'French',
    uploadedImages,
    uploadedVideos,
    warnings: [],
  };

  const spec = api.buildPresentPhase2GenerationSpec(segReport, {
    partId: PART_UUID,
    partTitle: 'Structure and Pumping Action of the Heart',
    segments: sampleSegments,
    hasExistingPresentation: false,
    contentLanguage: 'French',
    uploadedImages,
    uploadedVideos,
    hasPhase1Storyboards: true,
    phase1Completed: true,
  });

  assert.match(spec.refinedPrompt, /Composite Map #1 \(Col 40 × Row 28\) — heart_anatomy\.png/);
  assert.match(spec.refinedPrompt, /Composite Map #2 \(Col 28 × Row 40\) — tall_valve_column\.jpg/);
  // The AI writes each image title; uploaded file names are identifiers only.
  assert.match(spec.refinedPrompt, /IMAGE TITLE RULE: Write `after\.images\[i\]\.title` yourself[^\n]*Slide Language \(French\)[^\n]*NEVER use the file name/);
  assert.match(spec.refinedPrompt, /\[Uploaded Image 1 \(file name, identifier only\): "heart_anatomy\.png"/);
  const untitled = api.reconcilePresentPhase2MultimediaOutput({ images: [] }, uploadedImages.slice(0, 1), []);
  assert.equal(untitled.images[0].title, 'Slide Visual 1', 'a missing AI title never falls back to the file name');
  assert.doesNotMatch(JSON.stringify(untitled.images[0].title + untitled.images[0].reference), /heart_anatomy/);
  assert.match(spec.refinedPrompt, /segment-aligned `"title"` you write yourself \(the file name or link label below is only an identifier: NEVER use it/);
  assert.match(spec.refinedPrompt, /\[Segment Video 1 \(Uploaded File, file name identifier only\): "cardiac_cycle\.mp4"/);
  const untitledVideo = api.reconcilePresentPhase2MultimediaOutput({ videos: [] }, [], uploadedVideos.slice(0, 1));
  assert.equal(untitledVideo.videos[0].title, 'Segment Video 1', 'a missing AI video title never falls back to the file name');
  assert.doesNotMatch(untitledVideo.videos[0].title + untitledVideo.videos[0].reference, /cardiac_cycle/);
  assert.match(spec.refinedPrompt, /images\[\]\.annotations\[\]\.title` \+ `images\[\]\.annotations\[\]\.comment/);
  assert.match(spec.refinedPrompt, /strictly in \*\*French\*\*/);
  assert.match(spec.refinedPrompt, /cardiac_cycle\.mp4/);
  assert.match(spec.refinedPrompt, /https:\/\/www\.youtube\.com\/watch\?v=abc123def45/);

  // 3. Reconciling AI output locks clean R2 URLs, clamps Col × Row per orientation, and passes strict Present schema validation
  const reconciledAfter = api.reconcilePresentPhase2MultimediaOutput(
    {
      notes: [
        {
          id: 'pres_note_1',
          index_id: 1,
          title: 'Chambers Overview',
          points: ['Les oreillettes reçoivent le sang.', 'Les ventricules propulsent le sang.'],
        },
      ],
      images: [
        {
          id: 'pres_img_1',
          index_id: 1,
          title: 'Coupe anatomique du cœur',
          reference: 'Cross-section diagram highlighting chambers and valves.',
          fileUrl: 'https://wrong-or-placeholder.example/composite.jpg',
          url: '',
          gridLayout: 'landscape',
          annotations: [
            {
              id: 'ann_1',
              index_id: 1,
              title: 'Ventricule gauche',
              position: 'Col 27 x Row 19',
              comment: 'Paroi myocardique épaisse propulsant le sang oxygéné vers l’aorte.',
            },
            {
              id: 'ann_2',
              index_id: 2,
              title: 'Valve mitrale (bicuspide)',
              position: 'Col 24 × Row 13',
              comment: 'Empêche le reflux sanguin vers l’oreillette gauche.',
            },
          ],
        },
        {
          id: 'pres_img_2',
          index_id: 2,
          title: 'Axe vertical des valves',
          reference: 'Portrait valve column diagram.',
          fileUrl: '',
          url: '',
          gridLayout: 'landscape', // AI forgot portrait — reconciler enforces teacher's selected portrait (28×40)
          annotations: [
            {
              id: 'ann_p1',
              index_id: 1,
              title: 'Valve sigmoïde aortique',
              position: 'Col 35 × Row 36', // Col 35 clamped to Col 28 in portrait mode!
              comment: 'S’ouvre lors de la systole ventriculaire.',
            },
          ],
        },
      ],
      videos: [], // Even if AI omitted videos[], reconciler preserves both uploaded & URL videos!
      embeds: [],
      practiceQuestions: [
        {
          id: 'pres_q_1',
          index_id: 1,
          question: 'Quelle cavité possède la paroi musculaire la plus épaisse ?',
          options: ['Oreillette droite', 'Ventricule droit', 'Oreillette gauche', 'Ventricule gauche'],
          correctAnswer: 3,
          explanation: 'The left ventricle pumps oxygenated blood through the high-pressure systemic circuit.',
        },
      ],
    },
    uploadedImages,
    uploadedVideos,
  );

  assert.equal(
    reconciledAfter.images[0].fileUrl,
    'https://pub-aura.r2.dev/Coursework/Images/Presentation/heart_anatomy.png',
    'Clean original R2 image URL is strictly enforced on slide output',
  );
  assert.equal(reconciledAfter.images[0].gridLayout, 'landscape');
  assert.equal(reconciledAfter.images[0].gridReference, 'Col 40 × Row 28');
  assert.equal(reconciledAfter.images[0].annotations.length, 2);
  assert.equal(reconciledAfter.images[0].annotations[0].position, 'Col 27 × Row 19');
  assert.equal(reconciledAfter.images[1].gridLayout, 'portrait');
  assert.equal(reconciledAfter.images[1].gridReference, 'Col 28 × Row 40');
  assert.equal(reconciledAfter.images[1].annotations[0].position, 'Col 28 × Row 36');
  assert.equal(reconciledAfter.videos.length, 2);
  assert.equal(
    reconciledAfter.videos[0].fileUrl,
    'https://pub-aura.r2.dev/Coursework/Videos/Presentation/cardiac_cycle.mp4',
  );
  assert.equal(reconciledAfter.videos[0].url, '');
  assert.equal(reconciledAfter.videos[1].fileUrl, '');
  assert.equal(reconciledAfter.videos[1].url, 'https://www.youtube.com/watch?v=abc123def45');

  // Passes both 'ai' and 'stored' Engine Present Zod validators!
  assert.doesNotThrow(() => api.validateEngineJson('Present', reconciledAfter, 'ai'));
  assert.doesNotThrow(() => api.validateEngineJson('Present', reconciledAfter, 'stored'));

  // 4. DB serialization strips transient compositeBase64 / posterFrameBase64 from Aura_EngineMessages JSONB
  const storedMsgs = api.toStoredMessages(
    [
      {
        id: 'a-p2',
        role: 'assistant',
        stage: 'Present',
        text: 'Configure Phase 2',
        inlineInputPrompt: {
          kind: 'present_segment_count',
          segmentId: SEG1_UUID,
          segmentTitle: segReport.title,
          suggestedCount: 2,
          contentLanguage: 'French',
          uploadedImages,
          uploadedVideos: [
            {
              ...uploadedVideos[0],
              posterFrameBase64: 'ZmFrZS1wb3N0ZXItYmFzZTY0',
              posterMimeType: 'image/jpeg',
            },
          ],
          segmentReport: segReport,
          allSegments: [segReport],
          status: 'submitted',
          submittedSummary: 'Generating slides (2 checkpoints · 2 images + 1 video)',
        },
      },
    ],
    'Present',
  );
  assert.equal(storedMsgs[0].inline_input_prompt.uploadedImages[0].compositeBase64, undefined);
  assert.equal(
    storedMsgs[0].inline_input_prompt.uploadedImages[0].fileUrl,
    'https://pub-aura.r2.dev/Coursework/Images/Presentation/heart_anatomy.png',
  );
  assert.equal(storedMsgs[0].inline_input_prompt.uploadedVideos[0].posterFrameBase64, undefined);
});

test('Message-bubble and card overhaul invariants: transparent pills, title/subtitle split, zero em-dashes, and zero single-value sub-bullets', async () => {
  // 1. Present Phase 2 setup message splits "Phase 2: Checkpoint Count" above "People, Plants, Animals, and Places"
  const p2SetupView = api.buildUniversalStructuredMessageView(
    {
      text: '### Phase 2: Checkpoint Count\n#### People, Plants, Animals, and Places\nConfirm the checkpoint count, presentation language, and optional segment media below to generate the slide deck.',
      stage: 'Present',
    },
    { currentStage: 'Present', subjectLabel: 'Environmental Studies' },
  );
  assert.equal(p2SetupView.heading, 'Phase 2: Checkpoint Count');
  assert.equal(p2SetupView.subtitle, 'People, Plants, Animals, and Places');
  const p2SetupHtml = api.renderToStaticMarkup(
    api.createElement(api.AssessmentPhaseMessageBubble, {
      view: {
        ...p2SetupView,
        summary: 'Prepares segment-scoped slides, visual pins, and micro-check questions.',
        sectionLabel: 'Segment Scope',
        sectionCountLabel: '3 Slides, 4 Checkpoints',
        items: [{ label: 'Segment 1: Living Things', detail: 'Covers plants and animals.' }],
        nextActionPrompt: 'Confirm your setup below to generate Phase 2.',
      },
    }),
  );
  assert.match(p2SetupHtml, /data-engine-bubble-title[^>]*>Phase 2: Checkpoint Count</);
  assert.match(p2SetupHtml, /data-engine-bubble-subtitle[^>]*>People, Plants, Animals, and Places</);
  assert.doesNotMatch(
    p2SetupHtml,
    /data-engine-card-summary="true"/,
    'Single-sentence summary is suppressed so Summary strictly renders 2+ short bullets',
  );

  const p2WithMultiBulletSummaryHtml = api.renderToStaticMarkup(
    api.createElement(api.AssessmentPhaseMessageBubble, {
      view: {
        ...p2SetupView,
        summary: [
          'Sequences teaching slides across the segment storyboard.',
          'Keeps all checkpoint explanations strictly in English.',
        ],
        sectionLabel: 'Segment Scope',
        sectionCountLabel: '3 Slides, 4 Checkpoints',
        items: [{ label: 'Segment 1: Living Things', detail: 'Covers plants and animals.' }],
        nextActionPrompt: 'Confirm your setup below to generate Phase 2.',
      },
    }),
  );
  assert.match(p2WithMultiBulletSummaryHtml, /data-engine-card-summary="true"/);
  assert.match(p2WithMultiBulletSummaryHtml, /data-engine-card-summary-bullets="true"/);
  // Ensure Introduction NEVER contains any <ul> bullet list
  const introSlice = p2WithMultiBulletSummaryHtml.slice(
    p2WithMultiBulletSummaryHtml.indexOf('data-engine-card-introduction'),
    p2WithMultiBulletSummaryHtml.indexOf('data-engine-card-summary'),
  );
  assert.doesNotMatch(introSlice, /<ul\b|<li\b/, 'Introduction must strictly have zero bullets');
  assert.match(p2SetupHtml, /data-engine-card-stats="true"/);
  assert.match(p2SetupHtml, />Slides<\/p><p[^>]*>3<\/p>/);
  assert.match(p2SetupHtml, />Checkpoints<\/p><p[^>]*>4<\/p>/);
  assert.match(p2SetupHtml, /data-engine-card-breakdown="true"/);
  assert.match(p2SetupHtml, /data-engine-card-footer-instruction="true"/);
  assert.doesNotMatch(p2SetupHtml, /data-engine-card-action-taken/);
  // Verify strict top-to-bottom slot ordering: Pill -> Title -> Subtitle -> Introduction -> Summary -> Stats -> Breakdown -> Footer Instruction
  const slotIndices = [
    p2WithMultiBulletSummaryHtml.indexOf('data-engine-card-pill'),
    p2WithMultiBulletSummaryHtml.indexOf('data-engine-bubble-title'),
    p2WithMultiBulletSummaryHtml.indexOf('data-engine-bubble-subtitle'),
    p2WithMultiBulletSummaryHtml.indexOf('data-engine-card-introduction'),
    p2WithMultiBulletSummaryHtml.indexOf('data-engine-card-summary'),
    p2WithMultiBulletSummaryHtml.indexOf('data-engine-card-stats'),
    p2WithMultiBulletSummaryHtml.indexOf('data-engine-card-breakdown'),
    p2WithMultiBulletSummaryHtml.indexOf('data-engine-card-footer-instruction'),
  ];
  for (let s = 0; s < slotIndices.length - 1; s++) {
    assert.ok(slotIndices[s] >= 0 && slotIndices[s] < slotIndices[s + 1], `Slot ${s} precedes Slot ${s + 1}`);
  }
  assert.match(p2SetupHtml, /border bg-transparent[^"]*border-cyan-400\/35/);
  assert.doesNotMatch(p2SetupHtml, /bg-cyan-500\/12|bg-amber-500\/15|bg-red-500\/15|ring-inset|justify-between|—|<ul\b/);

  // 1b. Once actionTaken is set (e.g. Outline, Practice, Quiz, Present, or Source), it strictly REPLACES footerInstruction
  for (const stage of ['Outline', 'Practice', 'Quiz', 'Present', 'Source']) {
    const actedView = api.buildUniversalStructuredMessageView(
      {
        text: `### Phase 1: ${stage} Blueprint\n#### Living Things\nPrepared ${stage} artifacts.\n\nClick below to approve.`,
        stage,
        actionTaken: {
          status: 'approved',
          label: `${stage} Approved`,
          nextStep: `Phase 2 · ${stage} Generation`,
        },
      },
      { currentStage: stage },
    );
    const actedHtml = api.renderToStaticMarkup(
      api.createElement(api.AssessmentPhaseMessageBubble, { view: actedView }),
    );
    assert.match(actedHtml, /data-engine-card-action-taken="approved"/);
    assert.match(actedHtml, new RegExp(`${stage} Approved`));
    assert.doesNotMatch(actedHtml, /data-engine-card-footer-instruction/, `${stage}: actionTaken replaces footerInstruction`);
  }

  // 2. Inline input card for present_segment_count renders transparent pill, split title/subtitle, and zero em-dashes
  const inlineSegCountHtml = api.renderToStaticMarkup(
    api.createElement(api.EngineInlineInputBubble, {
      stage: 'Present',
      prompt: {
        kind: 'present_segment_count',
        segmentId: SEG1_UUID,
        segmentTitle: 'People, Plants, Animals, and Places',
        suggestedCount: 4,
        contentLanguage: 'English',
        status: 'pending',
      },
      onSubmitPresentSegmentCount: () => {},
    }),
  );
  assert.match(inlineSegCountHtml, /data-engine-inline-input-title[^>]*>Phase 2: Checkpoint Count</);
  assert.match(inlineSegCountHtml, /data-engine-inline-input-subtitle[^>]*>People, Plants, Animals, and Places</);
  assert.match(inlineSegCountHtml, /border-violet-400\/40 bg-transparent/);
  assert.doesNotMatch(inlineSegCountHtml, /bg-cyan-500\/12|ring-inset|—/);

  // 3. Present Phase 2 submission with nested media parentheses unpacks cleanly into separate rows without 1-item <ul>
  const presSubmission = api.parseOutlinePhaseApprovalMessage(
    'Generate Present slides with 4 checkpoint questions for Segment "People, Plants, Animals, and Places" (Language: French · Media: 1 Landscape (40×28) image (People.png); 1 URL video)',
  );
  assert.ok(presSubmission);
  assert.equal(presSubmission.heading, 'Phase 2: Present Slides');
  assert.equal(presSubmission.subtitle, 'People, Plants, Animals, and Places');
  const presSubHtml = api.renderToStaticMarkup(
    api.createElement(api.OutlinePhaseApprovalBubble, { approval: presSubmission }),
  );
  assert.match(presSubHtml, /data-engine-phase-approval-title[^>]*>Phase 2: Present Slides</);
  assert.match(presSubHtml, /data-engine-phase-approval-subtitle[^>]*>People, Plants, Animals, and Places</);
  assert.match(presSubHtml, />Checkpoints<\/p><p[^>]*>4<\/p>/);
  assert.match(presSubHtml, />Language<\/p><p[^>]*>French<\/p>/);
  assert.match(presSubHtml, /data-engine-card-action-taken="approved"/);
  assert.doesNotMatch(presSubHtml, /data-engine-card-footer-instruction/);
  assert.doesNotMatch(presSubHtml, /justify-between/);
  assert.match(presSubHtml, /Uploaded Media: 1 Landscape \(40×28\) image \(People\.png\)/);
  assert.match(presSubHtml, /Uploaded Media: 1 URL video/);
  assert.match(presSubHtml, /bg-transparent/);
  assert.doesNotMatch(presSubHtml, /bg-cyan-500\/12|ring-inset|—|<ul\b/);

  // 4. EnginePage source has zero filled badge pills on message/card components
  const enginePageSrc = await readFile(new URL('../src/app/components/EnginePage.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(
    enginePageSrc,
    /rounded-\[5px\][^"'\n]*(?:bg-cyan-500\/12|bg-amber-500\/15|bg-red-500\/15|bg-white\/\[0\.08\]|ring-inset)/,
  );
  const inlineBubbleSrc = await readFile(
    new URL('../src/app/components/engine/EngineInlineInputBubble.tsx', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(inlineBubbleSrc, /rounded bg-cyan-500\/15/);

  // 5. Present · Proposal regression: zero counts in titles, strict single leaf subtitle (never breadcrumbs), and bulleted introduction points
  const legacyPresentProposalHdr = api.splitScopeHeader(
    'Phase 2: (3 Slides · 5 Checkpoints)',
    'Present · God as Creator · God and the Things He Created · God as the Source of Natural Things',
    'Present',
  );
  assert.equal(legacyPresentProposalHdr.title, 'Phase 2: Present Generation');
  assert.equal(legacyPresentProposalHdr.subtitle, 'God as the Source of Natural Things');

  const dottedCountTitleHdr = api.splitScopeHeader(
    'Phase 2: 3 Slides. 5 Checkpoints',
    'Present · God as Creator · God and the Things He Created · God as the Source of Natural Things',
    'Present',
  );
  assert.equal(dottedCountTitleHdr.title, 'Phase 2: Present Generation');
  assert.equal(dottedCountTitleHdr.subtitle, 'God as the Source of Natural Things');

  const unpackedLegacyIntro = api.parseProposalIntroduction(
    'This proposal will generate the classroom presentation for Segment "God as the Source of Natural Things" (3 teaching note slides, 1 visual/media item(s), and 5 checkpoint questions) in "God and the Things He Created".',
  );
  assert.equal(
    unpackedLegacyIntro.lead,
    'This proposal will generate the classroom presentation for Segment "God as the Source of Natural Things" in "God and the Things He Created".',
  );
  assert.deepEqual(unpackedLegacyIntro.points, [
    '3 teaching note slides',
    '1 visual/media item',
    '5 checkpoint questions',
  ]);

  const freshSpec = api.buildPresentPhase2GenerationSpec({
    id: SEG1_UUID,
    segmentOrder: 1,
    partTitle: 'God and the Things He Created',
    chapterTitle: 'God as Creator',
    title: 'God as the Source of Natural Things',
    description: 'Introduces natural creation.',
    summary: ['Introduces natural creation.'],
    sections: [{ title: 'Slide 1: Natural Creation', items: ['Sun, rain, plants, and animals'] }],
    slideBeats: [
      { slideNumber: 1, title: 'Natural Creation', bulletSummary: ['Sun and rain'] },
      { slideNumber: 2, title: 'Plants and Animals', bulletSummary: ['Living things'] },
      { slideNumber: 3, title: 'Stewardship', bulletSummary: ['Caring for nature'] },
    ],
    mediaPlan: [{ kind: 'image', title: 'Natural Things Diagram', referenceSpec: 'Show sun, plants, animals' }],
    recommendedCheckpointCount: 5,
    sampleCheckpoints: ['Which of these is a natural thing?'],
    contentLanguage: 'Same as Content',
    warnings: [],
  });
  assert.equal(freshSpec.title, 'Phase 2: Present Generation');
  assert.doesNotMatch(freshSpec.title, /\d+\s*(?:Slides?|Checkpoints?|Media)/i);
  assert.equal(freshSpec.subtitle, 'God as the Source of Natural Things');
  const freshIntro = api.parseProposalIntroduction(freshSpec.summary);
  assert.match(freshIntro.lead, /^This proposal will generate the classroom presentation/);
  assert.equal(freshIntro.points.length, 0, 'Proposal introduction is strictly 1 clean paragraph with zero bullets');
  assert.ok(Array.isArray(freshSpec.summaryBullets) && freshSpec.summaryBullets.length >= 3);
  assert.deepEqual(freshSpec.stats, [
    { label: 'Slides', value: '3' },
    { label: 'Media', value: '1' },
    { label: 'Checkpoints', value: '5' },
    { label: 'Language', value: 'Same as Content' },
  ]);
});

test('Present Phase 2 media rides on the generation action so retries and reloads still send and reconcile the images', async () => {
  const image = {
    id: 'img-1',
    name: 'heart.png',
    fileUrl: 'https://pub-aura.r2.dev/Coursework/Images/Presentation/heart.png',
    gridLayout: 'landscape',
    gridReference: 'Col 40 × Row 28',
    compositeBase64: 'BIG-MAP-BASE64',
    compositeMimeType: 'image/jpeg',
    previewUrl: 'blob:http://localhost/preview',
    compositePreviewUrl: 'data:image/jpeg;base64,BIG-MAP-BASE64',
  };
  const video = {
    id: 'vid-1', name: 'YouTube Video (abc123def45)', sourceKind: 'url', fileUrl: '',
    url: 'https://www.youtube.com/watch?v=abc123def45', posterFrameBase64: 'POSTER',
  };
  const segment = { id: '11111111-1111-4111-8111-111111111111', title: 'Cardiac Valves', uploadedImages: [image], uploadedVideos: [video] };
  const action = {
    id: 'confirm-1', stage: 'Present', targetId: segment.id, targetLabel: 'Present', chapterTitle: 'Heart',
    summary: 's', refinedPrompt: 'p', model: 'm', parts: [], segments: [segment.title], proposal: { title: 't' },
    status: 'pending',
    presentSegmentMeta: { segment, allSegments: [segment], partId: 'part-1', uploadedImages: [image], uploadedVideos: [video] },
  };

  const stored = api.toStoredMessages([{ id: 'a-1', role: 'assistant', text: 'Generating…', confirmAction: action }], 'Present');
  const storedJson = JSON.stringify(stored);
  assert.doesNotMatch(storedJson, /BIG-MAP-BASE64|POSTER|blob:/, 'maps, poster frames, and blob previews are never written to chat storage');
  const restored = api.fromStoredMessages(stored)[0].confirmAction;
  assert.equal(restored.presentSegmentMeta.uploadedImages[0].fileUrl, image.fileUrl, 'the clean image URL survives a reload');
  assert.equal(restored.presentSegmentMeta.segment.uploadedImages[0].fileUrl, image.fileUrl);
  assert.equal(restored.presentSegmentMeta.uploadedVideos[0].url, video.url);
  assert.equal(restored.presentSegmentMeta.partId, 'part-1');

  // A re-run with only the restored action still puts the uploaded image into the output.
  const reconciled = api.reconcilePresentPhase2MultimediaOutput(
    { videos: [{ id: 'v', title: 'Valves', url: video.url, fileUrl: '' }] },
    restored.presentSegmentMeta.uploadedImages,
    restored.presentSegmentMeta.uploadedVideos,
  );
  assert.equal(reconciled.images.length, 1);
  assert.equal(reconciled.images[0].fileUrl, image.fileUrl, 'the output carries the original, unmapped image URL');

  const source = await readFile(new URL('../src/app/components/EnginePage.tsx', import.meta.url), 'utf8');
  assert.match(source, /presentSegmentMetaArg \?\? \(stage === 'Present' \? action\.presentSegmentMeta : undefined\)/, 'every run falls back to the media on the action');
  assert.match(source, /status: 'confirmed',\s*presentSegmentMeta,\s*\};/, 'Phase 2 actions carry their media');
  assert.match(source, /void confirmAndGenerate\(actionMsgId, phase2Action, undefined, presentSegmentMeta\);/);
  assert.match(source, /void confirmAndGenerate\(failedPresentRun\.id, failedPresentRun\.confirmAction\);/, 'Retry re-runs the Present generation with its media');
});

test('Present Interactive .html Simulator Embeds: Phase 1 multi-embed prompting & report, Phase 2 excerpt/reconciliation, and storage round-trip', () => {
  const p1Prompt = api.buildPresentPhase1EmptyPrompt({
    checkpointQuestionCount: 2,
    contentLanguage: 'French',
    targetSnapshot: {
      chapterTitle: 'The Respiratory System',
      presentSourceStatus: {
        partId: PART_UUID,
        partTitle: 'Breathing and Gas Exchange',
        segments: sampleSegments,
        hasExistingPresentation: false,
        hasPhase1Storyboards: false,
        phase1Completed: false,
      },
    },
  });
  assert.match(p1Prompt, /RECOMMEND \*\*1 to 3 unique interactive `\.html` simulator embeds\*\*/);
  assert.match(p1Prompt, /NEVER repeat a simulator across segments and NEVER leak content from sibling segments/);
  assert.match(p1Prompt, /100vw × 100vh[\s\S]*?collapsible right-hand presentation drawer/);
  assert.match(p1Prompt, /NO multi-segment navigation tabs, NO curriculum bullet-note sidebars or text walls, and NO embedded multiple-choice\/practice quizzes/);
  assert.match(p1Prompt, /"kind": "embed", "title": "<Suggested Interactive Simulator Title>", "embedPrompt":/);

  const p1EditPrompt = api.buildPresentPhase1EditPrompt({
    targetSnapshot: {
      chapterTitle: 'The Respiratory System',
      presentSourceStatus: {
        partId: PART_UUID,
        partTitle: 'Breathing and Gas Exchange',
        segments: sampleSegments,
        hasExistingPresentation: false,
        hasPhase1Storyboards: true,
        phase1Completed: false,
      },
    },
    userPrompt: 'Add a second interactive simulator for valve pressure differences.',
  });
  assert.match(p1EditPrompt, /`embedPrompt` specs on `"kind": "embed"` items/);

  // Parse Phase 1 storyboard with unique per-segment embeds (2 embeds on Segment 1, 1 unique embed on Segment 2)
  const parsedSegments = api.parsePresentPhase1Segments(
    `<aura_present_phase1_segments>${JSON.stringify({
      partTitle: 'Structure and Pumping Action of the Heart',
      chapterTitle: 'The Circulatory System',
      segments: [
        {
          id: SEG1_UUID,
          segmentOrder: 1,
          title: 'Cardiac Chambers and One-Way Valves',
          recommendedCheckpointCount: 2,
          slideBeats: [
            { slideNumber: 1, title: 'Four Chambers', bulletSummary: ['Atria and ventricles'] },
            { slideNumber: 2, title: 'One-Way Valves', bulletSummary: ['Preventing backflow'] },
          ],
          mediaPlan: [
            {
              kind: 'image',
              title: 'Heart Cutaway',
              gridLayout: 'landscape',
              imagePrompt: 'Clean cutaway diagram of the four heart chambers, no text, 10:7 landscape.',
              referenceSpec: 'Shows chamber layout.',
            },
            {
              kind: 'embed',
              title: 'One-Way Valve Leaflet Simulator',
              embedPrompt:
                'Create a single-file .html interactive simulator in a non-scrolling 100vw x 100vh viewport modeling one atrioventricular valve and one semilunar valve, with a left-side chamber squeeze slider that opens and snaps shut valve leaflets to block reverse blood particles, reset button, right-edge clearance, and no tabs, notes, or quizzes.',
              referenceSpec: 'Learners test how pressure direction opens and closes cardiac valves.',
            },
            {
              kind: 'embed',
              title: 'Four-Chamber Pathway Sandbox',
              embedPrompt:
                'Create a single-file .html interactive simulator with bottom step buttons tracing deoxygenated and oxygenated blood packets through right atrium, right ventricle, left atrium, and left ventricle with right-edge clearance and no tabs, notes, or quizzes.',
              referenceSpec: 'Reinforces chamber-to-chamber sequence within the heart.',
            },
          ],
          sampleCheckpoints: ['Quel clapet bloque le reflux ?'],
        },
        {
          id: SEG2_UUID,
          segmentOrder: 2,
          title: 'Double Circulation and Ventricular Pressure',
          recommendedCheckpointCount: 2,
          slideBeats: [
            { slideNumber: 1, title: 'Pulmonary vs Systemic', bulletSummary: ['Two loops'] },
            { slideNumber: 2, title: 'Wall Thickness', bulletSummary: ['Left vs right pressure'] },
          ],
          mediaPlan: [
            {
              kind: 'embed',
              title: 'Pulmonary vs Systemic Pressure Gauge Simulator',
              embedPrompt:
                'Create a single-file .html interactive simulator comparing right vs left ventricular wall thickness and pumping distance with left-side vascular resistance controls, live pressure gauges, reset button, right-edge clearance, and no tabs, notes, or quizzes.',
              referenceSpec: 'Links left ventricular wall thickness directly to systemic pressure demand.',
            },
          ],
          sampleCheckpoints: ['Pourquoi le ventricule gauche est-il plus épais ?'],
        },
      ],
    })}</aura_present_phase1_segments>`,
    {
      partId: PART_UUID,
      partTitle: 'Structure and Pumping Action of the Heart',
      chapterId: CHAPTER_UUID,
      chapterTitle: 'The Circulatory System',
      knownSegments: sampleSegments,
      checkpointQuestionCount: 2,
      contentLanguage: 'French',
    },
  );

  assert.equal(api.presentEmbedSuggestions(parsedSegments[0]).length, 2);
  assert.equal(api.presentEmbedSuggestions(parsedSegments[1]).length, 1);
  assert.equal(api.presentImageSuggestions(parsedSegments[0]).length, 1);
  const copiedEmbeds = api.formatPresentEmbedSuggestionsForCopy(parsedSegments[0]);
  assert.match(copiedEmbeds, /Embed simulator suggestions for "Cardiac Chambers and One-Way Valves"/);
  assert.match(copiedEmbeds, /1\. One-Way Valve Leaflet Simulator \(Self-contained \.html interactive simulator\)/);
  assert.match(copiedEmbeds, /2\. Four-Chamber Pathway Sandbox \(Self-contained \.html interactive simulator\)/);
  assert.doesNotMatch(copiedEmbeds, /Heart Cutaway/, 'image suggestions never mix into embed copy output');

  const seg1Rev = api.presentPhase1SegmentReview(parsedSegments[0], {
    className: 'Grade 8',
    subjectName: 'Biology',
  });
  const seg1RevHtml = api.renderToStaticMarkup(
    api.createElement(api.EngineReviewView, {
      review: seg1Rev.review,
      analysis: seg1Rev.analysis,
      view: 'report',
    }),
  );
  assert.match(seg1RevHtml, /Suggested Embed: One-Way Valve Leaflet Simulator/);
  assert.match(seg1RevHtml, /Suggested Embed: Four-Chamber Pathway Sandbox/);
  assert.match(seg1RevHtml, /Interactive \.html simulator/);
  assert.match(seg1RevHtml, />Simulator prompt<\/h4>[\s\S]*?chamber squeeze slider/);
  assert.match(seg1RevHtml, />Teaching purpose<\/h4>[\s\S]*?pressure direction opens and closes cardiac valves/);

  // Phase 2: extractHtmlEmbedSummary, prompt spec, reconciliation of multiple embeds, and DB storage sanitization
  const sampleHtml1 =
    '<!doctype html><html><head><title>Valve Pressure Simulator</title><style>body{margin:0}</style></head><body><h1>Squeeze Ventricle</h1><button>Reset Flow</button><script>const secret = 42;</script></body></html>';
  const excerpt1 = api.extractHtmlEmbedSummary(sampleHtml1);
  assert.match(excerpt1, /HTML Title: Valve Pressure Simulator/);
  assert.match(excerpt1, /Squeeze Ventricle/);
  assert.doesNotMatch(excerpt1, /secret = 42/);

  const uploadedEmbeds = [
    {
      id: 'emb-up-1',
      name: 'raw_file_1.html',
      fileUrl: 'https://pub-aura.r2.dev/Coursework/Embed/Presentation/raw_file_1.html',
      htmlExcerpt: excerpt1,
      previewHtml: sampleHtml1,
    },
    {
      id: 'emb-up-2',
      name: 'raw_file_2.html',
      fileUrl: 'https://pub-aura.r2.dev/Coursework/Embed/Presentation/raw_file_2.html',
      htmlExcerpt: 'HTML Title: Chamber Pathway — Visible UI: Step Blood Forward | Reset',
      previewHtml: '<!doctype html><html><title>Chamber Pathway</title></html>',
    },
  ];

  const segWithEmbeds = { ...parsedSegments[0], uploadedEmbeds };
  const p2Spec = api.buildPresentPhase2GenerationSpec(segWithEmbeds, {
    partId: PART_UUID,
    partTitle: 'Structure and Pumping Action of the Heart',
    segments: sampleSegments,
    hasExistingPresentation: false,
    contentLanguage: 'French',
    uploadedEmbeds,
    hasPhase1Storyboards: true,
    phase1Completed: true,
  });
  assert.match(p2Spec.refinedPrompt, /UPLOADED SEGMENT INTERACTIVE `\.html` SIMULATOR EMBED\(S\) \(2 embed\(s\)/);
  assert.match(p2Spec.refinedPrompt, /EMBED TITLE RULE: the `\.html` file name below is only an identifier/);
  assert.match(p2Spec.refinedPrompt, /Simulator Content Excerpt: "HTML Title: Valve Pressure Simulator/);
  assert.ok(p2Spec.breakdown.some(b => b.label === 'Interactive Segment Embed(s)' && b.count === '2 Embeds'));

  // Untitled fallback never leaks the raw .html file name
  const untitledEmbeds = api.reconcilePresentPhase2MultimediaOutput(
    { embeds: [{ id: 'ghost', title: 'Unuploaded Placeholder', reference: 'x', fileUrl: '', url: '' }] },
    [],
    [],
    uploadedEmbeds.slice(0, 1),
  );
  assert.equal(untitledEmbeds.embeds.length, 1);
  assert.equal(untitledEmbeds.embeds[0].title, 'Unuploaded Placeholder');
  const missingAiEmbeds = api.reconcilePresentPhase2MultimediaOutput({ embeds: [] }, [], [], uploadedEmbeds);
  assert.equal(missingAiEmbeds.embeds.length, 2);
  assert.equal(missingAiEmbeds.embeds[0].title, 'Interactive Simulator 1');
  assert.equal(missingAiEmbeds.embeds[1].title, 'Interactive Simulator 2');
  assert.doesNotMatch(
    JSON.stringify(missingAiEmbeds.embeds),
    /raw_file_1(?![.a-z])|"title":"raw_file/i,
    'raw .html file names never leak into fallback embed titles',
  );

  // Full Present output with multiple embeds + blank ghost embed drops the ghost and passes strict Zod validation
  const reconciledFull = api.reconcilePresentPhase2MultimediaOutput(
    {
      notes: [{ id: 'n1', index_id: 1, title: 'Valves', points: ['Les valves imposent un sens unique.'] }],
      images: [],
      videos: [],
      embeds: [
        {
          id: 'pres_emb_1',
          index_id: 1,
          title: 'Simulateur des valves cardiaques',
          reference: 'Interactive simulator demonstrating how ventricular pressure opens and closes leaflets.',
          fileUrl: 'https://wrong.example/placeholder.html',
          url: 'https://wrong.example/placeholder.html',
        },
        {
          id: 'pres_emb_2',
          index_id: 2,
          title: 'Parcours des quatre cavités',
          reference: 'Step-by-step blood flow simulator across the four cardiac chambers.',
          fileUrl: '',
          url: '',
        },
        {
          id: 'pres_emb_ghost',
          index_id: 3,
          title: 'Extra Unuploaded Suggestion',
          reference: 'Should be dropped because fileUrl and url are both empty.',
          fileUrl: '',
          url: '',
        },
      ],
      practiceQuestions: [
        {
          id: 'q1',
          index_id: 1,
          question: 'Quel rôle jouent les valves ?',
          options: ['Empêcher le reflux', 'Pomper le sang'],
          correctAnswer: 0,
          explanation: 'Cardiac valves prevent backward blood flow between chambers.',
        },
      ],
    },
    [],
    [],
    uploadedEmbeds,
  );
  assert.equal(reconciledFull.embeds.length, 2, 'only real uploaded embeds remain; blank-URL ghost embed is dropped');
  assert.equal(reconciledFull.embeds[0].fileUrl, uploadedEmbeds[0].fileUrl);
  assert.equal(reconciledFull.embeds[0].url, '');
  assert.equal(reconciledFull.embeds[0].title, 'Simulateur des valves cardiaques');
  assert.equal(reconciledFull.embeds[1].fileUrl, uploadedEmbeds[1].fileUrl);
  assert.equal(reconciledFull.embeds[1].url, '');
  assert.equal(reconciledFull.embeds[1].title, 'Parcours des quatre cavités');
  assert.doesNotThrow(() => api.validateEngineJson('Present', reconciledFull, 'ai'));
  assert.doesNotThrow(() => api.validateEngineJson('Present', reconciledFull, 'stored'));

  // Storage round-trip strips previewHtml and htmlExcerpt from both inline_input_prompt and presentSegmentMeta
  const stored = api.toStoredMessages(
    [
      {
        id: 'm-in',
        role: 'assistant',
        stage: 'Present',
        text: '',
        inlineInputPrompt: {
          kind: 'present_segment_count',
          segmentId: SEG1_UUID,
          segmentTitle: segWithEmbeds.title,
          suggestedCount: 2,
          uploadedEmbeds,
          segmentReport: segWithEmbeds,
          allSegments: [segWithEmbeds],
          status: 'submitted',
          submittedSummary: 'Generating slides (2 checkpoints, 2 embeds)',
        },
      },
      {
        id: 'm-act',
        role: 'assistant',
        stage: 'Present',
        text: 'Generating…',
        confirmAction: {
          id: 'confirm-emb',
          stage: 'Present',
          targetId: SEG1_UUID,
          targetLabel: 'Present',
          chapterTitle: 'The Circulatory System',
          summary: 's',
          refinedPrompt: 'p',
          model: 'm',
          parts: [],
          segments: [segWithEmbeds.title],
          proposal: { title: 'Phase 2: Present Generation' },
          status: 'confirmed',
          presentSegmentMeta: {
            segment: segWithEmbeds,
            allSegments: [segWithEmbeds],
            partId: PART_UUID,
            uploadedEmbeds,
          },
        },
      },
    ],
    'Present',
  );
  const serialized = JSON.stringify(stored);
  assert.doesNotMatch(
    serialized,
    /<!doctype html>|HTML Title: Valve Pressure Simulator/,
    'transient previewHtml and htmlExcerpt never bloat Aura_EngineMessages JSONB',
  );
  const restored = api.fromStoredMessages(stored);
  assert.equal(restored[0].inlineInputPrompt.uploadedEmbeds.length, 2);
  assert.equal(restored[0].inlineInputPrompt.uploadedEmbeds[0].fileUrl, uploadedEmbeds[0].fileUrl);
  assert.equal(restored[1].confirmAction.presentSegmentMeta.uploadedEmbeds.length, 2);
  assert.equal(
    restored[1].confirmAction.presentSegmentMeta.uploadedEmbeds[1].fileUrl,
    uploadedEmbeds[1].fileUrl,
  );

  // Auto-scaling embed viewport math: preview panes get a >= 1440 × 900 virtual desktop viewport
  // with exact container aspect ratio (zero letterbox bars) while full projectors stay 1:1.
  const preview768x480 = api.computeScaledEmbedViewport(768, 480);
  assert.equal(preview768x480.scaled, true);
  assert.equal(preview768x480.virtualWidth, 1440);
  assert.equal(preview768x480.virtualHeight, 900);
  assert.ok(Math.abs(preview768x480.virtualWidth * preview768x480.scale - 768) < 0.05);
  assert.ok(Math.abs(preview768x480.virtualHeight * preview768x480.scale - 480) < 0.05);

  const chatBubble340x191 = api.computeScaledEmbedViewport(340, 191);
  assert.equal(chatBubble340x191.scaled, true);
  assert.ok(chatBubble340x191.virtualWidth >= 1440);
  assert.equal(chatBubble340x191.virtualHeight, 900);
  assert.ok(Math.abs(chatBubble340x191.virtualWidth * chatBubble340x191.scale - 340) < 0.05);

  const tallContentFit = api.computeScaledEmbedViewport(768, 480, {
    contentScrollWidth: 1200,
    contentScrollHeight: 1080,
  });
  assert.equal(tallContentFit.scaled, true);
  assert.equal(tallContentFit.virtualHeight, 1080);
  assert.ok(Math.abs(tallContentFit.virtualWidth * tallContentFit.scale - 768) < 0.05);

  const fullHdProjector = api.computeScaledEmbedViewport(1920, 1020);
  assert.equal(fullHdProjector.scaled, false);
  assert.equal(fullHdProjector.scale, 1);
  assert.deepEqual(fullHdProjector.iframeStyle, {
    position: 'absolute',
    top: 0,
    left: 0,
    border: 0,
    width: '100%',
    height: '100%',
  });

  // Present missingTargetHint asks strictly for Chapter and Topic (Part) — never a Segment in the workspace pane
  const noTopicPresentSnap = api.buildRequestTargetSnapshot({
    stage: 'Present',
    className: 'Grade 8',
    subjectName: 'Biology',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'The Circulatory System',
    partTitle: null,
    targetId: null,
  });
  assert.equal(noTopicPresentSnap.targetReady, false);
  assert.equal(
    noTopicPresentSnap.missingTargetHint,
    'Select a Topic (Part) in the workspace pane first.',
  );
  assert.doesNotMatch(noTopicPresentSnap.missingTargetHint, /Segment/);

  // Present Outline navigation pane renders icon-only Clear buttons on BOTH the Part card
  // and each individual Segment row (enabled when populated, disabled when empty).
  assert.equal(
    api.hasPresentSegmentData({
      notes: [{ id: 'n1', index_id: 1, title: 'Slide 1', points: ['A'] }],
      images: [],
      videos: [],
      embeds: [],
      practiceQuestions: [],
    }),
    true,
  );
  assert.equal(
    api.hasPresentSegmentData({
      notes: [],
      images: [],
      videos: [],
      embeds: [],
      practiceQuestions: [],
    }),
    false,
  );
  assert.equal(
    api.hasPresentPartData([
      { contents: { notes: [{ id: 'n1', index_id: 1, title: 'Slide 1', points: ['A'] }] } },
      { contents: { notes: [], images: [], videos: [], embeds: [], practiceQuestions: [] } },
    ]),
    true,
  );
  const presentNavHtml = api.renderToStaticMarkup(
    api.createElement(api.CollectionPanel, {
      data: {
        mode: 'Present',
        units: [
          {
            id: 'u-1',
            title: 'Unit 1',
            chapters: [
              {
                id: CHAPTER_UUID,
                title: 'God as Creator',
                rowId: null,
                timelimit: null,
                resources: [],
                questions: [],
                lessons: [
                  {
                    id: PART_UUID,
                    title: 'God and the Things He Created',
                    description: '',
                    minutes: null,
                    contents: null,
                    segmentIds: [SEG1_UUID, SEG2_UUID],
                    objectives: [
                      {
                        id: SEG1_UUID,
                        index: 1,
                        title: 'God as the Source of Natural Things',
                        contents: {
                          notes: [{ id: 'n1', index_id: 1, title: 'Slide 1', points: ['Point 1'] }],
                          images: [],
                          videos: [],
                          embeds: [],
                          practiceQuestions: [],
                        },
                      },
                      {
                        id: SEG2_UUID,
                        index: 2,
                        title: 'People, Plants, Animals, and Places',
                        contents: {
                          notes: [],
                          images: [],
                          videos: [],
                          embeds: [],
                          practiceQuestions: [],
                        },
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      subjectLabel: 'God as Creator',
      subjectName: 'RME',
      tab: 'preview',
      onTab: () => {},
      onClose: () => {},
      onSaved: () => {},
    }),
  );
  assert.match(
    presentNavHtml,
    new RegExp(
      `data-engine-clear-present-part="${PART_UUID}"(?![^>]*\\sdisabled="")[^>]*><svg[^>]*>[\\s\\S]*?<\\/svg><\\/button>`,
    ),
    'Populated Present Part card renders enabled icon-only Clear button',
  );
  assert.match(
    presentNavHtml,
    new RegExp(
      `data-engine-clear-present-segment="${SEG1_UUID}"(?![^>]*\\sdisabled="")[^>]*><svg[^>]*>[\\s\\S]*?<\\/svg><\\/button>`,
    ),
    'Populated Present Segment 1 row renders enabled icon-only Clear button',
  );
  assert.match(
    presentNavHtml,
    new RegExp(`data-engine-clear-present-segment="${SEG2_UUID}"[^>]*disabled=""`),
    'Empty Present Segment 2 row renders disabled icon-only Clear button',
  );

  // When a specific Topic is selected in the Context Pane (`selectedPartId`), the Outline nav pane
  // must hide sibling topics and display only the items under the selected topic.
  const PART2_UUID = '33333333-3333-4333-8333-333333333339';
  const P2_SEG1_UUID = '44444444-4444-4444-8444-444444444448';
  const P2_SEG2_UUID = '44444444-4444-4444-8444-444444444449';
  const scopedPresentHtml = api.renderToStaticMarkup(
    api.createElement(api.CollectionPanel, {
      data: {
        mode: 'Present',
        units: [
          {
            id: 'u-1',
            title: 'Unit 1',
            chapters: [
              {
                id: CHAPTER_UUID,
                title: 'God as Creator',
                rowId: null,
                timelimit: null,
                resources: [],
                questions: [],
                lessons: [
                  {
                    id: PART_UUID,
                    title: 'God and the Things He Created',
                    description: '',
                    minutes: null,
                    contents: null,
                    segmentIds: [SEG1_UUID],
                    objectives: [
                      {
                        id: SEG1_UUID,
                        index: 1,
                        title: 'God as the Source of Natural Things',
                        contents: { notes: [{ id: 'n1', index_id: 1, title: 'Slide 1', points: ['Point 1'] }], images: [], videos: [], embeds: [], practiceQuestions: [] },
                      },
                    ],
                  },
                  {
                    id: PART2_UUID,
                    title: 'Care for God’s Creation',
                    description: '',
                    minutes: null,
                    contents: null,
                    segmentIds: [P2_SEG1_UUID, P2_SEG2_UUID],
                    objectives: [
                      {
                        id: P2_SEG1_UUID,
                        index: 1,
                        title: 'God’s Command and Our Responsibility',
                        contents: { notes: [{ id: 'n2', index_id: 1, title: 'Stewardship', points: ['Care for nature'] }], images: [], videos: [], embeds: [], practiceQuestions: [] },
                      },
                      {
                        id: P2_SEG2_UUID,
                        index: 2,
                        title: 'Honour and Protection Through Action',
                        contents: { notes: [], images: [], videos: [], embeds: [], practiceQuestions: [] },
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      subjectLabel: 'God as Creator',
      subjectName: 'RME',
      tab: 'code',
      initialRes: 1,
      selectedPartId: PART2_UUID,
      onTab: () => {},
      onClose: () => {},
      onSaved: () => {},
    }),
  );
  const scopedPresentNavOnly =
    scopedPresentHtml.match(/<nav aria-label="Outline"[\s\S]*?<\/nav>/)?.[0] ?? '';
  assert.ok(scopedPresentNavOnly.length > 0, 'Present Outline nav pane renders when topic is selected');
  assert.doesNotMatch(
    scopedPresentNavOnly,
    /God and the Things He Created/,
    'Sibling topic must NOT appear in Present Outline nav pane when another topic is selected in Context Pane',
  );
  assert.doesNotMatch(
    scopedPresentNavOnly,
    /Selected Topic|Care for God’s Creation/,
    'Selected Topic container must NOT render inside Present Outline nav pane; only segments render there',
  );
  assert.match(scopedPresentNavOnly, /God’s Command and Our Responsibility/);
  assert.match(scopedPresentNavOnly, /Honour and Protection Through Action/);
  assert.match(scopedPresentNavOnly, /Stewardship/);
  assert.match(scopedPresentNavOnly, /Videos/);
  assert.match(scopedPresentNavOnly, /Practice Questions/);
  // JSON view for Segment 1 (active) shows only Segment 1's contents (`0.chapters.0.parts.1.objectives.0.contents`), never Segment 2's
  assert.match(
    scopedPresentHtml,
    /id="jsonobj-0\.chapters\.0\.parts\.1\.objectives\.0\.contents"/,
  );
  assert.doesNotMatch(
    scopedPresentHtml,
    /id="jsonobj-0\.chapters\.0\.parts\.1\.objectives\.1\.contents"/,
  );
  assert.match(
    scopedPresentHtml,
    new RegExp(`data-engine-clear-present-part="${PART2_UUID}"(?![^>]*\\sdisabled="")`),
  );
  assert.match(
    scopedPresentNavOnly,
    new RegExp(`data-engine-clear-present-segment="${P2_SEG1_UUID}"(?![^>]*\\sdisabled="")`),
  );
  assert.match(
    scopedPresentNavOnly,
    new RegExp(`data-engine-clear-present-segment="${P2_SEG2_UUID}"[^>]*disabled=""`),
  );

  // Preview tab with Segment 2 active (`initialSeg: 1`) renders ONLY Segment 2 (`id="ob-1"`) and not Segment 1 (`id="ob-0"`),
  // while both segments still show their content outlines underneath them in the Outline nav pane.
  const seg2ActivePreviewHtml = api.renderToStaticMarkup(
    api.createElement(api.CollectionPanel, {
      data: {
        mode: 'Present',
        units: [
          {
            id: 'u-1',
            title: 'Unit 1',
            chapters: [
              {
                id: CHAPTER_UUID,
                title: 'God as Creator',
                rowId: null,
                timelimit: null,
                resources: [],
                questions: [],
                lessons: [
                  {
                    id: PART2_UUID,
                    title: 'Care for God’s Creation',
                    description: '',
                    minutes: null,
                    contents: null,
                    segmentIds: [P2_SEG1_UUID, P2_SEG2_UUID],
                    objectives: [
                      {
                        id: P2_SEG1_UUID,
                        index: 1,
                        title: 'God’s Command and Our Responsibility',
                        contents: { notes: [{ id: 'n2', index_id: 1, title: 'Stewardship', points: ['Care for nature'] }], images: [], videos: [], embeds: [], practiceQuestions: [] },
                      },
                      {
                        id: P2_SEG2_UUID,
                        index: 2,
                        title: 'Honour and Protection Through Action',
                        contents: { notes: [], images: [], videos: [], embeds: [], practiceQuestions: [] },
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      subjectLabel: 'God as Creator',
      subjectName: 'RME',
      tab: 'preview',
      initialRes: 0,
      initialSeg: 1,
      selectedPartId: PART2_UUID,
      onTab: () => {},
      onClose: () => {},
      onSaved: () => {},
    }),
  );
  assert.match(seg2ActivePreviewHtml, /id="ob-1"/, 'Active Segment 2 renders in Present preview');
  assert.doesNotMatch(
    seg2ActivePreviewHtml,
    /id="ob-0"/,
    'Inactive Segment 1 must NOT render in Present preview when Segment 2 is active',
  );
  const seg2NavOnly =
    seg2ActivePreviewHtml.match(/<nav aria-label="Outline"[\s\S]*?<\/nav>/)?.[0] ?? '';
  assert.match(seg2NavOnly, /Stewardship/, 'Populated Segment 1 shows its note outline below it');
  assert.match(
    seg2NavOnly,
    /Practice Questions/,
    'Empty Segment 2 still shows its content outline sections below it in Preview',
  );
});
