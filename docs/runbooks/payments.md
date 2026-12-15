# Payments stay unpaid, or a callback is refused

A payment changes state only when the gateway's callback arrives and its signature checks out
(`docs/payments.md`). Every callback is stored in `PaymentEvent`.

## How you notice

- A patient paid (they have the gateway's receipt) but the visit still shows unpaid.
- Logs show 401 or 400 answers on `/api/payments/callback/paymob` or `/fawry`.

## Check

1. Find the payment's callbacks. The admin screen shows the payment's state but not its callbacks yet,
   so look in the database:

   ```sql
   SELECT e.*, p.status FROM "PaymentEvent" e JOIN "Payment" p ON p.id = e."paymentId"
   WHERE p.id = '<payment id>' ORDER BY e."createdAt";
   ```

   Refused callbacks that matched no payment are only in the logs (status 400 or 401 on the callback route).
   - **No event at all:** the gateway never reached us. Check the callback URL in the gateway's
     dashboard and that the site is reachable from outside.
   - **Refused (bad signature):** `PAYMOB_HMAC_SECRET` or `FAWRY_SECURE_KEY` doesn't match the
     dashboard. This often follows a key change in the dashboard that wasn't copied to the app.
   - **`amount_mismatch`:** the gateway reported a different amount. Don't mark it paid by hand; ask
     the gateway what was charged.
2. Never mark a payment paid by editing the database. The only path to "paid" is a checked callback,
   so the money and the records always agree.

## Fix

- Correct the secret, then ask the gateway to send the callback again (both dashboards can resend).
  A repeated callback does nothing harmful: it is stored once.
- If the gateway can't resend, record what happened in the audit note and refund or re-charge
  through the gateway, so its records match ours.

## Refunds stuck at `refund_requested`

The gateway's refund callback completes them. If it never comes, check the refund in the gateway's
dashboard, then ask it to resend the callback.
