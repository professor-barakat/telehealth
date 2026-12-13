// T-070: checks that a payment callback really came from the gateway. Pure, so tests can sign sample callbacks.
// Field orders follow the gateways' published callback docs. Check them again in each sandbox before going live.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const get = (o: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined), o);

const str = (v: unknown) => (v === undefined || v === null ? "" : typeof v === "boolean" ? String(v) : String(v));

const safeEqualHex = (a: string, b: string) => {
  const x = Buffer.from(a.toLowerCase()), y = Buffer.from(b.toLowerCase());
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Paymob "transaction processed" callback: HMAC-SHA512 over these fields, in this order, joined with nothing. */
export const PAYMOB_HMAC_FIELDS = [
  "amount_cents", "created_at", "currency", "error_occured", "has_parent_transaction", "id", "integration_id",
  "is_3d_secure", "is_auth", "is_capture", "is_refunded", "is_standalone_payment", "is_voided", "order.id",
  "owner", "pending", "source_data.pan", "source_data.sub_type", "source_data.type", "success",
] as const;

export function paymobHmac(obj: Record<string, unknown>, secret: string): string {
  const msg = PAYMOB_HMAC_FIELDS.map((f) => str(get(obj, f))).join("");
  return createHmac("sha512", secret).update(msg).digest("hex");
}

export function verifyPaymob(obj: Record<string, unknown>, hmac: string | null, secret: string): boolean {
  if (!hmac || !secret) return false;
  return safeEqualHex(paymobHmac(obj, secret), hmac);
}

/** Fawry server notification: SHA-256 over these fields plus the merchant's secure key. Amounts use 2 decimals. */
export interface FawryNotice {
  fawryRefNumber: string;
  merchantRefNumber: string;
  paymentAmount: number;
  orderAmount: number;
  orderStatus: string; // PAID | NEW | CANCELED | REFUNDED | EXPIRED | PARTIAL_REFUNDED | FAILED
  paymentMethod: string;
  paymentRefrenceNumber?: string; // spelled this way by the gateway
  messageSignature: string;
}

export function fawrySignature(n: Omit<FawryNotice, "messageSignature">, secureKey: string): string {
  const msg = [
    n.fawryRefNumber, n.merchantRefNumber, n.paymentAmount.toFixed(2), n.orderAmount.toFixed(2),
    n.orderStatus, n.paymentMethod, n.paymentRefrenceNumber ?? "", secureKey,
  ].join("");
  return createHash("sha256").update(msg).digest("hex");
}

export function verifyFawry(n: FawryNotice, secureKey: string): boolean {
  if (!n?.messageSignature || !secureKey) return false;
  return safeEqualHex(fawrySignature(n, secureKey), n.messageSignature);
}

/** The demo gateway signs its callback like a real one, so the same code path is tested end to end. */
export function fakeSignature(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

export function verifyFake(body: string, sig: string | null, secret: string): boolean {
  return !!sig && !!secret && safeEqualHex(fakeSignature(body, secret), sig);
}

/** EGP to piasters, without float drift. */
export const toPiasters = (egp: number) => Math.round(egp * 100);
