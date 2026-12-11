import React from 'react';
import { createRoot } from 'react-dom/client';
import { AuraMessageSenderProvider } from '../../src/app/components/engine/AuraMessageIdentity';
import { EngineInlineInputBubble } from '../../src/app/components/engine/EngineInlineInputBubble';
import { ObjectivesPartView } from '../../src/app/components/engine/ObjectivesPartView';

// Real input bubble and real map renderer; only the R2 upload is stubbed so the upload succeeds.
const submissions: any[] = [];
const waitFor = async (condition: () => unknown, message: string) => {
  for (let attempt = 0; attempt < 200; attempt++) {
    if (condition()) return;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  throw new Error(message);
};
const report = (value: unknown) =>
  document.getElementById('result')!.setAttribute('data-result', encodeURIComponent(JSON.stringify(value)));

let openReportClicks = 0;
const renderBubble = (
  container: HTMLElement,
  upload: (file: File) => Promise<string>,
  segmentReport?: unknown,
  uploadEmbed?: (file: File) => Promise<string>,
) =>
  createRoot(container).render(
    <AuraMessageSenderProvider value={{ kind: 'aura', name: 'Aura', seconds: 0, time: '9:00 AM' }}>
      <EngineInlineInputBubble
        prompt={{ kind: 'present_segment_count', segmentId: 's-1', segmentTitle: 'Living Things', suggestedCount: 2, segmentReport, status: 'pending' } as any}
        onUploadPresentImage={upload}
        onUploadPresentEmbed={uploadEmbed}
        onSubmit={submission => submissions.push(submission)}
        onOpenReport={() => { openReportClicks += 1; }}
      />
    </AuraMessageSenderProvider>,
  );
const mapFailureRoot = document.getElementById('root')!;
const uploadFailureRoot = document.createElement('div');
document.body.appendChild(uploadFailureRoot);
renderBubble(mapFailureRoot, async file => `https://pub-aura.r2.dev/Coursework/Images/Presentation/${file.name}`);
renderBubble(uploadFailureRoot, async () => {
  throw new Error('R2 PUT rejected: 403 Forbidden');
});
const suggestionsRoot = document.createElement('div');
document.body.appendChild(suggestionsRoot);

// Exercise Lesson Pre-Phase-1 Setup (`lesson_setup`): video upload -> automatic audio transcription -> Submit
const lessonSubmissions: any[] = [];
const transcribedUrls: string[] = [];
const lessonSetupRoot = document.createElement('div');
document.body.appendChild(lessonSetupRoot);
createRoot(lessonSetupRoot).render(
  <AuraMessageSenderProvider value={{ kind: 'aura', name: 'Aura', seconds: 0, time: '9:05 AM' }}>
    <EngineInlineInputBubble
      prompt={{ kind: 'lesson_setup', partId: 'part-resp-1', partTitle: 'Breathing Mechanics', status: 'pending' } as any}
      onUploadLessonVideo={async file => `https://pub-aura.r2.dev/Coursework/Videos/Main/${file.name}`}
      onTranscribeLessonVideo={async videoUrl => {
        transcribedUrls.push(videoUrl);
        return videoUrl.includes('video_1')
          ? 'Video one explains how the diaphragm contracts downward during inhalation.'
          : 'Video two explains how oxygen diffuses across alveolar walls into capillaries.';
      }}
      onSubmit={submission => lessonSubmissions.push(submission)}
    />
  </AuraMessageSenderProvider>,
);

// Simulate the exact 768px Engine right-hand preview pane (`ObjectivesPartView`) with a desktop-proportioned
// sorting simulator (~820px natural vertical stack: title + instruction + bins + 2x3 card tray + footer).
let simulatorMetrics: {
  innerWidth: number;
  innerHeight: number;
  binsBottom: number;
  trayTop: number;
  footerBottom: number;
} | null = null;
window.addEventListener('message', event => {
  if (event.data && event.data.type === 'sim-metrics') {
    simulatorMetrics = event.data;
  }
});
const sortingSimulatorHtml = [
  '<!doctype html><html><head><meta charset="utf-8"><style>',
  '*{box-sizing:border-box;margin:0;padding:0;font-family:sans-serif}',
  'body{height:100vh;overflow:hidden;display:flex;flex-direction:column;gap:18px;padding:28px 36px;background:#f8fafc}',
  'header{flex:0 0 auto}',
  'h1{font-size:28px;line-height:1.25;margin-bottom:8px}',
  'p{font-size:15px;line-height:1.45;color:#475569}',
  '#bins{flex:1 1 0;min-height:180px;display:grid;grid-template-columns:1fr 1fr;gap:20px}',
  '.bin{border:2px dashed #94a3b8;border-radius:18px;padding:18px;background:#fff}',
  '#tray{flex:0 0 auto;height:330px;display:grid;grid-template-columns:repeat(3,1fr);gap:14px;padding:18px;border-radius:22px;background:#fff;box-shadow:0 8px 24px rgba(15,23,42,0.08)}',
  '.card{border:1px solid #e2e8f0;border-radius:14px;display:grid;place-items:center;font-weight:700}',
  '#footer{flex:0 0 auto;height:48px;display:flex;align-items:center;justify-content:space-between}',
  '</style></head><body>',
  '<header><h1>Living &amp; Non-Living Creations</h1><p>Drag each creation into its matching bin.</p></header>',
  '<div id="bins"><div class="bin">Living</div><div class="bin">Non-Living</div></div>',
  '<div id="tray"><div class="card">Human</div><div class="card">Animal</div><div class="card">Plant</div><div class="card">Water Body</div><div class="card">Mountain</div><div class="card">Stars</div></div>',
  '<div id="footer"><span>0 / 6 sorted</span><button type="button">Reset</button></div>',
  '<script>',
  'const send=()=>{const b=document.getElementById("bins").getBoundingClientRect();const t=document.getElementById("tray").getBoundingClientRect();const f=document.getElementById("footer").getBoundingClientRect();parent.postMessage({type:"sim-metrics",innerWidth:window.innerWidth,innerHeight:window.innerHeight,binsBottom:b.bottom,trayTop:t.top,footerBottom:f.bottom},"*");};',
  'window.addEventListener("load",send);window.addEventListener("resize",send);setTimeout(send,50);',
  '</script>',
  '</body></html>',
].join('');
const sortingSimulatorDataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(sortingSimulatorHtml)}`;
const objectivesPreviewRoot = document.createElement('div');
objectivesPreviewRoot.style.width = '768px';
document.body.appendChild(objectivesPreviewRoot);
createRoot(objectivesPreviewRoot).render(
  <ObjectivesPartView
    part={{
      title: 'God and the Things He Created',
      objectives: [
        {
          title: 'People, Plants, Animals, and Places',
          contents: {
            notes: [],
            images: [],
            videos: [],
            embeds: [
              {
                id: 'e-sort-1',
                index_id: 1,
                title: 'Sort the Creations: Living or Non-Living',
                reference: 'Interactive sorting simulator.',
                fileUrl: sortingSimulatorDataUrl,
                url: '',
              },
            ],
            practiceQuestions: [],
          },
        },
      ],
    }}
    index={0}
    total={1}
    chapterTitle="Creation"
    path={['parts', 0]}
    onEdit={() => {}}
    renderQuestions={() => null}
  />,
);
renderBubble(suggestionsRoot, async file => file.name, {
  id: 's-1',
  title: 'Living Things',
  mediaPlan: [
    {
      kind: 'image',
      title: 'Plant Cell Close-Up',
      gridLayout: 'portrait',
      imagePrompt: 'Realistic microscope-style illustration of one plant cell, green chloroplasts, no text, 7:10 portrait.',
      referenceSpec: 'Learners spot the cell wall and chloroplasts.',
    },
    {
      kind: 'embed',
      title: 'Chloroplast Light & Water Simulator',
      embedPrompt:
        'Build a single-file .html interactive simulator in a non-scrolling 100vw x 100vh layout with left-hand sunlight and water sliders driving real-time oxygen bubble release from a single plant cell, reset button, right-edge clearance, and no tabs, notes, or quizzes.',
      referenceSpec: 'Learners test how light and water control photosynthesis rate.',
    },
    {
      kind: 'embed',
      title: 'Cell Wall Turgor Pressure Explorer',
      embedPrompt:
        'Build a single-file .html interactive simulator with a bottom vacuole water slider showing turgid vs flaccid plant cell wall tension in real time, with right-edge clearance and no tabs, notes, or quizzes.',
      referenceSpec: 'Shows how vacuole water pressure keeps plant cells rigid.',
    },
  ],
}, async file => `https://pub-aura.r2.dev/Coursework/Embed/Presentation/${file.name}`);
// Capture what the Suggestions button writes to the clipboard.
const clipboardWrites: string[] = [];
Object.defineProperty(navigator, 'clipboard', {
  configurable: true,
  value: { writeText: async (text: string) => { clipboardWrites.push(text); } },
});

const pickImage = (container: HTMLElement) => {
  const input = container.querySelector<HTMLInputElement>('input[type=file][accept^=".png"]')!;
  // Bytes no browser can decode: the Col × Row map cannot be drawn.
  const transfer = new DataTransfer();
  transfer.items.add(new File(['not really a png'], 'broken.png', { type: 'image/png' }));
  input.files = transfer.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
};

const pickEmbeds = (container: HTMLElement, files: File[]) => {
  const input = container.querySelector<HTMLInputElement>('input[type=file][accept^=".html"]')!;
  const transfer = new DataTransfer();
  files.forEach(file => transfer.items.add(file));
  input.files = transfer.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
};

(async () => {
  await waitFor(() => mapFailureRoot.querySelector('input[type=file][accept^=".png"]'), 'image input missing');
  pickImage(mapFailureRoot);
  await waitFor(
    () => mapFailureRoot.querySelector('[data-engine-present-image-map-note], [data-engine-present-image-reference] .text-red-300'),
    'image never settled',
  );
  const reference = mapFailureRoot.querySelector('[data-engine-present-image-reference]')?.textContent ?? '';
  mapFailureRoot.querySelector<HTMLButtonElement>('[data-engine-inline-input-submit]')!.click();
  await waitFor(() => submissions.length > 0, 'Submit did not fire');
  const presentImages = submissions[0].presentImages ?? [];

  // A failed upload has no saved URL: Submit waits instead of silently dropping the image.
  await waitFor(() => uploadFailureRoot.querySelector('input[type=file][accept^=".png"]'), 'second image input missing');
  pickImage(uploadFailureRoot);
  await waitFor(
    () => uploadFailureRoot.querySelector('[data-engine-present-image-reference] .text-red-300'),
    'failed upload never surfaced',
  );
  const failedSubmit = uploadFailureRoot.querySelector<HTMLButtonElement>('[data-engine-inline-input-submit]')!;

  const suggestionsButton = suggestionsRoot.querySelector<HTMLButtonElement>('[data-engine-copy-image-suggestions]')!;
  suggestionsButton.click();
  await waitFor(() => suggestionsButton.textContent?.includes('Copied'), 'Suggestions never confirmed the copy');
  const embedSuggestionsButton = suggestionsRoot.querySelector<HTMLButtonElement>('[data-engine-copy-embed-suggestions]')!;
  embedSuggestionsButton.click();
  await waitFor(() => embedSuggestionsButton.textContent?.includes('Copied'), 'Embed Suggestions never confirmed the copy');

  // Upload 2 .html embeds + 1 invalid non-html file on suggestionsRoot, verify invalid blocks Submit until deleted, then submit both .html embeds.
  pickEmbeds(suggestionsRoot, [
    new File(
      ['<!doctype html><html><head><title>Photosynthesis Lab</title></head><body><h1>Light & Water Controls</h1><button>Reset</button></body></html>'],
      'photosynthesis_lab.html',
      { type: 'text/html' },
    ),
    new File(
      ['<!doctype html><html><head><title>Turgor Explorer</title></head><body><h2>Vacuole Water Slider</h2></body></html>'],
      'turgor_explorer.html',
      { type: '' },
    ),
    new File(['plain notes'], 'notes.txt', { type: 'text/plain' }),
  ]);
  await waitFor(
    () =>
      suggestionsRoot.querySelectorAll('[data-engine-present-embed-card]').length === 3 &&
      suggestionsRoot
        .querySelector('[data-engine-present-embed-card="photosynthesis_lab.html"] [data-engine-present-embed-status]')
        ?.textContent?.includes('Ready') &&
      suggestionsRoot
        .querySelector('[data-engine-present-embed-card="turgor_explorer.html"] [data-engine-present-embed-status]')
        ?.textContent?.includes('Ready'),
    'embeds never settled',
  );
  const invalidEmbedBlockedSubmit =
    suggestionsRoot.querySelector<HTMLButtonElement>('[data-engine-inline-input-submit]')!.disabled;
  suggestionsRoot
    .querySelector<HTMLButtonElement>(
      '[data-engine-present-embed-card="notes.txt"] [data-engine-present-embed-delete]',
    )!
    .click();
  await waitFor(
    () => !suggestionsRoot.querySelector<HTMLButtonElement>('[data-engine-inline-input-submit]')!.disabled,
    'deleting invalid embed did not re-enable Submit',
  );
  suggestionsRoot.querySelector<HTMLButtonElement>('[data-engine-inline-input-submit]')!.click();
  await waitFor(() => submissions.length > 1, 'Embed submission did not fire');

  await waitFor(
    () => lessonSetupRoot.querySelector('input[type=file][accept^=".mp4"]'),
    'lesson video input missing',
  );
  const initialLessonSubmitDisabled =
    lessonSetupRoot.querySelector<HTMLButtonElement>('[data-engine-inline-input-submit]')!.disabled;
  {
    const input = lessonSetupRoot.querySelector<HTMLInputElement>('input[type=file][accept^=".mp4"]')!;
    const transfer = new DataTransfer();
    transfer.items.add(new File(['fake-mp4-1'], 'video_1.mp4', { type: 'video/mp4' }));
    transfer.items.add(new File(['fake-mp4-2'], 'video_2.mp4', { type: 'video/mp4' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  await waitFor(
    () =>
      lessonSetupRoot.querySelectorAll('[data-engine-lesson-video-card]').length === 2 &&
      !lessonSetupRoot.querySelector<HTMLButtonElement>('[data-engine-inline-input-submit]')!.disabled,
    'lesson videos never finished auto-transcribing',
  );
  lessonSetupRoot.querySelector<HTMLButtonElement>('[data-engine-inline-input-submit]')!.click();
  await waitFor(() => lessonSubmissions.length > 0, 'Lesson setup submission did not fire');

  await waitFor(() => {
    const iframe = objectivesPreviewRoot.querySelector<HTMLIFrameElement>('[data-engine-embed-viewport] iframe');
    return (
      iframe &&
      iframe.style.transform.startsWith('scale(') &&
      simulatorMetrics !== null &&
      simulatorMetrics.innerWidth >= 1440
    );
  }, 'ObjectivesPartView scaled embed never loaded');
  const previewViewportEl = objectivesPreviewRoot.querySelector<HTMLElement>('[data-engine-embed-viewport]')!;
  const previewIframeEl = previewViewportEl.querySelector<HTMLIFrameElement>('iframe')!;
  const viewportBox = previewViewportEl.getBoundingClientRect();
  const iframeBox = previewIframeEl.getBoundingClientRect();

  suggestionsRoot.querySelector<HTMLButtonElement>('[data-engine-inline-input-open-report]')!.click();
  return {
    openReportClicks,
    suggestions: { copied: clipboardWrites[0] ?? '', label: suggestionsButton.textContent ?? '' },
    embedSuggestions: {
      copied: clipboardWrites[1] ?? '',
      label: embedSuggestionsButton.textContent ?? '',
    },
    embedFlow: {
      invalidEmbedBlockedSubmit,
      presentEmbeds: submissions[1].presentEmbeds ?? [],
      promptText: submissions[1].promptText ?? '',
    },
    scaledEmbedPreview: {
      viewportWidth: Math.round(viewportBox.width),
      viewportHeight: Math.round(viewportBox.height),
      renderedIframeWidth: Math.round(iframeBox.width),
      renderedIframeHeight: Math.round(iframeBox.height),
      innerWidth: simulatorMetrics!.innerWidth,
      innerHeight: simulatorMetrics!.innerHeight,
      transform: previewIframeEl.style.transform,
      binsBottom: Math.round(simulatorMetrics!.binsBottom),
      trayTop: Math.round(simulatorMetrics!.trayTop),
      footerBottom: Math.round(simulatorMetrics!.footerBottom),
    },
    lessonAutoTranscribe: {
      initialLessonSubmitDisabled,
      transcribedUrls,
      submittedVideos: lessonSubmissions[0].lessonVideos ?? [],
      promptText: lessonSubmissions[0].promptText ?? '',
    },
    reference,
    presentImages,
    failedUpload: {
      error: uploadFailureRoot.querySelector('[data-engine-present-image-reference]')?.textContent ?? '',
      submitDisabled: failedSubmit.disabled,
      submitHint: failedSubmit.textContent ?? '',
    },
  };
})().then(
  value => report({ ok: true, ...value }),
  error => report({ ok: false, error: String(error?.message ?? error) }),
);
