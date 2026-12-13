import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requireUser, assertCanAccessPatient } from "@/server/auth";
import { readUpload } from "@/server/uploads";
import { extractDocument } from "@/server/ai/services";
import { audit } from "@/server/audit";
import { VITAL_BY_CODE } from "@/lib/vitals";

// AI 6/8: OCR + structured extraction. Extracted values are saved as UNVERIFIED observations
// until a doctor verifies them.
export const POST = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("patient", "doctor");
  const { id } = await params;
  const doc = await db.document.findUnique({ where: { id } });
  if (!doc) throw new ApiError(404, "Not found");
  await assertCanAccessPatient(user, doc.patientId);
  const buf = await readUpload(doc.storagePath);
  const isText = doc.mimeType === "text/plain";
  const { data, output } = await extractDocument(doc.patientId, {
    id: doc.id, name: doc.name, mimeType: doc.mimeType,
    base64: isText ? "" : buf.toString("base64"),
    text: isText ? buf.toString("utf8") : null,
  });

  await db.document.update({
    where: { id: doc.id },
    data: { extractedText: `${data.summary}\n\n${data.extractedText}`, status: "processed", isExternal: doc.isExternal || data.isExternalReport },
  });
  await db.observation.deleteMany({ where: { documentId: doc.id, verified: false } }); // re-run safe
  const known = data.values.filter((v) => v.code !== "other" && VITAL_BY_CODE[v.code]);
  if (known.length) {
    await db.observation.createMany({
      data: known.map((v) => ({
        patientId: doc.patientId, code: v.code, label: v.label, value: v.value, unit: v.unit,
        source: doc.isExternal || data.isExternalReport ? "external" : "ai_extracted",
        verified: false, documentId: doc.id,
        takenAt: v.date ? new Date(v.date) : doc.uploadedAt,
      })),
    });
  }
  await audit(user.id, "AI_EXTRACT", "documents", doc.id, `${known.length} values extracted`);
  return ok({ ...data, savedValues: known.length, aiOutputId: output.id, provider: output.provider, confidence: output.confidence });
});
