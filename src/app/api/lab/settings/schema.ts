// Request bodies for lab/settings (T-137). The route parses with these; scripts/openapi.ts documents them.
import { LabSettingsBody } from "@/lib/schemas/tenants";

export const bodies = { PUT: LabSettingsBody };
