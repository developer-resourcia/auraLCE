export interface EngineResourceStepPin {
  exp_index: number;
  col: number;
  row: number;
  cols: number;
  rows: number;
}

export interface EngineResourceUploadedStepImage {
  id: string;
  name: string;
  fileUrl: string;
  previewUrl?: string;
  orientation: 'landscape' | 'portrait';
  pins: EngineResourceStepPin[];
  compositeBase64?: string;
  compositeMimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
}

export interface EngineResourceImageStepwiseTopicInput {
  topicNumber: number;
  topicTitle: string;
  problemFormat: 'text' | 'equation';
  problemContent: string;
  stepImages: EngineResourceUploadedStepImage[];
}

export interface EngineResourceLegacyTopicImage {
  topicNumber: number;
  topicTitle: string;
  name: string;
  fileUrl: string;
  previewUrl?: string;
}

export function resourcePinGrid(portrait: boolean): { cols: number; rows: number } {
  return portrait ? { cols: 28, rows: 40 } : { cols: 40, rows: 28 };
}

export function resourcePinPosPercent(n: number, count: number): number {
  if (count <= 1) return 50;
  return 1 + ((n - 1) / (count - 1)) * 98;
}

export function toStoredStepAnnotations(
  pins: ReadonlyArray<EngineResourceStepPin>,
): Array<{
  position: { col: number; row: number };
  reference: { cols: number; rows: number };
  exp_index: number;
}> {
  return pins.map((pin, idx) => ({
    position: { col: Math.max(1, Math.round(pin.col)), row: Math.max(1, Math.round(pin.row)) },
    reference: {
      cols: pin.cols > 1 ? Math.round(pin.cols) : 40,
      rows: pin.rows > 1 ? Math.round(pin.rows) : 28,
    },
    exp_index: pin.exp_index > 0 ? Math.round(pin.exp_index) : idx + 1,
  }));
}

function loadBrowserImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('Browser Image API unavailable'));
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load image: ${src}`));
    img.src = src;
  });
}

/**
 * Renders a high-contrast composite JPEG of a teacher's Step Image with numbered pin badges
 * (`1, 2, 3...`) stamped directly at their exact grid coordinates so Multimodal AI sees
 * both the handwritten/illustrated step and every numbered mini-step pin.
 */
export async function renderPinnedStepImageComposite(
  sourceUrl: string,
  pins: ReadonlyArray<EngineResourceStepPin>,
  stepNumber: number,
  maxEdge = 1280,
): Promise<{
  compositeBase64?: string;
  compositeMimeType?: 'image/jpeg';
  orientation: 'landscape' | 'portrait';
}> {
  if (typeof document === 'undefined' || !sourceUrl) {
    return { orientation: 'landscape' };
  }
  try {
    const img = await loadBrowserImage(sourceUrl);
    const naturalW = Math.max(1, img.naturalWidth || img.width || 800);
    const naturalH = Math.max(1, img.naturalHeight || img.height || 600);
    const isPortrait = naturalH > naturalW;
    const scale = Math.min(1, maxEdge / Math.max(naturalW, naturalH));
    const drawW = Math.max(240, Math.round(naturalW * scale));
    const drawH = Math.max(240, Math.round(naturalH * scale));
    const bannerH = 34;

    const canvas = document.createElement('canvas');
    canvas.width = drawW;
    canvas.height = drawH + bannerH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { orientation: isPortrait ? 'portrait' : 'landscape' };

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, drawW, bannerH);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px sans-serif';
    ctx.textBaseline = 'middle';
    const pinLabel =
      pins.length > 0
        ? `STEP ${stepNumber} IMAGE (PINS 1-${pins.length} MARKED ON IMAGE)`
        : `STEP ${stepNumber} IMAGE`;
    ctx.fillText(pinLabel, 12, bannerH / 2);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, bannerH, drawW, drawH);
    ctx.drawImage(img, 0, bannerH, drawW, drawH);

    const defaultGrid = resourcePinGrid(isPortrait);
    const radius = Math.max(13, Math.round(Math.min(drawW, drawH) * 0.028));
    pins.forEach((pin, idx) => {
      const cols = pin.cols > 1 ? pin.cols : defaultGrid.cols;
      const rows = pin.rows > 1 ? pin.rows : defaultGrid.rows;
      const x = (resourcePinPosPercent(pin.col, cols) / 100) * drawW;
      const y = bannerH + (resourcePinPosPercent(pin.row, rows) / 100) * drawH;
      const num = String(pin.exp_index || idx + 1);

      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius + 3, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#7c3aed';
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.max(12, Math.round(radius * 1.05))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(num, x, y + 0.5);
      ctx.restore();
    });

    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return { orientation: isPortrait ? 'portrait' : 'landscape' };
    return {
      compositeBase64: dataUrl.slice(commaIdx + 1),
      compositeMimeType: 'image/jpeg',
      orientation: isPortrait ? 'portrait' : 'landscape',
    };
  } catch {
    return { orientation: 'landscape' };
  }
}

export async function enrichImageStepwiseTopicsWithComposites(
  topics: ReadonlyArray<EngineResourceImageStepwiseTopicInput>,
): Promise<EngineResourceImageStepwiseTopicInput[]> {
  const out: EngineResourceImageStepwiseTopicInput[] = [];
  for (const topic of topics) {
    const enrichedImages: EngineResourceUploadedStepImage[] = [];
    for (let idx = 0; idx < topic.stepImages.length; idx++) {
      const img = topic.stepImages[idx];
      if (img.compositeBase64) {
        enrichedImages.push(img);
        continue;
      }
      const rendered = await renderPinnedStepImageComposite(
        img.previewUrl || img.fileUrl,
        img.pins,
        idx + 1,
      );
      enrichedImages.push({
        ...img,
        orientation: rendered.orientation || img.orientation,
        ...(rendered.compositeBase64
          ? {
              compositeBase64: rendered.compositeBase64,
              compositeMimeType: rendered.compositeMimeType ?? 'image/jpeg',
            }
          : {}),
      });
    }
    out.push({ ...topic, stepImages: enrichedImages });
  }
  return out;
}

export function sanitizeImageStepwiseTopicsForStorage(
  topics?: ReadonlyArray<EngineResourceImageStepwiseTopicInput>,
): EngineResourceImageStepwiseTopicInput[] | undefined {
  if (!Array.isArray(topics)) return undefined;
  return topics.map(topic => ({
    topicNumber: topic.topicNumber,
    topicTitle: topic.topicTitle,
    problemFormat: topic.problemFormat === 'equation' ? 'equation' : 'text',
    problemContent: topic.problemContent,
    stepImages: (topic.stepImages ?? []).map(img => ({
      id: img.id,
      name: img.name,
      fileUrl: img.fileUrl,
      orientation: img.orientation === 'portrait' ? 'portrait' : 'landscape',
      pins: (img.pins ?? []).map((p, pIdx) => ({
        exp_index: p.exp_index || pIdx + 1,
        col: p.col,
        row: p.row,
        cols: p.cols,
        rows: p.rows,
      })),
    })),
  }));
}

export function sanitizeLegacyTopicImagesForStorage(
  images?: ReadonlyArray<EngineResourceLegacyTopicImage>,
): EngineResourceLegacyTopicImage[] | undefined {
  if (!Array.isArray(images)) return undefined;
  return images.map(img => ({
    topicNumber: img.topicNumber,
    topicTitle: img.topicTitle,
    name: img.name,
    fileUrl: img.fileUrl,
  }));
}
