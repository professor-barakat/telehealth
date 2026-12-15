// Request bodies for admin/users/[id] (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ status: z.enum(["active", "inactive"]).optional(), doctorIds: z.array(z.string()).max(50).optional() });

export const bodies = { PATCH: Body };
