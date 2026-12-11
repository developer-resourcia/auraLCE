import { QUESTION_IMPORT_SAMPLE, QUESTION_IMPORT_PROMPT } from "../../utils/importFormats";
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { FileJson } from 'lucide-react';
import { parseQuestionsJson as parseShared } from '../utils/questionImport';
import { Question } from '../types';
import { JsonImportPageShell } from './JsonImportPageShell';
import { supabase } from '../../utils/supabase/client';

const SAMPLE_JSON = QUESTION_IMPORT_SAMPLE;

const parseQuestionsJson = (text: string): Question[] =>
  parseShared(text).map(q => ({ ...q, imageUrl: q.imageUrl || undefined, explanation: q.explanation || undefined }));

export const ImportQuizQuestionsPage: React.FC = () => {
  const { classId, subjectId, quizId } = useParams<{classId: string; subjectId: string;
    quizId: string;
  }>();
  const navigate = useNavigate();

  const [quizTitle, setQuizTitle] = useState<string>('Quiz');
  const [existingQuestions, setExistingQuestions] = useState<Question[]>([]);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!quizId) return;
    supabase
      .from('Aura_Quizzes')
      .select('id, title, questions')
      .eq('id', quizId)
      .single()
      .then(({ data, error }) => {
        if (error || !data) { setNotFound(true); return; }
        setQuizTitle(data.title ?? 'Quiz');
        setExistingQuestions(Array.isArray(data.questions) ? data.questions : []);
      });
  }, [quizId]);

  const returnTo = classId
    ? `/classes/${classId}/subjects/${subjectId}/quizzes/${quizId}`
    : `/subjects/${subjectId}/quizzes/${quizId}`;

  if (notFound) {
    return <div className="p-8 text-center text-slate-500">Quiz not found</div>;
  }

  const handleSubmit = async (text: string, mode: 'append' | 'replace') => {
    const parsed = parseQuestionsJson(text);
    const nextQuestions = mode === 'replace' ? parsed : [...existingQuestions, ...parsed];
    const { error } = await supabase
      .from('Aura_Quizzes')
      .update({ questions: nextQuestions })
      .eq('id', quizId);
    if (error) throw new Error(error.message);
    navigate(returnTo);
  };

  const AI_PROMPT_CONTEXT = QUESTION_IMPORT_PROMPT;

  return (
    <JsonImportPageShell
      title="Import Quiz Questions"
      contextLabel={`${quizTitle} · Quiz`}
      iconClassName="bg-gradient-to-br from-violet-600 to-violet-600"
      icon={<FileJson size={20} strokeWidth={2.5} />}
      sampleJson={SAMPLE_JSON}
      placeholder='[{"question": "...", "options": ["A","B","C","D"], "correctAnswer": 0}]'
      submitLabel="Import Questions"
      allowFileUpload
      aiPromptContext={AI_PROMPT_CONTEXT}
      onSubmit={handleSubmit}
    />
  );
};
