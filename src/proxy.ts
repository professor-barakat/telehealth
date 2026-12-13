import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession, homeForRole, type Role } from "@/lib/session-token";

// Optimistic route protection: every portal requires a signed session with the matching role.
// Real authorization is enforced again inside every API route (src/server/auth.ts).
const PORTAL_ROLES: Record<string, Role[]> = {
  patient: ["patient"], doctor: ["doctor"], admin: ["admin"], lab: ["lab"],
  clinic: ["nurse", "receptionist"], // T-104
};

export async function proxy(request: NextRequest) {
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
  matcher: ["/patient/:path*", "/doctor/:path*", "/admin/:path*", "/lab/:path*", "/clinic/:path*"],
};
