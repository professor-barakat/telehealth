import "server-only";
import { db } from "./db";

/**
 * T-079: consent history. The profile keeps the current yes/no; ConsentRecord keeps every change,
 * with the policy version the patient saw, where they gave it and from which address. Rows are
 * never edited or deleted, so the platform can show what a patient had agreed to on any date.
 */
export const CONSENT_TYPES = ["telehealth", "transcription", "ai_processing"] as const;
export type ConsentType = (typeof CONSENT_TYPES)[number];
export const CONSENT_POLICY_VERSION = process.env.CONSENT_POLICY_VERSION ?? "2026-12-v1";

export const CONSENT_LABELS_AR: Record<ConsentType, string> = {
  telehealth: "الموافقة على الاستشارة عن بعد",
  transcription: "الموافقة على تفريغ صوت الاستشارة",
  ai_processing: "الموافقة على معالجة بياناتي بالذكاء الاصطناعي",
};

type Db = Pick<typeof db, "consentRecord">;

export async function recordConsents(
  patientId: string,
  changes: Partial<Record<ConsentType, boolean>>,
  meta: { source: string; byUserId: string | null; ip: string | null },
  tx: Db = db,
) {
  const rows = (Object.entries(changes) as [ConsentType, boolean | undefined][])
    .filter(([, v]) => typeof v === "boolean")
    .map(([type, granted]) => ({ patientId, type, granted: granted as boolean, policyVersion: CONSENT_POLICY_VERSION, source: meta.source, byUserId: meta.byUserId, ipAddress: meta.ip }));
  if (rows.length) await tx.consentRecord.createMany({ data: rows });
  return rows.length;
}

/** What the patient had agreed to at a given moment (latest record per type at or before `at`). */
export async function consentStateAt(patientId: string, at = new Date()) {
  const rows = await db.consentRecord.findMany({ where: { patientId, createdAt: { lte: at } }, orderBy: { createdAt: "asc" } });
  const state: Partial<Record<ConsentType, boolean>> = {};
  for (const r of rows) state[r.type as ConsentType] = r.granted;
  return state;
}
