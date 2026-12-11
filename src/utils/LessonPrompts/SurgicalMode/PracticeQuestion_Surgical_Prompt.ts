import { buildLessonVideoSurgicalPrompt } from './Video_Surgical_Prompt';
import type { LessonSurgicalPromptContext } from '../Framework/shared';

export function buildLessonPracticeQuestionSurgicalPrompt(context: LessonSurgicalPromptContext): string {
  return [
    buildLessonVideoSurgicalPrompt({ ...context, targetKind: 'practice_question' }),
    'LESSON PRACTICE QUESTION SURGICAL RULE: Update only targeted `practiceQuestions[]` items (`id`, `index_id`, `question`, `options`, `correctAnswer`, and English `explanation` — do NOT add `"type"`) while keeping `videos`, `read`, and `embed` untouched.',
  ].join('\n');
}
