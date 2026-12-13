import "server-only";
import { emitEvent } from "@/server/outbox";
// The migration pipeline: parsed rows -> validated + matched preview -> commit (one transaction) -> rollback.
import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { resolveCode, type HospitalCodeMapping } from "@/lib/migration/codes";
import { convertToPlatformUnit } from "@/lib/migration/units";
import { nameSimilarity } from "@/lib/migration/normalize";
import { parseNationalId } from "@/lib/migration/national-id";
import type {
  BatchCounts, ImagingRecord, MatchCandidate, ObservationRecord, ParsedRow, PatientRecord, PatientRef,
  PreviewRow, RowDecision, SourceType,
} from "@/lib/migration/types";
import { stowToOrthanc, viewerUrlFor } from "./dicom";
import { log } from "@/lib/log";

// Probabilistic matching thresholds (only used when national ID / MRN can't decide)
const AUTO_MERGE = 0.95; // name ≥ 0.95 AND same DOB AND same gender AND same mobile
const REVIEW = 0.8; // anything ≥ 0.8 goes to a human

interface ExistingPatient {
  id: string;
  name: string;
  nationalId: string | null;
  mrn: string | null;
  dateOfBirth: Date;
  gender: string;
  phone: string | null;
  identifiers: { hospitalId: string; system: string; value: string }[];
}

const dayKey = (d: Date | string) => (typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10));

async function loadContext(hospitalId: string, rows: ParsedRow[]) {
  const nids = new Set<string>();
  const mrns = new Set<string>();
  const dobs = new Set<string>();
  for (const r of rows) {
    const rec = r.record;
    if (!rec) continue;
    const ref: PatientRef = rec.kind === "patient" ? rec : rec.patient;
    if (ref.nationalId) nids.add(ref.nationalId);
    if (ref.mrn) mrns.add(ref.mrn);
    if (ref.dateOfBirth) dobs.add(ref.dateOfBirth.slice(0, 10));
  }
  const dobRanges = [...dobs].map((d) => ({ dateOfBirth: { gte: new Date(d + "T00:00:00Z"), lt: new Date(new Date(d + "T00:00:00Z").getTime() + 864e5) } }));
  const profiles = await db.patientProfile.findMany({
    where: {
      OR: [
        { nationalId: { in: [...nids] } },
        { mrn: { in: [...mrns] } },
        { identifiers: { some: { hospitalId, value: { in: [...mrns] } } } },
        ...dobRanges,
      ],
    },
    select: {
      id: true, nationalId: true, mrn: true, dateOfBirth: true, gender: true,
      user: { select: { name: true, phone: true } },
      identifiers: { select: { hospitalId: true, system: true, value: true } },
    },
  });
  const patients: ExistingPatient[] = profiles.map((p) => ({
    id: p.id, name: p.user.name, nationalId: p.nationalId, mrn: p.mrn, dateOfBirth: p.dateOfBirth,
    gender: p.gender, phone: p.user.phone, identifiers: p.identifiers,
  }));
  const mappings: HospitalCodeMapping[] = await db.codeMapping.findMany({ where: { hospitalId } });
  // patients of this hospital still waiting in quarantine: their clinical rows must wait too
  const held = new Map<string, string>();
  // (a national ID is held platform-wide; an MRN only means something inside its own hospital)
  const pending = await db.quarantineItem.findMany({
    where: { status: "pending", kind: "patient", batch: { status: "committed" } },
    select: { raw: true, rowIndex: true, batch: { select: { fileName: true, hospitalId: true } } },
  });
  for (const q of pending) {
    const r = q.raw as { nationalId?: string; mrn?: string };
    const where = `صف ${q.rowIndex} في ${q.batch.fileName}`;
    if (r?.nationalId) held.set(`nid:${r.nationalId}`, where);
    if (r?.mrn && q.batch.hospitalId === hospitalId) held.set(`mrn:${r.mrn}`, where);
  }
  return { patients, mappings, held };
}

function findDeterministic(ref: PatientRef, hospitalId: string, patients: ExistingPatient[]): { p: ExistingPatient; via: string } | null {
  if (ref.nationalId) {
    const p = patients.find((x) => x.nationalId === ref.nationalId);
    if (p) return { p, via: "نفس الرقم القومي" };
  }
  if (ref.mrn) {
    const p =
      patients.find((x) => x.identifiers.some((i) => i.hospitalId === hospitalId && i.value === ref.mrn)) ??
      patients.find((x) => x.mrn === ref.mrn && !x.identifiers.length);
    if (p) return { p, via: "نفس رقم الملف في المستشفى دي" };
  }
  return null;
}

function probabilisticCandidates(ref: PatientRef & { phone?: string }, patients: ExistingPatient[]): MatchCandidate[] {
  if (!ref.name || !ref.dateOfBirth) return [];
  const out: MatchCandidate[] = [];
  for (const p of patients) {
    if (dayKey(p.dateOfBirth) !== ref.dateOfBirth.slice(0, 10)) continue;
    // two different valid national IDs = two different people, whatever the name says
    if (ref.nationalId && p.nationalId && ref.nationalId !== p.nationalId) continue;
    const nameScore = nameSimilarity(ref.name, p.name);
    const reasons = [`نفس تاريخ الميلاد`, `تشابه الاسم ${Math.round(nameScore * 100)}%`];
    let score = 0.75 * nameScore + 0.15;
    if (ref.gender && ref.gender === p.gender) score += 0.05;
    else if (ref.gender) score -= 0.2;
    if (ref.phone && p.phone && ref.phone === p.phone) {
      score += 0.1;
      reasons.push("نفس الموبايل");
    }
    score = Math.max(0, Math.min(1, score));
    if (score >= 0.6) out.push({ patientId: p.id, name: p.name, nationalId: p.nationalId, dateOfBirth: dayKey(p.dateOfBirth), score, reasons });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 3);
}

/** Generates a stable DICOM UID (2.25 = UUID-derived root) when a RIS export has an accession number but no UID. */
export function uidFromAccession(hospitalId: string, accession: string): string {
  const h = createHash("sha256").update(`${hospitalId}:${accession}`).digest("hex").slice(0, 30);
  return "2.25." + BigInt("0x" + h).toString();
}

function describe(rec: PreviewRow["record"]): string {
  if (!rec) return "";
  if (rec.kind === "patient") return `${rec.nationalId ?? "MRN " + rec.mrn} · ${rec.dateOfBirth ?? ""}`;
  if (rec.kind === "observation") return `${rec.localCode} = ${rec.value}${rec.unit ? " " + rec.unit : ""} · ${rec.takenAt.slice(0, 10)}`;
  return `${rec.modality} · ${rec.description} · ${rec.studyDate.slice(0, 10)}${rec.instanceCount ? ` · ${rec.instanceCount} image${rec.instanceCount > 1 ? "s" : ""}` : ""}`;
}

/** Validates and matches every row against the platform DB. Writes nothing. */
export async function buildPreview(
  hospitalId: string,
  rows: ParsedRow[],
  defaultKind: PreviewRow["kind"] = "unknown"
): Promise<{ preview: PreviewRow[]; counts: BatchCounts }> {
  const { patients, mappings, held } = await loadContext(hospitalId, rows);
  const preview: PreviewRow[] = [];
  const batchPatients = new Map<string, number>(); // "nid:..." / "mrn:..." -> row index of the patient in this batch
  const batchPatientRows = new Map<number, PreviewRow>();
  const seenObs = new Set<string>();
  const seenStudies = new Set<string>();

  // existing observations / studies for duplicate detection
  const studyUids = rows.flatMap((r) => (r.record?.kind === "imaging" && r.record.studyInstanceUid ? [r.record.studyInstanceUid] : []));
  const existingStudies = new Set(
    (await db.imagingStudy.findMany({ where: { studyInstanceUid: { in: studyUids } }, select: { studyInstanceUid: true } })).map((s) => s.studyInstanceUid!)
  );

  // 1) patients first, so later rows can point at patients created by this same batch
  const ordered = [...rows].sort((a, b) => Number(b.record?.kind === "patient") - Number(a.record?.kind === "patient") || a.index - b.index);
  for (const r of ordered) {
    const base: PreviewRow = {
      index: r.index, kind: r.record?.kind ?? defaultKind, status: "rejected", record: r.record, raw: r.raw,
      messages: [...r.errors, ...r.warnings], summary: describe(r.record) || Object.values(r.raw).filter(Boolean).slice(0, 4).join(" · "),
    };
    if (!r.record) {
      base.status = r.errors.length ? "rejected" : "duplicate"; // unsupported resource with only a warning = skipped
      preview.push(base);
      continue;
    }
    const rec = r.record;

    if (rec.kind === "patient") {
      const keys = [rec.nationalId && `nid:${rec.nationalId}`, rec.mrn && `mrn:${rec.mrn}`].filter(Boolean) as string[];
      const dupOf = keys.map((k) => batchPatients.get(k)).find((x) => x != null);
      if (dupOf != null) {
        base.status = "duplicate";
        base.batchPatientIndex = dupOf;
        base.messages.unshift(`نفس المريض اللي في صف ${dupOf}: هيتدمجوا`);
        preview.push(base);
        continue;
      }
      keys.forEach((k) => batchPatients.set(k, r.index));
      batchPatientRows.set(r.index, base);
      const det = findDeterministic(rec, hospitalId, patients);
      if (det) {
        const sim = nameSimilarity(rec.name, det.p.name);
        base.patientId = det.p.id;
        if (sim < 0.6 && det.via.includes("القومي")) {
          base.status = "review";
          base.candidates = [{ patientId: det.p.id, name: det.p.name, nationalId: det.p.nationalId, dateOfBirth: dayKey(det.p.dateOfBirth), score: sim, reasons: [det.via, `بس الاسم مختلف (${Math.round(sim * 100)}%)`] }];
          base.messages.unshift(`${det.via} لكن الاسم "${det.p.name}" مختلف: محتاج مراجعة`);
        } else {
          base.status = "matched";
          base.messages.unshift(`موجود في المنصة (${det.via}): هيتربط بـ ${det.p.name}`);
        }
      } else {
        const cands = probabilisticCandidates(rec, patients);
        const best = cands[0];
        const exactPhone = best && rec.phone && patients.find((p) => p.id === best.patientId)?.phone === rec.phone;
        if (best && best.score >= AUTO_MERGE && exactPhone && !rec.nationalId) {
          base.status = "matched";
          base.patientId = best.patientId;
          base.messages.unshift(`اتطابق تلقائي مع ${best.name} (${Math.round(best.score * 100)}%: ${best.reasons.join("، ")})`);
        } else if (best && best.score >= REVIEW) {
          base.status = "review";
          base.candidates = cands;
          base.messages.unshift(`ممكن يكون ${best.name} (${Math.round(best.score * 100)}%): محتاج مراجعة`);
        } else {
          base.status = "new";
          base.messages.unshift("مريض جديد: هيتعمله ملف");
        }
      }
      preview.push(base);
      continue;
    }

    // 2) clinical rows: resolve their patient
    const ref = rec.patient;
    if (ref.nationalId && (!ref.dateOfBirth || !ref.gender)) {
      const nid = parseNationalId(ref.nationalId); // the national ID carries DOB + gender
      if (nid.valid) {
        ref.dateOfBirth ??= nid.dateOfBirth;
        ref.gender ??= nid.gender;
      }
    }
    const inBatch = [ref.nationalId && `nid:${ref.nationalId}`, ref.mrn && `mrn:${ref.mrn}`]
      .filter(Boolean)
      .map((k) => batchPatients.get(k as string))
      .find((x) => x != null);
    const det = findDeterministic(ref, hospitalId, patients);
    if (inBatch != null) {
      base.batchPatientIndex = inBatch;
      const owner = batchPatientRows.get(inBatch);
      if (owner?.patientId) base.patientId = owner.patientId;
    } else if (det) {
      base.patientId = det.p.id;
    }

    const heldAt = [ref.nationalId && held.get(`nid:${ref.nationalId}`), ref.mrn && held.get(`mrn:${ref.mrn}`)].find(Boolean);
    if (heldAt && inBatch == null) {
      base.status = "rejected";
      base.patientId = undefined;
      base.messages.unshift(`المريض ده لسه في الـ quarantine (${heldAt}): حل المراجعة الأول وبعدين ارفع الصف ده تاني`);
      preview.push(base);
      continue;
    }

    if (rec.kind === "observation") {
      const code = resolveCode(rec.localCode, mappings, rec.loinc);
      if (!code) {
        base.status = "rejected";
        base.messages.unshift(`كود التحليل "${rec.localCode}" مش متربط بـ LOINC: اربطه في خطوة الـ mapping`);
      } else if (base.patientId == null && base.batchPatientIndex == null) {
        base.status = "rejected";
        base.messages.unshift("المريض مش موجود في المنصة ولا في الملف ده: ارفع شيت المرضى الأول");
      } else {
        rec.loinc = code.loinc;
        rec.label = code.label;
        const conv = convertToPlatformUnit(code.loinc, rec.value, rec.unit || code.unit);
        if (conv.converted) base.messages.push(`اتحولت الوحدة من ${rec.unit} لـ ${conv.unit}`);
        if (conv.unknownUnit) base.messages.push(`الوحدة "${conv.unknownUnit}" مش معروفة للتحليل ده: راجع القيمة`);
        rec.value = conv.value;
        rec.unit = conv.unit || code.unit;
        const key = `${base.patientId ?? "b" + base.batchPatientIndex}|${code.platformCode}|${rec.takenAt}|${rec.value}`;
        let dup = seenObs.has(key);
        if (!dup && base.patientId) {
          dup = !!(await db.observation.findFirst({
            where: { patientId: base.patientId, code: code.platformCode, value: rec.value, takenAt: new Date(rec.takenAt) },
            select: { id: true },
          }));
        }
        seenObs.add(key);
        base.status = dup ? "duplicate" : "matched";
        base.summary = `${code.label} (${rec.localCode} → LOINC ${code.loinc}) = ${rec.value} ${rec.unit ?? ""} · ${rec.takenAt.slice(0, 10)}`;
        base.messages.unshift(dup ? "نفس النتيجة متسجلة قبل كده: هتتساب" : base.patientId ? "هتتضاف لملف المريض" : `هتتضاف للمريض الجديد في صف ${base.batchPatientIndex}`);
      }
    } else {
      const img = rec as ImagingRecord;
      if (!img.studyInstanceUid && img.accessionNumber) {
        img.studyInstanceUid = uidFromAccession(hospitalId, img.accessionNumber);
        base.messages.push("مفيش Study UID: اتعمل UID ثابت من رقم الطلب");
      }
      if (existingStudies.has(img.studyInstanceUid) || seenStudies.has(img.studyInstanceUid)) {
        base.status = "duplicate";
        base.messages.unshift("الدراسة دي موجودة قبل كده (نفس Study UID): هتتساب");
      } else if (base.patientId || base.batchPatientIndex != null) {
        base.status = "matched";
        base.messages.unshift(base.patientId ? "هتتضاف لملف المريض" : `هتتضاف للمريض الجديد في صف ${base.batchPatientIndex}`);
      } else {
        // radiology centers see many patients the platform doesn't know yet
        const cands = probabilisticCandidates(ref, patients);
        if (cands[0] && cands[0].score >= REVIEW) {
          base.status = "review";
          base.candidates = cands;
          base.messages.unshift(`ممكن يكون ${cands[0].name} (${Math.round(cands[0].score * 100)}%): محتاج مراجعة`);
        } else if (ref.name && ref.dateOfBirth && ref.gender) {
          base.status = "new";
          base.messages.unshift("مريض جديد من مركز الأشعة: هيتعمله ملف بالاسم وتاريخ الميلاد");
        } else {
          base.status = "rejected";
          base.messages.unshift("المريض مش موجود ومفيش اسم + تاريخ ميلاد + نوع كفاية نعمله ملف");
        }
      }
      seenStudies.add(img.studyInstanceUid);
    }
    preview.push(base);
  }
  preview.sort((a, b) => a.index - b.index);
  return { preview, counts: countRows(preview) };
}

export function countRows(preview: PreviewRow[]): BatchCounts {
  const c: BatchCounts = { total: preview.length, new: 0, matched: 0, review: 0, duplicate: 0, rejected: 0, byKind: {} };
  for (const r of preview) {
    c[r.status]++;
    c.byKind[r.kind] = (c.byKind[r.kind] ?? 0) + 1;
  }
  return c;
}

export async function createPreviewBatch(opts: {
  hospitalId: string; sourceType: SourceType; fileName: string; rows: ParsedRow[]; mapping?: unknown; userId: string;
}) {
  const hospital = await db.hospital.findUnique({ where: { id: opts.hospitalId } });
  if (!hospital) throw new Error("hospital not found");
  const defaultKind = ({ csv_patients: "patient", csv_labs: "observation", csv_imaging: "imaging", dicom: "imaging", dicomweb: "imaging" } as const)[
    opts.sourceType as "csv_patients"
  ] ?? "unknown";
  const { preview, counts } = await buildPreview(opts.hospitalId, opts.rows, defaultKind);
  const batch = await db.importBatch.create({
    data: {
      hospitalId: opts.hospitalId, sourceType: opts.sourceType, fileName: opts.fileName,
      mapping: (opts.mapping ?? {}) as object, preview: preview as unknown as object, counts: counts as unknown as object,
      createdById: opts.userId,
    },
  });
  await audit(opts.userId, "import.preview", "ImportBatch", batch.id, `${hospital.name}: ${opts.sourceType} ${opts.fileName} (${counts.total} rows)`);
  return { batch, preview, counts };
}

/** Writes an approved batch in ONE transaction. Review rows follow the admin's decisions (default: quarantine). */
export async function commitBatch(batchId: string, decisions: Record<number, RowDecision>, userId: string) {
  const batch = await db.importBatch.findUnique({ where: { id: batchId }, include: { hospital: true } });
  if (!batch) throw new Error("batch not found");
  if (batch.status !== "preview") throw new Error(`الـ batch حالته ${batch.status}، مينفعش يتعمله commit تاني`);
  const preview = batch.preview as unknown as PreviewRow[];
  const mappings: HospitalCodeMapping[] = await db.codeMapping.findMany({ where: { hospitalId: batch.hospitalId } });
  const hospitalId = batch.hospitalId;
  const counts = { ...(batch.counts as unknown as BatchCounts), createdPatients: 0, linkedPatients: 0, observations: 0, imagingStudies: 0, quarantined: 0, skipped: 0 };
  const stow: { uid: string; files: string[] }[] = [];

  await db.$transaction(
    async (tx) => {
      const patientIdByRow = new Map<number, string>();
      const implicitPatients = new Map<string, string>(); // radiology-only patients created from study rows

      const createPatient = async (rec: PatientRecord | (PatientRef & { name: string; dateOfBirth: string; gender: "male" | "female" })) => {
        const nid = rec.nationalId;
        const user = await tx.user.create({
          data: {
            name: rec.name,
            email: `${nid ? "nid-" + nid : "mrn-" + hospitalId.slice(-6) + "-" + (rec.mrn ?? randomBytes(4).toString("hex"))}@import.local`,
            passwordHash: "!imported:" + randomBytes(24).toString("hex"), // not a valid hash: can't log in until the patient claims the account
            role: "patient",
            status: "inactive",
            phone: "phone" in rec ? rec.phone : undefined,
            patient: {
              create: {
                dateOfBirth: new Date(rec.dateOfBirth + "T00:00:00Z"),
                gender: rec.gender!,
                bloodType: "bloodType" in rec ? rec.bloodType : undefined,
                allergies: "allergies" in rec ? rec.allergies ?? [] : [],
                chronicConditions: "chronicConditions" in rec ? rec.chronicConditions ?? [] : [],
                currentMedications: [],
                nationalId: nid,
                homeHospitalId: hospitalId,
                importBatchId: batchId,
              },
            },
          },
          include: { patient: true },
        });
        counts.createdPatients!++;
        return user.patient!.id;
      };

      const addIdentifier = async (patientId: string, mrn?: string) => {
        if (!mrn) return;
        const exists = await tx.patientIdentifier.findUnique({ where: { hospitalId_system_value: { hospitalId, system: "mrn", value: mrn } } });
        if (!exists) await tx.patientIdentifier.create({ data: { patientId, hospitalId, system: "mrn", value: mrn, importBatchId: batchId } });
      };

      const quarantine = async (row: PreviewRow, reason: string) => {
        await tx.quarantineItem.create({
          data: { batchId, rowIndex: row.index, kind: row.kind, raw: (row.record ?? row.raw) as object, reason },
        });
        counts.quarantined!++;
      };

      // patients
      for (const row of preview.filter((r) => r.kind === "patient")) {
        const rec = row.record as PatientRecord | undefined;
        if (row.status === "rejected") { await quarantine(row, row.messages.join(" | ")); continue; }
        if (row.status === "duplicate") continue; // resolved after the loop
        let status = row.status;
        let target = row.patientId;
        if (status === "review") {
          const d = decisions[row.index];
          if (!d || d.action === "skip") { await quarantine(row, "مطابقة محتاجة مراجعة ومتقررتش"); continue; }
          if (d.action === "merge") { status = "matched"; target = d.patientId; } else { status = "new"; target = undefined; }
        }
        if (status === "new") {
          patientIdByRow.set(row.index, await createPatient(rec!));
        } else if (target) {
          patientIdByRow.set(row.index, target);
          await addIdentifier(target, rec?.mrn);
          // fill only empty fields; never overwrite what the platform already has
          const cur = await tx.patientProfile.findUnique({ where: { id: target }, include: { user: true } });
          if (cur) {
            if (!cur.nationalId && rec?.nationalId) {
              const taken = await tx.patientProfile.findUnique({ where: { nationalId: rec.nationalId } });
              if (!taken) await tx.patientProfile.update({ where: { id: target }, data: { nationalId: rec.nationalId } });
            }
            if (!cur.bloodType && rec?.bloodType) await tx.patientProfile.update({ where: { id: target }, data: { bloodType: rec.bloodType } });
            if (!cur.user.phone && rec?.phone) await tx.user.update({ where: { id: cur.userId }, data: { phone: rec.phone } });
          }
          counts.linkedPatients!++;
        }
        if (rec?.mrn && status === "new") await addIdentifier(patientIdByRow.get(row.index)!, rec.mrn);
      }
      for (const row of preview.filter((r) => r.kind === "patient" && r.status === "duplicate" && r.batchPatientIndex != null)) {
        const pid = patientIdByRow.get(row.batchPatientIndex!);
        if (pid) {
          patientIdByRow.set(row.index, pid);
          await addIdentifier(pid, (row.record as PatientRecord | undefined)?.mrn);
        }
      }

      // clinical rows
      for (const row of preview.filter((r) => r.kind === "observation" || r.kind === "imaging")) {
        if (row.status === "duplicate") { counts.skipped!++; continue; }
        if (row.status === "rejected") { await quarantine(row, row.messages[0] ?? "rejected"); continue; }
        let patientId = row.patientId ?? (row.batchPatientIndex != null ? patientIdByRow.get(row.batchPatientIndex) : undefined);
        if (row.status === "review") {
          const d = decisions[row.index];
          if (!d || d.action === "skip") { await quarantine(row, "مطابقة محتاجة مراجعة ومتقررتش"); continue; }
          patientId = d.action === "merge" ? d.patientId : undefined;
        }
        if (row.kind === "observation") {
          const rec = row.record as ObservationRecord;
          if (!patientId) { await quarantine(row, "المريض بتاع الصف ده ماتعملوش import"); continue; }
          const code = resolveCode(rec.localCode, mappings, rec.loinc)!;
          await tx.observation.create({
            data: {
              patientId, code: code.platformCode, codeSystem: "LOINC:" + code.loinc, label: code.label, value: rec.value,
              unit: rec.unit ?? code.unit, source: "migration", verified: false, takenAt: new Date(rec.takenAt),
              hospitalId, importBatchId: batchId,
            },
          });
          counts.observations!++;
        } else {
          const rec = row.record as ImagingRecord;
          if (!patientId) {
            const p = rec.patient;
            if (row.status !== "new" && !(row.status === "review" && decisions[row.index]?.action === "new")) {
              await quarantine(row, "المريض بتاع الدراسة ماتعملوش import"); continue;
            }
            if (!p.name || !p.dateOfBirth || !p.gender) { await quarantine(row, "بيانات المريض ناقصة"); continue; }
            const key = p.nationalId ? `nid:${p.nationalId}` : `mrn:${p.mrn}`;
            patientId = implicitPatients.get(key);
            if (!patientId) {
              patientId = await createPatient({ ...p, name: p.name, dateOfBirth: p.dateOfBirth, gender: p.gender });
              implicitPatients.set(key, patientId);
              await addIdentifier(patientId, p.mrn);
            }
          }
          await tx.imagingStudy.create({
            data: {
              patientId, modality: rec.modality, description: rec.description, bodyPart: rec.bodyPart,
              studyDate: new Date(rec.studyDate), studyInstanceUid: rec.studyInstanceUid, accessionNumber: rec.accessionNumber,
              sourceSystem: `${batch.hospital.name} (${batch.sourceType})`, viewerUrl: viewerUrlFor(rec.studyInstanceUid, rec.sourceUrl),
              reportText: rec.reportText, status: rec.reportText ? "reported" : "available", hospitalId, importBatchId: batchId,
            },
          });
          if (rec.stagedFiles?.length) stow.push({ uid: rec.studyInstanceUid, files: rec.stagedFiles });
          counts.imagingStudies!++;
        }
      }

      await tx.importBatch.update({
        where: { id: batchId },
        data: { status: "committed", committedAt: new Date(), counts: counts as unknown as object, mapping: { ...(batch.mapping as object), decisions } as object },
      });
      // T-041: an import no longer makes an organization live; an admin does that from Organizations once its checklist is done
    },
    { timeout: 120_000, maxWait: 10_000 }
  );

  // images go to the platform PACS after the DB commit (outside the transaction: network I/O)
  let stowed = 0;
  for (const s of stow) {
    try {
      const files = await Promise.all(s.files.map((f) => readFile(f)));
      if (await stowToOrthanc(files.map((b) => new Uint8Array(b)))) stowed++;
    } catch (e) {
      log.error("STOW failed", { studyInstanceUid: s.uid, err: e });
    }
  }
  await audit(userId, "import.commit", "ImportBatch", batchId,
    `${batch.hospital.name}: +${counts.createdPatients} patients, ${counts.linkedPatients} linked, ${counts.observations} obs, ${counts.imagingStudies} studies (${stowed} sent to PACS), ${counts.quarantined} quarantined`);
  await emitEvent(batch.hospitalId, "import.committed", { batchId, counts });
  return { counts, stowed };
}

/** Undoes everything a committed batch wrote. Imported patients are removed only if nothing else points at them. */
export async function rollbackBatch(batchId: string, userId: string) {
  const batch = await db.importBatch.findUnique({ where: { id: batchId } });
  if (!batch) throw new Error("batch not found");
  if (batch.status !== "committed") throw new Error("مينفعش rollback غير لـ batch اتعمله commit");
  // Patients this batch created may already carry data from LATER batches (e.g. their lab results).
  // Undo in reverse order instead of leaving those rows pointing at half-removed patients.
  const created = await db.patientProfile.findMany({ where: { importBatchId: batchId }, select: { id: true } });
  const ids = created.map((p) => p.id);
  const laterRows = [
    ...(await db.observation.findMany({ where: { patientId: { in: ids }, NOT: { importBatchId: batchId } }, select: { importBatchId: true } })),
    ...(await db.imagingStudy.findMany({ where: { patientId: { in: ids }, NOT: { importBatchId: batchId } }, select: { importBatchId: true } })),
  ];
  const laterBatches = [...new Set(laterRows.map((r) => r.importBatchId).filter((x): x is string => !!x))];
  const activeLater = laterBatches.length
    ? await db.importBatch.findMany({ where: { id: { in: laterBatches }, status: "committed" }, select: { id: true, fileName: true } })
    : [];
  if (activeLater.length) {
    throw new Error(`اعمل rollback للـ batches دي الأول لأنها ضافت بيانات للمرضى اللي الـ batch ده عملهم: ${activeLater.map((b) => b.fileName).join("، ")}`);
  }

  const result = { observations: 0, imagingStudies: 0, identifiers: 0, patients: 0, keptPatients: 0 };
  await db.$transaction(
    async (tx) => {
      result.observations = (await tx.observation.deleteMany({ where: { importBatchId: batchId } })).count;
      result.imagingStudies = (await tx.imagingStudy.deleteMany({ where: { importBatchId: batchId } })).count;
      await tx.document.deleteMany({ where: { importBatchId: batchId } });
      result.identifiers = (await tx.patientIdentifier.deleteMany({ where: { importBatchId: batchId } })).count;
      const rows = await tx.patientProfile.findMany({
        where: { importBatchId: batchId },
        select: {
          id: true, userId: true,
          _count: { select: { appointments: true, observations: true, imagingStudies: true, documents: true, prescriptions: true, intakeForms: true, followUps: true, triages: true, chatMessages: true, aiOutputs: true, reminders: true } },
        },
      });
      for (const p of rows) {
        // a patient who has since used the platform (visit, chat, own uploads) is kept, just detached from the batch
        if (Object.values(p._count).some((n) => n > 0)) {
          await tx.patientProfile.update({ where: { id: p.id }, data: { importBatchId: null } });
          result.keptPatients++;
          continue;
        }
        await tx.user.delete({ where: { id: p.userId } }); // cascades to PatientProfile + identifiers
        result.patients++;
      }
      await tx.quarantineItem.deleteMany({ where: { batchId, status: "pending" } });
      await tx.importBatch.update({ where: { id: batchId }, data: { status: "rolled_back", rolledBackAt: new Date() } });
    },
    { timeout: 120_000 }
  );
  await audit(userId, "import.rollback", "ImportBatch", batchId, JSON.stringify(result));
  return result;
}

