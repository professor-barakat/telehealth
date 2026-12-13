// T-106: partner API keys. Format: thk_<8 hex prefix>_<40 hex secret>. Only a sha256 hash is stored,
// and the prefix lets the server find the row without scanning every key.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const API_SCOPES = ["hl7:write", "webhooks:manage"] as const;
export type ApiScope = (typeof API_SCOPES)[number];

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function generateApiKey(): { key: string; prefix: string; hash: string } {
  const prefix = `thk_${randomBytes(4).toString("hex")}`;
  const key = `${prefix}_${randomBytes(20).toString("hex")}`;
  return { key, prefix, hash: hashKey(key) };
}

export function keyPrefix(key: string): string | null {
  const m = key.match(/^(thk_[0-9a-f]{8})_[0-9a-f]{40}$/);
  return m ? m[1] : null;
}

export function keyMatches(key: string, storedHash: string): boolean {
  const a = Buffer.from(hashKey(key), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Reads the key from "Authorization: Bearer …" or "X-Api-Key". */
export function keyFromHeaders(headers: Headers): string | null {
  const auth = headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  return headers.get("x-api-key")?.trim() || null;
}
