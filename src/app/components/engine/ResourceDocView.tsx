import { toProblemPayload, cleanImageUrl, pinPos, pinGrid, readPins } from '../cartridges/StepWiseCartridge';
import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Check, CircleAlert, Lightbulb, Pencil, Sparkles, Target } from 'lucide-react';
import { omitLegacyExplanationPoints } from '../../../utils/resourceSchema';
import { checkpointQuestions } from '../../../utils/resourceCheckpointSchema';
import { resourceCorrectOptionIndex } from '../../../utils/resourceMcqSchema';

// Read-only, document-style rendering of a resource's content JSON, modelled on the
// Legacy / StepWise cartridges' reading flow (overview → objectives → intro → key words →
// steps with worked examples & guided practice → exercise), without mounting the cartridge.

type Any = Record<string, any>;

const arr = (v: any): any[] => (Array.isArray(v) ? v : []);
const str = (v: any): string => (typeof v === 'string' ? v : v == null ? '' : typeof v === 'object' ? (v.content ?? v.text ?? v.intro ?? '') : String(v));
const textList = (v: any): string[] => {
  if (!v) return [];
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.map(str).filter(Boolean);
  return arr(v.text).map(str).filter(Boolean);
};
const keyWords = (v: any): { word: string; definition: string }[] =>
  (Array.isArray(v) ? v : arr(v?.terms))
    .map((k: any) => (typeof k === 'string' ? { word: k, definition: '' } : { word: str(k?.word ?? k?.term), definition: str(k?.definition) }))
    .filter((k) => k.word);
const optionEntries = (o: any): [string, string][] =>
  Array.isArray(o) ? o.map((v, i) => [String(i + 1), typeof v === 'object' && v ? str(v.text ?? v.value) : str(v)]) : o && typeof o === 'object' ? Object.entries(o).map(([k, v]) => [k, str(v)]) : [];

// StepWise values may be a plain string or rows of nodes ({row:[{data}]}).
const stepValue = (v: any): { kind: string; lines: string[] } => {
  if (typeof v === 'string') return { kind: 'text', lines: [v] };
  if (!v || typeof v !== 'object') return { kind: 'text', lines: [] };
  const lines = arr(v.content).map((r: any) => (typeof r === 'string' ? r : arr(r?.row).map((n: any) => str(n?.data)).join(' '))).filter(Boolean);
  return { kind: v.type ?? 'text', lines };
};
const explanation = (v: any): string[] => (typeof v === 'string' ? [v] : arr(v).map((e: any) => str(typeof e === 'object' ? e.text : e)).filter(Boolean));


// StepWise inline markers: %Bold%…%Bold%, %Pill,#hex%…%Pill%, %Underline%, %Highlight%,
// %strikethrough%, and {text} as bold — restyled for the dark canvas.
const MARKER = /%(Bold|Underline|Pill|strikethrough|Highlight)(?:,(#[0-9a-fA-F]{3,8}))?%([\s\S]*?)%\1(?:,[^%]*)?%|\{([^}]+)\}/g;
const fmt = (input: any, inPill = false): React.ReactNode => {
  const text = typeof input === 'string' ? input : str(input);
  if (!text.includes('%') && !text.includes('{')) return <span data-review-value={inPill ? undefined : ''}>{text}</span>;
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(MARKER)) {
    const at = m.index ?? 0;
    if (at > last) out.push(<span key={`text-${at}`} data-review-value={inPill ? undefined : ''}>{text.slice(last, at)}</span>);
    const [, tag, color, inner, brace] = m;
    const k = out.length;
    if (brace !== undefined) out.push(<strong key={k} className="font-semibold text-white">{brace}</strong>);
    else if (tag === 'Pill') out.push(
      <span key={k} className="mx-0.5 inline-flex items-center rounded-full bg-cyan-400/15 px-2 py-0.5 align-middle text-[0.9em] font-semibold text-cyan-200" style={color ? { backgroundColor: color, color: '#fff' } : undefined}>{fmt(inner, true)}</span>,
    );
    else if (tag === 'Highlight') out.push(<mark key={k} className="rounded-sm bg-amber-300/25 px-0.5 text-amber-100" style={color ? { backgroundColor: `${color}55` } : undefined}>{fmt(inner, inPill)}</mark>);
    else if (tag === 'Underline') out.push(<span key={k} className="underline decoration-2 underline-offset-2" style={color ? { textDecorationColor: color } : undefined}>{fmt(inner)}</span>);
    else if (tag === 'strikethrough') out.push(<span key={k} className="line-through opacity-60">{fmt(inner)}</span>);
    else out.push(<strong key={k} className="font-semibold text-white" style={color ? { color } : undefined}>{fmt(inner)}</strong>);
    last = at + m[0].length;
  }
  if (last < text.length) out.push(<span key="tail" data-review-value={inPill ? undefined : ''}>{text.slice(last)}</span>);
  return out;
};

// Rows of nodes joined by arrows (parent_id → node), with exp_index badges on the arrows —
// a simplified take on the StepWise TreeContent.
type TreeNode = { id: string; data: any; parent_id?: { id: string; exp_index?: number }[] };
const hasTree = (v: any) => !!v && typeof v === 'object' && arr(v.content).some((r: any) => Array.isArray(r?.row));

const RowTree: React.FC<{ rows: any[] }> = ({ rows }) => {
  const box = useRef<HTMLDivElement>(null);
  const nodes = useRef(new Map<string, HTMLDivElement>());
  const lastSize = useRef({ width: 0, height: 0 });
  const [lines, setLines] = useState<{ x1: number; y1: number; x2: number; y2: number; n?: number }[]>([]);
  const sorted = [...rows].sort((a, b) => (a?.row_index ?? 0) - (b?.row_index ?? 0));

  const measure = useCallback(() => {
    const el = box.current;
    if (!el || el.getClientRects().length === 0) return;
    const c = el.getBoundingClientRect();
    if (!c.width && !c.height) return;
    const next: typeof lines = [];
    sorted.forEach((r) => arr(r?.row).forEach((node: TreeNode) => arr(node.parent_id).forEach((p: any) => {
      const a = nodes.current.get(p?.id)?.getBoundingClientRect();
      const b = nodes.current.get(node.id)?.getBoundingClientRect();
      if (!a || !b) return;
      next.push({ x1: a.left + a.width / 2 - c.left, y1: a.bottom - c.top, x2: b.left + b.width / 2 - c.left, y2: b.top - c.top, n: p?.exp_index });
    })));
    setLines((prev) => prev.length === next.length && prev.every((l, i) => l.x1 === next[i].x1 && l.y1 === next[i].y1 && l.x2 === next[i].x2 && l.y2 === next[i].y2 && l.n === next[i].n) ? prev : next);
  }, [rows]);

  useLayoutEffect(() => {
    measure();
    if (!box.current) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || (rect.width === 0 && rect.height === 0)) return;
      if (lastSize.current.width === rect.width && lastSize.current.height === rect.height) return;
      lastSize.current = { width: rect.width, height: rect.height };
      requestAnimationFrame(measure);
    });
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [measure]);

  return (
    <div ref={box} className="relative mt-2 space-y-10 py-2 text-sky-300/70">
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
        {lines.map((l, i) => {
          const tip = l.y2 - 2;
          const mid = (l.y1 + tip) / 2;
          return (
            <g key={i}>
              <path d={`M ${l.x1},${l.y1 + 2} C ${l.x1},${mid} ${l.x2},${mid} ${l.x2},${tip - 7}`} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
              <polygon points={`${l.x2 - 4.5},${tip - 7} ${l.x2 + 4.5},${tip - 7} ${l.x2},${tip}`} fill="currentColor" />
            </g>
          );
        })}
      </svg>
      {lines.filter((l) => l.n != null).map((l, i) => (
        <span
          key={i}
          className="absolute grid h-5 w-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-sky-500 text-[10px] font-bold text-white shadow"
          style={{ left: (l.x1 + l.x2) / 2, top: (l.y1 + l.y2) / 2 }}
        >
          {l.n}
        </span>
      ))}
      {sorted.map((r, ri) => (
        <div key={ri} className="relative flex flex-wrap items-center justify-center gap-3">
          {arr(r?.row).map((node: TreeNode) => (
            <div
              key={node.id}
              ref={(el) => { if (el) nodes.current.set(node.id, el); else nodes.current.delete(node.id); }}
              className="rounded-lg bg-white/[0.05] px-3 py-1.5 text-center font-mono text-[13px] text-slate-100 ring-1 ring-white/[0.08]"
            >
              {fmt(node.data)}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};

const Label: React.FC<{ children: React.ReactNode; tone?: string }> = ({ children, tone = 'text-slate-500' }) => (
  <p className={`mb-2 text-[10px] font-bold uppercase tracking-[0.14em] ${tone}`}>{children}</p>
);

const ReviewSections = React.createContext<{ keys: string[]; side: 'ai' | 'existing' } | null>(null);
const Section: React.FC<{ id: string; label: string; tone: string; children: React.ReactNode }> = ({ id, label, tone, children }) => {
  const review = React.useContext(ReviewSections);
  const changed = review?.keys.includes(id);
  return <section id={`rd-${id}`} data-review-change={changed ? review?.side : undefined} className={`scroll-mt-6 ${changed ? review?.side === 'ai' ? 'rounded-lg border border-green-400/60 p-5' : 'rounded-lg border border-red-400/60 p-5' : `border-l-2 border-current pl-5 ${tone}`}`}>
    <Label tone="">{label}</Label>
    <div className="text-slate-300">{children}</div>
  </section>;
};

const imgOf = (o: any): string | undefined => {
  if (!o || typeof o !== 'object') return undefined;
  const u = o.imageUrl ?? o.image_url ?? o.img_url ?? o.image;
  const c = typeof u === 'string' ? cleanImageUrl(u) : '';
  return /^(https?:|data:image|\/)/.test(c) ? c : undefined;
};
const Img: React.FC<{ src?: string; className?: string }> = ({ src, className = 'mt-2' }) => {
  const [bad, setBad] = useState(false);
  if (!src) return null;
  return bad ? (
    <div className={`flex max-w-md items-start gap-2 rounded-xl bg-rose-500/[0.07] px-3 py-2 text-[11.5px] text-rose-200/90 ring-1 ring-rose-400/25 ${className}`}>
      <CircleAlert size={13} className="mt-[2px] flex-shrink-0" />
      <span className="min-w-0">Image not found<span className="block break-all text-rose-300/60">{src}</span></span>
    </div>
  ) : <img src={src} alt="" onError={() => setBad(true)} className={`max-h-56 rounded-xl ring-1 ring-white/[0.08] ${className}`} />;
};
// A step image with its annotation pins (value.annotations: [{ exp_index, col, row }]); hover shows the explanation.
const PinnedImg: React.FC<{ src: string; pins: any[]; exps: string[] }> = ({ src, pins, exps }) => {
  const [portrait, setPortrait] = useState(false);
  const { cols, rows } = pinGrid(portrait);
  return (
    <div className="relative mt-1 inline-block max-w-full">
      <Img src={src} className="mt-0 max-h-72" />
      <img src={src} alt="" className="hidden" onLoad={(e) => setPortrait(e.currentTarget.naturalHeight > e.currentTarget.naturalWidth)} />
      {readPins(pins).map((a, i) => (
        <span key={i} title={exps[(a.exp_index ?? i + 1) - 1] ?? ''} style={{ left: `${pinPos(a.col, a.cols ?? cols)}%`, top: `${pinPos(a.row, a.rows ?? rows)}%` }}
          className="absolute grid h-5 min-w-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-amber-400 px-1 text-[10px] font-black text-slate-950 shadow ring-2 ring-white">
          {a.exp_index ?? i + 1}
        </span>
      ))}
    </div>
  );
};

// A problem: plain string, or { format, content } where format 'image' holds a URL.
const Problem: React.FC<{ p: any }> = ({ p }) => {
  const pl = toProblemPayload(p);
  if (pl.format === 'image') return pl.content ? <Img src={pl.content} className="mt-0" /> : null;
  return <>{pl.content && <p className="whitespace-pre-line font-mono text-[13px] text-slate-100">{fmt(pl.content)}</p>}<Img src={imgOf(p)} /></>;
};
const sectionMcqs = checkpointQuestions;
const SectionChecks: React.FC<{ v: any }> = ({ v }) => {
  const qs = sectionMcqs(v);
  return (
    <>
      <Img src={imgOf(v)} className="mt-3" />
      {qs.length > 0 && (
        <div className="mt-3">
          <Label tone="text-slate-500"><Sparkles size={10} className="mr-1 inline" />Quick check · {qs.length}</Label>
          <div className="divide-y divide-white/[0.05]">{qs.map((q: Any, j: number) => <Mcq key={j} q={q} n={j + 1} />)}</div>
        </div>
      )}
    </>
  );
};

const Paras: React.FC<{ lines: string[] }> = ({ lines }) => (
  <div className="space-y-2 text-[13.5px] leading-relaxed">
    {lines.map((l, i) => <p key={i} className="whitespace-pre-line">{fmt(l)}</p>)}
  </div>
);

const Mcq: React.FC<{ q: Any; n: number }> = ({ q, n }) => {
  const opts = optionEntries(q?.options);
  const correctIndex = resourceCorrectOptionIndex(q ?? {}, opts);
  return (
    <div className="py-2">
      <p className="text-[13px] font-medium text-slate-200"><span className="mr-1.5 tabular-nums text-slate-500">{n}.</span>{fmt(q?.question)}</p>
      <Img src={imgOf(q)} />
      <ul className="mt-1.5 grid grid-cols-1 gap-1">
        {opts.map(([k, v], idx) => {
          const ok = idx === correctIndex;
          return (
            <li key={k} className={`flex items-start gap-2 rounded-md px-2 py-1 text-[12.5px] ${ok ? 'bg-emerald-500/10 text-emerald-100' : 'text-slate-400'}`}>
              <span className={`mt-[1px] grid h-4 w-4 flex-shrink-0 place-items-center rounded-full text-[9px] font-bold ${ok ? 'bg-emerald-400 text-slate-950' : 'bg-white/[0.06]'}`}>
                {String.fromCharCode(65 + idx)}
              </span>
              {fmt(v)}
              {ok && <Check size={10} strokeWidth={3} className="ml-auto mt-1 flex-shrink-0" />}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

const Answer: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="ml-2 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-300">{children}</span>
);

const WorkedExample: React.FC<{ ex: Any; n: number }> = ({ ex, n }) => {
  const summary = typeof ex?.summary === 'object' ? ex.summary : null;
  return (
    <div className="mt-3 rounded-xl bg-white/[0.03] p-4 ring-1 ring-white/[0.06]">
      <Label tone="text-sky-300/90">Worked example {n}</Label>
      <Problem p={ex?.problem} />
      {summary ? (
        <div className="mt-2 text-[12.5px] text-slate-400">
          {summary.intro && <p>{str(summary.intro)}</p>}
          <ul className="mt-1 list-disc space-y-0.5 pl-4">{arr(summary.summary_points).map((p: any, i: number) => <li key={i}>{fmt(p)}</li>)}</ul>
        </div>
      ) : ex?.summary ? <p className="mt-2 text-[12.5px] text-slate-400">{str(ex.summary)}</p> : null}
      {ex?.final_answer && (
        <p className="mt-2 text-[12.5px] text-slate-400">
          Final answer <span className="ml-1 font-mono font-semibold text-emerald-300">{str(ex.final_answer)}</span>
        </p>
      )}
      <ol className="mt-3 space-y-3">
        {arr(ex?.steps).map((s: Any, i: number) => {
          const v = stepValue(s?.value);
          return (
            <li key={i} className="flex gap-3">
              <span className="grid h-5 w-5 flex-shrink-0 place-items-center rounded-full bg-sky-400/15 text-[10px] font-bold text-sky-300">{s?.step_number ?? i + 1}</span>
              <div className="min-w-0 flex-1 text-[12.5px] leading-relaxed">
                {s?.title && <p className="font-semibold text-slate-200">{str(s.title)}</p>}
                {hasTree(s?.value) ? <RowTree rows={s.value.content} /> : v.lines.length > 0 && (
                  v.kind === 'image'
                    ? <div className="flex flex-wrap gap-2">{v.lines.map((u, j) => j === 0 && arr(s?.value?.annotations).length
                        ? <PinnedImg key={j} src={cleanImageUrl(u)} pins={arr(s.value.annotations)} exps={explanation(s?.explanation)} />
                        : <Img key={j} src={cleanImageUrl(u)} className="mt-1 max-h-40" />)}</div>
                    : <div className={`mt-1 ${v.kind === 'equation' ? 'font-mono text-slate-100' : ''}`}>{v.lines.map((l, j) => <p key={j}>{fmt(l)}</p>)}</div>
                )}
                {s?.description && <p className="mt-1 text-slate-400">{fmt(s.description)}</p>}
                {explanation(s?.explanation).map((e, j) => <p key={j} className="mt-1 text-slate-400">{fmt(e)}</p>)}
                {textList(s?.emphasis).map((e, j) => (
                  <p key={`em${j}`} className="mt-1 flex gap-1.5 text-amber-200/90"><Lightbulb size={12} className="mt-[3px] flex-shrink-0" />{fmt(e)}</p>
                ))}
                {textList(s?.warning).map((e, j) => (
                  <p key={`w${j}`} className="mt-1 flex gap-1.5 text-rose-300/90"><CircleAlert size={12} className="mt-[3px] flex-shrink-0" />{fmt(e)}</p>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

const GuidedPractice: React.FC<{ gp: Any; n: number }> = ({ gp, n }) => (
  <div className="mt-3 rounded-xl bg-violet-500/[0.05] p-4 ring-1 ring-violet-400/15">
    <Label tone="text-violet-300/90">Guided practice {n}</Label>
    <Problem p={gp?.problem ?? gp?.question} />
    <Img src={imgOf(gp)} />
    {gp?.comment && <p className="mt-1 text-[12px] text-slate-400">{str(gp.comment)}</p>}
    <ol className="mt-2 space-y-2">
      {arr(gp?.steps).map((s: Any, i: number) => (
        <li key={i} className="text-[12.5px]">
          <p className="font-semibold text-slate-200"><span className="mr-1.5 text-violet-300">{s?.step_number ?? i + 1}.</span>{str(s?.title)}</p>
          {s?.user_interaction && <Mcq q={s.user_interaction} n={i + 1} />}
          {explanation(s?.explanation).map((e, j) => <p key={j} className="text-slate-400"><span className="mr-1 font-semibold text-amber-300/80">Hint</span>{fmt(e)}</p>)}
          {arr(s?.check_your_understanding).length > 0 && (
            <div className="mt-1.5 pl-3 border-l border-violet-400/20">
              <Label tone="text-slate-500">Check your understanding</Label>
              {arr(s.check_your_understanding).map((q: Any, j: number) => <Mcq key={j} q={q} n={j + 1} />)}
            </div>
          )}
          {s?.result?.highlighted_target && (
            <div className="mt-1.5 rounded-lg bg-emerald-500/10 px-3 py-2 text-center ring-1 ring-emerald-400/20">
              <p className="font-mono text-base font-bold text-emerald-200">{fmt(s.result.highlighted_target)}</p>
              {s.result.comment && <p className="mt-0.5 text-[11.5px] text-emerald-300/70">{fmt(s.result.comment)}</p>}
            </div>
          )}
        </li>
      ))}
    </ol>
    {gp?.final_answer && <p className="mt-2 text-[12.5px] text-slate-400">Final answer <span className="ml-1 font-mono font-semibold text-emerald-300">{str(gp.final_answer)}</span></p>}
  </div>
);

const ExerciseBlock: React.FC<{ ex: Any }> = ({ ex }) => {
  const tf = arr(ex?.true_or_false), mc = arr(ex?.multiple_choice), fib = ex?.fill_in_the_blank, oe = arr(ex?.open_ended);
  const fq = arr(fib?.questions);
  if (!tf.length && !mc.length && !fq.length && !oe.length) return null;
  return (
    <div className="space-y-4 text-[13px]">
      {tf.length > 0 && (
        <div>
          <Label>True or false</Label>
          <ol className="space-y-1.5">{tf.map((q: Any, i: number) => (
            <li key={i} className="text-slate-300"><span className="mr-1.5 tabular-nums text-slate-500">{i + 1}.</span>{fmt(q?.question)}<Answer>{str(q?.answer)}</Answer><Img src={imgOf(q)} /></li>
          ))}</ol>
        </div>
      )}
      {mc.length > 0 && (
        <div>
          <Label>Multiple choice</Label>
          <div className="divide-y divide-white/[0.05]">{mc.map((q: Any, i: number) => <Mcq key={i} q={q} n={i + 1} />)}</div>
        </div>
      )}
      {fq.length > 0 && (
        <div>
          <Label>Fill in the blank</Label>
          {arr(fib?.word_bank).length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1">{arr(fib.word_bank).map((w: any, i: number) => <span key={i} className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] text-slate-300">{str(w)}</span>)}</div>
          )}
          <ol className="space-y-1.5">{fq.map((q: Any, i: number) => (
            <li key={i} className="text-slate-300"><span className="mr-1.5 tabular-nums text-slate-500">{i + 1}.</span>{fmt(q?.question)}<Answer>{str(q?.answer)}</Answer><Img src={imgOf(q)} /></li>
          ))}</ol>
        </div>
      )}
      {oe.length > 0 && (
        <div>
          <Label>Open ended</Label>
          <ol className="space-y-2">{oe.map((q: Any, i: number) => (
            <li key={i} className="text-slate-300">
              <p><span className="mr-1.5 tabular-nums text-slate-500">{i + 1}.</span>{fmt(q?.question)}</p>
              <Img src={imgOf(q)} />
              {q?.answer && <p className="mt-0.5 pl-5 text-[12.5px] text-emerald-300/80">{str(q.answer)}</p>}
            </li>
          ))}</ol>
        </div>
      )}
    </div>
  );
};

export const ResourceDocView: React.FC<{
  content: any;
  title: string;
  description: string;
  kindLabel: string | null;
  onEdit: (field: 'title' | 'content') => void;
  reviewHighlight?: { keys: string[]; side: 'ai' | 'existing' };
}> = ({ content, title, description, kindLabel, onEdit, reviewHighlight }) => {
  const c: Any = content && typeof content === 'object' ? omitLegacyExplanationPoints(content) : {};
  const overview = textList(c.overview);
  const objectives = textList(c.objectives);
  const intro = textList(c.introduction);
  const words = keyWords(c.key_words);
  const steps = arr(c.step_by_step_understanding);
  const assessment = textList(c.assessment);
  const heading = str(c.title) || title || 'Untitled resource';
  const hasExBlock = (ex: Any) =>
    Boolean(
      ex &&
        typeof ex === 'object' &&
        (arr(ex.true_or_false).length ||
          arr(ex.multiple_choice).length ||
          arr(ex.fill_in_the_blank?.questions).length ||
          arr(ex.open_ended).length),
    );
  const hasExercise = hasExBlock(c.exercise);
  const hasAssignment = hasExBlock(c.assignment);

  return (
    <ReviewSections.Provider value={reviewHighlight ?? null}><article className="group/doc">
      <header className="mb-6">
        <div className="flex items-center gap-2">
          {kindLabel && <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest ${kindLabel === 'Existing' ? 'bg-red-400/10 text-red-300' : 'bg-cyan-400/10 text-cyan-300'}`}>{kindLabel.replace(' Cartridge', '')}</span>}
        </div>
        <Img src={imgOf(c)} className="mt-3" />
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">{heading}</h2>
        {description && <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-400">{description}</p>}
      </header>

      {typeof content === 'string' ? (
        <Paras lines={[content]} />
      ) : (
        <div className="space-y-8">
          {overview.length > 0 && <Section id="overview" label="Overview" tone="text-cyan-400/70"><Paras lines={overview} /><SectionChecks v={c.overview} /></Section>}
          {objectives.length > 0 && (
            <Section id="objectives" label="What you'll learn" tone="text-emerald-400/70">
              <ul className="space-y-1.5 text-[13.5px]">
                {objectives.map((o, i) => <li key={i} className="flex gap-2"><Target size={13} className="mt-[3px] flex-shrink-0 text-emerald-300/80" /><span>{fmt(o)}</span></li>)}
              </ul>
              <SectionChecks v={c.objectives} />
            </Section>
          )}
          {words.length > 0 && (
            <Section id="key_words" label={`Key words in this chapter · ${words.length}`} tone="text-amber-400/70">
              <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                {words.map((w, i) => (
                  <div key={i}>
                    <dt className="text-[13px] font-semibold text-amber-100">{fmt(w.word)}</dt>
                    {w.definition && <dd className="text-[12.5px] leading-relaxed text-slate-400">{fmt(w.definition)}</dd>}
                  </div>
                ))}
              </dl>
              <SectionChecks v={c.key_words} />
            </Section>
          )}
          {intro.length > 0 && <Section id="introduction" label="Introduction" tone="text-sky-400/70"><Paras lines={intro} /><SectionChecks v={c.introduction} /></Section>}
          {steps.length > 0 && (
            <Section id="step_by_step_understanding" label={`Step by step · ${steps.length}`} tone="text-violet-400/70">
              <ol className="space-y-7">
                {steps.map((s: Any, i: number) => {
                  const bullets = arr(s?.bullet_points).map((b: any) => (typeof b === 'string' ? b : str(b?.text))).filter(Boolean);
                  const summaryPts = textList(s?.explanation_points);
                  const examples = Array.isArray(s?.example) ? s.example : s?.example ? [s.example] : [];
                  const checks = checkpointQuestions(s);
                  return (
                    <li key={i} id={`rd-step-${i}`} className="scroll-mt-6">
                      <div className="flex items-baseline gap-3">
                        <span className="text-sm font-bold tabular-nums text-violet-300">{String(i + 1).padStart(2, '0')}</span>
                        <h3 className="text-[15px] font-semibold text-slate-100">{fmt(s?.topic_heading) || `Step ${i + 1}`}</h3>
                      </div>
                      <div className="pl-8">
                        {bullets.length > 0 && (
                          <ul className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed">
                            {bullets.map((b, j) => <li key={j} className="flex gap-2"><span className="mt-[9px] h-1 w-1 flex-shrink-0 rounded-full bg-violet-300/70" /><span>{fmt(b)}</span></li>)}
                          </ul>
                        )}
                        {summaryPts.length > 0 && (
                          <div className="mt-3">
                            <p className="text-[12px] font-semibold text-slate-400">To summarize:</p>
                            <ul className="mt-1 space-y-1 text-[13px] leading-relaxed">
                              {summaryPts.map((b, j) => <li key={j} className="flex gap-2"><span className="mt-[8px] h-1 w-1 flex-shrink-0 rounded-full bg-slate-400/70" /><span>{fmt(b)}</span></li>)}
                            </ul>
                          </div>
                        )}
                        <Img src={imgOf(s)} className="mt-3" />
                        {examples.map((ex: Any, j: number) => <WorkedExample key={j} ex={ex} n={j + 1} />)}
                        {arr(s?.guided_practice).map((gp: Any, j: number) => <GuidedPractice key={j} gp={gp} n={j + 1} />)}
                        {checks.length > 0 && (
                          <div className="mt-3">
                            <Label tone="text-slate-500"><Sparkles size={10} className="mr-1 inline" />Check your understanding</Label>
                            <div className="divide-y divide-white/[0.05]">{checks.map((q: Any, j: number) => <Mcq key={j} q={q} n={j + 1} />)}</div>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Section>
          )}
          {hasExercise && <Section id="exercise" label="Exercise" tone="text-rose-400/70"><ExerciseBlock ex={c.exercise} /></Section>}
          {hasAssignment && <Section id="assignment" label="Assignment" tone="text-orange-400/70"><ExerciseBlock ex={c.assignment} /></Section>}
          {assessment.length > 0 && (
            <Section id="assessment" label="Assessment" tone="text-teal-400/70">
              <p className="mb-2 text-[12px] text-slate-500">Reflect on what you've learned.</p>
              <ul className="space-y-1.5 text-[13.5px]">
                {assessment.map((a, i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className="mt-[3px] h-3.5 w-3.5 flex-shrink-0 rounded border border-teal-300/50" />
                    <span>{fmt(a)}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {!assessment.length && !overview.length && !objectives.length && !intro.length && !words.length && !steps.length && !hasExercise && !hasAssignment && (
            <p className="text-sm italic text-slate-500">This resource has no readable content yet.
              <button onClick={() => onEdit('content')} className="ml-2 not-italic text-cyan-300 hover:underline">Edit JSON</button>
            </p>
          )}
        </div>
      )}
    </article></ReviewSections.Provider>
  );
};
