import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { loadConsultation, videoRoom } from "@/server/consultation";

type Ctx = { params: Promise<{ appointmentId: string }> };

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const user = await requireUser("patient", "doctor");
  const { appointmentId } = await params;
  const { apt, consultation } = await loadConsultation(user, appointmentId);
  // Transcript is only ever returned when the patient consented.
  const segments = consultation.transcriptionConsent
    ? await db.transcriptSegment.findMany({ where: { consultationId: consultation.id }, orderBy: { createdAt: "asc" } })
    : [];
  const soap = await db.soapNote.findFirst({ where: { appointmentId }, orderBy: { version: "desc" }, select: { id: true, status: true } });
  return ok({
    appointment: {
      id: apt.id, scheduledAt: apt.scheduledAt, status: apt.status, type: apt.type,
      patientId: apt.patientId, patientName: apt.patient.user.name,
      doctorName: apt.doctor.user.name, doctorSpecialty: apt.doctor.specialty,
    },
    consultation: {
      id: consultation.id, status: consultation.status, transcriptionConsent: consultation.transcriptionConsent,
      startedAt: consultation.startedAt, endedAt: consultation.endedAt,
    },
    intake: apt.intake[0] ? { text: apt.intake[0].structuredComplaint || apt.intake[0].rawText } : null,
    segments,
    soap,
    video: { jitsiDomain: process.env.JITSI_DOMAIN || null, room: videoRoom(apt.id) },
  });
});
