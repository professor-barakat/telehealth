import { z } from "zod";
import { handle, ok, clientIp } from "@/server/http";
import { completeMfa } from "@/server/signin";

// T-023: second step for accounts with 2FA: the 6-digit code from the authenticator app.
const Body = z.object({ code: z.string().regex(/^\d{6}$/) });

export const POST = handle(async (req: Request) => {
  const { code } = Body.parse(await req.json());
  return ok(await completeMfa(code, clientIp(req)));
});
