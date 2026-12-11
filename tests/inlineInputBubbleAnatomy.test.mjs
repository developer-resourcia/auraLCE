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
      export { EngineInlineInputBubble } from './src/app/components/engine/EngineInlineInputBubble';
      export { toStoredMessages, fromStoredMessages } from './src/utils/engineChats';
      export { buildUniversalStructuredMessageView } from './src/utils/structuredMessageBubble';
      export { reallocateAssessmentDomainsAfterSelection } from './src/utils/AssessmentPrompts/Framework/shared';
      export { resolveOutlineInputReport, resolveReportFeedbackTarget } from './src/app/components/engine/outlineInputReport';
      export { buildOutlineReportFeedbackInlinePrompt } from './src/utils/engineRequestHandler';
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
const h = api.createElement;
const ROW_SENDER = { kind: 'aura', name: 'Aura', seconds: 4, time: '9:12 AM' };

const renderInput = (prompt, extraProps = {}) =>
  api.renderToStaticMarkup(
    h(
      api.AuraMessageSenderProvider,
      { value: ROW_SENDER },
      h(api.EngineInlineInputBubble, { prompt, onSubmit: () => {}, ...extraProps }),
    ),
  );

/** [start, end) of the <div> whose opening tag holds `marker`, found by balancing nested divs. */
function divSpan(html, marker) {
  const markerIndex = html.indexOf(marker);
  assert.ok(markerIndex >= 0, `missing ${marker}`);
  const start = html.lastIndexOf('<div', markerIndex);
  const tags = /<div\b|<\/div>/g;
  tags.lastIndex = start;
  let depth = 0;
  for (let match = tags.exec(html); match; match = tags.exec(html)) {
    depth += match[0] === '</div>' ? -1 : 1;
    if (depth === 0) return [start, match.index + match[0].length];
  }
  throw new Error(`unbalanced markup after ${marker}`);
}

const submitTag = html => html.match(/<button[^>]*data-engine-inline-input-submit[^>]*>/)?.[0] ?? '';

const PROMPTS = [
  { kind: 'question_count', stage: 'Practice', chapterTitle: 'The Circulatory System', status: 'pending' },
  { kind: 'domain_question_count', stage: 'Quiz', domainId: 'd-1', domainTitle: 'The Heart', suggestedCount: 6, status: 'pending' },
  { kind: 'present_setup', partTitle: 'Living Things Around Us', status: 'pending' },
  { kind: 'resource_setup', chapterTitle: 'God as Creator', status: 'pending' },
  {
    kind: 'resource_base_knowledge_input',
    chapterId: 'c-1',
    chapterTitle: 'God as Creator',
    suggestedMcqsPerSection: 2,
    phase2Report: {
      id: 'c-1::phase2',
      chapterId: 'c-1',
      chapterTitle: 'God as Creator',
      title: 'God as Creator',
      description: 'Base knowledge blueprint.',
      recommendedMcqsPerSection: 2,
      overviewPlan: { summary: 'Overview.', sourceMapping: 'Topics.', plannedPoints: [], mcqFocus: 'MCQs.' },
      objectivesPlan: { summary: 'Objectives.', sourceMapping: 'Objectives.', plannedPoints: [], mcqFocus: 'MCQs.' },
      introductionPlan: { summary: 'Intro.', sourceMapping: 'Hook.', plannedPoints: [], mcqFocus: 'MCQs.' },
      keyWordsPlan: { summary: 'Key words.', sourceMapping: 'Terms.', plannedTerms: [], mcqFocus: 'MCQs.' },
      assessmentPlan: { summary: 'Self-checks.', toneNote: 'I can...', plannedStatements: [] },
      summary: ['Base knowledge blueprint.'],
      warnings: [],
    },
    status: 'pending',
  },
  {
    kind: 'resource_image_stepwise_input',
    chapterId: 'c-1',
    chapterTitle: 'Addition with Regrouping',
    topics: [
      { topicNumber: 1, topicTitle: 'Adding Ones with Carry' },
      { topicNumber: 2, topicTitle: 'Adding Tens Column' },
    ],
    status: 'pending',
  },
  {
    kind: 'resource_phase3_topic_input',
    chapterId: 'c-1',
    chapterTitle: 'God as Creator',
    selectedCartridge: 'legacy',
    suggestedQuestionsPerTopic: 3,
    phase3Report: {
      id: 'c-1::phase3',
      chapterId: 'c-1',
      chapterTitle: 'God as Creator',
      selectedCartridge: 'legacy',
      contentLanguage: 'English',
      overview: 'Plans Legacy study notes across two chapter topics.',
      recommendedQuestionsPerTopic: 3,
      topicPlans: [
        {
          topicNumber: 1,
          topicTitle: 'Attributes of God',
          skillOrFocus: 'Identify attributes of God from creation.',
          approachSummary: 'Two 4-sentence paragraphs with real-world examples.',
          plannedStepsOrBullets: ['Omnipotence in nature', 'Care for living things'],
          imageRecommendation: {
            title: 'Natural Creation Panorama',
            orientation: 'landscape',
            imagePrompt: 'Clean educational textbook illustration of mountains, rivers, plants, and animals in sunlight with zero embedded text.',
            description: 'Helps learners connect natural creation to attributes of God.',
          },
        },
      ],
      summary: ['Plans 1 topic for Legacy Cartridge.', 'Recommends 3 checkpoint questions per topic.'],
      warnings: [],
    },
    status: 'pending',
  },
  { kind: 'present_segment_count', segmentId: 's-1', segmentTitle: 'People, Plants, Animals, and Places', suggestedCount: 4, status: 'pending' },
  { kind: 'source_doc_permission', sourceDocNames: ['Biology_Textbook.pdf'], status: 'pending' },
  { kind: 'syllabus_upload', status: 'pending' },
  { kind: 'textbook_upload', status: 'pending' },
  { kind: 'confirm_file_delete', fileName: 'Biology.pdf', status: 'pending' },
  { kind: 'custom_phase2_structure', domainTitle: 'The Circulatory System', status: 'pending' },
  { kind: 'custom_phase3_topics', unitTitle: 'Human Body Systems', chapters: [{ title: 'The Heart' }], status: 'pending' },
  {
    kind: 'custom_phase5_segments',
    unitTitle: 'Human Body Systems',
    topics: [{ chapterTitle: 'The Heart', topicTitle: 'Cardiac Valves' }],
    status: 'pending',
  },
  {
    kind: 'report_feedback',
    stage: 'Outline',
    reportTitle: 'Phase 2: Course Structure',
    targetTitle: 'Religious Practices and their Moral Implications',
    feedbackPhase: 2,
    status: 'pending',
  },
  { kind: 'lesson_setup', partId: 'p-1', partTitle: 'Breathing and Gas Exchange', status: 'pending' },
  {
    kind: 'lesson_phase2_input',
    partId: 'p-1',
    partTitle: 'Breathing and Gas Exchange',
    suggestedPracticeCount: 5,
    suggestedReadQuestionsPerImage: 2,
    uploadedVideos: [
      {
        id: 'lv-1',
        name: 'inhalation.mp4',
        sourceKind: 'upload',
        fileUrl: 'https://pub-aura.r2.dev/Coursework/Videos/Main/inhalation.mp4',
        url: '',
        transcript: 'During inhalation the diaphragm contracts and moves downward while the ribs lift.',
        questionCount: 3,
      },
    ],
    lessonReport: {
      id: 'p-1',
      partId: 'p-1',
      partTitle: 'Breathing and Gas Exchange',
      chapterTitle: 'The Respiratory System',
      title: 'Breathing and Gas Exchange',
      description: 'Lesson blueprint.',
      summary: ['Lesson blueprint.'],
      videoPlans: [],
      mediaPlan: [],
      recommendedReadQuestionCount: 2,
      sampleReadQuestions: [],
      recommendedPracticeQuestionCount: 5,
      samplePracticeQuestions: [],
      warnings: [],
    },
    status: 'pending',
  },
];
const WITHOUT_SUBTITLE = new Set(['syllabus_upload', 'textbook_upload']);

test('every input bubble renders Pill, Title, Subtitle, Introduction, Summary, and Input in order', () => {
  for (const prompt of PROMPTS) {
    const html = renderInput(prompt);
    const [bubbleStart, bubbleEnd] = divSpan(html, `data-engine-inline-input-bubble="${prompt.kind}"`);
    const bubble = html.slice(bubbleStart, bubbleEnd);
    const slots = [
      'data-engine-inline-input-badge',
      'data-engine-inline-input-title',
      ...(WITHOUT_SUBTITLE.has(prompt.kind) ? [] : ['data-engine-inline-input-subtitle']),
      'data-engine-inline-input-introduction',
      'data-engine-inline-input-summary',
      'data-engine-inline-input-fields',
    ];
    let previous = -1;
    for (const slot of slots) {
      const at = bubble.indexOf(slot);
      assert.ok(at > previous, `${prompt.kind}: ${slot} renders after the previous slot`);
      previous = at;
    }

    const pill = bubble.match(/data-engine-inline-input-badge[^>]*class="([^"]*)"[^>]*>([^<]*)</);
    assert.match(pill[1], /bg-transparent/, `${prompt.kind}: pill is border-only`);
    assert.match(pill[2], /^\w+ · \w/, `${prompt.kind}: pill reads Stage · Role`);

    const intro = bubble.match(/data-engine-inline-input-introduction[^>]*>([\s\S]*?)<\/p>/)[1];
    assert.doesNotMatch(intro, /<ul|<li|—|·|→/, `${prompt.kind}: introduction is one clean paragraph`);

    const [summaryStart, summaryEnd] = divSpan(bubble, 'data-engine-inline-input-summary');
    const bullets = bubble.slice(summaryStart, summaryEnd).match(/<li\b/g) ?? [];
    assert.ok(bullets.length >= 2 && bullets.length <= 4, `${prompt.kind}: summary has 2 to 4 bullets`);

    const [fieldsStart, fieldsEnd] = divSpan(bubble, 'data-engine-inline-input-fields');
    assert.match(bubble.slice(fieldsStart, fieldsEnd), /^<div[^>]*><p[^>]*>Input<\/p>/, `${prompt.kind}: labelled Input section`);
    assert.doesNotMatch(bubble, /data-engine-inline-input-(?:submit|cancel)|>Submit<|>Cancel</, `${prompt.kind}: no buttons inside the bubble chrome`);
    assert.doesNotMatch(bubble, /—/);
  }
});

test('Submit and Cancel sit outside the input bubble as Approve-style rows inside the Mediator frame', async () => {
  const engineSource = await readFile(new URL('../src/app/components/EnginePage.tsx', import.meta.url), 'utf8');
  const approveRowClass = engineSource.match(
    /className="(group flex w-full items-center gap-3 rounded-2xl rounded-tl-md border border-white\/40 [^"]*)"\s*>\s*<span className="grid h-4 w-4 flex-shrink-0 place-items-center rounded-full border border-cyan-400\/80 text-cyan-400">\s*<Check size=\{10\} strokeWidth=\{2\.75\} \/>\s*<\/span>\s*<span className="min-w-0 flex-1">\s*<span className="block text-sm font-medium text-slate-100">Approve & Generate/,
  )?.[1];
  assert.ok(approveRowClass, 'proposal Approve & Generate row is the reference design');

  for (const prompt of PROMPTS) {
    const html = renderInput(prompt);
    const [, bubbleEnd] = divSpan(html, `data-engine-inline-input-bubble="${prompt.kind}"`);
    const [frameStart, frameEnd] = divSpan(html, 'data-engine-message-bubble-frame="mediator"');
    const [actionsStart, actionsEnd] = divSpan(html, 'data-engine-inline-input-actions');
    assert.ok(actionsStart >= bubbleEnd, `${prompt.kind}: actions follow the bubble`);
    assert.ok(actionsStart > frameStart && actionsEnd <= frameEnd, `${prompt.kind}: actions stay in the Mediator frame`);

    const actions = html.slice(actionsStart, actionsEnd);
    assert.match(actions, /^<div data-engine-inline-input-actions="true" class="mt-2 space-y-1\.5">/, `${prompt.kind}: stacked like proposal actions`);
    const rows = actions.match(/<button[^>]*>/g) ?? [];
    assert.equal(rows.length, 2, `${prompt.kind}: exactly Submit and Cancel`);
    for (const row of rows) {
      assert.ok(row.includes(`class="${approveRowClass}"`), `${prompt.kind}: rows reuse the Approve & Generate chrome`);
    }
    assert.match(actions, /data-engine-inline-input-submit[\s\S]*?<span class="block text-sm font-medium text-slate-100">Submit<\/span><span class="block text-\[11px\] text-slate-500">[^<]+<\/span>/);
    assert.match(actions, /data-engine-inline-input-cancel[\s\S]*?<span class="block text-sm font-medium text-slate-100">Cancel<\/span><span class="block text-\[11px\] text-slate-500">[^<]+<\/span>/);
    assert.ok(actions.indexOf('>Submit<') < actions.indexOf('>Cancel<'), `${prompt.kind}: Submit leads, like Approve`);
    assert.match(actions, prompt.kind === 'confirm_file_delete' ? /lucide-trash2[^"]*text-red-400/ : /rounded-full border border-violet-400\/80 text-violet-400/);
    assert.match(actions, /lucide-x[^"]*text-red-400/, `${prompt.kind}: Cancel keeps the red X`);
    assert.equal((actions.match(/lucide-chevron-right/g) ?? []).length, 2);
  }
});

test('Submit enables only once the input is answerable', () => {
  const disabled = /\sdisabled=""/;
  assert.match(submitTag(renderInput(PROMPTS[0])), disabled, 'empty question count keeps Submit disabled');
  assert.doesNotMatch(submitTag(renderInput(PROMPTS[1])), disabled, 'the pre-filled suggestion can be submitted as-is');
  assert.match(
    submitTag(renderInput({ kind: 'resource_setup', chapterTitle: 'God as Creator', status: 'pending' })),
    disabled,
    'resource_setup keeps Submit disabled until a cartridge is selected',
  );
  assert.doesNotMatch(
    submitTag(
      renderInput({
        kind: 'resource_setup',
        chapterTitle: 'God as Creator',
        defaultCartridge: 'tree-stepwise',
        status: 'pending',
      }),
    ),
    disabled,
    'resource_setup enables Submit once a cartridge is selected',
  );
  assert.doesNotMatch(
    submitTag(renderInput(PROMPTS[4])),
    disabled,
    'resource_base_knowledge_input pre-fills suggestedMcqsPerSection so Submit is enabled',
  );
  assert.match(
    submitTag(renderInput(PROMPTS[5])),
    disabled,
    'resource_image_stepwise_input keeps Submit disabled until every topic has a Starting Problem and at least 1 Step Image',
  );
  const seededImgStepHtml = renderInput({
    ...PROMPTS[5],
    seededImageTopics: [
      {
        topicNumber: 1,
        topicTitle: 'Adding Ones with Carry',
        problemFormat: 'equation',
        problemContent: '47 + 25',
        stepImages: [
          {
            id: 'simg-1',
            name: 'step1.png',
            fileUrl: 'https://pub-aura.r2.dev/Resource/Images/step1.png',
            orientation: 'landscape',
            pins: [{ exp_index: 1, col: 20, row: 14, cols: 40, rows: 28 }],
          },
        ],
      },
      {
        topicNumber: 2,
        topicTitle: 'Adding Tens Column',
        problemFormat: 'equation',
        problemContent: '58 + 34',
        stepImages: [
          {
            id: 'simg-2',
            name: 'step2.png',
            fileUrl: 'https://pub-aura.r2.dev/Resource/Images/step2.png',
            orientation: 'landscape',
            pins: [],
          },
        ],
      },
    ],
  });
  assert.doesNotMatch(
    submitTag(seededImgStepHtml),
    disabled,
    'resource_image_stepwise_input enables Submit once every topic has a Starting Problem and Step Image',
  );
  assert.doesNotMatch(
    seededImgStepHtml,
    /cyan-|sky-|blue-|amber-|purple-/,
    'resource_image_stepwise_input pins and controls strictly use Mediator violet palette',
  );
  assert.match(seededImgStepHtml, /data-engine-step-image-pin="1"/);
  const p3TopicInputHtml = renderInput(PROMPTS[6], { onOpenReport: () => {} });
  assert.doesNotMatch(
    submitTag(p3TopicInputHtml),
    disabled,
    'resource_phase3_topic_input pre-fills suggestedQuestionsPerTopic so Submit is enabled',
  );
  assert.match(p3TopicInputHtml, /data-engine-legacy-topic-images-section="true"/);
  assert.match(p3TopicInputHtml, /data-engine-copy-legacy-topic-suggestion="1"/);
  assert.match(p3TopicInputHtml, /data-engine-inline-input-open-report/);
  assert.doesNotMatch(p3TopicInputHtml, /cyan-|sky-|blue-|amber-|purple-/);
  assert.doesNotMatch(submitTag(renderInput(PROMPTS[8])), disabled, 'option A is preselected');
  assert.match(submitTag(renderInput(PROMPTS[11])), disabled, 'deletion needs the acknowledgement tick first');
  assert.match(submitTag(renderInput(PROMPTS[11])), /type="button"/, 'Enter never submits a permanent deletion');
  assert.match(renderInput(PROMPTS[11]), /data-engine-inline-input-badge[^>]*class="[^"]*border-red-400\/40 bg-transparent/);
  assert.match(submitTag(renderInput(PROMPTS[1], { disabled: true })), disabled, 'busy generation disables Submit');
  const busy = renderInput(PROMPTS[1], { disabled: true });
  assert.match(busy, /<button type="button" data-engine-inline-input-cancel="true" disabled=""/, 'busy generation disables Cancel');

  const withSavedFiles = renderInput(PROMPTS[9], { hasSavedFiles: true });
  assert.match(withSavedFiles, /data-engine-inline-upload-syllabus/);
  assert.match(withSavedFiles, /data-engine-inline-pick-saved-syllabus/);
  assert.match(withSavedFiles, /role="radiogroup" aria-label="Syllabus source"/);
  assert.doesNotMatch(renderInput(PROMPTS[9]), /data-engine-inline-pick-saved-syllabus/);
});

test('cancelled inputs collapse to a muted row, persist, and mark the message Action Taken as cancelled', () => {
  const cancelledPrompt = {
    kind: 'question_count',
    stage: 'Quiz',
    status: 'cancelled',
    submittedSummary: 'Quiz question count cancelled',
  };
  const html = renderInput(cancelledPrompt);
  assert.match(html, /data-engine-message-bubble-frame="mediator"/);
  assert.match(html, /data-engine-inline-input-cancelled="question_count"/);
  assert.match(html, />Quiz question count cancelled</);
  assert.doesNotMatch(html, /data-engine-inline-input-bubble=|data-engine-inline-input-actions|data-engine-inline-input-submitted/);

  const stored = api.toStoredMessages(
    [
      { id: 'a-1', role: 'assistant', text: 'Set the count.', inlineInputPrompt: cancelledPrompt },
      { id: 'a-2', role: 'assistant', text: 'A later reply.' },
    ],
    'Quiz',
  );
  const restored = api.fromStoredMessages(stored);
  assert.equal(restored[0].inlineInputPrompt?.status, 'cancelled', 'older cancelled cards are not downgraded to dismissed');
  assert.equal(restored[0].inlineInputPrompt?.submittedSummary, 'Quiz question count cancelled');

  const view = api.buildUniversalStructuredMessageView(
    { id: 'a-1', text: 'Set the count.', stage: 'Quiz', inlineInputPrompt: cancelledPrompt },
    { currentStage: 'Quiz' },
  );
  assert.equal(view.actionTaken?.status, 'cancelled');
  assert.equal(view.actionTaken?.label, 'Quiz question count cancelled');
});

test('EnginePage cancels input cards into a cancelled status that frees the composer', async () => {
  const source = await readFile(new URL('../src/app/components/EnginePage.tsx', import.meta.url), 'utf8');
  const start = source.indexOf('<EngineInlineInputBubble');
  const cancelStart = source.indexOf('onCancel=', start);
  assert.ok(start >= 0 && cancelStart > start);
  const cancelHandler = source.slice(cancelStart, source.indexOf('/>', cancelStart));
  assert.match(cancelHandler, /status: 'cancelled' as const,\s*submittedSummary: summaryLabel,/);
  assert.match(cancelHandler, /m\.inlineInputPrompt\?\.kind === 'confirm_file_delete' && pendingDelete/);
  assert.doesNotMatch(source, /cancel_delete_file/);
  // Answered cards (submitted or cancelled) hand their status to the message's Action Taken.
  assert.match(source, /\(m\.inlineInputPrompt\.status === 'pending' \|\| !m\.text\.trim\(\)\) && \(\s*<EngineInlineInputBubble/);
  // The composer lock only holds while a card is pending, so Cancel unlocks the chat box.
  assert.match(source, /lastVisibleMessage\.inlineInputPrompt\.status === 'pending' &&/);
});

test('segment images always show their reference map, with File name, Orientation, and Reference below it', () => {
  const html = renderInput({
    kind: 'present_segment_count',
    segmentId: 's-1',
    segmentTitle: 'People, Plants, Animals, and Places',
    suggestedCount: 3,
    uploadedImages: [
      {
        id: 'pimg-1',
        name: 'UG Card.png',
        fileUrl: 'https://pub-aura.r2.dev/Coursework/Images/Presentation/ug-card.png',
        compositePreviewUrl: 'data:image/png;base64,AAAA',
        gridLayout: 'landscape',
        gridReference: 'Col 40 × Row 28',
      },
    ],
    status: 'pending',
  });
  const [cardStart, cardEnd] = divSpan(html, 'data-engine-present-image-card="UG Card.png"');
  const card = html.slice(cardStart, cardEnd);

  assert.match(card, /^<div[^>]*><div data-engine-present-image-map="true"[^>]*><img src="data:image\/png;base64,AAAA"/, 'the map leads the card, always shown');
  assert.doesNotMatch(card, /View map|Hide map|AI composite map|Orientation:/, 'no toggle, caption, or controls above the map');
  assert.ok(card.indexOf('data-engine-present-image-map') < card.indexOf('data-engine-present-image-details'));

  const details = card.slice(card.indexOf('data-engine-present-image-details'));
  const labels = [...details.matchAll(/<dt[^>]*>([^<]+)<\/dt>/g)].map(match => match[1]);
  assert.deepEqual(labels, ['File name', 'Orientation', 'Reference'], 'the file name is never presented as the AI image title');
  assert.match(details, /<select aria-label="Orientation for UG Card\.png" data-engine-present-image-orientation="landscape"/);
  assert.match(details, /<option value="landscape" data-engine-orientation-option="landscape" selected="">Landscape \(40×28\)<\/option>/);
  assert.match(details, /<option value="portrait" data-engine-orientation-option="portrait">Portrait \(28×40\)<\/option>/);
  assert.match(details, /data-engine-present-image-reference[\s\S]*?Col 40 × Row 28/);
  assert.match(details, /aria-label="Delete UG Card\.png" title="Delete image" data-engine-present-image-delete="true"[^>]*><svg[^>]*lucide-trash2/);
  assert.doesNotMatch(details, /lucide-x\b/, 'the image delete uses the trash icon, not an X');

  const [, imagesEnd] = divSpan(html, 'data-engine-present-images-section');
  const addButton = html.indexOf('data-engine-upload-present-image');
  assert.ok(addButton > cardEnd && addButton < imagesEnd, 'Add another image follows the last image card');
  assert.match(html.slice(html.lastIndexOf('<div', addButton), html.indexOf('</button>', addButton)), /^<div class="mt-2 flex items-center gap-1\.5"><button[\s\S]*>Add another image</);

  const empty = renderInput({ kind: 'present_segment_count', segmentId: 's-2', segmentTitle: 'Living Things', suggestedCount: 2, status: 'pending' });
  const [emptyStart] = divSpan(empty, 'data-engine-present-images-section');
  assert.match(empty.slice(emptyStart), /<div class="flex items-center gap-1\.5"><button[^>]*data-engine-upload-present-image[\s\S]*?>Upload image\(s\)</, 'with no images the button sits right under the label');
});

test('the Suggestions button beside Upload image(s) copies the Phase 1 image suggestions', () => {
  const segmentReport = {
    id: 's-1',
    title: 'Cardiac Valves',
    mediaPlan: [
      {
        kind: 'image',
        title: 'Four-Chamber Heart Cross-Section',
        gridLayout: 'landscape',
        imagePrompt: 'Clean educational illustration of a human heart cut open from the front, showing all four chambers and the four valves, soft red and blue tones, white background, no text, 10:7 landscape.',
        referenceSpec: 'Learners locate each chamber and valve.',
      },
      { kind: 'video', title: 'Valve animation', referenceSpec: 'Watch valves open and close.' },
    ],
  };
  const withSuggestions = renderInput({
    kind: 'present_segment_count', segmentId: 's-1', segmentTitle: 'Cardiac Valves', suggestedCount: 2, segmentReport, status: 'pending',
  });
  const [imagesStart, imagesEnd] = divSpan(withSuggestions, 'data-engine-present-images-section');
  const images = withSuggestions.slice(imagesStart, imagesEnd);
  const uploadAt = images.indexOf('data-engine-upload-present-image');
  const suggestionsTag = images.match(/<button[^>]*data-engine-copy-image-suggestions[^>]*>/)?.[0] ?? '';
  assert.ok(uploadAt > 0 && images.indexOf('data-engine-copy-image-suggestions') > uploadAt, 'Suggestions sits right after Upload image(s)');
  assert.doesNotMatch(suggestionsTag, /disabled=""/);
  assert.match(suggestionsTag, /title="Copy the 1 image suggestion and prompts from the Phase 1 report"/, 'only image suggestions count');
  assert.match(images, /data-engine-copy-image-suggestions[\s\S]*?lucide-lightbulb[\s\S]*?<span aria-live="polite">Suggestions<\/span>/);

  const without = renderInput({ kind: 'present_segment_count', segmentId: 's-2', segmentTitle: 'Living Things', suggestedCount: 2, status: 'pending' });
  const disabledTag = without.match(/<button[^>]*data-engine-copy-image-suggestions[^>]*>/)?.[0] ?? '';
  assert.match(disabledTag, /disabled=""/, 'nothing to copy without Phase 1 image suggestions');
  assert.match(disabledTag, /The Phase 1 report has no image suggestions for this segment/);
});

test('the segment form offers Open Report, Submit, and Cancel, and Open Report shows that segment\'s Phase 1 report', async () => {
  const prompt = {
    kind: 'present_segment_count', segmentId: 's-1', segmentTitle: 'Cardiac Valves', suggestedCount: 2,
    segmentReport: { id: 's-1', title: 'Cardiac Valves', mediaPlan: [] }, allSegments: [], status: 'pending',
  };
  const html = renderInput(prompt, { onOpenReport: () => {}, disabled: true });
  const [actionsStart, actionsEnd] = divSpan(html, 'data-engine-inline-input-actions');
  const actions = html.slice(actionsStart, actionsEnd);
  const openAt = actions.indexOf('data-engine-inline-input-open-report');
  const submitAt = actions.indexOf('data-engine-inline-input-submit');
  const cancelAt = actions.indexOf('data-engine-inline-input-cancel');
  assert.ok(openAt > 0 && openAt < submitAt && submitAt < cancelAt, 'rows read Open Report, Submit, Cancel');
  const openTag = actions.match(/<button[^>]*data-engine-inline-input-open-report[^>]*>/)?.[0] ?? '';
  assert.match(openTag, /type="button"/, 'Open Report never submits the form');
  assert.doesNotMatch(openTag, /disabled=""/, 'the report stays viewable while Aura is thinking');
  assert.match(actions, /lucide-file-text[\s\S]*?>Open Report<\/span>[\s\S]*?View the Phase 1 report for this segment/);

  // Forms without a report keep just Submit and Cancel.
  assert.doesNotMatch(renderInput(prompt), /data-engine-inline-input-open-report/);
  assert.doesNotMatch(renderInput(PROMPTS[0], { onOpenReport: () => {} }), /data-engine-inline-input-open-report/);

  const source = await readFile(new URL('../src/app/components/EnginePage.tsx', import.meta.url), 'utf8');
  assert.match(source, /onOpenReport=\{inlinePromptReportOpener\(m\.inlineInputPrompt\)\}/);
  const opener = source.slice(source.indexOf('const inlinePromptReportOpener'), source.indexOf('const selectPresentPhaseCardFromMenu'));
  assert.match(opener, /setContentMode\('Present'\);\s*setReviewMode\(false\);\s*clearActiveOutlinePhaseReports\(\);\s*setActivePresentPhase1Report\(\{\s*segment: prompt\.segmentReport,/);
});

test('the Practice and Quiz Phase 2 domain count follows the standard: [count] / T Total Questions plus Open Report, Submit, Cancel', async () => {
  const makeDomain = (id, title, count) => ({
    id,
    stage: 'Practice',
    chapterTitle: 'The Circulatory System',
    title,
    description: `${title} domain`,
    summary: [`${title} overview`],
    sourceTopics: [title],
    alignedObjectives: [],
    recommendedQuestionCount: count,
    sections: [{ title: `${title} basics`, items: ['Core idea'] }],
    bloomBreakdown: [
      { bloomLevel: 'Understand', questionCount: Math.max(1, Math.floor(count / 2)), formats: 'MCQ', whatIsAssessed: 'Concepts', sampleQuestions: [] },
      { bloomLevel: 'Apply', questionCount: Math.max(1, count - Math.max(1, Math.floor(count / 2))), formats: 'MCQ', whatIsAssessed: 'Application', sampleQuestions: [] },
    ],
    warnings: [],
  });
  const domains = [
    makeDomain('d-1', 'The Heart', 6),
    makeDomain('d-2', 'Blood Vessels', 10),
    makeDomain('d-3', 'Blood', 8),
  ];
  for (const stage of ['Practice', 'Quiz']) {
    const html = renderInput(
      { kind: 'domain_question_count', stage, domainId: 'd-1', domainTitle: 'The Heart', suggestedCount: 6, domainReport: domains[0], allDomains: domains, status: 'pending' },
      { onOpenReport: () => {} },
    );
    const [summaryStart, summaryEnd] = divSpan(html, 'data-engine-inline-input-summary');
    const summary = html.slice(summaryStart, summaryEnd);
    assert.doesNotMatch(summary, /\b100\b/, 'summary never misleads with 100 when T is known');
    assert.match(summary, /Choose between 1 and 24 questions for this domain\./);
    assert.match(
      summary,
      /Your count is subtracted from the 24 total questions, and the rest is allocated across the other 2 domains\./,
    );
    const [fieldsStart, fieldsEnd] = divSpan(html, 'data-engine-inline-input-fields');
    const fields = html.slice(fieldsStart, fieldsEnd);
    // The entry box comes first, then "/ T Total Questions", where T sums every domain's share of the chapter.
    assert.match(
      fields,
      /<input[^>]*max="24"[^>]*data-engine-domain-question-count-input[^>]*value="6"[^>]*\/>\s*<span data-engine-domain-question-count-total[^>]*>\/ <span[^>]*>24<\/span> Total Questions<\/span>/,
    );
    assert.match(
      fields,
      /data-engine-domain-question-count-allocation[^>]*><span[^>]*>6<\/span> for this domain, leaving <span[^>]*>18<\/span> for the other 2 domains\./,
    );
    const [actionsStart, actionsEnd] = divSpan(html, 'data-engine-inline-input-actions');
    const actions = html.slice(actionsStart, actionsEnd);
    const order = ['data-engine-inline-input-open-report', 'data-engine-inline-input-submit', 'data-engine-inline-input-cancel'].map(m => actions.indexOf(m));
    assert.ok(order[0] > 0 && order[0] < order[1] && order[1] < order[2], `${stage}: Open Report, Submit, Cancel`);
    assert.match(actions, /View the Phase 1 report for this domain/);
  }
  // Exceeding T disables Submit and turns the helper into an explicit 1..T range warning.
  const overBudgetHtml = renderInput({
    kind: 'domain_question_count', stage: 'Practice', domainId: 'd-1', domainTitle: 'The Heart',
    suggestedCount: 25, domainReport: domains[0], allDomains: domains, status: 'pending',
  });
  assert.match(submitTag(overBudgetHtml), /\sdisabled=""/, 'counts above T cannot be submitted');
  assert.match(overBudgetHtml, /text-red-400[^>]*>Choose between 1 and 24 questions\./);

  // Selecting 10 on Domain 1 subtracts from 24 and reallocates the remaining 14 across Domains 2 and 3.
  const afterD1 = api.reallocateAssessmentDomainsAfterSelection(domains, { id: 'd-1' }, 10);
  assert.deepEqual(afterD1.map(d => d.recommendedQuestionCount), [10, 8, 6]);
  assert.equal(afterD1.reduce((s, d) => s + d.recommendedQuestionCount, 0), 24);

  // Opening Domain 2 next locks Domain 1's 10 questions, capping Domain 2 at the remaining 14.
  const secondDomainHtml = renderInput({
    kind: 'domain_question_count', stage: 'Practice', domainId: 'd-2', domainTitle: 'Blood Vessels',
    suggestedCount: afterD1[1].recommendedQuestionCount, domainReport: afterD1[1], allDomains: afterD1,
    lockedDomainIds: ['d-1'], status: 'pending',
  });
  assert.match(secondDomainHtml, /Choose between 1 and 14 remaining questions \(10 of 24 already assigned\)\./);
  assert.match(
    secondDomainHtml,
    /10 already assigned and <span[^>]*>8<\/span> for this domain, leaving <span[^>]*>6<\/span> for the other domain\./,
  );
  const afterD2 = api.reallocateAssessmentDomainsAfterSelection(afterD1, { id: 'd-2' }, 9, ['d-1']);
  assert.deepEqual(afterD2.map(d => d.recommendedQuestionCount), [10, 9, 5]);

  // Without the domain list there is no honest total, so the count stands alone.
  assert.doesNotMatch(renderInput(PROMPTS[1]), /data-engine-domain-question-count-total/);

  const source = await readFile(new URL('../src/app/components/EnginePage.tsx', import.meta.url), 'utf8');
  const opener = source.slice(source.indexOf('const inlinePromptReportOpener'), source.indexOf('const selectPresentPhaseCardFromMenu'));
  assert.match(opener, /prompt\.kind === 'domain_question_count' && prompt\.domainReport/);
  assert.match(opener, /setContentMode\(prompt\.stage === 'Quiz' \? 'Quiz' : 'Practice'\);\s*setReviewMode\(false\);\s*clearActiveOutlinePhaseReports\(\);\s*setActiveAssessmentPhase1Report\(\{\s*domain: prompt\.domainReport,/);
});

test('Outline custom forms offer Open Report before Submit and Cancel only when an earlier report resolves', async () => {
  const domain = { id: 'd1', title: 'Biology' };
  const subdomains = { domainId: 'd1', domainTitle: 'Biology', subdomains: [] };
  const unit = { unitId: 'u1', unitTitle: 'Human Body', chapters: [] };
  const mapping = { unitId: 'u1', unitTitle: 'Human Body', chapters: [] };
  const cases = [
    [{ kind: 'custom_phase2_structure', domainTitle: 'Biology', status: 'pending' },
      [{ phase1Domains: [domain] }], '1', domain],
    [{ kind: 'custom_phase2_structure', domainTitle: 'Biology', status: 'pending' },
      [{ phase1Domains: [domain] }, { phase2bStructurePromptForReport: subdomains }], '2A', subdomains],
    [{ kind: 'custom_phase3_topics', unitTitle: 'Human Body', chapters: [{ title: 'Heart' }], status: 'pending' },
      [{ phase2Units: [{ ...unit, unitTitle: 'Other Unit' }, unit] }], '2', unit],
    [{ kind: 'custom_phase5_segments', unitTitle: 'Human Body', topics: [{ chapterTitle: 'Heart', topicTitle: 'Valves' }], status: 'pending' },
      [{ phase5SegmentsPromptForReport: mapping }], '4', mapping],
  ];
  for (const [prompt, history, phase, report] of cases) {
    const resolved = api.resolveOutlineInputReport(prompt, history);
    assert.equal(resolved.phase, phase);
    assert.equal(resolved.report, report);
    assert.equal(api.resolveOutlineInputReport(prompt, []), undefined);
    const html = renderInput(prompt, { onOpenReport() {} });
    const [start, end] = divSpan(html, 'data-engine-inline-input-actions');
    const actions = html.slice(start, end);
    const positions = ['open-report', 'submit', 'cancel']
      .map(action => actions.indexOf(`data-engine-inline-input-${action}`));
    assert.ok(positions[0] > 0 && positions[0] < positions[1] && positions[1] < positions[2]);
    assert.doesNotMatch(renderInput(prompt), /data-engine-inline-input-open-report/);
  }
  const topicsPrompt = cases[2][0];
  assert.equal(api.resolveOutlineInputReport(topicsPrompt, [{ phase2bReport: { ...unit, unitTitle: 'Unrelated' } }]), undefined);
  assert.equal(api.resolveOutlineInputReport(topicsPrompt, [{ phase3TopicsPromptForReport: unit }]).report, unit);
  assert.equal(api.resolveOutlineInputReport(cases[3][0], [{ phase4Report: mapping }]).report, mapping);
  // Restored forms resolve from restored report history without embedding a second copy of mapped content.
  const restored = api.fromStoredMessages(api.toStoredMessages([
    { id: 'report', role: 'assistant', text: '', phase2bReport: unit },
    { id: 'form', role: 'assistant', text: '', inlineInputPrompt: topicsPrompt },
  ]));
  assert.equal(api.resolveOutlineInputReport(restored[1].inlineInputPrompt, restored).phase, '2');

  const source = await readFile(new URL('../src/app/components/EnginePage.tsx', import.meta.url), 'utf8');
  assert.match(source, /resolveOutlineInputReport\(prompt, \[\.\.\.combinedOutlineHistory, \.\.\.messages\]\)/);
  assert.match(source, /clearActiveOutlinePhaseReports\(\);[\s\S]*?setLockedPhase2Domain\(lockedPhase2Domain\);/);
  for (const setter of ['setActivePhase1DomainReport', 'setActivePhase2AReport', 'setActivePhase2BReport', 'setActivePhase4Report']) {
    assert.ok(source.includes(setter), setter);
  }
});

test('Outline custom forms are the only bubble, with no Outline · Input Needed guidance bubble above them', async () => {
  const source = await readFile(new URL('../src/app/components/EnginePage.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /Define your custom \*\*/, 'the redundant guidance text is gone');
  for (const kind of ['custom_phase2_structure', 'custom_phase3_topics', 'custom_phase5_segments']) {
    const at = source.indexOf(`kind: '${kind}',`);
    assert.ok(at > 0, kind);
    const message = source.slice(source.lastIndexOf("role: 'assistant',", at), at);
    assert.match(message, /text: '',/, `${kind}: the message carries no text, so only the input card renders`);
  }
  // Empty-text messages still render their input card in every state, so answered forms keep one summary row.
  assert.match(source, /\(m\.inlineInputPrompt\.status === 'pending' \|\| !m\.text\.trim\(\)\) && \(\s*<EngineInlineInputBubble/);
});

test('segment videos preview at the image map size, with File name, Type, and Status below, and add buttons after the last video', () => {
  const html = renderInput({
    kind: 'present_segment_count',
    segmentId: 's-1',
    segmentTitle: 'People, Plants, Animals, and Places',
    suggestedCount: 3,
    uploadedVideos: [
      { id: 'v-1', name: 'heart_pumping.mp4', sourceKind: 'upload', fileUrl: 'https://pub-aura.r2.dev/v/heart_pumping.mp4', url: '' },
      { id: 'v-2', name: 'YouTube Video (dQw4w9WgXcQ)', sourceKind: 'url', fileUrl: '', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
    ],
    status: 'pending',
  });
  const [fileStart, fileEnd] = divSpan(html, 'data-engine-present-video-card="heart_pumping.mp4"');
  const fileCard = html.slice(fileStart, fileEnd);
  assert.match(fileCard, /^<div[^>]*><div data-engine-present-video-preview="true" class="bg-slate-950 p-1"><video src="https:\/\/pub-aura\.r2\.dev\/v\/heart_pumping\.mp4"[^>]*controls=""[^>]*class="aspect-video max-h-56 w-full/, 'uploaded files preview as a playable video at the image map size');
  const labels = [...fileCard.matchAll(/<dt[^>]*>([^<]+)<\/dt>/g)].map(match => match[1]);
  assert.deepEqual(labels, ['File name', 'Type', 'Status']);
  assert.match(fileCard, /data-engine-present-video-type[\s\S]*?MP4 file/);
  assert.match(fileCard, /data-engine-present-video-status[\s\S]*?Ready/);
  assert.match(fileCard, /aria-label="Delete heart_pumping\.mp4" title="Delete video" data-engine-present-video-delete="true"[^>]*><svg[^>]*lucide-trash2/);

  const [urlStart, urlEnd] = divSpan(html, 'data-engine-present-video-card="YouTube Video (dQw4w9WgXcQ)"');
  const urlCard = html.slice(urlStart, urlEnd);
  assert.match(urlCard, /<iframe src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ"[^>]*loading="lazy"[^>]*class="aspect-video max-h-56 w-full/, 'YouTube links preview as a lazy embedded player');
  assert.match(urlCard, /data-engine-present-video-type[\s\S]*?YouTube URL/);
  assert.match(urlCard, /title="https:\/\/www\.youtube\.com\/watch\?v=dQw4w9WgXcQ"/);

  const [, sectionEnd] = divSpan(html, 'data-engine-present-videos-section');
  const uploadButton = html.indexOf('data-engine-upload-present-video');
  const urlToggle = html.indexOf('data-engine-present-video-url-toggle');
  assert.ok(uploadButton > urlEnd && urlToggle > urlEnd && urlToggle < sectionEnd, 'Upload video and Add URL follow the last video');

  const empty = renderInput({ kind: 'present_segment_count', segmentId: 's-2', segmentTitle: 'Living Things', suggestedCount: 2, status: 'pending' });
  assert.match(empty, /data-engine-present-videos-section="true"><div class="mb-1\.5">[\s\S]*?<input[^>]*class="hidden"\/><div class="flex items-center gap-1\.5">/, 'with no videos the buttons sit right under the label');
});

test('YouTube and Vimeo previews always send a Referer so YouTube never shows Error 153', async () => {
  const renderLink = url =>
    renderInput({
      kind: 'present_segment_count',
      segmentId: 's-yt',
      segmentTitle: 'Music',
      suggestedCount: 2,
      uploadedVideos: [{ id: 'v-yt', name: 'Linked video', sourceKind: 'url', fileUrl: '', url }],
      status: 'pending',
    });
  const embedFor = html => html.match(/<iframe[^>]*>/)?.[0] ?? '';

  for (const url of [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com/watch?si=abc123&v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ?t=42',
    'https://www.youtube.com/shorts/dQw4w9WgXcQ',
    'https://www.youtube.com/live/dQw4w9WgXcQ',
    'https://m.youtube.com/watch?feature=share&v=dQw4w9WgXcQ',
  ]) {
    const iframe = embedFor(renderLink(url));
    assert.match(iframe, /src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ"/, `${url} embeds the player`);
    assert.match(iframe, /referrerPolicy="strict-origin-when-cross-origin"/, `${url} pins the referrer policy`);
  }
  const vimeo = embedFor(renderLink('https://vimeo.com/76979871'));
  assert.match(vimeo, /src="https:\/\/player\.vimeo\.com\/video\/76979871"[^>]*referrerPolicy="strict-origin-when-cross-origin"/);

  for (const file of ['src/app/components/engine/LessonPartView.tsx', 'src/app/components/engine/ObjectivesPartView.tsx', 'src/app/components/PresentationFramePage.tsx']) {
    const source = await readFile(new URL(`../${file}`, import.meta.url), 'utf8');
    const tags = source.match(/<iframe\s+[A-Za-z][^>]*\/>/g) ?? [];
    assert.ok(tags.length > 0, `${file}: found its embed iframes`);
    for (const tag of tags) {
      assert.match(tag, /referrerPolicy="strict-origin-when-cross-origin"/, `${file}: every video embed sends a Referer`);
    }
  }
});

test('report Feedback renders as a single Mediator input bubble with a message entry box, Open Report, Submit, and Cancel', async () => {
  const phase2Report = {
    unitId: 'u-rel-1',
    unitTitle: 'Unit 1: Religious Practices and their Moral Implications',
    chapters: [{ id: 'ch-1', chapter: 'Worship and Prayer' }],
  };
  const prompt = api.buildOutlineReportFeedbackInlinePrompt({
    phase: 2,
    unitId: phase2Report.unitId,
    unitTitle: phase2Report.unitTitle,
    report: phase2Report,
  });
  assert.equal(prompt.kind, 'report_feedback');
  assert.equal(prompt.stage, 'Outline');
  assert.equal(prompt.reportTitle, 'Phase 2: Course Structure');
  assert.equal(prompt.feedbackPhase, 2);
  assert.equal(prompt.status, 'pending');

  const html = renderInput(prompt, { onOpenReport: () => {} });
  assert.match(html, /data-engine-message-bubble-frame="mediator"/);
  assert.match(html, /data-engine-inline-input-badge[^>]*>Outline · Feedback</);
  assert.match(html, /data-engine-inline-input-title[^>]*>Phase 2: Course Structure</);
  assert.match(
    html,
    /data-engine-inline-input-subtitle[^>]*>Unit 1: Religious Practices and their Moral Implications</,
  );
  assert.match(
    html,
    /data-engine-inline-input-introduction[^>]*>Describe the specific edit you would like Aura to apply to this report\.</,
  );
  const [fieldsStart, fieldsEnd] = divSpan(html, 'data-engine-inline-input-fields');
  const fields = html.slice(fieldsStart, fieldsEnd);
  assert.match(fields, />Requested Edit</);
  assert.match(
    fields,
    /<textarea[^>]*data-engine-feedback-message-input="true"[^>]*aria-label="Requested edit"[^>]*placeholder="Type your requested edit for this report…"/,
  );
  assert.doesNotMatch(html, /Type your requested edit in the chat composer below/);
  assert.match(submitTag(html), /\sdisabled=""/, 'blank feedback keeps Submit disabled');

  const [actionsStart, actionsEnd] = divSpan(html, 'data-engine-inline-input-actions');
  const actions = html.slice(actionsStart, actionsEnd);
  const order = ['open-report', 'submit', 'cancel'].map(k =>
    actions.indexOf(`data-engine-inline-input-${k}`),
  );
  assert.ok(order[0] > 0 && order[0] < order[1] && order[1] < order[2]);
  assert.match(actions, /View the phase report being edited/);

  // Resolves every phase report from history without duplicating report payloads in storage.
  const phase4Report = {
    unitId: 'u-rel-1',
    unitTitle: 'Unit 1: Religious Practices and their Moral Implications',
    chapters: [
      {
        id: 'ch-1',
        chapter: 'Worship',
        topics: [
          { id: 'tp-1', title: 'Forms of Worship', headers: [] },
          { id: 'tp-2', title: 'Moral Lessons from Worship', headers: [] },
        ],
      },
    ],
  };
  const p4Prompt = api.buildOutlineReportFeedbackInlinePrompt({
    phase: 4,
    unitId: 'u-rel-1',
    unitTitle: phase4Report.unitTitle,
    focusedTopicKey: '0:1',
    report: phase4Report,
  });
  assert.equal(p4Prompt.targetTitle, 'Topic 1.2: Moral Lessons from Worship');
  const resolvedP4 = api.resolveReportFeedbackTarget(p4Prompt, [{ phase4Report }]);
  assert.equal(resolvedP4?.phase, 4);
  assert.equal(resolvedP4?.focusedTopicKey, '0:1');
  assert.equal(resolvedP4?.report, phase4Report);

  // Legacy stored feedback text upgrades into the single-bubble Mediator report_feedback card.
  const upgradedPending = api.fromStoredMessages([
    {
      id: 'a-feedback-legacy',
      role: 'assistant',
      stage: 'Outline',
      text: 'Please describe the edit to be made in **Phase 2: Course Structure — Religious Practices and their Moral Implications**.',
      created_at: '2026-04-20T00:00:00.000Z',
    },
  ]);
  assert.equal(upgradedPending[0].text, '');
  assert.equal(upgradedPending[0].inlineInputPrompt?.kind, 'report_feedback');
  assert.equal(upgradedPending[0].inlineInputPrompt?.status, 'pending');
  assert.equal(
    api.resolveReportFeedbackTarget(upgradedPending[0].inlineInputPrompt, [{ phase2bReport: phase2Report }])?.report,
    phase2Report,
  );

  const upgradedAnswered = api.fromStoredMessages([
    {
      id: 'a-feedback-old',
      role: 'assistant',
      stage: 'Outline',
      text: 'Please describe the edit to be made in **Phase 2: Course Structure — Religious Practices and their Moral Implications**.',
      created_at: '2026-04-20T00:00:00.000Z',
    },
    {
      id: 'u-reply',
      role: 'user',
      text: 'Add a chapter on Moral Responsibility in Society.',
      created_at: '2026-04-20T00:01:00.000Z',
    },
  ]);
  assert.equal(upgradedAnswered[0].text, '');
  assert.equal(upgradedAnswered[0].inlineInputPrompt?.status, 'submitted');
  assert.equal(
    upgradedAnswered[0].inlineInputPrompt?.submittedSummary,
    'Requested edit: Add a chapter on Moral Responsibility in Society.',
  );

  const engineSource = await readFile(
    new URL('../src/app/components/EnginePage.tsx', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(
    engineSource,
    /Please describe the edit to be made in \*\*/,
    'EnginePage never emits the plain text feedback prompt anymore',
  );
  const fnStart = engineSource.indexOf('const promptOutlineReportFeedback');
  const fnSlice = engineSource.slice(fnStart, engineSource.indexOf('const workspaceModeControl', fnStart));
  assert.match(fnSlice, /buildOutlineReportFeedbackInlinePrompt\(target\)/);
  assert.match(fnSlice, /text: '',\s*inlineInputPrompt: feedbackPrompt,/);
  assert.doesNotMatch(fnSlice, /taRef\.current\?\.focus/);
});

test('segment embeds preview at the image map size with referrerPolicy, show File name / Type / Status, and place Suggestions beside Upload embed(s)', () => {
  const segmentReport = {
    id: 's-1',
    title: 'Alveolar Gas Exchange',
    mediaPlan: [
      {
        kind: 'image',
        title: 'Alveolus Cutaway',
        gridLayout: 'landscape',
        imagePrompt: 'Clean cutaway diagram of an alveolus wrapped in capillaries, 10:7 landscape.',
        referenceSpec: 'Shows capillary contact.',
      },
      {
        kind: 'embed',
        title: 'Oxygen & Carbon Dioxide Diffusion Lab',
        embedPrompt:
          'Build a single-file .html interactive simulator in a non-scrolling 100vw x 100vh layout showing one alveolus beside a capillary, with left-side O2/CO2 concentration sliders, animated diffusing gas particles, live gradient meters, reset button, right-edge clearance, and no tabs, notes, or quizzes.',
        referenceSpec: 'Learners manipulate partial-pressure gradients to observe O2 and CO2 diffusion.',
      },
      {
        kind: 'embed',
        title: 'Capillary Surface Area Explorer',
        embedPrompt:
          'Build a single-file .html interactive simulator with a bottom slider adjusting alveolar wall folding and capillary density while live oxygen uptake bars respond in real time, with right-edge clearance and no tabs, notes, or quizzes.',
        referenceSpec: 'Demonstrates why millions of folded air sacs maximize gas exchange.',
      },
    ],
  };

  const html = renderInput({
    kind: 'present_segment_count',
    segmentId: 's-1',
    segmentTitle: 'Alveolar Gas Exchange',
    suggestedCount: 3,
    segmentReport,
    uploadedEmbeds: [
      {
        id: 'e-1',
        name: 'alveoli_diffusion.html',
        fileUrl: 'https://pub-aura.r2.dev/Coursework/Embed/Presentation/alveoli_diffusion.html',
      },
      {
        id: 'e-2',
        name: 'surface_area_sim.html',
        fileUrl: 'https://pub-aura.r2.dev/Coursework/Embed/Presentation/surface_area_sim.html',
        previewHtml: '<!doctype html><html><title>Surface Sim</title><body><canvas></canvas></body></html>',
      },
    ],
    status: 'pending',
  });

  const [card1Start, card1End] = divSpan(html, 'data-engine-present-embed-card="alveoli_diffusion.html"');
  const card1 = html.slice(card1Start, card1End);
  assert.match(
    card1,
    /^<div[^>]*><div data-engine-present-embed-preview="true" class="bg-slate-950 p-1"><div data-engine-embed-viewport="" style="position:relative;width:100%;aspect-ratio:16 \/ 9;overflow:hidden" class="aspect-video max-h-56 w-full[^"]*"><iframe src="https:\/\/pub-aura\.r2\.dev\/Coursework\/Embed\/Presentation\/alveoli_diffusion\.html"[^>]*referrerPolicy="strict-origin-when-cross-origin"/,
    'saved R2 .html embeds preview via iframe src at the image map size',
  );
  const labels = [...card1.matchAll(/<dt[^>]*>([^<]+)<\/dt>/g)].map(match => match[1]);
  assert.deepEqual(labels, ['File name', 'Type', 'Status']);
  assert.match(card1, /data-engine-present-embed-type[\s\S]*?HTML simulator/);
  assert.match(card1, /data-engine-present-embed-status[\s\S]*?Ready/);
  assert.match(
    card1,
    /aria-label="Delete alveoli_diffusion\.html" title="Delete embed" data-engine-present-embed-delete="true"[^>]*><svg[^>]*lucide-trash2/,
  );

  const [card2Start, card2End] = divSpan(html, 'data-engine-present-embed-card="surface_area_sim.html"');
  const card2 = html.slice(card2Start, card2End);
  assert.match(
    card2,
    /<iframe srcDoc="[^"]*Surface Sim[^"]*"[^>]*referrerPolicy="strict-origin-when-cross-origin"[^>]*sandbox="allow-scripts allow-forms"/,
    'freshly picked .html embeds preview immediately via sandboxed srcDoc',
  );

  const [embedsStart, embedsEnd] = divSpan(html, 'data-engine-present-embeds-section');
  const embedsSection = html.slice(embedsStart, embedsEnd);
  const addButton = html.indexOf('data-engine-upload-present-embed');
  const suggestionsButton = html.indexOf('data-engine-copy-embed-suggestions');
  assert.ok(
    addButton > card2End && suggestionsButton > addButton && suggestionsButton < embedsEnd,
    'Add another embed and Suggestions follow the last embed card',
  );
  assert.match(embedsSection, />Add another embed</);
  const suggestionsTag =
    embedsSection.match(/<button[^>]*data-engine-copy-embed-suggestions[^>]*>/)?.[0] ?? '';
  assert.doesNotMatch(suggestionsTag, /disabled=""/);
  assert.match(
    suggestionsTag,
    /title="Copy the 2 embed suggestions and prompts from the Phase 1 report"/,
    'only embed suggestions count',
  );

  const empty = renderInput({
    kind: 'present_segment_count',
    segmentId: 's-2',
    segmentTitle: 'Living Things',
    suggestedCount: 2,
    status: 'pending',
  });
  const [emptyStart, emptyEnd] = divSpan(empty, 'data-engine-present-embeds-section');
  const emptyEmbeds = empty.slice(emptyStart, emptyEnd);
  assert.match(
    emptyEmbeds,
    /<div class="flex items-center gap-1\.5"><button[^>]*data-engine-upload-present-embed[\s\S]*?>Upload embed\(s\)</,
    'with no embeds the Upload embed(s) button sits right under the label',
  );
  const disabledTag =
    emptyEmbeds.match(/<button[^>]*data-engine-copy-embed-suggestions[^>]*>/)?.[0] ?? '';
  assert.match(disabledTag, /disabled=""/);
  assert.match(disabledTag, /The Phase 1 report has no embed suggestions for this segment/);
});
