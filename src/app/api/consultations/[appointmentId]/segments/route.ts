import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requireUser } from "@/server/auth";
import { loadConsultation } from "@/server/consultation";

const Body = z.object({ text: z.string().min(1).max(2000) });

// Each participant's browser transcribes its own microphone (Web Speech API) and posts the text.
// The server refuses to store anything without the patient's consent.
export const POST = handle(async (req: Request, { params }: { params: Promise<{ appointmentId: string }> }) => {
  const user = await requireUser("patient", "doctor");
  const { appointmentId } = await params;
  const { text } = Body.parse(await req.json());
  const { consultation } = await loadConsultation(user, appointmentId);
  if (!consultation.transcriptionConsent) throw new ApiError(403, "Patient has not consented to transcription");
  if (consultation.status === "completed") throw new ApiError(409, "Consultation has ended");
  const seg = await db.transcriptSegment.create({
    data: { consultationId: consultation.id, speaker: user.role === "doctor" ? "doctor" : "patient", text },
  });
  return ok(seg, { status: 201 });
});
