import { z } from "zod";
import { handle, ok } from "@/server/http";
import { requireDoctor, assertCanAccessPatient } from "@/server/auth";
import { safetyCheck } from "@/server/prescribing";

const Dose = z.object({ medication: z.string(), dosage: z.string(), timesPerDay: z.number().int().min(1).max(6) });
const Body = z.object({ patientId: z.string(), medications: z.array(z.string()).max(20), doses: z.array(Dose).max(20).optional() });

export const POST = handle(async (req: Request) => {
  const user = await requireDoctor();
  const b = Body.parse(await req.json());
  await assertCanAccessPatient(user, b.patientId);
  return ok(await safetyCheck(b.patientId, b.medications, b.doses ?? []));
});
