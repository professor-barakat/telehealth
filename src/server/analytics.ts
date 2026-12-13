import "server-only";
// T-103: loads the rows for a date range and hands them to the pure KPI functions.
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { clinicLocalToUtc } from "@/lib/time";
import { appointmentKpis, bucketsBetween, labKpis, revenueKpis, type Granularity } from "@/lib/analytics";

const MAX_DAYS = 366;

export async function platformKpis(from: string, to: string, by: Granularity) {
  const start = clinicLocalToUtc(from, "00:00");
  const end = new Date(clinicLocalToUtc(to, "00:00").getTime() + 864e5);
  const days = (end.getTime() - start.getTime()) / 864e5;
  if (!(days > 0)) throw new ApiError(400, "`to` must be on or after `from`");
  if (days > MAX_DAYS) throw new ApiError(400, `Pick ${MAX_DAYS} days or fewer`);
  const inRange = { gte: start, lt: end };
  const buckets = bucketsBetween(from, to, by);

  const [apts, labs, payEvents, newPatients, triage, waitlist, ai] = await Promise.all([
    db.appointment.findMany({ where: { scheduledAt: inRange }, select: { scheduledAt: true, createdAt: true, status: true, doctor: { select: { specialty: true } } } }),
    db.labOrder.findMany({ where: { createdAt: inRange }, select: { bookedAt: true, createdAt: true, mode: true, status: true, collectedAt: true, resultedAt: true } }),
    db.paymentEvent.findMany({ where: { createdAt: inRange, type: { in: ["paid", "refunded"] } }, select: { createdAt: true, type: true, amountPiasters: true, note: true } }),
    db.user.count({ where: { role: "patient", createdAt: inRange } }),
    db.triage.groupBy({ by: ["urgency"], where: { createdAt: inRange }, _count: { _all: true } }),
    db.waitlistEntry.groupBy({ by: ["status"], where: { createdAt: inRange }, _count: { _all: true } }),
    db.aIOutput.groupBy({ by: ["status"], where: { createdAt: inRange }, _count: { _all: true } }),
  ]);

  return {
    from, to, by,
    appointments: appointmentKpis(apts.map((a) => ({ scheduledAt: a.scheduledAt, createdAt: a.createdAt, status: a.status, specialty: a.doctor.specialty })), buckets, by),
    labs: labKpis(labs),
    revenue: revenueKpis(payEvents.filter((e) => !e.note?.startsWith("ignored")).map((e) => ({ at: e.createdAt, type: e.type as "paid" | "refunded", amountPiasters: e.amountPiasters ?? 0 })), buckets, by),
    newPatients,
    triage: Object.fromEntries(triage.map((t) => [t.urgency, t._count._all])),
    waitlist: Object.fromEntries(waitlist.map((w) => [w.status, w._count._all])),
    ai: Object.fromEntries(ai.map((a) => [a.status, a._count._all])),
  };
}
