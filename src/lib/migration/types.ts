// Shared types of the migration (import) module. Used by the server pipeline and the admin wizard.

export type SourceType = "fhir" | "hl7" | "csv_patients" | "csv_labs" | "csv_imaging" | "dicom" | "dicomweb";

export const SOURCE_LABELS: Record<SourceType, { en: string; ar: string; accept: string }> = {
  fhir: { en: "FHIR R4 Bundle (JSON)", ar: "ملف FHIR من الـ HIS", accept: ".json,application/json" },
  hl7: { en: "HL7 v2 messages (ADT / ORU)", ar: "رسايل HL7 من الـ HIS أو المعمل", accept: ".hl7,.txt,text/plain" },
  csv_patients: { en: "Patients CSV", ar: "شيت المرضى", accept: ".csv,text/csv" },
  csv_labs: { en: "Lab results CSV", ar: "شيت نتائج التحاليل", accept: ".csv,text/csv" },
  csv_imaging: { en: "Imaging studies CSV (RIS export)", ar: "شيت دراسات الأشعة", accept: ".csv,text/csv" },
  dicom: { en: "DICOM files (.dcm)", ar: "ملفات DICOM", accept: ".dcm,application/dicom" },
  dicomweb: { en: "Pull from PACS (DICOMweb)", ar: "سحب من الـ PACS", accept: "" },
};

/** How an imported row points at its patient. */
export interface PatientRef {
  nationalId?: string;
  mrn?: string;
  name?: string;
  dateOfBirth?: string;
  gender?: "male" | "female";
  /** FHIR-internal reference (Patient/123 or urn:uuid), resolved within the same bundle */
  bundleRef?: string;
}

export interface PatientRecord {
  kind: "patient";
  nationalId?: string;
  mrn?: string;
  name: string;
  dateOfBirth?: string;
  gender?: "male" | "female";
  phone?: string;
  bloodType?: string;
  allergies?: string[];
  chronicConditions?: string[];
  bundleRef?: string;
}

export interface ObservationRecord {
  kind: "observation";
  patient: PatientRef;
  localCode: string;
  label?: string;
  value: number;
  unit?: string;
  takenAt: string;
  loinc?: string;
}

export interface ImagingRecord {
  kind: "imaging";
  patient: PatientRef;
  studyInstanceUid: string;
  modality: string;
  description: string;
  bodyPart?: string;
  studyDate: string;
  accessionNumber?: string;
  reportText?: string;
  instanceCount?: number;
  /** files staged on disk for this study (DICOM upload) */
  stagedFiles?: string[];
  /** where the study can be fetched from (DICOMweb pull) */
  sourceUrl?: string;
}

export type ImportRecord = PatientRecord | ObservationRecord | ImagingRecord;

/** Raw row from the source file + the record parsed from it (or the parse errors). */
export interface ParsedRow {
  index: number; // 1-based row number in the source (CSV line, bundle entry, file #)
  raw: Record<string, unknown>;
  record?: ImportRecord;
  errors: string[];
  warnings: string[];
}

export type RowStatus =
  | "new" // patient not in the platform: will be created
  | "matched" // patient / target found: will be linked or added
  | "review" // possible match, a human has to decide
  | "duplicate" // already imported before: will be skipped
  | "rejected"; // failed validation: goes to quarantine

export interface MatchCandidate {
  patientId: string;
  name: string;
  nationalId?: string | null;
  dateOfBirth?: string | null;
  score: number; // 0..1
  reasons: string[];
}

export interface PreviewRow {
  index: number;
  kind: ImportRecord["kind"] | "unknown";
  status: RowStatus;
  record?: ImportRecord;
  raw: Record<string, unknown>;
  messages: string[];
  /** existing platform patient this row belongs to / merges into */
  patientId?: string;
  /** index of a patient row in the same batch this row belongs to */
  batchPatientIndex?: number;
  candidates?: MatchCandidate[];
  summary: string; // one human line for the preview table
}

export interface BatchCounts {
  total: number;
  new: number;
  matched: number;
  review: number;
  duplicate: number;
  rejected: number;
  byKind: Record<string, number>;
  // filled on commit
  createdPatients?: number;
  linkedPatients?: number;
  observations?: number;
  imagingStudies?: number;
  quarantined?: number;
  skipped?: number;
}

export type RowDecision =
  | { action: "new" } // create as a new patient
  | { action: "merge"; patientId: string } // same person as an existing patient
  | { action: "skip" }; // don't import, send to quarantine

/** CSV column mapping: platform field -> source column header. */
export type ColumnMapping = Record<string, string | undefined>;
