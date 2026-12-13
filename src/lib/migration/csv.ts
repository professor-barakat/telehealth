// CSV / Excel-export parsing for the import wizard: column auto-mapping + row -> record conversion.
import Papa from "papaparse";
import { parseNationalId } from "./national-id";
import { digitsOnly, parseDate, parseGender, parseNumber, normalizePhone, asciiDigits } from "./normalize";
import { normalizeModality } from "./codes";
import type { ColumnMapping, ParsedRow, PatientRef, SourceType } from "./types";

export interface FieldDef {
  key: string;
  label: string;
  labelAr: string;
  required?: boolean;
  synonyms: string[];
}

const PATIENT_ID_FIELDS: FieldDef[] = [
  { key: "nationalId", label: "National ID", labelAr: "الرقم القومي", synonyms: ["national id", "nationalid", "national_id", "nid", "الرقم القومي", "رقم قومي", "الرقم القومى", "id number", "ssn"] },
  { key: "mrn", label: "Hospital record no. (MRN)", labelAr: "رقم الملف", synonyms: ["mrn", "file no", "file number", "record number", "patient id", "patientid", "رقم الملف", "رقم المريض", "كود المريض", "hospital number"] },
];

export const CSV_FIELDS: Record<"csv_patients" | "csv_labs" | "csv_imaging", FieldDef[]> = {
  csv_patients: [
    ...PATIENT_ID_FIELDS,
    { key: "name", label: "Full name", labelAr: "الاسم", required: true, synonyms: ["name", "full name", "patient name", "الاسم", "اسم المريض", "الاسم بالكامل", "الاسم رباعي"] },
    { key: "dateOfBirth", label: "Date of birth", labelAr: "تاريخ الميلاد", synonyms: ["dob", "date of birth", "birth date", "birthdate", "تاريخ الميلاد"] },
    { key: "gender", label: "Gender", labelAr: "النوع", synonyms: ["gender", "sex", "النوع", "الجنس"] },
    { key: "phone", label: "Mobile", labelAr: "الموبايل", synonyms: ["phone", "mobile", "tel", "telephone", "الموبايل", "التليفون", "رقم التليفون", "المحمول"] },
    { key: "bloodType", label: "Blood type", labelAr: "فصيلة الدم", synonyms: ["blood type", "blood group", "فصيلة الدم"] },
    { key: "allergies", label: "Allergies (; separated)", labelAr: "الحساسية", synonyms: ["allergies", "allergy", "الحساسية", "حساسية"] },
    { key: "chronicConditions", label: "Chronic conditions (; separated)", labelAr: "أمراض مزمنة", synonyms: ["chronic", "chronic conditions", "conditions", "diagnoses", "أمراض مزمنة", "الامراض المزمنة"] },
  ],
  csv_labs: [
    ...PATIENT_ID_FIELDS,
    { key: "testCode", label: "Test code / name", labelAr: "كود أو اسم التحليل", required: true, synonyms: ["test", "test code", "test name", "code", "analysis", "التحليل", "اسم التحليل", "كود التحليل"] },
    { key: "loinc", label: "LOINC (optional)", labelAr: "LOINC", synonyms: ["loinc", "loinc code"] },
    { key: "value", label: "Result value", labelAr: "النتيجة", required: true, synonyms: ["value", "result", "النتيجة", "القيمة"] },
    { key: "unit", label: "Unit", labelAr: "الوحدة", synonyms: ["unit", "units", "الوحدة"] },
    { key: "date", label: "Date", labelAr: "التاريخ", required: true, synonyms: ["date", "result date", "collected", "collection date", "التاريخ", "تاريخ التحليل"] },
  ],
  csv_imaging: [
    ...PATIENT_ID_FIELDS,
    { key: "patientName", label: "Patient name", labelAr: "اسم المريض", synonyms: ["patient name", "name", "الاسم", "اسم المريض"] },
    { key: "studyInstanceUid", label: "Study Instance UID", labelAr: "Study UID", synonyms: ["study instance uid", "studyinstanceuid", "study uid", "uid"] },
    { key: "accessionNumber", label: "Accession no.", labelAr: "رقم الطلب", synonyms: ["accession", "accession number", "accession no", "رقم الطلب"] },
    { key: "modality", label: "Modality", labelAr: "نوع الأشعة", required: true, synonyms: ["modality", "type", "نوع الأشعة", "النوع"] },
    { key: "description", label: "Study description", labelAr: "وصف الفحص", required: true, synonyms: ["description", "study description", "exam", "procedure", "الفحص", "الوصف"] },
    { key: "bodyPart", label: "Body part", labelAr: "العضو", synonyms: ["body part", "bodypart", "region", "العضو", "المنطقة"] },
    { key: "studyDate", label: "Study date", labelAr: "تاريخ الفحص", required: true, synonyms: ["study date", "date", "exam date", "تاريخ الفحص", "التاريخ"] },
    { key: "reportText", label: "Report", labelAr: "التقرير", synonyms: ["report", "report text", "findings", "impression", "التقرير"] },
  ],
};

function headerKey(s: string) {
  return asciiDigits(s).toLowerCase().replace(/[_\-.:]/g, " ").replace(/\s+/g, " ").trim();
}

export function parseCsvText(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const res = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ""), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim(),
  });
  return { headers: res.meta.fields ?? [], rows: res.data };
}

/** Guesses which source column feeds each platform field from the header names. */
export function suggestMapping(sourceType: keyof typeof CSV_FIELDS, headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const used = new Set<string>();
  for (const f of CSV_FIELDS[sourceType]) {
    const hit =
      headers.find((h) => !used.has(h) && f.synonyms.includes(headerKey(h))) ??
      headers.find((h) => !used.has(h) && f.synonyms.some((s) => s.length > 3 && headerKey(h).includes(s)));
    if (hit) {
      mapping[f.key] = hit;
      used.add(hit);
    }
  }
  return mapping;
}

function list(v: string | undefined): string[] {
  return String(v ?? "")
    .split(/[;،|]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function patientRef(get: (k: string) => string, errors: string[], warnings: string[]): PatientRef {
  const ref: PatientRef = {};
  const nidRaw = get("nationalId");
  if (nidRaw) {
    const nid = parseNationalId(nidRaw);
    if (nid.valid) ref.nationalId = nid.value;
    else warnings.push(nid.error!);
  }
  const mrn = get("mrn");
  if (mrn) ref.mrn = asciiDigits(mrn).trim();
  if (!ref.nationalId && !ref.mrn) errors.push("مفيش رقم قومي صحيح ولا رقم ملف يربط الصف بمريض");
  return ref;
}

export function csvRowsToRecords(
  sourceType: keyof typeof CSV_FIELDS,
  rows: Record<string, string>[],
  mapping: ColumnMapping
): ParsedRow[] {
  const missing = CSV_FIELDS[sourceType].filter((f) => f.required && !mapping[f.key]).map((f) => f.label);
  return rows.map((raw, i) => {
    const errors: string[] = missing.length ? [`أعمدة مطلوبة مش متربطة: ${missing.join(", ")}`] : [];
    const warnings: string[] = [];
    const get = (k: string) => (mapping[k] ? String(raw[mapping[k]!] ?? "").trim() : "");
    const out: ParsedRow = { index: i + 2, raw, errors, warnings }; // +2: header is line 1
    if (errors.length) return out;

    if (sourceType === "csv_patients") {
      const name = get("name");
      if (!name) errors.push("الاسم فاضي");
      const nidRaw = get("nationalId");
      const nid = nidRaw ? parseNationalId(nidRaw) : null;
      if (nid && !nid.valid) errors.push(nid.error!);
      const mrn = get("mrn") ? asciiDigits(get("mrn")).trim() : undefined;
      if (!nidRaw && !mrn) errors.push("لازم رقم قومي أو رقم ملف");
      const dobRaw = get("dateOfBirth");
      let dob = dobRaw ? parseDate(dobRaw) : null;
      if (dobRaw && !dob) warnings.push(`تاريخ الميلاد "${dobRaw}" مش مفهوم`);
      let gender = parseGender(get("gender")) ?? undefined;
      if (nid?.valid) {
        if (dob && dob.slice(0, 10) !== nid.dateOfBirth) {
          warnings.push(`تاريخ الميلاد (${dob.slice(0, 10)}) مختلف عن اللي في الرقم القومي (${nid.dateOfBirth}): هنستخدم اللي في الرقم القومي`);
        }
        if (gender && gender !== nid.gender) warnings.push("النوع مختلف عن اللي في الرقم القومي: هنستخدم اللي في الرقم القومي");
        dob = nid.dateOfBirth!;
        gender = nid.gender;
      }
      if (!dob) errors.push("مفيش تاريخ ميلاد");
      if (!gender) errors.push("النوع مش معروف");
      const phoneRaw = get("phone");
      const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
      if (phoneRaw && !phone) warnings.push(`رقم الموبايل "${phoneRaw}" مش صحيح`);
      if (!errors.length) {
        out.record = {
          kind: "patient",
          nationalId: nid?.valid ? nid.value : undefined,
          mrn,
          name,
          dateOfBirth: dob!.slice(0, 10),
          gender,
          phone: phone ?? undefined,
          bloodType: get("bloodType") || undefined,
          allergies: list(get("allergies")),
          chronicConditions: list(get("chronicConditions")),
        };
      }
    } else if (sourceType === "csv_labs") {
      const patient = patientRef(get, errors, warnings);
      const value = parseNumber(get("value"));
      if (value == null) errors.push(`النتيجة "${get("value")}" مش رقم`);
      const takenAt = parseDate(get("date"));
      if (!takenAt) errors.push(`التاريخ "${get("date")}" مش مفهوم`);
      const localCode = get("testCode");
      if (!localCode) errors.push("كود التحليل فاضي");
      if (!errors.length) {
        out.record = {
          kind: "observation",
          patient,
          localCode,
          value: value!,
          unit: get("unit") || undefined,
          takenAt: takenAt!,
          loinc: get("loinc") || undefined,
        };
      }
    } else {
      const patient = patientRef(get, errors, warnings);
      if (get("patientName")) patient.name = get("patientName");
      const modality = normalizeModality(get("modality"));
      if (!modality) errors.push(`نوع الأشعة "${get("modality")}" مش معروف`);
      const studyDate = parseDate(get("studyDate"));
      if (!studyDate) errors.push(`تاريخ الفحص "${get("studyDate")}" مش مفهوم`);
      const uid = get("studyInstanceUid");
      if (uid && !/^[0-9.]{3,64}$/.test(uid)) errors.push("Study Instance UID مش بالصيغة الصحيحة");
      const accession = get("accessionNumber");
      if (!uid && !accession) errors.push("لازم Study UID أو رقم طلب (accession) عشان نمنع التكرار");
      if (!errors.length) {
        out.record = {
          kind: "imaging",
          patient,
          studyInstanceUid: uid, // empty -> generated from accession on the server
          modality: modality!,
          description: get("description") || modality!,
          bodyPart: get("bodyPart") || undefined,
          studyDate: studyDate!,
          accessionNumber: accession ? digitsOnly(accession) || accession : undefined,
          reportText: get("reportText") || undefined,
        };
      }
    }
    return out;
  });
}

export function isCsvSource(s: SourceType): s is "csv_patients" | "csv_labs" | "csv_imaging" {
  return s === "csv_patients" || s === "csv_labs" || s === "csv_imaging";
}
