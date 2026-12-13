import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requireDoctor } from "@/server/auth";
import { loadConsultation } from "@/server/consultation";
import { liveSummary } from "@/server/ai/services";

export const POST = handle(async (_req: Request, { params }: { params: Promise<{ appointmentId: string }> }) => {
  const user = await requireDoctor();
  const { appointmentId } = await params;
  const { apt, consultation } = await loadConsultation(user, appointmentId);
  if (!consultation.transcriptionConsent) throw new ApiError(403, "No transcription consent");
  const segs = await db.transcriptSegment.findMany({ where: { consultationId: consultation.id }, orderBy: { createdAt: "asc" } });
  if (!segs.length) return ok({ bullets: [], openQuestions: [], confidence: null });
  const { data, output } = await liveSummary(apt.patientId, apt.id, segs.map((s) => `${s.speaker}: ${s.text}`).join("\n"));
  return ok({ ...data, provider: output.provider });
});
