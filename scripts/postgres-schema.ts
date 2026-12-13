// T-005: prisma/schema.prisma is the one schema people edit (SQLite). This writes the PostgreSQL copy,
// prisma/postgres/schema.prisma, with only the provider changed. `npm run db:pg-schema` after any
// schema change; tests/unit/postgres-schema.test.ts fails if the copy is out of date.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const HEADER = `// GENERATED from prisma/schema.prisma by scripts/postgres-schema.ts. Do not edit; run \`npm run db:pg-schema\`.
// PostgreSQL 16 copy of the schema, used when DB_PROVIDER=postgresql (see docs/database.md).
`;

export function postgresSchema(source: string): string {
  const datasource = /datasource db \{\s*provider = "sqlite"\s*\}/;
  if (!datasource.test(source)) throw new Error('prisma/schema.prisma must have datasource db { provider = "sqlite" }');
  const output = /output\s*=\s*"\.\.\/src\/generated\/prisma"/;
  if (!output.test(source)) throw new Error("generator output moved; update scripts/postgres-schema.ts");
  return HEADER + source
    .replace(datasource, 'datasource db {\n  provider = "postgresql"\n}')
    .replace(output, 'output   = "../../src/generated/prisma"');
}

if (process.argv[1]?.endsWith("postgres-schema.ts")) {
  const root = process.cwd();
  const out = postgresSchema(readFileSync(join(root, "prisma/schema.prisma"), "utf8"));
  writeFileSync(join(root, "prisma/postgres/schema.prisma"), out);
  console.log("prisma/postgres/schema.prisma written");
}
