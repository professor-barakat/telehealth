# Database: SQLite or PostgreSQL (T-005)

The app runs on either database. `DATABASE_URL` picks the driver (`src/server/db-adapter.ts`); `DB_PROVIDER` picks which schema the Prisma client is generated from (`prisma.config.ts`). The two must match.

| | SQLite (default) | PostgreSQL 16 |
|---|---|---|
| Use for | development, demos, the default tests | staging and production |
| `DATABASE_URL` | `file:./prisma/dev.db` | `postgresql://user:password@host:5432/telehealth` |
| `DB_PROVIDER` | unset | `postgresql` |
| Schema | `prisma/schema.prisma` | `prisma/postgres/schema.prisma` (generated) |
| Changes applied by | `prisma db push` | SQL migrations in `prisma/postgres/migrations` |

## Run on Postgres

```bash
docker compose up -d                                   # Postgres 16 from docker-compose.yml
export DB_PROVIDER=postgresql
export DATABASE_URL=postgresql://telehealth:telehealth-dev-only@localhost:5432/telehealth
npx prisma generate                                    # client for Postgres
npx prisma migrate deploy                              # create the tables
npm run db:seed                                        # demo data
npm run build && npm start
```

To go back to SQLite, unset both variables and run `npx prisma generate` again.

## Changing the schema

1. Edit `prisma/schema.prisma` only.
2. `npm run db:pg-schema` writes the Postgres copy.
3. Make a migration for Postgres, against an empty database used only for this:
   ```bash
   DB_PROVIDER=postgresql SHADOW_DATABASE_URL=postgresql://…/telehealth_shadow \
     npx prisma migrate diff --from-migrations prisma/postgres/migrations \
     --to-schema prisma/postgres/schema.prisma --script \
     -o prisma/postgres/migrations/<yyyymmddhhmmss>_<name>/migration.sql
   ```
4. Read the SQL before committing. A migration that drops or rewrites a column needs a plan for the data already there.

`tests/unit/postgres-schema.test.ts` fails if step 2 was skipped, and CI's **postgres** job fails if a migration is missing.

## Tests on Postgres

CI's **postgres** job runs the whole test suite on Postgres 16 on every push. To do the same locally, point the tests at an **empty** database:

```bash
DB_PROVIDER=postgresql npx prisma generate
DB_PROVIDER=postgresql TEST_DATABASE_URL=postgresql://…/telehealth_test npm test
```

## Differences to know

- Text search with `contains` ignores case on SQLite but not on Postgres (the audit log search is the one place this shows).
- Connection pool size: `DATABASE_POOL_MAX` (default 10 per server).
- Row-level security per hospital (T-031) is the next step on Postgres and is not built yet.
