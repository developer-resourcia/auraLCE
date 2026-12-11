import { normalizeQuestionLanguage } from '../../../utils/questionLanguages';
import type { EnginePresentPhase1SegmentReport } from '../../../utils/PresentPrompts/Framework/shared';
import type { DemoReview } from './EngineReviewView';
import type { OutlinePhaseReview } from './outlinePhaseReview';

type Labels = { className?: string; subjectName?: string };
type Change = DemoReview['report']['changes'][number];
type Section = NonNullable<Change['sections']>[number];

const plural = (count: number, noun: string) =>
  `${count.toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`;

export function presentPhase1SegmentReview(
  segment: EnginePresentPhase1SegmentReport,
  labels: Labels,
): OutlinePhaseReview {
  const languageLabel = normalizeQuestionLanguage(segment.contentLanguage);
  const summarySections: Section['items'] = segment.sections.map(sec =>
    sec.items && sec.items.length > 0
      ? { text: sec.title, items: sec.items }
      : sec.title,
  );

  const overviewCard: Change = {
    title: `Segment ${segment.segmentOrder}: ${segment.title}`,
    action: `${plural(segment.slideBeats.length, 'slide')} · ${segment.recommendedCheckpointCount} suggested ${segment.recommendedCheckpointCount === 1 ? 'checkpoint' : 'checkpoints'}`,
    path: [segment.partTitle, 'Phase 1 · Present Storyboard'],
    summary: segment.description,
    ...(summarySections.length > 0 ? { summarySections } : {}),
    description: `Planned ${plural(segment.slideBeats.length, 'teaching note slide')}${segment.mediaPlan.length > 0 ? `, ${plural(segment.mediaPlan.length, 'visual/media item')},` : ''} and ${plural(segment.recommendedCheckpointCount, 'in-segment checkpoint question')}.`,
    reason: '',
    sections: [],
  };

  const mediaCards: Change[] = segment.mediaPlan.map(m => {
    if (m.kind === 'image') {
      const prompt = (m.imagePrompt || m.referenceSpec || '').trim();
      return {
        title: `Suggested Image: ${m.title}`,
        action: `${m.gridLayout === 'portrait' ? 'Portrait 7:10' : 'Landscape 10:7'} image`,
        path: [segment.title, 'Image Suggestions'],
        // The purpose is its own section, so the card does not repeat it as a Summary.
        ...(m.imagePrompt ? {} : { summary: m.referenceSpec }),
        description: m.sourceUrl
          ? `A matching source image is available: ${m.sourceUrl}`
          : 'Use the image prompt in an image tool, then upload the image in Phase 2 so Aura can pin its annotations.',
        reason: '',
        sections: [
          ...(prompt ? [{ label: 'Image prompt', items: [prompt] }] : []),
          ...(m.imagePrompt && m.referenceSpec?.trim()
            ? [{ label: 'Teaching purpose', items: [m.referenceSpec.trim()] }]
            : []),
        ],
      };
    }
    if (m.kind === 'embed') {
      const prompt = (m.embedPrompt || m.referenceSpec || '').trim();
      return {
        title: `Suggested Embed: ${m.title}`,
        action: 'Interactive .html simulator',
        path: [segment.title, 'Embed Suggestions'],
        ...(m.embedPrompt ? {} : { summary: m.referenceSpec }),
        description: m.sourceUrl
          ? `A matching simulator embed is available: ${m.sourceUrl}`
          : 'Use the simulator prompt to build a self-contained .html interactive simulation, then upload the .html file in Phase 2.',
        reason: '',
        sections: [
          ...(prompt ? [{ label: 'Simulator prompt', items: [prompt] }] : []),
          ...(m.embedPrompt && m.referenceSpec?.trim()
            ? [{ label: 'Teaching purpose', items: [m.referenceSpec.trim()] }]
            : []),
        ],
      };
    }
    return {
      title: `${m.kind === 'video' ? 'Video' : 'Embed'}: ${m.title}`,
      action: m.kind,
      path: [segment.title, 'Visual & Media Plan'],
      summary: m.referenceSpec,
      description: m.sourceUrl ? `Source URL: ${m.sourceUrl}` : 'Specification ready (attach or assign media URL in editor if desired).',
      reason: '',
      sections: [],
    };
  });

  const checkpointCards: Change[] =
    segment.recommendedCheckpointCount > 0
      ? [
          {
            title: `In-Segment Checkpoints — ${plural(segment.recommendedCheckpointCount, 'question')}`,
            action: 'practiceQuestions[]',
            path: [segment.title, 'Comprehension Checkpoints'],
            summary: `Probes immediate learner comprehension across the ${plural(segment.slideBeats.length, 'slide')} in "${segment.title}".`,
            description: 'Explanations will be authored strictly in English.',
            reason: '',
            sections:
              segment.sampleCheckpoints.length > 0
                ? [
                    {
                      label: 'Example checkpoint questions',
                      items: segment.sampleCheckpoints,
                    },
                  ]
                : [],
          },
        ]
      : [];

  return {
    review: {
      stage: 'Present',
      chapter: `${segment.partTitle} — ${segment.title}`,
      target: segment.title,
      before: [],
      after: [],
      report: {
        summary: segment.summary.length > 0 ? segment.summary : [segment.description],
        changes: [overviewCard, ...mediaCards, ...checkpointCards],
        warnings: segment.warnings ?? [],
      },
    },
    analysis: {
      details: [
        { label: 'Class', value: labels.className || 'Not provided' },
        { label: 'Subject', value: labels.subjectName || 'Not provided' },
        { label: 'Chapter', value: segment.chapterTitle },
        { label: 'Topic (Part)', value: segment.partTitle },
        { label: 'Phase', value: 'Phase 1 · Present Storyboard' },
        { label: 'Slide & question language', value: `${languageLabel} (points & stems)` },
        ...(segment.presentationSamples && segment.presentationSamples.length > 0
          ? [
              {
                label: 'Presentation samples',
                value: segment.presentationSamples.map(s => s.name).join(', '),
              },
            ]
          : []),
      ],
      stats: [
        { label: 'Teaching slides', count: segment.slideBeats.length },
        { label: 'Visual / media items', count: segment.mediaPlan.length },
        { label: 'Suggested checkpoints', count: segment.recommendedCheckpointCount },
      ],
      approveDescription: `Approve Segment Storyboard "${segment.title}" and confirm or adjust its suggested checkpoint count before generating its Present deck in Phase 2.`,
      declineDescription: 'Reject this Segment Storyboard. Existing presentation contents remain unchanged.',
      note: `Phase 1 Present report. Click Approve to confirm or customize the suggested ${plural(segment.recommendedCheckpointCount, 'checkpoint question')} for "${segment.title}" and generate its slides in Phase 2, or use Feedback / chat to refine its slide sequence, image suggestions, or interactive simulator suggestions.`,
    },
  };
}
