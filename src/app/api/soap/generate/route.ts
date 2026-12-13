import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requireDoctor } from "@/server/auth";
import { loadConsultation } from "@/server/consultation";
import { soapDraft } from "@/server/ai/services";
import { audit } from "@/server/audit";

const Body = z.object({ appointmentId: z.string(), doctorNotes: z.string().max(10000).default("") });

export const POST = handle(async (req: Request) => {
  const user = await requireDoctor();
  const { appointmentId, doctorNotes } = Body.parse(await req.json());
  const { apt, consultation } = await loadConsultation(user, appointmentId);
  const segs = consultation.transcriptionConsent
    ? await db.transcriptSegment.findMany({ where: { consultationId: consultation.id }, orderBy: { createdAt: "asc" } })
    : [];
  const { data, output } = await soapDraft(apt.patientId, apt.id, {
    transcript: segs.map((s) => `${s.speaker}: ${s.text}`).join("\n"),
    intake: apt.intake[0]?.structuredComplaint || apt.intake[0]?.rawText || "",
    doctorNotes,
  });
  const last = await db.soapNote.findFirst({ where: { appointmentId }, orderBy: { version: "desc" } });
  const note = await db.soapNote.create({
    data: {
      appointmentId,
      subjective: data.subjective, objective: data.objective, assessment: data.assessment, plan: data.plan,
      icd10: data.icd10.map((c) => ({ ...c, accepted: false })),
      aiOutputId: output.id, version: (last?.version ?? 0) + 1,
    },
  });
  await audit(user.id, "AI_SOAP_DRAFT", "soap_notes", note.id, `v${note.version}`);
  return ok({ note, missingInfo: data.missingInfo, confidence: output.confidence, provider: output.provider, model: output.model });
});
