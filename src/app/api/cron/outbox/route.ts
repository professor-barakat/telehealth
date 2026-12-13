import { timingSafeEqual } from "node:crypto";
import { processOutbox } from "@/server/outbox";

// T-008: the scheduler (cron, Kubernetes CronJob or Vercel Cron) calls this every minute with
// "Authorization: Bearer $CRON_SECRET". Without CRON_SECRET set, the route stays closed.
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const ok = !!secret && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret));
  if (!ok) return Response.json({ error: "unauthorized" }, { status: 401 });
  return Response.json(await processOutbox());
}
