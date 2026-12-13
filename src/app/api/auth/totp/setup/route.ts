import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requireUser } from "@/server/auth";
import { newTotpSecret, otpauthUrl } from "@/lib/totp";

// T-023: step 1 of turning on 2FA. Gives a new secret for the authenticator app.
// It only takes effect once /api/auth/totp/enable gets a correct code from the app.
export const POST = handle(async () => {
  const me = await requireUser();
  const user = await db.user.findUniqueOrThrow({ where: { id: me.id } });
  if (user.totpEnabled) throw new ApiError(409, "2FA is already on. Turn it off first to change the app.");
  const secret = newTotpSecret();
  await db.user.update({ where: { id: me.id }, data: { totpSecret: secret } });
  return ok({ secret, otpauthUrl: otpauthUrl(secret, me.email) });
});
