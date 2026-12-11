import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
const result = await build({ entryPoints: ['src/app/supabase/functions/engine-generate/index.ts'], bundle: true,
  platform: 'neutral', format: 'esm', target: 'es2022', minify: true, write: false, external: ['npm:*', 'jsr:*'], metafile: true });
const unresolvedImports = Object.values(result.metafile.outputs).flatMap(output => output.imports)
  .filter(dependency => !dependency.external || !/^(npm:|jsr:)/.test(dependency.path));
if (unresolvedImports.length) {
  throw new Error(`Deployable bundle contains unresolved imports: ${unresolvedImports.map(dependency => dependency.path).join(', ')}`);
}
await mkdir('supabase/functions/engine-generate', { recursive: true });
await writeFile('supabase/functions/engine-generate/index.ts', result.outputFiles[0].text);
console.log('Built standalone engine-generate/index.ts with shared validators included.');
