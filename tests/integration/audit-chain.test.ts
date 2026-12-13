import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { audit, verifyAuditChain } from "@/server/audit";

describe("T-047 hash-chained audit log", () => {
  it("links entries written in parallel and verifies the chain", async () => {
    await Promise.all(Array.from({ length: 10 }, (_, i) => audit(null, "test_parallel", "Test", String(i))));
    const rows = await db.auditLog.findMany({ where: { action: "test_parallel" }, orderBy: { seq: "asc" } });
    expect(rows).toHaveLength(10);
    for (let i = 1; i < rows.length; i++) expect(rows[i].prevHash).toBe(rows[i - 1].hash);
    expect((await verifyAuditChain()).ok).toBe(true);
  });

  it("detects an edited entry", async () => {
    await audit(null, "test_tamper", "Test", "a", "original");
    const row = await db.auditLog.findFirstOrThrow({ where: { action: "test_tamper" } });
    await db.auditLog.update({ where: { id: row.id }, data: { details: "edited" } });
    const report = await verifyAuditChain();
    expect(report).toMatchObject({ ok: false, firstBadSeq: row.seq, reason: "entry was changed" });
    await db.auditLog.update({ where: { id: row.id }, data: { details: "original" } });
    expect((await verifyAuditChain()).ok).toBe(true);
  });

  it("detects a deleted entry", async () => {
    await audit(null, "test_delete", "Test", "1");
    await audit(null, "test_delete", "Test", "2");
    const first = await db.auditLog.findFirstOrThrow({ where: { action: "test_delete" }, orderBy: { seq: "asc" } });
    const copy = { ...first };
    await db.auditLog.delete({ where: { id: first.id } });
    expect((await verifyAuditChain()).ok).toBe(false);
    await db.auditLog.create({ data: copy });
    expect((await verifyAuditChain()).ok).toBe(true);
  });
});
