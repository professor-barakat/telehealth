// Seeds the migration demo: two tenants (a hospital + a radiology center) and the patients that are
// "already on the platform", so the sample import shows matched / review / new rows.
// Run after the main seed:  npx tsx prisma/seed-migration.ts
import { readFileSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { fieldEncryption } from "../src/lib/field-crypto";

const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? "file:./prisma/dev.db" }) }).$extends(fieldEncryption); // T-131

interface P { name: string; dob: string; male: boolean; nid: string; phone: string; mrn: string }
const scenario = JSON.parse(readFileSync(path.join(__dirname, "..", "sample-data", "migration", "seed-scenario.json"), "utf8")) as {
  same_nid: P[]; fuzzy: P; nid_conflict: P;
};

async function patient(name: string, p: P, opts: { nationalId?: string | null; phone?: string | null }) {
  const nid = opts.nationalId === undefined ? p.nid : opts.nationalId;
  const exists = nid ? await db.patientProfile.findUnique({ where: { nationalId: nid } }) : await db.user.findFirst({ where: { name } });
  if (exists) return;
  await db.user.create({
    data: {
      name, email: `seed-${randomBytes(4).toString("hex")}@demo.local`, passwordHash: "!seed", role: "patient", status: "active",
      phone: opts.phone === undefined ? p.phone : opts.phone,
      patient: { create: { dateOfBirth: new Date(p.dob + "T00:00:00Z"), gender: p.male ? "male" : "female", nationalId: nid, allergies: [], chronicConditions: [], currentMedications: [] } },
    },
  });
}

async function main() {
  const tenants = [
    { name: "Kasr Al Ainy Hospital", nameAr: "مستشفى قصر العيني", type: "hospital", city: "Cairo" },
    { name: "Nile Radiology Center (demo)", nameAr: "مركز النيل للأشعة (تجريبي)", type: "radiology_center", city: "Giza" },
  ];
  for (const t of tenants) {
    if (!(await db.hospital.findFirst({ where: { name: t.name } }))) await db.hospital.create({ data: t });
  }
  // registered on the platform already (e.g. booked a telehealth visit), same national ID
  for (const p of scenario.same_nid) await patient(p.name, p, {});
  // legacy platform record: no national ID, different mobile -> the import should ask a human
  await patient(scenario.fuzzy.name, scenario.fuzzy, { nationalId: null, phone: "01000000000" });
  // same national ID typed against a different person -> conflict that must be reviewed
  await patient("سعاد محمود إبراهيم الشربيني", scenario.nid_conflict, {});
  console.log("migration demo seed done:", await db.hospital.count(), "tenants,", await db.patientProfile.count(), "patients");
}

main().finally(() => db.$disconnect());
