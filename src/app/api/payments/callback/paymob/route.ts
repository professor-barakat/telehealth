// T-070: Paymob "transaction processed" callback. Public; trusted only when the HMAC checks out.
import { handle, ok, ApiError } from "@/server/http";
import { applyGatewayResult, parsePaymob } from "@/server/payments";

export const POST = handle(async (req: Request) => {
  const hmac = new URL(req.url).searchParams.get("hmac");
  const r = parsePaymob(await req.json(), hmac);
  if (!r) throw new ApiError(401, "Bad signature");
  return ok(await applyGatewayResult(r));
});
