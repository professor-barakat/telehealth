import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requireUser } from "@/server/auth";
import { audit } from "@/server/audit";
import { fillFreedSlot } from "@/server/scheduling";
import { refundOnCancel } from "@/server/payments";

const Body = z.object({ status: z.enum(["cancelled", "confirmed", "completed", "no-show"]) });

export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("patient", "doctor");
  const { id } = await params;
  const { status } = Body.parse(await req.json());
  const apt = await db.appointment.findUnique({ where: { id } });
  if (!apt) throw new ApiError(404, "Not found");
  const isOwnerPatient = user.role === "patient" && apt.patientId === user.patientId;
  const isOwnerDoctor = user.role === "doctor" && apt.doctorId === user.doctorId;
  if (!isOwnerPatient && !isOwnerDoctor) throw new ApiError(403, "Forbidden");
  if (isOwnerPatient && status !== "cancelled") throw new ApiError(403, "Patients can only cancel");
  if (["completed", "cancelled"].includes(apt.status)) throw new ApiError(409, `Appointment already ${apt.status}`);

  const updated = await db.appointment.update({
    where: { id },
    data: { status, ...(status === "cancelled" ? { slotKey: null } : {}) }, // free the slot
  });
  if (status === "cancelled") {
    await db.reminder.deleteMany({ where: { sourceId: id, kind: "appointment", done: false } });
    // T-040: offer the freed slot to the waitlist.
    const filled = await fillFreedSlot(apt.doctorId, apt.scheduledAt);
    if (filled) await audit(user.id, "WAITLIST_FILL", "waitlist", filled.entryId, filled.action, clientIp(req));
    // T-070: give back what the refund rule says, if it was paid
    await refundOnCancel("appointment", id, isOwnerPatient ? "patient" : "doctor", user.id);
  }
  await audit(user.id, "UPDATE", "appointments", id, `Status → ${status}`, clientIp(req));
  return ok(updated);
});
