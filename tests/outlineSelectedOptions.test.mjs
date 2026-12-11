import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
const inputs = [2, 3, 5].flatMap(phase =>
  ['Empty', 'Existing'].map(kind => `src/utils/OutlinePrompts/PhasesMode/Input/${kind}/Phase${phase}_Prompt.ts`),
);
const chats = [1, 2, 3, 4, 5, 6].map(phase =>
  `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseChats/Phase${phase}_Chat_Prompt.ts`,
);
const edits = [2, 3, 5].map(phase =>
  `src/utils/OutlinePrompts/PhasesMode/Feedback/PhaseEdits/Phase${phase}_Edit_Prompt.ts`,
);
const bundle = await build({
  stdin: {
    contents: [...inputs, ...chats, ...edits, 'src/utils/stageAnalysisPrompts/outlinePrompt.ts']
      .map(path => `export * from './${path}';`).join('\n'),
    resolveDir: process.cwd(),
  },
  bundle: true, platform: 'node', format: 'esm', write: false,
});
const api = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);
const targetSnapshot = { subjectName: 'Science', className: 'Basic 4' };
const modes = {
  2: ['suggested', 'direct', 'subdomains_sections', 'custom', 'other'],
  3: ['suggested', 'sections', 'custom', 'other'],
  5: ['planned', 'objectives', 'sections', 'headers', 'custom', 'other'],
};
const tag = { 2: 'aura_phase2b_structure', 3: 'aura_phase3_chapter_contents', 5: 'aura_phase5_segmentation' };
const fingerprints = {
  2: {
    suggested: 'Propose one cohesive Unit',
    direct: 'Map its approved alignedScope and missingScope Subdomains 1-to-1',
    subdomains_sections: 'Create one Unit per approved Subdomain',
    custom: 'Use the teacher’s supplied Unit titles',
    other: 'Apply only the teacher’s freeform structural instructions',
  },
  3: {
    suggested: 'Derive 2 to 5 ordered conceptual Topics',
    sections: 'Use the confirmed Chapter Sections directly 1-to-1',
    custom: 'Use the teacher’s supplied Topic titles',
    other: 'Follow the teacher’s freeform Topic-structuring instructions',
  },
  5: {
    planned: 'Use the confirmed Phase 4 plannedSegments',
    objectives: 'retrieve the actual Chapter objectives from Phase 3',
    sections: 'Use the confirmed Topic sections as the segment plan',
    headers: 'Use the Topic’s mapped Source Headings as the segment plan',
    custom: 'Use the teacher’s supplied segment concepts and order',
    other: 'Follow the teacher’s freeform segmentation instructions',
  },
};

for (const phase of [2, 3, 5]) {
  test(`Phase ${phase} sends exactly one option procedure in both input modes`, () => {
    for (const kind of ['Empty', 'Existing']) {
      for (const optionMode of modes[phase]) {
        const prompt = api[`buildPhase${phase}${kind}Prompt`]({ targetSnapshot, optionMode });
        assert.deepEqual(
          [...prompt.matchAll(/SELECTED PHASE \d OPTION: ([a-z_]+)/g)].map(match => match[1]),
          [optionMode],
        );
        for (const [mode, fingerprint] of Object.entries(fingerprints[phase])) {
          assert.equal(prompt.includes(fingerprint), mode === optionMode, `${kind}/${optionMode}: ${mode}`);
        }
        assert.doesNotMatch(prompt, /When `optionMode ===|Option-Specific.*Options A/);
        assert.match(prompt, new RegExp(`^\\s*<${tag[phase]}>\\n`, 'm'), 'schema remains');
        for (let block = 1; block <= 7; block++) assert.ok(prompt.includes(`[BLOCK ${block}:`));
        assert.match(prompt, /"intent":"conversation"/);
        assert.match(prompt, /coordinates|sourceHeaderIds/);
        assert.match(prompt, /example below demonstrates output syntax only/);
      }
    }
  });
}

test('selection precedence remains explicit context, then stored mode, then user instruction', () => {
  const base = { targetSnapshot: { ...targetSnapshot, outlineSourceStatus: { phase5OptionMode: 'headers' } } };
  assert.match(api.buildPhase5EmptyPrompt({
    ...base, optionMode: 'objectives', userPrompt: 'selectPhase5Mode:custom',
  }), /SELECTED PHASE 5 OPTION: objectives/);
  assert.match(api.buildPhase5EmptyPrompt({
    ...base, userPrompt: 'selectPhase5Mode:custom',
  }), /SELECTED PHASE 5 OPTION: headers/);
  assert.match(api.buildPhase5EmptyPrompt({
    targetSnapshot, userPrompt: 'selectPhase5Mode:custom',
  }), /SELECTED PHASE 5 OPTION: custom/);
});

test('selected rules keep multi-unit mapping, actual objective lookup, and missing-input safeguards', () => {
  assert.match(api.buildPhase2EmptyPrompt({ optionMode: 'subdomains_sections' }), /Emit multiple Unit objects inside "units"/);
  assert.match(api.buildPhase5EmptyPrompt({ optionMode: 'objectives' }), /do not invent missing objective text/);
  for (const phase of [2, 3, 5]) {
    assert.match(api[`buildPhase${phase}EmptyPrompt`]({ optionMode: 'custom' }), /ask|request/i);
  }
});

test('Phase 5 retains source-language, title, identity, and content-completeness safeguards', () => {
  for (const kind of ['Empty', 'Existing']) for (const optionMode of modes[5]) {
    const prompt = api[`buildPhase5${kind}Prompt`]({ targetSnapshot, optionMode });
    assert.match(prompt, /Basic 4/);
    assert.match(prompt, /STRICT SEGMENT TITLE CRAFTING RULE/);
    assert.match(prompt, /Preserve permanent IDs/);
    assert.match(prompt, /ABSOLUTE CONTENT-LANGUAGE RULE/);
    assert.match(prompt, /ABSOLUTE COMMENT-LANGUAGE RULE/);
    assert.match(prompt, /complete Phase 4 content without truncation/);
    assert.match(prompt, /missing.*instead of inventing content/);
    assert.equal(prompt.includes('The full aligned objective and a 1–2 sentence explanation'), optionMode === 'objectives');
    assert.ok(prompt.length < 18_000, `${kind}/${optionMode} exceeds instruction budget`);
  }
});

test('read-only consultation prompts exclude authoring rules and retain evidence and non-mutation boundaries', () => {
  for (const phase of [1, 2, 3, 4, 5, 6]) {
    const prompt = api[`buildPhase${phase}ChatPrompt`]({
      targetSnapshot, userPrompt: 'Why this structure?',
      existingPhase5Report: { unitId: 'u', unitTitle: 'Plants', chapters: [], summary: ['Reference marker'] },
    });
    assert.match(prompt, /READ-ONLY REFERENCE CONTRACT/);
    assert.match(prompt, /workflow state unchanged/);
    assert.match(prompt, /Do not invent content, evidence/);
    assert.match(prompt, /Basic 4/);
    assert.doesNotMatch(prompt, /SELECTED PHASE|Option-Specific|STRICT SEGMENT TITLE CRAFTING RULE|Author exactly 4 progressive/);
    assert.doesNotMatch(prompt, /^\s*<aura_phase\d[a-z_]*>\n/m, 'no report generation schema');
    assert.match(prompt, phase === 6 ? /Do not emit `"intent": "confirm_generation"`/ : /Do not emit `<aura_phase/);
    assert.ok(prompt.length < 10_000, `Phase ${phase} consultation exceeds instruction budget`);
  }
});

test('in-place edits preserve the existing plan rather than replaying initialization options', () => {
  for (const phase of [2, 3, 5]) {
    const prompt = api[`buildPhase${phase}EditPrompt`]({ targetSnapshot, userPrompt: 'Refine the explanation only.' });
    assert.doesNotMatch(prompt, /SELECTED PHASE|Option-Specific.*Options A/);
    assert.match(prompt, /preserv|untouched/i);
    assert.ok(prompt.includes('Refine the explanation only.'));
  }
});

test('actual stage prompt assembly retains the selected rule and single-topic scope', () => {
  const prompt = api.buildOutlineAnalysisPrompt({
    ...targetSnapshot,
    outlineSourceStatus: {
      hasUploadedSyllabus: true, uploadedSyllabusNames: ['Syllabus'],
      markedDocCount: 1, markedDocNames: ['Book'], sourceDocCount: 0, sourceDocNames: [],
      hasExistingOutline: false, sourceDocApproved: false, phase1Completed: true,
      phase2BCompleted: true, phase3Completed: true, phase4Completed: true,
      phase5Completed: false, phase5OptionMode: 'objectives',
      phase5TargetTopicPrompt: 'Target Topic 1.2: Roots [id: roots]',
    },
  });
  assert.match(prompt, /SELECTED PHASE 5 OPTION: objectives/);
  assert.match(prompt, /Target Topic 1\.2: Roots/);
  assert.match(prompt, /Emit ONLY the target Chapter and target Topic/);
  assert.doesNotMatch(prompt, /Use the Topic’s mapped Source Headings as the segment plan/);
});
