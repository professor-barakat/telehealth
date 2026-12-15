import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { importPriceList } from "@/server/tenants";
import { makeDoctor } from "../support/factory";

async function lab() {
  const h = await db.hospital.create({ data: { name: `Lab ${Date.now()}${Math.random()}`, type: "lab", city: "Cairo" } });
  await db.labTest.create({ data: { labId: h.id, code: "FBS", name: "Fasting sugar", nameAr: "سكر صايم", priceEgp: 100, active: false, turnaroundHours: 6 } });
  const { user } = await makeDoctor();
  return { labId: h.id, userId: user.id };
}

const CSV = "code,name,name_ar,price_egp\nfbs,Fasting sugar,سكر صايم,120\nCBC,Blood count,صورة دم,150\nBAD,x,س,-5\nCBC,Again,تاني,1\n";

describe("price list import (T-041)", () => {
  it("previews without saving: new, changed, problems and repeats", async () => {
    const { labId, userId } = await lab();
    const r = await importPriceList(labId, CSV, userId, false);
    expect(r.applied).toBe(false);
    expect(r.added).toEqual(["CBC"]);
    expect(r.changed).toEqual([{ code: "FBS", fields: [{ field: "priceEgp", from: 100, to: 120 }] }]);
    expect(r.errors.map((e) => e.line)).toEqual([4, 5]);
    expect(await db.labTest.count({ where: { labId } })).toBe(1);
  });

  it("applies good rows in one go, keeps fields the file leaves out, and audits it", async () => {
    const { labId, userId } = await lab();
    await importPriceList(labId, CSV, userId, true);
    const fbs = await db.labTest.findUniqueOrThrow({ where: { labId_code: { labId, code: "FBS" } } });
    expect(fbs).toMatchObject({ priceEgp: 120, active: false, turnaroundHours: 6 });
    expect(await db.labTest.count({ where: { labId } })).toBe(2);
    expect(await db.auditLog.count({ where: { action: "lab.price_list_import", resourceId: labId } })).toBe(1);
    const again = await importPriceList(labId, CSV, userId, true);
    expect(again).toMatchObject({ applied: false, added: [], changed: [], unchanged: 2 });
  });

  it("refuses a file without the required columns", async () => {
    const { labId, userId } = await lab();
    await expect(importPriceList(labId, "code,price\nX,1\n", userId, false)).rejects.toMatchObject({ status: 400 });
  });
});
