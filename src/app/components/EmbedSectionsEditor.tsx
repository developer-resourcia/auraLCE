import React, { useRef, useState } from 'react';
import { Upload, RefreshCw, Plus, X } from 'lucide-react';
import { uploadToR2 } from '../../utils/r2Upload';

// ─── Types ───────────────────────────────────────────────────────────────────

export type DraftEmbed = {
  title?: string;
  reference?: string;
  fileUrl?: string;
  url: string;
};

export const blankEmbed = (): DraftEmbed => ({ title: '', reference: '', fileUrl: '', url: '' });

// ─── Field & input ────────────────────────────────────────────────────────────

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

// ─── File upload field ────────────────────────────────────────────────────────

const EmbedFileField: React.FC<{
  fileUrl: string;
  onFileUrl: (url: string) => void;
  r2Folder?: string;
}> = ({ fileUrl, onFileUrl, r2Folder = 'Coursework/Embed/Presentation' }) => {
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
    <Field label="Upload">
      <input ref={fileRef} type="file" className="hidden" onChange={handleFile} />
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

// ─── Embed sections editor ────────────────────────────────────────────────────

export const EmbedSectionsEditor: React.FC<{
  embeds: DraftEmbed[];
  onChange: (embeds: DraftEmbed[]) => void;
  r2Folder?: string;
}> = ({ embeds, onChange, r2Folder }) => {
  const [embedTabIdx, setEmbedTabIdx] = useState(0);
  const idx = Math.min(embedTabIdx, embeds.length - 1);

  return (
    <div className="space-y-4">
      {/* Embed sub-tabs */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/70 gap-0.5">
          {embeds.map((_, ei) => (
            <div key={ei} className={`flex items-center rounded-lg transition-all ${idx === ei ? 'bg-white shadow-sm' : ''}`}>
              <button
                type="button"
                onClick={() => setEmbedTabIdx(ei)}
                className={`px-3 h-8 text-xs font-bold transition-all ${
                  idx === ei ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Embed {ei + 1}
              </button>
              {ei > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const next = embeds.filter((_, i) => i !== ei);
                    onChange(next);
                    setEmbedTabIdx(Math.min(idx, next.length - 1));
                  }}
                  className="pr-2 text-slate-400 hover:text-rose-500 transition-colors"
                  title="Delete embed"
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
            const next = [...embeds, blankEmbed()];
            onChange(next);
            setEmbedTabIdx(next.length - 1);
          }}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors flex-shrink-0"
          title="Add embed"
        >
          <Plus size={14} strokeWidth={2.5} />
        </button>
      </div>

      {embeds[idx] && (() => {
        const e = embeds[idx];
        const updateEmbed = (patch: Partial<DraftEmbed>) => {
          const next = embeds.map((ee, ei) => ei === idx ? { ...ee, ...patch } : ee);
          onChange(next);
        };
        return (
          <div className="space-y-4">
            <Field label="Title">
              <input
                value={e.title ?? ''}
                onChange={ev => updateEmbed({ title: ev.target.value })}
                placeholder="Embed title…"
                className={inputBase}
              />
            </Field>
            <Field label="Reference">
              <input
                value={e.reference ?? ''}
                onChange={ev => updateEmbed({ reference: ev.target.value })}
                placeholder="Source, chapter, or citation…"
                className={inputBase}
              />
            </Field>
            <EmbedFileField
              key={`embed-upload-${idx}`}
              fileUrl={e.fileUrl ?? ''}
              onFileUrl={url => updateEmbed({ fileUrl: url })}
              r2Folder={r2Folder}
            />
            <Field label="URL">
              <input
                value={e.url}
                onChange={ev => updateEmbed({ url: ev.target.value })}
                placeholder="https://..."
                className={inputBase}
              />
            </Field>
          </div>
        );
      })()}
    </div>
  );
};
