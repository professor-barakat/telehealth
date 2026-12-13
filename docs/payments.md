# Payments (T-070)

Patients pay for an appointment (the doctor's fee) or a booked lab order (tests plus any home-visit fee).

## Rule one: the browser never marks anything paid

A payment changes state only when a gateway callback arrives **and its signature checks out**. Every callback is stored once in `PaymentEvent` under a unique key, so a repeated callback does nothing. A callback whose amount differs from the payment is recorded as `amount_mismatch` and the payment stays unpaid.

## Gateways

| Provider | Status | Callback URL | Signature |
| --- | --- | --- | --- |
| `fake` (demo) | Works end to end, with a demo checkout page at `/pay/{id}` | `/api/payments/callback/fake` | HMAC-SHA256 of the body, `x-signature` header |
| Paymob | Callback checked and applied; creating a checkout is **not built** | `/api/payments/callback/paymob?hmac=...` | HMAC-SHA512 over 20 fields in a fixed order (`src/lib/payments/signatures.ts`) |
| Fawry | Notification checked and applied; creating a reference is **not built** | `/api/payments/callback/fawry` | SHA-256 over the reference, amounts (2 decimals), status, method and the secure key |

The field orders follow the gateways' published callback docs. Check both again against each sandbox before going live, and keep the secrets in `PAYMOB_HMAC_SECRET` and `FAWRY_SECURE_KEY`.

Creating real checkouts and sending refunds to Paymob or Fawry needs merchant accounts and sandbox keys, so it waits for the team. Until then `PAYMENT_PROVIDER` other than `fake` makes "Pay" answer that the gateway isn't connected. The demo gateway is refused in production unless `PAYMENT_ALLOW_FAKE` is set.

## Statuses

`pending` → `paid` or `failed` (a failed payment can be paid on a retry) → `partially_refunded` → `refunded`.

## Refunds

- Admin page **Payments** (`/admin/payments`) refunds all or part, with a reason kept in the audit chain. A refund can never exceed what is left.
- Cancelling refunds by this rule (`refundDue`):
  - the doctor, lab or admin cancels: all of it
  - the patient cancels 24 hours or more before: all of it
  - the patient cancels later than that: half
  - after the start time: nothing
- With the demo gateway the refund lands at once. With a real gateway the request is recorded as `refund_requested`, and the gateway's own refund callback completes it.
