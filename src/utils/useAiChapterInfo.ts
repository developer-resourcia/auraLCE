import { useEffect, useState } from 'react';
import { supabase } from './supabase/client';
import type { ChapterInfo } from './personaPromptBuilder';

/**
 * Loads a chapter's info (title, description, objectives, prerequisites, unit /
 * subject context, and its `contents` as extraContent) shaped for the AI persona
 * editor's Source Payload. Returns null until loaded or when no chapterId is given.
 *
 * Mirrors the ChapterInfo build in ResourceDetail.loadResources so the Source
 * Payload is identical across the resource page and the JSON import pages.
 */
export function useAiChapterInfo(chapterId?: string | null): ChapterInfo | null {
  const [chapterInfo, setChapterInfo] = useState<ChapterInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!chapterId) { setChapterInfo(null); return; }

    supabase
      .from('Aura_Chapters')
      .select('title, description, objectives, prerequisites, contents, Units:Aura_Units(title, Subjects:Aura_Subjects(name, grade))')
      .eq('id', chapterId)
      .single()
      .then(({ data }) => {
        if (cancelled || !data) return;
        const d = data as any;
        setChapterInfo({
          title: d.title || '',
          description: d.description || '',
          objectives: Array.isArray(d.objectives) ? d.objectives : [],
          prerequisites: Array.isArray(d.prerequisites) ? d.prerequisites : [],
          unitTitle: d.Units?.title || '',
          subjectName: d.Units?.Subjects?.name || '',
          grade: d.Units?.Subjects?.grade ?? null,
          extraContent: d.contents != null
            ? (typeof d.contents === 'string' ? d.contents : JSON.stringify(d.contents))
            : null,
        });
      }, () => { /* swallow network/transport rejection */ });

    return () => { cancelled = true; };
  }, [chapterId]);

  return chapterInfo;
}
