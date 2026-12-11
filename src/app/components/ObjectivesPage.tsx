import React, { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { toast } from 'sonner';
import { useNavigate, useLocation, useParams } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronUp, ChevronDown, LayoutGrid, Image as ImageIcon, Video, Globe,
  Save, Check, Plus, Trash2, FileJson, MonitorPlay, Link, BookOpen,
} from 'lucide-react';
import { PresentationFramePage } from './PresentationFramePage';
import { fetchSegments, saveSegmentPresentations, toLegacySource, toLegacyContents } from '../../utils/segments';
import { withPresentationDraftIds } from '../../utils/editorIds';
import {
  DraftQuestion,
  blankQuestion,
  QuestionEditor,
  IconButton,
} from './QuestionComponents';
import { ReadSectionsEditor, blankRead, gridDims, gridPositionLabel, type DraftRead } from './ReadSectionsEditor';
import { VideoSectionsEditor, blankVideo, type DraftVideo } from './VideoSectionsEditor';
import { EmbedSectionsEditor, blankEmbed, type DraftEmbed } from './EmbedSectionsEditor';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Objective {
  index: number;
  title: string;
  content: string;
  comment: string;
  images: { content: string[]; question: string[] };
  segmentId: string;
}

type TabKey = 'segments' | 'overview' | 'images' | 'video' | 'embed';

const TABS: {
  key: TabKey;
  label: string;
  icon: React.ReactNode;
  accent: string;
  activeBg: string;
  activeText: string;
}[] = [
  { key: 'segments', label: 'Segments', icon: <BookOpen size={14} strokeWidth={2.5} />, accent: 'text-indigo-600', activeBg: 'bg-indigo-50', activeText: 'text-indigo-700' },
  { key: 'overview', label: 'Overview',   icon: <LayoutGrid size={14} strokeWidth={2.5} />, accent: 'text-emerald-600', activeBg: 'bg-emerald-50', activeText: 'text-emerald-700' },
  { key: 'images',   label: 'Images',     icon: <ImageIcon  size={14} strokeWidth={2.5} />, accent: 'text-sky-600',    activeBg: 'bg-sky-50',    activeText: 'text-sky-700'    },
  { key: 'video',    label: 'Video',      icon: <Video      size={14} strokeWidth={2.5} />, accent: 'text-rose-600',   activeBg: 'bg-rose-50',   activeText: 'text-rose-700'   },
  { key: 'embed',    label: 'Embed',      icon: <Globe      size={14} strokeWidth={2.5} />, accent: 'text-violet-600', activeBg: 'bg-violet-50', activeText: 'text-violet-700' },
];

// A note is a titled block with numbered points.
export type DraftNote = { title: string; points: string[] };
const blankNote = (): DraftNote => ({ title: '', points: [''] });
// Coerce any stored/legacy note shape into a DraftNote (older data was a plain string).
// Keeps a stored item's permanent id (presentSchema) through the editor, so saves don't mint new ones.
const idOf = (x: any): { id?: string } => (typeof x?.id === 'string' && x.id ? { id: x.id } : {});

const coerceNote = (n: any): DraftNote => {
  if (typeof n === 'string') return { title: '', points: n.trim() ? [n] : [''] };
  return {
    ...idOf(n),
    title: typeof n?.title === 'string' ? n.title : '',
    points: Array.isArray(n?.points) && n.points.length ? n.points.map(String) : [''],
  };
};

// Questions data is DraftQuestion[] per objective; other tabs are plain strings.
type ObjQuestionsData = Record<number, DraftQuestion[]>;
type ObjNotesData = Record<number, DraftNote[]>;
type ObjReadData = Record<number, DraftRead[]>;
type ObjVideoData = Record<number, DraftVideo[]>;
type ObjEmbedData = Record<number, DraftEmbed[]>;

interface ObjData {
  questions: ObjQuestionsData;
  notes: ObjNotesData;
  images: ObjReadData;
  video: ObjVideoData;
  embed: ObjEmbedData;
}

const emptyData = (): ObjData => ({
  questions: {},
  notes: {},
  images: {},
  video: {},
  embed: {},
});

// ─── Persistence (Aura_Lessons.Objective_Contents) ────────────────────────────
// Stored shape:
//   { objectives: [ { index, title, contents: { notes, practiceQuestions, images, videos, embeds } } ] }
// Images mirror the parent Read exactly (index, fileUrl, url, gridLayout,
// gridReference, annotations:[{index,title,position,comment}]) but without questions.

const GRID_PAD = 1;

const parsePosition = (pos: string, cols: number, rows: number): { x: number; y: number } => {
  const m = pos.match(/Col\s*(\d+)\s*[×x]\s*Row\s*(\d+)/i);
  const col = m ? Math.max(1, Math.min(cols, parseInt(m[1], 10))) : 1;
  const row = m ? Math.max(1, Math.min(rows, parseInt(m[2], 10))) : 1;
  return {
    x: GRID_PAD + ((col - 1) / (cols - 1)) * (100 - 2 * GRID_PAD),
    y: GRID_PAD + ((row - 1) / (rows - 1)) * (100 - 2 * GRID_PAD),
  };
};

const coerceQuestion = (q: any): DraftQuestion => ({
  ...idOf(q),
  question: typeof q?.question === 'string' ? q.question : '',
  imageUrl: typeof q?.imageUrl === 'string' ? q.imageUrl : '',
  options: Array.isArray(q?.options) ? q.options.map(String) : ['', '', '', ''],
  correctAnswer: typeof q?.correctAnswer === 'number' ? q.correctAnswer : 0,
  explanation: typeof q?.explanation === 'string' ? q.explanation : '',
});

// Build the stored JSON payload from editor state.
const serializeObjectiveContents = (objectives: Objective[], data: ObjData) => ({
  objectives: objectives.map(o => {
    const i = o.index;
    return {
      index: i,
      segmentId: o.segmentId,
      title: o.title ?? '',
      contents: {
        notes: (data.notes[i] ?? []).map(n => ({
          ...idOf(n),
          title: n.title ?? '',
          points: (n.points ?? []).filter(p => p.trim()),
        })),
        practiceQuestions: data.questions[i] ?? [],
        images: (data.images[i] ?? []).map((r, ri) => {
          const layout = r.gridLayout === 'portrait' ? 'portrait' : 'landscape';
          const { cols, rows } = gridDims(layout);
          return {
            ...idOf(r),
            index_id: ri + 1,
            title: r.title ?? '',
            fileUrl: r.fileUrl ?? '',
            url: r.url ?? '',
            gridLayout: layout,
            gridReference: `Col ${cols} × Row ${rows}`,
            reference: r.reference ?? '',
            annotations: (r.annotations ?? []).map((a, ai) => ({
              ...idOf(a),
              index_id: ai + 1,
              title: a.title ?? '',
              position: gridPositionLabel(a.x, a.y, cols, rows),
              comment: a.comment ?? '',
            })),
          };
        }),
        videos: (data.video[i] ?? []).map((v, vi) => ({
          ...idOf(v),
          index_id: vi + 1,
          title: v.title ?? '',
          fileUrl: v.fileUrl || v.r2Url || '',
          url: v.url ?? '',
          reference: v.reference ?? '',
        })),
        embeds: (data.embed[i] ?? []).map((e, ei) => ({
          ...idOf(e),
          index_id: ei + 1,
          title: e.title ?? '',
          reference: e.reference ?? '',
          fileUrl: e.fileUrl ?? '',
          url: e.url ?? '',
        })),
      },
    };
  }),
});

// Only `presentation` is app-owned: one write per segment, never title/source/order.
const toPresentationItems = (payload: ReturnType<typeof serializeObjectiveContents>) =>
  payload.objectives.filter(o => o.segmentId).map(o => ({ id: o.segmentId, presentation: o.contents }));

// Parse the stored JSON payload back into editor state keyed by objective index.
const deserializeObjectiveContents = (stored: any): ObjData => {
  const d = emptyData();
  const rawObjectives: any[] = Array.isArray(stored?.objectives)
    ? stored.objectives
    : Array.isArray(stored) ? stored : [];
  rawObjectives.forEach((o: any, i: number) => {
    const idx = typeof o?.index === 'number' ? o.index : i + 1;
    const c = o?.contents ?? {};
    d.notes[idx] = Array.isArray(c.notes) ? c.notes.map(coerceNote) : [];
    d.questions[idx] = Array.isArray(c.practiceQuestions) ? c.practiceQuestions.map(coerceQuestion) : [];
    d.images[idx] = Array.isArray(c.images)
      ? c.images.map((r: any) => {
          const layout = r?.gridLayout === 'portrait' ? 'portrait' : 'landscape';
          const { cols, rows } = gridDims(layout);
          return {
            ...idOf(r),
            title: r?.title ?? '',
            fileUrl: r?.fileUrl ?? '',
            url: r?.url ?? '',
            gridLayout: layout,
            reference: r?.reference ?? '',
            questions: [],
            annotations: (Array.isArray(r?.annotations) ? r.annotations : []).map((a: any, ai: number) => {
              const { x, y } = typeof a?.position === 'string'
                ? parsePosition(a.position, cols, rows)
                : { x: a?.x ?? 0, y: a?.y ?? 0 };
              return { ...idOf(a), x, y, label: String(a?.index_id ?? a?.index ?? ai + 1), title: a?.title ?? '', comment: a?.comment ?? '' };
            }),
          } as DraftRead;
        })
      : [];
    d.video[idx] = Array.isArray(c.videos)
      ? c.videos.map((v: any) => ({ ...idOf(v), title: v?.title ?? '', fileUrl: v?.fileUrl || v?.r2Url || '', url: v?.url ?? '', reference: v?.reference ?? '' }))
      : [];
    d.embed[idx] = Array.isArray(c.embeds)
      ? c.embeds.map((e: any) => ({ ...idOf(e), title: e?.title ?? '', reference: e?.reference ?? '', fileUrl: e?.fileUrl ?? '', url: e?.url ?? '' }))
      : [];
  });
  return d;
};

// ─── Questions content panel ─────────────────────────────────────────────────

const QuestionsContentArea: React.FC<{
  objective: Objective;
  questions: DraftQuestion[];
  onChange: (qs: DraftQuestion[]) => void;
}> = ({ objective, questions, onChange }) => (
  <div>
    <div className="flex items-center justify-between mb-3">
      <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Practice Questions</label>
      <button
        type="button"
        onClick={() => onChange([...questions, blankQuestion()])}
        className="flex items-center gap-1.5 h-7 px-3 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 transition-all"
      >
        <Plus size={11} strokeWidth={3} /> Add
      </button>
    </div>
    {questions.length === 0 && (
      <p className="text-xs text-slate-400 italic">No questions yet. Click Add to create one.</p>
    )}
    <div className="space-y-3">
      {questions.map((q, qi) => (
        <QuestionEditor
          key={qi}
          index={qi}
          groupKey={`obj-${objective.index}`}
          question={q}
          showExplanation
          r2Folder="Coursework/Images/Questions"
          onChange={updated => {
            const next = [...questions];
            next[qi] = updated;
            onChange(next);
          }}
          onRemove={() => onChange(questions.filter((_, i) => i !== qi))}
        />
      ))}
    </div>
  </div>
);

// ─── Notes content panel ─────────────────────────────────────────────────────

const NotesContentArea: React.FC<{
  notes: DraftNote[];
  onChange: (notes: DraftNote[]) => void;
}> = ({ notes, onChange }) => {
  const updateNote = (ni: number, patch: Partial<DraftNote>) => {
    const next = notes.map((n, i) => (i === ni ? { ...n, ...patch } : n));
    onChange(next);
  };
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Notes</label>
        <button
          type="button"
          onClick={() => onChange([...notes, blankNote()])}
          className="flex items-center gap-1.5 h-7 px-3 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 transition-all"
        >
          <Plus size={11} strokeWidth={3} /> Add
        </button>
      </div>
      {notes.length === 0 && (
        <p className="text-xs text-slate-400 italic">No notes yet. Click Add to create one.</p>
      )}
      <div className="space-y-3">
        {notes.map((note, ni) => (
          <div
            key={ni}
            className="bg-white rounded-2xl p-4 border-2 border-slate-100 hover:border-slate-200 transition-colors"
          >
            {/* Title row */}
            <div className="flex items-center gap-3 mb-3">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white font-bold text-sm flex items-center justify-center flex-shrink-0 shadow-sm">
                {ni + 1}
              </div>
              <input
                value={note.title}
                onChange={e => updateNote(ni, { title: e.target.value })}
                placeholder="Note title…"
                className="flex-1 bg-slate-50/60 rounded-xl px-3 py-2 text-sm font-semibold text-slate-800 placeholder:text-slate-400 outline-none border-2 border-transparent focus:border-amber-200 focus:bg-white transition-all"
              />
              <IconButton onClick={() => onChange(notes.filter((_, i) => i !== ni))} label="Remove note" variant="danger">
                <Trash2 size={16} />
              </IconButton>
            </div>

            {/* Numbered points */}
            <div className="pl-11 space-y-2">
              {note.points.map((point, pi) => (
                <div key={pi} className="flex items-start gap-2.5">
                  <span className="mt-2 w-5 h-5 rounded-md bg-amber-100 text-amber-700 font-bold text-[11px] flex items-center justify-center flex-shrink-0">
                    {pi + 1}
                  </span>
                  <textarea
                    value={point}
                    onChange={e => {
                      const points = note.points.map((p, i) => (i === pi ? e.target.value : p));
                      updateNote(ni, { points });
                    }}
                    placeholder="Type a point…"
                    rows={1}
                    className="flex-1 bg-slate-50/60 rounded-xl px-3 py-1.5 text-sm text-slate-800 placeholder:text-slate-400 outline-none resize-none border-2 border-transparent focus:border-amber-200 focus:bg-white transition-all"
                  />
                  <IconButton
                    onClick={() => {
                      const points = note.points.filter((_, i) => i !== pi);
                      updateNote(ni, { points: points.length ? points : [''] });
                    }}
                    label="Remove point"
                    variant="danger"
                  >
                    <Trash2 size={14} />
                  </IconButton>
                </div>
              ))}
              <button
                type="button"
                onClick={() => updateNote(ni, { points: [...note.points, ''] })}
                className="flex items-center gap-1.5 h-7 px-3 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-bold hover:bg-slate-200 transition-all"
              >
                <Plus size={11} strokeWidth={3} /> Add point
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ─── Main page ────────────────────────────────────────────────────────────────

export const ObjectivesPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { subjectId, unitId, chapterId } = useParams<{ subjectId: string; unitId: string; chapterId: string }>();
  const searchParams = new URLSearchParams(location.search);
  const partId = searchParams.get('part');

  const [objectives, setObjectives] = useState<Objective[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [activeObjIdx, setActiveObjIdx] = useState<number>(1);
  const [data, setData] = useState<ObjData>(emptyData());

  // Preview (renders the live presentation frame in a fullscreen overlay)
  const [showPreview, setShowPreview] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  // Autosave
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextAutoSave = useRef(true);
  // Always-current refs so timer/unmount closures never go stale
  const dataRef = useRef(data);
  const objectivesRef = useRef(objectives);
  const savingRef = useRef(false);
  const dirtyRef = useRef(false);
  useEffect(() => { dataRef.current = data; }, [data]);
  useEffect(() => { objectivesRef.current = objectives; }, [objectives]);

  // Capture staged imports at mount so the async load can apply them atomically.
  const pendingOverviewImport = useRef<{ index: number; segmentId?: string; contents: Record<string, any> }[] | null>(
    (() => {
      const s = location.state as { importedObjectiveOverview?: any[] } | null;
      return s?.importedObjectiveOverview?.length ? s.importedObjectiveOverview : null;
    })()
  );
  const pendingImageImport = useRef<{ annotators: DraftRead['annotations']; targetObjIdx: number; importMode: 'append' | 'replace' } | null>(
    (() => {
      const s = location.state as { importedObjectiveImage?: { annotators: DraftRead['annotations']; targetObjIdx?: number }; importMode?: 'append' | 'replace' } | null;
      const img = s?.importedObjectiveImage;
      if (!img?.annotators?.length) return null;
      return { annotators: img.annotators, targetObjIdx: img.targetObjIdx ?? 1, importMode: s?.importMode ?? 'replace' };
    })()
  );

  useEffect(() => {
    if (!partId) { setLoading(false); return; }
    fetchSegments(partId)
      .then((segs) => {
        {
          const objs: Objective[] = toLegacySource(segs).map((o) => ({
            index: o.index,
            title: o.title,
            content: o.content,
            comment: o.comment,
            images: { content: o.images.content, question: o.images.question },
            segmentId: o.segmentId,
          }));
          setObjectives(objs);
          if (objs.length > 0) setActiveObjIdx(objs[0].index);

          skipNextAutoSave.current = true;
          const base = deserializeObjectiveContents(toLegacyContents(segs));

          // Apply any staged imports on top of the loaded data, atomically.
          let didImport = false;
          const pendingOverview = pendingOverviewImport.current;
          if (pendingOverview) {
            pendingOverviewImport.current = null;
            const targets = pendingOverview.map((entry) => ({ entry, target: objs.find((objective) => entry.segmentId ? objective.segmentId === entry.segmentId : objective.index === entry.index) }));
            if (targets.some(({ target }) => !target)) {
              toast.error('Presentation import references a missing segment. Update the Outline first.');
            } else {
              const append = (location.state as { importMode?: string } | null)?.importMode === 'append';
              targets.forEach(({ entry, target }) => {
                const index = target!.index;
                const imported = deserializeObjectiveContents({ objectives: [{ index, contents: entry.contents }] });
                const applyList = (key: keyof ObjData, field: string) => {
                  if (!(field in entry.contents)) return;
                  const current = base[key][index] ?? [];
                  const incoming = imported[key][index] ?? [];
                  (base[key] as Record<number, any[]>)[index] = append ? [...current, ...incoming] : incoming;
                };
                applyList('notes', 'notes');
                applyList('questions', 'practiceQuestions');
                applyList('images', 'images');
                applyList('video', 'videos');
                applyList('embed', 'embeds');
              });
              didImport = true;
            }
          }
          const pendingImage = pendingImageImport.current;
          if (pendingImage) {
            pendingImageImport.current = null;
            const { annotators, targetObjIdx, importMode } = pendingImage;
            const current = base.images[targetObjIdx]?.length ? base.images[targetObjIdx] : [blankRead()];
            const target = { ...current[0] };
            if (importMode === 'replace') {
              target.annotations = annotators;
            } else {
              // Position-based merge: same grid cell → update title/comment; new cell → add
              const layout = target.gridLayout ?? 'landscape';
              const { cols, rows } = gridDims(layout);
              const posKey = (x: number, y: number) => gridPositionLabel(x, y, cols, rows);
              const merged = [...target.annotations];
              for (const ann of annotators) {
                const key = posKey(ann.x, ann.y);
                const existingIdx = merged.findIndex(a => posKey(a.x, a.y) === key);
                if (existingIdx >= 0) {
                  merged[existingIdx] = { ...merged[existingIdx], title: ann.title, comment: ann.comment };
                } else {
                  merged.push(ann);
                }
              }
              target.annotations = merged;
            }
            target.annotations = target.annotations.map((a, i) => ({ ...a, label: String(i + 1) }));
            base.images[targetObjIdx] = [target, ...current.slice(1)];
            setActiveObjIdx(targetObjIdx);
            setActiveTab('images');
            didImport = true;
          }
          if (didImport) navigate(location.pathname + location.search, { replace: true, state: null });
          setData(base);
        }
        setLoading(false);
      });
  }, [partId]);


  const handleSave = useCallback(async () => {
    if (!partId || savingRef.current) return;
    savingRef.current = true;
    dirtyRef.current = false;
    setSaving(true);
    setSaved(false);
    const stableData = withPresentationDraftIds(dataRef.current);
    dataRef.current = stableData;
    skipNextAutoSave.current = true;
    setData(stableData);
    const payload = serializeObjectiveContents(objectivesRef.current, stableData);
    const error = await saveSegmentPresentations(toPresentationItems(payload));
    savingRef.current = false;
    setSaving(false);
    if (error) {
      console.error('Failed to save segment presentations:', error.message);
      dirtyRef.current = true;
      return;
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }, [partId]);

  // Autosave on data change (debounced 2.5 s)
  useEffect(() => {
    if (skipNextAutoSave.current) { skipNextAutoSave.current = false; return; }
    dirtyRef.current = true;
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => { void handleSave(); }, 2500);
    return () => { if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current); };
  }, [data, handleSave]);

  // Fire-and-forget save on unmount so navigating away never loses pending changes
  useEffect(() => {
    return () => {
      if (!dirtyRef.current || !partId) return;
      dataRef.current = withPresentationDraftIds(dataRef.current);
      const payload = serializeObjectiveContents(objectivesRef.current, dataRef.current);
      void saveSegmentPresentations(toPresentationItems(payload));
    };
  }, [partId]);

  const setQuestions = (objIdx: number, qs: DraftQuestion[]) => {
    setData(prev => ({
      ...prev,
      questions: { ...prev.questions, [objIdx]: qs },
    }));
  };

  const setNotes = (objIdx: number, notes: DraftNote[]) => {
    setData(prev => ({
      ...prev,
      notes: { ...prev.notes, [objIdx]: notes },
    }));
  };

  const setImages = (objIdx: number, read: DraftRead[]) => {
    setData(prev => ({
      ...prev,
      images: { ...prev.images, [objIdx]: read },
    }));
  };

  const setVideo = (objIdx: number, videos: DraftVideo[]) => {
    setData(prev => ({
      ...prev,
      video: { ...prev.video, [objIdx]: videos },
    }));
  };

  const setEmbed = (objIdx: number, embeds: DraftEmbed[]) => {
    setData(prev => ({
      ...prev,
      embed: { ...prev.embed, [objIdx]: embeds },
    }));
  };


  const activeObj = objectives.find(o => o.index === activeObjIdx) ?? objectives[0];

  const activePos = objectives.findIndex(o => o.index === activeObjIdx);
  const goToPos = (pos: number) => {
    if (pos < 0 || pos >= objectives.length) return;
    setActiveObjIdx(objectives[pos].index);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-50/80 via-white to-white flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-4 border-violet-200 border-t-violet-500 animate-spin" />
      </div>
    );
  }

  if (showPreview) {
    return (
      <div className="fixed inset-0 z-[100] bg-slate-950 flex items-center justify-center">
        <div className="w-full overflow-auto">
          <PresentationFramePage onExitPreview={() => setShowPreview(false)} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50/80 via-white to-white">
      <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 pb-32">

        {/* ── Toolbar ── */}
        <div className="sticky top-3 z-30 mb-6">
          <div className="bg-white/85 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-200/40 p-2 flex items-center gap-2">

            {/* Tab pills */}
            <div className="flex items-center flex-1 min-w-0 overflow-x-auto gap-0.5">
              {TABS.map(tab => {
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`flex items-center gap-2 h-9 px-4 rounded-full text-xs font-bold transition-all flex-shrink-0 ${
                      active
                        ? `${tab.activeBg} ${tab.activeText}`
                        : 'text-slate-500 hover:text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className={active ? tab.accent : ''}>{tab.icon}</span>
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Preview — save then open the live presentation frame */}
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={async () => { await handleSave(); setShowPreview(true); }}
              disabled={saving}
              title="Preview presentation"
              className="flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md bg-gradient-to-br from-violet-600 to-indigo-600 shadow-violet-200 hover:shadow-lg transition-all flex-shrink-0"
            >
              <MonitorPlay size={17} strokeWidth={2.5} />
            </motion.button>

            {/* Copy shareable preview link */}
            <motion.button
              whileTap={{ scale: 0.95 }}
              title={partId ? 'Copy shareable preview link' : 'No lesson selected'}
              disabled={!partId}
              onClick={async () => {
                if (!partId) return;
                const url = `https://auraoce.figma.site/preview/presentation/${subjectId}/${unitId}/${chapterId}?part=${partId}`;
                try { await navigator.clipboard.writeText(url); } catch { window.open(url, '_blank'); return; }
                setShareCopied(true);
                setTimeout(() => setShareCopied(false), 2500);
              }}
              className={`relative flex items-center justify-center w-10 h-10 rounded-xl transition-all flex-shrink-0 ${
                partId
                  ? 'bg-white text-slate-600 border border-slate-200 hover:border-indigo-300 hover:text-indigo-600 shadow-sm'
                  : 'bg-slate-100 text-slate-300 border border-slate-200 cursor-not-allowed'
              }`}
            >
              <AnimatePresence mode="wait">
                {shareCopied ? (
                  <motion.span key="check" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                    <Check size={16} className="text-emerald-500" strokeWidth={2.5} />
                  </motion.span>
                ) : (
                  <motion.span key="link" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                    <Link size={16} strokeWidth={2.5} />
                  </motion.span>
                )}
              </AnimatePresence>
              <AnimatePresence>
                {shareCopied && (
                  <motion.span
                    initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}
                    className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold shadow-lg pointer-events-none"
                  >
                    Link copied!
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>

            {/* Save */}
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={handleSave}
              disabled={saving}
              title={saved ? 'Saved' : 'Save'}
              className={`flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md transition-all flex-shrink-0 ${
                saved
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-200'
                  : 'bg-gradient-to-br from-slate-800 to-slate-950 shadow-slate-300 hover:shadow-lg'
              }`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {saving ? (
                  <motion.span key="spin" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                    <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin block" />
                  </motion.span>
                ) : saved ? (
                  <motion.span key="check" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                    <Check size={17} strokeWidth={3} />
                  </motion.span>
                ) : (
                  <motion.span key="save" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                    <Save size={17} strokeWidth={2.5} />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>

          </div>
        </div>

        {/* ── Obj sub-tabs + content ── */}
        {objectives.length === 0 ? (
          <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-12 text-center">
            <p className="text-sm font-bold text-slate-600 mb-1">No segments</p>
          </div>
        ) : (
          activeObj && (
            <div className="bg-white rounded-[28px] border border-violet-200/80 shadow-xl shadow-violet-100/40 overflow-hidden">
              {/* Card header */}
              <div className="flex items-center gap-3 p-4 md:p-5">
                {/* Up / down objective navigation */}
                <div className="flex flex-col gap-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => goToPos(activePos - 1)}
                    disabled={activePos <= 0}
                    aria-label="Previous segment"
                    title="Previous segment"
                    className="w-7 h-6 rounded-lg flex items-center justify-center text-slate-500 hover:bg-violet-50 hover:text-violet-600 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent transition-colors"
                  >
                    <ChevronUp size={16} strokeWidth={2.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => goToPos(activePos + 1)}
                    disabled={activePos >= objectives.length - 1}
                    aria-label="Next segment"
                    title="Next segment"
                    className="w-7 h-6 rounded-lg flex items-center justify-center text-slate-500 hover:bg-violet-50 hover:text-violet-600 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent transition-colors"
                  >
                    <ChevronDown size={16} strokeWidth={2.5} />
                  </button>
                </div>
                <div className="relative flex-shrink-0">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500 to-violet-600 text-white font-black text-lg flex items-center justify-center shadow-lg shadow-violet-200">
                    {activeObjIdx}
                  </div>
                  <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-violet-600 mb-0.5">
                    SEGMENT {String(activeObjIdx).padStart(2, '0')}
                  </p>
                  <h4 className="font-bold text-slate-900 truncate text-base md:text-lg leading-tight">
                    {activeObj.title || 'Untitled Segment'}
                  </h4>
                </div>
                {(activeTab === 'overview' || activeTab === 'images') && (
                  <button
                    type="button"
                    onClick={() => navigate(
                      location.pathname
                        + (activeTab === 'images' ? '/import-image' : '/import')
                        + (partId ? `?part=${partId}&objIdx=${activeObjIdx}` : '')
                    )}
                    aria-label={activeTab === 'images' ? 'Import segment image JSON' : 'Import segment overview JSON'}
                    title={activeTab === 'images' ? 'Import segment image JSON' : 'Import segment overview JSON'}
                    className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 transition-colors"
                  >
                    <FileJson size={16} strokeWidth={2.5} />
                  </button>
                )}
              </div>

              {/* Card body */}
              <div className="border-t border-slate-100 bg-gradient-to-b from-slate-50/60 to-white p-4 md:p-6 pt-4 md:pt-5 space-y-4">
                {/* Active objective content */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${activeTab}-${activeObjIdx}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.15 }}
                  >
                    {activeTab === 'segments' ? (
                      <div className="space-y-6">
                        <div>
                          <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Source content</h4>
                          {activeObj.content ? (
                            <div className="break-words text-sm leading-7 text-slate-700 [&_p]:my-3 [&_h1]:my-4 [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:my-4 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:my-3 [&_h3]:font-semibold [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_a]:text-indigo-700 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-indigo-200 [&_blockquote]:pl-4 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-slate-50 [&_pre]:p-3 [&_img]:max-h-96 [&_img]:object-contain">
                              <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ table: ({ node, ...props }) => <div className="my-4 overflow-x-auto rounded-lg border border-slate-200"><table className="w-full border-collapse text-left [&_th]:border-b [&_th]:bg-slate-50 [&_th]:px-3 [&_th]:py-2 [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-3 [&_td]:py-2" {...props} /></div> }}>{activeObj.content}</ReactMarkdown>
                            </div>
                          ) : <p className="text-sm text-slate-500">No source content for this segment yet.</p>}
                        </div>
                        {activeObj.comment && (
                          <aside className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
                            <h4 className="mb-2 text-xs font-semibold text-indigo-800">Teaching comment</h4>
                            <div className="break-words text-sm leading-7 text-slate-700 [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6">
                              <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeObj.comment}</ReactMarkdown>
                            </div>
                          </aside>
                        )}
                        {(['content', 'question'] as const).map((kind) => activeObj.images[kind].length > 0 && (
                          <section key={kind}>
                            <h4 className="mb-3 text-xs font-semibold text-slate-600">{kind === 'content' ? 'Source content images' : 'Source question images'}</h4>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              {activeObj.images[kind].map((url, imageIndex) => /^https?:\/\//i.test(url) && (
                                <a key={`${url}-${imageIndex}`} href={url} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-slate-200 bg-white p-2 hover:border-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                                  <img src={url} alt={`${activeObj.title} — ${kind} image ${imageIndex + 1}`} loading="lazy" className="h-56 w-full object-contain" />
                                  <span className="mt-2 block text-center text-xs text-slate-600">Open full image ↗</span>
                                </a>
                              ))}
                            </div>
                          </section>
                        ))}
                      </div>
                    ) : activeTab === 'overview' ? (
                      <div className="space-y-6">
                        <NotesContentArea
                          notes={data.notes[activeObjIdx] ?? []}
                          onChange={notes => setNotes(activeObjIdx, notes)}
                        />
                        <div className="border-t border-slate-100" />
                        <QuestionsContentArea
                          objective={activeObj}
                          questions={data.questions[activeObjIdx] ?? []}
                          onChange={qs => setQuestions(activeObjIdx, qs)}
                        />
                      </div>
                    ) : activeTab === 'images' ? (
                      <ReadSectionsEditor
                        read={data.images[activeObjIdx] ?? [blankRead()]}
                        onChange={read => setImages(activeObjIdx, read)}
                        groupKeyPrefix={`obj-${activeObjIdx}`}
                        partId={partId ?? undefined}
                        label="Image"
                        showQuestions={false}
                        r2Folder="Coursework/Images/Presentation"
                      />
                    ) : activeTab === 'video' ? (
                      <VideoSectionsEditor
                        videos={data.video[activeObjIdx] ?? [blankVideo()]}
                        onChange={videos => setVideo(activeObjIdx, videos)}
                        groupKeyPrefix={`obj-${activeObjIdx}`}
                        partId={partId ?? undefined}
                        r2Folder="Coursework/Videos/Presentation"
                      />
                    ) : (
                      <EmbedSectionsEditor
                        embeds={data.embed[activeObjIdx] ?? [blankEmbed()]}
                        onChange={embeds => setEmbed(activeObjIdx, embeds)}
                        r2Folder="Coursework/Embed/Presentation"
                      />
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          )
        )}

      </div>
    </div>
  );
};
