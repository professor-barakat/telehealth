// Request bodies for followups (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({
  patientId: z.string(),
  appointmentId: z.string().optional(),
  instructions: z.string().min(5),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const bodies = { POST: Body };
