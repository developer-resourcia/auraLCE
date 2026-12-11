// Collaboration on a subject — app-only, no schema changes.
//
// 1. Save conflict check: every save writes Aura_Versions (server-stamped who/when). Before saving,
//    `savedByOthersSince(scope, mark)` lists saves by other people since this view loaded / last saved.
// 2. Live refresh + 3. presence: one Supabase Realtime channel per subject (broadcast + presence,
//    nothing stored). A save broadcasts { scope }; viewers of that scope reload or are told.
// 4. Edit lock: one editor per scope (mode + chapter, or the outline). The first person on a scope
//    holds it; others are view-only until they leave or go idle (10 min). A newcomer always claims
//    after everyone already there, so clock differences can't take the lock from the holder.
// 5. Edit requests: a viewer asks the holder for the lock. The holder gets a modal: Allow (their work
//    is saved, then they go view-only), Decline (requester can't ask again for 1 hour), or no answer
//    in 60s (= Allow). If the holder's tab never answers (asleep), the requester takes over at 75s.
//    Taking over = claiming just before the holder, so everyone agrees on the new holder at once.
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './supabase/client';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase/info';
import { createSubjectRealtime } from './subjectRealtime';

export interface Peer { key: string; email: string; scope: string; editing: boolean; since: number; claim: boolean }

const IDLE_MS = 10 * 60_000;
export const ASK_ANSWER_MS = 60_000;
const ASK_FALLBACK_MS = 75_000;
const COOLDOWN_MS = 60 * 60_000;
const coolKey = (kind: 'sent' | 'declined', scope: string, email: string) => `aura.editreq.${kind}.${scope}.${email}`;
const readCool = (k: string) => { const n = Number(localStorage.getItem(k)); return n > Date.now() ? n : 0; };

async function sendBroadcast(channel: ReturnType<typeof supabase.channel> | null, event: string, payload: any) {
  if (!channel) return;
  try {
    if (channel.state === 'joined' && channel.socket.isConnected()) {
      await channel.send({ type: 'broadcast', event, payload });
    } else {
      await channel.httpSend(event, payload);
    }
  } catch {}
}

export interface EditAsk { id: string; scope: string; fromKey: string; fromEmail: string; deadline: number }
type Answer = 'allow' | 'decline' | 'timeout' | 'busy' | 'save-failed';

/** Newest history time in a scope — the "I've seen up to here" mark for conflict checks. */
export async function seenMark(scope: string): Promise<string | null> {
  if (!scope) return null;
  const { data, error } = await supabase.from('Aura_Versions').select('created_at').eq('scope', scope)
    .order('created_at', { ascending: false }).limit(1);
  if (error) return null;
  return (data?.[0]?.created_at as string) ?? new Date(0).toISOString();
}

/** Saves by other people in `scope` after `mark`. Empty if unknown (never blocks a save on error). */
export async function savedByOthersSince(scope: string, mark: string | null): Promise<{ by: string; at: string }[]> {
  if (!scope) return [];
  if (!mark) throw new Error('Conflict checks are not ready. Reload before saving.');
  const { data: auth } = await supabase.auth.getSession();
  const me = auth.session?.user?.id;
  const { data, error } = await supabase.from('Aura_Versions').select('batch_id, created_by, created_by_email, created_at')
    .eq('scope', scope).gt('created_at', mark).order('created_at', { ascending: false }).limit(200);
  if (error) throw new Error(`Couldn't verify concurrent changes: ${error.message}`);
  const seen = new Set<string>();
  const out: { by: string; at: string }[] = [];
  for (const r of data ?? []) {
    if (seen.has(r.batch_id) || !r.created_by || r.created_by === me) continue;
    seen.add(r.batch_id);
    out.push({ by: r.created_by_email || 'another user', at: r.created_at });
  }
  return out;
}

export const nameOf = (email: string) => (email.split('@')[0] || 'Someone').replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export interface SubjectRoom {
  /** Everyone else in this subject right now. */
  peers: Peer[];
  /** Tell others this scope was saved (after save / undo / restore / extract). */
  announce: (scope: string) => void;
  /** Subscribe to others' saves; returns unsubscribe. */
  onSaved: (fn: (e: { scope: string; by: string }) => void) => () => void;
  /** Who holds the edit lock on the current scope, if not me. */
  lockedBy: Peer | null;
  /** False until we know who's here (at most ~5s); editing waits for it. */
  lockReady: boolean;
  /** My email, to tell "you, in another tab" apart. */
  myEmail: string;
  /** Ask the current holder for edit access. */
  requestEdit: () => void;
  /** My request: waiting for an answer (deadline), or blocked until a time after a Decline. */
  ask: { waitingUntil: number; blockedUntil: number };
  /** Someone else (not me) has already asked the holder of this scope. */
  askedBy: string | null;
  /** A request to me (the holder), shown as a modal. */
  incoming: EditAsk | null;
  respond: (answer: 'allow' | 'decline' | 'timeout') => void;
  /** The view registers how to save its work before a handover; returns false if saving failed. */
  setFlush: (scope: string, fn: (() => Promise<boolean>) | null) => void;
  /** Answers to my requests (for toasts). */
  onAnswer: (fn: (p: { answer: Answer; fromEmail: string; until?: number }) => void) => () => void;
}

/** Realtime room for one subject. `scope` / `editing` describe what this user is on now. */
export function useSubjectRoom(subjectId: string | null | undefined, scope: string, editing: boolean): SubjectRoom {
  const [peers, setPeers] = useState<Peer[]>([]);
  const chan = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const me = useRef({ key: crypto.randomUUID(), email: '' });
  const listeners = useRef(new Set<(e: { scope: string; by: string }) => void>());
  const [synced, setSynced] = useState(false);
  const [active, setActive] = useState(true);
  const [since, setSince] = useState<number | null>(null);
  const peersRef = useRef<Peer[]>([]);
  peersRef.current = peers;
  const effectiveActive = active || editing;
  const claim = !!scope && effectiveActive && since !== null;
  const state = useRef({ scope, editing, since: since ?? 0, claim });
  state.current = { scope, editing, since: since ?? 0, claim };

  useEffect(() => {
    setSynced(false);
    if (!subjectId) { setPeers([]); return; }
    let live = true;
    // Realtime unreachable: don't block editing forever (the save conflict check still applies).
    const fallback = setTimeout(() => { if (live) setSynced(true); }, 5000);
    const realtime = createSubjectRealtime(SUPABASE_URL, SUPABASE_ANON_KEY, async () => {
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token ?? null;
    });
    const ch = realtime.channel(`aura-subject:${subjectId}`, { config: { presence: { key: me.current.key }, broadcast: { self: false } } });
    chan.current = ch;
    const track = () => ch.track({ email: me.current.email, ...state.current }).catch(() => {});
    ch.on('presence', { event: 'sync' }, () => {
      if (!live) return;
      const all = ch.presenceState() as Record<string, any[]>;
      setPeers(Object.entries(all).filter(([k]) => k !== me.current.key)
        .map(([k, v]) => ({ key: k, email: v[0]?.email ?? '', scope: v[0]?.scope ?? '', editing: !!v[0]?.editing, since: Number(v[0]?.since) || 0, claim: !!v[0]?.claim })));
      setSynced(true);
    });
    ch.on('broadcast', { event: 'saved' }, ({ payload }) => { if (live) listeners.current.forEach((fn) => fn(payload as any)); });
    ch.on('broadcast', { event: 'edit-request' }, ({ payload }) => { if (live) onRequest.current(payload as any); });
    ch.on('broadcast', { event: 'edit-reply' }, ({ payload }) => { if (live) onReply.current(payload as any); });
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (live) void realtime.setAuth(session?.access_token ?? SUPABASE_ANON_KEY).catch(() => {});
    });
    supabase.auth.getSession().then(({ data }) => {
      if (!live) return;
      me.current.email = data.session?.user?.email ?? '';
      ch.subscribe((status) => { if (live && status === 'SUBSCRIBED') track(); });
    }).catch(() => { if (live) setSynced(true); });
    return () => {
      live = false;
      clearTimeout(fallback);
      authListener.subscription.unsubscribe();
      if (chan.current === ch) chan.current = null;
      void realtime.removeChannel(ch).catch(() => {}).finally(() => { void realtime.disconnect().catch(() => {}); });
      setPeers([]);
    };
  }, [subjectId]);

  // Idle after 10 min without input: the lock is let go so others can edit.
  useEffect(() => {
    let last = Date.now();
    const touch = () => { last = Date.now(); setActive(true); };
    const evs = ['keydown', 'pointerdown', 'wheel'] as const;
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const t = setInterval(() => setActive(Date.now() - last < IDLE_MS), 30_000);
    return () => { evs.forEach((e) => window.removeEventListener(e, touch)); clearInterval(t); };
  }, []);

  // Claim time on entering a scope (or coming back from idle): after everyone already claiming it.
  useEffect(() => {
    if (!synced || !scope || !effectiveActive) { setSince(null); return; }
    const others = peersRef.current.filter((p) => p.scope === scope && p.claim).map((p) => p.since + 1);
    setSince(Math.max(Date.now(), ...others));
  }, [scope, synced, effectiveActive]);

  // Keep presence current as the user moves around / starts editing.
  useEffect(() => {
    chan.current?.track({ email: me.current.email, ...state.current }).catch(() => {});
  }, [scope, editing, since, claim]);

  // ── Edit requests ────────────────────────────────────────────────────────────
  const [incoming, setIncoming] = useState<EditAsk | null>(null);
  const [ask, setAsk] = useState({ waitingUntil: 0, blockedUntil: 0 });
  const [askedBy, setAskedBy] = useState<{ scope: string; email: string; until: number } | null>(null);
  const flush = useRef(new Map<string, () => Promise<boolean>>());
  const pending = useRef<{ id: string; holderKey: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const answerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const switching = useRef(false);
  const incomingRef = useRef<EditAsk | null>(null);
  incomingRef.current = incoming;
  const send = (event: string, payload: any) => sendBroadcast(chan.current, event, payload);
  // Take the lock: claim just before the current holder (everyone sorts by `since`).
  const takeOver = (holderSince: number) => setSince(holderSince - 1);
  const holderOf = (sc: string) => {
    const mine = state.current.claim && state.current.scope === sc ? [{ key: me.current.key, since: state.current.since } as Peer] : [];
    return [...peersRef.current.filter((p) => p.scope === sc && p.claim), ...mine].sort((a, b) => a.since - b.since || a.key.localeCompare(b.key))[0] ?? null;
  };
  const endPending = () => { if (pending.current) clearTimeout(pending.current.timer); pending.current = null; setAsk((a) => ({ ...a, waitingUntil: 0 })); };

  // Blocked-until (after a Decline) for the holder of the current scope; survives reloads.
  const lockedEmail = (() => { const h = scope ? holderOf(scope) : null; return h && h.key !== me.current.key ? h.email : ''; })();
  useEffect(() => { setAsk((a) => ({ ...a, blockedUntil: scope && lockedEmail ? readCool(coolKey('sent', scope, lockedEmail)) : 0 })); }, [scope, lockedEmail]);
  useEffect(() => endPending, [scope]); // leaving the scope drops my request

  const onRequest = useRef<(p: EditAsk & { toKey: string }) => void>(() => {});
  onRequest.current = (p) => {
    if (p.toKey !== me.current.key) {
      // Someone else asked the holder of the scope I'm on: tell me, so I don't pile on.
      if (p.scope === state.current.scope && p.fromKey !== me.current.key) setAskedBy({ scope: p.scope, email: p.fromEmail, until: Date.now() + ASK_FALLBACK_MS });
      return;
    }
    const h = holderOf(p.scope);
    if (!h || h.key !== me.current.key) return; // not mine (anymore): their fallback handles it
    const reply = (answer: Answer, extra: any = {}) => send('edit-reply', { id: p.id, scope: p.scope, toKey: p.fromKey, fromEmail: me.current.email, answer, holderSince: state.current.since, ...extra });
    if (incomingRef.current || switching.current) { reply('busy'); return; }
    if (p.fromEmail && p.fromEmail === me.current.email) {
      switching.current = true;
      const save = flush.current.get(p.scope);
      const holderSince = state.current.since;
      const handover = async () => {
        try {
          const ok = save ? await save().catch(() => false) : !state.current.editing;
          const currentHolder = holderOf(p.scope);
          const unchanged = state.current.scope === p.scope && currentHolder?.key === me.current.key && state.current.since === holderSince;
          reply(ok && unchanged ? 'allow' : 'save-failed');
        } finally {
          switching.current = false;
        }
      };
      void handover();
      return;
    }
    const declinedUntil = readCool(coolKey('declined', p.scope, p.fromEmail));
    if (declinedUntil) { reply('decline', { until: declinedUntil }); return; }
    const ask: EditAsk = { id: p.id, scope: p.scope, fromKey: p.fromKey, fromEmail: p.fromEmail, deadline: Date.now() + ASK_ANSWER_MS };
    setIncoming(ask);
    answerTimer.current = setTimeout(() => respondRef.current('timeout'), ASK_ANSWER_MS);
  };

  const respondRef = useRef<(a: 'allow' | 'decline' | 'timeout') => void>(() => {});
  respondRef.current = async (answer) => {
    const p = incomingRef.current;
    if (!p) return;
    if (answerTimer.current) clearTimeout(answerTimer.current);
    setIncoming(null);
    const reply = (a: Answer, extra: any = {}) => send('edit-reply', { id: p.id, scope: p.scope, toKey: p.fromKey, fromEmail: me.current.email, answer: a, holderSince: state.current.since, ...extra });
    if (answer === 'decline') {
      const until = Date.now() + COOLDOWN_MS;
      localStorage.setItem(coolKey('declined', p.scope, p.fromEmail), String(until));
      reply('decline', { until });
      return;
    }
    // Allow / no answer: save my work first; hand over only if it saved.
    const save = flush.current.get(p.scope);
    const ok = save ? await save().catch(() => false) : true;
    reply(ok ? answer : 'save-failed');
  };

  const onReply = useRef<(p: { id: string; scope: string; toKey: string; fromEmail: string; answer: Answer; holderSince: number; until?: number }) => void>(() => {});
  onReply.current = (p) => {
    if (askedBy && p.scope === askedBy.scope) setAskedBy(null);
    if (p.toKey !== me.current.key || pending.current?.id !== p.id || p.scope !== state.current.scope) return;
    endPending();
    listeners2.current.forEach((fn) => fn(p));
    if (p.answer === 'allow' || p.answer === 'timeout') takeOver(p.holderSince);
    if (p.answer === 'decline') {
      const until = p.until ?? Date.now() + COOLDOWN_MS;
      localStorage.setItem(coolKey('sent', p.scope, p.fromEmail), String(until));
      setAsk({ waitingUntil: 0, blockedUntil: until });
    }
  };
  const listeners2 = useRef(new Set<(p: { answer: Answer; fromEmail: string; until?: number }) => void>());

  const requestEdit = () => {
    const sc = state.current.scope;
    const h = sc ? holderOf(sc) : null;
    if (!h || h.key === me.current.key || pending.current) return;
    if (h.email !== me.current.email && readCool(coolKey('sent', sc, h.email))) return;
    const id = crypto.randomUUID();
    // Holder's tab asleep / gone quiet: take over after 75s if they still hold it.
    const timer = setTimeout(() => {
      if (pending.current?.id !== id) return;
      const now = holderOf(sc);
      endPending();
      if (now && now.key === h.key) listeners2.current.forEach((fn) => fn({ answer: 'save-failed', fromEmail: h.email }));
    }, ASK_FALLBACK_MS);
    pending.current = { id, holderKey: h.key, timer };
    setAsk((a) => ({ ...a, waitingUntil: Date.now() + ASK_FALLBACK_MS }));
    send('edit-request', { id, scope: sc, toKey: h.key, fromKey: me.current.key, fromEmail: me.current.email });
  };
  // Holder went away while I was waiting: the lock passes normally, so drop the request.
  useEffect(() => {
    const p = pending.current;
    if (p && !peers.some((x) => x.key === p.holderKey && x.claim && x.scope === scope)) endPending();
  }, [peers, scope]);
  // A request to me is void if the requester left.
  useEffect(() => {
    if (incoming && !peers.some((x) => x.key === incoming.fromKey)) { if (answerTimer.current) clearTimeout(answerTimer.current); setIncoming(null); }
  }, [peers, incoming]);
  useEffect(() => { if (!askedBy) return; const t = setTimeout(() => setAskedBy(null), Math.max(0, askedBy.until - Date.now())); return () => clearTimeout(t); }, [askedBy]);

  const lockedBy = useMemo(() => {
    if (!scope) return null;
    const mine = claim ? [{ key: me.current.key, since: since ?? 0 } as Peer] : [];
    const holders = [...peers.filter((p) => p.scope === scope && p.claim), ...mine]
      .sort((a, b) => a.since - b.since || a.key.localeCompare(b.key));
    const h = holders[0];
    return h && h.key !== me.current.key ? h : null;
  }, [peers, scope, claim, since]);

  return useMemo(() => ({
    peers, lockedBy, lockReady: synced, myEmail: me.current.email,
    announce: (s: string) => { sendBroadcast(chan.current, 'saved', { scope: s, by: me.current.email }); },
    onSaved: (fn: (e: { scope: string; by: string }) => void) => { listeners.current.add(fn); return () => { listeners.current.delete(fn); }; },
    requestEdit, ask, incoming,
    askedBy: askedBy && askedBy.scope === scope ? askedBy.email : null,
    respond: (a: 'allow' | 'decline' | 'timeout') => { respondRef.current(a); },
    setFlush: (sc: string, fn: (() => Promise<boolean>) | null) => { if (fn) flush.current.set(sc, fn); else flush.current.delete(sc); },
    onAnswer: (fn: (p: { answer: Answer; fromEmail: string; until?: number }) => void) => { listeners2.current.add(fn); return () => { listeners2.current.delete(fn); }; },
  }), [peers, lockedBy, synced, ask, incoming, askedBy, scope]); // eslint-disable-line react-hooks/exhaustive-deps
}
