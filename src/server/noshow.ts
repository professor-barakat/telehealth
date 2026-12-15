import "server-only";
// T-067: put the no-show score to work. A likely no-show gets an extra "please confirm" reminder a
// few hours before the visit, and a doctor sees how many no-shows to expect on a fully booked day,
// with a suggestion for how many extra patients could be squeezed in. The doctor decides; nothing
// is booked automatically.
import { db } from "./db";
import { ApiError } from "./http";
import { getSlots } from "./scheduling";
import { ageFrom } from "./clinical/risk";
import { predictNoShow } from "./clinical/noshow";
import { clinicLocalToUtc, CLINIC_TZ } from "@/lib/time";

type AptForScore = {
  scheduledAt: Date; createdAt: Date; type: string;
  intake: unknown[];
  patient: { dateOfBirth: Date; appointments: { status: string; scheduledAt: Date }[] };
};

/** Builds the model's input from an appointment and the patient's history, as of `now`. */
export function scoreAppointment(a: AptForScore, now = new Date()) {
  const past = a.patient.appointments.filter((x) => x.scheduledAt < now);
  const completed = past.filter((x) => x.status === "completed").length;
  const hourLocal = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: CLINIC_TZ }).format(a.scheduledAt));
  return predictNoShow({
    leadTimeDays: (a.scheduledAt.getTime() - a.createdAt.getTime()) / 86400_000,
    previousNoShows: past.filter((x) => x.status === "no-show").length,
    previousCompleted: completed,
    isFirstVisit: a.type === "initial" && completed === 0,
    hourLocal, hasIntake: a.intake.length > 0, ageYears: ageFrom(a.patient.dateOfBirth),
  });
}

const scoreInclude = {
  intake: { select: { id: true } },
  patient: { select: { dateOfBirth: true, appointments: { select: { status: true, scheduledAt: true } } } },
} as const;

export const CONFIRM_TITLE = "✅ أكد حضورك";
export const NUDGE_HOURS_BEFORE = 3;

/** Adds one extra reminder for a likely no-show. Returns true when one was added. */
export async function addNoShowNudge(appointmentId: string, now = new Date()): Promise<boolean> {
  const a = await db.appointment.findUnique({ where: { id: appointmentId }, include: { ...scoreInclude, doctor: { include: { user: { select: { name: true } } } } } });
  if (!a || !["scheduled", "confirmed"].includes(a.status)) return false;
  if (scoreAppointment(a, now).level !== "high") return false;
  const dueAt = new Date(a.scheduledAt.getTime() - NUDGE_HOURS_BEFORE * 3600_000);
  if (dueAt.getTime() <= now.getTime()) return false;
  const exists = await db.reminder.findFirst({ where: { sourceId: a.id, kind: "appointment", title: CONFIRM_TITLE } });
  if (exists) return false;
  await db.reminder.create({
    data: {
      patientId: a.patientId, kind: "appointment", sourceId: a.id, dueAt, title: CONFIRM_TITLE,
      message: `ميعادك مع ${a.doctor.user.name} كمان ${NUDGE_HOURS_BEFORE} ساعات. لو مش هتقدر تحضر، غير الميعاد أو ألغيه عشان حد تاني ياخده.`,
    },
  });
  return true;
}

/** How many no-shows to expect on a doctor's day, and whether adding patients makes sense. */
export async function overbookingHint(doctorId: string, date: string, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ApiError(400, "date must be YYYY-MM-DD");
  const from = clinicLocalToUtc(date, "00:00");
  const to = new Date(from.getTime() + 86400_000);
  const apts = await db.appointment.findMany({
    where: { doctorId, scheduledAt: { gte: from, lt: to }, status: { in: ["scheduled", "confirmed"] } },
    include: scoreInclude, orderBy: { scheduledAt: "asc" },
  });
  const scored = apts.map((a) => ({ id: a.id, scheduledAt: a.scheduledAt, ...scoreAppointment(a, now) }));
  const expected = scored.reduce((s, x) => s + x.probability, 0);
  const { slots } = await getSlots(doctorId, date);
  const freeSlots = slots.filter((s) => s.available).length;
  // Only suggest extra bookings when the day is full; with free slots there is nothing to squeeze in.
  const suggestExtra = freeSlots > 0 ? 0 : Math.floor(expected);
  return {
    date, booked: apts.length, freeSlots,
    expectedNoShows: Math.round(expected * 10) / 10,
    suggestExtra,
    likelyNoShows: scored.filter((x) => x.level === "high").map((x) => ({ id: x.id, scheduledAt: x.scheduledAt, probability: x.probability })),
  };
}
