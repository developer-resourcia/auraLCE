import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Chapter } from '../types';
import { X, Plus, Trash2, Target, Lightbulb, FileJson, AlertCircle, CheckCircle2 } from 'lucide-react';

interface Props {
  open: boolean;
  unitTitle: string;
  onClose: () => void;
  onSubmit: (chapter: Chapter) => void;
  initialChapter?: Chapter; // when provided, modal runs in edit mode
}

const uid = (prefix: string) => `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

const buildChapter = (
  title: string,
  description: string,
  objectives: string[],
  prerequisites: string[],
): Chapter => ({
  id: uid('chapter'),
  title: title.trim(),
  description: description.trim() || undefined,
  objectives: objectives.map(o => o.trim()).filter(Boolean),
  prerequisites: prerequisites.map(o => o.trim()).filter(Boolean),
  videoUrl: '',
  slideContent: [],
  practiceQuestions: [],
  exerciseQuestions: [],
  isLocked: false,
  sections: [],
});

const BulletList: React.FC<{
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
  accent: string;
}> = ({ items, onChange, placeholder, accent }) => (
  <div className="space-y-2">
    {items.map((item, i) => (
      <div key={i} className="flex items-center gap-2">
        <span className={`text-sm font-bold w-6 ${accent}`}>{i + 1}.</span>
        <input
          value={item}
          onChange={e => {
            const next = [...items];
            next[i] = e.target.value;
            onChange(next);
          }}
          placeholder={placeholder}
          className="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-white outline-none focus:border-indigo-500 text-sm"
        />
        <button
          onClick={() => onChange(items.filter((_, idx) => idx !== i))}
          className="w-9 h-9 rounded-lg text-rose-500 hover:bg-rose-50 flex items-center justify-center"
        >
          <Trash2 size={14} />
        </button>
      </div>
    ))}
    <button
      onClick={() => onChange([...items, ''])}
      className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-600"
    >
      <Plus size={14} strokeWidth={3} /> Add
    </button>
  </div>
);

export const ChapterFormModal: React.FC<Props> = ({ open, unitTitle, onClose, onSubmit, initialChapter }) => {
  const isEdit = !!initialChapter;
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [objectives, setObjectives] = useState<string[]>(['']);
  const [prerequisites, setPrerequisites] = useState<string[]>(['']);

  const [jsonPanelOpen, setJsonPanelOpen] = useState(false);
  const [jsonRaw, setJsonRaw] = useState('');
  const [jsonErr, setJsonErr] = useState<string | null>(null);
  const [jsonOk, setJsonOk] = useState(false);
  const jsonRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) {
      setJsonPanelOpen(false);
      setJsonRaw('');
      setJsonErr(null);
      setJsonOk(false);
      return;
    }
    if (initialChapter) {
      setTitle(initialChapter.title ?? '');
      setDescription(initialChapter.description ?? '');
      setObjectives(initialChapter.objectives?.length ? [...initialChapter.objectives] : ['']);
      setPrerequisites(initialChapter.prerequisites?.length ? [...initialChapter.prerequisites] : ['']);
    } else {
      setTitle('');
      setDescription('');
      setObjectives(['']);
      setPrerequisites(['']);
    }
  }, [open, initialChapter]);

  const reset = () => {
    setTitle('');
    setDescription('');
    setObjectives(['']);
    setPrerequisites(['']);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const openJsonPanel = () => {
    setJsonRaw('');
    setJsonErr(null);
    setJsonOk(false);
    setJsonPanelOpen(true);
    setTimeout(() => jsonRef.current?.focus(), 50);
  };

  const applyJson = () => {
    setJsonErr(null);
    setJsonOk(false);
    let parsed: any;
    try {
      parsed = JSON.parse(jsonRaw.trim());
    } catch {
      setJsonErr('Invalid JSON — check for missing commas, brackets, or quotes.');
      return;
    }
    if (typeof parsed !== 'object' || Array.isArray(parsed) || !parsed) {
      setJsonErr('Expected a JSON object at the top level.');
      return;
    }
    const hasUsable = parsed.description || Array.isArray(parsed.objectives) || Array.isArray(parsed.prerequisites) || parsed.title;
    if (!hasUsable) {
      setJsonErr('No recognised fields found. Expected description, objectives, prerequisites, or title.');
      return;
    }
    if (parsed.title && typeof parsed.title === 'string') setTitle(parsed.title);
    if (typeof parsed.description === 'string') setDescription(parsed.description);
    if (Array.isArray(parsed.objectives)) {
      const items = parsed.objectives.map((o: unknown) => String(o ?? '')).filter(Boolean);
      setObjectives(items.length ? items : ['']);
    }
    if (Array.isArray(parsed.prerequisites)) {
      const items = parsed.prerequisites.map((p: unknown) => String(p ?? '')).filter(Boolean);
      setPrerequisites(items.length ? items : ['']);
    }
    setJsonOk(true);
    setTimeout(() => {
      setJsonPanelOpen(false);
      setJsonOk(false);
      setJsonRaw('');
    }, 900);
  };

  const canSubmit = title.trim().length > 0;

  const handleSubmit = () => {
    if (!canSubmit) return;
    if (isEdit && initialChapter) {
      onSubmit({
        ...initialChapter,
        title: title.trim(),
        description: description.trim() || undefined,
        objectives: objectives.map(o => o.trim()).filter(Boolean),
        prerequisites: prerequisites.map(o => o.trim()).filter(Boolean),
      });
    } else {
      onSubmit(buildChapter(title, description, objectives, prerequisites));
    }
    reset();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-stretch md:items-center justify-center md:p-6"
          onClick={handleClose}
        >
          <motion.div
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            onClick={e => e.stopPropagation()}
            className="bg-white w-full md:max-w-2xl md:max-h-[90vh] md:rounded-[2rem] shadow-2xl flex flex-col"
          >
            <div className="flex items-center justify-between gap-3 p-5 md:p-6 border-b border-slate-100 flex-shrink-0">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-1">
                  {isEdit ? 'EDIT CHAPTER IN' : 'NEW CHAPTER IN'} {unitTitle.toUpperCase()}
                </p>
                <h2 className="text-2xl font-bold text-slate-800">{isEdit ? 'Edit a Chapter' : 'Add a Chapter'}</h2>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  onClick={openJsonPanel}
                  title="Import from JSON"
                  className="h-9 px-3 rounded-xl flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                >
                  <FileJson size={15} strokeWidth={2.5} />
                  Import JSON
                </button>
                <button
                  onClick={handleClose}
                  className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <AnimatePresence>
              {jsonPanelOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="overflow-hidden flex-shrink-0"
                >
                  <div className="px-5 md:px-6 py-4 bg-slate-50 border-b border-slate-100">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                      Paste JSON — fields loaded into form
                    </p>
                    <textarea
                      ref={jsonRef}
                      value={jsonRaw}
                      onChange={e => { setJsonRaw(e.target.value); setJsonErr(null); setJsonOk(false); }}
                      rows={6}
                      spellCheck={false}
                      placeholder={'{\n  "description": "...",\n  "objectives": ["...", "..."],\n  "prerequisites": ["..."]\n}'}
                      className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-white outline-none text-xs font-mono text-slate-800 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 resize-none transition-all"
                    />
                    {jsonErr && (
                      <div className="flex items-start gap-2 mt-2 text-rose-600 text-xs font-medium">
                        <AlertCircle size={13} className="mt-0.5 flex-shrink-0" />
                        {jsonErr}
                      </div>
                    )}
                    {jsonOk && (
                      <div className="flex items-center gap-2 mt-2 text-emerald-600 text-xs font-bold">
                        <CheckCircle2 size={13} />
                        Fields loaded
                      </div>
                    )}
                    <div className="flex items-center justify-end gap-2 mt-3">
                      <button
                        onClick={() => setJsonPanelOpen(false)}
                        className="h-8 px-3 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-200 transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={applyJson}
                        disabled={!jsonRaw.trim()}
                        className="h-8 px-4 rounded-lg text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 transition-colors"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="overflow-y-auto flex-1 p-5 md:p-6 space-y-6">
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Title *</span>
                <input
                  autoFocus
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="e.g. Adding Fractions"
                  className="mt-2 w-full px-4 py-3 rounded-2xl border-2 border-slate-100 focus:border-indigo-500 outline-none font-medium text-slate-800"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Description</span>
                <textarea
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  rows={3}
                  placeholder="What is this chapter about?"
                  className="mt-2 w-full px-4 py-3 rounded-2xl border-2 border-slate-100 focus:border-indigo-500 outline-none font-medium text-slate-800 resize-none"
                />
              </label>

              <div>
                <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600 mb-3">
                  <Target size={14} /> What You'll Learn
                </span>
                <BulletList
                  items={objectives}
                  onChange={setObjectives}
                  placeholder="You will be able to..."
                  accent="text-emerald-500"
                />
              </div>

              <div>
                <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 mb-3">
                  <Lightbulb size={14} /> What You Should Know Already
                </span>
                <BulletList
                  items={prerequisites}
                  onChange={setPrerequisites}
                  placeholder="e.g. Basic addition"
                  accent="text-amber-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 p-5 md:p-6 border-t border-slate-100 flex-shrink-0 bg-white rounded-b-[2rem]">
              <button
                onClick={handleClose}
                className="h-12 px-5 rounded-2xl font-bold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmit}
                disabled={!canSubmit}
                className="h-12 px-6 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white font-bold shadow-lg shadow-indigo-500/30 disabled:opacity-40 disabled:shadow-none transition-opacity"
              >
                {isEdit ? 'Save Changes' : 'Create Chapter'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
