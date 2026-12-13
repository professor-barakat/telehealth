import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, ApiError, clientIp } from "@/server/http";
import { requirePatient } from "@/server/auth";
import { triageSymptoms } from "@/server/ai/services";
import { ageFrom } from "@/server/clinical/risk";
import { audit } from "@/server/audit";
import { applyTriageRules, finalTriage, EMERGENCY_ADVICE_AR } from "@/lib/triage-rules";

const Body = z.object({ text: z.string().min(5).max(2000) });

// T-019: fixed rules first. An emergency the rules find is answered at once, without the model,
// and works even when AI consent is off. Otherwise the model routes the patient, and its urgency
// can never be lower than what the rules found.
export const POST = handle(async (req: Request) => {
  const user = await requirePatient();
  const { text } = Body.parse(await req.json());
  const p = await db.patientProfile.findUniqueOrThrow({ where: { id: user.patientId } });
  const age = ageFrom(p.dateOfBirth);
  const rules = applyTriageRules(text, { age });

  if (rules.urgency === "emergency") {
    const triage = await db.triage.create({
      data: { patientId: p.id, inputText: text, suggestedSpecialty: rules.specialty ?? "Emergency", urgency: "emergency", redFlags: rules.redFlags, advice: EMERGENCY_ADVICE_AR },
    });
    await audit(user.id, "TRIAGE_RULES", "triage", triage.id, `emergency: ${rules.ruleIds.join(", ")}`, clientIp(req));
    return ok({
      id: triage.id, specialty: rules.specialty ?? "Emergency", urgency: "emergency", redFlags: rules.redFlags, adviceAr: EMERGENCY_ADVICE_AR,
      reasoning: `Fixed safety rules matched: ${rules.ruleIds.join(", ")}`, followUpQuestionsAr: [], confidence: 1,
      provider: "rules", model: "triage-rules-v2", bookingBlocked: true,
    });
  }

  if (!p.consentAiProcessing) throw new ApiError(403, "AI processing consent is off in your settings");
  const { data, output } = await triageSymptoms(p.id, text, { age, gender: p.gender });
  const { urgency, redFlags, specialty, adviceAr, raisedFrom } = finalTriage(rules, data);
  const triage = await db.triage.create({
    data: { patientId: p.id, inputText: text, suggestedSpecialty: specialty, urgency, redFlags, advice: adviceAr, aiOutputId: output.id },
  });
  const raised = raisedFrom ? ` (raised by rules from ${raisedFrom})` : "";
  await audit(user.id, "AI_TRIAGE", "triage", triage.id, `${urgency} → ${specialty}${raised}`, clientIp(req));
  return ok({ id: triage.id, ...data, specialty, urgency, redFlags, adviceAr, provider: output.provider, model: output.model, bookingBlocked: urgency === "emergency" });
});
