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
      export { CollectionPanel, hasQuestionChapterData } from './src/app/components/engine/CollectionPanel';
      export { EngineReviewView } from './src/app/components/engine/EngineReviewView';
      export { AssessmentPhaseMessageBubble } from './src/app/components/engine/AssessmentPhaseMessageBubble';
      export { EngineInlineInputBubble } from './src/app/components/engine/EngineInlineInputBubble';
      export { OutlinePhaseApprovalBubble } from './src/app/components/engine/OutlinePhaseApprovalBubble';
      export { assessmentPhase1DomainReview } from './src/app/components/engine/assessmentPhaseReview';
      export { buildPracticeAnalysisPrompt } from './src/utils/stageAnalysisPrompts/practicePrompt';
      export { buildQuizAnalysisPrompt } from './src/utils/stageAnalysisPrompts/quizPrompt';
      export { getStageAnalysisPrompt } from './src/utils/stageAnalysisPrompts';
      export { buildPracticeStep2EngineDirections } from './src/utils/practiceQuestionEngine';
      export { buildQuizStep2EngineDirections } from './src/utils/quizQuestionEngine';
      export { buildRequestTargetSnapshot, parseAnalyzedChatReply, applyIsolatedOutlineReportFeedbackUpdate } from './src/utils/engineRequestHandler';
      export { parseOutlinePhaseApprovalMessage } from './src/utils/outlineApprovalBubble';
      export { toStoredMessages, fromStoredMessages, detachAuraForgeWorkflowsFromChat } from './src/utils/engineChats';
      export { reconcileReportWithDiff } from './src/utils/engineOutputValidator';
      export { mergeEditedPhase4Report } from './src/utils/OutlinePrompts/Framework/shared';
      export * from './src/utils/AssessmentPrompts/Framework/shared';
      export * from './src/utils/AssessmentPrompts/Framework/AssessmentHandler_Prompt';
      export * from './src/utils/AssessmentPrompts/Framework/promptCatalogue';
      export * from './src/utils/auraForgePhases';
      export * from './src/utils/structuredMessageBubble';
      export * from './src/utils/questionLanguages';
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
const WORKSPACE_UUID = '33333333-3333-4333-8333-333333333333';
const CHAT_UUID = '44444444-4444-4444-8444-444444444444';

const circulatoryTopicContents = [
  {
    id: 'tp-heart',
    title: 'Structure and Pumping Action of the Heart',
    headers: [
      {
        id: 'bio:10',
        title: '1.1 Cardiac Chambers and Valves',
        content:
          'The human heart has four chambers: right atrium, right ventricle, left atrium, and left ventricle. Atrioventricular and semilunar valves enforce one-way blood flow, while the thicker muscular wall of the left ventricle generates high systemic pressure.',
        comment:
          'Generate notes and questions establishing how the four chambers and valves maintain unidirectional double circulation and why left ventricular myocardium is thicker than the right.',
      },
    ],
    segments: [],
  },
  {
    id: 'tp-vessels',
    title: 'Arteries, Veins, and Capillaries',
    headers: [
      {
        id: 'bio:18',
        title: '1.2 Blood Vessel Structure and Exchange',
        content:
          'Arteries have thick elastic and muscular walls to withstand high-pressure blood leaving the heart. Capillaries have one-cell-thick endothelium for rapid diffusion of oxygen, nutrients, and carbon dioxide. Veins have wider lumens and pocket valves to return low-pressure blood to the heart.',
        comment:
          'Assess structural-functional contrasts across arteries, veins, and capillaries, including why pulmonary artery/vein oxygenation differs from vessel direction definitions.',
      },
    ],
    segments: [],
  },
];

test('Question-count gate asks user first when count is missing in both Practice and Quiz, then proceeds when count is given', () => {
  // 1. Extractor ignores structural curriculum indices ("Chapter 1", "Phase 1", "4-option", "Q3")
  assert.equal(api.extractAssessmentQuestionCountFromText('set questions'), null);
  assert.equal(api.extractAssessmentQuestionCountFromText('set quiz questions for Chapter 1'), null);
  assert.equal(api.extractAssessmentQuestionCountFromText('start Phase 1 with 4-option MCQs'), null);
  assert.deepEqual(api.extractAssessmentQuestionCountFromText('set 12 questions for Chapter 1'), {
    count: 12,
    scope: 'total',
  });
  assert.deepEqual(api.extractAssessmentQuestionCountFromText('create a 10-question quiz'), {
    count: 10,
    scope: 'total',
  });
  assert.deepEqual(api.extractAssessmentQuestionCountFromText('5 True/False and 10 MCQs'), {
    count: 15,
    scope: 'total',
  });
  assert.deepEqual(api.extractAssessmentQuestionCountFromText('15'), {
    count: 15,
    scope: 'total',
  });

  // Language catalogue uses iso-639-1 with "Same as Content" first, then English, French, Spanish, and 180+ ISO languages
  assert.equal(api.QUESTION_LANGUAGE_OPTIONS[0].name, 'Same as Content');
  assert.equal(api.QUESTION_LANGUAGE_OPTIONS[1].name, 'English');
  assert.equal(api.QUESTION_LANGUAGE_OPTIONS[2].name, 'French');
  assert.equal(api.QUESTION_LANGUAGE_OPTIONS[3].name, 'Spanish');
  assert.ok(api.QUESTION_LANGUAGE_OPTIONS.length >= 180);
  assert.equal(api.normalizeQuestionLanguage(undefined), 'Same as Content');
  assert.equal(
    api.extractQuestionLanguageFromText(
      'Set 15 Practice questions in total for this chapter (Question language: French)',
    ),
    'French',
  );
  assert.equal(api.extractQuestionLanguageFromText('set 10 quiz questions in Spanish'), 'Spanish');

  // 2. Both Practice and Quiz route "set questions" (no count) to clarify_count and block premature Phase 1 domains
  for (const stage of ['Practice', 'Quiz']) {
    const route = api.resolveAssessmentPhase1Route('set questions', {
      hasExistingQuestions: false,
      hasPhase1Domains: false,
    });
    assert.equal(route.routeType, 'clarify_count');
    assert.equal(route.promptId, 'PhasesMode/Input/Clarify/QuestionCount_Prompt');

    const missingCountSnapshot = api.buildRequestTargetSnapshot({
      stage,
      className: 'Grade 8',
      subjectName: 'Biology',
      chapterId: CHAPTER_UUID,
      chapterTitle: 'The Circulatory System',
      targetId: CHAPTER_UUID,
      assessmentSourceStatus: {
        stage,
        hasExistingQuestions: false,
        existingQuestionCount: 0,
        needsQuestionCount: true,
        chapterTopicContents: circulatoryTopicContents,
        hasPhase1Domains: false,
        phase1Completed: false,
        userPrompt: 'set questions',
      },
    });
    const clarifyPrompt =
      stage === 'Quiz'
        ? api.buildQuizAnalysisPrompt(missingCountSnapshot)
        : api.buildPracticeAnalysisPrompt(missingCountSnapshot);
    assert.match(clarifyPrompt, /QUESTION-COUNT CLARIFICATION GATE/);
    assert.match(clarifyPrompt, /DO NOT emit `<aura_assessment_phase1_domains>`/);
    assert.match(clarifyPrompt, /"mode": "clarify_count"/);

    // Even if a weak model ignores instructions and emits <aura_assessment_phase1_domains> + confirm_generation,
    // parseAnalyzedChatReply blocks both and asks the user for the required question count first:
    const guarded = api.parseAnalyzedChatReply({
      rawReply:
        '<aura_assessment_phase1_domains>{"stage":"' +
        stage +
        '","domains":[{"id":"domain-1","title":"The Heart","sections":[{"title":"A"},{"title":"B"}]},{"id":"domain-2","title":"Vessels","sections":[{"title":"C"},{"title":"D"}]}]}</aura_assessment_phase1_domains><aura_action>{"intent":"confirm_generation"}</aura_action>',
      userPrompt: 'set questions',
      snapshot: missingCountSnapshot,
    });
    assert.equal(guarded.intent, 'conversation');
    assert.equal(guarded.assessmentPhase1Domains ?? undefined, undefined);
    assert.match(guarded.text, new RegExp(`how many ${stage} questions`, 'i'));
    assert.deepEqual(guarded.inlineInputPrompt, {
      kind: 'question_count',
      stage,
      chapterTitle: 'The Circulatory System',
      defaultLanguage: 'Same as Content',
      status: 'pending',
    });

    // Inline input bubble renders "Enter the number of questions" with an already-active autoFocus field
    const inlineHtml = api.renderToStaticMarkup(
      api.createElement(api.EngineInlineInputBubble, {
        prompt: guarded.inlineInputPrompt,
        autoFocus: true,
        onSubmit: () => {},
      }),
    );
    assert.match(inlineHtml, /Enter the number of questions/);
    assert.match(inlineHtml, /data-engine-question-count-input/);
    assert.match(inlineHtml, /autofocus=""/i);
    assert.doesNotMatch(inlineHtml, />Continue</);
    assert.match(inlineHtml, /data-engine-question-count-preset="10"/);
    assert.match(inlineHtml, /Quick Select/);
    assert.match(inlineHtml, /data-engine-question-language-picker/);
    assert.match(inlineHtml, /Same as Content/);
    assert.match(inlineHtml, /Stems &amp; options only/);
    assert.match(inlineHtml, /data-engine-question-samples-section/);
    assert.match(inlineHtml, /data-engine-upload-question-sample/);
    assert.match(inlineHtml, /Optional, strict style guide/);
    assert.match(inlineHtml, /border-violet-400\/40 bg-transparent/);
    assert.doesNotMatch(inlineHtml, /bg-cyan-500\/12|—/);
    assert.doesNotMatch(inlineHtml, /Per domain/i);
    assert.doesNotMatch(inlineHtml, /data-engine-question-scope/);

    // Stored messages round-trip inlineInputPrompt cleanly (pending on latest, dismissed on older)
    const storedInline = api.toStoredMessages(
      [{ id: 'a-inline', role: 'assistant', text: guarded.text, inlineInputPrompt: guarded.inlineInputPrompt }],
      stage,
    );
    const restoredInline = api.fromStoredMessages(storedInline);
    assert.equal(restoredInline[0].inlineInputPrompt?.kind, 'question_count');
    assert.equal(restoredInline[0].inlineInputPrompt?.status, 'pending');

    // Structured bubble view renders divided header, scope/options section, and footer cleanly
    const clarifyView = api.buildStructuredAssessmentChatView(guarded.text, null);
    assert.ok(clarifyView, `Expected structured bubble view for ${stage} clarify_count`);
    assert.equal(clarifyView.badge, `${stage} · Input Needed`);
    assert.equal(clarifyView.sectionLabel, 'Chapter Scope & Total Allocation');
    const clarifyHtml = api.renderToStaticMarkup(
      api.createElement(api.AssessmentPhaseMessageBubble, { view: clarifyView }),
    );
    assert.match(clarifyHtml, /data-engine-assessment-structured-bubble/);
    assert.ok(
      clarifyHtml.indexOf('data-engine-assessment-bubble-badge') <
        clarifyHtml.indexOf('Phase 1: Required Question Count'),
      'Pill badge renders above the title',
    );
    assert.match(clarifyHtml, /Total Chapter Question Count/);
    assert.doesNotMatch(clarifyHtml, /Per-Domain Count/);
  }

  // 3. Follow-up turn where user answers "10" resolves count and reconciles domain totals cleanly
  const resolvedFollowUp = api.resolveRequestedAssessmentQuestionCount('10', ['set questions']);
  assert.deepEqual(resolvedFollowUp, { count: 10, scope: 'total' });

  // 4. Outline Phase 1 Gate & Custom Structure specific-response bubbles also render active fields/choices
  const outlinePermSnap = api.buildRequestTargetSnapshot({
    stage: 'Outline',
    className: 'Grade 8',
    subjectName: 'Biology',
    targetId: SUBJECT_UUID,
    outlineSourceStatus: {
      hasExistingOutline: false,
      hasUploadedSyllabus: true,
      uploadedSyllabusNames: ['Biology_Syllabus.pdf'],
      markedDocCount: 0,
      markedDocNames: [],
      sourceDocCount: 1,
      sourceDocNames: ['Biology_Textbook.pdf'],
      sourceDocApproved: false,
      phase1Completed: false,
      phase2ACompleted: false,
      phase2BCompleted: false,
      phase2Completed: false,
      phase3Completed: false,
      phase4Completed: false,
      phase5Completed: false,
    },
  });
  const outlinePermParsed = api.parseAnalyzedChatReply({
    rawReply: 'No Marked Documents exist yet. May I use Biology_Textbook.pdf?<aura_action>{"intent":"conversation"}</aura_action>',
    userPrompt: 'Start Phase 1',
    snapshot: outlinePermSnap,
  });
  assert.equal(outlinePermParsed.inlineInputPrompt?.kind, 'source_doc_permission');

  const customP2Html = api.renderToStaticMarkup(
    api.createElement(api.EngineInlineInputBubble, {
      prompt: {
        kind: 'custom_phase2_structure',
        domainTitle: 'The Circulatory System',
        status: 'pending',
      },
      autoFocus: true,
      onSubmit: () => {},
    }),
  );
  assert.match(customP2Html, /Enter Unit title and Chapter list/);
  assert.match(customP2Html, /autofocus=""/i);
});

test('Practice & Quiz Phase 1 prompts inject Chapter Topic content & comments and route Empty, Existing, Edit, Chat, and Surgical turns', () => {
  const snapshot = api.buildRequestTargetSnapshot({
    stage: 'Practice',
    className: 'Grade 8',
    subjectName: 'Biology',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'The Circulatory System',
    targetId: CHAPTER_UUID,
    assessmentSourceStatus: {
      stage: 'Practice',
      hasExistingQuestions: false,
      existingQuestionCount: 0,
      chapterDescription: 'Explores how the heart, blood vessels, and blood transport substances.',
      chapterObjectives: [
        'You will be able to identify the chambers and valves of the human heart.',
        'You will be able to compare the structure and function of arteries, veins, and capillaries.',
      ],
      chapterTopicContents: circulatoryTopicContents,
      hasPhase1Domains: false,
      phase1Completed: false,
      requestedQuestionCount: { count: 12, scope: 'total' },
      userPrompt: 'Set 12 practice questions',
    },
  });

  const prompt = api.buildPracticeAnalysisPrompt(snapshot);
  assert.match(prompt, /Practice Phase 1 \(Examinable Domains & Per-Bloom Assessment Blueprint\)/);
  assert.match(prompt, /EXACTLY 12 total Practice question\(s\) for this chapter/);
  assert.match(prompt, /suggested share/);
  assert.match(prompt, /STRICT ENGLISH \/ WEBAPP-LANGUAGE LOCK FOR DOMAIN TITLES, SECTION TITLES & REPORTS/);
  assert.doesNotMatch(prompt, /Use the target subject, grade, and curriculum language/);
  assert.match(prompt, /1\.1 Cardiac Chambers and Valves/);
  assert.match(prompt, /thicker muscular wall of the left ventricle/);
  assert.match(prompt, /unidirectional double circulation/);
  assert.match(prompt, /1\.2 Blood Vessel Structure and Exchange/);
  assert.match(prompt, /<aura_assessment_phase1_domains>/);

  assert.equal(api.ASSESSMENT_PROMPT_CATALOGUE.length, 12);
  assert.equal(
    api.detectAssessmentSurgicalTargetKind('Make the distractors on Q3 harder', true),
    'distractor',
  );
  assert.equal(
    api.detectAssessmentSurgicalTargetKind('Rewrite the explanation for question 2', true),
    'explanation',
  );
  assert.equal(
    api.resolveAssessmentPhase1Route('Why did you split Domain 1 and Domain 2?', {
      hasExistingQuestions: false,
      hasPhase1Domains: true,
    }).routeType,
    'feedback_chat',
  );
  assert.equal(
    api.resolveAssessmentPhase1Route('Add 2 Apply questions to The Heart domain', {
      hasExistingQuestions: false,
      hasPhase1Domains: true,
    }).routeType,
    'feedback_edit',
  );
});

test('Practice Phase 1 parses Examinable Domains, blocks premature confirm_generation, renders Review report, and supports isolated Feedback edits', () => {
  const snapshot = api.buildRequestTargetSnapshot({
    stage: 'Practice',
    className: 'Grade 8',
    subjectName: 'Biology',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'The Circulatory System',
    targetId: CHAPTER_UUID,
    assessmentSourceStatus: {
      stage: 'Practice',
      hasExistingQuestions: false,
      existingQuestionCount: 0,
      requestedQuestionCount: { count: 12, scope: 'total' },
      chapterTopicContents: circulatoryTopicContents,
      hasPhase1Domains: false,
      phase1Completed: false,
      userPrompt: 'Generate 12 practice questions',
    },
  });

  const rawPhase1Reply = [
    '<aura_message_bubble>{"phase":1,"mode":"input_empty","status":"awaiting_review","heading":"Phase 1: Examinable Domains — The Circulatory System","overview":"Identified 2 Examinable Domains from the chapter topics and directives.","highlights":[{"label":"Domain 1: The Heart","summary":"2 sections · 6 Practice questions across 4 Bloom levels."},{"label":"Domain 2: The Blood Vessels","summary":"2 sections · 6 Practice questions across 4 Bloom levels."}],"nextActionPrompt":"Click any Domain Card below to inspect and approve it."}</aura_message_bubble>',
    '<aura_assessment_phase1_domains>' +
      JSON.stringify({
        stage: 'Practice',
        chapterTitle: 'The Circulatory System',
        domains: [
          {
            id: 'domain-1',
            title: 'The Heart',
            description: 'Assesses cardiac anatomy, valve action, and pressure differences in double circulation.',
            sourceTopics: ['Structure and Pumping Action of the Heart'],
            alignedObjectives: ['You will be able to identify the chambers and valves of the human heart.'],
            recommendedQuestionCount: 6,
            sections: [
              { title: 'Cardiac Chambers and One-Way Valves', items: ['Atria vs. ventricles', 'Tricuspid, bicuspid, and semilunar valves'] },
              { title: 'Cardiac Cycle and Ventricular Pressure', items: ['Left vs. right ventricular wall thickness', 'Pulmonary vs. systemic pumping'] },
            ],
            bloomBreakdown: [
              {
                bloomLevel: 'Remember',
                questionCount: 1,
                formats: '1 Standard 4-Option MCQ',
                whatIsAssessed: 'Names and locations of the four chambers and valves.',
                understandingProbed: 'Distinguishes bicuspid vs. tricuspid valve positions.',
                sampleQuestions: ['Which valve separates the left atrium from the left ventricle?'],
              },
              {
                bloomLevel: 'Understand',
                questionCount: 2,
                formats: '1 Standard MCQ, 1 True/False',
                whatIsAssessed: 'Why the left ventricle has a thicker muscular wall than the right.',
                understandingProbed: 'Connects systemic circulation distance/resistance to wall thickness.',
                sampleQuestions: ['Why is the muscular wall of the left ventricle thicker than that of the right ventricle?'],
              },
              {
                bloomLevel: 'Apply',
                questionCount: 2,
                formats: '2 Standard 4-Option MCQs',
                whatIsAssessed: 'Tracing blood pathways from vena cava through lungs to aorta.',
                understandingProbed: 'Prevents confusing vessel direction with oxygenation status.',
                sampleQuestions: ['Oxygenated blood returning from the lungs enters which heart chamber first?'],
              },
              {
                bloomLevel: 'Analyze',
                questionCount: 1,
                formats: '1 Standard 4-Option MCQ',
                whatIsAssessed: 'Consequences of damaged semilunar or bicuspid valves.',
                understandingProbed: 'Diagnoses regurgitation and reduced cardiac output.',
                sampleQuestions: ['What immediate effect occurs during ventricular systole if the bicuspid valve leaks?'],
              },
            ],
          },
          {
            id: 'domain-2',
            title: 'The Blood Vessels',
            description: 'Assesses structural adaptations and functional roles of arteries, veins, and capillaries.',
            sourceTopics: ['Arteries, Veins, and Capillaries'],
            alignedObjectives: ['You will be able to compare the structure and function of arteries, veins, and capillaries.'],
            recommendedQuestionCount: 6,
            sections: [
              { title: 'Arterial Elasticity and Venous Valves', items: ['Thick muscular-elastic walls in arteries', 'Wide lumens and valves in veins'] },
              { title: 'Capillary Exchange Beds', items: ['One-cell-thick endothelium', 'Diffusion of gases and nutrients'] },
            ],
            bloomBreakdown: [
              {
                bloomLevel: 'Understand',
                questionCount: 3,
                formats: '2 Standard MCQs, 1 Odd-One-Out',
                whatIsAssessed: 'Structural differences between arteries, veins, and capillaries.',
                understandingProbed: 'Links wall thickness and lumen diameter to blood pressure.',
                sampleQuestions: ['Which feature adapts capillaries for rapid exchange of materials with tissues?'],
              },
              {
                bloomLevel: 'Apply',
                questionCount: 3,
                formats: '2 Standard MCQs, 1 True/False',
                whatIsAssessed: 'Identifying vessels by pressure, oxygen content, and direction.',
                understandingProbed: 'Tests the pulmonary artery/vein exception to oxygenation.',
                sampleQuestions: ['Which blood vessel carries deoxygenated blood away from the heart at high pressure?'],
              },
            ],
          },
        ],
      }) +
      '</aura_assessment_phase1_domains>',
    // Even if a weak model emits confirm_generation during Phase 1, strict phase lock keeps it conversation:
    '<aura_action>{"intent":"confirm_generation","summary":"Premature"}</aura_action>',
  ].join('\n');

  const parsed = api.parseAnalyzedChatReply({
    rawReply: rawPhase1Reply,
    userPrompt: 'Generate 12 practice questions',
    snapshot,
  });
  assert.equal(parsed.intent, 'conversation', 'Phase 1 strictly blocks premature confirm_generation');
  assert.equal(parsed.assessmentPhase1Domains?.length, 2);
  assert.equal(parsed.assessmentPhase1Domains[0].title, 'The Heart');
  assert.equal(parsed.assessmentPhase1Domains[1].title, 'The Blood Vessels');
  assert.doesNotMatch(parsed.text, /<aura_assessment_phase1_domains>/);
  assert.doesNotMatch(parsed.text, /—/);
  assert.match(parsed.text, /Section 1\.1: Cardiac Chambers and One-Way Valves/);
  assert.match(parsed.text, /\*\*Bloom Blueprint\*\*: Remember \(1\), Understand \(2\), Apply \(2\), Analyze \(1\)/);

  // Assistant structured message bubble renders Outline-grade divided card with Domain -> Sections & Bloom Mix
  const p1BubbleView = api.buildStructuredAssessmentChatView(
    parsed.text,
    parsed.assessmentPhase1Domains,
  );
  assert.ok(p1BubbleView);
  assert.equal(p1BubbleView.sectionLabel, 'Examinable Domains Blueprint');
  assert.equal(p1BubbleView.heading, 'Phase 1: Examinable Domains');
  assert.equal(p1BubbleView.subtitle, 'The Circulatory System');
  assert.equal(p1BubbleView.sectionCountLabel, '2 Domains, 12 Total Qs (Same as Content)');
  const p1BubbleHtml = api.renderToStaticMarkup(
    api.createElement(api.AssessmentPhaseMessageBubble, { view: p1BubbleView }),
  );
  assert.doesNotMatch(p1BubbleHtml, /—|bg-cyan-500\/12/);
  assert.match(p1BubbleHtml, /border-cyan-400\/35/);
  assert.match(p1BubbleHtml, /bg-transparent/);
  assert.match(p1BubbleHtml, /data-engine-card-summary="true"/);
  assert.match(p1BubbleHtml, /data-engine-card-stats="true"/);
  assert.match(p1BubbleHtml, />Domains<\/p><p[^>]*>2<\/p>/);
  assert.match(p1BubbleHtml, />Total Questions<\/p><p[^>]*>12<\/p>/);
  assert.match(p1BubbleHtml, /data-engine-card-breakdown="true"/);
  assert.match(p1BubbleHtml, /Suggested Share: 6 of 12 Practice Questions \(4 Bloom Levels\)/);
  assert.match(p1BubbleHtml, /Remember \(1\), Understand \(2\), Apply \(2\), Analyze \(1\)/);

  // Approving a specific Domain renders the domain_question_count bubble with AI's suggested count already in the input box!
  const domainCountBubbleHtml = api.renderToStaticMarkup(
    api.createElement(api.EngineInlineInputBubble, {
      prompt: {
        kind: 'domain_question_count',
        stage: 'Practice',
        domainId: 'domain-1',
        domainTitle: 'The Heart',
        suggestedCount: parsed.assessmentPhase1Domains[0].recommendedQuestionCount,
        domainReport: parsed.assessmentPhase1Domains[0],
        allDomains: parsed.assessmentPhase1Domains,
        status: 'pending',
      },
      autoFocus: true,
      onSubmit: () => {},
    }),
  );
  assert.match(domainCountBubbleHtml, /Phase 2: Question Count/);
  assert.match(domainCountBubbleHtml, /The Heart/);
  assert.doesNotMatch(domainCountBubbleHtml, /—/);
  assert.match(domainCountBubbleHtml, /data-engine-domain-question-count-input/);
  assert.match(domainCountBubbleHtml, /value="6"/);
  assert.match(domainCountBubbleHtml, /autofocus=""/i);
  assert.match(domainCountBubbleHtml, /Same as Content/);

  // Adjusting the pre-filled suggested count from 6 to 8 scales Bloom breakdown cleanly and formats the Phase 2 submission bubble
  const adjustedDom = api.adjustDomainQuestionCountAndBloom(parsed.assessmentPhase1Domains[0], 8);
  assert.equal(adjustedDom.recommendedQuestionCount, 8);
  assert.equal(
    adjustedDom.bloomBreakdown.reduce((sum, b) => sum + b.questionCount, 0),
    8,
  );
  const frenchSpec = api.buildAssessmentPhase2GenerationSpec({
    ...adjustedDom,
    questionLanguage: 'French',
    questionSamples: [
      {
        name: 'Grade4_French_Sample.pdf',
        excerpt: 'Complétez le dialogue : Paul : _____ , Rose ! A. Bonjour B. Merci C. Cahier D. Table',
      },
    ],
  });
  assert.match(frenchSpec.refinedPrompt, /STRICT SURGICAL QUESTION LANGUAGE MANDATE \(`French` — STEMS & OPTIONS\/DISTRACTORS ONLY\)/);
  assert.match(frenchSpec.refinedPrompt, /Write EVERY item’s `"explanation"` field.*strictly in English/);
  assert.match(frenchSpec.refinedPrompt, /STRICT TEACHER QUESTION SAMPLE MANDATE/);
  assert.match(frenchSpec.refinedPrompt, /Grade4_French_Sample\.pdf/);
  assert.match(frenchSpec.refinedPrompt, /Complétez le dialogue/);

  // Step 2 Practice and Quiz authoring engines also enforce English explanations even when stems/options use another language
  assert.match(api.buildPracticeStep2EngineDirections(), /ALWAYS written strictly in English/);
  assert.match(api.buildQuizStep2EngineDirections(), /ALWAYS written strictly in English/);

  const domCountSubmission = api.parseOutlinePhaseApprovalMessage(
    'Generate 8 Practice questions for Examinable Domain "The Heart" (Question language: French · Question samples: Grade4_French_Sample.pdf)',
  );
  assert.ok(domCountSubmission);
  assert.equal(domCountSubmission.phaseBadge, 'Practice · Count Confirmed');
  assert.equal(domCountSubmission.heading, 'Phase 2: Practice Questions');
  assert.equal(domCountSubmission.subtitle, 'The Heart');
  assert.equal(domCountSubmission.scopeCountLabel, '8 Questions (French)');
  assert.match(domCountSubmission.nextPhaseBadge ?? '', /Generating 8 Questions/);
  assert.ok(
    domCountSubmission.scopeTree.some(n => n.label.includes('Grade4_French_Sample.pdf')),
  );

  // Stored messages round-trip assessmentPhase1Domains cleanly
  const stored = api.toStoredMessages(
    [{ id: 'a-p1', role: 'assistant', text: parsed.text, assessmentPhase1Domains: parsed.assessmentPhase1Domains }],
    'Practice',
  );
  const restored = api.fromStoredMessages(stored);
  assert.equal(restored[0].assessmentPhase1Domains?.length, 2);

  // Review Mode report renders Domain description, sections, Bloom breakdown, and sample questions
  const reviewModel = api.assessmentPhase1DomainReview(parsed.assessmentPhase1Domains[0], {
    className: 'Grade 8',
    subjectName: 'Biology',
  });
  const html = api.renderToStaticMarkup(
    api.createElement(api.EngineReviewView, {
      review: reviewModel.review,
      analysis: reviewModel.analysis,
      view: 'report',
    }),
  );
  assert.match(html, /The Heart/);
  assert.match(html, /Cardiac Chambers and One-Way Valves/);
  assert.match(html, /Which valve separates the left atrium from the left ventricle\?/);

  // Isolated Feedback edit updates only Domain 1 while leaving Domain 2 untouched
  const editedDomain1 = {
    ...parsed.assessmentPhase1Domains[0],
    recommendedQuestionCount: 8,
  };
  const isolated = api.applyIsolatedOutlineReportFeedbackUpdate(
    {
      phase: 'assessment-1',
      stage: 'Practice',
      domainId: 'domain-1',
      domainTitle: 'The Heart',
      domain: parsed.assessmentPhase1Domains[0],
      allDomains: parsed.assessmentPhase1Domains,
    },
    { assessmentPhase1Domains: [editedDomain1] },
  );
  assert.equal(isolated.assessmentPhase1AllDomains?.[0].recommendedQuestionCount, 8);
  assert.equal(isolated.assessmentPhase1AllDomains?.[1].title, 'The Blood Vessels');
  assert.equal(isolated.assessmentPhase1AllDomains?.[1].recommendedQuestionCount, 6);

  // Approval bubble parses Domain approval cleanly and renders nested Section items + question count badge
  const hints = {
    assessmentDomainsByTitle: new Map([
      [
        'the heart',
        {
          stage: 'Practice',
          questionCount: 6,
          bloomSummary: 'Remember (1) · Understand (2) · Apply (2) · Analyze (1)',
          sections: parsed.assessmentPhase1Domains[0].sections,
        },
      ],
    ]),
  };
  const bubble = api.parseOutlinePhaseApprovalMessage(
    'Approved Examinable Domain "The Heart" (Cardiac Chambers and One-Way Valves, Cardiac Cycle and Ventricular Pressure). Proceed to Phase 2: Practice Question Generation.',
    hints,
  );
  assert.ok(bubble);
  assert.equal(bubble.targetTitle, 'The Heart');
  assert.equal(bubble.scopeCountLabel, '2 Sections, 6 Questions');
  assert.match(bubble.nextPhaseBadge, /Phase 2 · Practice Generation/);
  const approvalHtml = api.renderToStaticMarkup(
    api.createElement(api.OutlinePhaseApprovalBubble, { approval: bubble }),
  );
  assert.match(approvalHtml, />Sections<\/p><p[^>]*>2<\/p>/);
  assert.match(approvalHtml, />Questions<\/p><p[^>]*>6<\/p>/);
  assert.match(approvalHtml, /Atria vs\. ventricles/);
});

test('AuraForge_PhaseWorkflows & AuraForge_PhaseReports sync, Phase Pane 0/2 -> 2/2 tracking, and non-destructive per-domain question bank merge', async () => {
  const domain1 = {
    id: 'domain-1',
    stage: 'Practice',
    chapterTitle: 'The Circulatory System',
    title: 'The Heart',
    description: 'Assesses heart chambers, valves, and pumping.',
    summary: ['Heart domain'],
    sourceTopics: ['Structure and Pumping Action of the Heart'],
    alignedObjectives: [],
    recommendedQuestionCount: 2,
    sections: [
      { title: 'Chambers and Valves' },
      { title: 'Cardiac Cycle' },
    ],
    bloomBreakdown: [
      {
        bloomLevel: 'Understand',
        questionCount: 2,
        formats: '2 Standard MCQs',
        whatIsAssessed: 'Chambers and valves',
        understandingProbed: 'Unidirectional flow',
        sampleQuestions: ['Which chamber pumps oxygenated blood to the body?'],
      },
    ],
    warnings: [],
  };
  const domain2 = {
    ...domain1,
    id: 'domain-2',
    title: 'The Blood Vessels',
    sourceTopics: ['Arteries, Veins, and Capillaries'],
  };

  const dbWorkflows = new Map();
  const dbReports = new Map();
  let wfSeq = 1;
  let repSeq = 1;
  const mockClient = {
    async rpc(name, args) {
      if (name === 'auraforge_phase_workflows_sync') {
        const saved = args.p_rows.map(r => {
          const id = r.id || `00000000-0000-4000-8000-00000000010${wfSeq++}`;
          const row = { ...r, id, revision: (r.revision ?? 0) + 1 };
          dbWorkflows.set(id, row);
          return row;
        });
        return { data: saved, error: null };
      }
      if (name === 'auraforge_phase_report_upsert') {
        const id = `00000000-0000-4000-8000-00000000020${repSeq++}`;
        const row = {
          id,
          workflow_id: args.p_workflow_id,
          subject_id: SUBJECT_UUID,
          stage: 'Practice',
          target_id: CHAPTER_UUID,
          unit_key: args.p_unit_key || '',
          phase: args.p_phase,
          report_kind: args.p_report_kind,
          report_revision: 1,
          report: args.p_report,
          report_hash: 'a'.repeat(32),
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
        return { data: { report: updated, nextPhase: existing.phase === 1 ? 2 : null, invalidated: 0 }, error: null };
      }
      return { data: null, error: null };
    },
  };

  const identity = {
    subjectId: SUBJECT_UUID,
    stage: 'Practice',
    targetId: CHAPTER_UUID,
    workspaceId: WORKSPACE_UUID,
    chatId: CHAT_UUID,
  };

  let state = await api.saveAuraForgeAssessmentFromHistory(
    mockClient,
    [{ role: 'assistant', text: '', assessmentPhase1Domains: [domain1, domain2] }],
    identity,
    { workflows: [], reports: [] },
  );
  assert.equal(state.workflows.length, 2);
  assert.equal(state.reports.length, 2);

  const overviewInitial = api.buildAssessmentPhaseOverview([], state, [], 'Practice');
  assert.equal(overviewInitial.phases[0].totalCount, 2);
  assert.equal(overviewInitial.phases[0].completedCount, 0);
  assert.equal(overviewInitial.phases[1].totalCount, 0);

  // Approve Domain 1 in Phase 1
  state = await api.decideAuraForgeAssessmentReport(mockClient, identity, state, {
    phase: 1,
    decision: 'approved',
    domain: domain1,
    allDomains: [domain1, domain2],
  });
  const overviewAfterP1 = api.buildAssessmentPhaseOverview([], state, [], 'Practice');
  assert.equal(overviewAfterP1.phases[0].completedCount, 1);
  assert.equal(overviewAfterP1.phases[1].totalCount, 1);
  assert.equal(overviewAfterP1.phases[1].completedCount, 0);

  // Phase 2 generation spec packs Domain 1 blueprint + Chapter Topic content/comments
  const spec = api.buildAssessmentPhase2GenerationSpec(domain1, {
    stage: 'Practice',
    hasExistingQuestions: false,
    existingQuestionCount: 0,
    chapterTopicContents: circulatoryTopicContents,
    hasPhase1Domains: true,
    phase1Completed: true,
  });
  assert.match(spec.refinedPrompt, /Approved Examinable Domain: "The Heart"/);
  assert.match(spec.refinedPrompt, /thicker muscular wall of the left ventricle/);
  assert.match(spec.summary, /^This proposal will generate/);
  assert.equal(typeof spec.approach[0], 'object');
  assert.match(spec.breakdown[0].details, /\n/);

  // Non-destructive bank merge across Domain 1 and Domain 2 (and idempotent re-run of Domain 1)
  const dom1Questions = [
    { id: 'q_raw_1', type: 'Understand', question: 'Left ventricle wall question?', options: ['A', 'B', 'C', 'D'], correctAnswer: 0, explanation: 'Exp 1' },
    { id: 'q_raw_2', type: 'Apply', question: 'Pulmonary vein chamber question?', options: ['A', 'B', 'C', 'D'], correctAnswer: 1, explanation: 'Exp 2' },
  ];
  const bankAfterDom1 = api.mergeDomainQuestionsIntoAssessmentBank([], dom1Questions, 'domain-1');
  assert.deepEqual(bankAfterDom1.map(q => q.id), ['q_domain_1_1', 'q_domain_1_2']);

  const dom2Questions = [
    { id: 'q_raw_1', type: 'Understand', question: 'Capillary wall question?', options: ['A', 'B', 'C', 'D'], correctAnswer: 2, explanation: 'Exp 3' },
  ];
  const bankAfterDom2 = api.mergeDomainQuestionsIntoAssessmentBank(bankAfterDom1, dom2Questions, 'domain-2');
  assert.deepEqual(bankAfterDom2.map(q => q.id), ['q_domain_1_1', 'q_domain_1_2', 'q_domain_2_1']);
  assert.deepEqual(bankAfterDom2.map(q => q.index_id), [1, 2, 3]);

  // Approve Phase 2 for Domain 1 and verify 1/1 in Phase 2
  state = await api.decideAuraForgeAssessmentReport(mockClient, identity, state, {
    phase: 2,
    decision: 'approved',
    domain: domain1,
    allDomains: [domain1, domain2],
    phase2Questions: bankAfterDom1,
    proposalId: 'prop-dom-1',
  });
  const overviewAfterP2 = api.buildAssessmentPhaseOverview([], state, bankAfterDom1, 'Practice');
  assert.equal(overviewAfterP2.phases[1].completedCount, 1);
  assert.equal(overviewAfterP2.phases[1].cards[0].status, 'completed');
});

test('Quiz 2-Phase workflow: Phase 1 prompt, total question count reconciliation, Review report, AuraForge_Phase* persistence, and non-destructive QuizBank merge', async () => {
  const quizSnapshot = api.buildRequestTargetSnapshot({
    stage: 'Quiz',
    className: 'Grade 8',
    subjectName: 'Biology',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'The Circulatory System',
    targetId: CHAPTER_UUID,
    assessmentSourceStatus: {
      stage: 'Quiz',
      hasExistingQuestions: false,
      existingQuestionCount: 0,
      requestedQuestionCount: { count: 10, scope: 'total' },
      chapterTopicContents: circulatoryTopicContents,
      hasPhase1Domains: false,
      phase1Completed: false,
      userPrompt: 'Set 10 quiz questions',
    },
  });

  const quizPrompt = api.buildQuizAnalysisPrompt(quizSnapshot);
  assert.match(quizPrompt, /STAGE: QUIZ \(2-Phase Assessment Workflow/);
  assert.match(quizPrompt, /Summative Quiz Profile/);
  assert.match(quizPrompt, /EXACTLY 10 total Quiz question\(s\) for this chapter/);

  // Model emits 6 + 6 = 12, and parser reconciles total to exact 10 (5 + 5 = 10) with matching Bloom counts!
  const rawQuizReply = [
    '<aura_message_bubble>{"phase":1,"mode":"input_empty","status":"awaiting_review","heading":"Phase 1: Examinable Domains — The Circulatory System","overview":"2 summative Quiz domains.","highlights":[{"label":"Domain 1: Cardiac Pumping","summary":"2 sections"},{"label":"Domain 2: Vascular Transport","summary":"2 sections"}],"nextActionPrompt":"Inspect a Quiz domain card in Review Mode."}</aura_message_bubble>',
    '<aura_assessment_phase1_domains>' +
      JSON.stringify({
        stage: 'Quiz',
        chapterTitle: 'The Circulatory System',
        domains: [
          {
            id: 'domain-1',
            title: 'Cardiac Pumping & Valves',
            description: 'Summative assessment of cardiac cycle pressure and valve mechanics.',
            sourceTopics: ['Structure and Pumping Action of the Heart'],
            alignedObjectives: ['Compare chamber pressure and valve action.'],
            recommendedQuestionCount: 6,
            sections: [
              { title: 'Atrioventricular & Semilunar Mechanics', items: ['One-way flow'] },
              { title: 'Systemic vs. Pulmonary Ventricular Pressure', items: ['Myocardial wall thickness'] },
            ],
            bloomBreakdown: [
              {
                bloomLevel: 'Apply',
                questionCount: 3,
                formats: '3 Standard 4-Option MCQs',
                whatIsAssessed: 'Chamber pressure and blood flow tracing.',
                understandingProbed: 'Applies unidirectional valve logic to novel scenarios.',
                sampleQuestions: ['During ventricular systole, which valves are closed and which are open?'],
              },
              {
                bloomLevel: 'Analyze',
                questionCount: 3,
                formats: '2 Standard MCQs, 1 True/False',
                whatIsAssessed: 'Valve regurgitation effects.',
                understandingProbed: 'Predicts downstream hemodynamic consequences.',
                sampleQuestions: ['How would aortic semilunar valve incompetence alter left ventricular workload?'],
              },
            ],
          },
          {
            id: 'domain-2',
            title: 'Vascular Structure & Exchange',
            description: 'Summative assessment of arterial, venous, and capillary adaptations.',
            sourceTopics: ['Arteries, Veins, and Capillaries'],
            alignedObjectives: ['Contrast arteries, veins, and capillaries.'],
            recommendedQuestionCount: 6,
            sections: [
              { title: 'High-Pressure Arterial & Low-Pressure Venous Design', items: ['Elastic walls vs. valves'] },
              { title: 'Capillary Diffusion & Pulmonary Vessel Exceptions', items: ['Single-cell endothelium'] },
            ],
            bloomBreakdown: [
              {
                bloomLevel: 'Apply',
                questionCount: 3,
                formats: '3 Standard 4-Option MCQs',
                whatIsAssessed: 'Vessel classification by structure and blood pressure.',
                understandingProbed: 'Distinguishes direction from oxygenation.',
                sampleQuestions: ['Which vessel has pocket valves and carries oxygenated blood back to the heart?'],
              },
              {
                bloomLevel: 'Evaluate',
                questionCount: 3,
                formats: '2 Standard MCQs, 1 Odd-One-Out',
                whatIsAssessed: 'Evaluating experimental vessel wall data.',
                understandingProbed: 'Matches lumen-to-wall ratios to physiological roles.',
                sampleQuestions: ['Which vessel cross-section best supports rapid gas exchange with surrounding cells?'],
              },
            ],
          },
        ],
      }) +
      '</aura_assessment_phase1_domains>',
    '<aura_action>{"intent":"conversation"}</aura_action>',
  ].join('\n');

  const parsedQuiz = api.parseAnalyzedChatReply({
    rawReply: rawQuizReply,
    userPrompt: 'Set 10 quiz questions',
    snapshot: quizSnapshot,
  });
  assert.equal(parsedQuiz.intent, 'conversation');
  assert.equal(parsedQuiz.assessmentPhase1Domains?.length, 2);
  assert.equal(parsedQuiz.assessmentPhase1Domains[0].stage, 'Quiz');
  const totalQuizPlanned = parsedQuiz.assessmentPhase1Domains.reduce(
    (acc, d) => acc + d.recommendedQuestionCount,
    0,
  );
  assert.equal(totalQuizPlanned, 10, 'Reconciles Quiz domain counts to exact requested total of 10');
  assert.equal(
    parsedQuiz.assessmentPhase1Domains[0].bloomBreakdown.reduce((a, b) => a + b.questionCount, 0),
    parsedQuiz.assessmentPhase1Domains[0].recommendedQuestionCount,
  );

  // Review Mode renders Quiz Phase 1 report cleanly
  const quizReview = api.assessmentPhase1DomainReview(parsedQuiz.assessmentPhase1Domains[0], {
    className: 'Grade 8',
    subjectName: 'Biology',
  });
  assert.equal(quizReview.review.stage, 'Quiz');
  const quizHtml = api.renderToStaticMarkup(
    api.createElement(api.EngineReviewView, {
      review: quizReview.review,
      analysis: quizReview.analysis,
      view: 'report',
    }),
  );
  assert.match(quizHtml, /Phase 1 · Quiz Examinable Domain/);
  assert.match(quizHtml, /Atrioventricular &amp; Semilunar Mechanics/);

  // Approval bubble parses Quiz Phase 2 badge cleanly
  const quizBubble = api.parseOutlinePhaseApprovalMessage(
    'Approved Examinable Domain "Cardiac Pumping & Valves" (Atrioventricular & Semilunar Mechanics). Proceed to Phase 2: Quiz Question Generation.',
  );
  assert.ok(quizBubble);
  assert.match(quizBubble.nextPhaseBadge, /Phase 2 · Quiz Generation/);

  // Cross-stage isolation: Practice domains in mixed history never pollute Quiz Phase Overview
  const practiceDomain = {
    ...parsedQuiz.assessmentPhase1Domains[0],
    id: 'domain-practice-only',
    stage: 'Practice',
    title: 'Practice Only Domain',
  };
  const quizOverview = api.buildAssessmentPhaseOverview(
    [
      { role: 'assistant', text: '', assessmentPhase1Domains: [practiceDomain] },
      { role: 'assistant', text: '', assessmentPhase1Domains: parsedQuiz.assessmentPhase1Domains },
    ],
    { workflows: [], reports: [] },
    [],
    'Quiz',
  );
  assert.equal(quizOverview.phases[0].totalCount, 2);
  assert.ok(quizOverview.phases[0].cards.every(c => c.title !== 'Practice Only Domain'));

  // Quiz Phase 1 bubble view renders Quiz badge and structured domain tree
  const quizBubbleView = api.buildStructuredAssessmentChatView(
    parsedQuiz.text,
    parsedQuiz.assessmentPhase1Domains,
  );
  assert.ok(quizBubbleView);
  assert.equal(quizBubbleView.badge, 'Quiz · Phase 1');
  assert.equal(quizBubbleView.sectionCountLabel, '2 Domains, 10 Total Qs (Same as Content)');

  // Quiz parity: Quiz Quick Select presets (8/10/12/15), [→] button, upward language picker, samples,
  // Quiz stage fallback when heading omits "Quiz", pre-filled Quiz domain count, and AuraForge_Phase* Quiz sync
  assert.deepEqual(api.extractAssessmentQuestionCountFromText('set 10 quizzes'), {
    count: 10,
    scope: 'total',
  });
  const quizSetupHtml = api.renderToStaticMarkup(
    api.createElement(api.EngineInlineInputBubble, {
      prompt: {
        kind: 'question_count',
        stage: 'Quiz',
        chapterTitle: 'The Circulatory System',
        defaultLanguage: 'Same as Content',
        status: 'pending',
      },
      autoFocus: true,
      onSubmit: () => {},
    }),
  );
  assert.match(quizSetupHtml, /Quiz · Required Response/);
  assert.match(quizSetupHtml, /data-engine-question-count-preset="8"/);
  assert.match(quizSetupHtml, /data-engine-question-count-preset="15"/);
  assert.doesNotMatch(quizSetupHtml, />Continue</);
  assert.match(quizSetupHtml, /data-engine-question-samples-section/);

  // Even if LLM heading/overview omits the word "Quiz" in a Quiz message, stage='Quiz' preserves "Quiz · Input Needed"
  const quizFallbackView = api.buildUniversalStructuredMessageView(
    {
      stage: 'Quiz',
      text: '### Phase 1: Required Question Count — Saluer et Prendre Congé\n\nPlease confirm how many questions you want to set in total.\n\n- **Total Chapter Question Count** — Enter the total count below.',
    },
    { currentStage: 'Quiz' },
  );
  assert.equal(quizFallbackView.badge, 'Quiz · Input Needed');

  // Quiz domain_question_count pre-fills AI suggested count (5) + language + samples
  const quizDomCountHtml = api.renderToStaticMarkup(
    api.createElement(api.EngineInlineInputBubble, {
      prompt: {
        kind: 'domain_question_count',
        stage: 'Quiz',
        domainId: 'domain-1',
        domainTitle: 'Cardiac Pumping & Valves',
        suggestedCount: parsedQuiz.assessmentPhase1Domains[0].recommendedQuestionCount,
        questionLanguage: 'French',
        questionSamples: [{ name: 'Quiz_Sample.pdf', excerpt: 'Sample quiz item' }],
        domainReport: parsedQuiz.assessmentPhase1Domains[0],
        allDomains: parsedQuiz.assessmentPhase1Domains,
        status: 'pending',
      },
      autoFocus: true,
      onSubmit: () => {},
    }),
  );
  assert.match(quizDomCountHtml, /Quiz · Phase 2 Input/);
  assert.match(quizDomCountHtml, /value="5"/);
  assert.match(quizDomCountHtml, /French/);
  assert.match(quizDomCountHtml, /Quiz_Sample\.pdf/);
});

test('Universal structured message bubbles cover needs_target, plain prose conversation, Forge Bot, Outline phases, and strict user submissions', () => {
  // 1. Exact needs_target scenario (Practice on Grade 4 French with no Chapter selected yet)
  const missingChapterPracticeSnap = api.buildRequestTargetSnapshot({
    stage: 'Practice',
    className: 'Grade 4',
    subjectName: 'French',
    chapterTitle: null,
    targetId: null,
  });
  const needsTargetReply = api.parseAnalyzedChatReply({
    rawReply:
      'I am ready to build Practice questions for Grade 4 French, but I need a specific Chapter selected first.<aura_action>{"intent":"needs_target"}</aura_action>',
    userPrompt: 'set questions',
    snapshot: missingChapterPracticeSnap,
  });
  assert.equal(needsTargetReply.intent, 'needs_target');
  assert.match(needsTargetReply.text, /### Chapter Selection Required\n#### Grade 4, French/);
  assert.doesNotMatch(needsTargetReply.text, /—/);

  const needsTargetView = api.buildUniversalStructuredMessageView(
    {
      text: needsTargetReply.text,
      stage: 'Practice',
      choices: needsTargetReply.missingTargetChoices,
    },
    { currentStage: 'Practice', subjectLabel: 'Grade 4 — French' },
  );
  assert.equal(needsTargetView.badge, 'Practice · Target Required');
  assert.equal(needsTargetView.heading, 'Chapter Selection Required');
  assert.equal(needsTargetView.subtitle, 'Grade 4, French');
  assert.equal(needsTargetView.sectionLabel, 'Required Target Setup');
  assert.equal(needsTargetView.items.length, 2);
  assert.ok(needsTargetView.items.every(item => !item.bullets || item.bullets.length >= 2), 'Zero redundant single-value sub-bullets');
  const needsTargetHtml = api.renderToStaticMarkup(
    api.createElement(api.AssessmentPhaseMessageBubble, { view: needsTargetView }),
  );
  assert.doesNotMatch(needsTargetHtml, /—|<ul\b/);
  assert.ok(
    needsTargetHtml.indexOf('Practice · Target Required') <
      needsTargetHtml.indexOf('Chapter Selection Required'),
  );

  // 2. Plain multi-sentence LLM prose fallback is structured into badge + heading + overview + numbered points + footer
  const plainProseView = api.buildUniversalStructuredMessageView(
    {
      text: 'French greeting items should test register differences between tu and vous. Include polite farewells for morning and evening contexts. Tell me which topic you want to prioritize.',
      stage: 'Practice',
    },
    {
      currentStage: 'Practice',
      subjectLabel: 'Grade 4 — French',
      chapterTitle: 'Saluer et Prendre Congé',
    },
  );
  assert.equal(plainProseView.badge, 'Practice · Guidance');
  assert.equal(plainProseView.heading, 'Practice Guidance');
  assert.equal(plainProseView.subtitle, 'Saluer et Prendre Congé');
  assert.equal(plainProseView.items.length, 1);
  assert.equal(plainProseView.items[0].bullets, undefined, 'Single point renders in detail without redundant sub-bullet');
  assert.match(plainProseView.nextActionPrompt ?? '', /Tell me which topic/i);

  // 3. Forge Bot welcome bubble is structured cleanly
  const welcomeView = api.buildUniversalStructuredMessageView({
    id: 'welcome',
    isBot: true,
    text: 'Welcome',
  });
  assert.equal(welcomeView.badge, 'Forge Bot · Welcome');
  assert.equal(welcomeView.items.length, 3);

  // 4. Strict user question-count submission renders structured OutlinePhaseApprovalBubble with squared badge above title
  const countSub = api.parseOutlinePhaseApprovalMessage('Set 15 Practice questions in total');
  assert.ok(countSub);
  assert.equal(countSub.phaseBadge, 'Practice · Count Confirmed');
  assert.equal(countSub.heading, 'Practice Question Count');
  assert.equal(countSub.subtitle, undefined, 'Counts must never be used as a subtitle');
  const countSubHtml = api.renderToStaticMarkup(
    api.createElement(api.OutlinePhaseApprovalBubble, { approval: countSub }),
  );
  assert.doesNotMatch(countSubHtml, /—/);
  assert.ok(
    countSubHtml.indexOf('Practice · Count Confirmed') <
      countSubHtml.indexOf('Practice Question Count'),
  );
  assert.ok(
    countSubHtml.indexOf('Practice Question Count') <
      countSubHtml.indexOf('15 Practice Questions'),
  );

  // 5. All message bubbles across Outline, Practice, Quiz, Resource, Present, and Lesson enforce the webapp's language
  assert.equal(api.resolveWebappLanguage(), 'English');
  assert.equal(api.resolveWebappLanguage('fr-FR'), 'French');
  for (const stage of ['Outline', 'Practice', 'Quiz', 'Resource', 'Present', 'Lesson']) {
    const stagePrompt = api.getStageAnalysisPrompt(stage, {
      stage,
      chapterTitle: 'Saluer et Prendre Congé',
      ...(stage === 'Practice' || stage === 'Quiz'
        ? {
            assessmentSourceStatus: {
              stage,
              hasExistingQuestions: false,
              existingQuestionCount: 0,
              questionLanguage: 'French',
              requestedQuestionCount: { count: 12, scope: 'total' },
              hasPhase1Domains: false,
              phase1Completed: false,
              userPrompt: 'Set 12 questions in French',
            },
          }
        : {}),
    });
    assert.match(
      stagePrompt,
      /STRICT WEBAPP MESSAGE BUBBLE LANGUAGE MANDATE \(`English`\)/,
      `Expected webapp message bubble language mandate in ${stage}`,
    );
  }
});

test('QA audit regressions: language extraction with samples, single-domain Feedback isolation, revision sync, Phase 4 topic lock, and SQL contracts', async () => {
  // 1. Language extraction cleanly strips trailing "· Question samples: ..." and parses "(Language: ...)"
  assert.equal(
    api.extractQuestionLanguageFromText(
      'Set 15 Practice questions in total for this chapter (Question language: French · Question samples: Pasted Sample Questions)',
    ),
    'French',
  );
  assert.equal(
    api.extractQuestionLanguageFromText(
      'Set 12 Quiz questions in total for this chapter (Question language: Same as Content · Question samples: Grade4_Sample.pdf)',
    ),
    'Same as Content',
  );
  assert.equal(
    api.extractQuestionLanguageFromText(
      'Set 3 checkpoint questions per segment (Language: French · Samples: Slide_Style_Guide.md)',
    ),
    'French',
  );
  assert.equal(
    api.extractQuestionLanguageFromText(
      'Generate Present slides with 2 checkpoint questions for Segment "The Heart" (Language: Spanish)',
    ),
    'Spanish',
  );

  // 2. Single-domain Feedback Edit in parseAnalyzedChatReply never splits the edited domain into 2 fake domains
  const existingDomains = [
    {
      id: 'domain-1',
      stage: 'Practice',
      chapterTitle: 'The Circulatory System',
      title: 'The Heart',
      description: 'Heart domain',
      summary: ['Heart summary'],
      sourceTopics: ['Structure and Pumping Action of the Heart'],
      alignedObjectives: [],
      recommendedQuestionCount: 6,
      sections: [
        { title: 'Chambers and Valves' },
        { title: 'Cardiac Cycle' },
      ],
      bloomBreakdown: [
        {
          bloomLevel: 'Understand',
          questionCount: 6,
          formats: '6 MCQs',
          whatIsAssessed: 'Chambers',
          understandingProbed: 'Flow',
          sampleQuestions: ['Q1?'],
        },
      ],
      warnings: [],
    },
    {
      id: 'domain-2',
      stage: 'Practice',
      chapterTitle: 'The Circulatory System',
      title: 'The Blood Vessels',
      description: 'Vessels domain',
      summary: ['Vessels summary'],
      sourceTopics: ['Arteries, Veins, and Capillaries'],
      alignedObjectives: [],
      recommendedQuestionCount: 6,
      sections: [
        { title: 'Arteries and Veins' },
        { title: 'Capillaries' },
      ],
      bloomBreakdown: [
        {
          bloomLevel: 'Apply',
          questionCount: 6,
          formats: '6 MCQs',
          whatIsAssessed: 'Vessels',
          understandingProbed: 'Exchange',
          sampleQuestions: ['Q2?'],
        },
      ],
      warnings: [],
    },
  ];

  const feedbackSnap = api.buildRequestTargetSnapshot({
    stage: 'Practice',
    className: 'Grade 8',
    subjectName: 'Biology',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'The Circulatory System',
    targetId: CHAPTER_UUID,
    assessmentSourceStatus: {
      stage: 'Practice',
      hasExistingQuestions: false,
      existingQuestionCount: 0,
      requestedQuestionCount: { count: 12, scope: 'total' },
      hasPhase1Domains: true,
      phase1Completed: false,
      phase1FeedbackMode: 'edit',
      focusedDomainId: 'domain-2',
      focusedDomainTitle: 'The Blood Vessels',
      existingPhase1Domains: existingDomains,
      userPrompt: 'Increase Domain 2 to 20 questions',
    },
  });

  const singleDomainFeedbackReply =
    '<aura_assessment_phase1_domains>' +
    JSON.stringify({
      stage: 'Practice',
      chapterTitle: 'The Circulatory System',
      domains: [
        {
          ...existingDomains[1],
          recommendedQuestionCount: 20,
          bloomBreakdown: [
            {
              bloomLevel: 'Apply',
              questionCount: 20,
              formats: '20 MCQs',
              whatIsAssessed: 'Vessels in depth',
              understandingProbed: 'Exchange',
              sampleQuestions: ['Q2?'],
            },
          ],
        },
      ],
    }) +
    '</aura_assessment_phase1_domains><aura_action>{"intent":"conversation"}</aura_action>';

  const parsedFeedback = api.parseAnalyzedChatReply({
    rawReply: singleDomainFeedbackReply,
    userPrompt: 'Increase Domain 2 to 20 questions',
    snapshot: feedbackSnap,
  });
  assert.equal(parsedFeedback.assessmentPhase1Domains?.length, 2);
  assert.equal(parsedFeedback.assessmentPhase1Domains[0].id, 'domain-1');
  assert.equal(parsedFeedback.assessmentPhase1Domains[0].title, 'The Heart');
  assert.equal(parsedFeedback.assessmentPhase1Domains[0].recommendedQuestionCount, 6);
  assert.equal(parsedFeedback.assessmentPhase1Domains[1].id, 'domain-2');
  assert.equal(parsedFeedback.assessmentPhase1Domains[1].title, 'The Blood Vessels');
  assert.equal(parsedFeedback.assessmentPhase1Domains[1].recommendedQuestionCount, 20);

  // 3. reconcileReportWithDiff argument order (before, after, rawReport, stage, fallbackSummary)
  const beforeBank = [
    { id: 'q_domain_1_1', index_id: 1, type: 'Understand', question: 'Q1?', options: ['A', 'B', 'C', 'D'], correctAnswer: 0, explanation: 'Exp 1' },
  ];
  const afterBank = api.mergeDomainQuestionsIntoAssessmentBank(
    beforeBank,
    [{ id: 'q_new', type: 'Apply', question: 'Q2?', options: ['A', 'B', 'C', 'D'], correctAnswer: 1, explanation: 'Exp 2' }],
    'domain-2',
  );
  const reconciled = api.reconcileReportWithDiff(
    beforeBank,
    afterBank,
    { summary: ['Added Domain 2 Practice question.'], changes: [], warnings: [] },
    'Practice',
    'Fallback summary',
  );
  assert.equal(reconciled.summary[0], 'Added Domain 2 Practice question.');
  assert.ok(reconciled.changes.length >= 1);
  assert.ok(!JSON.stringify(reconciled).includes('undefined content'));

  // 4. Phase 4 Feedback Edit strictly preserves teacher-crafted Phase 3 topic titles
  const basePhase4 = {
    unitId: 'unit-1',
    unitTitle: 'Immunity',
    chapters: [
      {
        id: 'chapter-1',
        chapter: 'Immune Defenses',
        topics: [
          {
            id: 'topic-1-1',
            title: 'Teacher Custom Topic: How Vaccines Train Memory Cells',
            headers: [
              {
                id: 'bio:1',
                title: 'Vaccination',
                sourceType: 'textbook',
                content: 'Vaccines introduce harmless antigens so lymphocytes form memory cells.',
                comment: 'Generate questions testing immunological memory.',
              },
            ],
            plannedSegments: [{ id: 'seg-1', title: 'Antigen Exposure and Memory Cells', analysis: 'Core flow.' }],
          },
        ],
      },
    ],
    summary: ['Initial Phase 4'],
  };
  const editedPhase4 = api.mergeEditedPhase4Report(basePhase4, {
    unitId: 'unit-1',
    unitTitle: 'Immunity',
    chapters: [
      {
        id: 'chapter-1',
        chapter: 'Immune Defenses',
        topics: [
          {
            id: 'topic-1-1',
            title: 'Paraphrased By Model: Adaptive Immunity',
            headers: [
              {
                id: 'bio:1',
                title: 'Vaccination',
                sourceType: 'textbook',
                content: 'Vaccines introduce attenuated or subunit antigens so B and T lymphocytes form long-lived memory cells.',
                comment: 'Generate questions contrasting primary and secondary immune responses.',
              },
            ],
            plannedSegments: [{ id: 'seg-1', title: 'Antigen Exposure and Memory Cells', analysis: 'Updated.' }],
          },
        ],
      },
    ],
    summary: ['Updated Phase 4'],
  });
  assert.equal(
    editedPhase4.chapters[0].topics[0].title,
    'Teacher Custom Topic: How Vaccines Train Memory Cells',
    'Phase 4 Feedback Edit must never overwrite teacher-crafted Phase 3 topic titles',
  );

  // 5. detachAuraForgeWorkflowsFromChat increments revision cleanly and SQL contracts enforce 2-phase completion
  const detachedUpdates = [];
  const detachClient = {
    from(table) {
      assert.equal(table, 'AuraForge_PhaseWorkflows');
      let mode = '';
      let payload = null;
      const builder = {
        select() { mode = 'select'; return builder; },
        update(val) { mode = 'update'; payload = val; return builder; },
        eq(col, val) {
          if (mode === 'select') {
            return Promise.resolve({ data: [{ id: CHAPTER_UUID, revision: 4 }], error: null });
          }
          if (col === 'id') return builder;
          assert.equal(col, 'revision');
          assert.equal(val, 4);
          detachedUpdates.push(payload);
          return Promise.resolve({ data: null, error: null });
        },
      };
      return builder;
    },
  };
  await api.detachAuraForgeWorkflowsFromChat(detachClient, CHAT_UUID);
  assert.deepEqual(detachedUpdates, [{ chat_id: null, revision: 5 }]);

  const [sqlWf, sqlRep, sqlRpc, enginePageSrc] = await Promise.all([
    readFile('supabase/sql/AuraForge_Phases_SQL/01_AuraForge_PhaseWorkflows.sql', 'utf8'),
    readFile('supabase/sql/AuraForge_Phases_SQL/02_AuraForge_PhaseReports.sql', 'utf8'),
    readFile('supabase/sql/AuraForge_Phases_SQL/03_AuraForge_Phases_RPCs.sql', 'utf8'),
    readFile('src/app/components/EnginePage.tsx', 'utf8'),
  ]);
  assert.match(sqlWf, /old\.chat_id is not null and new\.chat_id is null and new\.revision = old\.revision/);
  assert.match(sqlRep, /stage in \('Practice', 'Quiz', 'Present'\) and phase between 1 and 2/);
  assert.match(sqlRpc, /when selected_row\.stage in \('Practice', 'Quiz', 'Present'\) then 2/);
  assert.match(
    enginePageSrc,
    /reconcileReportWithDiff\(\s*reqInput\.baseline\.value,\s*mergedBank,\s*rawOutput\.report,\s*stage,\s*action\.summary,\s*\)/,
  );
});

test('Practice and Quiz CollectionPanel render chapter NavCard with clear-contents button (enabled when populated, disabled when empty)', () => {
  const CH_UUID = '77777777-7777-4777-8777-777777777777';
  const ROW_UUID = '88888888-8888-4888-8888-888888888888';
  const sampleQ = {
    id: 'q-heart-1',
    type: 'Understand',
    question: 'Which chamber pumps oxygenated blood to the body?',
    imageUrl: '',
    options: ['Left ventricle', 'Right atrium', 'Right ventricle', 'Left atrium'],
    correctAnswer: 0,
    explanation: 'The thick-walled left ventricle pumps oxygenated blood into the aorta.',
  };
  assert.equal(api.hasQuestionChapterData([sampleQ], 0, 'Practice'), true);
  assert.equal(api.hasQuestionChapterData([], 0, 'Practice'), false);
  assert.equal(api.hasQuestionChapterData([], 15, 'Practice'), true);
  assert.equal(api.hasQuestionChapterData([], 0, 'Quiz'), false);

  for (const [mode, attr] of [
    ['Practice', 'data-engine-clear-practice'],
    ['Quiz', 'data-engine-clear-quiz'],
  ]) {
    const populatedHtml = api.renderToStaticMarkup(
      api.createElement(api.CollectionPanel, {
        data: {
          mode,
          units: [
            {
              id: 'u-1',
              title: 'Unit 1',
              chapters: [
                {
                  id: CH_UUID,
                  title: 'The Circulatory System',
                  rowId: ROW_UUID,
                  timelimit: mode === 'Practice' ? 20 : null,
                  resources: [],
                  questions: [sampleQ],
                  lessons: [],
                },
              ],
            },
          ],
        },
        subjectLabel: 'The Circulatory System',
        subjectName: 'Biology',
        tab: 'preview',
        onTab: () => {},
        onClose: () => {},
        onSaved: () => {},
      }),
    );
    assert.match(
      populatedHtml,
      new RegExp(`${attr}="${CH_UUID}"(?![^>]*\\sdisabled="")[^>]*><svg[^>]*>[\\s\\S]*?<\\/svg><\\/button>`),
      `Populated ${mode} chapter renders enabled icon-only Clear button on NavCard`,
    );

    const emptyHtml = api.renderToStaticMarkup(
      api.createElement(api.CollectionPanel, {
        data: {
          mode,
          units: [
            {
              id: 'u-1',
              title: 'Unit 1',
              chapters: [
                {
                  id: CH_UUID,
                  title: 'The Circulatory System',
                  rowId: ROW_UUID,
                  timelimit: 0,
                  resources: [],
                  questions: [],
                  lessons: [],
                },
              ],
            },
          ],
        },
        subjectLabel: 'The Circulatory System',
        subjectName: 'Biology',
        tab: 'preview',
        onTab: () => {},
        onClose: () => {},
        onSaved: () => {},
      }),
    );
    assert.match(
      emptyHtml,
      new RegExp(`${attr}="${CH_UUID}"[^>]*disabled=""`),
      `Empty ${mode} chapter renders disabled Clear button on NavCard`,
    );
  }
});
