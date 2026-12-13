import { describe, expect, it } from "vitest";
import { canTransition, patientCanCancel, flagResult, orderTotal, labOrderNumber, matchToCatalog, homeEligible, type CatalogTest } from "@/lib/labs";

const t = (code: string, loinc: string | null, home = true, price = 100): CatalogTest => ({ id: code, code, loinc, name: code, priceEgp: price, homeCollection: home, active: true });

describe("lab order status flow", () => {
  it("allows the home-visit path in order", () => {
    expect(canTransition(null, "requested", "booked")).toBe(true);
    expect(canTransition("home", "booked", "collector_assigned")).toBe(true);
    expect(canTransition("home", "collector_assigned", "on_the_way")).toBe(true);
    expect(canTransition("home", "on_the_way", "sample_collected")).toBe(true);
    expect(canTransition("home", "sample_collected", "processing")).toBe(true);
    expect(canTransition("home", "processing", "resulted")).toBe(true);
  });
  it("skips the collector steps for in-lab orders", () => {
    expect(canTransition("in_lab", "booked", "sample_collected")).toBe(true);
    expect(canTransition("in_lab", "booked", "collector_assigned")).toBe(false);
  });
  it("blocks skipping steps and going back", () => {
    expect(canTransition("home", "booked", "resulted")).toBe(false);
    expect(canTransition("home", "resulted", "processing")).toBe(false);
    expect(canTransition("home", "processing", "cancelled")).toBe(false);
  });
  it("lets the patient cancel only before the collector leaves", () => {
    expect(patientCanCancel("booked")).toBe(true);
    expect(patientCanCancel("collector_assigned")).toBe(true);
    expect(patientCanCancel("on_the_way")).toBe(false);
  });
});

describe("results and pricing", () => {
  it("flags results against the reference range", () => {
    expect(flagResult(90, 70, 100)).toBe("normal");
    expect(flagResult(120, 70, 100)).toBe("high");
    expect(flagResult(140, 70, 100)).toBe("critical");
    expect(flagResult(60, 70, 100)).toBe("low");
    expect(flagResult(40, 70, 100)).toBe("critical");
    expect(flagResult(250, null, 200)).toBe("high");
  });
  it("adds the home-visit fee only for home visits", () => {
    expect(orderTotal([100, 220], "home", 100)).toEqual({ tests: 320, fee: 100, total: 420 });
    expect(orderTotal([100, 220], "in_lab", 100)).toEqual({ tests: 320, fee: 0, total: 320 });
  });
  it("numbers orders", () => {
    expect(labOrderNumber(7, new Date("2026-12-13T10:00:00Z"))).toBe("LAB-2612-0007");
  });
});

describe("catalog matching", () => {
  const catalog = [t("A1C", "4548-4"), t("FBS", "1558-6"), t("STOOL", null, false)];
  it("matches the doctor's LOINC to the lab's own code", () => {
    const r = matchToCatalog([{ code: "4548-4" }, { code: "fbs" }], catalog);
    expect(r.matched.map((m) => m.test.code)).toEqual(["A1C", "FBS"]);
    expect(r.missing).toEqual([]);
  });
  it("reports tests the lab does not do", () => {
    expect(matchToCatalog([{ code: "3016-3" }], catalog).missing).toEqual(["3016-3"]);
  });
  it("needs every test to be home-collectable for a home visit", () => {
    expect(homeEligible([catalog[0], catalog[1]])).toBe(true);
    expect(homeEligible([catalog[0], catalog[2]])).toBe(false);
    expect(homeEligible([])).toBe(false);
  });
});
