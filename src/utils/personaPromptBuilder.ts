// Shared persona prompt builder — used by ResourceDetail and ChapterPlanDetail.

import { normalizeStepwiseKeys, STEPWISE_STEP_KEYS } from './stepwiseSchema';
import { omitLegacyExplanationPoints, resourceFormat } from './resourceSchema';

export type AnsDescSectionKey = 'description' | 'constraints' | 'outcome' | 'howTo';
export interface AnsDescSection { description: string; constraints: string; outcome: string; howTo: string; }

export type InstructionField = string | string[];

export interface InstructionPayloadJson {
  purpose?: string;
  sample?: string;
  source?: 'chapter_data' | 'raw_data';
  instruction: {
    persona?: InstructionField;
    objective?: InstructionField;
    constraints?: InstructionField;
    custom?: Array<{ header: string; content: string }>;
    final_validation?: InstructionField;
  };
  answer_structure_descriptions: Record<string, AnsDescSection>;
  answer_structure_expanded?: string[];
}

export interface Persona {
  id: string;
  persona: string;
  variant: string;
  task: string | null;
  type: string | null;
  instruction_payload: InstructionPayloadJson | string;
  answer_structure: Record<string, unknown>;
  is_active: boolean;
  created_by: string | null;
}

export interface ChapterInfo {
  title: string;
  description: string;
  objectives: string[];
  prerequisites: string[];
  unitTitle: string;
  subjectName: string;
  grade: string | null;
  extraContent?: string | null;
  /** Raw bibliography headings+content markdown, injected instead of extraContent when present. */
  bibliographyContent?: string | null;
  /** Label used instead of "Topics" in the source payload (e.g. "Objectives"). */
  topicsLabel?: string;
}

export function buildPersonaPrompt(
  persona: Persona,
  nationality: string,
  totalQuestions: number,
  chapterInfo: ChapterInfo,
): string {
  const ci = chapterInfo;

  // Use function replacers so `$` sequences in the values (e.g. "$5", "a$&b"
  // in math/currency text) are inserted verbatim rather than interpreted as
  // String.replace special replacement patterns.
  const subVars = (text: string) => text
    .replace(/\{\{chapter_title\}\}/g,       () => ci.title ?? '')
    .replace(/\{\{chapter_description\}\}/g, () => ci.description ?? '')
    .replace(/\{\{subject_name\}\}/g,        () => ci.subjectName ?? '')
    .replace(/\{\{grade\}\}/g,               () => ci.grade ?? '')
    .replace(/\{\{nationality\}\}/g,         () => nationality)
    .replace(/\{\{total_questions\}\}/g,     () => String(totalQuestions));

  let sourceJson = '';
  if (ci.bibliographyContent) {
    sourceJson = ci.bibliographyContent;
  } else if (ci.extraContent) {
    try {
      const parsed = typeof ci.extraContent === 'string' ? JSON.parse(ci.extraContent) : ci.extraContent;
      const topicsArr: any[] = parsed?.topics ?? [];
      const titles: string[] = [];
      const contentObj: Record<string, any> = {};
      for (const topic of topicsArr) {
        if (!topic.title?.trim()) continue;
        titles.push(topic.title);
        contentObj[topic.title] = {
          content: (topic.data ?? []).map((d: any) => d.content).filter(Boolean).join('\n'),
          comment: (topic.data ?? []).map((d: any) => d.comment).filter(Boolean).join('\n'),
          images:  (topic.data ?? []).flatMap((d: any) => [
            ...(d.images?.content ?? []),
            ...(d.images?.question ?? []),
          ]).filter(Boolean),
        };
      }
      const topicsLabel = ci.topicsLabel ?? 'Topics';
      sourceJson = JSON.stringify({ [topicsLabel]: titles, Material: contentObj }, null, 2);
    } catch {}
  }

  let parsedPayload: InstructionPayloadJson = { instruction: {}, answer_structure_descriptions: {} };
  const raw = persona.instruction_payload;
  if (raw && typeof raw === 'object' && 'instruction' in raw) {
    parsedPayload = raw as InstructionPayloadJson;
  } else if (typeof raw === 'string') {
    try {
      const attempted = JSON.parse(raw);
      if (attempted && typeof attempted === 'object' && 'instruction' in attempted) parsedPayload = attempted;
      else parsedPayload.instruction.persona = raw;
    } catch { parsedPayload.instruction.persona = raw; }
  }

  const inst = parsedPayload.instruction ?? {};
  const asd = parsedPayload.answer_structure_descriptions ?? {};

  const fieldToStr = (v: InstructionField | undefined): string =>
    Array.isArray(v) ? v.filter(Boolean).join('\n\n') : (v ?? '');

  const parts: string[] = [];
  const personaStr = fieldToStr(inst.persona);
  const objectiveStr = fieldToStr(inst.objective);
  const constraintsStr = fieldToStr(inst.constraints);
  if (personaStr.trim())     parts.push(`PERSONA:\n${subVars(personaStr)}`);
  if (objectiveStr.trim())   parts.push(`OBJECTIVE:\n${subVars(objectiveStr)}`);
  if (constraintsStr.trim()) parts.push(`CONSTRAINTS:\n${subVars(constraintsStr)}`);
  for (const cb of inst.custom ?? []) {
    if (cb.content?.trim()) parts.push(`${cb.header.toUpperCase()}:\n${subVars(cb.content)}`);
  }
  const canonicalStructure = omitLegacyExplanationPoints(normalizeStepwiseKeys(persona.answer_structure, true));
  const legacyResource = resourceFormat(canonicalStructure) === 'legacy';
  const asdKeys = Object.keys(asd).filter(key => !legacyResource || !/explanation_?points/i.test(key));
  if (asdKeys.length > 0) {
    const asdLines = asdKeys.map(key => {
      const s = asd[key];
      const rows = [`  [${key}]`];
      if (s.description?.trim()) rows.push(`    Description: ${subVars(s.description)}`);
      if (s.constraints?.trim()) rows.push(`    Constraints: ${subVars(s.constraints)}`);
      if (s.outcome?.trim())     rows.push(`    Outcome: ${subVars(s.outcome)}`);
      if (s.howTo?.trim())       rows.push(`    How to: ${subVars(s.howTo)}`);
      return rows.join('\n');
    });
    parts.push(`ANSWER STRUCTURE FIELD DESCRIPTIONS:\n${asdLines.join('\n\n')}`);
  }
  const finalValidationStr = fieldToStr(inst.final_validation);
  const finalValidationPart = finalValidationStr.trim()
    ? `FINAL VALIDATION:\n${subVars(finalValidationStr)}`
    : '';
  const answerStructure = JSON.stringify(canonicalStructure, null, 2);
  if (legacyResource) parts.push('LEGACY RESOURCE INVARIANT: Never include explanation_points or explanationPoints anywhere in the JSON. Legacy topics use bullet_points, not explanation points. Ignore any earlier guidance requesting this forbidden field.');
  const stepwiseNaming = resourceFormat(canonicalStructure) === 'stepwise'
    ? `WORKED-EXAMPLE STEP FIELD NAMES: Inside step_by_step_understanding[].example.steps[] only (including example arrays), use ${Object.entries(STEPWISE_STEP_KEYS).map(([oldKey, newKey]) => `${newKey} instead of ${oldKey}`).join(', ')}. Treat legacy names in earlier guidance as aliases for these fields. Preserve their values and shapes. Do not rename question explanations, guided-practice explanations, explanation_points or exp_index references.` : '';
  return [
    parts.join('\n\n'),
    finalValidationPart,
    sourceJson ? `SOURCE PAYLOAD:\n${sourceJson}` : '',
    `ANSWER STRUCTURE PAYLOAD (output must match this schema exactly):\n${answerStructure}`,
    stepwiseNaming,
  ].filter(Boolean).join('\n\n');
}
