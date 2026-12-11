import React, { useRef, useState } from 'react';
import { Upload, RefreshCw, Plus, X } from 'lucide-react';
import { uploadToR2 } from '../../utils/r2Upload';

// ─── Types & helpers (mirrors the parent ChapterEditor video machinery) ─────────

export type DraftVideo = {
  /** @deprecated legacy — uploads now live in fileUrl; read once on load, never written */
  r2Url?: string;
  streamUid?: string;
  url?: string;
  /** Uploaded file link (Cloudflare R2) */
  fileUrl?: string;
  reference?: string;
  title?: string;
};

export const blankVideo = (): DraftVideo => ({ fileUrl: '', url: '' });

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

// ─── File upload field (identical to parent) ───────────────────────────────────

const VideoFileField: React.FC<{
  label: string;
  partId?: string;
  r2Url: string;
  onR2Url: (url: string) => void;
  r2Folder?: string;
}> = ({ label, partId, r2Url, onR2Url, r2Folder = 'Coursework/Videos' }) => {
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
      <input ref={fileRef} type="file" accept="video/*" className="hidden" onChange={handleFile} />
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

// ─── Video sections editor (sub-tabs + active section content) ──────────────────
// This is the exact same UI as the "Video" step in ChapterEditor.

export const VideoSectionsEditor: React.FC<{
  videos: DraftVideo[];
  onChange: (videos: DraftVideo[]) => void;
  groupKeyPrefix: string;
  partId?: string;
  r2Folder?: string;
}> = ({ videos, onChange, groupKeyPrefix, partId, r2Folder }) => {
  const [videoTabIdx, setVideoTabIdx] = useState(0);
  const idx = Math.min(videoTabIdx, videos.length - 1);

  return (
    <div className="space-y-4">
      {/* Video sub-tabs */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/70 gap-0.5">
          {videos.map((_, vi) => (
            <div key={vi} className={`flex items-center rounded-lg transition-all ${idx === vi ? 'bg-white shadow-sm' : ''}`}>
              <button
                type="button"
                onClick={() => setVideoTabIdx(vi)}
                className={`px-3 h-8 text-xs font-bold transition-all ${
                  idx === vi ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Video {vi + 1}
              </button>
              {vi > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const next = videos.filter((_, i) => i !== vi);
                    onChange(next);
                    setVideoTabIdx(Math.min(idx, next.length - 1));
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
            const next = [...videos, blankVideo()];
            onChange(next);
            setVideoTabIdx(next.length - 1);
          }}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors flex-shrink-0"
          title="Add video"
        >
          <Plus size={14} strokeWidth={2.5} />
        </button>
      </div>

      {videos[idx] && (() => {
        const v = videos[idx];
        const updateVideo = (patch: Partial<DraftVideo>) => {
          const next = videos.map((vv, vi) => vi === idx ? { ...vv, ...patch } : vv);
          onChange(next);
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
              key={`video-upload-${idx}`}
              label="Upload"
              partId={partId}
              r2Url={v.fileUrl || v.r2Url || ''}
              onR2Url={url => updateVideo({ fileUrl: url, r2Url: undefined })}
              r2Folder={r2Folder}
            />
            <Field label="URL">
              <input
                value={v.url ?? ''}
                onChange={e => updateVideo({ url: e.target.value })}
                placeholder="https://youtube.com/watch?v=..."
                className={inputBase}
              />
            </Field>
          </div>
        );
      })()}
    </div>
  );
};
