import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, FileText, Lock, MessageSquarePlus, Unlock, X } from 'lucide-react';
import { createDemoReview, reviewChanges, reviewReportSchema, validateReviewOutput } from '../../../utils/engineReview';
import { toDraftQuestion } from '../../../utils/questionSchema';
import { ProposalPreview, ReviewComparison } from './AiReviewPanel';
import { cartridgeOrderDeep } from './cartridgeOrder';
import { JsonValue, JsonViewCtx, type JsonPath } from './jsonView';
import { ContentJson } from './contentJson';
import { MobileContextHeader } from './MobileContextHeader';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '../ui/alert-dialog';

type ReviewSample = ReturnType<typeof createDemoReview>;
type ReviewSampleChange = ReviewSample['report']['changes'][number];
/** A labelled list on a report-only entry; an item may carry one level of sub-items (e.g. a topic's headers). */
export type ReviewReportSection = { label: string; summary?: string; items: (string | { text: string; items?: string[] })[] };
export type ReviewChangeStat = { label: string; value: string | number };
// `action` is display text so report-only reviews can use their own labels, and their entries may
// add labelled lists. Outline phase report cards also carry the AI's `summary` and `summarySections` (its
// `sections`, listed under the Summary), plus optional per-card `stats`, `content`, and `comment`. Proposals are still schema-checked with reviewReportSchema before approval.
export type DemoReview = Omit<ReviewSample, 'context' | 'report'> & {
  context?: ReviewSample['context'];
  report: Omit<ReviewSample['report'], 'changes'> & {
    changes: (Omit<ReviewSampleChange, 'action'> & {
      action: string;
      stats?: ReviewChangeStat[];
      summary?: string;
      content?: string;
      comment?: string;
      plannedSegments?: { title: string; analysis: string }[];
      summarySections?: ReviewReportSection['items'];
      sections?: ReviewReportSection[];
    })[];
  };
};

/** Report-only review (e.g. an Outline phase report): nothing is validated, compared or saved. */
export type ReviewAnalysis = {
  details: { label: string; value: string }[];
  stats: { label: string; count: number }[];
  approveDescription: string;
  declineDescription: string;
  note: string;
  canApprove?: boolean;
};

const valueAtPath = (document: unknown, path: (string | number)[]) => path.reduce<unknown>((value, key) => value !== null && typeof value === 'object' && Object.prototype.hasOwnProperty.call(value, key) ? (value as Record<string | number, unknown>)[key] : undefined, document);

const ChangeJson: React.FC<{ review: DemoReview; path: (string | number)[] }> = ({ review, path }) => {
  const effectivePath = (() => {
    if (
      review.stage === 'Outline' &&
      path.length === 0 &&
      Array.isArray(review.after) &&
      Array.isArray(review.before)
    ) {
      const maxLen = Math.max(review.after.length, review.before.length);
      const changedIndices: number[] = [];
      for (let i = 0; i < maxLen; i += 1) {
        if (JSON.stringify(review.after[i]) !== JSON.stringify(review.before[i])) {
          changedIndices.push(i);
        }
      }
      if (changedIndices.length === 1) {
        return [changedIndices[0]];
      }
    }
    return path;
  })();
  return (
  <div className="mt-5 grid min-w-0 gap-3 md:grid-cols-2">
    {([
      { label: 'After JSON', value: valueAtPath(review.after, effectivePath), proposed: true },
      { label: 'Before JSON', value: valueAtPath(review.before, effectivePath), proposed: false },
    ]).map(({ label, value, proposed }) => <section key={label} aria-label={label} className={`min-w-0 overflow-hidden rounded-md border ${proposed ? 'border-blue-400/25' : 'border-white/10'}`}>
      <h5 className={`border-b px-3 py-2 text-xs font-semibold ${proposed ? 'border-blue-400/20 bg-blue-400/10 text-blue-200' : 'border-white/10 bg-white/5 text-slate-300'}`}>{label}</h5>
      {value === undefined ? <p className="p-3 text-xs text-slate-500">Not present</p> : <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words bg-black/15 p-3 font-mono text-xs leading-6 text-slate-300"><code>{JSON.stringify(value, null, 2)}</code></pre>}
    </section>)}
  </div>
  );
};

const ReportSection: React.FC<{ section: ReviewReportSection }> = ({ section }) => (
  <div>
    <h4 className="text-sm font-semibold text-slate-100">{section.label}</h4>
    {section.summary && <p className="mt-1 text-xs leading-5 text-slate-400">{section.summary}</p>}
    {section.items.length > 0 && <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-6 text-slate-300 marker:text-blue-400">
      {section.items.map((item, itemIndex) => typeof item === 'string' ? <li key={itemIndex}>{item}</li> : <li key={itemIndex}>
        {item.text}
        {!!item.items?.length && <ul className="mt-1 list-[circle] space-y-0.5 pl-5 text-[13px] leading-5 text-slate-400 marker:text-slate-500">
          {item.items.map((child, childIndex) => <li key={childIndex}>{child}</li>)}
        </ul>}
      </li>)}
    </ul>}
  </div>
);

const ReviewJson: React.FC<{ review: DemoReview; value: unknown; keys: string[]; side: 'ai' | 'existing' }> = ({ review, value, keys, side }) => {
  const [collapsed, setCollapsed] = useState(new Set<string>());
  const partTitle = review.context?.parts?.[0] || review.chapter;
  const segmentTitle = review.context?.segments?.[0] || review.chapter;
  const { jsonValue, jsonPath } = useMemo(() => {
    if (review.stage === 'Practice' || review.stage === 'Quiz') {
      const list = Array.isArray(value) ? value.map(toDraftQuestion) : [];
      return {
        jsonPath: [0, 'chapters', 0] as JsonPath,
        jsonValue: {
          chapter: review.chapter,
          ...(review.stage === 'Practice' ? { timelimit: 0 } : {}),
          questions: list,
        },
      };
    }
    if (review.stage === 'Lesson') {
      return {
        jsonPath: [0, 'chapters', 0, 'parts', 0] as JsonPath,
        jsonValue: {
          title: partTitle,
          description: '',
          max_duration_minutes: 0,
          contents: cartridgeOrderDeep(value ?? {}),
        },
      };
    }
    if (review.stage === 'Present') {
      return {
        jsonPath: [0, 'chapters', 0, 'parts', 0] as JsonPath,
        jsonValue: {
          title: partTitle,
          objectives: [{ title: segmentTitle, contents: cartridgeOrderDeep(value ?? {}) }],
        },
      };
    }
    if (review.stage === 'Resource') {
      return {
        jsonPath: [] as JsonPath,
        jsonValue: value && typeof value === 'object' && !Array.isArray(value) ? cartridgeOrderDeep(value) : value,
      };
    }
    return { jsonPath: [] as JsonPath, jsonValue: value };
  }, [review.stage, review.chapter, partTitle, segmentTitle, value]);
  return <div className="pl-3 pt-4 pr-4 pb-28">
    <JsonViewCtx.Provider value={{ collapsed, toggle: key => setCollapsed(previous => { const next = new Set(previous); next.has(key) ? next.delete(key) : next.add(key); return next; }), editable: () => false, rootLabel: review.context?.subject || review.chapter }}>
      <div className="font-mono text-[12px] leading-[1.6] text-slate-300">
        {review.stage === 'Outline' ? (
          <JsonValue value={jsonValue} />
        ) : (
          <ContentJson value={jsonValue} path={jsonPath} reviewHighlight={{ keys, side }} />
        )}
      </div>
    </JsonViewCtx.Provider>
  </div>;
};

export type ReviewDecision = 'pending' | 'approved' | 'declined';
export const EngineReviewView: React.FC<{ view: 'report' | 'preview' | 'json'; review: DemoReview; analysis?: ReviewAnalysis; decision?: ReviewDecision; busy?: boolean; onDecision?: (decision: 'approved' | 'declined') => void; onFeedback?: () => void; mobileContextVisible?: boolean; mobileContextLocked?: boolean; onToggleMobileContextLock?: () => void; onMobileContextAutoHide?: () => void }> = ({ view, review, analysis, decision = 'pending', busy = false, onDecision, onFeedback, mobileContextVisible = true, mobileContextLocked = false, onToggleMobileContextLock, onMobileContextAutoHide }) => {
  const [mobileSide, setMobileSide] = useState<'proposal' | 'existing'>('proposal');
  const validation = useMemo(() => validateReviewOutput(review.stage, JSON.stringify(review.after), review.before), [review]);
  const { report } = review;
  const context = review.context;
  const changes = useMemo(() => reviewChanges(review.before, review.after), [review]);
  const changedKeys = [...new Set(changes.map(change => String(change.path[0])))];
  const isQuestionListStage = review.stage === 'Practice' || review.stage === 'Quiz';
  // Outline phase reports (the only reviews given `analysis`) describe content groupings rather than edits at a
  // document location, so their cards show the AI's per-card Summary and Sections instead. Outline edit proposals keep the location.
  const isOutlinePhaseReport =
    (review.stage === 'Outline' ||
      review.stage === 'Practice' ||
      review.stage === 'Quiz' ||
      review.stage === 'Present' ||
      review.stage === 'Lesson') &&
    Boolean(analysis);
  const questionChanges = isQuestionListStage
    ? changes
    : changes.filter(change => change.path.includes('mcqs') || change.path.includes('practiceQuestions') || change.path.includes('questions'));
  const addedQuestions = isQuestionListStage
    ? questionChanges.filter(change => change.path.length === 1 && change.kind === 'added').length
    : questionChanges.filter(change => change.kind === 'added').length;
  const updatedQuestions = isQuestionListStage
    ? new Set(questionChanges.filter(change => change.kind === 'changed' || (change.path.length > 1)).map(change => String(change.path[0]))).size
    : new Set(questionChanges.filter(change => change.kind === 'changed').map(change => {
        const idx = Math.max(change.path.indexOf('mcqs'), change.path.indexOf('practiceQuestions'), change.path.indexOf('questions'));
        return JSON.stringify(change.path.slice(0, idx + 2));
      })).size;
  const removedQuestions = isQuestionListStage
    ? questionChanges.filter(change => change.path.length === 1 && change.kind === 'removed').length
    : questionChanges.filter(change => change.kind === 'removed').length;
  const canApprove = useMemo(() => (analysis ? analysis.canApprove !== false : validation.valid && reviewReportSchema.safeParse(report).success), [analysis, validation.valid, report]);
  const feedbackDisabled = busy || decision !== 'pending' || !onFeedback;
  const feedbackTriggerButton = (variant: 'floating' | 'compact' | 'header') => {
    if (!onFeedback) return null;
    if (variant === 'compact') {
      return (
        <button
          type="button"
          disabled={feedbackDisabled}
          data-engine-report-feedback-compact
          aria-label="Feedback"
          title="Feedback — edit this specific report"
          onClick={() => {
            if (!feedbackDisabled) onFeedback();
          }}
          className="grid h-8 w-7 shrink-0 place-items-center rounded-md text-slate-300 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <MessageSquarePlus size={15} />
        </button>
      );
    }
    if (variant === 'header') {
      return (
        <button
          type="button"
          disabled={feedbackDisabled}
          data-engine-report-header-feedback
          aria-label="Feedback on this report"
          title="Feedback — edit only this report"
          onClick={() => {
            if (!feedbackDisabled) onFeedback();
          }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 transition-colors hover:border-sky-400/60 hover:bg-sky-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <MessageSquarePlus size={14} />
          <span>Feedback</span>
        </button>
      );
    }
    return (
      <button
        type="button"
        disabled={feedbackDisabled}
        data-engine-report-feedback
        aria-label="Feedback"
        title="Feedback — edit this specific report"
        onClick={() => {
          if (!feedbackDisabled) onFeedback();
        }}
        className="grid h-12 w-12 place-items-center rounded-full bg-sky-600 text-white shadow-lg shadow-sky-950/40 ring-1 ring-white/15 transition-colors hover:bg-sky-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#161618] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <MessageSquarePlus size={21} />
      </button>
    );
  };
  const decisionButton = (action: 'approved' | 'declined', compact = false) => {
          const approve = action === 'approved';
          const label = approve ? 'Approve' : 'Decline';
          const Icon = approve ? Check : X;
          const disabled = busy || decision !== 'pending' || !onDecision || (approve && !canApprove);
          return <AlertDialog key={action}>
            <AlertDialogTrigger asChild><button type="button" disabled={disabled} aria-label={label} title={label} className={compact ? 'grid h-8 w-7 shrink-0 place-items-center rounded-md text-slate-300 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:cursor-not-allowed disabled:opacity-40' : `grid h-12 w-12 place-items-center rounded-full text-white shadow-lg ring-1 ring-white/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#161618] disabled:cursor-not-allowed disabled:opacity-40 ${approve ? 'bg-emerald-600 shadow-emerald-950/40 hover:bg-emerald-500 focus-visible:ring-emerald-300' : 'bg-red-600 shadow-red-950/40 hover:bg-red-500 focus-visible:ring-red-300'}`}><Icon size={compact ? 15 : 22} /></button></AlertDialogTrigger>
            <AlertDialogContent className="border-white/10 bg-[#1b1b1d] text-slate-100">
              <AlertDialogHeader>
                <AlertDialogTitle>{label} this {analysis ? 'report' : 'proposal'}?</AlertDialogTitle>
                <AlertDialogDescription className="text-slate-400">{analysis ? (approve ? analysis.approveDescription : analysis.declineDescription) : approve ? 'Confirm approval of the proposed changes. This is a demo: no saved Engine content will be replaced or written.' : 'Confirm declining the proposed changes. The original content will remain unchanged.'}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="border-white/15 bg-transparent text-slate-200 hover:bg-white/10 hover:text-white">Cancel</AlertDialogCancel>
                <AlertDialogAction disabled={disabled} onClick={() => { if (!disabled) onDecision?.(action); }} className={approve ? 'bg-emerald-600 text-white hover:bg-emerald-500' : 'bg-red-600 text-white hover:bg-red-500'}>Confirm {label.toLowerCase()}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>;
  };
  return <div className="relative flex h-full w-full min-h-0 flex-col overflow-hidden bg-[#161618]">
    <MobileContextHeader hidden={!mobileContextVisible} autoHideLocked={mobileContextLocked} onAutoHide={onMobileContextAutoHide}>
      {view !== 'report' && <div role="group" aria-label="Comparison content" className="flex shrink-0 items-center gap-1">
        {(['proposal', 'existing'] as const).map(side => <button key={side} type="button" aria-pressed={mobileSide === side} onClick={() => setMobileSide(side)} className={'grid h-8 min-w-7 shrink-0 place-items-center rounded-md px-2 text-xs font-semibold hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ' + (mobileSide === side ? 'bg-white/[0.12] text-slate-200' : 'text-slate-400')}>{side === 'proposal' ? 'AI' : 'Existing'}</button>)}
      </div>}
      <div className="min-w-0 flex-1" />
      <div aria-label="Mobile review decisions" className="flex shrink-0 items-center gap-2">
        {feedbackTriggerButton('compact')}
        {(['approved', 'declined'] as const).map(action => decisionButton(action, true))}
      </div>
      {onToggleMobileContextLock && <button type="button" aria-label={mobileContextLocked ? 'Unlock contextual header auto-hide' : 'Lock contextual header open'} title={mobileContextLocked ? 'Unlock — hide after 8 seconds' : 'Lock — keep header visible'} aria-pressed={mobileContextLocked} onClick={onToggleMobileContextLock} className="grid h-8 w-7 shrink-0 place-items-center rounded-md text-slate-300 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400">{mobileContextLocked ? <Lock size={15} /> : <Unlock size={15} />}</button>}
    </MobileContextHeader>
    <div className={view === 'report' ? 'min-h-0 flex-1 overflow-auto p-5 pb-28 md:p-7 md:pb-28' : 'flex min-h-0 flex-1 flex-col overflow-hidden'}>
    {view === 'report' ? <div className="mx-auto max-w-4xl space-y-8">
      <header className="border-b border-white/10 pb-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="min-w-0 flex-1 text-2xl font-semibold leading-snug text-slate-100">{review.chapter}</h2>
          {feedbackTriggerButton('header')}
        </div>
        <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-3 text-sm leading-6">
          {(analysis?.details ?? [
            { label: 'Class', value: context?.className || 'Not provided' },
            { label: 'Subject', value: context?.subject || 'Not provided' },
            { label: 'Chapter', value: context?.chapter || review.chapter },
            ...(context?.parts?.length ? [{ label: 'Parts', value: context.parts.join(', ') }] : []),
            { label: 'Segments', value: context?.segments?.join(', ') || 'Not provided' },
          ]).map(item => <div key={item.label} className="min-w-0"><dt className="inline font-semibold text-slate-400">{item.label}: </dt><dd className="inline break-words text-slate-200">{item.value}</dd></div>)}
        </dl>
      </header>
      <section aria-labelledby="review-stats" className="border-b border-white/10 pb-6">
        <h3 id="review-stats" className="text-base font-semibold text-blue-200">Stats</h3>
        {!analysis && <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className={`flex items-center gap-2 text-sm ${validation.valid ? 'text-emerald-300' : 'text-amber-300'}`}>{validation.valid ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}{validation.valid ? 'Content validation passed' : 'Content validation failed'}</span>
        </div>}
        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
          {(analysis?.stats ?? [
            { label: 'Proposed changes', count: changes.length },
            { label: 'Questions added', count: addedQuestions },
            { label: 'Questions updated', count: updatedQuestions },
            { label: 'Questions removed', count: removedQuestions },
            { label: 'Warnings', count: report.warnings.length },
          ]).map(stat => <div key={stat.label}><dd className="text-2xl font-semibold tabular-nums text-slate-100">{stat.count}</dd><dt className="mt-1 text-xs text-slate-400">{stat.label}</dt></div>)}
        </dl>
        {!analysis && <p className="mt-4 text-xs text-slate-500">Counts reflect the cached comparison. No changes saved.</p>}
      </section>
      <section aria-labelledby="review-summary"><h3 id="review-summary" className="flex items-center gap-2 text-base font-semibold text-blue-200"><FileText size={17} /> Summary</h3><ul className="mt-4 list-disc space-y-3 pl-5 text-sm leading-6 text-slate-300 marker:text-blue-400">{report.summary.map((point, index) => <li key={index}>{point}</li>)}</ul></section>
      <section aria-labelledby="review-changes"><h3 id="review-changes" className="text-base font-semibold text-blue-200">Changes <span className="ml-2 text-xs font-normal text-slate-500">{report.changes.length} entries</span></h3><div className="mt-4 space-y-4">{report.changes.map((change, index) => <article key={index} className="rounded-lg border border-white/10 bg-white/[0.02] p-5"><div className="flex flex-wrap items-center gap-3"><span className="text-sm font-semibold text-blue-300">Change {index + 1}</span><span className="rounded bg-blue-400/10 px-2 py-0.5 text-[10px] uppercase tracking-wider text-blue-200">{change.action}</span></div><h4 className="mt-3 text-sm font-semibold text-slate-100">{change.title}</h4><p className="mt-2 text-sm leading-6 text-slate-300">{change.description}</p><div className="mt-5 space-y-5">{change.reason && <div><h4 className="text-sm font-semibold text-slate-100">Reason</h4><p className="mt-2 text-sm leading-6 text-slate-300">{change.reason}</p></div>}{change.stats?.length ? <div><h4 className="text-sm font-semibold text-slate-100">Stats</h4><dl className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-sm leading-6">{change.stats.map(stat => <div key={stat.label} className="min-w-0"><dt className="inline font-semibold text-slate-400">{stat.label}: </dt><dd className="inline break-words text-slate-200">{stat.value}</dd></div>)}</dl></div> : null}{change.sections?.map(section => <ReportSection key={section.label} section={section} />)}{isOutlinePhaseReport ? <>{change.summary?.trim() ? <div><h4 className="text-sm font-semibold text-slate-100">Summary</h4><p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-300">{change.summary}</p></div> : null}{change.summarySections?.length ? <ReportSection section={{ label: 'Sections', items: change.summarySections }} /> : null}{change.content?.trim() ? <div><h4 className="text-sm font-semibold text-slate-100">Content</h4><p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-300">{change.content}</p></div> : null}{change.comment?.trim() ? <div><h4 className="text-sm font-semibold text-slate-100">Comment</h4><p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-300">{change.comment}</p></div> : null}{change.plannedSegments?.length ? <div><h4 className="text-sm font-semibold text-slate-100">Planned Segments ({change.plannedSegments.length} of 3 max)</h4><ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-300 marker:text-blue-400">{change.plannedSegments.map((seg, sIdx) => <li key={sIdx}><span className="font-semibold text-slate-100">{seg.title}:</span> {seg.analysis}</li>)}</ul></div> : null}</> : <div><h4 className="text-sm font-semibold text-slate-100">Affected location</h4><div className="mt-3 flex flex-wrap items-center gap-2 text-sm leading-6">{change.path.length ? change.path.map((key, pathIndex) => <React.Fragment key={pathIndex}>{pathIndex > 0 && <span aria-hidden="true" className="text-slate-400">→</span>}<span className="max-w-full break-words rounded-md border border-white/15 bg-black/20 px-2.5 py-1.5 font-mono text-slate-100">{typeof key === 'number' ? `Item ${key + 1}` : key}</span></React.Fragment>) : <span className="rounded-md border border-white/15 bg-black/20 px-2.5 py-1.5 text-slate-100">Document</span>}</div></div>}</div>{!analysis && <ChangeJson review={review} path={change.path} />}</article>)}</div>{!report.changes.length && <p className="mt-3 text-sm text-slate-400">No changes reported.</p>}</section>
      <section aria-labelledby="review-warnings" className="rounded-lg border border-amber-300/15 bg-amber-300/[0.03] p-5"><h3 id="review-warnings" className="flex items-center gap-2 text-sm font-semibold text-amber-200"><AlertTriangle size={16} /> Warnings</h3>{report.warnings.length ? <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-300 marker:text-amber-300">{report.warnings.map((point, index) => <li key={index}>{point}</li>)}</ul> : <p className="mt-3 text-sm text-slate-400">No warnings.</p>}</section>
      <p className="text-xs text-slate-500">{analysis?.note ?? 'Report supplied by the demo. Validation computed by the app. Nothing is saved.'}</p>
    </div> : <ReviewComparison flat key={view} mobileSide={mobileSide} onMobileSideChange={setMobileSide} proposal={view === 'json' ? <ReviewJson review={review} value={review.after} keys={changedKeys} side="ai" /> : validation.valid ? <div className="bg-[#161618] p-5 pb-28 text-slate-200 [&_button]:hidden"><ProposalPreview stage={review.stage} value={validation.normalized} chapter={review.chapter} partTitle={context?.parts?.[0]} segmentTitle={context?.segments?.[0]} kindLabel="AI" reviewHighlight={{ keys: changedKeys, side: 'ai' }} /></div> : <p className="p-5 text-sm text-amber-200">The proposal must pass validation before it can be previewed.</p>} existing={view === 'json' ? <ReviewJson review={review} value={review.before} keys={changedKeys} side="existing" /> : <div className="bg-[#161618] p-5 pb-28 text-slate-200 [&_button]:hidden"><ProposalPreview stage={review.stage} value={review.before} chapter={review.chapter} partTitle={context?.parts?.[0]} segmentTitle={context?.segments?.[0]} kindLabel="Existing" reviewHighlight={{ keys: changedKeys, side: 'existing' }} /></div>} />}
    </div>
    <div aria-label="Review decisions" className="absolute right-4 bottom-5 z-20 hidden flex-col items-end gap-3 md:right-6 md:bottom-6 md:flex">
      <p role="status" className={decision === 'pending' ? 'sr-only' : 'max-w-xs rounded-lg border border-white/10 bg-[#202024] px-3 py-2 text-xs text-slate-300 shadow-lg'}>{decision === 'pending' ? (analysis?.note ?? 'Demo review · Confirmation does not save or replace Engine content.') : decision === 'approved' ? 'Demo approved · Saved Engine content is unchanged.' : 'Demo declined · Original content is unchanged.'}</p>
      <div className="flex flex-col items-center gap-3">
        {feedbackTriggerButton('floating')}
        {(['declined', 'approved'] as const).map(action => decisionButton(action))}
      </div>
    </div>
  </div>;
};
