// Supabase Edge Function: r2-upload-url
//
// Generates a presigned PUT URL for uploading a file directly to Cloudflare R2
// from the browser. The client PUTs the file to the signed URL, then reads the
// returned publicUrl.
//
// This version signs the URL manually with AWS SigV4 using Web Crypto — NO
// aws-sdk import. The aws-sdk v3 bundle is too heavy for the Edge (Deno Deploy)
// cold-start budget and was causing the function to fail to boot, which surfaces
// on the client as a generic "Failed to fetch".
//
// Deploy: supabase functions deploy r2-upload-url --no-verify-jwt
// Required secrets:
//   R2_ACCOUNT_ID        — Cloudflare account ID
//   R2_ACCESS_KEY_ID     — R2 S3-compat access key
//   R2_SECRET_ACCESS_KEY — R2 S3-compat secret key
//   R2_BUCKET_NAME       — bucket name (e.g. aura-oce-files)
//   R2_PUBLIC_URL        — public base URL (e.g. https://pub-xxx.r2.dev)

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const jsonResp = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const ACCOUNT_ID        = Deno.env.get('R2_ACCOUNT_ID') ?? '';
const ACCESS_KEY_ID     = Deno.env.get('R2_ACCESS_KEY_ID') ?? '';
const SECRET_ACCESS_KEY = Deno.env.get('R2_SECRET_ACCESS_KEY') ?? '';
const BUCKET_NAME       = Deno.env.get('R2_BUCKET_NAME') ?? '';
const PUBLIC_URL        = Deno.env.get('R2_PUBLIC_URL') ?? '';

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

// RFC 3986 encoding; keep path separators unencoded for the object key.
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

async function presignPutUrl(key: string, expiresIn: number): Promise<string> {
  const host = `${ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, ''); // YYYYMMDDTHHMMSSZ
  const dateStamp = amzDate.slice(0, 8);

  const credentialScope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
  const signedHeaders = 'host';

  const query: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${ACCESS_KEY_ID}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expiresIn),
    'X-Amz-SignedHeaders': signedHeaders,
  };

  const canonicalUri = '/' + encodeRfc3986(key, false);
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

  const kDate = await hmac(enc.encode(`AWS4${SECRET_ACCESS_KEY}`), dateStamp);
  const kRegion = await hmac(kDate, REGION);
  const kService = await hmac(kRegion, SERVICE);
  const kSigning = await hmac(kService, 'aws4_request');
  const signature = toHex(await hmac(kSigning, stringToSign));

  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });

  try {
    if (!ACCOUNT_ID || !ACCESS_KEY_ID || !SECRET_ACCESS_KEY || !BUCKET_NAME || !PUBLIC_URL) {
      return jsonResp(500, {
        error: 'Missing R2 secrets',
        missing: {
          R2_ACCOUNT_ID: !ACCOUNT_ID,
          R2_ACCESS_KEY_ID: !ACCESS_KEY_ID,
          R2_SECRET_ACCESS_KEY: !SECRET_ACCESS_KEY,
          R2_BUCKET_NAME: !BUCKET_NAME,
          R2_PUBLIC_URL: !PUBLIC_URL,
        },
      });
    }

    const { folder, filename, contentType } = await req.json() as {
      folder: string;
      filename: string;
      contentType: string;
    };

    if (!folder || !filename || !contentType)
      return jsonResp(400, { error: 'folder, filename, contentType are required' });

    const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const key = `${BUCKET_NAME}/${folder}/${crypto.randomUUID()}-${safeFilename}`;

    const uploadUrl = await presignPutUrl(key, 3600);

    // publicUrl points at the object under the bucket's public dev domain, which
    // maps to the bucket root — so it does NOT include the bucket name segment.
    const publicKey = key.slice(BUCKET_NAME.length + 1);
    const publicUrl = `${PUBLIC_URL.replace(/\/$/, '')}/${publicKey}`;

    return jsonResp(200, { uploadUrl, publicUrl });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return jsonResp(500, { error: message });
  }
});
