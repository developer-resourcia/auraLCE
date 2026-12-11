import type { PdfSource } from '../app/components/PdfViewer';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export async function readEngineSourcePdf(source: PdfSource): Promise<{ page: number; text: string }[]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument('url' in source ? { url: source.url } : { data: source.data.slice(0) });
  try {
    const pdf = await task.promise;
    const pages: { page: number; text: string }[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('').trim();
      pages.push({ page: pageNumber, text });
      page.cleanup();
    }
    if (!pages.some(page => page.text)) throw new Error('This PDF has no selectable text. Download the original PDF instead.');
    return pages;
  } finally {
    await task.destroy();
  }
}
