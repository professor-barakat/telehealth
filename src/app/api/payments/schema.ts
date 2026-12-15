// Request bodies for payments (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ kind: z.enum(["appointment", "lab_order"]), refId: z.string().min(1) });

export const bodies = { POST: Body };
