import { handle, ok, clientIp } from "@/server/http";
import { verifySmsOtp } from "@/server/signin";
import { Body } from "./schema";

export const POST = handle(async (req: Request) => {
  const { email, code } = Body.parse(await req.json());
  return ok(await verifySmsOtp(email, code, clientIp(req)));
});
