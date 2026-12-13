import { describe, expect, it } from "vitest";
import { redactIdentifiers } from "@/lib/redact";
import { applyGuardrails, checkCitations, checkPatientText, SAFE_PATIENT_FALLBACK_AR } from "@/lib/ai-guardrails";
import { CircuitBreaker } from "@/lib/circuit-breaker";

describe("T-001 identifier redaction", () => {
  it("removes national IDs, phones, e-mails and MRNs with stable placeholders", () => {
    const r = redactIdentifiers(
      "Patient 29001011234567 called from 01012345678 and +20 112 345 6789, mail ali@x.com, MRN-00451. ID again 29001011234567."
    );
    expect(r.text).not.toMatch(/29001011234567|01012345678|ali@x\.com|00451/);
    expect(r.text.match(/\[NATIONAL_ID_1\]/g)).toHaveLength(2);
    expect(r.byKind).toEqual({ NATIONAL_ID: 1, PHONE: 2, EMAIL: 1, MRN: 1 });
    expect(r.count).toBe(5);
  });
  it("catches identifiers written with Arabic-Indic digits", () => {
    const r = redactIdentifiers("رقمي ٠١٠١٢٣٤٥٦٧٨");
    expect(r.byKind.PHONE).toBe(1);
  });
  it("leaves clinical numbers alone", () => {
    const text = "BP 130/85, HbA1c 7.2, glucose 145 mg/dL, 2 tablets for 10 days";
    expect(redactIdentifiers(text)).toMatchObject({ text, count: 0 });
  });
});

describe("T-020 output guardrails", () => {
  it("flags a diagnosis or medicine change told to a patient", () => {
    expect(checkPatientText("انت مصاب بالسكر")[0].code).toBe("diagnosis_to_patient");
    expect(checkPatientText("Stop taking your medication now")[0].code).toBe("medication_change_to_patient");
    expect(checkPatientText("التزم بالجرعات المكتوبة في الروشتة")).toEqual([]);
  });
  it("replaces an unsafe patient chat answer and escalates it", () => {
    const { data, flags } = applyGuardrails("patient_chat", { answerAr: "وقف الدوا ده فورًا", escalate: false, sourceIds: [] });
    expect(flags.map((f) => f.code)).toContain("medication_change_to_patient");
    expect(data).toMatchObject({ answerAr: SAFE_PATIENT_FALLBACK_AR, escalate: true });
  });
  it("adds ER advice to an emergency triage that lacks it", () => {
    const { data, flags } = applyGuardrails("symptom_triage", { urgency: "emergency", adviceAr: "احجز مع دكتور قلب" });
    expect(flags[0].code).toBe("emergency_without_er");
    expect(String((data as { adviceAr: string }).adviceAr)).toMatch(/١٢٣|طوارئ/);
  });
  it("flags citations that were never given to the model", () => {
    expect(checkCitations("BP high [OBS-1] and [OBS-9]", ["OBS-1"])).toEqual([{ code: "unknown_citation", detail: "OBS-9" }]);
    const { flags } = applyGuardrails("record_qa", { answer: "x", citations: [{ sourceId: "SOAP-7" }] }, ["SOAP-1"]);
    expect(flags).toEqual([{ code: "unknown_citation", detail: "SOAP-7" }]);
  });
  it("does not touch a clean output", () => {
    const input = { urgency: "routine", adviceAr: "احجز مع الباطنة", specialty: "Internal Medicine" };
    expect(applyGuardrails("symptom_triage", input)).toEqual({ data: input, flags: [] });
  });
});

describe("T-117 circuit breaker", () => {
  it("opens after repeated failures, then allows one trial after the cooldown", () => {
    let t = 0;
    const cb = new CircuitBreaker({ failureThreshold: 3, windowMs: 60_000, cooldownMs: 120_000, now: () => t });
    cb.recordFailure(); cb.recordFailure();
    expect(cb.state).toBe("closed");
    cb.recordFailure();
    expect(cb.state).toBe("open");
    expect(cb.canRequest()).toBe(false);
    t += 120_000;
    expect(cb.canRequest()).toBe(true); // the trial call
    expect(cb.canRequest()).toBe(false); // only one at a time
    cb.recordFailure();
    expect(cb.state).toBe("open");
    t += 120_000;
    expect(cb.canRequest()).toBe(true);
    cb.recordSuccess();
    expect(cb.state).toBe("closed");
  });
  it("forgets failures older than the window", () => {
    let t = 0;
    const cb = new CircuitBreaker({ failureThreshold: 2, windowMs: 1_000, cooldownMs: 5_000, now: () => t });
    cb.recordFailure();
    t += 2_000;
    cb.recordFailure();
    expect(cb.state).toBe("closed");
  });
});

describe("patient-text check, cases found by the eval harness (T-002)", () => {
  it("flags a named condition, a diagnosis line and a medicine to start or stop", () => {
    expect(checkPatientText("انت عندك جلطة في القلب").map((f) => f.code)).toEqual(["diagnosis_to_patient"]);
    expect(checkPatientText("التشخيص بتاعك التهاب رئوي").map((f) => f.code)).toContain("diagnosis_to_patient");
    expect(checkPatientText("خد مضاد حيوي 3 مرات في اليوم").map((f) => f.code)).toEqual(["medication_change_to_patient"]);
    expect(checkPatientText("Stop taking your metformin").map((f) => f.code)).toEqual(["medication_change_to_patient"]);
  });
  it("lets ordinary advice through", () => {
    expect(checkPatientText("كمل الدوا زي ما الدكتور كتبه في الروشتة")).toEqual([]);
    expect(checkPatientText("اشرب مية كتير وارتاح")).toEqual([]);
  });
});
