import { questionId } from './questionSchema';

export function withPermanentIds<T>(list: T[], prefix: string): T[] {
  const seen = new Set<string>();
  let changed = false;
  const next = list.map((item: any) => {
    let id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!id || seen.has(id) || (prefix === 'q' && /^q\d+$/.test(id))) {
      do { id = prefix === 'q' ? questionId() : prefix === 'part' ? crypto.randomUUID() : `${prefix}_${crypto.randomUUID()}`; } while (seen.has(id));
    }
    seen.add(id);
    if (item.id === id) return item;
    changed = true;
    return { ...item, id };
  });
  return changed ? next : list;
}

export function withLessonDraftIds<T>(parts: T[]): T[] {
  return withPermanentIds(parts, 'part').map((part: any) => ({
    ...part,
    videos: withPermanentIds(part.videos ?? [], 'v').map((video: any) => ({ ...video, questions: withPermanentIds(video.questions ?? [], 'q') })),
    read: withPermanentIds(part.read ?? [], 'r').map((read: any) => ({ ...read, annotations: withPermanentIds(read.annotations ?? [], 'a'), questions: withPermanentIds(read.questions ?? [], 'q') })),
    embed: withPermanentIds(part.embed ?? [], 'e'),
    practiceQuestions: withPermanentIds(part.practiceQuestions ?? [], 'q'),
  }));
}

export function withPresentationDraftIds<T>(data: T): T {
  const next: any = { ...data };
  for (const [key, prefix] of Object.entries({ notes: 'n', questions: 'q', images: 'i', video: 'v', embed: 'e' })) {
    next[key] = Object.fromEntries(Object.entries((data as any)[key] ?? {}).map(([index, list]) => [index,
      withPermanentIds(list as any[], prefix).map((item: any) => key === 'images' ? { ...item, annotations: withPermanentIds(item.annotations ?? [], 'a') } : item),
    ]));
  }
  return next;
}

export function withOutlineDraftIds<T>(units: T[]): T[] {
  return withPermanentIds(units, 'unit').map((unit: any) => ({
    ...unit,
    chapters: withPermanentIds(unit.chapters ?? [], 'chapter').map((chapter: any) => ({
      ...chapter,
      topics: withPermanentIds(chapter.topics ?? [], 'topic').map((topic: any) => ({
        ...topic,
        ...(Array.isArray(topic.segments) ? { segments: withPermanentIds(topic.segments, 'segment') } : {}),
      })),
    })),
  }));
}
