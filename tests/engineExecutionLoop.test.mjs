import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');

const bundle = await build({
  stdin: {
    contents: `
      export * from './src/utils/engineExecutionLoop';
      export * from './src/utils/engineOutputValidator';
      export * from './src/utils/engineResponseHandler';
      export * from './src/utils/engineReviewLifecycle';
      export { createReviewSample } from './src/utils/engineReview';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});

const {
  decomposeGenerationAction,
  buildPassPrompt,
  createBoundedExecutionLoopTransport,
  validateGeneratedStageOutput,
  restoreImmutableStageTitles,
  buildSelfRepairPrompt,
  isRepairableGenerationError,
  rebaseProposalOntoLiveTarget,
  mergeUntargetedDraftSections,
  resolveActiveUnapprovedDraftForTarget,
  buildGenerationPromptFromAction,
  createReviewLifecycle,
  createReviewSample,
} = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

function makeAction(overrides = {}) {
  return {
    id: 'act-1',
    stage: 'Resource',
    targetId: '11111111-1111-4111-8111-111111111111',
    targetLabel: 'Resource · Place Value',
    chapterTitle: 'Place Value to 10 000',
    summary: 'Update Resource content',
    refinedPrompt: 'Clarify the overview section.',
    model: 'gemini-2.5-flash',
    parts: [],
    segments: [],
    proposal: {
      title: 'Resource Update',
      objective: 'Clarify overview',
      breakdown: [{ label: 'Overview', details: 'Update overview text and checkpoint.' }],
      approach: ['Ground in chapter source'],
    },
    status: 'confirmed',
    ...overrides,
  };
}

test('decomposeGenerationAction keeps single-focus requests in a single pass and decomposes full multi-section Resource requests', () => {
  const singlePass = decomposeGenerationAction('Resource', makeAction());
  assert.equal(singlePass.length, 1);
  assert.equal(singlePass[0].total, 1);

  const practicePass = decomposeGenerationAction(
    'Practice',
    makeAction({
      stage: 'Practice',
      refinedPrompt: 'Generate 15 practice questions across all sections.',
    }),
  );
  assert.equal(practicePass.length, 1);

  const fullResourceAction = makeAction({
    refinedPrompt:
      'Generate a complete Resource with overview, objectives, key words, step_by_step_understanding worked examples, and exercise questions.',
    proposal: {
      title: 'Full Chapter Resource',
      objective: 'Generate all Resource sections',
      breakdown: [
        { label: 'Overview & Objectives', details: 'Write overview and learning objectives.' },
        { label: 'Key Words', details: 'Add key vocabulary terms and definitions.' },
        { label: 'Step-by-Step Understanding', details: 'Create worked examples.' },
        { label: 'Exercises', details: 'Add multiple choice and open-ended exercises.' },
      ],
      approach: [],
    },
  });

  const multiPasses = decomposeGenerationAction('Resource', fullResourceAction);
  assert.equal(multiPasses.length, 3);
  assert.deepEqual(multiPasses[0].targetSections, ['overview', 'objectives', 'key_words']);
  assert.deepEqual(multiPasses[1].targetSections, ['step_by_step_understanding']);
  assert.deepEqual(multiPasses[2].targetSections, ['exercise']);

  const basePrompt = 'STATIC_CONTRACT_PREFIX\n\nGenerate Resource.';
  const pass1Prompt = buildPassPrompt(basePrompt, multiPasses[0]);
  const pass2Prompt = buildPassPrompt(basePrompt, multiPasses[1]);
  assert.ok(pass1Prompt.startsWith(basePrompt));
  assert.ok(pass2Prompt.startsWith(basePrompt));
  assert.match(pass1Prompt, /Pass 1 of 3/);
  assert.match(pass2Prompt, /Pass 2 of 3/);
});

test('validateGeneratedStageOutput restores immutable non-Outline titles and reconciles report path drift', () => {
  const sample = createReviewSample('Resource');
  const mutatedTitleAfter = structuredClone(sample.after);
  mutatedTitleAfter.title = 'AI Mutated Title That Should Be Reverted';

  const restored = restoreImmutableStageTitles('Resource', sample.before, mutatedTitleAfter);
  assert.equal(restored.title, sample.before.title);

  const driftedReport = {
    summary: ['Updated the overview text and added a checkpoint question.'],
    changes: [
      {
        title: 'Updated overview',
        description: 'Updated overview text.',
        reason: 'Clarify concept.',
        action: 'updated',
        path: ['nonexistent_section', 99],
      },
    ],
    warnings: [],
  };

  const validation = validateGeneratedStageOutput({
    proposalId: 'prop-1',
    targetId: 'target-1',
    revision: 'rev-1',
    stage: 'Resource',
    chapter: sample.chapter,
    context: {
      className: 'Class 4',
      subject: 'Mathematics',
      chapter: sample.chapter,
      segments: [],
    },
    before: sample.before,
    after: mutatedTitleAfter,
    report: driftedReport,
  });

  assert.equal(validation.valid, true);
  assert.equal(validation.repairedAfter.title, sample.before.title);
  assert.ok(validation.repairedReport);
});

test('bounded execution loop repairs 422 or schema validation failures once and never retries terminal errors', async () => {
  const sample = createReviewSample('Resource');
  const requestInput = {
    proposalId: 'req-initial',
    targetId: 'target-1',
    stage: 'Resource',
    chapter: sample.chapter,
    context: {
      className: 'Class 4',
      subject: 'Mathematics',
      chapter: sample.chapter,
      segments: [],
    },
    baseline: {
      targetId: 'target-1',
      revision: 'rev-1',
      value: sample.before,
    },
    signal: new AbortController().signal,
  };

  // Case 1: First call throws repairable 422 validation error, second call succeeds
  const seenPrompts = [];
  const seenProposalIds = [];
  let attemptCount = 0;

  const loopTransport = createBoundedExecutionLoopTransport({
    basePrompt: 'STATIC_PREFIX\n\nClarify the overview.',
    action: makeAction(),
    baseTransport: async (inp) => {
      attemptCount++;
      seenProposalIds.push(inp.proposalId);
      throw new Error(
        'AI output failed content, report, title or identity validation. No content was saved. (Answer must point to an existing option)',
      );
    },
    createPassTransport: (repairPrompt) => async (inp) => {
      attemptCount++;
      seenPrompts.push(repairPrompt);
      seenProposalIds.push(inp.proposalId);
      return {
        after: sample.after,
        report: {
          summary: ['Clarified overview and added checkpoint.'],
          changes: [
            {
              title: 'Updated overview',
              description: 'Expanded overview and added checkpoint.',
              reason: 'Support learner understanding.',
              action: 'updated',
              path: [],
            },
          ],
          warnings: [],
        },
      };
    },
  });

  const result = await loopTransport(requestInput);
  assert.equal(attemptCount, 2);
  assert.equal(seenProposalIds[0], 'req-initial');
  assert.notEqual(seenProposalIds[1], 'req-initial');
  assert.ok(seenPrompts[0].startsWith('STATIC_PREFIX\n\nClarify the overview.'));
  assert.match(seenPrompts[0], /SELF-REPAIR DIRECTIVE/);
  assert.deepEqual(result.after, sample.after);

  // Case 2: Terminal quota/auth/stale errors never retry
  for (const terminalMsg of [
    'Generation allowance reached. Use /usage to check your limits.',
    'Content changed. Reload it before requesting a proposal.',
    'Sign in before generating content.',
    'AI generation is disabled while deployment checks are completed.',
  ]) {
    assert.equal(isRepairableGenerationError(new Error(terminalMsg)), false);
    let terminalCalls = 0;
    const failingLoop = createBoundedExecutionLoopTransport({
      basePrompt: 'Clarify',
      action: makeAction(),
      baseTransport: async () => {
        terminalCalls++;
        throw new Error(terminalMsg);
      },
      createPassTransport: () => async () => {
        terminalCalls++;
        throw new Error('Should not be called');
      },
    });
    await assert.rejects(failingLoop(requestInput), new RegExp(terminalMsg.slice(0, 15)));
    assert.equal(terminalCalls, 1);
  }
});

test('bounded execution loop merges multi-pass Resource outputs and disambiguates newly minted IDs', async () => {
  const sample = createReviewSample('Resource');
  const fullAction = makeAction({
    refinedPrompt:
      'Generate full Resource including overview, objectives, key_words, step_by_step_understanding, and exercise.',
    proposal: {
      title: 'Full Resource Generation',
      objective: 'Complete chapter resource',
      breakdown: [
        { label: 'Overview & Objectives', details: 'Overview and objectives' },
        { label: 'Key Words', details: 'Key vocabulary terms' },
        { label: 'StepWise Understanding', details: 'Worked examples' },
        { label: 'Exercises', details: 'Multiple choice exercises' },
      ],
      approach: [],
    },
  });

  const progressMessages = [];
  const passPrompts = [];

  const runPass = (prompt) => async () => {
    passPrompts.push(prompt);
    const after = structuredClone(sample.before);
    if (prompt.includes('Pass 1 of 3')) {
      after.overview = {
        text: ['Updated overview from Pass 1.'],
        mcqs: [
          {
            id: 'new_mcq_1',
            index_id: 1,
            question: 'What is the value of the digit 3 in 4358?',
            options: ['3', '30', '300', '3000'],
            correctAnswer: 2,
            explanation: 'The digit 3 is in the hundreds place, so its value is 300.',
          },
        ],
      };
      after.objectives = { text: ['Identify place value to 10 000.'], mcqs: [] };
      after.key_words = {
        terms: [{ id: 'kw_1', index_id: 1, word: 'Place Value', definition: 'Value of a digit.' }],
        mcqs: [],
      };
    } else if (prompt.includes('Pass 2 of 3')) {
      after.step_by_step_understanding = [
        {
          id: 'step_topic_1',
          index_id: 1,
          topic_heading: 'Reading Four-Digit Numbers',
          bullet_points: ['Look at each column from left to right.'],
          explanation_points: ['Thousands, hundreds, tens, ones.'],
          mcqs: [],
        },
      ];
    } else if (prompt.includes('Pass 3 of 3')) {
      after.exercise = {
        multiple_choice: [
          {
            // Intentionally collides with Pass 1's newly minted ID `new_mcq_1` to verify disambiguation
            id: 'new_mcq_1',
            index_id: 1,
            question: 'Which digit is in the tens place of 4358?',
            options: ['4', '3', '5', '8'],
            correctAnswer: 2,
            explanation: 'The digit 5 is in the tens place, representing 5 tens or 50.',
          },
        ],
      };
    }
    return {
      after,
      report: {
        summary: [`Completed pass (${passPrompts.length}).`],
        changes: [
          {
            title: 'Updated section',
            description: 'Generated section content.',
            reason: 'Planned pass.',
            action: 'updated',
            path: [],
          },
        ],
        warnings: [],
      },
    };
  };

  const loop = createBoundedExecutionLoopTransport({
    basePrompt: 'STATIC_CONTRACT\n\nGenerate full Resource.',
    action: fullAction,
    baseTransport: runPass('Pass 1 fallback'),
    createPassTransport: runPass,
    onProgress: (msg) => progressMessages.push(msg),
  });

  const merged = await loop({
    proposalId: 'req-multi',
    targetId: 'target-1',
    stage: 'Resource',
    chapter: sample.chapter,
    context: {
      className: 'Class 4',
      subject: 'Mathematics',
      chapter: sample.chapter,
      segments: [],
    },
    baseline: {
      targetId: 'target-1',
      revision: 'rev-1',
      value: sample.before,
    },
    signal: new AbortController().signal,
  });

  assert.equal(passPrompts.length, 3);
  assert.equal(progressMessages.length, 3);
  assert.match(progressMessages[0], /Pass 1 of 3/);
  assert.match(progressMessages[1], /Pass 2 of 3/);
  assert.match(progressMessages[2], /Pass 3 of 3/);

  assert.equal(merged.after.overview.text[0], 'Updated overview from Pass 1.');
  assert.equal(merged.after.step_by_step_understanding.length, 1);
  assert.equal(merged.after.exercise.multiple_choice.length, 1);
  // Verify the duplicate newly-minted ID was disambiguated across passes
  assert.notEqual(
    merged.after.overview.mcqs[0].id,
    merged.after.exercise.multiple_choice[0].id,
  );

  // Verify buildSelfRepairPrompt preserves the static prefix
  const repairedPrompt = buildSelfRepairPrompt('STATIC_PREFIX\n\nUSER_TASK', [
    'overview: Target section is empty',
  ]);
  assert.ok(repairedPrompt.startsWith('STATIC_PREFIX\n\nUSER_TASK'));
});

test('follow-up generation chains onto active unapproved draft while keeping DB baseline untouched', async () => {
  const sample = createReviewSample('Resource');
  // Suppose Version 1 is an unapproved draft in Review that updated `overview`
  const version1After = structuredClone(sample.before);
  version1After.overview.text = ['Draft Version 1 overview text that is not yet saved to DB.'];

  const activeDraft = resolveActiveUnapprovedDraftForTarget({
    stage: 'Resource',
    targetId: 'target-1',
    activeReview: {
      proposalId: 'prop-v1',
      stage: 'Resource',
      targetId: 'target-1',
      chapter: sample.chapter,
      after: version1After,
      report: { summary: ['Drafted overview in Version 1'] },
    },
    reviewDecision: 'pending',
    isDemoReview: false,
    messages: [],
  });
  assert.ok(activeDraft);
  assert.equal(activeDraft.proposalId, 'prop-v1');

  const followUpAction = makeAction({
    refinedPrompt: 'Now add a multiple choice question to the exercise section.',
    summary: 'Add exercise MCQ',
    proposal: {
      title: 'Add Exercise MCQ',
      objective: 'Add an MCQ to the exercise section.',
      breakdown: [{ label: 'Exercise', details: '1 MCQ', count: '1 item' }],
      approach: ['Keep existing draft overview'],
    },
  });

  const prompt = buildGenerationPromptFromAction(
    followUpAction,
    [],
    [],
    activeDraft.after,
  );
  assert.match(prompt, /ACTIVE UNAPPROVED DRAFT JSON/);
  assert.match(prompt, /Draft Version 1 overview text/);

  // Simulate LLM returning only the exercise change on top of DB baseline (where overview was old)
  const rawPass2After = structuredClone(sample.before);
  rawPass2After.exercise = {
    ...(rawPass2After.exercise || {}),
    multiple_choice: [
      {
        id: 'ex_mcq_follow_1',
        index_id: 1,
        question: 'What is the value of the digit 4 in 4,321?',
        options: ['4', '40', '400', '4,000'],
        correctAnswer: 3,
        explanation: 'The digit 4 is in the thousands place, so its value is 4,000.',
        difficulty: 'easy',
        type: 'MCQ',
      },
    ],
  };

  const loop = createBoundedExecutionLoopTransport({
    basePrompt: prompt,
    action: followUpAction,
    activeDraftValue: activeDraft.after,
    baseTransport: async () => ({
      after: rawPass2After,
      report: {
        summary: ['Added exercise MCQ on top of draft'],
        changes: [
          {
            title: 'Added exercise MCQ',
            description: 'Added 1 MCQ.',
            reason: 'Follow-up prompt',
            action: 'updated',
            path: [],
          },
        ],
        warnings: [],
      },
    }),
    createPassTransport: () => async () => {
      throw new Error('Should not require retry');
    },
  });

  const result = await loop({
    proposalId: 'prop-v2',
    targetId: 'target-1',
    stage: 'Resource',
    chapter: sample.chapter,
    context: {
      className: 'Class 4',
      subject: 'Mathematics',
      chapter: sample.chapter,
      segments: [],
    },
    baseline: {
      targetId: 'target-1',
      revision: 'rev-db-0',
      value: sample.before,
    },
    signal: new AbortController().signal,
  });

  // Version 2 must retain Version 1's unapproved `overview` AND include Version 2's new `exercise` MCQ!
  assert.equal(
    result.after.overview.text[0],
    'Draft Version 1 overview text that is not yet saved to DB.',
  );
  assert.equal(result.after.exercise.multiple_choice.length, 1);
});

test('rebaseProposalOntoLiveTarget and createReviewLifecycle allow switching, previewing, and restoring any version freely', async () => {
  const sample = createReviewSample('Resource');
  const v1Proposal = {
    proposalId: 'prop-v1',
    targetId: 'target-1',
    revision: 'rev-0',
    stage: 'Resource',
    chapter: sample.chapter,
    context: {
      className: 'Class 4',
      subject: 'Mathematics',
      chapter: sample.chapter,
      segments: [],
    },
    before: structuredClone(sample.before),
    after: structuredClone(sample.after),
    report: sample.report || {
      summary: ['Version 1 update'],
      changes: [
        {
          title: 'Version 1',
          description: 'Updated overview',
          reason: 'Initial generation',
          action: 'updated',
          path: [],
        },
      ],
      warnings: [],
    },
  };

  const v2After = structuredClone(sample.after);
  v2After.overview.text = ['Version 2 overview text'];
  const v2Proposal = {
    ...v1Proposal,
    proposalId: 'prop-v2',
    after: v2After,
  };

  let dbState = {
    targetId: 'target-1',
    revision: 'rev-0',
    value: structuredClone(sample.before),
  };

  const lifecycle = createReviewLifecycle({
    read: async () => structuredClone(dbState),
    commit: async (input) => {
      dbState = {
        targetId: input.targetId,
        revision: `rev-${input.proposalId}`,
        value: structuredClone(input.value),
      };
    },
  });

  // 1. Receive Version 1 (pending), then immediately receive Version 2 without approving/declining Version 1
  lifecycle.receive(rebaseProposalOntoLiveTarget(v1Proposal, dbState));
  assert.doesNotThrow(() => {
    lifecycle.receive(rebaseProposalOntoLiveTarget(v2Proposal, dbState));
  });
  assert.equal(lifecycle.snapshot().proposal.proposalId, 'prop-v2');

  // 2. Approve Version 2 -> DB now holds Version 2 (`rev-prop-v2`)
  await lifecycle.approve();
  assert.equal(dbState.revision, 'rev-prop-v2');

  // 3. Preview/Restore Version 2 again when DB is ALREADY at Version 2:
  //    Rebase preserves Version 2's diff for preview AND approve() succeeds idempotently!
  const v2Preview = rebaseProposalOntoLiveTarget(v2Proposal, dbState);
  lifecycle.receive(v2Preview);
  assert.ok(v2Preview.report.changes.length > 0);
  await assert.doesNotReject(() => lifecycle.approve());

  // 4. Restore older Version 1 onto live DB (which is currently at Version 2):
  const v1Rebased = rebaseProposalOntoLiveTarget(v1Proposal, dbState);
  lifecycle.receive(v1Rebased);
  await lifecycle.approve();
  assert.equal(dbState.revision, 'rev-prop-v1:rev-prop-v2');
  assert.deepEqual(dbState.value.overview.text, sample.after.overview.text);
});
