import type { ReviewReport } from '../../engineReview';
import {
  reconcileReplacedStageIdentities,
  reconcileReportWithDiff,
} from '../../engineOutputValidator';
import { sanitizeJsonStringWithInnerQuoteRepair } from '../../OutlinePrompts/Framework/shared';
import { sanitizeAndValidateStageQuestionFormats } from '../../questionFormatEngine';
import {
  isSelfReferentialKeyWordDefinition,
  reconcileResourceBaseKnowledgeOutput,
  type EngineResourcePhase1Report,
  type EngineResourcePhase2Report,
} from '../Framework/shared';
import {
  buildResourceOverviewStepPrompt,
  type ResourceBaseStepPromptInput,
} from './Overview_Prompt';
import { buildResourceObjectivesStepPrompt } from './Objectives_Prompt';
import { buildResourceIntroductionStepPrompt } from './Introduction_Prompt';
import { buildResourceKeyWordsStepPrompt } from './KeyWords_Prompt';
import { buildResourceAssessmentStepPrompt } from './Assessment_Prompt';

export {
  buildResourceOverviewStepPrompt,
  buildResourceObjectivesStepPrompt,
  buildResourceIntroductionStepPrompt,
  buildResourceKeyWordsStepPrompt,
  buildResourceAssessmentStepPrompt,
  type ResourceBaseStepPromptInput,
};

export type ResourceBaseKnowledgeStepKey =
  | 'overview'
  | 'objectives'
  | 'introduction'
  | 'key_words'
  | 'assessment';

export interface ResourceBaseKnowledgeStepDescriptor {
  key: ResourceBaseKnowledgeStepKey;
  stepNumber: number;
  title: string;
  subtitle: string;
  runningLabel: string;
  xmlTag: string;
}

export const RESOURCE_BASE_KNOWLEDGE_STEPS: ReadonlyArray<ResourceBaseKnowledgeStepDescriptor> = [
  {
    key: 'overview',
    stepNumber: 1,
    title: 'Generate Overview & Checkpoints',
    subtitle: 'Warm chapter welcome + roadmap heads-up (key words, topics, exercises) + MCQs',
    runningLabel: 'Generating Overview…',
    xmlTag: 'aura_bk_overview',
  },
  {
    key: 'objectives',
    stepNumber: 2,
    title: 'Generate Learning Objectives & Checkpoints',
    subtitle: 'Fetched directly from Chapter Outline objectives + skill MCQs',
    runningLabel: 'Generating Objectives…',
    xmlTag: 'aura_bk_objectives',
  },
  {
    key: 'introduction',
    stepNumber: 3,
    title: 'Generate Introduction & Checkpoints',
    subtitle: 'Warm introductory summary across topics with examples & analogies + MCQs',
    runningLabel: 'Generating Introduction…',
    xmlTag: 'aura_bk_introduction',
  },
  {
    key: 'key_words',
    stepNumber: 4,
    title: 'Generate Key Words & Matching Terms',
    subtitle: '4-6 academic terms (1-sentence non-self-referential) + MCQs',
    runningLabel: 'Generating Key Words…',
    xmlTag: 'aura_bk_key_words',
  },
  {
    key: 'assessment',
    stepNumber: 5,
    title: 'Generate Self-Check Assessment',
    subtitle: '1-to-1 Topic competencies ("I can...")',
    runningLabel: 'Generating Assessment…',
    xmlTag: 'aura_bk_assessment',
  },
];

export interface EngineResourceBaseKnowledgeMcqItem {
  id: string;
  index_id: number;
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
}

export interface EngineResourceBaseKnowledgeTextSection {
  text: string[];
  mcqs: EngineResourceBaseKnowledgeMcqItem[];
}

export interface EngineResourceBaseKnowledgeKeyWordsSection {
  terms: Array<{ id: string; index_id: number; word: string; definition: string }>;
  mcqs: EngineResourceBaseKnowledgeMcqItem[];
}

export interface EngineResourceBaseKnowledgeTaskEntry {
  key: ResourceBaseKnowledgeStepKey;
  status: 'pending' | 'running' | 'completed' | 'paused';
  detail?: string;
  error?: string;
}

export interface EngineResourceBaseKnowledgeTodoState {
  chapterId: string;
  chapterTitle: string;
  mcqsPerSection: number;
  contentLanguage: string;
  orderedTopics: string[];
  chapterObjectives?: string[];
  targetKeyWordCount?: number;
  status: 'running' | 'paused' | 'completed';
  tasks: EngineResourceBaseKnowledgeTaskEntry[];
  sections: {
    overview?: EngineResourceBaseKnowledgeTextSection;
    objectives?: EngineResourceBaseKnowledgeTextSection;
    introduction?: EngineResourceBaseKnowledgeTextSection;
    key_words?: EngineResourceBaseKnowledgeKeyWordsSection;
    assessment?: string[];
  };
  phase1Report?: EngineResourcePhase1Report;
  phase2Report?: EngineResourcePhase2Report;
  compiledProposalId?: string;
}

export function createInitialResourceBaseKnowledgeTodoState(input: {
  chapterId: string;
  chapterTitle: string;
  mcqsPerSection: number;
  contentLanguage: string;
  orderedTopics: string[];
  chapterObjectives?: string[];
  targetKeyWordCount?: number;
  phase1Report?: EngineResourcePhase1Report;
  phase2Report?: EngineResourcePhase2Report;
}): EngineResourceBaseKnowledgeTodoState {
  return {
    chapterId: input.chapterId,
    chapterTitle: input.chapterTitle,
    mcqsPerSection: Math.max(1, Math.min(5, Math.round(input.mcqsPerSection || 3))),
    contentLanguage: input.contentLanguage || 'Same as Content',
    orderedTopics: input.orderedTopics,
    ...(input.chapterObjectives && input.chapterObjectives.length > 0
      ? { chapterObjectives: input.chapterObjectives }
      : {}),
    ...(typeof input.targetKeyWordCount === 'number' && input.targetKeyWordCount >= 4
      ? { targetKeyWordCount: Math.max(4, Math.min(6, Math.round(input.targetKeyWordCount))) }
      : {}),
    status: 'running',
    tasks: RESOURCE_BASE_KNOWLEDGE_STEPS.map(s => ({
      key: s.key,
      status: 'pending',
    })),
    sections: {},
    ...(input.phase1Report ? { phase1Report: input.phase1Report } : {}),
    ...(input.phase2Report ? { phase2Report: input.phase2Report } : {}),
  };
}

export function buildResourceBaseKnowledgeStepPrompt(
  stepKey: ResourceBaseKnowledgeStepKey,
  input: ResourceBaseStepPromptInput,
): string {
  switch (stepKey) {
    case 'overview':
      return buildResourceOverviewStepPrompt(input);
    case 'objectives':
      return buildResourceObjectivesStepPrompt(input);
    case 'introduction':
      return buildResourceIntroductionStepPrompt(input);
    case 'key_words':
      return buildResourceKeyWordsStepPrompt(input);
    case 'assessment':
      return buildResourceAssessmentStepPrompt(input);
  }
}

function extractStepJsonPayload(rawReply: string, xmlTag: string): unknown {
  const tagRe = new RegExp(`<${xmlTag}>([\\s\\S]*?)<\\/${xmlTag}>`, 'i');
  const tagMatch = String(rawReply ?? '').match(tagRe);
  let candidate = tagMatch ? tagMatch[1].trim() : String(rawReply ?? '').trim();
  candidate = candidate
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!tagMatch) {
    const firstBrace = candidate.search(/[\[{]/);
    const lastObj = candidate.lastIndexOf('}');
    const lastArr = candidate.lastIndexOf(']');
    const lastBracket = Math.max(lastObj, lastArr);
    if (firstBrace >= 0 && lastBracket > firstBrace) {
      candidate = candidate.slice(firstBrace, lastBracket + 1);
    }
  }
  try {
    return JSON.parse(candidate);
  } catch {
    return JSON.parse(sanitizeJsonStringWithInnerQuoteRepair(candidate));
  }
}

function normalizeSectionMcqs(
  rawMcqs: unknown,
  idPrefix: string,
): { mcqs: EngineResourceBaseKnowledgeMcqItem[]; issues: string[] } {
  const issues: string[] = [];
  if (!Array.isArray(rawMcqs) || rawMcqs.length === 0) {
    return { mcqs: [], issues: ['`mcqs` array is missing or empty.'] };
  }
  const mcqs: EngineResourceBaseKnowledgeMcqItem[] = [];
  rawMcqs.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') {
      issues.push(`mcqs[${idx}] is not an object.`);
      return;
    }
    const item = raw as Record<string, any>;
    const question = String(item.question ?? '').trim();
    const rawOpts = item.options;
    const options: string[] = Array.isArray(rawOpts)
      ? rawOpts.map(o => String(o ?? '').trim()).filter(Boolean)
      : rawOpts && typeof rawOpts === 'object'
        ? Object.values(rawOpts)
            .map(o => String(o ?? '').trim())
            .filter(Boolean)
        : [];
    let correctAnswer = 0;
    if (typeof item.correctAnswer === 'number' && Number.isInteger(item.correctAnswer)) {
      correctAnswer = item.correctAnswer;
    } else if (typeof item.answer === 'string' && rawOpts && typeof rawOpts === 'object' && !Array.isArray(rawOpts)) {
      const keys = Object.keys(rawOpts);
      const foundIdx = keys.findIndex(k => k.toLowerCase() === item.answer.trim().toLowerCase());
      correctAnswer = foundIdx >= 0 ? foundIdx : 0;
    }
    const explanation =
      String(item.explanation ?? '').trim() ||
      'This option best matches the concept taught in this section.';
    if (!question) issues.push(`mcqs[${idx}].question is empty.`);
    if (options.length < 2 || options.length > 4) {
      issues.push(`mcqs[${idx}].options must contain 2 to 4 non-empty choices.`);
    }
    if (correctAnswer < 0 || correctAnswer >= Math.max(1, options.length)) {
      issues.push(`mcqs[${idx}].correctAnswer (${correctAnswer}) is out of range.`);
    }
    mcqs.push({
      id: `${idPrefix}_mcq_${idx + 1}`,
      index_id: idx + 1,
      question,
      options: options.slice(0, 4),
      correctAnswer: Math.max(0, Math.min(Math.max(0, options.length - 1), correctAnswer)),
      explanation,
    });
  });
  return { mcqs, issues };
}

export function parseAndValidateResourceBaseKnowledgeStep(
  stepKey: ResourceBaseKnowledgeStepKey,
  rawReply: string,
  options: {
    mcqsPerSection: number;
    contentLanguage?: string | null;
    orderedTopics?: string[];
    chapterObjectives?: string[];
    targetKeyWordCount?: number;
  },
):
  | {
      valid: true;
      detail: string;
      value:
        | EngineResourceBaseKnowledgeTextSection
        | EngineResourceBaseKnowledgeKeyWordsSection
        | string[];
    }
  | { valid: false; issues: string[] } {
  const descriptor = RESOURCE_BASE_KNOWLEDGE_STEPS.find(s => s.key === stepKey)!;
  let parsed: any;
  try {
    parsed = extractStepJsonPayload(rawReply, descriptor.xmlTag);
  } catch (err: any) {
    return {
      valid: false,
      issues: [
        `Could not parse JSON inside <${descriptor.xmlTag}>: ${err?.message || 'Malformed JSON'}. Emit ONLY <${descriptor.xmlTag}>{...}</${descriptor.xmlTag}>.`,
      ],
    };
  }

  const langRaw = String(options.contentLanguage ?? '').trim().toLowerCase();
  const isExplicitNonEnglish =
    Boolean(langRaw) && langRaw !== 'same as content' && !langRaw.startsWith('english');

  if (stepKey === 'assessment') {
    const rawList = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray(parsed.assessment)
        ? parsed.assessment
        : [];
    const statements = rawList
      .map((s: any) => String(s ?? '').trim())
      .filter((s: string) => s.length > 0);
    if (statements.length === 0) {
      return {
        valid: false,
        issues: ['`assessment` array is empty. Provide 1 `"I can ..."` statement per chapter Topic.'],
      };
    }
    if (
      !isExplicitNonEnglish &&
      statements.some((line: string) => /^[A-Za-z]/.test(line) && !/^i\s+can\s+/i.test(line))
    ) {
      return {
        valid: false,
        issues: ['Every English statement in `assessment` must begin strictly with `"I can "`.'],
      };
    }
    return {
      valid: true,
      detail: `${statements.length} self-check statement${statements.length === 1 ? '' : 's'} ready`,
      value: statements,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      issues: [`Expected a JSON object inside <${descriptor.xmlTag}>.`],
    };
  }

  if (stepKey === 'key_words') {
    const rawTerms = Array.isArray(parsed.terms) ? parsed.terms : [];
    const terms = rawTerms
      .map((t: any, idx: number) => {
        if (!t || typeof t !== 'object') return null;
        const word = String(t.word ?? t.term ?? '').trim();
        const definition = String(t.definition ?? t.meaning ?? '').trim();
        return word && definition
          ? { id: `res_kw_${idx + 1}`, index_id: idx + 1, word, definition }
          : null;
      })
      .filter(
        (x: any): x is { id: string; index_id: number; word: string; definition: string } =>
          Boolean(x),
      );
    const issues: string[] = [];
    if (
      typeof options.targetKeyWordCount === 'number' &&
      options.targetKeyWordCount >= 4 &&
      terms.length !== options.targetKeyWordCount
    ) {
      issues.push(
        `\`terms\` has ${terms.length} item(s), but the chapter Overview promises strictly ${options.targetKeyWordCount} key words (\`terms.length === ${options.targetKeyWordCount}\`). Return strictly ${options.targetKeyWordCount} terms.`,
      );
    } else if (terms.length < 3) {
      issues.push(
        `\`terms\` has ${terms.length} item(s); provide 4 to 6 essential vocabulary terms so the Key Words matching stage activates.`,
      );
    }
    const selfRef = terms.find(t => isSelfReferentialKeyWordDefinition(t.word, t.definition));
    if (selfRef) {
      issues.push(
        `Definition for "${selfRef.word}" repeats the target word ("${selfRef.definition}"). Rewrite as 1 factual sentence without mentioning "${selfRef.word}" in its own definition.`,
      );
    }
    const mcqRes = normalizeSectionMcqs(parsed.mcqs ?? parsed.questions, 'res_kw');
    issues.push(...mcqRes.issues);
    if (issues.length > 0) return { valid: false, issues };

    const sanitized = sanitizeAndValidateStageQuestionFormats('Resource', {
      title: 'Check',
      overview: { text: ['Check'], mcqs: [] },
      key_words: { terms, mcqs: mcqRes.mcqs },
      step_by_step_understanding: [],
      exercise: { multiple_choice: [] },
    });
    if (!sanitized.valid) return { valid: false, issues: sanitized.issues };
    const cleanKw = (sanitized.repairedAfter as any).key_words as EngineResourceBaseKnowledgeKeyWordsSection;
    return {
      valid: true,
      detail: `${cleanKw.terms.length} terms · ${cleanKw.mcqs.length} MCQ${cleanKw.mcqs.length === 1 ? '' : 's'} ready`,
      value: cleanKw,
    };
  }

  // `overview` | `objectives` | `introduction`
  const lockedOutlineObjectives =
    stepKey === 'objectives' && !isExplicitNonEnglish
      ? (options.chapterObjectives ?? []).map(o => String(o ?? '').trim()).filter(Boolean)
      : [];
  const rawText = Array.isArray(parsed.text)
    ? parsed.text
    : typeof parsed.text === 'string'
      ? [parsed.text]
      : [];
  const text =
    lockedOutlineObjectives.length > 0
      ? lockedOutlineObjectives
      : rawText.map((t: any) => String(t ?? '').trim()).filter((t: string) => t.length > 0);
  const issues: string[] = [];
  if (text.length === 0) {
    issues.push(`\`${stepKey}.text\` is empty.`);
  } else if (stepKey === 'introduction' && text.length < 2) {
    issues.push(
      '`introduction.text` has only 1 paragraph; provide 2 to 3 warm introductory summary paragraphs with relatable examples and analogies preparing the learner for the chapter topics.',
    );
  } else if (
    stepKey === 'objectives' &&
    lockedOutlineObjectives.length === 0 &&
    !isExplicitNonEnglish &&
    text.some((line: string) => /^[A-Za-z]/.test(line) && !/^you\s+will\s+be\s+able\s+to\b/i.test(line))
  ) {
    issues.push(
      'Every English objective in `objectives.text` must begin strictly with `"You will be able to "` followed by an observable action verb.',
    );
  }

  const mcqRes = normalizeSectionMcqs(parsed.mcqs ?? parsed.questions, `res_${stepKey}`);
  issues.push(...mcqRes.issues);
  if (issues.length > 0) return { valid: false, issues };

  const sanitized = sanitizeAndValidateStageQuestionFormats('Resource', {
    title: 'Check',
    [stepKey]: { text, mcqs: mcqRes.mcqs },
    ...(stepKey !== 'overview' ? { overview: { text: ['Check'], mcqs: [] } } : {}),
    step_by_step_understanding: [],
    exercise: { multiple_choice: [] },
  });
  if (!sanitized.valid) return { valid: false, issues: sanitized.issues };
  const cleanSec = (sanitized.repairedAfter as any)[stepKey] as EngineResourceBaseKnowledgeTextSection;
  const itemUnit = stepKey === 'objectives' ? 'objective' : 'paragraph';
  return {
    valid: true,
    detail: `${cleanSec.text.length} ${itemUnit}${cleanSec.text.length === 1 ? '' : 's'} · ${cleanSec.mcqs.length} MCQ${cleanSec.mcqs.length === 1 ? '' : 's'} ready`,
    value: cleanSec,
  };
}

export function isResourceBaseKnowledgeTodoComplete(
  todo?: EngineResourceBaseKnowledgeTodoState | null,
): boolean {
  if (!todo) return false;
  return Boolean(
    todo.sections.overview &&
      todo.sections.objectives &&
      todo.sections.introduction &&
      todo.sections.key_words &&
      todo.sections.assessment &&
      todo.tasks.every(t => t.status === 'completed'),
  );
}

/**
 * Deterministically compiles the 5 completed Base Knowledge sections onto `baseline` in 0ms
 * (mirroring `compileOutlinePhase6FromBundle`), preserving any existing `baseline` identities
 * and keeping `step_by_step_understanding`, `exercise`, and `assignment` untouched/empty.
 */
export function compileResourceBaseKnowledgeFromTodoState(
  todo: EngineResourceBaseKnowledgeTodoState,
  baseline: unknown,
): { after: Record<string, any>; report: ReviewReport } {
  const baseObj =
    baseline && typeof baseline === 'object' && !Array.isArray(baseline)
      ? (baseline as Record<string, any>)
      : {};
  const rawCandidate = {
    ...structuredClone(baseObj),
    title:
      typeof baseObj.title === 'string' && baseObj.title.trim()
        ? baseObj.title
        : todo.chapterTitle,
    overview: structuredClone(todo.sections.overview ?? { text: [], mcqs: [] }),
    objectives: structuredClone(todo.sections.objectives ?? { text: [], mcqs: [] }),
    introduction: structuredClone(todo.sections.introduction ?? { text: [], mcqs: [] }),
    key_words: structuredClone(todo.sections.key_words ?? { terms: [], mcqs: [] }),
    assessment: structuredClone(todo.sections.assessment ?? []),
  };
  const cleaned = reconcileResourceBaseKnowledgeOutput(rawCandidate, baseline);
  const after = reconcileReplacedStageIdentities(baseline, cleaned) as Record<string, any>;

  const totalMcqs =
    (after.overview?.mcqs?.length ?? 0) +
    (after.objectives?.mcqs?.length ?? 0) +
    (after.introduction?.mcqs?.length ?? 0) +
    (after.key_words?.mcqs?.length ?? 0);
  const seedReport: ReviewReport = {
    summary: [
      `Compiled all 5 Base Knowledge sections for "${todo.chapterTitle}" (${after.key_words?.terms?.length ?? 0} key words, ${after.assessment?.length ?? 0} self-check statements, and ${totalMcqs} section checkpoint MCQs).`,
      'Kept Step-by-Step Understanding, Exercise, and Assignment untouched for Cartridge selection.',
    ],
    changes: [
      {
        title: `Compiled Base Knowledge — ${todo.chapterTitle}`,
        description: `Populated Overview, Objectives, Introduction, Key Words (${after.key_words?.terms?.length ?? 0} terms), and Assessment (${after.assessment?.length ?? 0} statements).`,
        reason: 'Generated section-by-section using isolated Base Knowledge prompts.',
        action: 'updated',
        path: [],
      },
    ],
    warnings: [],
  };
  const report = reconcileReportWithDiff(
    baseline,
    after,
    seedReport,
    'Resource',
    seedReport.summary[0],
  );
  return { after, report };
}
