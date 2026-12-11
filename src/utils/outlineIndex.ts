// index_id: 1, 2, 3 … within each list of a stored outline (Aura_Source.final_structure) —
// units, chapters, topics, headers (`data` or legacy `headings`) and segments. Hidden in the
// viewers; refreshed on every write so AI agents can target "Unit 1 › Chapter 1 › Topic 1 › Header 1".
const number = (list: any, each?: (item: any) => void) => {
  if (!Array.isArray(list)) return;
  list.forEach((item, i) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return;
    item.index_id = i + 1;
    each?.(item);
  });
};

import { toStrictOutline } from './outlineSchema';

// Returns a numbered copy in the standard shape (outlineSchema); the input is left untouched. Non-arrays pass through.
export function withIndexIds<T>(outline: T): T {
  if (!Array.isArray(outline)) return outline;
  const next = toStrictOutline(structuredClone(outline) as any[]);
  number(next, (u) => number(u.chapters, (c) => number(c.topics, (t) => {
    number(t.data);
    number(t.headings);
    number(t.segments);
  })));
  return next as T;
}

// True when the outline is already in the standard shape with the right index_id everywhere.
export const hasIndexIds = (outline: unknown) =>
  JSON.stringify(outline) === JSON.stringify(withIndexIds(outline));
