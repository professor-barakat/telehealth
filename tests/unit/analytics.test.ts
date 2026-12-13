import { describe, expect, it } from "vitest";
import { appointmentKpis, bucketOf, bucketsBetween, labKpis, median, revenueKpis, seriesCsv } from "@/lib/analytics";

describe("KPI buckets (T-103)", () => {
  it("uses clinic time, so 23:30 UTC on the 1st counts as the 2nd in Cairo", () => {
    expect(bucketOf(new Date("2026-12-01T23:30:00Z"), "day")).toBe("2026-12-02");
  });
  it("starts weeks on Saturday", () => {
    expect(bucketOf(new Date("2026-12-16T10:00:00Z"), "week")).toBe("2026-12-12"); // Wednesday -> Saturday before
    expect(bucketOf(new Date("2026-12-12T10:00:00Z"), "week")).toBe("2026-12-12");
  });
  it("lists every bucket in the range, empty ones too", () => {
    expect(bucketsBetween("2026-12-01", "2026-12-03", "day")).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
    expect(bucketsBetween("2026-12-10", "2026-12-20", "week")).toEqual(["2026-12-05", "2026-12-12", "2026-12-19"]);
  });
  it("takes the median of odd and even lists", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe("KPI maths (T-103)", () => {
  const at = (d: string) => new Date(d + "T08:00:00Z");
  const rows = [
    { scheduledAt: at("2026-12-01"), createdAt: at("2026-11-29"), status: "completed", specialty: "Cardiology" },
    { scheduledAt: at("2026-12-01"), createdAt: at("2026-11-30"), status: "no-show", specialty: "Cardiology" },
    { scheduledAt: at("2026-12-02"), createdAt: at("2026-11-28"), status: "cancelled", specialty: "Pediatrics" },
    { scheduledAt: at("2026-12-02"), createdAt: at("2026-12-01"), status: "completed", specialty: "Cardiology" },
  ];
  it("counts no-shows against visits that should have happened, not against cancellations", () => {
    const k = appointmentKpis(rows, ["2026-12-01", "2026-12-02"], "day");
    expect(k.noShowRate).toBe(0.333);
    expect(k.cancelRate).toBe(0.25);
    expect(k.medianLeadDays).toBe(1.5);
    expect(k.bySpecialty[0]).toEqual({ specialty: "Cardiology", count: 3 });
    expect(k.series).toEqual([
      { bucket: "2026-12-01", booked: 2, completed: 1, cancelled: 0, noShow: 1 },
      { bucket: "2026-12-02", booked: 2, completed: 1, cancelled: 1, noShow: 0 },
    ]);
  });
  it("works out lab turnaround and home-visit share", () => {
    const k = labKpis([
      { bookedAt: at("2026-12-01"), createdAt: at("2026-12-01"), mode: "home", status: "resulted", collectedAt: new Date("2026-12-01T08:00:00Z"), resultedAt: new Date("2026-12-01T14:00:00Z") },
      { bookedAt: at("2026-12-01"), createdAt: at("2026-12-01"), mode: "in_lab", status: "processing", collectedAt: null, resultedAt: null },
      { bookedAt: null, createdAt: at("2026-12-01"), mode: null, status: "requested", collectedAt: null, resultedAt: null },
    ]);
    expect(k).toEqual({ ordered: 3, booked: 2, homeShare: 0.5, resulted: 1, cancelled: 0, medianTurnaroundHours: 6 });
  });
  it("nets refunds out of revenue and exports CSV", () => {
    const money = revenueKpis([{ at: at("2026-12-01"), type: "paid", amountPiasters: 30000 }, { at: at("2026-12-02"), type: "refunded", amountPiasters: 15000 }], ["2026-12-01", "2026-12-02"], "day");
    expect([money.paidEgp, money.refundedEgp, money.netEgp]).toEqual([300, 150, 150]);
    const csv = seriesCsv(appointmentKpis(rows, ["2026-12-01", "2026-12-02"], "day"), money);
    expect(csv.split("\n")[1]).toBe("2026-12-01,2,1,0,1,300,0");
  });
});
