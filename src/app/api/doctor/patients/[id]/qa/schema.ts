// Request bodies for doctor/patients/[id]/qa (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ question: z.string().min(3).max(500) });

export const bodies = { POST: Body };
