// FHIR R4 Bundle -> import records. Handles Patient, Observation, ImagingStudy, DiagnosticReport.
import { parseNationalId } from "./national-id";
import { normalizePhone, parseDate, asciiDigits } from "./normalize";
import { normalizeModality } from "./codes";
import type { ImagingRecord, ParsedRow, PatientRef } from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */
type R = any;

const NID_SYSTEM = /national|nid|eg-id|civil|ssn/i;
const MRN_SYSTEM = /mrn|medical-record|record|hospital|local/i;

function patientIdentifiers(p: R): { nationalId?: string; mrn?: string; badNid?: string } {
  let nationalId: string | undefined;
  let mrn: string | undefined;
  let badNid: string | undefined;
  for (const id of p.identifier ?? []) {
    const sys = String(id.system ?? "");
    const typeCode = id.type?.coding?.[0]?.code;
    const val = asciiDigits(String(id.value ?? "")).trim();
    if (!val) continue;
    if (NID_SYSTEM.test(sys) || typeCode === "NI" || typeCode === "NNEGY") {
      const nid = parseNationalId(val);
      if (nid.valid) nationalId = nid.value;
      else badNid = nid.error;
    } else if (MRN_SYSTEM.test(sys) || typeCode === "MR") {
      mrn = val;
    } else if (/^\d{14}$/.test(val) && parseNationalId(val).valid) {
      nationalId = val;
    } else if (!mrn) {
      mrn = val;
    }
  }
  return { nationalId, mrn, badNid };
}

function humanName(p: R): string {
  const names: R[] = p.name ?? [];
  const n = names.find((x) => x.use === "official") ?? names[0];
  if (!n) return "";
  if (n.text) return String(n.text).trim();
  return [...(n.given ?? []), n.family].filter(Boolean).join(" ").trim();
}

function refKey(ref: string | undefined): string | undefined {
  if (!ref) return undefined;
  return ref.startsWith("urn:") ? ref : ref.split("/").slice(-2).join("/");
}

export function parseFhirBundle(json: unknown): ParsedRow[] {
  const bundle = json as R;
  if (!bundle || bundle.resourceType !== "Bundle" || !Array.isArray(bundle.entry)) {
    return [{ index: 1, raw: {}, errors: ["الملف مش FHIR Bundle (resourceType لازم يبقى Bundle وفيه entry)"], warnings: [] }];
  }
  const rows: ParsedRow[] = [];
  // index patients by every way the bundle can reference them
  const patientsByRef = new Map<string, PatientRef>();
  bundle.entry.forEach((e: R) => {
    const r = e.resource;
    if (r?.resourceType !== "Patient") return;
    const ids = patientIdentifiers(r);
    const ref: PatientRef = { nationalId: ids.nationalId, mrn: ids.mrn, name: humanName(r), dateOfBirth: r.birthDate };
    if (e.fullUrl) patientsByRef.set(refKey(e.fullUrl)!, ref);
    if (r.id) patientsByRef.set(`Patient/${r.id}`, ref);
  });
  const studies = new Map<string, ImagingRecord>(); // ImagingStudy/id -> record, to attach DiagnosticReport text

  bundle.entry.forEach((e: R, i: number) => {
    const r = e.resource ?? {};
    const index = i + 1;
    const errors: string[] = [];
    const warnings: string[] = [];
    const raw = { resourceType: r.resourceType, id: r.id } as Record<string, unknown>;
    const subjectRef = (): PatientRef | undefined => {
      const key = refKey(r.subject?.reference);
      const ref = key ? patientsByRef.get(key) : undefined;
      if (!ref) errors.push(`المريض "${r.subject?.reference ?? "?"}" مش موجود في نفس الـ Bundle`);
      else if (!ref.nationalId && !ref.mrn) errors.push("المريض المرتبط مالوش رقم قومي ولا رقم ملف");
      return ref ? { ...ref, bundleRef: key } : undefined;
    };

    switch (r.resourceType) {
      case "Patient": {
        const ids = patientIdentifiers(r);
        Object.assign(raw, { name: humanName(r), birthDate: r.birthDate, nationalId: ids.nationalId, mrn: ids.mrn });
        if (ids.badNid) errors.push(ids.badNid);
        const name = humanName(r);
        if (!name) errors.push("المريض مالوش اسم");
        if (!ids.nationalId && !ids.mrn) errors.push("لازم identifier: رقم قومي أو رقم ملف");
        const nid = ids.nationalId ? parseNationalId(ids.nationalId) : null;
        let dob = parseDate(r.birthDate)?.slice(0, 10);
        let gender = r.gender === "male" || r.gender === "female" ? r.gender : undefined;
        if (nid?.valid) {
          if (dob && dob !== nid.dateOfBirth) warnings.push(`birthDate مختلف عن الرقم القومي (${nid.dateOfBirth}): هنستخدم الرقم القومي`);
          if (gender && gender !== nid.gender) warnings.push("gender مختلف عن الرقم القومي: هنستخدم الرقم القومي");
          dob = nid.dateOfBirth;
          gender = nid.gender;
        }
        if (!dob) errors.push("مفيش birthDate");
        if (!gender) errors.push("مفيش gender");
        const tel = (r.telecom ?? []).find((t: R) => t.system === "phone")?.value;
        rows.push({
          index, raw, errors, warnings,
          record: errors.length ? undefined : {
            kind: "patient", nationalId: ids.nationalId, mrn: ids.mrn, name, dateOfBirth: dob!, gender,
            phone: normalizePhone(tel) ?? undefined, bundleRef: refKey(e.fullUrl) ?? (r.id ? `Patient/${r.id}` : undefined),
          },
        });
        break;
      }
      case "Observation": {
        const coding: R[] = r.code?.coding ?? [];
        const loinc = coding.find((c) => String(c.system ?? "").includes("loinc"))?.code;
        const local = coding.find((c) => !String(c.system ?? "").includes("loinc"))?.code ?? r.code?.text ?? loinc;
        Object.assign(raw, { code: local ?? loinc, value: r.valueQuantity?.value, unit: r.valueQuantity?.unit });
        const patient = subjectRef();
        const value = r.valueQuantity?.value;
        if (typeof value !== "number") errors.push("Observation من غير valueQuantity رقمية (مدعوم بس القيم الرقمية)");
        const takenAt = parseDate(r.effectiveDateTime ?? r.issued);
        if (!takenAt) errors.push("مفيش effectiveDateTime");
        if (!local && !loinc) errors.push("Observation من غير code");
        rows.push({
          index, raw, errors, warnings,
          record: errors.length ? undefined : {
            kind: "observation", patient: patient!, localCode: String(local ?? loinc), loinc, label: r.code?.text,
            value, unit: r.valueQuantity?.unit ?? r.valueQuantity?.code, takenAt: takenAt!,
          },
        });
        break;
      }
      case "ImagingStudy": {
        const uid = String((r.identifier ?? []).find((x: R) => String(x.system) === "urn:dicom:uid")?.value ?? "").replace(/^urn:oid:/, "");
        const modalityCode = r.modality?.[0]?.code ?? r.series?.[0]?.modality?.code;
        Object.assign(raw, { uid, modality: modalityCode, description: r.description });
        const patient = subjectRef();
        const modality = normalizeModality(modalityCode);
        if (!uid) errors.push("ImagingStudy من غير identifier بـ system urn:dicom:uid");
        if (!modality) errors.push(`modality "${modalityCode ?? ""}" مش معروفة`);
        const studyDate = parseDate(r.started);
        if (!studyDate) errors.push("مفيش started");
        const rec: ImagingRecord | undefined = errors.length ? undefined : {
          kind: "imaging", patient: patient!, studyInstanceUid: uid, modality: modality!, description: r.description ?? modality!,
          bodyPart: r.series?.[0]?.bodySite?.display, studyDate: studyDate!, instanceCount: r.numberOfInstances,
        };
        if (rec && r.id) studies.set(`ImagingStudy/${r.id}`, rec);
        if (rec && e.fullUrl) studies.set(refKey(e.fullUrl)!, rec);
        rows.push({ index, raw, errors, warnings, record: rec });
        break;
      }
      case "DiagnosticReport":
        break; // handled below once all studies are known
      default:
        rows.push({ index, raw, errors: [], warnings: [`النوع ${r.resourceType ?? "?"} مش مدعوم في الـ migration دلوقتي: اتساب`] });
    }
  });

  // attach radiology report text to its study
  bundle.entry.forEach((e: R) => {
    const r = e.resource;
    if (r?.resourceType !== "DiagnosticReport") return;
    const text = r.conclusion ?? r.presentedForm?.[0]?.data;
    for (const s of r.imagingStudy ?? []) {
      const st = studies.get(refKey(s.reference)!);
      if (st && text) st.reportText = r.presentedForm?.[0]?.data && !r.conclusion ? Buffer.from(text, "base64").toString("utf8") : text;
    }
  });
  return rows;
}
