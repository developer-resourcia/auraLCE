import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
const bundle = await build({ entryPoints: ['src/utils/engineComposerScroll.ts'], bundle: true, platform: 'node', format: 'esm', write: false });
const { attachComposerScrollBoundary } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

test('composer blocks page gestures, permits internal text scrolling and preserves zoom', () => {
  const previous = globalThis.HTMLTextAreaElement;
  class Textarea {}
  globalThis.HTMLTextAreaElement = Textarea;
  const input = Object.assign(new Textarea(), { scrollTop: 0, clientHeight: 100, scrollHeight: 300 });
  const composer = Object.assign(new EventTarget(), { contains: target => target === input });
  const dispose = attachComposerScrollBoundary(composer);
  const fire = (type, fields = {}, target = composer) => {
    const event = new Event(type, { cancelable: true });
    for (const [key, value] of Object.entries({ ...fields, target })) Object.defineProperty(event, key, { value });
    composer.dispatchEvent(event);
    return event.defaultPrevented;
  };
  try {
    assert.equal(fire('wheel', { deltaY: 40 }), true);
    assert.equal(fire('wheel', { deltaY: 40, ctrlKey: true }), false);
    assert.equal(fire('wheel', { deltaY: 40 }, input), false);
    assert.equal(fire('wheel', { deltaY: -40 }, input), true);
    input.scrollTop = 200;
    assert.equal(fire('wheel', { deltaY: 40 }, input), true);
    assert.equal(fire('wheel', { deltaY: -40 }, input), false);
    fire('touchstart', { touches: [{ clientY: 100 }] });
    assert.equal(fire('touchmove', { touches: [{ clientY: 60 }] }), true);
    assert.equal(fire('touchmove', { touches: [{ clientY: 40 }, { clientY: 80 }] }), false);
    assert.equal(fire('touchmove', { touches: [{ clientY: 20 }] }), false);
    fire('touchcancel');
    assert.equal(fire('touchmove', { touches: [{ clientY: 20 }] }), false);
    fire('touchstart', { touches: [{ clientY: 100 }] });
    assert.equal(fire('touchmove', { touches: [{ clientY: 60 }] }), true);
    dispose();
    assert.equal(fire('wheel', { deltaY: 40 }), false);
  } finally {
    dispose();
    if (previous) globalThis.HTMLTextAreaElement = previous;
    else delete globalThis.HTMLTextAreaElement;
  }
});
