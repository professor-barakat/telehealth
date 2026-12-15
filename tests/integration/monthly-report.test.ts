import { describe, expect, it } from "vitest";
import { crc32 } from "node:zlib";
import { db } from "@/server/db";
import { buildXlsx } from "@/server/reports/xlsx";
import { monthBounds, monthlyReport, monthlyReportXlsx } from "@/server/reports/monthly";
import { makeDoctor, makePatient } from "../support/factory";

/** Reads a stored zip back: names, contents, and whether each CRC matches. */
function readZip(buf: Uint8Array) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const end = buf.length - 22;
  expect(v.getUint32(end, true)).toBe(0x06054b50);
  const count = v.getUint16(end + 10, true);
  let at = v.getUint32(end + 16, true);
  const files: Record<string, string> = {};
  for (let i = 0; i < count; i++) {
    expect(v.getUint32(at, true)).toBe(0x02014b50);
    const crc = v.getUint32(at + 16, true), size = v.getUint32(at + 20, true), nameLen = v.getUint16(at + 28, true), off = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(buf.subarray(at + 46, at + 46 + nameLen));
    const localNameLen = v.getUint16(off + 26, true);
    const data = buf.subarray(off + 30 + localNameLen, off + 30 + localNameLen + size);
    expect(crc32(data) >>> 0).toBe(crc);
    files[name] = new TextDecoder().decode(data);
    at += 46 + nameLen;
  }
  return files;
}

describe("monthly hospital report (T-167)", () => {
  it("writes a valid xlsx zip with escaped text, numbers and safe sheet names", () => {
    const files = readZip(buildXlsx([{ name: "A/B: test", rows: [["Name", "Count"], ["<Dr> & co", 3], ["د. منى", 2.5]] }, { name: "a/b: TEST", rows: [["x"]] }]));
    expect(Object.keys(files)).toEqual(expect.arrayContaining(["[Content_Types].xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml", "xl/styles.xml"]));
    expect(files["xl/worksheets/sheet1.xml"]).toContain("&lt;Dr&gt; &amp; co");
    expect(files["xl/worksheets/sheet1.xml"]).toContain('<c r="B2"><v>3</v></c>');
    expect(files["xl/worksheets/sheet1.xml"]).toContain("د. منى");
    const names = [...files["xl/workbook.xml"].matchAll(/name="([^"]+)"/g)].map((m) => m[1]);
    expect(names[0]).toBe("A B  test");
    expect(names[0].toLowerCase()).not.toBe(names[1].toLowerCase());
  });

  it("checks the month and finds its first and last day", () => {
    expect(monthBounds("2024-02")).toEqual({ from: "2024-02-01", to: "2024-02-29" });
    expect(() => monthBounds("2024-13")).toThrow();
  });

  it("counts a doctor's month and puts it in the workbook", async () => {
    const { doctor } = await makeDoctor();
    const { patient } = await makePatient();
    const at = (d: number) => new Date(Date.UTC(2025, 2, d, 9));
    for (const [d, status] of [[3, "completed"], [10, "completed"], [17, "no-show"], [24, "cancelled"]] as const) {
      await db.appointment.create({ data: { patientId: patient.id, doctorId: doctor.id, scheduledAt: at(d), status, duration: 30 } });
    }
    const r = await monthlyReport("2025-03");
    const row = r.doctors.find((x) => x.booked === 4 && x.noShow === 1);
    expect(row).toMatchObject({ completed: 2, cancelled: 1, noShowRate: 33.3 });
    const files = readZip(monthlyReportXlsx(r));
    expect(files["xl/workbook.xml"]).toContain('name="Doctors"');
    expect(files["xl/worksheets/sheet2.xml"]).toContain(row!.doctor);
  });
});
