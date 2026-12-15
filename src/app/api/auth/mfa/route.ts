import { handle, ok, clientIp } from "@/server/http";
import { completeMfa } from "@/server/signin";
import { Body } from "./schema";

// T-023: second step for accounts with 2FA: the 6-digit code from the authenticator app.

export const POST = handle(async (req: Request) => {
  const { code } = Body.parse(await req.json());
  return ok(await completeMfa(code, clientIp(req)));
});
