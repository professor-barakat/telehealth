import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requirePatient } from "@/server/auth";

export const PATCH = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requirePatient();
  const { id } = await params;
  const r = await db.reminder.findUnique({ where: { id } });
  if (!r || r.patientId !== user.patientId) throw new ApiError(404, "Not found");
  return ok(await db.reminder.update({ where: { id }, data: { done: true } }));
});
