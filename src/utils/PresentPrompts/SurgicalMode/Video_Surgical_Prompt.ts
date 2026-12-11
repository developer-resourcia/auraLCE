import { buildNoteSlideSurgicalPrompt } from './NoteSlide_Surgical_Prompt';
import type { PresentSurgicalPromptContext } from '../Framework/shared';

export function buildVideoSurgicalPrompt(context: PresentSurgicalPromptContext): string {
  return [
    buildNoteSlideSurgicalPrompt({ ...context, targetKind: 'video' }),
    'VIDEO SURGICAL RULE: Update only targeted `videos[]` entries (`title`, `reference`, `fileUrl`, `url`) without inventing fake URLs.',
  ].join('\n');
}
