import { db } from "@/server/db";
import { handle, ok } from "@/server/http";
import { requirePatient } from "@/server/auth";
import { CONSENT_LABELS_AR, CONSENT_POLICY_VERSION, consentStateAt, type ConsentType } from "@/server/consent";

// T-079: the patient's own consent history, newest first.
export const GET = handle(async () => {
  const me = await requirePatient();
  const [rows, current] = await Promise.all([
    db.consentRecord.findMany({ where: { patientId: me.patientId }, orderBy: { createdAt: "desc" }, take: 200 }),
    consentStateAt(me.patientId),
  ]);
  return ok({
    policyVersion: CONSENT_POLICY_VERSION,
    current,
    history: rows.map((r) => ({ id: r.id, type: r.type, label: CONSENT_LABELS_AR[r.type as ConsentType] ?? r.type, granted: r.granted, policyVersion: r.policyVersion, source: r.source, at: r.createdAt })),
  });
});
