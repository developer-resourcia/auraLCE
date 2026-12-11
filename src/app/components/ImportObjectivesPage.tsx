import { LESSON_OVERVIEW_IMPORT_SAMPLE } from "../../utils/importFormats";
import { toStrictQuestions } from "../../utils/questionSchema";
import React from 'react';
import { useNavigate, useParams, useLocation } from 'react-router';
import { BookOpen } from 'lucide-react';
import { JsonImportPageShell } from './JsonImportPageShell';
import type { ImportMode } from './JsonImportSheet';
import { useAiLessonInfo } from '../../utils/useAiLessonInfo';

const SAMPLE_JSON = LESSON_OVERVIEW_IMPORT_SAMPLE;

const AI_PROMPT_CONTEXT = 'Generate one object with description (string) and practiceQuestions (question, imageUrl, options, correctAnswer, explanation). This imports Lesson overview material only; source segments/objectives must be edited in Outline, not here. Omit id and index_id. Use real supplied image URLs or blanks. Return raw JSON only.';

export const ImportObjectivesPage: React.FC = () => {
  const { subjectId, unitId, chapterId } = useParams<{
    subjectId: string;
    unitId: string;
    chapterId: string;
  }>();
  const navigate = useNavigate();
  const location = useLocation();

  const searchParams = new URLSearchParams(location.search);
  const partId = searchParams.get('part');

  const chapterInfo = useAiLessonInfo(partId);

  const fromPlan = location.pathname.includes('/plan/');
  const basePath = fromPlan
    ? `/subjects/${subjectId}/plan/${unitId}/${chapterId}/edit`
    : `/subjects/${subjectId}/learn/${unitId}/${chapterId}`;
  const returnTo = basePath + (partId ? `?part=${partId}` : '');

  const handleSubmit = async (text: string, mode: ImportMode) => {
    let parsed: any;
    try {
      parsed = JSON.parse(text.trim());
    } catch {
      throw new Error('Invalid JSON — check for missing brackets, quotes, or commas.');
    }

    if (Array.isArray(parsed) || typeof parsed !== 'object' || parsed === null) {
      throw new Error('Expected a single JSON object with "description" and "practiceQuestions".');
    }

    const importedDescription: string | null =
      typeof parsed.description === 'string' ? parsed.description : null;

    const rawObjectives: any[] = Array.isArray(parsed.objectives) ? parsed.objectives : [];
    const importedObjectives = rawObjectives.map((o: any, i: number) => ({
      index: typeof o.index === 'number' ? o.index : i,
      title: typeof o.title === 'string' ? o.title : '',
      content: typeof o.content === 'string' ? o.content : '',
      comment: typeof o.comment === 'string' ? o.comment : '',
    }));

    const rawQuestions: any[] = Array.isArray(parsed.practiceQuestions) ? parsed.practiceQuestions : [];
    const importedPracticeQuestions = toStrictQuestions(rawQuestions, { allowBloomType: false });

    navigate(returnTo, {
      state: { importedDescription, importedObjectives, importedPracticeQuestions, importMode: mode },
    });
  };

  return (
    <JsonImportPageShell
      title="Import Overview"
      contextLabel="Lesson · Import Overview"
      icon={<BookOpen size={20} strokeWidth={2.5} />}
      iconClassName="bg-gradient-to-br from-indigo-600 to-violet-600"
      sampleJson={SAMPLE_JSON}
      placeholder='{ "description": "...", "practiceQuestions": [...] }'
      submitLabel="Stage Overview"
      allowFileUpload
      aiPromptContext={AI_PROMPT_CONTEXT}
      chapterInfo={chapterInfo}
      onSubmit={handleSubmit}
    />
  );
};
