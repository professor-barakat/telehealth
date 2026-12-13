import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requireDoctor } from "@/server/auth";

export const GET = handle(async (req: Request) => {
  const user = await requireDoctor();
  const appointmentId = new URL(req.url).searchParams.get("appointmentId");
  if (!appointmentId) throw new ApiError(400, "appointmentId required");
  const apt = await db.appointment.findUnique({ where: { id: appointmentId }, include: { patient: { include: { user: { select: { name: true } } } } } });
  if (!apt || apt.doctorId !== user.doctorId) throw new ApiError(404, "Not found");
  const note = await db.soapNote.findFirst({ where: { appointmentId }, orderBy: { version: "desc" } });
  const ai = note?.aiOutputId ? await db.aIOutput.findUnique({ where: { id: note.aiOutputId } }) : null;
  return ok({
    appointment: { id: apt.id, patientId: apt.patientId, patientName: apt.patient.user.name, scheduledAt: apt.scheduledAt, status: apt.status },
    note,
    ai: ai ? { provider: ai.provider, model: ai.model, confidence: ai.confidence, missingInfo: (ai.content as { missingInfo?: string[] })?.missingInfo ?? [] } : null,
  });
});
