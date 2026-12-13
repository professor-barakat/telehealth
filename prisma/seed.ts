/* Demo data. Run: npm run db:seed   (all demo accounts use the password Demo@1234) */
import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { fieldEncryption } from "../src/lib/field-crypto";
import { hashPassword } from "../src/server/password";
import { clinicLocalToUtc, clinicToday, dayOfWeek } from "../src/lib/time";
import { newRxNumber, signRx } from "../src/lib/erx-sign";

const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? "file:./prisma/dev.db" }) }).$extends(fieldEncryption); // T-131
const PASSWORD = hashPassword("Demo@1234");

function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** next date (from today, inclusive if allowToday) that falls on one of the given weekdays */
function nextOn(days: number[], offset = 0, allowToday = true) {
  const today = clinicToday();
  for (let i = allowToday ? 0 : 1; i < 21; i++) {
    const d = addDays(today, i + offset);
    if (days.includes(dayOfWeek(d))) return d;
  }
  return today;
}

async function reset() {
  // children first
  // labs module tables (see prisma/seed-labs.ts)
  await db.consentRecord.deleteMany(); await db.loginOtp.deleteMany(); await db.waitlistEntry.deleteMany(); await db.timeOff.deleteMany();
  await db.patientMerge.deleteMany(); await db.mpiNotDuplicate.deleteMany(); await db.staffAssignment.deleteMany();
  await db.labOrderEvent.deleteMany(); await db.labOrderItem.deleteMany(); await db.labOrder.deleteMany();
  await db.labTest.deleteMany(); await db.labSettings.deleteMany(); await db.labStaff.deleteMany();
  // migration module tables (see prisma/seed-migration.ts)
  await db.quarantineItem.deleteMany(); await db.patientIdentifier.deleteMany(); await db.codeMapping.deleteMany(); await db.importBatch.deleteMany();
  await db.chatMessage.deleteMany(); await db.reminder.deleteMany(); await db.aIOutput.deleteMany();
  await db.transcriptSegment.deleteMany(); await db.consultation.deleteMany(); await db.soapNote.deleteMany();
  await db.prescriptionItem.deleteMany(); await db.prescription.deleteMany(); await db.followUp.deleteMany();
  await db.intakeForm.deleteMany(); await db.appointment.deleteMany(); await db.triage.deleteMany();
  await db.observation.deleteMany(); await db.imagingStudy.deleteMany(); await db.document.deleteMany();
  await db.availability.deleteMany(); await db.notification.deleteMany(); await db.auditLog.deleteMany();
  await db.patientProfile.deleteMany(); await db.doctorProfile.deleteMany(); await db.user.deleteMany(); await db.department.deleteMany(); await db.hospital.deleteMany();
}

async function main() {
  await reset();
  const today = clinicToday();
  const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

  const depts = Object.fromEntries(
    await Promise.all(
      [
        ["Internal Medicine", "الباطنة", "General internal medicine and diagnostics"],
        ["Cardiology", "القلب", "Heart and cardiovascular system"],
        ["Orthopedics", "العظام", "Bones, joints, and musculoskeletal system"],
        ["Dermatology", "الجلدية", "Skin conditions"],
        ["Pediatrics", "الأطفال", "Child and adolescent medicine"],
      ].map(async ([name, nameAr, description]) => [name, await db.department.create({ data: { name, nameAr, description } })])
    )
  );

  await db.user.create({ data: { email: "admin@hospital.com", name: "Mohamed Rashed", role: "admin", passwordHash: PASSWORD } });

  const mkDoctor = async (email: string, name: string, specialty: string, license: string, years: number, rating: number, fee: number, windows: [number, string, string, number][]) =>
    db.doctorProfile.create({
      data: {
        specialty, licenseNumber: license, yearsOfExperience: years, rating, consultationFee: fee, department: { connect: { id: depts[specialty].id } },
        bio: `${specialty} consultant with ${years} years of experience.`,
        user: { create: { email, name, role: "doctor", passwordHash: PASSWORD, phone: "+20-10-0000000" } },
        availability: { create: windows.map(([dayOfWeek, startTime, endTime, slotMinutes]) => ({ dayOfWeek, startTime, endTime, slotMinutes })) },
      },
    });
  // Dr. Sarah works every day so the demo always has slots today.
  const sarah = await mkDoctor("dr.sarah@hospital.com", "Dr. Sarah El-Masry", "Internal Medicine", "EG-MED-2015-4321", 11, 4.8, 300, ALL_DAYS.map((d) => [d, "09:00", "21:00", 30]));
  const karim = await mkDoctor("dr.karim@hospital.com", "Dr. Karim Nabil", "Cardiology", "EG-MED-2010-1111", 16, 4.9, 450, [[1, "10:00", "16:00", 45], [3, "10:00", "16:00", 45], [6, "12:00", "18:00", 45]]);
  await mkDoctor("dr.layla@hospital.com", "Dr. Layla Farouk", "Dermatology", "EG-MED-2018-2222", 7, 4.7, 250, [[0, "11:00", "17:00", 20], [1, "11:00", "17:00", 20], [4, "11:00", "17:00", 20]]);
  await mkDoctor("dr.hossam@hospital.com", "Dr. Hossam Adel", "Pediatrics", "EG-MED-2012-3333", 13, 4.8, 300, [[0, "08:00", "13:00", 30], [3, "08:00", "13:00", 30], [5, "10:00", "14:00", 30]]);
  await mkDoctor("dr.tarek@hospital.com", "Dr. Tarek Samir", "Orthopedics", "EG-MED-2014-4444", 12, 4.6, 350, [[2, "09:00", "15:00", 30], [4, "09:00", "15:00", 30]]);

  // T-104: a nurse and a receptionist who work for Dr. Sarah and Dr. Karim
  for (const [email, name, role] of [["nurse.nadia@hospital.com", "Nadia Fawzy", "nurse"], ["reception@hospital.com", "Yasmin Adel", "receptionist"]] as const) {
    const u = await db.user.create({ data: { email, name, role, passwordHash: PASSWORD, phone: "+20-10-0000000" } });
    await db.staffAssignment.createMany({ data: [sarah.id, karim.id].map((doctorId) => ({ staffUserId: u.id, doctorId })) });
  }

  const mkPatient = async (email: string, name: string, dob: string, gender: string, extra: Record<string, unknown>) =>
    db.patientProfile.create({
      data: {
        dateOfBirth: new Date(dob), gender,
        allergies: [], chronicConditions: [], currentMedications: [],
        ...extra,
        user: { create: { email, name, role: "patient", passwordHash: PASSWORD, phone: "+20-11-0000000" } },
      },
    });
  const ahmed = await mkPatient("ahmed.hassan@email.com", "Ahmed Hassan", "1990-05-15", "male", {
    bloodType: "A+", allergies: ["Penicillin"], chronicConditions: ["Hypertension"], currentMedications: ["Amlodipine 5mg"],
    nationalId: "29005151234567", mrn: "CUH-2026-0001", consentTranscription: true,
  });
  const fatma = await mkPatient("fatma.ali@email.com", "Fatma Ali", "1985-11-20", "female", { bloodType: "O+", nationalId: "28511201234567", mrn: "CUH-2026-0002", currentMedications: ["Warfarin 5mg"], chronicConditions: ["Atrial fibrillation"] });
  const omar = await mkPatient("omar.khaled@email.com", "Omar Khaled", "1952-03-08", "male", { bloodType: "B+", allergies: ["Aspirin", "Sulfa"], chronicConditions: ["Type 2 diabetes", "CKD stage 2"], currentMedications: ["Metformin 1000mg"], nationalId: "25203081234567", mrn: "CUH-2026-0003" });
  const mona = await mkPatient("mona.ibrahim@email.com", "Mona Ibrahim", "1995-07-25", "female", { bloodType: "AB-" });
  // T-090 demo: Mona signed up a second time with another email, so the duplicate review has a pair to show
  await mkPatient("mona.ebrahim95@email.com", "Mona Ebraheem", "1995-07-25", "female", { allergies: ["Latex"] });

  // ── Observations: Ahmed's BP is trending up (shows deterioration alert); Omar's glucose high
  const obs: { patientId: string; code: string; label: string; unit: string; values: number[]; source: string; verified: boolean }[] = [
    { patientId: ahmed.id, code: "bp_systolic", label: "Systolic BP", unit: "mmHg", values: [132, 138, 145, 152, 158], source: "patient", verified: false },
    { patientId: ahmed.id, code: "bp_diastolic", label: "Diastolic BP", unit: "mmHg", values: [84, 86, 90, 94, 97], source: "patient", verified: false },
    { patientId: ahmed.id, code: "heart_rate", label: "Heart rate", unit: "bpm", values: [76, 78, 80, 79, 82], source: "patient", verified: false },
    { patientId: ahmed.id, code: "ldl", label: "LDL", unit: "mg/dL", values: [140], source: "platform", verified: true },
    { patientId: omar.id, code: "glucose", label: "Blood glucose", unit: "mg/dL", values: [180, 210, 245, 290], source: "patient", verified: false },
    { patientId: omar.id, code: "hba1c", label: "HbA1c", unit: "%", values: [7.2, 7.8, 8.6], source: "platform", verified: true },
    { patientId: omar.id, code: "creatinine", label: "Creatinine", unit: "mg/dL", values: [1.1, 1.3, 1.4], source: "external", verified: false },
    { patientId: fatma.id, code: "heart_rate", label: "Heart rate", unit: "bpm", values: [88, 96, 104], source: "patient", verified: false },
  ];
  for (const o of obs) {
    const n = o.values.length;
    await db.observation.createMany({
      data: o.values.map((value, i) => ({
        patientId: o.patientId, code: o.code, label: o.label, unit: o.unit, value, source: o.source, verified: o.verified,
        takenAt: new Date(Date.now() - (n - 1 - i) * 7 * 86400_000 - 3600_000),
      })),
    });
  }

  // ── Past visit (signed) for Ahmed with prescription + follow-up → feeds history & chatbot
  const pastDate = addDays(today, -10);
  const past = await db.appointment.create({
    data: {
      patientId: ahmed.id, doctorId: sarah.id, scheduledAt: clinicLocalToUtc(pastDate, "10:00"), duration: 30, status: "completed", type: "initial",
      reason: "Morning headaches", createdAt: new Date(Date.now() - 14 * 86400_000),
    },
  });
  await db.intakeForm.create({ data: { appointmentId: past.id, patientId: ahmed.id, rawText: "عندي صداع الصبح بقاله أسبوعين ودوخة لما بقوم، وقست الضغط في البيت لقيته 150 على 95", structuredComplaint: "Chief complaint: morning headaches x2 weeks\nAssociated: orthostatic dizziness\nHome BP ~150/95", confirmedByPatient: true } });
  await db.consultation.create({ data: { appointmentId: past.id, status: "completed", transcriptionConsent: true, consentAt: new Date(), startedAt: clinicLocalToUtc(pastDate, "10:00"), endedAt: clinicLocalToUtc(pastDate, "10:25") } });
  const signedSummary = {
    summaryAr: "اتكلمنا عن الصداع اللي بيجيلك الصبح والدوخة. ضغطك في البيت كان عالي شوية (حوالي 150 على 95)، وده ممكن يكون سبب الصداع. الدكتورة زودت جرعة دوا الضغط وطلبت منك تقيس الضغط كل يوم وتسجله في التطبيق.",
    medicationsAr: ["أملوديبين 10 مجم — قرص واحد الصبح كل يوم لمدة 30 يوم"],
    warningSignsAr: ["لو الصداع بقى شديد ومفاجئ، أو حسيت بتنميل أو زغللة أو ألم في الصدر، روح أقرب طوارئ فورًا."],
    followUpAr: "ميعاد المتابعة بعد أسبوعين ومعاك قراءات الضغط.",
    confidence: 0.9,
  };
  await db.soapNote.create({
    data: {
      appointmentId: past.id, status: "signed", signedBy: sarah.userId, signedAt: clinicLocalToUtc(pastDate, "10:40"), version: 1,
      subjective: "2-week history of morning headaches with orthostatic dizziness. Home BP readings ~150/95. Known hypertensive on amlodipine 5 mg. Penicillin allergy.",
      objective: "Video exam: alert, oriented, no focal deficit reported. Home BP log reviewed: 145–152/90–95.",
      assessment: "Suboptimally controlled hypertension, likely cause of morning headaches. No red flags.",
      plan: "Increase amlodipine to 10 mg once daily. Daily home BP log in the app. Low-salt diet. Follow-up in 2 weeks with readings. ER if sudden severe headache, chest pain or neurological symptoms.",
      icd10: [{ code: "I10", description: "Essential (primary) hypertension", confidence: 0.9, accepted: true }, { code: "R51.9", description: "Headache, unspecified", confidence: 0.7, accepted: true }],
      patientSummaryAr: JSON.stringify(signedSummary),
    },
  });
  const rx = await db.prescription.create({
    data: {
      patientId: ahmed.id, doctorId: sarah.id, appointmentId: past.id, notes: "Take in the morning.", safetyAlerts: [],
      createdAt: clinicLocalToUtc(pastDate, "10:45"),
      items: { create: [{ medication: "Amlodipine", dosage: "10 mg", frequency: "Once daily in the morning", timesPerDay: 1, durationDays: 30, instructions: "After breakfast" }] },
    },
    include: { items: true },
  });
  const fuDate = addDays(today, 4);
  const fu = await db.followUp.create({ data: { appointmentId: past.id, patientId: ahmed.id, doctorId: sarah.id, instructions: "Follow-up with 2 weeks of home BP readings.", dueDate: new Date(`${fuDate}T08:00:00Z`), status: "scheduled" } });
  for (let d = 0; d < 5; d++) {
    await db.reminder.create({ data: { patientId: ahmed.id, kind: "medication", sourceId: rx.items[0].id, title: "💊 Amlodipine", message: "10 mg — After breakfast", dueAt: clinicLocalToUtc(addDays(today, d), "09:00") } });
  }
  await db.reminder.create({ data: { patientId: ahmed.id, kind: "follow_up", sourceId: fu.id, title: "📅 ميعاد متابعة", message: fu.instructions, dueAt: clinicLocalToUtc(addDays(fuDate, -1), "18:00") } });

  // ── Today's queue for Dr. Sarah (different risk levels) + a future one
  // Start of the queue: next half-hour at least 1h from now in clinic time (or tomorrow 09:00 if too late).
  const nowLocal = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
  const [nh, nm] = nowLocal.split(":").map(Number);
  let startMin = Math.ceil((nh * 60 + nm + 60) / 30) * 30;
  let queueDay = today;
  if (startMin < 9 * 60) startMin = 9 * 60;
  if (startMin > 19 * 60) { startMin = 9 * 60; queueDay = addDays(today, 1); }
  const later = (i: number) => {
    const m = startMin + i * 30;
    return clinicLocalToUtc(queueDay, `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  };
  const mkApt = (patientId: string, doctorId: string, scheduledAt: Date, extra: Record<string, unknown> = {}) =>
    db.appointment.create({ data: { patientId, doctorId, scheduledAt, duration: 30, status: "confirmed", type: "follow-up", slotKey: `${doctorId}|${scheduledAt.toISOString()}`, ...extra } });

  const omarTriage = await db.triage.create({ data: { patientId: omar.id, inputText: "السكر عالي جدا الأيام دي ومش بشوف كويس وتعبان", suggestedSpecialty: "Internal Medicine", urgency: "urgent", redFlags: ["Very high glucose with visual symptoms"], advice: "يفضل تتكشف النهارده أو بكرة." } });
  const aOmar = await mkApt(omar.id, sarah.id, later(0), { triageId: omarTriage.id, reason: "High sugar readings", type: "initial", createdAt: new Date(Date.now() - 86400_000) });
  await db.intakeForm.create({ data: { appointmentId: aOmar.id, patientId: omar.id, rawText: "السكر عالي جدا الأيام دي ومش بشوف كويس وتعبان", confirmedByPatient: true } });
  const aAhmed = await mkApt(ahmed.id, sarah.id, later(1), { reason: "BP follow-up", createdAt: new Date(Date.now() - 3 * 86400_000) });
  await db.intakeForm.create({ data: { appointmentId: aAhmed.id, patientId: ahmed.id, rawText: "الضغط لسه عالي حتى بعد ما الجرعة زادت والصداع رجع", confirmedByPatient: true } });
  await mkApt(mona.id, sarah.id, later(2), { reason: "General check-up", type: "initial", status: "scheduled", createdAt: new Date(Date.now() - 20 * 86400_000) });
  await mkApt(fatma.id, karim.id, clinicLocalToUtc(nextOn([1, 3, 6], 0, false), "10:00"), { reason: "Palpitations", type: "initial" });
  // Fatma also sees Dr. Sarah (so Sarah can open her record & see the warfarin interaction demo)
  await mkApt(fatma.id, sarah.id, clinicLocalToUtc(addDays(today, 2), "11:00"), { reason: "Knee pain, wants painkiller", status: "scheduled", createdAt: new Date(Date.now() - 2 * 86400_000) });
  // a past no-show for Mona (feeds no-show prediction)
  await db.appointment.create({ data: { patientId: mona.id, doctorId: sarah.id, scheduledAt: clinicLocalToUtc(addDays(today, -30), "09:00"), duration: 30, status: "no-show", type: "initial" } });

  // ── Imaging + document metadata for Fatma (external referral)
  await db.imagingStudy.create({ data: { patientId: fatma.id, modality: "CR", description: "Chest X-ray PA", bodyPart: "Chest", studyDate: new Date(Date.now() - 50 * 86400_000), status: "reported", sourceSystem: "Alfa Scan (external)", reportText: "Mild cardiomegaly. No consolidation." } });

  await db.notification.createMany({
    data: [
      { userId: ahmed.userId, title: "ملخص زيارتك جاهز", message: "الدكتورة سارة وقّعت ملاحظات الزيارة.", type: "result" },
      { userId: sarah.userId, title: "Urgent triage", message: "Omar Khaled was triaged as URGENT (very high glucose).", type: "alert" },
    ],
  });
  // T-055: seeded prescriptions are signed like real ones.
  for (const rx of await db.prescription.findMany({ where: { signature: null }, include: { items: { orderBy: { id: "asc" } } } })) {
    const number = newRxNumber(rx.createdAt);
    const signature = signRx({ number, patientId: rx.patientId, doctorId: rx.doctorId, issuedAt: rx.createdAt.toISOString(), items: rx.items });
    await db.prescription.update({ where: { id: rx.id }, data: { number, signature, signedAt: rx.createdAt } });
  }
  // T-079: a consent record for every seeded patient, matching their profile.
  for (const p of await db.patientProfile.findMany()) {
    await db.consentRecord.createMany({
      data: [
        { patientId: p.id, type: "telehealth", granted: p.consentTelehealth, policyVersion: "2026-12-v1", source: "registration" },
        { patientId: p.id, type: "transcription", granted: p.consentTranscription, policyVersion: "2026-12-v1", source: "registration" },
        { patientId: p.id, type: "ai_processing", granted: p.consentAiProcessing, policyVersion: "2026-12-v1", source: "registration" },
      ],
    });
  }
  console.log("Seeded. Log in with any demo account, password: Demo@1234");
}

main().finally(() => db.$disconnect());
