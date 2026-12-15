# SMS, e-mail or partner webhooks stop going out

Every outside message (SMS, WhatsApp, e-mail, push, partner webhooks) goes through the outbox table
(`src/server/outbox.ts`). A scheduler calls `POST /api/cron/outbox` every minute with
`Authorization: Bearer $CRON_SECRET`; each call sends up to 50 due messages.

## How you notice

- `telehealth_outbox_oldest_pending_seconds` keeps rising (alert above 900, i.e. 15 minutes).
- `telehealth_outbox_messages{status="dead"}` goes up.
- Patients say they got no reminder, or a partner says webhooks stopped.

## Check

1. **Is the scheduler calling?** Look in the logs for `POST /api/cron/outbox`.
   - None: the scheduler stopped. Restart the cron job.
   - Status 401: `CRON_SECRET` differs between the scheduler and the app. Set them the same.
2. **Is it sending?** The cron answer is `{ "sent": n, "retried": n, "dead": n }`. Many `retried`
   means the provider or the partner is failing.
3. **Why?** Each message keeps its `lastError`. Look at the newest ones:

   ```sql
   SELECT channel, topic, attempts, "lastError", "createdAt"
   FROM "OutboxMessage" WHERE status <> 'sent' ORDER BY "createdAt" DESC LIMIT 20;
   ```

## Fix

- **SMS or e-mail provider down:** nothing to do. Messages retry at 30 s, 1 min, 2 min … up to 6 h
  apart, 8 tries in all, about a day. Tell the clinic desk that reminders are late.
- **A partner's webhook fails:** they need to fix their receiver. Send them the `lastError` from the
  query above for their messages (`channel = 'webhook'`, `target` is their endpoint id).
- **Messages died and should go again** (after the cause is fixed): set them back to waiting.

  ```sql
  UPDATE "OutboxMessage" SET status = 'pending', attempts = 0, "nextAttemptAt" = now()
  WHERE status = 'dead' AND channel = 'webhook' AND "createdAt" > now() - interval '2 days';
  ```

  Don't do this for sign-in codes (`topic` starting with `auth.`): their text is wiped once they fail,
  and an old code is useless anyway. Think twice for reminders whose visit has already passed.

## Confirm

The oldest-waiting number drops back near zero within a few minutes.
