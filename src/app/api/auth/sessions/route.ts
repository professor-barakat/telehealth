import { cookies } from "next/headers";
import { db } from "@/server/db";
import { handle, ok, clientIp } from "@/server/http";
import { requireUser } from "@/server/auth";
import { audit } from "@/server/audit";
import { SESSION_COOKIE } from "@/lib/session-token";

// T-023: "sign out on every device". Server-side revocation: every session token signed
// before this call stops working at once, which is what refresh tokens are usually for.
export const DELETE = handle(async (req: Request) => {
  const me = await requireUser();
  await db.user.update({ where: { id: me.id }, data: { sessionVersion: { increment: 1 } } });
  (await cookies()).delete(SESSION_COOKIE);
  await audit(me.id, "LOGOUT_ALL", "auth", me.id, undefined, clientIp(req));
  return ok({ ok: true });
});
