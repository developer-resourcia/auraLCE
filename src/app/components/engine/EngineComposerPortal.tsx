import { useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const subscribe = (notify: () => void) => {
  const query = window.matchMedia('(max-width: 767px)');
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
};
const isMobile = () => window.matchMedia('(max-width: 767px)').matches;

export function EngineComposerPortal({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const mobile = useSyncExternalStore(subscribe, isMobile, () => false);
  if (!mobile) return <>{children}</>;
  return enabled ? createPortal(children, document.body) : null;
}
