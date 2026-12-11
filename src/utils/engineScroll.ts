export function isNearScrollEnd(scrollTop: number, scrollHeight: number, viewportHeight: number, threshold = 120): boolean {
  return scrollHeight - viewportHeight - scrollTop <= threshold;
}

export function engineChatScrollBehavior(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
}

export function createWorkspaceScrollPositions() {
  const positions = new Map<string, number>();
  return {
    remember: (id: string, position: number) => positions.set(id, Math.max(0, position)),
    read: (id: string) => positions.get(id) ?? 0,
    retain: (ids: string[]) => {
      const open = new Set(ids);
      for (const id of positions.keys()) if (!open.has(id)) positions.delete(id);
    },
  };
}

export function engineHeaderHeight(): number {
  const title = document.querySelector('[aria-label="Workspace header"]');
  const stages = document.querySelector('[aria-label="Mobile tab header"]');
  return (title?.getBoundingClientRect().height ?? 0) + (stages?.getBoundingClientRect().height ?? 0);
}

export function engineKeyboardInset(layoutHeight: number, viewportHeight: number, viewportTop: number, scale: number, inputFocused: boolean): number {
  if (!inputFocused || Math.abs(scale - 1) > 0.01) return 0;
  const inset = Math.max(0, layoutHeight - viewportHeight - viewportTop);
  return Number.isFinite(inset) && inset >= 150 ? inset : 0;
}
