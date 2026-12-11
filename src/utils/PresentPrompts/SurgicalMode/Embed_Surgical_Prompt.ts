import { buildNoteSlideSurgicalPrompt } from './NoteSlide_Surgical_Prompt';
import type { PresentSurgicalPromptContext } from '../Framework/shared';

export function buildEmbedSurgicalPrompt(context: PresentSurgicalPromptContext): string {
  return [
    buildNoteSlideSurgicalPrompt({ ...context, targetKind: 'embed' }),
    'EMBED SURGICAL RULE: Update only targeted `embeds[]` entries (`title`, `reference`, `fileUrl`, `url`) without inventing fake URLs.',
  ].join('\n');
}
