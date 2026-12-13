import "server-only";
import { db } from "./db";
import { ApiError } from "./http";
import { clinicLocalToUtc, dayOfWeek, addMinutes, clinicToday } from "@/lib/time";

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
  const now = Date.now();

  const slots: Slot[] = [];
  for (const w of windows) {
    for (let t = w.startTime; t < w.endTime && addMinutes(t, w.slotMinutes) <= w.endTime; t = addMinutes(t, w.slotMinutes)) {
      const startsAt = clinicLocalToUtc(date, t);
      slots.push({ time: t, startsAt: startsAt.toISOString(), available: !taken.has(startsAt.getTime()) && startsAt.getTime() > now + 15 * 60_000 });
    }
  }
  slots.sort((a, b) => a.time.localeCompare(b.time));
  return { slots, slotMinutes: windows[0].slotMinutes };
}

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
