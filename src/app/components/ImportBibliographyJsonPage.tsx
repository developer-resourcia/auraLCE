import { OUTLINE_IMPORT_SAMPLE, OUTLINE_IMPORT_PROMPT } from "../../utils/importFormats";
import { normalizeOutlineImport } from '../utils/outlineImport';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { FileJson, X, BookOpen, Loader2, Library } from 'lucide-react';
import { motion } from 'motion/react';
import { JsonImportPageShell } from './JsonImportPageShell';
import type { ImportMode } from './JsonImportSheet';
import { supabase } from '../../utils/supabase/client';
import { fetchBibMarkdown } from '../../utils/bibliographyMarkdown';
import { toast } from 'sonner';

const SAMPLE_JSON = OUTLINE_IMPORT_SAMPLE;

const AI_PROMPT_CONTEXT = OUTLINE_IMPORT_PROMPT;

// ─── Select Book Modal ────────────────────────────────────────────────────────
// Lists the parsed books (Aura_Bibliography files) for the current source, exactly
// like the download's "choose book" picker, so the AI source payload is built from
// one specific book's headings + content.

type BookOption = { id: string; title: string; headingCount: number };

const SelectBookModal: React.FC<{
  open: boolean;
  sourceId: string;
  onSelect: (fileIds: string[]) => Promise<void>;
  onClose: () => void;
}> = ({ open, sourceId, onSelect, onClose }) => {
  const [books, setBooks] = useState<BookOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !sourceId) return;
    setLoading(true);
    setBooks([]);
    setSelectedIds(new Set());
    supabase
      .from('Aura_Bibliography')
      .select('id, title, heading_index')
      .eq('source_id', sourceId)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        const parsed = (data || [])
          .map((f: any) => ({
            id: f.id,
            title: f.title || 'Untitled book',
            headingCount: Array.isArray(f.heading_index) ? f.heading_index.length : 0,
          }))
          .filter((b: BookOption) => b.headingCount > 0);
        setBooks(parsed);
        setLoading(false);
      });
  }, [open, sourceId]);

  useEffect(() => {
    if (!open) { setSelectedIds(new Set()); setSubmitting(false); }
  }, [open]);

  if (!open) return null;

  const toggle = (id: string) => setSelectedIds(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  const handleLoad = async () => {
    if (!selectedIds.size || submitting) return;
    setSubmitting(true);
    await onSelect([...selectedIds]);
    setSubmitting(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-sm shadow-indigo-200 flex-shrink-0">
              <Library size={18} strokeWidth={2.5} />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 leading-tight">Choose Books</h2>
              <p className="text-xs text-slate-500 mt-0.5">Select one or more — headings + content become the AI source</p>
            </div>
          </div>
          <button type="button" onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0">
            <X size={16} strokeWidth={2.5} />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 max-h-[26rem] overflow-y-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-14 gap-3 text-slate-400">
              <Loader2 size={22} className="animate-spin text-indigo-500" />
              <p className="text-xs font-medium">Loading books…</p>
            </div>
          ) : books.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 gap-3 text-center">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
                <BookOpen size={22} strokeWidth={2} />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-700">No parsed books found</p>
                <p className="text-xs text-slate-400 mt-1">Parse a book in this library first, then try again.</p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {books.map(book => {
                const checked = selectedIds.has(book.id);
                return (
                  <label key={book.id}
                    className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl border text-left transition-all cursor-pointer ${checked ? 'bg-indigo-50/80 border-indigo-200' : 'border-slate-100 bg-slate-50/60 hover:bg-indigo-50/40 hover:border-indigo-100'} ${submitting ? 'opacity-60 pointer-events-none' : ''}`}
                  >
                    <input type="checkbox" checked={checked} onChange={() => toggle(book.id)}
                      className="w-4 h-4 rounded accent-indigo-600 flex-shrink-0" />
                    <div className={`w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white flex-shrink-0 shadow-sm shadow-indigo-200 transition-transform ${checked ? 'scale-105' : ''}`}>
                      <BookOpen size={16} strokeWidth={2.5} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-slate-800 truncate">{book.title}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{book.headingCount} headings</p>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        {books.length > 0 && (
          <div className="px-4 pb-4 pt-2 border-t border-slate-100">
            <button type="button" onClick={handleLoad}
              disabled={selectedIds.size === 0 || submitting}
              className="w-full flex items-center justify-center gap-2 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white text-sm font-bold shadow-md shadow-indigo-200 hover:opacity-95 transition-opacity disabled:opacity-40"
            >
              {submitting
                ? <><Loader2 size={15} className="animate-spin" /> Loading content…</>
                : selectedIds.size > 0
                ? `Load ${selectedIds.size} book${selectedIds.size === 1 ? '' : 's'} as AI source`
                : 'Select books above'}
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export const ImportBibliographyJsonPage: React.FC = () => {
  const { subjectId, sourceId, classId } = useParams<{
    subjectId: string;
    sourceId: string;
    classId?: string;
  }>();
  const navigate = useNavigate();

  const subjectBase = classId
    ? `/classes/${classId}/subjects/${subjectId}`
    : `/subjects/${subjectId}`;
  const returnTo = `${subjectBase}/bibliography/${sourceId}`;

  // Select source modal
  const [selectSourceOpen, setSelectSourceOpen] = useState(false);
  const resolveRef = useRef<((content: string | null) => void) | null>(null);

  const getAiSourceContent = (): Promise<string | null> => {
    setSelectSourceOpen(true);
    return new Promise(resolve => {
      resolveRef.current = resolve;
    });
  };

  const handleSourceModalClose = () => {
    setSelectSourceOpen(false);
    resolveRef.current?.(null);
    resolveRef.current = null;
  };

  // Mirrors BibliographyAuthorPage.sliceSection exactly.
  const sliceSection = (markdown: string, level: number, position: number): string => {
    const lines = markdown.split('\n');
    const out: string[] = [];
    for (let i = position + 1; i < lines.length; i++) {
      const m = lines[i].match(/^(#{1,6})\s+(.+)$/);
      if (m && m[1].length <= level) break;
      out.push(lines[i]);
    }
    return out.join('\n').trim();
  };

  const handleBookSelect = async (pickedFileIds: string[]) => {
    if (!pickedFileIds.length) return;

    const { data: files, error } = await supabase
      .from('Aura_Bibliography')
      .select('id, title, heading_index, markdown_storage_path, miscellaneous')
      .in('id', pickedFileIds);

    if (error || !files?.length) {
      setSelectSourceOpen(false);
      toast.error('Could not load the selected books.');
      resolveRef.current?.(null);
      resolveRef.current = null;
      return;
    }

    // Sort in the order the user picked (preserves Aura_Bibliography created_at order).
    const fileMap = new Map(files.map((f: any) => [f.id, f]));
    const ordered = pickedFileIds.map(id => fileMap.get(id)).filter(Boolean) as any[];

    const allBlocks: string[] = [];
    let skippedBooks = 0;

    for (const file of ordered) {
      let markdown = '';
      if (file.markdown_storage_path) {
        try {
          markdown = await fetchBibMarkdown(file.markdown_storage_path);
        } catch { /* fall through */ }
      }
      if (!markdown) { skippedBooks++; continue; }

      const miscSet = new Set<string>(
        Array.isArray(file.miscellaneous) ? file.miscellaneous : []
      );
      for (const h of (file.heading_index ?? [])) {
        const id = `${file.id}:${h.position}`;
        if (miscSet.has(id)) continue;
        const content = sliceSection(markdown, h.level, h.position);
        allBlocks.push(`${'#'.repeat(h.level)} ${h.text}\nid: ${id}\n\n${content}`);
      }
    }

    setSelectSourceOpen(false);

    if (allBlocks.length === 0) {
      toast.error(skippedBooks > 0
        ? `${skippedBooks} book${skippedBooks === 1 ? ' has' : 's have'} no parsed content yet.`
        : 'No headings found in the selected books.');
      resolveRef.current?.(null);
      resolveRef.current = null;
      return;
    }

    const loadedCount = ordered.length - skippedBooks;
    if (skippedBooks > 0) {
      toast.warning(`Loaded ${loadedCount} of ${ordered.length} books — ${skippedBooks} had no content.`);
    } else {
      toast.success(`Loaded ${loadedCount} book${loadedCount === 1 ? '' : 's'} — ${allBlocks.length} headings as AI source.`);
    }
    resolveRef.current?.(allBlocks.join('\n\n---\n\n'));
    resolveRef.current = null;
  };

  const handleSubmit = (text: string, mode: ImportMode) => {
    let payload: any;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error('That is not valid JSON. Check for stray commas, missing brackets, or markdown fences.');
    }
    const normalized = normalizeOutlineImport(payload);
    navigate(returnTo, { state: { importedBibJson: normalized, importMode: mode } });
  };

  return (
    <>
      <JsonImportPageShell
        title="Import Bibliography JSON"
        contextLabel="Bibliography Author"
        icon={<FileJson size={20} strokeWidth={2.5} />}
        allowFileUpload
        sampleJson={SAMPLE_JSON}
        placeholder='{ "units": [{ "title": "...", "chapters": [{ "title": "...", "topics": [{ "title": "...", "headings": [{ "id": "COPY_REAL_HEADER_ID" }], "segments": [] }] }] }] }'
        submitLabel="Import"
        onSubmit={handleSubmit}
        aiPromptContext={AI_PROMPT_CONTEXT}
        getAiSourceContent={getAiSourceContent}
      />

      <SelectBookModal
        open={selectSourceOpen}
        sourceId={sourceId ?? ''}
        onSelect={handleBookSelect}
        onClose={handleSourceModalClose}
      />
    </>
  );
};
