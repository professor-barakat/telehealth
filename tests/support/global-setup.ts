// Builds a fresh SQLite test database and seeds it with the demo data before the suite runs.
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

export default function setup() {
  const env = { ...process.env, DATABASE_URL: "file:./prisma/test.db" };
  rmSync("prisma/test.db", { force: true });
  execSync("npx prisma db push", { stdio: "pipe", env });
  execSync("npx tsx prisma/seed.ts && npx tsx prisma/seed-migration.ts && npx tsx prisma/seed-labs.ts", { stdio: "pipe", env });
}
