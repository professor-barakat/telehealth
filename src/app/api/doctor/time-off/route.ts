import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requireDoctor } from "@/server/auth";
import { audit } from "@/server/audit";
import { clinicLocalToUtc } from "@/lib/time";

// T-039: block a period. Booked appointments inside it are not cancelled automatically: they are
// listed back so the doctor can move or cancel each one and the patient is told.
const Body = z.object({
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fromTime: z.string().regex(/^\d{2}:\d{2}$/).default("00:00"),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  toTime: z.string().regex(/^\d{2}:\d{2}$/).default("23:59"),
  reason: z.string().max(200).optional(),
});

export const POST = handle(async (req: Request) => {
  const me = await requireDoctor();
  const b = Body.parse(await req.json());
  const startsAt = clinicLocalToUtc(b.fromDate, b.fromTime);
  const endsAt = clinicLocalToUtc(b.toDate, b.toTime);
  if (endsAt <= startsAt) throw new ApiError(400, "The end is before the start");
  const off = await db.timeOff.create({ data: { doctorId: me.doctorId, startsAt, endsAt, reason: b.reason } });
  const affected = await db.appointment.findMany({
    where: { doctorId: me.doctorId, scheduledAt: { gte: startsAt, lt: endsAt }, status: { in: ["scheduled", "confirmed"] } },
    include: { patient: { include: { user: { select: { name: true } } } } },
    orderBy: { scheduledAt: "asc" },
  });
  await audit(me.id, "CREATE", "time_off", off.id, `${affected.length} booked appointments inside`, clientIp(req));
  return ok({ timeOff: off, affected: affected.map((a) => ({ id: a.id, scheduledAt: a.scheduledAt, patient: a.patient.user.name })) }, { status: 201 });
});
