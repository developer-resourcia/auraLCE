import { supabase } from './supabase/client';
import { uploadToR2 } from './r2Upload';

// Module-level deduplication so navigating between BibliographyPage,
// BibliographyAuthorPage, and EnginePage cannot fire concurrent Call 1
// invocations for the same entry_id while a LlamaCloud upload is in flight.
const inFlightEntryIds = new Set<string>();
const consecutiveFailures = new Map<string, number>();
const MAX_CONSECUTIVE_INVOKE_FAILURES = 2;

async function extractInvokeError(error: any, data: any): Promise<string> {
  if (data && typeof data === 'object' && typeof data.error === 'string' && data.error.trim()) {
    return data.error.trim();
  }
  if (!error) return 'Unknown parse function error.';
  const ctx: any = error?.context;
  if (ctx) {
    if (typeof ctx.json === 'function') {
      try {
        const parsed = await ctx.json();
        const msg = parsed?.error || parsed?.message;
        if (typeof msg === 'string' && msg.trim()) return msg.trim();
      } catch {
        // fall through to text()
      }
    }
    if (typeof ctx.text === 'function') {
      try {
        const txt = await ctx.text();
        if (typeof txt === 'string' && txt.trim()) return txt.trim().slice(0, 300);
      } catch {
        // ignore
      }
    }
  }
  return error?.message || String(error);
}

/**
 * Inserts a new `Aura_Bibliography` row (with automatic fallback if `created_by`
 * is absent on the table), uploads the file to Cloudflare R2, and transitions
 * the row to `parse_status = 'parsing'`.
 */
export async function insertAndUploadBibliographyFile(params: {
  sourceId: string;
  userId?: string | null;
  file: File;
}): Promise<{ ok: true; id: string; r2Url: string } | { ok: false; id?: string; error: string }> {
  const { sourceId, userId, file } = params;

  let insertRes = await supabase
    .from('Aura_Bibliography')
    .insert({
      source_id: sourceId,
      ...(userId ? { created_by: userId } : {}),
      title: file.name,
      parse_status: 'uploading',
    })
    .select('id')
    .single();

  // Fallback if `created_by` column does not exist on Aura_Bibliography
  if (insertRes.error && userId && /created_by/i.test(insertRes.error.message ?? '')) {
    insertRes = await supabase
      .from('Aura_Bibliography')
      .insert({
        source_id: sourceId,
        title: file.name,
        parse_status: 'uploading',
      })
      .select('id')
      .single();
  }

  if (insertRes.error || !insertRes.data) {
    return {
      ok: false,
      error: insertRes.error?.message ?? `Couldn't create database entry for "${file.name}".`,
    };
  }

  const rowId = insertRes.data.id as string;

  let r2Url: string;
  try {
    r2Url = await uploadToR2(file, 'Bibliography/Source');
  } catch (upErr: any) {
    const errMsg = upErr?.message ?? 'R2 upload failed';
    await supabase
      .from('Aura_Bibliography')
      .update({ parse_status: 'error', parse_error: errMsg })
      .eq('id', rowId);
    return { ok: false, id: rowId, error: errMsg };
  }

  const { error: updErr } = await supabase
    .from('Aura_Bibliography')
    .update({ file_storage_path: r2Url, parse_status: 'parsing', parse_error: null })
    .eq('id', rowId);

  if (updErr) {
    await supabase
      .from('Aura_Bibliography')
      .update({ parse_status: 'error', parse_error: updErr.message })
      .eq('id', rowId);
    return { ok: false, id: rowId, error: updErr.message };
  }

  consecutiveFailures.delete(rowId);
  return { ok: true, id: rowId, r2Url };
}

/**
 * Advances a single `parsing` bibliography entry by one step via the
 * `aura-parse-bibliography` edge function.
 *
 * - Deduplicates concurrent calls for the same `entryId` across pages.
 * - Surfaces edge-function boot / network / HTTP errors and marks the row as
 *   `parse_status = 'error'` after `MAX_CONSECUTIVE_INVOKE_FAILURES` so files
 *   never stay stuck in `'parsing'` indefinitely.
 */
export async function stepBibliographyParse(entryId: string): Promise<{
  status: 'parsing' | 'parsed' | 'done' | 'error' | 'skipped';
  error?: string;
}> {
  if (inFlightEntryIds.has(entryId)) {
    return { status: 'skipped' };
  }
  inFlightEntryIds.add(entryId);

  try {
    const { data, error } = await supabase.functions.invoke('aura-parse-bibliography', {
      body: { entry_id: entryId },
    });

    if (error || (data && typeof data === 'object' && (data as any).error)) {
      const msg = await extractInvokeError(error, data);
      // If the edge function explicitly returned { status: 'error', error: ... },
      // it already updated the DB row.
      if (data && typeof data === 'object' && (data as any).status === 'error') {
        consecutiveFailures.delete(entryId);
        return { status: 'error', error: msg };
      }

      const fails = (consecutiveFailures.get(entryId) ?? 0) + 1;
      consecutiveFailures.set(entryId, fails);

      if (fails >= MAX_CONSECUTIVE_INVOKE_FAILURES) {
        const finalError = `Parse service error: ${msg}`;
        await supabase
          .from('Aura_Bibliography')
          .update({ parse_status: 'error', parse_error: finalError })
          .eq('id', entryId);
        consecutiveFailures.delete(entryId);
        return { status: 'error', error: finalError };
      }

      return { status: 'parsing', error: msg };
    }

    consecutiveFailures.delete(entryId);
    const status = (data as any)?.status;
    if (status === 'parsed' || status === 'done' || status === 'error') {
      return { status, error: (data as any)?.error };
    }
    return { status: 'parsing' };
  } catch (err: any) {
    const msg = err?.message ?? String(err);
    const fails = (consecutiveFailures.get(entryId) ?? 0) + 1;
    consecutiveFailures.set(entryId, fails);

    if (fails >= MAX_CONSECUTIVE_INVOKE_FAILURES) {
      const finalError = `Parse service unreachable: ${msg}`;
      await supabase
        .from('Aura_Bibliography')
        .update({ parse_status: 'error', parse_error: finalError })
        .eq('id', entryId);
      consecutiveFailures.delete(entryId);
      return { status: 'error', error: finalError };
    }

    return { status: 'parsing', error: msg };
  } finally {
    inFlightEntryIds.delete(entryId);
  }
}

/**
 * Resets a failed or stuck `Aura_Bibliography` row so the step-wise poller
 * starts a fresh parse job from its existing `file_storage_path`.
 */
export async function retryBibliographyParse(
  entryId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: row, error: readErr } = await supabase
    .from('Aura_Bibliography')
    .select('id, file_storage_path')
    .eq('id', entryId)
    .single();

  if (readErr || !row) {
    return { ok: false, error: readErr?.message ?? 'File entry not found.' };
  }
  if (!row.file_storage_path) {
    return {
      ok: false,
      error: 'File was not uploaded to storage. Please remove this file and upload it again.',
    };
  }

  consecutiveFailures.delete(entryId);
  const { error: updErr } = await supabase
    .from('Aura_Bibliography')
    .update({ parse_job_id: null, parse_status: 'parsing', parse_error: null })
    .eq('id', entryId);

  if (updErr) {
    return { ok: false, error: updErr.message };
  }
  return { ok: true };
}
