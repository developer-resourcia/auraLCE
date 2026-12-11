import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Layers3, Plus, X, PanelLeft } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '../ui/sheet';
import { closeWorkspace, initialWorkspaces, restoreWorkspaces, workspaceTabLayout, WORKSPACES_KEY } from '../../../utils/engineWorkspaces';
import { purgeLegacyChatPersistence } from '../../../utils/engineChats';
import { createWorkspaceScrollPositions } from '../../../utils/engineScroll';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../ui/alert-dialog';

export const EngineWorkspaceTabs: React.FC<{ storageKey?: string; renderWorkspace: (id: string, name: string, active: boolean, toolbarHost: HTMLDivElement | null, onTitleChange: (id: string, title: string) => void, mobileToolbarHost: HTMLDivElement | null, mobileStageHost: HTMLDivElement | null, closeWorkspacePane: () => void, openWorkspacePane: () => void, workspacePaneOpen: boolean, workspacePaneTop: number) => React.ReactNode }> = ({ renderWorkspace,storageKey=WORKSPACES_KEY }) => {
  const [state, setState] = useState(() => {
    try { return restoreWorkspaces(localStorage.getItem(storageKey)); } catch { return initialWorkspaces(); }
  });
  const [closingId, setClosingId] = useState<string | null>(null);
  const onTitleChange = useCallback((id: string, title: string) => {
    setState(previous => previous.tabs.some(tab => tab.id === id && tab.name !== title) ? { ...previous, tabs: previous.tabs.map(tab => tab.id === id ? { ...tab, name: title } : tab) } : previous);
  }, []);
  const [toolbarHost, setToolbarHost] = useState<HTMLDivElement | null>(null);
  const [mobileToolbarHost, setMobileToolbarHost] = useState<HTMLDivElement | null>(null);
  const [mobileStageHost, setMobileStageHost] = useState<HTMLDivElement | null>(null);
  const [workspacePaneOpen, setWorkspacePaneOpen] = useState(false);
  useEffect(() => {
    const canvas = document.documentElement;
    const hadCanvasClass = canvas.classList.contains('engine-canvas');
    const existingTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const theme = existingTheme ?? document.createElement('meta');
    const previousTheme = theme.getAttribute('content');
    if (!existingTheme) {
      theme.name = 'theme-color';
      document.head.appendChild(theme);
    }
    canvas.classList.add('engine-canvas');
    theme.setAttribute('content', '#121214');
    return () => {
      if (!hadCanvasClass) canvas.classList.remove('engine-canvas');
      if (!existingTheme) theme.remove();
      else if (previousTheme === null) theme.removeAttribute('content');
      else theme.setAttribute('content', previousTheme);
    };
  }, []);
  const closeWorkspacePane = useCallback(() => setWorkspacePaneOpen(false), []);
  const mobileHeaderRef = useRef<HTMLDivElement>(null);
  const [workspacePaneTop, setWorkspacePaneTop] = useState(0);
  const [scrollPositions] = useState(createWorkspaceScrollPositions);
  const scrollWorkspace = useRef(state.activeId);
  const restoringScroll = useRef(false);
  useEffect(() => {
    const remember = () => {
      if (!restoringScroll.current && window.matchMedia('(max-width: 767px)').matches && document.documentElement.getAttribute('data-engine-chat-layout') !== 'contained') scrollPositions.remember(scrollWorkspace.current, window.scrollY);
    };
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, [scrollPositions]);
  useLayoutEffect(() => {
    scrollWorkspace.current = state.activeId;
    restoringScroll.current = true;
    const target = scrollPositions.read(state.activeId);
    const frame = requestAnimationFrame(() => {
      if (window.matchMedia('(max-width: 767px)').matches && document.documentElement.getAttribute('data-engine-chat-layout') !== 'contained') window.scrollTo({ top: target, behavior: 'instant' });
      restoringScroll.current = false;
    });
    return () => { cancelAnimationFrame(frame); restoringScroll.current = true; };
  }, [state.activeId, scrollPositions]);
  useEffect(() => {
    scrollPositions.retain(state.tabs.map(tab => tab.id));
    purgeLegacyChatPersistence(state.tabs.map(tab => tab.id));
  }, [state.tabs, scrollPositions]);
  useLayoutEffect(() => {
    if (!toolbarHost || !mobileHeaderRef.current) return;
    const canvas = document.documentElement;
    const titleHeight = canvas.style.getPropertyValue('--engine-title-height');
    const headerHeight = canvas.style.getPropertyValue('--engine-header-height');
    const measure = () => {
      const title = toolbarHost.getBoundingClientRect().height;
      const stages = mobileHeaderRef.current?.getBoundingClientRect().height ?? 0;
      canvas.style.setProperty('--engine-title-height', `${title}px`);
      canvas.style.setProperty('--engine-header-height', `${title + stages}px`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(toolbarHost);
    observer.observe(mobileHeaderRef.current);
    measure();
    return () => {
      observer.disconnect();
      if (titleHeight) canvas.style.setProperty('--engine-title-height', titleHeight); else canvas.style.removeProperty('--engine-title-height');
      if (headerHeight) canvas.style.setProperty('--engine-header-height', headerHeight); else canvas.style.removeProperty('--engine-header-height');
    };
  }, [toolbarHost]);
  const headerRef = useRef<HTMLDivElement>(null);
  const measurePaneTop = useCallback(() => {
    const desktopHeader = Array.from(document.querySelectorAll<HTMLElement>('[aria-label="Desktop chat header"], [aria-label="Desktop stage header"]')).find(header => header.getClientRects().length > 0);
    const header = window.matchMedia('(min-width: 768px)').matches ? desktopHeader ?? headerRef.current : mobileHeaderRef.current;
    return header?.getBoundingClientRect().top ?? 0;
  }, []);
  useLayoutEffect(() => {
    const syncPaneTop = () => {
      const next = measurePaneTop();
      setWorkspacePaneTop(previous => (previous === next ? previous : next));
    };
    const frame = requestAnimationFrame(syncPaneTop);
    const observer = new ResizeObserver(syncPaneTop);
    if (toolbarHost) observer.observe(toolbarHost);
    if (headerRef.current) observer.observe(headerRef.current);
    if (mobileHeaderRef.current) observer.observe(mobileHeaderRef.current);
    window.addEventListener('resize', syncPaneTop);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', syncPaneTop);
    };
  }, [measurePaneTop, toolbarHost, state.activeId]);
  const openWorkspacePane = useCallback(() => {
    setWorkspacePaneTop(measurePaneTop());
    setWorkspacePaneOpen(true);
  }, [measurePaneTop]);
  const [availableWidth, setAvailableWidth] = useState(0);
  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const measure = () => setAvailableWidth(Math.max(0, header.clientWidth - 16));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  const layout = workspaceTabLayout(availableWidth, state.tabs.length);
  useEffect(() => {
    const tab = document.getElementById(`workspace-tab-${state.activeId}`);
    if (tab?.getClientRects().length) tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [state.activeId]);
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
  }, [state,storageKey]);
  const add = () => {
    if (state.tabs.length >= 8 || (!layout.canAdd && !window.matchMedia('(max-width: 767px)').matches)) return;
    const id = crypto.randomUUID();
    setState(previous => ({ tabs: [...previous.tabs, { id, name: 'Workspace' }], activeId: id }));
    if (window.matchMedia('(max-width: 767px)').matches) {
      mobileToolbarHost?.scrollTo({ top: 0 });
      openWorkspacePane();
    }
  };
  return <div data-engine-shell className="fixed inset-0 z-50 flex min-w-0 flex-col overflow-hidden bg-[#121214] font-sans text-slate-300">
    <div ref={setToolbarHost} aria-label="Workspace header" className="flex min-h-12 shrink-0 items-center border-b border-white/[0.08] bg-[#18181b] px-3 py-2" />
    <Sheet open={workspacePaneOpen} onOpenChange={open => { if (open) setWorkspacePaneTop(measurePaneTop()); setWorkspacePaneOpen(open); }}>
    <div ref={mobileHeaderRef} aria-label="Mobile tab header" className="flex min-h-12 shrink-0 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#121214] px-3 py-2 md:hidden">
        <SheetTrigger asChild><button type="button" aria-label="Open workspace tabs" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/[0.06] text-cyan-300 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"><PanelLeft size={18} /></button></SheetTrigger>
        <SheetContent side="left" onPointerDownOutside={event => {
          const target = event.detail.originalEvent.target;
          if (target instanceof Node && mobileToolbarHost?.contains(target)) event.preventDefault();
        }} onFocusOutside={event => {
          const target = event.detail.originalEvent.target;
          if (target instanceof Node && mobileToolbarHost?.contains(target)) event.preventDefault();
        }} onCloseAutoFocus={event => { event.preventDefault(); const label = window.matchMedia('(min-width: 768px)').matches ? 'Open workspace pane' : 'Open workspace tabs'; document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)?.focus(); }} style={{ top: workspacePaneTop, height: `calc(100dvh - ${workspacePaneTop}px)` }} overlayStyle={{ top: workspacePaneTop }} className="z-[70] w-[min(320px,85vw)] gap-0 border-white/10 bg-[#18181b] text-slate-200">
          <SheetHeader className="shrink-0 border-b border-white/10 px-4 py-3">
            <SheetTitle className="flex items-center gap-2 text-sm text-slate-100">
              <Layers3 size={15} className="text-cyan-300" />
              Context Pane
            </SheetTitle>
            <SheetDescription className="sr-only">Choose subject context and switch workspaces.</SheetDescription>
          </SheetHeader>
          <div ref={setMobileToolbarHost} className="max-h-[65%] min-w-0 shrink-0 overflow-x-hidden overflow-y-auto border-b border-white/10 px-3 pb-4 pt-4 md:max-h-none md:min-h-0 md:flex-1 md:border-b-0" />
          <nav aria-label="Mobile workspace tabs" className="min-h-0 min-w-0 flex-1 space-y-2 overflow-x-hidden overflow-y-auto p-3 md:hidden">
            {state.tabs.map(tab => <div key={tab.id} className={`flex items-center rounded-lg border ${state.activeId === tab.id ? 'border-cyan-400/30 bg-cyan-400/10' : 'border-white/[0.06] bg-white/[0.02]'}`}>
              <button type="button" aria-pressed={state.activeId === tab.id} onClick={() => { setState(previous => ({ ...previous, activeId: tab.id })); setWorkspacePaneOpen(false); }} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-4 text-left text-sm font-medium"><Layers3 size={16} className="shrink-0 text-cyan-300" /><span className="truncate">{tab.name}</span></button>
              <button type="button" aria-label={`Close ${tab.name}`} disabled={state.tabs.length === 1} onClick={() => { setWorkspacePaneOpen(false); setClosingId(tab.id); }} className="mr-2 grid h-8 w-8 shrink-0 place-items-center rounded-md text-slate-400 hover:bg-white/10 disabled:invisible"><X size={15} /></button>
            </div>)}
          </nav>
          {state.tabs.length < 8 && <div className="border-t border-white/10 p-3 md:hidden"><button type="button" onClick={add} className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500/15 px-4 py-3 text-sm font-semibold text-cyan-200"><Plus size={16} />New workspace</button></div>}
        </SheetContent>
      <div ref={setMobileStageHost} className="scrollbar-none min-w-0 flex-1 touch-pan-x overflow-x-auto overflow-y-hidden overscroll-x-contain" />
    </div>
    <div ref={headerRef} className="hidden min-h-11 shrink-0 items-end border-b border-white/[0.08] px-2 pt-1.5 md:flex">
      <div role="tablist" aria-label="Engine workspaces" style={{ '--strip-width': `${layout.stripWidth}px` } as React.CSSProperties} className="scrollbar-none flex min-w-0 max-w-full flex-1 flex-nowrap items-end gap-1 overflow-x-auto md:w-[var(--strip-width)] md:flex-none md:flex-wrap md:overflow-hidden">
        {state.tabs.map((tab, index) => <div key={tab.id} style={{ '--tab-width': `${layout.tabWidth}px` } as React.CSSProperties} className={`group flex h-[37px] w-40 shrink-0 items-center rounded-t-lg border border-b-0 transition-[width,background-color] md:w-[var(--tab-width)] md:min-w-[120px] ${state.activeId === tab.id ? 'border-white/[0.1] bg-[#1b1b1d]' : 'border-transparent bg-white/[0.025] hover:bg-white/[0.055]'}`}>
          <button type="button" role="tab" id={`workspace-tab-${tab.id}`} aria-controls={`workspace-panel-${tab.id}`} aria-selected={state.activeId === tab.id} tabIndex={state.activeId === tab.id ? 0 : -1} title={tab.name} onClick={() => setState(previous => ({ ...previous, activeId: tab.id }))} onKeyDown={event => {
            const nextIndex = event.key === 'ArrowRight' ? (index + 1) % state.tabs.length : event.key === 'ArrowLeft' ? (index - 1 + state.tabs.length) % state.tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? state.tabs.length - 1 : -1;
            if (nextIndex < 0) return;
            event.preventDefault();
            const next = state.tabs[nextIndex];
            setState(previous => ({ ...previous, activeId: next.id }));
            document.getElementById(`workspace-tab-${next.id}`)?.focus();
          }} className="flex h-full min-w-0 flex-1 items-center gap-2 overflow-hidden px-2 text-left text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-400 md:px-3">
            <Layers3 size={13} className={`hidden shrink-0 md:block ${state.activeId === tab.id ? 'text-cyan-300' : 'text-slate-500'}`} />
            <span className={`truncate ${state.activeId === tab.id ? 'text-slate-100' : 'text-slate-400'}`}>{tab.name}</span>
          </button>
          <button type="button" aria-label={`Close ${tab.name}`} disabled={state.tabs.length === 1} onClick={() => setClosingId(tab.id)} className="mr-2 grid h-5 w-5 shrink-0 place-items-center rounded text-slate-500 hover:bg-white/10 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:invisible"><X size={12} /></button>
        </div>)}
      </div>
      {state.tabs.length < 8 && <button type="button" onClick={add} aria-label="New workspace" title="New workspace" className={`mb-1 ml-2 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${layout.canAdd ? '' : 'md:hidden'}`}><Plus size={17} /></button>}
    </div>
    </Sheet>
    {state.tabs.map(tab => <div key={tab.id} data-engine-flow role="tabpanel" id={`workspace-panel-${tab.id}`} aria-labelledby={`workspace-tab-${tab.id}`} hidden={tab.id !== state.activeId} className={`${tab.id === state.activeId ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col overflow-hidden`}>{renderWorkspace(tab.id, tab.name, tab.id === state.activeId, toolbarHost, onTitleChange, mobileToolbarHost, mobileStageHost, closeWorkspacePane, openWorkspacePane, workspacePaneOpen, workspacePaneTop)}</div>)}
    <AlertDialog open={!!closingId} onOpenChange={open => { if (!open) setClosingId(null); }}>
      <AlertDialogContent className="border-white/10 bg-[#202023] text-slate-100">
        <AlertDialogHeader><AlertDialogTitle>Close this workspace?</AlertDialogTitle><AlertDialogDescription className="text-slate-400">Unsaved edits, chat, and pending reviews in this workspace will be discarded. Saved course content will not be deleted.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel className="border-white/10 bg-transparent text-slate-300">Keep open</AlertDialogCancel><AlertDialogAction className="bg-red-600 text-white hover:bg-red-500" onClick={() => { if (closingId) setState(previous => closeWorkspace(previous, closingId)); setClosingId(null); }}>Close workspace</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>;
};
