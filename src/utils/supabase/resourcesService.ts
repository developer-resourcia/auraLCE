import { supabase } from './client';
import { stripKeysDeep } from '../../app/components/engine/cartridgeOrder';
import { toStrictResource } from '../resourceSchema';

export type ResourceType = 'COURSEBOOK' | 'TEXTBOOK' | 'SLIDES';

/**
 * For each chapter in the subject, ensures a Published_Resources row exists
 * with "Draft" status so the chapter appears with a publish badge in the library.
 * Does NOT touch the Resources table — actual documents are added by teachers.
 */
export async function syncChaptersToResources(subjectId: string): Promise<{
  success: boolean;
  created: number;
  error?: string;
}> {
  console.group(`[resourcesService] syncChaptersToResources(subjectId=${subjectId})`);
  try {
    console.log('[resourcesService] STEP 1 — querying Aura_Chapters with Units:Aura_Units!inner(subject_id), filter Units.subject_id =', subjectId);
    const { data: chapters, error: chaptersError } = await supabase
      .from('Aura_Chapters')
      .select('id, Units:Aura_Units!inner(subject_id)')
      .eq('Aura_Units.subject_id', subjectId)
      .is('archived_at', null);

    console.log('[resourcesService] STEP 1 raw response — data:', chapters, '| error:', chaptersError);

    if (chaptersError) {
      console.error('[resourcesService] STEP 1 FAILED — chaptersError:', JSON.stringify(chaptersError, null, 2));
      console.groupEnd();
      return { success: false, created: 0, error: chaptersError.message };
    }
    if (!chapters || chapters.length === 0) {
      console.log('[resourcesService] STEP 1 — no chapters found');
      console.groupEnd();
      return { success: true, created: 0 };
    }
    console.log(`[resourcesService] STEP 1 — found ${chapters.length} chapters:`, chapters.map(c => c.id));

    const chapterIds = chapters.map(c => c.id);

    // Find which chapters already have a Published_Resources row
    console.log('[resourcesService] STEP 2 — querying Published_Resources for chapterIds:', chapterIds);
    const { data: existing, error: existErr } = await supabase
      .from('Published_Resources')
      .select('chapter_id')
      .in('chapter_id', chapterIds);
    console.log('[resourcesService] STEP 2 response — data:', existing, '| error:', existErr);
    if (existErr) {
      console.error('[resourcesService] STEP 2 FAILED:', JSON.stringify(existErr, null, 2));
      console.groupEnd();
      return { success: false, created: 0, error: existErr.message };
    }

    const existingIds = new Set((existing || []).map(r => r.chapter_id));
    const missing = chapterIds.filter(id => !existingIds.has(id));
    console.log('[resourcesService] STEP 3 — missing Published_Resources rows:', missing);
    if (missing.length === 0) {
      console.log('[resourcesService] STEP 3 — nothing to insert');
      console.groupEnd();
      return { success: true, created: 0 };
    }

    console.log('[resourcesService] STEP 4 — inserting Draft rows for:', missing);
    const { error: insErr } = await supabase
      .from('Published_Resources')
      .insert(missing.map(chapter_id => ({ chapter_id, status: 'Draft' })));
    console.log('[resourcesService] STEP 4 insert error:', insErr);
    if (insErr) {
      console.error('[resourcesService] STEP 4 FAILED:', JSON.stringify(insErr, null, 2));
      console.groupEnd();
      return { success: false, created: 0, error: insErr.message };
    }

    console.log(`[resourcesService] ✅ created ${missing.length} Published_Resources Draft rows`);
    console.groupEnd();
    return { success: true, created: missing.length };
  } catch (error: any) {
    console.error('[resourcesService] UNEXPECTED ERROR:', error);
    console.groupEnd();
    return { success: false, created: 0, error: error.message };
  }
}

export interface Resource {
  id: string;
  chapter_id: string;
  title: string;
  description: string | null;
  content: unknown;
  type: ResourceType;
  order_index: number;
}

const URL_RE = /https?:\/\/[^\s"'<>)\]]+/i;

/**
 * Pulls a usable URL out of the `content` jsonb field.
 * Accepts: a bare string (URL or text with a URL in it),
 * or an object with a common url-ish key (url, href, src, link),
 * or the first string value inside the object that looks like a URL.
 */
export function extractUrl(content: unknown): string {
  if (content == null) return '';
  if (typeof content === 'string') {
    const m = content.match(URL_RE);
    return m ? m[0] : content.trim();
  }
  if (typeof content === 'object') {
    const obj = content as Record<string, unknown>;
    for (const key of ['url', 'href', 'src', 'link']) {
      const v = obj[key];
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
    for (const v of Object.values(obj)) {
      if (typeof v === 'string') {
        const m = v.match(URL_RE);
        if (m) return m[0];
      }
    }
  }
  return '';
}

/** Renders the stored `content` back into editor text. */
export function contentToText(content: unknown): string {
  if (content == null) return '';
  if (typeof content === 'string') return content;
  try { return JSON.stringify(content, null, 2); } catch { return ''; }
}

/** Converts the editor text back into a jsonb-storable value. */
export function textToContent(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try { return JSON.parse(trimmed); } catch { /* fall through */ }
  }
  return trimmed;
}

export async function getResourcesByChapter(chapterId: string): Promise<Resource[]> {
  const { data, error } = await supabase
    .from('Aura_Resources')
    .select('id, chapter_id, title, description, content, type, order_index')
    .eq('chapter_id', chapterId)
    .order('order_index', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }
  return (data || []) as Resource[];
}

export async function upsertResources(
  chapterId: string,
  resources: { id: string; title: string; description: string | null; content: unknown; type: ResourceType; order_index: number }[]
): Promise<{ success: boolean; error?: string }> {
  try {
    if (new Set(resources.map(resource => resource.id)).size !== resources.length) return { success: false, error: 'Resource ids must be unique. Resolve duplicate entries before saving.' };
    resources = resources.map(resource => ({ ...resource, content: toStrictResource(resource.content) }));
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
  // Delete rows that are no longer in the editor
  const { data: existing, error: fetchErr } = await supabase
    .from('Aura_Resources')
    .select('id')
    .eq('chapter_id', chapterId);
  if (fetchErr) return { success: false, error: fetchErr.message };

  const keepIds = new Set(resources.map(r => r.id));
  const toDelete = (existing || []).map(r => r.id).filter((id: string) => !keepIds.has(id));
  if (resources.length > 0) {
    const rows = resources.map(r => ({ ...r, chapter_id: chapterId, content: stripKeysDeep(r.content, ['alt']) }));
    const { error: upErr } = await supabase.from('Aura_Resources').upsert(rows, { onConflict: 'id' });
    if (upErr) return { success: false, error: upErr.message };
  }

  if (toDelete.length > 0) {
    const { error: delErr } = await supabase.from('Aura_Resources').delete().in('id', toDelete);
    if (delErr) return { success: false, error: delErr.message };
  }

  return { success: true };
}

export async function getPublishedResourceStatus(chapterId: string): Promise<{
  status: 'Published' | 'Scheduled' | 'Draft' | 'Unpublished';
  published_date?: string | null;
  scheduled_date?: string | null;
} | null> {
  const { data, error } = await supabase
    .from('Published_Resources')
    .select('status, published_date, scheduled_date')
    .eq('chapter_id', chapterId)
    .maybeSingle();
  if (error) {
    console.error('Error fetching published resource status:', error);
    return null;
  }
  return data as any;
}

export async function updatePublishedResourceStatus(
  chapterId: string,
  status: 'Published' | 'Scheduled' | 'Draft' | 'Unpublished',
  scheduledDate?: string,
): Promise<{ success: boolean; error?: string }> {
  const updates: any = {
    status,
    published_date: status === 'Published' ? new Date().toISOString() : null,
    scheduled_date: status === 'Scheduled' && scheduledDate ? scheduledDate : null,
  };

  const { data: existing } = await supabase
    .from('Published_Resources')
    .select('id')
    .eq('chapter_id', chapterId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from('Published_Resources')
      .update(updates)
      .eq('chapter_id', chapterId);
    if (error) return { success: false, error: error.message };
  } else {
    const { error } = await supabase
      .from('Published_Resources')
      .insert({ chapter_id: chapterId, ...updates });
    if (error) return { success: false, error: error.message };
  }
  return { success: true };
}
