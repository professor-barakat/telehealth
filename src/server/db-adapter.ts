// T-005: one place that turns DATABASE_URL into a Prisma driver adapter, for the app and the seeds.
// file:… → SQLite (zero setup, used in development and the default tests)
// postgres://… or postgresql://… → PostgreSQL 16 (staging and production)
// The Prisma client must be generated for the same database: `DB_PROVIDER=postgresql npx prisma generate`
// uses prisma/postgres/schema.prisma (see prisma.config.ts and docs/database.md).
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaPg } from "@prisma/adapter-pg";

export type DbProvider = "sqlite" | "postgresql";

export function providerOf(url: string): DbProvider {
  if (/^postgres(ql)?:\/\//i.test(url)) return "postgresql";
  if (url.startsWith("file:")) return "sqlite";
  throw new Error("DATABASE_URL must start with file: (SQLite) or postgresql:// (PostgreSQL)");
}

export function databaseUrl(): string {
  return process.env.DATABASE_URL ?? "file:./prisma/dev.db";
}

export function adapterFor(url: string = databaseUrl()) {
  return providerOf(url) === "postgresql"
    ? new PrismaPg({ connectionString: url, max: Number(process.env.DATABASE_POOL_MAX ?? 10) })
    : new PrismaBetterSqlite3({ url });
}
