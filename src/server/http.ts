import "server-only";
import { NextResponse, connection } from "next/server";
import { ZodError } from "zod";
import { randomUUID } from "node:crypto";
import { log, setLogContext } from "@/lib/log";
import { metrics, routeLabel } from "@/lib/metrics";
import { requestContext, currentRequest } from "./request-context";

setLogContext(() => {
  const c = currentRequest();
  return c ? { requestId: c.requestId, route: c.route, method: c.method, userId: c.userId } : undefined;
});

export const DB_NOT_READY =
  "قاعدة البيانات مش متجهزة. اقفل السيرفر وشغّل npm run setup وبعدين npm run dev. (The database is not set up: run npm run setup, then npm run dev.)";

export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

/**
 * Wraps a route handler: converts thrown ApiError / ZodError into JSON responses, and (T-027)
 * gives the request an id, logs it, and counts it in the metrics.
 */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    // API responses are per-user and per-request: never prerender or cache them.
    // Kept outside the try so Next can handle the prerender bail-out itself.
    await connection();
    const req = args[0] instanceof Request ? args[0] : null;
    const incoming = req?.headers.get("x-request-id");
    const requestId = incoming && /^[\w.-]{8,64}$/.test(incoming) ? incoming : randomUUID();
    const route = req ? routeLabel(new URL(req.url).pathname) : "unknown";
    const method = req?.method ?? "GET";
    const started = performance.now();
    const res = await requestContext.run({ requestId, method, route }, async () => {
      try {
        return await fn(...args);
      } catch (err) {
        if (err instanceof ApiError) {
          return NextResponse.json({ error: err.message, details: err.details }, { status: err.status });
        }
        if (err instanceof ZodError) {
          return NextResponse.json({ error: "Invalid input", details: err.issues }, { status: 400 });
        }
        const code = (err as { code?: unknown } | null)?.code;
        if (code === "P2021" || code === "P2022" || code === "P1003") {
          // No database, or one built from an older schema: say how to fix it instead of a bare 500.
          log.error("database not set up", { err });
          return NextResponse.json({ error: DB_NOT_READY, requestId }, { status: 503 });
        }
        log.error("unhandled error", { err });
        return NextResponse.json({ error: "Internal server error", requestId }, { status: 500 });
      }
    });
    const seconds = (performance.now() - started) / 1000;
    metrics.httpRequests.inc({ route, method, status: String(res.status) });
    metrics.httpDuration.observe({ route, method }, seconds);
    const level = res.status >= 500 ? "error" : res.status >= 400 && res.status !== 401 && res.status !== 404 ? "warn" : "info";
    log[level]("request", { requestId, route, method, status: res.status, ms: Math.round(seconds * 1000) });
    try { res.headers.set("x-request-id", requestId); } catch { /* immutable response (redirect): skip */ }
    return res;
  };
}

export function clientIp(req: Request): string | null {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

/** JSON columns come back as unknown; this narrows them to string arrays safely. */
export function strArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}
