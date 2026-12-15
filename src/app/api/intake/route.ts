import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requirePatient } from "@/server/auth";
import { audit } from "@/server/audit";
import { Body } from "./schema";

export const GET = handle(async () => {
  const user = await requirePatient();
  return ok(await db.intakeForm.findMany({ where: { patientId: user.patientId }, orderBy: { createdAt: "desc" } }));
});

export const POST = handle(async (req: Request) => {
  const user = await requirePatient();
  const b = Body.parse(await req.json());
  const apt = await db.appointment.findUnique({ where: { id: b.appointmentId } });
  if (!apt || apt.patientId !== user.patientId) throw new ApiError(404, "Appointment not found");
  const form = await db.intakeForm.create({
    data: { ...b, patientId: user.patientId, confirmedByPatient: true },
  });
  await audit(user.id, "CREATE", "intake_forms", form.id, `Intake (${b.inputMode}) for ${b.appointmentId}`, clientIp(req));
  return ok(form, { status: 201 });
});
