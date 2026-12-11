import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { access, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
const chromium = process.env.AURA_CHROMIUM_PATH || '/usr/bin/chromium';
const browserAvailable = await access(chromium).then(() => true, () => false);

test('main Practice and Quiz editors keep imported JSON when an older database load resolves late', {
  skip: !browserAvailable,
  timeout: 60000,
}, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'aura-main-question-import-'));
  try {
    const result = await build({
      entryPoints: ['tests/fixtures/mainQuestionImport.browser.tsx'],
      bundle: true, platform: 'browser', format: 'iife', write: false, jsx: 'automatic',
      loader: { '.css': 'empty' },
      define: { 'process.env.NODE_ENV': '"production"' },
      plugins: [{
        name: 'main-import-test-boundaries',
        setup(plugin) {
          plugin.onResolve({ filter: /\/supabase\/client$/ }, () => ({ path: 'db', namespace: 'audit' }));
          plugin.onResolve({ filter: /\/ResourceDetail$/ }, () => ({ path: 'persona', namespace: 'audit' }));
          plugin.onResolve({ filter: /\/QuestionPreview$/ }, () => ({ path: 'preview', namespace: 'audit' }));
          plugin.onResolve({ filter: /\/WalkthroughProvider$/ }, () => ({ path: 'walkthrough', namespace: 'audit' }));
          plugin.onLoad({ filter: /.*/, namespace: 'audit' }, ({ path }) => ({
            resolveDir: process.cwd(), loader: 'jsx',
            contents: path === 'db'
              ? `export const supabase = { from: (...args) => window.__questionImportDb.from(...args), functions: { invoke: (...args) => window.__questionImportDb.functions.invoke(...args) } };`
              : path === 'persona'
                ? `import React from 'react'; export const ResourceAiModal = ({open, onGenerate}) => open ? <button data-audit-persona-generate onClick={() => onGenerate({instruction_payload: {instruction: {}}, answer_structure: {}}, 'Ghana', 1)}>Generate</button> : null;`
                : path === 'preview'
                  ? 'export const QuestionPreview = () => null;'
                  : 'export const useWalkthrough = () => {}; export const useWalkthroughContext = () => ({});',
          }));
        },
      }],
    });
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body><div id="root"></div><div id="result"></div><script>${result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
    const file = join(directory, 'main-import.html');
    await writeFile(file, html);
    // A file-based fixture uses the production components without starting another dev server
    // or reaching the connected Supabase instance.
    const { stdout } = await promisify(execFile)(chromium, [
      '--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
      '--disable-background-networking', '--no-first-run', '--no-default-browser-check',
      `--user-data-dir=${join(directory, 'profile')}`,
      '--virtual-time-budget=20000', '--dump-dom', pathToFileURL(file).href,
    ], { timeout: 45000, maxBuffer: 16 * 1024 * 1024 });
    const encoded = stdout.match(/id="result" data-result="([^"]+)"/)?.[1];
    assert.ok(encoded, 'Browser fixture did not finish the main import scenarios.');
    const audit = JSON.parse(decodeURIComponent(encoded));
    assert.equal(audit.ok, true, audit.error);
    assert.equal(audit.results.length, 2);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
