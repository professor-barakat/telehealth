import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { aiHealth } from "@/server/ai/monitor";

// T-036: per-service health from output metadata only.
describe("AI monitor health (T-036)", () => {
  it("counts failures, fallbacks, reviews, latency and flags per service", async () => {
    const svc = `test_service_${Date.now().toString(36)}`;
    const base = { serviceType: svc, provider: "mock", model: "m", content: {}, sources: [], promptVersion: `${svc}@abc` };
    await db.aIOutput.createMany({
      data: [
        { ...base, confidence: 0.9, latencyMs: 100, reviewStatus: "approved" },
        { ...base, confidence: 0.3, latencyMs: 300, reviewStatus: "edited", fallbackUsed: true, redactions: 2 },
        { ...base, confidence: 0.6, latencyMs: 200, reviewStatus: "rejected", guardrailFlags: [{ rule: "x" }] },
        { ...base, status: "failed", error: "boom" },
      ],
    });
    const h = (await aiHealth(30)).find((x) => x.serviceType === svc)!;
    expect(h).toMatchObject({
      calls: 4, failed: 1, fallback: 1, lowConfidence: 1, reviewed: 3, approved: 1, edited: 1, rejected: 1,
      p50LatencyMs: 200, p90LatencyMs: 300, flagged: 1, redactions: 2, promptVersions: [`${svc}@abc`],
    });
    expect(h.avgConfidence).toBe(0.6);
  });
});
