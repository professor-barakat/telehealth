// Request bodies for import/quarantine/[id] (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ status: z.enum(["resolved", "discarded", "pending"]) });

export const bodies = { PATCH: Body };
