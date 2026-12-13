import { describe, expect, it } from "vitest";
import { lookupDrug, checkMedicationSafety } from "@/server/clinical/drugs";
import { predictNoShow } from "@/server/clinical/noshow";
import { riskScore, ageFrom } from "@/server/clinical/risk";
import { assessSeries } from "@/lib/vitals";

describe("drug safety", () => {
  it("resolves Egyptian brand names to generics", () => {
    expect(lookupDrug("Augmentin 1g")?.generic).toBe("amoxicillin-clavulanate");
    expect(lookupDrug("Marevan")?.generic).toBe("warfarin");
    expect(lookupDrug("unknownium")).toBeNull();
  });
  it("flags a penicillin allergy as severe", () => {
    const r = checkMedicationSafety({ newDrugs: ["Augmentin"], currentDrugs: [], allergies: ["penicillin"], ageYears: 40 });
    expect(r.alerts.some((a) => a.kind === "allergy" && a.severity === "severe")).toBe(true);
  });
  it("flags warfarin + NSAID as a severe interaction", () => {
    const r = checkMedicationSafety({ newDrugs: ["Brufen"], currentDrugs: ["Marevan"], allergies: [], ageYears: 60 });
    expect(r.alerts.some((a) => a.severity === "severe" && a.kind === "interaction")).toBe(true);
  });
  it("reports unknown drugs instead of passing them silently", () => {
    const r = checkMedicationSafety({ newDrugs: ["Xyzzy"], currentDrugs: [], allergies: [], ageYears: 30 });
    expect(r.unknownDrugs).toEqual(["Xyzzy"]);
  });
  it("returns no alerts for a safe combination", () => {
    const r = checkMedicationSafety({ newDrugs: ["Panadol"], currentDrugs: [], allergies: [], ageYears: 30 });
    expect(r.alerts).toHaveLength(0);
  });
});

describe("no-show model", () => {
  const base = { leadTimeDays: 1, previousNoShows: 0, previousCompleted: 3, isFirstVisit: false, hourLocal: 11, hasIntake: true, ageYears: 45 };
  it("is low for a regular attender", () => {
    expect(predictNoShow(base).level).toBe("low");
  });
  it("is high with past no-shows, long lead time and no intake", () => {
    const r = predictNoShow({ ...base, leadTimeDays: 20, previousNoShows: 2, previousCompleted: 0, hasIntake: false });
    expect(r.level).toBe("high");
    expect(r.factors.length).toBeGreaterThan(2);
  });
});

describe("risk score and vitals", () => {
  it("puts an emergency with critical SpO2 at the top", () => {
    const r = riskScore({ urgency: "emergency", ageYears: 70, chronicConditions: ["COPD"], observations: [{ code: "spo2", value: 88, takenAt: new Date() }] });
    expect(r.level).toBe("high");
  });
  it("is low for a healthy adult", () => {
    expect(riskScore({ ageYears: 30, chronicConditions: [], observations: [] }).level).toBe("low");
  });
  it("computes age", () => {
    expect(ageFrom(new Date("2000-06-15"), new Date("2026-06-14"))).toBe(25);
    expect(ageFrom(new Date("2000-06-15"), new Date("2026-06-15"))).toBe(26);
  });
  it("raises a critical vitals alert", () => {
    const alerts = assessSeries("bp_systolic", [{ value: 190, takenAt: new Date() }]);
    expect(alerts[0]?.level).toBe("critical");
  });
});
