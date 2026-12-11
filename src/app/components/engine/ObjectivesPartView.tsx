import React from 'react';
import { BookOpen, Globe, ListChecks, NotebookPen, PlayCircle, Target } from 'lucide-react';
import type { JsonPath } from './jsonView';
import { AnnotatedSlide, ItemHead, Missing, SECTION_TONE, Section, Video, firstUrl, list } from './LessonPartView';
import { renderQuestionText } from '../../utils/questionText';
import { useScaledEmbedViewport } from '../../../utils/embedViewportScale';

// Present preview: the part's segments (Aura_Segments.presentation via toLegacyContents), each with its
// notes, images, videos, embeds and practice questions — the shape ObjectivesPage writes and
// PresentationFramePage plays. Same building blocks as the Lesson preview.

const NOTES_TONE = 'bg-violet-500/15 text-violet-200 ring-violet-400/30';

const ScaledEmbedPreview: React.FC<{ url: string; title: string }> = ({ url, title }) => {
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

export const ObjectivesPartView: React.FC<{
  part: { title: string; objectives: any[] };
  index: number;
  total: number;
  chapterTitle: string;
  path: JsonPath;
  onEdit: (path: JsonPath, focus?: boolean) => void;
  renderQuestions: (qs: any[], path: JsonPath) => React.ReactNode;
  activeSegmentIndex?: number | null;
}> = ({ part, index, total, chapterTitle, path, onEdit, renderQuestions, activeSegmentIndex }) => {
  const objectives = list(part.objectives);
  const scopedIdx =
    typeof activeSegmentIndex === 'number' && objectives.length > 0
      ? Math.max(0, Math.min(activeSegmentIndex, objectives.length - 1))
      : null;
  const visibleEntries =
    scopedIdx !== null
      ? [{ item: objectives[scopedIdx], oi: scopedIdx }]
      : objectives.map((item, oi) => ({ item, oi }));
  return (
    <div className="mx-auto max-w-3xl">
      {scopedIdx === null ? (
        <header className="mb-10">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            <span className="text-cyan-300/80">{chapterTitle || 'Untitled chapter'}</span> · Part {index + 1} of {total}
          </p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white">{part.title || 'Untitled part'}</h1>
          <div className="mt-4 flex flex-wrap gap-1.5 text-[11px] font-semibold">
            <span className="flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-slate-300"><Target size={11} />{objectives.length} segment{objectives.length === 1 ? '' : 's'}</span>
          </div>
        </header>
      ) : (
        <p className="mb-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">
          <span className="text-cyan-300/80">{chapterTitle || 'Untitled chapter'}</span>
          {' · '}
          <span>{part.title || 'Untitled topic'}</span>
          {' · '}
          <span>Segment {scopedIdx + 1} of {objectives.length}</span>
        </p>
      )}

      {!objectives.length && <p className="rounded-xl border border-dashed border-white/[0.1] px-4 py-10 text-center text-sm italic text-slate-500">This part has no segments yet.</p>}

      <div className="space-y-16">
        {visibleEntries.map(({ item: o, oi }) => {
          const op: JsonPath = [...path, 'objectives', oi];
          const cp: JsonPath = [...op, 'contents'];
          const c = o?.contents && typeof o.contents === 'object' ? o.contents : {};
          const notes = list(c.notes);
          const images = list(c.images);
          const videos = list(c.videos);
          const embeds = list(c.embeds);
          const practice = list(c.practiceQuestions);
          const empty = !notes.length && !images.length && !videos.length && !embeds.length && !practice.length;
          return (
            <article key={oi} id={`ob-${oi}`} className="scroll-mt-4">
              <div className="group/o mb-6 flex items-start gap-3 rounded-2xl bg-white/[0.03] px-4 py-3.5 ring-1 ring-white/[0.07]">
                <span className="grid h-8 min-w-8 flex-shrink-0 place-items-center rounded-lg bg-emerald-500/20 px-1.5 text-[13px] font-black tabular-nums text-emerald-100 ring-1 ring-emerald-400/45">{oi + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-300/70">Segment {oi + 1}</p>
                  <h2 className="text-[17px] font-bold leading-snug tracking-tight text-white">{o?.title?.trim() ? renderQuestionText(o.title.trim()) : 'Untitled segment'}</h2>
                </div>
              </div>

              {empty && <p className="rounded-xl border border-dashed border-white/[0.1] px-4 py-8 text-center text-sm italic text-slate-500">No contents for this segment yet.</p>}

              <div className="space-y-10 pl-1">
                {notes.length > 0 && (
                  <Section id={`ob-${oi}-notes`} icon={<NotebookPen size={15} />} label="Notes" count={notes.length} tone={NOTES_TONE}>
                    {notes.map((n, ni) => (
                      <div key={ni} id={`ob-${oi}-notes-${ni}`} className="scroll-mt-4">
                        <ItemHead n={ni + 1} title={n?.title?.trim() || `Note ${ni + 1}`} onEdit={() => onEdit([...cp, 'notes', ni])} />
                        {list(n?.points).length > 0 ? (
                          <ul className="ml-7 list-disc space-y-1 text-[13.5px] leading-relaxed text-slate-300 marker:text-violet-300/60">
                            {list(n.points).map((p, pi) => <li data-review-value="" key={pi}>{renderQuestionText(String(p))}</li>)}
                          </ul>
                        ) : <p className="ml-7 text-xs italic text-slate-600">No points yet</p>}
                      </div>
                    ))}
                  </Section>
                )}

                {images.length > 0 && (
                  <Section id={`ob-${oi}-images`} icon={<BookOpen size={15} />} label="Images" count={images.length} tone={SECTION_TONE.read}>
                    {images.map((r, ri) => {
                      const url = firstUrl(r?.url, r?.fileUrl);
                      const title = r?.title?.trim() || `Image ${ri + 1}`;
                      const ip: JsonPath = [...cp, 'images', ri];
                      return (
                        <div key={ri} id={`ob-${oi}-images-${ri}`} className="scroll-mt-4">
                          <ItemHead n={ri + 1} title={title} onEdit={() => onEdit(ip)} />
                          {url ? <AnnotatedSlide url={url} title={title} slide={r} onEditPin={(ai) => onEdit([...ip, 'annotations', ai])} /> : <Missing what="image" />}
                        </div>
                      );
                    })}
                  </Section>
                )}

                {videos.length > 0 && (
                  <Section id={`ob-${oi}-videos`} icon={<PlayCircle size={15} />} label="Videos" count={videos.length} tone={SECTION_TONE.videos}>
                    {videos.map((v, vi) => {
                      const url = firstUrl(v?.url, v?.fileUrl, v?.r2Url);
                      const title = v?.title?.trim() || `Video ${vi + 1}`;
                      return (
                        <div key={vi} id={`ob-${oi}-videos-${vi}`} className="scroll-mt-4">
                          <ItemHead n={vi + 1} title={title} onEdit={() => onEdit([...cp, 'videos', vi])} />
                          {url ? <Video url={url} title={title} /> : <Missing what="video" />}
                        </div>
                      );
                    })}
                  </Section>
                )}

                {embeds.length > 0 && (
                  <Section id={`ob-${oi}-embeds`} icon={<Globe size={15} />} label="Embeds" count={embeds.length} tone={SECTION_TONE.embed}>
                    {embeds.map((e, ei) => {
                      const url = firstUrl(e?.url, e?.fileUrl);
                      const title = e?.title?.trim() || `Embed ${ei + 1}`;
                      return (
                        <div key={ei} id={`ob-${oi}-embeds-${ei}`} className="scroll-mt-4">
                          <ItemHead n={ei + 1} title={title} onEdit={() => onEdit([...cp, 'embeds', ei])} />
                          {url
                            ? <ScaledEmbedPreview url={url} title={title} />
                            : <Missing what="embed" />}
                        </div>
                      );
                    })}
                  </Section>
                )}

                {practice.length > 0 && (
                  <Section id={`ob-${oi}-practiceQuestions`} icon={<ListChecks size={15} />} label="Practice Questions" count={practice.length} tone={SECTION_TONE.practice}>
                    {renderQuestions(practice, [...cp, 'practiceQuestions'])}
                  </Section>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
