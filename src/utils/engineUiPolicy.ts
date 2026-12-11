export type FoldLevel = { id: string; label: string; keys: string[] };

export const isEngineTitlePath = (path: readonly (string | number)[]) => /^(title|unit|chapter|topic|topic_heading|heading)$/i.test(String(path.at(-1)));

export function engineFoldLevels(paths: string[]): FoldLevel[] {
  const unique = [...new Set(paths)];
  const named = [
    { id: 'units', label: 'Units', test: (key: string) => /^\d+$|^u\d+$/.test(key) },
    { id: 'chapters', label: 'Chapters', test: (key: string) => /^\d+\.chapters(\.\d+)?$|^c\d+\.\d+$/.test(key) },
    { id: 'topics', label: 'Topics', test: (key: string) => /\.topics(\.\d+)?$|^t\d+\.\d+\.\d+$/.test(key) },
    { id: 'headers', label: 'Headers', test: (key: string) => /\.headers(\.\d+)?$|^h\d+\.\d+\.\d+\.\d+$/.test(key) },
    { id: 'segments', label: 'Segments', test: (key: string) => /\.segments(\.\d+)?$|^s\d+\.\d+\.\d+\.\d+$/.test(key) },
  ].map(level => ({ id: level.id, label: level.label, keys: unique.filter(level.test) })).filter(level => level.keys.length);
  const assigned = new Set(named.flatMap(level => level.keys));
  const depths = new Map<number, string[]>();
  unique.filter(key => !assigned.has(key)).forEach(key => {
    const depth = unique.filter(parent => parent !== key && key.startsWith(`${parent}.`)).length + 1;
    depths.set(depth, [...(depths.get(depth) ?? []), key]);
  });
  return [
    { id: 'all', label: 'All', keys: unique }, ...named,
    ...[...depths].sort(([left], [right]) => left - right).map(([depth, keys]) => ({ id: `level-${depth}`, label: `Level ${depth}`, keys })),
  ].filter(level => level.keys.length);
}

export function expandFoldKeys(paths: string[], selected: string[]): string[] {
  const navParent = (key: string) => {
    if (!/^[ucths]\d/.test(key)) return [];
    const indices = key.slice(1).split('.');
    return [`u${indices[0]}`, ...(indices.length > 1 ? [`c${indices.slice(0, 2).join('.')}`] : []), ...(indices.length > 2 ? [`t${indices.slice(0, 3).join('.')}`] : [])];
  };
  return paths.filter(key => selected.some(child => child === key || child.startsWith(`${key}.`) || navParent(child).includes(key)));
}

export function toggleEngineFold(collapsed: Set<string>, selected: string[], expansion: string[]): Set<string> {
  const expanded = expansion.length > 0 && expansion.every(key => !collapsed.has(key));
  const next = new Set(collapsed);
  (expanded ? selected : expansion).forEach(key => expanded ? next.add(key) : next.delete(key));
  return next;
}
