import { parseLessonContents, toStrictLesson } from "../../utils/lessonSchema";
import { validateQuestionImport } from './questionImport';

const draftAnnotation = (annotation: any, index: number, layout: string) => {
  const cols = layout === "portrait" ? 28 : 40;
  const rows = layout === "portrait" ? 40 : 28;
  const match = String(annotation.position ?? "").match(/Col\s*(\d+)\s*[×x]\s*Row\s*(\d+)/i);
  const col = match ? Math.max(1, Math.min(cols, Number(match[1]))) : 1;
  const row = match ? Math.max(1, Math.min(rows, Number(match[2]))) : 1;
  return {
    ...annotation,
    x: !match && Number.isFinite(annotation.x) ? annotation.x : 1 + ((col - 1) / (cols - 1)) * 98,
    y: !match && Number.isFinite(annotation.y) ? annotation.y : 1 + ((row - 1) / (rows - 1)) * 98,
    label: String(index + 1),
  };
};

export function parseLessonPartsJson(text: string) {
  const parsed = JSON.parse(text);
  const parts = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.parts) ? parsed.parts : [parsed];
  if (!parts.length) throw new Error("No lesson parts found.");
  return parts.map((part: any, index: number) => {
    if (!part || typeof part.title !== "string") throw new Error(`Part ${index + 1}: missing "title" string.`);
    let rawContents = part.contents;
    if (typeof rawContents === "string") {
      try { rawContents = JSON.parse(rawContents); } catch { throw new Error("Lesson contents contains invalid JSON text."); }
    }
    if (rawContents !== undefined && (!rawContents || typeof rawContents !== "object" || Array.isArray(rawContents))) throw new Error("Lesson contents must be an object or legacy JSON text.");
    const source = rawContents !== undefined ? parseLessonContents(rawContents) : part;
    for (const key of ['videos', 'read', 'embed', 'embeds']) {
      if (source[key] === undefined) continue;
      if (!Array.isArray(source[key]) || source[key].some((entry: any) => !entry || typeof entry !== 'object' || Array.isArray(entry))) throw new Error(`Lesson ${key} must be an array of objects.`);
      source[key].forEach((entry: any, position: number) => {
        if (entry.questions !== undefined) validateQuestionImport(entry.questions, `${key}[${position + 1}].questions`, { allowBloomType: false });
        if (entry.annotations !== undefined && (!Array.isArray(entry.annotations) || entry.annotations.some((annotation: any) => !annotation || typeof annotation !== 'object' || Array.isArray(annotation)))) throw new Error('Lesson annotations must be an array of objects.');
      });
    }
    if (source.practiceQuestions !== undefined) validateQuestionImport(source.practiceQuestions, 'practiceQuestions', { allowBloomType: false });
    const legacySlots = [...new Set(Object.keys(source).flatMap((key) => {
      const match = /^video([1-9]\d*)(Questions|Url|FileUrl)$/.exec(key);
      return match ? [Number(match[1])] : [];
    }))].sort((left, right) => left - right);
    for (const slot of legacySlots) {
      const legacyQuestions = source[`video${slot}Questions`];
      if (legacyQuestions !== undefined) validateQuestionImport(legacyQuestions, `video${slot}Questions`, { allowBloomType: false });
      if (source.videos !== undefined) throw new Error('Do not mix numbered legacy video fields with canonical videos.');
      if (!source[`video${slot}Url`] && !source[`video${slot}FileUrl`]) throw new Error(`Video ${slot} has no media association. Add its URL/file before importing legacy checkpoints.`);
    }
    if (legacySlots.some((slot, position) => slot !== position + 1)) throw new Error('Legacy video slots must be consecutive from video 1; use canonical videos for sparse material.');
    const videos = Array.isArray(source.videos) ? source.videos : legacySlots.map((number) => ({
      fileUrl: source[`video${number}FileUrl`] ?? "", url: source[`video${number}Url`] ?? "", questions: source[`video${number}Questions`] ?? [],
    }));
    const contents = toStrictLesson({ ...source, videos, embed: source.embed ?? source.embeds });
    return {
      ...(typeof part.id === "string" && part.id ? { id: part.id } : {}),
      title: part.title,
      description: typeof part.description === "string" ? part.description : "",
      maxDurationMins: Math.max(0, Number(part.max_duration_minutes ?? part.maxDurationMins) || 0),
      objectives: [],
      videos: contents.videos,
      read: contents.read.map((slide: any) => ({ ...slide, annotations: slide.annotations.map((annotation: any, position: number) => draftAnnotation(annotation, position, slide.gridLayout)) })),
      embed: contents.embed,
      practiceQuestions: contents.practiceQuestions,
    };
  });
}
