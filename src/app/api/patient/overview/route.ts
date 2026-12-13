import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requirePatient } from "@/server/auth";
import { assessAll } from "@/lib/vitals";

export const GET = handle(async () => {
  const user = await requirePatient();
  const now = new Date();
  const [upcoming, reminders, obs, docs, lastSigned] = await Promise.all([
    db.appointment.findMany({
      where: { patientId: user.patientId, scheduledAt: { gte: new Date(now.getTime() - 3600_000) }, status: { in: ["scheduled", "confirmed", "in-progress"] } },
      orderBy: { scheduledAt: "asc" },
      include: { doctor: { include: { user: { select: { name: true } } } }, intake: { select: { id: true } } },
    }),
    db.reminder.findMany({ where: { patientId: user.patientId, done: false, dueAt: { gte: new Date(now.getTime() - 6 * 3600_000), lte: new Date(now.getTime() + 36 * 3600_000) } }, orderBy: { dueAt: "asc" }, take: 8 }),
    db.observation.findMany({ where: { patientId: user.patientId }, orderBy: { takenAt: "asc" } }),
    db.document.count({ where: { patientId: user.patientId } }),
    db.soapNote.findFirst({ where: { status: "signed", appointment: { patientId: user.patientId } }, orderBy: { signedAt: "desc" }, include: { appointment: { include: { doctor: { include: { user: { select: { name: true } } } } } } } }),
  ]);
  return ok({
    name: user.name,
    patientId: user.patientId,
    upcoming: upcoming.map((a) => ({ id: a.id, scheduledAt: a.scheduledAt, status: a.status, doctorName: a.doctor.user.name, doctorSpecialty: a.doctor.specialty, hasIntake: a.intake.length > 0 })),
    reminders,
    vitalAlerts: assessAll(obs),
    documents: docs,
    lastVisit: lastSigned
      ? { date: lastSigned.appointment.scheduledAt, doctorName: lastSigned.appointment.doctor.user.name, summary: lastSigned.patientSummaryAr ? JSON.parse(lastSigned.patientSummaryAr) : null }
      : null,
  });
});
