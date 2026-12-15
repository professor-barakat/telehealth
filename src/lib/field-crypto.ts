// T-131: national IDs are encrypted at rest.
//
// The scheme is deterministic authenticated encryption: AES-256-GCM with a synthetic IV, the IV
// being an HMAC of the value. The same national ID always encrypts to the same text, so the
// unique index and exact lookups ("find the patient with this ID") keep working on the
// encrypted column. It reveals only whether two rows hold the same ID, which the unique index
// needs anyway. Anyone reading the database file or a backup without the key sees no IDs.
//
// Keys: FIELD_ENCRYPTION_KEYS="v2:<64 hex>,v1:<64 hex>". The first key encrypts; every listed key
// can decrypt. Rotation is: add a new key first, run `npm run rotate-field-key`, then remove the old.
import { createCipheriv, createDecipheriv, createHmac, hkdfSync } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";

const PREFIX = "enc";
type Key = { id: string; enc: Buffer; mac: Buffer };

const DEV_KEY = "0".repeat(56) + "deadbeef"; // dev and tests only; production refuses to start without a real key

function derive(id: string, hex: string): Key {
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error(`FIELD_ENCRYPTION_KEYS: key "${id}" must be 64 hex characters`);
  const master = Buffer.from(hex, "hex");
  const enc = Buffer.from(hkdfSync("sha256", master, Buffer.alloc(0), "telehealth field enc", 32));
  const mac = Buffer.from(hkdfSync("sha256", master, Buffer.alloc(0), "telehealth field siv", 32));
  return { id, enc, mac };
}

let cache: { raw: string | undefined; keys: Key[] } | null = null;

export function keyring(raw = process.env.FIELD_ENCRYPTION_KEYS): Key[] {
  if (cache && cache.raw === raw) return cache.keys;
  let keys: Key[];
  if (!raw?.trim()) {
    if (process.env.NODE_ENV === "production") throw new Error("FIELD_ENCRYPTION_KEYS must be set in production");
    keys = [derive("dev", DEV_KEY)];
  } else {
    keys = raw.split(",").map((s) => s.trim()).filter(Boolean).map((s) => {
      const [id, hex] = s.split(":");
      if (!id || !hex || !/^\w+$/.test(id)) throw new Error("FIELD_ENCRYPTION_KEYS: use id:hex pairs separated by commas");
      return derive(id, hex);
    });
    if (new Set(keys.map((k) => k.id)).size !== keys.length) throw new Error("FIELD_ENCRYPTION_KEYS: key ids must be unique");
  }
  cache = { raw, keys };
  return keys;
}

export function isEncrypted(v: unknown): v is string {
  return typeof v === "string" && v.startsWith(`${PREFIX}:`) && v.split(":").length === 5;
}

/** Encrypts with the current key. Already-encrypted values are returned unchanged. */
export function encryptField(plain: string, keys = keyring()): string {
  if (isEncrypted(plain)) return plain;
  const k = keys[0];
  const iv = createHmac("sha256", k.mac).update(plain, "utf8").digest().subarray(0, 12);
  const c = createCipheriv("aes-256-gcm", k.enc, iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [PREFIX, k.id, iv.toString("base64url"), ct.toString("base64url"), c.getAuthTag().toString("base64url")].join(":");
}

/** Decrypts with whichever key wrote it. Plain (older, not yet migrated) values pass through. */
export function decryptField(value: string, keys = keyring()): string {
  if (!isEncrypted(value)) return value;
  const [, id, iv, ct, tag] = value.split(":");
  const k = keys.find((x) => x.id === id);
  if (!k) throw new Error(`No key "${id}" in FIELD_ENCRYPTION_KEYS to read an encrypted field`);
  const d = createDecipheriv("aes-256-gcm", k.enc, Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
}

/** Which key id wrote a value (null for plain text). */
export function keyIdOf(value: string): string | null {
  return isEncrypted(value) ? value.split(":")[1] : null;
}

// ── Prisma wiring ──────────────────────────────────────────────────────────────────────────────

/** Fields that are encrypted wherever they appear in a query (only PatientProfile has it). */
export const ENCRYPTED_FIELDS = new Set(["nationalId"]);
/** JSON columns hold copies of source files (import previews, quarantine). Leave them alone. */
const JSON_FIELDS = new Set(["allergies", "areas", "chronicConditions", "content", "counts", "currentMedications", "events", "guardrailFlags", "icd10", "mapping", "moved", "payload", "preview", "raw", "redFlags", "safetyAlerts", "scopes", "sources", "workDays"]);

function encValue(v: unknown): unknown {
  if (typeof v === "string") return encryptField(v);
  if (Array.isArray(v)) return v.map(encValue);
  if (v && typeof v === "object") {
    // filter objects such as { in: [...] }, { equals: "..." }, { not: "..." }, { set: "..." }
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ["in", "notIn", "equals", "not", "set"].includes(k) ? encValue(x) : x]));
  }
  return v;
}

/** Walks query arguments (where, data, nested creates) and encrypts the protected fields. */
export function encryptArgs(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(encryptArgs);
  if (!node || typeof node !== "object" || node instanceof Date || Buffer.isBuffer(node)) return node;
  // Only plain objects are query arguments. Anything else (Prisma's Sql template, Decimal) is passed as is:
  // copying it into a plain object would drop its getters and break the query.
  const proto = Object.getPrototypeOf(node);
  if (proto !== Object.prototype && proto !== null) return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node)) {
    if (ENCRYPTED_FIELDS.has(k)) out[k] = encValue(v);
    else if (JSON_FIELDS.has(k)) out[k] = v;
    else out[k] = encryptArgs(v);
  }
  return out;
}

/** Walks query results and decrypts every encrypted string, at any depth. */
export function decryptResult(node: unknown): unknown {
  if (typeof node === "string") return isEncrypted(node) ? decryptField(node) : node;
  if (Array.isArray(node)) return node.map(decryptResult);
  if (!node || typeof node !== "object" || node instanceof Date || Buffer.isBuffer(node)) return node;
  const proto = Object.getPrototypeOf(node);
  if (proto !== Object.prototype && proto !== null) return node; // Decimal and other value types
  for (const [k, v] of Object.entries(node)) (node as Record<string, unknown>)[k] = decryptResult(v);
  return node;
}

/**
 * Adds the encryption to a Prisma client. Used by the app (src/server/db.ts) and by the seed and
 * maintenance scripts, so no code path writes a national ID in plain text.
 */
export const fieldEncryption = Prisma.defineExtension({
  name: "field-encryption",
  query: {
    async $allOperations({ operation, args, query }) {
      // Raw SQL ($queryRaw, $executeRaw and their Unsafe forms) carries its own values; leave them untouched.
      if (operation.startsWith("$")) return decryptResult(await query(args));
      return decryptResult(await query(encryptArgs(args) as typeof args));
    },
  },
});
