import { z } from "zod";
import { db } from "@/server/db";
import { requireUser } from "@/server/auth";
import { ApiError, handle, ok } from "@/server/http";
import { qidoStudiesToRows } from "@/server/migration/dicom";
import { createPreviewBatch } from "@/server/migration/pipeline";

const Body = z.object({
  hospitalId: z.string().min(1),
  baseUrl: z.string().url(),
  studyDateFrom: z.string().optional(),
  studyDateTo: z.string().optional(),
  modality: z.string().optional(),
  limit: z.number().int().min(1).max(5000).optional(),
});

// Radiology center option B: query the center's PACS over DICOMweb (QIDO-RS) instead of uploading files.
export const POST = handle(async (req: Request) => {
  const user = await requireUser("admin");
  const body = Body.parse(await req.json());
  if (!(await db.hospital.findUnique({ where: { id: body.hospitalId } }))) throw new ApiError(404, "الجهة مش موجودة");
  let rows;
  try {
    rows = await qidoStudiesToRows(body);
  } catch (e) {
    throw new ApiError(502, `مقدرناش نوصل للـ PACS: ${(e as Error).message}`);
  }
  const { batch, preview, counts } = await createPreviewBatch({
    hospitalId: body.hospitalId, sourceType: "dicomweb", fileName: new URL(body.baseUrl).host, rows,
    mapping: { baseUrl: body.baseUrl, from: body.studyDateFrom, to: body.studyDateTo }, userId: user.id,
  });
  return ok({ batchId: batch.id, preview, counts }, { status: 201 });
});
