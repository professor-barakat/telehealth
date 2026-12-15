// T-141: the health check and the outbox numbers the on-call runbooks rely on.
import { describe, expect, it, vi } from "vitest";
// Route handlers call next/server's connection(), which needs a real request scope.
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), connection: async () => undefined }));
import { db } from "@/server/db";
import { outboxGauges } from "@/server/health";

describe("health check (T-141)", () => {
  it("answers 200 with no details when the database answers", async () => {
    const { GET } = await import("@/app/api/health/route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", checks: { database: "ok" } });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});

describe("outbox gauges (T-141)", () => {
  it("counts waiting messages and the age of the oldest", async () => {
    const before = await db.outboxMessage.count({ where: { status: "pending" } });
    const old = new Date(Date.now() - 3600_000);
    await db.outboxMessage.create({ data: { channel: "sms", topic: "test.health", target: "x", payload: {}, createdAt: old } });
    const text = await outboxGauges(new Date());
    expect(text).toContain(`telehealth_outbox_messages{status="pending"} ${before + 1}`);
    const age = Number(/telehealth_outbox_oldest_pending_seconds (\d+)/.exec(text)![1]);
    expect(age).toBeGreaterThanOrEqual(3600);
  });
});
