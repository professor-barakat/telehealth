import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { postgresSchema } from "../../scripts/postgres-schema";
import { providerOf } from "@/server/db-adapter";

describe("PostgreSQL schema (T-005)", () => {
  const source = readFileSync("prisma/schema.prisma", "utf8");

  it("matches prisma/schema.prisma (run `npm run db:pg-schema` after a schema change)", () => {
    expect(readFileSync("prisma/postgres/schema.prisma", "utf8")).toBe(postgresSchema(source));
  });

  it("changes only the provider and the client path", () => {
    const pg = postgresSchema(source);
    expect(pg).toContain('provider = "postgresql"');
    expect(pg).not.toContain('provider = "sqlite"');
    expect(pg.match(/^model \w+/gm)).toEqual(source.match(/^model \w+/gm));
  });

  it("has a migration that creates every table", () => {
    const dirs = readdirSync("prisma/postgres/migrations", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
    const sql = dirs.map((d) => readFileSync(`prisma/postgres/migrations/${d}/migration.sql`, "utf8")).join("\n");
    for (const [, name] of source.matchAll(/^model (\w+)/gm)) expect(sql, name).toContain(`CREATE TABLE "${name}"`);
  });

  it("picks the database from DATABASE_URL", () => {
    expect(providerOf("file:./prisma/dev.db")).toBe("sqlite");
    expect(providerOf("postgresql://u:p@localhost:5432/telehealth")).toBe("postgresql");
    expect(providerOf("postgres://localhost/telehealth")).toBe("postgresql");
    expect(() => providerOf("mysql://localhost/x")).toThrow();
  });
});
