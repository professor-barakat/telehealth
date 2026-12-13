import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { parseUpload } from "@/server/migration/parse";
import { commitBatch, createPreviewBatch, rollbackBatch } from "@/server/migration/pipeline";
import { reconcileBatch, reconcileCsv } from "@/server/migration/reconcile";
import { hashPassword } from "@/server/password";
import type { SourceType } from "@/lib/migration/types";

const sample = async (name: string) => new File([await readFile(path.join(process.cwd(), "sample-data", "migration", name))], name, { type: "text/csv" });

async function importFile(hospitalId: string, userId: string, sourceType: SourceType, name: string) {
  const { rows, mapping } = await parseUpload(sourceType, [await sample(name)]);
  const { batch } = await createPreviewBatch({ hospitalId, sourceType, fileName: name, rows, mapping, userId });
  await commitBatch(batch.id, {}, userId); // review rows go to quarantine
  return batch.id;
}

describe("import reconciliation (T-105)", () => {
  it("accounts for every row, spots a lost result, and comes back clean after a rollback", async () => {
    const admin = await db.user.create({ data: { email: `adm-rec-${Date.now()}@test.local`, passwordHash: hashPassword("x"), name: "Admin", role: "admin" } });
    const h = await db.hospital.create({ data: { name: `Recon Hospital ${Date.now()}`, type: "hospital", city: "Cairo" } });
    await importFile(h.id, admin.id, "csv_patients", "patients.csv");
    const labs = await importFile(h.id, admin.id, "csv_labs", "labs.csv");

    const r = await reconcileBatch(labs);
    const obs = r.lines.find((l) => l.kind === "observation")!;
    expect(obs.sourceRows).toBe(obs.written + obs.quarantined + obs.skippedDuplicates);
    expect(obs.unaccounted).toBe(0);
    expect(r.balanced).toBe(true);
    expect(obs.written).toBeGreaterThan(0);

    // a lab result that disappears after the import shows up as missing
    const one = await db.observation.findFirstOrThrow({ where: { importBatchId: labs } });
    await db.observation.delete({ where: { id: one.id } });
    const r2 = await reconcileBatch(labs);
    expect(r2.balanced).toBe(false);
    expect(r2.discrepancies).toEqual([expect.objectContaining({ kind: "observation", problem: "missing_in_db" })]);
    expect(reconcileCsv(r2)).toContain("missing_in_db");

    await rollbackBatch(labs, admin.id);
    const r3 = await reconcileBatch(labs);
    expect([r3.status, r3.balanced, r3.discrepancies.length]).toEqual(["rolled_back", true, 0]);

    // importing no longer makes the hospital live by itself
    expect((await db.hospital.findUniqueOrThrow({ where: { id: h.id } })).status).toBe("onboarding");
  });
});
