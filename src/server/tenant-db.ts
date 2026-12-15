import "server-only";
// T-031: run queries as one tenant (a lab, hospital or imaging center).
// On PostgreSQL the transaction sets app.tenant_id, and the row-level security policies in
// prisma/postgres/migrations/20261215010000_tenant_rls then hide every other tenant's rows from it,
// even if a WHERE clause is missing or wrong. The setting lasts only for this transaction, so a pooled
// connection never carries one tenant's scope into another request.
// On SQLite (development and the default tests) there is no RLS, so the same code runs in a plain
// transaction and the WHERE clauses do the work.
import { db } from "@/server/db";
import { databaseUrl, providerOf } from "@/server/db-adapter";

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

export function withTenant<T>(tenantId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!tenantId) throw new Error("withTenant needs a tenant id");
  const postgres = providerOf(databaseUrl()) === "postgresql";
  return db.$transaction(async (tx) => {
    if (postgres) await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, TRUE)`;
    return fn(tx);
  });
}
