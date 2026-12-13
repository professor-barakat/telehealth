import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requireDoctor } from "@/server/auth";
import { loadConsultation } from "@/server/consultation";
import { audit } from "@/server/audit";

export const POST = handle(async (_req: Request, { params }: { params: Promise<{ appointmentId: string }> }) => {
  const user = await requireDoctor();
  const { appointmentId } = await params;
  const { consultation } = await loadConsultation(user, appointmentId);
  await db.consultation.update({ where: { id: consultation.id }, data: { status: "completed", endedAt: new Date() } });
  await audit(user.id, "END", "consultations", consultation.id);
  return ok({ status: "completed" });
});
