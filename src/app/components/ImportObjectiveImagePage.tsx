import { ANNOTATION_IMPORT_SAMPLE } from "../../utils/importFormats";
import { toStrictPresentation } from "../../utils/presentSchema";
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router';
import { ImageIcon, MapPin, X } from 'lucide-react';
import { JsonImportPageShell } from './JsonImportPageShell';
import type { ImportMode } from './JsonImportSheet';
import { useAiObjectivesInfo } from '../../utils/useAiObjectivesInfo';
import { fetchSegments, toLegacyContents } from '../../utils/segments';

// Mirror the grid constants from the Read machinery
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

const SAMPLE_JSON = ANNOTATION_IMPORT_SAMPLE;

const AI_PROMPT_CONTEXT = 'Generate an object with gridLayout (landscape or portrait) and annotations. Each annotation has title, position as "Col N × Row N", and comment. Use the supplied image layout: landscape has 40 columns/28 rows, portrait has 28 columns/40 rows. Do not change the image or source segment. Omit id and index_id; the app manages them. Return raw JSON only.';

// ---------- Section picker modal (mirrors ImportReadPage) ----------
const SectionPickerModal: React.FC<{
  sections: any[];
  onPick: (idx: number) => void;
  onCancel: () => void;
}> = ({ sections, onPick, onCancel }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-200/80">
      <div className="flex items-center justify-between p-5 border-b border-slate-100">
        <div>
          <h2 className="font-bold text-slate-900 text-base">Select Image Section</h2>
          <p className="text-xs text-slate-500 mt-0.5">Choose which section's image and annotations to use as the AI source</p>
        </div>
        <button type="button" onClick={onCancel} className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors">
          <X size={16} strokeWidth={2.5} />
        </button>
      </div>
      <div className="p-4 space-y-2">
        {sections.length === 0 ? (
          <div className="text-center py-6">
            <p className="text-sm text-slate-500 mb-1">No image sections found for this segment yet.</p>
            <p className="text-xs text-slate-400">The AI will generate without image context.</p>
            <button
              type="button"
              onClick={() => onPick(0)}
              className="mt-4 px-4 py-2 rounded-xl bg-sky-500 text-white text-xs font-bold hover:bg-sky-600 transition-colors"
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
              className="w-full flex items-center gap-3 p-3 rounded-xl border-2 border-slate-100 hover:border-sky-300 hover:bg-sky-50/50 transition-all text-left group"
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
                <p className="text-sm font-bold text-slate-800 group-hover:text-sky-700">Image {i + 1}</p>
                <p className="text-[11px] text-slate-400 truncate">
                  {annotatorCount} annotation{annotatorCount !== 1 ? 's' : ''}
                  {imageUrl ? ` · ${imageUrl.split('/').pop()?.slice(0, 30) ?? 'image'}` : ' · no image'}
                </p>
              </div>
              <MapPin size={14} className="text-sky-400 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
            </button>
          );
        })}
      </div>
    </div>
  </div>
);

export const ImportObjectiveImagePage: React.FC = () => {
  const { subjectId, unitId, chapterId } = useParams<{
    subjectId: string;
    unitId: string;
    chapterId: string;
  }>();
  const navigate = useNavigate();
  const location = useLocation();

  const searchParams = new URLSearchParams(location.search);
  const partId = searchParams.get('part');
  const objIdx = parseInt(searchParams.get('objIdx') ?? '1', 10);

  const chapterInfo = useAiObjectivesInfo(partId);

  const [imageSections, setImageSections] = useState<any[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerResolverRef = useRef<((idx: number | null) => void) | null>(null);

  useEffect(() => {
    if (!partId) return;
    fetchSegments(partId)
      .then((segs) => {
        const objectives: any[] = toLegacyContents(segs).objectives;
        const obj = objectives.find((o: any) => o.index === objIdx) ?? objectives[0];
        const sections: any[] = Array.isArray(obj?.contents?.images) ? obj.contents.images : [];
        if (sections.length > 0) setImageSections(sections);
      });
  }, [partId, objIdx]);

  const pickSection = (): Promise<number | null> =>
    new Promise(resolve => {
      pickerResolverRef.current = resolve;
      setPickerOpen(true);
    });

  const getAiSourceContent = async (): Promise<string | null> => {
    const idx = await pickSection();
    if (idx === null) return null; // user cancelled

    if (imageSections.length === 0 || !imageSections[idx]) return '';

    const rs = imageSections[idx];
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
      throw new Error('Expected a JSON object with an "annotations" array.');
    }

    const rawAnnotators = parsed.annotations ?? parsed.annotators;
    if (!Array.isArray(rawAnnotators) || !rawAnnotators.length) throw new Error('No annotations found — expected an "annotations" array.');
    const layout = parsed.gridLayout ?? imageSections[0]?.gridLayout ?? "landscape";
    const annotations = toStrictPresentation({ images: [{ gridLayout: layout, annotations: rawAnnotators }] }).images[0].annotations;
    const importedAnnotators = annotations.map((annotation: any, index: number) => ({
      ...annotation, ...parsePosition(annotation.position, layout), label: String(index + 1),
    }));

    navigate(returnTo, {
      state: { importedObjectiveImage: { annotators: importedAnnotators, targetObjIdx: objIdx }, importMode: mode },
    });
  };

  return (
    <>
      {pickerOpen && (
        <SectionPickerModal
          sections={imageSections}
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
        title="Import Segment Image"
        contextLabel="Segments · Import Image"
        icon={<ImageIcon size={20} strokeWidth={2.5} />}
        iconClassName="bg-gradient-to-br from-sky-500 to-sky-600"
        sampleJson={SAMPLE_JSON}
        placeholder='{ "gridLayout": "landscape", "annotations": [...] }'
        submitLabel="Stage Image"
        allowFileUpload
        aiPromptContext={AI_PROMPT_CONTEXT}
        chapterInfo={chapterInfo}
        getAiSourceContent={getAiSourceContent}
        onSubmit={handleSubmit}
      />
    </>
  );
};
