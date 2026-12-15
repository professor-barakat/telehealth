// Request bodies for soap/[id] (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Icd = z.object({ code: z.string(), description: z.string(), confidence: z.number().optional(), accepted: z.boolean() });
export const Body = z.object({
  action: z.enum(["save", "sign", "reject"]),
  subjective: z.string().optional(),
  objective: z.string().optional(),
  assessment: z.string().optional(),
  plan: z.string().optional(),
  icd10: z.array(Icd).optional(),
});

export const bodies = { PATCH: Body };
