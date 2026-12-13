// T-131: re-encrypts every national ID with the current key (the first in FIELD_ENCRYPTION_KEYS).
// Also encrypts rows written before encryption existed. Safe to run more than once.
//
//   1. Add the new key in front:   FIELD_ENCRYPTION_KEYS="v2:<new hex>,v1:<old hex>"
//   2. Run:                        npm run rotate-field-key
//   3. When it prints "0 left on old keys", remove v1 from FIELD_ENCRYPTION_KEYS (and from backups' key store last).
import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { encryptField, decryptField, keyIdOf, keyring } from "../src/lib/field-crypto";

export async function rotateFieldKey(raw: PrismaClient, log: (s: string) => void = console.log) {
  const current = keyring()[0].id;
  // The plain client sees the stored text, so it can tell which key wrote each row.
  const rows = await raw.patientProfile.findMany({ where: { nationalId: { not: null } }, select: { id: true, nationalId: true } });
  let changed = 0;
  for (const r of rows) {
    if (keyIdOf(r.nationalId!) === current) continue;
    await raw.patientProfile.update({ where: { id: r.id }, data: { nationalId: encryptField(decryptField(r.nationalId!)) } });
    changed++;
  }
  const left = (await raw.patientProfile.findMany({ where: { nationalId: { not: null } }, select: { nationalId: true } }))
    .filter((r) => keyIdOf(r.nationalId!) !== current).length;
  log(`national IDs: ${rows.length} total, ${changed} re-encrypted with key "${current}", ${left} left on old keys`);
  return { total: rows.length, changed, left };
}

if (process.argv[1]?.endsWith("rotate-field-key.ts")) {
  const raw = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? "file:./prisma/dev.db" }) });
  rotateFieldKey(raw).then(() => raw.$disconnect()).catch((e) => { console.error(e); process.exit(1); });
}
