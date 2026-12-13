import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requireUser } from "@/server/auth";
import { audit } from "@/server/audit";
import { startSession } from "@/server/signin";
import { verifyTotp } from "@/lib/totp";

const Body = z.object({ code: z.string().regex(/^\d{6}$/) });

// T-023: step 2 of turning on 2FA. Other devices are signed out; this one gets a new session.
export const POST = handle(async (req: Request) => {
  const me = await requireUser();
  const { code } = Body.parse(await req.json());
  const user = await db.user.findUniqueOrThrow({ where: { id: me.id } });
  if (!user.totpSecret) throw new ApiError(400, "Start the setup first");
  if (!verifyTotp(user.totpSecret, code)) throw new ApiError(400, "Wrong code. Check the time on your phone.");
  const updated = await db.user.update({ where: { id: me.id }, data: { totpEnabled: true, sessionVersion: { increment: 1 } } });
  await audit(me.id, "MFA_ENABLED", "auth", me.id, undefined, clientIp(req));
  await startSession(updated, "totp_enable", clientIp(req));
  return ok({ enabled: true });
});
