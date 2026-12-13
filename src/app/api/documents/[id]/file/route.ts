import { db } from "@/server/db";
import { handle, ApiError } from "@/server/http";
import { requireUser, assertCanAccessPatient } from "@/server/auth";
import { readUpload } from "@/server/uploads";
import { audit } from "@/server/audit";

export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("patient", "doctor");
  const { id } = await params;
  const doc = await db.document.findUnique({ where: { id } });
  if (!doc) throw new ApiError(404, "Not found");
  await assertCanAccessPatient(user, doc.patientId);
  const buf = await readUpload(doc.storagePath);
  await audit(user.id, "VIEW", "documents", doc.id, doc.name);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(doc.name)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
