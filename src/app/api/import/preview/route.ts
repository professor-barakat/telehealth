import { db } from "@/server/db";
import { requireUser } from "@/server/auth";
import { ApiError, handle, ok } from "@/server/http";
import { parseUpload } from "@/server/migration/parse";
import { createPreviewBatch } from "@/server/migration/pipeline";
import { SOURCE_LABELS, type ColumnMapping, type SourceType } from "@/lib/migration/types";

// Steps 4-5: parse + validate + match, saved as a "preview" batch. Nothing is written to clinical tables.
export const POST = handle(async (req: Request) => {
  const user = await requireUser("admin");
  const form = await req.formData();
  const hospitalId = String(form.get("hospitalId") ?? "");
  const sourceType = String(form.get("sourceType")) as SourceType;
  if (!(sourceType in SOURCE_LABELS) || sourceType === "dicomweb") throw new ApiError(400, "نوع مصدر غير مدعوم");
  if (!(await db.hospital.findUnique({ where: { id: hospitalId } }))) throw new ApiError(404, "الجهة مش موجودة");
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  let mapping: ColumnMapping | undefined;
  try {
    mapping = form.get("mapping") ? JSON.parse(String(form.get("mapping"))) : undefined;
  } catch {
    throw new ApiError(400, "mapping مش JSON");
  }
  const parsed = await parseUpload(sourceType, files, mapping);
  // re-checking (after fixing a mapping) replaces the earlier, never-imported preview
  const replaces = form.get("replaceBatchId");
  if (replaces) await db.importBatch.deleteMany({ where: { id: String(replaces), status: "preview", hospitalId } });
  const fileName = files.length === 1 ? files[0].name : `${files.length} files`;
  const { batch, preview, counts } = await createPreviewBatch({ hospitalId, sourceType, fileName, rows: parsed.rows, mapping: parsed.mapping, userId: user.id });
  return ok({ batchId: batch.id, preview, counts, mapping: parsed.mapping }, { status: 201 });
});
