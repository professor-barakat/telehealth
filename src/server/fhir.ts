import "server-only";
import { db } from "./db";
import { ApiError } from "./http";
import {
  toFhirPatient, toFhirPractitioner, toFhirObservation, toFhirEncounter, toFhirCondition, toFhirAllergy,
  toFhirMedicationRequest, toFhirServiceRequest, type FhirResource,
} from "@/lib/fhir/export";

const asStrings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : []);

export async function fhirPatient(patientId: string): Promise<FhirResource> {
  const p = await db.patientProfile.findUnique({ where: { id: patientId }, include: { user: true } });
  if (!p) throw new ApiError(404, "Patient not found");
  const r = toFhirPatient({
    id: p.id, name: p.user.name, email: p.user.email, phone: p.user.phone, dateOfBirth: p.dateOfBirth, gender: p.gender,
    nationalId: p.nationalId, mrn: p.mrn, bloodType: p.bloodType, active: p.user.status === "active" && !p.mergedIntoId,
  });
  // T-090: a merged-away record points to the live one, as FHIR expects
  if (p.mergedIntoId) r.link = [{ other: { reference: `Patient/${p.mergedIntoId}` }, type: "replaced-by" }];
  return r;
}

/** Patient/$everything: the patient's whole record as FHIR resources (signed clinical data only). */
export async function patientEverything(patientId: string): Promise<FhirResource[]> {
  const patient = await fhirPatient(patientId);
  const p = await db.patientProfile.findUniqueOrThrow({
    where: { id: patientId },
    include: {
      observations: { orderBy: { takenAt: "asc" } },
      appointments: { orderBy: { scheduledAt: "asc" }, include: { soapNotes: { where: { status: "signed" } }, doctor: { include: { user: true } } } },
      prescriptions: { orderBy: { createdAt: "asc" }, include: { items: true, doctor: { include: { user: true } } } },
      labOrders: { orderBy: { createdAt: "asc" }, include: { items: true } },
    },
  });

  const practitioners = new Map<string, FhirResource>();
  const addDoctor = (d: { id: string; specialty: string; licenseNumber: string; user: { name: string } }) =>
    practitioners.set(d.id, toFhirPractitioner({ id: d.id, name: d.user.name, specialty: d.specialty, licenseNumber: d.licenseNumber }));

  const out: FhirResource[] = [patient];
  out.push(...asStrings(p.allergies).map((a, i) => toFhirAllergy(`${p.id}-allergy-${i + 1}`, p.id, a)));
  out.push(...asStrings(p.chronicConditions).map((c, i) => toFhirCondition({ id: `${p.id}-problem-${i + 1}`, patientId: p.id, text: c, source: "chronic" })));

  for (const a of p.appointments) {
    addDoctor(a.doctor);
    out.push(toFhirEncounter(a));
    for (const note of a.soapNotes) {
      const codes = Array.isArray(note.icd10) ? (note.icd10 as { code?: string; description?: string; accepted?: boolean }[]) : [];
      codes.filter((c) => c.code && c.accepted !== false).forEach((c, i) =>
        out.push(toFhirCondition({ id: `${note.id}-dx-${i + 1}`, patientId: p.id, encounterId: a.id, code: c.code, text: c.description ?? c.code!, recordedAt: note.signedAt ?? note.updatedAt, source: "icd10" }))
      );
    }
  }
  out.push(...p.observations.map((o) => toFhirObservation(o)));
  for (const rx of p.prescriptions) {
    addDoctor(rx.doctor);
    out.push(...rx.items.map((i) => toFhirMedicationRequest({
      id: i.id, patientId: p.id, doctorId: rx.doctorId, encounterId: rx.appointmentId, authoredOn: rx.createdAt,
      medication: i.medication, dosage: i.dosage, frequency: i.frequency, timesPerDay: i.timesPerDay, durationDays: i.durationDays, instructions: i.instructions,
    })));
  }
  out.push(...p.labOrders.map((o) => toFhirServiceRequest({
    id: o.id, number: o.number, patientId: p.id, doctorId: o.doctorId, status: o.status, mode: o.mode, createdAt: o.createdAt,
    items: o.items.map((i) => ({ code: i.requestedCode, name: i.requestedName })),
  })));
  out.push(...practitioners.values());
  return out;
}
