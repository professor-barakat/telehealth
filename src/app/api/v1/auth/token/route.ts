// T-086: mobile sign-in. Returns a Bearer token; send it as "Authorization: Bearer <token>"
// on every /api/v1 call. Accounts with 2FA send the authenticator code as "totp".
import { z } from "zod";
import { handle, ok, clientIp } from "@/server/http";
import { issueMobileToken } from "@/server/signin";

const Body = z.object({ email: z.string().email(), password: z.string().min(1), totp: z.string().regex(/^\d{6}$/).optional() });

export const POST = handle(async (req: Request) => {
  const b = Body.parse(await req.json());
  return ok(await issueMobileToken(b.email, b.password, b.totp, clientIp(req)));
});
