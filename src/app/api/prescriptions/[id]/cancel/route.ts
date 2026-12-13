import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requireDoctor } from "@/server/auth";
import { audit, notify } from "@/server/audit";

// T-055: a signed prescription is never edited. The prescribing doctor can cancel it with a reason;
// the verify page then shows it as cancelled, and a new one is written if needed.
const Body = z.object({ reason: z.string().min(5).max(300) });

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const me = await requireDoctor();
  const { id } = await params;
  const { reason } = Body.parse(await req.json());
  const rx = await db.prescription.findUnique({ where: { id }, include: { patient: { select: { userId: true } } } });
  if (!rx || rx.doctorId !== me.doctorId) throw new ApiError(404, "Not found");
  if (rx.status === "cancelled") throw new ApiError(409, "Already cancelled");
  await db.prescription.update({ where: { id }, data: { status: "cancelled", cancelledAt: new Date(), cancelReason: reason } });
  await db.reminder.updateMany({ where: { sourceId: { in: (await db.prescriptionItem.findMany({ where: { prescriptionId: id }, select: { id: true } })).map((i) => i.id) }, done: false }, data: { done: true } });
  await notify(rx.patient.userId, "روشتة اتلغت", "الدكتور لغى روشتة. افتح صفحة السجل عشان تشوف التفاصيل.", "result");
  await audit(me.id, "PRESCRIPTION_CANCEL", "prescriptions", id, reason, clientIp(req));
  return ok({ ok: true });
});
