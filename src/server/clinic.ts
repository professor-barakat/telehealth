import "server-only";
// T-104: nurses and receptionists. Each works for the doctors an admin assigns them to and only
// ever sees those doctors' appointments. A receptionist books, moves, cancels and checks patients in,
// and sees no clinical content. A nurse checks patients in and records vital signs before the doctor.
import { z } from "zod";
import { db } from "./db";
import { ApiError } from "./http";
import { audit, notify } from "./audit";
import { bookAppointment, fillFreedSlot, rescheduleAppointment } from "./scheduling";
import { refundOnCancel } from "./payments";
import { resolvePatientId } from "./mpi";
import { clinicLocalToUtc, clinicToday, utcToClinicLocal } from "@/lib/time";
import { strArray } from "./http";
import type { CurrentUser } from "./auth";

export type StaffRole = "nurse" | "receptionist";
export interface ClinicStaff { userId: string; role: StaffRole; doctorIds: string[] }

export async function clinicStaff(user: CurrentUser): Promise<ClinicStaff> {
  if (user.role !== "nurse" && user.role !== "receptionist") throw new ApiError(403, "Forbidden");
  const rows = await db.staffAssignment.findMany({ where: { staffUserId: user.id }, select: { doctorId: true } });
  if (!rows.length) throw new ApiError(403, "You are not assigned to any doctor yet. Ask an admin.");
  return { userId: user.id, role: user.role, doctorIds: rows.map((r) => r.doctorId) };
}

export async function assignedDoctors(staff: ClinicStaff) {
  const ds = await db.doctorProfile.findMany({ where: { id: { in: staff.doctorIds } }, select: { id: true, specialty: true, user: { select: { name: true } } } });
  return ds.map((d) => ({ id: d.id, name: d.user.name, specialty: d.specialty }));
}

async function staffAppointment(staff: ClinicStaff, appointmentId: string) {
  const apt = await db.appointment.findUnique({ where: { id: appointmentId }, include: { doctor: { select: { userId: true } } } });
  // Same answer for "missing" and "not yours", so staff can't probe other doctors' appointments.
  if (!apt || !staff.doctorIds.includes(apt.doctorId)) throw new ApiError(404, "Not found");
  return apt;
}

const dayKey = (d: Date) => utcToClinicLocal(d).date;

/** One clinic day for the staff member's doctors. Receptionists get no clinical fields. */
export async function clinicDay(staff: ClinicStaff, date = clinicToday()) {
  const from = clinicLocalToUtc(date, "00:00");
  const to = new Date(from.getTime() + 86400_000);
  const apts = await db.appointment.findMany({
    where: { doctorId: { in: staff.doctorIds }, scheduledAt: { gte: from, lt: to }, status: { not: "cancelled" } },
    orderBy: { scheduledAt: "asc" },
    include: {
      doctor: { select: { id: true, user: { select: { name: true } } } },
      patient: { select: { id: true, mrn: true, dateOfBirth: true, gender: true, allergies: true, user: { select: { name: true, phone: true } } } },
      triage: { select: { urgency: true } },
    },
  });
  const nurse = staff.role === "nurse";
  const vitals = nurse && apts.length
    ? await db.observation.findMany({
        where: { patientId: { in: apts.map((a) => a.patientId) }, verifiedBy: { not: null }, takenAt: { gte: from, lt: to }, source: "platform" },
        select: { patientId: true, code: true, value: true, unit: true, takenAt: true },
      })
    : [];
  return apts.map((a) => ({
    id: a.id,
    time: utcToClinicLocal(a.scheduledAt).time,
    scheduledAt: a.scheduledAt,
    duration: a.duration,
    status: a.status,
    type: a.type,
    checkedInAt: a.checkedInAt,
    doctor: { id: a.doctor.id, name: a.doctor.user.name },
    patient: {
      id: a.patient.id, name: a.patient.user.name, mrn: a.patient.mrn,
      ...(nurse ? {} : { phone: a.patient.user.phone }),
    },
    ...(nurse
      ? {
          reason: a.reason,
          urgency: a.triage?.urgency ?? null,
          allergies: strArray(a.patient.allergies),
          gender: a.patient.gender,
          vitals: vitals.filter((v) => v.patientId === a.patientId).map(({ patientId: _p, ...v }) => v),
        }
      : {}),
  }));
}

export async function checkIn(staff: ClinicStaff, appointmentId: string, ip?: string | null) {
  const apt = await staffAppointment(staff, appointmentId);
  if (!["scheduled", "confirmed"].includes(apt.status)) throw new ApiError(409, `Appointment is ${apt.status}`);
  if (apt.checkedInAt) throw new ApiError(409, "Already checked in");
  if (dayKey(apt.scheduledAt) !== clinicToday()) throw new ApiError(409, "Patients can only be checked in on the day of the appointment");
  const updated = await db.appointment.update({
    where: { id: apt.id },
    data: { checkedInAt: new Date(), checkedInBy: staff.userId, status: "confirmed" },
  });
  const p = await db.patientProfile.findUnique({ where: { id: apt.patientId }, select: { user: { select: { name: true } } } });
  await notify(apt.doctor.userId, "Patient arrived", `${p?.user.name ?? "A patient"} checked in for ${utcToClinicLocal(apt.scheduledAt).time}`, "appointment");
  await audit(staff.userId, "CHECK_IN", "appointments", apt.id, staff.role, ip);
  return { id: updated.id, checkedInAt: updated.checkedInAt, status: updated.status };
}

// Plausible ranges for an adult or child at the clinic; anything outside is a typo, not a reading.
const VITALS = {
  bp_systolic: { label: "Systolic blood pressure", unit: "mmHg", min: 60, max: 260 },
  bp_diastolic: { label: "Diastolic blood pressure", unit: "mmHg", min: 30, max: 160 },
  heart_rate: { label: "Heart rate", unit: "bpm", min: 25, max: 250 },
  spo2: { label: "Oxygen saturation", unit: "%", min: 50, max: 100 },
  temperature: { label: "Temperature", unit: "°C", min: 30, max: 45 },
  respiratory_rate: { label: "Respiratory rate", unit: "/min", min: 4, max: 80 },
  weight: { label: "Weight", unit: "kg", min: 0.5, max: 400 },
  glucose: { label: "Blood glucose", unit: "mg/dL", min: 20, max: 800 },
} as const;
export type VitalCode = keyof typeof VITALS;

export const VitalsBody = z
  .object(Object.fromEntries(Object.entries(VITALS).map(([k, r]) => [k, z.number().min(r.min).max(r.max).optional()])) as Record<VitalCode, z.ZodOptional<z.ZodNumber>>)
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), "Enter at least one reading")
  .refine((v) => v.bp_systolic === undefined || v.bp_diastolic === undefined || v.bp_diastolic < v.bp_systolic, "Diastolic must be lower than systolic")
  .refine((v) => (v.bp_systolic === undefined) === (v.bp_diastolic === undefined), "Blood pressure needs both numbers");

/** Readings the doctor should hear about straight away. */
export function vitalAlerts(v: Partial<Record<VitalCode, number>>): string[] {
  const out: string[] = [];
  if ((v.bp_systolic ?? 0) >= 180 || (v.bp_diastolic ?? 0) >= 120) out.push(`Blood pressure ${v.bp_systolic}/${v.bp_diastolic}`);
  if (v.bp_systolic !== undefined && v.bp_systolic < 90) out.push(`Low blood pressure ${v.bp_systolic}/${v.bp_diastolic}`);
  if (v.spo2 !== undefined && v.spo2 < 92) out.push(`Oxygen ${v.spo2}%`);
  if (v.heart_rate !== undefined && (v.heart_rate > 130 || v.heart_rate < 40)) out.push(`Heart rate ${v.heart_rate}`);
  if (v.temperature !== undefined && v.temperature >= 39.5) out.push(`Temperature ${v.temperature}°C`);
  if (v.respiratory_rate !== undefined && (v.respiratory_rate > 30 || v.respiratory_rate < 8)) out.push(`Respiratory rate ${v.respiratory_rate}`);
  if (v.glucose !== undefined && (v.glucose < 70 || v.glucose > 400)) out.push(`Glucose ${v.glucose}`);
  return out;
}

export async function recordVitals(staff: ClinicStaff, appointmentId: string, body: unknown, ip?: string | null) {
  if (staff.role !== "nurse") throw new ApiError(403, "Only nurses record vital signs");
  const v = VitalsBody.parse(body) as Partial<Record<VitalCode, number>>;
  const apt = await staffAppointment(staff, appointmentId);
  if (!apt.checkedInAt && apt.status !== "in-progress") throw new ApiError(409, "Check the patient in first");
  if (["completed", "cancelled", "no-show"].includes(apt.status)) throw new ApiError(409, `Appointment is ${apt.status}`);
  const takenAt = new Date();
  const entries = (Object.keys(v) as VitalCode[]).filter((k) => v[k] !== undefined);
  await db.observation.createMany({
    data: entries.map((code) => ({
      patientId: apt.patientId, code, label: VITALS[code].label, value: v[code]!, unit: VITALS[code].unit,
      source: "platform", verified: true, verifiedBy: staff.userId, takenAt,
    })),
  });
  const alerts = vitalAlerts(v);
  if (alerts.length) await notify(apt.doctor.userId, "Abnormal vital signs", `${utcToClinicLocal(apt.scheduledAt).time}: ${alerts.join(", ")}`, "alert");
  await audit(staff.userId, "VITALS", "appointments", apt.id, entries.join(","), ip);
  return { saved: entries.length, alerts };
}

export const BookBody = z.object({
  patientId: z.string().min(1), doctorId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{2}:\d{2}$/),
  type: z.enum(["initial", "follow-up"]).default("initial"),
});

/** Front desk books for a patient who already has an account (found with the identifier lookup). */
export async function bookForPatient(staff: ClinicStaff, body: unknown, ip?: string | null) {
  if (staff.role !== "receptionist") throw new ApiError(403, "Only reception books appointments");
  const b = BookBody.parse(body);
  if (!staff.doctorIds.includes(b.doctorId)) throw new ApiError(403, "You don't book for this doctor");
  const live = await resolvePatientId(b.patientId);
  if (!live) throw new ApiError(404, "Patient not found");
  const p = await db.patientProfile.findUnique({ where: { id: live }, select: { user: { select: { id: true, status: true } } } });
  if (!p || p.user.status !== "active") throw new ApiError(404, "Patient not found");
  const apt = await bookAppointment({ patientId: live, doctorId: b.doctorId, date: b.date, time: b.time, type: b.type });
  await notify(p.user.id, "Appointment booked", `The clinic booked you with ${apt.doctor.user.name} on ${b.date} at ${b.time}`, "appointment");
  await audit(staff.userId, "BOOK_FOR_PATIENT", "appointments", apt.id, `${b.date} ${b.time}`, ip);
  return { id: apt.id, scheduledAt: apt.scheduledAt, doctorName: apt.doctor.user.name };
}

export async function moveForPatient(staff: ClinicStaff, appointmentId: string, date: string, time: string, ip?: string | null) {
  if (staff.role !== "receptionist") throw new ApiError(403, "Only reception moves appointments");
  const apt = await staffAppointment(staff, appointmentId);
  const updated = await rescheduleAppointment(apt.id, date, time);
  const p = await db.patientProfile.findUnique({ where: { id: apt.patientId }, select: { userId: true } });
  if (p) await notify(p.userId, "Appointment moved", `Your appointment is now on ${date} at ${time}`, "appointment");
  await audit(staff.userId, "RESCHEDULE", "appointments", apt.id, `${date} ${time}`, ip);
  return { id: updated.id, scheduledAt: updated.scheduledAt };
}

/**
 * Shared by the patient, the doctor and reception: frees the slot, drops its reminders, offers the
 * slot to the waitlist and refunds by the cancellation rule (only a patient's own late cancel loses money).
 */
export async function cancelAppointment(appointmentId: string, by: "patient" | "doctor" | "clinic", userId: string, ip?: string | null) {
  const apt = await db.appointment.findUnique({ where: { id: appointmentId } });
  if (!apt) throw new ApiError(404, "Not found");
  if (["completed", "cancelled"].includes(apt.status)) throw new ApiError(409, `Appointment already ${apt.status}`);
  const updated = await db.appointment.update({ where: { id: apt.id }, data: { status: "cancelled", slotKey: null } });
  await db.reminder.deleteMany({ where: { sourceId: apt.id, kind: "appointment", done: false } });
  const filled = await fillFreedSlot(apt.doctorId, apt.scheduledAt);
  if (filled) await audit(userId, "WAITLIST_FILL", "waitlist", filled.entryId, filled.action, ip);
  await refundOnCancel("appointment", apt.id, by, userId);
  return updated;
}

export async function cancelForPatient(staff: ClinicStaff, appointmentId: string, ip?: string | null) {
  if (staff.role !== "receptionist") throw new ApiError(403, "Only reception cancels appointments");
  const apt = await staffAppointment(staff, appointmentId);
  const updated = await cancelAppointment(apt.id, "clinic", staff.userId, ip);
  const p = await db.patientProfile.findUnique({ where: { id: apt.patientId }, select: { userId: true } });
  if (p) await notify(p.userId, "Appointment cancelled", `The clinic cancelled your appointment on ${utcToClinicLocal(apt.scheduledAt).date}`, "appointment");
  await audit(staff.userId, "UPDATE", "appointments", apt.id, "Status → cancelled (reception)", ip);
  return { id: updated.id, status: updated.status };
}

/** Admin: set the doctors a nurse or receptionist works for (replaces the list). */
export async function setAssignments(staffUserId: string, doctorIds: string[]) {
  const u = await db.user.findUnique({ where: { id: staffUserId }, select: { role: true } });
  if (!u || (u.role !== "nurse" && u.role !== "receptionist")) throw new ApiError(400, "Only nurses and receptionists have assigned doctors");
  const ids = [...new Set(doctorIds)];
  const found = await db.doctorProfile.count({ where: { id: { in: ids } } });
  if (found !== ids.length) throw new ApiError(400, "Unknown doctor");
  await db.$transaction([
    db.staffAssignment.deleteMany({ where: { staffUserId, doctorId: { notIn: ids } } }),
    ...ids.map((doctorId) => db.staffAssignment.upsert({ where: { staffUserId_doctorId: { staffUserId, doctorId } }, create: { staffUserId, doctorId }, update: {} })),
  ]);
  return ids;
}
