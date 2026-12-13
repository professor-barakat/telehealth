import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requirePatient } from "@/server/auth";
import { audit } from "@/server/audit";

export const DELETE = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const me = await requirePatient();
  const { id } = await params;
  const e = await db.waitlistEntry.findUnique({ where: { id } });
  if (!e || e.patientId !== me.patientId) throw new ApiError(404, "Not found");
  if (e.status !== "waiting") throw new ApiError(409, `Already ${e.status}`);
  await db.waitlistEntry.update({ where: { id }, data: { status: "cancelled", resolvedAt: new Date() } });
  await audit(me.id, "WAITLIST_LEAVE", "waitlist", id, undefined, clientIp(req));
  return ok({ ok: true });
});
