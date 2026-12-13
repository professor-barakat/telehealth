import "server-only";
import { db } from "./db";
import { ApiError } from "./http";
import { clinicLocalToUtc, dayOfWeek, addMinutes, clinicToday, utcToClinicLocal } from "@/lib/time";
import { notify } from "./audit";

export interface Slot { time: string; startsAt: string; available: boolean }

/** Slots for a doctor on a clinic-local date, from their weekly availability minus booked ones. */
export async function getSlots(doctorId: string, date: string): Promise<{ slots: Slot[]; slotMinutes: number | null }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ApiError(400, "Invalid date");
  const windows = await db.availability.findMany({ where: { doctorId, dayOfWeek: dayOfWeek(date) } });
  if (!windows.length) return { slots: [], slotMinutes: null };

  const dayStart = clinicLocalToUtc(date, "00:00");
  const dayEnd = new Date(dayStart.getTime() + 24 * 3600_000);
  const booked = await db.appointment.findMany({
    where: { doctorId, scheduledAt: { gte: dayStart, lt: dayEnd }, status: { notIn: ["cancelled"] } },
    select: { scheduledAt: true },
  });
  const taken = new Set(booked.map((b) => b.scheduledAt.getTime()));
  // T-039: leave and blocked hours remove every slot that overlaps them.
  const off = await db.timeOff.findMany({ where: { doctorId, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } } });
  const now = Date.now();

  const slots: Slot[] = [];
  for (const w of windows) {
    for (let t = w.startTime; t < w.endTime && addMinutes(t, w.slotMinutes) <= w.endTime; t = addMinutes(t, w.slotMinutes)) {
      const startsAt = clinicLocalToUtc(date, t);
      const endsAt = startsAt.getTime() + w.slotMinutes * 60_000;
      if (off.some((o) => o.startsAt.getTime() < endsAt && o.endsAt.getTime() > startsAt.getTime())) continue;
      slots.push({ time: t, startsAt: startsAt.toISOString(), available: !taken.has(startsAt.getTime()) && startsAt.getTime() > now + 15 * 60_000 });
    }
  }
  slots.sort((a, b) => a.time.localeCompare(b.time));
  return { slots, slotMinutes: windows[0].slotMinutes };
}

export const EMERGENCY_BOOKING_BLOCK_AR = "الأعراض اللي كتبتها محتاجة طوارئ مش كشف أونلاين. روح أقرب طوارئ أو اتصل بالإسعاف 123.";

export async function bookAppointment(input: {
  patientId: string;
  doctorId: string;
  date: string;
  time: string;
  type: "initial" | "follow-up";
  reason?: string;
  triageId?: string;
}) {
  if (input.date < clinicToday()) throw new ApiError(400, "Cannot book a date in the past");
  // T-034: a triage that found an emergency in the last 24 hours blocks online booking.
  if (input.triageId) {
    const t = await db.triage.findUnique({ where: { id: input.triageId } });
    if (!t || t.patientId !== input.patientId) throw new ApiError(400, "Unknown triage");
    if (t.urgency === "emergency" && Date.now() - t.createdAt.getTime() < 24 * 3600_000) {
      throw new ApiError(409, EMERGENCY_BOOKING_BLOCK_AR);
    }
  }
  const { slots, slotMinutes } = await getSlots(input.doctorId, input.date);
  const slot = slots.find((s) => s.time === input.time);
  if (!slot) throw new ApiError(400, "The doctor is not available at this time");
  if (!slot.available) throw new ApiError(409, "This slot was just taken — please pick another");

  // The patient cannot hold two overlapping active appointments.
  const startsAt = new Date(slot.startsAt);
  const clash = await db.appointment.findFirst({
    where: {
      patientId: input.patientId,
      status: { notIn: ["cancelled", "completed", "no-show"] },
      scheduledAt: { gt: new Date(startsAt.getTime() - 60 * 60_000), lt: new Date(startsAt.getTime() + 60 * 60_000) },
    },
  });
  if (clash) throw new ApiError(409, "You already have an appointment around this time");

  try {
    return await db.appointment.create({
      data: {
        patientId: input.patientId,
        doctorId: input.doctorId,
        scheduledAt: startsAt,
        duration: slotMinutes ?? 30,
        type: input.type,
        reason: input.reason,
        triageId: input.triageId,
        // Unique key = DB-level guarantee against double booking when two requests race.
        slotKey: `${input.doctorId}|${startsAt.toISOString()}`,
      },
      include: { doctor: { include: { user: { select: { name: true } } } } },
    });
  } catch (e) {
    if (typeof e === "object" && e && "code" in e && (e as { code: string }).code === "P2002") {
      throw new ApiError(409, "This slot was just taken — please pick another");
    }
    throw e;
  }
}

/**
 * T-039: move an appointment to another free slot with the same doctor. The new slot is taken
 * first (the unique slotKey stops a race), then the old one is freed and offered to the waitlist.
 */
export async function rescheduleAppointment(appointmentId: string, date: string, time: string) {
  const apt = await db.appointment.findUnique({ where: { id: appointmentId } });
  if (!apt) throw new ApiError(404, "Not found");
  if (!["scheduled", "confirmed"].includes(apt.status)) throw new ApiError(409, `Appointment is ${apt.status}`);
  if (date < clinicToday()) throw new ApiError(400, "Cannot book a date in the past");
  const { slots } = await getSlots(apt.doctorId, date);
  const slot = slots.find((s) => s.time === time);
  if (!slot) throw new ApiError(400, "The doctor is not available at this time");
  if (!slot.available) throw new ApiError(409, "This slot was just taken — please pick another");
  const startsAt = new Date(slot.startsAt);
  const old = apt.scheduledAt;
  try {
    const updated = await db.appointment.update({
      where: { id: apt.id },
      data: { scheduledAt: startsAt, slotKey: `${apt.doctorId}|${startsAt.toISOString()}`, status: "scheduled" },
    });
    await db.reminder.deleteMany({ where: { sourceId: apt.id, kind: "appointment", done: false } });
    await fillFreedSlot(apt.doctorId, old);
    return updated;
  } catch (e) {
    if (typeof e === "object" && e && "code" in e && (e as { code: string }).code === "P2002") throw new ApiError(409, "This slot was just taken — please pick another");
    throw e;
  }
}

/** T-040: join the waitlist for a doctor or a specialty between two dates. */
export async function joinWaitlist(input: { patientId: string; doctorId?: string; specialty?: string; fromDate: string; toDate: string; autoBook: boolean; reason?: string }) {
  if (!input.doctorId && !input.specialty) throw new ApiError(400, "Pick a doctor or a specialty");
  if (input.toDate < input.fromDate) throw new ApiError(400, "The end date is before the start date");
  if (input.fromDate < clinicToday()) throw new ApiError(400, "Cannot wait for a date in the past");
  const open = await db.waitlistEntry.count({ where: { patientId: input.patientId, status: "waiting" } });
  if (open >= 3) throw new ApiError(409, "You can wait for at most 3 things at once");
  return db.waitlistEntry.create({ data: { ...input, doctorId: input.doctorId ?? null, specialty: input.doctorId ? null : input.specialty } });
}

/**
 * T-040: a slot just became free (cancellation, reschedule). The oldest matching waitlist entry
 * gets it: booked straight in when the patient chose that, otherwise told about it. Returns what
 * happened, for the audit log and tests.
 */
export async function fillFreedSlot(doctorId: string, scheduledAt: Date): Promise<{ entryId: string; action: "booked" | "offered" } | null> {
  if (scheduledAt.getTime() < Date.now() + 2 * 3600_000) return null; // too close to be useful
  const { date, time } = utcToClinicLocal(scheduledAt);
  await db.waitlistEntry.updateMany({ where: { status: "waiting", toDate: { lt: clinicToday() } }, data: { status: "expired", resolvedAt: new Date() } });
  const doctor = await db.doctorProfile.findUnique({ where: { id: doctorId }, include: { user: { select: { name: true } } } });
  if (!doctor) return null;
  const candidates = await db.waitlistEntry.findMany({
    where: { status: "waiting", fromDate: { lte: date }, toDate: { gte: date }, OR: [{ doctorId }, { doctorId: null, specialty: doctor.specialty }] },
    orderBy: { createdAt: "asc" },
    take: 20,
  });
  for (const c of candidates) {
    const patient = await db.patientProfile.findUnique({ where: { id: c.patientId }, select: { userId: true } });
    if (!patient) continue;
    if (!c.autoBook) {
      await db.waitlistEntry.update({ where: { id: c.id }, data: { status: "offered", resolvedAt: new Date() } });
      await notify(patient.userId, "فيه ميعاد فضي", `فيه ميعاد فضي مع ${doctor.user.name} يوم ${date} الساعة ${time}. احجزه بسرعة قبل ما حد تاني ياخده.`, "appointment");
      return { entryId: c.id, action: "offered" };
    }
    try {
      const apt = await bookAppointment({ patientId: c.patientId, doctorId, date, time, type: "initial", reason: c.reason ?? "From the waitlist" });
      await db.waitlistEntry.update({ where: { id: c.id }, data: { status: "booked", appointmentId: apt.id, resolvedAt: new Date() } });
      await notify(patient.userId, "اتحجزلك ميعاد من قائمة الانتظار", `اتحجزلك ميعاد مع ${doctor.user.name} يوم ${date} الساعة ${time}. لو مش مناسب تقدر تلغيه من صفحة المواعيد.`, "appointment");
      return { entryId: c.id, action: "booked" };
    } catch {
      continue; // this patient has a clash at that time; try the next one
    }
  }
  return null;
}
