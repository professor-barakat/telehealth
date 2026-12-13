/**
 * T-076: request limits, applied in src/proxy.ts before any route runs.
 * A token bucket per (rule, caller): the bucket holds `limit` requests and refills evenly over
 * `windowSec`. Sign-in routes are limited per IP address; AI routes per signed-in user, because
 * each call costs money; everything else gets a generous per-user or per-IP ceiling.
 *
 * Buckets live in this server's memory. With more than one app server, put the same limits in
 * the gateway or load balancer in front (see docs/rate-limits.md).
 */
export interface LimitRule { name: string; limit: number; windowSec: number; by: "ip" | "user"; match: (path: string, method: string) => boolean }

const r = (re: RegExp) => (path: string) => re.test(path);

export const LIMIT_RULES: LimitRule[] = [
  { name: "sign-in", limit: 10, windowSec: 60, by: "ip", match: (p, m) => m === "POST" && r(/^\/api\/(auth\/(login|register|mfa|otp\/request|otp\/verify)|auth\/token)$/)(p) },
  {
    name: "ai", limit: 30, windowSec: 60, by: "user",
    match: (p, m) => m === "POST" && r(/^\/api\/(triage|chat|intake\/structure|soap\/generate|doctor\/brief\/[^/]+|consultations\/[^/]+\/live-summary|documents\/[^/]+\/(extract|analyze)|doctor\/patients\/[^/]+\/qa)$/)(p),
  },
  { name: "public-check", limit: 60, windowSec: 60, by: "ip", match: (p) => r(/^\/api\/(rx\/verify|files)\//)(p) },
  { name: "api", limit: 600, windowSec: 60, by: "user", match: (p) => p.startsWith("/api/") },
];

export interface LimitResult { allowed: boolean; rule: string | null; limit: number; remaining: number; retryAfterSec: number }

interface Bucket { tokens: number; at: number }

export class RateLimiter {
  private buckets = new Map<string, Bucket>();
  constructor(private readonly rules: LimitRule[] = LIMIT_RULES, private readonly maxKeys = 50_000) {}

  check(req: { path: string; method: string; ip: string | null; userId: string | null }, now = Date.now()): LimitResult {
    // /api/v1/... is the same API under a version prefix (T-086).
    const path = req.path.replace(/^\/api\/v1\//, "/api/");
    const rule = this.rules.find((x) => x.match(path, req.method.toUpperCase()));
    if (!rule) return { allowed: true, rule: null, limit: 0, remaining: 0, retryAfterSec: 0 };
    // An AI or general call from someone not signed in is counted against their IP address.
    const who = rule.by === "user" && req.userId ? `u:${req.userId}` : `ip:${req.ip ?? "unknown"}`;
    const key = `${rule.name}|${who}`;
    const perMs = rule.limit / (rule.windowSec * 1000);
    const b = this.buckets.get(key) ?? { tokens: rule.limit, at: now };
    b.tokens = Math.min(rule.limit, b.tokens + (now - b.at) * perMs);
    b.at = now;
    const allowed = b.tokens >= 1;
    if (allowed) b.tokens -= 1;
    this.buckets.delete(key);
    this.buckets.set(key, b); // keep most recently used last, so the oldest go first when trimming
    if (this.buckets.size > this.maxKeys) this.buckets.delete(this.buckets.keys().next().value!);
    return {
      allowed, rule: rule.name, limit: rule.limit, remaining: Math.floor(b.tokens),
      retryAfterSec: allowed ? 0 : Math.ceil((1 - b.tokens) / perMs / 1000),
    };
  }
}

export function rateLimitEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return (env.RATE_LIMIT ?? "on").toLowerCase() !== "off";
}
