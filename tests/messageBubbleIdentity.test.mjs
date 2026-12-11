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
      export { AuraMessageAccentProvider, AuraMessageCard } from './src/app/components/engine/AuraMessageCard';
      export { OutlinePhaseApprovalBubble } from './src/app/components/engine/OutlinePhaseApprovalBubble';
      export { parseOutlinePhaseApprovalMessage } from './src/utils/outlineApprovalBubble';
      export {
        AuraMessageAvatar,
        AuraMessageBubbleFrame,
        AuraMessageSenderProvider,
        formatBubbleSeconds,
      } from './src/app/components/engine/AuraMessageIdentity';
      export { EngineInlineInputBubble } from './src/app/components/engine/EngineInlineInputBubble';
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
const h = api.createElement;

const AURA = { kind: 'aura', name: 'Aura', seconds: 12, time: '3:45 PM' };
const FORGE_BOT = { kind: 'forge-bot', name: 'Forge Bot', seconds: 0, time: '3:46 PM' };
const IDENTITY_MARKUP = /data-engine-message-(?:avatar|header|seconds|sender-name|time)/;

const card = title =>
  h(api.AuraMessageCard, {
    withChrome: true,
    model: {
      pill: { label: 'Outline · Proposal' },
      title,
      subtitle: 'Living Things',
      introduction: { lead: 'Aura prepared the next step.' },
      footerInstruction: 'Approve below to continue.',
    },
  });
const framed = child => h(api.AuraMessageBubbleFrame, { className: 'mt-3 first:mt-0' }, child);
const renderInRow = (sender, ...children) =>
  api.renderToStaticMarkup(h(api.AuraMessageSenderProvider, { value: sender }, ...children));
const count = (html, needle) => html.split(needle).length - 1;

test('bubble seconds use compact, never-negative formatting', () => {
  assert.equal(api.formatBubbleSeconds(0), '0s');
  assert.equal(api.formatBubbleSeconds(42.4), '42s');
  assert.equal(api.formatBubbleSeconds(65), '1m 5s');
  assert.equal(api.formatBubbleSeconds(120), '2m');
  assert.equal(api.formatBubbleSeconds(3720), '1h 2m');
  assert.equal(api.formatBubbleSeconds(90000), '1d');
  assert.equal(api.formatBubbleSeconds(-8), '0s');
  assert.equal(api.formatBubbleSeconds(Number.NaN), '0s');
});

test('each stacked Aura bubble gets its own profile picture, name, and seconds outside the bubble', () => {
  const html = renderInRow(AURA, framed(card('Phase 1: Blueprint')), framed(card('Phase 2: Structure Options')));

  assert.equal(count(html, 'data-engine-message-bubble-frame="aura"'), 2);
  assert.equal(count(html, 'data-engine-message-header="aura"'), 2, 'stacked bubbles repeat the header');
  assert.equal(count(html, 'data-engine-message-avatar="aura"'), 2, 'stacked bubbles repeat the avatar');
  assert.match(
    html,
    /data-engine-message-avatar="aura" class="[^"]*absolute right-full top-0 mr-2\.5/,
    'avatar sits in the original left gutter outside the bubble',
  );
  assert.match(html, /data-engine-message-sender-name[^>]*>Aura</);
  assert.match(html, /data-engine-message-seconds[^>]*aria-label="Aura worked for 12 seconds"[^>]*>12s</);
  assert.match(html, /data-engine-message-time="true" class="ml-auto [^"]*rounded-full border[^"]*">3:45 PM</);

  const single = renderInRow(AURA, framed(card('Phase 1: Blueprint')));
  const cardStart = single.indexOf('data-engine-aura-message-card');
  assert.ok(single.indexOf('data-engine-message-header') < cardStart, 'header renders above the bubble');
  assert.doesNotMatch(single.slice(cardStart), IDENTITY_MARKUP, 'identity never renders inside the bubble');
});

test('Forge Bot frames use the system avatar, and isolated cards stay unchanged', () => {
  const botHtml = renderInRow(FORGE_BOT, framed(card('Outline Overview')));
  assert.match(botHtml, /data-engine-message-avatar="forge-bot"/);
  assert.match(botHtml, /data-engine-message-sender-name[^>]*>Forge Bot</);
  assert.match(botHtml, /data-engine-message-seconds[^>]*>0s</);

  const isolatedHtml = api.renderToStaticMarkup(card('Standalone Preview'));
  assert.doesNotMatch(isolatedHtml, IDENTITY_MARKUP);
});

test('pending, submitted, and dismissed inline input bubbles keep identity outside the input card', () => {
  const pendingHtml = renderInRow(
    AURA,
    h(api.EngineInlineInputBubble, {
      prompt: { kind: 'confirm_file_delete', fileName: 'Biology.pdf', status: 'pending' },
      onSubmit: () => {},
    }),
  );
  const inputStart = pendingHtml.indexOf('data-engine-inline-input-bubble="confirm_file_delete"');
  assert.match(pendingHtml, /data-engine-message-bubble-frame="mediator" class="relative mt-3 first:mt-0"/);
  assert.match(pendingHtml, /data-engine-message-avatar="mediator"/, 'input bubbles belong to the Mediator, not Aura');
  assert.match(pendingHtml, /data-engine-message-sender-name[^>]*>Mediator</);
  assert.match(pendingHtml, /aria-label="Mediator relayed this in 0 seconds"/);
  assert.match(pendingHtml, /data-engine-message-seconds[^>]*>0s</);
  assert.match(pendingHtml, /data-engine-message-time="true"[^>]*>3:45 PM</, 'input bubbles reuse their chat row time');
  assert.doesNotMatch(pendingHtml, /data-engine-message-avatar="aura"|>Aura</);
  assert.ok(pendingHtml.indexOf('data-engine-message-header') < inputStart);
  assert.doesNotMatch(pendingHtml.slice(inputStart), IDENTITY_MARKUP);
  assert.match(pendingHtml, /data-engine-inline-input-bubble="confirm_file_delete" class="rounded-2xl rounded-tl-md/);

  const segmentHtml = renderInRow(
    AURA,
    h(api.EngineInlineInputBubble, {
      prompt: {
        kind: 'present_segment_count',
        segmentId: 'segment-1',
        segmentTitle: 'People, Plants, Animals, and Places',
        suggestedCount: 4,
        contentLanguage: 'English',
        status: 'pending',
      },
      onSubmit: () => {},
    }),
  );
  const segmentStart = segmentHtml.indexOf('data-engine-inline-input-bubble="present_segment_count"');
  assert.ok(segmentHtml.indexOf('data-engine-message-header') < segmentStart);
  assert.match(segmentHtml, /data-engine-message-bubble-frame="mediator"/);
  assert.match(segmentHtml, /violet-/);
  assert.doesNotMatch(segmentHtml, /cyan-|sky-|blue-|amber-|purple-/, 'input bubbles use the Mediator violet theme');
  assert.doesNotMatch(segmentHtml.slice(segmentStart), IDENTITY_MARKUP);

  const submittedHtml = renderInRow(
    AURA,
    h(api.EngineInlineInputBubble, {
      prompt: {
        kind: 'confirm_file_delete',
        fileName: 'Biology.pdf',
        status: 'submitted',
        submittedSummary: 'Deleted Biology.pdf',
      },
      onSubmit: () => {},
    }),
  );
  const submittedStart = submittedHtml.indexOf('data-engine-inline-input-submitted');
  assert.ok(submittedHtml.indexOf('data-engine-message-header') < submittedStart);
  assert.doesNotMatch(submittedHtml.slice(submittedStart), IDENTITY_MARKUP);
  assert.match(submittedHtml, /Deleted Biology\.pdf/);
  assert.match(submittedHtml, /data-engine-message-bubble-frame="mediator"/);

  const dismissedHtml = renderInRow(
    AURA,
    h(api.EngineInlineInputBubble, {
      prompt: { kind: 'confirm_file_delete', fileName: 'Biology.pdf', status: 'dismissed' },
      onSubmit: () => {},
    }),
  );
  assert.equal(dismissedHtml, '', 'dismissed inputs render no orphan header');
});

test('user avatars use the app initials palette', () => {
  const html = api.renderToStaticMarkup(
    h(api.AuraMessageAvatar, {
      sender: { kind: 'user', name: 'Ama Mensah', initials: 'AM', avatarGradient: 'from-sky-500 to-sky-600' },
    }),
  );
  assert.match(html, /aria-label="Ama Mensah profile picture"/);
  assert.match(html, /data-engine-message-avatar="user" class="grid h-7 w-7 [^"]*bg-gradient-to-br from-sky-500 to-sky-600"/);
  assert.match(html, />AM</);
});

test('user messages use a plain rounded bubble with the profile picture outside at the bottom-right', async () => {
  const source = await readFile(new URL('../src/app/components/EnginePage.tsx', import.meta.url), 'utf8');
  const rowStart = source.indexOf('data-engine-user-message');
  const row = source.slice(rowStart, source.indexOf('</motion.div>', rowStart));

  assert.match(row, /className=\{`flex items-end justify-end gap-2\.5 /, 'avatar bottom-aligns beside the bubble');
  assert.match(row, /className="min-w-0 max-w-\[85%\] rounded-2xl bg-white\/\[0\.06\] px-4 py-3 text-sm leading-6\.5 text-slate-200"/);
  assert.match(row, /<\/div>\s*<AuraMessageAvatar sender=\{userAvatar\} \/>\s*$/, 'avatar renders after the bubble');
  assert.doesNotMatch(row, /rounded-br-md|ring-inset|AuraMessageBubbleFrame|OutlinePhaseApprovalBubble|Selected Action|You · /);
  assert.match(row, /data-engine-user-structured-bubble[\s\S]*?<ChatText text=\{m\.text\} tone="user" \/>/);
});

test('Mediator is a third persona with its own profile picture, name, and seconds outside the bubble', () => {
  const html = renderInRow({ kind: 'mediator', name: 'Mediator', seconds: 0, time: '3:46 PM' }, framed(card('Phase 1: Blueprint')));
  assert.match(html, /data-engine-message-avatar="mediator" class="[^"]*absolute right-full top-0 mr-2\.5 bg-gradient-to-br from-violet-500 to-indigo-600"/);
  assert.match(html, /aria-label="Mediator profile picture"/);
  assert.match(html, /data-engine-message-sender-name[^>]*>Mediator</);
  assert.match(html, /data-engine-message-seconds[^>]*aria-label="Mediator relayed this in 0 seconds"[^>]*>0s</);
  const cardStart = html.indexOf('data-engine-aura-message-card');
  assert.doesNotMatch(html.slice(cardStart), IDENTITY_MARKUP);
});

test('system input bubbles belong to the Mediator; the retired Doreen persona is gone', async () => {
  const html = renderInRow(
    { kind: 'aura', name: 'Aura', seconds: 0, time: '3:48 PM' },
    h(api.EngineInlineInputBubble, {
      prompt: { kind: 'question_count', stage: 'Quiz', status: 'pending' },
      onSubmit: () => {},
    }),
  );
  assert.match(
    html,
    /data-engine-message-avatar="mediator" class="grid h-7 w-7 shrink-0 place-items-center rounded-full text-white absolute right-full top-0 mr-2\.5 bg-gradient-to-br from-violet-500 to-indigo-600"/,
  );
  assert.match(html, /lucide-arrow-left-right/);
  assert.match(html, /data-engine-message-sender-name[^>]*>Mediator</);
  assert.match(html, /data-engine-message-time="true"[^>]*>3:48 PM</);
  const identitySource = await readFile(
    new URL('../src/app/components/engine/AuraMessageIdentity.tsx', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(identitySource, /doreen|Doreen/);
});

test('messages the teacher did not type are attributed to the Mediator, not the user', async () => {
  const source = await readFile(new URL('../src/app/components/EnginePage.tsx', import.meta.url), 'utf8');

  assert.match(source, /persona: message\.mediator \|\| message\.isBot \|\| approval \? \('mediator' as const\) : \('user' as const\)/);
  assert.match(source, /const grouped = idx > 0 && chatMessagePersonas\[idx - 1\]\.persona === persona;/);
  const mediatorStart = source.indexOf('data-engine-mediator-message');
  const mediatorRow = source.slice(mediatorStart, source.indexOf('</motion.div>', mediatorStart));
  assert.match(mediatorRow, /<div aria-hidden="true" className="w-7 flex-shrink-0" \/>\s*<div className="w-fit min-w-0 max-w-\[88%\]">\s*<AuraMessageBubbleFrame sender=\{mediatorSender\}>/);
  assert.match(mediatorRow, /<OutlinePhaseApprovalBubble approval=\{approvalSummary\} \/>/);
  assert.match(mediatorRow, /\{relayStage\} · Selected Action/);
  assert.match(source, /kind: 'mediator',\s*name: 'Mediator',/);

  // Every generated user-role message is flagged; the composer's typed message is not.
  assert.equal(source.split('mediator: true').length - 1, 21);
  assert.match(source, /id: userMsgId,\s*role: 'user',\s*text,\s*\.\.\.\(attachmentMetas\.length > 0/);
  assert.doesNotMatch(source, /id: userMsgId,\s*role: 'user',\s*text,\s*mediator: true/);
});

test('Mediator attribution survives saving and restoring a chat', () => {
  const stored = api.toStoredMessages(
    [
      { id: 'u-1712345678901', role: 'user', text: 'Approved Domain "Living Things".', mediator: true },
      { id: 'u-1712345678999', role: 'user', text: 'Make the summary shorter' },
    ],
    'Outline',
  );
  assert.equal(stored[0].is_mediator, true);
  assert.equal(stored[1].is_mediator, undefined);
  const restored = api.fromStoredMessages(stored);
  assert.equal(restored[0].mediator, true);
  assert.equal(restored[1].mediator, undefined);
});

test('Mediator bubbles recolor every blue card accent to the Mediator violet', async () => {
  const fullCard = h(api.AuraMessageCard, {
    model: {
      pill: { label: 'Outline · Phase 1 Approved', tone: 'cyan' },
      title: 'Phase 2: Course Structure',
      subtitle: 'Living Things',
      introduction: { lead: 'This proposal locks the approved domain before Phase 2.' },
      summary: { keycap: 'B', badge: 'Option B', title: 'Direct Mapping', text: 'Uses the Domain as the Unit. Keeps every Subdomain as a Chapter.' },
      stats: [{ label: 'Chapters', value: '4' }, { label: 'Language', value: 'English' }],
      breakdown: [{ label: 'Unit 1: Living Things', sublabel: '4 Chapters', bullets: ['Plants', 'Animals'] }],
      actionTaken: { status: 'approved', label: 'Outline · Phase 1 Approved', nextStep: 'Phase 2 · Course Structure' },
    },
  });

  const violetHtml = api.renderToStaticMarkup(h(api.AuraMessageAccentProvider, { value: 'violet' }, fullCard));
  assert.match(violetHtml, /data-engine-card-pill="true" class="[^"]*border-violet-400\/40 text-violet-300"/);
  assert.match(violetHtml, /data-engine-bubble-subtitle="true" class="[^"]*leading-snug text-violet-300\/90"/);
  assert.match(violetHtml, /font-medium text-violet-400">This proposal</);
  assert.match(violetHtml, /border-violet-400\/40 bg-transparent px-1 text-\[9\.5px\] font-bold text-violet-200">B</);
  assert.match(violetHtml, /rounded-full bg-violet-400\/80/);
  assert.match(violetHtml, /tabular-nums text-violet-300">4</);
  assert.match(violetHtml, /border-violet-400\/35 bg-transparent px-1 text-\[10\.5px\] font-bold tabular-nums text-violet-300">1</);
  assert.match(violetHtml, /leading-snug text-violet-400">4 Chapters</);
  assert.match(violetHtml, /text-\[11\.5px\] font-medium text-violet-300/);
  assert.match(
    violetHtml,
    /data-engine-card-next-step-icon="true" class="grid h-4 w-4 shrink-0 place-items-center rounded-full border border-violet-400\/80 bg-transparent"><svg/,
    'next-step arrow sits inside a circle like the approval check',
  );
  assert.doesNotMatch(violetHtml, /cyan-|sky-|blue-/, 'no blue accents remain inside Mediator bubbles');

  const auraHtml = api.renderToStaticMarkup(fullCard);
  assert.match(auraHtml, /border-cyan-400\/35 text-cyan-300/);
  assert.match(auraHtml, /data-engine-card-next-step-icon="true" class="[^"]*rounded-full border border-cyan-400\/80 bg-transparent"/);
  assert.match(auraHtml, /font-medium text-blue-400">This proposal</);
  assert.match(auraHtml, /leading-snug text-sky-400">4 Chapters</);
  assert.doesNotMatch(auraHtml, /violet-/, 'Aura cards keep their cyan theme');

  const approvalHtml = api.renderToStaticMarkup(
    h(
      api.AuraMessageAccentProvider,
      { value: 'violet' },
      h(api.OutlinePhaseApprovalBubble, {
        approval: api.parseOutlinePhaseApprovalMessage('Let me define my own custom Unit title and Chapter list'),
      }),
    ),
  );
  assert.match(approvalHtml, /violet-/);
  assert.doesNotMatch(approvalHtml, /cyan-|sky-|blue-/);

  const source = await readFile(new URL('../src/app/components/EnginePage.tsx', import.meta.url), 'utf8');
  const mediatorStart = source.indexOf('data-engine-mediator-message');
  const mediatorRow = source.slice(mediatorStart, source.indexOf('</motion.div>', mediatorStart));
  assert.match(
    mediatorRow,
    /<AuraMessageAccentProvider value="violet">[\s\S]*<OutlinePhaseApprovalBubble[\s\S]*<\/AuraMessageAccentProvider>/,
  );
  assert.match(mediatorRow, /border-violet-400\/40 bg-transparent px-2 py-0\.5 text-\[10px\] font-semibold tracking-wide text-violet-300/);
  assert.doesNotMatch(mediatorRow, /cyan-|sky-|blue-/);
});

test('Engine chat restores the original gutter and width, and frames every bubble from outside', async () => {
  const source = await readFile(new URL('../src/app/components/EnginePage.tsx', import.meta.url), 'utf8');

  assert.equal(count(source, '<div aria-hidden="true" className="w-7 flex-shrink-0" />'), 3);
  assert.equal(count(source, '<div className="w-fit min-w-0 max-w-[88%]">'), 3);
  assert.match(source, /<AuraMessageSenderProvider value=\{assistantSender\}>/);
  assert.match(
    source,
    /\{showsTextBubble && \(\s*<AuraMessageBubbleFrame className="mt-3 first:mt-0">\s*<div\s+data-engine-error-card/,
  );
  assert.match(source, /<AuraMessageBubbleFrame>\s*<div\s+data-engine-phase4-task-list/);
  assert.match(source, /<AuraMessageBubbleFrame>\s*<div\s+data-engine-phase5-task-list/);
  assert.equal(
    count(source, '<AuraMessageBubbleFrame className="mt-3 first:mt-0">\n                                <div className="block max-w-full rounded-2xl'),
    2,
    'Phase 4 and Phase 5 summary bubbles are framed',
  );
  assert.match(
    source,
    /<AuraMessageBubbleFrame sender=\{\{ kind: 'aura', name: 'Aura', seconds: elapsed, live: true \}\}>\s*<div\s+data-engine-thinking-bubble/,
  );
  assert.match(source, /\{!showsIdentityBubble && <AuraMessageBubbleFrame \/>\}/);
  assert.doesNotMatch(source, /\{!grouped && \(/, 'grouped rows never hide sender identity');

  const chromeCards = [...source.matchAll(/<AuraMessageCard\s+withChrome/g)];
  assert.ok(chromeCards.length >= 7);
  for (const match of chromeCards) {
    const before = source.slice(0, match.index).trimEnd();
    assert.ok(
      before.endsWith('<AuraMessageBubbleFrame className="mt-3 first:mt-0">'),
      `card at offset ${match.index} is framed from outside`,
    );
  }

  const cardSource = await readFile(
    new URL('../src/app/components/engine/AuraMessageCard.tsx', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(cardSource, /AuraMessageIdentity|useAuraMessageSender|AuraMessageBubbleFrame/);

  const inlineSource = await readFile(
    new URL('../src/app/components/engine/EngineInlineInputBubble.tsx', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(inlineSource, /className="mt-2 rounded-2xl rounded-tl-md border border-white\/\[0\.14\]/);
  assert.match(
    inlineSource,
    /<AuraMessageBubbleFrame\s+className="mt-3 first:mt-0"\s+sender=\{rowSender \? \{ kind: 'mediator', name: 'Mediator', seconds: 0, time: rowSender\.time \} : null\}\s*>\s*<EngineInlineInputBubbleBody \{\.\.\.props\} \/>/,
  );
  assert.doesNotMatch(inlineSource, /(?<![A-Za-z])(?:cyan|sky|blue|amber|purple)-\d/, 'input bubbles use only the Mediator violet theme');
  // Error states stay red so they never blend into the violet theme.
  assert.match(inlineSource, /entry\.status === 'error' \? 'text-red-300'/);
  assert.match(inlineSource, /video\.status === 'error' \? 'text-red-300'/);
  assert.match(inlineSource, /vid\.status === 'error' \? \([\s\S]{0,90}text-red-300/);
  assert.match(inlineSource, /text-red-300">\{videoUrlError\}/);
});
