import { supabase } from './supabase/client';

function resolveUploadContentType(file: File): string {
  const rawType = (file.type || '').trim();
  if (/\.html?$/i.test(file.name || '') || rawType.toLowerCase() === 'text/html') {
    return 'text/html; charset=utf-8';
  }
  return rawType || 'application/octet-stream';
}

/**
 * Uploads a file to Cloudflare R2 via a presigned PUT URL from the
 * r2-upload-url edge function. Returns the public URL of the uploaded object.
 *
 * @param file        The File to upload
 * @param folder      R2 key prefix, e.g. "Coursework/videos" or "Coursework/images"
 */
export async function uploadToR2(file: File, folder: string): Promise<string> {
  const contentType = resolveUploadContentType(file);
  let data: { uploadUrl: string; publicUrl: string };
  try {
    const res = await supabase.functions.invoke('r2-upload-url', {
      body: {
        folder,
        filename: file.name,
        contentType,
      },
    });
    if (res.error) throw new Error(`presign edge fn error: ${res.error.message ?? res.error}`);
    data = res.data as { uploadUrl: string; publicUrl: string };
  } catch (e: any) {
    throw new Error(`presign invoke failed: ${e?.message ?? e}`);
  }

  if (!data?.uploadUrl || !data?.publicUrl) {
    throw new Error(`presign returned no URL: ${JSON.stringify(data)}`);
  }
  const { uploadUrl, publicUrl } = data;

  let putResp: Response;
  try {
    putResp = await fetch(uploadUrl, {
      method: 'PUT',
      body: file,
      headers: { 'Content-Type': contentType },
    });
  } catch (e: any) {
    throw new Error(`R2 PUT fetch failed (likely CORS): ${e?.message ?? e}`);
  }

  if (!putResp.ok) throw new Error(`R2 PUT rejected: ${putResp.status} ${putResp.statusText}`);
  return publicUrl;
}

/**
 * Converts an R2 public URL into its bucket-relative object key.
 * e.g. "https://pub-xxx.r2.dev/Bibliography/Source/uuid-file.pdf"
 *   →  "Bibliography/Source/uuid-file.pdf"
 * Returns null for anything that isn't a parseable http(s) URL.
 */
export function r2UrlToKey(url: string): string | null {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return null;
  try {
    return decodeURIComponent(new URL(url).pathname.replace(/^\/+/, ''));
  } catch {
    return null;
  }
}

/**
 * Deletes objects from R2 via the r2-delete edge function.
 * Accepts either bucket-relative keys or full R2 public URLs (URLs are
 * converted to keys automatically). Non-R2 / empty values are ignored.
 * Best-effort: resolves even if some deletes fail, returning the summary.
 */
export async function deleteFromR2(
  keysOrUrls: (string | null | undefined)[],
): Promise<{ deleted: number; failed: { key: string; error: string }[] }> {
  const keys = Array.from(
    new Set(
      keysOrUrls
        .map((v) => (v && /^https?:\/\//i.test(v) ? r2UrlToKey(v) : v))
        .filter((k): k is string => !!k && k.trim().length > 0),
    ),
  );
  if (keys.length === 0) return { deleted: 0, failed: [] };

  const { data, error } = await supabase.functions.invoke('r2-delete', { body: { keys } });
  if (error) throw new Error(error.message ?? 'Failed to delete R2 objects');
  return data as { deleted: number; failed: { key: string; error: string }[] };
}
