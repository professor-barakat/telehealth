import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requireUser, requireDoctor, assertCanAccessPatient } from "@/server/auth";
import { createFollowUpReminder } from "@/server/reminders";
import { audit, notify } from "@/server/audit";

export const GET = handle(async (req: Request) => {
  const user = await requireUser("patient", "doctor");
  const qPatient = new URL(req.url).searchParams.get("patientId");
  if (user.role === "doctor" && qPatient) await assertCanAccessPatient(user, qPatient);
  const where =
    user.role === "patient"
      ? { patientId: user.patientId! }
      : qPatient
      ? { patientId: qPatient, doctorId: user.doctorId! }
      : { doctorId: user.doctorId! };
  const list = await db.followUp.findMany({
    where, orderBy: { createdAt: "desc" },
    include: { patient: { include: { user: { select: { name: true } } } } },
  });
  return ok(list.map((f) => ({ ...f, patientName: f.patient.user.name, patient: undefined })));
});

const Body = z.object({
  patientId: z.string(),
  appointmentId: z.string().optional(),
  instructions: z.string().min(5),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const POST = handle(async (req: Request) => {
  const user = await requireDoctor();
  const b = Body.parse(await req.json());
  await assertCanAccessPatient(user, b.patientId);
  const dueDate = b.dueDate ? new Date(`${b.dueDate}T08:00:00Z`) : null;
  if (dueDate && dueDate.getTime() < Date.now()) throw new ApiError(400, "Due date is in the past");
  const fu = await db.followUp.create({
    data: { patientId: b.patientId, appointmentId: b.appointmentId, doctorId: user.doctorId, instructions: b.instructions, dueDate, status: dueDate ? "scheduled" : "pending" },
    include: { patient: true },
  });
  if (dueDate) await createFollowUpReminder(b.patientId, fu.id, dueDate, b.instructions);
  await audit(user.id, "CREATE", "follow_ups", fu.id);
  await notify(fu.patient.userId, "خطة متابعة", b.instructions, "reminder");
  return ok(fu, { status: 201 });
});
