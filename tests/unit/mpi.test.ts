import { describe, expect, it } from "vitest";
import { scorePair, maskNationalId, maskPhone, unionList, type MpiPerson } from "@/lib/mpi";

const base: MpiPerson = { id: "a", name: "Mona Ibrahim", dateOfBirth: "1995-07-25", gender: "female", phone: null, nationalId: null, identifiers: [] };
const other = (x: Partial<MpiPerson>): MpiPerson => ({ ...base, id: "b", ...x });

describe("MPI pair scoring (T-090)", () => {
  it("treats a shared national ID as the same person", () => {
    const r = scorePair({ ...base, nationalId: "29507250101234" }, other({ name: "Someone Else", nationalId: "29507250101234" }));
    expect(r.decision).toBe("same");
  });
  it("treats two different valid national IDs as two people, even with the same name", () => {
    expect(scorePair({ ...base, nationalId: "29507250101234" }, other({ nationalId: "29507250101236" })).decision).toBe("different");
  });
  it("treats the same hospital record number as the same person", () => {
    const ids = [{ hospitalId: "h1", system: "mrn", value: "77" }];
    expect(scorePair({ ...base, identifiers: ids }, other({ name: "M. I.", identifiers: ids })).decision).toBe("same");
  });
  it("sends a close name with the same birth date to review, never to an automatic merge", () => {
    const r = scorePair(base, other({ name: "Mona Ebraheem" }));
    expect(r.decision).toBe("review");
    expect(r.score).toBeGreaterThanOrEqual(0.8);
  });
  it("matches Arabic spelling variants", () => {
    expect(scorePair({ ...base, name: "منى إبراهيم" }, other({ name: "منى ابراهيم" })).decision).toBe("review");
  });
  it("ignores a different birth date with no shared mobile", () => {
    expect(scorePair(base, other({ dateOfBirth: "1995-07-26" })).decision).toBe("different");
  });
  it("lets a shared mobile bring a pair with a typo in the birth date to review", () => {
    const r = scorePair({ ...base, phone: "01012345678" }, other({ dateOfBirth: "1995-07-26", phone: "+20 101 234 5678" }));
    expect(r.reasons).toContain("نفس الموبايل");
  });
  it("drops a pair whose gender differs", () => {
    expect(scorePair(base, other({ gender: "male" })).decision).toBe("different");
  });
});

describe("MPI helpers", () => {
  it("masks identifiers", () => {
    expect(maskNationalId("29507250101234")).toBe("••••••••••1234");
    expect(maskPhone("01012345678")).toBe("••••••••678");
  });
  it("joins lists without repeats", () => {
    expect(unionList(["Penicillin", "Latex"], ["penicillin", "Sulfa"])).toEqual(["Penicillin", "Latex", "Sulfa"]);
  });
});
