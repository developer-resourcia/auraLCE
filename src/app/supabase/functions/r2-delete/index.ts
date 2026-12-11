// Supabase Edge Function: r2-delete
//
// Deletes one or more objects from Cloudflare R2. The client sends object keys
// (WITHOUT the bucket segment, e.g. "Bibliography/Source/uuid-file.pdf"); this
// function signs a DELETE for each with AWS SigV4 using Web Crypto — NO aws-sdk
// import (that bundle is too heavy for the Edge cold-start budget).
//
// Deploy: supabase functions deploy r2-delete --no-verify-jwt
// Required secrets:
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME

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

// Sign + send a DELETE for a single object key (bucket-relative).
async function deleteObject(objectKey: string): Promise<void> {
  const host = `${ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const payloadHash = await sha256Hex('');

  // Path-style: /{bucket}/{key}
  const canonicalUri = '/' + encodeRfc3986(`${BUCKET_NAME}/${objectKey}`, false);
  const canonicalHeaders =
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;

  const canonicalRequest = [
    'DELETE',
    canonicalUri,
    '', // no query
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

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${ACCESS_KEY_ID}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(`https://${host}${canonicalUri}`, {
    method: 'DELETE',
    headers: {
      host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
  });
  // R2/S3 return 204 on success, and also 204 if the object didn't exist.
  if (!res.ok && res.status !== 404) {
    throw new Error(`DELETE ${objectKey} failed: ${res.status} ${await res.text()}`);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });

  try {
    if (!ACCOUNT_ID || !ACCESS_KEY_ID || !SECRET_ACCESS_KEY || !BUCKET_NAME) {
      return jsonResp(500, { error: 'Missing R2 secrets' });
    }

    const { keys } = await req.json() as { keys: string[] };
    if (!Array.isArray(keys)) return jsonResp(400, { error: 'keys (string[]) is required' });

    const cleaned = keys.filter((k) => typeof k === 'string' && k.trim().length > 0);
    const results = await Promise.allSettled(cleaned.map((k) => deleteObject(k)));

    const failed = results
      .map((r, i) => (r.status === 'rejected' ? { key: cleaned[i], error: String((r as PromiseRejectedResult).reason) } : null))
      .filter(Boolean);

    return jsonResp(failed.length ? 207 : 200, {
      deleted: cleaned.length - failed.length,
      failed,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return jsonResp(500, { error: message });
  }
});
