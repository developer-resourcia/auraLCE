import { buildLessonVideoSurgicalPrompt } from './Video_Surgical_Prompt';
import type { LessonSurgicalPromptContext } from '../Framework/shared';

export function buildLessonEmbedSurgicalPrompt(context: LessonSurgicalPromptContext): string {
  return [
    buildLessonVideoSurgicalPrompt({ ...context, targetKind: 'embed' }),
    'LESSON EMBED SURGICAL RULE: Update only targeted `embed[]` entries (`title`, `reference`, `fileUrl`, `url`) without inventing fake URLs while keeping `videos`, `read`, and `practiceQuestions` untouched.',
  ].join('\n');
}
