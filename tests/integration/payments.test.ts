import { afterEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import {
  applyGatewayResult, parseFake, parseFawry, parsePaymob, refundDue, refundOnCancel, requestRefund, signFakeCallback, startPayment,
} from "@/server/payments";
import { fawrySignature, paymobHmac } from "@/lib/payments/signatures";
import { makeDoctor, makePatient } from "../support/factory";

const status = async (p: Promise<unknown>) => { try { await p; return 200; } catch (e) { return (e as ApiError).status; } };
let seq = 0;

async function paidSetup(fee = 300, hoursAhead = 72) {
  const { doctor } = await makeDoctor();
  await db.doctorProfile.update({ where: { id: doctor.id }, data: { consultationFee: fee } });
  const { patient } = await makePatient();
  const apt = await db.appointment.create({ data: { patientId: patient.id, doctorId: doctor.id, scheduledAt: new Date(Date.now() + hoursAhead * 36e5), duration: 30 } });
  return { patient, apt };
}

const demoPay = async (paymentId: string, amountPiasters: number, outcome: "paid" | "failed" = "paid") => {
  const { raw, signature } = signFakeCallback({ eventId: `t-${Date.now()}-${seq++}`, paymentId, status: outcome, amountPiasters });
  return applyGatewayResult(parseFake(raw, signature)!);
};

afterEach(() => { delete process.env.PAYMOB_HMAC_SECRET; delete process.env.FAWRY_SECURE_KEY; });

describe("payments with the demo gateway (T-070)", () => {
  it("starts one payment per item and reuses it while it waits", async () => {
    const { patient, apt } = await paidSetup();
    const a = await startPayment(patient.id, "appointment", apt.id);
    const b = await startPayment(patient.id, "appointment", apt.id);
    expect(a.payment.id).toBe(b.payment.id);
    expect(a.payment.amountPiasters).toBe(30000);
    expect(a.checkoutUrl).toBe(`/pay/${a.payment.id}`);
  });

  it("refuses someone else's appointment and a second payment once paid", async () => {
    const { patient, apt } = await paidSetup();
    const { patient: other } = await makePatient();
    expect(await status(startPayment(other.id, "appointment", apt.id))).toBe(403);
    const { payment } = await startPayment(patient.id, "appointment", apt.id);
    await demoPay(payment.id, payment.amountPiasters);
    expect(await status(startPayment(patient.id, "appointment", apt.id))).toBe(409);
  });

  it("marks paid once, ignores a repeated callback and a wrong amount", async () => {
    const { patient, apt } = await paidSetup();
    const { payment } = await startPayment(patient.id, "appointment", apt.id);
    expect((await demoPay(payment.id, 100)).reason).toBe("amount mismatch");
    expect((await db.payment.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe("pending");
    const { raw, signature } = signFakeCallback({ eventId: `dup-${seq++}`, paymentId: payment.id, status: "paid", amountPiasters: 30000 });
    const r = parseFake(raw, signature)!;
    expect((await applyGatewayResult(r)).applied).toBe(true);
    expect((await applyGatewayResult(r)).reason).toBe("duplicate");
    const p = await db.payment.findUniqueOrThrow({ where: { id: payment.id }, include: { events: true } });
    expect(p.status).toBe("paid");
    expect(p.events.filter((e) => e.type === "paid")).toHaveLength(1);
  });

  it("rejects a callback with a bad signature", () => {
    const { raw } = signFakeCallback({ eventId: "x", paymentId: "p", status: "paid", amountPiasters: 1 });
    expect(parseFake(raw, "00")).toBeNull();
  });

  it("refunds part, then the rest, and never more than was paid", async () => {
    const { patient, apt } = await paidSetup();
    const { payment } = await startPayment(patient.id, "appointment", apt.id);
    await demoPay(payment.id, 30000);
    await requestRefund(payment.id, 10000, null, "partial");
    expect((await db.payment.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe("partially_refunded");
    expect(await status(requestRefund(payment.id, 25000, null, "too much"))).toBe(400);
    await requestRefund(payment.id, 20000, null, "rest");
    const p = await db.payment.findUniqueOrThrow({ where: { id: payment.id } });
    expect([p.status, p.refundedPiasters]).toEqual(["refunded", 30000]);
  });

  it("refunds on cancellation by the rule", async () => {
    expect(refundDue(30000, new Date(Date.now() + 48 * 36e5), "patient")).toBe(30000);
    expect(refundDue(30000, new Date(Date.now() + 5 * 36e5), "patient")).toBe(15000);
    expect(refundDue(30000, new Date(Date.now() - 36e5), "patient")).toBe(0);
    expect(refundDue(30000, new Date(Date.now() - 36e5), "doctor")).toBe(30000);

    const { patient, apt } = await paidSetup(300, 5);
    const { payment } = await startPayment(patient.id, "appointment", apt.id);
    await demoPay(payment.id, 30000);
    await db.appointment.update({ where: { id: apt.id }, data: { status: "cancelled" } });
    expect(await refundOnCancel("appointment", apt.id, "patient", null)).toEqual({ refunded: 15000 });
    expect((await db.payment.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe("partially_refunded");
  });
});

describe("gateway callbacks (T-070)", () => {
  it("applies a signed Paymob success callback", async () => {
    process.env.PAYMOB_HMAC_SECRET = "pm-secret";
    const { patient, apt } = await paidSetup(250);
    const { payment } = await startPayment(patient.id, "appointment", apt.id);
    const obj = {
      amount_cents: 25000, created_at: "2026-12-13T10:00:00", currency: "EGP", error_occured: false, has_parent_transaction: false,
      id: 5550001 + seq++, integration_id: 1, is_3d_secure: true, is_auth: false, is_capture: false, is_refunded: false,
      is_standalone_payment: true, is_voided: false, order: { id: 1, merchant_order_id: payment.id }, owner: 1, pending: false,
      source_data: { pan: "1234", sub_type: "Visa", type: "card" }, success: true,
    };
    expect(parsePaymob({ type: "TRANSACTION", obj }, "bad")).toBeNull();
    const r = parsePaymob({ type: "TRANSACTION", obj }, paymobHmac(obj, "pm-secret"))!;
    expect((await applyGatewayResult(r)).applied).toBe(true);
    const p = await db.payment.findUniqueOrThrow({ where: { id: payment.id } });
    expect([p.status, p.providerRef]).toEqual(["paid", String(obj.id)]);
  });

  it("skips a Fawry reference that is not paid yet, then applies PAID", async () => {
    process.env.FAWRY_SECURE_KEY = "fw-key";
    const { patient, apt } = await paidSetup(150);
    const { payment } = await startPayment(patient.id, "appointment", apt.id);
    const base = { fawryRefNumber: `FR${seq++}`, merchantRefNumber: payment.id, paymentAmount: 150, orderAmount: 150, paymentMethod: "PAYATFAWRY" };
    const unpaid = { ...base, orderStatus: "UNPAID" };
    expect((await applyGatewayResult(parseFawry({ ...unpaid, messageSignature: fawrySignature(unpaid, "fw-key") })!)).reason).toBe("pending");
    const paid = { ...base, orderStatus: "PAID" };
    expect((await applyGatewayResult(parseFawry({ ...paid, messageSignature: fawrySignature(paid, "fw-key") })!)).applied).toBe(true);
    expect((await db.payment.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe("paid");
  });
});
