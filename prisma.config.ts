// Prisma CLI settings. DB_PROVIDER picks the database the client is generated for (T-005):
// unset or "sqlite" → prisma/schema.prisma (development, default tests)
// "postgresql"      → prisma/postgres/schema.prisma with SQL migrations in prisma/postgres/migrations
import "dotenv/config";
import { defineConfig } from "prisma/config";

const pg = process.env["DB_PROVIDER"] === "postgresql";

export default defineConfig({
  schema: pg ? "prisma/postgres/schema.prisma" : "prisma/schema.prisma",
  migrations: {
    path: pg ? "prisma/postgres/migrations" : "prisma/migrations",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
    // Only needed to compare the migrations with the schema (CI's postgres job); an empty database.
    shadowDatabaseUrl: process.env["SHADOW_DATABASE_URL"],
  },
});
