export type PresenterJsonSlide = {
  id: string;
  title: string;
  value: unknown;
};

export type PresenterJsonDeck = {
  title: string;
  eyebrow: string;
  slides: PresenterJsonSlide[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const readableKey = (key: string) =>
  key
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, character => character.toUpperCase());

const stringField = (value: Record<string, unknown>, keys: string[]) => {
  for (const key of keys) {
    const candidate = value[key];
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
  }
  return null;
};

const slideTitle = (value: unknown, index: number, fallback?: string) => {
  if (isRecord(value)) {
    const explicit = stringField(value, ['slideTitle', 'title', 'heading', 'name', 'label']);
    if (explicit) return explicit;
  }
  return fallback ? readableKey(fallback) : `Slide ${index + 1}`;
};

export function buildPresenterDeck(input: unknown): PresenterJsonDeck {
  const root = isRecord(input) ? input : null;
  const title =
    (root && stringField(root, ['presentationTitle', 'deckTitle', 'title', 'name'])) ||
    'JSON Presentation';
  const eyebrow =
    (root && stringField(root, ['eyebrow', 'subtitle', 'category'])) ||
    'Presenter';

  let entries: Array<{ value: unknown; key?: string }>;
  if (root && Array.isArray(root.slides)) {
    entries = root.slides.map(value => ({ value }));
  } else if (root && Array.isArray(root.objectives)) {
    entries = root.objectives.map((value, index) => {
      const objective = isRecord(value) ? value : null;
      const selector = objective?.index ?? objective?.index_id;
      const segmentNumber =
        typeof selector === 'number' && Number.isInteger(selector) && selector > 0
          ? selector
          : index + 1;
      return {
        value,
        key: `Segment ${segmentNumber}`,
      };
    });
  } else if (Array.isArray(input)) {
    entries = input.map(value => ({ value }));
  } else if (root) {
    const metadata = new Set(['presentationTitle', 'deckTitle', 'eyebrow', 'subtitle', 'category']);
    entries = Object.entries(root)
      .filter(([key]) => !metadata.has(key))
      .map(([key, value]) => ({ key, value }));
  } else {
    entries = [{ value: input }];
  }

  if (entries.length === 0) entries = [{ value: input }];

  return {
    title,
    eyebrow,
    slides: entries.map(({ value, key }, index) => ({
      id: `presenter-slide-${index + 1}`,
      title: slideTitle(value, index, key),
      value,
    })),
  };
}

export function unwrapPresenterContent(value: unknown): unknown {
  if (!isRecord(value)) return value;
  if ('content' in value) return value.content;
  if ('contents' in value) return value.contents;
  if ('presentation' in value) return value.presentation;
  return value;
}
