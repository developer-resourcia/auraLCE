import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./info";

const REQUEST_TIMEOUT_MS = 25000;
const JOIN_TIMEOUT_MS    = 40000; // embedded-resource (join) queries run slower
const REMEMBER_FLAG_KEY = 'sb-remember-me';

// Storage adapter that routes Supabase auth tokens to localStorage (persists
// across tab close + refresh) when "Keep me signed in" is on, or sessionStorage
// (cleared on tab close) when off. Defaults to localStorage so users stay
// signed in unless they explicitly opt out or sign out.
const rememberStorage = {
  getStore(): Storage {
    try {
      if (typeof window === 'undefined') return undefined as unknown as Storage;
      const remember = window.localStorage.getItem(REMEMBER_FLAG_KEY);
      return remember === '0' ? window.sessionStorage : window.localStorage;
    } catch {
      return window.localStorage;
    }
  },
  getItem(key: string) {
    try {
      return this.getStore()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string) {
    try {
      this.getStore()?.setItem(key, value);
    } catch {}
  },
  removeItem(key: string) {
    try {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    } catch {}
  },
};

export function setRememberMe(remember: boolean) {
  try {
    if (remember) window.localStorage.removeItem(REMEMBER_FLAG_KEY);
    else window.localStorage.setItem(REMEMBER_FLAG_KEY, '0');
  } catch {}
}

// Storage uploads and long-running edge functions (e.g. LlamaParse parsing,
// Gemini generation) can take several minutes — give them 10 minutes.
const LONG_TIMEOUT_MS = 600_000;

const abortingFetch: typeof fetch = (input, init) => {
  const controller = new AbortController();
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
  const url =
    typeof input === 'string'
      ? input
      : input instanceof URL
      ? input.toString()
      : (input as Request).url;

  // Long timeout for storage uploads AND edge function invocations.
  const isStorageUpload = url.includes('/storage/v1/object/') && (method === 'POST' || method === 'PUT');
  const isEdgeFunction = url.includes('/functions/v1/');
  // Embedded-resource (join) queries include encoded `(` in the select param — they're slower.
  const isJoinQuery = url.includes('/rest/v1/') && url.includes('%28');
  const timeoutMs = (isStorageUpload || isEdgeFunction)
    ? LONG_TIMEOUT_MS
    : isJoinQuery
    ? JOIN_TIMEOUT_MS
    : REQUEST_TIMEOUT_MS;

  const timer = setTimeout(() => {
    controller.abort(new DOMException('The server did not respond in time. Check your connection and retry.','TimeoutError'));
  }, timeoutMs);

  const userSignal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
  const cancel = () => controller.abort(userSignal?.reason);
  if (userSignal) {
    if (userSignal.aborted) cancel();
    else userSignal.addEventListener('abort', cancel, { once: true });
  }

  return fetch(input, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timer);
    userSignal?.removeEventListener('abort', cancel);
  });
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storage: rememberStorage as any,
  },
  global: {
    fetch: abortingFetch,
  },
});

/**
 * Log a Supabase PostgrestError to the console with a tag identifying the call site.
 * Returns true if there was an error (so callers can short-circuit), false otherwise.
 *
 * Usage:
 *   const { data, error } = await supabase.from('X').select(...);
 *   if (logSbError('SubjectPage:loadSubject', error)) return;
 */
export function logSbError(tag: string, error: { message?: string; code?: string } | null | undefined): boolean {
  if (!error) return false;
  // eslint-disable-next-line no-console
  console.error(`[supabase] ${tag}:`, error.message || error, error.code ? `(code=${error.code})` : '');
  return true;
}

// Helper to call edge functions
export async function callFn<T = any>(
  functionName: string,
  body: Record<string, any>
): Promise<{ ok: boolean; data?: T; error?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke(functionName, {
      body,
    });

    if (error) {
      let serverMessage: string | undefined;
      const ctx: any = (error as any).context;
      if (ctx && typeof ctx.json === "function") {
        try {
          const body = await ctx.json();
          serverMessage = body?.error || body?.message;
        } catch {
          try {
            const text = await ctx.text();
            if (text) serverMessage = text;
          } catch {}
        }
      }
      return { ok: false, error: friendlyError(serverMessage || error.message, functionName) };
    }

    if (data && typeof data === "object" && (data as any).error) {
      return { ok: false, error: friendlyError((data as any).error, functionName) };
    }

    return { ok: true, data };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return { ok: false, error: friendlyError(msg, functionName) };
  }
}

function friendlyError(raw: string | undefined, functionName: string): string {
  const msg = (raw || "").trim();
  const lower = msg.toLowerCase();

  if (
    !msg ||
    lower.includes("non-2xx") ||
    lower.includes("edge function returned")
  ) {
    if (functionName === "aura-issue-otp") {
      return "The email or password you entered is incorrect. Please try again.";
    }
    if (functionName === "aura-verify-otp") {
      return "That code isn't valid. Please check it and try again.";
    }
    if (functionName === "aura-request-password-reset") {
      return "We couldn't find an account matching that email or phone number.";
    }
    if (functionName === "aura-reset-password") {
      return "We couldn't reset your password. The code may be incorrect or expired.";
    }
    return "Something went wrong. Please try again in a moment.";
  }

  if (lower.includes("failed to fetch") || lower.includes("network")) {
    return "We can't reach the server right now. Check your internet connection and try again.";
  }
  if (lower.includes("invalid login") || lower.includes("invalid credentials")) {
    return "The email or password you entered is incorrect. Please try again.";
  }
  if (lower.includes("expired")) {
    return "That code has expired. Please request a new one.";
  }
  if (lower.includes("rate limit") || lower.includes("too many")) {
    return "You've tried that a few times. Please wait a moment before trying again.";
  }

  return msg;
}
