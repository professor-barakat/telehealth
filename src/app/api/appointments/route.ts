import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, clientIp } from "@/server/http";
import { requireUser, requirePatient } from "@/server/auth";
import { bookAppointment } from "@/server/scheduling";
import { audit, notify } from "@/server/audit";
import { createAppointmentReminder } from "@/server/reminders";
import { addNoShowNudge } from "@/server/noshow";
import { formatDateTime } from "@/lib/utils";

export const GET = handle(async () => {
  const user = await requireUser("patient", "doctor");
  const where = user.role === "patient" ? { patientId: user.patientId! } : { doctorId: user.doctorId! };
  const list = await db.appointment.findMany({
    where,
    orderBy: { scheduledAt: "desc" },
    include: {
      doctor: { include: { user: { select: { name: true } } } },
      patient: { include: { user: { select: { name: true } } } },
      intake: { select: { id: true } },
      triage: { select: { urgency: true, redFlags: true, suggestedSpecialty: true } },
    },
  });
  // T-070: latest payment state per appointment
  const pays = await db.payment.findMany({ where: { kind: "appointment", refId: { in: list.map((a) => a.id) } }, orderBy: { createdAt: "asc" }, select: { refId: true, status: true, refundedPiasters: true } });
  const payOf = new Map(pays.map((p) => [p.refId, p]));
  return ok(
    list.map((a) => ({
      id: a.id, scheduledAt: a.scheduledAt, duration: a.duration, status: a.status, type: a.type, reason: a.reason,
      doctorId: a.doctorId, doctorName: a.doctor.user.name, doctorSpecialty: a.doctor.specialty,
      patientId: a.patientId, patientName: a.patient.user.name,
      hasIntake: a.intake.length > 0, triage: a.triage,
      fee: a.doctor.consultationFee, payment: payOf.get(a.id) ? { status: payOf.get(a.id)!.status, refundedEgp: payOf.get(a.id)!.refundedPiasters / 100 } : null,
    }))
  );
});

const Body = z.object({
  doctorId: z.string(),
  date: z.string(),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  type: z.enum(["initial", "follow-up"]),
  reason: z.string().max(500).optional(),
  triageId: z.string().optional(),
});

export const POST = handle(async (req: Request) => {
  const user = await requirePatient();
  const b = Body.parse(await req.json());
  const apt = await bookAppointment({ ...b, patientId: user.patientId });
  await audit(user.id, "CREATE", "appointments", apt.id, `Booked with ${apt.doctor.user.name}`, clientIp(req));
  await notify(apt.doctor.userId, "New appointment", `${user.name} booked ${formatDateTime(apt.scheduledAt)}`, "appointment");
  await createAppointmentReminder(user.patientId, apt.id, apt.scheduledAt, apt.doctor.user.name);
  await addNoShowNudge(apt.id); // T-067: one extra "please confirm" reminder for a likely no-show
  return ok({ id: apt.id, scheduledAt: apt.scheduledAt }, { status: 201 });
});
