import { handle, ok, clientIp } from "@/server/http";
import { audit } from "@/server/audit";
import { verifyPrescription } from "@/server/erx";

// T-055: public check of a printed prescription. Needs the number and the code printed with it.
export const GET = handle(async (req: Request, { params }: { params: Promise<{ number: string }> }) => {
  const { number } = await params;
  const code = new URL(req.url).searchParams.get("c") ?? "";
  const r = await verifyPrescription(decodeURIComponent(number), code);
  await audit(null, r.valid ? "RX_VERIFIED" : "RX_VERIFY_FAILED", "prescriptions", null, number, clientIp(req));
  return ok(r);
});
