import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError } from "@/server/http";
import { requirePatient } from "@/server/auth";
import { triageSymptoms } from "@/server/ai/services";
import { ageFrom } from "@/server/clinical/risk";
import { audit } from "@/server/audit";

const Body = z.object({ text: z.string().min(5).max(2000) });

export const POST = handle(async (req: Request) => {
  const user = await requirePatient();
  const { text } = Body.parse(await req.json());
  const p = await db.patientProfile.findUniqueOrThrow({ where: { id: user.patientId } });
  if (!p.consentAiProcessing) throw new ApiError(403, "AI processing consent is off in your settings");
  const { data, output } = await triageSymptoms(p.id, text, { age: ageFrom(p.dateOfBirth), gender: p.gender });
  const triage = await db.triage.create({
    data: {
      patientId: p.id, inputText: text, suggestedSpecialty: data.specialty, urgency: data.urgency,
      redFlags: data.redFlags, advice: data.adviceAr, aiOutputId: output.id,
    },
  });
  await audit(user.id, "AI_TRIAGE", "triage", triage.id, `${data.urgency} → ${data.specialty}`);
  return ok({ id: triage.id, ...data, provider: output.provider, model: output.model });
});
