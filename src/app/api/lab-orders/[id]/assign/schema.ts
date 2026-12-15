// Request bodies for lab-orders/[id]/assign (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ collectorId: z.string() });

export const bodies = { POST: Body };
