import { z } from "zod";
import { handle, ok, clientIp } from "@/server/http";
import { verifySmsOtp } from "@/server/signin";

const Body = z.object({ email: z.string().email(), code: z.string().regex(/^\d{6}$/) });

export const POST = handle(async (req: Request) => {
  const { email, code } = Body.parse(await req.json());
  return ok(await verifySmsOtp(email, code, clientIp(req)));
});
