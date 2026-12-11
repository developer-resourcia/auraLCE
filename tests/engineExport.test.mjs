import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
const bundle = await build({ entryPoints: ['src/utils/engineExport.ts'], bundle: true, platform: 'node', format: 'cjs', external: ['jspdf'], write: false });
const module = { exports: {} };
new Function('module', 'exports', 'require', bundle.outputFiles[0].text)(module, module.exports, require);
const { engineExportFilename, engineExportMarkdown, engineExportFormat, downloadEngineContent } = module.exports;

test('the rendered source selects PDF or Markdown while other stages download JSON', () => {
  assert.equal(engineExportFormat({ title: 'Source', originalPdf: { url: '/source.pdf' } }), 'pdf');
  assert.equal(engineExportFormat({ title: 'Source.pdf', markdown: '', value: [] }), 'md');
  assert.equal(engineExportFormat({ title: 'Resource.pdf', value: { title: 'Resource' } }), 'json');
});

test('export filenames are safe and replace existing extensions', () => {
  assert.equal(engineExportFilename('Animals.pdf', 'json'), 'Animals.json');
  assert.equal(engineExportFilename('Unit / Chapter: 1', 'md'), 'Unit - Chapter- 1.md');
  assert.equal(engineExportFilename('', 'pdf'), 'Engine content.pdf');
});

test('Markdown exports include nested values, numeric answers and identities without mutation', () => {
  const value = { title: 'Math', mcqs: [{ id: 'q1', options: ['10', '20'], correctAnswer: 0 }], notes: 'A\nB', optional: null };
  const before = JSON.stringify(value);
  const md = engineExportMarkdown('Math', value);
  for (const text of ['# Math', 'mcqs', 'q1', '- 10', '- 20', '**correct Answer:** 0', 'A\nB', 'null']) assert.ok(md.includes(text));
  assert.equal(JSON.stringify(value), before);
});

test('download formats produce real JSON, Markdown and paginated PDF files', async () => {
  const blobs = [];
  const names = [];
  const callbacks = [];
  const originals = { document: globalThis.document, create: URL.createObjectURL, revoke: URL.revokeObjectURL, timeout: globalThis.setTimeout };
  globalThis.document = { body: { appendChild() {} }, createElement: () => ({ click() { names.push(this.download); }, remove() {} }) };
  URL.createObjectURL = blob => { blobs.push(blob); return 'blob:export'; };
  URL.revokeObjectURL = () => {};
  globalThis.setTimeout = callback => { callbacks.push(callback); return 1; };
  try {
    const value = { title: 'Saved title', body: 'long text '.repeat(2500) };
    for (const format of ['json', 'md', 'pdf']) await downloadEngineContent({ title: 'Math', value }, format);
    assert.deepEqual(names, ['Math.json', 'Math.md', 'Math.pdf']);
    assert.deepEqual(JSON.parse(await blobs[0].text()), value);
    assert.ok((await blobs[1].text()).includes('# Math'));
    const pdf = await blobs[2].text();
    assert.ok(pdf.startsWith('%PDF-'));
    assert.ok((pdf.match(/\/Type \/Page\b/g) ?? []).length > 1);
    const originalPdf = new TextEncoder().encode('%PDF-original-file').buffer;
    await downloadEngineContent({ title: 'Original.pdf', originalPdf: { data: originalPdf }, loadValue: () => { throw Error('Must not extract text for PDF'); } }, 'pdf');
    assert.equal(await blobs[3].text(), '%PDF-original-file');
    await downloadEngineContent({ title: 'Source', loadValue: async () => ({ pages: [{ page: 1, text: 'Extracted source' }] }) }, 'json');
    assert.equal(JSON.parse(await blobs[4].text()).pages[0].text, 'Extracted source');
    await assert.rejects(downloadEngineContent({ title: 'Empty' }, 'json'), /No content/);
  } finally {
    callbacks.forEach(callback => callback());
    globalThis.document = originals.document;
    URL.createObjectURL = originals.create;
    URL.revokeObjectURL = originals.revoke;
    globalThis.setTimeout = originals.timeout;
  }
});

test('normal stage headers share downloads without adding exports to Review', () => {
  const engine = readFileSync('src/app/components/EnginePage.tsx', 'utf8');
  const collection = readFileSync('src/app/components/engine/CollectionPanel.tsx', 'utf8');
  assert.match(collection, /<MobileContextHeader downloadData=\{downloadData\}/);
  assert.match(collection, /<EngineDownloadButton data=\{downloadData\}/);
  assert.match(engine, /<MobileContextHeader downloadData=\{outlineDownloadData\}/);
  assert.match(engine, /<MobileContextHeader downloadData=\{sourceDownloadData\}/);
  assert.match(engine, /<EngineDownloadButton data=\{sourceDownloadData\}/);
  const sourceHeader = engine.split('\n').find(line => line.includes('<MobileContextHeader downloadData={sourceDownloadData}'));
  assert.ok(!sourceHeader.includes('title={fileLabel'));
  const review = readFileSync('src/app/components/engine/EngineReviewView.tsx', 'utf8');
  assert.ok(!review.includes('EngineDownloadButton'));
  const download = readFileSync('src/app/components/engine/EngineDownloadButton.tsx', 'utf8');
  assert.ok(!download.includes('DropdownMenu'));
  assert.ok(download.includes('onClick={() => void download()}'));
});

test('mobile downloads sit directly beside the outline navigation on the left', () => {
  const header = readFileSync('src/app/components/engine/MobileContextHeader.tsx', 'utf8');
  assert.match(header, /onNavigation && <button[^\n]*<ListTree[^\n]*\n\s*\{downloadData && <EngineDownloadButton/);
  assert.ok(header.indexOf('<EngineDownloadButton') < header.indexOf('<div className="min-w-0 flex-1"'));
  const collection = readFileSync('src/app/components/engine/CollectionPanel.tsx', 'utf8');
  assert.match(collection, /<EngineDownloadButton data=\{downloadData\} \/>\s*\{tab === 'code' \? <Code2/);
});

test('Markdown source contextual headers control the existing searchable outline', () => {
  const engine = readFileSync('src/app/components/EnginePage.tsx', 'utf8');
  const header = engine.split('\n').find(line => line.includes('<MobileContextHeader downloadData={sourceDownloadData}'));
  assert.match(header, /onNavigation=\{activeDoc.kind === 'marked'/);
  assert.match(header, /navigationOpen=\{sourceOutlineOpen\}/);
  assert.match(engine, /aria-label="Toggle source outline" aria-expanded=\{sourceOutlineOpen\}/);
  assert.match(engine, /<MarkedDocView key=\{activeDoc.file.id\} blocks=\{markedBlocks\} outlineOpen=\{sourceOutlineOpen\} setOutlineOpen=\{setSourceOutlineOpen\}/);
  assert.match(engine, /setSourceOutlineOpen\(false\); \}, \[activeDoc\?\.file.id, activeDoc\?\.kind, contentMode\]/);
});
