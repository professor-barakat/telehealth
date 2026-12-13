import { requireUser, assertCanAccessPatient } from "@/server/auth";
import { audit } from "@/server/audit";
import { fhirPatient } from "@/server/fhir";
import { fhirHandle, fhirJson } from "../../respond";

export const GET = fhirHandle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("patient", "doctor");
  const { id } = await ctx.params;
  await assertCanAccessPatient(user, id);
  await audit(user.id, "fhir.read", "Patient", id);
  return fhirJson(await fhirPatient(id));
});
