import { db } from "@/server/db";
import { handle, ok, strArray } from "@/server/http";
import { requireDoctor } from "@/server/auth";
import { riskScore, ageFrom } from "@/server/clinical/risk";
import { predictNoShow } from "@/server/clinical/noshow";
import { clinicLocalToUtc, clinicToday, CLINIC_TZ } from "@/lib/time";

// Upcoming appointments (today + next 7 days) with a risk score (sort order) and no-show prediction.
export const GET = handle(async () => {
  const user = await requireDoctor();
  const from = clinicLocalToUtc(clinicToday(), "00:00");
  const to = new Date(from.getTime() + 8 * 86400_000);
  const apts = await db.appointment.findMany({
    where: { doctorId: user.doctorId, scheduledAt: { gte: from, lt: to }, status: { in: ["scheduled", "confirmed", "in-progress"] } },
    orderBy: { scheduledAt: "asc" },
    include: {
      patient: {
        include: {
          user: { select: { name: true } },
          observations: { where: { takenAt: { gte: new Date(Date.now() - 60 * 86400_000) } } },
          appointments: { select: { status: true, scheduledAt: true } },
        },
      },
      triage: true,
      intake: { select: { id: true } },
    },
  });
  // "Queue day" = the first clinic day that has appointments (today during clinic hours).
  const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: CLINIC_TZ }).format(d);
  const todayKey = apts.length ? dayKey(apts[0].scheduledAt) : clinicToday();
  const rows = apts.map((a) => {
    const p = a.patient;
    const age = ageFrom(p.dateOfBirth);
    const risk = riskScore({
      urgency: a.triage?.urgency, redFlags: strArray(a.triage?.redFlags ?? []), ageYears: age,
      chronicConditions: strArray(p.chronicConditions), observations: p.observations,
    });
    const past = p.appointments.filter((x) => x.scheduledAt < new Date());
    const hourLocal = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: CLINIC_TZ }).format(a.scheduledAt));
    const noShow = predictNoShow({
      leadTimeDays: (a.scheduledAt.getTime() - a.createdAt.getTime()) / 86400_000,
      previousNoShows: past.filter((x) => x.status === "no-show").length,
      previousCompleted: past.filter((x) => x.status === "completed").length,
      isFirstVisit: a.type === "initial" && past.filter((x) => x.status === "completed").length === 0,
      hourLocal, hasIntake: a.intake.length > 0, ageYears: age,
    });
    return {
      id: a.id, scheduledAt: a.scheduledAt, status: a.status, checkedInAt: a.checkedInAt, type: a.type, reason: a.reason,
      isToday: dayKey(a.scheduledAt) === todayKey,
      queueDay: todayKey,
      patientId: p.id, patientName: p.user.name, age, gender: p.gender,
      allergies: strArray(p.allergies), hasIntake: a.intake.length > 0,
      triage: a.triage ? { urgency: a.triage.urgency, specialty: a.triage.suggestedSpecialty, redFlags: strArray(a.triage.redFlags) } : null,
      risk, noShow,
    };
  });
  // Today's queue: highest risk first, then time. Later days: by time.
  rows.sort((x, y) => (x.isToday === y.isToday ? (x.isToday ? y.risk.score - x.risk.score || +x.scheduledAt - +y.scheduledAt : +x.scheduledAt - +y.scheduledAt) : x.isToday ? -1 : 1));
  return ok(rows);
});
