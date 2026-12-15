// Request bodies for prescriptions/check (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Dose = z.object({ medication: z.string(), dosage: z.string(), timesPerDay: z.number().int().min(1).max(6) });
export const Body = z.object({ patientId: z.string(), medications: z.array(z.string()).max(20), doses: z.array(Dose).max(20).optional() });

export const bodies = { POST: Body };
