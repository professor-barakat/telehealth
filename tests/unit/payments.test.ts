import { createHash, createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { fawrySignature, paymobHmac, verifyFawry, verifyPaymob, verifyFake, fakeSignature, toPiasters, PAYMOB_HMAC_FIELDS } from "@/lib/payments/signatures";

const obj = {
  amount_cents: 30000, created_at: "2026-12-13T10:00:00.000000", currency: "EGP", error_occured: false,
  has_parent_transaction: false, id: 192837, integration_id: 4455, is_3d_secure: true, is_auth: false,
  is_capture: false, is_refunded: false, is_standalone_payment: true, is_voided: false, order: { id: 998877, merchant_order_id: "pay_1" },
  owner: 302, pending: false, source_data: { pan: "2346", sub_type: "MasterCard", type: "card" }, success: true,
};

describe("Paymob callback signature (T-070)", () => {
  it("joins the documented fields in order and signs with HMAC-SHA512", () => {
    const msg = "300002026-12-13T10:00:00.000000EGPfalsefalse1928374455truefalsefalsefalsetruefalse998877302false2346MasterCardcardtrue";
    expect(paymobHmac(obj, "s3cret")).toBe(createHmac("sha512", "s3cret").update(msg).digest("hex"));
    expect(PAYMOB_HMAC_FIELDS).toHaveLength(20);
  });
  it("accepts the right HMAC in either case and rejects a changed amount", () => {
    const h = paymobHmac(obj, "s3cret");
    expect(verifyPaymob(obj, h.toUpperCase(), "s3cret")).toBe(true);
    expect(verifyPaymob({ ...obj, amount_cents: 100 }, h, "s3cret")).toBe(false);
    expect(verifyPaymob(obj, h, "")).toBe(false);
    expect(verifyPaymob(obj, null, "s3cret")).toBe(false);
  });
});

describe("Fawry notification signature (T-070)", () => {
  const n = { fawryRefNumber: "9990001", merchantRefNumber: "pay_2", paymentAmount: 150, orderAmount: 150, orderStatus: "PAID", paymentMethod: "PAYATFAWRY", paymentRefrenceNumber: "777" };
  it("signs with SHA-256 and two-decimal amounts", () => {
    expect(fawrySignature(n, "key")).toBe(createHash("sha256").update("9990001pay_2150.00150.00PAIDPAYATFAWRY777key").digest("hex"));
  });
  it("rejects a changed status", () => {
    const sig = fawrySignature(n, "key");
    expect(verifyFawry({ ...n, messageSignature: sig }, "key")).toBe(true);
    expect(verifyFawry({ ...n, orderStatus: "REFUNDED", messageSignature: sig }, "key")).toBe(false);
  });
});

describe("demo gateway and amounts", () => {
  it("verifies its own signature", () => {
    expect(verifyFake("{}", fakeSignature("{}", "k"), "k")).toBe(true);
    expect(verifyFake("{ }", fakeSignature("{}", "k"), "k")).toBe(false);
  });
  it("converts pounds to piasters without float drift", () => {
    expect(toPiasters(19.99)).toBe(1999);
    expect(toPiasters(0.1 + 0.2)).toBe(30);
  });
});
