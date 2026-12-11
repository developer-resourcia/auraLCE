import { normalizeQuestionLanguage } from '../../../utils/questionLanguages';
import type { EngineAssessmentPhase1DomainReport } from '../../../utils/AssessmentPrompts/Framework/shared';
import type { DemoReview, ReviewAnalysis } from './EngineReviewView';
import type { OutlinePhaseReview } from './outlinePhaseReview';

type Labels = { className?: string; subjectName?: string };
type Change = DemoReview['report']['changes'][number];
type Section = NonNullable<Change['sections']>[number];

const plural = (count: number, noun: string) =>
  `${count.toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`;

export function assessmentPhase1DomainReview(
  domain: EngineAssessmentPhase1DomainReport,
  labels: Labels,
): OutlinePhaseReview {
  const stage = domain.stage || 'Practice';
  const languageLabel = normalizeQuestionLanguage(domain.questionLanguage);
  const summarySections: Section['items'] = domain.sections.map(sec =>
    sec.items && sec.items.length > 0
      ? { text: sec.title, items: sec.items }
      : sec.title,
  );

  const overviewCard: Change = {
    title: domain.title,
    action: `${plural(domain.sections.length, 'section')} · ${domain.recommendedQuestionCount} suggested ${domain.recommendedQuestionCount === 1 ? 'question' : 'questions'}`,
    path: [domain.chapterTitle, 'Phase 1 · Examinable Domain'],
    summary: domain.description,
    ...(summarySections.length > 0 ? { summarySections } : {}),
    description:
      domain.questionMixSummary ||
      `Suggested share: ${domain.recommendedQuestionCount} ${stage} questions spanning ${plural(domain.bloomBreakdown.length, 'Bloom taxonomy level')}.`,
    reason: '',
    sections: [
      ...(domain.sourceTopics.length > 0
        ? [{ label: 'Aligned chapter topics', items: domain.sourceTopics }]
        : []),
      ...(domain.alignedObjectives.length > 0
        ? [{ label: 'Aligned learning objectives', items: domain.alignedObjectives }]
        : []),
    ],
  };

  const bloomCards: Change[] = domain.bloomBreakdown.map(tier => ({
    title: `${tier.bloomLevel} — ${plural(tier.questionCount, 'question')}`,
    action: tier.formats,
    path: [domain.title, 'Bloom Taxonomy Breakdown'],
    summary: tier.whatIsAssessed,
    description: `Understanding & misconception probed: ${tier.understandingProbed}`,
    reason: '',
    sections:
      tier.sampleQuestions.length > 0
        ? [
            {
              label: 'Example questions that will be asked',
              items: tier.sampleQuestions,
            },
          ]
        : [],
  }));

  return {
    review: {
      stage,
      chapter: `${domain.chapterTitle} — ${domain.title}`,
      target: domain.title,
      before: [],
      after: [],
      report: {
        summary:
          domain.summary.length > 0
            ? domain.summary
            : [domain.description],
        changes: [overviewCard, ...bloomCards],
        warnings: domain.warnings ?? [],
      },
    },
    analysis: {
      details: [
        { label: 'Class', value: labels.className || 'Not provided' },
        { label: 'Subject', value: labels.subjectName || 'Not provided' },
        { label: 'Chapter', value: domain.chapterTitle },
        { label: 'Phase', value: `Phase 1 · ${stage} Examinable Domain` },
        { label: 'Question language', value: `${languageLabel} (stems & options)` },
        ...(domain.questionSamples && domain.questionSamples.length > 0
          ? [
              {
                label: 'Question samples',
                value: domain.questionSamples.map(s => s.name).join(', '),
              },
            ]
          : []),
      ],
      stats: [
        { label: 'Sections', count: domain.sections.length },
        { label: 'Suggested questions', count: domain.recommendedQuestionCount },
        { label: 'Bloom levels', count: domain.bloomBreakdown.length },
        { label: 'Aligned topics', count: domain.sourceTopics.length },
      ],
      approveDescription: `Approve Examinable Domain "${domain.title}" and confirm or adjust its suggested ${plural(domain.recommendedQuestionCount, 'question')} share before generating ${stage} questions in Phase 2.`,
      declineDescription: `Reject this Examinable Domain blueprint. Existing ${stage} questions remain unchanged.`,
      note: `Phase 1 ${stage} report. Click Approve to confirm or customize the suggested ${plural(domain.recommendedQuestionCount, 'question')} for "${domain.title}" and generate them in Phase 2, or use Feedback / chat to edit its sections or Bloom breakdown.`,
    },
  };
}
