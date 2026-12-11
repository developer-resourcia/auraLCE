import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronUp, ChevronDown, X, GripVertical, Highlighter, MessageSquare, Image as ImageIcon, Upload, Loader2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { uploadToR2 } from '../../utils/r2Upload';
import { toast } from 'sonner';
import { newDraftSegment } from '../../utils/outlineSchema';
import { useConfirm } from './ConfirmModal';
import AutoFitTextarea from './AutoFitTextarea';

type Segment = ReturnType<typeof newDraftSegment>;
type Props = { segments: Segment[]; onChange: (change: (current: Segment[]) => Segment[]) => void };
const actionClass = 'flex h-4 w-4 items-center justify-center rounded text-slate-400 hover:bg-blue-50 hover:text-blue-600 disabled:opacity-30';

export default function BibliographySegmentsEditor({ segments, onChange }: Props) {
  const [confirm, confirmHost] = useConfirm();
  const draggedId = useRef<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [panel, setPanel] = useState<'content' | 'comment' | 'images' | null>(null);
  const [uploading, setUploading] = useState(false);
  const preview = segments.find(segment => segment.id === previewId);
  useEffect(() => {
    if (!previewId) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setPreviewId(null); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [previewId]);
  const patch = (id: string, values: Partial<Segment>) => onChange(current => current.map(segment => segment.id === id ? { ...segment, ...values } : segment));
  const move = (id: string, target: string) => onChange(current => {
    const from = current.findIndex(segment => segment.id === id);
    const to = current.findIndex(segment => segment.id === target);
    if (from < 0 || to < 0 || from === to) return current;
    const next = [...current];
    const [segment] = next.splice(from, 1);
    next.splice(to, 0, segment);
    return next;
  });
  const editImages = (id: string, category: 'content' | 'question', change: (images: string[]) => string[]) => onChange(current => current.map(segment => segment.id === id ? {
    ...segment, images: { ...segment.images, [category]: change(segment.images?.[category] ?? []) },
  } : segment));
  return (
    <div aria-label="Topic segments" className="ml-0.5 flex flex-col gap-1 border-l-2 border-blue-100 pl-3">
      {createPortal(confirmHost, document.body)}
      {segments.map((segment, index) => (
        <div key={segment.id} className="group/segment flex items-start gap-1.5 rounded" onDragOver={event => { if (draggedId.current) event.preventDefault(); }} onDrop={event => { event.preventDefault(); if (draggedId.current) move(draggedId.current, segment.id); draggedId.current = null; }}>
          <button type="button" aria-label={`Drag segment ${index + 1} to reorder`} draggable onDragStart={event => { draggedId.current = segment.id; event.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => { draggedId.current = null; }} className="mt-0.5 flex w-4 shrink-0 cursor-grab items-center justify-center text-slate-300 opacity-0 transition-opacity group-hover/segment:opacity-100 group-focus-within/segment:opacity-100"><GripVertical size={11} /></button>
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
          <div className="min-w-0 flex-1">
            <button type="button" aria-label={`Open segment ${index + 1}: ${segment.title || 'Untitled segment'}`} title="View this segment's content" onClick={() => { setPreviewId(segment.id); setPanel(null); }} className={`mb-0.5 block w-full truncate text-left text-[10px] font-semibold leading-tight transition-colors hover:text-blue-600 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-300 ${previewId === segment.id ? 'text-blue-600' : 'text-slate-500'}`}>{segment.title || 'Untitled segment'}</button>
            <textarea aria-label={`Segment ${index + 1} comment`} rows={2} className="w-full resize-y bg-transparent text-[11px] leading-relaxed text-blue-700 outline-none placeholder:text-blue-400 focus:ring-1 focus:ring-blue-200" value={segment.comment ?? ''} placeholder="Add a comment…" onChange={event => patch(segment.id, { comment: event.target.value })} />
          </div>
          <div className="mt-0.5 flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover/segment:opacity-100 group-focus-within/segment:opacity-100">
            <button type="button" aria-label={`Move segment ${index + 1} up`} disabled={index === 0} className={actionClass} onClick={() => move(segment.id, segments[index - 1].id)}><ChevronUp size={10} /></button>
            <button type="button" aria-label={`Move segment ${index + 1} down`} disabled={index === segments.length - 1} className={actionClass} onClick={() => move(segment.id, segments[index + 1].id)}><ChevronDown size={10} /></button>
            <button type="button" aria-label={`Remove segment ${index + 1}`} className={`${actionClass} hover:text-rose-500`} onClick={async () => {
              if (await confirm({ title: 'Remove segment?', message: `Remove "${segment.title || `Segment ${index + 1}`}" from this topic? Saving the Outline will sync this removal to its linked segment.`, confirmLabel: 'Remove segment', tone: 'rose' })) onChange(current => current.filter(item => item.id !== segment.id));
            }}><X size={10} /></button>
          </div>
        </div>
      ))}
      {createPortal(<AnimatePresence>
        {preview && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-sm" onClick={() => setPreviewId(null)}>
            <motion.div role="dialog" aria-modal="true" aria-label={preview.title || 'Segment content'} initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ type: 'spring', stiffness: 360, damping: 34 }} onClick={event => event.stopPropagation()} className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
              <div className="flex items-start gap-3 border-b border-slate-100 px-6 py-4">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
                <h2 className="min-w-0 flex-1 text-base font-extrabold leading-snug text-slate-900">{preview.title || 'Untitled segment'}</h2>
                {([{ key: 'content', label: 'Edit segment content', icon: Highlighter }, { key: 'comment', label: 'Edit segment comment', icon: MessageSquare }, { key: 'images', label: 'Manage segment images', icon: ImageIcon }] as const).map(action => <button key={action.key} type="button" aria-label={action.label} title={action.label} onClick={() => setPanel(current => current === action.key ? null : action.key)} className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${panel === action.key ? 'bg-blue-100 text-blue-600 ring-1 ring-blue-200' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'}`}><action.icon size={14} strokeWidth={2.5} /></button>)}
                <button type="button" aria-label="Close segment pane" onClick={() => setPreviewId(null)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={16} /></button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {panel && <div className="space-y-3 border-b border-blue-100 bg-blue-50/60 px-6 py-3">
                  <label className="block text-[11px] font-semibold text-blue-700">Title<input aria-label="Segment title" value={preview.title ?? ''} onChange={event => patch(preview.id, { title: event.target.value })} className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:ring-1 focus:ring-blue-300" /></label>
                  {panel !== 'images' ? <label className="block text-[11px] font-semibold text-blue-700">{panel === 'content' ? 'Source content' : 'Comment'}<AutoFitTextarea aria-label={panel === 'content' ? 'Segment source content' : 'Segment pane comment'} rows={panel === 'content' ? 1 : 3} value={preview[panel] ?? ''} onChange={event => patch(preview.id, { [panel]: event.target.value })} className="mt-1 min-h-24 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs leading-6 text-slate-800 outline-none focus:ring-1 focus:ring-blue-300" /></label> : (['content', 'question'] as const).map(category => <div key={category} className="space-y-2">
                    <p className="text-[11px] font-semibold text-blue-700">{category === 'content' ? 'Content images' : 'Question images'}</p>
                    {(preview.images?.[category] ?? []).map((url, index) => <div key={index} className="flex items-stretch gap-1.5">
                      <div className="min-w-0 flex-1 rounded-md border border-blue-200 bg-white px-3 py-2 text-xs text-slate-700">{url ? <a href={/^https?:\/\//i.test(url) ? url : undefined} target="_blank" rel="noreferrer" className="break-all hover:text-blue-700 hover:underline">{url}</a> : <span className="text-slate-400">Empty image reference</span>}</div>
                      <button type="button" aria-label={`Remove ${category} image ${index + 1}`} title="Remove image" disabled={uploading} onClick={async () => { if (await confirm({ title: 'Remove image reference?', message: 'Remove this reference? The uploaded file will not be deleted.', confirmLabel: 'Remove reference', tone: 'rose' })) editImages(preview.id, category, images => images.filter((_, position) => position !== index)); }} className="grid w-8 shrink-0 place-items-center rounded-md border border-rose-200 bg-rose-50 text-rose-500 hover:bg-rose-100 disabled:opacity-40"><X size={13} /></button>
                    </div>)}
                    <div className="flex items-stretch gap-1.5"><div className="min-w-0 flex-1 rounded-md border border-blue-200 bg-white px-3 py-2 text-xs text-slate-400">Upload an image…</div><label className={`inline-flex shrink-0 items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 ${uploading ? 'pointer-events-none opacity-50' : 'cursor-pointer'}`}>{uploading ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />} {uploading ? 'Uploading…' : 'Upload'}<input type="file" accept="image/*" multiple disabled={uploading} className="sr-only" aria-label={`Upload segment ${category} image`} onChange={async event => {
                      const files = Array.from(event.target.files ?? []); event.target.value = ''; if (!files.length) return;
                      const id = preview.id;
                      setUploading(true);
                      try {
                        for (const file of files) {
                          if (!file.type.startsWith('image/')) { toast.error('Choose an image file.'); continue; }
                          try { const url = await uploadToR2(file, 'Bibliography/images'); editImages(id, category, images => [...images, url]); } catch (error: any) { toast.error(error?.message ?? 'Image upload failed.'); }
                        }
                      } finally { setUploading(false); }
                    }} /></label></div>
                  </div>)}
                  <button type="button" onClick={() => setPanel(null)} className="text-xs font-semibold text-blue-600">Done</button>
                </div>}
                <div className="space-y-7 px-6 py-6 sm:px-8">
                  <section aria-label="Segment comment" className="rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3.5">
                    <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-600"><MessageSquare size={12} /> Comment</h3>
                    {preview.comment ? <p className="whitespace-pre-wrap break-words text-[13px] leading-6 text-blue-900">{preview.comment}</p> : <p className="text-xs italic text-blue-500">No comment yet. Use the comment button above to add one.</p>}
                  </section>
                  <section aria-label="Segment source content">
                    <h3 className="mb-4 border-b border-slate-100 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">Source content</h3>
                    {preview.content ? <div className="break-words text-[14px] leading-7 text-slate-700 [&_p]:mb-4 [&_p]:whitespace-pre-line [&_h1]:mb-4 [&_h1]:mt-6 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:leading-8 [&_h1]:text-slate-900 [&_h2]:mb-3 [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-slate-900 [&_h3]:mb-2 [&_h3]:mt-5 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-slate-900 [&_h4]:font-semibold [&_ul]:mb-4 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:mb-4 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1 [&_li>p]:mb-1 [&_strong]:font-semibold [&_strong]:text-slate-900 [&_blockquote]:my-4 [&_blockquote]:border-l-2 [&_blockquote]:border-blue-200 [&_blockquote]:pl-4 [&_blockquote]:text-slate-600 [&_a]:text-blue-700 [&_a]:underline [&_a]:underline-offset-2 [&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-slate-50 [&_pre]:p-4 [&_code]:text-xs [&_hr]:my-6 [&_hr]:border-slate-200 [&_img]:my-4 [&_img]:max-w-full [&_img]:rounded-lg [&>h1:first-child]:mt-0 [&>h2:first-child]:mt-0 [&>h3:first-child]:mt-0">
                      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ table: ({ node, ...props }) => <div className="my-4 overflow-x-auto rounded-lg border border-slate-200"><table className="w-full border-collapse text-left text-xs [&_th]:border-b [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:px-3 [&_th]:py-2 [&_th]:font-semibold [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-3 [&_td]:py-2" {...props} /></div> }}>{preview.content}</ReactMarkdown>
                    </div> : <p className="text-sm italic leading-6 text-slate-400">No source content yet. Use the content button above to add it.</p>}
                  </section>
                  {(preview.images?.content ?? []).filter(url => /^https?:\/\//i.test(url)).map((url, index) => <figure key={`${url}-${index}`} className="overflow-hidden rounded-xl border border-slate-100 bg-slate-50"><img src={url} alt={`Segment content image ${index + 1}`} className="h-auto w-full object-contain" /></figure>)}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>, document.body)}
    </div>
  );
}
