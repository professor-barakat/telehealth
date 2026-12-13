import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requireUser, requireDoctor, assertCanAccessPatient } from "@/server/auth";
import { safetyCheck } from "@/server/prescribing";
import { sealPrescription, verifyUrl } from "@/server/erx";
import { createMedicationReminders } from "@/server/reminders";
import { audit, notify } from "@/server/audit";
import type { Prisma } from "@/generated/prisma/client";

export const GET = handle(async (req: Request) => {
  const user = await requireUser("patient", "doctor");
  const patientId = user.role === "patient" ? user.patientId! : new URL(req.url).searchParams.get("patientId");
  if (!patientId) throw new ApiError(400, "patientId required");
  await assertCanAccessPatient(user, patientId);
  return ok(
    await db.prescription.findMany({
      where: { patientId },
      orderBy: { createdAt: "desc" },
      include: { items: true, doctor: { include: { user: { select: { name: true } } } } },
    })
  );
});

const Item = z.object({
  medication: z.string().min(2),
  dosage: z.string().min(1),
  frequency: z.string().min(1),
  timesPerDay: z.number().int().min(1).max(6),
  durationDays: z.number().int().min(1).max(365),
  instructions: z.string().optional(),
});
const Body = z.object({
  patientId: z.string(),
  appointmentId: z.string().optional(),
  items: z.array(Item).min(1).max(20),
  notes: z.string().optional(),
  overrideReason: z.string().min(10).optional(),
});

export const POST = handle(async (req: Request) => {
  const user = await requireDoctor();
  const b = Body.parse(await req.json());
  await assertCanAccessPatient(user, b.patientId);

  // Server re-checks — the UI check can't be bypassed.
  const check = await safetyCheck(b.patientId, b.items.map((i) => i.medication), b.items);
  const severe = check.alerts.filter((a) => a.severity === "severe");
  if (severe.length && !b.overrideReason) {
    throw new ApiError(422, "Severe safety alerts — give an override reason to prescribe anyway", check.alerts);
  }

  const rx = await db.prescription.create({
    data: {
      patientId: b.patientId, doctorId: user.doctorId, appointmentId: b.appointmentId, notes: b.notes,
      safetyAlerts: check.alerts as unknown as Prisma.InputJsonValue,
      overrideReason: severe.length ? b.overrideReason : null,
      items: { create: b.items },
    },
    include: { items: true, patient: true },
  });
  // T-055: the doctor's submit is the signature. From here the content cannot change.
  const sealed = await sealPrescription(rx.id);
  const reminders = await createMedicationReminders(b.patientId, rx.items);
  await audit(user.id, severe.length ? "PRESCRIBE_OVERRIDE" : "PRESCRIBE", "prescriptions", rx.id,
    `${rx.items.length} item(s)${severe.length ? `; override: ${b.overrideReason}` : ""}`, clientIp(req));
  await notify(rx.patient.userId, "روشتة جديدة", `الدكتور كتبلك روشتة فيها ${rx.items.length} دوا. التذكيرات اتظبطت تلقائي.`, "result");
  return ok({ prescription: { ...rx, number: sealed.number, signedAt: sealed.signedAt, verifyUrl: verifyUrl(sealed.number!, sealed.signature!) }, remindersCreated: reminders, alerts: check.alerts }, { status: 201 });
});
