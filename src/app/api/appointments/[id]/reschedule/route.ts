import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requireUser } from "@/server/auth";
import { audit, notify } from "@/server/audit";
import { rescheduleAppointment } from "@/server/scheduling";

// T-039: the patient or the doctor moves an appointment to another free slot with the same doctor.
const Body = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{2}:\d{2}$/) });

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("patient", "doctor");
  const { id } = await params;
  const { date, time } = Body.parse(await req.json());
  const apt = await db.appointment.findUnique({ where: { id }, include: { patient: { select: { userId: true } }, doctor: { select: { userId: true } } } });
  if (!apt) throw new ApiError(404, "Not found");
  const mine = (user.role === "patient" && apt.patientId === user.patientId) || (user.role === "doctor" && apt.doctorId === user.doctorId);
  if (!mine) throw new ApiError(403, "Forbidden");
  const updated = await rescheduleAppointment(id, date, time);
  const other = user.role === "patient" ? apt.doctor.userId : apt.patient.userId;
  await notify(other, "ميعاد اتغير", `الميعاد اتنقل ليوم ${date} الساعة ${time}.`, "appointment");
  await audit(user.id, "RESCHEDULE", "appointments", id, `${apt.scheduledAt.toISOString()} → ${updated.scheduledAt.toISOString()}`, clientIp(req));
  return ok(updated);
});
