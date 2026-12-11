import { supabase } from './supabase/client';
import { deleteFromR2 } from './r2Upload';

const R2_URL_RE = /https?:\/\/[^\s"'\\]+\.r2\.dev\/[^\s"'\\]+/gi;
const isUrl = (v: string) => /^https?:\/\//i.test(v);

/**
 * Deletes one Aura_Bibliography file and everything it owns in storage:
 *   • R2: the source document, parsed markdown, and any r2.dev URLs inside `images`
 *   • Supabase `bibliography` bucket: legacy (non-URL) file / markdown paths
 *
 * Storage is cleaned FIRST. If any object fails to delete, the row is kept so the
 * references aren't lost and the user can retry — nothing is orphaned silently.
 */
export async function deleteBibliographyFile(
  fileId: string,
): Promise<{ ok: true } | { ok: false; error: string; failed: string[] }> {
  const { data: row, error: readErr } = await supabase
    .from('Aura_Bibliography')
    .select('file_storage_path, markdown_storage_path, images')
    .eq('id', fileId)
    .single();
  if (readErr || !row) return { ok: false, error: readErr?.message ?? 'File not found.', failed: [] };

  const r2: string[] = [];
  const legacy: string[] = [];
  for (const p of [row.file_storage_path, row.markdown_storage_path]) {
    if (!p) continue;
    (isUrl(p) ? r2 : legacy).push(p);
  }
  if (row.images != null) {
    const blob = typeof row.images === 'string' ? row.images : JSON.stringify(row.images);
    r2.push(...(blob.match(R2_URL_RE) ?? []));
  }

  const failed: string[] = [];
  if (r2.length) {
    try {
      const res = await deleteFromR2(r2);
      failed.push(...(res?.failed ?? []).map((f) => f.key));
    } catch (e: any) {
      return { ok: false, error: `Storage cleanup failed: ${e?.message ?? e}`, failed: r2 };
    }
  }
  if (legacy.length) {
    const { error } = await supabase.storage.from('bibliography').remove(legacy);
    if (error) failed.push(...legacy);
  }
  if (failed.length) {
    return {
      ok: false,
      error: `Couldn't remove ${failed.length} file${failed.length === 1 ? '' : 's'} from storage, so nothing was deleted.`,
      failed,
    };
  }

  const { error: delErr } = await supabase.from('Aura_Bibliography').delete().eq('id', fileId);
  if (delErr) return { ok: false, error: delErr.message, failed: [] };
  return { ok: true };
}
