import { QUESTION_IMPORT_SAMPLE, QUESTION_IMPORT_PROMPT } from "../../utils/importFormats";
import React from 'react';
import { useNavigate, useParams } from 'react-router';
import { FileJson } from 'lucide-react';
import { parseQuestionsJson, questionBankPath } from '../utils/questionImport';
import { JsonImportPageShell } from './JsonImportPageShell';
import { useAiChapterInfo } from '../../utils/useAiChapterInfo';

const SAMPLE_JSON = QUESTION_IMPORT_SAMPLE;


export const ImportPracticeQuestionsPage: React.FC = () => {
  const { classId, subjectId, unitId, chapterId } = useParams<{classId: string; subjectId: string; unitId: string; chapterId: string;
  }>();
  const navigate = useNavigate();

  const returnTo = questionBankPath({ classId, subjectId, unitId, chapterId }, 'practice');
  const chapterInfo = useAiChapterInfo(chapterId);

  const handleSubmit = (text: string, mode: 'append' | 'replace') => {
    const importedQuestions = parseQuestionsJson(text, {
      chapterId, chapterTitle: chapterInfo?.title, unitId, unitTitle: chapterInfo?.unitTitle,
    });
    navigate(returnTo, { state: { importedQuestions, importMode: mode } });
  };

  const AI_PROMPT_CONTEXT = QUESTION_IMPORT_PROMPT;

  return (
    <JsonImportPageShell
      title="Import Practice Questions"
      contextLabel="Practice Zone"
      icon={<FileJson size={20} strokeWidth={2.5} />}
      sampleJson={SAMPLE_JSON}
      placeholder='[{"question": "...", "options": ["A","B","C","D"], "correctAnswer": 0}]'
      submitLabel="Import Questions"
      allowFileUpload
      aiPromptContext={AI_PROMPT_CONTEXT}
      chapterInfo={chapterInfo}
      onSubmit={handleSubmit}
    />
  );
};
