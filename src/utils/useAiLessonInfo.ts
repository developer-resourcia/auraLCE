import { useEffect, useState } from 'react';
import { supabase } from './supabase/client';
import type { ChapterInfo } from './personaPromptBuilder';

/**
 * Builds a ChapterInfo scoped to a single lesson/part.
 * `extraContent` contains only the chapter topic whose order_index matches the lesson,
 * so the AI source payload stays focused on that part rather than the entire chapter.
 */
export function useAiLessonInfo(partId?: string | null): ChapterInfo | null {
  const [info, setInfo] = useState<ChapterInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!partId) { setInfo(null); return; }

    (async () => {
      try {
      // 1. Fetch the lesson
      const { data: lesson } = await supabase
        .from('Aura_Lessons')
        .select('chapter_id, part_title, description, order_index')
        .eq('id', partId)
        .single();

      if (cancelled || !lesson) return;

      // 2. Fetch the chapter (for metadata + topics)
      const { data: chapter } = await supabase
        .from('Aura_Chapters')
        .select('title, description, objectives, prerequisites, contents, Units:Aura_Units(title, Subjects:Aura_Subjects(name, grade))')
        .eq('id', lesson.chapter_id)
        .single();

      if (cancelled || !chapter) return;
      const d = chapter as any;

      // 3. Scope extraContent to just this lesson's topic
      let extraContent: string | null = null;
      try {
        const contents = typeof d.contents === 'string' ? JSON.parse(d.contents) : d.contents;
        const topics: any[] = contents?.topics ?? [];
        const topic = topics[lesson.order_index] ?? topics.find((t: any) => t.title === lesson.part_title);
        if (topic) {
          extraContent = JSON.stringify({ topics: [topic] });
        } else if (topics.length > 0) {
          // Fallback: pass all topics if we can't isolate the right one
          extraContent = JSON.stringify({ topics });
        }
      } catch {}

      setInfo({
        title: lesson.part_title || d.title || '',
        description: lesson.description || d.description || '',
        objectives: Array.isArray(d.objectives) ? d.objectives : [],
        prerequisites: Array.isArray(d.prerequisites) ? d.prerequisites : [],
        unitTitle: d.Units?.title || '',
        subjectName: d.Units?.Subjects?.name || '',
        grade: d.Units?.Subjects?.grade ?? null,
        extraContent,
      });
      } catch {
        if (!cancelled) setInfo(null);
      }
    })();

    return () => { cancelled = true; };
  }, [partId]);

  return info;
}
