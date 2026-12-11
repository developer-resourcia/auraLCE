import { CHECKPOINT_IMPORT_SAMPLE } from "../../utils/importFormats";
import { parseVideoCheckpointImport, mergeVideoCheckpointImport } from '../utils/videoCheckpointImport';
import { parseLessonContents } from '../../utils/lessonSchema';
import React from 'react';
import { useNavigate, useParams, useLocation } from 'react-router';
import { HelpCircle } from 'lucide-react';
import { JsonImportPageShell } from './JsonImportPageShell';
import type { ImportMode } from './JsonImportSheet';
import { useAiLessonInfo } from '../../utils/useAiLessonInfo';
import { supabase } from '../../utils/supabase/client';

const SAMPLE_JSON = CHECKPOINT_IMPORT_SAMPLE;

const AI_PROMPT_CONTEXT = `Generate a single JSON object whose keys follow the pattern "video1Questions", "video2Questions", etc. — one key per video present in the source payload.

Each key maps to an array of checkpoint question objects. Each question object must have:
- "question": string
- "imageUrl": optional string — URL of an image relevant to the question; omit if not applicable
- "options": array of exactly 4 strings
- "correctAnswer": 0-based index of the correct option
- "explanation": optional string — brief reason why the answer is correct

Base questions strictly on the transcript provided for each video in the source payload. Only generate questions for videos that have a non-empty transcript. Return raw JSON only — no markdown fences, no explanation.`;

export const ImportCheckpointPage: React.FC = () => {
  const { subjectId, unitId, chapterId } = useParams<{
    subjectId: string;
    unitId: string;
    chapterId: string;
  }>();
  const navigate = useNavigate();
  const location = useLocation();

  const searchParams = new URLSearchParams(location.search);
  const partId = searchParams.get('part');

  const lessonInfo = useAiLessonInfo(partId);

  const getAiSourceContent = async (): Promise<string | null> => {
    if (!partId) return null;

    const { data } = await supabase
      .from('Aura_Lessons')
      .select('contents')
      .eq('id', partId)
      .single();

    if (!data) return null;

    const contents = typeof data.contents === 'string'
      ? JSON.parse(data.contents)
      : data.contents;

    const videos: any[] = Array.isArray(contents?.videos) ? contents.videos : [];

    if (videos.length === 0) return null;

    const payload: Record<string, string> = {};
    videos.forEach((v: any, i: number) => {
      payload[`video${i + 1}transcript`] = typeof v.transcript === 'string' ? v.transcript : '';
    });

    return JSON.stringify(payload, null, 2);
  };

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
      throw new Error('Expected a JSON object with "video1Questions" and "video2Questions" arrays.');
    }
    const lists = parseVideoCheckpointImport(parsed);
    if (!partId) throw new Error('Select a Lesson part before importing video questions.');
    const { data, error } = await supabase.from('Aura_Lessons').select('contents').eq('id', partId).single();
    if (error || !data) throw new Error('Could not verify the Lesson videos. Reload and try again.');
    const contents = parseLessonContents(data.contents);
    mergeVideoCheckpointImport(Array.isArray(contents.videos) ? contents.videos : [], lists, mode);
    navigate(returnTo, { state: { importedVideoCheckpointLists: lists, importMode: mode } });
  };

  return (
    <JsonImportPageShell
      title="Import Checkpoint Questions"
      contextLabel="Lesson · Video Checkpoint Questions"
      icon={<HelpCircle size={20} strokeWidth={2.5} />}
      iconClassName="bg-gradient-to-br from-indigo-600 to-violet-600"
      sampleJson={SAMPLE_JSON}
      placeholder='{ "video1Questions": [...], "video2Questions": [...] }'
      submitLabel="Stage Questions"
      allowFileUpload
      aiPromptContext={AI_PROMPT_CONTEXT}
      getAiSourceContent={getAiSourceContent}
      chapterInfo={lessonInfo}
      onSubmit={handleSubmit}
    />
  );
};
