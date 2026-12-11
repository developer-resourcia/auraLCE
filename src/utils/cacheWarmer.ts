import { supabase } from './supabase/client';
import { cache, cacheKeys } from './offlineCache';
import { fetchBibMarkdown } from './bibliographyMarkdown';

const NAV_TTL  = 14 * 24 * 60 * 60 * 1000; // 2 weeks
const AUTH_TTL =  5 * 60 * 60 * 1000;       // 5 hours

const WARM_TS = {
  nav:      'aura:warmed:nav',
  authoring: 'aura:warmed:authoring',
} as const;

export function shouldWarm(category: 'nav' | 'authoring'): boolean {
  const ttl = category === 'nav' ? NAV_TTL : AUTH_TTL;
  const raw = localStorage.getItem(WARM_TS[category]);
  if (!raw) return true;
  return Date.now() - Number(raw) > ttl;
}

function markWarmed(category: 'nav' | 'authoring') {
  localStorage.setItem(WARM_TS[category], String(Date.now()));
}

export async function warmNav(userId: string, force = false): Promise<void> {
  if (!force && !shouldWarm('nav')) return;

  const { data: teacher } = await supabase
    .from('Aura_Teachers')
    .select('first_name, subjects')
    .eq('id', userId)
    .maybeSingle();
  if (!teacher) return;

  const subjectIds: string[] = Array.isArray(teacher.subjects) ? teacher.subjects : [];

  if (!subjectIds.length) {
    cache.set(cacheKeys.classes(userId), { teacherFirstName: teacher.first_name ?? '', subjectCount: 0, activeCount: 0 });
    markWarmed('nav');
    return;
  }

  const { data: subjectRows } = await supabase
    .from('Aura_Subjects')
    .select('id, name, description, grade, status')
    .in('id', subjectIds);
  const subjects = subjectRows ?? [];

  cache.set(cacheKeys.subjects(userId), subjects);
  cache.set(cacheKeys.classes(userId), {
    teacherFirstName: teacher.first_name ?? '',
    subjectCount: subjects.length,
    activeCount: subjects.filter((s: any) => s.status === 'Active').length,
  });

  await Promise.all(subjects.map(async (s: any) => {
    // Subject page stats
    const [{ data: quizzes }, { data: units }] = await Promise.all([
      supabase.from('Aura_Quizzes').select('id').eq('subject_id', s.id),
      supabase.from('Aura_Units').select('id, Chapters:Aura_Chapters(id)').eq('subject_id', s.id).is('archived_at', null).is('Chapters.archived_at', null),
    ]);
    const qc = quizzes?.length ?? 0;
    const cc = (units ?? []).reduce((acc: number, u: any) => acc + ((u.Chapters as any[])?.length ?? 0), 0);
    cache.set(cacheKeys.subject(s.id), { subject: s, quizCount: qc, chapterCount: cc });

    // Bibliography list
    const { data: sources } = await supabase
      .from('Aura_Source')
      .select('id, title, authors, format, notes, updated_at, files:Aura_Bibliography(id, title, parse_status, markdown_storage_path)')
      .eq('subject_id', s.id)
      .order('created_at', { ascending: false });
    if (sources) cache.set(cacheKeys.bibList(s.id), { subjectName: s.name, sources });
  }));

  markWarmed('nav');
}

export async function warmAuthoring(userId: string, force = false): Promise<void> {
  if (!force && !shouldWarm('authoring')) return;

  const { data: teacher } = await supabase
    .from('Aura_Teachers')
    .select('subjects')
    .eq('id', userId)
    .maybeSingle();
  const subjectIds: string[] = Array.isArray(teacher?.subjects) ? teacher.subjects : [];

  await Promise.all(subjectIds.map(async (subjectId) => {
    const { data: sources } = await supabase
      .from('Aura_Source')
      .select('id')
      .eq('subject_id', subjectId);
    if (!sources?.length) return;

    await Promise.all(sources.map(async ({ id: sourceId }: { id: string }) => {
      const [{ data: sourceRow }, { data: fileRows }] = await Promise.all([
        supabase.from('Aura_Source').select('*').eq('id', sourceId).maybeSingle(),
        supabase.from('Aura_Bibliography').select('*').eq('source_id', sourceId).order('created_at', { ascending: true }),
      ]);
      if (!sourceRow) return;
      const files = fileRows ?? [];
      // Convert final_structure (DB shape) to AuthorUnit[] so the offline restore in
      // BibliographyAuthorPage can spread it directly without shape mismatch.
      const uid = () => Math.random().toString(36).slice(2, 9);
      const fstruct: any[] = Array.isArray(sourceRow.final_structure) ? sourceRow.final_structure : [];
      const units = fstruct.map((u: any) => ({
        id: typeof u.id === 'string' ? u.id : uid(), title: u.unit ?? u.title ?? '', expanded: true,
        chapters: (u.chapters ?? []).map((c: any) => ({
          id: typeof c.id === 'string' ? c.id : uid(),
          title: c.chapter ?? c.title ?? '',
          description: typeof c.description === 'string' ? c.description : '',
          objectives: Array.isArray(c.objectives) ? c.objectives : [],
          prerequisites: Array.isArray(c.prerequisites) ? c.prerequisites : [],
          open: true,
          topics: (c.topics ?? []).map((t: any) => ({
            id: typeof t.id === 'string' ? t.id : uid(),
            title: typeof t.title === 'string' ? t.title : '',
            open: true,
            ...(Array.isArray(t.segments) ? { segments: t.segments } : {}),
            headings: (t.data ?? t.headings ?? []).map((h: any) =>
              h?.coordinates
                ? { ...h.coordinates, comment: h.comment, content: h.content, coordinates: h.coordinates }
                : h
            ),
          })),
        })),
      }));
      cache.set(cacheKeys.bibSource(sourceId), { source: sourceRow, files, units });

      // Markdown — skip if already cached and not forcing
      for (const file of files) {
        if (!file.markdown_storage_path) continue;
        const mdPath = file.markdown_storage_path;
        if (!force && cache.get<string>(cacheKeys.bibMarkdown(mdPath))) continue;
        try {
          cache.set(cacheKeys.bibMarkdown(mdPath), await fetchBibMarkdown(mdPath));
        } catch { /* skip unparsed files */ }
      }
    }));
  }));

  markWarmed('authoring');
}
