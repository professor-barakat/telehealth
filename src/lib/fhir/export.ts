// T-025 / T-089: platform records -> FHIR R4 resources. Pure mapping functions, so they can be
// tested without a database and reused by the import side for round trips.
import { STANDARD_CODES } from "@/lib/migration/codes";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type FhirResource = { resourceType: string; id: string; [k: string]: any };

export const NID_SYSTEM = "urn:oid:2.16.818.1.101.1"; // Egyptian national ID (placeholder OID until NHIA assigns one)
export const MRN_SYSTEM = "urn:telehealth:mrn";
export const PLATFORM_CODE_SYSTEM = "urn:telehealth:observation-code";
const LOINC = "http://loinc.org";
const ICD10 = "http://hl7.org/fhir/sid/icd-10";

const loincByPlatform = new Map(STANDARD_CODES.map((c) => [c.platformCode, c]));
const VITAL_CODES = new Set(["bp_systolic", "bp_diastolic", "heart_rate", "spo2", "temperature", "weight"]);

const iso = (d: Date | string) => (d instanceof Date ? d : new Date(d)).toISOString();
const dateOnly = (d: Date | string) => iso(d).slice(0, 10);

export interface PatientInput {
  id: string; name: string; email?: string | null; phone?: string | null; dateOfBirth: Date | string; gender: string;
  nationalId?: string | null; mrn?: string | null; bloodType?: string | null; active?: boolean;
}

export function toFhirPatient(p: PatientInput): FhirResource {
  const parts = p.name.trim().split(/\s+/);
  const identifier = [
    ...(p.nationalId ? [{ use: "official", type: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/v2-0203", code: "NI" }] }, system: NID_SYSTEM, value: p.nationalId }] : []),
    ...(p.mrn ? [{ use: "usual", type: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/v2-0203", code: "MR" }] }, system: MRN_SYSTEM, value: p.mrn }] : []),
  ];
  const telecom = [
    ...(p.phone ? [{ system: "phone", value: p.phone, use: "mobile" }] : []),
    ...(p.email ? [{ system: "email", value: p.email }] : []),
  ];
  return {
    resourceType: "Patient",
    id: p.id,
    meta: { profile: ["http://hl7.org/fhir/StructureDefinition/Patient"] },
    identifier,
    active: p.active ?? true,
    name: [{ use: "official", text: p.name, family: parts.length > 1 ? parts[parts.length - 1] : undefined, given: parts.length > 1 ? parts.slice(0, -1) : parts }],
    telecom: telecom.length ? telecom : undefined,
    gender: p.gender === "male" || p.gender === "female" ? p.gender : "unknown",
    birthDate: dateOnly(p.dateOfBirth),
    extension: p.bloodType ? [{ url: "urn:telehealth:blood-type", valueString: p.bloodType }] : undefined,
  };
}

export interface PractitionerInput { id: string; name: string; specialty: string; licenseNumber: string }

export function toFhirPractitioner(d: PractitionerInput): FhirResource {
  return {
    resourceType: "Practitioner",
    id: d.id,
    identifier: [{ system: "urn:telehealth:license", value: d.licenseNumber }],
    name: [{ text: d.name }],
    qualification: [{ code: { text: d.specialty } }],
  };
}

export interface ObservationInput {
  id: string; patientId: string; code: string; label: string; value: number; unit?: string | null;
  takenAt: Date | string; verified: boolean; source: string;
}

export function toFhirObservation(o: ObservationInput): FhirResource {
  const std = loincByPlatform.get(o.code);
  const coding = [
    ...(std ? [{ system: LOINC, code: std.loinc, display: std.label }] : []),
    { system: PLATFORM_CODE_SYSTEM, code: o.code, display: o.label },
  ];
  return {
    resourceType: "Observation",
    id: o.id,
    status: o.verified ? "final" : "preliminary",
    category: [{ coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category", code: VITAL_CODES.has(o.code) ? "vital-signs" : "laboratory" }] }],
    code: { coding, text: o.label },
    subject: { reference: `Patient/${o.patientId}` },
    effectiveDateTime: iso(o.takenAt),
    valueQuantity: { value: o.value, unit: o.unit ?? std?.unit, system: "http://unitsofmeasure.org", code: o.unit ?? std?.unit },
    extension: [{ url: "urn:telehealth:observation-source", valueString: o.source }],
  };
}

export interface EncounterInput {
  id: string; patientId: string; doctorId: string; scheduledAt: Date | string; duration: number; status: string; type: string; reason?: string | null;
}

const ENCOUNTER_STATUS: Record<string, string> = {
  scheduled: "planned", confirmed: "planned", "in-progress": "in-progress", completed: "finished", cancelled: "cancelled", "no-show": "cancelled",
};

export function toFhirEncounter(a: EncounterInput): FhirResource {
  const start = new Date(a.scheduledAt);
  return {
    resourceType: "Encounter",
    id: a.id,
    status: ENCOUNTER_STATUS[a.status] ?? "unknown",
    class: { system: "http://terminology.hl7.org/CodeSystem/v3-ActCode", code: "VR", display: "virtual" },
    type: [{ text: a.type === "follow-up" ? "Follow-up visit" : "Initial visit" }],
    subject: { reference: `Patient/${a.patientId}` },
    participant: [{ individual: { reference: `Practitioner/${a.doctorId}` } }],
    period: { start: start.toISOString(), end: new Date(start.getTime() + a.duration * 60_000).toISOString() },
    reasonCode: a.reason ? [{ text: a.reason }] : undefined,
  };
}

export interface ConditionInput { id: string; patientId: string; encounterId?: string; code?: string; text: string; recordedAt?: Date | string; source: "icd10" | "chronic" }

export function toFhirCondition(c: ConditionInput): FhirResource {
  return {
    resourceType: "Condition",
    id: c.id,
    clinicalStatus: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-clinical", code: "active" }] },
    verificationStatus: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-ver-status", code: c.source === "icd10" ? "confirmed" : "unconfirmed" }] },
    category: [{ coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-category", code: c.source === "icd10" ? "encounter-diagnosis" : "problem-list-item" }] }],
    code: c.code ? { coding: [{ system: ICD10, code: c.code, display: c.text }], text: c.text } : { text: c.text },
    subject: { reference: `Patient/${c.patientId}` },
    encounter: c.encounterId ? { reference: `Encounter/${c.encounterId}` } : undefined,
    recordedDate: c.recordedAt ? iso(c.recordedAt) : undefined,
  };
}

export function toFhirAllergy(id: string, patientId: string, substance: string): FhirResource {
  return {
    resourceType: "AllergyIntolerance",
    id,
    clinicalStatus: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical", code: "active" }] },
    verificationStatus: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/allergyintolerance-verification", code: "unconfirmed" }] },
    code: { text: substance },
    patient: { reference: `Patient/${patientId}` },
  };
}

export interface MedicationRequestInput {
  id: string; patientId: string; doctorId: string; encounterId?: string | null; authoredOn: Date | string;
  medication: string; dosage: string; frequency: string; timesPerDay: number; durationDays: number; instructions?: string | null;
}

export function toFhirMedicationRequest(m: MedicationRequestInput): FhirResource {
  return {
    resourceType: "MedicationRequest",
    id: m.id,
    status: "active",
    intent: "order",
    medicationCodeableConcept: { text: m.medication },
    subject: { reference: `Patient/${m.patientId}` },
    encounter: m.encounterId ? { reference: `Encounter/${m.encounterId}` } : undefined,
    requester: { reference: `Practitioner/${m.doctorId}` },
    authoredOn: iso(m.authoredOn),
    dosageInstruction: [{
      text: [m.dosage, m.frequency, m.instructions].filter(Boolean).join(" · "),
      timing: { repeat: { frequency: m.timesPerDay, period: 1, periodUnit: "d", boundsDuration: { value: m.durationDays, unit: "d", system: "http://unitsofmeasure.org", code: "d" } } },
    }],
  };
}

export interface ServiceRequestInput {
  id: string; number: string; patientId: string; doctorId?: string | null; status: string; mode?: string | null;
  createdAt: Date | string; items: { code: string; name: string }[];
}

const LAB_STATUS: Record<string, string> = {
  requested: "active", booked: "active", collector_assigned: "active", on_the_way: "active", sample_collected: "active",
  processing: "active", resulted: "completed", cancelled: "revoked",
};

export function toFhirServiceRequest(o: ServiceRequestInput): FhirResource {
  return {
    resourceType: "ServiceRequest",
    id: o.id,
    identifier: [{ system: "urn:telehealth:lab-order", value: o.number }],
    status: LAB_STATUS[o.status] ?? "unknown",
    intent: o.doctorId ? "order" : "proposal",
    category: [{ coding: [{ system: "http://snomed.info/sct", code: "108252007", display: "Laboratory procedure" }] }],
    code: { coding: o.items.map((i) => (/^\d+-\d$/.test(i.code) ? { system: LOINC, code: i.code, display: i.name } : { system: PLATFORM_CODE_SYSTEM, code: i.code, display: i.name })), text: o.items.map((i) => i.name).join(", ") },
    subject: { reference: `Patient/${o.patientId}` },
    requester: o.doctorId ? { reference: `Practitioner/${o.doctorId}` } : { reference: `Patient/${o.patientId}` },
    authoredOn: iso(o.createdAt),
    locationCode: o.mode === "home" ? [{ text: "Home sample collection" }] : undefined,
  };
}

export function searchsetBundle(resources: FhirResource[], selfUrl: string): FhirResource {
  return {
    resourceType: "Bundle",
    id: `bundle-${Date.now().toString(36)}`,
    type: "searchset",
    timestamp: new Date().toISOString(),
    total: resources.length,
    link: [{ relation: "self", url: selfUrl }],
    entry: resources.map((r) => ({ fullUrl: `${r.resourceType}/${r.id}`, resource: r, search: { mode: r.resourceType === "Patient" ? "match" : "include" } })),
  };
}

export function capabilityStatement(baseUrl: string): FhirResource {
  const read = (type: string, extra: object = {}) => ({ type, interaction: [{ code: "read" }], ...extra });
  return {
    resourceType: "CapabilityStatement",
    id: "telehealth",
    status: "active",
    date: "2026-12-13",
    kind: "instance",
    fhirVersion: "4.0.1",
    format: ["application/fhir+json"],
    implementation: { description: "Telehealth platform FHIR R4 export API", url: baseUrl },
    rest: [{
      mode: "server",
      security: { description: "Session cookie or partner API key. Patients read their own record; doctors read patients they treat; admins read all. Every read is audited." },
      resource: [
        read("Patient", { operation: [{ name: "everything", definition: "http://hl7.org/fhir/OperationDefinition/Patient-everything" }] }),
        read("Observation"), read("Encounter"), read("Condition"), read("AllergyIntolerance"), read("MedicationRequest"), read("ServiceRequest"), read("Practitioner"),
      ],
    }],
  };
}
