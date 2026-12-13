import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requireUser } from "@/server/auth";
import { audit } from "@/server/audit";
import { verifyPassword } from "@/server/password";
import { startSession } from "@/server/signin";
import { verifyTotp } from "@/lib/totp";

// T-023: turning 2FA off needs both the password and a current code.
const Body = z.object({ password: z.string().min(1), code: z.string().regex(/^\d{6}$/) });

export const POST = handle(async (req: Request) => {
  const me = await requireUser();
  const { password, code } = Body.parse(await req.json());
  const user = await db.user.findUniqueOrThrow({ where: { id: me.id } });
  if (!user.totpEnabled || !user.totpSecret) throw new ApiError(409, "2FA is not on");
  if (!verifyPassword(password, user.passwordHash) || !verifyTotp(user.totpSecret, code)) throw new ApiError(400, "Wrong password or code");
  const updated = await db.user.update({ where: { id: me.id }, data: { totpEnabled: false, totpSecret: null, sessionVersion: { increment: 1 } } });
  await audit(me.id, "MFA_DISABLED", "auth", me.id, undefined, clientIp(req));
  await startSession(updated, "totp_disable", clientIp(req));
  return ok({ enabled: false });
});
