// Request bodies for waitlist (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({
  doctorId: z.string().optional(),
  specialty: z.string().max(60).optional(),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  autoBook: z.boolean().default(true),
  reason: z.string().max(300).optional(),
});

export const bodies = { POST: Body };
