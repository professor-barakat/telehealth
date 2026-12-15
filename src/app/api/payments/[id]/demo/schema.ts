// Request bodies for payments/[id]/demo (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ outcome: z.enum(["paid", "failed"]) });

export const bodies = { POST: Body };
