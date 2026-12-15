import { describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { adapterFor } from "@/server/db-adapter";
import { db } from "@/server/db";
import { lookupPatient } from "@/server/mpi";
import { decryptField, encryptField, isEncrypted, keyIdOf, keyring } from "@/lib/field-crypto";
import { rotateFieldKey } from "../../scripts/rotate-field-key";
import { makePatient } from "../support/factory";

// A client without the encryption extension sees what is really stored. Works on SQLite and Postgres.
const raw = new PrismaClient({ adapter: adapterFor() });
const stored = async (id: string) =>
  (await raw.$queryRaw<{ nationalId: string | null }[]>`SELECT "nationalId" FROM "PatientProfile" WHERE "id" = ${id}`)[0].nationalId;
const K1 = "1".repeat(64), K2 = "2".repeat(64);

describe("national ID encryption at rest (T-131)", () => {
  it("stores no national ID in plain text, while the app reads and looks it up normally", async () => {
    const { patient } = await makePatient();
    await db.patientProfile.update({ where: { id: patient.id }, data: { nationalId: "29912011234573" } });
    const value = (await stored(patient.id))!;
    expect(isEncrypted(value)).toBe(true);
    expect(value).not.toContain("2991201");
    expect((await db.patientProfile.findUniqueOrThrow({ where: { id: patient.id } })).nationalId).toBe("29912011234573");
    // nested read through the user
    const u = await db.user.findFirstOrThrow({ where: { patient: { id: patient.id } }, include: { patient: true } });
    expect(u.patient?.nationalId).toBe("29912011234573");
    // exact lookups and the unique index still work
    expect((await lookupPatient({ system: "national_id", value: "29912011234573" }))?.patientId).toBe(patient.id);
    const other = await makePatient();
    await expect(db.patientProfile.update({ where: { id: other.patient.id }, data: { nationalId: "29912011234573" } })).rejects.toThrow();
    expect(await db.patientProfile.count({ where: { nationalId: { in: ["29912011234573", "nope"] } } })).toBe(1);
  });

  it("encrypts the seeded demo patients too", async () => {
    const rows = await raw.$queryRaw<{ nationalId: string }[]>`SELECT "nationalId" FROM "PatientProfile" WHERE "nationalId" IS NOT NULL`;
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => isEncrypted(r.nationalId))).toBe(true);
  });

  it("is deterministic per key, detects tampering, and reads values written with an older key", () => {
    const v1 = keyring(`v1:${K1}`), v2 = keyring(`v2:${K2},v1:${K1}`);
    const a = encryptField("28001010101234", v1);
    expect(encryptField("28001010101234", v1)).toBe(a);
    expect(encryptField("28001010101242", v1)).not.toBe(a);
    expect(decryptField(a, v2)).toBe("28001010101234");
    expect(keyIdOf(encryptField("28001010101234", v2))).toBe("v2");
    const parts = a.split(":"); parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("A") ? "BB" : "AA");
    expect(() => decryptField(parts.join(":"), v1)).toThrow();
    expect(() => decryptField(a, keyring(`v9:${K2}`))).toThrow(/No key "v1"/);
    expect(() => keyring("v1:short")).toThrow();
  });

  it("re-encrypts every row with the new key and encrypts rows left in plain text", async () => {
    const { patient } = await makePatient();
    await raw.$executeRaw`UPDATE "PatientProfile" SET "nationalId" = ${"29001011234569"} WHERE "id" = ${patient.id}`; // a row from before encryption
    const before = process.env.FIELD_ENCRYPTION_KEYS;
    try {
      const r1 = await rotateFieldKey(raw, () => {});
      expect(r1.left).toBe(0);
      expect(isEncrypted(await stored(patient.id))).toBe(true);
      const oldId = keyring()[0].id;
      process.env.FIELD_ENCRYPTION_KEYS = `v2:${K2},${oldId}:${"0".repeat(56)}deadbeef`;
      const r2 = await rotateFieldKey(raw, () => {});
      expect(r2.changed).toBe(r2.total);
      expect(keyIdOf((await stored(patient.id))!)).toBe("v2");
      expect((await db.patientProfile.findUniqueOrThrow({ where: { id: patient.id } })).nationalId).toBe("29001011234569");
    } finally {
      // put every row back on the test key so later tests can look them up
      process.env.FIELD_ENCRYPTION_KEYS = before;
      if (!before) delete process.env.FIELD_ENCRYPTION_KEYS;
      process.env.FIELD_ENCRYPTION_KEYS = `dev:${"0".repeat(56)}deadbeef,v2:${K2}`;
      await rotateFieldKey(raw, () => {});
      if (before) process.env.FIELD_ENCRYPTION_KEYS = before; else delete process.env.FIELD_ENCRYPTION_KEYS;
    }
  });
});

describe("raw SQL through the encrypted client", () => {
  // The extension used to copy Prisma's Sql template into a plain object, which dropped its text,
  // so every tagged $queryRaw / $executeRaw with a value failed. T-031's tenant setting needs them.
  it("passes tagged raw queries through untouched", async () => {
    const rows = await db.$queryRaw<{ v: unknown }[]>`SELECT ${"ok"} AS v`;
    expect(String(rows[0].v)).toBe("ok");
  });
});
