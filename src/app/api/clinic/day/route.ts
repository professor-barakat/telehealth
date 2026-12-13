// T-104: one clinic day for the nurse's or receptionist's assigned doctors.
import { z } from "zod";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { assignedDoctors, clinicDay, clinicStaff } from "@/server/clinic";

const Query = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });

export const GET = handle(async (req: Request) => {
  const staff = await clinicStaff(await requireUser("nurse", "receptionist"));
  const { date } = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  return ok({ role: staff.role, doctors: await assignedDoctors(staff), rows: await clinicDay(staff, date) });
});
