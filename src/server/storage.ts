import "server-only";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { createHmac, timingSafeEqual } from "node:crypto";
import { ApiError } from "./http";
import { presignGet, sha256Hex, signHeaders, type S3Credentials } from "@/lib/sigv4";

/**
 * T-007: where uploaded files live.
 *  - "local" (default): a folder outside /public (UPLOAD_DIR). Fine for one server and for demos.
 *  - "s3": any S3-compatible bucket (AWS S3, Cloudflare R2, MinIO). Needed once there is more than
 *    one app server. Requests are signed with SigV4 in src/lib/sigv4.ts, so no SDK is installed.
 * Both drivers hand out short-lived signed links, so a phone app or a partner can fetch a file
 * without a session cookie, and only for a few minutes.
 */
export interface ObjectStore {
  readonly driver: "local" | "s3";
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
  signedUrl(key: string, opts: { expiresIn: number; fileName: string; contentType: string; now?: Date }): string;
}

export const SIGNED_LINK_SECONDS = 300;

function safeKey(key: string): string {
  if (!key || key.startsWith("/") || key.split(/[\\/]/).some((p) => p === ".." || p === "")) throw new ApiError(400, "Bad path");
  return key.replace(/\\/g, "/");
}

// ── local folder ───────────────────────────────────────────

function linkSecret(): string {
  const s = process.env.FILE_LINK_SECRET || process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") throw new Error("FILE_LINK_SECRET or SESSION_SECRET must be set in production");
  return "dev-only-insecure-file-link-secret-change-me!!";
}

const b64url = (s: string) => Buffer.from(s, "utf8").toString("base64url");

function linkSig(token: string, exp: number): string {
  return createHmac("sha256", linkSecret()).update(`file-link:${token}:${exp}`).digest("base64url");
}

/** Reads a local signed link back. Returns the key, file name and type, or throws 403. */
export function verifyLocalLink(token: string, exp: string | null, sig: string | null, now = new Date()) {
  const expiry = Number(exp);
  if (!sig || !Number.isFinite(expiry) || expiry * 1000 < now.getTime()) throw new ApiError(403, "Link expired or invalid");
  const want = Buffer.from(linkSig(token, expiry));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) throw new ApiError(403, "Link expired or invalid");
  let parsed: { k: string; n: string; t: string };
  try { parsed = JSON.parse(Buffer.from(token, "base64url").toString("utf8")); } catch { throw new ApiError(403, "Link expired or invalid"); }
  return { key: safeKey(parsed.k), fileName: parsed.n, contentType: parsed.t };
}

export class LocalStore implements ObjectStore {
  readonly driver = "local" as const;
  constructor(readonly dir: string) {}
  private abs(key: string) {
    const abs = path.resolve(/*turbopackIgnore: true*/ this.dir, safeKey(key));
    if (!abs.startsWith(this.dir + path.sep)) throw new ApiError(400, "Bad path");
    return abs;
  }
  async put(key: string, body: Buffer, _contentType?: string) {
    const abs = this.abs(key);
    await mkdir(path.dirname(abs), { recursive: true });
    await writeFile(abs, body);
  }
  get(key: string) { return readFile(this.abs(key)); }
  async remove(key: string) { await unlink(this.abs(key)).catch(() => undefined); }
  signedUrl(key: string, opts: { expiresIn: number; fileName: string; contentType: string; now?: Date }) {
    const token = b64url(JSON.stringify({ k: safeKey(key), n: opts.fileName, t: opts.contentType }));
    const exp = Math.floor((opts.now ?? new Date()).getTime() / 1000) + opts.expiresIn;
    return `/api/files/${token}?exp=${exp}&sig=${linkSig(token, exp)}`;
  }
}

// ── S3-compatible bucket ───────────────────────────────────

export interface S3Config extends S3Credentials { endpoint: string; bucket: string; pathStyle: boolean }

export class S3Store implements ObjectStore {
  readonly driver = "s3" as const;
  constructor(readonly cfg: S3Config, private readonly fetcher: typeof fetch = fetch) {}
  objectUrl(key: string): string {
    const ep = new URL(this.cfg.endpoint);
    const k = safeKey(key).split("/").map(encodeURIComponent).join("/");
    return this.cfg.pathStyle ? `${ep.origin}/${this.cfg.bucket}/${k}` : `${ep.protocol}//${this.cfg.bucket}.${ep.host}/${k}`;
  }
  private async send(method: string, key: string, body?: Buffer, headers: Record<string, string> = {}) {
    const url = this.objectUrl(key);
    const signed = signHeaders(this.cfg, { method, url, headers, payloadHash: body ? sha256Hex(body) : undefined });
    const res = await this.fetcher(url, { method, headers: signed, body: body ? new Uint8Array(body) : undefined });
    if (res.status === 404 && method === "GET") throw new ApiError(404, "File not found");
    if (!res.ok && !(method === "DELETE" && res.status === 404)) throw new ApiError(502, `Storage ${method} failed (${res.status})`);
    return res;
  }
  async put(key: string, body: Buffer, contentType: string) {
    // Encrypted at rest by the bucket (SSE-S3); clinical files are never public.
    await this.send("PUT", key, body, { "content-type": contentType, "x-amz-server-side-encryption": "AES256" });
  }
  async get(key: string) { return Buffer.from(await (await this.send("GET", key)).arrayBuffer()); }
  async remove(key: string) { await this.send("DELETE", key); }
  signedUrl(key: string, opts: { expiresIn: number; fileName: string; contentType: string; now?: Date }) {
    return presignGet(this.cfg, this.objectUrl(key), {
      expiresIn: opts.expiresIn,
      now: opts.now,
      query: { "response-content-disposition": `inline; filename="${encodeURIComponent(opts.fileName)}"`, "response-content-type": opts.contentType },
    });
  }
}

// ── choose from the environment ────────────────────────────

export const UPLOAD_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || "./uploads");

export function storeFromEnv(env: NodeJS.ProcessEnv = process.env): ObjectStore {
  if ((env.STORAGE_DRIVER ?? "local").toLowerCase() !== "s3") return new LocalStore(UPLOAD_DIR);
  const need = ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"].filter((k) => !env[k]);
  if (need.length) throw new Error(`STORAGE_DRIVER=s3 needs ${need.join(", ")}`);
  return new S3Store({
    endpoint: env.S3_ENDPOINT!, bucket: env.S3_BUCKET!, region: env.S3_REGION || "us-east-1",
    accessKeyId: env.S3_ACCESS_KEY_ID!, secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
    pathStyle: (env.S3_FORCE_PATH_STYLE ?? "false").toLowerCase() === "true",
  });
}

let store: ObjectStore | null = null;
export function objectStore(): ObjectStore {
  return (store ??= storeFromEnv());
}
