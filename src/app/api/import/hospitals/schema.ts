// Request bodies for import/hospitals (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({
  name: z.string().trim().min(2),
  nameAr: z.string().trim().optional(),
  type: z.enum(["hospital", "radiology_center", "lab"]),
  city: z.string().trim().optional(),
});

export const bodies = { POST: Body };
