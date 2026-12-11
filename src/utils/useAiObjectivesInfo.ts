import { useEffect, useState } from 'react';
import { supabase } from './supabase/client';
import { fetchSegments, toLegacySource } from './segments';
import type { ChapterInfo } from './personaPromptBuilder';

/**
 * Builds a ChapterInfo whose Source Payload is derived from this lesson's own
 * segments (Aura_Segments, via toLegacySource) — used by the segment-overview import so
 * the AI's source material is the segments themselves (title/content/comment)
 * rather than the raw chapter topics.
 *
 * Each segment is mapped to a "topic" so it flows through the existing
 * Topics/Material rendering and prompt builder unchanged.
 */
export function useAiObjectivesInfo(partId?: string | null): ChapterInfo | null {
  const [info, setInfo] = useState<ChapterInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!partId) { setInfo(null); return; }

    (async () => {
      try {
      // 1. Fetch the lesson
      const { data: lesson } = await supabase
        .from('Aura_Lessons')
        .select('chapter_id, part_title, description')
        .eq('id', partId)
        .single();

      if (cancelled || !lesson) return;

      // 2. Fetch the chapter for surrounding metadata (title, subject, grade…)
      const { data: chapter } = await supabase
        .from('Aura_Chapters')
        .select('title, description, objectives, prerequisites, Units:Aura_Units(title, Subjects:Aura_Subjects(name, grade))')
        .eq('id', lesson.chapter_id)
        .single();

      if (cancelled) return;
      const d = (chapter ?? {}) as any;

      // 3. Build the Source Payload from the part's segments.
      //    Each segment becomes a topic: { title, data: [{ content, comment, images }] }.
      const rawObjectives: any[] = toLegacySource(await fetchSegments(partId));
      if (cancelled) return;
      const topics = rawObjectives.map((o: any, i: number) => ({
        title: (typeof o.title === 'string' && o.title.trim())
          ? o.title
          : `Segment ${typeof o.index === 'number' ? o.index : i + 1}`,
        data: [{
          content: typeof o.content === 'string' ? o.content : '',
          comment: typeof o.comment === 'string' ? o.comment : '',
          images: {
            content: Array.isArray(o.images?.content) ? o.images.content : [],
            question: Array.isArray(o.images?.question) ? o.images.question : [],
          },
        }],
      }));
      const extraContent = topics.length > 0 ? JSON.stringify({ topics }) : null;

      setInfo({
        title: lesson.part_title || d.title || '',
        description: lesson.description || d.description || '',
        objectives: Array.isArray(d.objectives) ? d.objectives : [],
        prerequisites: Array.isArray(d.prerequisites) ? d.prerequisites : [],
        unitTitle: d.Units?.title || '',
        subjectName: d.Units?.Subjects?.name || '',
        grade: d.Units?.Subjects?.grade ?? null,
        extraContent,
        topicsLabel: 'Segments',
      });
      } catch {
        if (!cancelled) setInfo(null);
      }
    })();

    return () => { cancelled = true; };
  }, [partId]);

  return info;
}
