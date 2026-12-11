import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ClipboardList,
  Clock,
  Download,
  FileJson,
  FolderOpen,
  Loader2,
  Play,
  Plus,
  Save,
  Target,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { listDemoRows, saveDemoRow, type DemoRow } from '../../utils/demoStore';
import { parseQuestionsJson, triggerJsonDownload } from '../utils/questionImport';
import {
  blankQuestion,
  QuestionEditor,
  type DraftQuestion,
} from './QuestionComponents';
import { QuestionPreview } from './QuestionPreview';

type PracticeQuestion = DraftQuestion & { id: string };

type PracticeDocument = {
  durationMins: number;
  questions: PracticeQuestion[];
};

const localId = () =>
  globalThis.crypto?.randomUUID?.() ?? `practice-${Date.now()}-${Math.random().toString(36).slice(2)}`;

const newQuestion = (): PracticeQuestion => ({ ...blankQuestion(), id: localId() });

const normalizeQuestion = (value: any): PracticeQuestion => {
  const options = Array.isArray(value?.options)
    ? [...value.options.map(String), '', '', '', ''].slice(0, 4)
    : ['', '', '', ''];
  const filledCount = options.filter(option => option.trim()).length;
  return {
    id: typeof value?.id === 'string' && value.id.trim() ? value.id : localId(),
    question: typeof value?.question === 'string' ? value.question : '',
    imageUrl: typeof value?.imageUrl === 'string' ? value.imageUrl : '',
    options,
    correctAnswer:
      Number.isInteger(value?.correctAnswer) &&
      value.correctAnswer >= 0 &&
      value.correctAnswer < Math.max(1, filledCount)
        ? value.correctAnswer
        : 0,
    explanation: typeof value?.explanation === 'string' ? value.explanation : '',
  };
};

const readDocument = (contents: Record<string, unknown>): PracticeDocument => ({
  durationMins:
    typeof contents.durationMins === 'number' && contents.durationMins >= 1
      ? Math.min(180, Math.round(contents.durationMins))
      : 30,
  questions: Array.isArray(contents.questions) ? contents.questions.map(normalizeQuestion) : [],
});

const serializeDocument = (
  durationMins: number,
  questions: PracticeQuestion[],
): Record<string, unknown> => ({
  durationMins,
  questions: questions.map(question => ({
    id: question.id,
    question: question.question.trim(),
    imageUrl: question.imageUrl?.trim() || '',
    options: question.options.map(option => option.trim()),
    correctAnswer: question.correctAnswer,
    explanation: question.explanation?.trim() || '',
  })),
});

const validQuestions = (questions: PracticeQuestion[]) =>
  questions.filter(
    question =>
      question.question.trim() &&
      question.options.filter(option => option.trim()).length >= 2,
  );

export const StandalonePracticePage: React.FC = () => {
  const { user } = useAuth();
  const uploadRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('Untitled Practice');
  const [durationMins, setDurationMins] = useState(30);
  const [questions, setQuestions] = useState<PracticeQuestion[]>([newQuestion()]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [rows, setRows] = useState<DemoRow[]>([]);
  const [showLibrary, setShowLibrary] = useState(false);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const complete = validQuestions(questions).length;

  const loadLibrary = async () => {
    if (!user?.id) return;
    setLibraryLoading(true);
    try {
      setRows(await listDemoRows(user.id, 'Practice'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not load Practice documents.');
    } finally {
      setLibraryLoading(false);
    }
  };

  useEffect(() => {
    void loadLibrary();
  }, [user?.id]);

  const markChanged = () => setSaved(false);

  const save = async () => {
    if (!user?.id || saving) return;
    setSaving(true);
    try {
      const row = await saveDemoRow({
        id: currentId,
        userId: user.id,
        kind: 'Practice',
        title,
        contents: serializeDocument(durationMins, questions),
      });
      setCurrentId(row.id);
      setRows(current => [row, ...current.filter(item => item.id !== row.id)]);
      setSaved(true);
      toast.success('Practice saved.');
      window.setTimeout(() => setSaved(false), 2200);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save this Practice.');
    } finally {
      setSaving(false);
    }
  };

  const openDocument = (row: DemoRow) => {
    const document = readDocument(row.contents);
    setTitle(row.title);
    setDurationMins(document.durationMins);
    setQuestions(document.questions.length ? document.questions : [newQuestion()]);
    setCurrentId(row.id);
    setSaved(false);
    setShowLibrary(false);
  };

  const createNew = () => {
    setTitle('Untitled Practice');
    setDurationMins(30);
    setQuestions([newQuestion()]);
    setCurrentId(null);
    setSaved(false);
    setShowLibrary(false);
  };

  const importFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = parseQuestionsJson(String(reader.result)).map(normalizeQuestion);
        setQuestions(imported);
        markChanged();
        toast.success(`${imported.length} questions imported.`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Could not import this file.');
      }
    };
    reader.readAsText(file);
  };

  if (showPreview) {
    return (
      <div className="fixed inset-0 z-[70] overflow-y-auto bg-slate-50">
        <QuestionPreview
          onExit={() => setShowPreview(false)}
          chapterTitle={title}
          unitTitle=""
          subjectName="Standalone Practice"
          timeLimitMins={durationMins}
          questions={validQuestions(questions).map(question => ({
            id: question.id,
            question: question.question.trim(),
            imageUrl: question.imageUrl?.trim() || undefined,
            options: question.options.map(option => option.trim()),
            correctAnswer: question.correctAnswer,
            explanation: question.explanation?.trim() || '',
          }))}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-emerald-50/50 via-white to-white">
      <input ref={uploadRef} type="file" accept=".json,application/json" className="hidden" onChange={importFile} />
      <div className="mx-auto max-w-5xl px-4 py-6 pb-32 md:px-6 md:py-8">
        <section className="mb-6 overflow-hidden rounded-[2rem] border border-emerald-100 bg-white shadow-lg shadow-emerald-100/40">
          <div className="bg-gradient-to-r from-emerald-600 to-teal-600 px-6 py-5 text-white md:px-8">
            <div className="flex items-center gap-4">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15">
                <ClipboardList size={24} strokeWidth={2.4} />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-100">Standalone authoring</p>
                <h1 className="text-2xl font-extrabold">Practice</h1>
              </div>
            </div>
          </div>
          <div className="p-6 md:p-8">
            <label className="block">
              <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-500">Practice title</span>
              <input
                value={title}
                onChange={event => { setTitle(event.target.value); markChanged(); }}
                maxLength={200}
                className="w-full rounded-xl border-2 border-slate-100 bg-slate-50/60 px-4 py-3 text-sm font-bold text-slate-900 outline-none transition focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100"
              />
            </label>
          </div>
        </section>

        <div className="sticky top-3 z-30 mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white/90 p-2 shadow-lg shadow-slate-200/40 backdrop-blur-xl">
          <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3">
            <Target size={14} className="text-emerald-600" />
            <span className="text-sm font-black text-slate-900">{questions.length}</span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Questions</span>
          </div>
          <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3">
            <Check size={14} className="text-indigo-600" />
            <span className="text-sm font-black text-slate-900">{complete}</span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Ready</span>
          </div>
          <label className="flex h-10 items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3">
            <Clock size={14} className="text-slate-400" />
            <input
              type="number"
              min={1}
              max={180}
              value={durationMins}
              onChange={event => {
                setDurationMins(Math.max(1, Math.min(180, Number(event.target.value) || 30)));
                markChanged();
              }}
              className="w-11 bg-transparent text-center text-sm font-black text-slate-900 outline-none"
            />
            <span className="text-[10px] font-bold uppercase text-slate-400">min</span>
          </label>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={() => { setShowLibrary(true); void loadLibrary(); }} title="Open saved Practice" className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-600">
              <FolderOpen size={17} />
            </button>
            <button type="button" onClick={() => uploadRef.current?.click()} title="Import questions JSON" className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-600">
              <Upload size={17} />
            </button>
            <button type="button" onClick={() => triggerJsonDownload(questions as any, 'standalone-practice.json')} title="Download questions JSON" className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-600">
              <Download size={17} />
            </button>
            <button type="button" onClick={() => setShowPreview(true)} disabled={!complete} title="Preview student view" className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-200 disabled:cursor-not-allowed disabled:opacity-40">
              <Play size={16} />
            </button>
            <button type="button" onClick={() => void save()} disabled={saving} title="Save Practice" className={`grid h-10 w-10 place-items-center rounded-xl text-white shadow-md disabled:opacity-60 ${saved ? 'bg-emerald-500' : 'bg-slate-900'}`}>
              {saving ? <Loader2 size={17} className="animate-spin" /> : saved ? <Check size={17} /> : <Save size={17} />}
            </button>
          </div>
        </div>

        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-lg font-extrabold text-slate-900">Practice questions</p>
            <p className="text-sm text-slate-500">Create and edit each question manually.</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => { setQuestions(current => [...current, newQuestion()]); markChanged(); }} className="flex h-9 items-center gap-2 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-700">
              <Plus size={14} /> Add question
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {questions.map((question, index) => (
            <QuestionEditor
              key={question.id}
              question={question}
              index={index}
              groupKey="standalone-practice"
              showExplanation
              r2Folder={`Practice/${user?.id ?? 'unavailable'}/Questions`}
              onChange={updated => {
                setQuestions(current => current.map(item => item.id === question.id ? { ...updated, id: question.id } : item));
                markChanged();
              }}
              onRemove={() => {
                setQuestions(current => current.filter(item => item.id !== question.id));
                markChanged();
              }}
            />
          ))}
          {questions.length === 0 && (
            <button type="button" onClick={() => setQuestions([newQuestion()])} className="w-full rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 px-6 py-12 text-sm font-bold text-emerald-700 hover:bg-emerald-50">
              Add your first question
            </button>
          )}
        </div>
      </div>

      <AnimatePresence>
        {showLibrary && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowLibrary(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-sm">
            <motion.div initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 12, opacity: 0 }} onClick={event => event.stopPropagation()} className="flex max-h-[80vh] w-full max-w-xl flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Aura Practice</p>
                  <h2 className="text-xl font-extrabold text-slate-900">Your practice banks</h2>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={createNew} className="flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white"><Plus size={14} /> New</button>
                  <button type="button" onClick={() => setShowLibrary(false)} className="grid h-9 w-9 place-items-center rounded-xl bg-slate-100 text-slate-500"><X size={16} /></button>
                </div>
              </div>
              <div className="overflow-y-auto p-5">
                {libraryLoading ? (
                  <Loader2 className="mx-auto my-10 animate-spin text-emerald-600" />
                ) : rows.length ? (
                  <div className="space-y-2">
                    {rows.map(row => (
                      <button key={row.id} type="button" onClick={() => openDocument(row)} className={`w-full rounded-2xl border p-4 text-left hover:border-emerald-300 hover:bg-emerald-50/40 ${row.id === currentId ? 'border-emerald-300 bg-emerald-50/60' : 'border-slate-200'}`}>
                        <div className="flex items-center justify-between gap-3">
                          <p className="truncate text-sm font-extrabold text-slate-900">{row.title}</p>
                          {row.id === currentId && <span className="rounded-full bg-emerald-100 px-2 py-1 text-[10px] font-bold uppercase text-emerald-700">Open</span>}
                        </div>
                        <p className="mt-1 text-xs text-slate-400">Updated {new Date(row.updated_at).toLocaleString()}</p>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 px-6 py-12 text-center">
                    <FileJson size={28} className="mx-auto mb-3 text-slate-300" />
                    <p className="text-sm font-bold text-slate-700">No saved practice banks yet</p>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
