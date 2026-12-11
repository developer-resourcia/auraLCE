import React, { useState, useRef, useEffect } from 'react';
import {
  Plus,
  Trash2,
  ListTree,
  Search,
  X,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Hash,
  Check,
  Copy,
} from 'lucide-react';
import { newDraftChapter, newDraftHeader, newDraftSegment, newDraftTopic, newDraftUnit, outlineId } from '../../../utils/outlineSchema';
import { supabase, logSbError } from '../../../utils/supabase/client';
import { extractFinalStructure } from '../../../utils/extractFinalStructure';
import { engineHeaderHeight } from '../../../utils/engineScroll';
import { normalizeLooseAuraMessageBubbleText } from '../../../utils/OutlinePrompts/Framework/shared';
import { FoldMenu, scrollToEl, type JsonPath } from './jsonView';

// One Aura_Bibliography row from the subject's Library source.
export interface LibraryFile {
  id: string;
  title: string | null;
  file_storage_path: string | null;
  markdown_storage_path: string | null;
  heading_index: { level: number; text: string; position: number }[] | null;
  miscellaneous: string[] | null;
  parse_status?: string | null;
}
export type DocKind = 'source' | 'marked';
export interface MarkedBlock { id: string; level: number; text: string; content: string }

export const LIBRARY_SELECT =
  'id, files:Aura_Bibliography(id, title, file_storage_path, markdown_storage_path, heading_index, miscellaneous, parse_status, created_at)';
export const flattenLibrary = (data: any[] | null) =>
  (data ?? [])
    .flatMap((s) => s.files ?? [])
    .sort((a: any, b: any) => String(a.created_at).localeCompare(String(b.created_at))) as LibraryFile[];

export interface OutlineImages { content: string[]; question: string[] }
export interface OutlineHeading { id: string; title: string; level: number | null; content: string; comment: string; images: OutlineImages }
export interface LiveBibEntry { content: string; comment: string; images: OutlineImages; contentMismatch: boolean; commentMismatch: boolean; imagesMismatch: boolean }
export const toImages = (raw: any): OutlineImages => Array.isArray(raw)
  ? { content: raw.filter(Boolean), question: [] }
  : { content: Array.isArray(raw?.content) ? raw.content.filter(Boolean) : [], question: Array.isArray(raw?.question) ? raw.question.filter(Boolean) : [] };

export interface OutlineSegment { id: string; title: string; content: string; comment: string; images: OutlineImages }
export interface OutlineTopic { id: string; title: string; headings: OutlineHeading[]; segments: OutlineSegment[] }
export interface OutlineChapter { id?: string; title: string; description: string; objectives: string[]; prerequisites: string[]; topics: OutlineTopic[] }
export interface OutlineUnit { title: string; chapters: OutlineChapter[] }

export const normalizeOutline = (raw: unknown): OutlineUnit[] =>
  (Array.isArray(raw) ? raw : []).map((u: any) => ({
    title: u?.unit ?? u?.title ?? '',
    chapters: (u?.chapters ?? []).map((c: any) => ({
      ...(typeof c?.id === 'string' && c.id ? { id: c.id } : {}),
      title: c?.chapter ?? c?.title ?? '',
      description: typeof c?.description === 'string' ? c.description : '',
      objectives: Array.isArray(c?.objectives) ? c.objectives.filter((x: any) => typeof x === 'string') : [],
      prerequisites: Array.isArray(c?.prerequisites) ? c.prerequisites.filter((x: any) => typeof x === 'string') : [],
      topics: (c?.topics ?? []).map((t: any, ti: number) => ({
        id: t?.id ?? String(ti),
        title: t?.title ?? '',
        headings: (t?.data ?? t?.headings ?? []).map((h: any) => {
          const co = h?.coordinates ?? (typeof h?.fileId === 'string' ? h : null);
          return {
            id: co ? `${co.fileId}:${co.position}` : h?.id ?? '',
            title: co?.text ?? h?.text ?? h?.title ?? '',
            level: co?.level ?? h?.level ?? null,
            content: typeof h?.content === 'string' ? h.content : '',
            comment: typeof h?.comment === 'string' ? h.comment : h?.comment?.comment ?? '',
            images: toImages(h?.images),
          };
        }),
        segments: (Array.isArray(t?.segments) ? t.segments : []).map((g: any) => ({
          id: typeof g?.id === 'string' ? g.id : '',
          title: typeof g?.title === 'string' ? g.title : '',
          content: typeof g?.content === 'string' ? g.content : '',
          comment: typeof g?.comment === 'string' ? g.comment : '',
          images: toImages(g?.images),
        })),
      })),
    })),
  }));

export const outlineFileIds = (structure: any[]) => {
  const ids: string[] = [];
  for (const u of structure) for (const c of u?.chapters ?? []) for (const t of c?.topics ?? []) for (const h of t?.data ?? t?.headings ?? []) {
    const id = h?.coordinates?.fileId ?? h?.fileId;
    if (typeof id === 'string') ids.push(id);
  }
  return ids;
};

export const withLiveImages = async (sourceId: string, structure: unknown) => {
  if (!Array.isArray(structure)) return structure;
  const ids = [...new Set(outlineFileIds(structure))];
  const { data, error } = ids.length
    ? await supabase.from('Aura_Bibliography').select('id, images').in('id', ids)
    : await supabase.from('Aura_Bibliography').select('id, images').eq('source_id', sourceId);
  if (logSbError('EnginePage:outline-images', error)) return structure;
  const byFile = new Map<string, Record<string, any>>();
  for (const f of (data ?? []) as any[]) {
    const raw = f.images;
    byFile.set(f.id, typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return {}; } })() : raw ?? {});
  }
  const next = structuredClone(structure) as any[];
  const liveIds = new Set<string>();
  for (const u of next) for (const c of u?.chapters ?? []) for (const t of c?.topics ?? []) if (typeof t?.id === 'string') liveIds.add(t.id);
  for (const u of next) for (const c of u?.chapters ?? []) for (const t of c?.topics ?? []) {
    for (const h of t?.data ?? t?.headings ?? []) {
      const co = h?.coordinates ?? (typeof h?.fileId === 'string' ? h : null);
      if (!co) continue;
      const perTopic = byFile.get(co.fileId)?.[`${co.fileId}:${co.position}`];
      if (!perTopic || typeof perTopic !== 'object') { h.images = { content: [], question: [] }; continue; }
      const has = (v: any) => { const n = toImages(v?.images); return n.content.length + n.question.length > 0 ? n : null; };
      const hit = (t?.id && has(perTopic[t.id]))
        || Object.values(perTopic).filter((v: any) => t?.title && String(v?.topicTitle ?? '').trim() === String(t.title).trim()).map(has).find(Boolean)
        || (() => { if (t?.id && t.id in perTopic) return null; const o = Object.keys(perTopic).filter((k) => !liveIds.has(k)); return o.length === 1 ? has(perTopic[o[0]]) : null; })();
      h.images = hit || { content: [], question: [] };
    }
  }
  return next;
};

export const fetchLiveBibData = async (sourceId: string, stored: unknown): Promise<Map<string, LiveBibEntry>> => {
  const map = new Map<string, LiveBibEntry>();
  if (!Array.isArray(stored)) return map;
  let live: OutlineUnit[];
  try { live = normalizeOutline(await extractFinalStructure(sourceId, stored)); }
  catch (e) { console.error('EnginePage:live-bib', e); return map; }
  const storedUnits = normalizeOutline(stored);
  const storedBy = new Map<string, OutlineHeading>();
  for (const u of storedUnits) for (const c of u.chapters) for (const t of c.topics) for (const h of t.headings) if (h.id) storedBy.set(`${h.id}:${t.id}`, h);
  const norm = (v: string) => v.replace(/\r\n/g, '\n').trim();
  for (const u of live) for (const c of u.chapters) for (const t of c.topics) for (const h of t.headings) {
    if (!h.id) continue;
    const key = `${h.id}:${t.id}`;
    const s = storedBy.get(key);
    map.set(key, {
      content: h.content, comment: h.comment, images: h.images,
      contentMismatch: !!s && norm(h.content) !== norm(s.content),
      commentMismatch: !!s && norm(h.comment) !== norm(s.comment),
      imagesMismatch: !!s && JSON.stringify(h.images) !== JSON.stringify(s.images),
    });
  }
  return map;
};

export const outlineCounts = (units: OutlineUnit[]) => {
  const chapters = units.flatMap((u) => u.chapters);
  const topics = chapters.flatMap((c) => c.topics);
  return { units: units.length, chapters: chapters.length, topics: topics.length, headings: topics.reduce((n, t) => n + t.headings.length, 0) };
};

export const draftId = (item: any, fallback: string): string => (typeof item?.id === 'string' && item.id ? item.id : fallback);

export const toEditableOutline = (units: OutlineUnit[], raw?: unknown) =>
  units.map((u, ui) => ({
    unit: u.title,
    id: draftId((raw as any)?.[ui], `~${ui}`),
    chapters: u.chapters.map((c, ci) => ({
      chapter: c.title,
      id: draftId((raw as any)?.[ui]?.chapters?.[ci], `~${ui}.${ci}`),
      description: c.description ?? '',
      objectives: c.objectives?.length ? [...c.objectives] : [''],
      prerequisites: c.prerequisites?.length ? [...c.prerequisites] : [''],
      topics: c.topics.map((t, ti) => ({
        topic: t.title,
        id: draftId((raw as any)?.[ui]?.chapters?.[ci]?.topics?.[ti], `~${ui}.${ci}.${ti}`),
        headers: t.headings.length ? t.headings.map((h) => ({ id: h.id, title: h.title, content: h.content, comment: h.comment, images: h.images })) : [newDraftHeader()],
        segments: t.segments.map((g) => ({ ...g, id: g.id || outlineId() })),
      })),
    })),
  }));

export const EDITABLE_AT: Record<number, string[]> = { 2: ['unit'], 4: ['chapter', 'description'], 6: ['topic'], 8: ['content', 'comment'] };
export const firstDuplicate = (titles: string[], what: string) => {
  const seen = new Set<string>();
  for (const t of titles) {
    const k = String(t ?? '').trim();
    if (!k) continue;
    if (seen.has(k)) return `two of the same ${what}: “${k}”`;
    seen.add(k);
  }
  return null;
};

export const isEditablePath = (p: JsonPath) => !!EDITABLE_AT[p.length]?.includes(String(p[p.length - 1]))
  || (p.length === 5 && p[1] === 'chapters' && (p[3] === 'objectives' || p[3] === 'prerequisites') && typeof p[4] === 'number')
  || (p.length === 8 && (p[5] === 'segments' || p[5] === 'headers') && p[7] === 'title');

export const spliceFree = <T,>(root: T, path: JsonPath, url: string): T => {
  const next: any = structuredClone(root);
  const list = path.reduce((n: any, k) => (n == null ? n : n[k]), next);
  if (Array.isArray(list)) { const i = list.indexOf(url); if (i >= 0) list.splice(i, 1); }
  return next;
};

export const outlineNewItem = (listPath: JsonPath) => listPath.length === 0 ? newDraftUnit()
  : listPath.length === 2 && listPath[1] === 'chapters' ? newDraftChapter()
  : listPath.length === 4 && listPath[3] === 'topics' ? newDraftTopic()
  : listPath.length === 4 && (listPath[3] === 'objectives' || listPath[3] === 'prerequisites') ? ''
  : listPath.length !== 6 ? undefined
  : listPath[5] === 'segments' ? newDraftSegment()
  : listPath[5] === 'headers' ? newDraftHeader()
  : undefined;

export const headIdOf = (h: any) => {
  const co = h?.coordinates ?? (typeof h?.fileId === 'string' ? h : null);
  return co ? `${co.fileId}:${co.position}` : '';
};

export interface LibHead { id: string; fileId: string; fileTitle: string; text: string; level: number; position: number }

export const RESOURCE_TYPE_TONE: Record<string, string> = { coursebook: 'text-sky-300', textbook: 'text-emerald-300', slides: 'text-amber-300' };
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const TASK_OPTIONS = [
  { id: 'add', label: 'Add New Source', desc: 'Upload a book to this library', icon: Plus },
  { id: 'delete', label: 'Delete Source', desc: 'Remove a book and its parsed content', icon: Trash2 },
];

/** Creation time (epoch ms) embedded in chat message ids such as `u-1712345678901`. */
export const msgTimestamp = (id: string): number | null => {
  const n = Number(id.match(/\d{12,}/)?.[0]);
  return n || null;
};

export const msgTime = (id: string) => {
  const n = msgTimestamp(id);
  return n ? new Date(n).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null;
};

export const fileLabel = (f: LibraryFile) =>
  f.title || decodeURIComponent((f.file_storage_path || '').split('/').pop() || 'Untitled');
export const isSourceDoc = (f: LibraryFile) => !!f.file_storage_path;
export const isMarkedDoc = (f: LibraryFile) => !!f.markdown_storage_path && (f.heading_index?.length ?? 0) > 0;

export const sliceSection = (markdown: string, level: number, position: number): string => {
  const lines = markdown.split('\n');
  const out: string[] = [];
  for (let i = position + 1; i < lines.length; i++) {
    const m = lines[i].match(/^(#{1,6})\s+(.+)$/);
    if (m && m[1].length <= level) break;
    out.push(lines[i]);
  }
  return out.join('\n').trim();
};

export const renderChatInline = (text: string) => {
  if (!text) return null;
  const tokenRegex =
    /(\*\*\*[^*\n]+\*\*\*|(?<![A-Za-z0-9])___[^_\s](?:[^_\n]*[^_\s])?___(?![A-Za-z0-9])|\*\*[^*\n]+\*\*|(?<![A-Za-z0-9])__[^_\s](?:[^_\n]*[^_\s])?__(?![A-Za-z0-9])|\*[^*\s](?:[^*\n]*[^*\s])?\*|(?<![A-Za-z0-9])_[^_\s](?:[^_\n]*[^_\s])?_(?![A-Za-z0-9])|~~[^~\n]+~~|`[^`\n]+`|\[[^\]]+\]\([^)]+\))/g;
  const parts = text.split(tokenRegex);
  return parts.map((part, i) => {
    if (!part) return null;
    if (
      (part.startsWith('***') && part.endsWith('***') && part.length > 6) ||
      (part.startsWith('___') && part.endsWith('___') && part.length > 6)
    ) {
      return (
        <strong key={i} className="font-semibold italic text-slate-50">
          {renderChatInline(part.slice(3, -3))}
        </strong>
      );
    }
    if (
      (part.startsWith('**') && part.endsWith('**') && part.length > 4) ||
      (part.startsWith('__') && part.endsWith('__') && part.length > 4)
    ) {
      return (
        <strong key={i} className="font-semibold text-slate-50">
          {renderChatInline(part.slice(2, -2))}
        </strong>
      );
    }
    if (
      (part.startsWith('*') && part.endsWith('*') && part.length > 2) ||
      (part.startsWith('_') && part.endsWith('_') && part.length > 2)
    ) {
      return (
        <em key={i} className="italic text-slate-100">
          {renderChatInline(part.slice(1, -1))}
        </em>
      );
    }
    if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) {
      return (
        <del key={i} className="line-through opacity-75">
          {renderChatInline(part.slice(2, -2))}
        </del>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={i}
          className="rounded border border-white/[0.1] bg-white/[0.08] px-1.5 py-0.5 font-mono text-[12px] text-cyan-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={i}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-cyan-300 underline decoration-cyan-400/50 underline-offset-2 hover:text-cyan-200"
        >
          {renderChatInline(linkMatch[1])}
        </a>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
};

export const ChatText = ({ text, tone = 'assistant' }: { text: string; tone?: 'assistant' | 'user' }) => {
  const user = tone === 'user';
  const normalizedText = (user ? String(text ?? '') : normalizeLooseAuraMessageBubbleText(text))
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const lines = normalizedText ? normalizedText.split('\n') : [];
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let prevWasBlank = false;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      if (!prevWasBlank && blocks.length > 0) {
        blocks.push(<div key={`sp-${i}`} className="h-1" />);
      }
      prevWasBlank = true;
      i++;
      continue;
    }
    prevWasBlank = false;

    // Fenced code blocks ```lang ... ```
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // skip closing ```
      blocks.push(
        <div
          key={`code-${i}`}
          className="my-1 overflow-x-auto rounded-lg border border-white/[0.1] bg-black/45 px-2.5 py-2 font-mono text-[11.5px] leading-snug text-slate-200"
        >
          {lang && (
            <div className="mb-1 border-b border-white/[0.06] pb-1 text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
              {lang}
            </div>
          )}
          <pre className="whitespace-pre-wrap break-words">{codeLines.join('\n').trim()}</pre>
        </div>,
      );
      continue;
    }

    // Markdown table
    if (isTableLine(trimmed)) {
      const tableLines: string[] = [];
      while (i < lines.length && isTableLine(lines[i].trim())) {
        tableLines.push(lines[i]);
        i++;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="my-1.5">
          <MdTable lines={tableLines} />
        </div>,
      );
      continue;
    }

    // Horizontal rule --- or ***
    if (/^(---|\*\*\*|___)\s*$/.test(trimmed)) {
      blocks.push(
        <hr
          key={`hr-${i}`}
          className={`my-2 border-0 border-t ${user ? 'border-white/20' : 'border-white/[0.1]'}`}
        />,
      );
      i++;
      continue;
    }

    // Headings # through ######
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = headingMatch[2].replace(/\s+#+\s*$/, '');
      const headingClass =
        level === 1
          ? `text-[15.5px] font-bold tracking-tight ${user ? 'text-white' : 'text-white'} ${blocks.length > 0 ? 'mt-2' : ''} mb-0.5`
          : level === 2
            ? `text-[14.5px] font-bold tracking-tight ${user ? 'text-white' : 'text-white'} ${blocks.length > 0 ? 'mt-1.5' : ''} mb-0.5`
            : level === 3
              ? `text-[13.5px] font-semibold leading-snug ${user ? 'text-white' : 'text-white'} ${blocks.length > 0 ? 'mt-1.5' : ''} mb-0.5`
              : level === 4
                ? `text-xs font-medium leading-snug ${user ? 'text-white/90' : 'text-cyan-300/90'} ${blocks.length > 0 ? 'mt-0.5' : ''}`
                : `text-[12px] font-semibold uppercase tracking-wider ${user ? 'text-white/85' : 'text-cyan-300/90'} ${blocks.length > 0 ? 'mt-1' : ''}`;
      blocks.push(
        <p key={`h-${i}`} className={headingClass}>
          {renderChatInline(content)}
        </p>,
      );
      i++;
      continue;
    }

    // Numbered list item 1. or 1)
    const num = line.match(/^(\s*)(\d+)[.)]\s+(.*)$/);
    if (num) {
      const indent = Math.min(3, Math.floor((num[1]?.length || 0) / 2));
      blocks.push(
        <div
          key={`num-${i}`}
          className="flex items-start gap-2"
          style={indent > 0 ? { paddingLeft: `${indent * 16}px` } : undefined}
        >
          <span
            className={`mt-[2px] grid h-[18px] min-w-[18px] flex-shrink-0 place-items-center rounded px-1 text-[10.5px] font-semibold tabular-nums ${
              user ? 'border border-white/25 bg-transparent text-white' : 'border border-cyan-400/35 bg-transparent text-cyan-300'
            }`}
          >
            {num[2]}
          </span>
          <span className="min-w-0 flex-1">{renderChatInline(num[3])}</span>
        </div>,
      );
      i++;
      continue;
    }

    // Bullet list item (-, •, *, +)
    const bullet = line.match(/^(\s*)[•\-*+]\s+(.*)$/);
    if (bullet) {
      const indent = Math.min(3, Math.floor((bullet[1]?.length || 0) / 2));
      blocks.push(
        <div
          key={`bul-${i}`}
          className="flex items-start gap-2"
          style={{ paddingLeft: `${4 + indent * 16}px` }}
        >
          <span
            className={`mt-[8px] h-1.5 w-1.5 flex-shrink-0 rounded-full ${
              user
                ? 'bg-white/70'
                : indent > 0
                  ? 'border border-cyan-400/60 bg-transparent'
                  : 'bg-cyan-400/80'
            }`}
          />
          <span className="min-w-0 flex-1">{renderChatInline(bullet[2])}</span>
        </div>,
      );
      i++;
      continue;
    }

    // Blockquote > ...
    const quote = trimmed.match(/^>\s?(.*)$/);
    if (quote) {
      blocks.push(
        <div
          key={`q-${i}`}
          className={`border-l-2 pl-2.5 text-[12.5px] italic ${
            user ? 'border-white/40 text-white/80' : 'border-cyan-400/40 text-slate-300'
          }`}
        >
          {renderChatInline(quote[1])}
        </div>,
      );
      i++;
      continue;
    }

    blocks.push(<p key={`p-${i}`}>{renderChatInline(trimmed)}</p>);
    i++;
  }

  return <div className="space-y-1.5 break-words">{blocks}</div>;
};

// Lightweight markdown for section bodies: paragraphs, bullet/numbered lists, images, **bold**.
const renderInline = (text: string) => renderChatInline(text);

const isTableLine = (l: string) => /^\s*\|.*\|\s*$/.test(l);
const splitRow = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
const isSeparatorRow = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);

const MdTable: React.FC<{ lines: string[] }> = ({ lines }) => {
  const hasHeader = lines.length > 1 && isSeparatorRow(lines[1]);
  const head = hasHeader ? splitRow(lines[0]) : null;
  const align = hasHeader
    ? splitRow(lines[1]).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'text-center' : c.endsWith(':') ? 'text-right' : 'text-left'))
    : [];
  const rows = lines.slice(hasHeader ? 2 : 0).filter((l) => !isSeparatorRow(l)).map(splitRow);
  return (
    <div className="-mx-1 overflow-x-auto">
      <table className="w-full border-collapse text-[13.5px]">
        {head && (
          <thead>
            <tr className="border-b border-white/[0.12]">
              {head.map((h, i) => (
                <th key={i} className={`whitespace-nowrap px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 ${align[i] ?? 'text-left'}`}>
                  {renderInline(h)}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-white/[0.05] transition-colors hover:bg-white/[0.025]">
              {r.map((c, j) => (
                <td key={j} className={`px-3 py-2 align-top leading-relaxed text-slate-300 ${align[j] ?? 'text-left'} ${j === 0 ? 'font-medium text-slate-200' : ''}`}>
                  {renderInline(c.replace(/<br\s*\/?>/gi, ' '))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

// HTML tables (the parser's usual output): read cells via DOMParser, render with our styling.
const HtmlTable: React.FC<{ html: string }> = ({ html }) => {
  const rows = React.useMemo(() => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return Array.from(doc.querySelectorAll('tr')).map((tr) => ({
      head: !!tr.closest('thead') || (tr.children.length > 0 && Array.from(tr.children).every((c) => c.tagName === 'TH')),
      cells: Array.from(tr.children).map((c) => ({
        text: (c.textContent ?? '').replace(/\s+/g, ' ').trim(),
        colSpan: Number(c.getAttribute('colspan')) || 1,
        rowSpan: Number(c.getAttribute('rowspan')) || 1,
      })),
    }));
  }, [html]);
  if (!rows.length) return null;
  return (
    <div className="-mx-1 overflow-x-auto">
      <table className="w-full border-collapse text-[13.5px]">
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={r.head ? 'border-b border-white/[0.12]' : 'border-b border-white/[0.05] transition-colors hover:bg-white/[0.025]'}>
              {r.cells.map((c, j) =>
                r.head ? (
                  <th key={j} colSpan={c.colSpan} rowSpan={c.rowSpan} className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {renderInline(c.text)}
                  </th>
                ) : (
                  <td key={j} colSpan={c.colSpan} rowSpan={c.rowSpan} className={`px-3 py-2 align-top leading-relaxed text-slate-300 ${j === 0 ? 'font-medium text-slate-200' : ''}`}>
                    {renderInline(c.text)}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export const SectionBody: React.FC<{ content: string }> = ({ content }) => {
  const chunks: string[] = [];
  const parts = content.split(/(<table[\s\S]*?<\/table>)/i);
  for (const raw of parts.flatMap((p) => (/^<table/i.test(p) ? [p] : p.split(/\n\s*\n/)))) {
    if (/^<table/i.test(raw)) { chunks.push(raw); continue; }
    let buf: string[] = [];
    let inTable = false;
    for (const l of raw.split('\n')) {
      const t = isTableLine(l);
      if (buf.length && t !== inTable) { chunks.push(buf.join('\n')); buf = []; }
      inTable = t;
      buf.push(l);
    }
    if (buf.length) chunks.push(buf.join('\n'));
  }
  const cleaned = chunks.map((c) => c.trim()).filter(Boolean);
  return (
    <div className="space-y-3">
      {cleaned.map((chunk, i) => {
        const lines = chunk.split('\n');
        if (/^<table/i.test(chunk)) return <HtmlTable key={i} html={chunk} />;
        if (lines.every(isTableLine)) return <MdTable key={i} lines={lines} />;
        const img = chunk.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
        if (img) {
          return (
            <figure key={i} className="overflow-hidden rounded-xl border border-white/[0.06] bg-white">
              <img src={img[2]} alt={img[1]} className="mx-auto max-h-80 object-contain" />
              {img[1] && <figcaption className="bg-[#1b1b1d] px-3 py-1.5 text-[11px] text-slate-500">{img[1]}</figcaption>}
            </figure>
          );
        }
        if (lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l))) {
          const ordered = /^\s*\d/.test(lines[0]);
          const Tag = ordered ? 'ol' : 'ul';
          return (
            <Tag key={i} className={`space-y-1.5 pl-5 text-[14px] leading-relaxed text-slate-300 ${ordered ? 'list-decimal' : 'list-disc'} marker:text-cyan-500/70`}>
              {lines.map((l, j) => <li key={j}>{renderInline(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ''))}</li>)}
            </Tag>
          );
        }
        const sub = chunk.match(/^#{1,6}\s+(.+)$/);
        if (sub && lines.length === 1) {
          return <p key={i} className="pt-1 text-[13px] font-bold uppercase tracking-wider text-slate-400">{sub[1]}</p>;
        }
        return <p key={i} className="text-[14px] leading-[1.75] text-slate-300">{renderInline(lines.join(' '))}</p>;
      })}
    </div>
  );
};

// Marked document reader: searchable outline on the left, section cards on the right.
export const MarkedDocView: React.FC<{ blocks: MarkedBlock[]; outlineOpen: boolean; setOutlineOpen: React.Dispatch<React.SetStateAction<boolean>> }> = ({ blocks, outlineOpen, setOutlineOpen }) => {
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<string | null>(blocks[0]?.id ?? null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState<string | null>(null);
  const [sourceNavClosed, setSourceNavClosed] = useState<Set<string>>(new Set());
  const bodyRef = useRef<HTMLDivElement>(null);

  const minLevel = blocks.reduce((m, b) => Math.min(m, b.level), 6);
  const headingFoldLevels = [{ id: 'all', label: 'All', keys: blocks.map(block => block.id) }, ...[...new Set(blocks.map(block => block.level))].sort((left, right) => left - right).map(level => ({ id: `heading-${level}`, label: `Heading ${level}`, keys: blocks.filter(block => block.level === level).map(block => block.id) }))];
  const q = query.trim().toLowerCase();
  const visible = q
    ? blocks.filter((b) => b.text.toLowerCase().includes(q) || b.id.includes(q) || b.content.toLowerCase().includes(q))
    : blocks;

  const trails = React.useMemo(() => {
    const stack: MarkedBlock[] = [];
    const map = new Map<string, string[]>();
    for (const b of blocks) {
      while (stack.length && stack[stack.length - 1].level >= b.level) stack.pop();
      map.set(b.id, stack.map((s) => s.text));
      stack.push(b);
    }
    return map;
  }, [blocks]);

  useEffect(() => {
    const root = bodyRef.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) setActiveId(hit.target.getAttribute('data-id'));
      },
      { root: window.matchMedia('(max-width: 767px)').matches ? null : root, rootMargin: window.matchMedia('(max-width: 767px)').matches ? `-${engineHeaderHeight()}px 0px -50% 0px` : '0px 0px -70% 0px' },
    );
    root.querySelectorAll('[data-id]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [visible.length, q]);

  const jump = (id: string) => {
    scrollToEl(bodyRef.current?.querySelector(`[data-id="${CSS.escape(id)}"]`));
    setActiveId(id);
    setOutlineOpen(false);
  };
  const copyId = (id: string) => {
    navigator.clipboard?.writeText(id);
    setCopied(id);
    setTimeout(() => setCopied((c) => (c === id ? null : c)), 1400);
  };
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const activeIndex = visible.findIndex((b) => b.id === activeId);

  const outline = (
    <nav className="space-y-0.5">
      {visible.filter(block => {
        if (q) return true;
        const parents: MarkedBlock[] = [];
        for (const heading of blocks) {
          while (parents.length && parents[parents.length - 1].level >= heading.level) parents.pop();
          if (heading.id === block.id) return !parents.some(parent => sourceNavClosed.has(parent.id));
          parents.push(heading);
        }
        return true;
      }).map((b) => (
        <button
          key={b.id}
          onClick={() => jump(b.id)}
          style={{ paddingLeft: `${10 + (b.level - minLevel) * 12}px` }}
          className={`group flex w-full items-center gap-2 rounded-md border-l-2 py-1.5 pr-2 text-left transition-colors ${
            activeId === b.id
              ? 'border-cyan-400 bg-cyan-500/[0.08] text-white'
              : 'border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
          }`}
        >
          <span className="w-5 flex-shrink-0 text-right font-mono text-[10px] tabular-nums text-slate-600">{blocks.indexOf(b) + 1}</span>
          <span className={`min-w-0 flex-1 truncate ${b.level === minLevel ? 'text-[13px] font-semibold' : 'text-xs font-medium'}`}>{b.text}</span>
        </button>
      ))}
    </nav>
  );

  if (!blocks.length) {
    return <div className="flex flex-1 items-center justify-center text-sm text-slate-500">This document has no headings yet.</div>;
  }

  return (
    <div className="relative flex min-h-0 flex-1">
      <aside
        data-engine-source-navigation
        aria-label="Source headings"
        className={`absolute inset-y-0 left-0 z-10 flex w-72 max-w-[85%] flex-col border-r border-white/[0.06] bg-[#141416] transition-transform ${
          outlineOpen ? 'translate-x-0 shadow-2xl lg:static lg:shadow-none' : 'hidden'
        }`}
      >
        <div className="space-y-2 border-b border-white/[0.06] p-3">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-slate-500">
              <ListTree size={13} /> Outline
            </p>
            <FoldMenu paths={blocks.map(block => block.id)} levels={headingFoldLevels} collapsed={sourceNavClosed} setCollapsed={next => { setSourceNavClosed(next); setCollapsed(new Set(next)); }} className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-400 hover:bg-white/[0.06] hover:text-slate-200" />
            <span className="text-[11px] font-medium tabular-nums text-slate-600">
              {q ? `${visible.length} / ${blocks.length}` : blocks.length}
            </span>
          </div>
          <label className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5 focus-within:border-cyan-500/40">
            <Search size={13} className="text-slate-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search headings, ids, content"
              className="min-w-0 flex-1 bg-transparent text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none"
            />
            {query && <button onClick={() => setQuery('')} aria-label="Clear search"><X size={12} className="text-slate-500 hover:text-white" /></button>}
          </label>
        </div>
        <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-2">{outline}</div>
      </aside>
      {outlineOpen && <div data-engine-source-backdrop className="absolute inset-0 z-[5] bg-black/40 lg:hidden" onClick={() => setOutlineOpen(false)} />}

      <div className="relative flex min-w-0 flex-1 flex-col">
        <div data-engine-scroll-region ref={bodyRef} className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto scroll-smooth [overflow-wrap:anywhere] md:overflow-x-auto md:[overflow-wrap:normal]">
          <div className="mx-auto max-w-3xl px-5 py-8 pb-28 sm:px-10">
            {visible.length === 0 && <p className="py-16 text-center text-sm text-slate-500">No sections match "{query}".</p>}
            {visible.map((b) => {
              const trail = trails.get(b.id) ?? [];
              const isCollapsed = collapsed.has(b.id);
              const words = b.content ? b.content.split(/\s+/).filter(Boolean).length : 0;
              const top = b.level === minLevel;
              return (
                <section
                  key={b.id}
                  data-id={b.id}
                  className={`scroll-mt-6 ${top ? 'mt-14 first:mt-0' : 'mt-9 first:mt-0'}`}
                >
                  <header className={`group/h flex items-start gap-3 ${top ? 'border-b border-white/[0.08] pb-3' : ''}`}>
                    <span className={`mt-1.5 h-4 w-[3px] flex-shrink-0 rounded-full transition-colors ${activeId === b.id ? 'bg-cyan-400' : 'bg-transparent'}`} />
                    <div className="min-w-0 flex-1">
                      {trail.length > 0 && (
                        <p className="mb-0.5 flex min-w-0 items-center gap-1 truncate text-[11px] font-medium text-slate-500">
                          {trail.map((t, i) => (
                            <React.Fragment key={i}>
                              {i > 0 && <ChevronRight size={10} className="flex-shrink-0 text-slate-700" />}
                              <span className="truncate">{t}</span>
                            </React.Fragment>
                          ))}
                        </p>
                      )}
                      <h3 className={`break-words font-bold leading-snug tracking-tight text-white ${top ? 'text-2xl' : b.level - minLevel === 1 ? 'text-lg' : 'text-base'}`}>{b.text}</h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => copyId(b.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10.5px] text-slate-400 transition-colors hover:bg-cyan-500/10 hover:text-cyan-300"
                          title="Copy heading id"
                        >
                          <Hash size={10} />
                          {b.id}
                          {copied === b.id ? <Check size={10} className="text-cyan-400" /> : <Copy size={10} className="opacity-60" />}
                        </button>
                        <span className="text-[11px] font-medium text-slate-600">{words ? `${words} words` : 'No body text'}</span>
                      </div>
                    </div>
                    {b.content && (
                      <button
                        onClick={() => toggle(b.id)}
                        className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-md text-slate-500 hover:bg-white/[0.06] hover:text-white"
                        aria-label={isCollapsed ? 'Expand section' : 'Collapse section'}
                      >
                        <ChevronDown size={15} className={`transition-transform ${isCollapsed ? '-rotate-90' : ''}`} />
                      </button>
                    )}
                  </header>
                  {b.content && !isCollapsed && (
                    <div className="mt-4 pl-[15px]">
                      <SectionBody content={b.content} />
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
          <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#232326]/95 p-1 shadow-xl backdrop-blur">
            <button onClick={() => setOutlineOpen(true)} className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-white/[0.08] hover:text-white lg:hidden" aria-label="Outline">
              <ListTree size={15} />
            </button>
            <button
              disabled={activeIndex <= 0}
              onClick={() => jump(visible[activeIndex - 1].id)}
              className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-white/[0.08] hover:text-white disabled:opacity-30"
              aria-label="Previous section"
            >
              <ChevronUp size={15} />
            </button>
            <span className="px-2 text-xs font-semibold tabular-nums text-slate-300">
              {activeIndex + 1 || '–'} <span className="text-slate-600">/ {visible.length}</span>
            </span>
            <button
              disabled={activeIndex < 0 || activeIndex >= visible.length - 1}
              onClick={() => jump(visible[activeIndex + 1].id)}
              className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-white/[0.08] hover:text-white disabled:opacity-30"
              aria-label="Next section"
            >
              <ChevronDown size={15} />
            </button>
            <FoldMenu paths={blocks.map(block => block.id)} levels={headingFoldLevels} collapsed={collapsed} setCollapsed={setCollapsed} className="flex items-center gap-1 rounded-full px-2 py-1.5 text-[11px] font-semibold text-slate-400 hover:bg-white/[0.08] hover:text-white" />
          </div>
        </div>
      </div>
    </div>
  );
};
