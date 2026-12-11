export type EngineExportFormat = 'json' | 'pdf' | 'md';
export interface EngineExportData {
  title: string;
  value?: unknown;
  loadValue?: () => Promise<unknown>;
  markdown?: string;
  originalPdf?: { url: string } | { data: ArrayBuffer };
}

export function engineExportFormat(input: EngineExportData): EngineExportFormat {
  if (input.originalPdf) return 'pdf';
  if (input.markdown !== undefined) return 'md';
  return 'json';
}

export function engineExportFilename(title: string, format: EngineExportFormat): string {
  const name = title.replace(/\.(json|pdf|md)$/i, '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').trim().slice(0, 160) || 'Engine content';
  return `${name}.${format}`;
}

export function engineExportMarkdown(title: string, value: unknown): string {
  const lines = [`# ${title.replace(/[\r\n]+/g, ' ')}`, ''];
  const label = (key: string) => key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
  const render = (entry: unknown, depth: number) => {
    if (Array.isArray(entry)) {
      entry.forEach((item, index) => {
        if (item !== null && typeof item === 'object') {
          lines.push(`${'#'.repeat(Math.min(depth, 6))} Item ${index + 1}`, '');
          render(item, depth + 1);
        } else lines.push(`- ${String(item)}`);
      });
      lines.push('');
    } else if (entry !== null && typeof entry === 'object') {
      for (const [key, item] of Object.entries(entry)) {
        if (item !== null && typeof item === 'object') {
          lines.push(`${'#'.repeat(Math.min(depth, 6))} ${label(key)}`, '');
          render(item, depth + 1);
        } else lines.push(`**${label(key)}:** ${String(item)}`, '');
      }
    } else lines.push(String(entry), '');
  };
  render(value, 2);
  return lines.join('\n').trimEnd() + '\n';
}

export function saveEngineBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function downloadEngineContent(input: EngineExportData, format: EngineExportFormat): Promise<void> {
  const filename = engineExportFilename(input.title, format);
  if (format === 'pdf' && input.originalPdf) {
    let blob: Blob;
    if ('data' in input.originalPdf) blob = new Blob([input.originalPdf.data.slice(0)], { type: 'application/pdf' });
    else {
      const response = await fetch(input.originalPdf.url);
      if (!response.ok) throw new Error('Could not download the source PDF.');
      blob = await response.blob();
    }
    saveEngineBlob(blob, filename);
    return;
  }
  const value = input.loadValue ? await input.loadValue() : input.value;
  if (value === undefined) throw new Error('No content is available to download.');
  if (format === 'json') {
    saveEngineBlob(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json;charset=utf-8' }), filename);
    return;
  }
  const markdown = input.markdown ?? (typeof value === 'string' ? value : engineExportMarkdown(input.title, value));
  if (format === 'md') {
    saveEngineBlob(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }), filename);
    return;
  }
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  pdf.setProperties({ title: input.title });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  let position = 18;
  const lines: string[] = pdf.splitTextToSize(markdown, 174);
  for (const line of lines) {
    if (position > 277) { pdf.addPage(); position = 18; }
    pdf.text(line, 18, position);
    position += 5;
  }
  saveEngineBlob(pdf.output('blob'), filename);
}
