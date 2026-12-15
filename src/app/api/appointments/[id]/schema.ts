// Request bodies for appointments/[id] (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ status: z.enum(["cancelled", "confirmed", "completed", "no-show"]) });

export const bodies = { PATCH: Body };
