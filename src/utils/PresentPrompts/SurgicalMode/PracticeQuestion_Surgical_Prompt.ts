import { buildNoteSlideSurgicalPrompt } from './NoteSlide_Surgical_Prompt';
import type { PresentSurgicalPromptContext } from '../Framework/shared';

export function buildPracticeQuestionSurgicalPrompt(context: PresentSurgicalPromptContext): string {
  return [
    buildNoteSlideSurgicalPrompt({ ...context, targetKind: 'practice_question' }),
    'PRESENT CHECKPOINT QUESTION SURGICAL RULE: Update only targeted `practiceQuestions[]` items (`id`, `index_id`, `question`, `options`, `correctAnswer`, and English `explanation` — do NOT add `"type"` on Present questions) while keeping `notes`, `images`, `videos`, and `embeds` 100% untouched.',
  ].join('\n');
}
