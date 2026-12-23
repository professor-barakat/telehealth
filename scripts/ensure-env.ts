// Run by `npm run setup` before the database is built (works the same on Windows, macOS and Linux).
// Makes .env from .env.example when it is missing, and puts a random SESSION_SECRET in it when that
// is empty, so a fresh clone can sign in without editing files by hand. Never overwrites a value.
import { existsSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const env = ".env";
if (!existsSync(env)) {
  copyFileSync(".env.example", env);
  console.log("Made .env from .env.example");
}
let text = readFileSync(env, "utf8");
if (/^SESSION_SECRET=("")?\s*$/m.test(text)) {
  text = text.replace(/^SESSION_SECRET=("")?\s*$/m, `SESSION_SECRET="${randomBytes(32).toString("hex")}"`);
  writeFileSync(env, text);
  console.log("Put a random SESSION_SECRET in .env");
}
if (!/^DATABASE_URL=.+$/m.test(text)) {
  console.error('DATABASE_URL is missing in .env. Add: DATABASE_URL="file:./prisma/dev.db"');
  process.exit(1);
}
