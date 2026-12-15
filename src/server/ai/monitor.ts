import "server-only";
// T-036: AI monitor v2. Per-service health over a time window, built only from output metadata
// (never the clinical content): volume, failures, fallback use, confidence, how doctors reviewed
// the drafts, latency, guardrail flags and removed identifiers, plus token use since the server started.
import { db } from "../db";
import { metrics } from "@/lib/metrics";

export interface ServiceHealth {
  serviceType: string;
  calls: number;
  failed: number;
  fallback: number;
  avgConfidence: number | null;
  lowConfidence: number;
  reviewed: number;
  approved: number;
  edited: number;
  rejected: number;
  p50LatencyMs: number | null;
  p90LatencyMs: number | null;
  flagged: number;
  redactions: number;
  promptVersions: string[];
}

function percentile(sorted: number[], p: number): number | null {
  if (!sorted.length) return null;
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

export async function aiHealth(days = 30, now = new Date()): Promise<ServiceHealth[]> {
  const rows = await db.aIOutput.findMany({
    where: { createdAt: { gte: new Date(now.getTime() - days * 86400_000) } },
    select: { serviceType: true, status: true, fallbackUsed: true, confidence: true, reviewStatus: true, latencyMs: true, guardrailFlags: true, redactions: true, promptVersion: true },
  });
  const by = new Map<string, typeof rows>();
  for (const r of rows) by.set(r.serviceType, [...(by.get(r.serviceType) ?? []), r]);
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([serviceType, rs]) => {
    const conf = rs.map((r) => r.confidence).filter((c): c is number => c != null);
    const lat = rs.map((r) => r.latencyMs).filter((l): l is number => l != null).sort((a, b) => a - b);
    const count = (s: string) => rs.filter((r) => r.reviewStatus === s).length;
    return {
      serviceType,
      calls: rs.length,
      failed: rs.filter((r) => r.status === "failed").length,
      fallback: rs.filter((r) => r.fallbackUsed).length,
      avgConfidence: conf.length ? Math.round((conf.reduce((s, c) => s + c, 0) / conf.length) * 100) / 100 : null,
      lowConfidence: conf.filter((c) => c < 0.5).length,
      reviewed: rs.filter((r) => r.reviewStatus !== "pending").length,
      approved: count("approved"), edited: count("edited"), rejected: count("rejected"),
      p50LatencyMs: percentile(lat, 50), p90LatencyMs: percentile(lat, 90),
      flagged: rs.filter((r) => Array.isArray(r.guardrailFlags) && r.guardrailFlags.length > 0).length,
      redactions: rs.reduce((s, r) => s + r.redactions, 0),
      promptVersions: [...new Set(rs.map((r) => r.promptVersion).filter((v): v is string => !!v))],
    };
  });
}

/** Token use per service since this server started (from the in-memory metrics). */
export function tokenUse(): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const [k, v] of metrics.aiTokens.values) {
    const service = /service="([^"]*)"/.exec(k)?.[1] ?? "unknown";
    const kind = /kind="([^"]*)"/.exec(k)?.[1] ?? "unknown";
    (out[service] ??= {})[kind] = v;
  }
  return out;
}
