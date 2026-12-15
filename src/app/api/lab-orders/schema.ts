// Request bodies for lab-orders (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({
  patientId: z.string().optional(),
  appointmentId: z.string().optional(),
  clinicalNotes: z.string().max(1000).optional(),
  tests: z.array(z.object({ code: z.string().min(1), name: z.string().optional() })).min(1).max(30),
});

export const bodies = { POST: Body };
