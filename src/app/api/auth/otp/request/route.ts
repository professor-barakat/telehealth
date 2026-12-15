import { handle, ok, clientIp } from "@/server/http";
import { requestSmsOtp } from "@/server/signin";
import { Body } from "./schema";

// T-023: patient sign-in by a code sent in an SMS. Answers the same way whether or not the
// e-mail is registered. At most 3 codes per account per 15 minutes.

export const POST = handle(async (req: Request) => {
  const { email } = Body.parse(await req.json());
  return ok(await requestSmsOtp(email, clientIp(req)));
});
