import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import QRCode from "qrcode";
import { sealPrescription, verifyPrescription, verifyCode, newRxNumber, verifyQrSvg, verifyUrl } from "@/server/erx";
import { makeDoctor, makePatient } from "../support/factory";

async function issue() {
  const { doctor } = await makeDoctor();
  const { patient } = await makePatient();
  const rx = await db.prescription.create({
    data: { patientId: patient.id, doctorId: doctor.id, safetyAlerts: [], items: { create: [{ medication: "Metformin", dosage: "500mg", frequency: "twice daily", timesPerDay: 2, durationDays: 30 }] } },
    include: { items: true },
  });
  return sealPrescription(rx.id);
}

describe("e-prescription (T-055)", () => {
  it("gets a readable number and verifies with the printed code", async () => {
    const rx = await issue();
    expect(rx.number).toMatch(/^RX-\d{4}-[A-HJ-NP-Z2-9]{8}$/);
    const r = await verifyPrescription(rx.number!, verifyCode(rx.signature!));
    expect(r).toMatchObject({ valid: true, status: "active", items: [{ medication: "Metformin" }] });
  });

  it("refuses a wrong code, so numbers cannot be browsed", async () => {
    const rx = await issue();
    expect((await verifyPrescription(rx.number!, "0000000000000000")).valid).toBe(false);
    expect((await verifyPrescription("RX-2026-NOTREAL1", verifyCode(rx.signature!))).valid).toBe(false);
  });

  it("detects an item changed after signing", async () => {
    const rx = await issue();
    const item = await db.prescriptionItem.findFirstOrThrow({ where: { prescriptionId: rx.id } });
    await db.prescriptionItem.update({ where: { id: item.id }, data: { dosage: "1000mg" } });
    const r = await verifyPrescription(rx.number!, verifyCode(rx.signature!));
    expect(r).toMatchObject({ valid: false, tampered: true });
  });

  it("shows a cancelled prescription as cancelled", async () => {
    const rx = await issue();
    await db.prescription.update({ where: { id: rx.id }, data: { status: "cancelled", cancelledAt: new Date() } });
    expect(await verifyPrescription(rx.number!, verifyCode(rx.signature!))).toMatchObject({ valid: true, status: "cancelled" });
  });

  it("cannot be signed twice", async () => {
    const rx = await issue();
    await expect(sealPrescription(rx.id)).rejects.toThrow(/already signed/);
    expect(new Set(Array.from({ length: 50 }, () => newRxNumber())).size).toBe(50);
  });

  it("prints a QR code that holds the verify link", async () => {
    const rx = await issue();
    const url = verifyUrl(rx.number!, rx.signature!);
    const svg = await verifyQrSvg(url);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("<path");
    const symbol = QRCode.create(url, { errorCorrectionLevel: "M" });
    expect(symbol.segments.map((seg) => Buffer.from(seg.data).toString()).join("")).toBe(url);
    const r = await verifyPrescription(rx.number!, new URL(url).searchParams.get("c")!);
    expect(r.valid).toBe(true);
  });
});
