import { handle, ok } from "@/server/http";
import { requireDoctor, assertCanAccessPatient } from "@/server/auth";
import { safetyCheck } from "@/server/prescribing";
import { Body } from "./schema";

export const POST = handle(async (req: Request) => {
  const user = await requireDoctor();
  const b = Body.parse(await req.json());
  await assertCanAccessPatient(user, b.patientId);
  return ok(await safetyCheck(b.patientId, b.medications, b.doses ?? []));
});
