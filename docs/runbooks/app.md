# The app is down, slow, or a deploy went wrong

## Site down: `/api/health` answers 503 or nothing

1. Open `/api/health`.
   - **No answer at all:** the app servers are down. Restart them from the hosting console. Look at the
     last lines of the logs before restarting, and keep them.
   - **503 with `"database": "down"`:** the app runs but can't reach the database. Go to the next section.
2. Check that a deploy didn't just happen. If one did, roll back to the previous version first and look later.

## Database unreachable

1. Is the database server running? Check the provider's console.
2. Are connections used up? Each app server opens up to `DATABASE_POOL_MAX` connections (default 10).
   Servers × pool size must stay below the database's own limit. Lower the pool size or add a
   connection pooler.
3. Did `DATABASE_URL` change in the last deploy?
4. Once it answers, `/api/health` turns 200 by itself. No restart is needed.

## Slow

1. In the metrics, find which routes got slow (`telehealth_http_request_duration_seconds`).
2. If it is every route: the database. Look for long-running queries in the database's own tools.
3. If it is AI screens only: see `ai.md`. The AI has a fallback, so a slow model shouldn't block care.
4. If one client sends too much: rate limits answer 429 (`docs/rate-limits.md`). Don't switch them off
   (`RATE_LIMIT=off` is for load tests only).

## A deploy broke something

1. Roll back the app to the previous version.
2. If the deploy ran a database migration: migrations here only add (new tables, new columns), so the
   previous version runs on the new schema. Leave the migration in place and fix forward.
3. Never run `prisma migrate reset` or `db push --accept-data-loss` on production. Both can delete data.

## A migration failed halfway

1. `DB_PROVIDER=postgresql npx prisma migrate status` shows which migration failed.
2. Read the error. Fix the cause (often a duplicate row that a new unique index refuses).
3. Mark it with `prisma migrate resolve --rolled-back <name>` only after checking that nothing from it
   stayed half-done, then run `npm run db:migrate:pg` again.

## Data restored from a backup

After restoring, before opening to users:

1. Check the audit chain: `/admin/audit` shows a break if rows are missing.
2. National IDs need the encryption key that was in use when the backup was made
   (`docs/security-keys.md`). Without it they can't be read.
3. Messages in the outbox from before the backup may be sent again. Each webhook carries its message id
   in `X-Telehealth-Delivery`, so a partner can drop repeats; SMS reminders may go twice.

## Confirm it's fixed

`/api/health` answers 200, the error rate in the metrics is back to normal, and a test booking on the
demo patient works.
