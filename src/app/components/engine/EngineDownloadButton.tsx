import React, { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { downloadEngineContent, engineExportFormat, type EngineExportData } from '../../../utils/engineExport';

export function EngineDownloadButton({ data, className, onOpenChange }: { data?: EngineExportData; className?: string; onOpenChange?: (open: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const download = async () => {
    if (!data || busy) return;
    const format = engineExportFormat(data);
    setBusy(true);
    onOpenChange?.(true);
    try {
      await downloadEngineContent(data, format);
      toast.success(`${format.toUpperCase()} download ready`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not download content.');
    } finally {
      setBusy(false);
      onOpenChange?.(false);
    }
  };
  const label = data ? `Download ${engineExportFormat(data).toUpperCase()}` : 'Download content';
  return <button type="button" onClick={() => void download()} aria-label={label} title={label} disabled={!data || busy} className={className ?? 'grid h-7 w-7 shrink-0 place-items-center rounded-md text-slate-400 hover:bg-white/[0.06] hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:opacity-35'}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}</button>;
}
