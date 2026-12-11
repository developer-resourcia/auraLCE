import React, { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useLocation, useParams } from 'react-router';
import { toast } from 'sonner';
import {
  BookMarked,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Download,
  ExternalLink,
  FileJson,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  LayoutGrid,
  Library,
  Link,
  Loader2,
  MonitorPlay,
  Pencil,
  Play,
  Plus,
  Presentation,
  Save,
  Target,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  PRESENT_IMPORT_SAMPLE,
  QUESTION_IMPORT_SAMPLE,
  RESOURCE_IMPORT_SAMPLE,
} from '../../utils/importFormats';
import { normalizeQuestionBloomType } from '../../utils/questionSchema';
import {
  newResourceContent,
  resourceFormat,
  toDraftResource,
  toStrictResource,
  type ResourceFormat,
} from '../../utils/resourceSchema';
import {
  extractUrl,
  textToContent,
  type ResourceType,
} from '../../utils/supabase/resourcesService';
import { uploadToR2 } from '../../utils/r2Upload';
import { detectCartridge, type CartridgeProps } from './cartridges/cartridgeRegistry';
import { ResourceFieldsEditor } from './ResourceFieldsEditor';
import {
  getDemoContentsByTopicId,
  getDemoTopic,
  listDemoRows,
  saveDemoContents,
  saveDemoRow,
  updateDemoTopic,
  type DemoRow,
  type DemoTopicRow,
} from '../../utils/demoStore';
import { useAuth } from '../context/AuthContext';
import { parseQuestionsJson, triggerJsonDownload } from '../utils/questionImport';
import {
  PresentationDeck,
  presentationContentFromJson,
  type PresentationDeckSlide,
} from './PresentationFramePage';
import {
  DraftQuestion,
  blankQuestion,
  IconButton,
  QuestionEditor,
} from './QuestionComponents';
import { QuestionPreview } from './QuestionPreview';
import {
  ReadSectionsEditor,
  blankRead,
  gridDims,
  gridPositionLabel,
  type DraftRead,
} from './ReadSectionsEditor';
import { VideoSectionsEditor, blankVideo, type DraftVideo } from './VideoSectionsEditor';
import { EmbedSectionsEditor, blankEmbed, type DraftEmbed } from './EmbedSectionsEditor';
import { JsonImportSheet, type ImportMode } from './JsonImportSheet';

type TabKey = 'segments' | 'overview' | 'images' | 'video' | 'embed';
type AuthorModeKey = 'present' | 'practice' | 'resource';
type DraftNote = { title: string; points: string[] };

type PresenterSegment = {
  id: string;
  title: string;
  notes: DraftNote[];
  practiceQuestions: DraftQuestion[];
  images: DraftRead[];
  videos: DraftVideo[];
  embeds: DraftEmbed[];
};

type PresenterDocument = {
  presentationTitle: string;
  segments: PresenterSegment[];
};

type PracticeQuestionItem = DraftQuestion & { id: string };

type PracticeDocument = {
  durationMins: number;
  questions: PracticeQuestionItem[];
};

type DraftResourceItem = {
  id: string;
  title: string;
  description: string;
  contentText: string;
  type: ResourceType;
};

const RES_TYPES: { value: ResourceType; label: string }[] = [
  { value: 'COURSEBOOK', label: 'Coursebook' },
  { value: 'TEXTBOOK', label: 'Textbook' },
  { value: 'SLIDES', label: 'Slides' },
];

const guessResourceType = (url: string): ResourceType => {
  const u = url.toLowerCase();
  if (/\.(ppt|pptx|key)(\?|$)/.test(u) || /slides/.test(u)) return 'SLIDES';
  if (/textbook/.test(u)) return 'TEXTBOOK';
  return 'COURSEBOOK';
};

const normalizeResourceType = (raw: unknown): ResourceType => {
  const s = String(raw ?? '').trim().toUpperCase();
  if (s === 'TEXTBOOK') return 'TEXTBOOK';
  if (s === 'SLIDES') return 'SLIDES';
  return 'COURSEBOOK';
};

const resourceTypeIcon = (t: ResourceType, size = 18) => {
  switch (t) {
    case 'SLIDES':
      return <Presentation size={size} />;
    case 'TEXTBOOK':
      return <BookMarked size={size} />;
    default:
      return <BookOpen size={size} />;
  }
};

const resourceTypeBadge = (t: ResourceType) => {
  switch (t) {
    case 'SLIDES':
      return 'bg-amber-50 text-amber-700 ring-amber-200';
    case 'TEXTBOOK':
      return 'bg-sky-50 text-sky-700 ring-sky-200';
    default:
      return 'bg-indigo-50 text-indigo-600 ring-indigo-200';
  }
};

const resourceInputCls =
  'w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 bg-white outline-none text-sm text-slate-800 placeholder:text-slate-400 focus:border-amber-500 focus:ring-4 focus:ring-amber-100 transition-all';

const STORAGE_KEY = 'auraforge-presenter-draft-v2';
const STORAGE_ROW_KEY = 'auraforge-presenter-row-v1';
const blankNote = (): DraftNote => ({ title: '', points: [''] });
const localId = () =>
  globalThis.crypto?.randomUUID?.() ?? `presenter-${Date.now()}-${Math.random().toString(36).slice(2)}`;

const blankResourceDraft = (): DraftResourceItem => ({
  id: localId(),
  title: '',
  description: '',
  contentText: '',
  type: 'COURSEBOOK',
});

const normalizeResourceDraft = (raw: any): DraftResourceItem => ({
  id: typeof raw?.id === 'string' && raw.id.trim() ? raw.id : localId(),
  title: typeof raw?.title === 'string' ? raw.title : '',
  description: typeof raw?.description === 'string' ? raw.description : '',
  contentText:
    typeof raw?.contentText === 'string'
      ? raw.contentText
      : raw?.content && typeof raw.content === 'object'
        ? JSON.stringify(raw.content, null, 2)
        : typeof raw?.content === 'string'
          ? raw.content
          : '',
  type: normalizeResourceType(raw?.type),
});

const parseResourcesJsonText = (text: string): DraftResourceItem[] => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.trim());
  } catch {
    throw new Error(
      "That doesn't look like valid JSON. Please check for missing brackets, quotes, or commas.",
    );
  }
  const items = Array.isArray(parsed) ? parsed : [parsed];
  if (items.length === 0) throw new Error('No resources found in the JSON.');
  return items.map((item: any, i) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`Item ${i + 1}: must be a JSON object.`);
    }
    const incomingContent = item.content ?? item.url ?? item.contentText;
    if (
      incomingContent == null ||
      Array.isArray(incomingContent) ||
      !['object', 'string'].includes(typeof incomingContent) ||
      incomingContent === ''
    ) {
      throw new Error(`Item ${i + 1}: content must be a non-empty JSON object or text/URL.`);
    }
    const title = String(item.chapter_title ?? item.title ?? '').trim() || `Resource ${i + 1}`;
    const description = String(item.description ?? '').trim();
    const type = normalizeResourceType(item.type);
    const rawContent = toStrictResource(incomingContent);
    const contentText =
      typeof rawContent === 'string' ? rawContent : JSON.stringify(rawContent, null, 2);
    return {
      id: localId(),
      title,
      description,
      type,
      contentText,
    };
  });
};

const newPracticeQuestion = (): PracticeQuestionItem => ({ ...blankQuestion(), id: localId() });

const normalizePracticeQuestion = (value: any): PracticeQuestionItem => {
  const options = Array.isArray(value?.options)
    ? [...value.options.map(String), '', '', '', ''].slice(0, 4)
    : ['', '', '', ''];
  const filledCount = options.filter(option => option.trim()).length;
  const bloomType = normalizeQuestionBloomType(value?.type);
  return {
    id: typeof value?.id === 'string' && value.id.trim() ? value.id : localId(),
    ...(bloomType ? { type: bloomType } : {}),
    question: typeof value?.question === 'string' ? value.question : '',
    imageUrl: typeof value?.imageUrl === 'string' ? value.imageUrl : '',
    options,
    correctAnswer:
      Number.isInteger(value?.correctAnswer) &&
      value.correctAnswer >= 0 &&
      value.correctAnswer < Math.max(1, filledCount)
        ? value.correctAnswer
        : 0,
    explanation: typeof value?.explanation === 'string' ? value.explanation : '',
  };
};

const readPracticeDocument = (contents: Record<string, unknown>): PracticeDocument => ({
  durationMins:
    typeof contents.durationMins === 'number' && contents.durationMins >= 1
      ? Math.min(180, Math.round(contents.durationMins))
      : 30,
  questions: Array.isArray(contents.questions)
    ? contents.questions.map(normalizePracticeQuestion)
    : [],
});

const serializePracticeDocument = (
  durationMins: number,
  questions: PracticeQuestionItem[],
  topicId?: string,
): Record<string, unknown> => ({
  ...(topicId ? { topicId } : {}),
  durationMins,
  questions: questions.map(question => ({
    id: question.id,
    ...(question.type ? { type: question.type } : {}),
    question: question.question.trim(),
    imageUrl: question.imageUrl?.trim() || '',
    options: question.options.map(option => option.trim()),
    correctAnswer: question.correctAnswer,
    explanation: question.explanation?.trim() || '',
  })),
});

const validPracticeQuestions = (questions: PracticeQuestionItem[]) =>
  questions.filter(
    question =>
      question.question.trim() &&
      question.options.filter(option => option.trim()).length >= 2,
  );

const blankSegment = (title = ''): PresenterSegment => ({
  id: localId(),
  title,
  notes: [],
  practiceQuestions: [],
  images: [],
  videos: [],
  embeds: [],
});

const AUTHOR_MODES: {
  key: AuthorModeKey;
  label: string;
  icon: React.ReactNode;
  accent: string;
  activeBg: string;
  activeText: string;
}[] = [
  { key: 'present', label: 'Present', icon: <Presentation size={17} strokeWidth={2.5} />, accent: 'text-amber-600', activeBg: 'bg-amber-50', activeText: 'text-amber-700' },
  { key: 'practice', label: 'Practice', icon: <ClipboardList size={17} strokeWidth={2.5} />, accent: 'text-emerald-600', activeBg: 'bg-emerald-50', activeText: 'text-emerald-700' },
  { key: 'resource', label: 'Resource', icon: <Library size={17} strokeWidth={2.5} />, accent: 'text-sky-600', activeBg: 'bg-sky-50', activeText: 'text-sky-700' },
];

const TABS: {
  key: TabKey;
  label: string;
  icon: React.ReactNode;
  accent: string;
  activeBg: string;
  activeText: string;
}[] = [
  { key: 'segments', label: 'Segments', icon: <BookOpen size={14} strokeWidth={2.5} />, accent: 'text-indigo-600', activeBg: 'bg-indigo-50', activeText: 'text-indigo-700' },
  { key: 'overview', label: 'Overview', icon: <LayoutGrid size={14} strokeWidth={2.5} />, accent: 'text-emerald-600', activeBg: 'bg-emerald-50', activeText: 'text-emerald-700' },
  { key: 'images', label: 'Images', icon: <ImageIcon size={14} strokeWidth={2.5} />, accent: 'text-sky-600', activeBg: 'bg-sky-50', activeText: 'text-sky-700' },
  { key: 'video', label: 'Video', icon: <Video size={14} strokeWidth={2.5} />, accent: 'text-rose-600', activeBg: 'bg-rose-50', activeText: 'text-rose-700' },
  { key: 'embed', label: 'Embed', icon: <Globe size={14} strokeWidth={2.5} />, accent: 'text-violet-600', activeBg: 'bg-violet-50', activeText: 'text-violet-700' },
];

const isRecord = (value: unknown): value is Record<string, any> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const parsePosition = (position: unknown, cols: number, rows: number) => {
  const match = typeof position === 'string'
    ? position.match(/Col\s*(\d+)\s*[×x]\s*Row\s*(\d+)/i)
    : null;
  const col = match ? Math.max(1, Math.min(cols, Number(match[1]))) : 1;
  const row = match ? Math.max(1, Math.min(rows, Number(match[2]))) : 1;
  return {
    x: 1 + ((col - 1) / (cols - 1)) * 98,
    y: 1 + ((row - 1) / (rows - 1)) * 98,
  };
};

const readQuestion = (value: any): DraftQuestion => ({
  question: typeof value?.question === 'string' ? value.question : '',
  imageUrl: typeof value?.imageUrl === 'string' ? value.imageUrl : '',
  options: Array.isArray(value?.options) ? value.options.map(String) : ['', '', '', ''],
  correctAnswer: Number.isInteger(value?.correctAnswer) ? value.correctAnswer : 0,
  explanation: typeof value?.explanation === 'string' ? value.explanation : '',
});

const readSegment = (entry: Record<string, any>, position: number): PresenterSegment => {
  const source = isRecord(entry.contents)
    ? entry.contents
    : isRecord(entry.presentation)
      ? entry.presentation
      : entry;
  return {
    id: localId(),
    title:
      (typeof entry.title === 'string' && entry.title.trim()) ||
      (typeof source.title === 'string' && source.title.trim()) ||
      `Segment ${position + 1}`,
    notes: Array.isArray(source.notes)
      ? source.notes.map((note: any) =>
          typeof note === 'string'
            ? { title: '', points: [note] }
            : {
                title: typeof note?.title === 'string' ? note.title : '',
                points: Array.isArray(note?.points) ? note.points.map(String) : [''],
              },
        )
      : [],
    practiceQuestions: Array.isArray(source.practiceQuestions)
      ? source.practiceQuestions.filter(isRecord).map(readQuestion)
      : [],
    images: Array.isArray(source.images)
      ? source.images.filter(isRecord).map((image: any) => {
          const gridLayout = image.gridLayout === 'portrait' ? 'portrait' : 'landscape';
          const { cols, rows } = gridDims(gridLayout);
          return {
            title: typeof image.title === 'string' ? image.title : '',
            reference: typeof image.reference === 'string' ? image.reference : '',
            fileUrl: typeof image.fileUrl === 'string' ? image.fileUrl : '',
            url: typeof image.url === 'string' ? image.url : '',
            gridLayout,
            questions: [],
            annotations: Array.isArray(image.annotations)
              ? image.annotations.filter(isRecord).map((annotation: any, annotationIndex: number) => ({
                  ...parsePosition(annotation.position, cols, rows),
                  label: String(annotationIndex + 1),
                  title: typeof annotation.title === 'string' ? annotation.title : '',
                  comment: typeof annotation.comment === 'string' ? annotation.comment : '',
                }))
              : [],
          };
        })
      : [],
    videos: Array.isArray(source.videos)
      ? source.videos.filter(isRecord).map((video: any) => ({
          title: typeof video.title === 'string' ? video.title : '',
          reference: typeof video.reference === 'string' ? video.reference : '',
          fileUrl: typeof video.fileUrl === 'string' ? video.fileUrl : '',
          url: typeof video.url === 'string' ? video.url : '',
        }))
      : [],
    embeds: Array.isArray(source.embeds)
      ? source.embeds.filter(isRecord).map((embed: any) => ({
          title: typeof embed.title === 'string' ? embed.title : '',
          reference: typeof embed.reference === 'string' ? embed.reference : '',
          fileUrl: typeof embed.fileUrl === 'string' ? embed.fileUrl : '',
          url: typeof embed.url === 'string' ? embed.url : '',
        }))
      : [],
  };
};

const parsePresenterJson = (text: string): PresenterDocument => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.trim());
  } catch {
    throw new Error('Invalid JSON — check for missing brackets, quotes, or commas.');
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.objectives)) {
    throw new Error('Expected a single JSON object with an "objectives" array.');
  }
  if (!parsed.objectives.length) {
    throw new Error('Add at least one presentation segment to "objectives".');
  }
  if (parsed.objectives.some(entry => !isRecord(entry))) {
    throw new Error('Every presentation segment must be a JSON object.');
  }
  return {
    presentationTitle:
      (typeof parsed.presentationTitle === 'string' && parsed.presentationTitle.trim()) ||
      'Untitled Topic',
    segments: parsed.objectives.map((entry, index) => readSegment(entry, index)),
  };
};

const serializeSegment = (segment: PresenterSegment, index: number) => ({
  index: index + 1,
  title: segment.title,
  notes: segment.notes.map(note => ({
    title: note.title,
    points: note.points.filter(point => point.trim()),
  })),
  images: segment.images.map(image => {
    const gridLayout = image.gridLayout === 'portrait' ? 'portrait' : 'landscape';
    const { cols, rows } = gridDims(gridLayout);
    return {
      title: image.title ?? '',
      reference: image.reference ?? '',
      fileUrl: image.fileUrl ?? '',
      url: image.url ?? '',
      gridLayout,
      annotations: image.annotations.map(annotation => ({
        title: annotation.title ?? '',
        position: gridPositionLabel(annotation.x, annotation.y, cols, rows),
        comment: annotation.comment ?? '',
      })),
    };
  }),
  videos: segment.videos.map(video => ({
    title: video.title ?? '',
    reference: video.reference ?? '',
    fileUrl: video.fileUrl || video.r2Url || '',
    url: video.url ?? '',
  })),
  embeds: segment.embeds.map(embed => ({
    title: embed.title ?? '',
    reference: embed.reference ?? '',
    fileUrl: embed.fileUrl ?? '',
    url: embed.url ?? '',
  })),
  practiceQuestions: segment.practiceQuestions,
});

const serializeDocument = (document: PresenterDocument, resources?: DraftResourceItem[]) => ({
  presentationTitle: document.presentationTitle,
  objectives: document.segments.map(serializeSegment),
  ...(resources
    ? {
        resources: resources.map(item => ({
          id: item.id,
          title: item.title,
          description: item.description,
          contentText: item.contentText,
          type: item.type,
        })),
      }
    : {}),
});

const loadSavedDocument = (): PresenterDocument => {
  if (typeof window === 'undefined') {
    return { presentationTitle: 'Untitled Topic', segments: [blankSegment()] };
  }
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved ? parsePresenterJson(saved) : { presentationTitle: 'Untitled Topic', segments: [blankSegment()] };
  } catch {
    return { presentationTitle: 'Untitled Topic', segments: [blankSegment()] };
  }
};

const PRESENTER_SAMPLE_JSON = (() => {
  const sample = JSON.parse(PRESENT_IMPORT_SAMPLE);
  return JSON.stringify({
    presentationTitle: 'My Topic',
    objectives: sample.objectives.map((entry: object, index: number) => ({
      index: index + 1,
      title: index === 0 ? 'Enter the segment title' : `Segment ${index + 1}`,
      ...entry,
    })),
  }, null, 2);
})();

const DemoResourceCard: React.FC<{
  resource: DraftResourceItem;
  index: number;
  r2Folder: string;
  onChange: (r: DraftResourceItem) => void;
  onRemove: () => void;
}> = ({ resource, index, r2Folder, onChange, onRemove }) => {
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const format = resourceFormat(textToContent(resource.contentText));
  const resolvedUrl = extractUrl(textToContent(resource.contentText));
  const isJson = (() => {
    const t = resource.contentText.trim();
    return t.startsWith('{') || t.startsWith('[');
  })();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadToR2(file, r2Folder);
      onChange({ ...resource, contentText: url, type: guessResourceType(url) });
    } catch (err) {
      console.error('Resource upload failed', err);
      toast.error('Upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl p-4 md:p-5 border-2 border-slate-100 hover:border-slate-200 transition-colors">
      <div className="flex items-start gap-3 mb-3">
        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 text-white font-bold text-sm flex items-center justify-center flex-shrink-0 shadow-sm">
          {index + 1}
        </div>
        <input
          value={resource.title}
          onChange={e => onChange({ ...resource, title: e.target.value })}
          placeholder="Document title (e.g. Fractions Worksheet — Week 3)"
          className={resourceInputCls}
        />
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove document"
          className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 text-rose-500 hover:bg-rose-50 hover:text-rose-600 transition-colors"
        >
          <Trash2 size={16} />
        </button>
      </div>

      <div className="pl-11 space-y-2.5">
        <div className="flex items-stretch gap-2">
          <span
            className={`w-9 h-9 rounded-xl flex items-center justify-center ring-1 flex-shrink-0 self-center ${resourceTypeBadge(resource.type)}`}
          >
            {resourceTypeIcon(resource.type, 16)}
          </span>
          {isJson ? (
            <textarea
              value={resource.contentText}
              onChange={e => {
                const contentText = e.target.value;
                const url = extractUrl(textToContent(contentText));
                onChange({
                  ...resource,
                  contentText,
                  type: url ? guessResourceType(url) : resource.type,
                });
              }}
              placeholder='{"url": "https://...", "...": "..."}'
              rows={4}
              className={resourceInputCls + ' font-mono text-xs resize-y'}
            />
          ) : (
            <input
              value={resource.contentText}
              onChange={e => {
                const contentText = e.target.value;
                const url = extractUrl(textToContent(contentText));
                onChange({
                  ...resource,
                  contentText,
                  type: url ? guessResourceType(url) : resource.type,
                });
              }}
              placeholder="https://drive.google.com/... or paste JSON"
              className={resourceInputCls + ' font-mono'}
            />
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,text/markdown"
            onChange={handleUpload}
            className="hidden"
          />
          <div className="flex flex-col gap-2 flex-shrink-0 self-stretch justify-center">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              aria-label="Upload document file"
              title="Upload a file (PDF, Word, PowerPoint, Excel, txt, md)"
              className="w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-200 hover:text-amber-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {uploading ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Upload size={14} strokeWidth={2} />
              )}
            </button>
          </div>
          {resolvedUrl && (
            <a
              href={resolvedUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open in new tab"
              className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 self-center text-slate-500 hover:bg-slate-100 hover:text-amber-600 transition-colors"
            >
              <ExternalLink size={15} />
            </a>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {format && (
            <button
              type="button"
              onClick={() => setFieldsOpen(true)}
              className="flex h-7 items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
            >
              <Pencil size={12} /> Edit fields
            </button>
          )}
          {!resource.contentText.trim() &&
            (['legacy', 'stepwise', 'concept-mapping'] as ResourceFormat[]).map(kind => (
              <button
                type="button"
                key={kind}
                onClick={() => {
                  onChange({
                    ...resource,
                    contentText: JSON.stringify(newResourceContent(kind), null, 2),
                  });
                }}
                className="h-7 rounded-lg bg-amber-50 px-2.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
              >
                {kind === 'stepwise'
                  ? 'StepWise'
                  : kind === 'concept-mapping'
                    ? 'Concept Mapping'
                    : 'Legacy'}{' '}
                template
              </button>
            ))}
          {RES_TYPES.map(t => (
            <button
              key={t.value}
              type="button"
              onClick={() => onChange({ ...resource, type: t.value })}
              className={`px-2.5 h-7 rounded-lg text-[11px] font-bold transition-all ring-1 ${
                resource.type === t.value
                  ? `${resourceTypeBadge(t.value)} ring-2`
                  : 'bg-slate-50 text-slate-500 ring-slate-200 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <textarea
          value={resource.description}
          onChange={e => onChange({ ...resource, description: e.target.value })}
          placeholder="Short description for students (optional)"
          rows={2}
          className={resourceInputCls + ' resize-none'}
        />
        {fieldsOpen && (
          <ResourceFieldsEditor
            content={textToContent(resource.contentText)}
            title={resource.title}
            onClose={() => setFieldsOpen(false)}
            onApply={content => {
              onChange({ ...resource, contentText: JSON.stringify(content, null, 2) });
              setFieldsOpen(false);
            }}
          />
        )}
      </div>
    </div>
  );
};

const DemoResourceSimulator: React.FC<{
  resource: DraftResourceItem;
  onClose: () => void;
  onChange: (contentText: string) => void;
}> = ({ resource, onClose, onChange }) => {
  const [schemaEditing, setSchemaEditing] = useState(false);
  const [, startLocalTransition] = React.useTransition();
  const [editMode, setEditMode] = useState(false);
  const editContentRef = useRef<Record<string, any> | null>(null);

  const originalContent = useMemo(() => {
    try {
      return toDraftResource(JSON.parse(resource.contentText));
    } catch {
      return null;
    }
  }, [resource.contentText]);

  const definition = originalContent ? detectCartridge(originalContent) : null;
  const CartridgeComponent = definition?.component ?? null;

  const [readyCartridge, setReadyCartridge] = useState<
    React.LazyExoticComponent<React.FC<CartridgeProps>> | null | undefined
  >(undefined);

  React.useLayoutEffect(() => {
    startLocalTransition(() => setReadyCartridge(CartridgeComponent));
  }, [CartridgeComponent]);

  const handleDoneEditing = () => {
    setEditMode(false);
    if (editContentRef.current) {
      onChange(JSON.stringify(toStrictResource(editContentRef.current), null, 2));
    }
  };

  const Spinner = () => (
    <div className="fixed inset-0 z-50 bg-slate-950 flex items-center justify-center">
      <div className="w-10 h-10 border-4 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
    </div>
  );

  const ActiveCartridge = readyCartridge ?? null;

  return createPortal(
    <>
      <React.Suspense fallback={<Spinner />}>
        {!originalContent ? (
          <div className="fixed inset-0 z-50 bg-slate-950 flex items-center justify-center gap-4">
            <p className="text-white text-sm">Could not parse content JSON.</p>
            <button onClick={onClose} className="text-slate-400 hover:text-white">
              <X size={20} />
            </button>
          </div>
        ) : readyCartridge === undefined ? (
          <Spinner />
        ) : !ActiveCartridge ? (
          <div className="fixed inset-0 z-50 bg-slate-950 flex items-center justify-center">
            <div className="bg-white/10 rounded-2xl p-6 text-center max-w-sm mx-4">
              <p className="text-white font-semibold mb-1">No cartridge matched</p>
              <p className="text-slate-400 text-sm mb-4">
                The content structure does not match any known cartridge.
              </p>
              <button
                onClick={onClose}
                className="px-4 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <ActiveCartridge
            content={originalContent}
            title={originalContent.title ?? resource.title}
            description={resource.description}
            onClose={onClose}
            isEditMode={editMode}
            onContentChange={updated => {
              editContentRef.current = updated;
            }}
          />
        )}
      </React.Suspense>

      <AnimatePresence mode="wait" initial={false}>
        {editMode ? (
          <motion.div
            key="edit-controls"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="fixed bottom-6 left-6 z-[70] flex items-center gap-2"
          >
            <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 rounded-2xl px-3 py-2">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <span className="text-xs font-bold text-amber-700">Editing</span>
            </div>
            <button
              type="button"
              onClick={handleDoneEditing}
              className="flex items-center gap-2 h-10 px-4 rounded-2xl text-sm font-bold bg-indigo-600 text-white shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition-all"
            >
              <Check size={14} strokeWidth={3} /> Done Editing
            </button>
          </motion.div>
        ) : (
          <motion.button
            key="edit-btn"
            type="button"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            onClick={() => setSchemaEditing(true)}
            className="fixed bottom-6 left-6 z-[70] flex items-center gap-2 h-10 px-4 rounded-2xl text-sm font-bold bg-slate-900/80 backdrop-blur text-white shadow-lg hover:bg-slate-800 transition-all"
          >
            <Pencil size={14} strokeWidth={2.5} /> Edit
          </motion.button>
        )}
      </AnimatePresence>
      {schemaEditing && originalContent && (
        <ResourceFieldsEditor
          content={originalContent}
          title={resource.title}
          onClose={() => setSchemaEditing(false)}
          onApply={content => {
            onChange(JSON.stringify(content, null, 2));
            setSchemaEditing(false);
          }}
        />
      )}
    </>,
    document.body,
  );
};

const NotesContentArea: React.FC<{
  notes: DraftNote[];
  onChange: (notes: DraftNote[]) => void;
}> = ({ notes, onChange }) => {
  const updateNote = (noteIndex: number, patch: Partial<DraftNote>) => {
    onChange(notes.map((note, index) => index === noteIndex ? { ...note, ...patch } : note));
  };
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Notes</label>
        <button type="button" onClick={() => onChange([...notes, blankNote()])} className="flex h-7 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[11px] font-bold text-white transition-all hover:bg-emerald-700">
          <Plus size={11} strokeWidth={3} /> Add
        </button>
      </div>
      {notes.length === 0 && <p className="text-xs italic text-slate-400">No notes yet. Click Add to create one.</p>}
      <div className="space-y-3">
        {notes.map((note, noteIndex) => (
          <div key={noteIndex} className="rounded-2xl border-2 border-slate-100 bg-white p-4 transition-colors hover:border-slate-200">
            <div className="mb-3 flex items-center gap-3">
              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-sm font-bold text-white shadow-sm">
                {noteIndex + 1}
              </div>
              <input value={note.title} onChange={event => updateNote(noteIndex, { title: event.target.value })} placeholder="Note title…" className="flex-1 rounded-xl border-2 border-transparent bg-slate-50/60 px-3 py-2 text-sm font-semibold text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-amber-200 focus:bg-white" />
              <IconButton onClick={() => onChange(notes.filter((_, index) => index !== noteIndex))} label="Remove note" variant="danger"><Trash2 size={16} /></IconButton>
            </div>
            <div className="space-y-2 pl-11">
              {note.points.map((point, pointIndex) => (
                <div key={pointIndex} className="flex items-start gap-2.5">
                  <span className="mt-2 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md bg-amber-100 text-[11px] font-bold text-amber-700">{pointIndex + 1}</span>
                  <textarea value={point} onChange={event => updateNote(noteIndex, { points: note.points.map((value, index) => index === pointIndex ? event.target.value : value) })} placeholder="Type a point…" rows={1} className="flex-1 resize-none rounded-xl border-2 border-transparent bg-slate-50/60 px-3 py-1.5 text-sm text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-amber-200 focus:bg-white" />
                  <IconButton onClick={() => {
                    const points = note.points.filter((_, index) => index !== pointIndex);
                    updateNote(noteIndex, { points: points.length ? points : [''] });
                  }} label="Remove point" variant="danger"><Trash2 size={14} /></IconButton>
                </div>
              ))}
              <button type="button" onClick={() => updateNote(noteIndex, { points: [...note.points, ''] })} className="flex h-7 items-center gap-1.5 rounded-lg bg-slate-100 px-3 text-[11px] font-bold text-slate-600 transition-all hover:bg-slate-200">
                <Plus size={11} strokeWidth={3} /> Add point
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const PresenterPage: React.FC = () => {
  const { user } = useAuth();
  const { topicId } = useParams<{ topicId?: string }>();
  const location = useLocation();
  const navState = (location.state ?? null) as {
    topicTitle?: string;
    subject?: string;
    grade?: string;
  } | null;
  const [initialDocument] = useState(loadSavedDocument);
  const [presentationTitle, setPresentationTitle] = useState(
    topicId ? navState?.topicTitle || 'Untitled Topic' : initialDocument.presentationTitle,
  );
  const [segments, setSegments] = useState<PresenterSegment[]>(
    topicId ? [blankSegment()] : initialDocument.segments,
  );
  const [activeSegmentId, setActiveSegmentId] = useState(() => segments[0].id);
  const [activeAuthorMode, setActiveAuthorMode] = useState<AuthorModeKey>('present');
  const [activeTab, setActiveTab] = useState<TabKey>('segments');
  const [showPreview, setShowPreview] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [importMode, setImportMode] = useState<ImportMode>('replace');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [currentPresenterId, setCurrentPresenterId] = useState<string | null>(topicId ?? null);
  const [topicMeta, setTopicMeta] = useState<DemoTopicRow | null>(null);
  const [presenterRows, setPresenterRows] = useState<DemoRow[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);

  // Practice mode state
  const practiceUploadRef = useRef<HTMLInputElement>(null);
  const [practiceDurationMins, setPracticeDurationMins] = useState(30);
  const [practiceQuestions, setPracticeQuestions] = useState<PracticeQuestionItem[]>([
    newPracticeQuestion(),
  ]);
  const [currentPracticeId, setCurrentPracticeId] = useState<string | null>(null);
  const [showPracticePreview, setShowPracticePreview] = useState(false);
  const [showPracticeImport, setShowPracticeImport] = useState(false);
  const [practiceImportMode, setPracticeImportMode] = useState<ImportMode>('replace');
  const [practiceSaving, setPracticeSaving] = useState(false);
  const [practiceSaved, setPracticeSaved] = useState(false);
  const [practiceShareCopied, setPracticeShareCopied] = useState(false);

  const practiceComplete = validPracticeQuestions(practiceQuestions).length;
  const markPracticeChanged = () => setPracticeSaved(false);

  // Resource mode state
  const [resources, setResources] = useState<DraftResourceItem[]>([blankResourceDraft()]);
  const [showResourceImport, setShowResourceImport] = useState(false);
  const [resourceImportMode, setResourceImportMode] = useState<ImportMode>('replace');
  const [simulatingResource, setSimulatingResource] = useState<DraftResourceItem | null>(null);
  const [resourceSaving, setResourceSaving] = useState(false);
  const [resourceSaved, setResourceSaved] = useState(false);
  const markResourceChanged = () => setResourceSaved(false);

  const coursebookCount = resources.filter(r => r.type === 'COURSEBOOK').length;
  const textbookCount = resources.filter(r => r.type === 'TEXTBOOK').length;
  const slidesCount = resources.filter(r => r.type === 'SLIDES').length;
  const simulatableResources = resources.filter(r => r.contentText.trim().startsWith('{'));
  const canSimulateResource = simulatableResources.length > 0;

  const activeIndex = Math.max(0, segments.findIndex(segment => segment.id === activeSegmentId));
  const activeSegment = segments[activeIndex] ?? null;
  const document = useMemo(() => ({ presentationTitle, segments }), [presentationTitle, segments]);
  const presenterR2Root = `Presenter/${user?.id ?? 'unavailable'}`;

  const loadLibrary = async () => {
    if (!user?.id) return;
    setLibraryLoading(true);
    setLibraryError(null);
    try {
      const rows = await listDemoRows(user.id, 'Presenter');
      setPresenterRows(rows);
      try {
        const savedRow = JSON.parse(localStorage.getItem(STORAGE_ROW_KEY) ?? 'null');
        const savedId =
          savedRow?.userId === user.id && typeof savedRow?.id === 'string'
            ? savedRow.id
            : null;
        if (savedId && rows.some(row => row.id === savedId)) {
          setCurrentPresenterId(savedId);
        } else if (savedId) {
          localStorage.removeItem(STORAGE_ROW_KEY);
        }
      } catch {
        localStorage.removeItem(STORAGE_ROW_KEY);
      }
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Could not load Presenter topics.');
    } finally {
      setLibraryLoading(false);
    }
  };

  useEffect(() => {
    void loadLibrary();
  }, [user?.id]);

  useEffect(() => {
    if (!topicId) return;
    setCurrentPresenterId(topicId);
    if (!user?.id) return;
    let cancelled = false;
    (async () => {
      try {
        const [contentsRow, topicRow] = await Promise.all([
          getDemoContentsByTopicId(topicId, user.id).catch(() => null),
          getDemoTopic(topicId, user.id).catch(() => null),
        ]);
        if (cancelled) return;
        if (topicRow) setTopicMeta(topicRow);
        const presenterPayload = contentsRow?.presenter;
        if (isRecord(presenterPayload) && Array.isArray(presenterPayload.objectives)) {
          const parsed = parsePresenterJson(JSON.stringify(presenterPayload));
          setPresentationTitle(
            parsed.presentationTitle || topicRow?.topic || 'Untitled Topic',
          );
          setSegments(parsed.segments);
          setActiveSegmentId(parsed.segments[0].id);
          setActiveTab('segments');
        } else {
          const fresh = blankSegment();
          setPresentationTitle(topicRow?.topic || navState?.topicTitle || 'Untitled Topic');
          setSegments([fresh]);
          setActiveSegmentId(fresh.id);
          setActiveTab('segments');
        }

        const resourcePayload = contentsRow?.resource;
        const rawResources = Array.isArray(resourcePayload)
          ? resourcePayload
          : isRecord(resourcePayload) && Array.isArray((resourcePayload as any).resources)
            ? ((resourcePayload as any).resources as any[])
            : null;
        if (rawResources) {
          const loadedRes = rawResources.map(normalizeResourceDraft);
          setResources(loadedRes.length ? loadedRes : [blankResourceDraft()]);
        } else {
          setResources([blankResourceDraft()]);
        }
        setResourceSaved(false);
        setSaved(false);

        const practicePayload = contentsRow?.practice;
        if (isRecord(practicePayload) && Array.isArray(practicePayload.questions)) {
          const parsedPractice = readPracticeDocument(practicePayload);
          setCurrentPracticeId(contentsRow?.id ?? null);
          setPracticeDurationMins(parsedPractice.durationMins);
          setPracticeQuestions(
            parsedPractice.questions.length ? parsedPractice.questions : [newPracticeQuestion()],
          );
        } else {
          setCurrentPracticeId(null);
          setPracticeDurationMins(30);
          setPracticeQuestions([newPracticeQuestion()]);
        }
        setPracticeSaved(false);
      } catch (err) {
        console.error('[PresenterPage:loadTopic]', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [topicId, user?.id]);

  const updateActive = (update: (segment: PresenterSegment) => PresenterSegment) => {
    setSegments(current => current.map(segment => segment.id === activeSegmentId ? update(segment) : segment));
    setSaved(false);
  };

  const addSegment = () => {
    const segment = blankSegment();
    setSegments(current => [...current, segment]);
    setActiveSegmentId(segment.id);
    setActiveTab('segments');
    setSaved(false);
  };

  const removeSegmentById = (segmentId: string) => {
    const targetIdx = segments.findIndex(segment => segment.id === segmentId);
    if (targetIdx < 0) return;
    if (segments.length === 1) {
      const fresh = blankSegment();
      setSegments([fresh]);
      setActiveSegmentId(fresh.id);
      setSaved(false);
      return;
    }
    const next = segments.filter(segment => segment.id !== segmentId);
    setSegments(next);
    if (activeSegmentId === segmentId) {
      setActiveSegmentId(next[Math.min(targetIdx, next.length - 1)].id);
    }
    setSaved(false);
  };

  const removeActiveSegment = () => {
    if (!activeSegment) return;
    removeSegmentById(activeSegment.id);
  };

  const saveDraft = async () => {
    if (!user?.id || saving) {
      if (!user?.id) toast.error('Sign in before saving a Presenter topic.');
      return;
    }
    const contents = serializeDocument(document);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(contents));
    setSaving(true);
    try {
      if (topicId) {
        await saveDemoContents({
          topicId,
          userId: user.id,
          presenter: contents,
        });
        if (
          topicMeta &&
          presentationTitle.trim() &&
          presentationTitle.trim() !== topicMeta.topic
        ) {
          const updatedTopic = await updateDemoTopic({
            id: topicId,
            userId: user.id,
            subject: topicMeta.subject,
            grade: topicMeta.grade,
            topic: presentationTitle.trim(),
          }).catch(() => null);
          if (updatedTopic) setTopicMeta(updatedTopic);
        }
      } else {
        const row = await saveDemoRow({
          id: currentPresenterId,
          userId: user.id,
          kind: 'Presenter',
          title: presentationTitle,
          contents,
        });
        setCurrentPresenterId(row.id);
        localStorage.setItem(STORAGE_ROW_KEY, JSON.stringify({ id: row.id, userId: user.id }));
        setPresenterRows(current => [row, ...current.filter(item => item.id !== row.id)]);
      }
      setSaved(true);
      toast.success('Presenter topic saved.');
      setTimeout(() => setSaved(false), 2200);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save this Presenter topic.');
    } finally {
      setSaving(false);
    }
  };

  const newPresenterTopic = () => {
    const segment = blankSegment();
    setPresentationTitle('Untitled Topic');
    setSegments([segment]);
    setActiveSegmentId(segment.id);
    setActiveTab('segments');
    setCurrentPresenterId(null);
    localStorage.removeItem(STORAGE_ROW_KEY);
    setSaved(false);
    setShowLibrary(false);
  };

  const openPresenterTopic = (row: DemoRow) => {
    try {
      const parsed = parsePresenterJson(JSON.stringify(row.contents));
      setPresentationTitle(parsed.presentationTitle || row.title);
      setSegments(parsed.segments);
      setActiveSegmentId(parsed.segments[0].id);
      setActiveTab('segments');
      setCurrentPresenterId(row.id);
      if (user?.id) {
        localStorage.setItem(STORAGE_ROW_KEY, JSON.stringify({ id: row.id, userId: user.id }));
      }
      setSaved(false);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(row.contents));
      setShowLibrary(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'This Presenter topic could not be opened.');
    }
  };

  const downloadJson = () => {
    const blob = new Blob([JSON.stringify(serializeDocument(document), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = window.document.createElement('a');
    anchor.href = url;
    anchor.download = `${presentationTitle.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'presentation'}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const saveResourcesDraft = async () => {
    if (!user?.id || resourceSaving) {
      if (!user?.id) toast.error('Sign in before saving Resources.');
      return;
    }
    setResourceSaving(true);
    try {
      const normalizedResources = resources.map(item => {
        const trimmed = item.contentText.trim();
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
          const strict = toStrictResource(JSON.parse(trimmed));
          return {
            ...item,
            contentText: typeof strict === 'string' ? strict : JSON.stringify(strict, null, 2),
          };
        }
        return item;
      });
      setResources(normalizedResources);
      const resourceListPayload = normalizedResources.map(item => ({
        id: item.id,
        title: item.title,
        description: item.description,
        contentText: item.contentText,
        type: item.type,
      }));
      if (topicId) {
        await saveDemoContents({
          topicId,
          userId: user.id,
          resource: resourceListPayload,
        });
      } else {
        const contents = serializeDocument(document, normalizedResources);
        const row = await saveDemoRow({
          id: currentPresenterId,
          userId: user.id,
          kind: 'Presenter',
          title: presentationTitle || topicMeta?.topic || 'Untitled Topic',
          contents,
        });
        setCurrentPresenterId(row.id);
      }
      setResourceSaved(true);
      toast.success('Resources saved.');
      window.setTimeout(() => setResourceSaved(false), 2200);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save Resources.');
    } finally {
      setResourceSaving(false);
    }
  };

  const downloadResourcesJson = () => {
    const payload = resources.map(item => ({
      title: item.title,
      description: item.description,
      type: item.type,
      content: textToContent(item.contentText),
    }));
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = window.document.createElement('a');
    anchor.href = url;
    anchor.download = `${(presentationTitle || 'resources').trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'resources'}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const slides = useMemo<PresentationDeckSlide[]>(
    () => segments.map((segment, index) => ({
      id: segment.id,
      label: segment.title.trim() || `Segment ${index + 1}`,
      content: presentationContentFromJson(serializeSegment(segment, index)),
    })),
    [segments],
  );

  const savePractice = async () => {
    if (!user?.id || practiceSaving) {
      if (!user?.id) toast.error('Sign in before saving Practice.');
      return;
    }
    setPracticeSaving(true);
    try {
      const practicePayload = serializePracticeDocument(
        practiceDurationMins,
        practiceQuestions,
        topicId,
      );
      if (topicId) {
        const savedRow = await saveDemoContents({
          topicId,
          userId: user.id,
          practice: practicePayload,
        });
        setCurrentPracticeId(savedRow.id);
      } else {
        const row = await saveDemoRow({
          id: currentPracticeId,
          userId: user.id,
          kind: 'Practice',
          title: presentationTitle || topicMeta?.topic || 'Untitled Practice',
          contents: practicePayload,
        });
        setCurrentPracticeId(row.id);
      }
      setPracticeSaved(true);
      toast.success('Practice saved.');
      window.setTimeout(() => setPracticeSaved(false), 2200);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save this Practice.');
    } finally {
      setPracticeSaving(false);
    }
  };

  const importPracticeFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = parseQuestionsJson(String(reader.result)).map(normalizePracticeQuestion);
        setPracticeQuestions(imported);
        markPracticeChanged();
        toast.success(`${imported.length} questions imported.`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Could not import this file.');
      }
    };
    reader.readAsText(file);
  };

  if (showPracticePreview) {
    return (
      <div className="fixed inset-0 z-[70] overflow-y-auto bg-slate-50">
        <QuestionPreview
          onExit={() => setShowPracticePreview(false)}
          chapterTitle={presentationTitle || topicMeta?.topic || 'Untitled Practice'}
          unitTitle={topicMeta?.grade ?? ''}
          subjectName={topicMeta?.subject || 'Practice'}
          chapterId={topicId ?? undefined}
          demoTopicId={topicId ?? undefined}
          timeLimitMins={practiceDurationMins}
          questions={validPracticeQuestions(practiceQuestions).map(question => ({
            id: question.id,
            type: question.type,
            question: question.question.trim(),
            imageUrl: question.imageUrl?.trim() || undefined,
            options: question.options.map(option => option.trim()),
            correctAnswer: question.correctAnswer,
            explanation: question.explanation?.trim() || '',
          }))}
        />
      </div>
    );
  }

  if (showPreview) {
    return (
      <div className="flex h-[calc(100vh-5rem)] flex-col px-3 py-3 md:px-6 md:py-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-violet-600">Presenter preview</p>
            <h1 className="text-lg font-extrabold text-slate-900 md:text-xl">{presentationTitle}</h1>
          </div>
          <button type="button" onClick={() => setShowPreview(false)} className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-50">
            Back to editor
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <PresentationDeck title={presentationTitle || 'Untitled Topic'} eyebrow="Presenter" slides={slides} />
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-gradient-to-b from-slate-50/80 via-white to-white">
      <div className="mx-auto flex max-w-[68rem] items-start justify-center gap-3 px-4 py-6 pb-32 md:px-8">
        <div className="sticky top-3 z-30 flex flex-shrink-0 flex-col items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white/85 p-2 shadow-lg shadow-slate-200/40 backdrop-blur-xl">
          {AUTHOR_MODES.map(modeItem => {
            const active = activeAuthorMode === modeItem.key;
            return (
              <button
                key={modeItem.key}
                type="button"
                onClick={() => setActiveAuthorMode(modeItem.key)}
                title={modeItem.label}
                aria-label={modeItem.label}
                className={`flex h-10 w-10 items-center justify-center rounded-xl transition-all ${
                  active
                    ? `${modeItem.activeBg} ${modeItem.accent}`
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'
                }`}
              >
                {modeItem.icon}
              </button>
            );
          })}
        </div>

        <div className="min-w-0 flex-1 max-w-5xl">
          {activeAuthorMode === 'practice' ? (
            <>
              <input
                ref={practiceUploadRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={importPracticeFile}
              />
              <div className="sticky top-3 z-30 mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white/90 p-2 shadow-lg shadow-slate-200/40 backdrop-blur-xl">
                <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3">
                  <Target size={14} className="text-emerald-600" />
                  <span className="text-sm font-black text-slate-900">{practiceQuestions.length}</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Questions
                  </span>
                </div>
                <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3">
                  <Check size={14} className="text-indigo-600" />
                  <span className="text-sm font-black text-slate-900">{practiceComplete}</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Ready
                  </span>
                </div>
                <label className="flex h-10 items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3">
                  <Clock size={14} className="text-slate-400" />
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={practiceDurationMins}
                    onChange={event => {
                      setPracticeDurationMins(
                        Math.max(1, Math.min(180, Number(event.target.value) || 30)),
                      );
                      markPracticeChanged();
                    }}
                    className="w-11 bg-transparent text-center text-sm font-black text-slate-900 outline-none"
                  />
                  <span className="text-[10px] font-bold uppercase text-slate-400">min</span>
                </label>
                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPracticeQuestions(current => [...current, newPracticeQuestion()]);
                      markPracticeChanged();
                    }}
                    title="Add question"
                    aria-label="Add question"
                    className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-600 text-white shadow-sm transition-colors hover:bg-emerald-700"
                  >
                    <Plus size={17} strokeWidth={2.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPracticeImport(true)}
                    title="Import Practice JSON"
                    aria-label="Import Practice JSON"
                    className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition-all hover:border-emerald-300 hover:text-emerald-600"
                  >
                    <FileJson size={17} strokeWidth={2.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => practiceUploadRef.current?.click()}
                    title="Import questions JSON"
                    className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-600"
                  >
                    <Upload size={17} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerJsonDownload(practiceQuestions as any, 'standalone-practice.json')
                    }
                    title="Download questions JSON"
                    className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-600"
                  >
                    <Download size={17} />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (user?.id && topicId) {
                        try {
                          const practicePayload = serializePracticeDocument(
                            practiceDurationMins,
                            practiceQuestions,
                            topicId,
                          );
                          const savedRow = await saveDemoContents({
                            topicId,
                            userId: user.id,
                            practice: practicePayload,
                          });
                          setCurrentPracticeId(savedRow.id);
                          setPracticeSaved(true);
                        } catch {
                          /* continue opening preview */
                        }
                      }
                      setShowPracticePreview(true);
                    }}
                    disabled={!practiceComplete}
                    title="Preview student view"
                    className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-200 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Play size={16} />
                  </button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    disabled={!practiceComplete || !topicId}
                    title={
                      practiceComplete && topicId
                        ? 'Copy shareable preview link'
                        : 'Add questions first to share'
                    }
                    onClick={async () => {
                      if (!practiceComplete || !topicId) return;
                      if (user?.id) {
                        try {
                          const practicePayload = serializePracticeDocument(
                            practiceDurationMins,
                            practiceQuestions,
                            topicId,
                          );
                          const savedRow = await saveDemoContents({
                            topicId,
                            userId: user.id,
                            practice: practicePayload,
                          });
                          setCurrentPracticeId(savedRow.id);
                          setPracticeSaved(true);
                        } catch {
                          /* continue copying link even if background save fails */
                        }
                      }
                      const origin =
                        typeof window !== 'undefined' && window.location?.origin
                          ? window.location.origin
                          : 'https://auraoce.figma.site';
                      const url = `${origin}/preview/practice/${topicId}`;
                      try {
                        await navigator.clipboard.writeText(url);
                      } catch {
                        window.open(url, '_blank');
                        return;
                      }
                      setPracticeShareCopied(true);
                      setTimeout(() => setPracticeShareCopied(false), 2500);
                    }}
                    className={`relative flex items-center justify-center w-10 h-10 rounded-xl transition-all flex-shrink-0 ${
                      practiceComplete && topicId
                        ? 'bg-white text-slate-600 border border-slate-200 hover:border-indigo-300 hover:text-indigo-600 shadow-sm'
                        : 'bg-slate-100 text-slate-300 border border-slate-200 cursor-not-allowed'
                    }`}
                  >
                    <AnimatePresence mode="wait">
                      {practiceShareCopied ? (
                        <motion.span
                          key="check"
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          exit={{ scale: 0 }}
                        >
                          <Check size={16} className="text-emerald-500" strokeWidth={2.5} />
                        </motion.span>
                      ) : (
                        <motion.span
                          key="link"
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          exit={{ scale: 0 }}
                        >
                          <Link size={16} strokeWidth={2.5} />
                        </motion.span>
                      )}
                    </AnimatePresence>
                    <AnimatePresence>
                      {practiceShareCopied && (
                        <motion.span
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 4 }}
                          className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold shadow-lg pointer-events-none"
                        >
                          Link copied!
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.button>
                  <button
                    type="button"
                    onClick={() => void savePractice()}
                    disabled={practiceSaving}
                    title="Save Practice"
                    className={`grid h-10 w-10 place-items-center rounded-xl text-white shadow-md disabled:opacity-60 ${
                      practiceSaved ? 'bg-emerald-500' : 'bg-slate-900'
                    }`}
                  >
                    {practiceSaving ? (
                      <Loader2 size={17} className="animate-spin" />
                    ) : practiceSaved ? (
                      <Check size={17} />
                    ) : (
                      <Save size={17} />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {practiceQuestions.map((question, index) => (
                  <QuestionEditor
                    key={question.id}
                    question={question}
                    index={index}
                    groupKey="standalone-practice"
                    showExplanation
                    showBloomType
                    r2Folder={`Practice/${user?.id ?? 'unavailable'}/Questions`}
                    onChange={updated => {
                      setPracticeQuestions(current =>
                        current.map(item =>
                          item.id === question.id ? { ...updated, id: question.id } : item,
                        ),
                      );
                      markPracticeChanged();
                    }}
                    onRemove={() => {
                      setPracticeQuestions(current =>
                        current.filter(item => item.id !== question.id),
                      );
                      markPracticeChanged();
                    }}
                  />
                ))}
                {practiceQuestions.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setPracticeQuestions([newPracticeQuestion()])}
                    className="w-full rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 px-6 py-12 text-sm font-bold text-emerald-700 hover:bg-emerald-50"
                  >
                    Add your first question
                  </button>
                )}
              </div>
            </>
          ) : activeAuthorMode === 'resource' ? (
            <>
              <div className="sticky top-3 z-30 mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white/90 p-2 shadow-lg shadow-slate-200/40 backdrop-blur-xl">
                <div className="hidden sm:flex items-center gap-1.5 flex-1 min-w-0 overflow-x-auto">
                  {[
                    {
                      label: 'Coursebook',
                      value: coursebookCount,
                      icon: <BookOpen size={13} strokeWidth={2.5} />,
                      tone: 'text-indigo-600 bg-indigo-50',
                    },
                    {
                      label: 'Textbook',
                      value: textbookCount,
                      icon: <BookMarked size={13} strokeWidth={2.5} />,
                      tone: 'text-sky-600 bg-sky-50',
                    },
                    {
                      label: 'Slides',
                      value: slidesCount,
                      icon: <Presentation size={13} strokeWidth={2.5} />,
                      tone: 'text-amber-600 bg-amber-50',
                    },
                  ].map(s => (
                    <div
                      key={s.label}
                      className="flex items-center gap-2 px-3 h-10 rounded-xl bg-slate-50/80 border border-slate-100 flex-shrink-0"
                    >
                      <span className={`w-6 h-6 rounded-lg flex items-center justify-center ${s.tone}`}>
                        {s.icon}
                      </span>
                      <span className="text-sm font-black text-slate-900">{s.value}</span>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                        {s.label}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResources(prev => [...prev, blankResourceDraft()]);
                      markResourceChanged();
                    }}
                    title="Add Document"
                    aria-label="Add Document"
                    className="flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md shadow-amber-200 bg-gradient-to-br from-amber-500 to-amber-600 hover:shadow-lg transition-all flex-shrink-0"
                  >
                    <Plus size={17} strokeWidth={3} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResourceImport(true)}
                    title="Import Resources from JSON"
                    aria-label="Import Resources from JSON"
                    className="flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition-all hover:border-amber-300 hover:text-amber-600 flex-shrink-0"
                  >
                    <FileJson size={17} strokeWidth={2.5} />
                  </button>
                  <button
                    type="button"
                    onClick={downloadResourcesJson}
                    title="Download Resources JSON"
                    aria-label="Download Resources JSON"
                    className="flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition-all hover:border-amber-300 hover:text-amber-600 flex-shrink-0"
                  >
                    <Download size={17} strokeWidth={2.5} />
                  </button>
                  <button
                    type="button"
                    disabled={!canSimulateResource}
                    title={
                      canSimulateResource
                        ? 'Simulate student view'
                        : 'Add JSON resource content first to simulate'
                    }
                    onClick={() => {
                      if (!canSimulateResource) return;
                      startTransition(() => {
                        setSimulatingResource(simulatableResources[0]);
                      });
                    }}
                    className={`flex items-center justify-center w-10 h-10 rounded-xl transition-all flex-shrink-0 ${
                      canSimulateResource
                        ? 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-md shadow-indigo-200 hover:shadow-lg'
                        : 'bg-slate-100 text-slate-300 border border-slate-200 cursor-not-allowed'
                    }`}
                  >
                    <Play size={16} strokeWidth={2.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void saveResourcesDraft()}
                    disabled={resourceSaving}
                    title="Save Resources"
                    aria-label="Save Resources"
                    className={`flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md transition-all flex-shrink-0 disabled:opacity-60 ${
                      resourceSaved
                        ? 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-200'
                        : 'bg-gradient-to-br from-slate-800 to-slate-950 shadow-slate-300 hover:shadow-lg'
                    }`}
                  >
                    {resourceSaving ? (
                      <Loader2 size={17} className="animate-spin" />
                    ) : resourceSaved ? (
                      <Check size={17} strokeWidth={3} />
                    ) : (
                      <Save size={17} strokeWidth={2.5} />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {resources.map((resItem, idx) => (
                  <DemoResourceCard
                    key={resItem.id}
                    index={idx}
                    resource={resItem}
                    r2Folder={`${presenterR2Root}/Resources`}
                    onChange={updated => {
                      setResources(prev => prev.map((x, i) => (i === idx ? updated : x)));
                      markResourceChanged();
                    }}
                    onRemove={() => {
                      setResources(prev => prev.filter((_, i) => i !== idx));
                      markResourceChanged();
                    }}
                  />
                ))}
                {resources.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setResources([blankResourceDraft()])}
                    className="w-full rounded-2xl border-2 border-dashed border-amber-200 bg-amber-50/40 px-6 py-12 text-sm font-bold text-amber-700 hover:bg-amber-50"
                  >
                    Add your first document
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
        <div className="sticky top-3 z-30 mb-6">
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200/80 bg-white/85 p-2 shadow-lg shadow-slate-200/40 backdrop-blur-xl">
            <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
              {TABS.map(tab => {
                const active = activeTab === tab.key;
                return (
                  <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)} className={`flex h-9 flex-shrink-0 items-center gap-2 rounded-full px-4 text-xs font-bold transition-all ${active ? `${tab.activeBg} ${tab.activeText}` : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'}`}>
                    <span className={active ? tab.accent : ''}>{tab.icon}</span>
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <motion.button whileTap={{ scale: 0.95 }} onClick={() => setShowImport(true)} title="Import presentation JSON" className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition-all hover:border-emerald-300 hover:text-emerald-600">
              <FileJson size={17} strokeWidth={2.5} />
            </motion.button>
            <motion.button whileTap={{ scale: 0.95 }} onClick={() => setShowPreview(true)} title="Preview presentation" className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-md shadow-violet-200 transition-all hover:shadow-lg">
              <MonitorPlay size={17} strokeWidth={2.5} />
            </motion.button>
            <motion.button whileTap={{ scale: 0.95 }} onClick={downloadJson} title="Download JSON" className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition-all hover:border-indigo-300 hover:text-indigo-600">
              <Download size={17} strokeWidth={2.5} />
            </motion.button>
            <motion.button whileTap={{ scale: 0.95 }} onClick={() => { void saveDraft(); }} disabled={saving} title={saved ? 'Saved to Aura Presenter' : 'Save to Aura Presenter'} className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-white shadow-md transition-all disabled:cursor-wait disabled:opacity-70 ${saved ? 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-200' : 'bg-gradient-to-br from-slate-800 to-slate-950 shadow-slate-300 hover:shadow-lg'}`}>
              <AnimatePresence mode="wait" initial={false}>
                {saving ? <motion.span key="saving" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="block h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" /> : saved ? <motion.span key="check" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}><Check size={17} strokeWidth={3} /></motion.span> : <motion.span key="save" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}><Save size={17} strokeWidth={2.5} /></motion.span>}
              </AnimatePresence>
            </motion.button>
          </div>
        </div>

        {activeSegment && (
          <div className="overflow-hidden rounded-[28px] border border-violet-200/80 bg-white shadow-xl shadow-violet-100/40">
            <div className="flex items-center gap-3 p-4 md:p-5">
              <div className="flex flex-shrink-0 flex-col gap-1">
                <button type="button" onClick={() => activeIndex > 0 && setActiveSegmentId(segments[activeIndex - 1].id)} disabled={activeIndex <= 0} aria-label="Previous segment" className="flex h-6 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-violet-50 hover:text-violet-600 disabled:cursor-not-allowed disabled:opacity-30"><ChevronUp size={16} strokeWidth={2.5} /></button>
                <button type="button" onClick={() => activeIndex < segments.length - 1 && setActiveSegmentId(segments[activeIndex + 1].id)} disabled={activeIndex >= segments.length - 1} aria-label="Next segment" className="flex h-6 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-violet-50 hover:text-violet-600 disabled:cursor-not-allowed disabled:opacity-30"><ChevronDown size={16} strokeWidth={2.5} /></button>
              </div>
              <div className="relative flex-shrink-0">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-violet-600 text-lg font-black text-white shadow-lg shadow-violet-200">{activeIndex + 1}</div>
                <span className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full border-2 border-white bg-emerald-500" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="mb-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-violet-600">Segment {String(activeIndex + 1).padStart(2, '0')}</p>
                <h4 className="truncate text-base font-bold leading-tight text-slate-900 md:text-lg">{activeSegment.title.trim() || 'Untitled Segment'}</h4>
              </div>
              <div className="flex flex-shrink-0 items-center gap-2">
                {activeTab === 'segments' && (
                  <button
                    type="button"
                    onClick={addSegment}
                    title="Add segment"
                    aria-label="Add segment"
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm transition-colors hover:bg-emerald-700"
                  >
                    <Plus size={16} strokeWidth={2.75} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={removeActiveSegment}
                  title="Delete segment"
                  aria-label="Delete segment"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600 transition-colors hover:bg-rose-100 hover:text-rose-700"
                >
                  <Trash2 size={16} strokeWidth={2.5} />
                </button>
              </div>
            </div>

            <div className="space-y-4 border-t border-slate-100 bg-gradient-to-b from-slate-50/60 to-white p-4 pt-4 md:p-6 md:pt-5">
              <AnimatePresence mode="wait">
                <motion.div key={`${activeTab}-${activeSegment.id}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
                  {activeTab === 'segments' ? (
                    <div className="space-y-6">
                      <div>
                        <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Topic title</label>
                        <input value={presentationTitle} onChange={event => { setPresentationTitle(event.target.value); setSaved(false); }} placeholder="Enter a topic title…" className="w-full rounded-xl border-2 border-slate-100 bg-white px-4 py-3 text-sm font-medium text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-violet-500 focus:ring-4 focus:ring-violet-100" />
                      </div>
                      <div>
                        <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Segment title</label>
                        <div className="flex items-center gap-2">
                          <input autoFocus value={activeSegment.title} onChange={event => updateActive(segment => ({ ...segment, title: event.target.value }))} placeholder="Enter the segment title…" className="flex-1 rounded-xl border-2 border-slate-100 bg-white px-4 py-3 text-sm font-semibold text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-violet-500 focus:ring-4 focus:ring-violet-100" />
                          <IconButton onClick={removeActiveSegment} label="Delete segment" variant="danger">
                            <Trash2 size={16} strokeWidth={2.5} />
                          </IconButton>
                        </div>
                      </div>
                      {segments.length > 1 && (
                        <div>
                          <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">All segments ({segments.length})</label>
                          <div className="space-y-2">
                            {segments.map((seg, segIdx) => {
                              const isCurrent = seg.id === activeSegment.id;
                              return (
                                <div
                                  key={seg.id}
                                  onClick={() => setActiveSegmentId(seg.id)}
                                  className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-3 transition-all ${
                                    isCurrent
                                      ? 'border-violet-300 bg-violet-50/50'
                                      : 'border-slate-100 bg-white hover:border-slate-200'
                                  }`}
                                >
                                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-violet-600 text-xs font-bold text-white shadow-sm">
                                    {segIdx + 1}
                                  </div>
                                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">
                                    {seg.title.trim() || `Segment ${segIdx + 1}`}
                                  </span>
                                  <IconButton
                                    onClick={event => {
                                      event.stopPropagation();
                                      removeSegmentById(seg.id);
                                    }}
                                    label={`Delete segment ${segIdx + 1}`}
                                    variant="danger"
                                  >
                                    <Trash2 size={16} strokeWidth={2.5} />
                                  </IconButton>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : activeTab === 'overview' ? (
                    <div className="space-y-6">
                      <NotesContentArea notes={activeSegment.notes} onChange={notes => updateActive(segment => ({ ...segment, notes }))} />
                      <div className="border-t border-slate-100" />
                      <div>
                        <div className="mb-3 flex items-center justify-between">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Practice Questions</label>
                          <button type="button" onClick={() => updateActive(segment => ({ ...segment, practiceQuestions: [...segment.practiceQuestions, blankQuestion()] }))} className="flex h-7 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[11px] font-bold text-white hover:bg-emerald-700"><Plus size={11} strokeWidth={3} /> Add</button>
                        </div>
                        {activeSegment.practiceQuestions.length === 0 && <p className="text-xs italic text-slate-400">No questions yet. Click Add to create one.</p>}
                        <div className="space-y-3">
                          {activeSegment.practiceQuestions.map((question, questionIndex) => (
                            <QuestionEditor key={questionIndex} index={questionIndex} groupKey={`presenter-${activeSegment.id}`} question={question} showExplanation r2Folder={`${presenterR2Root}/Questions`} onChange={updated => updateActive(segment => ({ ...segment, practiceQuestions: segment.practiceQuestions.map((item, index) => index === questionIndex ? updated : item) }))} onRemove={() => updateActive(segment => ({ ...segment, practiceQuestions: segment.practiceQuestions.filter((_, index) => index !== questionIndex) }))} />
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : activeTab === 'images' ? (
                    <ReadSectionsEditor read={activeSegment.images.length ? activeSegment.images : [blankRead()]} onChange={images => updateActive(segment => ({ ...segment, images }))} groupKeyPrefix={`presenter-${activeSegment.id}`} label="Image" showQuestions={false} r2Folder={`${presenterR2Root}/Images`} />
                  ) : activeTab === 'video' ? (
                    <VideoSectionsEditor videos={activeSegment.videos.length ? activeSegment.videos : [blankVideo()]} onChange={videos => updateActive(segment => ({ ...segment, videos }))} groupKeyPrefix={`presenter-${activeSegment.id}`} r2Folder={`${presenterR2Root}/Videos`} />
                  ) : (
                    <EmbedSectionsEditor embeds={activeSegment.embeds.length ? activeSegment.embeds : [blankEmbed()]} onChange={embeds => updateActive(segment => ({ ...segment, embeds }))} r2Folder={`${presenterR2Root}/Embeds`} />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        )}
            </>
          )}
        </div>
      </div>

      <AnimatePresence>
        {showLibrary && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-sm"
            onClick={() => setShowLibrary(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              onClick={event => event.stopPropagation()}
              className="flex max-h-[80vh] w-full max-w-xl flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-6 py-5">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-violet-600">Aura Presenter</p>
                  <h2 className="text-xl font-extrabold text-slate-900">Your topics</h2>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={newPresenterTopic} className="flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-700">
                    <Plus size={14} strokeWidth={2.5} /> New topic
                  </button>
                  <button type="button" onClick={() => setShowLibrary(false)} aria-label="Close Presenter topics" className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200">
                    <X size={16} strokeWidth={2.5} />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-4 md:p-5">
                {libraryLoading ? (
                  <div className="flex justify-center py-12">
                    <span className="block h-7 w-7 animate-spin rounded-full border-2 border-violet-200 border-t-violet-600" />
                  </div>
                ) : libraryError ? (
                  <div className="rounded-2xl border border-rose-100 bg-rose-50 p-4 text-sm font-medium text-rose-700">
                    {libraryError}
                  </div>
                ) : presenterRows.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 px-6 py-12 text-center">
                    <FolderOpen size={28} className="mx-auto mb-3 text-slate-300" />
                    <p className="text-sm font-bold text-slate-700">No saved topics yet</p>
                    <p className="mt-1 text-xs text-slate-400">Close this window and use Save to create your first one.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {presenterRows.map(row => (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => openPresenterTopic(row)}
                        className={`w-full rounded-2xl border p-4 text-left transition-all hover:border-violet-300 hover:bg-violet-50/40 ${
                          row.id === currentPresenterId ? 'border-violet-300 bg-violet-50/60 ring-1 ring-violet-100' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <p className="truncate text-sm font-extrabold text-slate-900">{row.title}</p>
                          {row.id === currentPresenterId && <span className="rounded-full bg-violet-100 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-violet-700">Open</span>}
                        </div>
                        <p className="mt-1 text-xs text-slate-400">
                          Updated {new Date(row.updated_at).toLocaleString()}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <JsonImportSheet
        open={showImport}
        onClose={() => setShowImport(false)}
        title="Import Presentation"
        subtitle="Presenter · JSON"
        icon={<LayoutGrid size={20} strokeWidth={2.5} />}
        iconClassName="bg-gradient-to-br from-emerald-600 to-teal-600"
        sampleJson={PRESENTER_SAMPLE_JSON}
        placeholder='{ "presentationTitle": "...", "objectives": [{ "index": 1, "title": "Segment title", "notes": [], "images": [], "videos": [], "embeds": [], "practiceQuestions": [] }] }'
        importLabel="Load"
        mode={importMode}
        onModeChange={setImportMode}
        onImport={text => {
          const imported = parsePresenterJson(text);
          const nextSegments = importMode === 'append' ? [...segments, ...imported.segments] : imported.segments;
          setPresentationTitle(importMode === 'append' ? presentationTitle : imported.presentationTitle);
          setSegments(nextSegments);
          setActiveSegmentId((importMode === 'append' ? imported.segments[0] : nextSegments[0]).id);
          setActiveTab('segments');
          setShowImport(false);
          setSaved(false);
        }}
      />

      <JsonImportSheet
        open={showPracticeImport}
        onClose={() => setShowPracticeImport(false)}
        title="Import Practice Questions"
        subtitle="Practice · JSON"
        icon={<FileJson size={20} strokeWidth={2.5} />}
        iconClassName="bg-gradient-to-br from-emerald-600 to-teal-600"
        sampleJson={QUESTION_IMPORT_SAMPLE}
        placeholder='[{"question": "...", "options": ["A","B","C","D"], "correctAnswer": 0, "explanation": "..."}]'
        importLabel="Import Questions"
        mode={practiceImportMode}
        onModeChange={setPracticeImportMode}
        onImport={text => {
          const imported = parseQuestionsJson(text).map(normalizePracticeQuestion);
          setPracticeQuestions(current =>
            practiceImportMode === 'append' ? [...current, ...imported] : imported,
          );
          markPracticeChanged();
          setShowPracticeImport(false);
          toast.success(`${imported.length} question${imported.length === 1 ? '' : 's'} imported.`);
        }}
      />

      <JsonImportSheet
        open={showResourceImport}
        onClose={() => setShowResourceImport(false)}
        title="Import Resources"
        subtitle="Resource · JSON"
        icon={<FileJson size={20} strokeWidth={2.5} />}
        iconClassName="bg-gradient-to-br from-amber-500 to-amber-600"
        sampleJson={RESOURCE_IMPORT_SAMPLE}
        placeholder='{ "title": "...", "type": "Coursebook", "content": { ... } }'
        importLabel="Stage Resources"
        mode={resourceImportMode}
        onModeChange={setResourceImportMode}
        onImport={text => {
          const imported = parseResourcesJsonText(text);
          setResources(current =>
            resourceImportMode === 'append' ? [...current, ...imported] : imported,
          );
          markResourceChanged();
          setShowResourceImport(false);
          toast.success(`${imported.length} resource${imported.length === 1 ? '' : 's'} imported.`);
        }}
      />

      {simulatingResource && (
        <DemoResourceSimulator
          resource={simulatingResource}
          onClose={() => setSimulatingResource(null)}
          onChange={contentText => {
            setSimulatingResource(prev => (prev ? { ...prev, contentText } : prev));
            setResources(prev =>
              prev.map(r => (r.id === simulatingResource.id ? { ...r, contentText } : r)),
            );
            markResourceChanged();
          }}
        />
      )}
    </div>
  );
};
