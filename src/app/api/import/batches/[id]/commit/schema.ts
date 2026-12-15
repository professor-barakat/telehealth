// Request bodies for import/batches/[id]/commit (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Decision = z.discriminatedUnion("action", [
  z.object({ action: z.literal("new") }),
  z.object({ action: z.literal("merge"), patientId: z.string().min(1) }),
  z.object({ action: z.literal("skip") }),
]);
export const Body = z.object({ decisions: z.record(z.string(), Decision).default({}) });

export const bodies = { POST: Body };
