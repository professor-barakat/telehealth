import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requireUser, assertCanAccessPatient } from "@/server/auth";
import { objectStore, SIGNED_LINK_SECONDS } from "@/server/storage";
import { audit } from "@/server/audit";

// T-007: a link to one file that works for 5 minutes without a session, for the phone app's
// viewer and for downloads. The access check and the audit entry happen here, when it is made.
export const GET = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser("patient", "doctor");
  const { id } = await params;
  const doc = await db.document.findUnique({ where: { id } });
  if (!doc) throw new ApiError(404, "Not found");
  await assertCanAccessPatient(user, doc.patientId);
  const now = new Date();
  const url = objectStore().signedUrl(doc.storagePath, { expiresIn: SIGNED_LINK_SECONDS, fileName: doc.name, contentType: doc.mimeType, now });
  await audit(user.id, "LINK", "documents", doc.id, doc.name, clientIp(req));
  return ok({ url, expiresAt: new Date(now.getTime() + SIGNED_LINK_SECONDS * 1000).toISOString() });
});
