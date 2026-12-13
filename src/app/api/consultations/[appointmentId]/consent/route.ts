import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requirePatient } from "@/server/auth";
import { loadConsultation } from "@/server/consultation";
import { audit } from "@/server/audit";

const Body = z.object({ consent: z.boolean() });

// Only the patient can grant or revoke transcription consent. Revoking deletes what was recorded.
export const POST = handle(async (req: Request, { params }: { params: Promise<{ appointmentId: string }> }) => {
  const user = await requirePatient();
  const { appointmentId } = await params;
  const { consent } = Body.parse(await req.json());
  const { consultation, isPatient } = await loadConsultation(user, appointmentId);
  if (!isPatient) throw new ApiError(403, "Forbidden");
  await db.consultation.update({
    where: { id: consultation.id },
    data: { transcriptionConsent: consent, consentAt: consent ? new Date() : null },
  });
  if (!consent) await db.transcriptSegment.deleteMany({ where: { consultationId: consultation.id } });
  await audit(user.id, consent ? "CONSENT_GRANTED" : "CONSENT_REVOKED", "consultations", consultation.id, "transcription", clientIp(req));
  return ok({ transcriptionConsent: consent });
});
