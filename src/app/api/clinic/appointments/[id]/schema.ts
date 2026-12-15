// Request bodies for clinic/appointments/[id] (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.union([
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("move"), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{2}:\d{2}$/) }),
]);

export const bodies = { PATCH: Body };
