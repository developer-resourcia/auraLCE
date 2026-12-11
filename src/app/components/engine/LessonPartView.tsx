import React, { useState } from 'react';
import { BookOpen, Clock, Globe, ListChecks, PlayCircle, X } from 'lucide-react';
import type { JsonPath } from './jsonView';
import { useScaledEmbedViewport } from '../../../utils/embedViewportScale';

// Lesson part preview: the part's header, then its contents in the order the player runs them —
// Videos → Read → Explore (embeds) → Practice. Mirrors contentLoader.lessonToSection's shape logic.

export const firstUrl = (...c: any[]) => c.find((x) => typeof x === 'string' && x.trim())?.trim() ?? '';
export const list = (v: any): any[] => (Array.isArray(v) ? v : []);

// The part's read slides: `read`, else legacy `readSections`, else the single `readImage`.
export const lessonReadKey = (c: any): string | null =>
  list(c?.read).length ? 'read' : list(c?.readSections).length ? 'readSections' : c?.readImage ? 'readImage' : null;

const youTubeId = (url: string) => url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/)?.[1];
const vimeoId = (url: string) => url.match(/vimeo\.com\/(?:video\/)?(\d+)/)?.[1];

export const Video: React.FC<{ url: string; title: string }> = ({ url, title }) => {
  const yt = youTubeId(url);
  const vm = vimeoId(url);
  const src = yt ? `https://www.youtube.com/embed/${yt}` : vm ? `https://player.vimeo.com/video/${vm}` : null;
  return (
    <div className="aspect-video w-full overflow-hidden rounded-xl bg-black ring-1 ring-white/[0.08]">
      {src
        ? <iframe src={src} title={title} className="h-full w-full" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        : <video src={url} controls preload="metadata" className="h-full w-full" />}
    </div>
  );
};

// Annotation pins: stored as a "Col N × Row N" grid position (same maths as contentLoader.loadAnnotation).
const GRID_PAD = 1;
const pinsOf = (r: any) => {
  const portrait = r?.gridLayout === 'portrait';
  const [cols, rows] = portrait ? [28, 40] : [40, 28];
  return list(r?.annotations).map((a: any, ai: number) => {
    const m = String(a?.position ?? '').match(/Col\s*(\d+)\s*[×x]\s*Row\s*(\d+)/i);
    const col = m ? Math.max(1, Math.min(cols, parseInt(m[1], 10))) : 1;
    const row = m ? Math.max(1, Math.min(rows, parseInt(m[2], 10))) : 1;
    return {
      x: GRID_PAD + ((col - 1) / (cols - 1)) * (100 - 2 * GRID_PAD),
      y: GRID_PAD + ((row - 1) / (rows - 1)) * (100 - 2 * GRID_PAD),
      label: String(a?.index_id ?? a?.index ?? ai + 1),
      title: String(a?.title ?? ''),
      comment: String(a?.comment ?? ''),
    };
  });
};

// A read slide with its numbered pins; a pin (or its note below) opens that note on the image.
export const AnnotatedSlide: React.FC<{ url: string; title: string; slide: any; onEditPin: (ai: number) => void }> = ({ url, title, slide }) => {
  const pins = pinsOf(slide);
  const [active, setActive] = useState<number | null>(null);
  return (
    <div>
      <div className="relative overflow-hidden rounded-xl bg-black/30 ring-1 ring-white/[0.08]" onClick={() => setActive(null)}>
        <div className="relative">
          <img src={url} alt={title} className="block w-full object-contain" loading="lazy" />
          {pins.map((p, i) => {
            const on = active === i;
            const side = p.x < 25 ? { left: `calc(${p.x}% + 20px)` } : p.x > 75 ? { right: `calc(${100 - p.x}% + 20px)` } : { left: `${p.x}%` };
            const vert = p.y > 65 ? { bottom: `calc(${100 - p.y}% + 20px)` } : { top: `calc(${p.y}% + 20px)` };
            return (
              <React.Fragment key={i}>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setActive(on ? null : i); }}
                  aria-label={`Note ${p.label}${p.title ? `: ${p.title}` : ''}`}
                  style={{ left: `${p.x}%`, top: `${p.y}%` }}
                  className={`absolute grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-[11px] font-black shadow-lg ring-2 ring-white transition-transform hover:scale-110 ${on ? 'scale-110 bg-amber-400 text-slate-950' : 'bg-indigo-600 text-white'}`}
                >
                  {p.label}
                </button>
                {on && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{ ...side, ...vert }}
                    className={`absolute z-10 w-[min(260px,calc(100%-1rem))] rounded-xl bg-[#202023] p-3 text-left shadow-2xl ring-1 ring-white/[0.12] ${p.x >= 25 && p.x <= 75 ? '-translate-x-1/2' : ''}`}
                  >
                    <div className="flex items-start gap-2">
                      <span className="grid h-5 w-5 flex-shrink-0 place-items-center rounded-full bg-amber-400 text-[10px] font-black text-slate-950">{p.label}</span>
                      <div className="min-w-0 flex-1">
                        {p.title && <p className="text-[13px] font-bold leading-snug text-white">{p.title}</p>}
                        <p className="whitespace-pre-line text-[12.5px] leading-snug text-slate-300">{p.comment || <span className="italic text-slate-500">No comment</span>}</p>
                      </div>
                      <button onClick={() => setActive(null)} aria-label="Close note" className="rounded p-0.5 text-slate-500 hover:text-white"><X size={12} /></button>
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
      {pins.length > 0 && (
        <ol className="mt-3 grid gap-1">
          {pins.map((p, i) => (
            <li key={i} className={`group/pin flex items-start gap-2.5 rounded-lg px-2.5 py-1.5 transition-colors ${active === i ? 'bg-amber-400/10' : 'hover:bg-white/[0.04]'}`}>
              <button onClick={() => setActive(active === i ? null : i)} className="flex min-w-0 flex-1 items-start gap-2.5 text-left">
                <span className={`mt-[1px] grid h-5 w-5 flex-shrink-0 place-items-center rounded-full text-[10px] font-black ${active === i ? 'bg-amber-400 text-slate-950' : 'bg-indigo-600 text-white'}`}>{p.label}</span>
                <span className="min-w-0 flex-1 text-[12.5px] leading-relaxed">
                  {p.title && <span className="font-semibold text-slate-100">{p.title} </span>}
                  <span className="text-slate-400">{p.comment}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};

export const SECTION_TONE = {
  videos: 'bg-rose-500/15 text-rose-200 ring-rose-400/30',
  read: 'bg-amber-500/15 text-amber-200 ring-amber-400/30',
  embed: 'bg-sky-500/15 text-sky-200 ring-sky-400/30',
  practice: 'bg-emerald-500/15 text-emerald-200 ring-emerald-400/30',
};

export const Section: React.FC<{ id: string; icon: React.ReactNode; label: string; count: number; tone: string; children: React.ReactNode }> = ({ id, icon, label, count, tone, children }) => (
  <section id={id} className="scroll-mt-4">
    <div className="mb-4 flex items-center gap-2.5 border-b border-white/[0.06] pb-2.5">
      <span className={`grid h-7 w-7 place-items-center rounded-lg ring-1 ${tone}`}>{icon}</span>
      <h2 className="flex-1 text-[15px] font-bold tracking-tight text-white">{label}</h2>
      <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-slate-400">{count}</span>
    </div>
    <div className="space-y-8">{children}</div>
  </section>
);

export const ItemHead: React.FC<{ n: number; title: string; onEdit: () => void }> = ({ n, title }) => (
  <div className="group/h mb-2.5 flex items-center gap-2">
    <span className="grid h-5 min-w-5 place-items-center rounded-md bg-white/[0.06] px-1 text-[10.5px] font-bold tabular-nums text-slate-300">{n}</span>
    <h3 className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-slate-100">{title}</h3>
  </div>
);

export const Missing: React.FC<{ what: string }> = ({ what }) => (
  <div className="grid aspect-video w-full place-items-center rounded-xl border border-dashed border-white/[0.1] text-xs italic text-slate-600">No {what} link yet</div>
);

const ScaledLessonEmbedPreview: React.FC<{ url: string; title: string }> = ({ url, title }) => {
  const { containerRef, iframeRef, onIframeLoad, iframeStyle } = useScaledEmbedViewport(url);
  return (
    <div
      ref={containerRef}
      data-engine-embed-viewport=""
      style={{ position: 'relative', width: '100%', aspectRatio: '16 / 10', overflow: 'hidden' }}
      className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-white ring-1 ring-white/[0.08]"
    >
      <iframe
        ref={iframeRef}
        onLoad={onIframeLoad}
        src={url}
        title={title}
        style={iframeStyle}
        className="block h-full w-full border-0 bg-white"
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
      />
    </div>
  );
};

export const LessonPartView: React.FC<{
  part: { title: string; description: string; max_duration_minutes: any; contents: any };
  index: number;
  total: number;
  chapterTitle: string;
  path: JsonPath;
  onEdit: (path: JsonPath, focus?: boolean) => void;
  renderQuestions: (qs: any[], path: JsonPath) => React.ReactNode;
}> = ({ part, index, total, chapterTitle, path, onEdit, renderQuestions }) => {
  const c = part.contents && typeof part.contents === 'object' ? part.contents : {};
  const cp: JsonPath = [...path, 'contents'];
  const videos = list(c.videos);
  const readKey = lessonReadKey(c);
  const reads = readKey === 'readImage' ? [{ url: c.readImage, annotations: c.readAnnotations, gridLayout: 'landscape' }] : readKey ? list(c[readKey]) : [];
  const embeds = list(c.embed);
  const practice = list(c.practiceQuestions);
  const minutes = Number(part.max_duration_minutes) || 0;
  const qCount = practice.length + videos.reduce((n, v) => n + list(v?.questions).length, 0) + reads.reduce((n, r) => n + list(r?.questions).length, 0);
  const empty = !videos.length && !reads.length && !embeds.length && !practice.length;

  return (
    <div className="mx-auto max-w-3xl">
      <header className="group/t mb-10">
        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
          <span className="text-cyan-300/80">{chapterTitle || 'Untitled chapter'}</span> · Part {index + 1} of {total}
        </p>
        <div className="mt-1.5 flex items-start gap-2">
          <h1 className="min-w-0 flex-1 text-2xl font-bold tracking-tight text-white">{part.title || 'Untitled part'}</h1>
        </div>
        {part.description && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-400">{part.description}</p>}
        <div className="mt-4 flex flex-wrap gap-1.5 text-[11px] font-semibold">
          <span className="flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-slate-300"><Clock size={11} />{minutes ? `${minutes} min` : 'No duration'}</span>
          {videos.length > 0 && <span className={`rounded-full px-2.5 py-1 ring-1 ${SECTION_TONE.videos}`}>{videos.length} video{videos.length === 1 ? '' : 's'}</span>}
          {reads.length > 0 && <span className={`rounded-full px-2.5 py-1 ring-1 ${SECTION_TONE.read}`}>{reads.length} read</span>}
          {embeds.length > 0 && <span className={`rounded-full px-2.5 py-1 ring-1 ${SECTION_TONE.embed}`}>{embeds.length} embed{embeds.length === 1 ? "" : "s"}</span>}
          {qCount > 0 && <span className={`rounded-full px-2.5 py-1 ring-1 ${SECTION_TONE.practice}`}>{qCount} question{qCount === 1 ? '' : 's'}</span>}
        </div>
      </header>

      {empty && <p className="rounded-xl border border-dashed border-white/[0.1] px-4 py-10 text-center text-sm italic text-slate-500">This part has no contents yet.</p>}

      <div className="space-y-12">
        {videos.length > 0 && (
          <Section id="lp-videos" icon={<PlayCircle size={15} />} label="Videos" count={videos.length} tone={SECTION_TONE.videos}>
            {videos.map((v, vi) => {
              const url = firstUrl(v?.url, v?.r2Url, v?.fileUrl);
              const title = v?.title?.trim() || `Watch Video ${vi + 1}`;
              return (
                <div key={vi} id={`lp-videos-${vi}`} className="scroll-mt-4">
                  <ItemHead n={vi + 1} title={title} onEdit={() => onEdit([...cp, 'videos', vi])} />
                  {url ? <Video url={url} title={title} /> : <Missing what="video" />}
                  {list(v?.questions).length > 0 && <div className="mt-3">{renderQuestions(v.questions, [...cp, 'videos', vi, 'questions'])}</div>}
                </div>
              );
            })}
          </Section>
        )}

        {reads.length > 0 && (
          <Section id={`lp-${readKey}`} icon={<BookOpen size={15} />} label="Read" count={reads.length} tone={SECTION_TONE.read}>
            {reads.map((r, ri) => {
              const url = firstUrl(r?.url, r?.fileUrl);
              const title = r?.title?.trim() || (ri === 0 ? 'Read' : `Read ${ri + 1}`);
              const itemPath: JsonPath = readKey === 'readImage' ? [...cp, 'readImage'] : [...cp, readKey!, ri];
              return (
                <div key={ri} id={`lp-${readKey}-${ri}`} className="scroll-mt-4">
                  <ItemHead n={ri + 1} title={title} onEdit={() => onEdit(itemPath)} />
                  {url ? (
                    <AnnotatedSlide url={url} title={title} slide={r}
                      onEditPin={(ai) => onEdit(readKey === 'readImage' ? [...cp, 'readAnnotations', ai] : [...itemPath, 'annotations', ai])} />
                  ) : <Missing what="slide" />}
                  {list(r?.questions).length > 0 && <div className="mt-3">{renderQuestions(r.questions, [...itemPath, 'questions'])}</div>}
                </div>
              );
            })}
          </Section>
        )}

        {embeds.length > 0 && (
          <Section id="lp-embed" icon={<Globe size={15} />} label="Embed" count={embeds.length} tone={SECTION_TONE.embed}>
            {embeds.map((e, ei) => {
              const url = firstUrl(e?.url, e?.fileUrl);
              const title = e?.title?.trim() || `Explore ${ei + 1}`;
              return (
                <div key={ei} id={`lp-embed-${ei}`} className="scroll-mt-4">
                  <ItemHead n={ei + 1} title={title} onEdit={() => onEdit([...cp, 'embed', ei])} />
                  {url
                    ? <ScaledLessonEmbedPreview url={url} title={title} />
                    : <Missing what="embed" />}
                </div>
              );
            })}
          </Section>
        )}

        {practice.length > 0 && (
          <Section id="lp-practiceQuestions" icon={<ListChecks size={15} />} label="Practice Questions" count={practice.length} tone={SECTION_TONE.practice}>
            {renderQuestions(practice, [...cp, 'practiceQuestions'])}
          </Section>
        )}
      </div>
    </div>
  );
};
