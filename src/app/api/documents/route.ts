import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requireUser, requirePatient, assertCanAccessPatient } from "@/server/auth";
import { saveUpload } from "@/server/uploads";
import { audit } from "@/server/audit";

const TYPES = ["lab_result", "imaging", "referral_letter", "prescription", "other"];

export const GET = handle(async (req: Request) => {
  const user = await requireUser("patient", "doctor");
  const patientId = user.role === "patient" ? user.patientId! : new URL(req.url).searchParams.get("patientId");
  if (!patientId) throw new ApiError(400, "patientId required");
  await assertCanAccessPatient(user, patientId);
  const docs = await db.document.findMany({ where: { patientId }, orderBy: { uploadedAt: "desc" } });
  return ok(docs.map(({ storagePath: _omit, ...d }) => d));
});

export const POST = handle(async (req: Request) => {
  const user = await requirePatient();
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "file is required");
  const type = String(form.get("type") ?? "other");
  if (!TYPES.includes(type)) throw new ApiError(400, "Invalid type");
  const stored = await saveUpload(file);
  const doc = await db.document.create({
    data: {
      patientId: user.patientId,
      name: file.name.slice(0, 200),
      type,
      isExternal: form.get("isExternal") === "true",
      sourceSystem: (form.get("sourceSystem") as string | null)?.slice(0, 120) || null,
      ...stored,
    },
  });
  await audit(user.id, "UPLOAD", "documents", doc.id, `${doc.name} (${stored.sizeBytes} bytes)`, clientIp(req));
  const { storagePath: _omit, ...safe } = doc;
  return ok(safe, { status: 201 });
});
