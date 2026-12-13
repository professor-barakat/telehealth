// The database the tests use: TEST_DATABASE_URL when set (a Postgres run), else the SQLite test file.
export function testDatabaseUrl(): string {
  return process.env.TEST_DATABASE_URL || "file:./prisma/test.db";
}
