import React from 'react';
import { Check, ChevronDown, ChevronRight, FileAudio, Info, Loader2, MapPin, Plus, Upload, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { uploadToR2, deleteFromR2 } from '../../../utils/r2Upload';
import { detectCartridge } from '../cartridges/cartridgeRegistry';
import { readPin } from '../cartridges/StepWiseCartridge';
import { JsonViewCtx, fitHeight, type JsonPath } from './jsonView';
import { hasQuestionLatexOrBrace, renderQuestionText } from '../../utils/questionText';
import { newNote, newImage, newAnnotation, newVideo, newEmbed } from '../../../utils/presentSchema';
import { newLessonAnnotation, newLessonVideo, newLessonRead, newLessonEmbed } from '../../../utils/lessonSchema';
import { newQuestion, QUESTION_BLOOM_TYPES, normalizeQuestionBloomType } from '../../../utils/questionSchema';
import { newResourceExample, newWorkedStep, omitLegacyExplanationPoints, resourceBlankEntry, resourceFormat, type ResourceFormat } from '../../../utils/resourceSchema';
import { normalizeResourceCheckpoints } from '../../../utils/resourceCheckpointSchema';
import { supabase } from '../../../utils/supabase/client';

// Resource content JSON in the Outline JSON's visual language, applied by structure rather
// than key names (cartridge JSON has no fixed schema):
//   • each top-level header gets its own colour; lists nested inside it step to the next tone
//   • list items are framed with that tone's trace line + dashed ticks and numbered (1, 1.2, 1.2.3)
//   • an item's title-like key (title, topic_heading, question…) is its numbered name box
//   • text fields get a violet label pill over a boxed value; numbers / ids / flags stay compact chips
// Ids match the shared view (json-… for fields, jsonobj-… for containers) so navigator jumps still land.

const TONES = [
  { pill: 'bg-rose-500/20 text-rose-100 ring-rose-400/40', trace: 'border-rose-400/40', box: 'border-rose-400/50 focus:border-rose-300', soft: { pill: 'bg-rose-400/10 text-rose-200/90 ring-rose-300/25', trace: 'border-rose-300/25', box: 'border-rose-300/30 focus:border-rose-200/60' } },
  { pill: 'bg-amber-400/20 text-amber-100 ring-amber-400/40', trace: 'border-amber-400/40', box: 'border-amber-400/50 focus:border-amber-300', soft: { pill: 'bg-amber-400/10 text-amber-200/90 ring-amber-300/25', trace: 'border-amber-300/25', box: 'border-amber-300/30 focus:border-amber-200/60' } },
  { pill: 'bg-emerald-500/20 text-emerald-100 ring-emerald-400/40', trace: 'border-emerald-400/40', box: 'border-emerald-400/50 focus:border-emerald-300', soft: { pill: 'bg-emerald-400/10 text-emerald-200/90 ring-emerald-300/25', trace: 'border-emerald-300/25', box: 'border-emerald-300/30 focus:border-emerald-200/60' } },
  { pill: 'bg-cyan-500/20 text-cyan-100 ring-cyan-400/40', trace: 'border-cyan-400/40', box: 'border-cyan-400/50 focus:border-cyan-300', soft: { pill: 'bg-cyan-400/10 text-cyan-200/90 ring-cyan-300/25', trace: 'border-cyan-300/25', box: 'border-cyan-300/30 focus:border-cyan-200/60' } },
  { pill: 'bg-violet-500/20 text-violet-100 ring-violet-400/40', trace: 'border-violet-400/40', box: 'border-violet-400/50 focus:border-violet-300', soft: { pill: 'bg-violet-400/10 text-violet-200/90 ring-violet-300/25', trace: 'border-violet-300/25', box: 'border-violet-300/30 focus:border-violet-200/60' } },
  { pill: 'bg-sky-500/20 text-sky-100 ring-sky-400/40', trace: 'border-sky-400/40', box: 'border-sky-400/50 focus:border-sky-300', soft: { pill: 'bg-sky-400/10 text-sky-200/90 ring-sky-300/25', trace: 'border-sky-300/25', box: 'border-sky-300/30 focus:border-sky-200/60' } },
  { pill: 'bg-fuchsia-500/20 text-fuchsia-100 ring-fuchsia-400/40', trace: 'border-fuchsia-400/40', box: 'border-fuchsia-400/50 focus:border-fuchsia-300', soft: { pill: 'bg-fuchsia-400/10 text-fuchsia-200/90 ring-fuchsia-300/25', trace: 'border-fuchsia-300/25', box: 'border-fuchsia-300/30 focus:border-fuchsia-200/60' } },
  { pill: 'bg-lime-500/20 text-lime-100 ring-lime-400/40', trace: 'border-lime-400/40', box: 'border-lime-400/50 focus:border-lime-300', soft: { pill: 'bg-lime-400/10 text-lime-200/90 ring-lime-300/25', trace: 'border-lime-300/25', box: 'border-lime-300/30 focus:border-lime-200/60' } },
  { pill: 'bg-orange-500/20 text-orange-100 ring-orange-400/40', trace: 'border-orange-400/40', box: 'border-orange-400/50 focus:border-orange-300', soft: { pill: 'bg-orange-400/10 text-orange-200/90 ring-orange-300/25', trace: 'border-orange-300/25', box: 'border-orange-300/30 focus:border-orange-200/60' } },
  { pill: 'bg-teal-500/20 text-teal-100 ring-teal-400/40', trace: 'border-teal-400/40', box: 'border-teal-400/50 focus:border-teal-300', soft: { pill: 'bg-teal-400/10 text-teal-200/90 ring-teal-300/25', trace: 'border-teal-300/25', box: 'border-teal-300/30 focus:border-teal-200/60' } },
  // Reserved (not in the rotation): blue for text / terms headers, red for mcqs — see fixedTone.
  { pill: 'bg-blue-500/25 text-blue-100 ring-blue-400/50', trace: 'border-blue-400/50', box: 'border-blue-400/50 focus:border-blue-300', soft: { pill: 'bg-blue-400/10 text-blue-200/90 ring-blue-300/25', trace: 'border-blue-300/25', box: 'border-blue-300/30 focus:border-blue-200/60' } },
  { pill: 'bg-red-500/25 text-red-100 ring-red-400/50', trace: 'border-red-400/50', box: 'border-red-400/50 focus:border-red-300', soft: { pill: 'bg-red-400/10 text-red-200/90 ring-red-300/25', trace: 'border-red-300/25', box: 'border-red-300/30 focus:border-red-200/60' } },
];
const ROTATION = TONES.length - 2;
const BLUE = ROTATION;
const RED = ROTATION + 1;
// text / terms / bullet_points headers are blue everywhere; mcqs, questions and exercise / assignment question sets are red.
const EMERALD = 2;
// Practice / Quiz question fields (Question, Image Url, Explanation, Options, Correct option): light red.
const PQ_TONE = { ...TONES[RED].soft, soft: TONES[RED].soft };
// Example parts (Problem / Summary / Steps) header tone: violet.
const EX_PART_TONE = 4;
// step_number / practice_id never show — position carries the number; row_index is auto-maintained.
const HIDDEN_KEYS = /^(step_?number|row_?index|practice_?id)$/i;
// Point lists that are always shown and get [+] / [×] per entry.
const GROWABLE = /^(bullet_?points|explanation_?points|explanation_bullets|summary_?points|slots|pills|emphasis|warning|explanation|follow_this|know_this|remember_this|hint|assessment|word_?bank|text|overview|objectives|prerequisites|introduction|content|options)$/i;
// A blank entry shaped like `v`: strings '', numbers 0, booleans false, primitive lists [] (option maps keep their keys).
const blankLike = (v: any): any => Array.isArray(v) ? (v.every((x) => !isObj(x) && !Array.isArray(x)) ? [] : v.slice(0, 1).map(blankLike))
  : isObj(v) ? Object.fromEntries(Object.entries(v).filter(([k]) => !HIDDEN_KEYS.test(k) && k !== 'exp_index').map(([k, x]) => [k, blankLike(x)]))
  : typeof v === 'number' ? 0 : typeof v === 'boolean' ? false : '';
// addremovefield buttons for an object entry of a list: [+] adds a blank copy below, [×] removes it (not the last one).
const EntryActions: React.FC<{ listPath: JsonPath; index: number; length: number; value: any }> = ({ listPath, index, length, value }) => {
  const { onSplice, value: rootValue } = React.useContext(RootCtx);
  const { editable } = React.useContext(JsonViewCtx);
  if (!onSplice || !editable([...listPath, index])) return null;
  const keepLast = !resourceFormat(rootValue) || listPath[listPath.length - 1] === 'step_by_step_understanding';
  return (
    <span className="ml-2 inline-flex flex-shrink-0 items-center gap-1 align-middle" onClick={(e) => e.stopPropagation()}>
      <button type="button" aria-label="Add an entry below" title="Add below" onClick={() => onSplice(listPath, index + 1, blankLike(value))}
        className="grid h-[22px] w-[22px] place-items-center rounded-md text-slate-500 ring-1 ring-white/[0.08] transition-colors hover:bg-white/[0.08] hover:text-white">
        <Plus size={12} />
      </button>
      {index > 0 && (<button type="button" aria-label="Remove this entry" title="Remove" disabled={keepLast && length <= 1} onClick={() => onSplice(listPath, index)}
        className="grid h-[22px] w-[22px] place-items-center rounded-md text-slate-500 ring-1 ring-white/[0.08] transition-colors hover:bg-rose-500/15 hover:text-rose-200 disabled:pointer-events-none disabled:opacity-30">
        <X size={12} />
      </button>)}
    </span>
  );
};
const EXAMPLE_PART = /^(problem|summary|steps)$/;
const fixedTone = (k: string, path: JsonPath): number | null => {
  const key = k.toLowerCase();
  if (key === 'text' || key === 'terms' || /^bullet_?points$/.test(key) || key === 'assessment') return BLUE;
  // Step by step: a step's user_interaction is an MCQ too.
  const inSteps = path.some((s) => s === 'step_by_step_understanding');
  if (inSteps && key === 'user_interaction') return RED;
  // Inside an example: Problem, Summary and Steps take the bullet-points look — violet headers, blue boxes.
  if (inSteps && EXAMPLE_PART.test(key) && path.some((s) => typeof s === 'string' && /^examples?$/i.test(s))) return EX_PART_TONE;
  // A practice's Problem looks like an example's Problem (header, Format / Content / Final answer / Comment).
  if (key === 'problem' && path[path.length - 2] === 'guided_practice') return EX_PART_TONE;
  // Inside Fill in the blank, its questions take a light red instead (see Fields).
  const inFib = path.some((s) => typeof s === 'string' && /^fill_?in_?the_?blanks?$/i.test(s));
  if (inFib && ['mcqs', 'mcq', 'questions', 'question'].includes(key)) return null;
  if (['mcqs', 'mcq', 'questions', 'question'].includes(key)) return RED;
  // Exercise / assignment: every question set is red too.
  const inPractice = path.some((s) => typeof s === 'string' && /^(exercises?|assignments?)$/i.test(s));
  if (inPractice && ['true_or_false', 'multiple_choice', 'fill_in_the_blank', 'open_ended'].includes(key)) return RED;
  return null;
};
// `level` is a tone index: 0 is the rose title; each top-level header gets its own start
// (HEADER_TONES), and levels nested inside it step on from there.
const tone = (level: number) => TONES[level === BLUE || level === RED ? level : ((level % ROTATION) + ROTATION) % ROTATION];
// Distinct colour per top-level header, in order: amber, emerald, cyan, violet, sky, fuchsia, lime, orange, teal.
const HEADER_TONES = [1, 2, 3, 4, 5, 6, 7, 8, 9];

// Image links are pink wherever they appear.
const IMAGE_KEY = /^image_?url$|^img_?url$|^image$|^readImage$|^thumbnail(_?url)?$/i;
const IMAGE_TONE = { pill: 'bg-pink-500/25 text-pink-100 ring-pink-400/50', box: 'border-pink-400/50 focus:border-pink-300' };
// Term words are blue.
const TOPIC_TONE = { pill: 'bg-blue-500/25 text-blue-100 ring-blue-400/50', box: 'border-blue-400/50 focus:border-blue-300' };
// Top-level section headers (title, overview … assessment): emerald pill.
const HEADER_PILL = 'bg-emerald-500/25 text-emerald-50 ring-emerald-400/50';
type Soft = { pill: string; trace: string; box: string };
const TITLE_KEYS = ['topic_heading', 'title', 'heading', 'question', 'word', 'term', 'name'];
// A content-row box ({ id, data, parent_id }) is titled by its Data, so B1 numbers the Data box itself.
const isBox = (o: any) => isObj(o) && 'data' in o && 'parent_id' in o;
// Practice / Quiz questions (correctAnswer) show all fields explicitly — no key is pulled out as title.
const titleKeyOf = (o: any) => isBox(o) && typeof o.data === 'string' ? 'data' : 'correctAnswer' in o ? undefined : TITLE_KEYS.find((k) => typeof o?.[k] === 'string');
const isObj = (v: any) => !!v && typeof v === 'object' && !Array.isArray(v);
const humanize = (k: string) => k.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^\w/, (c) => c.toUpperCase());
// A step's own fields (…steps[n].field) read as the cartridge headings.
const STEP_LABELS: Record<string, string> = { description: 'Understand This', explanation: 'Follow This', emphasis: 'Know This', warning: 'Remember This', understand_this: 'Understand This', follow_this: 'Follow This', know_this: 'Know This', remember_this: 'Remember This' };
const stepLabel = (k: string, path: JsonPath): string | undefined =>
  path[path.length - 1] === k && typeof path[path.length - 2] === 'number' && path[path.length - 3] === 'steps' ? STEP_LABELS[k] : undefined;
const labelFor = (k: string, path: JsonPath) => stepLabel(k, path) ?? (k === 'timelimit' ? 'Time Limit (minutes)' : humanize(k).replace(/\bUrl\b/g, 'URL'));


// Foldable containers: every list and every list item.
export const contentCollapsiblePaths = (value: any, path: JsonPath): string[] => {
  if (!value || typeof value !== 'object') return [];
  const kids = Array.isArray(value)
    ? value.flatMap((v, i) => [...(v && typeof v === 'object' ? [[...path, i].join('.')] : []), ...contentCollapsiblePaths(v, [...path, i])])
    : Object.entries(value).flatMap(([k, v]) => [
      // A step's Example N rows fold under their own keys (see Examples).
      ...(/^examples?$/i.test(k) && v && typeof v === 'object' && path.includes('step_by_step_understanding')
        ? (Array.isArray(v) ? v : [v]).flatMap((x, i) => [
          `${[...path, k].join('.')}#ex${i}`,
          ...(x && typeof x === 'object' && !Array.isArray(x)
            ? ['problem', 'summary'].filter((f) => x[f] && typeof x[f] === 'object' && !Array.isArray(x[f])).map((f) => [...path, k, ...(Array.isArray(v) ? [i] : []), f].join('.'))
            : []),
        ]) : []),
      // A step's Value ({ type, content }) folds too.
      ...((k === 'value' || /^fill_?in_?the_?blanks?$/i.test(k)) && v && typeof v === 'object' && !Array.isArray(v) ? [[...path, k].join('.')] : []),
      // An image Value's Annotations fold (even before any pin exists).
      ...(k === 'value' && isObj(v) && String(v.type ?? '').trim().toLowerCase() === 'image' && !Array.isArray(v.annotations) ? [[...path, k, 'annotations'].join('.')] : []),
      // A Present objective's Contents folds.
      ...(k === 'contents' && isObj(v) && path[path.length - 2] === 'objectives' && path[3] === 'parts' ? [[...path, k].join('.')] : []),
      // A practice step's Title and User interaction fold too.
      ...((k === 'title' || k === 'user_interaction') && path[path.length - 2] === 'steps' && path.includes('guided_practice') ? [[...path, k].join('.')] : []),
      ...contentCollapsiblePaths(v, [...path, k]),
    ]);
  return Array.isArray(value) ? [path.join('.'), ...kids] : kids;
};

// Under a practice step's User interaction / Check your understanding / Result: deep-blue pills, light-blue boxes.
// Lesson videos, as Resources' terms: "[1] Video 1" in the Terms pill blue; its fields like a term's Definition.
const VIDEO_HEAD_PILL = TONES[BLUE].pill;
const VIDEO_FIELD_TONE: Soft = TONES[BLUE].soft;
const LESSON_SECTION_PILL = 'bg-emerald-300/15 text-emerald-100 ring-emerald-300/40';
// Present objectives: green "[1] Objective 1", with green Title / Contents pills.
const OBJ_FIELD_TONE: Soft = { pill: HEADER_PILL, trace: 'border-emerald-400/40', box: TONES[BLUE].soft.box };
// A read slide's annotations: the same layout in violet.
const ANN_HEAD_PILL = TONES[4].pill;
const ANN_FIELD_TONE: Soft = TONES[4].soft;
const GP_KID_TONE = { pill: 'bg-blue-500/25 text-blue-100 ring-blue-400/50', trace: 'border-blue-300/25', box: 'border-blue-300/30 focus:border-blue-200/60' };
// A labelled text field that folds: chevron in the gutter; collapsed shows only its pill.
const FoldLeaf: React.FC<{ value: any; name: string; path: JsonPath; onEdit?: (p: JsonPath, v: string) => void; boxTone?: string; pillTone: string }> = ({ value, name, path, onEdit, boxTone, pillTone }) => {
  const { collapsed, toggle } = React.useContext(JsonViewCtx);
  const key = path.join('.');
  const shut = collapsed.has(key);
  return (
    <div className="relative">
      <button type="button" onClick={() => toggle(key)} aria-expanded={!shut} aria-label={shut ? 'Expand' : 'Collapse'}
        className="absolute -left-[15px] top-[13px] grid h-3.5 w-3.5 place-items-center text-slate-400 transition-opacity hover:opacity-80">
        <ChevronRight size={11} className={`transition-transform ${shut ? '' : 'rotate-90'}`} />
      </button>
      {shut ? <div className="my-2.5"><Pill className={pillTone}>{labelFor(name, path)}</Pill></div>
        : <Leaf value={value} name={name} path={path} onEdit={onEdit} boxTone={boxTone} pillTone={pillTone} />}
    </div>
  );
};
const RESULT_PILL = 'bg-amber-500/20 text-amber-100 ring-amber-400/30';
const Pill: React.FC<{ className: string; children: React.ReactNode }> = ({ className, children }) => (
  <span className={`inline-block rounded-sm px-1 font-sans text-[12px] font-semibold leading-snug ring-1 box-decoration-clone ${className}`}>{children}</span>
);

// One scalar. Strings are boxed (editable → textarea, else read-only box); numbers / booleans are chips.
const Leaf: React.FC<{ value: any; name: string; path: JsonPath; onEdit?: (p: JsonPath, v: string) => void; boxTone?: string; num?: string; numTone?: string; pillTone?: string; label?: string; actions?: React.ReactNode; boxed?: boolean }> = ({ value, name, path, onEdit, boxTone, num, numTone, pillTone, label, actions, boxed }) => {
  // A blank (null / missing) value is an empty text box, so it can be filled in.
  if (value == null) value = '';
  const { editable, choices } = React.useContext(JsonViewCtx);
  const [editingMath, setEditingMath] = React.useState(false);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const id = `json-${path.join('.')}`;
  const canEdit = !!onEdit && (typeof value === 'string' || typeof value === 'number') && editable(path);
  const opts = canEdit ? choices?.(path) : null;

  React.useEffect(() => {
    if (editingMath && textareaRef.current) {
      fitHeight(textareaRef.current);
      textareaRef.current.focus();
    }
  }, [editingMath]);

  // `boxed`: a pick list laid out like a text field (label pill over a full-width box), e.g. a box's Parent id / Exp index.
  if (boxed && opts) {
    const cur = String(value ?? '');
    return (
      <div className="my-2.5">
        <div className="mb-1.5"><Pill className={pillTone ?? 'bg-violet-500/20 text-violet-100 ring-violet-400/30'}>{label ?? labelFor(name, path)}</Pill></div>
        <select data-review-value="" id={id} value={cur} onChange={(e) => onEdit!(path, e.target.value)}
          className={`block w-full rounded-md border ${boxTone ?? 'border-violet-400/50'} bg-black/30 px-2 py-1 font-mono text-[12px] leading-[1.6] text-slate-100 focus:outline-none`}>
          <option value="" className="bg-[#161618]">{opts.length ? 'None' : 'None (nothing to pick yet)'}</option>
          {cur && !opts.some((o) => String(o.value) === cur) && <option value={cur}>{cur} · not found</option>}
          {opts.map((o) => <option key={String(o.value)} value={String(o.value)} className="bg-[#161618]">{o.label}</option>)}
        </select>
      </div>
    );
  }
  // Lesson part duration: label pill over a full-width value box, like a title field.
  if (name === 'max_duration_minutes' && !opts && (typeof value === 'number' || value == null || value === '')) {
    return (
      <div className="my-2.5">
        <div className="mb-1.5"><Pill className={pillTone ?? 'bg-violet-500/20 text-violet-100 ring-violet-400/30'}>{labelFor(name, path)}</Pill></div>
        {canEdit || (!!onEdit && value == null && editable(path)) ? (
          <input data-review-value="" id={id} type="number" min={0} value={value ?? ''} onChange={(e) => onEdit!(path, e.target.value)} placeholder="Add minutes…"
            className={`block w-full rounded-md border border-blue-400/60 focus:border-blue-300 bg-black/30 px-2 py-1 font-mono text-[12px] leading-[1.6] text-slate-100 placeholder:text-slate-600 focus:outline-none`} />
        ) : (
          <span data-review-value="" id={id} className="block rounded-md border border-blue-400/60 bg-black/30 px-2 py-1 font-mono text-[12px] leading-[1.6] text-slate-100">{value ?? <span className="text-slate-600">empty</span>}</span>
        )}
      </div>
    );
  }
  // Grid layout (landscape / portrait): a pick list laid out like Grid reference — label pill over a full-width box.
  if (name === 'gridLayout' && opts) {
    return (
      <div className="my-2.5">
        <div className="mb-1.5"><Pill className={pillTone ?? 'bg-violet-500/20 text-violet-100 ring-violet-400/30'}>{labelFor(name, path)}</Pill></div>
        <select data-review-value="" id={id} value={String(value ?? '')} onChange={(e) => onEdit!(path, e.target.value)}
          className={`block w-full rounded-md border ${boxTone ?? 'border-violet-400/50 focus:border-violet-300'} bg-black/30 px-2 py-1 font-mono text-[12px] leading-[1.6] text-slate-100 focus:outline-none`}>
          {!opts.some((o) => String(o.value) === String(value)) && <option value={String(value ?? '')} className="bg-[#161618]">{String(value ?? '') || 'Pick a layout'}</option>}
          {opts.map((o) => <option key={String(o.value)} value={String(o.value)} className="bg-[#161618]">{o.label}</option>)}
        </select>
      </div>
    );
  }
  if (typeof value !== 'string' || opts) {
    return (
      <div className="my-1 flex flex-wrap items-center gap-1.5">
        <span className="font-sans text-[11px] font-semibold text-slate-400">{labelFor(name, path)}</span>
        {opts ? (
          <select data-review-value="" id={id} value={String(value)} onChange={(e) => onEdit!(path, e.target.value)}
            className="max-w-full rounded-md border border-white/[0.1] bg-black/30 px-2 py-0.5 font-mono text-[12px] text-slate-100 focus:border-white/25 focus:outline-none">
            {!opts.some((o) => String(o.value) === String(value)) && <option value={String(value)}>{String(value)} · not found</option>}
            {opts.map((o) => <option key={String(o.value)} value={String(o.value)} className="bg-[#161618]">{o.label}</option>)}
          </select>
        ) : canEdit ? (
          <input data-review-value="" id={id} type="number" value={value} onChange={(e) => onEdit!(path, e.target.value)}
            className="w-20 rounded-md border border-white/[0.1] bg-black/30 px-2 py-0.5 font-mono text-[12px] text-slate-100 focus:border-white/25 focus:outline-none" />
        ) : (
          <span data-review-value="" className="rounded-md bg-white/[0.05] px-1.5 py-0.5 font-mono text-[11.5px] text-slate-200 ring-1 ring-white/[0.08]">{value === null ? 'null' : String(value)}</span>
        )}
      </div>
    );
  }

  const box = boxTone ?? 'border-violet-400/50 focus:border-violet-300';
  const showRenderedInEdit = canEdit && !editingMath && hasQuestionLatexOrBrace(value);
  const field = canEdit ? (
    showRenderedInEdit ? (
      <div
        data-review-value=""
        id={id}
        role="button"
        tabIndex={0}
        onClick={() => setEditingMath(true)}
        onFocus={() => setEditingMath(true)}
        title="Click to edit raw text / LaTeX"
        className={`block min-w-0 flex-1 cursor-text whitespace-pre-wrap break-words rounded-md border ${box} bg-black/30 px-2 py-1 font-mono text-[12px] leading-[1.6] text-slate-100 focus:outline-none ${num ? 'font-semibold' : ''}`}
      >
        {renderQuestionText(value)}
      </div>
    ) : (
      <textarea
        data-review-value=""
        id={id}
        value={value}
        onChange={(e) => onEdit!(path, e.target.value)}
        onBlur={() => setEditingMath(false)}
        ref={(el) => {
          textareaRef.current = el;
          fitHeight(el);
        }}
        onInput={(e) => fitHeight(e.currentTarget)}
        rows={1}
        placeholder={`Add ${labelFor(name, path).toLowerCase()}…`}
        className={`block min-w-0 flex-1 resize-none overflow-hidden rounded-md border ${box} bg-black/30 px-2 py-1 font-mono text-[12px] leading-[1.6] text-slate-100 placeholder:text-slate-600 focus:outline-none ${num ? 'font-semibold' : ''}`}
      />
    )
  ) : (
    <span data-review-value="" id={id} className={`block min-w-0 flex-1 whitespace-pre-wrap break-words rounded-md border ${box.split(' ')[0]} bg-black/30 px-2 py-1 font-mono text-[12px] leading-[1.6] text-slate-100 ${num ? 'font-semibold' : ''}`}>
      {value ? renderQuestionText(value) : <span className="text-slate-600">empty</span>}
    </span>
  );

  // Item name box: numbered badge in the level tone, no label pill (like unit / chapter / topic names).
  if (num) {
    return (
      <div className="mt-0.5 flex items-start gap-1.5">
        <span className={`mt-[3px] grid h-[22px] min-w-[22px] flex-shrink-0 place-items-center rounded-md px-1 font-sans text-[10.5px] font-bold tabular-nums ring-1 ${numTone}`}>{num}</span>
        {field}
        {actions}
      </div>
    );
  }
  return (
    <div className="my-2.5">
      <div className="mb-1.5 flex items-center gap-1">
        <Pill className={pillTone ?? 'bg-violet-500/20 text-violet-100 ring-violet-400/30'}>{label ?? labelFor(name, path)}</Pill>
        {(() => { const info = FIELD_INFO.find(([re, where]) => re.test(name) && where(path)); return info ? <InfoPop lines={info[2]} /> : null; })()}
      </div>
      <div className="flex">{field}</div>
    </div>
  );
};

// A list: "<Key> under <owner>" pill with a count, then its items framed in the level tone.
// List header text: a few fixed names, otherwise just the humanized key (never "X under Y").
const listLabel = (name: string, owner?: string) => {
  const k = name.toLowerCase();
  if (k === 'step_by_step_understanding') return 'Step by Step Understanding';
  if (k === 'questions' || k === 'mcqs') return 'MCQs';
  if (/^check_?your_?understanding$/.test(k)) return 'Check Your Understanding';
  if (k === 'row') return 'Objects';
  if (/^explanation_?points$/.test(k)) return 'Explanation Points';
  if (k === 'assessment' || k === 'bullet_points' || k === 'guided_practice' || k === 'annotations' || k === 'objectives') return humanize(name);
  return humanize(name);
};
// Explainers shown by the ⓘ button next to some list headers.
const LIST_INFO: [RegExp, React.ReactNode[]][] = [
  [/^explanation_?points$/i, [
    'This provides a complete summary of the steps needed to master this skill under the topic.',
    <>It is under the heading <strong className="font-bold text-sky-300">"To Summarize"</strong> in the Resource.</>,
  ]],
];
// Same ⓘ explainers for single fields, limited to where they apply.
const inSteps = (p: JsonPath) => p.some((x) => typeof x === 'string' && /^steps$/i.test(x));
const FIELD_INFO: [RegExp, (p: JsonPath) => boolean, React.ReactNode[]][] = [
  [/^(description|understand_this)$/i, inSteps, [
    'This provides a concise instruction that is crucial to the specific step.',
    <>It is under the heading <strong className="font-bold text-sky-300">"Understand This"</strong> in the Step Table.</>,
  ]],
];
const InfoPop: React.FC<{ lines: React.ReactNode[] }> = ({ lines }) => {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <span ref={ref} className="relative inline-flex">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label="About this section" aria-expanded={open}
        className={`grid h-[22px] w-[22px] place-items-center rounded-full transition-colors ${open ? 'bg-sky-400/20 text-sky-200' : 'text-slate-500 hover:bg-white/[0.08] hover:text-slate-200'}`}>
        <Info size={15} />
      </button>
      {open && (
        <span role="dialog" className="absolute left-0 top-full z-30 mt-1.5 w-72 rounded-lg border border-white/[0.08] bg-[#1f1f23] p-3 font-sans text-[12px] leading-relaxed text-slate-300 shadow-xl shadow-black/40">
          {lines.map((l, i) => <span key={i} className={`block ${i ? 'mt-1.5' : ''}`}>{l}</span>)}
        </span>
      )}
    </span>
  );
};
// Content rows read "First Line", "Second Line" … (then "Line 11" …).
const ORDINALS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];
const lineName = (i: number) => (ORDINALS[i] ? `${ORDINALS[i]} Line` : `Line ${i + 1}`);
// Blank entry shown in an empty Present segment / Lesson list, so its fields can be filled in.
// Written only when typed into (as a whole entry, via onSplice).
const blankEntry = (name: string, path: JsonPath): Record<string, any> | null => {
  const part = path[3] === 'parts';
  const seg = part && path.includes('objectives');
  // Same blank items as the schema's [+] (questionSchema.ts / presentSchema.ts / lessonSchema.ts).
  // Questions: Practice / Quiz, and any question list in a Present segment or Lesson part (not Resource MCQs).
  if (name === 'practiceQuestions' && part) return newQuestion();
  if (name === 'questions' && (part || path[3] === 'questions')) return newQuestion();
  if (name === 'annotations' && part) return seg ? newAnnotation() : newLessonAnnotation();
  if (!part || path[path.length - 2] !== 'contents') return null;
  if (seg) return name === 'notes' ? newNote() : name === 'images' ? newImage() : name === 'videos' ? newVideo() : name === 'embeds' ? newEmbed() : null;
  return name === 'videos' ? newLessonVideo() : name === 'read' ? newLessonRead() : name === 'embed' ? newLessonEmbed() : null;
};
// Known blank entries by list name (used when nothing like it exists in the data yet).
const NAMED_BLANKS: [RegExp, any][] = [
  [/^practiceQuestions$/, { question: '', options: ['', '', '', ''], correctAnswer: 0, explanation: '' }],
  [/^(mcqs?|questions|check_?your_?understanding)$/i, { question: '', options: ['', '', '', ''], correctAnswer: 0 }],
  [/^key_?words$/i, { word: '', definition: '' }],
  [/^annotations$/i, { title: '', comment: '' }],
  [/^(read|readSections)$/, { title: '', url: '' }],
];
// First entry of a same-named, non-empty list anywhere in the data → its blank copy.
const sampleBlank = (root: any, name: string): any => {
  let hit: any;
  const walk = (x: any, depth: number) => {
    if (hit !== undefined || depth > 14 || !x || typeof x !== 'object') return;
    if (Array.isArray(x)) { x.forEach((y) => walk(y, depth + 1)); return; }
    for (const [k, v] of Object.entries(x)) {
      if (hit !== undefined) return;
      if (k === name && Array.isArray(v) && v.length && isObj(v[0])) hit = blankLike(v[0]);
      else walk(v, depth + 1);
    }
  };
  walk(root, 0);
  return hit;
};
const List: React.FC<{ value: any[]; name: string; path: JsonPath; level: number; owner?: string; numPrefix: string; soft?: Soft; headerPill?: string; numPill?: string; itemSoft?: Soft; bare?: boolean; onEdit?: (p: JsonPath, v: string) => void }> = ({ value, name, path, level, owner, numPrefix, soft, headerPill, numPill, itemSoft, bare, onEdit }) => {
  const { collapsed, toggle } = React.useContext(JsonViewCtx);
  const key = path.join('.');
  // `bare`: no header of its own (a content row's boxes sit straight under R1).
  const closed = !bare && collapsed.has(key);
  // Inside a term / MCQ the list (e.g. options) takes the entry's lighter shade.
  const t = soft ?? tone(level);
  const isOptions = /^options?$/i.test(name);
  // Explanation entries ({ exp_index, text }) read as plain numbered value boxes on their text.
  const expItems = /^(explanation|follow_this|hint)$/i.test(name) && value.length > 0 && value.every((v) => isObj(v) && 'text' in v);
  // Step-value content rows read R1, R2 …; boxes in a row B1, B2 …; guided practice items "Practice N".
  const rowTag = /^content$/i.test(name) && value.every((v) => isObj(v) && 'row' in v) ? 'R'
    : /^row$/i.test(name) && value.every((v) => isObj(v) && 'data' in v) ? 'B'
    : /^guided_?practice$/i.test(name) && value.length > 0 && value.every((v) => isObj(v) && 'practice_id' in v) ? 'P'
    : /^steps$/i.test(name) && path.includes('guided_practice') && value.every((v) => isObj(v)) ? 'S'
    : name === 'step_by_step_understanding' && value.every((v) => isObj(v)) ? 'T'
    : name === 'videos' && path[3] === 'parts' && value.every((v) => isObj(v)) ? 'V'
    : name === 'objectives' && path[3] === 'parts' && value.every((v) => isObj(v)) ? 'O'
    : (name === 'embed' || name === 'embeds') && path[3] === 'parts' && value.every((v) => isObj(v)) ? 'E'
    : (name === 'read' || name === 'images') && path[3] === 'parts' && value.every((v) => isObj(v)) ? 'D'
    : name === 'annotations' && path[3] === 'parts' && (path.includes('read') || path.includes('images')) && value.every((v) => isObj(v)) ? 'A'
    : name === 'notes' && path.includes('objectives') && value.every((v) => isObj(v)) ? 'N'
    : name === 'practiceQuestions' && path[3] === 'parts' ? 'Q' : '';
  const primitives = expItems || value.every((v) => !v || typeof v !== 'object');
  // Explanation / bullet points: blue boxes and numbers (the header keeps its colour).
  // (and any list whose entry boxes are blue, e.g. an example's summary points).
  const bluePoints = /^(explanation_?points|bullet_?points|explanation|follow_this)$/i.test(name) || soft?.box === tone(BLUE).box;
  // Bullet / explanation / summary points are always offered: an empty list shows one blank box; each box has [+] / [×] at its edge.
  const { editable } = React.useContext(JsonViewCtx);
  const { onSplice } = React.useContext(RootCtx);
  const { value: rootValue } = React.useContext(RootCtx);
  // Any empty list offers one blank entry: a known shape, else one like it elsewhere in the data, else a blank text box.
  const canFill = value.length === 0 && !!onEdit && !!onSplice && editable([...path, 0]);
  const format = resourceFormat(rootValue);
  const schemaBlank = canFill && format ? resourceBlankEntry(format, name, path) : null;
  const blank = canFill ? schemaBlank ?? (!GROWABLE.test(name) ? blankEntry(name, path) ?? sampleBlank(rootValue, name) ?? NAMED_BLANKS.find(([re]) => re.test(name))?.[1] ?? null : null) : null;
  const growable = !blank && (GROWABLE.test(name) || canFill) && primitives && !!onEdit && editable([...path, value.length]);
  // [+] adds a blank point after this one, [×] removes it (the lone blank row of an empty list has nothing to remove).
  const rowActions = (i: number) => growable && onSplice ? (
    <span className="mt-[3px] flex flex-shrink-0 items-center gap-1">
      <button type="button" aria-label="Add a point below" title="Add below"
        onClick={() => (value.length ? onSplice(path, i + 1, expItems ? { exp_index: i + 2, text: '' } : '') : (onSplice(path, 0, ''), onSplice(path, 1, '')))}
        className="grid h-[22px] w-[22px] place-items-center rounded-md text-slate-500 ring-1 ring-white/[0.08] transition-colors hover:bg-white/[0.08] hover:text-white">
        <Plus size={12} />
      </button>
      {i > 0 && (<button type="button" aria-label="Remove this point" title="Remove" disabled={!value.length}
        onClick={() => onSplice(path, i)}
        className="grid h-[22px] w-[22px] place-items-center rounded-md text-slate-500 ring-1 ring-white/[0.08] transition-colors hover:bg-rose-500/15 hover:text-rose-200 disabled:pointer-events-none disabled:opacity-30">
        <X size={12} />
      </button>)}
    </span>
  ) : null;
  const rows = growable && value.length === 0 ? [''] : blank ? [blank] : value;
  // An empty list showing a blank entry (an object) draws it as an entry, not as a text box.
  const asPrimitives = primitives && !(blank && isObj(blank));
  // Typing into the blank entry writes the whole entry into the list.
  const blankEdit = (p: JsonPath, v: string) => {
    const e: any = structuredClone(blank);
    let n = e;
    const rest = p.slice(path.length + 1);
    rest.forEach((k, i) => { if (i === rest.length - 1) n[k] = v; else n = n[k] ??= typeof rest[i + 1] === 'number' ? [] : {}; });
    onSplice!(path, 0, e);
  };
  return (
    <div id={`jsonobj-${key}`} className={bare ? 'scroll-mt-4' : 'mt-3 scroll-mt-4'}>
      {!bare && <div className="flex items-center gap-1">
        {/* Chevron hangs in the gutter (-ml = its width + gap) so the pill lines up with its siblings. */}
        <button type="button" onClick={() => toggle(key)} aria-expanded={!closed} className="-ml-[15px] flex items-center gap-1 text-left transition-opacity hover:opacity-80">
          <ChevronRight size={11} className={`flex-shrink-0 text-slate-400 transition-transform ${closed ? '' : 'rotate-90'}`} />
          <Pill className={/^bullet_?points$/i.test(name) ? tone(BLUE).pill : headerPill ?? t.pill}>{rowTag === 'R' ? 'Lines' : (rowTag === 'O' ? 'Segments' : stepLabel(name, path) ?? listLabel(name, owner))}</Pill>
        </button>
        {(() => { const info = LIST_INFO.find(([re]) => re.test(name)); return info ? <InfoPop lines={info[1]} /> : null; })()}
        {rowTag !== 'Q' && <span className={`ml-1 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 font-sans text-[10px] font-bold tabular-nums ring-1 ${/^bullet_?points$/i.test(name) ? tone(BLUE).pill : headerPill ?? numPill ?? t.pill}`}>{value.length}</span>}
      </div>}
      {!closed && (rows.length === 0 ? (
        <p className="ml-4 mt-1 font-sans text-[11px] italic text-slate-600">empty</p>
      ) : asPrimitives ? (
        <ul className="mt-1.5 space-y-1">
          {rows.map((v, i) => (
            <li key={i}><Leaf value={expItems ? v.text : v} name={`${name} ${i + 1}`} path={expItems ? [...path, i, 'text'] : [...path, i]} onEdit={onEdit} boxTone={bluePoints ? tone(BLUE).box : t.box} num={isOptions ? String.fromCharCode(65 + i) : expItems ? String(v.exp_index ?? i + 1) : /^(emphasis|warning)$/i.test(name) ? String(i + 1) : `${i + 1}`} numTone={bluePoints ? tone(BLUE).pill : numPill ?? t.pill} actions={rowActions(i)} /></li>
          ))}
        </ul>
      ) : (
        // Pulled into the gutter (border 2 + pl-4 16 + toggle 14 + gap 2 − its -ml 14 = 20px) so
        // each item's number badge starts under the list's pill.
        (rowTag === 'T' || rowTag === 'Q') && !blank ? (
          // Step by Step Understanding → a "Topics" fold → the topics; lesson Practice Questions → a red "MCQs" fold (with the count).
          <div className="ml-[29px] mt-2">
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => toggle(`${key}#topics`)} aria-expanded={!collapsed.has(`${key}#topics`)} className="-ml-[15px] flex items-center gap-1 text-left transition-opacity hover:opacity-80">
                <ChevronRight size={11} className={`flex-shrink-0 text-slate-400 transition-transform ${collapsed.has(`${key}#topics`) ? '' : 'rotate-90'}`} />
                <Pill className={rowTag === 'Q' ? TONES[RED].pill : TOPIC_TONE.pill}>{rowTag === 'Q' ? 'MCQs' : 'Topics'}</Pill>
              </button>
              <span className={`ml-1 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 font-sans text-[10px] font-bold tabular-nums ring-1 ${rowTag === 'Q' ? TONES[RED].pill : TOPIC_TONE.pill}`}>{value.length}</span>
            </div>
            {!collapsed.has(`${key}#topics`) && (
        <div className="-ml-5 mt-1">
              {value.map((v, i) => (
                <Item key={i} value={v} path={[...path, i]} level={level} num={rowTag === 'R' ? '' : rowTag === 'S' || rowTag === 'V' || rowTag === 'E' || rowTag === 'D' || rowTag === 'A' || rowTag === 'O' || rowTag === 'N' ? String(i + 1) : `${i + 1}`} tag={rowTag === 'R' ? lineName(i) : rowTag === 'P' ? `Practice ${i + 1}` : rowTag === 'S' ? `Step ${i + 1}` : rowTag === 'V' ? `Video ${i + 1}` : rowTag === 'E' ? `Embed ${i + 1}` : rowTag === 'D' ? `${name === 'images' ? 'Image' : 'Read'} ${i + 1}` : rowTag === 'A' ? `Annotation ${i + 1}` : rowTag === 'O' ? `Segment ${i + 1}` : rowTag === 'N' ? `Note ${i + 1}` : undefined} numPill={rowTag === 'O' ? HEADER_PILL : rowTag === 'A' ? ANN_HEAD_PILL : rowTag === 'V' || rowTag === 'E' || rowTag === 'D' || rowTag === 'N' ? VIDEO_HEAD_PILL : rowTag === 'P' ? TOPIC_TONE.pill : rowTag === 'S' ? tone(EX_PART_TONE).soft.pill : numPill} inner={rowTag === 'O' ? OBJ_FIELD_TONE : rowTag === 'A' ? ANN_FIELD_TONE : rowTag === 'V' || rowTag === 'E' || rowTag === 'D' || rowTag === 'N' ? VIDEO_FIELD_TONE : itemSoft} onEdit={onEdit} actions={isObj(v) ? <EntryActions listPath={path} index={i} length={value.length} value={v} /> : undefined} />
              ))}
            </div>
            )}
          </div>
        ) : (
        <div className="-ml-5 mt-1">
          {rows.map((v, i) => (
            <Item key={i} value={v} path={[...path, i]} level={level} num={rowTag === 'R' ? '' : rowTag === 'S' || rowTag === 'V' || rowTag === 'E' || rowTag === 'D' || rowTag === 'A' || rowTag === 'O' || rowTag === 'N' ? String(i + 1) : `${i + 1}`} tag={rowTag === 'R' ? lineName(i) : rowTag === 'P' ? `Practice ${i + 1}` : rowTag === 'S' ? `Step ${i + 1}` : rowTag === 'V' ? `Video ${i + 1}` : rowTag === 'E' ? `Embed ${i + 1}` : rowTag === 'D' ? `${name === 'images' ? 'Image' : 'Read'} ${i + 1}` : rowTag === 'A' ? `Annotation ${i + 1}` : rowTag === 'O' ? `Segment ${i + 1}` : rowTag === 'N' ? `Note ${i + 1}` : undefined} numPill={rowTag === 'O' ? HEADER_PILL : rowTag === 'A' ? ANN_HEAD_PILL : rowTag === 'V' || rowTag === 'E' || rowTag === 'D' || rowTag === 'N' ? VIDEO_HEAD_PILL : rowTag === 'P' ? TOPIC_TONE.pill : rowTag === 'S' ? tone(EX_PART_TONE).soft.pill : numPill} inner={rowTag === 'O' ? OBJ_FIELD_TONE : rowTag === 'A' ? ANN_FIELD_TONE : rowTag === 'V' || rowTag === 'E' || rowTag === 'D' || rowTag === 'N' ? VIDEO_FIELD_TONE : itemSoft} onEdit={blank ? blankEdit : onEdit} actions={isObj(v) && !blank ? <EntryActions listPath={path} index={i} length={value.length} value={v} /> : undefined} />
          ))}
        </div>
        )
      ))}
    </div>
  );
};

// A list item: framed with the level's trace line, title-like key first as its numbered name box.
// `inner` overrides the tone of the item's fields (e.g. an example's steps: light-blue labels, blue boxes).
const Item: React.FC<{ value: any; path: JsonPath; level: number; num: string; numPill?: string; inner?: Soft; onEdit?: (p: JsonPath, v: string) => void; actions?: React.ReactNode; tag?: string }> = ({ value, path, level, num, numPill, inner, onEdit, actions, tag }) => {
  const { collapsed, toggle } = React.useContext(JsonViewCtx);
  const key = path.join('.');
  const closed = collapsed.has(key);
  const t = tone(level);
  const { plain, path: rootPath, reviewHighlight } = React.useContext(RootCtx);
  const questionHighlight = reviewHighlight && path[path.length - 2] === 'questions' && path.length === rootPath.length + 2 && reviewHighlight.keys.includes(String(path[path.length - 1]))
    ? reviewHighlight.side
    : undefined;
  if (!isObj(value)) return <Leaf value={value} name={`Item ${num}`} path={path} onEdit={onEdit} boxTone={t.box} num={num} numTone={numPill ?? t.pill} />;
  // A guided-practice step / lesson video: "Step N" / "Video N" pill on its own; its Title is a field beneath.
  const tk = tag?.startsWith('Step ') || tag?.startsWith('Video ') || tag?.startsWith('Embed ') || tag?.startsWith('Read ') || tag?.startsWith('Image ') || tag?.startsWith('Annotation ') || tag?.startsWith('Segment ') || tag?.startsWith('Note ') ? null : titleKeyOf(value);
  const title = tk ? String(value[tk]).trim() : '';
  const grouped = tk === 'word' || tk === 'term' || tk === 'question';
  // Topic titles and term words are blue.
  const titleTone = tk === 'topic_heading' || tk === 'word' || tk === 'term' ? TOPIC_TONE : null;
  return (
    <div id={`jsonobj-${key}`}
      data-review-change={questionHighlight}
      className={`relative scroll-mt-4 ${questionHighlight ? `my-2.5 rounded-lg border py-2.5 pr-3 pl-5 ${questionHighlight === 'ai' ? 'border-green-400/60' : 'border-red-400/60'}` : 'my-1.5 py-1 pl-4'}`}>
      <div className="flex items-start">
        <button type="button" onClick={() => toggle(key)} aria-expanded={!closed} aria-label={closed ? 'Expand' : 'Collapse'}
          className="-ml-3.5 mr-0.5 mt-[7px] grid h-3.5 w-3.5 flex-shrink-0 place-items-center rounded text-slate-500 hover:bg-white/[0.08] hover:text-slate-200">
          <ChevronRight size={11} className={`transition-transform ${closed ? '' : 'rotate-90'}`} />
        </button>
        <div className="min-w-0 flex-1">
          {tk ? (
            isBox(value) ? (
            // A box's Data (numbered B1 …) in the same colour as its Preceded By / Explanation fields.
            <Leaf value={value[tk]} name={tk} path={[...path, tk]} onEdit={onEdit} num={num}
              boxTone={(inner ?? (grouped ? t.soft : undefined))?.box ?? 'border-violet-400/50 focus:border-violet-300'}
              numTone={(inner ?? (grouped ? t.soft : undefined))?.pill ?? 'bg-violet-500/20 text-violet-100 ring-violet-400/30'} />
          ) : (
            <Leaf value={value[tk]} name={tk} path={[...path, tk]} onEdit={onEdit} boxTone={titleTone ? titleTone.box : inner && grouped ? inner.box : t.box} num={num} numTone={tk === 'topic_heading' && titleTone ? titleTone.pill : numPill ?? (titleTone ? titleTone.pill : t.pill)} />
          )
          ) : !num ? null : (
            <span className={`mt-[3px] inline-grid h-[22px] min-w-[22px] place-items-center rounded-md px-1 font-sans text-[10.5px] font-bold tabular-nums ring-1 ${numPill ?? t.pill}`}>{num}</span>
          )}
          {tag && <span className={`ml-1.5 mt-[3px] inline-grid h-[22px] place-items-center rounded-md px-1.5 align-top font-sans text-[12px] font-semibold ring-1 ${numPill ?? t.pill}`}>{tag}</span>}
        </div>
        {actions && <span className="mt-[3px] flex">{actions}</span>}
      </div>
      {!closed && (
        // A content line's boxes (B1 …) sit right under its "First Line" pill (no header of their own).
        // Terms / MCQs: the definition, answer, options (and anything else) lines up with the word's box, past the number badge.
        // …in a lighter shade of the term's colour, since they belong to the same entry.
        <div className={tag ? 'pl-[32px]' : grouped || tk === 'topic_heading' || isBox(value) ? 'pl-[28px]' : ''}>
          <Fields value={value} path={path} level={level + 1} owner={title || undefined} numPrefix={`${num}.`} skip={tk} leafTone={inner ?? (grouped ? t.soft : undefined)} onEdit={onEdit} />
        </div>
      )}
    </div>
  );
};

// MCQ options as [A] [value] rows flush with the Options label, then the correct option as
// its own dropdown of the options (saved back in the answer's existing style: letter key,
// lower-case letter, or the option's text). Renders LaTeX and {bold} inside both the
// active selection and each dropdown item.
const Options: React.FC<{ value: any; name: string; path: JsonPath; tone: Soft; answer?: { key: string; value: any }; basePath: JsonPath; onEdit?: (p: JsonPath, v: string) => void }> = ({ value, name, path, tone: t, answer, basePath, onEdit }) => {
  const { editable } = React.useContext(JsonViewCtx);
  const root = React.useContext(RootCtx);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement | null>(null);
  const resourceOptions = !!resourceFormat(root.value) && !!root.onSplice && !!onEdit && editable(path);
  // Practice / Quiz use a 0-based integer correctAnswer; label options 1, 2, 3, 4 and match by index key.
  const numeric = answer?.key === 'correctAnswer';
  const rows: [string, string, any][] = Array.isArray(value)
    ? value.map((v, i) => [numeric ? String(i + 1) : String.fromCharCode(65 + i), String(i), v])
    : Object.entries(value).map(([k, v]) => [k.toUpperCase(), k, v]);
  const ans = answer ? String(answer.value ?? '').trim() : '';
  const byText = !numeric && !!ans && rows.some(([l, , v]) => typeof v === 'string' && v.trim() === ans && ans.toUpperCase() !== l);
  const lower = !numeric && !byText && !!ans && ans === ans.toLowerCase() && /[a-z]/.test(ans);
  const stored = (letter: string, k: string, v: any) => numeric ? k : (byText && typeof v === 'string' ? v : lower ? letter.toLowerCase() : letter);
  const current = numeric
    ? rows.find(([, k]) => k === ans)
    : rows.find(([l, , v]) => ans.toUpperCase() === l || (typeof v === 'string' && v.trim() === ans));
  const answerPath = answer ? [...basePath, answer.key] : null;
  const canEdit = !!onEdit && !!answerPath && editable(answerPath);
  const preview = (v: any) => { const x = typeof v === 'string' ? v : JSON.stringify(v); return x.length > 90 ? `${x.slice(0, 90)}…` : x; };

  React.useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <>
      <div id={`jsonobj-${path.join('.')}`} className="my-2.5 scroll-mt-4">
        <div className="flex items-center gap-2"><Pill className={t.pill}>{humanize(name)}</Pill>{resourceOptions && rows.length === 0 && <button type="button" aria-label="Add option" onClick={() => root.onSplice!(path, 0, '')} className="grid h-[22px] w-[22px] place-items-center rounded text-slate-400 ring-1 ring-white/[0.08] hover:text-white"><Plus size={12} /></button>}</div>
        <div className="mt-1.5 space-y-1">
          {rows.map(([letter, k, v], index) => (
            <Leaf key={k} value={v} name={`Option ${letter}`} path={[...path, Array.isArray(value) ? Number(k) : k]} onEdit={onEdit} boxTone={t.box} num={letter} numTone={t.pill} actions={resourceOptions ? <span className="flex items-center gap-1"><button type="button" aria-label="Add option below" disabled={rows.length >= 4} onClick={() => root.onSplice!(path, index + 1, '')} className="grid h-[22px] w-[22px] place-items-center rounded text-slate-400 ring-1 ring-white/[0.08] hover:text-white disabled:opacity-30"><Plus size={12} /></button>{index > 0 && (<button type="button" aria-label="Remove option" disabled={rows.length <= 1} onClick={() => root.onSplice!(path, index)} className="grid h-[22px] w-[22px] place-items-center rounded text-slate-400 ring-1 ring-white/[0.08] hover:text-rose-300 disabled:opacity-30"><X size={12} /></button>)}</span> : undefined} />
          ))}
        </div>
      </div>
      {answer && answerPath && (
        <div className="my-2.5" ref={menuRef}>
          <div className="mb-1.5"><Pill className={t.pill}>Correct option</Pill></div>
          <div className="relative">
            <button
              type="button"
              id={`json-${answerPath.join('.')}`}
              data-review-value=""
              disabled={!canEdit}
              aria-haspopup="listbox"
              aria-expanded={menuOpen}
              onClick={() => canEdit && setMenuOpen((o) => !o)}
              className={`flex w-full items-center justify-between gap-2 rounded-md border ${t.box} bg-black/30 px-2 py-1 text-left font-mono text-[12px] leading-[1.6] text-slate-100 focus:outline-none disabled:cursor-default disabled:opacity-70`}
            >
              <span className="min-w-0 flex-1 break-words">
                {current ? (
                  <>
                    <span className="mr-1 font-semibold">{current[0]}.</span>
                    {renderQuestionText(preview(current[2]))}
                  </>
                ) : (
                  <span className="text-slate-400">{ans ? `${ans} · not an option` : 'Choose the correct option…'}</span>
                )}
              </span>
              {canEdit && <ChevronDown size={13} className={`flex-shrink-0 text-slate-400 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />}
            </button>
            {menuOpen && canEdit && (
              <ul
                role="listbox"
                className="absolute left-0 right-0 z-30 mt-1 max-h-60 overflow-auto rounded-md border border-white/[0.12] bg-[#161618] py-1 shadow-xl"
              >
                {rows.map(([letter, k, v]) => {
                  const selected = current?.[0] === letter;
                  return (
                    <li key={letter} role="option" aria-selected={selected}>
                      <button
                        type="button"
                        onClick={() => {
                          onEdit!(answerPath, stored(letter, k, v));
                          setMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left font-mono text-[12px] leading-[1.6] transition-colors ${selected ? 'bg-white/[0.08] text-white' : 'text-slate-200 hover:bg-white/[0.05]'}`}
                      >
                        <span className="min-w-0 flex-1 break-words">
                          <span className="mr-1 font-semibold">{letter}.</span>
                          {renderQuestionText(preview(v))}
                        </span>
                        {selected && <Check size={12} className="flex-shrink-0 text-emerald-400" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </>
  );
};


// Exercise / assignment answers picked from a fixed set: True / False, or the fill-in-the-blank
// word bank. Resolved against the root content so the word bank can come from the section.
// `plain`: Legacy and StepWise cartridge content is drawn without the trace lines / dashed ticks.
const RootCtx = React.createContext<{ value: any; path: JsonPath; plain?: boolean; reviewHighlight?: { keys: string[]; side: 'ai' | 'existing' }; onSplice?: (listPath: JsonPath, index: number, value?: any) => void }>({ value: null, path: [] });
const getAt = (root: any, rel: JsonPath) => rel.reduce((n, k) => (n == null ? n : n[k as any]), root);
const answerChoices = (path: JsonPath, root: { value: any; path: JsonPath }): string[] | null => {
  const rel = path.slice(root.path.length);
  const n = rel.length;
  if (n < 4 || rel[n - 1] !== 'answer') return null;
  const inPractice = rel.some((s) => typeof s === 'string' && /^(exercises?|assignments?)$/i.test(s));
  if (!inPractice) return null;
  if (rel[n - 3] === 'true_or_false') return ['True', 'False'];
  if (rel[n - 3] === 'questions' && rel[n - 4] === 'fill_in_the_blank') {
    const bank = getAt(root.value, [...rel.slice(0, n - 3), 'word_bank']);
    return Array.isArray(bank) ? bank.map((w: any) => (typeof w === 'string' ? w : String(w?.word ?? w?.text ?? ''))).filter(Boolean) : [];
  }
  return null;
};
const AnswerSelect: React.FC<{ value: any; path: JsonPath; options: string[]; tf: boolean; tone: { pill: string; box: string }; onEdit?: (p: JsonPath, v: string) => void }> = ({ value, path, options, tf, tone: t, onEdit }) => {
  const { editable } = React.useContext(JsonViewCtx);
  const canEdit = !!onEdit && editable(path);
  const cur = value == null ? '' : String(value);
  const match = options.find((o) => o.trim().toLowerCase() === cur.trim().toLowerCase());
  // Save in the stored style: booleans stay booleans, lower-case "true" stays lower-case.
  const write = (o: string) => (tf && (typeof value === 'boolean' || cur === cur.toLowerCase()) && cur ? o.toLowerCase() : o);
  return (
    <div className="my-2.5">
      <div className="mb-1.5"><Pill className={t.pill}>Answer</Pill></div>
      <select id={`json-${path.join('.')}`} disabled={!canEdit} value={match ?? ''} onChange={(e) => onEdit!(path, write(e.target.value))}
        className={`block w-full rounded-md border ${t.box} bg-black/30 px-2 py-1 font-mono text-[12px] leading-[1.6] text-slate-100 focus:outline-none disabled:opacity-70`}>
        {!match && <option value="">{cur ? `${cur} · not in ${tf ? 'true / false' : 'word bank'}` : tf ? 'Choose true or false…' : options.length ? 'Choose from the word bank…' : 'Word bank is empty'}</option>}
        {options.map((o) => <option key={o} value={o} className="bg-[#161618]">{o}</option>)}
      </select>
    </div>
  );
};

// Problem format (StepWise renderProblem): text, equation (KaTeX) or image (content is the URL).
// Old "latex" is read as equation.
const PROBLEM_FORMATS = [['text', 'Text'], ['equation', 'Equation'], ['image', 'Image']] as const;
const FormatSelect: React.FC<{ value: any; path: JsonPath; tone: { pill: string; box: string }; label?: string; onEdit?: (p: JsonPath, v: string) => void }> = ({ value, path, tone: t, label = 'Format', onEdit }) => {
  const { editable } = React.useContext(JsonViewCtx);
  const canEdit = !!onEdit && editable(path);
  const cur = String(value ?? '').trim().toLowerCase();
  const match = PROBLEM_FORMATS.find(([v]) => v === (cur === 'latex' ? 'equation' : cur))?.[0];
  return (
    <div className="my-2.5">
      <div className="mb-1.5"><Pill className={t.pill}>{label}</Pill></div>
      <select id={`json-${path.join('.')}`} disabled={!canEdit} value={match ?? ''} onChange={(e) => onEdit!(path, e.target.value)}
        className={`block w-full rounded-md border ${t.box} bg-black/30 px-2 py-1 font-mono text-[12px] leading-[1.6] text-slate-100 focus:outline-none disabled:opacity-70`}>
        {!match && <option value="">{cur ? `${value} · unknown ${label.toLowerCase()}` : `Choose a ${label.toLowerCase()}…`}</option>}
        {PROBLEM_FORMATS.map(([v, l]) => <option key={v} value={v} className="bg-[#161618]">{l}</option>)}
      </select>
    </div>
  );
};

// Practice / Quiz MCQ Bloom's Taxonomy level dropdown.
const BloomTypeSelect: React.FC<{ value: any; path: JsonPath; tone: { pill: string; box: string }; onEdit?: (p: JsonPath, v: string) => void }> = ({ value, path, tone: t, onEdit }) => {
  const { editable } = React.useContext(JsonViewCtx);
  const canEdit = !!onEdit && editable(path);
  const raw = String(value ?? '').trim();
  const match = normalizeQuestionBloomType(value);
  return (
    <div className="my-2.5">
      <div className="mb-1.5"><Pill className={t.pill}>Type</Pill></div>
      <select data-review-value="" id={`json-${path.join('.')}`} disabled={!canEdit} value={match ?? ''} onChange={(e) => onEdit!(path, e.target.value)}
        className={`block w-full rounded-md border ${t.box} bg-black/30 px-2 py-1 font-mono text-[12px] leading-[1.6] text-slate-100 focus:outline-none disabled:opacity-70`}>
        <option value="" className="bg-[#161618]">{raw && !match ? `${raw} · unknown Bloom level` : 'Select Bloom’s Taxonomy level…'}</option>
        {QUESTION_BLOOM_TYPES.map((level) => <option key={level} value={level} className="bg-[#161618]">{level}</option>)}
      </select>
    </div>
  );
};

// Image link: the URL in its box with × (clears it and deletes the R2 file unless another field in
// this resource still points at it) and Upload when empty — like the outline's image fields.
// Also the lesson File URL field: same [link][×] / [empty][Upload], with its own R2 folder / file types / noun.
const ImageUrlField: React.FC<{ value: string; path: JsonPath; label?: string; onEdit?: (p: JsonPath, v: string) => void; onAnnotate?: () => void; onTranscribe?: () => void; transcribing?: boolean; tone?: { pill: string; box: string }; folder?: string; accept?: string; noun?: string }> = ({ value, path, label = 'Image Url', onEdit, onAnnotate, onTranscribe, transcribing, tone: it = IMAGE_TONE, folder = 'Resources/Images', accept = 'image/*', noun = 'image' }) => {
  const { editable } = React.useContext(JsonViewCtx);
  const root = React.useContext(RootCtx);
  const [busy, setBusy] = React.useState<'upload' | 'remove' | null>(null);
  const canEdit = !!onEdit && editable(path);
  const url = value.trim();
  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setBusy('upload');
    try { onEdit!(path, await uploadToR2(f, folder)); }
    catch (err: any) { toast.error(`Upload failed: ${err?.message ?? err}`); }
    finally { setBusy(null); }
  };
  const remove = async () => {
    setBusy('remove');
    try {
      const uses = JSON.stringify(root.value ?? null).split(JSON.stringify(url)).length - 1;
      if (uses <= 1) await deleteFromR2([url]);
      onEdit!(path, '');
      toast.success(`${noun[0].toUpperCase()}${noun.slice(1)} removed — save to keep the change`);
    } catch (err: any) { toast.error(`Couldn't delete the ${noun}: ${err?.message ?? err}`); }
    finally { setBusy(null); }
  };
  // Box narrowed to make room: [url box][×] when set, [empty box][Upload] when not (one file).
  return (
    <div className="my-2.5">
      <div className="mb-1.5"><Pill className={it.pill}>{label}</Pill></div>
      <div className={`flex gap-1.5 ${(onAnnotate || onTranscribe) && url ? 'items-stretch' : 'items-start'}`}>
        <div id={`json-${path.join('.')}`} className={`min-w-0 flex-1 rounded-md border ${it.box.split(' ')[0]} bg-black/30 px-2 py-1 font-mono text-[12px] leading-[1.6] ${(onAnnotate || onTranscribe) && url ? 'min-h-[60px]' : ''}`}>
          {url ? (
            <a data-review-value="" href={url} target="_blank" rel="noreferrer" className="block break-all text-slate-200 hover:text-pink-200 hover:underline">{url}</a>
          ) : (
            <span className="italic text-slate-600">No {noun}</span>
          )}
        </div>
        {canEdit && (url ? (
          // [×] with [Annotate] under it — together exactly the height of the image box.
          <div className="flex flex-shrink-0 flex-col gap-[2px]">
          <button type="button" onClick={remove} disabled={!!busy || transcribing} aria-label={`Remove ${noun}`} title={`Remove ${noun}`}
            className="grid min-h-[29px] w-[29px] flex-1 place-items-center rounded-md border border-pink-400/40 bg-pink-500/10 text-pink-200 hover:border-rose-400/60 hover:bg-rose-500/20 hover:text-rose-200 disabled:pointer-events-none disabled:opacity-60">
            {busy === 'remove' ? <Loader2 size={13} className="animate-spin" /> : <X size={13} />}
          </button>
          {onAnnotate && (
            <button type="button" onClick={onAnnotate} aria-label="Annotate image" title="Annotate"
              className="grid min-h-[29px] w-[29px] flex-1 place-items-center rounded-md border border-amber-300/45 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20 hover:text-amber-100">
              <MapPin size={13} />
            </button>
          )}
          {onTranscribe && (
            <button type="button" onClick={onTranscribe} disabled={!!busy || transcribing} aria-label="Transcribe video" title={transcribing ? 'Transcribing video…' : 'Transcribe the uploaded video with AI'}
              className="grid min-h-[29px] w-[29px] flex-1 place-items-center rounded-md border border-amber-300/45 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20 disabled:pointer-events-none disabled:opacity-40">
              {transcribing ? <Loader2 size={13} className="animate-spin" /> : <FileAudio size={13} />}
            </button>
          )}
          </div>
        ) : (
          <label title={`Upload one ${noun}`}
            className={`flex h-[29px] flex-shrink-0 cursor-pointer items-center gap-1 rounded-md border border-pink-400/40 bg-pink-500/10 px-2 font-sans text-[11px] font-semibold text-pink-200 hover:bg-pink-500/20 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
            {busy === 'upload' ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
            {busy === 'upload' ? 'Uploading…' : 'Upload'}
            <input type="file" accept={accept} className="hidden" onChange={onPick} />
          </label>
        ))}
      </div>
    </div>
  );
};

// Image annotations (like the coursework Read pins): each pin maps one of the step's explanations
// (exp_index) to a grid point on the image — stored on the value as annotations: [{ exp_index, col, row }].
// Same dot grid as the Read editor: 40 × 28, or 28 × 40 for a portrait image.
export const annotationGrid = (portrait: boolean) => (portrait ? { cols: 28, rows: 40 } : { cols: 40, rows: 28 });
export const ANN_PAD = 1; // % inset so edge dots aren't clipped
export const annPos = (n: number, count: number) => ANN_PAD + ((n - 1) / (count - 1)) * (100 - 2 * ANN_PAD);
const ANN_TONE = { pill: 'bg-amber-400/20 text-amber-100 ring-amber-300/45', pin: 'bg-amber-400 text-slate-950', box: 'border-amber-300/35' };

type Pin = { exp_index?: number; col: number; row: number; cols?: number; rows?: number };

// Everything the inline view and the Annotate modal share: pins (in stored order), the step's
// explanations, and the edits (place / move / remove / re-point).
const usePins = (valuePath: JsonPath, annotations: any, onEdit?: (p: JsonPath, v: string) => void) => {
  const root = React.useContext(RootCtx);
  const { editable } = React.useContext(JsonViewCtx);
  const canEdit = !!root.onSplice && editable(valuePath);
  const listPath = [...valuePath, 'annotations'];
  const raw: any[] = Array.isArray(annotations) ? annotations : [];
  const pins: Pin[] = raw.map((a) => readPin(a) ?? { col: 0, row: 0 });
  const step = getAt(root.value, [...valuePath.slice(root.path.length, -1)]);
  const expKey = Object.hasOwn(step ?? {}, 'follow_this') ? 'follow_this' : 'explanation';
  const expValue = step?.[expKey];
  const expList: any[] = Array.isArray(expValue) ? expValue : expValue ? [expValue] : [];
  const exps: { n: number; text: string; i: number }[] = expList
    .map((e: any, i: number) => ({ n: Number(isObj(e) && e.exp_index != null ? e.exp_index : i + 1), text: String(isObj(e) ? e.text ?? '' : e ?? ''), i }));
  const expText = (n?: number) => exps.find((e) => e.n === n)?.text ?? '';
  // Step explanations: add one at the end (same shape as the others — { text, exp_index } or a plain
  // string), or edit one's text in place.
  const expPath = [...valuePath.slice(0, -1), expKey];
  const addExp = (text: string) => {
    const n = Math.max(0, ...exps.map((x) => x.n)) + 1;
    const plain = expList.length > 0 && expList.every((e) => typeof e === 'string');
    root.onSplice!(expPath, expList.length, plain ? text : { text, exp_index: n });
    return n;
  };
  const editExp = (i: number, text: string) => onEdit?.(isObj(expList[i]) ? [...expPath, i, 'text'] : [...expPath, i], text);
  const make = (col: number, row: number, cols: number, rows: number, exp?: number) => ({ position: { col, row }, reference: { cols, rows }, exp_index: exp });
  const add = (col: number, row: number, cols: number, rows: number, exp?: number) => {
    const used = new Set(pins.map((a) => a.exp_index));
    root.onSplice!(listPath, pins.length, make(col, row, cols, rows, exp ?? exps.find((x) => !used.has(x.n))?.n ?? exps[0]?.n ?? pins.length + 1));
  };
  const move = (i: number, col: number, row: number, cols: number, rows: number, exp?: number) => {
    root.onSplice!(listPath, i);
    root.onSplice!(listPath, i, make(col, row, cols, rows, pins[i].exp_index ?? exp));
  };
  const remove = (i: number) => { if (i > 0) root.onSplice!(listPath, i); };
  const repoint = (i: number, n: string) => onEdit?.([...listPath, i, 'exp_index'], n);
  return { canEdit, pins, exps, expText, add, move, remove, repoint, addExp, editExp };
};

// The image with its dot grid and pins. A click reports the snapped grid point (or the pin hit).
const AnnotCanvas: React.FC<{
  url: string; pins: Pin[]; active: number | null; canEdit: boolean; big?: boolean; expText: (n?: number) => string;
  onPoint: (col: number, row: number, cols: number, rows: number, hit: number) => void;
  layout?: 'portrait' | 'landscape';
}> = ({ url, pins, active, canEdit, big, expText, onPoint, layout }) => {
  const [natural, setPortrait] = React.useState(false);
  const portrait = layout ? layout === 'portrait' : natural;
  const { cols, rows } = annotationGrid(portrait);
  const px = (a: Pin) => annPos(a.col, a.cols ?? cols);
  const py = (a: Pin) => annPos(a.row, a.rows ?? rows);
  const click = (e: React.MouseEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const fx = ((e.clientX - b.left) / b.width) * 100, fy = ((e.clientY - b.top) / b.height) * 100;
    const col = Math.max(1, Math.min(cols, Math.round(((fx - ANN_PAD) / (100 - 2 * ANN_PAD)) * (cols - 1)) + 1));
    const row = Math.max(1, Math.min(rows, Math.round(((fy - ANN_PAD) / (100 - 2 * ANN_PAD)) * (rows - 1)) + 1));
    const hit = pins.findIndex((a) => a.col > 0 && Math.abs(px(a) - annPos(col, cols)) < 1.3 && Math.abs(py(a) - annPos(row, rows)) < 1.3);
    onPoint(col, row, cols, rows, hit);
  };
  return (
    <div className={`relative inline-block max-w-full overflow-hidden rounded-lg border ${ANN_TONE.box} bg-white`}>
      <img src={url} alt="" draggable={false} className={`block max-w-full select-none ${big ? 'max-h-[72vh]' : 'max-h-[420px]'}`}
        onLoad={(e) => setPortrait(e.currentTarget.naturalHeight > e.currentTarget.naturalWidth)} />
      <div onClick={click} className={`group absolute inset-0 ${canEdit ? 'cursor-crosshair' : ''}`}>
        {canEdit && (
          <svg className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity ${big ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
            {Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (
              <circle key={`${r}-${c}`} cx={`${annPos(c + 1, cols)}%`} cy={`${annPos(r + 1, rows)}%`} r={big ? 1.8 : 1.4} className="fill-slate-500/45" />
            )))}
          </svg>
        )}
        {pins.map((a, i) => a.col > 0 && (
          <span key={i} title={expText(a.exp_index)} style={{ left: `${px(a)}%`, top: `${py(a)}%` }}
            className={`pointer-events-none absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full px-1 font-black shadow-md ring-2 ring-white transition-transform ${big ? 'h-7 min-w-7 text-[12px]' : 'h-[22px] min-w-[22px] text-[11px]'} ${ANN_TONE.pin} ${active === i ? 'scale-125 ring-amber-200' : ''}`}>
            {a.exp_index ?? '?'}
          </span>
        ))}
      </div>
    </div>
  );
};

// Annotate modal: the image on the left (click to place), the step's explanation points on the right.
// Pick an explanation, then click the image to place (or move) its pin.
const AnnotateModal: React.FC<{ url: string; valuePath: JsonPath; annotations: any; onEdit?: (p: JsonPath, v: string) => void; onClose: () => void }> = ({ url, valuePath, annotations, onEdit, onClose }) => {
  const { canEdit, pins, exps, expText, add, move, remove, addExp, editExp } = usePins(valuePath, annotations, onEdit);
  const [draft, setDraft] = React.useState('');
  const submit = () => { const t = draft.trim(); if (!t) return; setTarget(addExp(t)); setDraft(''); };
  const firstFree = exps.find((x) => !pins.some((a) => a.exp_index === x.n))?.n ?? exps[0]?.n ?? null;
  const [target, setTarget] = React.useState<number | null>(firstFree);
  React.useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  const pinOf = (n: number) => pins.findIndex((a) => a.exp_index === n && a.col > 0);
  const point = (col: number, row: number, cols: number, rows: number, hit: number) => {
    if (hit >= 0) return setTarget(pins[hit].exp_index ?? null);
    if (!canEdit) return;
    const n = target ?? firstFree ?? undefined;
    // Reuse that explanation's entry (placed or not yet), else an empty one, else add.
    let at = n != null ? pins.findIndex((a) => a.exp_index === n) : -1;
    if (at < 0) at = pins.findIndex((a) => a.col <= 0 && a.exp_index == null);
    if (at >= 0) move(at, col, row, cols, rows, n); else add(col, row, cols, rows, n);
    // Then move on to the next explanation without a pin.
    const placed = new Set([...pins.map((a) => a.exp_index), n]);
    setTarget(exps.find((x) => !placed.has(x.n))?.n ?? n ?? null);
  };
  const active = target != null ? pinOf(target) : -1;
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex max-h-[92vh] w-full max-w-[1200px] flex-col overflow-hidden rounded-2xl bg-[#0f1218] shadow-2xl ring-1 ring-white/10">
        <div className="flex items-center gap-2 border-b border-white/[0.07] px-4 py-2.5">
          <Pill className={ANN_TONE.pill}>Annotate</Pill>
          <span className="text-[11.5px] text-slate-400">{canEdit ? 'Pick an explanation, then click a point on the image to place its pin.' : 'Read only'}</span>
          <span className="ml-auto text-[11px] tabular-nums text-slate-500">{pins.filter((a) => a.col > 0).length} / {exps.length} placed</span>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-7 w-7 place-items-center rounded-md text-slate-400 ring-1 ring-white/[0.08] hover:text-white"><X size={14} /></button>
        </div>
        <div className="flex min-h-0 flex-1 gap-4 overflow-hidden p-4">
          <div className="flex min-w-0 flex-[3] items-start justify-center overflow-auto">
            <AnnotCanvas url={url} pins={pins} active={active >= 0 ? active : null} canEdit={canEdit} big expText={expText} onPoint={point} />
          </div>
          <div className="flex min-w-[260px] flex-[2] flex-col overflow-hidden">
            <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">Explanation points</p>
            <ol className="min-h-0 flex-1 space-y-1.5 overflow-auto pr-1">
              {exps.length === 0 && <li className="text-[12px] italic text-slate-500">This step has no explanations yet.</li>}
              {exps.map((x) => {
                const at = pinOf(x.n), p = at >= 0 ? pins[at] : null, on = target === x.n;
                return (
                  <li key={x.n}>
                    <div role="button" tabIndex={0} onClick={() => setTarget(x.n)} onKeyDown={(e) => e.key === 'Enter' && setTarget(x.n)}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-2.5 py-2 transition-colors ${on ? 'border-amber-300/70 bg-amber-400/[0.08]' : 'border-white/[0.07] bg-white/[0.02] hover:border-white/15'}`}>
                      <span className={`mt-[1px] grid h-6 min-w-6 place-items-center rounded-full px-1 text-[11px] font-black ${p ? ANN_TONE.pin : 'bg-white/[0.07] text-slate-300'}`}>{x.n}</span>
                      <div className="min-w-0 flex-1">
                        {canEdit ? (
                          <textarea value={x.text} rows={1} ref={fitHeight} placeholder="Empty explanation"
                            onClick={(e) => { e.stopPropagation(); setTarget(x.n); }} onChange={(e) => { fitHeight(e.currentTarget); editExp(x.i, e.target.value); }}
                            className="block w-full resize-none overflow-hidden rounded border border-transparent bg-transparent px-1 py-0.5 -mx-1 text-[12.5px] leading-snug text-slate-200 outline-none placeholder:italic placeholder:text-slate-500 hover:border-white/10 focus:border-amber-300/50 focus:bg-black/30" />
                        ) : (
                          <p className="text-[12.5px] leading-snug text-slate-200">{x.text || <span className="italic text-slate-500">Empty explanation</span>}</p>
                        )}
                        <p className="mt-1 font-mono text-[10.5px] tabular-nums text-slate-500">
                          {p ? <>Col {p.col} × Row {p.row} <span className="text-slate-600">· ref {p.cols ?? '—'} × {p.rows ?? '—'}</span></> : on && canEdit ? <span className="text-amber-300/90">Click the image to place</span> : 'Not placed'}
                        </p>
                      </div>
                      {p && canEdit && at > 0 && (
                        <button type="button" aria-label="Remove pin" onClick={(e) => { e.stopPropagation(); remove(at); }}
                          className="grid h-[22px] w-[22px] flex-shrink-0 place-items-center rounded text-slate-400 ring-1 ring-white/[0.08] hover:text-rose-300"><X size={12} /></button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
            {canEdit && (
              <div className="mt-2 flex items-end gap-1.5 border-t border-white/[0.07] pt-2.5">
                <textarea value={draft} rows={1} ref={fitHeight} placeholder={`Explanation ${Math.max(0, ...exps.map((x) => x.n)) + 1}…`}
                  onChange={(e) => { fitHeight(e.currentTarget); setDraft(e.target.value); }}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
                  className="min-w-0 flex-1 resize-none overflow-hidden rounded-md border border-amber-300/30 bg-black/30 px-2 py-1.5 text-[12.5px] leading-snug text-slate-200 outline-none placeholder:text-slate-500 focus:border-amber-200/60" />
                <button type="button" onClick={submit} disabled={!draft.trim()}
                  className="flex h-[31px] flex-shrink-0 items-center gap-1 rounded-md border border-amber-300/45 bg-amber-400/10 px-2.5 text-[11.5px] font-semibold text-amber-200 hover:bg-amber-400/20 disabled:pointer-events-none disabled:opacity-40">
                  <Plus size={12} /> Add
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};

// Lesson Read / Present image annotations: { title, comment, position: "Col N × Row N" } on the
// slide's own grid (gridLayout). Click the image to add a pin; select one to edit, move or remove it.
const readPos = (a: any) => String(a?.position ?? '').match(/Col\s*(\d+)\s*[×x]\s*Row\s*(\d+)/i);
const SlideAnnotateModal: React.FC<{ url: string; listPath: JsonPath; annotations: any; layout: 'portrait' | 'landscape'; onEdit?: (p: JsonPath, v: string) => void; onClose: () => void }> = ({ url, listPath, annotations, layout, onEdit, onClose }) => {
  const root = React.useContext(RootCtx);
  const { editable } = React.useContext(JsonViewCtx);
  const canEdit = !!root.onSplice && !!onEdit && editable(listPath);
  const raw: any[] = Array.isArray(annotations) ? annotations : [];
  const { cols, rows } = annotationGrid(layout === 'portrait');
  const pins: Pin[] = raw.map((a, i) => { const m = readPos(a); return { col: m ? +m[1] : 0, row: m ? +m[2] : 0, cols, rows, exp_index: i + 1 }; });
  const [sel, setSel] = React.useState<number | null>(null);
  const [moving, setMoving] = React.useState(false);
  React.useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  const pos = (c: number, r: number) => `Col ${c} × Row ${r}`;
  const point = (col: number, row: number, _c: number, _r: number, hit: number) => {
    if (hit >= 0 && !moving) { setSel(hit); return; }
    if (!canEdit) return;
    if (moving && sel != null) { onEdit!([...listPath, sel, 'position'], pos(col, row)); setMoving(false); return; }
    root.onSplice!(listPath, raw.length, { index: raw.length + 1, title: '', comment: '', position: pos(col, row) });
    setSel(raw.length);
  };
  const remove = (i: number) => { if (i === 0) return; root.onSplice!(listPath, i); setSel(null); setMoving(false); };
  const box = 'block w-full resize-none overflow-hidden rounded-md border border-white/[0.08] bg-black/30 px-2 py-1 text-[12.5px] leading-snug text-slate-200 outline-none placeholder:text-slate-500 focus:border-amber-300/50';
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex max-h-[92vh] w-full max-w-[1200px] flex-col overflow-hidden rounded-2xl bg-[#0f1218] shadow-2xl ring-1 ring-white/10">
        <div className="flex items-center gap-2 border-b border-white/[0.07] px-4 py-2.5">
          <Pill className={ANN_TONE.pill}>Annotate</Pill>
          <span className="text-[11.5px] text-slate-400">{!canEdit ? 'Read only' : moving ? 'Click the new spot for the selected pin.' : 'Click the image to add a pin. Click a pin to select it.'}</span>
          <span className="ml-auto text-[11px] tabular-nums text-slate-500">{raw.length} pin{raw.length === 1 ? '' : 's'} · {layout}</span>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-7 w-7 place-items-center rounded-md text-slate-400 ring-1 ring-white/[0.08] hover:text-white"><X size={14} /></button>
        </div>
        <div className="flex min-h-0 flex-1 gap-4 overflow-hidden p-4">
          <div className="flex min-w-0 flex-[3] items-start justify-center overflow-auto">
            <AnnotCanvas url={url} pins={pins} active={sel} canEdit={canEdit} big layout={layout} expText={(n) => String(raw[(n ?? 0) - 1]?.title ?? '')} onPoint={point} />
          </div>
          <div className="flex min-w-[260px] flex-[2] flex-col overflow-hidden">
            <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">Pins</p>
            <ol className="min-h-0 flex-1 space-y-1.5 overflow-auto pr-1">
              {raw.length === 0 && <li className="text-[12px] italic text-slate-500">No pins yet.{canEdit ? ' Click the image to add one.' : ''}</li>}
              {raw.map((a, i) => {
                const on = sel === i, p = pins[i];
                return (
                  <li key={i}>
                    <div role="button" tabIndex={0} onClick={() => { setSel(i); if (sel !== i) setMoving(false); }} onKeyDown={(e) => e.key === 'Enter' && setSel(i)}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-2.5 py-2 transition-colors ${on ? 'border-amber-300/70 bg-amber-400/[0.08]' : 'border-white/[0.07] bg-white/[0.02] hover:border-white/15'}`}>
                      <span className={`mt-[1px] grid h-6 min-w-6 place-items-center rounded-full px-1 text-[11px] font-black ${p.col > 0 ? ANN_TONE.pin : 'bg-white/[0.07] text-slate-300'}`}>{i + 1}</span>
                      <div className="min-w-0 flex-1 space-y-1">
                        {canEdit ? (<>
                          <textarea value={String(a?.title ?? '')} rows={1} ref={fitHeight} placeholder="Title" onChange={(e) => { fitHeight(e.currentTarget); onEdit!([...listPath, i, 'title'], e.target.value); }} className={`${box} font-semibold`} />
                          <textarea value={String(a?.comment ?? '')} rows={1} ref={fitHeight} placeholder="Comment" onChange={(e) => { fitHeight(e.currentTarget); onEdit!([...listPath, i, 'comment'], e.target.value); }} className={box} />
                        </>) : (<>
                          <p className="text-[12.5px] font-semibold text-slate-200">{a?.title || <span className="italic text-slate-500">Untitled</span>}</p>
                          {a?.comment && <p className="text-[12px] text-slate-300">{a.comment}</p>}
                        </>)}
                        <p className="font-mono text-[10.5px] tabular-nums text-slate-500">
                          {on && moving ? <span className="text-amber-300/90">Click the image to move</span> : p.col > 0 ? pos(p.col, p.row) : 'Not placed'}
                        </p>
                      </div>
                      {canEdit && (
                        <div className="flex flex-shrink-0 flex-col gap-1">
                          <button type="button" aria-label="Move pin" title="Move" onClick={(e) => { e.stopPropagation(); setSel(i); setMoving(!(on && moving)); }}
                            className={`grid h-[22px] w-[22px] place-items-center rounded ring-1 ring-white/[0.08] ${on && moving ? 'bg-amber-400/20 text-amber-200' : 'text-slate-400 hover:text-amber-200'}`}><MapPin size={12} /></button>
                          {i > 0 && (<button type="button" aria-label="Remove pin" title="Remove" onClick={(e) => { e.stopPropagation(); remove(i); }}
                            className="grid h-[22px] w-[22px] place-items-center rounded text-slate-400 ring-1 ring-white/[0.08] hover:text-rose-300"><X size={12} /></button>)}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
// "Annotate" bar above a Read slide's / image's annotations list (opens SlideAnnotateModal).
const SlideAnnotate: React.FC<{ url: string; listPath: JsonPath; annotations: any; layout: 'portrait' | 'landscape'; onEdit?: (p: JsonPath, v: string) => void }> = (props) => {
  const [open, setOpen] = React.useState(false);
  const n = Array.isArray(props.annotations) ? props.annotations.length : 0;
  return (
    <div className="my-2.5">
      <button type="button" onClick={() => setOpen(true)} disabled={!props.url} title={props.url ? 'Place and edit pins on the image' : 'Add the image first'}
        className="flex h-[29px] items-center gap-1.5 rounded-md border border-amber-300/45 bg-amber-400/10 px-2.5 font-sans text-[11.5px] font-semibold text-amber-200 hover:bg-amber-400/20 disabled:pointer-events-none disabled:opacity-40">
        <MapPin size={12} /> Annotate image{n ? ` · ${n} pin${n === 1 ? '' : 's'}` : ''}
      </button>
      {open && props.url && <SlideAnnotateModal {...props} onClose={() => setOpen(false)} />}
    </div>
  );
};

const PresentImageFile: React.FC<{ value: string; path: JsonPath; image: Record<string, any>; imagePath: JsonPath; tone: Soft; onEdit?: (p: JsonPath, v: string) => void }> = ({ value, path, image, imagePath, tone: fieldTone, onEdit }) => {
  const [open, setOpen] = React.useState(false);
  const url = String(image.url || value).trim();
  return (
    <>
      <ImageUrlField value={value} path={path} label="File URL" onEdit={onEdit} tone={fieldTone} folder="Coursework/Images/Read" onAnnotate={url ? () => setOpen(true) : undefined} />
      {open && url && <SlideAnnotateModal url={url} listPath={[...imagePath, 'annotations']} annotations={image.annotations ?? []} layout={image.gridLayout === 'portrait' ? 'portrait' : 'landscape'} onEdit={onEdit} onClose={() => setOpen(false)} />}
    </>
  );
};

const LessonVideoFile: React.FC<{ value: string; path: JsonPath; video: Record<string, any>; tone: Soft; onEdit?: (p: JsonPath, v: string) => void }> = ({ value, path, video, tone: fieldTone, onEdit }) => {
  const { editable } = React.useContext(JsonViewCtx);
  const [transcribing, setTranscribing] = React.useState(false);
  const inFlight = React.useRef(false);
  const current = React.useRef({ value, id: video.id, transcript: video.transcript, path: path.join('.'), editable: editable(path) });
  current.current = { value, id: video.id, transcript: video.transcript, path: path.join('.'), editable: editable(path) };
  React.useEffect(() => () => { current.current.editable = false; }, []);
  const transcribe = async () => {
    if (!onEdit || !value.trim() || inFlight.current || !editable(path)) return;
    const snapshot = { ...current.current };
    inFlight.current = true;
    setTranscribing(true);
    try {
      const { data, error } = await supabase.functions.invoke('aura-transcribe-video', { body: { url: value.trim() } });
      if (error) throw error;
      if (typeof data?.transcript !== 'string' || !data.transcript.trim()) throw new Error(data?.error || 'No transcript returned');
      const latest = current.current;
      if (!latest.editable || latest.value !== snapshot.value || latest.id !== snapshot.id || latest.path !== snapshot.path || latest.transcript !== snapshot.transcript) {
        toast.message('Video or transcript changed during transcription. Result was not applied.');
        return;
      }
      onEdit([...path.slice(0, -1), 'transcript'], data.transcript);
      toast.success('Transcript added to draft — save Lesson to keep it');
    } catch (error: any) { toast.error(`Transcription failed: ${error?.message ?? error}`); }
    finally { inFlight.current = false; setTranscribing(false); }
  };
  return <ImageUrlField value={value} path={path} label="File URL" onEdit={onEdit} tone={fieldTone} folder="Coursework/Videos/Main" accept="video/*" noun="video" onTranscribe={transcribe} transcribing={transcribing} />;
};

// Inline under the image value (no image — that's in the Annotate modal), in the value's Type colour:
// Annotations, then each pin as "[n] Annotator n." with its Position / Reference / Exp_Index boxes.
const ImageAnnotations: React.FC<{ url: string; valuePath: JsonPath; annotations: any; tone: Soft; onEdit?: (p: JsonPath, v: string) => void }> = ({ valuePath, annotations, tone: t, onEdit }) => {
  const { canEdit, pins: stored, exps, remove, repoint } = usePins(valuePath, annotations, onEdit);
  const { collapsed, toggle } = React.useContext(JsonViewCtx);
  const key = [...valuePath, 'annotations'].join('.');
  const closed = collapsed.has(key);
  // No pins yet: one blank Annotator 1 (not written until something is filled in).
  const virtual = stored.length === 0;
  const pins = virtual ? [{ col: 0, row: 0 } as Pin] : stored;
  const box = `w-full rounded-md border ${t.box.split(' ')[0]} bg-black/30 px-2 py-1 font-mono text-[12px] leading-[1.6] text-slate-200`;
  const field = (label: string, body: React.ReactNode) => (
    <div className="mt-2">
      <div className="mb-1.5"><Pill className={t.pill}>{label}</Pill></div>
      {body}
    </div>
  );
  return (
    <div className="my-2.5">
      <div id={`jsonobj-${key}`} className="mb-1.5 flex items-center gap-1.5">
        <button type="button" onClick={() => toggle(key)} aria-expanded={!closed} className="-ml-[15px] flex items-center gap-1 transition-opacity hover:opacity-80">
          <ChevronRight size={11} className={`flex-shrink-0 text-slate-400 transition-transform ${closed ? '' : 'rotate-90'}`} />
          <Pill className={t.pill}>Annotations</Pill>
        </button>
        <span className="text-[10.5px] tabular-nums text-slate-500">{stored.length}</span>
      </div>
      {!closed && pins.map((a, i) => (
        <div key={i} className="pb-1 pt-2">
          <div className="flex items-center gap-1.5">
            <span className={`grid h-5 min-w-5 place-items-center rounded-[4px] px-1 text-[10.5px] font-black tabular-nums ring-1 ${t.pill}`}>{i + 1}</span>
            <Pill className={t.pill}>Annotator {i + 1}</Pill>
            {canEdit && !virtual && i > 0 && (
              <button type="button" aria-label="Remove annotation" onClick={() => remove(i)}
                className="ml-auto grid h-[22px] w-[22px] place-items-center rounded text-slate-400 ring-1 ring-white/[0.08] hover:text-rose-300">
                <X size={12} />
              </button>
            )}
          </div>
          {/* Fields line up with the "Annotator n" pill (past the 20px badge + 6px gap). */}
          <div className="pl-[26px]">
          {field('Position', <div className={box}>{a.col > 0 ? `Col ${a.col} × Row ${a.row}` : '\u00a0'}</div>)}
          {field('Reference', <div className={box}>{a.cols ? `${a.cols} × ${a.rows}` : '\u00a0'}</div>)}
          {field('Exp_Index', (
            <>
              <select value={a.exp_index ?? ''} disabled={!canEdit} onChange={(e) => repoint(i, e.target.value)} className={`${box} font-sans outline-none ${t.box} disabled:opacity-80`}>
                {a.exp_index == null && <option value="">Pick explanation</option>}
                {exps.map((x) => <option key={x.n} value={x.n}>{x.n}{x.text ? ` · ${x.text.slice(0, 70)}` : ''}</option>)}
                {a.exp_index != null && !exps.some((x) => x.n === a.exp_index) && <option value={a.exp_index}>{a.exp_index} (missing)</option>}
              </select>
            </>
          ))}
          </div>
        </div>
      ))}
    </div>
  );
};

// A step image value: Image box (with Annotate under ×), then the image and its annotations.
const ImageValue: React.FC<{ url: string; at: JsonPath; valuePath: JsonPath; annotations: any; tone: Soft; put?: (p: JsonPath, v: string) => void; onEdit?: (p: JsonPath, v: string) => void }> = ({ url, at, valuePath, annotations, tone: t, put, onEdit }) => {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <ImageUrlField value={url} path={at} label="Image" onEdit={put} onAnnotate={url ? () => setOpen(true) : undefined} />
      {url && <ImageAnnotations url={url} valuePath={valuePath} annotations={annotations} tone={t} onEdit={onEdit} />}
      {open && url && <AnnotateModal url={url} valuePath={valuePath} annotations={annotations} onEdit={onEdit} onClose={() => setOpen(false)} />}
    </>
  );
};

// A step's worked example(s): "Examples" + count, then each one as "Example N" with its fields
// (Problem → Final answer …) under it. A single object reads as one example at its own path.
const Examples: React.FC<{ value: any; path: JsonPath; numPrefix: string; level: number; onEdit?: (p: JsonPath, v: string) => void }> = ({ value, path, numPrefix, level, onEdit }) => {
  const { collapsed, toggle } = React.useContext(JsonViewCtx);
  const { editable } = React.useContext(JsonViewCtx);
  const root = React.useContext(RootCtx);
  const t = tone(level);
  const key = path.join('.');
  const closed = collapsed.has(key);
  const items: [any, JsonPath][] = Array.isArray(value) ? value.map((v, i) => [v, [...path, i]]) : [[value, path]];
  return (
    <div id={`jsonobj-${key}`} className="mt-3 scroll-mt-4">
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => toggle(key)} aria-expanded={!closed} className="-ml-[15px] flex items-center gap-1 text-left transition-opacity hover:opacity-80">
          <ChevronRight size={11} className={`flex-shrink-0 text-slate-400 transition-transform ${closed ? '' : 'rotate-90'}`} />
          <Pill className={t.pill}>Examples</Pill>
        </button>
        {Array.isArray(value) && value.length === 0 && root.onSplice && editable(path) && <button type="button" aria-label="Add example" onClick={() => root.onSplice!(path, 0, resourceBlankEntry(resourceFormat(root.value) ?? 'stepwise', String(path[path.length - 1]), path) ?? newResourceExample())} className="grid h-[22px] w-[22px] place-items-center rounded-md text-slate-400 ring-1 ring-white/[0.08] hover:text-white"><Plus size={12} /></button>}
        <span className={`ml-1 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 font-sans text-[10px] font-bold tabular-nums ring-1 ${t.pill}`}>{items.length}</span>
      </div>
      {!closed && (
        // Example rows start on the Examples line (chevron in the same gutter); their fields indent under them.
        <div className="mt-1">
          {items.map(([v, p], i) => {
            // Own fold key (a single example shares the Examples path).
            const ek = `${key}#ex${i}`;
            const shut = collapsed.has(ek);
            return (
            <div key={i} id={Array.isArray(value) ? `jsonobj-${p.join('.')}` : undefined} className="my-2.5 scroll-mt-4">
              <div className="flex items-center"><button type="button" onClick={() => toggle(ek)} aria-expanded={!shut} className="-ml-[15px] flex items-center gap-1 text-left transition-opacity hover:opacity-80">
                <ChevronRight size={11} className={`flex-shrink-0 text-slate-400 transition-transform ${shut ? '' : 'rotate-90'}`} />
                <span className={`inline-grid h-[20px] min-w-[20px] place-items-center rounded-md px-1 font-sans text-[10.5px] font-bold tabular-nums ring-1 ${tone(BLUE).pill}`}>{numPrefix}{i + 1}</span>
                <Pill className={tone(BLUE).pill}>Example {i + 1}</Pill>
              </button>
              {Array.isArray(value) && <EntryActions listPath={path} index={i} length={value.length} value={v} />}</div>
              {!shut && <div className="ml-3 mt-1 pl-4">
                {isObj(v)
                  ? <Fields value={v} path={p} level={level} leafTone={t.soft} numPrefix={numPrefix} onEdit={onEdit} />
                  : <Leaf value={v ?? ''} name="example" path={p} onEdit={onEdit} boxTone={t.soft.box} pillTone={t.soft.pill} />}
              </div>}
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// An example's Steps: blue "Steps" + count, then each as a foldable light-blue "Step N" with its
// fields (light-blue labels, blue boxes) under it — like Problem / Summary.
const ExampleSteps: React.FC<{ value: any[]; path: JsonPath; numPrefix: string; onEdit?: (p: JsonPath, v: string) => void }> = ({ value, path, numPrefix, onEdit }) => {
  const { collapsed, toggle } = React.useContext(JsonViewCtx);
  const { editable } = React.useContext(JsonViewCtx);
  const root = React.useContext(RootCtx);
  const t = tone(EX_PART_TONE);
  const sub: Soft = { pill: t.soft.pill, trace: t.soft.trace, box: tone(BLUE).box };
  const key = path.join('.');
  const closed = collapsed.has(key);
  return (
    <div id={`jsonobj-${key}`} className="mt-3 scroll-mt-4">
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => toggle(key)} aria-expanded={!closed} className="-ml-[15px] flex items-center gap-1 text-left transition-opacity hover:opacity-80">
          <ChevronRight size={11} className={`flex-shrink-0 text-slate-400 transition-transform ${closed ? '' : 'rotate-90'}`} />
          <Pill className={t.pill}>Steps</Pill>
        </button>
        {value.length === 0 && root.onSplice && editable(path) && <button type="button" aria-label="Add worked step" onClick={() => root.onSplice!(path, 0, newWorkedStep())} className="grid h-[22px] w-[22px] place-items-center rounded-md text-slate-400 ring-1 ring-white/[0.08] hover:text-white"><Plus size={12} /></button>}
        <span className={`ml-1 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 font-sans text-[10px] font-bold tabular-nums ring-1 ${t.pill}`}>{value.length}</span>
      </div>
      {!closed && (
        <div className={root.plain ? 'ml-3 mt-1 pl-4' : 'ml-3 mt-1 pl-4'}>
          {value.map((v, i) => {
            const p = [...path, i];
            const sk = p.join('.');
            const shut = collapsed.has(sk);
            return (
              <div key={i} id={`jsonobj-${sk}`} className="my-2.5 scroll-mt-4">
                <div className="flex items-center"><button type="button" onClick={() => toggle(sk)} aria-expanded={!shut} className="-ml-[15px] flex items-center gap-1 text-left transition-opacity hover:opacity-80">
                  <ChevronRight size={11} className={`flex-shrink-0 text-slate-400 transition-transform ${shut ? '' : 'rotate-90'}`} />
                  <Pill className={sub.pill}>Step {i + 1}</Pill>
                </button>
                <EntryActions listPath={path} index={i} length={value.length} value={v} /></div>
                {!shut && (
                  <div className="ml-3 mt-1 pl-4">
                    {isObj(v)
                      ? <Fields value={v} path={p} level={BLUE} leafTone={sub} numPrefix={`${numPrefix}${i + 1}.`} onEdit={onEdit} />
                      : <Leaf value={v ?? ''} name={`step ${i + 1}`} path={p} onEdit={onEdit} boxTone={sub.box} pillTone={sub.pill} />}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// An object's fields: scalars first (chips, then text boxes), then nested objects and lists.
// What an object shows, in what order — shared by the viewer (Fields) and the Outline pane, so the outline
// always follows the viewer's arrangement. Virtual entries (always-offered lists, '\u0000hint') are included;
// entries the viewer moves elsewhere (Hint, Result, Final answer / Comment, the MCQ answer) are returned separately.
const slideItem = (path: JsonPath) => path[3] === 'parts' && typeof path[path.length - 1] === 'number' && path[path.length - 3] === 'contents'
  && (path[path.length - 2] === 'read' || path[path.length - 2] === 'readSections' || (path[path.length - 2] === 'images' && path[path.length - 5] === 'objectives'));
export const arrangeFields = (value: Record<string, any>, path: JsonPath, skip?: string, hint?: { path: JsonPath; value: any }, format?: ResourceFormat | null) => {
  const isStep = path[path.length - 2] === 'step_by_step_understanding' && typeof path[path.length - 1] === 'number';
  const legacyStep = isStep && (format === 'legacy' || (format == null && !Object.keys(value).some(key => /^explanation_?points$/i.test(key)) && resourceFormat({ overview: {}, exercise: {}, step_by_step_understanding: [value] }) === 'legacy'));
  const entries = Object.entries(value).filter(([k]) => !(legacyStep && /^explanation_?points$/i.test(k)) && k !== skip && !HIDDEN_KEYS.test(k) && !((k === 'id' || k === 'index_id') && path.includes('resources')) && !(k === 'id' && 'correctAnswer' in value) && !(k === 'index' && 'comment' in value && 'content' in value && path.includes('objectives')) && !(k === 'annotations' && path[path.length - 1] === 'value')
    // Lesson part JSON: `index` (videos, read slides, annotations …) is positional bookkeeping, never shown.
    && !((k === 'index' || k === 'index_id' || k === 'provider' || k === 'r2Url') && path[3] === 'parts')
    // Practice / Quiz questions: index_id is set by questionSchema on save, never typed.
    && !(k === 'index_id' && (path[3] === 'questions' || (path.length === 2 && path[0] === 'questions')))
    && !(k === 'type' && 'correctAnswer' in value && !(path[3] === 'questions' || (path.length === 2 && path[0] === 'questions')))
    && !(k === 'id' && path[3] === 'parts' && (path.includes('contents') || path.includes('objectives')))
    // Lesson part: only Duration and Contents are shown (title / description live in the header).
    && !(path[3] === 'parts' && path.length === 5 && (k === 'title' || k === 'description')));
  // A step-by-step step always shows Bullet points (empty until entered), so it can be filled in later.
  const has = (re: RegExp) => Object.keys(value).some((k) => re.test(k));
  if (isStep && !has(/^bullet_?points$/i)) entries.unshift(['bullet_points', []]);
  // Explanation points ("To summarize") sit right after the bullet points.
  if (isStep && !legacyStep && !has(/^explanation_?points$/i)) entries.splice(entries.findIndex(([k]) => /^bullet_?points$/i.test(k)) + 1, 0, ['explanation_points', []]);
  // A worked-example step always offers Emphasis and Warning (string or list → shown as a list).
  const exStep = typeof path[path.length - 1] === 'number' && path[path.length - 2] === 'steps' && path.some((x) => typeof x === 'string' && /^examples?$/i.test(x));
  if (exStep) for (const f of ['follow_this', 'know_this', 'remember_this']) {
    const at = entries.findIndex(([k]) => k === f);
    if (at < 0) entries.push([f, []]);
    else if (typeof entries[at][1] === 'string') entries[at] = [f, [entries[at][1]]];
  }
  // An example's summary object always offers its summary points.
  // Lesson Read slides / Present segment images always offer Annotations (pins via Annotate).
  if (slideItem(path) && !('annotations' in value)) entries.push(['annotations', []]);
  if (path[3] === 'parts' && path[path.length - 1] === 'contents' && 'readImage' in value && !('readAnnotations' in value)) entries.push(['readAnnotations', []]);
  // Practice / Quiz questions and step-by-step steps always offer an Image URL (Upload / ×).
  if (('correctAnswer' in value || isStep) && !has(IMAGE_KEY)) entries.push(['imageUrl', '']);
  // Practice / Quiz questions always offer Bloom's Taxonomy `type` (not Present / Lesson questions under parts).
  if ('correctAnswer' in value && (path[3] === 'questions' || (path.length === 2 && path[0] === 'questions')) && !('type' in value)) entries.unshift(['type', '']);
  // A Present segment's / Lesson part's contents always offer their media lists (one blank entry each).
  if (path[3] === 'parts' && path[path.length - 1] === 'contents') {
    const want = path[path.length - 3] === 'objectives' ? ['notes', 'images', 'videos', 'embeds'] : path.length === 6 ? ['videos', 'embed'] : [];
    for (const k of want) if (!(k in value)) entries.push([k, []]);
  }
  if (path[path.length - 1] === 'summary' && path.some((x) => typeof x === 'string' && /^examples?$/i.test(x)) && !has(/^summary_?points$/i)) entries.push(['summary_points', []]);
  const rank = (v: any) => (v === null || typeof v !== 'object' ? (typeof v === 'string' ? 1 : 0) : 2);
  const ordered = entries.map((e, i) => [e, i] as const).sort((a, b) => rank(a[0][1]) - rank(b[0][1]) || a[1] - b[1]).map(([e]) => e);
  // Worked example: Problem, then Final answer, lead; the rest keep their order.
  if ('problem' in value && 'final_answer' in value) {
    const lead = ['problem', 'final_answer'].map((k) => ordered.find(([x]) => x === k)).filter(Boolean) as [string, any][];
    ordered.splice(0, ordered.length, ...lead, ...ordered.filter((e) => !lead.includes(e)));
  }
  // Guided-practice step (shown as "Step N"): Title, User Interaction, Check Your Understanding, then the rest; no step number.
  const gpStep = typeof path[path.length - 1] === 'number' && path[path.length - 2] === 'steps' && path.includes('guided_practice');
  if (gpStep) {
    const sn = ordered.find(([k]) => k === 'step_number');
    if (sn) ordered.splice(ordered.indexOf(sn), 1);
    const lead = ['title', 'user_interaction', 'check_your_understanding'].map((k) => ordered.find(([x]) => x === k)).filter(Boolean) as [string, any][];
    ordered.splice(0, ordered.length, ...lead, ...ordered.filter((e) => !lead.includes(e)));
  }
  // User interaction: its question comes first, right under the User Interaction header…
  if (path[path.length - 1] === 'user_interaction') {
    const q = ordered.find(([k]) => /^questions?$/i.test(k));
    if (q) { ordered.splice(ordered.indexOf(q), 1); ordered.unshift(q); }
    // …then the step's explanation, shown as "Hint" (still stored as the step's `explanation`).
    if (hint) ordered.splice(q ? 1 : 0, 0, ['\u0000hint', hint.value]);
  }
  // A guided-practice step's explanation moves into its user interaction (as Hint).
  const hintEntry = isObj(value.user_interaction) && 'explanation' in value && gpStep ? ordered.find(([k]) => k === 'explanation') : undefined;
  if (hintEntry) ordered.splice(ordered.indexOf(hintEntry), 1);
  // …and its Result has no header: Highlighted target and Comment sit under the correct option.
  const resultEntry = gpStep && isObj(value.user_interaction) && isObj(value.result) ? ordered.find(([k]) => k === 'result') : undefined;
  if (resultEntry) ordered.splice(ordered.indexOf(resultEntry), 1);
  // Worked-example step: Explanation, Emphasis then Warning come right after Description.
  if (exStep) {
    const tail = ['follow_this', 'know_this', 'remember_this', 'explanation', 'emphasis', 'warning'].map((k) => ordered.find(([x]) => x === k)).filter(Boolean) as [string, any][];
    const rest = ordered.filter((e) => !tail.includes(e));
    const d = rest.findIndex(([k]) => k === 'understand_this' || k === 'description');
    ordered.splice(0, ordered.length, ...rest.slice(0, d + 1), ...tail, ...rest.slice(d + 1));
  }
  // …and when the problem is an object ({format, content}), the final answer sits inside it, under its content.
  const faEntry = isObj(value.problem) && 'final_answer' in value && (value.final_answer == null || typeof value.final_answer !== 'object')
    ? ordered.find(([k]) => k === 'final_answer') : undefined;
  if (faEntry) ordered.splice(ordered.indexOf(faEntry), 1);
  // …and a guided practice's comment sits there too, right after the final answer.
  const cmEntry = faEntry && (value.comment == null || typeof value.comment !== 'object') ? ordered.find(([k]) => k === 'comment') : undefined;
  if (cmEntry) ordered.splice(ordered.indexOf(cmEntry), 1);
  // MCQs: the answer renders as a dropdown right after the options.
  const optEntry = ordered.find(([k, v]) => /^options?$/i.test(k) && v && typeof v === 'object');
  const ansEntry = optEntry ? ordered.find(([k, v]) => /^(correct_?)?answer(_key)?$/i.test(k) && (v == null || typeof v !== 'object')) : undefined;
  if (ansEntry) ordered.splice(ordered.indexOf(ansEntry), 1);
  // Practice / Quiz question: Type → Question → Image Url → Options (with Correct option) → Explanation.
  if ('correctAnswer' in value) {
    const rank = (k: string) => { const i = ['type', 'question', 'imageurl', 'options', 'explanation'].indexOf(k.toLowerCase().replace(/_/g, '')); return i < 0 ? 99 : i; };
    ordered.sort((x, y) => rank(String(x[0])) - rank(String(y[0])));
  }
  return { ordered, exStep, gpStep, hintEntry, resultEntry, faEntry, cmEntry, optEntry, ansEntry };
};

const Fields: React.FC<{ value: Record<string, any>; path: JsonPath; level: number; owner?: string; numPrefix: string; skip?: string; rootHues?: boolean; leafTone?: Soft; hint?: { path: JsonPath; value: any }; result?: { path: JsonPath; value: any }; onEdit?: (p: JsonPath, v: string) => void }> = ({ hint, result, value, path, level, owner, numPrefix, skip, rootHues, leafTone, onEdit }) => {
  // step_number is never shown (the Step N label already numbers it) — permanent, not part of the
  // step-by-step focus, so it stays hidden when the other sections come back.
  // A content-row box (B1 …): Data, then each link up as Preceded By (parent_id) + Explanation (exp_index, the badge on that
  // connection). The box id is never shown — it's auto-generated for new boxes (spliceAtPath) and links rely on it.
  if ('id' in value && 'data' in value && 'parent_id' in value) {
    const refs: any[] = Array.isArray(value.parent_id) && value.parent_id.length ? value.parent_id : [{}];
    const lp = { boxTone: leafTone?.box, pillTone: leafTone?.pill, onEdit };
    return (
      <div className="space-y-0.5">
        {skip !== 'data' && <Leaf value={value.data ?? ''} name="data" path={[...path, 'data']} {...lp} />}
        {refs.map((r, i) => (
          <React.Fragment key={i}>
            <Leaf value={String(r?.id ?? '')} name="parent_id" boxed label={refs.length > 1 ? `Preceded By ${i + 1}` : 'Preceded By'} path={[...path, 'parent_id', i, 'id']} {...lp} />
            <Leaf value={String(r?.exp_index ?? '')} name="exp_index" boxed label={refs.length > 1 ? `Explanation ${i + 1}` : 'Explanation'} path={[...path, 'parent_id', i, 'exp_index']} {...lp} />
          </React.Fragment>
        ))}
      </div>
    );
  }
  const root = React.useContext(RootCtx);
  const { ordered, gpStep, hintEntry, resultEntry, faEntry, cmEntry, optEntry, ansEntry } = arrangeFields(value, path, skip, hint, resourceFormat(root.value));
  const { collapsed, toggle, editable } = React.useContext(JsonViewCtx);
  const headerIdx = new Map(ordered.map(([k], i) => [k, i] as const));
  return (
    <div>
      {ordered.map(([k, v]) => {
        const p = [...path, k];
        if (k === '\u0000hint' && hint) return Array.isArray(v)
          ? <List key={k} value={v} name="hint" path={hint.path} level={BLUE} numPrefix="" soft={leafTone ?? GP_KID_TONE} onEdit={onEdit} />
          : <Leaf key={k} value={v ?? ''} name="hint" path={hint.path} onEdit={onEdit} boxTone={(leafTone ?? GP_KID_TONE).box} pillTone={(leafTone ?? GP_KID_TONE).pill} />;
        if (/^examples?$/i.test(k) && v && typeof v === 'object' && path.some((x) => x === 'step_by_step_understanding')) return <Examples key={k} value={v} path={p} numPrefix={numPrefix} level={level} onEdit={onEdit} />;
        // Top-level headers: every field (text, list or object) takes the next distinct colour.
        if (optEntry && k === optEntry[0]) return (
          <React.Fragment key={k}>
            <Options value={v} name={k} path={p} tone={'correctAnswer' in value ? PQ_TONE : leafTone ?? tone(level)} answer={ansEntry ? { key: ansEntry[0], value: ansEntry[1] } : undefined} basePath={path} onEdit={onEdit} />
            {result && Object.entries(result.value).filter(([rk, rv]) => rv == null || typeof rv !== 'object').map(([rk, rv]) => (
              <Leaf key={rk} value={rv ?? ''} name={rk} path={[...result.path, rk]} onEdit={onEdit} boxTone={(leafTone ?? tone(level)).box} pillTone={(leafTone ?? tone(level)).pill} />
            ))}
          </React.Fragment>
        );
        // Assessment is blue whatever its shape (plain text too).
        const fixed = v && typeof v === 'object' ? fixedTone(k, path) : k.toLowerCase() === 'assessment' ? BLUE : EXAMPLE_PART.test(k) ? fixedTone(k, path) : null;
        // Example Problem / Summary: blue header, light-blue sub-headers, blue value boxes.
        const exPart = fixed === EX_PART_TONE && EXAMPLE_PART.test(k);
        const exTone: Soft = { pill: tone(EX_PART_TONE).soft.pill, trace: tone(EX_PART_TONE).soft.trace, box: tone(BLUE).box };
        const blue = fixed !== null;
        // A practice step's Title / User interaction / Check your understanding / Result headers: the image pink.
        const gpKid = gpStep && /^(title|user_interaction|check_your_understanding|result)$/.test(k);
        // A practice's Steps header: the colour of its Problem header.
        const gpPart = k === 'steps' && path[path.length - 2] === 'guided_practice';
        const hue = blue ? fixed : rootHues ? HEADER_TONES[headerIdx.get(k)! % HEADER_TONES.length] : level;
        // A step Value of type "image": no Lines — its content is one uploaded image (kept as a single line / box).
        if (k === 'content' && path[path.length - 1] === 'value' && String(value.type ?? '').trim().toLowerCase() === 'image' && (v == null || Array.isArray(v) || typeof v === 'string')) {
          const first = Array.isArray(v) ? v[0] : v;
          const at: JsonPath = typeof v === 'string' ? p
            : typeof first === 'string' ? [...p, 0]
            : isObj(first) && 'text' in first ? [...p, 0, 'text']
            : [...p, 0, 'row', 0, 'data'];
          const url = typeof first === 'string' ? first : isObj(first) ? String(('text' in first ? first.text : first.row?.[0]?.data) ?? '') : '';
          const empty = !Array.isArray(v) || !v.length || (isObj(first) && !('text' in first) && !first.row?.length);
          const put = (pp: JsonPath, u: string) => empty && root.onSplice && typeof v !== 'string'
            ? (Array.isArray(v) && v.length ? root.onSplice([...p, 0, 'row'], 0, { id: '', data: u, parent_id: null }) : root.onSplice(p, 0, { row_index: 1, row: [{ id: '', data: u, parent_id: null }] }))
            : onEdit?.(pp, u);
          return <ImageValue key={k} url={url} at={at} valuePath={path} annotations={value.annotations} tone={leafTone ?? tone(level)} put={onEdit ? put : undefined} onEdit={onEdit} />;
        }
        if ((k === 'annotations' && slideItem(path)) || (k === 'readAnnotations' && path[3] === 'parts' && path[path.length - 1] === 'contents')) {
          const url = String((k === 'readAnnotations' ? value.readImage : value.url || value.fileUrl) ?? '').trim();
          const list = Array.isArray(v) ? v : [];
          return (
            <React.Fragment key={k}>
              {!(path.includes('objectives') && path[path.length - 2] === 'images' && typeof value.fileUrl === 'string') && <SlideAnnotate url={url} listPath={p} annotations={list} layout={k === 'annotations' && value.gridLayout === 'portrait' ? 'portrait' : 'landscape'} onEdit={onEdit} />}
              <List value={list} name={k === 'readAnnotations' ? 'annotations' : k} path={p} level={hue} numPrefix={numPrefix} soft={leafTone ?? undefined} onEdit={onEdit} />
            </React.Fragment>
          );
        }
        if (Array.isArray(v) && exPart && k === 'steps') return <ExampleSteps key={k} value={v} path={p} numPrefix={numPrefix} onEdit={onEdit} />;
        if (Array.isArray(v) && exPart) return <List key={k} value={v} name={k} path={p} level={EX_PART_TONE} numPrefix={numPrefix} soft={undefined} itemSoft={exTone} onEdit={onEdit} />;
        // Fill in the blank's questions: light red (the MCQ colour, softened), items included.
        const fibChild = path.some((x) => typeof x === 'string' && /^fill_?in_?the_?blanks?$/i.test(x)) && /^(mcqs?|questions?)$/i.test(k);
        const fibSoft = tone(RED).soft;
        // Lesson Practice Questions / Embed: green header (like the title pill); practice question numbers are red.
        const lessonPq = k === 'practiceQuestions' && path[3] === 'parts';
        const lessonGreen = lessonPq || (k === 'objectives' && path[3] === 'parts');
        // Lesson Videos / Read / Embed: light green — the soft counterpart of the deep-green Contents pill.
        // Same for a Present objective's Notes / Images / Videos / Embeds / Practice Questions.
        const lessonSection = (['videos', 'read', 'embed'].includes(k) && path[3] === 'parts' && path.length === 6)
          || (['notes', 'images', 'videos', 'embeds', 'practiceQuestions'].includes(k) && path[3] === 'parts' && path[path.length - 1] === 'contents' && path[path.length - 3] === 'objectives');
        if (Array.isArray(v)) return <List key={k} bare={k === 'row' && 'row_index' in value} value={v} name={k} path={p} level={hue} owner={leafTone ? undefined : owner} numPrefix={/^(check_?your_?understanding|mcqs|questions)$/i.test(k) ? "" : numPrefix} soft={gpKid ? GP_KID_TONE : fibChild ? fibSoft : leafTone === VIDEO_FIELD_TONE && fixedTone(k, p) === RED ? undefined : leafTone} headerPill={lessonSection ? LESSON_SECTION_PILL : lessonGreen ? HEADER_PILL : gpKid ? IMAGE_TONE.pill : gpPart ? tone(EX_PART_TONE).pill : rootHues && (!blue || k.toLowerCase() === 'assessment') ? HEADER_PILL : undefined} numPill={lessonPq ? TONES[RED].pill : rootHues && !blue && k.toLowerCase() !== 'assessment' ? HEADER_PILL : gpKid ? GP_KID_TONE.pill : fibChild ? fibSoft.pill : undefined} itemSoft={gpKid ? GP_KID_TONE : fibChild ? fibSoft : undefined} onEdit={onEdit} />;
        if (isObj(v)) {
          const t = leafTone && !blue ? leafTone : rootHues || blue ? tone(hue) : null;
          // A guided-practice step's Result: same pill as its Question, in its own amber colour, indented to line up with that Question.
          // A practice's Problem and Fill in the blank (word bank + questions) fold too, like an example's Problem.
          let foldable = rootHues || exPart || k === 'value' || (gpKid && k === 'user_interaction') || /^fill_?in_?the_?blanks?$/i.test(k) || (k === 'problem' && path[path.length - 2] === 'guided_practice');
          const isResult = k === 'result' && ('step_number' in value || gpStep);
          // A Present objective's Contents: green pill that folds; its sections keep their own colours.
          const objContents = k === 'contents' && path[path.length - 2] === 'objectives' && path[3] === 'parts';
          if (objContents) foldable = true;
          return (
            <div key={k} id={`jsonobj-${p.join('.')}`} className={`my-2.5 scroll-mt-4 ${isResult ? 'ml-3 pl-[17px]' : ''}`}>
              {foldable ? (
                // Example Problem / Summary / step Value fold (chevron in the gutter so the pill stays aligned).
                <button type="button" onClick={() => toggle(p.join('.'))} aria-expanded={!collapsed.has(p.join('.'))} className="-ml-[15px] flex items-center gap-1 text-left transition-opacity hover:opacity-80">
                  <ChevronRight size={11} className={`flex-shrink-0 text-slate-400 transition-transform ${collapsed.has(p.join('.')) ? '' : 'rotate-90'}`} />
                  <Pill className={objContents ? HEADER_PILL : gpKid ? IMAGE_TONE.pill : gpPart ? exTone.pill : rootHues ? HEADER_PILL : t ? t.pill : 'bg-white/[0.06] text-slate-200 ring-white/10'}>{humanize(k)}</Pill>
                </button>
              ) : (
              <Pill className={gpKid ? IMAGE_TONE.pill : isResult ? RESULT_PILL : rootHues ? HEADER_PILL : t ? t.pill : 'bg-white/[0.06] text-slate-200 ring-white/10'}>{humanize(k)}</Pill>
              )}
              {/* Children sit indented under their header, so they don't repeat "under …". */}
              {foldable && collapsed.has(p.join('.')) ? null : /^options?$/i.test(k) ? (
                // MCQ options: [A] [value] rows, flush with the Options label.
                <div className="mt-1.5 space-y-1">
                  {Object.entries(v).map(([ok, ov]) => (
                    <Leaf key={ok} value={ov} name={`Option ${ok}`} path={[...p, ok]} onEdit={onEdit} boxTone={(t ?? tone(level)).box} num={ok.toUpperCase()} numTone={(t ?? tone(level)).pill} />
                  ))}
                </div>
              ) : (
              <div className={root.plain ? 'ml-3 mt-1 pl-4' : 'ml-3 mt-1 pl-4'}>
                <Fields value={v} path={p} level={blue ? level : rootHues ? hue + 1 : level} leafTone={objContents ? undefined : gpKid ? GP_KID_TONE : fixed === RED ? tone(RED).soft : k.toLowerCase() === 'assessment' ? tone(BLUE) : exPart ? exTone : blue ? undefined : leafTone} numPrefix={numPrefix} hint={hintEntry && k === 'user_interaction' ? { path: [...path, 'explanation'], value: hintEntry[1] } : undefined} result={resultEntry && k === 'user_interaction' ? { path: [...path, 'result'], value: resultEntry[1] } : undefined} onEdit={onEdit} />
                {faEntry && k === 'problem' && <Leaf value={faEntry[1] ?? ''} name="final_answer" path={[...path, 'final_answer']} onEdit={onEdit} boxTone={exPart ? exTone.box : leafTone?.box} pillTone={exPart ? exTone.pill : leafTone?.pill} />}
                {cmEntry && k === 'problem' && <Leaf value={cmEntry[1] ?? ''} name="comment" path={[...path, 'comment']} onEdit={onEdit} boxTone={exPart ? exTone.box : leafTone?.box} pillTone={exPart ? exTone.pill : leafTone?.pill} />}
              </div>
              )}
            </div>
          );
        }
        const picks = k === 'answer' ? answerChoices(p, root) : null;
        if (picks) return <AnswerSelect key={k} value={v} path={p} options={picks} tf={picks[0] === 'True' && picks.length === 2} tone={leafTone ?? tone(level)} onEdit={onEdit} />;
        // A step value's type ({type, content}) picks from the same list as the problem format.
        if (k === 'type' && 'content' in value && path[path.length - 1] === 'value') return <FormatSelect key={k} value={v} path={p} label="Type" tone={leafTone ?? tone(level)} onEdit={onEdit} />;
        if (k === 'type' && 'correctAnswer' in value && (path[3] === 'questions' || (path.length === 2 && path[0] === 'questions'))) return <BloomTypeSelect key={k} value={v} path={p} tone={PQ_TONE} onEdit={onEdit} />;
        if (k === 'format' && 'content' in value && path[path.length - 1] === 'problem') return <FormatSelect key={k} value={v} path={p} tone={leafTone ?? tone(level)} onEdit={onEdit} />;
        // Problem format "image": its content is the image link, with Upload / × like other image fields.
        if (k === 'content' && path[path.length - 1] === 'problem' && String(value.format ?? '').trim().toLowerCase() === 'image' && (v == null || typeof v === 'string'))
          return <ImageUrlField key={k} value={v ?? ''} path={p} label="Content" onEdit={onEdit} />;
        // File URL (any mode): the Cloudflare R2 upload, folder / file types from its nearest section.
        if (/^file_?url$/i.test(k) && (v == null || typeof v === 'string')) {
          if (path[3] === 'parts' && path[path.length - 2] === 'videos' && path[path.length - 3] === 'contents' && !path.includes('objectives')) return <LessonVideoFile key={k} value={v ?? ''} path={p} video={value} tone={leafTone ?? tone(level)} onEdit={onEdit} />;
          if (slideItem(path) && path.includes('objectives') && path[path.length - 2] === 'images') return <PresentImageFile key={k} value={v ?? ''} path={p} image={value} imagePath={path} tone={leafTone ?? tone(level)} onEdit={onEdit} />;
          const sec = [...path].reverse().find((s) => typeof s === 'string' && /^(videos|read|readSections|images|embeds?)$/.test(s));
          const up = sec === 'videos' ? { folder: 'Coursework/Videos/Main', accept: 'video/*', noun: 'video' }
            : sec === 'read' || sec === 'readSections' || sec === 'images' ? { folder: 'Coursework/Images/Read', accept: 'image/*', noun: 'image' }
            : sec ? { folder: 'Coursework/Embed/Main', accept: '', noun: 'file' }
            : { folder: 'Resources/Files', accept: '', noun: 'file' };
          return <ImageUrlField key={k} value={v ?? ''} path={p} label="File URL" onEdit={onEdit} tone={leafTone ?? tone(level)} {...up} />;
        }
        if (IMAGE_KEY.test(k) && (v == null || typeof v === 'string')) return <ImageUrlField key={k} value={v ?? ''} path={p} onEdit={onEdit} tone={'correctAnswer' in value ? PQ_TONE : undefined} />;
        // A practice step's Title folds; collapsed shows only its pill.
        if (gpKid && k === 'title') return <FoldLeaf key={k} value={v} name={k} path={p} onEdit={onEdit} boxTone={GP_KID_TONE.box} pillTone={IMAGE_TONE.pill} />;
        if (gpKid) return <Leaf key={k} value={v} name={k} path={p} onEdit={onEdit} boxTone={GP_KID_TONE.box} pillTone={IMAGE_TONE.pill} />;
        if (exPart) return <Leaf key={k} value={v} name={k} path={p} onEdit={onEdit} boxTone={tone(BLUE).box} pillTone={tone(EX_PART_TONE).pill} />;
        // A Practice / Quiz chapter's name and time limit: blue value boxes.
        if (rootHues) return <FoldLeaf key={k} value={v} name={k} path={p} onEdit={onEdit} boxTone={(k === 'chapter' || k === 'timelimit') && p[1] === 'chapters' ? tone(BLUE).box : tone(hue).box} pillTone={HEADER_PILL} />;
        if (blue) return <Leaf key={k} value={v} name={k} path={p} onEdit={onEdit} boxTone={tone(hue).box} pillTone={tone(hue).pill} />;
        // A Practice / Quiz question's Question and Explanation: light red, like its options.
        if ((k === 'question' || k === 'explanation') && 'correctAnswer' in value) return <Leaf key={k} value={v} name={k} path={p} onEdit={onEdit} boxTone={PQ_TONE.box} pillTone={PQ_TONE.pill} />;
        return <Leaf key={k} value={v} name={k} path={p} onEdit={onEdit} boxTone={leafTone?.box} pillTone={leafTone?.pill} />;
      }).map((node, index) => {
        const key = ordered[index][0];
        const highlight = root.reviewHighlight;
        const isHighlightLevel = path.length === root.path.length || (root.path[3] === 'parts' && path[path.length - 1] === 'contents');
        if (!highlight || !isHighlightLevel || !highlight.keys.includes(key)) return node;
        return <div key={key} data-review-change={highlight.side} className={`my-3 rounded-lg border py-3 pr-3 pl-5 ${highlight.side === 'ai' ? 'border-green-400/60' : 'border-red-400/60'}`}>{node}</div>;
      })}
      {resourceFormat(root.value) && root.onSplice && !('mcqs' in value) && !('questions' in value)
        && ((path.length === root.path.length + 1 && ['overview', 'objectives', 'introduction', 'key_words'].includes(String(path[path.length - 1])))
          || (path.length === root.path.length + 2 && path[path.length - 2] === 'step_by_step_understanding'))
        && editable([...path, 'mcqs', 0])
        && <button type="button" onClick={() => root.onSplice!([...path, 'mcqs'], 0, resourceBlankEntry(resourceFormat(root.value)!, 'mcqs', [...path, 'mcqs']))} className="mt-3 flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 ring-1 ring-white/10 hover:text-white"><Plus size={12} /> Add checkpoint MCQs</button>}
    </div>
  );
};

// Root: the resource's content. A title-like key heads it (rose, like a unit name); lists start at amber.
export const STEP_KEY = /^step_?by_?step/i;
// StepWise focus (show only step-by-step) is switched off — all sections are shown again. Flip to re-enable.
const STEPWISE_FOCUS = false;
export const stepwiseFocus = (value: any) =>
  STEPWISE_FOCUS && isObj(value) && /step ?wise/i.test(detectCartridge(value)?.label ?? '') && Object.keys(value).some((k) => STEP_KEY.test(k));
export const ContentJson: React.FC<{ value: any; path: JsonPath; onEdit?: (p: JsonPath, v: string) => void; onSplice?: (listPath: JsonPath, index: number, value?: any) => void; reviewHighlight?: { keys: string[]; side: 'ai' | 'existing' } }> = ({ value, path, onEdit, onSplice, reviewHighlight }) => {
  value = normalizeResourceCheckpoints(omitLegacyExplanationPoints(value));
  if (!isObj(value)) {
    if (Array.isArray(value)) return <List value={value} name="content" path={path} level={1} numPrefix="" onEdit={onEdit} />;
    return <div className={`pl-4 ${reviewHighlight ? reviewHighlight.side === 'ai' ? '[&_[data-review-value]]:!text-green-400' : '[&_[data-review-value]]:!text-red-200' : ''}`}><Leaf value={value ?? ''} name="content" path={path} onEdit={onEdit} /></div>;
  }
  const tk = titleKeyOf(value);
  const title = tk ? String(value[tk]).trim() : '';
  // StepWise focus (temporary): show only the step-by-step section. Paths stay those of the full content.
  const focus = stepwiseFocus(value);
  // A Practice chapter's time limit sits right under the chapter name, styled the same.
  // (as a string so it gets the same box and pill as Chapter, in that order).
  const tl = typeof value.chapter === 'string' && 'timelimit' in value;
  const shown = focus ? Object.fromEntries(Object.entries(value).filter(([k]) => STEP_KEY.test(k)))
    : tl ? { chapter: value.chapter, timelimit: String(value.timelimit ?? ''), ...Object.fromEntries(Object.entries(value).filter(([k]) => k !== 'chapter' && k !== 'timelimit')) } : value;
  return (
    <RootCtx.Provider value={{ value, path, onSplice, reviewHighlight, plain: /legacy|step ?wise/i.test(detectCartridge(value)?.label ?? '') }}>
    <div id={`jsonobj-${path.join('.')}`} className="pl-4">
      {tk && !focus && (
        <div><FoldLeaf value={value[tk]} name={tk} path={[...path, tk]} onEdit={onEdit} boxTone={TOPIC_TONE.box} pillTone={HEADER_PILL} /></div>
      )}
      <Fields value={shown} path={path} level={1} owner={title || undefined} numPrefix="" skip={tk} rootHues onEdit={onEdit} />
    </div>
    </RootCtx.Provider>
  );
};

// ── Outline: the viewer's arrangement as a tree (headers, their order and labels) ──────────────
// …and so are key-word Terms.
const QUESTION_SET = /^(true_?or_?false|multiple_?choice|mcqs?|questions|fill_?in_?the_?blanks?|open_?ended|terms)$/i;
export type OutlineNode = { key: string; label: string; path: JsonPath; children: OutlineNode[] };
const onode = (label: string, path: JsonPath, children: OutlineNode[] = [], key = path.join('.')): OutlineNode => ({ key, label, path, children });
// Only what sits outside the value boxes goes in the outline: an item is named by its list + number
// ("Topic 1", "MCQ 2", "Term 3"), never by its text.
const singular = (label: string) => {
  const l = label.replace(/ under .*$/, '');
  if (/ This$/i.test(l)) return l;
  if (l === 'Step by Step Understanding' || l === 'Topics') return 'Topic';
  if (/^mcqs?$/i.test(l)) return 'MCQ';
  if (/ies$/i.test(l)) return l.replace(/ies$/i, 'y');
  if (/(ss|x|ch|sh)es$/i.test(l)) return l.replace(/es$/i, '');
  return l.replace(/s$/i, '');
};
// A list's items, labelled the way the viewer tags them (Practice N, Step N, First Line, B1 …).
const outlineList = (name: string, v: any[], p: JsonPath): OutlineNode[] => {
  if (!v.some((x) => isObj(x))) return [];
  const gpSteps = /^steps$/i.test(name) && p.includes('guided_practice');
  return v.map((x, i) => {
    const ip = [...p, i];
    const label = /^content$/i.test(name) && isObj(x) && 'row' in x ? lineName(i)
      : isBox(x) ? `B${i + 1}`
      : /^guided_?practice$/i.test(name) && isObj(x) && 'practice_id' in x ? `Practice ${i + 1}`
      : gpSteps ? `Step ${i + 1}`
      : `${singular(listLabel(name))} ${i + 1}`;
    return onode(label, ip, isObj(x) && !isBox(x) ? outlineFields(x, ip, gpSteps ? undefined : titleKeyOf(x)) : []);
  });
};
const outlineFields = (value: Record<string, any>, path: JsonPath, skip?: string, hint?: { path: JsonPath; value: any }, result?: { path: JsonPath; value: any }): OutlineNode[] => {
  if (isBox(value)) return [];
  const { ordered, hintEntry, resultEntry, faEntry, cmEntry, optEntry, ansEntry } = arrangeFields(value, path, skip, hint);
  const out: OutlineNode[] = [];
  for (const [k, v] of ordered) {
    const p = [...path, k];
    if (k === '\u0000hint' && hint) { out.push(onode('Hint', hint.path)); continue; }
    if (/^examples?$/i.test(k) && v && typeof v === 'object' && path.includes('step_by_step_understanding')) {
      const list = Array.isArray(v) ? v : [v];
      out.push(onode('Examples', p, list.map((x, i) => {
        const ep = Array.isArray(v) ? [...p, i] : p;
        return onode(`Example ${i + 1}`, ep, isObj(x) ? outlineFields(x, ep) : [], `${p.join('.')}#ex${i}`);
      })));
      continue;
    }
    // Question sets are leaves in the outline: their questions aren't listed.
    if (QUESTION_SET.test(k)) { out.push(onode(Array.isArray(v) ? listLabel(k) : humanize(k), p)); continue; }
    if (Array.isArray(v)) {
      const items = outlineList(k, v, p);
      // Step by Step Understanding → Topics → the topics.
      out.push(onode(stepLabel(k, p) ?? listLabel(k), p, k === 'step_by_step_understanding' && items.length ? [onode('Topics', p, items, `${p.join('.')}#topics`)] : items));
      continue;
    }
    if (isObj(v)) {
      const kids = outlineFields(v, p, undefined,
        hintEntry && k === 'user_interaction' ? { path: [...path, 'explanation'], value: hintEntry[1] } : undefined,
        resultEntry && k === 'user_interaction' ? { path: [...path, 'result'], value: resultEntry[1] } : undefined);
      if (k === 'problem') {
        if (faEntry) kids.push(onode('Final answer', [...path, 'final_answer']));
        if (cmEntry) kids.push(onode('Comment', [...path, 'comment']));
      }
      out.push(onode(labelFor(k, p), p, kids));
      continue;
    }
    out.push(onode(labelFor(k, p), p));
  }
  // Options are objects, so they're handled above; the answer and Result fields follow them.
  if (optEntry) {
    const at = out.findIndex((n) => n.path.join('.') === [...path, optEntry[0]].join('.'));
    const extra: OutlineNode[] = [];
    if (ansEntry) extra.push(onode('Answer', [...path, ansEntry[0]]));
    if (result && isObj(result.value)) for (const [rk, rv] of Object.entries(result.value)) if (rv == null || typeof rv !== 'object') extra.push(onode(humanize(rk), [...result.path, rk]));
    if (at >= 0) out.splice(at + 1, 0, ...extra);
  }
  return out;
};
// The content's outline, top sections first (Title, Overview … Assessment), as the viewer shows them.
export const contentOutline = (value: any, path: JsonPath): OutlineNode[] => {
  value = normalizeResourceCheckpoints(omitLegacyExplanationPoints(value));
  if (Array.isArray(value)) return outlineList('content', value, path);
  if (!isObj(value)) return [];
  const tk = titleKeyOf(value);
  const focus = stepwiseFocus(value);
  // A Practice chapter's time limit sits right under the chapter name, styled the same.
  // (as a string so it gets the same box and pill as Chapter, in that order).
  const tl = typeof value.chapter === 'string' && 'timelimit' in value;
  const shown = focus ? Object.fromEntries(Object.entries(value).filter(([k]) => STEP_KEY.test(k)))
    : tl ? { chapter: value.chapter, timelimit: String(value.timelimit ?? ''), ...Object.fromEntries(Object.entries(value).filter(([k]) => k !== 'chapter' && k !== 'timelimit')) } : value;
  // The title isn't listed: the resource row above the outline already shows it.
  return outlineFields(shown, path, tk);
};
export const isStepwiseContent = (value: any) => isObj(value) && /step ?wise/i.test(detectCartridge(value)?.label ?? '');

// ── Capture JSON (temporary) ─────────────────────────────────────────────────────────────
// Snapshot of what a JSON viewer shows, for mapping the standard structure: every field with its
// stored key AND its viewer label, in viewer order; hidden keys (shown: false) and fields the
// viewer offers but aren't stored yet (stored: false) are included. `raw` is the stored JSON as-is.
// Every list item also gets `index_id` (its 1-based position in its own list — same number the viewer shows,
// letters A, B, C … included) and `address` (the chain of item labels from the root), for precise targeting.
type CaptureNode = { key: string; label: string; type: string; stored: boolean; shown: boolean; index_id?: number; address?: string; numbered?: boolean; value?: any; fields?: CaptureNode[]; items?: CaptureNode[] };
const ITEM_NAMES: [RegExp, string][] = [
  [/^videos$/, 'Video'], [/^embeds?$/, 'Embed'], [/^(read|readSections)$/, 'Read'], [/^images$/, 'Image'],
  [/^(annotations|readAnnotations)$/, 'Annotation'], [/^objectives$/, 'Segment'], [/^notes$/, 'Note'],
  [/^guided_?practice$/i, 'Practice'], [/^steps$/i, 'Step'], [/^step_by_step_understanding$/, 'Topic'],
  [/^row$/, 'Box'], [/^content$/, 'Line'], [/^units$/, 'Unit'], [/^chapters$/, 'Chapter'], [/^(parts|lessons)$/, 'Part'],
  [/^resources$/, 'Resource'], [/^(questions|mcqs?|practiceQuestions)$/i, 'Question'], [/^segments$/, 'Segment'], [/^headers$/, 'Header'],
];
const captureType = (v: any) => Array.isArray(v) ? 'list' : isObj(v) ? 'object' : v === null ? 'null' : typeof v;
const captureNode = (key: string, v: any, path: JsonPath, label: string, stored: boolean, shown: boolean, addr: string[] = [], index?: number): CaptureNode => {
  const here = index != null ? [...addr, label] : addr;
  const node: CaptureNode = { key, label, type: captureType(v), stored, shown, ...(index != null ? { index_id: index, address: here.join(' › ') } : {}) };
  if (Array.isArray(v)) {
    const singular = ITEM_NAMES.find(([re]) => re.test(key))?.[1];
    const opts = /^options?$/i.test(key);
    node.numbered = true;
    node.items = v.map((x, i) => captureNode(String(i), x, [...path, i], opts ? `Option ${String.fromCharCode(65 + i)}` : `${singular ?? humanize(key).replace(/s$/, '')} ${i + 1}`, stored, shown, here, i + 1));
    // An empty list the viewer fills with a blank entry: show that entry (not stored).
    if (!v.length) {
      const blank = blankEntry(key, path) ?? NAMED_BLANKS.find(([re]) => re.test(key))?.[1];
      if (blank) node.items = [captureNode('0', blank, [...path, 0], `${singular ?? 'Item'} 1`, false, shown, here, 1)];
    }
  } else if (isObj(v)) {
    // Viewer order, with the fields the viewer draws beside another one put back next to it.
    const { ordered, hintEntry, resultEntry, faEntry, cmEntry, optEntry, ansEntry } = arrangeFields(v, path);
    const shownEntries: [string, any][] = [...ordered];
    const after = (anchor: string | undefined, e?: [string, any]) => {
      if (!e) return;
      const at = anchor ? shownEntries.findIndex(([k]) => k === anchor) : -1;
      shownEntries.splice(at < 0 ? shownEntries.length : at + 1, 0, e);
    };
    after('problem', faEntry); after(faEntry?.[0], cmEntry); after(optEntry?.[0], ansEntry); after(undefined, hintEntry); after(undefined, resultEntry);
    const seen = new Set(shownEntries.map(([k]) => k));
    node.fields = [
      ...shownEntries.map(([k, x]) => captureNode(k, x, [...path, k], Array.isArray(x) ? (k === 'objectives' && path[3] === 'parts' ? 'Segments' : stepLabel(k, [...path, k]) ?? listLabel(k)) : labelFor(k, [...path, k]), stored && k in v, shown, here)),
      ...Object.entries(v).filter(([k]) => !seen.has(k)).map(([k, x]) => captureNode(k, x, [...path, k], labelFor(k, [...path, k]), stored, false, here)),
    ];
    // Option maps ({ a, b, c, d }): each option is numbered too (A = 1, B = 2 …).
    const letters = Object.keys(v);
    if (/^options?$/i.test(key) && letters.length > 1 && letters.every((k) => /^[a-z]$/i.test(k))) {
      node.numbered = true;
      for (const f of node.fields) {
        if (!/^[a-z]$/i.test(f.key)) continue;
        f.index_id = f.key.toLowerCase().charCodeAt(0) - 96;
        f.label = `Option ${f.key.toUpperCase()}`;
        f.address = [...here, f.label].join(' › ');
      }
    }
  } else node.value = v;
  return node;
};
export const captureJson = (value: any, path: JsonPath, meta: Record<string, any>) => ({
  meta: { ...meta, path: path.join('.'), capturedAt: new Date().toISOString() },
  // A root list (the outline) is its units; otherwise the root is named by its own key.
  structure: captureNode(Array.isArray(value) ? (path.length ? String(path[path.length - 1]) : 'units') : 'root', normalizeResourceCheckpoints(omitLegacyExplanationPoints(value)), path, String(meta.view ?? 'Root'), true, true),
  raw: normalizeResourceCheckpoints(omitLegacyExplanationPoints(value)),
});
export const CaptureJsonButton: React.FC<{ value: any; path: JsonPath; meta: Record<string, any>; className?: string }> = ({ value, path, meta, className }) => (
  <button type="button" title="Temporary: download a snapshot of this JSON view (keys, viewer labels, hidden and not-yet-stored fields, raw JSON)" className={className}
    onClick={() => {
      try {
        const snap = captureJson(value, path, meta);
        const name = `capture_${[meta.mode, meta.view].filter(Boolean).join('_')}_${snap.meta.capturedAt.slice(0, 19)}`.replace(/[^\w.-]+/g, '_');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' }));
        a.download = `${name}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        toast.success('JSON captured');
      } catch (err: any) { toast.error(`Capture failed: ${err?.message ?? err}`); }
    }}>
    Capture JSON
  </button>
);
