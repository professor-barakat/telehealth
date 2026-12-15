// Request bodies for soap/generate (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ appointmentId: z.string(), doctorNotes: z.string().max(10000).default("") });

export const bodies = { POST: Body };
