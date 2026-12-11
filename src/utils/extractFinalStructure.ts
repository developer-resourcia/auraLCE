// Rebuilds Aura_Source.final_structure the same way BibliographyAuthorPage's
// Extract does: each heading with coordinates gets its content re-sliced from the
// file's markdown (or the teacher's saved highlight), plus live comment & images
// from Aura_Bibliography. Headings without coordinates keep their stored values.
import { supabase } from './supabase/client';
import { fetchBibMarkdown } from './bibliographyMarkdown';

type Obj = Record<string, any>;
export const parse = (raw: any): Obj => {
  if (!raw) return {};
  if (typeof raw === 'string') { try { return JSON.parse(raw); } catch { return {}; } }
  return raw;
};
export const normImages = (raw: any) => Array.isArray(raw)
  ? { content: raw.filter(Boolean), question: [] }
  : {
    content: Array.isArray(raw?.content) ? raw.content.filter(Boolean) : [],
    question: Array.isArray(raw?.question) ? raw.question.filter(Boolean) : [],
  };

export const sliceSection = (markdown: string, level: number, position: number) => {
  const lines = markdown.split('\n');
  const out: string[] = [];
  for (let i = position + 1; i < lines.length; i++) {
    const m = lines[i].match(/^(#{1,6})\s+(.+)$/);
    if (m && m[1].length <= level) break;
    out.push(lines[i]);
  }
  return out.join('\n').trim();
};

// Per-topic value keyed by topic id, falling back to topic title (ids can change across reloads),
// then to the header's single orphaned entry — one saved under a topic id that no longer exists
// in the outline. That is this topic's own entry from before its id changed, so a renamed topic
// keeps its content/comment/images, and a header shared with another live topic never borrows it.
export const lookup = (store: Obj, hk: string, topicId: string, topicTitle: string, pick: (v: any) => any, liveIds?: Set<string>, hit?: (key: string) => void) => {
  const perTopic = store[hk];
  if (!perTopic || typeof perTopic !== 'object') return undefined;
  const byId = topicId ? pick(perTopic[topicId]) : undefined;
  if (byId !== undefined) { hit?.(topicId); return byId; }
  if (topicTitle) for (const [k, v] of Object.entries(perTopic)) if (String((v as any)?.topicTitle ?? '').trim() === topicTitle.trim()) {
    const got = pick(v);
    if (got !== undefined) { hit?.(k); return got; }
  }
  if (!liveIds || (topicId && topicId in perTopic)) return undefined;
  const orphans = Object.keys(perTopic).filter((k) => !liveIds.has(k));
  if (orphans.length !== 1) return undefined;
  const got = pick(perTopic[orphans[0]]);
  if (got !== undefined) hit?.(orphans[0]);
  return got;
};

type BibliographyContentRow = {
  id: string;
  content?: unknown;
};

/**
 * Applies only explicit teacher-authored Bibliography content overrides.
 * Unlike Extract, this never falls back to raw markdown, so accepted Phase 4
 * content remains authoritative when no custom override exists.
 */
export function overlayBibliographyContentOverrides(
  structure: any[],
  rows: BibliographyContentRow[],
): any[] {
  const result = structuredClone(Array.isArray(structure) ? structure : []);
  const files = new Map(rows.map(row => [row.id, parse(row.content)]));
  const liveIds = new Set<string>();
  for (const unit of result) {
    for (const chapter of unit?.chapters ?? []) {
      for (const topic of chapter?.topics ?? []) {
        if (typeof topic?.id === 'string') liveIds.add(topic.id);
      }
    }
  }

  for (const unit of result) {
    for (const chapter of unit?.chapters ?? []) {
      for (const topic of chapter?.topics ?? []) {
        const topicId = String(topic?.id ?? '');
        const topicTitle = String(topic?.title ?? topic?.topic ?? '');
        for (const header of topic?.data ?? topic?.headings ?? []) {
          const coordinates = header?.coordinates;
          if (!coordinates || typeof coordinates.fileId !== 'string') continue;
          const store = files.get(coordinates.fileId);
          if (!store) continue;
          const key = `${coordinates.fileId}:${coordinates.position}`;
          const override = lookup(
            store,
            key,
            topicId,
            topicTitle,
            value =>
              typeof value?.content === 'string' && value.content.trim()
                ? value.content
                : undefined,
            liveIds,
          );
          if (override !== undefined) header.content = override;
        }
      }
    }
  }
  return result;
}

export function buildBibliographyHeaderContentUpdates(
  structure: any[],
  rows: BibliographyContentRow[],
): Array<{
  id: string;
  content: Record<string, Record<string, { topicTitle: string; content: string }>>;
}> {
  const units = Array.isArray(structure) ? structure : [];
  const liveTopicIds = new Set<string>();
  for (const unit of units) {
    for (const chapter of unit?.chapters ?? []) {
      for (const topic of chapter?.topics ?? []) {
        const topicId = typeof topic?.id === 'string' ? topic.id.trim() : '';
        if (topicId) liveTopicIds.add(topicId);
      }
    }
  }

  const stores = new Map<string, Obj>();
  const originalJson = new Map<string, string>();
  for (const row of rows) {
    if (!row || typeof row.id !== 'string') continue;
    const parsed = structuredClone(parse(row.content));
    stores.set(row.id, parsed);
    originalJson.set(row.id, JSON.stringify(parsed));
  }

  for (const unit of units) {
    for (const chapter of unit?.chapters ?? []) {
      for (const topic of chapter?.topics ?? []) {
        const topicId = typeof topic?.id === 'string' ? topic.id.trim() : '';
        const topicTitle = String(topic?.title ?? topic?.topic ?? '').trim();
        if (!topicId) continue;
        // Only sync topic headers (data / headings), never topic.segments.
        const headers = Array.isArray(topic?.data)
          ? topic.data
          : Array.isArray(topic?.headings)
            ? topic.headings
            : [];
        for (const header of headers) {
          const coordinates = header?.coordinates;
          const fileId =
            typeof coordinates?.fileId === 'string' ? coordinates.fileId.trim() : '';
          const position = coordinates?.position;
          if (
            !fileId ||
            fileId === 'textbook' ||
            fileId === 'synthesized' ||
            typeof position !== 'number' ||
            !Number.isInteger(position) ||
            position < 0
          ) {
            continue;
          }
          const store = stores.get(fileId);
          if (!store) continue;
          const refinedContent =
            typeof header?.content === 'string' ? header.content.trim() : '';
          if (!refinedContent) continue;
          const hk = `${fileId}:${position}`;
          const perTopic: Record<string, any> =
            store[hk] && typeof store[hk] === 'object' ? { ...store[hk] } : {};
          if (topicTitle) {
            for (const [existingTopicId, existingEntry] of Object.entries(perTopic)) {
              if (
                existingTopicId !== topicId &&
                !liveTopicIds.has(existingTopicId) &&
                String(existingEntry?.topicTitle ?? '').trim() === topicTitle
              ) {
                delete perTopic[existingTopicId];
              }
            }
          }
          perTopic[topicId] = {
            topicTitle,
            content: refinedContent,
          };
          store[hk] = perTopic;
        }
      }
    }
  }

  const updates: Array<{
    id: string;
    content: Record<string, Record<string, { topicTitle: string; content: string }>>;
  }> = [];
  for (const [fileId, store] of stores.entries()) {
    if (JSON.stringify(store) !== originalJson.get(fileId)) {
      updates.push({ id: fileId, content: store });
    }
  }
  return updates;
}

export async function syncApprovedOutlineHeaderContentToBibliography(
  structure: unknown,
  client: any = supabase,
): Promise<void> {
  if (!Array.isArray(structure) || !client?.from) return;
  const fileIds = new Set<string>();
  for (const unit of structure) {
    for (const chapter of unit?.chapters ?? []) {
      for (const topic of chapter?.topics ?? []) {
        const headers = Array.isArray(topic?.data)
          ? topic.data
          : Array.isArray(topic?.headings)
            ? topic.headings
            : [];
        for (const header of headers) {
          const fileId =
            typeof header?.coordinates?.fileId === 'string'
              ? header.coordinates.fileId.trim()
              : '';
          const position = header?.coordinates?.position;
          const refinedContent =
            typeof header?.content === 'string' ? header.content.trim() : '';
          if (
            fileId &&
            fileId !== 'textbook' &&
            fileId !== 'synthesized' &&
            typeof position === 'number' &&
            Number.isInteger(position) &&
            position >= 0 &&
            refinedContent
          ) {
            fileIds.add(fileId);
          }
        }
      }
    }
  }
  if (fileIds.size === 0) return;
  const { data, error } = await client
    .from('Aura_Bibliography')
    .select('id, content')
    .in('id', [...fileIds]);
  if (error || !Array.isArray(data)) {
    if (error) console.warn('[outline-bib-content-sync] read failed', error.message);
    return;
  }
  const updates = buildBibliographyHeaderContentUpdates(
    structure,
    data as BibliographyContentRow[],
  );
  const nowIso = new Date().toISOString();
  for (const update of updates) {
    const { error: writeError } = await client
      .from('Aura_Bibliography')
      .update({ content: update.content, updated_at: nowIso })
      .eq('id', update.id);
    if (writeError) {
      console.warn('[outline-bib-content-sync] write failed', update.id, writeError.message);
    }
  }
}

export async function applyBibliographyContentOverrides(
  _sourceId: string,
  structure: any[],
): Promise<any[]> {
  const fileIds = new Set<string>();
  for (const unit of structure) {
    for (const chapter of unit?.chapters ?? []) {
      for (const topic of chapter?.topics ?? []) {
        for (const header of topic?.data ?? topic?.headings ?? []) {
          const fileId = header?.coordinates?.fileId;
          if (typeof fileId === 'string' && fileId) fileIds.add(fileId);
        }
      }
    }
  }
  if (fileIds.size === 0) return structuredClone(structure);
  const { data, error } = await supabase
    .from('Aura_Bibliography')
    .select('id, content')
    .in('id', [...fileIds]);
  if (error) throw new Error(`Could not load custom Bibliography content: ${error.message}`);
  return overlayBibliographyContentOverrides(structure, (data ?? []) as BibliographyContentRow[]);
}

export async function extractFinalStructure(sourceId: string, structure: any[], opts: { healKeys?: boolean } = {}): Promise<any[]> {
  // Load by the file ids the outline references as well as by source, so headings pointing
  // at files outside this source row still resolve.
  const ids = new Set<string>();
  for (const u of structure) for (const c of u?.chapters ?? []) for (const t of c?.topics ?? []) for (const h of t?.data ?? t?.headings ?? []) {
    const id = h?.coordinates?.fileId ?? h?.fileId;
    if (typeof id === 'string') ids.add(id);
  }
  const cols = 'id, title, markdown_storage_path, comments, content, images';
  const { data: rows, error } = ids.size
    ? await supabase.from('Aura_Bibliography').select(cols).in('id', [...ids])
    : await supabase.from('Aura_Bibliography').select(cols).eq('source_id', sourceId);
  if (error) throw new Error(error.message);
  const files = new Map((rows ?? []).map((r: any) => [r.id, r]));
  const md = new Map<string, string>();
  const neededFileIds = new Set<string>();
  for (const u of structure) {
    for (const c of u?.chapters ?? []) {
      for (const t of c?.topics ?? []) {
        for (const h of t?.data ?? t?.headings ?? []) {
          const id = h?.coordinates?.fileId ?? (typeof h?.fileId === 'string' && typeof h?.position === 'number' ? h.fileId : null);
          if (typeof id === 'string') neededFileIds.add(id);
        }
      }
    }
  }
  await Promise.all(
    [...neededFileIds].map(async (fileId) => {
      const path = files.get(fileId)?.markdown_storage_path;
      const text = path ? await fetchBibMarkdown(path).catch(() => '') : '';
      md.set(fileId, text);
    }),
  );
  const markdownFor = async (fileId: string) => {
    if (md.has(fileId)) return md.get(fileId)!;
    const path = files.get(fileId)?.markdown_storage_path;
    const text = path ? await fetchBibMarkdown(path).catch(() => '') : '';
    md.set(fileId, text);
    return text;
  };

  // Parsed per-topic stores, kept so entries found by title (or as an orphan) can be re-keyed.
  type Col = 'content' | 'comments' | 'images';
  const stores = new Map<string, Obj>();
  const storeOf = (fileId: string, col: Col) => {
    const k = `${fileId}|${col}`;
    if (!stores.has(k)) stores.set(k, parse(files.get(fileId)?.[col]));
    return stores.get(k)!;
  };
  const rekeys: { fileId: string; col: Col; hk: string; from: string; to: string; title: string }[] = [];

  const liveIds = new Set<string>();
  for (const u of structure) for (const c of u?.chapters ?? []) for (const t of c?.topics ?? []) if (typeof t?.id === 'string') liveIds.add(t.id);

  const out: any[] = [];
  for (const u of structure) {
    const chapters: any[] = [];
    for (const c of u?.chapters ?? []) {
      const topics: any[] = [];
      for (const t of c?.topics ?? []) {
        const tid = t?.id ?? '';
        const ttitle = t?.title ?? '';
        const heads: any[] = (t?.data ?? t?.headings ?? []).slice();
        const coords = (h: any) => h?.coordinates ?? (typeof h?.fileId === 'string' && typeof h?.position === 'number'
          ? { fileId: h.fileId, position: h.position, level: h.level, text: h.text } : null);
        heads.sort((a, b) => {
          const ca = coords(a), cb = coords(b);
          if (!ca || !cb) return 0;
          return ca.fileId === cb.fileId
            ? ca.position - cb.position
            : String(files.get(ca.fileId)?.title ?? '').localeCompare(String(files.get(cb.fileId)?.title ?? ''));
        });
        const data: any[] = [];
        for (const h of heads) {
          const co = coords(h);
          if (!co) {
            data.push({ coordinates: h?.coordinates ?? null, comment: h?.comment ?? null, content: h?.content ?? '', images: normImages(h?.images) });
            continue;
          }
          const f = files.get(co.fileId);
          const hk = `${co.fileId}:${co.position}`;
          const track = (col: Col) => (from: string) => { if (tid) rekeys.push({ fileId: co.fileId, col, hk, from, to: tid, title: ttitle }); };
          const override = lookup(storeOf(co.fileId, 'content'), hk, tid, ttitle, (v) => (typeof v?.content === 'string' && v.content.trim() ? v.content : undefined), liveIds, track('content'));
          const text = await markdownFor(co.fileId);
          const content = override ?? (text ? sliceSection(text, co.level, co.position) : (h?.content ?? ''));
          const comment = lookup(storeOf(co.fileId, 'comments'), hk, tid, ttitle, (v) => v?.comment, liveIds, track('comments')) ?? null;
          const imgStore = storeOf(co.fileId, 'images');
          const hasImgs = (v: any) => { const n = normImages(v?.images); return n.content.length || n.question.length ? n : undefined; };
          // Per header and per topic: topic id, then topic title — never another topic's images.
          const images = lookup(imgStore, hk, tid, ttitle, hasImgs, liveIds, track('images')) ?? { content: [], question: [] };
          data.push({ coordinates: co, comment, content, images: normImages(images) });
        }
        // Segments and node ids aren't extracted from files — keep them as stored.
        topics.push({ id: t?.id, title: ttitle, data, ...(Array.isArray(t?.segments) ? { segments: t.segments } : {}) });
      }
      chapters.push({
        ...(c?.id ? { id: c.id } : {}),
        chapter: c?.chapter,
        ...(typeof c?.description === 'string' ? { description: c.description } : {}),
        ...(Array.isArray(c?.objectives) ? { objectives: c.objectives } : {}),
        ...(Array.isArray(c?.prerequisites) ? { prerequisites: c.prerequisites } : {}),
        topics,
      });
    }
    out.push({
      ...(u?.id ? { id: u.id } : {}),
      ...(u?.domain_id ? { domain_id: u.domain_id } : {}),
      ...(u?.unit_id ? { unit_id: u.unit_id } : {}),
      ...(u?.workflow_key ? { workflow_key: u.workflow_key } : {}),
      unit: u?.unit,
      chapters,
    });
  }
  if (opts.healKeys) await healKeys(rekeys, storeOf, files, liveIds);
  return out;
}

// Entries Extract found by title or as an orphan are moved to the topic's current id (with its
// current title), so a later rename still finds them by id. Never takes an entry saved under
// another live topic's id, and never overwrites one already under this topic's id.
async function healKeys(
  rekeys: { fileId: string; col: 'content' | 'comments' | 'images'; hk: string; from: string; to: string; title: string }[],
  storeOf: (fileId: string, col: 'content' | 'comments' | 'images') => Obj,
  files: Map<string, any>,
  liveIds: Set<string>,
) {
  const dirty = new Set<string>();
  for (const r of rekeys) {
    const perTopic = storeOf(r.fileId, r.col)[r.hk];
    if (!perTopic || typeof perTopic !== 'object' || !perTopic[r.from]) continue;
    if (r.from === r.to) {
      if (perTopic[r.to].topicTitle !== r.title) { perTopic[r.to] = { ...perTopic[r.to], topicTitle: r.title }; dirty.add(`${r.fileId}|${r.col}`); }
      continue;
    }
    if (liveIds.has(r.from) || perTopic[r.to]) continue;
    perTopic[r.to] = { ...perTopic[r.from], topicTitle: r.title };
    delete perTopic[r.from];
    dirty.add(`${r.fileId}|${r.col}`);
  }
  const byFile = new Map<string, Record<string, any>>();
  for (const k of dirty) {
    const [fileId, col] = k.split('|') as [string, 'content' | 'comments' | 'images'];
    const raw = files.get(fileId)?.[col];
    const patch = byFile.get(fileId) ?? {};
    patch[col] = typeof raw === 'string' ? JSON.stringify(storeOf(fileId, col)) : storeOf(fileId, col);
    byFile.set(fileId, patch);
  }
  for (const [fileId, patch] of byFile) {
    const { error } = await supabase.from('Aura_Bibliography').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', fileId);
    if (error) console.warn('[extract] re-key failed', fileId, error.message);
  }
}
