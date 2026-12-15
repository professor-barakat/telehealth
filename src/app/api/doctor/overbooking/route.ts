import { handle, ok } from "@/server/http";
import { requireDoctor } from "@/server/auth";
import { overbookingHint } from "@/server/noshow";
import { clinicToday } from "@/lib/time";

// T-067: expected no-shows on the doctor's day and a suggested number of extra bookings.
export const GET = handle(async (req: Request) => {
  const user = await requireDoctor();
  const date = new URL(req.url).searchParams.get("date") ?? clinicToday();
  return ok(await overbookingHint(user.doctorId, date));
});
