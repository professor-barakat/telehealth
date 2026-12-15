// Request bodies for consultations/[appointmentId]/consent (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ consent: z.boolean() });

export const bodies = { POST: Body };
