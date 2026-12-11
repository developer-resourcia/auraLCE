import type { EngineStageKey, EngineTargetSnapshot } from './engineContextSnapshot';
import type { EngineStage } from './engineValidation';

/**
 * The 5 Canonical Source-Material Tiers across Aura's question-bearing stages:
 *
 * 1. `high_chapter` (High-Level Chapter Family — `Practice`, `Quiz`):
 *    Consumes the Chapter contents directly as a whole (`Aura_Resources.contents` across all
 *    topics + `Outline` `chapterTopics` + chapter attachments) to generate strictly MCQs.
 *
 * 2. `mid_chapter` (Mid-Level Chapter Family — `Resource` -> `exercise` & `assignment`):
 *    Consumes the Chapter contents across the resource to generate mixed-format questions:
 *    MCQs (`multiple_choice`), True/False (`true_or_false`), Open-Ended (`open_ended`),
 *    and Fill-in-the-Blanks (`fill_in_the_blank.questions`).
 *
 * 3. `low_chapter` (Low-Level Chapter Family — `Resource` Section Checkpoints `*.mcqs`):
 *    Uses Chapter content indirectly by fetching strictly from each individual section's own
 *    authored content (`overview.mcqs` <- `overview`, `objectives.mcqs` <- `objectives`,
 *    `introduction.mcqs` <- `introduction`, `key_words.mcqs` <- `key_words`,
 *    `step_by_step_understanding[i].mcqs` <- `step_by_step_understanding[i]`).
 *
 * 4. `segment` (Segment-Level Family — `Present` Only):
 *    Uses the Segment slice of the curriculum (`segmentTitle`, parent topic/header, and the
 *    segment's slide deck: `notes[]`, `images[]`, `annotations[]`, `videos[]`, `embeds[]`)
 *    to generate `practiceQuestions[]`.
 *
 * 5. `lesson_artifact` (Final-Product Artifact Family — `Lesson` Only):
 *    Treats the Lesson as a self-contained final product. Generates questions directly from
 *    the Lesson's own media and instructional artifacts:
 *    - `videos[i].questions[]` <- strictly from `videos[i].transcript` & `videos[i].title`
 *    - `read[i].questions[]` <- strictly from `read[i]` text/visuals & `read[i].annotations[]`
 *    - `practiceQuestions[]` <- synthesized across the Lesson's own `videos[]`, `read[]`, and `embed[]`
 */
export type SourceMaterialTier =
  | 'high_chapter'
  | 'mid_chapter'
  | 'low_chapter'
  | 'segment'
  | 'lesson_artifact';

export type SubjectDomainMode = 'english_grammar' | 'general';

export interface SourceTierDescriptor {
  tier: SourceMaterialTier;
  label: string;
  stages: ReadonlyArray<string>;
  sourceAnchor: string;
  boundaryRule: string;
}

export const SOURCE_MATERIAL_TIERS: Record<SourceMaterialTier, SourceTierDescriptor> = {
  high_chapter: {
    tier: 'high_chapter',
    label: 'High-Level Chapter Family (Direct Chapter -> MCQs)',
    stages: ['Practice', 'Quiz'],
    sourceAnchor:
      'Full Chapter contents directly (`Resource` sections across all topics, `Outline` `chapterTopics`, and any attached chapter files).',
    boundaryRule:
      'Questions must span the chapter topics directly (Practice: >= 2 questions per topic across all chapter topics; Quiz: weighted by chapter learning objectives and cross-topic transfer).',
  },
  mid_chapter: {
    tier: 'mid_chapter',
    label: 'Mid-Level Chapter Family (Direct Chapter -> Mixed-Format Exercise & Assignment)',
    stages: ['Resource (exercise & assignment)'],
    sourceAnchor:
      'Chapter content across `overview`, `objectives`, `introduction`, `key_words`, `step_by_step_understanding[]`, and `guided_practice`.',
    boundaryRule:
      'Generates mixed-format chapter consolidation (`exercise`) and homework (`assignment`) combining MCQs (`multiple_choice`), True/False (`true_or_false`), Open-Ended (`open_ended`), and Fill-in-the-Blanks (`fill_in_the_blank.questions`).',
  },
  low_chapter: {
    tier: 'low_chapter',
    label: 'Low-Level Chapter Family (Indirect Chapter -> Section-Scoped Checkpoints)',
    stages: ['Resource (section mcqs)'],
    sourceAnchor:
      'Strictly the individual section that owns the `mcqs` array (`overview`, `objectives`, `introduction`, `key_words`, or a single `step_by_step_understanding[i]` topic).',
    boundaryRule:
      'Each section checkpoint (`*.mcqs`) must be derived ONLY from the content already written inside that specific section (e.g., `key_words.mcqs` only tests `key_words.terms`; `step_by_step_understanding[i].mcqs` only tests topic `i`). Never leak concepts from later or sibling sections.',
  },
  segment: {
    tier: 'segment',
    label: 'Segment-Level Family (Present Slide Deck -> Segment Checkpoints)',
    stages: ['Present'],
    sourceAnchor:
      'Active curriculum Segment (`segmentTitle`, parent topic/header slice of the chapter `Resource`, and the segment presentation `notes[]`, `images[]`, `annotations[]`, `videos[]`, `embeds[]`).',
    boundaryRule:
      '`practiceQuestions[]` must test only the teaching beats, slide `notes[]`, and visual `annotations[]` delivered in this specific segment, never bleeding into sibling segments of the chapter.',
  },
  lesson_artifact: {
    tier: 'lesson_artifact',
    label: 'Final-Product Artifact Family (Lesson Transcripts, Read Slides & Embeds)',
    stages: ['Lesson'],
    sourceAnchor:
      'Isolated per-video transcripts (`videos[i].transcript`) for video checkpoints, combined with the composite of all `videos[].transcript` + Topic `Content` + Topic `Comment` for `read[]` images/annotations, `read[].questions[]`, `embed[]` simulators, and `practiceQuestions[]`.',
    boundaryRule:
      '`videos[i].questions[]` must be generated strictly and solely from `videos[i].transcript`; `read[i].questions[]` must strictly assess whether learners clicked through and read `read[i].annotations[]`; and `read[]` annotations, `embed[]`, and `practiceQuestions[]` synthesize the composite of all video transcripts plus Topic Content and Topic Comment.',
  },
};

const ENGLISH_GRAMMAR_KEYWORDS =
  /\b(english|grammar|language\s+arts|syntax|morphology|parts?\s+of\s+speech|noun|pronoun|verb|adjective|adverb|preposition|conjunction|interjection|tense|clause|phrase|sentence\s+structure|declarative|interrogative|imperative|exclamatory|subject[\s-]verb|punctuation|voice|active\s+and\s+passive)\b/i;

/**
 * Detects whether the active target context belongs to the `english_grammar` persona mode
 * (`Jake — English Grammar` / `Abigail — Stepwise Grammar`) or the `general` mode
 * (`Jake — General` / `Abigail — Non-Interactive`).
 */
export function detectSubjectDomain(targetSnapshot?: EngineTargetSnapshot | null): SubjectDomainMode {
  if (!targetSnapshot) return 'general';
  const corpus = [
    targetSnapshot.subjectName,
    targetSnapshot.unitTitle,
    targetSnapshot.chapterTitle,
    targetSnapshot.segmentTitle,
  ]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .join(' | ');

  if (ENGLISH_GRAMMAR_KEYWORDS.test(corpus)) {
    return 'english_grammar';
  }

  if (Array.isArray(targetSnapshot.chapterTopics)) {
    const topicText = JSON.stringify(targetSnapshot.chapterTopics);
    if (ENGLISH_GRAMMAR_KEYWORDS.test(topicText)) {
      return 'english_grammar';
    }
  }

  return 'general';
}

/**
 * Resolves which of the 5 Source Material Tiers apply to a given stage.
 */
export function resolveStageSourceTiers(
  stage?: EngineStageKey | EngineStage | string,
): ReadonlyArray<SourceMaterialTier> {
  const raw = String(stage || '').trim().toLowerCase();
  switch (raw) {
    case 'practice':
      return ['high_chapter'];
    case 'quiz':
      return ['high_chapter'];
    case 'resource':
    case 'resources':
      return ['low_chapter', 'mid_chapter'];
    case 'present':
      return ['segment'];
    case 'lesson':
      return ['lesson_artifact'];
    default:
      return [];
  }
}

/**
 * Extracts a concise, human-readable list of chapter topics and subheadings from
 * `targetSnapshot.chapterTopics` so Step 1 can reference the exact topics in its plan.
 */
export function extractTargetTopicsSummary(targetSnapshot?: EngineTargetSnapshot | null): string[] {
  if (!targetSnapshot || !Array.isArray(targetSnapshot.chapterTopics)) {
    return [];
  }

  const summaries: string[] = [];
  for (const rawTopic of targetSnapshot.chapterTopics) {
    if (!rawTopic) continue;
    if (typeof rawTopic === 'string' && rawTopic.trim()) {
      summaries.push(rawTopic.trim());
      continue;
    }
    if (typeof rawTopic === 'object') {
      const topicObj = rawTopic as Record<string, any>;
      const title = String(
        topicObj.topic || topicObj.title || topicObj.topic_heading || topicObj.name || '',
      ).trim();
      const rawSubs = Array.isArray(topicObj.subheadings)
        ? topicObj.subheadings
        : Array.isArray(topicObj.headings)
          ? topicObj.headings
          : Array.isArray(topicObj.headers)
            ? topicObj.headers
            : Array.isArray(topicObj.segments)
              ? topicObj.segments
              : [];
      const subTitles = rawSubs
        .map((sub: any) =>
          typeof sub === 'string'
            ? sub.trim()
            : String(sub?.title || sub?.header || sub?.subheading || sub?.name || '').trim(),
        )
        .filter(Boolean);

      if (title && subTitles.length > 0) {
        summaries.push(`${title} (${subTitles.join(', ')})`);
      } else if (title) {
        summaries.push(title);
      }
    }
  }

  return summaries;
}

/**
 * Counts the effective number of distinct topics/subheadings in `targetSnapshot.chapterTopics`
 * so chapters with 1 top-level topic and multiple subheadings (e.g., 4 subheadings under a
 * single topic) still receive proportional question quotas (>= 2 questions per subheading).
 */
export function countEffectiveTargetSubtopics(targetSnapshot?: EngineTargetSnapshot | null): number {
  if (!targetSnapshot || !Array.isArray(targetSnapshot.chapterTopics) || targetSnapshot.chapterTopics.length === 0) {
    return 4;
  }

  let totalSubunits = 0;
  for (const rawTopic of targetSnapshot.chapterTopics) {
    if (!rawTopic) continue;
    if (typeof rawTopic === 'string' && rawTopic.trim()) {
      totalSubunits += 1;
      continue;
    }
    if (typeof rawTopic === 'object') {
      const topicObj = rawTopic as Record<string, any>;
      const rawSubs = Array.isArray(topicObj.subheadings)
        ? topicObj.subheadings
        : Array.isArray(topicObj.headings)
          ? topicObj.headings
          : Array.isArray(topicObj.headers)
            ? topicObj.headers
            : Array.isArray(topicObj.segments)
              ? topicObj.segments
              : [];
      const validSubCount = rawSubs.filter((sub: any) =>
        typeof sub === 'string'
          ? Boolean(sub.trim())
          : Boolean(String(sub?.title || sub?.header || sub?.subheading || sub?.name || '').trim()),
      ).length;
      totalSubunits += Math.max(1, validSubCount);
    }
  }

  return Math.max(1, totalSubunits || targetSnapshot.chapterTopics.length);
}

/**
 * Step 1 (Analysis & Planning): Builds source-structure inspection and scoping rules
 * tailored to the active stage's Source Material Tier(s) and live target snapshot.
 */
export function buildStep1SourceAnalysisDirections(
  stage: EngineStageKey | EngineStage | string,
  targetSnapshot?: EngineTargetSnapshot,
): string {
  const raw = String(stage || '').trim().toLowerCase();
  const domainMode = detectSubjectDomain(targetSnapshot);
  const topicSummaries = extractTargetTopicsSummary(targetSnapshot);
  const topicLine =
    topicSummaries.length > 0
      ? `- Detected Chapter Topics (${topicSummaries.length}): ${topicSummaries.map((t, i) => `[Topic ${i + 1}] ${t}`).join('; ')}.`
      : '- Inspect `context.target.chapterTopics`, `context.target.currentSummary`, `crossStageDigests`, and any attached files to identify the exact source topics or artifacts.';

  const domainLine =
    domainMode === 'english_grammar'
      ? '- Detected Subject Domain: ENGLISH GRAMMAR (`Jake — English Grammar` & `Abigail — Stepwise Grammar` rules active).'
      : `- Detected Subject Domain: GENERAL SUBJECT (${targetSnapshot?.subjectName ? `"${targetSnapshot.subjectName}" — ` : ''}\`Jake — General\` & \`Abigail — Non-Interactive\` rules active).`;

  if (raw === 'practice') {
    return [
      'SOURCE CONTENT ENGINE — TIER 1A: HIGH-LEVEL CHAPTER FAMILY (`Practice` Bank):',
      domainLine,
      topicLine,
      '- Source Relationship: `Practice` consumes the **Chapter contents directly** across all chapter topics (`Resource` `key_words`, `step_by_step_understanding[]` with `understand_this`, `follow_this`, `know_this`, `remember_this`, StepWise boxes, and `guided_practice`, plus `Outline` `chapterTopics` and any uploaded chapter files) to generate a chapter-wide formative MCQ bank.',
      '- Mandatory Per-Topic Quota: Allocate **at least 2 questions per topic** across every topic in the chapter (`chapterTopics`). If the user does not specify a total question count, default to `max(10, topicCount * 3)` questions distributed across all chapter topics.',
      '- Source-to-Question Mapping in Step 1:',
      '  * Extract Factual & Conceptual anchors from `key_words` and `understand_this` / `know_this`.',
      '  * Extract Procedural & Skill-Performance anchors from `follow_this`, StepWise `content` rows/boxes, and `guided_practice`.',
      '  * Extract Misconception & Boundary anchors from `remember_this` warnings and worked-example `summary_points`.',
    ].join('\n');
  }

  if (raw === 'quiz') {
    return [
      'SOURCE CONTENT ENGINE — TIER 1A: HIGH-LEVEL CHAPTER FAMILY (`Quiz` Summative Bank):',
      domainLine,
      topicLine,
      '- Source Relationship: `Quiz` consumes the **Chapter contents directly** (`Resource` `objectives`, `step_by_step_understanding[]`, `summary`, and `Outline` `chapterTopics`) to build a high-rigor summative MCQ assessment.',
      '- Topic Weighting & Transfer Quota: Weight questions across the chapter’s core learning objectives and topics (if the user does not specify a total count, default to `max(10, topicCount * 2)` questions). Prioritize **cross-topic synthesis, concept discrimination, and skill performance on novel stimuli** rather than isolated surface recall.',
      '- Source-to-Question Mapping in Step 1:',
      '  * Anchor items to the chapter’s core `objectives` and high-leverage concepts/procedures in `step_by_step_understanding[]`.',
      '  * Design items that require distinguishing between sibling concepts or applying multi-step rules from the chapter to unfamiliar scenarios.',
    ].join('\n');
  }

  if (raw === 'resource' || raw === 'resources') {
    return [
      'SOURCE CONTENT ENGINE — TIER 1C (LOW-LEVEL SECTION CHECKPOINTS) & TIER 1B (MID-LEVEL EXERCISE/ASSIGNMENT):',
      domainLine,
      topicLine,
      '- Dual-Tier Source Architecture in `Resource`:',
      '  1. **Tier 1C — Low-Level Chapter Family (Section Checkpoints `*.mcqs`)**:',
      '     * Uses the Chapter content **indirectly**: each section’s `mcqs` array (`overview.mcqs`, `objectives.mcqs`, `introduction.mcqs`, `key_words.mcqs`, and each `step_by_step_understanding[i].mcqs`) MUST be generated **strictly from that individual section’s own content** (which was authored from the chapter).',
      '     * Example: `key_words.mcqs` tests ONLY the vocabulary terms defined in `key_words.terms`; `step_by_step_understanding[i].mcqs` tests ONLY the concepts, `understand_this`, `follow_this`, `know_this`, `remember_this`, and StepWise examples inside topic `i`. Never leak concepts from later or sibling sections into a section checkpoint.',
      '  2. **Tier 1B — Mid-Level Chapter Family (`exercise` & `assignment` Sections)**:',
      '     * Uses the **Chapter content directly across the whole resource** to generate mixed-format assessment items:',
      '       - `multiple_choice` (MCQs with `options` array + zero-based integer `correctAnswer`)',
      '       - `true_or_false` (declarative statements with string `answer` `"True"` or `"False"` and `explanation`)',
      '       - `fill_in_the_blank.questions` (sentence completion with `_____`, `word_bank`, and string `answer`)',
      '       - `open_ended` (constructed-response questions with string `answer` and `explanation`)',
      '     * `exercise` targets immediate in-class consolidation across the chapter; `assignment` targets deeper independent homework and transfer.',
    ].join('\n');
  }

  if (raw === 'present') {
    return [
      'SOURCE CONTENT ENGINE — TIER 2: SEGMENT-LEVEL FAMILY (`Present` Classroom Slide Deck):',
      domainLine,
      `- Active Segment Scope: ${targetSnapshot?.segmentTitle ? `"${targetSnapshot.segmentTitle}"` : 'Inspect `context.target.segmentTitle` and `context.target.currentSummary`'}.`,
      '- Source Relationship: `Present` is strictly **Segment-Level**. It uses the active Segment slice of the curriculum (`segmentTitle`, parent topic/header slice of the chapter `Resource`, and the segment’s slide deck: `notes[]`, `images[]` + `annotations[]`, `videos[]`, `embeds[]`).',
      '- Strict Segment Boundary Rule for `practiceQuestions[]`: Every MCQ in `practiceQuestions[]` must test ONLY the teaching points (`notes[].points`), visual callouts (`images[].annotations`), and media covered in **this specific segment**. Never pull questions from other segments of the chapter.',
    ].join('\n');
  }

  if (raw === 'lesson') {
    return [
      'SOURCE CONTENT ENGINE — TIER 3: FINAL-PRODUCT ARTIFACT FAMILY (`Lesson` Interactive Student Experience):',
      domainLine,
      `- Active Lesson Scope: ${targetSnapshot?.partTitle ? `"${targetSnapshot.partTitle}"` : targetSnapshot?.segmentTitle ? `"${targetSnapshot.segmentTitle}"` : 'Inspect `context.target.currentSummary`'}.`,
      '- Source Relationship:',
      '  1. **Video Checkpoints (`videos[i].questions[]`)**: Generated **strictly from `videos[i].transcript`** (the uploaded transcript/script of that specific video). Never invent a video when none exists, and never test concepts in `videos[i].questions` that were only taught in a different video or `read` slide.',
      '  2. **Read-Slide Annotation Checkpoints (`read[i].questions[]`)**: Generated **strictly to assess whether the student clicked through and read `read[i].annotations[]`** (derived from the composite of all video transcripts + Topic Content + Topic Comment).',
      '  3. **End-of-Lesson Practice (`practiceQuestions[]`)**: Synthesized from the **composite** of all `videos[].transcript` + Topic `Content` + Topic `Comment` (+ any `read[]` annotations and `embed[]` simulators).',
    ].join('\n');
  }

  return '';
}

/**
 * Step 2 (Generation): Builds static, deterministic source-scoping and boundary isolation
 * rules per stage so Vertex AI Implicit Prefix Caching stays 100% cache-hit friendly.
 */
export function buildStep2SourceScopingDirections(stage?: EngineStage | EngineStageKey | string): string {
  const raw = String(stage || '').trim().toLowerCase();

  switch (raw) {
    case 'practice':
      return [
        'SOURCE SCOPING CONTRACT — TIER 1A: HIGH-LEVEL CHAPTER FAMILY (`Practice`):',
        '- Derive all questions directly from the Chapter’s authorized source material (`Resource` sections across all topics, `Outline` `chapterTopics`, and attached files).',
        '- Ensure complete topic coverage across the chapter (>= 2 questions per topic unless the user explicitly requested a single-topic subset).',
        '- Pull conceptual questions from `key_words` and `understand_this`/`know_this`, skill-performance questions from `follow_this`/StepWise worked examples/`guided_practice`, and misconception/verification items from `remember_this`.',
      ].join('\n');

    case 'quiz':
      return [
        'SOURCE SCOPING CONTRACT — TIER 1A: HIGH-LEVEL CHAPTER FAMILY (`Quiz`):',
        '- Derive all assessment items directly from the Chapter’s learning `objectives`, `step_by_step_understanding[]` core concepts/rules, and `Outline` `chapterTopics`.',
        '- Weight items by conceptual importance and cross-topic transfer, testing whether students can apply and discriminate chapter rules on fresh, unpracticed stimuli.',
      ].join('\n');

    case 'resource':
    case 'resources':
      return [
        'SOURCE SCOPING CONTRACT — TIER 1C (LOW-LEVEL SECTION CHECKPOINTS) & TIER 1B (MID-LEVEL EXERCISE/ASSIGNMENT):',
        '- Low-Level Section Checkpoints (`overview.mcqs`, `objectives.mcqs`, `introduction.mcqs`, `key_words.mcqs`, `step_by_step_understanding[i].mcqs`):',
        '  * Each section’s `mcqs` array MUST be grounded strictly in the content written inside that exact section (e.g., `key_words.mcqs` tests ONLY `key_words.terms`; `step_by_step_understanding[i].mcqs` tests ONLY topic `i`). Never test terms or rules introduced only in other sections.',
        '- Mid-Level Chapter Sections (`exercise` and `assignment`):',
        '  * Synthesize across the full Chapter content to populate `multiple_choice` (MCQs with `options` + zero-based integer `correctAnswer`), `true_or_false` (string `answer`), `fill_in_the_blank.questions` (string `answer` + `word_bank`), and `open_ended` (string `answer`).',
      ].join('\n');

    case 'present':
      return [
        'SOURCE SCOPING CONTRACT — TIER 2: SEGMENT-LEVEL FAMILY (`Present`):',
        '- Anchor every item in `practiceQuestions[]` strictly to the current Segment’s slide `notes[].points`, visual `images[].annotations`, `videos[]`, and `embeds[]`.',
        '- Do not test concepts belonging to earlier or later segments outside this presentation.',
      ].join('\n');

    case 'lesson':
      return [
        'SOURCE SCOPING CONTRACT — TIER 3: FINAL-PRODUCT ARTIFACT FAMILY (`Lesson`):',
        '- Enforce strict dual-scope source isolation vs. composite synthesis:',
        '  * `videos[i].questions[]` MUST be derived strictly and solely from `videos[i].transcript`. Never reference content from another video or topic-only notes outside `videos[i].transcript`.',
        '  * `read[i].annotations[]`, `embed[]` metadata, and `practiceQuestions[]` MUST actively cover BOTH ALL `videos[].transcript` AND the Topic’s `Content` and `Comment` (merging them when aligned, or dedicating separate Read/Embed items and partitioned `practiceQuestions[]` quotas to both the Topic and the Video Transcripts when unrelated — never dropping either track).',
        '  * `read[i].questions[]` MUST strictly assess whether the student clicked through and read `read[i].annotations[]` (testing the exact features and explanations written in `read[i].annotations[]`).',
      ].join('\n');

    default:
      return '';
  }
}
