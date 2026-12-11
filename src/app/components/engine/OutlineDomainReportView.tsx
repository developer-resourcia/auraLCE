import React from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, AlertTriangle, Layers, GitBranch, BookOpen, FileText, Clapperboard } from 'lucide-react';
import type {
  EngineOutlinePhase1DomainReport,
  EngineOutlinePhase1ScopeEntry,
  EngineOutlinePhase2AReport,
  EngineOutlinePhase2BReport,
  EngineOutlinePhase3Report,
  EngineOutlinePhase4Report,
  EngineOutlinePhase5Report,
  FocusedDomainPhaseReportsBundle,
} from '../../../utils/engineRequestHandler';

export type OutlineReportPhaseKey = '1' | '2A' | '2B' | '3' | '4' | '5';

interface OutlineDomainReportViewProps {
  domain?: EngineOutlinePhase1DomainReport | null;
  phase2aReport?: EngineOutlinePhase2AReport | null;
  phase2bReport?: EngineOutlinePhase2BReport | null;
  phase3Report?: EngineOutlinePhase3Report | null;
  phase4Report?: EngineOutlinePhase4Report | null;
  phase5Report?: EngineOutlinePhase5Report | null;
  phaseBundle?: FocusedDomainPhaseReportsBundle | null;
  onSelectPhaseReport?: (phase: OutlineReportPhaseKey) => void;
  classNameLabel?: string;
  subjectNameLabel?: string;
  onClose?: () => void;
  onProceedWithDomain?: (domain: EngineOutlinePhase1DomainReport) => void;
  onProceedToPhase2B?: (report: EngineOutlinePhase2AReport) => void;
  onProceedToPhase3?: (report: EngineOutlinePhase2BReport) => void;
  onProceedToPhase4?: (report: EngineOutlinePhase3Report) => void;
  onProceedToPhase5?: (report: EngineOutlinePhase4Report) => void;
  onProceedToPhase6?: (report: EngineOutlinePhase5Report) => void;
}

function OutlinePhaseStepperBar({
  activePhase,
  bundle,
  onSelectPhase,
}: {
  activePhase: OutlineReportPhaseKey;
  bundle?: FocusedDomainPhaseReportsBundle | null;
  onSelectPhase?: (phase: OutlineReportPhaseKey) => void;
}) {
  if (!bundle || !onSelectPhase) return null;
  const steps: { key: OutlineReportPhaseKey; label: string; available: boolean }[] = [
    { key: '1', label: '1 · Audit', available: Boolean(bundle.phase1Domain) },
    { key: '2A', label: '2A · Scope', available: Boolean(bundle.phase2aReport) },
    { key: '2B', label: '2B · Structure', available: Boolean(bundle.phase2bReport) },
    { key: '3', label: '3 · Contents', available: Boolean(bundle.phase3Report) },
    { key: '4', label: '4 · Mapping', available: Boolean(bundle.phase4Report) },
    { key: '5', label: '5 · Scenes', available: Boolean(bundle.phase5Report) },
  ];

  return (
    <div
      data-engine-outline-phase-stepper
      className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] p-1"
    >
      {steps.map(step => {
        const isCurrent = step.key === activePhase;
        return (
          <button
            key={step.key}
            type="button"
            disabled={!step.available}
            data-engine-phase-step={step.key}
            onClick={() => {
              if (step.available) onSelectPhase(step.key);
            }}
            className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
              isCurrent
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                : step.available
                  ? 'text-white/70 hover:bg-white/[0.08] hover:text-white'
                  : 'text-white/25 cursor-not-allowed'
            }`}
          >
            {step.label}
          </button>
        );
      })}
    </div>
  );
}

function getScopeActionBadge(action: EngineOutlinePhase1ScopeEntry['action']) {
  switch (action) {
    case 'aligned':
      return {
        label: 'aligned',
        classes: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
      };
    case 'upgrade':
      return {
        label: 'needs upgrade',
        classes: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
      };
    case 'add_from_textbook':
      return {
        label: 'in textbook • add',
        classes: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
      };
    case 'synthesize':
      return {
        label: 'missing • synthesize',
        classes: 'border-purple-500/30 bg-purple-500/10 text-purple-300',
      };
    case 'drift':
      return {
        label: 'outline drift',
        classes: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
      };
    case 'skip':
    default:
      return {
        label: 'out of scope',
        classes: 'border-white/10 bg-white/5 text-white/60',
      };
  }
}

function ScopeEntryCard({ entry }: { entry: EngineOutlinePhase1ScopeEntry }) {
  const badge = getScopeActionBadge(entry.action);
  const audit = entry.auditDetails;
  const hasAudit =
    audit &&
    (audit.descriptionStatus ||
      audit.objectivesStatus ||
      audit.prerequisitesStatus ||
      audit.headersStatus ||
      audit.segmentsStatus);

  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.02] p-4 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-white">{entry.title}</span>
        <span
          className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider shrink-0 ${badge.classes}`}
        >
          {badge.label}
        </span>
      </div>
      <p className="text-xs text-white/60 leading-relaxed">{entry.description}</p>

      {hasAudit && (
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 rounded-md border border-white/10 bg-white/[0.02] p-2.5 text-[11px]">
          {audit?.descriptionStatus && (
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-white/40">Description:</span>
              <span className="text-white/80 text-right">{audit.descriptionStatus}</span>
            </div>
          )}
          {audit?.objectivesStatus && (
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-white/40">Objectives (Rule of 4):</span>
              <span className="text-white/80 text-right">{audit.objectivesStatus}</span>
            </div>
          )}
          {audit?.prerequisitesStatus && (
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-white/40">Prerequisites (&quot;I know...&quot;):</span>
              <span className="text-white/80 text-right">{audit.prerequisitesStatus}</span>
            </div>
          )}
          {audit?.headersStatus && (
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-white/40">Headers (Content &amp; Comment):</span>
              <span className="text-white/80 text-right">{audit.headersStatus}</span>
            </div>
          )}
          {audit?.segmentsStatus && (
            <div className="flex items-baseline justify-between gap-2 sm:col-span-2">
              <span className="text-white/40">Segments (Screen &amp; Script):</span>
              <span className="text-white/80 text-right">{audit.segmentsStatus}</span>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="text-[11px] text-white/40">{entry.reason}</span>
        <div className="flex flex-wrap gap-1">
          {entry.coordinates?.map((coord, cIdx) => (
            <span
              key={`coord-${cIdx}`}
              className="rounded border border-sky-500/20 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] text-sky-300"
            >
              id: {coord}
            </span>
          ))}
          {entry.path.map((segment, sIdx) => (
            <span
              key={`path-${sIdx}`}
              className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-white/50"
            >
              {String(segment)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function OutlineDomainReportView({
  domain,
  phase2aReport,
  phase2bReport,
  phase3Report,
  phase4Report,
  phase5Report,
  phaseBundle,
  onSelectPhaseReport,
  classNameLabel,
  subjectNameLabel,
  onClose,
  onProceedWithDomain,
  onProceedToPhase2B,
  onProceedToPhase3,
  onProceedToPhase4,
  onProceedToPhase5,
  onProceedToPhase6,
}: OutlineDomainReportViewProps) {
  if (phase5Report) {
    const totalChapters = phase5Report.chapters.length;
    const totalTopics = phase5Report.chapters.reduce((sum, c) => sum + c.topics.length, 0);
    const allSegments = phase5Report.chapters.flatMap(c => c.topics.flatMap(t => t.segments));
    const totalSegments = allSegments.length;
    const screenAndScriptVerifiedCount = allSegments.filter(s => s.hasScreenAndScript !== false).length;

    return (
      <div className="relative flex h-full w-full flex-col bg-[#0b0b0c] text-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-6 py-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs font-medium text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Workspace
              </button>
            )}
            <div className="flex items-center gap-1.5 text-xs text-white/50 truncate">
              {classNameLabel && <span>{classNameLabel}</span>}
              {classNameLabel && subjectNameLabel && <span>/</span>}
              {subjectNameLabel && <span>{subjectNameLabel}</span>}
              <span>/</span>
              <span className="text-white/90 font-medium truncate">Phase 5 • {phase5Report.unitTitle}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <OutlinePhaseStepperBar
              activePhase="5"
              bundle={phaseBundle}
              onSelectPhase={onSelectPhaseReport}
            />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
              <Clapperboard className="h-3.5 w-3.5" />
              Phase 5 • Segmentation
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-8 py-6">
          <div className="mx-auto max-w-4xl space-y-6 pb-20">
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
                      Phase 5 • Segmentation (Source Content + AI Generation Directives)
                    </span>
                    {phase5Report.unitId && (
                      <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-white/40">
                        {phase5Report.unitId}
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-semibold text-white">{phase5Report.unitTitle}</h2>
                  <p className="text-xs text-white/50">
                    Micro-objective segments (`topic.segments`) pairing source-language `content` with English downstream-AI `comment` directives, ready for Phase 6 Schema Compilation.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 font-medium text-indigo-300">
                    {totalChapters} {totalChapters === 1 ? 'Chapter' : 'Chapters'}
                  </span>
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-medium text-emerald-300">
                    {totalTopics} {totalTopics === 1 ? 'Topic' : 'Topics'}
                  </span>
                  <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 font-medium text-sky-300">
                    {totalSegments} {totalSegments === 1 ? 'Segment' : 'Segments'}
                  </span>
                  <span
                    className={`rounded-full border px-3 py-1 font-medium ${
                      screenAndScriptVerifiedCount === totalSegments
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                    }`}
                  >
                    {screenAndScriptVerifiedCount}/{totalSegments} Content + Directive
                  </span>
                </div>
              </div>

              {phase5Report.summary.length > 0 && (
                <div className="space-y-2 border-t border-white/10 pt-4">
                  <div className="text-xs font-medium uppercase tracking-wider text-white/40">
                    Phase 5 Segmentation Summary
                  </div>
                  <ul className="space-y-1.5 text-sm text-white/80">
                    {phase5Report.summary.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-indigo-400 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {phase5Report.chapters.map((chapter, cIdx) => {
              const chapterSegmentsCount = chapter.topics.reduce((acc, t) => acc + t.segments.length, 0);
              return (
                <div
                  key={chapter.id || `chapter-${cIdx}`}
                  className="rounded-xl border border-white/10 bg-white/[0.02] p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
                          Chapter {cIdx + 1}
                        </span>
                        {chapter.existingChapterId && (
                          <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-white/45">
                            existing: {chapter.existingChapterId}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-white">{chapter.chapter}</h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-300">
                        {chapter.topics.length} {chapter.topics.length === 1 ? 'Topic' : 'Topics'}
                      </span>
                      <span className="rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-0.5 text-sky-300">
                        {chapterSegmentsCount} {chapterSegmentsCount === 1 ? 'Segment' : 'Segments'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {chapter.topics.map((topic, tIdx) => (
                      <div
                        key={topic.id || `topic-${cIdx}-${tIdx}`}
                        className="rounded-lg border border-white/10 bg-white/[0.015] p-4 space-y-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white/70">
                              {cIdx + 1}.{tIdx + 1}
                            </span>
                            <span className="text-sm font-semibold text-white">{topic.title}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {topic.alignedObjectives && topic.alignedObjectives.length > 0 && (
                              <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-300">
                                {topic.alignedObjectives.map(n => `Obj ${n}`).join(', ')}
                              </span>
                            )}
                            <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
                              {topic.segments.length} {topic.segments.length === 1 ? 'Scene' : 'Scenes'}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-3">
                          {topic.segments.map((seg, sIdx) => (
                            <div
                              key={seg.id || `seg-${cIdx}-${tIdx}-${sIdx}`}
                              className="rounded-lg border border-white/10 bg-black/25 p-3.5 space-y-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-indigo-300">
                                    Scene {cIdx + 1}.{tIdx + 1}.{sIdx + 1}
                                  </span>
                                  <span className="text-xs font-semibold text-white">{seg.title}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {seg.sourceHeaderIds?.map((coord, coordIdx) => (
                                    <span
                                      key={`seg-coord-${coordIdx}`}
                                      className="rounded border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] text-sky-300"
                                    >
                                      header: {coord}
                                    </span>
                                  ))}
                                  <span
                                    className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                                      seg.hasScreenAndScript !== false
                                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                        : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                                    }`}
                                  >
                                    {seg.hasScreenAndScript !== false ? 'Content + Directive Ready' : 'Incomplete Segment'}
                                  </span>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                <div className="rounded-md border border-sky-500/20 bg-sky-500/[0.04] p-3 space-y-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                                      Source-Language Content (content)
                                    </span>
                                    <span className="font-mono text-[10px] text-white/35">Preserve source language</span>
                                  </div>
                                  <p className="text-xs text-white/85 whitespace-pre-wrap leading-relaxed">
                                    {seg.content}
                                  </p>
                                </div>

                                <div className="rounded-md border border-indigo-500/20 bg-indigo-500/[0.04] p-3 space-y-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
                                      Downstream-AI Generation Directive (comment)
                                    </span>
                                    <span className="font-mono text-[10px] text-white/35">Always English</span>
                                  </div>
                                  <p className="text-xs text-white/85 whitespace-pre-wrap leading-relaxed">
                                    {seg.comment}
                                  </p>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {onProceedToPhase6 && (
          <button
            type="button"
            onClick={() => onProceedToPhase6(phase5Report)}
            data-engine-phase5-proceed-fab={phase5Report.unitId}
            title={`Confirm Segmentation for "${phase5Report.unitTitle}" and proceed to Phase 6 (Schema Compilation)`}
            aria-label={`Confirm Segmentation for ${phase5Report.unitTitle} and proceed to Phase 6`}
            className="group fixed bottom-6 right-6 z-30 inline-flex items-center gap-2.5 rounded-full border border-indigo-400/40 bg-indigo-500/20 px-4 py-2.5 text-xs font-semibold text-indigo-200 shadow-lg shadow-black/50 backdrop-blur-md hover:border-indigo-400/70 hover:bg-indigo-500/30 hover:text-white transition-all"
          >
            <span>Proceed to Phase 6: Schema Compilation</span>
            <span className="inline-flex items-center justify-center rounded-full bg-indigo-400/20 px-2 py-0.5 font-mono text-[11px] text-indigo-200 group-hover:translate-x-0.5 transition-transform">
              --&gt;
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-indigo-300 group-hover:translate-x-0.5 transition-transform" />
          </button>
        )}
      </div>
    );
  }

  if (phase4Report) {
    const totalChapters = phase4Report.chapters.length;
    const totalTopics = phase4Report.chapters.reduce((sum, c) => sum + c.topics.length, 0);
    const allHeaders = phase4Report.chapters.flatMap(c => c.topics.flatMap(t => t.headers));
    const totalHeaders = allHeaders.length;
    const fivePartVerifiedCount = allHeaders.filter(h => h.hasAllFiveParts !== false).length;
    const synthesizedCount = allHeaders.filter(h => h.sourceType === 'synthesized').length;

    return (
      <div className="relative flex h-full w-full flex-col bg-[#0b0b0c] text-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-6 py-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs font-medium text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Outline
              </button>
            )}
            <div className="flex items-center gap-1 rounded-lg bg-white/[0.04] p-1">
              <span className="rounded-md bg-white/10 px-3 py-1 text-xs font-medium text-white">
                Report
              </span>
            </div>
          </div>
          <OutlinePhaseStepperBar
            activePhase="4"
            bundle={phaseBundle}
            onSelectPhase={onSelectPhaseReport}
          />
        </div>

        <div className="h-full overflow-y-auto p-6 pb-24">
          <div className="mx-auto max-w-4xl space-y-8">
            {/* Header */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300">
                  <FileText className="h-3 w-3 text-indigo-300" />
                  Phase 4 • Mapping Contents (Source Content &amp; AI Directives)
                </span>
                {phase4Report.unitId && (
                  <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[11px] text-white/50">
                    Unit ID: {phase4Report.unitId}
                  </span>
                )}
              </div>
              <h2 className="text-2xl font-bold text-white">{phase4Report.unitTitle}</h2>
              <dl className="flex flex-wrap gap-x-8 gap-y-2 text-xs text-white/40">
                {classNameLabel && (
                  <div className="flex gap-2">
                    <dt className="font-medium text-white/60">Class:</dt>
                    <dd>{classNameLabel}</dd>
                  </div>
                )}
                {subjectNameLabel && (
                  <div className="flex gap-2">
                    <dt className="font-medium text-white/60">Subject:</dt>
                    <dd>{subjectNameLabel}</dd>
                  </div>
                )}
                <div className="flex gap-2">
                  <dt className="font-medium text-white/60">Stage:</dt>
                  <dd>Outline (Phase 4 • Mapping Contents)</dd>
                </div>
              </dl>
            </div>

            {/* Stats */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-white/60">Content Mapping Stats</h3>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-xs font-medium text-indigo-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {totalHeaders} Header(s) Mapped • Ready for Phase 5
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Chapters', value: totalChapters },
                  { label: 'Topics', value: totalTopics },
                  { label: 'Mapped Headers', value: totalHeaders },
                  { label: 'Generation Directives', value: `${fivePartVerifiedCount}/${totalHeaders}` },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-white/10 bg-white/[0.02] p-3"
                  >
                    <div className="text-xs text-white/40">{stat.label}</div>
                    <div className="mt-1 text-lg font-semibold text-white">{stat.value}</div>
                  </div>
                ))}
              </div>
              {synthesizedCount > 0 && (
                <p className="text-[11px] text-purple-300/80">
                  Includes {synthesizedCount} synthesized header(s) bridging missing syllabus scope.
                </p>
              )}
            </div>

            {/* Summary */}
            {phase4Report.summary.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-medium text-white/60">Content Mapping Summary</h3>
                <ul className="space-y-2 text-sm text-white/80">
                  {phase4Report.summary.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-indigo-400 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Chapters -> Topics -> Mapped Headers */}
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-white/60">
                  Mapped Headers &amp; Downstream-AI Generation Directives ({totalHeaders})
                </h3>
                <span className="text-xs text-white/40">
                  Source-Language Content + English Directive per Header
                </span>
              </div>
              <div className="space-y-6">
                {phase4Report.chapters.map((ch, cIdx) => (
                  <div
                    key={ch.id || cIdx}
                    className="rounded-xl border border-white/10 bg-white/[0.02] p-5 space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-indigo-500/15 font-mono text-xs font-semibold text-indigo-300 border border-indigo-500/30">
                          {cIdx + 1}
                        </span>
                        <div>
                          <h4 className="text-base font-semibold text-white">{ch.chapter}</h4>
                          <span className="font-mono text-[10px] text-white/40">
                            id: {ch.id}
                            {ch.existingChapterId ? ` • existing: ${ch.existingChapterId}` : ''}
                          </span>
                        </div>
                      </div>
                      <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300">
                        {ch.topics.length} Topic{ch.topics.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="space-y-4">
                      {ch.topics.map((tp, tIdx) => (
                        <div
                          key={tp.id || tIdx}
                          className="rounded-lg border border-white/10 bg-black/25 p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs text-indigo-300/80">
                                {cIdx + 1}.{tIdx + 1}
                              </span>
                              <span className="text-sm font-semibold text-white">{tp.title}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {tp.alignedObjectives && tp.alignedObjectives.length > 0 && (
                                <span className="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                                  Obj {tp.alignedObjectives.join(', ')}
                                </span>
                              )}
                              <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/50">
                                {tp.headers.length} Header{tp.headers.length === 1 ? '' : 's'}
                              </span>
                            </div>
                          </div>

                          <div className="space-y-3 pt-1">
                            {tp.headers.map((hdr, hIdx) => {
                              const sourceBadge =
                                hdr.sourceType === 'synthesized'
                                  ? 'border-purple-500/30 bg-purple-500/10 text-purple-300'
                                  : hdr.sourceType === 'upgrade'
                                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                                    : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
                              const parts = hdr.commentParts;
                              const partEntries = parts
                                ? [
                                    { label: '1 · Core Learning Aim', value: parts.concept },
                                    { label: '2 · Essential Relationship / Comparison', value: parts.analogy },
                                    { label: '3 · Required Evidence / Examples', value: parts.examples },
                                    { label: '4 · Boundary / Misconception to Test', value: parts.trick },
                                    { label: '5 · Reasoning or Activity Aim', value: parts.walkthrough },
                                  ].filter((entry) => Boolean(entry.value))
                                : [];

                              return (
                                <div
                                  key={hdr.id || hIdx}
                                  className="rounded-lg border border-white/10 bg-white/[0.02] p-3.5 space-y-3"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="font-mono text-[11px] text-white/40">
                                        H{hIdx + 1}
                                      </span>
                                      <span className="text-xs font-semibold text-white">
                                        {hdr.title}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {hdr.coordinates?.map((coord, coordIdx) => (
                                        <span
                                          key={coordIdx}
                                          className="rounded border border-sky-500/20 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] text-sky-300"
                                        >
                                          id: {coord}
                                        </span>
                                      ))}
                                      <span
                                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${sourceBadge}`}
                                      >
                                        {hdr.sourceType}
                                      </span>
                                      <span
                                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                                          hdr.hasAllFiveParts !== false
                                            ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300'
                                            : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                                        }`}
                                      >
                                        <CheckCircle2 className="h-2.5 w-2.5" />
                                        {hdr.hasAllFiveParts !== false ? 'Directive Ready' : 'Directive'}
                                      </span>
                                    </div>
                                  </div>

                                  {hdr.content && (
                                    <div className="rounded-md border border-white/10 bg-black/30 p-3 space-y-1">
                                      <div className="text-[10px] font-medium uppercase tracking-wider text-white/40">
                                        Extracted / Synthesized Source Content (`content`)
                                      </div>
                                      <p className="text-xs text-white/80 leading-relaxed whitespace-pre-wrap">
                                        {hdr.content}
                                      </p>
                                    </div>
                                  )}

                                  {partEntries.length > 0 ? (
                                    <div className="space-y-2">
                                      <div className="text-[10px] font-medium uppercase tracking-wider text-indigo-300/80">
                                        Downstream-AI Generation Directive (`comment`)
                                      </div>
                                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                        {partEntries.map((pe, peIdx) => (
                                          <div
                                            key={peIdx}
                                            className={`rounded-md border border-indigo-500/20 bg-indigo-500/[0.04] p-2.5 space-y-1 ${
                                              peIdx === partEntries.length - 1 && partEntries.length % 2 === 1
                                                ? 'sm:col-span-2'
                                                : ''
                                            }`}
                                          >
                                            <div className="font-mono text-[10px] font-semibold text-indigo-300">
                                              {pe.label}
                                            </div>
                                            <p className="text-xs text-white/80 leading-relaxed whitespace-pre-wrap">
                                              {pe.value}
                                            </p>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  ) : (
                                    hdr.comment && (
                                      <div className="rounded-md border border-indigo-500/20 bg-indigo-500/[0.04] p-3 space-y-1">
                                        <div className="text-[10px] font-medium uppercase tracking-wider text-indigo-300">
                                          Downstream-AI Generation Directive (`comment`)
                                        </div>
                                        <p className="text-xs text-white/80 leading-relaxed whitespace-pre-wrap">
                                          {hdr.comment}
                                        </p>
                                      </div>
                                    )
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom-right FAB (`-->`) to proceed to Phase 5: Segmentation */}
        {onProceedToPhase5 && (
          <button
            type="button"
            data-engine-phase4-proceed-fab
            onClick={() => onProceedToPhase5(phase4Report)}
            title={`Confirm Content Mapping for "${phase4Report.unitTitle}" and proceed to Phase 5 (Segmentation)`}
            className="fixed bottom-6 right-6 z-30 inline-flex items-center gap-2 rounded-full border border-indigo-500/40 bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-black shadow-lg shadow-indigo-500/20 hover:bg-indigo-400 active:scale-[0.98] transition-all"
          >
            <span>Proceed to Phase 5 (Segmentation)</span>
            <ArrowRight className="h-4 w-4 stroke-[2.5]" />
          </button>
        )}
      </div>
    );
  }

  if (phase3Report) {
    const totalChapters = phase3Report.chapters.length;
    const totalObjectives = phase3Report.chapters.reduce((sum, c) => sum + c.objectives.length, 0);
    const totalPrerequisites = phase3Report.chapters.reduce((sum, c) => sum + c.prerequisites.length, 0);
    const totalTopics = phase3Report.chapters.reduce((sum, c) => sum + c.topics.length, 0);

    return (
      <div className="relative flex h-full w-full flex-col bg-[#0b0b0c] text-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-6 py-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs font-medium text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Outline
              </button>
            )}
            <div className="flex items-center gap-1 rounded-lg bg-white/[0.04] p-1">
              <span className="rounded-md bg-white/10 px-3 py-1 text-xs font-medium text-white">
                Report
              </span>
            </div>
          </div>
          <OutlinePhaseStepperBar
            activePhase="3"
            bundle={phaseBundle}
            onSelectPhase={onSelectPhaseReport}
          />
        </div>

        <div className="h-full overflow-y-auto p-6 pb-24">
          <div className="mx-auto max-w-4xl space-y-8">
            {/* Header */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  <BookOpen className="h-3 w-3 text-emerald-300" />
                  Phase 3 • Chapter Pedagogical Contents
                </span>
                {phase3Report.unitId && (
                  <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[11px] text-white/50">
                    Unit ID: {phase3Report.unitId}
                  </span>
                )}
              </div>
              <h2 className="text-2xl font-bold text-white">{phase3Report.unitTitle}</h2>
              <dl className="flex flex-wrap gap-x-8 gap-y-2 text-xs text-white/40">
                {classNameLabel && (
                  <div className="flex gap-2">
                    <dt className="font-medium text-white/60">Class:</dt>
                    <dd>{classNameLabel}</dd>
                  </div>
                )}
                {subjectNameLabel && (
                  <div className="flex gap-2">
                    <dt className="font-medium text-white/60">Subject:</dt>
                    <dd>{subjectNameLabel}</dd>
                  </div>
                )}
                <div className="flex gap-2">
                  <dt className="font-medium text-white/60">Stage:</dt>
                  <dd>Outline (Phase 3 • Chapter Pedagogical Contents)</dd>
                </div>
              </dl>
            </div>

            {/* Stats */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-white/60">Chapter Pedagogical Contents Stats</h3>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {totalChapters} Chapter(s) • Ready for Phase 4
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Chapters', value: totalChapters },
                  { label: 'Topics Mapped', value: totalTopics },
                  { label: 'Bloom Objectives (Rule of 4)', value: totalObjectives },
                  { label: '"I know..." Prerequisites', value: totalPrerequisites },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-white/10 bg-white/[0.02] p-3"
                  >
                    <div className="text-xs text-white/40">{stat.label}</div>
                    <div className="mt-1 text-lg font-semibold text-white">{stat.value}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Summary */}
            {phase3Report.summary.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-medium text-white/60">Chapter Contents Summary</h3>
                <ul className="space-y-2 text-sm text-white/80">
                  {phase3Report.summary.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Chapters Breakdown */}
            <div className="space-y-5">
              <h3 className="text-sm font-medium text-white/60">
                Chapters ({phase3Report.chapters.length})
              </h3>
              <div className="space-y-5">
                {phase3Report.chapters.map((ch, idx) => (
                  <div
                    key={ch.id || `ch-${idx}`}
                    className="rounded-xl border border-white/10 bg-white/[0.02] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                            Chapter {idx + 1}
                          </span>
                          {ch.existingChapterId && (
                            <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/50">
                              id: {ch.existingChapterId}
                            </span>
                          )}
                        </div>
                        <h4 className="text-base font-semibold text-white">{ch.chapter}</h4>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-sky-300">
                          {ch.topics.length} Topic{ch.topics.length === 1 ? '' : 's'}
                        </span>
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                          {ch.objectives.length} Objectives
                        </span>
                        {ch.topics.some(t => (t.alignedObjectives?.length ?? 0) > 0) && (
                          <span
                            className={`rounded-full border px-2 py-0.5 ${
                              (ch.uncoveredObjectives?.length ?? 0) === 0
                                ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300'
                                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                            }`}
                          >
                            {(ch.uncoveredObjectives?.length ?? 0) === 0
                              ? 'Constructive Alignment: 4/4'
                              : `Uncovered Obj: ${ch.uncoveredObjectives?.join(', ')}`}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Description */}
                    {ch.description && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                          Chapter Description
                        </div>
                        <p className="text-xs text-white/80 leading-relaxed">{ch.description}</p>
                      </div>
                    )}

                    {/* Objectives (Rule of 4) */}
                    {ch.objectives.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                          Learning Objectives ({ch.objectives.length})
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                          {ch.objectives.map((obj, oIdx) => (
                            <div
                              key={`obj-${oIdx}`}
                              className="flex items-start justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.02] p-3"
                            >
                              <span className="text-xs text-white/85 leading-relaxed">{obj}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Prerequisites ("I know...") */}
                    {ch.prerequisites.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                          Prerequisites (&quot;I know...&quot; Affirmations • {ch.prerequisites.length})
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {ch.prerequisites.map((prereq, pIdx) => (
                            <span
                              key={`prereq-${pIdx}`}
                              className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-1.5 text-xs text-emerald-200/90"
                            >
                              {prereq}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Topics */}
                    {ch.topics.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                          Ordered Topics for Phase 4 Mapping ({ch.topics.length})
                        </div>
                        <div className="space-y-2">
                          {ch.topics.map((tp, tIdx) => (
                            <div
                              key={tp.id || `tp-${tIdx}`}
                              className="rounded-lg border border-white/10 bg-white/[0.02] p-3 space-y-1.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-medium text-white">
                                  {idx + 1}.{tIdx + 1} {tp.title}
                                </span>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {tp.alignedObjectives?.map((objNum) => (
                                    <span
                                      key={`tp-obj-${objNum}`}
                                      className="rounded border border-cyan-500/25 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300"
                                      title={`Constructively aligned with Chapter Objective ${objNum}`}
                                    >
                                      Obj {objNum}
                                    </span>
                                  ))}
                                  {tp.coordinates?.map((coord, cIdx) => (
                                    <span
                                      key={`tp-coord-${cIdx}`}
                                      className="rounded border border-sky-500/20 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] text-sky-300"
                                    >
                                      id: {coord}
                                    </span>
                                  ))}
                                  <span
                                    className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${
                                      tp.sourceType === 'synthesized'
                                        ? 'border-purple-500/30 bg-purple-500/10 text-purple-300'
                                        : tp.sourceType === 'upgrade'
                                          ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                                          : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                    }`}
                                  >
                                    {tp.sourceType === 'synthesized'
                                      ? 'synthesized gap'
                                      : tp.sourceType === 'upgrade'
                                        ? 'upgrade'
                                        : 'textbook'}
                                  </span>
                                </div>
                              </div>
                              {tp.scopeNote && (
                                <p className="text-[11px] text-white/55 leading-relaxed">{tp.scopeNote}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Floating Action Button (FAB) with --> to Proceed to Phase 4 (Mapping Contents) */}
        {onProceedToPhase4 && (
          <button
            type="button"
            data-engine-phase3-proceed-fab
            onClick={() => onProceedToPhase4(phase3Report)}
            aria-label={`Proceed to Phase 4 (Mapping Contents) for ${phase3Report.unitTitle}`}
            title={`Proceed to Phase 4 (Mapping Contents) for "${phase3Report.unitTitle}"`}
            className="group absolute bottom-6 right-6 z-20 flex h-12 w-12 items-center justify-center rounded-full bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-950/60 ring-1 ring-cyan-300/40 transition-all hover:scale-105 hover:bg-cyan-400 active:scale-95"
          >
            <ArrowRight className="h-5 w-5 stroke-[2.5] transition-transform group-hover:translate-x-0.5" />
          </button>
        )}
      </div>
    );
  }

  if (phase2bReport) {
    const totalChapters = phase2bReport.chapters.length;
    const totalCoordinates = phase2bReport.chapters.reduce((sum, c) => sum + (c.coordinates?.length ?? 0), 0);
    const totalIntegratedGaps = phase2bReport.chapters.reduce((sum, c) => sum + (c.integratedGaps?.length ?? 0), 0);

    return (
      <div className="relative flex h-full w-full flex-col bg-[#0b0b0c] text-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-6 py-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs font-medium text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Outline
              </button>
            )}
            <div className="flex items-center gap-1 rounded-lg bg-white/[0.04] p-1">
              <span className="rounded-md bg-white/10 px-3 py-1 text-xs font-medium text-white">
                Report
              </span>
            </div>
          </div>
          <OutlinePhaseStepperBar
            activePhase="2B"
            bundle={phaseBundle}
            onSelectPhase={onSelectPhaseReport}
          />
        </div>

        <div className="h-full overflow-y-auto p-6 pb-24">
          <div className="mx-auto max-w-4xl space-y-8">
            {/* Header */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  <BookOpen className="h-3 w-3 text-emerald-300" />
                  Phase 2B • Course Structure (Units &amp; Chapters)
                </span>
                {phase2bReport.unitId && (
                  <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[11px] text-white/50">
                    Unit ID: {phase2bReport.unitId}
                  </span>
                )}
              </div>
              <h2 className="text-2xl font-bold text-white">{phase2bReport.unitTitle}</h2>
              <dl className="flex flex-wrap gap-x-8 gap-y-2 text-xs text-white/40">
                {classNameLabel && (
                  <div className="flex gap-2">
                    <dt className="font-medium text-white/60">Class:</dt>
                    <dd>{classNameLabel}</dd>
                  </div>
                )}
                {subjectNameLabel && (
                  <div className="flex gap-2">
                    <dt className="font-medium text-white/60">Subject:</dt>
                    <dd>{subjectNameLabel}</dd>
                  </div>
                )}
                <div className="flex gap-2">
                  <dt className="font-medium text-white/60">Stage:</dt>
                  <dd>Outline (Phase 2B • Course Structure Skeleton)</dd>
                </div>
              </dl>
            </div>

            {/* Stats */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-white/60">Unit &amp; Chapter Structural Skeleton Stats</h3>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {totalChapters} Chapter(s) • Ready for Phase 3
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { label: 'Ordered Chapters', value: totalChapters },
                  { label: 'Textbook Coordinates', value: totalCoordinates },
                  { label: 'Integrated Syllabus Gaps', value: totalIntegratedGaps },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-white/10 bg-white/[0.02] p-3"
                  >
                    <div className="text-xs text-white/40">{stat.label}</div>
                    <div className="mt-1 text-lg font-semibold text-white">{stat.value}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Summary */}
            {phase2bReport.summary.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-medium text-white/60">Course Structure Summary</h3>
                <ul className="space-y-2 text-sm text-white/80">
                  {phase2bReport.summary.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Chapters Breakdown */}
            <div className="space-y-5">
              <h3 className="text-sm font-medium text-white/60">
                Ordered Chapters ({phase2bReport.chapters.length})
              </h3>
              <div className="space-y-4">
                {phase2bReport.chapters.map((ch, idx) => (
                  <div
                    key={ch.id || `ch-${idx}`}
                    className="rounded-xl border border-white/10 bg-white/[0.02] p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                            Chapter {idx + 1}
                          </span>
                          {ch.existingChapterId && (
                            <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/50">
                              id: {ch.existingChapterId}
                            </span>
                          )}
                          {ch.sourceSubdomainId && (
                            <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/50">
                              from: {ch.sourceSubdomainId}
                            </span>
                          )}
                        </div>
                        <h4 className="text-base font-semibold text-white">{ch.chapter}</h4>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {ch.coordinates?.map((coord, cIdx) => (
                          <span
                            key={`ch-coord-${cIdx}`}
                            className="rounded border border-sky-500/20 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] text-sky-300"
                          >
                            id: {coord}
                          </span>
                        ))}
                      </div>
                    </div>

                    {ch.rationale && (
                      <p className="text-xs text-white/80 leading-relaxed">{ch.rationale}</p>
                    )}

                    {ch.integratedGaps && ch.integratedGaps.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                          Integrated Syllabus Gaps / Upgrades ({ch.integratedGaps.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {ch.integratedGaps.map((gap, gIdx) => (
                            <span
                              key={`gap-${gIdx}`}
                              className="rounded-md border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200"
                            >
                              {gap}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Floating Action Button (FAB) with --> to Proceed to Phase 3 (Chapter Pedagogical Contents) */}
        {onProceedToPhase3 && (
          <button
            type="button"
            data-engine-phase2b-proceed-fab
            onClick={() => onProceedToPhase3(phase2bReport)}
            aria-label={`Proceed to Phase 3 (Chapter Pedagogical Contents) for ${phase2bReport.unitTitle}`}
            title={`Proceed to Phase 3 (Chapter Pedagogical Contents) for "${phase2bReport.unitTitle}"`}
            className="group absolute bottom-6 right-6 z-20 flex h-12 w-12 items-center justify-center rounded-full bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-950/60 ring-1 ring-cyan-300/40 transition-all hover:scale-105 hover:bg-cyan-400 active:scale-95"
          >
            <ArrowRight className="h-5 w-5 stroke-[2.5] transition-transform group-hover:translate-x-0.5" />
          </button>
        )}
      </div>
    );
  }

  if (phase2aReport) {
    const totalAligned = phase2aReport.subdomains.reduce((sum, s) => sum + s.alignedItems.length, 0);
    const totalMissing = phase2aReport.subdomains.reduce((sum, s) => sum + s.missingItems.length, 0);
    const totalTopics = phase2aReport.subdomains.reduce((sum, s) => sum + s.estimatedTopics.length, 0);

    return (
      <div className="relative flex h-full w-full flex-col bg-[#0b0b0c] text-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-6 py-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs font-medium text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Outline
              </button>
            )}
            <div className="flex items-center gap-1 rounded-lg bg-white/[0.04] p-1">
              <span className="rounded-md bg-white/10 px-3 py-1 text-xs font-medium text-white">
                Report
              </span>
            </div>
          </div>
          <OutlinePhaseStepperBar
            activePhase="2A"
            bundle={phaseBundle}
            onSelectPhase={onSelectPhaseReport}
          />
        </div>

        <div className="h-full overflow-y-auto p-6 pb-24">
          <div className="mx-auto max-w-4xl space-y-8">
            {/* Header */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-medium text-cyan-300">
                  <GitBranch className="h-3 w-3 text-cyan-300" />
                  Phase 2A • Finding Domain Scope (Subdomain Breakdown)
                </span>
                {phase2aReport.unitId && (
                  <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[11px] text-white/50">
                    Unit ID: {phase2aReport.unitId}
                  </span>
                )}
              </div>
              <h2 className="text-2xl font-bold text-white">{phase2aReport.domainTitle}</h2>
              <dl className="flex flex-wrap gap-x-8 gap-y-2 text-xs text-white/40">
                {classNameLabel && (
                  <div className="flex gap-2">
                    <dt className="font-medium text-white/60">Class:</dt>
                    <dd>{classNameLabel}</dd>
                  </div>
                )}
                {subjectNameLabel && (
                  <div className="flex gap-2">
                    <dt className="font-medium text-white/60">Subject:</dt>
                    <dd>{subjectNameLabel}</dd>
                  </div>
                )}
                <div className="flex gap-2">
                  <dt className="font-medium text-white/60">Stage:</dt>
                  <dd>Outline (Phase 2A • Subdomains)</dd>
                </div>
              </dl>
            </div>

            {/* Stats */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-white/60">Subdomain Partitioning Stats</h3>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-xs font-medium text-cyan-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {phase2aReport.subdomains.length} Subdomain(s) Ready for Phase 2B
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Subdomains', value: phase2aReport.subdomains.length },
                  { label: 'Aligned Textbook Headings', value: totalAligned },
                  { label: 'Integrated Syllabus Gaps', value: totalMissing },
                  { label: 'Estimated Topics', value: totalTopics },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-white/10 bg-white/[0.02] p-3"
                  >
                    <div className="text-xs text-white/40">{stat.label}</div>
                    <div className="mt-1 text-lg font-semibold text-white">{stat.value}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Summary */}
            {phase2aReport.summary.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-medium text-white/60">Partitioning Summary</h3>
                <ul className="space-y-2 text-sm text-white/80">
                  {phase2aReport.summary.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Subdomains Breakdown */}
            <div className="space-y-4">
              <h3 className="text-sm font-medium text-white/60">
                Logical Subdomains ({phase2aReport.subdomains.length})
              </h3>
              <div className="space-y-4">
                {phase2aReport.subdomains.map((sd, idx) => (
                  <div
                    key={sd.id || `sd-${idx}`}
                    className="rounded-xl border border-white/10 bg-white/[0.02] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                            Subdomain {idx + 1}
                          </span>
                          {sd.existingChapterId && (
                            <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/50">
                              id: {sd.existingChapterId}
                            </span>
                          )}
                        </div>
                        <h4 className="text-base font-semibold text-white">{sd.title}</h4>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                          {sd.alignedItems.length} Aligned
                        </span>
                        {sd.missingItems.length > 0 && (
                          <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-300">
                            {sd.missingItems.length} Gap(s) Integrated
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-white/70 leading-relaxed">{sd.rationale}</p>

                    {sd.estimatedTopics.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-medium text-white/45">
                          Planned Topics ({sd.estimatedTopics.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {sd.estimatedTopics.map((topic, tIdx) => (
                            <span
                              key={`topic-${tIdx}`}
                              className="rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-white/80"
                            >
                              {topic}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {sd.alignedItems.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <div className="text-[11px] font-medium text-white/45">
                          Mapped Textbook Headings ({sd.alignedItems.length})
                        </div>
                        <div className="space-y-2">
                          {sd.alignedItems.map((entry, aIdx) => (
                            <ScopeEntryCard key={`sd-aligned-${aIdx}`} entry={entry} />
                          ))}
                        </div>
                      </div>
                    )}

                    {sd.missingItems.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <div className="text-[11px] font-medium text-amber-300/80">
                          Integrated Missing / Upgrade Scope ({sd.missingItems.length})
                        </div>
                        <div className="space-y-2">
                          {sd.missingItems.map((entry, mIdx) => (
                            <ScopeEntryCard key={`sd-missing-${mIdx}`} entry={entry} />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Floating Action Button (FAB) with --> to Proceed to Phase 2B */}
        {onProceedToPhase2B && (
          <button
            type="button"
            data-engine-phase2a-proceed-fab
            onClick={() => onProceedToPhase2B(phase2aReport)}
            aria-label={`Proceed to Phase 2B (Course Structure) for ${phase2aReport.domainTitle}`}
            title={`Proceed to Phase 2B (Course Structure) for "${phase2aReport.domainTitle}"`}
            className="group absolute bottom-6 right-6 z-20 flex h-12 w-12 items-center justify-center rounded-full bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-950/60 ring-1 ring-cyan-300/40 transition-all hover:scale-105 hover:bg-cyan-400 active:scale-95"
          >
            <ArrowRight className="h-5 w-5 stroke-[2.5] transition-transform group-hover:translate-x-0.5" />
          </button>
        )}
      </div>
    );
  }

  if (!domain) return null;

  const hasGapsOrWarnings = domain.stats.missing > 0 || domain.warnings.length > 0;

  return (
    <div className="relative flex h-full w-full flex-col bg-[#0b0b0c] text-white overflow-hidden">
      {/* Top Bar matching EngineReviewView Report header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-6 py-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs font-medium text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Outline
            </button>
          )}
          <div className="flex items-center gap-1 rounded-lg bg-white/[0.04] p-1">
            <span className="rounded-md bg-white/10 px-3 py-1 text-xs font-medium text-white">
              Report
            </span>
          </div>
        </div>
        <OutlinePhaseStepperBar
          activePhase="1"
          bundle={phaseBundle}
          onSelectPhase={onSelectPhaseReport}
        />
      </div>

      {/* Report Body styled identically to EngineReviewView Report tab */}
      <div className="h-full overflow-y-auto p-6 pb-24">
        <div className="mx-auto max-w-4xl space-y-8">
          {/* Header */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-medium text-white/70">
                <Layers className="h-3 w-3 text-white/50" />
                {domain.isExistingUnit ? 'Existing Outline Unit • Phase 1 Audit' : 'Core Curriculum Domain • Phase 1 Alignment'}
              </span>
              {domain.unitId && (
                <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[11px] text-white/50">
                  ID: {domain.unitId}
                </span>
              )}
            </div>
            <h2 className="text-2xl font-bold text-white">{domain.title}</h2>
            <dl className="flex flex-wrap gap-x-8 gap-y-2 text-xs text-white/40">
              {classNameLabel && (
                <div className="flex gap-2">
                  <dt className="font-medium text-white/60">Class:</dt>
                  <dd>{classNameLabel}</dd>
                </div>
              )}
              {subjectNameLabel && (
                <div className="flex gap-2">
                  <dt className="font-medium text-white/60">Subject:</dt>
                  <dd>{subjectNameLabel}</dd>
                </div>
              )}
              <div className="flex gap-2">
                <dt className="font-medium text-white/60">Stage:</dt>
                <dd>Outline (Phase 1)</dd>
              </div>
              {domain.subtitle && (
                <div className="flex gap-2">
                  <dt className="font-medium text-white/60">Scope:</dt>
                  <dd>{domain.subtitle}</dd>
                </div>
              )}
            </dl>
          </div>

          {/* Stats */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-white/60">Stats</h3>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                  !hasGapsOrWarnings
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                }`}
              >
                {!hasGapsOrWarnings ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" />
                )}
                {!hasGapsOrWarnings ? 'Fully Aligned' : `${domain.stats.missing} Gap(s) / Upgrade(s)`}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[
                { label: 'Aligned Scope', value: domain.stats.aligned },
                { label: 'Missing / Upgrade Scope', value: domain.stats.missing },
                { label: 'Out of Scope / Drift', value: domain.stats.outOfScope },
                { label: 'Chapters', value: domain.stats.chaptersCount },
                { label: 'Topics', value: domain.stats.topicsCount },
                {
                  label: 'Headers / Segments',
                  value: `${domain.stats.headersCount} / ${domain.stats.segmentsCount}`,
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border border-white/10 bg-white/[0.02] p-3"
                >
                  <div className="text-xs text-white/40">{stat.label}</div>
                  <div className="mt-1 text-lg font-semibold text-white">{stat.value}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Summary */}
          {domain.summary.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-medium text-white/60">Summary</h3>
              <ul className="space-y-2 text-sm text-white/80">
                {domain.summary.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-white/40" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Aligned Scope */}
          <div className="space-y-3">
            <h3 className="text-sm font-medium text-white/60">
              {domain.isExistingUnit
                ? `Aligned & Already Built (${domain.alignedScope.length})`
                : `Aligned Scope (${domain.alignedScope.length})`}
            </h3>
            {domain.alignedScope.length > 0 ? (
              <div className="space-y-2">
                {domain.alignedScope.map((entry, idx) => (
                  <ScopeEntryCard key={`aligned-${idx}`} entry={entry} />
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-white/10 bg-white/[0.02] p-4 text-xs text-white/40">
                No aligned scope items recorded for this domain yet.
              </div>
            )}
          </div>

          {/* Missing & Upgrade Scope */}
          <div className="space-y-3">
            <h3 className="text-sm font-medium text-white/60">
              {domain.isExistingUnit
                ? `Missing & Upgrade Scope (${domain.missingScope.length})`
                : `Missing Scope (${domain.missingScope.length})`}
            </h3>
            {domain.missingScope.length > 0 ? (
              <div className="space-y-2">
                {domain.missingScope.map((entry, idx) => (
                  <ScopeEntryCard key={`missing-${idx}`} entry={entry} />
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-white/10 bg-white/[0.02] p-4 text-xs text-white/40">
                No missing or incomplete scope items identified for this domain.
              </div>
            )}
          </div>

          {/* Out of Scope & Drift */}
          <div className="space-y-3">
            <h3 className="text-sm font-medium text-white/60">
              {domain.isExistingUnit
                ? `Out of Scope & Drift (${domain.outOfScope.length})`
                : `Out of Scope (${domain.outOfScope.length})`}
            </h3>
            {domain.outOfScope.length > 0 ? (
              <div className="space-y-2">
                {domain.outOfScope.map((entry, idx) => (
                  <ScopeEntryCard key={`out-${idx}`} entry={entry} />
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-white/10 bg-white/[0.02] p-4 text-xs text-white/40">
                No out-of-scope or drift items flagged for this domain.
              </div>
            )}
          </div>

          {/* Warnings */}
          {domain.warnings.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-medium text-amber-400/80">Warnings</h3>
              <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-4">
                <ul className="space-y-1.5 text-xs text-amber-300/90">
                  {domain.warnings.map((warning, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                      <span>{warning}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Floating Action Button (FAB) with --> to Proceed to Phase 2 for this domain */}
      {onProceedWithDomain && (
        <button
          type="button"
          data-engine-phase1-proceed-fab
          onClick={() => onProceedWithDomain(domain)}
          aria-label={`Proceed to Phase 2 with ${domain.title}`}
          title={`Proceed to Phase 2 with "${domain.title}"`}
          className="group absolute bottom-6 right-6 z-20 flex h-12 w-12 items-center justify-center rounded-full bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-950/60 ring-1 ring-cyan-300/40 transition-all hover:scale-105 hover:bg-cyan-400 active:scale-95"
        >
          <ArrowRight className="h-5 w-5 stroke-[2.5] transition-transform group-hover:translate-x-0.5" />
        </button>
      )}
    </div>
  );
}
