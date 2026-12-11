import { engineKeyboardInset } from './engineScroll';
import { attachComposerScrollBoundary } from './engineComposerScroll';
import { attachChatPageScrollBoundary } from './engineChatPageScroll';

export function attachEngineComposerLayout(getComposer: () => HTMLElement | null, onLayout?: () => void) {
  const root = document.documentElement;
  const body = document.body;
  const viewport = window.visualViewport;
  const mobileQuery = window.matchMedia('(max-width: 767px)');
  const properties = ['--engine-composer-height', '--engine-keyboard-inset', '--engine-chat-visible-height'];
  const previousProperties = properties.map(property => [property, root.style.getPropertyValue(property), root.style.getPropertyPriority(property)]);
  const previousKeyboard = root.getAttribute('data-engine-keyboard');
  const previousChatLayout = root.getAttribute('data-engine-chat-layout');
  let observed: HTMLElement | null = null;
  let releaseBoundary: (() => void) | undefined;
  let frame = 0;
  let disposed = false;
  let keyboardOpen = false;
  let lock: { scroll: number; styles: string[][] } | null = null;
  const releasePageBoundary = attachChatPageScrollBoundary(() => mobileQuery.matches && lock !== null);

  const restoreScroll = () => {
    if (!lock) return;
    const saved = lock;
    lock = null;
    if (previousKeyboard === null) root.removeAttribute('data-engine-keyboard');
    else root.setAttribute('data-engine-keyboard', previousKeyboard);
    if (previousChatLayout === null) root.removeAttribute('data-engine-chat-layout');
    else root.setAttribute('data-engine-chat-layout', previousChatLayout);
    for (const [property, value, priority] of saved.styles) {
      if (value) body.style.setProperty(property, value, priority);
      else body.style.removeProperty(property);
    }
    window.scrollTo({ top: saved.scroll, behavior: 'instant' });
  };

  const setProperty = (property: string, value: number) => {
    const next = `${Math.round(value)}px`;
    if (root.style.getPropertyValue(property) !== next) root.style.setProperty(property, next);
  };

  const measure = () => {
    frame = 0;
    if (disposed) return;
    const composer = getComposer();
    if (!composer) {
      keyboardOpen = false;
      releaseBoundary?.();
      releaseBoundary = undefined;
      observed = null;
      observer.disconnect();
      setProperty('--engine-keyboard-inset', 0);
      restoreScroll();
      return;
    }
    if (composer !== observed) {
      releaseBoundary?.();
      releaseBoundary = attachComposerScrollBoundary(composer);
      observer.disconnect();
      observer.observe(composer);
      observed = composer;
    }
    const focused = document.activeElement instanceof HTMLTextAreaElement && composer.contains(document.activeElement);
    const keyboardInset = mobileQuery.matches && viewport
      ? engineKeyboardInset(window.innerHeight, viewport.height, viewport.offsetTop, viewport.scale, focused || keyboardOpen)
      : 0;
    keyboardOpen = keyboardInset > 0;
    setProperty('--engine-chat-visible-height', mobileQuery.matches && viewport && Math.abs(viewport.scale - 1) <= 0.01 ? viewport.height : window.innerHeight);
    const bounds = composer.getBoundingClientRect();
    const previousInset = Number.parseFloat(root.style.getPropertyValue('--engine-keyboard-inset')) || 0;
    const inset = keyboardOpen && viewport
      ? Math.max(0, bounds.bottom + previousInset - viewport.height - viewport.offsetTop)
      : 0;
    setProperty('--engine-composer-height', bounds.height);
    setProperty('--engine-keyboard-inset', inset);
    if (mobileQuery.matches && !lock) {
      lock = {
        scroll: window.scrollY,
        styles: ['position', 'top', 'left', 'right', 'width', 'overflow'].map(property => [property, body.style.getPropertyValue(property), body.style.getPropertyPriority(property)]),
      };
      body.style.setProperty('position', 'fixed');
      body.style.setProperty('top', `${-lock.scroll}px`);
      body.style.setProperty('left', '0');
      body.style.setProperty('right', '0');
      body.style.setProperty('width', '100%');
      body.style.setProperty('overflow', 'hidden');
      root.setAttribute('data-engine-chat-layout', 'contained');
    } else if (!mobileQuery.matches) restoreScroll();
    if (keyboardOpen) root.setAttribute('data-engine-keyboard', 'open');
    else if (previousKeyboard === null) root.removeAttribute('data-engine-keyboard');
    else root.setAttribute('data-engine-keyboard', previousKeyboard);
    onLayout?.();
  };

  const schedule = () => {
    if (!disposed && !frame) frame = requestAnimationFrame(measure);
  };
  const updateViewport = () => {
    if (disposed) return;
    cancelAnimationFrame(frame);
    measure();
  };
  const onViewportScroll = () => {
    if (keyboardOpen && mobileQuery.matches && viewport && Math.abs(viewport.scale - 1) <= 0.01) updateViewport();
  };
  const observer = new ResizeObserver(schedule);
  viewport?.addEventListener('resize', updateViewport);
  viewport?.addEventListener('scroll', onViewportScroll);
  window.addEventListener('resize', schedule);
  window.addEventListener('orientationchange', schedule);
  mobileQuery.addEventListener('change', schedule);
  document.addEventListener('focusin', schedule);
  document.addEventListener('focusout', schedule);
  measure();

  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    releaseBoundary?.();
    releasePageBoundary();
    viewport?.removeEventListener('resize', updateViewport);
    viewport?.removeEventListener('scroll', onViewportScroll);
    window.removeEventListener('resize', schedule);
    window.removeEventListener('orientationchange', schedule);
    mobileQuery.removeEventListener('change', schedule);
    document.removeEventListener('focusin', schedule);
    document.removeEventListener('focusout', schedule);
    restoreScroll();
    for (const [property, value, priority] of previousProperties) {
      if (value) root.style.setProperty(property, value, priority);
      else root.style.removeProperty(property);
    }
  };
}
