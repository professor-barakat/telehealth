import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requireDoctor } from "@/server/auth";
import { preVisitBrief } from "@/server/ai/services";

type Ctx = { params: Promise<{ appointmentId: string }> };

async function load(doctorId: string, appointmentId: string) {
  const apt = await db.appointment.findUnique({ where: { id: appointmentId }, include: { patient: { include: { user: { select: { name: true } } } } } });
  if (!apt || apt.doctorId !== doctorId) throw new ApiError(404, "Not found");
  return apt;
}

// GET returns the latest stored brief; POST regenerates it.
export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const user = await requireDoctor();
  const { appointmentId } = await params;
  const apt = await load(user.doctorId, appointmentId);
  const last = await db.aIOutput.findFirst({ where: { serviceType: "pre_consultation_summary", appointmentId, status: "completed" }, orderBy: { createdAt: "desc" } });
  return ok({ patientName: apt.patient.user.name, patientId: apt.patientId, scheduledAt: apt.scheduledAt, brief: last });
});

export const POST = handle(async (_req: Request, { params }: Ctx) => {
  const user = await requireDoctor();
  const { appointmentId } = await params;
  const apt = await load(user.doctorId, appointmentId);
  const { output } = await preVisitBrief(apt.patientId, appointmentId);
  return ok({ patientName: apt.patient.user.name, patientId: apt.patientId, scheduledAt: apt.scheduledAt, brief: output });
});
