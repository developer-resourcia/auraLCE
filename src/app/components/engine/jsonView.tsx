import React from 'react';
import { engineHeaderHeight } from '../../../utils/engineScroll';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, ChevronRight, ChevronsUpDown, Info, Loader2, Plus, Upload, X } from 'lucide-react';
import { engineFoldLevels, expandFoldKeys, toggleEngineFold, type FoldLevel } from '../../../utils/engineUiPolicy';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';

// Shared editable JSON view for the Engine (Outline, Resource, Practice, Quiz).
// Rules: brackets/commas hidden, one key colour per level, collection keys fold with a count
// badge, framed objects fold from their first key, and only fields the view allows are editable.

export type JsonPath = (string | number)[];

// Objects are framed by depth: [u] unit, [u,'chapters',c] chapter, [.., 'topics'|'resources'|'questions', i] item, one deeper = header.
const FRAME_DEPTHS = new Set([1, 3, 5, 7]);
const isFramed = (value: any, path: JsonPath) =>
  !!value && typeof value === 'object' && !Array.isArray(value) && FRAME_DEPTHS.has(path.length);

// One colour per level, so every unit / chapter / item / field key matches everywhere.
const JSON_KEY_COLOR: Record<string, string> = {
  unit: 'text-cyan-300',
  chapters: 'text-violet-300', chapter: 'text-violet-300', timelimit: 'text-violet-300',
  objectives: 'text-sky-300', prerequisites: 'text-teal-300',
  topics: 'text-emerald-300', topic: 'text-emerald-300',
  resources: 'text-emerald-300', questions: 'text-emerald-300',
  headers: 'text-amber-300', segments: 'text-fuchsia-300', id: 'text-amber-300', title: 'text-amber-300', content: 'text-amber-300', comment: 'text-amber-300',
  description: 'text-amber-300', question: 'text-amber-300', imageUrl: 'text-amber-300',
  correctAnswer: 'text-amber-300', explanation: 'text-amber-300', options: 'text-rose-300',
};

// Collection keys fold and carry a round count badge.
const JSON_BADGE: Record<string, string> = {
  chapters: 'bg-violet-400/20 text-violet-200 ring-violet-400/40',
  objectives: 'bg-sky-400/20 text-sky-200 ring-sky-400/40',
  prerequisites: 'bg-teal-400/20 text-teal-200 ring-teal-400/40',
  topics: 'bg-emerald-400/20 text-emerald-200 ring-emerald-400/40',
  resources: 'bg-emerald-400/20 text-emerald-200 ring-emerald-400/40',
  questions: 'bg-emerald-400/20 text-emerald-200 ring-emerald-400/40',
  headers: 'bg-amber-400/20 text-amber-200 ring-amber-400/40',
  segments: 'bg-fuchsia-400/20 text-fuchsia-200 ring-fuchsia-400/40',
  options: 'bg-rose-400/20 text-rose-200 ring-rose-400/40',
};

// When a framed object is folded, its identifying lines stay visible.
const JSON_FOLD_KEEP = new Set(['unit', 'chapter', 'topic', 'id', 'title', 'question']);
const LONG_FIELDS = new Set(['content', 'comment', 'description', 'question', 'explanation']);

export const JsonViewCtx = React.createContext<{
  collapsed: Set<string>;
  toggle: (k: string) => void;
  editable: (p: JsonPath) => boolean;
  choices?: (p: JsonPath) => JsonChoice[] | null;
  rootLabel?: string;
  // When set, header image buckets become editable: upload adds a URL, × removes one.
  uploadImage?: (file: File, bucket: 'content' | 'question') => Promise<string>;
  // Header fields (content/comment/images) whose final_structure value differs from what Extract would write.
  notExtracted?: (p: JsonPath) => boolean;
  // When set, × on a header image deletes it from storage and the backend (path is the images object).
  removeImage?: (p: JsonPath, bucket: 'content' | 'question', url: string) => Promise<void>;
  // Growable lists (Outline segments): the blank entry to insert, or undefined if the list at
  // listPath isn't growable. With onSplice, entries get [+] / [×] and an empty list an Add button.
  newItem?: (listPath: JsonPath) => any;
  onSplice?: (listPath: JsonPath, index: number, value?: any) => void;
  // Outline header title: Library headings to pick from (grouped by file); picking fills the header.
  headerChoices?: (p: JsonPath) => (JsonChoice & { group: string; disabled?: boolean; selected?: boolean })[] | null;
  onPickHeader?: (p: JsonPath, value: string) => void;
}>({ collapsed: new Set(), toggle: () => {}, editable: () => false });

export type JsonChoice = { value: string | number; label: string };

const getAt = (root: any, path: JsonPath) => path.reduce((n: any, k) => (n == null ? n : n[k]), root);

// StepWise tree rules (TreeContent / insertRelays): a node's parent_id[].id must point at a
// node in an earlier row of the same value, and parent_id[].exp_index must be one of the
// owning step's explanation items ({ exp_index, text }).
export const stepwiseChoices = (root: any, path: JsonPath): JsonChoice[] | null => {
  const L = path.length;
  const field = path[L - 1];
  if ((field !== 'id' && field !== 'exp_index') || path[L - 3] !== 'parent_id' || path[L - 5] !== 'row') return null;
  const rowsPath = path.slice(0, L - 6);
  const rows = getAt(root, rowsPath);
  const row = getAt(root, path.slice(0, L - 5));
  if (!Array.isArray(rows) || !row) return null;
  if (field === 'id') {
    const here = Number(row.row_index ?? path[L - 6]);
    return rows
      .filter((r: any, i: number) => Number(r?.row_index ?? i) < here)
      .flatMap((r: any) => (Array.isArray(r?.row) ? r.row : []))
      .filter((n: any) => n?.id != null && !n.isRelay)
      .map((n: any) => ({ value: String(n.id), label: String(n.data ?? "").trim() || "(empty box)" }));
  }
  const step = getAt(root, rowsPath.slice(0, -2));
  const explanation = Object.hasOwn(step ?? {}, 'follow_this') ? step.follow_this : step?.explanation;
  const exps = Array.isArray(explanation) ? explanation : [];
  return exps
    .filter((e: any) => e && typeof e === 'object' && e.exp_index != null)
    .map((e: any) => ({ value: Number(e.exp_index), label: `${e.exp_index} · ${String(e.text ?? "").trim()}` }));
};

export const collapsiblePaths = (value: any, path: JsonPath = [], name?: string): string[] => {
  if (!value || typeof value !== 'object') return [];
  const isArr = Array.isArray(value);
  const self = (isArr && name && JSON_BADGE[name]) || isFramed(value, path) ? [path.join('.')] : [];
  const kids = isArr
    ? value.flatMap((v: any, i: number) => collapsiblePaths(v, [...path, i]))
    : Object.entries(value).flatMap(([k, v]) => collapsiblePaths(v, [...path, k], k));
  return [...self, ...kids];
};

// Remove a path and all its ancestors from the collapsed set (used when jumping to a field).
export const unfoldTo = (collapsed: Set<string>, target: string) =>
  new Set([...collapsed].filter((k) => !(target === k || target.startsWith(`${k}.`))));

// Textareas grow with their text instead of scrolling. They're re-fitted whenever their width
// changes too (pane settling, fonts loading, nav toggled), so a box measured while the layout
// was still narrow never leaves extra space below until the next render.
const fitted = new WeakSet<HTMLTextAreaElement>();
const pendingFit = new Set<HTMLTextAreaElement>();
let pendingFitFrame = 0;

const flushPendingFit = () => {
  pendingFitFrame = 0;
  if (!pendingFit.size) return;
  const targets = [...pendingFit].filter((el) => el.isConnected && el.getClientRects().length > 0);
  pendingFit.clear();
  if (!targets.length) return;
  const panes = new Map<HTMLElement, number>();
  // Collect ancestors before changing any heights. Interleaving scrollParent's
  // layout reads with textarea writes forces layout once per field.
  const parents = new Map<HTMLElement, HTMLElement | null>();
  const findPane = (el: HTMLElement): HTMLElement | null => {
    const parent = el.parentElement;
    if (!parent) return null;
    if (parents.has(parent)) return parents.get(parent)!;
    const overflow = getComputedStyle(parent).overflowY;
    const pane = overflow === 'auto' || overflow === 'scroll' ? parent : findPane(parent);
    parents.set(parent, pane);
    return pane;
  };
  for (const el of targets) {
    const pane = findPane(el);
    if (pane && !panes.has(pane)) panes.set(pane, pane.scrollTop);
  }
  for (const el of targets) el.style.height = 'auto';
  const heights = targets.map((el) => el.scrollHeight);
  for (let i = 0; i < targets.length; i++) {
    targets[i].style.height = `${heights[i]}px`;
  }
  for (const [pane, top] of panes) {
    if (pane.scrollTop !== top) pane.scrollTop = top;
  }
};

const scheduleFit = (el: HTMLTextAreaElement) => {
  pendingFit.add(el);
  if (!pendingFitFrame && typeof requestAnimationFrame !== 'undefined') {
    pendingFitFrame = requestAnimationFrame(flushPendingFit);
  } else if (typeof requestAnimationFrame === 'undefined') {
    flushPendingFit();
  }
};

const fitRO = typeof ResizeObserver !== 'undefined'
  ? new ResizeObserver((entries) => {
      // Re-fit on the next frame, not inside the callback: resizing here re-triggers the
      // observer and raises "ResizeObserver loop completed with undelivered notifications".
      for (const e of entries) {
        const el = e.target as HTMLTextAreaElement & { _fitW?: number };
        // Hiding a retained viewer must not erase its measured heights. Its
        // previous width is still valid when shown again at the same size.
        if (e.contentRect.width === 0) continue;
        if (el._fitW === e.contentRect.width) continue;
        el._fitW = e.contentRect.width;
        scheduleFit(el);
      }
    })
  : null;
const fitNow = (el: HTMLTextAreaElement) => {
  // Keep the scroll pane's position while the box is briefly reset to measure it.
  const pane = scrollParent(el);
  const top = pane?.scrollTop;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
  if (pane && top != null && pane.scrollTop !== top) pane.scrollTop = top;
};
export const fitHeight = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  const tracked = el as HTMLTextAreaElement & { _fitVal?: string };
  if (tracked._fitVal === el.value && el.style.height) {
    if (fitRO && !fitted.has(el)) { fitted.add(el); fitRO.observe(el); }
    return;
  }
  tracked._fitVal = el.value;
  if (document.activeElement === el) {
    fitNow(el);
  } else {
    scheduleFit(el);
  }
  if (fitRO && !fitted.has(el)) { fitted.add(el); fitRO.observe(el); }
};

// Nearest vertically scrollable ancestor.
const scrollParent = (el: HTMLElement): HTMLElement | null => {
  for (let n = el.parentElement; n; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight) return n;
  }
  return null;
};

// Jump to an element by scrolling only its own pane, vertically. scrollIntoView also scrolls
// every other scrollable ancestor — sideways too — which nudged the outline / headers left
// until the layout settled.
export const scrollToEl = (el: Element | null | undefined, block: 'start' | 'center' = 'start') => {
  if (!(el instanceof HTMLElement)) return;
  const pane = scrollParent(el);
  if (!pane) {
    if (document.documentElement.classList.contains('engine-canvas') && window.matchMedia('(max-width: 767px)').matches) {
      const bounds = el.getBoundingClientRect();
      const headerBottom = engineHeaderHeight();
      const offset = block === 'center' ? (window.innerHeight - bounds.height) / 2 : headerBottom + 8;
      window.scrollTo({ top: Math.max(0, window.scrollY + bounds.top - offset), behavior: 'smooth' });
    }
    return;
  }
  const r = el.getBoundingClientRect();
  const pr = pane.getBoundingClientRect();
  let top = pane.scrollTop + (r.top - pr.top);
  if (block === 'center') top -= (pane.clientHeight - r.height) / 2;
  else top -= 8;
  pane.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
};

// Outline JSON: a topic's `headers` and a header's `content` / `comment` are siblings of the
// name key, but are indented one step further so they read as sitting under it.
const nestsUnder = (obj: any, key: string) =>
  ((key === 'headers' || key === 'segments') && 'topic' in obj) || ((key === 'content' || key === 'comment' || key === 'images') && 'title' in obj && 'comment' in obj);

// Outline header objects: id/title are fixed, so only the title shows, with its id behind an info toggle.
// Vertical trace line takes its section's colour: units rose, chapters amber, topics emerald, headers cyan.
const traceColor = (path: (string | number)[]) => {
  const L = path.length;
  if (L === 1) return 'border-rose-400/40';
  const parent = String(path[L - 2] ?? '');
  if (parent === 'chapters') return 'border-amber-400/40';
  if (parent === 'topics') return 'border-emerald-400/40';
  if (parent === 'headers') return 'border-cyan-400/40';
  if (parent === 'segments') return 'border-fuchsia-400/40';
  return 'border-white/[0.08]';
};

// Confirm modal for every Outline [×]: what is being removed, Cancel / Remove.
const ConfirmRemove: React.FC<{ title: string; body: string; onCancel: () => void; onConfirm: () => void }> = ({ title, body, onCancel, onConfirm }) => {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  return createPortal(
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/60 p-4 font-sans backdrop-blur-sm" onClick={onCancel}>
      <div role="alertdialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-xl border border-white/[0.08] bg-[#161618] p-5 shadow-2xl">
        <div className="flex items-start gap-3">
          <span className="grid h-8 w-8 flex-shrink-0 place-items-center rounded-lg bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/30"><X size={15} /></span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-100">{title}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">{body}</p>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} autoFocus
            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-300 ring-1 ring-white/[0.08] hover:bg-white/[0.06]">Cancel</button>
          <button type="button" onClick={onConfirm}
            className="rounded-lg bg-rose-500/90 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500">Remove</button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

const isHeaderObj = (o: any) => !!o && !Array.isArray(o) && typeof o === 'object' && 'id' in o && 'title' in o && 'comment' in o;

// Nested lists show just their own name ("Chapters", "Topics") — never "X under Y".
const OWNER_KEY: Record<string, string> = { chapters: 'unit', description: 'chapter', objectives: 'chapter', prerequisites: 'chapter', topics: 'chapter', headers: 'topic', segments: 'topic' };
// Level tones: units rose, chapters amber, topics emerald, headers cyan.
const OWNER_PILL: Record<string, string> = {
  units: 'bg-rose-500/20 text-rose-100 ring-rose-400/40',
  chapters: 'bg-amber-400/20 text-amber-100 ring-amber-400/40',
  description: 'bg-violet-500/20 text-violet-100 ring-violet-400/40',
  objectives: 'bg-sky-500/20 text-sky-100 ring-sky-400/40',
  prerequisites: 'bg-teal-500/20 text-teal-100 ring-teal-400/40',
  topics: 'bg-emerald-500/20 text-emerald-100 ring-emerald-400/40',
  headers: 'bg-cyan-500/20 text-cyan-100 ring-cyan-400/40',
  segments: 'bg-fuchsia-500/20 text-fuchsia-100 ring-fuchsia-400/40',
};
// Outline header / segment item fields (content, comment, images) share the violet field look.
const ITEM_LISTS = new Set(['headers', 'segments']);
// The chapter / topic name boxes take their list pill's colour.
// Unit / chapter / topic name boxes get their position (1, 1.2, 1.2.3) in front.
const NUMBERED: Record<string, string> = {
  unit: 'bg-rose-500/20 text-rose-100 ring-rose-400/40',
  chapter: 'bg-amber-400/20 text-amber-100 ring-amber-400/40',
  topic: 'bg-emerald-500/20 text-emerald-100 ring-emerald-400/40',
};
const VALUE_BORDER: Record<string, string> = { unit: 'border-rose-400/50 focus:border-rose-300', chapter: 'border-amber-400/50 focus:border-amber-300', topic: 'border-emerald-400/50 focus:border-emerald-300' };
const underLabel = (obj: any, key: string) => {
  const owner = OWNER_KEY[key];
  const v = owner ? obj?.[owner] : undefined;
  // Still a pill while the owner's name is blank (a just-added unit / chapter / topic).
  return typeof v === 'string' ? v.trim() || 'untitled' : undefined;
};

// Count badge that opens a list of the items it counts; picking one scrolls to it.
const ITEM_TITLE_KEYS = ['unit', 'chapter', 'topic', 'title', 'topic_heading', 'question', 'word', 'term'];
const itemTitle = (v: any, i: number) => {
  if (v && typeof v === 'object') for (const k of ITEM_TITLE_KEYS) if (typeof v[k] === 'string' && v[k].trim()) return v[k].trim();
  return typeof v === 'string' && v.trim() ? v.trim() : `Item ${i + 1}`;
};
const CountMenu: React.FC<{ items: any[]; tone: string; pathKey: string; onOpen?: () => void }> = ({ items, tone, pathKey, onOpen }) => {
  const [open, setOpen] = React.useState(false);
  const go = (i: number) => {
    setOpen(false);
    onOpen?.();
    setTimeout(() => scrollToEl(document.getElementById(`jsonobj-${pathKey ? `${pathKey}.` : ''}${i}`)), 60);
  };
  return (
    <span className="relative ml-1 inline-block">
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 font-sans text-[10px] font-bold tabular-nums ring-1 transition-transform hover:scale-110 ${tone}`}
      >
        {items.length}
      </button>
      {open && (
        <>
          <span className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <span role="menu" className="absolute left-0 top-full z-50 mt-1 block max-h-72 w-64 overflow-y-auto rounded-lg border border-white/[0.08] bg-[#161618] p-1 font-sans shadow-2xl">
            {items.map((v, i) => (
              <button
                key={i}
                type="button"
                role="menuitem"
                onClick={() => go(i)}
                className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-[12px] font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white"
              >
                <span className="w-5 flex-shrink-0 tabular-nums text-slate-500">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{itemTitle(v, i)}</span>
              </button>
            ))}
          </span>
        </>
      )}
    </span>
  );
};

// Rows lined up by measuring other rows:
//   • label — "… under X" starts at the left edge of X's value box
//   • title — a header's H.n badge starts where its "Headers under …" label starts
//   • root  — "Units under …" starts at the first unit's number badge
// A child row depends on its parent's, so they're aligned in one pass in document order (parents
// first), with ancestor movement included in the computed offsets. The pass runs
// in an animation frame after a document commit or a pane width change.
export const alignJsonRows = (scope: ParentNode = document) => {
  // Reset together, measure together, then apply together. Account for ancestor
  // movement mathematically instead of forcing layout after every single row.
  const rows = Array.from(scope.querySelectorAll<HTMLElement>('[data-align]'))
    .filter(row => row.getClientRects().length > 0);
  rows.forEach(row => { row.style.marginLeft = ''; });
  const measured = rows.flatMap(row => {
    const kind = row.dataset.align;
    const target = kind === 'label'
      ? row.parentElement?.parentElement?.querySelector(':scope > div [data-owner-box]')
      : kind === 'title'
        ? row.parentElement?.parentElement?.querySelector(':scope > div [data-under-label]')
        : row.parentElement?.querySelector('[data-num]');
    const self = kind === 'label' ? row.querySelector('[data-under-label]')
      : kind === 'title' ? row.querySelector('[data-title-start]') : row;
    if (!target || !self) return [];
    return [{ row, target, self, base: parseFloat(getComputedStyle(row).marginLeft) || 0,
      difference: target.getBoundingClientRect().left - self.getBoundingClientRect().left }];
  });
  const shifts = new Map<Element, number>();
  const movement = (element: Element) => {
    let shift = 0;
    for (let node: Element | null = element; node; node = node.parentElement) shift += shifts.get(node) ?? 0;
    return shift;
  };
  const margins = measured.map(({ row, target, self, base, difference }) => {
    const shift = difference + movement(target) - movement(self);
    shifts.set(row, shift);
    return { row, margin: `${base + shift}px` };
  });
  margins.forEach(({ row, margin }) => { row.style.marginLeft = margin; });
};
let alignQueued = false;
const paneWidths = new WeakMap<Element, number>();
const alignRO = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(entries => {
  for (const { target, contentRect } of entries) {
    if (!contentRect.width || paneWidths.get(target) === contentRect.width) continue;
    paneWidths.set(target, contentRect.width);
    scheduleAlign(target);
  }
}) : null;
const pendingAlignment = new Set<ParentNode>();
const observedPanes = new WeakSet<Element>();
function scheduleAlign(scope: ParentNode = document) {
  pendingAlignment.add(scope);
  if (alignQueued || typeof window === 'undefined') return;
  alignQueued = true;
  requestAnimationFrame(() => {
    alignQueued = false;
    const scopes = pendingAlignment.has(document) ? [document] : [...pendingAlignment];
    pendingAlignment.clear();
    scopes.forEach(scope => alignJsonRows(scope));
    // Watch each pane holding aligned rows so a width change re-aligns immediately.
    scopes.forEach(scope => scope.querySelectorAll('[data-align]').forEach((r) => {
      const pane = r.closest('.overflow-auto, .overflow-y-auto');
      if (pane && alignRO && !observedPanes.has(pane)) { observedPanes.add(pane); alignRO.observe(pane); }
    }));
  });
}
if (typeof document !== 'undefined') (document as any).fonts?.ready?.then(() => scheduleAlign());

export const JsonValue: React.FC<{
  value: any;
  name?: string;
  path?: JsonPath;
  onEdit?: (p: JsonPath, v: string) => void;
  fold?: { closed: boolean; onToggle: () => void };
  nested?: boolean;
  info?: string;
  label?: string;
  // The object this value sits in (for unit / chapter / topic names: what [×] would remove).
  owner?: any;
}> = ({ value, name, path = [], onEdit, fold, nested, info, label, owner }) => {
  const { collapsed, toggle, editable, choices, rootLabel, uploadImage, notExtracted, removeImage, newItem, onSplice, headerChoices, onPickHeader } = React.useContext(JsonViewCtx);
  const [removing, setRemoving] = React.useState<string | null>(null);
  // Pending [×]: shown in the confirm modal, run on Remove.
  const [asking, setAsking] = React.useState<{ title: string; body: string; run: () => void } | null>(null);
  const removalTarget = owner ?? value;
  React.useEffect(() => { setAsking(null); }, [removalTarget]);
  const ask = (title: string, body: string, run: () => void) => setAsking({ title, body, run });
  const askModal = asking && (
    <ConfirmRemove title={asking.title} body={asking.body} onCancel={() => setAsking(null)} onConfirm={() => { const r = asking.run; setAsking(null); r(); }} />
  );
  const staleNote = notExtracted?.(path) && <p className="mt-1.5 -mb-1 font-sans text-[11px] font-medium text-red-400">Not extracted yet</p>;
  const [uploading, setUploading] = React.useState<string | null>(null);
  const [showInfo, setShowInfo] = React.useState(false);
  // Measured alignments (see alignJsonRows) are re-run after root/branch commits.
  React.useLayoutEffect(() => { if (path.length === 0) scheduleAlign(); });
  const foldBtn = fold && (
    <button
      type="button"
      onClick={fold.onToggle}
      aria-expanded={!fold.closed}
      aria-label={fold.closed ? 'Expand' : 'Collapse'}
      className="-ml-4 mr-0.5 inline-grid h-3.5 w-3.5 translate-y-[2px] place-items-center rounded text-slate-500 hover:bg-white/[0.08] hover:text-slate-200"
    >
      <ChevronRight size={11} className={`transition-transform ${fold.closed ? '' : 'rotate-90'}`} />
    </button>
  );
  const key = name !== undefined && (
    <>
      {foldBtn}
      {label ? <span className={`my-1.5 inline-block rounded-sm px-1 font-sans text-[12px] font-semibold leading-snug box-decoration-clone ${OWNER_PILL[name!] ?? OWNER_PILL.chapters}`}>{name!.charAt(0).toUpperCase() + name!.slice(1)}</span> : name === 'images' && ITEM_LISTS.has(String(path[path.length - 3])) ? <span className="my-1 inline-block rounded-sm bg-violet-500/20 px-1 font-sans text-[12px] font-semibold leading-snug text-violet-100">Image</span> : <span className={`font-semibold ${JSON_KEY_COLOR[name] ?? 'text-slate-400'}`}>"{name}"</span>}
      <span className="text-slate-500">: </span>
    </>
  );

  // Header images: a violet box (like content/comment) holding a Content and a Question box of URLs.
  if (name === 'images' && ITEM_LISTS.has(String(path[path.length - 3])) && value && typeof value === 'object' && !Array.isArray(value)) {
    const buckets = [['content', 'Content'], ['question', 'Question']] as const;
    return (
      <div id={`jsonobj-${path.join('.')}`} className={`my-2.5 scroll-mt-4 pl-4 ${nested ? 'ml-5' : ''}`}>
        <div className="mb-2.5">
          <span className="rounded-sm bg-violet-500/20 px-1 font-sans text-[12px] font-semibold leading-snug text-violet-100">Image</span>
          {staleNote}
        </div>
        <div className="space-y-2 rounded-md border border-violet-400/50 bg-black/30 p-2">
          {buckets.map(([k, title]) => {
            const urls: string[] = Array.isArray(value[k]) ? value[k] : [];
            const canEditImgs = !!(uploadImage && onEdit);
            const setUrls = (next: string[]) => onEdit!([...path, k], next as any);
            const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
              const picked = Array.from(e.target.files ?? []);
              e.target.value = '';
              if (!picked.length) return;
              setUploading(k);
              const added: string[] = [];
              for (const f of picked) {
                try { added.push(await uploadImage!(f, k)); } catch { /* skipped; caller reports */ }
              }
              setUploading(null);
              if (added.length) setUrls([...urls, ...added]);
            };
            return (
              <div key={k} className="rounded-md border border-violet-400/25 bg-white/[0.02] px-2 py-1.5">
                <p className="mb-1 flex items-center gap-1.5 font-sans text-[10.5px] font-semibold uppercase tracking-wider text-violet-200/80">
                  {title}
                  <span className="rounded-full bg-violet-500/15 px-1.5 text-[10px] tabular-nums text-violet-200/70">{urls.length}</span>
                  {canEditImgs && (
                    <label className={`ml-auto flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 normal-case tracking-normal text-violet-200 hover:bg-violet-500/15 ${uploading === k ? 'pointer-events-none opacity-60' : ''}`}>
                      {uploading === k ? <Loader2 size={11} className="animate-spin" /> : <Upload size={11} />}
                      {uploading === k ? 'Uploading…' : 'Upload'}
                      <input type="file" accept="image/*" multiple className="hidden" onChange={onPick} />
                    </label>
                  )}
                </p>
                {urls.length ? (
                  <ul className="space-y-0.5">
                    {urls.map((u, i) => (
                      <li key={i} className="flex items-start gap-1.5 text-[11.5px] text-slate-300">
                        <a href={u} target="_blank" rel="noreferrer" className="min-w-0 flex-1 break-all hover:text-violet-200 hover:underline">{u}</a>
                        {canEditImgs && i > 0 && (
                          <button
                            type="button"
                            disabled={removing === u}
                            onClick={() => ask('Remove this image?', 'The image is deleted straight away, from the outline and from storage. This cannot be undone.', async () => {
                              if (!removeImage) { setUrls(urls.filter((_, j) => j !== i)); return; }
                              setRemoving(u);
                              try { await removeImage(path, k, u); } finally { setRemoving(null); }
                            })}
                            aria-label="Remove image"
                            className="mt-px grid h-4 w-4 flex-shrink-0 place-items-center rounded text-slate-500 hover:bg-rose-500/20 hover:text-rose-300 disabled:pointer-events-none"
                          >
                            {removing === u ? <Loader2 size={11} className="animate-spin" /> : <X size={11} />}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="font-sans text-[11px] italic text-slate-600">No images</p>
                )}
              </div>
            );
          })}
        </div>
        {askModal}
      </div>
    );
  }
  if (value === null || typeof value !== 'object') {
    const field = String(path[path.length - 1]);
    const canEdit = !!onEdit && (typeof value === 'string' || typeof value === 'number') && editable(path);
    const opts = canEdit ? choices?.(path) : null;
    if (opts) {
      const known = opts.some((o) => String(o.value) === String(value));
      return (
        <div className={`pl-4 ${nested ? "ml-5" : ""}`}>
          {key}
          <select
            id={`json-${path.join('.')}`}
            value={String(value)}
            onChange={(e) => onEdit!(path, e.target.value)}
            className="ml-1 max-w-full rounded-md border border-white/[0.08] bg-black/30 px-2 py-0.5 font-mono text-[12px] text-slate-100 focus:border-white/25 focus:outline-none"
          >
            {!known && <option value={String(value)}>{String(value)} · not found</option>}
            {opts.map((o) => <option key={String(o.value)} value={String(o.value)} className="bg-[#161618]">{o.label}</option>)}
          </select>
        </div>
      );
    }
    if (canEdit && typeof value === 'number') {
      return (
        <div className={`pl-4 ${nested ? "ml-5" : ""}`}>
          {key}
          <input
            id={`json-${path.join('.')}`}
            type="number"
            value={value}
            onChange={(e) => onEdit!(path, e.target.value)}
            className="ml-1 w-20 rounded-md border border-white/[0.08] bg-black/30 px-2 py-0.5 font-mono text-[12px] text-slate-100 focus:border-white/25 focus:outline-none"
          />
        </div>
      );
    }
    // Header title: number badge + dropdown of Library headings, with [+] / [×] like segments.
    const heads = canEdit && field === 'title' && path[path.length - 3] === 'headers' ? headerChoices?.(path) : null;
    if (heads) {
      const listPath = path.slice(0, -2);
      const idx = Number(path[path.length - 2]);
      const hid = String(heads.find((h) => h.selected)?.value ?? '');
      const groups = [...new Set(heads.map((h) => h.group))];
      const known = !hid || heads.some((h) => h.value === hid);
      return (
        <div className={`mt-0.5 flex items-start gap-1.5 pl-4 ${nested ? 'ml-5' : ''}`}>
          {foldBtn && <span className="mt-[3px] -mr-1.5 flex">{foldBtn}</span>}
          <span data-title-start="" className="mt-[3px] grid h-[22px] min-w-[22px] flex-shrink-0 place-items-center rounded-md bg-cyan-500/20 px-1 font-sans text-[10.5px] font-bold tabular-nums text-cyan-100 ring-1 ring-cyan-400/40">
            {idx + 1}
          </span>
          <select
            id={`json-${path.join('.')}`}
            value={hid}
            onChange={(e) => onPickHeader?.(path, e.target.value)}
            className="block min-w-0 flex-1 rounded-md border border-cyan-400/50 bg-black/30 px-2 py-1 font-mono text-[12px] font-semibold leading-[1.6] text-slate-100 focus:border-cyan-300 focus:outline-none"
          >
            {!hid && <option value="" disabled>Select a header…</option>}
            {!known && <option value={hid}>{String(value)} · not in Library</option>}
            {groups.map((g) => (
              <optgroup key={g} label={g} className="bg-[#161618]">
                {heads.filter((h) => h.group === g).map((h) => (
                  <option key={String(h.value)} value={String(h.value)} disabled={h.disabled && h.value !== hid} className="bg-[#161618]">{h.label}</option>
                ))}
              </optgroup>
            ))}
          </select>
          {onSplice && newItem?.(listPath) !== undefined && (
            <span className="mt-[3px] flex flex-shrink-0 gap-1">
              <button type="button" onClick={() => onSplice(listPath, idx + 1, newItem!(listPath))} aria-label="Add header below" title="Add header below"
                className="grid h-[22px] w-[22px] place-items-center rounded-md text-slate-400 ring-1 ring-white/[0.08] hover:bg-white/[0.06] hover:text-slate-100">
                <Plus size={12} />
              </button>
              {idx > 0 && (<button type="button" onClick={() => ask('Remove this header?', `“${String(value) || 'Blank header'}” will be taken out of this topic, with its content, comment and images here.`, () => onSplice(listPath, idx))} aria-label="Remove header" title="Remove header"
                className="grid h-[22px] w-[22px] place-items-center rounded-md text-slate-400 ring-1 ring-white/[0.08] hover:bg-rose-500/15 hover:text-rose-300">
                <X size={12} />
              </button>)}
            </span>
          )}
          {askModal}
        </div>
      );
    }
    // Segment title: S.n badge + editable box, with [+] (blank segment below) / [×] (remove) at the right.
    if (canEdit && field === 'title' && path[path.length - 3] === 'segments') {
      const listPath = path.slice(0, -2);
      const idx = Number(path[path.length - 2]);
      const blank = newItem?.(listPath);
      return (
        <div className={`mt-0.5 flex items-start gap-1.5 pl-4 ${nested ? 'ml-5' : ''}`}>
          {foldBtn && <span className="mt-[3px] -mr-1.5 flex">{foldBtn}</span>}
          <span data-title-start="" className="mt-[3px] grid h-[22px] min-w-[22px] flex-shrink-0 place-items-center rounded-md bg-fuchsia-500/20 px-1 font-sans text-[10.5px] font-bold tabular-nums text-fuchsia-100 ring-1 ring-fuchsia-400/40">
            {idx + 1}
          </span>
          <textarea
            id={`json-${path.join('.')}`}
            value={String(value)}
            onChange={(e) => onEdit!(path, e.target.value)}
            ref={fitHeight}
            onInput={(e) => fitHeight(e.currentTarget)}
            rows={1}
            placeholder="Add segment title…"
            className="block min-w-0 flex-1 resize-none overflow-hidden rounded-md border border-fuchsia-400/50 bg-black/30 px-2 py-1 font-mono text-[12px] font-semibold leading-[1.6] text-slate-100 placeholder:text-slate-600 focus:border-fuchsia-300 focus:outline-none"
          />
          {onSplice && blank !== undefined && (
            <span className="mt-[3px] flex flex-shrink-0 gap-1">
              <button type="button" onClick={() => onSplice(listPath, idx + 1, newItem!(listPath))} aria-label="Add segment below" title="Add segment below"
                className="grid h-[22px] w-[22px] place-items-center rounded-md text-slate-400 ring-1 ring-white/[0.08] hover:bg-white/[0.06] hover:text-slate-100">
                <Plus size={12} />
              </button>
              {idx > 0 && (<button type="button" onClick={() => ask('Remove this segment?', `“${String(value) || 'Untitled segment'}” and its content, comment and images will be removed.`, () => onSplice(listPath, idx))} aria-label="Remove segment" title="Remove segment"
                className="grid h-[22px] w-[22px] place-items-center rounded-md text-slate-400 ring-1 ring-white/[0.08] hover:bg-rose-500/15 hover:text-rose-300">
                <X size={12} />
              </button>)}
            </span>
          )}
          {askModal}
        </div>
      );
    }
    // Chapter objectives / prerequisites string entry: number badge + editable box + [+] / [×].
    if (canEdit && path.length === 5 && path[1] === 'chapters' && (path[3] === 'objectives' || path[3] === 'prerequisites') && typeof path[4] === 'number') {
      const listKey = String(path[3]);
      const isObjList = listKey === 'objectives';
      const listPath = path.slice(0, -1);
      const idx = Number(path[4]);
      const blank = newItem?.(listPath);
      const itemNoun = isObjList ? 'objective' : 'prerequisite';
      const badgeTone = isObjList ? 'bg-sky-500/20 text-sky-100 ring-sky-400/40' : 'bg-teal-500/20 text-teal-100 ring-teal-400/40';
      const boxBorder = isObjList ? 'border-sky-400/50 focus:border-sky-300' : 'border-teal-400/50 focus:border-teal-300';
      return (
        <div id={`jsonobj-${path.join('.')}`} className={`mt-1 flex items-start gap-1.5 pl-4 ${nested ? 'ml-5' : ''}`}>
          <span className={`mt-[3px] grid h-[22px] min-w-[22px] flex-shrink-0 place-items-center rounded-md px-1 font-sans text-[10.5px] font-bold tabular-nums ring-1 ${badgeTone}`}>
            {idx + 1}
          </span>
          <textarea
            id={`json-${path.join('.')}`}
            value={String(value)}
            onChange={(e) => onEdit!(path, e.target.value)}
            ref={fitHeight}
            onInput={(e) => fitHeight(e.currentTarget)}
            rows={1}
            placeholder={isObjList ? 'Add learning objective…' : 'I know…'}
            className={`block min-w-0 flex-1 resize-none overflow-hidden rounded-md border ${boxBorder} bg-black/30 px-2 py-1 font-mono text-[12px] leading-[1.6] text-slate-100 placeholder:text-slate-600 focus:outline-none`}
          />
          {onSplice && blank !== undefined && (
            <span className="mt-[3px] flex flex-shrink-0 gap-1">
              <button type="button" onClick={() => onSplice(listPath, idx + 1, newItem!(listPath))} aria-label={`Add ${itemNoun} below`} title={`Add ${itemNoun} below`}
                className="grid h-[22px] w-[22px] place-items-center rounded-md text-slate-400 ring-1 ring-white/[0.08] hover:bg-white/[0.06] hover:text-slate-100">
                <Plus size={12} />
              </button>
              {idx > 0 && (<button type="button" onClick={() => ask(`Remove this ${itemNoun}?`, `“${String(value).trim() || `Blank ${itemNoun}`}” will be removed from this chapter.`, () => onSplice(listPath, idx))} aria-label={`Remove ${itemNoun}`} title={`Remove ${itemNoun}`}
                className="grid h-[22px] w-[22px] place-items-center rounded-md text-slate-400 ring-1 ring-white/[0.08] hover:bg-rose-500/15 hover:text-rose-300">
                <X size={12} />
              </button>)}
            </span>
          )}
          {askModal}
        </div>
      );
    }
    if (canEdit) {
      const str = value as string;
      const headerField = ITEM_LISTS.has(String(path[path.length - 3])) && (field === 'content' || field === 'comment');
      const chapterDesc = path.length === 4 && path[1] === 'chapters' && field === 'description';
      return (
        <div data-align={chapterDesc && label ? 'label' : undefined} className={`pl-4 ${nested ? "ml-5" : ""} ${headerField || chapterDesc ? 'my-2.5' : ''}`}>
          {headerField || chapterDesc ? (
            <div className="mb-2.5">
              <span data-under-label={chapterDesc ? '' : undefined} className="rounded-sm bg-violet-500/20 px-1 font-sans text-[12px] font-semibold leading-snug text-violet-100">{chapterDesc ? 'Description' : field === 'content' ? 'Content' : 'Comment'}</span>
              {staleNote}
            </div>
          ) : !NUMBERED[field] && key}
          {NUMBERED[field] ? (
            <div className="mt-0.5 flex items-start gap-1.5">
              {foldBtn && <span className="mt-[3px] -mr-1.5 flex">{foldBtn}</span>}
              <span data-num="" className={`mt-[3px] grid h-[22px] min-w-[22px] flex-shrink-0 place-items-center rounded-md px-1 font-sans text-[10.5px] font-bold tabular-nums ring-1 ${NUMBERED[field]}`}>
                {Number(path.filter((k) => typeof k === 'number').at(-1) ?? 0) + 1}
              </span>
          <textarea
            data-owner-box=""
            id={`json-${path.join('.')}`}
            value={str}
            onChange={(e) => onEdit!(path, e.target.value)}
            ref={fitHeight}
            onInput={(e) => fitHeight(e.currentTarget)}
            rows={1}
            placeholder={`Add ${field}…`}
            className={`block min-w-0 flex-1 ${LONG_FIELDS.has(field) ? '' : 'font-semibold'} resize-none overflow-hidden rounded-md border ${(ITEM_LISTS.has(String(path[path.length - 3])) && (field === 'content' || field === 'comment') ? 'border-violet-400/50 focus:border-violet-300' : VALUE_BORDER[field]) ?? 'border-white/[0.08] focus:border-white/25'} bg-black/30 px-2 py-1 font-mono text-[12px] leading-[1.6] text-slate-100 placeholder:text-slate-600 focus:outline-none`}
          />
              {/* Outline unit / chapter / topic: [+] adds a blank one below, [×] removes it (asks first if it has content). */}
              {onSplice && newItem?.(path.slice(0, -2)) !== undefined && (() => {
                const listPath = path.slice(0, -2);
                const idx = Number(path[path.length - 2]);
                const removeIt = () => {
                  const below = field === 'unit' ? 'its chapters, topics, headers and segments' : field === 'chapter' ? 'its topics, headers and segments' : 'its headers and segments';
                  ask(`Remove this ${field}?`, `“${String(value).trim() || `Untitled ${field}`}” and ${below} will be removed. You can undo it from History.`, () => onSplice(listPath, idx));
                };
                return (
                  <span className="mt-[3px] flex flex-shrink-0 gap-1">
                    <button type="button" onClick={() => onSplice(listPath, idx + 1, newItem!(listPath))} aria-label={`Add ${field} below`} title={`Add ${field} below`}
                      className="grid h-[22px] w-[22px] place-items-center rounded-md text-slate-400 ring-1 ring-white/[0.08] hover:bg-white/[0.06] hover:text-slate-100">
                      <Plus size={12} />
                    </button>
                    {idx > 0 && (<button type="button" onClick={removeIt} aria-label={`Remove ${field}`} title={`Remove ${field}`}
                      className="grid h-[22px] w-[22px] place-items-center rounded-md text-slate-400 ring-1 ring-white/[0.08] hover:bg-rose-500/15 hover:text-rose-300">
                      <X size={12} />
                    </button>)}
                  </span>
                );
              })()}
            </div>
          ) : (
          <textarea
            id={`json-${path.join('.')}`}
            value={str}
            onChange={(e) => onEdit!(path, e.target.value)}
            ref={fitHeight}
            onInput={(e) => fitHeight(e.currentTarget)}
            rows={1}
            placeholder={`Add ${field}…`}
            className={`${headerField || chapterDesc ? '' : 'mt-0.5'} block w-full ${LONG_FIELDS.has(field) ? '' : 'font-semibold'} resize-none overflow-hidden rounded-md border ${(headerField || chapterDesc ? 'border-violet-400/50 focus:border-violet-300' : VALUE_BORDER[field]) ?? 'border-white/[0.08] focus:border-white/25'} bg-black/30 px-2 py-1 font-mono text-[12px] leading-[1.6] text-slate-100 placeholder:text-slate-600 focus:outline-none`}
          />
          )}
          {askModal}
        </div>
      );
    }
    const text = typeof value === 'string'
      ? JSON.stringify(value.length > 400 ? `${value.slice(0, 400)}…` : value)
      : String(value);
    if (info !== undefined) {
      return (
        <div data-align="title" className={`mt-0.5 flex items-start pl-4 ${nested ? "ml-5" : ""}`}>
          {foldBtn}
          <span data-title-start="" className="mr-1.5 mt-[3px] grid h-[22px] min-w-[22px] flex-shrink-0 place-items-center rounded-md bg-sky-500/20 px-1 font-sans text-[10.5px] font-bold tabular-nums text-sky-100 ring-1 ring-sky-400/40">
            {Number(path[path.length - 2]) + 1}
          </span>
          <span data-title-box="" className="block min-w-0 flex-1 whitespace-pre-wrap break-words rounded-md border border-sky-400/50 bg-black/30 px-2 py-1 font-mono text-[12px] font-semibold leading-[1.6] text-slate-100">{String(value)}</span>
          <button
            type="button"
            onClick={() => setShowInfo((o) => !o)}
            aria-label="Show header id"
            aria-expanded={showInfo}
            className={`ml-1.5 mt-[7px] grid h-4 w-4 flex-shrink-0 place-items-center rounded-full transition-colors ${showInfo ? 'bg-amber-400/20 text-amber-200' : 'text-slate-500 hover:bg-white/[0.08] hover:text-slate-200'}`}
          >
            <Info size={11} />
          </button>
          {showInfo && <span className="ml-2 mt-1 flex-shrink-0 whitespace-nowrap rounded bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10.5px] text-slate-400">id: {info}</span>}
        </div>
      );
    }
    return <div className={`break-all pl-4 ${nested ? "ml-5" : ""}`}>{key}<span className="text-slate-200">{text}</span></div>;
  }

  const isArr = Array.isArray(value);
  const entries = isArr ? value.map((v: any, i: number) => [String(i), v] as const) : Object.entries(value);
  const framed = isFramed(value, path);
  // Empty growable list (e.g. a topic with no segments yet): its label plus an Add button.
  if (!entries.length && isArr && name !== undefined && onSplice && newItem?.(path) !== undefined) {
    return (
      <div data-align={label ? 'label' : undefined} className={`flex items-center gap-2 pl-4 ${nested ? 'ml-5' : ''} ${label ? 'mt-3' : ''}`}>
        {label
          ? <span data-under-label="" className={`my-1.5 inline-block rounded-sm px-1 font-sans text-[12px] font-semibold leading-snug ${OWNER_PILL[name] ?? OWNER_PILL.chapters}`}>{name.charAt(0).toUpperCase() + name.slice(1)}</span>
          : <span className={`font-semibold ${JSON_KEY_COLOR[name] ?? 'text-slate-400'}`}>"{name}"</span>}
        <button type="button" onClick={() => onSplice(path, 0, newItem!(path))}
          className="flex items-center gap-1 rounded-md px-1.5 py-0.5 font-sans text-[11px] font-semibold text-slate-400 ring-1 ring-white/[0.08] hover:bg-white/[0.06] hover:text-slate-100">
          <Plus size={12} /> Add {({ segments: 'segment', headers: 'header', chapters: 'chapter', topics: 'topic', objectives: 'objective', prerequisites: 'prerequisite' } as Record<string, string>)[name] ?? 'item'}
        </button>
      </div>
    );
  }
  if (!entries.length) return name !== undefined ? <div className={`pl-4 ${nested ? "ml-5" : ""}`}>{key}<span className="text-slate-600">empty</span></div> : null;
  const pathKey = path.join('.');
  const hideKey = isArr && name === 'headers' && nested && !label;
  const badge = isArr && name !== undefined && !hideKey ? JSON_BADGE[name] : undefined;
  const header = isHeaderObj(value);
  const isClosed = (badge || framed) && collapsed.has(pathKey);
  return (
    <div id={`jsonobj-${pathKey}`} className={`scroll-mt-4 pl-4 ${nested ? 'ml-5' : ''} ${framed ? `my-1 py-0.5 relative` : ''}`}>
      {badge ? (
        <div data-align={label ? 'label' : undefined} className={`-ml-4 flex items-center ${label ? 'mt-3' : ''}`}>
        <button
          type="button"
          onClick={() => toggle(pathKey)}
          aria-expanded={!isClosed}
          className={`my-0.5 flex items-center gap-1 text-left font-semibold transition-opacity hover:opacity-80 ${JSON_KEY_COLOR[name!] ?? 'text-slate-400'}`}
        >
          <ChevronRight size={11} className={`flex-shrink-0 transition-transform ${isClosed ? '' : 'rotate-90'}`} />
          {label ? <span data-under-label="" className={`my-1.5 inline-block rounded-sm px-1 font-sans text-[12px] font-semibold leading-snug box-decoration-clone ${OWNER_PILL[name!] ?? OWNER_PILL.chapters}`}>{name!.charAt(0).toUpperCase() + name!.slice(1)}</span> : <>"{name}"</>}
        </button>
        <CountMenu items={value} tone={label && OWNER_PILL[name!] ? OWNER_PILL[name!] : badge} pathKey={pathKey} onOpen={isClosed ? () => toggle(pathKey) : undefined} />
        </div>
      ) : name !== undefined && !hideKey ? <div>{key}</div> : path.length === 0 && isArr && rootLabel ? (
        <div data-align="root" className="-ml-4 mt-3 flex items-center gap-1">
          <span className={`my-1.5 inline-block rounded-sm px-1 font-sans text-[12px] font-semibold leading-snug box-decoration-clone ${OWNER_PILL.units}`}>Units</span>
          <CountMenu items={value} tone={OWNER_PILL.units} pathKey={pathKey} />
        </div>
      ) : null}
      {entries
        .filter(([n]) => !((header || 'unit' in value || 'chapter' in value || 'topic' in value) && n === 'id'))
        .filter(([n], i) => !isClosed || (framed && (i === 0 || JSON_FOLD_KEEP.has(n))))
        .map(([n, v], i) => (
          <JsonValue
            key={n}
            nested={!isArr && nestsUnder(value, n)}
            info={header && n === 'title' ? String(value.id) : undefined}
            label={!isArr ? underLabel(value, n) : undefined}
            name={isArr ? undefined : n}
            value={v}
            path={[...path, isArr ? Number(n) : n]}
            onEdit={onEdit}
            owner={isArr ? undefined : value}
            fold={framed && i === 0 ? { closed: !!isClosed, onToggle: () => toggle(pathKey) } : undefined}
          />
        ))}
    </div>
  );
};

// Set a value at `path` in a structured clone; numbers stay numbers, booleans stay booleans.
export const setAtPath = <T,>(root: T, path: JsonPath, raw: string): T => {
  const next: any = structuredClone(root);
  let node = next;
  // Missing containers are created on the way (e.g. typing into an always-shown empty bullet list).
  path.slice(0, -1).forEach((k, i) => {
    if (node[k] == null || typeof node[k] !== 'object') node[k] = typeof path[i + 1] === 'number' ? [] : {};
    node = node[k];
  });
  const last = path[path.length - 1];
  // A link's exp_index is a number (blank removes it).
  if (last === 'exp_index') { if (raw.trim() === '') delete node[last]; else node[last] = isNaN(Number(raw)) ? raw : Number(raw); return next; }
  node[last] = typeof node[last] === 'number' ? (raw === '' ? 0 : Number(raw)) : typeof node[last] === 'boolean' ? raw === 'true' : raw;
  return next;
};

// Insert (value given) or remove (value undefined) the entry at `index` of the list at `listPath`,
// creating the list (and any missing parents) if it isn't there yet.
export const spliceAtPath = <T,>(root: T, listPath: JsonPath, index: number, value?: any): T => {
  const next: any = structuredClone(root);
  let node = next;
  const chain: any[] = [next];
  listPath.forEach((k, i) => {
    // A lone string where a list belongs (e.g. emphasis: "…") becomes its first entry.
    if (typeof node[k] === 'string' && i === listPath.length - 1) node[k] = [node[k]];
    else if (node[k] == null || typeof node[k] !== 'object') node[k] = i === listPath.length - 1 || typeof listPath[i + 1] === 'number' ? [] : {};
    node = node[k];
    chain.push(node);
  });
  if (Array.isArray(node)) { if (value === undefined) node.splice(index, 1); else node.splice(index, 0, value); }
  // New content-row boxes ({ id, data, parent_id }) get a unique id automatically — never typed by the user.
  if (Array.isArray(node) && value !== undefined) {
    const ids = new Set<string>();
    const walk = (x: any) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { if ('data' in x && 'parent_id' in x && x.id) ids.add(String(x.id)); Object.values(x).forEach(walk); } };
    walk(next);
    // Step prefix (s1_) from boxes of this step only — the nearest parent holding a `content` list.
    const step = [...chain].reverse().find((x) => x && !Array.isArray(x) && typeof x === 'object' && Array.isArray(x.content));
    const own = new Set<string>();
    const walkOwn = (x: any) => { if (Array.isArray(x)) x.forEach(walkOwn); else if (x && typeof x === 'object') { if ('data' in x && 'parent_id' in x && x.id) own.add(String(x.id)); Object.values(x).forEach(walkOwn); } };
    walkOwn(step ?? next);
    const stepPrefix = String([...own][0] ?? '').match(/^s\d+_/)?.[0] ?? '';
    const rows = node.every((r: any) => r && typeof r === 'object' && Array.isArray(r.row));
    const stamp = (box: any, r: number, b: number) => {
      if (!box || typeof box !== 'object' || !('data' in box) || !('parent_id' in box) || String(box.id ?? '').trim()) return;
      const pre = stepPrefix;
      let id = `${pre}r${r}_b${b}`, n = 2;
      while (ids.has(id)) id = `${pre}r${r}_b${b}_${n++}`;
      box.id = id; ids.add(id);
    };
    if (rows) (node[index]?.row ?? []).forEach((box: any, b: number) => stamp(box, index + 1, b + 1));
    else stamp(node[index], Number(listPath.length >= 2 ? (listPath[listPath.length - 2] as number) : 0) + 1, index + 1);
  }
  // Content rows keep row_index = position (1 = first row) after an insert or removal.
  if (Array.isArray(node) && node.length && node.every((r: any) => r && typeof r === 'object' && Array.isArray(r.row))) node.forEach((r: any, i: number) => { r.row_index = i + 1; });
  return next;
};

// Expand / Collapse toolbar dropdowns: act on everything, or only on unit / chapter / topic entries.
// `depth`: Headers and Segments are siblings under a topic (same depth), so one never folds / opens the other.
export const FoldMenu: React.FC<{
  paths: string[];
  collapsed: Set<string>;
  setCollapsed: (next: Set<string>) => void;
  className: string;
  levels?: FoldLevel[];
}> = ({ paths, collapsed, setCollapsed, className, levels: suppliedLevels }) => {
  const [open, setOpen] = React.useState(false);
  const levels = suppliedLevels ?? engineFoldLevels(paths);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
      <button type="button" aria-haspopup="menu" aria-expanded={open} className={className}>
        <ChevronsUpDown size={12} /> Expand
        <ChevronDown size={11} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      </PopoverTrigger>
          <PopoverContent role="menu" align="end" sideOffset={6} collisionPadding={8} className="z-[100] block max-h-[min(60vh,var(--radix-popover-content-available-height))] w-44 overflow-x-hidden overflow-y-auto rounded-lg border border-slate-600 bg-[#202024] p-1 font-sans text-slate-200 shadow-2xl">
            {levels.map((l) => {
              const expansion = l.id === 'all' ? l.keys : suppliedLevels ? levels.slice(1, levels.indexOf(l) + 1).flatMap(level => level.keys) : expandFoldKeys(paths, l.keys);
              const on = expansion.length > 0 && expansion.every(key => !collapsed.has(key));
              return (
                <button
                  key={l.id}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={on}
                  onClick={() => {
                    // Opening a level is only visible if the levels above it are open too, so expand ticks them
                    // as well — only levels strictly above (Headers and Segments don't open each other).
                    setCollapsed(toggleEngineFold(collapsed, l.keys, expansion));
                  }}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] font-medium hover:bg-white/[0.06] ${l.id === 'all' ? 'mb-0.5 border-b border-white/[0.06] pb-2' : ''} ${on ? 'text-white' : 'text-slate-400'}`}
                >
                  <span className={`grid h-3.5 w-3.5 flex-shrink-0 place-items-center rounded-[3px] ring-1 ${on ? 'bg-cyan-500 text-slate-950 ring-cyan-400' : 'ring-white/20'}`}>
                    {on && <Check size={10} strokeWidth={3} />}
                  </span>
                  {l.label}
                </button>
              );
            })}
          </PopoverContent>
    </Popover>
  );
};
