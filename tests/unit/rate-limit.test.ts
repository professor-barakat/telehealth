import { describe, expect, it } from "vitest";
import { RateLimiter, rateLimitEnabled } from "@/lib/rate-limit";

const t0 = Date.parse("2026-12-13T10:00:00Z");

describe("request limits (T-076)", () => {
  it("allows 10 sign-in attempts a minute from one address, then asks to wait", () => {
    const rl = new RateLimiter();
    const call = (now = t0) => rl.check({ path: "/api/auth/login", method: "POST", ip: "41.33.1.1", userId: null }, now);
    for (let i = 0; i < 10; i++) expect(call().allowed).toBe(true);
    const blocked = call();
    expect(blocked).toMatchObject({ allowed: false, rule: "sign-in", remaining: 0 });
    expect(blocked.retryAfterSec).toBe(6);
    // Another address is not affected, and the bucket refills over the minute.
    expect(rl.check({ path: "/api/auth/login", method: "POST", ip: "41.33.1.2", userId: null }, t0).allowed).toBe(true);
    expect(call(t0 + 6_000).allowed).toBe(true);
  });

  it("counts the versioned mobile sign-in in the same bucket", () => {
    const rl = new RateLimiter();
    for (let i = 0; i < 10; i++) rl.check({ path: "/api/v1/auth/token", method: "POST", ip: "1.1.1.1", userId: null }, t0);
    expect(rl.check({ path: "/api/auth/login", method: "POST", ip: "1.1.1.1", userId: null }, t0).allowed).toBe(false);
  });

  it("limits AI calls per signed-in user, wherever they connect from", () => {
    const rl = new RateLimiter();
    for (let i = 0; i < 30; i++) expect(rl.check({ path: "/api/triage", method: "POST", ip: `10.0.0.${i}`, userId: "u1" }, t0).allowed).toBe(true);
    expect(rl.check({ path: "/api/documents/abc/extract", method: "POST", ip: "10.0.1.1", userId: "u1" }, t0)).toMatchObject({ allowed: false, rule: "ai" });
    expect(rl.check({ path: "/api/triage", method: "POST", ip: "10.0.0.1", userId: "u2" }, t0).allowed).toBe(true);
    // Reading AI results is ordinary traffic.
    expect(rl.check({ path: "/api/triage", method: "GET", ip: "10.0.0.1", userId: "u1" }, t0).rule).toBe("api");
  });

  it("leaves pages alone and can be switched off", () => {
    expect(new RateLimiter().check({ path: "/login", method: "GET", ip: "1.1.1.1", userId: null }, t0).rule).toBeNull();
    expect(rateLimitEnabled({ RATE_LIMIT: "off" })).toBe(false);
    expect(rateLimitEnabled({})).toBe(true);
  });

  it("forgets the oldest callers when memory fills up", () => {
    const rl = new RateLimiter(undefined, 3);
    for (const ip of ["a", "b", "c", "d"]) rl.check({ path: "/api/x", method: "GET", ip, userId: null }, t0);
    expect((rl as unknown as { buckets: Map<string, unknown> }).buckets.size).toBe(3);
  });
});
