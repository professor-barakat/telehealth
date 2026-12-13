import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requireDoctor, assertCanAccessPatient } from "@/server/auth";
import { audit } from "@/server/audit";

// Doctor verifies an AI-extracted / external / patient-reported value.
export const PATCH = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireDoctor();
  const { id } = await params;
  const o = await db.observation.findUnique({ where: { id } });
  if (!o) throw new ApiError(404, "Not found");
  await assertCanAccessPatient(user, o.patientId);
  const updated = await db.observation.update({ where: { id }, data: { verified: true, verifiedBy: user.id } });
  await audit(user.id, "VERIFY", "observations", id, `${o.label} ${o.value}`);
  return ok(updated);
});
