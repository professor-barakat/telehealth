// Request bodies for appointments (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({
  doctorId: z.string(),
  date: z.string(),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  type: z.enum(["initial", "follow-up"]),
  reason: z.string().max(500).optional(),
  triageId: z.string().optional(),
});

export const bodies = { POST: Body };
