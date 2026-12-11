import React, { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X, Sparkles, ChevronRight, ChevronLeft, Check, Loader2,
  FileText, MessageSquare, Search, AlertCircle, Star, Trash2,
} from 'lucide-react';
import { supabase } from '../../utils/supabase/client';

interface HeadingNode {
  level: number;
  text: string;
  position: number;
  fileId: string;
  fileTitle: string;
}

const hKey = (h: { fileId: string; position: number }) => `${h.fileId}:${h.position}`;

interface Persona {
  id: string;
  persona: string;
  variant: string;
  task: string | null;
  type: string | null;
  instruction_payload: Record<string, unknown> | string;
}

type Step = 1 | 2 | 3 | 4;

interface Props {
  open: boolean;
  onClose: () => void;
  topicId: string;
  topicTitle: string;
  chapterTitle: string;
  siblingTopics: { id: string; title: string }[];
  topicHeadings: HeadingNode[];
  allSourceHeadings: HeadingNode[];
  getMarkdown: (fileId: string) => Promise<string>;
  sliceSection: (md: string, level: number, position: number) => string;
  onAssignHeadings: (topicId: string, headings: HeadingNode[]) => void;
  onAbsorbHeadings: (topicId: string, absorbedHKeys: string[]) => void;
  onSaveContent: (heading: HeadingNode, topicId: string, topicTitle: string, content: string | null) => Promise<void>;
  onSaveComment: (heading: HeadingNode, topicId: string, topicTitle: string, comment: string) => Promise<void>;
}

const STEP_LABELS: Record<Step, string> = {
  1: 'Discover',
  2: 'Primary',
  3: 'Content',
  4: 'Comment',
};

export const BibliographyAiWizard: React.FC<Props> = ({
  open, onClose, topicId, topicTitle, chapterTitle, siblingTopics,
  topicHeadings, allSourceHeadings, getMarkdown, sliceSection,
  onAssignHeadings, onAbsorbHeadings, onSaveContent, onSaveComment,
}) => {
  const [step, setStep] = useState<Step>(1);
  const [dir, setDir] = useState<1 | -1>(1);

  // Step 1
  const [search, setSearch] = useState('');
  const [whyTopic, setWhyTopic] = useState('');
  const [candidates, setCandidates] = useState<Set<string>>(new Set());
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [suggested, setSuggested] = useState<HeadingNode[]>([]);
  const [analysisRan, setAnalysisRan] = useState(false);

  // Step 2
  const [primaryHKey, setPrimaryHKey] = useState<string | null>(null);

  // Step 3
  const [content, setContent] = useState('');
  const [loadingContent, setLoadingContent] = useState(false);
  const [refining, setRefining] = useState(false);
  const [contentLoaded, setContentLoaded] = useState(false);

  // Step 4
  const [comment, setComment] = useState('');
  const [commenting, setCommenting] = useState(false);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [loadingPersonas, setLoadingPersonas] = useState(false);
  const [selectedPersona, setSelectedPersona] = useState<Persona | null>(null);
  const [nationality, setNationality] = useState('Ghanaian');

  // Preview overlay
  const [previewH, setPreviewH] = useState<HeadingNode | null>(null);
  const [previewSlice, setPreviewSlice] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);

  // Submitting
  const [submitting, setSubmitting] = useState(false);

  // Reset on open/close
  useEffect(() => {
    if (open) {
      setStep(1); setDir(1);
      setSearch(''); setWhyTopic(''); setCandidates(new Set());
      setAnalyzing(false); setAnalysisError(null);
      setSuggested([]); setAnalysisRan(false);
      setPrimaryHKey(null);
      setContent(''); setLoadingContent(false); setRefining(false); setContentLoaded(false);
      setComment(''); setCommenting(false);
      setPersonas([]); setLoadingPersonas(false); setSelectedPersona(null); setNationality('Ghanaian');
      setPreviewH(null); setPreviewSlice(''); setPreviewLoading(false);
      setSubmitting(false);
    }
  }, [open]);

  const goTo = (s: Step, d: 1 | -1 = 1) => { setDir(d); setStep(s); };

  // Fetch personas when step 4 is entered for the first time.
  useEffect(() => {
    if (step !== 4 || personas.length > 0 || loadingPersonas) return;
    setLoadingPersonas(true);
    supabase
      .from('Aura_Personas')
      .select('id, persona, variant, task, type, instruction_payload')
      .eq('is_active', true)
      .order('persona')
      .then(({ data }) => {
        const list = (data as Persona[] | null) ?? [];
        setPersonas(list);
        if (list.length > 0) setSelectedPersona(list[0]);
        setLoadingPersonas(false);
      });
  }, [step, personas.length, loadingPersonas]);

  // ── Candidate picker ──────────────────────────────────────────────────────
  const filtered = allSourceHeadings.filter(h => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return h.text.toLowerCase().includes(q) || h.fileTitle.toLowerCase().includes(q);
  });

  const toggleCandidate = (h: HeadingNode) => {
    const k = hKey(h);
    setCandidates(prev => {
      const next = new Set(prev);
      if (next.has(k)) { next.delete(k); return next; }
      if (next.size >= 10) return prev;
      next.add(k);
      return next;
    });
  };

  // ── Preview overlay ───────────────────────────────────────────────────────
  const openPreview = async (h: HeadingNode) => {
    setPreviewH(h);
    setPreviewLoading(true);
    setPreviewSlice('');
    try {
      const md = await getMarkdown(h.fileId);
      const slice = sliceSection(md, h.level, h.position);
      setPreviewSlice(slice.trim() || '(no content under this heading)');
    } catch (e: any) {
      setPreviewSlice(`Error loading content: ${e?.message}`);
    }
    setPreviewLoading(false);
  };

  // ── AI analyse ────────────────────────────────────────────────────────────
  const analyse = async () => {
    if (candidates.size === 0) return;
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const selected = allSourceHeadings.filter(h => candidates.has(hKey(h)));
      const snippets = await Promise.all(
        selected.map(async (h, i) => {
          try {
            const md = await getMarkdown(h.fileId);
            const slice = sliceSection(md, h.level, h.position);
            const snippet = slice.replace(/\n+/g, ' ').substring(0, 300).trim();
            return `${i}. H${h.level} — "${h.text}" [${h.fileTitle}]\n   ${snippet}`;
          } catch {
            return `${i}. H${h.level} — "${h.text}" [${h.fileTitle}]`;
          }
        })
      );

      const siblingBlock = siblingTopics.length > 0
        ? [
            'Other topics already covered in this chapter (DO NOT assign headings that belong to these):',
            ...siblingTopics.map((t, i) => `  ${i + 1}. ${t.title}`),
            '',
          ]
        : [];

      const siblingNamesA = siblingTopics.map(t => `"${t.title}"`).join(', ');
      const purposeLineA = whyTopic.trim()
        ? `Topic purpose: ${whyTopic.trim()}`
        : siblingTopics.length > 0
        ? `Topic purpose: Not explicitly stated. Derive it — chapter "${chapterTitle}" also covers ${siblingNamesA}. Determine what unique educational role "${topicTitle}" plays that none of those cover, and use that derived purpose when judging heading relevance.`
        : `Topic purpose: Not explicitly stated. Derive it from the chapter title "${chapterTitle}" and the topic title "${topicTitle}" alone.`;

      const prompt = [
        `Chapter: "${chapterTitle}"`,
        `Topic being matched: "${topicTitle}"`,
        purposeLineA,
        '',
        ...siblingBlock,
        `Review the ${selected.length} candidate headings below.`,
        `Select ONLY headings whose content is specifically and exclusively relevant to "${topicTitle}" and its derived purpose.`,
        `Be strict — if a heading could reasonably belong to one of the other chapter topics listed above, exclude it.`,
        `Return ONLY valid JSON: {"selected":[0,2,4]} using 0-based indices. No explanation.`,
        '',
        ...snippets,
      ].join('\n');

      const { data, error } = await supabase.functions.invoke('gemini-chat', { body: { prompt } });
      if (error || !data?.text) throw new Error(error?.message ?? 'AI analysis failed');

      const match = data.text.match(/\{[\s\S]*?"selected"[\s\S]*?\}/);
      if (!match) throw new Error('Could not parse AI response — try again');
      const parsed = JSON.parse(match[0]) as { selected: number[] };
      const result = (parsed.selected ?? [])
        .filter((i: number) => i >= 0 && i < selected.length)
        .map((i: number) => selected[i]);

      setSuggested(result);
      setAnalysisRan(true);
    } catch (e: any) {
      setAnalysisError(e?.message ?? 'Analysis failed');
    }
    setAnalyzing(false);
  };

  const removeSuggested = (k: string) => setSuggested(prev => prev.filter(h => hKey(h) !== k));

  // ── Load content ──────────────────────────────────────────────────────────
  const loadContent = useCallback(async () => {
    const primaryH = suggested.find(h => hKey(h) === primaryHKey);
    if (!primaryH) return;
    setLoadingContent(true);
    try {
      const ordered = [primaryH, ...suggested.filter(h => hKey(h) !== primaryHKey)];
      const parts: string[] = [];
      for (const h of ordered) {
        try {
          const md = await getMarkdown(h.fileId);
          const slice = sliceSection(md, h.level, h.position);
          if (slice.trim()) parts.push(`## ${h.text}\n\n${slice}`);
        } catch {}
      }
      setContent(parts.join('\n\n---\n\n'));
      setContentLoaded(true);
    } finally {
      setLoadingContent(false);
    }
  }, [suggested, primaryHKey, getMarkdown, sliceSection]);

  // Auto-load when entering step 3
  useEffect(() => {
    if (step === 3 && !contentLoaded && primaryHKey) {
      loadContent();
    }
  }, [step, contentLoaded, primaryHKey, loadContent]);

  // ── Refine ────────────────────────────────────────────────────────────────
  const refine = async () => {
    if (!content.trim()) return;
    setRefining(true);
    try {
      const siblingsBlock = siblingTopics.length > 0
        ? [
            `Other topics in this chapter (content belonging to these must be removed or truncated — do NOT include it):`,
            ...siblingTopics.map((t, i) => `  ${i + 1}. ${t.title}`),
            '',
          ]
        : [];

      const siblingNames = siblingTopics.map(t => `"${t.title}"`).join(', ');
      const purposeBlock = whyTopic.trim()
        ? [`Topic purpose: ${whyTopic.trim()}`, '']
        : siblingTopics.length > 0
        ? [
            `Topic purpose: Not explicitly stated. Derive it structurally:`,
            `  Chapter "${chapterTitle}" contains these other topics: ${siblingNames}.`,
            `  Determine the unique educational role that "${topicTitle}" plays that is NOT already covered by those topics.`,
            `  That inferred role is the purpose — use it to decide what to extract and what to discard.`,
            '',
          ]
        : [
            `Topic purpose: Not explicitly stated. Derive it from the chapter title "${chapterTitle}" and the topic title "${topicTitle}" alone, then use that as your guiding purpose.`,
            '',
          ];

      const prompt = [
        `You are a curriculum content editor. Extract and refine content from the raw source below for the topic "${topicTitle}" in chapter "${chapterTitle}".`,
        '',
        ...purposeBlock,
        ...siblingsBlock,
        'Rules:',
        `- First establish the purpose of "${topicTitle}" as described above`,
        '- Scan the raw content and extract every sentence, paragraph, or statement that serves that purpose — even if surrounded by irrelevant material',
        '- Do not require full sections to be clean — pick useful patches where they exist',
        '- Remove or truncate content that belongs to the other chapter topics listed above',
        '- Remove redundancy, page artifacts, navigation text, and formatting noise',
        '- Keep and improve markdown formatting (bullets, bold, headers where appropriate)',
        '- Do not introduce any new information not present in the source',
        '- Return only the extracted and lightly cleaned content — no explanations, no preamble',
        '',
        'Raw content:',
        content,
      ].join('\n');
      const { data, error } = await supabase.functions.invoke('gemini-chat', { body: { prompt } });
      if (error || !data?.text) throw new Error(error?.message ?? 'Refinement failed');
      setContent(data.text.trim());
    } catch (e: any) {
      console.error('[refine]', e?.message);
    }
    setRefining(false);
  };

  // ── Comment ───────────────────────────────────────────────────────────────
  const generateComment = async () => {
    setCommenting(true);
    try {
      const contextContent = content.trim() || suggested.map(h => h.text).join(', ');
      const personaBlock = selectedPersona
        ? [
            `Persona: ${selectedPersona.persona} · ${selectedPersona.variant}${selectedPersona.type ? ` — ${selectedPersona.type}` : ''}`,
            `Nationality context: ${nationality}`,
            typeof selectedPersona.instruction_payload === 'string'
              ? `Instructions: ${selectedPersona.instruction_payload}`
              : `Instructions: ${JSON.stringify(selectedPersona.instruction_payload)}`,
          ].join('\n')
        : `Nationality context: ${nationality}`;
      const siblingNamesC = siblingTopics.map(t => `"${t.title}"`).join(', ');
      const purposeLine = whyTopic.trim()
        ? `Topic purpose: ${whyTopic.trim()}`
        : siblingTopics.length > 0
        ? `Topic purpose: Not explicitly stated. Derive it structurally — chapter "${chapterTitle}" also contains: ${siblingNamesC}. Determine the unique educational role "${topicTitle}" plays that those other topics do not cover, and let that inferred role shape the learning intent you describe in the comment.`
        : `Topic purpose: Not explicitly stated. Derive it from the chapter title "${chapterTitle}" and the topic title "${topicTitle}", then use that as the learning intent.`;

      const prompt = [
        personaBlock,
        '',
        `Chapter: "${chapterTitle}"`,
        `Topic: "${topicTitle}"`,
        purposeLine,
        '',
        'Write a concise educational comment for this topic based on the content below.',
        'The comment should capture the key learning intent and main concepts for a teacher.',
        'Adapt your tone and cultural references to the nationality context above.',
        'Return only the comment text — no labels, no preamble.',
        '',
        contextContent,
      ].join('\n');
      const { data, error } = await supabase.functions.invoke('gemini-chat', { body: { prompt } });
      if (error || !data?.text) throw new Error(error?.message ?? 'Comment generation failed');
      setComment(data.text.trim());
    } catch (e: any) {
      console.error('[generateComment]', e?.message);
    }
    setCommenting(false);
  };

  // ── Submit helpers ────────────────────────────────────────────────────────
  const doAssignOnly = () => {
    if (suggested.length === 0) return;
    const existing = new Set(topicHeadings.map(hKey));
    const toAdd = suggested.filter(h => !existing.has(hKey(h)));
    if (toAdd.length > 0) onAssignHeadings(topicId, toAdd);
  };

  const doAssignAndAbsorb = async (withContent: boolean, withComment: boolean) => {
    const primaryH = suggested.find(h => hKey(h) === primaryHKey);
    if (!primaryH) return;
    const existing = new Set(topicHeadings.map(hKey));
    const toAdd = suggested.filter(h => !existing.has(hKey(h)));
    if (toAdd.length > 0) onAssignHeadings(topicId, toAdd);
    const absorbedKeys = suggested.filter(h => hKey(h) !== primaryHKey).map(hKey);
    if (absorbedKeys.length > 0) onAbsorbHeadings(topicId, absorbedKeys);
    if (withContent && content.trim()) await onSaveContent(primaryH, topicId, topicTitle, content);
    if (withComment && comment.trim()) await onSaveComment(primaryH, topicId, topicTitle, comment);
  };

  // Per-step submit
  const submit = async () => {
    setSubmitting(true);
    try {
      if (step === 1 || step === 2) {
        doAssignOnly();
      } else if (step === 3) {
        await doAssignAndAbsorb(true, false);
      } else {
        await doAssignAndAbsorb(true, true);
      }
    } finally {
      setSubmitting(false);
    }
    onClose();
  };

  // ── Slide variants ────────────────────────────────────────────────────────
  const variants = {
    enter: (d: number) => ({ x: d > 0 ? '100%' : '-100%', opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (d: number) => ({ x: d > 0 ? '-100%' : '100%', opacity: 0 }),
  };

  if (!open) return null;

  // Which steps can submit be shown?
  const canSubmit = (analysisRan && suggested.length > 0) || step >= 2;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col overflow-hidden"
        style={{ height: '80vh', maxHeight: '680px', minHeight: '480px' }}>

        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-3.5 border-b border-slate-100 flex-shrink-0">
          <div className="w-7 h-7 rounded-lg bg-violet-100 flex items-center justify-center flex-shrink-0">
            <Sparkles size={13} className="text-violet-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">{chapterTitle}</p>
            <h3 className="text-sm font-bold text-slate-800 truncate leading-tight">{topicTitle}</h3>
          </div>

          {/* Step pill indicators */}
          <div className="flex items-center gap-0.5 mr-1">
            {([1, 2, 3, 4] as Step[]).map(s => (
              <div key={s} className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold transition-all duration-300 ${
                s === step
                  ? 'bg-violet-100 text-violet-700'
                  : s < step
                  ? 'bg-emerald-50 text-emerald-500'
                  : 'text-slate-300'
              }`}>
                {s < step ? <Check size={8} strokeWidth={3} /> : null}
                {STEP_LABELS[s]}
              </div>
            ))}
          </div>

          <button onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0">
            <X size={15} />
          </button>
        </div>

        {/* Animated step content */}
        <div className="flex-1 overflow-hidden relative" style={{ minHeight: 0 }}>
          <AnimatePresence custom={dir} mode="wait">
            <motion.div
              key={step}
              custom={dir}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ type: 'tween', duration: 0.22, ease: 'easeInOut' }}
              className="absolute inset-0 overflow-y-auto overscroll-contain"
            >

              {/* ── Step 1: Discover ─────────────────────────────────────── */}
              {step === 1 && (
                <div className="p-5 flex flex-col gap-4">
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Select up to <span className="font-bold text-slate-700">10 headings</span> you think might relate to this topic.
                    AI will then filter to the most appropriate ones.
                  </p>

                  {/* Why this topic */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Why this topic? <span className="text-slate-400 font-normal normal-case tracking-normal">(optional — helps AI understand the scope)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={whyTopic}
                      onChange={e => setWhyTopic(e.target.value)}
                      placeholder={`e.g. "This topic covers how organisms are grouped by bone structure, focusing on vertebrates vs invertebrates."`}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 outline-none focus:border-violet-300 resize-none transition-colors leading-relaxed placeholder:text-slate-300"
                    />
                  </div>

                  {/* Search */}
                  <div className="relative">
                    <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      placeholder="Filter headings…"
                      className="w-full pl-8 pr-3 h-8 rounded-lg border border-slate-200 text-xs outline-none focus:border-violet-400 transition-colors"
                    />
                  </div>

                  {/* Counter */}
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                      {allSourceHeadings.length} headings
                    </p>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      candidates.size >= 10 ? 'bg-amber-50 text-amber-600' : 'bg-violet-50 text-violet-600'
                    }`}>
                      {candidates.size}/10 selected
                    </span>
                  </div>

                  {/* Heading list */}
                  <div className="flex flex-col gap-0.5 max-h-56 overflow-y-auto rounded-xl border border-slate-100 p-1">
                    {filtered.length === 0 && (
                      <p className="text-xs text-slate-400 text-center py-6">No headings match</p>
                    )}
                    {filtered.map(h => {
                      const k = hKey(h);
                      const checked = candidates.has(k);
                      const alreadyAssigned = topicHeadings.some(th => hKey(th) === k);
                      const disabled = !checked && candidates.size >= 10;
                      return (
                        <div key={k}
                          onClick={() => !disabled && toggleCandidate(h)}
                          className={`flex items-start gap-2.5 px-3 py-2 rounded-lg cursor-pointer transition-colors select-none ${
                            checked ? 'bg-violet-50 text-violet-900' : disabled ? 'opacity-40 cursor-not-allowed' : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div className={`w-4 h-4 rounded border flex-shrink-0 mt-0.5 flex items-center justify-center transition-colors ${
                            checked ? 'bg-violet-500 border-violet-500' : 'border-slate-300'
                          }`}>
                            {checked && <Check size={9} strokeWidth={3} className="text-white" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`text-[9px] font-bold px-1 py-0.5 rounded ${checked ? 'bg-violet-100 text-violet-600' : 'bg-slate-100 text-slate-500'}`}>
                                H{h.level}
                              </span>
                              <span className="text-xs font-semibold truncate">{h.text}</span>
                              {alreadyAssigned && (
                                <span className="text-[9px] font-bold text-emerald-600 bg-emerald-50 px-1 py-0.5 rounded">assigned</span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 mt-0.5">{h.fileTitle}</p>
                          </div>
                          {/* Preview button */}
                          <button
                            type="button"
                            onClick={e => { e.stopPropagation(); openPreview(h); }}
                            title="Preview content"
                            className="w-6 h-6 flex items-center justify-center rounded text-slate-400 hover:text-slate-600 hover:bg-white transition-colors flex-shrink-0"
                          >
                            <FileText size={11} strokeWidth={2.5} />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* After analysis: show results */}
                  {analysisRan && (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-2">
                        <div className="h-px flex-1 bg-slate-100" />
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">AI suggests</p>
                        <div className="h-px flex-1 bg-slate-100" />
                      </div>
                      {suggested.length === 0 ? (
                        <p className="text-xs text-slate-400 text-center py-2">AI found no strong matches — try different candidates</p>
                      ) : (
                        <div className="flex flex-col gap-1">
                          {suggested.map(h => (
                            <div key={hKey(h)}
                              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-100">
                              <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-emerald-100 text-emerald-700">H{h.level}</span>
                              <span className="flex-1 text-xs font-semibold text-emerald-900 min-w-0 truncate">{h.text}</span>
                              <span className="text-[9px] text-emerald-500 flex-shrink-0">{h.fileTitle}</span>
                              <button
                                type="button"
                                onClick={() => openPreview(h)}
                                className="w-5 h-5 flex items-center justify-center rounded text-emerald-500 hover:text-emerald-700 transition-colors"
                              >
                                <FileText size={10} strokeWidth={2.5} />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeSuggested(hKey(h))}
                                className="w-5 h-5 flex items-center justify-center rounded text-emerald-400 hover:text-rose-500 hover:bg-rose-50 transition-colors"
                              >
                                <X size={10} strokeWidth={2.5} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {analysisError && (
                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                      <AlertCircle size={12} strokeWidth={2.5} />
                      {analysisError}
                    </div>
                  )}
                </div>
              )}

              {/* ── Step 2: Pick Primary ─────────────────────────────────── */}
              {step === 2 && (
                <div className="p-5 flex flex-col gap-4">
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Pick the <span className="font-bold text-slate-700">primary heading</span> — the one whose content override will hold the merged content.
                    All others will be absorbed into it.
                  </p>

                  <div className="flex flex-col gap-2">
                    {suggested.map(h => {
                      const k = hKey(h);
                      const isPrimary = k === primaryHKey;
                      return (
                        <div key={k}
                          className={`flex items-center gap-3 px-4 py-3 rounded-xl border-2 cursor-pointer transition-all ${
                            isPrimary
                              ? 'border-violet-400 bg-violet-50'
                              : 'border-slate-100 hover:border-slate-200 bg-white'
                          }`}
                        >
                          {/* Primary radio */}
                          <div
                            onClick={() => setPrimaryHKey(k)}
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-colors flex-shrink-0 ${
                              isPrimary ? 'border-violet-500 bg-violet-500' : 'border-slate-300'
                            }`}
                          >
                            {isPrimary && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </div>

                          <div className="flex-1 min-w-0 cursor-pointer" onClick={() => setPrimaryHKey(k)}>
                            <div className="flex items-center gap-1.5">
                              <span className={`text-[9px] font-bold px-1 py-0.5 rounded ${isPrimary ? 'bg-violet-100 text-violet-600' : 'bg-slate-100 text-slate-500'}`}>
                                H{h.level}
                              </span>
                              {isPrimary && (
                                <span className="text-[9px] font-bold text-violet-600 flex items-center gap-0.5">
                                  <Star size={8} strokeWidth={2.5} /> PRIMARY
                                </span>
                              )}
                            </div>
                            <p className="text-sm font-semibold text-slate-800 mt-0.5 truncate">{h.text}</p>
                            <p className="text-[10px] text-slate-400">{h.fileTitle}</p>
                          </div>

                          {/* Preview */}
                          <button
                            type="button"
                            onClick={() => openPreview(h)}
                            title="Preview content"
                            className={`w-7 h-7 flex items-center justify-center rounded-lg transition-colors flex-shrink-0 ${
                              isPrimary ? 'text-violet-500 hover:bg-violet-100' : 'text-slate-400 hover:bg-slate-100'
                            }`}
                          >
                            <FileText size={13} strokeWidth={2.5} />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {suggested.length > 1 && primaryHKey && (
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      {suggested.length - 1} heading{suggested.length > 2 ? 's' : ''} will be absorbed into the primary —
                      they will stay visible in the heading panel but be removed from this topic.
                    </p>
                  )}
                </div>
              )}

              {/* ── Step 3: Content ──────────────────────────────────────── */}
              {step === 3 && (
                <div className="p-5 flex flex-col gap-4">
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Raw content from all selected headings merged under the primary.
                    Edit directly or <span className="font-bold text-slate-700">Refine</span> with AI.
                  </p>

                  {/* Toolbar */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={loadContent}
                      disabled={loadingContent || refining}
                      className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-emerald-200 bg-white text-emerald-700 text-[11px] font-bold hover:bg-emerald-50 transition-colors disabled:opacity-50"
                    >
                      {loadingContent ? <Loader2 size={11} className="animate-spin" /> : <FileText size={11} strokeWidth={2.5} />}
                      {loadingContent ? 'Loading…' : 'Reload'}
                    </button>
                    <button
                      type="button"
                      onClick={refine}
                      disabled={refining || loadingContent || !content.trim()}
                      className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-violet-200 bg-white text-violet-700 text-[11px] font-bold hover:bg-violet-50 transition-colors disabled:opacity-50"
                    >
                      {refining ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} strokeWidth={2.5} />}
                      {refining ? 'Refining…' : 'Refine with AI'}
                    </button>
                  </div>

                  <textarea
                    rows={12}
                    value={loadingContent ? '' : content}
                    onChange={e => setContent(e.target.value)}
                    disabled={loadingContent || refining}
                    placeholder={loadingContent ? 'Loading content…' : 'Content will appear here…'}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 outline-none focus:border-violet-300 resize-y transition-colors leading-relaxed font-mono disabled:opacity-60"
                  />
                </div>
              )}

              {/* ── Step 4: Comment ──────────────────────────────────────── */}
              {step === 4 && (
                <div className="p-5 flex flex-col gap-4">
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Write or generate a <span className="font-bold text-slate-700">comment</span> for this topic —
                    a short educator note summarising the key learning intent.
                  </p>

                  {/* Persona + nationality picker */}
                  <div className="flex flex-col gap-2 p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Persona</p>
                    {loadingPersonas ? (
                      <div className="flex items-center gap-2 text-slate-400 text-xs">
                        <Loader2 size={12} className="animate-spin" /> Loading personas…
                      </div>
                    ) : personas.length === 0 ? (
                      <p className="text-xs text-slate-400">No active personas found. Comment will be generated without one.</p>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        {personas.map(p => (
                          <label key={p.id}
                            className={`flex items-start gap-2.5 px-3 py-2 rounded-lg cursor-pointer border transition-colors ${
                              selectedPersona?.id === p.id
                                ? 'bg-violet-50 border-violet-200'
                                : 'bg-white border-slate-100 hover:border-slate-200'
                            }`}
                          >
                            <input
                              type="radio"
                              name="wizard-persona"
                              checked={selectedPersona?.id === p.id}
                              onChange={() => setSelectedPersona(p)}
                              className="mt-0.5 accent-violet-500 flex-shrink-0"
                            />
                            <div className="min-w-0">
                              <p className={`text-xs font-bold ${selectedPersona?.id === p.id ? 'text-violet-800' : 'text-slate-700'}`}>{p.persona} · {p.variant}</p>
                              {p.type && (
                                <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">{p.type}</p>
                              )}
                            </div>
                          </label>
                        ))}
                      </div>
                    )}

                    {/* Nationality */}
                    <div className="flex items-center gap-2 mt-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex-shrink-0">Nationality</label>
                      <input
                        type="text"
                        value={nationality}
                        onChange={e => setNationality(e.target.value)}
                        placeholder="e.g. Ghanaian"
                        className="flex-1 h-7 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 outline-none focus:border-violet-300 transition-colors"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={generateComment}
                    disabled={commenting}
                    className="self-start inline-flex items-center gap-1.5 h-7 px-3 rounded-lg border border-violet-200 bg-white text-violet-700 text-[11px] font-bold hover:bg-violet-50 transition-colors disabled:opacity-50"
                  >
                    {commenting ? <Loader2 size={11} className="animate-spin" /> : <MessageSquare size={11} strokeWidth={2.5} />}
                    {commenting ? 'Generating…' : 'Generate comment'}
                  </button>

                  <textarea
                    rows={6}
                    value={comment}
                    onChange={e => setComment(e.target.value)}
                    disabled={commenting}
                    placeholder="Write a comment for this topic or generate one with AI…"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 outline-none focus:border-violet-300 resize-y transition-colors leading-relaxed disabled:opacity-60"
                  />
                </div>
              )}

            </motion.div>
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="flex items-center gap-2 px-5 py-3.5 border-t border-slate-100 flex-shrink-0">
          {/* Back */}
          {step > 1 && (
            <button
              type="button"
              onClick={() => goTo((step - 1) as Step, -1)}
              disabled={submitting}
              className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 transition-colors disabled:opacity-50"
            >
              <ChevronLeft size={13} strokeWidth={2.5} /> Back
            </button>
          )}

          <div className="flex-1" />

          {/* Analyse (step 1) */}
          {step === 1 && (
            <button
              type="button"
              onClick={analyse}
              disabled={candidates.size === 0 || analyzing}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-violet-500 text-white text-xs font-bold hover:bg-violet-600 transition-colors disabled:opacity-50"
            >
              {analyzing ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} strokeWidth={2.5} />}
              {analyzing ? 'Analysing…' : `Analyse ${candidates.size > 0 ? `(${candidates.size})` : ''}`}
            </button>
          )}

          {/* Submit (from step 1 after analysis, through all steps) */}
          {canSubmit && (
            <button
              type="button"
              onClick={submit}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 text-xs font-bold hover:bg-emerald-100 transition-colors disabled:opacity-50"
            >
              {submitting ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} strokeWidth={3} />}
              Submit
            </button>
          )}

          {/* Next */}
          {step < 4 && (
            <button
              type="button"
              onClick={() => {
                if (step === 1 && !analysisRan) return;
                if (step === 2 && !primaryHKey) return;
                goTo((step + 1) as Step, 1);
              }}
              disabled={
                (step === 1 && (!analysisRan || suggested.length === 0)) ||
                (step === 2 && !primaryHKey) ||
                submitting
              }
              className="inline-flex items-center gap-1 h-8 px-3.5 rounded-lg bg-violet-500 text-white text-xs font-bold hover:bg-violet-600 transition-colors disabled:opacity-50"
            >
              Next <ChevronRight size={13} strokeWidth={2.5} />
            </button>
          )}

          {/* Done (step 4) */}
          {step === 4 && (
            <button
              type="button"
              onClick={submit}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-violet-500 text-white text-xs font-bold hover:bg-violet-600 transition-colors disabled:opacity-50"
            >
              {submitting ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} strokeWidth={3} />}
              {submitting ? 'Saving…' : 'Done'}
            </button>
          )}
        </div>
      </div>

      {/* ── Content preview overlay ───────────────────────────────────────── */}
      <AnimatePresence>
        {previewH && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-10 flex items-center justify-center p-6 bg-black/50"
            onClick={() => setPreviewH(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={e => e.stopPropagation()}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-xl flex flex-col overflow-hidden"
              style={{ maxHeight: '75vh' }}
            >
              <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100">
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">H{previewH.level}</span>
                <h4 className="flex-1 text-sm font-bold text-slate-800 truncate">{previewH.text}</h4>
                <p className="text-[10px] text-slate-400 flex-shrink-0">{previewH.fileTitle}</p>
                <button onClick={() => setPreviewH(null)}
                  className="w-6 h-6 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors">
                  <X size={13} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4">
                {previewLoading ? (
                  <div className="flex items-center justify-center py-8 gap-2 text-slate-400">
                    <Loader2 size={16} className="animate-spin" />
                    <span className="text-xs">Loading…</span>
                  </div>
                ) : (
                  <pre className="text-xs text-slate-600 whitespace-pre-wrap leading-relaxed font-mono">
                    {previewSlice}
                  </pre>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
