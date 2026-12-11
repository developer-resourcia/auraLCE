import { newQuestion } from "./questionSchema";
import { newAnnotation, newEmbed, newImage, newNote, newVideo } from "./presentSchema";
import { newLessonAnnotation, newLessonEmbed, newLessonRead, newLessonVideo } from "./lessonSchema";
import { OUTLINE_SCHEMA } from "./outlineSchema";
import { newResourceContent } from './resourceSchema';

const authorFields = (value: any): any => Array.isArray(value)
  ? value.map(authorFields)
  : value && typeof value === "object"
    ? Object.fromEntries(Object.entries(value).filter(([key]) => !["id", "index_id", "index", "gridReference"].includes(key)).map(([key, entry]) => [key, authorFields(entry)]))
    : value;

const question = authorFields({ ...newQuestion(), question: "What does the denominator show?", options: ["Parts taken", "Total equal parts", "The numerator", "None"], correctAnswer: 1, explanation: "The denominator gives the total number of equal parts." });
const bloomQuestion = authorFields({ ...newQuestion(), type: "Understand", question: "What does the denominator show?", options: ["Parts taken", "Total equal parts", "The numerator", "None"], correctAnswer: 1, explanation: "The denominator gives the total number of equal parts." });
const annotation = authorFields({ ...newAnnotation(), title: "Denominator", position: "Col 5 × Row 3", comment: "The total number of equal parts." });

export const PLAIN_QUESTION_IMPORT_SAMPLE = JSON.stringify([question], null, 2);
export const PLAIN_QUESTION_IMPORT_PROMPT = 'Generate a top-level JSON array of questions. Each question has "question" (string), "imageUrl" (string, blank when unavailable), "options" (2–4 strings), "correctAnswer" (integer, zero-based option index), and "explanation" (string). Use only genuine supplied image URLs. Omit id and index_id: the app manages permanent identities and list order. Return raw JSON only.';

export const QUESTION_IMPORT_SAMPLE = JSON.stringify([bloomQuestion], null, 2);
export const QUESTION_IMPORT_PROMPT = 'Generate a top-level JSON array of questions. Each question has "type" ("Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create"), "question" (string), "imageUrl" (string, blank when unavailable), "options" (2–4 strings), "correctAnswer" (integer, zero-based option index), and "explanation" (string). Use only genuine supplied image URLs. Omit id and index_id: the app manages permanent identities and list order. Return raw JSON only.';

export const LESSON_PARTS_IMPORT_SAMPLE = JSON.stringify([{
  title: "Introduction to Fractions",
  description: "Understand what a fraction is.",
  max_duration_minutes: 15,
  contents: {
    videos: [authorFields({ ...newLessonVideo(), title: "Equal parts", reference: "Textbook, p.12", transcript: "A fraction represents equal parts of a whole.", questions: [question] })],
    read: [authorFields({ ...newLessonRead(), title: "Fraction diagram", reference: "Textbook, p.12", annotations: [{ ...newLessonAnnotation(), ...annotation }], questions: [question] })],
    embed: [authorFields({ ...newLessonEmbed(), title: "Fraction explorer", reference: "Optional interactive material" })],
    practiceQuestions: [question],
  },
}], null, 2);
export const LESSON_PARTS_IMPORT_PROMPT = 'Generate a top-level JSON array of lesson parts. Each part has title, description, max_duration_minutes, and contents. contents has videos (title, reference, fileUrl, url, transcript, questions), read (title, reference, fileUrl, url, gridLayout, annotations, questions), embed (title, reference, fileUrl, url), and practiceQuestions. gridLayout is landscape or portrait; annotations have title, position ("Col N × Row N"), and comment. Questions follow the standard question format. Use blank URLs unless genuine source URLs are supplied. Do not include source segments/objectives: Outline owns them. Omit id, index_id and gridReference; the app manages them. Return raw JSON only.';

export const PRESENT_IMPORT_SAMPLE = JSON.stringify({ objectives: [{
  index: 1,
  notes: [authorFields({ ...newNote(), title: "Equal parts", points: ["A fraction represents equal parts of a whole."] })],
  images: [authorFields({ ...newImage(), title: "Fraction diagram", reference: "Textbook, p.12", annotations: [annotation] })],
  videos: [authorFields({ ...newVideo(), title: "Worked example", reference: "Optional video" })],
  embeds: [authorFields({ ...newEmbed(), title: "Fraction explorer", reference: "Optional interactive material" })],
  practiceQuestions: [question],
}] }, null, 2);
export const PRESENT_IMPORT_PROMPT = 'Generate an object with an objectives array targeting existing segments only. Each entry uses index (existing one-based segment number, a routing selector, not a stored index_id) and may contain notes (title, points), images (title, reference, fileUrl, url, gridLayout, annotations), videos (title, reference, fileUrl, url), embeds (title, reference, fileUrl, url), and practiceQuestions. Annotations have title, position ("Col N × Row N"), comment. Questions follow the standard question format. Omitted lists remain unchanged. Do not change segment titles, source content, ordering or create/remove segments; Outline owns these. Omit item id, index_id and gridReference. Use genuine supplied URLs or blank URLs. Return raw JSON only.';

export const OUTLINE_IMPORT_SAMPLE = JSON.stringify({ units: [{
  title: "Fractions", chapters: [{
    title: "Parts of a Whole", topics: [{
      title: "Equal parts", headings: [{
        id: "COPY_REAL_HEADER_ID_FROM_SOURCE_EXPORT",
        images: { content: [], question: [] },
        content: "A fraction describes equal parts of a whole.", comment: "Use a visual example.",
      }], segments: [{ ...authorFields(OUTLINE_SCHEMA.segment), title: "Recognise equal parts", content: "Introduce equal parts using a diagram.", comment: "Pause for discussion." }],
    }],
  }],
}] }, null, 2);
export const OUTLINE_IMPORT_PROMPT = 'Generate an object with a units array. Each unit has title and chapters; each chapter has title and topics; each topic has title, headings, and segments. Reference each source header only by its exact id copied from the source export: either an id string or an object {id, content, comment, images: {content: [], question: []}}. Never invent header ids or include coordinates, fileId or position fields. The app resolves source details from the header id. Segments have title, content, comment, images {content: [], question: []}; presentation material belongs in Present, not Outline. Use only genuine supplied image URLs. Omit item id and index_id except the required source header id: the app manages item identities. Reuse existing unit/chapter/topic titles when appending. Return raw JSON only.';

export const READ_IMPORT_SAMPLE = JSON.stringify(authorFields({ ...newLessonRead(), title: "Fraction diagram", reference: "Textbook, p.12", annotations: [{ ...newLessonAnnotation(), ...annotation }], questions: [question] }), null, 2);
export const ANNOTATION_IMPORT_SAMPLE = JSON.stringify({ annotations: [annotation], gridLayout: "landscape" }, null, 2);
export const LESSON_OVERVIEW_IMPORT_SAMPLE = JSON.stringify({ description: "Understand equal parts and how to represent them as fractions.", practiceQuestions: [question] }, null, 2);
export const CHECKPOINT_IMPORT_SAMPLE = JSON.stringify({ videos: [{ index: 1, questions: [question] }, { index: 2, questions: [question] }] }, null, 2);

export const RESOURCE_IMPORT_SAMPLE = JSON.stringify(['legacy', 'stepwise', 'concept-mapping'].map((format) => ({
  title: `${format} resource`, description: '', type: 'Coursebook',
  content: authorFields({ ...newResourceContent(format as 'legacy' | 'stepwise' | 'concept-mapping'), overview: { text: [], mcqs: [{ question: 'What is the value of 2 in 2354?', options: ['2', '2000', '200'], correctAnswer: 1 }] } }),
})), null, 2);

export const RESOURCE_IMPORT_PROMPT = 'Return a Resource object or array with title, description, type (Coursebook, Textbook or Slides) and content using the requested cartridge sample. Common sections overview/objectives/introduction are {text: string[]}; key_words is {terms: [{word, definition}]}. Every MCQ uses options as an array of 2–4 strings and correctAnswer as a zero-based integer option position (0 is first, 1 is second). Do not include answer in MCQs. This applies to section mcqs, Exercise/Assignment multiple_choice, guided practice user_interaction and check_your_understanding. Never force checkpoint lists into every section. Non-MCQ Exercise and Assignment answers stay strings, including fill_in_the_blank.questions. Legacy must never contain explanation_points. StepWise examples contain steps with understand_this, follow_this [{exp_index, text}], know_this and remember_this; preserve text/equation/image value variants and reference links. Concept Mapping retains its concept_map and guided_practice formats. Do not invent media URLs. Omit new item id/index_id; retain existing IDs used in references. Return raw JSON only.';
