import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
const bundle = await build({ entryPoints: ['src/utils/engineComposerLayout.ts'], bundle: true, platform: 'node', format: 'esm', write: false });
const { attachEngineComposerLayout } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

function fixture() {
  const names = ['window', 'document', 'ResizeObserver', 'HTMLTextAreaElement', 'requestAnimationFrame', 'cancelAnimationFrame'];
  const previous = names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  const style = () => {
    const values = new Map();
    return {
      getPropertyValue: property => values.get(property)?.value ?? '',
      getPropertyPriority: property => values.get(property)?.priority ?? '',
      setProperty: (property, value, priority = '') => values.set(property, { value, priority }),
      removeProperty: property => values.delete(property),
    };
  };
  const attributes = new Map();
  const root = { style: style(), getAttribute: name => attributes.get(name) ?? null, setAttribute: (name, value) => attributes.set(name, value), removeAttribute: name => attributes.delete(name) };
  const body = { style: style() };
  const viewport = Object.assign(new EventTarget(), { height: 820, offsetTop: 0, scale: 1 });
  const query = Object.assign(new EventTarget(), { matches: true });
  const browser = Object.assign(new EventTarget(), { innerHeight: 900, scrollY: 300, visualViewport: viewport, matchMedia: () => query, scrollTo: ({ top }) => { browser.scrollY = top; } });
  class Textarea {}
  const input = new Textarea();
  const dom = Object.assign(new EventTarget(), { documentElement: root, body, activeElement: null });
  let nativeLift = 0;
  const composer = Object.assign(new EventTarget(), { contains: element => element === input, getBoundingClientRect: () => ({ height: 180.2, bottom: browser.innerHeight - nativeLift - (Number.parseFloat(root.style.getPropertyValue('--engine-keyboard-inset')) || 0) }) });
  let availableComposer = composer;
  const messages = { scrollTop: 0, getBoundingClientRect: () => ({ top: -204 }) };
  let observer;
  const frames = new Map();
  let nextFrame = 0;
  Object.assign(globalThis, {
    window: browser, document: dom, HTMLTextAreaElement: Textarea,
    ResizeObserver: class { constructor(callback) { this.callback = callback; this.disconnected = false; observer = this; } observe() {} disconnect() { this.disconnected = true; } },
    requestAnimationFrame: callback => { frames.set(++nextFrame, callback); return nextFrame; },
    cancelAnimationFrame: frame => frames.delete(frame),
  });
  return {
    root, body, viewport, browser, dom, input, messages, query, composer,
    attach: onLayout => attachEngineComposerLayout(() => availableComposer, onLayout),
    removeComposer: () => { availableComposer = null; },
    setNativeLift: value => { nativeLift = value; },
    flush: () => { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(callback => callback()); },
    queued: () => frames.size,
    observer: () => observer,
    restore: () => previous.forEach(([name, descriptor]) => { if (descriptor) Object.defineProperty(globalThis, name, descriptor); else delete globalThis[name]; }),
  };
}

test('mobile chat contains scrolling before keyboard opens and restores previous page styles on exit', () => {
  const env = fixture();
  try {
    env.body.style.setProperty('width', '95%', 'important');
    const dispose = env.attach();
    assert.equal(env.root.getAttribute('data-engine-keyboard'), null);
    assert.equal(env.root.getAttribute('data-engine-chat-layout'), 'contained');
    assert.equal(env.body.style.getPropertyValue('position'), 'fixed');
    env.dom.activeElement = env.input;
    env.dom.dispatchEvent(new Event('focusin'));
    env.flush();
    assert.equal(env.root.getAttribute('data-engine-keyboard'), null);
    env.viewport.height = 560;
    env.viewport.dispatchEvent(new Event('resize'));
    env.flush();
    assert.equal(env.root.getAttribute('data-engine-keyboard'), 'open');
    assert.equal(env.body.style.getPropertyValue('position'), 'fixed');
    assert.equal(env.body.style.getPropertyValue('top'), '-300px');
    assert.equal(env.root.style.getPropertyValue('--engine-keyboard-inset'), '340px');
    env.messages.scrollTop += 80;
    env.dom.activeElement = null;
    env.dom.dispatchEvent(new Event('focusout'));
    env.flush();
    assert.equal(env.root.getAttribute('data-engine-keyboard'), 'open');
    assert.equal(env.root.style.getPropertyValue('--engine-keyboard-inset'), '340px');
    env.viewport.height = 820;
    env.viewport.dispatchEvent(new Event('resize'));
    env.flush();
    assert.equal(env.browser.scrollY, 300);
    assert.equal(env.body.style.getPropertyValue('position'), 'fixed');
    assert.equal(env.root.getAttribute('data-engine-chat-layout'), 'contained');
    assert.equal(env.root.getAttribute('data-engine-keyboard'), null);
    dispose();
    assert.equal(env.body.style.getPropertyValue('position'), '');
    assert.equal(env.body.style.getPropertyValue('width'), '95%');
    assert.equal(env.body.style.getPropertyPriority('width'), 'important');
    assert.equal(env.root.getAttribute('data-engine-keyboard'), null);
    assert.equal(env.root.style.getPropertyValue('--engine-keyboard-inset'), '');
  } finally { env.restore(); }
});

test('keyboard viewport changes correct positioning immediately before another animation frame', () => {
  const env = fixture();
  try {
    env.dom.activeElement = env.input;
    env.viewport.height = 560;
    const dispose = env.attach();
    env.viewport.offsetTop = 12;
    env.viewport.dispatchEvent(new Event('scroll'));
    assert.equal(env.queued(), 0);
    assert.equal(env.root.style.getPropertyValue('--engine-keyboard-inset'), '328px');
    env.viewport.height = 500;
    env.viewport.dispatchEvent(new Event('resize'));
    assert.equal(env.queued(), 0);
    assert.equal(env.root.style.getPropertyValue('--engine-keyboard-inset'), '388px');
    env.browser.dispatchEvent(new Event('resize'));
    assert.equal(env.queued(), 1);
    env.flush();
    assert.equal(env.root.style.getPropertyValue('--engine-keyboard-inset'), '388px');
    assert.equal(env.root.style.getPropertyValue('--engine-chat-visible-height'), '500px');
    dispose();
    assert.equal(env.root.style.getPropertyValue('--engine-chat-visible-height'), '');
  } finally { env.restore(); }
});

test('viewport corrections cancel stale scheduled focus measurements', () => {
  const env = fixture();
  try {
    const dispose = env.attach();
    env.dom.activeElement = env.input;
    env.dom.dispatchEvent(new Event('focusin'));
    assert.equal(env.queued(), 1);
    env.viewport.height = 560;
    env.viewport.dispatchEvent(new Event('resize'));
    assert.equal(env.queued(), 0);
    assert.equal(env.root.style.getPropertyValue('--engine-keyboard-inset'), '340px');
    env.setNativeLift(340);
    env.viewport.dispatchEvent(new Event('scroll'));
    assert.equal(env.queued(), 0);
    assert.equal(env.root.style.getPropertyValue('--engine-keyboard-inset'), '0px');
    dispose();
  } finally { env.restore(); }
});

test('native keyboard lift and app lift never add together and settle without oscillation', () => {
  const env = fixture();
  try {
    env.dom.activeElement = env.input;
    env.viewport.height = 560;
    env.setNativeLift(340);
    const dispose = env.attach();
    assert.equal(env.root.style.getPropertyValue('--engine-keyboard-inset'), '0px');
    assert.equal(env.root.getAttribute('data-engine-keyboard'), 'open');
    env.setNativeLift(0);
    env.viewport.dispatchEvent(new Event('scroll'));
    env.flush();
    assert.equal(env.root.style.getPropertyValue('--engine-keyboard-inset'), '340px');
    env.setNativeLift(340);
    env.viewport.dispatchEvent(new Event('scroll'));
    env.flush();
    assert.equal(env.root.style.getPropertyValue('--engine-keyboard-inset'), '0px');
    for (let iteration = 0; iteration < 5; iteration += 1) {
      env.viewport.dispatchEvent(new Event('resize'));
      env.flush();
      assert.equal(env.root.style.getPropertyValue('--engine-keyboard-inset'), '0px');
    }
    dispose();
    env.viewport.dispatchEvent(new Event('scroll'));
    assert.equal(env.queued(), 0);
  } finally { env.restore(); }
});

test('viewport scrolling without an open keyboard does not move the composer', () => {
  const env = fixture();
  try {
    const dispose = env.attach();
    env.viewport.dispatchEvent(new Event('scroll'));
    assert.equal(env.queued(), 0);
    dispose();
  } finally { env.restore(); }
});

test('switching to desktop releases keyboard lock; disposal removes callbacks and observer', () => {
  const env = fixture();
  try {
    env.dom.activeElement = env.input;
    env.viewport.height = 560;
    const dispose = env.attach();
    env.query.matches = false;
    env.query.dispatchEvent(new Event('change'));
    env.flush();
    assert.equal(env.body.style.getPropertyValue('position'), '');
    assert.equal(env.root.style.getPropertyValue('--engine-keyboard-inset'), '0px');
    env.browser.dispatchEvent(new Event('orientationchange'));
    dispose();
    assert.equal(env.queued(), 0);
    assert.equal(env.observer().disconnected, true);
    env.viewport.dispatchEvent(new Event('resize'));
    env.dom.dispatchEvent(new Event('focusin'));
    assert.equal(env.queued(), 0);
  } finally { env.restore(); }
});

test('cleanup during an open keyboard always restores document scrolling', () => {
  const env = fixture();
  try {
    env.dom.activeElement = env.input;
    env.viewport.height = 560;
    const dispose = env.attach();
    dispose();
    assert.equal(env.body.style.getPropertyValue('position'), '');
    assert.equal(env.root.getAttribute('data-engine-keyboard'), null);
    assert.equal(env.browser.scrollY, 300);
  } finally { env.restore(); }
});

test('composer growth resizes reserved space without relocking the page', () => {
  const env = fixture();
  try {
    env.dom.activeElement = env.input;
    env.viewport.height = 560;
    const dispose = env.attach();
    env.messages.scrollTop += 40;
    env.composer.getBoundingClientRect = () => ({ height: 240.4, bottom: 900 });
    env.observer().callback();
    env.flush();
    assert.equal(env.root.style.getPropertyValue('--engine-composer-height'), '240px');
    assert.equal(env.body.style.getPropertyValue('top'), '-300px');
    dispose();
    assert.equal(env.browser.scrollY, 300);
  } finally { env.restore(); }
});

test('missing visual viewport still confines chat scrolling without inventing keyboard offsets', () => {
  const env = fixture();
  try {
    env.browser.visualViewport = null;
    env.dom.activeElement = env.input;
    const dispose = env.attach();
    assert.equal(env.root.getAttribute('data-engine-keyboard'), null);
    assert.equal(env.root.getAttribute('data-engine-chat-layout'), 'contained');
    assert.equal(env.root.style.getPropertyValue('--engine-keyboard-inset'), '0px');
    dispose();
  } finally { env.restore(); }
});

test('strict lifecycle reattachment does not retain body locks or CSS variables', () => {
  const env = fixture();
  try {
    env.dom.activeElement = env.input;
    env.viewport.height = 560;
    const first = env.attach();
    first();
    const second = env.attach();
    assert.equal(env.root.getAttribute('data-engine-keyboard'), 'open');
    second();
    assert.equal(env.body.style.getPropertyValue('position'), '');
    assert.equal(env.root.style.getPropertyValue('--engine-composer-height'), '');
  } finally { env.restore(); }
});

test('losing the composer releases listeners and keyboard styles immediately', () => {
  const env = fixture();
  try {
    env.dom.activeElement = env.input;
    env.viewport.height = 560;
    const dispose = env.attach();
    env.removeComposer();
    env.browser.dispatchEvent(new Event('resize'));
    env.flush();
    assert.equal(env.root.getAttribute('data-engine-keyboard'), null);
    assert.equal(env.root.getAttribute('data-engine-chat-layout'), null);
    assert.equal(env.body.style.getPropertyValue('position'), '');
    assert.equal(env.root.style.getPropertyValue('--engine-keyboard-inset'), '0px');
    assert.equal(env.observer().disconnected, true);
    const wheel = new Event('wheel', { cancelable: true });
    env.composer.dispatchEvent(wheel);
    assert.equal(wheel.defaultPrevented, false);
    dispose();
  } finally { env.restore(); }
});

test('geometry updates notify follow-scroll after layout properties change', () => {
  const env = fixture();
  try {
    const heights = [];
    const dispose = env.attach(() => heights.push(env.root.style.getPropertyValue('--engine-composer-height')));
    env.composer.getBoundingClientRect = () => ({ height: 260, bottom: 900 });
    env.observer().callback();
    env.flush();
    assert.deepEqual(heights, ['180px', '260px']);
    dispose();
  } finally { env.restore(); }
});
