import assert from 'node:assert/strict';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';

test('mobile chat has one message scroller while composer and headers stay fixed', { skip: !process.env.AURA_PLAYWRIGHT_MODULE }, async () => {
  const { chromium } = await import(pathToFileURL(process.env.AURA_PLAYWRIGHT_MODULE).href);
  const html = `<!doctype html><html class="engine-canvas"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/src/styles/index.css"></head><body>
    <div data-engine-shell class="fixed inset-0 z-50 flex min-w-0 flex-col overflow-hidden">
      <div aria-label="Workspace header" class="h-12 bg-black">Workspace</div>
      <div aria-label="Mobile tab header" class="h-12 bg-black">Stages</div>
      <div data-engine-flow class="flex min-h-0 flex-1 flex-col">
        <div data-engine-flow class="relative flex min-h-0 flex-1 flex-col">
          <div data-engine-flow class="relative flex min-h-0 flex-1">
            <aside data-engine-chat data-engine-flow class="absolute inset-0 z-30 flex w-full flex-col overflow-hidden bg-[#161618]">
              <div data-engine-flow class="relative flex min-h-0 flex-1 flex-col">
                <div class="h-[49px] shrink-0"><div aria-label="Mobile contextual header">Context</div></div>
                <div data-engine-message-flow class="flex min-h-0 flex-1 flex-col">
                  <div data-engine-scroll-region id="messages" class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-3.5 py-4">${Array.from({ length: 40 }, (_, index) => `<p class="h-20">Message ${index}</p>`).join('')}</div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
    <footer data-engine-composer class="p-3"><div class="rounded-2xl bg-[#161618]"><textarea aria-label="Message" class="min-h-[72px] max-h-[200px] w-full text-base" rows="3"></textarea><button>Send</button></div></footer>
    <script type="module">import { attachEngineComposerLayout } from '/src/utils/engineComposerLayout.ts'; window.attachChat = () => attachEngineComposerLayout(() => document.querySelector('[data-engine-composer]')); window.disposeChat = window.attachChat(); window.auditReady = true;</script>
  </body></html>`;
  const server = await createServer({
    server: { host: '127.0.0.1', port: 0 },
    plugins: [{ name: 'chat-scroll-audit', configureServer(instance) {
      instance.middlewares.use('/__chat-audit', (_request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(html);
      });
    } }],
  });
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch({ executablePath: process.env.AURA_CHROMIUM_PATH ?? '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__chat-audit`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.auditReady);
    await page.waitForFunction(() => getComputedStyle(document.documentElement).overflowY === 'hidden');
    const read = () => page.evaluate(() => {
      const messages = document.querySelector('#messages');
      return {
        scroll: window.scrollY, messageScroll: messages.scrollTop,
        messageHeight: messages.clientHeight, contentHeight: messages.scrollHeight,
        messageBottom: messages.getBoundingClientRect().bottom,
        composerTop: document.querySelector('footer').getBoundingClientRect().top,
        headerTop: document.querySelector('[aria-label="Workspace header"]').getBoundingClientRect().top,
      };
    });
    const initial = await read();
    assert.ok(initial.contentHeight > initial.messageHeight);
    assert.ok(Math.abs(initial.messageBottom - initial.composerTop) <= 1);
    await page.mouse.move(180, 300);
    await page.mouse.wheel(0, 600);
    await page.waitForFunction(() => document.querySelector('#messages').scrollTop > 0);
    const scrolled = await read();
    assert.equal(scrolled.scroll, initial.scroll);
    assert.equal(scrolled.headerTop, initial.headerTop);
    assert.equal(scrolled.composerTop, initial.composerTop);
    await page.mouse.move(180, initial.composerTop + 20);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(100);
    assert.equal((await read()).messageScroll, scrolled.messageScroll);
    await page.mouse.move(180, 20);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(100);
    assert.equal((await read()).messageScroll, scrolled.messageScroll);
    await page.evaluate(() => {
      window.disposeChat();
      const viewport = Object.assign(new EventTarget(), { height: 400, offsetTop: 0, scale: 1 });
      Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
      window.auditViewport = viewport;
      const input = document.querySelector('textarea');
      input.value = 'Long message\n'.repeat(30);
      input.style.height = '200px';
      input.focus();
      window.disposeChat = window.attachChat();
    });
    await page.waitForFunction(() => document.documentElement.getAttribute('data-engine-keyboard') === 'open');
    await page.waitForTimeout(100);
    const keyboard = await read();
    assert.ok(keyboard.messageHeight > 0);
    assert.ok(keyboard.composerTop >= 96);
    assert.ok(Math.abs(keyboard.messageBottom - keyboard.composerTop) <= 1);
    await page.evaluate(() => document.querySelector('textarea').blur());
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-engine-keyboard')), 'open');
    await page.evaluate(() => { window.auditViewport.height = 844; window.auditViewport.dispatchEvent(new Event('resize')); });
    await page.waitForFunction(() => document.documentElement.getAttribute('data-engine-keyboard') === null);
    assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-engine-chat-layout')), 'contained');
    await page.setViewportSize({ width: 1024, height: 844 });
    await page.waitForFunction(() => document.documentElement.getAttribute('data-engine-chat-layout') === null);
    assert.equal(await page.evaluate(() => document.body.style.position), '');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => document.documentElement.getAttribute('data-engine-chat-layout') === 'contained');
    assert.equal(await page.evaluate(() => document.body.style.position), 'fixed');
    const returned = await read();
    assert.ok(returned.messageHeight > 0);
    assert.ok(Math.abs(returned.messageBottom - returned.composerTop) <= 1);
    await page.evaluate(() => window.disposeChat());
    assert.equal(await page.evaluate(() => document.body.style.position), '');
  } finally {
    await browser?.close();
    await server.close();
  }
});
