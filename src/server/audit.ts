import "server-only";
import { db } from "./db";
import { GENESIS_HASH, entryHash, verifyChain, type ChainReport } from "@/lib/audit-chain";
import { log } from "@/lib/log";

// Writes are queued so each entry links to the one before it (one writer per process).
// The unique seq column catches the rare race between processes; the write is then retried.
let queue: Promise<unknown> = Promise.resolve();

async function appendEntry(data: { userId: string | null; action: string; resource: string; resourceId: string | null; details: string | null; ipAddress: string | null }) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const last = await db.auditLog.findFirst({ where: { seq: { not: null } }, orderBy: { seq: "desc" }, select: { seq: true, hash: true } });
    const seq = (last?.seq ?? 0) + 1;
    const prevHash = last?.hash ?? GENESIS_HASH;
    const createdAt = new Date();
    const hash = entryHash(prevHash, { seq, ...data, createdAt });
    try {
      return await db.auditLog.create({ data: { ...data, seq, prevHash, hash, createdAt } });
    } catch (e) {
      if (attempt === 2) throw e;
    }
  }
}

export async function audit(
  userId: string | null,
  action: string,
  resource: string,
  resourceId?: string | null,
  details?: string,
  ipAddress?: string | null
) {
  const data = { userId, action, resource, resourceId: resourceId ?? null, details: details ?? null, ipAddress: ipAddress ?? null };
  const run = queue.then(() => appendEntry(data));
  queue = run.catch(() => undefined);
  try {
    await run;
  } catch (e) {
    log.error("audit log failed", { err: e }); // never block the clinical action on logging
  }
}

/** Re-computes the whole chain. Used by the admin audit page and by tests. */
export async function verifyAuditChain(): Promise<ChainReport> {
  await queue;
  const entries = await db.auditLog.findMany({
    where: { seq: { not: null } },
    orderBy: { seq: "asc" },
    select: { seq: true, userId: true, action: true, resource: true, resourceId: true, details: true, ipAddress: true, createdAt: true, prevHash: true, hash: true },
  });
  return verifyChain(entries.map((e) => ({ ...e, seq: e.seq as number })));
}

export async function notify(userId: string, title: string, message: string, type = "system") {
  await db.notification.create({ data: { userId, title, message, type } });
  try {
    // T-069: a copy goes to SMS / e-mail through the outbox (title only, never clinical details).
    const { enqueueUserNotification } = await import("./outbox");
    await enqueueUserNotification(userId, type, title);
  } catch (e) {
    log.error("notification copy failed", { err: e }); // in-app notification is already saved
  }
}
