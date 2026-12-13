// T-070: callback from the demo gateway, signed like a real one.
import { handle, ok, ApiError } from "@/server/http";
import { activeProvider, applyGatewayResult, parseFake } from "@/server/payments";

export const POST = handle(async (req: Request) => {
  if (activeProvider() !== "fake") throw new ApiError(404, "Not found");
  const r = parseFake(await req.text(), req.headers.get("x-signature"));
  if (!r) throw new ApiError(401, "Bad signature");
  return ok(await applyGatewayResult(r));
});
