import "server-only";
// T-167: the monthly hospital report. Builds on the platform KPIs (T-103) and adds a per-doctor
// table, then renders it as JSON for the page (which prints to PDF) or as an Excel workbook.
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { platformKpis } from "@/server/analytics";
import { clinicLocalToUtc } from "@/lib/time";
import { buildXlsx, type Sheet } from "./xlsx";

export function monthBounds(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new ApiError(400, "month must look like 2026-11");
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

export async function monthlyReport(month: string) {
  const { from, to } = monthBounds(month);
  const start = clinicLocalToUtc(from, "00:00");
  const end = new Date(clinicLocalToUtc(to, "00:00").getTime() + 864e5);
  const [kpis, apts, imaging] = await Promise.all([
    platformKpis(from, to, "week"),
    db.appointment.findMany({ where: { scheduledAt: { gte: start, lt: end } }, select: { status: true, doctorId: true, doctor: { select: { specialty: true, rating: true, user: { select: { name: true } }, department: { select: { name: true } } } } } }),
    db.imagingOrder.groupBy({ by: ["status"], where: { createdAt: { gte: start, lt: end } }, _count: { _all: true } }),
  ]);
  const byDoctor = new Map<string, { doctor: string; specialty: string; department: string; rating: number | null; booked: number; completed: number; noShow: number; cancelled: number }>();
  for (const a of apts) {
    const row = byDoctor.get(a.doctorId) ?? { doctor: a.doctor.user.name, specialty: a.doctor.specialty, department: a.doctor.department?.name ?? "", rating: a.doctor.rating, booked: 0, completed: 0, noShow: 0, cancelled: 0 };
    row.booked++;
    if (a.status === "completed") row.completed++;
    if (a.status === "no-show") row.noShow++;
    if (a.status === "cancelled") row.cancelled++;
    byDoctor.set(a.doctorId, row);
  }
  const doctors = [...byDoctor.values()].map((r) => ({
    ...r,
    noShowRate: r.completed + r.noShow ? Math.round((r.noShow / (r.completed + r.noShow)) * 1000) / 10 : 0,
  })).sort((a, b) => b.booked - a.booked || a.doctor.localeCompare(b.doctor));
  return { month, from, to, kpis, doctors, imaging: Object.fromEntries(imaging.map((i) => [i.status, i._count._all])) as Record<string, number> };
}

export type MonthlyReport = Awaited<ReturnType<typeof monthlyReport>>;

export function monthlyReportXlsx(r: MonthlyReport): Uint8Array {
  const k = r.kpis;
  const summary: Sheet = {
    name: "Summary", widths: [36, 18],
    rows: [
      ["Measure", "Value"],
      ["Month", r.month],
      ["Appointments booked", k.appointments.total],
      ["Completed", k.appointments.completed],
      ["Cancelled", k.appointments.cancelled],
      ["No-shows", k.appointments.noShow],
      ["No-show rate %", k.appointments.noShowRate],
      ["Cancel rate %", k.appointments.cancelRate],
      ["Median days from booking to visit", k.appointments.medianLeadDays],
      ["New patients", k.newPatients],
      ["Lab orders", k.labs.ordered],
      ["Lab orders booked", k.labs.booked],
      ["Home visit share %", k.labs.homeShare],
      ["Lab median turnaround (hours)", k.labs.medianTurnaroundHours],
      ["Imaging orders", Object.values(r.imaging).reduce((a, b) => a + b, 0)],
      ["Paid (EGP)", k.revenue.paidEgp],
      ["Refunded (EGP)", k.revenue.refundedEgp],
      ["Net (EGP)", k.revenue.netEgp],
    ],
  };
  const doctors: Sheet = {
    name: "Doctors", widths: [28, 22, 22, 10, 10, 10, 10, 12, 10],
    rows: [["Doctor", "Specialty", "Department", "Booked", "Completed", "No-show", "Cancelled", "No-show %", "Rating"],
      ...r.doctors.map((d) => [d.doctor, d.specialty, d.department, d.booked, d.completed, d.noShow, d.cancelled, d.noShowRate, d.rating])],
  };
  const weeks: Sheet = {
    name: "Weeks", widths: [14, 10, 10, 10, 10, 12, 12],
    rows: [["Week of", "Booked", "Completed", "Cancelled", "No-show", "Paid (EGP)", "Refunded (EGP)"],
      ...k.appointments.series.map((a, i) => [a.bucket, a.booked, a.completed, a.cancelled, a.noShow, k.revenue.series[i]?.paidEgp ?? 0, k.revenue.series[i]?.refundedEgp ?? 0])],
  };
  const specialties: Sheet = { name: "Specialties", widths: [28, 12], rows: [["Specialty", "Appointments"], ...k.appointments.bySpecialty.map((s) => [s.specialty, s.count])] };
  return buildXlsx([summary, doctors, weeks, specialties]);
}
