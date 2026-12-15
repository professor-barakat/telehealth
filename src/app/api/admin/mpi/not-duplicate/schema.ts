// Request bodies for admin/mpi/not-duplicate (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ aId: z.string().min(1), bId: z.string().min(1) });

export const bodies = { POST: Body };
