import React, { useRef, useState } from 'react';
import { Trash2, BadgeCheck, Sparkles, FileJson, Plus, Upload, RefreshCw, X, Image as ImageIcon } from 'lucide-react';
import { uploadToR2 } from '../../utils/r2Upload';
import {
  QUESTION_BLOOM_TYPES,
  normalizeQuestionBloomType,
  type QuestionBloomType,
} from '../../utils/questionSchema';

// ─── Types ────────────────────────────────────────────────────────────────────

export type DraftQuestion = {
  id?: string;
  type?: QuestionBloomType;
  question: string;
  imageUrl?: string;
  options: string[];
  correctAnswer: number;
  explanation?: string;
};

export const blankQuestion = (): DraftQuestion => ({
  question: '',
  imageUrl: '',
  options: ['', '', '', ''],
  correctAnswer: 0,
  explanation: '',
});

// ─── Question image upload field ─────────────────────────────────────────────

export const QuestionImageField: React.FC<{
  imageUrl: string | undefined;
  onChange: (url: string) => void;
  className?: string;
  r2Folder?: string;
}> = ({ imageUrl, onChange, className = '', r2Folder = 'Questions/Images' }) => {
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
      const url = await uploadToR2(file, r2Folder);
      onChange(url);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className={className}>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      <div className="flex items-center gap-2">
        <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center flex-shrink-0">
          <ImageIcon size={13} strokeWidth={2.5} />
        </span>
        <div className="flex-1 flex items-center gap-1.5 min-w-0">
          <span className={`flex-1 text-sm truncate ${imageUrl ? 'text-slate-600' : 'text-slate-400'}`}>
            {uploading ? 'Uploading…' : imageUrl || 'No image attached'}
          </span>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="flex-shrink-0 flex items-center gap-1 h-6 px-2.5 rounded-lg bg-slate-100 text-slate-600 text-[10px] font-bold hover:bg-slate-200 disabled:opacity-50 transition-all"
          >
            {uploading
              ? <RefreshCw size={10} strokeWidth={2.5} className="animate-spin" />
              : <Upload size={10} strokeWidth={2.5} />}
            {imageUrl ? 'Replace' : 'Upload'}
          </button>
          {imageUrl && !uploading && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="flex-shrink-0 w-6 h-6 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition-all"
              title="Remove image"
            >
              <X size={12} strokeWidth={2.5} />
            </button>
          )}
        </div>
      </div>
      {uploadError && <p className="mt-1 text-xs text-rose-500 pl-9">{uploadError}</p>}
      {imageUrl && !uploading && (
        <div className="mt-2 pl-9 rounded-xl border border-slate-200 bg-slate-50 p-2 flex justify-center">
          <img
            src={imageUrl}
            alt="Question preview"
            className="max-h-40 object-contain rounded-lg"
            onError={e => { (e.currentTarget as HTMLImageElement).style.opacity = '0.3'; }}
          />
        </div>
      )}
    </div>
  );
};

// ─── Shared style constants ────────────────────────────────────────────────────

export const inputSm =
  'w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 bg-white outline-none text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 transition-all';

// ─── IconButton ───────────────────────────────────────────────────────────────

export const IconButton: React.FC<{
  onClick?: (e: React.MouseEvent) => void;
  label: string;
  variant?: 'ghost' | 'danger';
  children: React.ReactNode;
}> = ({ onClick, label, variant = 'ghost', children }) => {
  const styles =
    variant === 'danger'
      ? 'text-rose-500 hover:bg-rose-50 hover:text-rose-600'
      : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${styles}`}
    >
      {children}
    </button>
  );
};

// ─── SectionCard ──────────────────────────────────────────────────────────────

export const SectionCard: React.FC<{
  tone: 'blue' | 'cyan' | 'amber' | 'emerald' | 'slate';
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}> = ({ tone, icon, title, subtitle, rightSlot, children }) => {
  const tones = {
    blue:    { bg: 'bg-indigo-50/60',  border: 'border-indigo-100',  chip: 'bg-indigo-500',  accent: 'text-indigo-600'  },
    cyan:    { bg: 'bg-sky-50/60',     border: 'border-sky-100',     chip: 'bg-sky-500',     accent: 'text-sky-700'     },
    amber:   { bg: 'bg-amber-50/60',   border: 'border-amber-100',   chip: 'bg-amber-500',   accent: 'text-amber-700'   },
    emerald: { bg: 'bg-emerald-50/60', border: 'border-emerald-100', chip: 'bg-emerald-500', accent: 'text-emerald-700' },
    slate:   { bg: 'bg-slate-50/80',   border: 'border-slate-200',   chip: 'bg-slate-500',   accent: 'text-slate-700'   },
  } as const;
  const t = tones[tone];
  return (
    <div className={`rounded-2xl border ${t.border} ${t.bg} overflow-hidden`}>
      <div className="flex items-center gap-3 px-4 md:px-5 pt-4">
        <div className={`w-9 h-9 rounded-xl ${t.chip} text-white flex items-center justify-center shadow-sm flex-shrink-0`}>
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <p className={`text-[11px] font-bold uppercase tracking-[0.08em] ${t.accent}`}>{title}</p>
          {subtitle && <p className="text-xs text-slate-500 truncate">{subtitle}</p>}
        </div>
        {rightSlot}
      </div>
      <div className="p-4 md:p-5 space-y-4">{children}</div>
    </div>
  );
};

// ─── QuestionEditor ───────────────────────────────────────────────────────────

export const QuestionEditor: React.FC<{
  question: DraftQuestion;
  onChange: (q: DraftQuestion) => void;
  onRemove: () => void;
  showExplanation?: boolean;
  showBloomType?: boolean;
  index: number;
  groupKey: string;
  r2Folder?: string;
}> = ({ question, onChange, onRemove, showExplanation, showBloomType, index, groupKey, r2Folder }) => (
  <div className="bg-white rounded-2xl p-4 border-2 border-slate-100 hover:border-slate-200 transition-colors">
    <div className="flex items-start gap-3 mb-3">
      <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white font-bold text-sm flex items-center justify-center flex-shrink-0 shadow-sm">
        {index + 1}
      </div>
      <div className="flex-1 space-y-2">
        {showBloomType && (
          <select
            value={question.type ?? ''}
            onChange={e =>
              onChange({
                ...question,
                type: normalizeQuestionBloomType(e.target.value),
              })
            }
            className={inputSm}
          >
            <option value="">Select question type (Bloom's Taxonomy)…</option>
            {QUESTION_BLOOM_TYPES.map(level => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
        )}
        <input
          value={question.question}
          onChange={e => onChange({ ...question, question: e.target.value })}
          placeholder="Type the question..."
          className={inputSm}
        />
      </div>
      <IconButton onClick={onRemove} label="Remove question" variant="danger">
        <Trash2 size={16} />
      </IconButton>
    </div>
    <div className="space-y-2 pl-11">
      {question.options.map((opt, i) => {
        const isCorrect = question.correctAnswer === i;
        return (
          <label
            key={i}
            className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2 cursor-pointer transition-all ${
              isCorrect
                ? 'border-emerald-300 bg-emerald-50/70'
                : 'border-slate-100 bg-slate-50/60 hover:border-slate-200 hover:bg-white'
            }`}
          >
            <input
              type="radio"
              name={`correct-${groupKey}-${index}`}
              checked={isCorrect}
              onChange={() => onChange({ ...question, correctAnswer: i })}
              className="w-4 h-4 accent-emerald-600 flex-shrink-0"
            />
            <input
              value={opt}
              onChange={e => {
                const options = [...question.options];
                options[i] = e.target.value;
                onChange({ ...question, options });
              }}
              placeholder="Type an option"
              className="flex-1 bg-transparent outline-none text-sm text-slate-800 placeholder:text-slate-400"
            />
            {isCorrect && (
              <BadgeCheck size={18} strokeWidth={2.5} className="ml-auto flex-shrink-0 text-emerald-600" />
            )}
          </label>
        );
      })}
      <QuestionImageField
        imageUrl={question.imageUrl}
        onChange={url => onChange({ ...question, imageUrl: url })}
        className="mt-2"
        r2Folder={r2Folder}
      />
      {showExplanation && (
        <textarea
          value={question.explanation}
          onChange={e => onChange({ ...question, explanation: e.target.value })}
          placeholder="Explanation (optional, shown after answering)"
          rows={2}
          className={inputSm + ' resize-none mt-2'}
        />
      )}
    </div>
  </div>
);

// ─── QuestionGroup ────────────────────────────────────────────────────────────

export const QuestionGroup: React.FC<{
  label: string;
  questions: DraftQuestion[];
  onChange: (qs: DraftQuestion[]) => void;
  showExplanation?: boolean;
  groupKey: string;
  onImportJson?: () => void;
  onGenerate?: () => void;
  r2Folder?: string;
}> = ({ label, questions, onChange, showExplanation, groupKey, onImportJson, onGenerate, r2Folder }) => (
  <div>
    <div className="flex items-center justify-between mb-3">
      <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</label>
      <div className="flex items-center gap-2">
        {onGenerate && (
          <button
            type="button"
            onClick={onGenerate}
            className="flex items-center gap-1.5 h-7 px-3 rounded-lg bg-violet-600 text-white text-[11px] font-bold hover:bg-violet-700 transition-all"
          >
            <Sparkles size={11} strokeWidth={2.5} /> Generate
          </button>
        )}
        {onImportJson && (
          <button
            type="button"
            onClick={onImportJson}
            className="flex items-center gap-1.5 h-7 px-3 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold hover:bg-slate-200 transition-all"
          >
            <FileJson size={11} strokeWidth={2.5} /> Import JSON
          </button>
        )}
        <button
          type="button"
          onClick={() => onChange([...questions, blankQuestion()])}
          className="flex items-center gap-1.5 h-7 px-3 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 transition-all"
        >
          <Plus size={11} strokeWidth={3} /> Add
        </button>
      </div>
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
          showExplanation={showExplanation}
          r2Folder={r2Folder}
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
