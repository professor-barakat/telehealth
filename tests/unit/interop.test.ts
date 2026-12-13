import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildAck, hl7Date, hl7ToRows, parseHl7, unescapeHl7, splitMessages } from "@/lib/migration/hl7";
import { convertToPlatformUnit } from "@/lib/migration/units";
import { toFhirObservation, toFhirPatient, toFhirMedicationRequest, toFhirServiceRequest, searchsetBundle, capabilityStatement } from "@/lib/fhir/export";
import type { ObservationRecord, PatientRecord } from "@/lib/migration/types";

const sample = readFileSync("sample-data/migration/lab-results.hl7", "utf8");

describe("T-056 HL7 v2", () => {
  it("splits MLLP-framed messages and parses MSH", () => {
    expect(splitMessages(`\x0b${sample}\x1c\r`)).toHaveLength(2);
    const m = parseHl7(splitMessages(sample)[0]);
    expect(m).toMatchObject({ type: "ORU^R01", controlId: "MSG0001", version: "2.5" });
  });
  it("unescapes delimiters", () => {
    const d = { field: "|", component: "^", repetition: "~", escape: "\\", subcomponent: "&" };
    expect(unescapeHl7("A\\F\\B\\S\\C\\.br\\D", d)).toBe("A|B^C\nD");
  });
  it("reads dates with and without a zone (Cairo by default)", () => {
    expect(hl7Date("20260810080000+0200")).toBe("2026-08-10T06:00:00.000Z");
    expect(hl7Date("202608100800")).toBe("2026-08-10T06:00:00.000Z");
    expect(hl7Date("19680510", false)).toBe("1968-05-10");
  });
  it("turns ORU messages into patient and result rows", () => {
    const rows = hl7ToRows(sample);
    const patients = rows.filter((r) => r.record?.kind === "patient").map((r) => r.record as PatientRecord);
    expect(patients[0]).toMatchObject({ nationalId: "26805102458175", mrn: "240000", gender: "male", dateOfBirth: "1968-05-10", name: "طارق جمال شريف رضوان" });
    const obs = rows.filter((r) => r.record?.kind === "observation").map((r) => r.record as ObservationRecord);
    expect(obs).toHaveLength(5);
    expect(obs[0]).toMatchObject({ localCode: "2093-3", loinc: "2093-3", value: 5.2, unit: "mmol/L", takenAt: "2026-08-10T06:00:00.000Z" });
    expect(obs[1].takenAt).toBe("2026-08-10T06:00:00.000Z"); // falls back to OBR-7
    const comment = rows.find((r) => r.raw.segment === "OBX-4")!;
    expect(comment.errors[0]).toMatch(/مش رقمية/);
  });
  it("rejects unsupported message types and missing identifiers", () => {
    expect(hl7ToRows("MSH|^~\\&|A|B|C|D|20260101||SIU^S12|1|P|2.5")[0].errors[0]).toMatch(/مش مدعوم/);
    expect(hl7ToRows("MSH|^~\\&|A|B|C|D|20260101||ADT^A08|2|P|2.5\rPID|1||||^")[0].errors.length).toBe(2);
  });
  it("builds an ACK echoing the control id", () => {
    const ack = buildAck(splitMessages(sample)[0], "AA", "", new Date("2026-08-10T07:00:00Z"));
    expect(ack.split("\r")[0]).toContain("|ACK^R01|ACKMSG0001|P|2.5");
    expect(ack.split("\r")[1]).toBe("MSA|AA|MSG0001");
  });
});

describe("T-022 unit conversion", () => {
  it("converts SI lab units to the platform unit", () => {
    expect(convertToPlatformUnit("1558-6", 6.1, "mmol/L")).toEqual({ value: 109.9, unit: "mg/dL", converted: true });
    expect(convertToPlatformUnit("2160-0", 124, "µmol/L")).toEqual({ value: 1.4, unit: "mg/dL", converted: true });
    expect(convertToPlatformUnit("4548-4", 48, "mmol/mol").value).toBeCloseTo(6.54, 1);
    expect(convertToPlatformUnit("8310-5", 100.4, "°F")).toEqual({ value: 38, unit: "°C", converted: true });
  });
  it("keeps values already in the platform unit and flags unknown units", () => {
    expect(convertToPlatformUnit("2093-3", 190, "mg/dl")).toEqual({ value: 190, unit: "mg/dL", converted: false });
    expect(convertToPlatformUnit("2093-3", 5, "furlongs").unknownUnit).toBe("furlongs");
  });
});

describe("T-025 FHIR R4 mapping", () => {
  it("maps a patient with national ID and MRN identifiers", () => {
    const p = toFhirPatient({ id: "p1", name: "Ahmed Hassan Ali", dateOfBirth: "1980-01-02T00:00:00Z", gender: "male", nationalId: "28001021234567", mrn: "M1", phone: "01012345678" });
    expect(p.birthDate).toBe("1980-01-02");
    expect(p.name[0]).toMatchObject({ family: "Ali", given: ["Ahmed", "Hassan"] });
    expect(p.identifier.map((i: { type: { coding: { code: string }[] } }) => i.type.coding[0].code)).toEqual(["NI", "MR"]);
  });
  it("maps an observation to LOINC with the right category", () => {
    const o = toFhirObservation({ id: "o1", patientId: "p1", code: "hba1c", label: "HbA1c", value: 7.1, unit: "%", takenAt: new Date("2026-01-01T00:00:00Z"), verified: true, source: "lab" });
    expect(o.code.coding[0]).toMatchObject({ system: "http://loinc.org", code: "4548-4" });
    expect(o.category[0].coding[0].code).toBe("laboratory");
    expect(o.status).toBe("final");
    const v = toFhirObservation({ id: "o2", patientId: "p1", code: "heart_rate", label: "HR", value: 80, takenAt: "2026-01-01", verified: false, source: "patient" });
    expect(v.category[0].coding[0].code).toBe("vital-signs");
    expect(v.status).toBe("preliminary");
  });
  it("maps prescriptions and lab orders", () => {
    const m = toFhirMedicationRequest({ id: "m1", patientId: "p1", doctorId: "d1", authoredOn: "2026-01-01", medication: "Metformin 500mg", dosage: "1 tab", frequency: "twice daily", timesPerDay: 2, durationDays: 30 });
    expect(m.dosageInstruction[0].timing.repeat).toMatchObject({ frequency: 2, period: 1, periodUnit: "d" });
    const s = toFhirServiceRequest({ id: "s1", number: "LAB-1", patientId: "p1", status: "resulted", mode: "home", createdAt: "2026-01-01", items: [{ code: "4548-4", name: "HbA1c" }, { code: "cbc", name: "CBC" }] });
    expect(s).toMatchObject({ status: "completed", intent: "proposal" });
    expect(s.code.coding.map((c: { system: string }) => c.system)).toEqual(["http://loinc.org", "urn:telehealth:observation-code"]);
  });
  it("wraps resources in a searchset bundle and publishes a capability statement", () => {
    const b = searchsetBundle([{ resourceType: "Patient", id: "p1" }, { resourceType: "Observation", id: "o1" }], "http://x/fhir/Patient/p1/everything");
    expect(b).toMatchObject({ type: "searchset", total: 2 });
    expect(b.entry[0].search.mode).toBe("match");
    expect(capabilityStatement("http://x/api/fhir").fhirVersion).toBe("4.0.1");
  });
});
