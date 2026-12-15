// Request bodies for lab/tests/import (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ csv: z.string().min(1).max(500_000), apply: z.boolean().default(false) });

export const bodies = { POST: Body };
