// Request bodies for imaging-orders (T-137). The route parses with these; scripts/openapi.ts documents them.
import { z } from "zod";
import { IMAGING_MODALITIES } from "@/lib/imaging";

export const ImagingOrderBody = z.object({
  patientId: z.string().min(1),
  appointmentId: z.string().optional(),
  modality: z.enum(IMAGING_MODALITIES),
  bodyPart: z.string().trim().min(2).max(120),
  clinicalQuestion: z.string().trim().min(3).max(1000),
  urgency: z.enum(["routine", "urgent"]).optional(),
  contrast: z.boolean().optional(),
});

export const bodies = { POST: ImagingOrderBody };
