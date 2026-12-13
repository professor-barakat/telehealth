import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requireDoctor } from "@/server/auth";
import { audit } from "@/server/audit";

export const DELETE = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const me = await requireDoctor();
  const { id } = await params;
  const off = await db.timeOff.findUnique({ where: { id } });
  if (!off || off.doctorId !== me.doctorId) throw new ApiError(404, "Not found");
  await db.timeOff.delete({ where: { id } });
  await audit(me.id, "DELETE", "time_off", id, undefined, clientIp(req));
  return ok({ ok: true });
});
