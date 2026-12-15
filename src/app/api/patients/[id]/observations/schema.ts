// Request bodies for patients/[id]/observations (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";
import { VITAL_BY_CODE } from "@/lib/vitals";

export const Body = z.object({
  code: z.string().refine((c) => !!VITAL_BY_CODE[c], "Unknown measurement"),
  value: z.number().finite(),
  takenAt: z.string().optional(),
});

export const bodies = { POST: Body };
