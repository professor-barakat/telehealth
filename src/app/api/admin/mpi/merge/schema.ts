// Request bodies for admin/mpi/merge (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ survivorId: z.string().min(1), mergedId: z.string().min(1), reason: z.string().trim().min(5).max(500) });

export const bodies = { POST: Body };
