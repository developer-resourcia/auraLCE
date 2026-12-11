import React from 'react';

// Keep each viewer's DOM, folding state and scroll position across tab switches.
// A revision lists the content/policy inputs: tab-only updates need no traversal
// of the potentially very large document tree. Omit it for uncached content.
const ViewerContent = React.memo(
  ({ children }: { children: React.ReactNode; revision: readonly unknown[] }) => <>{children}</>,
  (previous, next) => previous.revision.length === next.revision.length
    && previous.revision.every((value, index) => Object.is(value, next.revision[index])),
);

export function ViewerPane({ active, children, revision }: {
  active: boolean;
  children: React.ReactNode;
  revision?: readonly unknown[];
}) {
  return <div hidden={!active} aria-hidden={!active} className={`${active ? 'flex' : 'hidden'} min-h-0 min-w-0 flex-1 flex-col`}>
    {revision ? <ViewerContent revision={revision}>{children}</ViewerContent> : children}
  </div>;
}

// Retained document handlers must see current state even when the document is cached.
export function useViewerCallback<T extends (...args: any[]) => any>(callback: T): T {
  const latest = React.useRef(callback);
  React.useLayoutEffect(() => { latest.current = callback; });
  return React.useCallback(((...args: Parameters<T>) => latest.current(...args)) as T, []);
}
