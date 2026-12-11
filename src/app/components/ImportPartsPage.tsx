import { LESSON_PARTS_IMPORT_SAMPLE, LESSON_PARTS_IMPORT_PROMPT } from "../../utils/importFormats";
import { parseLessonPartsJson } from "../utils/lessonPartImport";
import React from 'react';
import { useNavigate, useParams, useLocation } from 'react-router';
import { FileJson } from 'lucide-react';
import { JsonImportPageShell } from './JsonImportPageShell';
import { useAiChapterInfo } from '../../utils/useAiChapterInfo';

const SAMPLE_PARTS_JSON = LESSON_PARTS_IMPORT_SAMPLE;

export const ImportPartsPage: React.FC = () => {
  const { subjectId, unitId, chapterId } = useParams<{subjectId: string;
    unitId: string;
    chapterId: string;
  }>();
  const navigate = useNavigate();
  const location = useLocation();

  // Detect whether we were invoked from /plan/.../edit/import or /learn/.../import
  const fromPlan = location.pathname.includes('/plan/');
  const returnTo = fromPlan
    ? `/subjects/${subjectId}/plan/${unitId}/${chapterId}/edit`
    : `/subjects/${subjectId}/learn/${unitId}/${chapterId}`;
  const chapterInfo = useAiChapterInfo(chapterId);

  const handleSubmit = async (text: string, mode: 'append' | 'replace') => {
    const importedParts = parseLessonPartsJson(text);

    navigate(returnTo, { state: { importedParts, importMode: mode } });
  };

  const AI_PROMPT_CONTEXT = LESSON_PARTS_IMPORT_PROMPT;

  return (
    <JsonImportPageShell
      title="Import Parts"
      contextLabel="Chapter · Import Parts"
      icon={<FileJson size={20} strokeWidth={2.5} />}
      iconClassName="bg-gradient-to-br from-indigo-600 to-violet-600"
      sampleJson={SAMPLE_PARTS_JSON}
      placeholder='[{ "title": "Part 1", "description": "...", "max_duration_minutes": 15, "contents": { "videos": [], "read": [], "embed": [], "practiceQuestions": [] } }]'
      submitLabel="Stage Parts"
      allowFileUpload
      aiPromptContext={AI_PROMPT_CONTEXT}
      chapterInfo={chapterInfo}
      onSubmit={handleSubmit}
    />
  );
};
