import { requireUser, assertCanAccessPatient } from "@/server/auth";
import { audit } from "@/server/audit";
import { patientEverything } from "@/server/fhir";
import { searchsetBundle } from "@/lib/fhir/export";
import { fhirHandle, fhirJson } from "../../../respond";

// Patient/$everything (served at /everything because "$" is awkward in route folders).
export const GET = fhirHandle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("patient", "doctor");
  const { id } = await ctx.params;
  await assertCanAccessPatient(user, id);
  const resources = await patientEverything(id);
  await audit(user.id, "fhir.export", "Patient", id, `${resources.length} resources`);
  return fhirJson(searchsetBundle(resources, req.url));
});
