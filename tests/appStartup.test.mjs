import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { transform } = createRequire(require.resolve('vite'))('esbuild');
const React = require('react');
const { renderToString } = require('react-dom/server');
const source = readFileSync('src/app/App.tsx', 'utf8');
const start = source.indexOf('function AppRoutes()');
const end = source.indexOf('\nclass AppRenderBoundary', start);
const compiled = await transform(`${source.slice(start, end)}\nreturn AppRoutes;`, { loader: 'tsx', format: 'cjs', jsx: 'transform' });
const AppRoutes = new Function('React', 'useState', 'useEffect', 'RouterProvider', compiled.code)(React, React.useState, React.useEffect, () => null);

test('startup routes render cleanly without suspending or requiring a Suspense parent', () => {
  const html = renderToString(React.createElement(AppRoutes));
  assert.equal(html, '');
  assert.doesNotMatch(source, /lazy\(/);
});

test('route loader catches failures and ignores completion after unmount', () => {
  const loader = source.slice(start, end);
  assert.match(loader, /if \(active\) setRouter/);
  assert.match(loader, /\.catch\(error/);
  assert.match(loader, /if \(active\) setLoadError/);
  assert.match(loader, /active = false/);
  assert.match(loader, /if \(loadError\) throw loadError/);
  assert.match(loader, /<RouterProvider router=\{router\}/);
});
