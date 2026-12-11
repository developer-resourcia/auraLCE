import React, { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Loader2, Minus, Plus } from 'lucide-react';
import { createPdfLoadingSession } from '../../utils/pdfLoadingSession';

/**
 * Canvas-based PDF viewer (pdf.js).
 *
 * We don't use <iframe src=pdf>: the browser's built-in PDF viewer is blocked inside
 * sandboxed frames (the Figma Make preview), so the pane rendered blank or downloaded.
 * pdf.js draws pages to <canvas> and works everywhere. Pages render lazily on scroll.
 */
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const PdfPage: React.FC<{ doc: pdfjs.PDFDocumentProxy; num: number; width: number; zoom: number; root: HTMLElement | null }> = ({
  doc, num, width, zoom, root,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [ratio, setRatio] = useState(1.414);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVisible(true), { root, rootMargin: '800px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [root]);

  useEffect(() => {
    if (!visible || !width) return;
    let task: pdfjs.RenderTask | null = null;
    let cancelled = false;
    // getPage rejects (or throws) once the document is destroyed mid-switch — ignore that.
    Promise.resolve().then(() => cancelled ? null : doc.getPage(num)).then((page) => {
      if (cancelled || !page || !canvasRef.current) return;
      const base = page.getViewport({ scale: 1 });
      setRatio(base.height / base.width);
      const cssW = width * zoom;
      const dpr = window.devicePixelRatio || 1;
      const vp = page.getViewport({ scale: (cssW / base.width) * dpr });
      const canvas = canvasRef.current;
      canvas.width = vp.width;
      canvas.height = vp.height;
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${vp.height / dpr}px`;
      task = page.render({ canvasContext: canvas.getContext('2d')!, viewport: vp });
      task.promise.catch(() => {});
    }).catch(() => {});
    return () => { cancelled = true; task?.cancel(); };
  }, [visible, doc, num, width, zoom]);

  return (
    <div
      ref={wrapRef}
      data-page={num}
      className="mx-auto bg-white shadow-[0_4px_24px_rgba(0,0,0,0.45)]"
      style={{ width: width * zoom, minHeight: width * zoom * ratio }}
    >
      <canvas ref={canvasRef} className="block" />
    </div>
  );
};

// `url` streams via HTTP range requests (R2 supports them once CORS exposes
// Accept-Ranges / Content-Range); pdf.js falls back to a full fetch if not. `data` is for
// sources with no public URL (legacy Supabase bucket paths).
export type PdfSource = { url: string } | { data: ArrayBuffer };

export const PdfViewer: React.FC<{ source: PdfSource | null | undefined }> = ({ source }) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(1);
  const sourceUrl = source && 'url' in source ? source.url : undefined;
  const sourceData = source && 'data' in source ? source.data : undefined;

  useEffect(() => {
    setDoc(null);
    setError(null);
    setPage(1);
    if (sourceUrl === undefined && sourceData === undefined) return;
    const task = pdfjs.getDocument(
      sourceUrl !== undefined
        ? { url: sourceUrl, disableAutoFetch: true, rangeChunkSize: 256 * 1024 }
        : { data: sourceData!.slice(0) },
    );
    const dispose = createPdfLoadingSession(
      task,
      setDoc,
      error => setError(error instanceof Error ? error.message : 'Could not read this PDF.'),
    );
    return () => {
      void dispose();
    };
  }, [sourceUrl, sourceData]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.min(el.clientWidth - 48, 900)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const mid = el.getBoundingClientRect().top + el.clientHeight / 3;
    for (const p of Array.from(el.querySelectorAll<HTMLElement>('[data-page]'))) {
      if (p.getBoundingClientRect().bottom > mid) { setPage(Number(p.dataset.page)); break; }
    }
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-[#2a2a2e]">
      <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-auto">
        {error ? (
          <p className="py-20 text-center text-sm text-red-400">{error}</p>
        ) : !doc || !width ? (
          <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-400">
            <Loader2 size={16} className="animate-spin text-cyan-400" /> Rendering PDF…
          </div>
        ) : (
          <div className="space-y-4 px-6 py-6 pb-20">
            {Array.from({ length: doc.numPages }, (_, i) => (
              <PdfPage key={i} doc={doc} num={i + 1} width={width} zoom={zoom} root={scrollRef.current} />
            ))}
          </div>
        )}
      </div>
      {doc && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
          <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#1b1b1d]/95 p-1 shadow-xl backdrop-blur">
            <button onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))} className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-white/[0.08] hover:text-white" aria-label="Zoom out">
              <Minus size={14} />
            </button>
            <button onClick={() => setZoom(1)} className="px-1.5 text-xs font-semibold tabular-nums text-slate-300">{Math.round(zoom * 100)}%</button>
            <button onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))} className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-white/[0.08] hover:text-white" aria-label="Zoom in">
              <Plus size={14} />
            </button>
            <span className="border-l border-white/[0.08] px-3 text-xs font-semibold tabular-nums text-slate-300">
              {page} <span className="text-slate-600">/ {doc.numPages}</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
