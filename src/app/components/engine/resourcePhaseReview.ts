import {
  formatResourceCartridgeLabel,
  type EngineResourcePhase1Report,
  type EngineResourcePhase2Report,
} from '../../../utils/ResourcePrompts/Framework/shared';
import {
  RESOURCE_BASE_KNOWLEDGE_STEPS,
  isResourceBaseKnowledgeTodoComplete,
  type EngineResourceBaseKnowledgeMcqItem,
  type EngineResourceBaseKnowledgeTodoState,
  type ResourceBaseKnowledgeStepKey,
} from '../../../utils/ResourcePrompts/BaseKnowledgeMode';
import {
  isResourcePhase3TodoComplete,
  type EngineResourcePhase3Report,
  type EngineResourcePhase3TodoState,
} from '../../../utils/ResourcePrompts/Phase3Mode';
import type { DemoReview, ReviewAnalysis } from './EngineReviewView';
import type { OutlinePhaseReview } from './outlinePhaseReview';

type Labels = { className?: string; subjectName?: string };
type Change = DemoReview['report']['changes'][number];
type Section = NonNullable<Change['sections']>[number];

const plural = (count: number, noun: string) =>
  `${count.toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`;

export function resourcePhase1ReportReview(
  report: EngineResourcePhase1Report,
  labels: Labels,
): OutlinePhaseReview {
  const recLabel = formatResourceCartridgeLabel(
    report.cartridgeRecommendation.recommendedCartridge,
  );
  const totalCheckpoints = report.topics.reduce(
    (sum, t) => sum + (t.suggestedCheckpointCount || 2),
    0,
  );

  // Change 1: Chapter Overview, Objectives & Key Vocabulary
  const overviewSections: Section[] = [
    ...(report.learningObjectives.length > 0
      ? [{ label: 'Learning objectives', items: report.learningObjectives }]
      : []),
    ...(report.keyVocabulary.length > 0
      ? [
          {
            label: `Key vocabulary (${plural(report.keyVocabulary.length, 'term')})`,
            items: report.keyVocabulary.map(kv => `${kv.term}: ${kv.definition}`),
          },
        ]
      : []),
  ];

  const chapterScopeCard: Change = {
    title: `Chapter Scope & Overview: ${report.chapterTitle}`,
    action: `${plural(report.topics.length, 'topic')} · ${plural(report.keyVocabulary.length, 'key term')}`,
    path: [report.chapterTitle, 'Chapter Overview & Vocabulary'],
    summary: report.chapterOverview,
    description: `Synthesizes what "${report.chapterTitle}" covers, its measurable learning objectives, and key terms to unpack across the chapter resource.`,
    reason: '',
    sections: overviewSections,
  };

  // Change 2: Cartridge Recommendation & 4-Cartridge Suitability Analysis
  const cartridgeSections: Section[] = [
    {
      label: `Why ${recLabel} is recommended`,
      items: [
        report.cartridgeRecommendation.rationale,
        ...(report.cartridgeRecommendation.stepwiseNotes
          ? [report.cartridgeRecommendation.stepwiseNotes]
          : []),
      ],
    },
    ...(report.cartridgeRecommendation.evaluations.length > 0
      ? [
          {
            label: 'Comparison across all 4 Resource Cartridges',
            items: report.cartridgeRecommendation.evaluations.map(
              ev =>
                `${formatResourceCartridgeLabel(ev.cartridge)} (${ev.suitability}): ${ev.reason}`,
            ),
          },
        ]
      : []),
    ...(report.stepImageSuggestions.length > 0
      ? [
          {
            label: `Visual step image suggestions (${plural(report.stepImageSuggestions.length, 'image')})`,
            items: report.stepImageSuggestions.map(im => {
              const orient = im.gridLayout === 'portrait' ? 'Portrait 7:10' : 'Landscape 10:7';
              return `${im.title}${im.topicTitle ? ` [${im.topicTitle}]` : ''} (${orient}): ${im.imagePrompt} (Purpose: ${im.referenceSpec})`;
            }),
          },
        ]
      : []),
  ];

  const cartridgeCard: Change = {
    title: `Cartridge Suggestion: ${recLabel}`,
    action: 'Recommended Cartridge · Suitability analysis',
    path: [report.chapterTitle, 'Cartridge Recommendation'],
    description:
      'Evaluates Tree Stepwise (multi-row text/equation line connections), Image Stepwise (visual steps without line connections), Concept Mapping (pattern slots & mapped examples), and Legacy study guide formats against this chapter’s content.',
    reason: '',
    sections: cartridgeSections,
  };

  // Changes 3 .. N+2: Topic-by-Topic Blueprint
  const topicCards: Change[] = report.topics.map(tp => ({
    title: `Topic ${tp.topicNumber}: ${tp.title}`,
    action: `${plural(tp.suggestedCheckpointCount, 'section checkpoint')} · Topic blueprint`,
    path: [report.chapterTitle, `Topic ${tp.topicNumber}`],
    summary: tp.summary,
    description: `Planned coverage, core concepts, and worked example / interactive walkthrough for Topic ${tp.topicNumber}.`,
    reason: '',
    sections: [
      ...(tp.keyConcepts.length > 0
        ? [{ label: 'Key concepts to teach', items: tp.keyConcepts }]
        : []),
      ...(tp.workedExampleOrActivityIdea
        ? [{ label: 'Planned worked example / interactive activity', items: [tp.workedExampleOrActivityIdea] }]
        : []),
    ],
  }));

  // Change N+3: Section Checkpoints, Exercise & Assignment Plan
  const assessmentCard: Change = {
    title: `Checkpoints, Exercise & Assignment Plan`,
    action: `${plural(totalCheckpoints, 'section checkpoint')} · Exercise & Assignment`,
    path: [report.chapterTitle, 'Assessments & Checkpoints'],
    description:
      'Plans low-level reading checkpoints inside each section alongside chapter-wide Exercise and Assignment assessments.',
    reason: '',
    sections: [
      {
        label: 'Section checkpoints (*.mcqs)',
        items: [report.assessmentPlan.sectionCheckpointsSummary],
      },
      {
        label: 'Chapter Exercise plan',
        items: [report.assessmentPlan.exercisePlan],
      },
      {
        label: 'Chapter Assignment plan',
        items: [report.assessmentPlan.assignmentPlan],
      },
    ],
  };

  const allCards: Change[] = [
    chapterScopeCard,
    cartridgeCard,
    ...topicCards,
    assessmentCard,
  ];

  return {
    title: `Phase 1: Chapter Resource Blueprint`,
    review: {
      stage: 'Resource',
      chapter: report.chapterTitle,
      target: 'Phase 1 · Resource Blueprint',
      before: {},
      after: {},
      context: {
        className: labels.className || 'Curriculum',
        subject: labels.subjectName || 'Subject',
        chapter: report.chapterTitle,
        segments: report.topics.map(t => t.title),
      },
      report: {
        summary: report.summary,
        changes: allCards,
        warnings: report.warnings,
      },
    },
    analysis: {
      details: [
        { label: 'Stage', value: 'Resource · Phase 1 Blueprint' },
        { label: 'Chapter', value: report.chapterTitle },
        { label: 'Suggested Cartridge', value: recLabel },
      ],
      stats: [
        { label: 'Topics in scope', count: report.topics.length },
        { label: 'Key vocabulary', count: report.keyVocabulary.length },
        { label: 'Section checkpoints', count: totalCheckpoints },
        { label: 'Cartridge options', count: 4 },
      ],
      approveDescription:
        'Approves this Phase 1 Resource Blueprint and opens Base Knowledge Setup so each of the 5 foundation sections is generated step by step.',
      declineDescription:
        'Closes this blueprint without approving so you can request adjustments in chat.',
      note: 'Next, Aura will generate the 5 shared Base Knowledge sections step by step (Overview -> Objectives -> Introduction -> Key Words -> Assessment) using dedicated section prompts before Cartridge selection.',
    },
  };
}

export function resourcePhase2ReportReview(
  report: EngineResourcePhase2Report,
  labels: Labels,
): OutlinePhaseReview {
  const qPerSec = report.recommendedMcqsPerSection || 2;

  const makeBaseCard = (
    title: string,
    action: string,
    leafPath: string,
    plan: EngineResourcePhase2Report['overviewPlan'],
  ): Change => ({
    title,
    action,
    path: [report.chapterTitle, leafPath],
    summary: plan.summary,
    description: plan.sourceMapping,
    reason: '',
    sections: [
      ...(plan.plannedPoints.length > 0
        ? [{ label: 'Planned content points', items: plan.plannedPoints }]
        : []),
      {
        label: `Section checkpoints (${plural(qPerSec, 'MCQ')})`,
        items: [
          plan.mcqFocus,
          ...(plan.sampleMcqStem ? [`Sample question: ${plan.sampleMcqStem}`] : []),
        ],
      },
      ...(plan.suggestedImagePrompt
        ? [{ label: 'Optional visual prompt', items: [plan.suggestedImagePrompt] }]
        : []),
    ],
  });

  const overviewCard = makeBaseCard(
    'Overview + MCQs',
    `overview.text + ${plural(qPerSec, 'MCQ')}`,
    'Overview',
    report.overviewPlan,
  );
  const objectivesCard = makeBaseCard(
    'Objectives + MCQs',
    `Chapter objectives + ${plural(qPerSec, 'MCQ')}`,
    'Objectives',
    report.objectivesPlan,
  );
  const introductionCard = makeBaseCard(
    'Introduction + MCQs',
    `introduction.text + ${plural(qPerSec, 'MCQ')}`,
    'Introduction',
    report.introductionPlan,
  );

  const keyWordsCard: Change = {
    title: `Key Words + MCQs & Matching Exercise (${plural(report.keyWordsPlan.plannedTerms.length, 'term')})`,
    action: `${plural(report.keyWordsPlan.plannedTerms.length, 'term')} · Matching game + ${plural(qPerSec, 'MCQ')}`,
    path: [report.chapterTitle, 'Key Words'],
    summary: report.keyWordsPlan.summary,
    description: `${report.keyWordsPlan.sourceMapping} Powers both the Read Key Words section and the interactive Key Words matching exercise.`,
    reason: '',
    sections: [
      ...(report.keyWordsPlan.plannedTerms.length > 0
        ? [
            {
              label: `Planned vocabulary terms (${plural(report.keyWordsPlan.plannedTerms.length, 'term')})`,
              items: report.keyWordsPlan.plannedTerms.map(t => `${t.word}: ${t.definition}`),
            },
          ]
        : []),
      {
        label: `Key Words checkpoints (${plural(qPerSec, 'MCQ')})`,
        items: [
          report.keyWordsPlan.mcqFocus,
          ...(report.keyWordsPlan.sampleMcqStem
            ? [`Sample question: ${report.keyWordsPlan.sampleMcqStem}`]
            : []),
        ],
      },
    ],
  };

  const assessmentCard: Change = {
    title: `Assessment — Self-Check Reflection (${plural(report.assessmentPlan.plannedStatements.length, 'statement')})`,
    action: `${plural(report.assessmentPlan.plannedStatements.length, 'statement')} · End-of-chapter checklist`,
    path: [report.chapterTitle, 'Assessment'],
    summary: report.assessmentPlan.summary,
    description: report.assessmentPlan.toneNote,
    reason: '',
    sections: [
      ...(report.assessmentPlan.plannedStatements.length > 0
        ? [
            {
              label: 'Planned learner self-check statements ("I can...")',
              items: report.assessmentPlan.plannedStatements,
            },
          ]
        : []),
    ],
  };

  const allCards: Change[] = [
    overviewCard,
    objectivesCard,
    introductionCard,
    keyWordsCard,
    assessmentCard,
  ];

  return {
    title: `Phase 2: Base Knowledge Blueprint`,
    review: {
      stage: 'Resource',
      chapter: report.chapterTitle,
      target: 'Phase 2 · Base Knowledge Blueprint',
      before: {},
      after: {},
      context: {
        className: labels.className || 'Curriculum',
        subject: labels.subjectName || 'Subject',
        chapter: report.chapterTitle,
        segments: [
          'Overview',
          'Objectives',
          'Introduction',
          'Key Words',
          'Assessment',
        ],
      },
      report: {
        summary: report.summary,
        changes: allCards,
        warnings: report.warnings,
      },
    },
    analysis: {
      details: [
        { label: 'Stage', value: 'Resource · Phase 2 Base Knowledge' },
        { label: 'Chapter', value: report.chapterTitle },
        { label: 'Scope', value: 'Overview, Objectives, Introduction, Key Words, Assessment' },
      ],
      stats: [
        { label: 'Base sections', count: 5 },
        { label: 'Key words', count: report.keyWordsPlan.plannedTerms.length },
        { label: 'Self-checks', count: report.assessmentPlan.plannedStatements.length },
        { label: 'MCQs per section', count: qPerSec },
      ],
      approveDescription:
        'Approves this Base Knowledge Blueprint and opens the Content Language & Checkpoint confirmation card to generate the Base Knowledge JSON.',
      declineDescription:
        'Closes this blueprint without approving so you can request adjustments in chat.',
      note: 'Approving generates Overview, Objectives, Introduction, Key Words, and Assessment cleanly (leaving Step-by-Step Understanding, Exercise, and Assignment empty), followed by the Cartridge picker once saved.',
    },
  };
}

function formatMcqReviewSection(
  mcqs: ReadonlyArray<EngineResourceBaseKnowledgeMcqItem>,
  label = 'Generated Section Checkpoints (MCQs)',
): Section | null {
  if (!mcqs || mcqs.length === 0) return null;
  return {
    label: `${label} (${mcqs.length})`,
    items: mcqs.map((q, idx) => ({
      text: `Q${idx + 1}: ${q.question}`,
      items: [
        ...q.options.map((opt, oIdx) => {
          const letter = String.fromCharCode(65 + oIdx);
          const isKey = oIdx === q.correctAnswer;
          return `${isKey ? '[Correct] ' : ''}${letter}. ${opt}`;
        }),
        ...(q.explanation ? [`Explanation: ${q.explanation}`] : []),
      ],
    })),
  };
}

export function resourceBaseKnowledgeTodoReview(
  todo: EngineResourceBaseKnowledgeTodoState,
  labels: Labels,
  focusedStepKey?: ResourceBaseKnowledgeStepKey | null,
): { review: DemoReview; analysis: ReviewAnalysis } {
  const completedCount = todo.tasks.filter(t => t.status === 'completed').length;
  const totalMcqs =
    (todo.sections.overview?.mcqs.length ?? 0) +
    (todo.sections.objectives?.mcqs.length ?? 0) +
    (todo.sections.introduction?.mcqs.length ?? 0) +
    (todo.sections.key_words?.mcqs.length ?? 0);

  const focusedDescriptor = focusedStepKey
    ? RESOURCE_BASE_KNOWLEDGE_STEPS.find(s => s.key === focusedStepKey) ?? null
    : null;
  const visibleDescriptors = focusedDescriptor
    ? [focusedDescriptor]
    : RESOURCE_BASE_KNOWLEDGE_STEPS;

  const changes: Change[] = visibleDescriptors.map(desc => {
    const taskEntry = todo.tasks.find(t => t.key === desc.key) ?? {
      key: desc.key,
      status: 'pending' as const,
    };
    const statusBadge =
      taskEntry.status === 'completed'
        ? `Step ${desc.stepNumber} · Completed`
        : taskEntry.status === 'running'
          ? `Step ${desc.stepNumber} · Generating`
          : taskEntry.status === 'paused'
            ? `Step ${desc.stepNumber} · Paused`
            : `Step ${desc.stepNumber} · Pending`;

    if (desc.key === 'overview') {
      const sec = todo.sections.overview;
      const mcqSec = sec ? formatMcqReviewSection(sec.mcqs) : null;
      return {
        title: `Step 1: ${desc.title}`,
        description: sec
          ? `Generated ${sec.text.length} welcoming chapter overview & roadmap paragraph${sec.text.length === 1 ? '' : 's'} and ${sec.mcqs.length} comprehension MCQ${sec.mcqs.length === 1 ? '' : 's'}.`
          : taskEntry.error || desc.subtitle,
        reason: 'Welcomes learners, previews what the entire chapter is about and what they will learn, and gives a clear heads-up of the key words, topics, Exercise, Assignment, and self-check ahead.',
        action: statusBadge,
        path: ['overview'],
        ...(sec
          ? {
              stats: [
                { label: 'Paragraphs', value: sec.text.length },
                { label: 'MCQs', value: sec.mcqs.length },
              ],
              content: sec.text.join('\n\n'),
              sections: [...(mcqSec ? [mcqSec] : [])],
            }
          : {}),
      };
    }

    if (desc.key === 'objectives') {
      const sec = todo.sections.objectives;
      const mcqSec = sec ? formatMcqReviewSection(sec.mcqs, 'Action-Demonstrating Checkpoints (MCQs)') : null;
      return {
        title: `Step 2: ${desc.title}`,
        description: sec
          ? `Loaded ${sec.text.length} chapter learning objective${sec.text.length === 1 ? '' : 's'} from the Chapter Outline and generated ${sec.mcqs.length} skill-demonstration MCQ${sec.mcqs.length === 1 ? '' : 's'}.`
          : taskEntry.error || desc.subtitle,
        reason: 'Uses the Chapter’s approved Outline learning objectives directly and checks learner ability to apply them.',
        action: statusBadge,
        path: ['objectives'],
        ...(sec
          ? {
              stats: [
                { label: 'Objectives', value: sec.text.length },
                { label: 'MCQs', value: sec.mcqs.length },
              ],
              sections: [
                {
                  label: `Learning Objectives (${sec.text.length})`,
                  items: sec.text.map((obj, idx) => `${idx + 1}. ${obj}`),
                },
                ...(mcqSec ? [mcqSec] : []),
              ],
            }
          : {}),
      };
    }

    if (desc.key === 'introduction') {
      const sec = todo.sections.introduction;
      const mcqSec = sec ? formatMcqReviewSection(sec.mcqs) : null;
      return {
        title: `Step 3: ${desc.title}`,
        description: sec
          ? `Generated ${sec.text.length} warm introductory summary paragraph${sec.text.length === 1 ? '' : 's'} with relatable examples and analogies plus ${sec.mcqs.length} comprehension MCQ${sec.mcqs.length === 1 ? '' : 's'}.`
          : taskEntry.error || desc.subtitle,
        reason: 'Summarizes all chapter topics in a warm, welcoming way with everyday examples and analogies to prepare learners without stating every detail.',
        action: statusBadge,
        path: ['introduction'],
        ...(sec
          ? {
              stats: [
                { label: 'Paragraphs', value: sec.text.length },
                { label: 'MCQs', value: sec.mcqs.length },
              ],
              sections: [
                {
                  label: `Introduction Paragraphs (${sec.text.length})`,
                  items: sec.text.map((p, idx) => `Paragraph ${idx + 1}: ${p}`),
                },
                ...(mcqSec ? [mcqSec] : []),
              ],
            }
          : {}),
      };
    }

    if (desc.key === 'key_words') {
      const sec = todo.sections.key_words;
      const mcqSec = sec ? formatMcqReviewSection(sec.mcqs, 'Vocabulary Checkpoints (MCQs)') : null;
      return {
        title: `Step 4: ${desc.title}`,
        description: sec
          ? `Extracted ${sec.terms.length} academic terms with 1-sentence non-self-referential definitions and ${sec.mcqs.length} vocabulary MCQ${sec.mcqs.length === 1 ? '' : 's'}.`
          : taskEntry.error || desc.subtitle,
        reason: 'Powers both the Read glossary and the interactive Key Words matching stage.',
        action: statusBadge,
        path: ['key_words'],
        ...(sec
          ? {
              stats: [
                { label: 'Key Words', value: sec.terms.length },
                { label: 'MCQs', value: sec.mcqs.length },
              ],
              sections: [
                {
                  label: `Key Terms & Definitions (${sec.terms.length})`,
                  items: sec.terms.map((t, idx) => `${idx + 1}. ${t.word} — ${t.definition}`),
                },
                ...(mcqSec ? [mcqSec] : []),
              ],
            }
          : {}),
      };
    }

    const ass = todo.sections.assessment;
    return {
      title: `Step 5: ${desc.title}`,
      description: ass
        ? `Generated ${ass.length} first-person "I can..." self-evaluation statement${ass.length === 1 ? '' : 's'} aligned 1-to-1 with chapter Topics.`
        : taskEntry.error || desc.subtitle,
      reason: 'Gives learners a measurable competence checklist at the end of the chapter.',
      action: statusBadge,
      path: ['assessment'],
      ...(ass
        ? {
            stats: [{ label: 'Self-Check Items', value: ass.length }],
            sections: [
              {
                label: `Self-Check Statements (${ass.length})`,
                items: ass.map((item, idx) => `${idx + 1}. ${item}`),
              },
            ],
          }
        : {}),
    };
  });

  const pausedWarnings = todo.tasks
    .filter(t => t.status === 'paused' && t.error)
    .map(t => `${t.key}: ${t.error}`);
  const isComplete = isResourceBaseKnowledgeTodoComplete(todo);

  return {
    review: {
      stage: 'Resource',
      chapter: focusedDescriptor
        ? `${todo.chapterTitle} — Step ${focusedDescriptor.stepNumber}: ${focusedDescriptor.title}`
        : `${todo.chapterTitle} — Base Knowledge (${completedCount}/5 Sections)`,
      before: null,
      after: null,
      context: {
        className: labels.className || 'Curriculum',
        subject: labels.subjectName || 'Subject',
        chapter: todo.chapterTitle,
        segments: RESOURCE_BASE_KNOWLEDGE_STEPS.map(s => s.title),
      },
      report: {
        summary: focusedDescriptor
          ? [
              `Inspecting Step ${focusedDescriptor.stepNumber} of 5 (${focusedDescriptor.title}) for "${todo.chapterTitle}" (${todo.contentLanguage}).`,
              'Click another step in the Base Knowledge To-do list to inspect its generated content, or click the selected step again to view all 5 sections together.',
            ]
          : [
              `Base Knowledge generation progress for "${todo.chapterTitle}": ${completedCount} of 5 sections complete (${todo.contentLanguage}).`,
              'Click any individual step in the Base Knowledge To-do list to focus on that section’s generated text, terms, and checkpoint MCQs.',
            ],
        changes,
        warnings: pausedWarnings,
      },
    },
    analysis: {
      details: [
        { label: 'Stage', value: 'Resource · Base Knowledge To-do' },
        { label: 'Chapter', value: todo.chapterTitle },
        ...(focusedDescriptor
          ? [{ label: 'Focused step', value: `Step ${focusedDescriptor.stepNumber} · ${focusedDescriptor.title}` }]
          : []),
        { label: 'Language', value: todo.contentLanguage },
        { label: 'Progress', value: `${completedCount}/5 complete (${todo.status})` },
      ],
      stats: [
        { label: 'Sections ready', count: completedCount },
        { label: 'Total sections', count: 5 },
        { label: 'Key words', count: todo.sections.key_words?.terms.length ?? 0 },
        { label: 'Self-checks', count: todo.sections.assessment?.length ?? 0 },
        { label: 'Checkpoints ready', count: totalMcqs },
      ],
      approveDescription:
        'Opens the compiled Base Knowledge proposal in Review Mode so you can preview and save it to Aura_Resources.',
      declineDescription: 'Closes this Base Knowledge step inspection view.',
      canApprove: isComplete,
      note: isComplete
        ? 'All 5 Base Knowledge sections are complete. Click Approve to open the full Review Mode comparison (Preview / JSON / Save), or click any step in the To-do list to inspect it individually.'
        : 'Base Knowledge sections are being generated one by one. Click any completed step in the To-do list to inspect what was generated.',
    },
  };
}

export function resourcePhase3ReportReview(
  report: EngineResourcePhase3Report,
  labels: Labels,
): OutlinePhaseReview {
  const cartridgeLabel = formatResourceCartridgeLabel(report.selectedCartridge);
  const totalStepImages = (report.imageStepwiseTopics ?? []).reduce(
    (sum, tp) => sum + tp.stepImages.length,
    0,
  );
  const changes: Change[] = report.topicPlans.map(tp => {
    const matchedImgTopic = (report.imageStepwiseTopics ?? []).find(
      it => it.topicNumber === tp.topicNumber,
    );
    const sections: Section[] = [
      ...(matchedImgTopic
        ? [
            {
              label: `Teacher Starting Problem & Uploaded Step Images (${matchedImgTopic.stepImages.length})`,
              items: [
                `Starting Problem (${matchedImgTopic.problemFormat}): ${matchedImgTopic.problemContent}`,
                ...matchedImgTopic.stepImages.map(
                  (img, idx) =>
                    `Step ${idx + 1} (${img.name}): ${
                      img.pins.length > 0
                        ? `${plural(img.pins.length, 'numbered pin')} placed on image`
                        : 'Full step visual (0 pins)'
                    }`,
                ),
              ],
            },
          ]
        : []),
      ...(tp.plannedStepsOrBullets.length > 0
        ? [
            {
              label:
                report.selectedCartridge === 'legacy'
                  ? 'Planned Teachable-Fact Paragraphs'
                  : report.selectedCartridge === 'concept-mapping'
                    ? 'Planned Concept Slots & Examples'
                    : 'Planned Worked Steps',
              items: tp.plannedStepsOrBullets,
            },
          ]
        : []),
      ...(tp.guidedPracticePlan
        ? [{ label: 'Guided Practice Plan', items: [tp.guidedPracticePlan] }]
        : []),
      ...(tp.imageRecommendation
        ? [
            {
              label: `Topic Image Recommendation (${tp.imageRecommendation.orientation})`,
              items: [
                `Title: ${tp.imageRecommendation.title}`,
                `Description: ${tp.imageRecommendation.description}`,
                `Image Prompt: ${tp.imageRecommendation.imagePrompt}`,
              ],
            },
          ]
        : []),
    ];
    return {
      title: `Topic ${tp.topicNumber}: ${tp.topicTitle}`,
      description: tp.approachSummary,
      reason: tp.skillOrFocus,
      action: `${cartridgeLabel.replace(/\s+Cartridge$/i, '')} · Topic ${tp.topicNumber}`,
      path: ['step_by_step_understanding', tp.topicNumber - 1],
      stats: [
        { label: 'Cartridge', value: cartridgeLabel },
        { label: 'Suggested MCQs', value: report.recommendedQuestionsPerTopic },
        ...(matchedImgTopic
          ? [{ label: 'Step Images', value: matchedImgTopic.stepImages.length }]
          : []),
      ],
      ...(sections.length > 0 ? { sections } : {}),
    };
  });

  return {
    review: {
      stage: 'Resource',
      chapter: `${report.chapterTitle} — Phase 3: ${cartridgeLabel}`,
      before: null,
      after: null,
      context: {
        className: labels.className || 'Curriculum',
        subject: labels.subjectName || 'Subject',
        chapter: report.chapterTitle,
        segments: report.topicPlans.map(tp => tp.topicTitle),
      },
      report: {
        summary: [report.overview, ...report.summary],
        changes,
        warnings: report.warnings,
      },
    },
    analysis: {
      details: [
        { label: 'Stage', value: 'Resource · Phase 3 Blueprint' },
        { label: 'Chapter', value: report.chapterTitle },
        { label: 'Cartridge', value: cartridgeLabel },
        { label: 'Language', value: report.contentLanguage },
      ],
      stats: [
        { label: 'Topics planned', count: report.topicPlans.length },
        ...(totalStepImages > 0 ? [{ label: 'Uploaded step images', count: totalStepImages }] : []),
        { label: 'Suggested MCQs / topic', count: report.recommendedQuestionsPerTopic },
      ],
      approveDescription:
        report.selectedCartridge === 'legacy'
          ? 'Approves this Phase 3 Legacy Blueprint and opens Topic Question Count & optional Topic Image upload setup.'
          : 'Approves this Phase 3 Blueprint and opens Topic Question Count confirmation to generate each Topic step by step.',
      declineDescription:
        'Closes this Phase 3 Blueprint without approving so you can refine it via Feedback.',
      note: 'Phase 3 builds ONLY step_by_step_understanding[] one Topic at a time, keeping saved Base Knowledge intact and leaving Exercise and Assignment untouched for Phase 4.',
    },
  };
}

export function resourcePhase3TodoReview(
  todo: EngineResourcePhase3TodoState,
  labels: Labels,
  focusedTopicNumber?: number | null,
): { review: DemoReview; analysis: ReviewAnalysis } {
  const completedCount = todo.tasks.filter(t => t.status === 'completed').length;
  const cartridgeLabel = formatResourceCartridgeLabel(todo.selectedCartridge);
  const visibleTasks =
    focusedTopicNumber && todo.tasks.some(t => t.topicNumber === focusedTopicNumber)
      ? todo.tasks.filter(t => t.topicNumber === focusedTopicNumber)
      : todo.tasks;
  const focusedTask = focusedTopicNumber
    ? todo.tasks.find(t => t.topicNumber === focusedTopicNumber) ?? null
    : null;

  const changes: Change[] = visibleTasks.map(task => {
    const gen = todo.generatedTopics[task.topicNumber];
    const statusBadge =
      task.status === 'completed'
        ? `Topic ${task.topicNumber} · Completed`
        : task.status === 'running'
          ? `Topic ${task.topicNumber} · Generating`
          : task.status === 'paused'
            ? `Topic ${task.topicNumber} · Paused`
            : `Topic ${task.topicNumber} · Pending`;

    if (!gen) {
      return {
        title: `Topic ${task.topicNumber}: ${task.topicTitle}`,
        description: task.error || `Waiting to generate ${cartridgeLabel} content for "${task.topicTitle}".`,
        reason: `${cartridgeLabel} topic generation`,
        action: statusBadge,
        path: ['step_by_step_understanding', task.topicNumber - 1],
      };
    }

    const sections: Section[] = [];
    if (Array.isArray(gen.bullet_points) && gen.bullet_points.length > 0) {
      sections.push({
        label: `Bullet Points (${gen.bullet_points.length})`,
        items: gen.bullet_points.map((b: any, idx: number) => `${idx + 1}. ${String(b)}`),
      });
    }
    if (Array.isArray(gen.explanation_points) && gen.explanation_points.length > 0) {
      sections.push({
        label: `Generalized Rules / Explanation Points (${gen.explanation_points.length})`,
        items: gen.explanation_points.map((p: any, idx: number) => `${idx + 1}. ${String(p)}`),
      });
    }
    if (gen.concept_map && typeof gen.concept_map === 'object') {
      const pills = Array.isArray(gen.concept_map.pills) ? gen.concept_map.pills : [];
      const exs = Array.isArray(gen.concept_map.examples) ? gen.concept_map.examples : [];
      if (pills.length > 0) {
        sections.push({
          label: `Concept Map Slots (${pills.length})`,
          items: pills.map((p: any) => `${p.name}: ${p.explanation}`),
        });
      }
      if (exs.length > 0) {
        sections.push({
          label: `Mapped Examples (${exs.length})`,
          items: exs.map((e: any, idx: number) => ({
            text: `Example ${idx + 1}: ${e.sentence} (${e.syntax})`,
            items: [
              e.explanation,
              ...Object.entries(e.mapping || {}).map(
                ([slot, val]: [string, any]) => `${slot} -> "${val?.value ?? ''}": ${val?.explanation ?? ''}`,
              ),
            ],
          })),
        });
      }
    }
    const exList = Array.isArray(gen.example)
      ? gen.example
      : gen.example && typeof gen.example === 'object'
        ? [gen.example]
        : [];
    exList.forEach((ex: any, exIdx: number) => {
      const steps = Array.isArray(ex?.steps) ? ex.steps : [];
      sections.push({
        label: `Worked Example${exList.length > 1 ? ` ${exIdx + 1}` : ''} (Problem: ${ex?.problem?.content ?? ''})`,
        items: [
          ...steps.map((st: any) => ({
            text: `Step ${st.step_number}: ${st.title} — ${st.understand_this || ''}`,
            items: [
              ...(st?.value?.type === 'image'
                ? [
                    `Step Image: ${Array.isArray(st.value.content) ? st.value.content[0] : st.value.content}${
                      Array.isArray(st.value.annotations) && st.value.annotations.length > 0
                        ? ` (${st.value.annotations.length} pin(s))`
                        : ''
                    }`,
                  ]
                : []),
              ...(Array.isArray(st?.follow_this)
                ? st.follow_this.map(
                    (f: any, fIdx: number) =>
                      `[${f?.exp_index ?? fIdx + 1}] ${typeof f === 'string' ? f : f?.text ?? ''}`,
                  )
                : []),
            ],
          })),
          ...(ex?.final_answer ? [`Final Answer: ${ex.final_answer}`] : []),
        ],
      });
    });

    const mcqSec = formatMcqReviewSection(
      Array.isArray(gen.mcqs) ? gen.mcqs : [],
      'Topic Checkpoints (MCQs)',
    );
    if (mcqSec) sections.push(mcqSec);

    return {
      title: `Topic ${task.topicNumber}: ${task.topicTitle}`,
      description: task.detail || `Generated ${cartridgeLabel} content for "${task.topicTitle}".`,
      reason: `Isolated single-topic ${cartridgeLabel} generation.`,
      action: statusBadge,
      path: ['step_by_step_understanding', task.topicNumber - 1],
      sections,
    };
  });

  const isComplete = isResourcePhase3TodoComplete(todo);
  const pausedWarnings = todo.tasks
    .filter(t => t.status === 'paused' && t.error)
    .map(t => `Topic ${t.topicNumber} (${t.topicTitle}): ${t.error}`);

  return {
    review: {
      stage: 'Resource',
      chapter: focusedTask
        ? `${todo.chapterTitle} — Topic ${focusedTask.topicNumber}: ${focusedTask.topicTitle}`
        : `${todo.chapterTitle} — Phase 3 Topics (${completedCount}/${todo.tasks.length})`,
      before: null,
      after: null,
      context: {
        className: labels.className || 'Curriculum',
        subject: labels.subjectName || 'Subject',
        chapter: todo.chapterTitle,
        segments: todo.tasks.map(t => t.topicTitle),
      },
      report: {
        summary: focusedTask
          ? [
              `Inspecting Topic ${focusedTask.topicNumber} of ${todo.tasks.length} ("${focusedTask.topicTitle}") built with ${cartridgeLabel}.`,
              'Click another Topic in the Step-by-Step To-do list to inspect it, or click the selected Topic again to view all Topics together.',
            ]
          : [
              `Step-by-Step Understanding progress for "${todo.chapterTitle}" (${cartridgeLabel}): ${completedCount} of ${todo.tasks.length} topics complete.`,
              'Click any Topic row in the Step-by-Step To-do list to inspect its generated content and checkpoints.',
            ],
        changes,
        warnings: pausedWarnings,
      },
    },
    analysis: {
      details: [
        { label: 'Stage', value: 'Resource · Phase 3 To-do' },
        { label: 'Cartridge', value: cartridgeLabel },
        ...(focusedTask
          ? [{ label: 'Focused topic', value: `Topic ${focusedTask.topicNumber} · ${focusedTask.topicTitle}` }]
          : []),
        { label: 'Language', value: todo.contentLanguage },
        { label: 'Progress', value: `${completedCount}/${todo.tasks.length} complete (${todo.status})` },
      ],
      stats: [
        { label: 'Topics ready', count: completedCount },
        { label: 'Total topics', count: todo.tasks.length },
        { label: 'MCQs / topic', count: todo.questionsPerTopic },
      ],
      approveDescription:
        'Opens the compiled Step-by-Step Understanding proposal in Review Mode so you can preview the live Cartridge and save to Aura_Resources.',
      declineDescription: 'Closes this Topic inspection view.',
      canApprove: isComplete,
      note: isComplete
        ? 'All Topics are complete. Click Approve to open the full Review Mode comparison (Preview / JSON / Save).'
        : 'Topics are being generated one by one using only that Topic’s content and the selected Cartridge prompt.',
    },
  };
}
