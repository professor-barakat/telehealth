import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requireDoctor, assertCanAccessPatient } from "@/server/auth";
import { readUpload } from "@/server/uploads";
import { analyzeImage } from "@/server/ai/services";
import { audit } from "@/server/audit";

const Body = z.object({ question: z.string().max(500).default("") });

// Assistive image analysis — doctors only, output is decision support, never a report.
export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireDoctor();
  const { id } = await params;
  const { question } = Body.parse(await req.json().catch(() => ({})));
  const doc = await db.document.findUnique({ where: { id } });
  if (!doc) throw new ApiError(404, "Not found");
  await assertCanAccessPatient(user, doc.patientId);
  if (!doc.mimeType.startsWith("image/")) throw new ApiError(400, "Only image files can be analysed");
  const buf = await readUpload(doc.storagePath);
  const { data, output } = await analyzeImage(doc.patientId, { mimeType: doc.mimeType, base64: buf.toString("base64"), name: doc.name }, question);
  await audit(user.id, "AI_IMAGE", "documents", doc.id, `urgent=${data.urgentReview}`);
  return ok({ ...data, aiOutputId: output.id, provider: output.provider, model: output.model });
});
