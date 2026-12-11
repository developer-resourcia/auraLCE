import { normalizeQuestionLanguage } from '../../../utils/questionLanguages';
import {
  lessonEmbedSuggestions,
  lessonImageSuggestions,
  type EngineLessonPhase1Report,
} from '../../../utils/LessonPrompts/Framework/shared';
import type { DemoReview } from './EngineReviewView';
import type { OutlinePhaseReview } from './outlinePhaseReview';

type Labels = { className?: string; subjectName?: string };
type Change = DemoReview['report']['changes'][number];
type Section = NonNullable<Change['sections']>[number];

const plural = (count: number, noun: string) =>
  `${count.toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`;

export function lessonPhase1ReportReview(
  report: EngineLessonPhase1Report,
  labels: Labels,
): OutlinePhaseReview {
  const languageLabel = normalizeQuestionLanguage(report.contentLanguage);
  const totalVideoQs = report.videoPlans.reduce((a, v) => a + v.recommendedQuestionCount, 0);
  const imageItems = lessonImageSuggestions(report);
  const embedItems = lessonEmbedSuggestions(report);
  const allPotentialAnnotations = imageItems.flatMap(im => im.potentialAnnotations ?? []);

  // Changes 1..N: Video 1 Questions, Video 2 Questions, ... (each relying solely on that single video's transcript)
  const videoCards: Change[] = report.videoPlans.map(vp => ({
    title: `Video ${vp.videoIndex} Questions: ${vp.title}`,
    action: `${plural(vp.recommendedQuestionCount, 'question')} · Video ${vp.videoIndex} transcript only`,
    path: [report.partTitle, `Video ${vp.videoIndex} Checkpoints`],
    summary: vp.transcriptSummary,
    description: `Relies solely on Video ${vp.videoIndex}'s audio transcript (${vp.name}) with zero cross-video or topic-only leakage.`,
    reason: '',
    sections: [
      ...(vp.keyConcepts.length > 0
        ? [{ label: `Key concepts in Video ${vp.videoIndex} transcript`, items: vp.keyConcepts }]
        : []),
      ...(vp.sampleQuestions.length > 0
        ? [{ label: `Example Video ${vp.videoIndex} questions`, items: vp.sampleQuestions }]
        : []),
    ],
  }));

  // Change N+1: Image Suggestion(s) & Potential Annotations ONLY (composite of all transcripts + topic content & comment; NO questions here)
  const imageSections: Section[] =
    imageItems.length === 1
      ? (() => {
          const im = imageItems[0];
          const prompt = (im.imagePrompt || im.referenceSpec || '').trim();
          const anns = (im.potentialAnnotations ?? []).map(a => `${a.title}: ${a.comment}`);
          return [
            ...(prompt ? [{ label: 'Image prompt', items: [prompt] }] : []),
            ...(im.imagePrompt && im.referenceSpec?.trim()
              ? [{ label: 'Teaching purpose', items: [im.referenceSpec.trim()] }]
              : []),
            ...(anns.length > 0
              ? [{ label: 'Potential annotations', items: anns }]
              : []),
          ];
        })()
      : imageItems.flatMap((im, idx) => {
          const orient = im.gridLayout === 'portrait' ? 'Portrait 7:10' : 'Landscape 10:7';
          const prompt = (im.imagePrompt || im.referenceSpec || '').trim();
          const anns = (im.potentialAnnotations ?? []).map(a => `${a.title}: ${a.comment}`);
          return [
            {
              label: `Image ${idx + 1}: ${im.title} (${orient})`,
              items: [
                ...(prompt ? [`Prompt: ${prompt}`] : []),
                ...(im.referenceSpec?.trim() ? [`Teaching purpose: ${im.referenceSpec.trim()}`] : []),
              ],
            },
            ...(anns.length > 0
              ? [{ label: `Image ${idx + 1} potential annotations`, items: anns }]
              : []),
          ];
        });

  const imageSuggestionCard: Change = {
    title:
      imageItems.length === 1
        ? `Image Suggestion: ${imageItems[0].title}`
        : `Image Suggestions (${plural(imageItems.length, 'image')})`,
    action:
      imageItems.length === 1
        ? `${imageItems[0].gridLayout === 'portrait' ? 'Portrait 7:10' : 'Landscape 10:7'} image · Potential annotations`
        : `${plural(imageItems.length, 'image')} · Potential annotations`,
    path: [report.partTitle, 'Composite Image & Annotations'],
    description: `Derived across all ${plural(report.videoPlans.length, 'video transcript')} and Topic "${report.partTitle}" content and comment (merged when related; dedicated Topic and Video-Transcript visuals when divergent). Covers visual specifications and potential annotation callouts only.`,
    reason: '',
    sections: imageSections,
  };

  // Change N+2: Questions Related to the Image (strictly assessing whether the learner went through the annotations)
  const annotationCoverageSections: Section[] =
    imageItems.length > 1
      ? imageItems
          .filter(im => (im.potentialAnnotations ?? []).length > 0)
          .map((im, idx) => ({
            label: `Annotations assessed on Image ${idx + 1} (${im.title})`,
            items: (im.potentialAnnotations ?? []).map(a => `${a.title}: ${a.comment}`),
          }))
      : allPotentialAnnotations.length > 0
        ? [
            {
              label: 'Annotations assessed by these questions',
              items: allPotentialAnnotations.map(a => `${a.title}: ${a.comment}`),
            },
          ]
        : [];

  const imageQuestionsCard: Change = {
    title: `Image Annotation Questions — ${plural(report.recommendedReadQuestionCount, 'question')} per image`,
    action: 'read[].questions[] · Annotation check',
    path: [report.partTitle, 'Image Annotation Questions'],
    summary:
      report.readQuestionsSummary ||
      `Strictly assesses whether the student went through and read the pinned annotations on the Read image(s).`,
    description: `Strictly tests whether learners clicked through and read the annotations across all suggested Read image(s) covering Topic "${report.partTitle}" and all ${plural(report.videoPlans.length, 'video transcript')}.`,
    reason: '',
    sections: [
      ...annotationCoverageSections,
      ...(report.sampleReadQuestions.length > 0
        ? [{ label: 'Example image annotation questions', items: report.sampleReadQuestions }]
        : []),
    ],
  };

  // Change N+3: Embed Suggestion (composite of all transcripts + topic content & comment)
  const embedSections: Section[] =
    embedItems.length === 1
      ? (() => {
          const em = embedItems[0];
          const prompt = (em.embedPrompt || em.referenceSpec || '').trim();
          return [
            ...(prompt ? [{ label: 'Simulator prompt', items: [prompt] }] : []),
            ...(em.embedPrompt && em.referenceSpec?.trim()
              ? [{ label: 'Teaching purpose', items: [em.referenceSpec.trim()] }]
              : []),
          ];
        })()
      : embedItems.map((em, idx) => ({
          label: `Embed ${idx + 1}: ${em.title} (Interactive .html simulator)`,
          items: [
            ...(em.embedPrompt ? [`Prompt: ${em.embedPrompt.trim()}`] : []),
            ...(em.referenceSpec?.trim() ? [`Teaching purpose: ${em.referenceSpec.trim()}`] : []),
          ],
        }));

  const embedSuggestionCard: Change = {
    title:
      embedItems.length === 1
        ? `Embed Suggestion: ${embedItems[0].title}`
        : `Embed Suggestions (${plural(embedItems.length, 'interactive simulator')})`,
    action:
      embedItems.length === 1
        ? 'Interactive .html simulator · Composite'
        : `${plural(embedItems.length, 'interactive .html simulator')} · Composite`,
    path: [report.partTitle, 'Composite Embed Suggestion'],
    description: `Derived across all ${plural(report.videoPlans.length, 'video transcript')} and Topic "${report.partTitle}" content and comment (merged when related; dedicated Topic and Video-Transcript simulators when divergent). Build self-contained .html simulator(s) from the prompt(s), then upload in Phase 2.`,
    reason: '',
    sections: embedSections,
  };

  // Change N+4: Practice Question Suggestion (composite of all transcripts + topic content & comment)
  const practiceQuestionsCard: Change = {
    title: `Practice Question Suggestion — ${plural(report.recommendedPracticeQuestionCount, 'question')}`,
    action: 'practiceQuestions[] · Composite synthesis',
    path: [report.partTitle, 'Overall Practice Questions'],
    summary:
      report.practiceQuestionsSummary ||
      `Synthesizes comprehensive mastery across all ${plural(report.videoPlans.length, 'video transcript')} combined with Topic "${report.partTitle}" content and comment.`,
    description: `Covers both Topic "${report.partTitle}" content/comment and all ${plural(report.videoPlans.length, 'video transcript')} (merged when related; partitioned across both tracks when divergent). Explanations are authored strictly in English.`,
    reason: '',
    sections:
      report.samplePracticeQuestions.length > 0
        ? [
            {
              label: 'Example practice questions',
              items: report.samplePracticeQuestions,
            },
          ]
        : [],
  };

  return {
    review: {
      stage: 'Lesson',
      chapter: `${report.chapterTitle} — ${report.partTitle}`,
      target: report.partTitle,
      before: [],
      after: [],
      report: {
        summary: report.summary.length > 0 ? report.summary : [report.description],
        changes: [
          ...videoCards,
          imageSuggestionCard,
          imageQuestionsCard,
          embedSuggestionCard,
          practiceQuestionsCard,
        ],
        warnings: report.warnings ?? [],
      },
    },
    analysis: {
      details: [
        { label: 'Class', value: labels.className || 'Not provided' },
        { label: 'Subject', value: labels.subjectName || 'Not provided' },
        { label: 'Chapter', value: report.chapterTitle },
        { label: 'Topic (Part)', value: report.partTitle },
        { label: 'Phase', value: 'Phase 1 · Lesson Blueprint' },
        { label: 'Lesson & question language', value: `${languageLabel} (titles, pins & stems)` },
      ],
      stats: [
        { label: 'Transcribed videos', count: report.videoPlans.length },
        { label: 'Video questions', count: totalVideoQs },
        { label: 'Image questions / img', count: report.recommendedReadQuestionCount },
        { label: 'Practice questions', count: report.recommendedPracticeQuestionCount },
      ],
      approveDescription: `Approve Lesson Blueprint "${report.partTitle}" to auto-capture your ${plural(report.videoPlans.length, 'transcribed video')}, upload optional Read Image(s) and HTML Simulator Embed(s), and generate the complete Lesson in Phase 2.`,
      declineDescription: 'Reject this Lesson Blueprint. Existing lesson contents remain unchanged.',
      note: `Phase 1 Lesson report. Click Approve to proceed to Phase 2 with your auto-captured video(s) and copyable image/simulator suggestions, or use Feedback / chat to refine question counts or prompts.`,
    },
  };
}
