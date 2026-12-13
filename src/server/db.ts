import "server-only";
import { PrismaClient } from "@/generated/prisma/client";
import { adapterFor } from "./db-adapter";
import { fieldEncryption } from "@/lib/field-crypto";

// One client per process (avoids exhausting connections during `next dev` hot reloads).
const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createClient> };

function createClient() {
  // T-005: SQLite or PostgreSQL, chosen by DATABASE_URL (src/server/db-adapter.ts).
  const adapter = adapterFor();
  // T-131: national IDs are encrypted on the way in and decrypted on the way out, for every model
  // and nested query, so the rest of the code works with plain values.
  return new PrismaClient({ adapter }).$extends(fieldEncryption);
}

export const db = globalForPrisma.prisma ?? createClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
