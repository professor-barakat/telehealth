// T-070: Fawry server notification. Public; trusted only when the signature checks out.
import { handle, ok, ApiError } from "@/server/http";
import { applyGatewayResult, parseFawry } from "@/server/payments";

export const POST = handle(async (req: Request) => {
  const r = parseFawry(await req.json());
  if (!r) throw new ApiError(401, "Bad signature");
  return ok(await applyGatewayResult(r));
});
