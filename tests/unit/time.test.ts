import { describe, expect, it } from "vitest";
import { clinicLocalToUtc, dayOfWeek, clinicToday, addMinutes } from "@/lib/time";

describe("clinic time", () => {
  it("converts Cairo local time to UTC (winter, UTC+2)", () => {
    expect(clinicLocalToUtc("2026-12-14", "09:30").toISOString()).toBe("2026-12-14T07:30:00.000Z");
  });
  it("handles Cairo summer time (UTC+3)", () => {
    expect(clinicLocalToUtc("2026-07-14", "09:30").toISOString()).toBe("2026-07-14T06:30:00.000Z");
  });
  it("gives the day of week independent of server zone", () => {
    expect(dayOfWeek("2026-12-13")).toBe(0); // Sunday
  });
  it("gives today's date in Cairo", () => {
    expect(clinicToday(new Date("2026-12-13T23:30:00Z"))).toBe("2026-12-14");
  });
  it("adds minutes across the hour", () => {
    expect(addMinutes("09:45", 30)).toBe("10:15");
  });
});
