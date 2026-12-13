// Builds the test database and seeds it with the demo data before the suite runs.
// Default: a fresh SQLite file. With TEST_DATABASE_URL=postgresql://… (and the client generated with
// DB_PROVIDER=postgresql), it applies the Postgres migrations to that database, which must be empty.
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import { testDatabaseUrl } from "./database-url";

export default function setup() {
  const url = testDatabaseUrl();
  const env = { ...process.env, DATABASE_URL: url };
  if (url.startsWith("file:")) {
    rmSync("prisma/test.db", { force: true });
    execSync("npx prisma db push", { stdio: "pipe", env });
  } else {
    if (process.env.DB_PROVIDER !== "postgresql") throw new Error("Postgres tests need DB_PROVIDER=postgresql and `npx prisma generate` run with it");
    execSync("npx prisma migrate deploy", { stdio: "pipe", env });
  }
  execSync("npx tsx prisma/seed.ts && npx tsx prisma/seed-migration.ts && npx tsx prisma/seed-labs.ts", { stdio: "pipe", env });
}
