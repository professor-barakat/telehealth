// Request bodies for lab-orders/[id]/results (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({
  results: z.array(z.object({
    itemId: z.string(),
    value: z.number().finite().optional(),
    valueText: z.string().max(500).optional(),
    unit: z.string().max(20).optional(),
  })).min(1),
});

export const bodies = { POST: Body };
