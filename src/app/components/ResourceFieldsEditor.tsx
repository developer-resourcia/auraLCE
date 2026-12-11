import React, { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import { ContentJson, contentCollapsiblePaths } from './engine/contentJson';
import { FoldMenu, JsonViewCtx, setAtPath, spliceAtPath, stepwiseChoices, type JsonPath } from './engine/jsonView';
import { resourceEntryForInsert, resourceFormat, spliceResourceOptions, toDraftResource, toStrictResource } from '../../utils/resourceSchema';

const BASE: JsonPath = [0, 'chapters', 0, 'resources', 0, 'content'];

export const ResourceFieldsEditor: React.FC<{
  content: unknown;
  title: string;
  onClose: () => void;
  onApply: (content: Record<string, any>) => void;
}> = ({ content, title, onClose, onApply }) => {
  const [initial] = useState(() => {
    try { return { value: toDraftResource(content), error: '' }; }
    catch (error) { return { value: content, error: error instanceof Error ? error.message : String(error) }; }
  });
  const [draft, setDraft] = useState<any>(initial.value);
  const [error, setError] = useState(initial.error);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const wrapper = useMemo(() => [{ chapters: [{ resources: [{ content: draft }] }] }], [draft]);
  const format = resourceFormat(draft);
  const update = (path: JsonPath, raw: string) => {
    setDraft(previous => {
      try {
        const next = toDraftResource(setAtPath(previous, path.slice(BASE.length), raw));
        setError('');
        return next;
      } catch (issue) { setError(issue instanceof Error ? issue.message : String(issue)); return previous; }
    });
  };
  const splice = (path: JsonPath, index: number, supplied?: any) => {
    setDraft(previous => {
      try {
        const relative = path.slice(BASE.length);
        const next = spliceResourceOptions(previous, relative, index, supplied) ?? spliceAtPath(previous, relative, index, resourceEntryForInsert(previous, relative, supplied));
        setError('');
        return toDraftResource(next);
      } catch (issue) { setError(issue instanceof Error ? issue.message : String(issue)); return previous; }
    });
  };
  const apply = () => {
    try { onApply(toStrictResource(draft)); }
    catch (issue) { setError(issue instanceof Error ? issue.message : String(issue)); }
  };

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="z-[100] flex h-[90dvh] w-[95vw] flex-col gap-0 overflow-hidden border-white/10 bg-[#161618] p-0 text-slate-100 sm:max-w-6xl">
        <div className="border-b border-white/10 px-5 py-4 pr-12">
          <DialogTitle className="text-base font-semibold">{title || 'Resource'} · Fields</DialogTitle>
          <DialogDescription className="mt-1 text-xs text-slate-400">
            {format === 'stepwise' ? 'StepWise · image, text and equation steps' : format === 'concept-mapping' ? 'Concept Mapping' : 'Legacy'} · Same schema fields as Engine. Apply updates the draft; Save Resources persists it.
          </DialogDescription>
        </div>
        <div className="flex items-center gap-2 border-b border-white/5 px-5 py-2">
          <FoldMenu paths={contentCollapsiblePaths(draft, BASE)} collapsed={collapsed} setCollapsed={setCollapsed} className="flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-400 hover:bg-white/5 hover:text-white" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <JsonViewCtx.Provider value={{
            collapsed,
            toggle: key => setCollapsed(previous => { const next = new Set(previous); if (next.has(key)) next.delete(key); else next.add(key); return next; }),
            editable: () => !initial.error,
            choices: path => stepwiseChoices(wrapper, path),
          }}>
            <ContentJson value={draft} path={BASE} onEdit={update} onSplice={splice} />
          </JsonViewCtx.Provider>
        </div>
        <div className="border-t border-white/10 px-5 py-3">
          {error && <p role="alert" className="mb-3 text-sm text-rose-300">{error}</p>}
          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-lg px-3 py-2 text-sm text-slate-400 hover:bg-white/5 hover:text-white">Cancel</button>
            <button type="button" onClick={apply} disabled={!!initial.error} className="flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"><Check size={15} /> Apply to draft</button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
