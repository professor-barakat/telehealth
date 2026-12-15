// Request bodies for lab/tests (T-137). The route parses with these; scripts/openapi.ts documents them.
import { LabTestBody } from "@/lib/schemas/tenants";

export const bodies = { PUT: LabTestBody };
