import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('LearnDetail sets a referrer policy before loading its API-controlled YouTube iframe', async () => {
  const source = await readFile(
    new URL('../src/app/components/LearnDetail.tsx', import.meta.url),
    'utf8',
  );
  const start = source.indexOf("const iframe = document.createElement('iframe')");
  const end = source.indexOf('}, [youTubeId]);', start);
  assert.ok(start >= 0 && end > start);
  const player = source.slice(start, end);
  const policy = player.indexOf("iframe.referrerPolicy = 'strict-origin-when-cross-origin'");
  const src = player.indexOf('iframe.src = embedUrl.toString()');
  const mount = player.indexOf('ytHostRef.current.replaceChildren(iframe)');
  assert.ok(policy >= 0 && policy < src && src < mount);
  assert.match(player, /enablejsapi: '1'/);
  assert.match(player, /origin: window\.location\.origin/);
  assert.match(player, /new YT\.Player\(iframe,/);
  assert.match(player, /YT\.PlayerState\.ENDED[\s\S]*onFinishedRef\.current\(\)/);
  assert.match(player, /destroy\?\.\(\)/);
  assert.match(player, /ytHostRef\.current\?\.replaceChildren\(\)/);
  assert.match(source, /title=\{step\.title \|\| 'Lesson video'\}\s+referrerPolicy="strict-origin-when-cross-origin"/);
});
