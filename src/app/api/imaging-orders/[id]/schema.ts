// Request bodies for imaging-orders/[id] (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel"), reason: z.string().trim().min(2).max(300) }),
  z.object({ action: z.literal("link"), studyId: z.string().min(1) }),
]);

export const bodies = { PATCH: Body };
