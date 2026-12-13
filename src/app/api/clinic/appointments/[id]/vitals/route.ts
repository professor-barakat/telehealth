// T-104: the nurse records vital signs; readings outside safe limits notify the doctor at once.
import { handle, ok, clientIp } from "@/server/http";
import { requireUser } from "@/server/auth";
import { clinicStaff, recordVitals } from "@/server/clinic";

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const staff = await clinicStaff(await requireUser("nurse"));
  const { id } = await ctx.params;
  return ok(await recordVitals(staff, id, await req.json(), clientIp(req)), { status: 201 });
});
