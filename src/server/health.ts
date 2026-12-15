import "server-only";
// T-141: what a load balancer and the on-call person need to see quickly.
// - checkHealth: is the database answering? Used by GET /api/health (no sign-in, no details).
// - outboxGauges: how many outside messages wait or have died, and how long the oldest has waited.
//   Added to /api/metrics so an alert can fire when the outbox worker stops.
import { db } from "@/server/db";

export async function checkHealth(timeoutMs = 2000): Promise<{ ok: boolean; database: "ok" | "down" }> {
  try {
    await Promise.race([
      db.$queryRaw`SELECT 1`,
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), timeoutMs)),
    ]);
    return { ok: true, database: "ok" };
  } catch {
    return { ok: false, database: "down" };
  }
}

export async function outboxGauges(now = new Date()): Promise<string> {
  const counts = await db.outboxMessage.groupBy({ by: ["status"], _count: { _all: true } });
  const oldest = await db.outboxMessage.findFirst({ where: { status: "pending" }, orderBy: { createdAt: "asc" }, select: { createdAt: true } });
  const byStatus = new Map(counts.map((c) => [c.status, c._count._all]));
  const lines = [
    "# HELP telehealth_outbox_messages Outside messages (webhooks, SMS, e-mail) by status",
    "# TYPE telehealth_outbox_messages gauge",
    ...["pending", "dead", "sent"].map((s) => `telehealth_outbox_messages{status="${s}"} ${byStatus.get(s) ?? 0}`),
    "# HELP telehealth_outbox_oldest_pending_seconds Age of the oldest message still waiting to go out",
    "# TYPE telehealth_outbox_oldest_pending_seconds gauge",
    `telehealth_outbox_oldest_pending_seconds ${oldest ? Math.max(0, Math.round((now.getTime() - oldest.createdAt.getTime()) / 1000)) : 0}`,
  ];
  return lines.join("\n") + "\n";
}
