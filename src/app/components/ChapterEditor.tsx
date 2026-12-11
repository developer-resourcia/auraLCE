import { PLAIN_QUESTION_IMPORT_SAMPLE, LESSON_PARTS_IMPORT_SAMPLE } from "../../utils/importFormats";
import { parseQuestionsJson as parseImportedQuestions } from "../utils/questionImport";
import { parseLessonPartsJson } from "../utils/lessonPartImport";
import { mergeVideoCheckpointImport, parseVideoCheckpointImport } from '../utils/videoCheckpointImport';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import { useConfirm } from './ConfirmModal';
import { motion, AnimatePresence } from 'motion/react';
import { useParams, useOutletContext, useNavigate, useLocation, useSearchParams } from 'react-router';
import { Section, SectionStep, Question, Annotation } from '../types';
import { RouterContextType } from '../types/routerContext';
import { JsonImportSheet, ImportMode } from './JsonImportSheet';
import { SkeletonPartCard } from './Skeleton';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { WALKTHROUGHS } from '../data/walkthroughs';
import { supabase } from '../../utils/supabase/client';
import { fetchSegments, fetchSegmentsByPart, toLegacySource, type Segment } from '../../utils/segments';
import { uploadToR2 } from '../../utils/r2Upload';
import { ResourceAiModal, type Persona, type ChapterInfo as AiChapterInfo } from './ResourceDetail';
import {
  Plus,
  Trash2,
  ChevronDown,
  Video,
  HelpCircle,
  Target,
  Layers,
  Upload,
  MapPin,
  Save,
  Check,
  BadgeCheck,
  FileJson,
  GripVertical,
  Sparkles,
  BookOpen,
  X,
  HelpCircle as HelpCircleIcon,
  Pencil,
  Play,
  Link as LinkIcon,
  Clock,
  RefreshCw,
  Scroll,
  FileText,
  ChevronLeft,
  ChevronRight,
  Download,
  Globe,
} from 'lucide-react';
import {
  DraftQuestion,
  blankQuestion,
  inputSm,
  IconButton,
  SectionCard,
  QuestionEditor,
  QuestionGroup,
} from './QuestionComponents';
import { EmbedSectionsEditor, blankEmbed, type DraftEmbed } from './EmbedSectionsEditor';
import { parseLessonContents, toStrictLesson } from '../../utils/lessonSchema';
import { withLessonDraftIds } from '../../utils/editorIds';
// Keeps a stored item's permanent id (lessonSchema) through the editor, so saves don't mint new ones.
const lessonIdOf = (x: any): { id?: string } => (typeof x?.id === 'string' && x.id ? { id: x.id } : {});

// ---------- Draft types ----------

type DraftObjective = {
  segmentId?: string;
  index: number;
  title: string;
  content: string;
  comment: string;
  images: { content: string[]; question: string[] };
};

type DraftVideo = {
  /** @deprecated legacy — uploads now live in fileUrl; read once on load, never written */
  r2Url?: string;
  streamUid?: string;
  url?: string;
  /** Uploaded file link (Cloudflare R2) */
  fileUrl?: string;
  title?: string;
  reference?: string;
  transcript: string;
  questions: DraftQuestion[];
};

type GridLayout = 'landscape' | 'portrait';

type DraftRead = {
  fileUrl: string;
  url: string;
  annotations: Annotation[];
  questions: DraftQuestion[];
  gridLayout: GridLayout;
  title?: string;
  reference?: string;
};

type DraftPart = {
  id?: string;
  title: string;
  description: string;
  objectives: DraftObjective[];
  maxDurationMins: number;
  videos: DraftVideo[];
  read: DraftRead[];
  embed: DraftEmbed[];
  practiceQuestions: DraftQuestion[];
};

const blankObjective = (index: number): DraftObjective => ({ index, title: '', content: '', comment: '', images: { content: [], question: [] } });

const blankVideo = (): DraftVideo => ({ fileUrl: '', url: '', transcript: '', questions: [] });
const blankRead = (): DraftRead => ({ fileUrl: '', url: '', annotations: [], questions: [], gridLayout: 'landscape' });
const gridDims = (layout: GridLayout) => layout === 'portrait' ? { cols: 28, rows: 40 } : { cols: 40, rows: 28 };

const blankPart = (): DraftPart => ({
  title: '',
  description: '',
  objectives: [],
  maxDurationMins: 0,
  videos: [blankVideo()],
  read: [blankRead()],
  embed: [blankEmbed()],
  practiceQuestions: [],
});

const parseQuestionsJson = (text: string) => parseImportedQuestions(text, { allowBloomType: false });
const parsePartsJson = parseLessonPartsJson;

// ---------- Section ↔ draft conversion ----------
const sectionToDraft = (s: Section): DraftPart => {
  const part: DraftPart = { ...blankPart(), id: s.id, title: s.title, maxDurationMins: s.maxDurationMins ?? 0 };
  const steps = s.steps ?? [];
  const videoSteps = steps.filter(st => st.type === 'VIDEO') as Extract<SectionStep, { type: 'VIDEO' }>[];
  const readSteps = steps.filter(st => st.type === 'READ') as Extract<SectionStep, { type: 'READ' }>[];
  const practiceStep = steps.find(st => st.type === 'PRACTICE') as Extract<SectionStep, { type: 'PRACTICE' }> | undefined;
  part.videos = videoSteps.length > 0
    ? videoSteps.map(st => ({ fileUrl: '', url: st.videoUrl ?? '', transcript: '', questions: (st.questions ?? []).map(q => ({ ...q })) }))
    : [blankVideo()];
  part.read = readSteps.length > 0
    ? readSteps.map(rs => ({ fileUrl: '', url: rs.imageUrl ?? '', annotations: rs.annotations ?? [], questions: (rs.questions ?? []).map(q => ({ ...q })), gridLayout: 'landscape' as GridLayout }))
    : [blankRead()];
  part.embed = [blankEmbed()];
  if (practiceStep) {
    part.practiceQuestions = (practiceStep.questions ?? []).map(q => ({ ...q }));
  }
  return part;
};

const draftToSection = (chapterId: string, p: DraftPart, idx: number): Section => {
  const sId = p.id ?? `${chapterId}-s${idx + 1}`;
  const toQ = (slot: string) => (d: DraftQuestion, qi: number): Question => ({
    id: d.id ?? `${sId}-${slot}-q${qi}`,
    question: d.question,
    imageUrl: d.imageUrl?.trim() || undefined,
    options: d.options,
    correctAnswer: d.correctAnswer,
    explanation: d.explanation || undefined,
  });
  const steps: SectionStep[] = [];
  p.videos.forEach((v, vi) => {
    const resolvedVidUrl = (v.fileUrl || v.r2Url || v.url || '').trim();
    if (resolvedVidUrl) {
      steps.push({ type: 'VIDEO', title: v.title?.trim() || `Watch Video ${vi + 1}`, videoUrl: resolvedVidUrl, questions: (v.questions ?? []).map(toQ(`v${vi + 1}`)) });
    }
  });
  p.read.forEach((rs, ri) => {
    const resolvedReadUrl = (rs.fileUrl || rs.url || '').trim();
    if (resolvedReadUrl) {
      steps.push({ type: 'READ', title: rs.title?.trim() || (ri === 0 ? 'Read' : `Read ${ri + 1}`), imageUrl: resolvedReadUrl, annotations: rs.annotations, questions: (rs.questions ?? []).map(toQ(`r${ri}`)) });
    }
  });
  if (p.practiceQuestions.length > 0) {
    steps.push({ type: 'PRACTICE', title: 'Practice', questions: p.practiceQuestions.map(toQ('pr')) });
  }
  return {
    id: sId,
    title: p.title.trim() || `Part ${idx + 1}`,
    maxDurationMins: p.maxDurationMins > 0 ? p.maxDurationMins : undefined,
    practiceQuestions: [...p.videos.flatMap(v => v.questions), ...p.practiceQuestions].map(toQ('all')),
    steps,
  };
};

// ---------- Reusable primitives ----------
const Field: React.FC<{ label: string; children: React.ReactNode; hint?: string; action?: React.ReactNode }> = ({ label, children, hint, action }) => (
  <label className="block">
    <div className="flex items-center justify-between mb-2">
      <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">{label}</span>
      {action ?? (hint && <span className="text-[11px] text-slate-400">{hint}</span>)}
    </div>
    {children}
  </label>
);

const inputBase =
  'w-full px-4 py-3 rounded-xl border-2 border-slate-100 bg-white outline-none text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 transition-all';

const Pill: React.FC<{
  icon: React.ReactNode;
  children: React.ReactNode;
  onClick?: () => void;
  as?: 'button' | 'label';
  htmlFor?: string;
  tone?: 'indigo' | 'slate';
}> = ({ icon, children, onClick, as = 'button', tone = 'indigo' }) => {
  const tones = {
    indigo: 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100 ring-1 ring-indigo-100',
    slate: 'bg-slate-100 text-slate-700 hover:bg-slate-200 ring-1 ring-slate-200',
  } as const;
  const cls = `inline-flex items-center gap-1.5 px-3 h-8 rounded-full text-xs font-bold cursor-pointer transition-colors ${tones[tone]}`;
  if (as === 'label') {
    return <label className={cls}>{icon}{children}</label>;
  }
  return (
    <button type="button" onClick={onClick} className={cls}>
      {icon}
      {children}
    </button>
  );
};


// ---------- Annotated image editor ----------
const GRID_PAD = 1; // % tiny inset so edge dots aren't clipped
const snapTolerance = 1.2; // % tight snap for dense grid

const makeGridPoints = (cols: number, rows: number) => {
  const pts: { x: number; y: number }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      pts.push({
        x: GRID_PAD + (c / (cols - 1)) * (100 - 2 * GRID_PAD),
        y: GRID_PAD + (r / (rows - 1)) * (100 - 2 * GRID_PAD),
      });
    }
  }
  return pts;
};

const gridPositionLabel = (x: number, y: number, cols: number, rows: number): string => {
  const col = Math.round((x - GRID_PAD) / (100 - 2 * GRID_PAD) * (cols - 1)) + 1;
  const row = Math.round((y - GRID_PAD) / (100 - 2 * GRID_PAD) * (rows - 1)) + 1;
  return `Col ${Math.max(1, Math.min(cols, col))} × Row ${Math.max(1, Math.min(rows, row))}`;
};

const parsePosition = (pos: string, cols: number, rows: number): { x: number; y: number } => {
  const match = pos.match(/Col\s*(\d+)\s*[×x]\s*Row\s*(\d+)/i);
  const col = match ? Math.max(1, Math.min(cols, parseInt(match[1]))) : 1;
  const row = match ? Math.max(1, Math.min(rows, parseInt(match[2]))) : 1;
  return {
    x: GRID_PAD + ((col - 1) / (cols - 1)) * (100 - 2 * GRID_PAD),
    y: GRID_PAD + ((row - 1) / (rows - 1)) * (100 - 2 * GRID_PAD),
  };
};

type AnnotatedImageEditorHandle = { download: () => void };

const AnnotatedImageEditor = React.forwardRef<
  AnnotatedImageEditorHandle,
  { image: string; annotations: Annotation[]; gridLayout: GridLayout; onChange: (patch: { image?: string; annotations?: Annotation[] }) => void }
>(({ image, annotations, gridLayout, onChange }, ref) => {
  const { cols, rows } = gridDims(gridLayout);
  const gridPoints = React.useMemo(() => makeGridPoints(cols, rows), [cols, rows]);

  const [selected, setSelected] = useState<number | null>(null);
  const [hoveredDot, setHoveredDot] = useState<number | null>(null);
  const [quickEntry, setQuickEntry] = useState<number | null>(null);
  const [dragging, setDragging] = useState<{ annIdx: number; targetGridIdx: number | null } | null>(null);
  const hasDragged = useRef(false);
  const quickInputRef = useRef<HTMLInputElement>(null);
  const imageContainerRef = useRef<HTMLDivElement>(null);

  React.useImperativeHandle(ref, () => ({
    download: () => {
      const load = (crossOrigin: boolean) => new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        if (crossOrigin) img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Image failed to load'));
        img.src = crossOrigin ? `${image}${image.includes('?') ? '&' : '?'}_cb=${Date.now()}` : image;
      });

      const render = (img: HTMLImageElement) => {
        const DPR = 2; // 2× for crisp overlays
        const W = img.naturalWidth * DPR;
        const H = img.naturalHeight * DPR;

        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, W, H);

        // Grid dots
        const dotR = Math.max(2, Math.min(W, H) * 0.003);
        const pinSet = new Set(annotations.map(a => `${a.x.toFixed(3)},${a.y.toFixed(3)}`));
        gridPoints.forEach(pt => {
          if (pinSet.has(`${pt.x.toFixed(3)},${pt.y.toFixed(3)}`)) return;
          const px = (pt.x / 100) * W;
          const py = (pt.y / 100) * H;
          ctx.beginPath();
          ctx.arc(px, py, dotR, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.30)';
          ctx.fill();
        });

        // Annotation pins
        const pinR = Math.max(7, Math.min(W, H) * 0.012);
        const fontSize = Math.round(pinR * 1.05);

        annotations.forEach(ann => {
          const px = (ann.x / 100) * W;
          const py = (ann.y / 100) * H;

          ctx.shadowColor = 'rgba(0,0,0,0.35)';
          ctx.shadowBlur = pinR * 0.6;
          ctx.shadowOffsetY = pinR * 0.2;

          ctx.beginPath();
          ctx.arc(px, py, pinR, 0, Math.PI * 2);
          ctx.fillStyle = '#f97316';
          ctx.fill();

          ctx.shadowColor = 'transparent';
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(2, pinR * 0.18);
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.font = `bold ${fontSize}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(ann.label, px, py);
        });

        canvas.toBlob(blob => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'annotated-image.png';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }, 'image/png');
      };

      load(true).then(render).catch(() => load(false).then(render).catch(() => {}));
    },
  }), [annotations, image, gridPoints]);

  const annotationAtPoint = (gx: number, gy: number): number =>
    annotations.findIndex(a => Math.abs(a.x - gx) < snapTolerance && Math.abs(a.y - gy) < snapTolerance);

  const findNearestGridIdx = (clientX: number, clientY: number): number => {
    const rect = imageContainerRef.current?.getBoundingClientRect();
    if (!rect) return -1;
    const px = ((clientX - rect.left) / rect.width) * 100;
    const py = ((clientY - rect.top) / rect.height) * 100;
    let best = -1, bestDist = Infinity;
    gridPoints.forEach((pt, gi) => {
      const d = Math.hypot(pt.x - px, pt.y - py);
      if (d < bestDist) { bestDist = d; best = gi; }
    });
    return bestDist < 3 ? best : -1;
  };

  const handleGridPoint = (gx: number, gy: number) => {
    const idx = annotationAtPoint(gx, gy);
    if (idx >= 0) {
      setSelected(idx);
      setQuickEntry(idx);
    } else {
      const next: Annotation[] = [
        ...annotations,
        { x: gx, y: gy, label: String(annotations.length + 1), title: '', comment: '' },
      ];
      onChange({ annotations: next });
      setSelected(next.length - 1);
      setQuickEntry(next.length - 1);
    }
  };

  const handleContainerMouseMove = (e: React.MouseEvent) => {
    if (!dragging) return;
    hasDragged.current = true;
    const gi = findNearestGridIdx(e.clientX, e.clientY);
    if (gi !== dragging.targetGridIdx) setDragging(d => d ? { ...d, targetGridIdx: gi } : null);
  };

  const handleContainerMouseUp = (e: React.MouseEvent) => {
    if (!dragging) return;
    const gi = findNearestGridIdx(e.clientX, e.clientY);
    if (gi >= 0 && hasDragged.current) {
      const targetPt = gridPoints[gi];
      const occupiedBy = annotationAtPoint(targetPt.x, targetPt.y);
      if (occupiedBy < 0 || occupiedBy === dragging.annIdx) {
        updatePin(dragging.annIdx, { x: targetPt.x, y: targetPt.y });
      }
    }
    setDragging(null);
    hasDragged.current = false;
  };

  React.useEffect(() => {
    if (quickEntry !== null) {
      setTimeout(() => quickInputRef.current?.focus(), 50);
    }
  }, [quickEntry]);

  const updatePin = (idx: number, patch: Partial<Annotation>) => {
    const next = [...annotations];
    next[idx] = { ...next[idx], ...patch };
    onChange({ annotations: next });
  };

  const removePin = (idx: number) => {
    onChange({
      annotations: annotations.filter((_, i) => i !== idx).map((a, i) => ({ ...a, label: String(i + 1) })),
    });
    setSelected(null);
  };

  if (!image) return null;

  return (
    <div className="space-y-3">
      {/* Image with precision grid overlay */}
      <div
        ref={imageContainerRef}
        className="relative w-full rounded-2xl overflow-hidden ring-1 ring-amber-200 bg-slate-100 select-none"
        style={{ cursor: dragging ? 'grabbing' : 'default' }}
        onMouseMove={handleContainerMouseMove}
        onMouseUp={handleContainerMouseUp}
        onMouseLeave={() => { if (dragging) { setDragging(null); hasDragged.current = false; } }}
      >
        <img src={image} alt="" className="block w-full h-auto pointer-events-none" />

        {/* Grid intersection points */}
        {gridPoints.map((pt, gi) => {
          const annIdx = annotationAtPoint(pt.x, pt.y);
          const hasPin = annIdx >= 0;
          const isSelected = hasPin && selected === annIdx;
          const isHovered = hoveredDot === gi;
          const isDragTarget = dragging !== null && dragging.targetGridIdx === gi && !hasPin;
          const isDragSource = dragging !== null && dragging.annIdx === annIdx && hasPin;
          return (
            <button
              key={gi}
              type="button"
              onClick={() => {
                if (hasDragged.current) return;
                if (hoveredDot === gi) handleGridPoint(pt.x, pt.y);
              }}
              onMouseDown={hasPin ? (e) => {
                e.preventDefault();
                hasDragged.current = false;
                setQuickEntry(null);
                setDragging({ annIdx, targetGridIdx: null });
              } : undefined}
              onMouseEnter={() => setHoveredDot(gi)}
              onMouseLeave={() => setHoveredDot(null)}
              style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 transition-all ${hasPin ? 'z-10 cursor-grab' : 'z-0'} ${isDragSource ? 'cursor-grabbing' : ''}`}
              title={hasPin ? `Pin ${annIdx + 1} — drag to move` : 'Click to add pin'}
            >
              {hasPin ? (
                <span className={`flex w-5 h-5 rounded-full border-2 border-white shadow-lg items-center justify-center text-white text-[11px] font-black transition-all ${
                  isDragSource ? 'opacity-40 scale-90' :
                  isSelected ? 'bg-rose-600 scale-125 ring-4 ring-rose-200/60' :
                  isHovered ? 'bg-amber-600 scale-110' : 'bg-amber-500'
                }`}>
                  {annotations[annIdx].label}
                </span>
              ) : isDragTarget ? (
                <span className="flex w-5 h-5 rounded-full bg-amber-400 border-2 border-white shadow-lg animate-pulse" />
              ) : (
                <span className={`flex rounded-full transition-all ${
                  isHovered
                    ? 'w-4 h-4 bg-amber-400/90 shadow-md border border-white'
                    : 'w-1.5 h-1.5 bg-white/30'
                }`} />
              )}
            </button>
          );
        })}

        {/* Quick-entry floating input */}
        {quickEntry !== null && annotations[quickEntry] && (() => {
          const pin = annotations[quickEntry];
          const flipX = pin.x > 60;
          const flipY = pin.y > 70;
          return (
            <div
              className="absolute z-20 pointer-events-none"
              style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
            >
              <div
                className={`pointer-events-auto absolute ${flipX ? 'right-5' : 'left-5'} ${flipY ? 'bottom-2' : 'top-2'}`}
                style={{ animation: 'slideIn 0.15s ease-out' }}
              >
                <div className="bg-white rounded-xl shadow-xl border border-amber-200 px-3 py-2.5 flex items-center gap-2 w-52">
                  <span className="w-6 h-6 rounded-full bg-amber-500 text-white text-[11px] font-black flex items-center justify-center flex-shrink-0">
                    {pin.label}
                  </span>
                  <input
                    ref={quickInputRef}
                    value={pin.title}
                    onChange={e => updatePin(quickEntry, { title: e.target.value })}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === 'Escape') setQuickEntry(null);
                    }}
                    onBlur={() => setQuickEntry(null)}
                    placeholder="Enter title…"
                    className="flex-1 text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none bg-transparent"
                  />
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      <style>{`@keyframes slideIn { from { opacity: 0; transform: scale(0.9) translateY(-4px); } to { opacity: 1; transform: scale(1) translateY(0); } }`}</style>

      <p className="text-[11px] text-slate-400 font-medium">
        {annotations.length} pin{annotations.length === 1 ? '' : 's'} · click a grid point to place or select a pin
      </p>

      {annotations.length > 0 && (
        <div className="space-y-2">
          {annotations.map((pin, i) => (
            <div
              key={i}
              className={`rounded-2xl border-2 p-3.5 transition-all ${
                selected === i ? 'border-amber-300 bg-amber-50/50' : 'border-slate-100 bg-white hover:border-slate-200'
              }`}
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => setSelected(selected === i ? null : i)}
                  className={`w-5 h-5 rounded-full text-white font-black text-[11px] flex items-center justify-center flex-shrink-0 shadow-sm transition-all ${
                    selected === i ? 'bg-rose-500 scale-110' : 'bg-amber-500'
                  }`}
                >
                  {pin.label}
                </button>
                <div className="flex-1 space-y-2">
                  <input
                    value={pin.title}
                    onChange={e => updatePin(i, { title: e.target.value })}
                    placeholder="Title"
                    className={inputSm + ' focus:border-amber-400 focus:ring-amber-100'}
                  />
                  <div className={inputSm + ' flex items-center gap-2 bg-slate-50 cursor-default'}>
                    <MapPin size={11} strokeWidth={2.5} className="text-amber-500 flex-shrink-0" />
                    <span className="text-xs text-slate-500 font-medium">{gridPositionLabel(pin.x, pin.y, cols, rows)}</span>
                  </div>
                  <textarea
                    value={pin.comment}
                    onChange={e => updatePin(i, { comment: e.target.value })}
                    rows={2}
                    placeholder="Comment revealed when this pin is viewed"
                    className={inputSm + ' focus:border-amber-400 focus:ring-amber-100 resize-none'}
                  />
                </div>
                <IconButton onClick={() => removePin(i)} label="Remove pin" variant="danger">
                  <Trash2 size={16} />
                </IconButton>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

// ---------- Import JSON modal ----------
const SAMPLE_JSON = PLAIN_QUESTION_IMPORT_SAMPLE;

const ImportJsonModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onImport: (qs: DraftQuestion[], mode: ImportMode) => void;
}> = ({ open, onClose, onImport }) => {
  const [mode, setMode] = useState<ImportMode>('append');
  const [error, setError] = useState<string | null>(null);

  return (
    <JsonImportSheet
      open={open}
      onClose={onClose}
      title="Paste Questions JSON"
      icon={<FileJson size={20} strokeWidth={2.5} />}
      sampleJson={SAMPLE_JSON}
      placeholder='[{"question": "...", "options": ["A","B","C","D"], "correctAnswer": 0}]'
      importLabel="Import Questions"
      showMode
      mode={mode}
      onModeChange={setMode}
      importError={error}
      setImportError={setError}
      onImport={(text) => {
        const parsed = parseQuestionsJson(text);
        if (parsed.length === 0) throw new Error('No questions found in JSON.');
        onImport(parsed, mode);
        onClose();
      }}
    />
  );
};

// ---------- Import Parts modal ----------
const SAMPLE_PARTS_JSON = LESSON_PARTS_IMPORT_SAMPLE;

const ImportPartsModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onImport: (parts: DraftPart[], mode: ImportMode) => void;
}> = ({ open, onClose, onImport }) => {
  const [mode, setMode] = useState<ImportMode>('append');
  const [error, setError] = useState<string | null>(null);

  return (
    <JsonImportSheet
      open={open}
      onClose={onClose}
      title="Import Parts from JSON"
      icon={<FileJson size={20} strokeWidth={2.5} />}
      iconClassName="bg-gradient-to-br from-indigo-600 to-violet-600"
      sampleJson={SAMPLE_PARTS_JSON}
      placeholder='[{"title": "Part 1", "description": "...", "video1Url": "...", "practiceQuestions": [...]}]'
      importLabel="Import Parts"
      showMode
      mode={mode}
      onModeChange={setMode}
      importError={error}
      setImportError={setError}
      onImport={(text) => {
        const parsed = parsePartsJson(text);
        if (parsed.length === 0) throw new Error('No parts found in JSON.');
        onImport(parsed, mode);
        onClose();
      }}
    />
  );
};

// ---------- Annotation group ----------
const AnnotationGroup: React.FC<{
  annotations: Annotation[];
  onChange: (anns: Annotation[]) => void;
}> = ({ annotations, onChange }) => {
  const add = () =>
    onChange([...annotations, { x: 0, y: 0, label: String(annotations.length + 1), title: '', comment: '' }]);
  const update = (i: number, patch: Partial<Annotation>) => {
    const next = [...annotations];
    next[i] = { ...next[i], ...patch };
    onChange(next);
  };
  const remove = (i: number) =>
    onChange(annotations.filter((_, idx) => idx !== i).map((a, idx) => ({ ...a, label: String(idx + 1) })));

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Annotations</label>
        <button
          type="button"
          onClick={add}
          className="flex items-center gap-1.5 h-7 px-3 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 transition-all"
        >
          <Plus size={11} strokeWidth={3} /> Add
        </button>
      </div>
      {annotations.length === 0 && (
        <p className="text-xs text-slate-400 italic">No annotations yet. Click Add to create one.</p>
      )}
      <div className="space-y-3">
        {annotations.map((ann, i) => (
          <div key={i} className="bg-white rounded-2xl p-4 border-2 border-slate-100 hover:border-slate-200 transition-colors">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 text-white font-bold text-sm flex items-center justify-center flex-shrink-0 shadow-sm">
                {i + 1}
              </div>
              <div className="flex-1 space-y-2">
                <input
                  value={ann.title}
                  onChange={e => update(i, { title: e.target.value })}
                  placeholder="Title"
                  className={inputSm}
                />
                <textarea
                  value={ann.comment}
                  onChange={e => update(i, { comment: e.target.value })}
                  rows={2}
                  placeholder="Comment shown when this annotation is viewed"
                  className={inputSm + ' resize-none'}
                />
              </div>
              <IconButton onClick={() => remove(i)} label="Remove annotation" variant="danger">
                <Trash2 size={16} />
              </IconButton>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ---------- Script Panel ----------
const ScriptPanel: React.FC<{ lessonId: string; lessonTitle: string; onClose: () => void; persona?: Persona | null; nationality?: string }> = ({ lessonId, lessonTitle, onClose, persona, nationality }) => {
  const [source, setSource]     = React.useState<any[]>([]);
  const [scriptArr, setScriptArr] = React.useState<any[]>([]);
  const [audioArr, setAudioArr]   = React.useState<any[]>([]);
  const [loading, setLoading]   = React.useState(true);
  const [globalTab, setGlobalTab] = React.useState<'content' | 'script' | 'audio'>('content');
  const [generating, setGenerating] = React.useState<Record<number, boolean>>({});
  const [checkpointVideos, setCheckpointVideos] = React.useState<any[]>([]);
  const [scriptVideoIds, setScriptVideoIds] = React.useState<Record<number, string>>({});
  const [confirm, confirmHost] = useConfirm();

  React.useEffect(() => {
    (async () => {
      setLoading(true);
      const { data } = await supabase
        .from('Aura_Lessons')
        .select('source, script, audio, contents')
        .eq('id', lessonId)
        .single();
      if (data) {
        setSource(Array.isArray(data.source) ? data.source : []);
        setScriptArr(Array.isArray(data.script) ? data.script : []);
        setAudioArr(Array.isArray(data.audio) ? data.audio : []);
        const contents = parseLessonContents(data.contents);
        setCheckpointVideos(Array.isArray(contents.videos) ? contents.videos : []);
        setScriptVideoIds({});
      }
      setLoading(false);
    })();
  }, [lessonId]);

  const generateScript = async (itemIndex: number, skipConfirm = false) => {
    const already = !!scriptArr[itemIndex]?.script;
    if (!skipConfirm) {
      const ok = await confirm({
        title: already ? 'Regenerate teaching script?' : 'Generate teaching script?',
        message: already
          ? 'This will replace the existing script for this section with a newly generated one. Any manual edits will be lost.'
          : scriptVideoIds[itemIndex]
            ? 'AI will write a teaching script for this section using its content and the selected video’s checkpoint questions.'
            : 'AI will write a teaching script for this section using its source content only, without video checkpoints.',
        confirmLabel: already ? 'Regenerate' : 'Generate',
        tone: 'violet',
      });
      if (!ok) return;
    }
    setGenerating(prev => ({ ...prev, [itemIndex]: true }));
    try {
      const { data, error } = await supabase.functions.invoke('aura-generate-lesson-script', {
        body: { lesson_id: lessonId, item_index: itemIndex, ...(scriptVideoIds[itemIndex] ? { video_id: scriptVideoIds[itemIndex] } : {}), persona_id: persona?.id ?? null, nationality: nationality ?? null },
      });
      if (error || data?.error) throw new Error(data?.error || error?.message || 'Script generation failed.');
      if (!error && data?.script) {
        setScriptArr(prev => {
          const next = [...prev];
          while (next.length <= itemIndex) next.push(null);
          next[itemIndex] = { title: data.title, script: data.script };
          return next;
        });
        setGlobalTab('script');
      }
    } catch (error: any) {
      alert(`Script generation failed: ${error?.message ?? error}`);
    } finally {
      setGenerating(prev => ({ ...prev, [itemIndex]: false }));
    }
  };

  const [generatingAudio, setGeneratingAudio] = React.useState<Record<number, boolean>>({});
  const [audioUrls, setAudioUrls] = React.useState<Record<number, string>>({});

  const [editingScript, setEditingScript] = React.useState<Record<number, boolean>>({});
  const [scriptDraft, setScriptDraft] = React.useState<Record<number, string>>({});
  const [savingScript, setSavingScript] = React.useState<Record<number, boolean>>({});

  const saveScript = async (itemIndex: number) => {
    const text = scriptDraft[itemIndex] ?? '';
    setSavingScript(prev => ({ ...prev, [itemIndex]: true }));
    try {
      const title = scriptArr[itemIndex]?.title ?? `Section ${itemIndex + 1}`;
      const { data: lessonRow } = await supabase
        .from('Aura_Lessons')
        .select('script')
        .eq('id', lessonId)
        .single();
      const existing: any[] = Array.isArray(lessonRow?.script) ? lessonRow.script : [];
      const updated = [...existing];
      while (updated.length <= itemIndex) updated.push(null);
      updated[itemIndex] = { title, script: text };

      await supabase
        .from('Aura_Lessons')
        .update({ script: updated, updated_at: new Date().toISOString() })
        .eq('id', lessonId);

      setScriptArr(prev => {
        const next = [...prev];
        while (next.length <= itemIndex) next.push(null);
        next[itemIndex] = { title, script: text };
        return next;
      });
      setEditingScript(prev => ({ ...prev, [itemIndex]: false }));
    } catch (err: any) {
      console.error('[saveScript]', err?.message ?? err);
      alert(`Failed to save script: ${err?.message ?? err}`);
    } finally {
      setSavingScript(prev => ({ ...prev, [itemIndex]: false }));
    }
  };

  const handleGenerateAudio = async (itemIndex: number, scriptText: string, title: string) => {
    if (!scriptText?.trim()) return;
    const already = !!(audioArr[itemIndex]?.audiourl ?? audioUrls[itemIndex]);
    const ok = await confirm({
      title: already ? 'Regenerate audio narration?' : 'Generate audio narration?',
      message: already
        ? 'This will create a new voice narration from the current script and replace the existing audio file.'
        : 'AI will convert this script into spoken audio narration. This uses your text-to-speech quota.',
      confirmLabel: already ? 'Regenerate' : 'Generate Audio',
      tone: 'indigo',
    });
    if (!ok) return;
    setGeneratingAudio(prev => ({ ...prev, [itemIndex]: true }));
    try {
      const { data, error } = await supabase.functions.invoke('aura-generate-audio', {
        body: { script_text: scriptText, title },
      });
      if (error) throw error;
      const audioUrl: string = data?.audioUrl;       // Drive /preview URL (iframe)
      const downloadUrl: string = data?.downloadUrl; // Drive direct download URL
      if (!audioUrl) throw new Error('No audioUrl returned.');

      const entry = { title, audiourl: audioUrl, downloadurl: downloadUrl };

      // Merge into Aura_Lessons.audio array at itemIndex
      const { data: lessonRow } = await supabase
        .from('Aura_Lessons')
        .select('audio')
        .eq('id', lessonId)
        .single();
      const existingAudio: any[] = Array.isArray(lessonRow?.audio) ? lessonRow.audio : [];
      const updatedAudio = [...existingAudio];
      while (updatedAudio.length <= itemIndex) updatedAudio.push(null);
      updatedAudio[itemIndex] = entry;

      await supabase
        .from('Aura_Lessons')
        .update({ audio: updatedAudio, updated_at: new Date().toISOString() })
        .eq('id', lessonId);

      setAudioUrls(prev => ({ ...prev, [itemIndex]: audioUrl }));
      setAudioArr(prev => {
        const next = [...prev];
        while (next.length <= itemIndex) next.push(null);
        next[itemIndex] = entry;
        return next;
      });
    } catch (err: any) {
      console.error('[handleGenerateAudio]', err?.message ?? err);
      alert(`Audio generation failed: ${err?.message ?? err}`);
    } finally {
      setGeneratingAudio(prev => ({ ...prev, [itemIndex]: false }));
    }
  };

  // Extract the Drive file ID from any Drive URL format and build embed/download URLs.
  const driveIdFrom = (url: string | null | undefined): string | null => {
    if (!url) return null;
    const m = url.match(/\/file\/d\/([^/]+)/) || url.match(/[?&]id=([^&]+)/);
    return m ? m[1] : null;
  };
  const drivePreviewUrl = (url: string | null | undefined): string | null => {
    const id = driveIdFrom(url);
    return id ? `https://drive.google.com/file/d/${id}/preview` : url ?? null;
  };
  const driveDownloadUrl = (url: string | null | undefined): string | null => {
    const id = driveIdFrom(url);
    return id ? `https://drive.google.com/uc?export=download&id=${id}` : url ?? null;
  };

  const [generatingAll, setGeneratingAll] = React.useState(false);

  const generateAll = async () => {
    if (generatingAll) return;
    const ok = await confirm({
      title: 'Generate all scripts?',
      message: 'AI will write (or overwrite) a teaching script for every section in this part, one after another. Existing scripts will be replaced.',
      confirmLabel: 'Generate All',
      tone: 'violet',
    });
    if (!ok) return;
    setGeneratingAll(true);
    for (let i = 0; i < source.length; i++) {
      const item = source[i];
      if (!item?.content?.trim() && !item?.comment?.trim()) continue;
      await generateScript(i, true);
    }
    setGeneratingAll(false);
  };

  const stripMarkdown = (s: string) =>
    s.replace(/```[\s\S]*?```/g, '[diagram/code block]')
      .replace(/#{1,6}\s/g, '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

  return (
    <>
      {confirmHost}
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm"
      />

      {/* Drawer */}
      <motion.div
        initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
        transition={{ type: 'spring', stiffness: 320, damping: 34 }}
        className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-xl bg-white shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-100 flex-shrink-0">
          <button onClick={onClose} aria-label="Close panel" className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors flex-shrink-0">
            <ChevronRight size={20} strokeWidth={2.5} />
          </button>
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center flex-shrink-0">
            <Scroll size={16} strokeWidth={2.5} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-violet-500">Teaching Script</p>
            <h2 className="text-base font-extrabold text-slate-900 truncate">{lessonTitle}</h2>
          </div>
          {/* Content / Script / Audio toggle */}
          <div className="flex items-center p-0.5 rounded-xl bg-slate-100 border border-slate-200 flex-shrink-0">
            <button
              type="button"
              onClick={() => setGlobalTab('content')}
              aria-label="Show content"
              title="Content"
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                globalTab === 'content' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <FileText size={15} strokeWidth={2.5} />
            </button>
            <button
              type="button"
              onClick={() => setGlobalTab('script')}
              aria-label="Show script"
              title="Script"
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                globalTab === 'script' ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <Scroll size={15} strokeWidth={2.5} />
            </button>
            <button
              type="button"
              onClick={() => setGlobalTab('audio')}
              aria-label="Show audio"
              title="Audio"
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                globalTab === 'audio' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
            </button>
          </div>

          {/* Generate all */}
          <button
            type="button"
            disabled={generatingAll || loading}
            onClick={generateAll}
            aria-label="Generate all scripts"
            title="Generate scripts for all sections"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-violet-600 hover:bg-violet-50 transition-colors flex-shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Sparkles size={17} strokeWidth={2.5} className={generatingAll ? 'animate-pulse' : ''} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading && (
            <div className="space-y-4">
              {[1, 2].map(i => (
                <div key={i} className="rounded-2xl border border-slate-100 p-4 space-y-3 animate-pulse">
                  <div className="h-4 bg-slate-200 rounded-full w-1/2" />
                  <div className="h-24 bg-slate-100 rounded-xl" />
                </div>
              ))}
            </div>
          )}

          {!loading && source.length === 0 && (
            <div className="text-center py-16 text-slate-400">
              <Scroll size={32} strokeWidth={1.5} className="mx-auto mb-3 opacity-40" />
              <p className="text-sm font-medium">No source content found for this lesson.</p>
            </div>
          )}

          {!loading && source.map((item, i) => {
            const comment = item?.comment ?? '';
            const content = item?.content ?? '';
            const imgContent: string[] = Array.isArray(item?.images?.content) ? item.images.content : [];
            const imgQuestion: string[] = Array.isArray(item?.images?.question) ? item.images.question : [];
            const hasImages = imgContent.length > 0 || imgQuestion.length > 0;
            const existingScript = scriptArr[i]?.script ?? null;
            const rawAudioUrl = audioArr[i]?.audiourl ?? audioUrls[i] ?? null;
            const audioUrl = drivePreviewUrl(rawAudioUrl);
            const audioDownloadUrl = audioArr[i]?.downloadurl ?? driveDownloadUrl(rawAudioUrl);
            const audioTitle = audioArr[i]?.title ?? scriptArr[i]?.title ?? item?.coordinates?.text ?? `Section ${i + 1}`;

            return (
              <div key={i} className={`${i > 0 ? 'pt-5 border-t border-slate-100' : ''}`}>
                {globalTab !== 'audio' && (
                  <label className="mb-3 block text-xs font-semibold text-slate-500">
                    Video checkpoints for this script
                    <select
                      value={scriptVideoIds[i] ?? ''}
                      disabled={!!generating[i] || generatingAll}
                      onChange={(event) => setScriptVideoIds((previous) => ({ ...previous, [i]: event.target.value }))}
                      className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 disabled:opacity-50"
                    >
                      <option value="">No video checkpoints — source content only</option>
                      {checkpointVideos.map((video, position) => typeof video?.id === 'string' && video.id && (
                        <option key={video.id} value={video.id}>Video {position + 1}{video.title ? ` — ${video.title}` : ''}</option>
                      ))}
                    </select>
                  </label>
                )}
                {globalTab === 'audio' ? (
                  <div>
                    {audioUrl ? (
                      <div className="space-y-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{audioTitle}</p>
                        <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
                          <iframe
                            src={audioUrl}
                            title={audioTitle}
                            allow="autoplay"
                            className="w-full h-64"
                          />
                        </div>
                        {audioDownloadUrl && (
                          <a
                            href={audioDownloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full inline-flex items-center justify-center gap-2 h-9 rounded-xl border-2 border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 transition-all"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                            Download MP3
                          </a>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl bg-slate-50 border-2 border-dashed border-slate-200 px-4 py-12 text-center">
                        <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="mx-auto mb-3 text-slate-300"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
                        <p className="text-sm text-slate-400">No audio yet — switch to Script and click Generate Audio.</p>
                      </div>
                    )}
                  </div>
                ) : globalTab === 'content' ? (
                  <div className="space-y-3">
                    {comment && (
                      <div className="rounded-xl bg-amber-50 border border-amber-100 px-3 py-2.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600 mb-1">Teacher note</p>
                        <p className="text-sm text-amber-900 leading-relaxed">{comment}</p>
                      </div>
                    )}
                    <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2.5 max-h-64 overflow-y-auto">
                      <pre className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap font-sans">
                        {stripMarkdown(content) || <span className="text-slate-400 italic">No content text.</span>}
                      </pre>
                    </div>
                    {hasImages && (
                      <div className="space-y-3">
                        {imgContent.length > 0 && (
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">Content images</p>
                            <div className="grid grid-cols-2 gap-2">
                              {imgContent.map((url, ii) => (
                                <a key={`c-${ii}`} href={url} target="_blank" rel="noopener noreferrer"
                                  className="block rounded-lg overflow-hidden border border-slate-200 bg-white hover:ring-2 hover:ring-indigo-200 transition-all">
                                  <img src={url} alt={`Content image ${ii + 1}`} loading="lazy"
                                    className="w-full h-28 object-cover" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                        {imgQuestion.length > 0 && (
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-rose-500 mb-1.5">Question images</p>
                            <div className="grid grid-cols-2 gap-2">
                              {imgQuestion.map((url, ii) => (
                                <a key={`q-${ii}`} href={url} target="_blank" rel="noopener noreferrer"
                                  className="block rounded-lg overflow-hidden border border-rose-200 bg-white hover:ring-2 hover:ring-rose-200 transition-all">
                                  <img src={url} alt={`Question image ${ii + 1}`} loading="lazy"
                                    className="w-full h-28 object-cover" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    {existingScript ? (
                      <>
                        {editingScript[i] ? (
                          <textarea
                            value={scriptDraft[i] ?? existingScript ?? ''}
                            onChange={e => setScriptDraft(prev => ({ ...prev, [i]: e.target.value }))}
                            className="w-full h-[28rem] rounded-xl bg-white border-2 border-indigo-200 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 outline-none px-4 py-3 text-sm text-slate-800 leading-relaxed font-sans resize-none transition-all"
                          />
                        ) : (
                          <div className="rounded-xl bg-indigo-50/50 border border-indigo-100 px-4 py-3 max-h-[28rem] overflow-y-auto">
                            <pre className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap font-sans">{existingScript}</pre>
                          </div>
                        )}
                        {audioUrls[i] && (
                          <a href={audioUrls[i]} target="_blank" rel="noopener noreferrer"
                            className="mt-2 flex items-center gap-2 text-xs text-emerald-600 font-semibold hover:underline">
                            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                            Audio ready — open in Drive
                          </a>
                        )}
                        <div className="mt-3 flex items-center gap-2">
                          {/* Edit / Save script */}
                          {editingScript[i] ? (
                            <button type="button"
                              disabled={savingScript[i] ?? false}
                              onClick={() => saveScript(i)}
                              className="w-1/2 inline-flex items-center justify-center gap-2 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white text-sm font-bold shadow-md shadow-emerald-200 hover:shadow-lg transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                              {savingScript[i]
                                ? <><span className="h-3.5 w-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />Saving…</>
                                : <><Check size={15} strokeWidth={3} />Save Script</>
                              }
                            </button>
                          ) : (
                            <button type="button"
                              onClick={() => {
                                setScriptDraft(prev => ({ ...prev, [i]: existingScript ?? '' }));
                                setEditingScript(prev => ({ ...prev, [i]: true }));
                              }}
                              className="w-1/2 inline-flex items-center justify-center gap-2 h-10 rounded-xl border-2 border-slate-200 text-slate-700 text-sm font-bold hover:bg-slate-50 transition-all"
                            >
                              <Pencil size={14} strokeWidth={2.5} />Edit Script
                            </button>
                          )}

                          {/* Generate Audio */}
                          <button type="button"
                            disabled={(generatingAudio[i] ?? false) || (editingScript[i] ?? false)}
                            onClick={() => {
                              const sectionTitle = scriptArr[i]?.title ?? item?.coordinates?.text ?? `Section ${i + 1}`;
                              handleGenerateAudio(i, existingScript, sectionTitle);
                            }}
                            className="w-1/2 inline-flex items-center justify-center gap-2 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white text-sm font-bold shadow-md shadow-indigo-200 hover:shadow-lg transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            {generatingAudio[i]
                              ? <><span className="h-3.5 w-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />Generating…</>
                              : <><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>{audioUrls[i] ? 'Regenerate' : 'Generate Audio'}</>
                            }
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="rounded-xl bg-slate-50 border-2 border-dashed border-slate-200 px-4 py-16 flex flex-col items-center gap-4">
                        <p className="text-sm text-slate-400">No script yet — click <Sparkles size={12} className="inline" /> Generate above.</p>
                        <button type="button" disabled
                          className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-slate-200 text-slate-400 text-xs font-bold cursor-not-allowed"
                          title="Generate a script first">
                          <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
                          Generate Audio
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </motion.div>
    </>
  );
};


// ---------- Video upload field (Cloudflare R2) ----------
const VideoFileField: React.FC<{
  label: string;
  partId?: string;
  r2Url: string;
  onR2Url: (url: string) => void;
  r2Folder?: string;
  accept?: string;
}> = ({ label, partId, r2Url, onR2Url, r2Folder = 'Coursework/Videos/Main', accept = 'video/*' }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const publicUrl = await uploadToR2(file, r2Folder);
      onR2Url(publicUrl);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <Field label={label}>
      <input ref={fileRef} type="file" accept={accept} className="hidden" onChange={handleFile} />
      <div className={`${inputBase} flex items-center gap-2 cursor-default`}>
        <span className={`flex-1 text-sm truncate ${r2Url ? 'text-slate-700' : 'text-slate-400'}`}>
          {uploading ? 'Uploading…' : r2Url || 'No file uploaded yet'}
        </span>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="flex-shrink-0 flex items-center gap-1.5 h-7 px-3 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-bold hover:bg-slate-200 disabled:opacity-50 transition-all"
        >
          {uploading
            ? <RefreshCw size={11} strokeWidth={2.5} className="animate-spin" />
            : <Upload size={11} strokeWidth={2.5} />}
          {uploading ? 'Uploading…' : r2Url ? 'Replace' : 'Choose'}
        </button>
      </div>
      {uploadError && <p className="mt-1 text-xs text-rose-500">{uploadError}</p>}
    </Field>
  );
};


// ---------- Practice field (Overview tab) ----------
const PracticeField: React.FC<{ groupKey: string; questions: DraftQuestion[]; onChange: (qs: DraftQuestion[]) => void }> = ({ groupKey, questions, onChange }) => (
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
          groupKey={groupKey}
          question={q}
          showExplanation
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

// ---------- Part editor ----------
type StepKey = 'overview' | 'v1' | 'v2' | 'read' | 'embed' | 'practice';

const PartEditor: React.FC<{
  part: DraftPart;
  index: number;
  open: boolean;
  onToggle: () => void;
  onChange: (p: DraftPart) => void;
  onRemove: () => void;
  onGenerate: () => Promise<void>;
  onOpenScript: () => void;
  externalStep?: StepKey;
  onStepChange?: (s: StepKey) => void;
}> = ({ part, index, open, onToggle, onChange, onRemove, onGenerate, onOpenScript, externalStep, onStepChange }) => {
  const update = <K extends keyof DraftPart>(key: K, value: DraftPart[K]) =>
    onChange({ ...part, [key]: value });
  const gk = part.id ?? `p${index}`;
  const [internalStep, setInternalStep] = useState<StepKey>('overview');
  const step = externalStep ?? internalStep;
  const setStep = (s: StepKey) => { if (onStepChange) onStepChange(s); else setInternalStep(s); };
  const [generating, setGenerating] = useState(false);
  const [videoTabIdx, setVideoTabIdx] = useState(0);
  const [readTabIdx, setReadTabIdx] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);
  const annotatedEditorRef = useRef<AnnotatedImageEditorHandle>(null);
  const partNavigate = useNavigate();
  const partLocation = useLocation();
  const [partSearchParams] = useSearchParams();

  const counts = {
    videos: part.videos.reduce((s, v) => s + v.questions.length, 0),
    pr: part.practiceQuestions.length,
    reads: part.read.reduce((s, r) => s + r.questions.length, 0),
  };

  const stepTabs: { key: StepKey; label: string; icon: React.ReactNode; badge: number | null; accent: string }[] = [
    { key: 'overview', label: 'Overview', icon: <BookOpen size={14} strokeWidth={2.5} />, badge: null, accent: 'text-violet-600' },
    { key: 'v1', label: 'Video', icon: <Video size={14} strokeWidth={2.5} />, badge: counts.videos, accent: 'text-indigo-600' },
    { key: 'read', label: 'Read', icon: <MapPin size={14} strokeWidth={2.5} />, badge: counts.reads, accent: 'text-amber-600' },
    { key: 'embed', label: 'Embed', icon: <Globe size={14} strokeWidth={2.5} />, badge: null, accent: 'text-violet-600' },
    { key: 'practice', label: 'Practice', icon: <Target size={14} strokeWidth={2.5} />, badge: counts.pr, accent: 'text-emerald-600' },
  ];

  return (
    <div
      className={`bg-white rounded-[28px] border overflow-hidden transition-all ${
        open ? 'border-violet-200/80 shadow-xl shadow-violet-100/40' : 'border-slate-200/70 hover:border-slate-300 shadow-sm hover:shadow-md'
      }`}
    >
      <div className="flex items-center gap-3 p-4 md:p-5">
        {externalStep ? (
          // Single-part mode: non-interactive header, no chevron
          <div className="flex-1 flex items-center gap-4 min-w-0">
            <div className="relative flex-shrink-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500 to-violet-600 text-white font-black text-lg flex items-center justify-center shadow-lg shadow-violet-200">
                {index + 1}
              </div>
              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-violet-600 mb-0.5">PART {String(index + 1).padStart(2, '0')}</p>
              <h4 className="font-bold text-slate-900 truncate text-base md:text-lg leading-tight">{part.title || 'Untitled Part'}</h4>
            </div>
          </div>
        ) : (
          <button onClick={onToggle} className="flex-1 flex items-center gap-4 text-left min-w-0">
            <div className="relative flex-shrink-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500 to-violet-600 text-white font-black text-lg flex items-center justify-center shadow-lg shadow-violet-200">
                {index + 1}
              </div>
              {open && <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-violet-600 mb-0.5">PART {String(index + 1).padStart(2, '0')}</p>
              <h4 className="font-bold text-slate-900 truncate text-base md:text-lg leading-tight">{part.title || 'Untitled Part'}</h4>
              {!open && (
                <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                  {part.videos[0]?.url && (
                    <span className="inline-flex items-center gap-1 px-2 h-5 rounded-full bg-indigo-50 text-indigo-600 text-[10px] font-bold">
                      <Video size={9} strokeWidth={3} /> V1·{part.videos[0].questions.length}
                    </span>
                  )}
                  {part.videos[1]?.url && (
                    <span className="inline-flex items-center gap-1 px-2 h-5 rounded-full bg-sky-50 text-sky-700 text-[10px] font-bold">
                      <Video size={9} strokeWidth={3} /> V2·{part.videos[1].questions.length}
                    </span>
                  )}
                  {part.read.some(rs => rs.url) && (
                    <span className="inline-flex items-center gap-1 px-2 h-5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold">
                      <MapPin size={9} strokeWidth={3} /> {counts.reads}
                    </span>
                  )}
                  {counts.pr > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 h-5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                      <Target size={9} strokeWidth={3} /> {counts.pr}
                    </span>
                  )}
                </div>
              )}
            </div>
            <motion.div
              animate={{ rotate: open ? 180 : 0 }}
              transition={{ duration: 0.2 }}
              className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                open ? 'bg-violet-50 text-violet-600' : 'bg-slate-50 text-slate-400'
              }`}
            >
              <ChevronDown size={18} strokeWidth={2.5} />
            </motion.div>
          </button>
        )}
        {!externalStep && (
          <button
            type="button"
            onClick={onOpenScript}
            aria-label="View and generate teaching scripts"
            title="Teaching scripts"
            className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 text-indigo-500 hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
          >
            <Scroll size={16} strokeWidth={2.5} />
          </button>
        )}
        {step !== 'embed' && (
          <button
            type="button"
            onClick={() => {
              const partId = partSearchParams.get('part');
              const page = step === 'v1' ? 'import-checkpoint' : step === 'read' ? 'import-read' : 'import-objectives';
              partNavigate(partLocation.pathname + '/' + page + (partId ? `?part=${partId}` : ''));
            }}
            aria-label="Import JSON"
            title={step === 'v1' ? 'Import checkpoint questions' : step === 'read' ? 'Import read JSON' : 'Import overview JSON'}
            className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 text-indigo-500 hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
          >
            <FileJson size={16} strokeWidth={2.5} />
          </button>
        )}
        {!externalStep && (
          <IconButton onClick={onRemove} label="Remove part" variant="danger">
            <Trash2 size={16} />
          </IconButton>
        )}
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="border-t border-slate-100 bg-gradient-to-b from-slate-50/60 to-white">
              {/* Stepped tab nav — hidden when tabs are in the toolbar (single-part mode) */}
              {!externalStep && <div className="px-3 md:px-4 pt-3 pb-2 overflow-x-auto">
                <div className="flex items-center gap-1 min-w-max">
                  {stepTabs.map(tab => {
                    const active = step === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setStep(tab.key)}
                        className={`flex items-center gap-2 h-9 px-3.5 rounded-xl text-xs font-bold transition-all ${
                          active
                            ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200'
                            : 'text-slate-500 hover:text-slate-800 hover:bg-white/60'
                        }`}
                      >
                        <span className={active ? tab.accent : ''}>{tab.icon}</span>
                        {tab.label}
                        {tab.badge != null && tab.badge > 0 && (
                          <span className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black ${
                            active ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-600'
                          }`}>
                            {tab.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>}

              <div className="p-4 md:p-6 pt-3">
                {step === 'overview' && (
                  <div className="space-y-4">
                    <Field label="Part Name">
                      <div className={`${inputBase} bg-slate-50 text-slate-500 cursor-default select-text`}>
                        {part.title || <span className="text-slate-400 italic">No title</span>}
                      </div>
                    </Field>
                    <Field label="Description" hint="Optional">
                      <textarea
                        value={part.description}
                        onChange={e => update('description', e.target.value)}
                        rows={3}
                        placeholder="A short summary of what this part covers."
                        className={inputBase + ' resize-none'}
                      />
                    </Field>
                    <PracticeField
                      groupKey={`${gk}-pr-ov`}
                      questions={part.practiceQuestions}
                      onChange={qs => update('practiceQuestions', qs)}
                    />
                  </div>
                )}

                {step === 'v1' && (
                  <div className="space-y-4">
                    {/* Video sub-tabs */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/70 gap-0.5">
                        {part.videos.map((_, vi) => (
                          <div key={vi} className={`flex items-center rounded-lg transition-all ${videoTabIdx === vi ? 'bg-white shadow-sm' : ''}`}>
                            <button
                              type="button"
                              onClick={() => setVideoTabIdx(vi)}
                              className={`px-3 h-8 text-xs font-bold transition-all ${
                                videoTabIdx === vi ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              Video {vi + 1}
                            </button>
                            {vi > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = part.videos.filter((_, i) => i !== vi);
                                  update('videos', next);
                                  setVideoTabIdx(Math.min(videoTabIdx, next.length - 1));
                                }}
                                className="pr-2 text-slate-400 hover:text-rose-500 transition-colors"
                                title="Delete video"
                              >
                                <X size={12} strokeWidth={2.5} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...part.videos, blankVideo()];
                          update('videos', next);
                          setVideoTabIdx(next.length - 1);
                        }}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors flex-shrink-0"
                        title="Add video"
                      >
                        <Plus size={14} strokeWidth={2.5} />
                      </button>
                    </div>

                    {part.videos[videoTabIdx] && (() => {
                      const v = part.videos[videoTabIdx];
                      const updateVideo = (patch: Partial<DraftVideo>) => {
                        const next = part.videos.map((vv, vi) => vi === videoTabIdx ? { ...vv, ...patch } : vv);
                        update('videos', next);
                      };
                      const transcribeSource = (v.fileUrl || v.r2Url || '').trim();
                      const handleTranscribe = async () => {
                        if (!transcribeSource || transcribing) return;
                        setTranscribing(true);
                        setTranscribeError(null);
                        try {
                          const { data, error } = await supabase.functions.invoke('aura-transcribe-video', {
                            body: { url: transcribeSource },
                          });
                          if (error) throw error;
                          const transcript = typeof data?.transcript === 'string' ? data.transcript : '';
                          if (!transcript) throw new Error('No transcript returned');
                          updateVideo({ transcript });
                        } catch (err: any) {
                          setTranscribeError(err?.message ?? 'Transcription failed');
                        } finally {
                          setTranscribing(false);
                        }
                      };
                      return (
                        <div className="space-y-4">
                          <Field label="Title">
                            <input
                              value={v.title ?? ''}
                              onChange={e => updateVideo({ title: e.target.value })}
                              placeholder="Video title…"
                              className={inputBase}
                            />
                          </Field>
                          <Field label="Reference">
                            <input
                              value={v.reference ?? ''}
                              onChange={e => updateVideo({ reference: e.target.value })}
                              placeholder="Source, chapter, or citation…"
                              className={inputBase}
                            />
                          </Field>
                          <VideoFileField
                            key={`video-upload-${part.id ?? index}-${videoTabIdx}`}
                            label="Upload"
                            partId={part.id}
                            r2Url={v.fileUrl || v.r2Url || ''}
                            onR2Url={url => updateVideo({ fileUrl: url, r2Url: undefined })}
                          />
                          <Field label="URL">
                            <input
                              value={v.url ?? ''}
                              onChange={e => updateVideo({ url: e.target.value })}
                              placeholder="https://youtube.com/watch?v=..."
                              className={inputBase}
                            />
                          </Field>
                          <Field
                            label="Transcript"
                            action={
                              <button
                                type="button"
                                onClick={handleTranscribe}
                                disabled={!transcribeSource || transcribing}
                                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                                  !transcribeSource || transcribing
                                    ? 'text-slate-400 bg-slate-100 cursor-not-allowed opacity-60'
                                    : 'text-white bg-gradient-to-br from-indigo-500 to-violet-600 hover:shadow-md shadow-violet-200'
                                }`}
                                title={
                                  transcribeSource
                                    ? 'Transcribe the uploaded video with AI'
                                    : 'Upload a video file first to enable AI transcription'
                                }
                              >
                                <Sparkles size={11} strokeWidth={2.5} className={transcribing ? 'animate-pulse' : ''} />
                                {transcribing ? 'Transcribing…' : 'Generate'}
                              </button>
                            }
                          >
                            <textarea
                              value={v.transcript}
                              onChange={e => updateVideo({ transcript: e.target.value })}
                              placeholder="Paste the video transcript here, or upload a video and click Generate…"
                              rows={5}
                              className={inputBase + ' resize-y leading-relaxed'}
                            />
                            {transcribeError && (
                              <p className="mt-1.5 text-[11px] font-semibold text-rose-500">{transcribeError}</p>
                            )}
                          </Field>
                          <QuestionGroup
                            groupKey={`${gk}-v${videoTabIdx}`}
                            label="Questions"
                            questions={v.questions}
                            onChange={qs => updateVideo({ questions: qs })}
                            showExplanation
                            r2Folder="Coursework/Images/Questions"
                          />
                        </div>
                      );
                    })()}
                  </div>
                )}

                {step === 'read' && (
                  <div className="space-y-4">
                    {/* Read sub-tabs + Edit/Play toggle */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/70 gap-0.5">
                        {part.read.map((_, ri) => (
                          <div key={ri} className={`flex items-center rounded-lg transition-all ${readTabIdx === ri ? 'bg-white shadow-sm' : ''}`}>
                            <button
                              type="button"
                              onClick={() => setReadTabIdx(ri)}
                              className={`px-3 h-8 text-xs font-bold transition-all ${
                                readTabIdx === ri ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              Read {ri + 1}
                            </button>
                            {ri > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = part.read.filter((_, i) => i !== ri);
                                  update('read', next);
                                  setReadTabIdx(Math.min(readTabIdx, next.length - 1));
                                }}
                                className="pr-2 text-slate-400 hover:text-rose-500 transition-colors"
                                title="Delete read section"
                              >
                                <X size={12} strokeWidth={2.5} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...part.read, blankRead()];
                          update('read', next);
                          setReadTabIdx(next.length - 1);
                        }}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors flex-shrink-0"
                        title="Add read section"
                      >
                        <Plus size={14} strokeWidth={2.5} />
                      </button>
                    </div>

                    {/* Active read section content */}
                    {part.read[readTabIdx] && (() => {
                      const rs = part.read[readTabIdx];
                      const updateRead = (patch: Partial<DraftRead>) => {
                        const next = part.read.map((r, i) => i === readTabIdx ? { ...r, ...patch } : r);
                        update('read', next);
                      };
                      return (
                        <div className="space-y-4">
                          <Field label="Title">
                            <input
                              value={rs.title ?? ''}
                              onChange={e => updateRead({ title: e.target.value })}
                              placeholder="Image title…"
                              className={inputBase}
                            />
                          </Field>
                          <Field label="Reference">
                            <input
                              value={rs.reference ?? ''}
                              onChange={e => updateRead({ reference: e.target.value })}
                              placeholder="Source, chapter, or citation…"
                              className={inputBase}
                            />
                          </Field>
                          <VideoFileField
                            key={`read-upload-${part.id ?? index}-${readTabIdx}`}
                            label="Upload"
                            partId={part.id}
                            r2Url={rs.fileUrl}
                            onR2Url={url => updateRead({ fileUrl: url })}
                            r2Folder="Coursework/Images/Read"
                            accept="image/*"
                          />
                          <Field label="URL">
                            <input
                              value={rs.url}
                              onChange={e => updateRead({ url: e.target.value })}
                              placeholder="https://..."
                              className={inputBase}
                            />
                          </Field>
                          <Field
                            label="Annotate"
                            action={
                              <div className="flex items-center gap-2">
                                {/* Portrait / Landscape toggle */}
                                <div className="flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200/60 gap-0.5">
                                  {(['landscape', 'portrait'] as GridLayout[]).map(layout => (
                                    <button
                                      key={layout}
                                      type="button"
                                      onClick={() => updateRead({ gridLayout: layout })}
                                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all capitalize ${
                                        rs.gridLayout === layout
                                          ? 'bg-white shadow-sm text-slate-800'
                                          : 'text-slate-400 hover:text-slate-600'
                                      }`}
                                    >
                                      {layout}
                                    </button>
                                  ))}
                                </div>
                                {(rs.fileUrl || rs.url) && (
                                  <button
                                    type="button"
                                    onClick={() => annotatedEditorRef.current?.download()}
                                    title="Download snapshot with pins"
                                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-all"
                                  >
                                    <Download size={12} strokeWidth={2.5} />
                                    Snapshot
                                  </button>
                                )}
                              </div>
                            }
                          >
                            {(rs.fileUrl || rs.url) ? (
                              <AnnotatedImageEditor
                                ref={annotatedEditorRef}
                                image={rs.fileUrl || rs.url}
                                annotations={rs.annotations}
                                gridLayout={rs.gridLayout}
                                onChange={patch =>
                                  updateRead({
                                    ...(patch.annotations !== undefined ? { annotations: patch.annotations } : {}),
                                  })
                                }
                              />
                            ) : (
                              <p className="text-xs text-slate-400 italic">No url yet. Upload or enter image url.</p>
                            )}
                          </Field>
                          <QuestionGroup
                            groupKey={`${gk}-r${readTabIdx}`}
                            label="Questions"
                            questions={rs.questions}
                            onChange={qs => updateRead({ questions: qs })}
                            showExplanation
                            r2Folder="Coursework/Images/Questions"
                          />
                        </div>
                      );
                    })()}
                  </div>
                )}

                {step === 'embed' && (
                  <EmbedSectionsEditor
                    embeds={part.embed ?? [blankEmbed()]}
                    onChange={next => update('embed', next)}
                    r2Folder="Coursework/Embed/Main"
                  />
                )}

                {step === 'practice' && (
                  <SectionCard
                    tone="emerald"
                    icon={<Target size={18} strokeWidth={2.5} />}
                    title="Practice"
                    subtitle="End-of-part questions with explanations"
                  >
                    <QuestionGroup
                      groupKey={`${gk}-pr`}
                      label="Practice Questions"
                      questions={part.practiceQuestions}
                      onChange={qs => update('practiceQuestions', qs)}
                      showExplanation
                      r2Folder="Coursework/Images/Questions"
                    />
                  </SectionCard>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
};

// ---------- Main page ----------
export const ChapterEditor: React.FC = () => {
  const { subjectId, unitId, chapterId } = useParams<{subjectId: string; unitId: string; chapterId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const editorMode: 'plan' | 'learn' = location.pathname.includes('/plan/') ? 'plan' : 'learn';
  const focusPartId: string | null = searchParams.get('part');
  const importHref =
    editorMode === 'plan'
      ? `/subjects/${subjectId}/plan/${unitId}/${chapterId}/edit/import`
      : `/subjects/${subjectId}/learn/${unitId}/${chapterId}/import`;
  const [dbChapter, setDbChapter] = useState<any>(null);
  const [dbUnitTitle, setDbUnitTitle] = useState<string | null>(null);
  const [dbSubjectName, setDbSubjectName] = useState<string | null>(null);
  const [dbGrade, setDbGrade] = useState<string | null>(null);
  const [dbLoading, setDbLoading] = useState(true);
  const [lessonsLoading, setLessonsLoading] = useState(true);

  useWalkthrough(WALKTHROUGHS.chapterEditor);

  const loadChapter = useCallback(async () => {
    if (!chapterId) return;
    setDbLoading(true);
    // supabase already imported at module level
    const { data, error } = await supabase
      .from('Aura_Chapters')
      .select(`
        id, title, description, objectives, prerequisites,
        Units:Aura_Units!inner ( id, title, Subjects:Aura_Subjects!inner ( id, name, grade ) )
      `)
      .eq('id', chapterId)
      .maybeSingle();
    if (data) {
      const u = (data as any).Units;
      const s = u?.Subjects;
      setDbChapter({
        id: data.id,
        title: data.title,
        description: data.description || undefined,
        objectives: Array.isArray((data as any).objectives) ? (data as any).objectives : [],
        prerequisites: Array.isArray((data as any).prerequisites) ? (data as any).prerequisites : [],
        videoUrl: '',
        slideContent: [],
        practiceQuestions: [],
        exerciseQuestions: [],
        isLocked: false,
        sections: [],
      });
      setDbUnitTitle(u?.title ?? null);
      setDbSubjectName(s?.name ?? null);
      setDbGrade(s?.grade ?? null);
    }
    setDbLoading(false);
  }, [chapterId]);

  useEffect(() => { loadChapter(); }, [loadChapter]);

  const slow = useSlowLoad(dbLoading);

  const chapter = dbChapter;
  const subject = dbSubjectName ? { name: dbSubjectName } : null;
  const unit = dbUnitTitle ? { title: dbUnitTitle } : null;

  const { setTitlebarSlot } = useOutletContext<RouterContextType>();
  const [parts, setParts] = useState<DraftPart[]>([]);
  const [openPart, setOpenPart] = useState<number>(0);
  const pendingOverviewImportRef = useRef<{
    importedDescription: string | null;
    importedObjectives: any[];
    importedPracticeQuestions: any[];
    importMode: 'append' | 'replace';
  } | null>(null);
  const pendingReadImportRef = useRef<{
    title: string;
    reference: string;
    imageUrl: string;
    fileUrl?: string;
    gridLayout?: GridLayout;
    annotators: any[];
    questions: any[];
    importMode: 'append' | 'replace';
  } | null>(null);
  const pendingCheckpointImportRef = useRef<{
    lists: Record<string, any[]>;
    importMode: 'append' | 'replace';
  } | null>(null);
  const [saved, setSaved] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextAutoSaveRef = useRef(true); // skip the first parts emission after load
  const suppressAutoSaveRef = useRef(false); // suppress after save's own setParts call
  const [scriptPanelLesson, setScriptPanelLesson] = useState<{ id: string; title: string } | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [confirm, confirmHost] = useConfirm();
  const [chromeOpen, setChromeOpen] = useState(false);
  // Preview now happens via the Play button (guided student player), so the
  // editor is always in edit mode — no in-toolbar EDIT/PREVIEW toggle.
  const [toolbarStep, setToolbarStep] = useState<StepKey>('overview');
  const [aiPersonaOpen, setAiPersonaOpen] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [pendingPartId, setPendingPartId] = useState<string | null>(null);
  const [chapterInfo, setChapterInfo] = useState<AiChapterInfo | null>(null);

  const buildPartChapterInfo = async (lessonId: string, partTitle: string): Promise<AiChapterInfo> => {
    const base: AiChapterInfo = {
      title: dbChapter?.title ?? '',
      description: dbChapter?.description ?? '',
      objectives: Array.isArray(dbChapter?.objectives) ? dbChapter.objectives : [],
      prerequisites: Array.isArray(dbChapter?.prerequisites) ? dbChapter.prerequisites : [],
      unitTitle: dbUnitTitle ?? '',
      subjectName: dbSubjectName ?? '',
      grade: dbGrade,
      extraContent: null,
    };
    try {
      const { data } = await supabase
        .from('Aura_Lessons')
        .select('source')
        .eq('id', lessonId)
        .single();
      const sourceArr: any[] = Array.isArray(data?.source) ? data.source : [];
      if (!sourceArr.length) return base;
      // Pass in the raw topics format that ResourceAiModal expects (same as Aura_Chapters.contents)
      return {
        ...base,
        extraContent: JSON.stringify({
          topics: [{
            title: partTitle,
            data: sourceArr.map((s: any) => ({
              content: s.content ?? '',
              comment: s.comment ?? '',
              images: s.images ?? { content: [], question: [] },
            })),
          }],
        }, null, 2),
      };
    } catch {
      return base;
    }
  };

  // Merge parts that were staged by the Import Parts page
  useEffect(() => {
    // Never run in single-part mode
    if (focusPartId) return;
    const state = location.state as { importedParts?: DraftPart[]; importMode?: 'append' | 'replace' } | null;
    if (!state?.importedParts || state.importedParts.length === 0) return;
    setParts(prev => {
      const next =
        state.importMode === 'replace' ? state.importedParts! : [...prev, ...state.importedParts!];
      setOpenPart(state.importMode === 'replace' ? 0 : prev.length);
      return next;
    });
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state]);

  // Merge a staged read import (from ImportReadPage) into a part's first read
  // section. Consumes pendingReadImportRef so it applies exactly once.
  const applyReadImportToPart = useCallback((part: DraftPart): DraftPart => {
    const pending = pendingReadImportRef.current;
    if (!pending) return part;
    pendingReadImportRef.current = null;
    const { title, reference, imageUrl, fileUrl, gridLayout, annotators, questions, importMode } = pending;
    const currentSections = part.read.length > 0 ? part.read : [blankRead()];
    const target = { ...currentSections[0] };
    // Scalars (title / reference / image URL) apply whenever provided,
    // regardless of append/replace. The image URL goes into the URL box.
    if (title) target.title = title;
    if (reference) target.reference = reference;
    if (imageUrl) target.url = imageUrl;
    if (fileUrl !== undefined) target.fileUrl = fileUrl;
    if (gridLayout) target.gridLayout = gridLayout;
    target.annotations = importMode === 'replace' ? annotators : [...target.annotations, ...annotators];
    target.questions = importMode === 'replace' ? questions : [...target.questions, ...questions];
    return { ...part, read: [target, ...currentSections.slice(1)] };
  }, []);

  // Merge staged checkpoint questions (from ImportCheckpointPage) into a part's
  // video slots. Consumes pendingCheckpointImportRef so it applies exactly once.
  const applyCheckpointImportToPart = useCallback((part: DraftPart): DraftPart => {
    const pending = pendingCheckpointImportRef.current;
    if (!pending) return part;
    pendingCheckpointImportRef.current = null;
    try {
      return { ...part, videos: mergeVideoCheckpointImport(part.videos, pending.lists, pending.importMode) };
    } catch (error: any) {
      alert(`Checkpoint import not applied: ${error?.message ?? error}`);
      return part;
    }
  }, []);

  // Apply imported read data returned from ImportReadPage
  useEffect(() => {
    const state = location.state as {
      importedRead?: { title?: string; reference?: string; imageUrl?: string; fileUrl?: string; gridLayout?: GridLayout; annotators: any[]; questions: any[] };
      importMode?: 'append' | 'replace';
    } | null;
    if (!state?.importedRead) return;
    const { importedRead, importMode = 'replace' } = state;
    const { title = '', reference = '', imageUrl = '', fileUrl, gridLayout, annotators = [], questions = [] } = importedRead;

    // Defer until after the lesson DB load applies it (fetchLessons reads this
    // ref) — applying to `parts` now would race with, and be clobbered by, the
    // async fetch that populates parts on mount.
    pendingReadImportRef.current = { title, reference, imageUrl, fileUrl, gridLayout, annotators, questions, importMode };

    // Fallback: if parts are already loaded (no remount / no pending fetch),
    // apply immediately since fetchLessons won't run again.
    setParts(prev => {
      if (prev.length === 0) return prev; // fetchLessons will handle it
      return prev.map((p) => {
        const isFocused = focusPartId ? p.id === focusPartId : p === prev[openPart];
        if (!isFocused) return p;
        return applyReadImportToPart(p);
      });
    });
    navigate(
      location.pathname + (focusPartId ? `?part=${focusPartId}` : ''),
      { replace: true, state: null }
    );
  }, [location.state]);

  // Apply imported checkpoint questions returned from ImportCheckpointPage
  useEffect(() => {
    const state = location.state as {
      importedCheckpointQuestions?: { video1Questions: any[]; video2Questions: any[] };
      importedVideoCheckpointLists?: Record<string, any[]>;
      importMode?: 'append' | 'replace';
    } | null;
    if (!state?.importedCheckpointQuestions && !state?.importedVideoCheckpointLists) return;
    const { importMode = 'replace' } = state;
    const lists = state.importedVideoCheckpointLists ?? parseVideoCheckpointImport(state.importedCheckpointQuestions);

    // Defer until after the lesson DB load applies it (fetchLessons reads this
    // ref) — applying to `parts` now would race with, and be clobbered by, the
    // async fetch that populates parts on mount.
    pendingCheckpointImportRef.current = { lists, importMode };

    // Fallback: if parts are already loaded (no remount / no pending fetch),
    // apply immediately since fetchLessons won't run again.
    setParts(prev => {
      if (prev.length === 0) return prev; // fetchLessons will handle it
      return prev.map((p, i) => {
        const isFocused = focusPartId ? p.id === focusPartId : i === openPart;
        if (!isFocused) return p;
        return applyCheckpointImportToPart(p);
      });
    });
    navigate(
      location.pathname + (focusPartId ? `?part=${focusPartId}` : ''),
      { replace: true, state: null }
    );
  }, [location.state]);

  // Capture overview import data into a ref so fetchLessons can apply it atomically after loading
  useEffect(() => {
    const state = location.state as {
      importedDescription?: string | null;
      importedObjectives?: any[];
      importedPracticeQuestions?: any[];
      importMode?: 'append' | 'replace';
    } | null;
    if (!state || (!state.importedDescription && !state.importedObjectives?.length && !state.importedPracticeQuestions?.length)) return;
    pendingOverviewImportRef.current = {
      importedDescription: state.importedDescription ?? null,
      importedObjectives: state.importedObjectives ?? [],
      importedPracticeQuestions: state.importedPracticeQuestions ?? [],
      importMode: state.importMode ?? 'replace',
    };
    navigate(location.pathname + (focusPartId ? `?part=${focusPartId}` : ''), { replace: true, state: null });
  }, [location.state]);

  // Load existing parts from Lessons table
  const fetchLessons = useCallback(async () => {
    if (!chapterId) return;
    setLessonsLoading(true);
    const mapLesson = (l: any, segs: Segment[] = []): DraftPart => {
      const c = parseLessonContents(l.contents);
      // Segments (Aura_Segments, outline-owned) in the old Objectives_SourceData shape.
      const rawObjs: any[] = toLegacySource(segs);

      // Helper: convert stored annotation (position string) → runtime Annotation (x, y)
      const loadAnnotation = (a: any, ai: number, layout: GridLayout = 'landscape'): Annotation => {
        // Standard: annotations are ALWAYS stored as a "Col N × Row N" position
        // string. No x/y fallback.
        const { cols, rows } = gridDims(layout);
        const { x, y } = parsePosition(typeof a?.position === 'string' ? a.position : '', cols, rows);
        return { ...lessonIdOf(a), x, y, label: String(a?.index_id ?? a?.index ?? ai + 1), title: a?.title ?? '', comment: a?.comment ?? '' };
      };

      // Build videos — new format first, fall back to old flat fields
      let videos: DraftVideo[];
      if (Array.isArray(c.videos) && c.videos.length > 0) {
        videos = c.videos.map((v: any) => ({
          ...lessonIdOf(v),
          fileUrl: v.fileUrl || v.r2Url || '',
          title: v.title ?? '',
          reference: v.reference ?? '',
          url: v.url ?? '',
          transcript: typeof v.transcript === 'string' ? v.transcript : '',
          questions: Array.isArray(v.questions) ? v.questions : [],
        }));
        if (videos.length === 0) videos.push(blankVideo());
      } else {
        videos = [
          { fileUrl: c.video1FileUrl ?? '', url: c.video1Url ?? '', transcript: '', questions: c.video1Questions ?? [] },
          { fileUrl: c.video2FileUrl ?? '', url: c.video2Url ?? '', transcript: '', questions: c.video2Questions ?? [] },
        ];
      }

      // Build read — new format first, fall back to old readSections/readImage
      let read: DraftRead[];
      const readSource: any[] = Array.isArray(c.read) && c.read.length > 0
        ? c.read
        : Array.isArray(c.readSections) && c.readSections.length > 0
          ? c.readSections
          : [];
      if (readSource.length > 0) {
        read = readSource.map((r: any) => {
          const layout: GridLayout = r.gridLayout === 'portrait' ? 'portrait' : 'landscape';
          return {
            ...lessonIdOf(r),
            title: r.title ?? '',
            reference: r.reference ?? '',
            fileUrl: r.fileUrl ?? '',
            url: r.url ?? '',
            annotations: Array.isArray(r.annotations) ? r.annotations.map((a: any, ai: number) => loadAnnotation(a, ai, layout)) : [],
            questions: Array.isArray(r.questions) ? r.questions : [],
            gridLayout: layout,
          };
        });
      } else if (c.readImage) {
        read = [{ fileUrl: '', url: c.readImage, annotations: (c.readAnnotations ?? []).map((a: any, ai: number) => loadAnnotation(a, ai)), questions: [], gridLayout: 'landscape' }];
      } else {
        read = [blankRead()];
      }

      return {
        id: l.id,
        title: l.part_title || '',
        description: l.description || '',
        objectives: rawObjs.map((o: any, i: number): DraftObjective => ({
          segmentId: o.segmentId,
          index: o.index ?? i,
          title: o.title ?? '',
          content: o.content ?? '',
          comment: o.comment ?? '',
          images: {
            content: Array.isArray(o.images?.content) ? o.images.content : [],
            question: Array.isArray(o.images?.question) ? o.images.question : [],
          },
        })),
        maxDurationMins: l.max_duration_minutes ?? 0,
        videos,
        read,
        embed: Array.isArray(c.embed) && c.embed.length > 0
          ? c.embed.map((e: any) => ({
              ...lessonIdOf(e),
              title: e.title ?? '',
              reference: e.reference ?? '',
              fileUrl: e.fileUrl ?? '',
              url: e.url ?? '',
            }))
          : [blankEmbed()],
        practiceQuestions: c.practiceQuestions ?? [],
      };
    };
    if (focusPartId) {
      // Single-part mode: only load the specific lesson
      const { data, error } = await supabase
        .from('Aura_Lessons')
        .select('id, part_title, description, max_duration_minutes, contents, order_index')
        .eq('id', focusPartId)
        .single();
      if (!error && data) {
        let lesson = mapLesson(data, await fetchSegments(data.id));
        const pending = pendingOverviewImportRef.current;
        if (pending) {
          pendingOverviewImportRef.current = null;
          const { importedDescription, importedObjectives, importedPracticeQuestions, importMode } = pending;
          const nextDescription = importedDescription != null
            ? (importMode === 'replace' ? importedDescription : (lesson.description ? lesson.description + '\n\n' + importedDescription : importedDescription))
            : lesson.description;
          // Segments are outline-owned (Engine → Outline), so imported segments are not applied here.
          void importedObjectives;
          const nextObjectives = lesson.objectives;
          const nextPractice = importMode === 'replace'
            ? importedPracticeQuestions
            : [...lesson.practiceQuestions, ...importedPracticeQuestions];
          lesson = { ...lesson, description: nextDescription, objectives: nextObjectives, practiceQuestions: nextPractice };
        }
        lesson = applyReadImportToPart(lesson);
        lesson = applyCheckpointImportToPart(lesson);
        skipNextAutoSaveRef.current = true;
        setParts([lesson]);
      }
    } else {
      const { data, error } = await supabase
        .from('Aura_Lessons')
        .select('id, part_title, description, max_duration_minutes, contents, order_index')
        .eq('chapter_id', chapterId)
        .is('archived_at', null)
        .order('order_index', { ascending: true });
      if (!error && data) {
        const segsByPart = await fetchSegmentsByPart(data.map((l: any) => l.id));
        skipNextAutoSaveRef.current = true;
        const mapped = data.map((l: any) => mapLesson(l, segsByPart.get(l.id) ?? []));
        // Apply a pending read import to the first part (read imports return via
        // ?part=, so this branch is a safety net for the whole-chapter view).
        if (pendingReadImportRef.current && mapped.length > 0) {
          mapped[0] = applyReadImportToPart(mapped[0]);
        }
        if (pendingCheckpointImportRef.current && mapped.length > 0) {
          mapped[0] = applyCheckpointImportToPart(mapped[0]);
        }
        setParts(mapped);
        if (data.length > 0) setOpenPart(0);
      }
    }
    setLessonsLoading(false);
  }, [chapterId, focusPartId, applyReadImportToPart, applyCheckpointImportToPart]);

  useEffect(() => {
    if (!chapterId) return;
    // If we're arriving from the import page with staged parts, skip the fetch
    const incoming = location.state as { importedParts?: DraftPart[] } | null;
    if (incoming?.importedParts && incoming.importedParts.length > 0) { setLessonsLoading(false); return; }
    fetchLessons();
  }, [chapterId, fetchLessons]);

  // Realtime: auto-refresh when the relevant Aura_Lessons rows change
  useEffect(() => {
    if (!chapterId) return;
    const filter = focusPartId
      ? `id=eq.${focusPartId}`
      : `chapter_id=eq.${chapterId}`;
    const channel = supabase
      .channel(`lessons_${focusPartId ?? chapterId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'Aura_Lessons', filter },
        () => { fetchLessons(); },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [chapterId, focusPartId, fetchLessons]);

  // Autosave — debounced 2.5 s after any parts change, skips initial load and post-save ID updates
  useEffect(() => {
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }
    if (suppressAutoSaveRef.current) {
      suppressAutoSaveRef.current = false;
      return;
    }
    if (!chapterId || parts.length === 0) return;

    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => { void handleSave(); }, 2500);

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [parts]); // eslint-disable-line react-hooks/exhaustive-deps

  // Manually re-sync lessons from chapter contents by clearing lessons_hash,
  // which forces the DB trigger to re-run on the next update touch.
  const syncFromChapter = useCallback(async () => {
    if (!chapterId || syncing) return;
    setSyncing(true);
    // Clear lessons_hash so the trigger re-processes contents on the next write
    await supabase
      .from('Aura_Chapters')
      .update({ lessons_hash: null, updated_at: new Date().toISOString() })
      .eq('id', chapterId);
    // Give the trigger a moment to fire, then re-fetch
    await new Promise(r => setTimeout(r, 800));
    await fetchLessons();
    setSyncing(false);
  }, [chapterId, syncing, fetchLessons]);

  useEffect(() => {
    if (!setTitlebarSlot) return;
    setTitlebarSlot(
      <button
        data-chrome-toggle
        onClick={() => setChromeOpen(v => !v)}
        aria-label="Chapter details"
        className={`relative ml-auto w-10 h-10 flex items-center justify-center rounded-full transition-colors ${
          chromeOpen
            ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200'
            : 'text-slate-500 hover:text-indigo-600 hover:bg-indigo-50'
        }`}
      >
        <HelpCircleIcon size={20} strokeWidth={2.25} />
      </button>,
    );
    return () => setTitlebarSlot(null);
  }, [setTitlebarSlot, chromeOpen]);

  useEffect(() => {
    if (!chromeOpen) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      if (t.closest('[data-chrome-toggle]') || t.closest('[data-chrome-panel]')) return;
      setChromeOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [chromeOpen]);

  const handleSave = async () => {
    const stableParts = withLessonDraftIds(parts);
    suppressAutoSaveRef.current = true;
    setParts(stableParts);
    // Mirror to in-memory mock for legacy code paths
    chapter.sections = parts.map((p, i) => draftToSection(chapter.id, p, i));
    const allQs = chapter.sections.flatMap(s => s.steps?.flatMap(st => (st as any).questions ?? []) ?? []);
    chapter.practiceQuestions = allQs;
    chapter.exerciseQuestions = allQs;
    const firstVideo = parts
      .map(p => (p.videos[0]?.fileUrl || p.videos[0]?.r2Url || p.videos[0]?.url || '').trim())
      .find(Boolean);
    if (firstVideo) chapter.videoUrl = firstVideo;

    // Persist to Supabase Lessons
    if (chapterId) {
      try {
        // supabase already imported at module level

        const rows = stableParts.map((p, i) => ({
          id: p.id ?? crypto.randomUUID(),
          chapter_id: chapterId,
          part_title: p.title,
          description: p.description || null,
          max_duration_minutes: p.maxDurationMins ?? 0,
          // Standard shape (lessonSchema): ids kept from the editor, index_id by position, stored as JSON.
          contents: toStrictLesson({
            videos: (p.videos ?? [blankVideo()]).map((v, vi) => ({
              ...lessonIdOf(v),
              index_id: vi + 1,
              title: v.title ?? '',
              reference: v.reference ?? '',
              fileUrl: v.fileUrl || v.r2Url || '',
              url: v.url ?? '',
              transcript: v.transcript ?? '',
              questions: v.questions ?? [],
            })),
            read: (p.read ?? [blankRead()]).map((r, ri) => {
              const { cols, rows } = gridDims(r.gridLayout ?? 'landscape');
              return {
                ...lessonIdOf(r),
                index_id: ri + 1,
                title: r.title ?? '',
                reference: r.reference ?? '',
                fileUrl: r.fileUrl ?? '',
                url: r.url ?? '',
                gridLayout: r.gridLayout ?? 'landscape',
                gridReference: `Col ${cols} × Row ${rows}`,
                annotations: (r.annotations ?? []).map((a, ai) => ({
                  ...lessonIdOf(a),
                  index_id: ai + 1,
                  title: a.title ?? '',
                  position: gridPositionLabel(a.x, a.y, cols, rows),
                  comment: a.comment ?? '',
                })),
                questions: r.questions ?? [],
              };
            }),
            embed: (p.embed ?? []).map((e, ei) => ({
              ...lessonIdOf(e),
              index_id: ei + 1,
              title: e.title ?? '',
              reference: e.reference ?? '',
              fileUrl: e.fileUrl ?? '',
              url: e.url ?? '',
            })),
            practiceQuestions: p.practiceQuestions ?? [],
          }),
          order_index: i,
        }));

        // Delete any existing rows no longer in the editor (full-chapter mode only —
        // in single-part mode parts[] holds only one entry so we must not delete siblings)
        if (!focusPartId) {
          const { data: existing, error: fetchErr } = await supabase
            .from('Aura_Lessons')
            .select('id')
            .eq('chapter_id', chapterId)
            .is('archived_at', null);
          if (fetchErr) throw fetchErr;
          const keepIds = new Set(rows.map(r => r.id));
          const toDelete = (existing || []).map(r => r.id).filter((id: string) => !keepIds.has(id));
          if (toDelete.length > 0) {
            const { error: delErr } = await supabase
              .from('Aura_Lessons')
              .delete()
              .in('id', toDelete);
            if (delErr) throw delErr;
          }
        }

        if (rows.length > 0) {
          const { error: upErr } = await supabase
            .from('Aura_Lessons')
            .upsert(rows, { onConflict: 'id' });
          if (upErr) throw upErr;
        }

        // Ensure Published_Lessons exists
        const { data: pl } = await supabase
          .from('Published_Lessons')
          .select('id')
          .eq('chapter_id', chapterId)
          .maybeSingle();
        if (!pl) {
          await supabase
            .from('Published_Lessons')
            .insert({ chapter_id: chapterId, status: 'Draft' });
        }

        // Reflect saved part_ids back into local state so subsequent saves stay stable
        suppressAutoSaveRef.current = true;
        setParts(prev => prev.map((p, i) => ({ ...p, id: rows[i]?.id ?? p.id })));
      } catch (err: any) {
        console.error('[ChapterEditor] handleSave error:', err?.message ?? err);
        alert(`Failed to save: ${err?.message ?? 'Unknown error'}`);
        return;
      }
    }

    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const totalQuestions = parts.reduce(
    (acc, p) => acc + p.videos.reduce((s, v) => s + v.questions.length, 0) + p.practiceQuestions.length,
    0,
  );
  const totalVideos = parts.reduce((acc, p) => acc + p.videos.filter(v => v.url).length, 0);
  const totalReads = parts.reduce((acc, p) => acc + p.read.filter(rs => rs.url).length, 0);
  const totalDurationMins = parts.reduce((acc, p) => acc + (p.maxDurationMins || 0), 0);
  const formatDuration = (m: number) => {
    if (m <= 0) return '0m';
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return h > 0 ? `${h}h ${rem}m` : `${rem}m`;
  };

  const addPart = () => {
    setParts(prev => {
      const next = [...prev, blankPart()];
      setOpenPart(next.length - 1);
      return next;
    });
  };

  const stats = [
    { label: 'Parts', value: String(parts.length), icon: <Layers size={13} strokeWidth={2.5} />, tone: 'text-violet-600 bg-violet-50' },
    { label: 'Videos', value: String(totalVideos), icon: <Video size={13} strokeWidth={2.5} />, tone: 'text-indigo-600 bg-indigo-50' },
    { label: 'Reads', value: String(totalReads), icon: <MapPin size={13} strokeWidth={2.5} />, tone: 'text-amber-600 bg-amber-50' },
    { label: 'Questions', value: String(totalQuestions), icon: <Target size={13} strokeWidth={2.5} />, tone: 'text-emerald-600 bg-emerald-50' },
  ];

  if (dbLoading && slow) return <SlowLoadFallback onRetry={loadChapter} />;
  if (!dbLoading && !chapter) return <div className="p-8 text-center">Chapter not found</div>;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50/80 via-white to-white">
      <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 md:py-8 pb-32 md:pb-24">

        {/* Chapter Details Panel (toggleable) */}
        <AnimatePresence initial={false}>
          {chromeOpen && chapter && (
            <motion.div
              key="chrome"
              data-chrome-panel
              initial={{ opacity: 0, height: 0, marginBottom: 0 }}
              animate={{ opacity: 1, height: 'auto', marginBottom: 24 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              transition={{ duration: 0.25 }}
              className="overflow-hidden"
            >
              <div className="relative bg-white rounded-[2rem] border border-slate-200/70 shadow-lg shadow-slate-200/30 overflow-hidden">
                <div className="p-6 md:p-8">
                  {/* Header row */}
                  <div className="flex items-start gap-5">
                    <div className="relative w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-indigo-200 flex-shrink-0">
                      <span className="text-2xl md:text-3xl font-black">{chapter.title.charAt(0)}</span>
                      <span className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-gradient-to-br from-violet-500 to-indigo-500 text-white flex items-center justify-center border-[3px] border-white shadow-sm">
                        <Pencil size={10} strokeWidth={3} />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wider">
                          {subject?.name}
                        </span>
                        <span className="text-slate-300 text-[10px]">•</span>
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider truncate">
                          {unit?.title}
                        </span>
                      </div>
                      <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
                        {chapter.title}
                      </h1>
                      {chapter.description && (
                        <p className="text-sm text-slate-600 mt-2 leading-relaxed">{chapter.description}</p>
                      )}
                    </div>
                  </div>

                  {/* Objectives + Prerequisites */}
                  {((chapter.objectives && chapter.objectives.length > 0) ||
                    (chapter.prerequisites && chapter.prerequisites.length > 0)) && (
                    <div className="mt-6 pt-6 border-t border-slate-100 divide-y divide-slate-100">
                      {chapter.objectives && chapter.objectives.length > 0 && (
                        <div className="w-full flex flex-col md:flex-row md:items-start gap-3 md:gap-5 py-4 first:pt-0">
                          <div className="flex items-center gap-2.5 flex-shrink-0 md:w-48 md:pt-1">
                            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-indigo-600 text-white flex items-center justify-center shadow-sm">
                              <Target size={13} strokeWidth={2.75} />
                            </span>
                            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-indigo-600">
                              Learning Goals
                            </p>
                          </div>
                          <ul className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                            {chapter.objectives.map((o, i) => (
                              <li key={i} className="flex items-start gap-2 text-sm text-slate-700 leading-snug">
                                <span className="flex items-center justify-center w-4 h-4 rounded-md bg-indigo-100 text-indigo-600 mt-0.5 flex-shrink-0">
                                  <Check size={11} strokeWidth={3} />
                                </span>
                                <span>{o}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {chapter.prerequisites && chapter.prerequisites.length > 0 && (
                        <div className="w-full flex flex-col md:flex-row md:items-start gap-3 md:gap-5 py-4 last:pb-0">
                          <div className="flex items-center gap-2.5 flex-shrink-0 md:w-48 md:pt-1">
                            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-500 to-violet-600 text-white flex items-center justify-center shadow-sm">
                              <Sparkles size={13} strokeWidth={2.75} />
                            </span>
                            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-violet-600">
                              Prerequisites
                            </p>
                          </div>
                          <ul className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                            {chapter.prerequisites.map((o, i) => (
                              <li key={i} className="flex items-start gap-2.5 text-sm text-slate-700 leading-snug">
                                <span className="w-1.5 h-1.5 rounded-full bg-violet-500 mt-2 flex-shrink-0" />
                                <span>{o}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Sticky action toolbar */}
        <div className="sticky top-3 z-30 mb-6" data-tour="author-toolbar">
          <div className="bg-white/85 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-200/40 p-2 flex items-center gap-2">
            {/* Left: tabs (single-part) or stats (multi-part) */}
            {focusPartId ? (
              <div className="flex items-center flex-1 min-w-0 overflow-x-auto">
                {([
                  { key: 'overview' as StepKey, label: 'Overview', icon: <BookOpen size={14} strokeWidth={2.5} />, accent: 'text-violet-600', activeBg: 'bg-violet-50', activeBorder: 'border-violet-500', activeText: 'text-violet-700' },
                  { key: 'v1'       as StepKey, label: 'Video',    icon: <Video   size={14} strokeWidth={2.5} />, accent: 'text-indigo-600', activeBg: 'bg-indigo-50', activeBorder: 'border-indigo-500', activeText: 'text-indigo-700' },
                  { key: 'read'     as StepKey, label: 'Read',     icon: <MapPin  size={14} strokeWidth={2.5} />, accent: 'text-amber-600',  activeBg: 'bg-amber-50',  activeBorder: 'border-amber-500',  activeText: 'text-amber-700'  },
                  { key: 'embed'    as StepKey, label: 'Embed',    icon: <Globe   size={14} strokeWidth={2.5} />, accent: 'text-violet-500', activeBg: 'bg-violet-50', activeBorder: 'border-violet-400', activeText: 'text-violet-700' },
                ] as const).map(tab => {
                  const active = toolbarStep === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setToolbarStep(tab.key)}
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
            ) : (
              <div className="hidden sm:flex items-center gap-1 flex-1 min-w-0 overflow-x-auto">
                {stats.map(s => (
                  <div
                    key={s.label}
                    className={`flex items-center gap-2 px-3 h-10 rounded-xl bg-slate-50/80 border border-slate-100 flex-shrink-0 relative overflow-hidden ${dbLoading ? 'text-transparent' : ''}`}
                  >
                    {dbLoading && (
                      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/80 to-transparent pointer-events-none" />
                    )}
                    <span className={`w-6 h-6 rounded-lg flex items-center justify-center ${dbLoading ? 'bg-slate-200/70' : s.tone}`}>
                      {!dbLoading && s.icon}
                    </span>
                    <span className={`text-sm font-black ${dbLoading ? 'bg-slate-200/70 rounded-full h-3 w-4 inline-block' : 'text-slate-900'}`}>
                      {!dbLoading && s.value}
                    </span>
                    <span className={`text-[10px] uppercase font-bold tracking-wider ${dbLoading ? 'bg-slate-200/70 rounded-full h-2.5 w-14' : 'text-slate-400'}`}>
                      {!dbLoading && s.label}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Duration input — single-part mode only */}
            {focusPartId && parts[0] && (
              <div className="flex items-center gap-1.5 px-3 h-10 rounded-xl bg-slate-50 border border-slate-200/80 flex-shrink-0">
                <Clock size={13} strokeWidth={2.5} className="text-slate-400 flex-shrink-0" />
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={parts[0].maxDurationMins || ''}
                  onChange={e => {
                    const n = e.target.value === '' ? 0 : Math.max(0, Math.floor(Number(e.target.value)));
                    setParts(prev => prev.map((p, i) => i === 0 ? { ...p, maxDurationMins: Number.isFinite(n) ? n : 0 } : p));
                  }}
                  placeholder="0"
                  className="w-10 bg-transparent text-sm font-bold text-slate-800 outline-none text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  title="Max duration (minutes)"
                />
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">min</span>
              </div>
            )}

            {/* Right-side controls — always on the same row */}
            <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
              {/* Script button (single-part mode only) */}
              {focusPartId && (
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={() => {
                    const p = parts[0];
                    if (p?.id) setScriptPanelLesson({ id: p.id, title: p.title || 'Part 1' });
                  }}
                  aria-label="View and generate teaching scripts"
                  title="Teaching scripts"
                  className="flex items-center justify-center w-10 h-10 rounded-xl text-indigo-600 bg-indigo-50 hover:bg-indigo-100 border border-indigo-100 transition-all"
                >
                  <Scroll size={17} strokeWidth={2.5} />
                </motion.button>
              )}

              {/* Segments button (single-part mode only) */}
              {focusPartId && (
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={() => {
                    const base = editorMode === 'plan'
                      ? `/subjects/${subjectId}/plan/${unitId}/${chapterId}/edit/objectives`
                      : `/subjects/${subjectId}/learn/${unitId}/${chapterId}/objectives`;
                    navigate(base + `?part=${focusPartId}`);
                  }}
                  aria-label="Segments"
                  title="Segments"
                  className="flex items-center justify-center w-10 h-10 rounded-xl text-violet-600 bg-violet-50 hover:bg-violet-100 border border-violet-100 transition-all"
                >
                  <BadgeCheck size={17} strokeWidth={2.5} />
                </motion.button>
              )}

            {/* Play — open the guided student player. In single-part (focused)
                mode, preview just the part the teacher is editing. */}
            {subjectId && unitId && chapterId && (
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() =>
                  navigate(
                    `/subjects/${subjectId}/study/${unitId}/${chapterId}` +
                      (focusPartId ? `?part=${focusPartId}` : ''),
                  )
                }
                aria-label={focusPartId ? 'Play this part' : 'Play lesson'}
                title={focusPartId ? 'Play this part' : 'Play lesson'}
                className="flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md shadow-emerald-200 bg-gradient-to-br from-emerald-500 to-green-600 hover:shadow-lg transition-all flex-shrink-0"
              >
                <Play size={17} strokeWidth={2.5} fill="currentColor" />
              </motion.button>
            )}

            {/* Share — copy a shareable link to the guided student player. */}
            {subjectId && unitId && chapterId && (
              <motion.button
                whileTap={{ scale: 0.95 }}
                title={focusPartId ? 'Copy shareable link to this part' : 'Copy shareable lesson link'}
                aria-label="Copy shareable link"
                onClick={async () => {
                  const url =
                    `https://auraoce.figma.site/preview/lesson/${subjectId}/${unitId}/${chapterId}` +
                    (focusPartId ? `?part=${focusPartId}` : '');
                  try { await navigator.clipboard.writeText(url); } catch { window.open(url, '_blank'); return; }
                  setShareCopied(true);
                  setTimeout(() => setShareCopied(false), 2500);
                }}
                className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-white text-slate-600 border border-slate-200 hover:border-indigo-300 hover:text-indigo-600 shadow-sm transition-all flex-shrink-0"
              >
                <AnimatePresence mode="wait">
                  {shareCopied ? (
                    <motion.span key="check" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                      <Check size={16} className="text-emerald-500" strokeWidth={2.5} />
                    </motion.span>
                  ) : (
                    <motion.span key="link" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                      <LinkIcon size={16} strokeWidth={2.5} />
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
            )}

            {/* Import Parts */}
            {!focusPartId && (
              <motion.button
                data-tour="author-import"
                whileTap={{ scale: 0.95 }}
                onClick={() => navigate(importHref)}
                aria-label="Import Parts from JSON"
                title="Import Parts from JSON"
                className="flex items-center justify-center w-10 h-10 rounded-xl text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-all flex-shrink-0"
              >
                <FileJson size={17} strokeWidth={2.5} />
              </motion.button>
            )}

            {/* Add Part */}
            {!focusPartId && (
              <motion.button
                data-tour="author-add"
                whileTap={{ scale: 0.95 }}
                onClick={addPart}
                aria-label="Add Part"
                title="Add Part"
                className="flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md shadow-indigo-200 bg-gradient-to-br from-indigo-600 to-violet-600 hover:shadow-lg transition-all flex-shrink-0"
              >
                <Plus size={17} strokeWidth={3} />
              </motion.button>
            )}

            {/* Save — kept last on the toolbar */}
            <motion.button
              data-tour="author-save"
              whileTap={{ scale: 0.95 }}
              onClick={handleSave}
              aria-label={saved ? 'Saved' : 'Save Chapter'}
              title={saved ? 'Saved' : 'Save Chapter'}
              className={`flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md transition-all flex-shrink-0 ${
                saved
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-200'
                  : 'bg-gradient-to-br from-slate-800 to-slate-950 shadow-slate-300 hover:shadow-lg'
              }`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {saved ? (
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
            </div>{/* end right-side controls */}

          </div>

          {/* Mobile stats toolbar (second row) */}
          <div className="sm:hidden mt-2 bg-white/85 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-200/40 p-2 flex items-center gap-1 overflow-x-auto">
            {stats.map(s => (
              <div key={s.label} className="flex items-center gap-2 px-3 h-10 rounded-xl bg-slate-50/80 border border-slate-100 flex-1 min-w-0 justify-center relative overflow-hidden">
                {dbLoading && (
                  <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/80 to-transparent pointer-events-none" />
                )}
                <span className={`w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 ${dbLoading ? 'bg-slate-200/70' : s.tone}`}>{!dbLoading && s.icon}</span>
                <span className={`text-sm font-black ${dbLoading ? 'bg-slate-200/70 rounded-full h-3 w-4 inline-block' : 'text-slate-900'}`}>{!dbLoading && s.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Parts list */}
        <div className="space-y-3" data-tour="author-content">
          {(dbLoading || lessonsLoading) && Array.from({ length: focusPartId ? 1 : 4 }).map((_, i) => <SkeletonPartCard key={`sk-${i}`} />)}
          {!(dbLoading || lessonsLoading) && parts
            .map((part, pi) => ({ part, pi }))
            .filter(({ part }) => !focusPartId || part.id === focusPartId)
            .map(({ part, pi }) => (
              <PartEditor
                key={part.id ?? pi}
                index={pi}
                part={part}
                open={focusPartId ? true : openPart === pi}
                onToggle={() => { if (!focusPartId) setOpenPart(openPart === pi ? -1 : pi); }}
                onChange={updated => {
                  const next = [...parts];
                  next[pi] = updated;
                  setParts(next);
                }}
                onRemove={() => {
                  setParts(prev => prev.filter((_, idx) => idx !== pi));
                  if (openPart >= parts.length - 1) setOpenPart(0);
                }}
                onGenerate={async () => {
                  if (!part.id) return;
                  setPendingPartId(part.id);
                  setAiPersonaOpen(true);
                  const info = await buildPartChapterInfo(part.id, part.title);
                  setChapterInfo(info);
                }}
                onOpenScript={() => {
                  if (!part.id) return;
                  setScriptPanelLesson({ id: part.id, title: part.title || `Part ${pi + 1}` });
                }}
                externalStep={focusPartId ? toolbarStep : undefined}
                onStepChange={focusPartId ? setToolbarStep : undefined}
              />
            ),
          )}
          {!(dbLoading || lessonsLoading) && parts.length === 0 && (
            <div className="relative text-center py-20 rounded-[2rem] border-2 border-dashed border-slate-200 bg-gradient-to-b from-white to-slate-50 overflow-hidden">
              <div className="absolute inset-0 opacity-50 [background-image:radial-gradient(circle_at_center,theme(colors.slate.200)_0.5px,transparent_1px)] [background-size:20px_20px] pointer-events-none" />
              <div className="relative">
                <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center mx-auto mb-4 shadow-xl shadow-indigo-200">
                  <Layers size={32} strokeWidth={2} />
                </div>
                <p className="font-extrabold text-slate-800 text-lg">Start building this chapter</p>
                <p className="text-sm text-slate-500 mt-1.5 mb-5 max-w-xs mx-auto">
                  Each part can contain videos, an annotated reading, and practice questions.
                </p>
                {(
                  <button
                    onClick={addPart}
                    className="inline-flex items-center gap-2 h-11 px-6 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white text-sm font-bold shadow-lg shadow-indigo-200 hover:shadow-xl active:scale-95 transition-all"
                  >
                    <Plus size={15} strokeWidth={3} /> Add First Part
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {confirmHost}
      {/* Script panel */}
      <AnimatePresence>
        {scriptPanelLesson && (
          <ScriptPanel
            key={scriptPanelLesson.id}
            lessonId={scriptPanelLesson.id}
            lessonTitle={scriptPanelLesson.title}
            onClose={() => setScriptPanelLesson(null)}
            persona={null}
            nationality=""
          />
        )}
      </AnimatePresence>


      <ResourceAiModal
        open={aiPersonaOpen}
        onClose={() => setAiPersonaOpen(false)}
        generating={aiGenerating}
        chapterInfo={chapterInfo}
        onGenerate={async (persona, nationality) => {
          if (!pendingPartId) return;
          setAiPersonaOpen(false);
          const approved = await confirm({
            title: 'Generate Lesson description and video checkpoints?',
            message: 'This replaces the Lesson description and checkpoint questions for every saved video with a transcript. Each video uses its own transcript. Videos without transcripts and other Lesson content remain unchanged; no new videos are created.',
            confirmLabel: 'Generate', tone: 'violet',
          });
          if (!approved) { setPendingPartId(null); return; }
          setAiGenerating(true);
          try {
            const { data, error } = await supabase.functions.invoke('aura-generate-lesson-content', {
              body: { lesson_id: pendingPartId, persona_id: persona.id, nationality },
            });
            if (error || data?.error) throw new Error(data?.error || error?.message || 'Lesson generation failed.');
            const failed = data?.results?.find((result: any) => !result.ok);
            if (failed) throw new Error(failed.error || 'Lesson generation failed.');
            await fetchLessons();
          } catch (error: any) {
            alert(`Lesson generation failed: ${error?.message ?? error}`);
          } finally {
            setAiGenerating(false);
            setPendingPartId(null);
          }
        }}
      />
    </div>
  );
};
