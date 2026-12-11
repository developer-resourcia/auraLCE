import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');

const bundle = await build({
  stdin: {
    contents: `
      export { createElement } from 'react';
      export { renderToStaticMarkup } from 'react-dom/server';
      export * from './src/utils/outlineApprovalBubble';
      export * from './src/app/components/engine/OutlinePhaseApprovalBubble';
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

const {
  createElement,
  renderToStaticMarkup,
  parseOutlinePhaseApprovalMessage,
  OutlinePhaseApprovalBubble,
} = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

test('parses and renders Phase 1 -> Phase 2 approval bubble with structured AI-card sections, Option B keycap, numbered chapters, and approval footer', () => {
  const rawMessage =
    'Approved Domain "God, Creation, and Attributes" (Subdomains: Nature of God as Creator, Uniqueness of Humankind). Proceed to Phase 2: Course Structure (Units & Chapters) and adopt the Domain as the Unit ("God, Creation, and Attributes") and each Subdomain directly 1-to-1 as a Chapter.';

  const parsed = parseOutlinePhaseApprovalMessage(rawMessage);
  assert.ok(parsed);
  assert.equal(parsed.approvedPhase, '1');
  assert.equal(parsed.phaseBadge, 'Phase 1 Approved');
  assert.equal(parsed.nextPhaseBadge, 'Phase 2 · Course Structure');
  assert.equal(parsed.targetTitle, 'God, Creation, and Attributes');
  assert.deepEqual(parsed.scopeItems, ['Nature of God as Creator', 'Uniqueness of Humankind']);
  assert.equal(parsed.optionBadge, 'Option B');
  assert.equal(parsed.optionInfo?.letter, 'B');
  assert.equal(parsed.optionInfo?.title, '1-to-1 Direct Mapping');
  assert.equal(parsed.scopeSectionLabel, 'Unit Chapters (1-to-1)');
  assert.equal(parsed.scopeCountLabel, '2 Chapters');
  assert.deepEqual(parsed.scopeTree, [
    { label: 'Chapter 1: Nature of God as Creator' },
    { label: 'Chapter 2: Uniqueness of Humankind' },
  ]);
  assert.equal(parsed.heading, 'Phase 2: Course Structure');
  assert.equal(parsed.subtitle, 'God, Creation, and Attributes');

  const html = renderToStaticMarkup(createElement(OutlinePhaseApprovalBubble, { approval: parsed }));
  assert.doesNotMatch(html, /—/);
  assert.match(html, /bg-transparent/);
  assert.doesNotMatch(html, /bg-cyan-500\/12|ring-inset/);
  assert.ok(html.indexOf('Phase 2: Course Structure') < html.indexOf('God, Creation, and Attributes'));
  assert.match(html, /data-engine-card-summary="true"/);
  assert.match(html, /Option B/);
  assert.match(html, /1-to-1 Direct Mapping/);
  assert.match(html, /data-engine-card-stats="true"/);
  assert.match(html, />Chapters<\/p><p[^>]*>2<\/p>/);
  assert.match(html, /data-engine-card-breakdown="true"/);
  assert.match(html, /Chapter 1:<\/span>\s*<span[^>]*>Nature of God as Creator/);
  assert.match(html, /Chapter 2:<\/span>\s*<span[^>]*>Uniqueness of Humankind/);
  assert.match(html, /data-engine-card-action-taken="approved"/);
  assert.doesNotMatch(html, /data-engine-card-footer-instruction/);
  assert.match(html, /Phase 1 Approved/);
  assert.match(html, /Phase 2 · Course Structure/);

  // Nested parentheses and comma-containing Subdomain/Chapter titles via ApprovalScopeHints
  const nestedParensMessage =
    'Approved Domain "God, Creation, and Attributes" (Subdomains: Nature of God (Creator), Moral Awareness, Choice, and Self-Governance). Proceed to Phase 2: Course Structure (Units & Chapters) with a suggested Unit & Chapter sequence.';
  const hints = {
    subdomainsByDomainTitle: new Map([
      [
        'god, creation, and attributes',
        ['Nature of God (Creator)', 'Moral Awareness, Choice, and Self-Governance'],
      ],
    ]),
  };
  const parsedWithHints = parseOutlinePhaseApprovalMessage(nestedParensMessage, hints);
  assert.ok(parsedWithHints);
  assert.deepEqual(parsedWithHints.scopeItems, [
    'Nature of God (Creator)',
    'Moral Awareness, Choice, and Self-Governance',
  ]);
  assert.equal(parsedWithHints.optionBadge, 'Option A');
  assert.equal(parsedWithHints.optionInfo?.letter, 'A');

  // Inner quotes inside Domain/Unit titles do not break extraction
  const innerQuotesMessage =
    'Approved Domain "Strand 1: "Creation" and Covenant" (Subdomains: Genesis Account, Human Stewardship). Proceed to Phase 2: Course Structure (Units & Chapters) and adopt the Domain as the Unit ("Strand 1: "Creation" and Covenant") and each Subdomain directly 1-to-1 as a Chapter.';
  const parsedInnerQuotes = parseOutlinePhaseApprovalMessage(innerQuotesMessage);
  assert.ok(parsedInnerQuotes);
  assert.equal(parsedInnerQuotes.targetTitle, 'Strand 1: "Creation" and Covenant');
  assert.equal(parsedInnerQuotes.optionBadge, 'Option B');
  assert.equal(parsedInnerQuotes.scopeTree.length, 2);
});

test('parses Phase 1–6 approval and option-selection messages while leaving ordinary user messages untouched', () => {
  // Ordinary conversational user prompts return null so regular ChatText renders them
  assert.equal(parseOutlinePhaseApprovalMessage('Can we rename Chapter 2 to Moral Responsibility?'), null);
  assert.equal(parseOutlinePhaseApprovalMessage('Start'), null);

  // Phase 1 initial approval (before picking Phase 2 option)
  const p1Initial = parseOutlinePhaseApprovalMessage(
    'Approved Domain "The Human Body" (The Circulatory System, The Respiratory System).',
  );
  assert.ok(p1Initial);
  assert.equal(p1Initial.phaseBadge, 'Phase 1 Approved');
  assert.equal(p1Initial.nextPhaseBadge, undefined);
  assert.deepEqual(p1Initial.scopeItems, ['The Circulatory System', 'The Respiratory System']);
  assert.equal(p1Initial.scopeSectionLabel, 'Approved Subdomains');
  assert.equal(p1Initial.scopeCountLabel, '2 Subdomains');

  // Rehydrated DB Phase 1 -> Phase 2 message without explicit Option A/B/C does not invent an option badge
  const p1Rehydrated = parseOutlinePhaseApprovalMessage(
    'Approved Domain "The Human Body". Proceed to Phase 2: Course Structure.',
    {
      subdomainsByDomainTitle: new Map([
        ['the human body', ['The Circulatory System', 'The Respiratory System']],
      ]),
    },
  );
  assert.ok(p1Rehydrated);
  assert.equal(p1Rehydrated.optionBadge, undefined);
  assert.equal(p1Rehydrated.optionInfo, undefined);
  assert.equal(p1Rehydrated.nextPhaseBadge, 'Phase 2 · Course Structure');
  assert.equal(p1Rehydrated.scopeTree.length, 2);

  // Phase 1 -> Phase 2 Option C with trailing markdown tree
  const p1Multi = parseOutlinePhaseApprovalMessage(
    'Approved Domain "The Human Body" (Subdomains: The Circulatory System, The Respiratory System). Proceed to Phase 2: Course Structure (Units & Chapters) and use the Subdomains as Units and their Sections as Chapters:\n\n- **Unit 1: The Circulatory System**\n  - Chapter 1.1: The Heart\n  - Chapter 1.2: The Blood',
  );
  assert.ok(p1Multi);
  assert.equal(p1Multi.optionBadge, 'Option C');
  assert.equal(p1Multi.scopeSectionLabel, 'Planned Units & Chapters');
  assert.equal(p1Multi.scopeCountLabel, '1 Unit, 2 Chapters');
  assert.deepEqual(p1Multi.scopeTree, [
    {
      label: 'Unit 1: The Circulatory System',
      sublabel: '2 Chapters',
      children: ['Chapter 1.1: The Heart', 'Chapter 1.2: The Blood'],
    },
  ]);
  const p1MultiHtml = renderToStaticMarkup(
    createElement(OutlinePhaseApprovalBubble, { approval: p1Multi }),
  );
  assert.match(p1MultiHtml, />Units<\/p><p[^>]*>1<\/p>/);
  assert.match(p1MultiHtml, />Chapters<\/p><p[^>]*>2<\/p>/);
  assert.doesNotMatch(p1MultiHtml, /—/);
  assert.match(p1MultiHtml, /2 Chapters/);
  assert.match(p1MultiHtml, /Chapter 1\.1:<\/span>\s*<span[^>]*>The Heart/);

  // Phase 2 -> Phase 3 Option B with trailing markdown tree
  const p2Sections = parseOutlinePhaseApprovalMessage(
    'Confirmed Course Structure for Unit "Mechanics" (Kinematics, Dynamics). Proceed to Phase 3: Chapter Pedagogical Contents (descriptions, prerequisites, 4 Bloom objectives, and strictly 2 to 5 topics per chapter — minimum 2, maximum 5) and use the Chapter Sections directly as the Topic titles:\n\n- **Chapter 1: Kinematics**\n  - Topic 1.1: Speed and Velocity\n  - Topic 1.2: Acceleration',
  );
  assert.ok(p2Sections);
  assert.equal(p2Sections.phaseBadge, 'Phase 2 Approved');
  assert.equal(p2Sections.nextPhaseBadge, 'Phase 3 · Chapter Contents');
  assert.equal(p2Sections.optionBadge, 'Option B');
  assert.equal(p2Sections.scopeSectionLabel, 'Chapters & Planned Topics');
  assert.equal(p2Sections.scopeCountLabel, '1 Chapter, 2 Topics');
  assert.equal(p2Sections.scopeTree[0]?.sublabel, '2 Topics');
  assert.deepEqual(p2Sections.scopeTree[0]?.children, [
    'Topic 1.1: Speed and Velocity',
    'Topic 1.2: Acceleration',
  ]);

  // Phase 3 -> Phase 4
  const p3To4 = parseOutlinePhaseApprovalMessage(
    'Confirmed Chapter Pedagogical Contents for Unit "Mechanics" (Kinematics, Dynamics). Proceed to Phase 4: Mapping Contents.',
  );
  assert.ok(p3To4);
  assert.equal(p3To4.phaseBadge, 'Phase 3 Approved');
  assert.equal(p3To4.nextPhaseBadge, 'Phase 4 · Mapping Contents');

  // Phase 4 -> Phase 5 Option B (Aligned Objectives)
  const p4To5Obj = parseOutlinePhaseApprovalMessage(
    'Confirmed Content Mapping for Unit "Mechanics" (Kinematics, Dynamics). Proceed to Phase 5: Segmentation and use the aligned Objectives of each Topic as the Segment titles.',
  );
  assert.ok(p4To5Obj);
  assert.equal(p4To5Obj.phaseBadge, 'Phase 4 Approved');
  assert.equal(p4To5Obj.nextPhaseBadge, 'Phase 5 · Segmentation');
  assert.equal(p4To5Obj.optionBadge, 'Option B');
  assert.equal(p4To5Obj.optionInfo?.letter, 'B');
  assert.equal(p4To5Obj.optionInfo?.title, 'Aligned Objectives to Segment Titles');

  // Phase 5 -> Phase 6
  const p5To6 = parseOutlinePhaseApprovalMessage(
    'Confirmed Segmentation for Unit "Mechanics" (Kinematics, Dynamics). Proceed to Phase 6: Schema Compilation.',
  );
  assert.ok(p5To6);
  assert.equal(p5To6.phaseBadge, 'Phase 5 Approved');
  assert.equal(p5To6.nextPhaseBadge, 'Phase 6 · Schema Compilation');

  // Custom setup prompt (Option D Phase 2)
  const customSetup = parseOutlinePhaseApprovalMessage(
    'Let me define my own custom Unit title and Chapter list',
  );
  assert.ok(customSetup);
  assert.equal(customSetup.optionInfo?.letter, 'D');
  assert.equal(customSetup.scopeTree.length, 0);
});
