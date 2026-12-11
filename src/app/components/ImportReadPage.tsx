import { READ_IMPORT_SAMPLE } from "../../utils/importFormats";
import { toStrictLesson } from "../../utils/lessonSchema";
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router';
import { BookOpen, ImageIcon, MapPin, X } from 'lucide-react';
import { JsonImportPageShell } from './JsonImportPageShell';
import type { ImportMode } from './JsonImportSheet';
import { useAiLessonInfo } from '../../utils/useAiLessonInfo';
import { supabase } from '../../utils/supabase/client';

// Mirror the grid constants from ChapterEditor
const GRID_COLS = 40;
const GRID_ROWS = 28;
const GRID_PAD = 1;

const parsePosition = (pos: string, layout: string = 'landscape'): { x: number; y: number } => {
  const cols = layout === 'portrait' ? 28 : GRID_COLS;
  const rows = layout === 'portrait' ? 40 : GRID_ROWS;
  const match = pos.match(/Col\s*(\d+)\s*[×x]\s*Row\s*(\d+)/i);
  const col = match ? Math.max(1, Math.min(cols, parseInt(match[1]))) : 1;
  const row = match ? Math.max(1, Math.min(rows, parseInt(match[2]))) : 1;
  return {
    x: GRID_PAD + ((col - 1) / (cols - 1)) * (100 - 2 * GRID_PAD),
    y: GRID_PAD + ((row - 1) / (rows - 1)) * (100 - 2 * GRID_PAD),
  };
};

const SAMPLE_JSON = READ_IMPORT_SAMPLE;

const AI_PROMPT_CONTEXT = 'Generate one read-slide object with title, reference, fileUrl, url, gridLayout (landscape or portrait), annotations (title, position as "Col N × Row N", comment), and questions (question, imageUrl, options, correctAnswer, explanation). For landscape use 40 columns/28 rows; for portrait use 28 columns/40 rows. Use supplied real URLs or blanks. Omit id, index_id and gridReference; the app manages them. Return raw JSON only.';

// ---------- Section picker modal ----------
const SectionPickerModal: React.FC<{
  sections: any[];
  onPick: (idx: number) => void;
  onCancel: () => void;
}> = ({ sections, onPick, onCancel }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-200/80">
      <div className="flex items-center justify-between p-5 border-b border-slate-100">
        <div>
          <h2 className="font-bold text-slate-900 text-base">Select Read Section</h2>
          <p className="text-xs text-slate-500 mt-0.5">Choose which section's image and annotations to use as the AI source</p>
        </div>
        <button type="button" onClick={onCancel} className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors">
          <X size={16} strokeWidth={2.5} />
        </button>
      </div>
      <div className="p-4 space-y-2">
        {sections.length === 0 ? (
          <div className="text-center py-6">
            <p className="text-sm text-slate-500 mb-1">No read sections found for this part.</p>
            <p className="text-xs text-slate-400">The AI will generate without image context.</p>
            <button
              type="button"
              onClick={() => onPick(0)}
              className="mt-4 px-4 py-2 rounded-xl bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 transition-colors"
            >
              Continue anyway
            </button>
          </div>
        ) : sections.map((rs, i) => {
          const imageUrl = rs.fileUrl || rs.url || '';
          const annotatorCount = (rs.annotations ?? []).length;
          return (
            <button
              key={i}
              type="button"
              onClick={() => onPick(i)}
              className="w-full flex items-center gap-3 p-3 rounded-xl border-2 border-slate-100 hover:border-amber-300 hover:bg-amber-50/50 transition-all text-left group"
            >
              {imageUrl ? (
                <div className="w-14 h-10 rounded-lg overflow-hidden bg-slate-100 flex-shrink-0 border border-slate-200">
                  <img src={imageUrl} alt="" className="w-full h-full object-cover" />
                </div>
              ) : (
                <div className="w-14 h-10 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0 border border-slate-200">
                  <ImageIcon size={16} className="text-slate-400" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-slate-800 group-hover:text-amber-700">Read {i + 1}</p>
                <p className="text-[11px] text-slate-400 truncate">
                  {annotatorCount} annotation{annotatorCount !== 1 ? 's' : ''}
                  {imageUrl ? ` · ${imageUrl.split('/').pop()?.slice(0, 30) ?? 'image'}` : ' · no image'}
                </p>
              </div>
              <MapPin size={14} className="text-amber-400 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
            </button>
          );
        })}
      </div>
    </div>
  </div>
);

// ---------- Main page ----------
export const ImportReadPage: React.FC = () => {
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

  const [readSections, setReadSections] = useState<any[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerResolverRef = useRef<((idx: number | null) => void) | null>(null);

  useEffect(() => {
    if (!partId) return;
    supabase
      .from('Aura_Lessons')
      .select('contents')
      .eq('id', partId)
      .single()
      .then(({ data }) => {
        const sections = data?.contents?.read ?? data?.contents?.readSections;
        if (Array.isArray(sections) && sections.length > 0) setReadSections(sections);
      });
  }, [partId]);

  const pickSection = (): Promise<number | null> =>
    new Promise(resolve => {
      pickerResolverRef.current = resolve;
      setPickerOpen(true);
    });

  const getAiSourceContent = async (): Promise<string | null> => {
    const idx = await pickSection();
    if (idx === null) return null; // user cancelled

    if (readSections.length === 0 || !readSections[idx]) return '';

    const rs = readSections[idx];
    const layout: 'landscape' | 'portrait' = rs.gridLayout === 'portrait' ? 'portrait' : 'landscape';
    const cols = layout === 'portrait' ? 28 : GRID_COLS;
    const rows = layout === 'portrait' ? 40 : GRID_ROWS;
    const gridReference: string = rs.gridReference ?? `Col ${cols} × Row ${rows}`;
    const annotations: any[] = rs.annotations ?? [];

    const payload = {
      fileUrl: rs.fileUrl || null,
      url: rs.url || null,
      gridLayout: layout,
      gridReference,
      annotations: annotations.map((ann: any, i: number) => ({
        index_id: ann.index_id ?? ann.index ?? i + 1,
        title: ann.title || '',
        // Standard: always a "Col N × Row N" position string.
        position: typeof ann.position === 'string' ? ann.position : '',
        comment: ann.comment || '',
      })),
    };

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
      throw new Error('Expected a read-slide object with "annotations" and "questions" arrays.');
    }

    const slide = toStrictLesson({ read: [{ ...parsed, url: parsed.url ?? parsed.imageUrl ?? "", annotations: parsed.annotations ?? parsed.annotators ?? [] }] }).read[0];
    const importedAnnotators = slide.annotations.map((annotation: any, index: number) => ({
      ...annotation, ...parsePosition(annotation.position, slide.gridLayout), label: String(index + 1),
    }));

    navigate(returnTo, {
      state: {
        importedRead: {
          title: slide.title, reference: slide.reference, imageUrl: slide.url,
          ...(parsed.fileUrl !== undefined ? { fileUrl: slide.fileUrl } : {}),
          ...(parsed.gridLayout !== undefined ? { gridLayout: slide.gridLayout } : {}),
          annotators: importedAnnotators, questions: slide.questions,
        },
        importMode: mode,
      },
    });
  };

  return (
    <>
      {pickerOpen && (
        <SectionPickerModal
          sections={readSections}
          onPick={idx => {
            setPickerOpen(false);
            pickerResolverRef.current?.(idx);
            pickerResolverRef.current = null;
          }}
          onCancel={() => {
            setPickerOpen(false);
            pickerResolverRef.current?.(null);
            pickerResolverRef.current = null;
          }}
        />
      )}
      <JsonImportPageShell
        title="Import Read"
        contextLabel="Lesson · Read Section"
        icon={<BookOpen size={20} strokeWidth={2.5} />}
        iconClassName="bg-gradient-to-br from-amber-500 to-amber-600"
        sampleJson={SAMPLE_JSON}
        placeholder='{ "title": "...", "fileUrl": "", "url": "", "gridLayout": "landscape", "annotations": [...], "questions": [...] }'
        submitLabel="Stage Read"
        allowFileUpload
        aiPromptContext={AI_PROMPT_CONTEXT}
        chapterInfo={chapterInfo}
        getAiSourceContent={getAiSourceContent}
        onSubmit={handleSubmit}
      />
    </>
  );
};
