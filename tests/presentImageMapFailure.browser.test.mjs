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

test('segment images: a map that cannot be drawn still saves and submits, a failed upload blocks Submit, and Suggestions copies the Phase 1 prompts', {
  skip: !browserAvailable,
  timeout: 60000,
}, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'aura-present-image-map-'));
  try {
    const result = await build({
      entryPoints: ['tests/fixtures/presentImageMapFailure.browser.tsx'],
      bundle: true, platform: 'browser', format: 'iife', write: false, jsx: 'automatic',
      loader: { '.css': 'empty' },
      define: { 'process.env.NODE_ENV': '"production"' },
      logLevel: 'error',
    });
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body><div id="root"></div><div id="result"></div><script>${result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
    const file = join(directory, 'image-map.html');
    await writeFile(file, html);
    const { stdout } = await promisify(execFile)(chromium, [
      '--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
      '--disable-background-networking', '--no-first-run', '--no-default-browser-check',
      `--user-data-dir=${join(directory, 'profile')}`,
      '--virtual-time-budget=20000', '--dump-dom', pathToFileURL(file).href,
    ], { timeout: 45000, maxBuffer: 16 * 1024 * 1024 });
    const encoded = stdout.match(/id="result" data-result="([^"]+)"/)?.[1];
    assert.ok(encoded, 'Browser fixture did not finish.');
    const audit = JSON.parse(decodeURIComponent(encoded));
    assert.equal(audit.ok, true, audit.error);
    assert.match(audit.reference, /Col 40 × Row 28/, 'the image stays Ready with its grid reference');
    assert.match(audit.reference, /Map unavailable, the original image is used/);
    assert.equal(audit.presentImages.length, 1, 'the uploaded image is submitted for generation and saving');
    assert.equal(audit.presentImages[0].fileUrl, 'https://pub-aura.r2.dev/Coursework/Images/Presentation/broken.png');
    assert.match(audit.failedUpload.error, /R2 PUT rejected: 403 Forbidden/, 'a failed upload is shown on the card');
    assert.equal(audit.failedUpload.submitDisabled, true, 'Submit waits instead of silently dropping the image');
    assert.match(audit.failedUpload.submitHint, /Delete or re-upload the media that failed/);
    assert.equal(
      audit.suggestions.copied,
      'Image suggestions for "Living Things"\n\n1. Plant Cell Close-Up (Portrait, 7:10 aspect ratio)\nPrompt: Realistic microscope-style illustration of one plant cell, green chloroplasts, no text, 7:10 portrait.\nPurpose: Learners spot the cell wall and chloroplasts.',
      'Suggestions copies the Phase 1 image suggestions and prompts',
    );
    assert.match(audit.suggestions.label, /Copied/);
    assert.equal(
      audit.embedSuggestions.copied,
      [
        'Embed simulator suggestions for "Living Things"',
        '',
        '1. Chloroplast Light & Water Simulator (Self-contained .html interactive simulator)',
        'Prompt: Build a single-file .html interactive simulator in a non-scrolling 100vw x 100vh layout with left-hand sunlight and water sliders driving real-time oxygen bubble release from a single plant cell, reset button, right-edge clearance, and no tabs, notes, or quizzes.',
        'Purpose: Learners test how light and water control photosynthesis rate.',
        '',
        '2. Cell Wall Turgor Pressure Explorer (Self-contained .html interactive simulator)',
        'Prompt: Build a single-file .html interactive simulator with a bottom vacuole water slider showing turgid vs flaccid plant cell wall tension in real time, with right-edge clearance and no tabs, notes, or quizzes.',
        'Purpose: Shows how vacuole water pressure keeps plant cells rigid.',
      ].join('\n'),
      'Embed Suggestions copies all Phase 1 interactive simulator prompts for the segment',
    );
    assert.match(audit.embedSuggestions.label, /Copied/);
    assert.equal(audit.embedFlow.invalidEmbedBlockedSubmit, true, 'non-.html file blocks Submit until deleted');
    assert.equal(audit.embedFlow.presentEmbeds.length, 2, 'multiple .html embeds per segment submit cleanly');
    assert.equal(
      audit.embedFlow.presentEmbeds[0].fileUrl,
      'https://pub-aura.r2.dev/Coursework/Embed/Presentation/photosynthesis_lab.html',
    );
    assert.match(audit.embedFlow.presentEmbeds[0].htmlExcerpt, /Photosynthesis Lab/);
    assert.match(audit.embedFlow.presentEmbeds[0].htmlExcerpt, /Light & Water Controls/);
    assert.equal(
      audit.embedFlow.presentEmbeds[1].fileUrl,
      'https://pub-aura.r2.dev/Coursework/Embed/Presentation/turgor_explorer.html',
    );
    assert.match(
      audit.embedFlow.promptText,
      /2 embeds \(photosynthesis_lab\.html, turgor_explorer\.html\)/,
    );
    assert.equal(audit.scaledEmbedPreview.viewportWidth, 768);
    assert.equal(audit.scaledEmbedPreview.viewportHeight, 480);
    assert.equal(audit.scaledEmbedPreview.renderedIframeWidth, 768, 'scaled iframe fills preview width with zero letterbox gap');
    assert.equal(audit.scaledEmbedPreview.renderedIframeHeight, 480, 'scaled iframe fills preview height with zero letterbox gap');
    assert.equal(audit.scaledEmbedPreview.innerWidth, 1440, 'iframe internal viewport gets full 1440px desktop width');
    assert.equal(audit.scaledEmbedPreview.innerHeight, 900, 'iframe internal viewport gets full 900px desktop height');
    assert.ok(
      audit.scaledEmbedPreview.binsBottom <= audit.scaledEmbedPreview.trayTop,
      'bins and card tray never overlap inside the auto-scaled preview',
    );
    assert.ok(
      audit.scaledEmbedPreview.footerBottom <= audit.scaledEmbedPreview.innerHeight,
      'bottom controls fit completely within the auto-scaled preview viewport',
    );
    assert.equal(audit.lessonAutoTranscribe.initialLessonSubmitDisabled, true);
    assert.deepEqual([...audit.lessonAutoTranscribe.transcribedUrls].sort(), [
      'https://pub-aura.r2.dev/Coursework/Videos/Main/video_1.mp4',
      'https://pub-aura.r2.dev/Coursework/Videos/Main/video_2.mp4',
    ]);
    assert.equal(audit.lessonAutoTranscribe.submittedVideos.length, 2);
    assert.match(audit.lessonAutoTranscribe.submittedVideos[0].transcript, /diaphragm contracts downward/);
    assert.match(audit.lessonAutoTranscribe.submittedVideos[1].transcript, /oxygen diffuses across alveolar walls/);
    assert.match(audit.lessonAutoTranscribe.promptText, /Analyze 2 transcribed lesson videos for Topic "Breathing Mechanics"/);
    assert.equal(audit.openReportClicks, 1, 'Open Report calls onOpenReport without submitting the form');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
