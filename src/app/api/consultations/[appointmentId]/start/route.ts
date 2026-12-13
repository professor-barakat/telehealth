import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requireDoctor } from "@/server/auth";
import { loadConsultation } from "@/server/consultation";
import { audit } from "@/server/audit";

export const POST = handle(async (_req: Request, { params }: { params: Promise<{ appointmentId: string }> }) => {
  const user = await requireDoctor();
  const { appointmentId } = await params;
  const { consultation } = await loadConsultation(user, appointmentId);
  if (consultation.status === "waiting") {
    await db.consultation.update({ where: { id: consultation.id }, data: { status: "in-progress", startedAt: new Date() } });
    await db.appointment.update({ where: { id: appointmentId }, data: { status: "in-progress" } });
    await audit(user.id, "START", "consultations", consultation.id);
  }
  return ok({ status: "in-progress" });
});
