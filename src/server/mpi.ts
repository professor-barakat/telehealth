import "server-only";
// T-090 master patient index: find duplicate patient records, merge them, and look a patient up by any identifier.
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { audit, notify } from "@/server/audit";
import { MPI_REVIEW, maskNationalId, maskPhone, scorePair, unionList, type MpiPerson } from "@/lib/mpi";
import { normalizePhone } from "@/lib/migration/normalize";
import { parseNationalId } from "@/lib/migration/national-id";

const personSelect = {
  id: true, dateOfBirth: true, gender: true, nationalId: true, mrn: true, mergedIntoId: true,
  user: { select: { name: true, phone: true, email: true, createdAt: true } },
  identifiers: { select: { hospitalId: true, system: true, value: true } },
} as const;

type Row = { id: string; dateOfBirth: Date; gender: string; nationalId: string | null; mrn: string | null; user: { name: string; phone: string | null; email: string; createdAt: Date }; identifiers: { hospitalId: string; system: string; value: string }[] };

const toPerson = (p: Row): MpiPerson => ({
  id: p.id, name: p.user.name, dateOfBirth: p.dateOfBirth.toISOString().slice(0, 10), gender: p.gender,
  phone: p.user.phone, nationalId: p.nationalId, identifiers: p.identifiers,
});

/** Identity facts only. The review screen never shows clinical content. */
const card = (p: Row) => ({
  id: p.id, name: p.user.name, dateOfBirth: p.dateOfBirth.toISOString().slice(0, 10), gender: p.gender,
  nationalId: maskNationalId(p.nationalId), phone: maskPhone(normalizePhone(p.user.phone) ?? p.user.phone),
  hospitals: p.identifiers.length, since: p.user.createdAt.toISOString().slice(0, 10),
});

const pairKey = (a: string, b: string) => (a < b ? [a, b] : [b, a]) as [string, string];

/**
 * Scans every live patient for likely duplicates. Records are compared only inside blocks
 * (same birth date, or same mobile), so the scan stays fast as the index grows.
 */
export async function findDuplicates(limit = 100) {
  const rows = (await db.patientProfile.findMany({ where: { mergedIntoId: null, user: { status: "active" } }, select: personSelect })) as Row[];
  const blocks = new Map<string, Row[]>();
  const add = (k: string, r: Row) => blocks.set(k, [...(blocks.get(k) ?? []), r]);
  for (const r of rows) {
    add(`dob:${r.dateOfBirth.toISOString().slice(0, 10)}`, r);
    const ph = normalizePhone(r.user.phone);
    if (ph) add(`ph:${ph}`, r);
  }
  const dismissed = new Set((await db.mpiNotDuplicate.findMany({ select: { aId: true, bId: true } })).map((d) => `${d.aId}|${d.bId}`));
  const seen = new Set<string>();
  const out: { a: ReturnType<typeof card>; b: ReturnType<typeof card>; score: number; decision: string; reasons: string[] }[] = [];
  for (const group of blocks.values()) {
    for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) {
      const [x, y] = [group[i], group[j]];
      const key = pairKey(x.id, y.id).join("|");
      if (seen.has(key) || dismissed.has(key)) continue;
      seen.add(key);
      const s = scorePair(toPerson(x), toPerson(y));
      if (s.decision === "different" || s.score < MPI_REVIEW) continue;
      // the older account survives by default: it is the one the patient has been using
      const [older, newer] = x.user.createdAt <= y.user.createdAt ? [x, y] : [y, x];
      out.push({ a: card(older), b: card(newer), ...s });
    }
  }
  return out.sort((p, q) => q.score - p.score).slice(0, limit);
}

export async function markNotDuplicate(aId: string, bId: string, byUserId: string) {
  if (aId === bId) throw new ApiError(400, "Pick two different records");
  const [a, b] = pairKey(aId, bId);
  await db.mpiNotDuplicate.upsert({ where: { aId_bId: { aId: a, bId: b } }, create: { aId: a, bId: b, byUserId }, update: {} });
  await audit(byUserId, "mpi.not_duplicate", "PatientProfile", `${a},${b}`);
}

/** Follows merge links to the live record. Stops after a few hops so a bad link can't loop forever. */
export async function resolvePatientId(id: string): Promise<string | null> {
  let cur: string | null = id;
  for (let i = 0; i < 5 && cur; i++) {
    const p: { id: string; mergedIntoId: string | null } | null = await db.patientProfile.findUnique({ where: { id: cur }, select: { id: true, mergedIntoId: true } });
    if (!p) return null;
    if (!p.mergedIntoId) return p.id;
    cur = p.mergedIntoId;
  }
  return null;
}

/** Finds one live patient by national ID, platform MRN, or a hospital's own record number. */
export async function lookupPatient(q: { system: "national_id" | "mrn" | "hospital_mrn"; value: string; hospitalId?: string }) {
  let id: string | null = null;
  if (q.system === "national_id") {
    const n = parseNationalId(q.value);
    if (!n.valid) throw new ApiError(400, "That national ID isn't valid");
    id = (await db.patientProfile.findUnique({ where: { nationalId: n.value }, select: { id: true } }))?.id ?? null;
  } else if (q.system === "mrn") {
    id = (await db.patientProfile.findUnique({ where: { mrn: q.value.trim() }, select: { id: true } }))?.id ?? null;
  } else {
    if (!q.hospitalId) throw new ApiError(400, "hospitalId is required for a hospital record number");
    id = (await db.patientIdentifier.findFirst({ where: { hospitalId: q.hospitalId, value: q.value.trim() }, select: { patientId: true } }))?.patientId ?? null;
  }
  if (!id) return null;
  const live = await resolvePatientId(id);
  if (!live) return null;
  const p = await db.patientProfile.findUnique({ where: { id: live }, select: { id: true, user: { select: { name: true } } } });
  return p ? { patientId: p.id, name: p.user.name, mergedFrom: live !== id ? id : undefined } : null;
}

/** Tables whose rows belong to one patient and move with a merge. */
const MOVABLE = [
  "appointment", "triage", "intakeForm", "document", "observation", "imagingStudy", "prescription",
  "followUp", "reminder", "aIOutput", "chatMessage", "labOrder", "consentRecord", "waitlistEntry",
] as const;

/**
 * Merges `mergedId` into `survivorId` in one transaction: every clinical row moves to the survivor,
 * hospital identifiers move too, lists are joined, and the merged account is switched off.
 * The merged profile is kept (empty) with a link, so old links and IDs still resolve.
 */
export async function mergePatients(survivorId: string, mergedId: string, byUserId: string, reason: string, ip?: string | null) {
  if (survivorId === mergedId) throw new ApiError(400, "Pick two different records");
  const [s, m] = await Promise.all([
    db.patientProfile.findUnique({ where: { id: survivorId }, include: { user: true, identifiers: true } }),
    db.patientProfile.findUnique({ where: { id: mergedId }, include: { user: true, identifiers: true } }),
  ]);
  if (!s || !m) throw new ApiError(404, "Patient not found");
  if (s.mergedIntoId || m.mergedIntoId) throw new ApiError(409, "One of these records was already merged");
  const sn = s.nationalId && parseNationalId(s.nationalId).valid ? parseNationalId(s.nationalId).value : null;
  const mn = m.nationalId && parseNationalId(m.nationalId).valid ? parseNationalId(m.nationalId).value : null;
  if (sn && mn && sn !== mn) throw new ApiError(409, "These records have two different national IDs, so they are two people");
  if (s.mrn && m.mrn && s.mrn !== m.mrn) throw new ApiError(409, "These records have two different platform MRNs. Fix one first");
  if (s.dateOfBirth.toISOString().slice(0, 10) !== m.dateOfBirth.toISOString().slice(0, 10) && !(sn && sn === mn))
    throw new ApiError(409, "The birth dates differ. Correct the wrong one before merging");
  const score = scorePair(toPerson(s as Row), toPerson(m as Row)).score;

  const moved: Record<string, number> = {};
  await db.$transaction(async (tx) => {
    for (const t of MOVABLE) {
      // every table here has a plain patientId column
      const r = await (tx[t] as unknown as { updateMany: (a: object) => Promise<{ count: number }> }).updateMany({ where: { patientId: mergedId }, data: { patientId: survivorId } });
      if (r.count) moved[t] = r.count;
    }
    const ids = await tx.patientIdentifier.updateMany({ where: { patientId: mergedId }, data: { patientId: survivorId } });
    if (ids.count) moved.identifiers = ids.count;
    await tx.patientProfile.update({ where: { id: mergedId }, data: { nationalId: null, mrn: null, mergedIntoId: survivorId, mergedAt: new Date() } });
    await tx.patientProfile.update({
      where: { id: survivorId },
      data: {
        nationalId: s.nationalId ?? m.nationalId,
        mrn: s.mrn ?? m.mrn,
        bloodType: s.bloodType ?? m.bloodType,
        emergencyContact: s.emergencyContact ?? m.emergencyContact,
        homeHospitalId: s.homeHospitalId ?? m.homeHospitalId,
        allergies: unionList(s.allergies, m.allergies),
        chronicConditions: unionList(s.chronicConditions, m.chronicConditions),
        currentMedications: unionList(s.currentMedications, m.currentMedications),
      },
    });
    if (!s.user.phone && m.user.phone) await tx.user.update({ where: { id: s.userId }, data: { phone: m.user.phone } });
    // the merged account can't sign in any more, and any open session ends now
    await tx.user.update({ where: { id: m.userId }, data: { status: "inactive", phone: null, sessionVersion: { increment: 1 } } });
    await tx.patientMerge.create({ data: { survivorId, mergedId, byUserId, reason, moved, score } });
  });
  await audit(byUserId, "patient.merge", "PatientProfile", survivorId, JSON.stringify({ mergedId, moved, reason }), ip);
  await notify(s.userId, "تم دمج ملفين ليك", `لقينا ملف تاني باسمك (${m.user.email}) ودمجناه في ملفك. كل مواعيدك ونتايجك بقت هنا.`, "system");
  return { survivorId, mergedId, moved };
}
