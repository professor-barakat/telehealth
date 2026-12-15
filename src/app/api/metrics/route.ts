import { timingSafeEqual } from "node:crypto";
import { handle, ApiError } from "@/server/http";
import { renderMetrics } from "@/lib/metrics";
import { outboxGauges } from "@/server/health";

// T-027: Prometheus scrape endpoint. Needs METRICS_TOKEN as a Bearer token; off when it isn't set.
export const GET = handle(async (req: Request) => {
  const want = process.env.METRICS_TOKEN;
  const got = req.headers.get("authorization")?.replace(/^Bearer /i, "") ?? "";
  if (!want || want.length < 16) throw new ApiError(403, "Metrics are not enabled");
  if (got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) throw new ApiError(401, "Bad metrics token");
  return new Response(renderMetrics() + (await outboxGauges()), { headers: { "Content-Type": "text/plain; version=0.0.4", "Cache-Control": "no-store" } });
});
