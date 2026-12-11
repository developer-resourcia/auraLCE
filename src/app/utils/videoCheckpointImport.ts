import { toStrictQuestions } from '../../utils/questionSchema';
import { validateQuestionImport } from './questionImport';

export function parseVideoCheckpointImport(value: unknown): Record<string, any[]> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected { videos: [{ index, questions }] } or legacy videoNQuestions lists.');
  const lists: Record<string, any[]> = {};
  for (const [key, questions] of Object.entries(value)) {
    if (key === 'videos') {
      if (!Array.isArray(questions)) throw new Error('videos must be an array.');
      questions.forEach((video, position) => {
        if (!video || typeof video !== 'object' || Array.isArray(video)) throw new Error('Each video checkpoint selector must be an object.');
        const slot = video.index ?? video.index_id ?? position + 1;
        if (video.id !== undefined && video.index === undefined && video.index_id === undefined) throw new Error('Provide the saved video index when targeting a checkpoint by id.');
        if (video.index !== undefined && video.index_id !== undefined && video.index !== video.index_id) throw new Error('Conflicting video selectors.');
        if (!Number.isSafeInteger(slot) || slot < 1 || Object.hasOwn(lists, String(slot))) throw new Error('Video indices must be unique positive integers.');
        validateQuestionImport(video.questions, `videos[${position + 1}].questions`, { allowBloomType: false });
        lists[String(slot)] = toStrictQuestions(video.questions, { allowBloomType: false });
      });
      continue;
    }
    const match = /^video([1-9]\d*)Questions$/.exec(key);
    if (!match || !Number.isSafeInteger(Number(match[1]))) throw new Error(`Unexpected video checkpoint key: ${key}.`);
    if (Object.hasOwn(lists, match[1])) throw new Error('Do not provide multiple question lists for the same video.');
    validateQuestionImport(questions, key, { allowBloomType: false });
    lists[match[1]] = toStrictQuestions(questions, { allowBloomType: false });
  }
  if (!Object.keys(lists).length) throw new Error('No video checkpoint lists found.');
  return lists;
}

export function mergeVideoCheckpointImport<T extends { questions: any[] }>(videos: T[], lists: Record<string, any[]>, mode: 'append' | 'replace'): T[] {
  for (const slot of Object.keys(lists)) {
    const position = Number(slot) - 1;
    if (!Number.isSafeInteger(position) || position < 0 || !videos[position]) throw new Error(`Video ${slot} does not exist. Add and save that video before importing its questions.`);
  }
  return videos.map((video, position) => {
    const questions = lists[String(position + 1)];
    return questions === undefined ? video : {
      ...video, questions: mode === 'replace' ? questions : [...video.questions, ...questions],
    };
  });
}
