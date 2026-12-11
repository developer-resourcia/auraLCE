import { fetchBibMarkdown } from './bibliographyMarkdown';
import { supabase } from './supabase/client';
import {
  inferAttachmentInterpretation,
  formatAttachmentControlHeader,
  type AttachmentRole,
  type AttachmentSourceRelationship,
  type AttachmentReuseScope,
} from './engineAttachmentInterpretation';

export const MAX_CHAT_ATTACHMENTS = 5;
export const MAX_CHARS_PER_ATTACHMENT = 20000;
export const MAX_TOTAL_ATTACHMENT_CHARS = 60000;
export const MAX_OUTLINE_SYLLABUS_CHARS = 55000;
export const MAX_OUTLINE_TOTAL_ATTACHMENT_CHARS = 90000;
export const MAX_IMAGE_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_DOCUMENT_ATTACHMENT_BYTES = 25 * 1024 * 1024;
export const SUPPORTED_CHAT_FILE_ACCEPT = '.pdf,.docx,.txt,.md,.json,.csv,.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp';
export const SUPPORTED_CHAT_IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);
export const SUPPORTED_CHAT_EXTENSIONS = new Set(['pdf', 'docx', 'txt', 'md', 'json', 'csv', 'png', 'jpg', 'jpeg', 'webp']);

export interface EngineChatAttachmentMeta {
  id: string;
  name: string;
  ext: string;
  kind: 'upload' | 'source';
  size?: number;
  sourceFileId?: string;
  charCount?: number;
  url?: string;
  mimeType?: string;
  createdAt?: string;
  role?: AttachmentRole;
  sourceRelationship?: AttachmentSourceRelationship;
  reuseScope?: AttachmentReuseScope;
}

export interface EngineChatAttachmentItem extends EngineChatAttachmentMeta {
  status: 'reading' | 'ready' | 'error';
  content?: string;
  imageDataBase64?: string;
  previewUrl?: string;
  errorMessage?: string;
}

export interface EngineFileRow {
  id: string;
  user_id: string;
  name: string;
  ext: string;
  mime_type: string;
  size_bytes: number | null;
  char_count: number | null;
  storage_url: string;
  created_at: string;
  updated_at: string;
}

export interface EngineUserUploadedFile {
  id: string;
  name: string;
  ext: string;
  url: string;
  size?: number;
  charCount?: number;
  mimeType?: string;
  createdAt: string;
}

export interface EngineChatAttachmentContextItem {
  name: string;
  kind: 'upload' | 'source';
  ext: string;
  charCount: number;
  truncated: boolean;
  excerpt: string;
  url?: string;
  mimeType?: string;
  isImage?: boolean;
  imageDataBase64?: string;
  role?: AttachmentRole;
  sourceRelationship?: AttachmentSourceRelationship;
  reuseScope?: AttachmentReuseScope;
  controlHeader?: string;
}

export function buildUserR2ChatFolder(userId: string): string {
  const safeId = String(userId || 'anonymous').replace(/[^a-zA-Z0-9_-]/g, '');
  return `Engine/ChatFiles/${safeId || 'anonymous'}`;
}

export function fromEngineFileRow(row: Partial<EngineFileRow> | null | undefined): EngineUserUploadedFile | null {
  if (!row || typeof row !== 'object') return null;
  const url = typeof row.storage_url === 'string' ? row.storage_url.trim() : '';
  if (!/^https?:\/\//i.test(url)) return null;
  const name = typeof row.name === 'string' && row.name.trim() ? row.name.trim() : 'Uploaded file';
  const ext = (
    typeof row.ext === 'string' && row.ext.trim()
      ? row.ext.trim()
      : getFileExtension(name) || getFileExtension(url) || 'file'
  ).toLowerCase();
  const createdAt =
    (typeof row.created_at === 'string' && row.created_at) ||
    (typeof row.updated_at === 'string' && row.updated_at) ||
    new Date(0).toISOString();
  return {
    id: typeof row.id === 'string' && row.id ? row.id : `file-${url}`,
    name,
    ext,
    url,
    ...(typeof row.size_bytes === 'number' && Number.isFinite(row.size_bytes) ? { size: row.size_bytes } : {}),
    ...(typeof row.char_count === 'number' && Number.isFinite(row.char_count) ? { charCount: row.char_count } : {}),
    ...(typeof row.mime_type === 'string' && row.mime_type ? { mimeType: row.mime_type } : {}),
    createdAt,
  };
}

export function toEngineFileInsert(
  userId: string,
  file: EngineUserUploadedFile,
): Omit<EngineFileRow, 'updated_at'> {
  return {
    id: file.id,
    user_id: userId,
    name: file.name,
    ext: (file.ext || getFileExtension(file.name) || 'file').toLowerCase(),
    mime_type: file.mimeType || 'application/octet-stream',
    size_bytes: typeof file.size === 'number' && Number.isFinite(file.size) ? file.size : null,
    char_count: typeof file.charCount === 'number' && Number.isFinite(file.charCount) ? file.charCount : null,
    storage_url: file.url,
    created_at: file.createdAt || new Date().toISOString(),
  };
}

export function normalizeEngineFilesList(
  rows: readonly Partial<EngineFileRow>[],
): EngineUserUploadedFile[] {
  if (!Array.isArray(rows)) return [];
  const byUrl = new Map<string, EngineUserUploadedFile>();
  for (const row of rows) {
    const mapped = fromEngineFileRow(row);
    if (!mapped) continue;
    const existing = byUrl.get(mapped.url);
    if (!existing || mapped.createdAt >= existing.createdAt) {
      byUrl.set(mapped.url, mapped);
    }
  }
  return Array.from(byUrl.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getFileExtension(filename: string): string {
  const clean = String(filename || '').trim();
  const dot = clean.lastIndexOf('.');
  if (dot < 0 || dot === clean.length - 1) return '';
  return clean.slice(dot + 1).toLowerCase();
}

const UPPERCASE_FILE_ACRONYMS = new Set([
  'AI',
  'API',
  'CSV',
  'CSS',
  'DB',
  'DOC',
  'DOCX',
  'HTML',
  'HTTP',
  'HTTPS',
  'ICT',
  'ID',
  'II',
  'III',
  'IV',
  'IX',
  'JSON',
  'LCE',
  'LLM',
  'MCQ',
  'MD',
  'PDF',
  'QA',
  'R2',
  'RLS',
  'SDK',
  'SQL',
  'STEM',
  'SVG',
  'TXT',
  'UI',
  'URL',
  'UUID',
  'UX',
  'VI',
  'VII',
  'VIII',
  'XML',
]);

/**
 * Enterprise-grade filename humanizer for uploaded/attached files:
 * - Normalizes Unicode (NFC), strips directory prefixes and trailing file extensions
 * - Splits underscores, hyphens/dashes, dots, slashes, camelCase, PascalCase, and alpha-digit boundaries into space-separated words
 * - Capitalizes every word (Title Case) while preserving standard technical/curriculum acronyms
 */
export function formatUploadedFileName(rawName: string): string {
  const normalized = String(rawName ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .trim();
  if (!normalized) return 'Uploaded File';

  const baseName = normalized.split(/[\\/]/).pop()?.trim() || normalized;
  const withoutExt = baseName.replace(/^(.+?)\.[a-zA-Z0-9]{1,6}$/, '$1');

  const spaced = withoutExt
    .replace(/[_\-–—./+]+/g, ' ')
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-zA-Z])(\d)/g, (match, letter: string, digit: string, offset: number, full: string) => {
      const prevChar = offset > 0 ? full[offset - 1] : ' ';
      const isTokenStart = !/[a-zA-Z0-9]/.test(prevChar);
      if (isTokenStart && /^[vVrRhH]$/.test(letter)) {
        return `${letter}${digit}`;
      }
      return `${letter} ${digit}`;
    })
    .replace(/(\d)([a-zA-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

  if (!spaced) return baseName;

  return spaced
    .split(' ')
    .filter(Boolean)
    .map((word) => {
      const cleanWord = word.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '');
      const upper = cleanWord.toUpperCase();
      if (UPPERCASE_FILE_ACRONYMS.has(upper)) {
        return word.replace(cleanWord, upper);
      }
      if (/^[vV]\d+$/.test(cleanWord)) {
        return word.replace(cleanWord, upper);
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

export function isSupportedChatFile(filename: string): boolean {
  return SUPPORTED_CHAT_EXTENSIONS.has(getFileExtension(filename));
}

export function isImageChatFile(filenameOrExt: string, mimeType?: string): boolean {
  const clean = String(filenameOrExt || '').trim().toLowerCase();
  const ext = clean.includes('.') ? getFileExtension(clean) : clean;
  if (SUPPORTED_CHAT_IMAGE_EXTENSIONS.has(ext)) return true;
  const mime = String(mimeType || '').trim().toLowerCase();
  return mime === 'image/png' || mime === 'image/jpeg' || mime === 'image/jpg' || mime === 'image/webp';
}

export function normalizeImageMimeType(extOrFilename: string, mimeType?: string): string {
  const mime = String(mimeType || '').trim().toLowerCase();
  if (mime === 'image/png' || mime === 'image/webp' || mime === 'image/jpeg') return mime;
  if (mime === 'image/jpg') return 'image/jpeg';
  const clean = String(extOrFilename || '').trim().toLowerCase();
  const ext = clean.includes('.') ? getFileExtension(clean) : clean;
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return 'image/jpeg';
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function formatAttachmentSize(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function toAttachmentMeta(item: EngineChatAttachmentMeta | EngineChatAttachmentItem): EngineChatAttachmentMeta {
  return {
    id: item.id,
    name: item.name,
    ext: item.ext,
    kind: item.kind,
    ...(typeof item.size === 'number' ? { size: item.size } : {}),
    ...(typeof item.sourceFileId === 'string' && item.sourceFileId ? { sourceFileId: item.sourceFileId } : {}),
    ...(typeof item.charCount === 'number' ? { charCount: item.charCount } : {}),
    ...(typeof item.url === 'string' && item.url ? { url: item.url } : {}),
    ...(typeof item.mimeType === 'string' && item.mimeType ? { mimeType: item.mimeType } : {}),
    ...(typeof item.createdAt === 'string' && item.createdAt ? { createdAt: item.createdAt } : {}),
    ...(item.role ? { role: item.role } : {}),
    ...(item.sourceRelationship ? { sourceRelationship: item.sourceRelationship } : {}),
    ...(item.reuseScope ? { reuseScope: item.reuseScope } : {}),
  };
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)));
}

export function extractTextFromDocxXml(xml: string): string {
  const withoutFallback = xml.replace(/<mc:Fallback\b[^>]*>[\s\S]*?<\/mc:Fallback>/gi, '');
  const withBreaks = withoutFallback
    .replace(/<\/w:p>/gi, '\n')
    .replace(/<\/w:tr>/gi, '\n')
    .replace(/<\/w:tc>/gi, '\t')
    .replace(/<w:br\b[^>]*\/?>/gi, '\n')
    .replace(/<w:cr\b[^>]*\/?>/gi, '\n')
    .replace(/<w:tab\b[^>]*\/?>/gi, '\t');
  const stripped = withBreaks.replace(/<[^>]+>/g, '');
  return decodeXmlEntities(stripped)
    .replace(/^\uFEFF/, '')
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DOCX decompression is not supported in this browser.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  await writer.write(compressed);
  await writer.close();
  const res = new Response(ds.readable);
  const ab = await res.arrayBuffer();
  return new Uint8Array(ab);
}

/**
 * Extracts `word/document.xml` from a `.docx` ZIP buffer in pure TypeScript
 * (using the ZIP Central Directory with fallback to Local File Headers).
 */
export async function extractTextFromDocxBuffer(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const decoder = new TextDecoder('utf-8');

  // 1. Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  const minEocdSearch = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minEocdSearch; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  let targetCompression = -1;
  let targetCompressedBytes: Uint8Array | null = null;

  if (eocdOffset >= 0) {
    const cdEntries = view.getUint16(eocdOffset + 10, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);
    let ptr = cdOffset;
    for (let e = 0; e < cdEntries && ptr + 46 <= bytes.length; e++) {
      if (view.getUint32(ptr, true) !== 0x02014b50) break;
      const compressionMethod = view.getUint16(ptr + 10, true);
      const compressedSize = view.getUint32(ptr + 20, true);
      const nameLen = view.getUint16(ptr + 28, true);
      const extraLen = view.getUint16(ptr + 30, true);
      const commentLen = view.getUint16(ptr + 32, true);
      const localHeaderOffset = view.getUint32(ptr + 42, true);
      const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
      ptr += 46 + nameLen + extraLen + commentLen;

      if (name === 'word/document.xml' && localHeaderOffset + 30 <= bytes.length) {
        if (view.getUint32(localHeaderOffset, true) === 0x04034b50) {
          const localNameLen = view.getUint16(localHeaderOffset + 26, true);
          const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
          const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
          if (dataStart + compressedSize <= bytes.length) {
            targetCompression = compressionMethod;
            targetCompressedBytes = bytes.subarray(dataStart, dataStart + compressedSize);
            break;
          }
        }
      }
    }
  }

  // Fallback: scan Local File Headers directly if EOCD wasn't used
  if (!targetCompressedBytes) {
    let offset = 0;
    while (offset + 30 <= bytes.length) {
      if (view.getUint32(offset, true) !== 0x04034b50) break;
      const compressionMethod = view.getUint16(offset + 8, true);
      const compressedSize = view.getUint32(offset + 18, true);
      const nameLen = view.getUint16(offset + 26, true);
      const extraLen = view.getUint16(offset + 28, true);
      const name = decoder.decode(bytes.subarray(offset + 30, offset + 30 + nameLen));
      const dataStart = offset + 30 + nameLen + extraLen;
      if (name === 'word/document.xml' && compressedSize > 0 && dataStart + compressedSize <= bytes.length) {
        targetCompression = compressionMethod;
        targetCompressedBytes = bytes.subarray(dataStart, dataStart + compressedSize);
        break;
      }
      if (compressedSize === 0) break;
      offset = dataStart + compressedSize;
    }
  }

  if (!targetCompressedBytes) {
    throw new Error('Could not read word/document.xml from this DOCX file.');
  }

  let xmlBytes: Uint8Array;
  if (targetCompression === 0) {
    xmlBytes = targetCompressedBytes;
  } else if (targetCompression === 8) {
    xmlBytes = await inflateRawBytes(targetCompressedBytes);
  } else {
    throw new Error(`Unsupported DOCX compression method (${targetCompression}).`);
  }

  const xmlText = decoder.decode(xmlBytes);
  const text = extractTextFromDocxXml(xmlText);
  if (!text) {
    throw new Error('This DOCX document appears to be empty.');
  }
  return text;
}

export async function extractTextFromPdfBuffer(buffer: ArrayBuffer): Promise<string> {
  const { readEngineSourcePdf } = await import('./engineSourceExport');
  const pages = await readEngineSourcePdf({ data: new Uint8Array(buffer) });
  const chunks: string[] = [];
  let totalLen = 0;
  for (const page of pages) {
    const pageText = String(page.text || '').trim();
    if (pageText) {
      const block = `[Page ${page.page}]\n${pageText}`;
      chunks.push(block);
      totalLen += block.length + 2;
      if (totalLen >= MAX_CHARS_PER_ATTACHMENT * 1.2) break;
    }
  }
  const combined = chunks.join('\n\n').trim();
  if (!combined) {
    throw new Error('This PDF has no selectable text (scanned/image-only PDF).');
  }
  return combined;
}

export interface ExtractedAttachmentResult {
  content: string;
  charCount: number;
  imageDataBase64?: string;
  mimeType?: string;
  previewUrl?: string;
}

const CURRICULUM_HEADING_LINE_RE =
  /^(?:#{1,4}\s+.+|(?:strand|sub-?strand|theme|thème|domain|domaine|module|unit|unité|section|part|partie|volet|axe|chapter|chapitre|term|trimestre)\s*(?:[0-9ivx]+(?:\.[0-9]+)*)?\s*[:.\-–—]\s*\S.+|(?:content\s+standard|compétence|learning\s+area)\s*[:.\-–—]?\s*[A-Z0-9].*|[0-9]{1,2}(?:\.[0-9]{1,2})?\s+[A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ0-9\s,'’&()/-]{4,90})$/i;

/**
 * Scans an entire uploaded document (before character slicing) for macro/meso curriculum
 * headings (Strands, Sub-strands, Themes, Units, Modules, Sections, Content Standards) and
 * prepends a compact end-to-end structural index so later Strands (3, 4, 5+) are never hidden
 * past truncation boundaries.
 */
export function prependCurriculumStructureIndex(rawText: string, fileName?: string): string {
  const text = String(rawText ?? '');
  if (text.length <= 4000) return text;
  const lines = text.split('\n');
  const seenNormalized = new Set<string>();
  const indexLines: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.replace(/\s+/g, ' ').trim();
    if (trimmed.length < 5 || trimmed.length > 140) continue;
    if (/^(?:page|p\.)\s*\d+/i.test(trimmed)) continue;
    if (!CURRICULUM_HEADING_LINE_RE.test(trimmed)) continue;
    const cleanHeading = trimmed.replace(/^#{1,6}\s+/, '').trim();
    const normKey = cleanHeading.toLowerCase().replace(/[^a-z0-9à-öø-ÿœ]+/g, ' ').trim();
    if (!normKey || seenNormalized.has(normKey)) continue;
    seenNormalized.add(normKey);
    const isSubLevel =
      /^(?:sub-?strand|content\s+standard|section|[0-9]{1,2}\.[0-9]{1,2}\b|#{3,4}\s)/i.test(trimmed);
    indexLines.push(`${isSubLevel ? '  - ' : '- '}${cleanHeading}`);
    if (indexLines.length >= 120) break;
  }

  if (indexLines.length < 2) return text;
  const headerTitle = fileName ? formatUploadedFileName(fileName) : 'Uploaded Curriculum Document';
  const indexBlock = [
    `# ${headerTitle} — Complete End-to-End Structural Index (All Strands, Sub-Strands, Themes, Units & Sections Across Full Document)`,
    ...indexLines,
    '',
  ].join('\n');
  return `${indexBlock}\n${text}`;
}

export async function extractTextFromUploadedFile(
  file: File,
): Promise<ExtractedAttachmentResult> {
  const ext = getFileExtension(file.name);
  if (!SUPPORTED_CHAT_EXTENSIONS.has(ext) && !isImageChatFile(file.name, file.type)) {
    throw new Error(`Unsupported file type ".${ext || 'unknown'}". Allowed: PDF, DOCX, TXT, MD, JSON, CSV, PNG, JPG, WEBP.`);
  }

  if (isImageChatFile(file.name, file.type)) {
    if (file.size > MAX_IMAGE_ATTACHMENT_BYTES) {
      throw new Error(`Image "${file.name}" exceeds the 10 MB limit.`);
    }
    const buffer = await file.arrayBuffer();
    if (!buffer.byteLength) {
      throw new Error(`Image "${file.name}" is empty.`);
    }
    const mimeType = normalizeImageMimeType(ext || file.name, file.type);
    const imageDataBase64 = arrayBufferToBase64(buffer);
    const displayTitle = formatUploadedFileName(file.name);
    const content = `[Attached Image: ${displayTitle} (${(ext || 'image').toUpperCase()}) — visual content provided via multimodal input]`;
    return {
      content,
      charCount: 0,
      imageDataBase64,
      mimeType,
      previewUrl: `data:${mimeType};base64,${imageDataBase64}`,
    };
  }

  if (file.size > MAX_DOCUMENT_ATTACHMENT_BYTES) {
    throw new Error(`File "${file.name}" exceeds the 25 MB document size limit.`);
  }

  let rawText = '';
  if (ext === 'txt' || ext === 'md' || ext === 'csv' || ext === 'json') {
    rawText = (await file.text())
      .replace(/^\uFEFF/, '')
      .replace(/\u0000/g, '')
      .replace(/\r\n/g, '\n')
      .trim();
    if (ext === 'json' && rawText) {
      try {
        const parsed = JSON.parse(rawText);
        rawText = JSON.stringify(parsed, null, 2);
      } catch {
        // Keep raw JSON text if not strictly valid JSON
      }
    }
  } else if (ext === 'docx') {
    const buffer = await file.arrayBuffer();
    rawText = await extractTextFromDocxBuffer(buffer);
  } else if (ext === 'pdf') {
    const buffer = await file.arrayBuffer();
    rawText = (await extractTextFromPdfBuffer(buffer)).replace(/\u0000/g, '');
  }

  if (!rawText) {
    throw new Error(`"${file.name}" contains no readable text.`);
  }

  const charCount = rawText.length;
  const indexedText = prependCurriculumStructureIndex(rawText, file.name);
  const content = indexedText.slice(0, MAX_OUTLINE_SYLLABUS_CHARS);
  return { content, charCount };
}

export interface SubjectSourceAttachmentInput {
  id: string;
  title: string | null;
  file_storage_path: string | null;
  markdown_storage_path: string | null;
  heading_index?: { level: number; text: string; position: number }[] | null;
  miscellaneous?: string[] | null;
}

export async function extractTextFromSubjectSource(
  source: SubjectSourceAttachmentInput,
): Promise<{ content: string; charCount: number }> {
  const misc = new Set(Array.isArray(source.miscellaneous) ? source.miscellaneous : []);
  const validHeadings = Array.isArray(source.heading_index)
    ? source.heading_index.filter(h => !misc.has(`${source.id}:${h.position}`))
    : [];
  const headingOutlineHeader =
    validHeadings.length > 0
      ? [
          `# ${source.title || 'Marked Document'} — Complete Marked Heading Index (fileId: ${source.id})`,
          ...validHeadings.map(
            h =>
              `${'  '.repeat(Math.max(0, (h.level || 1) - 1))}- [id: ${source.id}:${h.position}] (H${h.level || 1}) ${h.text}`,
          ),
          '',
        ].join('\n')
      : '';

  // 1. Prefer parsed markdown if available
  if (source.markdown_storage_path) {
    try {
      const rawMd = (await fetchBibMarkdown(source.markdown_storage_path))
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n');
      const mdLines = rawMd.split('\n');
      const extractHeadingPreviewSnippet = (pos: number, level: number): string => {
        const snippetParts: string[] = [];
        for (let i = pos + 1; i < Math.min(pos + 18, mdLines.length); i++) {
          const line = mdLines[i].trim();
          if (!line) continue;
          const hMatch = line.match(/^(#{1,6})\s+/);
          if (hMatch && hMatch[1].length <= level) break;
          if (hMatch) continue;
          const cleanedLine = line
            .replace(/\[\s*id\s*:[^\]]+\]/gi, '')
            .replace(/[*#`|>]/g, '')
            .replace(/^\s*[-•◦▪]\s*/, '')
            .replace(/\s+/g, ' ')
            .trim();
          if (!cleanedLine || /^(?:page\s+\d+|look\s+at\s+the\s+picture|listen\s+to)/i.test(cleanedLine)) continue;
          snippetParts.push(cleanedLine);
          if (snippetParts.join(' ').length >= 95) break;
        }
        const joined = snippetParts.join(' ').trim();
        return joined.length > 105 ? `${joined.slice(0, 102).trimEnd()}...` : joined;
      };
      const enrichedIndexHeader =
        validHeadings.length > 0
          ? [
              `# ${source.title || 'Marked Document'} — Complete Marked Heading Index (fileId: ${source.id})`,
              ...validHeadings.map(h => {
                const pos = Number(h.position);
                const lvl = h.level || 1;
                const isModalityHeading = /^(?:dialogue|conversation|content|reading|vocabulary|grammar|activity|exercises?|questions?|practice|review)\b/i.test(
                  String(h.text ?? '').trim(),
                );
                const preview =
                  Number.isFinite(pos) && (lvl <= 2 || isModalityHeading)
                    ? extractHeadingPreviewSnippet(pos, lvl)
                    : '';
                return `${'  '.repeat(Math.max(0, lvl - 1))}- [id: ${source.id}:${h.position}] (H${lvl}) ${h.text}${preview ? ` — Thematic scope: "${preview}"` : ''}`;
              }),
              '',
            ].join('\n')
          : headingOutlineHeader;
      for (const h of validHeadings) {
        const pos = Number(h.position);
        if (Number.isFinite(pos) && pos >= 0 && pos < mdLines.length) {
          const coordTag = `[id: ${source.id}:${pos}]`;
          if (!mdLines[pos].includes(coordTag)) {
            mdLines[pos] = `${mdLines[pos]} ${coordTag}`;
          }
        }
      }
      const md = mdLines.join('\n').trim();
      if (md) {
        const combined = enrichedIndexHeader ? `${enrichedIndexHeader}\n${md}` : md;
        return {
          content: combined.slice(0, MAX_CHARS_PER_ATTACHMENT),
          charCount: combined.length,
        };
      }
    } catch {
      // Fall through to original file / heading index fallback
    }
  }

  // 2. Try reading original file if it's a PDF/text in storage or public URL
  if (source.file_storage_path) {
    try {
      let buffer: ArrayBuffer | null = null;
      if (/^https?:\/\//i.test(source.file_storage_path)) {
        const res = await fetch(source.file_storage_path);
        if (res.ok) buffer = await res.arrayBuffer();
      } else {
        const { data } = await supabase.storage.from('bibliography').download(source.file_storage_path);
        if (data) buffer = await data.arrayBuffer();
      }
      if (buffer) {
        const ext = getFileExtension(source.file_storage_path) || 'pdf';
        const text =
          ext === 'docx'
            ? await extractTextFromDocxBuffer(buffer)
            : ext === 'txt' || ext === 'md' || ext === 'csv' || ext === 'json'
              ? new TextDecoder('utf-8').decode(buffer).trim()
              : await extractTextFromPdfBuffer(buffer);
        if (text) {
          return {
            content: text.slice(0, MAX_CHARS_PER_ATTACHMENT),
            charCount: text.length,
          };
        }
      }
    } catch {
      // Fall through to heading index fallback
    }
  }

  // 3. Fallback to heading_index so attaching a Subject Source never errors out if network/CORS blocks raw PDF
  if (Array.isArray(source.heading_index) && source.heading_index.length > 0) {
    const headingsText = [
      `# ${source.title || 'Subject Source'} (Heading Outline)`,
      ...source.heading_index.map(h => `${'  '.repeat(Math.max(0, (h.level || 1) - 1))}- ${h.text}`),
    ].join('\n');
    return {
      content: headingsText.slice(0, MAX_CHARS_PER_ATTACHMENT),
      charCount: headingsText.length,
    };
  }

  throw new Error(`Could not read content for "${source.title || 'Subject Source'}". Check that the source has finished parsing.`);
}

export interface BuildAttachmentContextOptions {
  stage?: string | null;
  userPrompt?: string | null;
  isSessionReference?: boolean;
}

export function buildAttachmentContextPayload(
  attachments: EngineChatAttachmentItem[],
  options?: BuildAttachmentContextOptions,
): EngineChatAttachmentContextItem[] {
  const ready = attachments.filter(
    a =>
      a.status === 'ready' &&
      ((typeof a.content === 'string' && a.content.trim().length > 0) ||
        (typeof a.imageDataBase64 === 'string' && a.imageDataBase64.length > 0)),
  );
  const result: EngineChatAttachmentContextItem[] = [];
  const isOutlineStage = String(options?.stage ?? '').trim().toLowerCase() === 'outline';
  let remainingChars = isOutlineStage
    ? MAX_OUTLINE_TOTAL_ATTACHMENT_CHARS
    : MAX_TOTAL_ATTACHMENT_CHARS;

  for (const item of ready.slice(0, MAX_CHAT_ATTACHMENTS)) {
    const isImage = Boolean(item.imageDataBase64) || isImageChatFile(item.ext || item.name, item.mimeType);
    const interp = inferAttachmentInterpretation({
      stage: options?.stage ?? null,
      fileName: item.name,
      ext: item.ext,
      mimeType: item.mimeType,
      isImage,
      kind: item.kind,
      userPrompt: options?.userPrompt ?? null,
      isSavedInLibrary: Boolean(item.url) || item.kind === 'source',
      isSessionReference: Boolean(options?.isSessionReference),
      explicitRole: item.role ?? null,
      explicitSourceRelationship: item.sourceRelationship ?? null,
    });
    const controlHeader = formatAttachmentControlHeader(interp);

    if (isImage && item.imageDataBase64) {
      const mimeType = normalizeImageMimeType(item.ext || item.name, item.mimeType);
      result.push({
        name: item.name,
        kind: item.kind,
        ext: item.ext,
        charCount: 0,
        truncated: false,
        excerpt: item.content?.trim() || `[Attached Image: ${item.name}]`,
        isImage: true,
        mimeType,
        imageDataBase64: item.imageDataBase64,
        role: interp.role,
        sourceRelationship: interp.sourceRelationship,
        reuseScope: interp.reuseScope,
        controlHeader,
        ...(typeof item.url === 'string' && item.url ? { url: item.url } : {}),
      });
      continue;
    }
    if (remainingChars <= 0) break;
    const raw = (item.content || '').trim();
    if (!raw) continue;
    const perAttachmentCap =
      isOutlineStage && item.kind === 'upload'
        ? MAX_OUTLINE_SYLLABUS_CHARS
        : MAX_CHARS_PER_ATTACHMENT;
    const limit = Math.min(perAttachmentCap, remainingChars);
    const excerpt = raw.slice(0, limit);
    remainingChars -= excerpt.length;
    result.push({
      name: item.name,
      kind: item.kind,
      ext: item.ext,
      charCount: item.charCount ?? raw.length,
      truncated: (item.charCount ?? raw.length) > excerpt.length,
      excerpt,
      role: interp.role,
      sourceRelationship: interp.sourceRelationship,
      reuseScope: interp.reuseScope,
      controlHeader,
      ...(typeof item.url === 'string' && item.url ? { url: item.url } : {}),
      ...(typeof item.mimeType === 'string' && item.mimeType ? { mimeType: item.mimeType } : {}),
    });
  }
  return result;
}

export async function extractTextFromRemoteUrl(
  url: string,
  name: string,
  extHint?: string,
): Promise<ExtractedAttachmentResult> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Could not fetch "${name}" (${res.status}).`);
  }
  const contentType = res.headers.get('content-type') || undefined;
  const ext = (extHint || getFileExtension(name) || getFileExtension(url) || 'txt').toLowerCase();
  if (isImageChatFile(ext, contentType)) {
    const buffer = await res.arrayBuffer();
    if (!buffer.byteLength) {
      throw new Error(`Image "${name}" is empty.`);
    }
    const mimeType = normalizeImageMimeType(ext || name, contentType);
    const imageDataBase64 = arrayBufferToBase64(buffer);
    const displayTitle = formatUploadedFileName(name);
    return {
      content: `[Attached Image: ${displayTitle} (${ext.toUpperCase()}) — visual content provided via multimodal input]`,
      charCount: 0,
      imageDataBase64,
      mimeType,
      previewUrl: url,
    };
  }
  let rawText = '';
  if (ext === 'txt' || ext === 'md' || ext === 'csv' || ext === 'json') {
    rawText = (await res.text()).replace(/\r\n/g, '\n').trim();
    if (ext === 'json' && rawText) {
      try {
        rawText = JSON.stringify(JSON.parse(rawText), null, 2);
      } catch {
        // Keep raw JSON string
      }
    }
  } else if (ext === 'docx') {
    const buffer = await res.arrayBuffer();
    rawText = await extractTextFromDocxBuffer(buffer);
  } else if (ext === 'pdf') {
    const buffer = await res.arrayBuffer();
    rawText = await extractTextFromPdfBuffer(buffer);
  } else {
    rawText = (await res.text()).replace(/\r\n/g, '\n').trim();
  }

  if (!rawText) {
    throw new Error(`"${name}" contains no readable text.`);
  }
  const indexedText = prependCurriculumStructureIndex(rawText, name);
  return {
    content: indexedText.slice(0, MAX_OUTLINE_SYLLABUS_CHARS),
    charCount: rawText.length,
  };
}

export function appendAttachmentsToRefinedPrompt(
  refinedPrompt: string,
  attachments: EngineChatAttachmentItem[],
  options?: BuildAttachmentContextOptions,
): string {
  const payload = buildAttachmentContextPayload(attachments, options);
  if (payload.length === 0) return refinedPrompt;
  const marker = '--- ATTACHED REFERENCE FILES ---';
  if (refinedPrompt.includes(marker)) return refinedPrompt;

  const blocks = payload.map((att, idx) => {
    const PerFileCap = 6000;
    const snippet = att.excerpt.slice(0, PerFileCap);
    const headerLine = att.controlHeader ? `${att.controlHeader}\n` : '';
    return `[Attachment ${idx + 1}: ${att.name} (${att.kind === 'source' ? 'Subject Source' : att.ext.toUpperCase()})]\n${headerLine}${snippet}`;
  });

  return `${refinedPrompt.trim()}\n\n${marker}\n${blocks.join('\n\n')}`;
}
