// Seeds the labs demo: two labs with price lists and home-visit rules, lab staff, and one doctor's
// order waiting for Ahmed to choose a lab. Run after the main seed:  npx tsx prisma/seed-labs.ts
// All demo accounts use the password Demo@1234.
import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { fieldEncryption } from "../src/lib/field-crypto";
import { hashPassword } from "../src/server/password";

const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? "file:./prisma/dev.db" }) }).$extends(fieldEncryption); // T-131
const PASSWORD = hashPassword("Demo@1234");

// [code, loinc, name, nameAr, sample, fastingHours, price EGP, turnaround h, home?, unit, refLow, refHigh]
type Row = [string, string | null, string, string, string, number | null, number, number, boolean, string | null, number | null, number | null];
const CATALOG: Row[] = [
  ["FBS", "1558-6", "Fasting blood glucose", "سكر صائم", "blood", 8, 60, 6, true, "mg/dL", 70, 100],
  ["RBS", "2345-7", "Random blood glucose", "سكر عشوائي", "blood", null, 50, 6, true, "mg/dL", 70, 140],
  ["A1C", "4548-4", "HbA1c", "السكر التراكمي", "blood", null, 220, 24, true, "%", 4, 5.7],
  ["HB", "718-7", "Hemoglobin", "الهيموجلوبين", "blood", null, 80, 12, true, "g/dL", 12, 16],
  ["WBC", "6690-2", "WBC count", "كرات الدم البيضاء", "blood", null, 80, 12, true, "10^3/uL", 4, 11],
  ["PLT", "777-3", "Platelets", "الصفائح الدموية", "blood", null, 80, 12, true, "10^3/uL", 150, 450],
  ["CREAT", "2160-0", "Creatinine", "الكرياتينين", "blood", null, 90, 12, true, "mg/dL", 0.6, 1.3],
  ["UREA", "3091-6", "Urea", "اليوريا", "blood", null, 80, 12, true, "mg/dL", 15, 45],
  ["ALT", "1742-6", "ALT (SGPT)", "إنزيم الكبد ALT", "blood", null, 90, 12, true, "U/L", 7, 56],
  ["AST", "1920-8", "AST (SGOT)", "إنزيم الكبد AST", "blood", null, 90, 12, true, "U/L", 10, 40],
  ["TSH", "3016-3", "TSH", "هرمون الغدة الدرقية TSH", "blood", null, 250, 24, true, "mIU/L", 0.4, 4.0],
  ["CHOL", "2093-3", "Total cholesterol", "الكوليسترول الكلي", "blood", 12, 90, 12, true, "mg/dL", null, 200],
  ["LDL", "2089-1", "LDL cholesterol", "الكوليسترول الضار", "blood", 12, 110, 12, true, "mg/dL", null, 130],
  ["HDL", "2085-9", "HDL cholesterol", "الكوليسترول النافع", "blood", 12, 110, 12, true, "mg/dL", 40, null],
  ["TG", "2571-8", "Triglycerides", "الدهون الثلاثية", "blood", 12, 100, 12, true, "mg/dL", null, 150],
  ["NA", "2951-2", "Sodium", "الصوديوم", "blood", null, 90, 12, true, "mmol/L", 135, 145],
  ["K", "2823-3", "Potassium", "البوتاسيوم", "blood", null, 90, 12, true, "mmol/L", 3.5, 5.1],
  ["ESR", "4537-7", "ESR (Westergren)", "سرعة الترسيب", "blood", null, 60, 6, true, "mm/h", null, 20],
  ["VITD", "1989-3", "25-OH Vitamin D3", "فيتامين د", "blood", null, 450, 48, true, "ng/mL", 30, 100],
  ["URINE", null, "Urine analysis", "تحليل بول كامل", "urine", null, 50, 6, true, null, null, null],
  ["STOOL", null, "Stool analysis", "تحليل براز", "stool", null, 50, 6, false, null, null, null],
];

async function lab(name: string, nameAr: string, city: string, settings: { fee: number; areas: string[]; address: string; phone: string; visitsPerSlot: number }, priceFactor: number, skip: string[] = []) {
  let h = await db.hospital.findFirst({ where: { name } });
  if (!h) h = await db.hospital.create({ data: { name, nameAr, type: "lab", city, status: "active" } });
  await db.labSettings.upsert({
    where: { labId: h.id },
    update: {},
    create: {
      labId: h.id, homeVisits: true, homeVisitFeeEgp: settings.fee, areas: settings.areas, address: settings.address, phone: settings.phone,
      dayStart: "07:00", dayEnd: "13:00", slotMinutes: 60, visitsPerSlot: settings.visitsPerSlot, workDays: [0, 1, 2, 3, 4, 6],
    },
  });
  for (const [code, loinc, tname, tnameAr, sampleType, fastingHours, price, turnaroundHours, homeCollection, unit, refLow, refHigh] of CATALOG) {
    if (skip.includes(code)) continue;
    await db.labTest.upsert({
      where: { labId_code: { labId: h.id, code } },
      update: {},
      create: { labId: h.id, code, loinc, name: tname, nameAr: tnameAr, sampleType, fastingHours, priceEgp: Math.round(price * priceFactor), turnaroundHours, homeCollection, unit, refLow, refHigh },
    });
  }
  return h;
}

async function staff(email: string, name: string, labId: string, kind: "manager" | "technician" | "collector", phone: string) {
  if (await db.user.findUnique({ where: { email } })) return;
  await db.user.create({ data: { email, name, role: "lab", phone, passwordHash: PASSWORD, labStaff: { create: { labId, kind, phone } } } });
}

async function main() {
  const nile = await lab("Nile Lab (demo)", "معمل النيل (تجريبي)", "Beni Suef",
    { fee: 100, areas: ["Beni Suef City", "New Beni Suef", "El Wasta", "Nasser"], address: "Salah Salem St., Beni Suef (demo address)", phone: "0820000000", visitsPerSlot: 2 }, 1);
  const delta = await lab("Delta Diagnostics (demo)", "دلتا للتحاليل (تجريبي)", "Beni Suef",
    { fee: 75, areas: ["Beni Suef City", "Beni Suef East"], address: "Abdel Salam Aref St., Beni Suef (demo address)", phone: "0820000001", visitsPerSlot: 1 }, 1.15, ["VITD"]);

  await staff("lab.desk@nilelab.demo", "Nile Lab desk (Mona)", nile.id, "manager", "01000000011");
  await staff("lab.tech@nilelab.demo", "Nile Lab technician (Karim)", nile.id, "technician", "01000000012");
  await staff("collector@nilelab.demo", "Nile Lab collector (Hany)", nile.id, "collector", "01000000013");
  await staff("collector2@nilelab.demo", "Nile Lab collector (Sameh)", nile.id, "collector", "01000000014");
  await staff("lab.desk@delta.demo", "Delta desk (Rania)", delta.id, "manager", "01000000021");

  // Dr. Sarah ordered tests for Ahmed after his last visit; he still has to choose a lab.
  const ahmed = await db.user.findUnique({ where: { email: "ahmed.hassan@email.com" }, include: { patient: true } });
  const sarah = await db.user.findUnique({ where: { email: "dr.sarah@hospital.com" }, include: { doctor: true } });
  if (ahmed?.patient && sarah?.doctor && !(await db.labOrder.findFirst({ where: { patientId: ahmed.patient.id } }))) {
    await db.labOrder.create({
      data: {
        number: "LAB-DEMO-0001", patientId: ahmed.patient.id, doctorId: sarah.doctor.id, createdById: sarah.id,
        clinicalNotes: "Rising BP; check kidneys and lipids.",
        items: { create: [
          { requestedCode: "2160-0", requestedName: "Creatinine" },
          { requestedCode: "2089-1", requestedName: "LDL cholesterol" },
          { requestedCode: "4548-4", requestedName: "HbA1c" },
        ] },
        events: { create: { status: "requested", byUserId: sarah.id } },
      },
    });
  }
  console.log("labs demo seed done: 2 labs, 5 lab staff, 1 order waiting for Ahmed");
}

main().finally(() => db.$disconnect());
