// Request bodies for auth/login (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";

export const Body = z.object({ email: z.string().email(), password: z.string().min(1) });

export const bodies = { POST: Body };
