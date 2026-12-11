import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate, useParams } from 'react-router';
import { supabase } from '../../utils/supabase/client';
import { deleteFromR2 } from '../../utils/r2Upload';
import {
  insertAndUploadBibliographyFile,
  stepBibliographyParse,
  retryBibliographyParse,
} from '../../utils/bibliographyParsePoller';
import { toast } from 'sonner';
import { useOnlineStatus } from '../context/OnlineStatusContext';
import { cache, cacheKeys } from '../../utils/offlineCache';
import { SkeletonListGroup, Skeleton } from './Skeleton';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import { RowActionMenu } from './RowActionMenu';
import {
  BookMarked, Plus, X, Check, Type, Loader2, Pencil, Trash2,
  Upload, FileText, Layers, CheckCircle2, AlertCircle, Clock, Files, RotateCcw,
} from 'lucide-react';

// ─── Parse status ─────────────────────────────────────────────────────────────

type ParseStatus = 'pending' | 'uploading' | 'parsing' | 'parsed' | 'generating' | 'done' | 'error';

// ─── Types ────────────────────────────────────────────────────────────────────

interface FileRow {
  id: string;
  title: string | null;
  parse_status: ParseStatus;
  parse_error: string | null;
}

interface SourceRow {
  id: string;
  subject_id: string;
  name: string;
  final_structure: any | null;
  created_at: string;
  files: FileRow[];
}

const inputCls = 'mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 focus:border-orange-400 outline-none text-sm text-slate-800 bg-slate-50/40 focus:bg-white transition-colors';

// ─── Source status summary ──────────────────────────────────────────────────

const summarise = (files: FileRow[]) => {
  const total = files.length;
  const parsed = files.filter(f => f.parse_status === 'parsed' || f.parse_status === 'done').length;
  const processing = files.filter(f => ['uploading', 'parsing', 'generating'].includes(f.parse_status)).length;
  const errored = files.filter(f => f.parse_status === 'error').length;
  return { total, parsed, processing, errored };
};

const SourceStatus: React.FC<{ files: FileRow[] }> = ({ files }) => {
  const { total, parsed, processing, errored } = summarise(files);
  if (total === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400">
        <Clock size={11} strokeWidth={2.5} /> No files yet
      </span>
    );
  }
  if (processing > 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600">
        <Loader2 size={11} strokeWidth={2.5} className="animate-spin" /> Processing {processing} of {total}…
      </span>
    );
  }
  if (errored > 0) {
    const firstErr = files.find(f => f.parse_status === 'error')?.parse_error ?? undefined;
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600" title={firstErr}>
        <AlertCircle size={11} strokeWidth={2.5} /> {errored} failed · {parsed}/{total} ready
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
      <CheckCircle2 size={11} strokeWidth={2.5} /> {parsed} file{parsed === 1 ? '' : 's'} ready
    </span>
  );
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export const BibliographyPage: React.FC = () => {
  const { subjectId, classId } = useParams<{ subjectId: string; classId?: string }>();
  const subjectBase = classId ? `/classes/${classId}/subjects/${subjectId}` : `/subjects/${subjectId}`;
  const navigate = useNavigate();
  const { online } = useOnlineStatus();

  const [subjectName, setSubjectName] = useState('');
  const [sources, setSources] = useState<SourceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [fromCache, setFromCache] = useState(false);
  const [realSubjectId, setRealSubjectId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [editTarget, setEditTarget] = useState<SourceRow | null>(null);
  const [editName, setEditName] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<SourceRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const fetchSources = useCallback(async () => {
    if (!subjectId) return;
    setLoading(true);
    setFailed(false);

    if (!online) {
      const hit = cache.get<{ subjectName: string; sources: SourceRow[] }>(cacheKeys.bibList(subjectId));
      if (hit) {
        setSubjectName(hit.subjectName);
        setSources(hit.sources);
        setFromCache(true);
      } else {
        setFailed(true);
      }
      setLoading(false);
      return;
    }

    const { data: subjectRow, error: subjErr } = await supabase
      .from('Aura_Subjects').select('id, name').eq('id', subjectId).maybeSingle();
    if (subjErr || !subjectRow) { setFailed(true); setLoading(false); return; }
    setSubjectName(subjectRow.name);
    const uuid = subjectRow.id as string;
    setRealSubjectId(uuid);

    const { data, error } = await supabase
      .from('Aura_Source')
      .select('id, subject_id, name, final_structure, created_at, files:Aura_Bibliography(id, title, parse_status, parse_error)')
      .eq('subject_id', uuid)
      .order('created_at', { ascending: false });

    if (error) { setFailed(true); setLoading(false); return; }
    const rows = (data ?? []) as SourceRow[];
    setSources(rows);
    cache.set(cacheKeys.bibList(subjectId), { subjectName: subjectRow.name, sources: rows });
    setFromCache(false);
    setLoading(false);
  }, [subjectId, online]);

  useEffect(() => { fetchSources(); }, [fetchSources]);

  // Realtime: reflect per-file parse_status changes across all sources.
  useEffect(() => {
    if (!realSubjectId || !online) return;
    const channel = supabase
      .channel('bibliography-files-status')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'Aura_Bibliography',
      }, (payload) => {
        const row = (payload.new ?? payload.old) as any;
        if (!row?.source_id) return;
        setSources(prev => prev.map(src => {
          if (src.id !== row.source_id) return src;
          if (payload.eventType === 'DELETE') {
            return { ...src, files: src.files.filter(f => f.id !== row.id) };
          }
          const exists = src.files.some(f => f.id === row.id);
          const nextFile: FileRow = {
            id: row.id, title: row.title ?? null,
            parse_status: row.parse_status, parse_error: row.parse_error ?? null,
          };
          return {
            ...src,
            files: exists
              ? src.files.map(f => (f.id === row.id ? { ...f, ...nextFile } : f))
              : [...src.files, nextFile],
          };
        }));
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [realSubjectId, online]);

  useEffect(() => {
    if (!formOpen && !editTarget) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setFormOpen(false); setEditTarget(null); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [formOpen, editTarget]);

  // ── Drive the step-wise parse function: poll every file still 'parsing'.
  // Each invocation advances the job one step; Realtime reflects the result.
  const parsingIds = useMemo(
    () => sources.flatMap(s => s.files).filter(f => f.parse_status === 'parsing').map(f => f.id),
    [sources],
  );
  const parsingKey = parsingIds.join(',');
  useEffect(() => {
    if (parsingIds.length === 0 || !online) return;
    const tick = () => {
      parsingIds.forEach(async (id) => {
        const res = await stepBibliographyParse(id);
        if (res.status === 'parsed' || res.status === 'done' || res.status === 'error') {
          setSources(prev => prev.map(src => ({
            ...src,
            files: src.files.map(f => f.id === id ? {
              ...f,
              parse_status: res.status as ParseStatus,
              parse_error: res.status === 'error' ? (res.error ?? f.parse_error ?? 'Parse failed') : null,
            } : f),
          })));
          if (res.status === 'error' && res.error) {
            toast.error(res.error);
          }
        }
      });
    };
    tick(); // immediate kick
    const t = setInterval(tick, 12000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsingKey, online]);

  // ── Create ──────────────────────────────────────────────────────────────────

  const openForm = () => { setName(''); setFiles([]); setFormError(null); setFormOpen(true); };

  const addFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    // Snapshot the FileList to an array NOW — the caller resets the input's
    // value right after, which would empty the live FileList before a deferred
    // state updater could read it.
    const picked = Array.from(list);
    setFiles(prev => [...prev, ...picked]);
    setFormError(null);
  };

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) return setFormError('Give this source a name.');
    if (!realSubjectId) return setFormError('Subject not loaded. Please reload.');
    setCreating(true);

    const { data: { user } } = await supabase.auth.getUser();

    // 1. Create the parent source (collection)
    const { data: source, error: srcErr } = await supabase
      .from('Aura_Source')
      .insert({ subject_id: realSubjectId, created_by: user?.id, name: trimmed })
      .select('id')
      .single();

    if (srcErr || !source) {
      setCreating(false);
      setFormError("Couldn't create source. Please try again.");
      return;
    }

    // 2. Upload each file as a child Aura_Bibliography row + kick off parsing
    for (const file of files) {
      const res = await insertAndUploadBibliographyFile({
        sourceId: source.id,
        userId: user?.id,
        file,
      });
      if (!res.ok) {
        toast.error(`Couldn't upload "${file.name}": ${res.error}`);
      }
      // The poll loop picks up 'parsing' files and drives the step-wise parse function.
    }

    setCreating(false);
    setFormOpen(false);
    fetchSources();
  };

  const handleRetrySourceFiles = async (src: SourceRow) => {
    const erroredFiles = src.files.filter(f => f.parse_status === 'error');
    if (erroredFiles.length === 0) return;
    let retried = 0;
    for (const file of erroredFiles) {
      const res = await retryBibliographyParse(file.id);
      if (res.ok) {
        retried++;
        setSources(prev => prev.map(s => s.id !== src.id ? s : {
          ...s,
          files: s.files.map(f => f.id === file.id ? { ...f, parse_status: 'parsing', parse_error: null } : f),
        }));
      } else {
        toast.error(`"${file.title ?? 'File'}": ${res.error}`);
      }
    }
    if (retried > 0) {
      toast.success(`Retrying ${retried} file${retried === 1 ? '' : 's'}…`);
    }
  };

  // ── Rename ────────────────────────────────────────────────────────────────────

  const openEdit = (src: SourceRow) => { setEditName(src.name); setEditTarget(src); };

  const handleSaveEdit = async () => {
    if (!editTarget) return;
    const trimmed = editName.trim();
    if (!trimmed) return;
    setSavingEdit(true);
    await supabase.from('Aura_Source').update({ name: trimmed }).eq('id', editTarget.id);
    setSavingEdit(false);
    setSources(prev => prev.map(s => (s.id === editTarget.id ? { ...s, name: trimmed } : s)));
    setEditTarget(null);
  };

  // ── Delete ────────────────────────────────────────────────────────────────────

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const sid = deleteTarget.id;

    // Clean up all R2 objects belonging to this source before dropping the rows.
    // Every child row may hold: a source document (file_storage_path), parsed
    // markdown (markdown_storage_path), and content/question images (images JSON).
    // We collect every R2 URL across those and delete them in one batch.
    try {
      const { data: rows } = await supabase
        .from('Aura_Bibliography')
        .select('file_storage_path, markdown_storage_path, images')
        .eq('source_id', sid);

      const urls: string[] = [];
      for (const row of rows ?? []) {
        if (row.file_storage_path) urls.push(row.file_storage_path);
        if (row.markdown_storage_path) urls.push(row.markdown_storage_path);
        // images is JSON of unknown shape — scrape any R2 public URLs out of it.
        if (row.images != null) {
          const blob = typeof row.images === 'string' ? row.images : JSON.stringify(row.images);
          const found = blob.match(/https?:\/\/[^\s"'\\]+\.r2\.dev\/[^\s"'\\]+/gi);
          if (found) urls.push(...found);
        }
      }

      if (urls.length) await deleteFromR2(urls);
    } catch (err) {
      // Non-fatal: log and still remove the DB rows so the UI stays consistent.
      // Any orphaned objects can be swept later.
      console.error('R2 cleanup failed on source delete:', err);
    }

    // Cascade deletes child Aura_Bibliography rows via FK.
    await supabase.from('Aura_Source').delete().eq('id', deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    setDeleteConfirmText('');
    setSources(prev => prev.filter(s => s.id !== deleteTarget.id));
  };

  const slow = useSlowLoad(loading);
  if (failed && !fromCache) {
    if (!online) return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center px-6">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center text-3xl">📶</div>
        <h2 className="text-xl font-bold text-slate-800">No offline data available</h2>
        <p className="text-slate-500 text-sm max-w-xs">Visit this page while online to enable offline access.</p>
      </div>
    );
    return <SlowLoadFallback onRetry={fetchSources} />;
  }
  if (loading && slow && !fromCache) return <SlowLoadFallback onRetry={fetchSources} />;

  const totalReady = sources.filter(s => {
    const { total, parsed } = summarise(s.files);
    return total > 0 && parsed === total;
  }).length;

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8">
      {fromCache && (
        <div className="mb-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-semibold">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
          Showing cached data
        </div>
      )}
      {/* Header */}
      <div className="flex flex-col gap-6 mb-8 md:mb-12">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
          className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4 md:gap-6">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl md:rounded-3xl bg-gradient-to-br from-orange-500 to-amber-500 shadow-lg shadow-orange-100 flex items-center justify-center transform -rotate-3">
              <BookMarked size={32} strokeWidth={2.5} className="text-white" />
            </div>
            <div>
              <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">Bibliography</h1>
              <p className="text-slate-500 text-base md:text-lg">{subjectName}</p>
            </div>
          </div>

          <div className="w-full md:w-auto">
            <div className="bg-white px-6 py-4 rounded-2xl shadow-sm border border-slate-100 flex justify-around md:justify-start gap-8">
              <div className="text-center">
                {loading ? <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" /> : <p className="text-2xl font-bold text-slate-800">{sources.length}</p>}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Sources</p>
              </div>
              <div className="w-px bg-slate-100" />
              <div className="text-center">
                {loading ? <Skeleton className="h-7 w-8 mx-auto mb-1" rounded="rounded-md" /> : <p className="text-2xl font-bold text-slate-800">{totalReady}</p>}
                <p className="text-[10px] md:text-xs uppercase font-bold text-slate-400 tracking-wider">Ready</p>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Loading */}
      {loading && <div className="flex flex-col gap-4 pb-20">{[1, 2].map((_, i) => <SkeletonListGroup key={i} rows={3} />)}</div>}

      {/* Empty */}
      {!loading && sources.length === 0 && (
        <div className="text-center py-24 rounded-[2rem] border-2 border-dashed border-slate-200 bg-gradient-to-b from-white to-slate-50">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center mx-auto mb-4 shadow-xl shadow-orange-200">
            <BookMarked size={32} strokeWidth={2} />
          </div>
          <p className="font-extrabold text-slate-800 text-lg">No sources yet</p>
          <p className="text-sm text-slate-500 mt-1.5 max-w-xs mx-auto">
            Create a source, upload one or more textbooks, and we'll parse each into a structured outline you can author from.
          </p>
        </div>
      )}

      {/* Source list */}
      {!loading && sources.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          className="group relative bg-white rounded-[2rem] shadow-sm border border-slate-100 overflow-hidden transition-shadow duration-300 hover:shadow-md mb-20 md:mb-0"
        >
          <BookMarked size={100} className="absolute -bottom-4 -right-4 text-orange-500/10 rotate-12" />
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-orange-500 to-amber-500 opacity-5 rounded-bl-[4rem]"></div>

          {/* Group header */}
          <div className="px-6 md:px-8 py-6 border-b border-slate-50 bg-slate-50/30 flex items-start gap-5 md:gap-6 relative z-10">
            <div className="w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 shadow-lg flex items-center justify-center text-white flex-shrink-0 mt-1">
              <BookMarked size={22} strokeWidth={2.5} />
            </div>
            <div className="flex-1">
              <p className="text-[10px] md:text-xs font-bold uppercase tracking-wider mb-1 text-orange-600">SOURCE MATERIALS</p>
              <h3 className="text-lg md:text-xl font-bold mb-1 leading-snug text-slate-800">Sources</h3>
              <p className="text-xs md:text-sm text-slate-500 font-medium">
                {sources.length} Source{sources.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          {/* Cards */}
          <div className="px-4 md:px-6 py-4 space-y-2 relative z-10">
            {sources.map((src, idx) => {
              const { total } = summarise(src.files);
              const open = () => navigate(`${subjectBase}/bibliography/${src.id}`);
              return (
                <motion.div key={src.id}
                  initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 + idx * 0.05 }}
                  className="group/entry flex items-start gap-4 p-3 md:p-4 rounded-xl border transition-all backdrop-blur-sm hover:bg-slate-50 border-transparent hover:border-slate-100 bg-white/50"
                >
                  <div
                    role="link" tabIndex={0}
                    onClick={open}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }}
                    aria-label={`Open source: ${src.name}`}
                    className="w-8 h-8 md:w-9 md:h-9 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center flex-shrink-0 mt-0.5 cursor-pointer group-hover/entry:scale-110 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                  >
                    <Layers size={16} strokeWidth={2.5} />
                  </div>

                  <div
                    role="link" tabIndex={0}
                    onClick={open}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }}
                    aria-label={`Open source: ${src.name}`}
                    className="flex-1 min-w-0 rounded-lg cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                  >
                    <h4 className="text-sm md:text-lg font-bold leading-snug whitespace-normal break-words text-slate-700 group-hover/entry:text-orange-600">
                      {src.name}
                    </h4>
                    <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-1.5">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500">
                        <Files size={10} strokeWidth={2.5} /> {total} file{total === 1 ? '' : 's'}
                      </span>
                      <SourceStatus files={src.files} />
                      {src.final_structure && Array.isArray(src.final_structure) && src.final_structure.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-violet-600">
                          <CheckCircle2 size={10} strokeWidth={2.5} /> Structure authored
                        </span>
                      )}
                    </div>
                  </div>

                  {online && (
                    <div className="flex items-center gap-1.5 self-center flex-shrink-0" onClick={e => e.stopPropagation()}>
                      <RowActionMenu
                        size="sm"
                        actions={[
                          ...(src.files.some(f => f.parse_status === 'error')
                            ? [{ icon: <RotateCcw size={13} strokeWidth={2.5} />, label: 'Retry Failed', onClick: () => handleRetrySourceFiles(src) }]
                            : []),
                          { icon: <Pencil size={13} strokeWidth={2.5} />, label: 'Rename', onClick: () => openEdit(src) },
                          { icon: <Trash2 size={13} strokeWidth={2.5} />, label: 'Delete', tone: 'danger' as const, onClick: () => { setDeleteTarget(src); setDeleteConfirmText(''); } },
                        ]}
                      />
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* FAB — hidden when offline or a source already exists */}
      {online && sources.length === 0 && (
        <motion.button type="button" onClick={openForm} aria-label="Add a source"
          initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
          transition={{ type: 'spring', stiffness: 300, damping: 22 }}
          className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-2xl shadow-orange-400/40 flex items-center justify-center">
          <Plus size={26} strokeWidth={3} />
        </motion.button>
      )}

      {/* New Library Modal */}
      <AnimatePresence>
        {formOpen && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setFormOpen(false)} className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              className="fixed inset-x-0 bottom-0 md:inset-0 md:m-auto md:max-w-lg md:h-fit z-50 bg-white rounded-t-3xl md:rounded-3xl shadow-2xl border border-slate-100 overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 bg-gradient-to-br from-orange-50/70 to-white">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-md shadow-orange-200"><BookMarked size={18} strokeWidth={2.5} /></div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-orange-600">{subjectName}</p>
                    <h2 className="text-lg font-extrabold text-slate-900">New Library</h2>
                  </div>
                </div>
                <button onClick={() => setFormOpen(false)} className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 transition-colors" aria-label="Close"><X size={18} /></button>
              </div>

              <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
                    <Type size={12} /> Library Name <span className="text-rose-500">*</span>
                  </label>
                  <input value={name} onChange={e => { setName(e.target.value); setFormError(null); }}
                    placeholder="e.g. Grade 3 Science — Core Textbooks" className={inputCls} />
                  <p className="text-[11px] text-slate-400 mt-1.5">A collection that can hold several books or documents.</p>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5 mb-1.5">
                    <Upload size={12} /> Files <span className="normal-case font-medium text-slate-400">(PDF, DOCX — one or more)</span>
                  </label>

                  {files.length > 0 && (
                    <div className="space-y-2 mb-2">
                      {files.map((f, i) => (
                        <div key={`${f.name}-${i}`} className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl border-2 border-orange-200 bg-orange-50">
                          <FileText size={16} className="text-orange-600 flex-shrink-0" strokeWidth={2} />
                          <p className="flex-1 text-sm font-medium text-orange-700 truncate">{f.name}</p>
                          <button type="button" onClick={() => setFiles(prev => prev.filter((_, j) => j !== i))}
                            className="w-6 h-6 flex items-center justify-center rounded-lg text-orange-400 hover:text-rose-500 hover:bg-rose-50 transition-colors flex-shrink-0">
                            <X size={13} strokeWidth={2.5} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <label className="flex flex-col items-center justify-center gap-2 py-6 rounded-xl border-2 border-dashed border-slate-200 hover:border-orange-300 hover:bg-orange-50/40 cursor-pointer transition-all">
                    <Upload size={20} strokeWidth={2} className="text-slate-400" />
                    <span className="text-xs text-slate-500 font-medium">
                      {files.length > 0
                        ? `${files.length} file${files.length === 1 ? '' : 's'} selected · click to add more`
                        : 'Click to add files'}
                    </span>
                    <input type="file" multiple accept=".pdf,.docx,.doc,.txt" className="sr-only"
                      onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
                  </label>
                </div>

                {formError && <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 ring-1 ring-rose-100 text-rose-700 text-xs font-medium">{formError}</div>}
              </div>

              <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-end gap-2">
                <button onClick={() => setFormOpen(false)} className="h-10 px-4 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 transition-colors">Cancel</button>
                <button onClick={handleCreate} disabled={creating} className="h-10 px-4 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white text-sm font-bold shadow-md shadow-orange-200 inline-flex items-center gap-1.5 disabled:opacity-60">
                  {creating ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} strokeWidth={3} />}
                  {creating ? 'Creating…' : 'Create Source'}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Rename Modal */}
      <AnimatePresence>
        {editTarget && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setEditTarget(null)} className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              className="fixed inset-x-0 bottom-0 md:inset-0 md:m-auto md:max-w-md md:h-fit z-50 bg-white rounded-t-3xl md:rounded-3xl shadow-2xl border border-slate-100 overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 bg-gradient-to-br from-indigo-50/70 to-white">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-md shadow-indigo-200"><Pencil size={16} strokeWidth={2.5} /></div>
                  <h2 className="text-lg font-extrabold text-slate-900">Rename Source</h2>
                </div>
                <button onClick={() => setEditTarget(null)} className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 transition-colors"><X size={18} /></button>
              </div>
              <div className="p-5">
                <input value={editName} onChange={e => setEditName(e.target.value)} className={inputCls} autoFocus />
              </div>
              <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-end gap-2">
                <button onClick={() => setEditTarget(null)} className="h-10 px-4 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 transition-colors">Cancel</button>
                <button onClick={handleSaveEdit} disabled={savingEdit} className="h-10 px-4 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white text-sm font-bold shadow-md shadow-indigo-200 inline-flex items-center gap-1.5 disabled:opacity-60">
                  {savingEdit ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} strokeWidth={3} />}
                  {savingEdit ? 'Saving…' : 'Save'}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Delete Confirm */}
      <AnimatePresence>
        {deleteTarget && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => { if (!deleting) { setDeleteTarget(null); setDeleteConfirmText(''); } }} className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 350, damping: 28 }}
              className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm h-fit z-50 bg-white rounded-3xl shadow-2xl border border-slate-100 p-6">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-4"><Trash2 size={22} strokeWidth={2.5} /></div>
              <h3 className="text-lg font-extrabold text-slate-900">Remove Source?</h3>
              <p className="text-sm text-slate-500 mt-1.5"><span className="font-bold text-slate-700">"{deleteTarget.name}"</span>, all its files and the authored structure will be permanently removed. This cannot be undone.</p>
              <label className="block mt-5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Type <span className="text-rose-600">delete</span> to confirm
                </span>
                <input
                  autoFocus
                  value={deleteConfirmText}
                  onChange={e => setDeleteConfirmText(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && deleteConfirmText.trim().toLowerCase() === 'delete' && !deleting) handleDelete(); }}
                  disabled={deleting}
                  placeholder="delete"
                  className="mt-1.5 w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-900 placeholder:text-slate-300 outline-none focus:border-rose-300 focus:ring-2 focus:ring-rose-100 transition-all disabled:opacity-60"
                />
              </label>
              <div className="flex gap-2 mt-6">
                <button onClick={() => { setDeleteTarget(null); setDeleteConfirmText(''); }} disabled={deleting} className="flex-1 h-10 rounded-xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors disabled:opacity-60">Cancel</button>
                <button onClick={handleDelete} disabled={deleting || deleteConfirmText.trim().toLowerCase() !== 'delete'} className="flex-1 h-10 rounded-xl text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                  {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} strokeWidth={2.5} />}
                  {deleting ? 'Removing…' : 'Remove'}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
