import "server-only";
import { db } from "./db";
import { clinicLocalToUtc, clinicToday } from "@/lib/time";

const DOSE_TIMES: Record<number, string[]> = {
  1: ["09:00"],
  2: ["09:00", "21:00"],
  3: ["08:00", "14:00", "20:00"],
  4: ["08:00", "12:00", "16:00", "20:00"],
};

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Creates medication reminders for a prescription (one per dose, in clinic time, capped at 14 days
 * so a long course doesn't create hundreds of rows; the rest are generated when the patient opens the app).
 * Delivery today is in-app; SMS/WhatsApp can be plugged in where reminders are read (see docs).
 */
export async function createMedicationReminders(patientId: string, items: { id: string; medication: string; dosage: string; timesPerDay: number; durationDays: number; instructions: string | null }[]) {
  const start = addDays(clinicToday(), 0);
  const now = Date.now();
  const rows = [];
  for (const it of items) {
    const times = DOSE_TIMES[Math.min(Math.max(it.timesPerDay, 1), 4)];
    for (let d = 0; d < Math.min(it.durationDays, 14); d++) {
      for (const t of times) {
        const dueAt = clinicLocalToUtc(addDays(start, d), t);
        if (dueAt.getTime() < now) continue;
        rows.push({
          patientId, kind: "medication", sourceId: it.id, dueAt,
          title: `💊 ${it.medication}`,
          message: `${it.dosage}${it.instructions ? ` — ${it.instructions}` : ""}`,
        });
      }
    }
  }
  if (rows.length) await db.reminder.createMany({ data: rows });
  return rows.length;
}

export async function createFollowUpReminder(patientId: string, followUpId: string, dueDate: Date, instructions: string) {
  const dayBefore = new Date(dueDate.getTime() - 24 * 3600_000);
  await db.reminder.create({
    data: {
      patientId, kind: "follow_up", sourceId: followUpId,
      dueAt: dayBefore.getTime() > Date.now() ? dayBefore : dueDate,
      title: "📅 ميعاد متابعة",
      message: instructions,
    },
  });
}

export async function createAppointmentReminder(patientId: string, appointmentId: string, scheduledAt: Date, doctorName: string) {
  const dueAt = new Date(scheduledAt.getTime() - 24 * 3600_000);
  await db.reminder.create({
    data: {
      patientId, kind: "appointment", sourceId: appointmentId,
      dueAt: dueAt.getTime() > Date.now() ? dueAt : new Date(),
      title: "🩺 تذكير بالميعاد",
      message: `عندك كشف أونلاين مع ${doctorName}. املأ نموذج الشكوى قبل الميعاد.`,
    },
  });
}
