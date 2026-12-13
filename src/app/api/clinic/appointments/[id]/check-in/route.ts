// T-104: mark the patient as arrived; the doctor gets a notification.
import { handle, ok, clientIp } from "@/server/http";
import { requireUser } from "@/server/auth";
import { checkIn, clinicStaff } from "@/server/clinic";

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const staff = await clinicStaff(await requireUser("nurse", "receptionist"));
  const { id } = await ctx.params;
  return ok(await checkIn(staff, id, clientIp(req)));
});
