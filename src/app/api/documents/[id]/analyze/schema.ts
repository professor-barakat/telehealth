// Request bodies for documents/[id]/analyze (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ question: z.string().max(500).default("") });

export const bodies = { POST: Body };
