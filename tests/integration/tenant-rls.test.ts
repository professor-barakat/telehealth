// T-031: row-level security per tenant. The Postgres part runs only in a Postgres test run
// (TEST_DATABASE_URL=postgresql://…), which is what CI's postgres job does.
import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { withTenant } from "@/server/tenant-db";
import { testDatabaseUrl } from "../support/database-url";

const postgres = /^postgres(ql)?:\/\//i.test(testDatabaseUrl());
let n = 0;
const uniq = () => `${Date.now().toString(36)}r${(n++).toString(36)}`;
const lab = () => db.hospital.create({ data: { name: `Lab ${uniq()}`, type: "lab", city: "Cairo" } });
const test = (labId: string, code: string) =>
  db.labTest.create({ data: { labId, code, name: `Test ${code}`, nameAr: "تحليل", sampleType: "blood", priceEgp: 50, turnaroundHours: 4 } });

describe("withTenant (T-031)", () => {
  it("runs the queries and returns their result", async () => {
    const a = await lab();
    await test(a.id, "A1");
    const rows = await withTenant(a.id, (tx) => tx.labTest.findMany({ where: { labId: a.id } }));
    expect(rows.map((r) => r.code)).toEqual(["A1"]);
  });

  it("refuses an empty tenant id, which would mean platform scope", async () => {
    expect(() => withTenant("", async () => 1)).toThrow();
  });
});

describe.skipIf(!postgres)("Postgres row-level security (T-031)", () => {
  // The test database user is a superuser, and superusers skip RLS. So each check switches to an
  // ordinary role for the length of one transaction, as the app's own database user would be.
  async function asAppRole<T>(tenantId: string | null, fn: (tx: Parameters<Parameters<typeof db.$transaction>[0]>[0]) => Promise<T>) {
    return db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rls_probe') THEN CREATE ROLE rls_probe NOLOGIN; END IF;
      END $$`);
      await tx.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public TO rls_probe`);
      await tx.$executeRawUnsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO rls_probe`);
      await tx.$executeRawUnsafe(`SET LOCAL ROLE rls_probe`);
      if (tenantId) await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, TRUE)`;
      return fn(tx);
    });
  }

  it("covers every tenant table with a forced policy", async () => {
    const rows = await db.$queryRaw<{ relname: string; forced: boolean; policies: bigint }[]>`
      SELECT c.relname, c.relforcerowsecurity AS forced, count(p.polname) AS policies
      FROM pg_class c LEFT JOIN pg_policy p ON p.polrelid = c.oid
      WHERE c.relrowsecurity GROUP BY c.relname, c.relforcerowsecurity ORDER BY c.relname`;
    expect(rows.map((r) => r.relname)).toEqual(
      ["ApiKey", "CodeMapping", "ImportBatch", "LabSettings", "LabStaff", "LabTest", "PatientIdentifier", "WebhookEndpoint"]);
    expect(rows.every((r) => r.forced && Number(r.policies) === 1)).toBe(true);
  });

  it("shows a tenant only its own rows, and the platform all of them", async () => {
    const [a, b] = [await lab(), await lab()];
    await test(a.id, "OWN");
    await test(b.id, "OTHER");
    const seen = await asAppRole(a.id, (tx) => tx.labTest.findMany({ where: { labId: { in: [a.id, b.id] } } }));
    expect(seen.map((r) => r.code)).toEqual(["OWN"]);
    const platform = await asAppRole(null, (tx) => tx.labTest.count({ where: { labId: { in: [a.id, b.id] } } }));
    expect(platform).toBe(2);
  });

  it("refuses a write into another tenant", async () => {
    const [a, b] = [await lab(), await lab()];
    await expect(asAppRole(a.id, (tx) => tx.labTest.create({
      data: { labId: b.id, code: "SNEAK", name: "Sneak", nameAr: "تحليل", sampleType: "blood", priceEgp: 1, turnaroundHours: 1 },
    }))).rejects.toThrow();
    expect(await db.labTest.count({ where: { labId: b.id } })).toBe(0);
  });

  it("does not carry the tenant past its transaction", async () => {
    const a = await lab();
    await withTenant(a.id, async () => null);
    const left = await db.$queryRaw<{ v: string | null }[]>`SELECT current_setting('app.tenant_id', true) AS v`;
    expect(left[0].v ?? "").toBe("");
  });
});
