export type Placement = 'below' | 'above' | 'right' | 'left' | 'center';

export interface Rect { top: number; left: number; width: number; height: number; }
export interface Viewport { width: number; height: number; }

const DEFAULT_TIP_W = 340;
const DEFAULT_TIP_H = 240;
const GAP = 14;
const MARGIN = 12;

export function placeTooltip(
  rect: Rect | null,
  vp: Viewport,
  tipW: number = DEFAULT_TIP_W,
  tipH: number = DEFAULT_TIP_H,
): { top: number; left: number; placement: Placement } {
  const effTipW = Math.min(tipW, vp.width - MARGIN * 2);
  const effTipH = Math.min(tipH, vp.height - MARGIN * 2);

  if (!rect) {
    return {
      top: Math.max(MARGIN, (vp.height - effTipH) / 2),
      left: Math.max(MARGIN, (vp.width - effTipW) / 2),
      placement: 'center',
    };
  }

  const fits = (top: number, left: number) =>
    top >= MARGIN &&
    left >= MARGIN &&
    top + effTipH <= vp.height - MARGIN &&
    left + effTipW <= vp.width - MARGIN;

  const candidates: Array<{ placement: Placement; top: number; left: number }> = [
    { placement: 'below', top: rect.top + rect.height + GAP, left: rect.left + rect.width / 2 - effTipW / 2 },
    { placement: 'above', top: rect.top - GAP - effTipH, left: rect.left + rect.width / 2 - effTipW / 2 },
    { placement: 'right', top: rect.top + rect.height / 2 - effTipH / 2, left: rect.left + rect.width + GAP },
    { placement: 'left', top: rect.top + rect.height / 2 - effTipH / 2, left: rect.left - GAP - effTipW },
  ];

  for (const c of candidates) {
    if (fits(c.top, c.left)) {
      return {
        placement: c.placement,
        top: clamp(c.top, MARGIN, vp.height - effTipH - MARGIN),
        left: clamp(c.left, MARGIN, vp.width - effTipW - MARGIN),
      };
    }
  }

  // Nothing fits cleanly — never overlap the target. Pick the side of the
  // target with more room (above vs below) and pin the tooltip flush against
  // the appropriate viewport edge, leaving the highlight visible.
  const spaceAbove = rect.top - MARGIN;
  const spaceBelow = vp.height - (rect.top + rect.height) - MARGIN;
  const leftCentered = clamp(
    rect.left + rect.width / 2 - effTipW / 2,
    MARGIN,
    Math.max(MARGIN, vp.width - effTipW - MARGIN),
  );

  if (spaceBelow >= spaceAbove) {
    return {
      placement: 'below',
      top: Math.min(rect.top + rect.height + GAP, vp.height - effTipH - MARGIN),
      left: leftCentered,
    };
  }
  return {
    placement: 'above',
    top: Math.max(MARGIN, rect.top - GAP - effTipH),
    left: leftCentered,
  };
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}
