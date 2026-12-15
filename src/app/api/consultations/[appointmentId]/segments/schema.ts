// Request bodies for consultations/[appointmentId]/segments (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ text: z.string().min(1).max(2000) });

export const bodies = { POST: Body };
