import "server-only";
import { createHmac } from "node:crypto";
import { db } from "./db";
import { ApiError } from "./http";
import type { CurrentUser } from "./auth";

export async function loadConsultation(user: CurrentUser, appointmentId: string) {
  const apt = await db.appointment.findUnique({
    where: { id: appointmentId },
    include: {
      doctor: { include: { user: { select: { name: true } } } },
      patient: { include: { user: { select: { name: true } } } },
      intake: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!apt) throw new ApiError(404, "Appointment not found");
  const isPatient = user.role === "patient" && apt.patientId === user.patientId;
  const isDoctor = user.role === "doctor" && apt.doctorId === user.doctorId;
  if (!isPatient && !isDoctor) throw new ApiError(403, "Not your appointment");
  if (apt.status === "cancelled") throw new ApiError(409, "Appointment was cancelled");
  const consultation = await db.consultation.upsert({
    where: { appointmentId },
    // default consent comes from the patient's saved preference; the patient can change it per visit
    create: { appointmentId, transcriptionConsent: apt.patient.consentTranscription, consentAt: apt.patient.consentTranscription ? new Date() : null },
    update: {},
  });
  return { apt, consultation, isPatient, isDoctor };
}

/** Unguessable per-appointment video room name. */
export function videoRoom(appointmentId: string): string {
  const secret = process.env.SESSION_SECRET || "dev-only-insecure-session-secret-change-me-please!!";
  return `th-${createHmac("sha256", secret).update(appointmentId).digest("hex").slice(0, 24)}`;
}
