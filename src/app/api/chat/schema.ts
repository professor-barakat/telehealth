// Request bodies for chat (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ message: z.string().min(1).max(1500) });

export const bodies = { POST: Body };
