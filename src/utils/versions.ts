// Version history (Aura_Versions) — Undo / History that survive reloads, devices and team members.
//
// Before a save writes a row, `cap.read()` stores the row's current column values; after the
// write succeeds, `cap.keep()` marks it, and `cap.commit()` inserts the kept ones as one batch
// (= one Undo step). Undo writes the newest not-undone batch back and marks it undone.
// History restore does the same for any batch, but first captures the current values so the
// restore can itself be undone. Never blocks a save: if history fails, the save still happens,
// and the user is told that step can't be undone.
// Undo / Restore run in one DB function (aura_versions_apply): all rows go back, or none do.
// Before either, `conflictsFor` lists newer changes by other people so the user can confirm.
import { toast } from 'sonner';
import { supabase } from './supabase/client';

export type VersionTable = 'Aura_Source' | 'Aura_Lessons' | 'Aura_Resources' | 'Aura_Practice' | 'Aura_QuizBank' | 'Aura_Segments';
interface Snap { table: VersionTable; id: string; snapshot: Record<string, any> }
export interface VersionStep {
  batchId: string;
  label: string;
  createdAt: string;
  by: string | null;
  undoneAt: string | null;
  rows: { table: VersionTable; id: string; snapshot: Record<string, any> }[];
}

const T = 'Aura_Versions';
const warn = (what: string, e: any) => console.warn(`[versions] ${what}`, e?.message ?? e);

// Visible, but at most once every 30s so a run of autosaves doesn't stack toasts.
let lastWarnAt = 0;
const warnUser = () => {
  if (Date.now() - lastWarnAt < 30_000) return;
  lastWarnAt = Date.now();
  toast.warning("Saved, but this change couldn't be added to history, so it can't be undone.", { duration: 8000 });
};

async function readRow(table: VersionTable, id: string, cols: string[]): Promise<Snap | null> {
  const { data, error } = await supabase.from(table).select(cols.join(', ')).eq('id', id).maybeSingle();
  if (error || !data) { if (error) warn(`read ${table}`, error); return null; }
  return { table, id, snapshot: data as Record<string, any> };
}

export function capture(scope: string, subjectId: string, label: string) {
  const kept: Snap[] = [];
  let missed = false; // a row saved without its "before" being stored
  return {
    read: (table: VersionTable, id: string, cols: string[]) => readRow(table, id, cols).catch(() => null),
    keep: (s: Snap | null) => { if (s) kept.push(s); else missed = true; },
    async commit() {
      if (!subjectId) { warn('commit', 'no subject'); warnUser(); return; }
      if (missed) warnUser();
      if (!kept.length) return;
      const batch_id = crypto.randomUUID();
      try {
        const { error } = await supabase.from(T).insert(kept.map((s) => ({
          scope, batch_id, subject_id: subjectId, label, entity_table: s.table, entity_id: s.id, snapshot: s.snapshot,
        })));
        if (error) { warn('insert', error); warnUser(); }
      } catch (error) { warn('insert', error); warnUser(); }
    },
  };
}

async function apply(batchId: string, mode: 'undo' | 'restore', label = ''): Promise<VersionStep['rows']> {
  const { data, error } = await supabase.rpc('aura_versions_apply', { p_batch_id: batchId, p_mode: mode, p_label: label });
  if (error) throw new Error(error.message);
  return (Array.isArray(data) ? data : []).map((r: any) => ({ table: r.table, id: r.id, snapshot: r.snapshot }));
}

/** Newer, not-undone changes in this scope by someone else — what applying `step` would overwrite. */
export async function conflictsFor(scope: string, step: { batchId: string; createdAt: string }) {
  const { data: auth } = await supabase.auth.getSession();
  const me = auth.session?.user?.id;
  const { data, error } = await supabase.from(T).select('batch_id, created_by, created_by_email, created_at')
    .eq('scope', scope).is('undone_at', null).gte('created_at', step.createdAt).order('created_at', { ascending: false }).limit(500);
  if (error) throw new Error(`Couldn't verify history conflicts: ${error.message}`);
  const seen = new Set<string>();
  const out: { by: string; at: string }[] = [];
  for (const r of data ?? []) {
    if (seen.has(r.batch_id) || !r.created_by || r.created_by === me) continue;
    seen.add(r.batch_id);
    out.push({ by: r.created_by_email || 'another user', at: r.created_at });
  }
  return out;
}

/** "X changed this at 3:05 pm (and 2 more)" — for the confirm prompt. */
export const describeConflicts = (c: { by: string; at: string }[]) => {
  const names = [...new Set(c.map((x) => x.by))];
  const when = new Date(c[0].at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  return `${names.slice(0, 2).join(' and ')}${names.length > 2 ? ` and ${names.length - 2} more` : ''} changed this since (latest ${when}). Continuing will overwrite ${c.length === 1 ? 'that change' : `those ${c.length} changes`}.`;
};

/** Confirm prompt as a toast with Continue / Cancel. Resolves false if dismissed. */
export const confirmOverwrite = (title: string, description: string) => new Promise<boolean>((resolve) => {
  let done = false;
  const finish = (v: boolean) => { if (!done) { done = true; resolve(v); } };
  toast.warning(title, {
    description, duration: 20000,
    action: { label: 'Continue', onClick: () => finish(true) },
    cancel: { label: 'Cancel', onClick: () => finish(false) },
    onDismiss: () => finish(false), onAutoClose: () => finish(false),
  });
});

/** Newest not-undone step of a scope (without snapshots). */
export async function latestStep(scope: string) {
  const { data, error } = await supabase.from(T).select('batch_id, created_at').eq('scope', scope).is('undone_at', null)
    .order('created_at', { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  return data?.[0] ? { batchId: data[0].batch_id as string, createdAt: data[0].created_at as string } : null;
}

/** History of a scope, newest first, grouped into steps. Light: snapshots are fetched on restore. */
export async function listHistory(scope: string, limit = 100): Promise<VersionStep[]> {
  const { data, error } = await supabase.from(T)
    .select('batch_id, label, created_at, created_by_email, undone_at, entity_table, entity_id')
    .eq('scope', scope).order('created_at', { ascending: false }).limit(1000);
  if (error) { warn('list', error); return []; }
  const steps = new Map<string, VersionStep>();
  for (const r of data ?? []) {
    let s = steps.get(r.batch_id);
    if (!s) steps.set(r.batch_id, s = { batchId: r.batch_id, label: r.label, createdAt: r.created_at, by: r.created_by_email, undoneAt: r.undone_at, rows: [] });
    s.rows.push({ table: r.entity_table, id: r.entity_id, snapshot: {} });
  }
  return [...steps.values()].slice(0, limit);
}

/** Whether there's a step to undo. */
export async function canUndo(scope: string) {
  const { count, error } = await supabase.from(T).select('id', { count: 'exact', head: true }).eq('scope', scope).is('undone_at', null);
  return !error && (count ?? 0) > 0;
}

/** Undo the newest step of a scope, all-or-nothing. Asks first if it would overwrite someone
 *  else's change. Returns the written rows, or null if there was nothing to undo / user cancelled. */
export async function undoLatest(scope: string): Promise<VersionStep['rows'] | null> {
  const step = await latestStep(scope);
  if (!step) return null;
  const c = await conflictsFor(scope, step);
  if (c.length && !(await confirmOverwrite('Undo someone else\'s change?', describeConflicts(c)))) return null;
  return apply(step.batchId, 'undo');
}

/** Put back the values saved in `step` (any point in history), all-or-nothing. Undoable.
 *  Returns the written rows, or null if the user cancelled. */
export async function restoreStep(scope: string, step: VersionStep): Promise<VersionStep['rows'] | null> {
  const c = await conflictsFor(scope, step);
  if (c.length && !(await confirmOverwrite('Restore over newer changes?', describeConflicts(c)))) return null;
  return apply(step.batchId, 'restore', `Restored version from ${new Date(step.createdAt).toLocaleString()}`);
}
