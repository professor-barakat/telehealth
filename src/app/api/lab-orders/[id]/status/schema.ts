// Request bodies for lab-orders/[id]/status (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ to: z.enum(["on_the_way", "sample_collected", "processing"]), note: z.string().max(300).optional() });

export const bodies = { POST: Body };
