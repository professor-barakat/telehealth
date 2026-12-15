import { db } from "@/server/db";
import { handle, ok, clientIp } from "@/server/http";
import { requirePatient } from "@/server/auth";
import { audit } from "@/server/audit";
import { joinWaitlist } from "@/server/scheduling";
import { Body } from "./schema";

// T-040: a patient waits for an earlier slot with a doctor or any doctor of a specialty.
export const GET = handle(async () => {
  const me = await requirePatient();
  return ok(await db.waitlistEntry.findMany({ where: { patientId: me.patientId }, orderBy: { createdAt: "desc" }, take: 50 }));
});

export const POST = handle(async (req: Request) => {
  const me = await requirePatient();
  const b = Body.parse(await req.json());
  const entry = await joinWaitlist({ ...b, patientId: me.patientId });
  await audit(me.id, "WAITLIST_JOIN", "waitlist", entry.id, `${b.doctorId ?? b.specialty} ${b.fromDate}..${b.toDate}`, clientIp(req));
  return ok(entry, { status: 201 });
});
