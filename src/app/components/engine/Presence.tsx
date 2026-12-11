// Who else is in this subject (avatars), and a soft-lock note when someone is on the same view.
import React, { useEffect, useRef, useState } from 'react';
import { Clock, KeyRound, Loader2, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { ASK_ANSWER_MS, nameOf, type Peer, type SubjectRoom } from '../../../utils/collab';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';

const initials = (email: string) => nameOf(email).split(' ').map((w) => w[0]).join('').slice(0, 2) || '?';
const TINTS = ['bg-sky-500/25 text-sky-200', 'bg-violet-500/25 text-violet-200', 'bg-amber-500/25 text-amber-200', 'bg-emerald-500/25 text-emerald-200', 'bg-rose-500/25 text-rose-200'];
const tint = (k: string) => TINTS[[...k].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];

/** Peers of one person shown once (several tabs → one avatar). */
const unique = (peers: Peer[]) => {
  const by = new Map<string, Peer>();
  for (const p of peers) { const k = p.email || p.key; const o = by.get(k); if (!o || (p.editing && !o.editing)) by.set(k, p); }
  return [...by.values()];
};

export function PresenceBar({ peers, scope, describe }: { peers: Peer[]; scope: string; describe: (scope: string) => string }) {
  const list = unique(peers);
  if (!list.length) return null;
  const here = list.filter((p) => scope && p.scope === scope);
  const editing = here.filter((p) => p.editing);
  return (
    <div className="flex items-center gap-2">
      {here.length > 0 && (
        <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ring-1 ${editing.length ? 'bg-amber-500/10 text-amber-200 ring-amber-400/30' : 'bg-white/[0.04] text-slate-300 ring-white/[0.08]'}`}>
          {nameOf(here[0].email)}{here.length > 1 ? ` +${here.length - 1}` : ''} {editing.length ? 'editing here' : 'viewing here'}
        </span>
      )}
      <div className="flex -space-x-1.5">
        {list.slice(0, 4).map((p) => (
          <span key={p.key} title={`${p.email || 'Someone'} · ${describe(p.scope)}${p.editing ? ' · editing' : ''}`}
            className={`grid h-6 w-6 place-items-center rounded-full text-[10px] font-semibold ring-2 ring-slate-900 ${tint(p.email || p.key)}`}>
            {initials(p.email)}
          </span>
        ))}
        {list.length > 4 && <span className="grid h-6 w-6 place-items-center rounded-full bg-white/[0.08] text-[10px] text-slate-300 ring-2 ring-slate-900">+{list.length - 4}</span>}
      </div>
    </div>
  );
}

/** "Ama is editing · view only" while someone else holds the edit lock on this view. */
export function LockChip({ lockedBy, ready, myEmail }: { lockedBy: Peer | null; ready: boolean; myEmail: string }) {
  if (!ready) return <span className="rounded-full bg-white/[0.04] px-2 py-0.5 text-[10.5px] text-slate-400 ring-1 ring-white/[0.08]">Checking who's editing…</span>;
  if (!lockedBy) return null;
  const who = lockedBy.email && lockedBy.email === myEmail ? 'You (another tab)' : nameOf(lockedBy.email);
  return (
    <span title="Editing unlocks when they leave, hand over, or are idle for 10 minutes"
      className="flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10.5px] font-medium text-amber-200 ring-1 ring-amber-400/30">
      <Lock size={10} /> {who} {who.startsWith('You') ? 'are' : 'is'} editing · view only
    </span>
  );
}

export function MobileEditingFab({ room, scope, className = '' }: { room: SubjectRoom; scope: string; className?: string }) {
  const editors = unique(room.peers).filter(peer => peer.editing && peer.scope === scope);
  if (!scope || (!room.lockedBy && !editors.length)) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Someone is editing: show details" title="Editing activity" className={`absolute right-5 z-20 grid h-12 w-12 place-items-center rounded-full bg-amber-400 text-slate-950 shadow-lg transition-colors hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 md:hidden ${className}`}>
          <Lock size={20} />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" className="w-72 max-w-[calc(100vw-2rem)] space-y-3 border-amber-400/20 bg-[#1c1c20] text-slate-200 md:hidden">
        <p className="text-sm font-semibold text-amber-200">Editing activity</p>
        {room.lockedBy ? <>
          <LockChip lockedBy={room.lockedBy} ready={room.lockReady} myEmail={room.myEmail} />
          <p className="text-xs leading-relaxed text-slate-400">{room.myEmail && room.lockedBy.email === room.myEmail ? 'You’re editing this in another tab. Switch saves pending changes and moves editing access here.' : 'You can view this content. Editing unlocks when they finish or hand over access.'}</p>
          <RequestEditButton room={room} />
        </> : <ul className="space-y-1 text-xs text-slate-300">{editors.map(peer => <li key={peer.key}>{nameOf(peer.email)} is editing here.</li>)}</ul>}
      </PopoverContent>
    </Popover>
  );
}

/** Tells the user when the lock is taken / released; on release, `onRelease` loads the latest. */
export function useLockNotices(scope: string, lockedBy: Peer | null, myEmail: string, onRelease: () => void, onSwitch?: () => void) {
  const prev = useRef<{ scope: string; by: Peer | null }>({ scope, by: null });
  useEffect(() => {
    const was = prev.current.scope === scope ? prev.current.by : null;
    prev.current = { scope, by: lockedBy };
    if (lockedBy && !was) {
      const ownTab = !!myEmail && lockedBy.email === myEmail;
      toast.message(ownTab ? 'You’re editing this in another tab' : `${nameOf(lockedBy.email)} is editing this right now`, { id: 'edit-lock', description: ownTab ? 'Switch saves pending changes before moving editing access here.' : 'You can view it. Editing opens when they are done.', ...(ownTab && onSwitch ? { action: { label: 'Switch', onClick: onSwitch } } : {}) });
    }
    if (!lockedBy && was) { onRelease(); toast.success(`${nameOf(was.email)} is done. You can edit now.`, { id: 'edit-lock' }); }
  }, [scope, lockedBy?.key]); // eslint-disable-line react-hooks/exhaustive-deps
}

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** Re-render every second while `on` (for countdowns). */
function useTick(on: boolean) {
  const [, set] = useState(0);
  useEffect(() => { if (!on) return; const t = setInterval(() => set((n) => n + 1), 1000); return () => clearInterval(t); }, [on]);
}

/** Viewer side: "Request edit access from Ama" (or waiting / blocked state). */
export function RequestEditButton({ room }: { room: SubjectRoom }) {
  const h = room.lockedBy;
  const waiting = room.ask.waitingUntil > Date.now();
  useTick(waiting);
  useEffect(() => room.onAnswer((p) => {
    const who = nameOf(p.fromEmail);
    if (p.answer === 'allow') toast.success(p.fromEmail === room.myEmail ? 'Editing access switched to this tab' : `${who} gave you edit access`, { id: 'edit-ask' });
    else if (p.answer === 'timeout') toast.success(`${who} didn't answer, so you have edit access now`, { id: 'edit-ask' });
    else if (p.answer === 'decline') toast.error(`${who} declined`, { id: 'edit-ask', description: `You can ask again at ${clock(p.until ?? Date.now())}.` });
    else if (p.answer === 'busy') toast.message(`${who} is answering another request. Try again in a minute.`, { id: 'edit-ask' });
    else toast.error(`${who}'s work couldn't be saved, so access wasn't handed over`, { id: 'edit-ask', description: 'Nothing was lost. Try again shortly.' });
  }), [room.onAnswer]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!h || !room.lockReady) return null;
  const ownTab = !!room.myEmail && h.email === room.myEmail;
  const who = nameOf(h.email);
  const blocked = !ownTab && room.ask.blockedUntil > Date.now();
  const base = 'flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold ring-1 transition-colors disabled:cursor-not-allowed';
  if (blocked) return <span className={`${base} text-slate-400 ring-white/[0.08]`} title={`${who} declined your request`}><Clock size={11} /> Ask again at {clock(room.ask.blockedUntil)}</span>;
  if (waiting) return <span className={`${base} text-amber-200 ring-amber-400/30`}><Loader2 size={11} className="animate-spin" /> {ownTab ? 'Saving and switching' : `Waiting for ${who}`} · {Math.ceil((room.ask.waitingUntil - Date.now()) / 1000)}s</span>;
  if (room.askedBy) return <span className={`${base} text-slate-400 ring-white/[0.08]`}>{nameOf(room.askedBy)} has already asked</span>;
  return (
    <button type="button" onClick={room.requestEdit} className={`${base} text-sky-200 ring-sky-400/30 hover:bg-sky-500/10`}>
      <KeyRound size={11} /> {ownTab ? 'Switch' : `Request edit access from ${who}`}
    </button>
  );
}

/** Holder side: the request modal with a 60s countdown (no answer = allow). */
export function EditAskModal({ room, describe }: { room: SubjectRoom; describe: (scope: string) => string }) {
  const ask = room.incoming;
  useTick(!!ask);
  const allowRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (ask) allowRef.current?.focus(); }, [ask?.id]);
  if (!ask) return null;
  const left = Math.max(0, Math.ceil((ask.deadline - Date.now()) / 1000));
  const who = nameOf(ask.fromEmail);
  return (
    <div className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm" role="alertdialog" aria-modal="true" aria-labelledby="edit-ask-title">
      <div className="flex min-h-[460px] w-full max-w-[360px] flex-col rounded-3xl border border-sky-400/30 bg-blue-950 p-6 shadow-2xl shadow-black/60">
        <div className="mb-6 flex flex-col items-start gap-4 border-b border-sky-300/15 pb-6">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-sky-400/15 text-sky-200 ring-1 ring-sky-400/30"><KeyRound size={22} /></span>
          <div className="min-w-0">
            <p id="edit-ask-title" className="text-lg font-semibold leading-snug text-sky-50">{who} wants to edit</p>
            <p className="mt-2 break-words text-sm text-sky-200/70">{describe(ask.scope)}</p>
          </div>
        </div>
        <ul className="mb-6 space-y-4 text-sm leading-relaxed text-blue-100">
          <li>• Your work is saved first. Nothing is lost.</li>
          <li>• You then switch to <span className="font-semibold text-amber-200">view only</span>. You can ask for access back.</li>
          <li>• No answer in <span className="font-semibold tabular-nums text-slate-100">{left}s</span> gives {who} access.</li>
        </ul>
        <div className="mb-6 mt-auto h-1 overflow-hidden rounded-full bg-sky-300/15">
          <div className="h-full bg-sky-400/70 transition-[width] duration-1000 ease-linear" style={{ width: `${(left / (ASK_ANSWER_MS / 1000)) * 100}%` }} />
        </div>
        <div className="flex flex-col-reverse gap-3">
          <button type="button" onClick={() => room.respond('decline')}
            className="min-h-11 rounded-xl px-4 py-3 text-sm font-semibold text-sky-100 ring-1 ring-sky-300/20 transition-colors hover:bg-sky-400/10">
            Decline · 1 hour
          </button>
          <button ref={allowRef} type="button" onClick={() => room.respond('allow')}
            className="min-h-11 rounded-xl bg-sky-400 px-4 py-3 text-sm font-semibold text-blue-950 transition-colors hover:bg-sky-300">
            Save &amp; give access
          </button>
        </div>
      </div>
    </div>
  );
}
