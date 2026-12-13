import { describe, expect, it, vi } from "vitest";
import { formatLine } from "@/lib/log";
import { metrics, renderMetrics, routeLabel } from "@/lib/metrics";

vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), connection: async () => undefined }));

describe("structured logs (T-027)", () => {
  it("writes one JSON line and masks identifiers anywhere in it", () => {
    const line = JSON.parse(formatLine("error", "lookup failed for 29001011234567", { phone: "01012345678", nested: { email: "a@b.com" } }, new Date("2026-12-13T10:00:00Z")));
    expect(line).toMatchObject({ time: "2026-12-13T10:00:00.000Z", level: "error" });
    const text = JSON.stringify(line);
    expect(text).not.toContain("29001011234567");
    expect(text).not.toContain("01012345678");
    expect(text).not.toContain("a@b.com");
  });

  it("keeps the message of an error but only the top of its stack", () => {
    const line = JSON.parse(formatLine("error", "x", { err: new Error("boom") }));
    expect(line.err.message).toBe("boom");
    expect(line.err.stack.split("\n").length).toBeLessThanOrEqual(6);
  });
});

describe("metrics (T-027)", () => {
  it("folds ids out of route labels", () => {
    expect(routeLabel("/api/documents/cmj4k2abcdefghijklmnopqrs/file")).toBe("/api/documents/:id/file");
    expect(routeLabel("/api/rx/verify/RX-2026-AB12CD34")).toBe("/api/rx/verify/:id");
    expect(routeLabel("/api/doctor/queue")).toBe("/api/doctor/queue");
  });

  it("renders counters and histograms in Prometheus format", () => {
    metrics.httpRequests.inc({ route: "/api/x", method: "GET", status: "200" });
    metrics.httpDuration.observe({ route: "/api/x", method: "GET" }, 0.03);
    const text = renderMetrics();
    expect(text).toContain('telehealth_http_requests_total{method="GET",route="/api/x",status="200"} 1');
    expect(text).toContain('telehealth_http_request_duration_seconds_bucket{method="GET",route="/api/x",le="0.025"} 0');
    expect(text).toContain('telehealth_http_request_duration_seconds_bucket{method="GET",route="/api/x",le="0.05"} 1');
    expect(text).toContain('telehealth_http_request_duration_seconds_count{method="GET",route="/api/x"} 1');
  });

  it("gives every API answer a request id and counts it", async () => {
    const { handle } = await import("@/server/http");
    const route = handle(async (_req: Request) => new Response("ok"));
    const res = await route(new Request("http://localhost/api/demo/ping", { headers: { "x-request-id": "abc-12345678" } }));
    expect(res.headers.get("x-request-id")).toBe("abc-12345678");
    const failing = handle(async (_req: Request): Promise<Response> => { throw new Error("db down"); });
    const err = await failing(new Request("http://localhost/api/demo/fail"));
    expect(err.status).toBe(500);
    const body = await err.json();
    expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(renderMetrics()).toContain('route="/api/demo/fail",status="500"');
  });

  it("serves metrics only with the scrape token", async () => {
    const { GET } = await import("@/app/api/metrics/route");
    process.env.METRICS_TOKEN = "scrape-token-1234567890";
    expect((await GET(new Request("http://localhost/api/metrics"))).status).toBe(401);
    const ok = await GET(new Request("http://localhost/api/metrics", { headers: { authorization: "Bearer scrape-token-1234567890" } }));
    expect(ok.status).toBe(200);
    expect(await ok.text()).toContain("telehealth_http_requests_total");
    delete process.env.METRICS_TOKEN;
    expect((await GET(new Request("http://localhost/api/metrics"))).status).toBe(403);
  });
});
