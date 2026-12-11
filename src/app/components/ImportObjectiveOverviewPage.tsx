import { PRESENT_IMPORT_SAMPLE, PRESENT_IMPORT_PROMPT } from "../../utils/importFormats";
import { toStrictPresentation, PRESENT_LISTS } from "../../utils/presentSchema";
import React from 'react';
import { useNavigate, useParams, useLocation } from 'react-router';
import { LayoutGrid } from 'lucide-react';
import { JsonImportPageShell } from './JsonImportPageShell';
import type { ImportMode } from './JsonImportSheet';
import { useAiObjectivesInfo } from '../../utils/useAiObjectivesInfo';

const SAMPLE_JSON = PRESENT_IMPORT_SAMPLE;

const AI_PROMPT_CONTEXT = PRESENT_IMPORT_PROMPT;

export const ImportObjectiveOverviewPage: React.FC = () => {
  const { subjectId, unitId, chapterId } = useParams<{
    subjectId: string;
    unitId: string;
    chapterId: string;
  }>();
  const navigate = useNavigate();
  const location = useLocation();

  const searchParams = new URLSearchParams(location.search);
  const partId = searchParams.get('part');

  const chapterInfo = useAiObjectivesInfo(partId);

  const fromPlan = location.pathname.includes('/plan/');
  const basePath = fromPlan
    ? `/subjects/${subjectId}/plan/${unitId}/${chapterId}/edit/objectives`
    : `/subjects/${subjectId}/learn/${unitId}/${chapterId}/objectives`;
  const returnTo = basePath + (partId ? `?part=${partId}` : '');

  const handleSubmit = async (text: string, mode: ImportMode) => {
    let parsed: any;
    try {
      parsed = JSON.parse(text.trim());
    } catch {
      throw new Error('Invalid JSON — check for missing brackets, quotes, or commas.');
    }

    if (Array.isArray(parsed) || typeof parsed !== 'object' || parsed === null) {
      throw new Error('Expected a single JSON object with an "objectives" array.');
    }

    const rawObjectives: any[] = Array.isArray(parsed.objectives) ? parsed.objectives : [];
    if (rawObjectives.length === 0) {
      throw new Error('No objectives found — expected an "objectives" array.');
    }

    const importedObjectiveOverview = rawObjectives.map((entry: any, position: number) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new Error("Each presentation entry must be an object.");
      const selector = entry.index ?? entry.index_id ?? position + 1;
      if (!Number.isInteger(selector) || selector < 1) throw new Error("Segment index must be a positive integer.");
      const source = entry.contents ?? entry.presentation ?? entry;
      if (!source || typeof source !== 'object' || Array.isArray(source)) throw new Error('Presentation contents must be an object.');
      const notes = Array.isArray(source.notes) ? source.notes.map((note: any) => typeof note === "string" ? { title: "", points: [note] } : note) : source.notes;
      const presentation = toStrictPresentation({ ...source, ...(notes ? { notes } : {}) });
      return {
        index: selector,
        ...(typeof entry.segmentId === "string" ? { segmentId: entry.segmentId } : {}),
        contents: Object.fromEntries(PRESENT_LISTS.filter((key) => key in source).map((key) => [key, presentation[key]])),
      };
    });
    if (new Set(importedObjectiveOverview.map((entry) => entry.index)).size !== importedObjectiveOverview.length) throw new Error("Segment indexes must be unique.");

    navigate(returnTo, {
      state: { importedObjectiveOverview, importMode: mode },
    });
  };

  return (
    <JsonImportPageShell
      title="Import Presentation"
      contextLabel="Segments · Presentation Material"
      icon={<LayoutGrid size={20} strokeWidth={2.5} />}
      iconClassName="bg-gradient-to-br from-emerald-600 to-teal-600"
      sampleJson={SAMPLE_JSON}
      placeholder='{ "objectives": [{ "index": 1, "notes": [], "images": [], "videos": [], "embeds": [], "practiceQuestions": [] }] }'
      submitLabel="Stage Overview"
      allowFileUpload
      aiPromptContext={AI_PROMPT_CONTEXT}
      chapterInfo={chapterInfo}
      onSubmit={handleSubmit}
    />
  );
};
