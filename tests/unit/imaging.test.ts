import { describe, expect, it } from "vitest";
import { imagingOrderNumber, imagingSafety, patientPrep, type ImagingSafetyInput } from "@/lib/imaging";

const base: ImagingSafetyInput = { modality: "CT", contrast: true, allergies: [], conditions: [], medications: [], egfr: 90, gender: "male", ageYears: 40 };
const codes = (x: Partial<ImagingSafetyInput>) => imagingSafety({ ...base, ...x }).map((w) => `${w.level}:${w.code}`);

describe("imaging safety (T-087)", () => {
  it("is quiet for a healthy adult man", () => {
    expect(codes({})).toEqual([]);
    expect(codes({ modality: "US", contrast: false })).toEqual([]);
  });
  it("flags contrast allergy and poor kidneys", () => {
    expect(codes({ allergies: ["Iodinated contrast"] })).toContain("high:contrast_allergy");
    expect(codes({ egfr: 25 })).toContain("high:low_egfr");
    expect(codes({ egfr: 40 })).toContain("caution:reduced_egfr");
    expect(codes({ modality: "MR", egfr: 40 })).not.toContain("caution:reduced_egfr");
  });
  it("asks for creatinine when it is missing and the patient is at risk", () => {
    expect(codes({ egfr: null, ageYears: 70 })).toContain("caution:no_recent_creatinine");
    expect(codes({ egfr: null, conditions: ["CKD stage 3"] })).toContain("caution:no_recent_creatinine");
    expect(codes({ egfr: null })).toEqual([]);
  });
  it("mentions metformin with iodinated contrast", () => {
    expect(codes({ medications: ["Metformin 500mg"], egfr: 40 })).toContain("caution:metformin");
    expect(codes({ medications: ["Metformin 500mg"], egfr: 80 })).not.toContain("caution:metformin");
  });
  it("ignores contrast on modalities that never use it", () => {
    expect(codes({ modality: "CR", contrast: true, allergies: ["contrast"], egfr: 10 })).toEqual([]);
  });
  it("flags implants for MRI and radiation in pregnancy", () => {
    expect(codes({ modality: "MR", contrast: false, conditions: ["Pacemaker"] })).toContain("high:mri_implant");
    expect(codes({ modality: "CR", contrast: false, gender: "female", conditions: ["Pregnant 12 weeks"] })).toContain("high:pregnancy");
    expect(codes({ modality: "CR", contrast: false, gender: "female", ageYears: 30 })).toEqual(["info:confirm_not_pregnant"]);
    expect(codes({ modality: "US", contrast: false, gender: "female", ageYears: 30 })).toEqual([]);
  });
  it("numbers orders and gives the patient prep notes", () => {
    expect(imagingOrderNumber(7, new Date("2026-12-15T10:00:00Z"))).toBe("IMG-2612-0007");
    expect(patientPrep("CT", true).length).toBeGreaterThan(2);
    expect(patientPrep("US", false).some((p) => p.includes("سونار"))).toBe(true);
  });
});
