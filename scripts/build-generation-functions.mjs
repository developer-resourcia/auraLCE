import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
const functions = ['engine-generate', 'gemini-chat', 'aura-generate-chapter-ai', 'aura-generate-lesson-content', 'aura-generate-practice-questions', 'aura-generate-lesson-script', 'aura-generate-audio', 'aura-generate-bibliography'];
for (const name of functions) {
  const result = await build({ entryPoints: [`src/app/supabase/functions/${name}/index.ts`], bundle: true,
    platform: 'neutral', format: 'esm', target: 'es2022', minify: true, write: false, external: ['npm:*', 'jsr:*'] });
  await mkdir(`supabase/functions/${name}`, { recursive: true });
  await writeFile(`supabase/functions/${name}/index.ts`, result.outputFiles[0].text);
  console.log(`Built standalone ${name}/index.ts`);
}
