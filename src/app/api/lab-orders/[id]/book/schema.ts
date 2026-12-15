// Request bodies for lab-orders/[id]/book (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({
  labId: z.string(),
  mode: z.enum(["in_lab", "home"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  address: z.string().max(300).optional(),
  area: z.string().max(80).optional(),
  addressNotes: z.string().max(300).optional(),
  contactPhone: z.string().max(20).optional(),
  addressConsent: z.boolean().optional(),
});

export const bodies = { POST: Body };
