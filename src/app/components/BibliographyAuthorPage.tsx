import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { createPortal } from 'react-dom';
import { BibliographyAiWizard } from './BibliographyAiWizard';
import BibliographySegmentsEditor from './BibliographySegmentsEditor';
import AutoFitTextarea from './AutoFitTextarea';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useNavigate, useParams, useLocation } from 'react-router';
import { withIndexIds } from '../../utils/outlineIndex';
import { withOutlineDraftIds } from '../../utils/editorIds';
import { outlineId, newDraftSegment } from '../../utils/outlineSchema';
import { normalizeOutlineImport } from '../utils/outlineImport';
import { supabase, callFn } from '../../utils/supabase/client';
import { fetchBibMarkdown } from '../../utils/bibliographyMarkdown';
import { uploadToR2 } from '../../utils/r2Upload';
import {
  insertAndUploadBibliographyFile,
  stepBibliographyParse,
  retryBibliographyParse,
} from '../../utils/bibliographyParsePoller';
import { toast } from 'sonner';
import { deleteBibliographyFile } from '../../utils/bibliographyFileDelete';
import { SlowLoadFallback } from './LoadingFallback';
import { useConfirm } from './ConfirmModal';
import { useOnlineStatus } from '../context/OnlineStatusContext';
import { cache, cacheKeys } from '../../utils/offlineCache';
import {
  ChevronLeft, Plus, X, Check, Loader2, Layers,
  BookOpen, ChevronDown, ChevronRight, Hash, Sparkles, CheckCircle2,
  Trash2, AlertCircle, Save, FileText, ChevronsDownUp, ChevronsUpDown,
  Maximize2, Minimize2, Upload, Download, Eye, EyeOff, MessageSquare, Image as ImageIcon, GripVertical, Highlighter,
  FileJson, RotateCcw,
} from 'lucide-react';

const sanitize = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, '_');

// Returns true for "noisy" paragraphs that clutter the markdown preview:
// - 1–4 word standalone lines (page numbers, headers, labels, fragment artefacts)
// - Lines that reference an image/figure/diagram present elsewhere in the doc
const IMAGE_REF_RE = /\b(figure|fig\.|image|photo|photograph|picture|illustration|diagram|plate|chart|graph|table|exhibit|see (above|below|figure|image|diagram)|as shown|shown (above|below)|refer to (figure|image)|caption)\b/i;
function isNoisyParagraph(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  if (wordCount <= 4) return true;
  if (IMAGE_REF_RE.test(trimmed)) return true;
  return false;
}

// ─── Types ────────────────────────────────────────────────────────────────────

type ParseStatus = 'pending' | 'uploading' | 'parsing' | 'parsed' | 'generating' | 'done' | 'error';

interface HeadingNode {
  level: number;
  text: string;
  position: number;
  fileId: string;      // which Aura_Bibliography file this heading came from
  fileTitle: string;   // human label for that file
}

const FORMAT_OPTIONS = ['Textbook', 'Coursebook', 'Journal', 'Website', 'Other'] as const;

interface FileRow {
  id: string;
  title: string | null;
  authors: string | null;
  edition: string | null;
  year: string | null;
  publisher: string | null;
  isbn: string | null;
  format: string | null;
  notes: string | null;
  parse_status: ParseStatus;
  parse_error: string | null;
  file_storage_path?: string | null;
  markdown_storage_path: string | null;
  heading_index: { level: number; text: string; position: number }[] | null;
  comments: Record<string, Record<string, { topicTitle: string; comment: string }>> | null;
  images: Record<string, Record<string, { topicTitle: string; images: ImageBuckets }>> | null;
  content: Record<string, Record<string, { topicTitle: string; content: string }>> | null;
  miscellaneous: string[] | null;
}

// Images are split into two categories. Legacy rows stored a flat string[];
// normImages() coerces either shape into { content, question }.
interface ImageBuckets { content: string[]; question: string[]; }
type ImageCategory = keyof ImageBuckets;
const EMPTY_BUCKETS: ImageBuckets = { content: [], question: [] };
const normImages = (raw: any): ImageBuckets => {
  if (Array.isArray(raw)) return { content: raw.filter(Boolean), question: [] };
  return {
    content: Array.isArray(raw?.content) ? raw.content.filter(Boolean) : [],
    question: Array.isArray(raw?.question) ? raw.question.filter(Boolean) : [],
  };
};
const bucketsCount = (b: ImageBuckets) => b.content.length + b.question.length;

interface AuthorTopic {
  id: string;
  title: string;
  headings: HeadingNode[];
  open?: boolean;
  segments?: ReturnType<typeof import('../../utils/outlineSchema').newDraftSegment>[];
}

interface AuthorChapter {
  id: string;
  title: string;
  description?: string;
  objectives?: string[];
  prerequisites?: string[];
  topics: AuthorTopic[];
  open: boolean;
}

interface AuthorUnit {
  id: string;
  domainId?: string;
  unitId?: string;
  workflowKey?: string;
  title: string;
  chapters: AuthorChapter[];
  expanded: boolean;
}

const uid = () => Math.random().toString(36).slice(2, 9);
const mkTopic   = (): AuthorTopic   => ({ id: uid(), title: '', headings: [], open: true });
const mkChapter = (): AuthorChapter => ({ id: uid(), title: '', topics: [mkTopic()], open: true });
const mkUnit    = (): AuthorUnit    => ({ id: uid(), title: '', chapters: [mkChapter()], expanded: true });

// Stable identity for a heading across multiple files.
const hKey = (h: { fileId: string; position: number }) => `${h.fileId}:${h.position}`;

const LEVEL_COLORS: Record<number, string> = {
  1: 'bg-indigo-100 text-indigo-700',
  2: 'bg-violet-100 text-violet-700',
  3: 'bg-sky-100 text-sky-600',
  4: 'bg-slate-100 text-slate-600',
  5: 'bg-slate-100 text-slate-500',
  6: 'bg-slate-100 text-slate-400',
};

// ─── Selection → raw-markdown mapping ───────────────────────────────────────
// Build a whitespace-collapsed "plain projection" of markdown (stripping common
// inline/structural markers) with a map from each projected char index back to
// the original markdown index. Used to translate a rendered-text selection into
// the matching slice of the underlying raw markdown.
function projectMarkdown(md: string): { text: string; map: number[] } {
  const out: string[] = [];
  const map: number[] = [];
  let prevSpace = false;
  let atLineStart = true;
  let i = 0;
  const n = md.length;
  while (i < n) {
    if (atLineStart) {
      const rest = md.slice(i);
      const heading = rest.match(/^(#{1,6}\s+)/);
      if (heading) { i += heading[1].length; atLineStart = false; continue; }
      const list = rest.match(/^(\s*(?:[-*+]|\d+\.)\s+)/);
      if (list) { i += list[1].length; atLineStart = false; continue; }
      const bq = rest.match(/^(\s*>\s?)/);
      if (bq) { i += bq[1].length; continue; }
    }
    const ch = md[i];
    if (ch === '*' || ch === '_' || ch === '`' || ch === '~') { i++; atLineStart = false; continue; }
    if (ch === '<') { const close = md.indexOf('>', i); if (close !== -1) { i = close + 1; continue; } }
    if (/\s/.test(ch)) {
      if (ch === '\n') atLineStart = true;
      if (!prevSpace) { out.push(' '); map.push(i); prevSpace = true; }
      i++;
      continue;
    }
    prevSpace = false;
    atLineStart = false;
    out.push(ch); map.push(i); i++;
  }
  return { text: out.join(''), map };
}

// Given the full markdown and a rendered-text selection, return the matching
// raw-markdown slice (preserving formatting), or null if it can't be located.
function rawSliceForSelection(md: string, selection: string): string | null {
  const sel = selection.replace(/\s+/g, ' ').trim();
  if (!sel) return null;
  const { text, map } = projectMarkdown(md);
  const idx = text.toLowerCase().indexOf(sel.toLowerCase());
  if (idx === -1) return null;
  const startMd = map[idx];
  const endMd = (map[Math.min(idx + sel.length - 1, map.length - 1)] ?? md.length - 1) + 1;
  return md.slice(startMd, endMd).trim();
}

// Shared ReactMarkdown component styling for rendered content.
const RENDER_MD: any = {
  h1: ({ node, ...p }: any) => <h1 className="text-base font-extrabold text-slate-900 mt-3 mb-1.5 first:mt-0" {...p} />,
  h2: ({ node, ...p }: any) => <h2 className="text-[15px] font-bold text-slate-900 mt-3 mb-1.5 first:mt-0" {...p} />,
  h3: ({ node, ...p }: any) => <h3 className="text-[14px] font-bold text-slate-800 mt-2 mb-1" {...p} />,
  h4: ({ node, ...p }: any) => <h4 className="text-[13px] font-bold text-slate-800 mt-2 mb-1" {...p} />,
  p: ({ node, ...p }: any) => <p className="mb-2 last:mb-0 text-slate-700 text-[13px] leading-relaxed" {...p} />,
  ul: ({ node, ...p }: any) => <ul className="list-disc pl-5 mb-2 space-y-1 text-slate-700 text-[13px]" {...p} />,
  ol: ({ node, ...p }: any) => <ol className="list-decimal pl-5 mb-2 space-y-1 text-slate-700 text-[13px]" {...p} />,
  li: ({ node, ...p }: any) => <li className="leading-relaxed" {...p} />,
  blockquote: ({ node, ...p }: any) => <blockquote className="border-l-4 border-amber-300 pl-3 italic text-amber-800 bg-amber-50 py-1 rounded-r-lg my-2 text-[13px]" {...p} />,
  strong: ({ node, ...p }: any) => <strong className="font-bold text-slate-900" {...p} />,
  code: ({ node, ...p }: any) => <code className="px-1.5 py-0.5 rounded bg-slate-100 text-[11px] font-mono text-slate-800" {...p} />,
  pre: ({ node, ...p }: any) => <pre className="bg-slate-900 text-slate-100 rounded-xl p-3 overflow-x-auto text-[11px] my-2" {...p} />,
  table: ({ node, ...p }: any) => <div className="overflow-x-auto my-2"><table className="w-full text-[12px] border-collapse" {...p} /></div>,
  thead: ({ node, ...p }: any) => <thead className="bg-slate-50" {...p} />,
  th: ({ node, ...p }: any) => <th className="border border-slate-200 px-2.5 py-1.5 text-left font-bold text-slate-700" {...p} />,
  td: ({ node, ...p }: any) => <td className="border border-slate-200 px-2.5 py-1.5 align-top text-slate-700" {...p} />,
  hr: () => <hr className="my-3 border-slate-100" />,
  img: ({ node, alt, ...p }: any) => <img className="max-w-full rounded-lg my-2" alt={alt ?? ''} {...p} />,
};

// ─── SignedImage ──────────────────────────────────────────────────────────────
// Renders an image from the private `bibliography` bucket by resolving a signed
// URL on demand (cached for the session). Accepts a storage path, or passes
// through a full http(s) URL for legacy/public values.
const signedUrlCache = new Map<string, string>();

const SignedImage: React.FC<{ path: string; className?: string; alt?: string }> = ({ path, className, alt }) => {
  const isFullUrl = /^https?:\/\//i.test(path);
  const [url, setUrl] = useState<string | null>(
    isFullUrl ? path : (signedUrlCache.get(path) ?? null),
  );
  useEffect(() => {
    if (isFullUrl) { setUrl(path); return; }
    if (signedUrlCache.has(path)) { setUrl(signedUrlCache.get(path)!); return; }
    let active = true;
    supabase.storage.from('bibliography').createSignedUrl(path, 3600).then(({ data }) => {
      if (active && data?.signedUrl) {
        signedUrlCache.set(path, data.signedUrl);
        setUrl(data.signedUrl);
      }
    });
    return () => { active = false; };
  }, [path, isFullUrl]);

  if (!url) return <div className={`${className ?? ''} bg-slate-100 animate-pulse`} />;
  return <img src={url} alt={alt ?? ''} className={className} />;
};

// ─── Skeleton ─────────────────────────────────────────────────────────────────
// Loading placeholder that mirrors the detail page: sticky toolbar (stat pills
// + action buttons), the headings panel (header, search, grouped rows), and the
// unit/chapter/topic builder. Each block is shaped to match its real element.
const Sk: React.FC<{ className?: string }> = ({ className }) => (
  <div className={`animate-pulse bg-slate-200/70 rounded ${className ?? ''}`} />
);

const BibliographyDetailSkeleton: React.FC = () => (
  <div className="min-h-screen bg-gradient-to-b from-slate-50/80 via-white to-white">
    <div className="max-w-6xl mx-auto px-4 md:px-6 py-6 md:py-8 pb-32 md:pb-24">

      {/* Toolbar: stat pills + buttons */}
      <div className="mb-6">
        <div className="bg-white/85 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-200/40 p-2 flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1 flex-1 min-w-0">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="flex items-center gap-2 px-3 h-10 rounded-xl bg-slate-50/80 border border-slate-100 flex-shrink-0">
                <Sk className="w-6 h-6 rounded-lg" />
                <Sk className="w-4 h-3.5 rounded" />
                <Sk className="w-12 h-2.5 rounded hidden md:block" />
              </div>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-2 flex-shrink-0">
            <Sk className="w-10 h-10 rounded-xl" />
            <Sk className="w-10 h-10 rounded-xl" />
            <Sk className="w-10 h-10 rounded-xl" />
            <Sk className="w-10 h-10 rounded-xl" />
          </div>
        </div>
      </div>

      <div className="flex gap-5">
        {/* Headings panel */}
        <div className="flex-shrink-0 w-72">
          <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
            {/* Panel header */}
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-100 bg-gradient-to-br from-orange-50/70 to-amber-50/40">
              <Sk className="w-8 h-8 rounded-xl" />
              <div className="flex-1 space-y-1.5">
                <Sk className="w-20 h-3 rounded" />
                <Sk className="w-28 h-2.5 rounded" />
              </div>
              <Sk className="w-7 h-7 rounded-lg" />
              <Sk className="w-7 h-7 rounded-lg" />
            </div>
            {/* Search row */}
            <div className="flex items-center gap-1.5 px-3 py-2 border-b border-slate-100">
              <Sk className="flex-1 h-7 rounded-lg" />
              <Sk className="w-7 h-7 rounded-lg" />
              <Sk className="w-7 h-7 rounded-lg" />
            </div>
            {/* File group + heading rows */}
            <div className="py-1">
              <div className="flex items-center gap-2 px-3 py-2 bg-slate-50/60">
                <Sk className="w-3 h-3 rounded" />
                <Sk className="w-3 h-3 rounded" />
                <Sk className="flex-1 h-3 rounded" />
                <Sk className="w-4 h-3 rounded" />
              </div>
              {[80, 64, 72, 56, 68, 60, 76].map((w, i) => (
                <div key={i} className="flex items-center gap-2 px-3 py-1.5" style={{ paddingLeft: `${12 + (i % 3) * 10}px` }}>
                  <span className="w-4 flex-shrink-0" />
                  <Sk className="w-6 h-4 rounded" />
                  <Sk className="h-3 rounded" style={{ width: `${w}%` } as any} />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Unit / chapter / topic builder */}
        <div className="flex-1 min-w-0 space-y-4">
          {[0, 1].map(u => (
            <div key={u} className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
              {/* Unit header */}
              <div className="flex items-center gap-2 px-5 py-3 bg-slate-50/60 border-b border-slate-100">
                <Sk className="w-6 h-6 rounded" />
                <Sk className="w-7 h-7 rounded-lg" />
                <Sk className="flex-1 h-4 rounded max-w-[40%]" />
                <Sk className="w-20 h-7 rounded-lg ml-auto" />
              </div>
              {/* Chapter + topics */}
              <div>
                <div className="flex items-center gap-2 px-5 py-2.5 bg-slate-50/40">
                  <Sk className="w-5 h-5 rounded-md" />
                  <Sk className="flex-1 h-3.5 rounded max-w-[55%]" />
                  <Sk className="w-16 h-6 rounded-lg ml-auto" />
                </div>
                {[0, 1].map(t => (
                  <div key={t} className="border-t border-slate-50 pl-8 pr-5 py-2.5">
                    <div className="flex items-start gap-2">
                      <span className="w-1 h-1 rounded-full bg-slate-200 flex-shrink-0 mt-2" />
                      <div className="flex-1 space-y-2">
                        <Sk className="h-3.5 rounded max-w-[45%]" />
                        <div className="flex flex-col gap-1.5 border-l-2 border-slate-100 ml-0.5 pl-3">
                          <Sk className="h-2.5 rounded w-[80%]" />
                          <Sk className="h-2.5 rounded w-[60%]" />
                        </div>
                        <Sk className="w-28 h-7 rounded-lg" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);

// ─── CollapseMenu ─────────────────────────────────────────────────────────────
// A chevron button that opens a small "Collapse this / Expand all / Collapse all"
// menu. Uses a portal + fixed positioning so the menu escapes any clipping
// ancestor (e.g. unit cards with overflow-hidden).
const CollapseMenu: React.FC<{
  menuKey: string;
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<string | null>>;
  iconSize: number;
  isOpen: boolean;
  onToggleSelf: () => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}> = ({ menuKey, open, setOpen, iconSize, isOpen, onToggleSelf, onExpandAll, onCollapseAll }) => {
  const ref = useRef<HTMLButtonElement>(null);
  const [coords, setCoords] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const r = ref.current?.getBoundingClientRect(); if (!r) return;
      const width = 176;
      let left = r.left;
      if (left + width > window.innerWidth - 8) left = window.innerWidth - width - 8;
      setCoords({ left, top: r.bottom + 4 });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);
  return (
    <>
      <button
        ref={ref}
        type="button"
        onClick={e => { e.stopPropagation(); setOpen(prev => prev === menuKey ? null : menuKey); }}
        title="Collapse / expand"
        className="w-6 h-6 flex items-center justify-center rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0"
      >
        {isOpen ? <ChevronDown size={iconSize} strokeWidth={2.5} /> : <ChevronRight size={iconSize} strokeWidth={2.5} />}
      </button>
      {open && coords && createPortal(
        <div
          onClick={e => e.stopPropagation()}
          style={{ position: 'fixed', left: coords.left, top: coords.top, width: 176 }}
          className="z-[100] bg-white rounded-xl shadow-lg ring-1 ring-slate-200 overflow-hidden"
        >
          <button type="button" onClick={() => { onToggleSelf(); setOpen(null); }}
            className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
            {isOpen ? 'Collapse this' : 'Expand this'}
          </button>
          <button type="button" onClick={() => { onExpandAll(); setOpen(null); }}
            className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 border-t border-slate-100">
            Expand all
          </button>
          <button type="button" onClick={() => { onCollapseAll(); setOpen(null); }}
            className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 border-t border-slate-100">
            Collapse all
          </button>
        </div>,
        document.body,
      )}
    </>
  );
};

// ─── HeadingPicker ────────────────────────────────────────────────────────────

const HeadingPicker: React.FC<{
  allHeadings: HeadingNode[];
  selected: HeadingNode[];
  onChange: (h: HeadingNode[]) => void;
}> = ({ allHeadings, selected, onChange }) => {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      const width = Math.min(320, Math.max(0, window.innerWidth - 16));
      const left = Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8));
      const below = Math.max(0, window.innerHeight - r.bottom - 12);
      const above = Math.max(0, r.top - 12);
      if (Math.max(below, above) < 120) {
        setCoords({ left, top: 8, width, maxHeight: Math.max(0, window.innerHeight - 16) });
      } else if (below >= 354 || below >= above) {
        setCoords({ left, top: Math.max(8, r.bottom + 4), width, maxHeight: Math.min(354, below) });
      } else {
        setCoords({ left, bottom: Math.max(8, window.innerHeight - r.top + 4), width, maxHeight: Math.min(354, above) });
      }
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const toggle = (h: HeadingNode) => {
    const exists = selected.some(s => hKey(s) === hKey(h));
    if (exists) onChange(selected.filter(s => hKey(s) !== hKey(h)));
    else onChange([...selected, h]);
  };

  const filtered = allHeadings.filter(h =>
    h.text.toLowerCase().includes(filter.toLowerCase()) ||
    h.fileTitle.toLowerCase().includes(filter.toLowerCase())
  );

  // Group filtered headings by file for clarity.
  const groups = useMemo(() => {
    const map = new Map<string, { title: string; items: HeadingNode[] }>();
    for (const h of filtered) {
      if (!map.has(h.fileId)) map.set(h.fileId, { title: h.fileTitle, items: [] });
      map.get(h.fileId)!.items.push(h);
    }
    return Array.from(map.values());
  }, [filtered]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-slate-100 text-slate-500 hover:bg-orange-50 hover:text-orange-600 text-[11px] font-bold transition-colors"
      >
        <Plus size={11} strokeWidth={3} /> Add Headings
        <ChevronDown size={10} strokeWidth={2.5} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {createPortal(
        <AnimatePresence>
        {open && coords && (
          <motion.div
            ref={menuRef}
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.12 }}
            style={{ position: 'fixed', left: coords.left, top: coords.top, bottom: coords.bottom, width: coords.width, maxHeight: coords.maxHeight }}
            onMouseDown={e => e.stopPropagation()}
            className="z-[100] flex flex-col bg-white rounded-2xl shadow-2xl ring-1 ring-slate-200 overflow-hidden"
          >
            <div className="shrink-0 p-2 border-b border-slate-100">
              <input
                autoFocus
                value={filter}
                onChange={e => setFilter(e.target.value)}
                placeholder="Search headings…"
                className="w-full px-3 py-1.5 rounded-lg bg-slate-50 text-xs text-slate-700 outline-none border border-slate-200 focus:border-orange-300"
              />
            </div>
            <div className="min-h-0 max-h-64 overflow-y-auto">
              {groups.length === 0 && (
                <p className="text-xs text-slate-400 text-center py-4">No headings match</p>
              )}
              {groups.map(group => (
                <div key={group.title} className="border-b border-slate-50 last:border-b-0">
                  <p className="px-3 pt-2 pb-1 text-[9px] font-extrabold uppercase tracking-wider text-slate-400 truncate flex items-center gap-1">
                    <FileText size={9} strokeWidth={2.5} /> {group.title}
                  </p>
                  {group.items.map(h => {
                    const isSelected = selected.some(s => hKey(s) === hKey(h));
                    return (
                      <button
                        key={`picker-${group.title}-${hKey(h)}`}
                        type="button"
                        onClick={() => toggle(h)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors ${
                          isSelected ? 'bg-orange-50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 border transition-colors ${
                          isSelected ? 'bg-orange-500 border-orange-500' : 'border-slate-300'
                        }`}>
                          {isSelected && <Check size={10} strokeWidth={3} className="text-white" />}
                        </div>
                        <span className={`inline-flex items-center justify-center w-7 h-5 rounded text-[9px] font-extrabold flex-shrink-0 ${LEVEL_COLORS[h.level] ?? 'bg-slate-100 text-slate-500'}`}>
                          H{h.level}
                        </span>
                        <span className="flex-1 text-slate-700 truncate" style={{ paddingLeft: `${(h.level - 1) * 8}px` }}>
                          {h.text}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="shrink-0 p-2 border-t border-slate-100 flex justify-end">
              <button type="button" onClick={() => setOpen(false)}
                className="h-7 px-3 rounded-lg bg-orange-500 text-white text-[11px] font-bold hover:bg-orange-600 transition-colors">
                Done
              </button>
            </div>
          </motion.div>
        )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
};

// ─── Main page ────────────────────────────────────────────────────────────────

export const BibliographyAuthorPage: React.FC = () => {
  const { subjectId, sourceId } = useParams<{ subjectId: string; sourceId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const hasAppliedImport = useRef(false);
  const { online } = useOnlineStatus();

  const [source, setSource] = useState<{ id: string; name: string; final_structure: any[] | null } | null>(null);
  const [files, setFiles] = useState<FileRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [fromCache, setFromCache] = useState(false);

  const [units, setUnits] = useState<AuthorUnit[]>([mkUnit()]);
  const [saving, setSaving] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'pending' | 'saved' | 'error'>('idle');
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isInitialLoad = useRef(true);
  const [extracting, setExtracting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<any[] | null>(null);
  const [viewingUnit, setViewingUnit] = useState<{ id: string; title: string } | null>(null);
  const [addingFiles, setAddingFiles] = useState(false);
  const addFileInputRef = useRef<HTMLInputElement>(null);
  const [filesPanelOpen, setFilesPanelOpen] = useState(false);
  const [savingFileId, setSavingFileId] = useState<string | null>(null);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);
  const [fileToDelete, setFileToDelete] = useState<FileRow | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [confirm, confirmHost] = useConfirm();
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingHeadings, setExportingHeadings] = useState(false);
  // Which file id is currently exporting (for the per-book spinner), or null.
  const [headingsExportBusyId, setHeadingsExportBusyId] = useState<string | null>(null);
  // Book-picker modal for the "Headings + content" export.
  const [bookPickerOpen, setBookPickerOpen] = useState(false);
  const [selectedBookIds, setSelectedBookIds] = useState<Set<string>>(new Set());
  const exportMenuRef = useRef<HTMLDivElement>(null);

  // Heading panel
  const [headingFilter, setHeadingFilter] = useState('');
  const [pageView, setPageView] = useState<'builder' | 'content'>('builder');
  const [levelFilter, setLevelFilter] = useState<Set<number> | null>(null);
  const [levelFilterOpen, setLevelFilterOpen] = useState(false);
  const levelFilterRef = useRef<HTMLDivElement>(null);
  const loadRawDropdownRef = useRef<HTMLDivElement>(null);

  const [unitDeleteDropdown, setUnitDeleteDropdown] = useState<string | null>(null);
  // Key: `${topicId}-${headingIndex}` — tracks which heading's delete dropdown is open.
  const [headingDeleteDropdown, setHeadingDeleteDropdown] = useState<string | null>(null);
  const [headingMoveDropdown, setHeadingMoveDropdown] = useState<string | null>(null);
  const [editedContent, setEditedContent] = useState<any[] | null>(null);
  const [savingContent, setSavingContent] = useState(false);
  // Rendered-content selection in the Content view → { heading key, selected text }.
  const [contentSel, setContentSel] = useState<{ key: string; text: string } | null>(null);
  // Per-heading toggle: edit raw markdown (textarea) vs. select-from-rendered.
  const [rawEditKeys, setRawEditKeys] = useState<Set<string>>(new Set());
  const [headingPanelMode, setHeadingPanelMode] = useState<'collapsed' | 'normal' | 'full'>('normal');
  const showHeadingPanel = headingPanelMode !== 'collapsed';
  const isFullMode = headingPanelMode === 'full';
  const [collapsedHeadings, setCollapsedHeadings] = useState<Set<string>>(new Set());
  const [collapsedFiles, setCollapsedFiles] = useState<Set<string>>(new Set());
  const [collapsedExtracted, setCollapsedExtracted] = useState<Set<string>>(new Set());
  const [collapsedUnextracted, setCollapsedUnextracted] = useState<Set<string>>(new Set());
  const [collapsedMisc, setCollapsedMisc] = useState<Set<string>>(new Set());

  // File filter: 'all' shows every file; a number (0-based) isolates one file.
  const [fileFilterIdx, setFileFilterIdx] = useState<'all' | number>('all');

  const cycleFileFilter = useCallback(() => {
    setFileFilterIdx(prev => {
      const parsedCount = files.filter(f => (f.heading_index?.length ?? 0) > 0).length;
      if (parsedCount <= 1) return 'all';
      if (prev === 'all') return 0;
      const next = (prev as number) + 1;
      return next >= parsedCount ? 'all' : next;
    });
  }, [files]);

  // The files that actually have headings, in stable order.
  const parsedFiles = useMemo(() =>
    files.filter(f => (f.heading_index?.length ?? 0) > 0),
  [files]);

  // All headings across all files (or just the active file), tagged with source.
  const allHeadings: HeadingNode[] = useMemo(() => {
    const source = fileFilterIdx === 'all' ? parsedFiles : [parsedFiles[fileFilterIdx as number]].filter(Boolean);
    return source.flatMap(f =>
      (f.heading_index ?? []).map(h => ({ ...h, fileId: f.id, fileTitle: f.title ?? 'Untitled file' }))
    ).filter(h => levelFilter === null || levelFilter.has(h.level));
  }, [parsedFiles, fileFilterIdx, levelFilter]);

  const availableLevels = useMemo(() =>
    [...new Set(parsedFiles.flatMap(f => (f.heading_index ?? []).map(h => h.level)))].sort(),
  [parsedFiles]);

  const levelCountByLevel = useMemo(() => {
    const map: Record<number, number> = {};
    parsedFiles.forEach(f => (f.heading_index ?? []).forEach(h => { map[h.level] = (map[h.level] ?? 0) + 1; }));
    return map;
  }, [parsedFiles]);

  const toggleHeadingCollapse = useCallback((key: string) => {
    setCollapsedHeadings(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }, []);

  const toggleFileCollapse = useCallback((fileId: string) => {
    setCollapsedFiles(prev => {
      const next = new Set(prev);
      if (next.has(fileId)) next.delete(fileId); else next.add(fileId);
      return next;
    });
  }, []);

  const collapseAllHeadings = useCallback(() => {
    const withChildren = new Set<string>();
    for (const f of files) {
      const heads = f.heading_index ?? [];
      for (let i = 0; i < heads.length; i++) {
        const next = heads[i + 1];
        if (next && next.level > heads[i].level) withChildren.add(`${f.id}:${heads[i].position}`);
      }
    }
    setCollapsedHeadings(withChildren);
  }, [files]);

  const expandAllHeadings = useCallback(() => { setCollapsedHeadings(new Set()); setCollapsedFiles(new Set()); }, []);

  // ── Heading content preview ───────────────────────────────────────────────
  const markdownCacheRef = useRef<Map<string, string>>(new Map());
  const [previewHeading, setPreviewHeading] = useState<HeadingNode | null>(null);
  const [previewTopicId, setPreviewTopicId] = useState('');
  const [previewFileOpen, setPreviewFileOpen] = useState(false);
  const [previewContent, setPreviewContent] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [showNoise, setShowNoise] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [commentBoxOpen, setCommentBoxOpen] = useState(false);
  const [commentTopicId, setCommentTopicId] = useState<string>('');
  const [commentDraft, setCommentDraft] = useState('');
  const [savingComment, setSavingComment] = useState(false);
  const [refiningComment, setRefiningComment] = useState(false);
  const [imageBoxOpen, setImageBoxOpen] = useState(false);
  const [imageTopicId, setImageTopicId] = useState<string>('');
  const [imageCategory, setImageCategory] = useState<ImageCategory>('content');
  const [savingImages, setSavingImages] = useState(false);
  // Highlight (content) capture in the preview drawer.
  const [highlightBoxOpen, setHighlightBoxOpen] = useState(false);
  const [highlightTopicId, setHighlightTopicId] = useState<string>('');
  const [highlightDraft, setHighlightDraft] = useState('');
  const [savingHighlight, setSavingHighlight] = useState(false);
  const [insertingRaw, setInsertingRaw] = useState(false);
  const [refining, setRefining] = useState(false);
  const [loadRawOpen, setLoadRawOpen] = useState(false);
  const [rawSelectedHKeys, setRawSelectedHKeys] = useState<Set<string>>(new Set());
  const [absorbedHKeys, setAbsorbedHKeys] = useState<string[]>([]);
  const [rawContentMode, setRawContentMode] = useState(false);
  // AI Topic Wizard state.
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardTopicId, setWizardTopicId] = useState<string | null>(null);
  const [wizardChapterTitle, setWizardChapterTitle] = useState('');
  const [wizardSiblingTopics, setWizardSiblingTopics] = useState<{ id: string; title: string }[]>([]);

  // Drag-and-drop reorder of headings within a topic.
  const dragRef = useRef<{ topicId: string; index: number } | null>(null);
  const [dragOver, setDragOver] = useState<{ topicId: string; index: number } | null>(null);
  // Drag-and-drop reorder of whole topics within a chapter.
  const topicDragRef = useRef<{ chapterId: string; index: number } | null>(null);
  const [topicDragOver, setTopicDragOver] = useState<{ chapterId: string; index: number } | null>(null);
  // Drag-and-drop reorder of chapters within a unit.
  const chapterDragRef = useRef<{ unitId: string; index: number } | null>(null);
  const [chapterDragOver, setChapterDragOver] = useState<{ unitId: string; index: number } | null>(null);
  // Drag-and-drop reorder of units.
  const unitDragRef = useRef<{ index: number } | null>(null);
  const [unitDragOver, setUnitDragOver] = useState<number | null>(null);

  // Bulk collapse/expand helpers.
  const setAllUnitsOpen = useCallback((open: boolean) =>
    setUnits(prev => prev.map(u => ({ ...u, expanded: open }))), []);
  const setAllChaptersOpen = useCallback((open: boolean) =>
    setUnits(prev => prev.map(u => ({ ...u, chapters: u.chapters.map(c => ({ ...c, open })) }))), []);
  const setAllTopicsOpen = useCallback((open: boolean) =>
    setUnits(prev => prev.map(u => ({ ...u, chapters: u.chapters.map(c => ({
      ...c, topics: c.topics.map(t => ({ ...t, open })),
    })) }))), []);

  // Which collapse-menu is currently open (id key like `unit:abc` / `chapter:xyz` / `topic:foo`).
  const [openCollapseMenu, setOpenCollapseMenu] = useState<string | null>(null);
  useEffect(() => {
    if (!openCollapseMenu) return;
    const close = () => setOpenCollapseMenu(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [openCollapseMenu]);

  // Close export menu on outside click.
  useEffect(() => {
    if (!exportMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (exportMenuRef.current?.contains(e.target as Node)) return;
      setExportMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [exportMenuOpen]);

  // Close level filter dropdown on outside click.
  useEffect(() => {
    if (!levelFilterOpen) return;
    const onDown = (e: MouseEvent) => {
      if (levelFilterRef.current?.contains(e.target as Node)) return;
      setLevelFilterOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [levelFilterOpen]);

  // Close load-raw heading picker on outside click.
  useEffect(() => {
    if (!loadRawOpen) return;
    const onDown = (e: MouseEvent) => {
      if (loadRawDropdownRef.current?.contains(e.target as Node)) return;
      setLoadRawOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [loadRawOpen]);

  // Close unit delete dropdown on outside click.
  useEffect(() => {
    if (!unitDeleteDropdown) return;
    const onDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('[data-unit-delete-dropdown]')) return;
      setUnitDeleteDropdown(null);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [unitDeleteDropdown]);

  // Close heading delete dropdown on outside click.
  useEffect(() => {
    if (!headingDeleteDropdown) return;
    const onDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('[data-heading-delete-dropdown]')) return;
      setHeadingDeleteDropdown(null);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [headingDeleteDropdown]);

  // Close heading move dropdown on outside click.
  useEffect(() => {
    if (!headingMoveDropdown) return;
    const onDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('[data-heading-move-dropdown]')) return;
      setHeadingMoveDropdown(null);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [headingMoveDropdown]);

  const triggerDownload = (payload: object, suffix: string) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bibliography-${sanitize(source?.name ?? 'export')}-${suffix}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportMenuOpen(false);
  };

  // Full export — units + heading assignments + all annotations.
  const handleDownloadJson = useCallback(() => {
    triggerDownload({
      version: 1,
      sourceId,
      sourceName: source?.name ?? '',
      exportedAt: new Date().toISOString(),
      units: units.map(u => ({
        title: u.title,
        chapters: u.chapters.map(c => ({
          title: c.title,
          ...(typeof c.description === 'string' && c.description.trim() ? { description: c.description } : {}),
          ...(Array.isArray(c.objectives) && c.objectives.length ? { objectives: c.objectives } : {}),
          ...(Array.isArray(c.prerequisites) && c.prerequisites.length ? { prerequisites: c.prerequisites } : {}),
          topics: c.topics.map(t => ({
            id: t.id,
            title: t.title,
            headings: t.headings.map(h => ({
              fileId: h.fileId,
              position: h.position,
              level: h.level,
              text: h.text,
            })),
          })),
        })),
      })),
      fileMeta: files.map(f => ({
        id: f.id,
        title: f.title,
        authors: f.authors,
        edition: f.edition,
        year: f.year,
        publisher: f.publisher,
        isbn: f.isbn,
        format: f.format,
        notes: f.notes,
        comments: f.comments ?? null,
        images: f.images ?? null,
        content: f.content ?? null,
        miscellaneous: f.miscellaneous ?? null,
      })),
    }, 'full');
  }, [units, files, source, sourceId]);

  // Slim export — unit / chapter / topic titles only, no heading refs, no annotations.
  const handleDownloadJsonSlim = useCallback(() => {
    triggerDownload({
      version: 1,
      slim: true,
      sourceId,
      sourceName: source?.name ?? '',
      exportedAt: new Date().toISOString(),
      units: units.map(u => ({
        title: u.title,
        chapters: u.chapters.map(c => ({
          title: c.title,
          ...(typeof c.description === 'string' && c.description.trim() ? { description: c.description } : {}),
          ...(Array.isArray(c.objectives) && c.objectives.length ? { objectives: c.objectives } : {}),
          ...(Array.isArray(c.prerequisites) && c.prerequisites.length ? { prerequisites: c.prerequisites } : {}),
          topics: c.topics.map(t => ({
            id: t.id,
            title: t.title,
          })),
        })),
      })),
    }, 'slim');
  }, [units, source, sourceId]);

  const parseComments = useCallback((raw: any): Record<string, Record<string, any>> => {
    if (!raw) return {};
    if (typeof raw === 'string') {
      try { return JSON.parse(raw); } catch { return {}; }
    }
    return raw as Record<string, Record<string, any>>;
  }, []);

  // Core importer — applies a parsed payload in either 'append' (merge by title path)
  // or 'replace' (start the tree fresh) mode. Shared by the file-upload dropdown and the
  // JSON import modal. Returns the count of heading ids that could not be resolved.
  const applyImportedPayload = useCallback(async (payload: any, mode: 'append' | 'replace' = 'append'): Promise<number> => {
    payload = normalizeOutlineImport(payload);
    if (!payload?.units || !Array.isArray(payload.units)) {
      throw new Error('Invalid JSON: missing a top-level "units" array.');
    }
    {
      {
        // Build a lookup from hKey ("fileId:position") → full HeadingNode, so the AI
        // (or a hand-written file) can reference headings by id alone.
        const headingByKey = new Map<string, HeadingNode>();
        for (const f of files) {
          for (const h of f.heading_index ?? []) {
            const node: HeadingNode = {
              level: h.level,
              text: h.text,
              position: h.position,
              fileId: f.id,
              fileTitle: f.title ?? 'Untitled file',
            };
            headingByKey.set(hKey(node), node);
          }
        }

        const resolveHeading = (entry: any): HeadingNode | null => {
          if (typeof entry === 'string') return headingByKey.get(entry.trim()) ?? null;
          if (entry && typeof entry === 'object') {
            if (typeof entry.id === 'string') {
              const byId = headingByKey.get(entry.id.trim());
              if (byId) return byId;
            }
          }
          return null;
        };

        const unresolved: string[] = [];

        // Per-heading AI-authored content overrides, collected while building the tree.
        // Shape: fileId → hKey → topicId → { topicTitle, content } (matches f.content).
        const inlineContent = new Map<string, Record<string, Record<string, { topicTitle: string; content: string }>>>();
        const addContent = (fileId: string, hk: string, topicId: string, topicTitle: string, content: string) => {
          let byHk = inlineContent.get(fileId);
          if (!byHk) { byHk = {}; inlineContent.set(fileId, byHk); }
          const perTopic = byHk[hk] ?? (byHk[hk] = {});
          perTopic[topicId] = { topicTitle, content };
        };

        // Per-heading AI-authored comments, same shape but keyed by { topicTitle, comment }
        // to match f.comments.
        const inlineComments = new Map<string, Record<string, Record<string, { topicTitle: string; comment: string }>>>();
        const inlineImages = new Map<string, Record<string, Record<string, { topicTitle: string; images: ImageBuckets }>>>();
        const addComment = (fileId: string, hk: string, topicId: string, topicTitle: string, comment: string) => {
          let byHk = inlineComments.get(fileId);
          if (!byHk) { byHk = {}; inlineComments.set(fileId, byHk); }
          const perTopic = byHk[hk] ?? (byHk[hk] = {});
          perTopic[topicId] = { topicTitle, comment };
        };

        // Append/merge the payload into the existing structure, matched by title path:
        // unit title → chapter title → topic title (case-insensitive, trimmed). Existing
        // nodes are reused so their ids stay stable and previously-saved overrides remain
        // attached; missing nodes are created. Headings are unioned per topic (deduped by
        // hKey), so re-uploading a batch never duplicates.
        const norm = (s: any) => String(s ?? '').trim().toLowerCase();

        // Start from the current structure for 'append' — unless it's just the pristine
        // placeholder (a single empty unit from the initial state). 'replace' begins fresh.
        const pristine = units.length === 1
          && !units[0].title.trim()
          && units[0].chapters.every(c => !c.title.trim()
            && c.topics.every(t => !t.title.trim() && t.headings.length === 0));
        const mergedUnits: AuthorUnit[] = (mode === 'replace' || pristine)
          ? []
          : JSON.parse(JSON.stringify(units));

        for (const pu of payload.units as any[]) {
          let eu = mergedUnits.find(u => pu.id && u.id === pu.id) ?? mergedUnits.find(u => norm(u.title) === norm(pu.title));
          if (!eu) { eu = { id: typeof pu.id === 'string' && pu.id ? pu.id : uid(), title: pu.title ?? '', chapters: [], expanded: true }; mergedUnits.push(eu); }
          else eu.expanded = true;

          for (const pc of (pu.chapters ?? []) as any[]) {
            let ec = eu.chapters.find(c => pc.id && c.id === pc.id) ?? eu.chapters.find(c => norm(c.title) === norm(pc.title));
            if (!ec) {
              ec = {
                id: typeof pc.id === 'string' && pc.id ? pc.id : uid(),
                title: pc.title ?? '',
                description: typeof pc.description === 'string' ? pc.description : '',
                objectives: Array.isArray(pc.objectives) ? pc.objectives : [],
                prerequisites: Array.isArray(pc.prerequisites) ? pc.prerequisites : [],
                topics: [],
                open: true,
              };
              eu.chapters.push(ec);
            } else {
              ec.open = true;
              if (typeof pc.description === 'string' && pc.description.trim()) ec.description = pc.description;
              if (Array.isArray(pc.objectives) && pc.objectives.length > 0) ec.objectives = pc.objectives;
              if (Array.isArray(pc.prerequisites) && pc.prerequisites.length > 0) ec.prerequisites = pc.prerequisites;
            }

            for (const pt of (pc.topics ?? []) as any[]) {
              let et = ec.topics.find(t => pt.id && t.id === pt.id) ?? ec.topics.find(t => norm(t.title) === norm(pt.title));
              if (!et) {
                et = { id: typeof pt.id === 'string' ? pt.id : uid(), title: pt.title ?? '', headings: [], open: true };
                ec.topics.push(et);
              } else {
                et.open = true;
              }
              // Reuse the matched topic's id so content/comment overrides key off the
              // same topicId the structure uses (across batches, not just this upload).
              const topicId = et.id;
              const topicTitle = et.title;
              if (Array.isArray(pt.segments)) {
                const segments = mode === 'append' ? [...(et.segments ?? [])] : [];
                for (const segment of pt.segments) {
                  const existing = segments.find((item) => segment.id ? item.id === segment.id : norm(item.title) === norm(segment.title));
                  if (existing) Object.assign(existing, segment, { id: existing.id || segment.id || outlineId() });
                  else segments.push({ ...segment, id: typeof segment.id === 'string' && segment.id ? segment.id : outlineId() });
                }
                et.segments = segments;
              }

              for (const entry of (pt.headings ?? []) as any[]) {
                const node = resolveHeading(entry);
                if (!node) {
                  unresolved.push(typeof entry === 'string' ? entry : (entry?.id ?? JSON.stringify(entry)));
                  continue;
                }
                if (!et.headings.some(h => hKey(h) === hKey(node))) et.headings.push(node);
                // Optional AI-authored content + comment for this heading under this topic.
                if (entry && typeof entry === 'object') {
                  if (typeof entry.content === 'string' && entry.content.trim())
                    addContent(node.fileId, hKey(node), topicId, topicTitle, entry.content);
                  if (typeof entry.comment === 'string' && entry.comment.trim())
                    addComment(node.fileId, hKey(node), topicId, topicTitle, entry.comment);
                  const images = normImages(entry.images);
                  if (images.content.length || images.question.length) {
                    const byHeading = inlineImages.get(node.fileId) ?? {};
                    const perTopic = byHeading[hKey(node)] ?? {};
                    perTopic[topicId] = { topicTitle, images };
                    byHeading[hKey(node)] = perTopic;
                    inlineImages.set(node.fileId, byHeading);
                  }
                }
              }
            }
          }
        }

        setUnits(withOutlineDraftIds(mergedUnits));

        if (unresolved.length > 0) {
          console.warn('Bibliography import: unresolved heading ids', unresolved);
        }

        // Merge annotations (from fileMeta) and AI content/comment overrides into each file.
        const fileMeta: any[] = Array.isArray(payload.fileMeta) ? payload.fileMeta : [];
        const touchedFileIds = new Set<string>([
          ...fileMeta.map((m: any) => m?.id).filter(Boolean),
          ...inlineContent.keys(),
          ...inlineComments.keys(),
          ...inlineImages.keys(),
        ]);

        if (touchedFileIds.size > 0) {
          // Build the final content blob per file: start from fileMeta.content (if provided),
          // else the file's current content, then layer the AI overrides on top.
          const nextContentByFile = new Map<string, any>();
          for (const fid of inlineContent.keys()) {
            const meta = fileMeta.find((m: any) => m.id === fid);
            const current = files.find(f => f.id === fid);
            const base = parseComments((meta?.content ?? current?.content) as any);
            const merged: Record<string, any> = { ...base };
            for (const [hk, perTopic] of Object.entries(inlineContent.get(fid)!)) {
              merged[hk] = { ...(merged[hk] ?? {}), ...perTopic };
            }
            nextContentByFile.set(fid, merged);
          }

          // Same for comments.
          const nextCommentsByFile = new Map<string, any>();
          for (const fid of inlineComments.keys()) {
            const meta = fileMeta.find((m: any) => m.id === fid);
            const current = files.find(f => f.id === fid);
            const base = parseComments((meta?.comments ?? current?.comments) as any);
            const merged: Record<string, any> = { ...base };
            for (const [hk, perTopic] of Object.entries(inlineComments.get(fid)!)) {
              merged[hk] = { ...(merged[hk] ?? {}), ...perTopic };
            }
            nextCommentsByFile.set(fid, merged);
          }

          // Update local files state immediately.
          const nextImagesByFile = new Map<string, any>();
          for (const [fileId, headings] of inlineImages) {
            const meta = fileMeta.find((entry: any) => entry.id === fileId);
            const images = structuredClone(meta?.images ?? files.find((file) => file.id === fileId)?.images ?? {});
            for (const [heading, topics] of Object.entries(headings)) images[heading] = { ...(images[heading] ?? {}), ...topics };
            nextImagesByFile.set(fileId, images);
          }
          setFiles(prev => prev.map(f => {
            if (!touchedFileIds.has(f.id)) return f;
            const meta = fileMeta.find((m: any) => m.id === f.id);
            return {
              ...f,
              comments:      nextCommentsByFile.get(f.id) ?? meta?.comments ?? f.comments,
              images:        nextImagesByFile.get(f.id) ?? meta?.images ?? f.images,
              content:       nextContentByFile.get(f.id) ?? meta?.content ?? f.content,
              miscellaneous: meta?.miscellaneous ?? f.miscellaneous,
            };
          }));

          // Push to Supabase when online.
          if (online) {
            await Promise.all([...touchedFileIds].map(async (fid) => {
              const meta = fileMeta.find((m: any) => m.id === fid);
              const patch: Record<string, any> = { updated_at: new Date().toISOString() };
              if (nextCommentsByFile.has(fid)) patch.comments      = nextCommentsByFile.get(fid);
              else if (meta?.comments != null) patch.comments      = meta.comments;
              if (nextImagesByFile.has(fid)) patch.images = nextImagesByFile.get(fid);
              else if (meta?.images != null) patch.images = meta.images;
              if (meta?.miscellaneous != null) patch.miscellaneous = meta.miscellaneous;
              if (nextContentByFile.has(fid))  patch.content       = nextContentByFile.get(fid);
              else if (meta?.content  != null) patch.content       = meta.content;
              if (Object.keys(patch).length > 1)
                await supabase.from('Aura_Bibliography').update(patch).eq('id', fid);
            }));
          }
        }

        return unresolved.length;
      }
    }
  }, [online, files, parseComments, units]);

  // Apply a payload handed back from the JSON import page (once data has loaded).
  useEffect(() => {
    if (loading || hasAppliedImport.current) return;
    const state = location.state as { importedBibJson?: any; importMode?: 'append' | 'replace' } | null;
    if (!state?.importedBibJson) return;
    hasAppliedImport.current = true;
    // Clear history state so a refresh/back doesn't re-import.
    window.history.replaceState({}, '');
    (async () => {
      try {
        const skipped = await applyImportedPayload(state.importedBibJson, state.importMode ?? 'append');
        if (skipped > 0) {
          setTimeout(() => alert(`Imported, but ${skipped} heading id(s) could not be matched to a loaded book and were skipped. Make sure the same book(s) are open here.`), 50);
        }
      } catch (err: any) {
        alert(err?.message ?? 'Import failed.');
      }
    })();
  }, [loading, location.state, applyImportedPayload]);


  const moveTopic = useCallback((chapterId: string, from: number, to: number) => {
    setUnits(prev => prev.map(u => ({
      ...u,
      chapters: u.chapters.map(c => {
        if (c.id !== chapterId || to < 0 || to >= c.topics.length) return c;
        const arr = c.topics.slice();
        const [x] = arr.splice(from, 1);
        arr.splice(to, 0, x);
        return { ...c, topics: arr };
      }),
    })));
  }, []);

  const moveChapter = useCallback((unitId: string, from: number, to: number) => {
    setUnits(prev => prev.map(u => {
      if (u.id !== unitId || to < 0 || to >= u.chapters.length) return u;
      const arr = u.chapters.slice();
      const [x] = arr.splice(from, 1);
      arr.splice(to, 0, x);
      return { ...u, chapters: arr };
    }));
  }, []);

  const moveUnit = useCallback((from: number, to: number) => {
    setUnits(prev => {
      if (to < 0 || to >= prev.length) return prev;
      const arr = prev.slice();
      const [x] = arr.splice(from, 1);
      arr.splice(to, 0, x);
      return arr;
    });
  }, []);

  // Flat list of all topics across the builder — used for the topic dropdown.
  // Set of hKeys that are assigned to at least one topic in the builder.
  const assignedHeadingKeys = useMemo(() => {
    const s = new Set<string>();
    units.forEach(u => (u.chapters ?? []).forEach(c => (c.topics ?? []).forEach(t => (t.headings ?? []).forEach(h => s.add(hKey(h))))));
    return s;
  }, [units]);

  const allTopics = useMemo(() =>
    units.flatMap(u => u.chapters.flatMap(c =>
      c.topics.map(t => ({
        id: t.id,
        title: t.title || '(Untitled topic)',
        chapterTitle: c.title || '(Untitled chapter)',
        unitTitle: u.title || '(Untitled unit)',
      }))
    )), [units]);

  // Parse comments JSONB — Supabase may return it as a pre-serialized string
  // if the column was originally inserted with a double-stringify.
  // Merged comments: "hKey::topicId" → { comment, topicTitle }
  // DB stores: comments[hKey][topicId] = { topicTitle, comment }
  const allComments = useMemo(() => {
    const map: Record<string, { comment: string; topicTitle: string }> = {};
    for (const f of files) {
      if (!f.comments) continue;
      const parsed = parseComments(f.comments);
      for (const [hk, perTopic] of Object.entries(parsed)) {
        if (typeof perTopic === 'object' && perTopic !== null) {
          for (const [tid, val] of Object.entries(perTopic as Record<string, any>)) {
            if (val?.comment) {
              map[`${hk}::${tid}`] = { comment: val.comment, topicTitle: val.topicTitle ?? '' };
              // Title-keyed fallback so comments survive even when topic ids
              // change across reloads (legacy rows had ephemeral ids).
              if (val.topicTitle) {
                map[`${hk}::title::${val.topicTitle}`] = { comment: val.comment, topicTitle: val.topicTitle };
              }
            }
          }
        }
      }
    }
    return map;
  }, [files, parseComments]);

  // Whether a heading has at least one comment (any topic).
  const headingHasAnyComment = useCallback((h: HeadingNode) =>
    Object.keys(allComments).some(k => k.startsWith(`${hKey(h)}::`)),
  [allComments]);

  // Resolve a heading+topic comment, trying the stable topic id first then
  // the topic-title fallback (handles ids that changed across reloads).
  const commentFor = useCallback((h: { fileId: string; position: number }, topicId: string, topicTitle: string): string | undefined =>
    allComments[`${hKey(h)}::${topicId}`]?.comment
    ?? (topicTitle ? allComments[`${hKey(h)}::title::${topicTitle}`]?.comment : undefined),
  [allComments]);

  // ── Images: read helpers (mirror of comments) — defined before
  //    serializeTopicData since it references imagesFor. DB stores:
  //    images[hKey][topicId] = { topicTitle, images: string[] }
  const allImages = useMemo(() => {
    const map: Record<string, { images: ImageBuckets; topicTitle: string }> = {};
    for (const f of files) {
      if (!f.images) continue;
      const parsed = parseComments(f.images as any);
      for (const [hk, perTopic] of Object.entries(parsed)) {
        if (typeof perTopic === 'object' && perTopic !== null) {
          for (const [tid, val] of Object.entries(perTopic as Record<string, any>)) {
            const imgs = normImages(val?.images);
            if (bucketsCount(imgs)) {
              map[`${hk}::${tid}`] = { images: imgs, topicTitle: val.topicTitle ?? '' };
              if (String(val.topicTitle ?? '').trim()) {
                map[`${hk}::title::${String(val.topicTitle).trim()}`] = { images: imgs, topicTitle: val.topicTitle };
              }
            }
          }
        }
      }
    }
    return map;
  }, [files, parseComments]);

  const headingHasAnyImage = useCallback((h: HeadingNode) =>
    Object.keys(allImages).some(k => k.startsWith(`${hKey(h)}::`)),
  [allImages]);

  const imagesFor = useCallback((h: { fileId: string; position: number }, topicId: string, topicTitle: string): ImageBuckets => {
    const key = hKey(h);
    // Strict per header *and* per topic: 1) exact topic-id match, 2) topic-title
    // fallback (ids change across reloads). Never another topic's images — a shared
    // header can carry different images in each topic.
    const exact = allImages[`${key}::${topicId}`]?.images;
    if (exact && bucketsCount(exact)) return exact;
    const byTitle = topicTitle.trim() ? allImages[`${key}::title::${topicTitle.trim()}`]?.images : undefined;
    if (byTitle && bucketsCount(byTitle)) return byTitle;
    return EMPTY_BUCKETS;
  }, [allImages]);

  // ── Miscellaneous: per-file Set of headingKeys flagged as "misc". ───────────
  const miscByFile = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const f of files) {
      map.set(f.id, new Set(Array.isArray(f.miscellaneous) ? f.miscellaneous : []));
    }
    return map;
  }, [files]);

  const isMiscellaneous = useCallback((h: HeadingNode) =>
    !!miscByFile.get(h.fileId)?.has(hKey(h)),
  [miscByFile]);

  // All headings across ALL files, excluding miscellaneous ones (used by AI wizard for discovery).
  const allSourceHeadings = useMemo<HeadingNode[]>(() =>
    parsedFiles.flatMap(f => {
      const miscSet = miscByFile.get(f.id) ?? new Set<string>();
      return (f.heading_index ?? [])
        .map(h => ({ ...h, fileId: f.id, fileTitle: f.title ?? 'Untitled file' }))
        .filter(h => !miscSet.has(hKey(h)));
    }),
  [parsedFiles, miscByFile]);

  const toggleMiscellaneous = useCallback(async (heading: HeadingNode) => {
    const file = files.find(f => f.id === heading.fileId);
    if (!file) return;
    const key = hKey(heading);
    const current = Array.isArray(file.miscellaneous) ? file.miscellaneous : [];
    const next = current.includes(key) ? current.filter(k => k !== key) : [...current, key];
    if (online) {
      const { error } = await supabase.from('Aura_Bibliography')
        .update({ miscellaneous: next, updated_at: new Date().toISOString() })
        .eq('id', file.id);
      if (!error) updateFileLocal(file.id, { miscellaneous: next });
    } else {
      updateFileLocal(file.id, { miscellaneous: next });
      if (sourceId && source) cache.set(cacheKeys.bibSource(sourceId), { source, files: files.map(f2 => f2.id === file.id ? { ...f2, miscellaneous: next } : f2), units });
    }
  }, [files, online, sourceId, source, units]);

  // ── Content overrides: teacher-highlighted slice of a heading's content,
  //    stored per heading per topic in Aura_Bibliography.content. Re-synced into
  //    final_structure exactly like comments/images. Empty ⇒ no override (the
  //    full section content is used on extract). DB shape:
  //    content[hKey][topicId] = { topicTitle, content }
  const allContentOverrides = useMemo(() => {
    const map: Record<string, { content: string; topicTitle: string }> = {};
    for (const f of files) {
      if (!f.content) continue;
      const parsed = parseComments(f.content as any);
      for (const [hk, perTopic] of Object.entries(parsed)) {
        if (typeof perTopic === 'object' && perTopic !== null) {
          for (const [tid, val] of Object.entries(perTopic as Record<string, any>)) {
            if (typeof val?.content === 'string' && val.content.trim()) {
              map[`${hk}::${tid}`] = { content: val.content, topicTitle: val.topicTitle ?? '' };
              if (val.topicTitle) {
                map[`${hk}::title::${val.topicTitle}`] = { content: val.content, topicTitle: val.topicTitle };
              }
            }
          }
        }
      }
    }
    return map;
  }, [files, parseComments]);

  const contentOverrideFor = useCallback((h: { fileId: string; position: number }, topicId: string, topicTitle: string): string | undefined =>
    allContentOverrides[`${hKey(h)}::${topicId}`]?.content
    ?? (topicTitle ? allContentOverrides[`${hKey(h)}::title::${topicTitle}`]?.content : undefined),
  [allContentOverrides]);

  const headingHasContentOverride = useCallback((h: { fileId: string; position: number }, topicId: string, topicTitle: string) =>
    contentOverrideFor(h, topicId, topicTitle) !== undefined,
  [contentOverrideFor]);

  const headingHasAnyContent = useCallback((h: HeadingNode) =>
    Object.keys(allContentOverrides).some(k => k.startsWith(`${hKey(h)}::`)),
  [allContentOverrides]);

  const saveContentOverride = useCallback(async (heading: { fileId: string; position: number }, topicId: string, topicTitle: string, slice: string | null) => {
    if (!heading?.fileId || !topicId) return;
    const file = files.find(f => f.id === heading.fileId);
    if (!file) return;
    setSavingHighlight(true);
    const hk = hKey(heading);
    const existing = parseComments(file.content as any);
    const perTopic = { ...(existing[hk] ?? {}) };
    if (slice && slice.trim()) {
      perTopic[topicId] = { topicTitle, content: slice };
    } else {
      delete perTopic[topicId];
    }
    const updated = Object.keys(perTopic).length
      ? { ...existing, [hk]: perTopic }
      : Object.fromEntries(Object.entries(existing).filter(([k]) => k !== hk));
    if (online) {
      const { error } = await supabase.from('Aura_Bibliography')
        .update({ content: updated, updated_at: new Date().toISOString() })
        .eq('id', file.id);
      if (!error) updateFileLocal(file.id, { content: updated as any });
    } else {
      updateFileLocal(file.id, { content: updated as any });
      if (sourceId && source) cache.set(cacheKeys.bibSource(sourceId), { source, files: files.map(f2 => f2.id === file.id ? { ...f2, content: updated as any } : f2), units });
    }
    setSavingHighlight(false);
  }, [files, online, sourceId, source, units]);

  // Highlight draft <-> stored markdown-bullet conversions.
  const mdBulletsToDraft = useCallback((md?: string): string =>
    (md ?? '')
      .split('\n')
      .map(l => l.replace(/^\s*[-*]\s+/, '').trimEnd())
      .filter(l => l.trim())
      .join('\n'),
  []);

  const draftToMdBullets = useCallback((draft: string): string =>
    draft.split('\n').map(l => l.trim()).filter(Boolean)
      .map(l => (l.startsWith('- ') ? l : `- ${l}`)).join('\n'),
  []);

  // Append a highlighted slice to the draft: unrelated paragraphs/lines become
  // separate bullet lines (each line is one bullet in the textarea).
  const appendHighlightToDraft = useCallback((slice: string) => {
    const parts = slice
      .split(/\n{2,}/)                       // paragraph breaks → separate bullets
      .map(p => p.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    if (!parts.length) return;
    setHighlightDraft(prev => {
      const lines = prev ? prev.split('\n').filter(l => l.trim()) : [];
      for (const p of parts) if (!lines.includes(p)) lines.push(p);
      return lines.join('\n');
    });
  }, []);

  // Serialize a topic's headings into the persisted `data` shape:
  //   { coordinates: { fileId, position, level, text }, comment, content, images }
  // Comment, content (override) & images are re-pulled live via coordinates, so
  // editing them auto-updates final_structure on next save.
  const serializeTopicData = useCallback((topic: { id: string; title: string; headings: any[] }) =>
    topic.headings.map((h: any) => {
      const coordinates = h.coordinates ?? (
        typeof h.fileId === 'string' && typeof h.position === 'number'
          ? { fileId: h.fileId, position: h.position, level: h.level, text: h.text }
          : null
      );
      let comment = h.comment ?? null;
      let images: ImageBuckets = normImages(h.images);
      let content = h.content ?? '';
      if (coordinates) {
        const live = commentFor(coordinates, topic.id, topic.title);
        if (live !== undefined) comment = live;
        images = imagesFor(coordinates, topic.id, topic.title);
        const override = contentOverrideFor(coordinates, topic.id, topic.title);
        if (override !== undefined) content = override;
      }
      return { coordinates, comment, content, images };
    }),
  [commentFor, imagesFor, contentOverrideFor]);

  const saveComment = useCallback(async (heading: HeadingNode, topicId: string, topicTitle: string, text: string) => {
    if (!heading || !topicId) return;
    const file = files.find(f => f.id === heading.fileId);
    if (!file) return;
    setSavingComment(true);
    const hk = hKey(heading);
    const existing = parseComments(file.comments);
    const perTopic = { ...(existing[hk] ?? {}) };
    if (text.trim()) {
      perTopic[topicId] = { topicTitle, comment: text.trim() };
    } else {
      delete perTopic[topicId];
    }
    const updated = Object.keys(perTopic).length
      ? { ...existing, [hk]: perTopic }
      : Object.fromEntries(Object.entries(existing).filter(([k]) => k !== hk));
    if (online) {
      const { error } = await supabase.from('Aura_Bibliography')
        .update({ comments: updated, updated_at: new Date().toISOString() })
        .eq('id', file.id);
      if (!error) updateFileLocal(file.id, { comments: updated as any });
    } else {
      updateFileLocal(file.id, { comments: updated as any });
      if (sourceId && source) cache.set(cacheKeys.bibSource(sourceId), { source, files: files.map(f2 => f2.id === file.id ? { ...f2, comments: updated as any } : f2), units });
    }
    setSavingComment(false);
    setCommentBoxOpen(false);
  }, [files, online, sourceId, source, units]);

  // ── AI Wizard callbacks ────────────────────────────────────────────────────
  const wizardAssignHeadings = useCallback((topicId: string, headings: HeadingNode[]) => {
    setUnits(prev => prev.map(u => ({
      ...u,
      chapters: u.chapters.map(c => ({
        ...c,
        topics: c.topics.map(t => {
          if (t.id !== topicId) return t;
          const existing = new Set(t.headings.map(hKey));
          return { ...t, headings: [...t.headings, ...headings.filter(h => !existing.has(hKey(h)))] };
        }),
      })),
    })));
  }, []);

  const wizardAbsorbHeadings = useCallback((topicId: string, absorbedHKs: string[]) => {
    const toRemove = new Set(absorbedHKs);
    setUnits(prev => prev.map(u => ({
      ...u,
      chapters: u.chapters.map(c => ({
        ...c,
        topics: c.topics.map(t =>
          t.id !== topicId ? t : { ...t, headings: t.headings.filter(h => !toRemove.has(hKey(h))) }
        ),
      })),
    })));
  }, []);

  // ── Images: exact mirror of comments, but stores an array of image URLs ─────
  // (allImages / headingHasAnyImage / imagesFor are defined ABOVE
  //  serializeTopicData so it can reference imagesFor.)
  const saveImages = useCallback(async (heading: HeadingNode, topicId: string, topicTitle: string, buckets: ImageBuckets) => {
    if (!heading || !topicId) return;
    const file = files.find(f => f.id === heading.fileId);
    if (!file) return;
    setSavingImages(true);
    const hk = hKey(heading);
    const existing = parseComments(file.images as any);
    const perTopic = { ...(existing[hk] ?? {}) };
    if (bucketsCount(buckets)) {
      perTopic[topicId] = { topicTitle, images: buckets };
    } else {
      delete perTopic[topicId];
    }
    const updated = Object.keys(perTopic).length
      ? { ...existing, [hk]: perTopic }
      : Object.fromEntries(Object.entries(existing).filter(([k]) => k !== hk));
    if (online) {
      const { error } = await supabase.from('Aura_Bibliography')
        .update({ images: updated, updated_at: new Date().toISOString() })
        .eq('id', file.id);
      if (!error) updateFileLocal(file.id, { images: updated as any });
    } else {
      updateFileLocal(file.id, { images: updated as any });
      if (sourceId && source) cache.set(cacheKeys.bibSource(sourceId), { source, files: files.map(f2 => f2.id === file.id ? { ...f2, images: updated as any } : f2), units });
    }
    setSavingImages(false);
  }, [files, online, sourceId, source, units]);

  // Upload one or more image files to the (private) bibliography bucket.
  // Returns R2 public URLs.
  const uploadImages = useCallback(async (heading: HeadingNode, category: ImageCategory, fileArr: File[]): Promise<string[]> => {
    const r2Folder = category === 'question' ? 'Bibliography/Images/Question' : 'Bibliography/Images/Content';
    const urls: string[] = [];
    for (const file of fileArr) {
      try {
        const url = await uploadToR2(file, r2Folder);
        urls.push(url);
      } catch (err: any) {
        console.error('[images] upload failed:', err.message);
      }
    }
    return urls;
  }, []);

  const cleanMarkdown = useCallback((raw: string): string =>
    raw
      .replace(/<page_number>\s*(\d+)\s*<\/page_number>/gi,
        (_m, n) => `\n\n<p class="text-center text-[10px] font-bold uppercase tracking-[0.15em] text-slate-300 my-4">— page ${n} —</p>\n\n`)
      .replace(/<\/?(page_number|page_footer|page_header)[^>]*>/gi, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  , []);

  // Pull lines under a heading, up to the next heading of equal/shallower level.
  const sliceSection = useCallback((markdown: string, level: number, position: number): string => {
    const lines = markdown.split('\n');
    const out: string[] = [];
    for (let i = position + 1; i < lines.length; i++) {
      const m = lines[i].match(/^(#{1,6})\s+(.+)$/);
      if (m && m[1].length <= level) break;
      out.push(lines[i]);
    }
    return out.join('\n').trim();
  }, []);

  // Download (and cache) a given file's markdown. Checks localStorage when offline.
  const getMarkdown = useCallback(async (fileId: string): Promise<string> => {
    const file = files.find(f => f.id === fileId);
    if (!file?.markdown_storage_path) throw new Error('Parsed document not available for this file.');
    const mdPath = file.markdown_storage_path;
    // Cache is keyed by the path/URL (not fileId) so swapping a row's
    // markdown_storage_path (Supabase bucket path → R2 URL) automatically
    // busts any stale cached copy and fetches from the new location.
    if (markdownCacheRef.current.has(mdPath)) return markdownCacheRef.current.get(mdPath)!;
    // Try localStorage cache (written after first online download)
    const lsCached = cache.get<string>(cacheKeys.bibMarkdown(mdPath));
    if (lsCached) { markdownCacheRef.current.set(mdPath, lsCached); return lsCached; }
    if (!online) throw new Error('Offline — markdown not cached yet. Visit while online first.');
    // fetchBibMarkdown fetches from R2 when mdPath is a full URL, else Supabase.
    const text = await fetchBibMarkdown(mdPath);
    markdownCacheRef.current.set(mdPath, text);
    cache.set(cacheKeys.bibMarkdown(mdPath), text);
    return text;
  }, [files, online]);

  // Headings + content export — writes exactly the headings shown in the pane's
  // Extracted + Unextracted regions for one book (miscellaneous headings are excluded,
  // matching the pane). Each block carries the same id the frontend uses (fileId:position)
  // and content fetched the same way the content view does. Pass 'all' to export every book.
  const handleDownloadHeadingsContent = useCallback(async (target: FileRow | FileRow[] | 'all') => {
    const targetFiles = target === 'all' ? parsedFiles : Array.isArray(target) ? target : [target];
    setBookPickerOpen(false);
    setSelectedBookIds(new Set());
    setExportingHeadings(true);
    setHeadingsExportBusyId(target === 'all' ? '__all__' : Array.isArray(target) ? '__subset__' : target.id);
    try {
      // Fetch each target file's markdown in parallel; hits the in-memory cache first.
      const mdMap = new Map<string, string>();
      await Promise.all(
        targetFiles.map(async (file) => {
          // markdownCacheRef is populated as the user browses content; falls through
          // to a storage download only if not yet loaded.
          try { mdMap.set(file.id, await getMarkdown(file.id)); } catch { /* skip */ }
        })
      );

      const blocks: string[] = [];
      for (const file of targetFiles) {
        const markdown = mdMap.get(file.id) ?? '';
        for (const raw of file.heading_index ?? []) {
          const h = { ...raw, fileId: file.id, fileTitle: file.title ?? 'Untitled file' } as HeadingNode;
          // Exclude miscellaneous — the pane only lists Extracted + Unextracted here.
          if (isMiscellaneous(h)) continue;
          const id = hKey({ fileId: file.id, position: h.position });
          const content = markdown ? sliceSection(markdown, h.level, h.position) : '';
          blocks.push(`${'#'.repeat(h.level)} ${h.text}\nid: ${id}\n\n${content}`);
        }
      }

      if (!blocks.length) { alert('No headings found for this book.'); return; }

      const label = target === 'all'
        ? (source?.name ?? 'all-books')
        : Array.isArray(target)
        ? `${target.length}-books`
        : (target.title ?? 'export');
      const blob = new Blob([blocks.join('\n\n---\n\n')], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `headings-${sanitize(label)}-${new Date().toISOString().slice(0, 10)}.md`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExportingHeadings(false);
      setHeadingsExportBusyId(null);
    }
  }, [parsedFiles, getMarkdown, sliceSection, source, isMiscellaneous]);

  // Loads raw markdown slices for the current heading + any selected additional headings.
  // selectedHKeys = hKeys of headings to absorb (excludes the host/current heading).
  const insertRawForTopic = useCallback(async (
    hostHeading: HeadingNode,
    topicId: string,
    selectedHKeys: Set<string>,
  ) => {
    setInsertingRaw(true);
    setLoadRawOpen(false);
    try {
      // Find all headings in this topic to maintain document order
      let topicHeadings: HeadingNode[] = [];
      outer: for (const unit of units) {
        for (const chapter of unit.chapters) {
          for (const topic of chapter.topics) {
            if (topic.id === topicId) { topicHeadings = topic.headings; break outer; }
          }
        }
      }
      // Build ordered list: host heading first, then selected ones in topic order
      const hostKey = hKey(hostHeading);
      const ordered = [
        hostHeading,
        ...topicHeadings.filter(h => selectedHKeys.has(hKey(h)) && hKey(h) !== hostKey),
      ];
      const parts: string[] = [];
      for (const h of ordered) {
        try {
          const md = await getMarkdown(h.fileId);
          const slice = sliceSection(md, h.level, h.position);
          if (slice.trim()) parts.push(`## ${h.text}\n\n${slice}`);
        } catch {}
      }
      if (parts.length) {
        setHighlightDraft(parts.join('\n\n---\n\n'));
        setRawContentMode(true);
        // Track absorbed headings (everything except the host)
        setAbsorbedHKeys(ordered.slice(1).map(h => hKey(h)));
      }
    } finally {
      setInsertingRaw(false);
    }
  }, [units, getMarkdown, sliceSection]);

  // Sends the current textarea content to AI for refinement and puts the result back.
  const refineContentWithAi = useCallback(async (rawContent: string, topicTitle: string) => {
    if (!rawContent.trim()) return;
    setRefining(true);
    try {
      const prompt = [
        `You are a curriculum content editor. Refine the raw textbook content below for the topic "${topicTitle}".`,
        '',
        'Rules:',
        '- Preserve all key educational concepts, facts, and examples from the source',
        '- Remove redundancy, page artifacts, navigation text, and formatting noise',
        '- Ensure logical flow and coherent structure throughout',
        '- Keep and improve markdown formatting (bullets, bold, headers where appropriate)',
        '- Do not introduce any new information not present in the source',
        '- Return only the refined content — no explanations, no preamble',
        '',
        'Raw content:',
        rawContent,
      ].join('\n');
      const { data, error } = await supabase.functions.invoke('gemini-chat', { body: { prompt } });
      if (error || !data?.text) throw new Error(error?.message ?? 'AI refinement failed');
      setHighlightDraft(data.text.trim());
    } catch (e: any) {
      console.error('[refineContentWithAi]', e?.message);
    }
    setRefining(false);
  }, []);

  const refineCommentWithAi = useCallback(async (
    heading: HeadingNode,
    topicTitle: string,
    currentComment: string,
  ) => {
    setRefiningComment(true);
    try {
      let rawContent = '';
      try {
        const md = await getMarkdown(heading.fileId);
        rawContent = sliceSection(md, heading.level, heading.position);
      } catch { /* proceed with empty content */ }

      const prompt = [
        `You are a surgical proofreader. You make the minimum possible changes to fix errors. The output must look almost identical to the input.`,
        '',
        `Section heading: "${heading.text}"`,
        `Topic: "${topicTitle}"`,
        '',
        `--- AUTHOR'S COMMENT (do not restructure this) ---`,
        currentComment.trim() || '(empty)',
        `--- END OF COMMENT ---`,
        '',
        rawContent.trim()
          ? `--- SECTION CONTENT (factual ground truth only) ---\n${rawContent}\n--- END OF SECTION CONTENT ---`
          : '',
        '',
        'ALLOWED changes (surgical, word-level only):',
        '- Fix a misspelled word',
        '- Fix a grammar mistake in a sentence',
        '- Correct a factually wrong word or phrase using the section content',
        '- Append a short sentence at the end of an existing paragraph if an important fact from the section content is completely missing',
        '',
        'FORBIDDEN — do not do any of these under any circumstance:',
        '- Do NOT reorder sentences or paragraphs',
        '- Do NOT change "Explain that..." to a statement — if the author wrote instructional directives, keep them word-for-word',
        '- Do NOT convert bullet points to prose or prose to bullet points',
        '- Do NOT rephrase a sentence that has no error',
        '- Do NOT change passive voice to active or vice versa',
        '- Do NOT remove any sentence the author wrote',
        '- Do NOT add a preamble, summary, or explanation to your output',
        '',
        'Return only the corrected comment. If there is nothing to fix, return the comment unchanged.',
      ].filter(Boolean).join('\n');

      const { data, error } = await supabase.functions.invoke('gemini-chat', { body: { prompt } });
      if (error || !data?.text) throw new Error(error?.message ?? 'AI refinement failed');
      setCommentDraft(data.text.trim());
    } catch (e: any) {
      console.error('[refineCommentWithAi]', e?.message);
    }
    setRefiningComment(false);
  }, [getMarkdown, sliceSection]);

  const openPreview = useCallback(async (heading: HeadingNode, topicId = '') => {
    setPreviewHeading(heading);
    setPreviewTopicId(topicId);
    setPreviewFileOpen(false);
    setPreviewError(null);
    setCommentBoxOpen(false);
    setCommentTopicId('');
    setCommentDraft('');
    setImageBoxOpen(false);
    setImageTopicId('');
    setImageCategory('content');
    setHighlightBoxOpen(false);
    setHighlightTopicId('');
    setHighlightDraft('');
    setLoadRawOpen(false);
    setRawSelectedHKeys(new Set());
    setAbsorbedHKeys([]);
    setRawContentMode(false);
    setPreviewLoading(true);
    try {
      const md = await getMarkdown(heading.fileId);
      setPreviewContent(cleanMarkdown(sliceSection(md, heading.level, heading.position)));
    } catch (e: any) {
      setPreviewError(e?.message ?? 'Could not load content.');
      setPreviewContent('');
    } finally {
      setPreviewLoading(false);
    }
  }, [getMarkdown, cleanMarkdown, sliceSection]);

  // ── Restore unit/chapter/topic tree from a final_structure array ─────────
  const restoreUnits = useCallback((fstruct: any[]) => {
    fstruct = withOutlineDraftIds(fstruct);
    isInitialLoad.current = true;
    setUnits(fstruct.map((u: any) => ({
      id: typeof u.id === 'string' ? u.id : uid(),
      ...(typeof u.domain_id === 'string' ? { domainId: u.domain_id } : {}),
      ...(typeof u.unit_id === 'string' ? { unitId: u.unit_id } : {}),
      ...(typeof u.workflow_key === 'string' ? { workflowKey: u.workflow_key } : {}),
      title: u.unit ?? '',
      expanded: true,
      chapters: (u.chapters ?? []).map((c: any) => ({
        id: typeof c.id === 'string' ? c.id : uid(),
        title: c.chapter ?? '',
        description: typeof c.description === 'string' ? c.description : '',
        objectives: Array.isArray(c.objectives) ? c.objectives : [],
        prerequisites: Array.isArray(c.prerequisites) ? c.prerequisites : [],
        open: true,
        topics: (c.topics ?? []).map((t: any) => ({
          id: typeof t.id === 'string' ? t.id : uid(),
          title: typeof t.title === 'string' ? t.title : (t.title?.name ?? ''),
          ...(Array.isArray(t.segments) ? { segments: t.segments } : {}),
          headings: (t.data ?? t.headings ?? []).map((h: any) =>
            h?.coordinates
              ? { ...h.coordinates, comment: h.comment, content: h.content, coordinates: h.coordinates }
              : h
          ) as HeadingNode[],
        })),
      })),
    })));
    const hasContent = fstruct.some((u: any) =>
      (u.chapters ?? []).some((c: any) =>
        (c.topics ?? []).some((t: any) =>
          (t.data ?? t.headings ?? []).some((h: any) => h && ('content' in h || h.coordinates))
        )
      )
    );
    if (hasContent) setExtracted(fstruct);
  }, []);


  // ── Load source + files ──────────────────────────────────────────────────
  // ── Load source + files ──────────────────────────────────────────────────
  const loadSource = useCallback(async () => {
    if (!sourceId) return;
    setLoading(true);
    setFailed(false);

    if (!online) {
      const hit = cache.get<{ source: any; files: FileRow[]; units: AuthorUnit[] }>(cacheKeys.bibSource(sourceId));
      if (hit) {
        setSource(hit.source);
        setFiles(hit.files);
        isInitialLoad.current = true;
        setUnits(withOutlineDraftIds(hit.units).map(u => ({ ...u, id: u.id || uid(), expanded: u.expanded ?? true, chapters: (u.chapters ?? []).map(c => ({ ...c, id: c.id || uid(), open: c.open ?? true, topics: (c.topics ?? []).map(t => ({ ...t, id: typeof t.id === 'string' ? t.id : uid(), headings: Array.isArray(t.headings) ? t.headings : [], open: t.open ?? true })) })) })));
        setFromCache(true);
      } else {
        setFailed(true);
      }
      setLoading(false);
      return;
    }

    const { data: src, error: srcErr } = await supabase
      .from('Aura_Source')
      .select('id, name, final_structure')
      .eq('id', sourceId)
      .single();
    if (srcErr || !src) { setFailed(true); setLoading(false); return; }
    setSource(src as any);

    const { data: fs, error: fErr } = await supabase
      .from('Aura_Bibliography')
      .select('id, title, authors, edition, year, publisher, isbn, format, notes, parse_status, parse_error, file_storage_path, markdown_storage_path, heading_index, comments, images, miscellaneous, content')
      .eq('source_id', sourceId)
      .order('created_at', { ascending: true });
    if (fErr) { setFailed(true); setLoading(false); return; }
    const fileRows = (fs ?? []) as FileRow[];
    setFiles(fileRows);

    // Restore the authored outline from final_structure, if present.
    const fstruct = src.final_structure;
    if (fstruct && Array.isArray(fstruct) && fstruct.length > 0) {
      restoreUnits(fstruct);
    }

    setFromCache(false);
    setLoading(false);
  }, [sourceId, online, restoreUnits]);

  // Write cache after every successful online load (triggered via useEffect after state settles)
  useEffect(() => {
    if (!sourceId || !source || loading || fromCache) return;
    cache.set(cacheKeys.bibSource(sourceId), { source, files, units });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  useEffect(() => { loadSource(); }, [loadSource]);

  // Realtime: per-file parse_status / heading_index updates.
  useEffect(() => {
    if (!sourceId || !online) return;
    const channel = supabase.channel('bib-author-files')
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'Aura_Bibliography',
        filter: `source_id=eq.${sourceId}`,
      }, (payload) => {
        const row = (payload.new ?? payload.old) as any;
        setFiles(prev => {
          if (payload.eventType === 'DELETE') return prev.filter(f => f.id !== row.id);
          const exists = prev.some(f => f.id === row.id);
          const next: FileRow = {
            id: row.id, title: row.title ?? null,
            authors: row.authors ?? null, edition: row.edition ?? null, year: row.year ?? null,
            publisher: row.publisher ?? null, isbn: row.isbn ?? null, format: row.format ?? null,
            notes: row.notes ?? null,
            parse_status: row.parse_status, parse_error: row.parse_error ?? null,
            file_storage_path: row.file_storage_path ?? null,
            markdown_storage_path: row.markdown_storage_path ?? null,
            heading_index: row.heading_index ?? null,
            comments: row.comments ?? null,
            images: row.images ?? null,
            content: row.content ?? null,
            miscellaneous: row.miscellaneous ?? null,
          };
          return exists ? prev.map(f => (f.id === row.id ? { ...f, ...next } : f)) : [...prev, next];
        });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [sourceId, online]);

  // ── Drive the step-wise parse function for files still 'parsing'. ─────────
  const parsingIds = useMemo(
    () => files.filter(f => f.parse_status === 'parsing').map(f => f.id),
    [files],
  );
  const parsingKey = parsingIds.join(',');
  useEffect(() => {
    if (parsingIds.length === 0 || !online) return;
    const tick = () => {
      parsingIds.forEach(async (id) => {
        const res = await stepBibliographyParse(id);
        if (res.status === 'parsed' || res.status === 'done') {
          const { data: fresh } = await supabase
            .from('Aura_Bibliography')
            .select('id, title, authors, edition, year, publisher, isbn, format, notes, parse_status, parse_error, file_storage_path, markdown_storage_path, heading_index, comments, images, miscellaneous, content')
            .eq('id', id)
            .maybeSingle();
          if (fresh) {
            setFiles(prev => prev.map(f => (f.id === id ? { ...f, ...(fresh as FileRow) } : f)));
          }
        } else if (res.status === 'error') {
          setFiles(prev => prev.map(f => (f.id === id ? {
            ...f,
            parse_status: 'error',
            parse_error: res.error ?? f.parse_error ?? 'Parse failed',
          } : f)));
          if (res.error) {
            toast.error(res.error);
          }
        }
      });
    };
    tick();
    const t = setInterval(tick, 12000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsingKey, online]);

  // ── Auto-save: debounce every units change → write to Aura_Source ──────────
  useEffect(() => {
    // Skip the very first render (units just loaded from DB — don't re-write).
    if (isInitialLoad.current) { isInitialLoad.current = false; return; }
    if (!sourceId) return;
    // When offline, just update the localStorage cache — no Supabase write.
    if (!online) {
      if (sourceId && source) cache.set(cacheKeys.bibSource(sourceId), { source, files, units });
      setAutoSaveStatus('idle');
      return;
    }
    setAutoSaveStatus('pending');
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(async () => {
      // Unit/chapter/topic ids are permanent keys (they pair rows in the DB); segments ride along.
      const outline = units.map(u => ({
        id: u.id,
        ...(u.domainId ? { domain_id: u.domainId } : {}),
        ...(u.unitId ? { unit_id: u.unitId } : {}),
        ...(u.workflowKey ? { workflow_key: u.workflowKey } : {}),
        unit: u.title,
        chapters: u.chapters.map(c => ({
          id: c.id,
          chapter: c.title,
          description: typeof c.description === 'string' ? c.description : '',
          objectives: Array.isArray(c.objectives) ? c.objectives : [],
          prerequisites: Array.isArray(c.prerequisites) ? c.prerequisites : [],
          topics: c.topics.map(t => ({ id: t.id, title: t.title, data: serializeTopicData(t), ...(t.segments ? { segments: t.segments } : {}) })),
        })),
      }));
      const { error } = await supabase.from('Aura_Source')
        .update({ final_structure: withIndexIds(outline), updated_at: new Date().toISOString() })
        .eq('id', sourceId);
      setAutoSaveStatus(error ? 'error' : 'saved');
      if (!error) setTimeout(() => setAutoSaveStatus('idle'), 2000);
    }, 1500);
    return () => { if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [units, online]);

  // ── Save authored outline to the parent source ────────────────────────────
  const buildOutline = useCallback(() => units.map(u => ({
    id: u.id,
    ...(u.domainId ? { domain_id: u.domainId } : {}),
    ...(u.unitId ? { unit_id: u.unitId } : {}),
    ...(u.workflowKey ? { workflow_key: u.workflowKey } : {}),
    unit: u.title,
    chapters: u.chapters.map(c => ({
      id: c.id,
      chapter: c.title,
      description: typeof c.description === 'string' ? c.description : '',
      objectives: Array.isArray(c.objectives) ? c.objectives : [],
      prerequisites: Array.isArray(c.prerequisites) ? c.prerequisites : [],
      topics: c.topics.map(t => ({ id: t.id, title: t.title, data: serializeTopicData(t), ...(Array.isArray(t.segments) ? { segments: t.segments } : {}) })),
    })),
  })), [units, serializeTopicData]);

  // ── Save edited extracted content back to Aura_Source.final_structure ───────
  const saveExtractedContent = async (structure: any[]) => {
    if (!sourceId) return;
    setSavingContent(true);
    const { error } = await supabase.from('Aura_Source')
      .update({ final_structure: withIndexIds(structure), updated_at: new Date().toISOString() })
      .eq('id', sourceId);
    if (!error) {
      setExtracted(structure);
      setSource(prev => prev ? { ...prev, final_structure: structure } : prev);
    }
    setSavingContent(false);
  };

  const updateExtractedHeading = useCallback((
    uIdx: number, cIdx: number, tIdx: number, hIdx: number,
    field: 'comment' | 'content', value: string
  ) => {
    setEditedContent(prev => {
      const s = prev ? JSON.parse(JSON.stringify(prev)) : JSON.parse(JSON.stringify(extracted ?? []));
      const topic = s[uIdx].chapters[cIdx].topics[tIdx];
      const arr = topic.data ?? topic.headings;
      arr[hIdx][field] = value;
      return s;
    });
  }, [extracted]);

  const handleSave = async () => {
    if (!sourceId) return;
    if (!online) {
      if (source) cache.set(cacheKeys.bibSource(sourceId), { source, files, units });
      setSaveError("Offline — use Download JSON to preserve changes.");
      return;
    }
    setSaving(true);
    setSaveError(null);
    const { error } = await supabase.from('Aura_Source')
      .update({ final_structure: withIndexIds(buildOutline()), updated_at: new Date().toISOString() })
      .eq('id', sourceId);
    setSaving(false);
    if (error) setSaveError("Couldn't save. Please try again.");
  };

  // ── Extract content (client-side, purely algorithmic) ─────────────────────
  const handleExtract = async () => {
    if (!sourceId) return;
    setExtracting(true);
    setSaveError(null);
    try {
      // Ensure every referenced file's markdown is downloaded.
      // Only fetch files for headings that have a fileId (draft or coordinates-restored).
      // Headings without a fileId (old extracted shape) already carry their content.
      const fileIds = new Set<string>();
      units.forEach(u => u.chapters.forEach(c => c.topics.forEach(t =>
        t.headings.forEach((h: any) => { if (typeof h.fileId === 'string') fileIds.add(h.fileId); })
      )));
      const mdByFile = new Map<string, string>();
      for (const fid of fileIds) {
        try { mdByFile.set(fid, await getMarkdown(fid)); } catch { /* file not yet parsed; use stored content */ }
      }

      const result = units.map(u => ({
        id: u.id,
        ...(u.domainId ? { domain_id: u.domainId } : {}),
        ...(u.unitId ? { unit_id: u.unitId } : {}),
        ...(u.workflowKey ? { workflow_key: u.workflowKey } : {}),
        unit: u.title,
        chapters: u.chapters.map(c => ({
          id: c.id,
          chapter: c.title,
          description: typeof c.description === 'string' ? c.description : '',
          objectives: Array.isArray(c.objectives) ? c.objectives : [],
          prerequisites: Array.isArray(c.prerequisites) ? c.prerequisites : [],
          topics: c.topics.map(t => {
            const sortedHeadings = t.headings.slice().sort((a, b) =>
              a.fileId === b.fileId ? a.position - b.position : a.fileTitle.localeCompare(b.fileTitle));
            return {
              id: t.id,
              title: t.title,
              ...(t.segments ? { segments: t.segments } : {}),
              data: sortedHeadings.map((h: any) => {
                const hasCoords = typeof h.fileId === 'string' && typeof h.position === 'number';
                const md = hasCoords ? mdByFile.get(h.fileId) : null;
                // A saved highlight override wins; else re-slice the whole
                // section from markdown; else keep stored content.
                const override = hasCoords ? contentOverrideFor(h, t.id, t.title) : undefined;
                const content = override !== undefined
                  ? override
                  : (hasCoords && md ? sliceSection(md, h.level, h.position) : (h.content ?? ''));
                const comment = hasCoords
                  ? (commentFor(h, t.id, t.title) ?? null)
                  : (h.comment ?? null);
                const images = hasCoords
                  ? imagesFor(h, t.id, t.title)
                  : normImages(h.images);
                const coordinates = hasCoords
                  ? { fileId: h.fileId, position: h.position, level: h.level, text: h.text }
                  : (h.coordinates ?? null);
                return { coordinates, comment, content, images };
              }),
            };
          }),
        })),
      }));

      if (online) {
        const { error } = await supabase.from('Aura_Source')
          .update({ final_structure: withIndexIds(result), updated_at: new Date().toISOString() })
          .eq('id', sourceId);
        if (error) throw new Error(error.message);
      } else if (sourceId && source) {
        cache.set(cacheKeys.bibSource(sourceId), { source, files, units });
      }
      setExtracted(result);
      setSource(prev => prev ? { ...prev, final_structure: result } : prev);
    } catch (e: any) {
      setSaveError(e?.message ?? 'Extraction failed.');
    } finally {
      setExtracting(false);
    }
  };

  // ── Add more files to this source ──────────────────────────────────────────
  const handleAddFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list || list.length === 0 || !sourceId) return;
    const picked = Array.from(list);
    e.target.value = '';
    setAddingFiles(true);
    const { data: { user } } = await supabase.auth.getUser();

    for (const file of picked) {
      const res = await insertAndUploadBibliographyFile({
        sourceId,
        userId: user?.id,
        file,
      });
      if (!res.ok) {
        toast.error(`Couldn't upload "${file.name}": ${res.error}`);
      }
    }

    setAddingFiles(false);
    loadSource();
  };

  const [retryingFileId, setRetryingFileId] = useState<string | null>(null);

  const handleRetryFileParse = async (file: FileRow) => {
    setRetryingFileId(file.id);
    const res = await retryBibliographyParse(file.id);
    setRetryingFileId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    updateFileLocal(file.id, { parse_status: 'parsing', parse_error: null });
    toast.success(`Retrying "${file.title ?? 'file'}"…`);
  };

  // ── Per-file metadata edit / delete ────────────────────────────────────────
  const updateFileLocal = (fileId: string, patch: Partial<FileRow>) =>
    setFiles(prev => prev.map(f => (f.id === fileId ? { ...f, ...patch } : f)));

  const removeHeadingForever = async (
    unitId: string, chapterId: string, topicId: string, heading: HeadingNode
  ) => {
    const file = files.find(f => f.id === heading.fileId);
    if (file) {
      const hk = hKey(heading);
      const existingComments = parseComments(file.comments);
      const commentsPerTopic = { ...(existingComments[hk] ?? {}) };
      delete commentsPerTopic[topicId];
      const updatedComments = Object.keys(commentsPerTopic).length
        ? { ...existingComments, [hk]: commentsPerTopic }
        : Object.fromEntries(Object.entries(existingComments).filter(([k]) => k !== hk));
      const existingContent = parseComments(file.content as any);
      const contentPerTopic = { ...(existingContent[hk] ?? {}) };
      delete contentPerTopic[topicId];
      const updatedContent = Object.keys(contentPerTopic).length
        ? { ...existingContent, [hk]: contentPerTopic }
        : Object.fromEntries(Object.entries(existingContent).filter(([k]) => k !== hk));
      const existingImages = parseComments(file.images as any);
      const imagesPerTopic = { ...(existingImages[hk] ?? {}) };
      delete imagesPerTopic[topicId];
      const updatedImages = Object.keys(imagesPerTopic).length
        ? { ...existingImages, [hk]: imagesPerTopic }
        : Object.fromEntries(Object.entries(existingImages).filter(([k]) => k !== hk));
      if (online) {
        await supabase.from('Aura_Bibliography')
          .update({ comments: updatedComments, content: updatedContent, images: updatedImages, updated_at: new Date().toISOString() })
          .eq('id', file.id);
      }
      updateFileLocal(file.id, { comments: updatedComments as any, content: updatedContent as any, images: updatedImages as any });
    }
    setUnits(prev => prev.map(u => u.id !== unitId ? u : {
      ...u, chapters: u.chapters.map(c => c.id !== chapterId ? c : {
        ...c, topics: c.topics.map(t => t.id !== topicId ? t : {
          ...t, headings: t.headings.filter((h: HeadingNode) => hKey(h) !== hKey(heading)),
        }),
      }),
    }));
    setHeadingDeleteDropdown(null);
  };

  const saveFileMeta = async (file: FileRow) => {
    setSavingFileId(file.id);
    await supabase.from('Aura_Bibliography').update({
      title: file.title?.trim() || null,
      authors: file.authors?.trim() || null,
      edition: file.edition?.trim() || null,
      year: file.year?.trim() || null,
      publisher: file.publisher?.trim() || null,
      isbn: file.isbn?.trim() || null,
      format: file.format || 'Textbook',
      notes: file.notes?.trim() || null,
      updated_at: new Date().toISOString(),
    }).eq('id', file.id);
    setSavingFileId(null);
  };

  const deleteFile = async (file: FileRow) => {
    setDeletingFileId(file.id);

    // Storage first (R2 + legacy bucket); the row is only removed if every object is gone.
    const res = await deleteBibliographyFile(file.id);
    if (!res.ok) {
      toast.error(`Couldn't delete "${file.title ?? 'file'}". ${res.error}`);
      setDeletingFileId(null);
      return;
    }
    if (file.markdown_storage_path) markdownCacheRef.current.delete(file.markdown_storage_path);
    setFiles(prev => prev.filter(f => f.id !== file.id));
    setDeletingFileId(null);
    setFileToDelete(null);
    setDeleteConfirmText('');
  };

  // ── Unit/chapter mutations ─────────────────────────────────────────────────
  const updateUnit = (id: string, patch: Partial<AuthorUnit>) =>
    setUnits(prev => prev.map(u => u.id === id ? { ...u, ...patch } : u));
  const removeUnit = (id: string) => setUnits(prev => prev.filter(u => u.id !== id));
  const removeUnitChapters = (id: string) =>
    setUnits(prev => prev.map(u => u.id === id ? { ...u, chapters: [] } : u));
  const removeUnitTopics = (id: string) =>
    setUnits(prev => prev.map(u => u.id === id
      ? { ...u, chapters: u.chapters.map(c => ({ ...c, topics: [] })) } : u));
  const removeUnitHeadings = (id: string) =>
    setUnits(prev => prev.map(u => u.id === id
      ? { ...u, chapters: u.chapters.map(c => ({ ...c, topics: c.topics.map(t => ({ ...t, headings: [] })) })) } : u));

  const updateChapter = (uId: string, cId: string, patch: Partial<AuthorChapter>) =>
    setUnits(prev => prev.map(u => u.id === uId
      ? { ...u, chapters: u.chapters.map(c => c.id === cId ? { ...c, ...patch } : c) } : u));
  const removeChapter = (uId: string, cId: string) =>
    setUnits(prev => prev.map(u => u.id === uId ? { ...u, chapters: u.chapters.filter(c => c.id !== cId) } : u));
  const addChapter = (uId: string) =>
    setUnits(prev => prev.map(u => u.id === uId ? { ...u, chapters: [...u.chapters, mkChapter()], expanded: true } : u));

  const updateTopic = (uId: string, cId: string, tId: string, patch: Partial<AuthorTopic>) =>
    setUnits(prev => prev.map(u => u.id !== uId ? u : {
      ...u, chapters: u.chapters.map(c => c.id !== cId ? c : {
        ...c, topics: c.topics.map(t => t.id === tId ? { ...t, ...patch } : t),
      }),
    }));
  const removeTopic = (uId: string, cId: string, tId: string) =>
    setUnits(prev => prev.map(u => u.id !== uId ? u : {
      ...u, chapters: u.chapters.map(c => c.id !== cId ? c : {
        ...c, topics: c.topics.filter(t => t.id !== tId),
      }),
    }));
  const addTopic = (uId: string, cId: string) =>
    setUnits(prev => prev.map(u => u.id !== uId ? u : {
      ...u, chapters: u.chapters.map(c => c.id !== cId ? c : {
        ...c, topics: [...c.topics, mkTopic()],
      }),
    }));

  const changeSegments = (topicId: string, change: (current: NonNullable<AuthorTopic['segments']>) => NonNullable<AuthorTopic['segments']>) =>
    setUnits(current => current.map(unit => ({ ...unit, chapters: unit.chapters.map(chapter => ({
      ...chapter, topics: chapter.topics.map(topic => topic.id === topicId ? { ...topic, segments: change(topic.segments ?? []) } : topic),
    })) })));

  if (failed) return <SlowLoadFallback onRetry={loadSource} />;
  if (loading || !source) return <BibliographyDetailSkeleton />;

  const anyProcessing = files.some(f => ['uploading', 'parsing'].includes(f.parse_status));
  const anyReady = allHeadings.length > 0;
  const hasStructure = units.some(u => u.title || u.chapters.some(c => c.title || c.topics.some(t => t.headings.length > 0)));
  const canExtract = anyReady && hasStructure;

  const unitCount = units.length;
  const chapterCount = units.reduce((a, u) => a + u.chapters.length, 0);
  const topicCount = units.reduce((a, u) => a + u.chapters.reduce((b, c) => b + c.topics.length, 0), 0);
  const headingCount = units.reduce((a, u) => a + u.chapters.reduce((b, c) => b + c.topics.reduce((d, t) => d + t.headings.length, 0), 0), 0);
  const stats = [

    { label: 'Units',     value: String(unitCount),    icon: <Layers size={13} strokeWidth={2.5} />,   tone: 'text-amber-600 bg-amber-50' },
    { label: 'Chapters',  value: String(chapterCount), icon: <BookOpen size={13} strokeWidth={2.5} />, tone: 'text-violet-600 bg-violet-50' },
    { label: 'Topics',    value: String(topicCount),   icon: <Hash size={13} strokeWidth={2.5} />,     tone: 'text-sky-600 bg-sky-50' },
    { label: 'Headings',  value: String(headingCount), icon: <Hash size={13} strokeWidth={2.5} />,     tone: 'text-slate-600 bg-slate-50' },
  ];

  return (
    <>
    <div className="min-h-screen bg-gradient-to-b from-slate-50/80 via-white to-white">
      {confirmHost}

      {/* Book picker for the "Headings + content" export */}
      <AnimatePresence>
        {bookPickerOpen && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => { if (!exportingHeadings) { setBookPickerOpen(false); setSelectedBookIds(new Set()); } }}
          >
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.18 }}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-md bg-white rounded-3xl shadow-2xl ring-1 ring-slate-200 overflow-hidden"
            >
              <div className="flex items-start justify-between px-5 pt-5 pb-3">
                <div>
                  <h3 className="text-sm font-black text-slate-900">Export headings + content</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">Select one or more books to combine into one export. Miscellaneous headings are excluded.</p>
                </div>
                <button type="button" onClick={() => { if (!exportingHeadings) { setBookPickerOpen(false); setSelectedBookIds(new Set()); } }}
                  className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors flex-shrink-0">
                  <X size={15} strokeWidth={2.5} />
                </button>
              </div>

              <div className="max-h-[50vh] overflow-y-auto px-3 pb-2 space-y-1">
                {parsedFiles.map(file => {
                  const checked = selectedBookIds.has(file.id);
                  const count = (file.heading_index ?? [])
                    .filter(h => !isMiscellaneous({ ...h, fileId: file.id, fileTitle: file.title ?? '' } as HeadingNode)).length;
                  return (
                    <label key={file.id}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-colors ${checked ? 'bg-orange-50 ring-1 ring-orange-200' : 'hover:bg-slate-50'} ${exportingHeadings ? 'opacity-50 pointer-events-none' : ''}`}
                    >
                      <input type="checkbox" checked={checked}
                        onChange={e => setSelectedBookIds(prev => {
                          const next = new Set(prev);
                          e.target.checked ? next.add(file.id) : next.delete(file.id);
                          return next;
                        })}
                        className="w-4 h-4 rounded accent-orange-500 flex-shrink-0"
                      />
                      <span className="w-8 h-8 rounded-lg bg-orange-50 flex items-center justify-center flex-shrink-0">
                        <FileText size={14} strokeWidth={2.5} className="text-orange-500" />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-xs font-bold text-slate-800 truncate">{file.title ?? 'Untitled file'}</span>
                        <span className="block text-[10px] font-semibold text-slate-400">{count} heading{count === 1 ? '' : 's'}</span>
                      </span>
                    </label>
                  );
                })}
              </div>

              <div className="px-3 pb-4 pt-2 border-t border-slate-100 mt-1 flex flex-col gap-2">
                <button type="button"
                  onClick={() => {
                    const selected = parsedFiles.filter(f => selectedBookIds.has(f.id));
                    if (!selected.length) return;
                    handleDownloadHeadingsContent(selected.length === parsedFiles.length ? 'all' : selected);
                  }}
                  disabled={exportingHeadings || selectedBookIds.size === 0}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-gradient-to-br from-orange-500 to-amber-500 shadow-md hover:shadow-lg transition-all disabled:opacity-40"
                >
                  {exportingHeadings && headingsExportBusyId === '__subset__'
                    ? <Loader2 size={14} className="animate-spin" />
                    : <Download size={14} strokeWidth={2.5} />}
                  {selectedBookIds.size > 0 ? `Export ${selectedBookIds.size} book${selectedBookIds.size === 1 ? '' : 's'}` : 'Select books above'}
                </button>
                {parsedFiles.length > 1 && (
                  <button type="button"
                    onClick={() => handleDownloadHeadingsContent('all')}
                    disabled={exportingHeadings}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-all disabled:opacity-50"
                  >
                    {headingsExportBusyId === '__all__'
                      ? <Loader2 size={14} className="animate-spin" />
                      : <Download size={14} strokeWidth={2.5} />}
                    Export all books
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-6xl mx-auto px-4 md:px-6 py-6 md:py-8 pb-32 md:pb-24">

        {/* Hidden multi-file input for "Add files" */}
        <input ref={addFileInputRef} type="file" multiple accept=".pdf,.docx,.doc,.txt" className="sr-only" onChange={handleAddFiles} />

        {/* Back + title */}


        {saveError && (
          <div className="mb-4 px-4 py-3 rounded-2xl bg-rose-50 ring-1 ring-rose-100 text-rose-700 text-sm font-medium flex items-center gap-2">
            <AlertCircle size={14} strokeWidth={2.5} /> {saveError}
          </div>
        )}

        {/* No files / still parsing notice */}
        {files.length === 0 ? (
          <div className="text-center py-20 rounded-[2rem] border-2 border-dashed border-slate-200 bg-white">
            <FileText size={28} className="text-slate-300 mx-auto mb-3" />
            <p className="font-bold text-slate-700">No files in this source yet</p>
            <p className="text-sm text-slate-400 mt-1 mb-5">Upload one or more textbooks to start authoring.</p>
            <button
              onClick={() => addFileInputRef.current?.click()}
              disabled={addingFiles}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white text-sm font-bold shadow-md shadow-orange-200 hover:shadow-lg transition-all disabled:opacity-60"
            >
              {addingFiles ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} strokeWidth={2.5} />}
              {addingFiles ? 'Adding…' : 'Add files'}
            </button>
          </div>
        ) : !anyReady && anyProcessing ? (
          <div className="text-center py-20 rounded-[2rem] border-2 border-dashed border-slate-200 bg-white">
            <Loader2 size={28} className="animate-spin text-orange-400 mx-auto mb-3" />
            <p className="font-bold text-slate-700">Parsing in progress…</p>
            <p className="text-sm text-slate-400 mt-1">Headings will appear here as each file finishes parsing.</p>
          </div>
        ) : (
        <>
        {/* Sticky toolbar */}
        <div className="sticky top-3 z-30 mb-6">
          <div className="bg-white/85 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-200/40 p-2 flex items-center gap-2 flex-wrap">
            <div className="hidden sm:flex items-center gap-1 flex-1 min-w-0 overflow-x-auto">
              {stats.map(s => (
                <div key={s.label} className="flex items-center gap-2 px-3 h-10 rounded-xl bg-slate-50/80 border border-slate-100 flex-shrink-0">
                  <span className={`w-6 h-6 rounded-lg flex items-center justify-center ${s.tone}`}>{s.icon}</span>
                  <span className="text-sm font-black text-slate-900">{s.value}</span>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">{s.label}</span>
                </div>
              ))}
            </div>

            {files.length > 0 && (
              <motion.button whileTap={{ scale: 0.95 }} onClick={() => setFilesPanelOpen(true)}
                title="Manage files"
                className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 transition-all flex-shrink-0"
              >
                <FileText size={17} strokeWidth={2.5} />
                <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-orange-500 text-white text-[9px] font-extrabold flex items-center justify-center leading-none">
                  {files.length}
                </span>
              </motion.button>
            )}

            <motion.button whileTap={{ scale: 0.95 }} onClick={() => addFileInputRef.current?.click()}
              disabled={addingFiles || !online} title={online ? 'Add files' : 'Cannot add files while offline'}
              className="flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md shadow-orange-200 bg-gradient-to-br from-orange-500 to-amber-500 hover:shadow-lg transition-all flex-shrink-0 disabled:opacity-40"
            >
              {addingFiles ? <Loader2 size={17} className="animate-spin" /> : <Upload size={17} strokeWidth={2.5} />}
            </motion.button>

            {/* Import JSON (paste or upload) — opens its own page */}
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={() => navigate(`/subjects/${subjectId}/bibliography/${sourceId}/import`)}
              title="Import JSON — paste or upload"
              className="flex items-center justify-center w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition-all flex-shrink-0"
            >
              <FileJson size={17} strokeWidth={2.5} />
            </motion.button>

            {/* Download / Upload JSON */}
            <div ref={exportMenuRef} className="relative flex-shrink-0">
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => setExportMenuOpen(o => !o)}
                title="Download / Upload JSON"
                className="flex items-center justify-center w-10 h-10 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 transition-all"
              >
                <Download size={17} strokeWidth={2.5} />
              </motion.button>
              <AnimatePresence>
                {exportMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    transition={{ duration: 0.12 }}
                    className="absolute right-0 top-full mt-1.5 w-64 bg-white rounded-2xl shadow-xl ring-1 ring-slate-200 overflow-hidden z-40"
                  >
                    {/* Titles only */}
                    <div className="px-3 pt-2.5 pb-1">
                      <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Titles only</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">Units, chapters &amp; topics — no heading refs or annotations</p>
                    </div>
                    <button type="button" onClick={handleDownloadJsonSlim}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors border-b border-slate-100">
                      <Download size={13} strokeWidth={2.5} className="text-slate-400" /> Download
                    </button>

                    {/* Full */}
                    <div className="px-3 pt-2.5 pb-1">
                      <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">With headings &amp; annotations</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">Includes heading refs, contents, comments &amp; images</p>
                    </div>
                    <button type="button" onClick={handleDownloadJson}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors border-b border-slate-100">
                      <Download size={13} strokeWidth={2.5} className="text-slate-400" /> Download
                    </button>

                    {/* Headings + content */}
                    <div className="px-3 pt-2.5 pb-1">
                      <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Headings + content</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">Every heading with its body text — id, level, text, content</p>
                    </div>
                    <button type="button"
                      onClick={() => { setExportMenuOpen(false); setBookPickerOpen(true); }}
                      disabled={exportingHeadings || parsedFiles.length === 0}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50">
                      {exportingHeadings
                        ? <Loader2 size={13} strokeWidth={2.5} className="text-slate-400 animate-spin" />
                        : <Download size={13} strokeWidth={2.5} className="text-slate-400" />}
                      {exportingHeadings ? 'Exporting…' : 'Choose book…'}
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <motion.button whileTap={{ scale: 0.95 }} onClick={handleSave} disabled={saving || autoSaveStatus === 'pending'}
              aria-label="Save structure" title="Save"
              className={`${autoSaveStatus === 'idle' ? 'ml-auto' : ''} flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md transition-all flex-shrink-0 disabled:opacity-60 ${
                autoSaveStatus === 'saved' ? 'bg-gradient-to-br from-emerald-500 to-emerald-600 shadow-emerald-200' :
                autoSaveStatus === 'error' ? 'bg-gradient-to-br from-rose-500 to-rose-600 shadow-rose-200' :
                'bg-gradient-to-br from-slate-800 to-slate-950 shadow-slate-300'
              } hover:shadow-lg`}
            >
              {(saving || autoSaveStatus === 'pending')
                ? <Loader2 size={17} className="animate-spin" />
                : autoSaveStatus === 'saved'
                ? <Check size={17} strokeWidth={3} />
                : autoSaveStatus === 'error'
                ? <AlertCircle size={17} strokeWidth={2.5} />
                : <Save size={17} strokeWidth={2.5} />}
            </motion.button>

            <motion.button whileTap={{ scale: 0.95 }} onClick={() => setUnits(prev => [...prev, mkUnit()])}
              aria-label="Add Unit" title="Add Unit"
              className="flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md shadow-orange-200 bg-gradient-to-br from-orange-500 to-amber-500 hover:shadow-lg transition-all flex-shrink-0"
            >
              <Plus size={17} strokeWidth={3} />
            </motion.button>

            <motion.button whileTap={{ scale: 0.95 }} onClick={handleExtract}
              disabled={extracting || !canExtract} title={extracting ? 'Extracting…' : 'Extract content'}
              className="flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md shadow-violet-200 bg-gradient-to-br from-violet-600 to-violet-600 hover:shadow-lg transition-all flex-shrink-0 disabled:opacity-50"
            >
              {extracting ? <Loader2 size={17} className="animate-spin" /> : <Sparkles size={17} strokeWidth={2.5} />}
            </motion.button>

          </div>

          {/* Mobile stats row */}
          <div className="sm:hidden mt-2 bg-white/85 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-200/40 p-2 flex items-center gap-1 overflow-x-auto">
            {stats.map(s => (
              <div key={s.label} className="flex items-center gap-2 px-3 h-10 rounded-xl bg-slate-50/80 border border-slate-100 flex-1 min-w-0 justify-center">
                <span className={`w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 ${s.tone}`}>{s.icon}</span>
                <span className="text-sm font-black text-slate-900">{s.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Offline banner */}
        {!online && (
          <div className="mb-4 flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-sm font-semibold">
            <span className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0" />
            Offline mode — changes are local only. Download JSON to preserve your work.
          </div>
        )}

        {/* ── View tab switcher ─────────────────────────────────────────────── */}
        {extracted && (
          <div className="flex items-center gap-1.5 mb-5 p-1 bg-slate-100/80 rounded-2xl w-fit">
            <button
              onClick={() => setPageView('builder')}
              className={`flex items-center gap-1.5 h-8 px-4 rounded-xl text-xs font-bold transition-all ${pageView === 'builder' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              <Layers size={12} strokeWidth={2.5} />
              Builder
            </button>
            <button
              onClick={() => setPageView('content')}
              className={`flex items-center gap-1.5 h-8 px-4 rounded-xl text-xs font-bold transition-all ${pageView === 'content' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              <Eye size={12} strokeWidth={2.5} />
              Content
            </button>
          </div>
        )}


        {/* ── Content view: editable extracted final_structure ─────────────── */}
        {pageView === 'content' && extracted && (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-bold text-slate-700">
                Extracted content — edit comments or content directly, then save.
              </p>
              <button
                onClick={() => saveExtractedContent(editedContent ?? extracted)}
                disabled={savingContent || !editedContent}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-gradient-to-br from-violet-600 to-violet-600 text-white text-xs font-bold shadow-md shadow-violet-200 hover:shadow-lg transition-all disabled:opacity-50"
              >
                {savingContent ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} strokeWidth={2.5} />}
                {savingContent ? 'Saving…' : 'Save edits'}
              </button>
            </div>

            {(editedContent ?? extracted).map((unit: any, uIdx: number) => (
              <div key={uIdx} className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
                {/* Unit header */}
                <div className="flex items-center gap-3 px-5 py-3 bg-slate-50/60 border-b border-slate-100">
                  <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-orange-500 to-amber-500 text-white text-[11px] font-extrabold flex items-center justify-center flex-shrink-0 shadow-sm">
                    {uIdx + 1}
                  </span>
                  <span className="text-sm font-bold text-slate-800">{unit.unit}</span>
                </div>

                {(unit.chapters ?? []).map((chapter: any, cIdx: number) => (
                  <div key={cIdx} className="border-t border-slate-50">
                    {/* Chapter header */}
                    <div className="flex items-center gap-2 px-5 py-2 bg-slate-50/30">
                      <BookOpen size={12} strokeWidth={2.5} className="text-slate-400 flex-shrink-0" />
                      <span className="text-xs font-bold text-slate-600">{chapter.chapter}</span>
                    </div>

                    {(chapter.topics ?? []).map((topic: any, tIdx: number) => (
                      <div key={tIdx} className="border-t border-slate-50 pl-8 pr-5 py-3 space-y-3">
                        {/* Topic title */}
                        <p className="text-xs font-bold text-orange-600 flex items-center gap-1.5">
                          <span className="w-1 h-1 rounded-full bg-orange-400 flex-shrink-0" />
                          {topic.title}
                        </p>

                        {(topic.data ?? topic.headings ?? []).map((h: any, hIdx: number) => (
                          <div key={hIdx} className="rounded-xl border border-slate-100 overflow-hidden">
                            {/* Comment */}
                            <div className="px-3 py-2 bg-amber-50/60 border-b border-amber-100">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600 mb-1 flex items-center gap-1">
                                <MessageSquare size={9} strokeWidth={2.5} /> Comment
                              </p>
                              <textarea
                                rows={2}
                                defaultValue={h.comment ?? ''}
                                onChange={e => updateExtractedHeading(uIdx, cIdx, tIdx, hIdx, 'comment', e.target.value)}
                                className="w-full bg-transparent outline-none text-xs text-amber-800 resize-none placeholder:text-amber-300 leading-relaxed"
                                placeholder="No comment yet…"
                              />
                            </div>
                            {/* Content */}
                            {(() => {
                              const hkey = `${uIdx}-${cIdx}-${tIdx}-${hIdx}`;
                              const rawEdit = rawEditKeys.has(hkey);
                              const hasSel = contentSel?.key === hkey && !!contentSel.text.trim();
                              const toggleRaw = () => setRawEditKeys(prev => {
                                const next = new Set(prev);
                                if (next.has(hkey)) next.delete(hkey); else next.add(hkey);
                                return next;
                              });
                              const trimToSelection = () => {
                                if (!hasSel) return;
                                const slice = rawSliceForSelection(h.content ?? '', contentSel!.text) ?? contentSel!.text;
                                updateExtractedHeading(uIdx, cIdx, tIdx, hIdx, 'content', slice);
                                setContentSel(null);
                                window.getSelection()?.removeAllRanges();
                              };
                              return (
                                <div className="px-3 py-2">
                                  <div className="flex items-center justify-between gap-2 mb-1">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Content</p>
                                    <div className="flex items-center gap-1.5">
                                      {!rawEdit && hasSel && (
                                        <button type="button" onClick={trimToSelection}
                                          className="inline-flex items-center gap-1 h-6 px-2 rounded-lg bg-violet-600 text-white text-[10px] font-bold hover:bg-violet-700 transition-colors">
                                          <Check size={10} strokeWidth={3} /> Save selection
                                        </button>
                                      )}
                                      <button type="button" onClick={toggleRaw}
                                        className="inline-flex items-center gap-1 h-6 px-2 rounded-lg bg-white border border-slate-200 text-slate-500 hover:border-slate-300 text-[10px] font-bold transition-colors">
                                        {rawEdit ? 'Done' : 'Edit raw'}
                                      </button>
                                    </div>
                                  </div>
                                  {rawEdit ? (
                                    <textarea
                                      rows={6}
                                      defaultValue={h.content ?? ''}
                                      onChange={e => updateExtractedHeading(uIdx, cIdx, tIdx, hIdx, 'content', e.target.value)}
                                      className="w-full bg-transparent outline-none text-xs text-slate-700 resize-y placeholder:text-slate-300 leading-relaxed font-mono"
                                      placeholder="No content extracted…"
                                    />
                                  ) : h.content ? (
                                    <div
                                      onMouseUp={() => {
                                        const t = window.getSelection()?.toString() ?? '';
                                        setContentSel(t.trim() ? { key: hkey, text: t } : null);
                                      }}
                                      className={`text-[13px] leading-relaxed break-words rounded-lg transition-colors ${hasSel ? 'ring-1 ring-violet-200 bg-violet-50/30' : ''}`}
                                    >
                                      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={RENDER_MD}>
                                        {h.content}
                                      </ReactMarkdown>
                                    </div>
                                  ) : (
                                    <p className="text-[12px] text-slate-400 italic">No content extracted.</p>
                                  )}
                                  {!rawEdit && (
                                    <p className="text-[10px] text-slate-400 mt-1">Tip: highlight text above, then “Save selection” to keep only that part.</p>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        {/* ── Builder + headings panel ────────────────────────────────────── */}
        {pageView === 'builder' && <div className="flex gap-5">
          {/* Heading panel */}
          <div className={`transition-all ${isFullMode ? 'flex-1 min-w-0' : showHeadingPanel ? 'flex-shrink-0 w-72' : 'flex-shrink-0 w-10'}`}>
            <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden h-fit sticky top-24">
              <div className={`flex items-center border-b border-slate-100 bg-gradient-to-br from-orange-50/70 to-amber-50/40 ${showHeadingPanel ? 'justify-between gap-2 px-4 py-3' : 'flex-col gap-2 px-1.5 py-3'}`}>
                {showHeadingPanel ? (
                  <>
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-sm shadow-orange-200 flex-shrink-0">
                        <Hash size={15} strokeWidth={2.5} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-extrabold text-slate-800 leading-tight truncate">Headings</p>
                        <p className="text-[10px] font-semibold text-orange-600/80 leading-tight">{allHeadings.length} Headings : {files.length} file{files.length === 1 ? '' : 's'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 flex-shrink-0">
                      <button onClick={() => setHeadingPanelMode('collapsed')} title="Collapse panel"
                        className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-orange-600 hover:bg-white/70 transition-colors">
                        <ChevronLeft size={15} strokeWidth={2.5} />
                      </button>
                      <button onClick={() => setHeadingPanelMode(isFullMode ? 'normal' : 'full')}
                        title={isFullMode ? 'Exit full width' : 'Expand full width'}
                        className={`w-7 h-7 flex items-center justify-center rounded-lg transition-colors ${
                          isFullMode ? 'bg-orange-500 text-white shadow-sm shadow-orange-200' : 'text-slate-400 hover:text-orange-600 hover:bg-white/70'
                        }`}>
                        {isFullMode ? <Minimize2 size={14} strokeWidth={2.5} /> : <Maximize2 size={14} strokeWidth={2.5} />}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-sm shadow-orange-200">
                      <Hash size={15} strokeWidth={2.5} />
                    </span>
                    <span className="text-[10px] font-extrabold text-orange-600 leading-none">{allHeadings.length}</span>
                    <button onClick={() => setHeadingPanelMode('normal')} title="Expand headings"
                      className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-orange-600 hover:bg-white/70 transition-colors">
                      <ChevronRight size={15} strokeWidth={2.5} />
                    </button>
                  </>
                )}
              </div>

              {showHeadingPanel && (
                <>
                  <div className="flex items-center gap-1.5 px-3 py-2 border-b border-slate-100">
                    <input value={headingFilter} onChange={e => setHeadingFilter(e.target.value)} placeholder="Search…"
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 outline-none focus:border-orange-300" />
                    {parsedFiles.length > 1 && (
                      <button
                        type="button"
                        onClick={cycleFileFilter}
                        title={fileFilterIdx === 'all' ? 'Showing all files' : `Showing file ${(fileFilterIdx as number) + 1} only`}
                        className={`w-7 h-7 flex items-center justify-center rounded-lg border text-[10px] font-extrabold transition-colors flex-shrink-0 ${
                          fileFilterIdx === 'all'
                            ? 'border-slate-200 bg-white text-slate-500 hover:border-orange-300 hover:text-orange-600'
                            : 'border-orange-400 bg-orange-500 text-white shadow-sm shadow-orange-200'
                        }`}
                      >
                        {fileFilterIdx === 'all' ? 'A' : (fileFilterIdx as number) + 1}
                      </button>
                    )}
                    {/* Level filter button */}
                    {availableLevels.length > 0 && (
                      <div ref={levelFilterRef} className="relative flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => setLevelFilterOpen(o => !o)}
                          title="Filter heading levels"
                          className={`w-7 h-7 flex items-center justify-center rounded-lg border transition-colors flex-shrink-0 ${
                            levelFilter !== null
                              ? 'border-violet-400 bg-violet-500 text-white shadow-sm shadow-violet-200'
                              : 'border-slate-200 bg-white text-slate-400 hover:text-violet-600 hover:border-violet-300'
                          }`}
                        >
                          <Layers size={13} strokeWidth={2.5} />
                        </button>
                        {levelFilterOpen && (
                          <div className="absolute top-full right-0 mt-1 z-50 w-44 bg-white rounded-xl border border-slate-200 shadow-lg shadow-slate-200/60 overflow-hidden">
                            <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Heading levels</span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setLevelFilter(null)}
                                  className="text-[10px] font-bold text-violet-600 hover:text-violet-800"
                                >All</button>
                                <span className="text-slate-200">·</span>
                                <button
                                  type="button"
                                  onClick={() => setLevelFilter(new Set())}
                                  className="text-[10px] font-bold text-slate-400 hover:text-slate-600"
                                >Clear</button>
                              </div>
                            </div>
                            <div className="py-1">
                              {availableLevels.map(lvl => {
                                const checked = levelFilter === null || levelFilter.has(lvl);
                                return (
                                  <label
                                    key={lvl}
                                    className="flex items-center gap-2.5 px-3 py-1.5 hover:bg-slate-50 cursor-pointer"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => {
                                        const base = levelFilter ?? new Set(availableLevels);
                                        const next = new Set(base);
                                        if (next.has(lvl)) next.delete(lvl);
                                        else next.add(lvl);
                                        setLevelFilter(next.size === availableLevels.length ? null : next);
                                      }}
                                      className="w-3.5 h-3.5 rounded accent-violet-600 flex-shrink-0"
                                    />
                                    <span className="text-xs font-bold text-slate-700">H{lvl}</span>
                                    <span className="ml-auto text-[10px] font-semibold text-slate-400 tabular-nums">
                                      {levelCountByLevel[lvl] ?? 0}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    <button type="button" onClick={collapseAllHeadings} title="Collapse all"
                      className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-orange-600 hover:border-orange-300 transition-colors flex-shrink-0">
                      <ChevronsDownUp size={14} strokeWidth={2.5} />
                    </button>
                    <button type="button" onClick={expandAllHeadings} title="Expand all"
                      className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-orange-600 hover:border-orange-300 transition-colors flex-shrink-0">
                      <ChevronsUpDown size={14} strokeWidth={2.5} />
                    </button>
                  </div>

                  <div className="max-h-[60vh] overflow-y-auto py-1">
                    {files.map((file, fIdx) => {
                      // Respect active file filter: hide files not in focus.
                      if (fileFilterIdx !== 'all') {
                        const activeParsedFile = parsedFiles[fileFilterIdx as number];
                        if (!activeParsedFile || file.id !== activeParsedFile.id) return null;
                      }
                      const fileHeads: HeadingNode[] = (file.heading_index ?? [])
                        .map(h => ({ ...h, fileId: file.id, fileTitle: file.title ?? 'Untitled file' }))
                        .filter(h => levelFilter === null || levelFilter.has(h.level))
                        .filter(h => h.text.toLowerCase().includes(headingFilter.toLowerCase()));
                      const fileCollapsed = collapsedFiles.has(file.id);
                      const processing = ['uploading', 'parsing'].includes(file.parse_status);
                      const errored = file.parse_status === 'error';

                      return (
                        <div key={file.id} className="border-b border-slate-50 last:border-b-0">
                          {/* File group header */}
                          <button
                            type="button"
                            onClick={() => toggleFileCollapse(file.id)}
                            className="w-full flex items-center gap-2 px-3 py-2 bg-slate-50/60 hover:bg-slate-100/60 transition-colors text-left"
                          >
                            {fileCollapsed ? <ChevronRight size={12} strokeWidth={2.5} className="text-slate-400 flex-shrink-0" /> : <ChevronDown size={12} strokeWidth={2.5} className="text-slate-400 flex-shrink-0" />}
                            <FileText size={12} strokeWidth={2.5} className="text-orange-500 flex-shrink-0" />
                            <span className="flex-1 min-w-0 text-[11px] font-bold text-slate-700 truncate">{file.title ?? 'Untitled file'}</span>
                            {processing && <Loader2 size={11} className="animate-spin text-amber-500 flex-shrink-0" />}
                            {errored && <AlertCircle size={11} className="text-rose-500 flex-shrink-0" />}
                            {!processing && !errored && <span className="text-[10px] font-bold text-slate-400 flex-shrink-0">{fileHeads.length}</span>}
                          </button>

                          {/* File headings */}
                          {!fileCollapsed && (
                            <div className="py-0.5">
                              {processing && fileHeads.length === 0 && (
                                <p className="text-[11px] text-slate-400 text-center py-3">Parsing…</p>
                              )}
                              {errored && (
                                <div className="flex items-center justify-between gap-2 px-3 py-2 bg-rose-50/60">
                                  <p className="flex-1 min-w-0 text-[11px] text-rose-600 truncate" title={file.parse_error ?? undefined}>
                                    {file.parse_error ?? 'Parse failed'}
                                  </p>
                                  {online && (
                                    <button
                                      type="button"
                                      onClick={() => handleRetryFileParse(file)}
                                      disabled={retryingFileId === file.id}
                                      className="inline-flex items-center gap-1 h-6 px-2 rounded-md bg-white text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50 text-[10px] font-bold flex-shrink-0 transition-colors disabled:opacity-60"
                                      title="Retry parsing this document"
                                    >
                                      {retryingFileId === file.id ? <Loader2 size={10} className="animate-spin" /> : <RotateCcw size={10} strokeWidth={2.5} />}
                                      Retry
                                    </button>
                                  )}
                                </div>
                              )}
                              {!processing && !errored && fileHeads.length === 0 && (
                                <p className="text-[11px] text-slate-400 text-center py-3">No headings</p>
                              )}
                              {(() => {
                                const miscellaneous = fileHeads.filter(h => isMiscellaneous(h));
                                const extracted = fileHeads.filter(h => assignedHeadingKeys.has(hKey(h)) && !isMiscellaneous(h));
                                const available = fileHeads.filter(h => !assignedHeadingKeys.has(hKey(h)) && !isMiscellaneous(h));

                                const renderHeading = (h: HeadingNode, idx: number, list: HeadingNode[], keyPrefix: string) => {
                                  const next = list[idx + 1];
                                  const hasChildren = !!next && next.level > h.level;
                                  let hidden = false;
                                  if (!headingFilter) {
                                    for (let i = idx - 1; i >= 0; i--) {
                                      const prev = list[i];
                                      if (prev.level < h.level) {
                                        if (collapsedHeadings.has(hKey(prev))) hidden = true;
                                        break;
                                      }
                                    }
                                  }
                                  if (hidden) return null;
                                  const isCollapsed = collapsedHeadings.has(hKey(h));
                                  return (
                                    <div key={`${keyPrefix}-${file.id}-${hKey(h)}`}
                                      className="flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 transition-colors"
                                      style={{ paddingLeft: `${12 + (h.level - 1) * 10}px` }}
                                    >
                                    {hasChildren && !headingFilter ? (
                                      <button onClick={() => toggleHeadingCollapse(hKey(h))}
                                        className="w-4 h-4 flex items-center justify-center rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0"
                                        aria-label={isCollapsed ? 'Expand' : 'Collapse'}>
                                        {isCollapsed ? <ChevronRight size={12} strokeWidth={2.5} /> : <ChevronDown size={12} strokeWidth={2.5} />}
                                      </button>
                                    ) : <span className="w-4 flex-shrink-0" />}
                                    <span className={`inline-flex items-center justify-center w-6 h-4 rounded text-[8px] font-extrabold flex-shrink-0 ${LEVEL_COLORS[h.level] ?? 'bg-slate-100 text-slate-500'}`}>
                                      H{h.level}
                                    </span>
                                    <button type="button" onClick={() => openPreview(h)} title="View this section's content"
                                      className={`flex-1 min-w-0 text-left text-[11px] truncate leading-tight transition-colors hover:text-orange-600 ${
                                        previewHeading && hKey(previewHeading) === hKey(h) ? 'text-orange-600 font-bold' : 'text-slate-600'
                                      }`}>
                                      {h.text}
                                    </button>
                                    {headingHasAnyComment(h) && (
                                      <button type="button" onClick={() => openPreview(h)} title="Has comment — view"
                                        className="w-5 h-5 flex items-center justify-center rounded text-amber-500 hover:text-amber-600 hover:bg-amber-50 transition-colors flex-shrink-0">
                                        <MessageSquare size={11} strokeWidth={2.5} />
                                      </button>
                                    )}
                                    {headingHasAnyImage(h) && (
                                      <button type="button" onClick={() => openPreview(h)} title="Has images — view"
                                        className="w-5 h-5 flex items-center justify-center rounded text-sky-500 hover:text-sky-600 hover:bg-sky-50 transition-colors flex-shrink-0">
                                        <ImageIcon size={11} strokeWidth={2.5} />
                                      </button>
                                    )}
                                    {keyPrefix !== 'ext' && (
                                      <button type="button"
                                        onClick={() => toggleMiscellaneous(h)}
                                        title={isMiscellaneous(h) ? 'Restore from Miscellaneous' : 'Send to Miscellaneous'}
                                        className={`ml-auto w-4 h-4 flex items-center justify-center rounded text-rose-400 hover:text-white hover:bg-rose-500 transition-colors flex-shrink-0 ${isMiscellaneous(h) ? 'bg-rose-100 text-rose-600' : ''}`}>
                                        <X size={10} strokeWidth={3} />
                                      </button>
                                    )}
                                  </div>
                                  );
                                };

                                return (
                                  <>
                                    {/* Extracted subgroup */}
                                    {extracted.length > 0 && (() => {
                                      const extCollapsed = collapsedExtracted.has(file.id);
                                      return (
                                        <div className="mb-0.5">
                                          <button
                                            type="button"
                                            onClick={() => setCollapsedExtracted(prev => {
                                              const next = new Set(prev);
                                              if (next.has(file.id)) next.delete(file.id); else next.add(file.id);
                                              return next;
                                            })}
                                            className="w-full flex items-center gap-2 px-3 py-2 bg-emerald-50/50 hover:bg-emerald-50 transition-colors text-left"
                                          >
                                            {extCollapsed
                                              ? <ChevronRight size={12} strokeWidth={2.5} className="text-emerald-500 flex-shrink-0" />
                                              : <ChevronDown size={12} strokeWidth={2.5} className="text-emerald-500 flex-shrink-0" />}
                                            <CheckCircle2 size={12} strokeWidth={2.5} className="text-emerald-500 flex-shrink-0" />
                                            <span className="flex-1 min-w-0 text-[11px] font-bold text-emerald-700 truncate">Extracted</span>
                                            <span className="text-[10px] font-bold text-emerald-500 flex-shrink-0">{extracted.length}</span>
                                          </button>
                                          {!extCollapsed && extracted.map((h, idx) => renderHeading(h, idx, extracted, 'ext'))}
                                        </div>
                                      );
                                    })()}
                                    {/* Unextracted subgroup */}
                                    {available.length > 0 && (() => {
                                      const unCollapsed = collapsedUnextracted.has(file.id);
                                      return (
                                        <div className="mb-0.5">
                                          <button
                                            type="button"
                                            onClick={() => setCollapsedUnextracted(prev => {
                                              const next = new Set(prev);
                                              if (next.has(file.id)) next.delete(file.id); else next.add(file.id);
                                              return next;
                                            })}
                                            className="w-full flex items-center gap-2 px-3 py-2 bg-slate-50/60 hover:bg-slate-100/60 transition-colors text-left"
                                          >
                                            {unCollapsed
                                              ? <ChevronRight size={12} strokeWidth={2.5} className="text-slate-400 flex-shrink-0" />
                                              : <ChevronDown size={12} strokeWidth={2.5} className="text-slate-400 flex-shrink-0" />}
                                            <Hash size={12} strokeWidth={2.5} className="text-slate-400 flex-shrink-0" />
                                            <span className="flex-1 min-w-0 text-[11px] font-bold text-slate-600 truncate">Unextracted</span>
                                            <span className="text-[10px] font-bold text-slate-400 flex-shrink-0">{available.length}</span>
                                          </button>
                                          {!unCollapsed && available.map((h, idx) => renderHeading(h, idx, available, 'avail'))}
                                        </div>
                                      );
                                    })()}
                                    {/* Miscellaneous subgroup */}
                                    {miscellaneous.length > 0 && (() => {
                                      const miscCollapsed = collapsedMisc.has(file.id);
                                      return (
                                        <div className="mb-0.5">
                                          <button
                                            type="button"
                                            onClick={() => setCollapsedMisc(prev => {
                                              const next = new Set(prev);
                                              if (next.has(file.id)) next.delete(file.id); else next.add(file.id);
                                              return next;
                                            })}
                                            className="w-full flex items-center gap-2 px-3 py-2 bg-rose-50/50 hover:bg-rose-50 transition-colors text-left"
                                          >
                                            {miscCollapsed
                                              ? <ChevronRight size={12} strokeWidth={2.5} className="text-rose-500 flex-shrink-0" />
                                              : <ChevronDown size={12} strokeWidth={2.5} className="text-rose-500 flex-shrink-0" />}
                                            <X size={12} strokeWidth={2.5} className="text-rose-500 flex-shrink-0" />
                                            <span className="flex-1 min-w-0 text-[11px] font-bold text-rose-700 truncate">Miscellaneous</span>
                                            <span className="text-[10px] font-bold text-rose-500 flex-shrink-0">{miscellaneous.length}</span>
                                          </button>
                                          {!miscCollapsed && miscellaneous.map((h, idx) => renderHeading(h, idx, miscellaneous, 'misc'))}
                                        </div>
                                      );
                                    })()}
                                  </>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Unit/chapter builder */}
          <div className={`transition-all ${isFullMode ? 'flex-shrink-0 w-12' : 'flex-1 min-w-0'}`}>
            {isFullMode ? (
              <div className="sticky top-24 bg-white rounded-[2rem] border border-slate-100 shadow-sm flex flex-col items-center gap-2 py-3 px-1.5">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-sm shadow-orange-200">
                  <Layers size={15} strokeWidth={2.5} />
                </span>
                <span className="text-[10px] font-extrabold text-orange-600 leading-none">{units.length}</span>
                <button onClick={() => setHeadingPanelMode('normal')} title="Show builder"
                  className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-orange-600 hover:bg-slate-100 transition-colors">
                  <ChevronLeft size={15} strokeWidth={2.5} />
                </button>
              </div>
            ) : (
            <>
            <div className="space-y-4">
              {units.map((unit, uIdx) => {
                const isUnitDropTarget = unitDragOver === uIdx;
                return (
                <motion.div key={unit.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  onDragOver={e => { if (unitDragRef.current !== null) { e.preventDefault(); setUnitDragOver(uIdx); } }}
                  onDragLeave={() => setUnitDragOver(prev => (prev === uIdx ? null : prev))}
                  onDrop={e => {
                    e.preventDefault();
                    const from = unitDragRef.current;
                    if (from !== null) moveUnit(from.index, uIdx);
                    unitDragRef.current = null;
                    setUnitDragOver(null);
                  }}
                  className={`bg-white rounded-[2rem] border shadow-sm overflow-hidden transition-colors ${isUnitDropTarget ? 'border-orange-300 ring-2 ring-orange-200' : 'border-slate-100'}`}>
                  {/* Unit header */}
                  <div className="group/unit flex items-center gap-2 px-5 py-3 bg-slate-50/60 border-b border-slate-100">
                    {/* Unit drag handle */}
                    {units.length > 1 && (
                      <button type="button" title="Drag to reorder unit"
                        draggable
                        onDragStart={e => { unitDragRef.current = { index: uIdx }; e.dataTransfer.effectAllowed = 'move'; }}
                        onDragEnd={() => { unitDragRef.current = null; setUnitDragOver(null); }}
                        className="opacity-0 group-hover/unit:opacity-100 w-5 flex items-center justify-center text-slate-300 hover:text-orange-500 cursor-grab active:cursor-grabbing flex-shrink-0 transition-all">
                        <GripVertical size={14} strokeWidth={2.5} />
                      </button>
                    )}
                    <CollapseMenu
                      menuKey={`unit:${unit.id}`}
                      open={openCollapseMenu === `unit:${unit.id}`}
                      setOpen={setOpenCollapseMenu}
                      iconSize={14}
                      isOpen={unit.expanded}
                      onToggleSelf={() => updateUnit(unit.id, { expanded: !unit.expanded })}
                      onExpandAll={() => setAllUnitsOpen(true)}
                      onCollapseAll={() => setAllUnitsOpen(false)}
                    />
                    <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-orange-500 to-amber-500 text-white text-[11px] font-extrabold flex items-center justify-center flex-shrink-0 shadow-sm">
                      {uIdx + 1}
                    </span>
                    <input value={unit.title} onChange={e => updateUnit(unit.id, { title: e.target.value })}
                      placeholder={`Unit ${uIdx + 1} title…`}
                      className="flex-1 min-w-0 bg-transparent outline-none text-sm font-bold text-slate-800 placeholder:text-slate-300" />
                    <button onClick={() => addChapter(unit.id)}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-slate-100 text-slate-500 hover:bg-orange-50 hover:text-orange-600 text-[11px] font-bold transition-colors flex-shrink-0">
                      <Plus size={10} strokeWidth={3} /> Chapter
                    </button>
                    {(extracted ?? source?.final_structure)?.some((u: any) => u.unit === unit.title) && (
                      <button
                        onClick={() => setViewingUnit({ id: unit.id, title: unit.title })}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-100 text-[11px] font-bold transition-colors flex-shrink-0"
                        title="View extracted structure for this unit"
                      >
                        <Eye size={10} strokeWidth={2.5} /> View
                      </button>
                    )}
                    {/* Unit delete dropdown */}
                    <div className="relative flex-shrink-0" data-unit-delete-dropdown>
                      <button
                        onClick={() => setUnitDeleteDropdown(prev => prev === unit.id ? null : unit.id)}
                        title="Delete options for this unit"
                        className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 size={13} strokeWidth={2.5} />
                      </button>
                      {unitDeleteDropdown === unit.id && (
                        <div className="absolute right-0 top-full mt-1 z-30 bg-white border border-slate-200 rounded-xl shadow-lg shadow-slate-900/10 py-1 min-w-[168px]" data-unit-delete-dropdown>
                          {[
                            { label: 'This Unit', icon: '🗑️', action: () => { removeUnit(unit.id); setUnitDeleteDropdown(null); }, always: true },
                            { label: "Unit's Chapters", icon: '📚', action: () => { removeUnitChapters(unit.id); setUnitDeleteDropdown(null); } },
                            { label: "Unit's Topics", icon: '📝', action: () => { removeUnitTopics(unit.id); setUnitDeleteDropdown(null); } },
                            { label: "Unit's Headings", icon: '🔖', action: () => { removeUnitHeadings(unit.id); setUnitDeleteDropdown(null); } },
                          ].map(opt => (
                            <button
                              key={opt.label}
                              onClick={opt.action}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-600 transition-colors text-left"
                            >
                              <span className="text-sm leading-none">{opt.icon}</span>
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Chapters */}
                  {unit.expanded && (
                    <div className="divide-y divide-slate-50">
                      {unit.chapters.map((chapter, cIdx) => {
                        const isChapterDropTarget = chapterDragOver?.unitId === unit.id && chapterDragOver?.index === cIdx;
                        return (
                        <div key={chapter.id}
                          onDragOver={e => { if (chapterDragRef.current?.unitId === unit.id) { e.preventDefault(); setChapterDragOver({ unitId: unit.id, index: cIdx }); } }}
                          onDragLeave={() => setChapterDragOver(prev => (prev?.unitId === unit.id && prev?.index === cIdx ? null : prev))}
                          onDrop={e => {
                            e.preventDefault();
                            const from = chapterDragRef.current;
                            if (from && from.unitId === unit.id) moveChapter(unit.id, from.index, cIdx);
                            chapterDragRef.current = null;
                            setChapterDragOver(null);
                          }}
                          className={`group/ch transition-colors ${isChapterDropTarget ? 'bg-orange-50/60 ring-1 ring-inset ring-orange-200' : ''}`}>
                          {/* Chapter row */}
                          <div className="flex items-center gap-2 px-5 py-2.5 bg-slate-50/40">
                            {/* Chapter drag handle */}
                            {unit.chapters.length > 1 && (
                              <button type="button" title="Drag to reorder chapter"
                                draggable
                                onDragStart={e => { chapterDragRef.current = { unitId: unit.id, index: cIdx }; e.dataTransfer.effectAllowed = 'move'; }}
                                onDragEnd={() => { chapterDragRef.current = null; setChapterDragOver(null); }}
                                className="opacity-0 group-hover/ch:opacity-100 w-4 flex items-center justify-center text-slate-300 hover:text-orange-500 cursor-grab active:cursor-grabbing flex-shrink-0 transition-all">
                                <GripVertical size={12} strokeWidth={2.5} />
                              </button>
                            )}
                            <CollapseMenu
                              menuKey={`chapter:${chapter.id}`}
                              open={openCollapseMenu === `chapter:${chapter.id}`}
                              setOpen={setOpenCollapseMenu}
                              iconSize={13}
                              isOpen={chapter.open !== false}
                              onToggleSelf={() => updateChapter(unit.id, chapter.id, { open: chapter.open === false })}
                              onExpandAll={() => setAllChaptersOpen(true)}
                              onCollapseAll={() => setAllChaptersOpen(false)}
                            />
                            <div className="w-5 h-5 rounded-md bg-white border border-slate-200 text-slate-400 flex items-center justify-center flex-shrink-0">
                              <BookOpen size={10} strokeWidth={2.5} />
                            </div>
                            <input value={chapter.title} onChange={e => updateChapter(unit.id, chapter.id, { title: e.target.value })}
                              placeholder={`Chapter ${cIdx + 1} title…`}
                              className="flex-1 min-w-0 bg-transparent outline-none text-xs font-bold text-slate-700 placeholder:text-slate-300" />
                            <button onClick={() => addTopic(unit.id, chapter.id)}
                              className="inline-flex items-center gap-1 h-6 px-2 rounded-lg bg-white border border-slate-200 text-slate-500 hover:border-orange-300 hover:text-orange-600 text-[10px] font-bold transition-colors flex-shrink-0">
                              <Plus size={9} strokeWidth={3} /> Title
                            </button>
                            {unit.chapters.length > 1 && (
                              <button onClick={() => removeChapter(unit.id, chapter.id)}
                                className="opacity-0 group-hover/ch:opacity-100 w-6 h-6 flex items-center justify-center rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-all flex-shrink-0">
                                <X size={10} strokeWidth={2.5} />
                              </button>
                            )}
                          </div>

                          {/* Topics */}
                          {chapter.open !== false && chapter.topics.map((topic, tIdx) => {
                            const isTopicDropTarget = topicDragOver?.chapterId === chapter.id && topicDragOver?.index === tIdx;
                            return (
                            <div key={topic.id}
                              onDragOver={e => { if (topicDragRef.current?.chapterId === chapter.id) { e.preventDefault(); setTopicDragOver({ chapterId: chapter.id, index: tIdx }); } }}
                              onDragLeave={() => setTopicDragOver(prev => (prev?.chapterId === chapter.id && prev?.index === tIdx ? null : prev))}
                              onDrop={e => {
                                e.preventDefault();
                                const from = topicDragRef.current;
                                if (from && from.chapterId === chapter.id) moveTopic(chapter.id, from.index, tIdx);
                                topicDragRef.current = null;
                                setTopicDragOver(null);
                              }}
                              className={`group/topic border-t border-slate-50 transition-colors ${isTopicDropTarget ? 'bg-orange-50/60 ring-1 ring-orange-200' : ''}`}>
                              <div className="flex items-start gap-2 pl-3 pr-5 py-2.5">
                                {/* Topic drag handle */}
                                <button type="button" title="Drag to reorder topic"
                                  draggable
                                  onDragStart={e => { topicDragRef.current = { chapterId: chapter.id, index: tIdx }; e.dataTransfer.effectAllowed = 'move'; }}
                                  onDragEnd={() => { topicDragRef.current = null; setTopicDragOver(null); }}
                                  className="opacity-0 group-hover/topic:opacity-100 w-4 flex items-center justify-center text-slate-300 hover:text-orange-500 cursor-grab active:cursor-grabbing flex-shrink-0 mt-1 transition-all">
                                  <GripVertical size={12} strokeWidth={2.5} />
                                </button>
                                <span className="w-1 h-1 rounded-full bg-orange-300 flex-shrink-0 mt-2" />
                                <div className="flex-1 min-w-0 space-y-2">
                                  {/* Topic title row with collapse toggle */}
                                  <div className="flex items-center gap-1.5">
                                    <CollapseMenu
                                      menuKey={`topic:${topic.id}`}
                                      open={openCollapseMenu === `topic:${topic.id}`}
                                      setOpen={setOpenCollapseMenu}
                                      iconSize={12}
                                      isOpen={topic.open !== false}
                                      onToggleSelf={() => updateTopic(unit.id, chapter.id, topic.id, { open: topic.open === false })}
                                      onExpandAll={() => setAllTopicsOpen(true)}
                                      onCollapseAll={() => setAllTopicsOpen(false)}
                                    />
                                    <input value={topic.title} onChange={e => updateTopic(unit.id, chapter.id, topic.id, { title: e.target.value })}
                                      placeholder={`Title ${tIdx + 1}…`}
                                      className="flex-1 min-w-0 bg-transparent outline-none text-xs font-semibold text-slate-700 placeholder:text-slate-300" />
                                    {topic.open === false && topic.headings.length > 0 && (
                                      <span className="text-[10px] font-bold text-slate-400 flex-shrink-0">{topic.headings.length}</span>
                                    )}
                                    {/* AI Wizard button */}
                                    {parsedFiles.length > 0 && (
                                      <button
                                        type="button"
                                        title="AI: discover and assign headings for this topic"
                                        onClick={() => {
                                          setWizardTopicId(topic.id);
                                          setWizardChapterTitle(chapter.title);
                                          setWizardSiblingTopics(
                                            chapter.topics
                                              .filter(t => t.id !== topic.id)
                                              .map(t => ({ id: t.id, title: t.title }))
                                          );
                                          setWizardOpen(true);
                                        }}
                                        className="opacity-0 group-hover/topic:opacity-100 w-5 h-5 flex items-center justify-center rounded text-violet-400 hover:text-violet-600 hover:bg-violet-50 transition-all flex-shrink-0"
                                      >
                                        <Sparkles size={11} strokeWidth={2.5} />
                                      </button>
                                    )}
                                  </div>

                                  {/* Headings: render both draft HeadingNodes and extracted {comment, content} */}
                                  {topic.open !== false && (
                                    <div className="flex items-center justify-between gap-2">
                                      <p className="text-[10px] font-bold text-orange-600">Headers</p>
                                      <HeadingPicker allHeadings={allHeadings} selected={topic.headings}
                                        onChange={headings => updateTopic(unit.id, chapter.id, topic.id, { headings })} />
                                    </div>
                                  )}
                                  {topic.open !== false && topic.headings.length > 0 && (() => {
                                    const moveHeading = (from: number, to: number) => {
                                      if (to < 0 || to >= topic.headings.length) return;
                                      const arr = topic.headings.slice();
                                      const [x] = arr.splice(from, 1);
                                      arr.splice(to, 0, x);
                                      updateTopic(unit.id, chapter.id, topic.id, { headings: arr });
                                    };
                                    return (
                                    <div>
                                    <div className="flex flex-col gap-1 border-l-2 border-orange-100 ml-0.5 pl-3">
                                      {topic.headings.map((h: any, i: number) => {
                                        // Extracted shape carries its own comment/content; draft shape
                                        // is a HeadingNode whose comment lives in allComments.
                                        const isExtracted = h && (typeof h.content === 'string' || typeof h.comment === 'string') && typeof h.fileId !== 'string';
                                        const sourceHeading = h.coordinates ?? h;
                                        const linkedHeading = typeof sourceHeading.fileId === 'string' && typeof sourceHeading.position === 'number'
                                          ? allHeadings.find(heading => hKey(heading) === hKey(sourceHeading)) ?? {
                                            ...sourceHeading,
                                            fileTitle: files.find(file => file.id === sourceHeading.fileId)?.title ?? 'Untitled file',
                                          } as HeadingNode
                                          : null;
                                        const comment = isExtracted ? h.comment : commentFor(h, topic.id, topic.title);
                                        const rowImages = isExtracted
                                          ? (h.images ?? EMPTY_BUCKETS)
                                          : imagesFor(h, topic.id, topic.title);
                                        const rowImageCount = (rowImages?.content?.length ?? 0) + (rowImages?.question?.length ?? 0);
                                        const isDropTarget = dragOver?.topicId === topic.id && dragOver?.index === i;
                                        return (
                                          <div key={`${topic.id}-${i}`}
                                            onDragOver={e => { if (dragRef.current?.topicId === topic.id) { e.preventDefault(); setDragOver({ topicId: topic.id, index: i }); } }}
                                            onDragLeave={() => setDragOver(prev => (prev?.topicId === topic.id && prev?.index === i ? null : prev))}
                                            onDrop={e => {
                                              e.preventDefault();
                                              const from = dragRef.current;
                                              if (from && from.topicId === topic.id) moveHeading(from.index, i);
                                              dragRef.current = null;
                                              setDragOver(null);
                                            }}
                                            className={`group/heading flex items-start gap-1.5 rounded transition-colors ${isDropTarget ? 'bg-orange-50 ring-1 ring-orange-200' : ''}`}>
                                            {/* Drag handle */}
                                            <button type="button" title="Drag to reorder"
                                              draggable
                                              onDragStart={e => { dragRef.current = { topicId: topic.id, index: i }; e.dataTransfer.effectAllowed = 'move'; }}
                                              onDragEnd={() => { dragRef.current = null; setDragOver(null); }}
                                              className="opacity-0 group-hover/heading:opacity-100 w-4 flex items-center justify-center text-slate-300 hover:text-slate-500 cursor-grab active:cursor-grabbing flex-shrink-0 mt-0.5 transition-all">
                                              <GripVertical size={11} strokeWidth={2.5} />
                                            </button>
                                            <span className="w-1.5 h-1.5 rounded-full bg-orange-200 flex-shrink-0 mt-1.5" />
                                            <div className="flex-1 min-w-0">
                                              <button type="button" disabled={!linkedHeading}
                                                onClick={() => { if (linkedHeading) void openPreview(linkedHeading, topic.id); }}
                                                title="View this section's content"
                                                className={`mb-0.5 block w-full truncate text-left text-[10px] font-semibold leading-tight transition-colors hover:text-orange-600 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-300 disabled:cursor-default disabled:hover:text-slate-500 ${linkedHeading && previewHeading && hKey(previewHeading) === hKey(linkedHeading) ? 'text-orange-600' : 'text-slate-500'}`}>
                                                {linkedHeading?.text ?? sourceHeading.text ?? 'Source header'}
                                              </button>
                                              {comment
                                                ? <p className="text-[11px] text-amber-700 leading-relaxed">{comment}</p>
                                                : <p className="text-[11px] text-slate-400 italic">No comment</p>
                                              }
                                              {rowImageCount > 0 && (
                                                <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600">
                                                  <ImageIcon size={10} strokeWidth={2.5} />
                                                  {rowImageCount} image{rowImageCount === 1 ? '' : 's'}
                                                </span>
                                              )}
                                            </div>
                                            {/* Reorder controls */}
                                            <div className="opacity-0 group-hover/heading:opacity-100 flex items-center gap-0.5 flex-shrink-0 mt-0.5 transition-all">
                                              <button type="button" title="Move up" disabled={i === 0}
                                                onClick={() => moveHeading(i, i - 1)}
                                                className="w-4 h-4 flex items-center justify-center rounded text-slate-300 hover:text-orange-500 disabled:opacity-30 disabled:hover:text-slate-300 transition-colors">
                                                <ChevronDown size={11} strokeWidth={3} className="rotate-180" />
                                              </button>
                                              <button type="button" title="Move down" disabled={i === topic.headings.length - 1}
                                                onClick={() => moveHeading(i, i + 1)}
                                                className="w-4 h-4 flex items-center justify-center rounded text-slate-300 hover:text-orange-500 disabled:opacity-30 disabled:hover:text-slate-300 transition-colors">
                                                <ChevronDown size={11} strokeWidth={3} />
                                              </button>
                                              {/* Move to chapter */}
                                              <div className="relative" data-heading-move-dropdown>
                                                <button type="button" title="Move to chapter"
                                                  onClick={() => setHeadingMoveDropdown(prev => {
                                                    const key = `${topic.id}-${i}`;
                                                    return prev === key ? null : key;
                                                  })}
                                                  className="w-4 h-4 flex items-center justify-center rounded text-slate-300 hover:text-indigo-500 transition-all">
                                                  <ChevronRight size={10} strokeWidth={3} />
                                                </button>
                                                {headingMoveDropdown === `${topic.id}-${i}` && (
                                                  <div className="absolute right-0 top-5 z-50 bg-white border border-slate-200 rounded-xl shadow-xl py-1 min-w-[200px] max-h-64 overflow-y-auto">
                                                    <p className="px-3 pt-2 pb-1 text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Move to chapter</p>
                                                    {units.flatMap(u => u.chapters.map(c => ({ unit: u, chapter: c }))).filter(({ chapter: c }) => c.id !== chapter.id).map(({ unit: u, chapter: c }) => (
                                                      <button
                                                        key={c.id}
                                                        type="button"
                                                        onClick={() => {
                                                          const heading = h;
                                                          setUnits(prev => {
                                                            let moved: any = null;
                                                            const step1 = prev.map(pu => ({
                                                              ...pu,
                                                              chapters: pu.chapters.map(pc => {
                                                                if (pc.id !== chapter.id) return pc;
                                                                return {
                                                                  ...pc,
                                                                  topics: pc.topics.map(pt => {
                                                                    if (pt.id !== topic.id) return pt;
                                                                    const arr = pt.headings.slice();
                                                                    [moved] = arr.splice(i, 1);
                                                                    return { ...pt, headings: arr };
                                                                  }),
                                                                };
                                                              }),
                                                            }));
                                                            if (!moved) return prev;
                                                            return step1.map(pu => ({
                                                              ...pu,
                                                              chapters: pu.chapters.map(pc => {
                                                                if (pc.id !== c.id) return pc;
                                                                const topics = pc.topics.slice();
                                                                topics[0] = { ...topics[0], headings: [...topics[0].headings, moved] };
                                                                return { ...pc, topics };
                                                              }),
                                                            }));
                                                          });
                                                          setHeadingMoveDropdown(null);
                                                        }}
                                                        className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 transition-colors"
                                                      >
                                                        <p className="text-[10px] text-slate-400 truncate">{u.title || '(Untitled unit)'}</p>
                                                        <p className="text-xs font-semibold text-slate-700 truncate">{c.title || '(Untitled chapter)'}</p>
                                                      </button>
                                                    ))}
                                                    {units.flatMap(u => u.chapters).filter(c => c.id !== chapter.id).length === 0 && (
                                                      <p className="px-3 py-2 text-xs text-slate-400 italic">No other chapters</p>
                                                    )}
                                                  </div>
                                                )}
                                              </div>
                                              <div className="relative" data-heading-delete-dropdown>
                                                <button type="button" title="Remove"
                                                  onClick={() => setHeadingDeleteDropdown(prev => {
                                                    const key = `${topic.id}-${i}`;
                                                    return prev === key ? null : key;
                                                  })}
                                                  className="w-4 h-4 flex items-center justify-center rounded text-slate-300 hover:text-rose-500 transition-all">
                                                  <X size={9} strokeWidth={3} />
                                                </button>
                                                {headingDeleteDropdown === `${topic.id}-${i}` && (
                                                  <div className="absolute right-0 top-5 z-50 bg-white border border-slate-200 rounded-lg shadow-lg py-1 min-w-[148px]">
                                                    <button type="button"
                                                      onClick={() => {
                                                        updateTopic(unit.id, chapter.id, topic.id, { headings: topic.headings.filter((_x: any, xi: number) => xi !== i) });
                                                        setHeadingDeleteDropdown(null);
                                                      }}
                                                      className="w-full text-left px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50 transition-colors">
                                                      Remove from topic
                                                    </button>
                                                    <button type="button"
                                                      onClick={() => removeHeadingForever(unit.id, chapter.id, topic.id, h)}
                                                      className="w-full text-left px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 transition-colors">
                                                      Remove forever
                                                    </button>
                                                  </div>
                                                )}
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                    </div>
                                    );
                                  })()}

                                  {topic.open !== false && (
                                    <div>
                                      <div className="mb-1 flex items-center justify-between gap-2">
                                        <p className="text-[10px] font-bold text-blue-600">Segments</p>
                                        <button type="button" onClick={() => changeSegments(topic.id, current => [...current, newDraftSegment()])}
                                          className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 text-[11px] font-bold text-slate-500 transition-colors hover:bg-blue-50 hover:text-blue-600">
                                          <Plus size={11} strokeWidth={3} /> Add Segments
                                        </button>
                                      </div>
                                      <BibliographySegmentsEditor segments={topic.segments ?? []} onChange={change => changeSegments(topic.id, change)} />
                                    </div>
                                  )}

                                </div>

                                {chapter.topics.length > 1 && (
                                  <button onClick={() => removeTopic(unit.id, chapter.id, topic.id)}
                                    className="opacity-0 group-hover/topic:opacity-100 w-5 h-5 flex items-center justify-center rounded text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-all flex-shrink-0 mt-0.5">
                                    <X size={9} strokeWidth={2.5} />
                                  </button>
                                )}
                              </div>
                            </div>
                            );
                          })}
                        </div>
                        );
                      })}
                    </div>
                  )}
                </motion.div>
                );
              })}
            </div>

            </>
            )}
          </div>
        </div>}
        </>
        )}
      </div>

      {/* Files metadata drawer */}
      <AnimatePresence>
        {filesPanelOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-sm"
            onClick={() => setFilesPanelOpen(false)}>
            <motion.div initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-lg h-full bg-slate-50 shadow-2xl flex flex-col">
              <div className="flex items-center gap-3 px-6 py-4 border-b border-slate-200 bg-white">
                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-sm shadow-orange-200">
                  <FileText size={16} strokeWidth={2.5} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600">Files in this source</p>
                  <h2 className="text-base font-extrabold text-slate-900 leading-snug">{files.length} file{files.length === 1 ? '' : 's'}</h2>
                </div>
                <button onClick={() => addFileInputRef.current?.click()} disabled={addingFiles}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-orange-50 text-orange-600 ring-1 ring-orange-200 text-[11px] font-bold hover:bg-orange-100 transition-colors disabled:opacity-60">
                  {addingFiles ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} strokeWidth={2.5} />} Add
                </button>
                <button onClick={() => setFilesPanelOpen(false)}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0" aria-label="Close">
                  <X size={16} strokeWidth={2.5} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                {files.map(file => {
                  const processing = ['uploading', 'parsing'].includes(file.parse_status);
                  const errored = file.parse_status === 'error';
                  const fieldCls = 'w-full px-3 py-2 rounded-lg border border-slate-200 bg-white outline-none text-sm text-slate-800 focus:border-orange-300 transition-colors';
                  const labelCls = 'text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 block';
                  return (
                    <div key={file.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-100 bg-slate-50/60">
                        <FileText size={13} strokeWidth={2.5} className="text-orange-500 flex-shrink-0" />
                        <span className="flex-1 min-w-0 text-xs font-bold text-slate-600 truncate">{file.title ?? 'Untitled file'}</span>
                        {processing && <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600"><Loader2 size={10} className="animate-spin" /> Parsing</span>}
                        {errored && <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600"><AlertCircle size={10} /> Error</span>}
                        {!processing && !errored && <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600"><CheckCircle2 size={10} /> Parsed</span>}
                      </div>

                      <div className="p-4 space-y-3">
                        {errored && (
                          <div className="flex items-start justify-between gap-2 px-3 py-2.5 rounded-xl bg-rose-50 ring-1 ring-rose-100 text-rose-700 text-xs">
                            <span className="flex-1 min-w-0 break-words">{file.parse_error ?? 'Parse failed.'}</span>
                            {online && (
                              <button
                                type="button"
                                onClick={() => handleRetryFileParse(file)}
                                disabled={retryingFileId === file.id}
                                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-white text-rose-600 ring-1 ring-rose-200 hover:bg-rose-100/60 text-[11px] font-bold flex-shrink-0 transition-colors disabled:opacity-60"
                              >
                                {retryingFileId === file.id ? <Loader2 size={11} className="animate-spin" /> : <RotateCcw size={11} strokeWidth={2.5} />}
                                Retry
                              </button>
                            )}
                          </div>
                        )}
                        <div>
                          <label className={labelCls}>Title</label>
                          <input value={file.title ?? ''} onChange={e => updateFileLocal(file.id, { title: e.target.value })} className={fieldCls} />
                        </div>
                        <div>
                          <label className={labelCls}>Authors</label>
                          <input value={file.authors ?? ''} onChange={e => updateFileLocal(file.id, { authors: e.target.value })} className={fieldCls} />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className={labelCls}>Year</label>
                            <input value={file.year ?? ''} onChange={e => updateFileLocal(file.id, { year: e.target.value })} className={fieldCls} />
                          </div>
                          <div>
                            <label className={labelCls}>Edition</label>
                            <input value={file.edition ?? ''} onChange={e => updateFileLocal(file.id, { edition: e.target.value })} className={fieldCls} />
                          </div>
                        </div>
                        <div>
                          <label className={labelCls}>Publisher</label>
                          <input value={file.publisher ?? ''} onChange={e => updateFileLocal(file.id, { publisher: e.target.value })} className={fieldCls} />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className={labelCls}>ISBN</label>
                            <input value={file.isbn ?? ''} onChange={e => updateFileLocal(file.id, { isbn: e.target.value })} className={fieldCls} />
                          </div>
                          <div>
                            <label className={labelCls}>Format</label>
                            <select value={file.format ?? 'Textbook'} onChange={e => updateFileLocal(file.id, { format: e.target.value })} className={fieldCls}>
                              {FORMAT_OPTIONS.map(f => <option key={f} value={f}>{f}</option>)}
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className={labelCls}>Notes</label>
                          <textarea rows={2} value={file.notes ?? ''} onChange={e => updateFileLocal(file.id, { notes: e.target.value })} className={`${fieldCls} resize-none`} placeholder="How this source is used…" />
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button onClick={() => saveFileMeta(file)} disabled={savingFileId === file.id}
                            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white text-xs font-bold shadow-sm shadow-orange-200 hover:shadow-md transition-all disabled:opacity-60">
                            {savingFileId === file.id ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} strokeWidth={3} />}
                            {savingFileId === file.id ? 'Saving…' : 'Save'}
                          </button>
                          <button onClick={() => { setFileToDelete(file); setDeleteConfirmText(''); }} disabled={deletingFileId === file.id || !online}
                            title={!online ? 'Not available offline' : 'Remove file'}
                            className="ml-auto inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold transition-colors disabled:opacity-60">
                            {deletingFileId === file.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} strokeWidth={2.5} />}
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Per-file delete confirmation — type "delete" to confirm */}
      <AnimatePresence>
        {fileToDelete && (() => {
          const busy = deletingFileId === fileToDelete.id;
          const ready = deleteConfirmText.trim().toLowerCase() === 'delete';
          const close = () => { if (!busy) { setFileToDelete(null); setDeleteConfirmText(''); } };
          return (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm px-4"
              onClick={close}>
              <motion.div
                initial={{ opacity: 0, y: 16, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 340, damping: 30 }}
                onClick={e => e.stopPropagation()}
                className="w-full max-w-md bg-white rounded-[1.75rem] shadow-2xl overflow-hidden"
              >
                <div className="px-6 pt-6 pb-5">
                  <div className="flex items-start gap-3.5">
                    <span className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center flex-shrink-0">
                      <Trash2 size={18} strokeWidth={2.5} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-base font-extrabold text-slate-900">Delete this file?</h2>
                      <p className="text-[13px] leading-relaxed text-slate-500 mt-1">
                        <span className="font-semibold text-slate-700 break-words">{fileToDelete.title ?? 'This file'}</span>{' '}
                        and its parsed document, extracted structure, and uploaded images will be
                        permanently removed. This cannot be undone.
                      </p>
                    </div>
                  </div>

                  <label className="block mt-5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Type <span className="text-rose-600">delete</span> to confirm
                    </span>
                    <input
                      autoFocus
                      value={deleteConfirmText}
                      onChange={e => setDeleteConfirmText(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter' && ready && !busy) deleteFile(fileToDelete); }}
                      disabled={busy}
                      placeholder="delete"
                      className="mt-1.5 w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-900 placeholder:text-slate-300 outline-none focus:border-rose-300 focus:ring-2 focus:ring-rose-100 transition-all disabled:opacity-60"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 px-6 py-4 bg-slate-50 border-t border-slate-100">
                  <button onClick={close} disabled={busy}
                    className="h-9 px-4 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200/60 transition-colors disabled:opacity-60">
                    Cancel
                  </button>
                  <button onClick={() => deleteFile(fileToDelete)} disabled={!ready || busy}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-rose-600 text-white text-xs font-bold shadow-sm shadow-rose-200 hover:bg-rose-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed">
                    {busy ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} strokeWidth={2.5} />}
                    {busy ? 'Deleting…' : 'Delete file'}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Unit structure viewer modal */}
      <AnimatePresence>
        {viewingUnit && (() => {
          const struct = (extracted ?? source?.final_structure) as any[] | null;
          const unitData = struct?.find((u: any) => u.unit === viewingUnit.title);
          return (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm px-4"
              onClick={() => setViewingUnit(null)}>
              <motion.div
                initial={{ opacity: 0, y: 16, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 340, damping: 30 }}
                onClick={e => e.stopPropagation()}
                className="w-full max-w-2xl max-h-[80vh] bg-white rounded-[2rem] shadow-2xl flex flex-col overflow-hidden"
              >
                {/* Header */}
                <div className="flex items-center gap-3 px-6 py-4 border-b border-slate-100 bg-gradient-to-br from-indigo-50/60 to-white flex-shrink-0">
                  <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-sm shadow-indigo-200 flex-shrink-0">
                    <Layers size={16} strokeWidth={2.5} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">Extracted Structure</p>
                    <h2 className="text-base font-extrabold text-slate-900 truncate">{viewingUnit.title}</h2>
                  </div>
                  <button onClick={() => setViewingUnit(null)}
                    className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0">
                    <X size={16} strokeWidth={2.5} />
                  </button>
                </div>

                {/* Body — book reading view */}
                <div className="flex-1 overflow-y-auto">
                  {!unitData ? (
                    <div className="text-center py-16 text-slate-400 px-6">
                      <Layers size={28} className="mx-auto mb-3 opacity-40" />
                      <p className="text-sm font-medium">No extracted data yet for this unit.</p>
                      <p className="text-xs mt-1">Click Extract in the toolbar to generate it.</p>
                    </div>
                  ) : (
                    <div className="max-w-[65ch] mx-auto px-8 py-8 space-y-10">
                      {(unitData.chapters ?? []).map((ch: any, ci: number) => (
                        <div key={ci}>
                          {/* Chapter title */}
                          <div className="mb-5 pb-3 border-b border-slate-100">
                            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-indigo-500 mb-0.5">Chapter {ci + 1}</p>
                            <h3 className="text-xl font-extrabold text-slate-900 leading-snug">{ch.chapter || `Chapter ${ci + 1}`}</h3>
                          </div>

                          {/* Per-topic content */}
                          {(ch.topics ?? []).length === 0 ? (
                            <p className="text-sm text-slate-400 italic">No topics assigned to this chapter.</p>
                          ) : (
                            <div className="space-y-6">
                              {(ch.topics ?? []).map((h: any, hi: number) => {
                                const mdComponents = {
                                  h1: ({ node, ...p }: any) => <h1 className="text-base font-extrabold text-slate-900 mt-4 mb-1.5 first:mt-0" {...p} />,
                                  h2: ({ node, ...p }: any) => <h2 className="text-[15px] font-bold text-slate-900 mt-4 mb-1.5 first:mt-0" {...p} />,
                                  h3: ({ node, ...p }: any) => <h3 className="text-[14px] font-bold text-slate-800 mt-3 mb-1" {...p} />,
                                  h4: ({ node, ...p }: any) => <h4 className="text-[13px] font-bold text-slate-800 mt-2 mb-1" {...p} />,
                                  p: ({ node, children, ...p }: any) => {
                                    const text = typeof children === 'string' ? children : Array.isArray(children) ? children.map((c: any) => (typeof c === 'string' ? c : '')).join('') : '';
                                    if (!showNoise && isNoisyParagraph(text)) return null;
                                    return <p className="mb-2.5 last:mb-0 text-slate-700 text-[13px] leading-relaxed" {...p}>{children}</p>;
                                  },
                                  ul: ({ node, ...p }: any) => <ul className="list-disc pl-5 mb-2.5 space-y-1 text-slate-700 text-[13px]" {...p} />,
                                  ol: ({ node, ...p }: any) => <ol className="list-decimal pl-5 mb-2.5 space-y-1 text-slate-700 text-[13px]" {...p} />,
                                  li: ({ node, ...p }: any) => <li className="leading-relaxed" {...p} />,
                                  blockquote: ({ node, ...p }: any) => <blockquote className="border-l-4 border-amber-300 pl-3 italic text-amber-800 bg-amber-50 py-1 rounded-r-lg my-2 text-[13px]" {...p} />,
                                  strong: ({ node, ...p }: any) => <strong className="font-bold text-slate-900" {...p} />,
                                  code: ({ node, ...p }: any) => <code className="px-1.5 py-0.5 rounded bg-slate-100 text-[11px] font-mono text-slate-800" {...p} />,
                                  pre: ({ node, ...p }: any) => <pre className="bg-slate-900 text-slate-100 rounded-xl p-3 overflow-x-auto text-[11px] my-2" {...p} />,
                                  table: ({ node, ...p }: any) => <div className="overflow-x-auto my-2"><table className="w-full text-[12px] border-collapse" {...p} /></div>,
                                  thead: ({ node, ...p }: any) => <thead className="bg-slate-50" {...p} />,
                                  th: ({ node, ...p }: any) => <th className="border border-slate-200 px-2.5 py-1.5 text-left font-bold text-slate-700" {...p} />,
                                  td: ({ node, ...p }: any) => <td className="border border-slate-200 px-2.5 py-1.5 align-top text-slate-700" {...p} />,
                                  hr: () => <hr className="my-4 border-slate-100" />,
                                  img: ({ node, alt, ...p }: any) => <img className="max-w-full rounded-lg my-2" alt={alt ?? ''} {...p} />,
                                };
                                return (
                                  <div key={hi} className="pl-3 border-l-2 border-slate-100">
                                    {/* Topic title */}
                                    <div className="flex items-center gap-2 mb-2">
                                      <h3 className="text-[15px] font-bold text-slate-900 leading-snug">{h.title}</h3>
                                    </div>
                                    {/* Data items: each heading's comment + content */}
                                    {(h.data ?? h.headings ?? []).length > 0 ? (
                                      <div className="space-y-4">
                                        {(h.data ?? h.headings ?? []).map((item: any, di: number) => (
                                          <div key={di}>
                                            {item.coordinates?.text && (
                                              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                                                {item.coordinates.text}
                                              </p>
                                            )}
                                            {item.comment && (
                                              <div className="ml-1 mb-2 pl-2 border-l-2 border-amber-300 bg-amber-50 py-1 rounded-r">
                                                <p className="text-[11px] text-amber-700 font-medium">{item.comment}</p>
                                              </div>
                                            )}
                                            {item.content ? (
                                              <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={mdComponents}>
                                                {item.content}
                                              </ReactMarkdown>
                                            ) : (
                                              <p className="text-[12px] text-slate-400 italic">No content extracted yet.</p>
                                            )}
                                            {(() => {
                                              const imgs = normImages(item.images);
                                              return (['content', 'question'] as ImageCategory[]).map(cat =>
                                                imgs[cat].length > 0 ? (
                                                  <div key={cat} className="mt-2">
                                                    <p className="text-[10px] font-bold uppercase tracking-wider text-sky-600 mb-1 capitalize">{cat} images</p>
                                                    <div className="flex flex-wrap gap-2">
                                                      {imgs[cat].map((url: string, ii: number) => (
                                                        <SignedImage key={`${cat}-${url}-${ii}`} path={url} className="w-24 h-24 object-cover rounded-lg border border-sky-200" />
                                                      ))}
                                                    </div>
                                                  </div>
                                                ) : null
                                              );
                                            })()}
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <p className="text-[12px] text-slate-400 italic">No content — click Extract in the toolbar.</p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Heading content preview drawer */}
      <AnimatePresence>
        {previewHeading && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-sm"
            onClick={() => setPreviewHeading(null)}>
            <motion.div initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-xl h-full bg-white shadow-2xl flex flex-col">
              <div className="flex shrink-0 flex-col px-6 py-4 border-b border-slate-100 gap-1">
                {/* Top row: level badge + title + action buttons */}
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => setPreviewFileOpen(p => !p)}
                    title={previewFileOpen ? 'Hide source' : 'Show source file'}
                    className={`inline-flex items-center gap-0.5 h-5 px-1.5 rounded text-[10px] font-extrabold flex-shrink-0 mt-0.5 transition-colors ${LEVEL_COLORS[previewHeading.level] ?? 'bg-slate-100 text-slate-500'}`}
                  >
                    H{previewHeading.level}
                    {previewFileOpen
                      ? <ChevronDown size={9} strokeWidth={3} />
                      : <ChevronRight size={9} strokeWidth={3} />}
                  </button>
                  <h2 className="text-base font-extrabold text-slate-900 leading-snug flex-1 min-w-0">{previewHeading.text}</h2>
                {/* Highlight (content) button */}
                <button
                  onClick={() => {
                    setHighlightBoxOpen(p => !p);
                    setHighlightTopicId(previewTopicId);
                    const topic = allTopics.find(item => item.id === previewTopicId);
                    setHighlightDraft(previewTopicId ? mdBulletsToDraft(contentOverrideFor(previewHeading, previewTopicId, topic?.title ?? '')) : '');
                    if (previewTopicId) { setCommentBoxOpen(false); setImageBoxOpen(false); }
                    setLoadRawOpen(false); setRawSelectedHKeys(new Set()); setAbsorbedHKeys([]); setRawContentMode(false);
                  }}
                  title={highlightBoxOpen ? 'Close' : 'Highlight content for a topic'}
                  className={`relative w-8 h-8 flex items-center justify-center rounded-lg transition-colors flex-shrink-0 ${
                    headingHasAnyContent(previewHeading)
                      ? 'bg-emerald-100 text-emerald-600 ring-1 ring-emerald-300'
                      : highlightBoxOpen
                      ? 'bg-slate-200 text-slate-700'
                      : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Highlighter size={14} strokeWidth={2.5} />
                  {headingHasAnyContent(previewHeading) && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white" />
                  )}
                </button>
                {/* Comment button */}
                <button
                  onClick={() => {
                    setCommentBoxOpen(p => !p);
                    setCommentTopicId(previewTopicId);
                    const topic = allTopics.find(item => item.id === previewTopicId);
                    setCommentDraft(previewTopicId ? commentFor(previewHeading, previewTopicId, topic?.title ?? '') ?? '' : '');
                    if (previewTopicId) { setHighlightBoxOpen(false); setImageBoxOpen(false); }
                  }}
                  title={commentBoxOpen ? 'Close' : 'Add / edit comment for a topic'}
                  className={`relative w-8 h-8 flex items-center justify-center rounded-lg transition-colors flex-shrink-0 ${
                    headingHasAnyComment(previewHeading)
                      ? 'bg-amber-100 text-amber-600 ring-1 ring-amber-300'
                      : commentBoxOpen
                      ? 'bg-slate-200 text-slate-700'
                      : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <MessageSquare size={14} strokeWidth={2.5} />
                  {headingHasAnyComment(previewHeading) && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 border-2 border-white" />
                  )}
                </button>
                {/* Image button */}
                <button
                  onClick={() => {
                    setImageBoxOpen(p => !p); setImageTopicId(previewTopicId);
                    if (previewTopicId) { setHighlightBoxOpen(false); setCommentBoxOpen(false); }
                  }}
                  title={imageBoxOpen ? 'Close' : 'Add / manage images for a topic'}
                  className={`relative w-8 h-8 flex items-center justify-center rounded-lg transition-colors flex-shrink-0 ${
                    headingHasAnyImage(previewHeading)
                      ? 'bg-sky-100 text-sky-600 ring-1 ring-sky-300'
                      : imageBoxOpen
                      ? 'bg-slate-200 text-slate-700'
                      : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <ImageIcon size={14} strokeWidth={2.5} />
                  {headingHasAnyImage(previewHeading) && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-sky-500 border-2 border-white" />
                  )}
                </button>
                <button
                  onClick={() => setShowNoise(p => !p)}
                  title={showNoise ? 'Hide noisy lines' : 'Show all lines'}
                  className={`w-8 h-8 flex items-center justify-center rounded-lg transition-colors flex-shrink-0 ${
                    showNoise
                      ? 'bg-violet-100 text-violet-600 ring-1 ring-violet-300'
                      : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {showNoise ? <Eye size={14} strokeWidth={2.5} /> : <EyeOff size={14} strokeWidth={2.5} />}
                </button>
                <button onClick={() => setPreviewHeading(null)}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0" aria-label="Close">
                  <X size={16} strokeWidth={2.5} />
                </button>
                </div>
                {/* File title row — revealed by clicking the H-level badge */}
                {previewFileOpen && (
                  <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600 flex items-center gap-1 truncate">
                    <FileText size={9} strokeWidth={2.5} /> {previewHeading.fileTitle}
                  </p>
                )}
              </div>

              {/* Highlight (content) box */}
              <div className="min-h-0 flex-1 overflow-y-auto">
              <AnimatePresence>
                {highlightBoxOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="overflow-hidden border-b border-emerald-100 bg-emerald-50/60"
                  >
                    <div className="px-6 py-3 space-y-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1">
                        <Highlighter size={10} strokeWidth={2.5} /> Content for a topic
                      </p>

                      {/* Step 1: pick a topic */}
                      {previewTopicId ? null : allTopics.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">Add topics to your units first, then come back to highlight content.</p>
                      ) : (
                        <div className="space-y-1">
                          <p className="text-[10px] text-slate-500 font-semibold">Which topic is this content for?</p>
                          <div className="flex flex-col gap-1 max-h-32 overflow-y-auto">
                            {allTopics.map(t => {
                              const existing = contentOverrideFor(previewHeading, t.id, t.title);
                              const selected = highlightTopicId === t.id;
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => { setHighlightTopicId(t.id); setHighlightDraft(mdBulletsToDraft(existing)); setLoadRawOpen(false); setRawSelectedHKeys(new Set()); setAbsorbedHKeys([]); setRawContentMode(false); }}
                                  className={`flex items-start gap-2 w-full text-left px-3 py-2 rounded-xl border text-xs transition-colors ${
                                    selected
                                      ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                                      : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300'
                                  }`}
                                >
                                  <span className="flex-1 min-w-0">
                                    <span className="font-bold block truncate">{t.title}</span>
                                    <span className="text-[10px] text-slate-400 truncate">{t.unitTitle} › {t.chapterTitle}</span>
                                  </span>
                                  {existing !== undefined && <span className="flex-shrink-0 text-[10px] font-bold text-emerald-500 mt-0.5">Custom</span>}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Step 2: highlight content below + edit bullets */}
                      {highlightTopicId && (
                        <>
                          <p className="text-[10px] text-emerald-700/80">
                            Highlight text in the content below to add it here. Each highlight becomes a new bullet — press Enter to add your own.
                          </p>
                          {/* Load raw + AI refine toolbar */}
                          <div className="flex items-center gap-2 flex-wrap relative">
                            {/* Load raw content — opens heading picker dropdown */}
                            <div className="relative" ref={loadRawDropdownRef}>
                              <button
                                type="button"
                                onClick={() => {
                                  if (insertingRaw || refining) return;
                                  // Pre-select the host heading and open dropdown
                                  const hostKey = hKey(previewHeading!);
                                  setRawSelectedHKeys(new Set([hostKey]));
                                  setLoadRawOpen(v => !v);
                                }}
                                disabled={insertingRaw || refining}
                                title="Choose headings whose raw markdown to merge into the content box"
                                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-emerald-200 bg-white text-emerald-700 text-[11px] font-bold hover:bg-emerald-50 transition-colors disabled:opacity-50"
                              >
                                {insertingRaw
                                  ? <Loader2 size={11} className="animate-spin" />
                                  : <FileText size={11} strokeWidth={2.5} />}
                                {insertingRaw ? 'Loading…' : 'Load raw content'}
                              </button>

                              {/* Heading picker dropdown */}
                              {loadRawOpen && (() => {
                                const topicHeadings = (() => {
                                  for (const u of units) for (const c of u.chapters) for (const t of c.topics)
                                    if (t.id === highlightTopicId) return t.headings;
                                  return [] as HeadingNode[];
                                })();
                                const hostKey = hKey(previewHeading!);
                                return (
                                  <div className="absolute left-0 top-full mt-1 z-30 bg-white border border-slate-200 rounded-xl shadow-xl p-2 min-w-[240px] max-w-xs">
                                    <p className="text-[10px] text-slate-400 font-semibold px-1 pb-1.5 border-b border-slate-100 mb-1.5">
                                      Select headings to merge
                                    </p>
                                    <div className="flex flex-col gap-0.5 max-h-48 overflow-y-auto mb-2">
                                      {topicHeadings.length === 0 && (
                                        <p className="text-[10px] text-slate-400 px-1 py-1">No headings assigned to this topic.</p>
                                      )}
                                      {topicHeadings.map(h => {
                                        const k = hKey(h);
                                        const isHost = k === hostKey;
                                        const checked = rawSelectedHKeys.has(k);
                                        return (
                                          <label key={k}
                                            className={`flex items-start gap-2 px-2 py-1.5 rounded-lg cursor-pointer text-[11px] ${isHost ? 'bg-emerald-50 text-emerald-800' : 'hover:bg-slate-50 text-slate-700'}`}
                                          >
                                            <input
                                              type="checkbox"
                                              checked={checked}
                                              disabled={isHost}
                                              onChange={() => {
                                                setRawSelectedHKeys(prev => {
                                                  const next = new Set(prev);
                                                  if (next.has(k)) next.delete(k); else next.add(k);
                                                  return next;
                                                });
                                              }}
                                              className="mt-0.5 accent-emerald-500 flex-shrink-0"
                                            />
                                            <span className="leading-snug">
                                              {isHost && <span className="text-[9px] font-bold uppercase tracking-wide text-emerald-600 mr-1">[host]</span>}
                                              {'H' + h.level + ' — '}
                                              <span className="font-medium">{h.text}</span>
                                              <span className="text-[9px] text-slate-400 ml-1">({h.fileTitle})</span>
                                            </span>
                                          </label>
                                        );
                                      })}
                                    </div>
                                    <div className="flex gap-2 border-t border-slate-100 pt-1.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const absorbed = new Set(rawSelectedHKeys);
                                          absorbed.delete(hostKey);
                                          insertRawForTopic(previewHeading!, highlightTopicId, absorbed);
                                        }}
                                        disabled={rawSelectedHKeys.size === 0}
                                        className="flex-1 h-7 rounded-lg bg-emerald-500 text-white text-[11px] font-bold hover:bg-emerald-600 transition-colors disabled:opacity-50"
                                      >
                                        Load selected
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setLoadRawOpen(false)}
                                        className="h-7 px-2.5 rounded-lg border border-slate-200 text-slate-500 text-[11px] hover:bg-slate-50 transition-colors"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                );
                              })()}
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                const t = allTopics.find(x => x.id === highlightTopicId);
                                refineContentWithAi(highlightDraft, t?.title ?? '');
                              }}
                              disabled={refining || insertingRaw || !highlightDraft.trim()}
                              title="Use AI to refine and restructure the content in the box below"
                              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-violet-200 bg-white text-violet-700 text-[11px] font-bold hover:bg-violet-50 transition-colors disabled:opacity-50"
                            >
                              {refining
                                ? <Loader2 size={11} className="animate-spin" />
                                : <Sparkles size={11} strokeWidth={2.5} />}
                              {refining ? 'Refining…' : 'Refine with AI'}
                            </button>

                            {/* Absorbed headings badge */}
                            {absorbedHKeys.length > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold">
                                <AlertCircle size={9} strokeWidth={2.5} />
                                {absorbedHKeys.length} heading{absorbedHKeys.length > 1 ? 's' : ''} will be absorbed
                              </span>
                            )}
                          </div>
                          <AutoFitTextarea
                            rows={4}
                            value={highlightDraft}
                            onChange={e => setHighlightDraft(e.target.value)}
                            placeholder="Load raw content or highlight text below, then optionally refine with AI."
                            className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white text-sm text-slate-700 outline-none focus:border-emerald-400 transition-colors leading-relaxed"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              onClick={async () => {
                                const t = allTopics.find(x => x.id === highlightTopicId);
                                // If there are absorbed headings, confirm before proceeding
                                if (absorbedHKeys.length > 0) {
                                  const names = absorbedHKeys.map(k => {
                                    for (const u of units) for (const c of u.chapters) for (const tp of c.topics)
                                      if (tp.id === highlightTopicId) {
                                        const found = tp.headings.find(h => hKey(h) === k);
                                        if (found) return `H${found.level} — ${found.text}`;
                                      }
                                    return k;
                                  });
                                  const ok = window.confirm(
                                    `${absorbedHKeys.length} heading${absorbedHKeys.length > 1 ? 's' : ''} will be removed from topic "${t?.title ?? ''}" and absorbed into this heading's content:\n\n${names.map(n => `  • ${n}`).join('\n')}\n\nThey will remain visible in the heading panel but will no longer appear under this topic. Proceed?`
                                  );
                                  if (!ok) return;
                                  // Remove absorbed headings from the topic
                                  const toRemove = new Set(absorbedHKeys);
                                  setUnits(prev => prev.map(u => ({
                                    ...u,
                                    chapters: u.chapters.map(c => ({
                                      ...c,
                                      topics: c.topics.map(tp =>
                                        tp.id !== highlightTopicId ? tp : {
                                          ...tp,
                                          headings: tp.headings.filter(h => !toRemove.has(hKey(h))),
                                        }
                                      ),
                                    })),
                                  })));
                                  setAbsorbedHKeys([]);
                                }
                                const md = rawContentMode ? highlightDraft : draftToMdBullets(highlightDraft);
                                await saveContentOverride(previewHeading, highlightTopicId, t?.title ?? '', md || null);
                                setRawContentMode(false);
                                setHighlightBoxOpen(false);
                              }}
                              disabled={savingHighlight}
                              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600 transition-colors disabled:opacity-60"
                            >
                              {savingHighlight ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} strokeWidth={3} />}
                              {savingHighlight ? 'Saving…' : 'Save'}
                            </button>
                            {contentOverrideFor(previewHeading, highlightTopicId, allTopics.find(x => x.id === highlightTopicId)?.title ?? '') !== undefined && (
                              <button
                                onClick={async () => {
                                  const t = allTopics.find(x => x.id === highlightTopicId);
                                  await saveContentOverride(previewHeading, highlightTopicId, t?.title ?? '', null);
                                  setHighlightDraft('');
                                }}
                                disabled={savingHighlight}
                                title="Clear — use the whole section content"
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-bold transition-colors disabled:opacity-60"
                              >
                                <Trash2 size={12} strokeWidth={2.5} /> Reset
                              </button>
                            )}
                            <button onClick={() => { setHighlightBoxOpen(false); setLoadRawOpen(false); setRawSelectedHKeys(new Set()); setAbsorbedHKeys([]); setRawContentMode(false); }}
                              className="ml-auto text-xs text-slate-400 hover:text-slate-600 transition-colors">
                              Cancel
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Comment box */}
              <AnimatePresence>
                {commentBoxOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="overflow-hidden border-b border-amber-100 bg-amber-50/60"
                  >
                    <div className="px-6 py-3 space-y-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 flex items-center gap-1">
                        <MessageSquare size={10} strokeWidth={2.5} /> Comment for a topic
                      </p>

                      {/* Step 1: pick a topic */}
                      {previewTopicId ? null : allTopics.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">Add topics to your units first, then come back to comment.</p>
                      ) : (
                        <div className="space-y-1">
                          <p className="text-[10px] text-slate-500 font-semibold">Which topic is this comment for?</p>
                          <div className="flex flex-col gap-1 max-h-36 overflow-y-auto">
                            {allTopics.map(t => {
                              const existing = commentFor(previewHeading, t.id, t.title);
                              const selected = commentTopicId === t.id;
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => {
                                    setCommentTopicId(t.id);
                                    setCommentDraft(existing ?? '');
                                  }}
                                  className={`flex items-start gap-2 w-full text-left px-3 py-2 rounded-xl border text-xs transition-colors ${
                                    selected
                                      ? 'border-amber-400 bg-amber-50 text-amber-800'
                                      : 'border-slate-200 bg-white text-slate-600 hover:border-amber-300'
                                  }`}
                                >
                                  <span className="flex-1 min-w-0">
                                    <span className="font-bold block truncate">{t.title}</span>
                                    <span className="text-[10px] text-slate-400 truncate">{t.unitTitle} › {t.chapterTitle}</span>
                                  </span>
                                  {existing && <span className="flex-shrink-0 text-[10px] font-bold text-amber-500 mt-0.5">Has comment</span>}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Step 2: write the comment for the selected topic */}
                      {commentTopicId && (
                        <>
                          <AutoFitTextarea
                            autoFocus
                            rows={3}
                            value={commentDraft}
                            onChange={e => setCommentDraft(e.target.value)}
                            placeholder="Write instructions, notes, or context for this section under this topic…"
                            className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-white text-sm text-slate-700 outline-none focus:border-amber-400 resize-none transition-colors"
                          />
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              onClick={() => {
                                const t = allTopics.find(x => x.id === commentTopicId);
                                saveComment(previewHeading, commentTopicId, t?.title ?? '', commentDraft);
                              }}
                              disabled={savingComment || refiningComment}
                              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 transition-colors disabled:opacity-60"
                            >
                              {savingComment ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} strokeWidth={3} />}
                              {savingComment ? 'Saving…' : 'Save'}
                            </button>
                            <button
                              onClick={() => {
                                const t = allTopics.find(x => x.id === commentTopicId);
                                refineCommentWithAi(previewHeading, t?.title ?? '', commentDraft);
                              }}
                              disabled={refiningComment || savingComment}
                              title="Use AI to refine this comment using the section content as context"
                              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-violet-600 text-white text-xs font-bold hover:bg-violet-700 transition-colors disabled:opacity-60"
                            >
                              {refiningComment ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} strokeWidth={2} />}
                              {refiningComment ? 'Refining…' : 'Refine with AI'}
                            </button>
                            {commentFor(previewHeading, commentTopicId, allTopics.find(x => x.id === commentTopicId)?.title ?? '') && (
                              <button
                                onClick={() => {
                                  const t = allTopics.find(x => x.id === commentTopicId);
                                  saveComment(previewHeading, commentTopicId, t?.title ?? '', '');
                                }}
                                disabled={savingComment || refiningComment}
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-bold transition-colors disabled:opacity-60"
                              >
                                <Trash2 size={12} strokeWidth={2.5} /> Remove
                              </button>
                            )}
                            <button onClick={() => setCommentBoxOpen(false)}
                              className="ml-auto text-xs text-slate-400 hover:text-slate-600 transition-colors">
                              Cancel
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Image box */}
              <AnimatePresence>
                {imageBoxOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="overflow-hidden border-b border-sky-100 bg-sky-50/60"
                  >
                    <div className="px-6 py-3 space-y-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-sky-700 flex items-center gap-1">
                        <ImageIcon size={10} strokeWidth={2.5} /> Images for a topic
                      </p>

                      {/* Step 1: pick a topic */}
                      {previewTopicId ? null : allTopics.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">Add topics to your units first, then come back to add images.</p>
                      ) : (
                        <div className="space-y-1">
                          <p className="text-[10px] text-slate-500 font-semibold">Which topic are these images for?</p>
                          <div className="flex flex-col gap-1 max-h-32 overflow-y-auto">
                            {allTopics.map(t => {
                              const existing = imagesFor(previewHeading, t.id, t.title);
                              const selected = imageTopicId === t.id;
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => setImageTopicId(t.id)}
                                  className={`flex items-start gap-2 w-full text-left px-3 py-2 rounded-xl border text-xs transition-colors ${
                                    selected
                                      ? 'border-sky-400 bg-sky-50 text-sky-800'
                                      : 'border-slate-200 bg-white text-slate-600 hover:border-sky-300'
                                  }`}
                                >
                                  <span className="flex-1 min-w-0">
                                    <span className="font-bold block truncate">{t.title}</span>
                                    <span className="text-[10px] text-slate-400 truncate">{t.unitTitle} › {t.chapterTitle}</span>
                                  </span>
                                  {bucketsCount(existing) > 0 && (
                                    <span className="flex-shrink-0 text-[10px] font-bold text-sky-500 mt-0.5">
                                      {existing.content.length}c · {existing.question.length}q
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Step 2: choose category, upload + manage images */}
                      {imageTopicId && (() => {
                        const topic = allTopics.find(x => x.id === imageTopicId);
                        const buckets = imagesFor(previewHeading, imageTopicId, topic?.title ?? '');
                        return (
                          <div className="space-y-2">
                            {(['content', 'question'] as ImageCategory[]).map(category => (
                              <div key={category} className="space-y-2">
                                <p className="text-[11px] font-semibold text-blue-700">{category === 'content' ? 'Content images' : 'Question images'}</p>
                                {buckets[category].map((url, index) => (
                                  <div key={`${url}-${index}`} className="flex items-stretch gap-1.5">
                                    <div className="min-w-0 flex-1 rounded-md border border-blue-200 bg-white px-3 py-2 text-xs text-slate-700"><a href={/^https?:\/\//i.test(url) ? url : undefined} target="_blank" rel="noreferrer" className="break-all hover:text-blue-700 hover:underline">{url || 'Empty image reference'}</a></div>
                                    <button type="button" aria-label={`Remove header ${category} image ${index + 1}`} title="Remove image" disabled={savingImages}
                                      onClick={async () => {
                                        if (await confirm({ title: 'Remove image reference?', message: 'Remove this image from this header under the selected topic? The uploaded file will not be deleted.', confirmLabel: 'Remove reference', tone: 'rose' })) await saveImages(previewHeading, imageTopicId, topic?.title ?? '', { ...buckets, [category]: buckets[category].filter((_, position) => position !== index) });
                                      }} className="grid w-8 shrink-0 place-items-center rounded-md border border-rose-200 bg-rose-50 text-rose-500 hover:bg-rose-100 disabled:opacity-40"><X size={13} /></button>
                                  </div>
                                ))}
                                <div className="flex items-stretch gap-1.5">
                                  <div className="min-w-0 flex-1 rounded-md border border-blue-200 bg-white px-3 py-2 text-xs text-slate-400">Upload an image…</div>
                                  <label className={`inline-flex shrink-0 items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 ${savingImages ? 'pointer-events-none opacity-50' : 'cursor-pointer'}`}>
                                    {savingImages ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />} {savingImages ? 'Uploading…' : 'Upload'}
                                    <input type="file" accept="image/*" multiple className="sr-only" disabled={savingImages} aria-label={`Upload header ${category} images`}
                                      onChange={async event => {
                                        const picked = Array.from(event.target.files ?? []);
                                        event.target.value = '';
                                        if (!picked.length) return;
                                        setSavingImages(true);
                                        try {
                                          const uploaded = await uploadImages(previewHeading, category, picked);
                                          if (uploaded.length) await saveImages(previewHeading, imageTopicId, topic?.title ?? '', { ...buckets, [category]: [...buckets[category], ...uploaded] });
                                        } catch (error: any) { toast.error(error?.message ?? 'Image upload failed.'); }
                                        finally { setSavingImages(false); }
                                      }} />
                                  </label>
                                </div>
                              </div>
                            ))}
                            <button onClick={() => setImageBoxOpen(false)}
                              className="ml-2 text-xs text-slate-400 hover:text-slate-600 transition-colors">
                              Done
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="px-6 py-6 sm:px-8">
                {previewTopicId && <section aria-label="Header comments" className="mb-7 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3.5">
                  <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-600"><MessageSquare size={12} /> Comment</h3>
                  {(() => {
                    const selectedTopicId = previewTopicId;
                    const topics = selectedTopicId ? allTopics.filter(topic => topic.id === selectedTopicId) : allTopics;
                    const comments = topics.map(topic => ({ ...topic, comment: commentFor(previewHeading, topic.id, topic.title) })).filter(topic => topic.comment?.trim());
                    return comments.length ? <div className="space-y-3">{comments.map(topic => <div key={topic.id}>
                      {!selectedTopicId && <p className="mb-1 text-[10px] font-semibold text-blue-600">{topic.title}</p>}
                      <p className="whitespace-pre-wrap break-words text-[13px] leading-6 text-blue-900">{topic.comment}</p>
                    </div>)}</div> : <p className="text-xs italic text-blue-500">No comment yet. Use the comment button above to add one.</p>;
                  })()}
                </section>}
                <h3 className="mb-4 border-b border-slate-100 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">Source content</h3>
                {previewLoading ? (
                  <div className="flex items-center justify-center gap-2 py-20 text-slate-400">
                    <Loader2 size={18} className="animate-spin" />
                    <span className="text-sm font-medium">Loading content…</span>
                  </div>
                ) : previewError ? (
                  <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-50 text-rose-700 text-sm font-medium">
                    <AlertCircle size={14} strokeWidth={2.5} /> {previewError}
                  </div>
                ) : previewContent || contentOverrideFor(previewHeading, highlightTopicId || previewTopicId, allTopics.find(topic => topic.id === (highlightTopicId || previewTopicId))?.title ?? '') ? (
                  (() => {
                    const contentTopicId = highlightTopicId || previewTopicId;
                    const activeOverride = contentTopicId
                      ? contentOverrideFor(previewHeading!, contentTopicId, allTopics.find(t => t.id === contentTopicId)?.title ?? '')
                      : undefined;
                    const selectingSource = highlightBoxOpen && !!highlightTopicId;
                    const displayContent = selectingSource ? previewContent : activeOverride !== undefined ? activeOverride : previewContent;
                    const isCustom = !selectingSource && activeOverride !== undefined;
                    return (
                  <div>
                    {/* Source indicator */}
                    {highlightTopicId && (
                      <div className={`flex items-center gap-1.5 mb-3 px-2.5 py-1 rounded-lg w-fit text-[10px] font-bold uppercase tracking-wider ${
                        isCustom
                          ? 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200'
                          : 'bg-slate-50 text-slate-400 ring-1 ring-slate-200'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${isCustom ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                        {isCustom ? 'Custom content' : 'Original source'}
                      </div>
                    )}
                    <div
                      onMouseUp={event => {
                        if (!highlightBoxOpen || !highlightTopicId) return;
                        const selection = window.getSelection();
                        if (!selection?.rangeCount) return;
                        const range = selection.getRangeAt(0);
                        if (!event.currentTarget.contains(range.startContainer) || !event.currentTarget.contains(range.endContainer)) return;
                        const sel = selection.toString();
                        if (!sel.trim()) return;
                        const slice = rawSliceForSelection(displayContent, sel) ?? sel;
                        appendHighlightToDraft(slice);
                        selection.removeAllRanges();
                      }}
                      className={`text-[14px] leading-7 text-slate-700 break-words rounded-lg transition-all ${
                        highlightBoxOpen && highlightTopicId ? 'ring-2 ring-emerald-200 bg-emerald-50/20 cursor-text px-2 py-1 -mx-2' : ''
                      }`}
                    >
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      skipHtml
                      components={{
                        h1: ({ node, ...p }) => <h1 className="text-xl font-bold leading-8 text-slate-900 mt-6 mb-4 first:mt-0" {...p} />,
                        h2: ({ node, ...p }) => <h2 className="text-lg font-bold text-slate-900 mt-6 mb-3 first:mt-0" {...p} />,
                        h3: ({ node, ...p }) => <h3 className="text-base font-bold text-slate-900 mt-5 mb-2 first:mt-0" {...p} />,
                        h4: ({ node, ...p }) => <h4 className="text-[13px] font-bold text-slate-800 mt-3 mb-1 first:mt-0" {...p} />,
                        p: ({ node, children, ...p }) => {
                          const text = typeof children === 'string' ? children : Array.isArray(children) ? children.map(c => (typeof c === 'string' ? c : '')).join('') : '';
                          if (!showNoise && !selectingSource && isNoisyParagraph(text)) return null;
                          return <p className="mb-4 whitespace-pre-line last:mb-0" {...p}>{children}</p>;
                        },
                        ul: ({ node, ...p }) => <ul className="list-disc pl-5 mb-3 space-y-1" {...p} />,
                        ol: ({ node, ...p }) => <ol className="list-decimal pl-5 mb-3 space-y-1" {...p} />,
                        li: ({ node, ...p }) => <li className="leading-relaxed" {...p} />,
                        a: ({ node, ...p }) => <a className="text-orange-600 underline hover:text-orange-700" target="_blank" rel="noreferrer" {...p} />,
                        strong: ({ node, ...p }) => <strong className="font-bold text-slate-900" {...p} />,
                        em: ({ node, ...p }) => <em className="italic" {...p} />,
                        blockquote: ({ node, ...p }) => <blockquote className="border-l-4 border-orange-200 pl-4 italic text-slate-500 my-3" {...p} />,
                        code: ({ node, ...p }) => <code className="px-1.5 py-0.5 rounded bg-slate-100 text-[12px] font-mono text-slate-800" {...p} />,
                        pre: ({ node, ...p }) => <pre className="bg-slate-900 text-slate-100 rounded-xl p-3 overflow-x-auto text-[12px] my-3" {...p} />,
                        hr: () => <hr className="my-4 border-slate-100" />,
                        table: ({ node, ...p }) => <div className="overflow-x-auto my-3"><table className="w-full text-[12px] border-collapse" {...p} /></div>,
                        thead: ({ node, ...p }) => <thead className="bg-slate-50" {...p} />,
                        th: ({ node, ...p }) => <th className="border border-slate-200 px-2.5 py-1.5 text-left font-bold text-slate-700" {...p} />,
                        td: ({ node, ...p }) => <td className="border border-slate-200 px-2.5 py-1.5 align-top" {...p} />,
                        img: ({ node, alt, ...p }: any) => <img className="max-w-full rounded-lg my-3" alt={alt ?? ''} {...p} />,
                      }}
                    >
                      {displayContent}
                    </ReactMarkdown>
                    </div>
                  </div>
                    );
                  })()
                ) : (
                  <div className="text-center py-20 text-slate-400">
                    <FileText size={28} className="mx-auto mb-3 opacity-50" />
                    <p className="text-sm font-medium">This heading has no content directly beneath it.</p>
                    <p className="text-xs mt-1">Its content may live under its sub-headings.</p>
                  </div>
                )}
              </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>

    {/* AI Topic Wizard */}
    {wizardOpen && wizardTopicId && (() => {
      const topic = units.flatMap(u => u.chapters.flatMap(c => c.topics)).find(t => t.id === wizardTopicId);
      if (!topic) return null;
      return (
        <BibliographyAiWizard
          open={wizardOpen}
          onClose={() => { setWizardOpen(false); setWizardTopicId(null); }}
          topicId={wizardTopicId}
          topicTitle={topic.title}
          chapterTitle={wizardChapterTitle}
          siblingTopics={wizardSiblingTopics}
          topicHeadings={topic.headings}
          allSourceHeadings={allSourceHeadings}
          getMarkdown={getMarkdown}
          sliceSection={sliceSection}
          onAssignHeadings={wizardAssignHeadings}
          onAbsorbHeadings={wizardAbsorbHeadings}
          onSaveContent={saveContentOverride}
          onSaveComment={saveComment}
        />
      );
    })()}
    </>
  );
};
