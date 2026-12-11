export function attachChatPageScrollBoundary(enabled: () => boolean) {
  let touch: { x: number; y: number } | null = null;
  const canScroll = (event: Event, horizontal: number, vertical: number) => {
    for (const element of event.composedPath()) {
      if (element === document.body || element === document.documentElement) break;
      if (!(element instanceof HTMLElement)) continue;
      const style = window.getComputedStyle(element);
      if (Math.abs(horizontal) > Math.abs(vertical)) {
        if (/(auto|scroll)/.test(style.overflowX) && element.scrollWidth > element.clientWidth) return true;
      } else if (/(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight) {
        return vertical < 0 ? element.scrollTop > 0 : element.scrollTop + element.clientHeight < element.scrollHeight - 1;
      }
    }
    return false;
  };
  const onTouchStart = (event: TouchEvent) => {
    touch = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
  };
  const onTouchMove = (event: TouchEvent) => {
    if (!enabled() || event.touches.length !== 1 || (window.visualViewport?.scale ?? 1) !== 1) {
      touch = null;
      return;
    }
    if (!touch) return;
    const current = event.touches[0];
    const horizontal = touch.x - current.clientX;
    const vertical = touch.y - current.clientY;
    touch = { x: current.clientX, y: current.clientY };
    if (!event.defaultPrevented && (horizontal || vertical) && !canScroll(event, horizontal, vertical)) event.preventDefault();
  };
  const onTouchEnd = () => { touch = null; };
  const onWheel = (event: WheelEvent) => {
    if (!enabled() || event.ctrlKey || event.defaultPrevented || (window.visualViewport?.scale ?? 1) !== 1) return;
    if (!canScroll(event, event.deltaX, event.deltaY)) event.preventDefault();
  };
  document.addEventListener('touchstart', onTouchStart, { passive: true });
  document.addEventListener('touchmove', onTouchMove, { passive: false });
  document.addEventListener('touchend', onTouchEnd);
  document.addEventListener('touchcancel', onTouchEnd);
  document.addEventListener('wheel', onWheel, { passive: false });
  return () => {
    document.removeEventListener('touchstart', onTouchStart);
    document.removeEventListener('touchmove', onTouchMove);
    document.removeEventListener('touchend', onTouchEnd);
    document.removeEventListener('touchcancel', onTouchEnd);
    document.removeEventListener('wheel', onWheel);
  };
}
