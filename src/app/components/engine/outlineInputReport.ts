import type { EngineInlineInputPrompt } from '../../../utils/engineChats';
import type {
  EngineOutlinePhase1DomainReport,
  EngineOutlinePhase2AReport,
  EngineOutlinePhase2BReport,
  EngineOutlinePhase3Report,
  EngineOutlinePhase4Report,
  EngineOutlinePhase5Report,
  OutlineReportFeedbackTarget,
} from '../../../utils/engineRequestHandler';
import type { EngineAssessmentPhase1DomainReport } from '../../../utils/AssessmentPrompts/Framework/shared';
import type { EnginePresentPhase1SegmentReport } from '../../../utils/PresentPrompts/Framework/shared';
import type { EngineLessonPhase1Report } from '../../../utils/LessonPrompts/Framework/shared';
import type {
  EngineResourcePhase1Report,
  EngineResourcePhase2Report,
} from '../../../utils/ResourcePrompts/Framework/shared';
import type { EngineResourcePhase3Report } from '../../../utils/ResourcePrompts/Phase3Mode';

type ReportSource = {
  phase1Domains?: EngineOutlinePhase1DomainReport[];
  phase2StructurePromptForDomain?: EngineOutlinePhase1DomainReport;
  phase2aReport?: EngineOutlinePhase2AReport;
  phase2bStructurePromptForReport?: EngineOutlinePhase2AReport;
  phase2bReport?: EngineOutlinePhase2BReport;
  phase2Units?: EngineOutlinePhase2BReport[];
  phase3TopicsPromptForReport?: EngineOutlinePhase2BReport;
  phase3Report?: EngineOutlinePhase3Report;
  phase4Report?: EngineOutlinePhase4Report;
  phase5SegmentsPromptForReport?: EngineOutlinePhase4Report;
  phase5Report?: EngineOutlinePhase5Report;
  assessmentPhase1Domains?: EngineAssessmentPhase1DomainReport[];
  presentPhase1Segments?: EnginePresentPhase1SegmentReport[];
  lessonPhase1Report?: EngineLessonPhase1Report;
  resourcePhase1Report?: EngineResourcePhase1Report;
  resourcePhase2Report?: EngineResourcePhase2Report;
  resourcePhase3Report?: EngineResourcePhase3Report;
};

type OutlineInputReport =
  | { phase: '1'; report: EngineOutlinePhase1DomainReport; allDomains: EngineOutlinePhase1DomainReport[] }
  | { phase: '2A'; report: EngineOutlinePhase2AReport }
  | { phase: '2'; report: EngineOutlinePhase2BReport }
  | { phase: '4'; report: EngineOutlinePhase4Report };

const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const stripNodePrefix = (raw: string) =>
  raw
    .trim()
    .replace(/^(?:Examinable Domain|Domain|Subdomain|Unit|Chapter|Topic|Segment)\s+\d+(?:\.\d+)*\s*:\s*/i, '')
    .trim();
const matchesTitle = (actual: string, candidate?: string) => {
  if (!candidate?.trim()) return false;
  return (
    sameTitle(actual, candidate) ||
    (Boolean(stripNodePrefix(actual)) &&
      sameTitle(stripNodePrefix(actual), stripNodePrefix(candidate)))
  );
};

/** Resolve existing reports rather than duplicating large mapped-content reports in form storage. */
export function resolveOutlineInputReport(
  prompt: EngineInlineInputPrompt,
  history: readonly ReportSource[],
): OutlineInputReport | undefined {
  if (
    prompt.kind !== 'custom_phase2_structure' &&
    prompt.kind !== 'custom_phase3_topics' &&
    prompt.kind !== 'custom_phase5_segments'
  ) return undefined;
  for (let i = history.length - 1; i >= 0; i--) {
    const source = history[i];
    if (prompt.kind === 'custom_phase2_structure') {
      const subdomains = source.phase2bStructurePromptForReport ?? source.phase2aReport;
      if (subdomains && sameTitle(subdomains.domainTitle, prompt.domainTitle)) {
        return { phase: '2A', report: subdomains };
      }
      const domains = source.phase1Domains ?? [];
      const domain = source.phase2StructurePromptForDomain;
      const match = domain && sameTitle(domain.title, prompt.domainTitle)
        ? domain
        : domains.find(d => sameTitle(d.title, prompt.domainTitle));
      if (match) return { phase: '1', report: match, allDomains: domains.length ? domains : [match] };
    }
    if (prompt.kind === 'custom_phase3_topics') {
      const units = [
        ...(source.phase3TopicsPromptForReport ? [source.phase3TopicsPromptForReport] : []),
        ...(source.phase2Units ?? []),
        ...(source.phase2bReport ? [source.phase2bReport] : []),
      ];
      const report = units.find(unit => sameTitle(unit.unitTitle, prompt.unitTitle));
      if (report) return { phase: '2', report };
    }
    if (prompt.kind === 'custom_phase5_segments') {
      const report = source.phase5SegmentsPromptForReport ?? source.phase4Report;
      if (report && sameTitle(report.unitTitle, prompt.unitTitle)) {
        return { phase: '4', report };
      }
    }
  }
  return undefined;
}

/**
 * Resolves the backing phase report for a `report_feedback` card from chat/workflow history
 * so `Open Report` and post-reload submissions work without duplicating report payloads in storage.
 */
export function resolveReportFeedbackTarget(
  prompt: EngineInlineInputPrompt,
  history: readonly ReportSource[],
): OutlineReportFeedbackTarget | undefined {
  if (prompt.kind !== 'report_feedback' || prompt.feedbackPhase === 'proposal') {
    return undefined;
  }
  const unitTitleCandidate = prompt.unitTitle || prompt.targetTitle;
  for (let i = history.length - 1; i >= 0; i--) {
    const source = history[i];
    if (prompt.feedbackPhase === 'resource-1') {
      const rep = source.resourcePhase1Report;
      if (
        rep &&
        ((prompt.targetId && rep.chapterId === prompt.targetId) ||
          matchesTitle(rep.chapterTitle, prompt.targetTitle))
      ) {
        return {
          phase: 'resource-1',
          chapterId: rep.chapterId,
          chapterTitle: rep.chapterTitle,
          report: rep,
        };
      }
    } else if (prompt.feedbackPhase === 'resource-2') {
      const rep = source.resourcePhase2Report;
      if (
        rep &&
        ((prompt.targetId && rep.chapterId === prompt.targetId) ||
          matchesTitle(rep.chapterTitle, prompt.targetTitle))
      ) {
        return {
          phase: 'resource-2',
          chapterId: rep.chapterId,
          chapterTitle: rep.chapterTitle,
          report: rep,
        };
      }
    } else if (prompt.feedbackPhase === 'resource-3') {
      const rep = source.resourcePhase3Report;
      if (
        rep &&
        ((prompt.targetId && rep.chapterId === prompt.targetId) ||
          matchesTitle(rep.chapterTitle, prompt.targetTitle))
      ) {
        return {
          phase: 'resource-3',
          chapterId: rep.chapterId,
          chapterTitle: rep.chapterTitle,
          report: rep,
        };
      }
    } else if (prompt.feedbackPhase === 'lesson-1') {
      const rep = source.lessonPhase1Report;
      if (
        rep &&
        ((prompt.targetId && rep.partId === prompt.targetId) ||
          matchesTitle(rep.partTitle, prompt.targetTitle))
      ) {
        return {
          phase: 'lesson-1',
          partId: rep.partId,
          partTitle: rep.partTitle,
          report: rep,
        };
      }
    } else if (prompt.feedbackPhase === 'present-1') {
      const segments = source.presentPhase1Segments ?? [];
      const match = segments.find(
        s => (prompt.targetId && s.id === prompt.targetId) || matchesTitle(s.title, prompt.targetTitle),
      );
      if (match) {
        return {
          phase: 'present-1',
          segmentId: match.id,
          segmentTitle: match.title,
          segment: match,
          allSegments: segments,
        };
      }
    } else if (prompt.feedbackPhase === 'assessment-1') {
      const targetStage: 'Practice' | 'Quiz' = prompt.stage === 'Quiz' ? 'Quiz' : 'Practice';
      const domains = source.assessmentPhase1Domains ?? [];
      const match = domains.find(
        d =>
          (d.stage || 'Practice') === targetStage &&
          ((prompt.targetId && d.id === prompt.targetId) || matchesTitle(d.title, prompt.targetTitle)),
      );
      if (match) {
        return {
          phase: 'assessment-1',
          stage: targetStage,
          domainId: match.id,
          domainTitle: match.title,
          domain: match,
          allDomains: domains,
        };
      }
    } else if (prompt.feedbackPhase === 1) {
      const domains = source.phase1Domains ?? [];
      const match = domains.find(
        d => (prompt.targetId && d.id === prompt.targetId) || matchesTitle(d.title, prompt.targetTitle),
      );
      if (match) {
        return {
          phase: 1,
          domainId: match.id,
          domainTitle: match.title,
          domain: match,
          allDomains: domains,
        };
      }
    } else if (prompt.feedbackPhase === '2a') {
      const rep = source.phase2aReport;
      if (
        rep &&
        ((prompt.targetId && rep.domainId === prompt.targetId) ||
          matchesTitle(rep.domainTitle, prompt.targetTitle))
      ) {
        return {
          phase: '2a',
          domainId: rep.domainId,
          domainTitle: rep.domainTitle,
          report: rep,
        };
      }
    } else if (prompt.feedbackPhase === 2) {
      const units = [
        ...(source.phase2Units ?? []),
        ...(source.phase2bReport ? [source.phase2bReport] : []),
      ];
      const match = units.find(
        u => (prompt.targetId && u.unitId === prompt.targetId) || matchesTitle(u.unitTitle, unitTitleCandidate),
      );
      if (match) {
        return {
          phase: 2,
          unitId: match.unitId,
          unitTitle: match.unitTitle,
          domainId: match.domainId,
          domainTitle: match.domainTitle,
          report: match,
          allUnits: source.phase2Units?.length ? source.phase2Units : [match],
        };
      }
    } else if (prompt.feedbackPhase === 3) {
      const rep = source.phase3Report;
      if (
        rep &&
        ((prompt.targetId && rep.unitId === prompt.targetId) ||
          matchesTitle(rep.unitTitle, unitTitleCandidate))
      ) {
        return {
          phase: 3,
          unitId: rep.unitId,
          unitTitle: rep.unitTitle,
          report: rep,
        };
      }
    } else if (prompt.feedbackPhase === 4) {
      const rep = source.phase4Report;
      if (
        rep &&
        ((prompt.targetId && rep.unitId === prompt.targetId) ||
          matchesTitle(rep.unitTitle, unitTitleCandidate))
      ) {
        return {
          phase: 4,
          unitId: rep.unitId,
          unitTitle: rep.unitTitle,
          focusedTopicKey: prompt.focusedTopicKey ?? null,
          report: rep,
        };
      }
    } else if (prompt.feedbackPhase === 5) {
      const rep = source.phase5Report;
      if (
        rep &&
        ((prompt.targetId && rep.unitId === prompt.targetId) ||
          matchesTitle(rep.unitTitle, unitTitleCandidate))
      ) {
        return {
          phase: 5,
          unitId: rep.unitId,
          unitTitle: rep.unitTitle,
          focusedTopicKey: prompt.focusedTopicKey ?? null,
          report: rep,
        };
      }
    }
  }
  return undefined;
}
