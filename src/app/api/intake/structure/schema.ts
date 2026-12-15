// Request bodies for intake/structure (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ appointmentId: z.string(), rawText: z.string().min(3).max(5000) });

export const bodies = { POST: Body };
