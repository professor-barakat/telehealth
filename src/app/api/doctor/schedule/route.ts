import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requireDoctor } from "@/server/auth";
import { audit } from "@/server/audit";

// T-039: the doctor's own profile, weekly hours and time off.
export const GET = handle(async () => {
  const me = await requireDoctor();
  const d = await db.doctorProfile.findUniqueOrThrow({
    where: { id: me.doctorId },
    include: { user: { select: { name: true } }, availability: { orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] }, timeOff: { where: { endsAt: { gt: new Date() } }, orderBy: { startsAt: "asc" } } },
  });
  return ok({
    name: d.user.name, specialty: d.specialty, licenseNumber: d.licenseNumber, bio: d.bio, yearsOfExperience: d.yearsOfExperience, consultationFee: d.consultationFee,
    availability: d.availability.map((a) => ({ id: a.id, dayOfWeek: a.dayOfWeek, startTime: a.startTime, endTime: a.endTime, slotMinutes: a.slotMinutes })),
    timeOff: d.timeOff,
  });
});

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const Window = z.object({ dayOfWeek: z.number().int().min(0).max(6), startTime: time, endTime: time, slotMinutes: z.number().int().refine((n) => [10, 15, 20, 30, 45, 60].includes(n)) });
const Put = z.object({ availability: z.array(Window).max(28) });

/** Replaces the weekly hours. Windows on the same day must not overlap. Booked appointments stay. */
export const PUT = handle(async (req: Request) => {
  const me = await requireDoctor();
  const { availability } = Put.parse(await req.json());
  for (const w of availability) if (w.startTime >= w.endTime) throw new ApiError(400, `Start must be before end (${w.startTime}–${w.endTime})`);
  for (let i = 0; i < availability.length; i++)
    for (let j = i + 1; j < availability.length; j++) {
      const a = availability[i], b = availability[j];
      if (a.dayOfWeek === b.dayOfWeek && a.startTime < b.endTime && b.startTime < a.endTime) throw new ApiError(400, "Two windows on the same day overlap");
    }
  await db.$transaction([
    db.availability.deleteMany({ where: { doctorId: me.doctorId } }),
    db.availability.createMany({ data: availability.map((w) => ({ ...w, doctorId: me.doctorId })) }),
  ]);
  await audit(me.id, "UPDATE", "availability", me.doctorId, `${availability.length} windows`, clientIp(req));
  return ok({ ok: true });
});

const Patch = z.object({ bio: z.string().max(1000).optional(), yearsOfExperience: z.number().int().min(0).max(70).optional(), consultationFee: z.number().int().min(0).max(100000).optional() });

export const PATCH = handle(async (req: Request) => {
  const me = await requireDoctor();
  const b = Patch.parse(await req.json());
  await db.doctorProfile.update({ where: { id: me.doctorId }, data: b });
  await audit(me.id, "UPDATE", "doctor_profile", me.doctorId, Object.keys(b).join(", "), clientIp(req));
  return ok({ ok: true });
});
