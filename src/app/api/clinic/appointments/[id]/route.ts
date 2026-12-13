// T-104: reception moves or cancels an appointment of one of its doctors.
import { z } from "zod";
import { handle, ok, clientIp } from "@/server/http";
import { requireUser } from "@/server/auth";
import { cancelForPatient, clinicStaff, moveForPatient } from "@/server/clinic";

const Body = z.union([
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("move"), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{2}:\d{2}$/) }),
]);

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const staff = await clinicStaff(await requireUser("receptionist"));
  const { id } = await ctx.params;
  const b = Body.parse(await req.json());
  return ok(b.action === "cancel" ? await cancelForPatient(staff, id, clientIp(req)) : await moveForPatient(staff, id, b.date, b.time, clientIp(req)));
});
