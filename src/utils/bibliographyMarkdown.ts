import { supabase } from './supabase/client';

/**
 * Fetches a bibliography file's parsed markdown from EITHER:
 *   • a Cloudflare R2 (or any) public URL — when `pathOrUrl` is a full http(s) URL, or
 *   • the legacy Supabase Storage `bibliography` bucket — when it's a bucket-relative path.
 *
 * This enables per-row migration: set a row's `markdown_storage_path` to an R2 URL and it
 * fetches from R2; leave it as a bucket path (e.g. "Documents/Parsed/{sourceId}/{id}.md")
 * and it keeps downloading from Supabase exactly as before. No big-bang cutover needed.
 */
export async function fetchBibMarkdown(pathOrUrl: string): Promise<string> {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    const res = await fetch(pathOrUrl);
    if (!res.ok) throw new Error(`R2 markdown fetch failed: ${res.status} ${res.statusText}`);
    return res.text();
  }
  const { data, error } = await supabase.storage.from('bibliography').download(pathOrUrl);
  if (error || !data) throw new Error(error?.message ?? 'Markdown download failed');
  return data.text();
}
