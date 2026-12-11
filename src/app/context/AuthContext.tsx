import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '../../utils/supabase/client';

export interface TeacherProfile {
  id: string;
  first_name: string | null;
  last_name: string | null;
  login_email: string | null;
}

interface AuthState {
  user: User | null;
  session: Session | null;
  teacherProfile: TeacherProfile | null;
  loading: boolean;
  authResolved: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

// Synchronously peek at both storage buckets to check for a non-expired token.
// When a valid token exists we can start with loading=false, skipping the
// spinner on every page reload for authenticated users.
function hasStoredSession(): boolean {
  try {
    for (const store of [window.localStorage, window.sessionStorage]) {
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (key?.startsWith('sb-') && key.endsWith('-auth-token')) {
          const raw = store.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (parsed?.expires_at && parsed.expires_at * 1000 > Date.now()) return true;
        }
      }
    }
  } catch {}
  return false;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [teacherProfile, setTeacherProfile] = useState<TeacherProfile | null>(null);
  // Skip the loading spinner entirely when a valid token is already in storage.
  const [loading, setLoading] = useState(() => !hasStoredSession());
  // Flips to true once getSession() has resolved. Consumers that must not act on
  // a null session prematurely (e.g. redirecting to sign-in) should gate on this
  // so a valid stored token isn't mistaken for "signed out" during hydration.
  const [authResolved, setAuthResolved] = useState(false);

  useEffect(() => {
    setTeacherProfile(null);
    const userId = user?.id;
    if (!userId) return;
    let active = true;
    let pending = false;
    let loaded = false;
    const lifetime = new AbortController();
    const load = async () => {
      if (!active || pending || loaded || navigator.onLine === false) return;
      pending = true;
      try {
        const { data, error } = await supabase
          .from('Aura_Teachers')
          .select('id, first_name, last_name, login_email')
          .eq('id', userId)
          .abortSignal(lifetime.signal)
          .maybeSingle();
        if (!active || error) return;
        loaded = true;
        setTeacherProfile(data ?? null);
      } catch {
      } finally { pending = false; }
    };
    const retry = () => { void load(); };
    const onVisible = () => { if (document.visibilityState === 'visible') retry(); };
    retry();
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      lifetime.abort();
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user?.id]);

  useEffect(() => {
    let active = true;

    // Hydrate session from storage (fast — reads locally, no network call).
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
      setAuthResolved(true);
    }).catch(() => {
      if (!active) return;
      setLoading(false);
      setAuthResolved(true);
    });

    // Stay in sync with all auth state changes (sign-in, sign-out, token refresh).
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setSession(session);
      setUser(session?.user ?? null);
      setAuthResolved(true);
      if (!session?.user) {
        setTeacherProfile(null);
      }
    });

    // When the tab comes back into view after being backgrounded (common on mobile
    // Safari), proactively ask the SDK to check and refresh the token if needed.
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void supabase.auth.getSession().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      subscription.unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setTeacherProfile(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, session, teacherProfile, loading, authResolved, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
