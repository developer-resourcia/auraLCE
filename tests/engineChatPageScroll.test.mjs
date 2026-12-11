import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
const bundle = await build({ entryPoints: ['src/utils/engineChatPageScroll.ts'], bundle: true, platform: 'node', format: 'esm', write: false });
const { attachChatPageScrollBoundary } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

test('page boundary blocks blank space and scroll chaining without blocking inner panes or zoom', () => {
  const names = ['document', 'window', 'HTMLElement'];
  const previous = names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  class Element {}
  const body = new Element();
  const root = new Element();
  const viewport = { scale: 1 };
  const dom = Object.assign(new EventTarget(), { body, documentElement: root });
  globalThis.HTMLElement = Element;
  globalThis.document = dom;
  globalThis.window = { visualViewport: viewport, getComputedStyle: element => element.style };
  let enabled = true;
  const release = attachChatPageScrollBoundary(() => enabled);
  const pane = Object.assign(new Element(), {
    style: { overflowY: 'auto', overflowX: 'hidden' },
    scrollTop: 100, scrollHeight: 500, clientHeight: 200, scrollWidth: 200, clientWidth: 200,
  });
  const fire = (type, fields = {}, path = [body, root]) => {
    const event = new Event(type, { cancelable: true });
    Object.defineProperty(event, 'composedPath', { value: () => path });
    for (const [key, value] of Object.entries(fields)) Object.defineProperty(event, key, { value });
    dom.dispatchEvent(event);
    return event.defaultPrevented;
  };
  try {
    assert.equal(fire('wheel', { deltaX: 0, deltaY: 40 }), true);
    assert.equal(fire('wheel', { deltaX: 0, deltaY: 40 }, [pane, body, root]), false);
    pane.scrollTop = 300;
    assert.equal(fire('wheel', { deltaX: 0, deltaY: 40 }, [pane, body, root]), true);
    assert.equal(fire('wheel', { deltaX: 0, deltaY: -40 }, [pane, body, root]), false);
    pane.scrollTop = 0;
    assert.equal(fire('wheel', { deltaX: 0, deltaY: -40 }, [pane, body, root]), true);
    assert.equal(fire('wheel', { deltaX: 0, deltaY: 40, ctrlKey: true }), false);
    fire('touchstart', { touches: [{ clientX: 100, clientY: 100 }] });
    assert.equal(fire('touchmove', { touches: [{ clientX: 100, clientY: 60 }] }), true);
    assert.equal(fire('touchmove', { touches: [{ clientX: 100, clientY: 40 }, { clientX: 50, clientY: 40 }] }), false);
    assert.equal(fire('touchmove', { touches: [{ clientX: 100, clientY: 20 }] }), false);
    viewport.scale = 2;
    assert.equal(fire('wheel', { deltaX: 0, deltaY: 40 }), false);
    viewport.scale = 1;
    enabled = false;
    assert.equal(fire('wheel', { deltaX: 0, deltaY: 40 }), false);
    enabled = true;
    release();
    assert.equal(fire('wheel', { deltaX: 0, deltaY: 40 }), false);
  } finally {
    release();
    for (const [name, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
});
