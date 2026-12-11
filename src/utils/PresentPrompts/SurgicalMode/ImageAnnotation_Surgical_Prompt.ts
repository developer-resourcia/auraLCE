import { buildNoteSlideSurgicalPrompt } from './NoteSlide_Surgical_Prompt';
import type { PresentSurgicalPromptContext } from '../Framework/shared';

export function buildImageAnnotationSurgicalPrompt(context: PresentSurgicalPromptContext): string {
  return [
    buildNoteSlideSurgicalPrompt({ ...context, targetKind: 'image_annotation' }),
    'IMAGE & ANNOTATION GRID BOUNDS RULE: Use `gridLayout` `"landscape"` (`Col 1–40 × Row 1–28`) or `"portrait"` (`Col 1–28 × Row 1–40`), format `annotations[].position` strictly as `"Col X × Row Y"` within bounds, and NEVER invent fake image URLs.',
  ].join('\n');
}
