import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requirePatient } from "@/server/auth";

// Only doctor-SIGNED notes are visible to the patient.
export const GET = handle(async () => {
  const user = await requirePatient();
  const visits = await db.appointment.findMany({
    where: { patientId: user.patientId, status: "completed" },
    orderBy: { scheduledAt: "desc" },
    include: {
      doctor: { include: { user: { select: { name: true } } } },
      soapNotes: { where: { status: "signed" }, orderBy: { version: "desc" }, take: 1 },
      followUps: true,
    },
  });
  const rx = await db.prescription.findMany({ where: { patientId: user.patientId }, orderBy: { createdAt: "desc" }, include: { items: true, doctor: { include: { user: { select: { name: true } } } } } });
  return ok({
    visits: visits.map((v) => ({
      id: v.id, date: v.scheduledAt, doctorName: v.doctor.user.name, specialty: v.doctor.specialty,
      note: v.soapNotes[0] ? { assessment: v.soapNotes[0].assessment, plan: v.soapNotes[0].plan, signedAt: v.soapNotes[0].signedAt } : null,
      summary: v.soapNotes[0]?.patientSummaryAr ? JSON.parse(v.soapNotes[0].patientSummaryAr) : null,
      followUps: v.followUps,
    })),
    prescriptions: rx.map((r) => ({ id: r.id, date: r.createdAt, doctorName: r.doctor.user.name, items: r.items, notes: r.notes })),
  });
});
