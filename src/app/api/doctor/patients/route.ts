import { db } from "@/server/db";
import { handle, ok, strArray } from "@/server/http";
import { requireDoctor } from "@/server/auth";
import { ageFrom } from "@/server/clinical/risk";

export const GET = handle(async () => {
  const user = await requireDoctor();
  const patients = await db.patientProfile.findMany({
    where: { appointments: { some: { doctorId: user.doctorId } } },
    include: { user: { select: { name: true } }, appointments: { where: { doctorId: user.doctorId }, orderBy: { scheduledAt: "desc" }, take: 1 } },
  });
  return ok(patients.map((p) => ({
    id: p.id, name: p.user.name, age: ageFrom(p.dateOfBirth), gender: p.gender, allergies: strArray(p.allergies),
    lastAppointment: p.appointments[0]?.scheduledAt ?? null,
  })));
});
