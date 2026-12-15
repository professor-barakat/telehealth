// Request bodies for import/dicomweb (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({
  hospitalId: z.string().min(1),
  baseUrl: z.string().url(),
  studyDateFrom: z.string().optional(),
  studyDateTo: z.string().optional(),
  modality: z.string().optional(),
  limit: z.number().int().min(1).max(5000).optional(),
});

export const bodies = { POST: Body };
