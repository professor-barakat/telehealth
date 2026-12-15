// Request bodies for imaging-orders/check (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";
import { IMAGING_MODALITIES } from "@/lib/imaging";

export const Body = z.object({ patientId: z.string().min(1), modality: z.enum(IMAGING_MODALITIES), contrast: z.boolean().optional() });

export const bodies = { POST: Body };
