import { toStrictOutline } from "../../utils/outlineSchema";

const object = (value: any) => value && typeof value === "object" && !Array.isArray(value);

export function normalizeOutlineImport(payload: any) {
  if (Array.isArray(payload)) payload = { units: payload };
  if (!object(payload) || !Array.isArray(payload.units)) throw new Error('Expected an object with a "units" array.');
  const units = payload.units.map((unit: any) => {
    if (!object(unit) || typeof (unit.unit ?? unit.title) !== "string" || !Array.isArray(unit.chapters)) throw new Error("Each unit needs a unit/title string and chapters array.");
    return {
      ...unit, title: unit.unit ?? unit.title,
      chapters: unit.chapters.map((chapter: any) => {
        if (!object(chapter) || typeof (chapter.chapter ?? chapter.title) !== "string" || !Array.isArray(chapter.topics)) throw new Error("Each chapter needs a chapter/title string and topics array.");
        if (chapter.description !== undefined && chapter.description !== null && typeof chapter.description !== "string") throw new Error("Chapter description must be a string.");
        if (chapter.objectives !== undefined && (!Array.isArray(chapter.objectives) || chapter.objectives.some((o: any) => typeof o !== "string"))) throw new Error("Chapter objectives must be an array of strings.");
        if (chapter.prerequisites !== undefined && (!Array.isArray(chapter.prerequisites) || chapter.prerequisites.some((p: any) => typeof p !== "string"))) throw new Error("Chapter prerequisites must be an array of strings.");
        return {
          ...chapter,
          title: chapter.chapter ?? chapter.title,
          description: typeof chapter.description === "string" ? chapter.description : "",
          objectives: Array.isArray(chapter.objectives) ? chapter.objectives.map((o: string) => o.trim()).filter(Boolean) : [],
          prerequisites: Array.isArray(chapter.prerequisites) ? chapter.prerequisites.map((p: string) => p.trim()).filter(Boolean) : [],
          topics: chapter.topics.map((topic: any) => {
            const title = topic?.title ?? topic?.topic;
            if (!object(topic) || typeof title !== "string") throw new Error("Each topic needs a title string.");
            const headers = topic.data ?? topic.headings ?? topic.headers ?? [];
            if (!Array.isArray(headers) || (topic.segments !== undefined && !Array.isArray(topic.segments))) throw new Error("Topic data/headings and segments must be arrays.");
            if (topic.segments?.some((segment: any) => !object(segment) || typeof segment.title !== "string")) throw new Error("Each segment needs a title string.");
            const shape: any[] = [{ unit: "", chapters: [{ chapter: "", topics: [{ title, segments: structuredClone(topic.segments ?? []) }] }] }];
            toStrictOutline(shape);
            shape[0].chapters[0].topics[0].segments.forEach((segment: any, index: number) => {
              if (!topic.segments[index].id) delete segment.id;
            });
            return {
              ...topic,
              title,
              ...(topic.segments !== undefined ? { segments: shape[0].chapters[0].topics[0].segments } : {}),
              headings: headers.map((header: any) => {
                if (typeof header === "string" && header.trim()) return header.trim();
                if (!object(header) || typeof header.id !== "string" || !header.id.trim()) throw new Error("Each header requires its source header id. Coordinate references are not accepted.");
                if (["coordinates", "fileId", "position"].some(key => key in header)) throw new Error("Reference headers by id only; remove coordinates, fileId and position fields.");
                return { ...header, id: header.id.trim() };
              }),
            };
          }),
        };
      }),
    };
  });
  return { ...payload, units };
}
