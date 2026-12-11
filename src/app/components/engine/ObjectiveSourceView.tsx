import React from 'react';
import { MessageSquare, Pencil, Target } from 'lucide-react';
import type { JsonPath } from './jsonView';
import { list } from './LessonPartView';
import { renderQuestionText } from '../../utils/questionText';

// Segments preview (read-only; edited in Engine → Outline): the part's segments (Aura_Segments.source via toLegacySource) —
// each a title, the content sentence and an optional teaching comment.
export const ObjectiveSourceView: React.FC<{
  part: { title: string; objectives: any[] };
  index: number;
  total: number;
  chapterTitle: string;
  path: JsonPath;
  onEdit: (path: JsonPath, focus?: boolean) => void;
}> = ({ part, index, total, chapterTitle, path, onEdit }) => {
  const objectives = list(part.objectives);
  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-10">
        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
          <span className="text-cyan-300/80">{chapterTitle || 'Untitled chapter'}</span> · Part {index + 1} of {total}
        </p>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white">{part.title || 'Untitled part'}</h1>
        <div className="mt-4 flex flex-wrap gap-1.5 text-[11px] font-semibold">
          <span className="flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-slate-300"><Target size={11} />{objectives.length} segment{objectives.length === 1 ? '' : 's'}</span>
        </div>
      </header>

      {!objectives.length && <p className="rounded-xl border border-dashed border-white/[0.1] px-4 py-10 text-center text-sm italic text-slate-500">This part has no segments yet.</p>}

      {/* Laid out like an Outline header: title row, content, amber comment, then image strips. */}
      <div className="divide-y divide-white/[0.05] border-l border-white/[0.07] pl-5">
        {objectives.map((o, oi) => {
          const op: JsonPath = [...path, 'objectives', oi];
          const content = String(o?.content ?? '').trim();
          const comment = String(o?.comment ?? '').trim();
          const imgs = { content: list(o?.images?.content).map(String), question: list(o?.images?.question).map(String) };
          return (
            <div key={oi} id={`ob-${oi}`} className="scroll-mt-4 py-3">
              <div className="flex items-baseline gap-2">
                <span className="flex-shrink-0 text-[11px] font-semibold tabular-nums text-emerald-400">{oi + 1}</span>
                <p className="min-w-0 flex-1 text-[13px] font-semibold text-slate-100">{o?.title?.trim() ? renderQuestionText(o.title.trim()) : 'Untitled segment'}</p>
                <button onClick={() => onEdit([...op, 'content'], true)} aria-label={`Edit ${o?.title || 'segment'} in JSON`} className="flex-shrink-0 rounded p-0.5 text-slate-600 hover:bg-white/[0.06] hover:text-slate-200">
                  <Pencil size={11} />
                </button>
              </div>
              {content && (
                <div className="ml-6 mt-1.5 whitespace-pre-line border-l border-white/[0.06] pl-4 text-[13px] leading-relaxed text-slate-400">{renderQuestionText(content)}</div>
              )}
              {comment && (
                <p className="ml-6 mt-2 flex gap-1.5 border-l-2 border-amber-400/50 pl-2.5 text-[12.5px] text-amber-100/80">
                  <MessageSquare size={12} className="mt-[3px] flex-shrink-0 text-amber-400/80" />
                  <span className="whitespace-pre-line">{renderQuestionText(comment)}</span>
                </p>
              )}
              {(['content', 'question'] as const).map((bucket) => imgs[bucket].length > 0 && (
                <div key={bucket} className="ml-6 mt-2">
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                    {bucket === 'content' ? 'Content images' : 'Question images'} · {imgs[bucket].length}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {imgs[bucket].map((src) => (
                      <a key={src} href={src} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md ring-1 ring-white/10 hover:ring-cyan-400/50">
                        <img src={src} alt="" loading="lazy" className="h-20 w-auto max-w-[160px] object-cover" />
                      </a>
                    ))}
                  </div>
                </div>
              ))}
              {!content && !comment && !imgs.content.length && !imgs.question.length && <p className="mt-1 pl-5 text-xs italic text-slate-600">No content, comment or images.</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
};
