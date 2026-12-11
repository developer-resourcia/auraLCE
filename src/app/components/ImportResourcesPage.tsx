import React from 'react';
import { useNavigate, useParams } from 'react-router';
import { FileJson } from 'lucide-react';
import { JsonImportPageShell } from './JsonImportPageShell';
import { useAiChapterInfo } from '../../utils/useAiChapterInfo';
import { toStrictResource } from '../../utils/resourceSchema';
import { RESOURCE_IMPORT_SAMPLE, RESOURCE_IMPORT_PROMPT } from '../../utils/importFormats';


const normalizeType = (raw: unknown): 'COURSEBOOK' | 'TEXTBOOK' | 'SLIDES' => {
  const s = String(raw ?? '').trim().toUpperCase();
  if (s === 'TEXTBOOK') return 'TEXTBOOK';
  if (s === 'SLIDES') return 'SLIDES';
  return 'COURSEBOOK';
};

export const ImportResourcesPage: React.FC = () => {
  const { subjectId, unitId, chapterId } = useParams<{subjectId: string;
    unitId: string;
    chapterId: string;
  }>();
  const navigate = useNavigate();

  const returnTo = `/subjects/${subjectId}/resources/${unitId}/${chapterId}`;
  const chapterInfo = useAiChapterInfo(chapterId);

  const handleSubmit = async (text: string, mode: 'append' | 'replace') => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text.trim());
    } catch {
      throw new Error("That doesn't look like valid JSON. Please check for missing brackets, quotes, or commas.");
    }
    const items = Array.isArray(parsed) ? parsed : [parsed];
    if (items.length === 0) throw new Error('No resources found in the JSON.');

    const importedResources = items.map((item: any, i) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error(`Item ${i + 1}: must be a JSON object.`);
      }
      if (item.title !== undefined && typeof item.title !== 'string') throw new Error(`Item ${i + 1}: title must be a string.`);
      if (item.chapter_title !== undefined && typeof item.chapter_title !== 'string') throw new Error(`Item ${i + 1}: chapter_title must be a string.`);
      if (item.title !== undefined && item.chapter_title !== undefined && item.title !== item.chapter_title) throw new Error(`Item ${i + 1}: conflicting title aliases.`);
      if (item.description !== undefined && typeof item.description !== 'string') throw new Error(`Item ${i + 1}: description must be a string.`);
      const incomingContent = item.content ?? item.url;
      if (incomingContent == null || Array.isArray(incomingContent) || !['object', 'string'].includes(typeof incomingContent) || incomingContent === '') throw new Error(`Item ${i + 1}: content must be a non-empty JSON object or text/URL.`);
      const title = String(item.chapter_title ?? item.title ?? '').trim();
      if (!title) throw new Error(`Item ${i + 1}: missing "chapter_title".`);
      const description = String(item.description ?? '').trim();
      const type = normalizeType(item.type);
      const rawContent = toStrictResource(item.content ?? item.url ?? '');
      const contentText =
        typeof rawContent === 'string' ? rawContent : JSON.stringify(rawContent, null, 2);
      return { title, description, type, contentText };
    });

    navigate(returnTo, { state: { importedResources, importMode: mode } });
  };


  return (
    <JsonImportPageShell
      title="Import Resources"
      contextLabel="Chapter · Import Resources"
      icon={<FileJson size={20} strokeWidth={2.5} />}
      iconClassName="bg-gradient-to-br from-amber-500 to-amber-600"
      sampleJson={RESOURCE_IMPORT_SAMPLE}
      placeholder='{ "chapter_title": "...", "type": "Coursebook", "content": { ... } }'
      submitLabel="Stage Resources"
      allowFileUpload
      aiPromptContext={RESOURCE_IMPORT_PROMPT}
      chapterInfo={chapterInfo}
      onSubmit={handleSubmit}
    />
  );
};
