// Request bodies for triage (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ text: z.string().min(5).max(2000) });

export const bodies = { POST: Body };
