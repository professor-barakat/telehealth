import "server-only";
// T-070: payments for appointments and lab orders.
// Money only changes state on a signed gateway callback, never on what the browser says.
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { audit, notify } from "@/server/audit";
import {
  fakeSignature, toPiasters, verifyFake, verifyFawry, verifyPaymob, type FawryNotice,
} from "@/lib/payments/signatures";

export type Provider = "fake" | "paymob" | "fawry";
export type PayKind = "appointment" | "lab_order";

export function activeProvider(): Provider {
  const p = (process.env.PAYMENT_PROVIDER || "fake").toLowerCase();
  if (p !== "fake" && p !== "paymob" && p !== "fawry") throw new Error(`Unknown PAYMENT_PROVIDER "${p}"`);
  if (p === "fake" && process.env.NODE_ENV === "production" && !process.env.PAYMENT_ALLOW_FAKE) {
    throw new ApiError(503, "Online payment isn't set up yet");
  }
  return p;
}

function fakeSecret() {
  return process.env.PAYMENT_FAKE_SECRET || process.env.SESSION_SECRET || "dev-only-fake-gateway-secret";
}

/** What a payment is for, its price and whose it is. */
async function priceOf(kind: PayKind, refId: string) {
  if (kind === "appointment") {
    const a = await db.appointment.findUnique({ where: { id: refId }, include: { doctor: true } });
    if (!a) throw new ApiError(404, "Appointment not found");
    if (a.status === "cancelled") throw new ApiError(409, "This appointment was cancelled");
    return { patientId: a.patientId, egp: a.doctor.consultationFee ?? 0, startsAt: a.scheduledAt as Date | null };
  }
  const o = await db.labOrder.findUnique({ where: { id: refId } });
  if (!o) throw new ApiError(404, "Lab order not found");
  if (o.status === "cancelled") throw new ApiError(409, "This lab order was cancelled");
  if (!o.totalEgp) throw new ApiError(409, "Book the lab order first, so it has a price");
  return { patientId: o.patientId, egp: o.totalEgp, startsAt: o.visitStart };
}

/**
 * Starts a payment, or returns the one already waiting. A paid item can't be paid twice.
 * Returns where to send the patient. Only the demo gateway has a checkout page here;
 * creating a real Paymob or Fawry checkout needs the merchant's keys and is not built.
 */
export async function startPayment(patientId: string, kind: PayKind, refId: string) {
  const price = await priceOf(kind, refId);
  if (price.patientId !== patientId) throw new ApiError(403, "Forbidden");
  if (price.egp <= 0) throw new ApiError(409, "Nothing to pay for this one");
  const paid = await db.payment.findFirst({ where: { kind, refId, status: { in: ["paid", "partially_refunded"] } } });
  if (paid) throw new ApiError(409, "Already paid");
  const provider = activeProvider();
  if (provider !== "fake") throw new ApiError(503, "The payment gateway isn't connected yet");
  const amountPiasters = toPiasters(price.egp);
  const open = await db.payment.findFirst({ where: { kind, refId, provider, status: "pending", amountPiasters } });
  const payment = open ?? (await db.payment.create({ data: { kind, refId, patientId, provider, amountPiasters } }));
  return { payment, checkoutUrl: `/pay/${payment.id}` };
}

export interface GatewayResult {
  key: string; // unique per gateway event, so a repeated callback is ignored
  paymentId: string;
  providerRef: string;
  status: "paid" | "failed" | "refunded";
  amountPiasters: number; // paid amount, or the refunded amount for a refund
  pending?: boolean;
}

/** Reads and checks a Paymob callback. Returns null when the signature is wrong. */
export function parsePaymob(body: { type?: string; obj?: Record<string, unknown> }, hmac: string | null): GatewayResult | null {
  const obj = body?.obj;
  if (!obj || !verifyPaymob(obj, hmac, process.env.PAYMOB_HMAC_SECRET ?? "")) return null;
  const order = (obj.order ?? {}) as Record<string, unknown>;
  const refunded = obj.is_refunded === true || obj.is_voided === true;
  const status: GatewayResult["status"] = refunded ? "refunded" : obj.success === true ? "paid" : "failed";
  return {
    key: `paymob:${obj.id}:${status}`,
    paymentId: String(order.merchant_order_id ?? ""),
    providerRef: String(obj.id),
    status,
    amountPiasters: Number(refunded ? obj.refunded_amount_cents ?? obj.amount_cents : obj.amount_cents),
    pending: obj.pending === true,
  };
}

/** Reads and checks a Fawry server notification. Returns null when the signature is wrong. */
export function parseFawry(n: FawryNotice): GatewayResult | null {
  if (!verifyFawry(n, process.env.FAWRY_SECURE_KEY ?? "")) return null;
  const s = n.orderStatus;
  const status: GatewayResult["status"] = s === "PAID" ? "paid" : s === "REFUNDED" || s === "PARTIAL_REFUNDED" ? "refunded" : "failed";
  return {
    key: `fawry:${n.fawryRefNumber}:${s}`,
    paymentId: n.merchantRefNumber,
    providerRef: n.fawryRefNumber,
    status,
    amountPiasters: toPiasters(n.paymentAmount),
    pending: s === "NEW" || s === "UNPAID", // a reference number was issued, the patient hasn't paid at the outlet yet
  };
}

/** Reads and checks a demo-gateway callback. */
export function parseFake(raw: string, sig: string | null): GatewayResult | null {
  if (!verifyFake(raw, sig, fakeSecret())) return null;
  const b = JSON.parse(raw) as { eventId: string; paymentId: string; status: GatewayResult["status"]; amountPiasters: number };
  return { key: `fake:${b.eventId}`, paymentId: b.paymentId, providerRef: `FAKE-${b.eventId}`, status: b.status, amountPiasters: b.amountPiasters };
}

/** Signs a demo callback the way the demo gateway would. Used by the demo checkout page and tests. */
export function signFakeCallback(body: object) {
  const raw = JSON.stringify(body);
  return { raw, signature: fakeSignature(raw, fakeSecret()) };
}

/** Applies one checked gateway result. Safe to call twice with the same event. */
export async function applyGatewayResult(r: GatewayResult) {
  if (r.pending) return { applied: false, reason: "pending" };
  const p = await db.payment.findUnique({ where: { id: r.paymentId } });
  if (!p) return { applied: false, reason: "unknown payment" };
  if (await db.paymentEvent.findUnique({ where: { key: r.key } })) return { applied: false, reason: "duplicate" };

  if (r.status === "paid") {
    if (r.amountPiasters !== p.amountPiasters) {
      await db.paymentEvent.create({ data: { paymentId: p.id, key: r.key, type: "amount_mismatch", amountPiasters: r.amountPiasters, note: `expected ${p.amountPiasters}` } });
      await audit(null, "payment.amount_mismatch", "Payment", p.id, `got ${r.amountPiasters}, expected ${p.amountPiasters}`);
      return { applied: false, reason: "amount mismatch" };
    }
    if (p.status !== "pending" && p.status !== "failed") {
      await db.paymentEvent.create({ data: { paymentId: p.id, key: r.key, type: "paid", amountPiasters: r.amountPiasters, note: `ignored, already ${p.status}` } });
      return { applied: false, reason: `already ${p.status}` };
    }
    await db.$transaction([
      db.paymentEvent.create({ data: { paymentId: p.id, key: r.key, type: "paid", amountPiasters: r.amountPiasters } }),
      db.payment.update({ where: { id: p.id }, data: { status: "paid", paidAt: new Date(), providerRef: r.providerRef } }),
    ]);
    await audit(null, "payment.paid", "Payment", p.id, `${p.kind} ${p.refId}`);
    const user = await db.patientProfile.findUnique({ where: { id: p.patientId }, select: { userId: true } });
    if (user) await notify(user.userId, "تم الدفع", `وصلنا ${p.amountPiasters / 100} جنيه. شكرا.`, "payment");
    return { applied: true };
  }

  if (r.status === "failed") {
    await db.paymentEvent.create({ data: { paymentId: p.id, key: r.key, type: "failed" } });
    if (p.status === "pending") await db.payment.update({ where: { id: p.id }, data: { status: "failed", providerRef: r.providerRef } });
    return { applied: p.status === "pending" };
  }

  // refunded: the gateway confirms money went back
  const total = Math.min(p.amountPiasters, p.refundedPiasters + r.amountPiasters);
  await db.$transaction([
    db.paymentEvent.create({ data: { paymentId: p.id, key: r.key, type: "refunded", amountPiasters: r.amountPiasters } }),
    db.payment.update({ where: { id: p.id }, data: { refundedPiasters: total, status: total >= p.amountPiasters ? "refunded" : "partially_refunded" } }),
  ]);
  await audit(null, "payment.refunded", "Payment", p.id, `${r.amountPiasters}`);
  const user = await db.patientProfile.findUnique({ where: { id: p.patientId }, select: { userId: true } });
  if (user) await notify(user.userId, "رجعنالك فلوس", `رجعنا ${r.amountPiasters / 100} جنيه لنفس طريقة الدفع.`, "payment");
  return { applied: true };
}

/**
 * Cancellation refund rule for a paid appointment:
 * doctor or clinic cancels: all of it. Patient cancels 24h or more before: all of it.
 * Patient cancels later than that: half. After the start time: nothing.
 */
export function refundDue(amountPiasters: number, startsAt: Date | null, cancelledBy: "patient" | "doctor" | "lab" | "admin" | "clinic", now = new Date()): number {
  if (cancelledBy !== "patient" || !startsAt) return amountPiasters;
  const hours = (startsAt.getTime() - now.getTime()) / 36e5;
  if (hours >= 24) return amountPiasters;
  if (hours > 0) return Math.floor(amountPiasters / 2);
  return 0;
}

/**
 * Asks the gateway to send money back. The demo gateway answers at once with a signed callback;
 * a real gateway confirms later through its own callback, which `applyGatewayResult` handles.
 */
export async function requestRefund(paymentId: string, amountPiasters: number, byUserId: string | null, reason: string) {
  const p = await db.payment.findUnique({ where: { id: paymentId } });
  if (!p) throw new ApiError(404, "Payment not found");
  if (p.status !== "paid" && p.status !== "partially_refunded") throw new ApiError(409, `Can't refund a ${p.status} payment`);
  const left = p.amountPiasters - p.refundedPiasters;
  if (!Number.isInteger(amountPiasters) || amountPiasters <= 0 || amountPiasters > left) throw new ApiError(400, `Refund must be between 1 and ${left} piasters`);
  const n = await db.paymentEvent.count({ where: { paymentId, type: "refund_requested" } });
  await db.paymentEvent.create({ data: { paymentId, key: `request:${paymentId}:${n + 1}`, type: "refund_requested", amountPiasters, byUserId, note: reason } });
  await audit(byUserId, "payment.refund_requested", "Payment", paymentId, `${amountPiasters} · ${reason}`);
  if (p.provider !== "fake") throw new ApiError(503, "The refund is recorded, but the gateway isn't connected yet, so it must be sent from the gateway's dashboard");
  return applyGatewayResult({ key: `fake:refund:${paymentId}:${n + 1}`, paymentId, providerRef: p.providerRef ?? "", status: "refunded", amountPiasters });
}

/** Called when an appointment or lab order is cancelled: refunds what the rule says, if it was paid. */
export async function refundOnCancel(kind: PayKind, refId: string, cancelledBy: "patient" | "doctor" | "lab" | "admin" | "clinic", byUserId: string | null) {
  const p = await db.payment.findFirst({ where: { kind, refId, status: "paid" } });
  if (!p) return null;
  const startsAt = kind === "appointment"
    ? (await db.appointment.findUnique({ where: { id: refId }, select: { scheduledAt: true } }))?.scheduledAt ?? null
    : (await db.labOrder.findUnique({ where: { id: refId }, select: { visitStart: true } }))?.visitStart ?? null;
  const due = refundDue(p.amountPiasters, startsAt, cancelledBy);
  if (!due) return { refunded: 0 };
  try {
    await requestRefund(p.id, due, byUserId, `cancelled by ${cancelledBy}`);
  } catch (e) {
    // a real gateway that isn't connected leaves the request recorded for the finance team
    if (!(e instanceof ApiError && e.status === 503)) throw e;
  }
  return { refunded: due };
}
