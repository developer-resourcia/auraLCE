import * as tf from '@tensorflow/tfjs';

// EMNIST ByClass — 62 classes in this order:
// 0-9 → digits, 10-35 → A-Z, 36-61 → a-z
const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const CONFIDENCE_THRESHOLD = 0.72;
const IMG_SIZE = 28;

// Publicly available EMNIST ByClass model in TF.js LayersModel format.
// Swap this URL for any compatible 62-class EMNIST model.
const MODEL_URL =
  'https://storage.googleapis.com/tfjs-models/tfjs/emnist_byclass/model.json';

export type ModelStatus = 'unloaded' | 'loading' | 'ready' | 'error';

let model: tf.LayersModel | null = null;
let status: ModelStatus = 'unloaded';
const listeners = new Set<(s: ModelStatus) => void>();

function emit(s: ModelStatus) {
  status = s;
  listeners.forEach(fn => fn(s));
}

export function getModelStatus(): ModelStatus {
  return status;
}

export function onModelStatus(fn: (s: ModelStatus) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function loadModel(): Promise<void> {
  if (status === 'ready' || status === 'loading') return;
  emit('loading');
  try {
    model = await tf.loadLayersModel(MODEL_URL);
    // Warm up with a dummy inference so first real call isn't slow.
    const dummy = tf.zeros([1, IMG_SIZE, IMG_SIZE, 1]);
    (model.predict(dummy) as tf.Tensor).dispose();
    dummy.dispose();
    emit('ready');
  } catch {
    emit('error');
  }
}

export type StrokeData = { pts: [number, number][] };

export async function recognizeCharacter(
  strokes: StrokeData[],
  cssWidth: number,
  cssHeight: number,
): Promise<{ char: string; confidence: number } | null> {
  if (!model || status !== 'ready') return null;

  // Bounding box in CSS pixels.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of strokes) {
    for (const [nx, ny] of s.pts) {
      const x = nx * cssWidth, y = ny * cssHeight;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  const pad = Math.max(3, Math.min((maxX - minX) * 0.08, (maxY - minY) * 0.08));
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(cssWidth, maxX + pad);
  maxY = Math.min(cssHeight, maxY + pad);
  if (maxX - minX < 4 || maxY - minY < 4) return null;

  // Render strokes onto IMG_SIZE×IMG_SIZE canvas, centered and uniformly scaled.
  const tmp = document.createElement('canvas');
  tmp.width = tmp.height = IMG_SIZE;
  const ctx = tmp.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, IMG_SIZE, IMG_SIZE);

  const scale = Math.min(
    (IMG_SIZE * 0.88) / (maxX - minX),
    (IMG_SIZE * 0.88) / (maxY - minY),
  );
  const ox = (IMG_SIZE - (maxX - minX) * scale) / 2;
  const oy = (IMG_SIZE - (maxY - minY) * scale) / 2;

  ctx.strokeStyle = '#000';
  ctx.lineWidth = Math.max(1.5, IMG_SIZE * 0.065);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const s of strokes) {
    if (s.pts.length < 2) continue;
    ctx.beginPath();
    const [x0, y0] = s.pts[0];
    ctx.moveTo((x0 * cssWidth - minX) * scale + ox, (y0 * cssHeight - minY) * scale + oy);
    for (let i = 1; i < s.pts.length; i++) {
      const [xi, yi] = s.pts[i];
      ctx.lineTo((xi * cssWidth - minX) * scale + ox, (yi * cssHeight - minY) * scale + oy);
    }
    ctx.stroke();
  }

  // Convert image to tensor. EMNIST format: white=0, ink=1.
  const result = await tf.tidy(() => {
    const img = ctx.getImageData(0, 0, IMG_SIZE, IMG_SIZE);
    const arr = new Float32Array(IMG_SIZE * IMG_SIZE);
    for (let i = 0; i < IMG_SIZE * IMG_SIZE; i++) {
      arr[i] = 1 - img.data[i * 4] / 255; // red channel, inverted
    }
    const tensor = tf.tensor4d(arr, [1, IMG_SIZE, IMG_SIZE, 1]);
    return model!.predict(tensor) as tf.Tensor;
  });

  const probs = Array.from(await result.data());
  result.dispose();

  const maxIdx = probs.indexOf(Math.max(...probs));
  const confidence = probs[maxIdx];
  if (confidence < CONFIDENCE_THRESHOLD) return null;
  return { char: CHARS[maxIdx], confidence };
}
