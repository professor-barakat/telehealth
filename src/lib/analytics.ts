// T-103: platform KPIs from raw rows. Pure, so the numbers can be unit-tested and explained.
// Everything here is counts, rates and money totals: no row about one patient ever leaves this module.
import { utcToClinicLocal } from "@/lib/time";

export type Granularity = "day" | "week";

export interface AptRow { scheduledAt: Date; createdAt: Date; status: string; specialty: string }
export interface LabRow { bookedAt: Date | null; createdAt: Date; mode: string | null; status: string; collectedAt: Date | null; resultedAt: Date | null }
export interface PayRow { at: Date; type: "paid" | "refunded"; amountPiasters: number }

/** The bucket a moment falls in, in clinic time. Weeks start on Saturday, as the clinic week does. */
export function bucketOf(d: Date, by: Granularity): string {
  const day = utcToClinicLocal(d).date;
  if (by === "day") return day;
  const t = new Date(day + "T00:00:00Z");
  const back = (t.getUTCDay() + 1) % 7; // Saturday = 0
  return new Date(t.getTime() - back * 864e5).toISOString().slice(0, 10);
}

/** Every bucket from `from` to `to` (inclusive, YYYY-MM-DD), so empty days still show as zero. */
export function bucketsBetween(from: string, to: string, by: Granularity): string[] {
  const out: string[] = [];
  const end = new Date(to + "T12:00:00Z").getTime();
  for (let t = new Date(from + "T12:00:00Z").getTime(); t <= end; t += 864e5) {
    const b = bucketOf(new Date(t), by);
    if (out[out.length - 1] !== b) out.push(b);
  }
  return out;
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const rate = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 1000 : null);
const round1 = (x: number | null) => (x == null ? null : Math.round(x * 10) / 10);

export function appointmentKpis(rows: AptRow[], buckets: string[], by: Granularity) {
  const series = Object.fromEntries(buckets.map((b) => [b, { booked: 0, completed: 0, cancelled: 0, noShow: 0 }]));
  const bySpecialty: Record<string, number> = {};
  const lead: number[] = [];
  let completed = 0, cancelled = 0, noShow = 0;
  for (const r of rows) {
    const s = series[bucketOf(r.scheduledAt, by)];
    if (s) {
      s.booked++;
      if (r.status === "completed") s.completed++;
      if (r.status === "cancelled") s.cancelled++;
      if (r.status === "no-show") s.noShow++;
    }
    if (r.status === "completed") completed++;
    if (r.status === "cancelled") cancelled++;
    if (r.status === "no-show") noShow++;
    bySpecialty[r.specialty] = (bySpecialty[r.specialty] ?? 0) + 1;
    lead.push((r.scheduledAt.getTime() - r.createdAt.getTime()) / 864e5);
  }
  return {
    total: rows.length, completed, cancelled, noShow,
    noShowRate: rate(noShow, completed + noShow), // of the visits that should have happened
    cancelRate: rate(cancelled, rows.length),
    medianLeadDays: round1(median(lead.filter((x) => x >= 0))),
    bySpecialty: Object.entries(bySpecialty).sort((a, b) => b[1] - a[1]).map(([specialty, count]) => ({ specialty, count })),
    series: buckets.map((b) => ({ bucket: b, ...series[b] })),
  };
}

export function labKpis(rows: LabRow[]) {
  const booked = rows.filter((r) => r.bookedAt);
  const home = booked.filter((r) => r.mode === "home").length;
  const turnaround = rows.filter((r) => r.collectedAt && r.resultedAt).map((r) => (r.resultedAt!.getTime() - r.collectedAt!.getTime()) / 36e5);
  return {
    ordered: rows.length,
    booked: booked.length,
    homeShare: rate(home, booked.length),
    resulted: rows.filter((r) => r.status === "resulted").length,
    cancelled: rows.filter((r) => r.status === "cancelled").length,
    medianTurnaroundHours: round1(median(turnaround)),
  };
}

export function revenueKpis(rows: PayRow[], buckets: string[], by: Granularity) {
  const series = Object.fromEntries(buckets.map((b) => [b, { paid: 0, refunded: 0 }]));
  let paid = 0, refunded = 0;
  for (const r of rows) {
    const s = series[bucketOf(r.at, by)];
    if (r.type === "paid") { paid += r.amountPiasters; if (s) s.paid += r.amountPiasters; }
    else { refunded += r.amountPiasters; if (s) s.refunded += r.amountPiasters; }
  }
  const egp = (p: number) => p / 100;
  return {
    paidEgp: egp(paid), refundedEgp: egp(refunded), netEgp: egp(paid - refunded),
    series: buckets.map((b) => ({ bucket: b, paidEgp: egp(series[b].paid), refundedEgp: egp(series[b].refunded) })),
  };
}

/** Turns the KPI object into CSV rows for the time series, for spreadsheets. */
export function seriesCsv(apts: ReturnType<typeof appointmentKpis>, money: ReturnType<typeof revenueKpis>): string {
  const lines = ["bucket,booked,completed,cancelled,no_show,paid_egp,refunded_egp"];
  apts.series.forEach((a, i) => {
    const m = money.series[i];
    lines.push([a.bucket, a.booked, a.completed, a.cancelled, a.noShow, m.paidEgp, m.refundedEgp].join(","));
  });
  return lines.join("\n") + "\n";
}
