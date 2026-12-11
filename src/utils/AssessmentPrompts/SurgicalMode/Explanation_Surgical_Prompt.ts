import { buildQuestionSurgicalPrompt } from './Question_Surgical_Prompt';
import type { AssessmentSurgicalPromptContext } from '../Framework/shared';

export function buildExplanationSurgicalPrompt(context: AssessmentSurgicalPromptContext): string {
  return [
    buildQuestionSurgicalPrompt(context),
    'SURGICAL EXPLANATION FOCUS: Rewrite ONLY the `explanation` field on the targeted question(s) into a concise 2–4 sentence 6-point explanation citing exact option text/values, keeping `id`, `question`, `options`, `type`, and `correctAnswer` untouched.',
  ].join('\n');
}
