import { buildStep2SourceScopingDirections } from '../sourceContentEngine';
import { buildStep2McqAuthoringDirections } from '../mcqQualityEngine';
import { buildStep2QuestionFormatDirections } from '../questionFormatEngine';

export function buildPresentGenerationPrompt(): string {
  return [
    'STAGE GENERATION CONTRACT: PRESENT (Classroom Segment Presentation)',
    '- "after" MUST be a JSON object with exactly the presentation lists: `"notes"`, `"images"`, `"videos"`, `"embeds"`, and `"practiceQuestions"`. Do NOT include `"questions"`, `"mcqs"`, `"objectives"`, or `"segments"` at the root or inside media items.',
    '- Keep all existing "id" values and all existing "title" values on existing items unchanged (titles belong to Outline and cannot be edited in Present). For genuinely new items, assign unique string "id" values (e.g. "pres_note_1", "pres_q_1") and sequential 1-based "index_id" values.',
    '- `"notes"` items require: `"id"`, `"index_id"`, `"title"` (string), and `"points"` (array of strings).',
    '- `"images"` items require: `"id"`, `"index_id"`, `"title"`, `"reference"`, `"fileUrl"`, `"url"`, `"gridLayout"` (`"landscape"` or `"portrait"`), optional `"gridReference"` (`"Col 40 × Row 28"` for landscape, `"Col 28 × Row 40"` for portrait), and `"annotations"` (array of `{"id", "index_id", "title", "position": "Col X × Row Y", "comment"}` within the grid bounds). When composite `Col N × Row N` reference-map images are attached, inspect the overlaid points + outer ruler to select accurate `Col N × Row N` positions for every significant part, write `annotations[].title` and `annotations[].comment` in the selected Slide Language, and place the provided clean `fileUrl` in `after.images[i].fileUrl`. Never invent media URLs.',
    '- `"videos"` and `"embeds"` items require: `"id"`, `"index_id"`, `"title"`, `"reference"`, `"fileUrl"`, `"url"`. When teacher-uploaded `.html` interactive simulator embeds are provided, author a concise segment-aligned `"title"` in the selected Slide Language (never copying the `.html` file name), write `"reference"` strictly in English, set `"fileUrl"` to the exact provided clean R2 URL, and set `"url"` to `""`. Never invent fake media URLs or emit empty-URL placeholder embeds.',
    '- `"practiceQuestions"` items require ONLY: `"id"`, `"index_id"`, `"question"` (non-empty string), `"options"` (2 to 4 non-empty strings), `"correctAnswer"` (zero-based integer `0` to `options.length - 1`), and `"explanation"` (non-empty string **ALWAYS written strictly in English**, even when slide `points`, image `annotations`, `question` stems, and `options` are set in French, Spanish, or another target language). **NEVER include a `"type"` field on `practiceQuestions` items in `Present`.**',
    '- Strictly follow any `STRICT PRESENT LANGUAGE` and `STRICT TEACHER PRESENTATION / SLIDE SAMPLE MANDATE` instructions in the approved prompt.',
    buildStep2SourceScopingDirections('Present'),
    buildStep2McqAuthoringDirections('Present'),
    buildStep2QuestionFormatDirections('Present'),
  ].join('\n');
}
