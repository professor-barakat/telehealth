import { createHash } from "node:crypto";

/**
 * T-047: tamper-evident audit log. Each entry stores the hash of the entry before it, and its own
 * hash covers its fields plus that previous hash. Editing, deleting or reordering any past entry
 * breaks every hash after it, which verifyChain reports.
 */
export interface ChainFields {
  seq: number;
  userId: string | null;
  action: string;
  resource: string;
  resourceId: string | null;
  details: string | null;
  ipAddress: string | null;
  createdAt: Date | string;
}

export const GENESIS_HASH = "0".repeat(64);

export function entryHash(prevHash: string, e: ChainFields): string {
  const createdAt = e.createdAt instanceof Date ? e.createdAt.toISOString() : new Date(e.createdAt).toISOString();
  const canonical = JSON.stringify([e.seq, e.userId, e.action, e.resource, e.resourceId, e.details, e.ipAddress, createdAt]);
  return createHash("sha256").update(prevHash).update("|").update(canonical).digest("hex");
}

export interface ChainEntry extends ChainFields {
  prevHash: string | null;
  hash: string | null;
}

export interface ChainReport {
  ok: boolean;
  checked: number;
  firstBadSeq: number | null;
  reason: string | null;
}

/** Entries must be sorted by seq. Entries written before the chain existed (seq null) are skipped by the caller. */
export function verifyChain(entries: ChainEntry[]): ChainReport {
  let prev = GENESIS_HASH;
  let expectedSeq = entries.length ? entries[0].seq : 1;
  for (const e of entries) {
    if (e.seq !== expectedSeq) return { ok: false, checked: e.seq - 1, firstBadSeq: expectedSeq, reason: "missing or reordered entry" };
    if (e.prevHash !== prev) return { ok: false, checked: e.seq - 1, firstBadSeq: e.seq, reason: "previous hash does not match" };
    if (entryHash(prev, e) !== e.hash) return { ok: false, checked: e.seq - 1, firstBadSeq: e.seq, reason: "entry was changed" };
    prev = e.hash;
    expectedSeq += 1;
  }
  return { ok: true, checked: entries.length, firstBadSeq: null, reason: null };
}
