// Request bodies for import/code-mappings (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({
  hospitalId: z.string().min(1),
  items: z.array(z.object({ localCode: z.string().trim().min(1), loinc: z.string().trim().min(3) })).min(1),
});

export const bodies = { POST: Body };
