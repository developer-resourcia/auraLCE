import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
const bundle = await build({
  entryPoints: ['src/utils/engineChats.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});
const {
  buildChatTitlePrompt,
  buildHistoryTree,
  chatContentSignature,
  cleanAiChatTitle,
  detachOutlineWorkflowsFromChat,
  deriveChatTitle,
  fromStoredMessages,
  isSubstantiveUserPrompt,
  isUuid,
  purgeLegacyChatPersistence,
  resolveWorkspaceUuid,
  setWorkspaceUuidInStorage,
  shouldSummarizeChatTitle,
  toStoredMessages,
} = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

test('chat deletion detaches linked Outline workflows with an exact revision increment', async () => {
  const chatId = '00000000-0000-4000-8000-000000000001';
  const workflowId = '00000000-0000-4000-8000-000000000002';
  const updates = [];
  const client = {
    from(table) {
      assert.equal(table, 'Aura_OutlineWorkflows');
      let mode = '';
      let payload = null;
      const builder = {
        select() {
          mode = 'select';
          return builder;
        },
        update(value) {
          mode = 'update';
          payload = value;
          return builder;
        },
        eq(column, value) {
          if (mode === 'select') {
            assert.equal(column, 'chat_id');
            assert.equal(value, chatId);
            return Promise.resolve({
              data: [{ id: workflowId, revision: 7 }],
              error: null,
            });
          }
          if (column === 'id') {
            assert.equal(value, workflowId);
            return builder;
          }
          assert.equal(column, 'revision');
          assert.equal(value, 7);
          updates.push(payload);
          return Promise.resolve({ data: null, error: null });
        },
      };
      return builder;
    },
  };

  await detachOutlineWorkflowsFromChat(client, chatId);
  assert.deepEqual(updates, [{ chat_id: null, revision: 8 }]);
});

const reqBundle = await build({
  entryPoints: ['src/utils/engineRequestHandler.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});
const {
  buildRequestTargetSnapshot,
  isActionableGenerationPrompt,
  parseAnalyzedChatReply,
  sanitizeLlmJsonString,
  stripAuraActionBlock,
} = await import(`data:text/javascript;base64,${Buffer.from(reqBundle.outputFiles[0].text).toString('base64')}`);

const respBundle = await build({
  entryPoints: ['src/utils/engineResponseHandler.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});
const {
  MAX_GENERATION_PROMPT_CHARS,
  buildGeneratedResultCard,
  buildGenerationPromptFromAction,
  computeGeneratedResultStats,
  reconstructReviewProposalFromCard,
  resolveGenerationImagesForAction,
} = await import(`data:text/javascript;base64,${Buffer.from(respBundle.outputFiles[0].text).toString('base64')}`);

test('Engine sends instructions to real conversational AI and separates Forge Bot', async () => {
  const source = await readFile('src/app/components/EnginePage.tsx', 'utf8');
  assert.ok(source.includes('await requestEngineChat('));
  assert.ok(source.includes('const modelCatalogue: EngineModelSettings[] = DEFAULT_ENGINE_MODELS'));
  assert.ok(source.includes('model: selectedModel || DEFAULT_ENGINE_MODEL_ID'));
  assert.ok(source.includes('await replyInChat(text)'));
  assert.ok(!source.includes('AI planning is not connected yet'));
  assert.ok(!source.includes('useDurableEngineWorkspace'));
  assert.ok(!source.includes('suppressChatSaveRef'));
  assert.ok(!source.includes('aura.engine.'));
  assert.ok(!source.includes('SUGGESTIONS'));
  assert.ok(source.includes('chatController.current?.abort()'));
  assert.ok(source.includes("kind: m.isBot ? 'forge-bot' : 'aura'"));
  assert.ok(source.includes("name: m.isBot ? 'Forge Bot' : 'Aura'"));
  assert.ok(source.includes('onClick={insertDefaultMessages}'));
  assert.ok(source.includes('history: combinedOutlineHistory.filter('));
  assert.ok(source.includes('aria-expanded={modelMenuOpen}'));
  assert.ok(source.includes('{modelMenuOpen && ('));
  assert.ok(!source.includes('modelSelectorLocked = true'));
  assert.ok(!source.includes('LOCKED_ENGINE_MODEL_ID'));
  assert.match(
    source,
    /<nav aria-label="Mobile content stages"[\s\S]*?onClick=\{\(\) => \{ setContentMode\(mode\); setChatOpen\(false\); \}\}/,
    'mobile stage tabs switch out of full-screen mobile chat when tapped',
  );
  assert.ok(source.includes(".from('Aura_EngineChats')"));
  assert.ok(source.includes('buildHistoryTree(historyRows, subjectLookup)'));
});

test('hidden Engine workspaces cannot contend over authoritative Outline curriculum state', async () => {
  const source = await readFile('src/app/components/EnginePage.tsx', 'utf8');

  assert.match(
    source,
    /if \(!active\) return;\s*if \(!user\?\.id \|\| !selected\?\.subjectId\)/,
    'inactive workspaces must not load curriculum rows',
  );
  assert.match(
    source,
    /if \(\s*!active \|\|\s*!user\?\.id \|\|\s*!selected\?\.subjectId \|\|\s*!isUuid\(user\.id\)[\s\S]*?table: 'Aura_OutlineDomains'/,
    'inactive workspaces must not subscribe to curriculum revisions',
  );
  assert.match(
    source,
    /outlineWorkflowLoadedKey !== outlineWorkflowSourceKey[\s\S]*?hasOutlineCurriculumArtifacts\(currentSessionOutlineHistory\)/,
    'curriculum persistence must wait for the current source state to load',
  );
  assert.match(
    source,
    /messages\.filter\(message => !message\.createdAt\)/,
    'restored chat reports must remain display-only and never repopulate fresh curriculum tables',
  );
  assert.match(
    source,
    /localMsg && !localMsg\.createdAt[\s\S]*?createdAt: undefined/,
    'same-tab realtime echoes must preserve fresh report messages as current-session curriculum artifacts',
  );
  assert.match(
    source,
    /phaseNumber === 1 && report[\s\S]*?phase1Domains: \[report as EngineOutlinePhase1DomainReport\][\s\S]*?saveOutlineCurriculumFromHistory\(\s*supabase,\s*historyForSave/,
    'approving a visible Phase 1 card must repair a candidate missed by background persistence',
  );
  assert.match(
    source,
    /saveOutlineCurriculumFromHistory\([\s\S]*?subjectId: selected\.subjectId,[\s\S]*?sourceId: librarySourceId/,
    'new session reports must save through the four-table curriculum adapter',
  );
  assert.match(
    source,
    /createdAt: undefined,\s*proposalStatus: decision/,
    'approving a restored Phase 6 card must promote that decision into current authoritative state',
  );
  assert.match(
    source,
    /findOutlineReport\(refreshed, \{\s*phase: 6,\s*proposalId: resolvedProposal\.proposalId,\s*report: canonicalOutline,[\s\S]*?phase6Report\.status !== 'approved'/,
    'Phase 6 approval must verify the exact report atomically approved by the receipt trigger',
  );
  assert.match(
    source,
    /Approval was saved, but the Outline workflow needs to be refreshed/,
    'post-commit reconciliation failures must not be reported as rolled-back approvals',
  );
  assert.match(
    source,
    /historyWithCanonicalPhase6[\s\S]*?proposalId: commitProposalId[\s\S]*?after: canonicalOutline[\s\S]*?saveOutlineCurriculumFromHistory\([\s\S]*?preparedPhase6Report[\s\S]*?await reviewSession\.resolve\(decision\)/,
    'the canonical Phase 6 candidate must be persisted and verified before the Review commit',
  );
  assert.match(
    source,
    /effectiveOutlineWorkflow\s*=\s*phase6Card\?\.outlineWorkflow\s*\?\?\s*inferPhase6OutlineWorkflow\(loadedCurriculum/,
    'legacy or restored Phase 6 cards must infer their workflow identity from curriculum state before approval',
  );
  assert.match(
    source,
    /await decidePhaseReport\(\s*6,\s*'rejected',\s*canonicalDeclinedOutline,\s*targetProposal\.proposalId,\s*\);[\s\S]*?updateEngineGenerationStatus\(supabase/,
    'declining a Phase 6 proposal must reject the report before mutating card status',
  );
  assert.match(
    source,
    /if \(!active \|\| !parsingIds\.length \|\| !selected\) return;/,
    'inactive Engine workspaces must not keep bibliography polling alive',
  );
  assert.match(
    source,
    /useSubjectRoom\(\s*active \? selected\?\.subjectId : null,/,
    'inactive Engine workspaces must disconnect their dedicated collaboration client',
  );
});

test('Outline to-do warnings retry only the affected task inline and cannot fall through to Phase 6', async () => {
  const source = await readFile('src/app/components/EnginePage.tsx', 'utf8');

  assert.match(
    source,
    /outlineTaskRetry\?: \{\s*phase: 4 \| 5;\s*reportMessageId: string;\s*unitId: string;\s*unitTitle: string;\s*taskKey: string;\s*chapterId: string;\s*topicId: string;/,
  );
  assert.match(source, /focusedDomainTitle = outlineTaskRetry\.unitTitle/);
  assert.match(
    source,
    /outlineTaskRetry\?\.phase === 5[\s\S]*?phase4Completed = true;[\s\S]*?phase5Completed = false;/,
  );
  assert.match(
    source,
    /resolveOutlinePhase5RetryTarget\(allTargets, outlineTaskRetry\)/,
    'Phase 5 retry must resolve the exact failed Segment identity rather than all pending tasks',
  );
  assert.match(source, /isOutlinePhase5ReportComplete\(currentReport\)[\s\S]*?buildPhase5CompletionSummaryText/);
  assert.match(source, /tasks\.find\(task => task\.status === 'paused'\)/);
  assert.match(
    source,
    /phase: 4,\s*reportMessageId: m\.id,\s*unitId: report\.unitId,\s*unitTitle: report\.unitTitle,\s*taskKey: affectedTask\.key,\s*chapterId: affectedTask\.chapterId,\s*topicId: affectedTask\.topicId/,
  );
  assert.match(
    source,
    /phase: 5,\s*reportMessageId: m\.id,\s*unitId: report\.unitId,\s*unitTitle: report\.unitTitle,\s*taskKey: affectedTask\.key,\s*chapterId: affectedTask\.chapterId,\s*topicId: affectedTask\.topicId,\s*segmentId: affectedTask\.segmentId/,
  );
  assert.match(source, /isOutlinePhase4ReportComplete\(currentReport\)[\s\S]*?buildCompletionSummaryText/);
  assert.match(
    source,
    /currentReport = mergeOutlinePhase4TopicIntoReport\([\s\S]*?requireSourceEvidence: true,[\s\S]*?\);\s*remainingKeys = nextRemainingKeys;/,
    'a failed source validation must throw before removing the affected topic from the retry queue',
  );
  assert.match(source, /acquireOutlineTaskRetryLock\(outlineTaskRetryInFlight, retryKey\)/);
  assert.match(source, /data-engine-retry-phase4-task=\{task\.key\}/);
  assert.match(source, /data-engine-info-phase4-task=\{task\.key\}/);
  assert.match(source, /data-engine-retry-phase5-task=\{task\.key\}/);
  assert.match(source, /data-engine-info-phase5-task=\{task\.key\}/);
  assert.match(source, /data-engine-task-error-dialog/);
  assert.doesNotMatch(
    source,
    /const promptText = 'Resume Phase 5 Segmentation from the next unsegmented topic\.'/,
  );
  assert.doesNotMatch(
    source,
    /const promptText = 'Resume Phase 4 Mapping from the next unmapped topic\.'/,
  );

  const taskListPhases = [...source.matchAll(/data-engine-phase(\d)-task-list/g)].map(match => Number(match[1]));
  assert.deepEqual(
    [...new Set(taskListPhases)].sort(),
    [4, 5],
    'only Phases 4 and 5 currently expose Outline per-task to-do lists',
  );
});

test('stale running reports cannot hide loading feedback for later Outline phases or Units', async () => {
  const source = await readFile('src/app/components/EnginePage.tsx', 'utf8');

  assert.match(source, /const \[inlineOutlineProgressVisible, setInlineOutlineProgressVisible\] = useState\(false\)/);
  assert.match(source, /\{thinking && retryingErrorIds\.size === 0 && !inlineOutlineProgressVisible && \(/);
  assert.doesNotMatch(
    source,
    /thinking &&\s*!visibleMessages\.some\([\s\S]*?phase5Report\?\.progress\?\.status === 'running'/,
    'historical report state must not control feedback visibility for the current request',
  );
  assert.match(
    source,
    /if \(confirmedPhase3Report[\s\S]*?setInlineOutlineProgressVisible\(true\)/,
  );
  assert.match(
    source,
    /if \(confirmedPhase4Report[\s\S]*?setInlineOutlineProgressVisible\(true\)/,
  );
  assert.match(
    source,
    /setThinking\(true\);\s*setInlineOutlineProgressVisible\(false\);\s*setThinkingPhrase\(ENGINE_PROGRESS\.preparingGeneration\)/,
    'Phase 6 proposal generation must always use the visible chat loading indicator',
  );
});

test('chat failures use one retryable support card with detailed expandable diagnostics', async () => {
  const source = await readFile('src/app/components/EnginePage.tsx', 'utf8');

  assert.match(source, /Aura couldn(?:'|&apos;)t finish this request/);
  assert.match(source, /data-engine-contact-support/);
  assert.match(source, /data-engine-retry-error=\{m\.id\}/);
  assert.match(source, /Retrying your request/);
  assert.match(source, /generationInFlight\.current \|\| retryingErrorIds\.has\(messageId\)/);
  assert.match(source, /previous\.filter\(message => message\.id !== messageId\)/);
  assert.match(source, /data-engine-error-info-button/);
  assert.match(source, /data-engine-error-diagnostics/);
  assert.match(source, /data-engine-copy-diagnostics/);
  for (const detail of [
    'Request diagnostics',
    'HTTP status',
    'Requested model',
    'Backend model',
    'Vertex location',
    'Prompt size',
    'Elapsed time',
    'Server error',
    'Likely causes',
    'Recommended checks',
  ]) {
    assert.ok(source.includes(detail), `missing diagnostic detail: ${detail}`);
  }
});

test('Engine progress feedback uses truthful operation milestones instead of timer-only AI claims', async () => {
  const source = await readFile('src/app/components/EnginePage.tsx', 'utf8');

  for (const milestone of [
    'Preparing request',
    'Loading relevant context',
    'Sending request to model',
    'Awaiting Aura response',
    'Response received · validating structure',
    'Preparing generation request',
    'Resolving attached source material',
    'Request sent · awaiting generated output',
    'Generated output received · validating',
    'Compiling confirmed curriculum',
    'Applying custom Bibliography content',
    'Validating compiled outline',
    'Preparing Review',
    'Finalizing result',
  ]) {
    assert.ok(source.includes(`'${milestone}'`), `missing progress milestone: ${milestone}`);
  }
  assert.doesNotMatch(source, /THINKING_PHRASES|setTimeout\(\(\) => setThinkingPhrase/);
  assert.match(source, /role="status"\s*aria-live="polite"\s*aria-atomic="true"/);
});

test('chat transport uses authenticated backend and does not write content', async () => {
  const source = await readFile('src/utils/engineChatTransport.ts', 'utf8');
  assert.ok(source.includes('/gemini-chat'));
  assert.ok(source.includes('Bearer ${data.session.access_token}'));
  assert.match(source, /input\.history\s*\.slice\(-16\)/);
  assert.ok(source.includes('AbortSignal.timeout(125000)'));
  assert.ok(source.includes('const historyBudget = 36000'));
  assert.ok(source.includes('getStageAnalysisPrompt'));
  assert.ok(!source.includes('.update('));
  assert.ok(!source.includes('.insert('));
});

test('engineChats persists Forge Bot messages and groups History by unique workspace_id -> stage -> chats', () => {
  const mem = new Map();
  const storage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
  };
  const defaultWsUuid = resolveWorkspaceUuid('default', storage);
  assert.ok(isUuid(defaultWsUuid));
  assert.equal(resolveWorkspaceUuid('default', storage), defaultWsUuid);

  const stored = toStoredMessages(
    [
      { id: 'u-1', role: 'user', text: 'Create 5 MCQs on Quadratic Equations' },
      {
        id: 'bot-1',
        role: 'assistant',
        isBot: true,
        text: 'Pick a chapter below:',
        choiceAction: 'file',
        choices: [{ id: 'res:1', label: 'Chapter 1', hint: '2 items' }],
      },
    ],
    'Resource',
    'gemini-2.5-flash',
  );
  assert.equal(stored.length, 2);
  assert.equal(stored[0].model, 'gemini-2.5-flash');
  assert.equal(stored[1].is_bot, true);
  assert.equal(stored[1].choice_action, 'file');
  assert.equal(stored[1].model, undefined);

  const roundTrip = fromStoredMessages(stored);
  assert.equal(roundTrip[1].isBot, true);
  assert.equal(roundTrip[1].choiceAction, 'file');
  assert.equal(roundTrip[1].choices?.length, 1);

  const wsA = '11111111-1111-4111-8111-111111111111';
  const wsB = '22222222-2222-4222-8222-222222222222';
  const subjId = '33333333-3333-4333-8333-333333333333';
  const lookup = new Map([[subjId, { subjectName: 'History', className: 'Grade 4' }]]);
  const tree = buildHistoryTree(
    [
      {
        id: 'chat-a1',
        workspace_id: wsA,
        subject_id: subjId,
        stage: 'Resource',
        title: deriveChatTitle('Ancient Civilizations Resource'),
        updated_at: '2026-10-14T10:00:00.000Z',
      },
      {
        id: 'chat-b1',
        workspace_id: wsB,
        subject_id: subjId,
        stage: 'Practice',
        title: deriveChatTitle('World History Practice'),
        updated_at: '2026-10-14T12:00:00.000Z',
      },
    ],
    lookup,
    new Date('2026-10-14T15:00:00.000Z'),
  );
  // Both workspaces have the same display name "History (Grade 4)", but stay separate by workspace_id!
  assert.equal(tree.length, 2);
  assert.equal(tree[0].id, wsB);
  assert.equal(tree[0].name, 'History (Grade 4)');
  assert.equal(tree[1].id, wsA);
  assert.equal(tree[1].name, 'History (Grade 4)');

  // Greetings alone do not become the title or trigger AI title generation
  assert.equal(isSubstantiveUserPrompt('Hi'), false);
  assert.equal(isSubstantiveUserPrompt('Hello!'), false);
  assert.equal(deriveChatTitle([{ role: 'user', text: 'Hi' }], 'Resource chat'), 'Resource chat');
  assert.equal(shouldSummarizeChatTitle(['Hi'], 0), null);

  // 1st substantive message triggers milestone 1; 3rd message refines at milestone 3
  assert.equal(shouldSummarizeChatTitle(['Hi', 'Create 5 MCQs on fractions'], 0), 1);
  assert.equal(shouldSummarizeChatTitle(['Hi', 'Create 5 MCQs on fractions'], 1), null);
  assert.equal(
    shouldSummarizeChatTitle(['Hi', 'Create 5 MCQs on fractions', 'Include word problems too'], 1),
    3,
  );
  assert.equal(
    shouldSummarizeChatTitle(['Hi', 'Create 5 MCQs on fractions', 'Include word problems too'], 3),
    null,
  );
  assert.equal(cleanAiChatTitle('Title: "Fraction Word Problem MCQs."', 'Fallback'), 'Fraction Word Problem MCQs');
  assert.ok(buildChatTitlePrompt(['Create 5 MCQs on fractions'], 'Practice', 'Math (Grade 4)').includes('Stage: Practice'));

  // Legacy persistence cleanup & deterministic signature
  const sig1 = chatContentSignature('Resource', [{ id: '1', role: 'user', text: 'Hello' }]);
  const sig2 = chatContentSignature('Resource', [{ id: '1', role: 'user', text: 'Hello', createdAt: '2099-01-01' }]);
  assert.equal(sig1, sig2);

  const mockStoreMap = new Map([
    ['aura.engine.workspaceUuid.default', 'legacy-uuid'],
    ['engine.chat.old', '123'],
    ['engine.history.old', '456'],
    ['engine.workspace.closed-tab.session', '{"chatId":"not-a-uuid"}'],
    ['engine.session', JSON.stringify({ chatId: 'legacy-non-uuid', workspaceUuid: 'bad', workspace_name: 'Old', res: 2 })],
  ]);
  const fullStorage = {
    get length() { return mockStoreMap.size; },
    key: (i) => Array.from(mockStoreMap.keys())[i] ?? null,
    getItem: (k) => mockStoreMap.get(k) ?? null,
    setItem: (k, v) => mockStoreMap.set(k, v),
    removeItem: (k) => mockStoreMap.delete(k),
  };
  purgeLegacyChatPersistence(['default'], fullStorage);
  assert.equal(mockStoreMap.has('aura.engine.workspaceUuid.default'), false);
  assert.equal(mockStoreMap.has('engine.chat.old'), false);
  assert.equal(mockStoreMap.has('engine.history.old'), false);
  assert.equal(mockStoreMap.has('engine.workspace.closed-tab.session'), false);
  const cleanedSession = JSON.parse(mockStoreMap.get('engine.session'));
  assert.equal(cleanedSession.chatId, undefined);
  assert.equal(cleanedSession.workspaceUuid, undefined);
  assert.equal(cleanedSession.workspace_name, undefined);
  assert.equal(cleanedSession.res, 2);

  const nextUuid = setWorkspaceUuidInStorage('default', '11111111-1111-4111-8111-111111111111', fullStorage);
  assert.equal(nextUuid, '11111111-1111-4111-8111-111111111111');
  assert.equal(mockStoreMap.get('engine.workspaceUuid'), '11111111-1111-4111-8111-111111111111');
});

test('Step 1 Request Handling (Analyze -> Confirm) classifies intent, strips <aura_action>, and persists Confirm card state', () => {
  assert.equal(isActionableGenerationPrompt('Hi there!'), false);
  assert.equal(isActionableGenerationPrompt('What is a quadratic equation?'), false);
  assert.equal(isActionableGenerationPrompt('Create 5 MCQs on Quadratic Equations'), true);

  const targetUuid = '44444444-4444-4444-8444-444444444444';
  const readySnapshot = buildRequestTargetSnapshot({
    stage: 'Practice',
    className: 'Grade 8',
    subjectName: 'Math',
    chapterTitle: 'Quadratic Equations',
    targetId: targetUuid,
  });
  assert.equal(readySnapshot.targetReady, true);
  assert.equal(readySnapshot.targetId, targetUuid);
  assert.equal(readySnapshot.targetLabel, 'Practice · Quadratic Equations');

  const parsedConfirm = parseAnalyzedChatReply({
    rawReply:
      'I can generate 5 practice MCQs for **Quadratic Equations**.\n<aura_action>{"intent":"confirm_generation","summary":"Generate 5 MCQs on Quadratic Equations","refinedPrompt":"Create 5 MCQs on Quadratic Equations with detailed step-by-step explanations","proposal":{"title":"5 Practice MCQs on Quadratic Equations","objective":"Assess understanding of roots, discriminant, and factoring.","breakdown":[{"label":"Factoring & Roots","count":"3 MCQs","details":"Solving standard quadratic equations by factoring."},{"label":"Discriminant","count":"2 MCQs","details":"Nature of roots using b^2 - 4ac."}],"approach":["Include step-by-step explanations for each question"],"notes":"Reply in chat to adjust topics or difficulty."}}</aura_action>',
    userPrompt: 'Create 5 MCQs on Quadratic Equations',
    snapshot: readySnapshot,
    model: 'gemini-2.5-flash',
  });
  assert.equal(parsedConfirm.intent, 'confirm_generation');
  assert.equal(parsedConfirm.text, 'I can generate 5 practice MCQs for **Quadratic Equations**.');
  assert.equal(parsedConfirm.confirmAction?.targetId, targetUuid);
  assert.equal(parsedConfirm.confirmAction?.stage, 'Practice');
  assert.equal(parsedConfirm.confirmAction?.status, 'pending');
  assert.equal(parsedConfirm.confirmAction?.summary, 'Generate 5 MCQs on Quadratic Equations');
  assert.equal(parsedConfirm.confirmAction?.proposal.title, 'Practice MCQs on Quadratic Equations');
  assert.equal(parsedConfirm.confirmAction?.proposal.breakdown.length, 2);
  assert.equal(parsedConfirm.confirmAction?.proposal.breakdown[0].count, '3 MCQs');
  assert.equal(parsedConfirm.confirmAction?.proposal.approach.length, 1);

  // Persists confirm_action through toStoredMessages / fromStoredMessages and updates signature on status change
  const storedWithConfirm = toStoredMessages([
    {
      id: 'a-confirm-1',
      role: 'assistant',
      text: parsedConfirm.text,
      confirmAction: parsedConfirm.confirmAction,
    },
  ], 'Practice', 'gemini-2.5-flash');
  assert.equal(storedWithConfirm[0].confirm_action?.status, 'pending');
  const restoredWithConfirm = fromStoredMessages(storedWithConfirm);
  assert.equal(restoredWithConfirm[0].confirmAction?.targetId, targetUuid);
  const sigPending = chatContentSignature('Practice', restoredWithConfirm);
  const sigConfirmed = chatContentSignature('Practice', [
    {
      ...restoredWithConfirm[0],
      confirmAction: { ...restoredWithConfirm[0].confirmAction, status: 'confirmed' },
    },
  ]);
  assert.notEqual(sigPending, sigConfirmed);

  // Missing target produces needs_target with helpful navigation choices
  const missingChapterSnapshot = buildRequestTargetSnapshot({
    stage: 'Resource',
    className: 'Grade 8',
    subjectName: 'Math',
    chapterTitle: null,
    targetId: null,
  });
  assert.equal(missingChapterSnapshot.targetReady, false);
  const parsedMissing = parseAnalyzedChatReply({
    rawReply: 'Please select a chapter first.\n<aura_action>{"intent":"needs_target"}</aura_action>',
    userPrompt: 'Generate a study guide resource',
    snapshot: missingChapterSnapshot,
    model: 'gemini-2.5-flash',
  });
  assert.equal(parsedMissing.intent, 'needs_target');
  assert.equal(parsedMissing.confirmAction, undefined);
  assert.equal(parsedMissing.missingTargetChoices?.[0]?.id, 'pickChapter');

  // Iterative proposal refinement in chat updates the proposal and preserves prior instructions
  const refinedReply = parseAnalyzedChatReply({
    rawReply: 'Updated the proposal to include 5 scenario-based questions.',
    userPrompt: 'Make 5 of them scenario-based word problems',
    snapshot: readySnapshot,
    model: 'gemini-2.5-flash',
    previousProposal: parsedConfirm.confirmAction,
  });
  assert.equal(refinedReply.intent, 'confirm_generation');
  assert.ok(refinedReply.confirmAction?.refinedPrompt.includes('Create 5 MCQs on Quadratic Equations'));
  assert.ok(refinedReply.confirmAction?.refinedPrompt.includes('Make 5 of them scenario-based word problems'));
});

const attachBundle = await build({
  entryPoints: ['src/utils/engineChatAttachments.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['pdfjs-dist*'],
  write: false,
});
const attachMod = { exports: {} };
new Function('module', 'exports', 'require', attachBundle.outputFiles[0].text)(attachMod, attachMod.exports, require);
const {
  MAX_CHAT_ATTACHMENTS,
  MAX_CHARS_PER_ATTACHMENT,
  MAX_OUTLINE_SYLLABUS_CHARS,
  appendAttachmentsToRefinedPrompt,
  buildAttachmentContextPayload,
  buildUserR2ChatFolder,
  extractTextFromDocxXml,
  formatAttachmentSize,
  formatUploadedFileName,
  fromEngineFileRow,
  getFileExtension,
  isImageChatFile,
  isSupportedChatFile,
  normalizeEngineFilesList,
  normalizeImageMimeType,
  prependCurriculumStructureIndex,
  toAttachmentMeta,
  toEngineFileInsert,
} = attachMod.exports;

test('Chat attachments extract DOCX/text cleanly, enforce 5-file and 20k-char limits, and persist saved files in Aura_EngineFiles', async () => {
  assert.equal(MAX_CHAT_ATTACHMENTS, 5);
  assert.equal(MAX_CHARS_PER_ATTACHMENT, 20000);
  assert.equal(getFileExtension('Chapter_1_Notes.PDF'), 'pdf');
  assert.equal(isSupportedChatFile('Chapter_1_Notes.PDF'), true);
  assert.equal(isSupportedChatFile('Syllabus.docx'), true);
  assert.equal(isSupportedChatFile('diagram.png'), true);
  assert.equal(isSupportedChatFile('photo.jpg'), true);
  assert.equal(isSupportedChatFile('chart.webp'), true);
  assert.equal(isImageChatFile('diagram.png'), true);
  assert.equal(isImageChatFile('Syllabus.docx'), false);
  assert.equal(normalizeImageMimeType('photo.jpg'), 'image/jpeg');
  assert.equal(isSupportedChatFile('malware.exe'), false);
  assert.equal(formatAttachmentSize(2048), '2 KB');
  assert.equal(formatUploadedFileName('National-Pre-Tertiary-Learning.pdf'), 'National Pre Tertiary Learning');
  assert.equal(formatUploadedFileName('CONTEXT_SESSION_MANAGEMENT.md'), 'Context Session Management');
  assert.equal(formatUploadedFileName('REQUEST_HANDLING_FLOW.md'), 'Request Handling Flow');
  assert.equal(formatUploadedFileName('grade8Curriculum_v2.docx'), 'Grade 8 Curriculum V2');
  assert.equal(formatUploadedFileName('pdf_and_json_api_guide.txt'), 'PDF And JSON API Guide');

  const sampleDocxXml =
    '<w:document><w:body><w:p><w:r><w:t>Quadratic Equations</w:t></w:r></w:p><w:p><w:r><w:t>Standard form: ax^2 + bx + c = 0 &amp; roots</w:t></w:r></w:p></w:body></w:document>';
  assert.equal(
    extractTextFromDocxXml(sampleDocxXml),
    'Quadratic Equations\nStandard form: ax^2 + bx + c = 0 & roots',
  );

  const readyItems = [
    {
      id: 'att-1',
      name: 'Notes.md',
      ext: 'md',
      kind: 'upload',
      size: 4096,
      url: 'https://pub-r2.example.com/Engine/ChatFiles/user-1/Notes.md',
      mimeType: 'text/markdown',
      createdAt: '2026-10-15T10:00:00.000Z',
      status: 'ready',
      content: 'A'.repeat(25000),
      charCount: 25000,
    },
    {
      id: 'att-src-1',
      name: 'Grade 8 Algebra Textbook',
      ext: 'md',
      kind: 'source',
      sourceFileId: 'src-uuid-1',
      status: 'ready',
      content: '# Chapter 1: Factoring\nKey concepts and examples.',
      charCount: 49,
    },
  ];

  const payload = buildAttachmentContextPayload([
    ...readyItems,
    {
      id: 'att-img-1',
      name: 'Cell Diagram',
      ext: 'png',
      kind: 'upload',
      size: 12000,
      mimeType: 'image/png',
      status: 'ready',
      content: '[Attached Image: Cell Diagram (PNG)]',
      imageDataBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    },
  ]);
  assert.equal(payload.length, 3);
  assert.equal(payload[0].excerpt.length, 20000);
  assert.equal(payload[0].truncated, true);
  assert.equal(payload[1].kind, 'source');
  assert.equal(payload[2].isImage, true);
  assert.equal(payload[2].mimeType, 'image/png');
  assert.ok(payload[2].imageDataBase64.startsWith('iVBOR'));

  // Outline syllabus uploads prepend a full-document structural index across all Strands (even past 20k chars) and allow up to MAX_OUTLINE_SYLLABUS_CHARS
  const longMultiStrandSyllabus = [
    'Strand 1: God, His Creation and Attributes',
    'Sub-strand 1: God the Creator',
    'A'.repeat(12000),
    'Strand 2: Religious Practices and Their Moral Implications',
    'A'.repeat(12000),
    'Strand 3: Religious Leaders and Personalities',
    'A'.repeat(12000),
    'Strand 4: The Family, Authority and Obedience',
    'Sub-strand 1: Roles of Family Members',
  ].join('\n');
  const indexedSyllabus = prependCurriculumStructureIndex(longMultiStrandSyllabus, 'RME_Syllabus.pdf');
  assert.match(indexedSyllabus, /Complete End-to-End Structural Index/);
  assert.ok(indexedSyllabus.indexOf('Strand 4: The Family, Authority and Obedience') < 1000, 'Strand 4 appears near top of structural index');
  const outlinePayload = buildAttachmentContextPayload(
    [
      {
        id: 'att-syl',
        name: 'RME Syllabus',
        ext: 'pdf',
        kind: 'upload',
        status: 'ready',
        content: indexedSyllabus.slice(0, MAX_OUTLINE_SYLLABUS_CHARS),
        charCount: longMultiStrandSyllabus.length,
      },
    ],
    { stage: 'Outline' },
  );
  assert.ok(outlinePayload[0].excerpt.length > 35000, 'Outline syllabus excerpt retains content well past 20k chars');

  const enrichedPrompt = appendAttachmentsToRefinedPrompt('Create 10 MCQs on Chapter 1', readyItems);
  assert.ok(enrichedPrompt.includes('--- ATTACHED REFERENCE FILES ---'));
  assert.ok(enrichedPrompt.includes('Grade 8 Algebra Textbook (Subject Source)'));

  const uploadMeta = toAttachmentMeta(readyItems[0]);
  assert.equal('content' in uploadMeta, false);
  assert.equal(uploadMeta.url, 'https://pub-r2.example.com/Engine/ChatFiles/user-1/Notes.md');
  assert.equal(uploadMeta.mimeType, 'text/markdown');

  const meta = toAttachmentMeta(readyItems[1]);
  assert.equal('content' in meta, false);
  assert.equal(meta.kind, 'source');
  assert.equal(meta.sourceFileId, 'src-uuid-1');

  const storedMsg = toStoredMessages(
    [{ id: 'u-att-1', role: 'user', text: 'Use this source', attachments: [uploadMeta, meta] }],
    'Practice',
    'gemini-2.5-flash',
  );
  assert.equal(storedMsg[0].attachments?.length, 2);
  assert.equal(storedMsg[0].attachments?.[0].url, 'https://pub-r2.example.com/Engine/ChatFiles/user-1/Notes.md');
  assert.equal(storedMsg[0].attachments?.[1].kind, 'source');
  assert.equal(storedMsg[0].attachments?.[1].sourceFileId, 'src-uuid-1');
  const restoredMsg = fromStoredMessages(storedMsg);
  assert.equal(restoredMsg[0].attachments?.[0].url, 'https://pub-r2.example.com/Engine/ChatFiles/user-1/Notes.md');
  assert.equal(restoredMsg[0].attachments?.[1].name, 'Grade 8 Algebra Textbook');

  const savePromptMsg = toStoredMessages(
    [
      {
        id: 'b-save-1',
        role: 'assistant',
        isBot: true,
        text: '2 files have been uploaded.',
        saveFilesPrompt: {
          files: [
            {
              entryId: 'att-1',
              name: 'Notes.md',
              ext: 'md',
              size: 4096,
              mimeType: 'text/markdown',
              createdAt: '2026-10-15T10:00:00.000Z',
            },
          ],
          selectedIds: ['att-1'],
          status: 'pending',
        },
      },
    ],
    'Practice',
    'gemini-2.5-flash',
  );
  const restoredSavePrompt = fromStoredMessages(savePromptMsg);
  assert.equal(restoredSavePrompt[0].saveFilesPrompt?.status, 'pending');
  assert.deepEqual(restoredSavePrompt[0].saveFilesPrompt?.selectedIds, ['att-1']);

  const userId = '550e8400-e29b-41d4-a716-446655440000';
  assert.equal(buildUserR2ChatFolder(userId), `Engine/ChatFiles/${userId}`);

  const insertPayload = toEngineFileInsert(userId, {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Grade8_Curriculum.pdf',
    ext: 'pdf',
    url: 'https://pub-r2.example.com/Engine/ChatFiles/user-1/Grade8_Curriculum.pdf',
    size: 102400,
    charCount: 15000,
    mimeType: 'application/pdf',
    createdAt: '2026-10-15T12:05:00.000Z',
  });
  assert.equal(insertPayload.user_id, userId);
  assert.equal(insertPayload.storage_url, 'https://pub-r2.example.com/Engine/ChatFiles/user-1/Grade8_Curriculum.pdf');
  assert.equal(insertPayload.size_bytes, 102400);
  assert.equal(insertPayload.char_count, 15000);

  const mappedFile = fromEngineFileRow(insertPayload);
  assert.equal(mappedFile?.name, 'Grade8_Curriculum.pdf');
  assert.equal(mappedFile?.url, 'https://pub-r2.example.com/Engine/ChatFiles/user-1/Grade8_Curriculum.pdf');

  const normalizedFiles = normalizeEngineFilesList([
    {
      id: '11111111-1111-4111-8111-111111111111',
      user_id: userId,
      name: 'Notes.md',
      ext: 'md',
      mime_type: 'text/markdown',
      size_bytes: 4096,
      char_count: 1200,
      storage_url: 'https://pub-r2.example.com/Engine/ChatFiles/user-1/Notes.md',
      created_at: '2026-10-15T10:00:00.000Z',
    },
    insertPayload,
  ]);
  assert.equal(normalizedFiles.length, 2);
  assert.equal(normalizedFiles[0].name, 'Grade8_Curriculum.pdf');
  assert.equal(normalizedFiles[1].name, 'Notes.md');

  const filesSql = await readFile('supabase/sql/chats/03_engine_files_table.sql', 'utf8');
  assert.ok(filesSql.includes('create table if not exists public."Aura_EngineFiles"'));
  assert.ok(filesSql.includes('auth.uid() = user_id'));
  assert.ok(filesSql.includes('supabase_realtime'));

  const engineSource = await readFile('src/app/components/EnginePage.tsx', 'utf8');
  assert.ok(engineSource.includes("from('Aura_EngineFiles')"));
  assert.ok(engineSource.includes('data-engine-attach-menu'));
  assert.ok(engineSource.includes('Upload from computer'));
  assert.ok(engineSource.includes('Attach from Uploaded Files'));
  assert.ok(engineSource.includes('Attach from Subject Sources'));
  assert.ok(engineSource.includes('data-engine-attachment-chip'));
  assert.ok(engineSource.includes('data-engine-save-files-prompt'));
  assert.ok(engineSource.includes('Save to Files for future use'));
  assert.ok(engineSource.includes('Use in this chat only'));
  assert.ok(engineSource.includes('data-engine-files-button'));
  assert.ok(engineSource.includes('data-engine-files-panel'));
  assert.ok(engineSource.includes('data-engine-files-view'));
  assert.ok(engineSource.includes('pendingChatReplyAfterSaveRef'));
  assert.ok(engineSource.includes('hasUnclickedSaveFilesDone'));
  assert.ok(engineSource.includes('hasPendingRequiredResponseCard'));
  assert.ok(engineSource.includes('isChatComposerLocked'));
  assert.ok(engineSource.includes('disabled={!selected || isChatComposerLocked}'));
  assert.ok(engineSource.includes('Respond in the required card above to continue…'));
  assert.ok(engineSource.includes('h-20 w-40 shrink-0'));
  assert.equal(engineSource.includes("previewTab === 'files'"), false);

  const geminiChatFn = await readFile('src/app/supabase/functions/gemini-chat/index.ts', 'utf8');
  assert.ok(geminiChatFn.includes('inlineData'));
  assert.ok(geminiChatFn.includes('ALLOWED_IMAGE_MIME_TYPES'));
  assert.ok(geminiChatFn.includes('MAX_PROVIDER_ATTEMPTS = 2'));
  assert.ok(geminiChatFn.includes('_GATEWAY_TIMEOUT'));
  assert.ok(geminiChatFn.includes('isRetryableProviderError'));
});

test('Request handler repairs malformed LLM JSON, populates fallback breakdown/approach, and isolates stage/target refinements', () => {
  const snapshot = buildRequestTargetSnapshot({
    stage: 'Practice',
    className: 'Grade 8',
    subjectName: 'Physics',
    chapterId: '11111111-1111-4111-8111-111111111111',
    chapterTitle: 'Chapter 1: Forces',
    targetId: '22222222-2222-4222-8222-222222222222',
    chapterTopics: [{ title: 'Newton Laws', headings: ['First Law'], segments: [] }],
  });

  // 1. Literal newlines inside string values, trailing commas, and unclosed <aura_action> tag:
  const malformedReply = `Here is the proposal for your Forces practice set.
<aura_action>
{
  "intent": "confirm_generation",
  "summary": "Generate 10 Forces practice questions",
  "refinedPrompt": "Generate 10 practice questions on Newton Laws.
Include calculation and conceptual items.",
  "proposal": {
    "title": "10 Practice Questions — Forces",
  },
}`;

  const parsed = parseAnalyzedChatReply({
    rawReply: malformedReply,
    userPrompt: 'Generate 10 practice questions on Forces',
    snapshot,
    model: 'gemini-2.5-flash',
  });

  assert.equal(parsed.intent, 'confirm_generation');
  assert.equal(parsed.text, 'Here is the proposal for your Forces practice set.');
  assert.ok(parsed.confirmAction);
  assert.ok(parsed.confirmAction.refinedPrompt.includes('Include calculation and conceptual items.'));
  // Even though proposal.breakdown and proposal.approach were omitted in the malformed JSON, deterministic fallbacks are populated:
  assert.ok(parsed.confirmAction.proposal.breakdown.length >= 3);
  assert.ok(parsed.confirmAction.proposal.approach.length >= 2);

  // 2. Stage/target isolation: if previousProposal belongs to a different stage or targetId, do not treat a casual question as a refinement:
  const quizSnapshot = buildRequestTargetSnapshot({
    stage: 'Quiz',
    className: 'Grade 8',
    subjectName: 'Physics',
    chapterId: '33333333-3333-4333-8333-333333333333',
    chapterTitle: 'Chapter 2: Energy',
    targetId: '44444444-4444-4444-8444-444444444444',
  });
  const crossStageReply = parseAnalyzedChatReply({
    rawReply: 'Energy is the capacity to do work.',
    userPrompt: 'What is energy?',
    snapshot: quizSnapshot,
    model: 'gemini-2.5-flash',
    previousProposal: parsed.confirmAction,
  });
  assert.equal(crossStageReply.intent, 'conversation');
  assert.equal(crossStageReply.confirmAction, undefined);
  assert.ok(typeof sanitizeLlmJsonString === 'function');

  // 3. Reload recovery: a stuck 'saving' saveFilesPrompt on the last message resets to 'pending' on restore, and null bytes are sanitized:
  const storedWithSaving = toStoredMessages(
    [
      {
        id: 'u-100',
        role: 'user',
        text: 'Hello\u0000world',
      },
      {
        id: 'b-save-101',
        role: 'assistant',
        isBot: true,
        text: '1 file has been uploaded.',
        saveFilesPrompt: {
          files: [
            {
              entryId: 'att-1',
              name: 'Notes',
              ext: 'md',
              size: 1024,
              mimeType: 'text/markdown',
              createdAt: '2026-10-16T00:00:00.000Z',
            },
          ],
          selectedIds: ['att-1'],
          status: 'saving',
        },
      },
    ],
    'Practice',
    'gemini-2.5-flash',
  );
  assert.equal(storedWithSaving[0].text, 'Helloworld');
  const restored = fromStoredMessages(storedWithSaving);
  assert.equal(restored[1].saveFilesPrompt?.status, 'pending');
});

test('Step 2 Response Handling builds generation prompts with approved proposal & attachments, computes diff stats, persists Generated Result cards, and syncs Review actions', async () => {
  const source = await readFile('src/app/components/EnginePage.tsx', 'utf8');
  assert.ok(source.includes('data-engine-result-card'));
  assert.ok(source.includes('data-engine-result-open-review'));
  assert.ok(source.includes('data-engine-version-menu-trigger'));
  assert.ok(source.includes('Preview version'));
  assert.ok(source.includes('Name this version'));
  assert.ok(source.includes('Restore this version'));
  assert.ok(!source.includes('data-engine-result-approve'));
  assert.ok(!source.includes('data-engine-result-decline'));
  assert.ok(source.includes('buildGeneratedResultCard'));
  assert.ok(source.includes('buildGenerationPromptFromAction'));

  const action = {
    intent: 'confirm_generation',
    stage: 'Practice',
    chapterTitle: 'Chapter 1: Forces',
    targetId: '44444444-4444-4444-8444-444444444444',
    summary: 'Generate 3 Practice MCQs on Forces',
    refinedPrompt: 'Create 3 Practice MCQs on Chapter 1: Forces with clear explanations.',
    parts: [],
    segments: [],
    model: 'gemini-2.5-flash',
    status: 'pending',
    proposal: {
      title: '3 Practice MCQs on Forces',
      summary: 'This proposal prepares 3 practice MCQs covering balanced and unbalanced forces.',
      objective: 'Test conceptual understanding of Newton laws.',
      breakdown: [
        { label: 'Balanced Forces', count: '2 MCQs', details: 'Equilibrium and net force = 0.' },
        { label: 'Unbalanced Forces', count: '1 MCQ', details: 'Acceleration when net force != 0.' },
      ],
      approach: [
        { label: 'Detailed Solutions', details: 'Every MCQ includes a step-by-step explanation.' },
      ],
    },
  };

  const fullPrompt = buildGenerationPromptFromAction(action, [
    {
      id: 'u-1',
      role: 'user',
      text: 'Use the attached worksheet',
      attachments: [
        {
          id: 'att-1',
          name: 'forces-worksheet.md',
          ext: 'md',
          textExcerpt: '# Forces Worksheet\nNet force equals mass times acceleration (F = ma).',
        },
      ],
    },
  ]);
  assert.ok(fullPrompt.includes('Create 3 Practice MCQs on Chapter 1: Forces'));
  assert.ok(fullPrompt.includes('Approved generation plan:'));
  assert.ok(fullPrompt.includes('Balanced Forces (2 MCQs)'));
  assert.ok(fullPrompt.includes('Attached reference material:'));
  assert.ok(fullPrompt.includes('Net force equals mass times acceleration'));
  assert.ok(fullPrompt.length <= MAX_GENERATION_PROMPT_CHARS);

  const proposal = {
    proposalId: 'prop-123',
    targetId: '44444444-4444-4444-8444-444444444444',
    stage: 'Practice',
    chapter: 'Chapter 1: Forces',
    baselineRevision: 'rev-1',
    createdAt: '2026-10-16T10:00:00.000Z',
    context: {
      className: 'Grade 8',
      subject: 'Physics',
      chapter: 'Chapter 1: Forces',
      parts: [],
      segments: [],
    },
    before: { questions: [] },
    after: {
      questions: [
        {
          id: 'q1',
          index_id: 1,
          type: 'MCQ',
          topic: 'Balanced Forces',
          difficulty: 'Easy',
          question: 'What is the net force on an object in equilibrium?',
          options: ['0 N', '10 N', '9.8 N', 'Depends on mass'],
          correctAnswer: 0,
          explanation: 'In equilibrium, all forces balance so net force is 0 N.',
        },
        {
          id: 'q2',
          index_id: 2,
          type: 'MCQ',
          topic: 'Unbalanced Forces',
          difficulty: 'Medium',
          question: 'Which law relates net force, mass, and acceleration?',
          options: ['First law', 'Second law', 'Third law', 'Law of gravitation'],
          correctAnswer: 1,
          explanation: 'Newton second law states F = ma.',
        },
      ],
    },
    report: {
      title: 'Practice Proposal — Chapter 1: Forces',
      summary: 'Generated 2 validated practice MCQs on Forces.',
      createdAt: '2026-10-16T10:00:00.000Z',
      context: {
        className: 'Grade 8',
        subject: 'Physics',
        chapter: 'Chapter 1: Forces',
        parts: [],
        segments: [],
      },
      beforeSummary: ['0 existing questions'],
      afterSummary: ['2 validated MCQs'],
      changes: [
        { type: 'added', path: 'questions[0]', summary: 'Added Balanced Forces MCQ' },
        { type: 'added', path: 'questions[1]', summary: 'Added Unbalanced Forces MCQ' },
      ],
    },
  };

  const stats = computeGeneratedResultStats(proposal.before, proposal.after, proposal.report);
  assert.equal(stats.questionsCount, 2);
  assert.equal(stats.added, 2);

  const resultCard = buildGeneratedResultCard({
    proposal,
    action,
    model: 'gemini-2.5-flash',
  });
  assert.equal(resultCard.proposalId, 'prop-123');
  assert.equal(resultCard.status, 'pending');
  assert.equal(resultCard.stats.questionsCount, 2);
  assert.equal(resultCard.highlights.length, 2);

  const reconstructed = reconstructReviewProposalFromCard(resultCard);
  assert.ok(reconstructed);
  assert.equal(reconstructed.proposalId, 'prop-123');
  assert.equal(reconstructed.after.questions.length, 2);

  const stored = toStoredMessages(
    [
      {
        id: 'a-res-1',
        role: 'assistant',
        text: 'Your validated JSON proposal is ready in Review.',
        generatedResult: resultCard,
        proposalId: resultCard.proposalId,
        proposalStatus: 'pending',
      },
    ],
    'Practice',
    'gemini-2.5-flash',
  );
  assert.equal(stored[0].generated_result?.proposalId, 'prop-123');
  const restored = fromStoredMessages(stored);
  assert.equal(restored[0].generatedResult?.proposalId, 'prop-123');
  assert.equal(restored[0].generatedResult?.stats.questionsCount, 2);

  const sigPending = chatContentSignature('Practice', restored);
  const sigApproved = chatContentSignature('Practice', [
    {
      ...restored[0],
      proposalStatus: 'approved',
      generatedResult: { ...restored[0].generatedResult, status: 'approved' },
    },
  ]);
  assert.notEqual(sigPending, sigApproved);

  const genBundle = await build({
    entryPoints: ['src/utils/engineGenerations.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
  });
  const {
    listEngineGenerations,
    loadEngineGenerationSnapshot,
    saveEngineGeneration,
    updateEngineGenerationStatus,
  } = await import(`data:text/javascript;base64,${Buffer.from(genBundle.outputFiles[0].text).toString('base64')}`);

  const dbRows = new Map();
  const mockSupabase = {
    from(table) {
      assert.equal(table, 'Aura_EngineGenerations');
      return {
        upsert(payload) {
          const key = `${payload.user_id}:${payload.proposal_id}`;
          const row = { id: '99999999-9999-4999-8999-999999999999', ...payload };
          dbRows.set(key, row);
          return {
            select() {
              return {
                async maybeSingle() {
                  return { data: { id: row.id }, error: null };
                },
              };
            },
          };
        },
        update(patch) {
          let filterUser = null;
          let filterProposal = null;
          const chain = {
            eq(col, val) {
              if (col === 'user_id') filterUser = val;
              if (col === 'proposal_id') filterProposal = val;
              if (filterUser && filterProposal) {
                const key = `${filterUser}:${filterProposal}`;
                const existing = dbRows.get(key);
                if (existing) dbRows.set(key, { ...existing, ...patch });
                return Promise.resolve({ error: null });
              }
              return chain;
            },
          };
          return chain;
        },
        select() {
          let filterUser = null;
          let filterProposal = null;
          const chain = {
            eq(col, val) {
              if (col === 'user_id') filterUser = val;
              if (col === 'proposal_id') filterProposal = val;
              return chain;
            },
            order() {
              return {
                async limit() {
                  const rows = [...dbRows.values()].filter((r) => !filterUser || r.user_id === filterUser);
                  return { data: rows, error: null };
                },
              };
            },
            async maybeSingle() {
              const key = `${filterUser}:${filterProposal}`;
              return { data: dbRows.get(key) ?? null, error: null };
            },
          };
          return chain;
        },
      };
    },
  };

  const userUuid = '11111111-1111-4111-8111-111111111111';
  const cardForTable = {
    ...resultCard,
    proposalId: 'prop-table-456',
    outlineWorkflow: {
      workflowKey: 'mechanics::forces',
      unitId: 'forces',
      unitTitle: 'Forces',
    },
    snapshot: { ...resultCard.snapshot, proposalId: 'prop-table-456' },
  };
  const saveRes = await saveEngineGeneration(mockSupabase, {
    userId: userUuid,
    workspaceId: '22222222-2222-4222-8222-222222222222',
    chatId: '33333333-3333-4333-8333-333333333333',
    subjectId: '55555555-5555-4555-8555-555555555555',
    card: cardForTable,
  });
  assert.equal(saveRes.saved, true);

  const statusUpdated = await updateEngineGenerationStatus(mockSupabase, {
    userId: userUuid,
    proposalId: 'prop-table-456',
    status: 'approved',
  });
  assert.equal(statusUpdated, true);
  assert.equal(dbRows.get(`${userUuid}:prop-table-456`)?.status, 'approved');

  const listedGenerations = await listEngineGenerations(mockSupabase, userUuid);
  assert.equal(listedGenerations.length, 1);
  assert.equal(listedGenerations[0].proposalId, 'prop-table-456');
  assert.equal(listedGenerations[0].status, 'approved');
  assert.deepEqual(listedGenerations[0].outlineWorkflow, cardForTable.outlineWorkflow);

  const cardWithoutInlineSnapshot = { ...cardForTable, snapshot: undefined };
  const loadedSnap = await loadEngineGenerationSnapshot(mockSupabase, cardWithoutInlineSnapshot, userUuid);
  assert.ok(loadedSnap);
  assert.equal(loadedSnap.proposalId, 'prop-table-456');
  const restoredProposal = reconstructReviewProposalFromCard(cardWithoutInlineSnapshot, loadedSnap);
  assert.ok(restoredProposal);
  assert.equal(restoredProposal.after.questions.length, 2);

  const enginePageSrc = await readFile('src/app/components/EnginePage.tsx', 'utf8');
  assert.ok(enginePageSrc.includes('data-engine-exit-review'));
  assert.ok(!enginePageSrc.includes('data-engine-mode="normal"'));
  assert.ok(enginePageSrc.includes('data-engine-history-tabs'));
  assert.ok(enginePageSrc.includes('data-engine-history-versions-list'));
  assert.ok(enginePageSrc.includes('data-engine-history-version-card'));

  const resolvedImages = await resolveGenerationImagesForAction(
    [
      {
        role: 'user',
        attachments: [
          {
            id: 'att-img-remote',
            name: 'diagram.png',
            ext: 'png',
            url: 'https://example.com/diagram.png',
          },
        ],
      },
    ],
    [
      {
        id: 'att-img-inline',
        name: 'worksheet.jpg',
        ext: 'jpg',
        mimeType: 'image/jpeg',
        imageDataBase64: 'YWJjMTIz',
      },
    ],
    async () => ({ imageDataBase64: 'ZGVmNDU2', mimeType: 'image/png' }),
  );
  assert.equal(resolvedImages.length, 2);
  assert.equal(resolvedImages[0].name, 'worksheet.jpg');
  assert.equal(resolvedImages[0].mimeType, 'image/jpeg');
  assert.equal(resolvedImages[0].data, 'YWJjMTIz');
  assert.equal(resolvedImages[1].name, 'diagram.png');
  assert.equal(resolvedImages[1].mimeType, 'image/png');
  assert.equal(resolvedImages[1].data, 'ZGVmNDU2');

  const genHandlerBundle = await build({
    entryPoints: ['src/utils/engineGenerationHandler.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
  });
  const { buildGenerationInstructions, canonicalJsonStringify } = await import(
    `data:text/javascript;base64,${Buffer.from(genHandlerBundle.outputFiles[0].text).toString('base64')}`
  );
  assert.equal(
    canonicalJsonStringify({ b: 2, a: { d: 4, c: 3 } }),
    canonicalJsonStringify({ a: { c: 3, d: 4 }, b: 2 }),
  );
  const fullInstructions = buildGenerationInstructions(
    {
      stage: 'Practice',
      context: { className: 'Grade 8', subject: 'Physics', chapter: 'Forces', parts: [], segments: [] },
      prompt: 'Add 5 MCQs',
    },
    '{"book":"Large textbook source"}',
    '[{"id":"q_item_1"}]',
  );
  const sourceIdx = fullInstructions.indexOf('Authorized source material:');
  const storedIdx = fullInstructions.indexOf('Stored document:');
  const userReqIdx = fullInstructions.indexOf('User request:');
  assert.ok(sourceIdx > 0 && storedIdx > sourceIdx && userReqIdx > storedIdx);

  const chatTransportSrc = await readFile('src/utils/engineChatTransport.ts', 'utf8');
  assert.ok(chatTransportSrc.includes('Stable context:'));
  assert.ok(chatTransportSrc.includes('Conversation state:'));

  const genPromptsBundle = await build({
    entryPoints: ['src/utils/stageGenerationPrompts/index.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
  });
  const { getStageGenerationPrompt } = await import(
    `data:text/javascript;base64,${Buffer.from(genPromptsBundle.outputFiles[0].text).toString('base64')}`
  );
  assert.match(getStageGenerationPrompt('Outline'), /STAGE GENERATION CONTRACT: OUTLINE/);
  assert.match(getStageGenerationPrompt('Resource'), /STAGE GENERATION CONTRACT: RESOURCE/);
  assert.match(getStageGenerationPrompt('Practice'), /STAGE GENERATION CONTRACT: PRACTICE/);
  assert.match(getStageGenerationPrompt('Quiz'), /STAGE GENERATION CONTRACT: QUIZ/);
  assert.match(getStageGenerationPrompt('Present'), /STAGE GENERATION CONTRACT: PRESENT/);
  assert.match(getStageGenerationPrompt('Lesson'), /STAGE GENERATION CONTRACT: LESSON/);
});

test('transient Forge Bot loading/error greetings are stripped from stored and restored chat history', () => {
  const transientMsgs = [
    {
      id: 'lib-1',
      role: 'assistant',
      isBot: true,
      text: '**Hi** 👋\n**Class VI - English Language** has no library yet.\n> Click **Add New Library** below to create one.',
      choices: [{ id: 'createLibrary', label: 'Add New Library' }],
      choiceAction: 'kind',
    },
    {
      id: 'coll-1',
      role: 'assistant',
      isBot: true,
      text: "**Hi** 👋\nI couldn't load the chapters for **Class VI - English Language**.\n> Check your connection and switch modes to retry.",
    },
    {
      id: 'lib-2',
      role: 'assistant',
      isBot: true,
      text: "**Hi!**\nI couldn't reach the **Class VI - English Language** library just now.\n• Try switching subjects\n• Or reopen Source mode",
    },
    {
      id: 'outline-ok',
      role: 'assistant',
      isBot: true,
      text: '**Hi** 👋\nThe **Class VI - English Language** outline has:\n1. **2 Units**\n2. **8 Chapters**\n3. **24 Topics**\n> Click **Show Outline** to view it.',
      choices: [{ id: 'showOutline', label: 'Show Outline' }],
      choiceAction: 'kind',
    },
  ];

  const stored = toStoredMessages(transientMsgs, 'Outline');
  assert.equal(stored.length, 1);
  assert.equal(stored[0].id, 'outline-ok');

  const restored = fromStoredMessages([
    {
      id: 'coll-1',
      role: 'assistant',
      is_bot: true,
      text: "**Hi** 👋\nI couldn't load the chapters for **Class VI - English Language**.\n> Check your connection and switch modes to retry.",
      created_at: new Date().toISOString(),
    },
    ...stored,
  ]);
  assert.equal(restored.length, 1);
  assert.equal(restored[0].id, 'outline-ok');
});
