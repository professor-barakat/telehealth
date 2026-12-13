import "server-only";
import { PrismaClient } from "@/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { fieldEncryption } from "@/lib/field-crypto";

// One client per process (avoids exhausting connections during `next dev` hot reloads).
const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createClient> };

function createClient() {
  const url = process.env.DATABASE_URL ?? "file:./prisma/dev.db";
  // To move to PostgreSQL: change the datasource provider in prisma/schema.prisma to "postgresql"
  // and replace this adapter with `new PrismaPg({ connectionString: url })` from @prisma/adapter-pg.
  const adapter = new PrismaBetterSqlite3({ url });
  // T-131: national IDs are encrypted on the way in and decrypted on the way out, for every model
  // and nested query, so the rest of the code works with plain values.
  return new PrismaClient({ adapter }).$extends(fieldEncryption);
}

export const db = globalForPrisma.prisma ?? createClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
