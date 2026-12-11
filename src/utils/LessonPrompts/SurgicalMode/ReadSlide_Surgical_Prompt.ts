import { buildLessonVideoSurgicalPrompt } from './Video_Surgical_Prompt';
import type { LessonSurgicalPromptContext } from '../Framework/shared';

export function buildLessonReadSlideSurgicalPrompt(context: LessonSurgicalPromptContext): string {
  return [
    buildLessonVideoSurgicalPrompt({ ...context, targetKind: 'read_slide' }),
    'READ SLIDE SURGICAL RULE: Update only targeted `read[]` entries (`title`, `reference`, `annotations[]` within Col 40×28 / Col 28×40 bounds, or `read[].questions[]` without `"type"`) while keeping `videos`, `embed`, and `practiceQuestions` untouched.',
  ].join('\n');
}
