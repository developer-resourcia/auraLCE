import assert from 'node:assert/strict';
import fs from 'node:fs';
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
      export { EngineInlineInputBubble } from './src/app/components/engine/EngineInlineInputBubble';
      export { OutlinePhaseApprovalBubble } from './src/app/components/engine/OutlinePhaseApprovalBubble';
      export { LessonPartView } from './src/app/components/engine/LessonPartView';
      export { CollectionPanel, hasLessonPartData } from './src/app/components/engine/CollectionPanel';
      export { lessonPhase1ReportReview } from './src/app/components/engine/lessonPhaseReview';
      export { resolveReportFeedbackTarget } from './src/app/components/engine/outlineInputReport';
      export { getStageAnalysisPrompt } from './src/utils/stageAnalysisPrompts';
      export { buildLessonAnalysisPrompt } from './src/utils/stageAnalysisPrompts/lessonPrompt';
      export { buildLessonGenerationPrompt } from './src/utils/stageGenerationPrompts/lessonGenerationPrompt';
      export {
        decomposeGenerationAction,
        createBoundedExecutionLoopTransport,
      } from './src/utils/engineExecutionLoop';
      export { validateGeneratedStageOutput } from './src/utils/engineOutputValidator';
      export {
        MAX_GENERATION_PROMPT_CHARS,
        buildGenerationPromptFromAction,
      } from './src/utils/engineResponseHandler';
      export {
        buildRequestTargetSnapshot,
        parseAnalyzedChatReply,
        buildOutlineReportFeedbackInlinePrompt,
        applyIsolatedOutlineReportFeedbackUpdate,
      } from './src/utils/engineRequestHandler';
      export { parseOutlinePhaseApprovalMessage } from './src/utils/outlineApprovalBubble';
      export { toStoredMessages, fromStoredMessages } from './src/utils/engineChats';
      export { validateEngineJson } from './src/utils/engineValidation';
      export { hasStrictLesson } from './src/utils/lessonSchema';
      export * from './src/utils/LessonPrompts/Framework/shared';
      export * from './src/utils/LessonPrompts/Framework/LessonHandler_Prompt';
      export * from './src/utils/LessonPrompts/Framework/promptCatalogue';
      export * from './src/utils/auraForgePhases';
      export * from './src/utils/structuredMessageBubble';
      export * from './src/utils/presentImageGridComposite';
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
const WORKSPACE_UUID = '55555555-5555-4555-8555-555555555555';
const CHAT_UUID = '66666666-6666-4666-8666-666666666666';

const sampleTopicSegments = [
  {
    id: '44444444-4444-4444-8444-444444444441',
    index: 1,
    title: 'Parts of the Respiratory System',
    sourceContent: 'The respiratory system includes the nose, windpipe (trachea), bronchi, two sponge-like lungs protected by ribs, and chest muscles.',
    sourceComment: 'Emphasize structural protection by the rib cage and air pathway from nose to alveoli.',
    sourceContentImages: [],
    sourceQuestionImages: [],
    hasExistingPresentation: false,
    existingNotesCount: 0,
    existingImagesCount: 0,
    existingVideosCount: 0,
    existingEmbedsCount: 0,
    existingQuestionsCount: 0,
  },
  {
    id: '44444444-4444-4444-8444-444444444442',
    index: 2,
    title: 'Breathing Mechanics and Gas Exchange',
    sourceContent: 'Breathing in expands the chest as diaphragm contracts downward; oxygen enters blood while waste carbon dioxide leaves.',
    sourceComment: 'Contrast inhalation vs exhalation muscle movement and O2/CO2 gas swap.',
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

const transcribedVideos = [
  {
    id: 'lvid-1',
    name: 'air_pathway_intro.mp4',
    sourceKind: 'upload',
    fileUrl: 'https://pub-aura.r2.dev/Coursework/Videos/Main/air_pathway_intro.mp4',
    url: '',
    durationSeconds: 58,
    transcript:
      'Air enters through the nose and mouth, travels down the windpipe or trachea, splits into two bronchi, and fills two spongy lungs protected inside the rib cage.',
  },
  {
    id: 'lvid-2',
    name: 'diaphragm_mechanics.mp4',
    sourceKind: 'upload',
    fileUrl: 'https://pub-aura.r2.dev/Coursework/Videos/Main/diaphragm_mechanics.mp4',
    url: '',
    durationSeconds: 74,
    transcript:
      'When you breathe in, the dome-shaped diaphragm muscle contracts and flattens downward while rib muscles pull outward, drawing oxygen into tiny air sacs.',
  },
];

test('Lesson setup gate requires transcribed video(s) first, blocks premature Phase 1/2 output, and routes all 4 surgical targets', () => {
  assert.equal(api.LESSON_PROMPT_CATALOGUE.length, 13);
  assert.equal(api.detectLessonSurgicalTargetKind('Update video 2 question', true), 'video');
  assert.equal(api.detectLessonSurgicalTargetKind('Move pin on read slide 1 to Col 18 × Row 12', true), 'read_slide');
  assert.equal(api.detectLessonSurgicalTargetKind('Update simulator embed 1', true), 'embed');
  assert.equal(api.detectLessonSurgicalTargetKind('Rewrite distractors on practice question 3', true), 'practice_question');

  const missingVideosSnap = api.buildRequestTargetSnapshot({
    stage: 'Lesson',
    className: 'Grade 6',
    subjectName: 'Science',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'Human Body Systems',
    partTitle: 'The Respiratory System',
    targetId: PART_UUID,
    lessonSourceStatus: {
      partId: PART_UUID,
      partTitle: 'The Respiratory System',
      segments: sampleTopicSegments,
      hasExistingLesson: false,
      needsSetupConfirmation: true,
      hasPhase1Report: false,
      phase1Completed: false,
      userPrompt: 'build lesson',
    },
  });
  assert.equal(missingVideosSnap.targetReady, true);

  const guarded = api.parseAnalyzedChatReply({
    rawReply:
      '<aura_lesson_phase1_report>{"partId":"p1","partTitle":"Premature"}</aura_lesson_phase1_report><aura_action>{"intent":"confirm_generation"}</aura_action>',
    userPrompt: 'build lesson',
    snapshot: missingVideosSnap,
  });
  assert.equal(guarded.intent, 'conversation');
  assert.equal(guarded.lessonPhase1Report, undefined);
  assert.equal(guarded.inlineInputPrompt?.kind, 'lesson_setup');

  const setupHtml = api.renderToStaticMarkup(
    api.createElement(api.EngineInlineInputBubble, {
      prompt: guarded.inlineInputPrompt,
      onSubmit: () => {},
    }),
  );
  assert.match(setupHtml, /Lesson · Required Response/);
  assert.match(setupHtml, /data-engine-upload-lesson-video/);
  assert.match(setupHtml, /Upload video\(s\)/);
  assert.match(setupHtml, /data-engine-inline-input-submit[^>]*disabled=""/);
});

test('Lesson Phase 1 -> Phase 2 workflow: per-video transcript isolation, composite Image & Embed prompts, auto-captured Phase 2 videos, strict reconciliation, and AuraForge sync', async () => {
  const p1ReadySnap = api.buildRequestTargetSnapshot({
    stage: 'Lesson',
    className: 'Grade 6',
    subjectName: 'Science',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'Human Body Systems',
    partTitle: 'The Respiratory System',
    targetId: PART_UUID,
    lessonSourceStatus: {
      partId: PART_UUID,
      partTitle: 'The Respiratory System',
      partDescription: 'How humans breathe and exchange gases.',
      topicHeaders: [
        {
          id: 'h1',
          title: 'Organs & Gas Swap',
          content: 'Lungs, trachea, bronchi, diaphragm, and O2/CO2 exchange.',
          comment: 'Connect airway anatomy to breathing mechanics.',
        },
      ],
      segments: sampleTopicSegments,
      hasExistingLesson: false,
      uploadedVideos: transcribedVideos,
      contentLanguage: 'French',
      hasPhase1Report: false,
      phase1Completed: false,
      userPrompt: 'Analyze 2 transcribed lesson videos for Topic "The Respiratory System" (Language: French)',
    },
  });

  const p1Prompt = api.buildLessonAnalysisPrompt(p1ReadySnap);
  assert.match(p1Prompt, /STRICTLY AND SOLELY from `TRANSCRIPT OF VIDEO i ONLY`/);
  assert.match(p1Prompt, /NEVER use concepts from `Video 2` inside `Video 1`’s question plan/);
  assert.match(p1Prompt, /TRANSCRIPT OF VIDEO 1 ONLY[\s\S]*?trachea, splits into two bronchi/);
  assert.match(p1Prompt, /TRANSCRIPT OF VIDEO 2 ONLY[\s\S]*?dome-shaped diaphragm muscle/);
  assert.match(p1Prompt, /\[SOURCE PILLAR 2 — TOPIC CONTENT \("The Respiratory System"\)\]/);
  assert.match(p1Prompt, /Topic Header "Organs & Gas Swap" Content: Lungs, trachea, bronchi/);
  assert.match(p1Prompt, /Topic Segment 1 \("Parts of the Respiratory System"\) Content: The respiratory system includes the nose/);
  assert.match(p1Prompt, /\[SOURCE PILLAR 3 — TOPIC COMMENT & PEDAGOGICAL DIRECTIVES \("The Respiratory System"\)\]/);
  assert.match(p1Prompt, /Topic Header "Organs & Gas Swap" Comment \/ AI Directive: Connect airway anatomy to breathing mechanics\./);
  assert.match(p1Prompt, /Topic Segment 2 \("Breathing Mechanics and Gas Exchange"\) Comment \/ AI Directive: Contrast inhalation vs exhalation/);
  assert.match(
    p1Prompt,
    /\[COMPOSITE SOURCE BUNDLE FOR CHANGES 3\.\.6\][\s\S]*?Composite Inputs Required Together: Video 1 Transcript \("air_pathway_intro\.mp4"\) \+ Video 2 Transcript \("diaphragm_mechanics\.mp4"\) \+ Topic Content \("\[SOURCE PILLAR 2\]"\) \+ Topic Comment \("\[SOURCE PILLAR 3\]"\)/,
  );
  assert.match(p1Prompt, /CHANGE 3 — COMPOSITE IMAGE SUGGESTION & POTENTIAL ANNOTATIONS ONLY/);
  assert.match(p1Prompt, /RELATED -> MERGE vs\. UNRELATED -> MULTI-IMAGE SPLIT \(ZERO-DROP RULE\)/);
  assert.match(p1Prompt, /CHANGE 4 — IMAGE ANNOTATION QUESTIONS/);
  assert.match(
    p1Prompt,
    /STRICTLY about assessing whether the student actually went through and read the image’s `potentialAnnotations`/,
  );
  assert.match(p1Prompt, /CHANGE 5 — COMPOSITE INTERACTIVE `\.html` SIMULATOR EMBED SUGGESTION/);
  assert.match(p1Prompt, /RELATED -> MERGE vs\. UNRELATED -> MULTI-EMBED SPLIT \(ZERO-DROP RULE\)/);
  assert.match(p1Prompt, /CHANGE 6 — COMPOSITE PRACTICE QUESTION SUGGESTION/);
  assert.match(
    p1Prompt,
    /ZERO-DROP RELATED-MERGE vs\. UNRELATED-SPLIT LAW \(MANDATORY ACROSS ALL CHANGES 3\.\.6\)/,
  );

  // Orchestrator-level `getStageAnalysisPrompt` routes Lesson Phase 1 to conversation (never legacy confirm_generation)
  const fullStageAnalysisPrompt = api.getStageAnalysisPrompt('Lesson', p1ReadySnap);
  assert.match(
    fullStageAnalysisPrompt,
    /Lesson 2-Phase Per-Video Transcript & Composite Blueprint Specification/,
  );
  assert.match(
    fullStageAnalysisPrompt,
    /keep `<aura_action>` set to `\{"intent":"conversation"\}`/,
  );

  // Anti-truncation proof: even when Topic Content + Topic Comment exceed 20,000 chars,
  // Video 1 Transcript, Video 2 Transcript, Topic Content, and Topic Comment ALL survive in Phase 1, Phase 1 Edit, and Phase 2!
  const largeContentBlock = 'RESPIRATORY_HEADER_CONTENT_START ' + 'alveoli capillary diffusion '.repeat(350) + ' RESPIRATORY_HEADER_CONTENT_END';
  const largeCommentBlock = 'RESPIRATORY_TEACHER_COMMENT_START ' + 'emphasize thoracic pressure '.repeat(120) + ' RESPIRATORY_TEACHER_COMMENT_END';
  const largeSourceText = api.formatTopicSourceForLesson(
    {
      partId: PART_UUID,
      partTitle: 'The Respiratory System',
      topicHeaders: [
        { id: 'h-big-1', title: 'Header 1', content: largeContentBlock, comment: largeCommentBlock },
        { id: 'h-big-2', title: 'Header 2', content: largeContentBlock, comment: largeCommentBlock },
      ],
      segments: sampleTopicSegments,
      uploadedVideos: transcribedVideos,
      hasExistingLesson: false,
      hasPhase1Report: true,
      phase1Completed: false,
    },
    { maxChars: 28000 },
  );
  assert.match(largeSourceText, /trachea, splits into two bronchi/, 'Video 1 transcript preserved');
  assert.match(largeSourceText, /dome-shaped diaphragm muscle/, 'Video 2 transcript preserved');
  assert.match(largeSourceText, /RESPIRATORY_HEADER_CONTENT_START/, 'Topic Content preserved');
  assert.match(largeSourceText, /RESPIRATORY_TEACHER_COMMENT_START/, 'Topic Comment preserved');
  assert.match(largeSourceText, /\[COMPOSITE SOURCE BUNDLE FOR CHANGES 3\.\.6\]/, 'Composite manifest preserved');

  const rawP1Reply = [
    '<aura_message_bubble>{"phase":1,"mode":"input_empty","status":"awaiting_review","heading":"Phase 1: Lesson Blueprint","subtitle":"The Respiratory System","overview":"Analyzed 2 video transcripts alongside topic content.","highlights":[{"label":"Video 1","summary":"3 questions"}],"nextActionPrompt":"Inspect the Lesson Blueprint Card below."}</aura_message_bubble>',
    '<aura_lesson_phase1_report>' +
      JSON.stringify({
        partId: PART_UUID,
        partTitle: 'The Respiratory System',
        chapterTitle: 'Human Body Systems',
        description: 'Combines two transcribed videos with respiratory anatomy visuals and an interactive breathing simulator.',
        videoPlans: [
          {
            videoIndex: 1,
            id: 'lvid-1',
            title: 'Airway Pathway and Rib Cage Protection',
            transcriptSummary: 'Traces inhaled air from nose and trachea through bronchi into rib-protected spongy lungs.',
            keyConcepts: ['Windpipe (trachea) and bronchi', 'Rib cage protecting spongy lungs'],
            recommendedQuestionCount: 3,
            sampleQuestions: ['Quel tube conduit l’air du nez vers les deux bronches ?'],
          },
          {
            videoIndex: 2,
            id: 'lvid-2',
            title: 'Diaphragm Contraction During Inhalation',
            transcriptSummary: 'Shows how the dome-shaped diaphragm flattens downward and ribs pull outward to draw oxygen in.',
            keyConcepts: ['Diaphragm flattening downward', 'Rib muscles pulling outward'],
            recommendedQuestionCount: 4,
            sampleQuestions: ['Que fait le diaphragme lorsqu’on inspire ?'],
          },
        ],
        mediaPlan: [
          {
            kind: 'image',
            title: 'Complete Respiratory Tract & Diaphragm Cutaway',
            gridLayout: 'portrait',
            imagePrompt:
              'Clean educational cutaway illustration of the human upper torso showing nasal cavity, trachea, two bronchi, spongy lungs inside rib cage, and dome-shaped diaphragm below, soft coral and sky tones, white background, no embedded text, 7:10 portrait.',
            referenceSpec: 'Synthesizes Video 1 airway organs, Video 2 diaphragm mechanics, and topic gas-exchange anatomy.',
            potentialAnnotations: [
              {
                title: 'Trachea & Two Bronchi',
                comment: 'Conducts inhaled air from the nasal cavity into the left and right spongy lungs.',
              },
              {
                title: 'Dome-Shaped Diaphragm',
                comment: 'Contracts and flattens downward during inhalation to expand chest volume.',
              },
            ],
          },
          {
            kind: 'embed',
            title: 'Interactive Thoracic Pressure & Gas Swap Simulator',
            embedPrompt:
              'Build a single-file .html interactive simulator in a fluid non-scrolling 100vw x 100vh layout with a left-hand diaphragm contraction slider and breathing-rate toggle animating rib expansion, lung volume, and O2/CO2 particle exchange in real time, plus Reset button and no tabs, note walls, or quizzes.',
            referenceSpec: 'Lets students manipulate diaphragm movement and observe lung expansion and O2/CO2 exchange.',
          },
        ],
        recommendedReadQuestionCount: 2,
        readQuestionsSummary:
          'Strictly verifies whether students clicked through and read the Trachea & Two Bronchi and Dome-Shaped Diaphragm annotations on the cutaway diagram.',
        sampleReadQuestions: [
          'Selon l’annotation sur le diaphragme en dôme, comment ce muscle bouge-t-il pendant l’inspiration ?',
        ],
        recommendedPracticeQuestionCount: 5,
        practiceQuestionsSummary:
          'Synthesizes airway protection, diaphragm mechanics, and O2/CO2 gas swap across both videos and topic notes.',
        samplePracticeQuestions: ['Comment la cage thoracique, le diaphragme et les alvéoles coopèrent-ils ?'],
      }) +
      '</aura_lesson_phase1_report>',
    '<aura_action>{"intent":"confirm_generation"}</aura_action>',
  ].join('\n');

  const parsed = api.parseAnalyzedChatReply({
    rawReply: rawP1Reply,
    userPrompt: 'Analyze 2 transcribed lesson videos',
    snapshot: p1ReadySnap,
  });
  assert.equal(parsed.intent, 'conversation', 'Phase 1 locks premature confirm_generation');
  assert.ok(parsed.lessonPhase1Report);
  assert.equal(parsed.lessonPhase1Report.videoPlans.length, 2);
  // Pre-Phase-1 video URLs and transcripts are deterministically auto-captured!
  assert.equal(parsed.lessonPhase1Report.videoPlans[0].fileUrl, transcribedVideos[0].fileUrl);
  assert.equal(parsed.lessonPhase1Report.videoPlans[0].transcript, transcribedVideos[0].transcript);
  assert.equal(parsed.lessonPhase1Report.videoPlans[1].fileUrl, transcribedVideos[1].fileUrl);
  assert.equal(parsed.lessonPhase1Report.videoPlans[1].transcript, transcribedVideos[1].transcript);
  assert.equal(parsed.lessonPhase1Report.contentLanguage, 'French');

  // Copy helpers mirror Present
  assert.match(
    api.formatLessonImageSuggestionsForCopy(parsed.lessonPhase1Report),
    /1\. Complete Respiratory Tract & Diaphragm Cutaway \(Portrait, 7:10 aspect ratio\)/,
  );
  assert.match(
    api.formatLessonEmbedSuggestionsForCopy(parsed.lessonPhase1Report),
    /1\. Interactive Thoracic Pressure & Gas Swap Simulator \(Self-contained \.html interactive simulator\)/,
  );

  // Review Mode report renders per-video cards, composite image/embed prompts, and overall practice
  const rev = api.lessonPhase1ReportReview(parsed.lessonPhase1Report, {
    className: 'Grade 6',
    subjectName: 'Science',
  });
  assert.equal(rev.review.report.changes.length, 6, '2 videos -> exact Change 1 .. Change 6 sequence');
  assert.equal(
    rev.review.report.changes[0].title,
    'Video 1 Questions: Airway Pathway and Rib Cage Protection',
  );
  assert.equal(
    rev.review.report.changes[1].title,
    'Video 2 Questions: Diaphragm Contraction During Inhalation',
  );
  assert.equal(
    rev.review.report.changes[2].title,
    'Image Suggestion: Complete Respiratory Tract & Diaphragm Cutaway',
  );
  assert.ok(
    rev.review.report.changes[2].sections.some(s => s.label === 'Potential annotations'),
    'Change 3 includes Potential annotations',
  );
  assert.ok(
    rev.review.report.changes[2].sections.every(s => !/question/i.test(s.label)),
    'Change 3 contains image & potential annotations ONLY with zero questions mixed in',
  );
  assert.equal(
    rev.review.report.changes[3].title,
    'Image Annotation Questions — 2 questions per image',
  );
  assert.ok(
    rev.review.report.changes[3].sections.some(s => s.label === 'Annotations assessed by these questions'),
  );
  assert.equal(
    rev.review.report.changes[4].title,
    'Embed Suggestion: Interactive Thoracic Pressure & Gas Swap Simulator',
  );
  assert.equal(
    rev.review.report.changes[5].title,
    'Practice Question Suggestion — 5 questions',
  );
  const revHtml = api.renderToStaticMarkup(
    api.createElement(api.EngineReviewView, {
      review: rev.review,
      analysis: rev.analysis,
      view: 'report',
    }),
  );
  assert.match(revHtml, /Change 1[\s\S]*?Change 2[\s\S]*?Change 3[\s\S]*?Change 4[\s\S]*?Change 5[\s\S]*?Change 6/);
  assert.match(revHtml, /Video 1 Questions: Airway Pathway and Rib Cage Protection/);
  assert.match(revHtml, /Video 2 Questions: Diaphragm Contraction During Inhalation/);
  assert.match(revHtml, /Image Suggestion: Complete Respiratory Tract &amp; Diaphragm Cutaway/);
  assert.match(revHtml, /Potential annotations/);
  assert.match(revHtml, /Trachea &amp; Two Bronchi: Conducts inhaled air/);
  assert.match(revHtml, /Image Annotation Questions — 2 questions per image/);
  assert.match(revHtml, /Embed Suggestion: Interactive Thoracic Pressure &amp; Gas Swap Simulator/);
  assert.match(revHtml, /Practice Question Suggestion — 5 questions/);
  assert.doesNotMatch(revHtml, /Affected location/);

  // When a 3rd video is present, Changes 1..3 are Video 1..3 Questions and Changes 4..7 are Image, Image Qs, Embed, Practice Qs
  const threeVideos = [
    ...transcribedVideos,
    {
      id: 'lvid-3',
      name: 'alveoli_gas_exchange.mp4',
      sourceKind: 'upload',
      fileUrl: 'https://pub-aura.r2.dev/Coursework/Videos/Main/alveoli_gas_exchange.mp4',
      url: '',
      durationSeconds: 65,
      transcript:
        'Inside millions of tiny alveoli air sacs, inhaled oxygen diffuses into capillaries while carbon dioxide moves out to be exhaled.',
    },
  ];
  const parsed3VideoReport = api.parseLessonPhase1Report(
    '<aura_lesson_phase1_report>' +
      JSON.stringify({
        partId: PART_UUID,
        partTitle: 'The Respiratory System',
        chapterTitle: 'Human Body Systems',
        videoPlans: [
          { videoIndex: 1, id: 'lvid-1', title: 'Airway Tubes', recommendedQuestionCount: 2 },
          { videoIndex: 2, id: 'lvid-2', title: 'Diaphragm Movement', recommendedQuestionCount: 3 },
          { videoIndex: 3, id: 'lvid-3', title: 'Alveoli Gas Swap', recommendedQuestionCount: 3 },
        ],
        recommendedReadQuestionCount: 2,
        recommendedPracticeQuestionCount: 6,
      }) +
      '</aura_lesson_phase1_report>',
    {
      partId: PART_UUID,
      partTitle: 'The Respiratory System',
      chapterTitle: 'Human Body Systems',
      knownVideos: threeVideos,
      contentLanguage: 'English',
    },
  );
  assert.ok(parsed3VideoReport);
  const rev3 = api.lessonPhase1ReportReview(parsed3VideoReport, {
    className: 'Grade 6',
    subjectName: 'Science',
  });
  assert.equal(rev3.review.report.changes.length, 7, '3 videos -> exact Change 1 .. Change 7 sequence');
  assert.deepEqual(
    rev3.review.report.changes.map(c => c.title),
    [
      'Video 1 Questions: Airway Tubes',
      'Video 2 Questions: Diaphragm Movement',
      'Video 3 Questions: Alveoli Gas Swap',
      'Image Suggestion: The Respiratory System Composite Diagram',
      'Image Annotation Questions — 2 questions per image',
      'Embed Suggestion: The Respiratory System Interactive Simulator',
      'Practice Question Suggestion — 6 questions',
    ],
  );

  // Unrelated Video Transcripts vs. Topic Content scenario (e.g., RME Creation topic + Circulatory System videos):
  // Changes 3..6 preserve BOTH tracks via >= 2 images, per-image annotation question groups, >= 2 embeds, and partitioned practice questions.
  const divergentReport = api.parseLessonPhase1Report(
    '<aura_lesson_phase1_report>' +
      JSON.stringify({
        partId: PART_UUID,
        partTitle: 'God and the Things He Created',
        chapterTitle: 'God as Creator',
        videoPlans: [
          { videoIndex: 1, id: 'lvid-1', title: 'Circulatory System Overview and the Heart', recommendedQuestionCount: 4 },
          { videoIndex: 2, id: 'lvid-2', title: 'Blood, Vessels, and Exercise Pulse', recommendedQuestionCount: 4 },
        ],
        mediaPlan: [
          {
            kind: 'image',
            title: 'Living and Non-living in God’s Creation',
            gridLayout: 'landscape',
            imagePrompt: 'Landscape collage of living people, birds, trees and non-living rocks, river, sun, moon.',
            referenceSpec: 'Covers Topic classification of living and non-living creations.',
            potentialAnnotations: [
              { title: 'Living things', comment: 'Grow, need food, and reproduce.' },
            ],
          },
          {
            kind: 'image',
            title: 'Human Heart, Blood Vessels & Circulation',
            gridLayout: 'portrait',
            imagePrompt: 'Cutaway diagram of heart chambers, arteries, veins, and capillaries.',
            referenceSpec: 'Covers the composite of Video 1 and Video 2 circulatory transcripts.',
            potentialAnnotations: [
              { title: 'Arteries & Veins', comment: 'Arteries carry blood away from the heart while veins return it.' },
            ],
          },
          {
            kind: 'embed',
            title: 'Classify and Connect God’s Creation',
            embedPrompt: 'Fluid 100vw x 100vh drag-and-drop living vs non-living creation classifier.',
            referenceSpec: 'Interactive Topic creation classifier.',
          },
          {
            kind: 'embed',
            title: 'Heart Pump & Exercise Pulse Simulator',
            embedPrompt: 'Fluid 100vw x 100vh heart pumping and exercise pulse rate simulator.',
            referenceSpec: 'Interactive Video 1 + Video 2 circulatory simulator.',
          },
        ],
        recommendedReadQuestionCount: 3,
        sampleReadQuestions: [
          'According to the Creation image pins, why are trees classified as living things?',
          'According to the Circulatory image pins, how do arteries differ from veins?',
        ],
        recommendedPracticeQuestionCount: 6,
        practiceQuestionsSummary:
          'Partitions 3 questions on God’s creation (Topic) and 3 questions on heart, vessels, and pulse (Videos 1–2).',
        samplePracticeQuestions: [
          'Classify people, rocks, trees, and the sun as living or non-living.',
          'Why does pulse rate increase during exercise according to the circulatory videos?',
        ],
      }) +
      '</aura_lesson_phase1_report>',
    {
      partId: PART_UUID,
      partTitle: 'God and the Things He Created',
      chapterTitle: 'God as Creator',
      knownVideos: transcribedVideos,
      contentLanguage: 'Same as Content',
    },
  );
  assert.ok(divergentReport);
  const divergentRev = api.lessonPhase1ReportReview(divergentReport, {
    className: 'Grade 4',
    subjectName: 'RME',
  });
  assert.equal(divergentRev.review.report.changes.length, 6);
  assert.equal(divergentRev.review.report.changes[2].title, 'Image Suggestions (2 images)');
  assert.ok(
    divergentRev.review.report.changes[3].sections.some(
      s => s.label === 'Annotations assessed on Image 1 (Living and Non-living in God’s Creation)',
    ),
  );
  assert.ok(
    divergentRev.review.report.changes[3].sections.some(
      s => s.label === 'Annotations assessed on Image 2 (Human Heart, Blood Vessels & Circulation)',
    ),
  );
  assert.equal(
    divergentRev.review.report.changes[4].title,
    'Embed Suggestions (2 interactive simulators)',
  );
  assert.match(
    api.formatLessonImageSuggestionsForCopy(divergentReport),
    /1\. Living and Non-living in God’s Creation[\s\S]*?Planned annotations: Living things[\s\S]*?2\. Human Heart, Blood Vessels & Circulation/,
  );
  assert.match(
    api.formatLessonEmbedSuggestionsForCopy(divergentReport),
    /1\. Classify and Connect God’s Creation[\s\S]*?2\. Heart Pump & Exercise Pulse Simulator/,
  );

  // Report feedback card & target resolution work for `lesson-1`
  const fbPrompt = api.buildOutlineReportFeedbackInlinePrompt({
    phase: 'lesson-1',
    partId: PART_UUID,
    partTitle: 'The Respiratory System',
    report: parsed.lessonPhase1Report,
  });
  assert.equal(fbPrompt.stage, 'Lesson');
  assert.equal(fbPrompt.feedbackPhase, 'lesson-1');
  const resolvedTarget = api.resolveReportFeedbackTarget(fbPrompt, [
    { lessonPhase1Report: parsed.lessonPhase1Report },
  ]);
  assert.equal(resolvedTarget?.phase, 'lesson-1');
  assert.equal(resolvedTarget?.partId, PART_UUID);
  const feedbackEdited = api.applyIsolatedOutlineReportFeedbackUpdate(resolvedTarget, {
    lessonPhase1Report: {
      ...parsed.lessonPhase1Report,
      recommendedPracticeQuestionCount: 6,
      videoPlans: parsed.lessonPhase1Report.videoPlans.map(vp => ({
        ...vp,
        fileUrl: '',
        transcript: '',
      })),
      uploadedVideos: undefined,
    },
  });
  assert.equal(feedbackEdited.lessonPhase1Report.recommendedPracticeQuestionCount, 6);
  assert.equal(
    feedbackEdited.lessonPhase1Report.videoPlans[0].transcript,
    transcribedVideos[0].transcript,
  );
  assert.equal(
    feedbackEdited.lessonPhase1Report.videoPlans[1].transcript,
    transcribedVideos[1].transcript,
  );
  assert.equal(feedbackEdited.lessonPhase1Report.uploadedVideos.length, 2);

  // Phase 2 Mediator card auto-captures Video 1 & Video 2 and renders Image/Embed uploads + Suggestions
  const p2InputHtml = api.renderToStaticMarkup(
    api.createElement(api.EngineInlineInputBubble, {
      prompt: {
        kind: 'lesson_phase2_input',
        partId: PART_UUID,
        partTitle: 'The Respiratory System',
        suggestedPracticeCount: 5,
        suggestedReadQuestionsPerImage: 2,
        contentLanguage: 'French',
        uploadedVideos: parsed.lessonPhase1Report.uploadedVideos,
        lessonReport: parsed.lessonPhase1Report,
        status: 'pending',
      },
      onOpenReport: () => {},
      onSubmit: () => {},
    }),
  );
  assert.match(p2InputHtml, /Lesson · Phase 2 Input/);
  assert.match(p2InputHtml, /data-engine-lesson-captured-videos-section/);
  assert.match(p2InputHtml, /data-engine-lesson-captured-video-card="air_pathway_intro\.mp4"/);
  assert.match(p2InputHtml, /data-engine-lesson-captured-video-card="diaphragm_mechanics\.mp4"/);
  assert.match(p2InputHtml, /data-engine-lesson-video-qcount-input="0"[^>]*value="3"/);
  assert.match(p2InputHtml, /data-engine-lesson-video-qcount-input="1"[^>]*value="4"/);
  assert.match(p2InputHtml, /data-engine-copy-image-suggestions/);
  assert.match(p2InputHtml, /data-engine-copy-embed-suggestions/);
  assert.match(p2InputHtml, /data-engine-lesson-practice-count-input[^>]*value="5"/);
  assert.match(p2InputHtml, /data-engine-inline-input-open-report/);

  // Phase 2 spec + deterministic Lesson multimedia reconciliation
  const uploadedImages = [
    {
      id: 'limg-1',
      name: 'resp_diagram_raw.png',
      fileUrl: 'https://pub-aura.r2.dev/Coursework/Images/Read/resp_diagram_raw.png',
      gridLayout: 'portrait',
      gridReference: 'Col 28 × Row 40',
      compositeBase64: 'BIG-READ-MAP',
      compositeMimeType: 'image/jpeg',
    },
  ];
  const uploadedEmbeds = [
    {
      id: 'lemb-1',
      name: 'breathing_sim_raw.html',
      fileUrl: 'https://pub-aura.r2.dev/Coursework/Embed/Main/breathing_sim_raw.html',
      htmlExcerpt: 'HTML Title: Thoracic Pressure Simulator — Visible UI: Diaphragm Slider | Reset',
      previewHtml: '<!doctype html><html><title>Thoracic Sim</title></html>',
    },
  ];
  const p2Spec = api.buildLessonPhase2GenerationSpec(parsed.lessonPhase1Report, {
    partId: PART_UUID,
    partTitle: 'The Respiratory System',
    segments: sampleTopicSegments,
    hasExistingLesson: false,
    contentLanguage: 'French',
    uploadedVideos: parsed.lessonPhase1Report.uploadedVideos,
    uploadedImages,
    uploadedEmbeds,
    readQuestionsPerImage: 2,
    practiceQuestionCount: 5,
    hasPhase1Report: true,
    phase1Completed: true,
  });
  assert.match(p2Spec.refinedPrompt, /STRICT VIDEO 1 TRANSCRIPT-ONLY QUESTION ISOLATION/);
  assert.match(p2Spec.refinedPrompt, /STRICT VIDEO 2 TRANSCRIPT-ONLY QUESTION ISOLATION/);
  assert.match(p2Spec.refinedPrompt, /Composite Map #1 \(Col 28 × Row 40\) — resp_diagram_raw\.png/);
  assert.match(
    p2Spec.refinedPrompt,
    /STRICT IMAGE ANNOTATION ASSESSMENT RULE FOR `after\.read\[i\]\.questions\[\]`/,
  );
  assert.match(
    p2Spec.refinedPrompt,
    /Approved Phase 1 Potential Annotation Callouts to Pin Where Visible: "Trachea & Two Bronchi"/,
  );
  assert.match(p2Spec.refinedPrompt, /Thoracic Pressure Simulator/);
  assert.match(p2Spec.refinedPrompt, /Do NOT include a `"type"` field on any MCQ/);
  assert.match(
    api.buildLessonGenerationPrompt(),
    /STRICTLY to assess whether the student clicked through and read `after\.read\[i\]\.annotations\[\]`/,
  );

  // Regression 1: Lesson Phase 2 runs as 1 atomic pass (never split into Pass 1 media vs Pass 2 practiceQuestions!)
  const lessonAction = {
    id: 'confirm-atomic-lesson',
    stage: 'Lesson',
    targetId: PART_UUID,
    targetLabel: 'Lesson',
    chapterTitle: 'Human Body Systems',
    summary: p2Spec.summary,
    refinedPrompt: p2Spec.refinedPrompt,
    model: 'gpt-5',
    parts: ['The Respiratory System'],
    segments: [],
    proposal: {
      title: p2Spec.title,
      subtitle: p2Spec.subtitle,
      summary: p2Spec.summary,
      objective: 'Generate Lesson',
      breakdown: p2Spec.breakdown,
      approach: p2Spec.approach,
    },
    status: 'confirmed',
    lessonGenerationMeta: {
      report: parsed.lessonPhase1Report,
      partId: PART_UUID,
      uploadedVideos: parsed.lessonPhase1Report.uploadedVideos,
      uploadedImages,
      uploadedEmbeds,
      readQuestionsPerImage: 2,
      practiceQuestionCount: 5,
    },
  };
  const lessonPasses = api.decomposeGenerationAction('Lesson', lessonAction);
  assert.equal(lessonPasses.length, 1, 'Lesson must remain 1 atomic pass so videos[].questions is never split from practiceQuestions');

  // Regression 2: Long 26m + 39m lecture transcripts fit under MAX_GENERATION_PROMPT_CHARS without slicing off Video 2 or Breakdown!
  const marathonVideos = [
    {
      ...transcribedVideos[0],
      durationSeconds: 1599,
      transcript:
        'VIDEO1_OPENING_HEART ' +
        'The heart pumps oxygenated blood through the body. '.repeat(450) +
        'VIDEO1_CLOSING_CHAMBERS',
      questionCount: 4,
    },
    {
      ...transcribedVideos[1],
      durationSeconds: 2376,
      transcript:
        'VIDEO2_OPENING_BLOOD ' +
        'Arteries carry blood away while veins carry blood back. '.repeat(650) +
        'VIDEO2_CLOSING_EXERCISE_PULSE',
      questionCount: 4,
    },
  ];
  const marathonSpec = api.buildLessonPhase2GenerationSpec(parsed.lessonPhase1Report, {
    partId: PART_UUID,
    partTitle: 'The Respiratory System',
    segments: sampleTopicSegments,
    hasExistingLesson: false,
    contentLanguage: 'English',
    uploadedVideos: marathonVideos,
    uploadedImages,
    uploadedEmbeds,
    readQuestionsPerImage: 2,
    practiceQuestionCount: 5,
    hasPhase1Report: true,
    phase1Completed: true,
  });
  const builtGenPrompt = api.buildGenerationPromptFromAction({
    ...lessonAction,
    refinedPrompt: marathonSpec.refinedPrompt,
    proposal: { ...lessonAction.proposal, breakdown: marathonSpec.breakdown },
  });
  assert.ok(builtGenPrompt.length <= api.MAX_GENERATION_PROMPT_CHARS);
  assert.doesNotMatch(builtGenPrompt, /\[truncated\]/, 'Phase 2 Lesson prompt must never be truncated mid-transcript');
  assert.match(builtGenPrompt, /VIDEO1_OPENING_HEART/);
  assert.match(builtGenPrompt, /VIDEO1_CLOSING_CHAMBERS/);
  assert.match(builtGenPrompt, /VIDEO2_OPENING_BLOOD/);
  assert.match(builtGenPrompt, /VIDEO2_CLOSING_EXERCISE_PULSE/);

  // Regression 3: Empty `videos[i].questions: []` fails `validateGeneratedStageOutput` and triggers Self-Repair!
  const emptyVideoQsValidation = api.validateGeneratedStageOutput({
    proposalId: 'prop-empty-vq',
    targetId: PART_UUID,
    revision: 'a'.repeat(32),
    stage: 'Lesson',
    chapter: 'Human Body Systems',
    context: {
      className: 'Grade 6',
      subject: 'Science',
      chapter: 'Human Body Systems',
      parts: ['The Respiratory System'],
      segments: [],
    },
    before: { videos: [], read: [], embed: [], practiceQuestions: [] },
    after: {
      videos: [
        {
          id: 'v_1',
          index_id: 1,
          title: 'Organs and the Circulatory System',
          reference: 'Watch first video.',
          fileUrl: transcribedVideos[0].fileUrl,
          url: '',
          transcript: transcribedVideos[0].transcript,
          questions: [],
        },
        {
          id: 'v_2',
          index_id: 2,
          title: 'Blood and Its Pathways',
          reference: 'Watch second video.',
          fileUrl: transcribedVideos[1].fileUrl,
          url: '',
          transcript: transcribedVideos[1].transcript,
          questions: [],
        },
      ],
      read: [],
      embed: [],
      practiceQuestions: [
        {
          id: 'pq_1',
          index_id: 1,
          question: 'Which muscle flattens downward during inhalation?',
          options: ['Diaphragm', 'Biceps', 'Masseter', 'Deltoid'],
          correctAnswer: 0,
          explanation: 'The diaphragm flattens downward to expand the chest cavity.',
        },
      ],
    },
    report: {
      summary: ['Generated lesson.'],
      changes: [{ title: 'Generated lesson', description: 'Added lesson.', reason: 'Requested.', action: 'updated', path: [] }],
      warnings: [],
    },
    action: {
      ...lessonAction,
      lessonGenerationMeta: {
        ...lessonAction.lessonGenerationMeta,
        uploadedImages: [],
        uploadedEmbeds: [],
      },
    },
  });
  assert.equal(emptyVideoQsValidation.valid, false);
  assert.ok(
    emptyVideoQsValidation.issues.some(i => /videos\[0\]\.questions is empty/.test(i)),
    'Empty videos[0].questions must be rejected for Self-Repair',
  );
  assert.ok(
    emptyVideoQsValidation.issues.some(i => /videos\[1\]\.questions is empty/.test(i)),
    'Empty videos[1].questions must be rejected for Self-Repair',
  );

  const reconciledLesson = api.reconcileLessonPhase2MultimediaOutput(
    {
      videos: [
        {
          id: 'les_v1',
          index_id: 1,
          title: 'Trajet de l’air et cage thoracique',
          reference: 'Introduces airway tubes and rib protection.',
          fileUrl: 'https://wrong.example/v1.mp4',
          url: '',
          transcript: 'wrong truncated transcript',
          questions: [
            {
              id: 'vq1',
              index_id: 1,
              type: 'Understand', // Reconciler strips disallowed `type`!
              question: 'Quel organe protège les deux poumons spongieux ?',
              options: ['La cage thoracique', 'L’estomac'],
              correctAnswer: 0,
              explanation: 'The rib cage surrounds and protects the two spongy lungs.',
            },
          ],
        },
        {
          id: 'les_v2',
          index_id: 2,
          title: 'Contraction du diaphragme',
          reference: 'Shows inhalation muscle movement.',
          fileUrl: '',
          url: '',
          transcript: '',
          questions: [
            {
              id: 'vq2',
              index_id: 1,
              question: 'Comment bouge le diaphragme lors de l’inspiration ?',
              options: ['Il s’aplatit vers le bas', 'Il disparaît'],
              correctAnswer: 0,
              explanation: 'During inhalation the dome-shaped diaphragm contracts and flattens downward.',
            },
          ],
        },
      ],
      read: [
        {
          id: 'les_r1',
          index_id: 1,
          title: 'Coupe de l’appareil respiratoire',
          reference: 'Portrait cutaway of airway and diaphragm.',
          fileUrl: '',
          url: '',
          gridLayout: 'landscape', // Clamped to teacher's selected portrait (28×40)!
          annotations: [
            {
              id: 'ra1',
              index_id: 1,
              title: 'Diaphragme',
              position: 'Col 36 × Row 34', // Clamped to Col 28 × Row 34!
              comment: 'Muscle en dôme sous les poumons.',
            },
          ],
          questions: [
            {
              id: 'rq1',
              index_id: 1,
              question: 'Où se situe le diaphragme sur le schéma ?',
              options: ['Sous les poumons', 'Au-dessus du nez'],
              correctAnswer: 0,
              explanation: 'The diaphragm sits directly beneath the lungs.',
            },
          ],
        },
      ],
      embeds: [
        // Even if AI used legacy `embeds` key + wrong URL, reconciler maps to canonical `embed` with clean R2 URL!
        {
          id: 'les_e1',
          index_id: 1,
          title: 'Simulateur de pression thoracique',
          reference: 'Interactive diaphragm and gas exchange simulator.',
          fileUrl: 'https://wrong.example/sim.html',
          url: '',
        },
        {
          id: 'les_e_ghost',
          index_id: 2,
          title: 'Ghost',
          reference: 'Dropped because blank URL',
          fileUrl: '',
          url: '',
        },
      ],
      practiceQuestions: [
        {
          id: 'pq1',
          index_id: 1,
          type: 'Apply',
          question: 'Pourquoi l’air entre-t-il dans les poumons quand le diaphragme s’abaisse ?',
          options: ['Le volume thoracique augmente', 'Les bronches se ferment'],
          correctAnswer: 0,
          explanation: 'Flattening the diaphragm increases chest volume and draws air inward.',
        },
      ],
    },
    parsed.lessonPhase1Report.uploadedVideos,
    uploadedImages,
    uploadedEmbeds,
  );

  assert.equal(reconciledLesson.videos.length, 2);
  assert.equal(reconciledLesson.videos[0].fileUrl, transcribedVideos[0].fileUrl);
  assert.equal(reconciledLesson.videos[0].transcript, transcribedVideos[0].transcript, 'original transcript locked');
  assert.equal(reconciledLesson.videos[0].questions[0].type, undefined);
  assert.equal(reconciledLesson.videos[1].fileUrl, transcribedVideos[1].fileUrl);
  assert.equal(reconciledLesson.videos[1].transcript, transcribedVideos[1].transcript);
  assert.equal(reconciledLesson.read.length, 1);
  assert.equal(reconciledLesson.read[0].fileUrl, uploadedImages[0].fileUrl);
  assert.equal(reconciledLesson.read[0].gridLayout, 'portrait');
  assert.equal(reconciledLesson.read[0].gridReference, 'Col 28 × Row 40');
  assert.equal(reconciledLesson.read[0].annotations[0].position, 'Col 28 × Row 34');
  assert.equal(reconciledLesson.embed.length, 1);
  assert.equal(reconciledLesson.embed[0].fileUrl, uploadedEmbeds[0].fileUrl);
  assert.equal(reconciledLesson.embeds, undefined);
  assert.equal(api.hasStrictLesson(reconciledLesson), true);
  assert.doesNotThrow(() => api.validateEngineJson('Lesson', reconciledLesson, 'ai'));
  assert.doesNotThrow(() => api.validateEngineJson('Lesson', reconciledLesson, 'stored'));

  // Regression 4: LessonPartView renders per-video questions directly under each video player
  const partViewHtml = api.renderToStaticMarkup(
    api.createElement(api.LessonPartView, {
      part: {
        title: 'The Respiratory System',
        description: 'How humans breathe.',
        max_duration_minutes: 15,
        contents: reconciledLesson,
      },
      index: 0,
      total: 1,
      chapterTitle: 'Human Body Systems',
      path: [0, 'chapters', 0, 'parts', 0],
      onEdit: () => {},
      renderQuestions: qs =>
        api.createElement(
          'ul',
          { 'data-rendered-video-qs': qs.length },
          qs.map(q => api.createElement('li', { key: q.id }, q.question)),
        ),
    }),
  );
  assert.match(partViewHtml, /Quel organe protège les deux poumons spongieux \?/);
  assert.match(partViewHtml, /Comment bouge le diaphragme lors de l’inspiration \?/);

  // Lesson Outline navigation pane renders per-Part Clear button enabled only when lesson data exists,
  // backed by an AlertDialog confirmation modal.
  assert.equal(api.hasLessonPartData(reconciledLesson, '', 0), true);
  assert.equal(api.hasLessonPartData({ videos: [], read: [], embed: [], practiceQuestions: [] }, '', 0), false);
  const collectionNavHtml = api.renderToStaticMarkup(
    api.createElement(api.CollectionPanel, {
      data: {
        mode: 'Lesson',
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
                    description: 'Summary',
                    minutes: 15,
                    contents: reconciledLesson,
                    objectives: [],
                  },
                  {
                    id: '33333333-3333-4333-8333-333333333334',
                    title: 'Caring for God’s Creation',
                    description: '',
                    minutes: null,
                    contents: { videos: [], read: [], embed: [], practiceQuestions: [] },
                    objectives: [],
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
      onTab: () => {},
      onClose: () => {},
      onSaved: () => {},
    }),
  );
  assert.match(
    collectionNavHtml,
    new RegExp(`data-engine-clear-lesson-part="${PART_UUID}"(?![^>]*\\sdisabled="")[^>]*><svg[^>]*>[\\s\\S]*?<\\/svg><\\/button>`),
    'Populated Lesson part renders enabled icon-only Clear button in Outline navigation pane',
  );
  assert.doesNotMatch(
    collectionNavHtml.match(/<nav aria-label="Outline"[\s\S]*?<\/nav>/)?.[0] ?? '',
    /Caring for God’s Creation/,
    'Even without selectedPartId (e.g. during reload hydration), Lesson Outline nav pane never renders sibling topics',
  );
  const emptyLessonTopicNavHtml = api.renderToStaticMarkup(
    api.createElement(api.CollectionPanel, {
      data: {
        mode: 'Lesson',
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
                    description: 'Summary',
                    minutes: 15,
                    contents: reconciledLesson,
                    objectives: [],
                  },
                  {
                    id: '33333333-3333-4333-8333-333333333334',
                    title: 'Caring for God’s Creation',
                    description: '',
                    minutes: null,
                    contents: { videos: [], read: [], embed: [], practiceQuestions: [] },
                    objectives: [],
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
      initialRes: 1,
      onTab: () => {},
      onClose: () => {},
      onSaved: () => {},
    }),
  );
  assert.match(
    emptyLessonTopicNavHtml,
    /data-engine-clear-lesson-part="33333333-3333-4333-8333-333333333334"[^>]*disabled=""/,
    'Empty Lesson part renders disabled Clear button in Outline navigation pane',
  );

  // When a specific Topic is selected in the Context Pane (`selectedPartId`), the Lesson Outline nav pane
  // hides sibling topics and shows only the sections/items under that selected topic.
  const LESSON_PART2_UUID = '33333333-3333-4333-8333-333333333334';
  const scopedLessonHtml = api.renderToStaticMarkup(
    api.createElement(api.CollectionPanel, {
      data: {
        mode: 'Lesson',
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
                    contents: { videos: [], read: [], embed: [], practiceQuestions: [] },
                    objectives: [],
                  },
                  {
                    id: LESSON_PART2_UUID,
                    title: 'Care for God’s Creation',
                    description: 'Stewardship summary',
                    minutes: 15,
                    contents: reconciledLesson,
                    objectives: [],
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
      initialRes: 1,
      selectedPartId: LESSON_PART2_UUID,
      onTab: () => {},
      onClose: () => {},
      onSaved: () => {},
    }),
  );
  const scopedLessonNavOnly =
    scopedLessonHtml.match(/<nav aria-label="Outline"[\s\S]*?<\/nav>/)?.[0] ?? '';
  assert.ok(scopedLessonNavOnly.length > 0, 'Lesson Outline nav pane renders when topic is selected');
  assert.doesNotMatch(
    scopedLessonNavOnly,
    /God and the Things He Created/,
    'Sibling topic must NOT appear in Lesson Outline nav pane when another topic is selected in Context Pane',
  );
  assert.doesNotMatch(
    scopedLessonNavOnly,
    /Selected Topic|Care for God’s Creation/,
    'Selected Topic container must NOT render inside Lesson Outline nav pane; only lesson sections render there',
  );
  assert.match(scopedLessonNavOnly, /Videos/);
  assert.match(scopedLessonNavOnly, /Read/);
  assert.match(scopedLessonNavOnly, /Embed/);
  assert.match(scopedLessonNavOnly, /Practice Questions/);
  assert.match(
    scopedLessonHtml,
    new RegExp(`data-engine-clear-lesson-part="${LESSON_PART2_UUID}"(?![^>]*\\sdisabled="")`),
  );

  // Storage round-trip strips transient maps & raw HTML while preserving video URLs, transcripts, image URLs, and embed URLs
  const storedMsgs = api.toStoredMessages(
    [
      {
        id: 'm-les-act',
        role: 'assistant',
        stage: 'Lesson',
        text: 'Generating Lesson…',
        confirmAction: {
          id: 'confirm-les-1',
          stage: 'Lesson',
          targetId: PART_UUID,
          targetLabel: 'Lesson',
          chapterTitle: 'Human Body Systems',
          summary: 's',
          refinedPrompt: 'p',
          model: 'm',
          parts: ['The Respiratory System'],
          segments: [],
          proposal: { title: 'Phase 2: Lesson Generation' },
          status: 'confirmed',
          lessonGenerationMeta: {
            report: parsed.lessonPhase1Report,
            partId: PART_UUID,
            uploadedVideos: parsed.lessonPhase1Report.uploadedVideos.map(v => ({
              ...v,
              posterFrameBase64: 'POSTER-SECRET',
            })),
            uploadedImages,
            uploadedEmbeds,
          },
        },
      },
    ],
    'Lesson',
  );
  const storedJson = JSON.stringify(storedMsgs);
  assert.doesNotMatch(storedJson, /BIG-READ-MAP|POSTER-SECRET|<!doctype html>/);
  const restoredMeta = api.fromStoredMessages(storedMsgs)[0].confirmAction.lessonGenerationMeta;
  assert.equal(restoredMeta.uploadedVideos[0].transcript, transcribedVideos[0].transcript);
  assert.equal(restoredMeta.uploadedImages[0].fileUrl, uploadedImages[0].fileUrl);
  assert.equal(restoredMeta.uploadedEmbeds[0].fileUrl, uploadedEmbeds[0].fileUrl);

  // AuraForge Lesson Phase 1 -> Phase 2 -> Completed sync & relayed Mediator approval bubbles
  const dbWorkflows = new Map();
  const dbReports = new Map();
  let seq = 1;
  const mockClient = {
    async rpc(name, args) {
      if (name === 'auraforge_phase_workflows_sync') {
        const saved = args.p_rows.map(r => {
          assert.equal(r.stage, 'Lesson');
          assert.equal(r.target_id, PART_UUID);
          const id = r.id || `00000000-0000-4000-8000-00000000070${seq++}`;
          const row = { ...r, id, revision: (r.revision ?? 0) + 1 };
          dbWorkflows.set(id, row);
          return row;
        });
        return { data: saved, error: null };
      }
      if (name === 'auraforge_phase_report_upsert') {
        const id = `00000000-0000-4000-8000-00000000080${seq++}`;
        const row = {
          id,
          workflow_id: args.p_workflow_id,
          subject_id: SUBJECT_UUID,
          stage: 'Lesson',
          target_id: PART_UUID,
          unit_key: '',
          phase: args.p_phase,
          report_kind: args.p_report_kind,
          report_revision: 1,
          report: args.p_report,
          report_hash: 'c'.repeat(32),
          status: 'awaiting_review',
          proposal_id: args.p_proposal_id ?? null,
        };
        dbReports.set(id, row);
        return { data: row, error: null };
      }
      if (name === 'auraforge_phase_report_decide') {
        const rep = dbReports.get(args.p_report_id);
        const updated = { ...rep, status: args.p_decision };
        dbReports.set(rep.id, updated);
        return { data: { report: updated, idempotent: false }, error: null };
      }
      return { data: null, error: null };
    },
  };

  const identity = { subjectId: SUBJECT_UUID, partId: PART_UUID, workspaceId: WORKSPACE_UUID, chatId: CHAT_UUID };
  let state = await api.saveAuraForgeLessonFromHistory(
    mockClient,
    [{ role: 'assistant', text: '', lessonPhase1Report: parsed.lessonPhase1Report }],
    identity,
    { workflows: [], reports: [] },
  );
  assert.equal(state.workflows.length, 1);
  state = await api.decideAuraForgeLessonReport(mockClient, identity, state, {
    phase: 1,
    decision: 'approved',
    report: parsed.lessonPhase1Report,
  });
  state = await api.decideAuraForgeLessonReport(mockClient, identity, state, {
    phase: 2,
    decision: 'approved',
    report: parsed.lessonPhase1Report,
    proposalId: 'les-prop-1',
    phase2Lesson: reconciledLesson,
  });
  const overview = api.buildLessonPhaseOverview([], state, reconciledLesson);
  assert.equal(overview.phases[0].status, 'completed');
  assert.equal(overview.phases[1].status, 'completed');

  // Relayed Mediator approval/submission parsers
  assert.equal(
    api.parseOutlinePhaseApprovalMessage(
      'Approved Lesson Blueprint "The Respiratory System". Proceed to Phase 2: Lesson Generation.',
    )?.phaseBadge,
    'Lesson · Phase 1 Approved',
  );
  assert.equal(
    api.parseOutlinePhaseApprovalMessage(
      'Generate Lesson for Topic "The Respiratory System" with 7 video questions and 5 practice questions (Language: French · Media: 2 auto-captured videos; 1 read image (resp.png [Col 28 × Row 40]); 1 embed (sim.html))',
    )?.heading,
    'Phase 2: Lesson Generation',
  );

  // Regression guard: first sent message in Lesson/non-Outline mode must NOT self-abort
  // when `replyInChat` hydrates `librarySourceId` from `null` -> `<uuid>`.
  const enginePageSrc = fs.readFileSync(
    new URL('../src/app/components/EnginePage.tsx', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(
    enginePageSrc,
    /useEffect\(\s*cancelGeneration\s*,/,
    'Raw useEffect(cancelGeneration, [...]) aborts the first sent message when librarySourceId hydrates from null',
  );
  assert.match(
    enginePageSrc,
    /sameUserScope\s*&&\s*prev\.librarySourceId\s*===\s*null\s*&&\s*next\.librarySourceId\s*!==\s*null/,
  );
  assert.match(enginePageSrc, /pendingSentUserMessageIdRef\.current\s*=\s*userMsgId;/);
  const collectionPanelSrc = fs.readFileSync(
    new URL('../src/app/components/engine/CollectionPanel.tsx', import.meta.url),
    'utf8',
  );
  assert.match(collectionPanelSrc, /Clear lesson data for Part/);
  assert.match(collectionPanelSrc, /data-engine-confirm-clear-lesson-part/);

  // Topic-level Context Pane, Chat Activation Gate, & Workspace/History Persistence assertions
  assert.match(
    enginePageSrc,
    /const paneSegmentEnabled = contentMode === 'Outline';/,
    'Segment dropdown in Context Pane is restricted to Outline only (hidden in Lesson and Present)',
  );
  assert.match(
    enginePageSrc,
    /data-engine-topic-target-gate=\{contentMode\}/,
    'Lesson & Present render Topic target gate when Subject/Chapter/Topic is missing',
  );
  assert.match(
    enginePageSrc,
    /const isChatComposerLocked =[\s\S]*?isRestoringTopicTarget \|\|\s*isTopicStageMissingTarget;/,
    'Chat composer locks in Lesson/Present until Subject, Chapter, and Topic are all selected',
  );
  assert.match(
    enginePageSrc,
    /applyRestoredChatTargetContext\(/,
    'Workspace & chat history restore chapterId, partId, and resourceIndex across reloads and stage switches',
  );
  assert.doesNotMatch(
    enginePageSrc,
    /if \(isPartMode\(collView\.mode\)\) setLessonPartId\(collChapter\?\.chapter\.lessons\[i\]\?\.id \?\? null\);/,
    'CollectionPanel onActiveRes must never overwrite lessonPartId with null while collAll is reloading',
  );
});
