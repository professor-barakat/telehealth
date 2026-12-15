// Request bodies for v1/devices (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const DeleteBody = z.object({ token: z.string().min(1) });

export const bodies = { DELETE: DeleteBody };
