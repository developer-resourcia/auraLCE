export function attachComposerScrollBoundary(composer: HTMLElement) {
  let touchY: number | null = null;
  const canScrollInput = (target: EventTarget | null, delta: number) => {
    if (!(target instanceof HTMLTextAreaElement) || !composer.contains(target)) return false;
    if (delta < 0) return target.scrollTop > 0;
    if (delta > 0) return target.scrollTop + target.clientHeight < target.scrollHeight - 1;
    return false;
  };
  const onWheel = (event: WheelEvent) => {
    if (event.ctrlKey) return;
    event.stopPropagation();
    if (!canScrollInput(event.target, event.deltaY)) event.preventDefault();
  };
  const onTouchStart = (event: TouchEvent) => {
    touchY = event.touches.length === 1 ? event.touches[0].clientY : null;
  };
  const onTouchMove = (event: TouchEvent) => {
    if (event.touches.length !== 1) {
      touchY = null;
      return;
    }
    if (touchY === null) return;
    const nextY = event.touches[0].clientY;
    const delta = touchY - nextY;
    touchY = nextY;
    event.stopPropagation();
    if (!canScrollInput(event.target, delta)) event.preventDefault();
  };
  const onTouchEnd = () => { touchY = null; };
  composer.addEventListener('wheel', onWheel, { passive: false });
  composer.addEventListener('touchstart', onTouchStart, { passive: true });
  composer.addEventListener('touchmove', onTouchMove, { passive: false });
  composer.addEventListener('touchend', onTouchEnd);
  composer.addEventListener('touchcancel', onTouchEnd);
  return () => {
    composer.removeEventListener('wheel', onWheel);
    composer.removeEventListener('touchstart', onTouchStart);
    composer.removeEventListener('touchmove', onTouchMove);
    composer.removeEventListener('touchend', onTouchEnd);
    composer.removeEventListener('touchcancel', onTouchEnd);
  };
}
