import { toStrictLesson } from './lessonSchema';
import { toStrictQuestions } from './questionSchema';

export type PresentGridLayout = 'landscape' | 'portrait';

export interface PresentGridReferencePoint {
  col: number;
  row: number;
  position: string;
  xPercent: number;
  yPercent: number;
}

export interface EnginePresentUploadedImage {
  id: string;
  name: string;
  /** Clean original image URL uploaded to R2 (`Coursework/Images/Presentation`). */
  fileUrl: string;
  gridLayout: PresentGridLayout;
  gridReference: string;
  /** Base64 payload (without `data:` prefix) of the composite `Col × Row` map sent ONLY to AI vision. */
  compositeBase64?: string;
  compositeMimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
  /** Local/R2 preview URL for UI rendering (stripped before DB chat JSONB storage). */
  previewUrl?: string;
  /** Composite `Col × Row` map data URL so teachers can inspect reference points in UI. */
  compositePreviewUrl?: string;
}

export interface EnginePresentUploadedVideo {
  id: string;
  name: string;
  sourceKind: 'upload' | 'url';
  /** Populated when `sourceKind === 'upload'` (R2 `Coursework/Videos/Presentation`). */
  fileUrl: string;
  /** Populated when `sourceKind === 'url'` (YouTube, Vimeo, or direct video URL). */
  url: string;
  durationSeconds?: number;
  /** Optional single keyframe JPEG base64 sent ONLY to AI vision for uploaded videos. */
  posterFrameBase64?: string;
  posterMimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
}

export interface EnginePresentUploadedEmbed {
  id: string;
  name: string;
  /** Clean R2 URL of the uploaded self-contained `.html` simulator (`Coursework/Embed/Presentation`). */
  fileUrl: string;
  /**
   * Compact plain-text summary extracted from the `.html` simulator (`<title>`, headings,
   * controls, visible copy) sent ONLY in the AI prompt so Aura authors an accurate title and
   * English pedagogical reference. Stripped before DB chat storage.
   */
  htmlExcerpt?: string;
  /** Transient raw HTML source for immediate `<iframe srcDoc>` preview in UI; stripped before DB storage. */
  previewHtml?: string;
}

export interface EngineLessonUploadedVideo extends EnginePresentUploadedVideo {
  /** Plain-text audio transcript from `aura-transcribe-video` (or teacher-edited transcript). */
  transcript: string;
  /** Confirmed Phase 2 per-video question count (`videos[i].questions.length`). */
  questionCount?: number;
}

export const PRESENT_GRID_PAD = 1;

export function normalizePresentGridLayout(layout?: unknown): PresentGridLayout {
  return layout === 'portrait' ? 'portrait' : 'landscape';
}

export function presentGridDimensions(layout?: unknown): {
  layout: PresentGridLayout;
  cols: number;
  rows: number;
  gridReference: string;
} {
  const normalized = normalizePresentGridLayout(layout);
  const cols = normalized === 'portrait' ? 28 : 40;
  const rows = normalized === 'portrait' ? 40 : 28;
  return {
    layout: normalized,
    cols,
    rows,
    gridReference: `Col ${cols} × Row ${rows}`,
  };
}

export function computePresentGridPointPercent(
  col: number,
  row: number,
  layout?: unknown,
): { xPercent: number; yPercent: number; position: string } {
  const { cols, rows } = presentGridDimensions(layout);
  const clampedCol = Math.max(1, Math.min(cols, Math.round(col)));
  const clampedRow = Math.max(1, Math.min(rows, Math.round(row)));
  const xPercent =
    PRESENT_GRID_PAD + ((clampedCol - 1) / (cols - 1)) * (100 - 2 * PRESENT_GRID_PAD);
  const yPercent =
    PRESENT_GRID_PAD + ((clampedRow - 1) / (rows - 1)) * (100 - 2 * PRESENT_GRID_PAD);
  return {
    xPercent,
    yPercent,
    position: `Col ${clampedCol} × Row ${clampedRow}`,
  };
}

export function buildPresentGridReferencePoints(
  layout?: unknown,
): PresentGridReferencePoint[] {
  const { cols, rows } = presentGridDimensions(layout);
  const points: PresentGridReferencePoint[] = [];
  for (let row = 1; row <= rows; row++) {
    for (let col = 1; col <= cols; col++) {
      const { xPercent, yPercent, position } = computePresentGridPointPercent(col, row, layout);
      points.push({ col, row, position, xPercent, yPercent });
    }
  }
  return points;
}

function loadHtmlImageFromSource(source: File | Blob | string): Promise<{
  img: HTMLImageElement;
  revokeUrl?: string;
}> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let revokeUrl: string | undefined;
    if (typeof source === 'string') {
      if (/^https?:\/\//i.test(source)) {
        img.crossOrigin = 'anonymous';
      }
      img.src = source;
    } else {
      revokeUrl = URL.createObjectURL(source);
      img.src = revokeUrl;
    }
    img.onload = () => resolve({ img, revokeUrl });
    img.onerror = () => {
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
      reject(new Error('Could not decode uploaded image for grid point mapping.'));
    };
  });
}

/**
 * Renders a composite reference-map version of an uploaded image with all
 * `Col 1..40 × Row 1..28` (landscape) or `Col 1..28 × Row 1..40` (portrait)
 * points overlaid at exact `PRESENT_GRID_PAD = 1%` coordinates, framed by a thin
 * outer Col/Row coordinate ruler so 0% of the image content is occluded by text
 * while multimodal vision models can read exact `Col N × Row N` positions.
 */
export async function renderPresentGridComposite(
  source: File | Blob | string,
  layout: PresentGridLayout = 'landscape',
  options?: { maxInnerDimension?: number; jpegQuality?: number },
): Promise<{
  compositeDataUrl: string;
  compositeBase64: string;
  mimeType: 'image/jpeg';
  gridLayout: PresentGridLayout;
  gridReference: string;
  cols: number;
  rows: number;
}> {
  const { layout: normalizedLayout, cols, rows, gridReference } = presentGridDimensions(layout);

  if (typeof document === 'undefined') {
    let rawBase64 = '';
    if (typeof source === 'string') {
      const commaIdx = source.indexOf(',');
      rawBase64 = commaIdx >= 0 ? source.slice(commaIdx + 1) : source;
    } else if (typeof (source as Blob).arrayBuffer === 'function') {
      const bytes = new Uint8Array(await (source as Blob).arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      rawBase64 = typeof btoa === 'function' ? btoa(binary) : '';
    }
    return {
      compositeDataUrl: rawBase64 ? `data:image/jpeg;base64,${rawBase64}` : '',
      compositeBase64: rawBase64,
      mimeType: 'image/jpeg',
      gridLayout: normalizedLayout,
      gridReference,
      cols,
      rows,
    };
  }

  const maxInner = options?.maxInnerDimension ?? 1500;
  const quality = options?.jpegQuality ?? 0.9;
  const { img, revokeUrl } = await loadHtmlImageFromSource(source);

  try {
    const natW = Math.max(320, img.naturalWidth || img.width || 1200);
    const natH = Math.max(240, img.naturalHeight || img.height || 840);
    const scale = Math.min(1, maxInner / Math.max(natW, natH));
    const minTarget = 880;
    const upScale =
      Math.max(natW, natH) < minTarget ? minTarget / Math.max(natW, natH) : scale;
    const imgW = Math.round(natW * upScale);
    const imgH = Math.round(natH * upScale);

    const rulerLeft = Math.max(40, Math.round(Math.min(imgW, imgH) * 0.048));
    const rulerRight = rulerLeft;
    const rulerTop = Math.max(34, Math.round(Math.min(imgW, imgH) * 0.042));
    const rulerBottom = rulerTop;

    const canvasW = imgW + rulerLeft + rulerRight;
    const canvasH = imgH + rulerTop + rulerBottom;
    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D canvas context unavailable for image reference grid.');
    }

    // 1. Outer coordinate ruler frame
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvasW, canvasH);

    const imgX = rulerLeft;
    const imgY = rulerTop;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, imgX, imgY, imgW, imgH);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(imgX - 0.5, imgY - 0.5, imgW + 1, imgH + 1);

    // 2. Subtle major guide lines on every 5th Col & Row for instant visual alignment
    ctx.save();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.lineWidth = 1;
    for (let col = 1; col <= cols; col++) {
      if (col !== 1 && col !== cols && col % 5 !== 0) continue;
      const { xPercent } = computePresentGridPointPercent(col, 1, normalizedLayout);
      const px = imgX + (xPercent / 100) * imgW;
      ctx.beginPath();
      ctx.moveTo(px, imgY);
      ctx.lineTo(px, imgY + imgH);
      ctx.stroke();
    }
    for (let row = 1; row <= rows; row++) {
      if (row !== 1 && row !== rows && row % 5 !== 0) continue;
      const { yPercent } = computePresentGridPointPercent(1, row, normalizedLayout);
      const py = imgY + (yPercent / 100) * imgH;
      ctx.beginPath();
      ctx.moveTo(imgX, py);
      ctx.lineTo(imgX + imgW, py);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Draw every Col N × Row N reference point inside the image bounds
    const baseDotR = Math.max(2.1, Math.min(imgW / cols, imgH / rows) * 0.13);
    const majorDotR = baseDotR * 1.42;
    const points = buildPresentGridReferencePoints(normalizedLayout);
    for (const pt of points) {
      const px = imgX + (pt.xPercent / 100) * imgW;
      const py = imgY + (pt.yPercent / 100) * imgH;
      const isMajor =
        (pt.col === 1 || pt.col === cols || pt.col % 5 === 0) &&
        (pt.row === 1 || pt.row === rows || pt.row % 5 === 0);
      const r = isMajor ? majorDotR : baseDotR;

      // Dark contrast ring (visible on white diagrams)
      ctx.beginPath();
      ctx.arc(px, py, r + 1.15, 0, Math.PI * 2);
      ctx.fillStyle = isMajor ? 'rgba(15, 23, 42, 0.88)' : 'rgba(15, 23, 42, 0.68)';
      ctx.fill();

      // Bright inner reference dot (visible on dark photos)
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = isMajor ? '#fbbf24' : 'rgba(255, 255, 255, 0.92)';
      ctx.fill();
    }

    // 4. Outer Column (1..cols) & Row (1..rows) ruler ticks + numbers
    const colFontPx = Math.max(9, Math.min(13, Math.floor((imgW / cols) * 0.56)));
    const rowFontPx = Math.max(9, Math.min(13, Math.floor((imgH / rows) * 0.58)));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let col = 1; col <= cols; col++) {
      const { xPercent } = computePresentGridPointPercent(col, 1, normalizedLayout);
      const px = imgX + (xPercent / 100) * imgW;
      const isMajor = col === 1 || col === cols || col % 5 === 0;

      ctx.strokeStyle = isMajor ? '#38bdf8' : 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = isMajor ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(px, imgY - (isMajor ? 6 : 3));
      ctx.lineTo(px, imgY);
      ctx.moveTo(px, imgY + imgH);
      ctx.lineTo(px, imgY + imgH + (isMajor ? 6 : 3));
      ctx.stroke();

      const showLabel = imgW / cols >= 16 || isMajor || col % 2 === 1;
      if (showLabel) {
        ctx.font = `${isMajor ? '700' : '600'} ${colFontPx}px ui-sans-serif, system-ui, sans-serif`;
        ctx.fillStyle = isMajor ? '#fde68a' : '#cbd5e1';
        ctx.fillText(String(col), px, Math.round(rulerTop * 0.52));
        ctx.fillText(String(col), px, imgY + imgH + Math.round(rulerBottom * 0.48));
      }
    }

    for (let row = 1; row <= rows; row++) {
      const { yPercent } = computePresentGridPointPercent(1, row, normalizedLayout);
      const py = imgY + (yPercent / 100) * imgH;
      const isMajor = row === 1 || row === rows || row % 5 === 0;

      ctx.strokeStyle = isMajor ? '#38bdf8' : 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = isMajor ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(imgX - (isMajor ? 6 : 3), py);
      ctx.lineTo(imgX, py);
      ctx.moveTo(imgX + imgW, py);
      ctx.lineTo(imgX + imgW + (isMajor ? 6 : 3), py);
      ctx.stroke();

      const showLabel = imgH / rows >= 15 || isMajor || row % 2 === 1;
      if (showLabel) {
        ctx.font = `${isMajor ? '700' : '600'} ${rowFontPx}px ui-sans-serif, system-ui, sans-serif`;
        ctx.fillStyle = isMajor ? '#fde68a' : '#cbd5e1';
        ctx.fillText(String(row), Math.round(rulerLeft * 0.46), py);
        ctx.fillText(String(row), imgX + imgW + Math.round(rulerRight * 0.54), py);
      }
    }

    // Corner badge reminder ("Col × Row")
    ctx.font = `700 ${Math.max(9, colFontPx - 1)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('C\\R', Math.round(rulerLeft * 0.46), Math.round(rulerTop * 0.52));

    const compositeDataUrl = canvas.toDataURL('image/jpeg', quality);
    const commaIdx = compositeDataUrl.indexOf(',');
    const compositeBase64 = commaIdx >= 0 ? compositeDataUrl.slice(commaIdx + 1) : '';

    return {
      compositeDataUrl,
      compositeBase64,
      mimeType: 'image/jpeg',
      gridLayout: normalizedLayout,
      gridReference,
      cols,
      rows,
    };
  } finally {
    if (revokeUrl) URL.revokeObjectURL(revokeUrl);
  }
}

/**
 * Best-effort browser helper to capture video duration and one representative JPEG frame
 * from an uploaded video file so multimodal AI can title/reference the video accurately.
 */
export async function extractVideoPosterFrame(file: File): Promise<{
  durationSeconds?: number;
  posterFrameBase64?: string;
  posterMimeType?: 'image/jpeg';
}> {
  if (typeof document === 'undefined' || typeof URL?.createObjectURL !== 'function') {
    return {};
  }
  const objectUrl = URL.createObjectURL(file);
  return new Promise(resolve => {
    const video = document.createElement('video');
    let settled = false;
    const finish = (res: {
      durationSeconds?: number;
      posterFrameBase64?: string;
      posterMimeType?: 'image/jpeg';
    }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      video.removeAttribute('src');
      try {
        video.load();
      } catch {
        // ignore
      }
      URL.revokeObjectURL(objectUrl);
      resolve(res);
    };
    const timeoutId = setTimeout(() => finish({}), 4500);
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.onerror = () => finish({});
    video.onloadedmetadata = () => {
      const duration =
        Number.isFinite(video.duration) && video.duration > 0
          ? Math.round(video.duration)
          : undefined;
      const targetTime =
        duration && duration > 1 ? Math.min(2, Math.max(0.2, duration * 0.2)) : 0.1;
      try {
        video.currentTime = targetTime;
      } catch {
        finish(duration ? { durationSeconds: duration } : {});
      }
    };
    video.onseeked = () => {
      try {
        const vw = video.videoWidth || 640;
        const vh = video.videoHeight || 360;
        const scale = Math.min(1, 960 / Math.max(vw, vh));
        const cw = Math.max(160, Math.round(vw * scale));
        const ch = Math.max(90, Math.round(vh * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(
            Number.isFinite(video.duration) && video.duration > 0
              ? { durationSeconds: Math.round(video.duration) }
              : {},
          );
          return;
        }
        ctx.drawImage(video, 0, 0, cw, ch);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        const commaIdx = dataUrl.indexOf(',');
        const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
        finish({
          ...(Number.isFinite(video.duration) && video.duration > 0
            ? { durationSeconds: Math.round(video.duration) }
            : {}),
          ...(base64
            ? { posterFrameBase64: base64, posterMimeType: 'image/jpeg' as const }
            : {}),
        });
      } catch {
        finish({});
      }
    };
    video.src = objectUrl;
  });
}

/**
 * Extracts a compact plain-text summary from an uploaded self-contained `.html` simulator so the
 * Phase 2 AI prompt knows what interactive model, controls, and concepts each file simulates
 * without relying on the raw `.html` file name.
 */
export function extractHtmlEmbedSummary(rawHtml: string, maxChars = 800): string {
  const html = String(rawHtml ?? '');
  if (!html.trim()) return '';

  const decodeEntities = (input: string) =>
    input
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();

  const parts: string[] = [];
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch?.[1]) {
    const cleanTitle = decodeEntities(titleMatch[1].replace(/<[^>]+>/g, ' '));
    if (cleanTitle) parts.push(`HTML Title: ${cleanTitle}`);
  }

  const bodyWithoutCode = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(?:style|script|svg|noscript)\b[^>]*>[\s\S]*?<\/(?:style|script|svg|noscript)>/gi, ' ')
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, ' ')
    .replace(/<\/(?:h[1-6]|p|li|button|label|option|div|section|header|footer|tr|td|th)>/gi, ' | ')
    .replace(/<[^>]+>/g, ' ');
  const visibleText = decodeEntities(bodyWithoutCode)
    .replace(/(?:\s*\|\s*)+/g, ' | ')
    .replace(/^\|\s*|\s*\|$/g, '')
    .trim();
  if (visibleText) {
    parts.push(`Visible UI: ${visibleText}`);
  }

  // Fallback for JS/Canvas-rendered simulators whose body DOM starts empty
  if (visibleText.length < 80) {
    const scriptMatches = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
    const literals: string[] = [];
    for (const sm of scriptMatches) {
      const code = sm[1] ?? '';
      for (const strMatch of code.matchAll(/["'`]([A-Z][^"'`\n\\]{4,90})["'`]/g)) {
        const candidate = strMatch[1].replace(/\s+/g, ' ').trim();
        if (
          candidate &&
          !/^(?:https?:|rgba?\(|#[0-9a-f]|use strict|function\b|return\b|const\b|window\.|document\.)/i.test(
            candidate,
          ) &&
          !literals.includes(candidate)
        ) {
          literals.push(candidate);
          if (literals.length >= 12) break;
        }
      }
      if (literals.length >= 12) break;
    }
    if (literals.length > 0) {
      parts.push(`Simulator Labels: ${literals.join(' | ')}`);
    }
  }

  return parts.join(' — ').slice(0, maxChars).trim();
}

export function sanitizePresentUploadedImagesForStorage(
  images?: ReadonlyArray<EnginePresentUploadedImage> | null,
): EnginePresentUploadedImage[] {
  if (!Array.isArray(images)) return [];
  return images
    .filter(img => img && typeof img.fileUrl === 'string' && img.fileUrl.trim().length > 0)
    .map(img => {
      const { layout, gridReference } = presentGridDimensions(img.gridLayout);
      return {
        id: String(img.id || `pimg-${Math.random().toString(36).slice(2, 8)}`),
        name: String(img.name || 'Presentation Image').trim(),
        fileUrl: img.fileUrl.trim(),
        gridLayout: layout,
        gridReference,
      };
    });
}

export function sanitizePresentUploadedVideosForStorage(
  videos?: ReadonlyArray<EnginePresentUploadedVideo> | null,
): EnginePresentUploadedVideo[] {
  if (!Array.isArray(videos)) return [];
  return videos
    .filter(
      vid =>
        vid &&
        ((typeof vid.fileUrl === 'string' && vid.fileUrl.trim().length > 0) ||
          (typeof vid.url === 'string' && vid.url.trim().length > 0)),
    )
    .map(vid => ({
      id: String(vid.id || `pvid-${Math.random().toString(36).slice(2, 8)}`),
      name: String(vid.name || 'Presentation Video').trim(),
      sourceKind: vid.sourceKind === 'url' ? 'url' : 'upload',
      fileUrl: typeof vid.fileUrl === 'string' ? vid.fileUrl.trim() : '',
      url: typeof vid.url === 'string' ? vid.url.trim() : '',
      ...(typeof vid.durationSeconds === 'number' && Number.isFinite(vid.durationSeconds)
        ? { durationSeconds: vid.durationSeconds }
        : {}),
    }));
}

export function sanitizePresentUploadedEmbedsForStorage(
  embeds?: ReadonlyArray<EnginePresentUploadedEmbed> | null,
): EnginePresentUploadedEmbed[] {
  if (!Array.isArray(embeds)) return [];
  return embeds
    .filter(emb => emb && typeof emb.fileUrl === 'string' && emb.fileUrl.trim().length > 0)
    .map(emb => ({
      id: String(emb.id || `pemb-${Math.random().toString(36).slice(2, 8)}`),
      name: String(emb.name || 'Presentation Simulator.html').trim(),
      fileUrl: emb.fileUrl.trim(),
    }));
}

export function sanitizeLessonUploadedVideosForStorage(
  videos?: ReadonlyArray<EngineLessonUploadedVideo> | null,
): EngineLessonUploadedVideo[] {
  if (!Array.isArray(videos)) return [];
  return videos
    .filter(
      vid =>
        vid &&
        ((typeof vid.fileUrl === 'string' && vid.fileUrl.trim().length > 0) ||
          (typeof vid.url === 'string' && vid.url.trim().length > 0)),
    )
    .map(vid => ({
      id: String(vid.id || `lvid-${Math.random().toString(36).slice(2, 8)}`),
      name: String(vid.name || 'Lesson Video').trim(),
      sourceKind: vid.sourceKind === 'url' ? 'url' : 'upload',
      fileUrl: typeof vid.fileUrl === 'string' ? vid.fileUrl.trim() : '',
      url: typeof vid.url === 'string' ? vid.url.trim() : '',
      transcript: typeof vid.transcript === 'string' ? vid.transcript.trim() : '',
      ...(typeof vid.durationSeconds === 'number' && Number.isFinite(vid.durationSeconds)
        ? { durationSeconds: vid.durationSeconds }
        : {}),
      ...(typeof vid.questionCount === 'number' && Number.isFinite(vid.questionCount)
        ? { questionCount: Math.max(0, Math.min(20, Math.round(vid.questionCount))) }
        : {}),
    }));
}

type LessonMediaCarrier = {
  uploadedVideos?: EngineLessonUploadedVideo[];
  uploadedImages?: EnginePresentUploadedImage[];
  uploadedEmbeds?: EnginePresentUploadedEmbed[];
};

function stripLessonMediaPayloads<T extends LessonMediaCarrier>(carrier: T): T {
  return {
    ...carrier,
    ...(carrier.uploadedVideos
      ? { uploadedVideos: sanitizeLessonUploadedVideosForStorage(carrier.uploadedVideos) }
      : {}),
    ...(carrier.uploadedImages
      ? { uploadedImages: sanitizePresentUploadedImagesForStorage(carrier.uploadedImages) }
      : {}),
    ...(carrier.uploadedEmbeds
      ? { uploadedEmbeds: sanitizePresentUploadedEmbedsForStorage(carrier.uploadedEmbeds) }
      : {}),
  };
}

/**
 * Storage copy of a Lesson Phase 1/2 meta or inline input prompt: keeps video URLs and transcripts,
 * clean image URLs, and clean embed URLs while dropping base64 maps, poster frames, and raw HTML.
 */
export function sanitizeLessonGenerationMetaForStorage<
  T extends LessonMediaCarrier & {
    report?: LessonMediaCarrier & { videoPlans?: any[] };
    lessonReport?: LessonMediaCarrier & { videoPlans?: any[] };
  },
>(meta: T): T {
  const cleanReport = <R extends LessonMediaCarrier & { videoPlans?: any[] }>(rep: R): R => ({
    ...stripLessonMediaPayloads(rep),
    ...(Array.isArray(rep.videoPlans)
      ? {
          videoPlans: rep.videoPlans.map(vp => {
            if (!vp || typeof vp !== 'object') return vp;
            const { posterFrameBase64: _pf, posterMimeType: _pm, previewUrl: _pu, ...restVp } = vp;
            return restVp;
          }),
        }
      : {}),
  });
  return {
    ...stripLessonMediaPayloads(meta),
    ...(meta.report ? { report: cleanReport(meta.report) } : {}),
    ...(meta.lessonReport ? { lessonReport: cleanReport(meta.lessonReport) } : {}),
  };
}

type PresentMediaCarrier = {
  uploadedImages?: EnginePresentUploadedImage[];
  uploadedVideos?: EnginePresentUploadedVideo[];
  uploadedEmbeds?: EnginePresentUploadedEmbed[];
};

function stripPresentMediaPayloads<T extends PresentMediaCarrier>(carrier: T): T {
  return {
    ...carrier,
    ...(carrier.uploadedImages
      ? { uploadedImages: sanitizePresentUploadedImagesForStorage(carrier.uploadedImages) }
      : {}),
    ...(carrier.uploadedVideos
      ? { uploadedVideos: sanitizePresentUploadedVideosForStorage(carrier.uploadedVideos) }
      : {}),
    ...(carrier.uploadedEmbeds
      ? { uploadedEmbeds: sanitizePresentUploadedEmbedsForStorage(carrier.uploadedEmbeds) }
      : {}),
  };
}

/**
 * Storage copy of a Present Phase 2 generation meta: keeps the segment, part, and clean media
 * URLs, but drops base64 reference maps, poster frames, HTML simulator previews/excerpts, and local blob previews.
 */
export function sanitizePresentSegmentMetaForStorage<
  T extends PresentMediaCarrier & {
    segment?: PresentMediaCarrier;
    segmentReport?: PresentMediaCarrier;
    allSegments?: PresentMediaCarrier[];
  },
>(meta: T): T {
  return {
    ...stripPresentMediaPayloads(meta),
    ...(meta.segment ? { segment: stripPresentMediaPayloads(meta.segment) } : {}),
    ...(meta.segmentReport ? { segmentReport: stripPresentMediaPayloads(meta.segmentReport) } : {}),
    ...(Array.isArray(meta.allSegments)
      ? { allSegments: meta.allSegments.map(seg => stripPresentMediaPayloads(seg)) }
      : {}),
  };
}

/**
 * Rebuilds reference maps that were dropped from storage (e.g. after a reload) so a re-run of
 * the generation still sends every uploaded image to the AI with its Col × Row map. Best-effort:
 * an image whose map cannot be rebuilt is still reconciled into the output by its clean URL.
 */
export async function restorePresentCompositeMaps<T extends PresentMediaCarrier>(
  meta: T | undefined,
): Promise<T | undefined> {
  if (!meta?.uploadedImages?.length || typeof document === 'undefined') return meta;
  const uploadedImages = await Promise.all(
    meta.uploadedImages.map(async img => {
      if ((img.compositeBase64 ?? '').trim() || !(img.fileUrl ?? '').trim()) return img;
      try {
        const composite = await renderPresentGridComposite(img.fileUrl, img.gridLayout);
        return {
          ...img,
          gridLayout: composite.gridLayout,
          gridReference: composite.gridReference,
          compositeBase64: composite.compositeBase64,
          compositeMimeType: composite.mimeType,
        };
      } catch {
        return img;
      }
    }),
  );
  return { ...meta, uploadedImages };
}

export function normalizePresentAnnotationPosition(
  rawPosition: unknown,
  layout?: unknown,
): string {
  const { cols, rows } = presentGridDimensions(layout);
  const match = String(rawPosition ?? '').match(/Col\s*(\d+)\s*[×x,*:\-\s]+\s*Row\s*(\d+)/i);
  const col = match ? Math.max(1, Math.min(cols, parseInt(match[1], 10))) : Math.round(cols / 2);
  const row = match ? Math.max(1, Math.min(rows, parseInt(match[2], 10))) : Math.round(rows / 2);
  return `Col ${col} × Row ${row}`;
}

/**
 * Ensures `after.images[]`, `after.videos[]`, and `after.embeds[]` in Present Phase 2 always carry the
 * exact clean R2 `fileUrl` / external `url`, selected `gridLayout` (`landscape` | `portrait`),
 * matching `gridReference`, and canonical in-bounds `"Col X × Row Y"` annotation coordinates.
 */
export function reconcilePresentPhase2MultimediaOutput(
  rawAfter: unknown,
  uploadedImages?: ReadonlyArray<EnginePresentUploadedImage>,
  uploadedVideos?: ReadonlyArray<EnginePresentUploadedVideo>,
  uploadedEmbeds?: ReadonlyArray<EnginePresentUploadedEmbed>,
): Record<string, any> | unknown {
  if (!rawAfter || typeof rawAfter !== 'object' || Array.isArray(rawAfter)) {
    return rawAfter;
  }
  const afterObj = { ...(rawAfter as Record<string, any>) };
  const cleanUploadedImages = (uploadedImages ?? []).filter(
    img => img && typeof img.fileUrl === 'string' && img.fileUrl.trim().length > 0,
  );
  const cleanUploadedVideos = (uploadedVideos ?? []).filter(
    vid =>
      vid &&
      ((typeof vid.fileUrl === 'string' && vid.fileUrl.trim().length > 0) ||
        (typeof vid.url === 'string' && vid.url.trim().length > 0)),
  );
  const cleanUploadedEmbeds = (uploadedEmbeds ?? []).filter(
    emb => emb && typeof emb.fileUrl === 'string' && emb.fileUrl.trim().length > 0,
  );

  if (Array.isArray(afterObj.images) || cleanUploadedImages.length > 0) {
    const aiImages = Array.isArray(afterObj.images)
      ? afterObj.images.filter((it: any) => it && typeof it === 'object')
      : [];
    const usedAiIndexes = new Set<number>();
    const mergedImages: Record<string, any>[] = [];

    cleanUploadedImages.forEach((upImg, upIdx) => {
      const dims = presentGridDimensions(upImg.gridLayout);
      const cleanUrl = upImg.fileUrl.trim();
      let matchIdx = aiImages.findIndex(
        (ai: any, idx: number) =>
          !usedAiIndexes.has(idx) &&
          (String(ai.fileUrl ?? '').trim() === cleanUrl ||
            String(ai.url ?? '').trim() === cleanUrl),
      );
      if (matchIdx < 0 && upIdx < aiImages.length && !usedAiIndexes.has(upIdx)) {
        matchIdx = upIdx;
      }
      const aiEntry = matchIdx >= 0 ? aiImages[matchIdx] : null;
      if (matchIdx >= 0) usedAiIndexes.add(matchIdx);

      const rawAnns = Array.isArray(aiEntry?.annotations) ? aiEntry.annotations : [];
      const normalizedAnns = rawAnns
        .filter((a: any) => a && typeof a === 'object')
        .map((a: any, aiIdx: number) => ({
          ...a,
          id:
            typeof a.id === 'string' && a.id.trim()
              ? a.id.trim()
              : `pres_ann_${upIdx + 1}_${aiIdx + 1}`,
          index_id: aiIdx + 1,
          title:
            typeof a.title === 'string' && a.title.trim()
              ? a.title.trim()
              : `Feature ${aiIdx + 1}`,
          position: normalizePresentAnnotationPosition(a.position, dims.layout),
          comment: typeof a.comment === 'string' ? a.comment.trim() : '',
        }));

      // The image title belongs to the AI-written presenter content; the uploaded file name is
      // only an identifier, so it never leaks into the title or reference.
      const fallbackTitle = `Slide Visual ${upIdx + 1}`;
      mergedImages.push({
        ...(aiEntry ?? {}),
        id:
          typeof aiEntry?.id === 'string' && aiEntry.id.trim()
            ? aiEntry.id.trim()
            : `pres_img_${upIdx + 1}`,
        index_id: mergedImages.length + 1,
        title:
          typeof aiEntry?.title === 'string' && aiEntry.title.trim()
            ? aiEntry.title.trim()
            : fallbackTitle,
        reference:
          typeof aiEntry?.reference === 'string'
            ? aiEntry.reference
            : `Uploaded presentation visual ${upIdx + 1}`,
        fileUrl: cleanUrl,
        url: '',
        gridLayout: dims.layout,
        gridReference: dims.gridReference,
        annotations: normalizedAnns,
      });
    });

    aiImages.forEach((ai: any, idx: number) => {
      if (usedAiIndexes.has(idx)) return;
      const dims = presentGridDimensions(ai.gridLayout);
      const normalizedAnns = (Array.isArray(ai.annotations) ? ai.annotations : [])
        .filter((a: any) => a && typeof a === 'object')
        .map((a: any, aiIdx: number) => ({
          ...a,
          id:
            typeof a.id === 'string' && a.id.trim()
              ? a.id.trim()
              : `pres_ann_extra_${idx + 1}_${aiIdx + 1}`,
          index_id: aiIdx + 1,
          title: typeof a.title === 'string' ? a.title : '',
          position: a.position ? normalizePresentAnnotationPosition(a.position, dims.layout) : 'Col 20 × Row 14',
          comment: typeof a.comment === 'string' ? a.comment : '',
        }));
      mergedImages.push({
        ...ai,
        index_id: mergedImages.length + 1,
        gridLayout: dims.layout,
        gridReference: dims.gridReference,
        annotations: normalizedAnns,
      });
    });

    afterObj.images = mergedImages;
  }

  if (Array.isArray(afterObj.videos) || cleanUploadedVideos.length > 0) {
    const aiVideos = Array.isArray(afterObj.videos)
      ? afterObj.videos.filter((it: any) => it && typeof it === 'object')
      : [];
    const usedVideoIndexes = new Set<number>();
    const mergedVideos: Record<string, any>[] = [];

    cleanUploadedVideos.forEach((upVid, upIdx) => {
      const cleanFileUrl = upVid.sourceKind === 'upload' ? upVid.fileUrl.trim() : '';
      const cleanExtUrl = upVid.sourceKind === 'url' ? upVid.url.trim() : '';
      const targetUrl = cleanFileUrl || cleanExtUrl;
      let matchIdx = aiVideos.findIndex(
        (av: any, idx: number) =>
          !usedVideoIndexes.has(idx) &&
          (String(av.fileUrl ?? '').trim() === targetUrl ||
            String(av.url ?? '').trim() === targetUrl),
      );
      if (matchIdx < 0 && upIdx < aiVideos.length && !usedVideoIndexes.has(upIdx)) {
        matchIdx = upIdx;
      }
      const aiEntry = matchIdx >= 0 ? aiVideos[matchIdx] : null;
      if (matchIdx >= 0) usedVideoIndexes.add(matchIdx);

      // Like images, the AI writes the video title; the file name or link label never leaks in.
      const fallbackTitle = `Segment Video ${upIdx + 1}`;
      mergedVideos.push({
        ...(aiEntry ?? {}),
        id:
          typeof aiEntry?.id === 'string' && aiEntry.id.trim()
            ? aiEntry.id.trim()
            : `pres_vid_${upIdx + 1}`,
        index_id: mergedVideos.length + 1,
        title:
          typeof aiEntry?.title === 'string' && aiEntry.title.trim()
            ? aiEntry.title.trim()
            : fallbackTitle,
        reference:
          typeof aiEntry?.reference === 'string' && aiEntry.reference.trim()
            ? aiEntry.reference.trim()
            : `Segment instructional video ${upIdx + 1}`,
        fileUrl: cleanFileUrl,
        url: cleanExtUrl,
      });
    });

    aiVideos.forEach((av: any, idx: number) => {
      if (usedVideoIndexes.has(idx)) return;
      mergedVideos.push({
        ...av,
        index_id: mergedVideos.length + 1,
      });
    });

    afterObj.videos = mergedVideos;
  }

  if (Array.isArray(afterObj.embeds) || cleanUploadedEmbeds.length > 0) {
    const aiEmbeds = Array.isArray(afterObj.embeds)
      ? afterObj.embeds.filter((it: any) => it && typeof it === 'object')
      : [];
    const usedEmbedIndexes = new Set<number>();
    const mergedEmbeds: Record<string, any>[] = [];

    cleanUploadedEmbeds.forEach((upEmb, upIdx) => {
      const cleanUrl = upEmb.fileUrl.trim();
      let matchIdx = aiEmbeds.findIndex(
        (ae: any, idx: number) =>
          !usedEmbedIndexes.has(idx) &&
          (String(ae.fileUrl ?? '').trim() === cleanUrl ||
            String(ae.url ?? '').trim() === cleanUrl),
      );
      if (matchIdx < 0 && upIdx < aiEmbeds.length && !usedEmbedIndexes.has(upIdx)) {
        matchIdx = upIdx;
      }
      const aiEntry = matchIdx >= 0 ? aiEmbeds[matchIdx] : null;
      if (matchIdx >= 0) usedEmbedIndexes.add(matchIdx);

      // Like images and videos, the AI writes the simulator embed title; the .html file name never leaks in.
      const fallbackTitle = `Interactive Simulator ${upIdx + 1}`;
      mergedEmbeds.push({
        ...(aiEntry ?? {}),
        id:
          typeof aiEntry?.id === 'string' && aiEntry.id.trim()
            ? aiEntry.id.trim()
            : `pres_emb_${upIdx + 1}`,
        index_id: mergedEmbeds.length + 1,
        title:
          typeof aiEntry?.title === 'string' && aiEntry.title.trim()
            ? aiEntry.title.trim()
            : fallbackTitle,
        reference:
          typeof aiEntry?.reference === 'string' && aiEntry.reference.trim()
            ? aiEntry.reference.trim()
            : `Segment interactive HTML simulator ${upIdx + 1}`,
        fileUrl: cleanUrl,
        url: '',
      });
    });

    aiEmbeds.forEach((ae: any, idx: number) => {
      if (usedEmbedIndexes.has(idx)) return;
      const extraFileUrl = typeof ae.fileUrl === 'string' ? ae.fileUrl.trim() : '';
      const extraExtUrl = typeof ae.url === 'string' ? ae.url.trim() : '';
      if (!extraFileUrl && !extraExtUrl) return;
      mergedEmbeds.push({
        ...ae,
        id:
          typeof ae.id === 'string' && ae.id.trim()
            ? ae.id.trim()
            : `pres_emb_extra_${idx + 1}`,
        index_id: mergedEmbeds.length + 1,
        title:
          typeof ae.title === 'string' && ae.title.trim()
            ? ae.title.trim()
            : `Interactive Simulator ${mergedEmbeds.length + 1}`,
        reference: typeof ae.reference === 'string' ? ae.reference.trim() : '',
        fileUrl: extraFileUrl,
        url: extraExtUrl,
      });
    });

    afterObj.embeds = mergedEmbeds;
  }

  return afterObj;
}

/**
 * Deterministic reconciler for Lesson Phase 2 (`Aura_Lessons.contents`):
 * - Locks pre-Phase-1 auto-captured `videos[]` (`fileUrl`, `url`, `transcript`, strict `questions[]` with zero `type` field)
 * - Locks Phase 2 uploaded Read `images` into `read[]` (`fileUrl`, `gridLayout`, `gridReference`, clamped `Col N × Row N` `annotations[]`, strict `questions[]`)
 * - Locks Phase 2 uploaded `.html` simulator `embed[]` (`fileUrl`, `url: ""`, AI-authored titles/references, zero blank-URL ghosts)
 * - Normalizes `practiceQuestions[]` via `toStrictLesson` so strict Lesson schema validation always passes.
 */
export function reconcileLessonPhase2MultimediaOutput(
  rawAfter: unknown,
  uploadedVideos?: ReadonlyArray<EngineLessonUploadedVideo>,
  uploadedImages?: ReadonlyArray<EnginePresentUploadedImage>,
  uploadedEmbeds?: ReadonlyArray<EnginePresentUploadedEmbed>,
): Record<string, any> | unknown {
  if (!rawAfter || typeof rawAfter !== 'object' || Array.isArray(rawAfter)) {
    return rawAfter;
  }
  const afterObj = { ...(rawAfter as Record<string, any>) };
  const cleanVideos = (uploadedVideos ?? []).filter(
    vid =>
      vid &&
      ((typeof vid.fileUrl === 'string' && vid.fileUrl.trim().length > 0) ||
        (typeof vid.url === 'string' && vid.url.trim().length > 0)),
  );
  const cleanImages = (uploadedImages ?? []).filter(
    img => img && typeof img.fileUrl === 'string' && img.fileUrl.trim().length > 0,
  );
  const cleanEmbeds = (uploadedEmbeds ?? []).filter(
    emb => emb && typeof emb.fileUrl === 'string' && emb.fileUrl.trim().length > 0,
  );

  // 1. Reconcile pre-Phase-1 captured videos + transcripts + AI-generated video questions
  if (Array.isArray(afterObj.videos) || cleanVideos.length > 0) {
    const aiVideos = Array.isArray(afterObj.videos)
      ? afterObj.videos.filter((it: any) => it && typeof it === 'object')
      : [];
    const usedVideoIndexes = new Set<number>();
    const mergedVideos: Record<string, any>[] = [];

    cleanVideos.forEach((upVid, upIdx) => {
      const cleanFileUrl = upVid.sourceKind === 'upload' ? upVid.fileUrl.trim() : '';
      const cleanExtUrl = upVid.sourceKind === 'url' ? upVid.url.trim() : '';
      const targetUrl = cleanFileUrl || cleanExtUrl;
      let matchIdx = aiVideos.findIndex(
        (av: any, idx: number) =>
          !usedVideoIndexes.has(idx) &&
          (String(av.fileUrl ?? '').trim() === targetUrl ||
            String(av.url ?? '').trim() === targetUrl),
      );
      if (matchIdx < 0 && upIdx < aiVideos.length && !usedVideoIndexes.has(upIdx)) {
        matchIdx = upIdx;
      }
      const aiEntry = matchIdx >= 0 ? aiVideos[matchIdx] : null;
      if (matchIdx >= 0) usedVideoIndexes.add(matchIdx);

      const rawAiVideoQuestions =
        (Array.isArray(aiEntry?.questions) && aiEntry.questions.length > 0
          ? aiEntry.questions
          : null) ??
        (Array.isArray(aiEntry?.checkpointQuestions) && aiEntry.checkpointQuestions.length > 0
          ? aiEntry.checkpointQuestions
          : null) ??
        (Array.isArray(aiEntry?.checkpoints) && aiEntry.checkpoints.length > 0
          ? aiEntry.checkpoints
          : null) ??
        (Array.isArray(aiEntry?.videoQuestions) && aiEntry.videoQuestions.length > 0
          ? aiEntry.videoQuestions
          : null) ??
        (Array.isArray(aiEntry?.mcqs) && aiEntry.mcqs.length > 0 ? aiEntry.mcqs : null) ??
        (Array.isArray(afterObj[`video${upIdx + 1}Questions`])
          ? afterObj[`video${upIdx + 1}Questions`]
          : null) ??
        aiEntry?.questions ??
        [];

      const {
        checkpointQuestions: _dropCq,
        checkpoints: _dropCp,
        videoQuestions: _dropVq,
        mcqs: _dropMcqs,
        ...cleanAiEntry
      } = (aiEntry ?? {}) as Record<string, any>;

      const fallbackTitle = `Lesson Video ${upIdx + 1}`;
      mergedVideos.push({
        ...cleanAiEntry,
        id:
          typeof aiEntry?.id === 'string' && aiEntry.id.trim()
            ? aiEntry.id.trim()
            : `les_vid_${upIdx + 1}`,
        index_id: mergedVideos.length + 1,
        title:
          typeof aiEntry?.title === 'string' && aiEntry.title.trim()
            ? aiEntry.title.trim()
            : fallbackTitle,
        reference:
          typeof aiEntry?.reference === 'string' && aiEntry.reference.trim()
            ? aiEntry.reference.trim()
            : `Lesson instructional video ${upIdx + 1}`,
        fileUrl: cleanFileUrl,
        url: cleanExtUrl,
        transcript:
          typeof upVid.transcript === 'string' && upVid.transcript.trim()
            ? upVid.transcript.trim()
            : typeof aiEntry?.transcript === 'string'
              ? aiEntry.transcript.trim()
              : '',
        questions: toStrictQuestions(rawAiVideoQuestions, { allowBloomType: false }),
      });
    });

    if (cleanVideos.length === 0) {
      aiVideos.forEach((av: any, idx: number) => {
        if (usedVideoIndexes.has(idx)) return;
        const extraFile = typeof av.fileUrl === 'string' ? av.fileUrl.trim() : '';
        const extraUrl = typeof av.url === 'string' ? av.url.trim() : '';
        if (!extraFile && !extraUrl) return;
        mergedVideos.push({
          ...av,
          index_id: mergedVideos.length + 1,
          questions: toStrictQuestions(av.questions, { allowBloomType: false }),
        });
      });
    }

    afterObj.videos = mergedVideos;
    for (const key of Object.keys(afterObj)) {
      if (/^video\d+Questions$/i.test(key) || key === 'videoQuestions') {
        delete afterObj[key];
      }
    }
  }

  // 2. Reconcile Phase 2 uploaded Read Slide images (`read[]`) + Col × Row annotations + read questions
  const rawReadList = Array.isArray(afterObj.read)
    ? afterObj.read
    : Array.isArray(afterObj.readSections)
      ? afterObj.readSections
      : [];
  if (Array.isArray(afterObj.read) || Array.isArray(afterObj.readSections) || cleanImages.length > 0) {
    const aiReads = rawReadList.filter((it: any) => it && typeof it === 'object');
    const usedReadIndexes = new Set<number>();
    const mergedReads: Record<string, any>[] = [];

    cleanImages.forEach((upImg, upIdx) => {
      const dims = presentGridDimensions(upImg.gridLayout);
      const cleanUrl = upImg.fileUrl.trim();
      let matchIdx = aiReads.findIndex(
        (ar: any, idx: number) =>
          !usedReadIndexes.has(idx) &&
          (String(ar.fileUrl ?? '').trim() === cleanUrl ||
            String(ar.url ?? '').trim() === cleanUrl),
      );
      if (matchIdx < 0 && upIdx < aiReads.length && !usedReadIndexes.has(upIdx)) {
        matchIdx = upIdx;
      }
      const aiEntry = matchIdx >= 0 ? aiReads[matchIdx] : null;
      if (matchIdx >= 0) usedReadIndexes.add(matchIdx);

      const rawAnns = Array.isArray(aiEntry?.annotations) ? aiEntry.annotations : [];
      const normalizedAnns = rawAnns
        .filter((a: any) => a && typeof a === 'object')
        .map((a: any, aiIdx: number) => ({
          ...a,
          id:
            typeof a.id === 'string' && a.id.trim()
              ? a.id.trim()
              : `les_ann_${upIdx + 1}_${aiIdx + 1}`,
          index_id: aiIdx + 1,
          title:
            typeof a.title === 'string' && a.title.trim()
              ? a.title.trim()
              : `Feature ${aiIdx + 1}`,
          position: normalizePresentAnnotationPosition(a.position, dims.layout),
          comment: typeof a.comment === 'string' ? a.comment.trim() : '',
        }));

      const fallbackTitle = `Read Slide ${upIdx + 1}`;
      mergedReads.push({
        ...(aiEntry ?? {}),
        id:
          typeof aiEntry?.id === 'string' && aiEntry.id.trim()
            ? aiEntry.id.trim()
            : `les_read_${upIdx + 1}`,
        index_id: mergedReads.length + 1,
        title:
          typeof aiEntry?.title === 'string' && aiEntry.title.trim()
            ? aiEntry.title.trim()
            : fallbackTitle,
        reference:
          typeof aiEntry?.reference === 'string' && aiEntry.reference.trim()
            ? aiEntry.reference.trim()
            : `Lesson visual slide ${upIdx + 1}`,
        fileUrl: cleanUrl,
        url: '',
        gridLayout: dims.layout,
        gridReference: dims.gridReference,
        annotations: normalizedAnns,
        questions: toStrictQuestions(aiEntry?.questions, { allowBloomType: false }),
      });
    });

    aiReads.forEach((ar: any, idx: number) => {
      if (usedReadIndexes.has(idx)) return;
      const extraFile = typeof ar.fileUrl === 'string' ? ar.fileUrl.trim() : '';
      const extraUrl = typeof ar.url === 'string' ? ar.url.trim() : '';
      if (!extraFile && !extraUrl) return;
      const dims = presentGridDimensions(ar.gridLayout);
      const normalizedAnns = (Array.isArray(ar.annotations) ? ar.annotations : [])
        .filter((a: any) => a && typeof a === 'object')
        .map((a: any, aiIdx: number) => ({
          ...a,
          id:
            typeof a.id === 'string' && a.id.trim()
              ? a.id.trim()
              : `les_ann_extra_${idx + 1}_${aiIdx + 1}`,
          index_id: aiIdx + 1,
          title: typeof a.title === 'string' ? a.title.trim() : '',
          position: a.position
            ? normalizePresentAnnotationPosition(a.position, dims.layout)
            : 'Col 20 × Row 14',
          comment: typeof a.comment === 'string' ? a.comment.trim() : '',
        }));
      mergedReads.push({
        ...ar,
        index_id: mergedReads.length + 1,
        fileUrl: extraFile,
        url: extraUrl,
        gridLayout: dims.layout,
        gridReference: dims.gridReference,
        annotations: normalizedAnns,
        questions: toStrictQuestions(ar.questions, { allowBloomType: false }),
      });
    });

    afterObj.read = mergedReads;
    delete afterObj.readSections;
    delete afterObj.readImage;
    delete afterObj.readAnnotations;
  }

  // 3. Reconcile Phase 2 uploaded `.html` simulator embeds (`embed[]`)
  const rawEmbedList = Array.isArray(afterObj.embed)
    ? afterObj.embed
    : Array.isArray(afterObj.embeds)
      ? afterObj.embeds
      : [];
  if (Array.isArray(afterObj.embed) || Array.isArray(afterObj.embeds) || cleanEmbeds.length > 0) {
    const aiEmbeds = rawEmbedList.filter((it: any) => it && typeof it === 'object');
    const usedEmbedIndexes = new Set<number>();
    const mergedEmbeds: Record<string, any>[] = [];

    cleanEmbeds.forEach((upEmb, upIdx) => {
      const cleanUrl = upEmb.fileUrl.trim();
      let matchIdx = aiEmbeds.findIndex(
        (ae: any, idx: number) =>
          !usedEmbedIndexes.has(idx) &&
          (String(ae.fileUrl ?? '').trim() === cleanUrl ||
            String(ae.url ?? '').trim() === cleanUrl),
      );
      if (matchIdx < 0 && upIdx < aiEmbeds.length && !usedEmbedIndexes.has(upIdx)) {
        matchIdx = upIdx;
      }
      const aiEntry = matchIdx >= 0 ? aiEmbeds[matchIdx] : null;
      if (matchIdx >= 0) usedEmbedIndexes.add(matchIdx);

      const fallbackTitle = `Interactive Simulator ${upIdx + 1}`;
      mergedEmbeds.push({
        ...(aiEntry ?? {}),
        id:
          typeof aiEntry?.id === 'string' && aiEntry.id.trim()
            ? aiEntry.id.trim()
            : `les_emb_${upIdx + 1}`,
        index_id: mergedEmbeds.length + 1,
        title:
          typeof aiEntry?.title === 'string' && aiEntry.title.trim()
            ? aiEntry.title.trim()
            : fallbackTitle,
        reference:
          typeof aiEntry?.reference === 'string' && aiEntry.reference.trim()
            ? aiEntry.reference.trim()
            : `Lesson interactive HTML simulator ${upIdx + 1}`,
        fileUrl: cleanUrl,
        url: '',
      });
    });

    aiEmbeds.forEach((ae: any, idx: number) => {
      if (usedEmbedIndexes.has(idx)) return;
      const extraFileUrl = typeof ae.fileUrl === 'string' ? ae.fileUrl.trim() : '';
      const extraExtUrl = typeof ae.url === 'string' ? ae.url.trim() : '';
      if (!extraFileUrl && !extraExtUrl) return;
      mergedEmbeds.push({
        ...ae,
        id:
          typeof ae.id === 'string' && ae.id.trim()
            ? ae.id.trim()
            : `les_emb_extra_${idx + 1}`,
        index_id: mergedEmbeds.length + 1,
        title:
          typeof ae.title === 'string' && ae.title.trim()
            ? ae.title.trim()
            : `Interactive Simulator ${mergedEmbeds.length + 1}`,
        reference: typeof ae.reference === 'string' ? ae.reference.trim() : '',
        fileUrl: extraFileUrl,
        url: extraExtUrl,
      });
    });

    afterObj.embed = mergedEmbeds;
    delete afterObj.embeds;
  }

  return toStrictLesson(afterObj);
}
