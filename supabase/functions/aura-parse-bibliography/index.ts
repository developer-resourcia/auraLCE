// Supabase Edge Function: aura-parse-bibliography
//
// STEP-WISE / IDEMPOTENT design. Each invocation does ONE short step and
// returns quickly, so it never hits the platform's wall-clock limit. The
// client polls this function on an interval until the file reaches a terminal
// state ('parsed' or 'error').
//
//   Call 1 (no parse_job_id): create LlamaParse v2 job from source_url,
//     store parse_job_id, status='parsing', return { status:'parsing' }.
//   Call N (parse_job_id set): check the job ONCE.
//       RUNNING/PENDING → return { status:'parsing' } (client keeps polling)
//       COMPLETED       → fetch markdown, store it to R2, build heading_index,
//                         AI-extract metadata, status='parsed'.
//       FAILED/CANCELLED→ status='error'.
//
// Deploy: supabase functions deploy aura-parse-bibliography --no-verify-jwt
// Required secrets: LLAMAPARSE_API_KEY, GCP_SERVICE_ACCOUNT_JSON,
//                   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
//                   R2_BUCKET_NAME, R2_PUBLIC_URL

import { createClient } from 'jsr:@supabase/supabase-js@2';

const LLAMA_BASE = 'https://api.cloud.llamaindex.ai';
const JOB_CREATION_LOCK_PREFIX = 'creating:';
const JOB_CREATION_LOCK_TTL_MS = 180_000;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const admin = () => createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
);

// ── R2 helpers (Web Crypto AWS SigV4 — no @aws-sdk/client-s3 cold-start overhead) ──

const REGION = 'auto';
const SERVICE = 's3';
const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(msg: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(msg)));
}

async function hmac(key: ArrayBuffer | Uint8Array, msg: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key instanceof Uint8Array ? key : new Uint8Array(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return crypto.subtle.sign('HMAC', cryptoKey, enc.encode(msg));
}

function encodeRfc3986(str: string, encodeSlash = true): string {
  return str
    .split('')
    .map((ch) => {
      if (/[A-Za-z0-9\-_.~]/.test(ch)) return ch;
      if (ch === '/' && !encodeSlash) return ch;
      return '%' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0');
    })
    .join('');
}

async function presignPutUrl(objectPathWithBucket: string, expiresIn: number): Promise<string> {
  const accountId = Deno.env.get('R2_ACCOUNT_ID') ?? '';
  const accessKeyId = Deno.env.get('R2_ACCESS_KEY_ID') ?? '';
  const secretAccessKey = Deno.env.get('R2_SECRET_ACCESS_KEY') ?? '';
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error('Missing R2 credentials in environment secrets.');
  }

  const host = `${accountId}.r2.cloudflarestorage.com`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
  const signedHeaders = 'host';

  const query: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${accessKeyId}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expiresIn),
    'X-Amz-SignedHeaders': signedHeaders,
  };

  const canonicalUri = '/' + encodeRfc3986(objectPathWithBucket, false);
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((k) => `${encodeRfc3986(k)}=${encodeRfc3986(query[k])}`)
    .join('&');
  const canonicalHeaders = `host:${host}\n`;
  const payloadHash = 'UNSIGNED-PAYLOAD';

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = await hmac(enc.encode(`AWS4${secretAccessKey}`), dateStamp);
  const kRegion = await hmac(kDate, REGION);
  const kService = await hmac(kRegion, SERVICE);
  const kSigning = await hmac(kService, 'aws4_request');
  const signature = toHex(await hmac(kSigning, stringToSign));

  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

async function uploadToR2(key: string, content: string): Promise<string> {
  const bucketName = Deno.env.get('R2_BUCKET_NAME') ?? '';
  const publicUrlBase = Deno.env.get('R2_PUBLIC_URL') ?? '';
  if (!bucketName || !publicUrlBase) {
    throw new Error('Missing R2_BUCKET_NAME or R2_PUBLIC_URL in environment secrets.');
  }

  const putUrl = await presignPutUrl(`${bucketName}/${key}`, 600);
  const res = await fetch(putUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    body: content,
  });
  if (!res.ok) {
    throw new Error(`R2 markdown upload failed (${res.status}): ${await res.text()}`);
  }
  return `${publicUrlBase.replace(/\/$/, '')}/${key}`;
}

function isDefaultFilenameTitle(currentTitle: string | null | undefined, storagePath: string): boolean {
  if (!currentTitle || !currentTitle.trim()) return true;
  const trimmed = currentTitle.trim();
  const rawSegment = decodeURIComponent(storagePath.split('/').pop() ?? '');
  const strippedUuid = rawSegment.replace(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i, '');
  const sanitizedTitle = trimmed.replace(/[^a-zA-Z0-9._-]/g, '_');
  if (
    trimmed === rawSegment ||
    trimmed === strippedUuid ||
    sanitizedTitle === rawSegment ||
    sanitizedTitle === strippedUuid
  ) {
    return true;
  }
  return /\.(pdf|docx?|txt)$/i.test(trimmed);
}

// ── R2 markdown fetch helper ─────────────────────────────────────────────────

async function fetchMarkdown(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`R2 markdown fetch failed (${res.status}): ${res.statusText}`);
  return res.text();
}

// ── Markdown helpers (strict LlamaParse v2 schema) ──────────────────────────

interface LlamaV2FileUploadResponse {
  id: string;
}

type LlamaV2JobStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

// POST /api/v2/parse returns id and status at the top level
interface LlamaV2CreateJobResponse {
  id: string;
  status: LlamaV2JobStatus;
  error_message?: string | null;
}

interface LlamaV2MarkdownResultPage {
  page_number: number;
  markdown: string;
  success: true;
  header?: string;
  footer?: string;
}

interface LlamaV2FailedMarkdownPage {
  page_number: number;
  error: string;
  success: false;
}

type LlamaV2MarkdownPage = LlamaV2MarkdownResultPage | LlamaV2FailedMarkdownPage;

// GET /api/v2/parse/{job_id} nests id and status under `job`
interface LlamaV2GetJobResponse {
  job: {
    id: string;
    status: LlamaV2JobStatus;
    error_message: string | null;
  };
  markdown?: {
    pages: LlamaV2MarkdownPage[];
  };
}

function extractMarkdownFromV2Pages(pages: LlamaV2MarkdownPage[] | undefined): string {
  if (!Array.isArray(pages) || pages.length === 0) return '';
  return pages
    .filter((p): p is LlamaV2MarkdownResultPage => p.success === true && typeof p.markdown === 'string' && p.markdown.trim().length > 0)
    .sort((a, b) => a.page_number - b.page_number)
    .map((p) => p.markdown)
    .join('\n\n');
}

function extractHeadings(markdown: string): { level: number; text: string; position: number }[] {
  const lines = markdown.split('\n');
  const out: { level: number; text: string; position: number }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(#{1,6})\s+(.+)$/);
    if (m) out.push({ level: m[1].length, text: m[2].trim(), position: i });
  }
  return out;
}

// ── Metadata prompt & parser ─────────────────────────────────────────────────

function buildMetadataPrompt(frontMatter: string): string {
  return `You are an expert Librarian, Archivist, Data Extraction Specialist, and Bibliographic Researcher. Your primary task is to perform a deep, comprehensive scan of the provided text — analysing the title page, copyright page (verso), colophon, preface, and any cover text — to extract highly accurate bibliographic metadata. If a field cannot be found in the text, use your training knowledge about the publication before returning null. Never invent or guess values not supported by evidence.

Extract EXACTLY the following JSON keys. Output ONLY a valid JSON object on a single continuous line — no markdown fences, no line breaks, no commentary before or after.

"title"
  Extract the full title including any subtitle, separated by a colon (e.g., "Biology: A Global Approach"). Do not confuse series titles (e.g., "Step-by-Step Science Series") with the main book title. After identifying the title, check whether the publisher's name appears anywhere within it — if it does, remove it so the title is clean. Convert to Title Case (every word capitalised, e.g., "Science For Basic Schools Book 3").

"authors"
  Identify the primary author(s) or corporate author (e.g., "Ghana Education Service"). If multiple authors, return them as a single comma-separated string (e.g., "John Doe, Jane Smith, And Alex Johnson"). Ignore foreword writers, reviewers, and illustrators unless the work is primarily visual. If there is no primary author but there is an editor, use their name followed by "(Ed.)". Convert to Title Case. Return null only if no author or editor can be identified.

"edition"
  Capture the specific edition. Accept numerical and text forms and convert to Title Case (e.g., "Third Edition", "Revised Edition", "Student Edition"). Distinguish between a new edition and a reprint — ignore statements like "Tenth printing 2021" unless they indicate a distinct revised edition. Return null if no edition is stated.

"year"
  Extract the publication or copyright year of THIS specific edition. Prioritise the year next to the © symbol for the current edition, or next to the word "Published". Ignore copyright years from previous editions or reprints. Return ONLY the 4-digit year as a string (e.g., "2023"). Return null if no year can be determined.

"publisher"
  Identify the publishing house or imprint. If an imprint and a parent company are both listed (e.g., "Puffin, an imprint of Penguin Random House"), prioritise the specific imprint ("Puffin"). Exclude city, country, and standard corporate suffixes (LLC, Ltd, Inc.) unless they are integral to the name. Convert to Title Case (e.g., "Hodder Education", "Ghana Education Service"). Return null if not identifiable.

"isbn"
  Find the International Standard Book Number. Return the exact digits and hyphens (e.g., "978-0-340-98765-4"). If multiple ISBNs are present (Print vs. E-book, ISBN-10 vs. ISBN-13), strictly prioritise the Print ISBN-13. Return null if none is found.

"format"
  Determine the publication type. Choose the single best fit from EXACTLY these options (case-sensitive): "Textbook", "Coursebook", "Journal", "Website", "Other".

"notes"
  Write a concise, highly descriptive 2-to-3 sentence summary in plain prose using standard sentence casing (not Title Case). Focus on the core subject matter, any curriculum alignments mentioned (e.g., "Aligned to the Ghana National Curriculum"), and the precise target demographic (e.g., "primary school pupils", "undergraduate students", "K-12 educators"). IMPORTANT: if you use quotation marks inside this summary, escape them as \\" to avoid breaking the JSON structure. Return null only if there is truly no basis for a summary.

STRICT CASING RULES:
- Apply Title Case ONLY to: "title", "authors", "edition", "publisher".
- "notes" uses standard sentence casing.
- "format" must match one of the exact options above — no casing changes.
- "year" and "isbn" are returned exactly as found.

FRONT MATTER:
"""
${frontMatter}
"""`;
}

function parseMetadataResponse(raw: string, fallbackIsbn: string | null): BibMetadata {
  const empty: BibMetadata = {
    title: null, authors: null, edition: null, year: null,
    publisher: null, isbn: null, format: null, notes: null,
  };
  try {
    const cleaned = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
    const s = cleaned.indexOf('{'), e = cleaned.lastIndexOf('}');
    if (s === -1 || e === -1) return { ...empty, isbn: fallbackIsbn };
    const parsed = JSON.parse(cleaned.slice(s, e + 1)) as Record<string, unknown>;
    const norm = (v: unknown): string | null => {
      if (typeof v !== 'string') return null;
      const t = v.trim();
      return t && t.toLowerCase() !== 'null' ? t : null;
    };
    const FORMATS = ['Textbook', 'Coursebook', 'Journal', 'Website', 'Other'];
    let format = norm(parsed.format);
    if (format && !FORMATS.includes(format)) format = 'Other';
    return {
      title: norm(parsed.title),
      authors: norm(parsed.authors),
      edition: norm(parsed.edition),
      year: norm(parsed.year),
      publisher: norm(parsed.publisher),
      isbn: norm(parsed.isbn) ?? fallbackIsbn,
      format,
      notes: norm(parsed.notes),
    };
  } catch {
    return { ...empty, isbn: fallbackIsbn };
  }
}

function regexIsbn(text: string): string | null {
  const flat = text.replace(/[*_#>`]/g, ' ');
  const m = flat.match(/ISBN(?:-1[03])?:?\s*((?:97[89][-\s]?)?(?:\d[-\s]?){9}[\dxX])/i)
    ?? flat.match(/\b(97[89](?:[-\s]?\d){10})\b/);
  return m ? m[1].replace(/\s+/g, ' ').trim() : null;
}

interface BibMetadata {
  title: string | null; authors: string | null; edition: string | null;
  year: string | null; publisher: string | null; isbn: string | null;
  format: string | null; notes: string | null;
}

async function aiExtractMetadata(markdown: string): Promise<BibMetadata> {
  const empty: BibMetadata = { title: null, authors: null, edition: null, year: null, publisher: null, isbn: null, format: null, notes: null };
  const front = markdown.slice(0, 8000);
  const saRaw = Deno.env.get('GCP_SERVICE_ACCOUNT_JSON');
  if (!saRaw) return { ...empty, isbn: regexIsbn(front) };

  try {
    const { GoogleGenAI } = await import('npm:@google/genai@1');
    const sa = JSON.parse(saRaw) as { project_id: string; client_email: string; private_key: string };
    const ai = new GoogleGenAI({
      vertexai: true, project: sa.project_id, location: 'us-central1',
      googleAuthOptions: { credentials: { client_email: sa.client_email, private_key: sa.private_key } },
    });
    const prompt = buildMetadataPrompt(front);
    const result = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt });
    return parseMetadataResponse((result.text ?? ''), regexIsbn(front));
  } catch (err) {
    throw new Error(`AI metadata extraction failed: ${(err as any)?.message ?? err}`);
  }
}

// ── Step 1 & 2 of LlamaParse REST API: upload file (/api/v1/beta/files) + start parse job (/api/v2/parse) ──

async function createJob(fileUrl: string, apiKey: string): Promise<string> {
  // 1. Fetch source file from R2 and upload to POST /api/v1/beta/files with purpose=parse
  const fileRes = await fetch(fileUrl);
  if (!fileRes.ok) {
    throw new Error(`Failed to fetch source file from R2 (${fileRes.status}): ${fileRes.statusText}`);
  }
  const rawBlob = await fileRes.blob();
  const rawSegment = decodeURIComponent(fileUrl.split('/').pop() ?? 'document.pdf');
  const fileName = rawSegment.replace(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i, '') || 'document.pdf';
  const mimeType = rawBlob.type && rawBlob.type !== 'application/octet-stream'
    ? rawBlob.type
    : fileName.toLowerCase().endsWith('.pdf')
      ? 'application/pdf'
      : 'application/octet-stream';
  const fileBlob = new Blob([rawBlob], { type: mimeType });

  const form = new FormData();
  form.append('purpose', 'parse');
  form.append('file', fileBlob, fileName);

  const upRes = await fetch(`${LLAMA_BASE}/api/v1/beta/files`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
  });
  if (!upRes.ok) {
    throw new Error(`LlamaCloud file upload failed (${upRes.status}): ${await upRes.text()}`);
  }
  const fileObj = await upRes.json() as LlamaV2FileUploadResponse;
  if (!fileObj.id) {
    throw new Error('LlamaCloud file upload returned no id.');
  }

  // 2. Start a parse job via POST /api/v2/parse with file_id, tier, and version
  const jobRes = await fetch(`${LLAMA_BASE}/api/v2/parse`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      file_id: fileObj.id,
      tier: 'agentic_plus',
      version: 'latest',
    }),
  });
  if (!jobRes.ok) {
    throw new Error(`LlamaCloud parse job creation failed (${jobRes.status}): ${await jobRes.text()}`);
  }
  const jobJson = await jobRes.json() as LlamaV2CreateJobResponse;
  if (!jobJson.id) {
    throw new Error('LlamaCloud parse job returned no id.');
  }
  return jobJson.id;
}

// ── Main handler ─────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  const db = admin();
  let entry_id: string | undefined;

  try {
    const body = await req.json() as { entry_id: string; mode?: string };
    entry_id = body.entry_id;
    if (!entry_id) return json(400, { error: 'entry_id is required.' });

    // ── Metadata-only mode: re-run AI extraction on existing markdown ────────
    if (body.mode === 'metadata_only') {
      const { data: entry, error: fErr } = await db
        .from('Aura_Bibliography')
        .select('id, markdown_storage_path, title, authors, edition, year, publisher, isbn, format, notes')
        .eq('id', entry_id)
        .single();
      if (fErr || !entry) return json(404, { error: 'Entry not found.' });
      if (!entry.markdown_storage_path) return json(400, { error: 'No parsed markdown available for this file.' });

      const markdown = await fetchMarkdown(entry.markdown_storage_path);

      const saRaw = Deno.env.get('GCP_SERVICE_ACCOUNT_JSON');
      if (!saRaw) throw new Error('GCP_SERVICE_ACCOUNT_JSON secret not set — cannot regenerate metadata.');

      const meta = await aiExtractMetadata(markdown);

      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (meta.title     != null) patch.title     = meta.title;
      if (meta.authors   != null) patch.authors   = meta.authors;
      if (meta.edition   != null) patch.edition   = meta.edition;
      if (meta.year      != null) patch.year      = meta.year;
      if (meta.publisher != null) patch.publisher = meta.publisher;
      if (meta.isbn      != null) patch.isbn      = meta.isbn;
      if (meta.format    != null) patch.format    = meta.format;
      if (meta.notes     != null) patch.notes     = meta.notes;

      await db.from('Aura_Bibliography').update(patch).eq('id', entry_id);
      return json(200, { ok: true, mode: 'metadata_only', meta });
    }

    const apiKey = Deno.env.get('LLAMAPARSE_API_KEY');
    if (!apiKey) throw new Error('LLAMAPARSE_API_KEY secret not set.');

    const { data: entry, error: fErr } = await db
      .from('Aura_Bibliography')
      .select('id, file_storage_path, source_id, title, authors, edition, year, publisher, isbn, format, notes, parse_status, parse_job_id')
      .eq('id', entry_id)
      .single();
    if (fErr || !entry) return json(404, { error: 'Entry not found.' });
    if (!entry.file_storage_path) return json(400, { error: 'No file uploaded for this entry.' });

    if (entry.parse_status === 'parsed' || entry.parse_status === 'done') {
      return json(200, { status: entry.parse_status });
    }

    // ── Step 1: no job yet → atomically claim lock, create job, and return ──
    const existingJobId = typeof entry.parse_job_id === 'string' ? entry.parse_job_id : null;
    const isLock = existingJobId?.startsWith(JOB_CREATION_LOCK_PREFIX) ?? false;
    const lockTime = isLock ? Number(existingJobId!.slice(JOB_CREATION_LOCK_PREFIX.length)) : 0;
    const lockExpired = isLock && (!Number.isFinite(lockTime) || Date.now() - lockTime > JOB_CREATION_LOCK_TTL_MS);

    if (isLock && !lockExpired) {
      return json(200, { status: 'parsing', note: 'job creation in progress' });
    }

    if (!existingJobId || lockExpired) {
      const lockToken = `${JOB_CREATION_LOCK_PREFIX}${Date.now()}`;
      let lockQuery = db
        .from('Aura_Bibliography')
        .update({ parse_job_id: lockToken, parse_status: 'parsing', parse_error: null })
        .eq('id', entry_id);
      if (!existingJobId) {
        lockQuery = lockQuery.is('parse_job_id', null);
      } else {
        lockQuery = lockQuery.eq('parse_job_id', existingJobId);
      }
      const { data: claimed } = await lockQuery.select('id');
      if (!claimed || claimed.length === 0) {
        return json(200, { status: 'parsing', note: 'job creation claimed by concurrent worker' });
      }

      try {
        const jobId = await createJob(entry.file_storage_path, apiKey);
        await db.from('Aura_Bibliography')
          .update({ parse_job_id: jobId, parse_status: 'parsing', parse_error: null })
          .eq('id', entry_id);
        return json(200, { status: 'parsing', job_id: jobId });
      } catch (createErr: any) {
        const msg = createErr?.message ?? String(createErr);
        await db.from('Aura_Bibliography')
          .update({ parse_job_id: null, parse_status: 'error', parse_error: msg })
          .eq('id', entry_id);
        return json(200, { status: 'error', error: msg });
      }
    }

    // ── Step N: poll the existing job status ONCE (GET /api/v2/parse/{job_id}) ──
    const statusRes = await fetch(
      `${LLAMA_BASE}/api/v2/parse/${entry.parse_job_id}`,
      {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
      },
    );
    if (!statusRes.ok) {
      if ([400, 401, 403, 404, 410, 422].includes(statusRes.status)) {
        const errBody = await statusRes.text().catch(() => '');
        const msg = `LlamaCloud status check failed (${statusRes.status})${errBody ? `: ${errBody.slice(0, 200)}` : ''}`;
        await db.from('Aura_Bibliography').update({ parse_status: 'error', parse_error: msg }).eq('id', entry_id);
        return json(200, { status: 'error', error: msg });
      }
      return json(200, { status: 'parsing', note: `status check ${statusRes.status}` });
    }
    const statusData = await statusRes.json() as LlamaV2GetJobResponse;
    const status = statusData.job?.status;

    if (status === 'FAILED' || status === 'CANCELLED') {
      const msg = statusData.job?.error_message || `LlamaCloud parse job ${status.toLowerCase()}.`;
      await db.from('Aura_Bibliography').update({ parse_status: 'error', parse_error: msg }).eq('id', entry_id);
      return json(200, { status: 'error', error: msg });
    }

    if (status !== 'COMPLETED') {
      return json(200, { status: 'parsing' });
    }

    // ── COMPLETED: retrieve markdown (GET /api/v2/parse/{job_id}?expand=markdown) ──
    const resultRes = await fetch(
      `${LLAMA_BASE}/api/v2/parse/${entry.parse_job_id}?expand=markdown`,
      {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
      },
    );
    if (!resultRes.ok) {
      const errBody = await resultRes.text().catch(() => '');
      const msg = `LlamaCloud markdown retrieval failed (${resultRes.status})${errBody ? `: ${errBody.slice(0, 200)}` : ''}`;
      await db.from('Aura_Bibliography').update({ parse_status: 'error', parse_error: msg }).eq('id', entry_id);
      return json(200, { status: 'error', error: msg });
    }
    const resultData = await resultRes.json() as LlamaV2GetJobResponse;
    const markdown = extractMarkdownFromV2Pages(resultData.markdown?.pages);
    if (!markdown.trim()) {
      const emptyMsg = 'Document finished parsing with no extractable text (the file may be an image-only scan or empty).';
      await db.from('Aura_Bibliography').update({ parse_status: 'error', parse_error: emptyMsg }).eq('id', entry_id);
      return json(200, { status: 'error', error: emptyMsg });
    }

    const r2Key = `Bibliography/Parsed/Documents_Parsed_${entry.source_id}_${entry_id}.md`;
    const r2Url = await uploadToR2(r2Key, markdown);

    const headingIndex = extractHeadings(markdown);
    const emptyMeta: BibMetadata = { title: null, authors: null, edition: null, year: null, publisher: null, isbn: regexIsbn(markdown.slice(0, 8000)), format: null, notes: null };
    const meta = await aiExtractMetadata(markdown).catch(() => emptyMeta);

    const patch: Record<string, unknown> = {
      markdown_storage_path: r2Url,
      heading_index: headingIndex,
      parse_status: 'parsed',
      parse_error: null,
    };
    const fill = (col: keyof BibMetadata) => {
      const existing = (entry as Record<string, unknown>)[col as string];
      const val = meta[col];
      if (val && (existing == null || existing === '')) patch[col as string] = val;
    };
    if (meta.title && isDefaultFilenameTitle(entry.title, entry.file_storage_path)) {
      patch.title = meta.title;
    }
    fill('authors'); fill('edition'); fill('year'); fill('publisher'); fill('isbn'); fill('notes');
    if (meta.format && (entry as any).format == null) patch.format = meta.format;

    await db.from('Aura_Bibliography').update(patch).eq('id', entry_id);
    return json(200, { status: 'parsed', heading_count: headingIndex.length });

  } catch (e: any) {
    const msg = e?.message ?? String(e);
    console.error('[aura-parse-bibliography]', msg);
    if (entry_id) {
      try { await admin().from('Aura_Bibliography').update({ parse_job_id: null, parse_status: 'error', parse_error: msg }).eq('id', entry_id); } catch {}
    }
    return json(500, { error: msg });
  }
});
