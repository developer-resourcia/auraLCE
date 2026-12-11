import React, { useEffect, useState } from 'react';
import { Copy, History, ListTree, Loader2, Lock, Plus, Save, Undo2, Unlock, X } from 'lucide-react';
import { toast } from 'sonner';
import { EngineDownloadButton } from './EngineDownloadButton';
import type { EngineExportData } from '../../../utils/engineExport';

export function MobileContextHeader({ title, icon, children, downloadData, hidden = false, autoHideLocked = false, onToggleAutoHideLock, onAutoHide, onNavigation, navigationOpen, onNewChat, extraAfterNewChat, copyText, onUndo, undoDisabled, onVersions, onSave, saveDisabled, saving, onClose }: {
  downloadData?: EngineExportData;
  children?: React.ReactNode;
  hidden?: boolean;
  autoHideLocked?: boolean;
  onToggleAutoHideLock?: () => void;
  onAutoHide?: () => void;
  title?: string;
  icon?: React.ReactNode;
  onNavigation?: () => void;
  navigationOpen?: boolean;
  onNewChat?: () => void;
  extraAfterNewChat?: React.ReactNode;
  copyText?: string | (() => string | undefined);
  onUndo?: () => void;
  undoDisabled?: boolean;
  onVersions?: () => void;
  onSave?: () => void;
  saveDisabled?: boolean;
  saving?: boolean;
  onClose?: () => void;
}) {
  const [downloadOpen, setDownloadOpen] = useState(false);
  useEffect(() => {
    if (hidden || autoHideLocked || downloadOpen || !onAutoHide) return;
    const mobile = window.matchMedia('(max-width: 767px)');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      if (mobile.matches) timer = setTimeout(onAutoHide, 8000);
    };
    schedule();
    mobile.addEventListener('change', schedule);
    return () => {
      clearTimeout(timer);
      mobile.removeEventListener('change', schedule);
    };
  }, [hidden, autoHideLocked, downloadOpen, onAutoHide]);
  const buttonClass = 'grid h-8 w-7 shrink-0 place-items-center rounded-md text-slate-300 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:opacity-35';
  if (hidden) return null;
  return <div className="h-[49px] shrink-0 md:hidden"><div aria-label="Mobile contextual header" className="flex min-w-0 shrink-0 items-center gap-1 border-b border-white/[0.06] px-2 py-2 md:hidden">
    {children ?? <>
    {onNavigation && <button type="button" aria-label="Open outline pane" title="Outline" aria-expanded={navigationOpen} onClick={onNavigation} className={buttonClass}><ListTree size={15} /></button>}
    {downloadData && <EngineDownloadButton data={downloadData} className={buttonClass} onOpenChange={setDownloadOpen} />}
    {onNewChat && <button type="button" aria-label="New chat" title="New chat" onClick={onNewChat} className={buttonClass}><Plus size={15} /></button>}
    {extraAfterNewChat}
    {!onNavigation && <>
      {icon && <span aria-hidden="true" className="mr-1 grid shrink-0 place-items-center text-cyan-400">{icon}</span>}
      {title && <p className="min-w-0 truncate text-sm font-semibold text-slate-200" title={title}>{title}</p>}
    </>}
    <div className="min-w-0 flex-1" />
    <button type="button" aria-label="Copy content" title="Copy" disabled={copyText === undefined} onClick={async () => {
      try {
        const text = typeof copyText === 'function' ? copyText() : copyText;
        await navigator.clipboard.writeText(text ?? '');
        toast.success('Content copied');
      } catch {
        toast.error('Could not copy content');
      }
    }} className={buttonClass}><Copy size={15} /></button>
    {onToggleAutoHideLock && <button type="button" aria-label={autoHideLocked ? 'Unlock contextual header auto-hide' : 'Lock contextual header open'} title={autoHideLocked ? 'Unlock — hide after 8 seconds' : 'Lock — keep header visible'} aria-pressed={autoHideLocked} onClick={onToggleAutoHideLock} className={`${buttonClass} ${autoHideLocked ? 'text-cyan-300 bg-cyan-500/10' : ''}`}>{autoHideLocked ? <Lock size={15} /> : <Unlock size={15} />}</button>}
    <button type="button" aria-label="Undo" title="Undo" onClick={onUndo} disabled={!onUndo || undoDisabled} className={buttonClass}><Undo2 size={15} /></button>
    <button type="button" aria-label="Version history" title="Version history" onClick={onVersions} disabled={!onVersions} className={buttonClass}><History size={15} /></button>
    <button type="button" aria-label="Save" title="Save" onClick={onSave} disabled={!onSave || saveDisabled || saving} className={buttonClass}>{saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}</button>
    <button type="button" aria-label="Close content" title="Close" onClick={onClose} disabled={!onClose} className={buttonClass}><X size={15} /></button>
    </>}
  </div></div>;
}
