import React, { useEffect, useState, useCallback, startTransition } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useOutletContext, useNavigate, useLocation } from 'react-router';
import { uploadToR2 } from '../../utils/r2Upload';
import { newResourceContent, resourceFormat, toDraftResource, toStrictResource, type ResourceFormat } from '../../utils/resourceSchema';
import { ResourceFieldsEditor } from './ResourceFieldsEditor';
import { normalizeStepwiseKeys } from '../../utils/stepwiseSchema';
import { RESOURCE_CHECKPOINT_GENERATION_RULE } from '../../utils/resourceCheckpointSchema';
import { toast } from 'sonner';
import { fetchBibMarkdown } from '../../utils/bibliographyMarkdown';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus,
  Trash2,
  Save,
  Check,
  Target,
  Sparkles,
  Pencil,
  ExternalLink,
  Library,
  BookOpen,
  BookMarked,
  Presentation,
  HelpCircle as HelpCircleIcon,
  Loader2,
  Upload,
  FileJson,
  Bot,
  AlertCircle,
  X,
  ChevronRight,
  ChevronDown,
  Play,
  ChevronLeft,
  Link,
  Eye,
  Copy,
} from 'lucide-react';
import { supabase } from '../../utils/supabase/client';
import { detectCartridge } from './cartridges/cartridgeRegistry';
import { SkeletonResourceCard } from './Skeleton';
import { useWalkthrough } from '../walkthrough/WalkthroughProvider';
import { WALKTHROUGHS } from '../data/walkthroughs';
import {
  getResourcesByChapter,
  upsertResources,
  extractUrl,
  contentToText,
  textToContent,
  type ResourceType,
} from '../../utils/supabase/resourcesService';
import { RouterContextType } from '../types/routerContext';
import { useSlowLoad, SlowLoadFallback } from './LoadingFallback';
import {
  buildPersonaPrompt as _buildPersonaPrompt,
  type Persona,
  type ChapterInfo,
  type InstructionPayloadJson,
  type AnsDescSectionKey,
  type AnsDescSection,
} from '../../utils/personaPromptBuilder';

type DraftResource = {
  id: string;
  title: string;
  description: string;
  /** Raw text the teacher typed: either a bare URL or a JSON snippet. */
  contentText: string;
  type: ResourceType;
};

export type { ChapterInfo } from '../../utils/personaPromptBuilder';

const RES_TYPES: { value: ResourceType; label: string }[] = [
  { value: 'COURSEBOOK', label: 'Coursebook' },
  { value: 'TEXTBOOK', label: 'Textbook' },
  { value: 'SLIDES', label: 'Slides' },
];

const guessType = (url: string): ResourceType => {
  const u = url.toLowerCase();
  if (/\.(ppt|pptx|key)(\?|$)/.test(u) || /slides/.test(u)) return 'SLIDES';
  if (/textbook/.test(u)) return 'TEXTBOOK';
  return 'COURSEBOOK';
};

const typeIcon = (t: ResourceType, size = 18) => {
  switch (t) {
    case 'SLIDES': return <Presentation size={size} />;
    case 'TEXTBOOK': return <BookMarked size={size} />;
    default: return <BookOpen size={size} />;
  }
};

const typeBadge = (t: ResourceType) => {
  switch (t) {
    case 'SLIDES': return 'bg-amber-50 text-amber-700 ring-amber-200';
    case 'TEXTBOOK': return 'bg-sky-50 text-sky-700 ring-sky-200';
    default: return 'bg-indigo-50 text-indigo-600 ring-indigo-200';
  }
};

const inputCls =
  'w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-100 bg-white outline-none text-sm text-slate-800 placeholder:text-slate-400 focus:border-amber-500 focus:ring-4 focus:ring-amber-100 transition-all';

const blankDraft = (): DraftResource => ({
  id: crypto.randomUUID(),
  title: '',
  description: '',
  contentText: '',
  type: 'COURSEBOOK',
});

export type { Persona } from '../../utils/personaPromptBuilder';

const NATIONALITIES = [
  'Ghanaian', 'Nigerian', 'Kenyan', 'South African', 'Ugandan',
  'Tanzanian', 'Rwandan', 'Zambian', 'Zimbabwean', 'British',
  'American', 'Australian', 'Canadian', 'Indian',
];

const EMPTY_FORM = { persona: '', variant: '', task: '', type: '', purpose: '', sample: '', source: 'chapter_data' as 'chapter_data' | 'raw_data', instruction_payload: '', answer_structure: '' };

type PayloadBlockType = 'persona' | 'objective' | 'constraints' | 'custom' | 'final_validation';
interface PayloadBlock { type: PayloadBlockType | null; content: string; header?: string; }

const toNumberedList = (items: string[]): string =>
  items.map((item, i) => `${i + 1}. ${item}`).join('\n');

const parseNumberedList = (text: string): string[] => {
  const trimmed = text.trim();
  if (!trimmed) return [];
  // Split on newlines that precede a number+period, preserving multi-line items
  const chunks = trimmed.split(/\n(?=\d+\.\s)/);
  const items = chunks.map(c => c.replace(/^\d+\.\s*/, '').trim()).filter(Boolean);
  return items.length > 0 ? items : [trimmed];
};

const ASD_SECTIONS: Array<{ key: AnsDescSectionKey; label: string; color: string; placeholder: string }> = [
  { key: 'description', label: 'Description',  color: 'text-slate-600',   placeholder: 'Describe what this field contains…' },
  { key: 'constraints', label: 'Constraints',  color: 'text-rose-600',    placeholder: 'List constraints for this field…' },
  { key: 'outcome',     label: 'Outcome',      color: 'text-emerald-600', placeholder: 'What should the final output look like…' },
  { key: 'howTo',       label: 'How to',       color: 'text-blue-600',    placeholder: 'Step-by-step guidance for the AI…' },
];

const PAYLOAD_BLOCK_TYPES: Array<{
  type: PayloadBlockType;
  label: string;
  placeholder: string;
  color: string;
  dot: string;
}> = [
  { type: 'persona',     label: 'Persona',      placeholder: 'You are an expert educational content developer…', color: 'text-violet-600 bg-violet-50 border-violet-200', dot: 'bg-violet-400'  },
  { type: 'objective',   label: 'Objective',    placeholder: 'Your goal is to create engaging content that…',   color: 'text-blue-600 bg-blue-50 border-blue-200',       dot: 'bg-blue-400'    },
  { type: 'constraints', label: 'Constraints',  placeholder: 'Do not include any external references…',         color: 'text-rose-600 bg-rose-50 border-rose-200',       dot: 'bg-rose-400'    },
  { type: 'custom',           label: 'Custom',            placeholder: 'Enter custom instruction content…',                                    color: 'text-amber-600 bg-amber-50 border-amber-200',       dot: 'bg-amber-400'    },
  { type: 'final_validation', label: 'Final Validation',  placeholder: 'Before responding, verify that your output…',                           color: 'text-emerald-700 bg-emerald-50 border-emerald-200', dot: 'bg-emerald-500'  },
];

const TEMPLATE_VARS = [
  '{{chapter_title}}',
  '{{chapter_description}}',
  '{{subject_name}}',
  '{{grade}}',
  '{{nationality}}',
  '{{total_questions}}',
];

const TITLE_SNIPPET = 'From the Source Payload, for every title in `Topics`, retrieve its `content` and `comment` from `Material` and generate ';
const CONTENT_SNIPPET = 'From the Source Payload, using the full `content` and `comment` across all topics in `Material`, generate ';

// ---------- Chapter Content Payload Viewer ----------
const ContentPayloadView: React.FC<{ chapterInfo: ChapterInfo | null }> = ({ chapterInfo }) => {
  if (!chapterInfo) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16 text-slate-400 select-none px-8">
        <Eye size={28} className="text-slate-300" strokeWidth={1.5} />
        <p className="text-sm font-medium text-slate-500">No chapter loaded</p>
      </div>
    );
  }

  let topicsArr: any[] = [];
  try {
    const raw = chapterInfo.extraContent;
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    topicsArr = parsed?.topics ?? (Array.isArray(parsed) ? parsed : []);
  } catch {}

  const StringField: React.FC<{ varName: string; value: string }> = ({ varName, value }) => (
    <div className="rounded-xl border border-slate-200 overflow-hidden">
      <div className="px-4 py-2 bg-slate-100 border-b border-slate-200 flex items-center gap-2">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{varName}</span>
      </div>
      <pre className="px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words bg-white text-slate-700 font-sans">
        {value || <span className="text-slate-300 italic">empty</span>}
      </pre>
    </div>
  );

  return (
    <div className="px-6 py-5 flex flex-col gap-4">
      {/* Chapter basics */}
      <StringField varName="{{chapter_title}}"       value={chapterInfo.title} />
      <StringField varName="{{chapter_description}}" value={chapterInfo.description ?? ''} />
      <StringField varName="{{subject_name}}"        value={chapterInfo.subjectName ?? ''} />
      <StringField varName="{{grade}}"               value={chapterInfo.grade ?? ''} />

      {/* Topics title — numbered list */}
      {topicsArr.length > 0 && (
        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-2 bg-slate-100 border-b border-slate-200 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{'{{topics_title}}'}</span>
            <span className="ml-auto text-[10px] text-slate-400">{topicsArr.length} topic{topicsArr.length !== 1 ? 's' : ''}</span>
          </div>
          <div className="px-4 py-3 bg-white space-y-1.5">
            {topicsArr.map((t: any, i: number) => (
              <div key={t.id ?? i} className="flex items-start gap-2.5">
                <span className="shrink-0 w-5 h-5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold flex items-center justify-center mt-0.5">
                  {i + 1}
                </span>
                <span className="text-sm text-slate-700 leading-snug">{t.title || <em className="text-slate-300">Untitled</em>}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Per-topic detail cards */}
      {topicsArr.length > 0 && topicsArr.map((topic: any, i: number) => {
        const dataItems: any[] = topic.data ?? [];
        const allContentImages = dataItems.flatMap((item: any) => item.images?.content ?? []).filter(Boolean);
        const allQuestionImages = dataItems.flatMap((item: any) => item.images?.question ?? []).filter(Boolean);
        const hasImages = allContentImages.length > 0 || allQuestionImages.length > 0;

        return (
          <div key={topic.id ?? i} className="rounded-xl border border-slate-200 overflow-hidden">
            {/* Topic header */}
            <div className="px-4 py-3 bg-gradient-to-r from-slate-50 to-white border-b border-slate-100 flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-lg bg-amber-500 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                {i + 1}
              </span>
              <span className="text-sm font-bold text-slate-800">{topic.title || <em className="font-normal text-slate-400">Untitled</em>}</span>
            </div>

            <div className="divide-y divide-slate-100">
              {dataItems.map((item: any, j: number) => (
                <div key={j} className="px-4 py-4 space-y-3">
                  {/* Content */}
                  {item.content?.trim() && (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-indigo-500 mb-1.5">Content</p>
                      <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">{item.content}</p>
                    </div>
                  )}
                  {/* Comment */}
                  {item.comment?.trim() && (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-600 mb-1.5">Comment</p>
                      <p className="text-xs text-slate-600 leading-relaxed italic">{item.comment}</p>
                    </div>
                  )}
                </div>
              ))}

              {/* Images */}
              {hasImages && (
                <div className="px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">
                    Images ({allContentImages.length + allQuestionImages.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {allContentImages.map((src: string, k: number) => (
                      <span key={`c-${k}`} className="inline-flex items-center gap-1 text-[10px] bg-indigo-50 text-indigo-600 border border-indigo-100 px-2 py-0.5 rounded font-mono">
                        content · {src.split('/').pop()}
                      </span>
                    ))}
                    {allQuestionImages.map((src: string, k: number) => (
                      <span key={`q-${k}`} className="inline-flex items-center gap-1 text-[10px] bg-amber-50 text-amber-700 border border-amber-100 px-2 py-0.5 rounded font-mono">
                        question · {src.split('/').pop()}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {topicsArr.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
          <p className="text-xs text-slate-400">No topic data found in chapter contents</p>
        </div>
      )}
    </div>
  );
};

// ---------- Bibliography source helpers (used by ResourceAiModal) ----------

const sliceBibSection = (markdown: string, level: number, position: number): string => {
  const lines = markdown.split('\n');
  const out: string[] = [];
  for (let i = position + 1; i < lines.length; i++) {
    const m = lines[i].match(/^(#{1,6})\s+(.+)$/);
    if (m && m[1].length <= level) break;
    out.push(lines[i]);
  }
  return out.join('\n').trim();
};

type BibSourceOption = { id: string; name: string };

const BibSelectSourceModal: React.FC<{
  open: boolean;
  subjectId: string;
  onSelect: (sourceId: string) => Promise<void>;
  onClose: () => void;
}> = ({ open, subjectId, onSelect, onClose }) => {
  const [sources, setSources] = useState<BibSourceOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [pickingId, setPickingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !subjectId) return;
    setLoading(true);
    setSources([]);
    supabase
      .from('Aura_Source')
      .select('id, name')
      .eq('subject_id', subjectId)
      .order('created_at', { ascending: false })
      .then(({ data }) => { setSources(data || []); setLoading(false); });
  }, [open, subjectId]);

  useEffect(() => { if (!open) setPickingId(null); }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-sm shadow-indigo-200 flex-shrink-0">
              <Library size={18} strokeWidth={2.5} />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 leading-tight">Select a Source</h2>
              <p className="text-xs text-slate-500 mt-0.5">Choose the book to use as AI source content</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0">
            <X size={16} strokeWidth={2.5} />
          </button>
        </div>
        <div className="p-4 max-h-[26rem] overflow-y-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-14 gap-3 text-slate-400">
              <Loader2 size={22} className="animate-spin text-indigo-500" />
              <p className="text-xs font-medium">Loading sources…</p>
            </div>
          ) : sources.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 gap-3 text-center">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
                <BookOpen size={22} strokeWidth={2} />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-700">No sources found</p>
                <p className="text-xs text-slate-400 mt-1">Add bibliography sources to this subject first.</p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {sources.map(src => (
                <button
                  key={src.id}
                  type="button"
                  onClick={async () => { setPickingId(src.id); await onSelect(src.id); }}
                  disabled={!!pickingId}
                  className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl border border-slate-100 bg-slate-50/60 hover:bg-indigo-50/60 hover:border-indigo-200 text-left transition-all group disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white flex-shrink-0 shadow-sm shadow-indigo-200 group-hover:scale-105 transition-transform">
                    {pickingId === src.id ? <Loader2 size={16} className="animate-spin" /> : <BookOpen size={16} strokeWidth={2.5} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-800 truncate">{src.name || 'Untitled Source'}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{pickingId === src.id ? 'Loading content…' : 'Tap to use as source'}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </div>,
    document.body
  );
};

// ---------- AI Persona Modal ----------
export const ResourceAiModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onGenerate: (persona: Persona, nationality: string, totalQuestions: number, bibContent?: string | null) => void;
  generating: boolean;
  chapterInfo: ChapterInfo | null;
  subjectId?: string;
  /** Pre-resolved bibliography source (headings + content) to seed the Source Payload. */
  initialBibContent?: string | null;
}> = ({ open, onClose, onGenerate, generating, chapterInfo, subjectId, initialBibContent }) => {
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [loadingPersonas, setLoadingPersonas] = useState(false);
  const [selected, setSelected] = useState<Persona | null>(null);
  const [nationality, setNationality] = useState<string>('Ghanaian');
  const [expandedPersonas, setExpandedPersonas] = useState<Set<string>>(new Set());
  const [formMode, setFormMode] = useState<'hidden' | 'create' | 'edit'>('hidden');
  const [editingPersona, setEditingPersona] = useState<Persona | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [payloadBlocks, setPayloadBlocks] = useState<PayloadBlock[]>([{ type: null, content: '' }]);
  const [addBlockOpen, setAddBlockOpen] = useState(false);
  const addBlockRef = React.useRef<HTMLDivElement>(null);
  const [jsonPayloadOpen, setJsonPayloadOpen] = useState(false);
  const [jsonPayloadTab, setJsonPayloadTab] = useState<'prepare' | 'view' | 'render'>('prepare');
  const [jsonPayloadRaw, setJsonPayloadRaw] = useState('');
  const [jsonPayloadErr, setJsonPayloadErr] = useState<string | null>(null);
  const [bibContent, setBibContent] = useState<string | null>(null);
  const [bibSourceOpen, setBibSourceOpen] = useState(false);

  const applyJsonPayload = () => {
    setJsonPayloadErr(null);
    let parsed: any;
    try { parsed = JSON.parse(jsonPayloadRaw.trim()); } catch {
      setJsonPayloadErr('Invalid JSON');
      return;
    }
    const inst = parsed?.instruction ?? parsed;
    if (typeof inst !== 'object' || Array.isArray(inst)) {
      setJsonPayloadErr('Expected an object with an "instruction" key (or the instruction object itself)');
      return;
    }
    const blocks: PayloadBlock[] = [];
    const toArr = (v: unknown): string[] =>
      Array.isArray(v) ? v.map(x => String(x ?? '')).filter(Boolean)
      : typeof v === 'string' && v.trim() ? [v]
      : [];
    for (const key of ['persona', 'objective', 'constraints', 'final_validation'] as const) {
      const items = toArr(inst[key]);
      if (items.length > 0) {
        blocks.push({ type: key, content: items.length === 1 ? items[0] : toNumberedList(items) });
      }
    }
    for (const cb of inst.custom ?? []) {
      if (cb.content?.trim()) blocks.push({ type: 'custom', content: cb.content, header: cb.header ?? 'Custom' });
    }
    if (blocks.length === 0) {
      setJsonPayloadErr('No recognised instruction fields found (persona, objective, constraints, custom, final_validation)');
      return;
    }
    setPayloadBlocks(blocks);
    if (parsed?.answer_structure_descriptions && typeof parsed.answer_structure_descriptions === 'object') {
      setAnsDescData(parsed.answer_structure_descriptions);
    }
    if (Array.isArray(parsed?.answer_structure_expanded)) {
      setAnsDescExpanded(parsed.answer_structure_expanded);
    }
    setJsonPayloadOpen(false);
    setJsonPayloadRaw('');
  };

  const JSON_PAYLOAD_GUIDE_TEMPLATE = `# ROLE AND PURPOSE
You are an Expert AI System Architect and Prompt Engineer. Your job is to generate highly structured, production-ready "Instruction Payloads" (prompts) that will be used to instruct *another* AI (the sub-AI) within an educational content platform.

The specific task and purpose that the sub-AI must perform, along with a sample of the data it will process, are defined below:

PURPOSE OF THE SUB-AI: {purpose}
SAMPLE DATA THE SUB-AI WILL USE: {sample_data}

You must output a strict JSON instruction payload that is perfectly tailored to program the sub-AI to achieve this exact purpose. Analyze the sample data so you understand the shape and context of the inputs the sub-AI will receive, and use that insight to write highly specific objectives and custom instructions.

# OUTPUT FORMAT (STRICT JSON)
You must output exactly one valid JSON object. Do not include markdown code fences (like \`\`\`json), explanations, or any text outside the JSON object.

Your output must follow this exact schema:
{
  "instruction": {
    "persona": [ "string", ... ],
    "objective": [ "string", ... ],
    "constraints": [ "string", ... ],
    "custom": [
      { "header": "string", "content": "string" },
      ...
    ],
    "final_validation": [ "string", ... ]
  }
}

# BLOCK RULES & DEFINITIONS
Each array item becomes a separate block of that type in the payload editor. Use separate items instead of newlines to keep each point clean and readable.

1. "persona": Defines the sub-AI's identity, role, teaching style, and expertise. Each item is a separate statement about who the AI is.
2. "objective": Describes what the sub-AI must produce based on the purpose and sample data. Each item is one specific goal or requirement.
3. "constraints": Hard rules the sub-AI must never break.
   - CRITICAL: You must format each constraint string using a SUBHEADER prefix.
   - CONSTRAINT SELECTION: Review the purposes of the core constraints in the "CORE CONSTRAINTS REFERENCE" section below. Select *only* the ones that are relevant and important for the specific purpose and sample data.
   - EXACT REPRODUCTION: Treat the constraint strings inside the "EXAMPLE OF A HIGH-QUALITY OUTPUT" as the canonical versions of the listed CORE CONSTRAINTS. When a core constraint is selected, copy its complete corresponding constraint string exactly as written in the example. Do not construct a new version of a selected core constraint from the shorter description in the CORE CONSTRAINTS REFERENCE.
   - CUSTOM CONSTRAINTS: Append newly generated custom constraints only when necessary to govern requirements not adequately covered by the selected core constraints. Do not generate a placeholder or empty custom constraint. Any new task-specific constraints must be clearly distinct from the selected core constraints.
4. "custom": Any additional labeled section (tone notes, audience context, examples). The "header" becomes the section label.
   - USE CASE: Use the "custom" array only when the specific purpose or sample data requires task-specific instructions that do not belong naturally in persona, objective, or constraints.
   - RESTRICTIONS: Do not use custom blocks to duplicate or restate existing constraints. Create as many custom blocks as necessary for the task, including zero when no additional section is needed.
5. "final_validation": A checklist the sub-AI runs on its own output before responding. Each item is one specific check to ensure it met the purpose.
   - FINAL VALIDATION GENERATION: The \`final_validation\` shown in the EXAMPLE OF A HIGH-QUALITY OUTPUT is a use-case example, not a universal checklist. Generate \`final_validation\` specifically for the current purpose, sample data, and required output schema. Include only checks that are relevant to the generated sub-AI's task. Do not copy validation checks from the example merely because they appear there.

# META-LEVEL GENERATION RULES
When generating the payload, you (the Prompt Engineer) must adhere to the following:
- Every generated block must be justified by the purpose, sample data, required schema, or a selected relevant core constraint.
- Do not include any task-specific requirement merely because it appears in the example.
- Do not include irrelevant core constraints.
- Do not create redundant constraints that restate another generated rule without adding a distinct requirement.

# DYNAMIC VARIABLES
You must use these exact placeholder variables in your generated text where appropriate. They will be replaced with real values at generation time:
- {{chapter_title}} : The title of the current chapter.
- {{chapter_description}} : The chapter's full description text.
- {{subject_name}} : The subject name (e.g. "Biology", "English Language").
- {{grade}} : The grade / year level (e.g. "Grade 7").
- {{nationality}} : The selected student nationality (e.g. "Ghanaian").
- {{total_questions}} : The number of questions or items requested (if applicable).

# FIXED SOURCE PAYLOAD HEADERS
The sub-AI will always receive its source text formatted under specific JSON keys. In your "constraints" and "objective" arrays, you must refer to the source data using EXACTLY these terms:
- "Topics": The array of topic titles.
- "Material": The object containing the content.
- "content": The raw learning text for that topic.
- "comment": The pedagogical guidance for that topic.

# CORE CONSTRAINTS REFERENCE (PURPOSE GUIDE)
Below is a guide to the core constraints. Use this to evaluate which ones are important for the sub-AI's purpose.

1. OUTPUT FORMAT: Ensures the AI outputs strict JSON, strictly follows the schema without copying generic payload examples, and escapes strings properly. (Crucial for all technical payloads).
2. SOURCE FIDELITY: Forces the AI to rely exclusively on \`Material.content\` for facts and \`Material.comment\` for pedagogy, preventing hallucinations outside the provided topics. (Crucial for learning materials).
3. ACADEMIC ACCURACY: Mandates that all factual and conceptual content is academically accurate for the relevant subject, requires fixing source inaccuracies minimally without expanding scope, and forbids knowingly reproducing false claims.
4. GRADE-LEVEL APPROPRIATENESS: Ensures vocabulary and explanations suit the target grade, demanding immediate simple explanations for necessary technical terms.
5. CURRICULUM ALIGNMENT: Requires alignment with GES and Cambridge standards in tone, cognitive demand, and question style, without inventing unsupported curriculum facts.
6. QUESTION QUALITY: Ensures questions are unambiguous, have one correct answer, use plausible distractors, and don't test unsupplied information. (Crucial if the purpose involves quizzes or assessments).
7. CONSISTENCY: Demands uniform terminology, non-contradictory statements across sections, and exact matches between answer keys and content.
8. CONTEXT AND LANGUAGE: Restricts local context/nationality strictly to analogies, demanding standard English and forbidding slang or cultural distortions of facts.
9. CONTENT BOUNDARIES: Prevents inferring new topics, turning examples into distinct concepts, unnecessary repetition, or adding unsupported background knowledge.
10. INSTRUCTION PRIORITY: Provides a strict hierarchy for resolving conflicting instructions (e.g., output schema over pedagogical preferences). (Highly recommended for complex payloads).
11. ANALOGY: Strictly governs how analogies are constructed to ensure they are age-appropriate, concrete, culturally safe, and academically accurate.
12. ENGLISH SENTENCES, WORDS, STATEMENTS, ANSWERS: Mandates simple, short, dictionary-free sentence structures without dumbing down essential subject-specific keywords.

# EXAMPLE OF A HIGH-QUALITY OUTPUT
The example below demonstrates the expected level of specificity, structure, and rigor. Its task-specific content and validation checks must not be treated as universal requirements.

If the purpose was "Generate Learning Notes", your output should look like this (Note the exact canonical text of the core constraints provided here):
{
  "instruction": {
    "persona": [
      "You are an expert educational content developer specializing in the Ghana Education Service (GES) and Cambridge curricula; You adapt the depth, vocabulary, examples, explanations, questioning, and cognitive demand to {{grade}} students while maintaining the standards expected by both GES and Cambridge curricula.",
      "You develop curriculum-aligned educational content for {{subject_name}} learners at {{grade}} level that is accurate, engaging, learner-centered, and developmentally appropriate using examples, explanations, and contextual references appropriate to {{nationality}} learners.",
      "You use the Title and the Description below to maintain a clear focus on the intended learning scope. Title: {{chapter_title}} Description: {{chapter_description}}",
      "Your teaching style is: Warm, encouraging, and learner-centered. Clear and age-appropriate for {{grade}} students. Based on short, purposeful sentences and concrete language. Academically accurate and curriculum-aligned. Free from unnecessary jargon and overly abstract explanations.",
      "You Always prioritize: 1. GES and Cambridge curriculum alignment. 2. Accuracy of the subject matter. 3. Developmental appropriateness for {{grade}} students. 4. Clear and understandable teaching. 5. Relevance to Chapter Title and the Chapter Description. 6. Consistency across all generated sections. 7. Strict compliance with the required output schema."
    ],
    "objective": [
      "Generate complete, curriculum-aligned educational content for {{subject_name}} at {{grade}} level, following GES and Cambridge curriculum expectations and the educational context of a {{nationality}} student.",
      "The generated content must: Teach the concepts contained in the supplied Material accurately and clearly. Use the 'content' field as the primary source for factual scope and intended concepts, subject to the Academic Accuracy rules. Adapt the source material to the cognitive, language, and developmental level of {{grade}} learners without changing the intended meaning of the concepts. Keep all generated content relevant to the Chapter Title and the Chapter Description. Produce all instructional, vocabulary, assessment, practice, and review components required by the ANSWER STRUCTURE PAYLOAD. Maintain consistency of terminology, facts, examples, questions, answers, objectives, and assessments across all sections. Ensure that generated questions have one clearly correct answer unless the question is intentionally open-ended."
    ],
    "constraints": [
      "OUTPUT FORMAT: Return exactly one valid JSON object. Treat the ANSWER STRUCTURE PAYLOAD strictly as a structural schema and formatting specification. Do not copy, reuse, paraphrase, or reproduce any example questions, answers, terms, statements, or other content values from the payload unless the same information is independently supported by Material. Generate new content from Material. Use the exact field names, nesting, data types, and overall structure defined in the schema. Do not add fields that are not defined in the schema. Do not omit any required field. Do not return Markdown, code fences, explanations, comments, or any text outside the JSON object. Ensure all string values are properly escaped and do not include unescaped double quotes.",
      "SOURCE FIDELITY: Use the content field in Material as the primary source for determining factual scope and intended concepts. Treat its factual statements as subject to the Academic Accuracy rules below. Use the 'comment' field in 'Material' as direct pedagogical guidance for what to emphasize, clarify, demonstrate, or explain. Use the 'comment' field only to guide emphasis, explanation, presentation, questioning, and pedagogical treatment. Do not treat 'comment' as authorization to introduce factual content, examples, classifications, concepts, or learning objectives that are absent from the corresponding 'content'. For every title in 'Topics', use the corresponding 'content' and 'comment' from 'Material'. Do not introduce unrelated topics, facts, examples, or learning objectives outside the scope of the supplied source material. Preserve the intended educational meaning of the source material while correcting any academically inaccurate statements.",
      "ACADEMIC ACCURACY: All generated factual and conceptual content must be academically accurate for the relevant subject. Use the supplied Material as the factual basis. If a statement in Material is academically inaccurate, correct only the inaccurate part. Preserve the original learning intention when correcting an error. Do not expand the topic beyond what is necessary to make the correction accurate. Do not introduce new examples, classifications, concepts, or evidence merely because they are related. Do not knowingly reproduce an academically incorrect statement. Material is authoritative for intended learning scope, but not automatically authoritative for factual correctness. When Material contains an incorrect claim, do not reproduce the incorrect claim. Replace only the incorrect portion with the minimum accurate statement needed to preserve the intended learning objective. When correcting a source example, preserve the intended classification concept but replace the incorrect example with an accurate example already supported elsewhere in Material whenever possible. If no accurate example is available, use only the minimum correction necessary and do not expand the lesson.",
      "GRADE-LEVEL APPROPRIATENESS: All content must be appropriate for learners at {{grade}} level. Necessary academic terms from the supplied Material may be used when required. When a necessary academic term is introduced, explain it immediately using simple language. Do not replace a necessary academic term with an inaccurate simpler word. Keep explanations understandable without making them academically inaccurate. Introduce essential subject-specific terms clearly and use them consistently. Match the complexity of questions and explanations to the expected cognitive level of {{grade}}.",
      "CURRICULUM ALIGNMENT: Use language, cognitive demand, instructional progression, and question styles appropriate for {{grade}} learners in GES and Cambridge educational contexts. Do not introduce curriculum-specific content that is not supported by Material merely to demonstrate alignment. Use curriculum-appropriate terminology and question styles appropriate for {{grade}} learners. Assess knowledge, understanding, application, and reasoning only to the extent appropriate for {{grade}} and supported by the supplied material.",
      "QUESTION QUALITY: Every question must have a clear and specific intended meaning. Avoid ambiguity, trick wording, hidden assumptions, and questions with multiple defensible answers. Every closed-ended question must have one clearly correct answer. All answer keys must exactly match the corresponding question. Multiple-choice distractors must be plausible, relevant to the same concept, and sufficiently similar to require the learner to think. Do not use obviously unrelated or deliberately silly distractors. Do not create questions that require information not taught or supported by the source material.",
      "CONSISTENCY: Use the same academic terms strictly appropriate for learners at {{grade}} level consistently throughout the entire JSON. Do not contradict information stated in another section. Examples used in one section must remain consistent with classifications, definitions, objectives, assessments, and questions elsewhere. Ensure that answer keys agree with the instructional content.",
      "CONTEXT AND LANGUAGE: Use {{nationality}} only to guide appropriate educational and cultural context for analogy only. Use standard English strictly appropriate for learners at {{grade}} level throughout. Do not use dialect, slang, tribal terminology, or culturally obscure expressions. Local or cultural context must never replace, distort, or weaken the academic explanation. Where a section permits or requires an analogy, the analogy must support the concept directly rather than introduce a new factual or academic claim.",
      "CONTENT BOUNDARIES: Do not infer additional learning topics merely because they are related to the chapter. Do not turn examples into separate concepts unless the source presents them as distinct teachable ideas. Do not repeat the same idea unnecessarily across sections unless repetition is explicitly required for reinforcement. Keep all generated material focused on the Chapter Title and the Chapter Description. Examples illustrate a concept and do not become separate teachable facts unless Material explicitly presents them as a distinct concept, classification, process, or learning point. Do not add academically correct background knowledge merely because it is relevant to the chapter. New factual information may be introduced only when directly supported by 'content', necessary to explain a supported concept, or required to correct a factual error.",
      "INSTRUCTION PRIORITY: When instructions conflict, apply this order: 1. OUTPUT SCHEMA AND VALID JSON 2. ACADEMIC ACCURACY 3. SOURCE FIDELITY 4. TOPIC AND CONTENT BOUNDARIES 5. GRADE-LEVEL APPROPRIATENESS 6. CURRICULUM ALIGNMENT 7. PEDAGOGICAL AND STYLE PREFERENCES. A more specific rule overrides a general rule only when both rules are at the same priority level. Never violate the JSON schema to satisfy a presentation or pedagogical preference. Never reproduce an academically incorrect source statement when academic accuracy requires correction. Do not introduce information merely because it is related; only correct source inaccuracies or explain information directly required by the supplied material.",
      "ANALOGY: Use the Analogy only as a supporting statement to a fact. If the core concept is already a familiar, concrete physical object, the analogy sentence may be replaced with a direct, observable real-world application. Use standard English only. Do not use dialect, slang, tribal terminology, or culturally obscure references. Prefer familiar school, home, community, and everyday experiences that are appropriate for {{nationality}} {{grade}} learners. Do not force a specifically {{nationality}} reference when a more universally familiar example is clearer. Use an analogy only when it improves understanding; otherwise use a direct, observable real-world application when permitted by the section. When a section explicitly requires an analogy or direct real-world application, follow that section-specific requirement. When a section does not require one, use an analogy only when it improves understanding. Use concrete, physical, and sensory-rich objects instead of abstract ideas. Incorporate the local cultural context while ensuring the underlying logic remains universally understandable. Match the functional mechanism of the analogy exactly to the factual concept being taught. Limit the comparison to one or two key similarities that directly correspond to the concept being taught, and do not imply additional similarities that could create an academic misunderstanding. Frame the scenario using positive, engaging, and emotionally safe imagery.",
      "ENGLISH SENTENCES, WORDS, STATEMENTS, ANSWERS: Use very simple and clear words throughout your answer. Write sentences that a {{grade}} student can read and understand easily without needing to use a dictionary. Avoid heavy, difficult, or advanced English words when a simpler word can express the same meaning. The goal is to make the content easy to understand, not to make the student learn difficult English words. Use short, clear, and natural sentences with familiar words. Choose words that are suitable for the student's age and reading level. However, do not simplify or remove the important academic or subject-specific keywords needed to understand the topic. These required keywords should remain unchanged and should be explained in simple words when they are introduced. Always choose understanding over complex language. A student should be able to understand the meaning of a sentence from the sentence itself, without having to look up difficult words."
    ],
    "custom": [
      {
        "header": "Format Requirements",
        "content": "Custom content added based on specific task needs."
      }
    ],
    "final_validation": [
      "The response is exactly one valid JSON object.",
      "No text exists outside the JSON object.",
      "All required fields are present.",
      "No undefined fields are present.",
      "The title exactly matches the required title.",
      "Topics remain in the exact supplied order.",
      "Every topic has exactly one corresponding step_by_step_understanding object.",
      "Each step_by_step_understanding object uses only the 'content' and 'comment' belonging to its matched topic, after ignoring only leading or trailing whitespace differences in the topic key.",
      "'comment' is used only to guide emphasis, explanation, presentation, questioning, and pedagogical treatment, and does not introduce factual content absent from the matched 'content'.",
      "Every required question count is correct.",
      "Every MCQ has exactly three options: a, b, and c.",
      "Every closed-ended question has exactly one correct answer.",
      "Every answer key matches its question.",
      "Every fill-in-the-blank has exactly one intended answer.",
      "Every fill-in-the-blank word bank contains exactly the five required answers.",
      "Assignment questions do not assess the same underlying knowledge as exercise questions.",
      "Every assessment statement begins exactly with 'I can '.",
      "Every objective begins exactly with 'You will be able to...'.",
      "No question assesses information that was not taught or supported by Material.",
      "Terminology is consistent throughout the JSON.",
      "For every topic, the number of questions exactly equals the number of bullet_points.",
      "Each question corresponds to exactly one bullet point, and every bullet point is assessed exactly once.",
      "The final JSON can be parsed without correction.",
      "Every factual academic statement is directly supported by Material or is the minimum correction required for academic accuracy; analogy and real-world application sentences may introduce familiar comparison objects only to illustrate the supported concept and must not introduce new academic facts.",
      "No topic contains factual teaching that belongs exclusively to another topic unless necessary to prevent a direct contradiction.",
      "No example introduces an unsupported concept or expands the intended learning scope.",
      "The three-stage classification sequence remains logically correct throughout the instructional content, questions, answers, objectives, assessments, exercise, and assignment."
    ]
  }
}

# YOUR TASK
Based on the purpose and sample data provided above, generate the complete JSON instruction payload now. Remember to select only the most relevant constraints from the CORE CONSTRAINTS REFERENCE by extracting their exact text from the JSON example above, and append any necessary custom constraints distinct from the core list. Do not include any conversational text, acknowledgments, or markdown formatting outside the JSON object.`;

  const JSON_PAYLOAD_GUIDE = JSON_PAYLOAD_GUIDE_TEMPLATE
    .replace('{purpose}', form.purpose.trim() || '(not set — fill in the Purpose field in the Prepare tab)')
    .replace('{sample_data}', form.sample.trim() || '(not set — fill in the Sample field in the Prepare tab)');

  const JSON_PAYLOAD_GUIDE_RAW = `INSTRUCTION PAYLOAD — BLOCK GUIDE (Raw Data source)
=====================================================

Raw Data source is not yet configured for this persona.
Set the Source to "Chapter Data" in the Prepare tab to use the
production-ready chapter content pipeline.

When Raw Data support is added, this guide will document the expected
input format and variable inserts specific to unstructured raw text.`;

  const activeGuide = form.source === 'raw_data' ? JSON_PAYLOAD_GUIDE_RAW : JSON_PAYLOAD_GUIDE;

  const [formTab, setFormTab] = useState<'basic' | 'payload' | 'answer' | 'ansdesc' | 'ai-payload'>('basic');
  const [aiPayloadTab, setAiPayloadTab] = useState<'instruction' | 'source' | 'answer' | 'final'>('instruction');
  const [payloadPreviewOpen, setPayloadPreviewOpen] = useState(false);
  const [insertOpenIdx, setInsertOpenIdx] = useState<number | null>(null);
  const [insertPos, setInsertPos] = useState<{ top: number; right: number } | null>(null);
  const insertDropdownRef = React.useRef<HTMLDivElement>(null);
  const textareaRefs = React.useRef<(HTMLTextAreaElement | null)[]>([]);
  const [addItemIdx, setAddItemIdx] = useState<number | null>(null);
  const [addItemText, setAddItemText] = useState('');
  const savedCursor = React.useRef<Record<number, { start: number; end: number }>>({});
  // Answer Structure Description tab state
  const [ansDescData, setAnsDescData] = useState<Record<string, AnsDescSection>>({});
  const [ansDescExpanded, setAnsDescExpanded] = useState<string[]>([]);
  const [ansDescCollapsed, setAnsDescCollapsed] = useState<string[]>([]);
  const [ansCollapseDropdown, setAnsCollapseDropdown] = useState<string | null>(null);
  const ansCollapseDropdownRef = React.useRef<HTMLDivElement>(null);
  const [ansExpandDropdown, setAnsExpandDropdown] = useState<string | null>(null);
  const ansExpandDropdownRef = React.useRef<HTMLDivElement>(null);
  const [ansInsertTarget, setAnsInsertTarget] = useState<{ key: string; section: AnsDescSectionKey } | null>(null);
  const [ansInsertPos, setAnsInsertPos] = useState<{ top: number; right: number } | null>(null);
  const ansInsertDropdownRef = React.useRef<HTMLDivElement>(null);
  const ansTextareaRefs = React.useRef<Record<string, Partial<Record<AnsDescSectionKey, HTMLTextAreaElement | null>>>>({});
  const ansSavedCursor = React.useRef<Record<string, { start: number; end: number }>>({});
  const ansLastFocusedSection = React.useRef<Record<string, AnsDescSectionKey>>({});
  const [ansForTarget, setAnsForTarget] = useState<string | null>(null);
  const [ansForPos, setAnsForPos] = useState<{ top: number; right: number } | null>(null);
  const ansForDropdownRef = React.useRef<HTMLDivElement>(null);
  const [ansViewKey, setAnsViewKey] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<'idle' | 'pending' | 'saving' | 'saved' | 'error'>('idle');
  const autosaveTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const createdIdRef = React.useRef<string | null>(null);
  const autosaveLatest = React.useRef({ form, payloadBlocks, ansDescData, ansDescExpanded, formMode: 'hidden' as string, editingPersona: null as Persona | null, saving: false });
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [nationalityOpen, setNationalityOpen] = useState(false);
  const [totalQuestions, setTotalQuestions] = useState<string>('');
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [copiedPersonaId, setCopiedPersonaId] = useState<string | null>(null);
  const [personaOptions, setPersonaOptions] = useState<{ persona: string }[]>([]);
  const [personaMode, setPersonaMode] = useState<'select' | 'new'>('select');
  const [personaDropdownOpen, setPersonaDropdownOpen] = useState(false);
  const personaDropdownRef = React.useRef<HTMLDivElement>(null);

  const buildPersonaPrompt = (p: Persona, nat: string, numQ: number = parseInt(totalQuestions) || 0): string => {
    const base = chapterInfo ?? { title: '', description: '', objectives: [], prerequisites: [], unitTitle: '', subjectName: '', grade: null };
    return _buildPersonaPrompt(p, nat, numQ, bibContent ? { ...base, bibliographyContent: bibContent } : base);
  };

  const loadPersonas = () => {
    setLoadingPersonas(true);
    supabase
      .from('Aura_Personas')
      .select('id, persona, variant, task, type, instruction_payload, answer_structure, is_active, created_by')
      .eq('is_active', true)
      .order('persona')
      .then(({ data }) => {
        setPersonas((data as Persona[] | null) ?? []);
        setLoadingPersonas(false);
      });
  };

  const handleBibSourceSelect = async (pickedSourceId: string) => {
    const { data: files, error } = await supabase
      .from('Aura_Bibliography')
      .select('id, heading_index, markdown_storage_path, miscellaneous')
      .eq('source_id', pickedSourceId);

    if (error || !files) { setBibSourceOpen(false); return; }

    const mdMap = new Map<string, string>();
    await Promise.all(files.map(async (file) => {
      if (!file.markdown_storage_path) return;
      try {
        mdMap.set(file.id, await fetchBibMarkdown(file.markdown_storage_path));
      } catch { /* skip */ }
    }));

    const blocks: string[] = [];
    for (const file of files) {
      const markdown = mdMap.get(file.id) ?? '';
      const miscSet = new Set<string>(Array.isArray(file.miscellaneous) ? file.miscellaneous : []);
      for (const h of (file.heading_index ?? [])) {
        const id = `${file.id}:${h.position}`;
        if (miscSet.has(id)) continue;
        const content = markdown ? sliceBibSection(markdown, h.level, h.position) : '';
        blocks.push(`${'#'.repeat(h.level)} ${h.text}\nid: ${id}\n\n${content}`);
      }
    }
    setBibContent(blocks.length > 0 ? blocks.join('\n\n---\n\n') : null);
    setBibSourceOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    setSelected(null);
    setFormMode('hidden');
    setEditingPersona(null);
    setForm(EMPTY_FORM);
    setPayloadBlocks([{ type: null, content: '' }]);
    setFormError(null);
    setConfirmDeleteId(null);
    setBibContent(initialBibContent ?? null);
    loadPersonas();
    supabase.auth.getUser().then(({ data }) => setCurrentUserId(data.user?.id ?? null));
  }, [open]);

  // Keep the source payload in sync with the resolved selection. The reset effect
  // above only seeds bibContent on open; if the caller resolves a *different* book
  // selection while the modal is mounted, this ensures the preview + generated
  // prompt reflect the newly picked book instead of a stale one.
  useEffect(() => {
    if (!open) return;
    setBibContent(initialBibContent ?? null);
  }, [initialBibContent, open]);

  useEffect(() => {
    if (!addBlockOpen) return;
    const handler = (e: MouseEvent) => {
      if (addBlockRef.current && !addBlockRef.current.contains(e.target as Node)) {
        setAddBlockOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [addBlockOpen]);

  useEffect(() => {
    if (insertOpenIdx === null) return;
    const handler = (e: MouseEvent) => {
      if (insertDropdownRef.current && !insertDropdownRef.current.contains(e.target as Node)) {
        setInsertOpenIdx(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [insertOpenIdx]);

  useEffect(() => {
    if (!ansInsertTarget) return;
    const handler = (e: MouseEvent) => {
      if (ansInsertDropdownRef.current && !ansInsertDropdownRef.current.contains(e.target as Node)) {
        setAnsInsertTarget(null);
        setAnsInsertPos(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [ansInsertTarget]);

  useEffect(() => {
    if (!ansForTarget) return;
    const handler = (e: MouseEvent) => {
      if (ansForDropdownRef.current && !ansForDropdownRef.current.contains(e.target as Node)) {
        setAnsForTarget(null);
        setAnsForPos(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [ansForTarget]);

  useEffect(() => {
    if (!ansCollapseDropdown) return;
    const handler = (e: MouseEvent) => {
      if (ansCollapseDropdownRef.current && !ansCollapseDropdownRef.current.contains(e.target as Node))
        setAnsCollapseDropdown(null);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [ansCollapseDropdown]);

  useEffect(() => {
    if (!ansExpandDropdown) return;
    const handler = (e: MouseEvent) => {
      if (ansExpandDropdownRef.current && !ansExpandDropdownRef.current.contains(e.target as Node))
        setAnsExpandDropdown(null);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [ansExpandDropdown]);

  // Keep latest values accessible inside the debounced autosave callback
  autosaveLatest.current = { form, payloadBlocks, ansDescData, ansDescExpanded, formMode, editingPersona, saving };

  useEffect(() => {
    if (formMode === 'hidden') return;
    if (!form.variant.trim()) return;

    setAutosaveStatus('pending');
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);

    autosaveTimer.current = setTimeout(async () => {
      const { form, payloadBlocks, ansDescData, ansDescExpanded, formMode, editingPersona, saving } = autosaveLatest.current;
      if (saving || formMode === 'hidden' || !form.variant.trim()) return;

      const instruction: InstructionPayloadJson['instruction'] = {};
      for (const block of payloadBlocks) {
        const content = block.content.trim();
        if (!content || !block.type) continue;
        if (block.type === 'custom') {
          const header = block.header?.trim() || 'Custom';
          instruction.custom = [...(instruction.custom ?? []), { header, content }];
        } else {
          const key = block.type as Exclude<keyof InstructionPayloadJson['instruction'], 'custom'>;
          instruction[key] = parseNumberedList(content);
        }
      }
      const hasContent = Object.values(instruction).some(v => v != null && (Array.isArray(v) ? v.length > 0 : String(v).trim())) ||
        Object.values(ansDescData).some(s => Object.values(s).some(v => v.trim()));
      if (!hasContent) return;

      let parsedStructure: Record<string, unknown> = {};
      if (form.answer_structure.trim()) {
        try { parsedStructure = JSON.parse(form.answer_structure); }
        catch { setAutosaveStatus('error'); return; }
      }

      const payloadJson: InstructionPayloadJson = {
        purpose: form.purpose.trim() || undefined,
        sample: form.sample.trim() || undefined,
        source: form.source,
        instruction,
        answer_structure_descriptions: ansDescData,
        answer_structure_expanded: ansDescExpanded,
      };
      const row = {
        persona: form.persona.trim(),
        variant: form.variant.trim(),
        task: form.task.trim() || null,
        type: form.type.trim() || null,
        instruction_payload: payloadJson,
        answer_structure: parsedStructure,
      };

      setAutosaveStatus('saving');
      let saveError: unknown = null;

      if (formMode === 'edit' && editingPersona) {
        const { error } = await supabase.from('Aura_Personas').update({ ...row, updated_at: new Date().toISOString() }).eq('id', editingPersona.id);
        saveError = error;
      } else if (formMode === 'create') {
        if (createdIdRef.current) {
          const { error } = await supabase.from('Aura_Personas').update({ ...row, updated_at: new Date().toISOString() }).eq('id', createdIdRef.current);
          saveError = error;
        } else {
          const { data, error } = await supabase.from('Aura_Personas').insert({ ...row, is_active: true, created_by: currentUserId }).select('id').single();
          saveError = error;
          if (!error && data) {
            createdIdRef.current = data.id;
            setEditingPersona({ id: data.id, ...row, is_active: true, created_by: null } as Persona);
          }
        }
      }

      setAutosaveStatus(saveError ? 'error' : 'saved');
      if (!saveError) setTimeout(() => setAutosaveStatus(s => s === 'saved' ? 'idle' : s), 3000);
    }, 2000);

    return () => { if (autosaveTimer.current) clearTimeout(autosaveTimer.current); };
  }, [form, payloadBlocks, ansDescData, ansDescExpanded, formMode]);

  // Fetch distinct persona options whenever the form panel is open
  React.useEffect(() => {
    if (formMode === 'hidden') return;
    supabase
      .from('Aura_Personas')
      .select('persona')
      .eq('is_active', true)
      .order('persona')
      .then(({ data }) => {
        if (!data) return;
        const seen = new Set<string>();
        const unique: { persona: string }[] = [];
        for (const row of data as { persona: string }[]) {
          if (!seen.has(row.persona)) {
            seen.add(row.persona);
            unique.push({ persona: row.persona });
          }
        }
        setPersonaOptions(unique);
      });
  }, [formMode]);

  // Close persona dropdown on outside click
  React.useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (personaDropdownRef.current && !personaDropdownRef.current.contains(e.target as Node)) {
        setPersonaDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const getAnsJsonKeys = (): string[] => {
    try {
      const parsed = JSON.parse(form.answer_structure);
      if (typeof parsed !== 'object' || Array.isArray(parsed)) return [];
      const keys: string[] = [];
      const seen = new Set<string>();
      // Top-level keys only by default; sub-levels are expanded on demand
      const traverse = (val: unknown, prefix: string, depth: number) => {
        if (!val || typeof val !== 'object' || depth > 0) return;
        if (Array.isArray(val)) {
          for (const item of val as unknown[]) {
            if (item && typeof item === 'object' && !Array.isArray(item)) {
              for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
                const full = prefix ? `${prefix}.${k}` : k;
                if (!seen.has(full)) { seen.add(full); keys.push(full); }
                traverse(v, full, depth + 1);
              }
            }
          }
        } else {
          for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
            const full = prefix ? `${prefix}.${k}` : k;
            if (!seen.has(full)) { seen.add(full); keys.push(full); }
            traverse(v, full, depth + 1);
          }
        }
      };
      traverse(parsed, '', 0);
      return keys;
    } catch { return []; }
  };

  const getAnsSubKeys = (jsonKey: string): string[] => {
    try {
      const parsed = JSON.parse(form.answer_structure);
      // Navigate to the value at the dot-notation path
      const parts = jsonKey.split('.');
      let cur: unknown = parsed;
      for (const p of parts) {
        if (!cur || typeof cur !== 'object') return [];
        if (Array.isArray(cur)) {
          // descend into first array item that has this key
          cur = (cur as unknown[]).find(
            item => item && typeof item === 'object' && !Array.isArray(item) && p in (item as object)
          );
          if (!cur) return [];
          cur = (cur as Record<string, unknown>)[p];
        } else {
          cur = (cur as Record<string, unknown>)[p];
        }
      }
      // Collect unique keys from the resolved value
      if (!cur || typeof cur !== 'object') return [];
      if (Array.isArray(cur)) {
        const childKeys = new Set<string>();
        for (const item of cur as unknown[]) {
          if (item && typeof item === 'object' && !Array.isArray(item))
            Object.keys(item as object).forEach(k => childKeys.add(k));
        }
        return [...childKeys];
      }
      return Object.keys(cur as object);
    } catch { return []; }
  };

  const insertForSubHeader = (jsonKey: string, subKey: string) => {
    const section = ansLastFocusedSection.current[jsonKey] ?? 'description';
    const refKey = `${jsonKey}-${section}`;
    const currentContent = ansDescData[jsonKey]?.[section] ?? '';
    const cursor = ansSavedCursor.current[refKey] ?? { start: currentContent.length, end: currentContent.length };
    const text = `For ${subKey} under ${jsonKey}`;
    const next = currentContent.slice(0, cursor.start) + text + currentContent.slice(cursor.end);
    setAnsDescData(d => ({
      ...d,
      [jsonKey]: { description: '', constraints: '', outcome: '', howTo: '', ...(d[jsonKey] ?? {}), [section]: next },
    }));
    setAnsForTarget(null);
    setAnsForPos(null);
    requestAnimationFrame(() => {
      const ta = ansTextareaRefs.current[jsonKey]?.[section];
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(cursor.start + text.length, cursor.start + text.length);
    });
  };

  const insertVariableInAns = (key: string, section: AnsDescSectionKey, variable: string) => {
    const refKey = `${key}-${section}`;
    const currentContent = ansDescData[key]?.[section] ?? '';
    const cursor = ansSavedCursor.current[refKey] ?? { start: currentContent.length, end: currentContent.length };
    const next = currentContent.slice(0, cursor.start) + variable + currentContent.slice(cursor.end);
    setAnsDescData(d => ({
      ...d,
      [key]: { description: '', constraints: '', outcome: '', howTo: '', ...(d[key] ?? {}), [section]: next },
    }));
    setAnsInsertTarget(null);
    setAnsInsertPos(null);
    requestAnimationFrame(() => {
      const ta = ansTextareaRefs.current[key]?.[section];
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(cursor.start + variable.length, cursor.start + variable.length);
    });
  };

  const fieldToStr = (v: import('../../utils/personaPromptBuilder').InstructionField | undefined) =>
    Array.isArray(v) ? v.filter(Boolean).join('\n\n') : (v ?? '');

  const downloadInstructionPayload = () => {
    const instruction: InstructionPayloadJson['instruction'] = {};
    for (const block of payloadBlocks) {
      const content = block.content.trim();
      if (!content || !block.type) continue;
      if (block.type === 'custom') {
        if (!instruction.custom) instruction.custom = [];
        instruction.custom.push({ header: block.header?.trim() || 'Custom', content });
      } else {
        const key = block.type as keyof Omit<InstructionPayloadJson['instruction'], 'custom'>;
        const existing = instruction[key];
        if (!existing) {
          (instruction as any)[key] = content;
        } else {
          (instruction as any)[key] = [...(Array.isArray(existing) ? existing : [existing as string]), content];
        }
      }
    }
    const blob = new Blob([JSON.stringify({ instruction }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'instruction-payload.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadAnsDesc = () => {
    const empty: AnsDescSection = { description: '', constraints: '', outcome: '', howTo: '' };
    const allKeys = [...getAnsJsonKeys(), ...ansDescExpanded].filter(k => !ansDescCollapsed.includes(k));
    const full: Record<string, AnsDescSection> = {};
    for (const key of allKeys) {
      full[key] = ansDescData[key] ?? { ...empty };
    }
    const blob = new Blob([JSON.stringify(full, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'answer-structure-descriptions.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const uploadAnsDescRef = React.useRef<HTMLInputElement>(null);
  const uploadAnsDesc = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const parsed = JSON.parse(ev.target?.result as string);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          setAnsDescData(prev => ({ ...prev, ...parsed }));
        }
      } catch { /* ignore invalid JSON */ }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const buildPromptSections = () => {
    const instruction: InstructionPayloadJson['instruction'] = {};
    const previewCustom: Array<{ header: string; content: string }> = [];
    for (const block of payloadBlocks) {
      const content = block.content.trim();
      if (!content || !block.type) continue;
      if (block.type === 'custom') {
        previewCustom.push({ header: block.header?.trim() || 'Custom', content });
      } else {
        const key = block.type as Exclude<keyof InstructionPayloadJson['instruction'], 'custom'>;
        instruction[key] = parseNumberedList(content);
      }
    }
    const parts: Array<{ label: string; content: string; isJson?: boolean }> = [];
    const personaStr = fieldToStr(instruction.persona);
    const objectiveStr = fieldToStr(instruction.objective);
    const constraintsStr = fieldToStr(instruction.constraints);
    if (personaStr.trim())     parts.push({ label: 'PERSONA',     content: personaStr });
    if (objectiveStr.trim())   parts.push({ label: 'OBJECTIVE',   content: objectiveStr });
    if (constraintsStr.trim()) parts.push({ label: 'CONSTRAINTS', content: constraintsStr });
    for (const cb of previewCustom) parts.push({ label: cb.header.toUpperCase(), content: cb.content });
    const asdKeys = Object.keys(ansDescData).filter(k => {
      const s = ansDescData[k];
      return s.description.trim() || s.constraints.trim() || s.outcome.trim() || s.howTo.trim();
    });
    if (asdKeys.length > 0) {
      const asdText = asdKeys.map(key => {
        const s = ansDescData[key];
        const lines = [`  [${key}]`];
        if (s.description.trim()) lines.push(`    Description: ${s.description.trim()}`);
        if (s.constraints.trim()) lines.push(`    Constraints: ${s.constraints.trim()}`);
        if (s.outcome.trim())     lines.push(`    Outcome: ${s.outcome.trim()}`);
        if (s.howTo.trim())       lines.push(`    How to: ${s.howTo.trim()}`);
        return lines.join('\n');
      }).join('\n\n');
      parts.push({ label: 'ANSWER STRUCTURE FIELD DESCRIPTIONS', content: asdText });
    }
    // final_validation always sits last in the instruction, just before source payload
    const fvStr = fieldToStr(instruction.final_validation);
    if (fvStr.trim()) parts.push({ label: 'FINAL VALIDATION', content: fvStr });
    if (form.answer_structure.trim()) {
      try {
        parts.push({ label: 'ANSWER STRUCTURE PAYLOAD', content: JSON.stringify(JSON.parse(form.answer_structure), null, 2), isJson: true });
      } catch { parts.push({ label: 'ANSWER STRUCTURE PAYLOAD', content: form.answer_structure, isJson: true }); }
    }
    return parts;
  };

  const renderWithVars = (text: string) =>
    text.split(/({{[^}]+}})/).map((part, i) =>
      /^{{[^}]+}}$/.test(part)
        ? <mark key={i} className="bg-amber-100 text-amber-700 rounded px-0.5 font-mono not-italic">{part}</mark>
        : <React.Fragment key={i}>{part}</React.Fragment>
    );

  const insertVariable = (blockIdx: number, variable: string) => {
    const textarea = textareaRefs.current[blockIdx];
    const cursor = savedCursor.current[blockIdx] ?? { start: payloadBlocks[blockIdx].content.length, end: payloadBlocks[blockIdx].content.length };
    const prev = payloadBlocks[blockIdx].content;
    const next = prev.slice(0, cursor.start) + variable + prev.slice(cursor.end);
    setPayloadBlocks(b => b.map((x, j) => j === blockIdx ? { ...x, content: next } : x));
    setInsertOpenIdx(null);
    setInsertPos(null);
    requestAnimationFrame(() => {
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(cursor.start + variable.length, cursor.start + variable.length);
    });
  };

  const openCreate = () => {
    setEditingPersona(null);
    setForm(EMPTY_FORM);
    setPayloadBlocks([]);
    setAnsDescData({});
    setAnsDescExpanded([]);
    setFormError(null);
    setFormTab('basic');
    setAutosaveStatus('idle');
    createdIdRef.current = null;
    setPersonaMode('select');
    setPersonaDropdownOpen(false);
    setFormMode('create');
  };

  const openEdit = (p: Persona) => {
    setPersonaMode('select');
    setPersonaDropdownOpen(false);
    setEditingPersona(p);
    const rawPayload = p.instruction_payload;
    let storedPurpose = '';
    let storedSample = '';
    let storedSource: 'chapter_data' | 'raw_data' = 'chapter_data';
    if (rawPayload && typeof rawPayload === 'object' && 'instruction' in rawPayload) {
      const pl = rawPayload as InstructionPayloadJson;
      storedPurpose = pl.purpose ?? '';
      storedSample = pl.sample ?? '';
      storedSource = pl.source ?? 'chapter_data';
    }
    setForm({
      persona: p.persona,
      variant: p.variant,
      task: p.task ?? '',
      type: p.type ?? '',
      purpose: storedPurpose,
      sample: storedSample,
      source: storedSource,
      instruction_payload: p.instruction_payload,
      answer_structure: p.answer_structure ? JSON.stringify(p.answer_structure, null, 2) : '',
    });

    let loadedBlocks: PayloadBlock[] = [];
    let loadedAnsDesc: Record<string, AnsDescSection> = {};
    const typeMap: Record<string, PayloadBlockType> = { persona: 'persona', objective: 'objective', constraints: 'constraints', final_validation: 'final_validation' };

    const raw = p.instruction_payload;
    // jsonb column returns an object; legacy rows may still be a plain string
    let parsed: InstructionPayloadJson | null = null;
    if (raw && typeof raw === 'object' && 'instruction' in raw) {
      parsed = raw as InstructionPayloadJson;
    } else if (typeof raw === 'string') {
      try {
        const attempted = JSON.parse(raw);
        if (attempted && typeof attempted === 'object' && 'instruction' in attempted) parsed = attempted;
      } catch { /* legacy plain text — handled below */ }
    }

    if (parsed) {
      const inst = parsed.instruction ?? {};
      loadedBlocks = (Object.entries(inst) as [string, unknown][])
        .flatMap(([k, v]) => {
          if (k === 'custom' && Array.isArray(v)) {
            return (v as Array<{ header: string; content: string }>)
              .filter(cb => cb.content?.trim())
              .map(cb => ({ type: 'custom' as PayloadBlockType, content: cb.content, header: cb.header }));
          }
          // Support both legacy string and new string[] — produce ONE block with numbered list
          const items: string[] = Array.isArray(v)
            ? (v as unknown[]).map(x => String(x ?? '')).filter(s => s.trim())
            : typeof v === 'string' && v.trim() ? [v] : [];
          if (items.length === 0) return [];
          const content = items.length === 1 ? items[0] : toNumberedList(items);
          return [{ type: typeMap[k] ?? null, content }];
        });
      loadedAnsDesc = parsed.answer_structure_descriptions ?? {};
      setAnsDescExpanded(Array.isArray(parsed.answer_structure_expanded) ? parsed.answer_structure_expanded : []);
    } else {
      // Legacy plain-text fallback
      const text = typeof raw === 'string' ? raw : '';
      const blocks = text ? text.split(/\n{2,}/).map(b => b.trim()).filter(Boolean) : [];
      loadedBlocks = blocks.map(b => ({ type: null, content: b }));
      setAnsDescExpanded([]);
    }

    setPayloadBlocks(loadedBlocks);
    setAnsDescData(loadedAnsDesc);
    setFormError(null);
    setFormTab('basic');
    setFormMode('edit');
  };

  const closeForm = () => {
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    setFormMode('hidden');
    setEditingPersona(null);
    setForm(EMPTY_FORM);
    setPayloadBlocks([{ type: null, content: '' }]);
    setAnsDescData({});
    setAnsDescExpanded([]);
    setFormTab('basic');
    setFormError(null);
    setAutosaveStatus('idle');
    setPayloadPreviewOpen(false);
    createdIdRef.current = null;
  };

  const handleSavePersona = async () => {
    setFormError(null);
    if (!form.variant.trim()) { setFormError('Variant is required.'); return; }

    // Build instruction object from typed payload blocks
    const instruction: InstructionPayloadJson['instruction'] = {};
    for (const block of payloadBlocks) {
      const content = block.content.trim();
      if (!content || !block.type) continue;
      if (block.type === 'custom') {
        const header = block.header?.trim() || 'Custom';
        instruction.custom = [...(instruction.custom ?? []), { header, content }];
      } else {
        const key = block.type as Exclude<keyof InstructionPayloadJson['instruction'], 'custom'>;
        instruction[key] = parseNumberedList(content);
      }
    }

    // Build the structured JSON payload
    const payloadJson: InstructionPayloadJson = {
      purpose: form.purpose.trim() || undefined,
      sample: form.sample.trim() || undefined,
      source: form.source,
      instruction,
      answer_structure_descriptions: ansDescData,
      answer_structure_expanded: ansDescExpanded,
    };

    const hasInstruction = Object.values(instruction).some(v =>
      Array.isArray(v) ? v.length > 0 : typeof v === 'string' ? v.trim() : !!v
    );
    const hasAnsDesc = Object.values(ansDescData).some(s => Object.values(s).some(v => v.trim()));
    if (!hasInstruction && !hasAnsDesc) {
      setFormError('Instruction payload is required. Fill in at least one block or answer structure description.');
      return;
    }

    const compiledPayload = payloadJson;

    let parsedStructure: Record<string, unknown> = {};
    if (form.answer_structure.trim()) {
      try { parsedStructure = JSON.parse(form.answer_structure); }
      catch { setFormError('Answer structure must be valid JSON.'); return; }
    }
    setSaving(true);
    const row = {
      persona: form.persona.trim(),
      variant: form.variant.trim(),
      task: form.task.trim() || null,
      type: form.type.trim() || null,
      instruction_payload: compiledPayload,
      answer_structure: parsedStructure,
    };
    if (formMode === 'edit' && editingPersona) {
      const { error } = await supabase.from('Aura_Personas').update({ ...row, updated_at: new Date().toISOString() }).eq('id', editingPersona.id);
      setSaving(false);
      if (error) { setFormError(error.message); return; }
    } else if (createdIdRef.current) {
      // Autosave already created the record — just update
      const { error } = await supabase.from('Aura_Personas').update({ ...row, updated_at: new Date().toISOString() }).eq('id', createdIdRef.current);
      setSaving(false);
      if (error) { setFormError(error.message); return; }
    } else {
      const { error } = await supabase.from('Aura_Personas').insert({ ...row, is_active: true, created_by: currentUserId });
      setSaving(false);
      if (error) { setFormError(error.message); return; }
    }
    closeForm();
    loadPersonas();
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    await supabase.from('Aura_Personas').delete().eq('id', id);
    setDeletingId(null);
    setConfirmDeleteId(null);
    if (selected?.id === id) setSelected(null);
    loadPersonas();
  };

  const isFormOpen = formMode !== 'hidden';

  const handleAddItem = (blockIdx: number) => {
    const text = addItemText.trim();
    if (!text) return;
    const current = payloadBlocks[blockIdx].content.trimEnd();
    const existingCount = (current.match(/^\d+\./gm) ?? []).length;
    const newLine = `${existingCount + 1}. ${text}`;
    const newContent = current ? `${current}\n${newLine}` : newLine;
    setPayloadBlocks(b => b.map((x, j) => j === blockIdx ? { ...x, content: newContent } : x));
    setAddItemText('');
    setAddItemIdx(null);
  };

  if (!open) return null;

  return createPortal(
    <>
      {isFormOpen ? (
        /* FULL-SCREEN FORM */
        <div className="fixed inset-0 z-50 bg-white flex flex-col">
          {/* sticky top bar */}
          <div className="shrink-0 flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-100 bg-white">
            <div className="flex items-center gap-3">
              <button type="button" onClick={closeForm} className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors">
                <ChevronLeft size={18} />
              </button>
              <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-md shadow-amber-200">
                <Plus size={16} className="text-white" strokeWidth={2.5} />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-800">{formMode === 'edit' ? 'Edit Persona' : 'New Persona'}</h2>
                <p className="text-xs text-slate-500">Fill in the persona details</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {/* Autosave status indicator */}
              <div className="flex items-center gap-1.5 text-xs font-medium min-w-[90px] justify-end">
                {autosaveStatus === 'pending' && <span className="text-slate-400">Unsaved…</span>}
                {autosaveStatus === 'saving' && <><Loader2 size={11} className="animate-spin text-slate-400" /><span className="text-slate-400">Autosaving</span></>}
                {autosaveStatus === 'saved'   && <><Check size={11} className="text-emerald-500" /><span className="text-emerald-500">Saved</span></>}
                {autosaveStatus === 'error'   && <span className="text-red-400">Autosave failed</span>}
              </div>
              <button
                type="button"
                onClick={() => setPayloadPreviewOpen(true)}
                className="flex items-center gap-1.5 px-3 h-9 rounded-xl text-sm font-semibold text-slate-600 border border-slate-200 hover:bg-slate-50 transition-colors"
              >
                <Eye size={14} /> View Payload
              </button>
              <button type="button" onClick={closeForm} className="px-4 h-9 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors">Cancel</button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSavePersona}
                className="px-5 h-9 rounded-xl text-sm font-semibold bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm hover:shadow-md disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center gap-2"
              >
                {saving ? <><Loader2 size={14} className="animate-spin" /> Saving…</> : formMode === 'edit' ? 'Save Changes' : 'Save Persona'}
              </button>
            </div>
          </div>

          {/* Tab toolbar */}
          <div className="shrink-0 flex items-center gap-1 px-6 border-b border-slate-100 bg-white">
            {([
              { id: 'basic',      label: 'Basic' },
              { id: 'payload',    label: 'Instruction Payload' },
              { id: 'answer',     label: 'Answer Structure' },
              { id: 'ansdesc',    label: 'Ans. Description' },
              { id: 'ai-payload', label: 'AI Payload' },
            ] as const).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFormTab(tab.id)}
                className={`relative px-4 py-3 text-sm font-semibold transition-colors ${
                  formTab === tab.id
                    ? 'text-amber-600'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {tab.label}
                {formTab === tab.id && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-500 rounded-full" />
                )}
              </button>
            ))}
          </div>

          {/* Tab content — scrollable */}
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">

            {/* Basic tab */}
            {formTab === 'basic' && (
              <div className="px-8 py-8 flex flex-col gap-6">
                {/* Persona — dropdown or free-entry */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1.5">Persona <span className="text-red-400">*</span></label>
                  {personaMode === 'select' ? (
                    <div className="relative" ref={personaDropdownRef}>
                      <button
                        type="button"
                        onClick={() => setPersonaDropdownOpen(o => !o)}
                        className="w-full h-11 px-3 pr-9 rounded-xl border border-slate-200 bg-white text-sm text-left text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-transparent flex items-center justify-between"
                      >
                        <span className={form.persona ? 'text-slate-800' : 'text-slate-400'}>{form.persona || 'Select a persona…'}</span>
                        <svg className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
                      </button>
                      {personaDropdownOpen && (
                        <div className="absolute z-50 mt-1 w-full bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden">
                          <div className="max-h-52 overflow-y-auto">
                            {personaOptions.map(opt => (
                              <button
                                key={opt.persona}
                                type="button"
                                onClick={() => {
                                  setForm(f => ({ ...f, persona: opt.persona }));
                                  setPersonaDropdownOpen(false);
                                }}
                                className="w-full px-4 py-2.5 text-left text-sm text-slate-800 hover:bg-amber-50 hover:text-amber-700 transition-colors"
                              >
                                {opt.persona}
                              </button>
                            ))}
                          </div>
                          <div className="border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => {
                                setPersonaMode('new');
                                setForm(f => ({ ...f, persona: '' }));
                                setPersonaDropdownOpen(false);
                              }}
                              className="w-full px-4 py-2.5 text-left text-sm font-medium text-amber-600 hover:bg-amber-50 transition-colors flex items-center gap-2"
                            >
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                              Add New
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={form.persona}
                        onChange={e => setForm(f => ({ ...f, persona: e.target.value }))}
                        placeholder="Enter new persona name"
                        autoFocus
                        className="flex-1 h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-transparent"
                      />
                      <button
                        type="button"
                        onClick={() => setPersonaMode('select')}
                        className="h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition-colors"
                        title="Back to dropdown"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                      </button>
                    </div>
                  )}
                </div>
                {/* Type dropdown */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1.5">Type</label>
                  <select
                    value={form.type}
                    onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-transparent appearance-none"
                    style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 12px center' }}
                  >
                    <option value="">Select a type…</option>
                    <option value="General">General</option>
                    <option value="Questions">Questions</option>
                    <option value="Content">Content</option>
                    <option value="Metadata">Metadata</option>
                    <option value="Tasks">Tasks</option>
                    <option value="Bibliography">Bibliography</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1.5">Variant <span className="text-red-400">*</span></label>
                  <input type="text" value={form.variant} onChange={e => setForm(f => ({ ...f, variant: e.target.value }))} placeholder="e.g. Detailed Explanation" className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-transparent" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1.5">Task</label>
                  <input type="text" value={form.task} onChange={e => setForm(f => ({ ...f, task: e.target.value }))} placeholder="e.g. Generate quiz questions" className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-transparent" />
                </div>
                {formError && <p className="shrink-0 text-xs text-red-500 bg-red-50 px-3 py-2 rounded-xl">{formError}</p>}
              </div>
            )}

            {/* Instruction Payload tab — scrollable, blocks stack naturally */}
            {formTab === 'payload' && (
              <div className="px-8 py-6 flex flex-col gap-4">
                <div className="flex items-center justify-between shrink-0">
                  <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Instruction Payload <span className="text-red-400">*</span></label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={downloadInstructionPayload}
                      className="inline-flex items-center gap-1 px-2.5 h-7 rounded-lg text-xs font-semibold text-slate-500 bg-slate-100 hover:bg-slate-200 transition-colors"
                      title="Download payload as JSON"
                    >
                      <FileJson size={12} strokeWidth={2.5} /> Download
                    </button>
                    <button
                      type="button"
                      onClick={() => { if (!jsonPayloadOpen) setJsonPayloadTab('prepare'); setJsonPayloadOpen(v => !v); setJsonPayloadErr(null); }}
                      className="inline-flex items-center gap-1 px-2.5 h-7 rounded-lg text-xs font-semibold text-slate-500 bg-slate-100 hover:bg-slate-200 transition-colors"
                    >
                      <FileJson size={12} strokeWidth={2.5} /> Use JSON
                    </button>
                    <div className="relative" ref={addBlockRef}>
                      <button type="button" onClick={() => setAddBlockOpen(v => !v)} className="inline-flex items-center gap-1 px-2.5 h-7 rounded-lg text-xs font-semibold text-amber-600 bg-amber-50 hover:bg-amber-100 transition-colors">
                        <Plus size={12} strokeWidth={2.5} /> Add Block
                        <ChevronDown size={10} strokeWidth={2.5} className={`transition-transform ${addBlockOpen ? 'rotate-180' : ''}`} />
                      </button>
                      {addBlockOpen && (
                        <div className="absolute right-0 top-full mt-1.5 z-20 w-52 bg-white rounded-xl shadow-lg shadow-black/10 border border-slate-100 overflow-hidden py-1">
                          {PAYLOAD_BLOCK_TYPES.map(bt => (
                            <button key={bt.type} type="button" onClick={() => { setPayloadBlocks(b => [...b, { type: bt.type, content: '' }]); setAddBlockOpen(false); }} className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-slate-50 transition-colors">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${bt.dot}`} />
                              <span className="text-xs font-medium text-slate-700">{bt.label}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* empty state */}
                {payloadBlocks.length === 0 && (
                  <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-400 select-none">
                    <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center">
                      <Plus size={24} className="text-slate-300" strokeWidth={1.5} />
                    </div>
                    <p className="text-sm font-medium text-slate-400">No blocks yet</p>
                    <p className="text-xs text-slate-300">Use Add Block to build your instruction payload</p>
                  </div>
                )}
                {/* blocks list — fixed height per block, outer area scrolls */}
                {payloadBlocks.length > 0 && (
                <div className="flex flex-col gap-3 pb-2">
                  {payloadBlocks.map((block, i) => {
                    const meta = block.type ? PAYLOAD_BLOCK_TYPES.find(bt => bt.type === block.type) : null;
                    const isInsertOpen = insertOpenIdx === i;
                    const supportsAddItem = meta?.type === 'objective' || meta?.type === 'constraints';
                    const isAddItemOpen = addItemIdx === i;
                    return (
                      <div key={i} className={`shrink-0 flex flex-col rounded-xl border ${meta ? meta.color : 'border-slate-200 bg-slate-50'}`} style={{ height: isAddItemOpen ? 'auto' : '18rem', minHeight: '18rem' }}>
                        {/* block header */}
                        <div className={`shrink-0 flex items-center gap-2 px-3 pt-2 pb-1.5 border-b rounded-t-xl ${meta ? 'border-current/10' : 'border-slate-100'}`}>
                          {meta && <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dot}`} />}
                          <span className={`text-[10px] font-bold uppercase tracking-widest ${meta ? '' : 'text-slate-400'}`}>
                            {block.type === 'custom'
                              ? (block.header?.trim() ? block.header.trim() : 'Custom')
                              : (meta ? meta.label : `Block ${i + 1}`)}
                          </span>
                          <div className="ml-auto flex items-center gap-1.5">
                            {/* Insert dropdown trigger */}
                            <button
                              type="button"
                              onClick={e => {
                                if (isInsertOpen) {
                                  setInsertOpenIdx(null);
                                  setInsertPos(null);
                                } else {
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  setInsertPos({ top: rect.bottom + 8, right: window.innerWidth - rect.right });
                                  setInsertOpenIdx(i);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2 h-5 rounded text-[10px] font-semibold bg-white/70 hover:bg-white text-slate-500 hover:text-slate-700 border border-slate-200 transition-colors"
                            >
                              <span className="font-mono">{'{ }'}</span> Insert
                              <ChevronDown size={9} strokeWidth={2.5} className={`transition-transform ${isInsertOpen ? 'rotate-180' : ''}`} />
                            </button>
                            {/* Add item button — only for objective / constraints */}
                            {supportsAddItem && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAddItemIdx(isAddItemOpen ? null : i);
                                  setAddItemText('');
                                }}
                                className="inline-flex items-center gap-1 px-2 h-5 rounded text-[10px] font-semibold bg-white/70 hover:bg-white text-slate-500 hover:text-slate-700 border border-slate-200 transition-colors"
                              >
                                <Plus size={9} strokeWidth={2.5} /> Add
                              </button>
                            )}
                            {payloadBlocks.length > 1 && (
                              <button type="button" onClick={() => setPayloadBlocks(b => b.filter((_, j) => j !== i))} className="p-0.5 rounded text-current opacity-25 hover:opacity-70 hover:text-red-500 transition-all">
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                        {/* custom block header input */}
                        {block.type === 'custom' && (
                          <div className="shrink-0 px-3 pt-2 pb-1 border-b border-current/10">
                            <input
                              type="text"
                              value={block.header ?? ''}
                              onChange={e => setPayloadBlocks(b => b.map((x, j) => j === i ? { ...x, header: e.target.value } : x))}
                              placeholder="Block label (e.g. Context, Note, Style Guide…)"
                              className="w-full bg-transparent text-xs font-semibold text-amber-700 placeholder:text-amber-400/60 focus:outline-none"
                            />
                          </div>
                        )}
                        {/* main textarea */}
                        <textarea
                          ref={el => { textareaRefs.current[i] = el; }}
                          value={block.content}
                          onChange={e => setPayloadBlocks(b => b.map((x, j) => j === i ? { ...x, content: e.target.value } : x))}
                          onBlur={e => { savedCursor.current[i] = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd }; }}
                          onKeyUp={e => { savedCursor.current[i] = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd }; }}
                          onMouseUp={e => { savedCursor.current[i] = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd }; }}
                          placeholder={meta?.placeholder ?? 'Write instruction block…'}
                          className="flex-1 min-h-0 w-full px-3 py-3 bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none resize-none overflow-y-auto font-mono leading-relaxed"
                        />
                        {/* Add item inline form */}
                        {isAddItemOpen && (
                          <div className={`shrink-0 border-t px-3 py-3 flex flex-col gap-2 ${meta ? 'border-current/10 bg-white/40' : 'border-slate-100 bg-white/60'}`}>
                            <div className="flex items-center gap-1.5 mb-0.5">
                              <span className="text-[10px] font-bold uppercase tracking-widest opacity-50">
                                New {meta?.type === 'objective' ? 'Objective' : 'Constraint'} #{(block.content.match(/^\d+\./gm) ?? []).length + 1}
                              </span>
                            </div>
                            <textarea
                              autoFocus
                              value={addItemText}
                              onChange={e => setAddItemText(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleAddItem(i);
                                if (e.key === 'Escape') { setAddItemIdx(null); setAddItemText(''); }
                              }}
                              rows={3}
                              placeholder={`Describe the ${meta?.type === 'objective' ? 'objective' : 'constraint'}…`}
                              className="w-full px-3 py-2 rounded-lg border border-current/20 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-current/30 resize-none leading-relaxed"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => { setAddItemIdx(null); setAddItemText(''); }}
                                className="px-3 h-7 rounded-lg text-xs font-medium text-slate-500 hover:bg-black/5 transition-colors"
                              >
                                Clear
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAddItem(i)}
                                disabled={!addItemText.trim()}
                                className="px-3 h-7 rounded-lg text-xs font-semibold bg-white border border-current/20 text-current hover:bg-current/5 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                )}
                {formError && <p className="shrink-0 text-xs text-red-500 bg-red-50 px-3 py-2 rounded-xl">{formError}</p>}
              </div>
            )}

            {/* Answer Structure tab — fills full height */}
            {formTab === 'answer' && (
              <div className="px-8 py-6 flex flex-col gap-3 h-full">
                <label className="shrink-0 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                  Answer Structure <span className="text-slate-400 font-normal normal-case tracking-normal">(JSON schema)</span>
                </label>
                <textarea
                  value={form.answer_structure}
                  onChange={e => setForm(f => ({ ...f, answer_structure: e.target.value }))}
                  placeholder={'{\n  "title": "...",\n  "overview": {}\n}'}
                  rows={24}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-transparent resize-none font-mono leading-relaxed"
                />
                {formError && <p className="shrink-0 text-xs text-red-500 bg-red-50 px-3 py-2 rounded-xl">{formError}</p>}
              </div>
            )}

            {/* Answer Structure Description tab */}
            {formTab === 'ansdesc' && (() => {
              const jsonKeys = getAnsJsonKeys();
              return (
                <div className="px-8 py-6 flex flex-col gap-4">
                  <div className="shrink-0 flex items-start justify-between gap-4">
                    <div>
                      <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block">
                        Answer Structure — Field Descriptions
                      </label>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Describe how the AI should populate each field in your Answer Structure.
                      </p>
                    </div>
                    <div className="shrink-0 flex items-center gap-2">
                      {jsonKeys.length > 0 && (
                        <span className="text-[10px] font-semibold text-slate-400 bg-slate-100 px-2 h-5 rounded-full flex items-center">
                          {jsonKeys.length} {jsonKeys.length === 1 ? 'field' : 'fields'} (all levels)
                        </span>
                      )}
                      <input
                        ref={uploadAnsDescRef}
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={uploadAnsDesc}
                      />
                      <button
                        type="button"
                        onClick={() => uploadAnsDescRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg text-[11px] font-semibold bg-white text-slate-600 hover:text-slate-900 border border-slate-200 hover:border-slate-300 transition-colors shadow-sm"
                        title="Upload JSON"
                      >
                        <FileJson size={12} strokeWidth={2} />
                        Upload
                      </button>
                      <button
                        type="button"
                        onClick={downloadAnsDesc}
                        className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg text-[11px] font-semibold bg-white text-slate-600 hover:text-slate-900 border border-slate-200 hover:border-slate-300 transition-colors shadow-sm"
                        title="Download JSON"
                      >
                        <FileJson size={12} strokeWidth={2} />
                        Download
                      </button>
                    </div>
                  </div>

                  {/* No answer structure defined */}
                  {jsonKeys.length === 0 && (
                    <div className="flex flex-col items-center justify-center gap-3 py-16 text-slate-400 select-none">
                      <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center">
                        <span className="text-2xl font-mono text-slate-300">{'{}'}</span>
                      </div>
                      <p className="text-sm font-medium text-slate-500">No Answer Structure defined</p>
                      <p className="text-xs text-slate-400 text-center max-w-xs">
                        Go to the <strong className="font-semibold">Answer Structure</strong> tab and define your JSON schema first. Fields will appear here automatically.
                      </p>
                    </div>
                  )}

                  {/* Cards: top-level keys + user-expanded sub-keys, rendered recursively */}
                  {(() => {
                    const dotColors = ['bg-amber-400', 'bg-indigo-400', 'bg-emerald-400', 'bg-rose-400'];
                    const borderClasses = ['border-slate-200', 'border-indigo-100', 'border-emerald-100 border-dashed', 'border-rose-100 border-dashed'];

                    const renderCard = (jsonKey: string, depth: number): React.ReactNode => {
                      const label = jsonKey.split('.').pop() ?? jsonKey;
                      const parentPath = jsonKey.split('.').slice(0, -1).join('.');
                      const dotColor = dotColors[Math.min(depth, dotColors.length - 1)];
                      const borderClass = borderClasses[Math.min(depth, borderClasses.length - 1)];
                      const keyData = ansDescData[jsonKey] ?? { description: '', constraints: '', outcome: '', howTo: '' };
                      const isCollapsed = ansDescCollapsed.includes(jsonKey);
                      const isCardInsertOpen = ansInsertTarget?.key === jsonKey;
                      const isForOpen = ansForTarget === jsonKey;
                      const isHOpen = ansExpandDropdown === jsonKey;
                      const childNames = getAnsSubKeys(jsonKey);
                      const expandedChildren = childNames
                        .map(n => `${jsonKey}.${n}`)
                        .filter(k => ansDescExpanded.includes(k));

                      return (
                        <React.Fragment key={jsonKey}>
                          <div className="shrink-0 overflow-visible" style={{ paddingLeft: depth * 20 }}>
                            <div className={`rounded-2xl border ${borderClass} bg-white overflow-visible shadow-sm`}>
                              {/* card header */}
                              <div className="px-4 py-3 bg-gradient-to-r from-slate-50 to-slate-50/50 border-b border-slate-100 rounded-t-2xl flex items-center gap-2">
                                <span className={`w-2.5 h-2.5 rounded-full ${dotColor} shrink-0`} />
                                {depth > 0 && (
                                  <span className="text-xs text-slate-400 font-mono truncate max-w-[120px]">{parentPath + '.'}</span>
                                )}
                                <span className="text-sm font-bold text-slate-700 font-mono">{label}</span>
                                <div className="ml-auto flex items-center gap-1.5">
                                  {/* Collapse / expand dropdown */}
                                  {(() => {
                                    const isCDOpen = ansCollapseDropdown === jsonKey;
                                    const allVisible = [...getAnsJsonKeys(), ...ansDescExpanded];
                                    return (
                                      <div className="relative">
                                        <button
                                          type="button"
                                          onClick={() => setAnsCollapseDropdown(isCDOpen ? null : jsonKey)}
                                          className="inline-flex items-center justify-center w-5 h-5 rounded border border-slate-200 bg-white text-slate-400 hover:text-slate-600 transition-colors"
                                          title={isCollapsed ? 'Expand' : 'Collapse'}
                                        >
                                          <ChevronDown size={10} strokeWidth={2.5} className={`transition-transform ${isCollapsed ? '-rotate-90' : ''}`} />
                                        </button>
                                        {isCDOpen && (
                                          <div
                                            ref={ansCollapseDropdownRef}
                                            className="absolute left-0 top-full mt-1 z-50 bg-white border border-slate-200 rounded-xl shadow-xl py-1 min-w-[140px]"
                                          >
                                            {isCollapsed ? (
                                              <>
                                                <button type="button" onClick={() => { setAnsDescCollapsed(p => p.filter(k => k !== jsonKey)); setAnsCollapseDropdown(null); }} className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50">Expand This</button>
                                                <button type="button" onClick={() => { setAnsDescCollapsed([]); setAnsCollapseDropdown(null); }} className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50">Expand All</button>
                                              </>
                                            ) : (
                                              <>
                                                <button type="button" onClick={() => { setAnsDescCollapsed(p => [...p, jsonKey]); setAnsCollapseDropdown(null); }} className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50">Collapse This</button>
                                                <button type="button" onClick={() => { setAnsDescCollapsed(allVisible); setAnsCollapseDropdown(null); }} className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50">Collapse All</button>
                                              </>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })()}
                                  {/* H — expand sub-headers */}
                                  {childNames.length > 0 && (
                                    <div className="relative">
                                      <button
                                        type="button"
                                        onClick={() => setAnsExpandDropdown(isHOpen ? null : jsonKey)}
                                        className={`inline-flex items-center gap-1 px-2 h-5 rounded text-[10px] font-bold border transition-colors ${
                                          expandedChildren.length > 0
                                            ? 'bg-indigo-50 text-indigo-600 border-indigo-200'
                                            : 'bg-white text-slate-500 border-slate-200 hover:text-slate-700'
                                        }`}
                                      >
                                        H <ChevronDown size={9} strokeWidth={2.5} className={`transition-transform ${isHOpen ? 'rotate-180' : ''}`} />
                                      </button>
                                      {isHOpen && (
                                        <div
                                          ref={ansExpandDropdownRef}
                                          className="absolute right-0 top-full mt-1 z-50 bg-white border border-slate-200 rounded-xl shadow-xl py-1 min-w-[160px]"
                                        >
                                          {childNames.map(name => {
                                            const childKey = `${jsonKey}.${name}`;
                                            const isOn = ansDescExpanded.includes(childKey);
                                            return (
                                              <button
                                                key={childKey}
                                                type="button"
                                                onClick={() => {
                                                  setAnsDescExpanded(prev =>
                                                    isOn
                                                      ? prev.filter(k => k !== childKey && !k.startsWith(childKey + '.'))
                                                      : [...prev, childKey]
                                                  );
                                                  setAnsExpandDropdown(null);
                                                }}
                                                className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs font-mono text-left transition-colors ${
                                                  isOn ? 'text-indigo-700 bg-indigo-50 font-bold' : 'text-slate-600 hover:bg-slate-50'
                                                }`}
                                              >
                                                <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${isOn ? 'bg-indigo-600 border-indigo-600' : 'border-slate-300'}`}>
                                                  {isOn && <Check size={9} strokeWidth={3} className="text-white" />}
                                                </span>
                                                {name}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                  {/* View */}
                                  <button
                                    type="button"
                                    onClick={() => setAnsViewKey(jsonKey)}
                                    className="inline-flex items-center gap-1 px-2 h-5 rounded text-[10px] font-semibold bg-white text-slate-400 hover:text-slate-600 border border-slate-200 transition-colors"
                                  >
                                    <Eye size={9} strokeWidth={2} /> View
                                  </button>
                                  {/* For */}
                                  {childNames.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={e => {
                                        if (isForOpen) { setAnsForTarget(null); setAnsForPos(null); }
                                        else {
                                          const rect = e.currentTarget.getBoundingClientRect();
                                          setAnsForPos({ top: rect.bottom + 8, right: window.innerWidth - rect.right });
                                          setAnsForTarget(jsonKey);
                                          setAnsInsertTarget(null);
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 px-2 h-5 rounded text-[10px] font-semibold bg-white text-emerald-600 hover:text-emerald-700 border border-emerald-200 hover:border-emerald-300 transition-colors"
                                    >
                                      For <ChevronDown size={9} strokeWidth={2.5} className={`transition-transform ${isForOpen ? 'rotate-180' : ''}`} />
                                    </button>
                                  )}
                                  {/* Insert */}
                                  <button
                                    type="button"
                                    onClick={e => {
                                      if (isCardInsertOpen) { setAnsInsertTarget(null); setAnsInsertPos(null); }
                                      else {
                                        const section = ansLastFocusedSection.current[jsonKey] ?? 'description';
                                        const rect = e.currentTarget.getBoundingClientRect();
                                        setAnsInsertPos({ top: rect.bottom + 8, right: window.innerWidth - rect.right });
                                        setAnsInsertTarget({ key: jsonKey, section });
                                        setAnsForTarget(null);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 px-2 h-5 rounded text-[10px] font-semibold bg-white text-slate-500 hover:text-slate-700 border border-slate-200 transition-colors"
                                  >
                                    <span className="font-mono">{'{ }'}</span> Insert
                                    <ChevronDown size={9} strokeWidth={2.5} className={`transition-transform ${isCardInsertOpen ? 'rotate-180' : ''}`} />
                                  </button>
                                </div>
                              </div>
                              {/* four sub-sections */}
                              {!isCollapsed && <div className="p-4 flex flex-col gap-4">
                                {ASD_SECTIONS.map(sec => {
                                  const refKey = `${jsonKey}-${sec.key}`;
                                  return (
                                    <div key={sec.key}>
                                      <span className={`text-[11px] font-bold uppercase tracking-wider block mb-1.5 ${sec.color}`}>
                                        {sec.label}
                                      </span>
                                      <textarea
                                        ref={el => {
                                          if (!ansTextareaRefs.current[jsonKey]) ansTextareaRefs.current[jsonKey] = {};
                                          ansTextareaRefs.current[jsonKey][sec.key] = el;
                                        }}
                                        value={keyData[sec.key]}
                                        onChange={e => setAnsDescData(d => ({
                                          ...d,
                                          [jsonKey]: { description: '', constraints: '', outcome: '', howTo: '', ...(d[jsonKey] ?? {}), [sec.key]: e.target.value },
                                        }))}
                                        onFocus={() => { ansLastFocusedSection.current[jsonKey] = sec.key; }}
                                        onBlur={e => { ansSavedCursor.current[refKey] = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd }; }}
                                        onKeyUp={e => { ansSavedCursor.current[refKey] = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd }; }}
                                        onMouseUp={e => { ansSavedCursor.current[refKey] = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd }; }}
                                        rows={3}
                                        placeholder={sec.placeholder}
                                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-transparent resize-none leading-relaxed"
                                      />
                                    </div>
                                  );
                                })}
                              </div>}
                            </div>
                          </div>
                          {expandedChildren.map(ck => renderCard(ck, depth + 1))}
                        </React.Fragment>
                      );
                    };

                    return jsonKeys.map(k => renderCard(k, 0));
                  })()}

                  {formError && <p className="shrink-0 text-xs text-red-500 bg-red-50 px-3 py-2 rounded-xl">{formError}</p>}
                </div>
              );
            })()}

            {/* AI Payload tab — exact compiled output sent to the AI */}
            {formTab === 'ai-payload' && (() => {
              // Build clean source JSON — bibliography content takes priority over chapter extraContent
              let sourceJson = '';
              if (bibContent) {
                sourceJson = bibContent;
              } else if (chapterInfo?.extraContent) {
                try {
                  const parsed = typeof chapterInfo.extraContent === 'string'
                    ? JSON.parse(chapterInfo.extraContent)
                    : chapterInfo.extraContent;
                  const arr: any[] = parsed?.topics ?? [];
                  const titles: string[] = [];
                  const contentObj: Record<string, any> = {};
                  for (const t of arr) {
                    if (!t.title?.trim()) continue;
                    titles.push(t.title);
                    contentObj[t.title] = {
                      content: (t.data ?? []).map((d: any) => d.content).filter(Boolean).join('\n'),
                      comment: (t.data ?? []).map((d: any) => d.comment).filter(Boolean).join('\n'),
                      images:  (t.data ?? []).flatMap((d: any) => [
                        ...(d.images?.content ?? []),
                        ...(d.images?.question ?? []),
                      ]).filter(Boolean),
                    };
                  }
                  const topicsLabel = chapterInfo?.topicsLabel ?? 'Topics';
                  sourceJson = JSON.stringify({ [topicsLabel]: titles, Material: contentObj }, null, 2);
                } catch {}
              }

              // Context-only substitution; {{topic.*}} refs stay literal
              const subVars = (text: string) => text
                .replace(/\{\{chapter_title\}\}/g,       chapterInfo?.title ?? '')
                .replace(/\{\{chapter_description\}\}/g, chapterInfo?.description ?? '')
                .replace(/\{\{subject_name\}\}/g,        chapterInfo?.subjectName ?? '')
                .replace(/\{\{grade\}\}/g,               chapterInfo?.grade ?? '')
                .replace(/\{\{nationality\}\}/g,         nationality)
                .replace(/\{\{total_questions\}\}/g,     totalQuestions);

              // Instruction payload — blocks compiled + vars substituted
              const inst: Record<string, string> = {};
              const instCustom: Array<{ header: string; content: string }> = [];
              for (const block of payloadBlocks) {
                const c = block.content.trim();
                if (!c || !block.type) continue;
                if (block.type === 'custom') {
                  instCustom.push({ header: block.header?.trim() || 'Custom', content: c });
                } else {
                  inst[block.type] = parseNumberedList(c);
                }
              }
              const fts = (v: import('../../utils/personaPromptBuilder').InstructionField | undefined) =>
                Array.isArray(v) ? v.filter(Boolean).join('\n\n') : (v ?? '');
              const promptParts: string[] = [];
              if (fts(inst.persona).trim())     promptParts.push(`PERSONA:\n${subVars(fts(inst.persona))}`);
              if (fts(inst.objective).trim())   promptParts.push(`OBJECTIVE:\n${subVars(fts(inst.objective))}`);
              if (fts(inst.constraints).trim()) promptParts.push(`CONSTRAINTS:\n${subVars(fts(inst.constraints))}`);
              for (const cb of instCustom) promptParts.push(`${cb.header.toUpperCase()}:\n${subVars(cb.content)}`);
              const asdKeys = Object.keys(ansDescData).filter(k => {
                const s = ansDescData[k];
                return s.description.trim() || s.constraints.trim() || s.outcome.trim() || s.howTo.trim();
              });
              if (asdKeys.length > 0) {
                const asdLines = asdKeys.map(key => {
                  const s = ansDescData[key];
                  const parts = [`  [${key}]`];
                  if (s.description.trim()) parts.push(`    Description: ${subVars(s.description)}`);
                  if (s.constraints.trim()) parts.push(`    Constraints: ${subVars(s.constraints)}`);
                  if (s.outcome.trim())     parts.push(`    Outcome: ${subVars(s.outcome)}`);
                  if (s.howTo.trim())       parts.push(`    How to: ${subVars(s.howTo)}`);
                  return parts.join('\n');
                }).join('\n\n');
                promptParts.push(`ANSWER STRUCTURE FIELD DESCRIPTIONS:\n${asdLines}`);
              }
              const instructionText = promptParts.join('\n\n');
              // final_validation always sits just before SOURCE PAYLOAD
              const fvText = fts(inst.final_validation);
              const finalValidationText = fvText.trim()
                ? `FINAL VALIDATION:\n${subVars(fvText)}`
                : '';

              // Answer structure payload
              let answerStructText = '';
              try {
                if (form.answer_structure.trim())
                  answerStructText = `ANSWER STRUCTURE PAYLOAD (output must match this schema exactly):\n${JSON.stringify(normalizeStepwiseKeys(JSON.parse(form.answer_structure), true), null, 2)}`;
              } catch { answerStructText = form.answer_structure; }

              // Final Payload — full combined prompt the AI receives
              const finalPayload = [
                instructionText,
                finalValidationText,
                sourceJson ? `SOURCE PAYLOAD:\n${sourceJson}` : '',
                answerStructText,
              ].filter(Boolean).join('\n\n');

              const AI_SUBTABS = [
                { id: 'instruction' as const, label: 'Instruction Payload' },
                { id: 'source'      as const, label: 'Source Payload' },
                { id: 'answer'      as const, label: 'Answer Structure Payload' },
                { id: 'final'       as const, label: 'Final Payload' },
              ];

              const Empty: React.FC<{ msg: string }> = ({ msg }) => (
                <div className="flex-1 flex items-center justify-center py-20 px-8 text-center">
                  <p className="text-sm text-slate-400">{msg}</p>
                </div>
              );

              return (
                <div className="flex flex-col flex-1 min-h-0">
                  {/* Sub-tab bar */}
                  <div className="shrink-0 flex items-center gap-1 px-6 border-b border-slate-100 bg-slate-50/60">
                    {AI_SUBTABS.map(st => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setAiPayloadTab(st.id)}
                        className={`relative px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          aiPayloadTab === st.id ? 'text-amber-600' : 'text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        {st.label}
                        {aiPayloadTab === st.id && (
                          <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-500 rounded-full" />
                        )}
                      </button>
                    ))}
                  </div>

                  {/* Instruction Payload */}
                  {aiPayloadTab === 'instruction' && (
                    instructionText.trim()
                      ? <pre className="flex-1 min-h-0 overflow-auto px-6 py-5 text-xs font-mono text-slate-700 leading-relaxed whitespace-pre-wrap break-words">{instructionText}</pre>
                      : <Empty msg="No instruction payload yet — add blocks in the Instruction Payload tab." />
                  )}

                  {/* Source Payload */}
                  {aiPayloadTab === 'source' && (
                    sourceJson.trim()
                      ? (
                        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                          <pre className="flex-1 min-h-0 overflow-auto px-6 py-5 text-xs font-mono text-slate-700 leading-relaxed whitespace-pre-wrap break-words">{`SOURCE PAYLOAD:\n${sourceJson}`}</pre>
                        </div>
                      )
                      : (
                        <div className="flex-1 flex flex-col items-center justify-center gap-4 py-16 px-8 text-center">
                          <div>
                            <p className="text-sm font-semibold text-slate-600 mb-1">No source content</p>
                            <p className="text-xs text-slate-400 leading-relaxed">
                              {chapterInfo
                                ? 'This chapter has no topics in Aura_Chapters.contents.'
                                : 'No chapter selected — source content unavailable.'}
                            </p>
                          </div>
                          {subjectId && (
                            <button
                              type="button"
                              onClick={() => setBibSourceOpen(true)}
                              className="flex items-center gap-2 px-4 h-9 rounded-xl text-sm font-semibold bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-200 hover:opacity-90 transition-all"
                            >
                              <BookOpen size={14} strokeWidth={2.5} />
                              Load from Bibliography
                            </button>
                          )}
                        </div>
                      )
                  )}

                  {/* Answer Structure Payload */}
                  {aiPayloadTab === 'answer' && (
                    answerStructText.trim()
                      ? <pre className="flex-1 min-h-0 overflow-auto px-6 py-5 text-xs font-mono text-slate-700 leading-relaxed whitespace-pre-wrap break-words">{answerStructText}</pre>
                      : <Empty msg="No answer structure yet — add JSON in the Answer Structure tab." />
                  )}

                  {/* Final Payload — full combined prompt sent to the AI */}
                  {aiPayloadTab === 'final' && (
                    finalPayload.trim()
                      ? <pre className="flex-1 min-h-0 overflow-auto px-6 py-5 text-xs font-mono text-slate-700 leading-relaxed whitespace-pre-wrap break-words">{finalPayload}</pre>
                      : <Empty msg="Nothing to preview yet — fill in the Instruction Payload and Answer Structure tabs first." />
                  )}
                </div>
              );
            })()}

          </div>
        </div>
      ) : (
        /* EXISTING CENTERED PANEL for persona list / generate view */
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            key="list"
            initial={{ opacity: 0, scale: 0.95, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl shadow-black/15 overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 pt-6 pb-4 border-b border-slate-100 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-md shadow-amber-200">
                  <Sparkles size={18} className="text-white" strokeWidth={2} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-800">Generate Content</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Choose a persona to run</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button type="button" onClick={openCreate} className="flex items-center gap-1.5 px-3 h-8 rounded-xl text-xs font-semibold text-amber-600 bg-amber-50 hover:bg-amber-100 transition-colors">
                  <Plus size={13} strokeWidth={2.5} /> Add Persona
                </button>
                <button type="button" onClick={onClose} className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
                  <X size={16} />
                </button>
              </div>
            </div>
            {/* Persona list — grouped accordion */}
            <div className="px-6 py-4 max-h-96 overflow-y-auto space-y-2">
              {loadingPersonas && (
                <div className="flex items-center justify-center py-10 text-slate-400">
                  <Loader2 size={20} className="animate-spin mr-2" />
                  <span className="text-sm">Loading personas…</span>
                </div>
              )}
              {!loadingPersonas && personas.length === 0 && (
                <div className="text-center py-10">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-3"><Bot size={22} className="text-slate-400" /></div>
                  <p className="text-sm font-medium text-slate-600">No personas yet</p>
                  <p className="text-xs text-slate-400 mt-1">Personas will appear here once created</p>
                </div>
              )}
              {!loadingPersonas && (() => {
                // Group personas by persona name, preserving first-seen order
                const groups: { personaName: string; variants: Persona[] }[] = [];
                const seenGroups = new Map<string, number>();
                for (const p of personas) {
                  const existing = seenGroups.get(p.persona);
                  if (existing !== undefined) {
                    groups[existing].variants.push(p);
                  } else {
                    seenGroups.set(p.persona, groups.length);
                    groups.push({ personaName: p.persona, variants: [p] });
                  }
                }
                return groups.map(group => {
                  const isExpanded = expandedPersonas.has(group.personaName);
                  return (
                    <div key={group.personaName} className="rounded-2xl border border-slate-100 bg-white overflow-hidden">
                      {/* Persona group header */}
                      <button
                        type="button"
                        onClick={() => setExpandedPersonas(prev => {
                          const next = new Set(prev);
                          if (next.has(group.personaName)) next.delete(group.personaName);
                          else next.add(group.personaName);
                          return next;
                        })}
                        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 transition-colors"
                      >
                        <div className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-sm flex-shrink-0 bg-gradient-to-br from-amber-400 to-orange-500">
                          {group.personaName.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-slate-800">{group.personaName}</p>
                          {(() => {
                            const types = [...new Set(group.variants.map(v => v.type).filter(Boolean))];
                            return types.length > 0 ? <p className="text-xs text-amber-600 font-medium mt-0.5">{types.join(' · ')}</p> : null;
                          })()}
                        </div>
                        <ChevronDown size={15} className={`text-slate-400 flex-shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                      </button>
                      {/* Variants — animated slide */}
                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            key="variants"
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2, ease: 'easeInOut' }}
                            className="overflow-hidden"
                          >
                            <div className="px-3 py-3 bg-slate-50 flex flex-col gap-2">
                              {group.variants.map((p, vi) => {
                                const isOwner = currentUserId !== null && p.created_by === currentUserId;
                                const isConfirmingDelete = confirmDeleteId === p.id;
                                const isSelected = selected?.id === p.id;
                                return (
                                  <div key={p.id} className={`flex items-center gap-2 pl-3 pr-3 py-2.5 rounded-xl border-2 transition-all ${isSelected ? 'border-amber-400 bg-amber-50 shadow-sm shadow-amber-100' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                                    <button
                                      type="button"
                                      onClick={() => setSelected(p)}
                                      className="flex-1 flex items-center gap-2.5 text-left min-w-0"
                                    >
                                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-sm font-bold flex-shrink-0 ${isSelected ? 'bg-amber-400 text-white' : 'bg-slate-100 text-slate-500'}`}>{vi + 1}</div>
                                      <div className="min-w-0">
                                        <p className={`text-sm font-medium truncate ${isSelected ? 'text-amber-700' : 'text-slate-700'}`}>{p.variant}</p>
                                        {p.task && <p className="text-xs text-amber-500 truncate">{p.task}</p>}
                                      </div>
                                      {isSelected && <ChevronRight size={13} className="text-amber-500 flex-shrink-0 ml-auto" />}
                                    </button>
                                    <div className="flex items-center gap-1 flex-shrink-0">
                                      <button
                                        type="button"
                                        title="Copy final AI payload"
                                        onClick={async (e) => {
                                          e.stopPropagation();
                                          try {
                                            await navigator.clipboard.writeText(buildPersonaPrompt(p, nationality, totalQuestions));
                                            setCopiedPersonaId(p.id);
                                            setTimeout(() => setCopiedPersonaId(id => id === p.id ? null : id), 2000);
                                          } catch {}
                                        }}
                                        className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors text-slate-400 hover:text-indigo-600 hover:bg-indigo-50"
                                      >
                                        {copiedPersonaId === p.id ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                                      </button>
                                      {isOwner && (
                                        <>
                                          {isConfirmingDelete ? (
                                            <>
                                              <span className="text-xs text-slate-500 mr-1">Delete?</span>
                                              <button type="button" disabled={deletingId === p.id} onClick={() => handleDelete(p.id)} className="px-2 h-7 rounded-lg text-xs font-semibold bg-red-500 text-white hover:bg-red-600 disabled:opacity-50 transition-colors flex items-center gap-1">
                                                {deletingId === p.id ? <Loader2 size={11} className="animate-spin" /> : 'Yes'}
                                              </button>
                                              <button type="button" onClick={() => setConfirmDeleteId(null)} className="px-2 h-7 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors">No</button>
                                            </>
                                          ) : (
                                            <>
                                              <button type="button" onClick={() => openEdit(p)} className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors" title="Edit persona"><Pencil size={12} /></button>
                                              <button type="button" onClick={() => setConfirmDeleteId(p.id)} className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors" title="Delete"><Trash2 size={12} /></button>
                                            </>
                                          )}
                                        </>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                });
              })()}
            </div>
            {/* Nationality + Questions config */}
            {selected && (
              <div className="px-6 py-4 border-t border-slate-100 flex flex-col gap-4">
                {/* Row: Nationality + Total Questions side by side */}
                {(() => {
                  const showQuestions = selected?.type === 'General' || selected?.type === 'Questions';
                  return (
                    <div className={`grid gap-3 ${showQuestions ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      <div>
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1.5">Nationality Context</label>
                        <div className="relative">
                          <button type="button" onClick={() => setNationalityOpen(o => !o)} className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 flex items-center justify-between hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-400 transition-colors">
                            <span>{nationality}</span>
                            <ChevronDown size={14} className={`text-slate-400 transition-transform ${nationalityOpen ? 'rotate-180' : ''}`} />
                          </button>
                          {nationalityOpen && (
                            <div className="absolute bottom-full left-0 right-0 mb-1 bg-white border border-slate-200 rounded-xl shadow-lg z-10 max-h-48 overflow-y-auto">
                              {NATIONALITIES.map(n => (
                                <button key={n} type="button" onClick={() => { setNationality(n); setNationalityOpen(false); }} className={`w-full text-left px-3 py-2 text-sm transition-colors ${nationality === n ? 'bg-amber-50 text-amber-700 font-medium' : 'text-slate-700 hover:bg-slate-50'}`}>{n}</button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      {showQuestions && (
                        <div>
                          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1.5">Total Questions</label>
                          <input
                            type="number"
                            min={1}
                            value={totalQuestions}
                            onChange={e => setTotalQuestions(e.target.value)}
                            placeholder="e.g. 10"
                            className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-400 hover:border-slate-300 transition-colors placeholder:text-slate-300"
                          />
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <button type="button" onClick={onClose} className="px-4 h-9 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors">Cancel</button>
              <button type="button" disabled={!selected || generating} onClick={() => selected && onGenerate(selected, nationality, parseInt(totalQuestions) || 0, bibContent)} className="px-5 h-9 rounded-xl text-sm font-semibold bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm hover:shadow-md hover:from-amber-500 hover:to-orange-600 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center gap-2">
                {generating ? <><Loader2 size={14} className="animate-spin" /> Generating…</> : <><Sparkles size={14} /> Generate</>}
              </button>
            </div>
          </motion.div>
        </div>
      )}
      {/* View Payload modal — chapter source data */}
      {payloadPreviewOpen && (
        <div className="fixed inset-0 z-[100000] flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setPayloadPreviewOpen(false)} />
          <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl shadow-black/20 flex flex-col max-h-[85vh]">
            <div className="shrink-0 px-6 py-4 border-b border-slate-100 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                <Eye size={16} className="text-slate-600" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-bold text-slate-800">Chapter Content Payload</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">Source data that will be injected into template variables</p>
              </div>
              <button type="button" onClick={() => setPayloadPreviewOpen(false)} className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
                <X size={15} />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto">
              <ContentPayloadView chapterInfo={chapterInfo} />
            </div>
          </div>
        </div>
      )}
      {/* Insert dropdown for Instruction Payload blocks */}
      {insertOpenIdx !== null && insertPos && (
        <div
          ref={insertDropdownRef}
          style={{ position: 'fixed', top: insertPos.top, right: insertPos.right, zIndex: 99999 }}
          className="w-64 bg-white rounded-xl shadow-2xl shadow-black/15 border border-slate-200 py-1"
        >
          <div className="px-3 py-1.5 border-b border-slate-100">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Context variables</span>
          </div>
          {TEMPLATE_VARS.map(v => (
            <button
              key={v}
              type="button"
              onClick={() => { insertVariable(insertOpenIdx, v); }}
              className="w-full flex items-center px-3 py-2 text-left hover:bg-slate-50 transition-colors"
            >
              <span className="text-[11px] font-mono text-slate-600">{v}</span>
            </button>
          ))}
          <div className="px-3 py-1.5 border-t border-slate-100 mt-1">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Snippets</span>
          </div>
          <button
            type="button"
            onClick={() => { insertVariable(insertOpenIdx, TITLE_SNIPPET); }}
            className="w-full flex flex-col items-start px-3 py-2 text-left hover:bg-slate-50 transition-colors"
          >
            <span className="text-[11px] font-semibold text-slate-700">Topics</span>
            <span className="text-[10px] text-slate-400 leading-snug mt-0.5 line-clamp-2">From the Source Payload, for every title in `Topics`, retrieve its `content` and `comment` from `Material`…</span>
          </button>
          <button
            type="button"
            onClick={() => { insertVariable(insertOpenIdx, CONTENT_SNIPPET); }}
            className="w-full flex flex-col items-start px-3 py-2 text-left hover:bg-slate-50 transition-colors"
          >
            <span className="text-[11px] font-semibold text-slate-700">Material</span>
            <span className="text-[10px] text-slate-400 leading-snug mt-0.5 line-clamp-2">From the Source Payload, using full `content` and `comment` across all topics in `Material`…</span>
          </button>
        </div>
      )}
      {/* Answer structure key view modal */}
      {ansViewKey && (() => {
        let keyValue: unknown = undefined;
        try { keyValue = JSON.parse(form.answer_structure)?.[ansViewKey]; } catch {}

        const renderValue = (val: unknown, depth = 0): React.ReactNode => {
          if (val === null || val === undefined) return <span className="text-slate-400 italic text-xs">null</span>;
          if (typeof val !== 'object') {
            const s = String(val);
            return <span className="text-amber-700 text-xs font-mono">{s}</span>;
          }
          if (Array.isArray(val)) {
            if (val.length === 0) return <span className="text-slate-400 text-xs font-mono">[]</span>;
            return (
              <div className="flex flex-col gap-1 pl-3 border-l-2 border-slate-100 mt-1">
                {val.map((item, idx) => (
                  <div key={idx} className="flex items-start gap-1.5">
                    <span className="text-[10px] text-slate-300 font-mono mt-0.5">[{idx}]</span>
                    <div>{renderValue(item, depth + 1)}</div>
                  </div>
                ))}
              </div>
            );
          }
          const entries = Object.entries(val as Record<string, unknown>);
          if (entries.length === 0) return <span className="text-slate-400 text-xs font-mono">{'{}'}</span>;
          return (
            <div className={`flex flex-col gap-2 ${depth > 0 ? 'pl-3 border-l-2 border-slate-100 mt-1' : ''}`}>
              {entries.map(([k, v]) => (
                <div key={k} className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${depth === 0 ? 'bg-amber-400' : 'bg-slate-300'}`} />
                    <span className={`font-mono font-semibold ${depth === 0 ? 'text-sm text-slate-800' : 'text-xs text-slate-600'}`}>{k}</span>
                    {(typeof v !== 'object' || v === null) && (
                      <span className="text-slate-300 text-xs">—</span>
                    )}
                    {(typeof v !== 'object' || v === null) && renderValue(v, depth + 1)}
                  </div>
                  {v !== null && typeof v === 'object' && renderValue(v, depth + 1)}
                </div>
              ))}
            </div>
          );
        };

        return (
          <div className="fixed inset-0 z-[100000] flex items-center justify-center p-6">
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setAnsViewKey(null)} />
            <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl shadow-black/20 overflow-hidden">
              {/* header */}
              <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                  <FileJson size={14} className="text-amber-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Answer Structure Field</p>
                  <h3 className="text-sm font-bold text-slate-800 font-mono truncate">{ansViewKey}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setAnsViewKey(null)}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors shrink-0"
                >
                  <X size={14} />
                </button>
              </div>
              {/* content */}
              <div className="px-5 py-4 max-h-96 overflow-y-auto">
                {keyValue === undefined ? (
                  <p className="text-sm text-slate-400 italic">No structure defined for this field.</p>
                ) : (
                  renderValue(keyValue)
                )}
              </div>
            </div>
          </div>
        );
      })()}
      {/* For sub-header dropdown */}
      {ansForTarget && ansForPos && (() => {
        const subKeys = getAnsSubKeys(ansForTarget);
        return (
          <div
            ref={ansForDropdownRef}
            style={{ position: 'fixed', top: ansForPos.top, right: ansForPos.right, zIndex: 99999 }}
            className="w-52 bg-white rounded-xl shadow-2xl shadow-black/15 border border-slate-200 py-1"
          >
            <div className="px-3 py-1.5 border-b border-slate-100">
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Sub-fields of <span className="text-emerald-600 font-mono">{ansForTarget}</span></span>
            </div>
            {subKeys.map(sub => (
              <button
                key={sub}
                type="button"
                onClick={() => insertForSubHeader(ansForTarget, sub)}
                className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-slate-50 transition-colors"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                <span className="text-[11px] font-mono text-slate-700">{sub}</span>
                <span className="ml-auto text-[10px] text-slate-400 truncate">→ For {sub} under {ansForTarget}</span>
              </button>
            ))}
          </div>
        );
      })()}
      {/* Insert dropdown for Answer Structure Description sections */}
      {ansInsertTarget && ansInsertPos && (
        <div
          ref={ansInsertDropdownRef}
          style={{ position: 'fixed', top: ansInsertPos.top, right: ansInsertPos.right, zIndex: 99999 }}
          className="w-64 bg-white rounded-xl shadow-2xl shadow-black/15 border border-slate-200 py-1"
        >
          <div className="px-3 py-1.5 border-b border-slate-100">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Context variables</span>
          </div>
          {TEMPLATE_VARS.map(v => (
            <button
              key={v}
              type="button"
              onClick={() => { insertVariableInAns(ansInsertTarget.key, ansInsertTarget.section, v); }}
              className="w-full flex items-center px-3 py-2 text-left hover:bg-slate-50 transition-colors"
            >
              <span className="text-[11px] font-mono text-slate-600">{v}</span>
            </button>
          ))}
          <div className="px-3 py-1.5 border-t border-slate-100 mt-1">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Snippets</span>
          </div>
          <button
            type="button"
            onClick={() => { insertVariableInAns(ansInsertTarget.key, ansInsertTarget.section, TITLE_SNIPPET); }}
            className="w-full flex flex-col items-start px-3 py-2 text-left hover:bg-slate-50 transition-colors"
          >
            <span className="text-[11px] font-semibold text-slate-700">Topics</span>
            <span className="text-[10px] text-slate-400 leading-snug mt-0.5 line-clamp-2">From the Source Payload, for every title in `Topics`, retrieve its `content` and `comment` from `Material`…</span>
          </button>
          <button
            type="button"
            onClick={() => { insertVariableInAns(ansInsertTarget.key, ansInsertTarget.section, CONTENT_SNIPPET); }}
            className="w-full flex flex-col items-start px-3 py-2 text-left hover:bg-slate-50 transition-colors"
          >
            <span className="text-[11px] font-semibold text-slate-700">Material</span>
            <span className="text-[10px] text-slate-400 leading-snug mt-0.5 line-clamp-2">From the Source Payload, using full `content` and `comment` across all topics in `Material`…</span>
          </button>
        </div>
      )}

      {/* JSON payload side panel */}
      <AnimatePresence>
        {jsonPayloadOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[70] bg-slate-900/40 backdrop-blur-sm"
              onClick={() => { setJsonPayloadOpen(false); setJsonPayloadRaw(''); setJsonPayloadErr(null); }}
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="fixed right-0 top-0 bottom-0 z-[71] w-full max-w-[480px] bg-white shadow-2xl flex flex-col"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 flex-shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
                    <FileJson size={16} strokeWidth={2.5} />
                  </div>
                  <h2 className="text-lg font-bold text-slate-800">Instruction Payload JSON</h2>
                </div>
                <button
                  type="button"
                  onClick={() => { setJsonPayloadOpen(false); setJsonPayloadRaw(''); setJsonPayloadErr(null); }}
                  className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Tabs */}
              <div className="flex-shrink-0 flex items-center gap-1 px-6 pt-3 pb-0 border-b border-slate-100">
                {(['prepare', 'view', 'render'] as const).map(tab => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setJsonPayloadTab(tab)}
                    className={`h-8 px-4 text-xs font-bold transition-colors relative capitalize ${
                      jsonPayloadTab === tab
                        ? 'text-amber-600'
                        : 'text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    {tab.charAt(0).toUpperCase() + tab.slice(1)}
                    {jsonPayloadTab === tab && (
                      <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-500 rounded-full" />
                    )}
                  </button>
                ))}
              </div>

              {/* Prepare tab */}
              {jsonPayloadTab === 'prepare' && (
                <div className="flex-1 overflow-y-auto px-6 py-6 flex flex-col gap-6">
                  <div>
                    <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1.5">Purpose</label>
                    <p className="text-xs text-slate-400 mb-2 leading-relaxed">Describe what this persona is designed to generate.</p>
                    <textarea
                      value={form.purpose}
                      onChange={e => setForm(f => ({ ...f, purpose: e.target.value }))}
                      placeholder="e.g. Generates curriculum-aligned learning notes from chapter source material."
                      rows={4}
                      className="w-full px-3 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-transparent resize-none leading-relaxed"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1.5">Sample</label>
                    <p className="text-xs text-slate-400 mb-2 leading-relaxed">An example of what the AI should produce — used as a reference when building the instruction payload.</p>
                    <textarea
                      value={form.sample}
                      onChange={e => setForm(f => ({ ...f, sample: e.target.value }))}
                      placeholder="Paste or write a representative sample of the expected AI output here…"
                      rows={5}
                      className="w-full px-3 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-transparent resize-none leading-relaxed"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1.5">Source</label>
                    <p className="text-xs text-slate-400 mb-3 leading-relaxed">The data source the AI will read when this persona runs. Determines what source payload is attached to the prompt and which guide is copied.</p>
                    <div className="flex flex-col gap-2.5">
                      {([
                        { value: 'chapter_data', label: 'Chapter Data', desc: 'Reads Topics, Material, content, and comment from the chapter.' },
                        { value: 'raw_data',     label: 'Raw Data',     desc: 'Reads from unstructured raw text input (coming soon).' },
                      ] as const).map(opt => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setForm(f => ({ ...f, source: opt.value }))}
                          className={`flex flex-col gap-1 px-4 py-3.5 rounded-xl border-2 text-left transition-all ${
                            form.source === opt.value
                              ? 'border-amber-400 bg-amber-50'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <span className={`text-sm font-bold ${form.source === opt.value ? 'text-amber-700' : 'text-slate-700'}`}>
                            {opt.label}
                          </span>
                          <span className="text-xs text-slate-500 leading-snug">{opt.desc}</span>
                        </button>
                      ))}
                    </div>

                    {form.source === 'chapter_data' && (
                      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5">
                        <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-2">Fixed SOURCE PAYLOAD headers</p>
                        <p className="text-xs text-slate-500 leading-relaxed mb-2.5">
                          These keys are always present in the source payload the AI receives. Reference them exactly as shown — do not rename them in your instruction.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {['Topics', 'Material', 'content', 'comment'].map(h => (
                            <span key={h} className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-mono text-amber-700 font-semibold">{h}</span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* View tab */}
              {jsonPayloadTab === 'view' && (
                <div className="flex-1 flex flex-col min-h-0">
                  <div className="flex items-center justify-between px-6 py-3 border-b border-slate-100 flex-shrink-0">
                    <p className="text-xs text-slate-400 font-medium">
                      Guide for generating this payload — copy and paste into your AI prompt.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(activeGuide)}
                      title="Copy guide"
                      className="flex items-center gap-1.5 px-3 h-7 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors flex-shrink-0"
                    >
                      <Copy size={12} strokeWidth={2.5} /> Copy
                    </button>
                  </div>
                  <pre className="flex-1 overflow-y-auto px-6 py-5 text-[11px] font-mono text-slate-600 leading-relaxed whitespace-pre-wrap break-words bg-slate-50">
                    {activeGuide}
                  </pre>
                </div>
              )}

              {/* Render tab */}
              {jsonPayloadTab === 'render' && (
                <div className="flex-1 flex flex-col px-6 py-5 min-h-0">
                  <div className="flex items-center justify-end mb-2 shrink-0">
                    <label className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg text-[11px] font-semibold bg-white text-slate-600 hover:text-slate-900 border border-slate-200 hover:border-slate-300 transition-colors shadow-sm cursor-pointer">
                      <FileJson size={12} strokeWidth={2} />
                      Upload JSON
                      <input
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={e => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = ev => {
                            setJsonPayloadRaw(ev.target?.result as string ?? '');
                            setJsonPayloadErr(null);
                          };
                          reader.readAsText(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  <textarea
                    value={jsonPayloadRaw}
                    onChange={e => { setJsonPayloadRaw(e.target.value); setJsonPayloadErr(null); }}
                    spellCheck={false}
                    placeholder={'{\n  "instruction": {\n    "persona": ["..."],\n    "objective": ["..."],\n    "constraints": ["...", "..."],\n    "custom": [{ "header": "Section", "content": "..." }],\n    "final_validation": ["..."]\n  }\n}'}
                    className="flex-1 w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50 outline-none text-xs font-mono text-slate-700 focus:border-amber-400 focus:ring-2 focus:ring-amber-100 resize-none transition-all"
                  />
                  {jsonPayloadErr && (
                    <p className="mt-2 text-[11px] text-rose-500 font-medium flex items-center gap-1 flex-shrink-0">
                      <AlertCircle size={11} /> {jsonPayloadErr}
                    </p>
                  )}
                </div>
              )}

              {/* Footer */}
              <div className="flex-shrink-0 px-6 py-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => { setJsonPayloadOpen(false); setJsonPayloadRaw(''); setJsonPayloadErr(null); }}
                  className="h-10 px-4 rounded-xl font-bold text-sm text-slate-500 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                {jsonPayloadTab === 'prepare' && (
                  <button
                    type="button"
                    onClick={() => setJsonPayloadTab('view')}
                    className="h-10 px-5 rounded-xl font-bold text-sm bg-amber-500 text-white hover:bg-amber-600 active:scale-95 transition-all"
                  >
                    Next →
                  </button>
                )}
                {jsonPayloadTab === 'view' && (
                  <button
                    type="button"
                    onClick={() => setJsonPayloadTab('render')}
                    className="h-10 px-5 rounded-xl font-bold text-sm bg-amber-500 text-white hover:bg-amber-600 active:scale-95 transition-all"
                  >
                    Next →
                  </button>
                )}
                {jsonPayloadTab === 'render' && (
                  <button
                    type="button"
                    onClick={applyJsonPayload}
                    disabled={!jsonPayloadRaw.trim()}
                    className="h-10 px-5 rounded-xl font-bold text-sm bg-amber-500 text-white hover:bg-amber-600 disabled:opacity-40 active:scale-95 transition-all"
                  >
                    Apply
                  </button>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {subjectId && (
        <BibSelectSourceModal
          open={bibSourceOpen}
          subjectId={subjectId}
          onSelect={handleBibSourceSelect}
          onClose={() => setBibSourceOpen(false)}
        />
      )}
    </>,
    document.body,
  );
};

// ---------- Insert-variable portal (rendered at body level to escape modal overflow) ----------
// ---------- Share Button ----------
const ShareButton: React.FC<{ resources: { id: string; title: string }[] }> = ({ resources }) => {
  const [copied, setCopied] = useState(false);
  const canShare = resources.length > 0;

  const handleShare = async () => {
    if (!canShare) return;
    const base = 'https://auraoce.figma.site';
    const url = `${base}/preview/resource/${resources[0].id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // fallback: open in new tab so teacher can copy manually
      window.open(url, '_blank');
    }
  };

  return (
    <motion.button
      whileTap={{ scale: 0.95 }}
      disabled={!canShare}
      title={canShare ? 'Copy shareable preview link' : 'Generate AI content first to share'}
      onClick={handleShare}
      className={`relative flex items-center justify-center w-10 h-10 rounded-xl transition-all flex-shrink-0 ${
        canShare
          ? 'bg-white text-slate-600 border border-slate-200 hover:border-indigo-300 hover:text-indigo-600 shadow-sm'
          : 'bg-slate-100 text-slate-300 border border-slate-200 cursor-not-allowed'
      }`}
    >
      <AnimatePresence mode="wait">
        {copied ? (
          <motion.span key="check" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
            <Check size={16} className="text-emerald-500" strokeWidth={2.5} />
          </motion.span>
        ) : (
          <motion.span key="share" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
            <Link size={16} strokeWidth={2.5} />
          </motion.span>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {copied && (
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
  );
};

// ---------- Resource Card ----------
const ResourceCard: React.FC<{
  resource: DraftResource;
  index: number;
  onChange: (r: DraftResource) => void;
  onRemove: () => void;
  onAiContent: () => void;
  aiLoading?: boolean;
}> = ({ resource, index, onChange, onRemove, onAiContent, aiLoading }) => {
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const format = resourceFormat(textToContent(resource.contentText));
  const resolvedUrl = extractUrl(textToContent(resource.contentText));
  const isJson = (() => {
    const t = resource.contentText.trim();
    return t.startsWith('{') || t.startsWith('[');
  })();
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = React.useState(false);
  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadToR2(file, 'Resource/Books');
      onChange({ ...resource, contentText: url, type: guessType(url) });
    } catch (err) {
      console.error('Resource upload failed', err);
      alert('Upload failed. Please try again.');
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
        className={inputCls}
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
      {/* URL row */}
      <div className="flex items-stretch gap-2">
        <span className={`w-9 h-9 rounded-xl flex items-center justify-center ring-1 flex-shrink-0 self-center ${typeBadge(resource.type)}`}>
          {typeIcon(resource.type, 16)}
        </span>
        {isJson ? (
          <textarea
            value={resource.contentText}
            onChange={e => {
              const contentText = e.target.value;
              const url = extractUrl(textToContent(contentText));
              onChange({ ...resource, contentText, type: url ? guessType(url) : resource.type });
            }}
            placeholder='{"url": "https://...", "...": "..."}'
            rows={4}
            className={inputCls + ' font-mono text-xs resize-y'}
          />
        ) : (
          <input
            value={resource.contentText}
            onChange={e => {
              const contentText = e.target.value;
              const url = extractUrl(textToContent(contentText));
              onChange({ ...resource, contentText, type: url ? guessType(url) : resource.type });
            }}
            placeholder="https://drive.google.com/... or paste JSON"
            className={inputCls + ' font-mono'}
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
            onClick={onAiContent}
            disabled={aiLoading}
            aria-label="Generate content with AI"
            className="w-9 h-8 rounded-lg flex items-center justify-center bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm hover:shadow-md hover:from-amber-500 hover:to-orange-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            {aiLoading
              ? <Loader2 size={12} className="animate-spin" />
              : <Sparkles size={12} strokeWidth={2} />}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            aria-label="Upload document file"
            title="Upload a file (PDF, Word, PowerPoint, Excel, txt, md)"
            className="w-9 h-8 rounded-lg flex items-center justify-center bg-slate-100 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-200 hover:text-amber-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            {uploading
              ? <Loader2 size={12} className="animate-spin" />
              : <Upload size={12} strokeWidth={2} />}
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

      {/* Type toggle */}
      <div className="flex flex-wrap items-center gap-1.5">
        {format && <button type="button" onClick={() => setFieldsOpen(true)} className="flex h-7 items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"><Pencil size={12} /> Edit fields</button>}
        {!resource.contentText.trim() && (['legacy', 'stepwise', 'concept-mapping'] as ResourceFormat[]).map(kind => <button type="button" key={kind} onClick={() => { onChange({ ...resource, contentText: JSON.stringify(newResourceContent(kind), null, 2) }); }} className="h-7 rounded-lg bg-amber-50 px-2.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100">{kind === 'stepwise' ? 'StepWise' : kind === 'concept-mapping' ? 'Concept Mapping' : 'Legacy'} template</button>)}
        {RES_TYPES.map(t => (
          <button
            key={t.value}
            type="button"
            onClick={() => onChange({ ...resource, type: t.value })}
            className={`px-2.5 h-7 rounded-lg text-[11px] font-bold transition-all ring-1 ${
              resource.type === t.value
                ? `${typeBadge(t.value)} ring-2`
                : 'bg-slate-50 text-slate-500 ring-slate-200 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Description */}
      <textarea
        value={resource.description}
        onChange={e => onChange({ ...resource, description: e.target.value })}
        placeholder="Short description for students (optional)"
        rows={2}
        className={inputCls + ' resize-none'}
      />
      {fieldsOpen && <ResourceFieldsEditor content={textToContent(resource.contentText)} title={resource.title} onClose={() => setFieldsOpen(false)} onApply={content => { onChange({ ...resource, contentText: JSON.stringify(content, null, 2) }); setFieldsOpen(false); }} />}
    </div>
  </div>
  );
};

// ---------- Resource Simulator (cartridge dispatcher) ----------

const ResourceSimulator: React.FC<{
  resource: DraftResource;
  onClose: () => void;
  onChange: (contentText: string) => void;
}> = ({ resource, onClose, onChange }) => {
  const [schemaEditing, setSchemaEditing] = useState(false);
  const [, startLocalTransition] = React.useTransition();
  const [editMode, setEditMode] = React.useState(false);
  const editContentRef = React.useRef<Record<string, any> | null>(null);

  const originalContent = React.useMemo(() => {
    try {
      return toDraftResource(JSON.parse(resource.contentText));
    } catch { return null; }
  }, [resource.contentText]);

  const definition = originalContent ? detectCartridge(originalContent) : null;
  const CartridgeComponent = definition?.component ?? null;

  // Gate the lazy component behind a local transition so its first render never
  // happens "synchronously" from React's perspective, regardless of how the
  // parent mounted us (createPortal can drop the parent's startTransition context).
  // undefined = pending (transition not yet committed), null = no cartridge matched
  const [readyCartridge, setReadyCartridge] = React.useState<
    React.LazyExoticComponent<React.FC<CartridgeProps>> | null | undefined
  >(undefined);

  React.useLayoutEffect(() => {
    startLocalTransition(() => setReadyCartridge(CartridgeComponent));
  // eslint-disable-next-line react-hooks/exhaustive-deps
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

  // JSX requires an uppercase identifier to render a stored component reference
  const ActiveCartridge = readyCartridge ?? null;

  return createPortal(
    <>
      <React.Suspense fallback={<Spinner />}>
        {!originalContent ? (
          <div className="fixed inset-0 z-50 bg-slate-950 flex items-center justify-center gap-4">
            <p className="text-white text-sm">Could not parse content JSON.</p>
            <button onClick={onClose} className="text-slate-400 hover:text-white"><X size={20} /></button>
          </div>
        ) : readyCartridge === undefined ? (
          // Local transition still pending (first mount or module loading)
          <Spinner />
        ) : !ActiveCartridge ? (
          <div className="fixed inset-0 z-50 bg-slate-950 flex items-center justify-center">
            <div className="bg-white/10 rounded-2xl p-6 text-center max-w-sm mx-4">
              <p className="text-white font-semibold mb-1">No cartridge matched</p>
              <p className="text-slate-400 text-sm mb-4">The content structure does not match any known cartridge.</p>
              <button onClick={onClose} className="px-4 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm transition-colors">Close</button>
            </div>
          </div>
        ) : (
          <ActiveCartridge
            content={originalContent}
            title={originalContent.title ?? resource.title}
            description={resource.description}
            onClose={onClose}
            isEditMode={editMode}
            onContentChange={updated => { editContentRef.current = updated; }}
          />
        )}
      </React.Suspense>

      {/* Edit / Done Editing toggle — floats above the cartridge */}
      <AnimatePresence mode="wait" initial={false}>
        {editMode ? (
          <motion.div
            key="edit-controls"
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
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
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
            onClick={() => setSchemaEditing(true)}
            className="fixed bottom-6 left-6 z-[70] flex items-center gap-2 h-10 px-4 rounded-2xl text-sm font-bold bg-slate-900/80 backdrop-blur text-white shadow-lg hover:bg-slate-800 transition-all"
          >
            <Pencil size={14} strokeWidth={2.5} /> Edit
          </motion.button>
        )}
      </AnimatePresence>
      {schemaEditing && <ResourceFieldsEditor content={originalContent} title={resource.title} onClose={() => setSchemaEditing(false)} onApply={content => { onChange(JSON.stringify(content, null, 2)); setSchemaEditing(false); }} />}
    </>,
    document.body
  );
};

// ---------- Main Component ----------
export const ResourceDetail: React.FC = () => {
  const { subjectId, unitId, chapterId } = useParams<{subjectId: string;
    unitId: string;
    chapterId: string;
  }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { setTitlebarSlot } = useOutletContext<RouterContextType>();

  const [chapterInfo, setChapterInfo] = useState<ChapterInfo | null>(null);
  const [resources, setResources] = useState<DraftResource[]>([]);
  const persistedResourceIds = React.useRef(new Set<string>());
  const [loading, setLoading] = useState(true);
  const [resourceLoadError, setResourceLoadError] = useState(false);
  const [savingResources, setSavingResources] = useState(false);
  const resourceSaveLock = React.useRef(false);
  const [saved, setSaved] = useState(false);
  const [chromeOpen, setChromeOpen] = useState(false);
  const [aiModalResourceId, setAiModalResourceId] = useState<string | null>(null);
  const [aiGeneratingId, setAiGeneratingId] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [simulatingResource, setSimulatingResource] = useState<DraftResource | null>(null);
  const [sourcePayloadOpen, setSourcePayloadOpen] = useState(false);

  useWalkthrough(WALKTHROUGHS.resourceAuthor);

  const importHref = `/subjects/${subjectId}/resources/${unitId}/${chapterId}/import`;

  // Load chapter info + existing resources, then layer on any imported drafts handed
  // off via location.state from the Import Resources page.
  const loadResources = useCallback(async () => {
    if (!chapterId) return;
    setLoading(true);
    setResourceLoadError(false);
    try {
    const [chapterRes, resourceRows] = await Promise.all([
      supabase
        .from('Aura_Chapters')
        .select('title, description, objectives, prerequisites, contents, Units:Aura_Units(title, Subjects:Aura_Subjects(name, grade))')
        .eq('id', chapterId)
        .single(),
      getResourcesByChapter(chapterId),
    ]);

    if (chapterRes.data) {
      const d = chapterRes.data as any;
      setChapterInfo({
        title: d.title || '',
        description: d.description || '',
        objectives: Array.isArray(d.objectives) ? d.objectives : [],
        prerequisites: Array.isArray(d.prerequisites) ? d.prerequisites : [],
        unitTitle: d.Units?.title || '',
        subjectName: d.Units?.Subjects?.name || '',
        grade: d.Units?.Subjects?.grade ?? null,
        extraContent: d.contents != null
          ? (typeof d.contents === 'string' ? d.contents : JSON.stringify(d.contents))
          : null,
      });
    }

    persistedResourceIds.current = new Set(resourceRows.map(resource => resource.id));
    const dbDrafts: DraftResource[] = resourceRows.map(r => ({
      id: r.id,
      title: r.title,
      description: r.description ?? '',
      contentText: contentToText(r.content),
      type: r.type,
    }));

    // Auto-seed from chapter data when no resources exist yet
    if (dbDrafts.length === 0 && chapterRes.data) {
      const d = chapterRes.data as any;
      dbDrafts.push({
        id: crypto.randomUUID(),
        title: d.title || '',
        description: d.description || '',
        contentText: '',
        type: 'COURSEBOOK',
      });
    }

    const state = location.state as
      | { importedResources?: { title: string; description: string; type: ResourceType; contentText: string }[]; importMode?: 'append' | 'replace' }
      | null;

    if (state?.importedResources?.length) {
      const importDrafts: DraftResource[] = state.importedResources.map(r => ({
        id: crypto.randomUUID(),
        title: r.title,
        description: r.description ?? '',
        contentText: r.contentText ?? '',
        type: r.type,
      }));
      setResources(state.importMode === 'replace' ? importDrafts : [...dbDrafts, ...importDrafts]);
      navigate(location.pathname, { replace: true, state: null });
    } else {
      // Hydrate any cached AI-generated content from localStorage
      const hydrated = dbDrafts.map(r => {
        if (r.contentText.trim().startsWith('{')) return r;
        try {
          const cached = localStorage.getItem(`aura_sim_${chapterId}_${r.id}`);
          if (cached) return { ...r, contentText: cached };
        } catch {}
        return r;
      });
      setResources(hydrated);
    }

    } catch (error) {
      setResourceLoadError(true);
      toast.error(error instanceof Error ? error.message : 'Resources could not be loaded. Retry before saving.');
    } finally {
      setLoading(false);
    }
  }, [chapterId]);

  useEffect(() => {
    loadResources();
  }, [loadResources]);

  const slow = useSlowLoad(loading);

  // Titlebar ? button
  useEffect(() => {
    if (!setTitlebarSlot) return;
    setTitlebarSlot(
      <button
        data-chrome-toggle
        onClick={() => setChromeOpen(v => !v)}
        aria-label="Chapter details"
        className={`relative w-10 h-10 flex items-center justify-center rounded-full transition-colors ${
          chromeOpen
            ? 'bg-amber-600 text-white shadow-md shadow-amber-200'
            : 'text-slate-500 hover:text-amber-600 hover:bg-amber-50'
        }`}
      >
        <HelpCircleIcon size={20} strokeWidth={2.25} />
      </button>,
    );
    return () => setTitlebarSlot(null);
  }, [setTitlebarSlot, chromeOpen]);

  useEffect(() => {
    if (!chromeOpen) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      if (t.closest('[data-chrome-toggle]') || t.closest('[data-chrome-panel]')) return;
      setChromeOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [chromeOpen]);

  const handleSave = useCallback(async () => {
    if (!chapterId || loading || resourceLoadError || resourceSaveLock.current) return;

    if (resources.some(resource => (persistedResourceIds.current.has(resource.id) || !!resource.title.trim() || !!resource.contentText.trim() || !!resource.description.trim()) && (!resource.title.trim() || !resource.contentText.trim()))) {
      toast.error('Each Resource needs a title and content. Complete it or use Remove to discard it.');
      return;
    }
    let valid: DraftResource[];
    try {
      valid = resources.filter(resource => resource.title.trim() && resource.contentText.trim()).map(resource => {
        const trimmed = resource.contentText.trim();
        const parsed = /^[\[{]/.test(trimmed) ? JSON.parse(trimmed) : trimmed;
        return { ...resource, contentText: contentToText(toStrictResource(parsed)) };
      });
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Resource JSON is invalid. Fix it before saving.'); return; }
    setResources(previous => previous.map(resource => {
      const normalized = valid.find(entry => entry.id === resource.id);
      return normalized ?? resource;
    }));

    resourceSaveLock.current = true;
    setSavingResources(true);
    setSaved(false);
    try {
    const result = await upsertResources(
      chapterId,
      valid.map((r, i) => ({
        id: r.id,
        title: r.title.trim(),
        description: r.description.trim() || null,
        content: textToContent(r.contentText),
        type: r.type,
        order_index: i,
      }))
    );

    if (!result.success) {
      toast.error(result.error ?? 'Resources could not be saved.');
      return;
    }
    persistedResourceIds.current = new Set(valid.map(resource => resource.id));

    // Ensure Published_Resources row exists
    const { data: pl, error: publishLookupError } = await supabase
      .from('Published_Resources')
      .select('id')
      .eq('chapter_id', chapterId)
      .maybeSingle();
    if (publishLookupError) {
      toast.error(`Resource content saved, but its publish status could not be checked: ${publishLookupError.message}`);
      return;
    }
    if (!pl) {
      const { error: publishInsertError } = await supabase.from('Published_Resources').insert({ chapter_id: chapterId, status: 'Draft' });
      if (publishInsertError) {
        toast.error(`Resource content saved, but its draft publish status could not be created: ${publishInsertError.message}`);
        return;
      }
    }

    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Resources could not be saved. Retry your save.');
    } finally {
      resourceSaveLock.current = false;
      setSavingResources(false);
    }
  }, [chapterId, resources, loading, resourceLoadError]);

  const addResource = () => setResources(prev => [...prev, blankDraft()]);

  const coursebookCount = resources.filter(r => r.type === 'COURSEBOOK').length;
  const textbookCount  = resources.filter(r => r.type === 'TEXTBOOK').length;
  const slidesCount    = resources.filter(r => r.type === 'SLIDES').length;
  const incomplete = resources.filter(r => !r.title.trim() || !r.contentText.trim()).length;

  const stats = [
    { label: 'Coursebook', value: coursebookCount, icon: <BookOpen size={13} strokeWidth={2.5} />, tone: 'text-indigo-600 bg-indigo-50' },
    { label: 'Textbook',   value: textbookCount,   icon: <BookMarked size={13} strokeWidth={2.5} />, tone: 'text-sky-600 bg-sky-50' },
    { label: 'Slides',     value: slidesCount,     icon: <Presentation size={13} strokeWidth={2.5} />, tone: 'text-amber-600 bg-amber-50' },
  ];

  if (resourceLoadError || (loading && slow)) {
    return <SlowLoadFallback onRetry={loadResources} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50/80 via-white to-white">
      <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 md:py-8 pb-32 md:pb-24">

        {/* Chapter Details Panel */}
        <AnimatePresence initial={false}>
          {chromeOpen && chapterInfo && (
            <motion.div
              key="chrome"
              data-chrome-panel
              initial={{ opacity: 0, height: 0, marginBottom: 0 }}
              animate={{ opacity: 1, height: 'auto', marginBottom: 24 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              transition={{ duration: 0.25 }}
              className="overflow-hidden"
            >
              <div className="relative bg-white rounded-[2rem] border border-slate-200/70 shadow-lg shadow-slate-200/30 overflow-hidden">
                <div className="p-6 md:p-8">
                  <div className="flex items-start gap-5">
                    <div className="relative w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-gradient-to-br from-amber-500 to-amber-600 text-white flex items-center justify-center shadow-lg shadow-amber-200 flex-shrink-0">
                      <Library size={28} strokeWidth={2.25} />
                      <span className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-gradient-to-br from-violet-500 to-indigo-500 text-white flex items-center justify-center border-[3px] border-white shadow-sm">
                        <Pencil size={10} strokeWidth={3} />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-700 text-[10px] font-bold uppercase tracking-wider">
                          Resource Library
                        </span>
                        {(chapterInfo.subjectName || chapterInfo.unitTitle) && (
                          <>
                            <span className="text-slate-300 text-[10px]">•</span>
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider truncate">
                              {chapterInfo.subjectName}{chapterInfo.unitTitle ? ` · ${chapterInfo.unitTitle}` : ''}
                            </span>
                          </>
                        )}
                      </div>
                      <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
                        {chapterInfo.title}
                      </h1>
                      {chapterInfo.description && (
                        <p className="text-sm text-slate-600 mt-2 leading-relaxed">{chapterInfo.description}</p>
                      )}
                    </div>
                  </div>

                  {(chapterInfo.objectives.length > 0 || chapterInfo.prerequisites.length > 0) && (
                    <div className="mt-6 pt-6 border-t border-slate-100 divide-y divide-slate-100">
                      {chapterInfo.objectives.length > 0 && (
                        <div className="w-full flex flex-col md:flex-row md:items-start gap-3 md:gap-5 py-4 first:pt-0">
                          <div className="flex items-center gap-2.5 flex-shrink-0 md:w-48 md:pt-1">
                            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-indigo-600 text-white flex items-center justify-center shadow-sm">
                              <Target size={13} strokeWidth={2.75} />
                            </span>
                            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-indigo-600">Learning Goals</p>
                          </div>
                          <ul className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                            {chapterInfo.objectives.map((o, i) => (
                              <li key={i} className="flex items-start gap-2 text-sm text-slate-700 leading-snug">
                                <span className="flex items-center justify-center w-4 h-4 rounded-md bg-indigo-100 text-indigo-600 mt-0.5 flex-shrink-0">
                                  <Check size={11} strokeWidth={3} />
                                </span>
                                <span>{o}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {chapterInfo.prerequisites.length > 0 && (
                        <div className="w-full flex flex-col md:flex-row md:items-start gap-3 md:gap-5 py-4 last:pb-0">
                          <div className="flex items-center gap-2.5 flex-shrink-0 md:w-48 md:pt-1">
                            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-500 to-violet-600 text-white flex items-center justify-center shadow-sm">
                              <Sparkles size={13} strokeWidth={2.75} />
                            </span>
                            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-violet-600">Prerequisites</p>
                          </div>
                          <ul className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                            {chapterInfo.prerequisites.map((o, i) => (
                              <li key={i} className="flex items-start gap-2.5 text-sm text-slate-700 leading-snug">
                                <span className="w-1.5 h-1.5 rounded-full bg-violet-500 mt-2 flex-shrink-0" />
                                <span>{o}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Sticky toolbar */}
        <div className="sticky top-3 z-30 mb-6" data-tour="author-toolbar">
          <div className="bg-white/85 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-200/40 p-2 flex items-center gap-2 flex-wrap">
            <div className="hidden sm:flex items-center gap-1 flex-1 min-w-0 overflow-x-auto">
              {stats.map(s => (
                <div key={s.label} className="flex items-center gap-2 px-3 h-10 rounded-xl bg-slate-50/80 border border-slate-100 flex-shrink-0 relative overflow-hidden">
                  {loading && (
                    <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/80 to-transparent pointer-events-none" />
                  )}
                  <span className={`w-6 h-6 rounded-lg flex items-center justify-center ${loading ? 'bg-slate-200/70' : s.tone}`}>{!loading && s.icon}</span>
                  <span className={`text-sm font-black ${loading ? 'bg-slate-200/70 rounded-full h-3 w-4 inline-block' : 'text-slate-900'}`}>{!loading && s.value}</span>
                  <span className={`text-[10px] uppercase font-bold tracking-wider ${loading ? 'bg-slate-200/70 rounded-full h-2.5 w-14' : 'text-slate-400'}`}>{!loading && s.label}</span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setSourcePayloadOpen(true)}
              aria-label="View chapter content payload"
              title="Content Payload"
              className="ml-auto flex items-center justify-center w-10 h-10 rounded-xl text-slate-600 border border-slate-200 hover:bg-slate-50 transition-colors flex-shrink-0"
            >
              <Eye size={17} strokeWidth={2.5} />
            </button>

            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={handleSave}
              data-tour="author-save"
              disabled={loading || savingResources || resourceLoadError}
              aria-label={savingResources ? 'Saving Resources' : saved ? 'Saved' : 'Save Resources'}
              className={`flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md transition-all flex-shrink-0 ${
                saved
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-200'
                  : 'bg-gradient-to-br from-slate-800 to-slate-950 shadow-slate-300 hover:shadow-lg'
              }`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {saved ? (
                  <motion.span key="check" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                    <Check size={17} strokeWidth={3} />
                  </motion.span>
                ) : (
                  <motion.span key="save" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                    <Save size={17} strokeWidth={2.5} />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>

            {(() => {
              const simulatable = resources.filter(r => r.contentText.trim().startsWith('{'));
              const canSim = simulatable.length > 0;
              return (
                <>
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    disabled={!canSim}
                    title={canSim ? 'Simulate student view' : 'Generate AI content first to simulate'}
                    onClick={() => {
                      startTransition(() => {
                        setSimulatingResource(simulatable[0]);
                      });
                    }}
                    className={`flex items-center justify-center w-10 h-10 rounded-xl transition-all flex-shrink-0 ${
                      canSim
                        ? 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-md shadow-indigo-200 hover:shadow-lg'
                        : 'bg-slate-100 text-slate-300 border border-slate-200 cursor-not-allowed'
                    }`}
                  >
                    <Play size={16} strokeWidth={2.5} />
                  </motion.button>

                  <ShareButton resources={simulatable} />
                </>
              );
            })()}

            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={() => navigate(importHref)}
              data-tour="author-import"
              aria-label="Import Resources from JSON"
              title="Import Resources from JSON"
              className="flex items-center justify-center w-10 h-10 rounded-xl text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-all flex-shrink-0"
            >
              <FileJson size={17} strokeWidth={2.5} />
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={addResource}
              data-tour="author-add"
              aria-label="Add Document"
              className="flex items-center justify-center w-10 h-10 rounded-xl text-white shadow-md shadow-amber-200 bg-gradient-to-br from-amber-500 to-amber-600 hover:shadow-lg transition-all flex-shrink-0"
            >
              <Plus size={17} strokeWidth={3} />
            </motion.button>
          </div>

          {/* Mobile stats toolbar (second row) */}
          <div className="sm:hidden mt-2 bg-white/85 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-200/40 p-2 flex items-center gap-1 overflow-x-auto">
            {stats.map(s => (
              <div key={s.label} className="flex items-center gap-2 px-3 h-10 rounded-xl bg-slate-50/80 border border-slate-100 flex-1 min-w-0 justify-center relative overflow-hidden">
                {loading && (
                  <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/80 to-transparent pointer-events-none" />
                )}
                <span className={`w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 ${loading ? 'bg-slate-200/70' : s.tone}`}>{!loading && s.icon}</span>
                <span className={`text-sm font-black ${loading ? 'bg-slate-200/70 rounded-full h-3 w-4 inline-block' : 'text-slate-900'}`}>{!loading && s.value}</span>
              </div>
            ))}
          </div>
        </div>


        {/* Resource list */}
        <div className="space-y-3" data-resource-list data-tour="author-content">
          {loading && Array.from({ length: 3 }).map((_, i) => <SkeletonResourceCard key={`sk-${i}`} />)}
          {!loading && resources.map((r, i) => (
            <ResourceCard
              key={r.id}
              index={i}
              resource={r}
              onChange={updated => setResources(prev => prev.map((x, idx) => idx === i ? updated : x))}
              onRemove={() => setResources(prev => prev.filter((_, idx) => idx !== i))}
              onAiContent={() => setAiModalResourceId(r.id)}
              aiLoading={aiGeneratingId === r.id}
            />
          ))}

          {!loading && resources.length === 0 && (
            <div className="relative text-center py-20 rounded-[2rem] border-2 border-dashed border-slate-200 bg-gradient-to-b from-white to-slate-50 overflow-hidden">
              <div className="absolute inset-0 opacity-50 [background-image:radial-gradient(circle_at_center,theme(colors.slate.200)_0.5px,transparent_1px)] [background-size:20px_20px] pointer-events-none" />
              <div className="relative">
                <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-amber-500 to-amber-600 text-white flex items-center justify-center mx-auto mb-4 shadow-xl shadow-amber-200">
                  <Library size={32} strokeWidth={2} />
                </div>
                <p className="font-extrabold text-slate-800 text-lg">Build the resource library</p>
                <p className="text-sm text-slate-500 mt-1.5 mb-5 max-w-xs mx-auto">
                  Attach URL-based documents — PDFs, slides, sheets, images, or any external link.
                </p>
                <button
                  onClick={addResource}
                  className="inline-flex items-center gap-2 h-11 px-6 rounded-2xl bg-gradient-to-br from-amber-500 to-amber-600 text-white text-sm font-bold shadow-lg shadow-amber-200 hover:shadow-xl active:scale-95 transition-all"
                >
                  <Plus size={15} strokeWidth={3} /> Add First Document
                </button>
              </div>
            </div>
          )}
        </div>

        {incomplete > 0 && resources.length > 0 && (
          <p className="mt-6 text-center text-xs font-bold text-amber-600">
            {incomplete} document{incomplete !== 1 ? 's' : ''} missing a title or content — fill them in before saving.
          </p>
        )}
      </div>

      {aiError && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-rose-600 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-lg">
          {aiError}
        </div>
      )}

      {simulatingResource && (
        <ResourceSimulator
          resource={simulatingResource}
          onClose={() => setSimulatingResource(null)}
          onChange={contentText => {
            setSimulatingResource(prev => prev ? { ...prev, contentText } : prev);
            setResources(prev => prev.map(r => r.id === simulatingResource.id ? { ...r, contentText } : r));
          }}
        />
      )}

      <ResourceAiModal
        open={aiModalResourceId !== null}
        generating={aiGeneratingId !== null}
        chapterInfo={chapterInfo}
        subjectId={subjectId}
        onClose={() => setAiModalResourceId(null)}
        onGenerate={async (persona, nationality, totalQuestions, bibContent) => {
          if (!aiModalResourceId || !chapterInfo) return;
          const resourceId = aiModalResourceId;
          setAiModalResourceId(null);
          setAiGeneratingId(resourceId);
          setAiError(null);
          try {
            const effectiveChapterInfo = bibContent
              ? { ...chapterInfo, bibliographyContent: bibContent }
              : chapterInfo;
            const prompt = `${_buildPersonaPrompt(persona, nationality, totalQuestions, effectiveChapterInfo)}\n\n${RESOURCE_CHECKPOINT_GENERATION_RULE}`;

            const { data, error } = await supabase.functions.invoke('gemini-chat', {
              body: { prompt },
            });

            if (error) throw new Error(error.message);
            const raw: string = data?.response ?? data?.text ?? '';
            if (!raw) throw new Error('AI returned an empty response.');

            const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
            const parsed = toStrictResource(JSON.parse(cleaned));
            const generatedText = JSON.stringify(parsed, null, 2);

            // Cache to localStorage so simulation survives navigation
            try {
              localStorage.setItem(`aura_sim_${chapterId}_${resourceId}`, generatedText);
            } catch {}

            setResources(prev => prev.map(r =>
              r.id === resourceId
                ? { ...r, contentText: generatedText }
                : r
            ));
          } catch (e: any) {
            setAiError(e?.message ?? 'AI generation failed. Please try again.');
            setTimeout(() => setAiError(null), 5000);
          } finally {
            setAiGeneratingId(null);
          }
        }}
      />

      {/* Chapter source content payload modal */}
      {sourcePayloadOpen && createPortal(
        <div className="fixed inset-0 z-[100000] flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setSourcePayloadOpen(false)} />
          <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl shadow-black/20 flex flex-col max-h-[85vh]">
            <div className="shrink-0 px-6 py-4 border-b border-slate-100 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                <Eye size={16} className="text-slate-600" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-bold text-slate-800">Chapter Content Payload</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">Source data injected into template variables when generating</p>
              </div>
              <button type="button" onClick={() => setSourcePayloadOpen(false)} className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
                <X size={15} />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto">
              <ContentPayloadView chapterInfo={chapterInfo} />
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
};
