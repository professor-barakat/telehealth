import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession, homeForRole, type Role } from "@/lib/session-token";
import { RateLimiter, rateLimitEnabled } from "@/lib/rate-limit";

const limiter = new RateLimiter();

// T-076: every API call passes the request limits first. The session is read only to count
// per user; the route still checks it properly.
async function limitApi(request: NextRequest) {
  const bearer = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  const session = await verifySession(bearer ?? request.cookies.get(SESSION_COOKIE)?.value);
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip");
  const res = limiter.check({ path: request.nextUrl.pathname, method: request.method, ip, userId: session?.uid ?? null });
  if (!res.rule) return NextResponse.next();
  const headers = { "RateLimit-Limit": String(res.limit), "RateLimit-Remaining": String(res.remaining), "RateLimit-Policy": res.rule };
  if (!res.allowed) {
    return NextResponse.json(
      { error: "Too many requests, please try again shortly" },
      { status: 429, headers: { ...headers, "Retry-After": String(res.retryAfterSec) } }
    );
  }
  const next = NextResponse.next();
  for (const [k, v] of Object.entries(headers)) next.headers.set(k, v);
  return next;
}

// Optimistic route protection: every portal requires a signed session with the matching role.
// Real authorization is enforced again inside every API route (src/server/auth.ts).
const PORTAL_ROLES: Record<string, Role[]> = {
  patient: ["patient"], doctor: ["doctor"], admin: ["admin"], lab: ["lab"],
  clinic: ["nurse", "receptionist"], // T-104
};

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/")) return rateLimitEnabled() ? limitApi(request) : NextResponse.next();
  const portal = request.nextUrl.pathname.split("/")[1];
  const allowed = PORTAL_ROLES[portal];
  if (!allowed) return NextResponse.next();

  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  if (!allowed.includes(session.role)) {
    return NextResponse.redirect(new URL(homeForRole(session.role), request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*", "/patient/:path*", "/doctor/:path*", "/admin/:path*", "/lab/:path*", "/clinic/:path*"],
};
