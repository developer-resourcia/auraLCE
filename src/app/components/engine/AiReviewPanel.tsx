import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, Check, CheckCheck, ChevronRight, Clock, Code2, Copy, Eye, FileCheck2, GitCompareArrows, Hash, Lightbulb, MessageSquare, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import { QuestionImage } from '../QuestionImage';
import { renderQuestionText } from '../../utils/questionText';
import { detectCartridge } from '../cartridges/cartridgeRegistry';
import { ResourceDocView } from './ResourceDocView';
import { LessonPartView } from './LessonPartView';
import { ObjectivesPartView } from './ObjectivesPartView';
import { applyReviewedOutput, createReviewSample, reviewChanges, REVIEW_STAGES, validateReviewOutput } from '../../../utils/engineReview';
import { normalizeQuestionBloomType } from '../../../utils/questionSchema';
import type { EngineStage } from '../../../utils/engineValidation';

type ReviewTab = 'changes' | 'preview' | 'json';
type Decision = 'pending' | 'approved' | 'declined' | 'changes-requested';
const formatValue = (value: unknown) => value === undefined ? 'Not present' : typeof value === 'string' ? value : JSON.stringify(value, null, 2);
const fieldLabel = (path: (string | number)[]) => path.map(key => typeof key === 'number' ? `Item ${key + 1}` : key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')).join(' / ') || 'Document';

export const ReviewComparison: React.FC<{ proposal: React.ReactNode; existing: React.ReactNode; flat?: boolean; mobileSide?: 'proposal' | 'existing'; onMobileSideChange?: (side: 'proposal' | 'existing') => void }> = ({ proposal, existing, flat = false, mobileSide: controlledSide, onMobileSideChange }) => {
  const [localSide, setLocalSide] = useState<'proposal' | 'existing'>('proposal');
  const mobileSide = controlledSide ?? localSide;
  const setMobileSide = onMobileSideChange ?? setLocalSide;
  const proposalRef = useRef<HTMLDivElement>(null);
  const existingRef = useRef<HTMLDivElement>(null);
  const syncScroll = (source: HTMLDivElement, target: HTMLDivElement | null) => {
    if (!target) return;
    const range = source.scrollHeight - source.clientHeight;
    const position = range > 0 ? source.scrollTop / range : 0;
    const next = position * (target.scrollHeight - target.clientHeight);
    if (Math.abs(target.scrollTop - next) > 1) target.scrollTop = next;
  };
  return <div className={flat ? 'flex min-h-0 flex-1 flex-col' : 'space-y-3'}>
    <div className={`${onMobileSideChange ? 'hidden md:flex' : 'flex'} shrink-0 flex-wrap items-center justify-between gap-3 lg:hidden`}>
      <div className="flex gap-1 lg:hidden" role="group" aria-label="Comparison content">
        {(['proposal', 'existing'] as const).map(side => <button key={side} type="button" aria-pressed={mobileSide === side} onClick={() => setMobileSide(side)} className={`rounded-md px-3 py-2 text-xs ${mobileSide === side ? 'bg-blue-400/15 text-blue-200' : 'text-slate-400'}`}>{side === 'proposal' ? 'AI' : 'Existing'}</button>)}
      </div>
    </div>
    <div className={flat ? 'grid min-h-0 min-w-0 flex-1 lg:grid-cols-2' : 'grid min-w-0 gap-4 lg:grid-cols-2'}>
      <section aria-label="AI proposal" className={`min-h-0 min-w-0 flex-col overflow-hidden ${flat ? 'flex flex-col lg:border-r lg:border-white/10' : 'rounded-lg border border-blue-400/30'} ${mobileSide === 'proposal' ? '' : 'hidden lg:flex'}`}>
        <div ref={proposalRef} onScroll={event => syncScroll(event.currentTarget, existingRef.current)} className={flat ? 'min-h-0 flex-1 overflow-auto bg-[#161618]' : 'max-h-[55dvh] overflow-auto'}>{proposal}</div>
      </section>
      <section aria-label="Existing content" className={`min-h-0 min-w-0 flex-col overflow-hidden ${flat ? 'flex flex-col' : 'rounded-lg border border-white/10'} ${mobileSide === 'existing' ? '' : 'hidden lg:flex'}`}>
        <div ref={existingRef} onScroll={event => syncScroll(event.currentTarget, proposalRef.current)} className={flat ? 'min-h-0 flex-1 overflow-auto bg-[#161618]' : 'max-h-[55dvh] overflow-auto'}>{existing}</div>
      </section>
    </div>
  </div>;
};

const ComparisonJson: React.FC<{ raw: string; other: string; proposal: boolean }> = ({ raw, other, proposal }) => {
  const otherLines = new Set(other.split('\n'));
  return <pre className="min-w-0 bg-[#101214] py-4 text-[11px] leading-6 text-slate-300"><code>{raw.split('\n').map((line, index) => <span key={index} className={`block min-w-max px-4 ${otherLines.has(line) ? '' : proposal ? 'bg-blue-400/10 text-blue-200' : 'bg-amber-400/10 text-amber-200'}`}>{line || ' '}{'\n'}</span>)}</code></pre>;
};

const QuestionPreview: React.FC<{ questions: any[]; showBloomType?: boolean; reviewHighlight?: { keys: string[]; side: 'ai' | 'existing' } }> = ({ questions, showBloomType = false, reviewHighlight }) => {
  const list = Array.isArray(questions) ? questions : [];
  return (
    <ol className="divide-y divide-white/[0.05]">
      {list.map((question, index) => {
        const changed = reviewHighlight?.keys.includes(String(index));
        const options = Array.isArray(question?.options) ? question.options : [];
        const bloomType = showBloomType ? normalizeQuestionBloomType(question?.type) : undefined;
        return (
          <li
            key={question?.id ?? index}
            data-review-change={changed ? reviewHighlight?.side : undefined}
            className={`group/q scroll-mt-4 py-4 first:pt-1 ${changed ? reviewHighlight?.side === 'ai' ? 'my-2 rounded-lg border border-green-400/60 px-3' : 'my-2 rounded-lg border border-red-400/60 px-3' : ''}`}
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 grid h-6 w-6 flex-shrink-0 place-items-center rounded-full bg-white/[0.06] text-[11px] font-bold tabular-nums text-slate-300">{index + 1}</span>
              <div className="min-w-0 flex-1">
                {bloomType && (
                  <div className="mb-1.5">
                    <span className="inline-flex items-center rounded-md border border-violet-400/35 bg-transparent px-2 py-0.5 text-[10.5px] font-semibold tracking-wide text-violet-200">
                      {bloomType}
                    </span>
                  </div>
                )}
                <div className="flex items-start gap-2">
                  <p data-review-value="" className="min-w-0 flex-1 whitespace-pre-line text-[13.5px] font-medium leading-relaxed text-slate-100">
                    {question?.question ? renderQuestionText(String(question.question)) : <span className="italic text-slate-600">No question text</span>}
                  </p>
                </div>
                {question?.imageUrl && (
                  <div className="mt-2.5 max-w-md">
                    <QuestionImage
                      imageUrl={question.imageUrl}
                      question={question.question}
                      eyebrow={`Question ${index + 1}`}
                      resetKey={question.id ?? String(index)}
                      boxClassName="rounded-xl border border-white/[0.08] bg-black/20 p-2 flex justify-center"
                      imgClassName="max-h-48 object-contain rounded-lg"
                    />
                  </div>
                )}
                <ul className="mt-2.5 grid gap-1">
                  {options.map((option: string, optionIndex: number) => {
                    const correct = optionIndex === question?.correctAnswer;
                    return (
                      <li key={optionIndex} className={`flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] ${correct ? 'bg-emerald-500/10 text-emerald-100' : 'text-slate-300'}`}>
                        <span className={`mt-[1px] grid h-[18px] w-[18px] flex-shrink-0 place-items-center rounded-full text-[10px] font-bold ${correct ? 'bg-emerald-400 text-slate-950' : 'bg-white/[0.06] text-slate-400'}`}>
                          {String.fromCharCode(65 + optionIndex)}
                        </span>
                        <span data-review-value="" className="min-w-0 flex-1 break-words">{option ? renderQuestionText(String(option)) : <span className="italic text-slate-600">Empty option</span>}</span>
                        {correct && <Check size={14} strokeWidth={2.5} aria-label="Correct answer" className="mt-0.5 flex-shrink-0 text-emerald-400" />}
                      </li>
                    );
                  })}
                </ul>
                {String(question?.explanation ?? '').trim() && (
                  <p className="mt-2 flex gap-1.5 text-[12.5px] leading-relaxed text-slate-400">
                    <Lightbulb size={13} className="mt-[3px] flex-shrink-0 text-amber-300/80" />
                    <span data-review-value="" className="whitespace-pre-line">{renderQuestionText(String(question.explanation))}</span>
                  </p>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
};

const ProposalPreviewContent: React.FC<{ stage: EngineStage; value: any; chapter: string; kindLabel?: string; partTitle?: string; segmentTitle?: string; reviewHighlight?: { keys: string[]; side: 'ai' | 'existing' } }> = ({ stage, value, chapter, kindLabel = 'Resource', partTitle, segmentTitle, reviewHighlight }) => {
  const partQuestions = (entries: any[]) => (
    <div className="rounded-xl bg-white/[0.02] px-4 ring-1 ring-white/[0.05]">
      <QuestionPreview questions={entries} />
    </div>
  );
  if (stage === 'Resource') {
    const detectedLabel = value && typeof value === 'object' && !Array.isArray(value) ? detectCartridge(value)?.label ?? kindLabel : kindLabel;
    return (
      <div className="mx-auto max-w-3xl">
        <ResourceDocView content={value} title={value?.title ?? chapter} description="" kindLabel={detectedLabel} reviewHighlight={reviewHighlight} onEdit={() => {}} />
      </div>
    );
  }
  if (stage === 'Practice' || stage === 'Quiz') {
    const list = Array.isArray(value) ? value : [];
    return (
      <div className="mx-auto max-w-3xl space-y-8">
        <section className="scroll-mt-4 space-y-8">
          <div className="scroll-mt-4">
            <div className="mb-3 flex items-center gap-2.5">
              <span className="grid h-6 min-w-6 flex-shrink-0 place-items-center rounded-full bg-cyan-500/15 px-1 text-[11px] font-bold tabular-nums text-cyan-300 ring-1 ring-cyan-400/30">1</span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Chapter</p>
                  <span className="text-[11px] text-slate-500">
                    {list.length} {list.length === 1 ? 'question' : 'questions'}
                  </span>
                  {stage === 'Practice' && (
                    <span className="flex items-center gap-1 text-[11px] text-slate-500"><Clock size={11} /> No time limit</span>
                  )}
                </div>
                <h2 className="truncate text-base font-semibold text-slate-100">{chapter || 'Untitled chapter'}</h2>
              </div>
            </div>
            <div className="ml-3 border-l border-white/[0.08] pl-5">
              {list.length === 0 ? (
                <p className="py-1 text-xs italic text-slate-600">No {stage === 'Practice' ? 'practice questions' : 'quiz bank questions'} for this chapter yet.</p>
              ) : (
                <QuestionPreview questions={list} showBloomType reviewHighlight={reviewHighlight} />
              )}
            </div>
          </div>
        </section>
      </div>
    );
  }
  if (stage === 'Lesson') return <LessonPartView part={{ title: partTitle || 'Find the hundreds', description: '', max_duration_minutes: 10, contents: value }} index={0} total={1} chapterTitle={chapter} path={[0, 'chapters', 0, 'parts', 0]} onEdit={() => {}} renderQuestions={partQuestions} />;
  if (stage === 'Present') return <ObjectivesPartView part={{ title: partTitle || 'Find the hundreds', objectives: [{ title: segmentTitle || 'A digit’s position', contents: value }] }} index={0} total={1} chapterTitle={chapter} path={[0, 'chapters', 0, 'parts', 0]} onEdit={() => {}} renderQuestions={partQuestions} />;
  const units = Array.isArray(value) ? value : [];
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      {units.map((unit: any, ui: number) => (
        <section key={unit?.id ?? ui} className="scroll-mt-4">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="grid h-6 w-6 flex-shrink-0 place-items-center rounded-full bg-cyan-500/15 text-[11px] font-bold tabular-nums text-cyan-300 ring-1 ring-cyan-400/30">{ui + 1}</span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Unit {ui + 1}</p>
              <h2 className="truncate text-base font-semibold text-slate-100">{unit?.unit || unit?.title || 'Untitled unit'}</h2>
            </div>
          </div>
          <div className="ml-3 space-y-5 border-l border-white/[0.08] pl-5">
            {(Array.isArray(unit?.chapters) ? unit.chapters : []).map((chapterValue: any, ci: number) => {
              const chapterDesc = typeof chapterValue?.description === 'string' ? chapterValue.description.trim() : '';
              const chapterObjectives = Array.isArray(chapterValue?.objectives) ? chapterValue.objectives.filter((x: any) => typeof x === 'string' && x.trim()) : [];
              const chapterPrerequisites = Array.isArray(chapterValue?.prerequisites) ? chapterValue.prerequisites.filter((x: any) => typeof x === 'string' && x.trim()) : [];
              const chapterTopics = Array.isArray(chapterValue?.topics) ? chapterValue.topics : [];
              return (
              <div key={chapterValue?.id ?? ci} className="scroll-mt-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Chapter {ui + 1}.{ci + 1}</p>
                <h3 className="mb-2.5 text-sm font-semibold text-slate-200">{chapterValue?.chapter || chapterValue?.title || 'Untitled chapter'}</h3>
                <div className="space-y-3">
                  {chapterDesc && (
                    <div>
                      <p className="mb-0.5 text-[10px] font-bold uppercase tracking-widest text-violet-300/80">Description</p>
                      <p className="text-[12.5px] leading-relaxed text-slate-300">{chapterDesc}</p>
                    </div>
                  )}
                  {chapterObjectives.length > 0 && (
                    <div>
                      <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-sky-300/80">Objectives · {chapterObjectives.length}</p>
                      <ol className="space-y-1">
                        {chapterObjectives.map((obj: string, oi: number) => (
                          <li key={oi} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-slate-300">
                            <span className="mt-[2px] grid h-4 w-4 flex-shrink-0 place-items-center rounded bg-sky-500/20 text-[10px] font-bold tabular-nums text-sky-200 ring-1 ring-sky-400/30">{oi + 1}</span>
                            <span className="min-w-0 flex-1">{obj}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                  {chapterPrerequisites.length > 0 && (
                    <div>
                      <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-teal-300/80">Prerequisites · {chapterPrerequisites.length}</p>
                      <ul className="space-y-1">
                        {chapterPrerequisites.map((pre: string, pi: number) => (
                          <li key={pi} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-slate-300">
                            <span className="mt-[2px] grid h-4 w-4 flex-shrink-0 place-items-center rounded bg-teal-500/20 text-[10px] font-bold tabular-nums text-teal-200 ring-1 ring-teal-400/30">{pi + 1}</span>
                            <span className="min-w-0 flex-1">{pre}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {chapterTopics.length > 0 && (
                    <div>
                      <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-emerald-300/80">Topics · {chapterTopics.length}</p>
                      <div className="space-y-0.5">
                        {chapterTopics.map((topic: any, ti: number) => {
                          const headers = Array.isArray(topic?.headers) ? topic.headers : Array.isArray(topic?.headings) ? topic.headings : [];
                          const segments = Array.isArray(topic?.segments) ? topic.segments : [];
                          return (
                            <details key={topic?.id ?? ti} open className="group scroll-mt-4">
                              <summary className="-mx-2 flex cursor-pointer list-none items-center gap-2 rounded-md px-2 py-1.5 hover:bg-white/[0.03]">
                                <ChevronRight size={13} className="flex-shrink-0 text-slate-500 transition-transform group-open:rotate-90" />
                                <span className="text-[11px] font-semibold tabular-nums text-cyan-400">{ui + 1}.{ci + 1}.{ti + 1}</span>
                                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-slate-100">{topic?.topic || topic?.title || 'Untitled topic'}</span>
                                <span className="flex-shrink-0 text-[11px] text-slate-600">{headers.length}{segments.length > 0 && <span className="text-fuchsia-300/70"> · {segments.length}S</span>}</span>
                              </summary>
                              {headers.length > 0 && (
                                <div className="ml-6 divide-y divide-white/[0.05] border-l border-white/[0.07] pb-2 pl-5">
                                  {headers.map((header: any, hi: number) => (
                                    <div key={header?.id ?? hi} className="py-3">
                                      <div className="flex items-baseline gap-2">
                                        <Hash size={12} className="flex-shrink-0 translate-y-[1px] text-cyan-400/80" />
                                        <p className="min-w-0 flex-1 text-[13px] font-semibold text-slate-100">{header?.title || 'Untitled header'}</p>
                                      </div>
                                      {String(header?.content ?? '').trim() && (
                                        <div className="ml-6 mt-1.5 border-l border-white/[0.06] pl-4 text-[13px] leading-relaxed text-slate-400 whitespace-pre-wrap">{header.content}</div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                              {segments.length > 0 && (
                                <div className="ml-6 border-l border-fuchsia-400/25 pb-2 pl-5">
                                  <p className="pt-2 text-[10px] font-bold uppercase tracking-widest text-fuchsia-300/80">Segments · {segments.length}</p>
                                  <div className="divide-y divide-white/[0.05]">
                                    {segments.map((segment: any, si: number) => (
                                      <div key={segment?.id ?? si} className="py-3">
                                        <div className="flex items-baseline gap-2">
                                          <span className="grid h-[18px] min-w-[18px] flex-shrink-0 translate-y-[2px] place-items-center rounded-md bg-fuchsia-500/20 px-1 text-[10px] font-bold tabular-nums text-fuchsia-100 ring-1 ring-fuchsia-400/40">{si + 1}</span>
                                          <p className="min-w-0 flex-1 text-[13px] font-semibold text-slate-100">{segment?.title || 'Untitled segment'}</p>
                                        </div>
                                        {String(segment?.content ?? '').trim() && (
                                          <div className="ml-6 mt-1.5 border-l border-white/[0.06] pl-4 text-[13px] leading-relaxed text-slate-400 whitespace-pre-wrap">{segment.content}</div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </details>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};

export const ProposalPreview: React.FC<React.ComponentProps<typeof ProposalPreviewContent>> = props => (
  <div><ProposalPreviewContent {...props} /></div>
);

export const AiReviewPanel: React.FC<{ initialStage: EngineStage; onClose: () => void }> = ({ initialStage, onClose }) => {
  const [sample, setSample] = useState(() => createReviewSample(initialStage));
  const [current, setCurrent] = useState<any>(() => structuredClone(sample.before));
  const [raw, setRaw] = useState(() => JSON.stringify(sample.after, null, 2));
  const [tab, setTab] = useState<ReviewTab>('preview');
  const [decision, setDecision] = useState<Decision>('pending');
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const validation = useMemo(() => validateReviewOutput(sample.stage, raw, sample.before), [sample.stage, raw, sample.before]);
  const changes = useMemo(() => validation.valid ? reviewChanges(sample.before, validation.value) : [], [sample.before, validation]);
  const stale = decision === 'pending' && JSON.stringify(current) !== JSON.stringify(sample.before);
  const disabled = decision !== 'pending';
  const load = (stage = sample.stage) => {
    const next = createReviewSample(stage);
    setSample(next); setCurrent(structuredClone(next.before)); setRaw(JSON.stringify(next.after, null, 2));
    setDecision('pending'); setFeedback(''); setFeedbackOpen(false); setError(''); setNotice('');
  };
  const approve = () => {
    try {
      setCurrent(applyReviewedOutput(sample.stage, sample.before, current, raw));
      setDecision('approved'); setNotice('Approved and applied to the sandbox draft. Engine content and saved data are unchanged.');
    } catch (issue: any) { setError(issue.message); }
  };
  const simulateEdit = () => {
    const next = structuredClone(current);
    if (sample.stage === 'Resource') next.overview.text[0] += ' A teacher has edited this draft.';
    else if (sample.stage === 'Practice' || sample.stage === 'Quiz') next[0].explanation += ' A teacher has edited this draft.';
    else if (sample.stage === 'Present') next.notes[0].points[0] += ' A teacher has edited this draft.';
    else if (sample.stage === 'Lesson') next.practiceQuestions[0].explanation += ' A teacher has edited this draft.';
    else next[0].chapters[0].topics[0].segments[0].content += ' A teacher has edited this draft.';
    setCurrent(next);
  };
  const tabs = [{ id: 'changes', label: 'Changes', icon: GitCompareArrows }, { id: 'preview', label: 'Preview', icon: Eye }, { id: 'json', label: 'JSON', icon: Code2 }] as const;

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="flex h-[92dvh] w-[96vw] max-w-[1180px] flex-col gap-0 overflow-hidden rounded-xl border-white/10 bg-[#151719] p-0 text-slate-100 sm:max-w-[1180px]">
        <header className="flex shrink-0 items-start gap-4 border-b border-white/[0.07] px-5 py-5 pr-12 md:px-7">
          <span className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cyan-400/10 text-cyan-300 ring-1 ring-cyan-300/20"><FileCheck2 size={21} /></span>
          <div className="min-w-0 flex-1"><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-300">Engine / Review</p><DialogTitle className="mt-1 text-xl font-semibold tracking-normal">A final look before anything changes.</DialogTitle><DialogDescription className="mt-1.5 text-xs leading-relaxed text-slate-400">Inspect the proposal, check its structure, then decide what happens next.</DialogDescription></div>
        </header>
        <div className="flex shrink-0 items-center gap-3 border-b border-amber-300/10 bg-amber-300/[0.04] px-5 py-2.5 text-xs text-amber-100/80 md:px-7"><span className="rounded border border-amber-300/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest">Sandbox</span><span>Sample proposals only. No AI calls, autosave or database writes.</span></div>
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <aside className="flex max-h-44 shrink-0 flex-col gap-5 overflow-y-auto border-b border-white/[0.07] bg-black/10 px-5 py-5 md:max-h-none md:w-[258px] md:border-b-0 md:border-r md:px-6">
            <div><label htmlFor="review-stage" className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Review sample</label><select id="review-stage" value={sample.stage} onChange={event => load(event.target.value as EngineStage)} className="mt-2 w-full rounded-lg border border-white/10 bg-[#202326] px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400/40">{REVIEW_STAGES.map(stage => <option key={stage} value={stage}>{stage}</option>)}</select></div>
            <div><p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Target</p><p className="mt-2 text-sm font-medium leading-6">{sample.chapter}</p><p className="mt-1 text-xs leading-5 text-slate-400">{sample.target}</p></div>
            <div className="border-t border-white/[0.07] pt-4"><p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Proposed improvement</p><p className="mt-2 text-xs leading-6 text-slate-300">Explain why the hundreds digit represents 300, rather than just stating the answer. Keep existing titles and identities.</p></div>
            <div className={`rounded-lg border p-3 ${validation.valid ? 'border-emerald-400/15 bg-emerald-400/[0.04]' : 'border-rose-400/20 bg-rose-400/[0.06]'}`}><p className={`flex items-center gap-2 text-xs font-semibold ${validation.valid ? 'text-emerald-300' : 'text-rose-300'}`}>{validation.valid ? <ShieldCheck size={15} /> : <AlertTriangle size={15} />}{validation.valid ? 'Schema checks passed' : 'Validation failed'}</p><p className="mt-2 text-[11px] leading-5 text-slate-400">{validation.valid ? 'Structure and references checked. Teaching quality still needs your review.' : 'Approval is blocked. Open JSON to inspect the reported errors.'}</p></div>
            <div className="flex flex-wrap gap-2 md:mt-auto"><button type="button" onClick={() => load()} className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] text-slate-400 hover:bg-white/5 hover:text-white"><RotateCcw size={12} /> New sample</button><button type="button" disabled={disabled || stale} onClick={simulateEdit} className="rounded-md px-2 py-1.5 text-[11px] text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-30">Test stale draft</button><button type="button" disabled={disabled} onClick={() => { setRaw('{"invalidSample": true}'); setTab('json'); }} className="rounded-md px-2 py-1.5 text-[11px] text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-30">Test invalid JSON</button></div>
          </aside>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="flex shrink-0 items-center gap-2 border-b border-white/[0.07] px-5 py-3"><div role="tablist" aria-label="Proposal views" className="flex gap-1">{tabs.map(({ id, label, icon: Icon }) => <button key={id} id={`review-tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls={`review-panel-${id}`} onClick={() => setTab(id)} className={`flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium transition-colors ${tab === id ? 'bg-white/[0.07] text-white' : 'text-slate-400 hover:bg-white/[0.03] hover:text-slate-200'}`}><Icon size={14} />{label}{id === 'changes' && <span className="text-[10px] text-slate-500">{changes.length}</span>}</button>)}</div><span className="ml-auto hidden text-[10px] text-slate-500 lg:inline">Proposal 01 · {sample.stage}</span></div>
            {(stale || error || notice) && <div role="status" className={`mx-5 mt-4 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs leading-5 ${stale || error ? 'border-amber-300/20 bg-amber-300/5 text-amber-200' : 'border-cyan-300/15 bg-cyan-300/5 text-cyan-200'}`}><AlertTriangle size={14} className="mt-0.5 shrink-0" /><span>{stale ? 'The sandbox draft changed after generation. Approval is blocked; load a new sample to create a fresh proposal.' : error || notice}</span></div>}
            <div role="tabpanel" id={`review-panel-${tab}`} aria-labelledby={`review-tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto p-5 md:p-6">
              {tab === 'changes' && <div className="space-y-4"><div className="mb-5 flex items-center justify-between"><h3 className="text-sm font-semibold">What will change</h3><span className="text-[11px] text-slate-500">{changes.length} proposed {changes.length === 1 ? 'change' : 'changes'}</span></div>{!validation.valid ? <p className="text-sm leading-6 text-slate-400">A comparison is available once the output passes validation.</p> : changes.map((change, index) => <article key={index} className="overflow-hidden rounded-lg border border-white/[0.09]"><div className="flex items-center gap-3 border-b border-white/[0.07] bg-white/[0.025] px-4 py-3"><span className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest ${change.kind === 'added' ? 'bg-emerald-400/10 text-emerald-300' : change.kind === 'removed' ? 'bg-rose-400/10 text-rose-300' : 'bg-amber-300/10 text-amber-200'}`}>{change.kind}</span><span className="min-w-0 break-words text-[11px] text-slate-400">{fieldLabel(change.path)}</span></div><div className="grid md:grid-cols-2"><div className="border-b border-white/[0.06] p-4 md:border-b-0 md:border-r"><p className="mb-2 text-[9px] font-bold uppercase tracking-widest text-slate-500">Current</p><p className="whitespace-pre-wrap break-words text-xs leading-6 text-slate-400">{formatValue(change.before)}</p></div><div className="bg-emerald-300/[0.025] p-4"><p className="mb-2 text-[9px] font-bold uppercase tracking-widest text-emerald-400/70">Proposed</p><p className="whitespace-pre-wrap break-words text-xs leading-6 text-slate-200">{formatValue(change.after)}</p></div></div></article>)}</div>}
              {tab === 'preview' && <ReviewComparison proposal={validation.valid ? <div className="bg-[#161618] p-5 text-slate-200 [&_button]:hidden"><ProposalPreview stage={sample.stage} value={validation.normalized} chapter={sample.chapter} /></div> : <div className="p-8 text-center text-sm text-amber-200"><AlertTriangle className="mx-auto mb-3" size={24} />Preview unavailable for invalid output.<button type="button" onClick={() => setTab('json')} className="mt-3 block w-full text-xs text-blue-300">Inspect JSON errors →</button></div>} existing={<div className="bg-[#161618] p-5 text-slate-200 [&_button]:hidden"><ProposalPreview stage={sample.stage} value={current} chapter={sample.chapter} /></div>} />}
              {tab === 'json' && <div className="space-y-4">{validation.issues.map((issue, index) => <div key={index} className="rounded-lg border border-rose-400/20 bg-rose-400/5 p-3"><p className="break-words font-mono text-[11px] text-rose-300">{issue.path}</p><p className="mt-1 text-xs text-slate-300">{issue.message}</p></div>)}<div className="flex items-center justify-between gap-3 text-[11px] text-slate-400"><span>Blue: proposed additions / changes · Amber: existing removals / changes</span><button type="button" aria-label="Copy proposed JSON" onClick={async () => { try { await navigator.clipboard.writeText(raw); setNotice('Proposal JSON copied.'); } catch { setError('Clipboard unavailable. Select and copy the JSON manually.'); } }} className="flex shrink-0 items-center gap-1.5 rounded px-2 py-1 text-blue-300 hover:bg-white/5"><Copy size={12} /> Copy proposal</button></div><ReviewComparison proposal={<ComparisonJson raw={raw} other={JSON.stringify(current, null, 2)} proposal />} existing={<ComparisonJson raw={JSON.stringify(current, null, 2)} other={raw} proposal={false} />} /></div>}
            </div>
            <footer className="shrink-0 border-t border-white/[0.07] bg-black/10 px-5 py-4 md:px-6">
              {feedbackOpen && <div className="mb-4"><label htmlFor="review-feedback" className="text-xs text-slate-300">What should the AI change?</label><textarea id="review-feedback" value={feedback} onChange={event => setFeedback(event.target.value)} placeholder="For example: use a shorter explanation suitable for younger learners…" rows={3} className="mt-2 block w-full resize-y rounded-lg border border-white/10 bg-[#202326] p-3 text-xs leading-6 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-cyan-400/30" /><div className="mt-2 flex items-center justify-between"><span className="text-[10px] text-slate-500">Feedback is local to this sandbox. No AI request is sent.</span><button type="button" disabled={!feedback.trim() || disabled} onClick={() => { setDecision('changes-requested'); setFeedbackOpen(false); setNotice('Changes requested. Your feedback is recorded for this sandbox session; no AI request was sent.'); }} className="rounded-md bg-white/10 px-3 py-1.5 text-xs text-white disabled:opacity-30">Record request</button></div></div>}
              <div className="flex flex-wrap items-center gap-2"><p className="mr-auto flex items-center gap-2 text-[11px] text-slate-500">{decision === 'approved' ? <CheckCheck size={14} className="text-emerald-300" /> : <ShieldCheck size={14} />}{decision === 'pending' ? 'Your decision. Nothing applies automatically.' : decision === 'approved' ? 'Applied to sandbox draft only' : decision === 'declined' ? 'Declined · draft unchanged' : 'Awaiting a revised proposal'}</p><button type="button" disabled={disabled} onClick={() => { setDecision('declined'); setNotice('Proposal declined. The sandbox draft is unchanged.'); setFeedbackOpen(false); }} className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:border-rose-300/30 hover:text-rose-200 disabled:opacity-30"><X size={13} /> Decline</button><button type="button" disabled={disabled} onClick={() => setFeedbackOpen(value => !value)} className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-30"><MessageSquare size={13} /> Request changes</button><button type="button" disabled={!validation.valid || stale || disabled} onClick={approve} className="flex items-center gap-2 rounded-lg bg-cyan-300 px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-30"><Check size={14} /> Approve &amp; apply<ArrowRight size={13} /></button></div>
            </footer>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
