import type { EngineStage } from '../engineValidation';
import { buildOutlineGenerationPrompt } from './outlineGenerationPrompt';
import {
  buildResourceGenerationPrompt,
  type ResourceGenerationPromptOptions,
} from './resourceGenerationPrompt';
import { buildPracticeGenerationPrompt } from './practiceGenerationPrompt';
import { buildQuizGenerationPrompt } from './quizGenerationPrompt';
import { buildPresentGenerationPrompt } from './presentGenerationPrompt';
import { buildLessonGenerationPrompt } from './lessonGenerationPrompt';

export {
  buildOutlineGenerationPrompt,
  buildResourceGenerationPrompt,
  buildPracticeGenerationPrompt,
  buildQuizGenerationPrompt,
  buildPresentGenerationPrompt,
  buildLessonGenerationPrompt,
};

export function normalizeGenerationStage(stage?: EngineStage | string): EngineStage {
  const raw = String(stage || 'Resource').trim().toLowerCase();
  switch (raw) {
    case 'outline':
      return 'Outline';
    case 'resource':
    case 'resources':
      return 'Resource';
    case 'practice':
      return 'Practice';
    case 'quiz':
      return 'Quiz';
    case 'present':
      return 'Present';
    case 'lesson':
      return 'Lesson';
    default:
      return 'Resource';
  }
}

export function getStageSpecificGenerationDirections(
  stage?: EngineStage | string,
  resourceOptions?: ResourceGenerationPromptOptions,
): string {
  const normalized = normalizeGenerationStage(stage);
  switch (normalized) {
    case 'Outline':
      return buildOutlineGenerationPrompt();
    case 'Resource':
      return buildResourceGenerationPrompt(resourceOptions);
    case 'Practice':
      return buildPracticeGenerationPrompt();
    case 'Quiz':
      return buildQuizGenerationPrompt();
    case 'Present':
      return buildPresentGenerationPrompt();
    case 'Lesson':
      return buildLessonGenerationPrompt();
  }
}

export function getStageGenerationPrompt(
  stage?: EngineStage | string,
  resourceOptions?: ResourceGenerationPromptOptions,
): string {
  const stageDirections = getStageSpecificGenerationDirections(stage, resourceOptions);
  return [
    'Strict JSON output rules (must pass server validation):',
    '- Return raw JSON only (no markdown code fences) with exactly two keys: "after" and "report".',
    stageDirections,
    '- CRITICAL IDENTITY PRESERVATION RULE: Every `"id"` currently present in `Stored document` (`before`) MUST still appear in `"after"` inside the same list/section! Never drop or replace an existing `"id"` from `Stored document` with a newly minted `"id"`. When regenerating or replacing items in a list that already contains items in `Stored document` (including placeholder/blank rows or existing questions), REUSE those exact `"id"` strings in order for the first items in `"after"` (updating their `question`, `options`, `correctAnswer`, `explanation`, etc. in-place), and only mint new `"id"`s (e.g. `"q_item_1"`, `"res_item_1"`) for additional items beyond the count in `Stored document`.',
    '- CRITICAL `report` SCHEMA RULE: In `"report"`, `"summary"` MUST be a non-empty JSON array of strings (`["Summary point 1"]` — NEVER a plain string!), `"warnings"` MUST be a JSON array of strings (`[]` if none — NEVER a plain string or null!), and unless removing an existing item, set `"changes"` to a single root entry: `[{"title": "<concise title>", "description": "<summary of additions/updates>", "reason": "<pedagogical reason>", "action": "updated", "path": []}]`.',
  ].join('\n');
}
