import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { addLabStaff, onboardingChecklist, saveLabSettings, setTenantStatus, upsertLabTest } from "@/server/tenants";
import { listLabs } from "@/server/labs";
import { requireApiKey } from "@/server/partners";
import { createApiKey } from "@/server/partners";
import { hashPassword } from "@/server/password";

let n = 0;
const uniq = () => `${Date.now().toString(36)}t${(n++).toString(36)}`;
const status = async (p: Promise<unknown>) => { try { await p; return 200; } catch (e) { return (e as ApiError).status; } };
const admin = () => db.user.create({ data: { email: `adm-${uniq()}@test.local`, passwordHash: hashPassword("x"), name: "Admin", role: "admin" } });

describe("lab onboarding (T-041)", () => {
  it("walks a new lab from onboarding to live, and only then lists it for patients", async () => {
    const a = await admin();
    const lab = await db.hospital.create({ data: { name: `Lab ${uniq()}`, type: "lab", city: "Cairo", status: "onboarding" } });
    let c = await onboardingChecklist(lab.id);
    expect(c.ready).toBe(false);
    expect(await status(setTenantStatus(lab.id, "active", a.id))).toBe(409);

    const mgr = await addLabStaff(lab.id, { name: "Lab Manager", email: `m-${uniq()}@test.local`, password: "password1", kind: "manager" }, a.id);
    await saveLabSettings(lab.id, { address: "12 Tahrir St", dayStart: "07:00", dayEnd: "13:00", workDays: [0, 1, 2], homeVisits: true, homeVisitFeeEgp: 80, areas: ["Dokki"], slotMinutes: 60, visitsPerSlot: 2 }, mgr.userId);
    await upsertLabTest(lab.id, { code: "FBS", loinc: "1558-6", name: "Fasting glucose", nameAr: "سكر صايم", sampleType: "blood", priceEgp: 60, turnaroundHours: 6, homeCollection: true, active: true }, mgr.userId);
    c = await onboardingChecklist(lab.id);
    expect(c.steps.filter((s) => !s.done)).toEqual([]);

    expect((await listLabs()).some((l) => l.id === lab.id)).toBe(false);
    await setTenantStatus(lab.id, "active", a.id);
    expect((await listLabs()).some((l) => l.id === lab.id)).toBe(true);
    const t = await db.labTest.findFirstOrThrow({ where: { labId: lab.id, code: "FBS" } });
    expect(t.unit).toBe("mg/dL"); // filled in from the LOINC code
  });

  it("refuses a duplicate email and a test with an upside-down range", async () => {
    const a = await admin();
    const lab = await db.hospital.create({ data: { name: `Lab ${uniq()}`, type: "lab", city: "Giza" } });
    const email = `dup-${uniq()}@test.local`;
    await addLabStaff(lab.id, { name: "First One", email, password: "password1", kind: "manager" }, a.id);
    expect(await status(addLabStaff(lab.id, { name: "Second One", email, password: "password1", kind: "collector" }, a.id))).toBe(409);
    expect(await status(upsertLabTest(lab.id, { code: "X", name: "X test", nameAr: "تحليل", sampleType: "blood", priceEgp: 1, turnaroundHours: 1, homeCollection: true, active: true, refLow: 9, refHigh: 1 }, a.id))).toBe(400);
  });
});

describe("switching an organization off (T-115)", () => {
  it("stops its partner API keys at once", async () => {
    const a = await admin();
    const h = await db.hospital.create({ data: { name: `Hosp ${uniq()}`, type: "hospital", city: "Alex", status: "active" } });
    const { key } = await createApiKey(a.id, { name: "his", hospitalId: h.id, scopes: ["hl7:write"] });
    const req = () => new Request("http://x/api/v1", { headers: { authorization: `Bearer ${key}` } });
    expect(await status(requireApiKey(req(), "hl7:write"))).toBe(200);
    await setTenantStatus(h.id, "inactive", a.id);
    expect(await status(requireApiKey(req(), "hl7:write"))).toBe(403);
  });
});
