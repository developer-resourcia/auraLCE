import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Copy, ClipboardPaste, AlertCircle, Sparkles, Download, Upload, X } from 'lucide-react';
import { supabase } from '../../utils/supabase/client';
import { ResourceAiModal, type Persona } from './ResourceDetail';
import { buildPersonaPrompt, type ChapterInfo } from '../../utils/personaPromptBuilder';


import { ImportMode } from './JsonImportSheet';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { WALKTHROUGHS } from '../data/walkthroughs';

interface JsonImportPageShellProps {
  title: string;
  subtitle?: string;
  contextLabel?: string;
  icon: React.ReactNode;
  iconClassName?: string;
  sampleJson: string;
  placeholder?: string;
  submitLabel: string;
  onSubmit: (text: string, mode: ImportMode) => void | Promise<void>;
  showMode?: boolean;
  /** @deprecated No longer used — AI toggle removed. Kept to avoid breaking callers. */
  afterMode?: React.ReactNode;
  /** @deprecated No longer used — AI toggle removed. Kept to avoid breaking callers. */
  aiBannerText?: React.ReactNode;
  /** Called when the Download button is clicked. If omitted the button is hidden. */
  onDownload?: () => void;
  /** When true, shows an "Upload file" button that loads a .json file into the editor. */
  allowFileUpload?: boolean;
  /** Plain-text schema description sent to the AI as system context (used by the sparkle generator). */
  aiPromptContext?: string;
  /**
   * Called when the sparkle button is clicked, before the persona modal opens.
   * Return a string to inject as source material into the prompt, or null to cancel the flow.
   */
  getAiSourceContent?: () => Promise<string | null>;
  /**
   * Chapter context for chapter-based import pages. Its `extraContent` becomes the
   * Source Payload shown in the persona editor and sent to the AI.
   */
  chapterInfo?: ChapterInfo | null;
}

export const JsonImportPageShell: React.FC<JsonImportPageShellProps> = ({
  title,
  subtitle = 'Import',
  contextLabel,
  icon,
  iconClassName = 'bg-gradient-to-br from-indigo-600 to-violet-600',
  sampleJson,
  placeholder,
  submitLabel,
  onSubmit,
  showMode = true,
  onDownload,
  allowFileUpload = false,
  aiPromptContext,
  getAiSourceContent,
  chapterInfo = null,
}) => {
  const [text, setText] = useState('');
  const [mode, setMode] = useState<ImportMode>('append');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // AI persona modal
  const [aiPersonaOpen, setAiPersonaOpen] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [sourceContext, setSourceContext] = useState<string | null>(null);

  const handleSparkleClick = async () => {
    if (getAiSourceContent) {
      const content = await getAiSourceContent();
      if (content === null) return;
      setSourceContext(content);
    }
    setAiPersonaOpen(true);
  };

  const handleAiGenerate = async (persona: Persona, nationality: string, totalQuestions: number, bibContent?: string | null) => {
    setAiPersonaOpen(false);
    setAiGenerating(true);
    try {
      const effectiveChapterInfo: ChapterInfo = chapterInfo ?? {
        title: '', description: '', objectives: [], prerequisites: [],
        unitTitle: '', subjectName: '', grade: null, extraContent: null,
      };
      const personaInstructions = buildPersonaPrompt(persona, nationality, totalQuestions, effectiveChapterInfo);
      // Send exactly the source the modal previews. The modal is the single source
      // of truth for the picked book(s): prefer the bibContent it hands back over the
      // shell's parallel sourceContext, so the generated payload always matches the
      // book(s) the user actually selected (never a stale/other book).
      const effectiveSource = (bibContent ?? sourceContext) || '';
      const sourceSection = effectiveSource
        ? `\n\nSOURCE MATERIAL — use this as your primary knowledge base. Extract facts, explanations, and content exclusively from here:\n\n${effectiveSource}`
        : '';
      const schemaRules = aiPromptContext
        ? `\n\nJSON SCHEMA RULES (output must conform exactly):\n${aiPromptContext}\n\nReturn raw JSON only — no markdown fences, no explanation.`
        : '\n\nReturn raw JSON only — no markdown fences, no explanation.';
      const prompt = personaInstructions + sourceSection + schemaRules;
      const { data, error: fnErr } = await supabase.functions.invoke('gemini-chat', { body: { prompt } });
      if (fnErr || !data?.text) throw new Error(fnErr?.message ?? 'AI generation failed');
      const raw = (data.text as string).replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
      setText(raw);
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? 'AI generation failed — try again');
    } finally {
      setAiGenerating(false);
      setSourceContext(null);
    }
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => { setText(String(ev.target?.result ?? '')); setError(null); };
    reader.readAsText(file);
  };

  useWalkthrough(WALKTHROUGHS.importJson);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sampleJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* noop */
    }
  };

  const handleSubmit = async () => {
    if (!text.trim()) return;
    try {
      await onSubmit(text, mode);
    } catch (err: any) {
      setError(err?.message ?? String(err));
    }
  };

  const canSubmit = !!text.trim();

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-6 md:py-8 pb-32">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="space-y-5"
      >
        <div data-tour="import-header" className="relative bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
          <div className="absolute top-0 right-0 w-48 h-48 bg-gradient-to-br from-indigo-500/10 to-violet-500/5 rounded-bl-[5rem] pointer-events-none" />
          <div className="relative p-6 md:p-8 flex items-start gap-4">
            <div className={`w-14 h-14 md:w-16 md:h-16 rounded-2xl text-white flex items-center justify-center shadow-lg shadow-indigo-200 flex-shrink-0 ${iconClassName}`}>
              {icon}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-indigo-600 mb-1 truncate">
                {contextLabel ?? subtitle}
              </p>
              <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
                {title}
              </h1>
              <p className="mt-2 text-sm text-slate-500 leading-relaxed">
                Paste your JSON below or start from the sample.
                {showMode && (
                  <>
                    {' '}Use <span className="font-bold text-slate-700">Append</span> to add to existing content, or <span className="font-bold text-slate-700">Replace all</span> to start fresh.
                  </>
                )}
              </p>
            </div>
          </div>
        </div>

        {showMode && (
          <div data-tour="import-mode" className="bg-white rounded-3xl border border-slate-100 shadow-sm p-4 md:p-5 flex items-center justify-between flex-wrap gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Import Mode</p>
              <p className="text-xs text-slate-400 mt-1">
                {mode === 'replace' ? 'Existing items will be discarded.' : 'New items will be added to the end.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {onDownload && (
                <button
                  type="button"
                  onClick={onDownload}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 text-xs font-bold shadow-md shadow-indigo-200 transition-all"
                >
                  <Download size={13} strokeWidth={2.5} />
                  Download
                </button>
              )}
              <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/70">
                {(['append', 'replace'] as const).map(m => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`px-4 h-9 rounded-lg text-xs font-bold transition-all ${
                      mode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {m === 'append' ? 'Append' : 'Replace all'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div data-tour="import-sample" className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5 md:p-6">
          <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Expected Format</p>
              <p className="text-xs text-slate-400 mt-0.5">Reference for the JSON your import accepts.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold transition-all ${
                  copied ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {copied ? <Check size={13} strokeWidth={3} /> : <Copy size={13} strokeWidth={2.5} />}
                {copied ? 'Copied!' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => { setText(sampleJson); setError(null); }}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition-all"
              >
                <ClipboardPaste size={13} strokeWidth={2.5} />
                Use sample
              </button>
            </div>
          </div>
          <pre className="text-[11px] md:text-xs leading-relaxed text-slate-100 font-mono bg-slate-900 rounded-2xl p-4 overflow-x-auto max-h-80 overflow-y-auto shadow-inner ring-1 ring-slate-800">
            <code>{sampleJson}</code>
          </pre>
        </div>

        <div data-tour="import-input" className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5 md:p-6">
          <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Your JSON</p>
              <p className="text-xs text-slate-400 mt-0.5">Paste here, then tap <span className="font-bold text-indigo-600">{submitLabel}</span>.</p>
            </div>
            <div className="flex items-center gap-2">
              {text && (
                <button
                  type="button"
                  onClick={() => { setText(''); setError(null); }}
                  title="Clear"
                  className="w-9 h-9 rounded-xl bg-slate-100 text-slate-500 hover:bg-rose-50 hover:text-rose-500 transition-all flex items-center justify-center flex-shrink-0"
                >
                  <X size={15} strokeWidth={2.5} />
                </button>
              )}
              {aiPromptContext && (
                <button
                  type="button"
                  onClick={() => { void handleSparkleClick(); }}
                  title="Generate with AI"
                  className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-md shadow-indigo-200 hover:opacity-90 active:scale-95 transition-all flex-shrink-0"
                >
                  <Sparkles size={15} strokeWidth={2.5} />
                </button>
              )}
              {allowFileUpload && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={handleFile}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Upload JSON file"
                    className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 transition-all flex items-center justify-center flex-shrink-0"
                  >
                    <Upload size={15} strokeWidth={2.5} />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!canSubmit}
                title={submitLabel}
                className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-200 disabled:opacity-40 disabled:shadow-none transition-all flex items-center justify-center flex-shrink-0 hover:opacity-90 active:scale-95"
              >
                <Check size={15} strokeWidth={3} />
              </button>
            </div>
          </div>
          <textarea
            autoFocus
            value={text}
            onChange={e => { setText(e.target.value); setError(null); }}
            rows={16}
            spellCheck={false}
            placeholder={placeholder}
            className="w-full px-4 py-3 rounded-2xl border-2 border-slate-100 focus:border-indigo-500 outline-none font-mono text-xs text-slate-800 resize-y min-h-[320px] bg-slate-50/40 focus:bg-white transition-colors"
          />
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-3 flex items-start gap-2 px-4 py-3 rounded-2xl bg-rose-50 ring-1 ring-rose-100 text-rose-700 text-xs font-medium"
            >
              <AlertCircle size={14} className="flex-shrink-0 mt-0.5" strokeWidth={2.5} />
              <span>{error}</span>
            </motion.div>
          )}
        </div>
      </motion.div>

      <ResourceAiModal
        open={aiPersonaOpen}
        onClose={() => setAiPersonaOpen(false)}
        generating={aiGenerating}
        chapterInfo={chapterInfo}
        initialBibContent={sourceContext}
        onGenerate={handleAiGenerate}
      />
    </div>
  );
};
