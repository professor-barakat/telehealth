import { z } from "zod";
import { handle, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { createImagingOrder, listImagingOrders } from "@/server/imaging";
import { IMAGING_MODALITIES } from "@/lib/imaging";

export const GET = handle(async (req: Request) => {
  const user = await requireUser("patient", "doctor");
  const q = new URL(req.url).searchParams;
  return ok(await listImagingOrders(user, { patientId: q.get("patientId") ?? undefined, status: q.get("status") ?? undefined }));
});

const ImagingOrderBody = z.object({
  patientId: z.string().min(1),
  appointmentId: z.string().optional(),
  modality: z.enum(IMAGING_MODALITIES),
  bodyPart: z.string().trim().min(2).max(120),
  clinicalQuestion: z.string().trim().min(3).max(1000),
  urgency: z.enum(["routine", "urgent"]).optional(),
  contrast: z.boolean().optional(),
});

export const POST = handle(async (req: Request) => {
  const user = await requireUser("doctor");
  return ok(await createImagingOrder(user, ImagingOrderBody.parse(await req.json())), { status: 201 });
});
