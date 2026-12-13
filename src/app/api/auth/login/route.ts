import { z } from "zod";
import { cookies } from "next/headers";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { verifyPassword } from "@/server/password";
import { audit } from "@/server/audit";
import { signSession, SESSION_COOKIE, SESSION_TTL_SECONDS, homeForRole, type Role } from "@/lib/session-token";

const Body = z.object({ email: z.string().email(), password: z.string().min(1) });

export const POST = handle(async (req: Request) => {
  const { email, password } = Body.parse(await req.json());
  const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user || !verifyPassword(password, user.passwordHash)) {
    await audit(user?.id ?? null, "LOGIN_FAILED", "auth", null, email, clientIp(req));
    throw new ApiError(401, "Wrong email or password");
  }
  if (user.status !== "active") throw new ApiError(403, "Account is inactive");

  const token = await signSession({ uid: user.id, role: user.role as Role, name: user.name });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  await audit(user.id, "LOGIN", "auth", user.id, undefined, clientIp(req));
  return ok({ role: user.role, redirect: homeForRole(user.role as Role) });
});
