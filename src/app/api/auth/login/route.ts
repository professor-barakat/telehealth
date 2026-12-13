import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { verifyPassword } from "@/server/password";
import { assertNotLocked, completeFirstFactor, recordFailure } from "@/server/signin";

const Body = z.object({ email: z.string().email(), password: z.string().min(1) });

// T-023: password sign-in with lockout (5 wrong tries lock the account for 15 minutes).
// Accounts with 2FA get { mfaRequired: true } and finish at /api/auth/mfa.
export const POST = handle(async (req: Request) => {
  const { email, password } = Body.parse(await req.json());
  const ip = clientIp(req);
  const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
  if (user) assertNotLocked(user);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    await recordFailure(user, "LOGIN_FAILED", email, ip);
    throw new ApiError(401, "Wrong email or password");
  }
  return ok(await completeFirstFactor(user, "password", ip));
});
