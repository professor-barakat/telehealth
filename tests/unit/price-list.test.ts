import { describe, expect, it } from "vitest";
import { parsePriceList, priceListCsv } from "@/lib/price-list";

describe("price list CSV (T-041)", () => {
  it("reads Arabic headers, Arabic digits, currency and yes/no words", () => {
    const r = parsePriceList("﻿الكود,English name,الاسم,السعر,العينة,زيارة منزلية\nFBS,Fasting sugar,سكر صايم,\"١٢٠ ج.م\",دم,نعم\n");
    expect(r.missing).toEqual([]);
    expect(r.rows[0].value).toEqual({ code: "FBS", name: "Fasting sugar", nameAr: "سكر صايم", priceEgp: 120, sampleType: "blood", homeCollection: true });
    expect(r.rows[0].line).toBe(2);
  });
  it("says which required columns are missing and flags bad values", () => {
    expect(parsePriceList("code,name\nX,Y\n").missing).toEqual(["name_ar", "price_egp"]);
    const r = parsePriceList("code,name,name_ar,price,sample\nA,a,أ,12.5,blood\nB,b,ب,abc,saliva\n");
    expect(r.rows[0].problems).toContain("price must be a whole number of pounds");
    expect(r.rows[1].problems).toEqual(expect.arrayContaining(['unknown sample type "saliva"']));
  });
  it("round-trips the exported file", () => {
    const csv = priceListCsv([{ code: "CBC", name: "Blood count", nameAr: "صورة دم, كاملة", priceEgp: 150, loinc: "58410-2", sampleType: "blood", fastingHours: null, turnaroundHours: 12, homeCollection: true, active: false }]);
    const back = parsePriceList(csv).rows[0].value;
    expect(back).toMatchObject({ code: "CBC", nameAr: "صورة دم, كاملة", priceEgp: 150, loinc: "58410-2", turnaroundHours: 12, homeCollection: true, active: false });
    expect(back).not.toHaveProperty("fastingHours");
  });
});
