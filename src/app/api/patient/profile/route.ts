import { z } from "zod";
import { db } from "@/server/db";
import { handle, ok, strArray, clientIp } from "@/server/http";
import { requirePatient } from "@/server/auth";
import { audit } from "@/server/audit";
import { recordConsents } from "@/server/consent";

export const GET = handle(async () => {
  const user = await requirePatient();
  const p = await db.patientProfile.findUniqueOrThrow({ where: { id: user.patientId }, include: { user: { select: { name: true, email: true, phone: true } } } });
  return ok({
    name: p.user.name, email: p.user.email, phone: p.user.phone, dateOfBirth: p.dateOfBirth, gender: p.gender, bloodType: p.bloodType,
    allergies: strArray(p.allergies), chronicConditions: strArray(p.chronicConditions), currentMedications: strArray(p.currentMedications),
    consentTelehealth: p.consentTelehealth, consentTranscription: p.consentTranscription, consentAiProcessing: p.consentAiProcessing,
  });
});

const Body = z.object({
  phone: z.string().max(30).optional(),
  allergies: z.array(z.string().max(60)).max(30).optional(),
  chronicConditions: z.array(z.string().max(80)).max(30).optional(),
  currentMedications: z.array(z.string().max(80)).max(30).optional(),
  consentTranscription: z.boolean().optional(),
  consentAiProcessing: z.boolean().optional(),
});

export const PATCH = handle(async (req: Request) => {
  const user = await requirePatient();
  const { phone, ...b } = Body.parse(await req.json());
  const before = await db.patientProfile.findUniqueOrThrow({ where: { id: user.patientId }, select: { consentTranscription: true, consentAiProcessing: true } });
  await db.patientProfile.update({ where: { id: user.patientId }, data: b });
  // T-079: keep a record of every consent change (only real changes).
  await recordConsents(user.patientId, {
    transcription: b.consentTranscription !== undefined && b.consentTranscription !== before.consentTranscription ? b.consentTranscription : undefined,
    ai_processing: b.consentAiProcessing !== undefined && b.consentAiProcessing !== before.consentAiProcessing ? b.consentAiProcessing : undefined,
  }, { source: "settings", byUserId: user.id, ip: clientIp(req) });
  if (phone !== undefined) await db.user.update({ where: { id: user.id }, data: { phone } });
  await audit(user.id, "UPDATE", "patient_profile", user.patientId, Object.keys(b).join(", "), clientIp(req));
  return ok({ ok: true });
});
