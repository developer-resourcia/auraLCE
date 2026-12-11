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
      export { AuraMessageSenderProvider } from './src/app/components/engine/AuraMessageIdentity';
      export { AssessmentPhaseMessageBubble } from './src/app/components/engine/AssessmentPhaseMessageBubble';
      export { CollectionPanel, hasResourceData } from './src/app/components/engine/CollectionPanel';
      export { EngineInlineInputBubble } from './src/app/components/engine/EngineInlineInputBubble';
      export { OutlinePhaseApprovalBubble } from './src/app/components/engine/OutlinePhaseApprovalBubble';
      export {
        resourceBaseKnowledgeTodoReview,
        resourcePhase1ReportReview,
        resourcePhase2ReportReview,
        resourcePhase3ReportReview,
        resourcePhase3TodoReview,
      } from './src/app/components/engine/resourcePhaseReview';
      export { resolveReportFeedbackTarget } from './src/app/components/engine/outlineInputReport';
      export { buildUniversalStructuredMessageView } from './src/utils/structuredMessageBubble';
      export { parseOutlinePhaseApprovalMessage } from './src/utils/outlineApprovalBubble';
      export {
        ABIGAIL_PEDAGOGICAL_FOUNDATION_RULES,
        RESOURCE_BASE_KNOWLEDGE_STEPS,
        RESOURCE_BASE_KNOWLEDGE_BEHAVIOR_SPEC,
        RESOURCE_CARTRIDGE_SPECS,
        buildCartridgeSpecificResourceDirections,
        buildResourceBaseKnowledgeGenerationSpec,
        buildResourceBaseKnowledgeStepPrompt,
        buildResourcePhase1HandlerPrompt,
        compileResourceBaseKnowledgeFromTodoState,
        createInitialResourceBaseKnowledgeTodoState,
        detectResourceSurgicalTargetKind,
        extractResourceCartridgeFromText,
        formatChapterSourceForResource,
        formatResourceCartridgeLabel,
        inferExistingResourceCartridge,
        isResourceBaseKnowledgeTodoComplete,
        isSelfReferentialKeyWordDefinition,
        normalizeResourceCartridge,
        parseAndValidateResourceBaseKnowledgeStep,
        parseResourcePhase1Report,
        parseResourcePhase2Report,
        parseResourcePhase3Report,
        reconcileResourceBaseKnowledgeOutput,
        resolveResourcePhase1Route,
        resolveResourcePhase2Route,
        resolveResourcePhase3Route,
        buildCartridgePhase3BlueprintPrompt,
        buildResourcePhase3TopicStepPrompt,
        parseAndValidateResourcePhase3TopicStep,
        createInitialResourcePhase3TodoState,
        isResourcePhase3TodoComplete,
        compileResourcePhase3FromTodoState,
      } from './src/utils/ResourcePrompts/Framework/promptCatalogue';
      export {
        resourcePinGrid,
        toStoredStepAnnotations,
        sanitizeImageStepwiseTopicsForStorage,
      } from './src/utils/resourceStepImageComposite';
      export { newBaseKnowledgeResourceShell, toStrictResource } from './src/utils/resourceSchema';
      export { validateEngineJson } from './src/utils/engineValidation';
      export { validateGeneratedStageOutput } from './src/utils/engineOutputValidator';
      export {
        createBoundedExecutionLoopTransport,
        decomposeGenerationAction,
      } from './src/utils/engineExecutionLoop';
      export { buildResourceAnalysisPrompt } from './src/utils/stageAnalysisPrompts/resourcePrompt';
      export { getStageAnalysisPrompt } from './src/utils/stageAnalysisPrompts/index';
      export { getStageGenerationPrompt } from './src/utils/stageGenerationPrompts/index';
      export { buildResourceGenerationPrompt } from './src/utils/stageGenerationPrompts/resourceGenerationPrompt';
      export {
        applyIsolatedOutlineReportFeedbackUpdate,
        buildOutlineReportFeedbackInlinePrompt,
        buildRequestTargetSnapshot,
        parseAnalyzedChatReply,
      } from './src/utils/engineRequestHandler';
      export {
        MAX_GENERATION_PROMPT_CHARS,
        buildGenerationPromptFromAction,
      } from './src/utils/engineResponseHandler';
      export { toStoredMessages, fromStoredMessages } from './src/utils/engineChats';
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

const CHAPTER_UUID = '22222222-2222-4222-8222-222222222222';

test('Resource Phase 1 analyzes chapter content & recommends among 4 cartridges first, supports Review/Feedback, and opens the Cartridge + Language input bubble after approval', async () => {
  const engineSource = await readFile('src/app/components/EnginePage.tsx', 'utf8');
  assert.match(
    engineSource,
    /contentMode === 'Resource'\)\s*&&\s*outlinePhaseReview\s*\?/,
    'Clicking Resource Phase 1 or Phase 2 report cards must render EngineReviewView via outlinePhaseReview',
  );
  assert.match(
    engineSource,
    /combinedOutlineHistory\.filter\(m => \(contentMode === 'Outline' \|\| 'id' in m\)/,
    'Non-Outline stages must strip synthetic outlineWorkflowHistory rows from chat history',
  );
  assert.match(
    engineSource,
    /const executeResourceBaseKnowledgeGeneration = async[\s\S]*?setInlineOutlineProgressVisible\(true\)/,
    'Base Knowledge To-do execution suppresses duplicate bottom thinking bubble via setInlineOutlineProgressVisible(true)',
  );
  assert.match(
    engineSource,
    /data-engine-inspect-resource-bk-task=\{stepDesc\.key\}/,
    'Each Base Knowledge To-do task is clickable to inspect its generated content',
  );

  // 1. 4 Cartridge specs: Tree Stepwise, Image Stepwise, Concept Mapping, Legacy (+ backward-compat normalization)
  assert.deepEqual(
    api.RESOURCE_CARTRIDGE_SPECS.map(s => s.id),
    ['tree-stepwise', 'image-stepwise', 'concept-mapping', 'legacy'],
  );
  assert.equal(api.normalizeResourceCartridge('stepwise'), 'tree-stepwise');
  assert.equal(api.normalizeResourceCartridge('image-stepwise'), 'image-stepwise');
  assert.equal(api.extractResourceCartridgeFromText('Build a chapter resource for me'), null);
  assert.equal(
    api.extractResourceCartridgeFromText('Build this chapter resource using the Tree Stepwise Cartridge (Language: French (fr))'),
    'tree-stepwise',
  );
  assert.equal(
    api.extractResourceCartridgeFromText('Build this chapter resource using the Image Stepwise Cartridge (Language: Same as Content)'),
    'image-stepwise',
  );
  assert.equal(
    api.extractResourceCartridgeFromText('Build this chapter resource using the Concept Mapping Cartridge (Language: Same as Content)'),
    'concept-mapping',
  );
  assert.equal(
    api.extractResourceCartridgeFromText('Build this chapter resource using the Legacy Cartridge (Language: Spanish (es))'),
    'legacy',
  );

  // 2. Phase 1 sends full chapter curriculum source to AI for analysis & cartridge recommendation (NO upfront setup gate)
  const phase1Snapshot = api.buildRequestTargetSnapshot({
    stage: 'Resource',
    className: 'Grade 4',
    subjectName: 'RME',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'God as Creator',
    targetId: null,
    existingItemCount: 0,
    resourceSourceStatus: {
      chapterId: CHAPTER_UUID,
      chapterTitle: 'God as Creator',
      chapterDescription: 'Learners explore natural and human-made things and our duty to care for creation.',
      chapterObjectives: ['Distinguish natural things created by God from human-made items', 'Demonstrate stewardship of the environment'],
      chapterTopicsSource: [
        {
          topicNumber: 1,
          title: 'God and the Things He Created',
          segments: [
            {
              title: 'God as the Source of Natural Things',
              content: 'Rivers, mountains, plants, animals, and heavenly bodies are natural creations.',
              comment: 'Use concrete local nature examples.',
            },
          ],
        },
        {
          topicNumber: 2,
          title: 'Care for God’s Creation',
          segments: [
            {
              title: 'Stewardship in Daily Life',
              content: 'Planting trees, keeping water clean, and protecting animals show respect for creation.',
            },
          ],
        },
      ],
      chapterTopicTitles: ['God and the Things He Created', 'Care for God’s Creation'],
      hasPhase1Report: false,
      phase1Completed: false,
      userPrompt: 'Create a resource for this chapter',
    },
  });
  assert.equal(phase1Snapshot.targetReady, true, 'Resource stage is targetReady with selected Chapter even before a row exists');
  assert.equal(phase1Snapshot.targetId, CHAPTER_UUID);

  const p1SysPrompt = api.getStageAnalysisPrompt('Resource', phase1Snapshot);
  assert.match(p1SysPrompt, /Resource Phase 1 Blueprint Specification/);
  assert.match(p1SysPrompt, /<aura_resource_phase1_report>/);
  assert.match(p1SysPrompt, /God and the Things He Created/);
  assert.match(p1SysPrompt, /Care for God’s Creation/);
  assert.match(p1SysPrompt, /Tree Stepwise Cartridge/);
  assert.match(p1SysPrompt, /Image Stepwise Cartridge/);

  // 3. Parsing `<aura_resource_phase1_report>` blocks premature confirm_generation and builds the Phase 1 Blueprint report + bubble
  const llmPhase1Reply = [
    '<aura_message_bubble>',
    JSON.stringify({
      phase: 1,
      mode: 'phase1_report',
      status: 'awaiting_approval',
      heading: 'Phase 1: Chapter Resource Blueprint',
      subtitle: 'God as Creator',
      overview: 'This chapter explores God’s natural creations and learners’ responsibility to care for the environment, best served by the Image Stepwise Cartridge.',
      nextActionPrompt: 'Inspect the Phase 1 Resource Blueprint card below to review or approve.',
    }),
    '</aura_message_bubble>',
    '<aura_resource_phase1_report>',
    JSON.stringify({
      chapterId: CHAPTER_UUID,
      chapterTitle: 'God as Creator',
      chapterOverview: 'Grade 4 learners explore the natural world created by God, contrast natural creations with human-made objects, and practice concrete environmental stewardship.',
      learningObjectives: [
        'Identify natural creations in the sky, land, and water',
        'Explain practical ways children care for plants, animals, and water bodies',
      ],
      keyVocabulary: [
        { term: 'Creation', definition: 'Everything in nature brought into being by God.' },
        { term: 'Stewardship', definition: 'Taking responsible care of the environment.' },
      ],
      topics: [
        {
          topicNumber: 1,
          title: 'God and the Things He Created',
          summary: 'Introduces natural creations across earth, sky, water, plants, and animals.',
          keyConcepts: ['Natural vs human-made things', 'Sun, moon, stars, rivers, plants, and animals'],
          workedExampleOrActivityIdea: 'Visual step walkthrough sorting natural creations vs human-made tools.',
          suggestedCheckpointCount: 2,
        },
        {
          topicNumber: 2,
          title: 'Care for God’s Creation',
          summary: 'Shows daily actions that protect trees, rivers, and animals.',
          keyConcepts: ['Tree planting and clean water', 'Protecting animals and school surroundings'],
          workedExampleOrActivityIdea: 'Illustrated before-and-after community stewardship steps.',
          suggestedCheckpointCount: 3,
        },
      ],
      cartridgeRecommendation: {
        recommendedCartridge: 'image-stepwise',
        rationale: 'Grade 4 RME concepts about nature and environmental care are concrete and visual, making illustrated steps without abstract tree-line connections clearest for young learners.',
        stepwiseNotes: 'Use clean step illustrations with numbered exp_index callouts and zero parent_id connector lines.',
        evaluations: [
          { cartridge: 'image-stepwise', suitability: 'Recommended', reason: 'Visual nature scenes communicate creation and stewardship immediately without line connections.' },
          { cartridge: 'legacy', suitability: 'Alternative', reason: 'Works well if a pure reading study guide without illustrated worked steps is preferred.' },
          { cartridge: 'concept-mapping', suitability: 'Less Suited', reason: 'Pattern-slot syntax mapping is better suited to grammar or formula rules.' },
          { cartridge: 'tree-stepwise', suitability: 'Less Suited', reason: 'Row-to-row equation/text connector trees are unnecessary for Grade 4 moral & nature topics.' },
        ],
      },
      stepImageSuggestions: [
        {
          title: 'Natural Creations vs Human-Made Objects',
          topicTitle: 'God and the Things He Created',
          gridLayout: 'landscape',
          imagePrompt: 'Bright educational illustration contrasting a river, trees, birds, and sun on one side with a wooden chair, bicycle, and house on the other, no text.',
          referenceSpec: 'Helps learners distinguish natural creations from human-made items.',
        },
      ],
      assessmentPlan: {
        sectionCheckpointsSummary: '2 to 3 comprehension MCQs per section.',
        exercisePlan: '4 MCQs, 3 True/False, 3 Fill-in-the-blank, and 2 Open-ended questions.',
        assignmentPlan: '3 scenario-based stewardship reflection questions.',
      },
      summary: [
        'Covers 2 topics and 2 core vocabulary terms in God as Creator.',
        'Recommends Image Stepwise Cartridge for visual, non-tree-connected Grade 4 walkthroughs.',
      ],
      warnings: [],
    }),
    '</aura_resource_phase1_report>',
    '<aura_action>{"intent":"confirm_generation","summary":"Premature","refinedPrompt":"Premature"}</aura_action>',
  ].join('\n');

  const p1Parsed = api.parseAnalyzedChatReply({
    rawReply: llmPhase1Reply,
    userPrompt: 'Create a resource for this chapter',
    snapshot: phase1Snapshot,
  });
  assert.equal(p1Parsed.intent, 'conversation', 'Phase 1 blocks premature confirm_generation');
  assert.equal(p1Parsed.inlineInputPrompt, undefined, 'Cartridge + Language input bubble waits until AFTER Phase 1 approval');
  assert.ok(p1Parsed.resourcePhase1Report, 'Parses structured EngineResourcePhase1Report');
  assert.equal(p1Parsed.resourcePhase1Report.topics.length, 2);
  assert.deepEqual(
    p1Parsed.resourcePhase1Report.learningObjectives,
    [
      'Distinguish natural things created by God from human-made items',
      'Demonstrate stewardship of the environment',
    ],
    'Phase 1 report carries forward the Chapter’s approved Outline objectives directly',
  );
  assert.equal(p1Parsed.resourcePhase1Report.cartridgeRecommendation.recommendedCartridge, 'image-stepwise');
  assert.equal(p1Parsed.resourcePhase1Report.stepImageSuggestions.length, 1);

  // Structured Phase 1 chat bubble places Topics in Scope, Key Terms, Suggested Cartridge, and Section Checkpoints in STATS
  const p1BubbleView = api.buildUniversalStructuredMessageView(
    {
      id: 'm-res-1',
      text: p1Parsed.text,
      stage: 'Resource',
      resourcePhase1Report: p1Parsed.resourcePhase1Report,
    },
    { currentStage: 'Resource', chapterTitle: 'God as Creator' },
  );
  assert.equal(p1BubbleView.badge, 'Resource · Phase 1');
  assert.deepEqual(p1BubbleView.stats, [
    { label: 'Topics in Scope', value: '2' },
    { label: 'Key Terms', value: '2' },
    { label: 'Suggested Cartridge', value: 'Image Stepwise' },
    { label: 'Section Checkpoints', value: '5' },
  ]);
  const p1BubbleHtml = api.renderToStaticMarkup(
    api.createElement(api.AssessmentPhaseMessageBubble, { view: p1BubbleView }),
  );
  assert.match(p1BubbleHtml, /Topics in Scope/);
  assert.match(p1BubbleHtml, /Image Stepwise/);
  assert.match(p1BubbleHtml, /Topic 1:<\/span>\s*<span[^>]*>God and the Things He Created/);
  assert.match(p1BubbleHtml, /Topic 2:<\/span>\s*<span[^>]*>Care for God’s Creation/);

  // 4. Review Mode (`resourcePhase1ReportReview`) & Feedback (`phase: 'resource-1'`)
  const reviewSpec = api.resourcePhase1ReportReview(p1Parsed.resourcePhase1Report, {
    className: 'Grade 4',
    subjectName: 'RME',
  });
  assert.equal(reviewSpec.review.stage, 'Resource');
  assert.equal(reviewSpec.review.report.changes.length, 5); // Overview + Cartridge + 2 Topics + Assessment Plan
  assert.match(reviewSpec.review.report.changes[1].title, /Cartridge Suggestion: Image Stepwise Cartridge/);

  const fbTarget = {
    phase: 'resource-1',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'God as Creator',
    report: p1Parsed.resourcePhase1Report,
  };
  const fbPrompt = api.buildOutlineReportFeedbackInlinePrompt(fbTarget);
  assert.equal(fbPrompt.feedbackPhase, 'resource-1');
  const resolvedFb = api.resolveReportFeedbackTarget(fbPrompt, [
    { resourcePhase1Report: p1Parsed.resourcePhase1Report },
  ]);
  assert.equal(resolvedFb?.phase, 'resource-1');
  assert.equal(resolvedFb?.chapterId, CHAPTER_UUID);
  const updatedFb = api.applyIsolatedOutlineReportFeedbackUpdate(fbTarget, {
    resourcePhase1Report: {
      ...p1Parsed.resourcePhase1Report,
      cartridgeRecommendation: {
        ...p1Parsed.resourcePhase1Report.cartridgeRecommendation,
        recommendedCartridge: 'legacy',
      },
    },
  });
  assert.equal(updatedFb.resourcePhase1Report?.cartridgeRecommendation.recommendedCartridge, 'legacy');

  // 5. Approving Phase 1 directly opens Base Knowledge Generation Setup (and keeps backward-compat for legacy Phase 2 approval text)
  const directP1Approval = api.parseOutlinePhaseApprovalMessage(
    'Approved Resource Blueprint "God as Creator". Configure Base Knowledge Generation.',
  );
  assert.equal(directP1Approval?.phaseBadge, 'Resource · Phase 1 Approved');
  assert.equal(directP1Approval?.nextPhaseBadge, 'Generate · Base Knowledge');

  const approvalParsed = api.parseOutlinePhaseApprovalMessage(
    'Approved Resource Blueprint "God as Creator". Proceed to Phase 2: Base Knowledge Blueprint.',
  );
  assert.equal(approvalParsed?.phaseBadge, 'Resource · Phase 1 Approved');
  assert.equal(approvalParsed?.nextPhaseBadge, 'Phase 2 · Base Knowledge Blueprint');
  const approvalHtml = api.renderToStaticMarkup(
    api.createElement(api.OutlinePhaseApprovalBubble, { approval: approvalParsed }),
  );
  assert.match(approvalHtml, /Phase 2: Base Knowledge Blueprint/);

  const phase2Snapshot = api.buildRequestTargetSnapshot({
    stage: 'Resource',
    className: 'Grade 4',
    subjectName: 'RME',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'God as Creator',
    targetId: CHAPTER_UUID,
    resourceSourceStatus: {
      chapterId: CHAPTER_UUID,
      chapterTitle: 'God as Creator',
      hasPhase1Report: true,
      phase1Completed: true,
      existingPhase1Report: p1Parsed.resourcePhase1Report,
      hasPhase2Report: false,
      phase2Completed: false,
      userPrompt: 'Approved Resource Blueprint "God as Creator". Proceed to Phase 2: Base Knowledge Blueprint.',
    },
  });
  const p2SysPrompt = api.getStageAnalysisPrompt('Resource', phase2Snapshot);
  assert.match(p2SysPrompt, /Resource Phase 2 Blueprint Specification/);
  assert.match(p2SysPrompt, /<aura_resource_phase2_report>/);
  assert.match(p2SysPrompt, /ABIGAIL PEDAGOGICAL & SOURCE FIDELITY RULES/);
  assert.match(p2SysPrompt, /directly from the Chapter’s approved Outline `objectives`/);
  assert.match(p2SysPrompt, /True or False, Multiple Choice, and Fill-in-the-Blank/);
  assert.match(p2SysPrompt, /warm, inviting introductory summary paragraphs/);
  assert.match(p2SysPrompt, /NEVER include or repeat the target `word` inside its own definition/);

  const llmPhase2Reply = [
    '<aura_message_bubble>',
    JSON.stringify({
      phase: 2,
      mode: 'phase2_report',
      status: 'awaiting_approval',
      heading: 'Phase 2: Base Knowledge Blueprint',
      subtitle: 'God as Creator',
      overview: 'Maps God as Creator into Overview, Objectives, Introduction, 4 Key Words, and 3 self-check Assessment statements.',
      nextActionPrompt: 'Inspect the Phase 2 Base Knowledge Blueprint card below to review or approve.',
    }),
    '</aura_message_bubble>',
    '<aura_resource_phase2_report>',
    JSON.stringify({
      chapterId: CHAPTER_UUID,
      chapterTitle: 'God as Creator',
      description: 'Plans the 5 shared Base Knowledge sections for God as Creator.',
      recommendedMcqsPerSection: 2,
      overviewPlan: {
        summary: 'Summarizes God’s natural creations across sky, land, and water and our duty of care.',
        sourceMapping: 'Synthesizes Topic 1 and Topic 2 core narratives.',
        plannedPoints: ['Natural creations vs human-made items', 'Everyday environmental stewardship'],
        mcqFocus: '2 MCQs checking the chapter’s main theme.',
      },
      objectivesPlan: {
        summary: 'Lists the 2 measurable chapter learning objectives clearly.',
        sourceMapping: 'Aligned 1-to-1 with the chapter’s Outline objectives.',
        plannedPoints: ['Identify natural creations', 'Explain practical stewardship actions'],
        mcqFocus: '2 MCQs checking comprehension of the chapter goals.',
      },
      introductionPlan: {
        summary: 'Opens with a relatable morning walk observing trees, birds, and clean streams.',
        sourceMapping: 'Bridges learners’ daily surroundings into Topic 1.',
        plannedPoints: ['Observing nature around home and school', 'Asking how natural things came to be'],
        mcqFocus: '2 MCQs checking the introductory scenario.',
      },
      keyWordsPlan: {
        summary: 'Defines 4 core terms for both the Read glossary and the Key Words matching exercise.',
        sourceMapping: 'Core terms extracted across Topics 1 and 2.',
        plannedTerms: [
          { word: 'Creation', definition: 'All natural things brought into being by God.' },
          { word: 'Creator', definition: 'God as the Supreme Being who made the universe.' },
          { word: 'Stewardship', definition: 'Taking responsible care of nature and living things.' },
          { word: 'Environment', definition: 'The natural world of land, water, air, plants, and animals around us.' },
        ],
        mcqFocus: '2 MCQs testing word meanings in context.',
      },
      assessmentPlan: {
        summary: 'Translates the chapter objectives into 3 student-friendly first-person self-check statements.',
        toneNote: 'Encouraging first-person "I can..." reflection checklist.',
        plannedStatements: [
          'I can name natural things created by God on land, in water, and in the sky.',
          'I can tell the difference between natural creations and human-made objects.',
          'I can practice daily ways to care for plants, animals, and water bodies.',
        ],
      },
      summary: [
        'Plans Overview, Objectives, and Introduction with 2 MCQs per section.',
        'Defines 4 Key Words powering both Read and the Key Words matching game.',
        'Writes 3 first-person "I can..." Assessment reflection statements.',
      ],
      warnings: [],
    }),
    '</aura_resource_phase2_report>',
    '<aura_action>{"intent":"confirm_generation","summary":"Premature","refinedPrompt":"Premature"}</aura_action>',
  ].join('\n');

  const p2Parsed = api.parseAnalyzedChatReply({
    rawReply: llmPhase2Reply,
    userPrompt: 'Approved Resource Blueprint "God as Creator". Proceed to Phase 2: Base Knowledge Blueprint.',
    snapshot: phase2Snapshot,
  });
  assert.equal(p2Parsed.intent, 'conversation', 'Phase 2 blueprint blocks premature confirm_generation until approved');
  assert.ok(p2Parsed.resourcePhase2Report, 'Parses structured EngineResourcePhase2Report');
  assert.equal(p2Parsed.resourcePhase2Report.keyWordsPlan.plannedTerms.length, 4);
  assert.equal(p2Parsed.resourcePhase2Report.assessmentPlan.plannedStatements.length, 3);

  const p2BubbleView = api.buildUniversalStructuredMessageView(
    {
      id: 'm-res-p2',
      text: p2Parsed.text,
      stage: 'Resource',
      resourcePhase2Report: p2Parsed.resourcePhase2Report,
    },
    { currentStage: 'Resource', chapterTitle: 'God as Creator' },
  );
  assert.equal(p2BubbleView.badge, 'Resource · Phase 2');
  assert.deepEqual(p2BubbleView.stats, [
    { label: 'Base Sections', value: '5' },
    { label: 'Key Words', value: '4' },
    { label: 'Self-Checks', value: '3' },
    { label: 'MCQs / Section', value: '2' },
  ]);

  const p2ReviewSpec = api.resourcePhase2ReportReview(p2Parsed.resourcePhase2Report, {
    className: 'Grade 4',
    subjectName: 'RME',
  });
  assert.equal(p2ReviewSpec.review.report.changes.length, 5);
  assert.match(p2ReviewSpec.review.report.changes[3].title, /Key Words \+ MCQs & Matching Exercise/);
  assert.match(p2ReviewSpec.review.report.changes[4].title, /Assessment — Self-Check Reflection/);

  const fb2Target = {
    phase: 'resource-2',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'God as Creator',
    report: p2Parsed.resourcePhase2Report,
  };
  const fb2Prompt = api.buildOutlineReportFeedbackInlinePrompt(fb2Target);
  assert.equal(fb2Prompt.feedbackPhase, 'resource-2');
  assert.equal(
    api.resolveReportFeedbackTarget(fb2Prompt, [{ resourcePhase2Report: p2Parsed.resourcePhase2Report }])?.phase,
    'resource-2',
  );

  // 6. Approving Phase 2 opens `resource_base_knowledge_input` -> generates & validates Base Knowledge cleanly (other sections empty!)
  const baseInputHtml = api.renderToStaticMarkup(
    api.createElement(
      api.AuraMessageSenderProvider,
      { value: { kind: 'aura', name: 'Aura', seconds: 1, time: '10:02 AM' } },
      api.createElement(api.EngineInlineInputBubble, {
        prompt: {
          kind: 'resource_base_knowledge_input',
          chapterId: CHAPTER_UUID,
          chapterTitle: 'God as Creator',
          suggestedMcqsPerSection: 2,
          phase1Report: p1Parsed.resourcePhase1Report,
          phase2Report: p2Parsed.resourcePhase2Report,
          status: 'pending',
        },
        onOpenReport: () => {},
        onSubmit: () => {},
      }),
    ),
  );
  assert.match(baseInputHtml, /data-engine-inline-input-bubble="resource_base_knowledge_input"/);
  assert.match(baseInputHtml, /Checkpoints per Base Section/);
  assert.match(baseInputHtml, />Open Report</);

  const blankShell = api.newBaseKnowledgeResourceShell('God as Creator');
  assert.deepEqual(blankShell.step_by_step_understanding, []);
  const bkSpec = api.buildResourceBaseKnowledgeGenerationSpec(
    p1Parsed.resourcePhase1Report,
    p2Parsed.resourcePhase2Report,
    phase2Snapshot.resourceSourceStatus,
    2,
    'French (fr)',
  );
  assert.match(bkSpec.refinedPrompt, /French \(fr\)/);
  assert.match(bkSpec.refinedPrompt, /"step_by_step_understanding": \[\]/);
  assert.match(bkSpec.refinedPrompt, /EXACT BASE KNOWLEDGE SECTION BEHAVIORAL SPECIFICATION/);
  assert.equal(api.isSelfReferentialKeyWordDefinition('Money', 'Money is a medium of exchange.'), true);
  assert.equal(api.isSelfReferentialKeyWordDefinition('Stewardship', 'Taking responsible care of nature and living things.'), false);

  const sampleMcq = n => ({
    id: `res_mcq_${n}`,
    index_id: 1,
    question: `Question ${n} ?`,
    options: ['Option A', 'Option B', 'Option C', 'Option D'],
    correctAnswer: 0,
    explanation: 'English explanation of the correct answer.',
  });
  const rawGeneratedBaseAfter = {
    title: 'God as Creator',
    overview: {
      text: [
        'Dans ce chapitre, vous découvrirez les créations naturelles du ciel, de la terre et de l’eau. Vous apprendrez à distinguer les éléments naturels des objets fabriqués par les humains. Vous explorerez aussi les gestes responsables qui protègent notre environnement.',
      ],
      mcqs: [sampleMcq(1), sampleMcq(2)],
    },
    objectives: { text: ['Identifier les créations naturelles', 'Protéger la nature'], mcqs: [sampleMcq(3), sampleMcq(4)] },
    introduction: {
      text: [
        'Le monde naturel comprend tout ce que Dieu a créé sans intervention humaine. Le soleil, les rivières, les arbres et les animaux font partie de ces créations naturelles. Les maisons, les routes et les voitures sont au contraire fabriquées par les êtres humains à partir de matériaux naturels. Tout comme un jardinier distingue les plantes vivantes des outils en métal, nous pouvons observer ce qui vient directement de la nature autour de notre école.',
        'Prendre soin de la création est une responsabilité quotidienne pour chaque élève. Les plantes et les animaux ont besoin d’eau propre, d’air pur et d’un sol protégé pour vivre. Jeter des déchets dans les ruisseaux ou couper des arbres inutilement détruit ces milieux naturels. Prendre soin de notre environnement ressemble à entretenir sa propre maison chaque matin pour que chacun y vive en bonne santé.',
      ],
      mcqs: [sampleMcq(5), sampleMcq(6)],
    },
    key_words: {
      terms: [
        { id: 'kw_1', index_id: 1, word: 'Création', definition: 'Tout ce que Dieu a créé dans la nature.' },
        { id: 'kw_2', index_id: 2, word: 'Créateur', definition: 'Dieu qui a fait le ciel et la terre.' },
        { id: 'kw_3', index_id: 3, word: 'Intendance', definition: 'Prendre soin de la nature avec responsabilité.' },
        { id: 'kw_4', index_id: 4, word: 'Environnement', definition: 'Le monde naturel qui nous entoure.' },
      ],
      mcqs: [sampleMcq(7), sampleMcq(8)],
    },
    // Even if an LLM accidentally emits a stray placeholder topic/exercise, reconciler strips it when baseline was empty!
    step_by_step_understanding: [{ id: 'accidental', topic_heading: 'Stray', bullet_points: ['Stray'] }],
    exercise: { true_or_false: [{ id: 'tf1', question: 'Stray?', answer: 'True' }], multiple_choice: [], fill_in_the_blank: { word_bank: [], questions: [] }, open_ended: [] },
    assignment: { true_or_false: [], multiple_choice: [], fill_in_the_blank: { word_bank: [], questions: [] }, open_ended: [] },
    assessment: [
      'Je peux nommer les créations naturelles de Dieu.',
      'Je peux expliquer comment protéger les arbres, l’eau et les animaux.',
    ],
  };
  const reconciledBaseAfter = api.reconcileResourceBaseKnowledgeOutput(rawGeneratedBaseAfter, blankShell);
  assert.deepEqual(reconciledBaseAfter.step_by_step_understanding, [], 'step_by_step_understanding stays strictly empty after Base Knowledge generation');
  assert.deepEqual(reconciledBaseAfter.exercise.true_or_false, [], 'exercise stays strictly empty after Base Knowledge generation');
  assert.deepEqual(reconciledBaseAfter.assignment.multiple_choice, [], 'assignment stays strictly empty after Base Knowledge generation');

  api.validateEngineJson('Resource', reconciledBaseAfter, 'ai');
  const strictStoredBase = api.toStrictResource(reconciledBaseAfter);
  api.validateEngineJson('Resource', strictStoredBase, 'stored');

  const bkAction = {
    id: 'confirm-bk-1',
    stage: 'Resource',
    targetId: CHAPTER_UUID,
    targetLabel: 'Resource · God as Creator · Base Knowledge',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'God as Creator',
    summary: bkSpec.summary,
    refinedPrompt: bkSpec.refinedPrompt,
    model: 'gpt-5',
    parts: [],
    segments: [],
    proposal: {
      title: bkSpec.title,
      subtitle: bkSpec.subtitle,
      summary: bkSpec.summary,
      objective: 'Base Knowledge',
      breakdown: bkSpec.breakdown,
      approach: bkSpec.approach,
    },
    status: 'confirmed',
    resourceBaseKnowledgeMeta: {
      chapterId: CHAPTER_UUID,
      chapterTitle: 'God as Creator',
      phase1Report: p1Parsed.resourcePhase1Report,
      phase2Report: p2Parsed.resourcePhase2Report,
      mcqsPerSection: 2,
      contentLanguage: 'French (fr)',
    },
  };
  const bkPasses = api.decomposeGenerationAction('Resource', bkAction);
  assert.equal(bkPasses.length, 2, 'Base Knowledge decomposes into 2 fast bounded passes so gpt-5 never hits 120s timeout');
  assert.equal(bkPasses[0].index, 1);
  assert.equal(bkPasses[0].total, 2);
  assert.deepEqual(bkPasses[0].targetSections, ['overview', 'objectives', 'assessment']);
  assert.deepEqual(bkPasses[1].targetSections, ['introduction', 'key_words']);

  // End-to-end 2-pass execution loop check: Pass 1 populates overview + objectives + assessment; Pass 2 populates introduction + key_words; loop merges & validates all 5 cleanly!
  let transportCalls = 0;
  const loopTransport = api.createBoundedExecutionLoopTransport({
    basePrompt: bkSpec.refinedPrompt,
    action: bkAction,
    baseTransport: async () => {
      throw new Error('2-pass loop uses createPassTransport for Pass 1/2 and Pass 2/2');
    },
    createPassTransport: (passPrompt) => async () => {
      transportCalls += 1;
      if (transportCalls === 1) {
        assert.match(passPrompt, /Pass 1 of 2/);
        return {
          after: {
            ...blankShell,
            overview: reconciledBaseAfter.overview,
            objectives: reconciledBaseAfter.objectives,
            assessment: reconciledBaseAfter.assessment,
          },
          report: {
            summary: ['Generated Overview, Objectives & Assessment.'],
            changes: [{ title: 'Pass 1 Base Knowledge', description: 'Added overview, objectives, assessment.', reason: 'Foundation Pass 1.', action: 'updated', path: [] }],
            warnings: [],
          },
        };
      }
      assert.match(passPrompt, /Pass 2 of 2/);
      return {
        after: {
          ...blankShell,
          introduction: reconciledBaseAfter.introduction,
          key_words: reconciledBaseAfter.key_words,
        },
        report: {
          summary: ['Generated Introduction & Key Words.'],
          changes: [{ title: 'Pass 2 Base Knowledge', description: 'Added introduction and key_words.', reason: 'Foundation Pass 2.', action: 'updated', path: [] }],
          warnings: [],
        },
      };
    },
  });
  const loopResult = await loopTransport({
    proposalId: 'prop-bk-loop-1',
    targetId: CHAPTER_UUID,
    stage: 'Resource',
    chapter: 'God as Creator',
    context: { className: 'Grade 4', subject: 'RME', chapter: 'God as Creator', segments: [] },
    baseline: { revision: '1', value: blankShell },
    signal: new AbortController().signal,
  });
  assert.equal(transportCalls, 2);
  assert.equal(loopResult.after.overview.text.length, 1);
  assert.equal(loopResult.after.objectives.text.length, 2);
  assert.equal(loopResult.after.introduction.text.length, 2);
  assert.equal(loopResult.after.key_words.terms.length, 4);
  assert.equal(loopResult.after.assessment.length, 2);
  assert.deepEqual(loopResult.after.step_by_step_understanding, []);

  const validatedOut = api.validateGeneratedStageOutput({
    proposalId: 'prop-bk-1',
    targetId: CHAPTER_UUID,
    revision: '1',
    stage: 'Resource',
    chapter: CHAPTER_UUID,
    context: { className: 'Grade 4', subject: 'RME', chapter: 'God as Creator', segments: [] },
    before: blankShell,
    after: reconciledBaseAfter,
    report: {
      summary: ['Generated Base Knowledge sections.'],
      changes: [{ title: 'Generated Base Knowledge', description: 'Added 5 base sections.', reason: 'Foundation.', action: 'updated', path: [] }],
      warnings: [],
    },
    action: bkAction,
  });
  assert.equal(validatedOut.valid, true, `Base Knowledge output passes validateGeneratedStageOutput: ${validatedOut.issues?.join('; ') || ''}`);

  const invalidBaseMissingAssessment = api.validateGeneratedStageOutput({
    proposalId: 'prop-bk-2',
    targetId: CHAPTER_UUID,
    revision: '1',
    stage: 'Resource',
    chapter: CHAPTER_UUID,
    context: { className: 'Grade 4', subject: 'RME', chapter: 'God as Creator', segments: [] },
    before: blankShell,
    after: { ...reconciledBaseAfter, assessment: [] },
    report: {
      summary: ['Generated Base Knowledge sections.'],
      changes: [{ title: 'Generated Base Knowledge', description: 'Added base sections.', reason: 'Foundation.', action: 'updated', path: [] }],
      warnings: [],
    },
    action: bkAction,
  });
  assert.equal(invalidBaseMissingAssessment.valid, false, 'Step 4c rejects empty assessment[] during Base Knowledge generation');

  const invalidSelfRefKeyWord = api.validateGeneratedStageOutput({
    proposalId: 'prop-bk-3',
    targetId: CHAPTER_UUID,
    revision: '1',
    stage: 'Resource',
    chapter: CHAPTER_UUID,
    context: { className: 'Grade 4', subject: 'RME', chapter: 'God as Creator', segments: [] },
    before: blankShell,
    after: {
      ...reconciledBaseAfter,
      key_words: {
        ...reconciledBaseAfter.key_words,
        terms: [
          { id: 'kw_1', index_id: 1, word: 'Money', definition: 'Money is a medium of exchange.' },
          ...reconciledBaseAfter.key_words.terms.slice(1),
        ],
      },
    },
    report: {
      summary: ['Generated Base Knowledge sections.'],
      changes: [{ title: 'Generated Base Knowledge', description: 'Added base sections.', reason: 'Foundation.', action: 'updated', path: [] }],
      warnings: [],
    },
    action: bkAction,
  });
  assert.equal(invalidSelfRefKeyWord.valid, false, 'Step 4c rejects self-referential key_words definition ("Money is...")');

  // 6b. 5-Step Isolated Section Micro-Prompts + Per-Step Validation + 0ms Deterministic Compilation
  assert.equal(api.RESOURCE_BASE_KNOWLEDGE_STEPS.length, 5);
  const stepPromptInput = {
    className: 'Grade 4',
    subjectName: 'RME',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'God as Creator',
    mcqsPerSection: 2,
    contentLanguage: 'French (fr)',
    status: phase1Snapshot.resourceSourceStatus,
    orderedTopics: ['God and the Things He Created', 'Caring for Creation'],
    chapterObjectives: phase1Snapshot.resourceSourceStatus.chapterObjectives,
    targetKeyWordCount: 5,
    generatedKeyWords: ['Création', 'Créateur', 'Intendance', 'Environnement', 'Nature'],
    phase1Overview: p1Parsed.resourcePhase1Report.chapterOverview,
  };
  const overviewStepPrompt = api.buildResourceBaseKnowledgeStepPrompt('overview', stepPromptInput);
  const objectivesStepPrompt = api.buildResourceBaseKnowledgeStepPrompt('objectives', stepPromptInput);
  const introStepPrompt = api.buildResourceBaseKnowledgeStepPrompt('introduction', stepPromptInput);
  const keyWordsStepPrompt = api.buildResourceBaseKnowledgeStepPrompt('key_words', stepPromptInput);
  const assessmentStepPrompt = api.buildResourceBaseKnowledgeStepPrompt('assessment', stepPromptInput);

  // Strict prompt isolation: each step sends ONLY its own prompt + chapter content!
  assert.match(overviewStepPrompt, /<aura_bk_overview>/);
  assert.match(overviewStepPrompt, /Warm Welcome & What the Entire Chapter Is About/);
  assert.match(overviewStepPrompt, /5 essential key words/);
  assert.match(overviewStepPrompt, /Création, Créateur, Intendance, Environnement, Nature/);
  assert.match(
    overviewStepPrompt,
    /True or False[\s\S]*Multiple Choice[\s\S]*Fill-in-the-Blank/,
    'Overview prompt gives the exact Exercise & Assignment question formats for a concrete heads-up',
  );
  assert.doesNotMatch(
    overviewStepPrompt,
    /Open-Ended/,
    'Overview does not promise Open-Ended questions since Legacy & Concept Mapping cartridges disable open_ended',
  );
  assert.doesNotMatch(overviewStepPrompt, /<aura_bk_introduction>|<aura_bk_key_words>|Sentence D/);
  assert.match(objectivesStepPrompt, /<aura_bk_objectives>/);
  assert.match(objectivesStepPrompt, /AUTHORITATIVE CHAPTER OBJECTIVES FROM OUTLINE/);
  assert.match(objectivesStepPrompt, /Distinguish natural things created by God from human-made items/);
  assert.doesNotMatch(objectivesStepPrompt, /<aura_bk_overview>|<aura_bk_key_words>/);
  assert.match(introStepPrompt, /<aura_bk_introduction>/);
  assert.match(introStepPrompt, /WARM INTRODUCTORY SUMMARY WITH EXAMPLES & ANALOGIES/);
  assert.match(introStepPrompt, /Do NOT dump every fact, rule, formula, classification, or step-by-step detail/);
  assert.doesNotMatch(introStepPrompt, /<aura_bk_overview>|<aura_bk_key_words>/);
  assert.match(keyWordsStepPrompt, /<aura_bk_key_words>/);
  assert.match(keyWordsStepPrompt, /strictly 5 critical academic\/scientific vocabulary terms/);
  assert.doesNotMatch(keyWordsStepPrompt, /<aura_bk_overview>|<aura_bk_introduction>/);
  assert.match(assessmentStepPrompt, /<aura_bk_assessment>/);
  assert.match(assessmentStepPrompt, /"I can "/);
  assert.doesNotMatch(assessmentStepPrompt, /<aura_bk_overview>|<aura_bk_key_words>/);

  // Same-language / English Objectives deterministically lock verbatim to the Chapter's Outline objectives!
  const englishObjPrompt = api.buildResourceBaseKnowledgeStepPrompt('objectives', {
    ...stepPromptInput,
    contentLanguage: 'Same as Content',
  });
  assert.match(englishObjPrompt, /FETCH VERBATIM FROM CHAPTER OUTLINE RULE/);
  const lockedOutlineObjResult = api.parseAndValidateResourceBaseKnowledgeStep(
    'objectives',
    `<aura_bk_objectives>${JSON.stringify({
      text: ['AI paraphrased objective that should be ignored'],
      mcqs: reconciledBaseAfter.objectives.mcqs,
    })}</aura_bk_objectives>`,
    {
      mcqsPerSection: 2,
      contentLanguage: 'Same as Content',
      chapterObjectives: phase1Snapshot.resourceSourceStatus.chapterObjectives,
    },
  );
  assert.equal(lockedOutlineObjResult.valid, true);
  assert.deepEqual(
    lockedOutlineObjResult.value.text,
    [
      'Distinguish natural things created by God from human-made items',
      'Demonstrate stewardship of the environment',
    ],
    'Same-language Objectives step deterministically locks objectives.text verbatim to the Chapter Outline objectives',
  );

  // Exact targetKeyWordCount synchronization between Overview and Key Words
  assert.equal(
    api.parseAndValidateResourceBaseKnowledgeStep(
      'key_words',
      `<aura_bk_key_words>${JSON.stringify(reconciledBaseAfter.key_words)}</aura_bk_key_words>`,
      { mcqsPerSection: 2, contentLanguage: 'French (fr)', targetKeyWordCount: 5 },
    ).valid,
    false,
    'Rejects 4 terms when Overview promised strictly 5 key words',
  );

  for (const sp of [overviewStepPrompt, objectivesStepPrompt, introStepPrompt, keyWordsStepPrompt, assessmentStepPrompt]) {
    assert.ok(sp.length < 8500, `Each isolated step prompt stays compact (${sp.length} < 8500 chars)`);
  }

  const stepOpts = {
    mcqsPerSection: 2,
    contentLanguage: 'French (fr)',
    orderedTopics: stepPromptInput.orderedTopics,
  };
  const parsedOv = api.parseAndValidateResourceBaseKnowledgeStep(
    'overview',
    `<aura_bk_overview>${JSON.stringify(reconciledBaseAfter.overview)}</aura_bk_overview>`,
    stepOpts,
  );
  const parsedObj = api.parseAndValidateResourceBaseKnowledgeStep(
    'objectives',
    `<aura_bk_objectives>${JSON.stringify(reconciledBaseAfter.objectives)}</aura_bk_objectives>`,
    stepOpts,
  );
  const parsedIntro = api.parseAndValidateResourceBaseKnowledgeStep(
    'introduction',
    `<aura_bk_introduction>${JSON.stringify(reconciledBaseAfter.introduction)}</aura_bk_introduction>`,
    stepOpts,
  );
  const parsedKw = api.parseAndValidateResourceBaseKnowledgeStep(
    'key_words',
    `<aura_bk_key_words>${JSON.stringify(reconciledBaseAfter.key_words)}</aura_bk_key_words>`,
    stepOpts,
  );
  const parsedAss = api.parseAndValidateResourceBaseKnowledgeStep(
    'assessment',
    `<aura_bk_assessment>${JSON.stringify({ assessment: reconciledBaseAfter.assessment })}</aura_bk_assessment>`,
    stepOpts,
  );
  assert.equal(parsedOv.valid, true);
  assert.equal(parsedObj.valid, true);
  assert.equal(parsedIntro.valid, true);
  assert.equal(parsedKw.valid, true);
  assert.equal(parsedAss.valid, true);

  // Immediate per-step failure checks (self-referential key word & English prefix enforcement)
  assert.equal(
    api.parseAndValidateResourceBaseKnowledgeStep(
      'key_words',
      `<aura_bk_key_words>${JSON.stringify({
        terms: [
          { word: 'Money', definition: 'Money is a medium of exchange.' },
          { word: 'Trade', definition: 'Buying and selling goods.' },
          { word: 'Saving', definition: 'Keeping part of income for future needs.' },
        ],
        mcqs: reconciledBaseAfter.key_words.mcqs,
      })}</aura_bk_key_words>`,
      { mcqsPerSection: 2, contentLanguage: 'Same as Content' },
    ).valid,
    false,
  );
  assert.equal(
    api.parseAndValidateResourceBaseKnowledgeStep(
      'assessment',
      `<aura_bk_assessment>{"assessment":["Students know natural creations."]}</aura_bk_assessment>`,
      { mcqsPerSection: 2, contentLanguage: 'Same as Content' },
    ).valid,
    false,
  );

  // Assemble To-Do state & run 0ms deterministic compilation (`compileResourceBaseKnowledgeFromTodoState`)
  let todoState = api.createInitialResourceBaseKnowledgeTodoState({
    chapterId: CHAPTER_UUID,
    chapterTitle: 'God as Creator',
    mcqsPerSection: 2,
    contentLanguage: 'French (fr)',
    orderedTopics: stepPromptInput.orderedTopics,
    phase1Report: p1Parsed.resourcePhase1Report,
  });
  assert.equal(api.isResourceBaseKnowledgeTodoComplete(todoState), false);
  todoState = {
    ...todoState,
    status: 'completed',
    tasks: todoState.tasks.map(t => ({ ...t, status: 'completed', detail: 'Ready' })),
    sections: {
      overview: parsedOv.value,
      objectives: parsedObj.value,
      introduction: parsedIntro.value,
      key_words: parsedKw.value,
      assessment: parsedAss.value,
    },
  };
  assert.equal(api.isResourceBaseKnowledgeTodoComplete(todoState), true);

  // Per-task clickable inspection review (`resourceBaseKnowledgeTodoReview`)
  const focusedKwReview = api.resourceBaseKnowledgeTodoReview(
    todoState,
    { className: 'Grade 4', subjectName: 'RME' },
    'key_words',
  );
  assert.equal(focusedKwReview.review.report.changes.length, 1);
  assert.match(focusedKwReview.review.chapter, /Step 4: Generate Key Words & Matching Terms/);
  assert.match(focusedKwReview.review.report.changes[0].sections[0].items[0], /Création/);
  assert.match(focusedKwReview.review.report.changes[0].sections[1].items[0].items[0], /\[Correct\] A\./);

  const allStepsReview = api.resourceBaseKnowledgeTodoReview(
    todoState,
    { className: 'Grade 4', subjectName: 'RME' },
    null,
  );
  assert.equal(allStepsReview.review.report.changes.length, 5);
  assert.equal(allStepsReview.analysis.canApprove, true);

  const compiled = api.compileResourceBaseKnowledgeFromTodoState(todoState, blankShell);
  assert.deepEqual(compiled.after.step_by_step_understanding, []);
  assert.equal(compiled.after.key_words.terms.length, 4);
  assert.equal(compiled.after.assessment.length, 2);
  api.validateEngineJson('Resource', compiled.after, 'ai');
  api.validateEngineJson('Resource', api.toStrictResource(compiled.after), 'stored');

  // Prompt budget & zero-truncation invariants across large chapters
  const heavyTopics = Array.from({ length: 6 }, (_, i) => ({
    topicNumber: i + 1,
    title: `Topic ${i + 1}: Stewardship and Natural Balance`,
    headings: Array.from({ length: 3 }, (__, j) => ({
      title: `Heading ${j + 1}`,
      content: 'Content sentence. '.repeat(90),
      comment: 'Directive note. '.repeat(30),
    })),
    segments: Array.from({ length: 2 }, (__, j) => ({
      title: `Segment ${j + 1}`,
      content: 'Content sentence. '.repeat(90),
      comment: '',
    })),
  }));
  const cappedSource = api.formatChapterSourceForResource(
    { chapterId: CHAPTER_UUID, chapterTitle: 'God as Creator', chapterTopicsSource: heavyTopics },
    { maxChars: 4200 },
  );
  assert.ok(cappedSource.length <= 4200, `formatChapterSourceForResource strictly obeys maxChars (${cappedSource.length} <= 4200)`);

  const baseOnlyContract = api.getStageGenerationPrompt('Resource', { baseKnowledgeOnly: true });
  assert.ok(baseOnlyContract.length < 4500, `Base-knowledge static contract stays compact (${baseOnlyContract.length} < 4500)`);
  assert.doesNotMatch(baseOnlyContract, /Concept Mapping Cartridge/, 'Base-knowledge static contract omits cartridge schemas');

  const fullStep2BasePrompt = api.buildGenerationPromptFromAction(bkAction);
  assert.ok(fullStep2BasePrompt.length <= api.MAX_GENERATION_PROMPT_CHARS);
  assert.ok(
    !fullStep2BasePrompt.includes('… [truncated]'),
    'Base Knowledge Step 2 prompt fits comfortably with zero body truncation',
  );

  // 7. After Base Knowledge is approved & saved in Review Mode, the 4-cartridge `resource_setup` bubble opens next!
  const postApprovalPrompt = {
    kind: 'resource_setup',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'God as Creator',
    topicCount: 2,
    recommendedCartridge: 'image-stepwise',
    defaultCartridge: 'image-stepwise',
    resourceReport: p1Parsed.resourcePhase1Report,
    defaultLanguage: 'French (fr)',
    contentLanguage: 'French (fr)',
    status: 'pending',
  };
  const bubbleHtml = api.renderToStaticMarkup(
    api.createElement(
      api.AuraMessageSenderProvider,
      { value: { kind: 'aura', name: 'Aura', seconds: 2, time: '10:00 AM' } },
      api.createElement(api.EngineInlineInputBubble, {
        prompt: postApprovalPrompt,
        onOpenReport: () => {},
        onSubmit: () => {},
      }),
    ),
  );
  assert.match(bubbleHtml, /data-engine-inline-input-bubble="resource_setup"/);
  assert.match(bubbleHtml, /Resource · Required Response/);
  assert.match(bubbleHtml, /role="radiogroup" aria-label="Resource cartridge"/);
  assert.match(bubbleHtml, /data-engine-resource-cartridge-tree-stepwise="true"/);
  assert.match(bubbleHtml, /data-engine-resource-cartridge-image-stepwise="true"/);
  assert.match(bubbleHtml, /data-engine-resource-cartridge-concept-mapping="true"/);
  assert.match(bubbleHtml, /data-engine-resource-cartridge-legacy="true"/);
  assert.match(
    bubbleHtml,
    /Stepwise Textual and Equation Illustrations with hierarchical linkages, Explanations, and Guided Practice\./,
  );
  assert.match(
    bubbleHtml,
    /Stepwise Image Illustrations without hierarchical linkages, Explanations, and Guided Practice\./,
  );
  assert.match(
    bubbleHtml,
    /Stepwise Concept Map Illustrations, Explanations and Guided Practice\./,
  );
  assert.match(
    bubbleHtml,
    /Classic Study Notes without Stepwise Approach\./,
  );
  assert.match(bubbleHtml, /Content Language/);
  assert.match(bubbleHtml, />Open Report</, 'Post-approval resource_setup offers Open Report above Submit and Cancel');

  // 6. All 4 cartridges map cleanly to their exact schema & language rules
  for (const [cartridge, expectedMarker] of [
    ['tree-stepwise', 'TREE STEPWISE CARTRIDGE'],
    ['image-stepwise', 'IMAGE STEPWISE CARTRIDGE'],
    ['concept-mapping', 'CONCEPT MAPPING CARTRIDGE'],
    ['legacy', 'LEGACY CARTRIDGE'],
  ]) {
    const activeSnap = api.buildRequestTargetSnapshot({
      stage: 'Resource',
      className: 'Grade 4',
      subjectName: 'RME',
      chapterId: CHAPTER_UUID,
      chapterTitle: 'God as Creator',
      targetId: CHAPTER_UUID,
      resourceSourceStatus: {
        chapterId: CHAPTER_UUID,
        chapterTitle: 'God as Creator',
        selectedCartridge: cartridge,
        contentLanguage: 'French (fr)',
        hasPhase1Report: true,
        phase1Completed: true,
        hasPhase2Report: true,
        phase2Completed: true,
      },
    });
    const analysisPrompt = api.buildResourceAnalysisPrompt(activeSnap);
    assert.match(analysisPrompt, new RegExp(expectedMarker));
    assert.match(analysisPrompt, /French \(fr\)/);
    assert.match(analysisPrompt, /English/);
  }
  const genPrompt = api.buildResourceGenerationPrompt();
  assert.match(genPrompt, /Tree Stepwise Cartridge \(`tree-stepwise`\)/);
  assert.match(genPrompt, /Image Stepwise Cartridge \(`image-stepwise`\)/);
  assert.match(genPrompt, /Concept Mapping Cartridge \(`concept-mapping`\)/);
  assert.match(genPrompt, /Legacy Cartridge \(`legacy`\)/);

  // 7. Surgical targets & storage round-trip
  assert.equal(api.detectResourceSurgicalTargetKind('Update the overview to add an example', true), 'overview');
  assert.equal(api.detectResourceSurgicalTargetKind('Fix question 2 in the exercise section', true), 'exercise');
  assert.equal(api.detectResourceSurgicalTargetKind('Add 2 terms to key words', true), 'key_words');
  assert.equal(api.detectResourceSurgicalTargetKind('Refine the worked example in topic 1', true), 'step_by_step_understanding');
  assert.equal(api.detectResourceSurgicalTargetKind('Create a full resource for this chapter', true), null);

  const stored = api.toStoredMessages(
    [
      {
        id: 'a-res-p1',
        role: 'assistant',
        text: p1Parsed.text,
        resourcePhase1Report: p1Parsed.resourcePhase1Report,
      },
      {
        id: 'a-res-p2',
        role: 'assistant',
        text: p2Parsed.text,
        resourcePhase2Report: p2Parsed.resourcePhase2Report,
      },
      {
        id: 'a-res-todo',
        role: 'assistant',
        text: '',
        resourceBaseKnowledgeTodo: {
          ...todoState,
          status: 'running',
          tasks: todoState.tasks.map((t, i) =>
            i === 2 ? { ...t, status: 'running' } : t,
          ),
        },
      },
      {
        id: 'a-res-setup',
        role: 'assistant',
        text: '',
        inlineInputPrompt: {
          ...postApprovalPrompt,
          selectedCartridge: 'image-stepwise',
          contentLanguage: 'French (fr)',
          status: 'submitted',
          submittedSummary: 'Image Stepwise Cartridge, French (fr)',
        },
      },
    ],
    'Resource',
  );
  const restored = api.fromStoredMessages(stored);
  assert.equal(restored[0].resourcePhase1Report?.chapterTitle, 'God as Creator');
  assert.equal(restored[0].resourcePhase1Report?.cartridgeRecommendation.recommendedCartridge, 'image-stepwise');
  assert.equal(restored[1].resourcePhase2Report?.keyWordsPlan.plannedTerms.length, 4);
  assert.equal(restored[2].resourceBaseKnowledgeTodo?.status, 'paused', 'Interrupted running To-Do converts cleanly to paused on reload');
  assert.equal(restored[2].resourceBaseKnowledgeTodo?.tasks[2].status, 'paused');
  assert.equal(restored[3].inlineInputPrompt?.kind, 'resource_setup');
  assert.equal(restored[3].inlineInputPrompt?.selectedCartridge, 'image-stepwise');
  assert.equal(restored[3].inlineInputPrompt?.contentLanguage, 'French (fr)');
  assert.equal(restored[3].inlineInputPrompt?.submittedSummary, 'Image Stepwise Cartridge, French (fr)');
});

test('Resource Phase 3 (step_by_step_understanding only) runs isolated per-Cartridge Blueprints & per-Topic To-Do compilation across all 4 Cartridges', () => {
  const CHAPTER_UUID = '44444444-4444-4444-8444-444444444444';
  const topicsSource = [
    {
      topicNumber: 1,
      title: 'Adding Ones with Regrouping',
      headings: [
        {
          title: 'Ones Column Sum',
          content: 'Add the ones digits first. Whenever the ones sum is 10 or more, write the ones digit and carry 1 ten to the tens column.',
          comment: 'Use place-value blocks or bundled sticks as an analogy.',
        },
      ],
      segments: [],
    },
    {
      topicNumber: 2,
      title: 'Adding Tens Including the Carried Ten',
      headings: [
        {
          title: 'Tens Column Completion',
          content: 'Add the carried 1 ten together with both tens digits to obtain the final two-digit or three-digit sum.',
          comment: 'Remind learners never to forget the carried ten written above the tens column.',
        },
      ],
      segments: [],
    },
  ];

  // 1. Verify strict per-Cartridge & per-Topic prompt isolation (zero cross-cartridge or cross-topic bloat!)
  const treeTopic1Prompt = api.buildResourcePhase3TopicStepPrompt({
    cartridge: 'tree-stepwise',
    className: 'Basic 3',
    subjectName: 'Mathematics',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'Two-Digit Addition',
    contentLanguage: 'English',
    topicNumber: 1,
    topicTitle: topicsSource[0].title,
    topicSource: topicsSource[0],
    questionsPerTopic: 2,
  });
  assert.match(treeTopic1Prompt, /Adding Ones with Regrouping/);
  assert.doesNotMatch(
    treeTopic1Prompt,
    /Adding Tens Including the Carried Ten|never to forget the carried ten/,
    'Topic 1 prompt must NOT leak Topic 2 content or directives',
  );
  assert.match(treeTopic1Prompt, /parent_id/);
  assert.doesNotMatch(treeTopic1Prompt, /concept_map|imageRecommendation/);

  const cmTopic1Prompt = api.buildResourcePhase3TopicStepPrompt({
    cartridge: 'concept-mapping',
    className: 'Basic 3',
    subjectName: 'Mathematics',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'Two-Digit Addition',
    contentLanguage: 'English',
    topicNumber: 1,
    topicTitle: topicsSource[0].title,
    topicSource: topicsSource[0],
    questionsPerTopic: 2,
  });
  assert.match(cmTopic1Prompt, /concept_map/);
  assert.match(cmTopic1Prompt, /DO NOT include `"bullet_points"`/i);
  assert.doesNotMatch(cmTopic1Prompt, /parent_id/);

  const legacyTopic1Prompt = api.buildResourcePhase3TopicStepPrompt({
    cartridge: 'legacy',
    className: 'Basic 3',
    subjectName: 'Mathematics',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'Two-Digit Addition',
    contentLanguage: 'English',
    topicNumber: 1,
    topicTitle: topicsSource[0].title,
    topicSource: topicsSource[0],
    questionsPerTopic: 2,
  });
  assert.match(legacyTopic1Prompt, /bullet_points/);
  assert.match(legacyTopic1Prompt, /OMIT `explanation_points`, `example`, `concept_map`, and `guided_practice`/);
  assert.doesNotMatch(legacyTopic1Prompt, /parent_id|row_index/);

  // 2. Track A: Legacy Phase 3 Blueprint + Feedback + Topic To-Do + Legacy Image Reconciliation
  const legacyP3Reply = `<aura_message_bubble>
{
  "phase": 3,
  "mode": "phase3_report",
  "status": "awaiting_approval",
  "heading": "Phase 3: Legacy Blueprint",
  "subtitle": "Two-Digit Addition",
  "overview": "Plans classic study guide paragraphs, visual illustrations, and checkpoints across both addition topics.",
  "nextActionPrompt": "Click the Phase 3 Blueprint card below to inspect in Review Mode."
}
</aura_message_bubble>
<aura_resource_phase3_report>
{
  "chapterId": "${CHAPTER_UUID}",
  "chapterTitle": "Two-Digit Addition",
  "selectedCartridge": "legacy",
  "recommendedQuestionsPerTopic": 2,
  "overview": "Unpacks ones-column regrouping and tens-column completion into structured 4-sentence paragraphs.",
  "topicPlans": [
    {
      "topicNumber": 1,
      "topicTitle": "Adding Ones with Regrouping",
      "skillOrFocus": "Regroup 10 ones into 1 carried ten.",
      "approachSummary": "Two 4-sentence teachable-fact paragraphs using bundled sticks.",
      "plannedStepsOrBullets": ["Summing ones digits", "Bundling 10 ones into 1 ten"],
      "imageRecommendation": {
        "title": "Bundling Ten Ones Sticks",
        "orientation": "landscape",
        "imagePrompt": "Clean educational illustration showing 12 wooden counting sticks grouped into 1 bundle of ten and 2 loose sticks on a white desk with zero text.",
        "description": "Visualizes why 12 ones become 1 carried ten and 2 ones."
      }
    },
    {
      "topicNumber": 2,
      "topicTitle": "Adding Tens Including the Carried Ten",
      "skillOrFocus": "Combine the carried ten with both tens digits.",
      "approachSummary": "Two 4-sentence paragraphs demonstrating tens-column completion.",
      "plannedStepsOrBullets": ["Including the carried ten", "Checking the final sum"],
      "imageRecommendation": {
        "title": "Place Value Tens Bundles",
        "orientation": "landscape",
        "imagePrompt": "Clean educational illustration of tens bundles combined in a place-value tray with zero embedded text.",
        "description": "Shows the carried ten joining the tens column."
      }
    }
  ],
  "summary": ["Plans 2 Legacy topics.", "Includes per-topic zero-text illustration prompts."],
  "warnings": []
}
</aura_resource_phase3_report>
<aura_action>{"intent":"conversation"}</aura_action>`;

  const legacySnap = api.buildRequestTargetSnapshot({
    stage: 'Resource',
    className: 'Basic 3',
    subjectName: 'Mathematics',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'Two-Digit Addition',
    targetId: CHAPTER_UUID,
    resourceSourceStatus: {
      chapterId: CHAPTER_UUID,
      chapterTitle: 'Two-Digit Addition',
      selectedCartridge: 'legacy',
      contentLanguage: 'English',
      hasPhase1Report: true,
      phase1Completed: true,
      hasPhase2Report: true,
      phase2Completed: true,
    },
  });
  const parsedLegacyP3 = api.parseAnalyzedChatReply({
    rawReply: legacyP3Reply,
    userPrompt: 'Build this chapter resource using the Legacy Cartridge (Language: English)',
    snapshot: legacySnap,
    model: 'gemini-2.5-pro',
  });
  assert.ok(parsedLegacyP3.resourcePhase3Report, 'Parses <aura_resource_phase3_report>');
  assert.equal(parsedLegacyP3.resourcePhase3Report.selectedCartridge, 'legacy');
  assert.equal(parsedLegacyP3.resourcePhase3Report.topicPlans.length, 2);
  assert.equal(
    parsedLegacyP3.resourcePhase3Report.topicPlans[0].imageRecommendation?.title,
    'Bundling Ten Ones Sticks',
  );

  const p3Review = api.resourcePhase3ReportReview(parsedLegacyP3.resourcePhase3Report, {
    className: 'Basic 3',
    subjectName: 'Mathematics',
  });
  assert.equal(p3Review.review.report.changes.length, 2);
  assert.match(JSON.stringify(p3Review.review.report.changes[0]), /Bundling Ten Ones Sticks/);

  // Phase 3 feedback wiring ('resource-3')
  const p3FeedbackTarget = {
    phase: 'resource-3',
    chapterId: CHAPTER_UUID,
    chapterTitle: 'Two-Digit Addition',
    report: parsedLegacyP3.resourcePhase3Report,
  };
  const p3FeedbackInline = api.buildOutlineReportFeedbackInlinePrompt(p3FeedbackTarget);
  assert.equal(p3FeedbackInline.feedbackPhase, 'resource-3');
  const resolvedP3Target = api.resolveReportFeedbackTarget(p3FeedbackInline, [
    { resourcePhase3Report: parsedLegacyP3.resourcePhase3Report },
  ]);
  assert.equal(resolvedP3Target?.phase, 'resource-3');
  assert.equal(resolvedP3Target?.report.chapterTitle, 'Two-Digit Addition');

  // Validate Legacy Topic 1 & Topic 2 + compile onto saved Base Knowledge (preserving Base Knowledge & empty Exercise/Assignment!)
  const legacyT1Valid = api.parseAndValidateResourcePhase3TopicStep(
    `<aura_sbs_topic>${JSON.stringify({
      topic: 'Adding Ones with Regrouping',
      bullet_points: [
        'Adding the ones column is always the first step in two-digit addition. When the ones digits add up to 10 or more, ten single ones must be regrouped into 1 ten. You write the remaining ones digit in the ones answer space and carry 1 ten above the tens column. Bundling ten loose counting sticks with a rubber band works the exact same way.',
        'Writing the carried 1 clearly above the tens column keeps every place value accurate. Learners can verify the ones sum before moving left to the tens column. Skipping the carry causes the total to be ten less than the true sum. Just like exchanging ten 1-cedi coins for one 10-cedi note, the total value stays unchanged.',
      ],
      mcqs: [
        {
          question: 'In 47 + 25, what happens after adding 7 ones and 5 ones to get 12 ones?',
          options: ['Write 2 in the ones place and carry 1 ten', 'Write 12 in the ones place', 'Write 1 in the ones place and carry 2 tens', 'Ignore the 2 ones'],
          correctAnswer: 0,
          explanation: '12 ones equal 1 ten and 2 ones, so write 2 in the ones column and carry 1 ten.',
        },
        {
          question: 'Why do we regroup when the ones column sum reaches 10 or more?',
          options: ['A single place-value column holds digits 0 to 9 only', 'Tens are smaller than ones', 'Addition always starts from the left', 'The ones digit disappears'],
          correctAnswer: 0,
          explanation: 'Each base-ten place holds at most 9 before regrouping 10 into 1 of the next higher place.',
        },
      ],
    })}</aura_sbs_topic>`,
    {
      cartridge: 'legacy',
      topicNumber: 1,
      topicTitle: 'Adding Ones with Regrouping',
      questionsPerTopic: 2,
      contentLanguage: 'English',
      legacyImageUrl: 'https://pub-aura.r2.dev/Resource/Images/sticks-bundle.png',
    },
  );
  assert.equal(legacyT1Valid.valid, true);
  assert.equal(
    legacyT1Valid.topicObject.imageUrl,
    'https://pub-aura.r2.dev/Resource/Images/sticks-bundle.png',
    'Uploaded Legacy topic illustration reconciles into step_by_step_understanding[i].imageUrl',
  );

  const legacyT2Valid = api.parseAndValidateResourcePhase3TopicStep(
    `<aura_sbs_topic>${JSON.stringify({
      topic: 'Adding Tens Including the Carried Ten',
      bullet_points: [
        'Once the ones column is complete, add all digits in the tens column including any carried ten. In 47 + 25, adding the carried 1 ten to 4 tens and 2 tens gives 7 tens in total. Placing 7 in the tens place alongside 2 ones produces the complete sum 72. Counting an extra bag of ten oranges together with your existing bags follows this exact rule.',
        'Checking whether a ten was carried prevents the most common place-value mistake in column addition. Comparing your answer against a quick estimate confirms whether the tens digit makes sense. Since 47 is close to 50 and 25 is close to 25, 72 is a reasonable result. A shopkeeper tallying ten-packs and single items uses this same check.',
      ],
      mcqs: [
        {
          question: 'In 47 + 25, how many tens do you get after including the carried 1 ten?',
          options: ['7 tens', '6 tens', '5 tens', '8 tens'],
          correctAnswer: 0,
          explanation: '1 carried ten + 4 tens + 2 tens = 7 tens.',
        },
        {
          question: 'What is the complete sum of 47 + 25?',
          options: ['72', '62', '712', '82'],
          correctAnswer: 0,
          explanation: '7 tens and 2 ones make 72.',
        },
      ],
    })}</aura_sbs_topic>`,
    {
      cartridge: 'legacy',
      topicNumber: 2,
      topicTitle: 'Adding Tens Including the Carried Ten',
      questionsPerTopic: 2,
      contentLanguage: 'English',
    },
  );
  assert.equal(legacyT2Valid.valid, true);

  const savedBaseKnowledgeBaseline = {
    title: 'Two-Digit Addition',
    overview: {
      text: ['This chapter introduces two-digit column addition with regrouping across ones and tens. Learners add ones first, regroup ten ones into one carried ten, and combine tens accurately.'],
      mcqs: [],
    },
    objectives: {
      text: [
        'You will be able to regroup ten ones into one carried ten when adding the ones column.',
        'You will be able to add the tens column including the carried ten to find the complete sum.',
      ],
      mcqs: [],
    },
    introduction: {
      text: ['Adding multi-digit numbers accurately helps us combine quantities in everyday life.'],
      mcqs: [],
    },
    key_words: {
      terms: [{ id: 'kw-1', index_id: 1, word: 'Regrouping', definition: 'Trading ten units in one place-value column for one unit in the next column to the left.' }],
      mcqs: [],
    },
    step_by_step_understanding: [],
    exercise: { true_or_false: [], multiple_choice: [], fill_in_the_blank: { word_bank: [], questions: [] }, open_ended: [] },
    assignment: { true_or_false: [], multiple_choice: [], fill_in_the_blank: { word_bank: [], questions: [] }, open_ended: [] },
    assessment: [
      'I can regroup ten ones into one carried ten.',
      'I can add the carried ten with the tens digits.',
    ],
  };

  let p3Todo = api.createInitialResourcePhase3TodoState({
    chapterId: CHAPTER_UUID,
    chapterTitle: 'Two-Digit Addition',
    selectedCartridge: 'legacy',
    contentLanguage: 'English',
    questionsPerTopic: 2,
    phase3Report: parsedLegacyP3.resourcePhase3Report,
  });
  assert.equal(api.isResourcePhase3TodoComplete(p3Todo), false);
  p3Todo = {
    ...p3Todo,
    status: 'completed',
    generatedTopics: {
      1: legacyT1Valid.topicObject,
      2: legacyT2Valid.topicObject,
    },
    tasks: p3Todo.tasks.map(t => ({ ...t, status: 'completed', detail: '2 paragraphs · 2 MCQs ready' })),
  };
  assert.equal(api.isResourcePhase3TodoComplete(p3Todo), true);

  const focusedT1Review = api.resourcePhase3TodoReview(
    p3Todo,
    { className: 'Basic 3', subjectName: 'Mathematics' },
    1,
  );
  assert.equal(focusedT1Review.review.report.changes.length, 1);
  assert.match(focusedT1Review.review.chapter, /Topic 1: Adding Ones with Regrouping/);
  assert.equal(focusedT1Review.analysis.canApprove, true);

  const compiledLegacy = api.compileResourcePhase3FromTodoState(p3Todo, savedBaseKnowledgeBaseline);
  assert.equal(compiledLegacy.after.overview.text[0], savedBaseKnowledgeBaseline.overview.text[0], 'Base Knowledge overview preserved');
  assert.equal(compiledLegacy.after.key_words.terms[0].word, 'Regrouping', 'Base Knowledge key_words preserved');
  assert.equal(compiledLegacy.after.assessment.length, 2, 'Base Knowledge assessment preserved');
  assert.equal(compiledLegacy.after.step_by_step_understanding.length, 2, 'Phase 3 populates step_by_step_understanding');
  assert.equal(compiledLegacy.after.step_by_step_understanding[0].imageUrl, 'https://pub-aura.r2.dev/Resource/Images/sticks-bundle.png');
  assert.equal(compiledLegacy.after.exercise.multiple_choice.length, 0, 'Exercise stays untouched for Phase 4');
  assert.equal(compiledLegacy.after.assignment.multiple_choice.length, 0, 'Assignment stays untouched for Phase 4');
  assert.doesNotThrow(() => api.validateEngineJson('Resource', compiledLegacy.after, 'ai'));

  // 3. Track B: Image Stepwise locks Starting Problem + R2 image URLs + Pin annotations & enforces 1..P follow_this count!
  const imageTopicInput = {
    topicNumber: 1,
    topicTitle: 'Adding Ones with Regrouping',
    problemFormat: 'equation',
    problemContent: '47 + 25',
    stepImages: [
      {
        id: 'simg-1',
        name: 'ones-step.png',
        fileUrl: 'https://pub-aura.r2.dev/Resource/Images/ones-step.png',
        orientation: 'landscape',
        pins: [
          { exp_index: 1, col: 28, row: 18, cols: 40, rows: 28 },
          { exp_index: 2, col: 16, row: 6, cols: 40, rows: 28 },
        ],
      },
    ],
  };
  const storedPins = api.toStoredStepAnnotations(imageTopicInput.stepImages[0].pins);
  assert.deepEqual(storedPins[0], {
    position: { col: 28, row: 18 },
    reference: { cols: 40, rows: 28 },
    exp_index: 1,
  });

  // Rejects when follow_this count (1) does not match placed pins count (2)
  const imgSwPinMismatch = api.parseAndValidateResourcePhase3TopicStep(
    `<aura_sbs_topic>${JSON.stringify({
      topic: 'Adding Ones with Regrouping',
      explanation_points: ['Add ones first and carry 1 ten when the sum is 10 or more.'],
      example: [
        {
          problem: { format: 'text', content: 'AI tried changing problem' },
          steps: [
            {
              step_number: 1,
              title: 'Add the Ones Column',
              understand_this: 'Add 7 and 5 in the ones column.',
              follow_this: [{ exp_index: 1, text: 'Only one explanation for two pins.' }],
            },
          ],
          summary: { intro: 'Summary:', summary_points: ['Add ones and carry.'] },
          final_answer: '72',
        },
      ],
      guided_practice: [
        {
          problem: { format: 'equation', content: '38 + 26' },
          comment: 'Apply the same method.',
          steps: [
            {
              step_number: 1,
              title: 'Add Ones',
              explanation: [{ exp_index: 1, text: '8 + 6 = 14.' }],
              user_interaction: {
                question: 'What digit do you write in the ones place for 38 + 26?',
                options: ['4', '14', '1', '6'],
                correctAnswer: 0,
                explanation: '14 ones = 1 ten and 4 ones.',
              },
              result: { highlighted_target: '4 in ones, carry 1', comment: 'Correct!' },
              check_your_understanding: [],
            },
          ],
          final_answer: '64',
        },
      ],
      mcqs: [
        {
          question: 'In 47 + 25, what is 7 + 5?',
          options: ['12', '11', '13', '10'],
          correctAnswer: 0,
          explanation: '7 + 5 = 12.',
        },
      ],
    })}</aura_sbs_topic>`,
    {
      cartridge: 'image-stepwise',
      topicNumber: 1,
      topicTitle: 'Adding Ones with Regrouping',
      questionsPerTopic: 1,
      contentLanguage: 'English',
      imageTopic: imageTopicInput,
    },
  );
  assert.equal(imgSwPinMismatch.valid, false, 'Rejects follow_this length mismatch against teacher pins');
  assert.match(imgSwPinMismatch.issues[0], /2 numbered pin\(s\)/);

  // Succeeds when follow_this matches pins 1..2 and locks teacher problem + R2 image + pin annotations!
  const imgSwValid = api.parseAndValidateResourcePhase3TopicStep(
    `<aura_sbs_topic>${JSON.stringify({
      topic: 'Adding Ones with Regrouping',
      explanation_points: ['Add the ones column first; regroup 10 ones as 1 carried ten.'],
      example: [
        {
          problem: { format: 'text', content: 'Ignored because teacher problem wins' },
          steps: [
            {
              step_number: 1,
              title: 'Add Ones and Regroup',
              understand_this: 'Sum 7 ones and 5 ones, then regroup 12 ones.',
              follow_this: [
                { exp_index: 1, text: 'Add 7 + 5 = 12 in the ones column and write 2 in the ones place.' },
                { exp_index: 2, text: 'Carry the 1 ten to the top of the tens column.' },
              ],
              know_this: ['12 ones = 1 ten + 2 ones.'],
              remember_this: ['Never write a two-digit number in a single column.'],
            },
          ],
          summary: { intro: 'Steps:', summary_points: ['Write 2 ones and carry 1 ten.'] },
          final_answer: '72',
        },
      ],
      guided_practice: [
        {
          problem: { format: 'equation', content: '38 + 26' },
          comment: 'Solve using the same regrouping skill.',
          steps: [
            {
              step_number: 1,
              title: 'Regroup the Ones',
              explanation: [{ exp_index: 1, text: 'Add 8 ones and 6 ones to get 14 ones.' }],
              user_interaction: {
                question: 'How do you record 14 ones in 38 + 26?',
                options: ['Write 4 in the ones place and carry 1 ten', 'Write 14 in the ones place', 'Write 1 in the ones place and carry 4 tens', 'Write 8 in the ones place'],
                correctAnswer: 0,
                explanation: '14 ones regroup into 1 carried ten and 4 ones.',
              },
              result: { highlighted_target: '4 ones, carry 1 ten', comment: 'Well done!' },
              check_your_understanding: [],
            },
          ],
          final_answer: '64',
        },
      ],
      mcqs: [
        {
          question: 'Where is the carried 1 written in 47 + 25?',
          options: ['Above the tens column', 'Below the ones column', 'Beside the plus sign', 'In the hundreds column'],
          correctAnswer: 0,
          explanation: 'The regrouped ten belongs in the tens column.',
        },
      ],
    })}</aura_sbs_topic>`,
    {
      cartridge: 'image-stepwise',
      topicNumber: 1,
      topicTitle: 'Adding Ones with Regrouping',
      questionsPerTopic: 1,
      contentLanguage: 'English',
      imageTopic: imageTopicInput,
    },
  );
  assert.equal(imgSwValid.valid, true);
  assert.deepEqual(imgSwValid.topicObject.example[0].problem, {
    format: 'equation',
    content: '47 + 25',
  });
  assert.equal(imgSwValid.topicObject.example[0].steps[0].value.type, 'image');
  assert.deepEqual(imgSwValid.topicObject.example[0].steps[0].value.content, [
    'https://pub-aura.r2.dev/Resource/Images/ones-step.png',
  ]);
  assert.equal(imgSwValid.topicObject.example[0].steps[0].value.annotations.length, 2);
  assert.equal(imgSwValid.topicObject.example[0].steps[0].value.annotations[0].position.col, 28);
  assert.equal(imgSwValid.topicObject.example[0].steps[0].value.annotations[1].exp_index, 2);

  // 4. Tree Stepwise & Concept Mapping per-Topic validation
  const treeValid = api.parseAndValidateResourcePhase3TopicStep(
    `<aura_sbs_topic>${JSON.stringify({
      topic: 'Adding Ones with Regrouping',
      bullet_points: [
        'Decomposing two-digit numbers into tens and ones makes regrouping visible. Adding ones first reveals whether a new ten is formed.',
        'Combining tens and ones separately prevents column errors. Learners can check each partial sum easily.',
      ],
      explanation_points: ['Break two-digit numbers into tens and ones to regroup cleanly.'],
      example: [
        {
          problem: { format: 'equation', content: '47 + 25' },
          steps: [
            {
              step_number: 1,
              title: 'Decompose into Tens and Ones',
              understand_this: 'Split each addend by place value.',
              follow_this: [
                { exp_index: 1, text: '47 splits into 40 + 7 and 25 splits into 20 + 5.' },
                { exp_index: 2, text: 'Add 7 + 5 = 12 and 40 + 20 = 60, then combine 60 + 12 = 72.' },
              ],
              value: {
                type: 'equation',
                content: [
                  { row_index: 1, row: [{ id: 'r1_a', data: '47 + 25', parent_id: null }] },
                  {
                    row_index: 2,
                    row: [
                      { id: 'r2_a', data: '(40 + 20)', parent_id: [{ id: 'r1_a', exp_index: 1 }] },
                      { id: 'r2_b', data: '(7 + 5)', parent_id: [{ id: 'r1_a', exp_index: 1 }] },
                    ],
                  },
                  {
                    row_index: 3,
                    row: [{ id: 'r3_a', data: '60 + 12 = 72', parent_id: [{ id: 'r2_b', exp_index: 2 }] }],
                  },
                ],
              },
            },
          ],
          summary: { intro: 'Steps:', summary_points: ['Split into tens and ones, then combine.'] },
          final_answer: '72',
        },
      ],
      guided_practice: [
        {
          problem: { format: 'equation', content: '36 + 18' },
          comment: 'Decompose and add.',
          steps: [
            {
              step_number: 1,
              title: 'Add Ones',
              explanation: [{ exp_index: 1, text: '6 + 8 = 14.' }],
              user_interaction: {
                question: 'What is 30 + 10 + 14?',
                options: ['54', '44', '64', '414'],
                correctAnswer: 0,
                explanation: '40 + 14 = 54.',
              },
              result: { highlighted_target: '54', comment: 'Great work!' },
              check_your_understanding: [],
            },
          ],
          final_answer: '54',
        },
      ],
      mcqs: [
        {
          question: 'What is 60 + 12?',
          options: ['72', '62', '82', '70'],
          correctAnswer: 0,
          explanation: '60 + 12 = 72.',
        },
      ],
    })}</aura_sbs_topic>`,
    {
      cartridge: 'tree-stepwise',
      topicNumber: 1,
      topicTitle: 'Adding Ones with Regrouping',
      questionsPerTopic: 1,
      contentLanguage: 'English',
    },
  );
  assert.equal(treeValid.valid, true);

  const cmValid = api.parseAndValidateResourcePhase3TopicStep(
    `<aura_sbs_topic>${JSON.stringify({
      topic: 'Adding Ones with Regrouping',
      explanation_points: ['Every regrouped ones sum splits into Carried Ten and Remaining Ones.'],
      concept_map: {
        title: 'Ones Regrouping Pattern',
        pills: [
          { name: 'Ones Sum', explanation: 'Total of the two ones digits.' },
          { name: 'Carried Ten', explanation: 'Group of 10 ones moved to the tens column.' },
          { name: 'Remaining Ones', explanation: 'Ones digit written in the ones place.' },
        ],
        examples: [
          {
            sentence: '7 ones + 5 ones = 1 ten and 2 ones',
            syntax: '[Ones Sum] -> [Carried Ten] + [Remaining Ones]',
            explanation: '12 ones regroup into 1 ten and 2 ones.',
            mapping: {
              'Ones Sum': { value: '12 ones', explanation: '7 + 5 equals 12.' },
              'Carried Ten': { value: '1 ten', explanation: '10 ones form 1 ten.' },
              'Remaining Ones': { value: '2 ones', explanation: '2 stays in the ones column.' },
            },
          },
        ],
      },
      guided_practice: {
        question: 'Map 8 ones + 6 ones into the pattern',
        sentence: '8 ones + 6 ones = 1 ten and 4 ones',
        comment: 'Identify each slot carefully.',
        steps: [
          {
            step_number: 1,
            title: 'Identify Remaining Ones',
            explanation: '14 ones split into 1 ten and 4 ones.',
            user_interaction: {
              question: 'Which value fills [Remaining Ones] for 8 + 6 = 14?',
              options: ['4 ones', '1 ten', '14 ones', '8 ones'],
              correctAnswer: 0,
              explanation: '14 ones = 1 ten and 4 ones.',
            },
            result: { highlighted_sentence: '4 ones', comment: 'Spot on!' },
            check_your_understanding: [],
          },
        ],
        final_answer: '1 ten and 4 ones',
      },
      mcqs: [
        {
          question: 'In 9 ones + 4 ones = 13 ones, what is the Remaining Ones digit?',
          options: ['3', '1', '13', '9'],
          correctAnswer: 0,
          explanation: '13 ones = 1 ten and 3 ones.',
        },
      ],
    })}</aura_sbs_topic>`,
    {
      cartridge: 'concept-mapping',
      topicNumber: 1,
      topicTitle: 'Adding Ones with Regrouping',
      questionsPerTopic: 1,
      contentLanguage: 'English',
    },
  );
  assert.equal(cmValid.valid, true);
  assert.equal(
    cmValid.topicObject.bullet_points,
    undefined,
    'Concept Mapping omits bullet_points so ConceptMappingCartridge renders concept_map + explanation_points + guided_practice',
  );

  // 5. Mediator Phase 3 approval bubble parsing & persistence round-trip
  assert.equal(
    api.parseOutlinePhaseApprovalMessage(
      'Submitted Image Stepwise problems and 3 step images across 2 topics for "Two-Digit Addition".',
    )?.phaseBadge,
    'Resource · Step Images Ready',
  );
  assert.equal(
    api.parseOutlinePhaseApprovalMessage(
      'Approved Phase 3 Step-by-Step Blueprint "Two-Digit Addition". Configure Topic Generation.',
    )?.phaseBadge,
    'Resource · Phase 3 Approved',
  );
  assert.equal(
    api.parseOutlinePhaseApprovalMessage(
      'Generate Step-by-Step Understanding for "Two-Digit Addition" with 3 questions per topic (2 topic images uploaded).',
    )?.phaseBadge,
    'Resource · Phase 3 Generation',
  );

  const storedP3 = api.toStoredMessages(
    [
      {
        id: 'a-p3-rep',
        role: 'assistant',
        text: parsedLegacyP3.text,
        resourcePhase3Report: parsedLegacyP3.resourcePhase3Report,
      },
      {
        id: 'a-p3-todo',
        role: 'assistant',
        text: '',
        resourcePhase3Todo: {
          ...p3Todo,
          status: 'running',
          tasks: p3Todo.tasks.map((t, idx) => (idx === 1 ? { ...t, status: 'running' } : t)),
        },
      },
    ],
    'Resource',
  );
  const restoredP3 = api.fromStoredMessages(storedP3);
  assert.equal(restoredP3[0].resourcePhase3Report?.selectedCartridge, 'legacy');
  assert.equal(restoredP3[1].resourcePhase3Todo?.status, 'paused');
  assert.equal(restoredP3[1].resourcePhase3Todo?.tasks[1].status, 'paused');
});

test('Resource CollectionPanel renders clear-contents button on the chapter NavCard and toolbar (enabled when populated, disabled when empty)', () => {
  const CH_UUID = '55555555-5555-4555-8555-555555555555';
  const RES_ROW_UUID = '66666666-6666-4666-8666-666666666666';
  const populatedResource = {
    ...api.newBaseKnowledgeResourceShell('God as Creator'),
    overview: { text: ['Welcome to God as Creator!'], mcqs: [] },
  };
  assert.equal(api.hasResourceData(populatedResource, ''), true);
  assert.equal(api.hasResourceData(api.newBaseKnowledgeResourceShell('God as Creator'), ''), false);

  const populatedHtml = api.renderToStaticMarkup(
    api.createElement(api.CollectionPanel, {
      data: {
        mode: 'Resource',
        units: [
          {
            id: 'u-1',
            title: 'Unit 1',
            chapters: [
              {
                id: CH_UUID,
                title: 'God as Creator',
                rowId: null,
                timelimit: null,
                resources: [
                  {
                    rowId: RES_ROW_UUID,
                    title: 'God as Creator',
                    description: '',
                    type: 'coursebook',
                    content: populatedResource,
                    contentWasString: false,
                  },
                ],
                questions: [],
                lessons: [],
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
    populatedHtml,
    new RegExp(`data-engine-clear-resource="${RES_ROW_UUID}"(?![^>]*\\sdisabled="")[^>]*><svg[^>]*>[\\s\\S]*?<\\/svg><\\/button>`),
    'Populated Resource chapter renders enabled icon-only Clear button on NavCard',
  );
  assert.match(
    populatedHtml,
    new RegExp(`data-engine-toolbar-clear-resource="${RES_ROW_UUID}"(?![^>]*\\sdisabled="")`),
    'Populated Resource chapter renders enabled Clear button in toolbar',
  );
  const populatedNavOnly = populatedHtml.match(/<nav aria-label="Outline"[\s\S]*?<\/nav>/)?.[0] ?? '';
  const populatedArticleOnly = populatedHtml.match(/<article class="group\/doc">[\s\S]*?<\/article>/)?.[0] ?? '';
  assert.doesNotMatch(
    `${populatedNavOnly}\n${populatedArticleOnly}`,
    />Exercise<|>Assignment</,
    'Empty Exercise and Assignment shells are hidden in Preview mode',
  );

  const emptyHtml = api.renderToStaticMarkup(
    api.createElement(api.CollectionPanel, {
      data: {
        mode: 'Resource',
        units: [
          {
            id: 'u-1',
            title: 'Unit 1',
            chapters: [
              {
                id: CH_UUID,
                title: 'God as Creator',
                rowId: null,
                timelimit: null,
                resources: [
                  {
                    rowId: RES_ROW_UUID,
                    title: 'God as Creator',
                    description: '',
                    type: 'coursebook',
                    content: api.newBaseKnowledgeResourceShell('God as Creator'),
                    contentWasString: false,
                  },
                ],
                questions: [],
                lessons: [],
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
    emptyHtml,
    new RegExp(`data-engine-clear-resource="${RES_ROW_UUID}"[^>]*disabled=""`),
    'Cleared/empty Resource chapter renders disabled Clear button on NavCard',
  );
  assert.match(emptyHtml, /This resource has no readable content yet\./);
});
