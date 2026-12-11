import React, { Suspense, useEffect, useState } from 'react';
import { RouterProvider } from 'react-router';
import { Toaster } from './components/ui/sonner';
import { WalkthroughProvider } from './walkthrough/WalkthroughProvider';
import { OnlineStatusProvider } from './context/OnlineStatusContext';
import { useOnlineStatus } from './context/OnlineStatusContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { warmNav, warmAuthoring } from '../utils/cacheWarmer';
import { checkEngineProposalAccess } from '../utils/engineProposalLiveCheck';

function AppRoutes() {
  const [router, setRouter] = useState<typeof import('./routes').router | null>(null);
  const [loadError, setLoadError] = useState<Error | null>(null);
  useEffect(() => {
    let active = true;
    import('./routes').then(module => {
      if (active) setRouter(module.router);
    }).catch(error => {
      if (active) setLoadError(error instanceof Error ? error : new Error('Unable to load application routes.'));
    });
    return () => { active = false; };
  }, []);
  if (loadError) throw loadError;
  // Render nothing while the route module loads; each page shows its own skeleton.
  if (!router) return null;
  return <RouterProvider router={router} />;
}

class AppRenderBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[Aura startup/render failure]', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return <main role="alert" className="flex min-h-screen items-center justify-center bg-[#161618] p-6 text-slate-200">
      <div className="w-full max-w-md space-y-4">
        <h1 className="text-xl font-semibold">Unable to open AuraForge</h1>
        <p className="text-sm text-slate-400">The app could not finish loading. Your saved content has not been changed.</p>
        <pre className="whitespace-pre-wrap break-words rounded-lg border border-white/10 p-3 text-xs text-slate-300">{this.state.error.message}</pre>
        <button type="button" onClick={() => window.location.reload()} className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-500">Reload app</button>
      </div>
    </main>;
  }
}

// Rejections with a non-Error value (Supabase error objects, image/script load Events, bare
// reject()) surface in the Figma preview as "Unknown runtime error" with no detail. Log what
// was actually thrown and keep it from taking the preview down.
if (typeof window !== 'undefined' && !(window as any).__auraRejectGuard) {
  (window as any).__auraRejectGuard = true;
  window.addEventListener('unhandledrejection', (e) => {
    if (e.reason instanceof Error) return;
    e.preventDefault();
    console.warn('[unhandled rejection]', e.reason);
  });
  // Same for error events without an Error object — e.g. the benign "ResizeObserver loop
  // completed with undelivered notifications" from auto-growing textareas, or opaque "Script error.".
  // Only window-level errors: element load failures (img/script) are left to their own onError.
  window.addEventListener('error', (e) => {
    if (e.target !== window || e.error instanceof Error) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    console.warn('[runtime error event]', e.message || e.error);
  }, true);
}

// Silently warms the localStorage cache on first app open (respects TTLs).
// Reads the user from AuthContext — no extra network call needed.
function CacheWarmer() {
  const { online } = useOnlineStatus();
  const { user } = useAuth();
  useEffect(() => {
    if (!online || !user) return;
    // Fire both in parallel — warmAuthoring chains off its own teacher query
    warmNav(user.id).catch(() => {});
    warmAuthoring(user.id).catch(() => {});
  }, [online, user?.id]);
  return null;
}

function App() {
  useEffect(() => {
    const browser = window as Window & { auraCheckProposal?: typeof checkEngineProposalAccess };
    browser.auraCheckProposal = checkEngineProposalAccess;
    return () => {
      if (browser.auraCheckProposal === checkEngineProposalAccess) delete browser.auraCheckProposal;
    };
  }, []);
  // Suppress first-frame transition flash ("blink") on card entry.
  // Add `preload` class synchronously on first render; remove after the first
  // paint so Motion-driven entry animations start from a clean opaque frame.
  if (typeof document !== 'undefined') {
    document.title = 'AuraForgeLCE';
    if (!document.documentElement.classList.contains('preload')) {
      document.documentElement.classList.add('preload');
    }
  }
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => document.documentElement.classList.remove('preload'));
    });
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    // Lock viewport zoom so the web app behaves like a native app on mobile.
    const content =
      'width=device-width, initial-scale=1, maximum-scale=1, minimum-scale=1, user-scalable=no, viewport-fit=cover';
    let meta = document.querySelector('meta[name="viewport"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'viewport';
      document.head.appendChild(meta);
    }
    const prev = meta.content;
    meta.content = content;

    // iOS Safari ignores user-scalable=no — block gesture + double-tap zoom too.
    const blockGesture = (e: Event) => e.preventDefault();
    let lastTouch = 0;
    const blockDoubleTap = (e: TouchEvent) => {
      const now = Date.now();
      if (now - lastTouch <= 300) e.preventDefault();
      lastTouch = now;
    };
    document.addEventListener('gesturestart', blockGesture);
    document.addEventListener('gesturechange', blockGesture);
    document.addEventListener('gestureend', blockGesture);
    document.addEventListener('touchend', blockDoubleTap, { passive: false });

    return () => {
      meta!.content = prev;
      document.removeEventListener('gesturestart', blockGesture);
      document.removeEventListener('gesturechange', blockGesture);
      document.removeEventListener('gestureend', blockGesture);
      document.removeEventListener('touchend', blockDoubleTap);
    };
  }, []);

  return (
    <AppRenderBoundary>
    <Suspense fallback={null}>
    <OnlineStatusProvider>
      <AuthProvider>
        <CacheWarmer />
        <WalkthroughProvider>
          <AppRoutes />
        </WalkthroughProvider>
        <Toaster richColors position="bottom-right" />
      </AuthProvider>
    </OnlineStatusProvider>
    </Suspense>
    </AppRenderBoundary>
  );
}

export default App;
