import React, { useRef, useState } from 'react';
import { MapPin, Trash2, Download, Upload, RefreshCw, Plus, X } from 'lucide-react';
import { uploadToR2 } from '../../utils/r2Upload';
import { Annotation } from '../types';
import {
  DraftQuestion,
  QuestionGroup,
  IconButton,
  inputSm,
} from './QuestionComponents';

// ─── Types & helpers (identical to the parent ChapterEditor read machinery) ────

export type GridLayout = 'landscape' | 'portrait';

export type DraftRead = {
  fileUrl: string;
  url: string;
  annotations: Annotation[];
  questions: DraftQuestion[];
  gridLayout: GridLayout;
  reference?: string;
  title?: string;
};

export const blankRead = (): DraftRead => ({ fileUrl: '', url: '', annotations: [], questions: [], gridLayout: 'landscape' });
export const gridDims = (layout: GridLayout) => layout === 'portrait' ? { cols: 28, rows: 40 } : { cols: 40, rows: 28 };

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

export const gridPositionLabel = (x: number, y: number, cols: number, rows: number): string => {
  const col = Math.round((x - GRID_PAD) / (100 - 2 * GRID_PAD) * (cols - 1)) + 1;
  const row = Math.round((y - GRID_PAD) / (100 - 2 * GRID_PAD) * (rows - 1)) + 1;
  return `Col ${Math.max(1, Math.min(cols, col))} × Row ${Math.max(1, Math.min(rows, row))}`;
};

// ─── Field & input (identical to parent) ───────────────────────────────────────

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

// ─── Annotated image editor (identical to parent) ──────────────────────────────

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
AnnotatedImageEditor.displayName = 'AnnotatedImageEditor';

// ─── File upload field (Cloudflare R2) ────────────────────────────────────────

const ImageFileField: React.FC<{
  label: string;
  partId?: string;
  fileUrl: string;
  onFileUrl: (url: string) => void;
  r2Folder?: string;
}> = ({ label, partId, fileUrl, onFileUrl, r2Folder = 'Coursework/Images/Read' }) => {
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
      onFileUrl(publicUrl);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <Field label={label}>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      <div className={`${inputBase} flex items-center gap-2 cursor-default`}>
        <span className={`flex-1 text-sm truncate ${fileUrl ? 'text-slate-700' : 'text-slate-400'}`}>
          {uploading ? 'Uploading…' : fileUrl || 'No file uploaded yet'}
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
          {uploading ? 'Uploading…' : fileUrl ? 'Replace' : 'Choose'}
        </button>
      </div>
      {uploadError && <p className="mt-1 text-xs text-rose-500">{uploadError}</p>}
    </Field>
  );
};

// ─── Read sections editor (sub-tabs + active section content) ───────────────────
// This is the exact same UI as the "Read" step in ChapterEditor.

export const ReadSectionsEditor: React.FC<{
  read: DraftRead[];
  onChange: (read: DraftRead[]) => void;
  groupKeyPrefix: string;
  partId?: string;
  /** Label used for the sub-tabs (e.g. "Read" or "Image"). */
  label?: string;
  /** Whether to show the per-section Questions group (default true). */
  showQuestions?: boolean;
  /** R2 folder prefix for image uploads. Defaults to Coursework/Images/Read. */
  r2Folder?: string;
}> = ({ read, onChange, groupKeyPrefix, partId, label = 'Read', showQuestions = true, r2Folder }) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const annotatedEditorRef = useRef<AnnotatedImageEditorHandle>(null);
  const idx = Math.min(activeIdx, read.length - 1);

  return (
    <div className="space-y-4">
      {/* Sub-tabs + add */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/70 gap-0.5">
          {read.map((_, ri) => (
            <div key={ri} className={`flex items-center rounded-lg transition-all ${idx === ri ? 'bg-white shadow-sm' : ''}`}>
              <button
                type="button"
                onClick={() => setActiveIdx(ri)}
                className={`px-3 h-8 text-xs font-bold transition-all ${
                  idx === ri ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {label} {ri + 1}
              </button>
              {ri > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const next = read.filter((_, i) => i !== ri);
                    onChange(next);
                    setActiveIdx(Math.min(idx, next.length - 1));
                  }}
                  className="pr-2 text-slate-400 hover:text-rose-500 transition-colors"
                  title={`Delete ${label.toLowerCase()} section`}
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
            const next = [...read, blankRead()];
            onChange(next);
            setActiveIdx(next.length - 1);
          }}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors flex-shrink-0"
          title={`Add ${label.toLowerCase()} section`}
        >
          <Plus size={14} strokeWidth={2.5} />
        </button>
      </div>

      {/* Active section content */}
      {read[idx] && (() => {
        const rs = read[idx];
        const updateRead = (patch: Partial<DraftRead>) => {
          const next = read.map((r, i) => i === idx ? { ...r, ...patch } : r);
          onChange(next);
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
            <ImageFileField
              key={`read-upload-${idx}`}
              label="Upload"
              partId={partId}
              fileUrl={rs.fileUrl}
              onFileUrl={url => updateRead({ fileUrl: url })}
              r2Folder={r2Folder}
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
            {showQuestions && (
              <QuestionGroup
                groupKey={`${groupKeyPrefix}-r${idx}`}
                label="Questions"
                questions={rs.questions}
                onChange={qs => updateRead({ questions: qs })}
              />
            )}
          </div>
        );
      })()}
    </div>
  );
};
