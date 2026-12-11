import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

/**
 * Classroom desktop baseline viewport for self-contained `.html` interactive simulators.
 * Preview panes (e.g. `max-w-3xl` = 768px wide, or narrow chat upload cards ~340px wide)
 * render the iframe at a full virtual desktop resolution (>= 1440 × 900) with matching
 * aspect ratio and scale it down via `transform: scale(...)` so internal HTML elements
 * never cramp, overlap, or clip while keeping pointer/click/drag interactions accurate.
 */
export const DEFAULT_EMBED_MIN_VIEWPORT_WIDTH = 1440;
export const DEFAULT_EMBED_MIN_VIEWPORT_HEIGHT = 900;
export const MAX_EMBED_CONTENT_FIT_DIMENSION = 2400;

export interface ScaledEmbedViewportMetrics {
  scaled: boolean;
  scale: number;
  virtualWidth: number;
  virtualHeight: number;
  iframeStyle: {
    position: 'absolute';
    top: number;
    left: number;
    border: number;
    width: string;
    height: string;
    transform?: string;
    transformOrigin?: string;
  };
}

export function computeScaledEmbedViewport(
  containerWidth: number,
  containerHeight: number,
  options?: {
    minWidth?: number;
    minHeight?: number;
    contentScrollWidth?: number;
    contentScrollHeight?: number;
  },
): ScaledEmbedViewportMetrics {
  if (!(containerWidth > 0) || !(containerHeight > 0)) {
    return {
      scaled: false,
      scale: 1,
      virtualWidth: 0,
      virtualHeight: 0,
      iframeStyle: {
        position: 'absolute',
        top: 0,
        left: 0,
        border: 0,
        width: '100%',
        height: '100%',
      },
    };
  }

  const baseMinWidth = options?.minWidth ?? DEFAULT_EMBED_MIN_VIEWPORT_WIDTH;
  const baseMinHeight = options?.minHeight ?? DEFAULT_EMBED_MIN_VIEWPORT_HEIGHT;
  const effectiveMinWidth = Math.max(
    baseMinWidth,
    Math.min(MAX_EMBED_CONTENT_FIT_DIMENSION, options?.contentScrollWidth ?? 0),
  );
  const effectiveMinHeight = Math.max(
    baseMinHeight,
    Math.min(MAX_EMBED_CONTENT_FIT_DIMENSION, options?.contentScrollHeight ?? 0),
  );

  const k = Math.max(
    1,
    effectiveMinWidth / containerWidth,
    effectiveMinHeight / containerHeight,
  );

  if (k <= 1.001) {
    return {
      scaled: false,
      scale: 1,
      virtualWidth: Math.round(containerWidth),
      virtualHeight: Math.round(containerHeight),
      iframeStyle: {
        position: 'absolute',
        top: 0,
        left: 0,
        border: 0,
        width: '100%',
        height: '100%',
      },
    };
  }

  const virtualWidth = Number((containerWidth * k).toFixed(2));
  const virtualHeight = Number((containerHeight * k).toFixed(2));
  const scale = Number((1 / k).toFixed(6));

  return {
    scaled: true,
    scale,
    virtualWidth,
    virtualHeight,
    iframeStyle: {
      position: 'absolute',
      top: 0,
      left: 0,
      border: 0,
      width: `${virtualWidth}px`,
      height: `${virtualHeight}px`,
      transform: `scale(${scale})`,
      transformOrigin: '0 0',
    },
  };
}

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function useScaledEmbedViewport(
  resetKey?: string,
  options?: { minWidth?: number; minHeight?: number },
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [contentSize, setContentSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    setContentSize(null);
  }, [resetKey]);

  useIsomorphicLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateFromElement = () => {
      const rect = el.getBoundingClientRect();
      const nextW = rect.width || el.clientWidth || 0;
      const nextH = rect.height || el.clientHeight || 0;
      setContainerSize(prev =>
        Math.abs(prev.width - nextW) < 0.5 && Math.abs(prev.height - nextH) < 0.5
          ? prev
          : { width: nextW, height: nextH },
      );
    };

    updateFromElement();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => updateFromElement());
      observer.observe(el);
      return () => observer.disconnect();
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', updateFromElement);
      return () => window.removeEventListener('resize', updateFromElement);
    }
    return undefined;
  }, [resetKey]);

  const onIframeLoad = useCallback(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument;
      if (!doc) return;
      const docEl = doc.documentElement;
      const body = doc.body;
      const scrollWidth = Math.max(docEl?.scrollWidth ?? 0, body?.scrollWidth ?? 0);
      const scrollHeight = Math.max(docEl?.scrollHeight ?? 0, body?.scrollHeight ?? 0);
      if (scrollWidth > 0 || scrollHeight > 0) {
        setContentSize({ width: scrollWidth, height: scrollHeight });
      }
    } catch {
      // Cross-origin R2 or opaque-origin sandboxed iframes rely on the virtual desktop baseline.
    }
  }, []);

  const metrics = useMemo(
    () =>
      computeScaledEmbedViewport(containerSize.width, containerSize.height, {
        minWidth: options?.minWidth,
        minHeight: options?.minHeight,
        contentScrollWidth: contentSize?.width,
        contentScrollHeight: contentSize?.height,
      }),
    [
      containerSize.width,
      containerSize.height,
      options?.minWidth,
      options?.minHeight,
      contentSize?.width,
      contentSize?.height,
    ],
  );

  return {
    containerRef,
    iframeRef,
    onIframeLoad,
    ...metrics,
  };
}
