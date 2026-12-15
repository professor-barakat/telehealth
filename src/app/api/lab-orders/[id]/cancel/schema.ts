// Request bodies for lab-orders/[id]/cancel (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ reason: z.string().min(2).max(300) });

export const bodies = { POST: Body };
