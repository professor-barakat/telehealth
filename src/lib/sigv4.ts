import { createHash, createHmac } from "node:crypto";

/**
 * T-007: AWS Signature Version 4 for S3-compatible object storage (AWS S3, Cloudflare R2, MinIO,
 * DigitalOcean Spaces). Written here so no storage SDK is needed. Checked against the worked
 * examples in the AWS S3 documentation (see tests/unit/storage.test.ts).
 */
export interface S3Credentials { accessKeyId: string; secretAccessKey: string; region: string }

export const EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
export const sha256Hex = (data: string | Buffer | Uint8Array) => createHash("sha256").update(data).digest("hex");
const hmac = (key: string | Buffer, data: string) => createHmac("sha256", key).update(data).digest();

/** RFC 3986 encoding as S3 wants it; slashes in object keys stay as they are when `keepSlash`. */
export function uriEncode(s: string, keepSlash = false): string {
  return [...s].map((ch) => {
    if (/[A-Za-z0-9\-._~]/.test(ch) || (keepSlash && ch === "/")) return ch;
    return [...Buffer.from(ch, "utf8")].map((b) => "%" + b.toString(16).toUpperCase().padStart(2, "0")).join("");
  }).join("");
}

export function amzDate(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function signingKey(c: S3Credentials, day: string): Buffer {
  return hmac(hmac(hmac(hmac(`AWS4${c.secretAccessKey}`, day), c.region), "s3"), "aws4_request");
}

function canonicalQuery(params: URLSearchParams): string {
  return [...params.entries()]
    .map(([k, v]) => [uriEncode(k), uriEncode(v)] as const)
    .sort(([a, av], [b, bv]) => (a < b ? -1 : a > b ? 1 : av < bv ? -1 : av > bv ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
}

function signature(c: S3Credentials, when: string, canonicalRequest: string): { scope: string; sig: string } {
  const day = when.slice(0, 8);
  const scope = `${day}/${c.region}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", when, scope, sha256Hex(canonicalRequest)].join("\n");
  return { scope, sig: createHmac("sha256", signingKey(c, day)).update(toSign).digest("hex") };
}

/** Headers for a signed request. `headers` must not include host; it is taken from the URL. */
export function signHeaders(
  c: S3Credentials,
  req: { method: string; url: string; headers?: Record<string, string>; payloadHash?: string; now?: Date }
): Record<string, string> {
  const url = new URL(req.url);
  const when = amzDate(req.now ?? new Date());
  const payloadHash = req.payloadHash ?? EMPTY_SHA256;
  const all: Record<string, string> = { ...lower(req.headers ?? {}), host: url.host, "x-amz-content-sha256": payloadHash, "x-amz-date": when };
  const names = Object.keys(all).sort();
  const canonical = [
    req.method.toUpperCase(),
    uriEncode(decodeURIComponent(url.pathname), true),
    canonicalQuery(url.searchParams),
    names.map((n) => `${n}:${all[n].trim().replace(/\s+/g, " ")}\n`).join(""),
    names.join(";"),
    payloadHash,
  ].join("\n");
  const { scope, sig } = signature(c, when, canonical);
  const { host: _host, ...rest } = all;
  return { ...rest, authorization: `AWS4-HMAC-SHA256 Credential=${c.accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${sig}` };
}

/** A presigned GET link that works for `expiresIn` seconds (at most 7 days) without any header. */
export function presignGet(
  c: S3Credentials,
  url: string,
  opts: { expiresIn: number; now?: Date; query?: Record<string, string> }
): string {
  const u = new URL(url);
  const when = amzDate(opts.now ?? new Date());
  for (const [k, v] of Object.entries(opts.query ?? {})) u.searchParams.set(k, v);
  u.searchParams.set("X-Amz-Algorithm", "AWS4-HMAC-SHA256");
  u.searchParams.set("X-Amz-Credential", `${c.accessKeyId}/${when.slice(0, 8)}/${c.region}/s3/aws4_request`);
  u.searchParams.set("X-Amz-Date", when);
  u.searchParams.set("X-Amz-Expires", String(Math.min(Math.max(1, Math.floor(opts.expiresIn)), 604800)));
  u.searchParams.set("X-Amz-SignedHeaders", "host");
  const canonical = ["GET", uriEncode(decodeURIComponent(u.pathname), true), canonicalQuery(u.searchParams), `host:${u.host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const { sig } = signature(c, when, canonical);
  return `${u.origin}${uriEncode(decodeURIComponent(u.pathname), true)}?${canonicalQuery(u.searchParams)}&X-Amz-Signature=${sig}`;
}

function lower(h: Record<string, string>) {
  return Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), v]));
}
